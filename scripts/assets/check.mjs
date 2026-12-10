// Validate built GLBs against the art rules and their catalogue contract.
//   node scripts/assets/check.mjs [name...]
import fs from 'node:fs';
import path from 'node:path';
import { inspect } from './optimize.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const A = (...p) => path.join(ROOT, 'assets', ...p);
export const MATERIALS = ['M_Base', 'M_Wood', 'M_Brick', 'M_Roof', 'M_Siding', 'M_Trim', 'M_CarPaint', 'M_Cloth', 'M_Skin', 'M_Metal', 'M_Glass', 'M_Emit'];
const MAT_LIMIT = { house: 7, apt: 7, shop: 7, bldg: 7, far: 3, veh: 5, char: 4, bot: 4, prop: 3, tree: 3, pickup: 3, proj: 3, fx: 2, train: 5 };
const NAME = /^[a-z][a-z0-9_]*$/;
const NODE = /^[A-Za-z0-9_]+$/;

export async function checkAsset(name) {
  const out = [];
  const err = (msg) => out.push({ level: 'error', msg });
  const warn = (msg) => out.push({ level: 'warn', msg });
  const file = A('glb', `${name}.glb`);
  if (!fs.existsSync(file)) return [{ level: 'error', msg: 'GLB not built' }];
  if (!NAME.test(name)) err(`asset name must match ${NAME}`);
  const info = await inspect(file);
  const catFile = A('catalog', `${name}.json`);
  const cat = fs.existsSync(catFile) ? JSON.parse(fs.readFileSync(catFile, 'utf8')) : null;
  if (!cat) warn('no catalogue contract (assets/catalog/<name>.json)');
  const kind = cat?.kind ?? 'static';
  for (const n of info.nodes) if (!NODE.test(n.name)) err(`node name "${n.name}" must use [A-Za-z0-9_] only (use _L/_R, never ".L")`);
  for (const m of info.materials) if (!MATERIALS.includes(m)) err(`material "${m}" is not in the library`);
  const limit = MAT_LIMIT[name.split('_')[0]] ?? 4;
  if (info.materials.length > limit) err(`${info.materials.length} materials (limit ${limit})`);
  if (info.textures) err('GLB contains textures (none allowed)');
  if (kind !== 'animlib' && info.missingColor) err(`${info.missingColor} primitive(s) without vertex colour COLOR_0`);
  if (kind !== 'animlib' && info.bounds && Math.abs(info.bounds.min[1]) > 0.06) warn(`lowest point is y=${info.bounds.min[1]} (origin should sit on the ground)`);
  if (cat) {
    const names = new Set(info.nodes.map((n) => n.name));
    for (const n of cat.nodes ?? []) if (!names.has(n)) err(`missing required node "${n}"`);
    for (const n of cat.variants ?? []) {
      if (!/^var_[a-z0-9_]+$/.test(n)) err(`variant "${n}" must be named var_<lowercase>`);
      else if (!names.has(n)) err(`missing variant node "${n}"`);
    }
    for (const [a, spec] of Object.entries(cat.anchors ?? {})) {
      const node = info.nodes.find((n) => n.name === `anchor_${a}`);
      if (!node) { err(`missing anchor_${a}`); continue; }
      if (Array.isArray(spec)) {
        const tol = cat.anchorTol ?? 0.25;
        if (spec.some((v, i) => Math.abs(v - node.t[i]) > tol)) err(`anchor_${a} at [${node.t}] but contract says [${spec}] ±${tol}`);
      }
    }
    if (cat.lots) {
      // Building frame (STYLE.md): the delivery target stays within reach of a
      // throw, clear of the penalty window, inside its 15 m slot.
      const at = (n) => info.nodes.find((x) => x.name === `anchor_${n}`)?.t;
      for (const [sfx, x0, x1] of cat.lots === 2 ? [['', -6, 6], ['_2', 8.5, 21.5]] : [['', -6, 6]]) {
        const porch = at(`porch${sfx}`), win = at(`window${sfx}`), mb = at(`mailbox${sfx}`);
        if (porch) {
          if (porch[2] > 0.05 || porch[2] < -0.65) err(`anchor_porch${sfx} is ${(-porch[2]).toFixed(2)} m behind the lot line (must be 0 - 0.6)`);
          if (porch[0] < x0 || porch[0] > x1) err(`anchor_porch${sfx} x=${porch[0].toFixed(2)} is outside its slot [${x0}, ${x1}]`);
          if (win && Math.abs(win[0] - porch[0]) < 2.6) err(`anchor_window${sfx} is ${Math.abs(win[0] - porch[0]).toFixed(2)} m from the porch along X (min 2.6)`);
          if (mb && Math.abs(mb[0] - porch[0]) < 1.5) err(`anchor_mailbox${sfx} is too close to the porch along X (min 1.5)`);
        }
        if (mb && Math.abs(mb[2] - 1.4) > 0.3) err(`anchor_mailbox${sfx} must be 1.4 m in front of the lot line (z=${mb[2].toFixed(2)})`);
      }
    }
    for (const c of cat.clips ?? []) if (!info.clips.includes(c)) err(`missing clip "${c}"`);
    if (cat.bones) for (const b of cat.bones) if (!info.bones.includes(b) && !names.has(b)) err(`missing bone "${b}"`);
    const budget = cat.tris ?? {};
    const lod1 = info.trisByNode.lod1 ?? 0;
    const lod0 = info.tris - lod1;
    if (budget.lod0 && lod0 > budget.lod0 * 1.1) err(`lod0 has ${lod0} tris (budget ${budget.lod0})`);
    if (budget.lod1 && lod1 > budget.lod1 * 1.1) err(`lod1 has ${lod1} tris (budget ${budget.lod1})`);
    if (budget.lod1 && !names.has('lod1')) err('contract requires a lod1 node');
    if (cat.size && info.bounds) {
      const got = info.bounds.max.map((v, i) => v - info.bounds.min[i]);
      cat.size.forEach((want, i) => { if (Math.abs(got[i] - want) > Math.max(0.12, want * 0.15)) warn(`size ${'xyz'[i]} is ${got[i].toFixed(2)} (contract ${want})`); });
    }
    const kb = fs.statSync(file).size / 1024;
    if (cat.maxKb && kb > cat.maxKb) err(`${kb.toFixed(0)} KB exceeds budget ${cat.maxKb} KB`);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const names = process.argv.slice(2).length ? process.argv.slice(2)
    : fs.readdirSync(A('glb')).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).sort();
  let bad = 0;
  for (const n of names) {
    const probs = await checkAsset(n);
    const errors = probs.filter((p) => p.level === 'error').length;
    bad += errors;
    console.log(`${errors ? '✗' : '✓'} ${n}`);
    for (const p of probs) console.log(`    ${p.level === 'error' ? '✗' : '!'} ${p.msg}`);
  }
  process.exit(bad ? 1 : 0);
}
