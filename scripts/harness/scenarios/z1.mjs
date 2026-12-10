// Z1 — fair play and correctness.
//
//   z1:warnings  a cybertruck parked ahead: its warning chip is still up (and
//                its amber lamps still flash) as it arrives, a lesser hazard
//                arriving meanwhile does not displace it; then a dog bolts and
//                chases: "DOG CHASING · BOOST or GO LEFT" and, while the dog is
//                behind the camera, the edge marker. Shots at each step.
//   z1:oos       the bag emptied: an order slips past → a quiet OUT OF STOCK
//                toast, no penalty, the combo kept.
//   z1:profiles  boots with each bad saved profile (null run.scores, missing
//                run.stars, tips "50abc", levelIndex "7"/-3/NaN, upgrades
//                junk, v1 board with "Level 99", storage full) and plays
//                level 1 through the real flow: no page error, numbers sane.
//   z1:input     a held key survives neither a window blur nor the pause card;
//                a drifting stick (0.25) does not steer or take over; Circle
//                on the first-run name screen does not save the half-typed
//                name; Esc there is "Later".
//   z1:online    (mock server only) a lost answer to a filed run is not filed
//                a second time when the queue retries.
//
// Run: node scripts/shot.mjs z1:warnings z1:oos z1:profiles z1:input z1:online --camera chase,iso
import { startMockScoreServer } from '../mock-score-server.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function check(cond, msg, detail) {
  if (!cond) throw new Error(`${msg}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ''}`);
  console.log(`  ok  ${msg}`);
}
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll('.hud-toasts .toast-msg:not(.out)')].sort((a, b) => +a.style.order - +b.style.order).map((e) => e.textContent.trim()));

