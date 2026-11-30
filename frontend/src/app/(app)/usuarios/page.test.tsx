import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Branch, UserListResponse, UserRecord } from '@/lib/types/api';
import UsersPage from './page';

const { listUsersMock, listBranchesMock, createUserMock, updateUserMock, deactivateUserMock, updateCurrentUserMock } = vi.hoisted(() => ({
  listUsersMock: vi.fn(),
  listBranchesMock: vi.fn(),
  createUserMock: vi.fn(),
  updateUserMock: vi.fn(),
  deactivateUserMock: vi.fn(),
  updateCurrentUserMock: vi.fn(),
}));

vi.mock('@/lib/api/users', () => ({
  listUsers: listUsersMock,
  createUser: createUserMock,
  updateUser: updateUserMock,
  deactivateUser: deactivateUserMock,
}));
vi.mock('@/lib/api/branches', () => ({ listBranches: listBranchesMock }));
vi.mock('@/lib/auth/auth-context', () => ({
  useAuth: () => ({
    user: { id: 1, name: 'Demo Admin', email: 'demo@superandes.test', role: 'ADMIN', branchId: null },
    updateCurrentUser: updateCurrentUserMock,
  }),
}));

const branches: Branch[] = [
  { id: 1, name: 'Sucursal Centro', city: 'Bogotá', isActive: true },
  { id: 2, name: 'Sucursal Norte', city: 'Bogotá', isActive: true },
];

const admin: UserRecord = {
  id: 1,
  name: 'Demo Admin',
  email: 'demo@superandes.test',
  role: 'ADMIN',
  branchId: null,
  isActive: true,
};

function response(items: UserRecord[]): UserListResponse {
  return { items, total: items.length, page: 1, pageSize: 20, totalPages: items.length ? 1 : 0 };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe('UsersPage runtime hardening', () => {
  beforeEach(() => {
    listUsersMock.mockReset();
    listUsersMock.mockResolvedValue(response([admin]));
    listBranchesMock.mockReset();
    listBranchesMock.mockResolvedValue(branches);
    createUserMock.mockReset();
    updateUserMock.mockReset();
    deactivateUserMock.mockReset();
    updateCurrentUserMock.mockReset();
  });

  it('shows branch loading errors and retries them', async () => {
    listBranchesMock.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(branches);
    const user = userEvent.setup();
    render(<UsersPage />);

    expect(await screen.findByText('No se pudieron cargar las sucursales.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(listBranchesMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('No se pudieron cargar las sucursales.')).not.toBeInTheDocument());
  });

  it('blocks MANAGER and CASHIER creation when no branches are available', async () => {
    listBranchesMock.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<UsersPage />);
    await screen.findByRole('row', { name: /Demo Admin/ });

    await user.click(screen.getByRole('button', { name: 'Nuevo usuario' }));
    await user.type(screen.getByLabelText('Nombre'), 'Nuevo Cajero');
    await user.type(screen.getByLabelText('Correo electrónico'), 'nuevo@superandes.test');
    await user.type(screen.getByLabelText('Contraseña'), 'password-seguro');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('No hay sucursales disponibles para gerentes y cajeros.')).toBeInTheDocument();
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('ignores an older user-list response after filters change', async () => {
    const firstRequest = deferred<UserListResponse>();
    const manager: UserRecord = { id: 9, name: 'Manager Nuevo', email: 'manager-nuevo@superandes.test', role: 'MANAGER', branchId: 1, isActive: true };
    listUsersMock.mockReturnValueOnce(firstRequest.promise).mockResolvedValueOnce(response([manager]));
    const user = userEvent.setup();
    render(<UsersPage />);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Rol' }), 'MANAGER');
    expect(await screen.findByRole('row', { name: /Manager Nuevo/ })).toBeInTheDocument();

    await act(async () => {
      firstRequest.resolve(response([{ ...admin, id: 99, name: 'Respuesta Vieja' }]));
      await firstRequest.promise;
    });

    expect(screen.queryByText('Respuesta Vieja')).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Manager Nuevo/ })).toBeInTheDocument();
  });

  it('synchronizes AuthContext after editing the current user', async () => {
    const updated: UserRecord = { ...admin, name: 'Demo Actualizado', role: 'MANAGER', branchId: 1 };
    updateUserMock.mockResolvedValue(updated);
    const user = userEvent.setup();
    render(<UsersPage />);
    const selfRow = await screen.findByRole('row', { name: /Demo Admin/ });

    await user.click(within(selfRow).getByRole('button', { name: 'Editar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar usuario' });
    await user.clear(within(dialog).getByLabelText('Nombre'));
    await user.type(within(dialog).getByLabelText('Nombre'), 'Demo Actualizado');
    await user.selectOptions(within(dialog).getByLabelText('Rol'), 'MANAGER');
    await user.selectOptions(within(dialog).getByLabelText('Sucursal'), '1');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(updateCurrentUserMock).toHaveBeenCalledWith(updated));
  });

  it('exposes complete long identifiers in user rows', async () => {
    const longName = `NombreExtremadamenteLargo${'界'.repeat(80)}`;
    const longEmail = `correo${'x'.repeat(120)}@superandes.test`;
    const longBranch = `SucursalExtremadamenteLarga${'界'.repeat(80)}`;
    listBranchesMock.mockResolvedValue([{ id: 1, name: longBranch, city: 'Bogotá', isActive: true }]);
    listUsersMock.mockResolvedValue(response([{ ...admin, name: longName, email: longEmail, branchId: 1 }]));
    render(<UsersPage />);

    expect(await screen.findByTitle(longName)).toBeInTheDocument();
    expect(screen.getByTitle(longEmail)).toBeInTheDocument();
    expect(screen.getByTitle(longBranch)).toBeInTheDocument();
  });
});
