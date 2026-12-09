// Spike S2: skinned GLB + animation library round trip in three (Node, no GPU).
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
const dir = process.argv[2];
const warns = [];
console.warn = (...a) => warns.push(a.join(' '));
console.error = (...a) => warns.push('ERR ' + a.join(' '));
const load = (f) => new Promise((res, rej) => {
  const b = fs.readFileSync(`${dir}/${f}.glb`);
  new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej);
});
const s1 = await load('../s1/spike_s1');
s1.scene.traverse((o) => { if (o.isMesh) console.log('s1 mesh', o.name, 'mat', o.material.name, 'color', !!o.geometry.attributes.color, 'normal', !!o.geometry.attributes.normal); });
const adult = await load('spike_adult'), kid = await load('spike_kid'), lib = await load('spike_animlib');
console.log('lib clips', lib.animations.map((c) => `${c.name}:${c.duration.toFixed(2)}s:${c.tracks.length}tr`).join(' '));
console.log('lib track sample', lib.animations[0].tracks.slice(0, 3).map((t) => t.name).join(' '));
for (const [label, g] of [['adult', adult], ['kid', kid]]) {
  let skinned = 0, bones = [];
  g.scene.traverse((o) => { if (o.isSkinnedMesh) { skinned++; bones = o.skeleton.bones.map((b) => b.name); console.log(label, 'mats', [].concat(o.material).map(m=>m.name).join(','), 'color', !!o.geometry.attributes.color, 'verts', o.geometry.attributes.position.count); } });
  console.log(label, 'skinnedMeshes', skinned, 'bones', bones.length, bones.slice(0, 6).join(','));
  const clones = Array.from({ length: 20 }, () => SkeletonUtils.clone(g.scene));
  const mixers = clones.map((c, i) => { const m = new THREE.AnimationMixer(c); m.clipAction(lib.animations.find((a) => a.name === 'walk')).play(); m.update(0.1 + i * 0.02); return m; });
  const q = clones.map((c) => c.getObjectByName('thigh_L').quaternion.toArray().map((v) => v.toFixed(3)).join('/'));
  const hipY = clones[0].getObjectByName('hips').position.toArray().map((v) => +v.toFixed(3));
  console.log(label, 'thigh_L.q.x across clones', q.slice(0, 5).join(' '), 'distinct', new Set(q).size, 'hips pos', hipY);
  // additive pose
  const add = THREE.AnimationUtils.makeClipAdditive(lib.animations.find((a) => a.name === 'lean_pose').clone(), 0, lib.animations.find((a) => a.name === 'rest'));
  const act = mixers[0].clipAction(add); act.blendMode = THREE.AdditiveAnimationBlendMode; act.weight = 0.5; act.play(); mixers[0].update(0.01);
  console.log(label, 'spine q after additive', clones[0].getObjectByName('spine').quaternion.toArray().map((v) => +v.toFixed(3)).join(','));
}
console.log('warnings:', warns.length, warns.slice(0, 5));
