// Scenery: what dresses a lot — fences, street trees, driveways, the far row —
// and streetlights. Everything here lives and dies with the lot it belongs to.
import * as THREE from 'three';
import { KERB_H, STREETLIGHT_X } from '../layout.js';
import { disposeObject3D } from '../../engine/dispose.js';
import { paletteColor } from '../../render/MaterialLibrary.js';

// Siding + trim pairs and roof colours that sit well together (palette keys).
export const SCHEMES = [
  ['siding.sage', 'trim.white'], ['siding.butter', 'trim.white'], ['siding.sky', 'trim.cream'], ['siding.coral', 'trim.white'],
  ['siding.lavender', 'trim.cream'], ['siding.mint', 'trim.forest'], ['siding.cream', 'trim.navy'], ['siding.teal', 'trim.cream'],
  ['siding.barn', 'trim.white'], ['siding.mustard', 'trim.forest'],
];
export const ROOFS = ['roof.brown', 'roof.charcoal', 'roof.slate', 'roof.moss', 'roof.terracotta', 'roof.charcoal', 'roof.brown'];
export const pick = (list, t) => list[Math.min(list.length - 1, Math.floor(t * list.length))];

// Shared flat slabs (driveways). Flagged so lot disposal leaves them alone.
let slab = null;
function drivewaySlab() {
  if (!slab) {
    const geometry = new THREE.BoxGeometry(1, 0.03, 1);
    const material = new THREE.MeshStandardMaterial({ color: paletteColor('concrete.driveway'), roughness: 0.95 });
    geometry.userData.gbShared = true;
    material.userData.gbShared = true;
    slab = { geometry, material };
  }
  const m = new THREE.Mesh(slab.geometry, slab.material);
  m.receiveShadow = true;
  return m;
}

// Warm lit window glass for evening and night moods (shared).
let lit = null;
export function litGlass() {
  if (!lit) {
    lit = new THREE.MeshStandardMaterial({ color: '#2a2418', emissive: paletteColor('glass.lit'), emissiveIntensity: 1.6, roughness: 0.4 });
    lit.userData.gbShared = true;
  }
  return lit;
}

export class Scenery {
  constructor(root, assets) {
    this.root = root;
    this.assets = assets;
  }

  // Placeholder houses: a tree + bush as children of the lot's house group
  // (they share its jitter and rotation). `wallX` is the street-facing wall's
  // local x.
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

  // Model houses (house-local frame: +Z faces the street, the lot spans
  // x in [-7.5, 7.5], origin on the lot line). Children are added to `house`.
  // Returns { near }: a group of close-up detail the lot hides when far away.
  dressHouse(house, r, { trim, index = 0 } = {}) {
    const A = this.assets;
    const an = house.userData.gb.anchors;
    const near = new THREE.Group();
    near.name = 'near';
    house.add(near);
    const add = (parent, name, x, z, opts = {}) => {
      if (!A.has(name)) return null;
      const o = A.instance(name, opts);
      o.position.set(x, 0, z);
      if (opts.rotY != null) o.rotation.y = opts.rotY;
      if (opts.scale) o.scale.setScalar(opts.scale);
      parent.add(o);
      return o;
    };
    // Driveway from the kerb past the side of the house.
    if (an.driveway) {
      const d = drivewaySlab();
      d.scale.set(2.8, 1, 13.8);
      d.position.set(an.driveway.x, 0.02, 1.8 - 13.8 / 2);
      house.add(d);
    }
    // Picket fence along the lot line, open at the front walk and the driveway.
    if (index % 3 !== 1) for (const x of [-6, -4, 0, 6]) add(near, 'prop_fence_picket_2m', x, 0);
    // A street tree in the park strip on every other lot boundary.
    if (index % 2 === 0) add(house, 'tree_oak_a', -7.5, 1.4, { rotY: r(22) * 6.28, scale: 0.8 + r(23) * 0.3 });
    // Depth: back-yard trees and a second row of houses, always low detail.
    for (let k = 0; k < 2; k++) {
      add(house, 'tree_oak_a', -6 + r(24 + k) * 12, -16 - r(26 + k) * 8, { rotY: r(28 + k) * 6.28, scale: 0.9 + r(30 + k) * 0.5, lod: 1 });
    }
    const far = A.list('house_');
    if (far.length) {
      const [A2, B2] = pick(SCHEMES, r(33));
      add(house, pick(far, r(34)), 0, -30, { paint: { A: A2, B: B2, C: pick(ROOFS, r(35)) }, lod: 1 });
    }
    add(house, 'tree_oak_a', -7 + r(36) * 3, -46 - r(37) * 10, { rotY: r(38) * 6.28, scale: 1.2 + r(39) * 0.6, lod: 1 });
    void trim;
    return { near };
  }

  // A streetlight in the park strip, alternating sides down the street, so the
  // road is lit at dusk without spawning real (expensive) lights. `index` is
  // the running lot index: odd for side -1 (processed first) and even for
  // side +1, so the reachable remainders are 3 (left) and 2 (right).
  rowLight(side, z, index) {
    if (index % 4 !== (side > 0 ? 2 : 3)) return null;
    const light = this.assets.instance('prop_streetlight');
    light.position.set(side * STREETLIGHT_X, KERB_H, z - 7.5);
    // arm reaches over the road: the model's arm runs along +Z, the placeholder's along -X
    light.rotation.y = light.userData.gb.placeholder ? (side > 0 ? 0 : Math.PI) : -side * Math.PI / 2;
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
