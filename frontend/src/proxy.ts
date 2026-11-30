import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const TOKEN_COOKIE = 'sa_access_token';
const PUBLIC_PATHS = ['/login'];

const ROUTE_ROLES: Record<string, string[]> = {
  '/usuarios': ['ADMIN'],
  '/sucursales': ['ADMIN'],
  '/categorias': ['ADMIN'],
  '/proveedores': ['ADMIN', 'BUYER'],
  '/ventas': ['ADMIN', 'MANAGER', 'CASHIER'],
  '/compras': ['ADMIN', 'MANAGER', 'BUYER'],
  '/dashboard': ['ADMIN', 'MANAGER'],
  '/reportes': ['ADMIN', 'MANAGER'],
  '/chatbot': ['ADMIN', 'MANAGER', 'CASHIER', 'BUYER'],
  '/agentes': ['ADMIN', 'MANAGER'],
};

function allowedRoles(pathname: string): string[] | null {
  const key = Object.keys(ROUTE_ROLES).find((r) => pathname === r || pathname.startsWith(`${r}/`));
  return key ? ROUTE_ROLES[key] : null;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const token = request.cookies.get(TOKEN_COOKIE)?.value;
  if (!token) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('from', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const roles = allowedRoles(pathname);
  if (roles) {
    const role = request.cookies.get('sa_role')?.value;
    if (!role || !roles.includes(role)) {
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|_next/data|.*\\..*).*)'],
};
