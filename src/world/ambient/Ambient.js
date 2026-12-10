// Ambient: the living neighbourhood. Residents and passers-by on the
// sidewalks, kids in the yards, a dog running its fence, neighbours chatting,
// someone watering the verge, people on a park bench, customers at their
// doors reacting to their orders, birds that scatter, sprinklers. Presentation
// only: nothing here is a collider, nothing stands in the carriageway or in a
// fair throw's way (Sidewalk.js), and gameplay randomness is untouched
// (everything is keyed on the level seed through its own Rng).
//
// Cost: people are pooled one-draw-call bodies (Body.js) capped by quality
// tier (10 / 6 / 3) and by the frame's draw calls (never pushes the frame
// past CALL_LIMIT), frozen beyond FREEZE_AT, gone beyond SHOW_AHEAD. Birds,
// water and contact shadows are one instanced draw each.
//
//   const ambient = new Ambient(game)   // listens to shift:start itself
//   ambient.update(dt)                  // once a frame (Game._present)
//   ambient.reset() / dispose()
import * as THREE from 'three';
import { EV } from '../../core/events.js';
import { features } from '../../game/features.js';
import { HAZARDS } from '../../gameplay/hazards/index.js';
import { disposeObject3D } from '../../engine/dispose.js';
import { KERB_H, LOT_LINE, SEGMENT, SIDEWALK_X, STRIP_X } from '../layout.js';
import { Follower, Kid, Sitter, Stander, Walker, Waterer, YardDog, groundSpeed } from './actors.js';
import { Birds } from './Birds.js';
import { bodies } from './Body.js';
import { Customers } from './Customers.js';
import { ADULTS, DOG_COATS, lookFor, rngFor } from './looks.js';
import { Shadows } from './Shadows.js';
import { Sidewalk } from './Sidewalk.js';
import { Spray } from './Spray.js';
import { yardAt } from './spots.js';

const CAP = { high: 10, medium: 6, low: 3 }; // skinned people at once
const CUSTOMERS = { high: 4, medium: 3, low: 2 };
const CALL_LIMIT = 177; // keep the whole frame under the 180-call budget
const SHOW_AHEAD = 95; // m: bodies only this close ahead (fog does the rest)
const SHOW_BEHIND = 22; // m behind (the iso view sees a little behind the rider)
const FREEZE_AT = 45; // m: animation frozen beyond this
const PLAN_AHEAD = 120;
const DROP_BEHIND = 30;
const CELL = SEGMENT; // planning cell (15 m)

// People out, per mood (per 15 m of one side), and what they are doing.
const MOODS = {
  golden_morning: { d: 0.95, kinds: { walk: 3, stand: 1.5, chat: 1, jog: 1.6, dogwalk: 1.4, water: 1, kids: 1.2, yarddog: 1, birds: 1.6, sprinkler: 0.8, bench: 0.8 } },
  noon: { d: 1.25, kinds: { walk: 5, stand: 2, chat: 1.6, jog: 0.8, dogwalk: 1, water: 0.4, kids: 0.8, yarddog: 0.6, birds: 1.2, sprinkler: 0.9, bench: 1.4 } },
  sunset: { d: 0.95, kinds: { walk: 3.5, stand: 1.5, chat: 1.4, jog: 1, dogwalk: 1.4, water: 0.8, kids: 1, yarddog: 1, birds: 1.2, sprinkler: 0.5, bench: 1 } },
  overcast_rain: { d: 0.12, kinds: { dash: 3, jog: 0.5 } },
  night: { d: 0.28, kinds: { walk: 2, stand: 1.2, dogwalk: 1 } },
  bizarro_dusk: { d: 0.8, kinds: { walk: 3, stand: 2, chat: 1, jog: 1, dogwalk: 1, kids: 0.8, yarddog: 1, birds: 1, sprinkler: 0.6, bench: 0.6 } },
};
const DISTRICT = { urban: 1.5, victorian: 1.05, bungalow: 1, postwar: 0.8, garden: 1, eclectic: 1 };
const EVT = {
  bark: EV.AMBIENT_BARK,
  sprinkler: EV.AMBIENT_SPRINKLER,
  kids: EV.AMBIENT_KIDS,
  chatter: EV.AMBIENT_CHATTER,
  birds: EV.AMBIENT_BIRDS,
  door: EV.AMBIENT_DOOR,
  customer: EV.AMBIENT_CUSTOMER,
};

