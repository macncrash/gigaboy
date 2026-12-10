// Dressing one building parcel from its household (S1b): front boundary and
// gate, upkeep of the lawn, beds against the house, the household's tells,
// the driveway (surface, oil, cars, a garage / carport / shed at its end, the
// bins), side and back yards, end-of-terrace walls.
//
// Frame: the parcel frame of Scenery (slot frame at the building origin):
// +x along the street, +z toward the road, lot line z = 0, building moved back
// by its setback. Every placement goes through `Spot` checks: inside the
// parcel, clear of the house, of the driveway, of what is already placed, and
// of the throw — nothing above 0.5 m between the kerb and a porch target,
// nothing above 1.3 m in the stretch the throw flies over (10 m before a
// deliverable porch), nothing at all on a porch, landing, walk or apron.
import * as THREE from 'three';
import { local, pc, pick, hash } from './util.js';
import { treeFor } from './trees.js';

const STRIP = 1.4;
const BACK = -16;
const TINY = 'tiny'; // culled at the clutter distance (and dropped on the low tier)

// Ordinary car colours, mostly greys; a few with colour.
const CAR_PAINT = ['metal.aluminium', 'metal.aluminium', 'cloth.white', 'trim.white', 'trim.black', 'siding.graphite', 'siding.graphite', 'trim.grey', 'trim.navy', 'siding.denim', 'siding.oxblood', 'trim.forest', 'siding.tan', 'siding.slateblue', 'paint.sedan', 'paint.prius', 'paint.minivan', 'siding.brickred', 'trim.brown'];
const TOY_PAINT = ['cloth.red', 'cloth.teal', 'cloth.yellow', 'cloth.pink', 'cloth.purple', 'hazard.orange', 'hazard.yellow', 'door.navy', 'cloth.denim'];
const CAR_LEN = { veh_compact: 3.7, veh_car_cover: 4.3, veh_wagon: 4.9, veh_suv: 4.9, veh_camper: 5.1, veh_truck_work: 6.1, veh_sedan: 4.2, veh_prius: 4.1, veh_minivan: 4.7, veh_pickup_old: 4.8, veh_hatch: 3.6 };

// Kit pieces placed through put(): footprint [w, h, d].
const KIT_SIZE = { 'p:pots': [0.9, 0.5, 0.5], 'p:crates': [1.2, 1.1, 0.7], 'p:pallet': [1.2, 0.6, 1.0] };
// Tells placed straight onto the building / sidewalk (not through put).
const NO_COUNT = new Set(['satdish', 'cones', 'litter', 'window_box', 'car_blocks']);
const built = (S) => !!S.outbuilding;

// What a lot gets where its own tells found no room (by kind of place).
const FILL = {
  home: ['pots', 'planter_box', 'birdbath', 'hose_reel', 'lawn_chair', 'gnome', 'wheelbarrow', 'bike', 'grill', 'doghouse', 'woodpile', 'trike', 'recycle', 'flowerbed', 'pots', 'bike', 'skateboard', 'kiddie_pool'],
  city: ['pots', 'bike', 'crates', 'recycle', 'lawn_chair', 'grill', 'planter_box', 'pots', 'bike', 'pallet', 'trash'],
  shop: ['crates', 'pots', 'newsbox', 'bike_rack', 'bench', 'planter_street', 'recycle', 'crates', 'pallet', 'trash'],
  civic: ['bench', 'planter_street', 'pots', 'bike_rack'],
};
const FILL_MODEL = {
  pots: 'p:pots', crates: 'p:crates', pallet: 'p:pallet', planter_box: 'prop_planter_box', birdbath: 'prop_birdbath', hose_reel: 'prop_hose_reel', lawn_chair: 'prop_lawn_chair', gnome: 'prop_gnome', wheelbarrow: 'prop_wheelbarrow', bike: 'veh_bicycle_parked', grill: 'prop_grill', doghouse: 'prop_doghouse', woodpile: 'prop_woodpile', trike: 'prop_trike', skateboard: 'prop_skateboard', kiddie_pool: 'prop_kiddie_pool', recycle: 'prop_bin_recycle', trash: 'prop_bin_trash', flowerbed: 'prop_flowerbed_a', newsbox: 'prop_newsbox', bike_rack: 'prop_bike_rack', bench: 'prop_bench', planter_street: 'prop_planter_street',
};
const BIKE_PAINT = ['door.red', 'cloth.teal', 'trim.navy', 'metal.aluminium', 'trim.black', 'cloth.yellow', 'trim.forest'];

/**
 * Place one more thing on the lot where there is room, trying the places a
 * rider sees in turn: a shop's frontage (on the paving, off the door), the
 * stoop's edge (low things only, off the target), the side yard, the
 * driveway's edge, behind the front boundary, the back yard between houses.
 */
function fill(sc, ctx, S, t, g) {
  const { R, p } = ctx;
  const { put, tryIn, units, drives, nearX, nearFoot, dir, yardW, L, facade } = g;
  const name = FILL_MODEL[t];
  if (!name) return false;
  const paint = t === 'bike' ? { A: pc(pick(BIKE_PAINT, R.random())) } : /trike|skateboard|kiddie/.test(t) ? { A: pc(pick(['cloth.red', 'cloth.teal', 'cloth.yellow', 'cloth.pink', 'hazard.orange'], R.random())) } : t === 'lawn_chair' ? { A: pc(pick(['trim.white', 'cloth.teal', 'trim.forest', 'cloth.red'], R.random())) } : undefined;
  const regions = [];
  const f = facade(S.xa, S.xb);
  const anyX = [S.xa + 0.8, S.xb - 0.8];
  if ((g.hh.kind === 'shop' || g.hh.kind === 'civic' || g.hh.cls === 'city') && f !== -Infinity && f > -3.5) {
    // on the paving in front of the building, against the wall
    regions.push([anyX[0], anyX[1], Math.min(-0.1, f + 0.45), Math.min(0.5, f + 1.1), { outside: true, ry: (R.random() - 0.5) * 0.3 }]);
  }
  // seen from the road first: the stoop's edge, behind the front boundary,
  // the driveway's edge; then the side yard; the back yard last
  for (const { porch } of units) {
    if (!porch) continue;
    for (const s of [1, -1]) regions.push([porch.x + s * 1.25, porch.x + s * 2.1, porch.z - 0.1, porch.z - 0.9, { ry: (R.random() - 0.5) * 0.6 }]);
  }
  regions.push([anyX[0], anyX[1], -0.6, -1.6, { ry: (R.random() - 0.5) * 0.8 }]);
  for (const d of drives) {
    for (const x of [d.x1 + 0.45, d.x0 - 0.45]) regions.push([x - 0.15, x + 0.15, -0.8, Math.max(d.z0 + 1, -12), { ry: Math.PI / 2 + (R.random() - 0.5) * 0.3 }]);
  }
  const side = [nearFoot + dir * 0.7, nearFoot + dir * Math.max(0.8, yardW - 0.7)].sort((a, b) => a - b);
  if (yardW > 1.2) regions.push([side[0], side[1], -L.setback - 1.2, -L.setback - 8, { ry: t === 'bike' ? Math.PI / 2 : R.random() * 6 }]);
  const bx = [nearX - dir * 3.2, nearX - dir * 0.9].sort((a, b) => a - b);
  regions.push([bx[0], bx[1], S.back - 0.8, S.fence + 1.4, { ry: R.random() * 6 }]);
  for (const [x0, x1, z0, z1, o] of regions) {
    if (t === 'bike_rack') {
      if (!tryIn(name, x0, x1, z0, z1, { ...o, ry: 0 }, 3)) continue;
      // bikes chained to it
      const last = S.taken[S.taken.length - 1];
      const cx = (last[0] + last[1]) / 2;
      const cz = (last[2] + last[3]) / 2;
      const n = 1 + R.int(2);
      for (let k = 0; k < n; k++) put('veh_bicycle_parked', cx - 0.35 + k * 0.7, cz, { force: true, ry: Math.PI / 2 + (R.random() - 0.5) * 0.2, paint: { A: pc(pick(BIKE_PAINT, R.random())) }, tiny: true });
      return true;
    }
    if (tryIn(name, x0, x1, z0, z1, { ...o, paint, tiny: /gnome|skateboard/.test(t) }, 3)) return true;
  }
  void p;
  return false;
}

