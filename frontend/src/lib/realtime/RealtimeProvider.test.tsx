import { render, screen, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectionBadge, RealtimeProvider, getOpsSocketUrl, useRealtimeEvent } from './RealtimeProvider';

const { ioMock, useAuthMock } = vi.hoisted(() => ({
  ioMock: vi.fn(),
  useAuthMock: vi.fn(),
}));

vi.mock('socket.io-client', () => ({
  io: ioMock,
}));

vi.mock('@/lib/auth/auth-context', () => ({
  useAuth: useAuthMock,
}));

interface FakeSocket {
  on: ReturnType<typeof vi.fn>;
  off: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

function makeFakeSocket(): FakeSocket {
  return { on: vi.fn(), off: vi.fn(), disconnect: vi.fn() };
}

function handlersOf(socket: FakeSocket): Map<string, (payload: unknown) => void> {
  const map = new Map<string, (payload: unknown) => void>();
  for (const call of socket.on.mock.calls) {
    map.set(call[0] as string, call[1] as (payload: unknown) => void);
  }
  return map;
}

describe('RealtimeProvider', () => {
  beforeEach(() => {
    ioMock.mockReset();
    useAuthMock.mockReset();
    useAuthMock.mockReturnValue({ token: 'test-token' });
    ioMock.mockImplementation(() => makeFakeSocket());
  });

  it('deriva el origen del socket desde NEXT_PUBLIC_API_URL', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3001/api/v1');
    expect(getOpsSocketUrl()).toBe('http://localhost:3001');
    vi.unstubAllEnvs();
  });

  it('conecta al namespace /ops con el token en el handshake', () => {
    render(
      <RealtimeProvider>
        <p>hijo</p>
      </RealtimeProvider>,
    );

    expect(ioMock).toHaveBeenCalledOnce();
    expect(ioMock).toHaveBeenCalledWith(
      expect.stringContaining('/ops'),
      expect.objectContaining({ auth: { token: 'test-token' } }),
    );
    expect(screen.getByText('hijo')).toBeInTheDocument();
  });

  it('no conecta sin token y muestra Sin conexión', () => {
    useAuthMock.mockReturnValue({ token: null });
    render(
      <RealtimeProvider>
        <ConnectionBadge />
      </RealtimeProvider>,
    );

    expect(ioMock).not.toHaveBeenCalled();
    expect(screen.getByText('Sin conexión')).toBeInTheDocument();
  });

  it('muestra Reintentar/Reconectando… antes del connect y En vivo después', () => {
    const socket = makeFakeSocket();
    ioMock.mockReturnValue(socket);
    render(
      <RealtimeProvider>
        <ConnectionBadge />
      </RealtimeProvider>,
    );

    expect(screen.getByText('Reconectando…')).toBeInTheDocument();

    act(() => {
      handlersOf(socket).get('connect')?.({});
    });
    expect(screen.getByText('En vivo')).toBeInTheDocument();

    act(() => {
      handlersOf(socket).get('disconnect')?.({});
    });
    expect(screen.getByText('Reconectando…')).toBeInTheDocument();
  });

  it('useRealtimeEvent suscribe y desuscribe el evento del socket', () => {
    const socket = makeFakeSocket();
    ioMock.mockReturnValue(socket);
    const handler = vi.fn();

    function Probe() {
      useRealtimeEvent('sale.paid', handler);
      return null;
    }

    const { unmount } = render(
      <RealtimeProvider>
        <Probe />
      </RealtimeProvider>,
    );

    expect(socket.on).toHaveBeenCalledWith('sale.paid', expect.any(Function));
    const listener = handlersOf(socket).get('sale.paid');
    act(() => {
      listener?.({ id: 3, status: 'PAID' });
    });
    expect(handler).toHaveBeenCalledWith({ id: 3, status: 'PAID' });

    unmount();
    expect(socket.off).toHaveBeenCalledWith('sale.paid', listener);
    expect(socket.disconnect).toHaveBeenCalledOnce();
  });
});
