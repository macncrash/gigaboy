# GIGaBOY overhaul — code contracts

These are the fixed seams between packages. Keep signatures exactly; if a
package needs a change here, raise it as a contract request to the lead rather
than editing a file you don't own. Coordinates everywhere: the street runs
along **−Z** (the rider travels toward negative Z), **X** is lateral, 1 unit =
1 m, ground at y = 0.

## Module map

```
src/main.js                     bootstrap: styles, placeholders, assets.loadAll(), Game, audio bindings, ui/flow
src/game/Game.js                composition root + frame loop (no rules)
src/game/features.js            feature flags (everything new ships dark)
src/game/Input.js               keyboard / mouse / touch -> intents; isTyping(e)
src/core/{EventBus,events,Time,Rng,Quality,math}.js
src/core/{Debug,Autopilot}.js   harness/dev builds only (tree-shaken from production)
src/engine/{Spawner,dispose,Audio,Particles}.js   game-agnostic
src/assets/AssetLibrary.js      assets.instance(name) — packed GLB if loaded, else placeholder
src/assets/{GlbLibrary,pack,Animator}.js   GLB unpack/parse/clone, animation wrapper (internal to assets/, except Animator)
src/placeholders/*.js           procedural builders registered under canonical names
src/render/{Renderer,Atmosphere,presets,Sky,ShadowRig,MaterialLibrary}.js
src/render/camera/{CameraDirector,IsoCam,ChaseCam}.js
src/world/{layout,Street,Rider}.js, world/street/{Ground,Lots,Scenery}.js
src/gameplay/{Session,Throws,Hazards,Pickups,Trains}.js, gameplay/hazards/<kind>.js
src/fx/FxDirector.js            bus -> feel (shake; particles behind a flag)
src/audio/{AudioEngine,bindings}.js
src/ui/{flow,bindings,Hud,TouchControls}.js, ui/screens/*.js
src/styles/{base,screens,hud,touch,retro}.css
```

## Frame order (Game.frame)

```
time.tick(raw)                         dt clamped to 0.05 s
paused?            -> render, return
rider.down?        -> rider.tickDown(dt) [emit rider:remount], cameras/atmosphere/fx, render, return
session.tickPowerups(dt)               emits powerup:end
steer = input.steerAxis(); boost = session.tickStamina(dt, input.boost)
_simulate:  hazards.slowFactor -> rider.update -> street.update (stream / missed / cull)
            -> throws.update (aim, projectiles) -> hazards.update -> pickups.update -> trains.update
_present:   cameras.update(realDt, rider, fx) -> atmosphere.update(dt, rider.position) -> fx.update(dt)
session.checkTarget() / session.tickTime(dt)  (either may end the shift; no render that frame)
render, HUD push (throttled ~15 fps, immediate after any bus event)
```

Gameplay systems call into `Session`; `Session` (and Throws/Trains for
`throw`/`miss`/`train:warn`) emit on the bus synchronously, in that order.

## AssetLibrary (`src/assets/AssetLibrary.js`)

```js
export const assets = {
  async loadAll(onProgress) {},          // unpack + parse every GLB in the bundle
  has(name) {},                          // true when a real GLB is loaded for `name`
  /**
   * A new THREE.Object3D for `name`: the GLB when loaded, else the placeholder.
   *   GLB opts:         { paint: { A, B, C, skin }, lod: 0 | 1 }   (palette keys, '#hex' or 0xhex)
   *   placeholder opts: whatever the factory takes ({ color, side, seed } ...)
   *   opts.placeholder = true forces the placeholder.
   * obj.userData.gb = {
   *   name, placeholder: boolean,
   *   anchors:   { [name]: THREE.Vector3 }   // asset-local; GLB: root-level anchor_<name> empties
   *   nodes:     { [name]: THREE.Object3D }  // GLB: reserved nodes (wheel_*, steer_pivot, crank, flag,
   *                                          //  lid, lod0, lod1, window_pane, boom_pivot, rotor_* ...) and
   *                                          //  nested anchors as 'anchor_<name>'
   *   colliders: [{ center, half }], clips: AnimationClip[]
   * }
   */
  instance(name, opts = {}) {},
  clips(name) {},                        // AnimationClips of an animation library / animated asset
  parts(name, lod = 0) {},               // static geometry merged per material, for BatchedMesh/InstancedMesh:
                                         //   [{ materialKey, geometry }]  (shared — do not dispose)
  list(prefix = '') {},                  // loaded GLB names by prefix, sorted: assets.list('house_')
  definePlaceholder(name, factory) {},   // factory(opts) -> Object3D | { object, anchors?, nodes? }
  names() {},                            // everything that resolves (debug)
};
```

