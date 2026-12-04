import { describe, expect, it } from 'vitest';
import { parseRgb, themeFromColor } from '../lib/wa/ui/theme';

describe('theme detection', () => {
  it('parses computed colours', () => {
    expect(parseRgb('rgb(17, 27, 33)')).toEqual([17, 27, 33, 1]);
    expect(parseRgb('rgba(0, 0, 0, 0)')).toEqual([0, 0, 0, 0]);
    expect(parseRgb('rgb(10 20 30 / 50%)')).toEqual([10, 20, 30, 0.5]);
    expect(parseRgb('transparent')).toBeNull();
  });

  it('maps backgrounds to WhatsApp light/dark', () => {
    expect(themeFromColor('rgb(22, 23, 23)')).toBe('dark');
    expect(themeFromColor('rgb(29, 31, 31)')).toBe('dark');
    expect(themeFromColor('rgb(239, 234, 226)')).toBe('light');
    expect(themeFromColor('rgb(255, 255, 255)')).toBe('light');
    expect(themeFromColor('rgba(0, 0, 0, 0)')).toBeNull();
  });
});
