// Railroad crossings — the set piece. Each crossing is planned far ahead and
// in the world from ~200 m out: rails across the street, a signal on each
// shoulder. As you approach, the lamps start alternating and the bell rings
// (train:warn) while a real train — a loco and six cars — comes into view
// down the line. At the hand-tuned distance the booms drop (train:gates) and
// the train thunders across (train:pass): the tracks are LETHAL while the
// train's body is across the road, so you must BRAKE and wait for it to pass.
// Where the crossings are comes from the street plan (its rail corridors:
// world/street/plan.js), so the line always runs through its own corridor.
import * as THREE from 'three';
import { EV } from '../core/events.js';
import { disposeObject3D } from '../engine/dispose.js';
import { materials } from '../render/MaterialLibrary.js';
import { KERB_H, SEGMENT, Z_SCALE } from '../world/layout.js';
import { DecalField, DISC } from './hazards/lib/decals.js';
import { env } from './hazards/lib/env.js';
import { GlowField } from './hazards/lib/glow.js';
import { LIGHT, meshesOf, setLit } from './hazards/lib/lamps.js';

// Same shape as a hazard definition so Session.hazardHit() can resolve it.
export const TRAIN_HIT = {
  id: 'train',
  label: 'TRAIN!',
  damage: { fatal: true, cost: 0, label: 'FLATTENED BY A TRAIN' },
};

const SPAWN_AHEAD = 34 * Z_SCALE; // a crossing's rails lie this far beyond its trigger line (unchanged)
const WARN_DZ = 13 * Z_SCALE; // gates drop (and the tracks turn lethal) when the rider is this close (unchanged)
const BAND_HALF = 1.4; // lethal half-depth around the tracks (unchanged; the train is 2.9 m wide)
const ROAD_HALF_X = 4.0; // the train is lethal while any of it is over x in [-ROAD_HALF_X, ROAD_HALF_X]
const CULL_BEHIND = 14 * Z_SCALE; // crossings are dropped this far behind
const DOWN_TIME = 3.8; // s the gates stay down (unchanged)
const DROP_TIME = 0.6; // s for the booms to fall (unchanged)
const RAISE_TIME = 1.2; // s for the booms to lift again
const PRE_WARN = 2.6; // s of lamps + bell before the gates drop (at the rider's current speed)
const PLAN_LOOK = 360; // crossings are planned this far ahead (beyond the hazards' planning)
const VISIBLE = 210; // ... and built (rails, signals, train) this far ahead
const TRAIN_V = 30; // m/s
const ARRIVE = 0.55; // s after the gates start to drop that the loco's nose reaches the road
const CARS = 6;
const ROAD_EDGE = 4.2;
const RAIL_SPAN = 72; // rails run x ∈ [-RAIL_SPAN, RAIL_SPAN]
const RAIL_SEG = 4; // prop_rail_segment length along X
const SIGNAL_X = 4.75; // mast on the park strip
const SIGNAL_DZ = 2.6; // gates this far either side of the rails
const STOP_LINE = 3.6; // traffic stops this far short of the rails
const LOCO_HALF = 7; // loco couplers at ±7, cars at ±6 (A5)
const CAR_HALF = 6;
const TRAIN_LEN = 2 * LOCO_HALF + CARS * 2 * CAR_HALF;
const GONE_X = -(TRAIN_LEN + 120);
const SAFE_START = 15; // s: no train at a crossing reached this early in a shift (Hazards: the same rule)

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();

export class Trains {
  constructor({ root, assets, bus, rider, street }, session) {
    this.street = street ?? null;
    this.root = root;
    this.assets = assets;
    this.bus = bus;
    this.rider = rider;
    this.session = session;
    this.crossings = [];
    this.enabled = false;
    this.glow = new GlowField(64).attach(root);
    this.decals = new DecalField(16).attach(root);
    this.nextZ = -SEGMENT * 5;
  }

  begin(enabled) {
    this.reset();
    this.enabled = !!enabled;
    this.nextZ = -SEGMENT * 5.0; // first railroad crossing's trigger line (fallback without a street plan)
    this._railFrom = Infinity; // street plan: rails nearer than this are already known
    this.glow.attach(this.root);
    this.decals.attach(this.root);
    this._plan(this.rider.position.z);
  }

