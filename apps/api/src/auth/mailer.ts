import { Logger } from '@nestjs/common';

export const MAILER = Symbol('MAILER');

// "kritis@mun.ca" -> "kr****@mun.ca", enough for a facilitator to match it, not the full address
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(local.length - 2, 1))}@${domain}`;
}

export interface Mailer {
  sendLoginCode(to: string, code: string, expiresInMin: number): Promise<void>;
}

// Development only: prints the code in the API terminal instead of emailing it.
export class ConsoleMailer implements Mailer {
  private readonly log = new Logger('LoginCode');

  async sendLoginCode(to: string, code: string, expiresInMin: number): Promise<void> {
    this.log.log(`Login code for ${maskEmail(to)}: ${code} (expires in ${expiresInMin} min)`);
  }
}

/** The one nodemailer method we use, so tests can pass a fake. */
export interface MailTransport {
  sendMail(message: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
}

export function loginCodeEmail(code: string, expiresInMin: number) {
  return {
    subject: `Your ClearTech login code: ${code}`,
    text: [
      `Your ClearTech login code is ${code}.`,
      '',
      `It expires in ${expiresInMin} minutes. If you did not ask for this code, you can ignore this email.`,
      '',
      'ClearTech, ENGI 9837 capstone project, Memorial University',
    ].join('\n'),
  };
}

// Pilot: emails the code to the student's @mun.ca address. The code is also printed in the
// API terminal, so the facilitator can still read it out if the email is slow (login-backup-plan.md).
export class SmtpMailer implements Mailer {
  private readonly log = new Logger('LoginCode');

  constructor(
    private readonly transport: MailTransport,
    private readonly from: string,
  ) {}

  async sendLoginCode(to: string, code: string, expiresInMin: number): Promise<void> {
    this.log.log(`Login code for ${maskEmail(to)}: ${code} (expires in ${expiresInMin} min, also emailed)`);
    await this.transport.sendMail({ from: this.from, to, ...loginCodeEmail(code, expiresInMin) });
  }
}
