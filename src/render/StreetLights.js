// Street light: the night (and the rain) lit by the street itself.
//
//   registry   the street (Scenery) registers every streetlight and porch
//              light it places: streetLights.add(kind, x, y, z) -> 'on' | 'out'
//              | 'flicker'. The state is a hash of the position, so it is
//              stable per street seed and consumes no gameplay randomness.
//              Some lamps are out, a few flicker, porch lights are on at most
//              houses, not all.
//   pools      each frame the nearest live lights (count by quality tier) go
//              into ONE shared uniform set; street materials (the Batcher's
//              batches, the ground) add a warm pool of light from them in a
//              short loop (no three.js lights, no shadow maps, no recompiles:
//              the loop runs over a uniform count; zero by day).
//   wet road   with rain, the road and decals turn dark and glossy with
//              puddles, mirror the sky at grazing angles and stretch every
//              lamp, headlight and tail light into a long reflection streak
//              (an anisotropic lobe around the mirrored light direction — a
//              cheap fake, no planar reflection).
//   windows    building glass lights up at night per window (Z2: aWin), per house
//              (stable per house position); some houses dark, a few with a
//              flickering blue TV.
//   halos      one additive point sprite per live lamp (one draw call).
//
// Everything is gated by the 'nightLights' / 'rain' feature flags through the
// Atmosphere, which owns the instance and drives update().
import * as THREE from 'three';
import { paletteColor } from './MaterialLibrary.js';
import { GlowField } from '../gameplay/hazards/lib/glow.js';

export const MAX_LIGHTS = 24; // compile-time size of the uniform arrays
const TIER_LIGHTS = { high: 20, medium: 14, low: 6 };
const HALOS = 32;
const VEHICLE_REFLECT = { high: 6, medium: 4, low: 1 };

// sRGB palette -> linear colours (THREE.Color is linear)
const LAMP = paletteColor('emit.lamp');
const PORCH = paletteColor('glass.lit');
const WIN_WARM = paletteColor('glass.lit');
const WIN_COOL = paletteColor('emit.headlight');
const WIN_TV = paletteColor('emit.led_blue');

const hash = (x, y, z) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

// --------------------------------------------------------------- uniforms

const U = {
  gbLP: { value: new Float32Array(MAX_LIGHTS * 4) }, // xyz world position, w pool radius (0 = reflection only)
  gbLC: { value: new Float32Array(MAX_LIGHTS * 4) }, // rgb linear colour x intensity, w 1 = downward street lamp
  gbLN: { value: 0 }, // live count
  gbLX: { value: new THREE.Vector4(0, 0, 0, 0) }, // x wet, y windows (night), z time (s), w puddle cover
  gbWetSky: { value: new THREE.Color(0, 0, 0) }, // linear sky colour mirrored by the wet road
  gbWin: { value: [WIN_WARM.clone(), WIN_COOL.clone(), WIN_TV.clone()] },
};

// ------------------------------------------------------------- shader code

const PARS_FRAG = /* glsl */ `
#ifdef USE_FOG
uniform vec4 gbLP[ ${MAX_LIGHTS} ];
uniform vec4 gbLC[ ${MAX_LIGHTS} ];
uniform float gbLN;
uniform vec4 gbLX;
uniform vec3 gbWetSky;
uniform vec3 gbWin[ 3 ];
#ifdef GB_WINDOWS
varying vec3 vGbHouse;
varying float vGbWin;
#endif
#endif
`;

// After the albedo is known: wet / damp surfaces darken (and puddles more so).
const WET_ALBEDO = /* glsl */ `
#ifdef USE_FOG
	float gbWetK = 0.0;
	#ifdef GB_WET
	if ( gbLX.x > 0.0 ) {
		vec2 gq = vGbFogWorld.xz;
		float gp = gbNoise( gq * 0.33 + 3.1 ) * 0.65 + gbNoise( gq * 1.4 ) * 0.35;
		float pud = smoothstep( 0.62 - gbLX.w * 0.25, 0.7 - gbLX.w * 0.25, gp );
		gbWetK = gbLX.x * mix( 0.55, 1.0, pud );
		diffuseColor.rgb *= mix( 1.0, 0.42, gbWetK );
	}
	#endif
	#ifdef GB_DAMP
	if ( gbLX.x > 0.0 ) {
		// Z2: under a storm sky a lime lawn goes a deep, dull green
		float gLimeD = clamp( ( diffuseColor.g - max( diffuseColor.r, diffuseColor.b ) ) * 4.0, 0.0, 1.0 );
		float gl = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
		// wet paving deepens (a little more saturated); grass goes a dull, dark green
		diffuseColor.rgb = max( mix( vec3( gl ), diffuseColor.rgb, 1.0 + 0.3 * gbLX.x * ( 1.0 - gLimeD ) - 0.45 * gbLX.x * gLimeD ), 0.0 ) * mix( 1.0, 0.7, gbLX.x );
		diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.78, 0.7, 0.62 ), gLimeD * gbLX.x );
	}
	#endif
#endif
`;

