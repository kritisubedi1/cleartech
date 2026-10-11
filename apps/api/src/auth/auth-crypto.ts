import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

// Keyed hash, so a leaked database can't be reversed by hashing a list of MUN emails.
export function hashEmail(secret: string, email: string): string {
  return createHmac('sha256', secret).update(`email:${email.trim().toLowerCase()}`).digest('hex');
}

// crypto.randomInt is uniform and unpredictable (Math.random is not).
export function generateCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

// Tied to the email hash so a code can only ever work for the email it was sent to.
export function hashCode(secret: string, emailHash: string, code: string): string {
  return createHmac('sha256', secret).update(`code:${emailHash}:${code}`).digest('hex');
}

export function codeMatches(
  secret: string,
  emailHash: string,
  code: string,
  storedHash: string,
): boolean {
  const a = Buffer.from(hashCode(secret, emailHash, code), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
