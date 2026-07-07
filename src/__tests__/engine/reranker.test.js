import { describe, it, expect, jest, beforeEach } from '@jest/globals';

const mockGenerateEmbedding = jest.fn();

jest.mock('../../engine/ollama', () => ({
  generateEmbedding: mockGenerateEmbedding,
}));

describe('Ollama Reranker', () => {
  let reranker;

  beforeEach(async () => {
    jest.resetModules();
    mockGenerateEmbedding.mockReset();
    reranker = await import('../../engine/reranker');
  });

  const sampleResults = [
    { id: '1', chunk_text: 'First chunk about AI', rrf_score: 0.5 },
    { id: '2', chunk_text: 'Second chunk about ML', rrf_score: 0.3 },
    { id: '3', chunk_text: 'Third chunk about NLP', rrf_score: 0.2 },
    { id: '4', chunk_text: 'Fourth chunk about RAG', rrf_score: 0.1 },
    { id: '5', chunk_text: 'Fifth chunk about agents', rrf_score: 0.05 },
  ];

  it('should export rerankWithBge function', () => {
    expect(typeof reranker.rerankWithBge).toBe('function');
  });

  it('should rank results by cosine similarity', async () => {
    mockGenerateEmbedding
      .mockResolvedValueOnce([1, 0, 0])
      .mockResolvedValueOnce([0.9, 0.1, 0])
      .mockResolvedValueOnce([0.1, 0.9, 0])
      .mockResolvedValueOnce([0.1, 0, 0.9])
      .mockResolvedValueOnce([0.8, 0.2, 0])
      .mockResolvedValueOnce([0.7, 0.3, 0]);

    const result = await reranker.rerankWithBge('test query', sampleResults, 5);
    expect(result).toHaveLength(5);
    expect(result[0].id).toBe('1');
    expect(result[3].id).toBe('2');
    expect(result[4].id).toBe('3');
    expect(result.every(r => typeof r.rerank_score === 'number')).toBe(true);
  });

  it('should fall back to RRF scores when Ollama fails', async () => {
    mockGenerateEmbedding.mockRejectedValue(new Error('Ollama unavailable'));

    const result = await reranker.rerankWithBge('test query', sampleResults, 3);
    expect(result).toHaveLength(3);
    expect(result[0].rrf_score).toBeDefined();
    expect(result[0].rerank_score).toBe(result[0].rrf_score);
  });

  it('should return empty array for empty results', async () => {
    const result = await reranker.rerankWithBge('test query', [], 5);
    expect(result).toEqual([]);
  });

  it('should handle null or undefined results', async () => {
    const result = await reranker.rerankWithBge('test query', null, 5);
    expect(result).toEqual([]);
  });

  it('should return topK results', async () => {
    mockGenerateEmbedding
      .mockResolvedValueOnce([1, 0])
      .mockResolvedValueOnce([0.9, 0.1])
      .mockResolvedValueOnce([0.1, 0.9]);

    const result = await reranker.rerankWithBge('test', sampleResults.slice(0, 2), 1);
    expect(result.length).toBeLessThanOrEqual(1);
  });

  it('should preserve original result properties', async () => {
    mockGenerateEmbedding
      .mockResolvedValueOnce([1, 0, 0])
      .mockResolvedValueOnce([0.9, 0.1, 0])
      .mockResolvedValueOnce([0.1, 0.9, 0])
      .mockResolvedValueOnce([0.1, 0, 0.9])
      .mockResolvedValueOnce([0.8, 0.2, 0])
      .mockResolvedValueOnce([0.7, 0.3, 0]);

    const result = await reranker.rerankWithBge('query', sampleResults, 5);
    expect(result[0].id).toBeDefined();
    expect(result[0].chunk_text).toBeDefined();
    expect(result[0].rerank_score).toBeDefined();
  });

  it('should handle results with text field instead of chunk_text', async () => {
    mockGenerateEmbedding
      .mockResolvedValueOnce([1, 0])
      .mockResolvedValueOnce([0.9, 0.1]);

    const textResults = [
      { id: '1', text: 'Some text content', rrf_score: 0.8 },
    ];
    const result = await reranker.rerankWithBge('query', textResults, 1);
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe('Some text content');
  });
});
