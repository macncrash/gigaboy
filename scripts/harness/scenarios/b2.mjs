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
    // Customer reactions. Good / bullseye: real deliveries thrown by the
    // autopilot (we wait for one of each). Miss / window: the bus events the
    // game emits for them (MISS with nearestLot, DELIVERY result 'window'),
    // raised at the next waiting customer so the reaction is in frame.
    'b2:deliver': {
      async run(page, ctx) {
        const out = [];
        for (const [want, level, seed] of [['good', 1, 2], ['bonus', 3, 1]]) {
          await startAndStep(page, { level, seed, hazards: false, camera: ctx.camera }, 0);
          await hide(page);
          const got = await dbg(page, (w) => {
            const d = window.__game.debug;
            d.autopilot(true);
            for (let i = 0; i < 6000 && !d.state().ended; i++) {
              const n = d.events().length;
              d.step(1);
              const ev = d.events().slice(n).find((e) => e.type === 'delivery' && (w === 'bonus' ? e.result === 'bonus' : e.result === 'perfect'));
              if (ev) return ev;
            }
            return null;
          }, want);
          console.log(`[b2:deliver] ${want} ${JSON.stringify(got)}`);
          if (got) out.push(...(await seq(page, ctx, `${want}`, 16, 4)));
        }
        // bullseye (the autopilot never lands one): Session.delivery with quality 1,
        // exactly what Throws calls for a dead-centre landing; miss / window: the
        // bus events the game emits for them.
        for (const what of ['bullseye', 'miss', 'window']) {
          await startAndStep(page, { level: 3, seed: 3, hazards: false, camera: ctx.camera }, 0);
          await hide(page);
          const ok = await dbg(page, (w) => {
            const g = window.__game;
            const d = g.debug;
            let c = null;
            for (let i = 0; i < 1500 && !c; i++) {
              d.step(1, 1 / 60, { steer: 0 });
              const rz = g.rider.position.z;
              c = g.ambient.customers.list.find((c) => c.state === 'wait' && c.body && c.z < rz - 14 && c.z > rz - 24) || null;
            }
            if (!c) return null;
            const lot = c.lot;
            const T = d.THREE;
            if (w === 'window') {
              lot.used = true;
              g.bus.emit('delivery', { result: 'window', at: (lot.window || lot.porch).clone(), lotId: lot.id });
            } else if (w === 'bullseye') {
              lot.used = true;
              g.throws.markDelivered(lot);
              g.session.delivery('perfect', lot.porch.clone(), lot, { quality: 1 });
            } else {
              const at = new T.Vector3(lot.porch.x + Math.sign(lot.porch.x) * 0.2, 0.14, lot.porch.z + 2.6);
              g.bus.emit('miss', { at, reason: 'wide', nearestLot: lot.id });
            }
            return { lot: lot.id, z: +(lot.porch.z - g.rider.position.z).toFixed(1) };
          }, what);
          console.log(`[b2:deliver] ${what} ${JSON.stringify(ok)}`);
          if (ok) out.push(...(await seq(page, ctx, what, 12, 4, { steer: 0, brake: true })));
        }
        return out;
      },
    },

    // The chasing dog: once riding steady (it gets you), once boosting away.
    'b2:dog': {
      async run(page, ctx) {
        const out = [];
        for (const how of ['caught', 'escaped']) {
          await startAndStep(page, { level: 3, seed: 5, hazards: false, camera: ctx.camera }, 60, { steer: 0 });
          await hide(page);
          await dbg(page, () => window.__game.debug.spawn('dog', { dz: 30, x: 5.6 }));
          const input = how === 'caught' ? { steer: 0.12 } : { steer: 0, boost: true };
          out.push(...(await seq(page, ctx, `dog-${how}`, 24, 6, input)));
          const evs = await dbg(page, () => window.__game.debug.events().filter((e) => /bark|hazard:hit|telegraph/.test(e.type)).map((e) => `${e.type}:${e.kind}${e.outcome ? ':' + e.outcome : ''}`));
          console.log(`[b2:dog] ${how} ${JSON.stringify(evs)}`);
        }
        return out;
      },
    },

    'b2:ball': {
      async run(page, ctx) {
        await startAndStep(page, { level: 2, seed: 2, hazards: false, camera: ctx.camera }, 60, { steer: 0 });
        await hide(page);
        await dbg(page, () => window.__game.debug.spawn('ball', { dz: 36, x: 7.2 }));
        const out = await seq(page, ctx, 'ball', 24, 6, { steer: -0.15 });
        const evs = await dbg(page, () => window.__game.debug.events().filter((e) => /kids|hazard:hit|telegraph/.test(e.type)).map((e) => `${e.type}:${e.kind}${e.outcome ? ':' + e.outcome : ''}`));
        console.log(`[b2:ball] ${JSON.stringify(evs)}`);
        return out;
      },
    },

    // Karen as the level plans her (dormant on the phone, marching out, planted).
    'b2:karen': {
      async run(page, ctx) {
        await startAndStep(page, { level: 4, seed: 4, hazards: ['karen'], camera: ctx.camera }, 0);
        await hide(page);
        await dbg(page, () => {
          const d = window.__game.debug;
          for (let i = 0; i < 2000; i++) {
            d.step(1, 1 / 60, { steer: 0 });
            const k = window.__game.hazards.live.find((h) => h.kind === 'karen');
            if (k && k.mesh.position.z > window.__game.rider.position.z - 60) break;
          }
        });
        return seq(page, ctx, 'karen', 20, 8, { steer: 0 });
      },
    },

    'b2:phone': {
      viewport: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
      async run(page, ctx) {
        await startAndStep(page, { level: 2, seed: 2, camera: ctx.camera }, 0);
        await dbg(page, () => {
          const d = window.__game.debug;
          d.autopilot(true);
          d.step(700);
        });
        await hide(page);
        return [await ctx.snap('noon')];
      },
    },

    'b2:street': {
      async run(page, ctx) {
        const out = [];
        for (const [level, name, frames] of [[1, 'morning', 520], [2, 'noon', 640], [3, 'sunset', 560], [4, 'rain', 600], [5, 'night', 560], [6, 'bizarro', 560]]) {
          await startAndStep(page, { level, seed: level, camera: ctx.camera }, 0);
          await dbg(page, (n) => {
            const d = window.__game.debug;
            d.autopilot(true);
            d.step(n);
          }, frames);
          await hide(page);
          console.log(`[b2] ${ctx.camera} L${level} ${JSON.stringify(await ambientStats(page))}`);
          out.push(await ctx.snap(name));
          await dbg(page, () => window.__game.debug.step(150));
          out.push(await ctx.snap(`${name}-b`));
        }
        return out;
      },
    },

    // People on screen per level: sampled every 2 s of an autopilot run.
    'b2:counts': {
      async run(page, ctx) {
        for (let level = 1; level <= 6; level++) {
          await startAndStep(page, { level, seed: 1, camera: ctx.camera }, 0);
          const r = await dbg(page, () => {
            const g = window.__game;
            const d = g.debug;
            d.autopilot(true);
            const cam = g.camera;
            const T = d.THREE;
            const fr = new T.Frustum();
            const m = new T.Matrix4();
            const v = new T.Vector3();
            const seen = [];
            let calls = 0;
            for (let i = 0; i < 30 && !d.state().ended; i++) {
              d.step(120);
              const st = d.render();
              calls = Math.max(calls, st.calls);
              cam.updateMatrixWorld();
              m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
              fr.setFromProjectionMatrix(m);
              let n = 0;
              for (const b of g.ambient.pool.live) {
                if (!b.obj.parent || !b.obj.visible) continue;
                b.obj.getWorldPosition(v);
                v.y += 0.9;
                if (fr.containsPoint(v) && v.distanceTo(cam.position) < 90) n++;
              }
              seen.push(n);
            }
            seen.sort((a, b) => a - b);
            return { median: seen[seen.length >> 1], max: seen[seen.length - 1], min: seen[0], samples: seen.length, peakCalls: calls };
          });
          console.log(`[b2:counts] ${ctx.camera} L${level} ${JSON.stringify(r)}`);
        }
        return [];
      },
    },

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
