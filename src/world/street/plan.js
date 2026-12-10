// The street plan: pure data, deterministic from the level seed, computed on
// demand as the rider streams forward, so the ground (built per shift), the
// lots, the scenery and the trains all read the same plan.
//
// Two layers:
//  - ROWS: 15 m buckets along the street (row i centred at FIRST_ROW_Z - i·SEGMENT).
//    A row carries the street's structure: a cross street (`cross`: null |
//    'both' | -1 | 1), the rail corridor (`rail`), its block and district. Rows
//    are also the streaming unit (Lots spawns and culls row by row).
//  - FRONTAGE: each side of the street is planned on its own as a run of
//    parcels of varying width — houses with side yards and driveways of
//    different widths, small or deep setbacks, two-unit blocks, the occasional
//    alley, pocket park or empty lot — that never crosses a cross street or the
//    rail corridor. The two sides share nothing but those, so they never mirror
//    each other's rhythm. A parcel is realised with the row its middle lies in.
//
// row    = { index, z, cross, rail, block, district, parcels: { '-1': [], '1': [] } }
// parcel = { kind: 'building' | 'park' | 'empty' | 'alley' | 'yard', side, z0, z1  (near/far edge, z0 > z1),
//            seed, corner, district,
//            building only: model, span, mirror, scheme, roof, setback, yaw, deep (front landing),
//                           originZ, depth, units: [unit] }
// unit   = { set: 0 | 1, porchZ, mailboxZ, driveZ, order }   one per entrance (two on a two-unit block)
//
// Order targets: along one side the gap between consecutive porches is kept
// >= MIN_GAP and steered toward SEGMENT on average (a running "debt" pulls
// the next gap back toward 15 m after a park, an alley or a cross street).
// Deep-set houses carry their target on a front landing at the lot line, so
// every target stays inside the throw's reach.
import { Rng } from '../../core/Rng.js';
import { VEHICLES } from '../../data/vehicles.js';
import { FIRST_ROW_Z, SEGMENT, Z_SCALE } from '../layout.js';

