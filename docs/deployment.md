# Running ClearTech on the Pilot Machine (CT-27)

This is how we set up the pilot laptop from a clean clone, check it works, and back it up.
Everything runs in Docker: the database, the API and the web app.

The pilot runs on **one laptop** and participants use that laptop. Everything is only
reachable on `localhost`. This is on purpose: browsers only allow the microphone on
`localhost` or `https`, so a participant's own laptop could not record over our network anyway.

## 1. Install

- Docker Desktop (make sure it is running)
- Git and Node 22+ (only for the smoke test and backup commands)

```bash
git clone https://github.com/kritisubedi1/cleartech.git
cd cleartech
npm install
cp .env.example .env
```

## 2. Settings in `.env`

Change these in `.env` before the first start. Never commit `.env`.

| Setting                                   | Pilot value                               | Why                                                                                                                       |
| ----------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`                       | a new random one (`openssl rand -hex 16`) | Not the dev password. Set it **before** the first start; changing it later does not change an existing database.          |
| `AUTH_SECRET`                             | `openssl rand -hex 32`                    | Hashes emails and login codes. Set once and **never change it during the pilot**, or logins and withdrawals stop working. |
| `ADMIN_TOKEN`                             | `openssl rand -hex 24`                    | Admin endpoints and CSV exports.                                                                                          |
| `ASSEMBLYAI_API_KEY`, `ANTHROPIC_API_KEY` | our keys                                  | Real transcription and grading.                                                                                           |
| `USE_FAKE_PROVIDERS`                      | `false`                                   | Use the real APIs.                                                                                                        |
| `ALLOW_UNLOCKED_RUBRICS`                  | `false`                                   | Only locked rubrics in the pilot.                                                                                         |
| `DELETE_AUDIO_AFTER_TRANSCRIPTION`        | `true`                                    |                                                                                                                           |
| `DELETE_PROVIDER_TRANSCRIPTS`             | `true`                                    | Deletes AssemblyAI's copy after transcription.                                                                            |
| `COOKIE_SECURE`                           | `false`                                   | We use plain http on localhost.                                                                                           |
| `CORS_ORIGIN`, `VITE_API_URL`             | keep the defaults                         | `http://localhost:5173` and `http://localhost:3000`.                                                                      |

The API container runs with `NODE_ENV=production`, so it refuses to start if
`AUTH_SECRET` or `ADMIN_TOKEN` are weak. The error message says what to fix.

## 3. Start everything

```bash
docker compose --profile full up -d --build
docker compose ps
```

All three services should show `healthy` after about a minute. The API runs the
database migrations by itself every time it starts.

## 4. Load the questions and add graders

Only needed the first time, or after the question bank changes:

```bash
docker compose exec api npm run db:seed
docker compose exec api npm run grader:add -- someone@mun.ca "Grader A"
```

## 5. Smoke test

```bash
npm run smoke
```

It checks the API and database, the web app, that student and admin pages are protected,
and the security headers. It does not change any data. All five lines should say `PASS`.
Then open http://localhost:5173 and do one practice answer yourself.

## 6. During a session

Login codes are printed in the API log (we have no email service, see
`docs/login-backup-plan.md`):

```bash
docker compose logs -f api | grep "Login code"
```

Don't save, screenshot or share this output.

## 7. Backups

Make a backup by hand:

```bash
npm run db:backup
```

Backups go to `backups/` (ignored by git, only readable by you) and the newest 14 are kept.
They contain research data, so they stay on the pilot laptop only (FileVault on), are never
uploaded or emailed, and are deleted with the rest of the data at the end of the project
(`docs/data-retention.md`). Audio is not backed up because it is deleted after transcription.

**Daily backup at 2 AM.** Run `crontab -e` and add this line (use your own path):

```
0 2 * * * cd /Users/<you>/cleartech && ./scripts/backup-db.sh >> backups/backup.log 2>&1
```

The laptop has to be awake with Docker running. If macOS blocks it, give `cron` Full Disk
Access in System Settings → Privacy & Security. Check `backups/backup.log` the next day.

## 8. Restore

**Test a backup (safe, do this once before the pilot):**

```bash
npm run db:restore -- --test backups/<file>.dump
```

This restores into a throwaway copy, prints the row counts of the copy next to the live
database, and deletes the copy. The live database is not touched.

**Real restore (only if the database is broken or wrong):**

```bash
npm run db:restore -- backups/<file>.dump
```

It asks you to type `restore`, stops the API, replaces the database, starts the API again.
Run `npm run smoke` afterwards.

### Restore test log

| Date | Backup file | Rows match? | Done by |
| ---- | ----------- | ----------- | ------- |
| Oct 26, 2026 | `cleartech-20261026-174907.dump` | Yes (16 users, 23 sessions, 18 answers, 17 transcripts) | Kriti |

## 9. Updating, stopping, troubleshooting

```bash
git pull && docker compose --profile full up -d --build   # update to the latest code
docker compose --profile full down                         # stop (data is kept)
docker compose logs api                                    # API errors
```

- `docker compose --profile full down -v` **deletes the database volume**. Don't use `-v`
  unless you mean to wipe everything (take a backup first).
- If the API keeps restarting, run `docker compose logs api`. It is usually a missing or
  weak setting in `.env`.
- Port already in use: stop the dev servers (`npm run dev:api` / `dev:web`) first.
