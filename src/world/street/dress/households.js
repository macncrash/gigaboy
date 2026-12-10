// Households: who lives on a parcel, as a pure function of the parcel (its
// seed, district, building and whether it takes an order). The household
// decides what the lot is dressed with — props, upkeep, boundary, mailbox,
// what stands on the driveway, the bins, the variant parts of the house, its
// lights at night. Most households are plain with one or two tells; a few are
// loud. Nothing here touches gameplay: the dressing never moves a target.
//
// household(p) -> {
//   kind      'plain' | 'family' | 'gardener' | 'older' | 'cookout' | 'renovation'
//             | 'neglected' | 'moved_in' | 'student' | 'vacant' | 'shop' | 'civic'
//   loud      true for the few lots that say it all
//   upkeep    'trim' | 'patchy' | 'overgrown' | 'dry'
//   front     front boundary: 'picket' | 'picket_gate' | 'iron' | 'brick' | 'stone'
//             | 'chainlink' | 'hedge' | 'shrubs' | 'none' | 'picket_broken'
//   sideLine  'board' | 'chainlink' | 'hedge_tall' | 'picket' | 'none'
//   backLine  'board' | 'chainlink' | 'picket' | 'none'
//   mailbox   'a' | 'b' | 'c'
//   cars      0..2  ·  carKinds [names]  ·  covered, blocks (car on blocks)
//   out       outbuilding wish: 'garage' | 'carport' | 'shed' | 'none'
//   garageOpen 0..1 (how far a roll-up door is up)
//   bins      'out' | 'tipped' | 'none'
//   tells     [prop tags] (front / porch / side / back props, see yard.js)
//   vars      { [var_name]: probability } overrides for the house's variant parts
//   night     { porch: bool (on even if the hash says off), garage: bool, dark: bool }
// }
import { hash, pick, pickW } from './util.js';

// District classes: today's districts plus whatever the plan adds (city main
// street, working-class blocks …); unknown names fall back by keyword.
export function districtClass(name = '') {
  const n = String(name).toLowerCase();
  if (/main|city|downtown|commerc|shop|market|high/.test(n)) return 'city';
  if (/work|row|terrace|mill|industr|tenement|urban|walk/.test(n)) return 'urban';
  if (/post|ranch|tract|subdiv|split/.test(n)) return 'postwar';
  if (/victor|four|queen/.test(n)) return 'victorian';
  if (/leaf|garden|big|estate|wood|park/.test(n)) return 'leafy';
  if (/bung|craft|cottage|1920/.test(n)) return 'bungalow';
  return 'mixed';
}

const KINDS = {
  //            plain family gardener older cookout renov neglected moved student vacant
  bungalow: { plain: 18, family: 14, gardener: 13, older: 13, cookout: 6, renovation: 5, neglected: 5, moved_in: 4, student: 3, vacant: 2 },
  victorian: { plain: 18, family: 11, gardener: 14, older: 13, cookout: 4, renovation: 9, neglected: 4, moved_in: 4, student: 5, vacant: 2 },
  postwar: { plain: 20, family: 18, gardener: 8, older: 12, cookout: 9, renovation: 4, neglected: 5, moved_in: 5, student: 2, vacant: 2 },
  leafy: { plain: 18, family: 15, gardener: 16, older: 12, cookout: 8, renovation: 6, neglected: 2, moved_in: 4, student: 1, vacant: 1 },
  urban: { plain: 20, family: 8, gardener: 6, older: 10, cookout: 4, renovation: 7, neglected: 9, moved_in: 5, student: 10, vacant: 4 },
  city: { plain: 24, family: 4, gardener: 6, older: 8, cookout: 2, renovation: 9, neglected: 9, moved_in: 4, student: 10, vacant: 4 },
  mixed: { plain: 18, family: 13, gardener: 11, older: 11, cookout: 7, renovation: 7, neglected: 6, moved_in: 5, student: 4, vacant: 2 },
};

// Front boundaries by district class (before the household bends them).
const FRONT = {
  bungalow: { none: 24, picket: 22, picket_gate: 10, hedge: 14, shrubs: 12, stone: 8, iron: 4, brick: 3, chainlink: 3 },
  victorian: { none: 16, picket: 14, picket_gate: 10, iron: 22, hedge: 12, brick: 8, stone: 6, shrubs: 8, chainlink: 2 },
  postwar: { none: 46, shrubs: 18, hedge: 10, picket: 6, chainlink: 8, stone: 7, brick: 5 },
  leafy: { none: 24, hedge: 22, stone: 16, picket_gate: 8, picket: 8, shrubs: 14, brick: 6, iron: 2 },
  urban: { none: 30, iron: 26, chainlink: 16, brick: 8, hedge: 6, shrubs: 6, picket: 6, stone: 2 },
  city: { none: 56, iron: 26, brick: 8, chainlink: 6, shrubs: 4 },
  mixed: { none: 28, picket: 14, picket_gate: 6, hedge: 14, shrubs: 12, iron: 8, stone: 8, brick: 5, chainlink: 5 },
};

