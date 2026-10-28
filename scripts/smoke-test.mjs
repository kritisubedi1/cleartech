#!/usr/bin/env node
// Quick check that a running ClearTech stack works. It only reads, nothing is changed.
//   npm run smoke
//   WEB_URL=http://localhost:5173 API_URL=http://localhost:3000 npm run smoke
const WEB = process.env.WEB_URL ?? 'http://localhost:5173';
const API = process.env.API_URL ?? 'http://localhost:3000';

const checks = [
  [
    'API is up and can reach the database',
    async () => {
      const res = await fetch(`${API}/health`);
      const body = await res.json();
      return res.status === 200 && body.status === 'ok';
    },
  ],
  [
    'Web app loads',
    async () => {
      const res = await fetch(WEB);
      return res.status === 200 && (await res.text()).includes('id="root"');
    },
  ],
  ['Student pages need a login', async () => (await fetch(`${API}/questions`)).status === 401],
  [
    'Admin exports need the admin token',
    async () => (await fetch(`${API}/admin/export/criterion-scores.csv`)).status === 401,
  ],
  [
    'Security headers are set',
    async () => {
      const res = await fetch(`${API}/health`);
      return (
        res.headers.get('x-content-type-options') === 'nosniff' && !res.headers.has('x-powered-by')
      );
    },
  ],
];

let failed = 0;
for (const [name, check] of checks) {
  let ok = false;
  try {
    ok = await check();
  } catch {
    ok = false;
  }
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
