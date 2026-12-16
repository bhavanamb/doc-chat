import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkText } from "../lib/chunking.ts";

test("keeps a short page as one chunk with its page number", () => {
  assert.deepEqual(chunkText([{ text: "  hello world ", pageNumber: 3 }]), [
    { text: "hello world", pageNumber: 3 },
  ]);
});

test("repeats the overlap at the start of the next chunk", () => {
  const chunks = chunkText([{ text: "abcdefghij", pageNumber: 1 }], { chunkSize: 6, overlap: 2 });
  assert.deepEqual(chunks.map((c) => c.text), ["abcdef", "efghij"]);
});

test("never merges text from different pages", () => {
  const chunks = chunkText([{ text: "one", pageNumber: 1 }, { text: "two", pageNumber: 2 }]);
  assert.deepEqual(chunks, [{ text: "one", pageNumber: 1 }, { text: "two", pageNumber: 2 }]);
});

test("skips blank pages", () => {
  assert.deepEqual(chunkText([{ text: " \n ", pageNumber: 1 }, { text: "x", pageNumber: 2 }]), [
    { text: "x", pageNumber: 2 },
  ]);
});

test("removes null characters, which Postgres text columns reject", () => {
  assert.equal(chunkText([{ text: "a\u0000b", pageNumber: 1 }])[0]?.text, "ab");
});

test("rejects an overlap that would stop the window advancing", () => {
  assert.throws(() => chunkText([{ text: "abc", pageNumber: 1 }], { chunkSize: 2, overlap: 2 }), RangeError);
});
