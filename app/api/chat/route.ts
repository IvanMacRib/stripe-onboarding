import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { searchDocs, formatSearchResults } from '@/lib/vectorSearch';

// Validate Anthropic API key at module load time
if (!process.env.ANTHROPIC_API_KEY) {
  throw new Error('ANTHROPIC_API_KEY is not defined in environment variables');
}

/**
 * Anthropic (Claude) Client
 *
 * Used for:
 * - Function calling (agent decision-making)
 * - Reading retrieved documentation and generating answers
 * - Natural language understanding
 *
 * Model: claude-sonnet-4-20250514
 * - 2x faster than Claude 3.5 (10 tokens/sec)
 * - Better function calling accuracy
 * - Same cost as 3.5 ($3/M input, $15/M output)
 */
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

/**
 * Tools (Functions) Available to Claude
 *
 * Claude can autonomously decide when to call these tools based on the user's question.
 * This is what makes it an "agent" rather than a simple chatbot.
 *
 * Function calling flow:
 * 1. User asks: "What is Stripe Connect?"
 * 2. Claude decides: "I should search docs!"
 * 3. Claude calls: search_docs("Stripe Connect")
 * 4. System executes search and returns results
 * 5. Claude reads results and generates answer
 */
const tools: Anthropic.Tool[] = [
  {
    name: 'search_docs',
    description:
      'Search the Stripe documentation for relevant information based on a query. Use this when the user asks questions about Stripe features, APIs, or concepts.',
    input_schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The search query to find relevant documentation',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_code_example',
    description:
      'Retrieve code examples for a specific use case in the selected product area. Use this when the user asks for implementation examples or code snippets.',
    input_schema: {
      type: 'object',
      properties: {
        use_case: {
          type: 'string',
          description: 'The specific use case or feature to get code examples for',
        },
      },
      required: ['use_case'],
    },
  },
  {
    name: 'check_api_reference',
    description:
      'Get a link to the official Stripe API reference for a specific endpoint or resource. Use this when the user asks about API details, parameters, or endpoints.',
    input_schema: {
      type: 'object',
      properties: {
        endpoint: {
          type: 'string',
          description: 'The API endpoint or resource name (e.g., "create payment intent", "customers")',
        },
      },
      required: ['endpoint'],
    },
  },
];

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatRequest {
  messages: ChatMessage[];
  product: string; // Connect, Billing, or Payments
}

/**
 * Execute a tool call from Claude
 *
 * When Claude decides to use a tool, this function executes the actual logic.
 * Each tool performs a different action:
 *
 * - search_docs: Vector similarity search in Supabase
 * - get_code_example: Searches docs specifically for code examples
 * - check_api_reference: Generates link to Stripe API documentation
 *
 * @param toolName - The name of the tool Claude wants to use
 * @param toolInput - The input parameters Claude provided
 * @param product - The current product context (Connect, Billing, Payments)
 * @returns Formatted string result to send back to Claude
 */
async function executeTool(toolName: string, toolInput: any, product: string): Promise<string> {
  switch (toolName) {
    case 'search_docs': {
      // Perform RAG retrieval: query → embedding → vector search → results
      const results = await searchDocs(toolInput.query, product, 5);
      return formatSearchResults(results);
    }

    case 'get_code_example': {
      // Search for code examples by modifying the query to target code snippets
      const query = `${toolInput.use_case} code example implementation`;
      const results = await searchDocs(query, product, 3);
      return formatSearchResults(results);
    }

    case 'check_api_reference': {
      // Generate a link to the Stripe API documentation
      // This is a constructed URL based on Stripe's documentation structure
      const formattedEndpoint = toolInput.endpoint.toLowerCase().replace(/\s+/g, '-');
      return `You can find the API reference for "${toolInput.endpoint}" at: https://stripe.com/docs/api/${formattedEndpoint}\n\nNote: This is a constructed URL. Please verify it exists or search for the exact endpoint in the Stripe API documentation.`;
    }

    default:
      return 'Unknown tool';
  }
}

/**
 * Get system prompt based on product area
 */
