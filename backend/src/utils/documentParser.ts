
import mammoth from "mammoth";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface ExtractedDocument {
  text: string;
  pages: ExtractedPage[];
}

export async function extractDocumentText(
  fileBuffer: Buffer,
  fileName: string
): Promise<ExtractedDocument> {
  const extension = fileName.toLowerCase().split(".").pop();

  if (extension === "pdf") {
    const pdf = await getDocument({
      data: new Uint8Array(fileBuffer),
    }).promise;

    const pages: ExtractedPage[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();

      const pageText = content.items
        .map((item) => {
          if ("str" in item) {
            return item.str;
          }
          return "";
        })
        .join(" ")
        .trim();

      pages.push({
        pageNumber,
        text: pageText,
      });
    }

    return {
      text: pages.map((page) => page.text).join("\n\n"),
      pages,
    };
  }

  if (extension === "docx") {
    const result = await mammoth.extractRawText({
      buffer: fileBuffer,
    });

    return {
      text: result.value.trim(),
      pages: [
        {
          pageNumber: 1,
          text: result.value.trim(),
        },
      ],
    };
  }

  throw new Error("Unsupported file format. Use PDF or DOCX.");
}
