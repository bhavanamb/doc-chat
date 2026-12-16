// Central place for shared TypeScript types.

import type { UIMessage as BaseUIMessage } from "ai";

/** A chunk found by searching the user's documents. */
export type RetrievedChunk = {
  fileName: string;
  pageNumber: number;
  content: string;
  similarity: number; // closer to 1 = closer in meaning to the question
};

/** Where an answer came from. Sent to the browser, so it leaves out the chunk text. */
export type Source = { fileName: string; pageNumber: number };

// In AI SDK v7, UIMessage is the message type shown in the UI. Metadata is extra
// data the server attaches to a message: here, the sources behind an answer.
export type UIMessage = BaseUIMessage<{ sources?: Source[] }>;
