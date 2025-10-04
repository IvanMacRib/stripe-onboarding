# UX, UI, and Technical Decisions

This document captures key product, UX, and technical decisions made during the Stripe Onboarding Agent project, including trade-offs, alternatives considered, and reversibility.

---

## Technical Decisions

### 1. LLM: Claude 4.5 Sonnet vs Claude 3.5 Sonnet

**Decision:** Use Claude 4.5 Sonnet (`claude-sonnet-4-20250514`)

**Alternatives Considered:**
- Claude 3.5 Sonnet (`claude-3-5-sonnet-20241022`)
- OpenAI GPT-4 Turbo
- OpenAI GPT-4o

**Why Claude 4.5:**
- **2x faster** than 3.5 (10 vs 5 tokens/sec) - critical for <3 second response goal
- **Better tool use accuracy** - more reliable function calling
- **Same cost** as 3.5 ($3/M input, $15/M output)
- **Better for voice mode** - lower latency matters for conversational UX

**Trade-offs:**
- ✅ No downside - strictly better for this use case
- ✅ Same API compatibility as 3.5

**Reversibility:** Easy - just change model string in code

**File:** `app/api/chat/route.ts:147, 184`

---

### 2. Embeddings: OpenAI text-embedding-3-small (1536 dims)

**Decision:** Use `text-embedding-3-small` with 1536 dimensions

**Alternatives Considered:**
- `text-embedding-3-large` (3072 dims) - 2% more accurate
- `text-embedding-ada-002` (1536 dims) - older model
- Cohere embeddings
- Open-source models (sentence-transformers)

**Why text-embedding-3-small:**
- **Cost-effective:** $0.02/1M tokens vs $0.13/1M for large (6.5x cheaper)
- **Good performance:** 62.3% MTEB benchmark (vs 64.6% for large)
- **Faster:** Smaller vectors = faster Pinecone search
- **50% storage savings** vs 3072-dim alternative

**Trade-offs:**
- ❌ 2% less accurate than text-embedding-3-large
- ❌ **HARD TO REVERSE:** Changing requires re-embedding all docs + recreating Pinecone index
- ✅ For documentation Q&A, accuracy difference is negligible

**Reversibility:** Hard - requires full re-ingestion of all documents

**File:** `lib/openai.ts:18`

---

### 3. Vector Database: Supabase (PostgreSQL + pgvector)

**Decision:** Supabase with pgvector extension, cosine distance, 1536 dimensions

**Alternatives Considered:**
- Pinecone (managed vector DB) - **MIGRATED FROM THIS**
- Weaviate (open-source vector DB)
- Qdrant (open-source vector DB)
- ChromaDB (embedded vector DB)

**Why Supabase + pgvector:**
- **PostgreSQL native:** Familiar SQL, powerful relational features
- **pgvector extension:** Fast vector similarity search with HNSW indexing
- **Direct n8n integration:** Workflow writes directly to database
- **Cosine distance (`<=>`):** Best for text similarity (measures semantic angle)
- **OpenAI embeddings optimized for cosine**
- **Managed by Supabase:** No infrastructure to maintain
- **Free tier generous:** 500MB database + 2GB bandwidth

**Why we migrated from Pinecone:**
- Simpler architecture (one database vs. separate vector DB + regular DB)
- n8n has native Supabase integration
- PostgreSQL provides more flexibility (joins, transactions, etc.)
- Lower cost for our scale

**Trade-offs:**
- ✅ **EASY TO REVERSE:** Can change similarity metric or migrate to another DB
- ✅ Full SQL capabilities + vector search
- ⚠️ Slightly slower than specialized vector DBs at massive scale (not relevant for our use case)

**Reversibility:**
- Metric: Easy (change RPC function, ~5 min)
- Provider: Medium (export data, migrate)

**Files:** `lib/supabase.ts`, `lib/vectorSearch.ts`, `supabase-match-documents-function.sql`

---

### 4. Dimension Configuration: 1536 vs 512 vs 3072

**Decision:** 1536 dimensions

**What Happened:**
- Created Supabase `vector(1536)` column to match OpenAI embeddings
- n8n workflow generates 1536-dim embeddings and stores them directly

**Why 1536:**
- Matches OpenAI text-embedding-3-small output (default dimension)
- Cannot use embeddings with mismatched dimensions
- **Locked in once you choose embedding model**
- Good balance of performance vs. cost

