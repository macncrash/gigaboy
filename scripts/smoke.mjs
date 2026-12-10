// Autopilot smoke test against a file:// harness build.
//
//   node scripts/smoke.mjs [--levels 1-6] [--camera iso,chase] [--quick] [--perf]
//                          [--seed 1] [--warn-levels 5,6] [--scratch dir] [--no-build]
//                          [--features a,-b] [--human [--noise 1-5]] [--builtin]
//
// For each camera, one page plays the requested levels back to back with the
// harness pilot (scripts/harness/pilot.js: the test autopilot plus dog sense;
// --builtin uses Debug's own autopilot instead) at a fixed 1/60 step and asserts:
//   - zero page errors / console errors, no NaN in game state
//   - every network request is file:, data: or blob:
//   - each level ends with success (levels listed in --warn-levels only warn)
//   - leak gate: after the levels, three back-to-back level-1 shifts; renderer
//     .info.memory geometries/textures at the start of shift 3 must be within
//     ±8 of shift 1 (sampled after each shift's first rendered frame)
// --human plays as a human-ish player (hazards known 0.5 s after they show,
// throws ±0.1 s off, missed throws retried): once per --noise seed (default
// 1-5), success is reported as a pass rate and does not fail the run.
// --features a,-b turns flags on (a) or off (-b) for the run (game/features.js).
// --perf additionally plays level 1 on real rAF for 8 s and records frame-time
// p50/p95 + the GPU string (timing marked invalid under SwiftShader).
// Writes <scratch>/smoke.json.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { badRequests, build, launch, openGame, parseArgs, scratchDir, sleep } from './harness/lib.mjs';
import { injectPilot } from './harness/pilot.mjs';

const args = parseArgs();
const scratch = scratchDir(args);
const cameras = String(args.camera || 'chase').split(',');
const seed = +(args.seed || 1);
const featureFlags = String(args.features || '').split(',').filter(Boolean);
const human = !!args.human;
const builtin = !!args.builtin;
const warnLevels = new Set(String(args['warn-levels'] || '').split(',').filter(Boolean).map(Number));

function parseLevels(spec) {
  const out = [];
  for (const part of String(spec).split(',')) {
    const [a, b] = part.split('-').map(Number);
    for (let i = a; i <= (b || a); i++) out.push(i);
  }
  return out;
}
const levels = args.quick ? [1, 3] : parseLevels(args.levels || '1-6');
const noiseSeeds = human ? parseLevels(args.noise || '1-5') : [0];

const index = args['no-build'] ? path.join(scratch, 'harness', 'index.html') : build({ scratch });
const browser = await launch();
const gpu = browser.gbGpu;
console.log(`[smoke] gpu: ${gpu}`);

const report = { gpu, seed, levels, cameras, runs: [], failures: [], warnings: [] };
const fail = (m) => {
  report.failures.push(m);
  console.log(`  FAIL ${m}`);
};
const warn = (m) => {
  report.warnings.push(m);
  console.log(`  WARN ${m}`);
};

async function playLevel(page, level, camera, noise = 0) {
  const t0 = Date.now();
  const startStats = await page.evaluate(
    (o, pilot) => {
      const d = window.__game.debug;
      d.start(o);
      if (pilot.builtin) d.autopilot(true);
      else {
        window.__smokePilot?.dispose();
        window.__smokePilot = window.__pilot.create(window.__game, { human: pilot.human, seed: pilot.noise });
      }
      return d.stats();
    },
    { level, seed, camera },
    { builtin, human, noise }
  );
  let calls = 0;
  let totalCalls = 0;
  let tris = 0;
  let hits = 0;
  const hitKinds = {};
  let lastSeq = -1;
  let st;
  for (let chunk = 0; chunk < 40; chunk++) {
    const r = await page.evaluate((lastSeq) => {
      const d = window.__game.debug;
      const P = window.__smokePilot;
      let st;
      if (!P) st = d.step(600);
      else {
        for (let i = 0; i < 600 && window.__game.running; i++) st = d.step(1, 1 / 60, P(d.view(), 1 / 60));
        st = d.state();
      }
      const stats = d.render();
      const evs = d.events().filter((e) => e.seq > lastSeq);
      return { st, stats, evs };
    }, lastSeq);
    st = r.st;
    calls = Math.max(calls, r.stats.calls);
    totalCalls = Math.max(totalCalls, r.stats.totalCalls ?? r.stats.calls);
    tris = Math.max(tris, r.stats.triangles);
    for (const e of r.evs) {
      lastSeq = Math.max(lastSeq, e.seq);
      if (e.type === 'hazard' || e.type === 'hazard:hit') {
        hits++;
        hitKinds[e.kind] = (hitKinds[e.kind] || 0) + 1;
      }
    }
    if (st.ended) break;
  }
  const extra = await page.evaluate(() => {
    window.__game.debug.autopilot(false);
    const P = window.__smokePilot;
    window.__smokePilot = null;
    P?.dispose();
    return { pilot: P ? { ...P.stats } : null, outOfStock: window.__game.session.s?.outOfStock ?? 0 };
  });
  return {
    level,
    camera,
    noise,
    pilot: extra.pilot,
    outOfStock: extra.outOfStock,
    success: st.success,
    reason: st.reason,
    ended: st.ended,
    duration: +st.time.toFixed(2),
    delivered: st.delivered,
    target: st.target,
    hits,
    hitKinds,
    stars: st.stars,
    missed: st.missed,
    windows: st.windows,
    penalties: +(+st.penalties).toFixed(2),
    doubleCounted: st.doubleCounted,
    score: Math.round(st.score),
    maxDrawCalls: calls,
    maxTotalCalls: totalCalls, // main + shadow pass
    maxTriangles: tris,
    nan: st.nan,
    memAtStart: { geometries: startStats.geometries, textures: startStats.textures },
    wallMs: Date.now() - t0,
  };
}

