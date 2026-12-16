import { test } from "node:test";
import assert from "node:assert/strict";
import { ingestDocument, NoTextError } from "../lib/ingest.ts";

type Row = { documentId: string; text: string; pageNumber: number; embedding: number[] };

// In-memory stand-in for Supabase.
function memoryStore() {
  const documents = new Map<string, string>();
  const rows: Row[] = [];
  return {
    documents,
    rows,
    async createDocument(fileName: string) {
      documents.set("doc-1", fileName);
      return "doc-1";
    },
    async insertChunks(documentId: string, chunks: Omit<Row, "documentId">[]) {
      rows.push(...chunks.map((c) => ({ documentId, ...c })));
    },
    async deleteDocument(id: string) {
      documents.delete(id);
    },
  };
}
const embed = async (chunks: { text: string; pageNumber: number }[]) =>
  chunks.map((c) => ({ ...c, embedding: [1] }));

test("saves the document and its chunks with 1-based page numbers", async () => {
  const store = memoryStore();
  const result = await ingestDocument("a.pdf", ["one", "two"], { store, embed });
  assert.deepEqual(result, { documentId: "doc-1", chunkCount: 2 });
  assert.equal(store.documents.get("doc-1"), "a.pdf");
  assert.deepEqual(store.rows, [
    { documentId: "doc-1", text: "one", pageNumber: 1, embedding: [1] },
    { documentId: "doc-1", text: "two", pageNumber: 2, embedding: [1] },
  ]);
});

test("rejects a PDF with no text and saves nothing", async () => {
  const store = memoryStore();
  await assert.rejects(ingestDocument("scan.pdf", ["", " "], { store, embed }), NoTextError);
  assert.equal(store.documents.size, 0);
});

test("saves nothing when embedding fails", async () => {
  const store = memoryStore();
  const failing = async () => { throw new Error("openai down"); };
  await assert.rejects(ingestDocument("a.pdf", ["one"], { store, embed: failing }), /openai down/);
  assert.equal(store.documents.size, 0);
});

test("removes the document when saving chunks fails", async () => {
  const store = memoryStore();
  store.insertChunks = async () => { throw new Error("insert failed"); };
  await assert.rejects(ingestDocument("a.pdf", ["one"], { store, embed }), /insert failed/);
  assert.equal(store.documents.size, 0);
});

test("reports the original error even if cleanup also fails", async () => {
  const store = memoryStore();
  store.insertChunks = async () => { throw new Error("insert failed"); };
  store.deleteDocument = async () => { throw new Error("cleanup failed"); };
  await assert.rejects(ingestDocument("a.pdf", ["one"], { store, embed }), /insert failed/);
});
