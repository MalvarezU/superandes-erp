export interface DivisionResult {
  value: number;
  sinDatos: boolean;
}

export function safeDivide(
  numerator: number,
  denominator: number,
): DivisionResult {
  if (!Number.isFinite(denominator) || denominator === 0) {
    return { value: 0, sinDatos: true };
  }
  const value = numerator / denominator;
  if (!Number.isFinite(value)) {
    return { value: 0, sinDatos: true };
  }
  return { value, sinDatos: false };
}

export function grossMarginPercent(
  sales: number,
  cost: number,
): DivisionResult {
  if (sales === 0) return { value: 0, sinDatos: true };
  return { value: ((sales - cost) / sales) * 100, sinDatos: false };
}

export function percent(numerator: number, denominator: number): DivisionResult {
  return safeDivide(numerator * 100, denominator);
}

export function round(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
