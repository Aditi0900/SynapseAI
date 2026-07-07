import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { generateChat, getModelTimeout } from '../ollama';

const AgentState = Annotation.Root({
  currentInput: Annotation({ default: () => '' }),
  traces: Annotation({ default: () => [] }),
  context: Annotation({ default: () => [] }),
});

function truncateContext(context, maxChars = 3000) {
  if (!context || context.length === 0) return 'No relevant documents were found for this query.';
  let result = '';
  for (const c of context) {
    const snippet = (c.text || '').substring(0, 800);
    if (result.length + snippet.length + 10 > maxChars) break;
    result += `\n${snippet}`;
  }
  return result.trim();
}

export async function runSequentialWorkflow(agents, query, context, send) {
  const workflow = new StateGraph(AgentState);

  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    const timeout = getModelTimeout(agent.assigned_model);
    const stageName = `Step ${i + 1}`;
    console.log('[Sequential] agent[%d]: name=%s role=%s model=%s timeout=%d', i, agent.name, agent.role, agent.assigned_model, timeout);
    workflow.addNode(`agent_${i}`, async (state) => {
      const startTime = Date.now();
      const contextStr = truncateContext(state.context);

      if (send) send({ type: 'agent_start', agent: { id: `${agent.id}-step${i}`, name: `${agent.name} (${stageName})`, role: agent.role, model: agent.assigned_model } });

      const messages = [
        {
          role: 'system',
          content: `${agent.system_prompt}\n\nRole: ${agent.role}\nResponse style: ${agent.response_style}\n\nContext:\n${contextStr}`,
        },
        { role: 'user', content: state.currentInput },
      ];

      try {
        const raw = await generateChat(agent.assigned_model, messages, { timeout });
        const response = typeof raw === 'string' ? raw : String(raw ?? '');
        const execution_time_ms = Date.now() - startTime;
        const trace = {
          agent_id: `${agent.id}-step${i}`, agent_name: `${agent.name} (${stageName})`, agent_role: agent.role,
          model_used: agent.assigned_model, reasoning_summary: response.substring(0, 500),
          retrieved_chunks: context, execution_time_ms,
          status: 'completed', output: response,
        };
        if (send) send({
          type: 'agent_done',
          agent_name: `${agent.name} (${stageName})`,
          summary: response.substring(0, 500),
          execution_time_ms,
        });
        return {
          currentInput: response,
          traces: [...state.traces, trace],
        };
      } catch (error) {
        const execution_time_ms = Date.now() - startTime;
        const trace = {
          agent_id: `${agent.id}-step${i}`, agent_name: `${agent.name} (${stageName})`, agent_role: agent.role,
          model_used: agent.assigned_model, reasoning_summary: `Error: ${error.message}`,
          retrieved_chunks: context, execution_time_ms,
          status: 'failed', output: null,
        };
        if (send) send({
          type: 'agent_done',
          agent_name: `${agent.name} (${stageName})`,
          summary: `Error: ${error.message}`,
          execution_time_ms,
        });
        return {
          currentInput: i === 0 ? query : state.currentInput,
          traces: [...state.traces, trace],
        };
      }
    });
  }

  workflow.addEdge(START, 'agent_0');
  for (let i = 0; i < agents.length - 1; i++) {
    workflow.addEdge(`agent_${i}`, `agent_${i + 1}`);
  }
  workflow.addEdge(`agent_${agents.length - 1}`, END);

  const app = workflow.compile();

  const result = await app.invoke({
    currentInput: query,
    traces: [],
    context,
  });

  return { answer: result.currentInput, traces: result.traces };
}
