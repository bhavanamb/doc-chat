// Saves documents and chunks to Supabase. Server only (uses the service role key).

import { supabase } from "./supabase";
import type { DocumentStore } from "./ingest";

// Each embedding is ~20 KB as JSON, so insert in batches to keep requests small.
const INSERT_BATCH_SIZE = 100;

// supabase-js returns errors instead of throwing them, so every call must check.
export const documentStore: DocumentStore = {
  async createDocument(fileName) {
    const { data, error } = await supabase
      .from("documents")
      .insert({ file_name: fileName })
      .select("id")
      .single();
    if (error) throw new Error(`Could not save document: ${error.message}`);
    return data.id;
  },

  async insertChunks(documentId, chunks) {
    for (let i = 0; i < chunks.length; i += INSERT_BATCH_SIZE) {
      const rows = chunks.slice(i, i + INSERT_BATCH_SIZE).map((c) => ({
        document_id: documentId,
        content: c.text,
        page_number: c.pageNumber,
        // pgvector's text format, "[0.1,0.2,...]", matches JSON array syntax.
        embedding: JSON.stringify(c.embedding),
      }));
      const { error } = await supabase.from("chunks").insert(rows);
      if (error) throw new Error(`Could not save chunks: ${error.message}`);
    }
  },

  async deleteDocument(documentId) {
    const { error } = await supabase.from("documents").delete().eq("id", documentId);
    if (error) throw new Error(`Could not delete document: ${error.message}`);
  },
};