  // Rail positions are known well ahead (Hazards keeps clear of them): the
  // street plan's rail corridors, or (no plan) a pure function of distance.
  _plan(pz) {
    if (!this.enabled) return;
    const plan = this.street?.plan;
    if (plan?.rails) {
      const from = Math.min(this._railFrom, pz + CULL_BEHIND);
      for (const r of plan.rails(from, pz - PLAN_LOOK)) {
        if (r.z >= this._railFrom) continue;
        this.crossings.push({ railZ: r.z, state: this._quiet(r.z) ? 'quiet' : 'idle', t: 0, wasInBand: false, group: null });
        this._railFrom = r.z;
      }
      return;
    }
    while (pz - PLAN_LOOK < this.nextZ) {
      const dist = -this.nextZ / Z_SCALE;
      const railZ = this.nextZ - SPAWN_AHEAD;
      this.crossings.push({ railZ, state: this._quiet(railZ) ? 'quiet' : 'idle', t: 0, wasInBand: false, group: null });
      this.nextZ -= SEGMENT * (6 + Math.abs((dist * 0.001) % 3));
    }
  }

  // No one-hit kill in the opening seconds of a shift: a crossing the rider
  // reaches (at base speed, from the start line) within SAFE_START s stays
  // quiet — rails and signals, no train.
  _quiet(railZ) {
    return -railZ / Math.max(1, this.rider.baseSpeed || 1) < SAFE_START;
  }

  /** A planned railZ within [z0, z1], or null. */
  railBetween(z0, z1) {
    for (const c of this.crossings) if (c.railZ >= z0 && c.railZ <= z1) return c.railZ;
    return null;
  }

  /**
   * For traffic: distance (m) from a vehicle front at `zFront`, heading `dir`
   * (+1 = toward +Z), to the stop line of a closed crossing within `look`, or null.
   */
  closedAhead(zFront, dir, look) {
    let best = null;
    for (const c of this.crossings) {
      if (!(c.state === 'warn' || c.state === 'down' || (c.state === 'clear' && c.t < DOWN_TIME + 0.6))) continue;
      const d = (c.railZ - dir * STOP_LINE - zFront) * dir;
      if (d >= -0.5 && d <= look && (best == null || d < best)) best = Math.max(0, d);
    }
    return best;
  }

