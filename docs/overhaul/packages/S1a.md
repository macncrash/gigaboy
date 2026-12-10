# S1a — the street plan: who builds what, where (runtime, step 2)

Read first: `WAVE2.md` (the owner's verdict — it is the acceptance test),
`RUNTIME.md` (working rules), `CONTRACTS.md` (incl. "Added for wave 2"),
`S1-notes.md` (what the model builders delivered), `REVIEW-MID.md`.

**You own:** `src/world/street/plan.js`, `src/world/street/Lots.js`,
`scripts/harness/scenarios/s1a.mjs`, and the `customersOnly` line of
`src/game/features.js`. A sibling agent (S1b) is rewriting how lots are
*dressed* at the same time in `Scenery.js`, `kit.js`, `Ground.js`,
`Batcher.js` and `src/world/street/dress/**` — do not edit those; put what you
need from them in `contractRequests`.

## The problem you are solving

The plan today chooses among ~17 buildings with 4–6 pastel schemes each, lays
every district out the same way, and the result reads as "a ghost military
town made for a simulation". There are now **about 45 buildings** (nine new
houses with variant parts, city buildings — see `S1-notes.md`) and a palette
with muted, weathered colours (`assets/art/palette.json`: siding chalk, bone,
greige, stone, taupe, tan, khaki, olive, denim, slateblue, oxblood, brickred,
graphite, dustyrose, wheat; trim black, hunter, blackgreen, oxblood, grey, tan,
brown; roof galvanised, asphalt, weathered, redtin, black, cedar; door black,
forest, orange, white, wood, plum). Make the plan produce streets a person
would recognise as a real place.

## Must do

1. **Every building is used, in districts that make sense.** Rework
   `DISTRICTS`/`CHARACTER`/`OPENING` around real street types. At least:
   a 1920s bungalow street; a Victorian/foursquare street; a post-war
   ranch/split-level subdivision; a **city main street** (shops with flats
   over, brick apartments, rowhouse terraces, the church, the garage — tight
   or zero side yards, little or no setback); a **working-class city
   residential block** (shotguns, rowhouses, duplexes, walk-ups, a corner
   shop); a leafy mixed street with big lots; and the eclectic mix. Districts
   must differ in lot width, side yards, setbacks and how often gaps occur —
   not only in the model list. Each level still opens on its own street type;
   later blocks change. A corner shop or a church may appear in a residential
   district, rarely, the way they do in real towns.
2. **Real colour.** Per-model scheme lists drawn from the whole palette with
   weights: most real houses are white, cream, grey, tan, muted blue/green;
   a few are bold. Brick buildings keep quiet trim. Roofs mostly
   asphalt/charcoal/weathered, some red tin, slate, cedar. Add a door colour
   to the parcel (`p.door`, a palette key) if the model has a paintable door
   slot — otherwise skip. Avoid the same model **or** the same siding colour
   on adjacent parcels and directly across the street; allow deliberate
   repeats only for terraces (a rowhouse run shares a model and varies
   colour) and builder-tract streets in the post-war district (same model,
   mirrored and recoloured — that is realistic there, at most 3 in a row).
3. **Irregularity in the lots.** Lot frontage, side yards and setbacks vary
   per parcel within the district's range; some deep lots, some houses close
   to the street; an occasional vacant lot, double lot, flag lot driveway, or
   small park. Keep every existing guarantee: order targets on one side never
   closer than `MIN_GAP`, the porch-target reach rules, the rail and cross
   street clearances, the first order after `FIRST_ORDER_T`.
4. **Customers only.** Make `features.customersOnly` work on every two-sided
   level and turn it on by default: only marked customers are orders, a clean
   run is not fined for porches a rider could not reach, and the autopilot
   smoke passes levels 1–6 in both cameras with the flag on (today L5 fails
   on time, 32/38). Fix it in the plan (customer spacing/density/side runs),
   not by changing level targets or time limits, and not by making throws
   easier. One-sided levels (1–2) are unchanged in rules.
5. **`lot.driveway`** — expose each lot's driveway rectangle (world x/z
   extents, or null) on the lot object so hazards can use the real one.
6. **Expose what the dresser needs** on each parcel, as plain data: `district`,
   `corner`, `seed` (already there), plus `lotDepth`/frontage extents if not
   derivable. Do not consume extra random numbers in a way that makes the
   layout depend on dressing choices.

## Should do

- More cross-street and block-length variety; a dead-end or T-junction look
  where a cross street exists on one side only.
- Per-level identity: write down, in your report, what each level's street
  *is* (e.g. "L2: a city main street at noon").

## Must not

- Change level targets, time limits, throw physics, hazard timing.
- Break determinism: the street is a pure function of the level seed.

## Prove it

`npm run build`, `node scripts/harness/budget.mjs`, **full smoke**
`node scripts/smoke.mjs --levels 1-6 --camera chase,iso` (exit 0 with
customersOnly on), plus `--seed` runs on two other seeds for levels 3–6;
`ownership-check --package S1a`. Flipbooks of all six levels in chase and a
high "street survey" shot per level (add scenarios); a table per level:
distinct models seen in the first 600 m, longest run of one model, longest
run of one siding colour, order count and mean gap. Read your own images and
say honestly which level still looks like a simulation and why.
