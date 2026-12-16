# Learning Notes — Chat With Your Documents

> Written for a React/JS developer learning Next.js and agentic UI.
> Each concept is explained through the lens of what you already know.

---

## 1. Next.js App Router — React, but with a file system router

You already know React Router or similar. Next.js App Router replaces that.
Every folder inside `app/` that contains a `page.tsx` becomes a URL.

```
app/page.tsx          →  /
app/upload/page.tsx   →  /upload
```

That's it. No `<Route>` components, no router config.

### Server Components vs Client Components

This is the biggest mental shift. In plain React, **every component runs in the browser**.
In Next.js App Router, **every component is a Server Component by default** — it runs on
the server, like a template engine. It can fetch data, read env vars, talk to databases.
It never ships its JS to the browser.

Add `"use client"` at the top of a file to opt that component back into the browser
(React hooks, event handlers, useState — anything interactive needs it).

```
// Server Component — no "use client", runs only on the server
// Can: read env vars, query a DB, fetch data at render time
// Cannot: useState, useEffect, onClick

// Client Component — has "use client"
// Can: useState, useEffect, onClick, useChat
// Cannot: read server env vars directly (SUPABASE_SERVICE_ROLE_KEY would leak!)
```

In this project: `app/page.tsx` and `app/upload/page.tsx` are both `"use client"` because
they use React hooks and handle user interaction.

---

## 2. API Routes — Express endpoints inside Next.js

In a React app you'd have a separate Express or Node server.
In Next.js, `app/api/*/route.ts` files ARE that server.

```
app/api/chat/route.ts    →  POST /api/chat
app/api/upload/route.ts  →  POST /api/upload
```

Each file exports named functions matching HTTP methods:

```ts
export async function POST(req: Request) { ... }
export async function GET(req: Request) { ... }
```

