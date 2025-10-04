# Stripe Onboarding Agent - Complete Implementation Plan

## Product Vision
A personalized AI voice agent that helps new Stripe PMs ramp up on their specific product area (Connect, Billing, Payments, etc.) through conversational learning powered by RAG and function calling.

## Core Features (V0 + Function Calling)

### 1. Product Selection
- User selects their product area (Connect, Billing, Payments)
- Each product has pre-indexed documentation in vector DB
- Switching products = switching to different document collections

### 2. RAG-Powered Chat
- Text-based chat interface
- Retrieves relevant Stripe documentation chunks based on questions
- Claude API with custom system prompts per product
- Conversation history maintained in session

### 3. Function Calling (Agent Enhancement)
Agent has access to these tools and decides when to use them:
- `search_docs(query)` - Search vector DB for relevant documentation
- `get_code_example(product, use_case)` - Retrieve code snippets
- `check_api_reference(endpoint)` - Link to specific API documentation
- `create_quiz(topic)` - Generate learning check questions (optional)

### 4. Voice Mode
- Web Speech API for speech-to-text (browser native)
- Text-to-speech for responses (browser native)
- Same backend as text chat
- Voice input → transcribed → RAG + function calling → text response → spoken

### 5. Documentation Ingestion (n8n Automation)
- n8n workflow scrapes Stripe docs for each product
- Chunks documents, creates embeddings (OpenAI embeddings API)
- Stores in Pinecone vector database with product tags
- Can be re-run manually or on schedule to update knowledge

## Technical Architecture

```
┌─────────────────────────────────────────────────┐
│              Frontend (Next.js)                  │
│  - Product selector dropdown                     │
│  - Chat UI (text messages)                       │
│  - Voice controls (mic button, speaking indicator)│
│  - Conversation history display                  │
└─────────────────┬───────────────────────────────┘
                  │
┌─────────────────▼───────────────────────────────┐
│         Backend API (Next.js API Routes)         │
│  - POST /api/chat - main chat endpoint           │
│  - POST /api/ingest - receives docs from n8n     │
│  - Function calling logic                        │
└─────────┬───────────────────┬───────────────────┘
          │                   │
┌─────────▼─────────┐  ┌─────▼──────────────────┐
│  Claude API       │  │  Pinecone Vector DB    │
│  (Anthropic)      │  │  - Connect docs        │
│  - Tool use       │  │  - Billing docs        │
│  - Streaming      │  │  - Payments docs       │
└───────────────────┘  └────────────────────────┘
          │
┌─────────▼─────────┐
│   OpenAI API      │
│  (Embeddings only)│
└───────────────────┘

External Automation:
┌─────────────────────────────────────────────────┐
│              n8n Workflow                        │
│  1. Scrape Stripe docs (HTTP requests)           │
│  2. Parse HTML → extract content                 │
│  3. Chunk text (500 tokens each)                 │
│  4. Generate embeddings (OpenAI API)             │
│  5. POST to /api/ingest → store in Pinecone      │
└──────────────────────────────────────────────────┘
```

## Tech Stack

- **Frontend:** Next.js 14, TypeScript, Tailwind CSS
- **LLM:** Claude (Anthropic) with function calling
- **Vector DB:** Pinecone (free tier)
- **Embeddings:** OpenAI text-embedding-3-small
- **Automation:** n8n (cloud free tier)
- **Voice:** Web Speech API (browser native)
- **Deployment:** Vercel

## Build Order

1. **Project Setup**
   - ✅ Next.js + TypeScript + Tailwind initialized
   - Install dependencies (@anthropic-ai/sdk, @pinecone-database/pinecone, openai)
   - Create .env.local with API keys

2. **Pinecone Setup**
   - Create Pinecone account & index
   - Design schema (product tag, doc chunks, metadata)
   - Test connection

3. **n8n Documentation Ingestion**
   - Create n8n workflow to scrape Stripe Connect docs
   - Implement chunking strategy
   - Generate embeddings via OpenAI
   - Store in Pinecone via /api/ingest endpoint
   - Run for Connect, Billing, Payments

4. **RAG Retrieval Logic**
   - Build vector search function
   - Implement reranking/filtering by product
   - Test retrieval quality

5. **Chat API with Function Calling**
   - Create /api/chat endpoint
   - Implement Claude function calling
   - Define tool schemas (search_docs, get_code_example, etc.)
   - Tool execution logic
   - Response streaming

6. **Chat UI**
   - Chat message component
   - Product selector dropdown
   - Message history
   - Loading states
   - Error handling

7. **Voice Integration**
   - Add microphone button
   - Web Speech API speech-to-text
   - Send transcribed text to /api/chat
   - Text-to-speech for responses
   - Visual feedback (listening, speaking states)

8. **Polish & Deploy**
   - Landing page
   - Better styling
   - Error handling
   - Deploy to Vercel
   - Test end-to-end

## What This Teaches About AI Agents

✅ **Will Learn:**
- RAG (Retrieval Augmented Generation) - core agent pattern
- Function calling / tool use - agents making decisions
- Prompt engineering & system prompts
- LLM API integration (streaming, tokens, costs)
- Multi-step reasoning (question → tool selection → execution → synthesis)
- Vector embeddings & similarity search

⚠️ **Won't Learn (but can add in V1):**
- Multi-agent orchestration
- Complex planning/task decomposition
- Autonomous execution over time
- Agent-to-agent communication
- Learning from feedback

## Future Enhancements (Post-V0)

- **V1:** OpenAI Realtime API for lower-latency voice
- **V2:** Multi-source ingestion (YouTube, podcasts, blog posts)
- **V3:** Progress tracking & personalized learning paths
- **V4:** Quiz generation & knowledge testing
- **V5:** Multi-agent routing (specialized agents per product)

## Success Criteria

- Can answer 80%+ of basic Stripe product questions accurately
- Voice mode works reliably in Chrome/Safari
- Response time <3 seconds for text chat
- Successfully helps you onboard to Stripe Connect
- Function calling enhances responses with code examples & API refs

---

**Status:** Ready to build!
