import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import LoginForm from './LoginForm';

const { loginMock } = vi.hoisted(() => ({ loginMock: vi.fn() }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('from=/dashboard'),
}));

vi.mock('@/lib/auth/auth-context', () => ({
  useAuth: () => ({ login: loginMock, loading: false }),
}));

describe('LoginForm', () => {
  beforeEach(() => {
    loginMock.mockReset();
    loginMock.mockResolvedValue(undefined);
  });

  it('renders the accessible login form', () => {
    render(<LoginForm />);

    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico')).toBeRequired();
    expect(screen.getByLabelText('Contraseña')).toBeRequired();
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeEnabled();
  });

  it('blocks submission when required fields are empty', async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(loginMock).not.toHaveBeenCalled();
  });

  it('submits trimmed credentials and preserves the requested destination', async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText('Correo electrónico'), '  demo@superandes.test  ');
    await user.type(screen.getByLabelText('Contraseña'), 'demo-password');
    await user.click(screen.getByRole('button', { name: 'Ingresar' }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith('demo@superandes.test', 'demo-password', '/dashboard');
    });
  });

  it('renders an API error without losing the form', async () => {
    loginMock.mockRejectedValueOnce(new ApiError(401, 'CREDENCIALES_INVALIDAS', 'Credenciales inválidas'));
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText('Correo electrónico'), 'demo@superandes.test');
    await user.type(screen.getByLabelText('Contraseña'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales inválidas');
    expect(screen.getByLabelText('Correo electrónico')).toHaveValue('demo@superandes.test');
  });
});
