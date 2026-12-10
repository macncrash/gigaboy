// Customers: the people who ordered. The next few open orders ahead have
// their customer waiting in the doorway (idle, on the phone, then waving the
// courier in as you get close) — a diegetic cue that agrees with the porch
// rings and pins (they only ever stand at open orders, the nearest first) and
// never replaces them. When an order lands they react: a bullseye gets a
// cheer, a good throw a wave, then they step out and pick it up and go back
// in; the mailbox gets a cheer; a smashed window or a missed order gets a
// furious one; a parcel in the bushes gets pointed at.
//
// They stand in the doorway, behind the target, outside its catch radius —
// never in the target, never between the kerb and it, never a collider.
import * as THREE from 'three';
import { KERB_H, LOT_LINE } from '../layout.js';
import { Actor } from './actors.js';
import { ADULTS, lookFor, rngFor } from './looks.js';

const AHEAD = 80; // m: customers come to the door this far ahead
const BEHIND = 26; // m behind the rider they go back in (and are dropped)
const WAVE_AT = 32; // m: start waving the courier in
const DOOR_BACK = 1.4; // m behind the target (outside the 1.3 m catch radius)
const SIDE_OFF = 2.15; // m beyond it along the deck (catch zone: 1.3 m x Z_SCALE along z)
const WALK = 1.1;

const yawTo = (dx, dz) => Math.atan2(dx, dz);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

class Customer extends Actor {
  constructor(lot, look, model, r) {
    const side = lot.side ?? Math.sign(lot.porch.x);
    const p = lot.porch;
    // A deep-set house's target is a small front landing at the lot line: its
    // customer waits on the front walk behind it, on the ground.
    const deep = Math.abs(p.x) < LOT_LINE + 1.1 && (lot.porchHalf?.x ?? 1) <= 0.6 && p.y < 0.6;
    // Where they wait: on the deck beside the target, on its far side (so they
    // never stand between the approaching courier and the ring) and outside
    // the catch radius; failing that, in the doorway behind it. Deep houses:
    // on the front walk behind the landing.
    const pc = lot.porchCenter;
    const ph = lot.porchHalf;
    let x = p.x + side * DOOR_BACK;
    let z = p.z;
    let y = deep ? KERB_H : p.y;
    let door = null;
    if (deep) x = p.x + side * (DOOR_BACK + 0.1);
    else if (pc && ph && pc.z - ph.z <= p.z - SIDE_OFF - 0.3) {
      x = THREE.MathUtils.clamp(p.x + side * 0.3, Math.min(pc.x - ph.x, pc.x + ph.x) + 0.3, Math.max(pc.x - ph.x, pc.x + ph.x) - 0.3);
      z = p.z - SIDE_OFF;
      door = new THREE.Vector3(pc.x + side * Math.max(0, ph.x - 0.3), y, z);
    }
    super('customer', { model, look, side, x, z, y, prio: 10 });
    this.lot = lot;
    this.r = r;
    this.door = door ?? new THREE.Vector3(this.x, this.y, this.z);
    this.state = 'wait';
    this.idle = r.random() < 0.5 ? 'phone_talk' : 'idle';
    this.clip = this.idle;
    this.phase = r.random();
    this.yaw = yawTo(-side, 0.25);
    this.want = this.yaw;
    this.timer = 0;
    this.goal = null;
    this.parcel = null; // Flight's settled mesh we pick up
    this.carry = null; // our own copy in the hands
    this.mood = null;
  }

  update(dt, A) {
    this.t += dt;
    this.timer -= dt;
    const dz = this.z - A.riderZ;
    switch (this.state) {
      case 'wait':
        // Face the street, turned a little toward the courier coming down it.
        this.want = yawTo(-this.side, dz < 0 ? 0.45 : -0.45);
        if (dz < 0 && dz > -WAVE_AT && this.clip !== 'wave') this.setClip('wave', 1, 0.3);
        if (dz > 3 && this.clip === 'wave') this.setClip('idle', 1, 0.4);
        break;
      case 'react':
        if (this.timer <= 0) this._next(A);
        break;
      case 'walk': {
        const g = this.goal;
        const dx = g.x - this.x;
        const dzz = g.z - this.z;
        const d = Math.hypot(dx, dzz);
        if (d < 0.05) {
          this.x = g.x;
          this.z = g.z;
          this._arrive(A);
        } else {
          const v = Math.min(d / dt, WALK);
          this.x += (dx / d) * v * dt;
          this.z += (dzz / d) * v * dt;
          this.want = yawTo(dx, dzz);
          const ts = WALK / A.ground(this, 'walk');
          if (this.carry && this.body) {
            if (this.clip !== 'carry') {
              this.clip = 'carry';
              this.body.carryWalk(ts);
            }
          } else this.setClip('walk', ts, 0.2);
        }
        break;
      }
      case 'pick':
        if (this.timer <= 0.55 && this.parcel) {
          // Swap the settled order for our own copy in the hands (only when
          // there is a model to copy; otherwise it stays where it landed).
          this.carry = A.carry(this);
          if (this.carry) this.parcel.visible = false;
          this.parcel = null;
        }
        if (this.timer <= 0) {
          this.state = 'walk';
          this.goal = this.door;
          this.after = 'in';
        }
        break;
      default:
        break;
    }
    this.yaw += wrap(this.want - this.yaw) * Math.min(1, dt * 5);
    this.sync();
    if (dz > BEHIND) this.alive = false;
  }