const yawTo = (dx, dz) => Math.atan2(dx, dz);
const _v = new THREE.Vector3();

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function weighted(r, table) {
  let sum = 0;
  for (const k in table) sum += table[k];
  let x = r.random() * sum;
  for (const k in table) if ((x -= table[k]) < 0) return k;
  return null;
}

export class Ambient {
  constructor(game) {
    this.game = game;
    this.bus = game.bus;
    this.assets = game.assets;
    this.street = game.street;
    this.group = new THREE.Group();
    this.group.name = 'b2_ambient';
    this.shadows = new Shadows();
    this.spray = new Spray();
    this.birds = new Birds(this.assets);
    this.group.add(this.shadows.mesh, this.spray.mesh);
    this.birds.attach(this.group);
    this.sidewalk = new Sidewalk(game.street);
    this.pool = bodies; // debug / harness handle
    this.customers = new Customers(this);
    this.actors = [];
    this.props = []; // { obj, z, kind, node?, nozzle? }
    this.cells = new Set();
    this.active = false;
    this.frame = 0;
    this.riderZ = 0;
    this.seed = 1;
    this.budget = CAP.high;
    this.stats = { people: 0, actors: 0, customers: 0, birds: 0, hazardBodies: 0 };
    const bus = game.bus;
    bus.on(EV.SHIFT_START, (e) => this.begin(e?.level ?? game.level));
    bus.on(EV.DELIVERY, (e) => this.active && this.customers.onDelivery(e));
    bus.on(EV.MISS, (e) => this.active && this.customers.onMiss(e));
    bus.on(EV.ORDER_MISSED, (e) => this.active && this.customers.onMissed(e));
    bus.on(EV.ORDER_OUT_OF_STOCK, (e) => this.active && this.customers.onMissed(e)); // still no order for them
  }

  // ------------------------------------------------------------- lifecycle

  begin(level = {}) {
    this.reset();
    this.level = level;
    if (features.neighbourhoodHazards) this._roster(level);
    if (!features.neighbourhood) return;
    this.active = true;
    this.mood = MOODS[level.preset] ?? MOODS.golden_morning;
    this.seed = (this.street?.plan?.seed ?? hashStr(`${level.name}|${level.preset}`)) ^ 0x5bd1e995;
    this.game.root.add(this.group);
    this.update(0);
  }

  // The chasing dog and the kid's ball join the levels whose mood suits them
  // (their definitions carry `moods`), unless the roster already lists them.
  _roster(level) {
    const hz = this.game.hazards;
    if (!hz?.kinds || !Array.isArray(level?.hazards)) return;
    let kinds = hz.kinds;
    for (const def of Object.values(HAZARDS)) {
      if (!def.moods?.includes?.(level.preset) || kinds.includes(def.id)) continue;
      kinds = [...kinds, def.id];
    }
    if (kinds !== hz.kinds) hz.kinds = kinds;
  }

  reset() {
    for (const a of this.actors) this.release(a);
    this.actors.length = 0;
    this.customers.reset();
    for (const p of this.props) this._dropProp(p);
    this.props.length = 0;
    this.cells.clear();
    this.birds.clear();
    this.group.removeFromParent();
    this.active = false;
  }

  dispose() {
    this.reset();
  }

  // ----------------------------------------------------------------- frame

