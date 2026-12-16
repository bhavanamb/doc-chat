// The ingest pipeline: page texts → chunks → embeddings → database.
//
// The database and embedding function are passed in rather than imported, so
// tests can run the whole pipeline without calling Supabase or OpenAI.

import { chunkText, type Chunk } from "./chunking.ts";
import type { EmbeddedChunk } from "./embeddings.ts";

export interface DocumentStore {
  createDocument(fileName: string): Promise<string>; // returns the new id
  insertChunks(documentId: string, chunks: EmbeddedChunk[]): Promise<void>;
  deleteDocument(documentId: string): Promise<void>;
}

/** Thrown when a PDF has no extractable text, e.g. a scan made of images. */
export class NoTextError extends Error {}

export async function ingestDocument(
  fileName: string,
  pages: string[],
  deps: {
    store: DocumentStore;
    embed: (chunks: Chunk[]) => Promise<EmbeddedChunk[]>;
  }
): Promise<{ documentId: string; chunkCount: number }> {
  const { store, embed } = deps;

  const chunks = chunkText(pages.map((text, i) => ({ text, pageNumber: i + 1 })));
  if (chunks.length === 0) {
    throw new NoTextError("No text found in this PDF. Scanned PDFs aren't supported yet.");
  }

  // Embed before touching the database, so an OpenAI failure leaves nothing behind.
  const embedded = await embed(chunks);

  const documentId = await store.createDocument(fileName);
  try {
    await store.insertChunks(documentId, embedded);
  } catch (err) {
    // Don't leave a half-saved document. Deleting it also deletes any chunks
    // already inserted (ON DELETE CASCADE in schema.sql).
    try {
      await store.deleteDocument(documentId);
    } catch (cleanupErr) {
      console.error("[ingest] cleanup failed for document", documentId, cleanupErr);
    }
    throw err;
  }

  return { documentId, chunkCount: embedded.length };
}
