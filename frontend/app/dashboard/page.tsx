
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

interface DocumentRecord {
  id: string;
  title: string;
  status: string;
  created_at: string;
}

interface ChatSource {
  source: number;
  chunkId: string;
  pageNumber: number | null;
  chunkIndex: number;
  similarity: number;
  excerpt: string;
}

export default function Dashboard() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<ChatSource[]>([]);
  const [chatError, setChatError] = useState("");
  const [chatting, setChatting] = useState(false);

  const [deletingDocumentId, setDeletingDocumentId] = useState("");
  const [documentMessage, setDocumentMessage] = useState("");

  const [replacingDocumentId, setReplacingDocumentId] = useState("");
  const [replacementMessage, setReplacementMessage] = useState("");

  const [profileOpen, setProfileOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement | null>(null);
  const replacementInputRef = useRef<HTMLInputElement | null>(null);
  const replacementTargetRef = useRef("");
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocuments = async (preferredId?: string) => {
    const { data, error } = await supabase
      .from("documents")
      .select("id, title, status, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Could not load documents:", error.message);
      return;
    }

    const loadedDocuments = (data || []) as DocumentRecord[];
    setDocuments(loadedDocuments);

    const preferredDocument = loadedDocuments.find(
      (item) => item.id === preferredId && item.status === "ready"
    );

    const currentDocument = loadedDocuments.find(
      (item) =>
        item.id === selectedDocumentId && item.status === "ready"
    );

    const firstReadyDocument = loadedDocuments.find(
      (item) => item.status === "ready"
    );

    setSelectedDocumentId(
      preferredDocument?.id ||
        currentDocument?.id ||
        firstReadyDocument?.id ||
        ""
    );
  };

  useEffect(() => {
    const checkUser = async () => {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        router.replace("/");
        return;
      }

      setEmail(data.user.email ?? "");
      await loadDocuments();
    };

    checkUser();
  }, [router]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  const handleUpload = async () => {
    if (!file) {
      setMessage("Please select a PDF or DOCX file.");
      return;
    }

    const fileName = file.name.toLowerCase();
    const isPdf = fileName.endsWith(".pdf");
    const isDocx = fileName.endsWith(".docx");

    if (!isPdf && !isDocx) {
      setMessage("Only PDF and DOCX files are supported.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setMessage("File size must be 10 MB or less.");
      return;
    }

    setUploading(true);
    setMessage("Uploading document...");

    let documentId: string | null = null;
    let storagePath: string | null = null;
    let storageUploaded = false;

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getSession();

      if (authError) throw authError;

      const session = authData.session;

      if (!session?.user || !session.access_token) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const userId = session.user.id;
      documentId = crypto.randomUUID();

      const mimeType = isPdf
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

      const { error: documentError } = await supabase
        .from("documents")
        .insert({
          id: documentId,
          user_id: userId,
          title: file.name,
          file_name: file.name,
          mime_type: mimeType,
          status: "processing",
        });

      if (documentError) {
        throw new Error(
          `Database error while creating document: ${documentError.message}`
        );
      }

      storagePath = `${userId}/${documentId}/${file.name}`;

      const { error: storageError } = await supabase.storage
        .from("documents")
        .upload(storagePath, file, {
          upsert: false,
          contentType: mimeType,
        });

      if (storageError) {
        throw new Error(`Storage upload error: ${storageError.message}`);
      }

      storageUploaded = true;

      const { data: version, error: versionError } = await supabase
        .from("document_versions")
        .insert({
          document_id: documentId,
          user_id: userId,
          version_number: 1,
          storage_path: storagePath,
          status: "processing",
        })
        .select("id")
        .single();

      if (versionError) {
        throw new Error(`Version creation error: ${versionError.message}`);
      }

      const { error: updateError } = await supabase
        .from("documents")
        .update({ active_version_id: version.id })
        .eq("id", documentId)
        .eq("user_id", userId);

      if (updateError) {
        throw new Error(`Document update error: ${updateError.message}`);
      }

      setMessage("Upload complete. Processing document...");

      const response = await fetch(
        `${BACKEND_URL}/api/documents/${documentId}/process`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Document processing failed.");
      }

      setMessage(
        `Document processed successfully! ${result.chunksCreated} text chunks created.`
      );

      setFile(null);
      setAnswer("");
      setSources([]);
      setSelectedDocumentId(documentId);

      if (uploadInputRef.current) {
        uploadInputRef.current.value = "";
      }

      await loadDocuments(documentId);

      console.log("Document processing completed:", result);
    } catch (error) {
      console.error("Document upload or processing error:", error);

      const errorMessage =
        error instanceof Error
          ? error.message
          : "An unexpected error occurred.";

      setMessage(errorMessage);

      if (documentId) {
        await supabase
          .from("documents")
          .delete()
          .eq("id", documentId);
      }

      if (storageUploaded && storagePath) {
        await supabase.storage
          .from("documents")
          .remove([storagePath]);
      }

      await loadDocuments();
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceVersion = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const newFile = event.target.files?.[0];
    const documentId = replacementTargetRef.current;

    event.target.value = "";

    if (!newFile || !documentId) return;

    const lowerName = newFile.name.toLowerCase();
    const isPdf = lowerName.endsWith(".pdf");
    const isDocx = lowerName.endsWith(".docx");

    if (!isPdf && !isDocx) {
      setReplacementMessage("Only PDF and DOCX files are supported.");
      return;
    }

    if (newFile.size > 10 * 1024 * 1024) {
      setReplacementMessage("File size must be 10 MB or less.");
      return;
    }

    setReplacingDocumentId(documentId);
    setReplacementMessage("Uploading new version...");
    setDocumentMessage("");

    let storagePath: string | null = null;
    let storageUploaded = false;
    let versionId: string | null = null;

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getSession();

      if (authError) throw authError;

      const session = authData.session;

      if (!session?.user || !session.access_token) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const userId = session.user.id;

      const { data: latestVersion, error: latestVersionError } =
        await supabase
          .from("document_versions")
          .select("version_number")
          .eq("document_id", documentId)
          .eq("user_id", userId)
          .order("version_number", { ascending: false })
          .limit(1)
          .maybeSingle();

      if (latestVersionError) throw latestVersionError;

      const nextVersionNumber =
        (latestVersion?.version_number ?? 0) + 1;

      const mimeType = isPdf
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

      storagePath = `${userId}/${documentId}/v${nextVersionNumber}/${newFile.name}`;

      const { error: storageError } = await supabase.storage
        .from("documents")
        .upload(storagePath, newFile, {
          upsert: false,
          contentType: mimeType,
        });

      if (storageError) {
        throw new Error(`Storage upload error: ${storageError.message}`);
      }

      storageUploaded = true;

      const { data: version, error: versionError } = await supabase
        .from("document_versions")
        .insert({
          document_id: documentId,
          user_id: userId,
          version_number: nextVersionNumber,
          storage_path: storagePath,
          status: "processing",
        })
        .select("id")
        .single();

      if (versionError) throw versionError;

      versionId = version.id;

      setReplacementMessage(
        `Version ${nextVersionNumber} uploaded. Processing...`
      );

      const response = await fetch(
        `${BACKEND_URL}/api/documents/${documentId}/process`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ versionId }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "New version processing failed.");
      }

      const { error: documentUpdateError } = await supabase
        .from("documents")
        .update({
          title: newFile.name,
          file_name: newFile.name,
          mime_type: mimeType,
        })
        .eq("id", documentId)
        .eq("user_id", userId);

      if (documentUpdateError) {
        console.error(
          "Version processed, but document title could not be updated:",
          documentUpdateError.message
        );
      }

      setReplacementMessage(
        `Version ${nextVersionNumber} processed successfully! ${result.chunksCreated} text chunks created.`
      );

      setSelectedDocumentId(documentId);
      setQuestion("");
      setAnswer("");
      setSources([]);
      setChatError("");

      await loadDocuments(documentId);
    } catch (error) {
      console.error("Version upload or processing error:", error);

      const errorMessage =
        error instanceof Error
          ? error.message
          : "An unexpected error occurred.";

      setReplacementMessage(errorMessage);

      if (versionId) {
        const { error: markFailedError } = await supabase
          .from("document_versions")
          .update({ status: "failed" })
          .eq("id", versionId);

        if (markFailedError) {
          console.error(
            "Could not mark the version as failed:",
            markFailedError.message
          );
        }
      }

      if (storageUploaded && storagePath && !versionId) {
        await supabase.storage
          .from("documents")
          .remove([storagePath]);
      }

      await loadDocuments(documentId);
    } finally {
      setReplacingDocumentId("");
      replacementTargetRef.current = "";
    }
  };

  const handleDeleteDocument = async (documentRecord: DocumentRecord) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${documentRecord.title}"?\n\nThis will permanently delete the document and its processed data.`
    );

    if (!confirmed) return;

    setDeletingDocumentId(documentRecord.id);
    setDocumentMessage("");

    try {
      const { data, error } = await supabase.auth.getSession();

      if (error) throw error;

      const session = data.session;

      if (!session?.access_token) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await fetch(
        `${BACKEND_URL}/api/documents/${documentRecord.id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not delete the document.");
      }

      if (selectedDocumentId === documentRecord.id) {
        setSelectedDocumentId("");
        setQuestion("");
        setAnswer("");
        setSources([]);
        setChatError("");
      }

      setDocumentMessage("Document deleted successfully.");

      await loadDocuments();
    } catch (error) {
      console.error("Document deletion error:", error);

      setDocumentMessage(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred while deleting the document."
      );
    } finally {
      setDeletingDocumentId("");
    }
  };

  const handleChat = async () => {
    if (!selectedDocumentId) {
      setChatError("Please select a processed document.");
      return;
    }

    if (!question.trim()) {
      setChatError("Please enter a question.");
      return;
    }

    setChatting(true);
    setChatError("");
    setAnswer("");
    setSources([]);

    try {
      const { data, error } = await supabase.auth.getSession();

      if (error) throw error;

      const session = data.session;

      if (!session?.access_token) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await fetch(
        `${BACKEND_URL}/api/documents/${selectedDocumentId}/chat`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ question: question.trim() }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not get an answer.");
      }

      setAnswer(result.answer);
      setSources(result.sources || []);
    } catch (error) {
      console.error("Document chat error:", error);

      setChatError(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred."
      );
    } finally {
      setChatting(false);
    }
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    await supabase.auth.signOut();
    router.replace("/");
  };

  const readyDocuments = documents.filter(
    (documentRecord) => documentRecord.status === "ready"
  );

  const selectedDocument = documents.find(
    (documentRecord) => documentRecord.id === selectedDocumentId
  );

  const formatFileSize = (size: number) => {
    return size < 1024 * 1024
      ? `${(size / 1024).toFixed(0)} KB`
      : `${(size / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <main
      className="app-shell"
      style={{
        fontFamily: "Inter, Segoe UI, system-ui, sans-serif",
      }}
    >
      <input
        ref={replacementInputRef}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={handleReplaceVersion}
        className="hidden"
      />

      <div className="dashboard-layout">
        <aside className="workspace-sidebar">
          <div className="sidebar-brand">
            <div className="brand-mark">D</div>
            <span>
              DocuMind <strong>AI</strong>
            </span>
          </div>

          <div className="sidebar-label">WORKSPACE</div>

          <nav className="sidebar-nav">
            <a href="#overview" className="sidebar-nav-link active">
              <span>⌂</span>
              Dashboard
            </a>

            <a href="#documents" className="sidebar-nav-link">
              <span>▤</span>
              My Documents
            </a>

            <a href="#chat" className="sidebar-nav-link">
              <span>✧</span>
              AI Assistant
            </a>

            <a href="#upload" className="sidebar-nav-link">
              <span>↑</span>
              Upload Files
            </a>
          </nav>

          <div className="sidebar-bottom">
            <div className="sidebar-help">
              <span>✦</span>
              <p>Your documents, understood with AI.</p>
            </div>
            <p className="sidebar-version">DOCUMIND AI · WORKSPACE</p>
          </div>
        </aside>

        <div className="main-panel">
          <header
            className="topbar"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "16px",
              minHeight: "76px",
              height: "auto",
              padding: "16px 28px",
              boxSizing: "border-box",
              position: "relative",
              zIndex: 20,
              overflow: "visible",
            }}
          >
            <div
              className="brand"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                flexShrink: 0,
              }}
            >
              <div className="brand-mark">D</div>
              <p className="brand-name">DocuMind AI</p>
            </div>

            <div
              ref={profileRef}
              style={{
                position: "relative",
                marginLeft: "auto",
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => setProfileOpen((open) => !open)}
                aria-label="Open profile menu"
                aria-expanded={profileOpen}
                style={{
                  width: "42px",
                  height: "42px",
                  borderRadius: "50%",
                  border: "1px solid #5e4749",
                  background: "#5e4749",
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  fontSize: "19px",
                  fontWeight: 600,
                }}
              >
                {email ? email.charAt(0).toUpperCase() : "U"}
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 12px)",
                    right: 0,
                    width: "260px",
                    maxWidth: "calc(100vw - 32px)",
                    padding: "16px",
                    borderRadius: "12px",
                    background: "#f7faf6",
                    border: "1px solid #c5d4c2",
                    boxShadow: "0 12px 32px rgba(94,71,73,0.15)",
                    zIndex: 100,
                    color: "#34292a",
                  }}
                >
                  <p
                    style={{
                      fontSize: "12px",
                      color: "#796d6e",
                      marginBottom: "7px",
                    }}
                  >
                    SIGNED IN AS
                  </p>

                  <p
                    style={{
                      fontSize: "14px",
                      fontWeight: 500,
                      color: "#34292a",
                      overflowWrap: "anywhere",
                      marginBottom: "16px",
                    }}
                  >
                    {email || "User"}
                  </p>

                  <div
                    style={{
                      height: "1px",
                      background: "#c5d4c2",
                      marginBottom: "12px",
                    }}
                  />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      border: "none",
                      borderRadius: "8px",
                      background: "transparent",
                      color: "#b45353",
                      textAlign: "left",
                      fontSize: "14px",
                      cursor: "pointer",
                    }}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </header>

          <div className="page-content">
            <section id="overview" className="welcome-section">
              <div>
                <h1>Document workspace</h1>
                <p className="welcome-description">
                  Upload documents, manage your files, and ask questions with AI.
                </p>
              </div>
            </section>

            <section id="upload" className="panel upload-panel">
              <div className="section-heading">
                <div>
                  <h2>Upload a document</h2>
                  <p className="section-description">
                    Select a PDF or DOCX file to get started.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="drop-zone"
                onClick={() => uploadInputRef.current?.click()}
                disabled={uploading || replacingDocumentId !== ""}
              >
                <span className="upload-icon">↑</span>
                <span className="drop-title">
                  {file ? file.name : "Choose a file to upload"}
                </span>
                <span className="drop-description">
                  Click to browse your computer
                </span>
                <span className="file-types">
                  <span>PDF</span>
                  <span>DOCX</span>
                  <span>MAX 10 MB</span>
                </span>
              </button>

              <input
                ref={uploadInputRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setMessage("");
                }}
                disabled={uploading || replacingDocumentId !== ""}
                className="hidden"
              />

              {file && (
                <div className="selected-file">
                  <div className="file-icon">FILE</div>
                  <div className="selected-file-info">
                    <p>{file.name}</p>
                    <span>{formatFileSize(file.size)}</span>
                  </div>
                  <button
                    type="button"
                    className="remove-file"
                    onClick={() => {
                      setFile(null);
                      setMessage("");
                      if (uploadInputRef.current) {
                        uploadInputRef.current.value = "";
                      }
                    }}
                    disabled={uploading}
                  >
                    ×
                  </button>
                </div>
              )}

              <div className="upload-footer">
                <p>PDF and DOCX · Maximum size: 10 MB</p>
                <button
                  onClick={handleUpload}
                  disabled={
                    uploading ||
                    replacingDocumentId !== "" ||
                    !file
                  }
                  className="primary-button"
                >
                  {uploading ? "Processing..." : "Upload document"}
                </button>
              </div>

              {message && (
                <div
                  className={`feedback-message ${
                    message.toLowerCase().includes("successfully")
                      ? "success"
                      : message.toLowerCase().includes("error") ||
                          message.toLowerCase().includes("could not") ||
                          message.toLowerCase().includes("failed")
                        ? "error"
                        : "info"
                  }`}
                >
                  {message}
                </div>
              )}
            </section>

            <section id="documents" className="panel documents-panel">
              <div className="section-heading">
                <div>
                  <h2>Your documents</h2>
                  <p className="section-description">
                    View and manage your uploaded documents.
                  </p>
                </div>
                <span className="document-total">
                  {documents.length} {documents.length === 1 ? "FILE" : "FILES"}
                </span>
              </div>

              {documentMessage && (
                <div className="feedback-message info">
                  {documentMessage}
                </div>
              )}

              {replacementMessage && (
                <div
                  className={`feedback-message ${
                    replacementMessage.toLowerCase().includes("successfully")
                      ? "success"
                      : replacementMessage.toLowerCase().includes("could not") ||
                          replacementMessage.toLowerCase().includes("failed") ||
                          replacementMessage.toLowerCase().includes("error")
                        ? "error"
                        : "info"
                  }`}
                >
                  {replacementMessage}
                </div>
              )}

              {documents.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">▤</div>
                  <h3>No documents yet</h3>
                  <p>Upload your first document to start chatting with it.</p>
                  <a href="#upload" className="text-link">
                    Upload your first document
                  </a>
                </div>
              ) : (
                <div className="document-list">
                  {documents.map((documentRecord) => (
                    <article
                      key={documentRecord.id}
                      className={`document-row ${
                        selectedDocumentId === documentRecord.id
                          ? "selected-document"
                          : ""
                      }`}
                    >
                      <div className="document-file-icon">
                        {documentRecord.title.toLowerCase().endsWith(".docx")
                          ? "DOC"
                          : "PDF"}
                      </div>

                      <div className="document-info">
                        <p className="document-name">
                          {documentRecord.title}
                        </p>
                        <p className="document-date">
                          Added{" "}
                          {new Date(
                            documentRecord.created_at
                          ).toLocaleString()}
                        </p>
                      </div>

                      <span
                        className={`status-badge status-${documentRecord.status}`}
                      >
                        <span className="status-dot" />
                        {documentRecord.status}
                      </span>

                      <div className="document-actions">
                        {documentRecord.status === "ready" && (
                          <button
                            onClick={() => {
                              setSelectedDocumentId(documentRecord.id);
                              setAnswer("");
                              setSources([]);
                              setChatError("");
                              document.getElementById("chat")?.scrollIntoView({
                                behavior: "smooth",
                              });
                            }}
                            className="secondary-button"
                          >
                            Chat
                          </button>
                        )}

                        <button
                          onClick={() => {
                            replacementTargetRef.current = documentRecord.id;
                            setReplacementMessage("");
                            replacementInputRef.current?.click();
                          }}
                          disabled={
                            uploading ||
                            chatting ||
                            deletingDocumentId !== "" ||
                            replacingDocumentId !== "" ||
                            documentRecord.status !== "ready"
                          }
                          className="secondary-button"
                        >
                          {replacingDocumentId === documentRecord.id
                            ? "Uploading..."
                            : "+ Version"}
                        </button>

                        <button
                          onClick={() =>
                            handleDeleteDocument(documentRecord)
                          }
                          disabled={
                            uploading ||
                            chatting ||
                            deletingDocumentId !== "" ||
                            replacingDocumentId !== ""
                          }
                          className="delete-button"
                        >
                          {deletingDocumentId === documentRecord.id
                            ? "Deleting..."
                            : "Delete"}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section id="chat" className="panel chat-panel">
              <div className="section-heading">
                <div>
                  <h2>Chat with your documents</h2>
                  <p className="section-description">
                    Ask questions and get answers based on your files.
                  </p>
                </div>
                <div className="ai-pill">AI ASSISTANT</div>
              </div>

              <div className="chat-document-selector">
                <label htmlFor="document-select">SELECT DOCUMENT</label>
                <select
                  id="document-select"
                  value={selectedDocumentId}
                  onChange={(event) => {
                    setSelectedDocumentId(event.target.value);
                    setAnswer("");
                    setSources([]);
                    setChatError("");
                  }}
                  className="document-select"
                >
                  <option value="">Choose a processed document</option>
                  {readyDocuments.map((documentRecord) => (
                    <option
                      key={documentRecord.id}
                      value={documentRecord.id}
                    >
                      {documentRecord.title}
                    </option>
                  ))}
                </select>

                {selectedDocument && (
                  <span className="selected-ready">
                    <span className="status-dot" />
                    Ready
                  </span>
                )}
              </div>

              <div className="chat-conversation">
                {!answer && !chatting && (
                  <div className="chat-welcome">
                    <div className="chat-welcome-icon">✧</div>
                    <h3>What would you like to know?</h3>
                    <p>
                      Select a document and ask a question about its content.
                    </p>
                    <div className="suggestion-chips">
                      <span>Summarize this document</span>
                      <span>Find key information</span>
                      <span>Explain the main points</span>
                    </div>
                  </div>
                )}

                {chatting && (
                  <div className="loading-answer">
                    <span className="loading-spinner" />
                    <p>Reading your document and preparing an answer...</p>
                  </div>
                )}

                {chatError && (
                  <div className="feedback-message error">
                    {chatError}
                  </div>
                )}

                {answer && (
                  <div className="answer-container">
                    <div className="answer-heading">
                      <div className="answer-avatar">✦</div>
                      <div>
                        <p>DocuMind AI</p>
                        <span>Answer based on your document</span>
                      </div>
                    </div>

                    <div className="answer-content">{answer}</div>

                    {sources.length > 0 && (
                      <div className="sources-section">
                        <div className="sources-heading">
                          <h3>Sources</h3>
                          <span>{sources.length} references</span>
                        </div>

                        <div className="source-list">
                          {sources.map((source) => (
                            <article
                              key={source.chunkId}
                              className="source-card"
                            >
                              <div className="source-topline">
                                <span className="source-number">
                                  Source {source.source}
                                </span>
                                <span className="source-page">
                                  {source.pageNumber !== null
                                    ? `Page ${source.pageNumber}`
                                    : "Page unavailable"}
                                </span>
                              </div>
                              <p>{source.excerpt}</p>
                            </article>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="chat-input-area">
                <textarea
                  id="question"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();

                      if (
                        !chatting &&
                        selectedDocumentId &&
                        question.trim()
                      ) {
                        handleChat();
                      }
                    }
                  }}
                  placeholder="Ask anything about your document..."
                  rows={2}
                  maxLength={2000}
                  disabled={chatting || replacingDocumentId !== ""}
                />

                <button
                  onClick={handleChat}
                  disabled={
                    chatting ||
                    replacingDocumentId !== "" ||
                    !selectedDocumentId ||
                    !question.trim()
                  }
                  className="send-button"
                  title="Send question"
                >
                  {chatting ? "..." : "↑"}
                </button>
              </div>

              <p className="chat-hint">
                Press Enter to send · Shift + Enter for a new line
              </p>
            </section>

            <footer className="page-footer">
              <span>DocuMind AI</span>
              <span>AI-powered document chat</span>
            </footer>
          </div>
        </div>
      </div>
    </main>
  );
}
