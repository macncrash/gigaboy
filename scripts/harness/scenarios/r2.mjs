// R2 — the street. Teleports down the street and reports debug.stats().
//
//   node scripts/shot.mjs r2:walk --camera chase,iso    # shots + stats at several points of L1 and L3
//   node scripts/shot.mjs r2:cross --camera chase,iso   # a cross street
//   node scripts/shot.mjs r2:moods --camera chase       # the same street in every level's mood
//   node scripts/shot.mjs r2:dump                       # model facts (JSON on stdout)
export default ({ dbg, startAndStep }) => {
  const stats = async (page, label) => {
    const s = await dbg(page, () => {
      const g = window.__game;
      g.debug.render();
      const st = g.debug.stats();
      return { calls: st.calls, tris: st.triangles, geos: st.geometries, tex: st.textures, batches: g.street.batchStats?.(), lots: g.street.lots.length };
    });
    console.log(`[r2] ${label} ${JSON.stringify(s)}`);
    return s;
  };
  const go = async (page, ctx, level, dist, frames = 30, input = {}) => {
    await startAndStep(page, { level, seed: 1, hazards: false, camera: ctx.camera }, 0);
    if (dist) await dbg(page, (d) => window.__game.debug.teleport(d), dist);
    await dbg(page, (n, i) => window.__game.debug.step(n, 1 / 60, i), frames, input);
  };
  // Autopilot pace breakdown for one level: throws, landings, ammo starvation.
  const pace = (level) => ({
    async run(page) {
      const r = await dbg(page, (lv) => {
        const d = window.__game.debug;
        d.start({ level: lv, seed: 1 });
        d.autopilot(true);
        let starved = 0;
        let boost = 0;
        const g = window.__game;
        const misses = [];
        const offMiss = g.bus.on('miss', (e) => {
          let best = null;
          for (const l of g.street.lots) {
            if (!l.porch) continue;
            const dx = e.at.x - l.porch.x;
            const dz = e.at.z - l.porch.z;
            if (!best || Math.hypot(dx, dz) < Math.hypot(best.dx, best.dz)) best = { dx: +dx.toFixed(2), dz: +dz.toFixed(2), used: l.used, model: l.model, px: +l.porch.x.toFixed(2), py: +l.porch.y.toFixed(2) };
          }
          misses.push({ x: +e.at.x.toFixed(2), z: +e.at.z.toFixed(1), rx: +g.rider.position.x.toFixed(2), best });
        });
        for (let f = 0; f < 60 * 120; f++) {
          const st = d.step(1);
          if (g.session.s.ammo === 0) starved++;
          if (st.ended) break;
        }
        const ev = d.events();
        const c = {};
        for (const e of ev) c[e.type + (e.result ? ':' + e.result : '') + (e.reason ? ':' + e.reason : '')] = (c[e.type + (e.result ? ':' + e.result : '') + (e.reason ? ':' + e.reason : '')] || 0) + 1;
        offMiss();
        const st = d.state();
        return { misses, t: st.time, delivered: st.delivered, dist: Math.round(st.distance), starvedS: +(starved / 60).toFixed(1), c, boost };
      }, level);
      console.log(`[pace] L${level} ${JSON.stringify(r)}`);
      return [];
    },
  });
  return {
    'r2:pace1': pace(1),
    'r2:pace2': pace(2),
    'r2:pace3': pace(3),
    'r2:pace5': pace(5),
    'r2:pace6': pace(6),
    'r2:walk': {
      async run(page, ctx) {
        const out = [];
        for (const [level, dist] of [[1, 0], [1, 160], [1, 420], [3, 90], [3, 300], [4, 520]]) {
          await go(page, ctx, level, dist, 40);
          await stats(page, `L${level}@${dist} ${ctx.camera}`);
          out.push(await ctx.snap(`L${level}-${dist}`));
        }
        return out;
      },
    },
    'r2:cross': {
      async run(page, ctx) {
        const out = [];
        for (const level of [1, 3]) {
          await go(page, ctx, level, 0, 0);
          const z = await dbg(page, () => {
            const p = window.__game.street.plan;
            for (let i = 0; i < 60; i++) if (p.row(i).cross) return -p.row(i).z;
            return 0;
          });
          await go(page, ctx, level, Math.max(0, z - 22), 30);
          await stats(page, `cross L${level}@${z} ${ctx.camera}`);
          out.push(await ctx.snap(`L${level}`));
        }
        return out;
      },
    },
    'r2:moods': {
      async run(page, ctx) {
        const out = [];
        for (const level of [1, 2, 3, 4, 5, 6]) {
          await go(page, ctx, level, 200, 40);
          await stats(page, `mood L${level} ${ctx.camera}`);
          out.push(await ctx.snap(`L${level}`));
        }
        return out;
      },
    },
    'r2:debug': {
      async run(page, ctx) {
        await go(page, ctx, 2, 200, 40);
        const d = await dbg(page, () => {
          const g = window.__game;
          const pz = g.rider.position.z;
          const porches = g.street.lots.filter((l) => l.deliverable && l.side > 0).map((l) => +l.porch.z.toFixed(1)).filter((z) => z < pz + 10 && z > pz - 60);
          const trees = (g.street.scenery.debugTrees || []).filter((t) => t.side > 0 && t.z < pz + 10 && t.z > pz - 60);
          return { pz, porches, trees };
        });
        console.log(JSON.stringify(d));
        return [await ctx.snap()];
      },
    },
    'r2:dump': {
      async run(page) {
        const out = await dbg(page, () => {
          const A = window.__game.assets;
          const names = [...A.list('house_'), ...A.list('apt_'), ...A.list('far_'), ...A.list('prop_'), ...A.list('tree_'), ...A.list('veh_')];
          const r = {};
          for (const n of names) {
            const o = A.instance(n);
            const gb = o.userData.gb;
            const an = {};
            for (const [k, v] of Object.entries(gb.anchors)) an[k] = [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
            const parts = (l) => A.parts(n, l).map((p) => `${p.materialKey}:${p.geometry.index.count / 3}`);
            r[n] = { info: A.info(n), anchors: an, nodes: Object.keys(gb.nodes), p0: parts(0), p1: parts(1) };
          }
          return r;
        });
        console.log(JSON.stringify(out));
        return [];
      },
    },
  };
};
