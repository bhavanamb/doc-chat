// RAG helpers, connecting the chat to the document search. Tasks 1 and 2 live here.
// Check your work with: npm test

import type { RetrievedChunk, UIMessage } from "../types/index.ts";

// ── TASK 1 ───────────────────────────────────────────────────────────────────
// The browser sends the WHOLE conversation on every request. We only want to
// search for the newest thing the user asked. Return its text.
//
//   messages: [
//     { role: "user",      parts: [{ type: "text", text: "Hi" }] },
//     { role: "assistant", parts: [{ type: "text", text: "Hello!" }] },
//     { role: "user",      parts: [{ type: "text", text: "Who wrote this?" }] },
//   ]
//   → "Who wrote this?"
//
// - Return "" if there is no user message.
// - Hint: messages.findLast(...) finds the last match in an array.
// - Hint: components/ChatMessage.tsx already turns `parts` into a string.
export function getLatestQuestion(messages: UIMessage[]): string {
	const lastUserMessage = messages.findLast(
		(message) => message.role === "user",
	);

	return (
		lastUserMessage?.parts
			.filter((part) => part.type === "text")
			.map((part) => part.text)
			.join("") ?? ""
	);
}

// ── TASK 2 ───────────────────────────────────────────────────────────────────
// Build the instructions we send to the model. This is the "augmented" in
// Retrieval-Augmented Generation: the model has never seen the user's PDF, so it
// only knows what you put in this string.
//
// Your string should:
//   1. Tell the model to answer using only the document excerpts below.
//   2. Tell it to reply "I couldn't find that in your documents." otherwise.
//   3. Include every chunk's fileName, pageNumber and content.
//
// - Hint: chunks.map(...).join("\n\n"), like rendering a list in React.
// - Hint: a label such as [report.pdf, page 4] before each excerpt works well.
export function buildSystemPrompt(chunks: RetrievedChunk[]): string {
	// Turn each chunk into a labelled block of text, then combine them.
	const excerpts = chunks
		.map(
			(chunk) =>
				`[${chunk.fileName}, page ${chunk.pageNumber}]\n${chunk.content}`,
		)
		.join("\n\n");

	return `You answer questions about the user's documents.
Use only the document excerpts below.
If the answer isn't in them, reply "I couldn't find that in your documents."

Document excerpts:
${excerpts}`;
}
