import { NextRequest, NextResponse } from 'next/server';
import { searchDocs } from '@/lib/vectorSearch';

/**
 * POST /api/search
 * Direct search endpoint for querying documentation
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { query, product = 'Connect', top_k = 5 } = body;

    if (!query) {
      return NextResponse.json({ error: 'Query is required' }, { status: 400 });
    }

    if (!['Connect', 'Billing', 'Payments'].includes(product)) {
      return NextResponse.json(
        { error: 'Product must be one of: Connect, Billing, Payments' },
        { status: 400 }
      );
    }

    // Search Pinecone
    const results = await searchDocs(query, product, top_k);

    return NextResponse.json({
      success: true,
      query,
      product,
      results: results.map((result) => ({
        score: result.score,
        text: result.metadata.text,
        source: result.metadata.source,
        title: result.metadata.title,
        id: result.id,
      })),
      count: results.length,
    });
  } catch (error) {
    console.error('Error searching documents:', error);
    return NextResponse.json(
      { error: 'Failed to search documents', details: (error as Error).message },
      { status: 500 }
    );
  }
}
