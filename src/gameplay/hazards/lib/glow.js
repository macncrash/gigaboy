// GlowField: every small light of a system (head/tail lights, indicators,
// beacons, nav LEDs, crossing lamps …) as ONE additive THREE.Points draw call.
// A lamp follows an Object3D at a local offset; lamps whose object has left
// the scene are dropped automatically, so systems never have to unregister.
//
// Sprites are sized in metres (world diameter) in both cameras, fade in fog
// instead of tinting toward the fog colour (they are additive), and are pulled
// a little toward the camera so the lamp geometry they sit on does not clip them.
import * as THREE from 'three';
import { FOG_UNIFORM } from '../../../render/atmosphere/fogChunks.js';

const VERT = /* glsl */ `
attribute float gSize;
attribute vec3 gColor;
uniform float uScale;   // px per metre at 1 m (perspective)
uniform float uOrtho;   // px per metre (orthographic)
varying vec3 vCol;
#include <common>
#include <fog_pars_vertex>
void main() {
	vCol = gColor;
	float fade = 1.0;
	vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
	bool persp = projectionMatrix[ 2 ][ 3 ] < -0.5;
	if ( persp ) {
		// lamps right under the camera would fill the screen: fade them out
		fade = smoothstep( 2.0, 7.0, -mvPosition.z );
		mvPosition.xyz += normalize( -mvPosition.xyz ) * 0.3;
		gl_PointSize = gSize * uScale / max( -mvPosition.z, 0.1 );
	} else {
		mvPosition.z += 0.3;
		gl_PointSize = gSize * uOrtho;
	}
	gl_PointSize = min( gl_PointSize, 110.0 );
	vCol *= fade;
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
varying vec3 vCol;
#include <common>
#include <fog_pars_fragment>
void main() {
	vec2 c = gl_PointCoord * 2.0 - 1.0;
	float r2 = dot( c, c );
	if ( r2 > 1.0 ) discard;
	float core = exp( -r2 * 22.0 );
	float halo = ( 1.0 - r2 );
	halo = halo * halo * halo * 0.22;
	gl_FragColor = vec4( vCol * ( core * 1.5 + halo ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	vec3 lit = gl_FragColor.rgb;
	#include <fog_fragment>
	#ifdef USE_FOG
	gl_FragColor.rgb = lit * ( 1.0 - fogFactor );
	#endif
}
`;

const _v = new THREE.Vector3();
const _size = new THREE.Vector2();

function inScene(o) {
  while (o.parent) o = o.parent;
  return o.isScene === true;
}

export class GlowField {
  constructor(max = 160) {
    this.max = max;
    this.lamps = [];
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.size = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('gColor', this.col);
    g.setAttribute('gSize', this.size);
    g.setDrawRange(0, 0);
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 600 }, uOrtho: { value: 20 } }]);
    uniforms.gbFog = FOG_UNIFORM; // shared by reference (Atmosphere updates it)
    this.material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: true,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.name = 'glow-field';
    this.points.onBeforeRender = (renderer, scene, camera) => {
      renderer.getDrawingBufferSize(_size);
      const u = this.material.uniforms;
      if (camera.isPerspectiveCamera) u.uScale.value = _size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      else if (camera.isOrthographicCamera) u.uOrtho.value = (_size.y * camera.zoom) / Math.max(1e-3, camera.top - camera.bottom);
      this.material.uniformsNeedUpdate = true;
    };
  }

  /** Put the field in `parent` (once). */
  attach(parent) {
    if (this.points.parent !== parent) parent.add(this.points);
    return this;
  }

  /**
   * A lamp at local (x, y, z) of `obj` (or world space if obj is null).
   * Returns a handle: set `k` (intensity, 0 hides it), `size` (m), `color`.
   */
  add(obj, x, y, z, color, size = 0.4, k = 1) {
    const lamp = { obj, off: new THREE.Vector3(x, y, z), color: new THREE.Color(color), size, k };
    if (this.lamps.length < this.max) this.lamps.push(lamp);
    return lamp;
  }

  /** Write every live lamp into the buffers (call once per frame after things moved). */
  update() {
    const L = this.lamps;
    let n = 0;
    const P = this.pos.array;
    const C = this.col.array;
    const S = this.size.array;
    for (let i = 0; i < L.length; i++) {
      const lamp = L[i];
      if (lamp.dead || (lamp.obj && !inScene(lamp.obj))) {
        lamp.dead = true;
        continue;
      }
      L[n] = lamp; // compact in place
      const vis = lamp.k > 0.002 && (!lamp.obj || lamp.obj.visible);
      if (lamp.obj) {
        lamp.obj.updateWorldMatrix(true, false);
        _v.copy(lamp.off).applyMatrix4(lamp.obj.matrixWorld);
      } else _v.copy(lamp.off);
      P[n * 3] = _v.x;
      P[n * 3 + 1] = _v.y;
      P[n * 3 + 2] = _v.z;
      const k = vis ? lamp.k : 0;
      C[n * 3] = lamp.color.r * k;
      C[n * 3 + 1] = lamp.color.g * k;
      C[n * 3 + 2] = lamp.color.b * k;
      S[n] = vis ? lamp.size * Math.min(1.25, 0.6 + 0.4 * k) : 0;
      n++;
    }
    L.length = n;
    this.points.geometry.setDrawRange(0, n);
    this.pos.needsUpdate = this.col.needsUpdate = this.size.needsUpdate = true;
  }

  clear() {
    this.lamps.length = 0;
    this.points.geometry.setDrawRange(0, 0);
  }

  dispose() {
    this.clear();
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
