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
//    different widths, small or deep setbacks, double lots, two-unit blocks,
//    terraces, the occasional alley, flag-lot drive, pocket park or empty lot —
//    that never crosses a cross street or the rail corridor. The two sides
//    share nothing but those, so they never mirror each other's rhythm. A
//    parcel is realised with the row its middle lies in.
//
// Districts are real street types (a 1920s bungalow street, Victorians and
// foursquares, a post-war subdivision, a city main street, a working-class
// city block, a leafy street of big lots, garden apartments, an eclectic mix):
// each has its own buildings, lot widths, side yards, setbacks, block lengths
// and how often the frontage breaks. A level opens on its own street type
// (LEVEL_STREETS) and changes district at each cross street.
//
// row    = { index, z, cross, rail, block, district, parcels: { '-1': [], '1': [] } }
// parcel = { kind: 'building' | 'park' | 'empty' | 'alley' | 'yard', side, z0, z1  (near/far edge, z0 > z1),
//            seed, corner, district, frontage (m along the street), lotDepth (m, lot line to back fence),
//            alley only: flag (a flag-lot drive to a house behind rather than a lane to garages),
//            building only: model, span, mirror, scheme [siding, trim], roof, setback, deep (front landing),
//                           far (set back beyond the throw: never a customer), double (a double lot: wide
//                           side yard), terrace (continues the previous building's terrace / tract run),
//                           sideYard (m, toward the previous parcel), yaw, originZ, depth, units: [unit] }
// unit   = { set: 0 | 1, porchZ, mailboxZ, driveZ, drive, eligible, order }   one per entrance
//          drive: the driveway rectangle in world space { z, z0, z1, x0, x1, clear } (|x| from the kerb), or null
//
// Order targets. One-sided streets (and two-sided ones with customersOnly
// off): every porch on a delivery side is an order; along a side the gap
// between consecutive porches is kept >= MIN_GAP and steered toward SEGMENT
// (a running "debt" pulls the next gap back toward 15 m after a park, an alley
// or a cross street); deep-set houses carry their target on a front landing at
// the lot line, so every target stays inside the throw's reach.
// Two-sided streets with customersOnly (the default): the frontage follows the
// district, not the order rhythm, and `_select` picks the customers among the
// reachable porches (same side >= MIN_GAP apart, a side change >= crossGap).
import { Rng } from '../../core/Rng.js';
import { VEHICLES } from '../../data/vehicles.js';
import { FIRST_ROW_Z, LOT_LINE, ROAD_HALF, SEGMENT, Z_SCALE } from '../layout.js';

// ------------------------------------------------------------------ colour
//
// Real streets are mostly white, cream, grey, tan and muted blue/green, with
// the odd bold house. Families of siding/trim pairs; each model weighs the
// families that suit its age and type. Weights are integers: STYLES lists
// each scheme `weight` times, so a uniform pick (the far row's) is weighted.
const FAMILY = {
  white: 'chalk/black chalk/hunter bone/blackgreen cream/hunter bone/oxblood chalk/grey cream/brown',
  grey: 'greige/white stone/white stone/black graphite/white taupe/cream greige/blackgreen',
  tan: 'tan/brown khaki/white wheat/brown wheat/hunter tan/white',
  cool: 'sage/white olive/cream denim/white slateblue/white sage/hunter slateblue/black',
  bold: 'barn/white oxblood/cream brickred/white teal/white mustard/forest dustyrose/white',
  pastel: 'butter/white coral/white lavender/cream sky/white mint/white dustyrose/cream',
  quiet: 'chalk/black bone/black stone/black graphite/grey greige/hunter bone/blackgreen', // brick buildings: the paint is trim only
};
const ROOFS = {
  house: 'asphalt:6 charcoal:4 weathered:4 black:2 brown:2 slate:1 cedar:1 redtin:1 moss:1',
  bungalow: 'asphalt:5 weathered:4 brown:3 charcoal:2 cedar:2 moss:1 redtin:1',
  victorian: 'slate:4 black:4 charcoal:3 asphalt:2 weathered:1 redtin:1',
  farm: 'galvanised:5 redtin:3 weathered:2 black:1',
  tudor: 'brown:3 slate:3 charcoal:2 cedar:2 weathered:1',
  ranch: 'asphalt:6 weathered:4 charcoal:3 brown:2 black:1 cedar:1',
  cottage: 'cedar:3 asphalt:3 weathered:2 slate:2 moss:1 terracotta:1',
  modern: 'charcoal:3 black:3 weathered:2 galvanised:2',
  flat: 'charcoal:3 black:2 weathered:2 asphalt:2 galvanised:2 slate:1', // (Z2: some light membrane / tin roofs, as seen from the iso view)
};
const expand = (spec, fmt) =>
  spec
    .trim()
    .split(/\s+/)
    .flatMap((tok) => {
      const [k, w = '1'] = tok.split(':');
      return Array.from({ length: +w }, () => fmt(k));
    });
/** fam: { family: weight } (integer weights), roofs: a ROOFS key, extra: 'siding/trim:w ...' */
function style(fam, roofs, extra = '') {
  const schemes = [];
  for (const [f, w] of Object.entries(fam)) {
    for (const pair of FAMILY[f].split(' ')) {
      const [a, b] = pair.split('/');
      for (let k = 0; k < w; k++) schemes.push([`siding.${a}`, `trim.${b}`]);
    }
  }
  if (extra) schemes.push(...expand(extra, (p) => p.split('/').map((s, i) => `${i ? 'trim' : 'siding'}.${s}`)));
  return { schemes, roofs: expand(ROOFS[roofs] ?? roofs, (k) => k) };
}