/** Occupancy and throw rules for one parcel. */
class Spot {
  constructor(g) {
    Object.assign(this, g);
    this.taken = [];
  }
  /** World-z based height limit at local x (front yard / strip only). */
  maxH(x, z) {
    let h = Infinity;
    const wz = this.wz(x);
    if (z > -4.5) for (const [a, b, lim] of this.zones) if (wz >= a && wz <= b) h = Math.min(h, lim);
    for (const c of this.corr) if (x > c.x0 && x < c.x1 && z > c.z0) h = Math.min(h, c.h);
    return h;
  }
  houseFree(x0, x1, z0, z1) {
    if (x1 < this.footMin - 0.15 || x0 > this.footMax + 0.15) return true;
    if (z1 < this.back - 0.15) return true;
    const f = this.facade(x0, x1);
    return f === -Infinity || z0 > f + 0.1;
  }
  /** Can a w x d footprint (local axes, after rotation) stand at (x, z) with height h? */
  ok(x, z, w, d, h, { drive = false, outside = false } = {}) {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    this.why = null;
    if (x0 < this.xa + 0.15 || x1 > this.xb - 0.15) return this.no('parcel');
    if (!outside && z1 > -0.3) return this.no('lotline');
    if (outside && z1 > 0.95) return this.no('lotline');
    if (z0 < this.fence + 0.35) return this.no('backfence');
    if (!this.houseFree(x0, x1, z0, z1)) return this.no('house');
    if (!drive) for (const r of this.drives) if (x1 > r.x0 && x0 < r.x1 && z1 > r.z0) return this.no('drive');
    for (const t of this.taken) if (x1 > t[0] && x0 < t[1] && z1 > t[2] && z0 < t[3]) return this.no('taken');
    // the walk / porch / landing itself
    for (const c of this.walks) if (x1 > c.x0 && x0 < c.x1 && z1 > c.z0) return this.no('walk');
    // throw height limits sampled at the footprint's corners and middle
    for (const sx of [x0, x, x1]) if (h > this.maxH(sx, z1)) return this.no('throw');
    return true;
  }
  no(why) {
    this.why = why;
    return false;
  }
  take(x, z, w, d) {
    this.taken.push([x - w / 2 - 0.1, x + w / 2 + 0.1, z - d / 2 - 0.1, z + d / 2 + 0.1]);
  }
}

/**
 * Dress a building parcel. sc: the Scenery; ctx: { row, SL, R, p, side, plan, pr };
 * L: Scenery.layout(p); hh: household(p). Returns the spot (for end-wall / night).
 */
