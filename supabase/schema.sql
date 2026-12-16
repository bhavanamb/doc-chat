-- Run this once in the Supabase SQL editor to set up the schema.
-- Safe to re-run: CREATE IF NOT EXISTS / CREATE EXTENSION IF NOT EXISTS.

-- 1. Enable the pgvector extension so we can store and search embeddings.
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. documents: one row per uploaded PDF file.
CREATE TABLE IF NOT EXISTS documents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name   text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- 3. chunks: one row per text chunk extracted from a document.
--    embedding is a 1536-dimensional vector (OpenAI text-embedding-3-small output size).
CREATE TABLE IF NOT EXISTS chunks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid        NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  content     text        NOT NULL,
  page_number integer,
  embedding   vector(1536)
);

-- No vector index yet: exact search is fast at this size and never misses a match.
-- An ivfflat index built on an empty table gives poor results, so remove the one
-- created by earlier versions of this file.
DROP INDEX IF EXISTS chunks_embedding_idx;

-- Let the server (service role key) use these tables. Some Supabase projects don't
-- grant this automatically, which shows up as "permission denied for table".
GRANT SELECT, INSERT, UPDATE, DELETE ON documents, chunks TO service_role;

-- Week 4: find the chunks whose meaning is closest to a question.
-- supabase-js can't use pgvector's <=> operator directly, so we wrap it in a function
-- and call it with supabase.rpc("match_chunks", ...).
-- <=> is cosine DISTANCE (0 = same meaning), so 1 - distance gives similarity.
CREATE OR REPLACE FUNCTION match_chunks(query_embedding vector(1536), match_count int DEFAULT 5)
RETURNS TABLE (file_name text, page_number int, content text, similarity float8)
LANGUAGE sql STABLE
AS $$
  SELECT d.file_name, c.page_number, c.content, 1 - (c.embedding <=> query_embedding)
  FROM chunks c
  JOIN documents d ON d.id = c.document_id
  WHERE c.embedding IS NOT NULL
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$$;
GRANT EXECUTE ON FUNCTION match_chunks TO service_role;
