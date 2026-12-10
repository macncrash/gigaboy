// Trees that grew rather than were placed (S1b): species by where they stand
// and who planted them, a block's planting era for the street trees (mature,
// replanted, mixed), gaps, a stump where one came down, one giant per block.
import { hash, pickW } from './util.js';

// Yard trees by zone. Cypress only in yards and at corners; dogwood in front yards.
const YARD = { tree_maple_a: 4, tree_oak_a: 3, tree_birch_a: 2.5, tree_dogwood_a: 2.5, tree_pine_a: 1.5, tree_cypress_a: 1, tree_oak_b: 0.8 };
const BACK = { tree_oak_a: 3, tree_maple_a: 3, tree_pine_a: 2.5, tree_birch_a: 2, tree_oak_b: 2, tree_cypress_a: 0.8 };
const BY_KIND = {
  gardener: { tree_dogwood_a: 6, tree_birch_a: 3, tree_cypress_a: 2 },
  older: { tree_oak_b: 3, tree_oak_a: 3, tree_maple_a: 2 },
  neglected: { tree_pine_a: 3, tree_oak_b: 2 },
  moved_in: { tree_sapling_a: 4 },
  vacant: { tree_pine_a: 2, tree_oak_b: 2 },
};

/** A yard tree for household hh ('yard' | 'back'), t in [0, 1). */
export function treeFor(hh, t, zone = 'yard') {
  const w = { ...(zone === 'back' ? BACK : YARD) };
  for (const [k, v] of Object.entries(BY_KIND[hh?.kind] ?? {})) w[k] = (w[k] ?? 0) + v;
  return pickW(w, t);
}

// Street trees: a block was planted in one go (one era), then life happened.
const ERAS = {
  mature: { tree_oak_a: 5, tree_maple_a: 5, tree_birch_a: 1, tree_pine_a: 0.6 },
  replanted: { tree_sapling_a: 6, tree_maple_a: 2, tree_oak_a: 1 },
  mixed: { tree_maple_a: 3, tree_oak_a: 3, tree_sapling_a: 2, tree_birch_a: 1.5, tree_pine_a: 0.8 },
  sparse: { tree_maple_a: 2, tree_oak_a: 2, tree_sapling_a: 1 },
};

/** The street-tree character of block `b` on `side` (pure). */
export function blockTrees(seed, block, side) {
  const t = hash(seed, block, side > 0 ? 7 : 3);
  const era = t < 0.38 ? 'mature' : t < 0.58 ? 'replanted' : t < 0.86 ? 'mixed' : 'sparse';
  const density = era === 'sparse' ? 0.35 : era === 'replanted' ? 0.75 : 0.55 + hash(seed, block, 11) * 0.35;
  return { era, weights: ERAS[era], density, giantRow: Math.floor(hash(seed, block, side, 5) * 6) };
}

/** Species for one street tree; occasionally a stump. */
export function streetTree(bt, t, u) {
  if (u < 0.05) return 'tree_stump';
  return pickW(bt.weights, t);
}
