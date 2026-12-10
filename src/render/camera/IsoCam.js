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
const KNOCK_ZOOM = 0.85; // wipe-out: punch in this much (1.85x) on the wreck
const KNOCK_CENTRE = 1; // ... and bring it this far toward the centre of the view

export class IsoCam {
  constructor() {
    this.camera = new THREE.OrthographicCamera();
    this.camera.position.copy(OFFSET);
    this.camera.lookAt(0, 0, 0);
    this.look = new THREE.Vector3();
    this.side = 0; // delivery-side bias target (set by the director)
    this._bias = 0;
    this._knock = 0;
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
    this._knock = 0;
    this.update(0, rider);
  }

  update(realDt, rider, fx) {
    this._bias = damp(this._bias, this.side, BIAS_LAMBDA, realDt);
    // (the street runs diagonally across the screen: a narrow portrait view
    // can only lead by a share of its width)
    // Wipe-out: a quick punch-in centred on the wreck (fast in, eased out),
    // plus fx.isoPunch (a brief zoom pulse, 0..~0.1) for smaller hits.
    const down = !!rider?.down;
    this._knock = damp(this._knock, down ? 1 : 0, down ? 9 : 3, realDt);
    const k = this._knock;
    const fo = rider?.crashFx?.active ? rider.crashFx.focus : null;
    if (fo) (this._fo ??= new THREE.Vector3()).copy(fo);
    const fz = this._fo && k > 0.001 ? this._fo.z : rider ? rider.position.z : 0;
    const fx0 = this._fo && k > 0.001 ? this._fo.x : 0;
    const zoom = 1 + KNOCK_ZOOM * k + (typeof fx?.isoPunch === 'number' ? fx.isoPunch : 0);
    if (Math.abs(this.camera.zoom - zoom) > 1e-4) {
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
    }
    const lead = LEAD * Math.min(this.viewSize, this.viewWidth) * (1 - KNOCK_CENTRE * k);
    const z = (rider ? rider.position.z : 0) * (1 - k) + fz * k - lead;
    const x = this._bias * SIDE_SHIFT * (1 - k) + fx0 * k * KNOCK_CENTRE;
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
    out.height = this.viewSize / (this.camera.zoom || 1);
    out.quat.copy(this.camera.quaternion);
    return out;
  }
}
