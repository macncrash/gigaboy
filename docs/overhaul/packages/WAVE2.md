# Wave 2 — what the owner said, and what it means for every package

The owner played the checkpoint-2 build. His words:

> "the problem is all the street's houses seem too much the same like it was
> made for a ghost military town for a simulation, not a real suburban
> neighborhood street or city street."

He confirmed that "it needs to be much harder" meant **push much harder on
variety and realism**, not difficulty. He also asked for PlayStation controller
support and the online high-score system from his other games. The neon player
colours stay.

Read that sentence as three separate failures, all still present:

1. **Too much the same.** ~17 building models, one geometry each, in pastel
   paint; one fence, one mailbox, one hedge, one oak in a colonnade; every lot
   composed the same way. Real streets have dozens of house types, additions,
   garages, different ages and states of upkeep.
2. **Ghost town.** Nobody lives here: no people, pets, parked cars, toys,
   garden hoses, bins out, washing, lights in some windows and not others.
3. **Made for a simulation.** Everything is clean, level, evenly spaced and
   evenly lit. Real streets have utility poles and wires, signs, cracked
   paving, patchy lawns, mature and young trees, a corner shop, a house being
   renovated, a car on blocks.

Every wave-2 package is judged against that sentence. If your screenshot
could be a training simulator, it is not done.

Working rules are unchanged: `RUNTIME.md` (runtime packages) and `ASSETS.md`
(model packages). Features ship behind a flag in `src/game/features.js`
(append-only; default **on** unless your brief says otherwise — the owner has
approved wave 2). The mid-review findings are in `docs/overhaul/REVIEW-MID.md`.

Since those briefs were written: the single-file budget is 6 MB (2.45 MB used);
`house`/`apt`/`shop`/`bldg` models may use up to 7 materials; buildings stand
at varied setbacks (the street moves the whole model back and adds a stoop at
the lot line — your model still follows "Building local frame" in STYLE.md);
moving parts keep their pivots through optimisation (`assets/blender/README.md`).
