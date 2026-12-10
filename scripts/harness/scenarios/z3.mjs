// Z3 — real draw cost (main + shadow pass), runtime step-down, end-of-shift page.
//
//   z3:peak4 / z3:peak5   the autopilot at the L4 / L5 draw-call peak (train
//                         crossing, parcel van, bots); the frame's main, shadow
//                         and total draws are printed to the console
//   z3:lowstep            L4 under way at high, then a RUNTIME step-down to low:
//                         the shadow pass must be gone (0 shadow draws)
//   z3:failpage           a failed, zero-delivery shift that tops an empty board:
//                         no "NEW RECORD", box score above the action bar
//
// Run: node scripts/shot.mjs z3:peak4 z3:peak5 z3:lowstep z3:failpage --camera chase,iso
const peak = (level, frame) => ({
  async run(page, ctx) {
    await page.evaluate(
      (o) => {
        const d = window.__game.debug;
        d.start(o);
        d.flow?.hud?.hideIntro?.(true);
        d.autopilot(true);
        d.step(o.frame);
      },
      { level, seed: 1, camera: ctx.camera, frame }
    );
    const shot = await ctx.snap();
    const s = await page.evaluate(() => window.__game.debug.stats());
    console.log(`[z3] L${level} ${ctx.camera}: main ${s.calls} + shadow ${s.shadowCalls} = ${s.totalCalls}`);
    return [shot];
  },
});

export default () => ({
  'z3:peak4': peak(4, 1890),
  'z3:peak5': peak(5, 870),

  'z3:lowstep': {
    async run(page, ctx) {
      await page.evaluate((camera) => {
        const g = window.__game, d = g.debug;
        g.quality.set('high');
        d.start({ level: 4, seed: 1, camera });
        d.flow?.hud?.hideIntro?.(true);
        d.autopilot(true);
        d.step(600);
      }, ctx.camera);
      const high = await ctx.snap('high');
      await page.evaluate(() => {
        const g = window.__game;
        g.quality.set('low');
        g.debug.step(20);
      });
      const low = await ctx.snap('low');
      const s = await page.evaluate(() => window.__game.debug.stats());
      console.log(`[z3] runtime low ${ctx.camera}: main ${s.calls} + shadow ${s.shadowCalls}`);
      await page.evaluate(() => window.__game.quality.set('high'));
      return [high, low];
    },
  },

  'z3:failpage': {
    async run(page, ctx) {
      await page.evaluate(async (camera) => {
        const g = window.__game, d = g.debug;
        try {
          localStorage.removeItem('gigaboy.scores');
        } catch {}
        d.start({ level: 4, seed: 1, camera });
        d.step(30);
        Object.assign(g.session.s, { score: 250, tips: 2 }); // tips, nothing delivered
        d.end(false, 'stars');
        await new Promise((r) => setTimeout(r, 900));
      }, ctx.camera);
      return [await ctx.snap('', { dom: true })];
    },
  },
});
