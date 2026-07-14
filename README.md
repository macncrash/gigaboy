# Gig-Boy: The Delivery Dash

An isometric arcade delivery game — a modern reimagining of the 1980s *Paperboy*.
Ride a micromobility vehicle down hazard-filled suburban streets, hurling fast
food and packages onto porches while dodging Cybertrucks, Roombas, and Karens.
Keep your 5-Star Rating up or get **Deactivated**.

Built with [three.js](https://threejs.org/) + [Vite](https://vitejs.dev/).

## Quick start

```bash
npm install
npm run dev      # dev server at http://localhost:5173
npm run build    # single-file build -> dist/index.html (everything inlined)
npm run preview  # preview the production build
```

## Sharing it

`npm run build` produces a **single self-contained `dist/index.html`** — the
whole game (three.js, CSS, synth audio) inlined into one file, no external
assets. To get it in front of people:

- **Send it directly** — anyone can open the `.html` file in a browser.
- **Any static host** — drop the file on GitHub Pages, Netlify, itch.io
  (HTML5 project), Cloudflare Pages, an S3 bucket, etc.
- **Local** — double-click to play offline.

## Controls

Fully playable with the keyboard alone — no mouse required.

| Action | Keyboard | Mobile |
| --- | --- | --- |
| Steer | `A` / `D` or `←` / `→` | left-thumb drag |
| Boost | `↑` / `W` | drag thumb to upper-left |
| Brake | `↓` / `S` | — |
| Throw | `Space` | right-thumb tap/swipe |
| Music / Volume / Pause / Mute | `Tab` / `+` `-` / `⌘P` / `M` | — |

Throws are **auto-aimed**: a white **reticle ring** marks the porch your next
delivery will hit. Steer so the reticle lands on a porch, then press `Space`.
Land on the **green porch pads** for tips; hitting **windows** or **hazards**
costs stars. (On mobile, a swipe sets a manual throw vector instead.)

Out of burgers? Ride through a glowing **🍔 restock crate** on the road to refill
your ammo to max.

## Project layout

```
src/
  main.js              entry + screen-flow state machine
  style.css            all UI / HUD styling (neon arcade theme)
  engine/              generic, game-agnostic systems (reusable)
    Audio.js           Web Audio engine: buses, synth primitives, music scheduler
  data/
    vehicles.js        driver/vehicle stats (Hustler, Zoomer, Multi-Apper)
    profile.js         localStorage-backed star rating + tips
  game/
    Game.js            renderer, ortho camera, session loop, scoring
    World.js           street, houses, porches/windows, projectiles, hazards
    Input.js           keyboard + dual-thumb touch
  ui/
    Hud.js             in-game HUD overlay + floating combat text
    screens/           MainMenu, Loadout, Summary (per docs/ specs)
docs/                  PRD + screen specifications
```

## Status

Playable vertical slice / scaffold. Implemented: full screen flow (menu →
loadout → game → summary), isometric scrolling street with streamed houses,
keyboard auto-aim throw with targeting reticle, porch/window resolution, all
five PRD hazards (Roomba, Cybertruck, Karen slowdown zone, Ring scanning laser,
rival delivery drone), restock crates, scoring, star rating, stamina, and a
persistent upgrade shop (thermal bags → ammo, throwing arm → range, battery →
boost) that spends earned Tips.

### Not yet built (see `docs/PRD.md`)
- Online/global leaderboard (the current board is local per-device)
- Real art/audio assets (geometry is placeholder primitives)
- Multiple neighborhoods / campaign progression
- Determinism pass for competitive leaderboards

## License

[MIT](LICENSE) © 2026 macncrash. Open source — fork it, learn from it, build your
own game with the pieces (see [docs/ROADMAP.md](docs/ROADMAP.md) for the
engine-vs-content split).
