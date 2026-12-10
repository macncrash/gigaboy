// S1a — the street plan: districts, colour, irregular lots, customers.
//
//   node scripts/shot.mjs s1a:table --no-build            # per-level table (first 600 m), JSON lines
//   node scripts/shot.mjs s1a:orders                      # autopilot, customersOnly: every order hit/missed
//   S1A_SEEDS=11,12 node scripts/shot.mjs s1a:seeds       # autopilot L3-6 on other *street* seeds
//   node scripts/shot.mjs s1a:survey --camera chase       # a high look down each level's street
//
// Env: S1A_LEVELS=3,4 (levels), S1A_SEED=n (street seed override for orders/table).
const dbg = (page, fn, ...args) => page.evaluate(fn, ...args);
const levelsOf = (def) => (process.env.S1A_LEVELS || def).split(',').map(Number);
const seedOverride = process.env.S1A_SEED ? +process.env.S1A_SEED : null;

// The per-level table: distinct models, longest same-model run, longest
// same-siding run (per side), orders and their mean gap, in the first 600 m.
async function table(page) {
  const out = await page.evaluate(
    ({ levels, seed }) => {
      const g = window.__game;
      const res = [];
      const prev = g.street._lots.seedOverride;
      for (const level of levels) {
        g.street._lots.seedOverride = seed;
        g.debug.start({ level, seed: level, hazards: false });
        const plan = g.street.plan;
        const D = 600;
        const last = plan.indexAt(-D - 40);
        plan.row(last + 4);
        const bySide = { '-1': [], 1: [] };
        const kinds = {};
        const districts = [];
        for (let i = 0; i <= last; i++) {
          const r = plan.row(i);
          if (districts[districts.length - 1] !== r.district) districts.push(r.district);
          for (const side of [-1, 1]) for (const p of r.parcels[side]) {
            if (p.z0 < -D) continue;
            bySide[side].push(p);
            kinds[p.kind] = (kinds[p.kind] || 0) + 1;
            if (p.flag) kinds.flag = (kinds.flag || 0) + 1;
            if (p.double) kinds.double = (kinds.double || 0) + 1;
            if (p.deep) kinds.landing = (kinds.landing || 0) + 1;
          }
        }
        const models = new Set();
        const sidings = {};
        let runModel = 0;
        let runModelName = '';
        let runSiding = 0;
        let runSidingName = '';
        let acrossSame = 0;
        const orders = [];
        const eligible = { '-1': 0, 1: 0 };
        for (const side of [-1, 1]) {
          const seq = bySide[side].sort((a, b) => b.z0 - a.z0);
          let m = 0;
          let s = 0;
          let pm = null;
          let ps = null;
          for (const p of seq) {
            if (p.kind !== 'building') {
              m = s = 0;
              pm = ps = null;
              continue;
            }
            models.add(p.model);
            sidings[p.scheme[0]] = (sidings[p.scheme[0]] || 0) + 1;
            m = p.model === pm ? m + 1 : 1;
            s = p.scheme[0] === ps ? s + 1 : 1;
            pm = p.model;
            ps = p.scheme[0];
            if (m > runModel) [runModel, runModelName] = [m, p.model];
            if (s > runSiding) [runSiding, runSidingName] = [s, p.scheme[0]];
            for (const q of bySide[-side]) if (q.kind === 'building' && q.z1 < p.z0 + 4 && q.z0 > p.z1 - 4 && (q.model === p.model || q.scheme[0] === p.scheme[0])) acrossSame++;
            for (const u of p.units) if (u.order && u.porchZ > -D) orders.push({ z: u.porchZ, side });
            for (const u of p.units) if (u.eligible && u.porchZ > -D) eligible[side]++;
          }
        }
        orders.sort((a, b) => b.z - a.z);
        const gaps = [];
        let same = Infinity;
        let cross = Infinity;
        for (let i = 1; i < orders.length; i++) {
          const d = orders[i - 1].z - orders[i].z;
          gaps.push(d);
          if (orders[i].side === orders[i - 1].side) same = Math.min(same, d);
          else cross = Math.min(cross, d);
        }
        // same-side minimum gap between any two orders (not only consecutive in street order)
        let sameAny = Infinity;
        for (const side of [-1, 1]) {
          const z = orders.filter((o) => o.side === side).map((o) => o.z);
          for (let i = 1; i < z.length; i++) sameAny = Math.min(sameAny, z[i - 1] - z[i]);
        }
        const mean = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
        const switches = orders.filter((o, i) => i && o.side !== orders[i - 1].side).length;
        res.push({
          level,
          districts: districts.join('>'),
          distinctModels: models.size,
          longestModelRun: `${runModel} (${runModelName})`,
          longestSidingRun: `${runSiding} (${runSidingName})`,
          acrossSame,
          orders: orders.length,
          meanGap: mean && +mean.toFixed(1),
          minSameSide: +sameAny.toFixed(1),
          minCross: Number.isFinite(cross) ? +cross.toFixed(1) : null,
          switches,
          eligible,
          firstOrder: orders.length ? +(-orders[0].z).toFixed(1) : null,
          kinds,
          sidings,
          models: [...models].sort().join(' '),
        });
      }
      g.street._lots.seedOverride = prev;
      return res;
    },
    { levels: levelsOf('1,2,3,4,5,6'), seed: seedOverride }
  );
  for (const r of out) console.log(`[s1a:table] ${JSON.stringify(r)}`);
  return [];
}

