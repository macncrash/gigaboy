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

## New player — evidence under scratchpad/rv1/ (play.mjs, p/*.log, f/frames/*)
Verdict: looks good in motion, menus read as finished, throwing is still physical. Biggest problem: level 5 and up cannot be passed by a human with ordinary timing; second, small HUD/camera lies.
MAJOR
1. L5 (and 4/6) is a bot-only time trial. Perfect autopilot L5: 38/38 at 90.1 s of 95 (94.7 s never boosting), still missing 8–10 orders. With a human-ish model (hazards known 0.5 s late, throws 0–100 ms late): L5 passes one seed at 90.5 s and fails the other 37/38; L6 27/30 and 23/30; L4 passes at 88–94 s. Throw window ≈ 0.34 s at L5 speed; the player must land ~80% of every order offered. **Level targets and time limits are the owner's hand-tuned numbers — do not change them without him; make it fairer by other means and put the numbers in front of him.**
2. [V: `ui/bindings.js` life 1300] Hazard warnings expire (1.3 s) long before the hazard arrives (leads up to 4–4.8 s) and are replaced by lesser ones: L4 left kerb "CYBERTRUCK AHEAD" at 2.2 s, replaced by "MINIVAN AHEAD" at 4.5 s, death at 6.3 s. Fix: keep the chip until the hazard passes / for its lead; a fatal one is never displaced.
3. One-hit kill in the first 6–10 s of L3/L4/L5 for a player hugging a kerb (cybertruck settles at x 2.0, half-width 0.95; lane edge 3.2 leaves no room on that side); at night it is indistinguishable from other headlights on arrival. Fix: no fatal hazard in the first ~15 s; amber flashers until it passes; leave a rideable gap on the kerb side.
4. [V: smoke shows the bot nipped twice on L1] The dog is a near-guaranteed hit, even on level 1: bot nipped 2 of 3 (L1), 2 of 5 (L4), 2 of 6 (L6); always-boosting still nipped once. It nips from behind the camera after its chip has expired; on L1 only a boost outruns it and nothing says so. Fix: no dog on L1 (or slower than base speed there), a rear cue (bark arrow), chip stays while it chases, steering away should also shake it.
5. [V: smoke misses 5/4/4/7/8/14] "Customers only" still cannot give a clean run: the perfect bot misses 4–14 per level; orders come every 1.06–1.48 s against a bag of 5, misses cluster at restocks. Fix: an order only counts as missed if the rider had something to throw (or space customers/crates to the bag size).
MINOR
6. Parcel van parked by a level crossing fills ~45% of the chase view for 2+ s (same as art finding 5). Fix: vehicles in the occlusion cut / no parked van in the stop zone before a crossing.
7. Side chip wording "order is left · hold [A] RIGHT >" reads as one instruction (`Hud.js:247-248`).
8. Cash floaters overprint; train death toast says "-$0"; Gazette deck breaks "–" from "$16.00"; pad toast overlaps the Controls header.
9. Name screen: Esc drops focus to body without going back; arrows trapped in the text field.
10. Iso on dusk/night: rider ~25 px, wires cross it, murky. features.js comment still says portrait phones always chase.
INFO: `start({seed})` does not change a run (streets come from the level) — fine, but the option is dead.
SOUND: intro card glyphs right on keyboard / PlayStation pad / phone; keyboard-only and pad-only flows have no dead ends; telegraph leads ≥ 2.9 s for every hazard (drone ring 2.66 s); no double counting; "BUMP!" pops at the rider now; no z-fighting or floating cars.
NOT CHECKED: audio, real touch/phone GPU, symmetric timing error, each crash type as sequences.

## Correctness, performance, leaks — evidence under scratchpad/rv2/ (run.mjs + t/*.js, input.mjs, online.mjs, leak.mjs, single.mjs)
Verdict: mechanics much sounder than at mid review (double-count fix holds under every stress, street deterministic, no leaks, single file robust). Two real problems.
MAJOR
1. [V: `hazards/dog.js:151`] The dog never waits at the kerb: `if (g.position.z - r.z < ENGAGE)` is true the frame after it bolts (the dog is ahead, so the difference is negative), so it is in `chase` (harmful) for the whole approach and meets the rider head-on from 45 m. L1 and L3: hits 5 of 7 rider strategies (only full boost or weaving escape). Fix: `r.z - g.position.z < ENGAGE`, then re-check its reach at the kerb (x 3.95, hit radius 1.1).
2. The "≤180 draw calls" figure omits the shadow pass (three resets `info.render` after `shadowMap.render`): L4 high chase is 175 main + 101 shadow ≈ 275; L5 174 + 108. Smoke, `debug.stats()` and the people governor (`Ambient.js:35` CALL_LIMIT 177) all read the post-reset number. Biggest costs at the L4 peak: train crossing 47 main + 33 shadow (loco/car lod0_1..3; signals 8 primitives each), parcel van 16 + 13, minivan 12, cybertruck 8 + 8; the street itself is ~6 batches. Low tier at boot has no shadow pass (170); a runtime step-down keeps shadows. Fix: merge hazard/train/signal primitives per material, no castShadow on small vehicle parts, measure total draws (`info.autoReset = false`), let a step-down shed shadow casters.
MINOR
3. [V: `Input.js` clears `_keys` only in disable()] A held key sticks after the window loses focus (steer pinned until tapped again; first Space eaten). Fix: clear on blur/visibilitychange/pause.
4. Corrupt profile `run.scores: null` → `startsNewRun` throws at `flow.js:682` → blank screen, level 1 cannot start; missing `run.stars` silently stops campaign totals; `tips: "50abc"` concatenates; `levelIndex`/`upgrades` not coerced. Fix: validate/coerce in `profile.js`, wrap in `safe()`.
5. [V: `Gamepad.js:44` BACK_TEXT matches "done"] First-run name screen: Circle saves the half-typed name and goes on. Fix: `data-pad-back` on "Later" / drop `done` from BACK_TEXT.
6. Online (off): a lost response submits the same run twice (`ScoreClient.js:269-273`; treat 409 on own ticket as delivered / idempotency key); offline queue silently drops oldest past 20.
7. [V: `Targets.js:228`, `ring.js:56`] Transparent DoubleSide rings draw twice and re-resolve their program every frame (~11 KB/frame garbage). Fix: FrontSide or `forceSinglePass`.
8. L5 margin 90.06 s of 95.
9. By reading: `flow.js:125` any settings change with Quality "auto" undoes an automatic step-down; `leaderboard.js:64` v1 migration files "Level 99" on the L6 board.
SOUND: 0 double counts over 24 stress runs; plan identical across seed/boost/hazards-off; same-side order gap ≥ 12 m, first order 8.5–10.9 s, all porches reachable, orders ≥ 8.1 m from cross streets and ≥ 6.9 m from rails, to 2.6 km; with customersOnly OFF the perfect bot misses 16–35 on L3–L6 (off state not viable); no leaks over 24 shift + menu round trips; audio nodes flat at 79, context suspends when hidden, no AudioContext is survivable; online flag off = zero requests even with stale state; against the mock: signing/nonce/queue/backoff correct, token never in profile or URL; single file boots from file:// with localStorage blocked, readable message without WebGL/WASM, survives context loss; hazards hit at most once; people governor never engaged; pad disconnect/reconnect/remap fine; M3 frame p50 16.7 ms, p95 18 ms.
NOT CHECKED: real phone GPUs, real controllers, how the audio sounds, iOS/Safari.

