// Railroad crossings: when you approach, the lights flash, the booms drop, and
// a train barrels across. The tracks are LETHAL the whole time the gates are
// down — so you must BRAKE and wait for it to pass.
import * as THREE from 'three';
import { EV } from '../core/events.js';
import { disposeObject3D, uniqueMaterial } from '../engine/dispose.js';
import { SEGMENT, Z_SCALE } from '../world/layout.js';

// Same shape as a hazard definition so Session.hazardHit() can resolve it.
export const TRAIN_HIT = {
  id: 'train',
  label: 'TRAIN!',
  damage: { fatal: true, cost: 0, label: 'FLATTENED BY A TRAIN 🚆' },
};

const SPAWN_AHEAD = 34 * Z_SCALE;
const WARN_DZ = 13 * Z_SCALE; // gates drop when the rider is this close
const BAND_HALF = 1.4; // lethal half-depth around the tracks (matches the tracks, not scaled)
const CULL_BEHIND = 14 * Z_SCALE; // crossings are dropped this far behind
const DOWN_TIME = 3.8;
const CARS = 4;

export class Trains {
  constructor({ root, assets, bus, rider }, session) {
    this.root = root;
    this.assets = assets;
    this.bus = bus;
    this.rider = rider;
    this.session = session;
    this.crossings = [];
    this.enabled = false;
  }

  begin(enabled) {
    this.reset();
    this.enabled = !!enabled;
    this.nextZ = -SEGMENT * 5.0; // first railroad crossing
  }

  update(dt) {
    if (!this.enabled) return;
    const pz = this.rider.position.z;
    if (pz < this.nextZ) {
      this._spawn();
      this.nextZ -= SEGMENT * (6 + Math.abs(((this.rider.distance / Z_SCALE) * 0.001) % 3));
    }
    for (let i = this.crossings.length - 1; i >= 0; i--) {
      const c = this.crossings[i];
      const dz = pz - c.railZ; // >0 approaching, ~0 on the tracks, <0 passed

      if (c.state === 'idle' && dz < WARN_DZ && dz > 0) {
        c.state = 'down';
        c.t = 0;
        this.bus.emit(EV.TRAIN_WARN, { railZ: c.railZ });
      }

      if (c.state === 'down') {
        c.t += dt;
        // Booms DROP from raised (vertical) to horizontal across the road (~0.6s).
        const drop = Math.min(1, c.t / 0.6);
        for (const g of c.gates) {
          const raised = -g.side * (Math.PI / 2);
          const lowered = -g.side * 0.08; // nearly flat across the road
          g.boom.rotation.z = raised + (lowered - raised) * drop;
        }
        // Flash the warning lights.
        const on = Math.sin(c.t * 12) > 0;
        for (const m of c.lights) m.emissiveIntensity = on ? 1.1 : 0.08;
        // The train sweeps across the road (from +X to -X) mid-window.
        if (c.t > 0.7) c.train.position.x = 18 - (c.t - 0.7) * 13;
        // Lethal on the track band while the gates are down. Fire once per
        // band-ENTRY: a shield can absorb one crossing and pop, but a rider who
        // leaves and re-enters the band is hit again.
        const inBand = Math.abs(dz) < BAND_HALF;
        if (inBand && !c.wasInBand) {
          this.session.hazardHit(TRAIN_HIT, new THREE.Vector3(this.rider.position.x, 0, c.railZ));
        }
        c.wasInBand = inBand;
        if (c.t > DOWN_TIME) {
          c.state = 'clear';
          for (const g of c.gates) g.boom.rotation.z = -g.side * (Math.PI / 2); // raise booms
          for (const m of c.lights) m.emissiveIntensity = 0.08;
        }
      }

      if (c.group.position.z > pz + CULL_BEHIND) {
        this._release(c);
        this.crossings.splice(i, 1);
      }
    }
  }

  _spawn() {
    const g = new THREE.Group();
    const railZ = this.rider.position.z - SPAWN_AHEAD;
    g.position.set(0, 0, railZ);
    this.root.add(g);
    g.add(this.assets.instance('prop_rail_crossing'));

    // Crossbuck posts + flashing red lights + drop booms on each shoulder.
    const gates = [];
    const lights = [];
    for (const side of [-1, 1]) {
      // placeholder until R5 moves the crossing onto the real signal + train models (different nodes, scale and pivots)
      const sig = this.assets.instance('prop_crossing_signal', { side, placeholder: true });
      sig.position.set(side * 5.4, 0, 0);
      g.add(sig);
      const { light, boom_pivot: boom } = sig.userData.gb.nodes;
      lights.push(uniqueMaterial(light));
      gates.push({ boom, side });
    }

    // The train (a few cars), parked off to the +X side, ready to sweep across.
    const train = new THREE.Group();
    for (let i = 0; i < CARS; i++) {
      const car = this.assets.instance('veh_train_car', { placeholder: true });
      car.position.set(i * 3.2, 0, 0);
      train.add(car);
    }
    train.position.set(18, 0.9, 0);
    g.add(train);

    this.crossings.push({ group: g, railZ, gates, lights, train, state: 'idle', t: 0, wasInBand: false });
  }

  _release(c) {
    this.root.remove(c.group);
    disposeObject3D(c.group);
  }

  // Debug/harness: drop crossings and schedule the next one just ahead of `z`.
  teleport(z) {
    this.reset();
    this.nextZ = z - SEGMENT * 5.0;
  }

  reset() {
    for (const c of this.crossings) this._release(c);
    this.crossings = [];
  }

  dispose() {
    this.reset();
  }
}
