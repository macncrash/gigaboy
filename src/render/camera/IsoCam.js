// Classic isometric-style view: orthographic, looking down the street at an
// angle. Follows the rider DOWN the street (z) but not laterally (x): panning
// with the steering made world-fixed objects — including a delivery already
// in mid-air — appear to slide sideways, which read as the throw curving.
//
// Tuned for real-scale houses: the view leads the rider down the street (more
// of what is coming, less of what has passed) and, on one-sided levels, sits
// a little toward the delivery side so its porches and both kerbs are in
// frame. Portrait screens widen the view so the street still fits across.
// Near-side roofs that hide near-side porches are handled by the occluder
// cut-out (Occlusion.js), not by the framing.
import * as THREE from 'three';
import { damp } from '../../core/math.js';

// The camera sits on the -X side, so the houses on +X (the delivery side on
// one-sided levels) face it; steep enough that real-height roofs on the near
// side do not hide the road.
const OFFSET = new THREE.Vector3(-16, 27, 16);
const VIEW_SIZE = 27; // world units that fit vertically on a landscape screen
const MIN_VIEW_WIDTH = 21; // portrait: at least this much street across
const MAX_VIEW_SIZE = 44;
const LEAD = 0.34; // look this far ahead of the rider (down the street), x the view size:
// the rider sits in the lower part of the view with the road ahead above
const SIDE_SHIFT = 1.6; // toward the delivery side on one-sided levels
const BIAS_LAMBDA = 2;

export class IsoCam {
  constructor() {
    this.camera = new THREE.OrthographicCamera();
    this.camera.position.copy(OFFSET);
    this.camera.lookAt(0, 0, 0);
    this.look = new THREE.Vector3();
    this.side = 0; // delivery-side bias target (set by the director)
    this._bias = 0;
    this.viewSize = VIEW_SIZE;
    this.viewWidth = VIEW_SIZE * (16 / 9);
  }

  resize(w, h) {
    const aspect = w / h;
    const c = this.camera;
    this.viewSize = Math.min(MAX_VIEW_SIZE, Math.max(VIEW_SIZE, MIN_VIEW_WIDTH / aspect));
    const v = this.viewSize;
    this.viewWidth = v * aspect;
    c.left = (-v * aspect) / 2;
    c.right = (v * aspect) / 2;
    c.top = v / 2;
    c.bottom = -v / 2;
    c.near = -80;
    c.far = 160;
    c.updateProjectionMatrix();
  }

  reset(rider) {
    this._bias = this.side;
    this.update(0, rider);
  }

  update(realDt, rider, fx) {
    this._bias = damp(this._bias, this.side, BIAS_LAMBDA, realDt);
    // (the street runs diagonally across the screen: a narrow portrait view
    // can only lead by a share of its width)
    const z = (rider ? rider.position.z : 0) - LEAD * Math.min(this.viewSize, this.viewWidth);
    const x = this._bias * SIDE_SHIFT;
    const o = fx?.cameraOffset;
    const ox = o?.x || 0;
    const oy = o?.y || 0;
    const oz = o?.z || 0;
    this.look.set(x + ox, oy, z + oz);
    this.camera.position.set(x + OFFSET.x + ox, OFFSET.y + oy, z + OFFSET.z + oz);
    this.camera.lookAt(this.look);
  }

  /** Blend pose stand-in: a far, narrow perspective that frames like this view. */
  pose(out, dist = 60) {
    out.look.copy(this.look);
    out.dist = dist;
    out.height = this.viewSize;
    out.quat.copy(this.camera.quaternion);
    return out;
  }
}
