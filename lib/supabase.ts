import { createClient } from '@supabase/supabase-js';

// Validate required environment variables at module load time
// This ensures we fail fast if configuration is missing
if (!process.env.SUPABASE_URL) {
  throw new Error('SUPABASE_URL is not defined in environment variables');
}

if (!process.env.SUPABASE_ANON_KEY) {
  throw new Error('SUPABASE_ANON_KEY is not defined in environment variables');
}

/**
 * Supabase Client
 *
 * Connects to Supabase PostgreSQL database with pgvector extension.
 * Used for storing and querying document embeddings for RAG (Retrieval Augmented Generation).
 *
 * Database Table: connect_docs
 * - id: text (primary key)
 * - content: text (document content)
 * - embedding: vector(1536) (pgvector column for semantic search)
 * - url: text (source URL)
 * - title: text (document title)
 * - metadata: jsonb (additional metadata)
 *
 * The anon key provides row-level security access for read operations.
 */
export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

export default supabase;
