
import dotenv from "dotenv";

// Load environment variables before importing application modules.
dotenv.config({ path: "../.env" });

import express from "express";
import cors from "cors";
import helmet from "helmet";
import documentsRouter from "./routes/documents";

const app = express();
const PORT = Number(process.env.PORT) || 5000;

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
  })
);

// Request parsing
app.use(express.json());

// Health check endpoint
app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "success",
    message: "DocuMind AI backend is running!",
  });
});

// Document processing routes
app.use("/api/documents", documentsRouter);

// Start server
app.listen(PORT, () => {
  console.log(`DocuMind AI backend running at http://localhost:${PORT}`);
});