const UPKEEP = {
  plain: { trim: 4, patchy: 3, dry: 1 },
  family: { trim: 2, patchy: 5, dry: 1 },
  gardener: { trim: 10 },
  older: { trim: 8, patchy: 1 },
  cookout: { trim: 3, patchy: 3, dry: 1 },
  renovation: { patchy: 3, dry: 3, overgrown: 1 },
  neglected: { overgrown: 6, dry: 3, patchy: 1 },
  moved_in: { patchy: 3, dry: 2, trim: 1 },
  student: { patchy: 3, dry: 3, overgrown: 2 },
  vacant: { overgrown: 5, dry: 4 },
};

const CARS = {
  family: ['veh_minivan', 'veh_suv', 'veh_wagon', 'veh_suv', 'veh_minivan'],
  older: ['veh_sedan', 'veh_wagon', 'veh_car_cover', 'veh_sedan', 'veh_camper'],
  student: ['veh_compact', 'veh_pickup_old', 'veh_hatch', 'veh_compact'],
  renovation: ['veh_truck_work', 'veh_truck_work', 'veh_pickup_old'],
  neglected: ['veh_car_cover', 'veh_pickup_old', 'veh_sedan'],
  moved_in: ['veh_truck_work', 'veh_suv', 'veh_compact'],
  plain: ['veh_sedan', 'veh_compact', 'veh_wagon', 'veh_suv', 'veh_prius', 'veh_sedan', 'veh_pickup_old', 'veh_minivan'],
  gardener: ['veh_wagon', 'veh_compact', 'veh_suv', 'veh_pickup_old'],
  cookout: ['veh_suv', 'veh_pickup_old', 'veh_minivan', 'veh_sedan', 'veh_camper'],
};

// Tells (prop tags yard.js knows how to place), by household.
const TELLS = {
  plain: ['flag_pole', 'flamingo', 'gnome', 'birdbath', 'bike_fence', 'hose_reel', 'lawn_chair', 'window_box', 'sprinkler', 'ac', 'satdish', 'planter_box', 'leaf_pile', 'wheelbarrow', 'doghouse', 'grill', 'yard_sign', 'trike', 'woodpile', 'clothesline'],
  family: ['swingset', 'trampoline', 'sandbox', 'kiddie_pool', 'trike', 'bike_kid', 'skateboard', 'hoop', 'doghouse', 'bike_fence', 'sprinkler'],
  gardener: ['planter_box', 'flowerbed', 'flowerbed_tall', 'window_box', 'birdbath', 'hose_reel', 'wheelbarrow', 'sprinkler', 'gnome', 'shed'],
  older: ['lawn_chair', 'porch_swing', 'flag_pole', 'birdbath', 'window_box', 'flowerbed', 'gnome'],
  cookout: ['grill', 'picnic_table', 'firepit', 'lawn_chair', 'woodpile', 'kiddie_pool'],
  renovation: ['ladder', 'paint_cans', 'sawhorse', 'moving_boxes', 'dumpster', 'cones', 'wheelbarrow'],
  neglected: ['weeds', 'leaf_pile', 'woodpile_tarp', 'weeds', 'car_blocks'],
  moved_in: ['moving_boxes', 'yard_sign', 'moving_boxes', 'bike_fence'],
  student: ['lawn_chair', 'bike_fence', 'satdish', 'grill', 'leaf_pile', 'litter'],
  vacant: ['yard_sign', 'weeds', 'leaf_pile'],
};
// How many tells: plain households show one or two, loud ones most of their set.
const COUNT = { plain: [1, 2], family: [2, 5], gardener: [3, 6], older: [2, 4], cookout: [3, 5], renovation: [3, 6], neglected: [2, 4], moved_in: [2, 3], student: [2, 3], vacant: [2, 3] };

