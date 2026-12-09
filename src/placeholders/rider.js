// Rider + vehicle placeholders. For now the old combined bike+rider model is
// served as veh_ebike (and as veh_euni / veh_moped); char_rider is an empty
// group because the rider is baked into the vehicle placeholder.
import * as THREE from 'three';

function bikeWithRider({ color = 0x39ff14 } = {}) {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.35,
    metalness: 0.3,
    roughness: 0.5,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.8 });

  // Two wheels. Torus is born in the XY plane (axle along Z); bake a Y-spin
  // into the geometry so the axle runs along X and the wheel rolls forward
  // along Z. mesh.rotation.x then spins it about that axle.
  const wheelGeo = new THREE.TorusGeometry(0.34, 0.1, 10, 18).rotateY(Math.PI / 2);
  // Rear wheel (+Z) is fixed; front wheel (-Z) lives on the steering pivot.
  const rear = new THREE.Mesh(wheelGeo, tireMat);
  rear.position.set(0, 0.34, 0.62);
  rear.castShadow = true;
  g.add(rear);

  // Deck / frame.
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 1.3), frameMat);
  deck.position.y = 0.5;
  deck.castShadow = true;
  g.add(deck);

  // Steering assembly: front wheel + handlebars on a pivot that turns with
  // the rider's steering (the front of the bike faces -Z).
  const steer = new THREE.Group();
  steer.position.set(0, 0, -0.6);
  g.add(steer);

  const front = new THREE.Mesh(wheelGeo, tireMat);
  front.position.set(0, 0.34, 0);
  front.castShadow = true;
  steer.add(front);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8), frameMat);
  stem.position.set(0, 0.85, 0);
  steer.add(stem);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.6, 8), tireMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.15, 0);
  steer.add(bar);

  // Rider: torso + helmet, leaning forward into the ride (toward -Z).
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.24, 0.5, 4, 10),
    new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.7 })
  );
  torso.position.set(0, 1.05, 0.1);
  torso.rotation.x = -0.45;
  torso.castShadow = true;
  g.add(torso);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 14, 12),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.2 })
  );
  helmet.position.set(0, 1.45, -0.15);
  helmet.castShadow = true;
  g.add(helmet);
  // Thermal delivery bag on the back (+Z).
  const bag = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.35),
    new THREE.MeshStandardMaterial({ color: 0xd23f3f, roughness: 0.6 })
  );
  bag.position.set(0, 1.0, 0.45);
  bag.castShadow = true;
  g.add(bag);

  return {
    object: g,
    nodes: { wheel_front: front, wheel_rear: rear, steer_pivot: steer },
    anchors: { throw: new THREE.Vector3(0, 1.4, 0) },
  };
}

export default {
  veh_ebike: bikeWithRider,
  veh_euni: bikeWithRider,
  veh_moped: bikeWithRider,
  char_rider: () => new THREE.Group(),
};
