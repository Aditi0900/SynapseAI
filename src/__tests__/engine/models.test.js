import { describe, it, expect, jest, beforeEach } from '@jest/globals';

describe('Model Configuration', () => {
  let models;

  beforeEach(async () => {
    jest.resetModules();
    jest.mock('../../engine/ollama', () => ({
      checkOllamaHealth: jest.fn(),
      listModels: jest.fn(),
      pullModel: jest.fn(),
      DEFAULT_MODELS: {
        researcher: 'phi3:mini',
        critic: 'phi3:mini',
        synthesizer: 'phi3:mini',
        factChecker: 'phi3:mini',
        domainExpert: 'phi3:mini',
        custom: 'phi3:mini',
      },
    }));
    models = await import('../../engine/models');
  });

  it('should export REQUIRED_MODELS', () => {
    expect(models.REQUIRED_MODELS).toBeDefined();
    expect(models.REQUIRED_MODELS).toContain('llama3.1:8b');
    expect(models.REQUIRED_MODELS).toContain('gemma2:9b');
    expect(models.REQUIRED_MODELS).toContain('phi3:mini');
    expect(models.REQUIRED_MODELS).toContain('mistral:7b');
  });

  it('should export verifyModels function', () => {
    expect(typeof models.verifyModels).toBe('function');
  });

  it('should detect missing models', async () => {
    const ollama = require('../../engine/ollama');
    ollama.checkOllamaHealth.mockResolvedValue({
      healthy: true,
      models: [{ name: 'phi3:mini' }],
    });
    const result = await models.verifyModels();
    expect(result.healthy).toBe(true);
    expect(result.missing).toContain('llama3.1:8b');
    expect(result.missing).toContain('gemma2:9b');
    expect(result.missing).toContain('mistral:7b');
    expect(result.installed).toContain('phi3:mini');
  });

  it('should return all required as missing when Ollama is down', async () => {
    const ollama = require('../../engine/ollama');
    ollama.checkOllamaHealth.mockResolvedValue({ healthy: false, models: [] });
    const result = await models.verifyModels();
    expect(result.healthy).toBe(false);
    expect(result.error).toBe('Ollama not running');
  });

  it('should get default model for role', () => {
    expect(models.getDefaultModelForRole('Researcher')).toBe('phi3:mini');
    expect(models.getDefaultModelForRole('Critic')).toBe('phi3:mini');
    expect(models.getDefaultModelForRole('FactChecker')).toBe('phi3:mini');
  });

  it('should return default for unknown role', () => {
    expect(models.getDefaultModelForRole('UnknownRole')).toBe('phi3:mini');
  });

  it('should export MODEL_METADATA with correct entries', () => {
    expect(models.MODEL_METADATA).toBeDefined();
    expect(models.MODEL_METADATA['phi3:mini']).toBeDefined();
    expect(models.MODEL_METADATA['phi3:mini'].size).toBe('2.2GB');
    expect(models.MODEL_METADATA['phi3:mini'].recommendedRam).toBe('8GB');
    expect(models.MODEL_METADATA['llama3.1:8b'].recommendedRam).toBe('16GB');
    expect(models.MODEL_METADATA['gemma2:9b'].recommendedRam).toBe('16GB');
    expect(models.MODEL_METADATA['mistral:7b'].recommendedRam).toBe('16GB');
  });

  it('should install missing models', async () => {
    const ollama = require('../../engine/ollama');
    ollama.checkOllamaHealth.mockResolvedValue({
      healthy: true,
      models: [{ name: 'phi3:mini' }],
    });
    ollama.pullModel.mockResolvedValue({ status: 'success' });
    const result = await models.installRequiredModels();
    expect(result.length).toBe(5);
    expect(result.every(r => r.success)).toBe(true);
  });
});
