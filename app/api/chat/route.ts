// Server-side API route that handles chat requests.
// Receives the conversation history from the client and streams
// a response back from OpenAI using the Vercel AI SDK v7.

import { openai } from "@ai-sdk/openai";
import { streamText, convertToModelMessages } from "ai";
import { buildSystemPrompt, getLatestQuestion } from "@/lib/rag";
import { findRelevantChunks } from "@/lib/retrieval";
import type { RetrievedChunk, UIMessage } from "@/types";

// Allow streaming responses up to 30 seconds (Vercel default is 10s)
export const maxDuration = 30;

export async function POST(req: Request) {
  // The client sends the whole conversation every time: the server has no memory.
  const { messages }: { messages: UIMessage[] } = await req.json();

  // RAG in three steps: find the question, search the documents for it, and put
  // what was found into the system prompt. Only the search is async (it calls
  // OpenAI for the question's embedding, then Supabase).
  const question = getLatestQuestion(messages);
  let chunks: RetrievedChunk[] = [];
  if (question) {
    try {
      chunks = await findRelevantChunks(question);
    } catch (err) {
      // Log the details, but don't send OpenAI/Supabase internals to the browser.
      console.error("[chat] search error:", err);
      return Response.json({ error: "Could not search your documents." }, { status: 500 });
    }
  }
  const systemPrompt = buildSystemPrompt(chunks);

  const result = streamText({
    model: openai("gpt-4o-mini"),
    system: systemPrompt,
    // Translate UI messages into the format the model expects.
    messages: await convertToModelMessages(messages),
  });

  // Stream the answer in the format useChat expects. messageMetadata attaches the
  // sources, which reach the browser as message.metadata.sources.
  return result.toUIMessageStreamResponse({
    messageMetadata: ({ part }) =>
      part.type === "start"
        ? { sources: chunks.map(({ fileName, pageNumber }) => ({ fileName, pageNumber })) }
        : undefined,
  });
}
