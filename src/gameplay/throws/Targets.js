// Targets: what the player aims at — one marker language, readable at a glance.
//
//  - the NEXT order: an orange ring on its porch (sized to the real catch
//    zone, stretched along Z like the landing test, pulsing) and a full,
//    bobbing order pin above it
//  - the order after it on each side: a quiet cream ring and a smaller pin
//  - the two after those on each side: a small dot, nothing else; anything
//    farther shows nothing (no stack of pins at the vanishing point)
//  - delivered: the pin turns into a check and rises away; slipped past: a
//    small cross that sinks
// Ring and pin colours come from the palette; neither is green (green is the
// aim arc's "on target"). Pins are depth-tested (with a small pull toward the
// camera so their own porch roof does not hide them): a train or a building
// in front of a pin hides it.
//
// Both are one draw call each (an InstancedMesh and a Points cloud), whatever
// the number of houses.
import * as THREE from 'three';
import { paletteColor } from '../../render/MaterialLibrary.js';
import { FOG_UNIFORM } from '../../render/atmosphere/fogChunks.js';
import { Z_SCALE } from '../../world/layout.js';

const MAX = 48;
const PIN_H = 2.7; // pin height above the porch deck
const PIN_FADE_NEAR = 85; // pins fade out beyond this (m ahead) ...
const PIN_FADE_FAR = 115; // ... and are gone here
const CELL = { item: 0, check: 1, cross: 2, dot: 3 };
const CELLS = 4;
const FULL_PINS = 2; // per side: the next two open orders get a full pin + ring
const DOTS = 2; // per side: the two after those get a dot
const DOT_AHEAD = 75; // m: dots only this close
const RING_AHEAD = 60; // m: secondary rings only this close
const PIN_DEPTH_PULL = 2.5; // m: pins win the depth test against things this close behind them

// ---- the pin atlas: [item pin | done check | missed cross | dot], drawn at runtime ----
const ATLAS_W = 512;
const ATLAS_H = 128;

function pinPath(g, cx, r) {
  // A map pin: a disc with a point underneath.
  g.beginPath();
  g.arc(cx, 50, r, Math.PI * 0.8, Math.PI * 0.2, false);
  g.lineTo(cx, 122);
  g.closePath();
}

function drawAtlas(canvas, icon) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, ATLAS_W, ATLAS_H);
  const css = (k) => `#${paletteColor(k).getHexString()}`;
  const cells = [
    { fill: css('white'), ring: css('paint.gig_orange'), draw: 'icon' },
    { fill: css('grass.shade'), ring: css('white'), draw: 'check' },
    { fill: css('hazard.red'), ring: css('white'), draw: 'cross' },
    { fill: css('paint.gig_orange'), ring: css('white'), draw: 'dot' },
  ];
  cells.forEach((c, i) => {
    const cx = i * 128 + 64;
    if (c.draw === 'dot') {
      // A plain round dot: a far order, no pin.
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.35)';
      g.shadowBlur = 5;
      g.beginPath();
      g.arc(cx, 64, 40, 0, Math.PI * 2);
      g.fillStyle = c.ring;
      g.fill();
      g.restore();
      g.beginPath();
      g.arc(cx, 64, 29, 0, Math.PI * 2);
      g.fillStyle = c.fill;
      g.fill();
      return;
    }
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.35)';
    g.shadowBlur = 6;
    g.shadowOffsetY = 2;
    pinPath(g, cx, 44);
    g.fillStyle = c.ring;
    g.fill();
    g.restore();
    g.beginPath();
    g.arc(cx, 50, 34, 0, Math.PI * 2);
    g.fillStyle = c.fill;
    g.fill();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = css('white');
    g.lineWidth = 11;
    if (c.draw === 'icon') {
      g.font = '44px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(icon, cx, 53);
    } else if (c.draw === 'check') {
      g.beginPath();
      g.moveTo(cx - 16, 52);
      g.lineTo(cx - 4, 64);
      g.lineTo(cx + 18, 38);
      g.stroke();
    } else {
      g.beginPath();
      g.moveTo(cx - 14, 36);
      g.lineTo(cx + 14, 64);
      g.moveTo(cx + 14, 36);
      g.lineTo(cx - 14, 64);
      g.stroke();
    }
  });
}

