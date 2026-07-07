import { NextResponse } from 'next/server';
import { retrieveContext } from '@/engine/rag/pipeline';

export async function GET() {
  const result = await retrieveContext('describe the screenshot', { topK: 5 });
  return NextResponse.json({
    count: result.length,
    items: result.map(r => ({ text: r.text.substring(0, 120), score: r.score })),
  });
}
