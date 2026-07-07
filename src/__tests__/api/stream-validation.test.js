/**
 * @jest-environment node
 *
 * Tests for inline model validation in the chat stream route.
 * Uses a shared mutable mock for model-cache to avoid jest.mock hoisting conflicts.
 */

const mockGetModelHealth = jest.fn();

jest.mock('@/lib/supabase-server', () => ({
  createClient: jest.fn(),
}));

jest.mock('@/engine/workflows/index', () => ({
  executeQuery: jest.fn(),
}));

jest.mock('@/engine/rag/pipeline', () => ({
  retrieveContext: jest.fn().mockResolvedValue([]),
}));

jest.mock('@/lib/sanitize', () => ({
  detectPromptInjection: jest.fn().mockReturnValue({ detected: false }),
  sanitizeUserInput: jest.fn(x => x),
}));

jest.mock('@/lib/rate-limit', () => ({
  rateLimit: jest.fn().mockReturnValue({ limited: false }),
}));

jest.mock('@/lib/model-cache', () => ({
  getModelHealth: () => mockGetModelHealth(),
}));

const { createClient } = require('@/lib/supabase-server');
const { executeQuery } = require('@/engine/workflows/index');

function buildSupabaseMock({ user = null, agents = null, team = null } = {}) {
  const queryBuilder = {
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data: team, error: null }),
    then: undefined,
  };
  queryBuilder.select.mockReturnValue({ ...queryBuilder, data: agents, error: null });

  return {
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user }, error: null }),
    },
    from: jest.fn().mockReturnValue(queryBuilder),
    _queryBuilder: queryBuilder,
  };
}

function parseStreamEvents(body) {
  return body
    .split('\n')
    .filter(l => l.trim())
    .map(l => JSON.parse(l));
}

describe('Stream route model validation', () => {
  afterEach(() => {
    jest.clearAllMocks();
    mockGetModelHealth.mockReset();
  });

  it('sends validation_error when agent models are missing from Ollama', async () => {
    mockGetModelHealth.mockResolvedValue({
      healthy: true,
      models: [{ name: 'phi3:mini' }, { name: 'llama3.1:8b' }],
    });

    const fakeUser = { id: 'user-1', email: 'test@example.com' };
    const fakeAgents = [
      { id: 'a1', name: 'Researcher A', role: 'Researcher', assigned_model: 'phi3:mini' },
      { id: 'a2', name: 'Critic B', role: 'Critic', assigned_model: 'gemma2:9b' },
    ];
    const fakeTeam = { collaboration_type: 'SEQUENTIAL' };

    const mock = buildSupabaseMock({ user: fakeUser, agents: fakeAgents, team: fakeTeam });
    createClient.mockResolvedValue(mock);

    const { POST } = await import('@/app/api/chat/stream/route');
    const request = new Request('http://localhost:3000/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', message: 'test', teamId: 't1' }),
    });
    const response = await POST(request);
    const body = await response.text();
    const events = parseStreamEvents(body);

    const validationEvent = events.find(e => e.type === 'error');
    expect(validationEvent).toBeDefined();
    expect(validationEvent.message).toContain('Missing Ollama models');
    expect(validationEvent.message).toContain('gemma2:9b');
    expect(validationEvent.message).not.toContain('phi3:mini');

    expect(executeQuery).not.toHaveBeenCalled();
  });

  it('sends ollama_unreachable when Ollama is down', async () => {
    mockGetModelHealth.mockResolvedValue({
      healthy: false,
      models: [],
    });

    const fakeUser = { id: 'user-1', email: 'test@example.com' };
    const fakeAgents = [
      { id: 'a1', name: 'Researcher A', role: 'Researcher', assigned_model: 'phi3:mini' },
    ];

    const mock = buildSupabaseMock({ user: fakeUser, agents: fakeAgents });
    createClient.mockResolvedValue(mock);

    const { POST } = await import('@/app/api/chat/stream/route');
    const request = new Request('http://localhost:3000/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', message: 'test', teamId: 't1' }),
    });
    const response = await POST(request);
    const body = await response.text();
    const events = parseStreamEvents(body);

    const unreachableEvent = events.find(e => e.type === 'error');
    expect(unreachableEvent).toBeDefined();
    expect(unreachableEvent.message).toContain('Cannot connect to Ollama');

    expect(executeQuery).not.toHaveBeenCalled();
  });

  it('proceeds to executeQuery when all models are installed', async () => {
    mockGetModelHealth.mockResolvedValue({
      healthy: true,
      models: [{ name: 'phi3:mini' }, { name: 'gemma2:9b' }],
    });

    executeQuery.mockResolvedValue({
      answer: 'Test answer',
      citations: [],
      trace: [],
      scorecard: null,
    });

    const fakeUser = { id: 'user-1', email: 'test@example.com' };
    const fakeAgents = [
      { id: 'a1', name: 'Researcher A', role: 'Researcher', assigned_model: 'phi3:mini' },
    ];

    const mock = buildSupabaseMock({ user: fakeUser, agents: fakeAgents, team: { collaboration_type: 'SEQUENTIAL' } });
    createClient.mockResolvedValue(mock);

    const { POST } = await import('@/app/api/chat/stream/route');
    const request = new Request('http://localhost:3000/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', message: 'test', teamId: 't1' }),
    });
    const response = await POST(request);
    const body = await response.text();
    const events = parseStreamEvents(body);

    const resultEvent = events.find(e => e.type === 'result');
    expect(resultEvent).toBeDefined();
    expect(resultEvent.answer).toBe('Test answer');

    const validationError = events.find(e => e.type === 'validation_error');
    expect(validationError).toBeUndefined();

    expect(executeQuery).toHaveBeenCalled();
  });
});