**All game code obtains models through `assets.instance(name)`** — never call a
builder directly. Look animated parts up via `userData.gb.nodes` and gameplay
targets via `userData.gb.anchors`. Gameplay *markers/effects* that are not
models (porch target pad, aim reticle, shield bubble, Karen's aura, the
ring-cam laser) are built by the owning system.

**GLB facts** (the contract for each model is `assets/catalog/<name>.json`;
the art rules are `docs/overhaul/STYLE.md`):

- Models face **+Z** with the origin on the ground. The rider travels toward −Z,
  so anything riding *with* traffic is turned π; oncoming traffic is not.
- Geometry and materials are **shared between instances** and flagged
  `userData.gbShared`; `disposeObject3D` skips them. Never mutate one — use
  `uniqueMaterial(mesh)` for a per-instance change.
- Materials come from `render/MaterialLibrary.js` by name. Paint slots:
  `M_Siding` / `M_CarPaint` / `M_Cloth` = `paint.A`, `M_Trim` = `paint.B`,
  `M_Roof` = `paint.C`, `M_Skin` = `paint.skin`. Defaults come from the catalogue.
- `assets.info(name)` returns the catalogue facts packed with the build:
  `{ kind, size: [w, h, d], paint, lots? }`. Buildings carry `lots: 1 | 2`
  (how many 15 m slots they span); a two-slot building has its origin at the
  centre of its first slot and a second set of anchors (`porch_2`, `door_2`,
  `window_2`, `mailbox_2`) and a `window_pane_2` node. Building anchor rules
  are in STYLE.md, "Building local frame".
- Moving parts (`userData.gb.nodes.wheel_FL`, `flag`, `lid`, `rotor_*`,
  `boom_pivot`, `beacon`, `door_*` …) are **Groups at the authored pivot**;
  rotate the node itself. Their geometry is a child mesh `<name>_mesh` — reach
  for that (or traverse) if you need the Mesh, e.g. to swap a material.
- `M_Emit` faces glow in their vertex colour (lamps, tail lights).
- Skinned characters are cloned with their own skeleton; drive them with
  `new Animator(obj, assets.clips('anim_…'))` — `play(name, { fade, loop, timeScale })`,
  `oneShot(name)`, `setAdditive('steer_L_pose', weight)`, `update(dt)`, `dispose()`.
- A placeholder and a GLB of the same name do **not** share node names. When
  you move a system onto a GLB, read the catalogue and handle
  `userData.gb.placeholder` (see `world/Rider.js`, `world/street/Lots.js`).

Loaded today (everything else is still a placeholder): `house_craftsman_a`,
`prop_mailbox_a`, `prop_fence_picket_2m`, `tree_oak_a`, `veh_ebike`,
`char_rider`, `anim_rider_ebike`, `veh_sedan`.

Placeholder names and their extras:

| Name | Placeholder opts | nodes / anchors |
| --- | --- | --- |
| `veh_ebike`, `veh_euni`, `veh_moped` | `{ color }` | nodes `wheel_front`, `wheel_rear`, `steer_pivot`; anchor `throw`. Today: the old combined bike+rider model for all three. |
| `char_rider` | — | empty group (rider is baked into the vehicle placeholder) |
| `house_placeholder` | `{ side, seed }` (side = street side; house faces −side) | anchors `porch`, `mailbox`, `window`, `front_wall`; nodes `window`, `door`, `body`, `roof` |
| `prop_mailbox_a` | `{ side }` | nodes `flag`, `box`; anchor `target` |
| `tree_oak_a` | `{ seed }` | — |
| `tree_pine_a`, `prop_bush_a` | — | — |
| `prop_streetlight` | — | node/anchor `lamp` |
| `veh_sedan`, `veh_prius`, `veh_minivan` | — | node `body` |
| `veh_van_parcel` | — | node `flasher` |
| `veh_cyber` | — | node `light_bar` |
| `veh_train_car` | — | one car, centred on its origin |
| `prop_crossing_signal` | `{ side }` | nodes `light`, `boom_pivot` (origin at post foot) |
| `prop_rail_crossing` | — | rails + ties (extra name, not in the original list) |
| `bot_roomba`, `bot_servebot` | — | servebot node `flag` |
| `bot_drone` | — | nodes `rotor_0..3`, `nav_light`, `package` |
| `char_karen` | — | nodes `arm`, `phone`, `head` |
| `prop_ringcam_post` | — | the emitter puck |
| `prop_package_s` | — | — |
| `pickup_crate`, `pickup_energy|star|cash|shield|magnet` | — | — |
| `proj_bag` | — | — |
| `prop_pothole` | — | origin 0.03 above the road (callers place it at y = 0.03) |
| `prop_speedbump` | `{ width }` | origin at bump centre height (y = 0.15) |