## Phone, controller, single file — evidence under scratchpad/rv4/ (scripts in the dir, shots in out/)
Verdict: no blockers. Every screen reachable by touch and by pad alone at 320×568 … 844×390; glyphs right for PlayStation and Xbox everywhere; zero network; survives every injected failure. Weakest: the first minute on a weak device.
MAJOR
1. On a weak GPU the automatic step-down takes ~18 s at 5–13 fps (`Quality.js` HITCH_MS 250 discards every frame slower than 250 ms, so the window barely fills). SwiftShader L4 portrait iso: high p50 250 ms, medium 159 ms, low 35 ms. Fix: count slow frames when the median is already over budget / step straight down at > 2× budget; consider starting coarse-pointer DPR ≥ 2.6 devices lower.
MINOR
2. [V: `Scenery.js:254,260` reads `globalThis.__game`, set only by Debug.js] In the shipped file street clutter ignores Settings → Quality and the runtime step-down (follows boot detection only). Fix: pass `game.quality` to Street/Scenery.
3. 320×568: the throw-side chip covers the landing marker in 54% of throw-window frames on L4 (`hud.css:561-563`).
4. Portrait default camera (iso) now shows the next porch less than chase at 390×844: L4 73% vs 97%, L5 85% vs 94%; marker 100 vs 98. The reason for forcing iso in portrait no longer holds (`CameraDirector.js:66-73`).
5. A pad with slight stick drift (0.25 vs deadzone 0.22) takes over: touch steering ignored, keyboard hints flip back to pad glyphs, rider drifts 1.08 m in 4 s (`Input.js:116`, `Gamepad.js:221`). Fix: last-used device or larger magnitude; "used" needs a real deflection (> 0.5) or a button; larger/rescaled deadzone.
6. Non-standard pad mapping (Firefox-style raw DualSense) read as standard: Cross dead, Square acts as Cross, D-pad dead. Fix: check `gp.mapping`; remap known Sony/Microsoft raw layouts or show "controller not recognised".
7. Storage full (setItem throws, getItem works): profile resets after every shift (`profile.js:124`, `leaderboard.js:24` prefer the in-memory copy only when getItem throws).
8. Landscape notch: HUD panels under the notch (hud.css `.hud-bar` needs safe-area padding).
9. "GRAB A CRATE" note runs under the pause button at 320/360 px and landscape.
10. Mailbox-bonus bell pitched to 28–75 kHz at high combos (`audio/sfx.js:69`, `synth.js:259`).
11. Circle on the name screen accepts the name (same as correctness 5).
12. Load: file 4.95 MB (3.14 gzip); load → menu 616 ms at 1× CPU, 2.39 s at 4×, 3.52 s at 6× (longest task 2.04 s); tap → first frame 249 ms / 551 ms / 1.08 s. Loading cards paint first. 4.6× slower than at mid review.
13. 30 Hz-capped device steps down at 5.7 s and restores at 11.2 s.
14. Touch targets under 44 px: leaderboard level tabs 36×44, Controls "Change" 125×40; Settings "CAM" caption 9.8 px, Controls "fixed" 11.5 px.
SOUND: all menus by touch at six sizes; touch buttons never overlap, multi-touch fine, rotation mid-shift fine; pad-only cold start through name wheel, shift, pause, Controls, remap, resume, finish, next shift on both pads; disconnect pauses, reconnect resumes; online off leaves no dead buttons; localStorage blocked / no AudioContext / no WebGL / context loss all handled; tab hidden mid-throw pauses; reload keeps campaign position; heap 24 → 27 MB over 6 shifts; healthy GPU at 4–6× CPU ≈ 58 fps; low tier removes resolution, shadows, MSAA, small clutter, most people, particles, rain (but draw calls barely change).
NOT CHECKED: real phone GPU, iOS Safari, a real pad, opening a local HTML on a phone, audio by ear.
