# Database Design

ClearTech uses PostgreSQL as its main database and Prisma to access the database from the NestJS backend.

The Prisma schema is located at:

```text
apps/api/prisma/schema.prisma
```

## Database Overview

```mermaid
erDiagram
  users ||--o{ interview_sessions : takes
  users ||--o{ human_grades : grades

  questions ||--o{ rubrics : has
  rubrics ||--o{ rubric_criteria : contains

  interview_sessions ||--o{ answers : contains
  questions ||--o{ answers : includes
  rubrics ||--o{ answers : uses

  answers ||--o| transcripts : has
  answers ||--o| transcript_term_audits : has
  answers ||--o| content_grades : receives
  answers ||--o| delivery_metrics : receives
  answers ||--o{ human_grades : receives

  content_grades ||--o{ content_criterion_scores : contains
  human_grades ||--o{ human_criterion_scores : contains

  rubric_criteria ||--o{ content_criterion_scores : evaluated_by
  rubric_criteria ||--o{ human_criterion_scores : evaluated_by
```

## Main Tables

### Users

The `users` table is used for participants, human graders, and administrators.

Participants are identified using a participant code rather than storing their name or email.

### Questions

The `questions` table stores the technical interview questions.

Questions belong to one of the project tracks:

- Data Structures and Algorithms
- Complexity Analysis
- Object-Oriented Design
- Systems Basics

Questions also contain technical key terms that can be used during transcription and later analysis.

### Rubrics

The `rubrics` table stores rubric versions for each question.

Keeping rubric versions allows us to know which rubric was used when an answer was graded.

Rubrics can move through different states while they are being prepared and reviewed.

### Rubric Criteria

The `rubric_criteria` table contains the individual grading criteria for a rubric.

Each criterion contains information such as:

- description
- available points
- acceptable answer examples
- common misconceptions

These criteria are used by both the automated technical grader and the human graders.

### Interview Sessions

The `interview_sessions` table represents a participant's interview practice session.

A session is connected to a participant and a selected technical track.

### Answers

The `answers` table stores information about an answer submitted for a question.

Each answer is connected to:

- a session
- a question
- a rubric version

The answer also keeps track of its processing status.

### Transcripts

The `transcripts` table stores the speech-to-text result for an answer.

The transcript includes the recognized text and word-level timing information returned by the transcription provider.
`providerDeletedAt` records when the provider's hosted copy was deleted (empty means the deletion is still pending).

### Transcript Term Audits

The `transcript_term_audits` table supports checking whether important technical terms were transcribed correctly.

This is useful for evaluating speech-to-text performance on technical vocabulary.

### Content Grades

Technical grading results are stored in:

```text
content_grades
content_criterion_scores
```

The content grade stores the overall technical grading information.

The criterion scores store the result for each individual rubric criterion.

Information such as the grading model and prompt version can also be stored so that we can identify how a result was produced.

### Delivery Metrics

Speaking delivery information is stored separately in:

```text
delivery_metrics
```

This includes measurements related to speaking pace, fillers, and pauses.

Delivery metrics are kept separate from technical grading results because delivery should not affect the technical correctness score.

### Human Grades

Human evaluation results are stored in:

```text
human_grades
human_criterion_scores
```

Human graders use the same rubric criteria used for automated grading.

This allows us to compare the automated technical grading results with human grading during the project evaluation.

## Why PostgreSQL?

ClearTech has several related types of data.

For example:

```text
Participant
    ↓
Session
    ↓
Answer
    ↓
Question
    ↓
Rubric
    ↓
Rubric Criteria
```

An answer can also have a transcript, technical grade, delivery metrics, and human grades.

Because these records are related to each other, a relational database is suitable for the project.

## Why Prisma?

Prisma is used between the NestJS backend and PostgreSQL.

It helps us:

- define the database schema
- create and run migrations
- query the database from TypeScript
- keep database types consistent with the backend code

## Database Development

After changing the Prisma schema, a migration can be created using:

```bash
npm run db:migrate -- --name <migration-name>
```

The development database can be populated using:

```bash
npm run db:seed
```

Prisma Studio can be used to inspect the local database:

```bash
npm run db:studio
```

## Data Separation

Technical grades and delivery metrics are stored separately.

This follows the main design of ClearTech:

```text
Technical answer
      ↓
Content grading
      ↓
Technical score


Speaking behaviour
      ↓
Delivery analysis
      ↓
Delivery observations
```

The delivery result is not used to calculate the technical correctness score.

## Research Data

The database also supports the later project evaluation by storing automated grading and human grading using the same rubric criteria.

This will allow us to analyze the agreement between ClearTech's technical grading and human grading.

Participant and research data will only be collected according to the research and ethics requirements confirmed for the project.