## Ownership-aware disposal (`src/engine/dispose.js`)

```js
disposeObject3D(obj)   // disposes every geometry / material / material texture under obj,
                       // skipping any resource with userData.gbShared === true
removeAndDispose(obj)  // parent.remove(obj) + disposeObject3D(obj)
uniqueMaterial(mesh)   // -> a material only this mesh uses (clones once if the current one is shared)
```

Every per-instance material mutation goes through `uniqueMaterial(mesh)`:
porch recolour on delivery (Throws), crossing lights (Trains), parcel-van
flasher (hazards/amazon), the aim reticle (Throws). The drone nav light blinks
via `visible`, not its material. Placeholders still allocate per instance
(unshared); a GLB library will mark its resources `gbShared`.

## EventBus (`src/core/EventBus.js`, catalogue in `src/core/events.js`)

```js
bus.on(type, fn) -> off()     bus.once(type, fn) -> off()     bus.off(type, fn)
bus.emit(type, payload)       // synchronous, subscription order
bus.clear(type?)              bus.onAny((type, payload) => …) -> off()   // debug taps
```

| Event (`EV.*`) | Payload |
| --- | --- |
| `shift:start` | `{ level, vehicle }` |
| `shift:end` | `{ success, reason: 'target'|'time'|'stars'|'fatal', result }` — `result` = session tally + `net`, `target`, `endReason`, `endLabel` |
| `throw` | `{ side, at }` |
| `delivery` | `{ result: 'perfect'|'bonus'|'window', at, lotId, base?, tip?, total?, combo?, cashMult?, cost? }` |
| `order:missed` | `{ lotId, cost }` |
| `miss` | `{ at }` — thrown item landed on nothing (or timed out) |
| `hazard:hit` | `{ kind, def, at, outcome: 'smash'|'bump'|'blocked'|'fatal'|'knockdown'|'damage', cost?, text? }` |
| `pickup` | `{ kind: 'crate'|'powerup', id?, def?, at }` |
| `powerup:end` | `{ id, def }` |
| `rider:knockdown` | `{ duration }` |
| `rider:remount` | `{}` |
| `train:warn` | `{ railZ }` |
| `combo` | `{ combo }` (from 2 up) |
| `camera:mode` | `{ mode: 'iso'|'chase' }` |

Gameplay emits; `fx/FxDirector`, `audio/bindings`, `ui/bindings` subscribe.
Game.js never calls audio or HUD-float methods for gameplay events.

## Time and damping

```js
time.tick(raw)            // once per frame; returns dt
time.dt                   // realDt * scale (0 while time.paused)
time.realDt               // clamped wall delta (≤ 0.05 s) — cameras, UI
time.scale                // 1 = normal
time.slowmo(scale, hold, ease)
time.paused
damp(a, b, lambda, dt)    // core/math.js: lerp(a, b, 1 - e^(-λ·dt))
lambdaFor(f, fps = 60)    // λ matching an old per-frame lerp factor
```

Ported lerps: rider lean `lambdaFor(0.2)`, steer pivot `lambdaFor(0.25)`,
knockdown tilt `lambdaFor(0.18)` — identical to the old feel at 60 fps. Lerps
that were already `k·dt` (cybertruck pull-out, drone tracking, magnet) are
unchanged.

## Hazard definitions (`src/gameplay/hazards/<kind>.js`)

One file per hazard, default-exporting a definition; `hazards/index.js` picks
every file up with `import.meta.glob` (eager). Adding a hazard edits no shared
file — add the id to a level's `hazards` list to use it.

