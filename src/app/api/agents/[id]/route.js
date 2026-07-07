import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { agentSchema } from '@/lib/validations';

async function checkAccess(supabase, agentId, userId) {
  const { data: agent } = await supabase
    .from('agents')
    .select('*, teams!inner(user_id)')
    .eq('id', agentId)
    .single();

  if (!agent) return { agent: null, error: 'Agent not found', status: 404 };
  if (agent.teams.user_id !== userId) return { agent: null, error: 'Forbidden', status: 403 };
  return { agent, error: null };
}

export async function GET(request, { params }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const { agent, error: accessError, status } = await checkAccess(supabase, id, user.id);
    if (accessError) return NextResponse.json({ error: accessError }, { status });

    return NextResponse.json({ agent });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const { agent: existing, error: accessError, status } = await checkAccess(supabase, id, user.id);
    if (accessError) return NextResponse.json({ error: accessError }, { status });

    const body = await request.json();
    const validation = agentSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json({ error: validation.error.errors }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('agents')
      .update(validation.data)
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ agent: data });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const { error: accessError, status } = await checkAccess(supabase, id, user.id);
    if (accessError) return NextResponse.json({ error: accessError }, { status });

    const { error } = await supabase.from('agents').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
