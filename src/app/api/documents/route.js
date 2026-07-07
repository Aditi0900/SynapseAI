import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { knowledgeBaseSchema } from '@/lib/validations';

export async function GET(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const knowledge_base_id = searchParams.get('knowledge_base_id');

    if (!knowledge_base_id) {
      return NextResponse.json({ error: 'knowledge_base_id query parameter is required' }, { status: 400 });
    }

    const { data: kb } = await supabase
      .from('knowledge_bases')
      .select('*, teams!inner(user_id)')
      .eq('id', knowledge_base_id)
      .single();

    if (!kb) return NextResponse.json({ error: 'Knowledge base not found' }, { status: 404 });
    if (kb.teams.user_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .eq('knowledge_base_id', knowledge_base_id)
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ documents: data });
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
    const { name, description, team_id } = body;

    if (!name || !team_id) {
      return NextResponse.json({ error: 'name and team_id are required' }, { status: 400 });
    }

    const { data: team } = await supabase
      .from('teams')
      .select('user_id')
      .eq('id', team_id)
      .single();

    if (!team) return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    if (team.user_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { data: kb, error: kbError } = await supabase
      .from('knowledge_bases')
      .insert({ name, description, team_id, user_id: user.id })
      .select()
      .single();

    if (kbError) return NextResponse.json({ error: kbError.message }, { status: 500 });
    return NextResponse.json({ knowledge_base: kb }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
