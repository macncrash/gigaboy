// Targets: what the player aims at, readable from 60 m in either camera.
//
//  - a drop-zone ring on each deliverable porch, drawn at the deck's own
//    height, sized to the real catch zone (stretched along Z like the landing
//    test), pulsing; the next house in line pulses harder and brighter
//  - an order pin floating above each deliverable porch (the level's item in
//    a map pin), fading with distance; it turns into a check when delivered
//    and a cross when the house slips past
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
const CELL = { item: 0, check: 1, cross: 2 };

// ---- the pin atlas: [item pin | done check | missed cross], drawn at runtime ----
const ATLAS_W = 384;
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
    { fill: css('emit.led_green'), ring: css('white'), draw: 'check' },
    { fill: css('hazard.red'), ring: css('white'), draw: 'cross' },
  ];
  cells.forEach((c, i) => {
    const cx = i * 128 + 64;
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
  gl_PointSize = aAlpha > 0.0 ? clamp( aSize * projectionMatrix[ 1 ][ 1 ] * uScale / w, 6.0, 160.0 ) : 0.0;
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
  vec2 uv = vec2( ( gl_PointCoord.x + vCell ) / 3.0, 1.0 - gl_PointCoord.y );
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
      zone: paletteColor('emit.led_green'),
      next: paletteColor('hazard.yellow'),
      done: paletteColor('white'),
    };

    // Drop-zone rings.
    this.zones = new THREE.InstancedMesh(
      zoneGeometry(),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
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
        },
        transparent: true,
        depthWrite: false,
        depthTest: false,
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
    const e = { lot, state: 'open', t: 0, pulse: (lot.id * 0.37) % 1 };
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

    // The next house in line: nearest ahead, still open (as Session.nextLot).
    let next = null;
    for (const e of this.entries.values()) {
      if (e.state !== 'open' || e.lot.porch.z > riderZ + 2) continue;
      if (!next || e.lot.porch.z > next.lot.porch.z) next = e;
    }
    this.next = next?.lot ?? null;

    let zi = 0;
    let pi = 0;
    const r = this.radius;
    for (const e of this.entries.values()) {
      e.t += dt;
      const c = e.lot.porch;
      const ahead = riderZ - c.z;
      const isNext = e === next;
      // ---- ring ----
      let ringScale = 0;
      let ringBright = 0;
      if (e.state === 'open') {
        const w = Math.sin((this.time * (isNext ? 5.5 : 3) + e.pulse * 6.28) % 6.283);
        ringScale = 1 + w * (isNext ? 0.07 : 0.035);
        ringBright = isNext ? 1 : 0.75;
        _c.copy(isNext ? this._colors.next : this._colors.zone);
      } else if (e.state === 'done' && e.t < 0.7) {
        // Stamp: a white flash that shrinks into the deck.
        const k = e.t / 0.7;
        ringScale = 1 + 0.25 * Math.sin(k * Math.PI) - k * 0.9;
        ringBright = 1 - k * 0.5;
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
        alpha = far * behind * (isNext ? 1 : 0.85);
        if (isNext) {
          size = 1.25 + 0.08 * Math.sin(this.time * 6);
          lift = 0.12 * Math.sin(this.time * 3);
        }
      } else if (e.state === 'done') {
        cell = CELL.check;
        const k = Math.min(1, e.t / 1.6);
        alpha = (1 - k * k) * far;
        size = 1.25 + 0.5 * Math.sin(Math.min(1, e.t / 0.25) * Math.PI * 0.5) - 0.3 * k;
        lift = k * 1.2;
      } else if (e.state === 'missed') {
        cell = CELL.cross;
        const k = Math.min(1, e.t / 1.2);
        alpha = (1 - k) * far;
        size = 1.0;
        lift = -k * 0.4;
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