const WET_ROUGH = /* glsl */ `
#if defined( USE_FOG ) && defined( GB_WET )
	roughnessFactor = mix( roughnessFactor, 0.16, gbWetK );
#endif
`;

const WINDOWS = /* glsl */ `
#if defined( USE_FOG ) && defined( GB_WINDOWS )
	if ( gbLX.y > 0.0 ) {
		// Z2: per window (vGbWin: each window's own number, Batcher), per
		// house (instance position): some houses dark, the rest about half
		// lit, warm or cool, a few behind blinds, the odd one dim
		float hs = gbHash( vGbHouse.xz * 0.731 + 3.7 );
		float storey = floor( max( vGbFogWorld.y - vGbHouse.y - 0.2, 0.0 ) / 2.9 );
		float wr = fract( vGbWin * 61.37 + hs * 17.93 + storey * 0.137 );
		float share = mix( 0.32, 0.78, fract( hs * 7.0 ) ) * ( storey < 0.5 ? 1.0 : 0.85 );
		float lit = step( 0.2, hs ) * step( wr, share );
		float wv = fract( wr * 13.71 + hs * 3.1 );
		vec3 wc = mix( gbWin[ 0 ], gbWin[ 1 ], step( 0.72, wv ) * 0.75 );
		wc *= 0.7 + 0.55 * fract( wr * 5.37 );
		float blind = step( 0.8, fract( wr * 7.31 + hs ) );
		wc *= mix( 1.0, 0.35 + 0.4 * step( 0.45, fract( vGbFogWorld.y * 6.0 ) ), blind );
		// a few ground-floor windows are a TV: cold blue, flickering with the cuts
		float tv = step( 0.86, fract( hs * 17.0 ) ) * step( storey, 0.5 ) * step( 0.5, fract( wr * 3.3 ) );
		float t = gbLX.z * 3.0 + hs * 40.0;
		float cut = gbNoise( vec2( floor( t ) * 1.37, hs * 9.0 ) );
		float fl = 0.45 + 0.55 * cut * ( 0.8 + 0.2 * sin( gbLX.z * 23.0 + hs * 9.0 ) );
		wc = mix( wc, gbWin[ 2 ] * fl, tv );
		totalEmissiveRadiance += wc * lit * gbLX.y * 1.35;
	}
#endif
`;

