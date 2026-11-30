import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from './client';
import { createCategory, deactivateCategory, listCategories, updateCategory } from './categories';
import { createBranch, deactivateBranch, listBranches, updateBranch } from './branches';
import { createUser, deactivateUser, listUsers, updateUser } from './users';

vi.mock('./client', () => ({ apiFetch: vi.fn() }));

const mockedFetch = vi.mocked(apiFetch);

describe('administration API contracts', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    mockedFetch.mockResolvedValue(undefined);
  });

  it('serializes every user list filter and pagination value', async () => {
    await listUsers({ page: 2, pageSize: 10, q: 'Ana', role: 'MANAGER', branchId: 1, isActive: false });

    expect(mockedFetch).toHaveBeenCalledWith(
      '/users?page=2&pageSize=10&q=Ana&role=MANAGER&branchId=1&isActive=false',
    );
  });

  it('uses the expected user mutation methods and payloads', async () => {
    const createPayload = { name: 'Ana', email: 'ana@test.test', password: 'password', role: 'CASHIER' as const, branchId: 1 };
    const updatePayload = { name: 'Ana Actualizada', email: 'ana@test.test', role: 'MANAGER' as const, branchId: 2 };

    await createUser(createPayload);
    await updateUser(7, updatePayload);
    await deactivateUser(7);

    expect(mockedFetch).toHaveBeenNthCalledWith(1, '/users', { method: 'POST', body: createPayload });
    expect(mockedFetch).toHaveBeenNthCalledWith(2, '/users/7', { method: 'PUT', body: updatePayload });
    expect(mockedFetch).toHaveBeenNthCalledWith(3, '/users/7', { method: 'DELETE' });
  });

  it('exposes category list and mutation contracts', async () => {
    await listCategories();
    await createCategory({ name: 'Carnes' });
    await updateCategory(3, { name: 'Carnes frías' });
    await deactivateCategory(3);

    expect(mockedFetch).toHaveBeenNthCalledWith(1, '/categories');
    expect(mockedFetch).toHaveBeenNthCalledWith(2, '/categories', { method: 'POST', body: { name: 'Carnes' } });
    expect(mockedFetch).toHaveBeenNthCalledWith(3, '/categories/3', { method: 'PUT', body: { name: 'Carnes frías' } });
    expect(mockedFetch).toHaveBeenNthCalledWith(4, '/categories/3', { method: 'DELETE' });
  });

  it('exposes branch list and mutation contracts', async () => {
    await listBranches();
    await createBranch({ name: 'Occidente', city: 'Bogotá' });
    await updateBranch(4, { name: 'Ponente', city: 'Soacha' });
    await deactivateBranch(4);

    expect(mockedFetch).toHaveBeenNthCalledWith(1, '/branches');
    expect(mockedFetch).toHaveBeenNthCalledWith(2, '/branches', { method: 'POST', body: { name: 'Occidente', city: 'Bogotá' } });
    expect(mockedFetch).toHaveBeenNthCalledWith(3, '/branches/4', { method: 'PUT', body: { name: 'Ponente', city: 'Soacha' } });
    expect(mockedFetch).toHaveBeenNthCalledWith(4, '/branches/4', { method: 'DELETE' });
  });
});
