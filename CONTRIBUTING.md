# Contributing to GIGaBOY

Thanks for wanting to hack on GIGaBOY! It's a small, dependency-light game, so
it's an easy codebase to jump into. This guide covers setup, how the code is
organized, and copy-paste recipes for the most common additions.

## Setup

Requires [Node.js](https://nodejs.org/) 18+ and npm.

```bash
npm install
npm run dev        # dev server with hot reload at http://localhost:5173
```

Scripts:

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server (hot reload). Exposes `window.__game` for debugging. |
| `npm run build` | Production build → single self-contained `dist/index.html`. |
| `npm run bundle` | Build + copy to `gigaboy.html` for easy sharing. |
| `npm run preview` | Serve the production build. |
| `node scripts/capture-screenshots.mjs` | Regenerate `docs/screenshots/` (headless, from a file:// harness build). |

There is no framework, no TypeScript, no test runner — just ES modules and
three.js. Match the surrounding style (small modules, plain functions/classes,
comments that explain *why*).

## How it fits together

`src/main.js` only boots: it imports the styles, registers the placeholder
models, waits for `assets.loadAll()`, builds the `Game`, binds audio and mounts
the screen flow. The fixed seams between packages (asset names, events, hazard
definitions, camera API, debug handle) are written down in
[docs/overhaul/CONTRACTS.md](docs/overhaul/CONTRACTS.md).

- **`core/`** — `EventBus` + the event catalogue (`events.js`), `Time` (dt,
  pause, slow-mo), `Rng` (seedable), `Quality`, `math` (`damp`). `Debug.js` and
  `Autopilot.js` exist only in dev/harness builds.
- **`engine/`** — generic, game-agnostic systems: `Audio`, `Spawner`,
  `Particles`, `dispose` (ownership-aware disposal, `uniqueMaterial`). These
  never import from the game.
- **`assets/` + `placeholders/`** — every model comes from
  `assets.instance('<canonical name>')`. Today each name is a procedural
  placeholder registered in `placeholders/*.js`; real GLBs replace them later
  without code changes (look up animated parts in `userData.gb.nodes`).
- **`data/`** — content: levels, vehicles, upgrades, power-ups, profile,
  leaderboard. Tweak this layer to retune.
- **`world/`** — the street (`Street` + `street/Ground|Lots|Scenery`), the
  `Rider`, and `layout.js` (every street constant in one place).
- **`gameplay/`** — rules. `Session` owns score/stars/ammo/time/combo and emits
  the gameplay events; `Throws`, `Hazards` (+ one file per hazard in
  `gameplay/hazards/`), `Pickups` and `Trains` simulate and call into it.
- **`render/`** — `Renderer`, `Atmosphere` (lights/sky/fog, sun follows the
  rider) and `camera/` (`CameraDirector` with `IsoCam` and `ChaseCam`; **C**
  toggles).
- **`fx/`, `audio/bindings.js`, `ui/bindings.js`** — subscribe to bus events
  for screen shake, sound and floating text. Gameplay never calls them.
- **`ui/`** — DOM overlay: `flow.js` (screen state machine + global hotkeys),
  `Hud`, `TouchControls`, `screens/`. Styles live in `styles/*.css`.
- **`game/`** — `Game.js` is the composition root and frame loop;
  `features.js` holds feature flags (new features ship dark).

One frame (`Game.frame`): tick time → power-up timers / stamina → rider →
street streaming → throws → hazards → pickups → trains → camera / atmosphere /
fx → win/lose checks → render. Every system has `reset()` and `dispose()`.

## Headless harness

Dev and `vite build --mode harness` builds expose `window.__game.debug`
(`start`, `step`, `teleport`, `spawn`, `setCamera`, `autopilot`, `state`,
`stats`, `events`…). The production build strips it. Scripts build a harness
bundle into a scratch dir and drive it from file:// with headless Chrome — no
dev server:

| Command | What it does |
| --- | --- |
| `node scripts/shot.mjs [scenario…] [--camera chase] [--grid]` | Deterministic screenshots (`l1-start`, `l3-mid`, `train`, `knockdown`, `menus`, `hazard:<kind>`, `mobile:<scenario>`). |
| `node scripts/smoke.mjs [--levels 1-6] [--quick] [--camera chase] [--perf]` | Autopilot plays each level; fails on errors, NaN, non-local requests or a GPU-memory leak across shifts. |
| `npm run check` | Build + quick smoke. |

On Apple Silicon with an x64 Node, set `GB_CHROME` to an arm64 Chrome (the
harness auto-detects Puppeteer's `mac_arm` build).

## Recipes

### Add a hazard

1. Create `src/gameplay/hazards/<kind>.js` default-exporting a definition (copy
   `roomba.js`):

   ```js
   export default {
     id: 'pinata', label: 'PIÑATA!', model: 'bot_pinata', radius: 0.5,
     damage: { stars: 1, cost: 10 },     // or { fatal: true } / { knockdown: true, cost }
     spawn(ctx, at) {                    // at = { z, side }
       const mesh = ctx.assets.instance(this.model);
       mesh.position.set(at.side * 2, 0, at.z);
       ctx.root.add(mesh);
       return { mesh, radius: this.radius, update(dt) { /* animate */ } };
     },
   };
   ```

   It is picked up automatically (`import.meta.glob`); no shared file changes.
2. If it needs a new model, register a placeholder under its canonical name in
   `src/placeholders/` (`assets.definePlaceholder('bot_pinata', () => …)`).
3. Add the id to the `hazards: [...]` array of the levels that should use it in
   `data/levels.js`.

Collision, shield/star-power, combo reset, penalty text, sound and shake all
come from `Session.hazardHit` and the bus bindings.

### Add an in-run power-up

1. Add an entry to `POWERUPS` in `data/powerups.js` (`id, name, icon, color,
   duration, blurb`). It will automatically spawn on the road and show a HUD chip.
2. Wire its effect in `gameplay/Session.js`, following how `energy`/`star`/
   `cash`/`shield`/`magnet` are handled: instant effects in `powerup()`, timers
   in `tickPowerups()`, and hit/delivery effects in `hazardHit()` /
   `delivery()`. World-facing flags (shield, magnet) are passed to the rider
   and pickups from `Game._simulate`.

### Add a level

Append an object to `LEVELS` in `data/levels.js`:

```js
{
  name: 'Level 7 — …',
  item: 'Something Orders',
  target: 40,            // successful deliveries to win
  speedScale: 1.5,       // 1.0 = base ride speed
  deliverSide: null,     // 1 = one-sided (Paperboy), null = both sides
  timeLimit: 95,         // seconds
  invertSteer: false,    // mirrored controls
  trains: false,         // railroad crossings
  hazards: ['roomba', 'sedan', /* … */],
}
```

### Add a vehicle

Add an entry to `VEHICLES` in `data/vehicles.js` (`speed`, `ammo`, `power`,
`color`). It shows up in the loadout automatically.

## Before you open a PR

- `npm run build` must succeed (it's the closest thing to a compile check).
- Play-test your change in `npm run dev` — the game is visual and physical, so
  eyes-on matters. `window.__game.debug` is handy for posing scenes in the console.
- Run `npm run check` (or `node scripts/smoke.mjs`) — every level should pass.
- **Keep the single-file build working**: don't add external runtime assets
  (images, fonts, audio files). Textures are canvas-generated and audio is
  synthesized on purpose so `dist/index.html` stays self-contained and offline.
- Keep dependencies minimal (runtime dep is just three.js).
- Then fork, branch, and open a PR against `main` with a short description of the
  change and, for anything visual, a screenshot or clip.

Have fun, and don't break the Cybertruck. 🛵
