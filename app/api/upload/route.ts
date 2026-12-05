// API route: accepts a PDF upload and returns basic extraction info.
// Week 2 goal: verify the PDF parser works before wiring up chunking + embeddings.
//
// Request:  multipart/form-data with a single field named "file" containing a PDF.
// Response: { pageCount, preview } where preview is the first 500 chars of the full text.

// unpdf bundles a serverless build of PDF.js (no DOMMatrix/canvas needed),
// so it works on Vercel functions as well as locally.
import { extractText } from "unpdf";

export async function POST(req: Request) {
  // Parse the multipart form — Next.js App Router exposes this natively.
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return Response.json({ error: "Invalid form data." }, { status: 400 });
  }

  const file = formData.get("file");

  // Validate that the field is present and is actually a file (not a plain string).
  if (!file || typeof file === "string") {
    return Response.json({ error: "No file uploaded." }, { status: 400 });
  }

  if (file.type !== "application/pdf") {
    return Response.json(
      { error: "Only PDF files are accepted." },
      { status: 415 }
    );
  }

  // Convert the browser File/Blob to a Uint8Array that unpdf expects.
  const data = new Uint8Array(await file.arrayBuffer());

  let totalPages: number;
  let pages: string[];
  try {
    // Extract text page by page — mergePages: false returns one string per page.
    ({ totalPages, text: pages } = await extractText(data, { mergePages: false }));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[upload] pdf parse error:", err);
    return Response.json({ error: "Failed to parse PDF.", detail: message }, { status: 422 });
  }

  const fullText = pages.join("\n\n");

  return Response.json({
    pageCount: totalPages,
    // First 500 characters of the full extracted text — quick sanity check.
    preview: fullText.slice(0, 500),
  });
}