// Paint that suits each model (siding A, trim B) and its roofs.
export const STYLES = {
  house_bungalow_a: style({ white: 2, grey: 1, tan: 3, cool: 3, bold: 1 }, 'bungalow', 'butter/white:2 sage/cream:3'),
  house_bungalow_b: style({ white: 2, grey: 2, tan: 2, cool: 3, bold: 1 }, 'bungalow'),
  house_craftsman_a: style({ white: 2, grey: 1, tan: 3, cool: 3, bold: 1 }, 'bungalow', 'olive/cream:2'),
  house_craftsman_b: style({ white: 2, grey: 2, tan: 3, cool: 2, bold: 1, pastel: 1 }, 'bungalow'),
  house_cottage_a: style({ white: 4, grey: 1, tan: 1, cool: 2, pastel: 1 }, 'cottage'),
  house_capecod_a: style({ white: 4, grey: 2, cool: 3, bold: 1 }, 'house', 'slateblue/white:2'),
  house_colonial_a: style({ white: 4, grey: 2, tan: 1, cool: 2, bold: 1 }, 'house', 'barn/white:1 chalk/black:2'),
  house_foursquare_a: style({ white: 3, grey: 2, tan: 2, cool: 2, bold: 1 }, 'house'),
  house_farmhouse_a: style({ white: 5, grey: 2, tan: 1, cool: 1 }, 'farm', 'barn/white:1'),
  house_tudor_a: style({ white: 1, tan: 1 }, 'tudor', 'bone/brown:4 cream/brown:4 chalk/blackgreen:3 wheat/brown:3 greige/brown:2'),
  house_victorian_a: style({ white: 2, grey: 2, tan: 1, cool: 2, bold: 2, pastel: 2 }, 'victorian'),
  house_victorian_b: style({ white: 2, grey: 2, cool: 2, bold: 2, pastel: 2 }, 'victorian'),
  house_ranch_a: style({ white: 2, grey: 3, tan: 3, cool: 2, pastel: 1 }, 'ranch'),
  house_ranch_b: style({ white: 2, grey: 3, tan: 3, cool: 2, bold: 1 }, 'ranch'),
  house_ranch_c: style({ white: 2, grey: 3, tan: 3, cool: 2, pastel: 1 }, 'ranch'),
  house_splitlevel_a: style({ white: 2, grey: 3, tan: 2, cool: 3 }, 'ranch'),
  house_splitlevel_b: style({ white: 2, grey: 3, tan: 3, cool: 2, bold: 1 }, 'ranch'),
  house_midcentury_a: style({ white: 2, grey: 3, tan: 1, cool: 2 }, 'modern', 'teal/white:1 mustard/black:1'),
  house_modern_a: style({ white: 3, grey: 4, cool: 1 }, 'modern', 'graphite/black:2'),
  house_duplex_a: style({ white: 2, grey: 2, tan: 2, cool: 2, bold: 1 }, 'house'),
  house_shotgun_a: style({ white: 1, grey: 1, cool: 2, bold: 2, pastel: 3 }, 'house'),
  house_rowhouse_a: style({ white: 2, grey: 2, tan: 1, cool: 2, bold: 2, pastel: 1 }, 'victorian'),
  house_rowhouse_b: style({ white: 2, grey: 2, tan: 1, cool: 2, bold: 2, pastel: 1 }, 'flat'),
  house_rowhouse_c: style({ white: 3, grey: 2, tan: 2, cool: 2, pastel: 1 }, 'flat'),
  apt_walkup_a: style({ white: 1, grey: 2, tan: 1, cool: 1, bold: 2 }, 'flat'),
  apt_brick_b: style({ quiet: 3 }, 'flat'),
  apt_courtyard_a: style({ white: 3, tan: 2, grey: 1, pastel: 1 }, 'flat'),
  apt_garden_a: style({ white: 2, grey: 2, tan: 2, cool: 1, bold: 1 }, 'ranch'),
  shop_cafe_a: style({ white: 1, cool: 2, bold: 2, quiet: 1 }, 'flat'),
  shop_corner_a: style({ white: 2, grey: 1, cool: 1, bold: 2, quiet: 1 }, 'flat'),
  shop_laundromat_a: style({ white: 1, grey: 2, cool: 1, pastel: 1 }, 'flat'),
  shop_mixeduse_a: style({ quiet: 3, white: 1 }, 'flat'),
  bldg_church_a: style({ white: 3, quiet: 2 }, 'victorian'),
  bldg_garage_a: style({ white: 1, grey: 2, tan: 1, bold: 1 }, 'flat'),
  far_house_a: style({ white: 3, grey: 2, tan: 2, cool: 2, bold: 1 }, 'house'),
  far_house_b: style({ white: 3, grey: 2, tan: 2, cool: 2, pastel: 1 }, 'house'),
  far_apt_a: style({ quiet: 2, white: 1, bold: 1 }, 'flat'),
};

