import { HttpStatus, Injectable } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import { ApiException } from '../../shared/api-exception';
import type { AuthUser } from './auth.types';
import { UsersService } from '../users/users.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly tokens: TokenService,
  ) {}

  async login(email: string, password: string) {
    const user = await this.users.verifyCredentials(email, password);
    if (!user) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'CREDENCIALES_INVALIDAS',
        'Credenciales inválidas',
        'email',
      );
    }

    const tokens = await this.tokens.issue(String(user.id), {
      method: 'password',
    });
    return {
      ...tokens,
      tokenType: 'Bearer' as const,
      user: this.toResponse(user),
    };
  }

  private toResponse(user: AuthUser) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
    };
  }
}