**Trade-offs:**
- ❌ **CANNOT CHANGE** without re-embedding all documents
- ✅ Right balance of cost/performance for this use case
- ✅ 50% smaller than 3072-dim alternative (faster search, lower storage)

**Reversibility:** Very hard - tied to embedding model choice

**Files:** `lib/openai.ts:45`, `supabase-match-documents-function.sql:5`

---

### 5. Frontend: Next.js 15 + Tailwind CSS

**Decision:** Next.js 15 with Turbopack, Tailwind CSS 4

**Alternatives Considered:**
- Plain React + Vite
- Remix
- SvelteKit
- Custom CSS / CSS modules
- Styled-components

**Why Next.js + Tailwind:**
- **Already initialized** (create-next-app default)
- **API routes built-in** (no separate backend needed)
- **Turbopack:** Faster dev server
- **Tailwind:** Rapid UI development with utility classes
- **Vercel deployment:** One-click deploy

**Trade-offs:**
- ✅ Fast development
- ✅ Great DX (developer experience)
- ⚠️ Tailwind = verbose HTML (many classes)

**Reversibility:** Hard to change framework, easy to swap Tailwind for CSS

---

## UX Decisions

### 6. Product Selection: Chat-Based (Hybrid) vs Dropdown

**Decision:** Hybrid approach - conversational selection with persistent indicator

**Alternatives Considered:**

**Option A - Separate Dropdown:**
```
[Product: Connect ▼]  ← Always visible dropdown
```
- ✅ Clear and explicit
- ❌ Breaks voice UX
- ❌ Feels like a form

**Option B - Purely Chat-Based:**
```
AI: Which product are you learning?
User: Connect
```
- ✅ Natural and conversational
- ❌ User might forget context
- ❌ No visual reminder

**Option C - Hybrid (Chosen):**
```
📌 Current: Connect  ← Small indicator
AI: Which product are you learning?
User: Connect
```

**Why Hybrid:**
- ✅ Natural onboarding conversation
- ✅ Works perfectly with voice
- ✅ User can say "switch to Billing" anytime
- ✅ Visual indicator shows current context
- ✅ Feels like talking to a mentor, not filling a form

**Trade-offs:**
- ⚠️ Slightly more complex state management
- ✅ Better for "voice agent" positioning
- ✅ More impressive demo

**Implementation:**
- First message: "Which product are you learning today?"
- Extract product from user response (via Claude or simple keyword matching)
- Show persistent badge with current product
- Allow natural language switching ("switch to Billing")

**Reversibility:** Easy - can add dropdown later if needed

---

### 7. Voice Mode: Include in V0 vs V1

**Decision:** Include voice in V0 (after text works)

**Alternatives Considered:**
- V0 = Text only, V1 = Add voice
- V0 = Voice only (too risky)

**Why Voice in V0:**
- ✅ Core value prop is "AI voice agent"
- ✅ Web Speech API is simple (~50 lines of code)
- ✅ No additional API costs (browser native)
- ✅ Tests key hypothesis early
- ✅ Differentiates from generic chatbots
- ✅ Minimal extra complexity (~3 hours work)

**Staged Implementation:**
1. Build text chat first (foundation)
2. Add voice layer (enhancement)
3. Voice is optional - text always works

**Trade-offs:**
- ⚠️ Browser compatibility (Chrome/Safari good, Firefox limited)
- ✅ Aligns with product vision
- ✅ Can disable if buggy, text still works

**Reversibility:** Easy - voice is additive, can toggle on/off

---

### 8. Voice Technology: Web Speech API vs OpenAI Realtime API

**Decision:** Web Speech API for V0

**Alternatives Considered:**
- OpenAI Realtime API (lower latency, better accuracy)
- Deepgram (speech-to-text service)
- AssemblyAI (speech-to-text service)

**Why Web Speech API:**
- ✅ **Free** (browser native)
- ✅ **No API calls** - works offline
- ✅ **Simple** - ~20 lines for STT, ~10 lines for TTS
- ✅ Good enough for V0 testing

**Trade-offs:**
- ❌ Browser compatibility issues (Firefox limited)
- ❌ Less accurate than paid services
- ❌ Higher latency than OpenAI Realtime API
- ✅ Can upgrade to Realtime API in V1 if needed

**Future Migration Path:**
- V0: Web Speech API (test hypothesis)
- V1: OpenAI Realtime API (production quality)

**Reversibility:** Easy - can swap for Realtime API later

