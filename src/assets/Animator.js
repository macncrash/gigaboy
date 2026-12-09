// Thin wrapper over AnimationMixer for characters driven by shared animation
// libraries. Clips are authored on the 1.75 m adult rig; hips translation is
// rescaled per character so shorter rigs keep their feet on the ground.
import * as THREE from 'three';

const ADULT_HIP = 0.95;
const scaledCache = new Map(); // `${clip.uuid}|${scale}` -> clip

function scaledClip(clip, k) {
  if (Math.abs(k - 1) < 0.01) return clip;
  const key = `${clip.uuid}|${k.toFixed(3)}`;
  let c = scaledCache.get(key);
  if (!c) {
    c = clip.clone();
    for (const t of c.tracks) {
      if (t.name.endsWith('.position')) for (let i = 0; i < t.values.length; i++) t.values[i] *= k;
    }
    scaledCache.set(key, c);
  }
  return c;
}

export class Animator {
  // root: character instance; clips: AnimationClip[] (usually an anim library)
  constructor(root, clips) {
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);
    const hips = root.getObjectByName('hips');
    this.k = hips ? hips.position.y / ADULT_HIP || 1 : 1;
    this.clips = new Map(clips.map((c) => [c.name, c]));
    this.current = null;
    this.additive = new Map();
  }

  has(name) { return this.clips.has(name); }

  action(name) {
    const clip = this.clips.get(name);
    if (!clip) return null;
    return this.mixer.clipAction(scaledClip(clip, this.k));
  }

  // Cross-fade to a looping (or clamped) clip.
  play(name, { fade = 0.2, loop = true, timeScale = 1 } = {}) {
    const a = this.action(name);
    if (!a || a === this.current) { if (a) a.timeScale = timeScale; return a; }
    a.reset();
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = !loop;
    a.timeScale = timeScale;
    a.fadeIn(fade).play();
    this.current?.fadeOut(fade);
    this.current = a;
    return a;
  }

  // Play a one-shot over the current clip, then return to it.
  oneShot(name, { fade = 0.1, timeScale = 1 } = {}) {
    const a = this.action(name);
    if (!a) return null;
    const back = this.current;
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = false;
    a.timeScale = timeScale;
    a.fadeIn(fade).play();
    back?.fadeOut(fade);
    const done = (e) => {
      if (e.action !== a) return;
      this.mixer.removeEventListener('finished', done);
      a.fadeOut(fade);
      if (this.current === back) back?.reset().fadeIn(fade).play();
    };
    this.mixer.addEventListener('finished', done);
    return a;
  }

  // Blend a constant pose clip additively (e.g. steer lean). Needs a `rest`
  // clip in the library as the reference pose.
  setAdditive(name, weight) {
    let a = this.additive.get(name);
    if (!a) {
      const clip = this.clips.get(name);
      const rest = this.clips.get('rest');
      if (!clip || !rest) return;
      const add = THREE.AnimationUtils.makeClipAdditive(scaledClip(clip, this.k).clone(), 0, rest);
      a = this.mixer.clipAction(add);
      a.blendMode = THREE.AdditiveAnimationBlendMode;
      a.play();
      this.additive.set(name, a);
    }
    a.weight = weight;
  }

  update(dt) { this.mixer.update(dt); }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.root.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); });
  }
}
