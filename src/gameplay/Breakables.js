// Breakables: things a throw can break that stay broken for the shift.
// Today: windows. A delivery that ends `window` leaves a smashed pane — a
// dark jagged hole with a spider-web of cracks — on that house's window
// anchor (`lot.window`; the house itself is batched, so the pane is not a
// mesh we can touch: the damage is our own decal, one InstancedMesh = one
// draw call for every broken window), and emits `break` for audio.
//
// `lot.window` is the ground point under the feature window; the pane itself
// is the model's `window_pane` (`window_pane_2`) node, measured once per model
// and placed relative to that anchor (mirrored buildings included).
//
//   const b = new Breakables(root, bus)    // listens to `session:begin` and `delivery`
//   b.street = street                      // optional (session:begin supplies it)
//   b.reset()   b.dispose()
//
// Presentation only: the delivery has already been resolved by Throws.
import * as THREE from 'three';
import { assets as library } from '../assets/AssetLibrary.js';
import { EV } from '../core/events.js';
import { disposeObject3D } from '../engine/dispose.js';
import { features } from '../game/features.js';
import { hashRand } from '../core/Rng.js';
import { paletteColor } from '../render/MaterialLibrary.js';

const MAX = 16; // broken panes kept per shift (oldest reused)
const PANE_W = 1.0; // decal size (a window is ~0.9 x 1.5)
const PANE_H = 1.3;
const STANDOFF = 0.05; // m in front of the anchor, toward the road

const _m = new THREE.Matrix4();
const _box = new THREE.Box3();
const _c = new THREE.Vector3();
const _x = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);

