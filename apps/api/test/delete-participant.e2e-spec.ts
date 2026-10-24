/**
 * Withdrawal (CT-28): deleting one participant removes all their data and nothing else.
 * Needs the same Postgres + migrations + seed as the other e2e tests.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../src/config/env.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { createParticipant } from '../src/participants/participant-codes.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { deleteParticipant } from '../src/participants/delete-participant.js';

describe('deleteParticipant (withdrawal)', () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: env().DATABASE_URL }),
  });
  const audioRoot = env().AUDIO_STORAGE_DIR;
  const createdIds: string[] = [];
  const createdAudio: string[] = [];

  afterAll(async () => {
    await prisma.loginCode.deleteMany({ where: { emailHash: { startsWith: 'e2e-withdraw-' } } });
    await prisma.loginAccount.deleteMany({ where: { emailHash: { startsWith: 'e2e-withdraw-' } } });
    await prisma.user.deleteMany({ where: { id: { in: createdIds } } });
    for (const f of createdAudio) rmSync(join(audioRoot, f), { force: true });
    await prisma.$disconnect();
  });

  // A participant with a login, one answered question, a transcript and a saved recording.
  async function participantWithAnswer() {
    const { id } = await createParticipant(prisma as unknown as PrismaService);
    createdIds.push(id);
    const user = await prisma.user.findUniqueOrThrow({ where: { id } });
    const emailHash = `e2e-withdraw-${id}`;
    const login = await prisma.loginAccount.create({ data: { emailHash, userId: id } });
    await prisma.authSession.create({
      data: { tokenHash: `t-${id}`, accountId: login.id, expiresAt: new Date(Date.now() + 60_000) },
    });
    await prisma.loginCode.create({ data: { emailHash, codeHash: 'x', expiresAt: new Date() } });

    const question = await prisma.question.findFirstOrThrow({ include: { rubrics: true } });
    const session = await prisma.interviewSession.create({
      data: { userId: id, track: question.track },
    });
    const audioPath = `e2e-withdraw-${id}.webm`;
    mkdirSync(audioRoot, { recursive: true });
    writeFileSync(join(audioRoot, audioPath), 'audio');
    createdAudio.push(audioPath);
    const answer = await prisma.answer.create({
      data: {
        sessionId: session.id,
        questionId: question.id,
        rubricId: question.rubrics[0].id,
        audioPath,
      },
    });
    await prisma.transcript.create({ data: { answerId: answer.id, text: 'hello', words: [] } });
    return { id, code: user.participantCode!, emailHash, answerId: answer.id, audioPath };
  }

  it('only previews without confirm', async () => {
    const p = await participantWithAnswer();
    const result = await deleteParticipant(prisma, p.code, { confirm: false, audioRoot });
    expect(result).toEqual({
      status: 'PREVIEW',
      sessions: 1,
      answers: 1,
      audioFiles: 1,
      providerCopies: 0,
    });
    expect(await prisma.user.findUnique({ where: { id: p.id } })).not.toBeNull();
    expect(existsSync(join(audioRoot, p.audioPath))).toBe(true);
  });

  it("deletes the participant's data, audio and login, and leaves others alone", async () => {
    const leaving = await participantWithAnswer();
    const staying = await participantWithAnswer();

    const result = await deleteParticipant(prisma, leaving.code, { confirm: true, audioRoot });

    expect(result).toEqual({
      status: 'DELETED',
      sessions: 1,
      answers: 1,
      audioFiles: 1,
      providerCopies: 0,
    });
    expect(await prisma.user.findUnique({ where: { id: leaving.id } })).toBeNull();
    expect(await prisma.answer.findUnique({ where: { id: leaving.answerId } })).toBeNull();
    expect(await prisma.transcript.count({ where: { answerId: leaving.answerId } })).toBe(0);
    expect(await prisma.loginAccount.count({ where: { emailHash: leaving.emailHash } })).toBe(0);
    expect(await prisma.loginCode.count({ where: { emailHash: leaving.emailHash } })).toBe(0);
    expect(existsSync(join(audioRoot, leaving.audioPath))).toBe(false);

    expect(await prisma.answer.findUnique({ where: { id: staying.answerId } })).not.toBeNull();
    expect(await prisma.loginAccount.count({ where: { emailHash: staying.emailHash } })).toBe(1);
    expect(existsSync(join(audioRoot, staying.audioPath))).toBe(true);
  });

  it('deletes pending AssemblyAI copies first, and stops if that fails', async () => {
    const p = await participantWithAnswer();
    await prisma.transcript.update({
      where: { answerId: p.answerId },
      data: { providerJobId: `job-${p.id}` },
    });

    const failing = vi.fn().mockRejectedValue(new Error('provider down'));
    await expect(
      deleteParticipant(prisma, p.code, { confirm: true, audioRoot, deleteProviderCopy: failing }),
    ).rejects.toThrow('provider down');
    expect(await prisma.user.findUnique({ where: { id: p.id } })).not.toBeNull();
    expect(existsSync(join(audioRoot, p.audioPath))).toBe(true);

    const deleteProviderCopy = vi.fn().mockResolvedValue(undefined);
    const result = await deleteParticipant(prisma, p.code, {
      confirm: true,
      audioRoot,
      deleteProviderCopy,
    });
    expect(deleteProviderCopy).toHaveBeenCalledWith(`job-${p.id}`);
    expect(result).toMatchObject({ status: 'DELETED', providerCopies: 1 });
    expect(await prisma.user.findUnique({ where: { id: p.id } })).toBeNull();
  });

  it('skips AssemblyAI copies that were already deleted', async () => {
    const p = await participantWithAnswer();
    await prisma.transcript.update({
      where: { answerId: p.answerId },
      data: { providerJobId: `job-${p.id}`, providerDeletedAt: new Date() },
    });
    const deleteProviderCopy = vi.fn();
    const result = await deleteParticipant(prisma, p.code, {
      confirm: true,
      audioRoot,
      deleteProviderCopy,
    });
    expect(deleteProviderCopy).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'DELETED', providerCopies: 0 });
  });

  it('refuses graders and unknown codes', async () => {
    const grader = await prisma.user.create({
      data: { role: 'GRADER', participantCode: `G-e2e-${Date.now()}` },
    });
    createdIds.push(grader.id);

    expect(
      await deleteParticipant(prisma, grader.participantCode!, { confirm: true, audioRoot }),
    ).toEqual({ status: 'NOT_A_PARTICIPANT', role: 'GRADER' });
    expect(await prisma.user.findUnique({ where: { id: grader.id } })).not.toBeNull();
    expect(await deleteParticipant(prisma, 'P-none', { confirm: true, audioRoot })).toEqual({
      status: 'NOT_FOUND',
    });
  });
});
