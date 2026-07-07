import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';

export async function GET(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const team_id = searchParams.get('team_id');

    if (!team_id) {
      return NextResponse.json({ error: 'team_id query parameter is required' }, { status: 400 });
    }

    const { data: team } = await supabase
      .from('teams')
      .select('user_id')
      .eq('id', team_id)
      .single();

    if (!team) return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    if (team.user_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { data: sessions, error } = await supabase
      .from('chat_sessions')
      .select('*')
      .eq('team_id', team_id)
      .order('updated_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const history = sessions.map((session) => ({
      id: session.id,
      title: session.title,
      created_at: session.created_at,
      updated_at: session.updated_at,
    }));

    return NextResponse.json({ sessions: history });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
