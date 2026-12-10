// F2 — readability: cut-outs, markers, HUD feedback, portrait throw framing.
// Run with --camera chase,iso; prefix mobile: for the 390x844 phone.
//
//   f2:l3-markers    L3 (two-sided) mid-shift under the autopilot: the marker language
//   f2:aim-neutral   L3, stick neutral near an order: arc, side chip and pin agree
//   f2:aim-steer     same moment, steering to the other side: chip follows the arc
//   f2:mirrored      L6 (mirrored controls), neutral: chip names the arc's side
//   f2:throw-flight  a throw in the air: the item and its trail
//   f2:occluded      a porch behind a street tree / roof: the cut-out
//   f2:feedback      several deliveries, a hazard warning then its hit, a bump
const helpers = () => {
  const g = window.__game;
  window.__f2 = {
    // A deliverable open lot whose porch is min..max m ahead (side: 0 = any).
    lotAhead(min = 7, max = 14, side = 0) {
      const z = g.rider.position.z;
      return g.street.lots.find(
        (l) => l.deliverable && !l.used && !l.missed && l.porch && z - l.porch.z > min && z - l.porch.z < max && (!side || Math.sign(l.porch.x) === side)
      );
    },
    rideTo(min, max, side = 0, input = {}) {
      for (let i = 0; i < 900 && !this.lotAhead(min, max, side); i++) g.debug.step(1, 1 / 60, input);
      return this.lotAhead(min, max, side);
    },
  };
};

export default ({ dbg, startAndStep }) => {
  async function begin(page, opts, frames = 30) {
    await startAndStep(page, { hazards: false, seed: 3, ...opts }, frames);
    await dbg(page, helpers);
    await dbg(page, () => window.__game.debug.flow?.hud?.hideIntro?.(true));
  }
  const step = (page, n, input = {}) => dbg(page, (k, i) => window.__game.debug.step(k, 1 / 60, i), n, input);

  return {
    'f2:l3-markers': {
      async run(page, ctx) {
        await begin(page, { level: 3, seed: 3, camera: ctx.camera, hazards: undefined }, 0);
        await dbg(page, () => {
          const d = window.__game.debug;
          d.autopilot(true);
          d.step(60 * 30);
          d.autopilot(false);
        });
        return [await ctx.snap()];
      },
    },

    'f2:aim-neutral': {
      async run(page, ctx) {
        await begin(page, { level: 3, camera: ctx.camera });
        await dbg(page, () => window.__f2.rideTo(9, 14));
        await step(page, 20);
        return [await ctx.snap()];
      },
    },

    'f2:aim-steer': {
      async run(page, ctx) {
        await begin(page, { level: 3, camera: ctx.camera });
        await dbg(page, () => window.__f2.rideTo(9, 14));
        // steer away from the next order's side
        await dbg(page, () => {
          const g = window.__game;
          const s = -(g.throws.nextSide || 1);
          g.debug.step(14, 1 / 60, { steer: s });
        });
        return [await ctx.snap()];
      },
    },

    'f2:mirrored': {
      async run(page, ctx) {
        await begin(page, { level: 6, camera: ctx.camera });
        await dbg(page, () => window.__f2.rideTo(9, 14));
        await step(page, 20);
        return [await ctx.snap()];
      },
    },

    'f2:throw-flight': {
      async run(page, ctx) {
        await begin(page, { level: 1, camera: ctx.camera });
        await dbg(page, () => window.__f2.rideTo(10, 13));
        await step(page, 1, { throw: true });
        await step(page, 26);
        return [await ctx.snap()];
      },
    },

    'f2:occluded': {
      async run(page, ctx) {
        await begin(page, { level: 2, seed: 2, camera: ctx.camera });
        const shots = [];
        // Ride on and take frames whenever the next porch is ~14 m ahead.
        for (let i = 0; i < 3; i++) {
          await dbg(page, () => window.__f2.rideTo(13, 16));
          await step(page, 6);
          shots.push(await ctx.snap(`n${i}`));
          await step(page, 120);
        }
        return shots;
      },
    },

    'f2:feedback': {
      async run(page, ctx) {
        await begin(page, { level: 1, camera: ctx.camera });
        await dbg(page, () => {
          const g = window.__game;
          const s = g.session;
          window.__f2.rideTo(8, 30);
          // two deliveries back to back (pops must not pile up)
          for (const q of [0.95, 0.6]) {
            const l = window.__f2.lotAhead(4, 40);
            if (!l) continue;
            l.used = true;
            g.throws.markDelivered(l);
            s.delivery('perfect', l.porch.clone(), l, { quality: q });
            g.debug.step(8);
          }
          g.bus.emit('hazard:telegraph', { kind: 'sedan', side: 1 });
          g.debug.step(20);
          s.hazardHit({ id: 'sedan', label: 'SWERVING CAR!', damage: { stars: 1, cost: 22, label: 'SWERVING CAR' } }, g.rider.position.clone());
          s.hazardHit({ id: 'bump', label: 'BUMP!', damage: { harmless: true } }, g.rider.position.clone());
          s.s.combo = 9;
          g.bus.emit('combo', { combo: 9 });
          g.debug.step(6);
        });
        return [await ctx.snap()];
      },
    },
  };
};
