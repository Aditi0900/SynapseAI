import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';

export async function GET(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const session_id = searchParams.get('session_id');

    if (!session_id) {
      return NextResponse.json({ error: 'session_id query parameter is required' }, { status: 400 });
    }

    const { data: session } = await supabase
      .from('chat_sessions')
      .select('*, teams!inner(user_id)')
      .eq('id', session_id)
      .single();

    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    if (session.teams.user_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { data: scorecard, error } = await supabase
      .from('research_scores')
      .select('*')
      .eq('session_id', session_id)
      .single();

    if (error && error.code !== 'PGRST116') {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ scorecard: scorecard || null });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const {
      session_id,
      overall_score,
      citation_accuracy,
      insight_depth,
      model_balance,
      reasoning_quality,
    } = body;

    if (!session_id) {
      return NextResponse.json({ error: 'session_id is required' }, { status: 400 });
    }

    const { data: session } = await supabase
      .from('chat_sessions')
      .select('*, teams!inner(user_id)')
      .eq('id', session_id)
      .single();

    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    if (session.teams.user_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { data: existing } = await supabase
      .from('research_scores')
      .select('id')
      .eq('session_id', session_id)
      .maybeSingle();

    let result;

    if (existing) {
      const { data, error } = await supabase
        .from('research_scores')
        .update({
          overall_score,
          citation_accuracy,
          insight_depth,
          model_balance,
          reasoning_quality,
        })
        .eq('session_id', session_id)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      result = data;
    } else {
      const { data, error } = await supabase
        .from('research_scores')
        .insert({
          session_id,
          overall_score,
          citation_accuracy,
          insight_depth,
          model_balance,
          reasoning_quality,
        })
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      result = data;
    }

    return NextResponse.json({ scorecard: result }, { status: existing ? 200 : 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
