// Robot and character hazard placeholders.
import * as THREE from 'three';

function roomba() {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.25, 16),
    new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x550000 })
  );
  mesh.castShadow = true;
  return mesh;
}

// Rival sidewalk delivery bot (Serve/Starship-style): cream box on six little
// wheels, camera-eye "face", a cargo lid, and an orange safety flag.
function servebot() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xeae6dd, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 1.0), bodyMat);
  body.position.y = 0.42;
  body.castShadow = true;
  g.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.78), new THREE.MeshStandardMaterial({ color: 0x44494f, roughness: 0.7 }));
  lid.position.y = 0.7;
  g.add(lid);
  // Camera-eye face panel on the front (+Z) with two glowing eyes.
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.04), new THREE.MeshStandardMaterial({ color: 0x10141c }));
  face.position.set(0, 0.5, 0.51);
  g.add(face);
  for (const ex of [-0.13, 0.13]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x6ad1ff, emissive: 0x6ad1ff, emissiveIntensity: 0.8 })
    );
    eye.position.set(ex, 0.5, 0.53);
    g.add(eye);
  }
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16181d });
  const wGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.1, 10).rotateZ(Math.PI / 2);
  for (const wx of [-0.36, 0.36]) {
    for (const wz of [-0.34, 0, 0.34]) {
      const wh = new THREE.Mesh(wGeo, wheelMat);
      wh.position.set(wx, 0.13, wz);
      g.add(wh);
    }
  }
  // Orange safety flag on a thin pole.
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 6), new THREE.MeshStandardMaterial({ color: 0x222222 }));
  pole.position.set(-0.28, 0.95, -0.3);
  g.add(pole);
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.16, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xff7a18, emissive: 0xff7a18, emissiveIntensity: 0.3 })
  );
  flag.position.set(-0.17, 1.3, -0.3);
  g.add(flag);
  return { object: g, nodes: { flag } };
}

// Quad-rotor delivery drone carrying a parcel (node `package`).
function drone() {
  const d = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.16, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x2b3140, emissive: 0x00aaff, emissiveIntensity: 0.4, metalness: 0.5 })
  );
  d.add(hull);
  const nodes = {};
  const armMat = new THREE.MeshStandardMaterial({ color: 0x1a1d26 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x9fb4d0, transparent: true, opacity: 0.6 });
  let i = 0;
  for (const [ax, az] of [[0.42, 0.42], [-0.42, 0.42], [0.42, -0.42], [-0.42, -0.42]]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 6), armMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(ax * 0.6, 0, az * 0.6);
    arm.lookAt(0, 0, 0);
    d.add(arm);
    const rotor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.06), rotorMat);
    rotor.position.set(ax, 0.12, az);
    d.add(rotor);
    nodes[`rotor_${i++}`] = rotor;
  }
  // A blinking red nav light so it's easy to spot in the air.
  const navLight = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
  navLight.position.set(0, -0.12, 0.3);
  d.add(navLight);
  nodes.nav_light = navLight;
  // The parcel slung underneath until it drops.
  const carried = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), new THREE.MeshStandardMaterial({ color: 0xc28f4a, roughness: 0.8 }));
  carried.position.y = -0.55;
  carried.castShadow = true;
  d.add(carried);
  nodes.package = carried;
  return { object: d, nodes };
}

// A cartoon "manager" figure: dress, head, bob haircut, raised phone arm.
function karen() {
  const g = new THREE.Group();
  const dress = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 12), new THREE.MeshStandardMaterial({ color: 0xd14b4b, roughness: 0.7 }));
  dress.position.y = 0.55;
  dress.castShadow = true;
  g.add(dress);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), new THREE.MeshStandardMaterial({ color: 0xf2c9a0 }));
  head.position.y = 1.32;
  head.castShadow = true;
  g.add(head);
  // Signature angular blonde bob.
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({ color: 0xe8d089, flatShading: true })
  );
  hair.position.y = 1.42;
  g.add(hair);
  // Raised arm holding a phone (demanding the manager).
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.4, 4, 6), new THREE.MeshStandardMaterial({ color: 0xf2c9a0 }));
  arm.position.set(0.34, 1.15, 0.1);
  arm.rotation.z = -0.9;
  g.add(arm);
  const phone = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.18, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x224488, emissiveIntensity: 0.6 })
  );
  phone.position.set(0.5, 1.4, 0.12);
  g.add(phone);
  return { object: g, nodes: { arm, phone, head } };
}

export default {
  bot_roomba: roomba,
  bot_servebot: servebot,
  bot_drone: drone,
  char_karen: karen,
};
