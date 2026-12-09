// Hazard registry. Every other file in this folder default-exports one hazard
// definition and is picked up automatically — adding a hazard never requires
// editing a shared file. Definition shape (see docs/overhaul/CONTRACTS.md):
//
//   export default {
//     id, label, model, radius,
//     damage: { fatal?, knockdown?, stars?, cost, label?, harmless? },
//     order?,        // position in the default "all hazards" cycle (lower first)
//     spawnable?,    // false = never picked by the spawner (e.g. dropped packages)
//     collide?,      // 'point' (default) | 'band' (full-width Z band) | 'none'
//     slow?,         // speed multiplier applied while the rider is inside `radius`
//     spawn(ctx, at) → { mesh, extra?, radius, update(dt, ctx), onHit?(ctx) },
//   }
//   ctx = { root, assets, bus, time, rider, street, level, world }
//   at  = { x?, y?, z, side }   (side: which kerb this one favours)
const modules = import.meta.glob(['./*.js', '!./index.js'], { eager: true });

export const HAZARDS = {};
for (const m of Object.values(modules)) {
  const def = m.default;
  if (def?.id) HAZARDS[def.id] = def;
}

// The default roster (levels without an explicit `hazards` list), in cycle order.
export const HAZARD_KINDS_ALL = Object.values(HAZARDS)
  .filter((d) => d.spawnable !== false)
  .sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000) || a.id.localeCompare(b.id))
  .map((d) => d.id);
