# GIGaBOY — The Delivery Dash

> An isometric arcade delivery game — a modern reimagining of the 1980s
> *Paperboy*. You're a gig-economy courier flinging fast food onto porches while
> the suburbs try to kill you: Cybertrucks backing out the wrong way, Karens,
> Ring cams, rival Amazon drones that *launch your packages down*, sidewalk
> delivery bots, and the occasional freight train. Keep your 5-star rating up or
> get **Deactivated**.

<p align="center">
  <img src="docs/screenshots/title.png" width="80%" alt="GIGaBOY title screen" />
</p>

Built with [three.js](https://threejs.org/) + [Vite](https://vitejs.dev/). No
build tricks, no game engine, ~2.5k lines of vanilla JS. The whole thing —
graphics, UI, and a procedural chiptune soundtrack — packs into a **single
self-contained `index.html`** with zero external assets.

[MIT licensed](#license) · [Contributing](CONTRIBUTING.md) · [Roadmap](docs/ROADMAP.md)

---

## Screenshots

| Core loop | Railroad crossing |
| --- | --- |
| ![gameplay](docs/screenshots/gameplay.png) | ![train crossing](docs/screenshots/train-crossing.png) |
| **Power-ups** | **1985 Mode** (Konami easter egg) |
| ![power-ups](docs/screenshots/powerups.png) | ![retro mode](docs/screenshots/retro-1985.png) |

## Play

```bash
git clone https://github.com/macncrash/gigaboy.git
cd gigaboy
npm install
npm run dev        # http://localhost:5173
```

Or build the **single-file** version and just open it (works offline, share the
one file anywhere):

```bash
npm run bundle     # -> gigaboy.html  (drag into any browser, or any static host)
```

## Controls

Fully playable on the keyboard alone — no mouse required.

| Action | Keyboard | Touch (on-screen buttons) |
| --- | --- | --- |
| Steer | `A` / `D` or `←` / `→` | `‹` `›` (bottom-left) |
| Throw | `Space` | `THROW` (bottom-right) |
| Boost | `↑` / `W` | `BOOST` (hold) |
| Brake | `↓` / `S` | `BRAKE` (hold) |
| Pause | `⌘P` / `Ctrl+P` | `❚❚` (top-centre) |
| Music track / Volume / Mute | `Tab` / `+` `-` / `M` | — |

On phones and tablets the game shows its own multi-touch buttons, so you can
steer with one thumb and throw with the other:

<p align="center">
  <img src="docs/screenshots/mobile.png" width="70%" alt="Touch controls on a phone" />
</p>

Throwing is **Paperboy-style**: your delivery arcs out toward the houses on a
fixed trajectory, and a **marker ring** shows exactly where it'll land. Steer to
line the marker up on a **green porch mat** (or the **mailbox** for a bonus) and
press `Space` — it's about lane and timing, not aim assist. Chain flawless
deliveries for a **🔥 combo multiplier**. Grab glowing **🍔 crates** to restock
ammo and **power-up pickups** (energy drink, star, shield, magnet, double-tips).

...and there's a hidden retro mode. You know the code. ↑↑↓↓←→←→ B A

## What's in it

- **6-level campaign** with escalating speed, two-sided streets, a **mirrored-
  controls** level, and **railroad crossings** (brake and wait, or get flattened).
- **~12 hazards**: Roombas, potholes, speed bumps, backing-out Priuses, swerving
  cars, lane-blocking **Amazon vans** (knock you off the bike), oncoming
  minivans, wrong-way **Cybertrucks** (instant game over), rival **delivery
  drones** that drop packages in your path, **Karen** slow-zones, **Ring** cam
  lasers, and rival **sidewalk delivery bots**.
- **5 in-run power-ups** + a persistent **upgrade shop** (thermal bags, throwing
  arm, battery) that spends earned Tips, a **local leaderboard**, star rating,
  boost energy, and knockdowns.
- **Procedural audio**: a multi-track chiptune with 3 switchable styles, gameplay
  SFX, and GIGaBOY chattering on his earpods — all synthesized, **zero audio
  files**.
- **1985 Mode** easter egg (green-phosphor CRT + scanlines).

## Project layout

```
src/
  main.js              bootstrap: styles, assets, Game, audio + UI bindings, screen flow
  styles/              UI / HUD styling (base, screens, hud, touch, retro)
  core/                EventBus + event catalogue, Time, Rng, Quality, math (damp)
  engine/              GENERIC, game-agnostic systems (the reusable core)
    Audio.js           Web Audio: buses, synth primitives, lookahead music scheduler
    Spawner.js         streams things ahead of the player and culls them behind
    Particles.js       pooled instanced particles
    dispose.js         ownership-aware disposal + uniqueMaterial
  assets/              AssetLibrary: every model via assets.instance(name)
  placeholders/        procedural stand-in models, registered by canonical name
  data/                this game's CONTENT (swap these to reskin/retune)
    levels.js          the campaign table
    vehicles.js        driver/vehicle stats
    upgrades.js        shop upgrade tree
    powerups.js        in-run power-up registry
    profile.js         localStorage profile (rating, tips, name, upgrades, level, camera)
    leaderboard.js     localStorage top-10 board
  world/               Street (ground, lots, scenery), Rider, layout constants
  gameplay/            Session (rules + events), Throws, Hazards, Pickups, Trains
    hazards/           one file per hazard (auto-registered)
  render/              Renderer, Atmosphere, camera/ (iso + chase, C toggles)
  fx/                  FxDirector: shake / particles from bus events
  audio/               AudioEngine + bus bindings
  game/
    Game.js            composition root + frame loop
    features.js        feature flags
    Input.js           keyboard + mouse intents (reads TouchControls on mobile)
  ui/
    flow.js            screen-flow state machine + global hotkeys
    bindings.js        floating combat text from bus events
    Hud.js             in-game HUD + floating combat text
    TouchControls.js   on-screen multi-touch buttons for phones/tablets
    screens/           MainMenu, Loadout, Shop, Summary, Leaderboard
scripts/               headless harness: shot.mjs, smoke.mjs, capture-screenshots.mjs
docs/
  ROADMAP.md           where it's going + the engine-vs-content plan
  PRD.md               original product spec
  overhaul/CONTRACTS.md  module seams for the 3D overhaul
  screenshots/         promo shots (regenerate with scripts/capture-screenshots.mjs)
```

The `engine/` vs `data/`+`game/` split is deliberate: the long-term goal is a
reusable **lane-runner engine** you can point at a different `data/` set to make
a different game. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Contributing

PRs welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, the architecture
tour, and copy-paste recipes for adding a hazard, power-up, or level.

## License

[MIT](LICENSE) © 2026 macncrash. Fork it, learn from it, build your own game with
the pieces. three.js is MIT too, so the bundled single-file build is clean to
redistribute.
