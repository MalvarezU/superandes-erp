'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth/auth-context';
import { ROLE_LABELS } from '@/lib/auth/roles';
import { Icon } from '@/components/ui/Icon';
import { isActivePath, NAV_GROUPS } from './navigation';

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase() || 'SA';
}

interface SidebarPanelProps {
  onNavigate?: () => void;
  titleId: string;
  headingLevel?: 'h1' | 'h2';
}

export function SidebarPanel({ onNavigate, titleId, headingLevel = 'h2' }: SidebarPanelProps) {
  const { user } = useAuth();
  const pathname = usePathname();
  const Title = headingLevel;

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || (user && item.roles.includes(user.role))),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 px-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-sm">
          <Icon name="package" size={20} />
        </div>
        <div className="min-w-0">
          <Title id={titleId} className="break-words text-sm font-semibold tracking-tight text-text [overflow-wrap:anywhere]" title="SuperAndes">SuperAndes</Title>
          <p className="text-xs text-text-muted">ERP operativo</p>
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4" aria-label="Navegación principal">
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-3 text-xs font-medium text-slate-500">{group.label}</p>
              <ul className="mt-2 space-y-1">
                {group.items.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                          active
                            ? 'bg-primary-soft text-primary-text'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-text'
                        }`}
                      >
                        <Icon name={item.icon} size={19} className={active ? 'text-primary' : 'text-slate-500'} />
                        <span className="break-words [overflow-wrap:anywhere]" title={item.label}>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      {user ? (
        <div className="shrink-0 border-t border-slate-200 p-3">
          <div className="flex items-center gap-3 rounded-xl bg-surface-muted px-3 py-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
              {initials(user.name)}
            </div>
            <div className="min-w-0">
              <p className="break-words text-sm font-medium text-text [overflow-wrap:anywhere]" title={user.name}>{user.name}</p>
              <p className="break-words text-xs text-text-muted [overflow-wrap:anywhere]" title={ROLE_LABELS[user.role]}>{ROLE_LABELS[user.role]}</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-slate-200 bg-surface md:block">
      <SidebarPanel titleId="desktop-navigation-title" />
    </aside>
  );
}
