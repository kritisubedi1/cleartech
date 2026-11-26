# ClearTech API Contract

This is the agreed contract between the web app and the API. The request and response types live in
`packages/shared` (`contracts.ts`, `errors.ts`) and are imported by **both** apps, so a change to a type
here must be made there first.

- Base URL (local): `http://localhost:3000`
- Bodies are JSON unless stated otherwise. Dates are ISO 8601 strings in UTC.
- Every request body and query string is validated against its schema in `packages/shared`.
- Student endpoints (questions, sessions, answers) need a login: the `ct_session` cookie set by
  `POST /auth/verify-code`. The web app sends it with `credentials: 'include'`.
- Evaluator endpoints (`/grader/*`) use the same login cookie, but the account must have the
  GRADER (or ADMIN) role. Add an evaluator with `npm run grader:add -- someone@mun.ca "Grader A"`.
- Admin (export and recovery) endpoints need `Authorization: Bearer <ADMIN_TOKEN>`.

## Status codes we use

| Status | Meaning in ClearTech |
|---|---|
| `200` / `201` | Success (`201` for every `POST`) |
| `400` | **Validation:** the request is malformed or a field is invalid |
| `401` | **Not logged in:** no valid login session (or wrong admin token) |
| `403` | **Not allowed:** consent not accepted yet (`CONSENT_REQUIRED`), or the record belongs to someone else (CT-08) |
| `404` | The record or route does not exist |
| `409` | **Not ready / wrong state:** e.g. report requested before processing finished, or upload to an ended session |
| `413` | Upload too large |
| `415` | Upload is not an audio file |
| `500` | Unexpected server error |

## Error format

