# ClearTech

ClearTech is our Software Engineering Capstone project for ENGI 9837 at Memorial University of Newfoundland.

## Team

- Kriti Subedi
- Swapnali Subhash Kudale
- Yixuan Liu

**Supervisor:** Dr. Jingrong Wang

## About the Project

ClearTech is a technical interview practice system for Computer Engineering and Software Engineering students.

The goal of the project is to help students understand their technical interview performance more clearly. A student answers a technical question using their microphone, and ClearTech provides two separate types of feedback:

1. **Technical correctness** - evaluates how well the answer satisfies the question-specific grading rubric.
2. **Speaking delivery** - provides feedback about speaking pace, filler words, and pauses.

These two parts are handled separately. Speaking habits such as pauses or filler words should not reduce the student's technical correctness score.

## How It Works

The basic flow of the application is:

1. The user enters a participant code.
2. The user selects a technical topic.
3. ClearTech provides a technical interview question.
4. The user records their answer using the microphone.
5. The audio is converted to text.
6. The technical answer is evaluated using the question's rubric.
7. Speaking delivery metrics are calculated separately.
8. The user receives a report containing technical and delivery feedback.

## Technology

### Frontend

- React
- TypeScript
- Vite

### Backend

- NestJS
- TypeScript
- Prisma
- PostgreSQL

### Other Tools and Services

- AssemblyAI for speech-to-text
- Anthropic Claude for rubric-based technical grading
- Docker for local development
- Git and GitHub for version control

## Project Structure

```text
cleartech/
├── apps/
│   ├── api/              Backend API
│   └── web/              Frontend application
├── packages/
│   └── shared/           Shared types and validation
├── question-bank/        Technical questions and rubrics
├── analysis/             Pilot and grading analysis
├── docs/                 Project documentation
├── docker-compose.yml
├── package.json
└── README.md
```

## Question Bank

The technical questions are divided into four areas:

- Data Structures and Algorithms
- Complexity Analysis
- Object-Oriented Design
- Systems Basics

Each question has its own grading rubric. The question bank is stored in the `question-bank` directory.

The question bank is still being developed and will be expanded as the project progresses.

## Running the Project Locally

### Requirements

Before running the project, install:

- Node.js 22.22 or newer (check with `node -v`)
- npm 11 (check with `npm -v`). If you have npm 10, update it with `npm i -g npm@11`, because npm 10 fails to install this project.
- Docker Desktop. Make sure it is open and running before `npm run db:up`.
- Git

### 1. Install Dependencies

From the project root, run:

```bash
npm install
```

### 2. Create the Environment File

Copy the example environment file:

```bash
cp .env.example .env
```

The default development configuration uses fake providers, so external API keys are not required for basic local testing.

Do not commit the `.env` file because it may contain API keys and other private configuration.

### 3. Start PostgreSQL

```bash
npm run db:up
```

### 4. Run Database Migrations

```bash
npm run db:migrate
```

### 5. Seed the Database

```bash
npm run db:seed
```

This loads the current development questions and other required database data.

### 6. Build the Shared Package

```bash
npm run build:shared
```

This builds the shared types used by both the backend and the frontend. Run it again if you change anything in `packages/shared`.

### 7. Start the Backend

```bash
npm run dev:api
```

The backend API runs at:

```text
http://localhost:3000
```

You can check the API health endpoint at:

```text
http://localhost:3000/health
```

### 8. Start the Frontend

Open another terminal and run:

```bash
npm run dev:web
```

The frontend runs at:

```text
http://localhost:5173
```

## Development Mode

During development, ClearTech can run without calling the external AI services.

When the following environment setting is enabled:

```env
USE_FAKE_PROVIDERS=true
```

the backend uses a fake transcription provider and a fake content grader.

This is useful for testing the application flow without using external API credits.

The fake transcription provider returns a predefined transcript, so the transcript shown during this mode is not the actual microphone transcription.

For the real system, ClearTech is configured to use AssemblyAI for speech-to-text and Anthropic Claude for technical grading. The real-provider integration will be tested separately.

## Technical and Delivery Feedback

ClearTech keeps technical correctness and speaking delivery separate.

### Technical Correctness

The technical grading pipeline uses:

- the interview question
- the question-specific rubric
- the transcript of the student's answer

Filler words are removed before the transcript is sent for technical grading.

The technical grader evaluates the answer against the rubric criteria and returns the score for each criterion.

### Speaking Delivery

The delivery pipeline looks at speaking-related information such as:

- speaking pace
- filler words
- pauses
- long pauses

These observations are calculated separately and do not change the technical correctness score.

## Useful Commands

Run the automated tests:

```bash
npm test
```

Run TypeScript checks:

```bash
npm run typecheck
```

Build the project:

```bash
npm run build
```

Validate the question bank:

```bash
npm run bank:validate
```

Open Prisma Studio:

```bash
npm run db:studio
```

## Current Development Status

The basic local application flow is working with the development providers.

So far we have tested:

- PostgreSQL connection
- database migrations
- database seed
- backend startup
- API health endpoint
- question retrieval
- session creation
- audio upload
- fake transcription
- technical grading flow
- delivery analysis
- report generation
- frontend startup
- browser microphone recording and submission
- TypeScript checks
- backend automated tests
- production build

The following work is still in progress:

- expanding the question bank
- reviewing and finalizing rubrics
- testing the real AssemblyAI transcription
- testing the real Anthropic grading integration
- adding more frontend tests
- preparing the pilot and evaluation process

## Documentation

Additional project documentation is available in the `docs` directory.

This includes information about the system architecture, database, rubrics, development workflow, and project setup.

## Data and Privacy

Participant information and research data must be handled carefully.

The repository is configured so that local environment files, uploaded audio, stored participant data, and analysis output are not committed to Git.

Pilot participant data will not be collected until the required research and ethics requirements have been confirmed with the project supervisor.

## Project Status

ClearTech is currently under development as part of the Fall 2026 ENGI 9837 Software Engineering Capstone.