const POOLS = /* glsl */ `
#ifdef USE_FOG
	if ( gbLN > 0.0 ) {
		vec3 gW = vGbFogWorld;
		vec3 gN = inverseTransformDirection( normal, viewMatrix );
		vec3 gSum = vec3( 0.0 );
		#ifdef GB_WET
		vec3 gV = normalize( cameraPosition - gW );
		if ( isOrthographic ) gV = normalize( vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] ) );
		// rain ripples shiver the mirror a little
		vec2 rip = vec2( gbNoise( gW.xz * 5.0 + gbLX.z * 3.1 ), gbNoise( gW.zx * 5.0 - gbLX.z * 2.7 ) ) - 0.5;
		vec3 gR = reflect( -gV, normalize( vec3( rip.x * 0.035, 1.0, rip.y * 0.035 ) ) );
		vec2 gSide = normalize( vec2( -gR.z, gR.x ) + vec2( 1e-4 ) );
		vec3 gRef = vec3( 0.0 );
		#endif
		for ( int i = 0; i < ${MAX_LIGHTS}; i ++ ) {
			if ( float( i ) >= gbLN ) break;
			vec4 lp = gbLP[ i ];
			vec4 lc = gbLC[ i ];
			vec3 L = lp.xyz - gW;
			float d2 = dot( L, L );
			if ( lp.w > 0.0 && d2 < lp.w * lp.w ) {
				float d = sqrt( d2 );
				vec3 l = L / d;
				float win = 1.0 - d2 / ( lp.w * lp.w );
				win *= win;
				// street lamps light a cone below the head (not the canopy round it);
				// porch lamps the half-space in front of the wall, softly
				float spot = mix( 1.0, smoothstep( 0.45, 0.9, l.y ), lc.w );
				gSum += lc.rgb * ( win * spot * max( dot( gN, l ), 0.0 ) / ( 1.0 + ( d2 + 2.0 ) * 0.035 ) );
			}
			#ifdef GB_WET
			// mirrored light, stretched toward the viewer
			float d = sqrt( d2 );
			vec3 e = L / d - gR;
			float lat = dot( e.xz, gSide );
			float sl = 0.005 + 0.03 / ( d + 3.0 );
			float s = exp( - lat * lat / ( sl * sl ) ) * exp( - e.y * e.y * 22.0 );
			// street lamps and vehicle lamps; porch lights (off the road) only faintly
			gRef += lc.rgb * s * ( lc.w > 0.5 || lp.w <= 0.0 ? 1.0 : 0.2 ) / ( 1.0 + d * 0.05 );
			#endif
		}
		// Z2: lamp light on grass reads as a warm, muted pool, not neon lime
		vec3 gDc = material.diffuseColor;
		float gLime = clamp( ( gDc.g - max( gDc.r, gDc.b ) ) * 4.0, 0.0, 1.0 );
		gDc = mix( gDc, vec3( dot( gDc, vec3( 0.299, 0.587, 0.114 ) ) ) * vec3( 1.0, 0.94, 0.82 ), gLime * 0.6 );
		reflectedLight.directDiffuse += gSum * gDc;
		#ifdef GB_WET
		float fres = 0.06 + 0.94 * pow( 1.0 - clamp( dot( gV, vec3( 0.0, 1.0, 0.0 ) ), 0.0, 1.0 ), 5.0 );
		reflectedLight.indirectSpecular += gRef * gbWetK * 0.09;
		reflectedLight.indirectSpecular += gbWetSky * fres * gbWetK * 0.8;
		#endif
	}
	#ifdef GB_WET
	else if ( gbWetK > 0.0 ) {
		vec3 gV = normalize( cameraPosition - vGbFogWorld );
		if ( isOrthographic ) gV = vec3( 0.0, 1.0, 0.0 );
		float fres = 0.06 + 0.94 * pow( 1.0 - clamp( gV.y, 0.0, 1.0 ), 5.0 );
		reflectedLight.indirectSpecular += gbWetSky * fres * gbWetK * 0.8;
	}
	#endif
#endif
`;

const HOUSE_VERT_PARS = /* glsl */ `
#if defined( USE_FOG ) && defined( GB_WINDOWS )
varying vec3 vGbHouse;
attribute float aWin;
varying float vGbWin;
#endif
`;
const HOUSE_VERT = /* glsl */ `
#if defined( USE_FOG ) && defined( GB_WINDOWS )
	vGbWin = aWin;
	#ifdef USE_BATCHING
	vGbHouse = batchingMatrix[ 3 ].xyz;
	#else
	vGbHouse = modelMatrix[ 3 ].xyz;
	#endif
#endif
`;

function patch(shader) {
  Object.assign(shader.uniforms, U);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${HOUSE_VERT_PARS}`)
    .replace('#include <batching_vertex>', `#include <batching_vertex>\n${HOUSE_VERT}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${PARS_FRAG}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${WET_ALBEDO}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${WET_ROUGH}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${WINDOWS}`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${POOLS}`);
}

/**
 * Make a MeshStandardMaterial take street light (mutates it; chains any
 * existing onBeforeCompile). opts: wet (glossy road), damp (darker when
 * raining), windows (building glass glows at night).
 */
export function streetLightMaterial(m, { wet = false, damp = false, windows = false } = {}) {
  if (!m || m.userData.gbStreetLit) return m;
  m.userData.gbStreetLit = true;
  const defs = {};
  if (wet) defs.GB_WET = '';
  if (damp) defs.GB_DAMP = '';
  if (windows) defs.GB_WINDOWS = '';
  m.defines = { ...(m.defines || {}), ...defs };
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    prev?.call(m, shader, renderer);
    patch(shader);
  };
  const flags = `gbsl${wet ? 'w' : ''}${damp ? 'd' : ''}${windows ? 'g' : ''}`;
  m.customProgramCacheKey = () => `${prevKey ? prevKey.call(m) : ''}|${flags}`;
  m.needsUpdate = true;
  return m;
}

const variants = new WeakMap();

/**
 * A shared, street-lit copy of a (shared) library material, cached per source
 * and options. Flagged gbShared like the source.
 */
