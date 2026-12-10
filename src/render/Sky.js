// Sky dome: one shader on an inside-out sphere that rotates with the camera
// but never translates. No texture files — clouds sample a small noise
// texture generated at runtime (atmosphere/noise.js).
//
//   gradient  zenith -> mid -> a warm horizon band, a glow toward the sun
//   sun       disc + halo;  moon: shaded disc + halo (night)
//   stars     two sizes, tinted, twinkling
//   cumulus   a short ray-march through a slab: flat bases (the slab floor),
//             domed tops, lit from the sun side, underlit at sunset,
//             posterised so they read painted rather than photographic
//   cirrus    a thin, stretched high layer drifting the other way
//   horizon   melts into the exact fog colour (+ sun in-scatter) the world
//             fades to, so the far street and the sky meet without a seam
//
// Drawn LAST among opaques at the far plane with a depth test, so it only
// shades the pixels nothing else covered.
import * as THREE from 'three';
import { makeNoiseTexture } from './atmosphere/noise.js';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww; // exactly on the far plane
}`;

const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uTop, uMid, uHorizon, uGround, uSunDir, uSunColor;
uniform vec3 uCloudLit, uCloudShade, uCloudUnder, uMoonDir, uMoonColor;
uniform vec3 uFogOut, uFogSunOut; // output (sRGB) space, as the world fog
uniform float uCover, uThick, uUnder, uCirrus, uTime, uStars, uDisc, uGlow, uMoon, uMoonSize, uFogGlow, uHaze, uSteps, uFlash;
uniform vec3 uFlashDir;
uniform sampler2D uNoise;

const vec4 FBM = vec4(0.5, 0.27, 0.15, 0.08);
const float HB = 1.0;   // cloud floor (camera at 0)
const float SCALE = 0.16;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

// Find where the ray first enters a cloud (linear refinement between march
// samples: smooth, no slicing bands), then paint that point: the slab floor
// gives flat, shaded bases; points higher up are domed tops catching the sun.
float cloudDensity(vec2 q, float hf, float edge, float lod) {
  vec4 nz = textureLod(uNoise, q, lod);
  float n = nz.r * 0.62 + nz.g * 0.24 + nz.b * 0.1 + nz.a * 0.04;
  return n - edge - hf * hf * 0.34;
}

vec4 cumulus(vec3 d) {
  float t0 = HB / d.y;
  if (t0 > 11.0 || uCover <= 0.0) return vec4(0.0);
  float t1 = min((HB + uThick) / d.y, t0 + 1.6);
  // STEPS is the compile-time maximum; uSteps (quality tier) is how many run
  float nSteps = clamp(uSteps, 3.0, float(STEPS));
  float dt = (t1 - t0) / (nSteps - 1.0);
  float lod = clamp(log2(t0 * 0.07 / max(d.y, 0.05)), 0.0, 4.0);
  vec2 wind = vec2(uTime, uTime * 0.35);
  // keep a little clear sky around a visible sun (art direction, not physics)
  float edge = 1.0 - uCover + 0.3 * uDisc * pow(max(dot(d, uSunDir), 0.0), 60.0);
  float t = t0, prevD = -1.0, prevT = t0, hitT = -1.0, maxD = -1.0;
  for (int i = 0; i < STEPS; i++) {
    if (float(i) >= nSteps) break;
    vec3 p = d * t;
    float hf = clamp((p.y - HB) / uThick, 0.0, 1.0);
    float dens = cloudDensity(p.xz * SCALE + wind, hf, edge, lod);
    maxD = max(maxD, dens);
    if (hitT < 0.0 && dens > 0.0) hitT = i == 0 ? t : mix(prevT, t, prevD / (prevD - dens));
    prevD = dens; prevT = t;
    t += dt;
  }
  if (hitT < 0.0) return vec4(0.0);
  vec3 p = d * hitT;
  float hf = clamp((p.y - HB) / uThick, 0.0, 1.0);
  vec2 q = p.xz * SCALE + wind;
  vec2 sunOff = normalize(uSunDir.xz + vec2(1e-4)) * 0.05;
  float n = cloudDensity(q, 0.0, 0.0, lod);
  float ns = cloudDensity(q + sunOff, 0.0, 0.0, lod);
  // lit toward the top and on the side facing the sun; the floor stays shaded
  float lit = clamp(0.18 + hf * 1.1 + (n - ns) * 6.0 + uSunDir.y * 0.25, 0.0, 1.0);
  lit = mix(lit, floor(lit * 3.0 + 0.5) / 3.0, 0.5); // painted bands
  vec3 c = mix(uCloudShade, uCloudLit, lit);
  // a low sun lights the bases from below
  c = mix(c, uCloudUnder, uUnder * (1.0 - hf) * (1.0 - lit * 0.5));
  // silver lining: thin edges facing the sun catch the light
  float sunFace = max(dot(normalize(d.xz + vec2(1e-4)), normalize(uSunDir.xz + vec2(1e-4))), 0.0);
  c = mix(c, uCloudLit, (1.0 - smoothstep(0.0, 0.05, maxD)) * (0.35 + 0.4 * sunFace));
  float a = smoothstep(0.0, 0.03, maxD) * (1.0 - smoothstep(5.0, 11.0, t0));
  return vec4(c * a, a);
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float up = clamp(h, 0.0, 1.0);
  vec2 dh = normalize(d.xz + vec2(1e-5));
  vec2 sh = normalize(uSunDir.xz + vec2(1e-5));
  float towardSun = max(dot(dh, sh), 0.0);

  // gradient: zenith -> mid sky -> a thin warm band at the horizon (mixing the
  // warm horizon straight into the blue would pass through grey)
  vec3 col = mix(uMid, uTop, pow(up, 0.5));
  col = mix(col, uHorizon, exp(-up * 6.0));
  // the horizon glows brighter toward the sun
  col += uSunColor * uGlow * exp(-up * 9.0) * (0.25 + pow(towardSun, 3.0)) * 0.35;
  col = mix(col, uGround, smoothstep(0.0, -0.08, h));

  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(s, 24.0) * 0.18 + pow(s, 5.0) * 0.08) * uDisc;

  if (uStars > 0.0 && h > 0.0) {
    vec2 g = d.xz / (h + 0.35) * 70.0;
    float st = hash(floor(g));
    float tw = 0.65 + 0.35 * sin(uTime * 900.0 + st * 60.0);
    vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), hash(floor(g) + 3.1));
    float big = step(0.996, st) * smoothstep(0.34, 0.02, length(fract(g) - 0.5));
    vec2 g2 = g * 2.3;
    float small = step(0.985, hash(floor(g2) + 11.0)) * smoothstep(0.25, 0.0, length(fract(g2) - 0.5)) * 0.5;
    col += tint * (big + small) * tw * uStars * smoothstep(0.03, 0.3, h);
  }

  if (uMoon > 0.0) {
    float c = dot(d, uMoonDir);
    float ang = sqrt(max(2.0 * (1.0 - c), 0.0));
    float r = uMoonSize;
    col += uMoonColor * (exp(-ang / r * 0.9) * 0.10 + exp(-ang / r * 0.25) * 0.05) * uMoon; // halo
    if (ang < r * 1.05) {
      // local disc coords
      vec3 ax = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
      vec3 ay = cross(ax, uMoonDir);
      vec2 uv = vec2(dot(d, ax), dot(d, ay)) / r;
      float m = textureLod(uNoise, uv * 0.18 + 0.3, 0.0).g * 0.6 + textureLod(uNoise, uv * 0.35 + 0.7, 0.0).b * 0.4;
      float maria = smoothstep(0.5, 0.62, m);
      float limb = sqrt(max(1.0 - dot(uv, uv), 0.0));
      vec3 mc = uMoonColor * (0.78 + 0.22 * limb) * (1.0 - maria * 0.22);
      col = mix(col, mc, smoothstep(1.0, 0.94, length(uv)) * uMoon);
    }
  }

  float cloudA = 0.0;
  if (h > 0.0) {
    // cirrus: thin streaks high up, drifting across the cumulus wind
    if (uCirrus > 0.0) {
      vec2 cu = d.xz / (h + 0.06) * 0.16;
      cu = mat2(0.8, -0.6, 0.6, 0.8) * cu;
      cu = cu * vec2(1.0, 4.0) + vec2(-uTime * 0.6, uTime * 0.2);
      float lod = clamp(log2(0.4 / max(h, 0.03)), 0.0, 5.0);
      float n = dot(textureLod(uNoise, cu, lod), vec4(0.45, 0.3, 0.17, 0.08));
      n *= 0.75 + 0.5 * textureLod(uNoise, cu * 0.23 + 0.5, lod).r;
      float c = smoothstep(0.5, 0.78, n) * uCirrus * smoothstep(0.02, 0.2, h);
      vec3 cc = mix(uCloudLit, uCloudUnder, uUnder * 0.6);
      col = mix(col, cc, c * 0.7);
    }
    vec4 cl = cumulus(d);
    // distant clouds take on the horizon haze
    cl.rgb = mix(cl.rgb, uHorizon * cl.a, smoothstep(0.25, 0.0, h) * uHaze);
    // clouds near the sun glow from behind
    cl.rgb += uSunColor * pow(s, 10.0) * 0.35 * cl.a * uDisc;
    col = col * (1.0 - cl.a) + cl.rgb;
    cloudA = cl.a;
    // lightning: the cloud deck lights up from within, brightest toward the strike
    if (uFlash > 0.0) {
      float fd = pow(max(dot(d, uFlashDir), 0.0), 3.0);
      col += vec3(0.75, 0.8, 1.0) * uFlash * (0.25 + 0.75 * fd) * (0.35 + 0.65 * cloudA) * smoothstep(-0.02, 0.15, h);
    }
  }

  col += uSunColor * smoothstep(0.9993, 0.9997, dot(d, uSunDir)) * 1.5 * uDisc * (1.0 - cloudA);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  // melt into the world's fog colour at the horizon (same in-scatter as the
  // fog chunk, in output space)
  vec3 fogc = mix(uFogOut, uFogSunOut, uFogGlow * (pow(max(dot(d, uSunDir), 0.0), 6.0) * 0.7 + pow(max(dot(d, uSunDir), 0.0), 32.0) * 0.3));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogc, 1.0 - smoothstep(-0.004, 0.05, h));
  gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // dither the gradients
}`;

