#!/usr/bin/env node
/**
 * One-time GitHub setup from project/plan.json:
 *   labels, milestones (with due dates), one issue per task (assigned + labelled),
 *   and optionally a GitHub Project board.
 *
 * Prereqs: GitHub CLI (`gh auth login`), repo already created and pushed.
 * 1. Fill in each member's "github" username in project/plan.json
 * 2. node scripts/github-bootstrap.mjs <owner/repo> [--project] [--dry-run]
 *
 * Safe to re-run: labels are upserted, milestones and issues with the same title are skipped.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const [repo, ...flags] = process.argv.slice(2);
const DRY = flags.includes('--dry-run');
const PROJECT = flags.includes('--project');
if (!repo || !repo.includes('/')) {
  console.error('Usage: node scripts/github-bootstrap.mjs <owner/repo> [--project] [--dry-run]');
  process.exit(1);
}
const plan = JSON.parse(readFileSync(new URL('../project/plan.json', import.meta.url), 'utf8'));

function gh(args, { json = false } = {}) {
  if (DRY) {
    console.log('[dry-run] gh', args.join(' '));
    return json ? [] : '';
  }
  const out = execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return json ? JSON.parse(out || '[]') : out.trim();
}

// ---- labels ----
for (const l of plan.labels) {
  gh(['label', 'create', l.name, '--repo', repo, '--color', l.color, '--force']);
}
console.log(`labels: ${plan.labels.length}`);

// ---- milestones ----
const existingMs = gh(['api', `repos/${repo}/milestones?state=all&per_page=100`], { json: true });
const msNumber = {};
for (const m of plan.milestones) {
  const found = existingMs.find((x) => x.title === m.title);
  if (found) {
    msNumber[m.id] = found.number;
    continue;
  }
  const created = gh(
    ['api', `repos/${repo}/milestones`, '-f', `title=${m.title}`, '-f', `description=${m.goal}`, '-f', `due_on=${m.due}T23:59:00Z`],
    { json: true },
  );
  msNumber[m.id] = created.number;
}
console.log(`milestones: ${plan.milestones.length}`);

// ---- issues ----
const existingIssues = gh(['issue', 'list', '--repo', repo, '--state', 'all', '--limit', '500', '--json', 'title'], { json: true });
const have = new Set(existingIssues.map((i) => i.title));
const allUsers = Object.values(plan.members).map((m) => m.github).filter(Boolean);
let created = 0;
for (const t of plan.tasks) {
  const title = `[${t.m}] ${t.title}`;
  if (have.has(title)) continue;
  const ms = plan.milestones.find((m) => m.id === t.m);
  const body = `${t.body}\n\n**Definition of done:** ${t.done}\n\n**Owner:** ${
    t.owner === 'all' ? 'whole team' : plan.members[t.owner].name
  }\n**Due:** ${ms.due} (${ms.title})\n\n_Created from project/plan.json task #${t.id}_`;
  const args = ['issue', 'create', '--repo', repo, '--title', title, '--body', body, '--milestone', ms.title];
  for (const l of t.labels) args.push('--label', l);
  const assignees = t.owner === 'all' ? allUsers : [plan.members[t.owner].github].filter(Boolean);
  for (const a of assignees) args.push('--assignee', a);
  gh(args);
  created++;
}
console.log(`issues created: ${created} (skipped ${plan.tasks.length - created} existing)`);

// ---- optional project board ----
if (PROJECT) {
  const owner = repo.split('/')[0];
  const proj = gh(['project', 'create', '--owner', owner, '--title', 'ClearTech Capstone', '--format', 'json'], { json: true });
  if (!DRY) {
    const issues = gh(['issue', 'list', '--repo', repo, '--state', 'open', '--limit', '500', '--json', 'url'], { json: true });
    for (const i of issues) gh(['project', 'item-add', String(proj.number), '--owner', owner, '--url', i.url]);
    console.log(`project board #${proj.number} created with ${issues.length} issues. Add a Board view grouped by Status in the web UI.`);
  }
}
if (allUsers.length === 0) console.warn('\nNOTE: no GitHub usernames in project/plan.json, so issues were created unassigned.');
