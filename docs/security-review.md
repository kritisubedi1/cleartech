# Security and Privacy Review (CT-24)

Kriti Subedi, October 26, 2026

I went through the API, the web app, the repo history and our packages before the pilot.
Five things needed fixing and they are fixed in this PR. A few small risks are left on
purpose for the pilot, listed at the end.

## What I checked

| Area                              | Result                                                                                                                                                                                                                                                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login and sessions                | OK. Emails and codes are only stored as hashes. A code lasts 10 minutes, stops after 5 wrong tries, and only the newest one works. Requests are limited per email and per IP. The cookie is `httpOnly` and `SameSite=Lax`.                                                                                             |
| Who can open what                 | OK. Student pages need a login, and interviews also need consent. Students can only see their own sessions, answers and reports. Only health and login routes are public.                                                                                                                                              |
| Evaluator and admin pages         | OK. Evaluator pages need the GRADER or ADMIN role. Admin pages and the CSV downloads need the ADMIN role, and graders get turned away. The admin retry endpoints need the admin token. The command-line export reads the database directly, so it only works on the pilot laptop. Exports only have participant codes. |
| Secrets                           | Fixed (1 below). `.env` is ignored by git. I searched all 53 commits and found no real keys or tokens.                                                                                                                                                                                                                 |
| CORS                              | OK. Only our web app can call the API.                                                                                                                                                                                                                                                                                 |
| Uploads                           | OK. One audio file, max 25 MB, file type checked, bad files deleted right away, audio deleted after transcription.                                                                                                                                                                                                     |
| Error messages                    | OK. Users get a simple message and a request ID, details only go in the server log.                                                                                                                                                                                                                                    |
| Logs                              | Fixed (3 below). No names, emails or transcripts in the logs.                                                                                                                                                                                                                                                          |
| Packages (`npm audit --omit=dev`) | Fixed (2 below). Now 0 issues.                                                                                                                                                                                                                                                                                         |
| Committed data                    | OK. No audio, CSV, exports or database files have ever been committed.                                                                                                                                                                                                                                                 |
| Outside services                  | See `docs/data-retention.md`. We delete AssemblyAI's copy after transcription (#69). Anthropic deletes API data within 30 days. Withdrawal uses `npm run privacy:delete-participant` (#67).                                                                                                                            |

## What I fixed

1. **Weak default secrets (high).** If `AUTH_SECRET` was missing, the app used a default
   secret that is public in our repo, and `ADMIN_TOKEN` could stay `change-me`. The pilot
   runs in dev mode with real APIs, so this mattered. Now the API won't start with real
   APIs unless both are strong. Fake mode still works the same for development.
2. **Package issues (medium).** `npm audit` showed 11 issues (10 high). I updated the
   packages to safe versions in the same major version and forced `multer` 2.5.0, since
   Nest uses an old one. No `--force` was used.
3. **Email in logs (low).** A failed login email could log the address. Now it only logs
   the error type.
4. **Headers (low).** Removed `X-Powered-By` and added a few basic security headers.
5. **Tests used my .env (low).** Unit tests could call the real APIs if your `.env` had real
   keys. Now they always use the fakes.

## Small risks we accept for the pilot

- **Login codes show in the API terminal.** We have no email service yet, so the facilitator
  reads the code out (see `docs/login-backup-plan.md`). Don't save or share the terminal output.
- **One shared admin token.** Fine for a small team. Keep it in `.env` and change it after the pilot.
- **Rate limits are kept in memory.** Fine for one API running on one laptop.
- **`COOKIE_SECURE=false`.** The pilot runs on a local machine over HTTP. Turn it on if we
  ever use HTTPS.

## Before the pilot

- [ ] Set `AUTH_SECRET` once (`openssl rand -hex 32`) before the first student logs in, and
      don't change it during the pilot, or old logins and withdrawals stop working.
- [ ] Set `ADMIN_TOKEN` (`openssl rand -hex 24`).
- [ ] `ALLOW_UNLOCKED_RUBRICS=false`, `DELETE_AUDIO_AFTER_TRANSCRIPTION=true`, `DELETE_PROVIDER_TRANSCRIPTS=true`.
- [ ] Keys only in `.env`. Change the AssemblyAI and Anthropic keys after the pilot.
- [ ] `npm audit --omit=dev` shows 0 before the code freeze.
