import type { Prisma } from '../generated/prisma/client.js';

/** Upload, retry and audio expiry share this lock, held until transaction commit. */
export async function lockSession(tx: Prisma.TransactionClient, sessionId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM interview_sessions WHERE id = ${sessionId} FOR UPDATE`;
}
