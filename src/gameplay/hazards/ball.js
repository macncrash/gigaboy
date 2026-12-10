// Kid's ball: a kid kicking a ball about in a front yard; as you come down
// the street it gets away from them, bounces off the kerb and rolls out into
// the road, slowing to a stop in a lane. A beat later the kid comes running
// after it — and stops dead at the kerb (the kid NEVER enters the road; only
// the ball is the hazard). Hit the ball and you trip over it (bump class).
//
// Timing: like the other point hazards it acts at the usual activation line
// ACT ahead and is visible (kid + ball in the yard) long before; the ball
// takes ~1.5 s to reach the lane edge, so you see it coming.
import * as THREE from 'three';
import { EV } from '../../core/events.js';
import { paletteColor } from '../../render/MaterialLibrary.js';
import { KERB_H, LOT_LINE, SIDEWALK_X } from '../../world/layout.js';
import { bodies } from '../../world/ambient/Body.js';
import { yardNear } from '../../world/ambient/spots.js';
import { groundY, riderSpeed, telegraph } from './lib/ctx.js';

const R = 0.16; // ball radius (m)
const V0 = 4.6; // m/s as it gets away
const KERB_STOP = 4.55; // |x| where the kid stops: the edge of the park strip, never the road
const KID_DELAY = 0.55; // s before the kid runs after it
const KID_V = 2.6; // m/s
let geo = null;
let mat = null;

const yawTo = (dx, dz) => Math.atan2(dx, dz);
const _ax = new THREE.Vector3();

