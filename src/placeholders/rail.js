// Railroad crossing placeholders: rails + ties, crossing signal with drop
// boom, and a train car.
import * as THREE from 'three';

// Two steel rails + ties spanning the road and shoulders (origin on the
// centreline of the track).
function railCrossing() {
  const g = new THREE.Group();
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa0aa, metalness: 0.7, roughness: 0.4 });
  for (const dz of [-0.55, 0.55]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(22, 0.08, 0.1), railMat);
    rail.position.set(0, 0.06, dz);
    g.add(rail);
  }
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 });
  for (let tx = -10; tx <= 10; tx += 1.0) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 1.5), tieMat);
    tie.position.set(tx, 0.04, 0);
    g.add(tie);
  }
  return g;
}

// Crossbuck post + flashing light + drop boom. opts.side: which shoulder
// (the boom extends toward the road). Origin at the foot of the post.
function crossingSignal({ side = 1 } = {}) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0xf0f0f0 }));
  post.position.set(0, 1.2, 0);
  g.add(post);
  const light = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 0.08 })
  );
  light.position.set(0, 2.4, 0);
  g.add(light);
  // Boom: pivots at the post, extends toward the road; starts raised (up).
  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, 2.0, 0);
  const boom = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.12, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xff5533, emissive: 0x661100, emissiveIntensity: 0.3 })
  );
  boom.position.set(-side * 1.3, 0, 0);
  boomPivot.add(boom);
  boomPivot.rotation.z = -side * (Math.PI / 2); // raised: arm points UP
  g.add(boomPivot);
  return { object: g, nodes: { light, boom_pivot: boomPivot } };
}

// One train car (body + window band), centred on its origin.
function trainCar() {
  const g = new THREE.Group();
  const car = new THREE.Mesh(
    new THREE.BoxGeometry(3.0, 1.7, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x394a63, metalness: 0.4, roughness: 0.5 })
  );
  car.castShadow = true;
  g.add(car);
  const win = new THREE.Mesh(
    new THREE.BoxGeometry(3.02, 0.5, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x10141c, emissive: 0x223044, emissiveIntensity: 0.4 })
  );
  win.position.set(0, 0.4, 0);
  g.add(win);
  return g;
}

export default {
  prop_rail_crossing: railCrossing,
  prop_crossing_signal: crossingSignal,
  veh_train_car: trainCar,
};
