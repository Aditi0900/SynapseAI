import { describe, it, expect, jest, beforeEach } from '@jest/globals';

// Mock NextRequest at module level
const mockNextResponseJson = jest.fn();
jest.mock('next/server', () => ({
  NextResponse: {
    json: (...args) => {
      mockNextResponseJson(...args);
      const body = args[0];
      const init = args[1] || {};
      return {
        status: init.status || 200,
        json: () => Promise.resolve(body),
      };
    },
  },
}));

// Mock Next.js web APIs
global.Request = class MockRequest {
  constructor(input, init) {
    this.url = input;
    this.method = init?.method || 'GET';
  }
};

describe('Admin API', () => {
  let route;

  beforeEach(async () => {
    jest.resetModules();
    mockNextResponseJson.mockClear();
    jest.mock('@/lib/supabase-server', () => ({
      createClient: jest.fn(),
    }));
    jest.mock('../../engine/ollama', () => ({
      checkOllamaHealth: jest.fn(),
    }));
    jest.mock('../../engine/models', () => ({
      verifyModels: jest.fn(),
    }));
    route = await import('../../app/api/admin/route');
  });

  it('should export GET handler', () => {
    expect(typeof route.GET).toBe('function');
  });

  it('should return 401 for unauthenticated requests', async () => {
    const { createClient } = require('@/lib/supabase-server');
    createClient.mockResolvedValue({
      auth: {
        getUser: () => Promise.resolve({ data: { user: null } }),
      },
    });
    const response = await route.GET();
    expect(response.status).toBe(401);
    const data = await response.json();
    expect(data.error).toBe('Unauthorized');
  });

  it('should return admin stats for authenticated users', async () => {
    const { createClient } = require('@/lib/supabase-server');
    createClient.mockResolvedValue({
      auth: {
        getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }),
      },
      from: () => ({
        select: () => ({
          maybeSingle: () => Promise.resolve({ data: null }),
          single: () => Promise.resolve({ data: null }),
        }),
        rpc: () => ({ maybeSingle: () => Promise.resolve({ data: null }) }),
      }),
    });
    const ollama = require('../../engine/ollama');
    ollama.checkOllamaHealth.mockResolvedValue({
      healthy: true,
      models: [{ name: 'llama3.1:8b' }, { name: 'gemma2:9b' }],
    });
    const models = require('../../engine/models');
    models.verifyModels.mockResolvedValue({
      installed: ['llama3.1:8b'],
      missing: ['gemma2:9b', 'phi3:mini', 'mistral:7b'],
    });
    const response = await route.GET();
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.ollama).toBeDefined();
    expect(data.ollama.healthy).toBe(true);
  });
});
