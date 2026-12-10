// F1 — the street as a neighbourhood: frontage rhythm, the rail corridor,
// the ground under a long ride, customers-only orders.
//
//   node scripts/shot.mjs f1:boxes                        # model footprints (JSON on stdout)
const dbg = (page, fn, ...args) => page.evaluate(fn, ...args);
async function startAndStep(page, opts, frames, input = {}) {
  await dbg(page, (o) => window.__game.debug.start(o), opts);
  if (frames) await dbg(page, (n, i) => window.__game.debug.step(n, 1 / 60, i), frames, input);
}

// Order-target spacing along each side over the distance an e-bike covers in
// the level's time limit at base speed (streams the plan that far, then
// restarts the level). customersOnly: flip the feature flag first.
const spacing = (customersOnly) => async (page) => {
  const out = await page.evaluate((co) => {
    const g = window.__game;
    const LV = [[0.5, 110], [0.8, 110], [1.0, 105], [1.2, 100], [1.4, 95], [1.1, 100]];
    const res = [];
    const prev = g.features.customersOnly;
    g.features.customersOnly = co;
    for (let level = 1; level <= 6; level++) {
      g.debug.start({ level, seed: level, hazards: false });
      const [sp, tl] = LV[level - 1];
      const D = (3.2 + 3 * 0.75) * sp * 1.5 * tl;
      g.street._lots.stream(0, D + 60);
      const lots = g.street.lots.filter((l) => l.deliverable && l.porch && l.porch.z > -D);
      const all = g.street.lots.filter((l) => l.porch || l.model);
      const st = { level, D: Math.round(D), orders: lots.length, sides: {} };
      for (const side of [-1, 1]) {
        const z = lots.filter((l) => l.side === side).map((l) => l.porch.z).sort((a, b) => b - a);
        const d = [];
        for (let i = 1; i < z.length; i++) d.push(z[i - 1] - z[i]);
        if (!d.length) continue;
        const mean = d.reduce((a, b) => a + b, 0) / d.length;
        const sd = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length);
        st.sides[side] = { n: z.length, mean: +mean.toFixed(2), sd: +sd.toFixed(2), min: +Math.min(...d).toFixed(2), max: +Math.max(...d).toFixed(2), first: +(-z[0]).toFixed(1) };
      }
      // Both sides together, in order: the gap before each side change.
      const both = [...lots].sort((a, b) => b.porch.z - a.porch.z);
      let minCross = Infinity;
      for (let i = 1; i < both.length; i++) if (both[i].side !== both[i - 1].side) minCross = Math.min(minCross, both[i - 1].porch.z - both[i].porch.z);
      st.minCross = Number.isFinite(minCross) ? +minCross.toFixed(1) : null;
      st.firstOrder = both.length ? +(-both[0].porch.z).toFixed(1) : null;
      // Model repeats (per building, from the plan): the same model among the
      // last 4 buildings on its side, or across the street within 30 m.
      const plan = g.street.plan;
      if (plan?.parcelsIn) {
        const bs = { '-1': [], 1: [] };
        const kinds = {};
        for (let i = 0; i <= plan.indexAt(-D); i++) {
          const r = plan.row(i);
          for (const side of [-1, 1]) for (const p of r.parcels[side]) {
            kinds[p.kind] = (kinds[p.kind] || 0) + 1;
            if (p.kind === 'building') bs[side].push(p);
            if (p.deep) kinds.deep = (kinds.deep || 0) + 1;
          }
        }
        let rep = 0;
        let across = 0;
        for (const side of [-1, 1]) {
          const seq = bs[side].sort((a, b) => b.z0 - a.z0);
          for (let i = 1; i < seq.length; i++) if (seq.slice(Math.max(0, i - 4), i).some((q) => q.model === seq[i].model)) rep++;
          for (const p of seq) if (bs[-side].some((q) => q.model === p.model && q.z1 < p.z0 + 30 && q.z0 > p.z1 - 30)) across++;
        }
        st.repeatsLast4 = rep;
        st.repeatsAcross = across;
        st.kinds = kinds;
        st.rails = plan.rails(0, -D).map((r) => Math.round(-r.z));
        st.crosses = plan.crossings(0, -D).map((c) => Math.round(-c.z));
      } else {
        st.repeatsLast4 = all.length;
      }
      res.push(st);
    }
    g.features.customersOnly = prev;
    return res;
  }, customersOnly);
  for (const s of out) console.log(`[f1:spacing${customersOnly ? ':co' : ''}] ${JSON.stringify(s)}`);
  return [];
};

