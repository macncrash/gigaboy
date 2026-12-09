// Classic isometric-style view: orthographic, looking down the street at an
// angle. Follows the rider DOWN the street (z) but not laterally (x): panning
// with the steering made world-fixed objects — including a delivery already
// in mid-air — appear to slide sideways, which read as the throw curving.
import * as THREE from 'three';

// The camera sits on the -X side, so the houses on +X (the delivery side on
// one-sided levels) face it; steeper than the original so real-height roofs on
// the near side do not hide the road.
const OFFSET = new THREE.Vector3(-16, 27, 16);
const VIEW_SIZE = 30; // world units that fit vertically, whatever the aspect

export class IsoCam {
  constructor() {
    this.camera = new THREE.OrthographicCamera();
    this.camera.position.copy(OFFSET);
    this.camera.lookAt(0, 0, 0);
  }

  resize(w, h) {
    const aspect = w / h;
    const c = this.camera;
    c.left = (-VIEW_SIZE * aspect) / 2;
    c.right = (VIEW_SIZE * aspect) / 2;
    c.top = VIEW_SIZE / 2;
    c.bottom = -VIEW_SIZE / 2;
    c.near = -80;
    c.far = 160;
    c.updateProjectionMatrix();
  }

  reset(rider) {
    this.update(0, rider);
  }

  update(realDt, rider, fx) {
    const z = rider ? rider.position.z : 0;
    const o = fx?.cameraOffset;
    this.camera.position.set(OFFSET.x + (o?.x || 0), OFFSET.y + (o?.y || 0), z + OFFSET.z + (o?.z || 0));
    this.camera.lookAt(o?.x || 0, o?.y || 0, z + (o?.z || 0));
  }
}
