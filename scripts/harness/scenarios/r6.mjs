// R6 — rules, feedback, HUD, audio. One frame per feedback type at its peak,
// the HUD at rest / busy, both cameras (run with --camera chase,iso; prefix
// mobile: for the phone).
//
// `wire` applies the two contract requests from the R6 report in the page
// (Game passes `time`/`cameras` to FxDirector, and `street` to Session.begin)
// so hit-stop and the next-house indicator show here before the lead merges
// them. Everything else is the shipped code path.
const wire = () => {
  const g = window.__game;
  g.fx.attach?.({ time: g.time, cameras: g.cameras });
  g.session.street = g.street;
};

// Page helpers, installed once per page.
const helpers = () => {
  const g = window.__game;
  window.__r6 = {
    // A deliverable lot whose porch is `min`..`max` m ahead of the rider.
    lotAhead(min = 7, max = 14, side = 0) {
      const z = g.rider.position.z;
      return g.street.lots.find(
        (l) => l.deliverable && !l.used && l.porch && z - l.porch.z > min && z - l.porch.z < max && (!side || l.side === side)
      );
    },
    v(x, y, z) {
      return new window.__game.debug.THREE.Vector3(x, y, z);
    },
  };
};

export default ({ dbg, startAndStep }) => {
  async function begin(page, opts, frames = 0, input = {}, { intro = false } = {}) {
    await dbg(page, helpers);
    await dbg(page, wire);
    await startAndStep(page, { hazards: false, seed: 6, ...opts }, frames, input);
    if (!intro) await dbg(page, () => window.__game.debug.flow.hud.hideIntro(true));
  }
  const step = (page, n, input = {}) => dbg(page, (k, i) => window.__game.debug.step(k, 1 / 60, i), n, input);

  // Ride until a deliverable porch is 7–14 m ahead (so it is in frame).
  async function toPorch(page, side = 0) {
    await dbg(page, (sd) => {
      const d = window.__game.debug;
      for (let i = 0; i < 600 && !window.__r6.lotAhead(7, 14, sd); i++) d.step(1);
    }, side);
  }

  const feedback = (name, { level = 1, setup, act, frames = 8, input = {} }) => ({
    [`r6:${name}`]: {
      async run(page, ctx) {
        await begin(page, { level, camera: ctx.camera }, 40);
        if (setup) await dbg(page, setup);
        await toPorch(page);
        await dbg(page, act);
        await step(page, frames, input);
        return [await ctx.snap()];
      },
    },
  });

  return {
    // HUD at rest: shift start, intro card with the controls.
    'r6:hud-rest': {
      async run(page, ctx) {
        await begin(page, { level: 1, camera: ctx.camera }, 50, {}, { intro: true });
        return [await ctx.snap()];
      },
    },

    // HUD busy: two-sided level, combo, power-ups, low ammo, toasts, low time.
    'r6:hud-busy': {
      async run(page, ctx) {
        await begin(page, { level: 3, camera: ctx.camera }, 30);
        await dbg(page, () => {
          const g = window.__game;
          const d = g.debug;
          d.autopilot(true);
          d.step(900);
          d.autopilot(false);
          const s = g.session;
          s.powerup('star', g.rider.position.clone());
          s.powerup('cash', g.rider.position.clone());
          s.powerup('magnet', g.rider.position.clone());
          s.s.ammo = 1;
          s.s.time = s.timeLimit - 12;
          s.s.combo = Math.max(s.s.combo, 6);
          s.nearMiss('sedan', g.rider.position.clone().setX(g.rider.position.x + 1.4), 0.3);
          s.s.powerups.magnet = 1.2;
          d.step(30, 1 / 60, { boost: true });
          const l = window.__r6.lotAhead(6, 30);
          if (l) s.delivery('bonus', l.porch.clone(), l, { quality: 0.92 });
          d.step(6, 1 / 60, { boost: true });
        });
        return [await ctx.snap()];
      },
    },

    ...feedback('perfect', {
      act: () => {
        const l = window.__r6.lotAhead();
        const s = window.__game.session;
        s.s.combo = 4;
        l.used = true;
        s.delivery('perfect', l.porch.clone(), l, { quality: 0.95 });
      },
      frames: 14,
    }),
    ...feedback('mailbox', {
      act: () => {
        const l = window.__r6.lotAhead();
        l.used = true;
        window.__game.session.delivery('bonus', (l.mailbox || l.porch).clone(), l);
      },
      frames: 14,
    }),
    ...feedback('window', {
      act: () => {
        const l = window.__r6.lotAhead(9, 16);
        window.__game.session.delivery('window', (l.window || l.porch).clone(), l);
      },
      frames: 7,
    }),
    ...feedback('miss', {
      act: () => {
        const g = window.__game;
        const p = g.rider.position;
        g.bus.emit('miss', { at: window.__r6.v(p.x + 3.6, 0.0, p.z - 7), reason: 'short' });
      },
      frames: 12,
    }),
    ...feedback('crash', {
      act: () => {
        const g = window.__game;
        const def = { id: 'sedan', label: 'SWERVING CAR!', damage: { knockdown: true, stars: 1, cost: 22, label: 'WIPED OUT — CAR' } };
        g.session.hazardHit(def, g.rider.position.clone().setZ(g.rider.position.z - 0.8));
      },
      frames: 9,
    }),
    ...feedback('smash', {
      setup: () => window.__game.session.powerup('star', window.__game.rider.position.clone()),
      act: () => {
        const g = window.__game;
        g.session.hazardHit({ id: 'roomba', label: 'ROOMBA!', damage: { stars: 0.5, cost: 6 } }, g.rider.position.clone().setZ(g.rider.position.z - 1.5));
      },
      frames: 8,
    }),
    ...feedback('shield', {
      setup: () => window.__game.session.powerup('shield', window.__game.rider.position.clone()),
      act: () => {
        const g = window.__game;
        g.session.hazardHit({ id: 'prius', label: 'PRIUS!', damage: { stars: 0.5, cost: 8 } }, g.rider.position.clone().setZ(g.rider.position.z - 1.2));
      },
      frames: 8,
    }),
    ...feedback('star-pickup', {
      act: () => {
        const g = window.__game;
        g.session.powerup('star', g.rider.position.clone().setZ(g.rider.position.z - 1.5).setY(0.6));
      },
      frames: 12,
    }),
    ...feedback('crate', {
      act: () => {
        const g = window.__game;
        g.session.s.ammo = 0;
        g.session.crate(g.rider.position.clone().setZ(g.rider.position.z - 1.5).setY(0.6));
      },
      frames: 8,
    }),
    ...feedback('near-miss', {
      act: () => {
        const g = window.__game;
        const p = g.rider.position;
        g.session.nearMiss('sedan', window.__r6.v(p.x - 1.3, 0, p.z - 0.5), 0.25);
      },
      frames: 6,
    }),
    ...feedback('boost', {
      act: () => {},
      frames: 50,
      input: { boost: true },
    }),
    ...feedback('skid', {
      act: () => window.__game.debug.step(30),
      frames: 22,
      input: { brake: true },
    }),
  };
};
