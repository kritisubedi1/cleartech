import { Global, Module } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { ConsoleMailer, MAILER, SmtpMailer, type Mailer } from './mailer.js';
import { SessionGuard } from './session.guard.js';

function createMailer(): Mailer {
  const e = env();
  if (e.MAIL_TRANSPORT !== 'smtp') return new ConsoleMailer();
  const transport = nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    secure: e.SMTP_PORT === 465,
    auth: { user: e.SMTP_USER, pass: e.SMTP_PASS },
  });
  return new SmtpMailer(transport, e.MAIL_FROM!);
}

// Global so any module can use @UseGuards(SessionGuard) without importing this one.
@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionGuard, { provide: MAILER, useFactory: createMailer }],
  exports: [AuthService, SessionGuard],
})
export class AuthModule {}
