import { addGrader, type AddGraderDb } from './add-grader.js';

function fakeDb(existing: { role: string; sessions: number } | null) {
  const state = {
    users: [] as Array<Record<string, unknown>>,
    accounts: [] as Array<Record<string, unknown>>,
    updates: [] as Array<Record<string, unknown>>,
  };
  const db: AddGraderDb = {
    loginAccount: {
      findUnique: async ({ where }) => {
        state.accounts.push({ looked: where.emailHash });
        return existing
          ? { id: 'acc', user: { id: 'u1', role: existing.role, _count: { sessions: existing.sessions } } }
          : null;
      },
      upsert: async (args) => void state.accounts.push(args.create),
    },
    user: {
      create: async ({ data }) => (state.users.push(data), { id: 'new' }),
      update: async (args) => void state.updates.push(args.data),
    },
  };
  return { db, state };
}

describe('addGrader', () => {
  it('creates an evaluator and stores only the email hash', async () => {
    const { db, state } = fakeDb(null);
    expect(await addGrader(db, 'secret', ' Grader@MUN.ca ', 'Grader A')).toBe('created');
    expect(state.users).toEqual([{ role: 'GRADER', displayName: 'Grader A' }]);
    expect(JSON.stringify(state)).not.toContain('grader@mun.ca');
  });

  it('turns an empty student login into an evaluator', async () => {
    const { db, state } = fakeDb({ role: 'PARTICIPANT', sessions: 0 });
    expect(await addGrader(db, 's', 'a@mun.ca', 'Grader B')).toBe('converted');
    expect(state.updates[0]).toMatchObject({ role: 'GRADER', participantCode: null });
  });

  it('refuses an email that already has student practice data', async () => {
    const { db } = fakeDb({ role: 'PARTICIPANT', sessions: 2 });
    await expect(addGrader(db, 's', 'a@mun.ca', 'Grader B')).rejects.toThrow(/practise as a student/);
  });

  it('can make an admin, who can also open the Results page', async () => {
    const { db, state } = fakeDb(null);
    expect(await addGrader(db, 's', 'lead@mun.ca', 'Research lead', 'ADMIN')).toBe('created');
    expect(state.users).toEqual([{ role: 'ADMIN', displayName: 'Research lead' }]);
  });

  it('changes the role of an existing evaluator', async () => {
    const { db, state } = fakeDb({ role: 'GRADER', sessions: 0 });
    expect(await addGrader(db, 's', 'a@mun.ca', 'Lead', 'ADMIN')).toBe('renamed');
    expect(state.updates[0]).toEqual({ role: 'ADMIN', displayName: 'Lead' });
  });

  it('rejects non-MUN emails and email-looking names', async () => {
    const { db } = fakeDb(null);
    await expect(addGrader(db, 's', 'a@gmail.com', 'A')).rejects.toThrow();
    await expect(addGrader(db, 's', 'a@mun.ca', 'a@mun.ca')).rejects.toThrow(/not an email/);
  });
});
