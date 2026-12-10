// The public street (S1b): utility poles down one side with sagging wires and
// service drops, streetlights of both kinds at irregular spacing, signs,
// hydrants, drains, manholes, call boxes, electrical boxes; on city blocks
// meters, newsboxes, bike racks, planters, bins, bollards and a bus stop.
//
// Everything is placed per plan row from the plan's seed (pure functions of
// row index / position), and looks at the plan no further ahead than the
// street did before (a row plus 20 m), so the plan is never asked for rows in
// a different order than before — gameplay stays identical.
import * as THREE from 'three';
import { KERB_H, SEGMENT, STRIP_X } from '../../layout.js';
import { RAIL_HALF } from '../plan.js';
import { WIRE_SAGS } from '../kit.js';
import { districtClass } from './households.js';
import { hash, local, pc, pick, free } from './util.js';
import { blockTrees, streetTree } from './trees.js';

const HALF = SEGMENT / 2;
const STRIP = 1.4;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0);
const _z = new THREE.Vector3();
const _w = new THREE.Matrix4();

/** Which side the poles run down: the side nobody delivers to, else the seed's choice. */
export function poleSide(plan) {
  if (plan.deliverSide === 1 || plan.deliverSide === -1) return -plan.deliverSide;
  return hash(plan.seed, 0x901e) < 0.5 ? -1 : 1;
}

/**
 * Spans of world z on `side` around [zNear, zFar] that the dressing must
 * respect: { blocked, shade, low, zones } (zones: [a, b, maxHeight]).
 */
export function spansAround(plan, side, zNear, zFar, i) {
  const blocked = [];
  const shade = [];
  const low = [];
  const zones = [];
  for (const p of plan.parcelsIn(side, zNear, zFar)) {
    if (p.kind === 'alley') low.push([p.z1 + 0.5, p.z0 - 0.5]);
    for (const u of p.units ?? []) {
      if (p.deliverable) {
        blocked.push([u.porchZ - 2.5, u.porchZ + 10]);
        shade.push([u.porchZ - 3, u.porchZ + 17]);
        zones.push([u.porchZ - 2.5, u.porchZ + 10, 1.3]);
        zones.push([u.porchZ - 1.4, u.porchZ + 1.4, 0.5]);
        if (u.mailboxZ != null) low.push([u.mailboxZ - 1, u.mailboxZ + 1]);
      }
      low.push([u.porchZ - 1.2, u.porchZ + 1.2]);
      if (u.driveZ != null) low.push([u.driveZ - 1.9, u.driveZ + 1.9]);
    }
  }
  if (i != null) {
    for (const j of [i - 1, i, i + 1]) {
      const r = j >= 0 ? plan.row(j) : null;
      if (r && (r.rail || r.cross === 'both' || r.cross === side)) low.push([r.z - (r.rail ? RAIL_HALF : 6.6), r.z + (r.rail ? RAIL_HALF : 6.6)]);
    }
  }
  return { blocked, shade, low, zones };
}

// ------------------------------------------------------------------ poles

/** Per-plan pole bookkeeping (rows that carry a pole, adjusted positions). */
export class Poles {
  constructor(sc) {
    this.sc = sc;
    this.plan = null;
    this.rows = [];
    this.at = new Map(); // row index -> world z of its pole, or null
  }

  begin(plan) {
    this.plan = plan;
    this.side = poleSide(plan);
    this.rows = [1 + Math.floor(hash(plan.seed, 0x51) * 2)];
    this.at.clear();
  }

  /** Is row i a pole row? (rows advance by 2 or 3: poles 30-45 m apart, jittered) */
  _isPoleRow(i) {
    const R = this.rows;
    while (R[R.length - 1] < i) R.push(R[R.length - 1] + (hash(this.plan.seed, R.length, 0x77) < 0.55 ? 3 : 2));
    return R.includes(i);
  }

