# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A personalized AI voice agent that helps new Stripe PMs ramp up on their specific product area (Connect, Billing, or Payments) through conversational learning powered by RAG and Claude function calling.

**Key Technologies:**
- Next.js 15 with Turbopack, TypeScript, Tailwind CSS
- Claude (Anthropic) - LLM with function calling
- Supabase - PostgreSQL database with pgvector extension (1536 dims, cosine similarity)
- OpenAI - Embeddings only (text-embedding-3-small)
- n8n - Documentation ingestion automation (external, not in this repo)

## Development Commands

```bash
npm run dev    # Start dev server with Turbopack (http://localhost:3000)
npm run build  # Build for production with Turbopack
npm run lint   # Run ESLint
```

## Environment Setup

Required environment variables in `.env.local`:

```
ANTHROPIC_API_KEY=sk-ant-...
SUPABASE_URL=https://...supabase.co
SUPABASE_ANON_KEY=eyJ...
OPENAI_API_KEY=sk-proj-...
```

**Supabase Database Configuration:**
- Table: `connect-docs`
- Vector column: `embedding` (dimension: 1536, matches text-embedding-3-small)
- Similarity metric: cosine distance (`<=>` operator in pgvector)
- Currently configured for Connect product only

## Architecture

### RAG Flow

```
User Query
  → lib/openai.ts: generateEmbedding() (text-embedding-3-small)
  → lib/vectorSearch.ts: searchDocs() (Supabase pgvector query via match_documents RPC)
  → app/api/chat/route.ts: Claude receives formatted results as tool output
  → Response with citations
```

**Key Components:**
- `match_documents`: SQL function in Supabase that performs cosine similarity search
- Similarity threshold: 0.7 (configurable via `match_threshold` parameter)
- Returns top K results ordered by relevance

### Function Calling Loop

**Location:** `app/api/chat/route.ts:154-190`

Critical pattern: Claude can make multiple sequential tool calls. The loop:
1. Send messages + tools to Claude
2. If `stop_reason === 'tool_use'`, extract tool call
3. Execute tool (search_docs, get_code_example, check_api_reference)
4. Append assistant message (with tool_use block) + user message (with tool_result)
5. Call Claude again with updated context
6. Repeat until `stop_reason !== 'tool_use'`

This allows Claude to chain multiple searches or gather context before responding.

### Response Grounding & Off-Topic Rejection

The system enforces strict response grounding to prevent hallucinations and off-topic answers:

- **System Prompt Constraints**: Claude is instructed to ONLY answer questions related to Stripe Connect
- **Tool-Required Pattern**: Claude must use `search_docs` before answering substantive questions
- **Relevance Filtering**: Only documents with similarity score > 0.7 are returned
- **Off-Topic Handling**: Questions unrelated to Stripe (e.g., "What's the weather?") are politely refused

System prompts are customized per product area in `app/api/chat/route.ts:103-133`

## API Endpoints

### POST `/api/chat`

**Purpose:** Main chat endpoint with Claude function calling

**Request body:**
```typescript
{
  messages: Array<{ role: "user" | "assistant", content: string }>;
  product: "Connect" | "Billing" | "Payments";
}
```

**Response:**
```typescript
{
  message: string;      // Final text response from Claude
  usage: {              // Token usage stats
    input_tokens: number;
    output_tokens: number;
  }
}
```

**Available Tools:**
- `search_docs(query)` - Search vector DB for documentation
- `get_code_example(use_case)` - Search for code examples
- `check_api_reference(endpoint)` - Generate link to Stripe API docs

## Key Implementation Details

### Vector Search (`lib/vectorSearch.ts`)

- `searchDocs()` generates query embedding, calls Supabase `match_documents` RPC function
- Uses cosine distance for similarity matching (pgvector `<=>` operator)
- Filters results by similarity threshold (0.3 distance = 0.7 similarity)
- `formatSearchResults()` formats results with relevance scores for Claude's context
- Default: returns 5 results, sorted by cosine similarity

### Supabase Client (`lib/supabase.ts`)

- Exports initialized Supabase client using `@supabase/supabase-js`
- Validates `SUPABASE_URL` and `SUPABASE_ANON_KEY` at module load time
- Connected to `connect-docs` table with pgvector support

### OpenAI Client (`lib/openai.ts`)

- Single function: `generateEmbedding(text)` returns 1536-dim vector
- Uses `text-embedding-3-small` (cost-optimized, good performance)
- Embeddings match Supabase vector column dimensions

### Supabase Setup

**Required SQL Function:** Run `supabase-match-documents-function.sql` in Supabase SQL Editor to create the `match_documents` RPC function.

This function performs pgvector similarity search on the `connect-docs` table.

## Documentation Ingestion Workflow

**External n8n Workflow:** Scrapes Stripe Connect documentation, generates embeddings using OpenAI, and writes directly to Supabase `connect-docs` table.

The Next.js app only reads from Supabase - all ingestion happens via n8n.
