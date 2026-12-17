# DocuMind AI — AI-Powered Document Assistant

DocuMind AI is a full-stack AI-powered document assistant that enables users to upload PDF and DOCX files and ask questions about their contents. Built using Retrieval-Augmented Generation (RAG), it retrieves relevant document content to generate context-aware answers with source references.

## Features

- **User Authentication:** Secure authentication and private, user-specific document access.
- **Document Upload:** Upload and process PDF and DOCX documents.
- **Text Extraction:** Extract document content and divide it into searchable chunks.
- **Semantic Search:** Generate embeddings and retrieve relevant document sections.
- **AI-Powered Q&A:** Ask questions about uploaded documents using a RAG workflow.
- **Source References:** Display relevant source references alongside generated answers.
- **Document Versioning:** Replace previous document context when updated versions are processed.
- **Document Management:** View and delete uploaded documents.

## Tech Stack

### Frontend
- Next.js 16
- React 19
- TypeScript
- Tailwind CSS
- Supabase JavaScript Client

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
documind-ai/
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

### 1. Clone the Repository

```bash
git clone https://github.com/SinanHussain/documind-ai.git
cd documind-ai
```

### 2. Install Dependencies

```bash
npm install
npm install --prefix frontend
npm install --prefix backend
```

### 3. Configure Environment Variables

Create the required environment files and configure your credentials.

Example:

```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_ANON_KEY=your_supabase_anon_key
OPENAI_API_KEY=your_openai_api_key
GEMINI_API_KEY=your_gemini_api_key
```

Make sure each variable is placed in the environment file expected by the corresponding application.

**Security:** Never commit `.env` files or expose API keys in source code.

### 4. Run the Application

From the project root, execute:

```bash
npm run dev
```

This starts both applications:

- Frontend: http://localhost:3000
- Backend: http://localhost:5000

If port 3000 or 5000 is already occupied, stop the process using that port before restarting the application.

### 5. Build the Application

From the project root:

```bash
npm run build
```

This runs the configured production build scripts for the frontend and backend.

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
2.