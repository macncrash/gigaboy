# Contributing to GIGaBOY

Thanks for wanting to hack on GIGaBOY. It is plain ES modules and three.js —
no framework, no TypeScript, no game engine — so it is an easy codebase to
jump into. This guide covers setup, how the code is organised, the headless
harness that stands in for a test suite, and recipes for the common additions.

## Setup

Requires [Node.js](https://nodejs.org/) 22+ and npm. Blender is **not** needed
unless you change a model: the built GLBs are committed.

```bash
npm install
npm run dev        # dev server with hot reload at http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server. Exposes `window.__game` for debugging. |
| `npm run build` | Production build → one self-contained `dist/index.html`. |
| `npm run bundle` | Build + copy to `gigaboy.html` for sharing. |
| `npm run check` | Build + size budget + quick smoke run. |
| `npm run smoke` | Autopilot plays every level headlessly (see below). |
| `npm run shot -- <scenario…>` | Deterministic screenshots of named scenarios. |
| `npm run assets` / `assets:one -- <name>` | Rebuild models with headless Blender (needs Blender 5.x on `PATH`, or `BLENDER=/path/to/blender`). |
| `npm run assets:check` | Validate every GLB against its contract in `assets/catalog/`. |
| `npm run assets:lineup` | Render every model through the real in-game materials. |

Match the surrounding style: small modules, plain functions and classes,
comments that explain *why*.

## How it fits together

`src/main.js` only boots: it loads styles, unpacks the asset pack, builds the
`Game`, binds audio and mounts the screen flow. The fixed seams between modules
(asset names, events, hazard definitions, camera API, debug handle) are written
down in [docs/overhaul/CONTRACTS.md](docs/overhaul/CONTRACTS.md); the art rules
are in [docs/overhaul/STYLE.md](docs/overhaul/STYLE.md).

- **`core/`** — `EventBus` + the event catalogue (`events.js`), `Time` (dt,
  pause, slow-motion), `Rng` (seedable), `Quality` (tiers + automatic
  step-down), `math`. `Debug.js` and `Autopilot.js` exist only in dev and
  harness builds.
- **`engine/`** — generic systems: `Spawner`, `Particles`, `dispose`
  (ownership-aware disposal, `uniqueMaterial`). These never import the game.
- **`assets/` + `placeholders/`** — every model comes from
  `assets.instance('<name>', { paint })`. GLBs are packed into the HTML at
  build time; a name with no GLB falls back to a procedural placeholder so the
  game is always whole. Gameplay reads anchors, nodes, colliders and clips
  from `userData.gb`.
- **`data/`** — content: levels, vehicles, upgrades, power-ups; the saved
  profile and the local leaderboards.
- **`world/street/`** — the street. `plan.js` lays out each level from a seed
  (districts, parcels of different widths and setbacks, corner lots, alleys,
  cross streets, rails, which houses are customers) with hard guarantees (gap
  between orders, clearances, reachability). `Lots.js` turns parcels into
  delivery targets; `Scenery.js` + `dress/` place buildings, households' yard
  clutter, the public street and trees; `Batcher.js` merges it all into a few
  draw calls; `Ground.js` builds road, kerb, sidewalk and lawns.
- **`world/ambient/`** — people, customers, birds, sprinklers.
- **`gameplay/`** — rules. `Session` owns score, stars, ammo, time and combo
  and emits the gameplay events; `Throws`, `Hazards` (+ one file per hazard in
  `gameplay/hazards/`), `Pickups`, `Trains`, `Breakables` simulate and call
  into it.
- **`render/`** — `Renderer`, `Atmosphere` and its per-level presets (time of
  day, weather), `Sky`, `Rain`, `StreetLights`, `ShadowRig`, and `camera/`
  (`CameraDirector` with `ChaseCam` and `IsoCam`; **C** toggles).
- **`fx/`, `audio/`, `ui/bindings.js`** — subscribe to bus events for shake,
  particles, sound and floating text. Gameplay never calls them directly.
- **`input/` + `game/Input.js`** — keyboard, touch and gamepad merged into
  intents (steer, throw, boost, brake); `input/hints.js` picks the glyphs for
  the device last used.
- **`ui/`** — DOM overlay: `flow.js` (screen state machine + hotkeys), `Hud`,
  `TouchControls`, `screens/`, and `gazette/` (the newspaper kit).
- **`game/`** — `Game.js` is the composition root and frame loop;
  `features.js` holds feature flags (new features ship behind one).

One frame (`Game.frame`): tick time → power-up timers → rider → street
streaming → throws → hazards → pickups → trains → ambient life → camera,
atmosphere, fx → win/lose checks → render. Every system has `reset()` and
`dispose()`.

## The headless harness

There is no unit-test runner; the game is checked by playing it. Harness builds
expose `window.__game.debug` (`start`, `step`, `teleport`, `spawn`,
`setCamera`, `autopilot`, `state`, `stats`, `events`, `flow`…); the production
build strips it. The scripts build a harness bundle into a scratch directory
(`GB_SCRATCH`, default under the OS temp dir) and drive it from `file://` in
Puppeteer's own headless Chromium — no dev server, no ports.

| Command | What it does |
| --- | --- |
| `node scripts/smoke.mjs --levels 1-6 --camera chase,iso` | An autopilot plays each level at a fixed timestep. Fails on page errors, NaNs, a level that can't be completed, any non-local request, or GPU memory that grows across shifts. Prints orders, time, hits, misses and draw calls (main and main + shadow). |
| `… --human` | Same, with a human-ish pilot (sees hazards late, throws with timing noise) over five noise seeds — the fairness check. |
| `… --features -fairMisses` | Turn a feature flag off (or `name` to turn one on) for the run. |
| `… --quick` / `--perf` | One short level / frame-time percentiles. |
| `node scripts/shot.mjs <scenario…> --camera chase,iso [--grid]` | Screenshots of named scenarios into `$GB_SCRATCH/shots`. `flipbook:<level>` is a frame every 5 s of an autopilot run; `mobile:<scenario>` runs any scenario at phone size. Package scenarios live in `scripts/harness/scenarios/*.mjs` (see the README there). |
| `node scripts/harness/budget.mjs` | Fails if the single file exceeds 6 MB. |

**Look at the screenshots.** Most regressions in this game are visual, and a
passing smoke run says nothing about a sign rendered backwards.

On Apple Silicon with an x64 Node, set `GB_CHROME` to an arm64 Chrome (the
harness auto-detects Puppeteer's `mac_arm` build).

## Recipes

### Add a hazard

1. Create `src/gameplay/hazards/<kind>.js` default-exporting a definition (copy
   `roomba.js` for something simple, `dog.js` for a state machine):

   ```js
   export default {
     id: 'pinata', label: 'PIÑATA', model: 'bot_pinata', radius: 0.5,
     damage: { stars: 1, cost: 10 },     // or { fatal: true } / { knockdown: true, cost }
     visibleAhead: 110, activateDz: 45,  // drawn early, dangerous late: no pop-in, same decision time
     spawn(ctx, at) {                    // at = { z, side }
       const mesh = ctx.assets.instance(this.model);
       mesh.position.set(at.side * 2, 0, at.z);
       ctx.root.add(mesh);
       return { mesh, radius: this.radius, update(dt) { /* animate */ } };
     },
   };
   ```

   It is picked up automatically (`import.meta.glob`); no shared file changes.
2. Add the id to the `hazards: [...]` array of the levels that should use it in
   `data/levels.js`, and a name for its warning chip in `ui/bindings.js`.
3. Rules of the house: every hazard is announced and its warning stays up
   until it has passed; nothing fatal in the first 15 s of a shift; there must
   always be a way past. Check with `node scripts/smoke.mjs --human`.

Collision, shield and star power, combo reset, penalty text, sound and shake
all come from `Session.hazardHit` and the bus bindings.

### Add or change a model

Models are Python scripts for headless Blender, built on the small `gb`
helper library (`assets/blender/README.md` documents it).

1. Write `assets/catalog/<name>.json` (the contract: size, required nodes and
   anchors, triangle budget) and `assets/blender/assets/<category>/<name>.py`
   (defines `build(ctx)`).
2. `npm run assets:one -- <name> --preview`, look at the previews, iterate.
   Colours come only from `assets/art/palette.json`; materials only from the
   closed list in STYLE.md; no image textures.
3. `npm run assets:check` must pass; commit the script, the contract and the
   GLB. Names starting `house_`, `apt_`, `shop_` or `bldg_` are picked up as
   street buildings; add the model to a district's weights in
   `world/street/plan.js` to see it on a street. Give variant parts a
   `var_<what>` node name and the street will vary them per lot.
4. A building with lettering on it must be listed in `LETTERED` in `plan.js`
   so it is never mirrored.

### Add an in-run power-up

1. Add an entry to `POWERUPS` in `data/powerups.js` (`id, name, icon, color,
   duration, blurb`). It will spawn on the road and get a HUD chip.
2. Wire its effect in `gameplay/Session.js`, following `energy` / `star` /
   `cash` / `shield` / `magnet`.

### Add a level

Append an object to `LEVELS` in `data/levels.js`:

```js
{
  name: 'Level 7 — …',
  preset: 'sunset',      // render/presets.js: time of day + weather
  item: 'Something Orders',
  target: 40,            // deliveries to win
  speedScale: 1.5,       // 1.0 = base ride speed
  deliverSide: null,     // 1 = one side of the street, null = both
  timeLimit: 95,         // seconds
  invertSteer: false,    // mirrored controls
  trains: false,         // level crossings
  hazards: ['roomba', 'sedan', /* … */],
}
```

and give it a street in `world/street/plan.js` (which districts, in what
order). Then run `node scripts/smoke.mjs --levels 7 --human`: if a human-ish
pilot cannot finish it, it is too hard.

## Before you open a PR

- `npm run check` passes, and `node scripts/smoke.mjs --levels 1-6 --camera
  chase,iso` for anything touching gameplay, the street or rendering.
- Play it in `npm run dev`, with a controller if you touched input.
- For anything visual, attach before/after screenshots (`npm run shot`).
- **Keep the single file working**: no external runtime assets (images,
  fonts, audio files, CDN scripts). Textures are generated, audio is
  synthesized, models are packed in — on purpose.
- Throwing stays physical: no aim assist.
- Runtime dependencies stay minimal (three.js and fflate).

Have fun, and don't break the Cybertruck.
