
import { SupabaseClient } from "@supabase/supabase-js";
import {
  EmbeddingRequestError,
  createEmbeddings,
} from "../lib/embeddings";
import { chunkPages } from "../utils/chunkText";
import { extractDocumentText } from "../utils/documentParser";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const INSERT_BATCH_SIZE = 25;

type DocumentStatus = "processing" | "ready" | "failed";

interface DocumentRow {
  id: string;
  file_name: string | null;
  active_version_id: string | null;
}

interface VersionRow {
  id: string;
  storage_path: string;
}

interface ChunkInsert {
  document_id: string;
  version_id: string;
  user_id: string;
  content: string;
  embedding: number[];
  page_number: number;
  chunk_index: number;
}

export interface ProcessDocumentResult {
  documentId: string;
  versionId: string;
  chunksCreated: number;
  status: "ready";
}

export class ProcessingError extends Error {
  constructor(
    readonly statusCode: number,
    readonly clientMessage: string
  ) {
    super(clientMessage);
    this.name = "ProcessingError";
  }
}

export async function processDocumentForUser(input: {
  supabase: SupabaseClient;
  userId: string;
  documentId: string;
  versionId?: string;
}): Promise<ProcessDocumentResult> {
  const { supabase, userId, documentId } = input;

  if (!UUID_PATTERN.test(documentId)) {
    throw new ProcessingError(400, "Invalid document ID.");
  }

  if (
    input.versionId !== undefined &&
    !UUID_PATTERN.test(input.versionId)
  ) {
    throw new ProcessingError(400, "Invalid document version ID.");
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new ProcessingError(
      500,
      "Gemini embedding service is not configured."
    );
  }

  const document = await loadOwnedDocument(
    supabase,
    userId,
    documentId
  );

  // Use the explicitly supplied version, or the active version
  // for compatibility with the existing initial-upload flow.
  const versionId = input.versionId || document.active_version_id;

  if (!versionId) {
    throw new ProcessingError(
      409,
      "This document does not have a version to process."
    );
  }

  const version = await loadOwnedVersion(
    supabase,
    userId,
    documentId,
    versionId
  );

  let started = false;
  let savedChunks = false;

  try {
    await updateVersionStatus(
      supabase,
      userId,
      documentId,
      version.id,
      "processing"
    );

    started = true;

    await deleteVersionChunks(
      supabase,
      userId,
      documentId,
      version.id
    );

    // Use the filename stored in this specific version's storage path.
    // This supports replacing PDF files with DOCX files and vice versa.
    const versionFileName = version.storage_path
      .split("/")
      .pop();

    const fileName = resolveFileName(
      versionFileName ?? null,
      document.file_name
    );

    assertSupportedFile(fileName);

    const fileBuffer = await downloadDocumentFile(
      supabase,
      version.storage_path
    );

    const extracted = await extractText(fileBuffer, fileName);
    const chunks = chunkPages(extracted.pages);

    if (chunks.length === 0) {
      throw new ProcessingError(
        422,
        "This document does not contain any extractable text."
      );
    }

    const embeddings = await createEmbeddings(
      chunks.map((chunk) => chunk.content)
    );

    if (embeddings.length !== chunks.length) {
      throw new ProcessingError(
        502,
        "Could not generate embeddings for this document."
      );
    }

    const rows: ChunkInsert[] = chunks.map((chunk, index) => ({
      document_id: documentId,
      version_id: version.id,
      user_id: userId,
      content: chunk.content,
      embedding: embeddings[index],
      page_number: chunk.pageNumber,
      chunk_index: chunk.chunkIndex,
    }));

    await insertChunks(supabase, rows);

    savedChunks = true;

    // Mark the new version ready before making it active.
    await updateVersionStatus(
      supabase,
      userId,
      documentId,
      version.id,
      "ready"
    );

    // Only switch the active version after processing succeeds.
    await activateVersion(
      supabase,
      userId,
      documentId,
      version.id
    );

    return {
      documentId,
      versionId: version.id,
      chunksCreated: rows.length,
      status: "ready",
    };
  } catch (error) {
    if (started && !savedChunks) {
      await deleteVersionChunks(
        supabase,
        userId,
        documentId,
        version.id
      ).catch(() => {
        console.error("Could not remove partial document chunks");
      });
    }

    if (started) {
      await markFailed(
        supabase,
        userId,
        documentId,
        version.id
      );
    }

    if (error instanceof ProcessingError) {
      throw error;
    }

    if (error instanceof EmbeddingRequestError) {
      throw new ProcessingError(
        502,
        "Could not generate embeddings for this document."
      );
    }

    console.error(
      "Document processing failed:",
      error instanceof Error ? error.message : "Unknown error"
    );

    throw new ProcessingError(
      500,
      "Document processing failed."
    );
  }
}

async function loadOwnedDocument(
  supabase: SupabaseClient,
  userId: string,
  documentId: string
): Promise<DocumentRow> {
  const { data, error } = await supabase
    .from("documents")
    .select("id, file_name, active_version_id")
    .eq("id", documentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logDatabaseError(error);
    throw new ProcessingError(500, "Could not load the document.");
  }

  if (!data) {
    throw new ProcessingError(404, "Document not found.");
  }

  return data as DocumentRow;
}