  update(dt) {
    if (!this.enabled) return;
    const pz = this.rider.position.z;
    this._plan(pz);
    const speed = Math.max(0.5, this.rider.speed || this.rider.baseSpeed || 1);
    for (let i = this.crossings.length - 1; i >= 0; i--) {
      const c = this.crossings[i];
      const dz = pz - c.railZ; // >0 approaching, ~0 on the tracks, <0 passed
      if (!c.group && dz < VISIBLE) this._build(c);
      if (!c.group) continue;

      if (c.state === 'idle' && dz > 0 && dz < WARN_DZ + speed * PRE_WARN) {
        c.state = 'warn';
        c.blink = 0;
        c.train.visible = true;
        c.nose = ROAD_EDGE + TRAIN_V * (Math.max(0, (dz - WARN_DZ) / speed) + ARRIVE);
        this.bus.emit(EV.TRAIN_WARN, { railZ: c.railZ });
      }
      if ((c.state === 'idle' || c.state === 'warn') && dz < WARN_DZ && dz > 0) {
        if (c.state === 'idle') {
          c.train.visible = true;
          c.nose = ROAD_EDGE + TRAIN_V * ARRIVE;
          this.bus.emit(EV.TRAIN_WARN, { railZ: c.railZ });
        }
        c.state = 'down';
        c.t = 0;
        c.err = c.nose - (ROAD_EDGE + TRAIN_V * ARRIVE); // blended out over the first half second
        this.bus.emit(EV.TRAIN_GATES, { railZ: c.railZ, down: true });
      }

      if (c.state === 'warn') {
        // Come down the line so as to reach the road ARRIVE s after the gates
        // drop at the rider's current pace; never backwards, at most 1.6x.
        const tau = Math.max(0, (dz - WARN_DZ) / speed);
        const target = ROAD_EDGE + TRAIN_V * (tau + ARRIVE);
        c.nose = Math.min(c.nose, Math.max(c.nose - 1.6 * TRAIN_V * dt, target));
        this._lamps(c, dt, true);
      } else if (c.state === 'down') {
        c.t += dt;
        // Booms DROP from raised (vertical) to across the road (~0.6 s).
        const drop = Math.min(1, c.t / DROP_TIME);
        const ease = 1 - (1 - drop) * (1 - drop);
        for (const g of c.gates) g.boom.rotation.z = g.raised + (g.lowered - g.raised) * ease + (drop >= 1 ? Math.sin(c.t * 18) * 0.012 * Math.max(0, 1 - (c.t - DROP_TIME) * 2) : 0);
        this._lamps(c, dt, true);
        c.nose = ROAD_EDGE - TRAIN_V * (c.t - ARRIVE) + c.err * Math.max(0, 1 - c.t / 0.5);
        if (c.t > DOWN_TIME) {
          c.state = 'clear';
          this.bus.emit(EV.TRAIN_GATES, { railZ: c.railZ, down: false });
        }
      } else if (c.state === 'clear') {
        c.t += dt;
        const up = Math.min(1, (c.t - DOWN_TIME) / RAISE_TIME);
        const ease = up * up * (3 - 2 * up);
        for (const g of c.gates) g.boom.rotation.z = g.lowered + (g.raised - g.lowered) * ease;
        this._lamps(c, dt, up < 0.5);
        c.nose -= TRAIN_V * dt;
      }
      // Lethal on the track band while the train's body is across the road.
      // Fire once per entry: a shield can absorb one crossing and pop, but a
      // rider who leaves and re-enters the band is hit again.
      const onRoad = !!c.train?.visible && c.nose < ROAD_HALF_X && c.nose + TRAIN_LEN > -ROAD_HALF_X;
      const lethal = onRoad && Math.abs(dz) < BAND_HALF;
      if (lethal && !c.wasInBand) this.session.hazardHit(TRAIN_HIT, new THREE.Vector3(this.rider.position.x, 0, c.railZ));
      c.wasInBand = lethal;
      if (c.train && c.train.visible) {
        if (!c.passed && c.nose <= ROAD_EDGE) {
          c.passed = true;
          this.bus.emit(EV.TRAIN_PASS, { railZ: c.railZ, at: new THREE.Vector3(0, 0, c.railZ) });
        }
        c.train.position.x = c.nose + LOCO_HALF;
        // A headlight pool on the ballast ahead of the loco at night.
        if (c.pool) {
          c.pool.dx = c.nose - 9;
          c.pool.a = 0.12 + 0.3 * env.emit;
        }
        if (c.headlight) c.headlight.k = 1.2 + env.emit;
        if (c.ditch) {
          const on = Math.sin(c.blink * 9) > 0;
          c.ditch[0].k = on ? 1.4 : 0.1;
          c.ditch[1].k = on ? 0.1 : 1.4;
        }
        if (c.nose < GONE_X) {
          c.train.visible = false;
          if (c.pool) c.pool.a = 0;
        }
      }

      if (c.railZ > pz + CULL_BEHIND) {
        this._release(c);
        this.crossings.splice(i, 1);
      }
    }
    this.glow.update();
    this.decals.update();
  }

  // Alternating red lamps on both signals (and the lamp lenses themselves).
  _lamps(c, dt, on) {
    c.blink = (c.blink ?? 0) + dt;
    const a = on && Math.sin(c.blink * Math.PI * 1.7) > 0;
    const b = on && !a;
    for (const s of c.signals) {
      setLit(s.L, a);
      setLit(s.R, b);
      if (s.gL) s.gL.k = a ? 1.5 : 0;
      if (s.gR) s.gR.k = b ? 1.5 : 0;
    }
    for (const m of c.legacyLights) m.emissiveIntensity = on && a ? 1.1 : 0.08;
  }

