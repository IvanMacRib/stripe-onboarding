# Learnings from Building a Stripe Onboarding AI Agent

This document captures key learnings and concepts from building a RAG-powered AI agent for Stripe onboarding.

---

## 1. The Core Problem We're Solving

**Scenario:** Building a chatbot that can answer questions about Stripe documentation.

**The Challenge:**
- Claude (the AI) doesn't have Stripe's latest documentation built into it
- Even if it did, documentation changes constantly
- You need the AI to answer based on YOUR specific docs, not general knowledge

**The Solution:** RAG (Retrieval Augmented Generation)

---

## 2. What is RAG? (Retrieval Augmented Generation)

Think of RAG like an open-book exam vs. a closed-book exam.

### Closed-book exam (Normal AI):
- You ask Claude: "What is Stripe Connect?"
- Claude answers based only on what it memorized during training
- Problem: Might be outdated, generic, or wrong

### Open-book exam (RAG):
1. You ask: "What is Stripe Connect?"
2. System searches through your documentation
3. Finds the most relevant pages
4. Gives those pages to Claude
5. Claude reads them and answers based on what it just read

**RAG = Giving the AI a library to reference before answering**

---

## 3. The Three-Step RAG Pipeline

### Step 1: Ingestion (Storing Knowledge)

**What happens:**
```
We have text: "Stripe Connect is a set of APIs and tools..."
         ↓
We convert it to numbers (embedding): [0.234, -0.891, 0.456, ...]
         ↓
We store those numbers in Pinecone with the original text
```

**Why convert to numbers?**
- Computers can't understand "similar meaning" from text
- But they CAN measure distance between numbers
- Words with similar meanings get similar numbers

**Example:**
- "dog" → [0.8, 0.2, 0.1]
- "puppy" → [0.81, 0.19, 0.11] (very close numbers!)
- "car" → [0.1, 0.9, 0.3] (very different numbers)

This is called an **embedding** - turning text into meaningful numbers.

---

### Step 2: Retrieval (Finding Relevant Info)

**What happens when you ask "What is Stripe Connect?":**

```
1. Your question gets converted to numbers: [0.5, 0.3, 0.7, ...]
2. Pinecone searches its database for similar number patterns
3. It finds our stored document has numbers: [0.51, 0.29, 0.71, ...]
4. "These are super close! This document is relevant!"
5. Pinecone returns the original text
```

**Real-world analogy:**
- Imagine a library where books are organized by *concepts*, not alphabetically
- You ask for "books about leadership"
- The librarian instantly finds all books with similar themes, even if they don't have "leadership" in the title
- That's what Pinecone does with text

---

### Step 3: Generation (Creating the Answer)

**What happens:**
```
Claude receives:
- Your question: "What is Stripe Connect?"
- Retrieved context: "Stripe Connect is a set of APIs and tools..."

Claude thinks: "I have relevant documentation! Let me answer based on this."

Claude generates: [The detailed answer we saw]
```

**Key point:** Claude isn't making stuff up - it's reading from the docs you gave it.

---

## 4. What is Supabase + pgvector? (The Vector Database)

### Normal Database (like MySQL):
```
Search: "Find users named John"
How it works: Exact match on text
Fast for: Exact lookups
```

### Vector Database (like Supabase with pgvector):
```
Search: "Find documents similar to this question"
How it works: Math distance between number arrays
Fast for: Similarity searches
```

**What Supabase + pgvector Does:**

1. **Stores embeddings** (those number arrays) super efficiently in PostgreSQL
2. **Searches vectors** using cosine distance operator (`<=>`)
3. **Filters results** (e.g., "only show Connect docs with similarity > 0.7")
4. **Combines with relational data** - still a full PostgreSQL database

**Why not use Google Search?**
- Google crawls public websites
- Supabase stores YOUR private docs
- pgvector understands *semantic similarity* (meaning), not just keywords

**Why Supabase over Pinecone?**
- Supabase is PostgreSQL (familiar, powerful SQL queries)
- pgvector extension enables vector search in existing database
- No separate vector DB to manage
- Direct integration with n8n ingestion workflow

---

## 5. The Tools in Our Stack - Explained

### OpenAI (text-embedding-3-small)
- **What it does:** Converts text → numbers (embeddings)
- **Why we use it:** Best at understanding meaning and creating good number representations
- **When it runs:**
  - During ingestion (when storing docs)
  - During search (when user asks a question)

