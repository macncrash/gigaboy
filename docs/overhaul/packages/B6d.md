# B6d — The public street: poles, signs, trees and parked cars

Read `WAVE2.md`, then `ASSETS.md`. Nothing says "simulation" like a street
with no utility poles, no signs, one tree model in a row and no cars parked
anywhere.

## Build (write the catalogue entry for any name that has none)

- **Utilities**: `prop_utility_pole` (wooden pole, crossarm, insulators,
  transformer can as node `var_transformer`; anchors `anchor_wire_L`,
  `anchor_wire_R`, `anchor_drop` so the game can string wires),
  `prop_streetlight_b` (cobra-head on a wooden pole — a different silhouette
  from `prop_streetlight`), `prop_storm_drain`, `prop_manhole`,
  `prop_fire_callbox`, `prop_electrical_box`.
- **Signs and kerbside**: `prop_stop_sign`, `prop_street_sign` (two blades on
  a pole), `prop_speed_sign`, `prop_no_parking_sign`, `prop_bus_stop`
  (shelter + bench), `prop_bench`, `prop_newsbox`, `prop_parking_meter`,
  `prop_bollard`, `prop_bike_rack` (with one locked bike), `prop_trash_can_public`,
  `prop_cone`, `prop_barrier` (roadworks), `prop_dumpster`, `prop_planter_street`.
- **Trees and planting** (each with `lod1`): `tree_oak_b` (large, old,
  asymmetric), `tree_birch_a` (slender, light), `tree_sapling_a` (staked young
  street tree), `tree_dogwood_a` (small flowering ornamental; paint slot for
  blossom colour), `tree_cypress_a` (tall narrow), `tree_stump`,
  `prop_bush_c` (rounded boxwood), `prop_bush_d` (wild, leggy),
  `prop_hedge_tall_2m`.
- **Parked and ambient vehicles** (static-capable, wheels as nodes like the
  existing cars; paint slot A): `veh_suv`, `veh_wagon`, `veh_truck_work`
  (pickup with ladder rack), `veh_compact`, `veh_camper` (small trailer, no
  cab), `veh_car_cover` (a car under a tarp), `veh_bicycle_parked`.
  Different silhouettes and heights from `veh_sedan`/`veh_hatch`/`veh_prius`.

Existing trees repeat as a colonnade: new trees must differ in height
(4–14 m), canopy shape and colour so a mixed row looks planted over decades.

## Yours

`assets/**/` files for exactly the names above, helpers
`assets/blender/assets/*/_b6d_*.py`. B6b owns yard/household props — do not
build those. Budgets: props 60–500 tris; trees ≤ 1.6k lod0 / 400 lod1;
vehicles ≤ 3k.
