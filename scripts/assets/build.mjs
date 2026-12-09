// npm run assets [-- --only a,b] [--preview] [--force]
// Blender script -> assets/.cache/raw/<name>.glb -> optimised assets/glb/<name>.glb
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { optimize } from './optimize.mjs';
import { checkAsset } from './check.mjs';

const run = promisify(execFile);
const ROOT = path.resolve(import.meta.dirname, '../..');
const A = (...p) => path.join(ROOT, 'assets', ...p);
const BLENDER = process.env.BLENDER || 'blender';
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;

const scripts = fs.globSync('blender/assets/*/*.py', { cwd: A() })
  .filter((f) => !path.basename(f).startsWith('_') && !f.includes('/spike/'))
  .map((f) => ({ name: path.basename(f, '.py'), file: A(f) }))
  .filter((s) => !only || only.includes(s.name))
  .sort((a, b) => a.name.localeCompare(b.name));
if (only) for (const n of only) if (!scripts.find((s) => s.name === n)) { console.error(`no script for asset "${n}"`); process.exit(1); }

const libHash = createHash('sha1');
for (const f of [...fs.globSync('blender/lib/gb/*.py', { cwd: A() }).sort(), 'blender/run.py', 'art/palette.json'])
  libHash.update(fs.readFileSync(A(f)));
const LIB = libHash.digest('hex');
const hashFile = A('.cache/hashes.json');
fs.mkdirSync(A('.cache/raw'), { recursive: true });
fs.mkdirSync(A('glb'), { recursive: true });
const hashes = fs.existsSync(hashFile) ? JSON.parse(fs.readFileSync(hashFile, 'utf8')) : {};

async function buildOne({ name, file }) {
  const dir = path.dirname(file);
  const h = createHash('sha1').update(LIB);
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.py') && (f === `${name}.py` || f.startsWith('_'))).sort()) h.update(fs.readFileSync(path.join(dir, f)));
  const cat = A('catalog', `${name}.json`);
  if (fs.existsSync(cat)) h.update(fs.readFileSync(cat));
  const hash = h.digest('hex');
  const out = A('glb', `${name}.glb`);
  if (!flag('--force') && !flag('--preview') && hashes[name] === hash && fs.existsSync(out)) return { name, skipped: true };
  const raw = A('.cache/raw', `${name}.glb`);
  const cmd = ['-b', '--factory-startup', '-noaudio', '--python-exit-code', '1', '--python', A('blender/run.py'), '--', '--asset', name, '--out', raw];
  if (flag('--preview')) cmd.push('--preview', A('previews', name));
  try {
    const { stdout } = await run(BLENDER, cmd, { maxBuffer: 64 << 20 });
    if (!/GB_RESULT/.test(stdout)) throw new Error(stdout.slice(-2000));
  } catch (e) {
    const text = `${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message}`;
    return { name, error: text.split('\n').filter((l) => !/INFO|^\s*$/.test(l)).slice(-25).join('\n') };
  }
  const kind = /^KIND\s*=\s*['"](\w+)['"]/m.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? 'static';
  await optimize(raw, out, { kind });
  const problems = await checkAsset(name);
  hashes[name] = hash;
  return { name, kb: (fs.statSync(out).size / 1024).toFixed(1), rawKb: (fs.statSync(raw).size / 1024).toFixed(1), problems };
}

const queue = [...scripts];
const results = [];
const workers = Array.from({ length: Math.max(1, Math.min(queue.length, Math.floor(os.cpus().length / 2))) }, async () => {
  while (queue.length) results.push(await buildOne(queue.shift()));
});
await Promise.all(workers);
fs.writeFileSync(hashFile, JSON.stringify(hashes, null, 1));
let failed = 0;
for (const r of results.sort((a, b) => a.name.localeCompare(b.name))) {
  if (r.error) { failed++; console.log(`✗ ${r.name}\n${r.error}`); }
  else if (r.skipped) console.log(`· ${r.name} (unchanged)`);
  else {
    console.log(`✓ ${r.name}  ${r.kb} KB (raw ${r.rawKb} KB)${flag('--preview') ? `  previews: assets/previews/${r.name}/` : ''}`);
    for (const p of r.problems) { console.log(`    ${p.level === 'error' ? '✗' : '!'} ${p.msg}`); if (p.level === 'error') failed++; }
  }
}
process.exit(failed ? 1 : 0);
