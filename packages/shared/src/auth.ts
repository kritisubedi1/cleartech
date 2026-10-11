import { z } from 'zod';

// Login is MUN-only (CT-06). Emails are trimmed and lowercased before checking.
export const MUN_EMAIL_DOMAIN = 'mun.ca';
export const LOGIN_CODE_LENGTH = 6;

export const MunEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(/^[^\s@]+@mun\.ca$/, 'Use your @mun.ca email address');

// POST /auth/request-code
export const RequestCodeRequestSchema = z.object({ email: MunEmailSchema });
export type RequestCodeRequest = z.infer<typeof RequestCodeRequestSchema>;

// Same answer for every valid MUN email, so it never reveals who has an account.
export const RequestCodeResponseSchema = z.object({
  message: z.string(),
  expiresInSec: z.number().int(),
});
export type RequestCodeResponse = z.infer<typeof RequestCodeResponseSchema>;

// POST /auth/verify-code
export const VerifyCodeRequestSchema = z.object({
  email: MunEmailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'The code is 6 digits'),
});
export type VerifyCodeRequest = z.infer<typeof VerifyCodeRequestSchema>;

// GET /auth/me and POST /auth/verify-code
export const AuthSessionResponseSchema = z.object({
  accountId: z.string(),
  expiresAt: z.string(),
});
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;
