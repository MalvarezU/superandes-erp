import type { UserRole } from '@/lib/types/api';

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrador',
  MANAGER: 'Gerente',
  CASHIER: 'Cajero',
  BUYER: 'Comprador',
};

// Route (path prefix) -> allowed roles. Missing entry means any authenticated user.
export const ROUTE_ROLES: Record<string, UserRole[]> = {
  '/usuarios': ['ADMIN'],
  '/sucursales': ['ADMIN'],
  '/categorias': ['ADMIN'],
  '/proveedores': ['ADMIN', 'BUYER'],
  '/dashboard': ['ADMIN', 'MANAGER'],
  '/ventas': ['ADMIN', 'MANAGER', 'CASHIER'],
  '/compras': ['ADMIN', 'MANAGER', 'BUYER'],
  '/reportes': ['ADMIN', 'MANAGER'],
  '/chatbot': ['ADMIN', 'MANAGER', 'CASHIER', 'BUYER'],
  '/agentes': ['ADMIN', 'MANAGER'],
};

export function rolesForPath(pathname: string): UserRole[] | null {
  const entry = Object.keys(ROUTE_ROLES).find((route) => pathname === route || pathname.startsWith(`${route}/`));
  if (!entry) return null;
  return ROUTE_ROLES[entry];
}
