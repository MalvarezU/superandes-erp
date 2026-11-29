'use client';

import { useAuth } from '@/lib/auth/auth-context';
import { ROLE_LABELS } from '@/lib/auth/roles';

export function Header() {
  const { user, logout } = useAuth();

  return (
    <header className="flex h-14 items-center justify-between border-b border-stone-200 bg-white px-4">
      <div className="text-sm font-medium text-stone-700">Panel de gestión</div>
      <div className="flex items-center gap-3">
        {user && (
          <>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-stone-900">{user.name}</p>
              <p className="text-xs text-stone-500">{ROLE_LABELS[user.role]}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-700 transition-colors hover:bg-stone-100"
            >
              Cerrar sesión
            </button>
          </>
        )}
      </div>
    </header>
  );
}
