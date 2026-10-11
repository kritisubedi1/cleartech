import {
  Catch,
  HttpException,
  Logger,
  PayloadTooLargeException,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import {
  defaultErrorCode,
  type ApiError,
  type ErrorCode,
  type ErrorDetail,
} from '@cleartech/shared';
import { randomUUID } from 'node:crypto';
import { ApiException } from './api-exception.js';

interface Mapped {
  status: number;
  code: ErrorCode;
  message: string;
  details?: ErrorDetail[];
}

// match on code so we don't import the generated prisma client here
function fromPrisma(e: unknown): Mapped | null {
  if (typeof e !== 'object' || e === null || !('code' in e)) return null;
  switch ((e as { code: unknown }).code) {
    case 'P2025':
      return { status: 404, code: 'NOT_FOUND', message: 'Record not found' };
    case 'P2002':
      return {
        status: 409,
        code: 'CONFLICT',
        message: 'A record with these values already exists',
      };
    case 'P2003':
      return { status: 400, code: 'BAD_REQUEST', message: 'A referenced record does not exist' };
    default:
      return null;
  }
}

function messageOf(body: unknown, fallback: string): string {
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object' && 'message' in body) {
    const m = (body as { message: unknown }).message;
    if (typeof m === 'string') return m;
    if (Array.isArray(m)) return m.join('; ');
  }
  return fallback;
}

export function mapException(e: unknown): Mapped {
  if (e instanceof ApiException) {
    return { status: e.getStatus(), code: e.code, message: e.message, details: e.details };
  }
  // multer only says "File too large"
  if (e instanceof PayloadTooLargeException) {
    return {
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'This file is too big. Recordings can be up to 25 MB.',
    };
  }
  if (e instanceof HttpException) {
    const status = e.getStatus();
    return {
      status,
      code: defaultErrorCode(status),
      message: messageOf(e.getResponse(), e.message),
    };
  }
  return (
    fromPrisma(e) ?? {
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on the server',
    }
  );
}

// Formats all errors as ApiError. 5xx details are logged, never returned.
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<{
      method?: string;
      url?: string;
      headers?: Record<string, unknown>;
    }>();
    const res = http.getResponse<{
      status(n: number): { json(b: unknown): void };
      setHeader(k: string, v: string): void;
    }>();

    const incoming = req.headers?.['x-request-id'];
    const requestId =
      typeof incoming === 'string' && /^[\w-]{1,64}$/.test(incoming) ? incoming : randomUUID();
    const m = mapException(exception);

    if (m.status >= 500) {
      this.log.error(
        `${requestId} ${req.method} ${req.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.log.warn(`${requestId} ${req.method} ${req.url} -> ${m.status} ${m.code}`);
    }

    const body: ApiError = {
      error: {
        code: m.code,
        message: m.message,
        ...(m.details?.length && { details: m.details }),
        requestId,
      },
    };
    res.setHeader('X-Request-Id', requestId);
    res.status(m.status).json(body);
  }
}
