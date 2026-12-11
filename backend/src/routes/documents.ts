
import { Response, Router } from "express";
import {
  AuthenticatedRequest,
  authenticateUser,
} from "../middleware/auth";
import {
  ProcessingError,
  processDocumentForUser,
} from "../services/processDocument";
import {
  ChatError,
  chatWithDocument,
} from "../services/chat";

const router = Router();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Delete a document and its stored files.
router.delete(
  "/:documentId",
  authenticateUser,
  async (req, res: Response) => {
    const authenticatedRequest = req as AuthenticatedRequest;
    const userId = authenticatedRequest.userId;
    const supabase = authenticatedRequest.supabase;
    const documentId = routeParam(authenticatedRequest.params.documentId);

    if (!userId || !supabase) {
      res.status(401).json({
        error: "Authentication required.",
      });
      return;
    }

    if (!UUID_REGEX.test(documentId)) {
      res.status(400).json({
        error: "Invalid document ID.",
      });
      return;
    }

    try {
      const { data: document, error: documentError } = await supabase
        .from("documents")
        .select("id")
        .eq("id", documentId)
        .eq("user_id", userId)
        .maybeSingle();

      if (documentError) {
        console.error("Document lookup failed:", documentError.message);
        res.status(500).json({
          error: "Could not access the document.",
        });
        return;
      }

      if (!document) {
        res.status(404).json({
          error: "Document not found.",
        });
        return;
      }

      const { data: versions, error: versionsError } = await supabase
        .from("document_versions")
        .select("storage_path")
        .eq("document_id", documentId)
        .eq("user_id", userId);

      if (versionsError) {
        console.error("Version lookup failed:", versionsError.message);
        res.status(500).json({
          error: "Could not retrieve document files.",
        });
        return;
      }

      const storagePaths = (versions || [])
        .map((version) => version.storage_path)
        .filter(
          (storagePath): storagePath is string =>
            typeof storagePath === "string" &&
            storagePath.startsWith(`${userId}/${documentId}/`)
        );

      if (storagePaths.length > 0) {
        const { error: storageError } = await supabase.storage
          .from("documents")
          .remove(storagePaths);

        if (storageError) {
          console.error("Storage deletion failed:", storageError.message);
          res.status(500).json({
            error: "Could not delete the stored document files.",
          });
          return;
        }
      }

      const { error: deleteError } = await supabase
        .from("documents")
        .delete()
        .eq("id", documentId)
        .eq("user_id", userId);

      if (deleteError) {
        console.error("Document deletion failed:", deleteError.message);
        res.status(500).json({
          error: "Could not delete the document record.",
        });
        return;
      }

      res.status(200).json({
        message: "Document deleted successfully.",
        documentId,
      });
    } catch (error) {
      console.error("Unexpected document deletion error:", error);

      res.status(500).json({
        error: "An unexpected error occurred while deleting the document.",
      });
    }
  }
);

// Process an uploaded document or a specific version.
router.post(
  "/:documentId/process",
  authenticateUser,
  async (req, res: Response) => {
    const authenticatedRequest = req as AuthenticatedRequest;

    if (!authenticatedRequest.supabase || !authenticatedRequest.userId) {
      res.status(401).json({
        error: "Authentication required. Please provide an access token.",
      });
      return;
    }

    const versionId = authenticatedRequest.body?.versionId;

    if (
      versionId !== undefined &&
      (typeof versionId !== "string" || !UUID_REGEX.test(versionId))
    ) {
      res.status(400).json({
        error: "Invalid document version ID.",
      });
      return;
    }

    try {
      const result = await processDocumentForUser({
        supabase: authenticatedRequest.supabase,
        userId: authenticatedRequest.userId,
        documentId: routeParam(authenticatedRequest.params.documentId),
        versionId,
      });

      res.status(200).json(result);
    } catch (error) {
      if (error instanceof ProcessingError) {
        res.status(error.statusCode).json({
          error: error.clientMessage,
        });
        return;
      }

      console.error("Unexpected document processing failure:", error);

      res.status(500).json({
        error: "Document processing failed.",
      });
    }
  }
);

// Chat with an uploaded document.
router.post(
  "/:documentId/chat",
  authenticateUser,
  async (req, res: Response) => {
    const authenticatedRequest = req as AuthenticatedRequest;

    if (!authenticatedRequest.supabase || !authenticatedRequest.userId) {
      res.status(401).json({
        error: "Authentication required. Please provide an access token.",
      });
      return;
    }

    try {
      const result = await chatWithDocument({
        supabase: authenticatedRequest.supabase,
        userId: authenticatedRequest.userId,
        documentId: routeParam(authenticatedRequest.params.documentId),
        question:
          typeof authenticatedRequest.body?.question === "string"
            ? authenticatedRequest.body.question
            : "",
      });

      res.status(200).json(result);
    } catch (error) {
      if (error instanceof ChatError) {
        res.status(error.statusCode).json({
          error: error.clientMessage,
        });
        return;
      }

      console.error("Unexpected document chat failure:", error);

      res.status(500).json({
        error: "Could not process your question.",
      });
    }
  }
);

function routeParam(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0];
  }

  return "";
}

export default router;
