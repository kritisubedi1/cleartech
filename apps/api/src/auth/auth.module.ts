import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { ConsoleMailer, MAILER } from './mailer.js';
import { SessionGuard } from './session.guard.js';

// Global so any module can use @UseGuards(SessionGuard) without importing this one.
@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionGuard, { provide: MAILER, useClass: ConsoleMailer }],
  exports: [AuthService, SessionGuard],
})
export class AuthModule {}
