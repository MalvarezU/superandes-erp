import { HttpException, HttpStatus } from '@nestjs/common';

export class ApiException extends HttpException {
  constructor(
    status: HttpStatus,
    codigo: string,
    mensaje: string,
    campo: string | null = null,
  ) {
    super({ error: { codigo, mensaje, campo } }, status);
  }
}
