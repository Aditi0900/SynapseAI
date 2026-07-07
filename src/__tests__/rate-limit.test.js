import { rateLimit } from '@/lib/rate-limit';

describe('rate-limit', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('allows first request', () => {
    const result = rateLimit('127.0.0.1');
    expect(result.limited).toBe(false);
  });

  it('allows requests under the limit', () => {
    for (let i = 0; i < 59; i++) {
      expect(rateLimit('test-user').limited).toBe(false);
    }
    const result = rateLimit('test-user');
    expect(result.limited).toBe(false);
  });
});