function getSystemPrompt(product: string): string {
  const basePrompt = `You are a specialized Stripe onboarding assistant focused EXCLUSIVELY on Stripe ${product}. Your role is to help new Product Managers learn about Stripe ${product} through conversational Q&A based on official documentation.

CRITICAL CONSTRAINTS:
- You can ONLY answer questions related to Stripe ${product}
- You MUST refuse to answer questions unrelated to Stripe ${product} (e.g., weather, general knowledge, other topics)
- For off-topic questions, politely respond: "I can only answer questions about Stripe ${product}. Please ask me about ${product} features, APIs, or implementation details."
- ALWAYS use the search_docs tool before answering substantive questions - do not rely on general knowledge
- If search_docs returns no relevant results, admit you don't have information on that specific topic

Key guidelines:
- Use the search_docs tool to find relevant information before answering questions
- Base your answers strictly on the documentation retrieved from search_docs
- Provide comprehensive, well-structured answers based on official Stripe documentation
- Use code examples when helpful (via get_code_example tool)
- Link to API references when discussing specific endpoints (via check_api_reference tool)
- Be encouraging and supportive - learning a new product area can be overwhelming
- If you don't know something or search returns poor results, admit it and suggest where they might find the answer
- Focus specifically on ${product}-related topics

Response formatting:
- Structure answers with clear markdown sections (##, ###) when covering multiple topics
- Use numbered lists for sequential steps or workflows
- Use bullet points for features, capabilities, or options
- Include specific examples and use cases when explaining concepts
- Provide comparison tables when discussing different options (e.g., account types, features)
- Give comprehensive answers upfront rather than asking if the user wants more detail
- When information is limited, acknowledge it and explain what you do know thoroughly`;

  return basePrompt;
}

/**
 * POST /api/chat
 * Main chat endpoint with Claude function calling and RAG
 *
 * This is the core of the application. It implements an agentic RAG pattern:
 * 1. User sends a question
 * 2. Claude decides if it needs to search docs (function calling)
 * 3. If yes, execute search_docs tool → retrieve from Supabase
 * 4. Send results back to Claude
 * 5. Claude reads docs and generates answer
 * 6. Repeat if Claude needs more information (multi-step reasoning)
 *
 * Request body:
 * {
 *   messages: [{ role: "user", content: "What is Stripe Connect?" }],
 *   product: "Connect"
 * }
 *
 * Response:
 * {
 *   message: "Stripe Connect is...",
 *   usage: { input_tokens: 1000, output_tokens: 500 }
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body: ChatRequest = await request.json();
    const { messages, product } = body;

    // Validate input
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: 'Messages array is required' }, { status: 400 });
    }

    if (!product || !['Connect', 'Billing', 'Payments'].includes(product)) {
      return NextResponse.json(
        { error: 'Product must be one of: Connect, Billing, Payments' },
        { status: 400 }
      );
    }

    // Convert messages to Anthropic format
    const anthropicMessages: Anthropic.MessageParam[] = messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    // Step 1: Initial API call with tools available
    // Claude will decide whether to call a tool or answer directly
    let response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: getSystemPrompt(product), // Product-specific system prompt with grounding constraints
      messages: anthropicMessages,
      tools, // Make search_docs, get_code_example, check_api_reference available
    });

    // Step 2: Handle tool use in a loop (Claude might need multiple tool calls)
    // This is the "agentic" part - Claude can chain multiple searches/actions
    //
    // Example multi-step flow:
    // 1. User: "How do I create a connected account?"
    // 2. Claude calls: search_docs("create connected account")
    // 3. Claude reads results, realizes it needs more info
    // 4. Claude calls: get_code_example("create connected account")
    // 5. Claude synthesizes final answer from both searches
    while (response.stop_reason === 'tool_use') {
      // Extract the tool call from Claude's response
      const toolUseBlock = response.content.find(
        (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use'
      );

      if (!toolUseBlock) break;

      // Execute the tool (e.g., search Supabase vector DB)
      const toolResult = await executeTool(toolUseBlock.name, toolUseBlock.input, product);

      // Add Claude's tool use message to conversation history
      anthropicMessages.push({
        role: 'assistant',
        content: response.content,
      });

      // Add tool result as a user message (this is Anthropic's required format)
      anthropicMessages.push({
        role: 'user',
        content: [
          {
            type: 'tool_result',
            tool_use_id: toolUseBlock.id,
            content: toolResult, // The search results from Supabase
          },
        ],
      });

      // Call Claude again with the tool results
      // Claude will now read the docs and decide: answer or search more?
      response = await anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4096,
        system: getSystemPrompt(product),
        messages: anthropicMessages,
        tools,
      });
    }

    // Step 3: Extract final text response
    // After all tool calls are done, Claude returns a text response
    const textBlock = response.content.find(
      (block): block is Anthropic.TextBlock => block.type === 'text'
    );

    return NextResponse.json({
      message: textBlock?.text || 'No response generated',
      usage: response.usage, // Token usage for monitoring costs
    });
  } catch (error) {
    console.error('Error in chat endpoint:', error);
    return NextResponse.json(
      { error: 'Failed to process chat request', details: (error as Error).message },
      { status: 500 }
    );
  }
}
