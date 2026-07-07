import { verifyModels, getDefaultModelForRole } from '@/engine/models';

describe('Models', () => {
  describe('getDefaultModelForRole', () => {
    it('returns correct model for each role', () => {
      expect(getDefaultModelForRole('Researcher')).toBe('phi3:mini');
      expect(getDefaultModelForRole('Critic')).toBe('phi3:mini');
      expect(getDefaultModelForRole('Synthesizer')).toBe('phi3:mini');
      expect(getDefaultModelForRole('FactChecker')).toBe('phi3:mini');
    });

    it('returns default for unknown role', () => {
      expect(getDefaultModelForRole('Unknown')).toBe('phi3:mini');
    });
  });
});
