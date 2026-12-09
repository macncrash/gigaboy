// Pickup and projectile placeholders.
import * as THREE from 'three';
import { POWERUPS } from '../data/powerups.js';

// Restock crate with a faint glow halo so it reads as a pickup, not a hazard.
function crate() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.6, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xffae3f, emissive: 0xff7b00, emissiveIntensity: 0.6 })
  );
  box.castShadow = true;
  g.add(box);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.7, 20),
    new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.4, side: THREE.DoubleSide })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.45;
  g.add(halo);
  return g;
}

// Power-up token: energy can / star / orb + a bright halo in the power-up colour.
function token(id) {
  return () => {
    const def = POWERUPS[id];
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: def.color,
      emissive: def.color,
      emissiveIntensity: 0.7,
      metalness: 0.3,
      roughness: 0.4,
    });
    let body;
    if (id === 'energy') body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.7, 14), mat);
    else if (id === 'star') body = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat);
    else body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), mat);
    body.castShadow = true;
    g.add(body);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.5;
    g.add(halo);
    return g;
  };
}

// The thrown delivery (a food parcel).
function bag() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), new THREE.MeshStandardMaterial({ color: 0xffae3f, emissive: 0x884400 }));
  mesh.castShadow = true;
  return mesh;
}

const out = { pickup_crate: crate, proj_bag: bag };
for (const id of Object.keys(POWERUPS)) out[`pickup_${id}`] = token(id);
export default out;
