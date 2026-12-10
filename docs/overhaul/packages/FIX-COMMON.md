# Fix round — common rules

You are fixing verified findings from the final adversarial review
(`docs/overhaul/REVIEW-FINAL.md`; `[V]` = the lead reproduced it). Reviewer
evidence and repro scripts are in `/private/tmp/claude-502/s/132873835452/scratchpad/rv1..rv4`
(read-only for you; copy what you need).

- Work only in your own worktree, on your own branch. Commit there as
  `macncrash <macncrash@users.noreply.github.com>`; **no Co-Authored-By or any
  attribution trailer**; `git add` explicit paths; never push; never touch
  another worktree or the main checkout.
- Edit only files your package owns (`docs/overhaul/ownership.json`); needs in
  other files go in `contractRequests` in your report.
- Headless only (Puppeteer's own Chromium through the harness). Never open a
  browser window, never start a dev server, never kill processes by name. No
  network: never contact a remote host; the online scoreboard stays off and is
  tested only against `scripts/harness/mock-score-server.mjs`.
- Avoid `rm` in compound shell commands.
- **Do not change level targets or time limits** (`src/data/levels.js`
  `target`, `timeLimit`, speeds): they are the owner's hand-tuned numbers.
  Throwing stays physical: no aim assist, no homing.
- The game ships as one self-contained HTML that works from `file://`; no
  third-party assets.
- Reproduce each finding before you fix it, and prove the fix with the same
  script or scenario. If a finding does not reproduce, say so; do not "fix" it.
- Gates before you report (export `GB_SCRATCH` to your scratch dir first):
  `npm run build`; `node scripts/harness/budget.mjs`;
  `node scripts/smoke.mjs --levels 1-6 --camera chase,iso` (exit 0, leak gate
  flat); `node scripts/harness/ownership-check.mjs --package <id>`;
  `npm run assets:check` if you touched assets; your scenario shots in both
  cameras — **read your own PNGs**.
- Report (final message): per finding — fixed / partly / not fixed, the
  evidence (command, numbers before → after, screenshot paths); smoke table
  before → after (orders, time, hits, missed, calls); anything you made worse
  or are unsure of; `contractRequests`. Under ~900 words.
