// Small shared helpers for the street dressing (S1b).
import * as THREE from 'three';
import { paletteColor } from '../../../render/MaterialLibrary.js';

const Y = new THREE.Vector3(0, 1, 0);
const _t = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** out = base * T(x, y, z) * Ry(ry) * S(sx, sy, sz) */
export function local(out, base, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) {
  _q.setFromAxisAngle(Y, ry);
  _t.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  return out.multiplyMatrices(base, _t);
}

const colors = new Map();
/** Palette colour (cached, shared: never mutate). */
export const pc = (key) => {
  if (!colors.has(key)) colors.set(key, paletteColor(key));
  return colors.get(key);
};

/** A shared, cached lerp between two palette colours (t quantised to 1/8). */
const mixes = new Map();
export function mix(a, b, t) {
  const q = Math.round(t * 8) / 8;
  const k = `${a}|${b}|${q}`;
  if (!mixes.has(k)) mixes.set(k, new THREE.Color().lerpColors(pc(a), pc(b), q));
  return mixes.get(k);
}

/** Pick from a list with t in [0, 1). */
export const pick = (list, t) => list[Math.min(list.length - 1, Math.floor(t * list.length))];

/** Weighted pick from { key: weight } with t in [0, 1). */
export function pickW(weights, t) {
  let total = 0;
  for (const w of Object.values(weights)) total += Math.max(0, w);
  let x = t * total;
  let last = null;
  for (const [k, w] of Object.entries(weights)) {
    if (w <= 0) continue;
    last = k;
    if ((x -= w) < 0) return k;
  }
  return last;
}

/** Stateless hash of a few integers -> [0, 1). */
export function hash(...n) {
  let h = 2166136261;
  for (const v of n) h = Math.imul(h ^ (v | 0), 16777619) ^ (h >>> 13);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Interval helpers: is x outside every [a, b]? */
export const free = (x, list) => list.every(([a, b]) => x < a || x > b);
/** Does [a, b] overlap none of the intervals? */
export const clear = (a, b, list) => list.every(([c, d]) => b < c || a > d);
