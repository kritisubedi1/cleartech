ALTER TABLE "answers"
  ADD COLUMN "errorCode" TEXT,
  ADD COLUMN "transcriptionJobId" TEXT,
  ADD COLUMN "transcriptionModel" TEXT,
  ADD COLUMN "audioExpiresAt" TIMESTAMP(3);
