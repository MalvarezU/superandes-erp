import { describe, expect, it } from 'vitest';
import {
  classifyCategoryQuadrant,
  formatChartLabel,
  formatChartPeriod,
  formatDaysOfCover,
  formatHourLabel,
  formatPercent,
  formatTrendValue,
  getCategoryPerformanceThresholds,
  getSalesHeatLevel,
  toBranchChartData,
  toBranchPerformanceChartData,
  toCategoryChartData,
  toCategoryPerformanceChartData,
  toCategoryTurnoverChartData,
  toInventoryHealthData,
  toLowRotationChartData,
  toOrdersStatusChartData,
  toSalesByHourHeatmapData,
  toStockCoverageChartData,
  toTopProductsChartData,
} from './charts';

describe('chart data helpers', () => {
  it('maps branch sales in descending order without mutating the source', () => {
    const items = [
      { branchName: 'Norte', total: 100 },
      { branchName: 'Centro', total: 900 },
    ];

    expect(toBranchChartData(items)).toEqual([
      { label: 'Centro', value: 900 },
      { label: 'Norte', value: 100 },
    ]);
    expect(items[0].branchName).toBe('Norte');
  });

  it('maps category sales in descending order', () => {
    expect(toCategoryChartData([
      { categoryName: 'Lácteos', total: 50 },
      { categoryName: 'Abarrotes', total: 500 },
    ])).toEqual([
      { label: 'Abarrotes', value: 500 },
      { label: 'Lácteos', value: 50 },
    ]);
  });

  it('maps top products in descending revenue order', () => {
    expect(toTopProductsChartData([
      { name: 'Arroz', revenue: 200 },
      { name: 'Leche', revenue: 2000 },
    ])).toEqual([
      { label: 'Leche', value: 2000 },
      { label: 'Arroz', value: 200 },
    ]);
  });

  it('maps order statuses to Spanish labels and semantic colors', () => {
    expect(toOrdersStatusChartData([
      { status: 'PENDING', count: 3 },
      { status: 'RECEIVED', count: 1 },
      { status: 'CANCELLED', count: 2 },
    ])).toEqual([
      { label: 'Pendiente', value: 3, color: '#D97706' },
      { label: 'Cancelado', value: 2, color: '#DC2626' },
      { label: 'Recibido', value: 1, color: '#059669' },
    ]);
  });

  it('aggregates inventory health', () => {
    expect(
      toInventoryHealthData([
        { status: 'normal', count: 10 },
        { status: 'bajo', count: 2 },
        { status: 'agotado', count: 1 },
      ]),
    ).toEqual({ normal: 10, bajo: 2, agotado: 1 });
  });
});

describe('formatTrendValue', () => {
  it('formats currency metrics as Colombian pesos without inventing decimals', () => {
    expect(formatTrendValue('totalSales', 1234.5)).toBe('$1.234,5');
    expect(formatTrendValue('averageTicket', 25000)).toBe('$25.000');
  });

  it('formats gross margin as a percentage', () => {
    expect(formatTrendValue('grossMarginPercent', 12.5)).toBe('12,5%');
  });

  it('formats inventory turnover with two decimals and an x suffix', () => {
    expect(formatTrendValue('inventoryTurnover', 2.5)).toBe('2,50x');
    expect(formatTrendValue('inventoryTurnover', 0)).toBe('0,00x');
  });

  it('formats recurrent customers as an integer count', () => {
    expect(formatTrendValue('recurrentCustomers', 12)).toBe('12');
    expect(formatTrendValue('recurrentCustomers', 12.6)).toBe('13');
    expect(formatTrendValue('recurrentCustomers', 1234.4)).toBe('1.234');
  });

  it('falls back to a plain Colombian number for unknown metrics', () => {
    expect(formatTrendValue('other', 1234.5)).toBe('1.234,5');
  });
});

describe('formatChartLabel', () => {
  it('shortens long axis labels while preserving short and non-Latin labels', () => {
    expect(formatChartLabel('Producto con nombre extremadamente largo')).toBe('Producto con nomb…');
    expect(formatChartLabel('A')).toBe('A');
    expect(formatChartLabel('Abarrotes')).toBe('Abarrotes');
    expect(formatChartLabel('乳製品・Κατάλογος')).toBe('乳製品・Κατάλογος');
  });
});

describe('formatChartPeriod', () => {
  it('formats a daily period without shifting its calendar date', () => {
    expect(formatChartPeriod('2026-11-29')).toBe('29 nov');
    expect(formatChartPeriod('2026-11-29', 'long')).toBe('29 de noviembre de 2026');
  });

  it('formats monthly periods by month and year', () => {
    expect(formatChartPeriod('2026-11')).toBe('nov 2026');
    expect(formatChartPeriod('2026-11', 'long')).toBe('noviembre de 2026');
  });

  it('preserves unknown period labels', () => {
    expect(formatChartPeriod('periodo-especial')).toBe('periodo-especial');
  });
});

