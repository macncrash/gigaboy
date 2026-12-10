# B6a — Nine more houses, each one a family of variants

Read `WAVE2.md`, then `ASSETS.md`, STYLE.md "Building local frame", and look
at the existing seventeen (`npm run assets:lineup`). The owner still sees
"houses too much the same". Two reasons you can fix: too few shapes, and one
geometry per model so every copy is identical apart from paint.

## Build (all `lots: 1`, each with `lod1`)

`house_bungalow_a` (1920s, deep front gable porch), `house_bungalow_b`
(airplane/hip-roof bungalow, side entry), `house_capecod_a` (1½ storey,
dormers), `house_ranch_b` (L-shaped, attached two-car garage facing the
street), `house_ranch_c` (long, low, carport, picture window),
`house_farmhouse_a` (two-storey, wrap porch, metal roof),
`house_splitlevel_b` (garage under, entry up a half flight),
`house_midcentury_a` (low-slope roof, clerestory, breeze-block screen),
`house_shotgun_a` (5.5 m wide, long, raised).

Vary deliberately across the set and against the existing models: width
5.5–13 m, depth, storeys, roof form and pitch, door position, porch type,
garage/carport side, chimney, foundation height (some houses sit 0.3 m up,
some 1.2 m up a flight of steps).

## Variant parts (new)

Each model carries **3–5 optional parts** as top-level nodes named `var_<what>`
(children of `lod0`, mesh in the node): e.g. `var_dormer`, `var_shutters`,
`var_awning`, `var_porch_rail`, `var_porch_enclosed`, `var_chimney_b`,
`var_addition` (a lean-to or sunroom on one side), `var_solar`, `var_satdish`,
`var_ac`, `var_garage_door_b`, `var_bay`. List them in the catalogue under
`"variants": [...]`. The street will show a random subset per instance, so the
model must look complete with none and with all; parts must not overlap each
other. Roofs get real detail in the base mesh: ridge caps, vents, gutters and
a downpipe, a visible eave — from the chase camera a roof must not be a slab.
End walls and backs are finished (windows, meter box, back door).

## Yours

`assets/**/house_bungalow_*.*`, `house_capecod_a.*`, `house_ranch_b.*`,
`house_ranch_c.*`, `house_farmhouse_a.*`, `house_splitlevel_b.*`,
`house_midcentury_a.*`, `house_shotgun_a.*`, helpers
`assets/blender/assets/*/_b6a_*.py`. Do not rebuild existing models.
Budget per house: ≤ 7k tris lod0 (variants included), ≤ 1.4k lod1, ≤ 130 KB.