  /** World z of row i's pole (adjusted clear of driveways, porches, corners), or null. */
  poleZ(i) {
    if (this.at.has(i)) return this.at.get(i);
    let out = null;
    const plan = this.plan;
    if (i >= 0 && this._isPoleRow(i)) {
      const r = plan.row(i);
      if (!r.rail) {
        const side = this.side;
        const { low, blocked } = spansAround(plan, side, r.z + HALF + 8, r.z - HALF - 8, i);
        const base = (hash(plan.seed, i, 0x3a) - 0.5) * 8;
        for (const d of [0, 1.2, -1.2, 2.4, -2.4, 3.6, -3.6, 5, -5, 6.8, -6.8]) {
          const x = base + d;
          if (Math.abs(x) > HALF - 0.4) continue;
          const z = r.z + side * x;
          if (free(z, low) && free(z, blocked)) {
            out = z;
            break;
          }
        }
        if (out == null) {
          // a porch stretch everywhere: still a pole, as far from the porches as it gets
          for (const d of [0, 2, -2, 4, -4, 6, -6]) {
            const z = r.z + side * (base + d);
            if (free(z, low)) {
              out = z;
              break;
            }
          }
        }
      }
    }
    this.at.set(i, out);
    return out;
  }

  /** The nearest pole row before i (toward the start) that has a pole. */
  prevPole(i) {
    for (let j = i - 1; j >= Math.max(0, i - 7); j--) {
      const z = this.poleZ(j);
      if (z != null) return z;
    }
    return null;
  }

  /** Dress row i's pole, its wires back to the previous pole and its service drops. */
  realize(ctx) {
    const { i, side, row } = ctx;
    if (side !== this.side) return;
    const z = this.poleZ(i);
    if (z == null) return;
    const sc = this.sc;
    const rec = sc.models.get('prop_utility_pole');
    if (!rec) return;
    const x = side * STRIP_X;
    const P = _w.makeTranslation(x, KERB_H, z);
    const vars = hash(this.plan.seed, i, 0x7f) < 0.3 ? new Set(['var_transformer']) : undefined;
    sc.model(row, 'prop_utility_pole', P, { vars });
    const A = rec.anchors;
    // wires to the previous pole (toward the start: +z)
    const z0 = this.prevPole(i);
    if (z0 != null && z0 - z < 70) {
      for (const [k, key, sag] of [['wire_L', 'wire', 0.016], ['wire_R', 'wire', 0.017], ['wire_C', 'wire', 0.015], ['cable', 'cable', 0.022]]) {
        const a = A[k];
        if (!a) continue;
        _a.set(x + a.x, KERB_H + a.y, z0 + a.z);
        _b.set(x + a.x, KERB_H + a.y, z + a.z);
        sc.wire(row, key, _a, _b, sag);
      }
    }
    // service drops to a house or two near the pole, on this side
    const drop = A.drop ?? A.anchor_drop;
    if (!drop) return;
    _a.set(x + drop.x, KERB_H + drop.y, z + drop.z);
    let n = 0;
    for (const p of this.plan.parcelsIn(side, z + 16, z - 16)) {
      if (p.kind !== 'building' || n >= 2) continue;
      const pt = sc.dropPoint(p, z);
      if (!pt) continue;
      if (Math.abs(pt.z - z) > 17) continue;
      sc.wire(ctx.row, 'wire', _a, pt, 0.03);
      n++;
    }
  }
}

/** World matrix for a wire from a to b (see kit.js wire()). */
export function wireMatrix(out, a, b) {
  _z.subVectors(b, a);
  _x.set(-_z.z, 0, _z.x);
  if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0);
  _x.normalize();
  out.makeBasis(_x, _y, _z);
  out.setPosition(a);
  return out;
}

/** The sag piece nearest `metres`. */
export function sagIndex(metres) {
  let best = 0;
  for (let k = 1; k < WIRE_SAGS.length; k++) if (Math.abs(WIRE_SAGS[k] - metres) < Math.abs(WIRE_SAGS[best] - metres)) best = k;
  return best;
}

// ------------------------------------------------------------------ strip

/**
 * The park strip of one row on one side: streetlights (both kinds), street
 * trees by the block's era, hydrants, signs, drains, manholes, boxes, and city
 * furniture on city blocks.
 */
