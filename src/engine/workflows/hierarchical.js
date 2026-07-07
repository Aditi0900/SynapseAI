import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { generateChat, getModelTimeout } from '../ollama';

const HierarchicalState = Annotation.Root({
  currentInput: Annotation({ default: () => '' }),
  traces: Annotation({ default: () => [] }),
  context: Annotation({ default: () => [] }),
  query: Annotation({ default: () => '' }),
  plan: Annotation({ default: () => '' }),
  delegateOutputs: Annotation({ default: () => [] }),
  coordinator: Annotation({ default: () => null }),
  delegates: Annotation({ default: () => [] }),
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

function safeText(val) {
  return typeof val === 'string' ? val : String(val ?? '');
}

export async function runHierarchicalWorkflow(agents, query, context, send) {
  const coordinator = agents[0];
  const delegates = agents.slice(1);
  const contextStr = truncateContext(context);

  const workflow = new StateGraph(HierarchicalState);

  workflow.addNode('coordinator_plan', async (state) => {
    const startTime = Date.now();
    const stageName = 'Plan';
    if (send) send({ type: 'agent_start', agent: { id: `${coordinator.id}-plan`, name: `${coordinator.name} (${stageName})`, role: 'Coordinator', model: coordinator.assigned_model } });
    try {
      const plan = safeText(await generateChat(coordinator.assigned_model, [
        { role: 'system', content: `${coordinator.system_prompt}\nYou are the coordinator. Break down this query into subtasks for your team.\n\nContext:\n${contextStr}` },
        { role: 'user', content: `Query: ${state.query}\n\nAvailable agents: ${state.delegates.map(a => `${a.name} (${a.role})`).join(', ')}\n\nBreak down the query and assign subtasks to each agent.` },
      ], { timeout: getModelTimeout(coordinator.assigned_model) }));
      if (send) send({ type: 'agent_done', agent_name: `${coordinator.name} (${stageName})`, summary: plan.substring(0, 500), execution_time_ms: Date.now() - startTime });
      return {
        currentInput: plan,
        plan,
        traces: [...state.traces, {
          agent_id: `${coordinator.id}-plan`, agent_name: `${coordinator.name} (${stageName})`, agent_role: 'Coordinator',
          model_used: coordinator.assigned_model, reasoning_summary: plan.substring(0, 500),
          retrieved_chunks: context, execution_time_ms: Date.now() - startTime, status: 'completed', output: plan,
        }],
      };
    } catch (err) {
      if (send) send({ type: 'agent_done', agent_name: `${coordinator.name} (${stageName})`, summary: `Error: ${err.message}`, execution_time_ms: Date.now() - startTime });
      return { currentInput: `[Coordinator error: ${err.message}]`, plan: `[Planning error: ${err.message}]`, traces: [...state.traces, { agent_id: `${coordinator.id}-plan`, agent_name: `${coordinator.name} (${stageName})`, agent_role: 'Coordinator', model_used: coordinator.assigned_model, reasoning_summary: `Error: ${err.message}`, retrieved_chunks: context, execution_time_ms: Date.now() - startTime, status: 'failed', output: '' }] };
    }
  });

  for (let i = 0; i < delegates.length; i++) {
    const delegate = delegates[i];
    const stageName = `Delegate-${i + 1}`;

    workflow.addNode(`delegate_${i}`, async (state) => {
      const dStart = Date.now();
      if (send) send({ type: 'agent_start', agent: { id: `${delegate.id}-del${i}`, name: `${delegate.name} (${stageName})`, role: delegate.role, model: delegate.assigned_model } });
      try {
        const prompt = `Query: ${state.query}\n\nCoordinator's plan:\n${state.plan}\n\nYour subtask as ${delegate.role}: Focus on your area of expertise and provide evidence from the documents.`;
        const output = safeText(await generateChat(delegate.assigned_model, [
          { role: 'system', content: `${delegate.system_prompt}\nContext:\n${contextStr}` },
          { role: 'user', content: prompt },
        ], { timeout: getModelTimeout(delegate.assigned_model) }));
        if (send) send({ type: 'agent_done', agent_name: `${delegate.name} (${stageName})`, summary: output.substring(0, 500), execution_time_ms: Date.now() - dStart });
        const entry = { name: delegate.name, role: delegate.role, output };
        return {
          currentInput: output,
          delegateOutputs: [...state.delegateOutputs, entry],
          traces: [...state.traces, {
            agent_id: `${delegate.id}-del${i}`, agent_name: `${delegate.name} (${stageName})`, agent_role: delegate.role,
            model_used: delegate.assigned_model, reasoning_summary: output.substring(0, 500),
            retrieved_chunks: context, execution_time_ms: Date.now() - dStart, status: 'completed', output,
          }],
        };
      } catch (err) {
        return { currentInput: `[Delegate ${delegate.name} error: ${err.message}]`, delegateOutputs: [...state.delegateOutputs, { name: delegate.name, role: delegate.role, output: `[Error: ${err.message}]` }], traces: [...state.traces, { agent_id: `${delegate.id}-del${i}`, agent_name: `${delegate.name} (${stageName})`, agent_role: delegate.role, model_used: delegate.assigned_model, reasoning_summary: `Error: ${err.message}`, retrieved_chunks: context, execution_time_ms: Date.now() - dStart, status: 'failed', output: '' }] };
      }
    });
  }

  workflow.addNode('synthesizer', async (state) => {
    const sStart = Date.now();
    const stageName = 'Synthesis';
    if (send) send({ type: 'agent_start', agent: { id: `${coordinator.id}-synth`, name: `${coordinator.name} (${stageName})`, role: 'Coordinator', model: coordinator.assigned_model } });
    try {
      const delegateSummary = state.delegateOutputs.map(d => `${d.name} (${d.role}):\n${d.output}`).join('\n\n');
      const final = safeText(await generateChat(coordinator.assigned_model, [
        { role: 'system', content: `${coordinator.system_prompt}\nSynthesize all delegate responses into a final comprehensive answer with clear recommendations.\n\nContext:\n${contextStr}` },
        { role: 'user', content: `Query: ${state.query}\n\nCoordinator plan:\n${state.plan}\n\nDelegate responses:\n${delegateSummary}\n\nProvide the final synthesized answer with evidence:` },
      ], { timeout: getModelTimeout(coordinator.assigned_model) }));
      if (send) send({ type: 'agent_done', agent_name: `${coordinator.name} (${stageName})`, summary: final.substring(0, 500), execution_time_ms: Date.now() - sStart });
      return {
        currentInput: final,
        traces: [...state.traces, {
          agent_id: `${coordinator.id}-synth`, agent_name: `${coordinator.name} (${stageName})`, agent_role: 'Coordinator',
          model_used: coordinator.assigned_model, reasoning_summary: final.substring(0, 500),
          retrieved_chunks: context, execution_time_ms: Date.now() - sStart, status: 'completed', output: final,
        }],
      };
    } catch (err) {
      return { currentInput: state.plan, traces: [...state.traces, { agent_id: `${coordinator.id}-synth`, agent_name: `${coordinator.name} (${stageName})`, agent_role: 'Coordinator', model_used: coordinator.assigned_model, reasoning_summary: `Error: ${err.message}`, retrieved_chunks: context, execution_time_ms: Date.now() - sStart, status: 'failed', output: '' }] };
    }
  });

  workflow.addEdge(START, 'coordinator_plan');
  for (let i = 0; i < delegates.length; i++) {
    workflow.addEdge('coordinator_plan', `delegate_${i}`);
    workflow.addEdge(`delegate_${i}`, 'synthesizer');
  }
  if (delegates.length === 0) {
    workflow.addEdge('coordinator_plan', 'synthesizer');
  }
  workflow.addEdge('synthesizer', END);

  const app = workflow.compile();

  const result = await app.invoke({
    query,
    currentInput: query,
    traces: [],
    context,
    plan: '',
    delegateOutputs: [],
    coordinator,
    delegates,
  });

  return { answer: result.currentInput, traces: result.traces };
}