export function dressBuilding(sc, ctx, L, hh) {
  const { row, SL, R, p } = ctx;
  const M = sc._m[1];
  const [xa, xb] = sc._extent(p, p.originZ);
  const box = L.m.box;
  const facade = (a0, b0) => {
    const f = box.front(a0 * L.mir, b0 * L.mir);
    return f === -Infinity ? f : f - L.setback + 0.25;
  };
  const footMin = L.mir > 0 ? box.minX : -box.maxX;
  const footMax = L.mir > 0 ? box.maxX : -box.minX;
  const back = box.minZ - L.setback - 0.4;
  const units = p.units.map((u) => ({ u, porch: sc.anchorIn(L, sc.SET[u.set].porch), drive: sc.anchorIn(L, sc.SET[u.set].driveway) }));
  const tiny = sc.clutter;

  // ---- throw rules
  const zones = [];
  for (const q of sc.throwSpans(ctx)) zones.push(q);
  const corr = [];
  const walks = [];
  for (const { porch } of units) {
    if (!porch) continue;
    if (p.deliverable) corr.push({ x0: porch.x - 2.4, x1: porch.x + 2.4, z0: porch.z - 0.6, h: 0.5 });
    if (p.deep) walks.push({ x0: porch.x - 1.5, x1: porch.x + 1.5, z0: porch.z - 0.3 });
    else walks.push({ x0: porch.x - 0.95, x1: porch.x + 0.95, z0: porch.z - 0.4 });
  }
  const drives = [];
  // the back fence: the parcel's own lot depth (S1a), never through the house
  const fenceZ = Math.min(-(p.lotDepth ?? -BACK), back - 2.5);
  const city = p.district === 'mainstreet';
  const S = new Spot({ xa, xb, facade, footMin, footMax, back, zones, corr, walks, drives, fence: fenceZ, wz: (x) => p.originZ + p.side * x });
  const at = (x, z, ry = 0, s = 1) => local(M, SL, x, 0, z, ry, s);
  const size = (name) => sc.size(name);
  /** Place model `name` if it fits; returns true. opts: ry, s, drive, outside, paint, vars, small, tiny, tint, y, pose */
  const stat = sc.dressStat(p.district);
  const put = (name, x, z, o = {}) => {
    const kitPiece = name.startsWith('p:');
    if (!kitPiece && !sc.models.has(name)) return false;
    const [w0, h0, d0] = kitPiece ? KIT_SIZE[name] : size(name);
    const s = o.s ?? 1;
    const turned = Math.abs(Math.sin(o.ry ?? 0)) > 0.7;
    const w = (turned ? d0 : w0) * s;
    const d = (turned ? w0 : d0) * s;
    if (!o.force && !S.ok(x, z, w, d, h0 * s, o)) {
      stat.rej[S.why] = (stat.rej[S.why] ?? 0) + 1;
      return false;
    }
    if (o.tiny && !tiny) return false;
    S.take(x, z, w, d);
    const Mx = local(M, SL, x, o.y ?? 0, z, o.ry ?? 0, s);
    if (kitPiece) sc.put(ctx.row, name, Mx, { small: true, near: o.tiny ? tiny : undefined });
    else sc.model(ctx.row, name, Mx, { paint: o.paint, tint: o.tint, vars: o.vars, small: true, near: o.tiny ? tiny : undefined, pose: o.pose });
    stat.placed++;
    S.placed = (S.placed ?? 0) + 1;
    return true;
  };
  /** Try a few positions in a region; returns true on the first fit. */
  const tryIn = (name, x0, x1, z0, z1, o = {}, n = 6) => {
    for (let k = 0; k < n; k++) {
      const x = x0 + R.random() * Math.max(0, x1 - x0);
      const z = z0 + R.random() * Math.max(0, z1 - z0);
      if (put(name, x, z, { ...o, ry: o.ry ?? (R.random() - 0.5) * 0.8 })) return true;
    }
    return false;
  };

  // ---- walks, landings, driveways
  for (const { porch, drive } of units) {
    if (porch && p.deep) {
      sc.put(row, 'p:landing', at(porch.x, 0), { small: true });
      const z0 = -1.38;
      const len = z0 - porch.z + 0.02;
      if (len > 0.1) sc.put(row, 'p:slab_walk', local(M, SL, porch.x, 0, z0 - len / 2, 0, 1.15, 1, len), { small: true });
      if (sc.emit > 0.3) sc._porchLamp(row, local(M, SL, porch.x + 1.15, 1.45, -1.2), hh.night.porch);
    } else if (porch && porch.z < -0.15) {
      const len = -porch.z + 0.02;
      sc.put(row, 'p:slab_walk', local(M, SL, porch.x, 0, -len / 2 + 0.01, 0, 1.15, 1, len), { small: true });
    }
  }
  for (const { porch, drive } of units) if (drive) driveway(sc, ctx, S, drive.x, L.setback, porch, hh);

  // ---- main street: paved from the kerb to the building line and round the
  // sides (Ground), else a front boundary and a kept / let-go lawn
  if (!city) {
    frontBoundary(sc, ctx, S, units, hh);
    upkeep(sc, ctx, S, hh);
  }

  // ---- foundation planting: beds and shrubs against the front (fewer if neglected)
  const bedOdds = { gardener: 0.95, older: 0.85, plain: 0.6, family: 0.45, cookout: 0.5, renovation: 0.25, neglected: 0.15, moved_in: 0.3, student: 0.2, vacant: 0.1, shop: 0.3, civic: 0.7 }[hh.kind] ?? 0.5;
  for (let x = Math.max(xa, footMin) + 1.0; !city && x < Math.min(xb, footMax) - 0.8; x += 2.3 + R.random() * 1.2) {
    if (units.some(({ porch }) => porch && Math.abs(x - porch.x) < 2.0)) continue;
    if (drives.some((d) => x > d.x0 - 0.6 && x < d.x1 + 0.6)) continue;
    const f = facade(x - 1.15, x + 1.15);
    if (f === -Infinity) continue;
    const z = f + 0.45;
    if (z > -0.5 || R.random() > bedOdds) continue;
    const k = R.random();
    if (hh.kind === 'neglected' || hh.kind === 'vacant') put('prop_weeds_a', x, z, { ry: R.random() * 6 });
    else if (k < 0.28 && sc.models.has('prop_flowerbed_a')) put('prop_flowerbed_a', x, f + 0.6, { ry: 0 });
    else if (k < 0.48) sc.put(row, `p:bed_${R.int(3)}`, at(x, z), { small: true });
    else if (k < 0.62) sc.put(row, 'p:shrubs', local(M, SL, x, 0, z, 0, 0.8 + R.random() * 0.4), { small: true });
    else put(pick(['prop_bush_a', 'prop_bush_b', 'prop_bush_c', 'prop_bush_c'], R.random()), x, z, { ry: R.random() * 6.28, s: 0.7 + R.random() * 0.4 });
  }

  // ---- side yard (toward the previous building: the side the rider sees)
  const nearX = p.side > 0 ? xb : xa;
  const nearFoot = p.side > 0 ? footMax : footMin;
  const dir = Math.sign(nearX - nearFoot) || 1; // +: the near edge is at +x
  const yardW = Math.abs(nearX - nearFoot);
  // a terrace shares its party wall with the previous building: no fence between
  if (!p.terrace && !city) sideLine(sc, ctx, S, nearX, dir, L.setback, hh, drives);
  const tree = treeFor(hh, R.random(), 'yard');
  if (yardW > 3.6 && !city) {
    const n = yardW > 8 ? (p.double ? 3 : 2) : 1;
    for (let k = 0; k < n; k++) {
      // off-centre: nearer the house or the fence, toward the back
      const tx = nearFoot + dir * (1.4 + (yardW - 2.8) * (0.2 + R.random() * 0.6));
      const tz = -2.2 - L.setback * 0.5 - R.random() * 5;
      if (drives.every((d) => tx < d.x0 - 2 || tx > d.x1 + 2) && R.random() < 0.85 && S.maxH(tx, tz) > 20) {
        S.take(tx, tz, 1.5, 1.5);
        sc._tree(ctx, tx, tz, { kind: k ? treeFor(hh, R.random(), 'yard') : tree, scale: Math.min(1.1, 0.75 + (yardW - 3.6) * 0.08) * (0.9 + R.random() * 0.2) });
      }
    }
  } else if (yardW > 2.0 && R.random() < 0.4) {
    tryIn(pick(['prop_bush_a', 'prop_bush_b', 'prop_bush_d'], R.random()), nearFoot + dir * 1.0, nearFoot + dir * (yardW - 1.0), -2.5 - L.setback, -5 - L.setback, { ry: R.random() * 6 }, 3);
  }
  // service side of the house: AC, meter, hose
  const sx = nearFoot + dir * 0.7;
  if (yardW > 1.6 && R.random() < 0.55) put('prop_ac_unit', sx, -L.setback - 4 - R.random() * 4, { ry: dir > 0 ? -Math.PI / 2 : Math.PI / 2 });
  if (yardW > 1.4 && R.random() < 0.35) put('prop_meter_box', nearFoot + dir * 0.2, -L.setback - 2.5 - R.random() * 2, { ry: dir > 0 ? -Math.PI / 2 : Math.PI / 2, force: false });

  // ---- the household's tells, then (where they found no room) others put
  // wherever there IS room: side yard, the driveway's edge, behind the front
  // boundary, the stoop's edge off the target, the back yard seen between houses
  const g = { put, tryIn, units, drives, nearX, nearFoot, dir, yardW, L, hh, facade };
  const before = S.placed ?? 0;
  let shown = 0;
  for (const t of hh.tells) {
    const n0 = S.placed ?? 0;
    tell(sc, ctx, S, t, g);
    const ok = (S.placed ?? 0) > n0 || NO_COUNT.has(t);
    stat.tells[ok ? 'ok' : 'fail']++;
    if (!ok) stat.failed[t] = (stat.failed[t] ?? 0) + 1;
    if (ok) shown++;
  }
  if (built(S)) shown++;
  const want = sc.tier === 'low' ? 1 : hh.kind === 'vacant' ? 1 : hh.kind === 'plain' ? 2 : 3; // the low tier keeps one
  const pool = FILL[hh.kind === 'shop' || hh.kind === 'civic' ? hh.kind : hh.cls === 'city' || hh.cls === 'urban' ? 'city' : 'home'];
  for (let k = 0; shown < want && k < 8; k++) {
    if (fill(sc, ctx, S, pick(pool, R.random()), g)) {
      shown++;
      stat.fill++;
    }
  }
  stat.lots++;
  stat.kinds[hh.kind] = (stat.kinds[hh.kind] ?? 0) + 1;
  stat.shown[Math.min(shown, 4)]++;
  void before;

  // ---- back yard
  backYard(sc, ctx, S, hh, fenceZ, back);

  // ---- end of a terrace: a blank end wall gets a painted sign, a tree or a neighbour's fence
  if (/rowhouse|walkup|apt_brick|mixeduse|shop_corner|laundromat/.test(p.model) && yardW > 1.2 && !p.terrace) endWall(sc, ctx, S, nearFoot, dir, yardW, L, box);

  // ---- rooftop clutter on flat roofs (walk-ups, shops)
  if (/walkup|apt_brick|laundromat|mixeduse/.test(p.model) && R.random() < 0.7) {
    const h = box.h ?? 0;
    const cx = (footMin + footMax) / 2 + (R.random() - 0.5) * 4;
    sc.put(row, 'p:hvac', local(M, SL, cx, h - 0.9, (box.minZ + box.maxZ) / 2 - L.setback - 1 - R.random() * 3, R.random() < 0.5 ? 0 : Math.PI / 2), { small: true });
  }
  return S;
}

// ------------------------------------------------------------------ driveway

const SURFACES = { concrete: 50, asphalt: 24, track: 9, gravel: 8, pavers: 9 };

