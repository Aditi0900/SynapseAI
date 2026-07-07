import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { getDailyQueries, getModelUsage } from '@/lib/analytics';

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { count: totalTeams } = await supabase
      .from('teams')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id);

    const { data: teamIds } = await supabase
      .from('teams')
      .select('id')
      .eq('user_id', user.id);

    const teamIdList = teamIds?.map((t) => t.id) || [];
    let totalDocuments = 0;
    let totalSessions = 0;
    let totalQueries = 0;
    let sessionIds = [];

    if (teamIdList.length > 0) {
      const { data: kbs } = await supabase
        .from('knowledge_bases')
        .select('id')
        .in('team_id', teamIdList);

      const kbIds = kbs?.map(kb => kb.id) || [];

      const { count: docCount } = await supabase
        .from('documents')
        .select('*', { count: 'exact', head: true })
        .in('knowledge_base_id', kbIds);
      totalDocuments = docCount || 0;

      const { data: sessions } = await supabase
        .from('chat_sessions')
        .select('id')
        .in('team_id', teamIdList);

      sessionIds = sessions?.map(s => s.id) || [];
      totalSessions = sessionIds.length;

      if (sessionIds.length > 0) {
        const { count: msgCount } = await supabase
          .from('messages')
          .select('*', { count: 'exact', head: true })
          .eq('role', 'assistant')
          .in('session_id', sessionIds);
        totalQueries = msgCount || 0;
      }
    }

    const { count: directDocCount } = await supabase
      .from('documents')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id);
    if (directDocCount > totalDocuments) totalDocuments = directDocCount;

    const dailyQueries = await getDailyQueries(user.id);
    const modelUsage = await getModelUsage(user.id);

    const mostUsedModels = modelUsage.length > 0
      ? modelUsage.sort((a, b) => b.count - a.count).slice(0, 5)
      : [{ model: 'llama3.1:8b', count: 0 }];

    const queriesPerDay = dailyQueries.length > 0 ? dailyQueries : [];

    let avgResponseTimeMs = 0;
    let avgQuality = 0;

    if (sessionIds.length > 0) {
      const { data: traceTimes } = await supabase
        .from('agent_traces')
        .select('execution_time_ms')
        .in('session_id', sessionIds);

      avgResponseTimeMs = traceTimes && traceTimes.length > 0
        ? Math.round(traceTimes.reduce((sum, t) => sum + (t.execution_time_ms || 0), 0) / traceTimes.length)
        : 0;

      const { data: scores } = await supabase
        .from('research_scores')
        .select('overall_score')
        .in('session_id', sessionIds);

      avgQuality = scores && scores.length > 0
        ? Math.round(scores.reduce((sum, s) => sum + (s.overall_score || 0), 0) / scores.length * 10) / 10
        : 0;
    }

    return NextResponse.json({
      total_queries: totalQueries,
      avg_response_time_ms: avgResponseTimeMs,
      total_teams: totalTeams || 0,
      total_documents: totalDocuments,
      total_sessions: totalSessions,
      most_used_models: mostUsedModels,
      queries_per_day: queriesPerDay,
      avg_quality: avgQuality,
    });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
