// research tables should only know people by participant code
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..');
const schema = readFileSync(join(src, '../prisma/schema.prisma'), 'utf8');

// login tables + User (graders have an email there, students don't)
const NOT_RESEARCH = new Set(['User', 'LoginAccount', 'LoginCode', 'AuthSession']);

describe('research data privacy', () => {
  it('no research table has an email or name column', () => {
    const models = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)];
    expect(models.length).toBeGreaterThan(5);
    for (const [, name, body] of models) {
      if (NOT_RESEARCH.has(name)) continue;
      expect(body, name).not.toMatch(/^\s+(email|emailHash|name|firstName|lastName|munId)\s/im);
    }
  });

  it('evaluator screens and exports never touch login data', () => {
    // The evaluator screen may ask SessionGuard "who is logged in?" (that's how each
    // evaluator grades as themselves), but it must never read the login tables, which
    // are the only place a participant code could be linked back to an email.
    const dir = join(src, 'human-grading');
    const files = readdirSync(dir).filter((n) => n.endsWith('.ts') && !n.endsWith('.spec.ts'));
    for (const f of files) {
      const code = readFileSync(join(dir, f), 'utf8');
      expect(code, f).not.toMatch(/loginAccount|loginCode|emailHash|authSession/);
      expect(code, f).not.toMatch(/from '\.\.\/auth\/(?!session\.guard\.js')/);
    }
  });

  it('student sessions are created from the login, not from a code the student types', () => {
    const code = readFileSync(join(src, 'sessions/sessions.controller.ts'), 'utf8');
    expect(code).not.toMatch(/body\.participantCode/);
  });
});
