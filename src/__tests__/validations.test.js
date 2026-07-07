import { teamSchema, agentSchema, validateFile } from '@/lib/validations';

describe('Validations', () => {
  describe('teamSchema', () => {
    it('validates correct team data', () => {
      const result = teamSchema.safeParse({
        name: 'Test Team',
        research_domain: 'Science',
        collaboration_type: 'SEQUENTIAL',
      });
      expect(result.success).toBe(true);
    });

    it('rejects empty name', () => {
      const result = teamSchema.safeParse({
        name: '',
        research_domain: 'Science',
        collaboration_type: 'SEQUENTIAL',
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid collaboration type', () => {
      const result = teamSchema.safeParse({
        name: 'Test',
        research_domain: 'Science',
        collaboration_type: 'INVALID',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('agentSchema', () => {
    it('validates correct agent data', () => {
      const result = agentSchema.safeParse({
        team_id: '00000000-0000-4000-a000-000000000001',
        name: 'Test Agent',
        role: 'Researcher',
        system_prompt: 'You are a helpful assistant.',
        assigned_model: 'llama3.1:8b',
        response_style: 'detailed',
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid role', () => {
      const result = agentSchema.safeParse({
        team_id: '00000000-0000-4000-a000-000000000001',
        name: 'Test',
        role: 'InvalidRole',
        system_prompt: 'You are helpful.',
        assigned_model: 'llama3.1:8b',
        response_style: 'detailed',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('validateFile', () => {
    it('accepts valid file types', () => {
      expect(validateFile({ type: 'application/pdf', size: 1000 }).valid).toBe(true);
      expect(validateFile({ type: 'text/plain', size: 1000 }).valid).toBe(true);
      expect(validateFile({ type: 'image/png', size: 1000 }).valid).toBe(true);
    });

    it('rejects invalid file types', () => {
      const result = validateFile({ type: 'application/zip', size: 1000 });
      expect(result.valid).toBe(false);
      expect(result.error).toContain('not supported');
    });

    it('rejects files over 25MB', () => {
      const result = validateFile({ type: 'application/pdf', size: 26 * 1024 * 1024 });
      expect(result.valid).toBe(false);
      expect(result.error).toContain('25MB');
    });
  });
});
