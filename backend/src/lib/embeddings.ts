
import { GoogleGenAI } from "@google/genai";

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 1536;
const EMBEDDING_BATCH_SIZE = 64;

type EmbeddingTask =
  | "RETRIEVAL_DOCUMENT"
  | "RETRIEVAL_QUERY";

export class EmbeddingRequestError extends Error {
  constructor() {
    super("Embedding request failed");
    this.name = "EmbeddingRequestError";
  }
}

export async function createEmbeddings(
  inputs: string[],
  taskType: EmbeddingTask = "RETRIEVAL_DOCUMENT"
): Promise<number[][]> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.error("Gemini API key is missing.");
    throw new EmbeddingRequestError();
  }

  if (inputs.length === 0) {
    return [];
  }

  const client = new GoogleGenAI({ apiKey });
  const vectors: number[][] = [];

  try {
    for (
      let offset = 0;
      offset < inputs.length;
      offset += EMBEDDING_BATCH_SIZE
    ) {
      const batch = inputs.slice(
        offset,
        offset + EMBEDDING_BATCH_SIZE
      );

      const response = await client.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: batch,
        config: {
          taskType,
          outputDimensionality: EMBEDDING_DIMENSIONS,
        },
      });

      if (
        !response.embeddings ||
        response.embeddings.length !== batch.length
      ) {
        throw new Error("Embedding response count mismatch.");
      }

      for (const item of response.embeddings) {
        const embedding = item.values;

        if (
          !embedding ||
          embedding.length !== EMBEDDING_DIMENSIONS
        ) {
          throw new Error("Embedding dimensions do not match.");
        }

        const magnitude = Math.sqrt(
          embedding.reduce(
            (sum, value) => sum + value * value,
            0
          )
        );

        if (magnitude === 0) {
          throw new Error("Invalid zero-magnitude embedding.");
        }

        vectors.push(
          embedding.map((value) => value / magnitude)
        );
      }
    }
  } catch (error) {
    console.error(
      "Gemini embedding error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    throw new EmbeddingRequestError();
  }

  return vectors;
}
