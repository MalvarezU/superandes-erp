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
}
