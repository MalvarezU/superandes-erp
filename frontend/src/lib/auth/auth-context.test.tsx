import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '@/lib/types/api';
import { AuthProvider, useAuth } from './auth-context';

const { refreshMock, setRoleCookieMock, apiFetchMock } = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  setRoleCookieMock: vi.fn(),
  apiFetchMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: refreshMock }),
}));
vi.mock('@/lib/api/client', () => ({
  apiFetch: apiFetchMock,
  clearToken: vi.fn(),
  setToken: vi.fn(),
  setRoleCookie: setRoleCookieMock,
  clearRoleCookie: vi.fn(),
}));

const currentUser: AuthUser = {
  id: 1,
  name: 'Demo Admin',
  email: 'demo@superandes.test',
  role: 'ADMIN',
  branchId: null,
  isActive: true,
};

function AuthConsumer() {
  const { user, updateCurrentUser } = useAuth();
  return (
    <>
      <p>{user ? `${user.name}:${user.role}` : 'Sin usuario'}</p>
      <button type="button" onClick={() => updateCurrentUser({ ...currentUser, name: 'Demo Actualizado', role: 'MANAGER', branchId: 1 })}>Actualizar</button>
      <button type="button" onClick={() => updateCurrentUser({ ...currentUser, id: 999, role: 'BUYER' })}>Otro usuario</button>
    </>
  );
}

describe('AuthContext current-user synchronization', () => {
  beforeEach(() => {
    window.localStorage.setItem('sa_access_token', 'test-token');
    apiFetchMock.mockReset();
    apiFetchMock.mockResolvedValue(currentUser);
    refreshMock.mockReset();
    setRoleCookieMock.mockReset();
  });

  it('updates the current user, role cookie and router after a matching response', async () => {
    const user = userEvent.setup();
    render(<AuthProvider><AuthConsumer /></AuthProvider>);
    await screen.findByText('Demo Admin:ADMIN');

    await user.click(screen.getByRole('button', { name: 'Actualizar' }));

    await waitFor(() => expect(screen.getByText('Demo Actualizado:MANAGER')).toBeInTheDocument());
    expect(setRoleCookieMock).toHaveBeenCalledWith('MANAGER');
    expect(refreshMock).toHaveBeenCalledOnce();
  });

  it('ignores responses for a different user', async () => {
    const user = userEvent.setup();
    render(<AuthProvider><AuthConsumer /></AuthProvider>);
    await screen.findByText('Demo Admin:ADMIN');
    setRoleCookieMock.mockClear();

    await user.click(screen.getByRole('button', { name: 'Otro usuario' }));

    expect(screen.getByText('Demo Admin:ADMIN')).toBeInTheDocument();
    expect(setRoleCookieMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });
});