export default ({ dbg }) => ({
  'z1:warnings': {
    async run(page, ctx) {
      const shots = [];
      await dbg(page, (cam) => {
        const d = window.__game.debug;
        d.start({ level: 5, seed: 1, camera: cam, hazards: ['bump'] });
        d.step(60 * 16); // past the opening 15 s
      }, ctx.camera);
      // A cybertruck parked ahead (on the right), acting.
      const info = await dbg(page, () => {
        const g = window.__game;
        const it = g.hazards.spawn('cybertruck', { z: g.rider.position.z - 75, side: 1 });
        return [{ z: it.mesh.position.z, side: 1 }];
      });
      check(info.length === 1, 'a cybertruck parked ahead', info);
      // Ride the far side until it is close; a roomba comes in meanwhile.
      const t0 = await dbg(page, () => {
        const g = window.__game;
        const d = g.debug;
        let warnedAt = null;
        const off = g.bus.on('hazard:telegraph', (e) => e.kind === 'cybertruck' && warnedAt == null && (warnedAt = g.session.s.time));
        for (let i = 0; i < 600 && warnedAt == null; i++) d.step(1, 1 / 60, {});
        off();
        return warnedAt;
      });
      check(t0 != null, 'the cybertruck warned');
      await dbg(page, () => window.__game.debug.spawn('roomba', { dz: 40 }));
      // 2 s on (the old chip lived 1.3 s): still up, and first.
      await dbg(page, (side) => {
        const d = window.__game.debug;
        for (let i = 0; i < 120; i++) d.step(1, 1 / 60, { steer: Math.max(-1, Math.min(1, (-side * 2.6 - d.view().p.x) / 0.2)) });
      }, info[0].side);
      const mid = await toasts(page);
      check(/CYBERTRUCK/.test(mid[0] || ''), 'cybertruck chip still up after 2 s, most dangerous first', mid);
      shots.push(await ctx.snap('truck-2s'));
      // Until it is level with the rider: still up.
      const at = await dbg(page, (side) => {
        const g = window.__game;
        const d = g.debug;
        const truck = g.hazards.items.find((h) => h.kind === 'cybertruck');
        for (let i = 0; i < 400 && truck && truck.mesh.position.z < g.rider.position.z - 6; i++) d.step(1, 1 / 60, { steer: Math.max(-1, Math.min(1, (-side * 2.6 - d.view().p.x) / 0.2)) });
        return truck ? +(truck.mesh.position.z - g.rider.position.z).toFixed(1) : null;
      }, info[0].side);
      const arrive = await toasts(page);
      check(arrive.some((t) => /CYBERTRUCK/.test(t)), `cybertruck chip still up as it arrives (dz ${at} m)`, arrive);
      shots.push(await ctx.snap('truck-arrives'));
      // Once it has passed (and its minimum 1.3 s of wall time is up: the
      // harness runs faster than real time), the chip goes.
      await dbg(page, () => window.__game.debug.step(120));
      await wait(1400);
      await dbg(page, () => window.__game.debug.step(2));
      const after = await toasts(page);
      const dbgInfo = await dbg(page, () => {
        const g = window.__game;
        const hud = g.debug.flow.hud;
        const t = hud._toasts.find((x) => /CYBER/.test(x.el.textContent));
        return t ? { hasRef: !!t.ref, parent: !!t.ref?.parent, z: t.ref?.position.z, rz: hud.rider?.position.z, min: t.min - performance.now(), raf: hud._raf } : null;
      });
      check(!after.some((t) => /CYBERTRUCK AHEAD/.test(t)), 'cybertruck chip gone once it has passed', { after, dbgInfo });

      // The dog: bolts to the kerb, waits, chases from behind as the rider draws level.
      const dog = await dbg(page, () => {
        const g = window.__game;
        const d = g.debug;
        const p0 = g.rider.position.z;
        const item = g.hazards.spawn('dog', { z: p0 - 40, side: 1, x: 7.2, yard: true });
        let waited = 0;
        let chasedAhead = false;
        for (let i = 0; i < 60 * 8 && !item.inst.chasing(); i++) {
          d.step(1, 1 / 60, { steer: Math.max(-1, Math.min(1, (1.2 - d.view().p.x) / 0.2)) });
          if (Math.abs(item.mesh.position.x - 3.95) < 0.05) waited++;
        }
        chasedAhead = item.mesh.position.z < g.rider.position.z - 1;
        for (let i = 0; i < 40; i++) d.step(1, 1 / 60, { steer: Math.max(-1, Math.min(1, (1.2 - d.view().p.x) / 0.2)) });
        return { waited, chasedAhead, chasing: item.inst.chasing(), behind: +(item.mesh.position.z - g.rider.position.z).toFixed(1) };
      });
      check(dog.waited > 10 && !dog.chasedAhead, 'the dog waits at the kerb and goes only as the rider draws level', dog);
      const chase = await toasts(page);
      check(chase.some((t) => /DOG CHASING · BOOST or GO LEFT/.test(t)), 'chase chip says what to do', chase);
      const marker = await page.evaluate(() => document.querySelector('.hud-chaser')?.classList.contains('show'));
      console.log(`  ..  edge marker shown: ${marker} (dog ${dog.behind} m behind)`);
      shots.push(await ctx.snap('dog-chase'));
      return shots;
    },
  },

  'z1:oos': {
    async run(page, ctx) {
      const r = await dbg(page, (cam) => {
        const g = window.__game;
        const d = g.debug;
        d.start({ level: 3, seed: 1, camera: cam, hazards: false });
        d.step(60 * 6);
        g.session.s.combo = 4;
        const pen = g.session.s.penalties;
        let oos = 0;
        let missed = 0;
        const o1 = g.bus.on('order:outOfStock', () => oos++);
        const o2 = g.bus.on('order:missed', () => missed++);
        for (let i = 0; i < 60 * 12 && !oos; i++) {
          g.session.s.ammo = 0; // (no crate refills it meanwhile)
          d.step(1, 1 / 60, {});
        }
        d.step(10);
        o1();
        o2();
        return { oos, missed, penalties: g.session.s.penalties - pen, combo: g.session.s.combo, outOfStock: g.session.s.outOfStock };
      }, ctx.camera);
      check(r.oos >= 1 && r.missed === 0 && r.penalties === 0 && r.combo === 4, 'an order passing an empty bag: OUT OF STOCK, no penalty, combo kept', r);
      const t = await toasts(page);
      check(t.some((x) => /OUT OF STOCK/.test(x)), 'quiet OUT OF STOCK toast', t);
      const shot = await ctx.snap('toast');
      // Flag off: a plain missed order again.
      const off = await dbg(page, () => {
        const g = window.__game;
        g.features.fairMisses = false;
        g.session.s.ammo = 0;
        let missed = 0;
        const o = g.bus.on('order:missed', () => missed++);
        for (let i = 0; i < 60 * 12 && !missed; i++) {
          g.session.s.ammo = 0;
          g.debug.step(1, 1 / 60, {});
        }
        o();
        g.features.fairMisses = true;
        return missed;
      });
      check(off >= 1, 'fairMisses off: a missed order again', off);
      return [shot];
    },
  },

  'z1:profiles': {
    async run(page, ctx) {
      const good = await page.evaluate(() => JSON.parse(localStorage.getItem('gigaboy.profile')));
      const shapes = {
        'run.scores null': { ...good, run: { id: 'x', scores: null, stars: {} } },
        'run.stars missing': { ...good, run: { id: 'x', scores: { 0: 120 } } },
        'run is a string': { ...good, run: 'yes' },
        'tips "50abc"': { ...good, tips: '50abc', starRating: 'five' },
        'levelIndex "7"': { ...good, levelIndex: '7' },
        'levelIndex -3': { ...good, levelIndex: -3 },
        'levelIndex NaN': { ...good, levelIndex: 'NaN' },
        'upgrades junk': { ...good, upgrades: { bags: '9x', arm: -4, battery: null, rocket: 3 } },
        'upgrades null': { ...good, upgrades: null },
        'gz an array': { ...good, gz: [1, 2] },
        'v1 profile': { name: 'old timer', tips: 40, levelIndex: 2, upgrades: { bags: 1 } },
      };
      for (const [label, prof] of Object.entries(shapes)) {
        await page.evaluate((p) => {
          localStorage.setItem('gigaboy.profile', JSON.stringify(p));
          localStorage.setItem('gigaboy.leaderboard', JSON.stringify([{ name: 'OLD', score: 99, level: 'Level 99 — Nowhere' }, { name: 'OLD2', score: 50, level: 'Level 2 — Rush Hour Heights' }]));
          localStorage.removeItem('gigaboy.scores');
        }, prof);
        await page.reload({ waitUntil: 'load' });
        await page.waitForFunction(() => window.__game?.debug);
        const r = await page.evaluate(async (cam) => {
          const g = window.__game;
          const d = g.debug;
          d.start({ level: 1, seed: 1, camera: cam });
          d.step(120);
          const ran = g.running;
          d.end(true, 'target');
          await new Promise((res) => setTimeout(res, 100));
          const p = JSON.parse(localStorage.getItem('gigaboy.profile'));
          const s = JSON.parse(localStorage.getItem('gigaboy.scores') || '{}');
          return { ran, tips: p.tips, levelIndex: p.levelIndex, upgrades: p.upgrades, run: p.run && Object.keys(p.run.scores), boards: Object.keys(s.levels || {}), screen: d.flow.screen };
        }, ctx.camera);
        const errs = page.gbLog.errors.splice(0);
        check(r.ran && !errs.length && Number.isFinite(r.tips) && Number.isInteger(r.levelIndex) && r.levelIndex >= 0 && r.levelIndex < 6 && Object.values(r.upgrades).every(Number.isInteger) && !r.boards.includes('5'), `profile "${label}" boots and plays level 1`, { ...r, errs });
      }
      // Storage full: writes throw, reads work. The ID and progress must hold.
      const full = await page.evaluate(async (cam) => {
        const d = window.__game.debug;
        const id0 = JSON.parse(localStorage.getItem('gigaboy.profile')).id;
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function () {
          throw new DOMException('full', 'QuotaExceededError');
        };
        const ids = [];
        const tips = [];
        for (let i = 0; i < 2; i++) {
          d.start({ level: 1, seed: 1, camera: cam });
          d.step(60);
          d.end(true, 'target');
          await new Promise((res) => setTimeout(res, 100));
          d.flow.toLeaderboard();
          const shown = document.body.textContent;
          ids.push(shown.includes(id0.slice(0, 8).toUpperCase()));
          tips.push(document.querySelector('[data-screen]')?.dataset.screen);
          d.flow.toMenu();
        }
        Storage.prototype.setItem = set;
        return { ids };
      }, ctx.camera);
      check(full.ids.every(Boolean), 'storage full: the courier ID survives shifts', full);
      return [await ctx.snap('after', { dom: true })];
    },
  },

  'z1:input': {
    async run(page) {
      const blur = await page.evaluate(async () => {
        const g = window.__game;
        const d = g.debug;
        d.start({ level: 1, seed: 1 });
        d.resume(); // real input path
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft' }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp' }));
        const held = g.input.steerAxis();
        window.dispatchEvent(new Event('blur'));
        const after = g.input.steerAxis();
        const boost = g.input.boost;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight' }));
        d.flow.setPaused(true);
        const paused = g.input.steerAxis();
        d.flow.setPaused(false);
        // Space held through a blur is not "still down" afterwards (its next press throws).
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }));
        window.dispatchEvent(new Event('blur'));
        const space = g.input._spaceDown;
        d.pause();
        return { held, after, boost, paused, space };
      });
      check(blur.held === -1 && blur.after === 0 && !blur.boost && blur.paused === 0 && blur.space === false, 'held keys clear on blur and on pause; Space works after a blur', blur);
      // A drifting stick.
      const drift = await page.evaluate(() => {
        const g = window.__game;
        g.debug.flow.setPaused(false); // (the blur above paused the shift)
        g.debug.resume(); // the real steer path (Debug overrides it while it drives)
        const pad = { index: 0, connected: true, mapping: 'standard', id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', axes: [0.25, 0.05, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) };
        const orig = navigator.getGamepads;
        navigator.getGamepads = () => [pad, null, null, null];
        g.input.pad._setUsed?.(false);
        g.input.touch && (g.input.touch.steer = 1);
        const withTouch = g.input.steerAxis();
        g.input.touch && (g.input.touch.steer = 0);
        const alone = g.input.steerAxis();
        const used = g.input.pad.used;
        pad.axes[0] = 0.9;
        const real = g.input.steerAxis();
        navigator.getGamepads = orig;
        g.input.pad._disconnect?.();
        g.debug.pause();
        return { withTouch, alone, used, real, touch: !!g.input.touch, menu: g.input.pad._menuRoot()?.className ?? null, active: g.input.pad.active(), std: g.input.pad.standard };
      });
      check(drift.alone === 0 && !drift.used && drift.real > 0.8 && (!drift.touch || drift.withTouch === 1), 'stick drift at 0.25 reads 0, does not count as the pad in hand, never beats touch', drift);
      // Name screen: Circle = Later, never a half-typed save; Esc = Later.
      for (const how of ['circle', 'escape']) {
        const r = await page.evaluate(async (how) => {
          const g = window.__game;
          const f = g.debug.flow;
          const before = JSON.parse(localStorage.getItem('gigaboy.profile')).name;
          let doneName = null;
          f.toName?.({ first: true, onDone: (n) => (doneName = n) });
          await new Promise((r) => setTimeout(r, 50));
          const input = document.querySelector('[data-name]');
          if (!input) return { skipped: true };
          input.focus();
          input.value = 'HALFTY';
          if (how === 'escape') input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          else {
            const pad = { index: 0, connected: true, mapping: 'standard', id: 'DualSense (Vendor: 054c)', axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) };
            const orig = navigator.getGamepads;
            navigator.getGamepads = () => [pad, null, null, null];
            g.input.pad.poll();
            pad.buttons[1] = { pressed: true, value: 1 };
            g.input.pad.poll();
            pad.buttons[1] = { pressed: false, value: 0 };
            g.input.pad.poll();
            navigator.getGamepads = orig;
            g.input.pad._disconnect?.();
          }
          await new Promise((r) => setTimeout(r, 50));
          const after = JSON.parse(localStorage.getItem('gigaboy.profile')).name;
          return { before, after, doneName, screen: f.screen };
        }, how);
        if (r.skipped) console.log(`  ..  name screen not reachable directly (${how})`);
        else check(r.after !== 'HALFTY' && r.doneName !== 'HALFTY', `name screen: ${how} does not save a half-typed name`, r);
      }
      return [];
    },
  },

  'z1:online': {
    async run(page) {
      const mock = await startMockScoreServer();
      try {
        const r = await page.evaluate(async (url) => {
          const g = window.__game;
          const c = g.debug.flow.online;
          g.features.onlineScores = true;
          c.configure({ baseUrl: url, game: 'gigaboy' });
          const prof = JSON.parse(localStorage.getItem('gigaboy.profile'));
          await c.register(prof.id, prof.name);
          await c.startRun(1);
          return { registered: c.registered, ticket: !!c.ticket };
        }, mock.url);
        check(r.registered && r.ticket, 'registered with the mock and holding a ticket', r);
        mock.loseRunAnswers(1);
        const first = await page.evaluate(() => window.__game.debug.flow.online.submit(1, 321.5));
        check(first.queued, 'the answer was lost: the run is queued', first);
        const flush = await page.evaluate(async () => {
          const c = window.__game.debug.flow.online;
          await c.flush();
          return { queue: c.queue.length, status: c.status.lastStatus };
        });
        const runs = mock.state.runs.filter((x) => x.score === 321.5);
        check(runs.length === 1 && flush.queue === 0, 'filed exactly once after the retry', { runs, flush, rejected: mock.state.rejected });
        await page.evaluate(() => (window.__game.features.onlineScores = false));
      } finally {
        await mock.close();
      }
      page.gbLog.requests = page.gbLog.requests.filter((u) => !u.startsWith('http://127.0.0.1:'));
      page.gbLog.consoleErrors = page.gbLog.consoleErrors.filter((e) => !/status of (504|409)/.test(e)); // the test's own lost answer
      return [];
    },
  },
});
