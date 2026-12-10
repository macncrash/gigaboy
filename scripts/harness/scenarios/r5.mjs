// R5 — hazards, pickups and the train crossing.
//
//   r5:<kind>        two frames per hazard kind: `tele` (dormant, announcing
//                    itself, just before it activates) and `act` (acting, at
//                    the distance where it starts to matter). The hazard comes
//                    out of the game's own planner, not a debug spawn.
//   r5:train         warn (lamps + train in view) / gates down / train passing
//   r5:train-night   the same crossing at night
//   r5:busy          a late-level frame under the autopilot (L5, night)
//   r5:pickups       floating pickups + magnet ring + a collect burst
//
// Run: node scripts/shot.mjs r5:prius r5:train --camera chase,iso
const KINDS = {
  roomba: { level: 1 },
  servebot: { level: 2 },
  pothole: { level: 1 },
  bump: { level: 2 },
  prius: { level: 3 },
  sedan: { level: 3 },
  amazon: { level: 1 },
  minivan: { level: 5 },
  cybertruck: { level: 5 },
  drone: { level: 3 },
  karen: { level: 6 },
  ring: { level: 5 },
  slowcar: { level: 4 },
};

// Page helpers, installed once per page.
const helpers = () => {
  const g = window.__game;
  window.__r5 = {
    // Step until the first planned hazard of `kind` is within `rem` m of activating.
    toTele(kind, lead = 1.1) {
      const d = g.debug;
      for (let i = 0; i < 6000; i++) {
        const p = g.hazards.pending.find((q) => q.def.id === kind && q.item);
        const v = Math.max(1, g.rider.baseSpeed);
        if (p && g.rider.position.z - p.triggerZ < v * lead) return true;
        d.step(1, 1 / 60, { steer: 0 });
      }
      return false;
    },
    // Step until an active hazard of `kind` is within `dz` m ahead (or `frames` pass).
    toAct(kind, dz = 22, frames = 600) {
      const d = g.debug;
      for (let i = 0; i < frames; i++) {
        const it = g.hazards.items.find((h) => h.kind === kind);
        if (it && g.rider.position.z - it.mesh.position.z < dz) return true;
        d.step(1, 1 / 60, { steer: 0 });
      }
      return false;
    },
  };
};

export default ({ dbg, startAndStep }) => {
  const out = {};
  for (const [kind, { level }] of Object.entries(KINDS)) {
    out[`r5:${kind}`] = {
      async run(page, ctx) {
        await dbg(page, helpers);
        await startAndStep(page, { level, seed: 5, hazards: [kind], camera: ctx.camera }, 1);
        await dbg(page, () => window.__game.debug.flow?.hud?.hideIntro?.(true));
        const shots = [];
        await dbg(page, (k) => window.__r5.toTele(k), kind);
        shots.push(await ctx.snap('tele'));
        await dbg(page, (k) => window.__r5.toAct(k, k === 'drone' ? 16 : k === 'slowcar' ? 14 : 20), kind);
        shots.push(await ctx.snap('act'));
        return shots;
      },
    };
  }

  const train = (level, name) => ({
    async run(page, ctx) {
      await startAndStep(page, { level, seed: 4, hazards: false, camera: ctx.camera }, 1);
      await dbg(page, () => window.__game.debug.flow?.hud?.hideIntro?.(true));
      const shots = [];
      await dbg(page, () => {
        const d = window.__game.debug;
        for (let i = 0; i < 4000 && !d.trains().some((c) => c.state === 'warn'); i++) d.step(1);
        d.step(50);
      });
      shots.push(await ctx.snap(`${name}warn`));
      await dbg(page, () => {
        const d = window.__game.debug;
        for (let i = 0; i < 1200 && !d.trains().some((c) => c.state === 'down'); i++) d.step(1);
        d.step(40, 1 / 60, { brake: true });
      });
      shots.push(await ctx.snap(`${name}gates`));
      await dbg(page, () => window.__game.debug.step(55, 1 / 60, { brake: true }));
      shots.push(await ctx.snap(`${name}pass`));
      return shots;
    },
  });
  out['r5:train'] = train(4, '');
  out['r5:train-night'] = train(5, 'night-');

  out['r5:busy'] = {
    async run(page, ctx) {
      await startAndStep(page, { level: 5, seed: 1, camera: ctx.camera }, 1);
      await dbg(page, () => {
        const d = window.__game.debug;
        d.flow?.hud?.hideIntro?.(true);
        d.autopilot(true);
        d.step(60 * 38);
      });
      return [await ctx.snap()];
    },
  };

  out['r5:pickups'] = {
    async run(page, ctx) {
      await startAndStep(page, { level: 2, seed: 2, hazards: false, camera: ctx.camera }, 1);
      await dbg(page, () => window.__game.debug.flow?.hud?.hideIntro?.(true));
      const shots = [];
      await dbg(page, () => window.__game.debug.step(60 * 3));
      shots.push(await ctx.snap('float'));
      await dbg(page, () => {
        const g = window.__game;
        g.session.powerup('magnet', g.rider.position.clone());
        const d = g.debug;
        // Line up on the next crate and ride into it.
        for (let i = 0; i < 1500; i++) {
          const c = g.pickups.crates.items.find((it) => !it.dead && it.mesh.position.z < g.rider.position.z - 1);
          if (c && g.rider.position.z - c.mesh.position.z < 5) break;
          const steer = c ? Math.max(-1, Math.min(1, (c.mesh.position.x - g.rider.position.x) * 2)) : 0;
          d.step(1, 1 / 60, { steer });
        }
      });
      shots.push(await ctx.snap('magnet'));
      await dbg(page, () => window.__game.debug.step(14));
      shots.push(await ctx.snap('burst'));
      return shots;
    },
  };
  return out;
};
