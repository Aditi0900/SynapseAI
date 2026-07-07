import { chunkText, extractText } from '@/engine/rag/pipeline';

describe('RAG Pipeline', () => {
  describe('chunkText', () => {
    it('splits text into chunks of specified size', async () => {
      const text = 'A'.repeat(2500);
      const chunks = await chunkText(text, 1000, 200);
      expect(chunks.length).toBeGreaterThan(1);
      chunks.forEach(chunk => {
        expect(chunk.text.length).toBeLessThanOrEqual(1000);
      });
    });

    it('returns empty array for empty text', async () => {
      const result = await chunkText('');
      expect(result).toEqual([]);
    });

    it('returns single chunk for short text', async () => {
      const chunks = await chunkText('Hello world', 1000, 200);
      expect(chunks.length).toBe(1);
      expect(chunks[0].text).toBe('Hello world');
    });
  });

  describe('extractText', () => {
    it('returns plain text as-is', () => {
      expect(extractText('hello', 'text/plain')).toBe('hello');
    });

    it('wraps image content', () => {
      expect(extractText('img', 'image/png')).toContain('[Image');
    });
  });

  describe('retrieveContext', () => {
    it('is an async function', () => {
      const { retrieveContext } = require('@/engine/rag/pipeline');
      expect(retrieveContext).toBeInstanceOf(Function);
    });
  });
});
