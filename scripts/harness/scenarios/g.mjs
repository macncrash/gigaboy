// G — player profile, controls / remapping, device-aware hints, local high
// scores, the online scoreboard client.
//
//   g:screens   every new screen + the HUD intro / pause card for keyboard and pad
//   g:pad       a stubbed DualSense drives everything: walk the front page to
//               Controls, remap Throw to Triangle (Camera swaps onto Cross),
//               enter a name with the letter wheel, start a shift from the
//               menus, throw with Triangle, switch camera with Cross, pause
//               with Options, finish the shift and find the name in the
//               street's local table. Throws on any failed check.
//   g:offline   features.onlineScores off (the default): menus, standings, a
//               shift and its front page — zero non-file requests (shot.mjs
//               fails the run on any), and the "not set up" line is shown
//   g:online    features.onlineScores on, pointed at the local mock
//               (scripts/harness/mock-score-server.mjs on 127.0.0.1 — never a
//               real server): JOIN -> ticket -> SUBMIT -> online standings,
//               a rejected signature, offline queueing + retry, delete-me.
//               Requests to the mock are taken out of the page's request log
//               after checking that nothing else was contacted.
//
// Run: node scripts/shot.mjs g:screens mobile:g:screens g:pad g:offline g:online
import { startMockScoreServer } from '../mock-score-server.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function check(cond, msg, detail) {
  if (!cond) throw new Error(`${msg}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ''}`);
  console.log(`  ok  ${msg}`);
}

// A DualSense in standard mapping, swapped in for navigator.getGamepads.
async function stubPad(page) {
  await page.evaluate(() => {
    if (window.__pad) return;
    const pad = {
      index: 0,
      connected: true,
      mapping: 'standard',
      timestamp: 0,
      id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ pressed: false, touched: false, value: 0 })),
      vibrationActuator: {
        playEffect: () => {
          window.__rumbles = (window.__rumbles || 0) + 1;
          return Promise.resolve('complete');
        },
      },
    };
    window.__pad = pad;
    window.__padOn = false;
    navigator.getGamepads = () => (window.__padOn ? [pad, null, null, null] : [null, null, null, null]);
  });
}
const padOn = (page, on = true) => page.evaluate((v) => (window.__padOn = v), on);
async function press(page, i, ms = 70) {
  await page.evaluate((i) => {
    const b = window.__pad.buttons[i];
    b.pressed = true;
    b.value = 1;
  }, i);
  await wait(ms);
  await page.evaluate((i) => {
    const b = window.__pad.buttons[i];
    b.pressed = false;
    b.value = 0;
  }, i);
  await wait(110);
}
const BTN = { cross: 0, circle: 1, square: 2, triangle: 3, options: 9, up: 12, down: 13, left: 14, right: 15 };
const focusInfo = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return { act: a?.dataset?.act || '', id: a?.dataset?.id || '', text: (a?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40), tag: a?.tagName };
  });
const screen = (page) => page.evaluate(() => window.__game.debug.flow.screen);

async function fresh(page) {
  await page.evaluate(() => {
    localStorage.clear();
    window.__game.debug.flow.toMenu();
  });
  await wait(700);
}

