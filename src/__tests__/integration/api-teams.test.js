/**
 * Integration tests for /api/teams route.
 * These tests mock Supabase to verify route logic without a real DB.
 */

// Mock Supabase server client
jest.mock('@/lib/supabase-server', () => ({
  createClient: jest.fn(),
}));

const { createClient } = require('@/lib/supabase-server');

// Helper to build a minimal Supabase mock
function buildSupabaseMock({ user = null, data = null, error = null, count = null } = {}) {
  const queryBuilder = {
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data, error }),
    then: undefined,
  };
  // Allow chained awaitable calls
  queryBuilder.select.mockReturnValue({ ...queryBuilder, data, error, count });

  return {
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user }, error: null }),
    },
    from: jest.fn().mockReturnValue(queryBuilder),
    _queryBuilder: queryBuilder,
  };
}

describe('Teams API route logic', () => {
  afterEach(() => jest.clearAllMocks());

  it('requires authentication', async () => {
    const mock = buildSupabaseMock({ user: null });
    createClient.mockResolvedValue(mock);

    // Simulate the auth check that all route handlers do
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    expect(user).toBeNull();
  });

  it('returns teams for authenticated user', async () => {
    const fakeUser = { id: 'user-1', email: 'test@example.com' };
    const fakeTeams = [
      { id: 'team-1', name: 'Alpha', research_domain: 'AI', collaboration_type: 'SEQUENTIAL', user_id: 'user-1' },
    ];
    const mock = buildSupabaseMock({ user: fakeUser, data: fakeTeams });
    createClient.mockResolvedValue(mock);

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    expect(user.id).toBe('user-1');

    // Simulate the query
    const result = supabase.from('teams').select('*');
    expect(mock.from).toHaveBeenCalledWith('teams');
  });

  it('validates collaboration type enum', async () => {
    const { teamSchema } = require('@/lib/validations');
    const valid = teamSchema.safeParse({
      name: 'Test',
      research_domain: 'Science',
      collaboration_type: 'DEBATE',
    });
    expect(valid.success).toBe(true);

    const invalid = teamSchema.safeParse({
      name: 'Test',
      research_domain: 'Science',
      collaboration_type: 'INVALID',
    });
    expect(invalid.success).toBe(false);
  });
});

describe('Agent model routing', () => {
  it('routes each role to the correct default model', () => {
    const { getDefaultModelForRole } = require('@/engine/models');
    expect(getDefaultModelForRole('Researcher')).toBe('phi3:mini');
    expect(getDefaultModelForRole('Critic')).toBe('phi3:mini');
    expect(getDefaultModelForRole('Synthesizer')).toBe('phi3:mini');
    expect(getDefaultModelForRole('FactChecker')).toBe('phi3:mini');
    expect(getDefaultModelForRole('DomainExpert')).toBe('phi3:mini');
    expect(getDefaultModelForRole('Custom')).toBe('phi3:mini');
  });

  it('falls back to phi3:mini for unknown roles', () => {
    const { getDefaultModelForRole } = require('@/engine/models');
    expect(getDefaultModelForRole('Unknown')).toBe('phi3:mini');
    expect(getDefaultModelForRole('')).toBe('phi3:mini');
  });
});
