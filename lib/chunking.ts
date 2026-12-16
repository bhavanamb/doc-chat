// Text chunking — splits extracted PDF text into overlapping chunks
// that are small enough to embed and retrieve accurately.

export type PageText = { text: string; pageNumber: number };
export type Chunk = { text: string; pageNumber: number };

// Slides a window of `chunkSize` characters over each page. Each step moves
// forward by (chunkSize - overlap), so neighbouring chunks share some text and
// a sentence cut at one boundary still appears whole in the next chunk.
//
// Pages are chunked separately so every chunk has exactly one page number,
// which lets us cite "page 4" next to an answer.
export function chunkText(
  pages: PageText[],
  { chunkSize = 1000, overlap = 200 }: { chunkSize?: number; overlap?: number } = {}
): Chunk[] {
  if (overlap < 0 || chunkSize <= overlap) {
    // Otherwise the window would never move forward: an infinite loop.
    throw new RangeError("overlap must be >= 0 and smaller than chunkSize");
  }

  const chunks: Chunk[] = [];

  for (const { text, pageNumber } of pages) {
    // Some PDFs contain null characters, which Postgres text columns reject.
    const clean = text.replaceAll("\u0000", "").trim();

    for (let start = 0; start < clean.length; start += chunkSize - overlap) {
      const chunk = clean.slice(start, start + chunkSize).trim();
      if (chunk) chunks.push({ text: chunk, pageNumber });

      // This window reached the end of the page; another step would only
      // produce a chunk made entirely of overlap.
      if (start + chunkSize >= clean.length) break;
    }
  }

  return chunks;
}