export default ({ dbg, startAndStep }) => ({
  'g:screens': {
    async run(page, ctx) {
      const out = [];
      const flow = (fn, ...a) => page.evaluate((fn, a) => window.__game.debug.flow[fn](...a), fn, a);
      const setDev = (s, k = 'ps') => page.evaluate((s, k) => window.__game.debug.flow.device._set(s, k), s, k);
      const mobile = (page.viewport()?.width || 1280) < 700;
      await fresh(page);
      out.push(await ctx.snap('main', { dom: true }));
      await flow('toControls');
      await wait(400);
      out.push(await ctx.snap('controls-keys', { dom: true }));

      // a pad plugged in and picked up
      await stubPad(page);
      await padOn(page);
      await wait(300);
      await press(page, BTN.down);
      await wait(200);
      await flow('toControls');
      await wait(500);
      out.push(await ctx.snap('controls-pad', { dom: true }));
      await page.evaluate(() => document.querySelector('[data-act="bind"][data-id="throw"]').click());
      await wait(200);
      out.push(await ctx.snap('controls-listening', { dom: true }));
      await page.evaluate(() => document.querySelector('[data-act="back"]').click()); // cancels the listen
      await flow('toName', { first: true });
      await wait(400);
      out.push(await ctx.snap('name-pad', { dom: true }));
      await padOn(page, false);
      await wait(300);
      await setDev(mobile ? 'touch' : 'keyboard');
      await flow('toName', { first: true });
      await wait(300);
      out.push(await ctx.snap(mobile ? 'name-touch' : 'name-keys', { dom: true }));
      await page.evaluate(() => {
        const i = document.querySelector('#gz-name');
        i.value = 'ACE COURIER';
        i.dispatchEvent(new Event('input'));
        document.querySelector('[data-act="done"]').click();
      });

      // a shift with a score: the street's table, the front page
      await startAndStep(page, { level: 1, seed: 1, camera: ctx.camera }, 0);
      await wait(100);
      out.push(await ctx.snap(mobile ? 'hud-intro-touch' : 'hud-intro-keys'));
      await setDev('gamepad', 'ps');
      await padOn(page);
      await wait(200);
      out.push(await ctx.snap('hud-intro-pad'));
      await dbg(page, () => window.__game.debug.flow.setPaused(true));
      await wait(200);
      out.push(await ctx.snap('pause-pad', { dom: true }));
      await page.evaluate(() => document.querySelector('.pause-card [data-act="controls"]').click());
      await wait(300);
      out.push(await ctx.snap('pause-controls', { dom: true }));
      await page.evaluate(() => document.querySelector('[data-act="back"]').click());
      await wait(200);
      check(await page.evaluate(() => getComputedStyle(document.querySelector('.pause-overlay')).display !== 'none'), 'Back from Controls returns to the pause card');
      await dbg(page, () => window.__game.debug.flow.setPaused(false));
      await padOn(page, false);
      await setDev(mobile ? 'touch' : 'keyboard');
      await dbg(page, () => {
        const d = window.__game.debug;
        d.autopilot(true);
        d.step(60 * 40);
        d.end(true, 'target');
      });
      await wait(500);
      out.push(await ctx.snap('front-record', { dom: true }));
      check(await page.evaluate(() => /NEW RECORD/.test(document.querySelector('[data-headline]')?.textContent || '')), 'front page headline says NEW RECORD');
      await flow('toLeaderboard');
      await wait(400);
      out.push(await ctx.snap('leaderboard', { dom: true }));
      check(await page.evaluate(() => /ACE COURIER/.test(document.querySelector('.gz-table')?.textContent || '')), 'the shift is in the local table');
      check(await page.evaluate(() => !!document.querySelector('.gz-online-off')), 'flag off: "online scores are not set up yet" line');
      await page.evaluate(() => document.querySelector('[data-act="board"][data-value="campaign"]').click());
      await wait(200);
      out.push(await ctx.snap('leaderboard-campaign', { dom: true }));
      return out;
    },
  },

  'g:pad': {
    async run(page, ctx) {
      await fresh(page);
      await stubPad(page);
      await padOn(page);
      await wait(400);
      const out = [];
      await press(page, BTN.down); // first touch takes the highlight
      // walk the front page down to Controls
      for (let i = 0; i < 8 && (await focusInfo(page)).act !== 'controls'; i++) await press(page, BTN.down);
      check((await focusInfo(page)).act === 'controls', 'pad reaches Controls on the front page', await focusInfo(page));
      await press(page, BTN.cross);
      await wait(400);
      check((await screen(page)) === 'controls', 'Cross opens Controls');
      check(await page.evaluate(() => document.querySelector('.gz-controls').dataset.tab === 'pad'), 'Controls opens on the controller tab');
      check(await page.evaluate(() => !!document.querySelector('.gz-ctl-row[data-row="throw"] .pb-ps.pb-s')), 'Throw shows the Cross glyph');
      for (let i = 0; i < 12 && !((await focusInfo(page)).act === 'bind' && (await focusInfo(page)).id === 'throw'); i++) await press(page, BTN.down);
      check((await focusInfo(page)).id === 'throw', 'pad reaches Change (Throw)', await focusInfo(page));
      await press(page, BTN.cross);
      await wait(150);
      check(await page.evaluate(() => !!document.querySelector('.gz-ctl-row.listening[data-row="throw"]')), 'press-to-bind is listening');
      out.push(await ctx.snap('listening', { dom: true }));
      await press(page, BTN.triangle);
      await wait(250);
      const binds = await page.evaluate(() => JSON.parse(localStorage.getItem('gigaboy.profile')).controls.pad);
      check(binds.throw === 3 && binds.camera === 0, 'Throw -> Triangle, Camera swapped onto Cross (saved)', binds);
      out.push(await ctx.snap('remapped', { dom: true }));
      await press(page, BTN.circle);
      await wait(400);
      check((await screen(page)) === 'main', 'Circle goes back to the front page');
      check((await focusInfo(page)).act === 'controls', 'the highlight returns to Controls', await focusInfo(page));
      for (let i = 0; i < 8 && (await focusInfo(page)).act !== 'start'; i++) await press(page, BTN.up);
      await press(page, BTN.cross);
      await wait(400);
      check((await screen(page)) === 'name', 'first Start Shift asks for a name');
      // letter wheel: B (up 1) add, A (down 1) add, D (up 3) add, then done
      const wheel = [[BTN.up, 1], [BTN.right, 1], [BTN.down, 1], [BTN.right, 1], [BTN.up, 3], [BTN.right, 1], [BTN.right, 0]];
      for (const [b, n] of wheel) for (let i = 0; i < n; i++) await press(page, b);
      await press(page, BTN.left); // delete ...
      await press(page, BTN.right); // ... and add it again
      check((await page.evaluate(() => document.querySelector('#gz-name').value)) === 'BAD', 'letter wheel spelled BAD', await page.evaluate(() => document.querySelector('#gz-name').value));
      // hotkeys must not fire while the name field has focus (L3 = mute)
      const muted0 = await page.evaluate(() => !!window.__game.debug.flow.hud && JSON.parse(localStorage.getItem('gigaboy.profile')).gz?.settings?.muted);
      await press(page, 10);
      const muted1 = await page.evaluate(() => JSON.parse(localStorage.getItem('gigaboy.profile')).gz?.settings?.muted);
      check(!!muted0 === !!muted1, 'L3 (mute) does nothing while typing a name');
      out.push(await ctx.snap('name', { dom: true }));
      await press(page, BTN.cross); // done
      await wait(500);
      check((await screen(page)) === 'loadout', 'Cross on the wheel = done, on to the garage');
      for (let i = 0; i < 10 && !/start deliver/i.test((await focusInfo(page)).text); i++) await press(page, BTN.down);
      await press(page, BTN.cross);
      await wait(2600);
      const st = () =>
        page.evaluate(() => {
          const g = window.__game;
          return { running: g.running, paused: g.paused, cam: g.cameras.mode, throws: g.debug.events().filter((e) => e.type === 'throw').length };
        });
      const s0 = await st();
      check(s0.running && !s0.paused, 'the shift started from the menus', s0);
      check(await page.evaluate(() => document.querySelector('.hud-intro .pb-ps.pb-n')?.getAttribute('aria-label') === 'Triangle'), 'HUD intro shows Triangle for throw');
      out.push(await ctx.snap('hud-intro'));
      await press(page, BTN.triangle);
      await wait(250);
      const s1 = await st();
      check(s1.throws === s0.throws + 1, 'Triangle throws', { before: s0.throws, after: s1.throws });
      await press(page, BTN.cross);
      await wait(250);
      const s2 = await st();
      check(s2.cam !== s1.cam && s2.throws === s1.throws, 'Cross now switches the camera (and does not throw)', { s1, s2 });
      await press(page, BTN.options);
      await wait(300);
      check((await st()).paused, 'Options pauses');
      check(await page.evaluate(() => /resume/i.test(document.querySelector('[data-pause-keys]')?.textContent || '') && !!document.querySelector('[data-pause-keys] .pb')), 'pause card shows pad buttons');
      out.push(await ctx.snap('pause', { dom: true }));
      await press(page, BTN.circle);
      await wait(300);
      check(!(await st()).paused, 'Circle resumes');
      const end = await dbg(page, () => {
        const d = window.__game.debug;
        d.autopilot(true);
        const st = d.step(60 * 40);
        d.end(true, 'target');
        return st;
      });
      await wait(500);
      // (the street is whatever the campaign position was when the page loaded)
      const rows = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('gigaboy.scores')).levels).flat());
      check(rows.some((r) => r.name === 'BAD' && r.score > 0 && r.vehicle), 'the shift is in the local table as BAD', { rows, end });
      out.push(await ctx.snap('front-page', { dom: true }));
      return out;
    },
  },

  'g:offline': {
    async run(page, ctx) {
      check(await page.evaluate(() => window.__game.features.onlineScores === false), 'features.onlineScores is off by default');
      await fresh(page);
      await page.evaluate(() => window.__game.debug.flow.toLeaderboard());
      await wait(300);
      check(await page.evaluate(() => !!document.querySelector('.gz-online-off') && !document.querySelector('[data-act="source"]')), 'standings: local only, with the "not set up" line');
      await startAndStep(page, { level: 1, seed: 1, camera: ctx.camera }, 0);
      await dbg(page, () => {
        const d = window.__game.debug;
        d.autopilot(true);
        d.step(60 * 30);
        d.end(true, 'target');
      });
      await wait(400);
      check(await page.evaluate(() => !document.querySelector('.gz-online-card')), 'front page: no scoreboard card');
      const reqs = page.gbLog.requests.filter((u) => !/^(file|data|blob):/.test(u));
      check(reqs.length === 0, 'zero non-file requests', reqs);
      return [await ctx.snap('front-page', { dom: true })];
    },
  },

  'g:online': {
    async run(page, ctx) {
      const mock = await startMockScoreServer();
      const out = [];
      try {
        await fresh(page);
        await page.evaluate((url) => {
          window.__game.features.onlineScores = true;
          window.__game.debug.flow.online.configure({ baseUrl: url, game: 'gigaboy' });
          const p = JSON.parse(localStorage.getItem('gigaboy.profile'));
          p.name = 'MOCKY';
          p.named = true;
          localStorage.setItem('gigaboy.profile', JSON.stringify(p));
          window.__game.debug.flow.toMenu();
          window.__game.debug.flow.toLeaderboard();
        }, mock.url);
        await wait(400);
        check(await page.evaluate(() => !!document.querySelector('[data-act="join"]') && !!document.querySelector('[data-act="never"]')), 'standings offer JOIN / NOT NOW / NEVER');
        out.push(await ctx.snap('offer', { dom: true }));
        await page.evaluate(() => document.querySelector('[data-act="join"]').click());
        await wait(600);
        check(mock.state.players.size === 1 && [...mock.state.players.values()][0].name === 'MOCKY', 'JOIN registered with the mock (id + name)');
        const pid = await page.evaluate(() => JSON.parse(localStorage.getItem('gigaboy.profile')).id);
        check(mock.state.players.has(pid), 'registered under the profile UUID');
        check(await page.evaluate(() => !JSON.parse(localStorage.getItem('gigaboy.profile')).token), 'the token is not in the profile');
        out.push(await ctx.snap('joined', { dom: true }));

        // shift: ticket at start, SUBMIT on the front page
        await startAndStep(page, { level: 2, seed: 2, camera: ctx.camera }, 0);
        await wait(400);
        check(mock.state.tickets.size === 1, 'a ticket was taken at shift start');
        await dbg(page, () => {
          const d = window.__game.debug;
          d.autopilot(true);
          d.step(60 * 30);
          d.end(true, 'target');
        });
        await wait(400);
        check(await page.evaluate(() => ['submit', 'skip', 'always'].every((a) => document.querySelector(`.gz-online-card [data-act="${a}"]`))), 'front page asks SUBMIT / SKIP / ALWAYS');
        out.push(await ctx.snap('ask', { dom: true }));
        await page.evaluate(() => document.querySelector('.gz-online-card [data-act="submit"]').click());
        await wait(700);
        check(mock.state.runs.length === 1 && mock.state.runs[0].status === 'accepted' && mock.state.runs[0].stage === 2, 'run accepted with its ticket', mock.state.runs);
        check(await page.evaluate(() => /Score sent/.test(document.querySelector('.gz-online-card')?.textContent || '')), 'front page says the score was sent');
        out.push(await ctx.snap('sent', { dom: true }));

        // online standings
        await page.evaluate(() => window.__game.debug.flow.toLeaderboard(undefined, 1));
        await wait(300);
        await page.evaluate(() => document.querySelector('[data-act="source"][data-value="online"]').click());
        await wait(700);
        check(await page.evaluate(() => /MOCKY/.test(document.querySelector('.gz-table.online')?.textContent || '')), 'online standings list the run');
        out.push(await ctx.snap('standings-online', { dom: true }));

        // rejected signature: a token the server never issued
        const before = mock.state.rejected.length;
        const res = await page.evaluate(async () => {
          const c = window.__game.debug.flow.online;
          const good = c.token;
          c.token = 'f'.repeat(64);
          const b = await c.fetchBoard(2);
          return { board: b, registered: c.registered, good: good.length };
        });
        check(mock.state.rejected.length === before + 1 && mock.state.rejected.at(-1).why === 'bad signature', 'mock rejects a bad signature', mock.state.rejected);
        check(res.board === null && !res.registered, 'client treats the 401 as signed out');

        // join again, then offline: the run is queued and handed in later
        await page.evaluate(() => {
          window.__game.debug.flow.toMenu();
          window.__game.debug.flow.toLeaderboard();
        });
        await wait(300);
        // the old ID is still registered on the server: a fresh profile ID joins
        await page.evaluate(() => {
          const p = JSON.parse(localStorage.getItem('gigaboy.profile'));
          p.id = crypto.randomUUID();
          localStorage.setItem('gigaboy.profile', JSON.stringify(p));
          window.__game.debug.flow.toMenu();
          window.__game.debug.flow.toLeaderboard();
        });
        await wait(300);
        await page.evaluate(() => document.querySelector('[data-act="join"]').click());
        await wait(600);
        check(await page.evaluate(() => window.__game.debug.flow.online.registered), 'joined again');
        await page.evaluate(() => window.__game.debug.flow.online.setUpload('always'));
        mock.setDown(true);
        await startAndStep(page, { level: 1, seed: 1, camera: ctx.camera }, 0);
        await dbg(page, () => {
          const d = window.__game.debug;
          d.autopilot(true);
          d.step(60 * 30);
          d.end(true, 'target');
        });
        await wait(900);
        const q = await page.evaluate(() => window.__game.debug.flow.online.queue.length);
        check(q === 1, 'offline: ALWAYS run is queued', q);
        check(await page.evaluate(() => /Offline/.test(document.querySelector('.gz-online-card')?.textContent || '')), 'front page says it will be sent later');
        out.push(await ctx.snap('queued', { dom: true }));
        const runs0 = mock.state.runs.length;
        mock.setDown(false);
        await page.evaluate(() => window.__game.debug.flow.online.flush());
        await wait(700);
        check((await page.evaluate(() => window.__game.debug.flow.online.queue.length)) === 0 && mock.state.runs.length === runs0 + 1, 'back online: the queued run is handed in');

        // delete my online profile (two presses)
        await page.evaluate(() => window.__game.debug.flow.toLeaderboard());
        await wait(300);
        await page.evaluate(() => document.querySelector('[data-act="forget"]').click());
        await wait(100);
        await page.evaluate(() => document.querySelector('[data-act="forget"]').click());
        await wait(600);
        check(mock.state.players.size === 1 && !(await page.evaluate(() => window.__game.debug.flow.online.registered)), 'delete-me removed the player on the server and locally');
        out.push(await ctx.snap('deleted', { dom: true }));

        // every request went to the mock, on 127.0.0.1
        const other = page.gbLog.requests.filter((u) => !/^(file|data|blob):/.test(u) && !u.startsWith(mock.url));
        check(other.length === 0, 'no request to any host but the local mock', other);
        console.log(`  mock saw ${mock.log.length} requests (${mock.log.filter((l) => l.method !== 'OPTIONS').length} after preflights)`);
        page.gbLog.requests = page.gbLog.requests.filter((u) => !u.startsWith(mock.url));
      } finally {
        await page.evaluate(() => (window.__game.features.onlineScores = false));
        await mock.close();
      }
      return out;
    },
  },
});
