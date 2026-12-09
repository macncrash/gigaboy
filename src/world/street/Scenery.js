// Scenery: yard dressing (a tree + a bush per lot) and streetlights. Lives and
// dies with the lot it belongs to.
import { STREETLIGHT_X } from '../layout.js';
import { disposeObject3D } from '../../engine/dispose.js';

export class Scenery {
  constructor(root, assets) {
    this.root = root;
    this.assets = assets;
  }

  // Tree + bush as children of the lot's house group (they share its jitter
  // and rotation). `wallX` is the street-facing wall's local x.
  dressLot(group, side, r, wallX) {
    // A tree on the front lawn, jittered (mix of pine + deciduous).
    const pine = r(18) < 0.4;
    const tree = this.assets.instance(pine ? 'tree_pine_a' : 'tree_oak_a', { seed: r(19) * 997 });
    tree.position.set(-side * (1.2 + r(9) * 1.0), 0, -3.2 + r(10) * 1.4);
    tree.scale.setScalar(0.85 + r(13) * 0.4);
    group.add(tree);
    // A hedge/bush tucked against the wall.
    const bush = this.assets.instance('prop_bush_a');
    bush.position.set(-side * (wallX - 0.2), 0, -1.3 + r(20) * 2.0);
    bush.scale.setScalar(0.8 + r(21) * 0.5);
    group.add(bush);
  }

  // A streetlight on the sidewalk, alternating sides down the street, so the
  // road is lit at dusk without spawning real (expensive) lights. `index` is
  // the running lot index: odd for side -1 (processed first) and even for
  // side +1, so the reachable remainders are 3 (left) and 2 (right).
  rowLight(side, z, index) {
    if (index % 4 !== (side > 0 ? 2 : 3)) return null;
    const light = this.assets.instance('prop_streetlight');
    light.position.set(side * STREETLIGHT_X, 0, z);
    light.rotation.y = side > 0 ? 0 : Math.PI; // arm reaches over the road
    this.root.add(light);
    return light;
  }

  // Scenery objects are owned by their lot (Lots releases them on cull/reset),
  // so there is nothing extra to clear here.
  reset() {}

  dispose() {}

  release(obj) {
    if (!obj) return;
    this.root.remove(obj);
    disposeObject3D(obj);
  }
}
