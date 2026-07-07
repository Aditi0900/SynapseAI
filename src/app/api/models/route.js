import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return NextResponse.json({ error: 'Failed to fetch models from Ollama' }, { status: 502 });
    }

    const data = await response.json();

    const models = (data.models || []).map((model) => ({
      name: model.name,
      size: model.size,
      modified_at: model.modified_at,
      details: model.details || {},
    }));

    return NextResponse.json({ models });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return NextResponse.json({ error: 'Ollama instance not reachable' }, { status: 504 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
