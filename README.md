# ViralLens — Chat With Your Documents

A full-stack AI-powered document chat application that allows users to upload their documents and ask questions about their contents. Answers are generated using retrieved document context and include source references.

## Features

- User authentication and private document access.
- Upload and process PDF and DOCX documents.
- Extract document text and divide it into searchable chunks.
- Generate embeddings and retrieve relevant document sections.
- Ask questions using a retrieval-augmented generation (RAG) workflow.
- Display source references alongside answers.
- Support document versions so updated documents can replace previous context.
- Delete documents through the application.

## Tech Stack

### Frontend
- Next.js 16
- React 19
- TypeScript
- Tailwind CSS
- Supabase JavaScript client

### Backend
- Node.js
- Express 5
- TypeScript
- Supabase
- Gemini API
- OpenAI SDK
- PDF.js
- Mammoth
- Multer
- Zod

## Project Structure

```text
virallens-document-chat/
├── backend/
│   ├── scripts/
│   └── src/
│       ├── lib/
│       ├── middleware/
│       ├── routes/
│       ├── services/
│       ├── utils/
│       └── server.ts
├── frontend/
│   ├── app/
│   │   └── dashboard/
│   └── lib/
├── package.json
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 22 or a compatible supported version
- npm
- A Supabase project
- Gemini API credentials
- OpenAI API credentials

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd virallens-document-chat
```

### 2. Install dependencies

```bash
npm install
npm install --prefix frontend
npm install --prefix backend
```

### 3. Configure environment variables

Create a `.env` file in the project root.

Add the following variables using your own credentials:

```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_ANON_KEY=your_supabase_anon_key
OPENAI_API_KEY=your_openai_api_key
GEMINI_API_KEY=your_gemini_api_key
```

Never commit `.env` or expose API keys in source code.

### 4. Start the application

From the project root, run:

```bash
npm run dev
```

This starts both applications:

- Frontend: http://localhost:3000
- Backend: http://localhost:5000

If port 3000 is already occupied, stop the existing Next.js process before starting another development server.

### 5. Build the application

From the project root:

```bash
npm run build
```

This builds the frontend and backend.

## How It Works

### Document Processing

1. An authenticated user uploads a document.
2. The backend extracts its text.
3. Extracted content is divided into smaller chunks.
4. Embeddings are generated for the chunks.
5. The chunks and their metadata are stored in Supabase.
6. Document versions are tracked so processing a new version can replace the active retrieval context.

### Question Answering

1. The authenticated user asks a question about a document.
2. The backend retrieves relevant chunks using vector similarity search.
3. Retrieved content is supplied to the language model as context.
4. The model generates an answer grounded in the retrieved content.
5. Source references are returned with the answer.

The application is designed to avoid unsupported answers when relevant information cannot be found in the available document context.

## Architecture and Design Decisions

- **Retrieval-augmented generation:** Answers use retrieved document content rather than relying only on the language model's general knowledge.
- **Source references:** Retrieved document sections are associated with answers to improve transparency.
- **User-scoped access:** Authentication and user-specific database access are used to separate document data.
- **Version-aware processing:** Document versions are tracked to prevent outdated content from remaining the active retrieval context.
- **Separate frontend and backend:** Next.js handles the user interface while Express handles document processing and AI workflows.
- **Supabase:** Used for authentication, database operations, vector retrieval, and document storage.

## Limitations and Trade-offs

- Complex PDF layouts, scanned documents, and table-heavy content may not be extracted with perfect structural accuracy.
- Retrieval quality depends on document extraction, chunking, embedding quality, and similarity matching.
- Answers may be incomplete when relevant information is not successfully extracted or retrieved.
- The current implementation focuses on document question answering rather than advanced document comparison or collaborative editing.
- Large documents may require additional processing and performance optimization.

## Not Implemented

- OCR for scanned PDFs.
- Advanced table reconstruction and layout-aware extraction.
- Comprehensive evaluation of retrieval accuracy across large document collections.
- Automated load and performance testing.
- A production deployment and monitoring pipeline.

These areas were kept outside the current implementation scope to prioritize the core upload, processing, retrieval, and chat workflow.

## Biggest Risks

1. **Extraction accuracy:** Incorrect extraction, particularly from complex tables, can affect downstream answers.
2. **Retrieval quality:** Relevant information may not always appear among the retrieved chunks.
3. **Answer reliability:** The language model may produce incomplete or unsupported responses despite contextual instructions.
4. **Privacy and deletion:** Production use requires thorough verification of database policies, storage deletion, derived data cleanup, and access controls.
5. **Scalability:** Large files and concurrent processing require further performance testing.

## Verification

The following workflows were manually tested during development:

- Application startup with frontend and backend.
- Frontend and backend production builds.
- Document upload and processing.
- Document question answering with source references.
- Questions about information not present in the document.
- Updated document versions and retrieval of updated content.
- Separate user accounts showing separate document lists.
- Document deletion through the application.

These checks are development tests, not a substitute for a complete security audit or production-scale evaluation.

## AI-Assisted Development

AI coding assistance was used during development for implementation support, debugging, and exploring solutions. The final code and behavior were tested through local builds and manual application workflows.

See `AI_WORKFLOW.md` for details about the ChatGPT-assisted development workflow and verification process.

---

Built as part of the ViralLens take-home assignment: **Chat With Your Documents**.
