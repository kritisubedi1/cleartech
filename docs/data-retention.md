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

The only link between a login and a participant code is `login_accounts.userId`. Evaluator screens and CSV
exports never read the login tables (there is a test for this in `research-privacy.spec.ts`).

## When login data is deleted

All login data is deleted **within 30 days after the final report is submitted, and no later than
December 31, 2026**. After that, nobody (including the team) can tell which student was which participant code.

Steps (one team member does this and notes the date in the final report):

1. Make sure all CSV exports needed for the report are done.
2. With the database running, run:
   ```bash
   npm run privacy:delete-logins -w @cleartech/api -- --yes
   ```
3. Check the output says the login accounts were deleted and the participants were kept.
4. Write the date in the project log.

If a participant asks to withdraw before this date, the team can find their participant code through their
login and delete that participant's research rows. After the login data is deleted, this is no longer possible,
which is why the consent form says to ask during the session.

## Changing the consent form

The consent wording is in `apps/web/src/pages/ConsentPage.tsx`. If it changes, bump `CONSENT_VERSION` in
`packages/shared/src/consent.ts`. Students who agreed to an older version are asked again before their next
interview. The wording must match what was approved with Dr. Wang.
