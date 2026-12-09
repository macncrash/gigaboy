// Fails when a package branch touches files it does not own.
//   node scripts/harness/ownership-check.mjs --package <id> [--base overhaul]
// Ownership lives in docs/overhaul/ownership.json:
//   { "shared": [globs anyone may edit], "packages": { "<id>": { "owns": [globs] } } }
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const id = opt('--package');
const base = opt('--base', 'overhaul');
const own = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/overhaul/ownership.json'), 'utf8'));
const pkg = own.packages[id];
if (!pkg) { console.error(`✗ unknown package "${id}". Known: ${Object.keys(own.packages).join(', ')}`); process.exit(1); }

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const changed = new Set([
  ...git('diff', '--name-only', `${base}...HEAD`),
  ...git('diff', '--name-only', 'HEAD'),
  ...git('ls-files', '--others', '--exclude-standard'),
]);
const globs = [...pkg.owns, ...(own.shared ?? [])];
changed.delete('node_modules'); // the symlink a package worktree is set up with
const bad = [...changed].filter((f) => !globs.some((g) => path.matchesGlob(f, g)));
console.log(`${id}: ${changed.size} changed file(s), ${bad.length} outside ownership`);
for (const f of bad) console.log(`✗ ${f}`);
if (bad.length) console.log('Revert these, or list the change you need under contractRequests in your report.');
process.exit(bad.length ? 1 : 0);
