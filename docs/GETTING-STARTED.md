# Getting Started

> Setting up the pilot laptop instead? See [deployment.md](deployment.md).

This guide explains how to run ClearTech locally and how our team can work with the repository.

## 1. Install the Required Tools

Before working on the project, install:

- Git
- Node.js 22
- npm
- Docker Desktop
- VS Code or another code editor

You can check the installed versions using:

```bash
git --version
node -v
npm -v
docker --version
```

Docker Desktop should be running before starting the database.

## 2. Clone the Repository

Team members can clone the repository using:

```bash
git clone <repository-url>
cd cleartech
```

The team lead may already have the repository locally.

## 3. Create the Local Environment File

Copy the example environment file:

```bash
cp .env.example .env
```

The `.env` file is used for local configuration.

It should never be committed because it may contain API keys or other private values.

## 4. Install Dependencies

From the project root, run:

```bash
npm install
```

This installs the dependencies for the frontend, backend, and shared packages.

## 5. Start PostgreSQL

Run:

```bash
npm run db:up
```

This starts the local PostgreSQL database using Docker.

You can check the running containers with:

```bash
docker compose ps
```

## 6. Run Database Migrations

Run:

```bash
npm run db:migrate
```

This applies the current Prisma database schema to the local database.

## 7. Seed the Database

Run:

```bash
npm run db:seed
```

This loads the current development questions and related data into the database.

## 8. Start the Backend

Run:

```bash
npm run dev:api
```

The API should start at:

```text
http://localhost:3000
```

To check that it is running, open:

```text
http://localhost:3000/health
```

A successful response should show that the API is working.

## 9. Start the Frontend

Open a second terminal and run:

```bash
npm run dev:web
```

The frontend should start at:

```text
http://localhost:5173
```

Open this address in the browser.

## 10. Test the Application

During development, ClearTech can run using fake providers.

The local `.env` file can use:

```env
USE_FAKE_PROVIDERS=true
```

With this setting:

- no AssemblyAI API key is required
- no Anthropic API key is required
- the application uses a predefined fake transcript
- the application uses a fake technical grader

This mode is useful for testing the user flow without using external API credits.

The fake transcript does not represent what was actually spoken into the microphone.

## 11. Run Project Checks

Before pushing changes, it is useful to run:

```bash
npm test
npm run typecheck
npm run build
npm run bank:validate
```

These commands help check that the project is still working after changes.

## 12. Working With Git

Before starting new work, update the local `main` branch:

```bash
git checkout main
git pull
```

Create a new branch for the task:

```bash
git checkout -b feat/short-description
```

Examples:

```text
feat/session-page
feat/audio-recorder
fix/report-loading
docs/update-readme
```

After making changes, check the modified files:

```bash
git status
```

Add the files:

```bash
git add .
```

Create a commit:

```bash
git commit -m "feat: add session page"
```

Push the branch:

```bash
git push -u origin feat/short-description
```

A pull request can then be opened on GitHub for team review.

## 13. Updating the Database Schema

If `schema.prisma` is changed, create a migration.

For example:

```bash
npm run db:migrate -- --name add-example-field
```

The migration files should be committed with the database change.

## 14. Adding a Question

New questions are stored in the `question-bank` directory.

Start from:

```text
question-bank/_TEMPLATE.yaml
```

For example:

```bash
cp question-bank/_TEMPLATE.yaml question-bank/dsa/example-question.yaml
```

After editing the question, validate the question bank:

```bash
npm run bank:validate
```

Then reload the local seed data if needed:

```bash
npm run db:seed
```

More information about writing rubrics is available in:

```text
docs/rubric-guide.md
```

## 15. Real API Providers

ClearTech is configured to use:

- AssemblyAI for speech-to-text
- Anthropic Claude for technical grading

Real providers should only be enabled after valid local API keys have been added to `.env`.

Do not share API keys in GitHub, documentation, screenshots, or group chat.

When real providers are enabled, both provider keys are currently required by the backend configuration.

The real external-provider integration should be tested carefully before it is used for project evaluation.

## 16. Useful Commands

| Command | Purpose |
|---|---|
| `npm install` | Install dependencies |
| `npm run db:up` | Start PostgreSQL |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:seed` | Load development data |
| `npm run dev:api` | Start backend |
| `npm run dev:web` | Start frontend |
| `npm test` | Run automated tests |
| `npm run typecheck` | Run TypeScript checks |
| `npm run build` | Build the project |
| `npm run bank:validate` | Validate question files |
| `npm run db:studio` | Open Prisma Studio |

## Troubleshooting

### Database connection error

Make sure Docker Desktop is running.

Then run:

```bash
npm run db:up
```

### Invalid environment configuration

Compare the local `.env` file with:

```text
.env.example
```

Do not replace `.env.example` with private API keys.

### Port 5432 is already being used

Another PostgreSQL instance may already be running.

Check running containers and local services before changing the database configuration.

### Microphone is not working

Open the mic check page at `http://localhost:5173/setup`. It shows a live level bar, lets you record a short test, and explains how to fix the most common problems (mic blocked, no mic found, another app using it).

The mic only works on `https://` pages or on `localhost`.

Chrome can be used for local testing at:

```text
http://localhost:5173
```

### Frontend says it cannot fetch data

Make sure the backend is running:

```bash
npm run dev:api
```

The frontend depends on the API running at:

```text
http://localhost:3000
```

### Git push is rejected

First update your branch:

```bash
git pull --rebase
```

Then try pushing again.

If there is a merge conflict, resolve the conflict before pushing.

## Team Reminder

Before pushing code:

- check the changed files
- do not commit `.env`
- do not commit API keys
- do not commit participant audio or research data
- run the relevant tests
- ask another team member to review important changes