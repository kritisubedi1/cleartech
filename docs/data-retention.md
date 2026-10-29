# Data Retention

This explains what ClearTech stores about students, where it is kept, and when it is deleted.
Research data and login data are kept in separate tables on purpose (CT-07).

## What we store

| Data | Table | Identifies the student? | Kept until |
|---|---|---|---|
| Hash of the MUN email (never the address itself) | `login_accounts` | Only to someone who already knows the email | Deleted after the study (see below) |
| Hashed login codes | `login_codes` | No | Deleted automatically after 1 day |
| Login sessions (hashed token) | `auth_sessions` | No | Deleted when they expire (8 hours) |
| Participant code, consent version and time | `users` | No, codes like P07 are anonymous | End of project (research data) |
| Transcripts, AI scores, delivery metrics, human grades | research tables | No, linked to the participant code only | End of project (research data) |
| Raw audio | `storage/audio` | Voice | Deleted right after transcription (`DELETE_AUDIO_AFTER_TRANSCRIPTION=true`) |

For CT-09 recovery, a recording whose processing fails before transcription is
saved has a limited recovery window: `FAILED_AUDIO_RETENTION_HOURS` (24 hours by
default) from the first failure. Retrying does not extend this window. The API
checks expired terminal recordings at startup and once a minute; if it is offline,
cleanup resumes when it starts. Active processing finishes before cleanup deletes
its recording. Successful transcription still triggers immediate local deletion;
if deletion fails, the saved path is kept so cleanup can retry. The pilot should
keep `DELETE_AUDIO_AFTER_TRANSCRIPTION=true`; disabling it retains successful audio.

The recovery window must match the agreed consent and study retention policy.

## Third-party processors

The tables above describe ClearTech's own storage. Two outside services also receive data while an
answer is processed:

| Service | What it receives | How long it keeps it |
|---|---|---|
| AssemblyAI (speech-to-text) | The uploaded audio and the transcript it produces | Deleted by ClearTech right after our transcript is saved, using AssemblyAI's [delete transcript API](https://www.assemblyai.com/docs/api-reference/transcripts/delete), which also removes the uploaded audio (`DELETE_PROVIDER_TRANSCRIPTS=true`). If a delete fails, a background job retries every 10 minutes. |
| Anthropic (grading) | The transcript (filler words removed), the question and its rubric | Deleted automatically within 30 days, unless flagged under Anthropic's Usage Policy or required by law ([Anthropic retention policy](https://privacy.claude.com/en/articles/7996866-how-long-does-anthropic-store-my-organizations-data)). |

`transcripts.providerDeletedAt` records when the AssemblyAI copy was deleted; rows where it is empty are still
pending. Anthropic's copy cannot be deleted by us, so it follows Anthropic's policy. Check both policies again
before the pilot, as providers can change them.

The only link between a login and a participant code is `login_accounts.userId`. Evaluator screens and CSV
exports never read the login tables (there is a test for this in `research-privacy.spec.ts`).

## When login data is deleted

All login data is deleted **within 30 days after the final report is submitted, and no later than
December 31, 2026**. After that, nobody (including the team) can tell which student was which participant code.

Steps (one team member does this and notes the date in the final report):

1. Make sure all CSV exports needed for the report are done (see `docs/data-export.md`).
2. With the database running, run:
   ```bash
   npm run privacy:delete-logins -w @cleartech/api -- --yes
   ```
3. Check the output says the login accounts were deleted and the participants were kept.
4. Write the date in the project log.

If a participant asks to withdraw before this date, find their participant code (from the offline session log,
or through their login) and run:

```bash
npm run privacy:delete-participant -w @cleartech/api -- P07          # shows what will be deleted
npm run privacy:delete-participant -w @cleartech/api -- P07 --yes    # deletes it
```

This removes their sessions, answers, audio, transcripts, AI grades, delivery metrics, human grades and login
from ClearTech. It first deletes any AssemblyAI copy that is still pending; if that fails, nothing is deleted
and you can try again later. Anthropic's copy follows Anthropic's policy (see Third-party processors).
Write the date and code in the session log. After the login data is deleted, a participant can no longer be
found by identity, which is why the consent form says to ask during the session.

## Changing the consent form

The consent wording is in `apps/web/src/pages/ConsentPage.tsx`. If it changes, bump `CONSENT_VERSION` in
`packages/shared/src/consent.ts`. Students who agreed to an older version are asked again before their next
interview. The wording must match what was approved with Dr. Wang.
