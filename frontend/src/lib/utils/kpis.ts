import type { KpiResult } from '@/lib/types/api';

export interface DashboardPeriod {
  current: { from: string; to: string };
  previous: { from: string; to: string };
  currentLabel: string;
  previousLabel: string;
  days: number;
}

export interface KpiDelta {
  direction: 'increase' | 'decrease' | 'unchanged' | 'unavailable';
  unit: 'percent' | 'points';
  value: number | null;
}

function dateInput(value: string, endOfDay = false): Date {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (endOfDay) date.setHours(23, 59, 59, 999);
  else date.setHours(0, 0, 0, 0);
  return date;
}

function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function shiftDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function calendarDay(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
}

function rangeDate(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

function formatRange(from: Date, to: Date): string {
  const fromDay = rangeDate(from);
  const toDay = rangeDate(to);
  const sameMonth = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear();
  const sameYear = from.getFullYear() === to.getFullYear();
  const shortParts = (date: Date) => {
    const parts = new Intl.DateTimeFormat('es-CO', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
    return { day: part('day'), month: part('month').replace(/\./g, ''), year: part('year') };
  };
  const fromParts = shortParts(fromDay);
  const toParts = shortParts(toDay);

  if (calendarDay(from) === calendarDay(to)) {
    return `${fromParts.day} ${fromParts.month} ${fromParts.year}`;
  }

  if (sameMonth) {
    return `${fromParts.day}–${toParts.day} ${toParts.month} ${toParts.year}`;
  }

  if (sameYear) {
    return `${fromParts.day} ${fromParts.month}–${toParts.day} ${toParts.month} ${toParts.year}`;
  }

  return `${fromParts.day} ${fromParts.month} ${fromParts.year}–${toParts.day} ${toParts.month} ${toParts.year}`;
}

export function getDashboardPeriod(dateFrom = '', dateTo = '', now = new Date()): DashboardPeriod {
  const currentTo = dateTo ? dateInput(dateTo, true) : startOfDay(now);
  if (!dateTo) currentTo.setHours(23, 59, 59, 999);
  const currentFrom = dateFrom ? dateInput(dateFrom) : shiftDays(startOfDay(currentTo), -29);
  const days = calendarDay(currentTo) - calendarDay(currentFrom) + 1;
  const previousTo = new Date(currentFrom.getTime() - 1);
  const previousFrom = shiftDays(startOfDay(previousTo), -(days - 1));

  return {
    current: { from: currentFrom.toISOString(), to: currentTo.toISOString() },
    previous: { from: previousFrom.toISOString(), to: previousTo.toISOString() },
    currentLabel: formatRange(currentFrom, currentTo),
    previousLabel: formatRange(previousFrom, previousTo),
    days,
  };
}

export function calculateKpiDelta(
  current: KpiResult,
  previous: KpiResult | undefined,
  unit: KpiDelta['unit'] = 'percent',
): KpiDelta {
  if (
    current.sinDatos ||
    !previous ||
    previous.sinDatos ||
    !Number.isFinite(current.value) ||
    !Number.isFinite(previous.value) ||
    (unit === 'percent' && previous.value === 0)
  ) {
    return { direction: 'unavailable', unit, value: null };
  }

  const value = unit === 'points'
    ? current.value - previous.value
    : ((current.value - previous.value) / Math.abs(previous.value)) * 100;
  const rounded = Number(value.toFixed(2));

  return {
    direction: rounded > 0 ? 'increase' : rounded < 0 ? 'decrease' : 'unchanged',
    unit,
    value: rounded,
  };
}

export function formatKpiDelta(delta: KpiDelta): string {
  if (delta.direction === 'unavailable' || delta.value === null || !Number.isFinite(delta.value)) {
    return 'Sin periodo anterior';
  }

  const formatted = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(Math.abs(delta.value));
  const sign = delta.value > 0 ? '+' : delta.value < 0 ? '−' : '';
  return `${sign}${formatted} ${delta.unit === 'points' ? 'pp' : '%'}`;
}
