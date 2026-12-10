// B3 (weather, night, skylines) scenarios.
//   b3:presets    every level's own mood, riding (autopilot) past the intro card;
//                 logs draw calls per preset
//   b3:skyline    the same level at 0 / 150 / 300 / 450 / 600 m: the skyline changing
//   b3:rain       L4 riding in the rain, two moments (lightning forced in the second)
//   b3:night      L5 riding: pools, lit windows, a few frames apart
//   b3:low        L4 + L5 on the low quality tier
const LEVELS = [
  ['golden_morning', 1],
  ['noon', 2],
  ['sunset', 3],
  ['overcast_rain', 4],
  ['night', 5],
  ['bizarro_dusk', 6],
];

export default ({ dbg, startAndStep }) => {
  const ride = async (page, ctx, level, frames, seed = 7) => {
    await startAndStep(page, { level, seed, camera: ctx.camera }, 0);
    await dbg(page, (n) => {
      const d = window.__game.debug;
      d.autopilot(true);
      d.step(n);
    }, frames);
    await hideIntro(page);
  };
  // the level card is on a wall-clock timer; the harness steps faster than that
  // (and a teleport past unserved orders may end the shift: hide the end card, the world is what we look at)
  const hideIntro = (page) => dbg(page, () => {
    document.querySelector('[data-intro]')?.style.setProperty('display', 'none');
    for (const el of document.querySelectorAll('.screen')) el.style.setProperty('display', 'none');
  });
  const stats = (page) => dbg(page, () => {
    const s = window.__game.debug.render();
    return { calls: s.calls, tris: s.triangles, programs: s.programs, tier: window.__game.quality.tier };
  });
  return {
    'b3:presets': {
      async run(page, ctx) {
        const out = [];
        for (const [name, level] of LEVELS) {
          await ride(page, ctx, level, 420);
          console.log(`[b3] ${ctx.camera} ${name} ${JSON.stringify(await stats(page))}`);
          out.push(await ctx.snap(name));
        }
        return out;
      },
    },

    'b3:skyline': {
      async run(page, ctx) {
        const out = [];
        for (const level of [1, 3, 5]) {
          for (const m of [0, 150, 300, 450, 600]) {
            await startAndStep(page, { level, seed: 3, hazards: false, camera: ctx.camera }, 0);
            await dbg(page, (d0) => {
              const d = window.__game.debug;
              if (d0) d.teleport(d0);
              d.step(240, 1 / 60, { steer: 0 });
            }, m);
            await hideIntro(page);
            out.push(await ctx.snap(`L${level}-${String(m).padStart(3, '0')}m`));
          }
        }
        return out;
      },
    },

    'b3:rain': {
      async run(page, ctx) {
        await ride(page, ctx, 4, 600, 4);
        const out = [await ctx.snap('a')];
        await dbg(page, () => {
          const g = window.__game;
          g.debug.step(200);
          const r = g.atmosphere.rain;
          r._strike = 0.18; // mid-flash
          r._power = 1;
          g.debug.step(1);
        });
        out.push(await ctx.snap('flash'));
        return out;
      },
    },

    'b3:night': {
      async run(page, ctx) {
        await ride(page, ctx, 5, 500, 5);
        const out = [await ctx.snap('a')];
        await dbg(page, () => window.__game.debug.step(420));
        out.push(await ctx.snap('b'));
        return out;
      },
    },

    'b3:low': {
      async run(page, ctx) {
        const out = [];
        await dbg(page, () => window.__game.quality.set('low'));
        for (const level of [4, 5]) {
          await ride(page, ctx, level, 500, level);
          console.log(`[b3] low ${ctx.camera} L${level} ${JSON.stringify(await stats(page))}`);
          out.push(await ctx.snap(`L${level}`));
        }
        return out;
      },
    },
  };
};
