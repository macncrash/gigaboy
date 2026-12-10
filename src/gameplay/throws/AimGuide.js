// AimGuide: the dotted arc from the rider's hand to where a throw released
// now would come down, and the landing marker lying on whatever surface is
// there (road, kerb-level ground, a porch deck at its own height).
//
// It shows the true physics of the current lob (ballistics.js) — no snapping.
// The marker's look says what the landing would be: white = nothing, green =
// a delivery (it grows a little and bounces), red = a window.
import * as THREE from 'three';
import { paletteColor } from '../../render/MaterialLibrary.js';
import { MERGE_T, RELEASE_T } from './ballistics.js';

const DOTS = 26;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

/** The visible path: the committed trajectory, eased in from the hand. */
export function visualAt(traj, hand, handOffset, t, out) {
  traj.at(t, out);
  if (hand) {
    const k = THREE.MathUtils.clamp((t - RELEASE_T) / MERGE_T, 0, 1);
    const w = 1 - k * k * (3 - 2 * k);
    out.addScaledVector(handOffset, w);
  }
  return out;
}

export class AimGuide {
  constructor(scene) {
    this.scene = scene;
    this.colors = {
      none: paletteColor('white'),
      good: paletteColor('emit.led_green'),
      bad: paletteColor('hazard.red'),
    };
    this.group = new THREE.Group();
    this.group.name = 'r4_aim';
    scene.add(this.group);

    // Arc: small balls, one draw call.
    this.dots = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.055, 1),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false }),
      DOTS
    );
    this.dots.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(DOTS * 3), 3);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 22;
    this.group.add(this.dots);

    // Landing marker: a ring, a centre dot and a soft dark halo so it reads on
    // pale concrete as well as dark asphalt. Lies flat; polygon offset keeps
    // it off the surface it rests on.
    const flat = (geo, color, opacity, order) => {
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -6,
          toneMapped: false,
          fog: false,
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = order;
      return m;
    };
    this.marker = new THREE.Group();
    this.halo = flat(new THREE.RingGeometry(0.2, 0.5, 40), paletteColor('ink'), 0.28, 21);
    this.ring = flat(new THREE.RingGeometry(0.3, 0.4, 40), this.colors.none, 0.95, 23);
    this.dot = flat(new THREE.CircleGeometry(0.085, 20), this.colors.none, 0.95, 23);
    this.marker.add(this.halo, this.ring, this.dot);
    this.group.add(this.marker);
    this.group.visible = false;
    this._pop = 0;
    this._was = 'miss';
  }

  /** The marker's world position (read by the camera's occlusion cut-out). */
  get position() {
    return this.marker.position;
  }

  get visible() {
    return this.group.visible;
  }

  hide() {
    this.group.visible = false;
  }

  /**
   * traj: the trajectory a throw now would take; hand / handOffset: where the
   * item would leave the hand; hit: solveLanding result; result: 'perfect' |
   * 'bonus' | 'window' | 'miss'; strength 0..1: how prominent the arc is.
   */
  show(dt, traj, hand, handOffset, hit, result, strength, time) {
    this.group.visible = true;
    const good = result === 'perfect' || result === 'bonus';
    const bad = result === 'window';
    const col = good ? this.colors.good : bad ? this.colors.bad : this.colors.none;
    if (good && this._was !== result) this._pop = 1;
    this._was = result;
    this._pop = Math.max(0, this._pop - dt * 4);

    // Marker on the surface.
    this.marker.position.set(hit.point.x, hit.surfaceY + 0.01, hit.point.z);
    const s = (good ? 1.25 : 1) * (1 + 0.35 * Math.sin(this._pop * Math.PI)) * (1 + 0.04 * Math.sin(time * 7));
    this.marker.scale.setScalar(s);
    this.ring.material.color.copy(col);
    this.dot.material.color.copy(col);
    this.ring.material.opacity = good ? 1 : 0.55 + 0.4 * strength;
    this.dot.material.opacity = this.ring.material.opacity;

    // Arc dots, evenly spaced in time from the release to the landing; the
    // first few (still in the hand's swing) start small.
    const t0 = RELEASE_T * 0.6;
    const t1 = hit.t;
    const n = DOTS;
    for (let i = 0; i < n; i++) {
      const t = t0 + ((t1 - t0) * (i + 0.5)) / n;
      visualAt(traj, hand, handOffset, t, _p);
      const near = THREE.MathUtils.clamp(i / 4, 0.35, 1);
      const end = i >= n - 2 ? 0.75 : 1;
      _s.setScalar(near * end * (0.75 + 0.35 * strength));
      _m.compose(_p, _q, _s);
      this.dots.setMatrixAt(i, _m);
      _c.copy(col).lerp(this.colors.none, good ? 0.25 : 0);
      this.dots.setColorAt(i, _c);
    }
    this.dots.instanceMatrix.needsUpdate = true;
    this.dots.instanceColor.needsUpdate = true;
    this.dots.material.opacity = 0.35 + 0.6 * strength;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.dots.dispose();
  }
}
