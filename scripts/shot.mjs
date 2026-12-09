// Deterministic screenshots of named scenarios against a file:// harness build.
//
//   node scripts/shot.mjs [scenario...] [--camera iso,chase] [--w 1280 --h 720]
//                         [--scratch dir] [--out shots] [--grid] [--no-build]
//
// No scenario (or "all") = every default scenario. PNGs go to <scratch>/<out>/
// and their paths are printed. --grid also writes a contact sheet.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { badRequests, build, launch, openGame, parseArgs, scratchDir } from './harness/lib.mjs';
import { DEFAULT_SCENARIOS, resolveScenario } from './harness/scenarios.mjs';

const args = parseArgs();
const scratch = scratchDir(args);
const outDir = path.join(scratch, typeof args.out === 'string' ? args.out : 'shots');
mkdirSync(outDir, { recursive: true });
const cameras = String(args.camera || 'iso').split(',');
const W = +(args.w || 1280);
const H = +(args.h || 720);
let names = args._.length && !args._.includes('all') ? args._ : DEFAULT_SCENARIOS;

const index = args['no-build'] ? path.join(scratch, 'harness', 'index.html') : build({ scratch });
const browser = await launch();
console.error(`[shot] gpu: ${browser.gbGpu}`);
const written = [];
let failed = 0;

try {
  for (const name of names) {
    const sc = resolveScenario(name);
    if (!sc) {
      console.error(`[shot] unknown scenario: ${name}`);
      failed++;
      continue;
    }
    for (const camera of cameras) {
      const page = await openGame(browser, index, sc.viewport || { width: W, height: H });
      const base = name.replace(/[:/]/g, '-');
      const ctx = {
        camera,
        async snap(sub, { dom = false } = {}) {
          if (!dom) await page.evaluate(() => window.__game.debug.render());
          await new Promise((r) => setTimeout(r, 60));
          const file = path.join(outDir, `${base}${sub ? `-${sub}` : ''}__${camera}.png`);
          await page.screenshot({ path: file });
          written.push(file);
          console.log(file);
          return { name: sub || base, file };
        },
      };
      try {
        await sc.run(page, ctx);
      } catch (e) {
        failed++;
        console.error(`[shot] ${name} (${camera}) failed: ${e.message}`);
      }
      const log = page.gbLog;
      for (const e of [...log.errors, ...log.consoleErrors]) console.error(`[shot] ${name}: page error: ${e}`);
      for (const u of badRequests(log)) console.error(`[shot] ${name}: non-local request: ${u}`);
      if (log.errors.length || badRequests(log).length) failed++;
      await page.close();
    }
  }

  if (args.grid && written.length) {
    const sheet = path.join(outDir, 'contact-sheet.png');
    const page = await browser.newPage();
    const imgs = written.map((f) => ({
      label: path.basename(f, '.png'),
      src: `data:image/png;base64,${readFileSync(f).toString('base64')}`,
    }));
    const data = await page.evaluate(async (imgs) => {
      const cols = Math.min(4, imgs.length);
      const cw = 480;
      const ch = 300;
      const rows = Math.ceil(imgs.length / cols);
      const c = document.createElement('canvas');
      c.width = cols * cw;
      c.height = rows * (ch + 22);
      const g = c.getContext('2d');
      g.fillStyle = '#111';
      g.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < imgs.length; i++) {
        const im = new Image();
        im.src = imgs[i].src;
        await im.decode();
        const s = Math.min(cw / im.width, ch / im.height);
        const x = (i % cols) * cw;
        const y = Math.floor(i / cols) * (ch + 22);
        g.drawImage(im, x + (cw - im.width * s) / 2, y, im.width * s, im.height * s);
        g.fillStyle = '#eee';
        g.font = '14px sans-serif';
        g.fillText(imgs[i].label, x + 6, y + ch + 16);
      }
      return c.toDataURL('image/png').split(',')[1];
    }, imgs);
    writeFileSync(sheet, Buffer.from(data, 'base64'));
    await page.close();
    console.log(sheet);
  }
} finally {
  await browser.close();
}
if (failed) {
  console.error(`[shot] ${failed} problem(s)`);
  process.exit(1);
}
