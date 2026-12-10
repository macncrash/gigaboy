// Named, deterministic screenshot scenarios. Each scenario drives the game via
// window.__game.debug and returns one or more { name } frames to capture; the
// runner (scripts/shot.mjs) owns the page + file naming.
//
// scenario: { viewport?, async run(page, ctx) -> [{ name }] }  where ctx.snap(name)
// renders the current frame and captures it.
//
// Along-street distances (teleport, spawn dz) are written in the original
// toy-scale units and multiplied by Z_SCALE, so each shot lands at the same
// moment of the ride as before the street was stretched.
import { Z_SCALE } from '../../src/world/layout.js';

const dbg = (page, fn, ...args) => page.evaluate(fn, ...args);

async function startAndStep(page, opts, frames, input = {}) {
  await dbg(page, (o) => window.__game.debug.start(o), opts);
  if (frames) await dbg(page, (n, i) => window.__game.debug.step(n, 1 / 60, i), frames, input);
}

const HAZARDS = ['roomba', 'servebot', 'pothole', 'bump', 'prius', 'sedan', 'amazon', 'minivan', 'cybertruck', 'drone', 'karen', 'ring'];

export const SCENARIOS = {
  // flipbook:<level> — the autopilot plays the level; one frame every 5 s of
  // game time (what a player would see over a whole shift), for reviewers.
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((level) => [`flipbook:${level}`, {
    async run(page, ctx) {
      await startAndStep(page, { level, seed: level, camera: ctx.camera }, 0);
      await dbg(page, () => window.__game.debug.autopilot(true));
      const frames = [];
      for (let i = 0; i < 14; i++) {
        const ended = await dbg(page, () => {
          const d = window.__game.debug;
          d.step(300);
          return !!d.state?.().ended;
        });
        frames.push(await ctx.snap(`t${String((i + 1) * 5).padStart(2, '0')}`));
        if (ended) break;
      }
      return frames;
    },
  }])),

  'l1-start': {
    async run(page, ctx) {
      await startAndStep(page, { level: 1, seed: 1, camera: ctx.camera }, 90);
      return [await ctx.snap()];
    },
  },

  'l3-mid': {
    async run(page, ctx) {
      await startAndStep(page, { level: 3, seed: 3, camera: ctx.camera }, 0);
      await dbg(page, (z) => window.__game.debug.teleport(300 * z), Z_SCALE);
      await dbg(page, () => window.__game.debug.step(120, 1 / 60, { steer: 0 }));
      return [await ctx.snap()];
    },
  },

  train: {
    async run(page, ctx) {
      await startAndStep(page, { level: 4, seed: 4, hazards: false, camera: ctx.camera }, 0);
      await dbg(page, (z) => window.__game.debug.teleport(40 * z), Z_SCALE);
      // Ride until the gates drop, then brake and watch the train cross.
      await dbg(page, () => {
        const d = window.__game.debug;
        for (let i = 0; i < 1200 && !d.trains().some((c) => c.state === 'down'); i++) d.step(1);
        d.step(90, 1 / 60, { brake: true });
      });
      return [await ctx.snap()];
    },
  },

  knockdown: {
    async run(page, ctx) {
      await startAndStep(page, { level: 1, seed: 1, hazards: false, camera: ctx.camera }, 30);
      await dbg(page, (z) => window.__game.debug.spawn('amazon', { dz: 3 * z, x: 0 }), Z_SCALE);
      await dbg(page, () => window.__game.debug.step(45));
      return [await ctx.snap()];
    },
  },

  // The art-direction reference: the same street in three moods, mid-ride,
  // with traffic and a throw in the air.
  golden: {
    async run(page, ctx) {
      const out = [];
      for (const [level, name] of [[1, 'morning'], [3, 'sunset'], [5, 'night']]) {
        await startAndStep(page, { level, seed: 7, hazards: false, camera: ctx.camera }, 0);
        await dbg(page, () => window.__game.debug.teleport(120));
        await dbg(page, () => {
          const d = window.__game.debug;
          d.step(40, 1 / 60, { steer: 0.35 });
          d.spawn('sedan', { dz: 26, x: -1.8 });
          d.step(50, 1 / 60, { steer: 0 });
          d.step(1, 1 / 60, { throw: true });
          d.step(14, 1 / 60, { steer: 0 });
        });
        out.push(await ctx.snap(name));
      }
      return out;
    },
  },

  menus: {
    async run(page, ctx) {
      const out = [];
      const flow = (fn) => dbg(page, `window.__game.debug.flow.${fn}()`);
      await flow('toMenu');
      out.push(await ctx.snap('main', { dom: true }));
      await flow('toLoadout');
      out.push(await ctx.snap('loadout', { dom: true }));
      await flow('toShop');
      out.push(await ctx.snap('shop', { dom: true }));
      await flow('toLeaderboard');
      out.push(await ctx.snap('leaderboard', { dom: true }));
      await startAndStep(page, { level: 1, seed: 1, camera: ctx.camera }, 60);
      await dbg(page, () => window.__game.debug.flow.setPaused(true));
      out.push(await ctx.snap('pause'));
      await dbg(page, () => window.__game.debug.flow.setPaused(false));
      await dbg(page, () => window.__game.debug.end(false, 'time'));
      out.push(await ctx.snap('summary-time', { dom: true }));
      await startAndStep(page, { level: 1, seed: 1, camera: ctx.camera }, 10);
      await dbg(page, () => window.__game.debug.end(false, 'stars'));
      out.push(await ctx.snap('summary-stars', { dom: true }));
      return out;
    },
  },
};

for (const kind of HAZARDS) {
  SCENARIOS[`hazard:${kind}`] = {
    async run(page, ctx) {
      await startAndStep(page, { level: 1, seed: 1, hazards: false, camera: ctx.camera }, 30);
      await dbg(page, (k, z) => window.__game.debug.spawn(k, { dz: 9 * z }), kind, Z_SCALE);
      await dbg(page, () => window.__game.debug.step(20));
      return [await ctx.snap()];
    },
  };
}

// Package scenarios: every scripts/harness/scenarios/<package>.mjs default-exports
//   ({ dbg, startAndStep }) => ({ 'name': { viewport?, async run(page, ctx) } })
// so packages add scenarios without editing this file.
{
  const { existsSync, readdirSync } = await import('node:fs');
  const dir = new URL('./scenarios/', import.meta.url);
  if (existsSync(dir)) {
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.mjs')).sort()) {
      const make = (await import(new URL(f, dir))).default;
      Object.assign(SCENARIOS, make({ dbg, startAndStep }));
    }
  }
}

// mobile:<scenario> — same scenario on a 390x844 touch phone at DPR 2.
export function resolveScenario(name) {
  if (name.startsWith('mobile:')) {
    const inner = SCENARIOS[name.slice(7)];
    if (!inner) return null;
    return { ...inner, viewport: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } };
  }
  return SCENARIOS[name] || null;
}

export const DEFAULT_SCENARIOS = [
  'l1-start',
  'l3-mid',
  'train',
  'knockdown',
  ...HAZARDS.map((k) => `hazard:${k}`),
  'mobile:l1-start',
  'menus',
];
