import { describe, it, expect, jest, beforeEach } from '@jest/globals';

describe('Vision Module (Florence-2)', () => {
  let vision;

  beforeEach(async () => {
    jest.resetModules();
    // Mock @huggingface/transformers to avoid actual model loading
    jest.mock('@huggingface/transformers', () => ({
      pipeline: jest.fn().mockRejectedValue(new Error('Not available in test')),
    }));
    vision = await import('../../engine/vision');
  });

  it('should export all processing functions', () => {
    expect(typeof vision.describeImageFlorence2).toBe('function');
    expect(typeof vision.ocrImageFlorence2).toBe('function');
    expect(typeof vision.describeImageDetailFlorence2).toBe('function');
    expect(typeof vision.processImageWithFlorence2).toBe('function');
  });

  it('should gracefully handle Florence-2 unavailability', async () => {
    const result = await vision.describeImageFlorence2(Buffer.from('test'));
    expect(result).toBeNull();
  });

  it('should return usedFlorence2=false when Florence-2 fails', async () => {
    const result = await vision.processImageWithFlorence2(Buffer.from('test'));
    expect(result.usedFlorence2).toBe(false);
    expect(result.caption).toBe('');
    expect(result.ocr).toBe('');
    expect(result.text).toBe('');
  });

  it('should handle empty image buffer without crashing', async () => {
    const result = await vision.processImageWithFlorence2(Buffer.alloc(0));
    expect(result).toBeDefined();
    expect(result.usedFlorence2).toBe(false);
  });
});
