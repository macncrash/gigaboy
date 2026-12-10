// CourierAnim: layered animation for the courier on top of the shared
// Animator (assets/Animator.js), with an upper-body mask so a throw or a
// celebration plays over the arms and torso while the legs keep pedalling.
//
// Layers, blended by weights this class owns (three's mixer averages
// overlapping actions by weight, so a layer replaces what is under it by
// taking weight away from it):
//   base   — a looping ride clip (pedal / coast / boost_tuck / ride_idle),
//            split into lower and upper halves that run in sync
//   upper  — one-shots on the upper body only (throw_L/R, celebrate)
//   full   — whole-body clips that take over (bump_hop, brace, wipeout, getup)
//   steer  — the additive steer poses (Animator.setAdditive)
// then procedural touches on the bones after the mixer: head / chest turns
// to look at the next porch or glance back after a miss.
import * as THREE from 'three';
import { Animator } from '../../assets/Animator.js';
import { damp } from '../../core/math.js';

const UPPER = new Set([
  'spine',
  'chest',
  'neck',
  'head',
  'shoulder_L',
  'upper_arm_L',
  'forearm_L',
  'hand_L',
  'shoulder_R',
  'upper_arm_R',
  'forearm_R',
  'hand_R',
]);
const boneOf = (track) => track.name.slice(0, track.name.lastIndexOf('.'));

export class CourierAnim {
  constructor(who, clips) {
    this.who = who;
    this.anim = new Animator(who, clips);
    this.mixer = this.anim.mixer;
    this._parts = new Map(); // `${name}|${part}` -> action
    this.base = null; // current base clip name
    this.baseW = new Map(); // base clip name -> weight 0..1
    this.upper = null; // { name, action, t, dur, fadeIn, fadeOut }
    this.full = null; // { name, action, t, dur, hold }
    this.upperW = 0;
    this.fullW = 0;
    this.bones = {};
    for (const n of ['hips', 'chest', 'neck', 'head', 'hand_L', 'hand_R', 'spine']) this.bones[n] = who.getObjectByName(n) || null;
    this.look = 0; // current head yaw (courier local, rad)
    this.twist = 0; // chest yaw
    this.lean = 0; // upper-body roll into a turn / sway (rad)
    this.pitch = 0; // upper-body pitch (+ = forward)
    this.nod = 0; // head pitch (+ = down)
    this._hipsLock = null; // { pos, quat } while a clip's root motion is replaced
  }

  /**
   * Replace a clip's own hips motion with its first frame (the Crash moves
   * the whole courier instead). name = clip name, or null to release.
   */
  lockHips(name) {
    this._hipsLock = null;
    if (!name || !this.bones.hips) return;
    const clip = this.anim.action(name)?.getClip();
    if (!clip) return;
    const hn = this.bones.hips.name;
    const lock = { pos: null, quat: null };
    for (const tr of clip.tracks) {
      if (tr.name === `${hn}.position`) lock.pos = new THREE.Vector3().fromArray(tr.values, 0);
      else if (tr.name === `${hn}.quaternion`) lock.quat = new THREE.Quaternion().fromArray(tr.values, 0);
    }
    if (lock.pos || lock.quat) this._hipsLock = lock;
  }

  has(name) {
    return this.anim.has(name);
  }

  // A clip restricted to 'upper' or 'lower' bones (or 'full').
  part(name, part) {
    const key = `${name}|${part}`;
    let a = this._parts.get(key);
    if (a !== undefined) return a;
    const src = this.anim.action(name)?.getClip();
    if (!src) {
      this._parts.set(key, null);
      return null;
    }
    const tracks = part === 'full' ? src.tracks : src.tracks.filter((t) => UPPER.has(boneOf(t)) === (part === 'upper'));
    a = this.mixer.clipAction(new THREE.AnimationClip(`${name}_${part}`, src.duration, tracks));
    a.setEffectiveWeight(0);
    a.play();
    this._parts.set(key, a);
    return a;
  }

  /** Switch the base loop (keeps lower/upper in sync; crossfades). */
  setBase(name, timeScale = 1) {
    if (!this.has(name)) name = 'pedal';
    if (this.base !== name) {
      const lo = this.part(name, 'lower');
      const up = this.part(name, 'upper');
      if (!this.baseW.has(name)) this.baseW.set(name, this.base ? 0 : 1);
      // Start the incoming loop where the outgoing one is, so feet don't skip.
      const prev = this.base ? this.part(this.base, 'lower') : null;
      const t = prev ? prev.time % (lo?.getClip().duration || 1) : 0;
      if (lo) lo.time = t;
      if (up) up.time = t;
      this.base = name;
    }
    for (const p of ['lower', 'upper']) {
      const a = this.part(name, p);
      if (a) a.timeScale = timeScale;
    }
  }

  /** Upper-body one-shot (throw, celebrate): the legs keep turning. */
  upperShot(name, { timeScale = 1, fadeIn = 0.05, fadeOut = 0.14 } = {}) {
    const a = this.part(name, 'upper');
    if (!a) return null;
    if (this.upper && this.upper.action !== a) this.upper.action.setEffectiveWeight(0);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.timeScale = timeScale;
    a.play();
    this.upper = { name, action: a, t: 0, dur: a.getClip().duration / timeScale, fadeIn, fadeOut };
    return a;
  }

