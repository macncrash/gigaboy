# Asset packages — common brief

You are building 3D models for GIGaBOY with **headless Blender Python**. Nobody
will fix your models after you: what you commit ships. The bar is the golden
sample in `docs/art/` — look at those PNGs before you start.

## Read first (in this order)

1. `docs/overhaul/STYLE.md` — the art direction, hard rules, scale table, rubric.
2. `assets/blender/README.md` — the pipeline, the `gb` API, Blender 5 traps.
3. The worked example nearest your job:
   `assets/blender/assets/house/house_craftsman_a.py` (+ `lib/gb/kit_house.py`),
   `assets/blender/assets/veh/veh_sedan.py`, `veh_ebike.py` (+ `lib/gb/kit_vehicle.py`),
   `assets/blender/assets/char/char_rider.py` (+ `_toy.py`),
   `assets/blender/assets/anim/anim_rider_ebike.py` (+ `_rider_anim.py`),
   `assets/blender/assets/prop/prop_mailbox_a.py`, `tree/tree_oak_a.py`.
4. Your catalogue contracts: `assets/catalog/<asset>.json` — size, triangle and
   KB budgets, required node names, anchors, clips. These are what the game
   code is written against.

## The loop (per asset)

```bash
npm run assets:one -- <name> --preview      # Blender -> GLB -> optimise -> validate; PNGs in assets/previews/<name>/
npm run assets:lineup -- <name> --out <scratch>            # the real game materials + lighting, 2x2 turntable
npm run assets:lineup -- --out <scratch>                   # every asset + a true-scale line-up per category
npm run assets:lineup -- --street chase,porch,high --out <scratch>   # the street scene (houses: add --house <name>)
```

**Read your PNGs** (Read tool) after every build. Judge them as a player would
from the chase camera (behind and above, 5–40 m away) and from the high
isometric view. Compare against the golden sample side by side in the line-up.
Iterate until the model is something you would be proud to ship; at least three
look-fix rounds per hero asset.

## Rules

- **Ownership.** Write only: your asset scripts, your `assets/glb/<name>.glb`,
  your `assets/catalog/<name>.json`, and private helper modules named
  `_<package id>_<something>.py` (e.g. `_a3_turret.py`) inside your asset folders. Do **not** edit `assets/blender/lib/gb/*`,
  other agents' assets, shared `_*.py` helpers that already exist, anything in
  `src/`, `scripts/`, or `docs/`. Need a library change? Work around it locally
  and list it under `contractRequests` in your report.
- **Catalogue.** You may correct `size` to what you built and raise `tris` /
  `maxKb` by up to 20% when a hero asset needs it (say why). You may **not**
  rename or drop required nodes, anchors, clips or paint slots. You may add
  anchors. Coordinates in the catalogue are three.js space (x, y up, z = −BlenderY).
- **Materials.** Only the closed library in STYLE.md, colours only from
  `assets/art/palette.json`. No textures, no transparency. Paint slots:
  `M_Siding`/`M_CarPaint`/`M_Cloth` = A, `M_Trim` = B, `M_Roof` = C, `M_Skin`.
- **All sides finished.** The camera sees backs and roofs. Bake AO.
- **Moving parts** are separate named nodes with pivots at the hinge/axle;
  pivots that have children must be empties (README, last section).
- **Determinism.** Seeded `ctx.rng` only; a rebuild must give the same bytes.
- **Environment.** Shell is zsh. Blender is `/usr/local/bin/blender` (5.3). Never
  open a GUI or a browser; everything runs headless. Use your scratch directory
  for throwaway renders. Do not start dev servers.
- **Git.** Commit to your package branch in your worktree with explicit paths
  (`git add <paths>`; `git commit -F <file>`), author as already configured, **no
  `Co-Authored-By` or other attribution lines**. Never push. Never touch
  `.dockerignore`, `Dockerfile`, `serve.mjs`, `cpp/`.

## Done means

- `npm run assets:check -- <all your names>` prints ✓ for every asset, no ✗.
- You have read the final previews and the in-engine turntable of every asset,
  and scored each on the STYLE.md rubric. Ship ≥ 16/20; below that, keep going.
- Everything is committed on your branch.

## Report (your final message)

For each asset: tris, KB, rubric score with the points you lost and why, paths of
the preview PNGs worth looking at. Then: anything not done, catalogue changes you
made, `contractRequests` (library/pipeline/contract changes you want), and any
bug you hit. Be plain about weaknesses — a reviewer will look at the same images.