// Autopilot plays levels 1-6 (like scripts/smoke.mjs) with customersOnly set
// as given; prints one line per level in smoke's format.
const play = (customersOnly) => async (page, ctx) => {
  const only = (process.env.F1_LEVELS || '1,2,3,4,5,6').split(',').map(Number);
  for (const level of only) {
    const r = await page.evaluate(
      async ({ level, camera, co }) => {
        const g = window.__game;
        const prev = g.features.customersOnly;
        g.features.customersOnly = co;
        const d = g.debug;
        d.start({ level, seed: 1, camera });
        d.autopilot(true);
        const cnt = { throw: 0, miss: 0, brakeT: 0 };
        const offs = [g.bus.on('throw', () => cnt.throw++), g.bus.on('miss', () => cnt.miss++)];
        let st;
        let calls = 0;
        let firstMiss = null;
        let firstOrderT = null;
        for (let k = 0; k < 40; k++) {
          for (let f = 0; f < 600; f++) {
            st = d.step(1);
            if (firstMiss == null && st.missed > 0) firstMiss = +st.time.toFixed(1);
            if (st.ended) break;
          }
          calls = Math.max(calls, d.render().calls);
          if (st.ended) break;
        }
        d.autopilot(false);
        g.features.customersOnly = prev;
        void firstOrderT;
        for (const off of offs) off?.();
        const throws = cnt.throw;
        const misses = cnt.miss;
        return { success: st.success, reason: st.reason, delivered: st.delivered, target: st.target, t: +st.time.toFixed(2), stars: st.stars, missed: st.missed, windows: st.windows, penalties: +(+st.penalties).toFixed(2), both: st.doubleCounted, calls, firstMiss, dist: Math.round(st.distance), throws, misses };
      },
      { level, camera: ctx.camera, co: customersOnly }
    );
    console.log(`[f1:play${customersOnly ? ':co' : ''}] L${level} ${ctx.camera} ${r.success ? 'PASS' : 'FAIL'} reason=${r.reason} ${r.delivered}/${r.target} t=${r.t}s stars=${r.stars} missed=${r.missed} windows=${r.windows} penalties=${r.penalties} double=${r.both} calls=${r.calls} firstMissT=${r.firstMiss} dist=${r.dist} throws=${r.throws} missThrows=${r.misses}`);
  }
  return [];
};

// The first 100 m of a level: one frame near the start line.
const opening = (level) => ({
  async run(page, ctx) {
    await startAndStep(page, { level, seed: 1, hazards: false, camera: ctx.camera }, 60);
    return [await ctx.snap()];
  },
});

// A teleport walk down a level: frames at a few distances.
const walk = (level, dists, input = {}) => ({
  async run(page, ctx) {
    const out = [];
    for (const dist of dists) {
      await startAndStep(page, { level, seed: 1, hazards: false, camera: ctx.camera }, 0);
      await dbg(page, (d) => window.__game.debug.teleport(d), dist);
      await dbg(page, (i) => window.__game.debug.step(40, 1 / 60, i), input);
      out.push(await ctx.snap(`${dist}`));
    }
    return out;
  },
});

// Why the autopilot misses customers: one line per missed order.
const diag = (level, co) => ({
  async run(page) {
    const r = await page.evaluate(
      ({ level, co }) => {
        const g = window.__game;
        const prev = g.features.customersOnly;
        g.features.customersOnly = co;
        const d = g.debug;
        d.start({ level, seed: 1 });
        d.autopilot(true);
        const log = [];
        let lastOrder = null;
        const offs = [
          g.bus.on('order:missed', (e) => {
            const l = g.street.lots.find((x) => x.id === e.lotId);
            const p = g.rider.position;
            log.push({ t: +g.session.s.time.toFixed(1), side: l?.side, pz: l ? +(-l.porch.z).toFixed(0) : null, px: l ? +l.porch.x.toFixed(2) : null, rx: +p.x.toFixed(2), ammo: g.session.s.ammo, prev: lastOrder, trains: g.trains.crossings.filter((c) => c.state !== 'idle').map((c) => c.state), hz: g.hazards.items.filter((h) => Math.abs(h.mesh.position.z - (l?.porch.z ?? 0)) < 25).map((h) => h.kind) });
          }),
          g.bus.on('delivery', (e) => {
            const l = g.street.lots.find((x) => x.id === e.lotId || x.id === e.lot);
            lastOrder = { t: +g.session.s.time.toFixed(1), side: l?.side ?? e.side ?? null, z: l ? +(-l.porch.z).toFixed(0) : null };
          }),
        ];
        let st;
        for (let f = 0; f < 60 * 110; f++) {
          st = d.step(1);
          if (st.ended) break;
        }
        for (const off of offs) off?.();
        d.autopilot(false);
        g.features.customersOnly = prev;
        return { st: { t: st.time, delivered: st.delivered, missed: st.missed, dist: Math.round(st.distance) }, log };
      },
      { level, co }
    );
    console.log(`[f1:diag] L${level} co=${co} ${JSON.stringify(r.st)}`);
    for (const m of r.log) console.log(`  ${JSON.stringify(m)}`);
    return [];
  },
});