// Paint that suits each model (siding A, trim B) and its roofs. Anything a
// model's catalogue wants but does not list here falls back to its default.
const S = (a, b) => [`siding.${a}`, `trim.${b}`];
export const STYLES = {
  house_craftsman_a: { schemes: [S('sage', 'white'), S('butter', 'white'), S('teal', 'cream'), S('mustard', 'forest'), S('barn', 'cream'), S('coral', 'white')], roofs: ['brown', 'charcoal', 'moss'] },
  house_craftsman_b: { schemes: [S('butter', 'white'), S('sage', 'cream'), S('sky', 'white'), S('barn', 'cream'), S('mint', 'forest'), S('cream', 'forest')], roofs: ['brown', 'charcoal', 'moss'] },
  house_cottage_a: { schemes: [S('cream', 'forest'), S('butter', 'white'), S('mint', 'white'), S('lavender', 'cream'), S('coral', 'white'), S('sky', 'white')], roofs: ['terracotta', 'brown', 'moss', 'slate'] },
  house_ranch_a: { schemes: [S('sky', 'white'), S('cream', 'navy'), S('sage', 'white'), S('butter', 'white'), S('mint', 'white'), S('coral', 'cream')], roofs: ['charcoal', 'brown', 'slate'] },
  house_victorian_a: { schemes: [S('lavender', 'cream'), S('teal', 'cream'), S('mustard', 'forest'), S('coral', 'cream'), S('sage', 'cream'), S('sky', 'white')], roofs: ['slate', 'charcoal', 'terracotta'] },
  house_victorian_b: { schemes: [S('teal', 'cream'), S('coral', 'cream'), S('lavender', 'white'), S('mustard', 'cream'), S('barn', 'cream'), S('mint', 'white')], roofs: ['charcoal', 'slate', 'brown'] },
  house_foursquare_a: { schemes: [S('coral', 'white'), S('sage', 'white'), S('butter', 'forest'), S('sky', 'navy'), S('cream', 'forest'), S('teal', 'cream')], roofs: ['moss', 'charcoal', 'brown'] },
  house_colonial_a: { schemes: [S('cream', 'navy'), S('butter', 'forest'), S('sage', 'forest'), S('sky', 'navy'), S('barn', 'navy'), S('mint', 'forest')], roofs: ['charcoal', 'slate', 'brown'] },
  house_tudor_a: { schemes: [S('cream', 'forest'), S('butter', 'forest'), S('cream', 'navy'), S('sage', 'forest')], roofs: ['brown', 'charcoal', 'slate'] },
  house_modern_a: { schemes: [S('sky', 'white'), S('cream', 'white'), S('sage', 'white'), S('teal', 'white'), S('mustard', 'white')], roofs: ['charcoal'] },
  house_splitlevel_a: { schemes: [S('sage', 'white'), S('butter', 'white'), S('sky', 'white'), S('cream', 'forest'), S('mint', 'white'), S('coral', 'white')], roofs: ['moss', 'charcoal', 'brown'] },
  house_duplex_a: { schemes: [S('mustard', 'white'), S('sage', 'white'), S('sky', 'white'), S('cream', 'navy'), S('lavender', 'white')], roofs: ['slate', 'charcoal', 'brown'] },
  apt_walkup_a: { schemes: [S('cream', 'white'), S('butter', 'white'), S('sage', 'white'), S('sky', 'white'), S('teal', 'cream')], roofs: ['charcoal'] },
  apt_garden_a: { schemes: [S('butter', 'white'), S('cream', 'forest'), S('sage', 'white'), S('sky', 'white'), S('coral', 'white')], roofs: ['charcoal', 'slate', 'brown'] },
  house_rowhouse_a: { schemes: [S('coral', 'cream'), S('sage', 'cream'), S('butter', 'white'), S('teal', 'cream'), S('lavender', 'white'), S('sky', 'white')], roofs: ['slate', 'charcoal'] },
  far_house_a: { schemes: [S('cream', 'white'), S('sky', 'white'), S('butter', 'white'), S('sage', 'white'), S('coral', 'white')], roofs: ['brown', 'charcoal', 'slate', 'terracotta'] },
  far_house_b: { schemes: [S('mint', 'white'), S('lavender', 'white'), S('cream', 'white'), S('teal', 'white'), S('mustard', 'white')], roofs: ['slate', 'charcoal', 'brown'] },
  far_apt_a: { schemes: [S('barn', 'white'), S('cream', 'white'), S('butter', 'white'), S('sky', 'white')], roofs: ['charcoal'] },
};

// Neighbourhood character for a block: relative weights per model. A block
// keeps one character on both sides, the next block changes it.
export const DISTRICTS = {
  bungalow: { house_craftsman_a: 4, house_craftsman_b: 4, house_cottage_a: 3.5, house_ranch_a: 1, house_tudor_a: 2, house_foursquare_a: 1, house_duplex_a: 0.6, house_victorian_b: 0.6 },
  victorian: { house_victorian_a: 4, house_victorian_b: 4, house_foursquare_a: 3, house_colonial_a: 2, house_tudor_a: 1, house_rowhouse_a: 1.2, house_duplex_a: 1, house_craftsman_b: 1 },
  postwar: { house_ranch_a: 4, house_splitlevel_a: 4, house_modern_a: 2, house_colonial_a: 2, house_cottage_a: 1.5, house_duplex_a: 1, house_craftsman_a: 0.8 },
  urban: { apt_walkup_a: 2.5, apt_garden_a: 1.5, house_rowhouse_a: 2.5, house_duplex_a: 2.5, house_foursquare_a: 1.5, house_victorian_b: 1.5, house_modern_a: 1.2, house_craftsman_b: 0.6 },
  garden: { apt_garden_a: 2.5, house_modern_a: 2.5, house_duplex_a: 1.5, house_cottage_a: 2, house_splitlevel_a: 1.2, house_tudor_a: 1.2, house_craftsman_a: 1 },
  eclectic: { house_tudor_a: 3, house_modern_a: 2.5, house_foursquare_a: 2, house_craftsman_b: 2, house_victorian_a: 1.5, house_cottage_a: 1.5, house_colonial_a: 1, house_rowhouse_a: 0.8 },
};