export function dressStrip(sc, ctx, poles) {
  const { plan, i, side, row, SL, R, pr } = ctx;
  const M = sc._m[1];
  const toX = (z) => (z - pr.z) * side;
  const span = ([z0, z1]) => {
    const a = toX(z0);
    const b = toX(z1);
    return [Math.min(a, b), Math.max(a, b)];
  };
  const S = spansAround(plan, side, pr.z + HALF + 20, pr.z - HALF - 20, i);
  const blocked = S.blocked.map(span);
  const shade = S.shade.map(span);
  const low = S.low.map(span);
  const zones = S.zones.map(([a, b, h]) => [...span([a, b]), h]);
  const maxH = (x) => zones.reduce((h, [a, b, l]) => (x >= a && x <= b ? Math.min(h, l) : h), Infinity);
  const taken = [];
  const poleZ = poles.side === side ? poles.poleZ(i) : null;
  if (poleZ != null) taken.push([toX(poleZ) - 1.2, toX(poleZ) + 1.2]);
  const tall = (x) => free(x, blocked) && free(x, low) && free(x, taken) && Math.abs(x) < HALF - 0.3;
  const treeOk = (x) => tall(x) && free(x, shade);
  const cls = districtClass(pr.district);
  const city = cls === 'city';
  const seed = plan.seed;

  // Streetlights: never two rows running, about one row in three, alternating
  // kinds: the tall cobra-head on the pole side, the lantern post across.
  const lamp = (j) => hash(seed, j, side > 0 ? 0x11 : 0x22) < 0.42;
  if (lamp(i) && !lamp(i - 1)) {
    const name = side === poles.side ? 'prop_streetlight_b' : 'prop_streetlight';
    const start = (hash(seed, i, 0x5) - 0.5) * 8;
    for (const d of [0, 2, -2, 4, -4, 6, -6]) {
      const x = start + d;
      if (!tall(x)) continue;
      sc._streetlight(row, local(M, SL, x, 0, STRIP, 0), name);
      taken.push([x - 1.5, x + 1.5]);
      break;
    }
  }

  // Street trees by the block's era: gaps, a stump, a giant once a block.
  const bt = blockTrees(seed, pr.block ?? 0, side);
  const chance = (sc.twoSided ? 0.6 : 1) * bt.density * (city ? 0.55 : 1);
  let x = -HALF + 0.5 + R.random() * 4;
  let giant = (i % 6) === bt.giantRow && !city;
  while (x < HALF - 0.3) {
    if (treeOk(x) && R.random() < chance) {
      const kind = giant ? 'tree_oak_b' : streetTree(bt, R.random(), R.random());
      const s = kind === 'tree_oak_b' ? 0.85 + R.random() * 0.15 : kind === 'tree_sapling_a' ? 0.85 + R.random() * 0.3 : 0.75 + R.random() * 0.4;
      sc._tree(ctx, x, STRIP, { kind, scale: s, grate: city });
      taken.push([x - 1, x + 1]);
      x += (giant ? 12 : side < 0 ? 8 : 5.5) + R.random() * 7;
      giant = false;
    } else x += 0.8 + R.random() * 0.8;
  }

  // Small public things in the strip: a hydrant (and its no-parking sign),
  // a speed sign mid-block, a call box, an electrical box, newsboxes.
  const spot = (w, h, tries = 5) => {
    for (let k = 0; k < tries; k++) {
      const xx = -HALF + 1 + R.random() * (SEGMENT - 2);
      if (!free(xx, low) || !free(xx, taken) || maxH(xx) < h) continue;
      taken.push([xx - w, xx + w]);
      return xx;
    }
    return null;
  };
  if ((i + (side > 0 ? 2 : 0)) % 4 === 0 && R.random() < 0.75) {
    const hx = spot(0.8, 0.8);
    if (hx != null) {
      sc.model(row, 'prop_hydrant', local(M, SL, hx, 0, STRIP, Math.PI * R.random()), { small: true });
      if (R.random() < 0.4) {
        const sx = hx + (R.random() < 0.5 ? -0.7 : 0.7);
        if (maxH(sx) > 2.6 && free(sx, low)) sc.model(row, 'prop_no_parking_sign', local(M, SL, sx, 0, STRIP + 0.1, 0), { small: true });
      }
    }
  }
  if (hash(seed, i, side, 0x5e) < 0.1) {
    const sx = spot(0.6, 2.8);
    if (sx != null) sc.model(row, 'prop_speed_sign', local(M, SL, sx, 0, STRIP, 0), { small: true });
  }
  if (hash(seed, i, side, 0xcb) < 0.04) {
    const sx = spot(0.6, 2);
    if (sx != null) {
      sc.model(row, 'prop_fire_callbox', local(M, SL, sx, 0, STRIP, 0), { small: true });
      if (sc.emit > 0.3) sc._lampAt(row, local(M, SL, sx, 1.7, STRIP + 0.2, 0));
    }
  }
  if (hash(seed, i, side, 0xeb) < 0.07) {
    const sx = spot(0.8, 1.2);
    if (sx != null) sc.model(row, 'prop_electrical_box', local(M, SL, sx, 0, STRIP - 0.05, 0), { small: true });
  }
  // the road itself: a storm drain at the kerb, a manhole cover
  if (hash(seed, i, side, 0xd2) < 0.45) {
    const dx = -HALF + 1 + hash(seed, i, side, 0xd3) * (SEGMENT - 2);
    if (free(dx, low)) sc.model(row, 'prop_storm_drain', local(M, SL, dx, -KERB_H, 2.0, 0), { small: true });
  }
  if (side > 0 && hash(seed, i, 0xa1) < 0.3) {
    const mz = pr.z + (hash(seed, i, 0xa2) - 0.5) * 12;
    const mx = (hash(seed, i, 0xa3) - 0.5) * 5.4;
    if (!pr.cross && !pr.rail) sc.model(row, 'prop_manhole', _w.makeTranslation(mx, 0.002, mz), { small: true });
  }

  // City and urban blocks: meters, newsboxes, a bike rack, planters, bins, bollards.
  if (city || (cls === 'urban' && hash(seed, i, side, 0xc1) < 0.5)) {
    if (city) {
      for (let mx = -HALF + 1.5 + R.random() * 2; mx < HALF - 1; mx += 5.5 + R.random() * 1.5) {
        if (!free(mx, low) || !free(mx, taken) || maxH(mx) < 1.4) continue;
        sc.model(row, 'prop_parking_meter', local(M, SL, mx, 0, STRIP + 0.25, 0), { small: true, near: sc.clutter });
        taken.push([mx - 0.4, mx + 0.4]);
      }
    }
    const things = city ? ['prop_newsbox', 'prop_trash_can_public', 'prop_bike_rack', 'prop_planter_street', 'prop_bollard', 'prop_newsbox'] : ['prop_trash_can_public', 'prop_newsbox', 'prop_bike_rack'];
    const n = city ? 2 + R.int(3) : 1;
    for (let k = 0; k < n; k++) {
      const name = pick(things, R.random());
      const w = name === 'prop_bike_rack' ? 1.0 : 0.5;
      const sx = spot(w, 1.35, 4); // (Z2: never in a porch's throw corridor / by its landing ring)
      if (sx == null) continue;
      const paint = name === 'prop_newsbox' ? { A: pc(pick(['hazard.red', 'door.navy', 'cloth.yellow', 'trim.forest', 'door.teal'], R.random())) } : undefined;
      sc.model(row, name, local(M, SL, sx, 0, STRIP, name === 'prop_bike_rack' ? Math.PI / 2 : (R.random() - 0.5) * 0.3), { paint, small: true, near: sc.clutter });
      if (name === 'prop_newsbox' && R.random() < 0.6) sc.model(row, 'prop_newsbox', local(M, SL, sx + 0.55, 0, STRIP, (R.random() - 0.5) * 0.3), { paint: { A: pc(pick(['cloth.white', 'door.black', 'cloth.teal'], R.random())) }, small: true, near: sc.clutter });
    }
  }
}

