// A small tileable noise texture generated at runtime (no image assets): four
// octaves of smooth value noise, one per channel (R = coarsest, A = finest),
// each tiling the 128px square. fbm = dot(texture(uv), FBM_WEIGHTS) costs one
// fetch instead of four hashed octaves. Deterministic (integer hash, no RNG).
import * as THREE from 'three';

const SIZE = 128;
const CELLS = [4, 8, 16, 32]; // lattice cells per tile, per channel

function hash(x, y, c) {
  let h = (x * 374761393 + y * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export function makeNoiseTexture() {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let c = 0; c < 4; c++) {
    const n = CELLS[c];
    const cell = SIZE / n;
    for (let y = 0; y < SIZE; y++) {
      const gy = y / cell;
      const y0 = Math.floor(gy);
      const fy = fade(gy - y0);
      for (let x = 0; x < SIZE; x++) {
        const gx = x / cell;
        const x0 = Math.floor(gx);
        const fx = fade(gx - x0);
        const x1 = (x0 + 1) % n;
        const y1 = (y0 + 1) % n;
        const a = hash(x0, y0, c), b = hash(x1, y0, c), d = hash(x0, y1, c), e = hash(x1, y1, c);
        const v = (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy;
        data[(y * SIZE + x) * 4 + c] = Math.round(v * 255);
      }
    }
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.name = 'gb_noise';
  tex.needsUpdate = true;
  return tex;
}
