// F3 — fair hazards (and phone checks).
//
//   f3:sedan           L3 (sunset), seed 5, sedans only, no steering: the
//                      reviewer's "car through the rider" repro. Frames every
//                      0.2 s from just before activation to after the contact.
//   f3:sedan-night     the same on L5 (night)
//   f3:minivan-night   a knockdown contact (L5, night)
//   f3:cyber           L5 (night), seed 5, cyber-pickups only: telegraph ->
//                      pull-out -> contact, frames every 0.25 s
//   f3:cyber-rain      the same on L4 (overcast rain)
//   f3:night-<kind>    tele/act pair for every other hazard at night (L5)
//
// Run: node scripts/shot.mjs f3:sedan f3:cyber --camera chase,iso
const helpers = () => {
  const g = window.__game;
  window.__f3 = {
    // Step (no input) until the first planned `kind` is `lead` s from activating.
    // Steer input that holds the rider on lateral position x (null = no input).
    hold(x) {
      if (x == null) return 0;
      const s = (x - g.rider.position.x) * 3;
      return Math.max(-1, Math.min(1, g.level?.invertSteer ? -s : s));
    },
    // n frames holding x.
    ride(n, x) {
      const d = g.debug;
      for (let i = 0; i < n && !d.state().ended; i++) d.step(1, 1 / 60, { steer: this.hold(x) });
    },
    toTele(kind, lead = 2.5, x = null) {
      const d = g.debug;
      for (let i = 0; i < 9000; i++) {
        const p = g.hazards.pending.find((q) => q.def.id === kind && q.item);
        const v = Math.max(1, g.rider.baseSpeed);
        if (p && g.rider.position.z - p.triggerZ < v * lead) {
          // Ride in that hazard's lane, if asked to (side-aware).
          if (x != null) window.__f3.x = x * (p.at.side || 1);
          return true;
        }
        d.step(1, 1 / 60, { steer: 0 });
      }
      return false;
    },
    toAct(kind, dz = 22, frames = 900) {
      const d = g.debug;
      for (let i = 0; i < frames; i++) {
        const it = g.hazards.items.find((h) => h.kind === kind);
        if (it && g.rider.position.z - it.mesh.position.z < dz) return true;
        d.step(1, 1 / 60, { steer: 0 });
      }
      return false;
    },
    hit(kind) {
      return g.debug.events().some((e) => e.type === 'hazard:hit' && e.kind === kind);
    },
  };
};

const seq = (kind, level, { every = 0.2, lead = 2.5, after = 6, max = 40, laneX = null } = {}) => ({
  async run(page, ctx) {
    await page.evaluate(helpers);
    await page.evaluate((o) => window.__game.debug.start(o), { level, seed: 5, hazards: [kind], camera: ctx.camera });
    await page.evaluate(() => window.__game.debug.flow?.hud?.hideIntro?.(true));
    await page.evaluate((k, l, x) => window.__f3.toTele(k, l, x), kind, lead, laneX);
    const shots = [];
    let left = after;
    let hit = false;
    for (let k = 0; k < max && left > 0; k++) {
      shots.push(await ctx.snap(String(k).padStart(2, '0')));
      const st = await page.evaluate(
        (n, kind) => {
          const d = window.__game.debug;
          window.__f3.ride(n, window.__f3.x ?? null);
          return { hit: window.__f3.hit(kind), ended: d.state().ended };
        },
        Math.round((hit ? 0.1 : every) * 60),
        kind
      );
      if (st.ended) {
        shots.push(await ctx.snap('end'));
        break;
      }
      if (st.hit) {
        hit = true;
        left--;
      }
    }
    return shots;
  },
});

const NIGHT = ['karen', 'ring', 'roomba', 'prius', 'slowcar', 'pothole', 'servebot', 'bump', 'amazon', 'drone', 'minivan', 'sedan', 'cybertruck'];

export default () => {
  const out = {
    'f3:sedan': seq('sedan', 3),
    'f3:sedan-night': seq('sedan', 5),
    'f3:minivan-night': seq('minivan', 5),
    // Riding the delivery lane on the truck's side (where two-sided levels send you).
    'f3:cyber': seq('cybertruck', 5, { every: 0.25, lead: 3, laneX: 2.0 }),
    'f3:cyber-rain': seq('cybertruck', 4, { every: 0.25, lead: 3, laneX: 2.0 }),
  };
  for (const kind of NIGHT) {
    out[`f3:night-${kind}`] = {
      async run(page, ctx) {
        await page.evaluate(helpers);
        await page.evaluate((o) => window.__game.debug.start(o), { level: 5, seed: 5, hazards: [kind], camera: ctx.camera });
        await page.evaluate(() => window.__game.debug.flow?.hud?.hideIntro?.(true));
        const shots = [];
        await page.evaluate((k) => window.__f3.toTele(k, 1.1), kind);
        shots.push(await ctx.snap('tele'));
        await page.evaluate((k) => window.__f3.toAct(k, k === 'drone' ? 16 : k === 'slowcar' ? 14 : 20), kind);
        shots.push(await ctx.snap('act'));
        return shots;
      },
    };
  }
  return out;
};
