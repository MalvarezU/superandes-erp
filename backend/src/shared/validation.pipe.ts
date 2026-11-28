import {
  Injectable,
  ValidationPipe,
  type ValidationError,
} from '@nestjs/common';
import { ApiException } from './api-exception';

@Injectable()
export class AppValidationPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    this.exceptionFactory = (errors: ValidationError[]) => {
      const firstError = errors[0];
      const property = firstError?.property ?? null;
      const constraints = firstError?.constraints ?? {};
      const message =
        Object.values(constraints)[0] ?? 'Los datos enviados son inválidos';
      return new ApiException(400, 'VALIDACION_FALLIDA', message, property);
    };
  }
}
