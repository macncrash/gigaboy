# GIGaBOY — Roadmap & Design Notes

This is the living plan for where the game goes next, and how to keep the code
generic enough that the underlying pieces become a reusable **"lane-runner
engine"** someone else could fork to make a different game.

---

## 1. Turning this into a reusable engine

The codebase already leans this way — keep pushing on the split between
**engine** (generic systems) and **content** (this game's data):

```
src/
  engine/   ← generic, game-agnostic (the reusable part)
    Loop.js          fixed-timestep update/render loop, pause, dt clamping
    Renderer.js      three.js renderer + ortho/iso camera rig
    Input.js         keyboard/touch → intents (steer/throw/boost/brake/action)
    Audio.js         lookahead music scheduler + SFX bus + synth primitives
    Spawner.js       generic "stream things ahead of the player, cull behind"
    Entity.js        { mesh, radius, update(dt), onHit } contract
    Hud.js           overlay/toast/banner primitives
    SaveStore.js     localStorage-backed profile/leaderboard helpers
  game/     ← GIGaBOY-specific content & rules
    levels.js, vehicles.js, upgrades.js, hazards/*, powerups/*, theme/*
```

**Refactor steps (incremental, low-risk — do one at a time, verify, commit):**
1. ✅ Extract the lookahead audio scheduler + synth primitives into
   `engine/Audio.js` (generic base class `Audio`); GIGaBOY's tracks + chatter +
   SFX now live in `audio/AudioEngine.js` as a thin subclass. `engine/` imports
   nothing from the game. Behavior-preserving (verified).
2. 🚧 `engine/Spawner.js` extracted (generic "stream ahead / cull behind"). The
   restock-crate + power-up-pickup streams now run on it (behavior-preserving,
   verified). TODO: migrate hazards + train crossings onto it too (they have
   karen/drone-package/state-machine entanglements — a careful follow-up).
3. Define an `Entity` contract: `{ mesh, kind, radius, update(dt, ctx) →
   events[], collide(player) → event|null }`. Move per-hazard behavior into
   small factory modules under `game/hazards/`.
4. Pull the camera rig + dusk sky + tone mapping into `engine/Renderer` with a
   config object (camera angle, fog, palette) so a fork can re-skin instantly.
5. A `game.config.js` describing the whole game: scroll axis, lane width, level
   table, rosters, theme colors, economy constants. The engine reads config;
   the game ships config + content. **That config file is the "make your own
   game" surface.**

Guiding rule going forward: **new mechanics land as small registered modules +
config, not hard-coded branches.** (The new road features below are a first
test of that — see how `pothole`/`bump` slot into the existing spawner.)

---

## 2. New obstacles (the suburban gauntlet)

Status legend: ✅ done · 🔜 next · 📋 planned

- ✅ Roomba, Karen (AoE slow), Ring laser, rival Drone (+ dropped package)
- ✅ Cybertruck (pull-out, wrong-way, fatal), Prius (backing out), Amazon van
  (knockdown, blue), Minivan (knockdown)
- ✅ **Potholes** — dodgeable road craters; clipping one jolts the bike (hop +
  small ding + thrown-off aim)
- ✅ **Speed bumps / bumpy road** — full-width; you hop and lose a beat of speed
- ✅ **Swerving car** (red sedan) — oncoming traffic that weaves across lanes
  (telegraphed sine weave); damaging hit
- 📋 **Potcoholes → puddles** that splash and briefly blur/obscure
- ✅ **Train tracks + level crossing** — `trains` level flag (levels 4-5). Lights
  flash, booms drop, a train sweeps across; the tracks are lethal while the gates
  are down, so you must BRAKE and wait. Fatal if you barrel through.
- 📋 **Intersections** — cross-traffic from side streets; cars enter from ±X
- 📋 **Hills** — vertical road undulation: ascending slows you, descending
  speeds you up and lengthens throws (camera pitch + a height curve on the road)
- 📋 **Construction zones** — cones/barriers that narrow the rideable lane
- ✅ **Serve bot** — rival sidewalk delivery robot (Serve/Starship-style) that
  trundles across the road; crossing rate scales with ride speed so it's a real
  obstacle on every level
- 📋 **Sprinklers, dog off a leash, skateboarders, e-scooter clutter**

Implementation note: hills + the eventual side-scroller both want the road to be
a **height/Y curve sampled by Z**, not a flat plane — plan that data structure
once and both features fall out of it.

---

## 3. Orientation & direction changes (later levels)

Big "wow" twists once the core is solid. All of these are **camera + input
remap + scroll-axis** changes, which is exactly why the engine split matters —
they should be a per-level config flag, not a rewrite.

- ✅ **Inverted steering** — `invertSteer` level flag flips steer + throw side +
  handlebars + aim marker, with an "⟲ CONTROLS MIRRORED!" warning. (Level 6 —
  Bizarro Boulevard.)
- 📋 **Reverse scroll** — the world scrolls *toward* you vs *away*; flip the Z
  sign and camera. Deliveries now come at you.
- 📋 **Side-scroller levels** — rotate the whole rig 90°: scroll along X, throw
  up/down, gravity-style lane changes. This is the most work; gate it behind the
  engine refactor so the renderer/camera/scroll are already config-driven.
- 📋 **Night / weather levels** — rain (slippery steering, reduced grip), fog
  (shorter draw distance), snow.

Sequencing: do **inverted steering** first (cheapest, high novelty), then
reverse scroll, then commit to side-scroller only after the engine split.

---

## 4. Power-ups & shop expansion

Two tracks: **permanent upgrades** (already in the shop, spend Tips) and
**in-run power-ups** (picked up on the road, temporary).

In-run power-ups (new pickup type alongside 🍔 restock crates):
- ✅ **Energy Drink (white Monster)** — full energy + unlimited boost (7s)
- ✅ **Star (invincibility)** — plow through anything, +score per smash (5s)
- ✅ **Double Tips** — 2× payout (9s)
- ✅ **Shield** — absorbs the next hit (even a fatal one) then pops; bubble (14s)
- ✅ **Magnet** — reels in nearby ammo crates (range < lane width so it assists
  aim; deliberately does NOT pull power-ups) (8s)
- 📋 **Slow-mo** — briefly slow the world to thread a tough stretch

Shop additions (permanent, Tips):
- 📋 New vehicles (the PRD's Zoomer/Multi-Apper already exist as stats — add
  unlock gating + cosmetics)
- 📋 Cosmetics: bike skins, RGB underglow, rider outfits (retro 80s, etc.)
- 📋 Insurance (reduce knockdown stun time), Better Tires (less pothole jolt),
  Phone Plan (the chatter gets funnier 😄)

Implementation: a `powerups.js` registry mirroring `upgrades.js`; an active
power-up has `{ id, duration, onStart, onEnd, tick }`. The HUD shows active
power-up timers.

---

## 5. Easter eggs

- ✅ **Konami code** (↑↑↓↓←→←→ B A) → "1985 Mode": green-monochrome CRT filter
  + scanlines + vignette. Toggle with the code again.
- 📋 A rare **"Paperboy" house** that, if you hit its mailbox, drops a newspaper
  and plays a nostalgia jingle.
- 📋 Name yourself a specific handle on the leaderboard → unlock a cheat.
- ✅ **Delivery combo** — consecutive flawless deliveries build a 🔥 combo that
  multiplies tips (up to 2.5x); resets on a miss/window/hazard. (Not an egg, but
  shipped alongside.)

---

## 6. Audio & graphics polish (ongoing)

- 📋 Real музыка: option to drop in actual audio files (keep the synth as the
  zero-asset fallback so the single-file build still works offline).
- 📋 More SFX variety, ducking music under big events.
- ✅ **Environment art pass** — sidewalks + curbs, per-house driveways, chimneys,
  hedges/bushes, mixed deciduous + pine trees, mottled grass, and streamed
  curbside streetlights (fake-emissive, no per-light cost). All procedural — the
  single-file build stays asset-free.
- 📋 Still to do: garages, fences, fire hydrants; particle puffs on landings/
  knockdowns; tire skid marks when braking; nicer bike/rider.
- 📋 (Considered importing Kenney CC0 kits — deferred to keep the zero-asset
  single-file build; would inline as base64 if revisited.)
- 📋 Day/night cycle across levels; per-neighborhood palettes.

---

## Definition of "ready to share the engine"

- `engine/` has zero imports from `game/`.
- A second tiny demo game builds from the same `engine/` + a different config to
  prove reusability.
- README "Make your own" section pointing at `game.config.js`.
