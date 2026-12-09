// In-engine asset renders (real materials + lighting), headless, from file://.
//   npm run assets:lineup -- [--out dir] [--look morning|night] [name ...]
// With names: one 2x2 turntable PNG per asset. Without: turntables for every
// asset plus one true-scale line-up PNG per category.
//   --clip <clip> --t <seconds>   pose skinned assets
//   --with <asset[@x]>            add another asset to the turntable (e.g. the bike under the rider)
//   --street [cam,cam]            instead: the look-dev street at 1280x720 (cams: chase, porch, high, hero)
//   --house <name>                street mode: use this house model on every lot
//   --look a,b                    presets from src/render/presets.js (street mode takes a list)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from '../harness/chrome.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const valued = ['--out', '--look', '--clip', '--t', '--with', '--glb', '--street', '--house'];
const names = argv.filter((a, i) => !a.startsWith('--') && !valued.includes(argv[i - 1]));
const out = path.resolve(opt('--out', path.join(ROOT, 'assets/previews/_engine')));
const scratch = process.env.GB_SCRATCH || path.join(os.tmpdir(), `gb-viewer-${process.pid}`);
fs.mkdirSync(out, { recursive: true });

const env = { ...process.env, GB_OUT: path.join(scratch, 'viewer'), GB_CACHE: path.join(scratch, 'vitecache') };
if (opt('--glb')) env.GB_GLB_DIR = path.resolve(opt('--glb'));
execFileSync(path.join(ROOT, 'node_modules/.bin/vite'), ['build', '-c', path.join(ROOT, 'scripts/viewer/vite.config.mjs'), '--logLevel', 'warn'], { env, stdio: 'inherit', cwd: ROOT });

const browser = await launch();
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 960 });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('file://' + path.join(scratch, 'viewer/index.html'));
await page.waitForFunction('window.__viewer', { timeout: 60000 });
const list = await page.evaluate('window.__viewer.list()');
const look = opt('--look', 'golden_morning');
if (argv.includes('--street')) {
  const cams = (opt('--street') && !opt('--street').startsWith('--') ? opt('--street') : 'chase,porch,high,hero').split(',');
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluate('window.__viewer.resize()');
  for (const lk of look.split(',')) for (const cam of cams) {
    const res = await page.evaluate((a) => window.__viewer.street(a), { look: lk, cam, house: opt('--house') });
    const file = path.join(out, `street_${lk}_${cam}.png`);
    await page.screenshot({ path: file });
    console.log(`✓ ${file}  (${res.calls} calls, ${res.tris} tris)`);
  }
  if (errs.length) console.log('page errors:', errs);
  await browser.close();
  fs.rmSync(scratch, { recursive: true, force: true });
  process.exit(errs.length ? 1 : 0);
}
const renderable = list.filter((a) => a.tris > 0).map((a) => a.name);
const targets = names.length ? names : renderable;
const extra = opt('--with') ? opt('--with').split(',').map((s) => { const [n, x] = s.split('@'); return { name: n, x: +(x ?? 0) }; }) : [];
for (const name of targets) {
  const res = await page.evaluate((a) => window.__viewer.turntable(a), { name, look, clip: opt('--clip'), t: +opt('--t', 0), extra });
  if (res.error) { console.log(`✗ ${name}: ${res.error}`); continue; }
  const suffix = opt('--clip') ? `_${opt('--clip')}_${opt('--t', 0)}` : '';
  const file = path.join(out, `${name}${suffix}${look === 'golden_morning' ? '' : '_' + look}.png`);
  await page.screenshot({ path: file });
  console.log(`✓ ${file}  (${res.tris} tris)`);
}
if (!names.length) {
  const cats = {};
  for (const n of renderable) (cats[n.split('_')[0]] ??= []).push(n);
  for (const [cat, group] of Object.entries(cats)) {
    await page.evaluate((a) => window.__viewer.lineup(a), { names: group, look });
    const file = path.join(out, `lineup_${cat}.png`);
    await page.screenshot({ path: file });
    console.log(`✓ ${file}  (${group.join(', ')})`);
  }
}
if (errs.length) console.log('page errors:', errs);
await browser.close();
fs.rmSync(scratch, { recursive: true, force: true });
process.exit(errs.length ? 1 : 0);