// How each district lays out its lots.
//   yard   side yard before each building (m)        deep  share of houses set back behind a front landing
//   set    deep setback range (m)                    park / empty / alley: chance of that gap before a building
//   fence  chance a deep house's front landing stands in a picket fence (else a hedge)
export const CHARACTER = {
  bungalow: { yard: [1.2, 3.6], deep: 0.3, set: [2.8, 5.0], park: 0.035, empty: 0.025, alley: 0.03, fence: 0.75 },
  victorian: { yard: [0.9, 2.8], deep: 0.45, set: [3.2, 5.8], park: 0.035, empty: 0.02, alley: 0.05, fence: 0.8 },
  postwar: { yard: [1.8, 4.6], deep: 0.55, set: [3.4, 6.2], park: 0.03, empty: 0.035, alley: 0.0, fence: 0.3 },
  urban: { yard: [0.35, 1.4], deep: 0.12, set: [2.4, 3.6], park: 0.05, empty: 0.03, alley: 0.08, fence: 0.5 },
  garden: { yard: [1.4, 3.8], deep: 0.45, set: [3.0, 5.6], park: 0.06, empty: 0.02, alley: 0.02, fence: 0.4 },
  eclectic: { yard: [0.8, 4.0], deep: 0.35, set: [2.8, 5.6], park: 0.04, empty: 0.035, alley: 0.04, fence: 0.6 },
};
const DISTRICT_ORDER = Object.keys(DISTRICTS);
// The grandest buildings like the corners.
const CORNER = { house_victorian_a: 3, house_foursquare_a: 2, house_colonial_a: 2, apt_walkup_a: 2, house_victorian_b: 1.5, house_tudor_a: 1.5 };

// Each level opens on its own kind of street (by mood preset, one per level),
// so the first 100 m of every level are recognisably different: L1 bungalows
// behind picket fences, L2 a city block, L3 painted ladies, L4 ranch houses on
// big lawns, L5 garden apartments and modern houses, L6 a mixed bag.
const OPENING = { golden_morning: 'bungalow', noon: 'urban', sunset: 'victorian', overcast_rain: 'postwar', night: 'garden', bizarro_dusk: 'eclectic' };

const BLOCK_MIN = 6;
const BLOCK_MAX = 9;
const FIRST_CROSS = 5; // no intersection right at the start line
const RAIL_FIRST = 8; // first rail corridor no earlier than this row
const RAIL_EVERY = [6, 9]; // rows between rail corridors
const RAIL_CROSS_ROWS = 3; // a rail corridor and a cross street are at least this many rows apart

export const CROSS_HALF = 6.6; // buildings keep this far (z) from a cross street's centre line
export const RAIL_HALF = 5.2; // the rail corridor: nothing built within this of the tracks
const MIN_GAP = 12.1; // order targets along one side are never closer than 12 m
const MAX_WANT = 18.5;
const YARD_MIN = 0.5; // the narrowest side yard between two buildings
const DRIVE_CLEAR = 1.45; // driveway half-width kept clear of the neighbour
export const LANDING_Z = -0.85; // a front landing's target: this far inside the lot line (slot-local z)
export const LANDING_Y = 0.3; // ... and this high
const SHALLOW_REACH = 1.25; // a lot-line porch target sits at most this far inside the lot line
const DEEP_MAX_BACK = 17.5; // a deep-set house's back wall stays in front of this (the back fence follows it)
const FIRST_ORDER_T = 6.5; // s at the fastest bike's cruise: the intro card (6 s of riding) is gone first
const CROSS_T = 1.2; // s: switching sides between two customers needs this long at the level's top base speed
const AHEAD = 50; // plan the frontage this far past a row before handing it out

const fastest = Math.max(...VEHICLES.map((v) => v.speed));
/** The level's top base riding speed (m/s; the fastest vehicle, no boost). */
export function topSpeed(level = {}) {
  return (3.2 + fastest * 0.75) * (level.speedScale ?? 1) * Z_SCALE;
}

