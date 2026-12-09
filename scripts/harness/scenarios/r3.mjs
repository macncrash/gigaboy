// R3 — cameras and quality tiers. Every scenario runs in whichever camera(s)
// --camera names; `mobile:<name>` runs it on a portrait phone.
//
//   node scripts/shot.mjs r3:rest r3:boost r3:steer r3:knockdown r3:tree r3:porch-near r3:toggle --camera chase,iso
//
// wire(): Game does not (yet) call cameras.watch({ street, throws }); the
// scenarios do it so the porch / reticle cut-outs are visible in the shots.
import { Z_SCALE } from '../../../src/world/layout.js';

export default ({ dbg, startAndStep }) => {
  const wire = (page) =>
    dbg(page, () => {
      const g = window.__game;
      if (!g.cameras._watch) g.cameras.watch({ street: g.street, throws: g.throws });
    });
  const start = async (page, ctx, opts, frames = 0, input = {}) => {
    await startAndStep(page, { seed: 1, hazards: false, camera: ctx.camera, ...opts }, 0);
    await wire(page);
    if (frames) await dbg(page, (n, i) => window.__game.debug.step(n, 1 / 60, i), frames, input);
  };
  const step = (page, n, input = {}) => dbg(page, (k, i) => window.__game.debug.step(k, 1 / 60, i), n, input);

  return {
    'r3:rest': {
      async run(page, ctx) {
        await start(page, ctx, { level: 1 }, 90);
        return [await ctx.snap()];
      },
    },

    'r3:boost': {
      async run(page, ctx) {
        await start(page, ctx, { level: 1 }, 30);
        await step(page, 50, { boost: true });
        return [await ctx.snap()];
      },
    },

    'r3:steer': {
      async run(page, ctx) {
        await start(page, ctx, { level: 1 }, 40);
        await step(page, 22, { steer: 1 });
        const a = await ctx.snap('right');
        await step(page, 40, { steer: -1 });
        const b = await ctx.snap('left');
        return [a, b];
      },
    },

    // Knocked off by a parcel van: the pull-back beat, then the settle.
    'r3:knockdown': {
      async run(page, ctx) {
        await start(page, ctx, { level: 1 }, 30);
        await dbg(page, (z) => window.__game.debug.spawn('amazon', { dz: 3 * z, x: 0 }), Z_SCALE);
        const out = [];
        for (let i = 0; i < 90 && !(await dbg(page, () => window.__game.rider.down)); i++) await step(page, 1);
        await step(page, 40);
        out.push(await ctx.snap('down'));
        for (let i = 0; i < 200 && (await dbg(page, () => window.__game.rider.down)); i++) await step(page, 1);
        await step(page, 12);
        out.push(await ctx.snap('remount'));
        return out;
      },
    },

    // The art reference's morning shot: rider passing a street tree on the
    // delivery side, throw in the air.
    'r3:tree': {
      async run(page, ctx) {
        await start(page, ctx, { level: 1, seed: 7 }, 0);
        await dbg(page, () => window.__game.debug.teleport(120));
        await step(page, 40, { steer: 0.35 });
        await dbg(page, () => window.__game.debug.spawn('sedan', { dz: 26, x: -1.8 }));
        await step(page, 50);
        await step(page, 1, { throw: true });
        await step(page, 14);
        const a = await ctx.snap('morning');
        // Hug the right kerb under the trees.
        await step(page, 45, { steer: 1 });
        const b = await ctx.snap('kerb');
        return [a, b];
      },
    },

    // Two-sided street (L3): the next porches on the near (-X) side, under
    // their own roofs in the iso view.
    'r3:porch-near': {
      async run(page, ctx) {
        await start(page, ctx, { level: 3, seed: 3 }, 0);
        await dbg(page, (z) => window.__game.debug.teleport(150 * z), Z_SCALE);
        await step(page, 40, { steer: -0.6 });
        await step(page, 20);
        return [await ctx.snap()];
      },
    },

    // Toggle mid-ride (and mid-throw): frames inside the blend, then settled.
    'r3:toggle': {
      async run(page, ctx) {
        await start(page, ctx, { level: 1 }, 60);
        await step(page, 1, { throw: true });
        await dbg(page, () => window.__game.cameras.toggle());
        const out = [];
        for (const [n, name] of [[8, 'a'], [14, 'b'], [20, 'c'], [30, 'd']]) {
          await step(page, n);
          out.push(await ctx.snap(name));
        }
        const nan = await dbg(page, () => window.__game.debug.state().nan);
        if (nan) throw new Error('NaN during camera blend');
        return out;
      },
    },

    // Quality: a runtime step to 'low' (what the auto step-down does): pixel
    // ratio and draw distance follow; shadows/antialias are startup-only.
    'r3:low': {
      async run(page, ctx) {
        await dbg(page, () => window.__game.quality.set('low'));
        await start(page, ctx, { level: 1 }, 90);
        return [await ctx.snap()];
      },
    },
  };
};