```js
export default {
  id: 'roomba',               // the kind string used in levels.js
  label: 'ROOMBA!',           // fallback penalty text
  model: 'bot_roomba',        // canonical asset name
  radius: 0.45,               // collision radius (rider pad 0.7 is added)
  damage: { fatal?, knockdown?, stars?, cost, label?, harmless? },
  order?: 10,                 // position in the default "all hazards" cycle
  spawnable?: false,          // never chosen by the spawner (e.g. 'package')
  collide?: 'point' | 'band' | 'none',   // band = full-width Z band (speed bump)
  slow?: 0.45,                // speed multiplier while the rider is inside radius (Karen)
  spawn(ctx, at) {            // -> { mesh, extra?, radius, update(dt, ctx), onHit?(ctx) }
  },
};
// ctx = { root, assets, bus, time, rider, street, level, world }   (world = the Game)
// at  = { z, side, x?, y? }   spawn point: z = rider.z − 30, side = which kerb it favours
```

Spawn distance, cadence and the deterministic kind cycle
(`kinds[(items.length + round(distance)) % kinds.length]`) live in
`gameplay/Hazards.js` and are unchanged. `ctx.world.hazards.spawn(kind, at)`
adds an instance to the live stream (the drone drops `package` this way).
Damage resolution is `Session.hazardHit(def, at)`: star power → `smash`;
`harmless` → `bump`; shield → `blocked`; else cost/stamina, then `fatal`
(ends the shift) / `knockdown` (1.6 s stun) / star loss. Trains use the same
path with `TRAIN_HIT` (gameplay/Trains.js).

## CameraDirector (`src/render/camera/CameraDirector.js`)

```js
new CameraDirector(renderer, { bus }?)   // bus optional; used for camera:mode
director.camera                        // active THREE camera
director.mode                          // 'iso' | 'chase'
director.set(mode)  director.toggle()  // both emit camera:mode on change
director.resize(w, h)
director.reset(rider)                  // snap to the rider (shift start, teleport)
director.update(realDt, rider, fx)     // fx.cameraOffset (Vector3) is added
director.worldToScreen(v3)             // CSS px {x, y}, or null if behind the camera
```

`IsoCam` = orthographic, offset (−16, 27, 16) from the rider's z, x locked to 0,
viewSize 30: it sits on the −X side so the +X houses (the delivery side on
one-sided levels) face it. `ChaseCam` = perspective FOV 58, near 0.1, far 220,
positioned at rider + (0, 2.6, +5.8) with x = 0.55·rider.x, looking at
(0.7·rider.x, 1.2, rider.z − 9), damped. Key `C` toggles; the choice is saved
in `profile.camera`; default stays `'iso'` until wave 1 flips it.

## Atmosphere (`src/render/Atmosphere.js`, `presets.js`, `Sky.js`, `ShadowRig.js`)

```js
new Atmosphere(scene, quality, renderer)
atmosphere.apply(presetName)          // 'golden_morning' | 'noon' | 'sunset' | 'night' (render/presets.js)
atmosphere.update(dt, focus, camera)  // focus = rider position; camera = the active camera
atmosphere.preset  atmosphere.name  atmosphere.emit   // emit 0..1: how much lamps/windows should glow
```

A preset is `{ sky: { top, mid, horizon, ground }, sun: { dir, color, intensity, disc },
hemi: { sky, ground, intensity }, fog: { color, near, far }, clouds: { cover, lit, shade, speed },
stars, exposure, emit }`. Each level names one in `data/levels.js` (`preset`).
`Sky` is a shader dome (gradient, sun, painted clouds, stars) shown in
perspective views; orthographic views see `scene.background` = the fog colour.
`ShadowRig` keeps one shadow map centred ahead of the chase camera (on the
rider in iso), snapped to whole texels. The renderer uses Khronos Neutral tone
mapping; **lighting calibration is documented at the top of `presets.js` — keep
new presets inside it or the palette washes out.**

## Street, lots and layout

`world/layout.js` is the single source of street constants.

- **`Z_SCALE = 1.5`**: the street is stretched along Z relative to the original
  toy-scale game (lot pitch `SEGMENT` = 15 m). Every along-street distance and
  speed carried over from the original is multiplied by `Z_SCALE`, so timings in
  seconds are what the owner tuned. New along-street tuning should be written
  in seconds or in `SEGMENT`s, not bare metres.