**Example:**
```javascript
Input: "Stripe Connect is..."
Output: [0.234, -0.891, 0.456, ... 1536 numbers total]
```

---

### Supabase (PostgreSQL + pgvector)
- **What it does:** Stores and searches vector embeddings using PostgreSQL
- **Why we use it:** Fast similarity search + full relational database capabilities
- **Configuration we chose:**
  - **1536 dimensions:** Each embedding is an array of 1,536 numbers (`vector(1536)` column)
  - **Cosine distance (`<=>`):** How we measure similarity (0 = identical, 2 = opposite)
  - **match_documents function:** SQL RPC function for vector search with threshold filtering

**Key Features:**
- Can store millions of documents
- Searches with cosine similarity in milliseconds
- Uses HNSW indexing (Hierarchical Navigable Small World) for fast approximate search
- Filters by similarity threshold (only return docs > 0.7 similarity)

---

### Claude 4.5 Sonnet (The AI)
- **What it does:** Reads context + question, generates human-like answers
- **Why we use it:**
  - Excellent at following instructions
  - Great at using tools (function calling)
  - Fast (10 tokens/second)
- **Special feature: Function calling** (explained below)

**Why Claude 4.5 over 3.5?**
- 2x faster response times (critical for <3 second goal)
- Better tool use accuracy
- Same cost as 3.5
- Better for voice mode (future feature)

---

## 6. Function Calling - The "Agent" Part

This is where it gets powerful. Claude doesn't just answer - it can **use tools**.

### Without function calling:
```
User: "What is Stripe Connect?"
Claude: "Let me answer based on my training data..." ❌ (might be wrong)
```

### With function calling (what we built):
```
User: "What is Stripe Connect?"

Claude thinks: "I should search the docs first!"
         ↓
Claude calls: search_docs("Stripe Connect")
         ↓
System executes: Query Pinecone → Returns relevant docs
         ↓
Claude receives: "Here's the documentation..."
         ↓
Claude answers: [Comprehensive response based on docs] ✅
```

**Claude decides WHEN to use tools** - that's what makes it an "agent"

**Tools available to Claude:**
- `search_docs(query)` - Search vector DB for relevant documentation
- `get_code_example(use_case)` - Retrieve code snippets
- `check_api_reference(endpoint)` - Link to specific API documentation

---

## 7. The Complete Flow - Step by Step

### Phase 1: Setup (What we did)

```
1. Created Supabase database with pgvector
   └─ Like creating a PostgreSQL database with 1,536-dimensional vector columns

2. Set up n8n workflow to ingest documents
   └─ Text → OpenAI embedding → Stored in Supabase connect_docs table

3. Built API endpoint
   └─ /api/chat - Ask questions and get RAG-powered answers
```

---

### Phase 2: User asks a question (The test we ran)

```
1. User sends: "What is Stripe Connect?"

2. Backend receives request
   ↓
3. Sends to Claude with tools available
   ↓
4. Claude thinks: "I should search docs!"
   ↓
5. Claude calls tool: search_docs("Stripe Connect")
   ↓
6. Our code intercepts and executes:
   a. Convert question to embedding (OpenAI)
   b. Search Supabase for similar embeddings using pgvector
   c. Return top 5 most relevant docs with similarity > 0.7
   ↓
7. Our code sends results back to Claude
   ↓
8. Claude reads the docs and generates answer
   ↓
9. User gets comprehensive, accurate response ✅
```

**Total time: ~32 seconds** (most of it is Claude thinking, not searching)

---

## 8. Why Each Technology Matters

### Without OpenAI Embeddings:
- Can't convert text to meaningful numbers
- Can't do similarity search
- Stuck with keyword matching (like Ctrl+F)

### Without pgvector:
- Could store embeddings in regular PostgreSQL arrays
- But searching millions would take minutes, not milliseconds
- No vector-optimized indexing (HNSW algorithm)

### Without Claude Function Calling:
- AI can't decide when to search
- Either always searches (slow) or never searches (inaccurate)
- No intelligent routing

---

## 9. Key Concepts Glossary

### Embedding
Converting text → array of numbers that capture meaning

### Vector
Just another word for "array of numbers" (e.g., [0.5, 0.3, 0.7])

### Cosine Similarity
Math formula to measure how "close" two vectors are (0 = different, 1 = identical)

### Dimension (1536)
How many numbers in each embedding array (more = more nuanced understanding)

### RAG
Giving AI access to a searchable knowledge base before answering

### Function Calling
Letting AI decide when to use tools (search, calculate, fetch data, etc.)

