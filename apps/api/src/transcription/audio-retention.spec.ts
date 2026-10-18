import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AudioRetentionService } from './audio-retention.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const config = vi.hoisted(() => ({ AUDIO_STORAGE_DIR: '' }));
vi.mock('../config/env.js', () => ({ env: () => config }));

describe('audio deletion bookkeeping', () => {
  beforeEach(async () => {
    config.AUDIO_STORAGE_DIR = await mkdtemp(join(tmpdir(), 'ct-audio-retention-'));
  });
  afterEach(async () => {
    await rm(config.AUDIO_STORAGE_DIR, { recursive: true, force: true });
  });
  function setup() {
    const db = { answer: { update: vi.fn().mockResolvedValue({}) } };
    return { db, service: new AudioRetentionService(db as unknown as PrismaService) };
  }

  it('keeps the path and deadline if deletion fails, so cleanup can try again', async () => {
    const { service, db } = setup();
    // unlink cannot delete a directory on either Windows or Linux.
    await mkdir(join(config.AUDIO_STORAGE_DIR, 'a.webm'));
    expect(await service.remove('a', 'a.webm')).toBe(false);
    expect(db.answer.update).not.toHaveBeenCalled();
  });

  it('clears the DB path if audio was already removed before an interrupted DB update', async () => {
    const { service, db } = setup();
    expect(await service.remove('a', 'missing.webm')).toBe(true);
    expect(db.answer.update).toHaveBeenCalledWith({
      where: { id: 'a' },
      data: { audioPath: null, audioExpiresAt: null },
    });
  });

  it('refuses filesystem paths outside audio storage', () => {
    const { service } = setup();
    expect(() => service.filePath('../../outside.webm')).toThrow('Invalid audio storage path');
  });
});