- Cross-section (|x|): road 0–4 (`ROAD_HALF`), kerb 4–4.2, park strip to 5
  (`STRIP_X` 4.6: mailboxes, streetlights, street trees), sidewalk 5–6, lot line
  6 (`LOT_LINE`, the house origin), ground out to `GROUND_HALF`. **The road
  surface is y = 0; everything outside the kerb is at y = `KERB_H` (0.14).**
- Streaming: `STREAM_AHEAD` 230 m, `CULL_BEHIND` 26 m, `LOD_NEAR` 75 m.

`street.lots` is the array gameplay reads:

```
lot = { id, group, side, deliverable,
        porch, mailbox, window,      // world-space Vector3 (porch/mailbox null if not deliverable)
        porchMesh, used, missed, light,
        lod? }                       // model houses: { near, lod0, lod1, isNear }
```

With model houses a lot's `group` is the house instance: origin on the lot
line at `(side·LOT_LINE, KERB_H, z)`, turned so its front (+Z local) faces the
road. Targets come from the model's anchors (`porch`, `mailbox`, `window`).
`Scenery.dressHouse` adds fence, street tree, driveway, back-yard trees and a
far-row house as children; `Lots.updateLod` swaps `lod0`/`lod1` and hides the
small dressing beyond `LOD_NEAR`. **Nothing is batched yet: the chase view
draws ~800 calls against a budget of 180.**

`Rider` (model path): a wrapper group that leans, holding the bike and the
courier turned π. `rider.playThrow(side)` plays the throw one-shot (Game calls
it on the `throw` event); `rider.setHeadlight(on)`; pedal cadence, crank, boost
tuck, coast and the steer poses are driven in `Rider._animate`.

## Added in wave 1, step 1 (cameras, atmosphere, feedback)

**Cameras (R3).** Chase is the default (`features.chaseDefault`); the player's
own choice is stored as `profile.cameraPick`. `CameraDirector` additions:
`watch({ street, throws })`, `set(mode, { instant })`, `blending`,
`static preferredMode()`. `fx.cameraOffset` (Vector3) and `fx.trauma` (0..1)
shake the chase camera.

**Occlusion cut-outs (R3, `render/camera/Occlusion.js`).** A global shader hook
dithers away scenery standing between the camera and up to four kept-clear
boxes (rider, aim marker, the next two deliverable porches). Only objects whose
**origin is beyond the kerb (|x| ≥ 4.05)** can be cut; nothing below 1.35 m and
no ground. It works per vertex shader, so batched and instanced scenery is cut
too — but a batch whose origin is at x = 0 would never be cut, and one whose
origin is beyond the kerb is cut as a whole candidate. Keep tall things out of
the line between the chase camera and a deliverable porch rather than relying
on the cut-out: a tree trunk cut in half looks broken.

**Fog and sky (R1).** three's fog shader chunks are replaced globally
(`render/atmosphere/fogChunks.js`: height fog, sun-tinted haze, cloud shadows)
and then appended to by the occlusion hook — never assign `ShaderChunk.fog_*`
yourself. Custom `ShaderMaterial`s must include the standard fog chunks and set
`fog: true` to match the world. Presets: `PRESET_NAMES` = `golden_morning`,
`noon`, `sunset`, `overcast_rain`, `night`, `bizarro_dusk`; levels use them in
that order (L1 … L6). A backdrop ring at 176–205 m follows the camera, so the
chase far plane is 220 m on every quality tier. `atmosphere.emit` (0..1) says
how strongly lamps and windows should glow.

**Quality (R3).** `quality.onChange(fn) -> off`; tiers can step down at
runtime. Read `quality.tier` / `quality.particles` etc. when used, not once.

**Feedback (R6).** Presentation is driven by bus events only:
- `Session.delivery(..., { quality })` — pass 0..1 for how centred the landing
  was; ≥ 0.85 is a bullseye. `MISS` may carry `reason: 'short'|'long'|'wide'`.
- `session.nearMiss(kind, at, gap)` — call when the rider slips past a hazard;
  it pays and emits `hazard:nearMiss`.
