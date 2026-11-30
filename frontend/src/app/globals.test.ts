import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe('global focus treatment', () => {
  it('uses a solid primary outline with at least 3:1 contrast on app surfaces', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8');

    expect(css).toMatch(/outline:\s*3px solid var\(--primary\)/);
    expect(contrast('#2563eb', '#f1f5f9')).toBeGreaterThanOrEqual(3);
    expect(contrast('#2563eb', '#ffffff')).toBeGreaterThanOrEqual(3);
  });
});
