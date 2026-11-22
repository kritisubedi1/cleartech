# ClearTech Architecture

This document gives an overview of the main parts of ClearTech and how data moves through the system.

## System Overview

```mermaid
flowchart LR
  subgraph Browser[React Web App]
    R[Audio Recorder] --> U[Upload Answer]
    P[Results Page]
    G[Human Grading Page]
  end

  U --> A[NestJS API]
  A --> DB[(PostgreSQL)]
  A --> T[Transcription]

  T --> C[Technical Grading]
  T --> D[Delivery Analysis]

  C --> DB
  D --> DB

  P --> A
  G --> A
```

The frontend is built with React and communicates with the NestJS backend through API requests.

PostgreSQL is used to store application data such as sessions, answers, transcripts, grading results, and delivery metrics.

## Answer Processing

When a student answers an interview question, the application follows these main steps.

### 1. Start a Session

The frontend creates a session for the participant and selected technical track.

The available tracks are:

- Data Structures and Algorithms
- Complexity Analysis
- Object-Oriented Design
- Systems Basics

### 2. Record and Upload an Answer

The student records an answer using the browser microphone.

The recording is uploaded to the backend and connected to the current session and question.

### 3. Convert Speech to Text

The transcription module converts the recorded audio into text.

During local development, a fake transcription provider can be used so that the application can be tested without making external API calls.

The real application is configured to use AssemblyAI for speech-to-text.

### 4. Technical Grading

The transcript is passed to the technical grading pipeline.

Before grading, recognized filler words such as `um` and `uh` are removed from the transcript.

The grader receives:

- the interview question
- the question-specific rubric
- the transcript

The technical grading pipeline evaluates each rubric criterion separately.

Anthropic Claude is configured as the real grading provider. A fake grader is used during local development.

### 5. Delivery Analysis

Delivery analysis is handled separately from technical grading.

It uses the transcription information to calculate speaking observations such as:

- speaking pace
- filler words
- pauses
- long pauses

These observations do not change the student's technical correctness score.

### 6. Store the Results

The technical grading result and delivery information are stored separately in PostgreSQL.

This separation is important because the main idea of ClearTech is to evaluate technical knowledge independently from speaking delivery.

### 7. Display the Report

After processing is complete, the frontend retrieves the result from the API and displays the technical and delivery feedback to the user.

## Backend Structure

The main backend modules are located in `apps/api/src`.

```text
auth/                 Email login codes, sessions and roles
participants/         Consent and anonymous participant codes
sessions/             Session management
questions/            Interview questions
answers/              Student answers and uploads
transcription/        Speech-to-text providers
content-grading/      Technical answer grading
delivery/             Speaking delivery calculations
human-grading/        Human evaluation used for comparison
pipeline/             Coordinates answer processing
prisma/               Database access
common/               Shared bits (errors, rate limits, security headers)
config/               Checks the .env settings at startup
health/               /health endpoint used by the smoke test
```

## Login and Roles

Students log in with a 6-digit code that's emailed to their @mun.ca address. The code is also
printed in the API terminal in case the email doesn't arrive. We never store the email, the code or
the login session as plain text, only as hashes made with `AUTH_SECRET`, and the session is kept in
an httpOnly cookie.

The first time a student accepts the consent form they get a participant code (P03, P04 and so on),
and everything they do is saved under that code. The only thing that connects a code to a login is
`login_accounts.userId`, and we delete that after the study (see
[data-retention.md](data-retention.md)).

There are three roles:

- PARTICIPANT: can only see their own sessions, answers and reports. Checked by `SessionGuard`,
  `ConsentGuard` and an owner check on each record.
- GRADER: can open the blind grading queue. The AI scores are never sent to graders. Checked by
  `GraderGuard`.
- ADMIN: can do everything a grader can, plus the `/console` and `/results` pages. Checked by
  `ResultsGuard`, which turns graders away so they can't see AI scores.

We add graders and admins with `npm run grader:add` and `npm run admin:add`. The admin recovery
endpoints, like retrying a failed answer, don't use a login. They need
`Authorization: Bearer <ADMIN_TOKEN>` instead (`AdminGuard`).

## Web App

The web app lives in `apps/web/src`, and all the routes are set up in `main.tsx`:

- public: `/welcome`, `/login`, `/how-scoring-works`, `/your-data`
- students: `/consent`, `/` (home), `/setup` (mic check), `/session/:id`, `/session/:id/summary`,
  `/report/:answerId`
- graders: `/grader`, `/grader/:answerId`
- admin: `/admin`, `/admin/participants`, `/admin/questions`, `/admin/exports`, `/results`

