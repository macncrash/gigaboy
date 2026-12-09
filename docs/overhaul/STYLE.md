# GIGaBOY art direction — "warm toy suburbia"

Read this before making or reviewing any asset. Reference images:
`docs/art/golden.png` and `docs/art/lineup.png` (once they exist).

## The look

Stylised **mid-poly toy world**: chunky, simple, slightly exaggerated shapes;
every hard edge has a small 1-segment bevel that catches light; flat, friendly
colours from ONE palette, darkened in creases by baked vertex AO. Soft PBR
lighting (hemisphere + one warm sun with soft shadows). No outlines, no toon
ramp, no photo textures. Think a well-lit vinyl toy diorama of an American
suburb, not a realistic model and not Minecraft boxes.

What makes an asset read as "designed" rather than "a box":
- **Silhouette first.** Roof overhangs, porch columns, bay windows, wheel
  arches, a cab that is narrower than the body. If the silhouette is a plain
  rectangle from the chase camera (behind and slightly above), add form.
- **Three sizes of detail**: big mass, medium features (windows, doors, bumpers),
  small accents (handles, trim, lights, house numbers). Skip micro detail.
- **Thickness everywhere.** No paper-thin planes; fences, signs, doors and
  window frames have depth and stand proud of walls by 3–8 cm.
- **Colour blocking**: 60% main colour, 30% secondary, 10% accent. Trim and
  frames are lighter/darker than walls so features read at distance.
- Proportions are slightly chunky: characters' heads ~1.15× real, wheels a
  little big, vehicles ~0.9× real length.

## Hard rules (the validator enforces most of these)

1. **Units & axes.** 1 Blender unit = 1 m. Up = +Z. **Front faces Blender −Y**
   (becomes three.js +Z). The model's own left is +X. Origin on the ground at
   the footprint centre (houses: centre of the front lot line, see below).
2. **No image textures.** Colour is the vertex colour attribute `Col`.
3. **Palette only.** Colours come from `assets/art/palette.json` through
   `gb.pal('group.key')` / the `color=` argument. Never invent RGB values.
4. **Closed material library** — the only material names allowed:
   `M_Base` (default: albedo from vertex colour), `M_Wood`, `M_Brick`,
   `M_Metal`, `M_Glass`, `M_Emit` (lamps, headlights, LEDs), and the
   **paint slots** `M_Siding` (paint A), `M_Trim` (paint B), `M_Roof` (paint C),
   `M_CarPaint` (paint A), `M_Cloth` (paint A), `M_Skin` (skin tone). Paint-slot faces keep
   white vertex colour (AO only); the game supplies the paint at runtime so
   one model gives many colour schemes. Anything that must keep a fixed colour
   uses a non-paint material. Material count: houses ≤ 6, vehicles ≤ 5,
   characters ≤ 4, props ≤ 3.
5. **No transparency.** Glass is opaque glossy `M_Glass`.
6. **Names**: assets `^[a-z][a-z0-9_]*$` with a category prefix (`house_`, `apt_`,
   `far_`, `veh_`, `char_`, `anim_`, `bot_`, `prop_`, `tree_`, `pickup_`,
   `proj_`, `fx_`). Nodes use `[A-Za-z0-9_]` only — **`_L` / `_R`, never
   `.L`** (three.js strips dots).
7. **Reserved node names** (rigid child objects with the pivot at the
   axle/hinge): `lod0`, `lod1`, `wheel_FL/FR/RL/RR`, `wheel_front`,
   `wheel_rear` (spin about local X), `steer_pivot` (yaw), `crank`,
   `pedal_L/R`, `rotor_*`, `boom_pivot`, `lid`, `flag`, `beacon`,
   `window_pane`.
8. **Anchors** are empties `anchor_<name>` made with `gb.anchor()`; colliders
   are `col_box_<n>` made with `gb.collider()`.
9. **Budgets** (triangles after bevel): hero house 4–6k (+ `lod1` ≤ 1.2k), two-slot block ≤ 9k (+ `lod1` ≤ 1.8k),
   far-row house ≤ 250, rider ≤ 4k, NPC ≤ 2.5k, dog ≤ 2k, bike ≤ 2.5k, car ≤ 3k,
   van/truck ≤ 3.5k, train car ≤ 4k, bots ≤ 1.2k, tree ≤ 1.5k (+ `lod1` ≤ 300),
   small props 60–400, pickups ≤ 300.
10. **Determinism**: use `ctx.rng` only; never `random` directly.

## Scale table (metres)

