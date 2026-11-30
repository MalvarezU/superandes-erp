import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import type { ChatResult } from '@/lib/types/api';
import ChatbotPage from './page';

const { chatMock, listBranchesMock } = vi.hoisted(() => ({
  chatMock: vi.fn(),
  listBranchesMock: vi.fn(),
}));

vi.mock('@/lib/api/ai', () => ({ chat: chatMock }));
vi.mock('@/lib/api/branches', () => ({ listBranches: listBranchesMock }));
vi.mock('@/lib/auth/auth-context', () => ({
  useAuth: () => ({
    user: { id: 1, name: 'Demo Admin', email: 'demo@superandes.test', role: 'ADMIN', branchId: null },
  }),
}));

function result(overrides: Partial<ChatResult> = {}): ChatResult {
  return {
    response: 'El inventario tiene dos productos con stock bajo.',
    degraded: false,
    toolsInvoked: ['inventory.stock'],
    status: 'COMPLETED',
    model: 'test-assistant',
    totalTokens: 120,
    latencyMs: 240,
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe('ChatbotPage', () => {
  beforeEach(() => {
    chatMock.mockReset();
    chatMock.mockResolvedValue(result());
    listBranchesMock.mockReset();
    listBranchesMock.mockResolvedValue([{ id: 1, name: 'Sucursal Centro', city: 'Bogotá', isActive: true }]);
  });

  it('sends a suggested question and renders the assistant response', async () => {
    const user = userEvent.setup();
    render(<ChatbotPage />);

    await user.click(screen.getByRole('button', { name: '¿Cuál es el estado del inventario?' }));

    expect(await screen.findByText('El inventario tiene dos productos con stock bajo.')).toBeInTheDocument();
    expect(chatMock).toHaveBeenCalledWith('¿Cuál es el estado del inventario?');
    expect(screen.getAllByText(/Inventory.*stock/i).length).toBeGreaterThan(0);
  });

  it('keeps Shift+Enter as a newline and sends with Enter', async () => {
    const user = userEvent.setup();
    render(<ChatbotPage />);
    const textarea = screen.getByLabelText('Escribe tu consulta');

    await user.type(textarea, 'Línea 1');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    await user.type(textarea, 'Línea 2');

    expect(textarea).toHaveValue('Línea 1\nLínea 2');
    expect(chatMock).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');

    await waitFor(() => expect(chatMock).toHaveBeenCalledWith('Línea 1\nLínea 2'));
  });

  it('retains the conversation history in session order', async () => {
    const user = userEvent.setup();
    render(<ChatbotPage />);
    const textarea = screen.getByLabelText('Escribe tu consulta');

    await user.type(textarea, 'Primera consulta{Enter}');
    await screen.findByText('El inventario tiene dos productos con stock bajo.');
    await user.type(textarea, 'Segunda consulta{Enter}');
    await waitFor(() => {
      expect(within(screen.getByRole('list', { name: 'Historial de mensajes de la sesión' })).getAllByRole('listitem')).toHaveLength(4);
    });

    const history = screen.getByRole('list', { name: 'Historial de mensajes de la sesión' });
    expect(within(history).getAllByRole('listitem')[0]).toHaveTextContent('Primera consulta');
    expect(within(history).getAllByRole('listitem')[2]).toHaveTextContent('Segunda consulta');
  });

  it('shows typing feedback and prevents duplicate submission while loading', async () => {
    const pending = deferred<ChatResult>();
    chatMock.mockReturnValueOnce(pending.promise);
    const user = userEvent.setup();
    render(<ChatbotPage />);
    const textarea = screen.getByLabelText('Escribe tu consulta');

    await user.type(textarea, 'Consulta lenta{Enter}');

    expect(screen.getByRole('status', { name: 'El asistente está escribiendo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar consulta' })).toBeDisabled();

    await act(async () => {
      pending.resolve(result({ response: 'Respuesta completada.' }));
      await pending.promise;
    });

    expect(await screen.findByText('Respuesta completada.')).toBeInTheDocument();
    expect(chatMock).toHaveBeenCalledTimes(1);
  });

  it('renders a degraded response with a visible warning', async () => {
    chatMock.mockResolvedValueOnce(result({ degraded: true, status: 'COMPLETED' }));
    const user = userEvent.setup();
    render(<ChatbotPage />);

    await user.click(screen.getByRole('button', { name: '¿Cuál es el estado del inventario?' }));

    expect((await screen.findAllByText('Respuesta en modo degradado')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Modo degradado').length).toBeGreaterThan(0);
  });

  it('renders an insufficient-data state', async () => {
    chatMock.mockResolvedValueOnce(result({ status: 'INSUFFICIENT_DATA', response: 'Faltan datos.' }));
    const user = userEvent.setup();
    render(<ChatbotPage />);

    await user.click(screen.getByRole('button', { name: '¿Cómo van las ventas de este mes?' }));

    expect(await screen.findByText('Faltan datos.')).toBeInTheDocument();
    expect(screen.getAllByText('Datos insuficientes').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/No hay datos suficientes para responder con precisión/).length).toBeGreaterThan(0);
  });

  it('shows an inline error and retries the same question without duplicating it', async () => {
    chatMock
      .mockRejectedValueOnce(new ApiError(503, 'IA_NO_DISPONIBLE', 'El asistente no está disponible.'))
      .mockResolvedValueOnce(result({ response: 'Respuesta recuperada.' }));
    const user = userEvent.setup();
    render(<ChatbotPage />);
    const textarea = screen.getByLabelText('Escribe tu consulta');

    await user.type(textarea, 'Consulta fallida{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('El asistente no está disponible.');
    await user.click(screen.getByRole('button', { name: 'Reintentar consulta' }));

    expect(await screen.findByText('Respuesta recuperada.')).toBeInTheDocument();
    expect(chatMock).toHaveBeenNthCalledWith(2, 'Consulta fallida');
    const history = screen.getByRole('list', { name: 'Historial de mensajes de la sesión' });
    expect(within(history).getAllByRole('listitem')).toHaveLength(2);
  });
});
