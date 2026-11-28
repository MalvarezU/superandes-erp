import type { UserRole } from '../../generated/prisma/enums';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  branchId: number | null;
  isActive: boolean;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}
