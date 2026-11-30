import { describe, expect, it } from 'vitest';
import type { KpiResult } from '@/lib/types/api';
import {
  calculateKpiDelta,
  formatKpiDelta,
  getDashboardPeriod,
} from './kpis';

function kpi(value: number, overrides: Partial<KpiResult> = {}): KpiResult {
  return {
    name: 'Ventas totales',
    code: 'KPI-1',
    id: 'KPI-1',
    key: 'totalSales',
    label: 'Ventas totales',
    title: 'Ventas totales',
    value,
    formula: 'SUM(total)',
    period: { from: null, to: null },
    filters: {},
    generatedAt: '2026-11-30T12:00:00Z',
    sinDatos: false,
    ...overrides,
  };
}

describe('getDashboardPeriod', () => {
  it('defaults to thirty inclusive days and computes the immediately preceding period', () => {
    const period = getDashboardPeriod('', '', new Date(2026, 10, 30, 12));

    expect(period.days).toBe(30);
    expect(period.current.from).toBe(new Date(2026, 10, 1).toISOString());
    expect(period.current.to).toBe(new Date(2026, 10, 30, 23, 59, 59, 999).toISOString());
    expect(period.previous.from).toBe(new Date(2026, 9, 2).toISOString());
    expect(period.previous.to).toBe(new Date(2026, 10, 0, 23, 59, 59, 999).toISOString());
    expect(period.currentLabel).toBe('1–30 nov 2026');
    expect(period.previousLabel).toBe('2–31 oct 2026');
  });

  it('formats ranges that cross months and years', () => {
    expect(getDashboardPeriod('2026-10-30', '2026-11-02').currentLabel).toBe('30 oct–2 nov 2026');
    expect(getDashboardPeriod('2025-12-31', '2026-01-02').currentLabel).toBe('31 dic 2025–2 ene 2026');
  });

  it('keeps a custom same-day range to one day in both periods', () => {
    const period = getDashboardPeriod('2026-11-29', '2026-11-29');

    expect(period.days).toBe(1);
    expect(period.previous.from).toBe(new Date(2026, 10, 28).toISOString());
    expect(period.previous.to).toBe(new Date(2026, 10, 28, 23, 59, 59, 999).toISOString());
    expect(period.currentLabel).toBe('29 nov 2026');
  });
});

describe('calculateKpiDelta', () => {
  it('calculates relative change for count and currency KPIs', () => {
    expect(calculateKpiDelta(kpi(620), kpi(500))).toEqual({
      direction: 'increase',
      unit: 'percent',
      value: 24,
    });
  });

  it('calculates percentage-point change for percentage KPIs', () => {
    expect(calculateKpiDelta(kpi(28, { code: 'KPI-3' }), kpi(20, { code: 'KPI-3' }), 'points')).toEqual({
      direction: 'increase',
      unit: 'points',
      value: 8,
    });
  });

  it('returns a neutral state when the previous period has no data', () => {
    expect(calculateKpiDelta(kpi(620), undefined)).toEqual({
      direction: 'unavailable',
      unit: 'percent',
      value: null,
    });
    expect(calculateKpiDelta(kpi(620), kpi(0, { sinDatos: true }))).toEqual({
      direction: 'unavailable',
      unit: 'percent',
      value: null,
    });
  });

  it('does not invent a relative percentage when the previous value is zero', () => {
    expect(calculateKpiDelta(kpi(620), kpi(0))).toEqual({
      direction: 'unavailable',
      unit: 'percent',
      value: null,
    });
  });

  it('marks unchanged and decreasing values without losing the sign', () => {
    expect(calculateKpiDelta(kpi(50), kpi(50)).direction).toBe('unchanged');
    expect(calculateKpiDelta(kpi(25), kpi(50))).toEqual({
      direction: 'decrease',
      unit: 'percent',
      value: -50,
    });
  });
});

describe('formatKpiDelta', () => {
  it('formats percentage changes with an explicit sign', () => {
    expect(formatKpiDelta({ direction: 'increase', unit: 'percent', value: 24 })).toBe('+24 %');
  });

  it('formats percentage-point changes and neutral unavailable states', () => {
    expect(formatKpiDelta({ direction: 'decrease', unit: 'points', value: -8 })).toBe('−8 pp');
    expect(formatKpiDelta({ direction: 'unavailable', unit: 'percent', value: null })).toBe('Sin periodo anterior');
  });
});
