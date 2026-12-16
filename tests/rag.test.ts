import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSystemPrompt, getLatestQuestion } from "../lib/rag.ts";
import type { UIMessage } from "../types/index.ts";

const say = (role: "user" | "assistant", ...texts: string[]): UIMessage => ({
  id: texts.join(),
  role,
  parts: texts.map((text) => ({ type: "text", text })),
});

test("Task 1: returns the newest user message", () => {
  const messages = [say("user", "first"), say("assistant", "reply"), say("user", "second")];
  assert.equal(getLatestQuestion(messages), "second");
});

test("Task 1: ignores an assistant message that comes last", () => {
  assert.equal(getLatestQuestion([say("user", "question"), say("assistant", "reply")]), "question");
});

test("Task 1: joins text parts and skips other kinds of part", () => {
  const message = say("user", "Who ", "wrote this?");
  message.parts.splice(1, 0, { type: "step-start" });
  assert.equal(getLatestQuestion([message]), "Who wrote this?");
});

test("Task 1: returns an empty string when there is no user message", () => {
  assert.equal(getLatestQuestion([say("assistant", "hello")]), "");
});

const chunks = [
  { fileName: "france.pdf", pageNumber: 41, content: "Paris is the capital.", similarity: 0.9 },
  { fileName: "fruit.pdf", pageNumber: 72, content: "Bananas are yellow.", similarity: 0.4 },
];

test("Task 2: includes the text of every chunk", () => {
  const prompt = buildSystemPrompt(chunks);
  for (const c of chunks) assert.ok(prompt.includes(c.content), `missing: ${c.content}`);
});

test("Task 2: includes every file name and page number", () => {
  const prompt = buildSystemPrompt(chunks);
  for (const c of chunks) {
    assert.ok(prompt.includes(c.fileName), `missing: ${c.fileName}`);
    assert.ok(prompt.includes(String(c.pageNumber)), `missing page: ${c.pageNumber}`);
  }
});

test("Task 2: says what to reply when the answer isn't there", () => {
  assert.match(buildSystemPrompt(chunks), /couldn['’]t find/i);
  assert.match(buildSystemPrompt([]), /couldn['’]t find/i);
});
