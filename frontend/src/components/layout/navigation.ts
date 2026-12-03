import type { IconName } from '@/components/ui/Icon';
import type { UserRole } from '@/lib/types/api';

export interface NavItem {
  href: string;
  label: string;
  roles: UserRole[] | null;
  icon: IconName;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operación',
    items: [
      { href: '/', label: 'Inicio', roles: null, icon: 'home' },
      { href: '/tablero', label: 'Tablero', roles: null, icon: 'activity' },
      { href: '/catalogo', label: 'Catálogo', roles: null, icon: 'package' },
      { href: '/inventario', label: 'Inventario', roles: null, icon: 'layers' },
      { href: '/ventas', label: 'Ventas', roles: ['ADMIN', 'MANAGER', 'CASHIER'], icon: 'cart' },
      { href: '/compras', label: 'Compras', roles: ['ADMIN', 'MANAGER', 'BUYER'], icon: 'clipboard' },
    ],
  },
  {
    label: 'Análisis',
    items: [
      { href: '/dashboard', label: 'Dashboard', roles: ['ADMIN', 'MANAGER'], icon: 'dashboard' },
      { href: '/reportes', label: 'Reportes', roles: ['ADMIN', 'MANAGER'], icon: 'chart' },
    ],
  },
  {
    label: 'Automatización',
    items: [
      { href: '/chatbot', label: 'Asistente IA', roles: ['ADMIN', 'MANAGER', 'CASHIER', 'BUYER'], icon: 'sparkles' },
      { href: '/agentes', label: 'Agentes', roles: ['ADMIN', 'MANAGER'], icon: 'bot' },
    ],
  },
  {
    label: 'Administración',
    items: [
      { href: '/proveedores', label: 'Proveedores', roles: ['ADMIN', 'BUYER'], icon: 'truck' },
      { href: '/usuarios', label: 'Usuarios', roles: ['ADMIN'], icon: 'users' },
      { href: '/sucursales', label: 'Sucursales', roles: ['ADMIN'], icon: 'building' },
      { href: '/categorias', label: 'Categorías', roles: ['ADMIN'], icon: 'tag' },
      { href: '/bitacora', label: 'Bitácora', roles: ['ADMIN', 'MANAGER'], icon: 'history' },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
}
