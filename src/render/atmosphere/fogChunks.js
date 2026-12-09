// Height-aware distance fog with sun in-scatter, and drifting cloud shadows,
// patched into three's shader chunks ONCE, globally. Every built-in material
// (standard, lambert, phong, basic, points, sprites, lines) picks it up; a
// ShaderMaterial that includes the fog chunks without our uniform falls back
// to three's linear fog.
//
// The extra parameters live in ONE shared struct uniform, `gbFog`. three
// clones material uniforms from ShaderLib at program creation, but copies a
// plain-object value by reference — so every material sees FOG_UNIFORM.value
// and Atmosphere updates it in one place.
//
// Fog is applied after tone mapping and colour-space conversion (three's chunk
// order), so colours in here are in OUTPUT (sRGB) space, like three's fogColor.
import * as THREE from 'three';

export const FOG_UNIFORM = {
  value: {
    on: 0, // 0 = three's plain linear fog
    sunDir: new THREE.Vector3(0, 1, 0), // world, toward the sun
    sunColor: new THREE.Color(1, 1, 1), // output space
    glow: 0, // sun in-scatter strength 0..1
    height: 0.5, // how much tall things escape the fog (0 = flat fog)
    falloff: 0.06, // 1/m: height decay of the fog density
    clouds: 0, // cloud-shadow strength on direct light 0..1
    cloudCover: 0.5,
    cloudTime: 0,
    // orthographic (iso) views: an aerial haze toward the top of the screen,
    // by view depth (set each frame from the iso camera's distance)
    iso: 0,
    isoNear: 35,
    isoFar: 50,
  },
};

const PARS_VERTEX = /* glsl */ `
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vGbFogWorld;
#endif
`;

const VERTEX = /* glsl */ `
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	// world position from the view-space one (the view matrix is rigid)
	vGbFogWorld = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz );
#endif
`;

const PARS_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
	#define GB_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vGbFogWorld;
	struct GbFog {
		float on;
		vec3 sunDir;
		vec3 sunColor;
		float glow;
		float height;
		float falloff;
		float clouds;
		float cloudCover;
		float cloudTime;
		float iso;
		float isoNear;
		float isoFar;
	};
	uniform GbFog gbFog;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif

	float gbHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
	float gbNoise( vec2 p ) {
		vec2 i = floor( p ), f = fract( p );
		f = f * f * ( 3.0 - 2.0 * f );
		return mix( mix( gbHash( i ), gbHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( gbHash( i + vec2( 0.0, 1.0 ) ), gbHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
	}
	// 1 = full sun, lower under a drifting cloud. Cloud blobs ~60 m across,
	// projected along the sun direction from a deck 400 m up.
	float gbCloudShadow( vec3 w ) {
		if ( gbFog.clouds <= 0.0 ) return 1.0;
		vec2 p = w.xz + gbFog.sunDir.xz / max( gbFog.sunDir.y, 0.25 ) * 400.0;
		p = p * 0.026 + vec2( gbFog.cloudTime, gbFog.cloudTime * 0.4 );
		float n = gbNoise( p ) * 0.65 + gbNoise( p * 2.3 + 7.1 ) * 0.35;
		float edge = 0.78 - gbFog.cloudCover * 0.55;
		return 1.0 - gbFog.clouds * smoothstep( edge, edge + 0.1, n );
	}
#endif
`;

const FRAGMENT = /* glsl */ `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
		vec3 gbFogCol = fogColor;
	#else
		float fogFactor;
		vec3 gbFogCol = fogColor;
		if ( gbFog.on > 0.5 && isOrthographic ) {
			// iso: the far edge of the view takes on the mood's haze colour,
			// roofs and treetops a little less than the ground
			float f = smoothstep( gbFog.isoNear, gbFog.isoFar, vFogDepth );
			float hk = exp( - max( vGbFogWorld.y, 0.0 ) * gbFog.falloff );
			fogFactor = gbFog.iso * f * mix( 0.6, 1.0, hk );
		} else if ( gbFog.on > 0.5 ) {
			vec3 rel = vGbFogWorld - cameraPosition;
			float dist = length( rel );
			// smooth ramp, crisp up close: nothing before fogNear
			float f = clamp( ( dist - fogNear ) / ( fogFar - fogNear ), 0.0, 1.0 );
			f = f * f * ( 3.0 - 2.0 * f );
			// height: fog is densest at street level; roofs and treetops hold
			// their silhouettes a little longer
			float hk = exp( - max( vGbFogWorld.y, 0.0 ) * gbFog.falloff );
			fogFactor = f * mix( 1.0 - gbFog.height, 1.0, hk );
			// sun in-scatter: looking toward the sun, the haze takes its colour
			float s = max( dot( rel / max( dist, 1e-3 ), gbFog.sunDir ), 0.0 );
			gbFogCol = mix( fogColor, gbFog.sunColor, gbFog.glow * ( pow( s, 6.0 ) * 0.7 + pow( s, 32.0 ) * 0.3 ) );
		} else {
			fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		}
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, gbFogCol, fogFactor );
#endif
`;

const DIRECTIONAL_ORIG = /* glsl */ `light.color = directionalLight.color;
		light.direction = directionalLight.direction;`;
const DIRECTIONAL_PATCHED = /* glsl */ `light.color = directionalLight.color;
		#ifdef GB_FOG
		light.color *= gbCloudShadow( vGbFogWorld );
		#endif
		light.direction = directionalLight.direction;`;

let patched = false;

/** Patch the fog chunks and register the shared uniform (idempotent). */
export function installFog() {
  if (patched) return;
  patched = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = PARS_VERTEX;
  C.fog_vertex = VERTEX;
  C.fog_pars_fragment = PARS_FRAGMENT;
  C.fog_fragment = FRAGMENT;
  if (C.lights_pars_begin.includes(DIRECTIONAL_ORIG))
    C.lights_pars_begin = C.lights_pars_begin.replace(DIRECTIONAL_ORIG, DIRECTIONAL_PATCHED);
  THREE.UniformsLib.fog.gbFog = FOG_UNIFORM;
  for (const lib of Object.values(THREE.ShaderLib)) {
    if (lib.uniforms?.fogColor) lib.uniforms.gbFog = FOG_UNIFORM;
  }
}

const _c = new THREE.Color();

/** Push a preset's fog parameters into the shared uniform. */
export function setFog(p, sunDir) {
  const u = FOG_UNIFORM.value;
  const f = p.fog;
  u.on = 1;
  u.sunDir.copy(sunDir);
  // output-space colour, like three's own fogColor
  _c.set(f.sunColor ?? p.sun.color);
  u.sunColor.copy(_c).convertLinearToSRGB();
  u.glow = f.glow ?? 0.4;
  u.height = f.height ?? 0.45;
  u.falloff = f.falloff ?? 0.05;
  u.clouds = p.clouds.shadow ?? 0;
  u.cloudCover = Math.min(0.85, p.clouds.cover ?? 0.4);
  u.iso = f.iso ?? 0.45;
}

export function resetFog() {
  FOG_UNIFORM.value.on = 0;
  FOG_UNIFORM.value.clouds = 0;
}