// Autopilot plays a level with customersOnly on; every order in street order
// with the gap before it, whether it switched sides, and what happened to it.
async function orders(page, levels, seed, verbose = true) {
  const out = [];
  for (const level of levels) {
    const r = await page.evaluate(
      ({ level, seed }) => {
        const g = window.__game;
        const prevCo = g.features.customersOnly;
        const prevSeed = g.street._lots.seedOverride;
        g.features.customersOnly = true;
        g.street._lots.seedOverride = seed;
        const d = g.debug;
        d.start({ level, seed: level });
        d.autopilot(true);
        const done = new Map();
        const key = (side, z) => `${side}:${z.toFixed(1)}`;
        const offs = [
          g.bus.on('delivery', (e) => {
            const l = g.street.lots.find((x) => x.id === e.lotId);
            if (l?.porch && (e.result === 'perfect' || e.result === 'bonus' || e.result === 'good' || e.result === 'mailbox' || !e.cost)) done.set(key(l.side, l.porch.z), e.result);
          }),
          g.bus.on('order:missed', (e) => {
            const l = g.street.lots.find((x) => x.id === e.lotId);
            if (l?.porch) done.set(key(l.side, l.porch.z), `MISS t=${g.session.s.time.toFixed(1)} rx=${g.rider.position.x.toFixed(1)} ammo=${g.session.s.ammo}`);
          }),
        ];
        let st;
        for (let f = 0; f < 60 * 120; f++) {
          st = d.step(1);
          if (st.ended) break;
        }
        for (const off of offs) off?.();
        d.autopilot(false);
        const plan = g.street.plan;
        const list = [];
        for (let i = 0; i <= plan.indexAt(-st.distance - 20); i++) {
          const r = plan.row(i);
          for (const side of [-1, 1]) for (const p of r.parcels[side]) for (const u of p.units ?? []) if (u.order && -u.porchZ < st.distance - 8) list.push({ side, z: u.porchZ, model: p.model, deep: p.deep });
        }
        list.sort((a, b) => b.z - a.z);
        const rows = list.map((o, i) => {
          // the lot's porch z differs from the plan's porchZ by the yaw only; match loosely
          let res = null;
          for (const [k, v] of done) {
            const [s, z] = k.split(':').map(Number);
            if (s === o.side && Math.abs(z - o.z) < 0.6) res = v;
          }
          return { z: +(-o.z).toFixed(1), side: o.side, gap: i ? +(list[i - 1].z - o.z).toFixed(1) : null, sw: i ? list[i - 1].side !== o.side : false, model: o.model, deep: o.deep, res };
        });
        g.features.customersOnly = prevCo;
        g.street._lots.seedOverride = prevSeed;
        return { level, success: st.success, reason: st.reason, delivered: st.delivered, target: st.target, t: +st.time.toFixed(1), missed: st.missed, dist: Math.round(st.distance), rows };
      },
      { level, seed }
    );
    out.push(r);
    const miss = r.rows.filter((x) => x.res?.startsWith?.('MISS'));
    const swMiss = miss.filter((x) => x.sw).length;
    console.log(`[s1a:orders] L${level} seed=${seed ?? 'level'} ${r.success ? 'PASS' : 'FAIL'} ${r.reason} ${r.delivered}/${r.target} t=${r.t} missed=${r.missed} dist=${r.dist} orders=${r.rows.length} missAfterSwitch=${swMiss}/${r.rows.filter((x) => x.sw).length}`);
    if (verbose) for (const x of r.rows) if (x.res?.startsWith?.('MISS') || process.env.S1A_ALL) console.log(`   ${JSON.stringify(x)}`);
  }
  return out;
}

