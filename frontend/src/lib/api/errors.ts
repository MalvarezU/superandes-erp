import type { ApiErrorBody } from '@/lib/types/api';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field: string | null;

  constructor(status: number, code: string, message: string, field: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.field = field;
  }

  static fromResponse(status: number, body: unknown): ApiError {
    const parsed = body as Partial<ApiErrorBody> | null;
    const error = parsed?.error;
    if (error && typeof error.codigo === 'string' && typeof error.mensaje === 'string') {
      return new ApiError(status, error.codigo, error.mensaje, error.campo ?? null);
    }
    return new ApiError(status, `HTTP_${status}`, `Request failed with status ${status}`);
  }

  get isUnauthorized() {
    return this.status === 401;
  }
  get isForbidden() {
    return this.status === 403;
  }
  get isNotFound() {
    return this.status === 404;
  }
  get isConflict() {
    return this.status === 409;
  }
  get isUnprocessable() {
    return this.status === 422;
  }
  get isServiceUnavailable() {
    return this.status === 503;
  }
}
