import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';

// Works from src/config and dist/config: apps/api/.env first, then the repo-root .env
loadDotenv({ path: [resolve(import.meta.dirname, '../../.env'), resolve(import.meta.dirname, '../../../../.env')], quiet: true });
import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const EnvSchema = z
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
    ADMIN_TOKEN: z.string().min(8),
    USE_FAKE_PROVIDERS: bool,
    ALLOW_UNLOCKED_RUBRICS: bool,
    ASSEMBLYAI_API_KEY: z.string().optional(),
    ANTHROPIC_API_KEY: z.string().optional(),
    ANTHROPIC_MODEL: z.string().default('claude-sonnet-5'),
    GRADER_PROMPT_VERSION: z.string().default('v1'),
    // Login (CT-06)
    AUTH_SECRET: z.string().optional(),
    AUTH_SESSION_HOURS: z.coerce.number().positive().default(8),
    COOKIE_SECURE: bool,
    MAIL_TRANSPORT: z.enum(['console']).default('console'),
  })
  .superRefine((e, ctx) => {
    if (e.NODE_ENV === 'production' && (!e.AUTH_SECRET || e.AUTH_SECRET.length < 32))
      ctx.addIssue({ code: 'custom', message: 'AUTH_SECRET (32+ characters) is required in production' });
    if (!e.USE_FAKE_PROVIDERS) {
      if (!e.ASSEMBLYAI_API_KEY)
        ctx.addIssue({ code: 'custom', message: 'ASSEMBLYAI_API_KEY required when USE_FAKE_PROVIDERS=false' });
      if (!e.ANTHROPIC_API_KEY)
        ctx.addIssue({ code: 'custom', message: 'ANTHROPIC_API_KEY required when USE_FAKE_PROVIDERS=false' });
    }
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
      const msg = parsed.error.issues.map((i) => `  - ${i.path.join('.') || 'env'}: ${i.message}`).join('\n');
      throw new Error(`Invalid environment configuration:\n${msg}\nSee .env.example`);
    }
    cached = parsed.data;
  }
  return cached;
}
