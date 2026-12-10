// The neighbourhood's residents and passers-by. An actor is a little piece of
// life planned at one spot of the street (deterministic from the level seed);
// it simulates on its own whether or not it currently holds a body, and the
// Ambient system hands the nearest/most important actors a pooled body
// (Body.js) up to the quality tier's cap. Nobody ever stands in the
// carriageway, in an open order's throw corridor or on a porch target
// (Sidewalk.js), and nobody is a collider.
import * as THREE from 'three';
import { damp } from '../../core/math.js';
import { KERB_H, LOT_LINE, SIDEWALK_X } from '../layout.js';
import { applyBuild } from './looks.js';
import { groundSpeed } from './Body.js';

const TAU = Math.PI * 2;
const yawTo = (dx, dz) => Math.atan2(dx, dz); // model faces +Z
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export { groundSpeed };

export class Actor {
  constructor(kind, { model, look, side, x, z, yaw = 0, prio = 1, y = KERB_H }) {
    this.kind = kind;
    this.model = model;
    this.look = look;
    this.side = side;
    this.x = x;
    this.y = y;
    this.z = z;
    this.yaw = yaw;
    this.prio = prio;
    this.clip = 'idle';
    this.ts = 1;
    this.body = null;
    this.alive = true;
    this.t = 0;
    this.phase = 0;
    this.shadow = model === 'char_dog' ? [0.45, 0.95] : [0.7, 0.55];
  }

  attach(body) {
    this.body = body;
    if (this.look) applyBuild(body, this.look);
    const a = body.play(this.clip, { fade: 0, timeScale: this.ts });
    if (a) a.time = (this.phase * a.getClip().duration) % a.getClip().duration;
    this.sync();
  }

  detach() {
    const b = this.body;
    this.body = null;
    return b;
  }

  setClip(name, ts = 1, fade = 0.25, loop = true) {
    const same = name === this.clip;
    this.clip = name;
    this.ts = ts;
    if (!this.body) return;
    if (same && this.body.clip === name) {
      if (this.body.anim?.current) this.body.anim.current.timeScale = ts;
      return;
    }
    this.body.play(name, { fade, timeScale: ts, loop });
  }

  shot(name, ts = 1) {
    this.body?.oneShot(name, { fade: 0.15, timeScale: ts });
  }

  sync() {
    const o = this.body?.obj;
    if (!o) return;
    o.position.set(this.x, this.y, this.z);
    o.rotation.y = this.yaw;
  }

  update() {}
}

// ---------------------------------------------------------------- walkers

/** Walks a free stretch of sidewalk, pauses at its end (phone, look about), turns back. */
export class Walker extends Actor {
  constructor(o) {
    super(o.kind ?? 'walk', o);
    this.dir = o.dir;
    this.gait = o.gait ?? 'walk';
    this.lane = o.lane ?? 0;
    this.pace = o.look?.pace ?? 1;
    this.speed = groundSpeed(this.model, this.gait, o.look?.scale ?? 1) * this.pace;
    this.span = null;
    this.wait = 0;
    this.r = o.rng;
    this.phase = this.r.random();
    this.yaw = this.dir < 0 ? Math.PI : 0;
    this.clip = this.gait;
    this.ts = this.pace;
    this.follower = null; // a dog on a lead
  }

  update(dt, A) {
    this.t += dt;
    if (!this.span || this.t > this._respan) {
      this.span = A.sidewalk.span(this.side, this.z, A.riderZ, this.gait === 'jog' ? 60 : 30);
      this._respan = this.t + 2;
      if (!this.span) {
        // Someone just made a stretch of sidewalk an order's throw corridor? (cannot
        // happen: corridors only clear) - or we were planned on a bad spot.
        this.alive = false;
        return;
      }
    }
    const [lo, hi] = this.span;
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.dir = -this.dir;
        this.setClip(this.gait, this.pace);
      }
    } else {
      this.z += this.dir * this.speed * dt;
      if ((this.dir < 0 && this.z < lo + 0.6) || (this.dir > 0 && this.z > hi - 0.6)) {
        this.z = THREE.MathUtils.clamp(this.z, lo + 0.6, hi - 0.6);
        this.wait = 1.2 + this.r.random() * 3;
        this.setClip(this.gait === 'walk' && this.r.random() < 0.45 ? 'phone_talk' : 'idle', 1);
      }
    }
    // Keep right: the lane depends on the walking direction.
    const tx = this.side * (SIDEWALK_X + this.lane + 0.18 * this.dir * this.side);
    this.x = damp(this.x, tx, 3, dt);
    const want = this.wait > 0 ? (this.dir < 0 ? Math.PI : 0) + (this.wait < 0.6 ? Math.PI * (1 - this.wait / 0.6) : 0) : this.dir < 0 ? Math.PI : 0;
    this.yaw += wrap(want - this.yaw) * Math.min(1, dt * 6);
    this.sync();
    if (this.follower) this.follower.follow(this, dt);
  }
}