The API and the web app use the same zod schemas from `packages/shared`, so both sides check the
data the same way. The Playwright tests check their fake responses against these schemas too (see
[testing.md](testing.md)).

The diagrams are in [diagrams/](diagrams): `architecture.png` and a C4 version,
`architecture-c4.png`, with the PlantUML files next to them. Our design decisions are written up in
[decisions/](decisions).

## Keeping the Two Evaluations Separate

One of the main design decisions in ClearTech is keeping technical grading and delivery analysis independent.

The content grading module uses the transcript and question rubric to determine technical correctness.

The delivery module analyzes speaking behaviour separately.

The content grading service does not use delivery metrics when calculating the technical score.

This separation also makes it possible to compare ClearTech's technical grading with human grading during the project evaluation.

## Question Rubrics

Each interview question has its own rubric.

A rubric contains criteria describing the technical ideas expected in a correct answer. The technical grader evaluates the student's answer against these criteria.

Rubrics are versioned so that the rubric associated with an answer can be identified later during analysis.

## Development Providers

ClearTech currently supports development providers and real external providers.

With:

```env
USE_FAKE_PROVIDERS=true
```

the application uses:

```text
Fake transcription
Fake technical grader
```

This allows us to test the complete application flow without using external API credits.

With the fake providers disabled, the application is configured to use:

```text
AssemblyAI       Speech-to-text
Anthropic Claude Technical grading
```

The real external-provider integration is tested separately.

The original `USE_FAKE_PROVIDERS` switch remains the default for both services.
Optional `USE_FAKE_TRANSCRIPTION` and `USE_FAKE_GRADING` overrides select each
service independently. Only a service running in real mode requires its API key.
For CT-09 testing with an AssemblyAI key and no Anthropic key, use:

```env
USE_FAKE_PROVIDERS=true
USE_FAKE_TRANSCRIPTION=false
USE_FAKE_GRADING=true
```

Restart the API after configuration changes. Its startup message identifies each
provider. New answers use actual AssemblyAI transcripts/timestamps and therefore
actual transcript-derived delivery metrics, but technical grades are still from
the fake keyword grader and are not valid evaluations. Existing reports are not
reprocessed when these settings change. Automated e2e tests explicitly force both
services to fake mode, regardless of the developer's local overrides.

## Reliable transcription and recovery (CT-09)

The provider uses AssemblyAI's pre-recorded REST API: upload, submit, persist the
job ID on the answer, then poll that same job. This replaces the SDK's combined
`transcribe` call so HTTP status codes and abort signals remain available.
The installed SDK's pre-recorded methods did not expose per-request cancellation
or structured HTTP status errors when this integration was implemented.

Settings checked against the official docs on 2026-10-13:

- Explicit `speech_models: [ASSEMBLYAI_SPEECH_MODEL]`; default `universal-3-5-pro`,
  with no automatic model fallback. `universal-2` is also configurable.
- English, `disfluencies: true`, `punctuate: true`, `format_text: false`.
- Each question's `keyTerms` goes to `keyterms_prompt`, replacing `word_boost` /
  `boost_param`. Duplicate/empty terms are removed; excessive lists or phrases
  longer than six words fail clearly instead of being silently truncated.
- Word timestamps remain in milliseconds. Text, words and confidence are saved
  together; empty speech or missing/invalid word timings fails rather than
  producing misleading delivery metrics.