function ballMesh() {
  if (!geo) {
    geo = new THREE.IcosahedronGeometry(R, 2);
    geo.userData.gbShared = true;
    // two-tone panels so it reads as rolling
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const a = paletteColor('hazard.red');
    const b = paletteColor('white');
    for (let i = 0; i < pos.count; i++) {
      const c = Math.sin(pos.getX(i) * 22) * Math.sin(pos.getY(i) * 22) * Math.sin(pos.getZ(i) * 22) > 0 ? a : b;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    mat.userData.gbShared = true;
  }
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

export default {
  id: 'ball',
  label: 'BALL!',
  model: 'char_kid_a',
  radius: 0.3,
  order: 15,
  visibleAhead: 90,
  damage: { stars: 0.25, cost: 4, label: 'TRIPPED ON A BALL' },
  // Levels whose roster gains it (world/ambient/Ambient.js reads this; see contractRequests).
  moods: ['golden_morning', 'noon', 'sunset', 'bizarro_dusk'],
  place(at, ctx) {
    const y = yardNear(ctx.street, at.side, at.z, 9, 1.2);
    if (!y) return null;
    return { z: y.z, x: at.side * Math.min(y.x1 - 0.3, LOT_LINE + 1.6), yard: true };
  },
  spawn(ctx, at) {
    const side = at.side || 1;
    const real = bodies.real(ctx.assets, this.model);
    if (real) bodies.sweep();
    const seed = Math.abs(Math.round(at.z * 3.1));
    const kidX = at.yard ? at.x : side * (SIDEWALK_X + 0.2);
    // The ball is the hazard's mesh (it collides); the kid rides along as an extra.
    const g = new THREE.Group();
    const ball = ballMesh();
    ball.position.y = R;
    g.add(ball);
    g.position.set(kidX - side * 0.7, KERB_H, at.z + 0.3);
    ctx.root.add(g);
    const kid = new THREE.Group();
    kid.position.set(kidX, KERB_H, at.z);
    const body = real ? bodies.get(ctx.assets, this.model) : null;
    if (body) {
      body.selfTick = true;
      const KIDS = ['cloth.yellow', 'cloth.red', 'cloth.teal', 'cloth.pink', 'cloth.purple', 'hazard.orange'];
      body.setLook({ A: KIDS[seed % KIDS.length], B: KIDS[(seed + 2) % KIDS.length], skin: `skin.${'abcdef'[seed % 6]}` });
      kid.add(body.obj);
    }
    ctx.root.add(kid);
    kid.rotation.y = yawTo(-side, 0);
    let state = 'play';
    let t = 0;
    let clip = null;
    let vx = 0;
    let vz = 0;
    let vy = 0;
    let said = false;
    const play = (name, ts = 1, fade = 0.2) => {
      if (!body) return;
      if (clip === name) {
        if (body.anim?.current) body.anim.current.timeScale = ts;
        return;
      }
      clip = name;
      body.play(name, { fade, timeScale: ts });
    };
    play('idle', 1, 0);
    const tickKid = (dt) => {
      if (!body) return;
      body.frozen = false;
      body.tick(dt);
    };
    const roll = (dt) => {
      // Rolling without slipping about the axis across its motion.
      const sp = Math.hypot(vx, vz);
      if (sp > 1e-3) {
        _ax.set(vz, 0, -vx).normalize();
        ball.rotateOnWorldAxis(_ax, (sp * dt) / R);
      }
    };
    const surface = (x) => (Math.abs(x) > 4.1 ? KERB_H : groundY(x));
    return {
      mesh: g,
      extra: [kid],
      radius: this.radius,
      // Kicking the ball about in the yard: little taps toward the street and back.
      dormant(dt) {
        t += dt;
        const k = Math.sin(t * 1.6);
        g.position.x = kidX - side * (0.75 + 0.35 * k);
        g.position.y = KERB_H + Math.abs(Math.sin(t * 3.2)) * 0.12;
        vx = -side * 0.56 * Math.cos(t * 1.6);
        roll(dt);
        vx = 0;
        if (clip !== 'cheer' && Math.sin(t * 0.8) > 0.9) play('cheer', 1, 0.25);
        else if (clip === 'cheer' && Math.sin(t * 0.8) < 0.5) play('idle', 1, 0.3);
        tickKid(dt);
      },
      activate(c) {
        state = 'loose';
        t = 0;
        vx = -side * V0;
        vz = (((seed % 7) - 3) / 3) * 0.6; // a little up or down the street
        vy = 1.2;
        const lead = (c.rider.position.z - g.position.z) / riderSpeed(c);
        telegraph(c, 'ball', g.position, side, lead);
        c.bus?.emit(EV.AMBIENT_KIDS, { at: g.position.clone(), kind: 'ball', side });
      },
      update(dt, c) {
        t += dt;
        // The ball: bounces, rolls into the road and slows to a stop in the far lane.
        if (state === 'loose' || state === 'rolling') {
          const x = g.position.x;
          const fric = Math.abs(x) < 4 ? 1.15 : 2.2; // lawn is slower than asphalt
          const sp = Math.hypot(vx, vz);
          if (sp > 0) {
            const ns = Math.max(0, sp - fric * dt);
            vx *= ns / sp;
            vz *= ns / sp;
          }
          g.position.x += vx * dt;
          g.position.z += vz * dt;
          // never past the far kerb
          if (g.position.x * side < -3.4) {
            g.position.x = -3.4 * side;
            vx = 0;
          }
          vy -= 9.8 * dt;
          const floor = surface(g.position.x);
          g.position.y += vy * dt;
          if (g.position.y < floor) {
            g.position.y = floor;
            vy = Math.abs(vy) > 0.6 ? -vy * 0.45 : 0;
          }
          roll(dt);
        }
        // The kid: a beat later, runs after it — and stops at the kerb.
        if (state === 'loose' && t > KID_DELAY) state = 'rolling';
        if (state !== 'play') {
          const tx = side * KERB_STOP;
          const dx = tx - kid.position.x;
          if (Math.abs(dx) > 0.05 && t > KID_DELAY && !said) {
            kid.position.x += Math.sign(dx) * Math.min(Math.abs(dx), KID_V * dt);
            kid.rotation.y = yawTo(dx, 0);
            play('jog', KID_V / (body ? body.ground('jog') : 2), 0.15);
          } else if (t > KID_DELAY) {
            if (!said) {
              said = true;
              c.bus?.emit(EV.AMBIENT_KIDS, { at: kid.position.clone(), kind: 'shout', side });
              play('point', 1, 0.15);
            }
            kid.rotation.y = yawTo(g.position.x - kid.position.x, g.position.z - kid.position.z);
          }
          // Hard rule: the kid is never in the road.
          if (kid.position.x * side < KERB_STOP) kid.position.x = side * KERB_STOP;
        }
        tickKid(dt);
      },
      onHit() {
        // Kicked away by the bike.
        vx = (seed % 2 ? -1 : 1) * 2.5;
        vz = -6;
        vy = 2.5;
      },
    };
  },
};