export default () => ({
  'f1:diag4': diag(4, true),
  'f1:diag5': diag(5, true),
  'f1:diag2': diag(2, false),
  'f1:spacing': { run: spacing(false) },
  'f1:spacing-co': { run: spacing(true) },
  'f1:play': { run: play(false) },
  'f1:play-co': { run: play(true) },
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((l) => [`f1:open${l}`, opening(l)])),
  'f1:walk1': walk(1, [120, 260, 400]),
  'f1:walk3': walk(3, [150, 330, 520]),
  'f1:walk4': walk(4, [200, 420, 640]),
  // L5 on the e-unicycle boosting 1500 m: ground under the rider all the way.
  'f1:ground': {
    async run(page, ctx) {
      await startAndStep(page, { level: 5, seed: 5, vehicle: 'euni', hazards: false, camera: ctx.camera }, 0);
      const out = [];
      const r = await dbg(page, () => {
        const g = window.__game;
        const d = g.debug;
        g.trains.enabled = false; // ride straight through
        const log = [];
        for (let f = 0; f < 60 * 120 && g.rider.distance < 1500; f++) {
          d.step(1, 1 / 60, { boost: true, steer: 0 });
          g.session.s.stamina = 100;
          if (f % 600 === 0) log.push({ d: Math.round(g.rider.distance), groundFar: Math.round(-g.street.ground.zFar) });
        }
        return { distance: Math.round(g.rider.distance), groundFar: Math.round(-g.street.ground.zFar), log };
      });
      console.log(`[f1:ground] ${JSON.stringify(r)}`);
      out.push(await ctx.snap('1500m'));
      return out;
    },
  },
  // A train crossing: approach, gates down, train across the road.
  'f1:train': {
    async run(page, ctx) {
      const out = [];
      for (const level of [4, 5]) {
        await startAndStep(page, { level, seed: 1, hazards: false, camera: ctx.camera }, 0);
        await dbg(page, () => {
          const d = window.__game.debug;
          for (let i = 0; i < 3000 && !d.trains().some((c) => c.state === 'warn'); i++) d.step(1);
          d.step(20);
        });
        out.push(await ctx.snap(`L${level}-warn`));
        const info = await dbg(page, () => {
          const d = window.__game.debug;
          for (let i = 0; i < 1200 && !d.trains().some((c) => c.state === 'down'); i++) d.step(1);
          const t0 = d.state().time;
          d.step(70, 1 / 60, { brake: true });
          return { t0, trains: d.trains(), plan: window.__game.street.plan.rails(0, -2000).map((r) => Math.round(r.z)).slice(0, 6) };
        });
        console.log(`[f1:train] L${level} ${JSON.stringify(info)}`);
        out.push(await ctx.snap(`L${level}-pass`));
      }
      return out;
    },
  },
  // Train lethality: ride onto the tracks right as the gates drop (before the
  // train reaches the road: survive), and while it is across (flattened).
  'f1:train-lethal': {
    async run(page) {
      const r = await dbg(page, () => {
        const g = window.__game;
        const d = g.debug;
        const res = {};
        for (const wait of [0, 1.2]) {
          d.start({ level: 4, seed: 1, hazards: false });
          for (let i = 0; i < 3000 && !d.trains().some((c) => c.state === 'down'); i++) d.step(1);
          const c = g.trains.crossings.find((x) => x.state === 'down');
          d.step(Math.round(wait * 60), 1 / 60, { brake: true });
          // put the rider on the tracks
          g.rider.object.position.z = c.railZ + 0.5;
          const before = d.state();
          d.step(3);
          const ev = d.events().filter((e) => /train|fatal|hazard/.test(e.type + (e.kind || '')));
          res[`t${wait}`] = { ended: d.state().ended, reason: d.state().reason, events: ev.slice(-3).map((e) => e.type + ':' + (e.kind ?? e.reason ?? '')), nose: +c.nose.toFixed(1), t: +c.t.toFixed(2), wasEnded: before.ended };
        }
        return res;
      });
      console.log(`[f1:train-lethal] ${JSON.stringify(r)}`);
      return [];
    },
  },
  'f1:boxes': {
    async run(page) {
      await startAndStep(page, { level: 1, seed: 1, hazards: false }, 1);
      const out = await dbg(page, () => {
        const r = {};
        for (const [n, m] of window.__game.street.scenery.models) {
          if (!/^(house_|apt_)/.test(n)) continue;
          const b = m.box;
          r[n] = { span: m.span, minX: +b.minX.toFixed(2), maxX: +b.maxX.toFixed(2), minZ: +b.minZ.toFixed(2), maxZ: +b.maxZ.toFixed(2), h: +b.h.toFixed(1) };
        }
        return r;
      });
      for (const [n, v] of Object.entries(out)) console.log(`[f1] ${n} ${JSON.stringify(v)}`);
      return [];
    },
  },
});
