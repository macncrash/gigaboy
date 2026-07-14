// Captures the promo screenshots in docs/screenshots/ by driving the DEV server
// (which exposes window.__game). Puppeteer is an opt-in tool (not a project dep,
// so a normal `npm install` stays light) — install it first if regenerating:
//
//   npm i -D puppeteer     # one-time; downloads a headless Chromium
//   npm run dev            # in one terminal (serves http://localhost:5173)
//   node scripts/capture-screenshots.mjs
//
// Poses the game deterministically (pauses the sim, steps the world, renders a
// frame) so shots are reproducible.
import puppeteer from 'puppeteer';
import { mkdirSync } from 'node:fs';

const URL = process.env.URL || 'http://localhost:5173/';
const OUT = 'docs/screenshots';
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({ headless: 'new', args: ['--use-gl=angle', '--enable-webgl'] });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('PAGE ERROR:', e.message));

await page.goto(URL, { waitUntil: 'networkidle0' });
await page.waitForSelector('[data-act="start"]');
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });

// 1) Title screen.
await shot('title');

// Enter a shift and freeze the sim so poses stay put.
await page.evaluate(() => {
  document.querySelector('[data-act="start"]').click();
  document.querySelector('[data-act="confirm"]').click();
  window.__game.paused = true; // stop the loop's sim; it keeps drawing the frame
});

// Helper: render one frame with the follow-camera.
const RENDER = `(() => { const g = window.__game, w = g.world; const p = w.player.position;
  g.camera.position.set(16, 20, p.z + 16); g.camera.lookAt(0, 0, p.z);
  g.renderer.render(g.scene, g.camera); })()`;

// 2) Core gameplay — a lively stretch with a combo going.
await page.evaluate((RENDER) => {
  const g = window.__game, w = g.world;
  w.hazardKinds = ['servebot', 'roomba', 'amazon', 'drone', 'pothole'];
  for (let i = 0; i < 120; i++) w.update(0.05, { steer: Math.sin(i * 0.1) * 0.3 });
  g.session.combo = 7; g.session.bestCombo = 7; g.session.delivered = 5; g.session.score = 240;
  g.cb.onHud(g._hudState());
  eval(RENDER);
}, RENDER);
await shot('gameplay');

// 3) Railroad crossing set-piece — gates down, train sweeping across.
await page.evaluate((RENDER) => {
  const g = window.__game, w = g.world;
  w.trains.length = 0; w._spawnTrainCrossing(); const c = w.trains[0];
  c.group.position.z = w.player.position.z - 8; c.railZ = w.player.position.z - 8;
  c.state = 'down'; c.t = 1.5; c.wasInBand = false;
  const drop = Math.min(1, c.t / 0.6);
  for (const gate of c.gates) { const raised = -gate.side * (Math.PI / 2); const lowered = -gate.side * 0.08;
    gate.boom.rotation.z = raised + (lowered - raised) * drop; }
  for (const L of c.lights) L.material.emissiveIntensity = 1.1;
  c.train.position.x = 18 - (c.t - 0.7) * 13;
  eval(RENDER);
}, RENDER);
await shot('train-crossing');

// 4) Power-ups active — shield bubble + HUD chips.
await page.evaluate((RENDER) => {
  const g = window.__game, w = g.world;
  g._activatePowerup('shield'); g._activatePowerup('magnet'); g._activatePowerup('cash');
  w.update(0.02, { steer: 0, shield: true, magnet: true });
  g.cb.onHud(g._hudState());
  eval(RENDER);
}, RENDER);
await shot('powerups');

// 5) 1985 retro mode (Konami easter egg).
await page.evaluate((RENDER) => {
  document.getElementById('app').classList.add('retro-1985');
  eval(RENDER);
}, RENDER);
await shot('retro-1985');

await browser.close();
console.log('✅ screenshots written to', OUT);
