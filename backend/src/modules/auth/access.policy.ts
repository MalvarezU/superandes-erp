import { Policy } from '@nestjs/authorization';
import type { AuthUser } from './auth.types';

@Policy()
export class AccessPolicy {
  manage(user: AuthUser | null): boolean {
    return !!user?.isActive && user.role === 'ADMIN';
  }

  accessBranch(user: AuthUser | null, branchId: number): boolean {
    if (!user?.isActive) return false;
    if (user.role === 'ADMIN' || user.role === 'BUYER') return true;
    return user.branchId === branchId;
  }

  manageSuppliers(user: AuthUser | null): boolean {
    return !!user?.isActive && (user.role === 'ADMIN' || user.role === 'BUYER');
  }

  readInventory(user: AuthUser | null): boolean {
    return !!user?.isActive;
  }

  readInventoryHistory(user: AuthUser | null): boolean {
    return (
      !!user?.isActive &&
      (user.role === 'ADMIN' ||
        user.role === 'MANAGER' ||
        user.role === 'CASHIER')
    );
  }

  adjustInventory(user: AuthUser | null): boolean {
    return (
      !!user?.isActive && (user.role === 'ADMIN' || user.role === 'MANAGER')
    );
  }

  manageSales(user: AuthUser | null): boolean {
    return (
      !!user?.isActive &&
      (user.role === 'ADMIN' ||
        user.role === 'MANAGER' ||
        user.role === 'CASHIER')
    );
  }

  managePayments(user: AuthUser | null): boolean {
    return (
      !!user?.isActive &&
      (user.role === 'ADMIN' ||
        user.role === 'MANAGER' ||
        user.role === 'CASHIER')
    );
  }

  managePurchases(user: AuthUser | null): boolean {
    return (
      !!user?.isActive &&
      (user.role === 'ADMIN' ||
        user.role === 'MANAGER' ||
        user.role === 'BUYER')
    );
  }

  readKpi(user: AuthUser | null): boolean {
    return !!user?.isActive && (user.role === 'ADMIN' || user.role === 'MANAGER');
  }

  readCriticalInventoryReport(user: AuthUser | null): boolean {
    return (
      !!user?.isActive &&
      (user.role === 'ADMIN' ||
        user.role === 'MANAGER' ||
        user.role === 'BUYER')
    );
  }

  readSalesReport(user: AuthUser | null): boolean {
    return !!user?.isActive && (user.role === 'ADMIN' || user.role === 'MANAGER');
  }

  readReportsOverview(user: AuthUser | null): boolean {
    return !!user?.isActive && (user.role === 'ADMIN' || user.role === 'MANAGER');
  }

  runInventoryAgent(user: AuthUser | null): boolean {
    return (
      !!user?.isActive &&
      (user.role === 'ADMIN' ||
        user.role === 'MANAGER' ||
        user.role === 'BUYER')
    );
  }

  runCommercialAgent(user: AuthUser | null): boolean {
    return !!user?.isActive && (user.role === 'ADMIN' || user.role === 'MANAGER');
  }

  approveAgentRun(user: AuthUser | null): boolean {
    return !!user?.isActive && (user.role === 'ADMIN' || user.role === 'MANAGER');
  }

  readAuditLog(user: AuthUser | null): boolean {
    return !!user?.isActive && user.role === 'ADMIN';
  }

}