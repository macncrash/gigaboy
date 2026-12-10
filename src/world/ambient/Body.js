// Bodies: pooled skinned characters for the neighbourhood (residents,
// customers, Karen, the dog, the kid), each drawn in ONE draw call.
//
// A character GLB arrives as four skinned primitives (M_Base, M_Cloth, M_Trim,
// M_Skin) = four draw calls a person. Here the primitives are merged once per
// model into one geometry (shared index/position/normal/skin attributes,
// flagged gbShared) and every body gets its own small colour attribute with
// its paint baked in (vertex colour x slot colour, exactly what the library
// materials compute), drawn with one shared vertex-coloured material.
// People cast no shadow map (that would double their calls); Shadows.js
// gives them a contact blob instead.
//
// Bodies are never disposed: they live in a module-level pool, keyed by
// model, and are reused shift after shift, so GPU memory stays flat (the
// smoke leak gate) and nothing is re-uploaded on reuse but the colours.
//
//   const b = bodies.get(assets, 'char_ped_a', look)   // null when the model is missing
//   b.obj (Group: position/rotation it), b.play('walk', { timeScale }), b.oneShot('wave'),
//   b.tick(dt), b.ground('walk') m/s at timeScale 1, b.bone('hand_R')
//   bodies.put(b)
import * as THREE from 'three';
import { Animator } from '../../assets/Animator.js';
import { materials, paletteColor } from '../../render/MaterialLibrary.js';

// Ground speeds of the library clips on the 0.95 m-hip adult rig (B2-notes).
// Measured in the engine (b2:slide: a planted ankle's drift against the root),
// a few per cent under B1's figures; the 1.25 m kid's stride is shorter still.
const GROUND = { walk: 1.17, jog: 2.16, run: 3.8, drag_bin: 0.835 };
const KID_K = { walk: 0.88, jog: 0.92, run: 0.98 };
// The dog's own rig: speed x timeScale, no hip scaling.
const DOG_GROUND = { trot: 1.9, run: 5.5 };
const ADULT_HIP = 0.95;
const SLOT = { A: 1, B: 2, skin: 3 };
const UPPER = new Set(['spine', 'chest', 'neck', 'head', 'upper_arm_L', 'forearm_L', 'hand_L', 'upper_arm_R', 'forearm_R', 'hand_R']);
// Hip heights (gb_hip_height) for speed planning before a body exists.
const HIP = { char_ped_a: 0.858, char_ped_b: 0.84, char_ped_c: 0.88, char_kid_a: 0.626, char_jogger: 0.92, char_karen: 0.895 };

/** Ground speed (m/s) of `clip` for `model` at `scale` and timeScale 1 (no body needed). */
export function groundSpeed(model, clip, scale = 1) {
  if (model === 'char_dog') return DOG_GROUND[clip] ?? 0;
  const kid = model === 'char_kid_a' ? (KID_K[clip] ?? 1) : 1;
  return ((GROUND[clip] ?? 0) * kid * (HIP[model] ?? 0.9) * scale) / ADULT_HIP;
}

let sharedMat = null;
function material() {
  if (!sharedMat) {
    sharedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0, envMapIntensity: 0.35 });
    sharedMat.name = 'gb_people';
    sharedMat.userData.gbShared = true;
  }
  return sharedMat;
}

// Float copy of any (possibly quantised / normalised) attribute.
function floats(attr, size = attr.itemSize) {
  const out = new Float32Array(attr.count * size);
  const v = new THREE.Vector4();
  for (let i = 0; i < attr.count; i++) {
    v.fromBufferAttribute(attr, i);
    out[i * size] = v.x;
    if (size > 1) out[i * size + 1] = v.y;
    if (size > 2) out[i * size + 2] = v.z;
    if (size > 3) out[i * size + 3] = v.w;
  }
  return out;
}

const bases = new Map(); // model -> { index, attrs, base: Float32Array rgb, slot: Uint8Array, count } | null

