// In-engine asset viewer: renders packed GLBs through the game's real material
// library, sky and lighting presets. Driven headless by scripts/assets/lineup.mjs
// through window.__viewer.  turntable() / lineup() look at assets on their own;
// street() drops them into a slice of neighbourhood seen from the game cameras.
import * as THREE from 'three';
import { glbs } from '../../../src/assets/GlbLibrary.js';
import { Animator } from '../../../src/assets/Animator.js';
import { paletteColor } from '../../../src/render/MaterialLibrary.js';
import { preset } from '../../../src/render/presets.js';
import { Sky } from '../../../src/render/Sky.js';
import { ShadowRig } from '../../../src/render/ShadowRig.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;

const scene = new THREE.Scene();
const sky = new Sky();
const hemi = new THREE.HemisphereLight();
const sun = new THREE.DirectionalLight();
const rig = new ShadowRig(sun, { size: 4096, radius: 40 });
scene.add(sky.mesh, hemi, sun, sun.target);
const groundMat = new THREE.MeshStandardMaterial({ roughness: 1 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const content = new THREE.Group();
scene.add(content);
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 500);
const LOOK_ALIAS = { morning: 'golden_morning' };

function setLook(name, { fog = false } = {}) {
  const p = preset(LOOK_ALIAS[name] ?? name);
  sky.apply(p);
  hemi.color.set(p.hemi.sky); hemi.groundColor.set(p.hemi.ground); hemi.intensity = p.hemi.intensity;
  sun.color.set(p.sun.color); sun.intensity = p.sun.intensity;
  rig.setDirection(new THREE.Vector3(...p.sun.dir));
  renderer.toneMappingExposure = p.exposure;
  scene.fog = fog ? new THREE.Fog(p.fog.color, p.fog.near, p.fog.far) : null;
  groundMat.color.copy(paletteColor('grass.lawn'));
  return p;
}

function refPost(x) { // 1.75 m scale reference
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.75, 0.15), new THREE.MeshStandardMaterial({ color: '#e8e8ee', roughness: 1 }));
  m.position.set(x, 0.875, 0); m.castShadow = true;
  return m;
}

function fitShadow(box) {
  const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1) * 1.2;
  rig.configure({ radius: r, depth: r * 6 + 30 });
  rig.update(box.getCenter(new THREE.Vector3()));
}

const libs = () => glbs.list().filter((a) => a.clips.length).flatMap((a) => glbs.clips(a.name));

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

function view(box, az, el, dist = 1) {
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.4);
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  const d = (r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 0.72 * dist;
  // az 0 = looking at the model's FRONT (+Z)
  camera.position.set(c.x + Math.sin(a) * Math.cos(e) * d, c.y + Math.sin(e) * d, c.z + Math.cos(a) * Math.cos(e) * d);
  camera.near = 0.05; camera.far = d * 4 + 50;
  camera.lookAt(c);
  camera.updateProjectionMatrix();
}

const ANGLES = { front: [0, 8], lineup: [22, 12], three_quarter: [35, 22], side: [90, 8], back: [180, 12], rear_three_quarter: [150, 22], chase: [180, 18], top: [20, 70] };

function clear() {
  while (content.children.length) content.remove(content.children[0]);
  ground.visible = true; ground.position.y = 0;
}

function draw(x = 0, y = 0, w = innerWidth, h = innerHeight) {
  renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
  renderer.clear(); renderer.render(scene, camera);
}

// Four views of one asset in a 2x2 grid.
function turntable({ name, look = 'golden_morning', paint, clip, t, views = ['front', 'three_quarter', 'side', 'rear_three_quarter'], extra = [] }) {
  clear(); setLook(look);
  camera.fov = 30;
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
    camera.aspect = W / H; view(box, ...ANGLES[v]);
    draw((i % 2) * (W / 2), (1 - Math.floor(i / 2)) * (H / 2), W / 2, H / 2);
  });
  renderer.setScissorTest(false);
  return { ok: true, tris: glbs.list().find((a) => a.name === name)?.tris };
}

// Several assets side by side at true relative scale.
function lineup({ names, look = 'golden_morning', angle = 'lineup', gap = 0.6 }) {
  clear(); setLook(look);
  camera.fov = 30;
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
  camera.aspect = innerWidth / innerHeight;
  const size = box.getSize(new THREE.Vector3());
  view(box, ...ANGLES[angle], Math.min(1, Math.max(0.45, (size.x / camera.aspect + size.y) / size.length())));
  draw();
  return { ok: true, placed };
}

