import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { chatSchema } from '@/lib/validations';
import { retrieveContext } from '@/engine/rag/pipeline';
import { executeQuery } from '@/engine/workflows';
import { detectPromptInjection, sanitizeUserInput } from '@/lib/sanitize';
import { rateLimit } from '@/lib/rate-limit';

async function getSession(supabase, sessionId, userId) {
  const { data: session } = await supabase
    .from('chat_sessions')
    .select('*, teams!inner(user_id)')
    .eq('id', sessionId)
    .single();

  if (!session) return { session: null, error: 'Session not found', status: 404 };
  if (session.teams.user_id !== userId) return { session: null, error: 'Forbidden', status: 403 };
  return { session, error: null };
}

export async function GET(request, { params }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { sessionId } = await params;
    const { error: accessError, status } = await getSession(supabase, sessionId, user.id);
    if (accessError) return NextResponse.json({ error: accessError }, { status });

    const { data: messages, error } = await supabase
      .from('messages')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ messages });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request, { params }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { sessionId } = await params;
    const { session, error: accessError, status } = await getSession(supabase, sessionId, user.id);
    if (accessError) return NextResponse.json({ error: accessError }, { status });

    const body = await request.json();
    const validation = chatSchema.safeParse({ session_id: sessionId, message: body.message });
    if (!validation.success) {
      return NextResponse.json({ error: validation.error.errors }, { status: 400 });
    }

    const { message } = validation.data;

    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
    const rateCheck = rateLimit(ip);
    if (rateCheck.limited) {
      return NextResponse.json({ error: 'Rate limited', retryAfter: rateCheck.retryAfter }, { status: 429 });
    }

    const injection = detectPromptInjection(message);
    if (injection.detected) {
      return NextResponse.json({ error: 'Message flagged as potential prompt injection' }, { status: 400 });
    }

    const sanitizedMessage = sanitizeUserInput(message);

    const teamId = session.team_id;
    const collaborationType = session.collaboration_type || 'SEQUENTIAL';

    const { data: agents } = await supabase
      .from('agents')
      .select('*')
      .eq('team_id', teamId);

    if (!agents || agents.length === 0) {
      return NextResponse.json({ error: 'No agents found for this team' }, { status: 404 });
    }

    const context = await retrieveContext(sanitizedMessage, { topK: 5 });

    const result = await executeQuery(teamId, agents, sanitizedMessage, collaborationType);

    const citations = result.citations || [];

    await supabase.from('messages').insert({
      session_id: sessionId,
      role: 'user',
      content: sanitizedMessage,
      citations: citations,
    });

    const { data: assistantMsg } = await supabase
      .from('messages')
      .insert({
        session_id: sessionId,
        role: 'assistant',
        content: result.answer,
        citations: citations,
      })
      .select()
      .single();

    if (result.trace && result.trace.length > 0) {
      const { error: traceError } = await supabase
        .from('agent_traces')
        .insert(
          result.trace.map(t => ({
            session_id: sessionId,
            agent_id: t.agent_id,
            agent_name: t.agent_name,
            agent_role: t.agent_role,
            model_used: t.model_used,
            reasoning_summary: t.reasoning_summary,
            execution_time_ms: t.execution_time_ms,
            status: t.status,
            output: t.output,
          }))
        );
      if (traceError) {
        console.error('Failed to store traces:', traceError);
      }
    }

    if (result.scorecard) {
      await supabase
        .from('chat_sessions')
        .update({
          updated_at: new Date().toISOString(),
          scorecard: result.scorecard,
        })
        .eq('id', sessionId);
    } else {
      await supabase
        .from('chat_sessions')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', sessionId);
    }

    return NextResponse.json({
      message: assistantMsg,
      answer: result.answer,
      citations: result.citations,
      trace: result.trace,
      scorecard: result.scorecard,
    });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { sessionId } = await params;
    const { error: accessError, status } = await getSession(supabase, sessionId, user.id);
    if (accessError) return NextResponse.json({ error: accessError }, { status });

    const body = await request.json();
    if (!body.title || !body.title.trim()) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }

    const { error } = await supabase
      .from('chat_sessions')
      .update({ title: body.title.trim(), updated_at: new Date().toISOString() })
      .eq('id', sessionId);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true, title: body.title.trim() });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { sessionId } = await params;
    const { error: accessError, status } = await getSession(supabase, sessionId, user.id);
    if (accessError) return NextResponse.json({ error: accessError }, { status });

    const { error } = await supabase.from('chat_sessions').delete().eq('id', sessionId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
