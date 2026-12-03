/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from '@/lib/auth/auth-context';
import { StatusBadge } from '@/components/ui/Badge';

interface RealtimeContextValue {
  connected: boolean;
  socket: Socket | null;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

// Deriva el origen del socket desde `NEXT_PUBLIC_API_URL`
// (ej. `http://localhost:3001/api/v1` → `http://localhost:3001`).
export function getOpsSocketUrl(): string {
  const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/$/, '');
  try {
    return new URL(apiUrl).origin;
  } catch {
    return apiUrl.replace(/\/api(\/.*)?$/, '');
  }
}

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!token) return;
    const next = io(`${getOpsSocketUrl()}/ops`, {
      auth: { token },
      autoConnect: true,
      reconnection: true,
    });
    setSocket(next);
    const handleConnect = () => setConnected(true);
    const handleDisconnect = () => setConnected(false);
    next.on('connect', handleConnect);
    next.on('disconnect', handleDisconnect);
    return () => {
      next.off('connect', handleConnect);
      next.off('disconnect', handleDisconnect);
      next.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token]);

  const value = useMemo(() => ({ connected, socket }), [connected, socket]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeContextValue {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used within RealtimeProvider');
  return ctx;
}

type RealtimeHandler = (payload: unknown) => void;

// Suscribe un evento del namespace `/ops` y desuscribe al desmontar o al
// cambiar de socket. El handler siempre es el más reciente (vía ref) para
// no re-suscribir en cada render.
export function useRealtimeEvent(name: string, handler: RealtimeHandler): void {
  const { socket } = useRealtime();
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!socket) return;
    const listener = (payload: unknown) => handlerRef.current(payload);
    socket.on(name, listener);
    return () => {
      socket.off(name, listener);
    };
  }, [socket, name]);
}

// Insignia de estado de la conexión: en vivo (éxito), reconectando
// (advertencia, hay socket pero sin conexión) o sin conexión (peligro).
export function ConnectionBadge() {
  const { connected, socket } = useRealtime();
  if (connected) {
    return <StatusBadge tone="success">En vivo</StatusBadge>;
  }
  if (socket) {
    return <StatusBadge tone="warning">Reconectando…</StatusBadge>;
  }
  return <StatusBadge tone="danger">Sin conexión</StatusBadge>;
}