  _arrive(A) {
    const after = this.after;
    this.after = null;
    if (after === 'pick') {
      this.state = 'pick';
      this.timer = 1.0;
      this.setClip('catch', 1, 0.15, false);
    } else if (after === 'in') {
      this.state = 'gone';
      A.emit('door', this, { kind: 'close', open: false, lotId: this.lot.id });
      this.alive = false;
    } else {
      this.state = 'wait';
      this.setClip(this.idle, 1, 0.3);
    }
  }

  // What to do after a reaction finishes.
  _next(A) {
    if (this.mood === 'cheer' || this.mood === 'thanks') {
      if (this.parcel) {
        const p = this.parcel.position;
        // Stop just short of it, on the door side.
        const k = 0.45 / Math.max(0.01, Math.hypot(this.x - p.x, this.z - p.z));
        this.goal = new THREE.Vector3(p.x + (this.x - p.x) * k, this.y, p.z + (this.z - p.z) * k);
        this.state = 'walk';
        this.after = 'pick';
        return;
      }
      this.state = 'walk';
      this.goal = this.door;
      this.after = 'in';
      return;
    }
    if (this.mood === 'shrug') {
      // The order is still open: back to waiting.
      this.state = 'wait';
      this.mood = null;
      this.setClip(this.idle, 1, 0.4);
      return;
    }
    // angry: stomp back in
    this.state = 'walk';
    this.goal = this.door;
    this.after = 'in';
  }

  react(mood, A, at) {
    this.mood = mood;
    this.state = 'react';
    const toward = at ? yawTo(at.x - this.x, at.z - this.z) : yawTo(-this.side, 0.6);
    this.want = mood === 'missed' ? yawTo(-this.side * 0.4, 1) : toward;
    if (mood === 'cheer') {
      this.setClip('cheer', 1, 0.15);
      this.timer = 1.6;
    } else if (mood === 'thanks') {
      this.setClip('wave', 1.2, 0.15);
      this.timer = 1.0;
    } else if (mood === 'shrug') {
      this.setClip('point', 1, 0.2);
      this.timer = 1.3;
    } else {
      this.setClip(this.r.random() < 0.5 ? 'shake_fist' : 'yell', 1, 0.15);
      this.timer = 2.4;
    }
    // audio convention: mood happy|angry|shrug; the reaction itself rides in `kind`
    const tone = mood === 'cheer' || mood === 'thanks' ? 'happy' : mood === 'shrug' ? 'shrug' : 'angry';
    A.emit('customer', this, { kind: mood, mood: tone, lotId: this.lot.id, side: this.side });
  }
}

export class Customers {
  constructor(A) {
    this.A = A;
    this.by = new Map(); // lot -> Customer
    this.done = new WeakSet(); // lots whose customer already came and went
    this.list = [];
  }

  reset() {
    for (const c of this.list) this.A.release(c);
    this.list.length = 0;
    this.by.clear();
    this.done = new WeakSet();
  }

  _spawn(lot) {
    const A = this.A;
    const r = rngFor(A.seed, 7919 + Math.round(lot.porch.z * 10) * 3 + (lot.side > 0 ? 1 : 0));
    const model = ADULTS[r.int(ADULTS.length)];
    const c = new Customer(lot, lookFor(model, r), model, r);
    this.by.set(lot, c);
    this.list.push(c);
    A.emit('door', c, { kind: 'open', open: true, lotId: lot.id });
    return c;
  }

  update(dt, A, want) {
    // The next open orders ahead (nearest first) have someone at the door.
    let n = 0;
    const lots = A.street?.lots ?? [];
    const open = this._open || (this._open = []);
    open.length = 0;
    for (const lot of lots) {
      if (!lot?.deliverable || !lot.porch || lot.used || lot.missed || this.done.has(lot)) continue;
      const dz = lot.porch.z - A.riderZ;
      if (dz < -AHEAD || dz > -2) continue;
      open.push(lot);
    }
    open.sort((a, b) => b.porch.z - a.porch.z);
    for (const lot of open) {
      if (n++ >= want) break;
      if (!this.by.has(lot)) this._spawn(lot);
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      c.update(dt, A);
      if (!c.alive) {
        this.done.add(c.lot);
        this.by.delete(c.lot);
        if (c.carry) A.drop(c.carry);
        A.release(c);
        this.list.splice(i, 1);
      }
    }
  }

  _find(lotId) {
    for (const c of this.list) if (c.lot.id === lotId) return c;
    return null;
  }

  _lot(lotId) {
    for (const lot of this.A.street?.lots ?? []) if (lot.id === lotId) return lot;
    return null;
  }

  onDelivery(e) {
    const A = this.A;
    let c = this._find(e.lotId);
    if (!c) {
      const lot = this._lot(e.lotId);
      if (!lot?.porch || this.done.has(lot)) return;
      c = this._spawn(lot); // they heard it land
    }
    if (e.result === 'window') return c.react('angry', A, e.at);
    if (e.result === 'bonus') return c.react('cheer', A, e.at);
    c.parcel = A.parcelNear(e.at);
    c.parcelName = c.parcel?.userData?.gb?.name ?? null;
    c.react((e.quality ?? 1) >= 0.85 ? 'cheer' : 'thanks', A, e.at);
  }

  onMiss(e) {
    if (e.nearestLot == null || !e.at) return;
    const c = this._find(e.nearestLot);
    if (!c || c.state !== 'wait') return;
    if (Math.hypot(e.at.x - c.x, e.at.z - c.z) > 9) return;
    c.react('shrug', this.A, e.at);
  }

  onMissed(e) {
    const c = this._find(e.lotId);
    if (c && (c.state === 'wait' || c.state === 'react')) c.react('missed', this.A, null);
  }
}
