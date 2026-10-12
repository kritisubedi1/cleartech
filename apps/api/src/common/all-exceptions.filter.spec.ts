import {
  ConflictException,
  NotFoundException,
  PayloadTooLargeException,
  type ArgumentsHost,
} from '@nestjs/common';
import { ApiErrorSchema, VerifyCodeRequestSchema } from '@cleartech/shared';
import { AllExceptionsFilter, mapException } from './all-exceptions.filter.js';
import { ApiException } from './api-exception.js';
import { ZodValidationPipe } from './zod-validation.pipe.js';

// fake req/res, returns what the filter sent
function run(exception: unknown, headers: Record<string, string> = {}) {
  const sent: { status?: number; body?: unknown; headers: Record<string, string> } = {
    headers: {},
  };
  const res = {
    setHeader: (k: string, v: string) => (sent.headers[k] = v),
    status: (n: number) => ((sent.status = n), { json: (b: unknown) => (sent.body = b) }),
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ method: 'GET', url: '/x', headers }),
      getResponse: () => res,
    }),
  } as unknown as ArgumentsHost;
  new AllExceptionsFilter().catch(exception, host);
  return sent;
}

describe('AllExceptionsFilter', () => {
  it('keeps the specific code of an ApiException', () => {
    const out = run(new ApiException(409, 'REPORT_NOT_READY', 'not yet'));
    expect(out.status).toBe(409);
    expect(ApiErrorSchema.parse(out.body).error).toMatchObject({
      code: 'REPORT_NOT_READY',
      message: 'not yet',
    });
  });

  it('gives plain Nest exceptions a default code from their status', () => {
    expect(mapException(new NotFoundException()).code).toBe('NOT_FOUND');
    expect(mapException(new ConflictException('busy'))).toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'busy',
    });
    expect(mapException(new PayloadTooLargeException()).code).toBe('PAYLOAD_TOO_LARGE');
    expect(mapException(new PayloadTooLargeException('File too large')).message).toMatch(/25 MB/);
  });

  it('maps Prisma "record not found" to 404 instead of 500', () => {
    expect(mapException(Object.assign(new Error('x'), { code: 'P2025' }))).toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });

  it('hides internal error messages from the client', () => {
    const out = run(new Error('database password is wrong'));
    expect(out.status).toBe(500);
    const body = ApiErrorSchema.parse(out.body);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(body.error.message).not.toContain('password');
  });

  it('echoes a safe incoming X-Request-Id and sets the header', () => {
    const out = run(new NotFoundException(), { 'x-request-id': 'abc-123' });
    expect(out.headers['X-Request-Id']).toBe('abc-123');
    expect(ApiErrorSchema.parse(out.body).error.requestId).toBe('abc-123');
  });

  it('ignores an unsafe incoming request id and generates one', () => {
    const out = run(new NotFoundException(), { 'x-request-id': '<script>' });
    expect(out.headers['X-Request-Id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('ZodValidationPipe', () => {
  it('reports each invalid field with its path', () => {
    const pipe = new ZodValidationPipe(VerifyCodeRequestSchema);
    try {
      pipe.transform({ email: 'someone@gmail.com', code: '12' });
      expect.unreachable();
    } catch (e) {
      const m = mapException(e);
      expect(m).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
      expect(m.details?.map((d) => d.path).sort()).toEqual(['code', 'email']);
    }
  });

  it('passes valid input through', () => {
    const pipe = new ZodValidationPipe(VerifyCodeRequestSchema);
    expect(pipe.transform({ email: ' A@MUN.ca ', code: '123456' })).toEqual({
      email: 'a@mun.ca',
      code: '123456',
    });
  });
});
