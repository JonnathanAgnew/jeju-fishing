// Repository rules that a linter can't see: the locked invariants, CLAUDE.md's size, and the feature queue.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const LOCKED = 'tests/invariants.test.ts';
const CLAUDE_MD_MAX = 150;
const problems = [];
const git = (...args) => {
  try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
};

/** Where this work left main. Null outside a git checkout. */
function baseCommit() {
  for (const ref of ['origin/main', 'main']) {
    const base = git('merge-base', 'HEAD', ref);
    if (base) return base.trim();
  }
  return null;
}

function checkInvariants() {
  if (!existsSync(LOCKED)) {
    problems.push(`${LOCKED} is missing. ROOT CAUSE: the game's non-negotiable rules are no longer tested. FIX: restore it with \`git checkout origin/main -- ${LOCKED}\`.`);
    return;
  }
  const base = baseCommit();
  if (!base) {
    problems.push(`Can't find main to compare ${LOCKED} with. ROOT CAUSE: this checkout has no main branch. FIX: git fetch origin main:refs/remotes/origin/main`);
    return;
  }
  if (git('cat-file', '-e', `${base}:${LOCKED}`) === null) return; // new on this branch
  const removed = (git('diff', '--unified=0', '--ignore-space-at-eol', base, '--', LOCKED) ?? '').split('\n').filter((l) => /^-(?!--)/.test(l) && l.slice(1).trim());
  if (!removed.length) return;
  const approval = process.env.INVARIANTS_APPROVED?.trim();
  if (approval) { console.log(`! ${LOCKED}: ${removed.length} locked lines changed. Approved: ${approval}`); return; }
  problems.push([
    `${LOCKED}: ${removed.length} locked lines changed or removed since main.`,
    '  ROOT CAUSE: a failing invariant means the game broke a promise to its players; editing the test hides that.',
    `  FIX: restore the file (git checkout ${base.slice(0, 7)} -- ${LOCKED}) and fix the code in src/. Adding new lines is always fine.`,
    '  If the owner asked for the rule itself to change, they rerun with INVARIANTS_APPROVED="who and why" and the PR says so. Agents never set it themselves.',
    ...removed.slice(0, 8).map((l) => `    ${l}`),
  ].join('\n'));
}

function checkClaudeMd() {
  const lines = readFileSync('CLAUDE.md', 'utf8').trimEnd().split('\n').length;
  if (lines >= CLAUDE_MD_MAX) {
    problems.push(`CLAUDE.md is ${lines} lines, the limit is under ${CLAUDE_MD_MAX}. ROOT CAUSE: every session reads it, so history there crowds out the task. FIX: move how-it-was-built detail to docs/BUILD-NOTES.md, and turn rules into tests or lint checks.`);
  }
}

/** Every queue entry needs a spec with acceptance tests, and a ticked entry needs those tests to exist. */
function checkQueue() {
  const smoke = ['scripts/verify-smoke.mjs', ...(existsSync('scripts/smoke') ? readdirSync('scripts/smoke') : []).map((f) => `scripts/smoke/${f}`)].map((f) => readFileSync(f, 'utf8')).join('\n');
  const entries = [...readFileSync('docs/QUEUE.md', 'utf8').matchAll(/^- \[([ x])\] `(docs\/specs\/[^`]+)`/gm)];
  if (!entries.length) problems.push('docs/QUEUE.md has no entries. ROOT CAUSE: the checklist format changed. FIX: write entries as - [ ] `docs/specs/NN-name.md` — title.');
  // A built spec can retire an earlier one's picture by saying "`name.png` is retired". Maps each name to that spec's place.
  const retired = new Map(entries.flatMap(([, tick, spec], at) => (tick === 'x' && existsSync(spec)
    ? [...readFileSync(spec, 'utf8').matchAll(/`([\w-]+\.png)` is retired/g)].map((m) => [m[1], at]) : [])));
  const owner = new Map(); // the first spec to ask for each picture
  for (const [at, [, tick, spec]] of entries.entries()) {
    if (!existsSync(spec)) { problems.push(`${spec} is in docs/QUEUE.md but doesn't exist. ROOT CAUSE: the spec was moved or never written. FIX: write it or correct the path.`); continue; }
    const acceptance = readFileSync(spec, 'utf8').split(/^## Acceptance tests$/m)[1]?.split(/^## /m)[0] ?? '';
    const tests = [...new Set(acceptance.match(/tests\/[\w-]+\.test\.ts/g) ?? [])];
    const shots = [...new Set(acceptance.match(/\b[\w-]+\.png\b/g) ?? [])];
    for (const s of shots) if (!owner.has(s)) owner.set(s, at);
    if (!tests.length || !shots.length) {
      problems.push(`${spec} needs an "## Acceptance tests" section naming a tests/*.test.ts file and a .png screenshot. ROOT CAUSE: without them nobody can tell when the feature is done. FIX: add both.`);
    }
    if (tick !== 'x') continue;
    const missing = [...tests.filter((t) => !existsSync(t)), ...shots.filter((s) => !(retired.get(s) > owner.get(s)) && !smoke.includes(s.replace('.png', '')))];
    if (missing.length) {
      problems.push(`${spec} is ticked but its acceptance tests are missing: ${missing.join(', ')}. ROOT CAUSE: the feature was called done before its proof existed. FIX: add the unit tests, and take the screenshots in scripts/verify-smoke.mjs or scripts/smoke/.`);
    }
  }
}

/** Two doc comments in a row: something was put between the first one and the code it describes. */
function checkDocComments() {
  for (const dir of ['src', 'scripts', 'tests'].filter((d) => existsSync(d))) {
    for (const f of readdirSync(dir, { recursive: true }).filter((n) => /\.(ts|mjs)$/.test(n))) {
      const text = readFileSync(`${dir}/${f}`, 'utf8');
      for (const m of text.matchAll(/\*\/[ \t]*\n[ \t]*\/\*\*/g)) {
        problems.push(`${dir}/${f}:${text.slice(0, m.index).split('\n').length}: a doc comment with no code under it. ROOT CAUSE: something was inserted between the comment and the code it describes, so it now describes the wrong thing. FIX: move the comment back above its own code.`);
      }
    }
  }
}

checkInvariants();
checkClaudeMd();
checkQueue();
checkDocComments();
for (const p of problems) console.error(`✖ ${p}\n`);
if (problems.length) process.exit(1);
console.log('✓ Locked invariants, CLAUDE.md size, feature queue and doc comments');