export function streetLit(src, opts = {}) {
  if (!src) return src;
  const key = `${opts.wet ? 'w' : ''}${opts.damp ? 'd' : ''}${opts.windows ? 'g' : ''}`;
  let byKey = variants.get(src);
  if (!byKey) variants.set(src, (byKey = new Map()));
  let v = byKey.get(key);
  if (!v) {
    v = src.clone();
    // MeshStandardMaterial.copy() resets defines: keep the source's (GB_OCCLUDER …)
    v.defines = { ...(src.defines || {}) };
    // Material.clone() drops onBeforeCompile / the cache key: chain the source's.
    v.onBeforeCompile = src.onBeforeCompile;
    v.customProgramCacheKey = src.customProgramCacheKey;
    v.name = `${src.name || 'mat'}#sl${key}`;
    v.userData = { ...src.userData, gbShared: true };
    delete v.userData.gbStreetLit;
    streetLightMaterial(v, opts);
    byKey.set(key, v);
  }
  return v;
}

// ------------------------------------------------------------------ system

const _cand = [];
const byD = (a, b) => a.d - b.d;
const _veh = [];
const _vehPool = Array.from({ length: 64 }, () => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, d: 0 }));

class StreetLightSystem {
  constructor() {
    this.lights = []; // { kind, x, y, z, state, seed }
    this._keys = new Set();
    this.uniforms = U;
    this.enabled = true; // 'nightLights' flag
    this.time = 0;
    this.glow = null;
    this._cut = 60;
    this._scene = null;
    this._fields = [];
    this._fieldScan = 0;
  }

  /** Forget every registered light (a new street). */
  clear() {
    this.lights.length = 0;
    this._keys.clear();
    U.gbLN.value = 0;
  }

  /**
   * Register a lamp at world (x, y, z). kind: 'street' | 'porch'.
   * Returns its state: 'on' | 'out' | 'flicker' (porch: 'on' | 'out').
   */
  add(kind, x, y, z) {
    const key = `${kind}${Math.round(x * 4)},${Math.round(z * 4)}`;
    const h = hash(x, y * 3.1, z);
    let state = 'on';
    if (kind === 'street') state = h < 0.16 ? 'out' : h > 0.9 ? 'flicker' : 'on';
    else state = h < 0.22 ? 'out' : 'on';
    if (!this.enabled) state = 'on';
    if (this._keys.has(key)) return state;
    this._keys.add(key);
    if (state !== 'out' || kind === 'street') this.lights.push({ kind, x, y, z, state, seed: h * 100 });
    return state;
  }

  _flicker(l) {
    const t = this.time * 7 + l.seed;
    const f = Math.floor(t);
    const a = hash(f, l.seed, 1.3);
    // mostly on, stutters, sometimes dark for a beat
    if (a < 0.18) return 0.06;
    if (a < 0.4) return 0.45 + 0.4 * Math.abs(Math.sin(this.time * 41 + l.seed));
    return 1;
  }

  _attach(scene) {
    if (this._scene === scene) return;
    this._scene = scene;
    this.glow?.dispose();
    this.glow = new GlowField(HALOS).attach(scene);
    this.glow.points.name = 'street-lamp-halos';
    // fixed handles, rewritten every frame (no per-frame allocation)
    this._halo = [];
    for (let i = 0; i < HALOS; i++) this._halo.push(this.glow.add(null, 0, -50, 0, LAMP, 0, 0));
  }

  // Head/tail lights from the hazards' glow fields (found by name, refreshed
  // now and then) — they only feed the wet-road reflections.
  _vehicleLamps(scene, camPos, max) {
    _veh.length = 0;
    if (max <= 0 || !scene) return;
    if (--this._fieldScan <= 0) {
      this._fieldScan = 60;
      this._fields.length = 0;
      scene.traverse((o) => {
        if (o.isPoints && o.name === 'glow-field' && o !== this.glow?.points) this._fields.push(o);
      });
    }
    for (const pts of this._fields) {
      if (!pts.parent) continue;
      const g = pts.geometry;
      const n = g.drawRange.count;
      if (!(n > 0) || n === Infinity) continue;
      const P = g.attributes.position.array;
      const C = g.attributes.gColor?.array;
      if (!C) continue;
      for (let i = 0; i < n && i < 160; i++) {
        const r = C[i * 3], gg = C[i * 3 + 1], b = C[i * 3 + 2];
        const k = r + gg + b;
        if (k < 0.6 || P[i * 3 + 1] > 1.6) continue; // lamps near road height only
        const dz = camPos.z - P[i * 3 + 2];
        if (dz < 8 || dz > 90) continue; // not the rider's own lamps, nothing beside the camera
        if (_veh.length >= _vehPool.length) break;
        const o = _vehPool[_veh.length];
        o.x = P[i * 3]; o.y = P[i * 3 + 1]; o.z = P[i * 3 + 2]; o.r = r; o.g = gg; o.b = b; o.d = dz;
        _veh.push(o);
      }
    }
    _veh.sort(byD);
    if (_veh.length > max) _veh.length = max;
  }

