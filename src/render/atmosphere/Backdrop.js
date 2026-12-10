// The world beyond the houses, so the street does not end in haze — and a
// different one for every mood (atmosphere/skylines.js).
//
//   skyline  every feature built at its true place in a virtual landscape
//            (mountains kilometres away, a city, a mill town, landmarks beside
//            the road that repeat along it). The vertex shader slides each
//            vertex along its own view ray into a shell 150-205 m out, inside
//            the chase camera's 220 m far plane: the picture is that of the
//            true landscape, so things far off barely move, a city grows as
//            you ride toward it and a water tower by the road comes nearer and
//            slides past. Built once per mood (only the current one is kept).
//   strips   tree-lines behind the back yards on both sides (|x| 60-120 m),
//            world-fixed in Z and repeated every PERIOD metres, so they slide
//            past with true parallax.
//
// Two draw calls, one small shader: palette colour x preset light, lit by
// the sun on its faces, hazed by true distance into the exact fog colour,
// windows on at night, beacons blinking. Perspective (chase) cameras only — an
// orthographic iso view never looks at the horizon.
import * as THREE from 'three';
import { Rng } from '../../core/Rng.js';
import { paletteColor } from '../MaterialLibrary.js';
import { Builder as SkyBuilder, SKYLINES, SKYLINE_FOR } from './skylines.js';

const PERIOD = 180; // strip repeat length along Z (m)
const AHEAD = 250; // strips cover at least this far ahead of the camera
const BEHIND = 60;
const WRAP_BEHIND = 320; // a repeating landmark wraps to far ahead this far behind the camera

const VERT = /* glsl */ `
attribute vec3 aAnchor;
attribute vec2 aAnim;
attribute float aGlow;
attribute float aPeriod;
uniform float uTime, uWrapBehind;
uniform vec3 uCamL; // the camera in the skyline's model space
varying vec3 vColor;
varying vec3 vN;
varying vec3 vView;
varying vec3 vLocal;
varying float vDist;
varying float vWrap;
varying float vGlow;
varying float vY;
varying float vSeed;
varying float vLand;
void main() {
  vec3 local = position;
  vec3 nrm = normal;
  if ( aAnim.x > 0.5 && aAnim.x < 1.5 ) {
    float a = uTime * aAnim.y;
    mat2 R = mat2( cos( a ), sin( a ), -sin( a ), cos( a ) );
    local.xy = R * local.xy;
    nrm.xy = R * nrm.xy;
  } else if ( aAnim.x > 1.5 ) {
    local.y += sin( uTime * 0.45 + aAnchor.x * 0.013 + aAnchor.z * 0.007 ) * aAnim.y;
  }
  vec3 anc = aAnchor;
  vWrap = 0.0;
  vLand = aPeriod > 0.0 ? 1.0 : 0.0;
  vec3 camL = uCamL;
  if ( aPeriod > 0.0 ) {
    float d = camL.z - anc.z;
    float dw = mod( d + uWrapBehind, aPeriod ) - uWrapBehind;
    anc.z = camL.z - dw;
    // fade in from the haze as it wraps round to far ahead
    vWrap = smoothstep( aPeriod - uWrapBehind - 900.0, aPeriod - uWrapBehind - 150.0, dw );
  } else if ( aPeriod < 0.0 ) {
    anc.xz += camL.xz;
  }
  vec3 w = ( modelMatrix * vec4( anc + local, 1.0 ) ).xyz;
  vec3 rel = w - cameraPosition;
  float d3 = length( rel );
  vDist = d3;
  vView = rel / max( d3, 1e-3 );
  vY = w.y;
  vLocal = position;
  vSeed = fract( sin( dot( aAnchor.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  // slide along the view ray into the 150-205 m shell (monotonic: the true
  // landscape's order and picture are kept)
  float R = d3 < 150.0 ? d3 : 150.0 + 55.0 * ( 1.0 - exp( -( d3 - 150.0 ) / 420.0 ) );
  rel *= R / max( d3, 1e-3 );
  vColor = color;
  vN = normalize( mat3( modelMatrix ) * nrm );
  vGlow = aGlow;
  gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + rel, 1.0 );
  // Z2: the whole landscape sits behind the real street in depth (a thin
  // slice just inside the far plane, ordered by true distance on a log
  // scale), so it can never draw over a real house, however far or high the
  // camera; real geometry beyond ~190 m is in full fog anyway.
  float kd = clamp( log( max( d3, 100.0 ) / 100.0 ) / log( 300.0 ), 0.0, 1.0 );
  gl_Position.z = gl_Position.w * ( 1.0 - 1.2e-4 * ( 1.0 - kd ) - 2e-6 );
}`;

