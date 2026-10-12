-- AlterTable
ALTER TABLE "answers" ADD COLUMN     "attempt" INTEGER NOT NULL DEFAULT 1;

-- old dev data can have repeats, number them so the unique index works
UPDATE "answers" a
SET "attempt" = n.rn
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "sessionId", "questionId" ORDER BY "createdAt", "id") AS rn
  FROM "answers"
) n
WHERE a."id" = n."id";

-- CreateIndex
CREATE UNIQUE INDEX "answers_sessionId_questionId_attempt_key" ON "answers"("sessionId", "questionId", "attempt");