async function loadOwnedVersion(
  supabase: SupabaseClient,
  userId: string,
  documentId: string,
  versionId: string
): Promise<VersionRow> {
  const { data, error } = await supabase
    .from("document_versions")
    .select("id, storage_path")
    .eq("id", versionId)
    .eq("document_id", documentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logDatabaseError(error);
    throw new ProcessingError(
      500,
      "Could not load the document version."
    );
  }

  if (!data) {
    throw new ProcessingError(404, "Document version not found.");
  }

  if (!data.storage_path) {
    throw new ProcessingError(
      422,
      "The document version has no stored file."
    );
  }

  return {
    id: data.id,
    storage_path: data.storage_path,
  };
}

async function updateVersionStatus(
  supabase: SupabaseClient,
  userId: string,
  documentId: string,
  versionId: string,
  status: DocumentStatus
): Promise<void> {
  const { error } = await supabase
    .from("document_versions")
    .update({ status })
    .eq("id", versionId)
    .eq("document_id", documentId)
    .eq("user_id", userId);

  if (error) {
    logDatabaseError(error);
    throw new ProcessingError(
      500,
      "Could not update the document version."
    );
  }
}

async function activateVersion(
  supabase: SupabaseClient,
  userId: string,
  documentId: string,
  versionId: string
): Promise<void> {
  const { error } = await supabase
    .from("documents")
    .update({
      active_version_id: versionId,
      status: "ready",
    })
    .eq("id", documentId)
    .eq("user_id", userId);

  if (error) {
    logDatabaseError(error);
    throw new ProcessingError(
      500,
      "Could not activate the processed document version."
    );
  }
}

async function markFailed(
  supabase: SupabaseClient,
  userId: string,
  documentId: string,
  versionId: string
): Promise<void> {
  const { error: versionError } = await supabase
    .from("document_versions")
    .update({ status: "failed" })
    .eq("id", versionId)
    .eq("document_id", documentId)
    .eq("user_id", userId);

  // Only mark the whole document failed if this version is currently
  // active (initial upload). A failed replacement must not affect
  // the previous active version.
  const { data: document, error: lookupError } = await supabase
    .from("documents")
    .select("active_version_id")
    .eq("id", documentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (lookupError) {
    logDatabaseError(lookupError);
  }

  if (
    document &&
    !lookupError &&
    (
      document.active_version_id === versionId ||
      document.active_version_id === null
    )
  ) {
    const { error: documentError } = await supabase
      .from("documents")
      .update({ status: "failed" })
      .eq("id", documentId)
      .eq("user_id", userId);

    if (documentError) {
      logDatabaseError(documentError);
    }
  }

  if (versionError) {
    logDatabaseError(versionError);
  }
}

async function deleteVersionChunks(
  supabase: SupabaseClient,
  userId: string,
  documentId: string,
  versionId: string
): Promise<void> {
  const { error } = await supabase
    .from("document_chunks")
    .delete()
    .eq("version_id", versionId)
    .eq("document_id", documentId)
    .eq("user_id", userId);

  if (error) {
    logDatabaseError(error);
    throw new ProcessingError(
      500,
      "Could not clear existing document chunks."
    );
  }
}

async function insertChunks(
  supabase: SupabaseClient,
  rows: ChunkInsert[]
): Promise<void> {
  for (
    let offset = 0;
    offset < rows.length;
    offset += INSERT_BATCH_SIZE
  ) {
    const batch = rows.slice(
      offset,
      offset + INSERT_BATCH_SIZE
    );

    const { error } = await supabase
      .from("document_chunks")
      .insert(batch);

    if (error) {
      logDatabaseError(error);
      throw new ProcessingError(
        500,
        "Could not save document chunks."
      );
    }
  }
}

async function downloadDocumentFile(
  supabase: SupabaseClient,
  storagePath: string
): Promise<Buffer> {
  const { data, error } = await supabase.storage
    .from("documents")
    .download(storagePath);

  if (error || !data) {
    console.error("Document download failed");
    throw new ProcessingError(
      502,
      "Could not download the document file."
    );
  }

  return Buffer.from(await data.arrayBuffer());
}

function resolveFileName(
  fileName: string | null,
  storagePath: string | null
): string {
  const fromRecord = fileName?.trim();

  if (fromRecord) {
    return fromRecord;
  }

  const fromPath = storagePath?.split("/").pop()?.trim();

  if (fromPath) {
    return fromPath;
  }

  throw new ProcessingError(
    422,
    "The stored file has no name."
  );
}

function assertSupportedFile(fileName: string): void {
  const extension = fileName.toLowerCase().split(".").pop();

  if (extension !== "pdf" && extension !== "docx") {
    throw new ProcessingError(
      400,
      "Unsupported file format. Use PDF or DOCX."
    );
  }
}

async function extractText(
  fileBuffer: Buffer,
  fileName: string
) {
  try {
    return await extractDocumentText(fileBuffer, fileName);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    if (message.includes("Unsupported file format")) {
      throw new ProcessingError(
        400,
        "Unsupported file format. Use PDF or DOCX."
      );
    }

    console.error(
      "Document text extraction failed:",
      message || "Unknown error"
    );

    throw new ProcessingError(
      422,
      "Could not extract text from this document."
    );
  }
}

function logDatabaseError(error: { code?: string }): void {
  console.error(
    "Document processing database error",
    error.code ?? "unknown"
  );
}
