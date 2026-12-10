# S1b — dressing the street: lived-in, uneven, wired up (runtime, step 2)

Read first: `WAVE2.md` (the owner's verdict — it is the acceptance test),
`RUNTIME.md` (working rules), `CONTRACTS.md` (incl. "Added for wave 2":
variant parts, opt-in occlusion), `S1-notes.md` (placement notes for ~95 new
props, trees, vehicles and the nine houses' `var_*` parts), `REVIEW-MID.md`.

**You own:** `src/world/street/Scenery.js`, `src/world/street/kit.js`,
`src/world/street/Ground.js`, `src/world/street/Batcher.js`, new files under
`src/world/street/dress/**`, `scripts/harness/scenarios/s1b.mjs`. A sibling
agent (S1a) is reworking the plan (`plan.js`, `Lots.js`: districts, which
building where, colours, lot sizes) at the same time — do not edit those.
Build against the parcel fields that exist today (`model, scheme, roof,
setback, deep, fence, seed, district, corner, units, z0, z1, originZ, depth,
mirror`); treat any other field as optional. Unknown district names must fall
back to sensible defaults (S1a is adding city districts).

## The problem you are solving

Every lot is composed the same way: one fence type, one mailbox, one hedge,
the same oak in a colonnade, an empty lawn, nobody home. About 95 new models
exist to fix that and none of them is on the street yet.

## Must do

1. **Households.** Each parcel gets a personality from its seed (pure
   function, e.g. `dress/households.js`): family with kids, keen gardener,
   older couple, cookout, renovation, neglected, just moved in, plain,
   student rental, vacant… weighted by district. The household decides the
   props (sets in `S1-notes.md`), the upkeep of lawn and beds (trim / patchy
   / overgrown / dry), the boundary (picket + gate, iron, brick wall, stone
   wall, chain-link, board fence, hedge, tall hedge, none), the mailbox
   (a/b/c), what is on the driveway, bins out or not. Most households are
   *plain with one or two tells*; a few are loud. Never two identical lots
   in view.
2. **Variant parts.** Turn `var_*` nodes on and off per parcel from its seed
   (`assets.info(name).variants`, `userData.gb.nodes`). Batching must keep
   working: a variant combination is part of the batch key or the parts are
   batched separately — measure draw calls.
3. **Outbuildings and vehicles.** Garages at the end of driveways, carports,
   sheds; cars, SUVs, wagons, a work truck, a camper, a covered car in
   driveways and carports (varied paint, mostly ordinary car colours);
   bicycles against fences. **No parked vehicle in the carriageway the
   player rides** (the road between the kerbs is gameplay space; hazards own
   it). Cross streets, driveways, forecourts and parking pads are fine.
4. **Public street.** Utility poles down one side with sagging wires between
   them and service drops to houses (thin tube or ribbon geometry, one draw
   call per chunk; they must not hide the throw arc or porch targets — keep
   them above the view corridor and check both cameras); streetlights of both
   kinds at irregular but plausible spacing; stop and street-name signs at
   cross streets, speed and no-parking signs, storm drains at the kerb,
   manholes, fire call box, electrical boxes, hydrants. On city districts:
   bus stop, benches, newsboxes, parking meters, bollards, bike racks, street
   planters, public bins, dumpsters in alleys. Cones and barriers round road
   works.
5. **Trees and planting that grew, not were placed.** Nine tree models from
   4 m to 11 m: mixed species and ages, gaps, a stump where one came down,
   one giant per block, saplings in fresh strips, yard trees off-centre;
   bushes and hedges of four kinds; flowerbeds against house fronts. No
   colonnade. Trees must not hide the next porch target from the chase
   camera — use the occlusion opt-in or keep crowns clear of the sight line.
6. **Ground with history.** Asphalt patches, cracks and utility cuts, faded
   and re-painted markings, oil stains on driveways, worn lawn at corners,
   dirt strips, cracked or heaved sidewalk slabs, different driveway
   materials. Zero shipped bytes (procedural / vertex colour / the detail
   canvas), and flat for gameplay: nothing changes collision or ride height.
7. **Fix what the mid review left**: rowhouse / walk-up blank end walls and
   plain roofs where the street can fix them (end-of-terrace gets a neighbour,
   a tree, a wall, or a painted gable sign), no prop inside a porch target,
   landing or driveway apron; nothing in the throw corridor between kerb and
   porch target that would block or hide a fair throw.

## Budgets (they gate)

Draw calls ≤ 180 at the high tier in chase (today 123–165) and ≤ 110 in iso —
you will need to batch aggressively and cull small props by distance; phone
tier drops the small clutter first. Leak gate flat. `gigaboy.html` ≤ 6 MB.
Every prop is placed deterministically from the level seed.

## Must not

- Change where buildings stand, order targets, mailboxes' catch positions,
  or any gameplay number. Smoke results must stay identical to the baseline
  you measure before starting (same deliveries, times, hits per level).

## Prove it

`npm run build`, `budget.mjs`, full smoke
`node scripts/smoke.mjs --levels 1-6 --camera chase,iso` (exit 0, outcomes
identical to baseline, draw calls reported), `ownership-check --package S1b`.
Before/after pairs at the same spots on all six levels in both cameras, a
phone shot, a night shot; close-ups of ten different lots with the household
named. Read your own images against the owner's sentence and say which
frames could still be a training simulator.

## Since this brief was written (merged; read the code)

- **B3 changed your files** (marked `// B3`): `Batcher.js` wraps batch
  materials with `streetLit(...)` (light pools, lit windows per house via a
  `'M_Glass|bldg'` batch, per-material `tint` maps); `Ground.js` wraps its
  materials with `streetLightMaterial(..., {wet, damp})`; `Scenery.js`
  places lamps through `_streetlight(...)` and `_porchLamp(...)`, which
  register lights with `render/StreetLights.js` (some lamps are out or
  flicker, some porches dark). **Keep those hooks**: every lamp you place —
  including `prop_streetlight_b`, the bus stop, shop signs with `glow_*`
  nodes, the call box — goes through them or calls `streetLights.add`.
  Wet-road reflections and night pools must still work on anything you add
  to the ground.
- B3's request to you: let `Batcher` adopt the occluder variant itself
  (`CameraDirector._adoptOccluders` currently re-wraps batch materials that
  lack `GB_OCCLUDER`; `streetLit` preserves the defines as a workaround).
- Shops and civic buildings (`shop_*`, `bldg_*`) are registered as buildings.
  `bldg_garage_a` has `door_roll` and `anchor_driveway`; `prop_garage_a` has
  `door_roll` — open some, part-open others.
- Night matters: households should show in the dark too (which windows are
  lit, a TV flicker, porch light on for the customer, a garage light).
