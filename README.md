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
npm run build    # production build -> dist/
npm run preview  # preview the production build
```

## Controls

| Action | Desktop | Mobile |
| --- | --- | --- |
| Steer | `A` / `D` or `←` / `→` | left-thumb drag |
| Boost | `W` / `↑` / `Shift` | drag thumb to upper-left |
| Throw | click/swipe (right half) | right-thumb swipe |

A swipe sets the throw vector; a tap throws straight ahead. Land deliveries on
the **green porch pads** for tips. Hitting **windows** or **hazards** costs stars.

## Project layout

```
src/
  main.js              entry + screen-flow state machine
  style.css            all UI / HUD styling (neon arcade theme)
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
throw mechanic with porch/window resolution, two hazard types (Roomba,
Cybertruck), scoring, star rating, stamina, and persistent tips.

### Not yet built (see `docs/PRD.md`)
- Remaining hazards: Karen slowdown zones, Ring doorbell lasers, rival drones
- Upgrade shop & leaderboard screens (currently stubbed)
- Real art/audio assets (geometry is placeholder primitives)
- Multiple neighborhoods / campaign progression
- Determinism pass for competitive leaderboards