/** Who lives on building parcel `p`. Pure (from p.seed, p.district, p.model, p.units). */
export function household(p) {
  const s = (p.seed ?? 1) >>> 0;
  const r = (k) => hash(s, k, 0x51b);
  const model = p.model ?? '';
  const cls = districtClass(p.district);
  const order = (p.units ?? []).some((u) => u.order);
  const commercial = /^(shop_|bldg_)/.test(model);
  const multi = /^apt_|rowhouse|duplex|mixeduse/.test(model) || (p.units?.length ?? 1) > 1;

  if (commercial) {
    const civic = /church/.test(model);
    return {
      kind: civic ? 'civic' : 'shop',
      cls,
      loud: false,
      upkeep: pick(['trim', 'patchy', 'trim'], r(1)),
      front: civic ? pick(['iron', 'hedge', 'none'], r(2)) : 'none',
      sideLine: pick(['none', 'chainlink', 'board'], r(3)),
      backLine: pick(['chainlink', 'board', 'none'], r(4)),
      mailbox: 'c',
      cars: /garage/.test(model) ? 1 + (r(5) < 0.5 ? 1 : 0) : 0,
      carKinds: /garage/.test(model) ? ['veh_pickup_old', 'veh_sedan', 'veh_car_cover', 'veh_compact'] : [],
      covered: false,
      blocks: /garage/.test(model) && r(6) < 0.5,
      out: 'none',
      garageOpen: 0.35 + r(7) * 0.65,
      bins: 'none',
      tells: civic ? ['flowerbed'] : [],
      vars: civic ? { var_scaffold: 0.12, var_banner: 0.6, var_benches: 0.7, var_lamps: 0.8 } : { var_scaffold: 0.1, var_sign_blade: 0.8, var_awning_b: 0.7, var_crates_b: 0.6, var_planters: 0.6, var_chalkboard: 0.6, var_bench: 0.6, var_shutters_closed: 0.15 },
      night: { porch: true, garage: false, dark: false },
    };
  }

  const weights = { ...(KINDS[cls] ?? KINDS.mixed) };
  if (order) {
    weights.vacant = 0; // a customer lives here
  }
  if (multi) {
    weights.student *= 2.2;
    weights.family *= 0.6;
    weights.cookout *= 0.5;
  }
  const kind = pickW(weights, r(10));
  const loud = ['family', 'renovation', 'neglected', 'cookout', 'gardener'].includes(kind) ? r(11) < 0.45 : kind === 'moved_in' || kind === 'vacant';
  const upkeep = pickW(UPKEEP[kind] ?? UPKEEP.plain, r(12));

  // Front boundary: the district's habit, bent by who lives there.
  const fw = { ...(FRONT[cls] ?? FRONT.mixed) };
  if (kind === 'older') Object.assign(fw, { brick: (fw.brick ?? 0) + 14, iron: (fw.iron ?? 0) + 10, picket_gate: (fw.picket_gate ?? 0) + 6 });
  if (kind === 'gardener') Object.assign(fw, { hedge: (fw.hedge ?? 0) + 12, picket_gate: (fw.picket_gate ?? 0) + 14, chainlink: 0 });
  if (kind === 'neglected' || kind === 'vacant') Object.assign(fw, { chainlink: (fw.chainlink ?? 0) + 16, picket_broken: 14, stone: (fw.stone ?? 0) + 8, iron: 0, brick: 0, picket: 0, picket_gate: 0, hedge: (fw.hedge ?? 0) * 0.4 });
  if (kind === 'student') Object.assign(fw, { none: (fw.none ?? 0) + 20, chainlink: (fw.chainlink ?? 0) + 8, picket_gate: 0 });
  if (kind === 'family') Object.assign(fw, { picket: (fw.picket ?? 0) + 10, chainlink: (fw.chainlink ?? 0) + 4 });
  const front = pickW(fw, r(13));

  const sideLine = pickW(kind === 'neglected' ? { chainlink: 4, none: 2, board: 1 } : kind === 'gardener' ? { hedge_tall: 4, board: 2, picket: 2, none: 1 } : cls === 'urban' || cls === 'city' ? { board: 4, chainlink: 4, none: 2 } : { board: 5, none: 4, hedge_tall: 2, chainlink: 2, picket: 1 }, r(14));
  const backLine = pickW(kind === 'neglected' || kind === 'student' ? { chainlink: 4, board: 2, none: 1 } : { board: 6, chainlink: 2, picket: 2, none: 1 }, r(15));
  const mailbox = kind === 'older' ? pickW({ b: 5, a: 3, c: 1 }, r(16)) : cls === 'urban' || cls === 'city' ? pickW({ c: 5, a: 2, b: 1 }, r(16)) : pickW({ a: 6, c: 3, b: 2 }, r(16));

  const carKinds = CARS[kind] ?? CARS.plain;
  const cars = kind === 'vacant' ? 0 : kind === 'family' || kind === 'cookout' ? 1 + (r(17) < 0.55 ? 1 : 0) : r(17) < (kind === 'student' ? 0.85 : 0.62) ? 1 : 0;
  const out = pickW(cls === 'city' || cls === 'urban' ? { none: 5, garage: 1, carport: 2, shed: 1 } : { garage: 5, carport: 3, shed: 2, none: 3 }, r(18));

  // Tells: a few of the household's own set, sometimes one from "plain" too.
  const pool = TELLS[kind] ?? TELLS.plain;
  const [n0, n1] = COUNT[kind] ?? [1, 2];
  let n = n0 + Math.floor(r(19) * (n1 - n0 + 1));
  if (!loud && kind !== 'plain') n = Math.min(n, 2);
  const tells = [];
  for (let k = 0; tells.length < n && k < 12; k++) {
    const t = pick(pool, r(30 + k));
    if (!tells.includes(t) || t === 'moving_boxes' || t === 'weeds') tells.push(t);
  }
  if (kind !== 'plain' && r(20) < 0.35) tells.push(pick(TELLS.plain, r(21)));

  const bins = kind === 'vacant' ? 'none' : (kind === 'student' || kind === 'neglected') && r(22) < 0.4 ? 'tipped' : r(22) < ({ older: 0.7, family: 0.6, student: 0.75 }[kind] ?? 0.5) ? 'out' : 'none';

  // Variant parts the household pushes (yard.js adds the model's own odds).
  const vars = {};
  if (kind === 'renovation') Object.assign(vars, { var_scaffold: 0.85 });
  else vars.var_scaffold = 0.03;
  if (kind === 'gardener') Object.assign(vars, { var_boxes: 0.9, var_planter: 0.9, var_planters: 0.9, var_window_boxes: 0.9, var_ferns: 0.9 });
  if (kind === 'older') Object.assign(vars, { var_swing: 0.8, var_rockers: 0.9, var_porch_rail: 0.9, var_shutters: 0.8, var_awnings: 0.6, var_awning: 0.6 });
  if (kind === 'family') Object.assign(vars, { var_backporch: 0.7, var_deck: 0.8, var_swing: 0.5 });
  if (kind === 'student') Object.assign(vars, { var_satdish: 0.8, var_ac: 0.9, var_laundry: 0.7, var_boxes: 0, var_planters: 0, var_window_boxes: 0 });
  if (kind === 'neglected' || kind === 'vacant') Object.assign(vars, { var_boxes: 0, var_planter: 0, var_planters: 0, var_window_boxes: 0, var_ferns: 0, var_swing: 0, var_rockers: 0, var_solar: 0, var_bins: 0.9, var_shutters: 0.3 });
  if (kind === 'cookout') Object.assign(vars, { var_deck: 0.9, var_backporch: 0.8, var_cooler: 0.9, var_roof_deck: 0.8 });

  return {
    kind,
    cls,
    loud,
    upkeep,
    front,
    sideLine,
    backLine,
    mailbox,
    cars,
    carKinds,
    covered: kind === 'older' && r(23) < 0.3,
    blocks: kind === 'neglected' && r(24) < 0.4,
    out,
    garageOpen: r(25) < 0.45 ? 0 : 0.3 + r(26) * 0.7,
    bins,
    tells,
    vars,
    night: { porch: order, garage: r(27) < 0.3, dark: kind === 'vacant' },
  };
}