  _build(c) {
    const g = new THREE.Group();
    g.position.set(0, 0, c.railZ);
    g.name = 'crossing';
    this.root.add(g);
    c.group = g;
    c.instanced = [];
    this._rails(c);

    // A signal on each shoulder, its boom swinging in from the kerb. The GLB
    // faces +Z with its boom along +X, so the one on the left (-X) shoulder
    // faces the rider and stands on the near side of the tracks; the right
    // one (turned π) faces oncoming traffic beyond them.
    c.gates = [];
    c.signals = [];
    c.legacyLights = [];
    for (const side of [1, -1]) {
      const sig = this.assets.instance('prop_crossing_signal', { side });
      const gb = sig.userData.gb;
      const { boom_pivot: boom } = gb.nodes;
      if (gb.placeholder) {
        // Legacy placeholder: boom pivot raised at -side·π/2.
        sig.position.set(side * 5.4, 0, side * SIGNAL_DZ);
        if (gb.nodes.light) {
          const m = gb.nodes.light.material;
          c.legacyLights.push(m);
        }
        if (boom) c.gates.push({ boom, raised: -side * (Math.PI / 2), lowered: -side * 0.08 });
      } else {
        // GLB: boom rests DOWN along +X; +X must point at the road centre.
        sig.position.set(side * SIGNAL_X, KERB_H, -side * SIGNAL_DZ);
        sig.rotation.y = side > 0 ? Math.PI : 0;
        if (boom) c.gates.push({ boom, raised: Math.PI / 2, lowered: 0 });
        const lampL = gb.nodes.lamp_L;
        const lampR = gb.nodes.lamp_R;
        c.signals.push({
          L: meshesOf(lampL),
          R: meshesOf(lampR),
          gL: lampL ? this.glow.add(lampL, 0, 0, 0.6, LIGHT.red, 0.85, 0) : null,
          gR: lampR ? this.glow.add(lampR, 0, 0, 0.6, LIGHT.red, 0.85, 0) : null,
        });
      }
      for (const gt of c.gates) gt.boom.rotation.z = gt.raised;
      g.add(sig);
    }
    for (const s of c.signals) {
      setLit(s.L, false);
      setLit(s.R, false);
    }

    // The train: loco (nose at -X) + cars, running +X -> -X along the rails.
    // Hidden until the crossing starts warning.
    const train = new THREE.Group();
    train.name = 'train';
    const loco = this.assets.instance('veh_train_loco');
    train.add(loco);
    let x = LOCO_HALF + CAR_HALF;
    const placeholderCars = !this.assets.has?.('veh_train_car');
    for (let i = 0; i < CARS; i++) {
      const car = this.assets.instance('veh_train_car', placeholderCars ? { placeholder: true } : { paint: { A: i % 3 === 1 ? 'roof.charcoal' : 'roof.slate' } });
      car.position.set(x, placeholderCars ? 0.9 : 0, 0);
      train.add(car);
      x += 2 * CAR_HALF;
    }
    train.position.set(200, 0, 0);
    train.visible = false;
    g.add(train);
    c.train = train;
    c.nose = 200;
    c.passed = false;
    const an = loco.userData.gb.anchors || {};
    const hl = an.headlight;
    c.headlight = hl ? this.glow.add(loco, hl.x - 0.05, hl.y, hl.z, LIGHT.head, 1.6, 1) : null;
    c.ditch = an.ditch_L && an.ditch_R ? [this.glow.add(loco, an.ditch_L.x - 0.05, an.ditch_L.y, an.ditch_L.z, LIGHT.head, 0.8, 0), this.glow.add(loco, an.ditch_R.x - 0.05, an.ditch_R.y, an.ditch_R.z, LIGHT.head, 0.8, 0)] : null;
    c.pool = this.decals.add({ follow: g, y: 0.2, w: 16, d: 4, color: LIGHT.head, a: 0, shape: DISC });
    c.blink = 0;
  }

  // Rails + ties tiled across the street and out through the yards: one
  // InstancedMesh per material of prop_rail_segment (2 draw calls), on the
  // road surface between the kerbs and at kerb height beyond.
  _rails(c) {
    const parts = this.assets.parts?.('prop_rail_segment') ?? [];
    if (!parts.length) {
      c.group.add(this.assets.instance('prop_rail_crossing'));
      return;
    }
    const n = Math.round((2 * RAIL_SPAN) / RAIL_SEG);
    for (const { materialKey, geometry } of parts) {
      const im = new THREE.InstancedMesh(geometry, materials.get(materialKey), n);
      for (let i = 0; i < n; i++) {
        const x = -RAIL_SPAN + RAIL_SEG * (i + 0.5);
        _v.set(x, Math.abs(x) < ROAD_EDGE ? 0 : KERB_H, 0);
        im.setMatrixAt(i, _m.makeTranslation(_v.x, _v.y, _v.z));
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.receiveShadow = true;
      c.group.add(im);
      c.instanced.push(im);
    }
  }

  _release(c) {
    if (!c.group) return;
    this.root.remove(c.group);
    disposeObject3D(c.group);
    for (const im of c.instanced || []) im.dispose();
    c.group = null;
  }

  // Debug/harness: drop crossings and schedule the next one just ahead of `z`.
  teleport(z) {
    this.reset();
    this.nextZ = z - SEGMENT * 5.0;
    this._railFrom = z - 1;
    this._plan(z);
  }

  reset() {
    for (const c of this.crossings) this._release(c);
    this.crossings = [];
    this.glow.clear();
    this.decals.clear();
  }

  dispose() {
    this.reset();
    this.glow.dispose();
    this.decals.dispose();
  }
}
