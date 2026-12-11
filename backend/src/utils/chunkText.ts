import { ExtractedPage } from "./documentParser";

export const CHUNK_SIZE = 1000;
export const CHUNK_OVERLAP = 150;

export interface TextChunk {
  content: string;
  pageNumber: number;
  chunkIndex: number;
}

/**
 * Splits each page into chunks of about 1,000 characters with about 150
 * characters of overlap. Page numbers stay with the page the text came from.
 */
export function chunkPages(pages: ExtractedPage[]): TextChunk[] {
  const chunks: TextChunk[] = [];

  for (const page of pages) {
    const normalized = page.text.replace(/\s+/g, " ").trim();
    if (!normalized) {
      continue;
    }

    for (const content of splitWithOverlap(normalized)) {
      chunks.push({
        content,
        pageNumber: page.pageNumber,
        chunkIndex: chunks.length,
      });
    }
  }

  return chunks;
}

function splitWithOverlap(text: string): string[] {
  if (text.length <= CHUNK_SIZE) {
    return [text];
  }

  const parts: string[] = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + CHUNK_SIZE, text.length);

    if (end < text.length) {
      const breakAt = text.lastIndexOf(" ", end);
      if (breakAt > start + CHUNK_SIZE / 2) {
        end = breakAt;
      }
    }

    const piece = text.slice(start, end).trim();
    if (piece) {
      parts.push(piece);
    }

    if (end >= text.length) {
      break;
    }

    const nextStart = end - CHUNK_OVERLAP;
    start = nextStart > start ? nextStart : end;
  }

  return parts;
}
