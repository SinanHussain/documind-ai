import { chunkPages } from "../src/utils/chunkText";

const short = chunkPages([
  { pageNumber: 1, text: "   " },
  { pageNumber: 2, text: "Hello from page two." },
]);

if (short.length !== 1 || short[0].pageNumber !== 2 || short[0].content !== "Hello from page two.") {
  throw new Error("short page chunk failed");
}

const longText = Array.from({ length: 40 }, (_, index) => `word${index}`).join(" ");
const repeated = `${longText} `.repeat(30).trim();
const long = chunkPages([
  { pageNumber: 3, text: repeated },
  { pageNumber: 4, text: "" },
]);

if (long.length < 2) {
  throw new Error("expected multiple chunks");
}

if (long.some((chunk) => !chunk.content.trim())) {
  throw new Error("empty chunk created");
}

if (long.some((chunk) => chunk.pageNumber !== 3)) {
  throw new Error("page number was not preserved");
}

if (long.some((chunk) => chunk.content.length > 1000)) {
  throw new Error("chunk exceeded 1000 characters");
}

for (let index = 1; index < long.length; index += 1) {
  const previous = long[index - 1].content;
  const current = long[index].content;
  const overlap = previous.slice(-150);
  if (!current.startsWith(overlap.trim().slice(0, 40))) {
    throw new Error(`overlap missing at chunk ${index}`);
  }
  if (long[index].chunkIndex !== index) {
    throw new Error("chunk index is not sequential");
  }
}

console.log("chunk check ok", long.length, "chunks");
