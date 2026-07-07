import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { checkOllamaHealth } from '@/engine/ollama';
import { verifyModels } from '@/engine/models';

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const [ollamaHealth, dbStats, usersCount, teamsCount, docsCount, sessionsCount] = await Promise.all([
      checkOllamaHealth(),
      getDatabaseStats(supabase),
      countTable(supabase, 'profiles'),
      countTable(supabase, 'teams'),
      countTable(supabase, 'documents'),
      countTable(supabase, 'chat_sessions'),
    ]);

    const models = await verifyModels();

    return NextResponse.json({
      ollama: {
        healthy: ollamaHealth.healthy,
        models: ollamaHealth.models.map(m => m.name),
        installed: models.installed,
        missing: models.missing,
      },
      database: dbStats,
      counts: {
        users: usersCount,
        teams: teamsCount,
        documents: docsCount,
        sessions: sessionsCount,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

async function countTable(supabase, table) {
  try {
    const { count } = await supabase.from(table).select('*', { count: 'exact', head: true });
    return count || 0;
  } catch {
    return 0;
  }
}

async function getDatabaseStats(supabase) {
  try {
    const { data } = await supabase.rpc('get_db_stats').maybeSingle();
    if (data) return data;
  } catch {}
  try {
    const { data: tables } = await supabase
      .from('information_schema.tables')
      .select('table_name')
      .eq('table_schema', 'public');
    return { tables: (tables || []).map(t => t.table_name) };
  } catch {
    return { tables: [] };
  }
}
