// B5 — the Gazette menus, the live attract street, the HUD.
//
//   b5:screens        every menu screen over the live street (main, route map,
//                     garage with the 3D ride cards, classifieds, standings,
//                     notices), then the success and failure front pages
//   b5:attract-leak   menu (attract) -> garage (showroom) -> route preview ->
//                     shift, three times; renderer.info.memory at the start of
//                     each shift must stay flat (throws if it drifts by > 8)
//
// Run: node scripts/shot.mjs b5:screens mobile:b5:screens b5:attract-leak
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default ({ dbg, startAndStep }) => ({
  'b5:screens': {
    async run(page, ctx) {
      const out = [];
      const flow = async (fn, ms = 900) => {
        await dbg(page, `window.__game.debug.flow.${fn}()`);
        await wait(ms);
      };
      await flow('toMenu', 1800);
      out.push(await ctx.snap('main', { dom: true }));
      await flow('toRoute', 1400);
      out.push(await ctx.snap('route', { dom: true }));
      await flow('toLoadout', 1400);
      out.push(await ctx.snap('loadout', { dom: true }));
      await flow('toShop');
      out.push(await ctx.snap('shop', { dom: true }));
      await flow('toLeaderboard');
      out.push(await ctx.snap('leaderboard', { dom: true }));
      await flow('toSettings');
      out.push(await ctx.snap('settings', { dom: true }));
      await startAndStep(page, { level: 2, seed: 2, camera: ctx.camera }, 60 * 20);
      await dbg(page, () => window.__game.debug.end(true, 'target'));
      await wait(400);
      out.push(await ctx.snap('front-page', { dom: true }));
      await startAndStep(page, { level: 4, seed: 4, camera: ctx.camera }, 60 * 8);
      await dbg(page, () => window.__game.debug.end(false, 'stars'));
      await wait(400);
      out.push(await ctx.snap('front-page-fail', { dom: true }));
      return out;
    },
  },
  'b5:attract-leak': {
    async run(page, ctx) {
      const mem = [];
      for (let i = 0; i < 3; i++) {
        await dbg(page, () => window.__game.debug.flow.toMenu());
        await wait(900);
        await dbg(page, () => window.__game.debug.flow.toLoadout());
        await wait(900);
        await dbg(page, () => window.__game.debug.flow.toRoute());
        await wait(900);
        await startAndStep(page, { level: 1, seed: 1, camera: ctx.camera }, 30);
        mem.push(await dbg(page, () => ({ ...window.__game.renderer.three.info.memory })));
      }
      const dg = mem[2].geometries - mem[0].geometries;
      const dt = mem[2].textures - mem[0].textures;
      console.log(`  b5 attract leak: geometries ${mem.map((m) => m.geometries).join(' -> ')}, textures ${mem.map((m) => m.textures).join(' -> ')}`);
      if (Math.abs(dg) > 8 || Math.abs(dt) > 8) throw new Error(`attract leak: dGeometries=${dg} dTextures=${dt}`);
      return [await ctx.snap('shift-3')];
    },
  },
});