describe('phase 2 chart helpers', () => {
  const categoryItems = [
    { categoryId: 1, categoryName: 'Abarrotes', revenue: 500, cost: 300, margin: 200, marginPercent: 40, quantity: 20, inventoryCost: 150, turnover: 2 },
    { categoryId: 2, categoryName: 'Lácteos', revenue: 100, cost: 80, margin: 20, marginPercent: 20, quantity: 5, inventoryCost: 80, turnover: 1 },
    { categoryId: 3, categoryName: 'Limpieza', revenue: 300, cost: 210, margin: 90, marginPercent: 30, quantity: 10, inventoryCost: 70, turnover: 3 },
  ];

  it('uses median revenue and margin as category quadrant thresholds', () => {
    expect(getCategoryPerformanceThresholds(categoryItems)).toEqual({ revenue: 300, marginPercent: 30 });
    expect(getCategoryPerformanceThresholds([])).toEqual({ revenue: 0, marginPercent: 0 });
  });

  it('classifies categories by revenue and margin without inventing business targets', () => {
    const thresholds = { revenue: 300, marginPercent: 30 };

    expect(classifyCategoryQuadrant(categoryItems[0], thresholds)).toBe('leader');
    expect(classifyCategoryQuadrant({ ...categoryItems[0], marginPercent: 10 }, thresholds)).toBe('improve-margin');
    expect(classifyCategoryQuadrant(categoryItems[1], thresholds)).toBe('review');
    expect(classifyCategoryQuadrant({ ...categoryItems[1], marginPercent: 40 }, thresholds)).toBe('opportunity');
    expect(classifyCategoryQuadrant(categoryItems[2], thresholds)).toBe('leader');
  });

  it('maps category performance to scatter points in descending revenue order', () => {
    const result = toCategoryPerformanceChartData(categoryItems);

    expect(result.map((item) => item.categoryId)).toEqual([1, 3, 2]);
    expect(result[0]).toMatchObject({
      label: 'Abarrotes',
      revenue: 500,
      marginPercent: 40,
      quantity: 20,
      quadrant: 'leader',
    });
  });

  it('maps branch revenue, margin, sales and stockouts without mutating the source', () => {
    const items = [
      { branchId: 1, branchName: 'Centro', revenue: 500, cost: 300, margin: 200, marginPercent: 40, salesCount: 8, stockoutCount: 2 },
      { branchId: 2, branchName: 'Norte', revenue: 900, cost: 630, margin: 270, marginPercent: 30, salesCount: 12, stockoutCount: 0 },
    ];

    expect(toBranchPerformanceChartData(items)).toEqual([
      { label: 'Norte', branchId: 2, revenue: 900, cost: 630, margin: 270, marginPercent: 30, salesCount: 12, stockoutCount: 0 },
      { label: 'Centro', branchId: 1, revenue: 500, cost: 300, margin: 200, marginPercent: 40, salesCount: 8, stockoutCount: 2 },
    ]);
    expect(items[0].branchName).toBe('Centro');
  });

  it('maps stock coverage with semantic risk colors and keeps no-sales products explicit', () => {
    const items = [
      { productId: 3, sku: 'ASE-003', name: 'Detergente', branchId: 2, branchName: 'Norte', quantity: 25, minStock: 10, averageDailySales: 0, daysOfCover: null, risk: 'healthy' as const },
      { productId: 1, sku: 'ARR-001', name: 'Arroz', branchId: 1, branchName: 'Centro', quantity: 3, minStock: 12, averageDailySales: 0.5, daysOfCover: 6, risk: 'critical' as const },
      { productId: 2, sku: 'LAC-002', name: 'Leche', branchId: 1, branchName: 'Centro', quantity: 14, minStock: 18, averageDailySales: 0.5, daysOfCover: 28, risk: 'low' as const },
    ];

    const result = toStockCoverageChartData(items);

    expect(result.map((item) => item.productId)).toEqual([1, 2, 3]);
    expect(result[0]).toMatchObject({ barValue: 6, coverageLabel: '6 días', riskLabel: 'Crítico', color: '#DC2626' });
    expect(result[2]).toMatchObject({ barValue: 0, coverageLabel: 'Sin ventas', riskLabel: 'Saludable', color: '#059669' });
  });

  it('normalizes hourly sales to all 24 UTC hours', () => {
    const result = toSalesByHourHeatmapData([{ hour: 10, total: 5200, salesCount: 1 }]);

    expect(result).toHaveLength(24);
    expect(result[0]).toEqual({ hour: 0, total: 0, salesCount: 0 });
    expect(result[10]).toEqual({ hour: 10, total: 5200, salesCount: 1 });
    expect(result[23]).toEqual({ hour: 23, total: 0, salesCount: 0 });
  });

  it('formats percentages, coverage days and UTC hour labels', () => {
    expect(formatPercent(30.76923)).toBe('30,77 %');
    expect(formatDaysOfCover(null)).toBe('Sin ventas');
    expect(formatDaysOfCover(0)).toBe('0 días');
    expect(formatDaysOfCover(1)).toBe('1 día');
    expect(formatDaysOfCover(6.5)).toBe('6,5 días');
    expect(formatDaysOfCover(-1)).toBe('—');
    expect(formatHourLabel(0)).toBe('00:00');
    expect(formatHourLabel(9)).toBe('09:00');
    expect(formatHourLabel(23)).toBe('23:00');
    expect(formatHourLabel(24)).toBe('—');
  });

  it('classifies heat intensity relative to the peak hour', () => {
    expect(getSalesHeatLevel(0, 0)).toBe(0);
    expect(getSalesHeatLevel(0, 100)).toBe(0);
    expect(getSalesHeatLevel(1, 100)).toBe(1);
    expect(getSalesHeatLevel(25, 100)).toBe(2);
    expect(getSalesHeatLevel(50, 100)).toBe(3);
    expect(getSalesHeatLevel(80, 100)).toBe(4);
  });
});

