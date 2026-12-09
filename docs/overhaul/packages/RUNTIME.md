# Runtime packages — common brief

You are one of several engineers working in parallel on GIGaBOY, a three.js
arcade delivery game ("modern Paperboy": ride down a suburban street, throw
food orders onto porches, dodge traffic). The owner's verdict on the old game
was "looks terrible, not enough to wow anyone". The foundation is now in: real
models, a sky, a chase camera. Your package makes one part of it genuinely
good. Nobody will polish your work afterwards.

## Read first

1. `docs/overhaul/CONTRACTS.md` — the whole thing. These are the seams between
   packages; signatures are fixed.
2. `docs/overhaul/STYLE.md` — the look, the palette rule, the street cross-section.
3. `docs/art/game_*.png` — the game as it is right now, both cameras, three moods.
4. Your own brief (`docs/overhaul/packages/<id>.md`) and every file you own.

## How to see what you are doing

Everything is headless and runs from a `file://` build — never open a browser,
never start a dev server. The shell is zsh. Use your own scratch directory.

```bash
export GB_SCRATCH=<your scratch dir>
node scripts/shot.mjs l1-start l3-mid golden --camera chase,iso   # PNGs in $GB_SCRATCH/shots — READ THEM
node scripts/shot.mjs mobile:l1-start --camera chase,iso          # 390x844 phone
node scripts/smoke.mjs --quick --camera chase                     # autopilot plays L1+L3: errors, NaN, leak gate
node scripts/smoke.mjs --quick --camera iso --perf
npm run build && node scripts/harness/budget.mjs                  # single-file size budget
node scripts/harness/ownership-check.mjs --package <id>
```

Add your own scenarios in `scripts/harness/scenarios/<id>.mjs` (see the README
there) — a scenario drives the game through `window.__game.debug`
(`start`, `step`, `teleport`, `spawn`, `state`, `stats`, `events` …; CONTRACTS.md,
last section). **Look at your screenshots after every meaningful change**, in
both cameras. Judge them as a player seeing the game for the first time.

## Rules

- **Ownership.** Write only the files your package owns
  (`docs/overhaul/ownership.json`) plus your scenario file. `src/core/events.js`
  and `src/game/features.js` are shared and append-only. For anything else you
  need changed — a contract, `Game.js`, `layout.js`, another package's file —
  do not edit it: describe the exact change under `contractRequests` in your
  report, and make your code work without it (feature-detect, fall back).
- **Both cameras.** Chase (perspective, behind the rider) is becoming the
  default; isometric stays as a toggle. Everything you build must work and
  look right in both, and on a portrait phone.
- **Feel is the owner's.** Throwing stays physical and skill-based — no
  auto-aim, no lock-on (the owner rejected that). Timings in seconds (how long
  you have to react, how long a throw flies) were hand-tuned: do not change
  them unless your brief says so. Along-street distances and speeds are scaled
  by `Z_SCALE` (layout.js); write new tuning in seconds or `SEGMENT`s.
- **Assets** come only from `assets.instance(name)`. Some names are still
  placeholders while the model packages are in flight: read the catalogue
  (`assets/catalog/<name>.json`) for the nodes/anchors the real model will
  have, handle `userData.gb.placeholder`, and never crash on a missing node.
- **Shared GPU resources**: GLB geometry/materials are shared. Never dispose or
  mutate them; `uniqueMaterial(mesh)` for per-instance changes; flag anything
  you share yourself with `userData.gbShared = true`.
- **Lifecycle**: every system has `reset()` and `dispose()`; the leak gate in
  the smoke test must stay flat. No per-frame allocations in hot loops.
- **Determinism**: gameplay randomness through `core/Rng.js`, never
  `Math.random`. Use `time.dt` for simulation, `time.realDt` for cameras/UI,
  `damp()` for every smoothing.
- **Budgets**: one self-contained HTML that works from `file://` (no network,
  no external files, no image assets — generate textures at runtime); no new
  dependencies; draw calls ≤ 180 on the high tier in either camera (the lot
  scenery is not batched yet — that is R2's job; do not add to the problem).
- **Colours** come from the palette (`paletteColor('group.key')` in
  `render/MaterialLibrary.js`), not ad-hoc hex, for anything in the 3D scene.
- **Git**: commit to your package branch in your worktree, explicit paths
  (`git add <paths>`; `git commit -F <file>`), author as configured, **no
  `Co-Authored-By` or other attribution lines**. Never push. Never touch
  `.dockerignore`, `Dockerfile`, `serve.mjs`, `cpp/`.

## Done means

`npm run build`, `budget.mjs`, `smoke.mjs --quick` in **both** cameras (leak
gate flat, no page errors) and `ownership-check.mjs` all pass; you have read
your final screenshots in both cameras and on mobile; everything is committed.

## Report (your final message, read by the lead)

What you built (briefly), the screenshot paths worth looking at, smoke output,
what is weak or unfinished (be plain — reviewers will play it), and
`contractRequests`: exact changes you need in files you do not own.