// ---------------------------------------------------------------- street ---
// A slice of neighbourhood on the game's cross-section (docs/overhaul/STYLE.md):
// road |x| < 4, kerb 4-4.2, park strip 4.2-5, sidewalk 5-6, lot line 6.
// The street runs along Z; the rider travels toward -Z.
const SCHEMES = [
  ['siding.sage', 'trim.white'], ['siding.butter', 'trim.white'], ['siding.sky', 'trim.cream'], ['siding.coral', 'trim.white'],
  ['siding.lavender', 'trim.cream'], ['siding.mint', 'trim.forest'], ['siding.cream', 'trim.navy'], ['siding.teal', 'trim.cream'],
  ['siding.barn', 'trim.white'], ['siding.mustard', 'trim.forest'],
];
const ROOFS = ['roof.brown', 'roof.charcoal', 'roof.slate', 'roof.moss', 'roof.terracotta', 'roof.charcoal', 'roof.brown'];
const ROAD_Y = -0.12, PITCH = 15, Z0 = 12, LOTS = 12;

function slab(x0, x1, z0, z1, y, color, h = 0.02) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), h, Math.abs(z1 - z0)), new THREE.MeshStandardMaterial({ color: paletteColor(color), roughness: 0.95 }));
  m.position.set((x0 + x1) / 2, y - h / 2, (z0 + z1) / 2);
  m.receiveShadow = true;
  content.add(m);
  return m;
}