const MAX_STEPS = 12;
const _c = new THREE.Color();
const out = (target, hex) => target.copy(_c.set(hex)).convertLinearToSRGB();

export class Sky {
  // steps: cloud ray-march samples (quality) — follows setSteps() without a
  // recompile up to MAX_STEPS; noise: a shared noise texture
  constructor({ steps = 10, noise = null } = {}) {
    this._ownNoise = !noise;
    this.noise = noise ?? makeNoiseTexture();
    this.uniforms = {
      uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
      uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() }, uCloudUnder: { value: new THREE.Color() },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonColor: { value: new THREE.Color() },
      uFogOut: { value: new THREE.Color() }, uFogSunOut: { value: new THREE.Color() },
      uCover: { value: 0.45 }, uThick: { value: 0.45 }, uUnder: { value: 0 }, uCirrus: { value: 0 },
      uTime: { value: 0 }, uStars: { value: 0 }, uDisc: { value: 1 }, uGlow: { value: 0.3 },
      uMoon: { value: 0 }, uMoonSize: { value: 0.035 }, uFogGlow: { value: 0.4 }, uHaze: { value: 0.6 },
      uSteps: { value: steps }, uFlash: { value: 0 }, uFlashDir: { value: new THREE.Vector3(0.3, 0.35, -0.9).normalize() },
      uNoise: { value: this.noise },
    };
    this.speed = 0.004;
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: { STEPS: Math.max(steps, MAX_STEPS) },
        side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1e6; // after every opaque: fills only what is left
    this.mesh.name = 'sky';
  }

  /** Cloud ray-march samples for the current quality tier (no recompile). */
  setSteps(n) {
    this.uniforms.uSteps.value = Math.min(n, MAX_STEPS);
  }

  /** Lightning flash 0..1 (and where in the sky it struck). */
  setFlash(k, dir = null) {
    this.uniforms.uFlash.value = k;
    if (dir) this.uniforms.uFlashDir.value.copy(dir);
  }

  get time() {
    return this.uniforms.uTime.value;
  }

  apply(p) {
    const u = this.uniforms;
    const cl = p.clouds;
    u.uTop.value.set(p.sky.top); u.uMid.value.set(p.sky.mid ?? p.sky.top); u.uHorizon.value.set(p.sky.horizon); u.uGround.value.set(p.sky.ground);
    u.uSunDir.value.set(...p.sun.dir).normalize();
    u.uSunColor.value.set(p.sun.color); u.uDisc.value = p.sun.disc ?? 1;
    u.uGlow.value = p.sky.glow ?? 0.3;
    u.uCloudLit.value.set(cl.lit); u.uCloudShade.value.set(cl.shade); u.uCloudUnder.value.set(cl.under ?? cl.lit);
    u.uUnder.value = cl.underAmount ?? 0;
    u.uCover.value = cl.cover; u.uThick.value = cl.thick ?? 0.45; u.uCirrus.value = cl.cirrus ?? 0;
    u.uHaze.value = cl.haze ?? 0.6;
    u.uStars.value = p.stars ?? 0;
    u.uMoon.value = p.moon ? 1 : 0;
    if (p.moon) {
      u.uMoonDir.value.set(...p.moon.dir).normalize();
      u.uMoonColor.value.set(p.moon.color ?? '#f4f1e6');
      u.uMoonSize.value = p.moon.size ?? 0.035;
    }
    out(u.uFogOut.value, p.fog.color);
    out(u.uFogSunOut.value, p.fog.sunColor ?? p.sun.color);
    u.uFogGlow.value = p.fog.glow ?? 0.4;
    this.speed = cl.speed ?? 0.004;
  }

  update(dt) { this.uniforms.uTime.value += dt * this.speed; }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    if (this._ownNoise) this.noise.dispose();
  }
}