- Emit `hazard:telegraph { kind, at?, side?, lead? }`, `train:gates
  { railZ, down }`, `train:pass { railZ }`; sounds, HUD warnings and particles
  already listen. See `src/core/events.js` for every payload.
- The HUD draws a chip over the next deliverable porch (and an edge arrow when
  it is off-screen), toasts under the top bar, cash pops at the porch. Don't
  duplicate those in 3D; do add what only the world can show (arc, landing
  ring, the item itself).
- `Particles` (`engine/Particles.js`) is one pooled instanced system owned by
  `FxDirector`; gameplay never spawns particles directly.

## Added in wave 1, step 2 (street, throw)

**Street (R2).** Scenery is batched: ~12 `BatchedMesh` batches, one per
library material (`world/street/Batcher.js`, `kit.js`); the plan of blocks,
buildings, cross streets and dressing is `world/street/plan.js`
(`street.plan`, `street.batchStats()`). `lot.group` is an empty frame on the
slot's lot line facing the road — the building itself is not an Object3D you
can touch. Lot record additions: `model`, `span` (1 | 2), `slotZ`,
`porchHalf { x, z }` (deck half-extents, world axes), `porchCenter`;
`porchMesh` is null. `STREET_PICK` in `plan.js` chooses, per level, one of
seven candidate streets measured to be no slower for the autopilot — re-measure
if pace-affecting code changes. Deliverable lots have zero extra setback.

**Throw (R4).** `throws.present(dt)` (advance items in flight while the sim is
frozen), `throws.aimSide` (live side the next throw goes to: the steer
direction, else the side of the street the rider is on), `throws.reticle`,
`predictedLanding()` returns the true contact point including y. Rider:
`handWorld(side, out)`, `lookToward(v)`, `react(kind, side)`, `listen(bus)`.
Reach is `3.95 + power * 0.15` m lateral. Porch rings and order pins are drawn
by `gameplay/throws/Targets.js`.

## Systems lifecycle

Every system has `reset()` (return to a clean state, disposing per-instance
resources) and `dispose()`. `Game.start()` calls `Game.reset()` before
building a shift; the smoke test's leak gate checks GPU geometry/texture
counts stay flat across back-to-back shifts.

| System | begin / build | per frame |
| --- | --- | --- |
| `Session(bus)` | `begin({ vehicle, shift, boostDrain, rider })` | `tickPowerups`, `tickStamina`, `checkTarget`, `tickTime` |
| `Street(root, assets)` | `build(level)` | `update(pz)`; `onMissed(lot)` hook |
| `Rider(root, assets)` | `build(vehicle, speedScale)` | `update(dt, {steer, boost, brake, slowFactor, shield})`, `tickDown(dt)`, `hop(v)`, `knockdown(t)` |
| `Throws(deps)` | `begin(vehicle, {deliverSide, invertSteer})` | `update(dt, steer)`; `tryThrow(rawSteerSign)`, `predictedLanding(sign)`, `landingTarget(pos) -> {result, lot}` |
| `Hazards(ctx, session)` | `begin(kinds)` | `slowFactor(pos)`, `update(dt)`; `spawn(kind, at)` |
| `Pickups(deps, session)` | `begin()` | `update(dt, {magnet})` |
| `Trains(deps, session)` | `begin(enabled)` | `update(dt)` |
| `FxDirector(bus, {canvas, particles})` | — | `update(dt)`; `cameraOffset` |
| `Particles(root, {max, quality})` | — | `emit('dust', at, n)`, `update(dt)` |

## Feature flags (`src/game/features.js`)

`features.particles` (dust on hazard hits), `features.chaseDefault` (default
camera). All default to `false`. New wave features add a flag here.

## Debug / harness (`src/core/Debug.js`, dev + `--mode harness` builds only)

`window.__game` is the Game; `window.__game.debug`:

```js
ready                                        // Promise
start({ level = 1, vehicle = 'ebike', camera, hazards, seed = 1 })   // skips menus; hazards: false | [kinds]
pause()  resume()                            // hand the clock to the harness / back to rAF
step(frames, dt = 1/60, { steer, boost, brake, throw })  -> state()   // deterministic, no rAF
render() -> stats()
teleport(distanceM)  spawn(kind, { dz, x })  setCamera(mode)  autopilot(on, { realtime })
state() -> { distance, delivered, target, stars, score, ammo, time, riderState, camera, ended, success, reason, nan }
stats() -> { calls, triangles, geometries, textures, programs, frameMs: { p50, p95 }, gpu }
events()                                     // last 200 bus events (plain data, with seq)
end(success, reason)  trains()  assets()  view()  flow
```

