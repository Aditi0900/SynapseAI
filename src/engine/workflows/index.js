import { runSequentialWorkflow } from './sequential';
import { runDebateWorkflow } from './debate';
import { runHierarchicalWorkflow } from './hierarchical';
import { retrieveContext } from '../rag/pipeline';

export async function executeQuery(teamId, agents, query, collaborationType, supabase, send) {
  const context = await retrieveContext(query, { topK: 3, supabase });

  const effectiveType = resolveCollaborationType(collaborationType, agents, send);
  console.log('[executeQuery] collaborationType=%s effectiveType=%s agents=%d', collaborationType, effectiveType, agents.length);
  for (const a of agents) {
    console.log('[executeQuery] agent: name=%s role=%s model=%s', a.name, a.role, a.assigned_model);
  }

  let result;
  switch (effectiveType) {
    case 'DEBATE':
      console.log('[executeQuery] Running Debate workflow');
      result = await runDebateWorkflow(agents, query, context, send);
      break;
    case 'HIERARCHICAL':
      result = await runHierarchicalWorkflow(agents, query, context, send);
      break;
    case 'SEQUENTIAL':
    default:
      result = await runSequentialWorkflow(agents, query, context, send);
      break;
  }

  const scorecard = generateScorecard(result.traces, context);
  
  const answer = (result.answer || '').trim();
  if (!answer && context.length > 0) {
    const ctxSnippets = context.slice(0, 3).map(c => c.text.substring(0, 200)).join(' ');
    return {
      answer: `Based on the retrieved documents:\n${ctxSnippets}\n\nPlease review the citations above for relevant information.`,
      citations: context.slice(0, 3).map(c => ({ text: c.text.substring(0, 300), score: c.score })),
      trace: result.traces || [],
      scorecard,
    };
  }
  return {
    answer: answer || 'No answer was generated. Please try rephrasing your question.',
    citations: context.slice(0, 3).map(c => ({ text: c.text.substring(0, 300), score: c.score })),
    trace: result.traces || [],
    scorecard,
  };
}

function resolveCollaborationType(requested, agents, send) {
  if (!agents || agents.length === 0) return 'SEQUENTIAL';
  if (requested === 'DEBATE' && agents.length < 2) {
    if (send) send({ type: 'status', status: 'fallback', message: 'Debate mode needs 2+ agents. Falling back to Sequential.' });
    return 'SEQUENTIAL';
  }
  if (requested === 'HIERARCHICAL' && agents.length < 2) {
    if (send) send({ type: 'status', status: 'fallback', message: 'Hierarchical mode needs 2+ agents. Falling back to Sequential.' });
    return 'SEQUENTIAL';
  }
  return requested;
}

function generateScorecard(traces, context) {
  const totalTraces = traces.length;
  const completedTraces = traces.filter(t => t.status === 'completed');
  const completionRatio = completedTraces.length / Math.max(1, totalTraces);

  const hasCitations = context.length > 0;
  const avgExecutionTime = completedTraces.reduce((sum, t) => sum + (t.execution_time_ms || 0), 0) / Math.max(1, completedTraces.length);
  const executionPenalty = avgExecutionTime > 120000 ? 2 : avgExecutionTime > 60000 ? 1 : 0;

  const outputQuality = completedTraces.reduce((sum, t) => {
    const output = t.output || t.reasoning_summary || '';
    const length = output.length;
    if (length > 1500) return sum + 4;
    if (length > 500) return sum + 3;
    if (length > 100) return sum + 2;
    if (length > 30) return sum + 1;
    return sum + 0.5;
  }, 0) / Math.max(1, completedTraces.length);

  const modelVariety = Math.min(3, new Set(traces.map(t => t.model_used)).size);

  const overallQuality = Math.min(10, Math.max(1, Math.round(
    (completionRatio * 3 + outputQuality * 2 + (hasCitations ? 2 : 0) - executionPenalty) * 10 / 7
  )));
  const citationAccuracy = Math.min(10, Math.max(1,
    hasCitations ? Math.round(5 + context.length) : 2
  ));
  const insightDepth = Math.min(10, Math.max(1, Math.round(
    outputQuality * 2.5 + completionRatio * 2
  )));
  const modelBalance = Math.min(10, Math.max(1, Math.round(
    modelVariety * 2.5 + completionRatio * 2
  )));
  const reasoningQuality = Math.min(10, Math.max(1, Math.round(
    (overallQuality + insightDepth + citationAccuracy) / 3
  )));

  return {
    overall_score: overallQuality,
    citation_accuracy: citationAccuracy,
    insight_depth: insightDepth,
    model_balance: modelBalance,
    reasoning_quality: reasoningQuality,
  };
}
