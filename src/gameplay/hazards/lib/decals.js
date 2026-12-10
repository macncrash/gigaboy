// DecalField: flat markings on the ground (target rings, soft shadows,
// headlight pools, pickup glows, the ring-cam's laser spot) as ONE instanced
// draw call. Each decal is a handle you move every frame; decals follow an
// optional Object3D's world x/z and are dropped when it leaves the scene.
//
// Shapes: DISC (soft radial), RING (bright edge, faint fill), SPOT (hard-ish
// edge), POOL (elongated soft pool for headlights). Normal alpha blending, so
// three's fog treats them like the road they lie on.
import * as THREE from 'three';
import { FOG_UNIFORM } from '../../../render/atmosphere/fogChunks.js';

export const DISC = 0;
export const RING = 1;
export const SPOT = 2;

const VERT = /* glsl */ `
attribute vec4 dColor;
attribute float dShape;
varying vec4 vColor;
varying float vShape;
varying vec2 vUv;
#include <common>
#include <fog_pars_vertex>
void main() {
	vColor = dColor;
	vShape = dShape;
	vUv = uv * 2.0 - 1.0;
	vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
varying vec4 vColor;
varying float vShape;
varying vec2 vUv;
#include <common>
#include <fog_pars_fragment>
void main() {
	float r = length( vUv );
	if ( r > 1.0 ) discard;
	float a;
	if ( vShape < 0.5 ) {
		a = 1.0 - r * r;
		a *= a;
	} else if ( vShape < 1.5 ) {
		float edge = smoothstep( 0.78, 0.9, r ) * ( 1.0 - smoothstep( 0.93, 1.0, r ) );
		a = edge + 0.18 * ( 1.0 - r );
	} else {
		a = 1.0 - smoothstep( 0.72, 1.0, r );
	}
	gl_FragColor = vec4( vColor.rgb, vColor.a * a );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}
`;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

function inScene(o) {
  while (o.parent) o = o.parent;
  return o.isScene === true;
}

export class DecalField {
  constructor(max = 64) {
    this.max = max;
    this.decals = [];
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.color = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.shape = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('dColor', this.color);
    geo.setAttribute('dShape', this.shape);
    const uniforms = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
    uniforms.gbFog = FOG_UNIFORM;
    this.material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      fog: true,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.name = 'decal-field';
  }

  attach(parent) {
    if (this.mesh.parent !== parent) parent.add(this.mesh);
    return this;
  }

  /**
   * A decal. `follow` (optional Object3D) supplies world x/z each frame (plus
   * dx/dz offsets); otherwise set handle.x/z yourself. Set `a` = 0 to hide.
   */
  add({ follow = null, x = 0, y = 0.02, z = 0, w = 1, d = 1, yaw = 0, color = 0xffffff, a = 1, shape = DISC } = {}) {
    const dec = { follow, x, y, z, w, d, yaw, color: new THREE.Color(color), a, shape, dx: 0, dz: 0 };
    if (this.decals.length < this.max) this.decals.push(dec);
    return dec;
  }

  update() {
    const D = this.decals;
    let n = 0;
    const C = this.color.array;
    const S = this.shape.array;
    for (let i = 0; i < D.length; i++) {
      const dec = D[i];
      if (dec.dead || (dec.follow && !inScene(dec.follow))) {
        dec.dead = true;
        continue;
      }
      D[n] = dec;
      if (dec.follow) {
        dec.follow.updateWorldMatrix(true, false);
        _p.setFromMatrixPosition(dec.follow.matrixWorld);
        dec.x = _p.x + dec.dx;
        dec.z = _p.z + dec.dz;
      }
      const vis = dec.a > 0.003 && dec.w > 0 && (!dec.follow || dec.follow.visible);
      _p.set(dec.x, dec.y, dec.z);
      _q.setFromEuler(_e.set(0, dec.yaw, 0));
      _s.set(vis ? dec.w : 0, 1, vis ? dec.d : 0);
      this.mesh.setMatrixAt(n, _m.compose(_p, _q, _s));
      C[n * 4] = dec.color.r;
      C[n * 4 + 1] = dec.color.g;
      C[n * 4 + 2] = dec.color.b;
      C[n * 4 + 3] = vis ? Math.min(1, dec.a) : 0;
      S[n] = dec.shape;
      n++;
    }
    D.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.color.needsUpdate = this.shape.needsUpdate = true;
  }

  clear() {
    this.decals.length = 0;
    this.mesh.count = 0;
  }

  dispose() {
    this.clear();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}