  update(dt) {
    bodies.sweep(); // bodies of hazards that were culled go back to the pool
    if (!this.active) return;
    const rider = this.game.rider;
    if (!rider?.position) return;
    this.frame++;
    this.riderZ = rider.position.z;
    this.sidewalk.touch(this.frame);
    this._plan();
    // Simulate everyone (with or without a body).
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i];
      a.update(dt, this);
      if (!a.alive || a.z > this.riderZ + DROP_BEHIND || a.z < this.riderZ - PLAN_AHEAD - 30) {
        this.release(a);
        this.actors.splice(i, 1);
      }
    }
    const tier = this.game.quality?.tier ?? 'high';
    this.spray.begin(dt);
    this.customers.update(dt, this, CUSTOMERS[tier] ?? 3);
    this._assign(tier);
    this._props(dt);
    this.birds.update(dt, this);
    this._animate(dt);
    this.spray.end();
  }

  // Plan the cells coming into range (once each, deterministic per cell).
  _plan() {
    const k0 = Math.max(0, Math.floor(-(this.riderZ + DROP_BEHIND) / CELL));
    const k1 = Math.floor(-(this.riderZ - PLAN_AHEAD) / CELL);
    for (let k = k0; k <= k1; k++) {
      if (this.cells.has(k)) continue;
      this.cells.add(k);
      // the first cells are behind the start line's intro card: start a little way in
      if (k < 1) continue;
      for (const side of [-1, 1]) this._planCell(k, side);
    }
    if (this.cells.size > 64) for (const k of this.cells) if (k < k0 - 2) this.cells.delete(k);
  }

  _district(z) {
    try {
      const plan = this.street?.plan;
      return plan?.row?.(plan.indexAt(z))?.district ?? null;
    } catch {
      return null;
    }
  }

  _planCell(k, side) {
    const r = rngFor(this.seed, k * 2 + (side > 0 ? 1 : 0));
    const zc = -(k + 0.5) * CELL;
    const d = this.mood.d * (DISTRICT[this._district(zc)] ?? 1);
    const n = Math.floor(d + r.random());
    for (let i = 0; i < n; i++) {
      const kind = weighted(r, this.mood.kinds);
      const z0 = zc + (r.random() - 0.5) * (CELL - 2);
      // slide onto the nearest stretch clear of every fair throw
      const z = this.sidewalk.nearest(side, z0, this.riderZ, kind === 'chat' ? 3.2 : 2, 7);
      if (z != null) this._spawn(kind, side, z, r);
    }
  }

  // A front yard / open lawn at z on `side`: { x0, x1 } (|x| range) or null.
  _yard(side, z) {
    return yardAt(this.street, side, z);
  }

  _spawn(kind, side, z, r) {
    const rz = this.riderZ;
    const sw = this.sidewalk;
    const make = (model) => ({ model, look: lookFor(model, r), side, rng: r });
    switch (kind) {
      case 'walk':
      case 'dash':
      case 'jog':
      case 'dogwalk': {
        const span = sw.span(side, z, rz);
        if (!span || span[1] - span[0] < (kind === 'jog' ? 12 : 3.5)) return;
        const model = kind === 'jog' ? 'char_jogger' : ADULTS[r.int(ADULTS.length)];
        const o = make(model);
        if (kind === 'dash') o.look.pace = 1.35 + r.random() * 0.2; // hurrying through the rain
        const w = new Walker({ ...o, kind, x: side * SIDEWALK_X, z, dir: r.random() < 0.5 ? -1 : 1, gait: kind === 'jog' ? 'jog' : 'walk', lane: (r.random() - 0.5) * 0.15 });
        this.actors.push(w);
        if (kind === 'dogwalk') {
          const dog = new Follower({ model: 'char_dog', look: { paint: { A: DOG_COATS[r.int(DOG_COATS.length)] }, scale: 0.8 + r.random() * 0.35, width: 1 }, side, x: w.x, z: w.z, prio: 0.9 });
          w.follower = dog;
          this.actors.push(dog);
        }
        return;
      }
      case 'stand':
      case 'chat': {
        if (!sw.free(side, z, rz, 1)) return;
        const x = side * (SIDEWALK_X + (r.random() - 0.3) * 0.5);
        const a = new Stander({ ...make(ADULTS[r.int(ADULTS.length)]), kind, x, z, yaw: yawTo(-side, r.random() - 0.5) });
        this.actors.push(a);
        if (kind === 'chat' && sw.free(side, z + 1.2, rz, 0.5)) {
          const b = new Stander({ ...make(ADULTS[r.int(ADULTS.length)]), kind: 'chat_b', x: x + side * 0.15, z: z + 1.15, idle: 'idle', waver: false });
          a.partner = b;
          b.partner = a;
          this.actors.push(b);
        }
        return;
      }
      case 'water': {
        if (!sw.free(side, z, rz, 2)) return;
        this.actors.push(new Waterer({ ...make(ADULTS[r.int(ADULTS.length)]), x: side * (SIDEWALK_X + 0.25), z, yaw: yawTo(-side, 0.35 * (r.random() < 0.5 ? 1 : -1)) }));
        return;
      }
      case 'kids': {
        const y = this._yard(side, z);
        if (!y || y.x1 - y.x0 < 1.6 || !sw.free(side, z, rz, 2.5)) return;
        const cx = side * (y.x0 + y.x1) / 2;
        const rx = Math.min(1.2, (y.x1 - y.x0) / 2 - 0.3);
        this.actors.push(new Kid({ ...make('char_kid_a'), x: cx, z, runner: true, rx, rz: 2 }));
        if (r.random() < 0.7) this.actors.push(new Kid({ ...make('char_kid_a'), x: cx + side * 0.2, z: z + 2.6 * (r.random() < 0.5 ? 1 : -1), runner: false }));
        return;
      }
      case 'yarddog': {
        const y = this._yard(side, z);
        if (!y || y.open) return;
        const span = sw.span(side, z, rz, 9);
        if (!span || span[1] - span[0] < 5) return;
        const x = side * Math.min(y.x1, LOT_LINE + 0.9);
        const look = { paint: { A: DOG_COATS[r.int(DOG_COATS.length)] }, scale: 0.85 + r.random() * 0.3, width: 1 };
        this.actors.push(new YardDog({ model: 'char_dog', look, side, x, z, lo: span[0] + 1, hi: span[1] - 1, rng: r, yaw: yawTo(-side, 0) }));
        return;
      }
      case 'birds': {
        const onLawn = this._yard(side, z);
        if (!sw.free(side, z, rz, 1.5)) return;
        const x = onLawn ? side * (onLawn.x0 + 0.6) : side * (r.random() < 0.5 ? SIDEWALK_X : STRIP_X);
        this.birds.add(x, z, 3 + r.int(5), r, KERB_H, side);
        return;
      }
      case 'sprinkler': {
        const y = this._yard(side, z);
        if (!y || !sw.free(side, z, rz, 2.5) || !this.assets.has?.('prop_sprinkler')) return;
        const x = side * Math.min(y.x1, y.x0 + 1.2);
        this.props.push({ kind: 'sprinkler', x, z, side, obj: null, rng: r, said: false });
        return;
      }
      case 'bench': {
        const y = this._yard(side, z);
        if (!y?.open || !this.assets.has?.('prop_bench') || !sw.free(side, z, rz, 2.5)) return;
        const prop = { kind: 'bench', x: side * (LOT_LINE + 0.7), z, side, obj: null, yaw: yawTo(-side, 0), said: false };
        this.props.push(prop);
        const n = 1 + (r.random() < 0.55 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const along = n === 2 ? (i ? 0.45 : -0.45) : (r.random() - 0.5) * 0.6;
          const s = new Sitter({ ...make(ADULTS[r.int(ADULTS.length)]), x: prop.x, z: z + along, along, yaw: prop.yaw });
          s.bench = prop;
          this.actors.push(s);
        }
        return;
      }
      default:
    }
  }

  // Hand the most important / nearest actors a body, up to the budget.
  _assign(tier) {
    const cap = CAP[tier] ?? CAP.high;
    // Draw-call governor: what the rest of the frame drew last time, plus ours.
    const info = this.game.renderer?.three?.info?.render;
    if (info && Number.isFinite(info.calls) && info.calls > 0) {
      const ours = this._drawn ?? 0;
      const rest = info.calls - ours;
      this.budget = Math.max(0, Math.min(cap, CALL_LIMIT - rest - this._fixedCalls()));
    } else this.budget = cap;
    const rz = this.riderZ;
    const cand = this._cand || (this._cand = []);
    cand.length = 0;
    const consider = (a) => {
      const dz = a.z - rz;
      if (dz > SHOW_BEHIND || dz < -SHOW_AHEAD) {
        a._score = -Infinity;
        return;
      }
      a._score = a.prio * 100 - (dz < 0 ? -dz : dz * 3);
      cand.push(a);
    };
    for (const c of this.customers.list) consider(c);
    for (const a of this.actors) consider(a);
    cand.sort((a, b) => b._score - a._score);
    let n = 0;
    const keep = this._keep || (this._keep = new Set());
    keep.clear();
    for (const a of cand) {
      if (n >= this.budget && a.prio < 10) break; // customers always get one
      keep.add(a);
      n++;
    }
    for (const a of this.customers.list) if (a.body && !keep.has(a)) this.release(a);
    for (const a of this.actors) if (a.body && !keep.has(a)) this.release(a);
    for (const a of keep) {
      if (a.body) continue;
      const b = bodies.get(this.assets, a.model);
      if (!b) continue;
      this.group.add(b.obj);
      a.attach(b);
    }
  }

  // Instanced draws that are always there when anything is out.
  _fixedCalls() {
    return 2 + (this.birds.n > 0 ? 3 : 0) + (this.spray.mesh.count > 0 ? 1 : 0);
  }

  release(a) {
    const b = a.detach?.();
    if (b) bodies.put(b);
  }

  _animate(dt) {
    const rz = this.riderZ;
    this.shadows.begin();
    let people = 0;
    let hz = 0;
    for (const b of bodies.live) {
      if (!b.obj.parent) continue;
      b.obj.getWorldPosition(_v);
      const d = Math.abs(_v.z - rz);
      if (!b.selfTick) {
        b.frozen = d > FREEZE_AT;
        b.tick(dt);
        people++;
      } else hz++;
      if (d < 70 && b.obj.visible) {
        const s = b.obj.scale.x;
        if (b.dog) this.shadows.add(_v.x, _v.y, _v.z, 0.5 * s, 1.0 * s, b.obj.rotation.y);
        else this.shadows.add(_v.x, _v.y, _v.z, 0.75 * s, 0.6 * s, b.obj.rotation.y);
      }
    }
    this.shadows.end();
    this._drawn = people + this._fixedCalls() + this.props.filter((p) => p.obj).length * 2;
    const st = this.stats;
    st.people = people;
    st.hazardBodies = hz;
    st.actors = this.actors.length;
    st.customers = this.customers.list.length;
    st.birds = this.birds.n;
    st.budget = this.budget;
  }

  // Benches and sprinklers: placed while near, dropped when passed.
  _props(dt) {
    const rz = this.riderZ;
    for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i];
      const dz = p.z - rz;
      if (dz > DROP_BEHIND) {
        this._dropProp(p);
        this.props.splice(i, 1);
        continue;
      }
      const near = dz < SHOW_BEHIND && dz > -75;
      if (near && !p.obj) {
        const name = p.kind === 'bench' ? 'prop_bench' : 'prop_sprinkler';
        p.obj = this.assets.instance(name);
        p.obj.traverse((o) => {
          if (o.isMesh) o.castShadow = false;
        });
        p.obj.position.set(p.x, KERB_H, p.z);
        p.obj.rotation.y = p.yaw ?? 0;
        this.group.add(p.obj);
        const nodes = p.obj.userData?.gb?.nodes ?? {};
        p.head = nodes.head ?? null;
        p.nozzle = nodes.anchor_nozzle ?? null;
        p.nozzleLocal = p.obj.userData?.gb?.anchors?.nozzle ?? null;
      } else if (!near && p.obj) {
        this._dropProp(p);
      }
      if (!p.obj) continue;
      if (p.kind === 'sprinkler') {
        if (p.head) p.head.rotation.y += dt * 2.4;
        const yaw = (p.head ? p.head.rotation.y : 0) + p.obj.rotation.y;
        if (p.nozzle) p.nozzle.getWorldPosition(_v);
        else if (p.nozzleLocal) _v.copy(p.nozzleLocal).applyMatrix4(p.obj.matrixWorld);
        else _v.set(p.x, KERB_H + 0.2, p.z);
        if (dz < 0 && dz > -60) {
          this.spray.jet(_v, yaw, 0.55, 4.2, 12);
          this.spray.jet(_v, yaw + Math.PI, 0.55, 4.2, 12);
        }
        if (!p.said && dz < 0 && dz > -40) {
          p.said = true;
          this.emit('sprinkler', p, { kind: 'sprinkler', on: true });
        }
      } else if (p.kind === 'bench' && !p.said && dz < 0 && dz > -25) {
        p.said = true;
        this.emit('chatter', p, { n: 2 });
      }
    }
  }

  _dropProp(p) {
    if (!p.obj) return;
    p.obj.removeFromParent();
    disposeObject3D(p.obj); // GLB geometry/materials are shared: nothing freed but placeholders
    p.obj = null;
    p.head = null;
    p.nozzle = null;
  }

  // -------------------------------------------------------- helpers (actors)

  emit(kind, src, extra = {}) {
    const type = EVT[kind];
    if (!type) return;
    const at = new THREE.Vector3(src.x ?? 0, src.y ?? KERB_H, src.z ?? 0);
    this.bus.emit(type, { at, ...extra });
  }

  ground(actor, clip) {
    return actor.body ? actor.body.ground(clip) : groundSpeed(actor.model, clip, actor.look?.scale ?? 1);
  }

  /** The order Flight left settled on the deck nearest `at` (feature-detected). */
  parcelNear(at) {
    const rest = this.game.throws?.flight?.resting;
    if (!at || !Array.isArray(rest)) return null;
    let best = null;
    let bd = 1.8;
    for (const r of rest) {
      const m = r?.mesh;
      if (!m?.visible) continue;
      const d = Math.hypot(m.position.x - at.x, m.position.z - at.z);
      if (d < bd) {
        bd = d;
        best = m;
      }
    }
    // Only GLB orders are copied into the customer's hands (shared geometry).
    return best;
  }

  /** Put a copy of the order in the customer's hands (null if there is no model to copy). */
  carry(c) {
    const b = c.body;
    const name = c.parcelName ?? 'proj_bag';
    if (!b || !this.assets.has?.(name)) return null;
    const o = this.assets.instance(name);
    o.traverse((m) => {
      if (m.isMesh) m.castShadow = false;
    });
    o.position.set(0, 1.1, 0.31); // where the `catch` pose holds a parcel (B2-notes)
    o.scale.setScalar(1.15 / (b.obj.scale.y || 1));
    b.obj.add(o);
    return o;
  }

  drop(o) {
    o.removeFromParent();
    disposeObject3D(o);
  }

  // ---------------------------------------------------------------- debug

  /** Harness: force an actor of `kind` at (side, z) right now. */
  debugSpawn(kind, side, z, seed = 1) {
    const r = rngFor(this.seed, 100000 + seed);
    this._spawn(kind, side, z, r);
    return this.actors.length;
  }
}
