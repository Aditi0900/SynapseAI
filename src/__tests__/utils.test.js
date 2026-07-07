import { cn, formatDate, formatBytes, truncate } from '@/lib/utils';

describe('Utils', () => {
  describe('cn', () => {
    it('merges class names', () => {
      expect(cn('foo', 'bar')).toBe('foo bar');
    });

    it('handles conditional classes', () => {
      expect(cn('base', false && 'hidden', 'visible')).toBe('base visible'); // eslint-disable-line no-constant-binary-expression
    });

    it('resolves tailwind conflicts', () => {
      expect(cn('px-4', 'px-2')).toBe('px-2');
    });
  });

  describe('formatBytes', () => {
    it('formats bytes correctly', () => {
      expect(formatBytes(0)).toBe('0 Bytes');
      expect(formatBytes(1024)).toBe('1 KB');
      expect(formatBytes(1048576)).toBe('1 MB');
    });
  });

  describe('truncate', () => {
    it('truncates long strings', () => {
      const long = 'a'.repeat(200);
      expect(truncate(long, 100).length).toBe(103);
      expect(truncate(long, 100)).toMatch(/\.\.\.$/);
    });

    it('returns short strings unchanged', () => {
      expect(truncate('hello')).toBe('hello');
    });
  });
});
