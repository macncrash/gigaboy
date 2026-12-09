// Sky dome: vertical gradient, sun disc + glow, painted cumulus and stars, all
// in one shader on an inside-out sphere that rotates with the camera but never
// translates. No textures. Draws first and writes no depth.
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww; // at the far plane
}`;

const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uTop, uMid, uHorizon, uGround, uSunDir, uSunColor, uCloudLit, uCloudShade;
uniform float uCover, uTime, uStars, uDisc;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  // zenith -> mid sky -> a thin warm band at the horizon (mixing the warm
  // horizon straight into the blue would pass through grey)
  float up = clamp(h, 0.0, 1.0);
  vec3 col = mix(uMid, uTop, pow(up, 0.45));
  col = mix(col, uHorizon, exp(-up * 7.0));
  col = mix(col, uGround, smoothstep(0.0, -0.12, h));

  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(s, 24.0) * 0.16 + pow(s, 5.0) * 0.07) * uDisc;

  if (uStars > 0.0 && h > 0.0) {
    vec2 g = d.xz / (h + 0.35) * 60.0;
    float st = hash(floor(g));
    float tw = 0.7 + 0.3 * sin(uTime * 2.0 + st * 60.0);
    col += vec3(0.9, 0.95, 1.0) * step(0.992, st) * smoothstep(0.32, 0.05, length(fract(g) - 0.5)) * tw * uStars * smoothstep(0.02, 0.25, h);
  }

  // Cumulus: fbm on a plane above the camera, lit from the sun side, with a
  // posterised edge so it reads painted rather than photographic.
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.16) * 1.15 + vec2(uTime, uTime * 0.4);
    float n = fbm(uv);
    float edge = 1.0 - uCover;
    float c = smoothstep(edge, edge + 0.07, n);
    float n2 = fbm(uv + uSunDir.xz * 0.22);
    float lit = clamp((n - n2) * 4.0 + 0.62, 0.0, 1.0);
    lit = mix(lit, floor(lit * 3.0 + 0.5) / 3.0, 0.6);
    vec3 cc = mix(uCloudShade, uCloudLit, lit);
    cc = mix(cc, uHorizon, smoothstep(0.22, 0.0, h) * 0.7); // aerial perspective
    col = mix(col, cc, c * smoothstep(0.015, 0.1, h));
  }

  col += uSunColor * smoothstep(0.9993, 0.9997, dot(d, uSunDir)) * 1.5 * uDisc;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor() {
    this.uniforms = {
      uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
      uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() },
      uCover: { value: 0.45 }, uTime: { value: 0 }, uStars: { value: 0 }, uDisc: { value: 1 },
    };
    this.speed = 0.004;
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.name = 'sky';
  }

  apply(p) {
    const u = this.uniforms;
    u.uTop.value.set(p.sky.top); u.uMid.value.set(p.sky.mid ?? p.sky.top); u.uHorizon.value.set(p.sky.horizon); u.uGround.value.set(p.sky.ground);
    u.uSunDir.value.set(...p.sun.dir).normalize();
    u.uSunColor.value.set(p.sun.color); u.uDisc.value = p.sun.disc ?? 1;
    u.uCloudLit.value.set(p.clouds.lit); u.uCloudShade.value.set(p.clouds.shade);
    u.uCover.value = p.clouds.cover; u.uStars.value = p.stars ?? 0;
    this.speed = p.clouds.speed ?? 0.004;
  }

  update(dt) { this.uniforms.uTime.value += dt * this.speed; }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