Every error response, from every endpoint, has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Some fields are missing or invalid",
    "details": [{ "path": "participantCode", "message": "Too small: expected string to have >=3 characters" }],
    "requestId": "3f1c2a9e-6c1b-4f3a-9f0e-2b7d4c1a8e55"
  }
}
```

| Field | Meaning |
|---|---|
| `code` | Stable value from `ERROR_CODES`. The web app branches on this, never on `message`. |
| `message` | Plain-language sentence for people. Wording may change. |
| `details` | Optional. One entry per invalid field, with a dotted `path` (e.g. `scores.0.pointsAwarded`). |
| `requestId` | Same value as the `X-Request-Id` response header and the API log line. Send it in a bug report. |

A client may send its own `X-Request-Id` (letters, digits, `-`, `_`, up to 64 characters) to correlate its logs;
otherwise the API generates one. Error responses never contain stack traces, database errors or messages from
AssemblyAI or Anthropic. Those go to the API log only, under the same `requestId`.

### Error codes

| Code | Status | When |
|---|---|---|
| `BAD_REQUEST` | 400 | Malformed request with no more specific code |
| `VALIDATION_FAILED` | 400 | Body or query failed schema validation; see `details` |
| `AUDIO_REQUIRED` | 400 | Answer upload had no `audio` file |
| `AUDIO_EMPTY` | 400 | Recording is empty or too short to be real audio |
| `AUDIO_INVALID` | 400 | File says it's audio but the contents are broken or not audio |
| `RUBRIC_MISMATCH` | 400 | Human grade does not score exactly the answer's rubric criteria; see `details` |
| `INVALID_LOGIN_CODE` | 400 | Login code is wrong, expired, already used, or locked after too many tries |
| `CONSENT_REQUIRED` | 403 | Student has not accepted the current consent form; send them to the consent page |
| `UNAUTHORIZED` | 401 | Not logged in: missing or wrong credentials (admin token today) |
| `FORBIDDEN` | 403 | Not owner (the session, answer or report belongs to another student), or a student opening an evaluator endpoint |
| `NOT_FOUND` | 404 | Session, answer or other record does not exist |
| `CONFLICT` | 409 | Request clashes with current state (generic) |
| `SESSION_NOT_IN_PROGRESS` | 409 | Uploading to a session that has ended |
| `ALREADY_GRADED` | 409 | This evaluator has already graded the answer (grades are final) |
| `ALREADY_ANSWERED` | 409 | This question already has an answer in this session (double submit). Allowed again only after a `FAILED` answer. |
| `NO_USABLE_RUBRIC` | 409 | The question has no approved rubric |
| `REPORT_NOT_READY` | 409 | Report requested before the answer finished processing. Keep polling the status endpoint. |
| `PAYLOAD_TOO_LARGE` | 413 | Audio file over 25 MB |
| `UNSUPPORTED_AUDIO_TYPE` | 415 | Uploaded file is not one of the allowed audio types |
| `RATE_LIMITED` | 429 | Too many login codes requested or too many attempts |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

In the web app, every failed call throws `ApiRequestError` (`apps/web/src/lib/api.ts`) with `status`, `code`,
`message`, `requestId` and `details`. A network failure uses the extra code `NETWORK_ERROR` with status `0`.

## Endpoints

Type names below (`SessionResponse`, `AnswerReport`, …) are the zod schemas in `packages/shared/src`.
🔒 = needs a student login; returns `401 UNAUTHORIZED` without one.

### Health

| Method | Path | Response | Errors |
|---|---|---|---|
| GET | `/health` | `HealthResponse` `{ status: "ok" }` (checks the database too) | `INTERNAL_ERROR` if the database is down |

### Auth (MUN email login, no passwords)

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| POST | `/auth/request-code` | `RequestCodeRequest` `{ email }` (must end in `@mun.ca`) | `RequestCodeResponse` `{ message, expiresInSec }`. Same answer for every valid MUN email, so it never reveals who has an account. | `VALIDATION_FAILED`, `RATE_LIMITED`, `INTERNAL_ERROR` (503 if the email can't be sent) |
| POST | `/auth/verify-code` | `VerifyCodeRequest` `{ email, code }` | `AuthSessionResponse` `{ accountId, expiresAt }` and sets the `ct_session` cookie | `VALIDATION_FAILED`, `INVALID_LOGIN_CODE`, `RATE_LIMITED` |
| GET | `/auth/me` | — | `AuthSessionResponse` | `UNAUTHORIZED` |
| POST | `/auth/logout` | — | `{ ok: true }` and clears the cookie | — |

Rules:

- Codes are 6 digits, made with `crypto.randomInt`, valid for **10 minutes**, and work **once**. Requesting a new
  code cancels the old one.
- At most **3 codes per email per 15 minutes**, and **5 wrong tries per code** (then the code stops working).
  Each IP address is also limited (20 code requests and 30 code checks per 15 minutes).
- The database stores only keyed hashes (HMAC-SHA256 with `AUTH_SECRET`) of the email and code, and a SHA-256
  hash of the session token. No email addresses or passwords are stored anywhere.
- The session cookie is `HttpOnly`, `SameSite=Lax`, lasts `AUTH_SESSION_HOURS` (default 8), and is `Secure`
  when `COOKIE_SECURE=true`.
- In development (`MAIL_TRANSPORT=console`) the code is printed in the API terminal instead of being emailed.
- Login accounts are kept in their own tables, separate from research data. The only link is
  `login_accounts.userId`, which evaluator screens and exports never read.
- If email sending fails during the pilot, see `docs/login-backup-plan.md`.
- On first login each student automatically gets an anonymous participant code (P01, P02, ...). See
  `docs/data-retention.md` for how login and research data are kept apart and when login data is deleted.

### Participant (logged-in student)

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| GET | `/me` 🔒 | — | `ProfileResponse` `{ role, displayName, participantCode, consentVersion, consentGivenAt, consentRequired }`. Evaluators (`role` GRADER/ADMIN) never need student consent. | `UNAUTHORIZED` |
| POST | `/me/consent` 🔒 | `ConsentRequest` `{ version }` (must equal `CONSENT_VERSION`) | `ProfileResponse` | `UNAUTHORIZED`, `VALIDATION_FAILED` (old version) |
| GET | `/me/progress` 🔒 | — | `ProgressResponse` `{ answers, byTrack, averagePercent, sessions, typicalPace }`: the caller's own finished answers, oldest first, with the technical score as a % and pace kept as a separate field | `UNAUTHORIZED` |

### Questions

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| GET | `/questions?track=DSA` 🔒 | `QuestionListQuery`: `track` optional, one of `DSA`, `COMPLEXITY`, `OOD`, `SYSTEMS` | `QuestionSummary[]` (never includes rubrics or reference answers) | `VALIDATION_FAILED` for an unknown track |

### Sessions

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| POST | `/sessions` 🔒 | `StartSessionRequest` `{ track }` (the participant comes from the login) | `201` `SessionResponse` `{ sessionId, track, questions[] }` | `VALIDATION_FAILED`, `CONSENT_REQUIRED` |
| GET | `/sessions/:id` 🔒 | — | `SessionDetailResponse` `{ sessionId, track, status, startedAt, completedAt, answers[] }` | `NOT_FOUND`, `FORBIDDEN` |
| POST | `/sessions/:id/complete` 🔒 | — | `201` `CompleteSessionResponse` `{ sessionId, status, completedAt }`. Safe to call twice. | `NOT_FOUND`, `FORBIDDEN` |

### Answers

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| POST | `/sessions/:sessionId/questions/:questionId/answers` 🔒 | `multipart/form-data`, field `audio` (webm, ogg, wav, mp3, m4a; max 25 MB) | `201` `AnswerStatusResponse` `{ answerId, status, error }` | `CONSENT_REQUIRED`, `AUDIO_REQUIRED`, `AUDIO_EMPTY`, `AUDIO_INVALID`, `UNSUPPORTED_AUDIO_TYPE`, `PAYLOAD_TOO_LARGE`, `NOT_FOUND`, `FORBIDDEN`, `SESSION_NOT_IN_PROGRESS`, `ALREADY_ANSWERED`, `NO_USABLE_RUBRIC` |
| GET | `/answers/:id/status` 🔒 | — | `AnswerStatusResponse`. `status` moves `UPLOADED → TRANSCRIBING → TRANSCRIBED → SCORING → COMPLETE`, or `FAILED`. When `FAILED`, `error` is a fixed plain-language message ("We could not process this recording…"); the technical cause stays in the database and log. `canRetry` is `true` when the failure was temporary (timeout, service busy, scoring or processing interrupted) and the student can press Try again. | `NOT_FOUND`, `FORBIDDEN` |
| POST | `/answers/:id/retry` 🔒 | — | 202 `AnswerStatusResponse` with `status: "UPLOADED"`. Re-runs the student's own failed answer using the saved recording or transcript. Only allowed when `canRetry` is true. | `NOT_FOUND`, `FORBIDDEN`, `CONFLICT`, `ALREADY_ANSWERED`, `AUDIO_REQUIRED` |
| GET | `/answers/:id/report` 🔒 | — | `AnswerReport` with two independent sections, `content` and `delivery` (which also has `typicalPace`, the delivery rules' range, for the pace gauge) | `NOT_FOUND`, `FORBIDDEN`, `REPORT_NOT_READY` |

Upload returns as soon as the file is stored; processing continues in the background. Poll
`/answers/:id/status` about once a second until `COMPLETE` or `FAILED`, then fetch the report.

Upload rules:

- Students only see their own sessions, answers and reports. Anything else is `FORBIDDEN`.
- Allowed: webm, ogg, mp4/m4a, aac, mp3, wav, up to 25 MB. Under 1 KB counts as empty. We also check the first
  bytes, so a renamed text file gets `AUDIO_INVALID`.
- One answer per question per session. If two uploads come in at once, only one gets saved and the other gets
  `ALREADY_ANSWERED`. Another try is only allowed after a `FAILED` answer.
- Rejected uploads are deleted right away. Audio is also deleted after transcription (on by default, set
  `DELETE_AUDIO_AFTER_TRANSCRIPTION=false` to keep it) and when processing fails. AssemblyAI's hosted copy
  (transcript and uploaded audio) is deleted once our transcript is saved (`DELETE_PROVIDER_TRANSCRIPTS`).

### Interview call (practice only, off unless `INTERVIEW_CALL=true`)

When the switch is off, both routes answer `NOT_FOUND`, before any upload is saved. Nothing here is
stored or graded. See [interview-call.md](interview-call.md).

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| POST | `/answers/:id/follow-up` 🔒 | — | `FollowUpQuestionResponse` `{ question }`: one short spoken follow-up about the student's own graded answer | `NOT_FOUND`, `FORBIDDEN`, `CONSENT_REQUIRED`, `REPORT_NOT_READY`, `RATE_LIMITED`, `INTERNAL_ERROR` |
| POST | `/answers/:id/follow-up/reply` 🔒 | `multipart/form-data`: `audio` and `followUp` (the question that was asked) | `FollowUpReplyResponse` `{ transcript, reaction }`. The audio and AssemblyAI's copy are deleted straight away. | same as above, plus the upload errors |

### Evaluator screen (CT-19: blinded human grading)

Logged in with MUN email + code like students (🔒), and the account must be an evaluator.
The grader is always the logged-in account, never a value in the request. Nothing here returns
the AI score or another evaluator's score.

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| GET | `/grader/queue` 🔒 | — | `GraderQueueResponse` `{ graded, remaining, items[] }`; each item is `{ answerId, participantCode, questionTitle, track, submittedAt }` for a finished answer this evaluator hasn't graded | `UNAUTHORIZED`, `FORBIDDEN` (student account) |
| GET | `/grader/answers/:id` 🔒 | — | `GraderAnswer`: participant code, question (with key terms), transcript, rubric with reference answer, and the shared transcript check if one exists | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND` (missing or not finished), `ALREADY_GRADED` |
| POST | `/grader/answers/:id/grade` 🔒 | `HumanGradeRequest` `{ scores: [{ criterionKey, pointsAwarded (0.5 steps), comment? }], notes? }` | `201` `HumanGradeResponse` `{ id, totalScore }` | `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_FAILED`, `NOT_FOUND`, `RUBRIC_MISMATCH`, `ALREADY_GRADED` |
| POST | `/grader/answers/:id/term-audit` 🔒 | `TermAuditRequest` `{ missedTerms[], notes? }` | `201` `TermAuditResponse` (creates or replaces the answer's transcript check) | `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_FAILED`, `NOT_FOUND` |

### Exports (research data; admin token required)

| Method | Path | Response | Errors |
|---|---|---|---|
| GET | `/admin/export/criterion-scores.csv` | `text/csv`, one row per answer × criterion × rater (`ai`, `grader_1`, `grader_2`, ...). Columns: `answer_id, participant, question_slug, track, rubric_version, criterion_key, max_points, rater, points` | `UNAUTHORIZED` |
| GET | `/admin/export/answers.csv` | `text/csv`, one row per answer. Columns: `answer_id, participant, question_slug, track, rubric_version, max_score, ai_model, prompt_version, ai_total, human_grades, human_1, human_1_total, human_2, human_2_total`, the delivery metrics, and `terms_checked, terms_expected, terms_missed, missed_terms` | `UNAUTHORIZED` |
| GET | `/admin/export/delivery.csv` | `text/csv`, one row per answer. Columns: `answer_id, question_slug, track, rules_version, wpm, filler_count, filler_per_min, pause_count, long_pause_count, mean_pause_ms, speaking_time_ms` | `UNAUTHORIZED` |

### Admin console (logged-in ADMIN account only, read only)

Logged in with MUN email + code (🔒), and the account role must be `ADMIN`. Graders get
`FORBIDDEN` because these screens show AI scores. Participants appear by code only; grader rows
carry counts, never the marks they gave.

| Method | Path | Response | Errors |
|---|---|---|---|
| GET | `/results/summary` 🔒 | `ResultsSummary`: AI vs human agreement, only for answers with two human grades | `UNAUTHORIZED`, `FORBIDDEN` |
| GET | `/console/overview` 🔒 | `ConsoleOverview`: participant, round and answer counts, answers by status, grading split (0/1/2 grades) and per-grader progress, answers per day (14 days), latest failed and latest answers | `UNAUTHORIZED`, `FORBIDDEN` |
| GET | `/console/participants` 🔒 | `ConsoleParticipant[]`: code, consent, joined, last active, rounds, answers, failed answers, topics | `UNAUTHORIZED`, `FORBIDDEN` |
| GET | `/console/questions` 🔒 | `ConsoleQuestion[]`: question, topic, level, time limit, latest rubric version and status, max score, criteria, answers | `UNAUTHORIZED`, `FORBIDDEN` |
| GET | `/console/export/{criterion-scores,answers,delivery}.csv` 🔒 | Same CSVs as `/admin/export/*`, checked for personal data before sending | `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT` (personal data found) |

## Changing the contract

1. Change the schema in `packages/shared` first, then run `npm run build:shared`.
2. Update the API and the web app in the same pull request.
3. Add a new error code to `ERROR_CODES` rather than reusing one with a different meaning.
4. Update this document.

## CT-09 administrator recovery

All endpoints below use `Authorization: Bearer <ADMIN_TOKEN>`.

| Method | Endpoint                    | Result                                                           |
| ------ | --------------------------- | ---------------------------------------------------------------- |
| GET    | `/admin/answers/:id/status` | Status, safe error/code, provider job ID, model and audio expiry |
| POST   | `/admin/answers/:id/retry`  | 202 `{ answerId, status: "UPLOADED", error: null, canRetry: false }` |

Admins can retry any failed answer; students can only retry temporary failures (see `canRetry`).
Both use the same checks. Retry returns 401 without valid admin credentials, 404 for an unknown answer, and
409 for a non-failed answer, a superseded attempt or unavailable recording/job/
transcript. The API preserves the answer ID and rubric and resumes from available
results. Poll status after 202; it does not mean transcription has already succeeded.
See [architecture](architecture.md#failure-and-administrator-recovery).
