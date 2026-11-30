'use client';

import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth/auth-context';
import { ROLE_LABELS } from '@/lib/auth/roles';
import { Icon } from '@/components/ui/Icon';
import { isActivePath, NAV_ITEMS } from './navigation';
import { MobileNavigation } from './MobileNavigation';

export function Header() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const current = NAV_ITEMS.find((item) => isActivePath(pathname, item.href));
  const initials = user?.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase() || 'SA';

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-surface px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-2">
        <MobileNavigation />
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-text [overflow-wrap:anywhere]" title={current?.label ?? 'SuperAndes ERP'}>{current?.label ?? 'SuperAndes ERP'}</p>
          <p className="hidden text-xs text-text-muted sm:block">Panel de gestión</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {user ? (
          <>
            <div className="hidden min-w-0 text-right lg:block">
              <p className="max-w-48 break-words text-sm font-medium text-text [overflow-wrap:anywhere]" title={user.name}>{user.name}</p>
              <p className="text-xs text-text-muted" title={ROLE_LABELS[user.role]}>{ROLE_LABELS[user.role]}</p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-text">
              {initials}
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-surface px-3 text-sm font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-text"
            >
              <Icon name="logout" size={17} />
              <span className="hidden sm:inline">Cerrar sesión</span>
              <span className="sm:hidden">Salir</span>
            </button>
          </>
        ) : null}
      </div>
    </header>
  );
}