// ------------------------------------------------------------- districts
//
// Neighbourhood character for a block: relative weights per model. A block
// keeps one character on both sides, the next block changes it. A corner shop
// or a church may turn up in a residential district, rarely, the way they do.
export const DISTRICTS = {
  // a 1920s bungalow street: craftsman bungalows and cottages behind picket fences
  bungalow: { house_bungalow_a: 4, house_bungalow_b: 4, house_craftsman_a: 3, house_craftsman_b: 3, house_cottage_a: 2, house_capecod_a: 1.2, house_foursquare_a: 1, house_tudor_a: 0.8, house_duplex_a: 0.5, shop_corner_a: 0.3, bldg_church_a: 0.15 },
  // Victorians and foursquares, close together, tall and narrow
  victorian: { house_victorian_a: 4, house_victorian_b: 3.5, house_foursquare_a: 3.5, house_farmhouse_a: 1.2, house_colonial_a: 1.2, house_tudor_a: 0.8, house_duplex_a: 0.8, house_rowhouse_a: 0.6, shop_corner_a: 0.3, bldg_church_a: 0.3 },
  // a post-war ranch / split-level subdivision: wide lots, long blocks, builder tracts
  postwar: { house_ranch_a: 3, house_ranch_b: 3, house_ranch_c: 3, house_splitlevel_a: 2.5, house_splitlevel_b: 2.5, house_midcentury_a: 1.5, house_capecod_a: 1.5, house_modern_a: 0.6 },
  // a city main street: shops with flats over, brick apartments, terraces, the church, the garage
  mainstreet: { shop_cafe_a: 2.2, shop_mixeduse_a: 3, shop_laundromat_a: 1.6, apt_brick_b: 2, apt_walkup_a: 0.9, house_rowhouse_b: 1.2, house_rowhouse_c: 0.9, house_rowhouse_a: 0.6, bldg_garage_a: 1, bldg_church_a: 0.8, apt_courtyard_a: 0.7, shop_corner_a: 0.3 },
  // a working-class city block: shotguns, rowhouses, duplexes, walk-ups, a corner shop
  urban: { house_shotgun_a: 4, house_rowhouse_c: 3, house_duplex_a: 3, house_rowhouse_a: 2, apt_walkup_a: 1, apt_courtyard_a: 1, house_rowhouse_b: 1, house_victorian_b: 1.2, house_foursquare_a: 0.8, shop_laundromat_a: 0.25, bldg_garage_a: 0.25, shop_corner_a: 0.3 },
  // a leafy street of big lots: farmhouses, colonials, Tudors, the odd modern house
  leafy: { house_colonial_a: 3, house_farmhouse_a: 2.5, house_tudor_a: 2.5, house_capecod_a: 2, house_victorian_a: 1.5, house_craftsman_b: 1.2, house_foursquare_a: 1.2, house_midcentury_a: 1, house_modern_a: 1, house_splitlevel_b: 0.6, bldg_church_a: 0.2 },
  // garden apartments and modern houses of the 50s-70s
  garden: { apt_garden_a: 3, apt_courtyard_a: 1.5, house_midcentury_a: 2, house_modern_a: 2, house_ranch_c: 1.2, house_duplex_a: 1.5, house_splitlevel_a: 1, house_ranch_a: 0.8, shop_laundromat_a: 0.2 },
  // a bit of everything
  eclectic: { house_tudor_a: 2, house_modern_a: 2, house_foursquare_a: 1.5, house_craftsman_b: 1.5, house_victorian_a: 1.2, house_cottage_a: 1.2, house_colonial_a: 1, house_bungalow_b: 1.2, house_capecod_a: 1, house_farmhouse_a: 1, house_shotgun_a: 1, house_midcentury_a: 1, house_ranch_b: 0.8, house_splitlevel_b: 0.8, house_rowhouse_c: 0.8, house_duplex_a: 0.8, apt_walkup_a: 0.5, shop_cafe_a: 0.3, shop_corner_a: 0.3, bldg_church_a: 0.2 },
};

// How each district lays out its lots.
//   yard   side yard before each building (m); yardMin the tightest it gets   skew  >1: most yards near the minimum
//   double chance of a double lot (a wide side yard)                         shallow  how far a lot-line porch may sit back (share of the reach)
//   deep   share of houses set back behind a front landing; set: that setback range (m)
//   far    share set back beyond the throw (never customers; two-sided customer streets and non-delivery sides only)
//   park / empty / alley / flag: chance of that gap before a building        fence  a landing's picket fence (else a hedge)
//   block  rows between cross streets      both  share of crossroads (else a T)
//   terrace  chance a terrace / builder-tract model repeats (runs up to `run`)
export const CHARACTER = {
  bungalow: { yard: [1.0, 3.4], yardMin: 0.5, skew: 1.3, double: 0.05, shallow: 1, deep: 0.25, set: [2.8, 5.0], far: 0.12, park: 0.025, empty: 0.02, alley: 0.03, flag: 0.015, fence: 0.75, block: [6, 9], both: 0.6, terrace: 0, run: 1 },
  victorian: { yard: [0.7, 2.6], yardMin: 0.5, skew: 1.6, double: 0.04, shallow: 1, deep: 0.4, set: [3.2, 5.8], far: 0.08, park: 0.03, empty: 0.02, alley: 0.05, flag: 0.01, fence: 0.8, block: [6, 8], both: 0.6, terrace: 0, run: 1 },
  postwar: { yard: [2.2, 5.5], yardMin: 0.8, skew: 1, double: 0.04, shallow: 1, deep: 0.35, set: [3.4, 6.2], far: 0.22, park: 0.02, empty: 0.03, alley: 0, flag: 0.02, fence: 0.25, block: [8, 12], both: 0.4, terrace: 0.3, run: 3 },
  mainstreet: { yard: [0.05, 0.7], yardMin: 0.05, skew: 2.2, double: 0, shallow: 0.45, deep: 0, set: [0, 0], far: 0, park: 0.02, empty: 0.04, alley: 0.07, flag: 0, fence: 0.1, block: [5, 7], both: 0.75, terrace: 0.25, run: 2 },
  urban: { yard: [0.1, 1.5], yardMin: 0.1, skew: 1.8, double: 0.03, shallow: 1, deep: 0.08, set: [2.4, 3.6], far: 0, park: 0.025, empty: 0.05, alley: 0.06, flag: 0.02, fence: 0.5, block: [6, 8], both: 0.65, terrace: 0.55, run: 5 },
  leafy: { yard: [3.0, 7.5], yardMin: 1.5, skew: 1, double: 0.08, shallow: 1, deep: 0.45, set: [3.4, 6.2], far: 0.3, park: 0.04, empty: 0.01, alley: 0, flag: 0.04, fence: 0.45, block: [8, 11], both: 0.45, terrace: 0, run: 1 },
  garden: { yard: [1.4, 4.0], yardMin: 0.8, skew: 1.2, double: 0.03, shallow: 1, deep: 0.4, set: [3.0, 5.6], far: 0.1, park: 0.06, empty: 0.02, alley: 0.02, flag: 0.01, fence: 0.4, block: [7, 10], both: 0.5, terrace: 0, run: 1 },
  eclectic: { yard: [0.6, 4.5], yardMin: 0.5, skew: 1.2, double: 0.05, shallow: 1, deep: 0.3, set: [2.8, 5.6], far: 0.12, park: 0.035, empty: 0.035, alley: 0.04, flag: 0.02, fence: 0.6, block: [6, 9], both: 0.55, terrace: 0.15, run: 2 },
};
const ALL_DISTRICTS = Object.keys(DISTRICTS);
// The grandest buildings like the corners; a city corner has its corner shop.
const CORNER = {
  default: { house_victorian_a: 3, house_foursquare_a: 2, house_colonial_a: 2, apt_walkup_a: 1.5, house_victorian_b: 1.5, house_tudor_a: 1.5, house_farmhouse_a: 1.5, shop_corner_a: 0.8 },
  mainstreet: { shop_corner_a: 8, apt_brick_b: 2, shop_mixeduse_a: 2 },
  urban: { shop_corner_a: 5, apt_walkup_a: 1.5, house_duplex_a: 1 },
  postwar: {},
};
// Buildings that stand in terraces (a run shares the model and varies colour).
const TERRACE = new Set(['house_rowhouse_a', 'house_rowhouse_b', 'house_rowhouse_c', 'house_shotgun_a']);
// Post-war builder tracts: the same model mirrored and recoloured, at most `run` in a row.
const TRACT = new Set(['house_ranch_a', 'house_ranch_b', 'house_ranch_c', 'house_splitlevel_a', 'house_splitlevel_b', 'house_capecod_a']);
const ONE_PER_LEVEL = new Set(['bldg_church_a']);
// Z2: models that carry lettering (fascia names, OPEN signs, painted ghost
// signs): never mirrored, or the words read backwards.
export const LETTERED = new Set(['shop_cafe_a', 'shop_corner_a', 'shop_laundromat_a', 'shop_mixeduse_a', 'bldg_garage_a']);
// Z2: how many of one model a side of one block may have (a terrace or tract
// run is one); a shop or a garage is once per block, a house a few times.
const BLOCK_CAP = (m) => (/^(shop_|bldg_)/.test(m) ? 1 : /^apt_/.test(m) ? 1 : 3);

