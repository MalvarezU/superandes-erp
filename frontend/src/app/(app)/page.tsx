'use client';

import { useAuth } from '@/lib/auth/auth-context';
import { ROLE_LABELS } from '@/lib/auth/roles';

export default function HomePage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Bienvenido, {user.name}</h1>
        <p className="mt-1 text-sm text-stone-500">
          Rol: {ROLE_LABELS[user.role]}
          {user.branchId ? ` · Sucursal #${user.branchId}` : ' · Todas las sucursales'}
        </p>
      </div>
      <div className="rounded-lg border border-stone-200 bg-white p-6">
        <p className="text-sm text-stone-600">
          Selecciona una sección del menú lateral para continuar. Las funcionalidades se irán
          habilitando en las siguientes fases.
        </p>
      </div>
    </div>
  );
}
