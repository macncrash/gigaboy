One file per package: `<package>.mjs` default-exports a function that receives
the helpers and returns a map of named scenarios.

```js
export default ({ dbg, startAndStep }) => ({
  'r4:throw-arc': {
    async run(page, ctx) {
      await startAndStep(page, { level: 1, seed: 1, hazards: false, camera: ctx.camera }, 60);
      await dbg(page, () => window.__game.debug.step(1, 1 / 60, { throw: true }));
      await dbg(page, () => window.__game.debug.step(10));
      return [await ctx.snap()];
    },
  },
});
```

Run: `node scripts/shot.mjs r4:throw-arc --camera chase,iso`.
