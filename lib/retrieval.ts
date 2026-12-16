// Retrieval — finds the saved chunks most relevant to a question. Server only.

import { openai } from "@ai-sdk/openai";
import { embed } from "ai";
import { supabase } from "@/lib/supabase";
import type { RetrievedChunk } from "@/types";

type MatchRow = { file_name: string; page_number: number; content: string; similarity: number };

export async function findRelevantChunks(question: string): Promise<RetrievedChunk[]> {
  // 1. Turn the question into a vector. This MUST be the same model used in
  //    lib/embeddings.ts: vectors from different models can't be compared.
  const { embedding } = await embed({
    model: openai.embedding("text-embedding-3-small"),
    value: question,
  });

  // 2. Ask Postgres for the 5 closest chunks (see match_chunks in schema.sql).
  const { data, error } = await supabase.rpc("match_chunks", {
    query_embedding: JSON.stringify(embedding),
    match_count: 5,
  });
  if (error) throw new Error(`Document search failed: ${error.message}`);

  const chunks = (data as MatchRow[]).map((row) => ({
    fileName: row.file_name,
    pageNumber: row.page_number,
    content: row.content,
    similarity: row.similarity,
  }));

  // 3. In development, print the search to the terminal so you can watch it work.
  if (process.env.NODE_ENV === "development") {
    console.log(`\n[search] "${question}"`);
    for (const c of chunks) {
      const preview = c.content.slice(0, 60).replace(/\s+/g, " ");
      console.log(`  ${c.similarity.toFixed(3)}  ${c.fileName} p.${c.pageNumber}  ${preview}…`);
    }
  }

  return chunks;
}