### Vector Database
Database optimized for storing and searching high-dimensional number arrays

---

## 10. What Makes This an "Agent"?

Traditional chatbot:
```
User question → AI answer
```

Agent (what we built):
```
User question → AI decides what to do → Uses tools → AI synthesizes answer
```

**Claude acts autonomously** - it chooses:
- When to search docs
- What query to use
- Whether to search multiple times
- How to combine information

That decision-making is what makes it an "agent" vs. a simple Q&A bot.

---

## 11. What We Tested

### Test 1: Ingestion (via n8n)
```
n8n workflow → Scrapes Stripe docs → Generates embeddings → Stores in Supabase ✅
```
**Results:**
- Documents successfully stored in `connect_docs` table
- OpenAI embeddings (1536 dims) working correctly
- Metadata (url, title, content) stored properly

**Key learnings:**
- Supabase `vector(1536)` column type matches OpenAI embedding dimensions
- n8n provides no-code automation for continuous doc updates
- Direct database writes (no API endpoint needed for ingestion)

### Test 2: Chat with RAG
```bash
curl POST /api/chat → Detailed answer ✅
```
**Results:**
- Claude successfully called `search_docs` tool
- Retrieved relevant documents from Supabase using pgvector similarity search
- Generated accurate, comprehensive answer based on retrieved docs
- Function calling loop works correctly
- Off-topic questions properly refused (response grounding working)

### Test 3: Response Grounding
```
Query: "What's the weather today?"
Response: "I can only answer questions about Stripe Connect." ✅
```
**Results:**
- System prompt constraints working as intended
- Claude refuses off-topic questions
- Only answers based on retrieved documentation

---

## 12. Configuration Decisions & Trade-offs

### OpenAI text-embedding-3-small (1536 dimensions)
**Why this choice:**
- Cost-effective: $0.02 per 1M tokens (vs $0.13 for large)
- Good performance: 62.3% on MTEB benchmark
- Fast: Smaller vectors = faster search
- 50% storage savings vs 3072-dim alternative

**Trade-off:**
- 2% less accurate than text-embedding-3-large
- Hard to reverse: changing requires re-embedding all docs

### pgvector Cosine Distance
**Why this choice:**
- Best for text similarity (measures semantic angle between vectors)
- OpenAI embeddings are optimized for cosine similarity
- Industry standard for semantic search
- Native PostgreSQL integration (no separate vector DB)

**Trade-off:**
- Easy to reverse: can change similarity metric without re-embedding
- Converts distance to similarity: `similarity = 1 - distance`

### Claude 4.5 Sonnet
**Why this choice:**
- 2x faster than 3.5 Sonnet (10 vs 5 tokens/sec)
- Better function calling accuracy
- Same cost as 3.5 ($3/M input, $15/M output)
- Better for future voice mode

**Trade-off:**
- None - strictly better for this use case

---

## 13. What's Still Missing?

### User Interface:
- Backend works, but no visual chat interface
- Need to build chat UI with message history
- Add product selector (currently hardcoded to Connect)

### Voice:
- Plan includes speech-to-text and text-to-speech
- Not built yet (will use Web Speech API or OpenAI Realtime API)

### Multi-product Support:
- Currently only Connect docs are ingested
- Need to add Billing and Payments documentation
- Update n8n workflow to scrape all three product areas

---

## Summary - The Big Picture

**What we built:** A system where an AI can intelligently search documentation and answer questions based on what it finds, rather than relying on outdated training data.

**How it works:**
1. Store docs as searchable numbers (Supabase + pgvector)
2. When user asks question, find similar docs (embedding search with cosine distance)
3. Give docs to AI, let it read and answer (Claude)
4. AI can decide when to search vs. answer directly (function calling)
5. Enforce response grounding (only answer based on retrieved docs)

**Why it's powerful:**
- Always uses latest docs
- Understands meaning, not just keywords
- Can cite sources
- Scales to millions of documents
- AI makes smart decisions about when to search

**This is the foundation of modern AI applications** - not just chat, but intelligent systems that can access and reason over large knowledge bases.

---

## Next Steps

1. ✅ Set up n8n workflow to ingest Stripe Connect documentation
2. ✅ Migrate from Pinecone to Supabase + pgvector
3. ✅ Implement response grounding to prevent off-topic answers
4. Create chat UI with product selector (Connect/Billing/Payments)
5. Add voice mode using Web Speech API
6. Expand to Billing and Payments products
7. Deploy to Vercel
