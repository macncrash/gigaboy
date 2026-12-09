// Occluder cut-outs: a screen-door dither that removes the scenery standing
// between the camera and what the player must see (rider, aim reticle, the
// next deliverable porches), plus a fade of street-tree canopies right in
// front of the chase camera.
//
// It is ONE global shader hook and ONE shared uniform array: no per-object or
// per-material state, no scene-graph walk. installOcclusion() appends to the
// fog shader chunks (every built-in lit/unlit material with fog compiles
// them, for plain meshes, InstancedMesh and BatchedMesh alike) and adds the
// uniform `gbOcc` to the built-in ShaderLib uniform sets. three's
// cloneUniforms() keeps a Float32Array by reference, so every material
// compiled afterwards reads the same array and one write per frame updates
// all of them. Materials without the uniform (custom ShaderMaterials) read
// zeros = disabled. Shadow/depth passes do not use fog, so cut objects keep
// casting shadows.
//
// What counts as an occluder is decided in the shader from the fragment's
// world position and its OBJECT ORIGIN (model/instance/batch matrix
// translation): only roadside objects — origin at |x| >= ROADSIDE_X (street
// trees, streetlights, houses, fences) — are ever cut. The rider, traffic,
// hazards, trains and pickups ride on the road and are never touched.
//
// Rules:
//  1. Keep boxes (up to 4 world AABBs). A roadside fragment above the box's
//     `ymin` whose view ray (away from the camera) enters the box further on
//     is dithered out, softly toward the box silhouette. Ground can never
//     qualify: its view rays head down into the ground.
//  2. Near canopy (perspective only): roadside objects standing in the park
//     strip (|origin x| < STRIP_MAX_X: street trees, lamp posts) fade above
//     head height when their origin is within nearFade.far metres of the
//     camera along the street (fully faded inside nearFade.near).
import * as THREE from 'three';

export const OCC_BOXES = 4;
const N_VEC4 = 3 + OCC_BOXES * 2;

export const ROADSIDE_X = 4.05; // kerb face is at 4.0: anything rooted beyond it is scenery
export const STRIP_MAX_X = 5.8; // park strip + sidewalk: street trees, lamps (lot line is 6)

const PARS_VERTEX = /* glsl */ `
#ifdef USE_FOG
	varying vec4 vGbOcc; // xyz world position, w |object origin x|
	varying float vGbOz; // object origin z
#endif
`;

const VERTEX = /* glsl */ `
#ifdef USE_FOG
	{
		vec4 gbOrigin = vec4( 0.0, 0.0, 0.0, 1.0 );
		#ifdef USE_BATCHING
			gbOrigin = batchingMatrix * gbOrigin;
		#endif
		#ifdef USE_INSTANCING
			gbOrigin = instanceMatrix * gbOrigin;
		#endif
		gbOrigin = modelMatrix * gbOrigin;
		vec3 gbWorld = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz );
		vGbOcc = vec4( gbWorld, abs( gbOrigin.x ) );
		vGbOz = gbOrigin.z;
	}
#endif
`;

const PARS_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
	varying vec4 vGbOcc;
	varying float vGbOz;
	uniform vec4 gbOcc[ ${N_VEC4} ];
	float gbBayer( vec2 p ) {
		const float m[ 16 ] = float[ 16 ]( 0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0 );
		ivec2 i = ivec2( mod( p, 4.0 ) );
		return ( m[ i.x + i.y * 4 ] + 0.5 ) / 16.0;
	}
