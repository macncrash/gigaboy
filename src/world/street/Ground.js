// Ground: asphalt, kerbs, park strips, sidewalks and lawns on the
// cross-section in world/layout.js, cut by the plan's cross streets, plus one
// decal layer (intersection boxes, crosswalks, stop lines, manholes, patches,
// drains). Built once per shift as a handful of merged meshes (one draw call
// each) with runtime canvas textures; disposed on reset.
// The road surface is y = 0; everything outside the kerb sits KERB_H higher.
import * as THREE from 'three';
import { GROUND_HALF, KERB_H, KERB_W, LOT_LINE, ROAD_HALF, SEGMENT, SIDEWALK_IN, STREET_W } from '../layout.js';
import { disposeObject3D } from '../../engine/dispose.js';
import { paletteColor } from '../../render/MaterialLibrary.js';
import { Rng } from '../../core/Rng.js';
import { streetLightMaterial } from '../../render/StreetLights.js'; // B3: light pools, wet road

const css = (key) => `#${paletteColor(key).getHexString()}`;
const rgba = (key, a) => {
  const c = new THREE.Color(css(key));
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
};

function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// deterministic hash for texture speckle
const hh = (i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const ROAD_TILE = 12; // metres of road per texture tile: one centre dash each
const SIDE_LEN = 260; // cross streets run this far out (into the fog)

// Asphalt: dashed yellow centre line, white edge lines, darker gutters, two
// tyre-polished wheel tracks per lane, tar-sealed cracks and patches.
function roadTexture() {
  return canvasTexture(256, 384, (ctx, w, h) => {
    const px = w / STREET_W; // pixels per metre across
    ctx.fillStyle = css('asphalt.base');
    ctx.fillRect(0, 0, w, h);
    // aggregate speckle
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = hh(i) < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(Math.floor(hh(i + 9e3) * w), Math.floor(hh(i + 7e3) * h), 1 + (i % 2), 1);
    }
    // wheel tracks: slightly darker, smoother bands
    for (const m of [-2.9, -1.2, 1.2, 2.9]) {
      const g = ctx.createLinearGradient((STREET_W / 2 + m - 0.45) * px, 0, (STREET_W / 2 + m + 0.45) * px, 0);
      g.addColorStop(0, 'rgba(20,18,26,0)');
      g.addColorStop(0.5, 'rgba(20,18,26,0.16)');
      g.addColorStop(1, 'rgba(20,18,26,0)');
      ctx.fillStyle = g;
      ctx.fillRect((STREET_W / 2 + m - 0.45) * px, 0, 0.9 * px, h);
    }
    // sealed cracks
    ctx.strokeStyle = 'rgba(28,26,34,0.55)';
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 5; k++) {
      let x = (0.15 + hh(k + 40) * 0.7) * w;
      let y = hh(k + 50) * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (hh(k * 9 + s) - 0.5) * 22;
        y += 8 + hh(k * 7 + s) * 14;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // a patch
    ctx.fillStyle = css('asphalt.patch');
    ctx.fillRect(0.62 * w, 0.62 * h, 0.16 * w, 0.12 * h);
    ctx.strokeStyle = 'rgba(25,24,30,0.5)';
    ctx.strokeRect(0.62 * w, 0.62 * h, 0.16 * w, 0.12 * h);
    // gutters and lines
    ctx.fillStyle = css('asphalt.gutter');
    ctx.fillRect(0, 0, 0.4 * px, h);
    ctx.fillRect(w - 0.4 * px, 0, 0.4 * px, h);
    ctx.fillStyle = css('asphalt.line_white');
    ctx.fillRect(0.55 * px, 0, 0.12 * px, h);
    ctx.fillRect(w - 0.67 * px, 0, 0.12 * px, h);
    ctx.fillStyle = css('asphalt.line_yellow');
    ctx.fillRect(w / 2 - 0.08 * px, h * 0.1, 0.16 * px, h * 0.38);
  });
}

