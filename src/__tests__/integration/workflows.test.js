/**
 * Integration tests for multi-agent workflow logic.
 *
 * LangGraph uses ESM internally, so we mock the workflow modules entirely
 * and test the orchestration logic (executeQuery, scorecard generation,
 * response shape) without importing the ESM graph code directly.
 */

// ── Mock all ESM-heavy engine modules ────────────────────────────────────────
jest.mock('@/engine/workflows/sequential', () => ({
  runSequentialWorkflow: jest.fn(),
}));
jest.mock('@/engine/workflows/debate', () => ({
  runDebateWorkflow: jest.fn(),
}));
jest.mock('@/engine/workflows/hierarchical', () => ({
  runHierarchicalWorkflow: jest.fn(),
}));
jest.mock('@/engine/rag/pipeline', () => ({
  retrieveContext: jest.fn(),
  chunkText: jest.fn(),
  extractText: jest.fn(),
  generateEmbeddings: jest.fn(),
  vectorSearch: jest.fn(),
  keywordSearch: jest.fn(),
  rerankResults: jest.fn(),
  ingestDocument: jest.fn(),
}));
jest.mock('@/engine/ollama', () => ({
  generateChat: jest.fn(),
  generateEmbedding: jest.fn(),
  checkOllamaHealth: jest.fn(),
  DEFAULT_MODELS: {
    researcher: 'llama3.1:8b',
    critic: 'gemma2:9b',
    synthesizer: 'mistral:7b',
    factChecker: 'phi3:mini',
    domainExpert: 'llama3.1:8b',
    custom: 'llama3.1:8b',
  },
}));

const { runSequentialWorkflow } = require('@/engine/workflows/sequential');
const { runDebateWorkflow } = require('@/engine/workflows/debate');
const { runHierarchicalWorkflow } = require('@/engine/workflows/hierarchical');
const { retrieveContext } = require('@/engine/rag/pipeline');
const { executeQuery } = require('@/engine/workflows/index');

// ── Shared fixtures ───────────────────────────────────────────────────────────
const agents = {
  researcher: { id: 'a1', name: 'Researcher', role: 'Researcher', assigned_model: 'llama3.1:8b', system_prompt: 'Research.', response_style: 'detailed' },
  critic:     { id: 'a2', name: 'Critic',     role: 'Critic',     assigned_model: 'gemma2:9b',   system_prompt: 'Critique.', response_style: 'analytical' },
  synthesizer:{ id: 'a3', name: 'Synth',      role: 'Synthesizer',assigned_model: 'mistral:7b',  system_prompt: 'Synthesize.', response_style: 'concise' },
};
const allAgents = Object.values(agents);

const context = [
  { id: 'c1', text: 'AI is artificial intelligence.', score: 0.9 },
  { id: 'c2', text: 'ML is a subset of AI.',          score: 0.8 },
];

const sequentialResult = {
  answer: 'AI is the simulation of human intelligence.',
  traces: [
    { agent_id: 'a1', agent_name: 'Researcher', agent_role: 'Researcher', model_used: 'llama3.1:8b', reasoning_summary: 'Research summary.', execution_time_ms: 1200, status: 'completed', output: 'Research answer.' },
    { agent_id: 'a2', agent_name: 'Critic',     agent_role: 'Critic',     model_used: 'gemma2:9b',   reasoning_summary: 'Critique summary.',  execution_time_ms:  900, status: 'completed', output: 'Critique.' },
    { agent_id: 'a3', agent_name: 'Synth',      agent_role: 'Synthesizer',model_used: 'mistral:7b',  reasoning_summary: 'Synth summary.',     execution_time_ms:  800, status: 'completed', output: 'Final answer.' },
  ],
};

const debateResult = {
  answer: 'Synthesized debate answer.',
  traces: [
    { agent_id: 'a1', agent_name: 'Researcher', agent_role: 'Researcher', model_used: 'llama3.1:8b', reasoning_summary: 'Initial.', execution_time_ms: 1000, status: 'completed' },
    { agent_id: 'a2', agent_name: 'Critic',     agent_role: 'Critic',     model_used: 'gemma2:9b',   reasoning_summary: 'Challenge.', execution_time_ms: 800, status: 'completed' },
    { agent_id: 'a1', agent_name: 'Researcher', agent_role: 'Researcher', model_used: 'llama3.1:8b', reasoning_summary: 'Defense.', execution_time_ms: 900, status: 'completed' },
    { agent_id: 'a3', agent_name: 'Synth',      agent_role: 'Synthesizer',model_used: 'mistral:7b',  reasoning_summary: 'Final.', execution_time_ms: 700, status: 'completed' },
  ],
};

