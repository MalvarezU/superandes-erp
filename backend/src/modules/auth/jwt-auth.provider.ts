import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { UsersService } from '../users/users.service';
import type { AuthUser } from './auth.types';

@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly users: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super({ realm: 'superandes' });
    registry.registerProvider(this);
  }

  validate({ sub }: JwtClaims): Promise<AuthUser | null> {
    const id = typeof sub === 'string' ? Number(sub) : Number.NaN;
    if (!Number.isSafeInteger(id) || id <= 0) return Promise.resolve(null);
    return this.users.findAuthUserById(id);
  }
}
