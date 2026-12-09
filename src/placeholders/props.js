// Street furniture, plants and road-surface prop placeholders.
import * as THREE from 'three';
import { hashRand } from '../core/Rng.js';

// Mailbox (bonus target). opts.side: the street side it stands on (the flag
// sits on the house side).
function mailbox({ side = 1 } = {}) {
  const mb = new THREE.Group();
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6),
    new THREE.MeshStandardMaterial({ color: 0x4a3326 })
  );
  post.position.y = 0.35;
  mb.add(post);
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.28, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x2b6fb0, emissive: 0x123a5c, emissiveIntensity: 0.4 })
  );
  box.position.y = 0.74;
  box.castShadow = true;
  mb.add(box);
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.18, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xff3b3b })
  );
  flag.position.set(-side * 0.26, 0.82, 0);
  mb.add(flag);
  return { object: mb, nodes: { flag, box }, anchors: { target: new THREE.Vector3(0, 0.74, 0) } };
}

function tree(pine, seed = 0) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 1.0, 7),
    new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.9 })
  );
  trunk.position.y = 0.5;
  trunk.castShadow = true;
  t.add(trunk);
  if (pine) {
    // Conifer: stacked cones (flat-shaded for crisp facets).
    const needleMat = new THREE.MeshStandardMaterial({ color: 0x1f6d3a, roughness: 1, flatShading: true });
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.7 - i * 0.16, 0.8, 7), needleMat);
      c.position.y = 1.1 + i * 0.55;
      c.castShadow = true;
      t.add(c);
    }
  } else {
    // Deciduous: two stacked foliage blobs. Slight hue variation per seed.
    const leaf = new THREE.Color().setHSL(0.32 + hashRand(seed) * 0.05, 0.5, 0.32);
    const leafMat = new THREE.MeshStandardMaterial({ color: leaf, roughness: 1, flatShading: true });
    const f1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), leafMat);
    f1.position.y = 1.25;
    f1.castShadow = true;
    t.add(f1);
    const f2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), leafMat);
    f2.position.set(0.25, 1.7, 0.1);
    f2.castShadow = true;
    t.add(f2);
  }
  return t;
}

// A low rounded hedge/bush.
function bush() {
  const b = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({ color: 0x2a7a3e, roughness: 1, flatShading: true })
  );
  b.scale.set(1, 0.6, 1);
  b.position.y = 0.24;
  b.castShadow = true;
  return b;
}

// A curbside streetlight: pole + arm + a glowing (fake-emissive) lamp head.
function streetlight() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.7, metalness: 0.3 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.0, 8), mat);
  pole.position.y = 2.0;
  pole.castShadow = true;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.09, 0.09), mat);
  arm.position.set(-0.5, 3.9, 0);
  g.add(arm);
  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.16, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffdf8a, emissiveIntensity: 1.3 })
  );
  lamp.position.set(-0.95, 3.82, 0);
  g.add(lamp);
  // Warm pool of light on the ground beneath the lamp.
  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(1.3, 20),
    new THREE.MeshBasicMaterial({ color: 0xffdf8a, transparent: true, opacity: 0.14, depthWrite: false })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(-0.95, 0.03, 0);
  g.add(pool);
  return { object: g, nodes: { lamp }, anchors: { lamp: lamp.position.clone() } };
}

// Pothole: dark crater + rough rim. Origin 0.03 above the road (callers place
// the root at y = 0.03, as the crater sat before).
function pothole() {
  const g = new THREE.Group();
  const crater = new THREE.Mesh(
    new THREE.CircleGeometry(0.6, 16),
    new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 1 })
  );
  crater.rotation.x = -Math.PI / 2;
  g.add(crater);
  // A rough rim so it reads as a pothole, not a shadow.
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 12),
    new THREE.MeshStandardMaterial({ color: 0x3a3a3f, roughness: 1, side: THREE.DoubleSide })
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = -0.01;
  g.add(rim);
  return g;
}

// Full-width speed bump with black hazard stripes. Origin at the bump's
// centre height (callers place the root at y = 0.15).
function speedbump({ width = 8 } = {}) {
  const g = new THREE.Group();
  const bump = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.3, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xe0b020, emissive: 0x3a2c00, emissiveIntensity: 0.35 })
  );
  bump.castShadow = true;
  g.add(bump);
  for (let sx = -3; sx <= 3; sx += 1.2) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.62), new THREE.MeshStandardMaterial({ color: 0x18181c }));
    st.position.set(sx, 0.01, 0);
    g.add(st);
  }
  return g;
}

// Ring-cam emitter puck on a doorpost.
function ringcamPost() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x2244ff })
  );
}

// A small cardboard parcel (dropped by drones).
function packageS() {
  const pkg = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.45, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xc28f4a, roughness: 0.8 })
  );
  pkg.castShadow = true;
  return pkg;
}

export default {
  prop_mailbox_a: mailbox,
  tree_oak_a: ({ seed = 0 } = {}) => tree(false, seed),
  tree_pine_a: () => tree(true),
  prop_bush_a: bush,
  prop_streetlight: streetlight,
  prop_pothole: pothole,
  prop_speedbump: speedbump,
  prop_ringcam_post: ringcamPost,
  prop_package_s: packageS,
};
