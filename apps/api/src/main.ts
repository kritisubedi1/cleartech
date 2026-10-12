import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { env } from './config/env.js';

async function bootstrap() {
  const config = env(); // fail fast on bad configuration
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: config.CORS_ORIGIN.split(','), exposedHeaders: ['X-Request-Id'] });
  app.enableShutdownHooks();
  await app.listen(config.PORT);
  console.log(`ClearTech API on :${config.PORT} (fake providers: ${config.USE_FAKE_PROVIDERS})`);
}
await bootstrap();