// Mown lawn: alternating light/dark stripes (mower passes, 1.5 m) over mottling.
function lawnTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = css('grass.lawn');
    ctx.fillRect(0, 0, w, h);
    for (let s = 0; s < 4; s++) {
      ctx.fillStyle = s % 2 ? 'rgba(255,255,200,0.07)' : 'rgba(10,40,10,0.06)';
      ctx.fillRect(0, (s * h) / 4, w, h / 4);
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = hh(i) < 0.5 ? 'rgba(255,255,210,0.08)' : 'rgba(0,40,10,0.09)';
      ctx.fillRect(Math.floor(hh(i + 3e3) * w), Math.floor(hh(i + 5e3) * h), 1 + (i % 2), 2 + (i % 3));
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = rgba('grass.shade', 0.35);
      ctx.beginPath();
      ctx.arc(hh(i + 100) * w, hh(i + 200) * h, 2 + hh(i + 300) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function stripTexture() {
  return canvasTexture(32, 64, (ctx, w, h) => {
    ctx.fillStyle = css('grass.strip');
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = hh(i) < 0.5 ? 'rgba(255,255,210,0.09)' : 'rgba(0,40,10,0.1)';
      ctx.fillRect(Math.floor(hh(i + 3e3) * w), Math.floor(hh(i + 5e3) * h), 1, 2 + (i % 3));
    }
    // worn edge along the kerb (u = 0) and along the sidewalk (u = 1)
    ctx.fillStyle = rgba('grass.dry', 0.35);
    ctx.fillRect(0, 0, 3, h);
    ctx.fillStyle = rgba('grass.shade', 0.3);
    ctx.fillRect(w - 3, 0, 3, h);
  });
}

// Concrete: one 1.5 m flag per tile with a tooled joint, stains, a crack.
function sidewalkTexture() {
  return canvasTexture(64, 96, (ctx, w, h) => {
    ctx.fillStyle = css('concrete.sidewalk');
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = hh(i) < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(60,50,40,0.06)';
      ctx.fillRect(Math.floor(hh(i + 3e3) * w), Math.floor(hh(i + 5e3) * h), 2, 2);
    }
    ctx.fillStyle = 'rgba(40,36,48,0.4)';
    ctx.fillRect(0, 0, w, 3);
    ctx.fillStyle = 'rgba(40,36,48,0.18)';
    ctx.fillRect(0, 0, 2, h);
  });
}

// Faint mottling for the decal layer (multiplied by its vertex colours).
function noiseTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = hh(i) < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(Math.floor(hh(i + 3e3) * w), Math.floor(hh(i + 5e3) * h), 1 + (i % 2), 1);
    }
  });
}

