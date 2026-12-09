// Perspective chase view, low behind the bike. First working version: a
// damped follow; later packages add FOV kick, lean roll and occluder fade.
import * as THREE from 'three';
import { damp } from '../../core/math.js';

const POS_LAMBDA = 8;
const LOOK_LAMBDA = 10;

export class ChaseCam {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 220);
    this._look = new THREE.Vector3();
    this._pos = new THREE.Vector3();
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _targets(rider) {
    const p = rider ? rider.position : new THREE.Vector3();
    return {
      pos: new THREE.Vector3(0.55 * p.x, p.y + 2.6, p.z + 5.8),
      look: new THREE.Vector3(0.7 * p.x, 1.2, p.z - 9),
    };
  }

  reset(rider) {
    const t = this._targets(rider);
    this._pos.copy(t.pos);
    this._look.copy(t.look);
    this.camera.position.copy(this._pos);
    this.camera.lookAt(this._look);
  }

  update(realDt, rider, fx) {
    const t = this._targets(rider);
    const p = this._pos;
    p.x = damp(p.x, t.pos.x, POS_LAMBDA, realDt);
    p.y = damp(p.y, t.pos.y, POS_LAMBDA, realDt);
    // Track z tightly so the rider doesn't drift in frame at speed.
    p.z = damp(p.z, t.pos.z, POS_LAMBDA * 3, realDt);
    this._look.x = damp(this._look.x, t.look.x, LOOK_LAMBDA, realDt);
    this._look.y = t.look.y;
    this._look.z = damp(this._look.z, t.look.z, LOOK_LAMBDA * 3, realDt);
    const o = fx?.cameraOffset;
    this.camera.position.set(p.x + (o?.x || 0), p.y + (o?.y || 0), p.z + (o?.z || 0));
    this.camera.lookAt(this._look);
  }
}
