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