export class Breakables {
  constructor(root, bus, { assets = library } = {}) {
    this.root = root;
    this.assets = assets;
    this._panes = new Map(); // model -> [{ anchor, porch, centre, size }]
    this.bus = bus;
    this.street = null;
    this.count = 0;
    this.next = 0;
    this.broken = new Set(); // lot ids
    this.texture = makePaneTexture();
    this.material = new THREE.MeshLambertMaterial({
      map: this.texture,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(PANE_W, PANE_H), this.material, MAX);
    this.mesh.name = 'b4_broken_panes';
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    root.add(this.mesh);
    this._offs = [
      bus.on(EV.SESSION_BEGIN, (e) => {
        if (e?.street) this.street = e.street;
      }),
      bus.on(EV.DELIVERY, (e) => {
        if (e?.result === 'window') this._break(e);
      }),
    ];
  }

  get enabled() {
    return features.breakables !== false;
  }

  _break(e) {
    if (!this.enabled) return;
    const lot = this.street?.lots?.find?.((l) => l.id === e.lotId) || null;
    const win = lot?.window || e.at;
    if (!win) return;
    if (lot && this.broken.has(lot.id)) return;
    if (lot) this.broken.add(lot.id);
    // Facing: the lot frame's +Z faces the road; else face across the street.
    if (lot?.group) {
      lot.group.updateWorldMatrix(true, false);
      lot.group.getWorldQuaternion(_q);
    } else {
      _q.setFromAxisAngle(Y, win.x > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
    _n.copy(Z).applyQuaternion(_q);
    const pane = lot ? this._paneFor(lot, _q) : null;
    let w = PANE_W;
    let h = PANE_H;
    if (pane) {
      // The pane's front face, from the window anchor (mirror-aware).
      _c.set(pane.m * (pane.centre.x - pane.anchor.x), pane.centre.y - pane.anchor.y, pane.centre.z + pane.size.z / 2 - pane.anchor.z);
      _p.copy(win).add(_c.applyQuaternion(_q)).addScaledVector(_n, STANDOFF * 0.4);
      w = Math.max(0.5, Math.min(2.4, pane.size.x * 0.95));
      h = Math.max(0.6, Math.min(2.2, pane.size.y * 0.95));
    } else {
      // No model data: a window of the usual size above the anchor.
      _p.copy(win).addScaledVector(_n, STANDOFF);
      _p.y += 1.7;
    }
    const seed = (lot?.id ?? this.next) * 1.37 + this.next * 0.11;
    // Every break looks a little different: rotate and mirror the decal.
    _r.setFromAxisAngle(Z, (hashRand(seed) - 0.5) * 0.12 + (hashRand(seed * 3.1) < 0.5 ? Math.PI : 0));
    _q.multiply(_r);
    const k = 0.9 + hashRand(seed * 5.7) * 0.1;
    _s.set((k * w * (hashRand(seed * 7.9) < 0.5 ? -1 : 1)) / PANE_W, (k * h) / PANE_H, 1);
    _m.compose(_p, _q, _s);
    const i = this.next;
    this.mesh.setMatrixAt(i, _m);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.next = (this.next + 1) % MAX;
    this.count = Math.min(MAX, this.count + 1);
    this.mesh.count = this.count;
    this.bus.emit(EV.BREAK, { kind: 'window', at: _p.clone(), lotId: lot?.id ?? e.lotId ?? null, normal: _n.clone() });
  }

  // The model's feature-window pane that belongs to this lot's window anchor.
  _paneFor(lot, q) {
    const model = lot.model;
    if (!model || !this.assets?.has?.(model)) return null;
    let list = this._panes.get(model);
    if (!list) {
      list = [];
      const inst = this.assets.instance(model);
      inst.updateMatrixWorld(true);
      const gb = inst.userData.gb || {};
      for (const k of ['', '_2']) {
        const node = gb.nodes?.[`window_pane${k}`];
        const anchor = gb.anchors?.[`window${k}`];
        if (!node || !anchor) continue;
        _box.setFromObject(node);
        if (_box.isEmpty()) continue;
        list.push({ anchor: anchor.clone(), porch: gb.anchors?.[`porch${k}`]?.clone() || null, centre: _box.getCenter(new THREE.Vector3()), size: _box.getSize(new THREE.Vector3()), m: 1 });
      }
      disposeObject3D(inst); // shared GLB resources are skipped
      this._panes.set(model, list);
    }
    if (!list.length) return null;
    // Which of the (up to two) windows, and is the building mirrored? Compare
    // the porch -> window offset along the frame's X with the model's.
    _x.copy(X).applyQuaternion(q);
    const wdx = lot.porch && lot.window ? _x.dot(_c.subVectors(lot.window, lot.porch)) : null;
    let best = list[0];
    let bestErr = Infinity;
    for (const e of list) {
      const ldx = e.porch ? e.anchor.x - e.porch.x : 0;
      if (wdx == null) break;
      for (const m of [1, -1]) {
        const err = Math.abs(m * ldx - wdx);
        if (err < bestErr) {
          bestErr = err;
          best = e;
          best.m = m;
        }
      }
    }
    return best;
  }

  reset() {
    this.count = 0;
    this.next = 0;
    this.mesh.count = 0;
    this.broken.clear();
  }

  dispose() {
    for (const off of this._offs) off();
    this._offs = [];
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

// A smashed pane, white on transparent: a dark jagged hole, the glass left
// in the frame around it, radial cracks and a spider-web ring. Colours from
// the palette (ink for the hole, glass.day for the glass, white for cracks).
function makePaneTexture() {
  const W = 256;
  const H = 332;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  const css = (k) => `#${paletteColor(k).getHexString()}`;
  const ink = css('ink');
  const glass = css('glass.day');
  const white = css('white');
  const cx = W * 0.52;
  const cy = H * 0.46;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Radial cracks to the frame.
  const rays = 13;
  const ends = [];
  g.strokeStyle = white;
  g.lineCap = 'round';
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
    let x = cx;
    let y = cy;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x, y);
    const len = 120 + rnd() * 120;
    const segs = 5;
    const pts = [];
    for (let s = 1; s <= segs; s++) {
      const r = (len * s) / segs;
      const aj = a + (rnd() - 0.5) * 0.22;
      x = cx + Math.cos(aj) * r;
      y = cy + Math.sin(aj) * r * 1.15;
      g.lineTo(x, y);
      pts.push([x, y]);
      g.lineWidth = Math.max(2.5, 5 - s * 0.5);
    }
    g.stroke();
    ends.push(pts);
  }
  // Spider-web rings between neighbouring rays.
  for (const ring of [1, 2, 3]) {
    g.lineWidth = 3.2 - ring * 0.5;
    g.beginPath();
    for (let i = 0; i <= rays; i++) {
      const p = ends[i % rays][Math.min(ring, ends[i % rays].length - 1)];
      if (i === 0) g.moveTo(p[0], p[1]);
      else if (rnd() < 0.8) g.lineTo(p[0], p[1]);
      else g.moveTo(p[0], p[1]);
    }
    g.stroke();
  }
  // The hole: jagged, dark, with a pale broken edge (glass seen edge-on).
  const hole = [];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = (i % 2 ? 34 : 68) + rnd() * 30;
    hole.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.2]);
  }
  g.beginPath();
  hole.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = white;
  g.fill();
  g.save();
  g.translate(cx, cy);
  g.scale(0.84, 0.84);
  g.translate(-cx, -cy);
  g.beginPath();
  hole.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = ink;
  g.fill();
  g.restore();
  // A few loose shards still hanging in the frame near the hole.
  g.fillStyle = glass;
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 70 + rnd() * 40;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 30, y + 16 + rnd() * 18);
    g.lineTo(x + (rnd() - 0.5) * 22, y - 10 - rnd() * 10);
    g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
