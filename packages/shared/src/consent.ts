import { z } from 'zod';

// bump this when the consent text changes, everyone gets asked again
export const CONSENT_VERSION = '2026-10-v1';

// GET /me
export const ProfileResponseSchema = z.object({
  participantCode: z.string(),
  consentVersion: z.string().nullable(),
  consentGivenAt: z.string().nullable(),
  // true until they accept the current version
  consentRequired: z.boolean(),
});
export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;

// POST /me/consent
export const ConsentRequestSchema = z.object({
  version: z.literal(CONSENT_VERSION, {
    message: 'The consent form has changed. Please reload the page.',
  }),
});
export type ConsentRequest = z.infer<typeof ConsentRequestSchema>;