Sources: [model selection](https://www.assemblyai.com/docs/pre-recorded-audio/select-the-speech-model),
[transcription parameters](https://www.assemblyai.com/docs/pre-recorded-audio/api-reference/transcripts/submit),
[filler words](https://www.assemblyai.com/docs/pre-recorded-audio/include-filler-words).
Parameter support is documented; actual recognition quality still requires the
real recordings below and the separate CT-21 experiment.

### Deadlines and retries

| Configuration                      | Default | Meaning                                              |
| ---------------------------------- | ------- | ---------------------------------------------------- |
| `TRANSCRIPTION_REQUEST_TIMEOUT_MS` | 60000   | One HTTP request, including upload and response body |
| `TRANSCRIPTION_TIMEOUT_MS`         | 600000  | Whole provider call, including retries and polling   |
| `TRANSCRIPTION_MAX_RETRIES`        | 3       | Additional attempts per eligible HTTP operation      |
| `TRANSCRIPTION_POLL_INTERVAL_MS`   | 3000    | Delay between pending job polls                      |
| `FAILED_AUDIO_RETENTION_HOURS`     | 24      | Local failed-recording recovery window               |

Upload and polling retry network failures, timeouts, HTTP 408/429 and
500/502/503/504 with exponential backoff and jitter. `Retry-After` is respected;
the overall deadline still bounds the wait. Invalid credentials and parameters
are not retried. Abort signals stop pending HTTP requests and waits on timeout.

Submission is special: only explicit HTTP 429 rejection is automatically retried.
A lost submission response or HTTP 5xx might already have created a paid job, so
the application reports failure rather than blindly posting another one. An
administrator should inspect provider activity before retrying this case; exactly
once submission cannot be guaranteed when the response containing the ID is lost.

`answers.transcriptionJobId` is saved immediately after submission. A retry resumes
polling that ID even without local audio. A terminal provider error or deleted job
clears it, permitting a subsequent explicit retry to submit the retained recording.
`transcripts.providerJobId`, confidence and words remain part of the final result.
Once the transcript is saved, `ProviderCleanupService` deletes AssemblyAI's hosted copy
(transcript and uploaded audio) and sets `transcripts.providerDeletedAt`. A failed delete
never fails the answer; a background sweep retries pending copies every 10 minutes.
`answers.transcriptionModel` records the submitted model. The answer pins its rubric
as before; retry does not select a newer rubric.

### Failure and administrator recovery

Failures become `FAILED` with a controlled `errorCode` and message. Raw provider
response bodies, audio URLs and credentials are not returned to students or stored
as error text. Students see stage-specific guidance. Their page continues polling
after failure so an administrator's retry can lead to a report; they can also choose
to record again.

Students can also retry a failed answer themselves with `POST /answers/:id/retry`
(CT-17), but only after a temporary failure (`TRANSCRIPTION_TIMEOUT`,
`TRANSCRIPTION_UNAVAILABLE`, `SCORING_FAILED`, `PROCESS_INTERRUPTED`) and only while
the transcript, provider job or unexpired recording is still saved. The status
response's `canRetry` tells the page when to show the **Try again** button. Student
and administrator retries share `AnswerRetryService`, so they go through the same
ownership, session lock and replacement checks described below.

Both endpoints below require the existing `Authorization: Bearer <ADMIN_TOKEN>`:

- `GET /admin/answers/:id/status`: status, safe error, provider job ID, submitted
  model and local audio expiry (no transcript or provider response body).
- `POST /admin/answers/:id/retry`: `202` with the existing answer ID and `UPLOADED`.
  Processing continues asynchronously; poll the status endpoint until terminal.

Only failed answers are eligible. An unknown answer returns 404; a non-failed
answer, newer attempt or missing recovery material returns 409. Upload and retry
lock the same session row in a PostgreSQL transaction. Therefore simultaneous
retries and a replacement upload cannot create two active answers for one question.
Even a newer failed attempt supersedes the older answer for administrator retry.

Recovery reuses a saved transcript and already-completed content/delivery branches.
Both scoring promises must settle before publishing `FAILED`, so retry cannot race
with an earlier scoring branch. A transcription failure retains local audio until
its expiry; retries do not extend that deadline. Successful transcription normally
deletes audio immediately. A failed deletion leaves the DB path and expiry intact
for another cleanup attempt. Cleanup runs at startup and once a minute, only for
terminal answers, under the same session lock. An expired active recording is
cleaned after processing becomes terminal. See [data retention](data-retention.md).

The pilot intentionally supports **one API process**. On startup, unfinished answers
are marked `FAILED / PROCESS_INTERRUPTED` so admins can resume saved provider jobs
or transcripts. Do not run multiple API replicas or rolling overlapping instances:
that would require distributed worker leases / a queue. No automatic API calls are
started by recovery at boot.

### Verification

Run `npm test`, `npm run typecheck`, `npm run build`, and
`npm run test:transcription:e2e`. The latter requires local PostgreSQL credentials
with database-creation permission. It creates a uniquely named disposable database,
applies all migrations, seeds it, runs the existing flow and CT-09 integration tests
sequentially with fake providers, then drops only that test database and its audio.
It never migrates or resets the configured development database and makes no paid
AI calls. Fake audio used by tests is not evidence of real transcription accuracy.

Before using the feature against the development database, stop the API, run
`npm run db:deploy -w @cleartech/api` and `npm run db:generate -w @cleartech/api`,
then restart the API. The migration adds nullable fields and preserves existing data.

Real-provider acceptance is tracked separately in
[transcription acceptance](transcription-acceptance.md): ten real recordings
transcribed successfully and a real failed answer was recovered with the
administrator retry.

## Database

PostgreSQL is used as the main database and Prisma is used to access it from the NestJS backend.

The database stores information including:

- participants
- sessions
- questions
- answers
- transcripts
- rubric versions
- technical grades
- delivery metrics
- human grades

More information about the database structure is available in `docs/database.md`.
