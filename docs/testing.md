# Testing (CT-25)

Every pull request runs four checks in GitHub Actions, and we can't merge until all four pass:

1. Validate question bank (`npm run bank:validate`)
2. Lint, typecheck, unit tests, build
3. API end-to-end tests on a real Postgres database
4. Browser tests with Playwright

None of the tests call AssemblyAI or Claude. They use the fake providers, so they're free and give
the same result every time. We checked the real services separately by hand (last section).

## Question bank

`question-bank/validate.mjs` goes through every question file and fails if something is off. It
checks that the YAML is valid, the slug matches the file name, the track matches the folder, each
criterion has a unique key and at least 2 acceptable phrasings, the points add up to the max score,
there's a reference answer, and a LOCKED rubric has a reviewer.

## Unit tests

Run them with `npm test`. In the API they're the `*.spec.ts` files next to the code. In the web app
they're the `*.test.ts` files in `src/lib`.

The most important ones are the two that protect our main claim, that delivery can't affect the
technical score. `architecture.spec.ts` fails if the content grading code and the delivery code
ever import each other. `pipeline-independence.spec.ts` fills an answer with made-up delivery
numbers and fails if any of them show up in what we send to the grader.

The rest cover:

- grading: the prompt includes every criterion and tells the model to ignore delivery and any
  instructions inside the answer, Claude's reply is read correctly, scores can't go outside the
  rubric, we flag a score that doesn't match its justification, and retries
- delivery: pace, fillers and pauses on sample transcripts
- transcription: the AssemblyAI provider, timeouts and retries, deleting the audio and the copy on
  AssemblyAI, and the key-term check
- the answer pipeline: each step from upload to complete, failures, and the admin retry
- login and security: hashing, the mailer, rate limits, security headers, error format, and the
  `.env` checks at startup
- the interview call and résumé interview: résumé cleaning (name, email, phone, links), dropping a
  made-up résumé question, follow-up limits, practice feedback with no score, and audio deleted
  even when a request is rejected
- in the web app: the interviewer's voice (`speech.test.ts`: sentence by sentence, never cut off
  in the middle, a frozen Chrome voice is reset once, muted calls keep their rhythm), reading a
  résumé file, and the résumé history kept per student in the browser
- roles: students can't open grader or admin pages, and graders can't open admin pages
- human grading: the grader never gets the AI score, one grade per grader, results and agreement
- privacy: the CSV exports only have participant codes and no emails

In the web app the unit tests cover the progress steps, matching evidence quotes to the transcript,
and the microphone checks (http vs https, browsers that can't record, help steps when the mic is
blocked, and picking a recording format that works on Safari).

## API end-to-end tests

Run them with `npm run test:e2e -w @cleartech/api`. The database has to be running
(`npm run db:up`). These start the whole NestJS app against a real database, with fake
transcription and grading. They check:

- the full flow from recording to a report with both parts
- two graders grading the same answer separately without seeing any score
- a student can't open another student's session, answer or report
- you can't answer a finished session, and sending the same answer twice at once only counts once
- bad audio gets rejected and nothing is kept
- retrying after a temporary failure (only the student who owns the answer, and only one retry at a
  time), picking up a transcription job again, and old failed audio expiring
- the research export
- the withdrawal command (`privacy:delete-participant`)

## Browser tests

Run them with `npm run test:e2e -w @cleartech/web`. The first time you'll need to install the
browser: `cd apps/web && npx playwright install chromium`.

These open the real web app in Chromium and click through it with a fake microphone. The API is
mocked in `e2e/mock-api.ts`, but every mocked response is checked against the shared zod schemas.
So if the API and the web app stop agreeing on what a response looks like, the tests fail.

There are 35 tests and each one runs twice, once on a laptop-size screen and once on a phone
(Pixel 7), so 70 runs. They run with "reduce motion" on, because test machines have no graphics
card and the 3D robot froze the login page in CI:

- `student.spec.ts`: welcome page, logging in with a wrong code and then the right one, consent
  first, the mic check, recording and submitting, and the report (the summary of what you covered
  and what to work on, tips only for missed points, the model answer, delivery shown separately
  with a pace gauge, and a page-shaped placeholder while a slow report loads). My progress: the stats, the score trend, the separate pace chart, the table
  linking to each report, and the empty state. Also that students can't open the grader pages.
- `grader.spec.ts`: blind grading. You can't save until every criterion has a score, then it moves
  on to the next answer. The grader pages never ask for AI scores, results or admin data, and
  graders can't open Results.
- `admin.spec.ts`: overview, participants, question bank, results and the three CSV downloads
- `layout.spec.ts`: nothing scrolls sideways on a phone, Log out is always visible, and logging out
  takes you to the login page
- `call.spec.ts`: the interview call (see [interview-call.md](interview-call.md)). It runs against
  a second copy of the app with `VITE_INTERVIEW_CALL=on`: the whole call with a follow-up and a
  skipped one, choosing the interviewer and style, follow-ups switched off, the call controls,
  the API having follow-ups switched off, and the phone layout. Also full screen, the downloaded
  video not being empty, and the résumé interview from the home page to the feedback and My
  progress, including ending it early
- `a11y.spec.ts` and the accessibility test in `call.spec.ts`: axe-core checks every main page
  against WCAG 2.1 A and AA (welcome, login, consent, home, mic check, My progress, a report, How
  scoring works, Your data, the call, the résumé interview and its feedback), also in dark mode.
  Any serious or critical problem fails the test. It found two real problems, now fixed: the
  score circle and the chart points had labels screen readers were told to ignore

The browser tests caught a real bug. Logging out was sending people to the Welcome page instead of
Login, because two state updates were racing each other. We fixed it in `apps/web/src/lib/auth.tsx`
(PR #103).

If you want to watch them run, use `npx playwright test --headed` inside `apps/web`. When one fails
in CI, the HTML report is attached to the run as `playwright-report`.

## Things we checked by hand

Some things can't really be automated because they need the paid services, a real mic or a person.
We wrote these up separately:

- real transcription and technical terms: [transcription-acceptance.md](transcription-acceptance.md),
  [ct21-accent-test.md](ct21-accent-test.md)
- real Claude grading on sample answers and how consistent it is:
  [grading-evaluation.md](grading-evaluation.md)
- grader calibration before the blind grading: [ct23-grader-calibration.md](ct23-grader-calibration.md)
- accessibility in Chrome and Safari: [browser-qa.md](browser-qa.md)
- security review: [security-review.md](security-review.md)
- full dry runs on the pilot laptop: [CT-30-pilot-run-checklist.md](CT-30-pilot-run-checklist.md)
  and `npm run smoke`