try {
  for (const camera of cameras) {
    console.log(`[smoke] camera=${camera} levels=${levels.join(',')}`);
    const page = await openGame(browser, index, { width: 1280, height: 720 });
    if (featureFlags.length) {
      await page.evaluate((f) => f.forEach((k) => (window.__game.features[k.replace(/^-/, '')] = !k.startsWith('-'))), featureFlags);
    }
    if (!builtin) await injectPilot(page);
    const runs = [];
    for (const level of levels) {
      const rates = [];
      for (const noise of noiseSeeds) {
        const r = await playLevel(page, level, camera, noise);
        runs.push(r);
        report.runs.push(r);
        rates.push(r);
        console.log(
          `  L${level}${human ? ` h${noise}` : ''} ${r.success ? 'PASS' : 'FAIL'} reason=${r.reason} ${r.delivered}/${r.target} ` +
            `t=${r.duration}s hits=${r.hits}${JSON.stringify(r.hitKinds)} stars=${r.stars} missed=${r.missed} oos=${r.outOfStock} windows=${r.windows} penalties=${r.penalties} calls=${r.maxDrawCalls} total=${r.maxTotalCalls} tris=${r.maxTriangles}` +
            (human && r.pilot ? ` throws=${r.pilot.throws} retries=${r.pilot.retries}` : '')
        );
        if (r.nan) fail(`L${level}/${camera}: NaN in game state`);
        if (r.doubleCounted) fail(`L${level}/${camera}: ${r.doubleCounted} order(s) both charged as missed and paid as delivered`);
        if (!r.success && !human) {
          const m = `L${level}/${camera}: did not complete (reason=${r.reason}, ${r.delivered}/${r.target}, stars=${r.stars})`;
          if (warnLevels.has(level)) warn(m);
          else fail(m);
        }
      }
      if (human) {
        const pass = rates.filter((r) => r.success);
        const times = pass.map((r) => r.duration).sort((a, b) => a - b);
        const line = `L${level}/${camera} human-ish: ${pass.length}/${rates.length} pass, finish ${times.length ? `${times[0]}–${times.at(-1)} s` : '—'}, delivered ${rates.map((r) => r.delivered).join('/')} of ${rates[0].target}`;
        (report.human ||= []).push({ level, camera, pass: pass.length, of: rates.length, times, delivered: rates.map((r) => r.delivered) });
        console.log(`  ${line}`);
      }
    }
    // Leak gate: three back-to-back level-1 shifts with the same seed. Each
    // sample is taken after the shift's first rendered frame, so shift 3 vs
    // shift 1 differ only by what earlier shifts failed to free.
    const mem = [];
    for (let i = 0; i < 3; i++) {
      mem.push(
        await page.evaluate((o) => {
          const d = window.__game.debug;
          d.start(o);
          d.step(1);
          const s = d.render();
          d.step(600, 1 / 60, { steer: 0.3 });
          d.render();
          return { geometries: s.geometries, textures: s.textures };
        }, { level: 1, seed, camera, hazards: ['roomba', 'pothole', 'bump', 'amazon'] })
      );
    }
    const leak = {
      shift1: mem[0],
      shift3: mem[2],
      dGeometries: mem[2].geometries - mem[0].geometries,
      dTextures: mem[2].textures - mem[0].textures,
    };
    report[`leak_${camera}`] = leak;
    console.log(`  leak gate: geometries ${mem[0].geometries}->${mem[2].geometries}, textures ${mem[0].textures}->${mem[2].textures}`);
    if (Math.abs(leak.dGeometries) > 8 || Math.abs(leak.dTextures) > 8) {
      fail(`${camera}: leak gate (Δgeometries=${leak.dGeometries}, Δtextures=${leak.dTextures})`);
    }

    const log = page.gbLog;
    for (const e of log.errors) fail(`${camera}: page error: ${e}`);
    for (const e of log.consoleErrors) fail(`${camera}: console error: ${e}`);
    for (const u of badRequests(log)) fail(`${camera}: non-local request: ${u}`);
    await page.close();
  }

  if (args.perf) {
    const page = await openGame(browser, index, { width: 1280, height: 720 });
    await page.evaluate(() => {
      const d = window.__game.debug;
      d.start({ level: 1, seed: 1 });
      d.autopilot(true, { realtime: true });
      d.resume();
    });
    await sleep(8000);
    const stats = await page.evaluate(() => window.__game.debug.stats());
    const invalid = /swiftshader/i.test(stats.gpu || '');
    report.perf = { ...stats, timing: invalid ? 'invalid' : 'valid' };
    console.log(`[perf] p50=${stats.frameMs.p50}ms p95=${stats.frameMs.p95}ms calls=${stats.calls} tris=${stats.triangles} gpu=${stats.gpu}${invalid ? ' (timing INVALID: SwiftShader)' : ''}`);
    for (const e of [...page.gbLog.errors, ...page.gbLog.consoleErrors]) fail(`perf: page error: ${e}`);
    await page.close();
  }
} finally {
  await browser.close();
}

const out = path.join(scratch, 'smoke.json');
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(`[smoke] wrote ${out}`);
console.log(`[smoke] ${report.failures.length ? 'FAILED' : 'OK'} (${report.failures.length} failure(s), ${report.warnings.length} warning(s))`);
process.exit(report.failures.length ? 1 : 0);
