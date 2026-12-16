"use client";

// Upload page. Sends a PDF to /api/upload, which extracts, chunks, embeds and
// saves it, then shows what was saved plus a text preview.

import Link from "next/link";
import { useState } from "react";

type UploadResult = {
  documentId: string;
  pageCount: number;
  chunkCount: number;
  preview: string;
} | null;

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<UploadResult>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;

    setLoading(true);
    setResult(null);
    setError(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/upload", { method: "POST", body: formData });

      // Read as text first: a crashed serverless function may return a
      // non-JSON body (HTML or plain text), and we still want to show it.
      const raw = await res.text();
      let data: { error?: string; detail?: string } & Partial<UploadResult & object> = {};
      try {
        data = JSON.parse(raw);
      } catch {
        // Not JSON — fall through and use the raw text below.
      }

      if (!res.ok) {
        const message =
          [data.error, data.detail].filter(Boolean).join(" — ") ||
          raw.slice(0, 300) ||
          res.statusText;
        setError(`Server error (${res.status}): ${message}`);
      } else {
        setResult(data as UploadResult);
      }
    } catch (err) {
      // Request never completed (offline, DNS, CORS, etc.).
      setError(`Request failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-white px-6 py-12 max-w-2xl mx-auto">
      <h1 className="text-2xl font-semibold text-gray-900 mb-1">
        Upload a Document
      </h1>
      <p className="text-sm text-gray-400 mb-8">
        Your PDF is split into chunks, embedded, and saved.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* File picker */}
        <label className="block">
          <span className="text-sm font-medium text-gray-700">PDF file</span>
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-sm text-gray-500
                       file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0
                       file:text-sm file:font-medium file:bg-gray-900 file:text-white
                       hover:file:bg-gray-700 cursor-pointer"
          />
        </label>

        <button
          type="submit"
          disabled={!file || loading}
          className="px-5 py-2 rounded-xl text-sm font-medium bg-gray-900 text-white
                     hover:bg-gray-700 transition-colors
                     disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {loading ? "Processing…" : "Upload"}
        </button>
      </form>

      {/* Error */}
      {error && (
        <div className="mt-6 p-4 bg-red-50 text-red-600 rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-gray-700">
            <span className="font-medium">Saved {result.chunkCount} chunks</span> from{" "}
            {result.pageCount} pages.
          </p>

          <div>
            <p className="text-sm font-medium text-gray-700 mb-1">
              Text preview (first 500 chars):
            </p>
            {/* whitespace-pre-wrap preserves line breaks from the PDF extraction */}
            <pre className="text-xs text-gray-600 bg-gray-50 rounded-xl p-4
                            whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
              {result.preview}
            </pre>
          </div>
        </div>
      )}

      {/* Nav back to chat */}
      <Link
        href="/"
        className="inline-block mt-10 text-sm text-gray-400 hover:text-gray-700 underline"
      >
        ← Back to chat
      </Link>
    </div>
  );
}