const FRAG = /* glsl */ `
uniform vec3 uTint, uSunDir, uFogOut, uFogSunOut, uLampOut, uBeaconOut, uFlash;
uniform float uFogGlow, uEmit, uTime, uSat, uLow, uHazeStart, uHazeL, uHazeMax, uNear, uFar;
varying float vLand;
varying vec3 vColor;
varying vec3 vN;
varying vec3 vView;
varying vec3 vLocal;
varying float vDist;
varying float vWrap;
varying float vGlow;
varying float vY;
varying float vSeed;
float h2( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
void main() {
  vec3 c = vColor;
  c = mix( vec3( dot( c, vec3( 0.299, 0.587, 0.114 ) ) ), c, uSat );
  c *= uTint;
  // faces turned to the sun are lit, the rest in shade
  vec3 n = normalize( vN );
  if ( dot( n, vView ) > 0.0 ) n = -n;
  c *= 0.68 + 0.45 * max( dot( n, uSunDir ), 0.0 ) + 0.08 * n.y;
  c *= mix( 0.82, 1.06, smoothstep( -4.0, 30.0, vY ) );
  // looking into a low sun, things turn to silhouettes
  vec2 vh = normalize( vView.xz + vec2( 1e-5 ) );
  vec2 sh = normalize( uSunDir.xz + vec2( 1e-5 ) );
  c *= 1.0 - 0.4 * uLow * pow( max( dot( vh, sh ), 0.0 ), 2.0 );
  // windows: placed quads (0.5 / 1) or a facade pattern (4) that fades to its
  // average where the windows would be smaller than a pixel
  float lit = 0.0;
  float glass = 0.0;
  if ( vGlow > 3.5 ) {
    vec2 cell = vec2( ( vLocal.x + vLocal.z ) / 3.6, vLocal.y / 3.4 );
    vec2 fw = fwidth( cell );
    vec2 f = fract( cell );
    float win = step( 0.22, f.x ) * step( f.x, 0.78 ) * step( 0.25, f.y ) * step( f.y, 0.8 );
    float on = step( 0.48, h2( floor( cell ) + vSeed * 31.0 ) );
    float k = smoothstep( 0.25, 0.7, max( fw.x, fw.y ) );
    // too small for windows: lit and dark blocks of a few floors instead
    vec2 cb = cell / vec2( 1.5, 2.0 );
    float onB = step( 0.55, h2( floor( cb ) + vSeed * 17.0 ) );
    float kb = smoothstep( 0.35, 0.9, max( fw.x, fw.y ) / 1.5 );
    float far = mix( 0.12 + 0.7 * onB, 0.38, kb );
    glass = mix( win, 0.31, k );
    lit = mix( win * on, far * 0.5, k );
  } else if ( vGlow > 0.25 && vGlow < 1.5 ) {
    glass = 1.0;
    lit = step( 0.75, vGlow );
  }
  c *= 1.0 - 0.45 * glass;
  gl_FragColor = vec4( c, 1.0 );
  #include <colorspace_fragment>
  float hz = uHazeMax * ( 1.0 - exp( -max( vDist - uHazeStart, 0.0 ) / uHazeL ) );
  // the foot melts into the ground haze
  hz = mix( 1.0, hz, smoothstep( -18.0, 6.0, vY ) );
  hz = max( hz, vWrap );
  // Z2: landmarks by the road are in the street's own air: at least the fog
  // the houses get at that true distance (a little less, so they still read)
  float fs = clamp( ( vDist - uNear ) / ( uFar - uNear ), 0.0, 1.0 );
  hz = max( hz, vLand * fs * fs * ( 3.0 - 2.0 * fs ) * 0.8 );
  float s = max( dot( vView, uSunDir ), 0.0 );
  vec3 fogc = mix( uFogOut, uFogSunOut, uFogGlow * ( pow( s, 6.0 ) * 0.7 + pow( s, 32.0 ) * 0.3 ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogc, hz );
  gl_FragColor.rgb += uFlash * ( 1.0 - hz * 0.5 ) * 0.35;
  // lamps: windows glow, beacons blink, strobes flash
  float beacon = step( 1.5, vGlow ) * step( vGlow, 2.5 );
  float strobe = step( 2.5, vGlow ) * step( vGlow, 3.5 );
  float on = lit + beacon * step( 0.5, fract( uTime * 0.6 + vSeed ) ) + strobe * step( 0.93, fract( uTime * 0.9 + vSeed ) ) * 1.5;
  vec3 lamp = mix( uLampOut, uBeaconOut, beacon );
  lamp = mix( lamp, vec3( 1.0 ), strobe );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, lamp, clamp( on * uEmit * 1.5 * ( 1.0 - hz * 0.6 ), 0.0, 1.0 ) );
}`;

