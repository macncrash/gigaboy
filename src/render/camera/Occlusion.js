// Occluder cut-outs: a soft see-through hole in the scenery standing right in
// front of what the player must see — the rider and the NEXT order's porch —
// and nothing else.
//
// Shape: every pixel whose line of sight passes within `radius` of a kept
// point, on an occluder fragment that stands in front of that point (and not
// too far in front: `reach`), is removed. On screen that is a disc around the
// target whose size follows the target's distance; the core is fully open and
// only a thin rim is dithered (interleaved-gradient noise, per pixel), so it
// reads as a deliberate cut-away rather than a checkerboard.
//
// Cost: the fragment block exists only in materials that opt in with
// markOccluder(material) (define GB_OCCLUDER, part of three's program cache
// key through `defines`). Everything else — ground, rider, vehicles, hazards,
// pickups — compiles without the `discard` and keeps early depth testing.
// Opted-in materials still only cut objects whose ORIGIN (model / instance /
// batch matrix translation) is beyond the kerb (|x| >= ROADSIDE_X), and never
// below `ymin` (fences, mailboxes, porch rails stay).
//
// The data is ONE shared uniform array (`gbOcc`) registered on the built-in
// ShaderLib uniform sets; three's cloneUniforms() keeps a Float32Array by
// reference, so one write per frame updates every material. Shadow/depth
// passes do not use these chunks: cut objects keep casting shadows.
//
// Exports:
//   installOcclusion()           patch the chunks (idempotent; installs the fog chunks first)
//   markOccluder(material)       opt a material in (mutates it; returns it)
//   occluderVariant(material)    a cached, shared opted-in clone of a library material
//   new Occlusion()              the per-frame writer (CameraDirector drives it)
import * as THREE from 'three';
import { installFog } from '../atmosphere/fogChunks.js';

export const OCC_TARGETS = 4;
const N_VEC4 = 1 + OCC_TARGETS * 2;

export const ROADSIDE_X = 4.05; // kerb face is at 4.0: anything rooted beyond it is scenery
export const OCCLUDER_DEFINE = 'GB_OCCLUDER';

const PARS_VERTEX = /* glsl */ `
#if defined( USE_FOG ) && defined( GB_OCCLUDER )
	varying vec3 vGbOccP; // world position
	varying float vGbOccX; // |object origin x|
#endif
`;

const VERTEX = /* glsl */ `
#if defined( USE_FOG ) && defined( GB_OCCLUDER )
	{
		vec4 gbOrigin = vec4( 0.0, 0.0, 0.0, 1.0 );
		#ifdef USE_BATCHING
			gbOrigin = batchingMatrix * gbOrigin;
		#endif
		#ifdef USE_INSTANCING
			gbOrigin = instanceMatrix * gbOrigin;
		#endif
		gbOrigin = modelMatrix * gbOrigin;
		vGbOccP = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz );
		vGbOccX = abs( gbOrigin.x );
	}
#endif
`;

const PARS_FRAGMENT = /* glsl */ `
#if defined( USE_FOG ) && defined( GB_OCCLUDER )
	varying vec3 vGbOccP;
	varying float vGbOccX;
	uniform vec4 gbOcc[ ${N_VEC4} ];
#endif
`;

// Runs early in main() (clipping_planes_fragment), before any lighting work.
// gbOcc[0] = (on, roadsideX, view dir xz packed below)
// target i: gbOcc[1+2i] = (point.xyz, radius), gbOcc[2+2i] = (ymin, reach, strength, rim)
// rim: the share of the radius the edge fades over (0 = the default thin 0.15 rim)
const FRAGMENT = /* glsl */ `
#if defined( USE_FOG ) && defined( GB_OCCLUDER )
	if ( gbOcc[ 0 ].x > 0.5 && vGbOccX > gbOcc[ 0 ].y ) {
		vec3 gbP = vGbOccP;
		vec3 gbDir = isOrthographic ? - vec3( viewMatrix[ 0 ].z, viewMatrix[ 1 ].z, viewMatrix[ 2 ].z ) : normalize( gbP - cameraPosition );
		float gbFade = 0.0;
		for ( int i = 0; i < ${OCC_TARGETS}; i ++ ) {
			vec4 a = gbOcc[ 1 + i * 2 ];
			vec4 b = gbOcc[ 2 + i * 2 ];
			if ( b.z <= 0.0 || gbP.y < b.x ) continue;
			vec3 v = a.xyz - gbP;
			float along = dot( v, gbDir ); // > 0: this fragment is in front of the target
			if ( along < 0.6 || along > b.y ) continue;
			float off = length( v - along * gbDir ); // how far this line of sight passes from the target
			float k = 1.0 - smoothstep( a.w * ( 1.0 - ( b.w > 0.0 ? b.w : 0.15 ) ), a.w, off );
			// fade in from the reach limit, so a hole never pops
			k *= 1.0 - smoothstep( b.y * 0.75, b.y, along );
			gbFade = max( gbFade, k * b.z );
		}
		if ( gbFade > 0.0 ) {
			float gbN = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
			if ( gbFade >= 0.999 || gbFade > gbN ) discard;
		}
	}
#endif
`;