function driveway(sc, ctx, S, x, setback, porch, hh) {
  const { row, SL, R, p } = ctx;
  const M = sc._m[1];
  const len = Math.min(setback + 9 + R.random() * 3, 15 + setback * 0.5);
  const w = 2.9;
  const rect = { x0: x - w / 2 - 0.1, x1: x + w / 2 + 0.1, z0: -len - 0.3 };
  // surface: by household / district
  let surf = pickSurface(hh, hash(p.seed, 3));
  sc.put(row, 'p:slab', local(M, SL, x, 0, STRIP, 0, w, 1, 0.8), { small: true });
  sc.put(row, 'p:apron', local(M, SL, x, -0.14, 2.0, 0, w, 1, 1), { small: true });
  const slabKey = surf === 'asphalt' ? 'p:slab_asphalt' : surf === 'pavers' ? 'p:pavers' : surf === 'gravel' ? 'p:gravel' : 'p:slab';
  if (surf === 'track') {
    for (const o of [-0.85, 0.85]) sc.put(row, 'p:slab', local(M, SL, x + o, 0, -len / 2, 0, 0.6, 1, len), { small: true });
    sc.put(row, 'p:grass_track', local(M, SL, x, 0, -len / 2, 0, 1.1, 1, len), { small: true });
  } else if (surf === 'concrete') {
    for (let z0 = 0; z0 > -len; z0 -= 3) {
      const z1 = Math.max(-len, z0 - 3);
      sc.put(row, 'p:slab', local(M, SL, x, 0, (z0 + z1) / 2 - 0.02, 0, w, 1, z0 - z1 - 0.06), { small: true });
      sc.put(row, 'p:joint', local(M, SL, x, 0, z0 - 0.02, 0, w, 1, 0.08), { small: true });
    }
  } else {
    sc.put(row, slabKey, local(M, SL, x, 0, -len / 2, 0, w, 1, len), { small: true });
  }

  // what stands at the end: an outbuilding where it fits
  let endZ = -len; // the far end of the usable driveway
  let built = null;
  const attached = S.facade(x - 1.2, x + 1.2) !== -Infinity && S.facade(x - 1.2, x + 1.2) > -len; // runs into the house (attached garage / carport)
  if (!attached && hh.out !== 'none' && hh.out !== 'shed') {
    const name = hh.out === 'garage' ? 'prop_garage_a' : 'prop_carport_a';
    const [gw, , gd] = sc.size(name);
    for (const dx of [0, 0.5, -0.5, 0.9, -0.9]) {
      const gx = x + dx;
      const gz = -len - gd / 2 + 0.6;
      if (gz - gd / 2 < BACK - 4) break;
      if (!S.ok(gx, gz, gw + 0.2, gd, 0.5, { drive: true })) continue;
      // garage door: open, part-open or shut (scale the roll-up door toward its head)
      const paint = { A: pc(hash(p.seed, 9) < 0.55 ? p.scheme[0] : pick(['siding.chalk', 'siding.greige', 'siding.bone', 'siding.barn', 'siding.stone'], hash(p.seed, 10))), B: pc(p.scheme[1]), C: pc(p.roof) };
      const pose = name === 'prop_garage_a' && hh.garageOpen > 0 ? { door_roll: { sy: 1 - hh.garageOpen * 0.85 } } : undefined;
      S.take(gx, gz, gw, gd);
      sc.model(row, name, local(M, SL, gx, 0, gz, 0), { paint, pose, small: true });
      built = { name, x: gx, z: gz, d: gd, open: hh.garageOpen };
      S.outbuilding = built;
      endZ = gz + gd / 2 + (name === 'prop_carport_a' ? -gd + 0.6 : 0);
      if (name === 'prop_garage_a' && sc.emit > 0.3 && hh.night.garage) sc._porchLamp(row, local(M, SL, gx + 1.6, 2.7, gz + gd / 2 + 0.1), true);
      break;
    }
  }
  drives_extend(rect, built);
  S.drives.push(rect);

  // cars: nose in or out, varied paint, never past the lot line; under the
  // carport, short of a garage door (inside it when the door is up)
  const limit = built ? (built.name === 'prop_carport_a' ? built.z - built.d / 2 + 0.4 : built.z + built.d / 2 - (built.open > 0.6 ? 4.6 : 0.2)) : -len;
  endZ = built ? built.z + built.d / 2 : -len;
  const cars = [];
  let z = -setback - 1.2 - R.random() * 1.2; // first car's front (CAR_GAP behind the setback, like the hazards expect)
  for (let k = 0; k < hh.cars; k++) {
    const name = pickCar(sc, hh, R);
    if (!name) break;
    const cl = CAR_LEN[name] ?? 4.6;
    const cz = z - cl / 2;
    if (cz - cl / 2 < limit) break;
    const nose = name === 'veh_camper' ? 0 : R.random() < 0.6 ? Math.PI : 0;
    const paint = { A: pc(name === 'veh_car_cover' ? pick(['metal.aluminium', 'cloth.khaki', 'trim.grey', 'cloth.denim'], R.random()) : pick(CAR_PAINT, R.random())) };
    const lift = hh.blocks && k === hh.cars - 1 && name !== 'veh_camper' ? 0.2 : 0;
    sc.model(row, name, local(M, SL, x + (R.random() - 0.5) * 0.25, lift, cz, nose + (R.random() - 0.5) * 0.06), { paint, small: true });
    if (lift) sc.put(row, 'p:blocks', local(M, SL, x, 0, cz, nose), { small: true });
    if (R.random() < 0.55) sc.put(row, `p:oil_${R.int(3)}`, local(M, SL, x + (R.random() - 0.5) * 0.5, 0.004, cz + (R.random() - 0.5) * 1.2, R.random() * 6, 0.8 + R.random() * 0.5), { small: true });
    cars.push({ z: cz, len: cl });
    z = cz - cl / 2 - 0.8;
  }
  if (!cars.length && R.random() < 0.5) sc.put(row, `p:oil_${R.int(3)}`, local(M, SL, x + (R.random() - 0.5) * 0.6, 0.004, -setback - 2.5 - R.random() * 4, R.random() * 6, 0.7 + R.random() * 0.5), { small: true });

  // bins at the kerb on collection day (or knocked over)
  if (hh.bins !== 'none') {
    const away = porch ? Math.sign(x - porch.x) || 1 : 1;
    const bx = x + away * 1.95;
    if (hh.bins === 'tipped') {
      sc.model(row, 'prop_bin_trash', local(M, SL, bx, 0.4, STRIP + 0.35, (R.random() - 0.5) * 0.4).multiply(tip()), { small: true });
      sc.put(row, 'p:litter', local(M, SL, bx + away * 0.5, 0, STRIP - 0.4, R.random() * 3), { small: true, near: sc.clutter });
      if (R.random() < 0.6) sc.model(row, 'prop_bin_recycle', local(M, SL, bx + away * 0.9, 0, STRIP - 0.05, (R.random() - 0.5) * 0.5), { small: true });
    } else {
      sc.model(row, 'prop_bin_trash', local(M, SL, bx, 0, STRIP - 0.05, (R.random() - 0.5) * 0.3), { small: true });
      if (R.random() < 0.7) sc.model(row, 'prop_bin_recycle', local(M, SL, bx + away * 0.75, 0, STRIP - 0.05, (R.random() - 0.5) * 0.3), { small: true });
    }
  } else if (R.random() < 0.5) {
    // bins kept beside the garage / at the head of the drive
    const bx = x + (rect.x1 - x) + 0.5;
    if (S.ok(bx, endZ + 0.8, 0.7, 0.9, 1.05)) {
      S.take(bx, endZ + 0.8, 0.7, 0.9);
      sc.model(row, 'prop_bin_trash', local(M, SL, bx, 0, endZ + 0.8, Math.PI), { small: true });
    }
  }
  return rect;
}

function drives_extend(rect, built) {
  if (built) rect.z0 = Math.min(rect.z0, built.z - built.d / 2);
}

// a bin on its side: a quarter turn about its own x axis (lid toward the road)
const TIP = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
const tip = () => TIP;

function pickSurface(hh, t) {
  const w = { ...SURFACES };
  if (hh.kind === 'neglected' || hh.kind === 'vacant') Object.assign(w, { gravel: 30, asphalt: 30, pavers: 0 });
  if (hh.kind === 'gardener' || hh.cls === 'leafy') Object.assign(w, { pavers: 25, track: 15 });
  if (hh.cls === 'postwar') Object.assign(w, { concrete: 70 });
  let total = 0;
  for (const v of Object.values(w)) total += v;
  let x = t * total;
  for (const [k, v] of Object.entries(w)) if ((x -= v) < 0) return k;
  return 'concrete';
}

