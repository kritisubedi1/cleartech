import { Body, Controller, Get, Module, NotFoundException, Post } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  ApiErrorSchema,
  StartSessionRequestSchema,
  type StartSessionRequest,
} from '@cleartech/shared';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { ApiException } from './api-exception.js';
import { ZodValidationPipe } from './zod-validation.pipe.js';

@Controller('t')
class TestController {
  @Post('validate')
  validate(@Body(new ZodValidationPipe(StartSessionRequestSchema)) body: StartSessionRequest) {
    return body;
  }
  @Get('missing')
  missing() {
    throw new NotFoundException('Nothing here');
  }
  @Get('domain')
  domain() {
    throw new ApiException(409, 'REPORT_NOT_READY', 'Not ready');
  }
  @Get('crash')
  crash() {
    throw new Error('secret internal detail');
  }
}

@Module({
  controllers: [TestController],
  providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
class TestModule {}

describe('error format over HTTP', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [TestModule] }).compile();
    app = mod.createNestApplication({ logger: false });
    await app.init();
  });
  afterAll(async () => app?.close());

  const expectError = (res: request.Response, status: number, code: string) => {
    expect(res.status).toBe(status);
    const body = ApiErrorSchema.parse(res.body);
    expect(body.error.code).toBe(code);
    expect(res.headers['x-request-id']).toBe(body.error.requestId);
    return body;
  };

  it('validation errors list each bad field', async () => {
    const res = await request(app.getHttpServer())
      .post('/t/validate')
      .send({ participantCode: 'x' });
    const body = expectError(res, 400, 'VALIDATION_FAILED');
    expect(body.error.details?.map((d) => d.path).sort()).toEqual(['participantCode', 'track']);
  });

  it('broken JSON is a 400, not a server crash', async () => {
    const res = await request(app.getHttpServer())
      .post('/t/validate')
      .set('Content-Type', 'application/json')
      .send('{"participantCode": ');
    expectError(res, 400, 'BAD_REQUEST');
  });

  it('unknown routes use the same shape', async () => {
    expectError(await request(app.getHttpServer()).get('/does-not-exist'), 404, 'NOT_FOUND');
  });

  it('plain Nest exceptions keep their message', async () => {
    const body = expectError(
      await request(app.getHttpServer()).get('/t/missing'),
      404,
      'NOT_FOUND',
    );
    expect(body.error.message).toBe('Nothing here');
  });

  it('domain codes pass through', async () => {
    expectError(await request(app.getHttpServer()).get('/t/domain'), 409, 'REPORT_NOT_READY');
  });

  it('crashes return 500 without internal details', async () => {
    const body = expectError(
      await request(app.getHttpServer()).get('/t/crash'),
      500,
      'INTERNAL_ERROR',
    );
    expect(JSON.stringify(body)).not.toContain('secret');
  });
});
