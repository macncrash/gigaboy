// house_placeholder: today's procedural house (body, hip roof, chimney,
// driveway, door, street-facing window). opts: { side, seed } — `side` is the
// street side the lot is on (the house faces -side), `seed` its lot index.
// Anchors (house-local): porch, mailbox, window, front_wall.
import * as THREE from 'three';
import { hashRand } from '../core/Rng.js';

export const lotRand = (seed, side) => (k) => hashRand(seed * 7.13 + k * 3.7 + (side > 0 ? 50 : 0));

function house({ side = 1, seed = 1 } = {}) {
  const r = lotRand(seed, side);
  const g = new THREE.Group();
  // A spread of warm, saturated suburban pastels keyed off the house seed.
  const hue = r(11);
  const wallColor = new THREE.Color().setHSL(hue, 0.45, 0.55 + r(12) * 0.18);
  const roofColor = new THREE.Color().setHSL((hue + 0.5) % 1, 0.4, 0.3);

  // Varied footprint and height.
  const bw = 3.6 + r(4) * 1.0;
  const bd = 3.6 + r(5) * 0.8;
  const bh = 2.1 + r(6) * 0.8;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(bw, bh, bd),
    new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 })
  );
  body.position.y = bh / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const roofH = 1.2 + r(7) * 0.9;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(bw * 0.82, roofH, 4),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.9, flatShading: true })
  );
  roof.position.y = bh + roofH / 2;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);

  // Brick chimney.
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.8, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x7a4636, roughness: 1 })
  );
  chimney.position.set(side * bw * 0.22, bh + roofH * 0.55, bd * 0.2);
  chimney.castShadow = true;
  g.add(chimney);

  const wallX = bw / 2; // street-facing wall offset

  // Concrete driveway running from the house out toward the road.
  const drive = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xb0b4bc, roughness: 0.95 })
  );
  drive.rotation.x = -Math.PI / 2;
  drive.position.set(-side * (wallX + 1.6), 0.005, 0.6 + r(8) * 0.6);
  drive.receiveShadow = true;
  g.add(drive);

  // Front door on the street-facing wall.
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, Math.min(1.3, bh * 0.6), 0.8),
    new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.7 })
  );
  door.position.set(-side * (wallX + 0.02), 0.6, -0.4 + r(8) * 0.8);
  g.add(door);

  // Window (breakable penalty zone) facing the street.
  const win = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshStandardMaterial({
      color: 0x8fd8ff,
      emissive: 0x3a6680,
      emissiveIntensity: 0.5,
    })
  );
  win.position.set(-side * (wallX + 0.01), bh * 0.58, 0.9);
  win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  g.add(win);

  return {
    object: g,
    anchors: {
      // Varied drop spot: differing setback and along-street offset per house.
      porch: new THREE.Vector3(-side * (1.4 + r(14) * 0.5), 0.02, 1.0 + r(15) * 1.3),
      // The mailbox sits out by the curb, a tighter throw.
      mailbox: new THREE.Vector3(-side * (2.9 + r(16) * 0.5), 0, 0.4 + r(17) * 0.9),
      window: win.position.clone(),
      front_wall: new THREE.Vector3(-side * wallX, 0, 0),
    },
    nodes: { window: win, door, body, roof },
  };
}

export default { house_placeholder: house };
