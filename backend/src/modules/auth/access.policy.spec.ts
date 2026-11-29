import { AccessPolicy } from './access.policy';
import type { AuthUser } from './auth.types';

const user = (overrides: Partial<AuthUser>): AuthUser => ({
  id: 1,
  name: 'Test User',
  email: 'user@superandes.test',
  role: 'CASHIER',
  branchId: 1,
  isActive: true,
  ...overrides,
});

describe('AccessPolicy', () => {
  const policy = new AccessPolicy();

  it('allows only active administrators to manage master data', () => {
    expect(policy.manage(user({ role: 'ADMIN' }))).toBe(true);
    expect(policy.manage(user({ role: 'MANAGER' }))).toBe(false);
    expect(policy.manage(user({ role: 'ADMIN', isActive: false }))).toBe(false);
    expect(policy.manage(null)).toBe(false);
  });

  it('restricts managers and cashiers to their assigned branch', () => {
    expect(policy.accessBranch(user({ role: 'MANAGER', branchId: 1 }), 1)).toBe(
      true,
    );
    expect(policy.accessBranch(user({ role: 'MANAGER', branchId: 1 }), 2)).toBe(
      false,
    );
    expect(policy.accessBranch(user({ role: 'CASHIER', branchId: 2 }), 1)).toBe(
      false,
    );
  });

  it('allows administrators and buyers to access every active branch', () => {
    expect(
      policy.accessBranch(user({ role: 'ADMIN', branchId: null }), 2),
    ).toBe(true);
    expect(
      policy.accessBranch(user({ role: 'BUYER', branchId: null }), 2),
    ).toBe(true);
    expect(policy.accessBranch(null, 1)).toBe(false);
  });

  it('allows only administrators and buyers to manage suppliers', () => {
    expect(policy.manageSuppliers(user({ role: 'ADMIN' }))).toBe(true);
    expect(policy.manageSuppliers(user({ role: 'BUYER' }))).toBe(true);
    expect(policy.manageSuppliers(user({ role: 'MANAGER' }))).toBe(false);
    expect(policy.manageSuppliers(user({ role: 'CASHIER' }))).toBe(false);
  });

  it('allows every active role to read inventory', () => {
    for (const role of ['ADMIN', 'MANAGER', 'CASHIER', 'BUYER'] as const) {
      expect(policy.readInventory(user({ role }))).toBe(true);
    }
    expect(policy.readInventory(user({ role: 'ADMIN', isActive: false }))).toBe(
      false,
    );
  });

  it('allows branch roles and administrators to read movement history', () => {
    expect(policy.readInventoryHistory(user({ role: 'ADMIN' }))).toBe(true);
    expect(policy.readInventoryHistory(user({ role: 'MANAGER' }))).toBe(true);
    expect(policy.readInventoryHistory(user({ role: 'CASHIER' }))).toBe(true);
    expect(policy.readInventoryHistory(user({ role: 'BUYER' }))).toBe(false);
  });

  it('allows only administrators and managers to adjust inventory', () => {
    expect(policy.adjustInventory(user({ role: 'ADMIN' }))).toBe(true);
    expect(policy.adjustInventory(user({ role: 'MANAGER' }))).toBe(true);
    expect(policy.adjustInventory(user({ role: 'CASHIER' }))).toBe(false);
    expect(policy.adjustInventory(user({ role: 'BUYER' }))).toBe(false);
  });

  it('allows administrators, managers and cashiers to manage sales', () => {
    expect(policy.manageSales(user({ role: 'ADMIN' }))).toBe(true);
    expect(policy.manageSales(user({ role: 'MANAGER' }))).toBe(true);
    expect(policy.manageSales(user({ role: 'CASHIER' }))).toBe(true);
    expect(policy.manageSales(user({ role: 'BUYER' }))).toBe(false);
    expect(policy.manageSales(user({ role: 'CASHIER', isActive: false }))).toBe(
      false,
    );
  });

  it('allows administrators, managers and buyers to manage purchases', () => {
    expect(policy.managePurchases(user({ role: 'ADMIN' }))).toBe(true);
    expect(policy.managePurchases(user({ role: 'MANAGER' }))).toBe(true);
    expect(policy.managePurchases(user({ role: 'BUYER' }))).toBe(true);
    expect(policy.managePurchases(user({ role: 'CASHIER' }))).toBe(false);
    expect(policy.managePurchases(null)).toBe(false);
  });
});
