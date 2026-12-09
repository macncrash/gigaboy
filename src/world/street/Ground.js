// Ground: asphalt with painted markings, kerbs, park strips, sidewalks and
// lawns on the cross-section in world/layout.js. The road surface is y = 0;
// everything outside the kerb sits KERB_H higher. Runtime-generated canvas
// detail over palette colours; built per shift and disposed on reset.
import * as THREE from 'three';
import {
  GROUND_HALF, KERB_H, KERB_W, LAWN_W, LOT_LINE, ROAD_HALF, ROAD_LEN, ROAD_MID, SIDEWALK_IN, STREET_W,
} from '../layout.js';
import { disposeObject3D } from '../../engine/dispose.js';
import { paletteColor } from '../../render/MaterialLibrary.js';

const css = (key) => `#${paletteColor(key).getHexString()}`;

function canvasTexture(w, h, paint, repeatX, repeatY) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

const ROAD_TILE = 12; // metres of road per texture tile: one centre dash each

// Asphalt with a dashed yellow centre line, white edge lines and darker
// gutters. World-fixed, so riding forward gives free motion parallax.
function roadTexture() {
  return canvasTexture(128, 192, (ctx, w, h) => {
    ctx.fillStyle = css('asphalt.base');
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = css('asphalt.patch');
    for (let i = 0; i < 26; i++) {
      const g = (i * 2654435761) >>> 0;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(g % w, (g >> 7) % h, 3 + (g % 9), 2 + ((g >> 4) % 5));
    }
    ctx.globalAlpha = 1;
    const px = w / STREET_W; // pixels per metre across
    ctx.fillStyle = css('asphalt.gutter');
    ctx.fillRect(0, 0, 0.4 * px, h);
    ctx.fillRect(w - 0.4 * px, 0, 0.4 * px, h);
    ctx.fillStyle = css('asphalt.line_white');
    ctx.fillRect(0.55 * px, 0, 0.12 * px, h);
    ctx.fillRect(w - 0.67 * px, 0, 0.12 * px, h);
    ctx.fillStyle = css('asphalt.line_yellow');
    ctx.fillRect(w / 2 - 0.08 * px, h * 0.1, 0.16 * px, h * 0.38);
  }, 1, ROAD_LEN / ROAD_TILE);
}

// Mown-lawn mottling so grass is not one flat slab.
function grassTexture(key, repeatX, repeatY) {
  return canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = css(key);
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 260; i++) {
      const g = (i * 2654435761) >>> 0;
      ctx.fillStyle = g & 1 ? 'rgba(255,255,210,0.07)' : 'rgba(0,40,10,0.08)';
      ctx.fillRect(g % 64, (g >> 6) % 64, 1 + (g % 2), 2 + ((g >> 3) % 3));
    }
  }, repeatX, repeatY);
}

// Concrete with an expansion joint across every 1.5 m slab.
function sidewalkTexture() {
  return canvasTexture(64, 96, (ctx) => {
    ctx.fillStyle = css('concrete.sidewalk');
    ctx.fillRect(0, 0, 64, 96);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 50; i++) ctx.fillRect((i * 37) % 64, (i * 53) % 96, 2, 2);
    ctx.fillStyle = 'rgba(40,36,48,0.35)';
    ctx.fillRect(0, 0, 64, 3);
  }, 1, ROAD_LEN / 1.5);
}

export class Ground {
  constructor(root) {
    this.root = root;
    this.meshes = [];
  }

  build() {
    this.reset();
    const plane = (x0, x1, y, material) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(x1 - x0), ROAD_LEN), material);
      m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, y, ROAD_MID);
      m.receiveShadow = true;
      this.root.add(m);
      this.meshes.push(m);
      return m;
    };
    const std = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.95, ...opts });

    plane(-ROAD_HALF, ROAD_HALF, 0, std({ map: roadTexture() }));
    for (const side of [-1, 1]) {
      const kerb = new THREE.Mesh(
        new THREE.BoxGeometry(KERB_W, KERB_H + 0.1, ROAD_LEN),
        std({ color: paletteColor('concrete.curb'), roughness: 0.9 })
      );
      kerb.position.set(side * (ROAD_HALF + KERB_W / 2), KERB_H - (KERB_H + 0.1) / 2, ROAD_MID);
      kerb.receiveShadow = true;
      this.root.add(kerb);
      this.meshes.push(kerb);
      const strip = SIDEWALK_IN - ROAD_HALF - KERB_W;
      plane(side * (ROAD_HALF + KERB_W), side * SIDEWALK_IN, KERB_H, std({ map: grassTexture('grass.strip', 1, ROAD_LEN / (strip * 4)), roughness: 1 }));
      plane(side * SIDEWALK_IN, side * LOT_LINE, KERB_H, std({ map: sidewalkTexture() }));
      plane(side * LOT_LINE, side * GROUND_HALF, KERB_H, std({ map: grassTexture('grass.lawn', LAWN_W / 6, ROAD_LEN / 6), roughness: 1 }));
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
