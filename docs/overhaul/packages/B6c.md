# B6c — A city street: shops, flats and terraces

Read `WAVE2.md`, then `ASSETS.md`, STYLE.md "Building local frame", and look
at `apt_walkup_a`, `apt_garden_a`, `house_rowhouse_a` in the line-up. The
owner wants "a real suburban neighborhood street **or city street**". The
game has no commercial building at all, so its "urban" district is houses with
one brownstone.

## Build (each with `lod1`; prefixes `shop_`, `apt_`, `house_`, `bldg_` are valid)

| Asset | Lots | What |
|---|---|---|
| `shop_corner_a` | 1 | corner store: chamfered corner entrance, awning, crates of produce, flat above |
| `shop_cafe_a` | 1 | café: big windows, striped awning, a bench and two tables outside, flat above |
| `shop_laundromat_a` | 1 | single-storey laundromat with a sign band and a parapet |
| `shop_mixeduse_a` | 2 | three storeys, two shopfronts below (different), bay windows above, cornice |
| `apt_brick_b` | 2 | four-storey pre-war block: central entrance court, fire escapes, water tank on the roof |
| `apt_courtyard_a` | 2 | two-storey stucco U around a small court, exterior stairs |
| `house_rowhouse_b` | 2 | three attached townhouses of **different heights, cornices and stoops** (not one facade stamped three times) |
| `house_rowhouse_c` | 1 | one narrow three-storey townhouse with a garden-level door under the stoop |
| `bldg_church_a` | 2 | small neighbourhood church with a short steeple — a landmark; one delivery door at the side office |
| `bldg_garage_a` | 1 | auto repair garage: two roll-up doors (one node `door_roll` that can be open), forecourt, tyre stack |

Shops deliver to the shop doorstep (`anchor_porch` on the threshold, same
frame rules as houses); two-slot buildings have two delivery doors. Signs are
shapes and colour blocks — no readable brand names, no text that needs a font
texture (painted geometry lettering of 1–2 invented words is fine).

## Variant parts

As in B6a: 3–5 optional `var_*` nodes per building listed under `"variants"`
in the catalogue (`var_awning_b`, `var_sign_blade`, `var_fire_escape`,
`var_roof_tank`, `var_ac`, `var_shutters_closed`, `var_planters`,
`var_scaffold` for a building under repair). Roofs have parapets, vents,
hatches, HVAC; end walls and backs are finished because gaps expose them.

## Yours

`assets/**/shop_*.*`, `apt_brick_b.*`, `apt_courtyard_a.*`,
`house_rowhouse_b.*`, `house_rowhouse_c.*`, `bldg_*.*`, helpers
`assets/blender/assets/*/_b6c_*.py`. Do not rebuild existing models. Budget:
one-slot ≤ 7k / 1.4k tris, two-slot ≤ 9k / 1.8k; ≤ 130 / 170 KB.
