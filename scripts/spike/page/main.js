// Spike S3: inlined pack -> real material library -> rendered line-up.
import * as THREE from 'three';
import { glbs } from '../../../src/assets/GlbLibrary.js';

const t0 = performance.now();
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#BFD3E6');
scene.add(new THREE.HemisphereLight('#cfe4ff', '#8a7a5c', 1.1));
const sun = new THREE.DirectionalLight('#FFE2B8', 2.6);
sun.position.set(6, 10, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#78A84E', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 2.2, 7.5); camera.lookAt(0, 0.9, 0);

const n = await glbs.loadAll();
const tLoad = performance.now() - t0;
const mixers = [];
const lib = glbs.clips('spike_animlib');
const place = (name, x, opts, clip, t) => {
  const o = glbs.instance(name, opts); if (!o) return;
  o.position.x = x; scene.add(o);
  if (clip) { const m = new THREE.AnimationMixer(o); m.clipAction(lib.find((c) => c.name === clip)).play(); m.update(t); mixers.push(m); }
  return o;
};
place('spike_s1', -3.2, { paint: { B: 'trim.navy' } });
place('spike_s1', -2.6, { paint: { B: 'door.red' } });
place('spike_adult', -1.4, { paint: { A: 'cloth.teal', skin: 'skin.b' } });
place('spike_adult', -0.4, { paint: { A: 'paint.gig_orange', skin: 'skin.d' } }, 'walk', 0.15);
place('spike_adult', 0.6, { paint: { A: 'cloth.purple', skin: 'skin.e' } }, 'wave', 0.4);
place('spike_kid', 1.6, { paint: { A: 'cloth.yellow', skin: 'skin.a' } }, 'walk', 0.6);
place('spike_kid', 2.5, { paint: { A: 'cloth.pink', skin: 'skin.c' } }, 'wave', 0.45);
renderer.render(scene, camera);
window.__spike = { n, tLoad, list: glbs.list(), info: { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs.length, geometries: renderer.info.memory.geometries }, gpu: (() => { const gl = renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })() };