The `req` is a standard Web API `Request` object (same as `fetch`'s request),
and you return a standard `Response`. No `express`, no `res.json()`.

```ts
// Express style (what you know):
res.json({ message: "hello" })

// Next.js App Router style:
return Response.json({ message: "hello" })
```

**Important:** these routes run on the server. They can safely read
`process.env.SUPABASE_SERVICE_ROLE_KEY` — it never goes to the browser.

---

## 3. Agentic UI — what it means and why it matters

"Agentic UI" = a UI that talks to an AI model and updates in real-time as the
model generates output. The key ingredient is **streaming**.

### Why streaming?

GPT-4o-mini can take 5–10 seconds to finish a response. Without streaming you'd
show a spinner for 10 seconds, then dump the whole text at once. With streaming
you show each word/token as it arrives — the UI feels instant.

### The Vercel AI SDK streaming model (v7)

```
Browser                     Server (route.ts)              OpenAI
  │                              │                            │
  │── POST /api/chat ───────────▶│                            │
  │   { messages: [...] }        │── streamText() ───────────▶│
  │                              │◀── token token token ──────│
  │◀── SSE stream ───────────────│                            │
  │  (token by token)            │                            │
```

SSE = Server-Sent Events. It's a one-way stream from server to browser over HTTP.
The AI SDK handles all of this for you on both sides.

**Server side** (`app/api/chat/route.ts`):
```ts
const result = streamText({ model, messages });
return result.toUIMessageStreamResponse(); // opens the SSE stream
```

**Client side** (`app/page.tsx`):
```ts
const { messages, sendMessage, status, stop } = useChat();
// messages updates token-by-token as the stream arrives
// status: "ready" | "submitted" | "streaming" | "error"
```

`useChat` is roughly equivalent to a `useState` + `useEffect` + `fetch` combo
that you'd write yourself — except it handles streaming, retries, and message
history automatically.

---

## 4. AI SDK v7 — how messages work

**v3/v4** (older, most tutorials use this): messages had a simple `content: string`.
**v7** (what this project uses): messages have `parts: Part[]` instead.

A `UIMessage` looks like this:

```ts
{
  id: "abc123",
  role: "user" | "assistant",
  parts: [
    { type: "text", text: "What is React?" },
    // future: { type: "file", ... }, { type: "tool-call", ... }
  ]
}
```

The `parts` model exists so messages can contain text, files, reasoning steps, and
tool calls all in one message. For Week 1–2 you only use text parts.

In `components/ChatMessage.tsx`, that's why you see:
```ts
const text = message.parts.filter(isTextUIPart).map(p => p.text).join("");
```

---

## 5. The RAG pipeline — where this project is headed

**RAG = Retrieval-Augmented Generation**. Instead of asking the AI a question cold,
you first search your own documents for relevant passages, then give those passages
to the AI as context.

The pipeline this app will build, week by week:

```
Week 2 (done):   Upload PDF → extract text page by page
Week 3 (done):   Split text into chunks → embed each chunk → store in Supabase
Week 4 (done):   At chat time → embed the question → find similar chunks → inject into prompt
```

### Why pgvector?

Supabase's pgvector extension lets PostgreSQL store and search **embedding vectors**.
An embedding is an array of 1536 numbers that represents the meaning of a piece of text.
Similar text → similar numbers → similar vectors.

```
"What is React?" → [0.02, -0.14, 0.87, ...] (1536 floats)
"React is a UI library" → [0.03, -0.13, 0.85, ...] (very similar!)
"My cat is orange" → [-0.42, 0.91, 0.03, ...] (very different)
```

pgvector's `<=>` operator does a cosine similarity search over millions of vectors in
milliseconds, finding the chunks most relevant to the user's question.

### How ingest works (Week 3)

"Ingest" = everything that happens between picking a PDF and having it searchable.
`lib/ingest.ts` runs the steps in order:

```
PDF → extractText() → chunkText() → embedChunks() → documentStore → Supabase
       one string      ~1000-char     1536 numbers    1 documents row
       per page        pieces         per piece       + many chunks rows
```

**Why chunk?** One embedding for a whole PDF would blur every topic together. Small
pieces let the search find the specific passage that answers a question.

**Why overlap?** Each chunk repeats the last 200 characters of the one before it. A
sentence cut at one boundary usually appears whole in the next chunk.

**Why chunk each page separately?** Every chunk gets exactly one page number, so
Week 4 can show "page 4" next to an answer.

**Why embed before saving?** If OpenAI fails, nothing has been written yet. If saving
the chunks fails, the document row is deleted, and `ON DELETE CASCADE` removes its chunks.

### Dependency injection — props for functions

`ingestDocument` doesn't import Supabase or OpenAI. It receives them as arguments, the
way a component receives props:

```ts
// The real app (app/api/upload/route.ts):
ingestDocument(file.name, pages, { store: documentStore, embed: embedChunks });

// A test (tests/ingest.test.ts):
ingestDocument("a.pdf", ["one"], { store: memoryStore(), embed: fakeEmbed });
```

So `npm test` checks the whole pipeline without a database or any API cost. The tests
use Node's built-in test runner, so there's no Jest or Vitest to install.

---

### How answering works (Week 4)

`app/api/chat/route.ts` runs on every message:

```
messages → getLatestQuestion() → findRelevantChunks() → buildSystemPrompt() → streamText()
            newest user text      embed it, then          "use only these
                                  match_chunks in SQL      excerpts: ..."
```

**Why only the latest question?** The browser sends the whole conversation each time.
Searching for "Who wrote this?" finds better matches than searching the full chat.

**Why the same embedding model?** The question and the chunks must be turned into
vectors by the same model (`text-embedding-3-small`), or their numbers mean different things.

**How sources reach the UI.** `toUIMessageStreamResponse({ messageMetadata })` attaches
`{ sources }` to the assistant message as it starts streaming. In the browser it's
`message.metadata.sources`; `components/ChatMessage.tsx` shows each file/page once
using a `Set`. Typing `useChat<UIMessage>()` with our own `UIMessage` type
(`types/index.ts`) is what makes `metadata.sources` type-checked.

---

## 6. Key files at a glance

| File | What it does | Runs on |
|------|-------------|---------|
| `app/page.tsx` | Chat UI, `useChat` hook | Browser |
| `app/upload/page.tsx` | PDF upload form | Browser |
| `app/api/chat/route.ts` | Streams OpenAI responses | Server |
| `app/api/upload/route.ts` | Parses PDF, runs the ingest pipeline | Server |
| `lib/supabase.ts` | Supabase client (service role) | Server only |
| `lib/chunking.ts` | Splits text into overlapping chunks | Server |
| `lib/embeddings.ts` | Turns chunks into vectors via OpenAI | Server |
| `lib/ingest.ts` | Runs chunk → embed → save, cleans up on failure | Server |
| `lib/documentStore.ts` | Saves documents and chunks to Supabase | Server only |
| `lib/retrieval.ts` | Embeds a question, finds the closest chunks | Server only |
| `lib/rag.ts` | Picks the question, builds the system prompt | Server |
| `tests/*.test.ts` | Automated tests — run `npm test` | Your machine |
| `supabase/schema.sql` | DB schema — run in SQL editor | Supabase |
| `components/ChatMessage.tsx` | Single message bubble | Browser |
| `types/index.ts` | Shared TypeScript types | Both |

---

## 7. Environment variables — why two kinds

```
OPENAI_API_KEY          ← server only (no NEXT_PUBLIC_ prefix)
SUPABASE_URL            ← server only
SUPABASE_SERVICE_ROLE_KEY ← server only, NEVER expose
```

Next.js only ships env vars to the browser if they start with `NEXT_PUBLIC_`.
Everything else stays on the server. This is why `lib/supabase.ts` reads
`process.env.SUPABASE_SERVICE_ROLE_KEY` safely — that file is only ever
imported in API routes, never in a `"use client"` component.

Next.js does **not** automatically stop you importing `lib/supabase.ts` into a client
component. The key itself wouldn't leak (it's `undefined` in the browser), but the page
would crash. To get a build error instead, add `import "server-only"` to the file.

---

## 8. Things that tripped us up (and why)

**pdf-parse didn't work on Vercel** — it relies on browser features like `DOMMatrix`
that serverless functions don't have. We replaced it with `unpdf`, which bundles a
version of PDF.js made for serverless.

**AI SDK v7 has no `handleSubmit` or `input`** — Older tutorials show:
```ts
const { input, handleInputChange, handleSubmit } = useChat()
```
In v7 you manage the input yourself with `useState` and call `sendMessage({ text })`.
The hook only manages AI state (messages, streaming status, errors).

**`toDataStreamResponse()` was renamed** — v7 uses `toUIMessageStreamResponse()`.
The stream format also changed from a simple text stream to a JSON event stream so
the client can receive structured data (tool calls, file parts, etc.) in the future.

**Supabase "permission denied for table"** — the key was right, but the tables hadn't
granted access to its role (`service_role`). A valid key says who you are; a `GRANT`
says what you can touch. The fix is the `GRANT` line in `supabase/schema.sql`.

**supabase-js doesn't throw on errors** — it returns `{ data, error }`. `try/catch` alone
won't notice a failed insert, so check `error` after every call.

**A vector index on an empty table hurts search** — `ivfflat` groups rows into clusters
when it's created. With no rows there's nothing to group, so it can miss good matches.
We dropped it; checking every row is fast enough at this size.
