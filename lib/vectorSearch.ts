import { supabase } from './supabase';
import { generateEmbedding } from './openai';

/**
 * Search Result Interface
 *
 * Represents a single document match from the vector database.
 * Score ranges from 0 (no similarity) to 1 (identical).
 */
export interface SearchResult {
  id: string;
  score: number; // Cosine similarity score (0-1, higher = more relevant)
  metadata: {
    text: string; // The actual document content
    product: string; // Product area (Connect, Billing, Payments)
    source?: string; // URL of the original documentation
    title?: string; // Document title
  };
}

/**
 * Search for relevant documentation chunks using RAG (Retrieval Augmented Generation)
 *
 * This is the core RAG retrieval step:
 * 1. Convert user's question to a 1536-dim vector (embedding)
 * 2. Search Supabase for documents with similar embeddings (pgvector cosine similarity)
 * 3. Return top K most relevant documents
 *
 * @param query - The user's question or search query
 * @param product - The product area to filter by (Connect, Billing, Payments)
 * @param topK - Number of results to return (default: 5)
 * @returns Array of search results sorted by relevance (highest score first)
 */
export async function searchDocs(
  query: string,
  product: string,
  topK: number = 5
): Promise<SearchResult[]> {
  // Step 1: Convert the query text into a 1536-dimensional vector
  // This uses the same embedding model (text-embedding-3-small) as ingestion
  const queryEmbedding = await generateEmbedding(query);

  // Step 2: Search Supabase using pgvector's cosine distance operator (<=>)
  // The match_documents RPC function performs similarity search and filters by threshold
  //
  // Note: Supabase returns "distance" (0 = identical, 2 = opposite)
  // We convert this to "similarity" (1 = identical, -1 = opposite) using: similarity = 1 - distance
  const { data, error } = await supabase.rpc('match_documents', {
    query_embedding: queryEmbedding,
    match_threshold: 0.3, // Only return docs with similarity > 0.3 (distance < 0.7)
    match_count: topK,
  });

  if (error) {
    console.error('Error searching documents:', error);
    throw new Error(`Failed to search documents: ${error.message}`);
  }

  // Step 3: Transform Supabase results to our SearchResult format
  const results: SearchResult[] = (data || []).map((row: any) => ({
    id: row.id.toString(),
    score: 1 - row.distance, // Convert cosine distance (0-2) to similarity (1 to -1)
    metadata: {
      text: row.content || '',
      product: product, // The RPC function filters by product
      source: row.url || undefined,
      title: row.title || undefined,
    },
  }));

  return results;
}

/**
 * Format search results into a context string for the LLM
 *
 * Converts the array of search results into a markdown-formatted string
 * that Claude can read and use to answer the user's question.
 *
 * Example output:
 * ```
 * [Result 1] (Relevance: 0.892)
 * **Stripe Connect Overview**
 * Source: https://stripe.com/docs/connect
 * Stripe Connect is a set of APIs and tools...
 *
 * ---
 *
 * [Result 2] (Relevance: 0.754)
 * ...
 * ```
 *
 * @param results - Search results from Supabase vector search
 * @returns Formatted context string ready for Claude's prompt
 */
export function formatSearchResults(results: SearchResult[]): string {
  // Handle empty results
  if (results.length === 0) {
    return 'No relevant documentation found.';
  }

  // Format each result with title, source, relevance score, and content
  return results
    .map((result, index) => {
      const title = result.metadata.title ? `**${result.metadata.title}**\n` : '';
      const source = result.metadata.source ? `Source: ${result.metadata.source}\n` : '';
      return `[Result ${index + 1}] (Relevance: ${result.score.toFixed(3)})\n${title}${source}${result.metadata.text}`;
    })
    .join('\n\n---\n\n'); // Separator between results
}
