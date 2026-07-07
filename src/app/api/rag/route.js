import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { retrieveContext } from '@/engine/rag/pipeline';
import { executeQuery } from '@/engine/workflows/index';

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const { query, team_id, top_k = 5 } = body;
    if (!query || !team_id) {
      return NextResponse.json({ error: 'query and team_id are required' }, { status: 400 });
    }

    const { data: team } = await supabase
      .from('teams')
      .select('*')
      .eq('id', team_id)
      .single();
    if (!team) return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    if (team.user_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { data: agents } = await supabase
      .from('agents')
      .select('*')
      .eq('team_id', team_id);

    if (agents && agents.length > 0) {
      const result = await executeQuery(team_id, agents, query, team.collaboration_type || 'SEQUENTIAL');
      return NextResponse.json({
        answer: result.answer,
        citations: result.citations,
        trace: result.trace,
        scorecard: result.scorecard,
      });
    }

    // Fallback: single-model RAG query (no agents configured)
    const context = await retrieveContext(query, { topK: top_k });
    const contextText = context.map(c => c.text).join('\n\n');

    const generateResponse = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || 'llama3.1:8b',
        prompt: `Context:\n${contextText}\n\nQuestion: ${query}\n\nAnswer based on the context above. If the context doesn't contain relevant information, say so.`,
        stream: false,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!generateResponse.ok) {
      return NextResponse.json({ error: 'Failed to generate response' }, { status: 502 });
    }

    const llmResult = await generateResponse.json();
    const citations = context.slice(0, 3).map(c => ({ text: c.text.substring(0, 200), score: c.score }));

    return NextResponse.json({
      answer: llmResult.response,
      citations,
      trace: [],
      scorecard: null,
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return NextResponse.json({ error: 'Request timed out' }, { status: 504 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
