// Size budgets for the shipped single file. Fails (exit 1) when over.
//   node scripts/harness/budget.mjs [built.html]     default: dist/index.html
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const MAX_HTML = 6 * 1024 * 1024; // raised from 3.5 MB when the owner asked for many more building types
const file = path.resolve(process.argv[2] || path.join(ROOT, 'dist/index.html'));
if (!fs.existsSync(file)) { console.error(`✗ ${file} not found — run a build first`); process.exit(1); }

const kb = (n) => (n / 1024).toFixed(1).padStart(8) + ' KB';
const html = fs.statSync(file).size;
const glbDir = path.join(ROOT, 'assets/glb');
const cats = {};
let glbTotal = 0;
const over = [];
if (fs.existsSync(glbDir)) {
  for (const f of fs.readdirSync(glbDir).filter((f) => f.endsWith('.glb'))) {
    const size = fs.statSync(path.join(glbDir, f)).size;
    const name = f.slice(0, -4);
    glbTotal += size;
    (cats[name.split('_')[0]] ??= { n: 0, size: 0 }).size += size;
    cats[name.split('_')[0]].n++;
    const cat = path.join(ROOT, 'assets/catalog', `${name}.json`);
    const max = fs.existsSync(cat) ? JSON.parse(fs.readFileSync(cat, 'utf8')).maxKb : null;
    if (max && size > max * 1024) over.push(`${name}: ${(size / 1024).toFixed(1)} KB > ${max} KB`);
  }
}
console.log(`single file  ${kb(html)}  of ${kb(MAX_HTML)}  (${((html / MAX_HTML) * 100).toFixed(0)}%)`);
console.log(`asset GLBs   ${kb(glbTotal)}  raw, before deflate+base64`);
for (const [c, v] of Object.entries(cats).sort((a, b) => b[1].size - a[1].size)) console.log(`  ${c.padEnd(8)} ${kb(v.size)}  ${v.n} files`);
for (const o of over) console.log(`✗ over asset budget — ${o}`);
if (html > MAX_HTML) console.log(`✗ single file is over budget by ${kb(html - MAX_HTML)}`);
process.exit(html > MAX_HTML || over.length ? 1 : 0);
