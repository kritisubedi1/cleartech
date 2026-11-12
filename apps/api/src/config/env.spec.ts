import { EnvSchema } from './env.js';

const base = { DATABASE_URL: 'postgresql://test:test@localhost/test', ADMIN_TOKEN: 'test-admin' };
// secrets needed when real APIs are on
const strong = { AUTH_SECRET: 'a'.repeat(64), ADMIN_TOKEN: 'b'.repeat(48) };

describe('independent transcription and grading modes', () => {
  it('keeps the original all-fake configuration compatible', () => {
    const e = EnvSchema.parse({ ...base, USE_FAKE_PROVIDERS: 'true' });
    expect(e.USE_FAKE_TRANSCRIPTION).toBe(true);
    expect(e.USE_FAKE_GRADING).toBe(true);
  });

  it('accepts real transcription with just an AssemblyAI key', () => {
    const e = EnvSchema.parse({
      ...base,
      ...strong,
      USE_FAKE_PROVIDERS: 'true',
      USE_FAKE_TRANSCRIPTION: 'false',
      USE_FAKE_GRADING: 'true',
      ASSEMBLYAI_API_KEY: 'test-key',
    });
    expect(e.USE_FAKE_TRANSCRIPTION).toBe(false);
    expect(e.USE_FAKE_GRADING).toBe(true);
    expect(e.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it('requires AssemblyAI credentials only when real transcription is selected', () => {
    const result = EnvSchema.safeParse({
      ...base,
      ...strong,
      USE_FAKE_PROVIDERS: 'true',
      USE_FAKE_TRANSCRIPTION: 'false',
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.map((i) => i.message)).toEqual([
        'ASSEMBLYAI_API_KEY required for real transcription',
      ]);
  });

  it('supports real grading with fake transcription independently', () => {
    const e = EnvSchema.parse({
      ...base,
      ...strong,
      USE_FAKE_PROVIDERS: 'true',
      USE_FAKE_GRADING: 'false',
      ANTHROPIC_API_KEY: 'test-key',
    });
    expect(e.USE_FAKE_TRANSCRIPTION).toBe(true);
    expect(e.USE_FAKE_GRADING).toBe(false);
  });

  it('still requires both keys when the original switch selects both real services', () => {
    const result = EnvSchema.safeParse({ ...base, ...strong, USE_FAKE_PROVIDERS: 'false' });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues).toHaveLength(2);
  });

  it('needs real secrets when real APIs are on', () => {
    const result = EnvSchema.safeParse({
      ...base,
      ADMIN_TOKEN: 'change-me',
      USE_FAKE_PROVIDERS: 'false',
      ASSEMBLYAI_API_KEY: 'test-key',
      ANTHROPIC_API_KEY: 'test-key',
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.map((i) => i.message.split(' ')[0])).toEqual([
        'AUTH_SECRET',
        'ADMIN_TOKEN',
      ]);
  });

  it('works with strong secrets, and fake mode still works without them', () => {
    expect(
      EnvSchema.safeParse({
        ...base,
        ...strong,
        USE_FAKE_PROVIDERS: 'false',
        ASSEMBLYAI_API_KEY: 'test-key',
        ANTHROPIC_API_KEY: 'test-key',
      }).success,
    ).toBe(true);
    expect(EnvSchema.safeParse({ ...base, USE_FAKE_PROVIDERS: 'true' }).success).toBe(true);
  });

  it('rejects a misspelled override instead of accidentally enabling a paid provider', () => {
    expect(
      EnvSchema.safeParse({ ...base, USE_FAKE_PROVIDERS: 'true', USE_FAKE_TRANSCRIPTION: 'flase' })
        .success,
    ).toBe(false);
  });
});

describe('login code email (MAIL_TRANSPORT)', () => {
  // fake providers, so only the email settings are checked here
  const fake = { ...base, USE_FAKE_PROVIDERS: 'true' };

  it('defaults to console so local setup needs no email account', () => {
    expect(EnvSchema.parse(fake).MAIL_TRANSPORT).toBe('console');
  });

  it('requires the SMTP settings when smtp is chosen', () => {
    const result = EnvSchema.safeParse({ ...fake, MAIL_TRANSPORT: 'smtp', SMTP_HOST: 'smtp.gmail.com' });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.map((i) => i.message)).toEqual([
        'SMTP_USER required when MAIL_TRANSPORT=smtp',
        'SMTP_PASS required when MAIL_TRANSPORT=smtp',
        'MAIL_FROM required when MAIL_TRANSPORT=smtp',
      ]);
  });

  it('accepts a full smtp setup with port 587 by default', () => {
    const e = EnvSchema.parse({
      ...fake,
      MAIL_TRANSPORT: 'smtp',
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_USER: 'team@gmail.com',
      SMTP_PASS: 'app-password',
      MAIL_FROM: 'ClearTech <team@gmail.com>',
    });
    expect(e.SMTP_PORT).toBe(587);
  });
});
