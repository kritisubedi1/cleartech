import { unlink } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import type { PrismaClient } from '../generated/prisma/client.js';

export type DeleteParticipantResult =
  | { status: 'NOT_FOUND' }
  | { status: 'NOT_A_PARTICIPANT'; role: string }
  | {
      status: 'PREVIEW' | 'DELETED';
      sessions: number;
      answers: number;
      audioFiles: number;
      /** Transcripts whose provider-hosted copy has not been deleted yet */
      providerCopies: number;
    };

/**
 * Removes everything we hold about one participant when they withdraw
 * (docs/data-retention.md). Without `confirm` it only counts what would go.
 * Provider copies and audio files are removed first, so a failure stops the run
 * before the database rows that point to them (and their job IDs) disappear.
 */
export async function deleteParticipant(
  prisma: PrismaClient,
  participantCode: string,
  opts: {
    confirm: boolean;
    audioRoot: string;
    /** Deletes a provider-hosted copy by job ID; normally the provider's deleteJob */
    deleteProviderCopy?: (jobId: string) => Promise<void>;
  },
): Promise<DeleteParticipantResult> {
  const user = await prisma.user.findUnique({
    where: { participantCode },
    select: {
      id: true,
      role: true,
      loginAccount: { select: { id: true, emailHash: true } },
      sessions: {
        select: {
          answers: {
            select: {
              audioPath: true,
              transcript: { select: { providerJobId: true, providerDeletedAt: true } },
            },
          },
        },
      },
    },
  });
  if (!user) return { status: 'NOT_FOUND' };
  // Graders and admins have codes too; their grades belong to other people's answers.
  if (user.role !== 'PARTICIPANT') return { status: 'NOT_A_PARTICIPANT', role: user.role };

  const answers = user.sessions.flatMap((s) => s.answers);
  const audioPaths = answers.flatMap((a) => (a.audioPath ? [a.audioPath] : []));
  const providerJobs = answers.flatMap((a) =>
    a.transcript?.providerJobId && !a.transcript.providerDeletedAt
      ? [a.transcript.providerJobId]
      : [],
  );
  const counts = {
    sessions: user.sessions.length,
    answers: answers.length,
    audioFiles: audioPaths.length,
    providerCopies: providerJobs.length,
  };
  if (!opts.confirm) return { status: 'PREVIEW', ...counts };

  if (opts.deleteProviderCopy)
    for (const jobId of providerJobs) await opts.deleteProviderCopy(jobId);

  for (const audioPath of audioPaths) {
    try {
      await unlink(audioFile(opts.audioRoot, audioPath));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
  }

  // Deleting the user cascades to sessions, answers, transcripts, grades and metrics.
  const login = user.loginAccount;
  await prisma.$transaction([
    ...(login
      ? [
          prisma.loginCode.deleteMany({ where: { emailHash: login.emailHash } }),
          prisma.loginAccount.delete({ where: { id: login.id } }),
        ]
      : []),
    prisma.user.delete({ where: { id: user.id } }),
  ]);
  return { status: 'DELETED', ...counts };
}

function audioFile(root: string, audioPath: string): string {
  const base = resolve(root);
  const target = resolve(base, audioPath);
  const rel = relative(base, target);
  if (!rel || rel.startsWith('..') || isAbsolute(rel))
    throw new Error('Invalid audio storage path');
  return target;
}
