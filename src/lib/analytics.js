import { createClient } from '@/lib/supabase-server';

export async function getDailyQueries(userId) {
  const supabase = await createClient();

  const { data: sessions } = await supabase
    .from('chat_sessions')
    .select('id')
    .eq('user_id', userId);

  if (!sessions || sessions.length === 0) return [];

  const sessionIds = sessions.map(s => s.id);

  const { data: messages } = await supabase
    .from('messages')
    .select('created_at')
    .eq('role', 'assistant')
    .in('session_id', sessionIds)
    .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
    .order('created_at', { ascending: true });

  const dayCounts = {};
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dayCounts[d.toISOString().split('T')[0]] = 0;
  }

  (messages || []).forEach(m => {
    const date = new Date(m.created_at).toISOString().split('T')[0];
    if (dayCounts[date] !== undefined) dayCounts[date]++;
  });

  return Object.entries(dayCounts).map(([date, count]) => ({ date, count }));
}

export async function getModelUsage(userId) {
  const supabase = await createClient();

  const { data: sessions } = await supabase
    .from('chat_sessions')
    .select('id')
    .eq('user_id', userId);

  if (!sessions || sessions.length === 0) return [];

  const sessionIds = sessions.map(s => s.id);

  const { data: traces } = await supabase
    .from('agent_traces')
    .select('model_used')
    .in('session_id', sessionIds);

  const modelCounts = {};
  (traces || []).forEach(t => {
    modelCounts[t.model_used] = (modelCounts[t.model_used] || 0) + 1;
  });

  return Object.entries(modelCounts).map(([model, count]) => ({ model, count }));
}
