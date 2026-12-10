// The street plan: which building stands in which 15 m slot, in which paint,
// mirrored or not, how far back, and where the cross streets are. Pure data,
// deterministic from the level seed and computed row by row on demand, so the
// ground (built once per shift) and the streaming lots read the same plan.
//
// row = { index, z, cross: null | 'both' | -1 | 1,  block, district,
//         sides: { '-1': slot, '1': slot } }
// slot = { kind: 'building' | 'cont' | 'park' | 'empty' | 'cross', model, mirror,
//          scheme: [A, B], roof, setback, jitter, yaw, seed, deliverable,
//          corner: bool }   ('cont' = second slot of a two-slot building)
import { Rng } from '../../core/Rng.js';
import { FIRST_ROW_Z, SEGMENT } from '../layout.js';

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
  bungalow: { house_craftsman_a: 4, house_craftsman_b: 4, house_cottage_a: 3, house_ranch_a: 1, house_tudor_a: 2, house_foursquare_a: 1, house_duplex_a: 0.6, house_victorian_b: 0.5 },
  victorian: { house_victorian_a: 4, house_victorian_b: 4, house_foursquare_a: 3, house_colonial_a: 2, house_tudor_a: 1, house_rowhouse_a: 1.2, house_duplex_a: 1, house_craftsman_b: 1 },
  postwar: { house_ranch_a: 4, house_splitlevel_a: 4, house_modern_a: 2, house_colonial_a: 2, house_cottage_a: 1.5, house_duplex_a: 1, house_craftsman_a: 0.6 },
  urban: { apt_walkup_a: 2.5, apt_garden_a: 2, house_rowhouse_a: 2.5, house_duplex_a: 2.5, house_foursquare_a: 1.5, house_victorian_b: 1.5, house_modern_a: 1.2, house_craftsman_b: 0.6 },
};
const DISTRICT_ORDER = ['bungalow', 'victorian', 'postwar', 'urban'];
// The grandest buildings like the corners.
const CORNER = { house_victorian_a: 3, house_foursquare_a: 2, house_colonial_a: 2, apt_walkup_a: 2, house_victorian_b: 1.5, house_tudor_a: 1.5 };

const BLOCK_MIN = 6;
const BLOCK_MAX = 9;
const FIRST_CROSS = 5; // no intersection right at the start line

// Which of a level's candidate streets it gets (by mood preset, one per
// level). The autopilot's pace swings +-15 s between equally plausible
// streets (crate timing, which porch it lines up for), so each level uses a
// street measured not to be slower than the pre-R2 street
// (scripts/smoke.mjs, chase, seeds 1-4).
const STREET_PICK = { golden_morning: 2, noon: 5, sunset: 3, overcast_rain: 5, night: 2, bizarro_dusk: 6 };