function pickCar(sc, hh, R) {
  const list = hh.covered ? ['veh_car_cover', ...hh.carKinds] : hh.carKinds;
  for (let k = 0; k < 4; k++) {
    const name = pick(list, R.random());
    if (sc.models.has(name)) return name;
  }
  return sc.models.has('veh_sedan') ? 'veh_sedan' : null;
}

// ------------------------------------------------------------- boundaries

const FRONT_MODEL = { iron: 'prop_fence_iron_2m', brick: 'prop_wall_brick_2m', stone: 'prop_wall_stone_2m', chainlink: 'prop_fence_chainlink_2m', picket: 'prop_fence_picket_2m', picket_gate: 'prop_fence_picket_2m', picket_broken: 'prop_fence_picket_2m' };

function frontBoundary(sc, ctx, S, units, hh) {
  const { row, SL, R, p } = ctx;
  const M = sc._m[1];
  let kind = hh.front;
  if (p.deep) kind = /picket|iron|brick|stone|chainlink/.test(kind) ? (kind === 'chainlink' ? 'picket' : kind) : p.fence ? 'picket' : 'hedge';
  if (kind === 'none') return;
  const gaps = [];
  for (const { porch, drive } of units) {
    if (porch) gaps.push(p.deep ? [porch.x - 1.45, porch.x + 1.45] : [porch.x - 0.85, porch.x + 0.85]);
    if (drive) gaps.push([drive.x - 1.7, drive.x + 1.7]);
  }
  const open = (a, b) => gaps.every(([g0, g1]) => b < g0 || a > g1);
  const h0 = 0.82 + R.random() * 0.2;
  const hedgeD = 0.95 + hash(p.seed >>> 0, 0x4ed9) * 0.2;
  const model = FRONT_MODEL[kind];
  const step = kind === 'picket' || kind === 'picket_gate' || kind === 'picket_broken' ? 2.07 : 2.04;
  let lastEnd = null;
  for (let c = S.xa + 1.05; c <= S.xb - 1.0; c += step) {
    if (!open(c - 1.04, c + 1.04)) {
      if (lastEnd != null && /iron|chainlink/.test(kind)) sc.model(row, 'prop_fence_post', local(M, SL, lastEnd, 0, -0.12), { small: true });
      lastEnd = null;
      continue;
    }
    if (S.facade(c - 1.1, c + 1.1) > -0.45) continue;
    if (model && sc.models.has(model)) {
      if (kind === 'picket_broken' && R.random() < 0.35) continue;
      const lean = kind === 'picket_broken' ? (R.random() - 0.5) * 0.12 : kind === 'chainlink' ? (R.random() - 0.5) * 0.02 : 0;
      sc.model(row, model, local(M, SL, c, 0, kind === 'stone' || kind === 'brick' ? -0.3 : -0.12, lean), { small: true });
      if (/picket/.test(kind)) {
        sc.model(row, 'prop_fence_post', local(M, SL, c - 1.04, 0, -0.12), { small: true });
        sc.model(row, 'prop_fence_post', local(M, SL, c + 1.04, 0, -0.12), { small: true });
      }
      lastEnd = c + 1.0;
    } else if (kind === 'hedge') {
      // Z2: one clipped run, not a row of separate blocks: the pieces overlap
      // (their tapered ends merge), one height and depth for the whole run
      // (the same draws as before, so the rest of the dressing is unchanged)
      const dz = (R.random() - 0.5) * 0.02;
      R.random();
      R.random();
      R.random();
      sc.model(row, 'prop_hedge_2m', local(M, SL, c, 0, -0.4 + dz, 0, 1.24, h0, hedgeD), { small: true });
    } else if (R.random() < 0.7) {
      sc.put(row, 'p:shrubs', local(M, SL, c + (R.random() - 0.5) * 0.4, 0, -0.45, R.random() < 0.5 ? 0 : Math.PI, 0.85 + R.random() * 0.3), { small: true });
    }
  }
  if (lastEnd != null && /iron|chainlink/.test(kind)) sc.model(row, 'prop_fence_post', local(M, SL, lastEnd, 0, -0.12), { small: true });
  // a picket gate across a long front walk, swung open
  if (kind === 'picket_gate' && !p.deep && sc.models.has('prop_gate_picket')) {
    for (const { porch } of units) {
      if (!porch || porch.z > -2.6) continue;
      sc.model(row, 'prop_gate_picket', local(M, SL, porch.x, 0, -0.12), { small: true, pose: { door_gate: { ry: -1.1 - R.random() * 0.5 } } });
    }
  }
}

const SIDE_MODEL = { board: 'prop_fence_board_2m', chainlink: 'prop_fence_chainlink_2m', hedge_tall: 'prop_hedge_tall_2m', picket: 'prop_fence_picket_2m' };

function sideLine(sc, ctx, S, nearX, dir, setback, hh, drives) {
  const { row, SL, R } = ctx;
  const M = sc._m[1];
  const kind = hh.sideLine;
  if (kind === 'none') return;
  if (drives.some((d) => nearX > d.x0 - 1.8 && nearX < d.x1 + 1.8)) return;
  const ex = nearX - dir * 0.12;
  const z0 = Math.min(-setback - 4 - R.random() * 2, -3);
  const z1 = S.fence + 1;
  const name = SIDE_MODEL[kind];
  const use = name && sc.models.has(name) && kind !== 'board' ? name : null;
  for (let z = z0; z > z1; z -= 2.0) {
    if (use) sc.model(row, use, local(M, SL, ex, 0, z - 1, Math.PI / 2), { small: true });
    else sc.put(row, 'p:fence_privacy', local(M, SL, ex, 0, z - 1, Math.PI / 2), { small: true });
  }
  S.taken.push([ex - 0.4, ex + 0.4, z1, z0]);
}

// ------------------------------------------------------------------ upkeep

function upkeep(sc, ctx, S, hh) {
  const { row, SL, R } = ctx;
  const M = sc._m[1];
  // the front lawn: between the lot line and the house, off the driveway
  const zf = S.facade(S.xa, S.xb);
  const x0 = S.xa + 0.4;
  const x1 = S.xb - 0.4;
  const segs = [];
  let a = x0;
  for (const d of [...S.drives].sort((p, q) => p.x0 - q.x0)) {
    if (d.x0 > a) segs.push([a, Math.min(d.x0, x1)]);
    a = Math.max(a, d.x1);
  }
  if (a < x1) segs.push([a, x1]);
  for (const [s0, s1] of segs) {
    const w = s1 - s0;
    if (w < 1.5) continue;
    const front = S.facade(s0, s1);
    const depth = front === -Infinity ? 6 : -front - 0.6;
    if (depth < 1.4) continue;
    const cx = (s0 + s1) / 2;
    const cz = -0.35 - depth / 2;
    if (hh.upkeep === 'trim' && R.random() < 0.8) sc.put(row, 'p:stripes', local(M, SL, cx, 0.004, cz, 0, w, 1, depth), { small: true });
    else if (hh.upkeep === 'dry') {
      sc.put(row, 'p:patch_dry', local(M, SL, cx, 0.004, cz, 0, w, 1, depth), { small: true });
      if (R.random() < 0.6) sc.put(row, `p:bare_${R.int(3)}`, local(M, SL, s0 + R.random() * w, 0.008, cz + (R.random() - 0.5) * depth * 0.6, R.random() * 6, 0.6 + R.random() * 0.5), { small: true });
    } else if (hh.upkeep === 'patchy') {
      const n = 1 + R.int(3);
      for (let k = 0; k < n; k++) sc.put(row, `p:bare_${R.int(3)}`, local(M, SL, s0 + 0.6 + R.random() * Math.max(0.1, w - 1.2), 0.006, -0.6 - R.random() * Math.max(0.2, depth - 0.8), R.random() * 6, 0.35 + R.random() * 0.55, 1, 0.3 + R.random() * 0.5), { small: true });
    } else if (hh.upkeep === 'overgrown') {
      sc.put(row, 'p:patch_dry', local(M, SL, cx, 0.003, cz, 0, w, 1, depth), { small: true });
      const n = Math.max(1, Math.round((w * depth) / 7));
      for (let k = 0; k < n; k++) {
        const x = s0 + 0.8 + R.random() * Math.max(0.1, w - 1.6);
        const z = -0.9 - R.random() * Math.max(0.2, depth - 1.2);
        if (S.maxH(x, z) < 0.5) continue;
        sc.put(row, 'p:tufts', local(M, SL, x, 0, z, R.random() * 6, 0.5 + R.random() * 0.4), { small: true });
      }
    }
  }
  // worn path where people cut across the corner of the lawn
  if ((hh.kind === 'family' || hh.kind === 'student') && R.random() < 0.5) {
    const x = S.xa + 1 + R.random() * Math.max(0.5, S.xb - S.xa - 2);
    if (zf < -2.5) sc.put(row, `p:bare_${R.int(3)}`, local(M, SL, x, 0.007, -1.0, R.random() * 6, 0.7, 1, 0.35), { small: true });
  }
}

