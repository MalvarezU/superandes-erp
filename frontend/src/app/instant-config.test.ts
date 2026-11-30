import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import nextConfig from '../../next.config';

describe('Instant Navigation validation policy', () => {
  it('only validates segments that explicitly opt in', () => {
    expect(nextConfig.experimental?.instantInsights?.validationLevel).toBe('manual-warning');
  });

  it('keeps the explicit home-page opt-out on the server page', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/app/(app)/page.tsx'), 'utf8');

    expect(source).toMatch(/export const instant = false/);
    expect(source).not.toMatch(/['"]use client['"]/);
  });
});
