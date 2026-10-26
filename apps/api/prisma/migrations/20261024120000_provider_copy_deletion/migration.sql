-- Records when the speech-to-text provider's hosted copy of a transcript was deleted.
-- Existing rows start as NULL, so the cleanup sweep also removes older hosted copies.
ALTER TABLE "transcripts" ADD COLUMN "providerDeletedAt" TIMESTAMP(3);
