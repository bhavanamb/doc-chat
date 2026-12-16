// Embedding generation — calls OpenAI to turn text chunks into vectors.

import { openai } from "@ai-sdk/openai";
import { embedMany, type EmbeddingModel } from "ai";
import type { Chunk } from "./chunking.ts";

export type EmbeddedChunk = Chunk & { embedding: number[] };

// OpenAI caps the total tokens per embedding request. embedMany only splits by
// item count (2048), which can exceed that cap, so we use smaller batches.
const BATCH_SIZE = 200;

// `model` is a parameter so tests can pass a fake one. Its output size must
// match the vector(1536) column in supabase/schema.sql.
export async function embedChunks(
  chunks: Chunk[],
  model: EmbeddingModel = openai.embedding("text-embedding-3-small")
): Promise<EmbeddedChunk[]> {
  const result: EmbeddedChunk[] = [];

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    // embeddings come back in the same order as values, so index j lines up.
    const { embeddings } = await embedMany({ model, values: batch.map((c) => c.text) });
    result.push(...batch.map((c, j) => ({ ...c, embedding: embeddings[j] })));
  }

  return result;
}