// ------------------------------------------------------------------ tells

function tell(sc, ctx, S, t, g) {
  const { row, SL, R, p } = ctx;
  const M = sc._m[1];
  const { put, tryIn, units, drives, nearFoot, dir, yardW, L, facade } = g;
  const toy = () => ({ A: pc(pick(TOY_PAINT, R.random())) });
  const front = () => {
    const f = facade(S.xa, S.xb);
    return [-0.9, Math.max(-6, f === -Infinity ? -6 : f + 0.2)];
  };
  const [fz0, fz1] = front();
  const side = [nearFoot + dir * 0.8, nearFoot + dir * Math.max(0.9, yardW - 0.8)].sort((a, b) => a - b);
  const sideZ = [-L.setback - 2, -L.setback - 9];
  const backZ = [S.back - 1.0, S.fence + 1.2];
  const anyX = [S.xa + 0.8, S.xb - 0.8];
  const drive = drives[0];
  const near = { tiny: true };
  switch (t) {
    case 'flamingo': {
      const n = 1 + R.int(3);
      const x = anyX[0] + R.random() * (anyX[1] - anyX[0]);
      for (let k = 0; k < n; k++) put('prop_flamingo', x + k * 0.45, fz0 - 0.3 - R.random() * Math.max(0.1, fz0 - fz1 - 0.5), { ry: (R.random() - 0.5) * 1.5, ...near });
      return;
    }
    case 'gnome':
      return tryIn('prop_gnome', anyX[0], anyX[1], fz0, fz1, near) || tryIn('prop_gnome', side[0], side[1], sideZ[0], sideZ[1], near);
    case 'sprinkler':
      return tryIn('prop_sprinkler', anyX[0], anyX[1], fz0 - 0.5, fz1, near);
    case 'birdbath':
      return tryIn('prop_birdbath', anyX[0], anyX[1], fz0 - 0.4, fz1, {}) || tryIn('prop_birdbath', side[0], side[1], sideZ[0], sideZ[1], {});
    case 'flag_pole':
      return tryIn('prop_flag_pole', anyX[0], anyX[1], fz0 - 0.5, fz1, { ry: R.random() * 6, pose: { flag: { ry: R.random() * 1.2 - 0.6 } } }, 8);
    case 'yard_sign':
      return tryIn('prop_yard_sign', anyX[0], anyX[1], -0.7, -1.6, { ry: (R.random() - 0.5) * 0.4, paint: { A: pc(pick(['door.navy', 'hazard.red', 'trim.forest', 'door.red'], R.random())) } });
    case 'leaf_pile':
      return tryIn('prop_leaf_pile', anyX[0], anyX[1], fz0 - 0.4, fz1, { ry: R.random() * 6 }) || tryIn('prop_leaf_pile', side[0], side[1], sideZ[0], sideZ[1], {});
    case 'weeds': {
      for (let k = 0; k < 3; k++) tryIn('prop_weeds_a', anyX[0], anyX[1], fz0, fz1, { ry: R.random() * 6, s: 0.8 + R.random() * 0.5 }, 3);
      return;
    }
    case 'flowerbed':
      return tryIn('prop_flowerbed_a', anyX[0], anyX[1], fz1 + 0.2, fz1 + 0.6, { ry: 0 }) || tryIn('prop_flowerbed_a', anyX[0], anyX[1], -0.9, -1.4, { ry: 0 });
    case 'flowerbed_tall':
      // sunflowers against the side fence / wall
      return tryIn('prop_flowerbed_b', side[0], side[1], sideZ[0], sideZ[1], { ry: dir > 0 ? Math.PI / 2 : -Math.PI / 2 });
    case 'planter_box':
      return tryIn('prop_planter_box', anyX[0], anyX[1], fz1 + 0.1, fz1 + 0.8, { ry: 0 }) || tryIn('prop_planter_box', side[0], side[1], sideZ[0], sideZ[1], {});
    case 'window_box':
    case 'satdish':
    case 'ac':
      // carried by the house's own variant parts where it has them; else a wall-mounted dish on the side
      if (t === 'satdish' && yardW > 1) {
        const z = -L.setback - 3 - R.random() * 3;
        sc.model(row, 'prop_satdish', local(M, SL, nearFoot + dir * 0.05, 2.8 + R.random() * 1.6, z, dir > 0 ? -Math.PI / 2 : Math.PI / 2), { small: true, near: sc.clutter });
      }
      if (t === 'ac') put('prop_ac_unit', nearFoot + dir * 0.7, -L.setback - 3 - R.random() * 4, { ry: dir > 0 ? -Math.PI / 2 : Math.PI / 2 });
      return;
    case 'hose_reel':
      return tryIn('prop_hose_reel', side[0], side[1], sideZ[0], sideZ[0] - 2, { ry: R.random() * 6 }) || tryIn('prop_hose_reel', anyX[0], anyX[1], fz1 + 0.1, fz1 + 0.8, {});
    case 'wheelbarrow':
      return tryIn('prop_wheelbarrow', side[0], side[1], sideZ[0], sideZ[1], { ry: R.random() * 6, vars: new Set(g.hh.kind === 'gardener' || R.random() < 0.4 ? ['var_load'] : []), paint: { A: pc(pick(['hazard.red', 'trim.forest', 'metal.aluminium', 'cloth.yellow'], R.random())) } }) || tryIn('prop_wheelbarrow', anyX[0], anyX[1], fz0, fz1, {});
    case 'lawn_chair': {
      const n = 1 + R.int(2);
      const x = side[0] + R.random() * (side[1] - side[0]);
      const paint = { A: pc(pick(['trim.white', 'cloth.teal', 'trim.forest', 'cloth.red', 'cloth.yellow'], R.random())) };
      for (let k = 0; k < n; k++) put('prop_lawn_chair', x + k * 0.9, sideZ[0] - 0.5 - R.random(), { ry: (R.random() - 0.5) * 1.2, paint }) || put('prop_lawn_chair', anyX[0] + R.random() * (anyX[1] - anyX[0]), fz1 + 0.6, { ry: (R.random() - 0.5) * 1.2, paint });
      return;
    }
    case 'porch_swing':
      return tryIn('prop_porch_swing', side[0], side[1], sideZ[0], sideZ[1], { ry: dir > 0 ? Math.PI / 2 : -Math.PI / 2, paint: { A: pc(pick(['cloth.teal', 'trim.forest', 'cloth.white', 'cloth.red'], R.random())) } }) || tryIn('prop_porch_swing', S.xa + 2, S.xb - 2, backZ[0], backZ[1], {});
    case 'bike_fence': {
      // a bicycle against the side fence or beside the porch
      const x = nearFoot + dir * Math.min(Math.max(0.6, yardW - 0.5), 1.4);
      return put('veh_bicycle_parked', x, -L.setback - 1.5 - R.random() * 2, { ry: Math.PI / 2 + (R.random() - 0.5) * 0.3, paint: { A: pc(pick(['door.red', 'cloth.teal', 'trim.navy', 'metal.aluminium', 'trim.black', 'cloth.yellow'], R.random())) }, tiny: true });
    }
    case 'bike_kid':
    case 'trike':
    case 'skateboard': {
      const name = t === 'bike_kid' ? 'prop_bike_kid' : t === 'trike' ? 'prop_trike' : 'prop_skateboard';
      const vars = t === 'bike_kid' && R.random() < 0.5 ? new Set(['var_training_wheels']) : undefined;
      if (drive && R.random() < 0.6 && put(name, drive.x0 + 0.5 + R.random() * 1.8, -2.5 - R.random() * 3, { ry: R.random() * 6, drive: true, paint: toy(), vars, tiny: true })) return;
      return tryIn(name, anyX[0], anyX[1], fz0, fz1, { ry: R.random() * 6, paint: toy(), vars, tiny: true });
    }
    case 'hoop':
      if (drive) put('prop_hoop', drive.x1 + 0.3, Math.max(drive.z0 + 1, -9), { ry: Math.PI, drive: true });
      return;
    case 'kiddie_pool':
      return tryIn('prop_kiddie_pool', S.xa + 1.5, S.xb - 1.5, backZ[0], backZ[1], { paint: toy() }) || tryIn('prop_kiddie_pool', side[0], side[1], sideZ[0], sideZ[1], { paint: toy() });
    case 'swingset':
    case 'trampoline':
    case 'sandbox':
    case 'clothesline':
    case 'firepit':
    case 'picnic_table':
    case 'doghouse':
    case 'shed': {
      const name = { swingset: 'prop_swingset', trampoline: 'prop_trampoline', sandbox: 'prop_sandbox', clothesline: 'prop_clothesline', firepit: 'prop_firepit', picnic_table: 'prop_picnic_table', doghouse: 'prop_doghouse', shed: 'prop_shed_a' }[t];
      const paint = t === 'shed' || t === 'doghouse' ? { A: pc(pick(['siding.barn', 'siding.sage', 'siding.chalk', 'siding.greige', 'siding.olive', p.scheme[0]], R.random())), C: pc(pick(['roof.charcoal', 'roof.brown', 'roof.galvanised', 'roof.asphalt'], R.random())) } : t === 'clothesline' ? { A: pc(pick(['cloth.white', 'cloth.teal', 'cloth.pink', 'cloth.yellow', 'cloth.denim'], R.random())) } : toy();
      if (tryIn(name, S.xa + 1, S.xb - 1, backZ[0], backZ[1], { paint, ry: R.random() < 0.5 ? 0 : Math.PI / 2 + (R.random() - 0.5) * 0.3 })) return;
      // in the side yard only behind the front of the house (not on the front lawn)
      const hf = facade(S.footMin, S.footMax);
      const z0 = Math.min(sideZ[0], (hf === -Infinity ? sideZ[0] : hf) - 2.5);
      if (z0 <= sideZ[1]) return;
      return tryIn(name, side[0], side[1], z0, sideZ[1], { paint, ry: Math.PI / 2 });
    }
    case 'grill':
      return tryIn('prop_grill', side[0], side[1], sideZ[0], sideZ[1], { ry: R.random() * 6 }) || tryIn('prop_grill', S.xa + 1, S.xb - 1, backZ[0], backZ[1], {});
    case 'woodpile':
    case 'woodpile_tarp':
      return tryIn('prop_woodpile', side[0], side[1], sideZ[0] - 1, sideZ[1], { ry: dir > 0 ? Math.PI / 2 : -Math.PI / 2, vars: new Set(t === 'woodpile_tarp' || R.random() < 0.3 ? ['var_tarp'] : []) }) || tryIn('prop_woodpile', S.xa + 1, S.xb - 1, backZ[0], backZ[1], {});
    case 'moving_boxes':
      if (drive && put('prop_moving_boxes', drive.x0 + 0.8 + R.random() * 1.2, -1.6 - R.random() * 2, { ry: R.random() * 6, drive: true, paint: { A: pc('wood.natural') } })) return;
      return tryIn('prop_moving_boxes', anyX[0], anyX[1], fz0, fz1, { ry: R.random() * 6, paint: { A: pc('wood.natural') } });
    case 'ladder': {
      // against the front wall, away from the porch
      for (let k = 0; k < 6; k++) {
        const x = Math.max(S.xa, S.footMin) + 1 + R.random() * Math.max(0.1, Math.min(S.xb, S.footMax) - Math.max(S.xa, S.footMin) - 2);
        if (units.some(({ porch }) => porch && Math.abs(x - porch.x) < 3)) continue;
        const f = facade(x - 0.4, x + 0.4);
        if (f === -Infinity || f > -1.2) continue;
        if (put('prop_ladder', x, f + 0.3, { ry: 0, paint: { A: pc(pick(['siding.sky', 'metal.aluminium', 'hazard.orange'], R.random())) } })) {
          put('prop_paint_cans', x + 0.9, f + 0.55, { paint: { A: pc(p.scheme[0]) }, tiny: true });
          return;
        }
      }
      return;
    }
    case 'paint_cans':
      return tryIn('prop_paint_cans', anyX[0], anyX[1], fz1 + 0.2, fz1 + 0.8, { paint: { A: pc(p.scheme[0]) }, tiny: true });
    case 'sawhorse':
      if (drive && put('prop_sawhorse', drive.x0 + 1.4, -3.5 - R.random() * 2, { ry: (R.random() - 0.5) * 0.6, drive: true })) return;
      return tryIn('prop_sawhorse', anyX[0], anyX[1], fz0, fz1, {});
    case 'dumpster': {
      // on the driveway head or the lawn, cones round it
      const paint = { A: pc(pick(['trim.forest', 'door.navy', 'hazard.orange', 'trim.grey'], R.random())) };
      let ok = false;
      let dx = 0;
      let dz = 0;
      if (drive) {
        dx = (drive.x0 + drive.x1) / 2;
        dz = -1.7;
        ok = put('prop_dumpster', dx, dz, { ry: Math.PI / 2, drive: true, paint });
      }
      if (!ok) {
        dx = anyX[0] + R.random() * (anyX[1] - anyX[0]);
        dz = fz0 - 0.9;
        ok = put('prop_dumpster', dx, dz, { ry: 0, paint });
      }
      if (ok) for (const o of [-1.3, 1.3]) put('prop_cone', dx + o, dz + 0.9, { drive: true, outside: true, tiny: true });
      return;
    }
    case 'cones': {
      // cones and a barrier round a dug strip of the sidewalk outside the house
      const x = anyX[0] + 1 + R.random() * Math.max(0.1, anyX[1] - anyX[0] - 2);
      if (S.maxH(x, 0.5) < 1.3) return;
      sc.put(row, 'p:trench', local(M, SL, x, 0.002, 0.45, 0, 2.2, 1, 0.8), { small: true });
      for (const o of [-1.25, 1.25]) sc.model(row, 'prop_cone', local(M, SL, x + o, 0, 0.5, 0), { small: true });
      if (R.random() < 0.6) sc.model(row, 'prop_barrier', local(M, SL, x, 0, 1.05, 0), { small: true });
      return;
    }
    case 'car_blocks':
      return; // the driveway's last car sits on blocks (driveway())
    case 'litter':
      sc.put(row, 'p:litter', local(M, SL, anyX[0] + R.random() * (anyX[1] - anyX[0]), 0, -0.6 - R.random(), R.random() * 6), { small: true, near: sc.clutter });
      return;
    default:
  }
}

