import { expect, test } from '@playwright/test';
import { openAuthenticated } from './fixtures';

test('agentes muestra el catálogo de agentes', async ({ page }) => {
  await openAuthenticated(page, '/agentes');

  await expect(page.getByRole('heading', { name: 'Agentes' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Inventario/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Comercial/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Consolidado/ })).toBeVisible();
});

test('agentes ejecuta el agente de inventario y muestra resultado estructurado', async ({ page }) => {
  await openAuthenticated(page, '/agentes');

  await page.getByRole('button', { name: /^Inventario/ }).click();
  await page.getByRole('button', { name: 'Ejecutar agente' }).click();

  await expect(page.getByText('Se detectaron 2 productos con stock bajo').first()).toBeVisible();
  await expect(page.getByText('Productos críticos', { exact: true })).toBeVisible();
  await expect(page.getByText('Fuentes consultadas')).toBeVisible();
  await expect(page.getByText('Inventario', { exact: true }).first()).toBeVisible();
});

test('agentes ejecuta el consolidado y aprueba con confirmación', async ({ page }) => {
  await openAuthenticated(page, '/agentes');

  await page.getByRole('button', { name: /^Consolidado/ }).click();
  await page.getByRole('button', { name: 'Ejecutar consolidado' }).click();

  await expect(page.getByText('Consolidado listo').first()).toBeVisible();
  await expect(page.getByText('Recomendación destacada')).toBeVisible();

  await page.getByRole('button', { name: 'Aprobar y crear orden' }).click();
  await expect(page.getByRole('dialog', { name: 'Confirmar aprobación' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar' }).click();

  await expect(page.getByText(/Orden de compra #731 creada/)).toBeVisible();
});

test('agentes muestra historial con badges y filtros', async ({ page }) => {
  await openAuthenticated(page, '/agentes');

  const historySection = page.getByRole('heading', { name: 'Historial de ejecuciones' });
  await expect(historySection).toBeVisible();
  await expect(page.getByText('Consolidado', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Pendiente', { exact: true }).first()).toBeVisible();

  await page.getByLabel('Tipo').selectOption('CONSOLIDATED');
  await expect(page.getByText('#42')).toBeVisible();
});

test('el flujo operativo enlaza con las secciones del ERP', async ({ page }) => {
  await openAuthenticated(page, '/agentes');

  const saleLink = page.locator('figure').filter({ hasText: 'Flujo operativo' }).getByRole('link', { name: /^Venta/ });
  await expect(saleLink).toBeVisible();
  await saleLink.click();

  await expect(page).toHaveURL(/\/ventas$/);
  await expect(page.getByRole('heading', { name: 'Ventas', exact: true })).toBeVisible();
});