export function seedFor(level = {}) {
  const s = `${level.name ?? ''}|${level.preset ?? ''}|${level.target ?? ''}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) + (STREET_PICK[level.preset] ?? 0)) >>> 0;
}

export class Plan {
  /**
   * models: loaded building names; lotsOf(name) -> 1 | 2;
   * deliverSide: 1 | -1 | null (both).
   */
  constructor({ seed = 1, models = [], lotsOf = () => 1, deliverSide = null } = {}) {
    this.rng = new Rng(seed);
    this.models = new Set(models);
    this.lotsOf = lotsOf;
    this.deliverSide = deliverSide;
    this.rows = [];
    this._nextCross = FIRST_CROSS + this.rng.int(3);
    this._block = 0;
    this._district = DISTRICT_ORDER[this.rng.int(DISTRICT_ORDER.length)];
    this._recent = { '-1': [], 1: [] };
  }

  isDeliverable(side) {
    return this.deliverSide == null || side === this.deliverSide;
  }

  /** Row `i` (0 = the first row at FIRST_ROW_Z), planned on demand. */
  row(i) {
    while (this.rows.length <= i) this._planRow(this.rows.length);
    return this.rows[i];
  }

  /** Index of the row at world z (rounded to the nearest slot). */
  indexAt(z) {
    return Math.max(0, Math.round((FIRST_ROW_Z - z) / SEGMENT));
  }

  /** Cross streets whose centre lies in [zFar, zNear]: [{ z, sides: [-1, 1] | [s] }]. */
  crossings(zNear, zFar) {
    const out = [];
    const last = this.indexAt(zFar) + 1;
    for (let i = this.indexAt(zNear); i <= last; i++) {
      const r = this.row(i);
      if (r.cross && r.z <= zNear && r.z >= zFar) out.push({ z: r.z, sides: r.cross === 'both' ? [-1, 1] : [r.cross] });
    }
    return out;
  }

  _weighted(table, exclude) {
    let total = 0;
    for (const [m, w] of Object.entries(table)) if (this.models.has(m) && !exclude.has(m)) total += w;
    if (total <= 0) return null;
    let t = this.rng.random() * total;
    for (const [m, w] of Object.entries(table)) {
      if (!this.models.has(m) || exclude.has(m)) continue;
      t -= w;
      if (t <= 0) return m;
    }
    return null;
  }

  _planRow(i) {
    const z = FIRST_ROW_Z - i * SEGMENT;
    const r = this.rng;
    const row = { index: i, z, cross: null, block: this._block, district: this._district, sides: {} };
    const prev = this.rows[i - 1];
    // A cross street every 6-9 rows. Both-sided streets get a full
    // intersection; one-sided ones a T on the side nobody delivers to, so
    // the deliverable side keeps its unbroken run of houses.
    const pendingCont = prev && (prev.sides[-1]?.kind === 'building' && prev.sides[-1].span === 2 && !prev.sides[-1].second)
      || (prev && prev.sides[1]?.kind === 'building' && prev.sides[1].span === 2 && !prev.sides[1].second);
    if (i >= this._nextCross && !pendingCont) {
      row.cross = this.deliverSide == null ? 'both' : -this.deliverSide;
      this._nextCross = i + 1 + BLOCK_MIN + r.int(BLOCK_MAX - BLOCK_MIN + 1) + (this.deliverSide == null ? 2 : 0);
      this._block++;
      const others = DISTRICT_ORDER.filter((d) => d !== this._district);
      this._district = others[r.int(others.length)];
    }
    const nextIsCross = i + 1 >= this._nextCross;
    for (const side of [-1, 1]) {
      if (row.cross === 'both' || row.cross === side) {
        row.sides[side] = { kind: 'cross', side, seed: r.int(1e9) };
        continue;
      }
      // Second half of a two-slot building planned on the previous row.
      const p = prev?.sides[side];
      if (p && p.kind === 'building' && p.span === 2 && !p.second) {
        row.sides[side] = { ...p, kind: 'cont', second: true, deliverable: this.isDeliverable(side) };
        continue;
      }
      row.sides[side] = this._planSlot(row, side, prev, nextIsCross);
    }
    this.rows.push(row);
  }

  _planSlot(row, side, prev, nextIsCross) {
    const r = this.rng;
    const deliverable = this.isDeliverable(side);
    const seed = r.int(1e9);
    const corner = !!(prev?.cross) || nextIsCross;
    // Not every slot on a side nobody delivers to is a house.
    if (!deliverable) {
      const t = r.random();
      if (t < 0.1 && row.index > 1) return { kind: 'park', side, seed, deliverable, corner };
      if (t < 0.16 && row.index > 1) return { kind: 'empty', side, seed, deliverable, corner };
    }
    const recent = this._recent[side];
    const exclude = new Set(recent.slice(-2));
    const across = row.sides[-side];
    if (across?.model) exclude.add(across.model);
    if (prev?.sides[-side]?.model) exclude.add(prev.sides[-side].model);
    // Two-slot buildings cannot straddle a cross street.
    const allowTwo = !nextIsCross;
    let table = DISTRICTS[row.district];
    if (corner && r.random() < 0.6) table = { ...table, ...CORNER };
    const filtered = {};
    for (const [m, w] of Object.entries(table)) if (allowTwo || this.lotsOf(m) === 1) filtered[m] = w;
    let model = this._weighted(filtered, exclude) ?? this._weighted(filtered, new Set(recent.slice(-1))) ?? this._weighted(filtered, new Set());
    if (!model) {
      // District has none of the loaded models: any one-slot building.
      const any = {};
      for (const m of this.models) if (this.lotsOf(m) === 1) any[m] = 1;
      model = this._weighted(any, exclude) ?? this._weighted(any, new Set());
    }
    recent.push(model);
    if (recent.length > 4) recent.shift();
    const style = STYLES[model] ?? { schemes: [S('sage', 'white')], roofs: ['brown'] };
    const span = this.lotsOf(model);
    return {
      kind: 'building',
      side,
      model,
      span,
      second: false,
      mirror: r.random() < 0.5,
      scheme: style.schemes[r.int(style.schemes.length)],
      roof: `roof.${style.roofs[r.int(style.roofs.length)]}`,
      // Deliverable porches must stay reachable (|x| <= 7): Lots clamps the
      // setback per model. Elsewhere a house may sit well back.
      setback: deliverable ? 0 : r.random() < 0.35 ? 2 + r.random() * 4 : r.random() * 1.5,
      jitter: r.random() * 2 - 1, // scaled by the room the model leaves in its slot
      yaw: (r.random() * 2 - 1) * (span === 2 ? 0.01 : 0.045),
      seed,
      deliverable,
      corner,
    };
  }
}
