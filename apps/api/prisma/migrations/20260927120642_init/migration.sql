-- CreateEnum
CREATE TYPE "Track" AS ENUM ('DSA', 'COMPLEXITY', 'OOD', 'SYSTEMS');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('PARTICIPANT', 'GRADER', 'ADMIN');

-- CreateEnum
CREATE TYPE "RubricStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'LOCKED', 'RETIRED');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "AnswerStatus" AS ENUM ('UPLOADED', 'TRANSCRIBING', 'TRANSCRIBED', 'SCORING', 'COMPLETE', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'PARTICIPANT',
    "participantCode" TEXT,
    "email" TEXT,
    "displayName" TEXT,
    "consentGivenAt" TIMESTAMP(3),
    "consentVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "track" "Track" NOT NULL,
    "title" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "difficulty" INTEGER NOT NULL DEFAULT 2,
    "timeLimitSec" INTEGER NOT NULL DEFAULT 180,
    "keyTerms" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rubrics" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "RubricStatus" NOT NULL DEFAULT 'DRAFT',
    "maxScore" INTEGER NOT NULL,
    "referenceAnswer" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rubrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rubric_criteria" (
    "id" TEXT NOT NULL,
    "rubricId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "acceptablePhrasings" TEXT[],
    "commonMisconceptions" TEXT[],

    CONSTRAINT "rubric_criteria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "track" "Track" NOT NULL,
    "status" "SessionStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "interview_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answers" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "rubricId" TEXT NOT NULL,
    "status" "AnswerStatus" NOT NULL DEFAULT 'UPLOADED',
    "audioPath" TEXT,
    "audioMimeType" TEXT,
    "durationMs" INTEGER,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transcripts" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'assemblyai',
    "providerJobId" TEXT,
    "text" TEXT NOT NULL,
    "words" JSONB NOT NULL,
    "confidence" DOUBLE PRECISION,
    "languageCode" TEXT NOT NULL DEFAULT 'en',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transcripts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transcript_term_audits" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "expectedTerms" TEXT[],
    "missedTerms" TEXT[],
    "notes" TEXT,
    "auditedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transcript_term_audits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_grades" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "rubricId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "totalScore" DOUBLE PRECISION NOT NULL,
    "maxScore" INTEGER NOT NULL,
    "rawResponse" JSONB NOT NULL,
    "latencyMs" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_grades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_criterion_scores" (
    "id" TEXT NOT NULL,
    "contentGradeId" TEXT NOT NULL,
    "criterionId" TEXT NOT NULL,
    "pointsAwarded" DOUBLE PRECISION NOT NULL,
    "justification" TEXT NOT NULL,
    "evidenceQuote" TEXT,

    CONSTRAINT "content_criterion_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_metrics" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "rulesVersion" TEXT NOT NULL,
    "wordCount" INTEGER NOT NULL,
    "speakingTimeMs" INTEGER NOT NULL,
    "wordsPerMinute" DOUBLE PRECISION NOT NULL,
    "fillerCount" INTEGER NOT NULL,
    "fillerPerMinute" DOUBLE PRECISION NOT NULL,
    "pauseCount" INTEGER NOT NULL,
    "longPauseCount" INTEGER NOT NULL,
    "meanPauseMs" DOUBLE PRECISION NOT NULL,
    "observations" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "human_grades" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "graderId" TEXT NOT NULL,
    "rubricId" TEXT NOT NULL,
    "totalScore" DOUBLE PRECISION NOT NULL,
    "blinded" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "human_grades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "human_criterion_scores" (
    "id" TEXT NOT NULL,
    "humanGradeId" TEXT NOT NULL,
    "criterionId" TEXT NOT NULL,
    "pointsAwarded" DOUBLE PRECISION NOT NULL,
    "comment" TEXT,

    CONSTRAINT "human_criterion_scores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_participantCode_key" ON "users"("participantCode");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "questions_slug_key" ON "questions"("slug");

-- CreateIndex
CREATE INDEX "questions_track_isActive_idx" ON "questions"("track", "isActive");

-- CreateIndex
CREATE INDEX "rubrics_questionId_status_idx" ON "rubrics"("questionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "rubrics_questionId_version_key" ON "rubrics"("questionId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "rubric_criteria_rubricId_key_key" ON "rubric_criteria"("rubricId", "key");

-- CreateIndex
CREATE INDEX "interview_sessions_userId_startedAt_idx" ON "interview_sessions"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "answers_sessionId_idx" ON "answers"("sessionId");

-- CreateIndex
CREATE INDEX "answers_status_idx" ON "answers"("status");

-- CreateIndex
CREATE UNIQUE INDEX "transcripts_answerId_key" ON "transcripts"("answerId");

-- CreateIndex
CREATE UNIQUE INDEX "transcript_term_audits_answerId_key" ON "transcript_term_audits"("answerId");

-- CreateIndex
CREATE UNIQUE INDEX "content_grades_answerId_key" ON "content_grades"("answerId");

-- CreateIndex
CREATE UNIQUE INDEX "content_criterion_scores_contentGradeId_criterionId_key" ON "content_criterion_scores"("contentGradeId", "criterionId");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_metrics_answerId_key" ON "delivery_metrics"("answerId");

-- CreateIndex
CREATE UNIQUE INDEX "human_grades_answerId_graderId_key" ON "human_grades"("answerId", "graderId");

-- CreateIndex
CREATE UNIQUE INDEX "human_criterion_scores_humanGradeId_criterionId_key" ON "human_criterion_scores"("humanGradeId", "criterionId");

-- AddForeignKey
ALTER TABLE "rubrics" ADD CONSTRAINT "rubrics_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rubrics" ADD CONSTRAINT "rubrics_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rubric_criteria" ADD CONSTRAINT "rubric_criteria_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "rubrics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_sessions" ADD CONSTRAINT "interview_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "interview_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "rubrics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transcripts" ADD CONSTRAINT "transcripts_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "answers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transcript_term_audits" ADD CONSTRAINT "transcript_term_audits_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "answers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_grades" ADD CONSTRAINT "content_grades_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "answers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_grades" ADD CONSTRAINT "content_grades_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "rubrics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_criterion_scores" ADD CONSTRAINT "content_criterion_scores_contentGradeId_fkey" FOREIGN KEY ("contentGradeId") REFERENCES "content_grades"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_criterion_scores" ADD CONSTRAINT "content_criterion_scores_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "rubric_criteria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_metrics" ADD CONSTRAINT "delivery_metrics_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "answers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "human_grades" ADD CONSTRAINT "human_grades_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "answers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "human_grades" ADD CONSTRAINT "human_grades_graderId_fkey" FOREIGN KEY ("graderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "human_grades" ADD CONSTRAINT "human_grades_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "rubrics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "human_criterion_scores" ADD CONSTRAINT "human_criterion_scores_humanGradeId_fkey" FOREIGN KEY ("humanGradeId") REFERENCES "human_grades"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "human_criterion_scores" ADD CONSTRAINT "human_criterion_scores_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "rubric_criteria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
