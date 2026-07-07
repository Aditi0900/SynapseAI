import { describe, it, expect, jest, beforeEach } from '@jest/globals';

describe('Ollama Engine', () => {
  let ollama;

  beforeEach(async () => {
    jest.resetModules();
    jest.mock('axios');
    ollama = await import('../../engine/ollama');
  });

  it('should export all functions', () => {
    expect(typeof ollama.checkOllamaHealth).toBe('function');
    expect(typeof ollama.listModels).toBe('function');
    expect(typeof ollama.pullModel).toBe('function');
    expect(typeof ollama.generateCompletion).toBe('function');
    expect(typeof ollama.generateChat).toBe('function');
    expect(typeof ollama.generateEmbedding).toBe('function');
    expect(typeof ollama.generateImageDescription).toBe('function');
    expect(typeof ollama.generateImageCaption).toBe('function');
    expect(typeof ollama.generateImageOcr).toBe('function');
    expect(typeof ollama.DEFAULT_MODELS).toBe('object');
  });

  it('should have correct default model mappings', () => {
    expect(ollama.DEFAULT_MODELS.researcher).toBe('phi3:mini');
    expect(ollama.DEFAULT_MODELS.critic).toBe('phi3:mini');
    expect(ollama.DEFAULT_MODELS.synthesizer).toBe('phi3:mini');
    expect(ollama.DEFAULT_MODELS.factChecker).toBe('phi3:mini');
    expect(ollama.DEFAULT_MODELS.domainExpert).toBe('phi3:mini');
    expect(ollama.DEFAULT_MODELS.custom).toBe('phi3:mini');
  });

  it('should call HTTP API for generateChat', async () => {
    const axios = require('axios');
    axios.post.mockResolvedValue({ data: { message: { content: 'HTTP response' } } });
    const result = await ollama.generateChat('phi3:mini', [
      { role: 'system', content: 'You are helpful' },
      { role: 'user', content: 'Hello' },
    ]);
    expect(result).toBe('HTTP response');
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('/api/chat'),
      expect.objectContaining({ model: 'phi3:mini' }),
      expect.any(Object)
    );
  });

  it('should handle checkOllamaHealth returning healthy state', async () => {
    const axios = require('axios');
    axios.get.mockResolvedValue({
      data: { models: [{ name: 'phi3:mini' }, { name: 'gemma2:9b' }] },
    });
    const result = await ollama.checkOllamaHealth();
    expect(result.healthy).toBe(true);
    expect(result.models).toHaveLength(2);
  });

  it('should handle checkOllamaHealth returning unhealthy state', async () => {
    const axios = require('axios');
    axios.get.mockRejectedValue(new Error('Connection refused'));
    const result = await ollama.checkOllamaHealth();
    expect(result.healthy).toBe(false);
  });

  it('should list models from Ollama', async () => {
    const axios = require('axios');
    axios.get.mockResolvedValue({
      data: { models: [{ name: 'phi3:mini', size: 2200000000, modified_at: '2024-06-01' }] },
    });
    const result = await ollama.listModels();
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('phi3:mini');
  });

  it('should generate embeddings', async () => {
    const axios = require('axios');
    axios.post.mockResolvedValue({ data: { embedding: [0.1, 0.2, 0.3] } });
    const result = await ollama.generateEmbedding('bge-small-en-v1.5', 'test text');
    expect(result).toEqual([0.1, 0.2, 0.3]);
  });

  it('should throw on embedding failure', async () => {
    const axios = require('axios');
    axios.post.mockRejectedValue(new Error('Model not found'));
    await expect(ollama.generateEmbedding('nonexistent-model', 'test')).rejects.toThrow('Ollama embedding failed');
  });

  it('should handle generateImageDescription with Florence-2 fallback', async () => {
    const axios = require('axios');
    axios.post.mockResolvedValue({ data: { response: 'LLaVA description' } });
    const result = await ollama.generateImageDescription(Buffer.from('img'), 'florence2');
    expect(result).toBe('LLaVA description');
  });

  it('should return default models for undefined role', () => {
    expect(ollama.DEFAULT_MODELS.undefined).toBeUndefined();
  });
});
