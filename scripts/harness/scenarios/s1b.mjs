// S1b — the dressed street (households, variants, poles and wires, trees, ground).
//
//   node scripts/shot.mjs s1b:spots --camera chase,iso     # same spots on all six levels + draw calls
//   node scripts/shot.mjs s1b:night --camera chase,iso     # L5 night + L4 rain
//   node scripts/shot.mjs mobile:s1b:phone --camera chase  # phone viewport
//   node scripts/shot.mjs s1b:lots --camera chase          # close-ups of ten lots, household named
//   node scripts/shot.mjs s1b:showcase --camera chase      # every building model with its dressing (incl. ones the plan does not place yet)
//   node scripts/shot.mjs s1b:stats --camera chase,iso     # draw calls / triangles at many points, no shots
const SPOTS = [
  [1, 0, 1],
  [1, 330, 1],
  [2, 0, 2],
  [2, 380, 2],
  [3, 120, 3],
  [3, 420, 3],
  [4, 0, 4],
  [4, 520, 4],
  [5, 200, 5],
  [6, 0, 6],
  [6, 300, 6],
];

export default ({ dbg, startAndStep }) => {
  const hide = (page) => dbg(page, () => {
    document.querySelector('[data-intro]')?.style.setProperty('display', 'none');
    for (const el of document.querySelectorAll('.screen')) el.style.setProperty('display', 'none');
  });
  const stats = async (page, label) => {
    const s = await dbg(page, () => {
      const g = window.__game;
      g.debug.render();
      const st = g.debug.stats();
      return { calls: st.calls, tris: st.triangles, geos: st.geometries, tier: g.quality?.tier, inst: Object.values(g.street.batchStats?.() ?? {}).reduce((a, b) => a + b, 0) };
    });
    console.log(`[s1b] ${label} ${JSON.stringify(s)}`);
    return s;
  };
  const go = async (page, ctx, level, dist, seed, frames = 90) => {
    await startAndStep(page, { level, seed, hazards: false, camera: ctx.camera }, 0);
    if (dist) await dbg(page, (d) => window.__game.debug.teleport(d), dist);
    await dbg(page, (n) => window.__game.debug.step(n, 1 / 60, { steer: 0 }), frames);
    await hide(page);
  };
  // Point the active camera at a parcel (world coords) from the sidewalk / road.
  const look = (page, eye, at) => dbg(page, (e, a) => {
    const c = window.__game.camera;
    c.position.set(e[0], e[1], e[2]);
    if (c.isPerspectiveCamera) {
      c.fov = 55;
      c.updateProjectionMatrix();
    }
    c.lookAt(a[0], a[1], a[2]);
    c.updateMatrixWorld(true);
  }, eye, at);

  return {
    's1b:spots': {
      async run(page, ctx) {
        const out = [];
        for (const [level, dist, seed] of SPOTS) {
          await go(page, ctx, level, dist, seed);
          await stats(page, `L${level}@${dist} ${ctx.camera}`);
          out.push(await ctx.snap(`L${level}-${dist}`));
        }
        return out;
      },
    },
    's1b:stats': {
      async run(page, ctx) {
        for (const level of [1, 2, 3, 4, 5, 6]) {
          let worst = null;
          for (let dist = 0; dist <= 900; dist += 75) {
            await go(page, ctx, level, dist, level, 30);
            const s = await stats(page, `L${level}@${dist} ${ctx.camera}`);
            if (!worst || s.calls > worst.calls) worst = { ...s, dist };
          }
          console.log(`[s1b] worst L${level} ${ctx.camera} ${JSON.stringify(worst)}`);
        }
        return [];
      },
    },
    // Placed vs rejected per keep-clear rule and per district, household mix,
    // and how many distinguishing things each lot shows (levels' own seeds).
    's1b:density': {
      async run(page, ctx) {
        const total = {};
        for (const level of [1, 2, 3, 4, 5, 6]) {
          await startAndStep(page, { level, hazards: false, camera: ctx.camera }, 0);
          await dbg(page, () => { window.__game.street.scenery.dressStats = {}; });
          for (let dist = 0; dist <= 900; dist += 60) {
            await dbg(page, (d) => window.__game.debug.teleport(d), dist);
            await dbg(page, () => window.__game.debug.step(2, 1 / 60, { steer: 0 }));
          }
          const st = await dbg(page, () => window.__game.street.scenery.dressStats);
          for (const [d, s] of Object.entries(st)) {
            const t = (total[d] ??= { lots: 0, placed: 0, fill: 0, rej: {}, tells: { ok: 0, fail: 0 }, failed: {}, kinds: {}, shown: [0, 0, 0, 0, 0] });
            t.lots += s.lots;
            t.placed += s.placed;
            t.fill += s.fill;
            t.tells.ok += s.tells.ok;
            t.tells.fail += s.tells.fail;
            for (const [k, v] of Object.entries(s.rej)) t.rej[k] = (t.rej[k] ?? 0) + v;
            for (const [k, v] of Object.entries(s.failed)) t.failed[k] = (t.failed[k] ?? 0) + v;
            for (const [k, v] of Object.entries(s.kinds)) t.kinds[k] = (t.kinds[k] ?? 0) + v;
            s.shown.forEach((v, i) => { t.shown[i] += v; });
          }
        }
        console.log('[s1b] density district | lots | plain% | placed | rejected (lotline house drive taken walk throw parcel backfence) | tells ok/fail | fills | lots showing 0/1/2/3/4+ | most failed tells');
        for (const [d, t] of Object.entries(total)) {
          const r = t.rej;
          const plain = t.lots ? Math.round((100 * (t.kinds.plain ?? 0)) / Math.max(1, t.lots - (t.kinds.shop ?? 0) - (t.kinds.civic ?? 0))) : 0;
          const failed = Object.entries(t.failed).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k}:${v}`).join(' ');
          console.log(`[s1b] density ${d} | ${t.lots} | ${plain}% | ${t.placed} | ${r.lotline ?? 0} ${r.house ?? 0} ${r.drive ?? 0} ${r.taken ?? 0} ${r.walk ?? 0} ${r.throw ?? 0} ${r.parcel ?? 0} ${r.backfence ?? 0} | ${t.tells.ok}/${t.tells.fail} | ${t.fill} | ${t.shown.join('/')} | ${failed}`);
        }
        return [];
      },
    },
    // The tier forced low: small clutter goes first (instances by batch, high vs low).
    's1b:tier': {
      async run(page, ctx) {
        const out = [];
        for (const tier of ['high', 'low']) {
          await dbg(page, (t) => window.__game?.quality?.set?.(t), tier);
          await go(page, ctx, 1, 120, 1);
          await dbg(page, (t) => window.__game.quality.set(t), tier); // hold it (auto may move it)
          const s = await stats(page, `tier=${tier} L1@120 ${ctx.camera}`);
          const sc = await dbg(page, () => ({ tier: window.__game.street.scenery.tier, clutter: window.__game.street.scenery.clutter, smallDist: window.__game.street.scenery.smallDist }));
          console.log(`[s1b] tier ${tier} scenery ${JSON.stringify(sc)} inst ${s.inst}`);
          out.push(await ctx.snap(`L1-120-${tier}`));
        }
        await dbg(page, () => window.__game.quality.set('high'));
        return out;
      },
    },
    // What the street publishes for the neighbourhood (scenery.places).
    's1b:places': {
      async run(page, ctx) {
        for (const level of [1, 2, 4]) {
          await go(page, ctx, level, 200, level);
          const r = await dbg(page, (withSample) => {
            const pl = window.__game.street.scenery.places;
            const kinds = {};
            for (const p of pl) kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
            const sample = {};
            for (const p of pl) if (!sample[p.kind]) sample[p.kind] = { ...p, parcel: p.parcel ? { model: p.parcel.model, kind: p.parcel.kind, z0: p.parcel.z0 } : null, unit: p.unit ? { set: p.unit.set, order: p.unit.order } : undefined };
            const lots = window.__game.street.lots?.lots ?? window.__game.street.lots ?? [];
            const matched = Array.isArray(lots) ? lots.filter((l) => pl.some((p) => p.kind === 'door' && p.parcel === l.parcel)).length : null;
            const withParcel = Array.isArray(lots) ? lots.filter((l) => l.parcel).length : null;
            const doors = pl.filter((p) => p.kind === 'door').length;
            return { total: pl.length, kinds, lots: Array.isArray(lots) ? lots.length : null, lotsWithParcel: withParcel, doors, matched, sample: withSample ? sample : undefined };
          }, level === 1);
          console.log(`[s1b] places L${level} ${JSON.stringify(r)}`);
        }
        return [];
      },
    },
    // Batch keys and live instances, and every draw call's owner in one frame.
    's1b:batches': {
      async run(page, ctx) {
        await go(page, ctx, 4, 520, 4);
        const r = await dbg(page, () => {
          const g = window.__game;
          const r3 = g.renderer.three;
          const calls = {};
          const orig = r3.renderBufferDirect.bind(r3);
          r3.renderBufferDirect = (cam, scene, geo, mat, obj, group) => {
            const k = `${obj.name || obj.type}${cam.isOrthographicCamera && !g.camera.isOrthographicCamera ? ' [shadow]' : ''}`;
            calls[k] = (calls[k] || 0) + 1;
            return orig(cam, scene, geo, mat, obj, group);
          };
          g.debug.render();
          r3.renderBufferDirect = orig;
          return { batches: g.street.batchStats(), calls };
        });
        console.log(`[s1b] batches ${ctx.camera} ${JSON.stringify(r, null, 1)}`);
        return [];
      },
    },
    // Node trees of a few models (names from S1B_DUMP, comma separated).
    's1b:dump': {
      async run(page) {
        await startAndStep(page, { level: 1, seed: 1, hazards: false }, 2);
        const names = (process.env.S1B_DUMP || 'tree_oak_b,tree_birch_a,prop_garage_a').split(',');
        const r = await dbg(page, (ns) => {
          const g = window.__game;
          const sc = g.street.scenery;
          const out = {};
          for (const n of ns) {
            const rec = sc.models.get(n);
            const lines = [];
            const walk = (o, d) => {
              const p = o.position;
              lines.push(`${'  '.repeat(d)}${o.name || o.type}${o.isMesh ? ` [${o.material?.userData?.gbName ?? o.userData.gbMat}] v${o.geometry.attributes.position.count}` : ''} (${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)})${o.visible ? '' : ' HIDDEN'}`);
              for (const c of o.children) walk(c, d + 1);
            };
            const inst = sc.assets.instance(n);
            walk(inst, 0);
            out[n] = { nodes: rec?.nodes, vars: rec?.vars, lod1: rec?.lod1, box: rec?.box && { minX: rec.box.minX, maxX: rec.box.maxX, minZ: rec.box.minZ, maxZ: rec.box.maxZ, h: rec.box.h, hiMinX: rec.box.hiMinX, hiMaxX: rec.box.hiMaxX }, tree: lines.slice(0, 60) };
          }
          return out;
        }, names);
        console.log(JSON.stringify(r, null, 1));
        return [];
      },
    },
    's1b:night': {
      async run(page, ctx) {
        const out = [];
        for (const [level, dist] of [[5, 0], [5, 260], [4, 200]]) {
          await go(page, ctx, level, dist, level, 240);
          await stats(page, `L${level}@${dist} ${ctx.camera}`);
          out.push(await ctx.snap(`L${level}-${dist}`));
        }
        return out;
      },
    },
    's1b:phone': {
      async run(page, ctx) {
        const out = [];
        for (const [level, dist] of [[1, 120], [3, 260]]) {
          await go(page, ctx, level, dist, level);
          await stats(page, `phone L${level}@${dist} ${ctx.camera}`);
          out.push(await ctx.snap(`L${level}-${dist}`));
        }
        return out;
      },
    },
    // Close-ups of ten building lots from the opposite sidewalk, with the household named.
    's1b:lots': {
      async run(page, ctx) {
        const out = [];
        const picks = [[1, 80], [1, 260], [2, 150], [3, 200], [4, 120], [4, 380], [5, 300], [6, 90], [6, 240], [2, 420]];
        let k = 0;
        for (const [level, dist] of picks) {
          await go(page, ctx, level, dist, level, 20);
          const info = await dbg(page, () => {
            const g = window.__game;
            const plan = g.street.plan;
            const pz = g.rider.position.z;
            for (const side of [1, -1]) {
              const ps = plan.parcelsIn(side, pz - 25, pz - 60).filter((p) => p.kind === 'building' && p._placed);
              if (!ps.length) continue;
              const p = ps[0];
              const z = p.originZ;
              const hh = p._hh ?? null;
              return { side, z, model: p.model, district: p.district, household: hh?.kind ?? '(none)', setback: p.setback, deep: p.deep };
            }
            return null;
          });
          if (!info) continue;
          const sx = info.side;
          await look(page, [-sx * 3.0, 3.2, info.z + 13], [sx * 10, 2.2, info.z - 1]);
          console.log(`[s1b] lot ${k} L${level}@${dist} ${JSON.stringify(info)}`);
          out.push(await ctx.snap(`${k++}-L${level}-${info.household}-${info.model}`));
        }
        return out;
      },
    },
    // Every building model in turn on a test street, dressed: the plan places only
    // some of them today, so this shows the variant parts and the dressing on all.
    's1b:showcase': {
      async run(page, ctx) {
        const out = [];
        await go(page, ctx, 1, 0, 1, 10);
        const names = await dbg(page, () => window.__game.street.scenery.buildings());
        for (const name of names) {
          const ok = await dbg(page, (n) => window.__game.street.scenery.showcase?.(n, window.__game.street.plan), name);
          if (!ok) continue;
          await dbg(page, () => window.__game.debug.render());
          await look(page, [ok.x - 11, 5, ok.z + 15], [ok.x + 6, 2.5, ok.z - 3]);
          out.push(await ctx.snap(`${name}-${ok.household}`));
        }
        return out;
      },
    },
  };
};