const PIN_HOLD = 22; // m
const PIN_ISO = '0.42'; // orthographic size divisor
const PIN_VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute float aCell;
uniform float uScale;
uniform float uMax;
varying float vAlpha;
varying float vCell;
#include <common>
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  // Perspective: shrink with distance only up to PIN_HOLD m, then hold the
  // size so a pin still reads from far down the street. Orthographic: a
  // fixed world size, larger (the iso view is zoomed out).
  float w = isPerspectiveMatrix( projectionMatrix ) ? clamp( -mvPosition.z, 0.1, ${PIN_HOLD}.0 ) : ${PIN_ISO};
  gl_PointSize = aAlpha > 0.0 ? clamp( aSize * projectionMatrix[ 1 ][ 1 ] * uScale / w, 6.0, uMax ) : 0.0;
  // Depth: pulled ${PIN_DEPTH_PULL} m toward the camera, so the pin's own porch roof or a
  // street tree right behind it never hides it, but a train or a house in front does.
  vec4 mvD = mvPosition;
  if ( isPerspectiveMatrix( projectionMatrix ) ) mvD.xyz *= max( 0.05, 1.0 - ${PIN_DEPTH_PULL} / max( length( mvD.xyz ), 0.1 ) );
  else mvD.z += ${PIN_DEPTH_PULL};
  vec4 clipD = projectionMatrix * mvD;
  gl_Position.z = clipD.z / clipD.w * gl_Position.w;
  vAlpha = aAlpha;
  vCell = aCell;
  #include <fog_vertex>
}`;

const PIN_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying float vAlpha;
varying float vCell;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 uv = vec2( ( gl_PointCoord.x + vCell ) / ${CELLS}.0, 1.0 - gl_PointCoord.y );
  vec4 c = texture2D( uMap, uv );
  float a = c.a * vAlpha;
  if ( a < 0.02 ) discard;
  gl_FragColor = vec4( c.rgb, a );
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// A flat ring with a faint filled centre (vertex alpha), lying in XZ.
function zoneGeometry() {
  const seg = 48;
  const pos = [];
  const col = [];
  const idx = [];
  const radii = [
    [0.0, 0.16],
    [0.7, 0.16],
    [0.82, 1.0],
    [1.0, 1.0],
  ];
  for (const [r, a] of radii) {
    for (let i = 0; i < seg; i++) {
      const t = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(t) * r, 0, Math.sin(t) * r);
      col.push(1, 1, 1, a);
    }
  }
  for (let ring = 0; ring < radii.length - 1; ring++) {
    if (ring === 1) continue; // gap between the fill and the band
    for (let i = 0; i < seg; i++) {
      const a = ring * seg + i;
      const b = ring * seg + ((i + 1) % seg);
      const c = (ring + 1) * seg + i;
      const d = (ring + 1) * seg + ((i + 1) % seg);
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

const nearestFirst = (a, b) => b.lot.porch.z - a.lot.porch.z;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

export class Targets {
  constructor(scene) {
    this.scene = scene;
    this.entries = new Map(); // lot -> entry
    this.list = [];
    this.next = null;
    this.icon = '📦';
    this.radius = 1.3;
    this.time = 0;
    this._colors = {
      zone: paletteColor('trim.cream'),
      next: paletteColor('paint.gig_orange'),
      done: paletteColor('white'),
    };
    this._open = []; // reused: open entries ahead, nearest first

    // Drop-zone rings.
    this.zones = new THREE.InstancedMesh(
      zoneGeometry(),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true, // (transparent + DoubleSide would draw twice and re-resolve its program every frame)
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
        toneMapped: false,
        fog: false,
      }),
      MAX
    );
    this.zones.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.zones.count = 0;
    this.zones.frustumCulled = false;
    this.zones.renderOrder = 20;
    this.zones.name = 'r4_dropzones';
    scene.add(this.zones);

    // Order pins.
    this.canvas = document.createElement('canvas');
    this.canvas.width = ATLAS_W;
    this.canvas.height = ATLAS_H;
    drawAtlas(this.canvas, this.icon);
    this.atlas = new THREE.CanvasTexture(this.canvas);
    this.atlas.colorSpace = THREE.SRGBColorSpace;
    this.atlas.generateMipmaps = false;
    this.atlas.minFilter = THREE.LinearFilter;
    const g = new THREE.BufferGeometry();
    this._pinPos = new Float32Array(MAX * 3);
    this._pinSize = new Float32Array(MAX);
    this._pinAlpha = new Float32Array(MAX);
    this._pinCell = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this._pinPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this._pinSize, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this._pinAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCell', new THREE.BufferAttribute(this._pinCell, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.pins = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        vertexShader: PIN_VERT,
        fragmentShader: PIN_FRAG,
        uniforms: {
          ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
          gbFog: FOG_UNIFORM,
          uMap: { value: this.atlas },
          uScale: { value: 360 },
          uMax: { value: 64 }, // px: a pin right beside the camera never fills the screen
        },
        transparent: true,
        depthWrite: false,
        depthTest: true,
        fog: true,
      })
    );
    this.pins.frustumCulled = false;
    this.pins.renderOrder = 30;
    this.pins.name = 'r4_pins';
    const size = new THREE.Vector2();
    this.pins.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(size);
      this.pins.material.uniforms.uScale.value = size.y * 0.5;
      this.pins.material.uniforms.uMax.value = Math.max(24, size.y * 0.09);
    };
    scene.add(this.pins);
  }

  /** Per shift: the level's item icon and the catch radius the rings show. */
  begin({ icon, radius }) {
    this.reset();
    this.radius = radius;
    if (icon && icon !== this.icon) {
      this.icon = icon;
      drawAtlas(this.canvas, icon);
      this.atlas.needsUpdate = true;
    }
  }

  /** A deliverable lot now exists: give it a ring and a pin. */
  _adopt(lot) {
    const e = { lot, state: 'open', t: 0, rank: -1, pulse: (lot.id * 0.37) % 1 };
    // The old flat pad (built by Lots) is replaced by the ring.
    if (lot.porchMesh) lot.porchMesh.visible = false;
    this.entries.set(lot, e);
    return e;
  }

  delivered(lot) {
    const e = this.entries.get(lot);
    if (e && e.state === 'open') {
      e.state = 'done';
      e.t = 0;
    }
  }

  missed(lot) {
    const e = this.entries.get(lot);
    if (e && e.state === 'open') {
      e.state = 'missed';
      e.t = 0;
    }
  }

  /** Sync with the street's lots and animate. `riderZ` = rider z. */
  update(dt, lots, riderZ) {
    this.time += dt;
    // Adopt new lots; forget culled ones.
    const seen = this._seen || (this._seen = new Set());
    seen.clear();
    for (const lot of lots) {
      if (!lot.deliverable || !lot.porch) continue;
      seen.add(lot);
      let e = this.entries.get(lot);
      if (!e) e = this._adopt(lot);
      if (e.state === 'open' && lot.used) this.missed(lot); // spent without a delivery (a window)
      if (e.state === 'open' && lot.missed) this.missed(lot);
    }
    for (const lot of this.entries.keys()) if (!seen.has(lot)) this.entries.delete(lot);

    // The next house in line: nearest ahead, still open, nothing already in
    // the air toward it. Then rank the open orders ahead per side.
    const open = this._open;
    open.length = 0;
    let next = null;
    for (const e of this.entries.values()) {
      e.rank = -1;
      if (e.state !== 'open' || e.lot.porch.z > riderZ + 2) continue;
      open.push(e);
      if (e.lot.pending > 0) continue;
      if (!next || e.lot.porch.z > next.lot.porch.z) next = e;
    }
    open.sort(nearestFirst);
    let nl = 0;
    let nr = 0;
    for (const e of open) e.rank = e.lot.porch.x < 0 ? nl++ : nr++;
    this.next = next?.lot ?? null;

    let zi = 0;
    let pi = 0;
    const r = this.radius;
    for (const e of this.entries.values()) {
      e.t += dt;
      const c = e.lot.porch;
      const ahead = riderZ - c.z;
      const isNext = e === next;
      const full = isNext || (e.rank >= 0 && e.rank < FULL_PINS);
      const dot = !full && e.rank >= FULL_PINS && e.rank < FULL_PINS + DOTS && ahead < DOT_AHEAD;
      // ---- ring ----
      let ringScale = 0;
      let ringBright = 0;
      if (e.state === 'open' && (isNext || (full && ahead < RING_AHEAD))) {
        const w = Math.sin((this.time * (isNext ? 5.5 : 3) + e.pulse * 6.28) % 6.283);
        ringScale = 1 + w * (isNext ? 0.07 : 0.03);
        ringBright = isNext ? 1 : 0.55;
        _c.copy(isNext ? this._colors.next : this._colors.zone);
      } else if (e.state === 'done' && e.t < 0.7) {
        // Stamp: a white flash that shrinks into the deck.
        const k = e.t / 0.7;
        ringScale = 1 - k * k;
        ringBright = 0.8 - k * 0.4;
        _c.copy(this._colors.done);
      }
      if (ringScale > 0.02 && ahead > -12) {
        _c.multiplyScalar(ringBright);
        _p.set(c.x, c.y + 0.012, c.z);
        _s.set(r * ringScale, 1, r * Z_SCALE * ringScale);
        _m.compose(_p, _q.identity(), _s);
        this.zones.setMatrixAt(zi, _m);
        this.zones.setColorAt(zi, _c);
        zi++;
      }
      // ---- pin ----
      let alpha = 0;
      let size = 0.8;
      let cell = CELL.item;
      let lift = 0;
      const dist = Math.max(0, ahead);
      const far = 1 - THREE.MathUtils.smoothstep(dist, PIN_FADE_NEAR, PIN_FADE_FAR);
      const behind = THREE.MathUtils.smoothstep(ahead, -1, 3); // gone once you pass it
      if (e.state === 'open') {
        if (isNext) {
          alpha = far * behind;
          size = 1.15 + 0.07 * Math.sin(this.time * 6);
          lift = 0.12 * Math.sin(this.time * 3);
        } else if (full) {
          alpha = far * behind * 0.9;
          size = 0.78;
        } else if (dot) {
          alpha = far * behind * 0.85;
          size = 0.32;
          cell = CELL.dot;
          lift = -0.6;
        }
      } else if (e.state === 'done') {
        cell = CELL.check;
        const k = Math.min(1, e.t / 1.4);
        alpha = (1 - k * k) * far;
        size = 1.1 + 0.4 * Math.sin(Math.min(1, e.t / 0.25) * Math.PI * 0.5) - 0.3 * k;
        lift = k * 1.2;
      } else if (e.state === 'missed') {
        cell = CELL.cross;
        const k = Math.min(1, e.t / 0.9);
        alpha = (1 - k) * far * 0.9;
        size = 0.6;
        lift = -k * 0.6;
      }
      if (alpha > 0.01 && pi < MAX) {
        const o = pi * 3;
        this._pinPos[o] = c.x;
        this._pinPos[o + 1] = c.y + PIN_H + lift;
        this._pinPos[o + 2] = c.z;
        this._pinSize[pi] = size;
        this._pinAlpha[pi] = alpha;
        this._pinCell[pi] = cell;
        pi++;
      }
    }
    this.zones.count = zi;
    if (zi) {
      this.zones.instanceMatrix.needsUpdate = true;
      this.zones.instanceColor.needsUpdate = true;
    }
    const g = this.pins.geometry;
    g.setDrawRange(0, pi);
    for (const k of ['position', 'aSize', 'aAlpha', 'aCell']) g.attributes[k].needsUpdate = true;
  }

  reset() {
    for (const e of this.entries.values()) if (e.lot.porchMesh) e.lot.porchMesh.visible = true;
    this.entries.clear();
    this.next = null;
    this.zones.count = 0;
    this.pins.geometry.setDrawRange(0, 0);
  }

  dispose() {
    this.reset();
    this.scene.remove(this.zones, this.pins);
    this.zones.geometry.dispose();
    this.zones.material.dispose();
    this.zones.dispose();
    this.pins.geometry.dispose();
    this.pins.material.dispose();
    this.atlas.dispose();
  }
}