// ---------------------------------------------------------------- back yard

function backYard(sc, ctx, S, hh, fence, wall) {
  const { row, SL, R } = ctx;
  const M = sc._m[1];
  const kind = hh.backLine;
  const xa = S.xa;
  const xb = S.xb;
  if (kind === 'board' || (kind !== 'none' && !sc.models.has(SIDE_MODEL[kind]))) {
    for (let x = xa + 1; x < xb; x += 2.0) sc.put(row, 'p:fence_privacy', local(M, SL, x, 0, fence, 0), { small: true });
  } else if (kind === 'chainlink') {
    for (let x = xa + 1.02; x < xb - 0.2; x += 2.04) sc.model(row, 'prop_fence_chainlink_2m', local(M, SL, x, 0, fence, 0), { small: true });
  } else if (kind === 'picket') {
    for (let x = xa + 1.04; x < xb; x += 2.07) sc.model(row, 'prop_fence_picket_2m', local(M, SL, x, 0, fence, Math.PI), { small: true });
  }
  // the life of the back yard (seen between houses and from above): a patio
  // by the back door, a vegetable patch or bed along the fence, a washing line
  const back = wall;
  const city = ctx.p.district === 'mainstreet' || hh.kind === 'shop';
  if (city) {
    // a service yard: paved, a dumpster, pallets and crates by the back door
    sc.put(row, 'p:paving', local(M, SL, (xa + xb) / 2, 0, (back + fence) / 2, 0, xb - xa, 1, Math.max(1, back - fence)), { small: true });
    const dx = xa + 1.5 + R.random() * Math.max(0.5, xb - xa - 3);
    if (R.random() < 0.6 && S.ok(dx, back - 2, 2.0, 1.4, 1.4)) {
      S.take(dx, back - 2, 2.0, 1.4);
      sc.model(row, 'prop_dumpster', local(M, SL, dx, 0, back - 2, (R.random() - 0.5) * 0.2), { small: true, paint: { A: pc(pick(['trim.forest', 'door.navy', 'trim.grey', 'hazard.orange'], R.random())) } });
    }
    for (const key of ['p:pallet', 'p:crates']) {
      const x = xa + 1 + R.random() * Math.max(0.5, xb - xa - 2);
      const z = back - 1.2 - R.random() * Math.max(0.2, back - fence - 3);
      if (R.random() < 0.7 && S.ok(x, z, 1.2, 1.0, 1.1)) {
        S.take(x, z, 1.2, 1.0);
        sc.put(row, key, local(M, SL, x, 0, z, R.random() * 6), { small: true });
      }
    }
  } else if (back - fence > 4) {
    const w = xb - xa;
    if (R.random() < 0.55) {
      const x = xa + w * (0.3 + R.random() * 0.4);
      const pw = 2.5 + R.random() * 1.5;
      sc.put(row, R.random() < 0.6 ? 'p:slab' : 'p:pavers', local(M, SL, x, 0, back - 1.6, 0, pw, 1, 2.6), { small: true });
      S.take(x, back - 1.6, pw - 0.4, 2.2);
    }
    if (R.random() < 0.45) {
      // a vegetable patch / bed of turned earth along the back fence
      const x = xa + 1.5 + R.random() * Math.max(0.5, w - 4);
      if (S.ok(x + 1, fence + 1.2, 2.6, 1.6, 0)) {
        S.take(x + 1, fence + 1.2, 2.6, 1.6);
        sc.put(row, 'p:dirt', local(M, SL, x + 1, 0.006, fence + 1.2, 0, 1.6, 1, 0.9), { small: true });
        if (R.random() < 0.7) sc.put(row, 'p:tufts', local(M, SL, x + 1, 0, fence + 1.2, R.random() * 6, 0.6, 0.7, 0.45), { small: true });
      }
    }
    if (R.random() < 0.3 && sc.models.has('prop_clothesline')) {
      const x = xa + 2 + R.random() * Math.max(0.5, w - 4);
      const z = (back + fence) / 2;
      if (S.ok(x, z, 3.2, 0.6, 2.2)) {
        S.take(x, z, 3.2, 0.6);
        sc.model(row, 'prop_clothesline', local(M, SL, x, 0, z, (R.random() - 0.5) * 0.3), { small: true, paint: { A: pc(pick(['cloth.white', 'cloth.teal', 'cloth.pink', 'cloth.yellow', 'cloth.denim'], R.random())) } });
      }
    }
  }
  // a shed in a back corner (garden households have their own)
  if (!city && wall > fence + 4.2 && xb - xa > 7 && (hh.out === 'shed' || R.random() < 0.4)) {
    const x = R.random() < 0.5 ? xa + 2 + R.random() * 1.5 : xb - 2 - R.random() * 1.5;
    const paint = { A: pc(pick(['siding.barn', 'siding.sage', 'siding.chalk', 'siding.greige', 'siding.olive', 'siding.khaki'], R.random())), C: pc(pick(['roof.charcoal', 'roof.brown', 'roof.galvanised', 'roof.asphalt'], R.random())) };
    if (S.ok(x, fence + 1.8, 3.1, 2.9, 2.8)) {
      S.take(x, fence + 1.8, 3.1, 2.9);
      if (sc.models.has('prop_shed_a')) sc.model(row, 'prop_shed_a', local(M, SL, x, 0, fence + 1.8, (R.random() - 0.5) * 0.15), { paint, small: true });
      else sc.put(row, `p:shed_${'abc'[R.int(3)]}`, local(M, SL, x, 0, fence + 1.7, 0), { small: true });
    }
  }
  // back-yard trees (between this street and the next), mixed species
  const n = Math.max(1, Math.round((xb - xa) / 9)) + (R.random() < 0.5 ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const x = xa + 1 + R.random() * Math.max(0.5, xb - xa - 2);
    const z = wall > fence + 5 && R.random() < 0.4 ? fence + 3.5 - R.random() * 2 : fence - 2 - R.random() * 4;
    if (z > fence && !S.ok(x, z, 1.2, 1.2, 0)) continue;
    sc._tree(ctx, x, z, { dist: 45, scale: 0.9 + R.random() * 0.4, kind: treeFor(hh, R.random(), 'back') });
  }
}