  /** Whole-body clip that takes over (hold = keep it until cleared). */
  fullShot(name, { timeScale = 1, hold = false, loop = false, fade = 0.08 } = {}) {
    const a = this.part(name, 'full');
    if (!a) return null;
    if (this.full && this.full.action !== a) this.full.prev = this.full.action;
    a.reset();
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = true;
    a.timeScale = timeScale;
    a.play();
    this.full = { name, action: a, t: 0, dur: a.getClip().duration / timeScale, hold, fade, prev: this.full?.action || null };
    return a;
  }

  clearFull() {
    if (!this.full) return;
    this.full.hold = false;
    this.full.dur = Math.min(this.full.dur, this.full.t + this.full.fade);
  }

  get fullName() {
    return this.full?.name ?? null;
  }

  steer(weightR, weightL) {
    this.anim.setAdditive('steer_R_pose', weightR);
    this.anim.setAdditive('steer_L_pose', weightL);
  }

  /**
   * look: wanted head yaw (rad, + = toward the courier's left/+x local);
   * twist: chest yaw; lean: upper-body roll (+ = toward the courier's left);
   * pitch: upper-body forward pitch; nod: head pitch. All procedural, on top
   * of the clips, faded out while a full-body clip plays.
   */
  update(dt, { look = 0, twist = 0, lean = 0, pitch = 0, nod = 0 } = {}) {
    // ---- weights ----
    const up = this.upper;
    let upTarget = 0;
    if (up) {
      up.t += dt;
      upTarget = up.t < up.dur - up.fadeOut ? 1 : 0;
      this.upperW = upTarget ? Math.min(1, this.upperW + dt / up.fadeIn) : Math.max(0, this.upperW - dt / up.fadeOut);
      up.action.setEffectiveWeight(this.upperW);
      if (!upTarget && this.upperW <= 0) {
        up.action.setEffectiveWeight(0);
        this.upper = null;
      }
    }
    const fu = this.full;
    if (fu) {
      fu.t += dt;
      const on = fu.hold || fu.t < fu.dur - fu.fade;
      this.fullW = on ? Math.min(1, this.fullW + dt / fu.fade) : Math.max(0, this.fullW - dt / Math.max(fu.fade, 0.12));
      if (fu.prev) {
        // A full clip replacing another: hand the weight straight over.
        fu.prev.setEffectiveWeight(0);
        fu.prev = null;
      }
      fu.action.setEffectiveWeight(this.fullW);
      if (!on && this.fullW <= 0) {
        fu.action.setEffectiveWeight(0);
        this.full = null;
      }
    }
    const fullW = this.full ? this.fullW : 0;
    for (const [name, w0] of this.baseW) {
      const w = name === this.base ? Math.min(1, w0 + dt / 0.18) : Math.max(0, w0 - dt / 0.18);
      this.baseW.set(name, w);
      const lo = this.part(name, 'lower');
      const upA = this.part(name, 'upper');
      lo?.setEffectiveWeight(w * (1 - fullW));
      upA?.setEffectiveWeight(w * (1 - fullW) * (1 - (this.upper ? this.upperW : 0)));
    }
    this.anim.update(dt);
    const hl = this._hipsLock;
    if (hl && this.bones.hips) {
      if (hl.pos) this.bones.hips.position.copy(hl.pos);
      if (hl.quat) this.bones.hips.quaternion.copy(hl.quat);
    }

    // ---- procedural look / body language ----
    this.look = damp(this.look, look, 9, dt);
    this.twist = damp(this.twist, twist, 7, dt);
    this.lean = damp(this.lean, lean, 10, dt);
    this.pitch = damp(this.pitch, pitch, 10, dt);
    this.nod = damp(this.nod, nod, 10, dt);
    const { head, neck, chest, spine } = this.bones;
    const free = 1 - fullW;
    // Bone axes (Blender bones, Y along the bone): local Y = twist about the
    // spine, Z = roll sideways, X = pitch.
    if (head) {
      head.rotateY(this.look * 0.6 * free);
      if (this.nod) head.rotateX(this.nod * free);
    }
    if (neck) neck.rotateY(this.look * 0.4 * free);
    if (chest) {
      chest.rotateY(this.twist * free);
      if (this.lean) chest.rotateZ(this.lean * 0.55 * free);
      if (this.pitch) chest.rotateX(this.pitch * 0.5 * free);
    }
    if (spine) {
      if (this.lean) spine.rotateZ(this.lean * 0.45 * free);
      if (this.pitch) spine.rotateX(this.pitch * 0.5 * free);
    }
  }

  /** Hand bone world position. side: +1 = the courier's right hand. */
  hand(side, out) {
    const b = side > 0 ? this.bones.hand_R : this.bones.hand_L;
    if (!b) return null;
    return b.getWorldPosition(out);
  }

  dispose() {
    this.anim.dispose();
    this._parts.clear();
  }
}
