// In-engine asset viewer: renders packed GLBs through the game's real material
// library. Driven by scripts/assets/lineup.mjs via window.__viewer.
import * as THREE from 'three';
import { glbs } from '../../../src/assets/GlbLibrary.js';
import { Animator } from '../../../src/assets/Animator.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;

const LOOKS = {
  // Calibrated so a sunlit surface shows roughly its palette colour:
  // sun*cos/PI + hemi/PI ~= 1.1, shade ~= 0.5.
  morning: { sky: ['#5fa3e0', '#cfe6f5'], hemi: ['#dcebff', '#b3a98a', 1.7], sun: ['#FFE9CC', 3.3, [0.55, 0.62, 0.56]], exposure: 1.0, ground: '#78A84E' },
  night: { sky: ['#0b1230', '#2a3560'], hemi: ['#5a6aa8', '#1c1a2a', 0.55], sun: ['#9db4ff', 0.5, [-0.4, 0.75, 0.5]], exposure: 1.0, ground: '#2f4a2c' },
};
const scene = new THREE.Scene();
const hemi = new THREE.HemisphereLight();
const sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(hemi, sun, sun.target);
const groundMat = new THREE.MeshStandardMaterial({ roughness: 1 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const content = new THREE.Group();
scene.add(content);

function setLook(name) {
  const L = LOOKS[name] ?? LOOKS.morning;
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, L.sky[0]); grad.addColorStop(1, L.sky[1]);
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
  hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
  sun.color.set(L.sun[0]); sun.intensity = L.sun[1];
  sun.userData.dir = new THREE.Vector3(...L.sun[2]).normalize();
  renderer.toneMappingExposure = L.exposure;
  groundMat.color.set(L.ground);
}

function refPost(x) {
  // 1.75 m scale reference
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.75, 0.15), new THREE.MeshStandardMaterial({ color: '#e8e8ee', roughness: 1 }));
  m.position.set(x, 0.875, 0); m.castShadow = true;
  return m;
}

function fitShadow(box) {
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1) * 1.2;
  sun.target.position.copy(c);
  sun.position.copy(c).addScaledVector(sun.userData.dir, r * 3 + 10);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 6 + 30 });
  sun.shadow.camera.updateProjectionMatrix();
}

const libs = () => glbs.list().filter((a) => a.name.startsWith('anim_') || a.clips.length).flatMap((a) => glbs.clips(a.name));

function add(name, x, opts = {}) {
  const o = glbs.instance(name, opts);
  if (!o) return null;
  o.position.x = x;
  if (opts.rotY) o.rotation.y = opts.rotY;
  content.add(o);
  if (opts.clip) {
    const an = new Animator(o, libs());
    an.play(opts.clip, { fade: 0 });
    an.update(opts.t ?? 0);
  }
  o.updateMatrixWorld(true);
  return o;
}

function view(camera, box, az, el, dist = 1) {
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const r = Math.max(size.length() / 2, 0.4);
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  const d = (r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 0.72 * dist;
  // az 0 = looking at the model's FRONT (+Z)
  camera.position.set(c.x + Math.sin(a) * Math.cos(e) * d, c.y + Math.sin(e) * d, c.z + Math.cos(a) * Math.cos(e) * d);
  camera.near = 0.05; camera.far = d * 4 + 50;
  camera.lookAt(c);
  camera.updateProjectionMatrix();
}

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 500);
const ANGLES = { front: [0, 8], lineup: [22, 12], three_quarter: [35, 22], side: [90, 8], back: [180, 12], rear_three_quarter: [150, 22], chase: [180, 18], top: [20, 70] };

function clear() { while (content.children.length) content.remove(content.children[0]); }

// Four views of one asset in a 2x2 grid.
function turntable({ name, look = 'morning', paint, clip, t, views = ['front', 'three_quarter', 'side', 'rear_three_quarter'], extra = [] }) {
  clear(); setLook(look);
  const o = add(name, 0, { paint, clip, t });
  if (!o) return { error: `no asset ${name}` };
  for (const e of extra) add(e.name, e.x ?? 0, e);
  const box = new THREE.Box3().setFromObject(content);
  box.min.y = 0;
  content.add(refPost(box.min.x - 0.6));
  fitShadow(new THREE.Box3().setFromObject(content));
  const W = innerWidth, H = innerHeight;
  renderer.setScissorTest(true);
  views.slice(0, 4).forEach((v, i) => {
    const x = (i % 2) * (W / 2), y = (1 - Math.floor(i / 2)) * (H / 2);
    renderer.setViewport(x, y, W / 2, H / 2); renderer.setScissor(x, y, W / 2, H / 2);
    camera.aspect = W / H; view(camera, box, ...ANGLES[v]);
    renderer.clear(); renderer.render(scene, camera);
  });
  renderer.setScissorTest(false);
  return { ok: true, tris: glbs.list().find((a) => a.name === name)?.tris };
}

// Several assets side by side at true relative scale.
function lineup({ names, look = 'morning', angle = 'lineup', gap = 0.6 }) {
  clear(); setLook(look);
  let x = 0;
  const placed = [];
  content.add(refPost(-0.8));
  for (const n of names) {
    const o = add(n, 0);
    if (!o) continue;
    const b = new THREE.Box3().setFromObject(o);
    o.position.x = x - b.min.x;
    o.updateMatrixWorld(true);
    x += b.max.x - b.min.x + gap;
    placed.push(n);
  }
  const box = new THREE.Box3().setFromObject(content);
  box.min.y = 0;
  fitShadow(box);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  const size = box.getSize(new THREE.Vector3());
  // fit width rather than the bounding sphere
  view(camera, box, ...ANGLES[angle], Math.min(1, Math.max(0.45, (size.x / camera.aspect + size.y) / size.length())));
  renderer.clear(); renderer.render(scene, camera);
  return { ok: true, placed };
}

const t0 = performance.now();
const count = await glbs.loadAll();
window.__viewer = {
  count, loadMs: performance.now() - t0, list: () => glbs.list(), catalog: glbs.catalog, turntable, lineup,
  gpu: (() => { const gl = renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })(),
};
