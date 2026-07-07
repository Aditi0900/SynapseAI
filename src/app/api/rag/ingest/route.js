import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { processDocument } from '@/engine/processor';
import { rateLimit } from '@/lib/rate-limit';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const { documentId } = body;

    if (!documentId) {
      return NextResponse.json({ error: 'documentId is required' }, { status: 400 });
    }

    const { data: doc } = await supabase
      .from('documents')
      .select('*')
      .eq('id', documentId)
      .single();

    if (!doc) return NextResponse.json({ error: 'Document not found' }, { status: 404 });

    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
    const rateCheck = rateLimit(ip);
    if (rateCheck.limited) {
      return NextResponse.json({ error: 'Rate limited', retryAfter: rateCheck.retryAfter }, { status: 429 });
    }

    // Respond immediately — processing happens in the background.
    // The client polls document status (pending → processing → processed/failed).
    // Use waitUntil if available (Vercel/edge), otherwise plain fire-and-forget.
    const runInBackground = () =>
      processDocument(documentId).catch((err) => {
        console.error(`[ingest] processDocument failed for ${documentId}:`, err.message);
      });

    if (typeof globalThis.EdgeRuntime !== 'undefined' && request.waitUntil) {
      request.waitUntil(runInBackground());
    } else {
      // Node.js runtime: setImmediate lets the response flush before heavy work starts
      setImmediate(runInBackground);
    }

    return NextResponse.json({ documentId, status: 'processing' }, { status: 202 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
