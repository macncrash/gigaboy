// Road vehicle placeholders. All face +Z (toward the oncoming rider).
import * as THREE from 'three';

// Generic car: lower body + cabin with a glass band + 4 wheels.
function car({ color, w = 1.5, l = 3, bodyH = 0.6, roofColor, roofL = 1.8, roofH = 0.6 }) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, l), bodyMat);
  body.position.y = 0.34 + bodyH / 2;
  body.castShadow = true;
  g.add(body);
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.9, roofH, roofL),
    new THREE.MeshStandardMaterial({ color: roofColor ?? color, metalness: 0.3, roughness: 0.5 })
  );
  roof.position.set(0, 0.34 + bodyH + roofH / 2, -0.1);
  roof.castShadow = true;
  g.add(roof);
  // Dark glass band just under the roofline.
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.92, roofH * 0.7, roofL * 1.02),
    new THREE.MeshStandardMaterial({ color: 0x10141c, metalness: 0.6, roughness: 0.2 })
  );
  glass.position.set(0, 0.34 + bodyH + roofH * 0.35, -0.1);
  g.add(glass);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161c });
  const wGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12).rotateZ(Math.PI / 2);
  for (const wx of [-(w / 2 - 0.05), w / 2 - 0.05]) {
    for (const wz of [-(l / 2 - 0.6), l / 2 - 0.6]) {
      const wh = new THREE.Mesh(wGeo, wheelMat);
      wh.position.set(wx, 0.3, wz);
      g.add(wh);
    }
  }
  // Headlights up front (+Z).
  for (const hx of [-w / 3, w / 3]) {
    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.12, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xfff4cc, emissive: 0xfff4cc, emissiveIntensity: 0.7 })
    );
    hl.position.set(hx, 0.45, l / 2 + 0.02);
    g.add(hl);
  }
  return { object: g, nodes: { body } };
}

// Angular stainless wedge with four wheels and a light bar.
function cyber() {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({
    color: 0xc2c7d0,
    metalness: 0.75,
    roughness: 0.35,
    flatShading: true,
  });
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 3.0), steel);
  lower.position.y = 0.55;
  lower.castShadow = true;
  g.add(lower);
  // Sloped cab: a 3-sided prism gives the iconic wedge silhouette.
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.66, 3), steel);
  cab.rotation.set(0, Math.PI / 2, Math.PI / 2);
  cab.scale.set(1, 1, 0.62);
  cab.position.set(0, 1.05, -0.1);
  cab.castShadow = true;
  g.add(cab);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161c });
  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12).rotateZ(Math.PI / 2);
  for (const wx of [-0.82, 0.82]) {
    for (const wz of [-1.0, 1.0]) {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(wx, 0.32, wz);
      g.add(w);
    }
  }
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.1, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.8 })
  );
  bar.position.set(0, 0.7, 1.5);
  g.add(bar);
  return { object: g, nodes: { light_bar: bar } };
}

// Parcel van (today's Amazon-blue box truck): cab + cargo box + roof flasher.
function vanParcel() {
  const g = new THREE.Group();
  const blue = new THREE.MeshStandardMaterial({ color: 0x2f72bf, metalness: 0.3, roughness: 0.5 });
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 1.0), blue);
  cab.position.set(0, 0.95, 1.1);
  cab.castShadow = true;
  g.add(cab);
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.7, 2.2), blue);
  cargo.position.set(0, 1.25, -0.5);
  cargo.castShadow = true;
  g.add(cargo);
  // White panel with the signature curved "smile" arrow.
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(1.78, 0.9, 1.4),
    new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.7 })
  );
  panel.position.set(0, 1.25, -0.5);
  panel.scale.z = 0.99;
  g.add(panel);
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.05, 8, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xff9900, emissive: 0xff9900, emissiveIntensity: 0.4 })
  );
  // Lay the half-ring flat against the +X side panel, opening upward (a smile).
  smile.rotation.set(0, Math.PI / 2, Math.PI);
  smile.position.set(0.89, 1.05, -0.5);
  g.add(smile);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161c });
  const wGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12).rotateZ(Math.PI / 2);
  for (const wx of [-0.85, 0.85]) {
    for (const wz of [-1.1, 0.9]) {
      const wh = new THREE.Mesh(wGeo, wheelMat);
      wh.position.set(wx, 0.36, wz);
      g.add(wh);
    }
  }
  // Hazard flasher on the roof (animated by the hazard).
  const flasher = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.14, 0.5),
    new THREE.MeshStandardMaterial({ color: 0xffaa22, emissive: 0xffaa22, emissiveIntensity: 0.4 })
  );
  flasher.position.set(0, 2.18, -0.5);
  g.add(flasher);
  return { object: g, nodes: { flasher } };
}

export default {
  veh_sedan: () => car({ color: 0xc0392b, w: 1.5, l: 3.0, bodyH: 0.62, roofColor: 0x7d241a, roofL: 1.7, roofH: 0.6 }),
  veh_prius: () => car({ color: 0x9fc6d8, w: 1.4, l: 2.6, bodyH: 0.5, roofColor: 0x6f93a6, roofL: 1.5, roofH: 0.5 }),
  veh_minivan: () => car({ color: 0xb9c0c9, w: 1.5, l: 3.0, bodyH: 0.7, roofColor: 0x8a9bb0, roofL: 2.1, roofH: 0.72 }),
  veh_van_parcel: vanParcel,
  veh_cyber: cyber,
};
