// R1 (atmosphere) scenarios.
//   r1:presets   every mood preset at the same spot (the level that will use it)
//   r1:ride3     3 consecutive frames while riding and steering: shadow stability
//   r1:far       deep into a shift: the street's end, the backdrop, stream-in
const MOODS = [
  ['golden_morning', 1],
  ['noon', 2],
  ['sunset', 3],
  ['overcast_rain', 4],
  ['night', 5],
  ['bizarro_dusk', 6],
];

export default ({ dbg, startAndStep }) => ({
  'r1:presets': {
    async run(page, ctx) {
      const out = [];
      for (const [name, level] of MOODS) {
        await startAndStep(page, { level, seed: 7, hazards: false, camera: ctx.camera }, 0);
        await dbg(page, (n) => window.__game.atmosphere.apply(n), name);
        await dbg(page, () => {
          const d = window.__game.debug;
          d.teleport(120);
          d.step(40, 1 / 60, { steer: 0.3 });
          d.spawn('sedan', { dz: 26, x: -1.8 });
          d.step(60, 1 / 60, { steer: 0 });
        });
        out.push(await ctx.snap(name));
      }
      return out;
    },
  },

  'r1:ride3': {
    async run(page, ctx) {
      await startAndStep(page, { level: 1, seed: 1, hazards: false, camera: ctx.camera }, 120, { steer: 0.4 });
      const out = [];
      for (let i = 0; i < 3; i++) {
        await dbg(page, () => window.__game.debug.step(1, 1 / 60, { steer: 0.4 }));
        out.push(await ctx.snap(`f${i}`));
      }
      return out;
    },
  },

  'r1:far': {
    async run(page, ctx) {
      const out = [];
      for (const [name, level] of [['golden_morning', 1], ['sunset', 3], ['night', 5]]) {
        await startAndStep(page, { level, seed: 2, hazards: false, camera: ctx.camera }, 0);
        await dbg(page, () => {
          const d = window.__game.debug;
          d.teleport(900);
          d.step(90, 1 / 60, { steer: 0 });
        });
        out.push(await ctx.snap(name));
      }
      return out;
    },
  },
});
