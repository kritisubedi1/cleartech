import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { securityHeaders } from './common/security-headers.js';
import { env } from './config/env.js';

async function bootstrap() {
  const config = env(); // fail fast on bad configuration
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  // credentials: true lets the browser send the login cookie from the web app
  app.enableCors({
    origin: config.CORS_ORIGIN.split(','),
    credentials: true,
    exposedHeaders: ['X-Request-Id'],
  });
  app.enableShutdownHooks();
  await app.listen(config.PORT);
  console.log(
    `ClearTech API on :${config.PORT} (transcription: ${config.USE_FAKE_TRANSCRIPTION ? 'fake' : 'AssemblyAI'}, grading: ${config.USE_FAKE_GRADING ? 'fake' : 'Claude'})`,
  );
}
await bootstrap();
