// B4 — impact and body language. Frame sequences (one frame every few
// simulation steps) of the wipe-outs, staggers, a window break, landings, a
// near miss and the rider riding. Run with --camera chase,iso (prefix
// mobile: for the phone):
//   node scripts/shot.mjs b4:crash-rear b4:crash-headon --camera chase,iso
// Frames are named <scenario>-fNN__<camera>.png, in order.

const helpers = () => {
  const g = window.__game;
  window.__b4 = {
    lotAhead(min = 7, max = 14, side = 0) {
      const z = g.rider.position.z;
      return g.street.lots.find(
        (l) => l.deliverable && !l.used && !l.missed && l.porch && z - l.porch.z > min && z - l.porch.z < max && (!side || l.side === side)
      );
    },
    v(x, y, z) {
      return new g.debug.THREE.Vector3(x, y, z);
    },
  };
};

export default ({ dbg, startAndStep }) => {
  async function begin(page, opts, frames = 0) {
    await dbg(page, helpers);
    await startAndStep(page, { hazards: false, seed: 4, ...opts }, frames);
    await dbg(page, () => window.__game.debug.flow?.hud?.hideIntro?.(true));
    // Same wiring the lead merges for R6 (feature-detected).
    await dbg(page, () => {
      const g = window.__game;
      g.fx.attach?.({ time: g.time, cameras: g.cameras });
    });
  }
  const step = (page, n, input = {}) => dbg(page, (k, i) => window.__game.debug.step(k, 1 / 60, i), n, input);

  // n frames, one every `every` steps.
  async function seq(page, ctx, n, every, input = {}, from = 0) {
    const out = [];
    for (let i = from; i < from + n; i++) {
      out.push(await ctx.snap(`f${String(i).padStart(2, '0')}`));
      await step(page, every, input);
    }
    return out;
  }

  // Ride (input) until fn() is true in the page, at most max steps.
  async function until(page, fn, max = 400, input = {}) {
    return dbg(
      page,
      (src, m, i) => {
        const f = new Function(`return (${src})()`);
        const d = window.__game.debug;
        for (let k = 0; k < m; k++) {
          if (f()) return k;
          d.step(1, 1 / 60, i);
        }
        return -1;
      },
      fn.toString(),
      max,
      input
    );
  }

  // A wipe-out against a real hazard: spawn it, ride at it, film from a few
  // frames before contact until back on the bike.
  const crash = (name, { kind, dz, dx = 0, level = 2, riderX = 0, frames = 34, every = 4, near = 7.5 }) => ({
    [`b4:${name}`]: {
      async run(page, ctx) {
        await begin(page, { level, camera: ctx.camera }, 50);
        await dbg(page, (x) => (window.__game.rider.position.x = x), riderX);
        await dbg(page, (k, z, x) => window.__game.debug.spawn(k, { dz: z, x: window.__game.rider.position.x + x }), kind, dz, dx);
        // Ride on until contact is close: the rider's down or a hit is a few frames away.
        await dbg(page, (n) => (window.__b4.near = n), near);
        await until(page, () => {
          const g = window.__game;
          const p = g.rider.position;
          return g.rider.down || g.hazards.items.some((h) => h.contact || Math.abs(h.mesh.position.z - p.z) < window.__b4.near);
        }, 600);
        return seq(page, ctx, frames, every);
      },
    },
  });

  // A forced knockdown by `kind` placed at (dx, dz) from the rider.
  const forced = (name, { kind, dx = 0, dz = -0.6, level = 1, frames = 32, every = 4, boost = false }) => ({
    [`b4:${name}`]: {
      async run(page, ctx) {
        await begin(page, { level, camera: ctx.camera }, 50);
        if (boost) await step(page, 30, { boost: true });
        await dbg(
          page,
          (k, x, z) => {
            const g = window.__game;
            const p = g.rider.position;
            const def = { id: k, label: k, damage: { knockdown: true, stars: 0.25, cost: 5, label: 'WIPED OUT' } };
            g.session.hazardHit(def, p.clone().set(p.x + x, 0, p.z + z));
          },
          kind,
          dx,
          dz
        );
        return seq(page, ctx, frames, every);
      },
    },
  });

  // A hit you ride through (damage outcome).
  const stagger = (name, { kind, dx = 0, dz = -0.5, level = 1, hop = 0, vehicle = false }) => ({
    [`b4:${name}`]: {
      async run(page, ctx) {
        await begin(page, { level, camera: ctx.camera }, 50);
        const out = [await ctx.snap('f00')];
        await step(page, 3);
        await dbg(
          page,
          (k, x, z, h, v) => {
            const g = window.__game;
            const p = g.rider.position;
            const def = { id: k, label: k, collide: v ? 'box' : undefined, damage: { stars: 0.25, cost: 4, label: k } };
            if (h) g.rider.hop(h);
            g.session.hazardHit(def, p.clone().set(p.x + x, 0, p.z + z));
          },
          kind,
          dx,
          dz,
          hop,
          vehicle
        );
        const rest = await seq(page, ctx, 14, 3, {}, 1);
        return out.concat(rest);
      },
    },
  });

  return {
    ...crash('crash-rear', { kind: 'amazon', dz: 16, level: 2 }),
    ...crash('crash-headon', { kind: 'minivan', dz: 34, level: 2 }),
    // A real minivan clipping the rider at an angle (reads as head-on).
    ...crash('crash-angle', { kind: 'minivan', dz: 34, dx: 0, riderX: 1.0, level: 2 }),
    ...forced('crash-side', { kind: 'sedan', dx: 1.5, dz: -0.2, level: 2 }),
    ...forced('crash-trip', { kind: 'pothole', dz: -0.4, level: 3, boost: true }),
    ...forced('crash-shunt', { kind: 'sedan', dz: 2.2, dx: 0.2, level: 3 }),

    // Hits you ride through.
    // (resolved directly: the same Session path a real contact takes)
    ...stagger('stagger-pothole', { kind: 'pothole', dz: -0.3, hop: 4 }),
    ...stagger('stagger-side', { kind: 'prius', dx: 1.3, dz: -0.5, vehicle: true }),
    ...stagger('stagger-package', { kind: 'package', dz: -0.8 }),

    // A near miss: a minivan passing close on the right (it pays once it is behind).
    ...crash('near-miss', { kind: 'minivan', dz: 34, dx: 1.75, frames: 24, every: 3, level: 2 }),

    // Window: a real throw short onto the facade's window is hard to aim from
    // a script, so the delivery is resolved directly (the same event path).
    'b4:window': {
      async run(page, ctx) {
        await begin(page, { level: 1, camera: ctx.camera }, 40);
        await until(page, () => !!window.__b4.lotAhead(9, 13), 900);
        await dbg(page, () => {
          const g = window.__game;
          const l = window.__b4.lotAhead(9, 13);
          l.used = true;
          window.__b4.lot = l;
          g.session.delivery('window', (l.window || l.porch).clone(), l);
          g.rider.react?.('window', l.side);
        });
        const out = await seq(page, ctx, 10, 3);
        // The pane stays broken: look again from further on.
        await step(page, 50);
        out.push(await ctx.snap('later'));
        return out;
      },
    },

    // Real throws played by the autopilot: the first delivery and the first
    // miss of level 1 / level 3, filmed from the throw to the settle.
    'b4:deliver': {
      async run(page, ctx) {
        await begin(page, { level: 1, camera: ctx.camera, seed: 1 }, 10);
        await dbg(page, () => window.__game.debug.autopilot(true));
        await until(page, () => window.__game.debug.events().some((e) => e.type === 'throw'), 1500);
        return seq(page, ctx, 26, 3);
      },
    },
    'b4:deliver-miss': {
      async run(page, ctx) {
        await begin(page, { level: 1, camera: ctx.camera, seed: 1 }, 40);
        await until(page, () => !!window.__b4.lotAhead(8, 12, 1), 900);
        // Throw too early, at full power: long / wide of the porch.
        await step(page, 1, { throw: true, steer: 1 });
        return seq(page, ctx, 26, 3);
      },
    },

    // Riding: steer both ways, boost (out of the saddle), shoulder check.
    'b4:ride': {
      async run(page, ctx) {
        await begin(page, { level: 1, camera: ctx.camera }, 60);
        const out = [];
        const plan = [
          [{ steer: 1 }, 4],
          [{ steer: -1 }, 4],
          [{ boost: true }, 6],
          [{}, 6],
        ];
        let i = 0;
        for (const [input, n] of plan) {
          for (let k = 0; k < n; k++) {
            out.push(await ctx.snap(`f${String(i++).padStart(2, '0')}`));
            await step(page, 5, input);
          }
        }
        return out;
      },
    },
  };
};