// A high look down the street ahead of the rider, at a few distances.
const survey = (level) => ({
  async run(page, ctx) {
    const out = [];
    for (const dist of [70, 330]) {
      await dbg(page, (o) => window.__game.debug.start(o), { level, seed: level, hazards: false, camera: ctx.camera });
      await dbg(page, () => window.__game.debug.step(400, 1 / 60, { steer: 0 })); // the intro card goes
      await dbg(page, (d) => window.__game.debug.teleport(d), dist);
      await dbg(page, () => window.__game.debug.step(20, 1 / 60, { steer: 0 }));
      await dbg(page, () => {
        const g = window.__game;
        const z = g.rider.position.z;
        const cam = g.camera;
        cam.position.set(0, 19, z + 6);
        cam.lookAt(0, 2, z - 60);
        if (cam.far < 400) cam.far = 400;
        cam.updateProjectionMatrix();
        // the HUD and the intro card off: this is a look at the street
        for (const el of document.body.children) if (!el.querySelector?.('canvas') && el.tagName !== 'CANVAS') el.style.visibility = 'hidden';
      });
      out.push(await ctx.snap(`${dist}`));
    }
    return out;
  },
});

export default () => ({
  // lot.driveway and lot.parcel: every lot finds its plan unit; the driveway
  // matches the scenery's own driveway anchor.
  's1a:lots': {
    async run(page) {
      const r = await page.evaluate(() => {
        const g = window.__game;
        const res = [];
        for (const level of [1, 3, 5]) {
          g.debug.start({ level, seed: 1, hazards: false });
          g.street._lots.stream(0, 600);
          const sc = g.street.scenery;
          let n = 0;
          let withParcel = 0;
          let withDrive = 0;
          let worst = 0;
          let sample = null;
          for (const lot of g.street.lots) {
            n++;
            if (lot.parcel) withParcel++;
            if (!lot.driveway) continue;
            withDrive++;
            const p = lot.parcel;
            const L = sc.layout(p);
            // the scenery's driveway anchors for this parcel (either set)
            let best = Infinity;
            for (const k of ['driveway', 'driveway_2']) {
              const a = sc.anchorIn(L, k);
              if (!a) continue;
              const z = p.originZ + p.side * a.x;
              best = Math.min(best, Math.abs(z - lot.driveway.z));
            }
            worst = Math.max(worst, best);
            sample ??= { model: lot.model, side: lot.side, driveway: lot.driveway, setback: p.setback };
          }
          res.push({ level, lots: n, withParcel, withDrive, worstDz: +worst.toFixed(3), sample });
        }
        return res;
      });
      for (const x of r) console.log(`[s1a:lots] ${JSON.stringify(x)}`);
      return [];
    },
  },
  // S1A_TRACE=level:fromMetres:toMetres — the autopilot's ride through a stretch, every 6 frames.
  's1a:trace': {
    async run(page) {
      const [level, a, b] = (process.env.S1A_TRACE || '5:340:380').split(':').map(Number);
      const lines = await page.evaluate(({ level, a, b, seed }) => {
        const g = window.__game;
        const d = g.debug;
        g.street._lots.seedOverride = seed;
        d.start({ level, seed: level });
        g.street._lots.seedOverride = null;
        d.autopilot(true);
        const out = [];
        let thr = 0;
        const off = g.bus.on('throw', () => thr++);
        for (let f = 0; f < 60 * 110; f++) {
          const st = d.step(1);
          const v = d.view();
          const dist = -v.p.z;
          if (st.ended || dist > b) break;
          if (dist < a || f % 6) continue;
          const next = v.houses.filter((h) => h.deliverable && !h.used && h.porch.z < v.p.z + 5).sort((x, y) => y.porch.z - x.porch.z)[0];
          const crate = v.crates.filter((c) => c.z < v.p.z).sort((x, y) => y.z - x.z)[0];
          const hz = v.hazards.filter((h) => h.z < v.p.z + 5 && h.z > v.p.z - 30).map((h) => `${h.kind}@${h.x.toFixed(1)},${(-h.z).toFixed(0)}`).join(' ');
          out.push(`d=${dist.toFixed(1)} x=${v.p.x.toFixed(2)} spd=${v.speed.toFixed(1)} ammo=${v.ammo} thr=${thr} next=${next ? `${next.side}@${(-next.porch.z).toFixed(1)}` : '-'} crate=${crate ? `${crate.x.toFixed(1)}@${(-crate.z).toFixed(0)}` : '-'} hz=${hz} reach=${v.reach?.toFixed?.(2)} lead=${v.lead?.toFixed?.(2)}`);
        }
        off?.();
        d.autopilot(false);
        return out;
      }, { level, a, b, seed: seedOverride });
      for (const l of lines) console.log(`[s1a:trace] ${l}`);
      return [];
    },
  },
  // The parcels of one level (S1A_LEVELS, first), street order, both sides.
  's1a:dump': {
    async run(page) {
          const rows = await page.evaluate(({ level, seed, D }) => {
        const g = window.__game;
        g.street._lots.seedOverride = seed;
        g.debug.start({ level, seed: level, hazards: false });
        g.street._lots.seedOverride = null;
        const plan = g.street.plan;
        plan.row(plan.indexAt(-D - 60));
        const out = [];
        for (let i = 0; i <= plan.indexAt(-D); i++) {
          const r = plan.row(i);
          if (r.cross || r.rail) out.push({ z: -r.z, side: 0, txt: r.rail ? '==== RAIL' : `==== CROSS ${r.cross} -> ${r.district}` });
          for (const side of [-1, 1]) for (const p of r.parcels[side]) {
            const u = (p.units ?? []).map((u) => `${(-u.porchZ).toFixed(1)}${u.order ? '*' : u.eligible ? '' : 'x'}`).join(' ');
            out.push({ z: -p.z0, side, txt: `${p.kind === 'building' ? p.model : p.kind + (p.flag ? '(flag)' : '')} [${(-p.z0).toFixed(1)}..${(-p.z1).toFixed(1)}] ${p.district} sb=${(p.setback ?? 0).toFixed(1)}${p.deep ? ' deep' : ''}${p.far ? ' far' : ''}${p.double ? ' double' : ''}${p.terrace ? ' terr' : ''}${p.corner ? ' corner' : ''} ${p.scheme ? p.scheme[0].slice(7) : ''} ${u}` });
          }
        }
        out.sort((a, b) => a.z - b.z);
        return out.map((o) => `${o.side === 0 ? '' : o.side < 0 ? 'L ' : '                                        R '}${o.txt}`);
      }, { level: levelsOf('5')[0], seed: seedOverride, D: +(process.env.S1A_D || 400) });
      for (const r of rows) console.log(r);
      return [];
    },
  },
  // Every building the plan can use: footprint, entrances, driveways.
  's1a:info': {
    async run(page) {
      const rows = await page.evaluate(() => {
        const g = window.__game;
        g.debug.start({ level: 1, seed: 1, hazards: false });
        const sc = g.street.scenery;
        const f = (v) => (v ? `${v.x.toFixed(2)},${v.z.toFixed(2)}` : '-');
        return sc.buildings().map((n) => {
          const m = sc.models.get(n);
          const a = m.anchors;
          return `${n.padEnd(20)} span=${m.span} x=[${m.box.minX.toFixed(1)},${m.box.maxX.toFixed(1)}] z=[${m.box.minZ.toFixed(1)},${m.box.maxZ.toFixed(1)}] porch=${f(a.porch)} porch2=${f(a.porch_2)} drive=${f(a.driveway)} drive2=${f(a.driveway_2)} mb=${f(a.mailbox)} anchors=${Object.keys(a).join(',')}`;
        });
      });
      for (const r of rows) console.log(`[s1a:info] ${r}`);
      return [];
    },
  },
  's1a:table': { run: table },
  's1a:orders': { run: (page) => orders(page, levelsOf('3,4,5,6'), seedOverride).then(() => []) },
  's1a:seeds': {
    async run(page) {
      const seeds = (process.env.S1A_SEEDS || '101,202').split(',').map(Number);
      for (const s of seeds) await orders(page, levelsOf('3,4,5,6'), s, false);
      return [];
    },
  },
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((l) => [`s1a:survey${l}`, survey(l)])),
  's1a:survey': {
    async run(page, ctx) {
      const out = [];
      for (const l of levelsOf('1,2,3,4,5,6')) {
        const fr = await survey(l).run(page, { ...ctx, snap: (n) => ctx.snap(`L${l}-${n}`) });
        out.push(...fr);
      }
      return out;
    },
  },
});
