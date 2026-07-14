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
| `node scripts/capture-screenshots.mjs` | Regenerate `docs/screenshots/` (needs the dev server running). |

There is no framework, no TypeScript, no test runner — just ES modules and
three.js. Match the surrounding style (small modules, plain functions/classes,
comments that explain *why*).

## How it fits together

- **`engine/`** — generic, game-agnostic systems. `Audio.js` (Web Audio synth +
  music scheduler) and `Spawner.js` (streams items ahead of the player, culls
  them behind). These should not import from `game/`.
- **`data/`** — this game's *content*: the level table, vehicle stats, upgrades,
  power-ups, and localStorage helpers. This is the layer you tweak to retune or
  reskin.
- **`game/`** — `Game.js` owns the renderer, iso camera, session loop, scoring,
  and damage. `World.js` owns the 3D world (street, houses, hazards, pickups,
  projectiles, physics). `Input.js` maps keys/touch to intents.
- **`ui/`** — DOM overlay: the HUD and the menu/loadout/shop/summary/leaderboard
  screens. `main.js` wires the screen flow and global hotkeys.

The core loop lives in `Game._loop`: read input → `world.update(dt, intents)` →
handle the returned events (deliveries, hazards, pickups, power-ups) → follow
camera → render. `World.update` returns a list of `{ type, ... }` events; Game
turns those into score/damage/UI. Keep that boundary — World stays about
simulation, Game about rules/scoring.

## Recipes

### Add a hazard

1. In `World._spawnHazardItem()`, add a branch that builds meshes and **returns**
   a spawner item: `{ mesh, kind, radius, label, update(dt), extra? }`. `mesh` is
   a `THREE.Object3D`; `update` animates it each frame; `extra` is an optional
   array of loose meshes to clean up on cull.
2. Add your `kind` string to `HAZARD_KINDS_ALL` (top of `World.js`).
3. Add it to the `hazards: [...]` array of whatever levels should include it in
   `data/levels.js`.
4. Add a damage entry in `HAZARD_DAMAGE` (top of `Game.js`): `{ stars, cost }`,
   or `{ fatal: true }` (instant game over), or `{ knockdown: true, ... }`
   (knocked off the bike). Collision, combo-reset, shield/star, and the penalty
   HUD are all handled for you.

### Add an in-run power-up

1. Add an entry to `POWERUPS` in `data/powerups.js` (`id, name, icon, color,
   duration, blurb`). It will automatically spawn on the road and show a HUD chip.
2. Wire its effect in `Game.js`, following how `energy`/`star`/`cash`/`shield`/
   `magnet` are handled: instant effects in `_activatePowerup`, per-frame effects
   in `_loop`, and on-event effects in `_registerHit` / `_registerHazard`. Pass
   any world-facing flags through `world.update(dt, { ... })`.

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
  eyes-on matters. `window.__game` is handy for posing scenes in the console.
- **Keep the single-file build working**: don't add external runtime assets
  (images, fonts, audio files). Textures are canvas-generated and audio is
  synthesized on purpose so `dist/index.html` stays self-contained and offline.
- Keep dependencies minimal (runtime dep is just three.js).
- Then fork, branch, and open a PR against `main` with a short description of the
  change and, for anything visual, a screenshot or clip.

Have fun, and don't break the Cybertruck. 🛵