// Each level is its own kind of place (by mood preset, one per level): the
// district it opens on and where its later blocks may go.
//   L1 golden morning: a 1920s bungalow street        L2 noon: the city main street
//   L3 sunset: Victorians and foursquares              L4 rain: a post-war subdivision
//   L5 night: a working-class city block               L6 bizarro dusk: everything at once
export const LEVEL_STREETS = {
  golden_morning: { open: 'bungalow', next: { victorian: 2, leafy: 2, bungalow: 1.5, eclectic: 1, postwar: 1 } },
  noon: { open: 'mainstreet', next: { urban: 3, mainstreet: 2.5, victorian: 1 } },
  sunset: { open: 'victorian', next: { bungalow: 2, urban: 1.5, leafy: 1.5, mainstreet: 1, victorian: 1, eclectic: 0.5 } },
  overcast_rain: { open: 'postwar', next: { garden: 2, bungalow: 1.5, postwar: 1.5, eclectic: 1, leafy: 0.6 } },
  night: { open: 'urban', next: { victorian: 2, urban: 2, bungalow: 1.5 } },
  bizarro_dusk: { open: 'eclectic', next: Object.fromEntries(ALL_DISTRICTS.map((d) => [d, 1])) },
};

const FIRST_CROSS = 5; // no intersection right at the start line
const RAIL_FIRST = 8; // first rail corridor no earlier than this row
const RAIL_EVERY = [6, 9]; // rows between rail corridors
const RAIL_CROSS_ROWS = 3; // a rail corridor and a cross street are at least this many rows apart

