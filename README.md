# ClearTech — AI-Powered Technical Interview Coach

**ENGI 9837 Software Engineering Capstone | Fall 2026**  
Memorial University of Newfoundland

ClearTech helps students practice technical interviews through spoken answers. It provides rubric-based technical grading and separate feedback on speaking pace, filler words, and pauses.

## Features

- 30 reviewed technical questions across four topics.
- AI-powered technical grading with supporting evidence.
- Separate speaking delivery feedback.
- Interactive AI interviews and resume-based practice.
- Downloadable feedback reports and progress tracking.
- Blind human grading and research administration.

## Technology Stack

React, TypeScript, Vite, NestJS, PostgreSQL, Prisma, Claude, AssemblyAI, Python, Docker, Vitest, Playwright, and GitHub Actions.

## Research Results

We conducted a pilot study with seven MUN students and 25 technical answers.

| Comparison | Kappa | ICC |
|---|---:|---:|
| AI vs. Grader A | 0.90 | 0.86 |
| AI vs. Grader B | 0.89 | 0.83 |
| Grader A vs. Grader B | 0.87 | 0.79 |

The AI grader met the predefined agreement criterion in this pilot with two team graders. These results do not establish statistical equivalence or noninferiority.

## Getting Started

```bash
npm install
cp .env.example .env
npm run db:up
npm run db:migrate
npm run db:seed
npm run build:shared
```

For local development, start the API and frontend in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

Application: http://localhost:5173

See [Getting Started](docs/GETTING-STARTED.md) for detailed instructions. Do not run migration or seed commands on the pilot database.

## Documentation

- [Architecture](docs/architecture.md)
- [Testing](docs/testing.md)
- [Deployment](docs/deployment.md)
- [Research Methodology](docs/analysis-plan.md)

## Team

- Kriti Subedi
- Swapnali Subhash Kudale
- Yixuan Liu

**Supervisor:** Dr. Jingrong Wang

We sincerely thank Dr. Wang for her guidance and support throughout the project, and all the students who participated in our pilot study.