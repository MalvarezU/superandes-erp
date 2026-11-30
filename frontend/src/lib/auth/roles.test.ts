import { describe, expect, it } from 'vitest';
import { ROLE_LABELS, ROUTE_ROLES, rolesForPath } from './roles';

describe('role and permission helpers', () => {
  it('returns configured roles for exact and nested routes', () => {
    expect(rolesForPath('/dashboard')).toEqual(['ADMIN', 'MANAGER']);
    expect(rolesForPath('/chatbot/session/1')).toEqual(['ADMIN', 'MANAGER', 'CASHIER', 'BUYER']);
  });

  it('does not restrict public application routes', () => {
    expect(rolesForPath('/')).toBeNull();
    expect(rolesForPath('/catalogo')).toBeNull();
    expect(rolesForPath('/inventario')).toBeNull();
    expect(rolesForPath('/categorias')).toEqual(['ADMIN']);
  });

  it('keeps administrator-only routes protected', () => {
    expect(ROUTE_ROLES['/usuarios']).toEqual(['ADMIN']);
    expect(ROUTE_ROLES['/sucursales']).toEqual(['ADMIN']);
  });

  it('provides a Spanish label for every role', () => {
    expect(ROLE_LABELS).toEqual({
      ADMIN: 'Administrador',
      MANAGER: 'Gerente',
      CASHIER: 'Cajero',
      BUYER: 'Comprador',
    });
  });
});