#endif
`;

// Runs early in main() (clipping_planes_fragment), before any lighting work.
const FRAGMENT = /* glsl */ `
#ifdef USE_FOG
	if ( gbOcc[ 0 ].x > 0.5 && vGbOcc.w > gbOcc[ 1 ].w ) {
		vec3 gbP = vGbOcc.xyz;
		vec3 gbDir = isOrthographic ? gbOcc[ 1 ].xyz : normalize( gbP - cameraPosition );
		float gbFade = 0.0;
		if ( gbOcc[ 0 ].y > 0.5 && vGbOcc.w < gbOcc[ 2 ].x ) {
			// Whole object at once (by its origin), so a canopy dissolves evenly.
			float d = abs( vGbOz - cameraPosition.z );
			gbFade = gbOcc[ 2 ].w * ( 1.0 - smoothstep( gbOcc[ 0 ].w, gbOcc[ 0 ].z, d ) ) * smoothstep( gbOcc[ 2 ].y, gbOcc[ 2 ].z, gbP.y );
		}
		vec3 gbSafe = mix( gbDir, vec3( 1e-5 ), vec3( lessThan( abs( gbDir ), vec3( 1e-5 ) ) ) );
		vec3 gbInv = 1.0 / gbSafe;
		for ( int i = 0; i < ${OCC_BOXES}; i ++ ) {
			vec4 mn = gbOcc[ 3 + i * 2 ];
			vec4 mx = gbOcc[ 4 + i * 2 ];
			if ( mx.w <= 0.0 || gbP.y < mn.w ) continue;
			vec3 t0 = ( mn.xyz - gbP ) * gbInv;
			vec3 t1 = ( mx.xyz - gbP ) * gbInv;
			vec3 tl = min( t0, t1 );
			vec3 th = max( t0, t1 );
			float tn = max( max( tl.x, tl.y ), tl.z );
			float tf = min( min( th.x, th.y ), th.z );
			if ( tf > tn && tn > 0.0 ) {
				gbFade = max( gbFade, mx.w * smoothstep( 0.0, 0.7, tf - tn ) * smoothstep( 0.15, 0.9, tn ) );
			}
		}
		if ( gbFade > gbBayer( gl_FragCoord.xy ) ) discard;
	}
#endif
`;

const LIBS = ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'matcap', 'points', 'sprite', 'dashed'];

let shared = null;

/**
 * Patch the shader chunks once (idempotent) and return the shared uniform
 * array. Must run before the first material compiles (the Renderer does it
 * in its constructor).
 */
export function installOcclusion() {
  if (shared) return shared;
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

const _fwd = new THREE.Vector3();

/** Per-frame writer for the shared uniform array. */
export class Occlusion {
  constructor() {
    this.data = installOcclusion();
    this.enabled = true;
    this.nearFade = { near: 10, far: 17, max: 0.9 }; // along-street metres from the camera
    this.canopy = { y0: 2.3, y1: 3.6 }; // fade starts above head height
    this._box = 0;
  }

  /** Start a frame: camera pose + which rules apply. */
  begin(camera, { nearFade = false } = {}) {
    const d = this.data;
    d.fill(0);
    if (!this.enabled || !camera) return this;
    camera.getWorldDirection(_fwd);
    d[0] = 1;
    d[1] = nearFade ? 1 : 0;
    d[2] = this.nearFade.far;
    d[3] = this.nearFade.near;
    d[4] = _fwd.x;
    d[5] = _fwd.y;
    d[6] = _fwd.z;
    d[7] = ROADSIDE_X;
    d[8] = STRIP_MAX_X;
    d[9] = this.canopy.y0;
    d[10] = this.canopy.y1;
    d[11] = this.nearFade.max;
    this._box = 0;
    return this;
  }

  /**
   * Keep this world AABB visible. ymin: occluder fragments below this height
   * are never cut (protects mailboxes and fences); fade: max dither 0..1.
   */
  keep(minX, minY, minZ, maxX, maxY, maxZ, { ymin = 0.3, fade = 0.85 } = {}) {
    if (!this.data[0] || this._box >= OCC_BOXES) return this;
    const o = 12 + this._box * 8;
    const d = this.data;
    d[o] = Math.min(minX, maxX);
    d[o + 1] = Math.min(minY, maxY);
    d[o + 2] = Math.min(minZ, maxZ);
    d[o + 3] = ymin;
    d[o + 4] = Math.max(minX, maxX);
    d[o + 5] = Math.max(minY, maxY);
    d[o + 6] = Math.max(minZ, maxZ);
    d[o + 7] = fade;
    this._box++;
    return this;
  }

  clear() {
    this.data.fill(0);
    this._box = 0;
  }
}
