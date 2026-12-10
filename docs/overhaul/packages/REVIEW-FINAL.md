# Final adversarial review — common brief

You are one of four independent reviewers of GIGaBOY: The Delivery Dash, a
three.js arcade delivery game ("modern Paperboy") shipped as one
self-contained HTML file. A team has just finished a large overhaul. Your job
is to find what is wrong with it before the owner does. You are not here to
be encouraging: a finding that is real and reproducible is worth more than
any praise, and "looks fine" is not a finding. But do not invent problems —
every finding must carry evidence a sceptical lead can check in minutes.

## What the owner said (this is the acceptance test)

- First build: "If the game isn't playable and looks terrible what is the
  point compared to what people are making today. It needs to have a lot more
  to really wow anyone now."
- Checkpoint 1: "all the buildings are all the same… It is not as variable as
  it needs to be. Apartments, different style houses, one story, two story,
  victorians… the neighborhood needs to look more real."
- Checkpoint 2: "all the street's houses seem too much the same like it was
  made for a ghost military town for a simulation, not a real suburban
  neighborhood street or city street."
- He asked for PlayStation controller support and the high-score system from
  his other games, and rejected, long ago, any throw that "automatically goes
  to the right place" — throwing must stay physical and skill-based.

## What exists

- Code: read-only worktree `/Users/zachary/dev/games/gigaboy/.claude/worktrees/review`
  (tag `overhaul-s2`). **Do not edit, commit, or switch branches there**; three
  other reviewers share it. Write only inside your own scratch directory.
- The shipped file as the owner gets it:
  `/private/tmp/claude-502/s/132873835452/scratchpad/review-gigaboy.html` (4.95 MB).
- Docs: `docs/overhaul/CONTRACTS.md`, `STYLE.md`, `packages/WAVE2.md`,
  `packages/RUNTIME.md` (harness commands), `REVIEW-MID.md` (what the last
  review found — check those are really fixed, do not assume).
- Harness (headless Chromium against a `file://` build; set `GB_SCRATCH` to
  your scratch dir first, every time — builds and shots go there):
  `node scripts/shot.mjs <scenario…> --camera chase,iso [--grid]` (scenarios in
  `scripts/harness/scenarios/*.mjs`: `flipbook:<level>`, `mobile:<scenario>`,
  `s1a:survey`, `s1b:spots`, `s1b:lots`, `b2:*`, `b3:*`, `b4:*`, `b5:screens`,
  `g:*`, `b7:*` …), `node scripts/smoke.mjs --levels 1-6 --camera chase,iso
  [--perf] [--features a,b]`, `window.__game.debug` for your own scripts
  (see `scripts/harness/lib.mjs`; a controller can be faked — see
  `/private/tmp/claude-502/s/132873835452/scratchpad/lead/padtest.mjs`).
- Known soft spots the team already admits (verify, quantify, and go beyond
  them — do not just repeat them): level 5 passes the autopilot with little
  margin; the customer side of two-sided streets has a regular porch rhythm;
  customer pick-up and carry animations are stiff, doors do not open, the dog
  is blocky; nobody has listened to the audio; keyboard keys cannot be
  remapped; post-war front lawns (level 4) read open; chase draw calls peak
  at 170 of 180 on level 4.

## Rules

- Read-only on the code. Headless only: never open a browser window, never
  start a dev server, never kill processes by name. No network: never contact
  any remote host (the online scoreboard is off and must stay untested
  against anything but the repo's local mock server).
- Avoid `rm` in compound shell commands; keep shell commands simple.
- **Look at the game.** Read your own screenshots (the Read tool shows
  images). Judge frames the way a stranger scrolling past a clip would.
- Severity: **blocker** (the owner would stop playing or reject it),
  **major** (clearly hurts the result), **minor**. Be strict about the
  difference; a list of thirty "majors" is useless.

## Report (your final message, read by the lead)

1. Verdict in three sentences: would this wow someone today, and what is the
   single biggest thing in the way?
2. Findings, most severe first. Each: severity, one-line statement, the
   evidence (screenshot path / exact command / file:line / measured number),
   how to reproduce, and — if you can see it — the likely fix and where.
3. What you checked and found sound (so the lead knows it was looked at).
4. What you could not check.
Keep it under about 1,500 words; evidence paths instead of prose.
