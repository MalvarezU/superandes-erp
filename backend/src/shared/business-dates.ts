export const SALES_HISTORY_START = new Date('2026-01-01T00:00:00.000Z');
export const SALES_HISTORY_END = new Date('2026-03-31T23:59:59.999Z');

export function isWithinSalesHistory(date: Date): boolean {
  const timestamp = date.getTime();
  return (
    timestamp >= SALES_HISTORY_START.getTime() &&
    timestamp <= SALES_HISTORY_END.getTime()
  );
}
