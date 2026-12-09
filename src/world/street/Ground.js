// Ground strips: asphalt road with painted markings, kerbs, sidewalks and
// lawns. Runtime-generated (canvas textures), rebuilt per shift and disposed
// on reset.
import * as THREE from 'three';
import { LAWN_W, LAWN_X, ROAD_LEN, ROAD_MID, SIDEWALK_W, SIDEWALK_X, STREET_W } from '../layout.js';
import { disposeObject3D } from '../../engine/dispose.js';

// Canvas asphalt texture with a dashed yellow center line and solid white edge
// lines, tiled along the road's length so markings stay world-fixed.
function roadTexture(roadLen) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#23262f';
  ctx.fillRect(0, 0, 64, 128);
  // subtle asphalt speckle
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect((i * 37) % 64, (i * 53) % 128, 2, 2);
  }
  // solid white edge lines
  ctx.fillStyle = '#d6d9e0';
  ctx.fillRect(5, 0, 3, 128);
  ctx.fillRect(56, 0, 3, 128);
  // dashed yellow center line
  ctx.fillStyle = '#f4c542';
  ctx.fillRect(30, 14, 4, 44);
  ctx.fillRect(30, 78, 4, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, roadLen / 8); // one tile per 8 world units
  tex.anisotropy = 4;
  return tex;
}

// A small helper for the two ground textures below.
function makeGroundTexture(roadLen, tile, paint) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  paint(c.getContext('2d'));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(roadLen / tile / 6, roadLen / tile);
  tex.anisotropy = 4;
  return tex;
}

// Mottled grass so lawns aren't a flat green slab.
function grassTexture(roadLen) {
  return makeGroundTexture(roadLen, 6, (ctx) => {
    ctx.fillStyle = '#2f9d4e';
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 220; i++) {
      const g = (i * 2654435761) >>> 0;
      ctx.fillStyle = g & 1 ? 'rgba(60,180,90,0.5)' : 'rgba(30,120,55,0.5)';
      ctx.fillRect(g % 64, (g >> 6) % 64, 1, 2);
    }
  });
}

// Concrete sidewalk with expansion-joint seams across it.
function sidewalkTexture(roadLen) {
  return makeGroundTexture(roadLen, 2, (ctx) => {
    ctx.fillStyle = '#b7bcc4';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 37) % 64, (i * 53) % 64, 2, 2);
    ctx.fillStyle = '#8f959d';
    ctx.fillRect(0, 0, 64, 2); // seam line each tile
  });
}

export class Ground {
  constructor(root) {
    this.root = root;
    this.meshes = [];
  }

  // Road: a long textured strip with painted lane markings. The texture is
  // world-fixed so riding forward gives free motion parallax; lawns/curbs
  // mirror it.
  build() {
    this.reset();
    const add = (m) => {
      m.receiveShadow = true;
      this.root.add(m);
      this.meshes.push(m);
    };
    const street = new THREE.Mesh(
      new THREE.PlaneGeometry(STREET_W, ROAD_LEN),
      new THREE.MeshStandardMaterial({ map: roadTexture(ROAD_LEN), roughness: 0.95 })
    );
    street.rotation.x = -Math.PI / 2;
    street.position.z = ROAD_MID;
    add(street);

    for (const side of [-1, 1]) {
      const lawn = new THREE.Mesh(
        new THREE.PlaneGeometry(LAWN_W, ROAD_LEN),
        new THREE.MeshStandardMaterial({ map: grassTexture(ROAD_LEN), roughness: 1 })
      );
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.set(side * LAWN_X, -0.02, ROAD_MID);
      add(lawn);
      // Concrete curb between road and lawn.
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.18, ROAD_LEN),
        new THREE.MeshStandardMaterial({ color: 0x9aa0aa, roughness: 0.9 })
      );
      curb.position.set(side * (STREET_W / 2 + 0.2), 0.08, ROAD_MID);
      add(curb);
      // Sidewalk strip between the curb and the lawn.
      const walk = new THREE.Mesh(
        new THREE.PlaneGeometry(SIDEWALK_W, ROAD_LEN),
        new THREE.MeshStandardMaterial({ map: sidewalkTexture(ROAD_LEN), roughness: 0.95 })
      );
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(side * SIDEWALK_X, 0.0, ROAD_MID);
      add(walk);
    }
  }

  reset() {
    for (const m of this.meshes) {
      this.root.remove(m);
      disposeObject3D(m);
    }
    this.meshes = [];
  }

  dispose() {
    this.reset();
  }
}
