import { MunEmailSchema } from '@cleartech/shared';
import {
  codeMatches,
  generateCode,
  hashCode,
  hashEmail,
  hashToken,
  newSessionToken,
} from './auth-crypto.js';
import { maskEmail } from './mailer.js';

const SECRET = 'test-secret-test-secret-test-secret';

describe('auth crypto', () => {
  it('codes are always 6 digits', () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it('hashes emails the same way regardless of case and spaces', () => {
    expect(hashEmail(SECRET, ' Kritis@MUN.ca ')).toBe(hashEmail(SECRET, 'kritis@mun.ca'));
    expect(hashEmail(SECRET, 'kritis@mun.ca')).not.toContain('kritis');
  });

  it('a code only matches the email it was created for', () => {
    const a = hashEmail(SECRET, 'a@mun.ca');
    const b = hashEmail(SECRET, 'b@mun.ca');
    const stored = hashCode(SECRET, a, '123456');
    expect(codeMatches(SECRET, a, '123456', stored)).toBe(true);
    expect(codeMatches(SECRET, a, '654321', stored)).toBe(false);
    expect(codeMatches(SECRET, b, '123456', stored)).toBe(false);
  });

  it('session tokens are random and stored only as a hash', () => {
    const t = newSessionToken();
    expect(t).not.toBe(newSessionToken());
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('maskEmail', () => {
  it('hides most of the address', () => {
    expect(maskEmail('kritis@mun.ca')).toBe('kr****@mun.ca');
    expect(maskEmail('ab@mun.ca')).toBe('ab*@mun.ca');
  });
});

describe('MUN email rule', () => {
  it.each(['kritis@mun.ca', ' KRITIS@MUN.CA '])('accepts %s', (e) => {
    expect(MunEmailSchema.safeParse(e).success).toBe(true);
  });
  it.each(['kritis@gmail.com', 'kritis@mun.ca.evil.com', 'kritis@cs.mun.ca', 'mun.ca', '@mun.ca'])(
    'rejects %s',
    (e) => {
      expect(MunEmailSchema.safeParse(e).success).toBe(false);
    },
  );
});
