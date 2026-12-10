// B2 (the living neighbourhood) scenarios.
//   b2:clips      every NPC clip the game uses, on the models that use it, a frame
//                 sequence each (lined up on the sidewalk in front of the camera)
//   b2:street     noon / rain / night street shots (who is out), people counts logged
//   b2:counts     people visible per level (logged), autopilot riding
//   b2:deliver    a delivery with the customer reaction: good, bullseye, miss, window
//   b2:dog        the chasing dog: escaped (boost) and not escaped
//   b2:ball       the kid's ball rolling into the road, the kid stopping at the kerb
//   b2:karen      Karen on her phone, marching out
//   b2:phone      a phone-sized frame of a busy street
const SEQ_EVERY = 3; // frames between captures in a sequence

// Page-side: bodies side-on in front of a parked rider, each moving at its
// clip's ground speed (feet should stay planted on the road).
function lineup({ clip, models }) {
  const g = window.__game;
  const A = g.ambient;
  A.reset();
  const P = A.pool;
  const B = A._debugBodies || (A._debugBodies = []);
  for (const b of B) P.put(b);
  B.length = 0;
  g.rider.baseSpeed = 0;
  if (g.rider.object) g.rider.object.visible = false;
  const p = g.rider.position;
  A._debugCam = { z: p.z - 4.2 };
  models.forEach((m, i) => {
    const b = P.get(g.assets, m, null);
    if (!b) return;
    b.setLook({ A: 'cloth.teal', B: 'cloth.denim', skin: 'skin.c' });
    b.obj.position.set(-2.4 + i * 1.5, 0, p.z - 4.2 - i * 0.3);
    b.obj.rotation.y = Math.PI / 2; // side-on to the camera, walking toward +x
    g.root.add(b.obj);
    b.play(clip, { fade: 0, loop: true });
    b.selfTick = true;
    b._speed = b.ground(clip);
    b._x0 = b.obj.position.x;
    B.push(b);
  });
  if (!A._tickHook) {
    A._tickHook = true;
    const orig = g.fx.update.bind(g.fx);
    g.fx.update = (dt) => {
      orig(dt);
      if (A._debugCam && A._debugBodies?.length) {
        const c = g.camera;
        const z = A._debugCam.z;
        c.position.set(0.3, 1.05, z + 2.4);
        c.lookAt(0.3, 0.75, z - 4);
      }
      for (const b of A._debugBodies || []) {
        b.tick(dt);
        b.obj.position.x += (b._speed || 0) * dt;
        if (b.obj.position.x > b._x0 + 2.5) b.obj.position.x -= 2.5;
      }
    };
  }
}

