// Regenerates the promo screenshots in docs/screenshots/ from a headless
// file:// harness build (no dev server). Poses are deterministic: the sim is
// stepped at a fixed dt via window.__game.debug.
//
//   node scripts/capture-screenshots.mjs [--scratch dir]
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT, build, launch, openGame, parseArgs, scratchDir } from './harness/lib.mjs';

const OUT = path.join(ROOT, 'docs', 'screenshots');
mkdirSync(OUT, { recursive: true });
const scratch = scratchDir(parseArgs());
const index = build({ scratch });
const browser = await launch();
const page = await openGame(browser, index, { width: 1600, height: 900 });
// Floating texts live ~1 s of real time; drop leftovers from the previous pose.
const clearFloats = () => page.evaluate(() => document.querySelectorAll('.float-text').forEach((e) => e.remove()));
const shot = async (name) => {
  await new Promise((r) => setTimeout(r, 80));
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};

// 1) Title screen.
await shot('title');

await clearFloats();
// 2) Core gameplay — a lively stretch with a combo going.
await page.evaluate(() => {
  const d = window.__game.debug;
  const g = window.__game;
  d.start({ level: 1, seed: 7, hazards: ['servebot', 'roomba', 'amazon', 'drone', 'pothole'] });
  for (let i = 0; i < 120; i++) d.step(3, 1 / 60, { steer: Math.sin(i * 0.1) * 0.3 });
  Object.assign(g.session.s, { combo: 7, bestCombo: 7, delivered: 5, score: 240 });
  g._pushHud();
  d.render();
});
await shot('gameplay');

await clearFloats();
// 3) Railroad crossing set-piece — gates down, train sweeping across.
await page.evaluate(() => {
  const d = window.__game.debug;
  d.start({ level: 4, seed: 4, hazards: false });
  d.teleport(40);
  for (let i = 0; i < 1200 && !d.trains().some((c) => c.state === 'down'); i++) d.step(1);
  d.step(90, 1 / 60, { brake: true });
  d.render();
});
await shot('train-crossing');

await clearFloats();
// 4) Power-ups active — shield bubble + HUD chips.
await page.evaluate(() => {
  const d = window.__game.debug;
  const g = window.__game;
  d.start({ level: 1, seed: 7 });
  d.step(60);
  for (const id of ['shield', 'magnet', 'cash']) g.session.powerup(id, g.rider.position.clone());
  d.step(2);
  d.render();
});
await shot('powerups');

// 5) 1985 retro mode (Konami easter egg).
await page.evaluate(() => {
  document.getElementById('app').classList.add('retro-1985');
  window.__game.debug.render();
});
await shot('retro-1985');

await browser.close();
console.log('screenshots written to', OUT);
