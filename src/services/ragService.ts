import pdf from "pdf-parse";
import { ObjectId } from "mongodb";
import { chunks, documents, type ChunkDoc } from "../models/db.js";

const OLLAMA_URL = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(
  /\/$/,
  "",
);
const EMBEDDING_MODEL = process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text";
const CHUNK_SIZE = Number(process.env.CHUNK_SIZE || 1000);
const CHUNK_OVERLAP = Number(process.env.CHUNK_OVERLAP || 150);

function splitText(text: string): string[] {
  const normalized = text
    .replace(/\r/g, "")
    .replace(/[\t ]+/g, " ")
    .trim();
  if (!normalized) return [];
  const result: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + CHUNK_SIZE, normalized.length);
    if (end < normalized.length) {
      const boundary = normalized.lastIndexOf(" ", end);
      if (boundary > start + Math.floor(CHUNK_SIZE * 0.6)) end = boundary;
    }
    const part = normalized.slice(start, end).trim();
    if (part) result.push(part);
    if (end >= normalized.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }
  return result;
}

async function embed(text: string): Promise<number[]> {
  const response = await fetch(`${OLLAMA_URL}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: text }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok)
    throw new Error(`Ollama embedding failed (${response.status})`);
  const body = (await response.json()) as { embeddings?: number[][] };
  const vector = body.embeddings?.[0];
  if (!vector?.length || vector.some((n) => !Number.isFinite(n)))
    throw new Error("Ollama returned an invalid embedding");
  return vector;
}

export async function ingestPdf(args: {
  buffer: Buffer;
  ownerId: string;
  documentId: ObjectId;
  documentName: string;
}): Promise<number> {
  if (args.buffer.subarray(0, 5).toString("ascii") !== "%PDF-")
    throw new Error("Uploaded file is not a valid PDF");

  // Capture text page-by-page so citations retain the correct PDF page number.
  // pdf-parse extracts selectable text; it does not provide OCR for scanned pages.
  const pageTexts: string[] = [];
  await pdf(args.buffer, {
    pagerender: async (pageData: {
      getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
    }) => {
      const content = await pageData.getTextContent();
      const pageText = content.items
        .map((item) => item.str || "")
        .join(" ")
        .trim();
      pageTexts.push(pageText);
      return pageText;
    },
  });
  const pages = pageTexts;
  const pending: Omit<ChunkDoc, "_id">[] = [];
  let chunkIndex = 0;

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const pageChunks = splitText(pages[pageIndex]);
    for (const text of pageChunks) {
      const embedding = await embed(text);
      pending.push({
        ownerId: args.ownerId,
        documentId: args.documentId.toHexString(),
        documentName: args.documentName,
        pageNumber: pageIndex + 1,
        chunkIndex: chunkIndex++,
        text,
        embedding,
        embeddingModel: EMBEDDING_MODEL,
        createdAt: new Date(),
      });
    }
  }

  if (!pending.length)
    throw new Error(
      "No extractable text found in PDF. Scanned PDFs require OCR.",
    );
  // Bulk insert in bounded batches to avoid oversized MongoDB operations.
  for (let i = 0; i < pending.length; i += 100) {
    await chunks().insertMany(pending.slice(i, i + 100));
  }
  await documents().updateOne(
    { _id: args.documentId, ownerId: args.ownerId },
    {
      $set: {
        status: "completed",
        chunkCount: pending.length,
        updatedAt: new Date(),
      },
      $unset: { processingError: "" },
    },
  );
  return pending.length;
}

export async function embedQuestion(question: string): Promise<number[]> {
  return embed(question);
}
