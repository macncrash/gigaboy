# G — player profile, controller options, online scoreboard (runtime, step 2)

Read first: `WAVE2.md`, `RUNTIME.md`, `CONTRACTS.md`. The owner asked for
"playstation controller controls of course. Also we need high score and all
that from" his other games. Controller play already works
(`src/input/Gamepad.js`, wired through `src/game/Input.js`: stick/D-pad steer,
Cross throw, R2 boost, L2 brake, Triangle camera, Options pause, Create next
track, L3 mute; it drives menus by moving DOM focus, and rumbles). The Gazette
menus and HUD were just rebuilt by B5 — build on them, in their style.

**You own:** `src/online/**`, `src/profile/**`, `src/input/**`,
`src/data/profile.js`, `src/data/leaderboard.js`, `src/ui/screens/**`,
`src/ui/flow.js`, `src/ui/Hud.js`, `src/ui/bindings.js`, `src/styles/**`,
`scripts/harness/mock-score-server.mjs`, `scripts/harness/scenarios/g.mjs`;
append-only: `src/game/features.js`, `src/core/events.js`.
Not yours: `src/game/Game.js`, `src/game/Input.js` (contractRequests).

## Reference (read, do not copy files into the repo)

- `/private/tmp/claude-502/s/132873835452/scratchpad/s3garally-ref/s3garally/`
  — `README.md` and `src/game/profile.{h,cpp}`: profile = name ≤ 12 chars +
  permanent random UUID; **name entry with a pad** (up/down pick a letter,
  right adds, left deletes); button labels shown for the pad you hold;
  remapping under CONTROLS; rumble.
- `/Users/zachary/dev/s3games/s3mdemo/src/console/score.h` and `score.cpp`
  — the ScoreClient. Read only those two files (do not list that directory;
  it is huge). Consent flow: first offer **JOIN / NOT NOW / NEVER**; after a
  run **SUBMIT / SKIP / ALWAYS**. Endpoints: `POST /v1/players {id,name}`,
  `POST /v1/tickets {game,stage}`, `POST /v1/runs`,
  `GET /v1/leaderboard/<game>/<stage>`, `GET /v1/stats`,
  `DELETE /v1/players/me`. Auth header
  `X-S3-Auth: id:ms:nonce:HMAC-SHA256(SHA-256(token), METHOD\nPATH\nms\nnonce\nhex(SHA-256(body)))`.

## Must do

1. **Controls screen** (from the main menu and the pause card): shows the
   layout for the connected pad with its own glyphs (✕ ○ □ △ / A B X Y),
   **remap** every action (press-to-bind, conflicts swap, reset to default),
   rumble on/off, stick deadzone, invert-nothing-by-default; keyboard
   bindings listed too. Saved in the profile. Works entirely with a pad,
   entirely with a keyboard, and by touch.
2. **Hints follow the device.** The level intro card, tutorial prompts, pause
   card, toasts and menu footers show the buttons of the device last used
   (`input.scheme`, `input.pad.labels()`, the `gb:pad` window event) —
   never "press C" to a pad player or a key name on a phone. Replace the
   temporary `.pad-notice` styling with the Gazette look.
3. **Profile + name entry.** Name ≤ 12 chars and a permanent UUID
   (`crypto.randomUUID`), in `localStorage`, migrated from today's profile
   without losing campaign position, upgrades or camera pick. Name entry
   usable with a pad (letter wheel as in the reference), keyboard and touch.
   Hotkeys must not fire while typing.
4. **Local high scores** per level and for the whole campaign (top 10, name,
   score, stars, date, vehicle), shown on the Leaderboard screen and on the
   end-of-shift summary ("NEW RECORD" in the headline), working offline and
   from `file://`.
5. **Online scoreboard client** `src/online/ScoreClient.js`, a faithful port
   of the reference protocol using `fetch` + WebCrypto (HMAC-SHA-256):
   register, ticket at shift start, run submit at shift end, leaderboard
   fetch, delete-me. Consent exactly as the reference (JOIN / NOT NOW /
   NEVER, then SUBMIT / SKIP / ALWAYS), plus a "delete my online profile"
   action. Queue-and-retry when offline; every failure is quiet and the game
   never blocks on the network.
   **It ships switched off**: `features.onlineScores = false` and the server
   base URL/game slug in one config object. With the flag off the game makes
   **zero** network requests (the single-file smoke asserts local-only
   requests — keep it passing) and the UI shows local scores only, with one
   line saying online scores are not set up yet.
   **Never contact the real server** (`s3.cyberducky.ai` or any other host):
   develop and test only against `scripts/harness/mock-score-server.mjs`, a
   small Node HTTP server on 127.0.0.1 that you write to implement the same
   endpoints and verify the auth header. Going live needs a game slug and
   CORS on the owner's server; that is the owner's decision, not yours.

## Prove it

`npm run build`, `budget.mjs`, full smoke (exit 0), `ownership-check
--package G`. Headless runs with a stubbed pad (see
`/private/tmp/claude-502/s/132873835452/scratchpad/lead/padtest.mjs` for how
the pad is faked): remap a button and play with it; enter a name with the
pad; finish a shift and see it in the local table; with the flag on and the
mock server, the full JOIN → ticket → submit → leaderboard round trip, a
rejected signature, and offline queueing; with the flag off, zero non-file
requests. Screenshots of every new screen at 1280×720 and 390×844.

## What B5 left for you (merged; read `src/ui/gazette/**`, `src/ui/flow.js`)

- Screens are `.screen.gz[data-screen=main|route|loadout|shop|leaderboard|settings|summary]`
  under `#ui-root`; pause is `.pause-overlay > .pause-card`. Actions carry
  `data-act` (main: start, route, upgrades, leaderboard, settings; route:
  pick + `data-i`; garage: ride + `data-id`, confirm; shop: buy; settings:
  set + `data-key`/`data-value`, vol, track; summary: next, upgrades, board,
  quit; pause: resume, mute, music, camera, quit; everywhere: back).
- Flow hooks made for a gamepad: `flow.focusMove(dir)`, `flow.back()`,
  `flow.activate()`, `flow.screen` ('pause' | 'play' | a screen id). The pad
  currently moves DOM focus itself (`Gamepad.js` `_move/_choose/_back`) and
  that works on these screens — switch to the flow hooks if they behave
  better (e.g. returning focus to the item you came from, which is a known
  gap: coming back from a sub-screen lands on Start Shift).
- `Leaderboard({rows})` takes `{rank, name, score, you, level?, delivered?}`
  from any source; `el.setRows(rows, {title, note})` swaps rows live;
  `localRows(name)` builds the local list. Name entry is
  `input#gz-name[data-name]` (maxlength 12).
- The profile has an additive `profile.gz` field (`reached`, `best{level:
  {score, net, stars, delivered, target, success}}`, `issue`, `settings
  {volume, muted, track, quality, reduceMotion}`) — document and migrate it.
- Open items handed to you: the two-sided throw chip says "hold [<] for
  left" on touch and to pad players (wording must follow the device); add a
  camera-mode class on `#app` (`cam-iso` / `cam-chase`) and use it to keep
  the landscape-phone throw-side chip off the next porch in iso; on
  landscape phones the main menu shows only two items above the fold.