// Merge a fresh instance's skinned primitives (they share one skin).
function baseOf(model, list) {
  if (bases.has(model)) return bases.get(model);
  let n = 0;
  let ni = 0;
  for (const m of list) {
    n += m.geometry.attributes.position.count;
    ni += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
  }
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  const base = new Float32Array(n * 3).fill(1);
  const slot = new Uint8Array(n);
  const idx = new Uint32Array(ni);
  let vo = 0;
  let io = 0;
  for (const m of list) {
    const g = m.geometry;
    const c = g.attributes.position.count;
    pos.set(floats(g.attributes.position, 3), vo * 3);
    if (g.attributes.normal) nor.set(floats(g.attributes.normal, 3), vo * 3);
    const J = g.attributes.skinIndex;
    for (let i = 0; i < c; i++) for (let k = 0; k < 4; k++) si[(vo + i) * 4 + k] = J.getComponent(i, k);
    sw.set(floats(g.attributes.skinWeight, 4), vo * 4);
    if (g.attributes.color) base.set(floats(g.attributes.color, 3), vo * 3);
    slot.fill(SLOT[materials.slotOf(m.userData.gbMat)] ?? 0, vo, vo + c);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
    else for (let i = 0; i < c; i++) idx[io + i] = vo + i;
    io += g.index ? g.index.count : c;
    vo += c;
  }
  const rec = {
    index: new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(idx) : idx, 1),
    attrs: {
      position: new THREE.BufferAttribute(pos, 3),
      normal: new THREE.BufferAttribute(nor, 3),
      skinIndex: new THREE.BufferAttribute(si, 4),
      skinWeight: new THREE.BufferAttribute(sw, 4),
    },
    base,
    slot,
    count: n,
  };
  bases.set(model, rec);
  return rec;
}

const _c = [new THREE.Color(1, 1, 1), new THREE.Color(), new THREE.Color(), new THREE.Color()];
const colorOf = (k, out) => (k == null ? out.setRGB(1, 1, 1) : out.copy(paletteColor(k)));