  /**
   * Per frame. env = { scene, camera, focus, emit, wet, dt, tier, rainK }
   *   emit: 0..1 lamp level; wet: 0..1 road wetness.
   */
  update({ scene, camera, focus, emit, wet, dt, tier, windows }) {
    this.time += dt;
    this._attach(scene);
    U.gbLX.value.z = this.time;
    U.gbLX.value.y = this.enabled ? windows : 0;
    U.gbLX.value.x = wet;
    const lampK = this.enabled ? THREE.MathUtils.smoothstep(emit, 0.3, 1.0) : 0;
    const persp = !!camera?.isPerspectiveCamera;
    const glow = this.glow;
    const halo = this._halo;
    for (let i = 0; i < halo.length; i++) halo[i].k = 0;
    if (lampK <= 0 && wet <= 0) {
      U.gbLN.value = 0;
      glow.update();
      return;
    }
    let nh = 0;
    const cap = TIER_LIGHTS[tier] ?? 14;
    const cp = camera?.position ?? focus;
    // candidates: ahead of a chase camera, around the rider in iso
    _cand.length = 0;
    for (const l of this.lights) {
      let d;
      if (persp) {
        const dz = cp.z - l.z; // ahead > 0
        if (dz < -6 || dz > 140) continue;
        d = Math.max(dz, 0) + Math.abs(l.x - cp.x) * 0.3;
      } else {
        const dz = focus.z - l.z;
        if (dz < -34 || dz > 46) continue;
        d = Math.abs(dz - 6);
      }
      l.d = d;
      _cand.push(l);
    }
    _cand.sort(byD);
    const nVeh = wet > 0 ? (VEHICLE_REFLECT[tier] ?? 4) : 0;
    const nLamp = Math.min(_cand.length, cap - Math.min(nVeh, 2));
    // the pool cut-off distance glides, so lights fade in and out of the set
    const want = nLamp > 0 ? _cand[nLamp - 1].d + 4 : 60;
    this._cut += (want - this._cut) * Math.min(1, dt * 3 + 0.02);
    const P = U.gbLP.value;
    const C = U.gbLC.value;
    let n = 0;
    const rainHalo = 1 + wet * 0.7;
    for (let i = 0; i < nLamp; i++) {
      const l = _cand[i];
      if (l.state === 'out') continue;
      const k = lampK * (l.state === 'flicker' ? this._flicker(l) : 1) * THREE.MathUtils.clamp((this._cut - l.d) / 10, 0, 1);
      if (k <= 0.001) continue;
      const street = l.kind === 'street';
      const col = street ? LAMP : PORCH;
      const I = street ? 24 : 6;
      P[n * 4] = l.x; P[n * 4 + 1] = l.y; P[n * 4 + 2] = l.z; P[n * 4 + 3] = street ? 12 : 5.6;
      C[n * 4] = col.r * I * k; C[n * 4 + 1] = col.g * I * k; C[n * 4 + 2] = col.b * I * k; C[n * 4 + 3] = street ? 1 : 0;
      n++;
      if (nh < halo.length) {
        const h = halo[nh++];
        h.off.set(l.x, l.y - (street ? 0.12 : 0), l.z);
        h.color.copy(col);
        h.size = (street ? 1.5 : 0.7) * rainHalo;
        h.k = Math.min(1, k * 1.1);
      }
    }
    // vehicles: reflection only (they draw their own pools)
    if (nVeh > 0) {
      this._vehicleLamps(scene, cp, Math.min(nVeh, MAX_LIGHTS - n));
      for (const v of _veh) {
        P[n * 4] = v.x; P[n * 4 + 1] = v.y; P[n * 4 + 2] = v.z; P[n * 4 + 3] = 0;
        C[n * 4] = v.r * 14; C[n * 4 + 1] = v.g * 14; C[n * 4 + 2] = v.b * 14; C[n * 4 + 3] = 0;
        n++;
        if (n >= MAX_LIGHTS) break;
      }
    }
    U.gbLN.value = n;
    glow.update();
  }

  /** Sky colour the wet road mirrors (sRGB hex or Color). */
  setWetSky(color, k = 1) {
    U.gbWetSky.value.set(color).multiplyScalar(k);
  }

  setPuddles(cover) {
    U.gbLX.value.w = cover;
  }

  dispose() {
    this.clear();
    this.glow?.dispose();
    this.glow = null;
    this._halo = null;
    this._scene = null;
    this._fields.length = 0;
    U.gbLX.value.set(0, 0, 0, 0);
  }
}

/** The one registry (the street and the atmosphere share it). */
export const streetLights = new StreetLightSystem();