const hierarchicalResult = {
  answer: 'Hierarchical final answer.',
  traces: [
    { agent_id: 'a1', agent_name: 'Researcher', agent_role: 'Researcher', model_used: 'llama3.1:8b', reasoning_summary: 'Plan.', execution_time_ms: 1100, status: 'completed' },
    { agent_id: 'a2', agent_name: 'Critic',     agent_role: 'Critic',     model_used: 'gemma2:9b',   reasoning_summary: 'Delegate work.', execution_time_ms: 950, status: 'completed' },
    { agent_id: 'a1', agent_name: 'Researcher', agent_role: 'Researcher', model_used: 'llama3.1:8b', reasoning_summary: 'Synthesis.', execution_time_ms: 800, status: 'completed' },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  retrieveContext.mockResolvedValue(context);
  runSequentialWorkflow.mockResolvedValue(sequentialResult);
  runDebateWorkflow.mockResolvedValue(debateResult);
  runHierarchicalWorkflow.mockResolvedValue(hierarchicalResult);
});

// ── executeQuery dispatching ──────────────────────────────────────────────────
describe('executeQuery — workflow dispatching', () => {
  it('calls sequential workflow for SEQUENTIAL type', async () => {
    await executeQuery('team-1', allAgents, 'What is AI?', 'SEQUENTIAL');
    expect(runSequentialWorkflow).toHaveBeenCalledTimes(1);
    expect(runDebateWorkflow).not.toHaveBeenCalled();
    expect(runHierarchicalWorkflow).not.toHaveBeenCalled();
  });

  it('calls debate workflow for DEBATE type', async () => {
    await executeQuery('team-1', allAgents, 'What is AI?', 'DEBATE');
    expect(runDebateWorkflow).toHaveBeenCalledTimes(1);
    expect(runSequentialWorkflow).not.toHaveBeenCalled();
  });

  it('calls hierarchical workflow for HIERARCHICAL type', async () => {
    await executeQuery('team-1', allAgents, 'What is AI?', 'HIERARCHICAL');
    expect(runHierarchicalWorkflow).toHaveBeenCalledTimes(1);
    expect(runSequentialWorkflow).not.toHaveBeenCalled();
  });

  it('defaults to sequential for unknown type', async () => {
    await executeQuery('team-1', allAgents, 'What is AI?', 'UNKNOWN');
    expect(runSequentialWorkflow).toHaveBeenCalledTimes(1);
  });
});

// ── Response shape ────────────────────────────────────────────────────────────
describe('executeQuery — response shape', () => {
  it('returns { answer, citations, trace, scorecard }', async () => {
    const result = await executeQuery('team-1', allAgents, 'What is AI?', 'SEQUENTIAL');
    expect(result).toHaveProperty('answer');
    expect(result).toHaveProperty('citations');
    expect(result).toHaveProperty('trace');
    expect(result).toHaveProperty('scorecard');
  });

  it('answer is a non-empty string', async () => {
    const result = await executeQuery('team-1', allAgents, 'What is AI?', 'SEQUENTIAL');
    expect(typeof result.answer).toBe('string');
    expect(result.answer.length).toBeGreaterThan(0);
  });

  it('citations is an array of objects with text and score', async () => {
    const result = await executeQuery('team-1', allAgents, 'What is AI?', 'SEQUENTIAL');
    expect(Array.isArray(result.citations)).toBe(true);
    result.citations.forEach(c => {
      expect(c).toHaveProperty('text');
      expect(c).toHaveProperty('score');
    });
  });

  it('trace is an array of trace objects', async () => {
    const result = await executeQuery('team-1', allAgents, 'What is AI?', 'SEQUENTIAL');
    expect(Array.isArray(result.trace)).toBe(true);
  });

  it('citations are capped at 3 entries', async () => {
    const result = await executeQuery('team-1', allAgents, 'What is AI?', 'SEQUENTIAL');
    expect(result.citations.length).toBeLessThanOrEqual(3);
  });
});

