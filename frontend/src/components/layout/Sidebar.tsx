'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth/auth-context';
import { ROLE_LABELS } from '@/lib/auth/roles';

type NavItem = { href: string; label: string; roles: string[] | null };

const NAV: NavItem[] = [
  { href: '/', label: 'Inicio', roles: null },
  { href: '/catalogo', label: 'Catálogo', roles: null },
  { href: '/inventario', label: 'Inventario', roles: null },
  { href: '/dashboard', label: 'Dashboard', roles: ['ADMIN', 'MANAGER'] },
  { href: '/ventas', label: 'Ventas', roles: ['ADMIN', 'MANAGER', 'CASHIER'] },
  { href: '/compras', label: 'Compras', roles: ['ADMIN', 'MANAGER', 'BUYER'] },
  { href: '/proveedores', label: 'Proveedores', roles: ['ADMIN', 'BUYER'] },
  { href: '/usuarios', label: 'Usuarios', roles: ['ADMIN'] },
  { href: '/sucursales', label: 'Sucursales', roles: ['ADMIN'] },
  { href: '/categorias', label: 'Categorías', roles: null },
  { href: '/reportes', label: 'Reportes', roles: ['ADMIN', 'MANAGER'] },
  { href: '/chatbot', label: 'Chatbot', roles: ['ADMIN', 'MANAGER', 'CASHIER', 'BUYER'] },
  { href: '/agentes', label: 'Agentes', roles: ['ADMIN', 'MANAGER'] },
  { href: '/bitacora', label: 'Bitácora', roles: ['ADMIN', 'MANAGER'] },
];

export function Sidebar() {
  const { user } = useAuth();
  const pathname = usePathname();

  const items = NAV.filter((item) => {
    if (!item.roles) return true;
    return !!user && item.roles.includes(user.role);
  });

  return (
    <aside className="hidden w-60 shrink-0 border-r border-stone-200 bg-stone-50 md:flex md:flex-col">
      <div className="flex h-14 items-center border-b border-stone-200 px-4">
        <span className="text-sm font-semibold tracking-tight text-stone-900">SuperAndes ERP</span>
      </div>
      <nav className="flex-1 overflow-y-auto p-3">
        <ul className="space-y-1">
          {items.map((item) => {
            const active = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`block rounded-md px-3 py-2 text-sm transition-colors ${
                    active
                      ? 'bg-sky-100 text-sky-900'
                      : 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {user && (
        <div className="border-t border-stone-200 p-3 text-xs text-stone-500">
          {ROLE_LABELS[user.role]}
        </div>
      )}
    </aside>
  );
}