/** Merged quads with uv (+ optional vertex colour). */
class Quads {
  constructor(colored = false) {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = colored ? [] : null;
    this.idx = [];
  }
  // corners in order a b c d (counter-clockwise seen from the normal side), uvs per corner
  quad(a, b, c, d, n, uvs, color) {
    const base = this.pos.length / 3;
    for (const [k, p] of [a, b, c, d].entries()) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(uvs[k][0], uvs[k][1]);
      if (this.col) this.col.push(color.r, color.g, color.b);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  /** Horizontal rectangle x0..x1, z0..z1 at y. uvFn(x, z) -> [u, v]. */
  rect(x0, x1, z0, z1, y, uvFn, color) {
    const [xa, xb] = [Math.min(x0, x1), Math.max(x0, x1)];
    const [za, zb] = [Math.min(z0, z1), Math.max(z0, z1)];
    const P = [[xa, y, zb], [xb, y, zb], [xb, y, za], [xa, y, za]];
    this.quad(...P, [0, 1, 0], P.map((p) => uvFn(p[0], p[2])), color);
  }
  /** Axis box (kerbs). */
  box(x0, x1, y0, y1, z0, z1, color) {
    const [xa, xb] = [Math.min(x0, x1), Math.max(x0, x1)];
    const [za, zb] = [Math.min(z0, z1), Math.max(z0, z1)];
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    this.quad([xa, y1, zb], [xb, y1, zb], [xb, y1, za], [xa, y1, za], [0, 1, 0], uv, color);
    this.quad([xb, y0, zb], [xb, y0, za], [xb, y1, za], [xb, y1, zb], [1, 0, 0], uv, color);
    this.quad([xa, y0, za], [xa, y0, zb], [xa, y1, zb], [xa, y1, za], [-1, 0, 0], uv, color);
    this.quad([xa, y0, zb], [xb, y0, zb], [xb, y1, zb], [xa, y1, zb], [0, 0, 1], uv, color);
    this.quad([xb, y0, za], [xa, y0, za], [xa, y1, za], [xb, y1, za], [0, 0, -1], uv, color);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** [z0, z1] intervals of [zA, zB] (zA > zB) not covered by the cuts ([c0, c1] with c0 > c1). */
// The parts of [zA, zB] (zA > zB) inside the intervals `cuts` ([near, far]).
function within(zA, zB, cuts) {
  const out = [];
  for (const [c0, c1] of cuts) {
    const a = Math.min(zA, c0);
    const b = Math.max(zB, c1);
    if (a - b > 0.01) out.push([a, b]);
  }
  return out;
}
const PAVED_DEPTH = 10; // m of paving behind the lot line on a main street

function spans(zA, zB, cuts) {
  const out = [];
  let top = zA;
  for (const [c0, c1] of [...cuts].sort((a, b) => b[0] - a[0])) {
    if (c0 < top) out.push([top, Math.max(c0, zB)]);
    top = Math.min(top, c1);
    if (top <= zB) break;
  }
  if (top > zB) out.push([top, zB]);
  return out.filter(([a, b]) => a - b > 0.01);
}

export class Ground {
  constructor(root) {
    this.root = root;
    this.meshes = [];
    this.zNear = 0;
    this.zFar = 0;
  }

  /** plan: the street plan (cross streets, rail corridors). Covers world z from zA down to zB. */
  build(plan = null, zA = 90, zB = -1110) {
    this.reset();
    this.zNear = zA;
    this.zFar = zB;
    const crosses = plan ? plan.crossings(zA, zB) : [];
    // S1b: main-street stretches (the plan's row metadata, already planned for the crossings above)
    const paved = [];
    if (plan?._meta && plan.indexAt) {
      for (let i = plan.indexAt(zA), last = plan.indexAt(zB) + 1; i <= last; i++) {
        const r = plan._meta(i);
        if (r.district !== 'mainstreet') continue;
        const top = r.z + SEGMENT / 2;
        const prev = paved[paved.length - 1];
        if (prev && Math.abs(prev[1] - top) < 0.01) prev[1] = r.z - SEGMENT / 2;
        else paved.push([top, r.z - SEGMENT / 2]);
      }
    }
    this._paved = paved;
    const rails = plan?.rails ? plan.rails(zA, zB) : [];
    const cutFor = (side, half) => crosses.filter((c) => c.sides.includes(side)).map((c) => [c.z + half, c.z - half]);
    // B3: every ground material takes the street's light pools; road + decals go wet in rain, the rest damp.
    const std = (opts, wet = false) => streetLightMaterial(new THREE.MeshStandardMaterial({ roughness: 0.95, ...opts }), { wet, damp: !wet });
    const add = (q, material, name) => {
      const m = new THREE.Mesh(q.geometry(), material);
      m.name = `ground:${name}`;
      m.receiveShadow = true;
      this.root.add(m);
      this.meshes.push(m);
      return m;
    };

    const road = new Quads();
    const walk = new Quads();
    const strip = new Quads();
    const kerb = new Quads();
    const lawn = new Quads();
    const decal = new Quads(true);
    const roadUV = (x, z) => [(x + ROAD_HALF) / STREET_W, -z / ROAD_TILE];
    road.rect(-ROAD_HALF, ROAD_HALF, zA, zB, 0, roadUV);
    const SW = LOT_LINE; // 6: outer edge of the sidewalk
    const curb = paletteColor('concrete.curb');

    for (const side of [-1, 1]) {
      const sx = (x) => side * x;
      // main-street kerb, strip, sidewalk and lawn, cut at this side's cross streets
      for (const [a, b] of spans(zA, zB, cutFor(side, ROAD_HALF + KERB_W))) kerb.box(sx(ROAD_HALF), sx(ROAD_HALF + KERB_W), -0.1, KERB_H, a, b);
      for (const [a, b] of spans(zA, zB, cutFor(side, SW))) {
        walk.rect(sx(SIDEWALK_IN), sx(SW), a, b, KERB_H, (x, z) => [Math.abs(x) - SIDEWALK_IN, -z / 1.5]);
      }
      for (const [a0, b0] of spans(zA, zB, cutFor(side, SW))) {
        for (const [a, b] of spans(a0, b0, paved)) {
          strip.rect(sx(ROAD_HALF + KERB_W), sx(SIDEWALK_IN), a, b, KERB_H, (x, z) => [(Math.abs(x) - ROAD_HALF - KERB_W) / 0.8, -z / 3.2]);
          lawn.rect(sx(SW), sx(GROUND_HALF), a, b, KERB_H, (x, z) => [x / 6, -z / 6]);
        }
        // S1b: a main street is paved from the kerb to the building line (no strip, no front lawns)
        for (const [a, b] of within(a0, b0, paved)) {
          walk.rect(sx(ROAD_HALF + KERB_W), sx(SIDEWALK_IN), a, b, KERB_H, (x, z) => [Math.abs(x) - SIDEWALK_IN, -z / 1.5]);
          walk.rect(sx(SW), sx(SW + PAVED_DEPTH), a, b, KERB_H, (x, z) => [Math.abs(x) - SIDEWALK_IN, -z / 1.5]);
          lawn.rect(sx(SW + PAVED_DEPTH), sx(GROUND_HALF), a, b, KERB_H, (x, z) => [x / 6, -z / 6]);
        }
      }
      for (const c of crosses) {
        if (!c.sides.includes(side)) continue;
        const z = c.z;
        // side street road from the main road's edge out into the fog
        road.rect(sx(ROAD_HALF), sx(SIDE_LEN), z + ROAD_HALF, z - ROAD_HALF, 0, (x, zz) => [(zz - z + ROAD_HALF) / STREET_W, Math.abs(x) / ROAD_TILE]);
        for (const e of [-1, 1]) {
          const ez = (d) => z + e * d;
          // its kerbs, strips, sidewalks; corner pads join the main sidewalk
          kerb.box(sx(ROAD_HALF), sx(SIDE_LEN), -0.1, KERB_H, ez(ROAD_HALF), ez(ROAD_HALF + KERB_W));
          walk.rect(sx(ROAD_HALF + KERB_W), sx(SW), ez(ROAD_HALF + KERB_W), ez(SW), KERB_H, (x, zz) => [Math.abs(x), -zz / 1.5]);
          strip.rect(sx(SW), sx(SIDE_LEN), ez(ROAD_HALF + KERB_W), ez(SIDEWALK_IN), KERB_H, (x, zz) => [Math.abs(zz - z) - ROAD_HALF - KERB_W, Math.abs(x) / 3.2]);
          walk.rect(sx(SW), sx(SIDE_LEN), ez(SIDEWALK_IN), ez(SW), KERB_H, (x, zz) => [Math.abs(zz - z) - SIDEWALK_IN, Math.abs(x) / 1.5]);
        }
        this._crossDecals(decal, side, z);
      }
    }
    // cross-street boxes and crosswalks over the main road
    for (const c of crosses) this._mainDecals(decal, c);
    for (const r of rails) this._railDecals(decal, r.z);
    this._roadDecals(decal, zA, zB, [...crosses, ...rails], plan);

    const roadMat = std({ map: roadTexture() }, true);
    add(road, roadMat, 'road');
    add(walk, std({ map: sidewalkTexture() }), 'sidewalk');
    add(strip, std({ map: stripTexture(), roughness: 1 }), 'strip');
    add(kerb, std({ color: curb, roughness: 0.9 }), 'kerb');
    add(lawn, std({ map: lawnTexture(), roughness: 1 }), 'lawn');
    const dm = add(decal, std({ map: noiseTexture(), vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, true), 'decals');
    dm.renderOrder = -1;
  }

  _mainDecals(q, c) {
    const white = paletteColor('asphalt.line_white');
    const asph = paletteColor('asphalt.base');
    const uv = (x, z) => [x / 4, z / 4];
    // Plain asphalt over the junction: no edge line across the side street's
    // mouth, and no centre dashes through a four-way crossing.
    const both = c.sides.length === 2;
    const s = c.sides[0];
    const x0 = both ? -ROAD_HALF : s > 0 ? 0.3 : -ROAD_HALF;
    const x1 = both ? ROAD_HALF : s > 0 ? ROAD_HALF : -0.3;
    q.rect(x0, x1, c.z + ROAD_HALF, c.z - ROAD_HALF, 0.004, uv, asph);
    // zebra crosswalks across the main road on both sides of the junction
    for (const e of [-1, 1]) {
      const zc = c.z + e * 5.1;
      for (let x = -ROAD_HALF + 0.55; x < ROAD_HALF - 0.4; x += 0.9) q.rect(x, x + 0.5, zc + 0.9, zc - 0.9, 0.006, uv, white);
    }
  }

  // The rail corridor: a crossing panel over the road, a ballast bed and a
  // rough verge out through the yards on both sides, the sidewalk crossing
  // the line on its own panel. The rails and ties themselves are Trains'.
  _railDecals(q, z) {
    const uv = (x, zz) => [x / 3, zz / 3];
    const ballast = new THREE.Color().lerpColors(paletteColor('concrete.foundation'), paletteColor('asphalt.gutter'), 0.45);
    const verge = new THREE.Color().lerpColors(paletteColor('grass.dry'), paletteColor('grass.lawn'), 0.35);
    const panel = paletteColor('concrete.foundation');
    q.rect(-ROAD_HALF, ROAD_HALF, z + 1.5, z - 1.5, 0.003, uv, panel);
    for (const side of [-1, 1]) {
      const sx = (x) => side * x;
      const FAR = 75;
      q.rect(sx(ROAD_HALF + KERB_W), sx(SIDEWALK_IN), z + 1.9, z - 1.9, KERB_H + 0.007, uv, ballast);
      q.rect(sx(SIDEWALK_IN), sx(LOT_LINE), z + 1.5, z - 1.5, KERB_H + 0.007, uv, panel);
      q.rect(sx(LOT_LINE), sx(FAR), z + 2.1, z - 2.1, KERB_H + 0.007, uv, ballast);
      for (const e of [-1, 1]) q.rect(sx(LOT_LINE), sx(FAR), z + e * 2.1, z + e * 4.9, KERB_H + 0.005, uv, verge);
    }
    // stop lines and the white X ahead of the crossing, both directions
    const white = paletteColor('asphalt.line_white');
    for (const e of [-1, 1]) {
      const zs = z + e * 4.2;
      const x0 = e > 0 ? 0.25 : -ROAD_HALF + 0.6;
      q.rect(x0, x0 + ROAD_HALF - 0.85, zs + 0.2, zs - 0.2, 0.006, uv, white);
    }
  }

  _crossDecals(q, side, z) {
    const white = paletteColor('asphalt.line_white');
    const uv = (x, zz) => [x / 4, zz / 4];
    const sx = (x) => side * x;
    // zebra across the side street, in line with the main sidewalk
    for (let d = -ROAD_HALF + 0.45; d < ROAD_HALF - 0.4; d += 0.9) q.rect(sx(4.45), sx(6.35), z + d, z + d + 0.5, 0.006, uv, white);
    // stop line across the lane arriving at the main road (drivers keep right)
    const lane = side > 0 ? -1 : 1;
    q.rect(sx(6.7), sx(7.1), z, z + lane * (ROAD_HALF - 0.3), 0.006, uv, white);
  }

  // S1b: a road with history, deterministic per plan: asphalt patches and
  // utility cuts, sealed and open cracks, faded and re-painted markings, an
  // old lane line ghosting through; worn and dirt park strips; replaced,
  // stained and cracked sidewalk flags; worn lawn at the corners. Manholes and
  // storm drains are models now (Scenery places them per row). All flat decals
  // a few mm up: nothing changes collision or ride height.
  _roadDecals(q, zA, zB, crosses, plan) {
    const r = new Rng((plan?.seed ?? 7) ^ 0x9e3779b9);
    const uv = (x, z) => [x / 3, z / 3];
    const near = (z, pad) => crosses.some((c) => Math.abs(c.z - z) < ROAD_HALF + pad);
    const base = paletteColor('asphalt.base');
    const mixc = (a, b, t) => new THREE.Color().lerpColors(typeof a === 'string' ? paletteColor(a) : a, typeof b === 'string' ? paletteColor(b) : b, t);
    // Patches: a shade off the asphalt, never a black hole; some newer (darker), some old (paler).
    const patchNew = mixc(base, 'asphalt.patch', 0.55);
    const patchOld = mixc(base, 'concrete.foundation', 0.16);
    const seam = mixc(base, 'ink', 0.45);
    const crack = mixc(base, 'ink', 0.38);
    const sealed = mixc(base, 'ink', 0.6);
    for (let z = zA - 10; z > zB; z -= 18 + r.random() * 30) {
      if (near(z, 2)) continue;
      const w = 0.7 + r.random() * 1.8;
      const d = 0.8 + r.random() * 2.4;
      const x = (r.random() - 0.5) * (STREET_W - w - 1);
      const col = r.random() < 0.5 ? patchNew : patchOld;
      // an irregular patch: two overlapping rectangles, a seam round the bigger one
      q.rect(x - w / 2 - 0.03, x + w / 2 + 0.03, z + 0.03, z - d - 0.03, 0.0025, uv, seam);
      q.rect(x - w / 2, x + w / 2, z, z - d, 0.003, uv, col);
      if (r.random() < 0.6) {
        const w2 = w * (0.4 + r.random() * 0.4);
        const x2 = x + (r.random() < 0.5 ? -1 : 1) * (w / 2);
        q.rect(x2 - w2 / 2, x2 + w2 / 2, z - d * 0.2, z - d * (0.5 + r.random() * 0.5), 0.0032, uv, col);
      }
    }
    // Utility cuts: a long trench patch across one lane, from the gutter to the crown.
    for (let z = zA - 40 - r.random() * 40; z > zB; z -= 70 + r.random() * 90) {
      if (near(z, 4)) continue;
      const s = r.random() < 0.5 ? -1 : 1;
      const w = 0.5 + r.random() * 0.4;
      const x0 = s * (ROAD_HALF - 0.1);
      const x1 = s * (0.2 + r.random() * 0.8);
      q.rect(x0, x1, z + w / 2 + 0.04, z - w / 2 - 0.04, 0.0026, uv, seam);
      q.rect(x0, x1, z + w / 2, z - w / 2, 0.0034, uv, r.random() < 0.6 ? patchNew : patchOld);
      // and the square cut where it reached the main in the middle
      if (r.random() < 0.5) q.rect(x1 - 0.6, x1 + 0.6, z + 0.6, z - 0.6, 0.0036, uv, patchNew);
    }
    // Cracks: jagged lines, open (grey) or tar-sealed (black), mostly near the gutters.
    for (let z = zA - 5; z > zB; z -= 6 + r.random() * 14) {
      if (near(z, 1)) continue;
      const edge = r.random() < 0.65;
      let x = edge ? (r.random() < 0.5 ? -1 : 1) * (ROAD_HALF - 0.4 - r.random() * 1.0) : (r.random() - 0.5) * 6;
      let zz = z;
      const col = r.random() < 0.5 ? sealed : crack;
      const wide = col === sealed ? 0.07 : 0.035;
      const n = 4 + r.int(6);
      const dir = r.random() < 0.7 ? 0 : r.random() < 0.5 ? 1 : -1; // along or across
      for (let k = 0; k < n; k++) {
        const nx = x + (dir ? dir * (0.3 + r.random() * 0.4) : (r.random() - 0.5) * 0.5);
        const nz = zz - (dir ? (r.random() - 0.5) * 0.4 : 0.3 + r.random() * 0.6);
        if (Math.abs(nx) > ROAD_HALF - 0.05) break;
        this._seg(q, x, zz, nx, nz, wide, 0.0042, col);
        x = nx;
        zz = nz;
      }
    }
    // Markings: some centre dashes worn pale, some stretches freshly re-painted
    // a little off the old line; an old edge line ghosting through.
    const yellow = paletteColor('asphalt.line_yellow');
    const faded = mixc(base, yellow, 0.4);
    const fresh = mixc(yellow, 'white', 0.25);
    const white = paletteColor('asphalt.line_white');
    const ghost = mixc(base, white, 0.22);
    for (let z = zA - 30; z > zB; z -= 60 + r.random() * 80) {
      if (near(z, 8)) continue;
      const len = 18 + r.random() * 30;
      const kind = r.random();
      if (kind < 0.4) {
        // a re-painted stretch: brighter dashes, slightly off the old centre
        const off = (r.random() - 0.5) * 0.2;
        for (let d = 0; d < len; d += 12) if (!near(z - d, 6)) q.rect(off - 0.08, off + 0.08, z - d, z - d - 4.4, 0.0045, uv, fresh);
      } else if (kind < 0.75) {
        // the old edge line, a lane narrower than today's
        const s = r.random() < 0.5 ? -1 : 1;
        const xg = s * (ROAD_HALF - 1.0 - r.random() * 0.4);
        q.rect(xg - 0.06, xg + 0.06, z, z - len, 0.0028, uv, ghost);
      } else {
        // a worn crossing-style stop bar that was never removed
        q.rect(-ROAD_HALF + 0.6, -0.3, z, z - 0.35, 0.0028, uv, faded);
      }
    }
    // Park strips: worn bare and dirt where people step off the kerb; sidewalk
    // flags replaced (paler), stained (darker), cracked.
    const dirt = mixc('grass.dry', 'foliage.mulch', 0.55);
    const bare = paletteColor('grass.dry');
    const newFlag = mixc('concrete.sidewalk', 'white', 0.3);
    const oldFlag = mixc('concrete.sidewalk', 'concrete.foundation', 0.5);
    const flagCrack = mixc('concrete.sidewalk', 'ink', 0.45);
    const Y = KERB_H + 0.004;
    for (const side of [-1, 1]) {
      const sx = (x) => side * x;
      for (let z = zA - r.random() * 10; z > zB; z -= 9 + r.random() * 22) {
        if (near(z, 3)) continue;
        // a worn patch of the strip (none where the strip is paved)
        const L = 0.8 + r.random() * 2.6;
        const col = r.random() < 0.45 ? dirt : bare;
        if ((this._paved ?? []).some(([a, b]) => z <= a + 2 && z >= b - 2)) continue;
        this._blob(q, sx(ROAD_HALF + KERB_W + 0.4), Y, z, 0.35, L / 2, col, r);
      }
      for (let z = zA - r.random() * 8; z > zB; z -= 6 + r.random() * 16) {
        if (near(z, 3)) continue;
        // one sidewalk flag (1.5 m on the 1.5 m joints)
        const z0 = Math.ceil(z / 1.5) * 1.5;
        const t = r.random();
        if (t < 0.35) q.rect(sx(SIDEWALK_IN + 0.02), sx(LOT_LINE - 0.02), z0 - 0.04, z0 - 1.46, Y, uv, newFlag);
        else if (t < 0.6) q.rect(sx(SIDEWALK_IN + 0.02), sx(LOT_LINE - 0.02), z0 - 0.04, z0 - 1.46, Y, uv, oldFlag);
        // cracks across it
        const n = 1 + r.int(3);
        let x = SIDEWALK_IN + 0.05;
        let zz = z0 - 0.2 - r.random() * 1.1;
        for (let k = 0; k < n + 2; k++) {
          const nx = Math.min(LOT_LINE - 0.05, x + 0.25 + r.random() * 0.3);
          const nz = zz + (r.random() - 0.5) * 0.4;
          this._seg(q, sx(x), zz, sx(nx), nz, 0.03, Y + 0.001, flagCrack);
          x = nx;
          zz = nz;
          if (x >= LOT_LINE - 0.06) break;
        }
      }
    }
    // Worn lawn at the corners of cross streets (people cut the corner).
    for (const c of crosses) {
      if (!c.sides) continue;
      for (const side of c.sides) for (const e of [-1, 1]) {
        if (r.random() < 0.3) continue;
        this._blob(q, side * (LOT_LINE + 0.9 + r.random() * 0.8), Y, c.z + e * (ROAD_HALF + 2.6 + r.random()), 0.7 + r.random() * 0.5, 1.2 + r.random(), r.random() < 0.5 ? dirt : bare, r);
      }
    }
  }

  /** A thin quad from (x0, z0) to (x1, z1), `w` wide, at y. */
  _seg(q, x0, z0, x1, z1, w, y, color) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * (w / 2);
    const nz = (dx / l) * (w / 2);
    const P = [[x0 - nx, y, z0 - nz], [x1 - nx, y, z1 - nz], [x1 + nx, y, z1 + nz], [x0 + nx, y, z0 + nz]];
    // keep the winding facing up
    const up = (P[1][0] - P[0][0]) * (P[3][2] - P[0][2]) - (P[1][2] - P[0][2]) * (P[3][0] - P[0][0]) < 0;
    const Q = up ? P : [P[0], P[3], P[2], P[1]];
    q.quad(...Q, [0, 1, 0], Q.map((p) => [p[0] / 3, p[2] / 3]), color);
  }

  /** An irregular flat blob (rx across, rz along) at y. */
  _blob(q, x, y, z, rx, rz, color, r) {
    const n = 10;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = 0.7 + r.random() * 0.35;
      pts.push([x + Math.cos(a) * rx * k, y, z - Math.sin(a) * rz * k]);
    }
    for (let i = 0; i < n; i += 2) {
      const P = [[x, y, z], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
      q.quad(P[0], P[1], P[2], P[3], [0, 1, 0], P.map((p) => [p[0] / 3, p[2] / 3]), color);
    }
  }

  /** A flat n-gon (fan of degenerate quads). */
  _round(q, x, z, r, y, color, n) {
    for (let i = 0; i < n; i += 2) {
      const a = (k) => (k / n) * Math.PI * 2;
      const P = (k) => [x + Math.cos(a(k)) * r, y, z - Math.sin(a(k)) * r];
      const C = [x, y, z];
      const pts = [C, P(i), P(i + 1), P(i + 2)];
      q.quad(pts[0], pts[1], pts[2], pts[3], [0, 1, 0], pts.map((p) => [p[0], p[2]]), color);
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