describe('toCategoryTurnoverChartData', () => {
  const turnoverItems = [
    { categoryId: 1, categoryName: 'Abarrotes', revenue: 500, cost: 300, margin: 200, marginPercent: 40, quantity: 20, inventoryCost: 150, turnover: 2 },
    { categoryId: 2, categoryName: 'Lácteos', revenue: 100, cost: 80, margin: 20, marginPercent: 20, quantity: 5, inventoryCost: 0, turnover: 0 },
    { categoryId: 3, categoryName: 'Limpieza', revenue: 300, cost: 210, margin: 90, marginPercent: 30, quantity: 10, inventoryCost: 70, turnover: 3 },
  ];

  it('maps categories to turnover values in descending rotation order', () => {
    expect(toCategoryTurnoverChartData(turnoverItems)).toEqual([
      { label: 'Limpieza', value: 3 },
      { label: 'Abarrotes', value: 2 },
      { label: 'Lácteos', value: 0 },
    ]);
  });

  it('keeps zero-turnover categories instead of filtering them out', () => {
    const result = toCategoryTurnoverChartData([turnoverItems[1]]);

    expect(result).toEqual([{ label: 'Lácteos', value: 0 }]);
  });

  it('returns an empty list when there are no categories', () => {
    expect(toCategoryTurnoverChartData([])).toEqual([]);
  });
});

describe('toLowRotationChartData', () => {
  const base = {
    sku: 'SKU',
    minStock: 5,
    risk: 'low' as const,
  };

  it('excludes products with zero stock even when they have no sales', () => {
    const result = toLowRotationChartData([
      { ...base, productId: 1, name: 'Arroz', branchId: 1, branchName: 'Centro', quantity: 0, averageDailySales: 0, daysOfCover: null },
    ]);

    expect(result).toEqual([]);
  });

  it('excludes products with healthy rotation (10 or more units in 30 days)', () => {
    const result = toLowRotationChartData([
      { ...base, productId: 1, name: 'Leche', branchId: 1, branchName: 'Centro', quantity: 20, averageDailySales: 2, daysOfCover: 10 },
    ]);

    expect(result).toEqual([]);
  });

  it('includes products with no sales but available stock and labels them by branch', () => {
    const result = toLowRotationChartData([
      { ...base, productId: 1, sku: 'ARR-001', name: 'Arroz', branchId: 1, branchName: 'Centro', quantity: 12, averageDailySales: 0, daysOfCover: null, risk: 'healthy' as const },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      label: 'Arroz · Centro',
      value: 0,
      riskLabel: 'Saludable',
    });
  });

  it('estimates monthly units as daily sales times 30 and sorts by lowest rotation first', () => {
    const result = toLowRotationChartData([
      { ...base, productId: 1, name: 'Avena', branchId: 1, branchName: 'Centro', quantity: 8, averageDailySales: 0.2, daysOfCover: 40 },
      { ...base, productId: 2, name: 'Café', branchId: 1, branchName: 'Centro', quantity: 5, averageDailySales: 0.1, daysOfCover: 50 },
    ]);

    expect(result.map((item) => item.productId)).toEqual([2, 1]);
    expect(result[0].value).toBeCloseTo(3, 10);
    expect(result[1].value).toBeCloseTo(6, 10);
  });

  it('breaks rotation ties by larger stock first', () => {
    const result = toLowRotationChartData([
      { ...base, productId: 1, name: 'Avena', branchId: 1, branchName: 'Centro', quantity: 4, averageDailySales: 0.1, daysOfCover: 40 },
      { ...base, productId: 2, name: 'Café', branchId: 1, branchName: 'Centro', quantity: 30, averageDailySales: 0.1, daysOfCover: 300 },
    ]);

    expect(result.map((item) => item.productId)).toEqual([2, 1]);
  });

  it('returns at most the top 10 products', () => {
    const items = Array.from({ length: 12 }, (_, index) => ({
      ...base,
      productId: index + 1,
      name: `Producto ${index + 1}`,
      branchId: 1,
      branchName: 'Centro',
      quantity: 10,
      averageDailySales: 0.01 * (index + 1),
      daysOfCover: 100,
    }));

    const result = toLowRotationChartData(items);

    expect(result).toHaveLength(10);
    expect(result.map((item) => item.productId)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('returns an empty list when nothing qualifies', () => {
    expect(toLowRotationChartData([])).toEqual([]);
  });
});
