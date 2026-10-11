// In-memory stand-in for the three login tables, so auth tests run without Postgres.
// Only implements the queries AuthService actually makes.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
let seq = 0;
const id = () => `id${++seq}`;

const matches = (row: Row, where: Row = {}) =>
  Object.entries(where).every(([k, v]) => {
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('gt' in v) return row[k] > v.gt;
      if ('lt' in v) return row[k] < v.lt;
    }
    return row[k] === v;
  });

export function fakeAuthPrisma() {
  const codes: Row[] = [];
  const accounts: Row[] = [];
  const sessions: Row[] = [];
  const users: Row[] = [];
  return {
    codes,
    accounts,
    sessions,
    users,
    user: {
      findMany: async ({ where }: Row) =>
        users.filter((u) => u.participantCode?.startsWith(where.participantCode.startsWith)),
      create: async ({ data }: Row) => {
        if (users.some((u) => u.participantCode === data.participantCode))
          throw Object.assign(new Error('unique'), { code: 'P2002' });
        const r = {
          id: id(),
          consentVersion: null,
          consentGivenAt: null,
          createdAt: new Date(),
          ...data,
        };
        users.push(r);
        return r;
      },
      findUniqueOrThrow: async ({ where }: Row) => {
        const u = users.find((x) => x.id === where.id);
        if (!u) throw Object.assign(new Error('not found'), { code: 'P2025' });
        return u;
      },
      update: async ({ where, data }: Row) =>
        Object.assign(
          users.find((x) => x.id === where.id)!,
          data,
        ),
    },
    loginCode: {
      count: async ({ where }: Row) => codes.filter((r) => matches(r, where)).length,
      create: async ({ data }: Row) => {
        const r = { id: id(), attempts: 0, usedAt: null, createdAt: new Date(), ...data };
        codes.push(r);
        return r;
      },
      updateMany: async ({ where, data }: Row) => {
        const hit = codes.filter((r) => matches(r, where));
        hit.forEach((r) => Object.assign(r, data));
        return { count: hit.length };
      },
      update: async ({ where, data }: Row) => {
        const r = codes.find((c) => c.id === where.id)!;
        for (const [k, v] of Object.entries(data))
          r[k] = v && typeof v === 'object' && 'increment' in v ? r[k] + v.increment : v;
        return r;
      },
      deleteMany: async ({ where }: Row) => {
        const before = codes.length;
        for (let i = codes.length - 1; i >= 0; i--)
          if (matches(codes[i], where)) codes.splice(i, 1);
        return { count: before - codes.length };
      },
      findFirst: async ({ where }: Row) =>
        codes.filter((r) => matches(r, where)).sort((a, b) => b.createdAt - a.createdAt)[0] ?? null,
    },
    loginAccount: {
      upsert: async ({ where, create, update }: Row) => {
        const found = accounts.find((a) => a.emailHash === where.emailHash);
        if (found) return Object.assign(found, update);
        const r = { id: id(), userId: null, createdAt: new Date(), ...create };
        accounts.push(r);
        return r;
      },
      update: async ({ where, data }: Row) =>
        Object.assign(
          accounts.find((a) => a.id === where.id)!,
          data,
        ),
    },
    authSession: {
      create: async ({ data }: Row) => {
        const r = { id: id(), createdAt: new Date(), ...data };
        sessions.push(r);
        return r;
      },
      findUnique: async ({ where }: Row) => {
        const s = sessions.find((x) => x.tokenHash === where.tokenHash);
        if (!s) return null;
        const account = accounts.find((a) => a.id === s.accountId) ?? { userId: null };
        return { ...s, account: { userId: account.userId } };
      },
      deleteMany: async ({ where }: Row) => {
        const before = sessions.length;
        for (let i = sessions.length - 1; i >= 0; i--)
          if (matches(sessions[i], where)) sessions.splice(i, 1);
        return { count: before - sessions.length };
      },
    },
  };
}
