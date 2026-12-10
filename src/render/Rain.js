// Rain: falling streaks, splashes on the ground and distant lightning.
//
//   streaks   one instanced ribbon per drop (one draw call). Drops live in a
//             box around the camera but are wrapped in WORLD space, so they
//             stay put as the camera moves through them; each ribbon is drawn
//             along the drop's velocity RELATIVE to the camera, so riding
//             fast slants and stretches the rain toward you (chase) and it
//             falls as short slanted dashes from above (iso).
//   splashes  small expanding rings on the road / pavement around the rider,
//             each re-seeded at a new spot every cycle (one draw call).
//   lightning a flash envelope (two quick pulses) every 9-22 s; Atmosphere
//             adds it to the sky, the fill light and the backdrop.
//
// Counts follow the quality tier (instanceCount; no rebuild, no recompile).
// Presentation only: its timing uses its own Rng, never gameplay's.
import * as THREE from 'three';
import { Rng } from '../core/Rng.js';
import { KERB_H, ROAD_HALF } from '../world/layout.js';

const DROPS = { high: 5200, medium: 2400, low: 520 };
const SPLASH = { high: 700, medium: 380, low: 90 };
const MAX_DROPS = DROPS.high;
const MAX_SPLASH = SPLASH.high;

const DROP_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uCenter, uBox, uVel, uViewDir;
uniform vec2 uWind;
uniform float uTime, uFall, uExpo, uWidth, uOrtho;
varying float vAlong;
varying float vAcross;
varying float vFade;
void main() {
	vec3 lo = uCenter - uBox;
	vec3 p = aSeed.xyz * 2.0 * uBox;
	float fall = uFall * ( 0.8 + 0.4 * aSeed.w );
	p += vec3( uWind.x, -fall, uWind.y ) * uTime;
	p = mod( p - lo, 2.0 * uBox ) + lo;
	// streak along the drop's velocity relative to the camera
	vec3 v = vec3( uWind.x, -fall, uWind.y ) - uVel;
	float speed = length( v );
	vec3 dir = v / max( speed, 1e-3 );
	float len = clamp( speed * uExpo, 0.25, 2.2 ) * ( 0.7 + 0.6 * fract( aSeed.w * 13.7 ) );
	vec3 toCam = uOrtho > 0.5 ? -uViewDir : normalize( cameraPosition - p );
	vec3 side = normalize( cross( dir, toCam ) + vec3( 1e-4, 0.0, 0.0 ) );
	float dist = length( cameraPosition - p );
	// thin far drops stay a pixel or so wide instead of vanishing
	float w = uWidth * ( uOrtho > 0.5 ? 2.2 : max( 1.0, dist * 0.08 ) );
	vec3 wp = p + dir * len * position.y + side * w * position.x;
	vAlong = position.y;
	vAcross = position.x;
	vFade = uOrtho > 0.5 ? 1.0 : smoothstep( 1.6, 4.5, dist ) * ( 1.0 - smoothstep( 16.0, 34.0, dist ) );
	gl_Position = projectionMatrix * viewMatrix * vec4( wp, 1.0 );
	// drops right at the lens (huge, nearly transparent) or lost in the haze cost fill for
	// nothing: drop them outside the clip volume
	if ( uOrtho < 0.5 && ( dist < 1.6 || dist > 34.0 ) ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}`;

const DROP_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying float vAlong;
varying float vAcross;
varying float vFade;
void main() {
	float a = ( 1.0 - abs( vAcross ) ) * smoothstep( 0.0, 0.35, vAlong ) * smoothstep( 1.0, 0.6, vAlong );
	gl_FragColor = vec4( uColor, a * uAlpha * vFade );
	#include <colorspace_fragment>
}`;

const SPLASH_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uCenter;
uniform vec2 uHalf;
uniform vec3 uVel;
uniform float uTime, uRoadHalf, uKerb;
varying vec2 vUv;
varying float vLife;
float h1( float n ) { return fract( sin( n ) * 43758.5453 ); }
void main() {
	float period = 0.45 + 0.35 * aSeed.w;
	float t = uTime / period + aSeed.z;
	float cyc = floor( t );
	vLife = fract( t );
	// a new spot every cycle
	vec2 r = vec2( h1( cyc * 12.9898 + aSeed.x * 78.2 ), h1( cyc * 39.346 + aSeed.y * 11.1 ) );
	// where the box was when this splash began: it stays put while the rider moves on
	vec2 xz = uCenter.xz - uVel.xz * ( vLife * period ) + ( r * 2.0 - 1.0 ) * uHalf;
	float y = abs( xz.x ) > uRoadHalf ? uKerb + 0.012 : 0.012;
	float rad = mix( 0.03, 0.14, vLife ) * ( 0.7 + 0.6 * aSeed.x );
	vUv = position.xz;
	gl_Position = projectionMatrix * viewMatrix * vec4( xz.x + position.x * rad, y, xz.y + position.z * rad, 1.0 );
}`;

const SPLASH_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vUv;
varying float vLife;
void main() {
	float r = length( vUv );
	float ring = smoothstep( 0.62, 0.86, r ) * smoothstep( 1.0, 0.88, r );
	float dot0 = smoothstep( 0.35, 0.0, r ) * smoothstep( 0.35, 0.0, vLife ) * 0.8;
	float a = ( ring + dot0 ) * ( 1.0 - vLife ) * uAlpha;
	gl_FragColor = vec4( uColor, a );
	#include <colorspace_fragment>
}`;

const _vel = new THREE.Vector3();
const _fwd = new THREE.Vector3();

export class Rain {
  constructor(scene, quality) {
    this.scene = scene;
    this.quality = quality;
    this.amount = 0; // 0..1 from the preset
    this.flash = 0; // 0..1 lightning envelope (read by Atmosphere)
    this.lightning = 0; // strikes per minute-ish (0 = none)
    this._rng = new Rng(7331);
    this._next = 6;
    this._strike = -1;
    this._t = 0;
    this._prev = new THREE.Vector3();
    this._hasPrev = false;
    this.vel = new THREE.Vector3();

    // streaks: a unit ribbon (x across -1..1, y along 0..1), instanced
    const rng = new Rng(4242);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seeds = new Float32Array(MAX_DROPS * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = rng.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = 0;
    this.dropU = {
      uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(14, 9, 18) }, uVel: { value: new THREE.Vector3() },
      uViewDir: { value: new THREE.Vector3(0, -1, 0) }, uWind: { value: new THREE.Vector2(0.8, 0.4) },
      uTime: { value: 0 }, uFall: { value: 11 }, uExpo: { value: 0.07 }, uWidth: { value: 0.011 }, uOrtho: { value: 0 },
      uColor: { value: new THREE.Color(0.8, 0.84, 0.9) }, uAlpha: { value: 0.4 },
    };
    this.drops = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.dropU, vertexShader: DROP_VERT, fragmentShader: DROP_FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    this.drops.name = 'rain';
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 8;

    // splashes: a flat unit quad (xz -1..1), instanced
    const sg = new THREE.InstancedBufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    sg.setIndex([0, 2, 1, 0, 3, 2]);
    const ss = new Float32Array(MAX_SPLASH * 4);
    for (let i = 0; i < ss.length; i++) ss[i] = rng.random();
    sg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ss, 4));
    sg.instanceCount = 0;
    this.splashU = {
      uCenter: { value: new THREE.Vector3() }, uHalf: { value: new THREE.Vector2(9, 14) }, uVel: { value: new THREE.Vector3() },
      uTime: { value: 0 }, uRoadHalf: { value: ROAD_HALF + 0.2 }, uKerb: { value: KERB_H },
      uColor: { value: new THREE.Color(0.85, 0.88, 0.94) }, uAlpha: { value: 0.42 },
    };
    this.splashes = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      uniforms: this.splashU, vertexShader: SPLASH_VERT, fragmentShader: SPLASH_FRAG,
      transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    this.splashes.name = 'rain-splash';
    this.splashes.frustumCulled = false;
    this.splashes.renderOrder = 7;
    this.group = new THREE.Group();
    this.group.name = 'rain';
    this.group.add(this.drops, this.splashes);
    this.group.visible = false;
    scene.add(this.group);
  }

  /** p.rain = { amount, lightning, color? } (absent = dry). */
  apply(p, enabled = true) {
    const r = enabled ? p.rain : null;
    this.amount = r?.amount ?? 0;
    this.lightning = r?.lightning ?? 0;
    this.group.visible = this.amount > 0;
    // drops lit by the sky: a little brighter than the fog
    this.dropU.uColor.value.set(p.fog.color).lerp(_c.set(0xffffff), 0.35);
    this.splashU.uColor.value.copy(this.dropU.uColor.value);
    this.flash = 0;
    this._strike = -1;
    this._next = 5 + this._rng.random() * 5;
    this._hasPrev = false;
  }

  _lightning(dt) {
    this.flash = 0;
    if (this.lightning <= 0) return;
    if (this._strike >= 0) {
      this._strike += dt;
      const s = this._strike;
      // flash, a dim gap, a second brighter flash, a slow fade
      const f = Math.exp(-(((s - 0.04) / 0.035) ** 2)) * 0.7 + Math.exp(-(((s - 0.2) / 0.05) ** 2)) + (s > 0.2 ? Math.exp(-(s - 0.2) * 6) * 0.35 : 0);
      this.flash = Math.min(1, f) * this._power;
      if (s > 1.2) this._strike = -1;
      return;
    }
    this._next -= dt;
    if (this._next <= 0) {
      this._strike = 0;
      this._power = 0.55 + this._rng.random() * 0.45;
      this._next = (9 + this._rng.random() * 13) / this.lightning;
    }
  }

  update(dt, camera, focus) {
    if (!(this.amount > 0) || !camera) {
      this.flash = 0;
      return;
    }
    this._t += dt;
    this._lightning(dt);
    const tier = this.quality.tier;
    const ortho = !camera.isPerspectiveCamera;
    const cp = camera.position;
    // camera velocity (world), smoothed; teleports / cuts read as zero
    if (this._hasPrev && dt > 0) {
      _vel.subVectors(cp, this._prev).divideScalar(dt);
      if (_vel.lengthSq() > 40 * 40) _vel.set(0, 0, 0);
      this.vel.lerp(_vel, Math.min(1, dt * 8));
    }
    this._prev.copy(cp);
    this._hasPrev = true;

    const u = this.dropU;
    u.uTime.value = this._t;
    u.uVel.value.copy(this.vel);
    u.uOrtho.value = ortho ? 1 : 0;
    camera.getWorldDirection(_fwd);
    u.uViewDir.value.copy(_fwd);
    if (ortho) {
      u.uCenter.value.set(focus.x, focus.y + 6, focus.z - 4);
      u.uBox.value.set(24, 10, 26);
    } else {
      u.uCenter.value.copy(cp).addScaledVector(_fwd, 13);
      u.uCenter.value.y = Math.max(u.uCenter.value.y, 5);
      u.uBox.value.set(14, 8, 16);
    }
    // low draws far fewer drops, each heavier, so it still reads as rain
    const heavy = tier === 'low' ? 1.5 : 1;
    u.uAlpha.value = Math.min(0.85, (ortho ? 0.5 : 0.42) * heavy) * Math.min(1, this.amount * 1.2);
    u.uWidth.value = 0.011 * heavy;
    const n = Math.round((DROPS[tier] ?? DROPS.medium) * this.amount * (ortho ? (tier === 'low' ? 1.8 : 1.15) : 1));
    this.drops.geometry.instanceCount = Math.min(MAX_DROPS, n);

    const s = this.splashU;
    s.uTime.value = this._t;
    s.uVel.value.copy(this.vel);
    if (ortho) {
      s.uCenter.value.set(focus.x, 0, focus.z - 4);
      s.uHalf.value.set(14, 20);
    } else {
      s.uCenter.value.set(cp.x + _fwd.x * 10, 0, cp.z + _fwd.z * 10);
      s.uHalf.value.set(8, 10);
    }
    this.splashes.geometry.instanceCount = Math.round((SPLASH[tier] ?? SPLASH.medium) * this.amount);
  }

  dispose() {
    this.scene.remove(this.group);
    for (const m of [this.drops, this.splashes]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}

const _c = new THREE.Color();
