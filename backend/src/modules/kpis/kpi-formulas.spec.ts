import {
  grossMarginPercent,
  percent,
  safeDivide,
} from './kpi-formulas';

describe('KPI formulas', () => {
  it('returns 0 and sinDatos when dividing by zero', () => {
    expect(safeDivide(10, 0)).toEqual({ value: 0, sinDatos: true });
    expect(safeDivide(10, Number.NaN)).toEqual({ value: 0, sinDatos: true });
  });

  it('divides normally when denominator is not zero', () => {
    expect(safeDivide(300, 2)).toEqual({ value: 150, sinDatos: false });
  });

  it('handles ticket promedio edge case', () => {
    expect(safeDivide(100 + 300, 2).value).toBe(200);
  });

  it('handles gross margin with known cost and price', () => {
    const result = grossMarginPercent(1000, 600);
    expect(result.value).toBe(40);
    expect(result.sinDatos).toBe(false);
  });

  it('marks gross margin as sinDatos when sales are zero', () => {
    expect(grossMarginPercent(0, 100)).toEqual({ value: 0, sinDatos: true });
  });

  it('computes percentages and division by zero', () => {
    expect(percent(3, 120).value).toBe(2.5);
    expect(percent(3, 0)).toEqual({ value: 0, sinDatos: true });
  });

  it('computes KPI-6 style compliance', () => {
    expect(percent(3, 4).value).toBe(75);
  });
});
