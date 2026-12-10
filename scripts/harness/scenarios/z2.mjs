// Z2 — the street and the look: the final review's art frames, before/after.
//
//   node scripts/shot.mjs z2:review --camera chase,iso   # every frame below
//   node scripts/shot.mjs z2:fb2-t05 --camera chase      # one frame
//
// z2:fb<level>-t<s>: the autopilot plays the level as the flipbook does
// (seed = level) and the frame is taken at t seconds of game time.
// z2:l3-420: a look at the L3 skyline (silos) from 420 m.
// z2:survey<level>: a high look down the street (landmarks, backdrop shell).
const FRAMES = [
  [2, 5],
  [2, 20],
  [3, 25],
  [4, 30],
  [5, 25],
  [5, 30],
  [6, 20],
  [6, 40],
];

const fb = (level, t) => ({
  async run(page, ctx) {
    await page.evaluate((o) => window.__game.debug.start(o), { level, seed: level, camera: ctx.camera });
    await page.evaluate(() => window.__game.debug.autopilot(true));
    for (let k = 0; k < t / 5; k++) await page.evaluate(() => window.__game.debug.step(300));
    return [await ctx.snap()];
  },
});

const at = (level, dist, { hazards = false, high = false, frames = 30 } = {}) => ({
  async run(page, ctx) {
    await page.evaluate((o) => window.__game.debug.start(o), { level, seed: level, hazards, camera: ctx.camera });
    await page.evaluate(() => window.__game.debug.step(400, 1 / 60, { steer: 0 }));
    await page.evaluate((d) => window.__game.debug.teleport(d), dist);
    await page.evaluate((n) => window.__game.debug.step(n, 1 / 60, { steer: 0 }), frames);
    if (high) {
      await page.evaluate(() => {
        const g = window.__game;
        const z = g.rider.position.z;
        const cam = g.camera;
        cam.position.set(0, 19, z + 6);
        cam.lookAt(0, 2, z - 60);
        if (cam.far < 400) cam.far = 400;
        cam.updateProjectionMatrix();
        for (const el of document.body.children) if (!el.querySelector?.('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden';
      });
    }
    return [await ctx.snap()];
  },
});

const S = {
  ...Object.fromEntries(FRAMES.map(([l, t]) => [`z2:fb${l}-t${String(t).padStart(2, '0')}`, fb(l, t)])),
  'z2:l3-420': at(3, 420),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((l) => [`z2:survey${l}`, at(l, 330, { high: true })])),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((l) => [`z2:street${l}`, at(l, 200)])),
};

export default () => ({
  ...S,
  'z2:review': {
    async run(page, ctx) {
      const out = [];
      for (const [k, sc] of Object.entries(S)) {
        const f = await sc.run(page, { ...ctx, snap: () => ctx.snap(k.slice(3)) });
        out.push(...f);
      }
      return out;
    },
  },
});