| Thing | L × W × H |
|---|---|
| Rider (adult) | 1.75 tall; hip 0.95 |
| Kid / Karen / jogger | 1.25 / 1.68 / 1.78 |
| Dog | 1.0 long, shoulder 0.58 |
| E-bike | 1.75 × 0.62 × 1.10; wheel Ø 0.68; wheelbase 1.12; seat 0.92; bars 1.05 |
| Moped / e-unicycle | 1.75 × 0.70 × 1.15 / 0.45 × 0.40 × 0.62 |
| Prius / sedan / minivan | 4.0×1.55×1.35 / 4.2×1.65×1.35 / 4.6×1.75×1.65 |
| Cyber-pickup / parcel van | 5.0×1.9×1.7 / 5.0×1.9×2.4 |
| Train loco / car | 14×2.8×3.8 / 12×2.8×3.4 |
| Craftsman bungalow | 7.0 wide, 8.5 deep + 1.5 porch, ridge 5.5 |
| Cottage / ranch / split-level | 6×7 ridge 4.5 / 12×7.5 ridge 4.6 / 12×8 ridge 6.5 |
| Victorian / foursquare / colonial | 7×10 ridge 9–10.5 / 8×8 ridge 8 / 10×7.5 ridge 8.5 |
| Rowhouse unit / walk-up apartment | 6.5 wide × 3 storeys (10 m) / 26×12, 3 storeys (10.5 m) |
| Storey height | 2.9 floor to floor; eave of a 1-storey house ≈ 2.9, 2-storey ≈ 5.8 |
| Door / window | 0.95×2.1 / 0.9×1.5, sill at 0.8 |
| Mailbox | box 0.50×0.22×0.25 on a 1.0 post; slot at 1.10 |
| Picket fence / hedge | 0.9 tall, 2.0 m segments |
| Streetlight | 5.0 tall, arm 1.2 |
| Trees | oak 6–7 (canopy Ø 4.5), maple 5–6, pine 7–9 |
| Hydrant / bin / package | 0.75 / 1.05 / 0.55×0.45×0.55 |

## Street cross-section (|x| from the road centre, metres)

| Zone | Range | Notes |
|---|---|---|
| Road | 0 – 4.0 | player rides within ±3.2 |
| Kerb | 4.0 – 4.2 | top at 0.14 |
| Park strip | 4.2 – 5.0 | mailboxes, streetlights, street trees at 4.6 |
| Sidewalk | 5.0 – 6.0 | |
| **Lot line = house origin** | 6.0 | fence/hedge here, gap at the front walk |
| Porch steps / doormat | 6.0 – 6.5 | `anchor_porch`, deck at 0.34 |
| Porch deck | 6.5 – 8.0 | |
| Front wall | ≈ 8.0 | bay window glass ≈ 7.4 |
| House body | 8 – 16.5 | |
| Back fence | 22 | far-row houses 28–45, ground ends 60 |

### Building local frame (Blender coordinates)

Origin = centre of the front lot line on the ground. The building **faces −Y**
(the street is at −Y; the body extends toward +Y). +X runs along the street.
A lot slot is 15 m wide: a one-slot building (`"lots": 1` in its catalogue)
must fit x ∈ [−7, 7]; a two-slot building (`"lots": 2` — apartments, rowhouse
blocks) has its origin at the centre of its FIRST slot and spans x ∈ [−7, 22].

The golden `house_craftsman_a` is ONE answer, not the template. **The street
must not look like one footprint repeated.** Vary, between models: width
(5.5 – 13 m), depth, storeys (1, 1½, 2, 3), roof form (front gable, side gable,
cross gable, hip, pyramid, mansard, flat with parapet, shed), where the door
sits (left, centre, right), porch type (full-width, corner, recessed, stoop,
portico, none), whether there is a driveway/garage/carport and on which side,
and how far the body sits behind its porch.

Required anchors (the game reads their positions from the model):

| Anchor | Where | Meaning |
|---|---|---|
| `anchor_porch` | x anywhere in the slot ≥ 1 m from its edges; **y ∈ [0.0, 0.6]**; z = the surface height | the doormat / top step — the delivery target. It must stay within 0.6 m of the lot line (the thrown order cannot reach further), so deep-set buildings need steps, a stoop or a front walk landing that comes forward to it. |
| `anchor_door` | at the door threshold | |
| `anchor_window` | ground point under the street-facing feature window, y ≤ 2.5, **≥ 2.6 m from `anchor_porch` along X** | penalty zone (breakable glass) |
| `anchor_mailbox` | y = −1.4, any x in the slot, ≥ 1.5 m from the porch in X | where the separate mailbox prop goes (park strip) |
| `anchor_driveway` | (x, 0, 0) — optional; omit if the building has none | driveway centre at the lot line; keep 1.4 m clear either side |
| `anchor_porchlight` | beside the door, ≈ 2.2 high | glows at night |
| `anchor_karen` | on the porch / stoop | where an NPC stands |

Two-slot buildings add `anchor_porch_2`, `anchor_door_2`, `anchor_window_2`,
`anchor_mailbox_2` for the second slot (x ∈ [8.5, 21.5]) — two separate
entrances the player delivers to — and a second `window_pane_2` node.

The porch/stoop and its steps must be clearly visible from the street and from
behind-and-above (the chase camera) — they are what the player aims at. The
feature window is a separate rigid node `window_pane` (breakable).

## Characters

One shared humanoid rig (`gb.rig.humanoid(height)`), rigid-part skinning (each
piece 100% weighted to one bone; overlap rounded parts at joints like an action
figure). Clips live in armature-only `anim_*` libraries and bind by bone name.
Clothing with a fixed colour is `M_Base` with baked colour; use `M_Cloth` only
for the single garment the game recolours, `M_Skin` for skin.

## Review rubric (score each 0–2; ship at ≥ 16/20)

1. Silhouette reads from the chase camera (behind/above) at 30 m.
2. Scale matches the table (check against the 1.75 m reference post).
3. Palette-only colour, pleasing 60/30/10 blocking.
4. Bevels catch light; no razor edges, no faceting artefacts.
5. AO grounds the form (darker in creases and near the ground), not dirty.
6. Has medium + small detail tiers; nothing paper-thin.
7. Required nodes/anchors present and correctly placed.
8. Within triangle and material budgets.
9. Sits on the ground at the origin, faces −Y.
10. Looks like it belongs next to the golden-sample assets.
