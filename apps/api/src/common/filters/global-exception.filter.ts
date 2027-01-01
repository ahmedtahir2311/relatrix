import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { reportError, reportToUser } from '../error-tracking';
import type { ApiError, ApiErrorCode, ApiErrorResponse } from '@relatrix/contracts';
import { Request, Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const { status, body } = this.resolve(exception);

    if (status >= 500) {
      this.logger.error(
        `${req.method} ${req.url} → ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
      reportError(exception);
      const userId = (req.user as { id?: string } | undefined)?.id;
      // The route, not the address, which can name what they work on
      if (userId) reportToUser(userId, { type: body.code, message: body.message, where: `${req.method} ${(req.route as { path?: string } | undefined)?.path ?? 'unknown'}` });
    }

    const payload: ApiErrorResponse = { success: false, error: body };
    res.status(status).json(payload);
  }

  private resolve(exception: unknown): { status: number; body: ApiError } {
    // Zod validation failures never reach here as raw ZodErrors — every DTO
    // goes through ZodValidationPipe, which already converts them into a
    // BadRequestException (400) with this same VALIDATION_ERROR shape below.

    // ── NestJS HttpException (includes BadRequestException, NotFoundException…) ─
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'string') {
        return { status, body: { code: toCode(status), message: res } };
      }

      // NestJS may nest { message, error, statusCode } inside the response
      const obj = res as Record<string, unknown>;
      const message =
        Array.isArray(obj.message)
          ? (obj.message as string[]).join('; ')
          : (obj.message as string) ?? exception.message;

      return {
        status,
        body: {
          code: (obj.code as string) ?? toCode(status),
          message,
          details: obj.details,
        },
      };
    }

    // ── Unknown / unhandled error ──────────────────────────────────────────────
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred' },
    };
  }
}

function toCode(httpStatus: number): ApiErrorCode {
  const map: Record<number, ApiErrorCode> = {
    400: 'BAD_REQUEST',
    401: 'UNAUTHORIZED',
    403: 'FORBIDDEN',
    404: 'NOT_FOUND',
    409: 'CONFLICT',
    422: 'VALIDATION_ERROR',
    429: 'TOO_MANY_REQUESTS',
    500: 'INTERNAL_SERVER_ERROR',
  };
  return map[httpStatus] ?? 'HTTP_ERROR';
}
