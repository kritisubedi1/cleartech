import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';

// Works from src/config and dist/config: apps/api/.env first, then the repo-root .env
loadDotenv({
  path: [
    resolve(import.meta.dirname, '../../.env'),
    resolve(import.meta.dirname, '../../../../.env'),
  ],
  quiet: true,
});
import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const optionalBool = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === 'true' || v === '1'));

export const EnvSchema = z
  .object({
    NODE_ENV: z.string().default('development'),
    PORT: z.coerce.number().default(3000),
    DATABASE_URL: z.string().min(1),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    AUDIO_STORAGE_DIR: z.string().default('./storage/audio'),
    // on by default so we don't keep audio by mistake
    DELETE_AUDIO_AFTER_TRANSCRIPTION: z
      .string()
      .optional()
      .transform((v) => v === undefined || v === 'true' || v === '1'),
    // also on by default: remove the provider's hosted transcript and uploaded audio once saved
    DELETE_PROVIDER_TRANSCRIPTS: z
      .string()
      .optional()
      .transform((v) => v === undefined || v === 'true' || v === '1'),
    ADMIN_TOKEN: z.string().min(8),
    USE_FAKE_PROVIDERS: bool,
    // when these two aren't set they follow USE_FAKE_PROVIDERS, so older .env files still work
    USE_FAKE_TRANSCRIPTION: optionalBool,
    USE_FAKE_GRADING: optionalBool,
    ALLOW_UNLOCKED_RUBRICS: bool,
    ASSEMBLYAI_API_KEY: z.string().optional(),
    ASSEMBLYAI_SPEECH_MODEL: z
      .enum(['universal-3-5-pro', 'universal-2'])
      .default('universal-3-5-pro'),
    TRANSCRIPTION_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().max(300000).default(60000),
    TRANSCRIPTION_TIMEOUT_MS: z.coerce.number().int().positive().max(3600000).default(600000),
    TRANSCRIPTION_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(3),
    TRANSCRIPTION_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(3000),
    FAILED_AUDIO_RETENTION_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    ANTHROPIC_API_KEY: z.string().optional(),
    ANTHROPIC_MODEL: z.string().default('claude-sonnet-5-5'),
    GRADER_PROMPT_VERSION: z.string().default('v2'),
    // practice "interview call" with AI follow-up questions. Off during the pilot.
    INTERVIEW_CALL: bool,
    // Login (CT-06)
    AUTH_SECRET: z.string().optional(),
    AUTH_SESSION_HOURS: z.coerce.number().positive().default(8),
    COOKIE_SECURE: bool,
    // console = code only in the API terminal; smtp = also emailed (pilot)
    MAIL_TRANSPORT: z.enum(['console', 'smtp']).default('console'),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().optional(),
  })
  .transform((e) => ({
    ...e,
    USE_FAKE_TRANSCRIPTION: e.USE_FAKE_TRANSCRIPTION ?? e.USE_FAKE_PROVIDERS,
    USE_FAKE_GRADING: e.USE_FAKE_GRADING ?? e.USE_FAKE_PROVIDERS,
  }))
  .superRefine((e, ctx) => {
    // with real APIs on (like in the pilot) we handle real data, so no dev defaults
    const realData =
      e.NODE_ENV === 'production' || !e.USE_FAKE_TRANSCRIPTION || !e.USE_FAKE_GRADING;
    if (realData && (!e.AUTH_SECRET || e.AUTH_SECRET.length < 32))
      ctx.addIssue({
        code: 'custom',
        message:
          'AUTH_SECRET must be at least 32 characters when real APIs are on. Make one with: openssl rand -hex 32',
      });
    if (realData && (e.ADMIN_TOKEN.length < 24 || e.ADMIN_TOKEN === 'change-me'))
      ctx.addIssue({
        code: 'custom',
        message:
          'ADMIN_TOKEN must be at least 24 random characters when real APIs are on. Make one with: openssl rand -hex 24',
      });
    if (!e.USE_FAKE_TRANSCRIPTION && !e.ASSEMBLYAI_API_KEY?.trim())
      ctx.addIssue({
        code: 'custom',
        message: 'ASSEMBLYAI_API_KEY required for real transcription',
      });
    if (e.MAIL_TRANSPORT === 'smtp')
      for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'] as const)
        if (!e[key]?.trim())
          ctx.addIssue({ code: 'custom', message: `${key} required when MAIL_TRANSPORT=smtp` });
    if (!e.USE_FAKE_GRADING && !e.ANTHROPIC_API_KEY?.trim())
      ctx.addIssue({
        code: 'custom',
        message: 'ANTHROPIC_API_KEY required for real grading',
      });
  });

export type Env = z.infer<typeof EnvSchema>;

// Only used when AUTH_SECRET is not set outside production, so local setup keeps working.
const DEV_AUTH_SECRET = 'cleartech-dev-only-secret-do-not-use-in-production';

export function authSecret(): string {
  return env().AUTH_SECRET || DEV_AUTH_SECRET;
}

let cached: Env | undefined;
/** Validated environment. Fails fast at boot with a readable message. */
export function env(): Env {
  if (!cached) {
    const parsed = EnvSchema.safeParse(process.env);
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((i) => `  - ${i.path.join('.') || 'env'}: ${i.message}`)
        .join('\n');
      throw new Error(`Invalid environment configuration:\n${msg}\nSee .env.example`);
    }
    cached = parsed.data;
  }
  return cached;
}
