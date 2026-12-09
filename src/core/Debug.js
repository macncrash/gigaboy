// Harness/debug handle: window.__game + window.__game.debug.
// Installed only in dev or `vite build --mode harness` builds (see main.js);
// the production bundle never contains this module.
import * as THREE from 'three';
import { createAutopilot } from './Autopilot.js';

export const DEBUG_MARKER = '__GB_DEBUG_HARNESS__';

const SEGMENT = 10;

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
  const world = game.world;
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
  let lastHazard = null;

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

  // Capture gameplay events from World.update (pre-EventBus code).
  const origUpdate = world.update.bind(world);
  world.update = (dt, intents) => {
    const evs = origUpdate(dt, intents);
    for (const ev of evs) {
      pushEvent({ ...ev, at: undefined });
      if (ev.type === 'hazard') lastHazard = ev.kind;
    }
    return evs;
  };

  // Input override: while the harness drives, the game reads these intents.
  const input = game.input;
  const origSteer = input.steerAxis.bind(input);
  input.steerAxis = () => {
    if (!controlled && !auto?.realtime) return origSteer();
    let i = lastInput;
    if (auto?.realtime && !controlled) i = auto.decide(view(), 1 / 60);
    input.boost = !!i.boost;
    input.brake = !!i.brake;
    if (auto?.realtime && i.throw) queueMicrotask(() => game._throw(null));
    return i.steer || 0;
  };

  function tick(dt, doThrow) {
    // Run one frame of the game's own loop with a fixed dt and no rAF.
    const raf = window.requestAnimationFrame;
    const getDelta = game.clock.getDelta;
    window.requestAnimationFrame = () => 0;
    game.clock.getDelta = () => dt;
    game.paused = false;
    try {
      if (doThrow) game._throw(null);
      game._loop();
    } finally {
      game.paused = true;
      window.requestAnimationFrame = raf;
      game.clock.getDelta = getDelta;
    }
  }

  function view() {
    const w = world;
    const p = w.player.position;
    return {
      p: { x: p.x, y: p.y, z: p.z },
      speed: w.playerSpeed * w.slowFactor,
      ammo: game.session.ammo,
      stamina: game.session.stamina,
      knockedDown: game.knockdownTimer > 0,
      invert: w.invertSteer,
      deliverSide: w.deliverSide,
      reach: w.throwReach,
      lead: w.throwLead,
      catchRadius: w.catchRadius,
      laneHalf: 3.2,
      houses: w.houses.map((h) => ({
        ref: h,
        side: h.side,
        used: h.used,
        deliverable: h.deliverable,
        porch: h.porchLocal ? w.porchWorld(h) : { x: 0, z: 1e9 },
      })),
      landing(sign) {
        const land = w.predictedLanding(sign);
        const result = w._landingTarget(land);
        let ref = null;
        let bd = Infinity;
        for (const h of w.houses) {
          if (!h.deliverable || h.used) continue;
          const pp = w.porchWorld(h);
          const d = Math.hypot(pp.x - land.x, pp.z - land.z);
          if (d < bd) {
            bd = d;
            ref = h;
          }
        }
        return { result, ref, dist: ref ? bd : null };
      },
      hazards: w._hazardSpawner.items.map((h) => ({
        ref: h,
        kind: h.kind,
        x: h.mesh.position.x,
        y: h.mesh.position.y,
        z: h.mesh.position.z,
        radius: h.radius,
      })),
      crates: w._pickupSpawner.items.filter((c) => !c.dead).map((c) => c.mesh.position),
      trains: w.trains.map((c) => ({ railZ: c.railZ, state: c.state, t: c.t })),
    };
  }

  function checkNaN() {
    const p = world.player?.position;
    if (p && !(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) nan = true;
    if (!Number.isFinite(game.camera.position.x)) nan = true;
    for (const k of ['score', 'stars', 'stamina', 'ammo']) {
      if (game.session && !Number.isFinite(game.session[k])) nan = true;
    }
  }

  const debug = {
    marker: DEBUG_MARKER,
    ready: Promise.resolve(true),

    start({ level = 1, vehicle = 'ebike', camera, hazards, seed = 1 } = {}) {
      Math.random = mulberry32(seed);
      result = null;
      nan = false;
      events.length = 0;
      lastHazard = null;
      flow.startLevel(level - 1, vehicle);
      audio?.stopMusic(); // no timers (they would consume the seeded RNG)
      started = true;
      controlled = true;
      game.paused = true;
      const origComplete = game.cb.onComplete;
      game.cb.onComplete = (r) => {
        const s = r.success ? 'target' : r.stars <= 0 ? (lastHazard === 'cybertruck' || lastHazard === 'train' ? 'fatal' : 'stars') : 'time';
        result = { success: r.success, reason: s };
        pushEvent({ type: 'shift:end', ...result });
        origComplete?.(r);
      };
      if (hazards === false) world._hazardSpawner.nextZ = -1e9;
      else if (Array.isArray(hazards) && hazards.length) world.hazardKinds = hazards;
      if (camera) debug.setCamera(camera);
      return debug.state();
    },

    pause() {
      controlled = true;
      game.paused = true;
    },

    resume() {
      controlled = false;
      frames.length = 0;
      if (game.running) {
        game.paused = false;
        game.clock.getDelta();
      }
    },

    step(n = 1, dt = 1 / 60, inp = {}) {
      controlled = true;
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
      game.renderer.render(game.scene, game.camera);
      return debug.stats();
    },

    teleport(distance) {
      const w = world;
      const z = -distance;
      w.player.position.z = z;
      w.distance = distance;
      for (const h of w.houses) {
        w.root.remove(h.group);
        if (h.light) w.root.remove(h.light);
      }
      w.houses = [];
      w._nextHouseZ = -SEGMENT * Math.floor(distance / SEGMENT - 1);
      for (const d of w.deliveries) w.root.remove(d.mesh);
      w.deliveries = [];
      for (const c of w.trains) w.root.remove(c.group);
      w.trains = [];
      w._hazardSpawner.clear();
      w._pickupSpawner.clear();
      w._boostSpawner.clear();
      if (w._hazardSpawner.nextZ > -1e8) w._hazardSpawner.nextZ = z - SEGMENT * 0.8;
      w._pickupSpawner.nextZ = z - SEGMENT * 1.4;
      w._boostSpawner.nextZ = z - SEGMENT * 3.0;
      w._nextTrainZ = z - SEGMENT * 5.0;
      return debug.state();
    },

    spawn(kind, { dz = 12, x } = {}) {
      const w = world;
      const saved = w.hazardKinds;
      w.hazardKinds = [kind];
      const before = w._hazardSpawner.items.length;
      const item = w._spawnHazardItem();
      w.hazardKinds = saved;
      if (!item) return null;
      const targetZ = w.player.position.z - dz;
      const shiftZ = targetZ - item.mesh.position.z;
      const objs = [item.mesh, ...(item.extra || [])];
      for (const o of objs) o.position.z += shiftZ;
      if (x != null) {
        const sx = x - item.mesh.position.x;
        for (const o of objs) o.position.x += sx;
      }
      w._hazardSpawner.items.push(item);
      return { kind, count: before + 1 };
    },

    setCamera(mode) {
      if (mode && mode !== 'iso') console.warn(`[debug] camera '${mode}' not available`);
      return 'iso';
    },

    autopilot(on = true, { realtime = false } = {}) {
      if (!on) {
        auto = null;
        return false;
      }
      const decide = createAutopilot();
      auto = { decide, realtime };
      return true;
    },

    end(success = false, reason = 'time') {
      if (!game.running) return;
      if (reason === 'stars' || reason === 'fatal') game.session.stars = 0;
      game._end(success);
    },

    trains() {
      return world.trains.map((c) => ({ railZ: c.railZ, state: c.state, t: c.t }));
    },

    state() {
      const s = game.session || {};
      return {
        distance: world.distance ?? 0,
        delivered: s.delivered ?? 0,
        target: game.shift?.target ?? 0,
        stars: s.stars ?? 0,
        score: s.score ?? 0,
        ammo: s.ammo ?? 0,
        time: s.time ?? 0,
        riderState: game.knockdownTimer > 0 ? 'down' : 'riding',
        ended: started && !game.running,
        success: result ? result.success : null,
        reason: result ? result.reason : null,
        nan,
      };
    },

    stats() {
      const r = game.renderer;
      const gl = r.getContext();
      let gpu = null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      return {
        calls: r.info.render.calls,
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

    flow,
    view: () => view(),
    THREE,
  };

  game.debug = debug;
  window.__game = game;
  return debug;
}