/** A dog on a lead: trots beside its walker (and sits when they stop). */
export class Follower extends Actor {
  constructor(o) {
    super('dog_walk', o);
    this.clip = 'trot';
    this.y = KERB_H;
  }

  follow(w, dt) {
    const off = 0.7;
    const tx = w.x - w.side * 0.45;
    const tz = w.z + w.dir * off;
    const moving = w.wait <= 0;
    this.x = damp(this.x, tx, 6, dt);
    this.z = damp(this.z, tz, 6, dt);
    if (moving) this.setClip('trot', Math.max(0.3, w.speed / (1.9 * (this.look?.scale ?? 1))));
    else this.setClip('idle', 1, 0.3);
    this.yaw = w.yaw;
    this.sync();
  }
}

// ---------------------------------------------------------------- standers

/** Stands at a spot: phone, chat, look about; may wave at the courier. */
export class Stander extends Actor {
  constructor(o) {
    super(o.kind ?? 'stand', o);
    this.r = o.rng;
    this.idle = o.idle ?? (this.r.random() < 0.5 ? 'phone_talk' : 'idle');
    this.clip = this.idle;
    this.phase = this.r.random();
    this.waver = o.waver ?? this.r.random() < 0.4;
    this.waved = false;
    this.baseYaw = this.yaw;
    this.partner = null;
  }

  update(dt, A) {
    this.t += dt;
    const dz = this.z - A.riderZ; // < 0: ahead of the rider
    if (this.waver && !this.waved && dz < 0 && dz > -16 && this.body) {
      this.waved = true;
      // Turn toward the street and wave the courier by.
      this.baseYaw = yawTo(-this.side * 0.6, 0.8);
      this.shot('wave');
    }
    if (this.partner) this.baseYaw = yawTo(this.partner.x - this.x, this.partner.z - this.z);
    this.yaw += wrap(this.baseYaw - this.yaw) * Math.min(1, dt * 3);
    if (this.kind === 'chat' && !this._said && dz < 0 && dz > -28) {
      this._said = true;
      A.emit('chatter', this, { n: 2 });
    }
    this.sync();
  }
}

/** Someone sitting on a bench (their own, placed by Ambient in a park or empty lot). */
export class Sitter extends Actor {
  constructor(o) {
    super('sit', o);
    this.clip = 'sit';
    this.phase = o.rng.random();
    this.along = o.along ?? 0; // m along the bench from its seat point
    this.bench = null;
  }

  update(dt) {
    // Sit on the bench's own seat point: the clip's seat is 0.42 m up and
    // 0.08 m behind the root (B2-notes).
    const b = this.bench?.obj;
    const seat = b?.userData?.gb?.anchors?.seat;
    if (b && seat && !this._placed) {
      this._placed = true;
      b.updateMatrixWorld(true);
      const p = seat.clone().applyMatrix4(b.matrixWorld);
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      this.x = p.x + fx * 0.08;
      this.y = p.y - 0.42;
      this.z = p.z + fz * 0.08 + this.along;
    }
    this.sync();
  }
}

/** Waters the verge with a hose from the sidewalk; the spray is drawn by Spray. */
export class Waterer extends Actor {
  constructor(o) {
    super('water', o);
    this.clip = 'water_lawn';
    this.phase = o.rng.random();
    this.said = false;
  }

