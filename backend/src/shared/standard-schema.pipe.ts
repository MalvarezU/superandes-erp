import { HttpStatus, StandardSchemaValidationPipe } from '@nestjs/common';
import { ApiException } from './api-exception';

export class ApiStandardSchemaValidationPipe extends StandardSchemaValidationPipe {
  constructor(status: HttpStatus = HttpStatus.BAD_REQUEST) {
    super({
      exceptionFactory: (issues) => {
        const firstIssue =
          issues.find((issue) => issue.path?.length) ?? issues[0];
        const field = firstIssue?.path
          ?.map((segment) =>
            typeof segment === 'object' && segment !== null && 'key' in segment
              ? String(segment.key)
              : String(segment),
          )
          .join('.');

        return new ApiException(
          status,
          'VALIDACION_FALLIDA',
          'Los datos enviados son inválidos',
          field || null,
        );
      },
    });
  }
}