/**
 * Which `var_*` parts a building shows on this parcel: the household's odds,
 * else the part's own (decor is common, satellite dishes and scaffolds rare).
 * Always shows at least one on models that look plain without (Cape Cod).
 */
export function chooseVariants(model, names, hh, seed) {
  const out = new Set();
  if (!names?.length) return out;
  const base = (v) => {
    if (/scaffold/.test(v)) return 0.04;
    if (/satdish/.test(v)) return 0.3;
    if (/solar/.test(v)) return 0.25;
    if (/camelback|roof_deck|sunroom|storage|rear_dormer/.test(v)) return 0.4;
    if (/car_blocks|drums|tyres/.test(v)) return 0.55;
    return 0.55;
  };
  names.forEach((v, k) => {
    const pr = hh?.vars?.[v] ?? base(v);
    if (hash(seed >>> 0, k, 0x7a1) < pr) out.add(v);
  });
  if (/capecod/.test(model) && !out.has('var_dormers') && !out.has('var_shutters')) out.add(hash(seed >>> 0, 99) < 0.5 ? 'var_dormers' : 'var_shutters');
  // a garage forecourt shows its trade
  if (/bldg_garage/.test(model) && hh?.blocks) out.add('var_car_blocks');
  // two looks for one door: var_garage_door_b replaces the default, keep it as is
  return out;
}