Scripts: `node scripts/shot.mjs`, `node scripts/smoke.mjs` (see CONTRIBUTING).

## Added for wave 2

- **Variant parts.** A model may carry optional top-level part nodes named
  `var_<what>` (inside `lod0`), listed in its catalogue entry as
  `"variants": ["var_dormer", …]`. They survive optimisation, appear in
  `userData.gb.nodes`, and `assets.info(name).variants` lists them. The model
  must look complete with any subset shown. The street picks a stable random
  subset per lot.
- **Prefixes** `shop_` and `bldg_` are buildings (same local frame and anchors
  as `house_`/`apt_`, up to 7 materials).
- **Occlusion is opt-in** (F2): only materials passed through
  `occluderVariant()` / `markOccluder()` (`render/camera/Occlusion.js`) compile
  the cut-out; the street's non-flat batches do. Kept points are the rider and
  the next order's porch.
- **Throw side** (F2): steering picks the side; with the stick neutral on a
  two-sided street the throw goes to the side of the next open order. Event
  `throw:aim { side, nextSide, fixed, invert }` drives the HUD chip.
- **Lots** (F1): `lot.raiseFlag()` → mailbox slot world position; `lot.pending`
  counts orders in the air; the plan owns rail corridors (`plan.rails()`),
  cross streets and per-side parcels; `features.customersOnly`.

## Added in wave 2, step 2 — input, profile, scores (package G)

- **Device**: `src/input/device.js` tracks the device last used and sets
  `dev-pad | dev-touch | dev-kbd` and `pad-ps | pad-xbox | pad-generic` on
  `<html>`; window events `gb:device` and `gb:pad`. Any on-screen hint goes
  through `src/input/hints.js` (`hint()`, `hintText()`, `menuHint()`) — never
  print a key name directly.
- **Pad**: `input.pad.configure({ pad, rumble, deadzone })`,
  `pad.capture(fn)` (press-to-bind), `pad.glyph(action)`. Menu markup hooks:
  `[data-pad-default]`, `[data-pad-back]`, `[data-pad-skip]`,
  `[data-pad-linear]` (walk a list in reading order), `[data-wheel]` /
  `gb:wheel` (letter wheel). `#app` carries `cam-iso` / `cam-chase`.
- **Flow**: `flow.toControls()`, `flow.toName()`, `flow.online`, `flow.device`
  in addition to B5's `toRoute`, `toSettings`, `focusMove`, `back`, `activate`.
- **Profile v2** (`src/data/profile.js`): `id` (permanent UUID), `name` (≤ 12,
  A–Z 0–9 space - . !), `named`, `created`, `controls`, `run`, plus B5's `gz`.
  Local scores live in `localStorage['gigaboy.scores']` (per street and
  campaign top 10); the online token in `gigaboy.online`, never in the profile.
- **Online scores**: `features.onlineScores` (default **false**) and
  `src/online/config.js` (`ONLINE.baseUrl`, `ONLINE.game`, both empty). With
  either missing the game makes no network request. Tests use only
  `scripts/harness/mock-score-server.mjs` on 127.0.0.1.

## Added in wave 2, step 2 — audio (package B7)

- All sound is synthesised (`src/audio/{mixer,synth,sfx,ride,ambience,traffic,music}.js`); no audio files.
  `audio.attach({ time, hazards })` (called from `main.js`) gives the true slow-motion scale and live hazard
  positions; `audio.stats()`; `features.audioWorld` turns off ambience, spot sounds, hazard loops and menu sounds.
- **`ambient:*` convention**: emit `ambient:<kind>` with `{ at: Vector3, kind?, mood?: 'happy'|'angry'|'shrug',
  duration?, size?, n? }`. The audio picks a voice by keyword in the event name / payload (dog, bark, sprinkler,
  hose, kid, chatter, bus, garage, door, ball, chime, radio, flock, bird, cat, mower, horn, customer + mood).
  Unknown names stay silent and are counted in `audio.stats().ambientUnknown`.
- Harness: `b7:sounds`, `b7:beds`, `b7:load`, `b7:shifts` render and measure every sound offline.