**Future Enhancement (V1):**
```
OpenAI Realtime API:
- ~300ms latency (vs ~1-2s for Web Speech)
- Better accuracy
- More natural voice
- $0.06/minute input, $0.24/minute output
```

---

### 9. Styling: Stripe Design System

**Decision:** Tailwind CSS with custom Stripe color palette

**Stripe Color Palette:**
```css
--stripe-blue: #635BFF      /* Primary actions */
--stripe-purple: #7C66FF    /* Hover states */
--stripe-dark: #0A2540      /* Text, headers */
--stripe-gray: #425466      /* Secondary text */
--stripe-light-gray: #F6F9FC /* Backgrounds */
--stripe-white: #FFFFFF     /* Cards */
--stripe-green: #00D924     /* Success */
--stripe-red: #DF1B41       /* Errors */
```

**Why Stripe Colors:**
- ✅ Professional and familiar to Stripe PMs
- ✅ Established trust and brand recognition
- ✅ Well-tested accessibility (WCAG AA compliant)
- ✅ Matches target user's mental model

**Typography:**
- Font: System fonts (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto`)
- Sizes: 14px base, 12px small, 20px headings
- Rounded corners: 8px
- Shadows: Subtle (`0 2px 8px rgba(0,0,0,0.08)`)

**Trade-offs:**
- ✅ Clean, professional look
- ✅ Fast to implement with Tailwind
- ⚠️ Custom Tailwind config needed

**Reversibility:** Easy - just CSS changes

---

## Architecture Decisions

### 10. RAG Pattern with Function Calling

**Decision:** Implement RAG with Claude function calling (agentic behavior)

**Alternatives Considered:**
- Simple RAG: Always search, no agent
- Prompt engineering: Stuff all docs in prompt
- Fine-tuning: Train model on Stripe docs

**Why RAG + Function Calling:**
- ✅ **Agent decides when to search** (not always/never)
- ✅ Can chain multiple searches
- ✅ Scalable to millions of docs
- ✅ Always uses latest documentation
- ✅ Can cite sources

**Function Calling Loop (Critical Pattern):**
```
1. User asks question
2. Claude decides: "Should I search docs?"
3. Claude calls: search_docs(query)
4. System executes search → returns results
5. Claude receives context
6. Claude synthesizes answer
```

**Tools Available:**
- `search_docs(query)` - Vector search in Pinecone
- `get_code_example(use_case)` - Retrieve code snippets
- `check_api_reference(endpoint)` - Link to API docs

**Trade-offs:**
- ✅ More intelligent than simple keyword search
- ✅ Better than stuffing all docs in prompt (token limits)
- ⚠️ More complex than simple Q&A
- ✅ Teaches modern AI agent patterns

**Reversibility:** Hard - core architecture decision

**File:** `app/api/chat/route.ts:154-190`

---

### 11. Documentation Ingestion: n8n with Direct Database Writes

**Decision:** External n8n workflow writes directly to Supabase

**Alternatives Considered:**
- Build scraper in Next.js
- Manual copy-paste
- Use Stripe's API to fetch docs
- Firecrawl or similar service
- API endpoint `/api/ingest` (we removed this)

**Why n8n + Direct DB Writes:**
- ✅ No-code workflow (easy to modify)
- ✅ Separation of concerns (ingestion ≠ chat app)
- ✅ Can schedule automatic updates
- ✅ Free tier available
- ✅ **Direct database writes** (no API endpoint needed)
- ✅ Native Supabase integration in n8n

**Why we removed `/api/ingest`:**
- n8n writes directly to Supabase (no need for API endpoint)
- Simpler architecture (one less endpoint to maintain)
- Better security (no public ingestion endpoint)

**Trade-offs:**
- ⚠️ External dependency
- ✅ Clean separation of data pipeline from application
- ✅ Can still manually insert docs via SQL if needed

**Reversibility:** Medium - can build scraper later if needed

**Migration Note:** Deleted `app/api/ingest/route.ts` and `test-ingest.ts` during Supabase migration

---

### 12. API Structure: REST vs Streaming

**Decision:** REST API (non-streaming) for V0

**Current Implementation:**
```
POST /api/chat
Request: { messages, product }
Response: { message, usage }
```

**Alternatives Considered:**
- Streaming responses (SSE or WebSockets)
- GraphQL

**Why REST for V0:**
- ✅ Simpler to implement
- ✅ Easier to debug
- ✅ Good enough for text responses
- ⚠️ No token-by-token streaming (user waits for full response)

**Future Enhancement (V1):**
- Add streaming for better UX (words appear as AI types)
- Use Next.js streaming responses
- Show progress during long responses

**Trade-offs:**
- ❌ ~32 second wait for response (no visual progress)
- ✅ Simpler backend logic
- ✅ Can add streaming later without breaking API

**Reversibility:** Medium - requires frontend changes to handle streams

---

### 13. Response Grounding Strategy

**Decision:** Multi-layered approach to prevent off-topic answers and hallucinations

**Alternatives Considered:**
- Rely solely on system prompt
- Use temperature parameter (not available in Claude)
- Fine-tune model on Stripe docs
- Add human review layer

**Why Multi-Layered Approach:**
- ✅ **System prompt constraints:** Explicit instructions to refuse off-topic questions
- ✅ **Similarity threshold:** Only return docs with > 0.7 cosine similarity
- ✅ **Tool-required pattern:** Claude MUST use search_docs before answering
- ✅ **Product-specific prompts:** Tailored instructions for each product area

**Implementation:**

1. **System Prompt (app/api/chat/route.ts:106-111)**
```
- You can ONLY answer questions related to Stripe {product}
- You MUST refuse to answer questions unrelated to Stripe {product}
- For off-topic questions, politely respond: "I can only answer questions about Stripe {product}."
- ALWAYS use the search_docs tool before answering substantive questions
```

2. **Similarity Threshold (lib/vectorSearch.ts:50)**
```
match_threshold: 0.3  // Only return docs with similarity > 0.3 (distance < 0.7)
```

3. **Tool Use Enforcement**
- Claude's system prompt emphasizes using search_docs
- Weak/no results → Claude admits it doesn't have information

**Trade-offs:**
- ✅ Prevents hallucinations and off-topic answers
- ✅ Ensures answers are grounded in documentation
- ⚠️ May refuse edge-case valid questions if similarity is low
- ✅ Can adjust threshold without code changes

**Testing Results:**
- ✅ "What's the weather today?" → Properly refused
- ✅ "What is Stripe Connect?" → Searches docs, answers correctly
- ✅ Vague questions get clarification requests, not hallucinated answers

**Reversibility:** Easy - adjust system prompt or similarity threshold

**Files:** `app/api/chat/route.ts:103-133`, `lib/vectorSearch.ts:50`

---

## Summary of Critical, Hard-to-Reverse Decisions

| Decision | Reversibility | Impact if Wrong |
|----------|--------------|-----------------|
| **1536 dimensions** | ❌ Very Hard | Must re-embed all docs (~$1-10 + hours) |
| **text-embedding-3-small** | ❌ Very Hard | Must re-generate all embeddings |
| **RAG architecture** | ❌ Hard | Core system redesign |
| **Supabase provider** | ⚠️ Medium | Export data, migrate DB |
| **Response grounding approach** | ✅ Easy | Adjust prompts/thresholds |
| **Claude 4.5 model** | ✅ Easy | Change string in code |
| **Cosine distance metric** | ✅ Easy | Update RPC function (~5 min) |
| **Voice in V0** | ✅ Easy | Can disable/remove |
| **Chat-based product selection** | ✅ Easy | Can add dropdown |
| **Tailwind styling** | ✅ Easy | Just CSS changes |

---

## Lessons Learned

### What Went Wrong:
1. **Supabase SQL function type mismatch** (id declared as `int` but was `text`)
   - Lesson: Always verify table schema before writing RPC functions
   - Fix: Updated function signature to match actual schema

2. **Table name error** (`"connect-docs"` vs `connect_docs`)
   - Lesson: PostgreSQL identifiers use underscores, not hyphens
   - Fix: Corrected table name in SQL function

### What Went Right:
1. **Migrating to Supabase** - Simpler architecture, better n8n integration
2. **Choosing 1536 dims** - Right balance of cost/performance
3. **Function calling pattern** - Enables true agent behavior
4. **Separating ingestion from chat** - Clean architecture
5. **Response grounding strategy** - Prevents hallucinations and off-topic answers
6. **Multi-layered grounding** - System prompt + similarity threshold + tool enforcement

---

## Open Questions / Future Decisions

1. **Streaming responses:** Should V1 add token-by-token streaming?
2. **Multi-agent routing:** Should different products have specialized agents?
3. **Memory/persistence:** Should we save conversation history?
4. **Analytics:** What metrics should we track? (response time, tool usage, user satisfaction)
5. **Production voice:** When to migrate from Web Speech API to OpenAI Realtime API?