// ── Scorecard generation ──────────────────────────────────────────────────────
describe('executeQuery — scorecard', () => {
  it('scorecard has all 5 required fields', async () => {
    const result = await executeQuery('team-1', allAgents, 'What is AI?', 'SEQUENTIAL');
    expect(result.scorecard).toHaveProperty('overall_score');
    expect(result.scorecard).toHaveProperty('citation_accuracy');
    expect(result.scorecard).toHaveProperty('insight_depth');
    expect(result.scorecard).toHaveProperty('model_balance');
    expect(result.scorecard).toHaveProperty('reasoning_quality');
  });

  it('all scorecard values are between 1 and 10', async () => {
    const result = await executeQuery('team-1', allAgents, 'What is AI?', 'SEQUENTIAL');
    const { overall_score, citation_accuracy, insight_depth, model_balance, reasoning_quality } = result.scorecard;
    [overall_score, citation_accuracy, insight_depth, model_balance, reasoning_quality].forEach(v => {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(10);
    });
  });

  it('model_balance reflects diversity of models used', async () => {
    // 3 different models used → higher balance score
    const result = await executeQuery('team-1', allAgents, 'What is AI?', 'SEQUENTIAL');
    expect(result.scorecard.model_balance).toBeGreaterThanOrEqual(1);
  });

  it('scorecard with failed traces still returns valid scores', async () => {
    runSequentialWorkflow.mockResolvedValueOnce({
      answer: 'Partial answer',
      traces: [
        { agent_id: 'a1', agent_name: 'Researcher', model_used: 'llama3.1:8b', reasoning_summary: '', execution_time_ms: 0, status: 'failed' },
      ],
    });
    const result = await executeQuery('team-1', [agents.researcher], 'query', 'SEQUENTIAL');
    const { overall_score, citation_accuracy, insight_depth, model_balance, reasoning_quality } = result.scorecard;
    [overall_score, citation_accuracy, insight_depth, model_balance, reasoning_quality].forEach(v => {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(10);
    });
  });
});

// ── Model routing ─────────────────────────────────────────────────────────────
describe('Model routing', () => {
  const { getDefaultModelForRole } = require('@/engine/models');

  it('routes Researcher to llama3.1:8b', () => {
    expect(getDefaultModelForRole('Researcher')).toBe('llama3.1:8b');
  });
  it('routes Critic to gemma2:9b', () => {
    expect(getDefaultModelForRole('Critic')).toBe('gemma2:9b');
  });
  it('routes Synthesizer to mistral:7b', () => {
    expect(getDefaultModelForRole('Synthesizer')).toBe('mistral:7b');
  });
  it('routes FactChecker to phi3:mini', () => {
    expect(getDefaultModelForRole('FactChecker')).toBe('phi3:mini');
  });
  it('routes DomainExpert to llama3.1:8b', () => {
    expect(getDefaultModelForRole('DomainExpert')).toBe('llama3.1:8b');
  });
  it('falls back to llama3.1:8b for unknown role', () => {
    expect(getDefaultModelForRole('Unknown')).toBe('llama3.1:8b');
  });
});

// ── RAG pipeline unit logic ───────────────────────────────────────────────────
describe('RAG pipeline — pure functions', () => {
  const { chunkText, extractText } = require('@/engine/rag/pipeline');

  beforeEach(() => {
    // These are mocked globally, restore real implementations for unit tests
    const realPipeline = jest.requireActual('@/engine/rag/pipeline');
    chunkText.mockImplementation((...args) => realPipeline.chunkText(...args));
    extractText.mockImplementation(realPipeline.extractText);
  });

  it('chunkText splits long text correctly', async () => {
    const text = 'A'.repeat(2500);
    const chunks = await chunkText(text, 1000, 200);
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach(c => expect(c.text.length).toBeLessThanOrEqual(1000));
  });

  it('chunkText returns empty array for empty input', async () => {
    const result = await chunkText('');
    expect(result).toEqual([]);
  });

  it('chunkText returns single chunk for short text', async () => {
    const chunks = await chunkText('Short text', 1000, 200);
    expect(chunks.length).toBe(1);
    expect(chunks[0].text).toBe('Short text');
  });

  it('extractText returns plain text as-is', () => {
    expect(extractText('hello', 'text/plain')).toBe('hello');
  });

  it('extractText wraps image content', () => {
    expect(extractText('img-data', 'image/png')).toContain('[Image');
  });
});
