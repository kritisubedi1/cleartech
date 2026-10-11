import { CONSENT_VERSION } from '@cleartech/shared';
import { ApiException } from '../common/api-exception.js';
import type { PrismaService } from '../prisma/prisma.service.js';

// P01, P02, ... P99, P100 (no names, emails or MUN IDs)
export function nextParticipantCode(existing: Array<string | null>): string {
  let max = 0;
  for (const c of existing) {
    const m = /^P(\d+)$/.exec(c ?? '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `P${String(max + 1).padStart(2, '0')}`;
}

export async function createParticipant(prisma: PrismaService): Promise<{ id: string }> {
  // retry if two people log in for the first time at the same time
  for (let attempt = 0; attempt < 5; attempt++) {
    const taken = await prisma.user.findMany({
      where: { participantCode: { startsWith: 'P' } },
      select: { participantCode: true },
    });
    try {
      return await prisma.user.create({
        data: {
          role: 'PARTICIPANT',
          participantCode: nextParticipantCode(taken.map((u) => u.participantCode)),
        },
        select: { id: true },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002') throw e; // P2002 = code already taken
    }
  }
  throw new Error('Could not assign a participant code');
}

export function hasCurrentConsent(user: { consentVersion: string | null }): boolean {
  return user.consentVersion === CONSENT_VERSION;
}

export function requireConsent(user: { consentVersion: string | null }): void {
  if (!hasCurrentConsent(user))
    throw new ApiException(
      403,
      'CONSENT_REQUIRED',
      'Please read and accept the consent form before starting.',
    );
}
