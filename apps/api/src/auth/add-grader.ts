import { MunEmailSchema } from '@cleartech/shared';
import { hashEmail } from './auth-crypto.js';

/** The few Prisma calls addGrader needs, so it can be tested without a database. */
export interface AddGraderDb {
  loginAccount: {
    findUnique(args: {
      where: { emailHash: string };
      select: { id: true; user: { select: { id: true; role: true; _count: { select: { sessions: true } } } } };
    }): Promise<{
      id: string;
      user: { id: string; role: string; _count: { sessions: number } } | null;
    } | null>;
    upsert(args: {
      where: { emailHash: string };
      create: { emailHash: string; userId: string };
      update: { userId: string };
    }): Promise<unknown>;
  };
  user: {
    create(args: { data: { role: EvaluatorRole; displayName: string }; select: { id: true } }): Promise<{ id: string }>;
    update(args: {
      where: { id: string };
      data: {
        role?: EvaluatorRole;
        displayName: string;
        participantCode?: null;
        consentVersion?: null;
        consentGivenAt?: null;
      };
    }): Promise<unknown>;
  };
}

export type AddGraderResult = 'created' | 'converted' | 'renamed';

/** GRADER marks answers blind. ADMIN can also open the Results page, which shows AI scores. */
export type EvaluatorRole = 'GRADER' | 'ADMIN';

/**
 * Makes a MUN email an evaluator account. Only the email's HMAC hash is stored, exactly
 * like a student login, so the address itself never reaches the database.
 *
 * Refuses if the email already belongs to a student with practice data, so research
 * data never gets mixed up with evaluator accounts.
 */
export async function addGrader(
  db: AddGraderDb,
  secret: string,
  rawEmail: string,
  rawName: string,
  role: EvaluatorRole = 'GRADER',
): Promise<AddGraderResult> {
  const email = MunEmailSchema.parse(rawEmail);
  const displayName = rawName.trim();
  if (!displayName) throw new Error('Give the evaluator a display name, e.g. "Grader A".');
  if (displayName.includes('@')) throw new Error('Use a name, not an email address, as the display name.');

  const emailHash = hashEmail(secret, email);
  const account = await db.loginAccount.findUnique({
    where: { emailHash },
    select: { id: true, user: { select: { id: true, role: true, _count: { select: { sessions: true } } } } },
  });
  const user = account?.user;

  if (user && user.role !== 'PARTICIPANT') {
    await db.user.update({ where: { id: user.id }, data: { role, displayName } });
    return 'renamed';
  }
  if (user && user._count.sessions > 0)
    throw new Error(
      'This email has already been used to practise as a student. Use a different MUN email for grading.',
    );
  if (user) {
    // logged in once but never practised: turn that empty participant into the evaluator
    await db.user.update({
      where: { id: user.id },
      data: { role, displayName, participantCode: null, consentVersion: null, consentGivenAt: null },
    });
    return 'converted';
  }

  const created = await db.user.create({ data: { role, displayName }, select: { id: true } });
  await db.loginAccount.upsert({
    where: { emailHash },
    create: { emailHash, userId: created.id },
    update: { userId: created.id },
  });
  return 'created';
}
