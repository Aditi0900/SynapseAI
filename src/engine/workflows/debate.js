import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { generateChat, getModelTimeout } from '../ollama';

const DebateState = Annotation.Root({
  currentInput: Annotation({ default: () => '' }),
  traces: Annotation({ default: () => [] }),
  context: Annotation({ default: () => [] }),
  query: Annotation({ default: () => '' }),
  answer1: Annotation({ default: () => '' }),
  challenge: Annotation({ default: () => '' }),
  defense: Annotation({ default: () => '' }),
  researcher: Annotation({ default: () => null }),
  critic: Annotation({ default: () => null }),
  synthesizer: Annotation({ default: () => null }),
});

const MAX_CONTEXT_CHARS = 2000;
const MAX_AGENT_OUTPUT = 1500;
const MAX_SUMMARY_CHARS = 500;
const MAX_SUMMARY_PASS = 500;

function truncateContext(context) {
  if (!context || context.length === 0) return 'No relevant documents were found for this query.';
  let result = '';
  for (const c of context) {
    const snippet = (c.text || '').substring(0, MAX_CONTEXT_CHARS / Math.max(1, context.length));
    if (result.length + snippet.length + 10 > MAX_CONTEXT_CHARS) break;
    result += `\n${snippet}`;
  }
  return result.trim();
}

function truncateText(text, maxChars) {
  if (!text) return '';
  const s = typeof text === 'string' ? text : String(text);
  return s.length > maxChars ? s.substring(0, maxChars) + '...' : s;
}

function safeText(val) {
  return typeof val === 'string' ? val : String(val ?? '');
}

const STAGES = ['research', 'critique', 'defense', 'synthesis'];

