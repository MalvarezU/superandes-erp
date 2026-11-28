import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

const defaultMessages: Record<number, { codigo: string; mensaje: string }> = {
  [HttpStatus.BAD_REQUEST]: {
    codigo: 'SOLICITUD_INVALIDA',
    mensaje: 'La solicitud es inválida',
  },
  [HttpStatus.UNAUTHORIZED]: {
    codigo: 'NO_AUTENTICADO',
    mensaje: 'Se requiere autenticación',
  },
  [HttpStatus.FORBIDDEN]: {
    codigo: 'ACCESO_DENEGADO',
    mensaje: 'No tienes permisos para esta operación',
  },
  [HttpStatus.NOT_FOUND]: {
    codigo: 'RECURSO_NO_ENCONTRADO',
    mensaje: 'El recurso no existe',
  },
  [HttpStatus.CONFLICT]: {
    codigo: 'CONFLICTO',
    mensaje: 'La operación entra en conflicto con el estado actual',
  },
  [HttpStatus.UNPROCESSABLE_ENTITY]: {
    codigo: 'DATOS_INVALIDOS',
    mensaje: 'Los datos son inválidos',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    codigo: 'DEMASIADAS_SOLICITUDES',
    mensaje: 'Demasiadas solicitudes',
  },
  [HttpStatus.SERVICE_UNAVAILABLE]: {
    codigo: 'SERVICIO_NO_DISPONIBLE',
    mensaje: 'El servicio no está disponible',
  },
  [HttpStatus.INTERNAL_SERVER_ERROR]: {
    codigo: 'ERROR_INTERNO',
    mensaje: 'Error interno del servidor',
  },
};

interface StandardErrorBody {
  error: {
    codigo: string;
    mensaje: string;
    campo: string | null;
  };
}

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const standardBody = this.asStandardBody(body);

      if (standardBody) {
        response.status(status).json(standardBody);
        return;
      }

      const defaults =
        defaultMessages[status] ??
        defaultMessages[HttpStatus.INTERNAL_SERVER_ERROR];
      const message = this.extractMessage(body, defaults.mensaje);
      response.status(status).json({
        error: { codigo: defaults.codigo, mensaje: message, campo: null },
      } satisfies StandardErrorBody);
      return;
    }

    this.logger.error('Unhandled request error', {
      method: request.method,
      path: request.url,
      exception,
    });
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      error: {
        ...defaultMessages[HttpStatus.INTERNAL_SERVER_ERROR],
        campo: null,
      },
    } satisfies StandardErrorBody);
  }

  private asStandardBody(body: unknown): StandardErrorBody | undefined {
    if (!body || typeof body !== 'object' || !('error' in body))
      return undefined;
    const error = (body as { error?: unknown }).error;
    if (!error || typeof error !== 'object') return undefined;

    const candidate = error as {
      codigo?: unknown;
      mensaje?: unknown;
      campo?: unknown;
    };
    if (
      typeof candidate.codigo !== 'string' ||
      typeof candidate.mensaje !== 'string'
    ) {
      return undefined;
    }

    return {
      error: {
        codigo: candidate.codigo,
        mensaje: candidate.mensaje,
        campo: typeof candidate.campo === 'string' ? candidate.campo : null,
      },
    };
  }

  private extractMessage(body: unknown, fallback: string): string {
    if (typeof body === 'string') return body;
    if (!body || typeof body !== 'object' || !('message' in body))
      return fallback;

    const message = (body as { message?: unknown }).message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message) && message.length > 0) {
      return message
        .filter((item): item is string => typeof item === 'string')
        .join('; ');
    }
    return fallback;
  }
}
