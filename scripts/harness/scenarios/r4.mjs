// R4 — the rider and the throw. Throw sequence frames (aim, release,
// mid-flight, landing), each outcome (perfect, mailbox, window, short, long,
// wide), the order pins and done states, the three rides, and knockdown.
// Run with --camera chase,iso; prefix mobile: for the phone.
//
// The helpers line the rider up with real physics: they steer until the
// game's own predicted landing (throws.predictedLanding) sits where the shot
// needs it, then throw — no teleporting the item.

const helpers = () => {
  const g = window.__game;
  const d = g.debug;
  window.__r4 = {
    // A deliverable lot whose porch is min..max m ahead of the rider.
    lotAhead(min, max, side = 0) {
      const z = g.rider.position.z;
      return g.street.lots.find(
        (l) => l.deliverable && !l.used && l.porch && z - l.porch.z > min && z - l.porch.z < max && (!side || l.side === side)
      );
    },
    // Ride (steering only, no throws) until the predicted landing for `side`
    // is at `target(lot)` give or take, returning the lot. `dx` / `dz` offset
    // the aim point (short/long/wide shots).
    lineUp(side = 1, { what = 'porch', dx = 0, dz = 0, min = 14, max = 40 } = {}) {
      let lot = null;
      for (let i = 0; i < 900 && !lot; i++) {
        lot = this.lotAhead(min, max, side);
        if (!lot) d.step(1);
      }
      if (!lot) return null;
      const t = lot[what] || lot.porch;
      const tx = t.x + dx * side;
      for (let i = 0; i < 900; i++) {
        const land = g.throws.predictedLanding(side);
        const ex = tx - land.x;
        const ez = land.z - (t.z + dz); // > 0: target still ahead of the landing point
        if (ez <= 0.05) break;
        const steer = Math.max(-1, Math.min(1, ex * 0.6)) * (Math.abs(ex) > 0.04 ? 1 : 0);
        // On two-sided levels the throw side follows the steer, so finish each
        // frame with a hair of steer toward the throw side.
        d.step(1, 1 / 60, { steer: steer || side * 1e-3 });
      }
      return lot;
    },
    throwNow(side = 1) {
      d.step(1, 1 / 60, { steer: side * 1e-3, throw: true });
    },
    steps(n, side = 1) {
      d.step(n, 1 / 60, { steer: side * 1e-3 });
    },
  };
};

export default ({ dbg, startAndStep }) => {
  async function begin(page, opts, frames = 20) {
    await startAndStep(page, { hazards: false, seed: 5, ...opts }, frames);
    await dbg(page, helpers);
    await dbg(page, () => window.__game.debug.flow?.hud?.hideIntro?.(true));
  }
  const line = (page, side, o) => dbg(page, (s, o) => !!window.__r4.lineUp(s, o), side, o);
  const throwNow = (page, side) => dbg(page, (s) => window.__r4.throwNow(s), side);
  const steps = (page, n, side = 1) => dbg(page, (k, s) => window.__r4.steps(k, s), n, side);

  // One outcome: line up (with an aim offset), throw, wait for the landing.
  const outcome = (name, { level = 1, side = 1, what = 'porch', dx = 0, dz = 0, after = 52 }) => ({
    [`r4:${name}`]: {
      async run(page, ctx) {
        await begin(page, { level, camera: ctx.camera });
        await line(page, side, { what, dx, dz });
        await throwNow(page, side);
        await steps(page, after, side);
        return [await ctx.snap()];
      },
    },
  });

  return {
    // aim -> release (0.23 s) -> mid-flight -> landing -> settled.
    'r4:throw': {
      async run(page, ctx) {
        await begin(page, { level: 1, camera: ctx.camera });
        await line(page, 1, {});
        const out = [await ctx.snap('a-aim')];
        await throwNow(page, 1);
        await steps(page, 13);
        out.push(await ctx.snap('b-release'));
        await steps(page, 17);
        out.push(await ctx.snap('c-flight'));
        await steps(page, 18);
        out.push(await ctx.snap('d-landing'));
        await steps(page, 40);
        out.push(await ctx.snap('e-settled'));
        return out;
      },
    },
    // Two-sided street: aim left.
    'r4:throw-left': {
      async run(page, ctx) {
        await begin(page, { level: 3, camera: ctx.camera });
        await line(page, -1, {});
        const out = [await ctx.snap('a-aim')];
        await throwNow(page, -1);
        await steps(page, 28, -1);
        out.push(await ctx.snap('b-flight'));
        return out;
      },
    },
    ...outcome('perfect', {}),
    ...outcome('mailbox', { what: 'mailbox', after: 66 }),
    ...outcome('window', { what: 'window' }),
    ...outcome('short', { dx: -2.4 }),
    ...outcome('long', { dx: 1.9 }),
    ...outcome('early', { dz: -4.5 }),
    ...outcome('wide', { dz: 4.5 }),
    // A stretch of street with pins: next house emphasised, a delivered one behind.
    'r4:pins': {
      async run(page, ctx) {
        await begin(page, { level: 2, camera: ctx.camera });
        await line(page, 1, {});
        await throwNow(page, 1);
        await steps(page, 70);
        return [await ctx.snap()];
      },
    },
    // The three rides from behind, mid-steer.
    'r4:rides': {
      async run(page, ctx) {
        const out = [];
        for (const vehicle of ['ebike', 'euni', 'moped']) {
          await begin(page, { level: 1, vehicle, camera: ctx.camera }, 60);
          await dbg(page, () => window.__game.debug.step(24, 1 / 60, { steer: 0.8 }));
          out.push(await ctx.snap(vehicle));
        }
        return out;
      },
    },
    // Knockdown: tumble, on the ground, remount.
    'r4:knockdown': {
      async run(page, ctx) {
        await begin(page, { level: 1, camera: ctx.camera }, 40);
        await dbg(page, () => {
          const g = window.__game;
          g.session.hazardHit({ id: 'test', label: 'TEST', damage: { knockdown: true, cost: 0, stars: 0.5 } }, g.rider.position.clone());
        });
        const out = [];
        await dbg(page, () => window.__game.debug.step(12));
        out.push(await ctx.snap('a-tumble'));
        await dbg(page, () => window.__game.debug.step(36));
        out.push(await ctx.snap('b-down'));
        await dbg(page, () => window.__game.debug.step(40));
        out.push(await ctx.snap('c-remount'));
        return out;
      },
    },
  };
};
