# Team Playbook

This document describes how our ClearTech team plans to divide the work and collaborate during the capstone project.

The responsibilities may change as the project develops.

## Team Members

- Kriti Subedi
- Swapnali Subhash Kudale
- Yixuan Liu

## Main Responsibilities

### Kriti Subedi

Main areas:

- Backend development
- NestJS API
- Database integration
- AI grading integration
- Speech-to-text integration
- Docker and project setup
- Frontend/backend integration
- GitHub repository management

### Swapnali Subhash Kudale

Main areas:

- Frontend development
- React components
- User interface
- Audio recording interface
- Session and question pages
- Results page
- Human grader interface
- Responsive design and accessibility

### Yixuan Liu

Main areas:

- Delivery metrics
- Speaking pace calculation
- Filler-word analysis
- Pause analysis
- Technical vocabulary evaluation
- Pilot data analysis
- Agreement statistics

## Shared Responsibilities

Some parts of the project will be completed together.

These include:

- writing technical questions
- reviewing rubrics
- testing the application
- reviewing pull requests
- preparing the pilot
- human grading
- analyzing results
- writing the final report
- preparing the presentation and demo

Although each member has a main area, team members can help each other when needed.

## Git Workflow

We will use GitHub for version control and collaboration.

The `main` branch should contain working and reviewed code.

For new work, create a separate branch.

For example:

```bash
git checkout main
git pull
git checkout -b feat/audio-recorder
```

Other branch examples:

```text
feat/session-page
feat/delivery-metrics
fix/report-loading
docs/update-architecture
rubric/dsa-questions
```

After completing the work:

```bash
git status
git add .
git commit -m "feat: add audio recorder"
git push -u origin feat/audio-recorder
```

A pull request can then be created on GitHub.

Another team member should review important changes before they are merged into `main`.

## Pull Requests

Pull requests should explain:

- what was changed
- why the change was needed
- how the change was tested

Large tasks should be divided into smaller changes when possible.

If a pull request changes application behaviour, related documentation should also be updated when necessary.

## Before Merging Code

Depending on the change, run the relevant checks.

Common project checks are:

```bash
npm test
npm run typecheck
npm run build
npm run bank:validate
```

Not every change requires every command, but important application changes should be tested before merging.

## Definition of Done

We only move a task to **Done** when:

- [ ] It does what the issue asked for
- [ ] It's in a PR that links the issue (`Closes #...`)
- [ ] Someone else on the team reviewed and approved it
- [ ] CI is green (lint, typecheck, tests, build)
- [ ] We added tests for new logic where it makes sense
- [ ] Docs are updated if something changed (README, `docs/api.md`, etc.)
- [ ] DB changes include the migration
- [ ] Rubric changes followed `docs/rubric-guide.md`
- [ ] Grading and delivery are still kept separate
- [ ] No secrets, audio or participant data got committed
- [ ] It's merged into `main`

For tasks that aren't code (reports, ethics, meetings), it's done when the result is written down and
linked in the issue, like a doc, meeting notes or Dr. Wang's reply.

### Board columns

| Column | What it means |
|---|---|
| Backlog | Not started yet |
| Ready | Ready to pick up, nothing blocking it |
| In progress | Someone's working on it (assign yourself) |
| In review | PR is open and waiting for review |
| Done | Meets everything above |

## Question and Rubric Workflow

Questions are stored in the `question-bank` directory.

Each team member can create questions in their assigned area.

Before a rubric is finalized:

1. The author writes the question and rubric.
2. Another team member reviews it.
3. Feedback is discussed.
4. Required changes are made.
5. The rubric is marked ready only after review.

More details are available in:

```text
docs/rubric-guide.md
```

## Database Changes

If a task changes the Prisma schema, the related migration should be included with the change.

For example:

```bash
npm run db:migrate -- --name describe-change
```

Database changes should be tested locally before merging.

## Technical and Delivery Pipelines

ClearTech has two main evaluation areas:

```text
Technical correctness
        +
Speaking delivery
```

These are intentionally kept separate.

The technical grading pipeline evaluates the content of the student's answer using the question rubric.

The delivery pipeline calculates speaking observations such as pace, filler words, and pauses.

A delivery result must not change the technical correctness score.

Because this separation is central to our project, changes involving these modules should be reviewed carefully.

## Team Communication

We will use regular team communication to discuss:

- current tasks
- completed work
- blockers
- upcoming deadlines
- supervisor feedback
- testing results

The exact meeting schedule can be adjusted based on classes, assignments, exams, and project deadlines.

Important technical decisions should be documented so that all team members understand why they were made.

## Working With API Keys

API keys must only be stored in the local `.env` file.

Never put API keys in:

- source code
- Git commits
- GitHub issues
- documentation
- screenshots
- group chat

The `.env.example` file should contain only example configuration without real secrets.

## Participant Data

Participant information, recordings, and research data should not be committed to GitHub.

The repository already ignores local storage and data directories used for this purpose.

Pilot data should only be collected after the required research and ethics process has been confirmed with the supervisor.

## If Something Breaks

If a change causes a problem:

1. Check the terminal error.
2. Check `git status`.
3. Reproduce the problem locally.
4. Discuss it with the team if the cause is unclear.
5. Fix the issue on a branch.
6. Test the fix before merging.

Avoid making unrelated changes while fixing a specific problem.

## Project Priorities

Our main priorities are:

1. Build a working interview flow.
2. Keep technical grading separate from delivery analysis.
3. Create and review the technical question bank.
4. Test speech-to-text with technical vocabulary.
5. Compare automated technical grading with human grading.
6. Complete the pilot, analysis, report, and final demonstration.

The team may adjust the implementation plan based on testing results and supervisor feedback.
All changes to main should be submitted through a pull request and pass the required project checks before merging.