// Strips: plain tree-lines in the street's own distance fog.
const STRIP_VERT = /* glsl */ `
attribute float aHaze;
varying vec3 vColor;
varying vec3 vWorld;
varying float vHaze;
varying float vY;
void main() {
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vWorld = w.xyz;
  vColor = color;
  vHaze = aHaze;
  vY = position.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const STRIP_FRAG = /* glsl */ `
uniform vec3 uTint, uSunDir, uFogOut, uFogSunOut, uFlash;
uniform float uFogGlow, uSat, uLow, uNear, uFar;
varying vec3 vColor;
varying vec3 vWorld;
varying float vHaze;
varying float vY;
void main() {
  vec3 c = vColor;
  c = mix( vec3( dot( c, vec3( 0.299, 0.587, 0.114 ) ) ), c, uSat );
  c *= uTint;
  c *= mix( 0.78, 1.08, smoothstep( -2.0, 22.0, vY ) );
  vec3 rel = vWorld - cameraPosition;
  float dist = length( rel );
  vec3 v = rel / dist;
  vec2 vh = normalize( v.xz + vec2( 1e-5 ) );
  vec2 sh = normalize( uSunDir.xz + vec2( 1e-5 ) );
  c *= 1.0 - 0.4 * uLow * pow( max( dot( vh, sh ), 0.0 ), 2.0 );
  gl_FragColor = vec4( c, 1.0 );
  #include <colorspace_fragment>
  float f = clamp( ( dist - uNear ) / ( uFar - uNear ), 0.0, 1.0 );
  float hz = f * f * ( 3.0 - 2.0 * f ) * 0.85;
  hz = mix( 1.0, hz, smoothstep( -5.0, 5.0, vY ) );
  float s = max( dot( v, uSunDir ), 0.0 );
  vec3 fogc = mix( uFogOut, uFogSunOut, uFogGlow * ( pow( s, 6.0 ) * 0.7 + pow( s, 32.0 ) * 0.3 ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogc, hz );
  gl_FragColor.rgb += uFlash * ( 1.0 - hz ) * 0.2;
}`;

// ---- strip geometry ---------------------------------------------------------

class Builder {
  constructor() {
    this.pos = []; this.col = []; this.haze = [];
  }
  tri(a, b, c, color, haze) {
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) { this.col.push(color.r, color.g, color.b); this.haze.push(haze); }
  }
  quad(a, b, c, d, color, haze) {
    this.tri(a, b, c, color, haze);
    this.tri(a, c, d, color, haze);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aHaze', new THREE.Float32BufferAttribute(this.haze, 1));
    return g;
  }
}

const pal = (k) => paletteColor(k);
const mixc = (a, b, t) => a.clone().lerp(b, t);

// Heights along a run of length `len` sampled every `step` m: a base profile
// plus rounded tree crowns where `wooded(s)` says so. Periodic when `wrap`.
function canopy(rng, len, step, base, wooded, { w0 = 2.2, w1 = 4.2, h0 = 3, h1 = 7, wrap = false } = {}) {
  const n = Math.round(len / step);
  const h = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) h[i] = base(i * step);
  let s = rng.range(0, 3);
  while (s < len) {
    const w = rng.range(w0, w1);
    if (wooded(s)) {
      const top = rng.range(h0, h1) * (0.75 + 0.5 * Math.min(1, wooded(s)));
      const b = base(s);
      const pointy = rng.random() < 0.22; // a conifer among the round crowns
      for (let j = -Math.ceil(w / step); j <= Math.ceil(w / step); j++) {
        let i = Math.round(s / step) + j;
        if (wrap) i = ((i % n) + n) % n;
        if (i < 0 || i > n) continue;
        const x = (i * step - s) / w;
        const x2 = wrap ? ((((i * step - s) % len) + len * 1.5) % len - len / 2) / w : x;
        if (Math.abs(x2) >= 1) continue;
        const y = pointy ? b + top * 1.25 * (1 - Math.abs(x2)) : b + top * Math.sqrt(1 - x2 * x2) * (0.85 + 0.15 * (1 - x2 * x2));
        if (y > h[i]) h[i] = y;
      }
      if (wrap) h[n] = h[0];
    }
    s += w * rng.range(0.9, 1.5);
  }
  return h;
}

function buildStrips() {
  const b = new Builder();
  const rng = new Rng(4421);
  const rows = [
    // x, base height fn, crown sizes, colours, how wooded
    { x: 60, base: () => 0, w0: 2.6, w1: 4.6, h0: 4.5, h1: 8, c: ['foliage.oak', 'foliage.maple', 'foliage.lime'], dens: 0.62 },
    { x: 84, base: (s) => 1.5 + 1.5 * Math.sin((s / PERIOD) * Math.PI * 2 * 2 + 1), w0: 3, w1: 5.5, h0: 5, h1: 9, c: ['foliage.hedge', 'foliage.pine', 'foliage.maple'], dens: 0.9 },
    { x: 118, base: (s) => 4 + 3 * Math.sin((s / PERIOD) * Math.PI * 2 + 2) + 1.2 * Math.sin((s / PERIOD) * Math.PI * 6), w0: 3, w1: 5, h0: 3.5, h1: 6.5, c: ['foliage.pine', 'foliage.hedge'], dens: 0.75 },
  ];
  const step = 1.2;
  const copies = Math.ceil((AHEAD + BEHIND + PERIOD) / PERIOD);
  for (const row of rows) {
    for (const side of [-1, 1]) {
      // gaps between groves: a periodic mask
      const ph = rng.range(0, 6);
      const wooded = (s) => {
        const m = Math.sin((s / PERIOD) * Math.PI * 2 * 3 + ph) + 0.6 * Math.sin((s / PERIOD) * Math.PI * 2 * 7 + ph * 2);
        return m > 1 - row.dens * 2 ? 1 : 0;
      };
      const h = canopy(rng, PERIOD, step, row.base, wooded, { w0: row.w0, w1: row.w1, h0: row.h0, h1: row.h1, wrap: true });
      const n = h.length - 1;
      const cols = row.c.map(pal);
      const ground = mixc(pal('grass.shade'), pal('foliage.hedge'), 0.3);
      const x = side * row.x;
      for (let k = 0; k < copies; k++) {
        const z0 = BEHIND + PERIOD - k * PERIOD; // copy k covers [z0 - PERIOD, z0]
        for (let i = 0; i < n; i++) {
          const za = z0 - i * step, zb = z0 - (i + 1) * step;
          const ba = row.base(i * step), bb = row.base((i + 1) * step);
          b.quad([x, -3, za], [x, -3, zb], [x, bb, zb], [x, ba, za], ground, -1);
          if (h[i] > ba + 0.05 || h[i + 1] > bb + 0.05) {
            const c = cols[(i * 7 + k * 0 + Math.floor(i / 5)) % cols.length];
            b.quad([x, ba, za], [x, bb, zb], [x, h[i + 1], zb], [x, h[i], za], c, -1);
          }
        }
      }
    }
  }
  return b.geometry();
}

// ---- the system -----------------------------------------------------------

const _c = new THREE.Color();
const _h = new THREE.Color();
const toOut = (target, color) => target.copy(color).convertLinearToSRGB();

function buildSkyline(name) {
  const b = new SkyBuilder();
  const fn = SKYLINES[name] ?? SKYLINES.valley;
  fn(b, new Rng(9177 + name.length * 131));
  return b.geometry();
}

export class Backdrop {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      uTint: { value: new THREE.Color(1, 1, 1) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uFogOut: { value: new THREE.Color() }, uFogSunOut: { value: new THREE.Color() },
      uLampOut: { value: new THREE.Color() }, uBeaconOut: { value: new THREE.Color() }, uFlash: { value: new THREE.Color(0, 0, 0) },
      uFogGlow: { value: 0 }, uEmit: { value: 0 }, uTime: { value: 0 }, uSat: { value: 1 }, uLow: { value: 0 },
      uNear: { value: 50 }, uFar: { value: 250 },
      uHazeStart: { value: 150 }, uHazeL: { value: 1800 }, uHazeMax: { value: 0.85 },
      uWrapBehind: { value: WRAP_BEHIND }, uCamL: { value: new THREE.Vector3() },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG,
      vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false,
    });
    this.stripMaterial = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: STRIP_VERT, fragmentShader: STRIP_FRAG,
      vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false,
    });
    this.skylineName = null;
    this.ring = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.strips = new THREE.Mesh(buildStrips(), this.stripMaterial);
    for (const m of [this.ring, this.strips]) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = true;
      m.castShadow = m.receiveShadow = false;
    }
    this.ring.name = 'backdrop_skyline';
    this.strips.name = 'backdrop_strips';
    this.group = new THREE.Group();
    this.group.name = 'backdrop';
    this.group.add(this.ring, this.strips);
    scene.add(this.group);
  }

  /** Build the mood's skyline (keeps only the current one). */
  _skyline(name) {
    if (name === this.skylineName) return;
    this.skylineName = name;
    this.ring.geometry.dispose();
    this.ring.geometry = buildSkyline(name);
  }

  apply(p, { variety = true, name = null } = {}) {
    const u = this.uniforms;
    const sun = new THREE.Vector3(...p.sun.dir).normalize();
    u.uSunDir.value.copy(sun);
    // Approximate the scene's light on a distant vertical surface: sky fill
    // plus some sun, in the presets' calibration (see presets.js).
    const bd = p.backdrop ?? {};
    _c.set(p.hemi.sky).multiplyScalar((p.hemi.intensity / Math.PI) * 0.95);
    _h.set(p.sun.color).multiplyScalar((p.sun.intensity / Math.PI) * 0.3 * Math.max(0.25, Math.sqrt(1 - sun.y * sun.y)));
    u.uTint.value.copy(_c).add(_h).multiplyScalar(bd.light ?? 1);
    u.uSat.value = bd.sat ?? 1;
    u.uLow.value = THREE.MathUtils.clamp(1 - sun.y / 0.6, 0, 1) * (p.sun.disc > 0 ? 1 : 0);
    toOut(u.uFogOut.value, _c.set(p.fog.color));
    toOut(u.uFogSunOut.value, _c.set(p.fog.sunColor ?? p.sun.color));
    u.uFogGlow.value = p.fog.glow ?? 0.4;
    toOut(u.uLampOut.value, paletteColor('emit.lamp'));
    toOut(u.uBeaconOut.value, paletteColor('emit.led_red'));
    u.uEmit.value = p.emit ?? 0;
    u.uNear.value = p.fog.near;
    u.uFar.value = p.fog.far;
    u.uHazeStart.value = bd.hazeStart ?? 150;
    u.uHazeL.value = bd.hazeL ?? 1800;
    u.uHazeMax.value = bd.hazeMax ?? 0.85;
    // every mood its own town ('backdropVariety' off: the morning valley everywhere)
    this._skyline(variety ? (bd.skyline ?? SKYLINE_FOR[name] ?? 'valley') : 'valley');
    this.mirror = !!bd.mirror;
    this.ring.scale.x = this.mirror ? -1 : 1;
    this.strips.scale.x = this.mirror ? -1 : 1;
  }

  /** Lightning: a flash (0..1) brightens the silhouettes. */
  setFlash(k, color) {
    this.uniforms.uFlash.value.copy(color).multiplyScalar(k);
  }

  update(dt, camera) {
    this.uniforms.uTime.value += dt;
    const persp = !!camera?.isPerspectiveCamera;
    this.group.visible = persp;
    if (!persp) return;
    const cp = camera.position;
    this.uniforms.uCamL.value.set(this.mirror ? -cp.x : cp.x, cp.y, cp.z);
    const w = ((cp.z % PERIOD) + PERIOD) % PERIOD;
    this.strips.position.set(0, 0, cp.z - w);
  }

  dispose() {
    this.scene.remove(this.group);
    this.ring.geometry.dispose();
    this.strips.geometry.dispose();
    this.material.dispose();
    this.stripMaterial.dispose();
  }
}