export const CROSS_HALF = 6.6; // buildings keep this far (z) from a cross street's centre line
export const RAIL_HALF = 5.2; // the rail corridor: nothing built within this of the tracks
const MIN_GAP = 12.1; // order targets along one side are never closer than 12 m
const MAX_WANT = 18.5;
const YARD_MIN = 0.5; // the narrowest side yard between two detached houses on a delivery rhythm
const DRIVE_CLEAR = 1.45; // driveway half-width kept clear of the neighbour
export const LANDING_Z = -0.85; // a front landing's target: this far inside the lot line (slot-local z)
export const LANDING_Y = 0.3; // ... and this high
const SHALLOW_REACH = 1.25; // a lot-line porch target sits at most this far inside the lot line
const DEEP_MAX_BACK = 17.5; // a deep-set house's back wall stays in front of this (the back fence follows it)
const FAR_MAX_BACK = 19.5; // ... and a house set back beyond the throw
const BACK_FENCE = 16; // the usual back fence line (m behind the lot line)
const DRIVE_LEN = 9; // the shortest driveway the scenery lays (m behind the setback)
const CAR_GAP = 1.2; // the scenery parks a driveway car at least this far behind the setback
const FIRST_ORDER_T = 6.5; // s at the fastest bike's cruise: the intro card (6 s of riding) is gone first
// A customer stretch's share of the district's landings and of its setbacks
// (Z2: was 0, a ruler-straight building line; a little of both now, still in reach).
const DEEP_CUSTOMERS = 0.45;
const SET_CUSTOMERS = 0.4;
const FALLBACK = 10; // m: a porch off the customer stretch is a customer only if the stretch has none this much later
const WANT_CUSTOMERS = 12.45; // m: the porch rhythm along a customer stretch (one-sided streets: SEGMENT)
const WANT_JITTER = 3.4; // m: +- spread of the wanted porch gap (Z2: was 2.4, a 12.6 m metronome)
const STRETCH = [200, 400]; // m: a customer stretch on a two-sided street (hand-overs at cross streets / rails)
const CROSS_T = 1.1; // s: switching sides between two customers needs this long at the level's top base speed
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
/** Weighted pick from { key: weight } (keys with weight <= 0 skipped). */
function weighted(r, table) {
  let total = 0;
  for (const w of Object.values(table)) if (w > 0) total += w;
  if (!total) return null;
  let t = r.random() * total;
  for (const [k, w] of Object.entries(table)) if (w > 0 && (t -= w) <= 0) return k;
  return Object.keys(table).find((k) => table[k] > 0);
}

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
    this.bizarro = level.preset === 'bizarro_dusk'; // Z2: the mirror world's street has its oddities (Scenery)
    this.customersOnly = !!customersOnly && deliverSide == null;
    const v = topSpeed(level);
    this.firstOrderZ = -FIRST_ORDER_T * v;
    this.crossGap = Math.max(MIN_GAP, CROSS_T * v);
    this.streets = LEVEL_STREETS[level.preset] ?? { open: ALL_DISTRICTS[this.rng.int(ALL_DISTRICTS.length)], next: Object.fromEntries(ALL_DISTRICTS.map((d) => [d, 1])) };
    this.rows = [];
    this._district = this.streets.open;
    this._nextCross = FIRST_CROSS + this.rng.int(3);
    this._lastCross = -99;
    this._nextRail = RAIL_FIRST + this.rng.int(3);
    this._lastRail = -99;
    this._block = 0;
    this._used = new Set(); // one-per-level landmarks already placed
    this._fr = {};
    for (const side of [-1, 1]) {
      this._fr[side] = {
        side,
        c: FIRST_ROW_Z + SEGMENT * 2.3,
        lastPorch: null,
        debt: 0,
        recent: [], // models of the last parcels on this side (null for a gap)
        run: 0, // how many of the last model in a row (terrace / tract)
        last: null, // the previous building parcel on this side (null after a gap)
        sinceGap: 3,
        parcels: [],
        rng: new Rng((this.seed ^ (side > 0 ? 0x68e31da4 : 0x1b56c4e9)) >>> 0),
      };
    }
    this._pending = []; // porches whose order flag is not decided yet
    // The narrowest frontage a building needs (to tell a usable strip from waste).
    const singles = this.models.filter((m) => (info(m).span ?? 1) === 1).map(info);
    this._minWidth = Math.min(...singles.map((I) => I.box.maxX - I.box.minX)) + YARD_MIN + 0.8;
    // ... and the shortest a target can be from its building's far side
    this._minEdge = Math.min(...singles.map((I) => Math.min(I.anchors.porch.x - I.box.minX, I.box.maxX - I.anchors.porch.x))) + 0.5;
    // Customers are picked with their own generator, so the street does not
    // depend on when the selection runs.
    this._selRng = new Rng((this.seed ^ 0x3c6ef372) >>> 0);
    this._sel = { side: this._selRng.random() < 0.5 ? -1 : 1, run: 0, left: 3 + this._selRng.int(5), lastZ: null };
    this.stretch = STRETCH;
    this._strRng = new Rng((this.seed ^ 0x7f4a7c15) >>> 0);
    this._act = []; // per row: { side, since } of the customer stretch
    this.want = this.customersOnly ? WANT_CUSTOMERS : SEGMENT;
  }

  isDeliverable(side) {
    return this.deliverSide == null || side === this.deliverSide;
  }

  /**
   * Does this side keep its porches on the order rhythm at z? One-sided
   * streets (and customersOnly off): every delivery side, always. Customer
   * streets: the side whose customer stretch it is (the other side follows
   * its district alone).
   */
  _rhythm(side, z) {
    if (!this.isDeliverable(side)) return false;
    if (!this.customersOnly) return true;
    return this._stretchSide(z) === side;
  }

  // Customer stretches: on a two-sided customer street one side at a time
  // carries the run of customers, and the street hands it across at a cross
  // street or the railway (the gap there is a side change's worth anyway),
  // once a stretch has lasted STRETCH[0] m; after STRETCH[1] m it must.
  _stretchSide(z) {
    const i = this.indexAt(z);
    const A = this._act;
    while (A.length <= i) {
      const k = A.length;
      const r = this._meta(k);
      let { side, since } = A[k - 1] ?? { side: this._sel.side, since: 0 };
      since += SEGMENT;
      if ((r.cross || r.rail) && since >= this.stretch[0] && (since >= this.stretch[1] || this._strRng.random() < 0.6)) {
        side = -side;
        since = 0;
      }
      A.push({ side, since });
    }
    return A[i].side;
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
    // A cross street every block (its length is the district's; two-sided
    // streets +2 rows, +2 more with a railway). One-sided streets get a T on
    // the side nobody delivers to, so the deliverable side keeps its unbroken
    // run of houses.
    if (i >= this._nextCross && i - this._lastRail >= RAIL_CROSS_ROWS) {
      const ch = CHARACTER[this._district];
      // Two-sided streets: a crossroads, or a T on either side (a dead-end
      // look: the two sides do not break in the same places).
      if (this.deliverSide != null) row.cross = -this.deliverSide;
      else row.cross = r.random() < ch.both ? 'both' : r.random() < 0.5 ? -1 : 1;
      this._lastCross = i;
      this._block++;
      // (the opening street carries on across its first cross street)
      const next = { ...this.streets.next };
      delete next[this._district];
      if (this._block > 1) this._district = weighted(r, next) ?? this._district;
      const [b0, b1] = CHARACTER[this._district].block;
      this._nextCross = i + 1 + b0 + r.int(b1 - b0 + 1) + (this.deliverSide == null ? 2 : 0) + (this.trains ? 2 : 0);
    } else if (this.trains && i >= this._nextRail && i - this._lastCross >= RAIL_CROSS_ROWS && this._nextCross - i >= RAIL_CROSS_ROWS) {
      // The railway: its own corridor, never within two rows of a cross street.
      row.rail = true;
      this._lastRail = i;
      this._nextRail = i + RAIL_EVERY[0] + r.int(RAIL_EVERY[1] - RAIL_EVERY[0] + 1);
    }
    this.rows.push(row);
  }

  /** The next blocked stretch on `side` at or beyond world z `c`: { near, far, row } (near > far), or null within `look`. */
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
    p.frontage = +(p.z0 - p.z1).toFixed(2);
    p.lotDepth ??= BACK_FENCE;
    S.parcels.push(p);
    const mid = (p.z0 + p.z1) / 2;
    this._meta(this.indexAt(mid)).parcels[S.side].push(p);
    S.c = p.z1;
    if (p.kind === 'building') {
      S.run = S.last && S.last.model === p.model ? S.run + 1 : 1;
      S.last = p;
      S.prevB = p;
      S.recent.push(p.model);
    } else {
      S.last = null;
      S.run = 0;
      S.recent.push(null);
    }
    if (S.recent.length > 6) S.recent.shift();
    // forget parcels long behind (the frontage lookups only look back ~40 m)
    if (S.parcels.length > 64) S.parcels.splice(0, S.parcels.length - 48);
  }

  _step(S) {
    const r = S.rng;
    const side = S.side;
    const blk = this._blocker(side, S.c);
    // At a blocker: what is left in front of it becomes a corner garden.
    if (blk && blk.near >= S.c - 0.01) {
      S.c = blk.far;
      S.afterBlocker = true;
      S.afterCross = !blk.row.rail;
      S.last = null;
      S.prevB = null;
      S.run = 0;
      return;
    }
    const room = blk ? S.c - blk.near : Infinity;
    const district = this._districtAt(S.c);
    const ch = CHARACTER[district];
    const rhythm = this._rhythm(side, S.c);
    if (rhythm !== S.rhythm) {
      // A customer stretch starts here. On a two-sided street its first porch
      // aims a side change (crossGap) on from the other side's last one.
      S.rhythm = rhythm;
      S.debt = 0;
      const o = this._fr[-side].lastRun;
      S.lastPorch = this.customersOnly && o != null && o - S.c < 40 ? o - this.crossGap + this.want : null;
    }
    // A gap before the next building: an alley, a flag-lot drive, a pocket
    // park or an empty lot. Delivery-rhythm sides only when they are not
    // behind on their 15 m rhythm; a terrace is not broken.
    const k = rhythm ? 1 : this.isDeliverable(side) ? 1.3 : 2.2;
    const inTerrace = S.last && TERRACE.has(S.last.model) && S.run < ch.run;
    const canGap = S.sinceGap >= 3 && (!rhythm || S.debt <= 3) && !S.afterBlocker && !inTerrace;
    if (canGap) {
      const t = r.random();
      let kind = null;
      let w = 0;
      let flag = false;
      const c1 = ch.park * k;
      const c2 = c1 + ch.empty * k;
      const c3 = c2 + ch.alley * k;
      const c4 = c3 + ch.flag * k;
      if (t < c1) [kind, w] = ['park', 10 + r.random() * 4];
      else if (t < c2) [kind, w] = ['empty', 9 + r.random() * 4];
      else if (t < c3) [kind, w] = ['alley', 3.6 + r.random() * 1.4];
      else if (t < c4) [kind, w, flag] = ['alley', 3.4 + r.random() * 0.8, true];
      if (kind && room >= w + 9) {
        const p = { kind, z0: S.c, z1: S.c - w, seed: r.int(1e9), district, corner: false };
        if (kind === 'alley') {
          p.flag = flag;
          if (flag) p.lotDepth = 30; // the house it leads to stands behind the neighbours
        }
        this._push(S, p);
        S.sinceGap = 0;
        return;
      }
    }
    const b = this._building(S, blk, room, district, ch, rhythm);
    if (!b) {
      // Nothing fits before the blocker: a side garden up to it.
      this._push(S, { kind: 'yard', z0: S.c, z1: blk ? blk.near : S.c - 6, seed: r.int(1e9), district, corner: true });
      return;
    }
    this._push(S, b);
    S.sinceGap++;
    S.afterBlocker = false;
    S.afterCross = false;
  }

  // Where model `m` (mirrored or not) would stand if placed next: its origin
  // and the gap to the previous order target, or null if it does not fit.
  // flush: stand right against the blocker (a corner building).
  _fit(S, m, mir, blk, yard, yardMin, want, rhythm, flush = false) {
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
    // a two-unit block's own entrances off the rhythm cost too
    const inner = rhythm && offs.length > 1 ? Math.abs(Math.abs(offs[0] - offs[1]) - this.want) * 0.6 : 0;
    // Origins from the furthest allowed (just short of the blocker) to the
    // nearest (a side yard from the previous building; on a delivery rhythm
    // also MIN_GAP from its target).
    let hiO = S.c - yardMin - nearOff;
    const loO = blk ? blk.near + 0.4 - farOff : -Infinity;
    let O = S.c - yard - nearOff;
    if (rhythm && S.lastPorch != null) {
      hiO = Math.min(hiO, S.lastPorch - MIN_GAP - off0);
      if (want) O = Math.max(S.lastPorch - want - off0, S.c - YARD_MIN - nearOff - 9);
    }
    if (hiO < loO) return null;
    // Score a placement: off the wanted rhythm, plus any strip left before
    // the blocker too short for another building (wasted frontage).
    const score = (o) => {
      const d = S.lastPorch != null ? S.lastPorch - (o + off0) : null;
      const left = blk ? o + farOff - (blk.near + 0.4) : Infinity;
      // room for one more building there, its target MIN_GAP on from this one?
      const usable = !blk || (left >= this._minWidth && (!rhythm || o + off0 - MIN_GAP - this._minEdge >= blk.near + 0.4));
      const waste = usable ? 0 : left;
      return { O: o, d, cost: (want != null && d != null ? Math.abs(d - want) + inner : 0) + waste * 0.8 };
    };
    if (flush) {
      if (!blk) return null;
      return { O: loO, nearOff, farOff, d: score(loO).d, cost: 0, offs, span };
    }
    let best = score(clamp(O, loO, hiO));
    if (blk) for (const o of [hiO, loO]) {
      const c = score(o);
      if (c.cost < best.cost - 0.01) best = c;
    }
    return { O: best.O, nearOff, farOff, d: best.d, cost: best.cost, offs, span };
  }

  _building(S, blk, room, district, ch, rhythm) {
    const r = S.rng;
    const side = S.side;
    const deliverable = this.isDeliverable(side);
    const corner = !!S.afterBlocker || (blk && room < 26);
    // (before the first order the street keeps its district's own rhythm)
    const want = rhythm && S.lastPorch != null && S.c < this.firstOrderZ + 30 ? clamp(this.want - 1.0 * S.debt + (r.random() + r.random() - 1) * WANT_JITTER, MIN_GAP, MAX_WANT) : null;
    // Side yard: a delivery rhythm keeps it tight (the rhythm decides);
    // otherwise the district's own, mostly near its minimum, sometimes a
    // double lot.
    let yard;
    let double = false;
    const yardMin = rhythm ? Math.max(Math.min(YARD_MIN, ch.yardMin + 0.2), ch.yardMin) : ch.yardMin;
    if (rhythm) yard = Math.max(yardMin, YARD_MIN + (S.debt > 2 ? 0 : r.random() * (ch.yard[1] - YARD_MIN) * 0.8));
    else {
      yard = ch.yard[0] + Math.pow(r.random(), ch.skew) * (ch.yard[1] - ch.yard[0]);
      if (!S.afterBlocker && r.random() < ch.double) {
        double = true;
        yard += 7 + r.random() * 6;
      }
    }
    // Terraces and builder tracts: the run goes on with the same model, the
    // building attached (terrace) or a normal yard apart (tract).
    const prev = S.last;
    const nb = prev ?? S.prevB ?? null; // Z2: the building before, even across an alley or a park
    let forced = null;
    if (prev && !S.afterBlocker && S.run < (prev.span === 2 ? Math.min(ch.run, 2) : ch.run) && r.random() < ch.terrace && (TERRACE.has(prev.model) || TRACT.has(prev.model)) && DISTRICTS[district][prev.model]) {
      forced = prev.model;
      if (TERRACE.has(prev.model)) yard = Math.min(yard, ch.yardMin + 0.05);
    }
    // No model next to itself on this side (bar a terrace or tract), nor
    // directly across the street; the last few on this side are unlikely.
    const across = this._acrossOf(S);
    const hard = new Set(across.map((p) => p.model));
    if (!forced && nb) hard.add(nb.model);
    for (const m of this._used) hard.add(m);
    // Z2: no shop twice on one side of a block, a house at most a few times
    const bid = this._meta(this.indexAt(S.c)).block;
    if (S.blockId !== bid) {
      S.blockId = bid;
      S.blockCount = {};
    }
    if (!forced) for (const [m, n] of Object.entries(S.blockCount)) if (n >= BLOCK_CAP(m)) hard.add(m);
    const soft = new Set(S.recent.slice(-4).filter(Boolean));
    const table = forced ? { [forced]: 1 } : { ...DISTRICTS[district] };
    if (!forced && corner && r.random() < 0.65) for (const [m, w] of Object.entries(CORNER[district] ?? CORNER.default)) table[m] = (table[m] ?? 0) + w;
    // The corner shop's chamfer and second shopfront face its +X: only on the
    // lot right after a cross street (+X back toward it) or flush against the
    // next one (+X toward it). The church (one order door for two slots) not
    // on a delivery rhythm.
    const tryTable = (tbl, ex) => {
      const cands = [];
      let total = 0;
      for (const [m, w0] of Object.entries(tbl)) {
        if (!(w0 > 0) || !this.info(m)?.box || ex.has(m)) continue;
        if (ONE_PER_LEVEL.has(m) && rhythm) continue;
        let mirs = LETTERED.has(m) ? [1] : [1, -1];
        let flush = false;
        if (m === 'shop_corner_a') {
          // (never mirrored: the +1 side's first lot past a corner, the -1 side's last before one)
          if (S.afterBlocker && S.afterCross && side > 0) mirs = [1];
          else if (blk && !blk.row.rail && side < 0) {
            mirs = [1];
            flush = true;
          } else continue;
        }
        if (forced && prev && !LETTERED.has(m)) mirs = TERRACE.has(m) ? [prev.mirror ? -1 : 1] : [prev.mirror ? 1 : -1];
        for (const mir of mirs) {
          const f = this._fit(S, m, mir, blk, yard, yardMin, want, rhythm, flush);
          if (!f) continue;
          if (flush && room - (f.nearOff - f.farOff) - yardMin > this._minWidth) continue; // not the last lot before the corner
          // Prefer buildings that keep the targets on rhythm.
          const w = w0 * (soft.has(m) && !forced ? 0.3 : 1) * (Math.exp(-f.cost / 1.1) + 1e-6);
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
    const anyTable = Object.fromEntries(this.models.filter((m) => !ONE_PER_LEVEL.has(m) && m !== 'shop_corner_a').map((m) => [m, 0.4]));
    let pick = tryTable(table, hard);
    if (!pick && forced) pick = tryTable({ ...DISTRICTS[district] }, new Set([...hard, forced]));
    pick ??= tryTable(anyTable, hard) ?? tryTable(anyTable, new Set(prev ? [prev.model] : []));
    if (!pick) return null;
    const { m, mir, f } = pick;
    if (m !== forced) forced = null;
    if (!forced) S.blockCount[m] = (S.blockCount[m] ?? 0) + 1;
    if (ONE_PER_LEVEL.has(m)) this._used.add(m);
    const I = this.info(m);
    const style = STYLES[m] ?? STYLES.far_house_a;
    const depth = -I.box.minZ;
    // Setback: most houses sit at the lot line, some a little behind it
    // (inside the throw's reach: lane position matters), some well back
    // behind a front landing that carries the order target; where nobody
    // needs every porch, some stand far back on a deep lawn.
    let setback;
    let deep = false;
    let far = false;
    let reach = 1.0;
    for (const k of f.span === 2 ? ['porch', 'porch_2'] : ['porch']) if (I.anchors[k]) reach = Math.min(reach, SHALLOW_REACH + I.anchors[k].z);
    reach = Math.max(0, reach);
    const deepMax = Math.min(ch.set[1], DEEP_MAX_BACK - depth);
    const farLo = Math.max(ch.set[0], reach + 1);
    const farMax = Math.min(ch.set[1] + 3, FAR_MAX_BACK - depth);
    const t = r.random();
    // (a customer stretch keeps its targets near the sidewalk: fewer
    // landings, porches at the lot line, so the throw is not from the kerb lane)
    const cust = this.customersOnly && rhythm;
    const near = cust ? SET_CUSTOMERS : 1;
    if (deliverable && t < ch.deep * (cust ? DEEP_CUSTOMERS : 1)) {
      if (deepMax >= ch.set[0]) {
        deep = true;
        setback = ch.set[0] + r.random() * (deepMax - ch.set[0]);
      } else setback = reach * ch.shallow * near * r.random();
    } else if (!rhythm && !forced && ch.far > 0 && t < ch.deep + ch.far + (deliverable ? 0 : 0.15) && farMax >= farLo) {
      far = true;
      setback = farLo + r.random() * (farMax - farLo);
    } else {
      setback = reach * ch.shallow * near * r.random();
    }
    // terraces stand in line
    if (forced && TERRACE.has(m) && !prev.deep && !prev.far) setback = clamp(prev.setback + (r.random() - 0.5) * 0.1, 0, reach);
    const yaw = f.span === 2 || (forced && TERRACE.has(m)) || ch.shallow < 0.5 ? 0 : (r.random() * 2 - 1) * (deep || far ? 0.03 : 0.015);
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
      const dr = I.anchors[DR[k]];
      const driveZ = dr ? O + side * dr.x * mir : null;
      units.push({
        set: k,
        porchZ: wz(a),
        mailboxZ: mb ? O + side * mb.x * mir : null,
        driveZ,
        drive: driveZ == null ? null : this._drive(side, driveZ, setback),
        eligible: deliverable && !far,
        order: false,
      });
    }
    units.sort((a, b) => b.porchZ - a.porchZ);
    if (rhythm) {
      for (const u of units) {
        if (S.lastPorch != null && u.porchZ < this.firstOrderZ + 15) S.debt += S.lastPorch - u.porchZ - this.want;
        S.lastPorch = u.porchZ;
        S.lastRun = u.porchZ;
        u.run = true;
        this._pending.push({ u, side });
      }
    } else if (this.customersOnly) {
      for (const u of units) if (u.eligible) this._pending.push({ u, side });
    }
    // Paint: weighted by the model's schemes, never the siding of the
    // building next door or directly across (a terrace / tract recolours).
    const avoid = new Set(across.map((p) => p.scheme[0]));
    if (nb) avoid.add(nb.scheme[0]);
    let schemes = style.schemes.filter((s) => !avoid.has(s[0]));
    if (!schemes.length) schemes = style.schemes;
    const scheme = schemes[r.int(schemes.length)];
    const prevRoof = prev?.roof?.slice(5);
    const roofs = forced && r.random() < 0.6 && style.roofs.includes(prevRoof) ? [prevRoof] : style.roofs;
    return {
      kind: 'building',
      model: m,
      span: f.span,
      mirror: mir < 0,
      scheme: [scheme[0], scheme[1]],
      roof: `roof.${roofs[r.int(roofs.length)]}`,
      setback,
      deep,
      far,
      double,
      terrace: !!forced,
      sideYard: +(S.c - (O + f.nearOff)).toFixed(2),
      fence: r.random() < ch.fence,
      yaw,
      originZ: O,
      depth,
      lotDepth: Math.max(BACK_FENCE, setback + depth + 2.5),
      z0: S.c,
      z1: O + f.farOff,
      units,
      seed: r.int(1e9),
      deliverable,
      district,
      corner,
    };
  }

  /** Building parcels across the street from the next one on side S (overlapping S.c - 30 .. S.c + 4). */
  _acrossOf(S) {
    const out = [];
    for (const p of this._fr[-S.side].parcels) if (p.kind === 'building' && p.z1 < S.c + 4 && p.z0 > S.c - 30) out.push(p);
    return out;
  }

  /** A driveway in world space: 2.9 m wide along z, across x from the kerb to its shortest length; clear: |x| free of a parked car. */
  _drive(side, z, setback) {
    const len = LOT_LINE + Math.min(setback + DRIVE_LEN, 15 + setback * 0.5);
    return { z, z0: z + 1.45, z1: z - 1.45, x0: side * ROAD_HALF, x1: side * len, clear: LOT_LINE + setback + CAR_GAP - 0.1 };
  }

  // ------------------------------------------------------------- customers

  // Decide which porches are orders, in street order. Nothing before the
  // player can act (firstOrderZ). With customersOnly on a two-sided street,
  // the next customer is the nearest porch of the customer stretch one rider
  // can still make: on the same side at least MIN_GAP on, on the other side
  // at least crossGap on (time to cross the road). A porch off the stretch is
  // taken only when the stretch has nothing within FALLBACK metres of it.
  // Everything in between is a neighbour, not an order. Porches are decided
  // only once nothing nearer can still turn up (zLimit: both frontages are
  // planned past it).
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
    for (;;) {
      const from = s.lastZ ?? this.firstOrderZ + this.crossGap;
      const ok = (p) => p.u.porchZ <= this.firstOrderZ && from - p.u.porchZ >= (s.lastZ == null || p.side !== s.side ? this.crossGap : MIN_GAP - 0.15);
      let run = null;
      let any = null;
      for (const p of P) {
        if (any && any.u.porchZ - p.u.porchZ > FALLBACK) break;
        if (!ok(p)) continue;
        any ??= p;
        if (p.u.run) {
          run = p;
          break;
        }
      }
      const pick = run ?? any;
      if (!pick) break;
      // final? (a run porch: everything nearer is known; a fallback: also
      // that no run porch turns up within FALLBACK of it)
      if (pick.u.porchZ - (run ? 0 : FALLBACK) < zLimit) break;
      pick.u.order = true;
      s.side = pick.side;
      s.lastZ = pick.u.porchZ;
    }
    // Everything at or before the last customer is decided (neighbours stay order: false).
    const z = s.lastZ ?? this.firstOrderZ + 1e-3;
    this._pending = P.filter((p) => p.u.porchZ < z);
  }
}
