// Harness/debug handle: window.__game + window.__game.debug.
// Installed only in dev or `vite build --mode harness` builds (see main.js);
// the production bundle never contains this module.
import * as THREE from 'three';
import { createAutopilot } from './Autopilot.js';
import { EV } from './events.js';
import { rng } from './Rng.js';
import { LANE_HALF, Z_SCALE } from '../world/layout.js';
import { features } from '../game/features.js';

export const DEBUG_MARKER = '__GB_DEBUG_HARNESS__';


function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pct = (arr, q) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(2);
};

export function installDebug({ game, audio, flow }) {
  const events = [];
  let seq = 0;
  const pushEvent = (ev) => {
    events.push({ seq: seq++, t: +performance.now().toFixed(1), ...ev });
    if (events.length > 200) events.shift();
  };
  let result = null;
  let started = false;
  let controlled = false;
  let auto = null;
  let lastInput = { steer: 0, boost: false, brake: false, throw: false };
  let nan = false;

  // Real frame times (rAF), for stats().frameMs.
  const frames = [];
  let lastFrame = performance.now();
  const onFrame = (now) => {
    frames.push(now - lastFrame);
    if (frames.length > 600) frames.shift();
    lastFrame = now;
    requestAnimationFrame(onFrame);
  };
  requestAnimationFrame(onFrame);

  // Ring buffer of every bus event (objects flattened to plain data).
  game.bus.onAny((type, p) => {
    const ev = { type };
    for (const [k, v] of Object.entries(p || {})) {
      if (v?.isVector3) ev[k] = [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
      else if (k === 'def') ev.def = v?.id;
      else if (k === 'result' && typeof v === 'object') ev.result = { success: v.success, score: v.score };
      else if (typeof v !== 'object' || v === null) ev[k] = v;
    }
    pushEvent(ev);
  });
  game.bus.on(EV.SHIFT_END, (e) => (result = { success: e.success, reason: e.reason }));

  // Order bookkeeping the smoke test asserts on: one lot must never be both
  // charged as a missed order and paid as a delivery.
  const ledger = { delivered: new Set(), missed: new Set(), both: 0, windows: 0 };
  game.bus.on(EV.DELIVERY, (e) => {
    if (e.result === 'window') return void ledger.windows++;
    if (e.lotId == null) return;
    if (ledger.missed.has(e.lotId)) ledger.both++;
    ledger.delivered.add(e.lotId);
  });
  game.bus.on(EV.ORDER_MISSED, (e) => {
    if (e.lotId == null) return;
    if (ledger.delivered.has(e.lotId)) ledger.both++;
    ledger.missed.add(e.lotId);
  });

  // Input override: while the harness drives, the game reads these intents.
  const input = game.input;
  const origSteer = input.steerAxis.bind(input);
  input.steerAxis = () => {
    if (!controlled && !auto?.realtime) return origSteer();
    let i = lastInput;
    if (auto?.realtime && !controlled) {
      i = auto.decide(view(), 1 / 60);
      if (i.throw) queueMicrotask(() => game._throw());
    }
    input.boost = !!i.boost;
    input.brake = !!i.brake;
    return i.steer || 0;
  };

  // One fixed-dt frame of the game's own loop, without rAF or rendering.
  function tick(dt, doThrow) {
    game.paused = false;
    if (doThrow) game._throw();
    game.frame(dt, { render: false });
  }

  function view() {
    const { rider, throws, hazards, pickups, trains, session, street } = game;
    const p = rider.position;
    return {
      p: { x: p.x, y: p.y, z: p.z },
      speed: rider.baseSpeed * hazards.slowFactor(p),
      ammo: session.s.ammo,
      stamina: session.s.stamina,
      knockedDown: rider.down,
      invert: !!game.level.invertSteer,
      deliverSide: throws.deliverSide,
      reach: throws.reach,
      lead: throws.lead,
      catchRadius: throws.catchRadius,
      laneHalf: LANE_HALF,
      houses: street.lots.map((l) => ({
        ref: l,
        side: l.side,
        used: l.used,
        deliverable: l.deliverable,
        porch: l.porch || { x: 0, z: 1e9 },
      })),
      landing(sign) {
        const land = throws.predictedLanding(sign);
        const { result } = throws.landingTarget(land);
        let ref = null;
        let bd = Infinity;
        for (const l of street.lots) {
          if (!l.deliverable || l.used) continue;
          // Same Z-stretched distance as the game's landing test (Throws).
          const d = Math.hypot(l.porch.x - land.x, (l.porch.z - land.z) / Z_SCALE);
          if (d < bd) {
            bd = d;
            ref = l;
          }
        }
        return { result, ref, dist: ref ? bd : null };
      },
      hazards: hazards.items.map((h) => ({
        ref: h,
        kind: h.kind,
        x: h.mesh.position.x,
        y: h.mesh.position.y,
        z: h.mesh.position.z,
        radius: h.radius,
      })),
      crates: pickups.crates.items.filter((c) => !c.dead).map((c) => c.mesh.position),
      trains: trains.crossings.map((c) => ({ railZ: c.railZ, state: c.state, t: c.t })),
    };
  }

  function checkNaN() {
    const p = game.rider.object?.position;
    if (p && !(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) nan = true;
    const c = game.camera.position;
    if (!(Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.z))) nan = true;
    const s = game.session.s;
    for (const k of ['score', 'stars', 'stamina', 'ammo']) if (s && !Number.isFinite(s[k])) nan = true;
  }

  const debug = {
    marker: DEBUG_MARKER,
    ready: Promise.resolve(true),

    start({ level = 1, vehicle = 'ebike', camera, hazards, seed = 1 } = {}) {
      Math.random = mulberry32(seed);
      rng.seed(seed);
      result = null;
      nan = false;
      events.length = 0;
      ledger.delivered.clear();
      ledger.missed.clear();
      ledger.both = 0;
      ledger.windows = 0;
      flow.startLevel(level - 1, vehicle);
      audio?.stopMusic(); // no background timers during harness runs
      started = true;
      controlled = true;
      game.hold = true;
      if (hazards === false) game.hazards.enabled = false;
      else if (Array.isArray(hazards) && hazards.length) game.hazards.kinds = hazards;
      if (camera) debug.setCamera(camera);
      return debug.state();
    },

    pause() {
      controlled = true;
      game.hold = true;
    },

    resume() {
      controlled = false;
      frames.length = 0;
      game.hold = false;
      game.clock.getDelta();
    },

    step(n = 1, dt = 1 / 60, inp = {}) {
      controlled = true;
      game.hold = true;
      for (let i = 0; i < n && game.running; i++) {
        let it = { steer: 0, boost: false, brake: false, throw: false, ...inp };
        if (auto) it = auto.decide(view(), dt);
        lastInput = it;
        tick(dt, it.throw);
        checkNaN();
      }
      return debug.state();
    },

    render() {
      game.render();
      return debug.stats();
    },

    teleport(distance) {
      const z = -distance;
      game.rider.teleport(distance);
      game.street.teleport(distance);
      game.throws.clearProjectiles();
      game.trains.teleport(z);
      game.hazards.teleport(z);
      game.pickups.teleport(z);
      game.cameras.reset(game.rider);
      return debug.state();
    },

    spawn(kind, { dz = 12 * Z_SCALE, x } = {}) {
      const item = game.hazards.spawn(kind);
      const shiftZ = game.rider.position.z - dz - item.mesh.position.z;
      const objs = [item.mesh, ...(item.extra || [])];
      for (const o of objs) o.position.z += shiftZ;
      if (x != null) {
        const sx = x - item.mesh.position.x;
        for (const o of objs) o.position.x += sx;
      }
      return { kind, count: game.hazards.items.length };
    },

    setCamera(mode) {
      return game.cameras.set(mode);
    },

    autopilot(on = true, { realtime = false } = {}) {
      auto = on ? { decide: createAutopilot(), realtime } : null;
      return !!auto;
    },

    end(success = false, reason = 'time') {
      if (!game.running) return;
      if (reason === 'stars' || reason === 'fatal') game.session.s.stars = 0;
      game.session.end(success, reason, reason === 'fatal' ? 'TOTALED BY CYBERTRUCK' : null);
    },

    trains() {
      return game.trains.crossings.map((c) => ({ railZ: c.railZ, state: c.state, t: c.t }));
    },

    state() {
      const s = game.session.s || {};
      return {
        distance: game.rider.distance ?? 0,
        delivered: s.delivered ?? 0,
        target: game.session.target ?? 0,
        stars: s.stars ?? 0,
        score: s.score ?? 0,
        ammo: s.ammo ?? 0,
        time: s.time ?? 0,
        missed: s.missed ?? 0,
        penalties: s.penalties ?? 0,
        windows: ledger.windows,
        doubleCounted: ledger.both,
        riderState: game.rider.down ? 'down' : 'riding',
        camera: game.cameras.mode,
        ended: started && !game.running,
        success: result ? result.success : null,
        reason: result ? result.reason : null,
        nan,
      };
    },

    stats() {
      const r = game.renderer.three;
      const gl = r.getContext();
      let gpu = null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      const shadowCalls = r.shadowMap.enabled ? r.shadowMap.gbCalls ?? 0 : 0;
      return {
        calls: r.info.render.calls, // main pass only (three resets info after the shadow pass)
        shadowCalls,
        totalCalls: r.info.render.calls + shadowCalls,
        triangles: r.info.render.triangles,
        geometries: r.info.memory.geometries,
        textures: r.info.memory.textures,
        programs: r.info.programs?.length ?? 0,
        frameMs: { p50: pct(frames, 0.5), p95: pct(frames, 0.95) },
        gpu,
      };
    },

    events() {
      return events.slice();
    },

    assets() {
      return game.assets.names().map((name) => ({ name, source: game.assets.has(name) ? 'glb' : 'placeholder' }));
    },

    flow,
    view: () => view(),
    THREE,
  };

  game.debug = debug;
  game.features = features;
  window.__game = game;
  return debug;
}