// ------------------------------------------------------------------ corners

/** Corner furniture where a cross street meets this side. */
export function dressCorner(sc, ctx) {
  const { row, SL, R } = ctx;
  const M = sc._m[1];
  if (sc.models.has('prop_stop_sign')) sc.model(row, 'prop_stop_sign', local(M, SL, -4.7, 0, -0.2, Math.PI), {});
  else sc.put(row, 'p:stop_sign', local(M, SL, -4.7, 0, -0.2, Math.PI));
  if (sc.models.has('prop_street_sign')) sc.model(row, 'prop_street_sign', local(M, SL, 4.75, 0, -0.25, (R.random() - 0.5) * 0.2), {});
  // worn grass and a dirt corner where people cut across
  sc.put(row, `p:bare_${R.int(3)}`, local(M, SL, (R.random() < 0.5 ? -1 : 1) * (6.6 + R.random()), 0.006, -0.9, R.random() * 6, 0.9, 1, 0.6), { small: true });
}

/** Bus stop where a city/urban block leaves room: at the lot line, open side to the road. */
export function busStop(sc, ctx, x, z) {
  const { row, SL } = ctx;
  const M = sc._m[1];
  sc.model(row, 'prop_bus_stop', local(M, SL, x, 0, z, 0), { small: true });
  if (sc.models.has('prop_no_parking_sign')) sc.model(row, 'prop_no_parking_sign', local(M, SL, x + 2.6, 0, STRIP + 0.1, 0), { small: true });
  if (sc.emit > 0.3) sc._lampAt(row, local(M, SL, x, 2.5, z + 0.2, 0));
}