function rand(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function place(name, parent, local, opts = {}) {
  if (!glbs.has(name)) return null;
  const o = glbs.instance(name, opts);
  o.position.copy(parent.localToWorld(local.clone()));
  o.rotation.y = parent.rotation.y + (opts.rotY ?? 0);
  if (opts.scale) o.scale.setScalar(opts.scale);
  content.add(o);
  return o;
}

const litPane = new THREE.MeshStandardMaterial({ color: '#2a2418', emissive: paletteColor('glass.lit'), emissiveIntensity: 1.6, roughness: 0.4 });

function buildStreet(house = 'house_craftsman_a', emit = 0) {
  const r = rand(7);
  const zA = Z0 + 30, zB = Z0 - PITCH * LOTS - 40;
  ground.visible = false;
  slab(-6, 6, zA + 200, zB - 300, ROAD_Y, 'asphalt.base');
  for (let z = zA; z > zB; z -= 9) slab(-0.08, 0.08, z, z - 4, ROAD_Y + 0.012, 'asphalt.line_yellow', 0.012);
  for (const s of [-1, 1]) {
    slab(s * 4, s * 4.2, zA, zB, 0, 'concrete.curb', 0.2);
    slab(s * 3.6, s * 4, zA, zB, ROAD_Y + 0.006, 'asphalt.gutter', 0.006);
    slab(s * 4.2, s * 5, zA, zB, 0, 'grass.strip', 0.12);
    slab(s * 5, s * 6, zA, zB, 0, 'concrete.sidewalk', 0.12);
    slab(s * 6, s * 400, zA + 200, zB - 300, 0, 'grass.lawn', 0.12);
    for (let i = 0; i < LOTS; i++) {
      const z = Z0 - i * PITCH;
      const [A, B] = SCHEMES[(i * 3 + (s > 0 ? 0 : 5)) % SCHEMES.length];
      const C = ROOFS[(i * 5 + (s > 0 ? 1 : 3)) % ROOFS.length];
      const h = glbs.instance(house, { paint: { A, B, C } });
      if (!h) continue;
      h.position.set(s * 6, 0, z);
      h.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      content.add(h);
      h.updateMatrixWorld(true);
      const an = h.userData.gb.anchors;
      if (emit > 0.5) { // night look-dev: some lit bay windows, porch lights on the nearest lots
        if (r() < 0.65) h.userData.gb.nodes.window_pane?.traverse((o) => { if (o.isMesh) o.material = litPane; });
        if (an.porchlight && i < 4) {
          const pl = new THREE.PointLight('#ffc98a', 14, 9, 1.8);
          pl.position.copy(h.localToWorld(an.porchlight.clone()));
          content.add(pl);
        }
      }
      const L = (x, y, zz) => new THREE.Vector3(x, y, zz);
      if (an.mailbox) place('prop_mailbox_a', h, an.mailbox, { paint: { B } });
      if (an.driveway) { // driveway + apron, in house-local X/Z
        const a = h.localToWorld(L(an.driveway.x - 1.4, 0, 2)), b = h.localToWorld(L(an.driveway.x + 1.4, 0, -11));
        slab(a.x, b.x, a.z, b.z, 0.004, 'concrete.driveway', 0.03);
      }
      if (an.porch) { // front walk from the sidewalk to the steps
        const a = h.localToWorld(L(an.porch.x - 0.55, 0, 0)), b = h.localToWorld(L(an.porch.x + 0.55, 0, an.porch.z));
        slab(a.x, b.x, a.z, b.z, 0.004, 'concrete.sidewalk', 0.03);
      }
      // fence segments, leaving the front walk and the driveway open (read from the model's anchors)
      if (i % 3 !== 1) {
        for (const fx of [-6, -4, -2, 0, 2, 4, 6]) {
          const hits = (ax, half) => ax != null && Math.abs(fx - ax) < half + 1;
          if (hits(an.porch?.x, 0.7) || hits(an.driveway?.x, 1.5) || hits(an.porch_2?.x, 0.7)) continue;
          place('prop_fence_picket_2m', h, L(fx, 0, 0));
        }
      }
      if ((i + (s > 0 ? 0 : 1)) % 2 === 0) place('tree_oak_a', h, L(-7.5, 0, 1.4), { rotY: r() * 6.28, scale: 0.8 + r() * 0.3 });
      // back-yard trees and a far row of houses for depth
      for (let k = 0; k < 2; k++) place('tree_oak_a', h, L(-6 + r() * 12, 0, -16 - r() * 8), { rotY: r() * 6.28, scale: 0.9 + r() * 0.5, lod: 1 });
      const [A2, B2] = SCHEMES[(i * 7 + 2) % SCHEMES.length];
      place(house, h, L(0, 0, -30), { paint: { A: A2, B: B2, C: ROOFS[(i * 3 + 2) % ROOFS.length] }, lod: 1 });
      place('tree_oak_a', h, L(-7 + r() * 3, 0, -46 - r() * 10), { rotY: r() * 6.28, scale: 1.2 + r() * 0.6, lod: 1 });
    }
  }
  content.traverse((o) => { if (o.isMesh && !o.userData.noShadow) { o.castShadow = true; o.receiveShadow = true; } });
}

const STREET_CAMS = {
  // behind the rider, as the default game camera will sit
  chase: { fov: 58, pos: [1.6, 2.5, 13.4], at: [2.1, 1.0, -6] },
  // the delivery side at throwing distance
  porch: { fov: 42, pos: [1.2, 1.7, 5.5], at: [8, 1.9, -2.2] },
  // classic high three-quarter, like the isometric mode
  high: { fov: 26, pos: [-26, 30, 44], at: [1, 0, -8] },
  // low hero shot for promo art
  hero: { fov: 38, pos: [-2.4, 1.1, 10.5], at: [4.5, 2.2, -4] },
};

function street({ look = 'golden_morning', cam = 'chase', house, actors = true }) {
  clear();
  const p = setLook(look, { fog: true });
  buildStreet(house, p.emit);
  const riderZ = 6;
  if (actors) {
    const bike = glbs.has('veh_ebike') ? add('veh_ebike', 1.6, { rotY: Math.PI }) : null;
    if (bike) { bike.position.set(1.6, ROAD_Y, riderZ); }
    if (glbs.has('char_rider')) {
      const rider = add('char_rider', 1.6, { rotY: Math.PI, clip: 'pedal', t: 0.2 });
      rider.position.set(1.6, ROAD_Y, riderZ);
    }
    if (bike && p.emit > 0.5) {
      const hl = new THREE.SpotLight('#fff1cf', 260, 42, 0.5, 0.6, 1.6);
      hl.position.set(1.6, 0.9, riderZ - 0.8); hl.target.position.set(1.6, -0.4, riderZ - 16);
      content.add(hl, hl.target);
    }
    if (glbs.has('veh_sedan')) {
      const car = add('veh_sedan', 0, {}); car.position.set(-1.9, ROAD_Y, -16);
      const parked = add('veh_sedan', 0, { rotY: Math.PI, paint: { A: 'paint.minivan' } }); parked.position.set(3.0, ROAD_Y, -24);
    }
    content.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }
  const c = STREET_CAMS[cam] ?? STREET_CAMS.chase;
  camera.fov = c.fov; camera.aspect = innerWidth / innerHeight; camera.near = 0.2; camera.far = 600;
  camera.position.set(...c.pos); camera.lookAt(...c.at); camera.updateProjectionMatrix();
  rig.configure({ radius: cam === 'high' ? 60 : 42, depth: 220 });
  const fwd = camera.getWorldDirection(new THREE.Vector3()); fwd.y = 0; fwd.normalize();
  rig.update(new THREE.Vector3().copy(camera.position).setY(0).addScaledVector(fwd, cam === 'high' ? 50 : 30));
  renderer.info.reset();
  draw();
  return { ok: true, calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
}

const t0 = performance.now();
const count = await glbs.loadAll();
window.__viewer = {
  count, loadMs: performance.now() - t0, list: () => glbs.list(), turntable, lineup, street, cams: Object.keys(STREET_CAMS),
  resize: () => { renderer.setSize(innerWidth, innerHeight, false); },
  gpu: (() => { const gl = renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })(),
};