export function seedFor(level = {}) {
  const s = `${level.name ?? ''}|${level.preset ?? ''}|${level.target ?? ''}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Plan {
  /**
   * models: loaded building names; info(name) -> { span, box, anchors } (Scenery's model record);
   * deliverSide: 1 | -1 | null (both); level: the level record (preset, speedScale, trains);
   * customersOnly: on two-sided streets only a reachable subset of houses are orders.
   */
  constructor({ seed = 1, models = [], info = () => null, deliverSide = null, level = {}, customersOnly = false } = {}) {
    this.seed = seed >>> 0;
    this.rng = new Rng(this.seed);
    this.models = models.filter((m) => info(m)?.box);
    this.info = info;
    this.deliverSide = deliverSide;
    this.trains = !!level.trains;
    this.customersOnly = !!customersOnly && deliverSide == null;
    const v = topSpeed(level);
    this.firstOrderZ = -FIRST_ORDER_T * v;
    this.crossGap = Math.max(MIN_GAP, CROSS_T * v);
    this.rows = [];
    this._nextCross = FIRST_CROSS + this.rng.int(3);
    this._lastCross = -99;
    this._nextRail = RAIL_FIRST + this.rng.int(3);
    this._lastRail = -99;
    this._block = 0;
    this._district = OPENING[level.preset] ?? DISTRICT_ORDER[this.rng.int(DISTRICT_ORDER.length)];
    this._fr = {};
    for (const side of [-1, 1]) {
      this._fr[side] = { side, c: FIRST_ROW_Z + SEGMENT * 2.3, lastPorch: null, debt: 0, recent: [], sinceGap: 3, parcels: [], rng: new Rng((this.seed ^ (side > 0 ? 0x68e31da4 : 0x1b56c4e9)) >>> 0) };
    }
    this._pending = []; // porches whose order flag is not decided yet
    // The narrowest frontage a building needs (to tell a usable strip from waste).
    const singles = this.models.filter((m) => (info(m).span ?? 1) === 1).map(info);
    this._minWidth = Math.min(...singles.map((I) => I.box.maxX - I.box.minX)) + YARD_MIN + 0.8;
    // ... and the shortest a target can be from its building's far side
    this._minEdge = Math.min(...singles.map((I) => Math.min(I.anchors.porch.x - I.box.minX, I.box.maxX - I.anchors.porch.x))) + 0.5;
    this._sel = { side: this.rng.random() < 0.5 ? -1 : 1, run: 0, left: 3 + this.rng.int(5), lastZ: null };
  }

  isDeliverable(side) {
    return this.deliverSide == null || side === this.deliverSide;
  }

  /** Row `i` (0 = the first row at FIRST_ROW_Z) with its parcels, planned on demand. */
  row(i) {
    const r = this._meta(i);
    if (!r.ready) {
      const zTo = r.z - SEGMENT / 2 - AHEAD;
      this._frontage(zTo);
      this._select(Math.max(this._fr[-1].c, this._fr[1].c));
      for (let j = i; j >= 0 && !this.rows[j].ready; j--) this.rows[j].ready = true;
    }
    return r;
  }

  /** Index of the row at world z (rounded to the nearest row). */
  indexAt(z) {
    return Math.max(0, Math.round((FIRST_ROW_Z - z) / SEGMENT));
  }

  /** Cross streets whose centre lies in [zFar, zNear]: [{ z, sides: [-1, 1] | [s] }]. */
  crossings(zNear, zFar) {
    const out = [];
    const last = this.indexAt(zFar) + 1;
    for (let i = this.indexAt(zNear); i <= last; i++) {
      const r = this._meta(i);
      if (r.cross && r.z <= zNear && r.z >= zFar) out.push({ z: r.z, sides: r.cross === 'both' ? [-1, 1] : [r.cross] });
    }
    return out;
  }

  /** Rail corridors whose tracks lie in [zFar, zNear]: [{ z }], nearest first. */
  rails(zNear, zFar) {
    const out = [];
    if (!this.trains) return out;
    const last = this.indexAt(zFar) + 1;
    for (let i = this.indexAt(zNear); i <= last; i++) {
      const r = this._meta(i);
      if (r.rail && r.z <= zNear && r.z >= zFar) out.push({ z: r.z, index: i });
    }
    return out;
  }

  /** Parcels on `side` overlapping world z in [zFar, zNear] (planned so far + up to zFar). */
  parcelsIn(side, zNear, zFar) {
    this.row(this.indexAt(zFar));
    const out = [];
    for (const p of this._fr[side].parcels) if (p.z1 <= zNear && p.z0 >= zFar) out.push(p);
    return out;
  }

  // ------------------------------------------------------------------ rows

  _meta(i) {
    while (this.rows.length <= i) this._planRow(this.rows.length);
    return this.rows[i];
  }

  _planRow(i) {
    const z = FIRST_ROW_Z - i * SEGMENT;
    const r = this.rng;
    const row = { index: i, z, cross: null, rail: false, block: this._block, district: this._district, parcels: { '-1': [], 1: [] }, ready: false };
    // A cross street every 6-9 rows (two-sided streets: 8-11, +2 with a
    // railway). One-sided streets get a T on the side nobody delivers to, so
    // the deliverable side keeps its unbroken run of houses.
    if (i >= this._nextCross && i - this._lastRail >= RAIL_CROSS_ROWS) {
      // Two-sided streets: a crossroads, or a T on either side (so the two
      // sides do not break in the same places).
      if (this.deliverSide != null) row.cross = -this.deliverSide;
      else row.cross = r.random() < 0.55 ? 'both' : r.random() < 0.5 ? -1 : 1;
      this._lastCross = i;
      // (longer blocks on two-sided streets, longer still where the railway also cuts through)
      this._nextCross = i + 1 + BLOCK_MIN + r.int(BLOCK_MAX - BLOCK_MIN + 1) + (this.deliverSide == null ? 2 : 0) + (this.trains ? 2 : 0);
      this._block++;
      const others = DISTRICT_ORDER.filter((d) => d !== this._district);
      this._district = others[r.int(others.length)];
    } else if (this.trains && i >= this._nextRail && i - this._lastCross >= RAIL_CROSS_ROWS && this._nextCross - i >= RAIL_CROSS_ROWS) {
      // The railway: its own corridor, never within two rows of a cross street.
      row.rail = true;
      this._lastRail = i;
      this._nextRail = i + RAIL_EVERY[0] + r.int(RAIL_EVERY[1] - RAIL_EVERY[0] + 1);
    }
    this.rows.push(row);
  }

  /** The next blocked stretch on `side` at or beyond world z `c`: { near, far } (near > far), or null within `look`. */
  _blocker(side, c, look = 60) {
    for (let i = Math.max(0, this.indexAt(c) - 1); ; i++) {
      const r = this._meta(i);
      if (r.z - SEGMENT / 2 > c) continue;
      if (r.z + SEGMENT / 2 < c - look) return null;
      const h = r.rail ? RAIL_HALF : r.cross === 'both' || r.cross === side ? CROSS_HALF : 0;
      if (h && r.z - h < c) return { near: r.z + h, far: r.z - h, row: r };
    }
  }

  // ------------------------------------------------------------- frontage

  // Plan both sides until both cursors are past zTo, always advancing the
  // side that is further behind, so each building sees what stands across.
  _frontage(zTo) {
    const A = this._fr[-1];
    const B = this._fr[1];
    while (A.c > zTo || B.c > zTo) this._step(A.c >= B.c ? A : B);
  }

  _districtAt(z) {
    return this._meta(this.indexAt(z)).district;
  }

  _push(S, p) {
    p.side = S.side;
    S.parcels.push(p);
    const mid = (p.z0 + p.z1) / 2;
    this._meta(this.indexAt(mid)).parcels[S.side].push(p);
    S.c = p.z1;
    // forget parcels long behind (the frontage lookups only look back ~40 m)
    if (S.parcels.length > 64) S.parcels.splice(0, S.parcels.length - 48);
  }

  _step(S) {
    const r = S.rng;
    const side = S.side;
    const deliverable = this.isDeliverable(side);
    const blk = this._blocker(side, S.c);
    // At a blocker: what is left in front of it becomes a corner garden.
    if (blk && blk.near >= S.c - 0.01) {
      S.c = blk.far;
      S.afterBlocker = true;
      return;
    }
    const room = blk ? S.c - blk.near : Infinity;
    const district = this._districtAt(S.c);
    const ch = CHARACTER[district];
    // A gap before the next building: an alley, a pocket park or an empty lot.
    // Delivery sides only when they are not behind on their 15 m rhythm.
    const k = deliverable ? 1 : 2.2;
    const canGap = S.sinceGap >= 3 && (!deliverable || S.debt <= 3) && !S.afterBlocker;
    if (canGap) {
      const t = r.random();
      let kind = null;
      let w = 0;
      if (t < ch.park * k) [kind, w] = ['park', 10 + r.random() * 4];
      else if (t < (ch.park + ch.empty) * k) [kind, w] = ['empty', 9 + r.random() * 4];
      else if (t < (ch.park + ch.empty + ch.alley) * k) [kind, w] = ['alley', 3.6 + r.random() * 1.4];
      if (kind && room >= w + 9) {
        this._push(S, { kind, z0: S.c, z1: S.c - w, seed: r.int(1e9), district, corner: false });
        S.sinceGap = 0;
        return;
      }
    }
    const b = this._building(S, blk, room, district, ch, deliverable);
    if (!b) {
      // Nothing fits before the blocker: a side garden up to it.
      this._push(S, { kind: 'yard', z0: S.c, z1: blk ? blk.near : S.c - 6, seed: r.int(1e9), district, corner: true });
      return;
    }
    this._push(S, b);
    S.sinceGap++;
    S.afterBlocker = false;
  }

  // Where model `m` (mirrored or not) would stand if placed next: its origin
  // and the gap to the previous order target, or null if it does not fit.
  _fit(S, m, mir, blk, yard, want) {
    const I = this.info(m);
    const side = S.side;
    const box = I.box;
    let lo = mir > 0 ? box.minX : -box.maxX;
    let hi = mir > 0 ? box.maxX : -box.minX;
    const span = I.span ?? 1;
    for (const k of span === 2 ? ['driveway', 'driveway_2'] : ['driveway']) {
      const a = I.anchors[k];
      if (!a) continue;
      lo = Math.min(lo, a.x * mir - DRIVE_CLEAR);
      hi = Math.max(hi, a.x * mir + DRIVE_CLEAR);
    }
    const nearOff = Math.max(side * lo, side * hi);
    const farOff = Math.min(side * lo, side * hi);
    const offs = [];
    for (const k of span === 2 ? ['porch', 'porch_2'] : ['porch']) if (I.anchors[k]) offs.push(side * I.anchors[k].x * mir);
    if (!offs.length) return null;
    const off0 = Math.max(...offs); // the entrance met first
    // Origins from the furthest allowed (just short of the blocker) to the
    // nearest (a side yard from the previous building, MIN_GAP from its target).
    let hiO = S.c - YARD_MIN - nearOff;
    const loO = blk ? blk.near + 0.4 - farOff : -Infinity;
    let O = S.c - yard - nearOff;
    if (S.lastPorch != null && this.isDeliverable(side)) {
      hiO = Math.min(hiO, S.lastPorch - MIN_GAP - off0);
      if (want) O = Math.max(S.lastPorch - want - off0, S.c - YARD_MIN - nearOff - 9);
    }
    if (hiO < loO) return null;
    const deliv = this.isDeliverable(side);
    // Score a placement: off the wanted rhythm, plus any strip left before
    // the blocker too short for another building (wasted frontage).
    const score = (o) => {
      const d = S.lastPorch != null ? S.lastPorch - (o + off0) : null;
      const left = blk ? o + farOff - (blk.near + 0.4) : Infinity;
      // room for one more building there, its target MIN_GAP on from this one?
      const usable = !blk || (left >= this._minWidth && (!deliv || o + off0 - MIN_GAP - this._minEdge >= blk.near + 0.4));
      const waste = usable ? 0 : left;
      return { O: o, d, cost: (want != null && d != null ? Math.abs(d - want) : 0) + waste * 0.8 };
    };
    let best = score(clamp(O, loO, hiO));
    if (blk) for (const o of [hiO, loO]) {
      const c = score(o);
      if (c.cost < best.cost - 0.01) best = c;
    }
    return { O: best.O, nearOff, farOff, d: best.d, cost: best.cost, offs, span };
  }

  _building(S, blk, room, district, ch, deliverable) {
    const r = S.rng;
    const side = S.side;
    const corner = !!S.afterBlocker || (blk && room < 26);
    // (before the first order the street keeps its district's own rhythm)
    const want = deliverable && S.lastPorch != null && S.c < this.firstOrderZ + 30 ? clamp(15 - 1.0 * S.debt + (r.random() + r.random() - 1) * 2.4, MIN_GAP, MAX_WANT) : null;
    const yard = deliverable ? YARD_MIN + (S.debt > 2 ? 0 : r.random() * (ch.yard[1] - YARD_MIN) * 0.8) : ch.yard[0] + r.random() * (ch.yard[1] - ch.yard[0]) * 1.4;
    // No model within sight of itself: not among the last four on this side,
    // nor across the street within two rows.
    const exclude = new Set(S.recent.slice(-4));
    const other = this._fr[-side];
    for (const p of other.parcels) if (p.model && p.z1 < S.c + 32 && p.z0 > S.c - 60) exclude.add(p.model);
    let table = DISTRICTS[district];
    if (corner && r.random() < 0.6) table = { ...table, ...CORNER };
    const tryTable = (tbl, ex) => {
      const cands = [];
      let total = 0;
      for (const [m, w0] of Object.entries(tbl)) {
        if (!this.info(m)?.box || ex.has(m)) continue;
        for (const mir of [1, -1]) {
          const f = this._fit(S, m, mir, blk, yard, want);
          if (!f) continue;
          // Prefer buildings that keep the targets on rhythm.
          const miss = f.cost;
          const w = w0 * (Math.exp(-miss / 1.1) + 1e-6);
          if (!(w > 0)) continue;
          cands.push({ m, mir, f, w });
          total += w;
        }
      }
      if (!total) return null;
      let t = r.random() * total;
      for (const c of cands) if ((t -= c.w) <= 0) return c;
      return cands[cands.length - 1];
    };
    const anyTable = Object.fromEntries(this.models.map((m) => [m, 0.4]));
    const pick = tryTable(table, exclude) ?? tryTable(anyTable, exclude) ?? tryTable(anyTable, new Set(S.recent.slice(-1)));
    if (!pick) return null;
    const { m, mir, f } = pick;
    const I = this.info(m);
    S.recent.push(m);
    if (S.recent.length > 6) S.recent.shift();
    const style = STYLES[m] ?? { schemes: [['siding.sage', 'trim.white']], roofs: ['brown'] };
    const depth = -I.box.minZ;
    // Setback: most houses sit at the lot line, some a little behind it
    // (inside the throw's reach: lane position matters), some well back
    // behind a front landing that carries the order target.
    let setback;
    let deep = false;
    const deepShare = ch.deep + (deliverable ? 0 : 0.15);
    const deepMax = Math.min(deliverable ? ch.set[1] : ch.set[1] + 2.5, DEEP_MAX_BACK - depth);
    if (r.random() < deepShare && deepMax >= ch.set[0]) {
      deep = true;
      setback = ch.set[0] + r.random() * (deepMax - ch.set[0]);
    } else {
      let room = 1.0;
      for (const k of f.span === 2 ? ['porch', 'porch_2'] : ['porch']) if (I.anchors[k]) room = Math.min(room, SHALLOW_REACH + I.anchors[k].z);
      setback = Math.max(0, room) * r.random();
    }
    const yaw = f.span === 2 ? 0 : (r.random() * 2 - 1) * (deep ? 0.03 : 0.015);
    const O = f.O;
    const units = [];
    const sets = f.span === 2 ? [0, 1] : [0];
    const A = ['porch', 'porch_2'];
    const MB = ['mailbox', 'mailbox_2'];
    const DR = ['driveway', 'driveway_2'];
    const wz = (a) => (a ? O + side * (a.x * mir * Math.cos(yaw) + a.z * Math.sin(yaw)) : null);
    for (const k of sets) {
      const a = I.anchors[A[k]];
      if (!a) continue;
      const mb = I.anchors[MB[k]];
      units.push({ set: k, porchZ: wz(a), mailboxZ: mb ? O + side * mb.x * mir : null, driveZ: I.anchors[DR[k]] ? O + side * I.anchors[DR[k]].x * mir : null, order: false });
    }
    units.sort((a, b) => b.porchZ - a.porchZ);
    if (deliverable) {
      for (const u of units) {
        if (S.lastPorch != null && u.porchZ < this.firstOrderZ + 15) S.debt += S.lastPorch - u.porchZ - SEGMENT;
        S.lastPorch = u.porchZ;
        this._pending.push({ u, side });
      }
    }
    return {
      kind: 'building',
      model: m,
      span: f.span,
      mirror: mir < 0,
      scheme: style.schemes[r.int(style.schemes.length)],
      roof: `roof.${style.roofs[r.int(style.roofs.length)]}`,
      setback,
      deep,
      fence: r.random() < ch.fence,
      yaw,
      originZ: O,
      depth,
      z0: S.c,
      z1: O + f.farOff,
      units,
      seed: r.int(1e9),
      deliverable,
      district,
      corner,
    };
  }

  // ------------------------------------------------------------- customers

  // Decide which porches are orders, in street order. Nothing before the
  // player can act (firstOrderZ). With customersOnly on a two-sided street,
  // the next customer is the nearest porch one rider can still make: on the
  // same side at least MIN_GAP on, on the other side at least crossGap on
  // (time to cross the road). Staying on a side is preferred for a run, then
  // the street swaps sides. Everything in between is a neighbour, not an order.
  // Porches are decided only once LOOK metres beyond them are final (zLimit).
  _select(zLimit) {
    const s = this._sel;
    if (!this.customersOnly) {
      this._pending = this._pending.filter((p) => {
        if (p.u.porchZ < zLimit) return true;
        p.u.order = p.u.porchZ <= this.firstOrderZ;
        return false;
      });
      return;
    }
    const P = this._pending.sort((a, b) => b.u.porchZ - a.u.porchZ);
    const fin = (p) => p && p.u.porchZ >= zLimit; // nothing nearer can still turn up
    for (;;) {
      const from = s.lastZ ?? this.firstOrderZ + this.crossGap;
      let same = null;
      let other = null;
      for (const p of P) {
        const z = p.u.porchZ;
        if (z > this.firstOrderZ) continue;
        if (p.side === s.side && !same && from - z >= (s.lastZ == null ? this.crossGap : MIN_GAP - 0.15)) same = p;
        if (p.side !== s.side && !other && from - z >= this.crossGap) other = p;
        if (same && other) break;
      }
      const A = fin(same) ? same : null;
      const B = fin(other) ? other : null;
      if (!A && !B) break;
      if (A && !B && A.u.porchZ - 10 < zLimit) break;
      if (B && !A && B.u.porchZ - 6 < zLimit) break;
      // stay on this side unless the other is clearly sooner, or the run is long
      const swap = !A || (B && ((s.run >= s.left && B.u.porchZ > A.u.porchZ - 4) || A.u.porchZ < from - 2 * SEGMENT));
      const pick = swap ? B : A;
      pick.u.order = true;
      if (pick.side !== s.side) {
        s.side = pick.side;
        s.run = 0;
        s.left = 5 + this.rng.int(5);
      }
      s.run++;
      s.lastZ = pick.u.porchZ;
    }
    // Everything at or before the last customer is decided (neighbours stay order: false).
    const z = s.lastZ ?? this.firstOrderZ + 1e-3;
    this._pending = P.filter((p) => p.u.porchZ < z);
  }
}
