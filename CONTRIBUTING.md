# Contributing

This document describes the basic development workflow for the ClearTech project.

## Branches

The `main` branch should contain stable, reviewed work.

Create a separate branch for new features, fixes, documentation, or rubric work.

Examples:

```text
feat/audio-recorder
feat/content-grading
fix/report-loading
rubric/dsa-questions
docs/update-readme
```

Before creating a branch, update `main`:

```bash
git checkout main
git pull
git checkout -b feat/short-description
```

## Commits

Commit messages should briefly describe the change.

Examples:

```text
feat: add audio recording
fix: handle failed transcription
docs: update setup guide
test: add delivery metric tests
rubric: add DSA questions
chore: update project configuration
```

Keep commits focused on the work being completed.

## Pull Requests

When a task is ready:

1. Push the branch to GitHub.
2. Open a pull request.
3. Explain what was changed.
4. Explain how the change was tested.
5. Ask another team member to review important changes.
6. Address review comments before merging.

If the work is connected to a GitHub issue, the issue can also be referenced in the pull request.

## Testing

Run the checks that are relevant to the change.

Common commands include:

```bash
npm test
npm run typecheck
npm run build
npm run bank:validate
```

New application logic should be tested where practical.

## Database Changes

If `schema.prisma` is changed, create and include the corresponding Prisma migration.

For example:

```bash
npm run db:migrate -- --name describe-change
```

The migration should be committed with the related schema change.

## Rubric Changes

Question rubrics are part of the project evaluation and should be reviewed carefully.

A rubric should be reviewed before it is marked as `LOCKED`.

Once a rubric has been used for project evaluation, do not silently change it.

If an important change is required, create a new rubric version so that existing answers remain connected to the version used when they were graded.

See:

```text
docs/rubric-guide.md
```

for the full rubric workflow.

## Technical and Delivery Separation

ClearTech evaluates technical correctness separately from speaking delivery.

Code in the content-grading pipeline should not depend on delivery scores or delivery observations.

Similarly, delivery analysis should not change the technical correctness score.

Changes affecting this separation should be reviewed carefully.

## Grading Changes

Changes to technical grading behaviour should be documented.

If the grading prompt changes in a way that could affect results, update the grading prompt version used by the application.

The same principle applies to important changes in delivery-analysis rules.

This allows us to identify which version of the grading logic produced a result.

## Sensitive Data

Never commit:

- `.env`
- API keys
- participant audio
- participant information
- exported research CSV files
- other private research data

Use `.env.example` only for example configuration values.

## Before Pushing

Check:

```bash
git status
```

Make sure the commit contains only the files intended for the current task.

Do not push secrets, participant data, generated local data, or unrelated changes.