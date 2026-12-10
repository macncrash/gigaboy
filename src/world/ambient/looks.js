// Looks: paint, build and pace for the neighbourhood's people, so three
// pedestrian models give a street of different people. Deterministic from an
// Rng (the level seed), never Math.random.
import { Rng } from '../../core/Rng.js';

const CLOTH = ['cloth.denim', 'cloth.khaki', 'cloth.white', 'cloth.black', 'cloth.red', 'cloth.teal', 'cloth.yellow', 'cloth.pink', 'cloth.purple', 'trim.forest', 'trim.navy', 'trim.oxblood', 'trim.grey', 'trim.tan', 'trim.brown', 'siding.olive', 'siding.denim', 'siding.mustard', 'siding.dustyrose', 'siding.slateblue'];
const DARK = ['cloth.denim', 'cloth.black', 'trim.navy', 'trim.grey', 'trim.brown', 'cloth.khaki', 'trim.blackgreen', 'siding.graphite', 'trim.tan', 'cloth.white'];
const SKIN = ['skin.a', 'skin.b', 'skin.c', 'skin.d', 'skin.e', 'skin.f'];
const KID = ['cloth.yellow', 'cloth.red', 'cloth.teal', 'cloth.pink', 'cloth.purple', 'hazard.orange', 'flower.yellow', 'cloth.white'];
const SPORT = ['cloth.teal', 'cloth.pink', 'cloth.black', 'cloth.red', 'hazard.orange', 'cloth.purple', 'cloth.white', 'trim.navy'];

export const ADULTS = ['char_ped_a', 'char_ped_b', 'char_ped_c'];

const pick = (r, a) => a[r.int(a.length)];

/** { A, B, skin } for `model`, plus build: { scale, width } and pace (0.85..1.2). */
export function lookFor(model, r) {
  const kid = model === 'char_kid_a';
  const sport = model === 'char_jogger';
  const A = pick(r, kid ? KID : sport ? SPORT : CLOTH);
  let B = pick(r, kid ? KID : sport ? SPORT : DARK);
  if (B === A) B = pick(r, DARK);
  return {
    paint: { A, B, skin: pick(r, SKIN) },
    scale: kid ? 0.9 + r.random() * 0.2 : 0.93 + r.random() * 0.13,
    width: 0.94 + r.random() * 0.16, // slight build difference (x/z scale)
    pace: sport ? 0.95 + r.random() * 0.25 : 0.82 + r.random() * 0.36,
  };
}

export const DOG_COATS = ['wood.natural', 'trim.brown', 'cloth.black', 'cloth.white', 'trim.tan', 'cloth.khaki', 'siding.wheat', 'trim.grey'];

/** A per-thing Rng from the level seed and an integer key. */
export function rngFor(seed, key) {
  let h = (seed ^ Math.imul(key + 0x9e37, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return new Rng(h ^ (h >>> 16));
}

/** Apply a look's build to a body. */
export function applyBuild(body, look) {
  body.setLook(look.paint);
  body.obj.scale.set(look.scale * look.width, look.scale, look.scale * look.width);
}
