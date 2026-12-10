// The level's item decides what flies: a model and a pin icon.
// Matched against data/levels.js `item` ('Boba Teas', 'Pizza Boxes', ...).
const ITEMS = [
  { test: /boba|tea/i, model: 'proj_boba', icon: '🧋' },
  { test: /burrito|bowl/i, model: 'proj_burrito', icon: '🌯' },
  { test: /pizza/i, model: 'proj_pizza', icon: '🍕' },
  { test: /kombucha|bottle/i, model: 'proj_kombucha', icon: '🍶' },
  { test: /everything/i, model: 'proj_bag', icon: '🛍️' },
];
const FALLBACK = { model: 'proj_bag', icon: '🥡' };

/** { model, icon } for a level's `item` string (bag + takeout box otherwise). */
export function itemFor(name) {
  const hit = name ? ITEMS.find((i) => i.test.test(name)) : null;
  return hit || FALLBACK;
}