export class Body {
  constructor(assets, model) {
    this.model = model;
    this.dog = model === 'char_dog';
    const inst = assets.instance(model);
    this.obj = new THREE.Group();
    this.obj.name = `b2_${model}`;
    this.obj.add(inst);
    this.inst = inst;
    this.placeholder = !!inst.userData?.gb?.placeholder;
    this.mesh = null;
    this.anim = null;
    this.look = null;
    this.hip = ADULT_HIP;
    this.selfTick = false; // a hazard ticks this body itself
    this.frozen = false;
    this.owner = null;
    const list = [];
    inst.traverse((o) => {
      if (o.isSkinnedMesh) list.push(o);
    });
    if (list.length) {
      const rec = baseOf(model, list);
      const host = list[0];
      const g = new THREE.BufferGeometry();
      g.setIndex(rec.index);
      for (const [k, a] of Object.entries(rec.attrs)) g.setAttribute(k, a);
      this.colors = new THREE.BufferAttribute(new Float32Array(rec.count * 3), 3);
      g.setAttribute('color', this.colors);
      g.userData.gbShared = true; // pool-owned: never disposed by a hazard's cull
      this.rec = rec;
      host.geometry = g;
      host.material = material();
      host.castShadow = false;
      host.receiveShadow = true;
      host.frustumCulled = true;
      // Skinned bounds would be recomputed from the bones; a fixed sphere is enough.
      const h = this.dog ? 0.45 : 0.9;
      host.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h, 0), this.dog ? 0.9 : 1.15);
      g.boundingSphere = host.boundingSphere.clone();
      for (let i = 1; i < list.length; i++) list[i].removeFromParent();
      this.mesh = host;
      const clips = this.dog ? assets.clips(model) : [...assets.clips('anim_npc'), ...assets.clips(model)];
      this.anim = new Animator(inst, clips);
      const hips = inst.getObjectByName('hips');
      if (hips) {
        this.hip = hips.position.y;
        HIP[model] = this.hip;
      }
    } else {
      inst.traverse((o) => {
        if (o.isMesh) o.castShadow = false;
      });
    }
    this._bones = new Map();
  }

  /** look = { A, B, skin } palette keys (any may be missing). */
  setLook(look = {}) {
    this.look = look;
    if (!this.rec) return;
    colorOf(look.A, _c[1]);
    colorOf(look.B, _c[2]);
    colorOf(look.skin, _c[3]);
    const { base, slot, count } = this.rec;
    const out = this.colors.array;
    for (let i = 0; i < count; i++) {
      const c = _c[slot[i]];
      out[i * 3] = base[i * 3] * c.r;
      out[i * 3 + 1] = base[i * 3 + 1] * c.g;
      out[i * 3 + 2] = base[i * 3 + 2] * c.b;
    }
    this.colors.needsUpdate = true;
  }

  has(clip) {
    return !!this.anim?.has(clip);
  }

  /** Root speed (m/s) at timeScale 1 for a locomotion clip, so feet do not slide. */
  ground(clip) {
    if (this.dog) return (DOG_GROUND[clip] ?? 0) * this.obj.scale.y;
    const kid = this.model === 'char_kid_a' ? (KID_K[clip] ?? 1) : 1;
    return ((GROUND[clip] ?? 0) * kid * this.hip * this.obj.scale.y) / ADULT_HIP;
  }

  /** timeScale that makes `clip` cover `speed` m/s on the ground. */
  rate(clip, speed) {
    const g = this.ground(clip);
    return g > 0 ? speed / g : 1;
  }

  play(name, opts) {
    return this.anim?.play(name, opts) ?? null;
  }

  oneShot(name, opts) {
    return this.anim?.oneShot(name, opts) ?? null;
  }

  get clip() {
    return this.anim?.current?.getClip().name ?? null;
  }

  tick(dt) {
    if (this.anim && !this.frozen) this.anim.update(dt);
  }

  /**
   * Walk while holding something: the walk's legs and hips under the last
   * frame of `catch` on the arms, chest and head (split clips, made once per body).
   */
  carryWalk(ts = 1) {
    const A = this.anim;
    if (!A || !A.has('walk') || !A.has('catch')) return this.play('walk', { timeScale: ts });
    if (!A.has('walk__lower')) {
      const split = (clip, keep, name) => {
        const c = clip.clone();
        c.name = name;
        c.tracks = c.tracks.filter((t) => keep(t.name.slice(0, t.name.lastIndexOf('.'))));
        A.clips.set(name, c);
      };
      split(A.clips.get('walk'), (b) => !UPPER.has(b), 'walk__lower');
      split(A.clips.get('catch'), (b) => UPPER.has(b), 'catch__upper');
    }
    const a = A.play('walk__lower', { fade: 0.25, timeScale: ts });
    const up = A.action('catch__upper');
    if (up && !up.isRunning()) {
      up.reset();
      up.setLoop(THREE.LoopOnce, 1);
      up.clampWhenFinished = true;
      up.time = up.getClip().duration;
      up.play();
    }
    return a;
  }

  bone(name) {
    if (!this._bones.has(name)) this._bones.set(name, this.inst.getObjectByName(name) || null);
    return this._bones.get(name);
  }

  _clear() {
    if (this.anim) {
      this.anim.mixer.stopAllAction();
      this.anim.current = null;
    }
    this.obj.removeFromParent();
    this.obj.position.set(0, 0, 0);
    this.obj.rotation.set(0, 0, 0);
    this.obj.scale.set(1, 1, 1);
    this.obj.visible = true;
    for (const c of [...this.obj.children]) if (c !== this.inst) this.obj.remove(c);
    this.selfTick = false;
    this.frozen = false;
    this.owner = null;
  }
}

const free = new Map(); // model -> Body[]
const live = new Set();

export const bodies = {
  live,

  /** A pooled body for `model` (null when it cannot be built). */
  get(assets, model, look) {
    let b = free.get(model)?.pop();
    if (!b) {
      try {
        b = new Body(assets, model);
      } catch {
        return null;
      }
    }
    if (look) b.setLook(look);
    live.add(b);
    return b;
  },

  put(b) {
    if (!b || !live.has(b)) return;
    live.delete(b);
    b._clear();
    (free.get(b.model) ?? free.set(b.model, []).get(b.model)).push(b);
  },

  /** Return bodies whose owner dropped them from the scene (a culled hazard). */
  sweep() {
    for (const b of live) {
      if (!b.selfTick) continue;
      let o = b.obj;
      while (o.parent) o = o.parent;
      if (!o.isScene) bodies.put(b);
    }
  },

  /** Is `model` a real skinned GLB (not a placeholder)? */
  real(assets, model) {
    return !!assets?.has?.(model);
  },
};
