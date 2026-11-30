import { expect, test } from '@playwright/test';
import { baseURL, demoCredentials, demoUser, mockApi, openAuthenticated } from './fixtures';

test('login reaches the home and dashboard without Instant Navigation errors', async ({ page }) => {
  const navigationErrors: string[] = [];
  page.on('pageerror', (error) => navigationErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && /instant|navigation|static shell/i.test(message.text())) {
      navigationErrors.push(message.text());
    }
  });
  await mockApi(page);
  await page.goto('/login');

  await page.getByLabel('Correo electrónico').fill(demoCredentials.email);
  await page.getByLabel('Contraseña').fill(demoCredentials.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();

  await expect(page).toHaveURL(`${baseURL}/`);
  await expect(page.getByRole('heading', { name: `Bienvenido, ${demoUser.name}` })).toBeVisible();
  await page.getByRole('link', { name: 'Revisar dashboard' }).click();
  await expect(page).toHaveURL(`${baseURL}/dashboard`);
  await expect(page.getByRole('heading', { name: 'Dashboard operativo' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ventas totales', exact: true })).toBeVisible();
  expect(navigationErrors).toEqual([]);
});

test('catalog loads products and supports search and category filters', async ({ page }) => {
  await openAuthenticated(page, '/catalogo');

  await expect(page.getByRole('row', { name: /Arroz blanco premium/ })).toBeVisible();
  await page.getByLabel('Buscar').fill('Leche');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByRole('row', { name: /Leche entera larga vida/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Arroz blanco premium/ })).toHaveCount(0);

  await page.getByLabel('Categoría').selectOption('1');
  await expect(page.getByText('Sin productos')).toBeVisible();
});

test('catalog renders an empty state for unmatched search terms', async ({ page }) => {
  await openAuthenticated(page, '/catalogo');

  await page.getByPlaceholder('Nombre o SKU').fill('producto-inexistente');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();

  await expect(page.getByText('Sin productos')).toBeVisible();
  await expect(page.getByText('No se encontraron productos con los filtros actuales.')).toBeVisible();
});

test('inventory filters stock by status and renders semantic badges', async ({ page }) => {
  await openAuthenticated(page, '/inventario');

  await expect(page.getByRole('row', { name: /Arroz blanco premium/ })).toBeVisible();
  await page.getByLabel('Estado').selectOption('bajo');

  const lowStockRow = page.getByRole('row', { name: /Arroz blanco premium/ });
  await expect(lowStockRow).toBeVisible();
  await expect(lowStockRow.getByText('Bajo', { exact: true })).toHaveClass(/bg-warning-soft/);
  await expect(page.getByRole('row', { name: /Leche entera larga vida/ })).toHaveCount(0);
});

test('sales validates the cart and completes a sale with a mocked API', async ({ page }) => {
  await openAuthenticated(page, '/ventas');

  const confirmButton = page.getByRole('button', { name: 'Confirmar venta' });
  await expect(confirmButton).toBeDisabled();
  await page.getByLabel('Buscar producto').fill('Arroz');
  await page.getByRole('button', { name: 'Agregar' }).click();
  await expect(confirmButton).toBeEnabled();
  await page.getByRole('spinbutton').fill('2');
  await expect(page.getByText('10.400', { exact: true }).last()).toBeVisible();

  const saleRequest = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/sales'));
  await confirmButton.click();
  const request = await saleRequest;
  expect(request.postDataJSON()).toEqual({
    branchId: 1,
    items: [{ productId: 1, quantity: 2 }],
  });

  await expect(page.getByText(/Venta #502 registrada/)).toBeVisible();
  await expect(page.getByText('Agrega productos para comenzar.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Venta #502/ })).toBeVisible();
});

test('chatbot sends a question, renders context and supports degraded responses', async ({ page }) => {
  await openAuthenticated(page, '/chatbot');

  await page.getByRole('button', { name: '¿Cuál es el estado del inventario?' }).click();
  await expect(page.getByText('Encontré 1 producto con stock bajo en la Sucursal Centro.')).toBeVisible();
  await expect(page.getByText('Inventory Stock', { exact: true }).first()).toBeVisible();

  const composer = page.getByLabel('Escribe tu consulta');
  await composer.fill('Consulta degradada');
  await composer.press('Enter');

  await expect(page.getByText('Respuesta de demostración en modo degradado.')).toBeVisible();
  await expect(page.getByText('Respuesta en modo degradado').first()).toBeVisible();
});

test('mobile navigation opens, navigates and closes on route change', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAuthenticated(page, '/');

  await page.getByRole('button', { name: 'Abrir menú de navegación' }).click();
  const dialog = page.getByRole('dialog', { name: 'SuperAndes' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('link', { name: 'Catálogo' }).click();

  await expect(page).toHaveURL(`${baseURL}/catalogo`);
  await expect(page.getByRole('heading', { name: 'Catálogo' })).toBeVisible();
  await expect(dialog).not.toBeVisible();
});

test('audit log loads entries and applies the existing action filter', async ({ page }) => {
  await openAuthenticated(page, '/bitacora');

  await expect(page.getByRole('row', { name: /CREATE_SALE/ })).toBeVisible();
  await page.getByLabel('Acción').fill('CREATE_PRODUCT');
  const filteredRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname.endsWith('/audit-log') && url.searchParams.get('action') === 'CREATE_PRODUCT';
  });
  await page.getByRole('button', { name: 'Aplicar filtros' }).click();
  await filteredRequest;

  await expect(page.getByRole('row', { name: /CREATE_PRODUCT/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /CREATE_SALE/ })).toHaveCount(0);
});
