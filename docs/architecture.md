# ClearTech Architecture

This document gives an overview of the main parts of ClearTech and how data moves through the system.

## System Overview

```mermaid
flowchart LR
  subgraph Browser[React Web App]
    R[Audio Recorder] --> U[Upload Answer]
    P[Results Page]
    G[Human Grading Page]
  end

  U --> A[NestJS API]
  A --> DB[(PostgreSQL)]
  A --> T[Transcription]

  T --> C[Technical Grading]
  T --> D[Delivery Analysis]

  C --> DB
  D --> DB

  P --> A
  G --> A
```

The frontend is built with React and communicates with the NestJS backend through API requests.

PostgreSQL is used to store application data such as sessions, answers, transcripts, grading results, and delivery metrics.

## Answer Processing

When a student answers an interview question, the application follows these main steps.

### 1. Start a Session

The frontend creates a session for the participant and selected technical track.

The available tracks are:

- Data Structures and Algorithms
- Complexity Analysis
- Object-Oriented Design
- Systems Basics

### 2. Record and Upload an Answer

The student records an answer using the browser microphone.

The recording is uploaded to the backend and connected to the current session and question.

### 3. Convert Speech to Text

The transcription module converts the recorded audio into text.

During local development, a fake transcription provider can be used so that the application can be tested without making external API calls.

The real application is configured to use AssemblyAI for speech-to-text.

### 4. Technical Grading

The transcript is passed to the technical grading pipeline.

Before grading, recognized filler words such as `um` and `uh` are removed from the transcript.

The grader receives:

- the interview question
- the question-specific rubric
- the transcript

The technical grading pipeline evaluates each rubric criterion separately.

Anthropic Claude is configured as the real grading provider. A fake grader is used during local development.

### 5. Delivery Analysis

Delivery analysis is handled separately from technical grading.

It uses the transcription information to calculate speaking observations such as:

- speaking pace
- filler words
- pauses
- long pauses

These observations do not change the student's technical correctness score.

### 6. Store the Results

The technical grading result and delivery information are stored separately in PostgreSQL.

This separation is important because the main idea of ClearTech is to evaluate technical knowledge independently from speaking delivery.

### 7. Display the Report

After processing is complete, the frontend retrieves the result from the API and displays the technical and delivery feedback to the user.

## Backend Structure

The main backend modules are located in `apps/api/src`.

```text
sessions/             Session management
questions/            Interview questions
answers/              Student answers and uploads
transcription/        Speech-to-text providers
content-grading/      Technical answer grading
delivery/             Speaking delivery calculations
human-grading/        Human evaluation used for comparison
pipeline/             Coordinates answer processing
prisma/               Database access
common/               Shared backend utilities
```

## Keeping the Two Evaluations Separate

One of the main design decisions in ClearTech is keeping technical grading and delivery analysis independent.

The content grading module uses the transcript and question rubric to determine technical correctness.

The delivery module analyzes speaking behaviour separately.

The content grading service does not use delivery metrics when calculating the technical score.

This separation also makes it possible to compare ClearTech's technical grading with human grading during the project evaluation.

## Question Rubrics

Each interview question has its own rubric.

A rubric contains criteria describing the technical ideas expected in a correct answer. The technical grader evaluates the student's answer against these criteria.

Rubrics are versioned so that the rubric associated with an answer can be identified later during analysis.

## Development Providers

ClearTech currently supports development providers and real external providers.

With:

```env
USE_FAKE_PROVIDERS=true
```

the application uses:

```text
Fake transcription
Fake technical grader
```

This allows us to test the complete application flow without using external API credits.

With the fake providers disabled, the application is configured to use:

```text
AssemblyAI       Speech-to-text
Anthropic Claude Technical grading
```

The real external-provider integration is tested separately.

## Database

PostgreSQL is used as the main database and Prisma is used to access it from the NestJS backend.

The database stores information including:

- participants
- sessions
- questions
- answers
- transcripts
- rubric versions
- technical grades
- delivery metrics
- human grades

More information about the database structure is available in `docs/database.md`.