export async function runDebateWorkflow(agents, query, context, send) {
  const researcher = agents.find(a => a.role === 'Researcher') || agents[0];
  const critic = agents.find(a => a.role === 'Critic') || (agents.length > 1 ? agents[1] : agents[0]);
  const synthesizer = agents.find(a => a.role === 'Synthesizer') || (agents.length > 2 ? agents[2] : agents[0]);
  console.log('[Debate] researcher=%s model=%s', researcher.name, researcher.assigned_model);
  console.log('[Debate] critic=%s model=%s', critic.name, critic.assigned_model);
  console.log('[Debate] synthesizer=%s model=%s', synthesizer.name, synthesizer.assigned_model);
  const contextStr = truncateContext(context);
  console.log('[Debate] context_str_chars=%d retrieved_chunks=%d', contextStr.length, context.length);

  const workflow = new StateGraph(DebateState);

  workflow.addNode('research_agent', async (state) => {
    const startTime = Date.now();
    const stageName = 'Research';
    const systemContent = `${researcher.system_prompt}\nRespond in under 400 words. Use ONLY the retrieved context below. Never invent documents, URLs, authors, or citations. If information is not in the context, say "Not found in retrieved context."\n\nRetrieved Context:\n${contextStr}`;
    const userContent = state.query;
    const inputChars = systemContent.length + userContent.length;
    console.log('[Debate] Researcher START model=%s input_chars=%d input_tokens≈%d', researcher.assigned_model, inputChars, Math.round(inputChars / 4));
    if (send) send({ type: 'agent_start', agent: { id: `${researcher.id}-research`, name: `${researcher.name} (${stageName})`, role: 'Researcher', model: researcher.assigned_model } });
    try {
      const response = safeText(await generateChat(researcher.assigned_model, [
        { role: 'system', content: systemContent },
        { role: 'user', content: userContent },
      ], { timeout: getModelTimeout(researcher.assigned_model) }));
      const duration = Date.now() - startTime;
      const cps = response.length > 0 && duration > 0 ? Math.round(response.length / (duration / 1000)) : 0;
      const tps = cps > 0 ? Math.round(cps / 4) : 0;
      console.log('[Debate] Researcher duration=%ds output_chars=%d chars/sec=%d tokens/sec=%d', Math.round(duration / 1000), response.length, cps, tps);
      const summary = truncateText(response, MAX_SUMMARY_CHARS);
      const answerSummary = truncateText(response, MAX_AGENT_OUTPUT);
      if (send) send({ type: 'agent_done', agent_name: `${researcher.name} (${stageName})`, summary, execution_time_ms: duration });
      return {
        currentInput: answerSummary,
        answer1: answerSummary,
        traces: [...state.traces, {
          agent_id: `${researcher.id}-research`, agent_name: `${researcher.name} (${stageName})`, agent_role: 'Researcher',
          model_used: researcher.assigned_model, reasoning_summary: summary,
          retrieved_chunks: context, execution_time_ms: duration, status: 'completed', output: truncateText(response, 2000),
        }],
      };
    } catch (err) {
      const duration = Date.now() - startTime;
      console.log('[Debate] Researcher FAILED duration=%ds error=%s', Math.round(duration / 1000), err.message);
      return {
        traces: [...state.traces, { agent_id: `${researcher.id}-research`, agent_name: `${researcher.name} (${stageName})`, agent_role: 'Researcher', model_used: researcher.assigned_model, reasoning_summary: `Failed: ${err.message}`, retrieved_chunks: context, execution_time_ms: duration, status: 'failed', output: '' }],
        currentInput: '',
        answer1: '',
      };
    }
  });

  workflow.addNode('critic_agent', async (state) => {
    const startTime = Date.now();
    const stageName = 'Critique';
    const hasResearch = state.answer1 && state.answer1.length > 0;
    const systemContent = `${critic.system_prompt}\nRespond in under 300 words. Challenge the Researcher ONLY using the retrieved context. Never invent documents, URLs, authors, or citations. If a claim lacks support in the context, state "Not found in retrieved context."`;
    const userContent = hasResearch
      ? `Question: ${state.query}\n\nResearcher:\n${state.answer1}\n\nList your critiques:`
      : `Question: ${state.query}\n\nNo research available. Provide alternative perspective.`;
    const inputChars = systemContent.length + userContent.length;
    console.log('[Debate] Critic START model=%s input_chars=%d input_tokens≈%d', critic.assigned_model, inputChars, Math.round(inputChars / 4));
    if (send) send({ type: 'agent_start', agent: { id: `${critic.id}-critique`, name: `${critic.name} (${stageName})`, role: 'Critic', model: critic.assigned_model } });
    try {
      const response = safeText(await generateChat(critic.assigned_model, [
        { role: 'system', content: systemContent },
        { role: 'user', content: userContent },
      ], { timeout: getModelTimeout(critic.assigned_model) }));
      const duration = Date.now() - startTime;
      const cps = response.length > 0 && duration > 0 ? Math.round(response.length / (duration / 1000)) : 0;
      const tps = cps > 0 ? Math.round(cps / 4) : 0;
      console.log('[Debate] Critic duration=%ds output_chars=%d chars/sec=%d tokens/sec=%d', Math.round(duration / 1000), response.length, cps, tps);
      const summary = truncateText(response, MAX_SUMMARY_CHARS);
      const challengeSummary = truncateText(response, MAX_AGENT_OUTPUT);
      if (send) send({ type: 'agent_done', agent_name: `${critic.name} (${stageName})`, summary, execution_time_ms: duration });
      return {
        currentInput: challengeSummary,
        challenge: challengeSummary,
        traces: [...state.traces, {
          agent_id: `${critic.id}-critique`, agent_name: `${critic.name} (${stageName})`, agent_role: 'Critic',
          model_used: critic.assigned_model, reasoning_summary: summary,
          retrieved_chunks: context, execution_time_ms: duration, status: 'completed', output: truncateText(response, 2000),
        }],
      };
    } catch (err) {
      const duration = Date.now() - startTime;
      console.log('[Debate] Critic FAILED duration=%ds error=%s', Math.round(duration / 1000), err.message);
      return { currentInput: state.currentInput, challenge: '', traces: [...state.traces, { agent_id: `${critic.id}-critique`, agent_name: `${critic.name} (${stageName})`, agent_role: 'Critic', model_used: critic.assigned_model, reasoning_summary: `Failed: ${err.message}`, retrieved_chunks: context, execution_time_ms: duration, status: 'failed', output: '' }] };
    }
  });

  workflow.addNode('defense_agent', async (state) => {
    const startTime = Date.now();
    const stageName = 'Defense';
    const hasResearch = state.answer1 && state.answer1.length > 0;
    const hasCritique = state.challenge && state.challenge.length > 0;
    const systemContent = `${researcher.system_prompt}\nRespond in under 300 words. Defend or refine your position using ONLY the retrieved context. Never invent documents, URLs, authors, or citations. Address each critique point with actual context evidence or state "Not found in retrieved context."`;
    const userContent = hasResearch && hasCritique
      ? `Question: ${state.query}\n\nYour answer:\n${state.answer1}\n\nCriticism:\n${state.challenge}\n\nProvide your refined position:`
      : hasResearch
        ? `Question: ${state.query}\n\nYour answer:\n${state.answer1}\n\nStrengthen your position with more evidence.`
        : `Question: ${state.query}\n\nProvide your analysis of this question.`;
    const inputChars = systemContent.length + userContent.length;
    console.log('[Debate] Defense START model=%s input_chars=%d input_tokens≈%d', researcher.assigned_model, inputChars, Math.round(inputChars / 4));
    if (send) send({ type: 'agent_start', agent: { id: `${researcher.id}-defense`, name: `${researcher.name} (${stageName})`, role: 'Defense', model: researcher.assigned_model } });
    try {
      const response = safeText(await generateChat(researcher.assigned_model, [
        { role: 'system', content: systemContent },
        { role: 'user', content: userContent },
      ], { timeout: getModelTimeout(researcher.assigned_model) }));
      const duration = Date.now() - startTime;
      const cps = response.length > 0 && duration > 0 ? Math.round(response.length / (duration / 1000)) : 0;
      const tps = cps > 0 ? Math.round(cps / 4) : 0;
      console.log('[Debate] Defense duration=%ds output_chars=%d chars/sec=%d tokens/sec=%d', Math.round(duration / 1000), response.length, cps, tps);
      const summary = truncateText(response, MAX_SUMMARY_CHARS);
      const defenseSummary = truncateText(response, MAX_AGENT_OUTPUT);
      if (send) send({ type: 'agent_done', agent_name: `${researcher.name} (${stageName})`, summary, execution_time_ms: duration });
      return {
        currentInput: defenseSummary,
        defense: defenseSummary,
        traces: [...state.traces, {
          agent_id: `${researcher.id}-defense`, agent_name: `${researcher.name} (${stageName})`, agent_role: 'Defense',
          model_used: researcher.assigned_model, reasoning_summary: summary,
          retrieved_chunks: context, execution_time_ms: duration, status: 'completed', output: truncateText(response, 2000),
        }],
      };
    } catch (err) {
      const duration = Date.now() - startTime;
      console.log('[Debate] Defense FAILED duration=%ds error=%s', Math.round(duration / 1000), err.message);
      return { currentInput: state.currentInput, defense: '', traces: [...state.traces, { agent_id: `${researcher.id}-defense`, agent_name: `${researcher.name} (${stageName})`, agent_role: 'Defense', model_used: researcher.assigned_model, reasoning_summary: `Failed: ${err.message}`, retrieved_chunks: context, execution_time_ms: duration, status: 'failed', output: '' }] };
    }
  });

  workflow.addNode('synthesizer_agent', async (state) => {
    const startTime = Date.now();
    const stageName = 'Synthesis';
    const hasResearch = state.answer1 && state.answer1.length > 0;
    const hasCritique = state.challenge && state.challenge.length > 0;
    const hasDefense = state.defense && state.defense.length > 0;
    const systemContent = `${synthesizer.system_prompt}\nRespond in under 400 words. Synthesize the debate summaries into a final answer. Use ONLY the summaries below and the retrieved context. Never invent documents, URLs, authors, or citations. If information is absent, do not fabricate it.\n\nFormat your answer exactly as:\n\nResearcher Position:\n[Summarize the Researcher's recommendation]\n\nCritic Position:\n[Summarize the Critic's concerns]\n\nResearcher Defense:\n[Summarize how the Researcher defended their position]\n\nFinal Synthesis:\nRecommendation:\n[What to choose]\nWhy:\n[Key reasons from the documents]\nCounterarguments:\n[Address potential objections]\nFinal Decision:\n[Conclusive recommendation grounded in evidence]\n\nCitations:\n[Cite specific chunks from context, e.g. [Chunk 1], [Chunk 2]]`;
    const parts = [`Question: ${state.query}`];
    if (hasResearch) parts.push(`\n\nResearcher Position:\n${truncateText(state.answer1, MAX_SUMMARY_PASS)}`);
    if (hasCritique) parts.push(`\n\nCritic Position:\n${truncateText(state.challenge, MAX_SUMMARY_PASS)}`);
    if (hasDefense) parts.push(`\n\nResearcher Defense:\n${truncateText(state.defense, MAX_SUMMARY_PASS)}`);
    parts.push(`\n\nProduce the final structured answer with all sections. Base your answer ONLY on the summaries above and the retrieved context. Never invent external information.`);
    const userContent = parts.join('');
    const inputChars = systemContent.length + userContent.length;
    console.log('[Debate] Synthesizer START model=%s input_chars=%d input_tokens≈%d', synthesizer.assigned_model, inputChars, Math.round(inputChars / 4));
    if (send) send({ type: 'agent_start', agent: { id: `${synthesizer.id}-synthesis`, name: `${synthesizer.name} (${stageName})`, role: 'Synthesizer', model: synthesizer.assigned_model } });
    try {
      const response = safeText(await generateChat(synthesizer.assigned_model, [
        { role: 'system', content: systemContent },
        { role: 'user', content: userContent },
      ], { timeout: getModelTimeout(synthesizer.assigned_model) }));
      const duration = Date.now() - startTime;
      const cps = response.length > 0 && duration > 0 ? Math.round(response.length / (duration / 1000)) : 0;
      const tps = cps > 0 ? Math.round(cps / 4) : 0;
      console.log('[Debate] Synthesizer duration=%ds output_chars=%d chars/sec=%d tokens/sec=%d', Math.round(duration / 1000), response.length, cps, tps);
      const summary = truncateText(response, MAX_SUMMARY_CHARS);
      if (send) send({ type: 'agent_done', agent_name: `${synthesizer.name} (${stageName})`, summary, execution_time_ms: duration });
      return {
        currentInput: response,
        traces: [...state.traces, {
          agent_id: `${synthesizer.id}-synthesis`, agent_name: `${synthesizer.name} (${stageName})`, agent_role: 'Synthesizer',
          model_used: synthesizer.assigned_model, reasoning_summary: summary,
          retrieved_chunks: context, execution_time_ms: duration, status: 'completed', output: truncateText(response, 5000),
        }],
      };
    } catch (err) {
      const duration = Date.now() - startTime;
      console.log('[Debate] Synthesizer FAILED duration=%ds error=%s', Math.round(duration / 1000), err.message);
      return { currentInput: state.currentInput || `[Synthesis failed: ${err.message}]`, traces: [...state.traces, { agent_id: `${synthesizer.id}-synthesis`, agent_name: `${synthesizer.name} (${stageName})`, agent_role: 'Synthesizer', model_used: synthesizer.assigned_model, reasoning_summary: `Failed: ${err.message}`, retrieved_chunks: context, execution_time_ms: duration, status: 'failed', output: '' }] };
    }
  });

  workflow.addEdge(START, 'research_agent');
  workflow.addEdge('research_agent', 'critic_agent');
  workflow.addEdge('critic_agent', 'defense_agent');
  workflow.addEdge('defense_agent', 'synthesizer_agent');
  workflow.addEdge('synthesizer_agent', END);

  const app = workflow.compile();

  const result = await app.invoke({
    query,
    currentInput: query,
    traces: [],
    context,
    answer1: '',
    challenge: '',
    defense: '',
    researcher,
    critic,
    synthesizer,
  });

  return { answer: result.currentInput, traces: result.traces };
}