const LIBS = ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'matcap', 'points', 'sprite', 'dashed'];

let shared = null;

/**
 * Patch the shader chunks once (idempotent) and return the shared uniform
 * array. Installs the fog chunks first (they replace the chunks this appends
 * to), so the call order with Atmosphere does not matter.
 */
export function installOcclusion() {
  if (shared) return shared;
  installFog();
  shared = new Float32Array(N_VEC4 * 4);
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex += PARS_VERTEX;
  C.fog_vertex += VERTEX;
  C.fog_pars_fragment += PARS_FRAGMENT;
  C.clipping_planes_fragment = FRAGMENT + C.clipping_planes_fragment;
  for (const k of LIBS) {
    const lib = THREE.ShaderLib[k];
    if (lib && !lib.uniforms.gbOcc) lib.uniforms.gbOcc = { value: shared };
  }
  return shared;
}

/** Opt a material in to being cut (mutates it). Idempotent; returns the material. */
export function markOccluder(material) {
  if (!material || material.defines?.[OCCLUDER_DEFINE] !== undefined) return material;
  installOcclusion();
  material.defines = { ...(material.defines || {}), [OCCLUDER_DEFINE]: '' };
  material.needsUpdate = true;
  return material;
}

/** True when the material compiles the cut-out. */
export const isOccluder = (material) => material?.defines?.[OCCLUDER_DEFINE] !== undefined;

const variants = new WeakMap();

/**
 * A shared opted-in copy of `material` (cached per source material; flagged
 * gbShared, never disposed by disposeObject3D). For library materials that
 * other, non-occluding meshes also use.
 */
export function occluderVariant(material) {
  if (!material || isOccluder(material)) return material;
  let v = variants.get(material);
  if (!v) {
    v = markOccluder(material.clone());
    v.name = `${material.name || 'mat'}#occ`;
    v.userData.gbShared = true;
    variants.set(material, v);
  }
  return v;
}

/** Every opted-in material still alive in the scene (debug / harness). */
export function occluderCount(root) {
  const seen = new Set();
  root?.traverse((o) => {
    const m = o.material;
    if (Array.isArray(m)) m.forEach((x) => isOccluder(x) && seen.add(x));
    else if (isOccluder(m)) seen.add(m);
  });
  return seen.size;
}

/** Per-frame writer for the shared uniform array. */
export class Occlusion {
  constructor() {
    this.data = installOcclusion();
    this.enabled = true;
    this._n = 0;
  }

  /** Start a frame (the camera is read in the shader; nothing to pass). */
  begin() {
    const d = this.data;
    d.fill(0);
    if (!this.enabled) return this;
    d[0] = 1;
    d[1] = ROADSIDE_X;
    this._n = 0;
    return this;
  }

  /**
   * Keep the line of sight to world point (x, y, z) open within `radius`
   * metres. ymin: occluder fragments below this height are never cut; reach:
   * only occluders at most this far in front of the point are cut;
   * strength 0..1 (1 = a fully open core).
   */
  keep(x, y, z, radius, { ymin = 1.35, reach = 18, strength = 1, rim = 0 } = {}) {
    if (!this.data[0] || this._n >= OCC_TARGETS || !(strength > 0)) return this;
    const o = 4 + this._n * 8;
    const d = this.data;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = radius;
    d[o + 4] = ymin;
    d[o + 5] = reach;
    d[o + 6] = Math.min(1, strength);
    d[o + 7] = rim;
    this._n++;
    return this;
  }

  clear() {
    this.data.fill(0);
    this._n = 0;
  }
}
