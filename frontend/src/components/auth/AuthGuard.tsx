'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { rolesForPath } from '@/lib/auth/roles';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    const allowed = rolesForPath(pathname);
    if (allowed && !allowed.includes(user.role)) {
      router.replace('/');
    }
  }, [loading, user, pathname, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-stone-500">Cargando sesión…</p>
      </div>
    );
  }
  if (!user) return null;
  return <>{children}</>;
}
