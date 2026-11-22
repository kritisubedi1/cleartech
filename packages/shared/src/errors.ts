import { z } from 'zod';

// Error shape used by every endpoint. See docs/api.md.
export const ERROR_CODES = [
  // generic (from HTTP status)
  'BAD_REQUEST',
  'VALIDATION_FAILED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  // ClearTech-specific
  'AUDIO_REQUIRED',
  'AUDIO_EMPTY',
  'AUDIO_INVALID',
  'UNSUPPORTED_AUDIO_TYPE',
  'SESSION_NOT_IN_PROGRESS',
  'ALREADY_ANSWERED',
  'NO_USABLE_RUBRIC',
  'REPORT_NOT_READY',
  'RUBRIC_MISMATCH',
  'INVALID_LOGIN_CODE',
  'CONSENT_REQUIRED',
  'ALREADY_GRADED',
  'OWN_QUESTION',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ErrorDetailSchema = z.object({
  // e.g. "scores.0.pointsAwarded"
  path: z.string(),
  message: z.string(),
});
export type ErrorDetail = z.infer<typeof ErrorDetailSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    details: z.array(ErrorDetailSchema).optional(),
    requestId: z.string(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export function defaultErrorCode(status: number): ErrorCode {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 413:
      return 'PAYLOAD_TOO_LARGE';
    case 422:
      return 'VALIDATION_FAILED';
    case 429:
      return 'RATE_LIMITED';
    default:
      return status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST';
  }
}
