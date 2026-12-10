# GIGaBOY — The Delivery Dash

> A 3D arcade delivery game — a modern take on the 1980s paper-route classic.
> You're a gig-economy courier lobbing fast food onto porches while the
> neighbourhood tries to kill you: Cybertrucks pulling out the wrong way,
> Karens, Ring cams, rival delivery drones, sidewalk robots, a loose dog, and
> the occasional freight train. Keep your 5-star rating up or get
> **Deactivated**.

<p align="center">
  <img src="docs/screenshots/title.png" width="85%" alt="The GIGaBOY Gazette front page" />
</p>

Built with [three.js](https://threejs.org/) + [Vite](https://vitejs.dev/). No
game engine. Every model, sound and menu is made in this repo — models from
headless-Blender Python scripts, textures from code, audio synthesized — and
the whole game packs into **one self-contained HTML file** (about 5 MB) that
runs offline from `file://`.

[MIT licensed](#license) · [Contributing](CONTRIBUTING.md) · [Roadmap](docs/ROADMAP.md)

---

## Screenshots

| Bungalow street, morning | City main street |
| --- | --- |
| ![level 1](docs/screenshots/gameplay.png) | ![level 2](docs/screenshots/main-street.png) |
| **Victorians at sunset** | **Rain and a level crossing** |
| ![level 3](docs/screenshots/sunset.png) | ![level 4](docs/screenshots/rain.png) |
| **City block at night** | **Classic isometric camera** (`C` toggles) |
| ![level 5](docs/screenshots/night.png) | ![isometric](docs/screenshots/isometric.png) |

## Play

```bash
git clone https://github.com/macncrash/gigaboy.git
cd gigaboy
npm install
npm run dev        # http://localhost:5173
```

Or build the **single-file** version and just open it (works offline; send the
one file to anyone):

```bash
npm run bundle     # -> gigaboy.html
```

## Controls

Keyboard, a PlayStation or Xbox controller, or touch — the game shows the right
button hints for whatever you last used, and the **Controls** screen (front page
or pause) lets you remap the controller.

| Action | Keyboard | PlayStation | Xbox | Touch |
| --- | --- | --- | --- | --- |
| Steer | `A` / `D` or `←` / `→` | Left stick / D-pad | Left stick / D-pad | `‹` `›` |
| Throw | `Space` | `✕` (also `R1`, `□`) | `A` (also `RB`, `X`) | `THROW` |
| Boost | `W` / `↑` | `R2` | `RT` | `BOOST` (hold) |
| Brake | `S` / `↓` | `L2` (also `○`) | `LT` (also `B`) | `BRAKE` (hold) |
| Camera (chase / isometric) | `C` | `△` | `Y` | `CAM` |
| Pause | `Esc` / `Ctrl+P` | `OPTIONS` | `Menu` | `❚❚` |
| Next music track / Mute / Volume | `Tab` / `M` / `+` `−` | `CREATE` / `L3` | `View` / `LS` | Settings |

Menus work with the D-pad or stick, `✕`/`A` to choose and `○`/`B` to go back.
Controllers use the browser's standard gamepad layout (Chrome, Edge and Safari
report PlayStation pads that way); a pad the browser doesn't recognise gets a
notice instead of scrambled buttons.

<p align="center">
  <img src="docs/screenshots/mobile.png" width="32%" alt="Touch controls on a phone" />
</p>

**Throwing is physical, not auto-aim.** Your delivery lobs out sideways on a
fixed arc and the **dotted line** shows exactly where it will land. Ride so the
arc ends on the customer's **porch ring** (it turns green), or on the
**mailbox** for a bonus, and throw — it's about your lane and your timing.
Customers wait on their porches with an order pin overhead; on two-sided
streets, steer toward the side you want to throw to. Chain clean deliveries for
a **combo multiplier**, grab **crates** to restock, and pick up **power-ups**
(energy drink, star, shield, magnet, double tips).

...and there's a hidden retro mode. You know the code. ↑↑↓↓←→←→ B A

## What's in it

- **Six streets that are different places**: a 1920s bungalow street at dawn,
  a city main street of shops and walk-ups, Victorians at sunset, a post-war
  subdivision in the rain, a working-class city block at night, and a
  mirrored-controls "bizarro" boulevard. Early levels deliver to one side;
  later ones to both. Each street is laid out by a seeded plan — lots of
  different widths and setbacks, corner lots, alleys, cross streets, rail
  crossings — and dressed per household (the gardener, the family with kids,
  the renovation, the one with three cars).
- **~180 models** built from code: 34 houses, apartments, shops and civic
  buildings, each with colour schemes and variant parts; a rigged rider on an e-bike,
  moped or e-unicycle; cars, vans and a freight train; people, a dog, birds;
  street furniture, trees and yard clutter.
- **A living street**: neighbours on the sidewalks, customers who wave or
  shake a fist, a dog that bolts from its yard and chases you (boost or steer
  away), a ball that rolls into the road, sprinklers, bins on collection day.
- **16 hazards** — robot vacuums, potholes, speed bumps, backing-out Priuses,
  swerving sedans, parcel vans, oncoming minivans, wrong-way cyber-pickups,
  rival drones and their dropped packages, Karens, Ring-cam lasers, sidewalk
  delivery bots, the dog, the ball — plus **level crossings** where you brake
  and wait or get flattened. Every hazard is announced, and the warning stays
  up until it has passed.
- **Two cameras**: a chase camera behind the bike and the classic isometric
  view; time of day and weather per level (lit windows, streetlight pools,
  rain, wet roads, lightning).
- **Crash and throw juice**: wipe-outs with a slow-motion beat, breakable
  windows, near-miss bonuses, parcels that land and stay.
- **The GIGaBOY Gazette**: newspaper-styled menus, a route map, a garage with
  three riders, an upgrade shop, a headline for every shift, and **local high
  scores** per level and per campaign run. (An online scoreboard client is in
  the code, switched off: no server is configured.)
- **Procedural audio**: music with switchable styles, ride and traffic sound,
  street ambience and about a hundred effects — all synthesized, zero audio
  files.
- **Runs on phones**: touch controls, a quality setting that steps itself down
  on slow devices, safe-area aware layout.

## Project layout

```
src/
  main.js            boot: styles, asset pack, Game, audio + UI bindings, screen flow
  core/              EventBus + event catalogue, Time, Rng, Quality, math; Debug + Autopilot (harness builds only)
  engine/            generic systems: Spawner, Particles, ownership-aware dispose
  assets/            AssetLibrary / GlbLibrary: every model via assets.instance(name); shadow proxies
  placeholders/      procedural stand-ins so a missing GLB never breaks a build
  data/              content: levels, vehicles, upgrades, power-ups, profile, leaderboards
  input/             Gamepad, device detection, button names and hint glyphs
  game/              Game.js (composition root + frame loop), Input, Attract (menu backdrop), feature flags
  world/
    street/          plan.js (the seeded street plan), Lots, Scenery, Ground, Batcher, dress/ (households, yards, public street, trees)
    ambient/         people, customers, birds, sprinklers
    Rider.js, rider/ the player: animation, crash
  gameplay/          Session (rules + events), Throws, Hazards (+ hazards/<kind>.js), Pickups, Trains, Breakables
  render/            Renderer, Atmosphere + presets, Sky, Rain, StreetLights, ShadowRig, camera/ (chase, iso, see-through cut)
  fx/                FxDirector: shake, particles, slow-motion from bus events
  audio/             mixer, synth, sfx, ride, traffic, ambience, music
  online/            score client (off by default)
  ui/                flow.js (screens + hotkeys), Hud, TouchControls, screens/, gazette/ (newspaper kit)
  styles/            base, hud, touch, screens, retro
assets/
  art/palette.json   the one palette (read by Python and JS)
  blender/           headless-Blender scripts: one Python file per model + the gb helper library
  catalog/           one contract per model (size, anchors, clips, triangle budget)
  glb/               built models (committed; packed into the HTML at build time)
scripts/             harness: shot.mjs (screenshots), smoke.mjs (autopilot plays every level), assets/*, harness/*
docs/
  ROADMAP.md         where it goes next
  overhaul/          STYLE.md (art direction), CONTRACTS.md (module seams), review notes
```

## Contributing

PRs welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, the architecture
tour, the headless test harness, and recipes for adding a hazard, a model, a
power-up or a level.

## License

[MIT](LICENSE) © 2026 macncrash. Fork it, learn from it, build your own game
from the pieces. three.js and fflate are MIT too, so the bundled single-file
build is clean to redistribute.
