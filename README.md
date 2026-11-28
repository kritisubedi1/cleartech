# ClearTech

ClearTech is our ENGI 9837 capstone project (Memorial University, Fall 2026). It's a tool for
practising technical interview questions out loud.

The student answers a question using their microphone and gets back two kinds of feedback:

- how well the answer covers the rubric for that question (technical content)
- how they spoke: pace, filler words and pauses (delivery)

We keep these two completely separate. Saying "um" a lot or pausing to think should never cost
someone technical marks, so the delivery numbers are never given to the grader.

Team: Kriti Subedi, Swapnali Subhash Kudale, Yixuan Liu
Supervisor: Dr. Jingrong Wang

## What we're trying to find out

Our research question is how closely ClearTech's AI grading agrees with human graders. Two of us
grade the pilot answers blind (without seeing the AI score), and then we compare human vs. human
and AI vs. human. The plan is in [docs/analysis-plan.md](docs/analysis-plan.md).

## How it works

A student logs in with a one-time code that gets emailed to their @mun.ca address. After they
accept the consent form they get a participant code like P07. All of their results are saved under
that code, and their email is only kept as a hash.

They pick a topic, check their mic, and answer the questions. Each recording is sent to AssemblyAI
for transcription and then deleted. From the transcript, two things happen separately:

- Claude grades the answer against the question's rubric (filler words are taken out first)
- our own code works out pace, fillers and pauses from the word timings

The report starts with a short summary of what they covered and what to work on, then shows the
score for each rubric point with a quote from what they said, a tip for each point they missed, a
model answer, and the delivery feedback with a pace gauge. They can save it as a PDF. The "My
progress" page shows their scores over time, by topic, with pace in a separate chart.

There are two other kinds of users. Graders get a queue of answers to score by hand and never see
the AI scores. The research admin (Kriti) can see the overview, participants, question bank,
results and the CSV exports.

## What it's built with

- Web app: React 19, TypeScript, Vite, React Router, and three.js for the robot on the landing page
- API: NestJS with Prisma 7 and PostgreSQL 16 (in Docker)
- `packages/shared`: zod schemas that the API and the web app both use, so they agree on the data
- AssemblyAI for speech to text and Anthropic Claude for grading
- Vitest and Playwright for tests, oxlint and Prettier, GitHub Actions for CI
- Python for the agreement analysis

## Folders

```text
apps/api/         NestJS API, Prisma schema and migrations, admin scripts
apps/web/         React app (browser tests are in apps/web/e2e)
packages/shared/  schemas shared by the API and web app
question-bank/    the 30 questions and their rubrics (YAML) and a validator
analysis/         agreement analysis in Python
scripts/          smoke test, backups, transcription check
docs/             everything else (see the list at the bottom)
```

## Running it on your laptop

You'll need Node 22, npm 11, Docker Desktop (open and running) and Git. Then:

```bash
npm install
cp .env.example .env
npm run db:up
npm run db:migrate
npm run db:seed
npm run build:shared
```

Start the API and the web app in two separate terminals:

```bash
npm run dev:api
npm run dev:web
```

The API is on http://localhost:3000 and the app is on http://localhost:5173.

The example `.env` has `USE_FAKE_PROVIDERS=true`, so you don't need any API keys and nothing costs
money. The fake transcriber always returns the same transcript, so don't be surprised when it
doesn't match what you said. Login codes show up in the API terminal.

One thing that catches people: the app has to be on port 5173 because that's the only address the
API accepts (`CORS_ORIGIN`). If Vite says 5174, there's an old copy still running. Run
`pkill -f vite` and start it again.

There's a longer walkthrough in [docs/GETTING-STARTED.md](docs/GETTING-STARTED.md).

## Running the pilot

The pilot runs on one laptop with the real AssemblyAI and Claude keys. Never put keys or the email
password in Git or paste them anywhere.

- first-time setup, `.env`, backups and restore: [docs/deployment.md](docs/deployment.md)
- what to check before each session: [docs/CT-30-pilot-run-checklist.md](docs/CT-30-pilot-run-checklist.md)
- the script for the session itself: [docs/pilot-protocol.md](docs/pilot-protocol.md)
- for someone who can't come in person (shared link plus a video call):
  [docs/remote-sessions.md](docs/remote-sessions.md)

