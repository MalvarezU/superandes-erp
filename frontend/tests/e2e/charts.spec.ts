import { expect, test } from '@playwright/test';
import { authenticate, mockApi, openAuthenticated } from './fixtures';

test('dashboard prioritizes trend and inventory health, then compares compact KPIs', async ({ page }) => {
  await openAuthenticated(page, '/dashboard');

  await expect(page.getByRole('heading', { name: 'Dashboard operativo' })).toBeVisible();
  await expect(page.getByText('Filtros', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Desde')).not.toBeVisible();

  const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
  expect(headings.indexOf('Tendencia de ventas')).toBeLessThan(headings.indexOf('Indicadores clave'));
  expect(headings.indexOf('Salud de inventario')).toBeLessThan(headings.indexOf('Indicadores clave'));

  const salesKpi = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Ventas totales', exact: true }) });
  await expect(salesKpi.getByText('+24 %', { exact: true })).toBeVisible();
  await expect(salesKpi.getByText(/vs\..*oct 2026/)).toBeVisible();

  const ticketKpi = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Ticket promedio', exact: true }) });
  await expect(ticketKpi.getByText('Sin periodo anterior', { exact: true })).toBeVisible();
});

test('KPI sparklines use real scales and expose keyboard and comparison tooltips', async ({ page }) => {
  await openAuthenticated(page, '/dashboard');

  const salesKpi = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Ventas totales', exact: true }) });
  const sparkline = salesKpi.getByRole('application', { name: /Sparkline de Ventas totales/ });
  await expect(sparkline).toHaveAttribute('tabindex', '0');
  await sparkline.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(salesKpi.getByRole('status')).toContainText('620.000');

  const delta = salesKpi.getByText('+24 %', { exact: true });
  await delta.focus();
  await expect(salesKpi.getByRole('tooltip')).toContainText('2–31 oct 2026');
  await expect(salesKpi.getByRole('tooltip')).toContainText('500.000');
});

test('charts expose keyboard tooltips, alternative tables and individual SVG downloads', async ({ page }) => {
  await openAuthenticated(page, '/dashboard');

  const trendCard = page.getByRole('region', { name: 'Tendencia de ventas', exact: true });
  const trendChart = trendCard.getByRole('application');
  await expect(trendChart).toHaveAttribute('tabindex', '0');
  await trendChart.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(trendCard.getByRole('status')).toContainText('620.000');

  const salesCard = page.getByRole('region', { name: 'Ventas por sucursal', exact: true });
  await salesCard.getByText('Ver datos del gráfico').click();
  await expect(salesCard.getByRole('table', { name: 'Ventas por sucursal' })).toBeVisible();
  await expect(salesCard.getByRole('cell', { name: '$5.200' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await trendCard.getByRole('button', { name: 'Descargar SVG: Tendencia de ventas' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('tendencia-ventas.svg');
});

test('critical inventory reveals all items with an explicit count', async ({ page }) => {
  await openAuthenticated(page, '/dashboard');

  const criticalSection = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Inventario crítico', exact: true }) });
  await expect(criticalSection.getByText('Mostrando 8 de 10 productos críticos')).toBeVisible();
  await expect(criticalSection.getByRole('cell', { name: 'Producto crítico 8', exact: true })).not.toBeVisible();

  await criticalSection.getByRole('button', { name: 'Ver todos' }).click();

  await expect(criticalSection.getByRole('cell', { name: 'Producto crítico 8', exact: true })).toBeVisible();
  await expect(criticalSection.getByText('Mostrando 10 de 10 productos críticos')).toBeVisible();
  await expect(criticalSection.getByRole('button', { name: 'Mostrar menos' })).toBeVisible();
});

test('critical inventory uses a clear singular count for one item', async ({ page }) => {
  await mockApi(page);
  await authenticate(page);
  await page.route('**/api/v1/inventory?**', async (route) => {
    const status = new URL(route.request().url()).searchParams.get('status');
    const items = status === 'bajo' ? [{
      id: 1,
      productId: 1,
      branchId: 1,
      quantity: 1,
      status: 'bajo',
      minStock: 12,
      product: { id: 1, sku: 'ÚNICO', name: 'Único producto crítico', salePrice: 1000, cost: 700, isActive: true },
      category: { id: 1, name: 'Abarrotes' },
      branch: { id: 1, name: 'Centro' },
      updatedAt: '2026-11-30T10:00:00Z',
    }] : [];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': route.request().headers().origin ?? '*' },
      body: JSON.stringify({ items, total: items.length, page: 1, pageSize: 100, totalPages: items.length ? 1 : 0 }),
    });
  });
  await page.goto('/dashboard');

  const criticalSection = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Inventario crítico', exact: true }) });
  await expect(criticalSection.getByText('Mostrando 1 de 1 producto crítico', { exact: true })).toBeVisible();
  await expect(criticalSection.getByRole('button', { name: /Ver todos/ })).toHaveCount(0);
});

test('dashboard charts stay in one column without horizontal overflow on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openAuthenticated(page, '/dashboard');

  const trend = page.getByRole('heading', { name: 'Tendencia de ventas', exact: true });
  const health = page.getByRole('heading', { name: 'Salud de inventario', exact: true });
  await expect(trend).toBeVisible();
  await expect(health).toBeVisible();

  const trendBox = await trend.boundingBox();
  const healthBox = await health.boundingBox();
  expect(trendBox?.x).toBe(healthBox?.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('dashboard chart controls reflow without horizontal overflow at tablet width', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openAuthenticated(page, '/dashboard');

  await expect(page.getByRole('heading', { name: 'Tendencia de ventas', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('report charts expose clear empty states without export actions', async ({ page }) => {
  await mockApi(page);
  await authenticate(page);
  await page.route('**/api/v1/reports/overview?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': route.request().headers().origin ?? '*' },
      body: JSON.stringify({
        salesByBranch: [],
        salesByCategory: [],
        categoryPerformance: [],
        branchPerformance: [],
        stockCoverage: [],
        salesByHour: Array.from({ length: 24 }, (_, hour) => ({ hour, total: 0, salesCount: 0 })),
        purchasePerformance: { total: 0, received: 0, late: 0, onTimeRate: 0, averageLeadDays: 0 },
        inventoryStatus: [],
        purchaseOrdersByStatus: [],
        topProducts: [],
        criticalInventoryCount: 0,
      }),
    });
  });
  await page.goto('/reportes');

  const salesCard = page.getByRole('region', { name: 'Ventas por sucursal', exact: true });
  await expect(salesCard.getByText('Sin ventas por sucursal')).toBeVisible();
  await expect(salesCard.getByRole('button', { name: /Descargar SVG/ })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Estado de pedidos' }).getByText('Sin pedidos en el periodo')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Rendimiento por categoría' }).getByText('Sin ventas por categoría')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Cobertura de stock' }).getByText('Sin cobertura de stock')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ventas por hora' }).getByText('Sin ventas en el periodo')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Resumen de compras' }).getByText('Sin pedidos de compra')).toBeVisible();
});

test('report charts keep long and non-Latin labels accessible on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockApi(page);
  await authenticate(page);
  const longBranch = 'Sucursal centro histórica con un nombre excepcionalmente largo para probar el reflow';
  await page.route('**/api/v1/reports/overview?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': route.request().headers().origin ?? '*' },
      body: JSON.stringify({
        salesByBranch: [{ branchId: 1, branchName: longBranch, total: 5200, salesCount: 1 }],
        salesByCategory: [{ categoryId: 1, categoryName: '乳製品・Κατάλογος & Café ☕', total: 5200, quantity: 1 }],
        categoryPerformance: [{ categoryId: 1, categoryName: '乳製品・Κατάλογος & Café ☕', revenue: 5200, cost: 3600, margin: 1600, marginPercent: 30.77, quantity: 1 }],
        branchPerformance: [{ branchId: 1, branchName: longBranch, revenue: 5200, cost: 3600, margin: 1600, marginPercent: 30.77, salesCount: 1, stockoutCount: 0 }],
        stockCoverage: [{ productId: 1, sku: '長い-SKU', name: 'Producto con descripción larga y símbolos & más texto', branchId: 1, branchName: longBranch, quantity: 8, minStock: 10, averageDailySales: 0.5, daysOfCover: 16, risk: 'low' }],
        salesByHour: Array.from({ length: 24 }, (_, hour) => ({ hour, total: hour === 18 ? 5200 : 0, salesCount: hour === 18 ? 1 : 0 })),
        purchasePerformance: { total: 1, received: 1, late: 0, onTimeRate: 100, averageLeadDays: 2 },
        inventoryStatus: [{ status: 'normal', count: 1 }],
        purchaseOrdersByStatus: [],
        topProducts: [{ productId: 1, sku: '長い-SKU', name: 'Producto con descripción larga y símbolos & más texto', revenue: 5200, quantity: 1 }],
        criticalInventoryCount: 0,
      }),
    });
  });
  await page.goto('/reportes');

  const salesCard = page.getByRole('region', { name: 'Ventas por sucursal', exact: true });
  await salesCard.getByText('Ver datos del gráfico', { exact: true }).click();
  await expect(salesCard.getByRole('cell', { name: longBranch, exact: true })).toBeVisible();
  const categoryCard = page.getByRole('region', { name: 'Rendimiento por categoría', exact: true });
  await categoryCard.getByText('Ver datos del gráfico', { exact: true }).click();
  await expect(categoryCard.getByRole('cell', { name: '乳製品・Κατάλογος & Café ☕', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('reportes renders accessible chart cards and export controls', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openAuthenticated(page, '/reportes');

  const reportTitle = page.getByRole('heading', { name: 'Reportes', exact: true });
  await expect(reportTitle).toBeVisible();
  expect((await reportTitle.boundingBox())?.width).toBeGreaterThan(100);
  await expect(page.getByRole('heading', { name: 'Ventas por sucursal' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Rendimiento por categoría' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Salud de inventario' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Estado de pedidos' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Exportar ventas CSV/ })).toBeVisible();

  const categoryCard = page.getByRole('region', { name: 'Rendimiento por categoría', exact: true });
  await categoryCard.getByText('Ver datos del gráfico').click();
  await expect(categoryCard.getByRole('table', { name: 'Rendimiento por categoría' })).toBeVisible();
  await expect(categoryCard.getByRole('button', { name: 'Descargar SVG: Rendimiento por categoría' })).toBeVisible();
});

test('dashboard renders category quadrants, stock coverage, hourly demand and purchase performance', async ({ page }) => {
  await openAuthenticated(page, '/dashboard');

  const categoryCard = page.getByRole('region', { name: 'Categorías: ingresos y margen', exact: true });
  await categoryCard.getByText('Ver datos del gráfico').click();
  await expect(categoryCard.getByRole('columnheader', { name: 'Costo' })).toBeVisible();
  await expect(categoryCard.getByRole('cell', { name: '30,77 %', exact: true })).toBeVisible();

  const coverageCard = page.getByRole('region', { name: 'Cobertura de stock', exact: true });
  await expect(coverageCard.getByRole('status')).toContainText('Leche entera larga vida');
  await coverageCard.getByRole('button', { name: /Producto crítico 1/ }).click();
  await expect(coverageCard.getByRole('status')).toContainText('Producto crítico 1');
  await expect(coverageCard.getByRole('status')).toContainText('28 días');

  const hourlyCard = page.getByRole('region', { name: 'Ventas por hora', exact: true });
  await hourlyCard.getByRole('button', { name: /10:00/ }).click();
  await expect(hourlyCard.getByRole('status')).toContainText('$5.200');
  await expect(hourlyCard.getByRole('status')).toContainText('1 venta');

  const purchaseCard = page.getByRole('region', { name: 'Resumen de compras', exact: true });
  await expect(purchaseCard.getByText('66,67 %', { exact: true }).first()).toBeVisible();
  await expect(purchaseCard.getByText('3,5 días', { exact: true }).first()).toBeVisible();
});

test('reports compares branches and exposes complete phase 2 datasets', async ({ page }) => {
  await openAuthenticated(page, '/reportes');

  const branchCard = page.getByRole('region', { name: 'Ventas por sucursal', exact: true });
  await expect(branchCard.getByRole('table', { name: 'Comparación de sucursales' })).toBeVisible();
  await expect(branchCard.getByRole('rowheader', { name: 'Sucursal Norte', exact: true })).toBeVisible();
  await expect(branchCard.getByRole('columnheader', { name: 'Agotados' })).toBeVisible();

  const categoryCard = page.getByRole('region', { name: 'Rendimiento por categoría', exact: true });
  await categoryCard.getByText('Ver datos del gráfico').click();
  await expect(categoryCard.getByRole('columnheader', { name: 'Costo' })).toBeVisible();
  await expect(categoryCard.getByRole('columnheader', { name: 'Unidades' })).toBeVisible();

  const coverageCard = page.getByRole('region', { name: 'Cobertura de stock', exact: true });
  await coverageCard.getByText('Ver datos del gráfico').click();
  await expect(coverageCard.getByRole('cell', { name: 'Leche entera larga vida', exact: true })).toBeVisible();
  await expect(coverageCard.getByRole('cell', { name: 'Crítico', exact: true }).first()).toBeVisible();

  const hourlyCard = page.getByRole('region', { name: 'Ventas por hora', exact: true });
  await expect(hourlyCard.getByRole('button')).toHaveCount(12);

  const purchaseCard = page.getByRole('region', { name: 'Resumen de compras', exact: true });
  await expect(purchaseCard.getByText('66,67 %', { exact: true }).first()).toBeVisible();
  await expect(purchaseCard.getByText('3,5 días', { exact: true }).first()).toBeVisible();
});

test('phase 2 report charts reflow without horizontal overflow on mobile and tablet', async ({ page }) => {
  await mockApi(page);
  await authenticate(page);

  for (const width of [375, 768]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1024 });
    await page.goto('/reportes');
    await expect(page.getByRole('heading', { name: 'Cobertura de stock', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ventas por hora', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('phase 2 charts render cleanly at mobile, tablet and desktop widths', async ({ page }, testInfo) => {
  const runtimeErrors: string[] = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') runtimeErrors.push(message.text());
  });
  await mockApi(page);
  await authenticate(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
    for (const path of ['/dashboard', '/reportes']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: 'Cobertura de stock', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Ventas por hora', exact: true })).toBeVisible();
      const expectedHourlyButtons = width === 375 ? 6 : 12;
      await expect(page.getByRole('region', { name: 'Ventas por hora', exact: true }).getByRole('button')).toHaveCount(expectedHourlyButtons);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`${path.slice(1)}-${width}.png`),
        fullPage: true,
        animations: 'disabled',
      });
    }
  }

  expect(runtimeErrors).toEqual([]);
});
