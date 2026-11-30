import { describe, expect, it } from 'vitest';
import { formatDate } from './format';

describe('formatDate', () => {
  it('returns a dash for null and undefined values', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
  });

  it('preserves an invalid date string', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date');
  });

  it('formats a valid date using the Colombian locale', () => {
    const localDate = new Date(2026, 10, 29, 12, 0).toISOString();

    expect(formatDate(localDate)).toMatch(/29\/11\/2026/);
    expect(formatDate(localDate)).toMatch(/12:00/);
  });
});