  update(dt, A) {
    this.t += dt;
    const dz = this.z - A.riderZ;
    if (!this.said && dz < 0 && dz > -40) {
      this.said = true;
      A.emit('sprinkler', this, { kind: 'hose', on: true });
    }
    if (this.body) {
      const hand = this.body.bone('hand_R');
      if (hand) A.spray.hose(hand, this.yaw, this.side);
    }
  }
}

/** Kids playing in a front yard / park: one runs about, one jumps and cheers. */
export class Kid extends Actor {
  constructor(o) {
    super('kid', o);
    this.r = o.rng;
    this.cx = o.x;
    this.cz = o.z;
    this.rx = o.rx ?? 0.8;
    this.rz = o.rz ?? 2.2;
    this.runner = o.runner;
    this.clip = this.runner ? 'jog' : 'cheer';
    this.phase = this.r.random();
    this.ang = this.r.random() * TAU;
    this.said = false;
  }

  update(dt, A) {
    this.t += dt;
    if (this.runner) {
      // Laps of a small loop, a jog at a child's pace.
      const v = groundSpeed(this.model, 'jog', this.look?.scale ?? 1) * 0.8;
      const R = (this.rx + this.rz) / 2;
      this.ang += (v / R) * dt;
      const nx = this.cx + Math.cos(this.ang) * this.rx * this.side;
      const nz = this.cz + Math.sin(this.ang) * this.rz;
      if (dt > 0) this.yaw = yawTo(nx - this.x, nz - this.z);
      this.x = nx;
      this.z = nz;
      this.ts = 0.8;
    } else if (this.body && this.t > (this._next ?? 0)) {
      this._next = this.t + 2.5 + this.r.random() * 3;
      const pick = this.r.random();
      this.setClip(pick < 0.4 ? 'cheer' : pick < 0.7 ? 'idle' : 'wave', 1, 0.25);
      this.yaw = yawTo(-this.side * 0.4 + (this.r.random() - 0.5), 1 - this.r.random() * 2);
    }
    const dz = this.z - A.riderZ;
    if (!this.said && dz < 0 && dz > -30) {
      this.said = true;
      A.emit('kids', this, { kind: 'play' });
    }
    this.sync();
  }
}

/** A dog in a front yard that runs the fence line as you pass, barking. */
export class YardDog extends Actor {
  constructor(o) {
    super('yard_dog', o);
    this.lo = o.lo;
    this.hi = o.hi;
    this.home = o.z;
    this.clip = 'idle';
    this.state = 'home';
    this.r = o.rng;
    this.phase = this.r.random();
  }

  update(dt, A) {
    this.t += dt;
    const dz = this.z - A.riderZ;
    if (this.state === 'home') {
      if (dz < 0 && dz > -22) {
        this.state = 'run';
        this.setClip('run', 1, 0.15);
        this.shot('bark');
        A.emit('bark', this, { kind: 'yard' });
      } else this.yaw += wrap(yawTo(-this.side, 0) - this.yaw) * Math.min(1, dt * 2);
    } else if (this.state === 'run') {
      // Keep level with the rider along the fence, as fast as the dog can.
      const target = THREE.MathUtils.clamp(A.riderZ - 0.5, this.lo, this.hi);
      const d = target - this.z;
      const v = Math.min(Math.abs(d) * 4, 6.5);
      this.z += Math.sign(d) * v * dt;
      this.yaw = Math.abs(d) > 0.2 ? (d < 0 ? Math.PI : 0) : this.yaw;
      this.setClip(v > 2.6 ? 'run' : v > 0.4 ? 'trot' : 'idle', v > 2.6 ? v / 5.5 : Math.max(0.4, v / 1.9), 0.15);
      if (A.riderZ < this.lo - 4 || A.riderZ > this.hi + 30) {
        this.state = 'done';
        this.setClip('bark', 1, 0.2);
        this.yaw = yawTo(0, -1);
        A.emit('bark', this, { kind: 'yard' });
      }
    } else if (this.state === 'done' && this.t > (this._sat ?? (this._sat = this.t + 2.5))) {
      this.setClip('sit', 1, 0.4);
    }
    this.sync();
  }
}