// ---------------------------------------------------------------- end walls

function endWall(sc, ctx, S, nearFoot, dir, yardW, L, box) {
  const { row, SL, R } = ctx;
  const M = sc._m[1];
  const t = R.random();
  const depthMid = (box.minZ + box.maxZ) / 2 - L.setback;
  const wall = dir > 0 ? (L.mir > 0 ? box.hiMaxX : -box.hiMinX) : L.mir > 0 ? box.hiMinX : -box.hiMaxX;
  if (t < 0.45 && Number.isFinite(wall)) {
    // a painted sign on the end wall, high up (flush with the upper wall)
    const y = Math.min(Math.max(3.4, (box.h ?? 8) * 0.42), 7);
    sc.put(row, `p:ghost_sign_${R.int(3)}`, local(M, SL, wall + dir * 0.04, y, depthMid + 1, dir > 0 ? Math.PI / 2 : -Math.PI / 2), { small: true });
  } else if (t < 0.8 && yardW > 2.2) {
    // a tall narrow tree against it
    const x = nearFoot + dir * Math.min(yardW - 1, 1.6);
    sc._tree(ctx, x, depthMid + 2, { kind: R.random() < 0.5 ? 'tree_cypress_a' : 'tree_birch_a', scale: 0.85 + R.random() * 0.2 });
  } else {
    // ivy-dark tall hedge along the end
    for (let z = -L.setback - 3; z > -L.setback - 11; z -= 2) sc.model(row, 'prop_hedge_tall_2m', local(M, SL, nearFoot + dir * 0.8, 0, z, Math.PI / 2), { small: true });
  }
  void S;
}
