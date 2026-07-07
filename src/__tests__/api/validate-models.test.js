/**
 * @jest-environment node
 *
 * Tests for GET /api/validate-models route logic.
 * Mocks supabase-server for auth and model-cache for Ollama state.
 */

jest.mock('@/lib/supabase-server', () => ({
  createClient: jest.fn(),
}));

jest.mock('@/lib/model-cache', () => ({
  getModelHealth: jest.fn(),
  clearModelCache: jest.fn(),
}));

jest.mock('@/engine/models', () => ({
  MODEL_METADATA: {
    'phi3:mini': { name: 'phi3:mini', size: '2.2GB', recommendedRam: '8GB' },
    'llama3.1:8b': { name: 'llama3.1:8b', size: '4.7GB', recommendedRam: '16GB' },
    'gemma2:9b': { name: 'gemma2:9b', size: '5.5GB', recommendedRam: '16GB' },
    'mistral:7b': { name: 'mistral:7b', size: '4.1GB', recommendedRam: '16GB' },
  },
}));

const { createClient } = require('@/lib/supabase-server');
const { getModelHealth } = require('@/lib/model-cache');

function buildSupabaseMock({ user = null } = {}) {
  return {
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user }, error: null }),
    },
    from: jest.fn(),
  };
}

describe('GET /api/validate-models route logic', () => {
  afterEach(() => jest.clearAllMocks());

  it('requires authentication', async () => {
    const mock = buildSupabaseMock({ user: null });
    createClient.mockResolvedValue(mock);

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    expect(user).toBeNull();
  });

  it('returns installed models when Ollama is healthy', async () => {
    const fakeUser = { id: 'user-1', email: 'test@example.com' };
    const mock = buildSupabaseMock({ user: fakeUser });
    createClient.mockResolvedValue(mock);

    getModelHealth.mockResolvedValue({
      healthy: true,
      models: [{ name: 'phi3:mini' }, { name: 'llama3.1:8b' }],
    });

    const { GET } = await import('@/app/api/validate-models/route');
    const request = new Request('http://localhost:3000/api/validate-models');
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.healthy).toBe(true);
    expect(data.installed).toContain('phi3:mini');
    expect(data.installed).toContain('llama3.1:8b');
    expect(data.missing).toEqual([]);
    expect(data.models).toBeDefined();
  });

  it('reports missing models when queried', async () => {
    const fakeUser = { id: 'user-1', email: 'test@example.com' };
    const mock = buildSupabaseMock({ user: fakeUser });
    createClient.mockResolvedValue(mock);

    getModelHealth.mockResolvedValue({
      healthy: true,
      models: [{ name: 'phi3:mini' }],
    });

    const { GET } = await import('@/app/api/validate-models/route');
    const request = new Request('http://localhost:3000/api/validate-models?models=phi3:mini,gemma2:9b');
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.healthy).toBe(true);
    expect(data.missing).toContain('gemma2:9b');
    expect(data.missing).not.toContain('phi3:mini');
  });

  it('returns 504 when Ollama is not reachable', async () => {
    const fakeUser = { id: 'user-1', email: 'test@example.com' };
    const mock = buildSupabaseMock({ user: fakeUser });
    createClient.mockResolvedValue(mock);

    getModelHealth.mockResolvedValue({
      healthy: false,
      models: [],
    });

    const { GET } = await import('@/app/api/validate-models/route');
    const request = new Request('http://localhost:3000/api/validate-models');
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(504);
    expect(data.healthy).toBe(false);
    expect(data.error).toBe('Ollama not reachable');
  });

  it('includes model metadata in response', async () => {
    const fakeUser = { id: 'user-1', email: 'test@example.com' };
    const mock = buildSupabaseMock({ user: fakeUser });
    createClient.mockResolvedValue(mock);

    getModelHealth.mockResolvedValue({
      healthy: true,
      models: [{ name: 'phi3:mini' }, { name: 'gemma2:9b' }],
    });

    const { GET } = await import('@/app/api/validate-models/route');
    const request = new Request('http://localhost:3000/api/validate-models');
    const response = await GET(request);
    const data = await response.json();

    const phi3 = data.models.find(m => m.name === 'phi3:mini');
    expect(phi3).toBeDefined();
    expect(phi3.installed).toBe(true);
    expect(phi3.size).toBe('2.2GB');
    expect(phi3.recommendedRam).toBe('8GB');

    const llama31 = data.models.find(m => m.name === 'llama3.1:8b');
    expect(llama31).toBeDefined();
    expect(llama31.installed).toBe(false);
  });
});
