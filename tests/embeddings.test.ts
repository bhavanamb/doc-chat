import { test } from "node:test";
import assert from "node:assert/strict";
import { MockEmbeddingModelV4 } from "ai/test";
import { embedChunks } from "../lib/embeddings.ts";

// Fake model: each text's "embedding" is derived from its number, so a mix-up is visible.
function fakeModel(callSizes: number[] = []) {
  return new MockEmbeddingModelV4({
    maxEmbeddingsPerCall: 2048,
    doEmbed: async ({ values }) => {
      callSizes.push(values.length);
      return { embeddings: values.map((v) => [Number(v)]), warnings: [] };
    },
  });
}
const numbered = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ text: String(i), pageNumber: i + 1 }));

test("attaches each embedding to its own chunk across batches", async () => {
  const result = await embedChunks(numbered(450), fakeModel());
  assert.deepEqual(result, numbered(450).map((c, i) => ({ ...c, embedding: [i] })));
});

test("sends at most 200 chunks per request to stay under OpenAI's token limit", async () => {
  const sizes: number[] = [];
  await embedChunks(numbered(450), fakeModel(sizes));
  assert.deepEqual(sizes, [200, 200, 50]);
});
