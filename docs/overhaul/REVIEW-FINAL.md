# Final review digest (lead's notes; [V] = lead verified on screen or by reproduction)

## Art direction and realism — evidence under scratchpad/rv3/
Verdict: in chase the "ghost military town" line no longer holds (L1 8, L2 6.5, L3 7.5, L4 7, L5 7.5, L6 7 out of 10); iso is weaker (5–6). What still reads as generated is a short list of loud tells.
MAJOR
1. [V] Mirrored buildings show backwards lettering (laundromat "SUDZ", "OPEN", garage "TIRES"/"AUTO") — first thing seen on L2 (`flip/flipbook-2-t05__chase.png`). Cause: `plan.js` offers mirror ±1 to every model. Fix: never mirror models with lettering (`shop_*`, `bldg_garage_a`, any with sign nodes), or un-mirror sign nodes.
2. L2 main street repeats: `shop_cafe_a` ×12 and laundromat ×9 in 900 m on the customer side; `apt_walkup_a` ×10 opposite with 18 adjacent same-model pairs; porch gaps 15.0 m CV 0.13. Fix: cap each shop model per block, lower walk-up terraces, vary awning colour/sign via variants + paint, more frontage types.
3. [V] Roadside landmarks are featureless, mis-scaled monoliths: L3 grain silos (blank brown slab over the Tudors, `crop_L3_420_silo.png`), L4 smokestack rising from a back yard un-fogged, L2 turbine looming; the backdrop shell (150–205 m) draws over real houses beyond 150 m from high cameras. `skylines.js` puts landmarks at |x| 50–62 m. Fix: move to |x| ≥ 120 m or scale down, fog by true distance, add detail, keep the shell behind real geometry.
4. Iso reads as a simulation: ~45% bare roof slabs with identical HVAC cubes + skylight, flat lime lawns, hard-rimmed see-through disc punched in roofs, rider 20–25 px and invisible at night. Fix: roof variety, rider rim/marker in iso, eave-height clip instead of a disc.
5. Traffic sits between the chase camera and the rider (white van covers the rider at the rail crossing, `flip/flipbook-4-t30__chase.png`; parcel van a third of the frame on L6). Fix: ChaseCam rises/pulls in when a vehicle crosses the camera–rider segment, or vehicles opt into the cut.
6. Night windows lit per house per storey, not per window: whole terraces identically lit (L5). `StreetLights.js:105-109`. Fix: add a window-cell term, ~45% lit, warm/cool variation.
MINOR
7. Hedges read as rows of green gravestones (separate tapered 2 m blocks) — `dress/yard.js:489`: overlap segments, one height per run.
8. Rain does not change lawns (neon lime under a storm sky; night pools on grass go lime).
9. Porch rhythm measurable: L6 left 12.6 m ± 1.0; setback mean 0.3–0.9 m on L2/3/5/6 (ruler-straight building line).
10. Cash floaters overprint into garbled strings (flagged at mid review, still there).
11. Gazette prints "NEW RECORD" on failed / zero-delivery shifts; fail page box score clipped behind the buttons.
12. L6 does not read as "bizarro" beyond the sky.
13. [V] A suburban post mailbox stands on the L2 commercial sidewalk in front of the laundromat; a newsbox sits right at the landing ring.
SOUND: house variety (24 houses + 10 city buildings, distinct silhouettes), palette consistent, no foot sliding on 12 rigs (1–5%), customers wave, night pools + wet road, no dither in chase, wires/poles/canopies never cover rider or arc, markers legible in all moods, skyline approaches, phone portrait landing ring on screen, Gazette menus strong.
NOT CHECKED: real phone GPUs, real-time motion, sound, crash/glass in isolation.
