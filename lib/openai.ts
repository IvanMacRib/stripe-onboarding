import OpenAI from 'openai';

// Validate API key at module load time
if (!process.env.OPENAI_API_KEY) {
  throw new Error('OPENAI_API_KEY is not defined in environment variables');
}

/**
 * OpenAI Client
 *
 * Used exclusively for generating text embeddings (not for chat/completion).
 * We use Claude for chat responses, but OpenAI for embeddings because:
 * - Industry-leading embedding quality
 * - Cost-effective ($0.02 per 1M tokens)
 * - Fast and reliable
 */
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Generate embeddings for text using OpenAI's text-embedding-3-small model
 *
 * What are embeddings?
 * - Embeddings convert text into a 1536-dimensional vector (array of numbers)
 * - Similar meanings → similar numbers (e.g., "dog" and "puppy" have close vectors)
 * - Enables semantic search: finding documents by meaning, not just keywords
 *
 * Example:
 * Input: "What is Stripe Connect?"
 * Output: [0.234, -0.891, 0.456, ... (1536 numbers total)]
 *
 * This function is called:
 * 1. During ingestion: Convert docs → embeddings → store in Supabase
 * 2. During search: Convert query → embedding → find similar docs
 *
 * @param text - The text to convert into an embedding vector
 * @returns A 1536-dimensional vector (array of numbers)
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small', // Cost-optimized model (vs text-embedding-3-large)
    input: text,
    // text-embedding-3-small outputs 1536 dimensions by default
    // This matches our Supabase vector column: vector(1536)
  });

  return response.data[0].embedding;
}

export default openai;