export default ({ dbg, startAndStep }) => {
  const hide = (page) => dbg(page, () => {
    document.querySelector('[data-intro]')?.style.setProperty('display', 'none');
    for (const el of document.querySelectorAll('.screen')) el.style.setProperty('display', 'none');
  });
  const ambientStats = (page) => dbg(page, () => {
    const g = window.__game;
    const s = g.debug.render();
    return { calls: s.calls, ...g.ambient.stats, tier: g.quality.tier };
  });
  // capture `n` frames, stepping `every` frames between them
  const seq = async (page, ctx, name, n, every = SEQ_EVERY, input = {}) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push(await ctx.snap(`${name}-${String(i).padStart(2, '0')}`));
      await dbg(page, (k, inp) => window.__game.debug.step(k, 1 / 60, inp), every, input);
    }
    return out;
  };

  return {
    // Numbers instead of eyes: for each locomotion clip, move the body at the
    // ground speed Body.ground() gives and measure how fast a planted foot
    // (ankle within 2 cm of its lowest) drifts over the ground. ~0 = no slide.
    'b2:slide': {
      async run(page, ctx) {
        await startAndStep(page, { level: 1, seed: 1, hazards: false, camera: ctx.camera }, 2);
        const rows = await dbg(page, () => {
          const g = window.__game;
          const P = g.ambient.pool;
          const out = [];
          const tests = [['walk', 'char_ped_a'], ['walk', 'char_ped_b'], ['walk', 'char_ped_c'], ['walk', 'char_kid_a'], ['walk', 'char_karen'], ['walk', 'char_jogger'], ['jog', 'char_jogger'], ['jog', 'char_kid_a'], ['jog', 'char_ped_c'], ['run', 'char_ped_b'], ['run', 'char_kid_a'], ['drag_bin', 'char_ped_a']];
          const v = new g.debug.THREE.Vector3();
          for (const [clip, model] of tests) {
            const b = P.get(g.assets, model, null);
            if (!b) continue;
            g.root.add(b.obj);
            b.obj.position.set(0, 0, 0);
            b.obj.rotation.y = 0;
            const a = b.play(clip, { fade: 0, loop: true });
            const speed = 0; // measure the planted foot's own drift against a fixed root
            const nominal = b.ground(clip);
            const dt = 1 / 240;
            const dur = a.getClip().duration;
            const feet = ['foot_L', 'foot_R'].map((n) => b.bone(n));
            const samples = [];
            for (let t = 0; t < dur * 2; t += dt) {
              b.anim.update(dt);
              b.obj.position.z += speed * dt;
              b.obj.updateMatrixWorld(true);
              samples.push(feet.map((f) => (f.getWorldPosition(v), [v.x, v.y, v.z])));
            }
            const res = [];
            for (let k = 0; k < 2; k++) {
              const ys = samples.map((s) => s[k][1]);
              const min = Math.min(...ys);
              let vz = 0;
              let vx = 0;
              let n = 0;
              for (let i = 1; i < samples.length; i++) {
                if (samples[i][k][1] < min + 0.012 && samples[i - 1][k][1] < min + 0.012) {
                  vz += (samples[i][k][2] - samples[i - 1][k][2]) / dt;
                  vx += Math.abs(samples[i][k][0] - samples[i - 1][k][0]) / dt;
                  n++;
                }
              }
              res.push(n ? { ideal: +(-vz / n).toFixed(3), side: +(vx / n).toFixed(3), stance: +(n / samples.length).toFixed(2) } : null);
            }
            out.push({ clip, model, nominal: +nominal.toFixed(3), dur: +dur.toFixed(2), feet: res });
            b.anim.mixer.stopAllAction();
            b.anim.current = null;
            P.put(b);
          }
          return out;
        });
        for (const r of rows) console.log(`[b2:slide] ${JSON.stringify(r)}`);
        return [];
      },
    },
    'b2:clips': {
      async run(page, ctx) {
        const out = [];
        const sets = [
          ['walk', ['char_ped_a', 'char_ped_b', 'char_ped_c', 'char_kid_a']],
          ['jog', ['char_jogger', 'char_kid_a', 'char_ped_c']],
          ['run', ['char_ped_b', 'char_kid_a']],
          ['idle', ['char_ped_a', 'char_ped_b', 'char_karen']],
          ['phone_talk', ['char_ped_a', 'char_karen']],
          ['wave', ['char_ped_b', 'char_ped_c']],
          ['cheer', ['char_ped_a', 'char_kid_a']],
          ['point', ['char_ped_b']],
          ['shake_fist', ['char_ped_a', 'char_karen']],
          ['yell', ['char_ped_c', 'char_karen']],
          ['film_fist', ['char_karen']],
          ['catch', ['char_ped_a', 'char_ped_b']],
          ['water_lawn', ['char_ped_a']],
          ['sit', ['char_ped_b']],
          ['dodge_jump', ['char_kid_a']],
          ['dog:trot', ['char_dog']],
          ['dog:run', ['char_dog']],
          ['dog:bark', ['char_dog']],
          ['dog:idle', ['char_dog']],
          ['dog:sit', ['char_dog']],
          ['dog:jump', ['char_dog']],
        ];
        await startAndStep(page, { level: 1, seed: 1, hazards: false, camera: ctx.camera }, 2);
        await hide(page);
        for (const [clipName, models] of sets) {
          const clip = clipName.replace('dog:', '');
          await dbg(page, lineup, { clip, models });
          out.push(...(await seq(page, ctx, clipName.replace(':', '-'), 8, clip === 'idle' || clip === 'sit' || clip === 'phone_talk' || clip === 'water_lawn' ? 12 : 4)));
        }
        return out;
      },
    },
  };
};
