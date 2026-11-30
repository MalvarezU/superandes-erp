import { expect, test } from '@playwright/test';
import { baseURL, demoManager, openAuthenticated } from './fixtures';

test('categories support search, validation, create, edit and deactivate', async ({ page }) => {
  await openAuthenticated(page, '/categorias');

  await expect(page.getByRole('heading', { name: 'Categorías', exact: true })).toBeVisible();
  await page.getByLabel('Buscar categoría').fill('Lácteos');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByRole('row', { name: /Lácteos/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Abarrotes/ })).toHaveCount(0);

  await page.getByLabel('Buscar categoría').fill('');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva categoría' }).click();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('El nombre debe tener entre 2 y 120 caracteres.')).toBeVisible();

  await page.getByLabel('Nombre').fill('Carnes');
  await page.getByRole('button', { name: 'Guardar' }).click();
  const createdRow = page.getByRole('row', { name: /Carnes/ });
  await expect(createdRow).toBeVisible();

  await createdRow.getByRole('button', { name: 'Editar' }).click();
  await page.getByLabel('Nombre').fill('Carnes frías');
  await page.getByRole('button', { name: 'Guardar' }).click();
  const updatedRow = page.getByRole('row', { name: /Carnes frías/ });
  await expect(updatedRow).toBeVisible();

  await updatedRow.getByRole('button', { name: 'Desactivar' }).click();
  await expect(page.getByRole('heading', { name: 'Desactivar categoría' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar desactivación' }).click();
  await expect(updatedRow).toHaveCount(0);
});

test('branches support validation, create, edit and deactivate', async ({ page }) => {
  await openAuthenticated(page, '/sucursales');

  await expect(page.getByRole('heading', { name: 'Sucursales', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nueva sucursal' }).click();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('El nombre debe tener entre 2 y 120 caracteres.')).toBeVisible();
  await expect(page.getByText('La ciudad debe tener entre 2 y 120 caracteres.')).toBeVisible();

  await page.getByLabel('Nombre').fill('Sucursal Occidente');
  await page.getByLabel('Ciudad').fill('Bogotá');
  await page.getByRole('button', { name: 'Guardar' }).click();
  const createdRow = page.getByRole('row', { name: /Sucursal Occidente/ });
  await expect(createdRow).toBeVisible();

  await createdRow.getByRole('button', { name: 'Editar' }).click();
  await page.getByLabel('Nombre').fill('Sucursal Ponente');
  await page.getByLabel('Ciudad').fill('Soacha');
  await page.getByRole('button', { name: 'Guardar' }).click();
  const updatedRow = page.getByRole('row', { name: /Sucursal Ponente/ });
  await expect(updatedRow).toContainText('Soacha');

  await updatedRow.getByRole('button', { name: 'Desactivar' }).click();
  await page.getByRole('button', { name: 'Confirmar desactivación' }).click();
  await expect(updatedRow).toHaveCount(0);
});

test('users validate branch assignment, recover from 409, edit and deactivate', async ({ page }) => {
  await openAuthenticated(page, '/usuarios');

  const selfRow = page.getByRole('row', { name: /Demo Admin/ });
  await expect(selfRow.getByRole('button', { name: 'Desactivar' })).toBeDisabled();

  await page.getByRole('button', { name: 'Nuevo usuario' }).click();
  await page.getByLabel('Nombre').fill('Carlos Manager');
  await page.getByLabel('Correo electrónico').fill('carlos@superandes.test');
  await page.getByLabel('Contraseña').fill('password-seguro');
  await page.getByLabel('Rol').last().selectOption('MANAGER');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Selecciona una sucursal para gerentes y cajeros.')).toBeVisible();

  await page.getByLabel('Sucursal').last().selectOption('1');
  await page.getByRole('button', { name: 'Guardar' }).click();
  const createdRow = page.getByRole('row', { name: /Carlos Manager/ });
  await expect(createdRow).toBeVisible();

  await createdRow.getByRole('button', { name: 'Editar' }).click();
  await page.getByLabel('Nombre').fill('Carlos Actualizado');
  await page.getByRole('button', { name: 'Guardar' }).click();
  const updatedRow = page.getByRole('row', { name: /Carlos Actualizado/ });
  await expect(updatedRow).toBeVisible();

  await page.getByRole('button', { name: 'Nuevo usuario' }).click();
  await page.getByLabel('Nombre').fill('Usuario Duplicado');
  await page.getByLabel('Correo electrónico').fill('demo@superandes.test');
  await page.getByLabel('Contraseña').fill('password-seguro');
  await page.getByLabel('Rol').last().selectOption('BUYER');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('El email ya está registrado', { exact: true })).toBeVisible();

  await page.getByLabel('Correo electrónico').fill('duplicado@superandes.test');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('row', { name: /Usuario Duplicado/ })).toBeVisible();

  await updatedRow.getByRole('button', { name: 'Desactivar' }).click();
  await page.getByRole('button', { name: 'Confirmar desactivación' }).click();
  await expect(updatedRow.getByText('Inactivo', { exact: true })).toBeVisible();
  await expect(updatedRow.getByRole('button', { name: 'Desactivar' })).toBeDisabled();
});

test('ADMIN and BUYER creation omit a null branchId payload', async ({ page }) => {
  await openAuthenticated(page, '/usuarios');

  for (const [role, name, email] of [
    ['ADMIN', 'Nuevo Admin', 'nuevo-admin@superandes.test'],
    ['BUYER', 'Nuevo Buyer', 'nuevo-buyer@superandes.test'],
  ] as const) {
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    await page.getByLabel('Nombre').fill(name);
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña').fill('password-seguro');
    await page.getByLabel('Rol').last().selectOption(role);
    const requestPromise = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/users'));
    await page.getByRole('button', { name: 'Guardar' }).click();
    const request = await requestPromise;

    expect(request.postDataJSON()).not.toHaveProperty('branchId');
    await expect(page.getByRole('row', { name: new RegExp(name) })).toBeVisible();
  }
});

test('users apply combined filters and paginate the unfiltered list', async ({ page }) => {
  await openAuthenticated(page, '/usuarios');

  await expect(page.getByRole('button', { name: 'Siguiente' })).toBeEnabled();
  await page.getByLabel('Buscar usuarios').fill('Ana');
  await page.getByLabel('Rol').first().selectOption('CASHIER');
  await page.getByLabel('Sucursal').first().selectOption('1');
  await page.getByLabel('Estado').first().selectOption('true');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();

  await expect(page.getByRole('row', { name: /Ana Cajera/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Bruno Comprador/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('Página 2 de 2')).toBeVisible();
});

test('non-admin users cannot access category administration', async ({ page }) => {
  await openAuthenticated(page, '/', demoManager);

  await expect(page.getByRole('link', { name: 'Categorías' })).toHaveCount(0);
  await page.goto('/categorias');
  await expect(page).toHaveURL(`${baseURL}/`);
  await expect(page.getByRole('heading', { name: /Bienvenido, Demo Manager/ })).toBeVisible();
});

test('all administrative routes render without Instant Navigation console errors', async ({ page }) => {
  const navigationErrors: string[] = [];
  page.on('pageerror', (error) => navigationErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && /instant|navigation|static shell/i.test(message.text())) {
      navigationErrors.push(message.text());
    }
  });
  await openAuthenticated(page, '/categorias');

  const routes = [
    ['/categorias', 'Categorías'],
    ['/sucursales', 'Sucursales'],
    ['/usuarios', 'Usuarios'],
    ['/proveedores', 'Proveedores'],
    ['/bitacora', 'Bitácora'],
  ] as const;

  const navigation = page.getByRole('navigation', { name: 'Navegación principal' });
  for (const [route, heading] of routes) {
    await navigation.getByRole('link', { name: heading, exact: true }).click();
    await expect(page).toHaveURL(`${baseURL}${route}`);
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  }

  expect(navigationErrors).toEqual([]);
});