On the pilot database use `npm run db:deploy -w @cleartech/api`. Don't run `db:migrate` or `db:seed`
there.

## Tests

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e -w @cleartech/api   # needs the database running
npm run test:e2e -w @cleartech/web   # browser tests
npm run bank:validate
```

CI runs all of these on every pull request. [docs/testing.md](docs/testing.md) explains what each
one covers.

## Commands we use a lot

| Command                                                       | What it does                                                  |
| ------------------------------------------------------------- | ------------------------------------------------------------- |
| `npm run grader:add -- someone@mun.ca "Grader A"`             | make someone a grader                                         |
| `npm run admin:add -- someone@mun.ca "Research lead"`         | make someone an admin                                         |
| `npm run db:backup` / `npm run db:restore`                    | back up or restore the database                               |
| `npm run smoke`                                               | quick read-only check that everything is running              |
| `npm run transcribe:check -- recording.m4a script.txt "Name"` | test transcription on a recording                             |
| `npm run export:research`                                     | export the research CSVs (participant codes only)             |
| `npm run privacy:delete-participant -w @cleartech/api -- P07` | remove someone who withdraws (add `--yes` to actually delete) |
| `npm run privacy:delete-logins -w @cleartech/api`             | delete all login data after the study                         |
| `npm run db:studio`                                           | look around the database                                      |

## Camera mirror (off by default)

If you start the web app with `VITE_CAMERA_MIRROR=on npm run dev:web`, students see their own
camera while they answer so they can practise looking at the interviewer. The video stays in the
browser. They can download it if they want, but it's never uploaded or saved by us. We left it off
for the pilot.

## Interview call (off by default)

A practice mode that feels like a video interview. Alex, an AI interviewer, reads each question
out loud, the student answers as usual, and then Alex asks one short follow-up about something
they missed and reacts to the reply. The main answers are graded exactly the same way. The
follow-ups are only for practice and are never saved or scored.

Turn it on with `INTERVIEW_CALL=true` in `.env` (API) and `VITE_INTERVIEW_CALL=on npm run dev:web`
(web). We kept it off for the pilot. Details are in [docs/interview-call.md](docs/interview-call.md).

## Privacy

- results are stored under the participant code only, and emails, codes and logins are hashed
- audio is deleted after transcription, both on our side and on AssemblyAI's
- graders never see AI scores, and the exports only have participant codes
- after the study we delete the login data, so after that nobody can tell who was who
  ([docs/data-retention.md](docs/data-retention.md))
- `.env`, audio, backups and analysis output are all in `.gitignore`

## Docs

- Architecture: [architecture.md](docs/architecture.md), [diagrams](docs/diagrams), [design decisions](docs/decisions)
- API and database: [api.md](docs/api.md), [database.md](docs/database.md)
- Rubrics and grading: [rubric-guide.md](docs/rubric-guide.md), [grading-evaluation.md](docs/grading-evaluation.md), [delivery-rules.md](docs/delivery-rules.md)
- Transcription: [transcription-acceptance.md](docs/transcription-acceptance.md), [ct21-accent-test.md](docs/ct21-accent-test.md)
- Testing: [testing.md](docs/testing.md), [browser-qa.md](docs/browser-qa.md), [security-review.md](docs/security-review.md)
- Pilot: [pilot-protocol.md](docs/pilot-protocol.md), [deployment.md](docs/deployment.md), [remote-sessions.md](docs/remote-sessions.md), [pilot-problem-log.md](docs/pilot-problem-log.md), [ct23-grader-calibration.md](docs/ct23-grader-calibration.md)
- Data: [data-export.md](docs/data-export.md), [data-retention.md](docs/data-retention.md), [analysis-plan.md](docs/analysis-plan.md)
- How we work as a team: [team-playbook.md](docs/team-playbook.md)
- Release notes: [docs/releases](docs/releases)

## Credits

The 3D robot on the landing page is "NEXBOT - robot character concept" by bhavya.suri2004 from the
Spline Community. We exported it as a GLB and show it with three.js. The small 2D robot is our own
drawing. Transcription is done by AssemblyAI and grading by Anthropic's Claude.
