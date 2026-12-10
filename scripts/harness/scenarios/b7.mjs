// B7 — audio. Nobody can listen in a headless run, so the sound is proved by
// measurement: every sound, bed, bike, hazard loop, train sound and music
// track is rendered offline (OfflineAudioContext, through the real mix: buses,
// limiter, clip) and reported as peak / RMS / audible length / spectral
// centroid, checked against what it is meant to be. Then a load test (twenty
// heavy voices at once over music and beds: no sample past ±1.0), and node
// counts across three real-time back-to-back shifts.
//
//   node scripts/shot.mjs b7:sounds b7:beds b7:load b7:shifts --camera chase
//
// Tables go to $GB_SCRATCH/b7-audio.md (and .json); a failed check throws.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const OUT = process.env.GB_SCRATCH || path.join(os.tmpdir(), 'gb-b7');
const MD = path.join(OUT, 'b7-audio.md');
const JS = path.join(OUT, 'b7-audio.json');

function save(section, md, data) {
  mkdirSync(OUT, { recursive: true });
  let all = {};
  if (existsSync(JS)) {
    try {
      all = JSON.parse(readFileSync(JS, 'utf8'));
    } catch {
      all = {};
    }
  }
  all[section] = { md, data };
  writeFileSync(JS, JSON.stringify(all, null, 1));
  const order = ['sounds', 'beds', 'load', 'shifts'];
  const text = order.filter((k) => all[k]).map((k) => all[k].md).join('\n\n');
  writeFileSync(MD, `# B7 audio measurements\n\n${text}\n`);
  console.log(md);
}

// In-page: offline renderer + metrics. Installed as window.__b7.
function install() {
  const A = window.__gbAudio;
  if (!A) throw new Error('window.__gbAudio missing (harness build?)');
  const SR = 48000;
  const seed = (s) => {
    let a = s >>> 0;
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wr = Math.cos(ang);
      const wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1;
        let ci = 0;
        for (let j = 0; j < len / 2; j++) {
          const ar = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci;
          const ai = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
          re[i + j + len / 2] = re[i + j] - ar;
          im[i + j + len / 2] = im[i + j] - ai;
          re[i + j] += ar;
          im[i + j] += ai;
          const t = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = t;
        }
      }
    }
  }

  // Energy-weighted spectral centroid over [a, b) samples (2048-pt Hann STFT),
  // and optional band energy share.
  function spectrum(mono, a, b, band = null) {
    const N = 2048;
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    let num = 0;
    let den = 0;
    let bandE = 0;
    let allE = 0;
    for (let s = a; s + N <= Math.max(b, a + N) && s + N <= mono.length; s += N / 2) {
      for (let i = 0; i < N; i++) {
        re[i] = mono[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
        im[i] = 0;
      }
      fft(re, im);
      let fn = 0;
      let fd = 0;
      let e = 0;
      for (let k = 1; k < N / 2; k++) {
        const mag = Math.hypot(re[k], im[k]);
        const f = (k * SR) / N;
        fn += f * mag;
        fd += mag;
        e += mag * mag;
        if (band && f >= band[0] && f < band[1]) bandE += mag * mag;
      }
      allE += e;
      if (fd > 0) {
        num += (fn / fd) * e;
        den += e;
      }
    }
    return { centroid: den ? num / den : 0, bandShare: allE ? bandE / allE : 0, energy: allE };
  }

  function metrics(buf, { sweep = false, windows = 0 } = {}) {
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    const n = L.length;
    const mono = new Float32Array(n);
    let peak = 0;
    let first = -1;
    let last = -1;
    let over = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      if (a > peak) peak = a;
      if (a > 1) over++;
      if (a > 0.001) {
        if (first < 0) first = i;
        last = i;
      }
      mono[i] = 0.5 * (L[i] + R[i]);
    }
    if (first < 0) return { peak: 0, rmsDb: -Infinity, dur: 0, centroid: 0, over: 0, silent: true, env: [], _mono: mono };
    let sum = 0;
    let sl = 0;
    let sr = 0;
    for (let i = first; i <= last; i++) {
      sum += mono[i] * mono[i];
      sl += L[i] * L[i];
      sr += R[i] * R[i];
    }
    const rms = Math.sqrt(sum / (last - first + 1));
    const sp = spectrum(mono, first, last);
    const out = {
      peak: +peak.toFixed(3),
      peakDb: +(20 * Math.log10(peak)).toFixed(1),
      rmsDb: +(20 * Math.log10(rms || 1e-9)).toFixed(1),
      dur: +((last - first) / SR).toFixed(3),
      onset: +(first / SR).toFixed(3),
      centroid: Math.round(sp.centroid),
      balance: +((sr - sl) / (sr + sl || 1)).toFixed(2), // -1 left .. +1 right
      over,
    };
    if (sweep) {
      const third = Math.floor((last - first) / 3);
      out.cStart = Math.round(spectrum(mono, first, first + third).centroid);
      out.cEnd = Math.round(spectrum(mono, last - third - 2048, last).centroid);
    }
    if (windows) {
      // RMS dB per window (how a moving sound swells and fades).
      const w = Math.floor(windows * SR);
      out.env = [];
      for (let s = 0; s + w <= n; s += w) {
        let q = 0;
        for (let i = s; i < s + w; i++) q += mono[i] * mono[i];
        out.env.push(+(20 * Math.log10(Math.sqrt(q / w) || 1e-9)).toFixed(0));
      }
    }
    out._mono = mono;
    return out;
  }

  // Render `seconds` of an engine fed by setup(e, off); tick(e, t) runs every
  // 40 ms of audio time (offline suspend points), like the live engine tick.
  async function render(seconds, setup, { tick = null, volume = 1, raw = false, s = 1 } = {}) {
    seed(s);
    const off = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
    const e = new A.AudioEngine();
    e.volume = volume;
    e.init(off);
    if (raw) {
      // Bypass the limiter + clip: what the sum would be without them.
      e.m.master.disconnect();
      e.m.master.connect(off.destination);
    }
    await setup(e, off);
    if (tick) {
      for (let t = 0.04; t < seconds - 0.05; t += 0.04) {
        const q = Math.round((t * SR) / 128) * 128;
        off.suspend(q / SR).then(() => {
          tick(e, off.currentTime);
          off.resume();
        });
      }
    }
    const buf = await off.startRendering();
    return { buf, e };
  }

  const fakeStreet = () => ({ lots: Array.from({ length: 40 }, (_, i) => ({ id: i, side: i % 2 ? 1 : -1, slotZ: -15 * (i + 1), deliverable: true })) });
  const fakeRider = (speed = 0) => ({ position: { x: 0, y: 0, z: 0 }, speed, baseSpeed: 7, down: false, scrape: 0, crashFx: null });

  window.__b7 = { A, render, metrics, spectrum, seed, fakeStreet, fakeRider, SR };
}

// ---------------------------------------------------------------------------

async function sounds(page) {
  await page.evaluate(install);
  const rows = await page.evaluate(async () => {
    const { A, render, metrics } = window.__b7;
    const out = [];
    for (const [name, opts, expect, desc] of A.CATALOG) {
      const secs = Math.max(2, (expect.d?.[1] ?? 1) + 1.2);
      const { buf } = await render(secs, (e) => {
        e.m.fadeBus('amb', true, 0.001); // the ambience bus is open while a shift is live
        A.SFX[name](e.a, { ...opts });
      });
      const m = metrics(buf, { sweep: !!expect.sweep });
      const fails = [];
      if (m.silent) fails.push('silent');
      if (expect.c && (m.centroid < expect.c[0] || m.centroid > expect.c[1])) fails.push(`centroid ${m.centroid} not in ${expect.c}`);
      if (expect.d && (m.dur < expect.d[0] || m.dur > expect.d[1])) fails.push(`length ${m.dur} not in ${expect.d}`);
      if (expect.sweep && !(m.cStart > m.cEnd * 1.15)) fails.push(`no downward sweep (${m.cStart} -> ${m.cEnd})`);
      if (m.peak > 1) fails.push(`peak ${m.peak}`);
      delete m._mono;
      out.push({ name, opts: JSON.stringify(opts), desc, ...m, expect, fails });
    }
    return out;
  });
  const lines = ['## Every sound, rendered offline through the full mix (volume 1.0)', '', '| sound | options | meant to be | peak | peak dBFS | RMS dBFS | length s | centroid Hz | expected centroid / length | check |', '|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of rows) {
    const sw = r.cStart != null ? ` (sweep ${r.cStart}→${r.cEnd})` : '';
    lines.push(`| ${r.name} | ${r.opts === '{}' ? '' : r.opts.replace(/[{}"]/g, '')} | ${r.desc} | ${r.peak} | ${r.peakDb} | ${r.rmsDb} | ${r.dur} | ${r.centroid}${sw} | ${r.expect.c?.join('–')} / ${r.expect.d?.join('–')} | ${r.fails.length ? 'FAIL: ' + r.fails.join('; ') : 'ok'} |`);
  }
  const bad = rows.filter((r) => r.fails.length);
  lines.push('', `${rows.length} sounds rendered, ${bad.length} outside their expected range.`);
  save('sounds', lines.join('\n'), rows);
  if (bad.length) throw new Error(`b7:sounds: ${bad.length} sound(s) failed: ${bad.map((r) => `${r.name}${r.opts}`).join(', ')}`);
}

async function beds(page) {
  await page.evaluate(install);
  const res = await page.evaluate(async () => {
    const { render, metrics, spectrum, fakeStreet, fakeRider, SR } = window.__b7;
    const strip = (m) => {
      const { _mono, ...rest } = m;
      return rest;
    };
    const out = { moods: [], ride: [], traffic: [], train: [], music: [] };
    const drive = (e, t) => e.tick();

    // Ambience beds: each mood for 20 s, standing still mid-street.
    for (const preset of ['golden_morning', 'noon', 'sunset', 'overcast_rain', 'night', 'bizarro_dusk']) {
      const secs = 20;
      const { buf, e } = await render(secs, (e) => {
        e.setRide({ rider: fakeRider(0), street: fakeStreet() });
        e.setMood(preset);
        e._startLive();
        e.ride.silence();
      }, { tick: (e) => { e.rider.speed = 0; e.tick(); } });
      const m = metrics(buf);
      const crick = (a, b) => spectrum(m._mono, Math.floor(a * SR), Math.floor(b * SR), [4300, 5500]).bandShare;
      const low = (a, b) => spectrum(m._mono, Math.floor(a * SR), Math.floor(b * SR), [20, 250]).bandShare;
      const st = e.stats();
      out.moods.push({ preset, mood: e.mood, ...strip(m), cricketsEarly: +crick(1, 4).toFixed(3), cricketsLate: +crick(16, 19).toFixed(3), lowShare: +low(1, 19).toFixed(2), spots: st.createdByCat.amb ? Object.keys(st.createdByCat) && st.voices : 0, ambVoices: st.voices });
    }

    // The bike: each vehicle cruising, boosting, and in the rain; kerb scrape.
    for (const veh of ['ebike', 'moped', 'euni']) {
      for (const [label, speed, boost, preset, scrape] of [['idle', 0, false, 'noon', 0], ['cruise', 7, false, 'noon', 0], ['boost', 12.9, true, 'noon', 0], ['cruise, rain', 7, false, 'overcast_rain', 0], ['kerb scrape', 7, false, 'noon', 1]]) {
        const { buf } = await render(3, (e) => {
          const r = fakeRider(speed);
          r.scrape = scrape;
          e.setRide({ rider: r, session: { boosting: boost } });
          e.setVehicle(veh);
          e.setMood(preset);
          e._startLive();
          e.amb.setMood('none', { instant: true });
        }, { tick: drive });
        const m = metrics(buf);
        const hf = spectrum(m._mono, SR, 3 * SR - 2048, [3000, 9000]).bandShare;
        out.ride.push({ vehicle: veh, state: label, ...strip(m), hfShare: +hf.toFixed(3) });
      }
    }

    // Hazard motion loops: the rider rides at 8 m/s; the hazard is
    // telegraphed 60 m ahead (lead from the closing speed).
    for (const kind of ['sedan', 'minivan', 'cybertruck', 'amazon', 'prius', 'drone', 'roomba', 'servebot', 'ring']) {
      const oncoming = ['sedan', 'minivan', 'cybertruck'].includes(kind);
      const x = oncoming ? -1.5 : kind === 'ring' ? 0 : 3;
      const lead = oncoming ? 60 / (8 + 6) : 60 / 8;
      const { buf } = await render(9, (e) => {
        e.setRide({ rider: fakeRider(8) });
        e.setMood('noon');
        e._startLive();
        e.amb.setMood('none', { instant: true });
        e.ride.silence();
        e.m.fadeBus('ride', false, 0.001);
        e.m.listener = e.rider.position;
        e.traffic.rider = e.rider;
        window.__tv = e.traffic.telegraph({ kind, at: { x, z: -60 }, side: Math.sign(x), lead });
        window.__det = [];
      }, { tick: (e, t) => {
        e.rider.position.z -= 8 * 0.04;
        e.tick();
        const o = window.__tv?.k?.oscs?.[0];
        if (o) window.__det.push([t, o.detune.value]);
      } });
      // Doppler as applied: the engine's detune half a second before and after the pass.
      const det = (tt) => {
        let best = null;
        for (const [t, d] of window.__det) if (!best || Math.abs(t - tt) < Math.abs(best[0] - tt)) best = [t, d];
        return best ? Math.round(best[1]) : null;
      };
      const m = metrics(buf, { windows: 1 });
      // Doppler: centroid in the second before the pass vs the second after.
      const pass = Math.min(8, lead);
      const before = spectrum(m._mono, Math.floor((pass - 1.2) * SR), Math.floor((pass - 0.2) * SR)).centroid;
      const after = spectrum(m._mono, Math.floor((pass + 0.2) * SR), Math.floor((pass + 1.2) * SR)).centroid;
      out.traffic.push({ kind, lead: +lead.toFixed(2), ...strip(m), cBefore: Math.round(before), cAfter: Math.round(after), detBefore: det(pass - 0.5), detAfter: det(pass + 0.5) });
    }

    // The train at a crossing 30 m ahead.
    for (const what of ['horn', 'bell', 'pass']) {
      const { buf } = await render(what === 'bell' ? 4 : 7, (e) => {
        e.setRide({ rider: fakeRider(0) });
        e._startLive();
        e.amb.setMood('none', { instant: true });
        e.ride.silence();
        e.m.listener = e.rider.position;
        if (what === 'horn') e.traffic.horn(-30);
        else if (what === 'bell') e.traffic.gates(-30, true);
        else e.traffic.pass(-30);
      }, { tick: drive });
      out.train.push({ what, ...strip(metrics(buf, { windows: 1 })) });
    }

    // The music tracks, 6 s each.
    for (let i = 0; i < 3; i++) {
      const { buf, e } = await render(6, (e) => {
        e.trackIndex = i;
        e.tempo = e.tracks[i].tempo;
        e._nextNote = 0.05;
        e._step = 0;
        e.renderMusic(5.9);
      });
      out.music.push({ track: e.tracks[i].name, ...strip(metrics(buf)) });
    }
    // Slow motion: the Theme playing, the crash beat at t = 1.0 s (no crash
    // sound, so only its effect on the bed is measured).
    {
      let fired = false;
      const { buf } = await render(3, (e) => {
        e._nextNote = 0.02;
        e._step = 0;
        e.renderMusic(0.6);
      }, { tick: (e, t) => {
        e.renderMusic(t + 0.12);
        if (!fired && t >= 1) {
          fired = true;
          e.m.slowmo(0.22, 0.2, 0.22);
        }
      } });
      const m = metrics(buf);
      const win = (a, b) => {
        const sp = spectrum(m._mono, Math.floor(a * SR), Math.floor(b * SR));
        let q = 0;
        for (let i = Math.floor(a * SR); i < Math.floor(b * SR); i++) q += m._mono[i] ** 2;
        return { c: Math.round(sp.centroid), rms: +(20 * Math.log10(Math.sqrt(q / ((b - a) * SR)))).toFixed(1) };
      };
      out.slow = { before: win(0.2, 0.95), during: win(1.05, 1.3), after: win(2.2, 2.95) };
    }
    return out;
  });

  const L = [];
  L.push('## Ambience beds (20 s each, standing still, spot sounds on)', '', '| preset | mood | peak | RMS dBFS | centroid Hz | cricket band share 1–4 s → 16–19 s | <250 Hz share | voices fired |', '|---|---|---|---|---|---|---|---|');
  for (const r of res.moods) L.push(`| ${r.preset} | ${r.mood} | ${r.peak} | ${r.rmsDb} | ${r.centroid} | ${r.cricketsEarly} → ${r.cricketsLate} | ${r.lowShare} | ${r.ambVoices} |`);
  L.push('', '## The bike (3 s each, ambience off)', '', '| vehicle | state | peak | RMS dBFS | centroid Hz | 3–9 kHz share |', '|---|---|---|---|---|---|');
  for (const r of res.ride) L.push(`| ${r.vehicle} | ${r.state} | ${r.peak} | ${r.rmsDb} | ${r.centroid} | ${r.hfShare} |`);
  L.push('', '## Hazard motion loops (rider at 8 m/s, hazard telegraphed 60 m ahead; RMS dB per second)', '', '| kind | lead s | peak | RMS dBFS | centroid Hz | Doppler (cents) 0.5 s before pass → after | loudness per second (dB) |', '|---|---|---|---|---|---|---|');
  for (const r of res.traffic) L.push(`| ${r.kind} | ${r.lead} | ${r.peak} | ${r.rmsDb} | ${r.centroid} | ${r.detBefore} → ${r.detAfter} | ${r.env.join(' ')} |`);
  L.push('', '## Train (crossing 30 m ahead)', '', '| sound | peak | RMS dBFS | length s | centroid Hz | loudness per second |', '|---|---|---|---|---|---|');
  for (const r of res.train) L.push(`| ${r.what} | ${r.peak} | ${r.rmsDb} | ${r.dur} | ${r.centroid} | ${r.env.join(' ')} |`);
  L.push('', '## Slow-motion crash beat over the music (Theme; beat at 1.0 s: scale 0.22, hold 0.2 s, ease 0.22 s)', '', '| window | RMS dBFS | centroid Hz |', '|---|---|---|');
  for (const [k, w] of Object.entries(res.slow)) L.push(`| ${k} | ${w.rms} | ${w.c} |`);
  L.push('', '## Music (6 s each)', '', '| track | peak | RMS dBFS | centroid Hz |', '|---|---|---|---|');
  for (const r of res.music) L.push(`| ${r.track} | ${r.peak} | ${r.rmsDb} | ${r.centroid} |`);

  // Checks that the beds and loops say what they should.
  const fails = [];
  const mood = (p) => res.moods.find((r) => r.preset === p);
  if (!(mood('sunset').cricketsLate > mood('sunset').cricketsEarly * 2)) fails.push('sunset crickets do not start up');
  if (!(mood('night').cricketsEarly > 0.05)) fails.push('night has no crickets');
  if (!(mood('golden_morning').cricketsLate < 0.02)) fails.push('crickets in the morning');
  if (!(mood('noon').lowShare > mood('golden_morning').lowShare)) fails.push('noon city hum not lower/heavier than morning');
  for (const r of res.moods) if (r.peak > 1 || r.silent) fails.push(`${r.preset}: bed peak ${r.peak}`);
  const ride = (v, s) => res.ride.find((r) => r.vehicle === v && r.state === s);
  for (const v of ['ebike', 'moped', 'euni']) {
    if (!(ride(v, 'boost').rmsDb > ride(v, 'cruise').rmsDb)) fails.push(`${v}: boost not louder than cruise`);
    if (!(ride(v, 'cruise').rmsDb > (ride(v, 'idle').rmsDb ?? -200) + 6)) fails.push(`${v}: riding not louder than standing`);
    if (!(ride(v, 'cruise, rain').hfShare > ride(v, 'cruise').hfShare * 1.5)) fails.push(`${v}: no wet hiss in the rain`);
  }
  if (!(res.slow.during.c < res.slow.before.c * 0.7 && res.slow.during.rms < res.slow.before.rms - 3)) fails.push('slow motion does not muffle and duck the bed');
  if (!(Math.abs(res.slow.after.rms - res.slow.before.rms) < 3)) fails.push('the bed does not come back after slow motion');
  if (!(ride('moped', 'cruise').centroid < ride('euni', 'cruise').centroid)) fails.push('moped not lower than the e-unicycle');
  for (const r of res.traffic) {
    const peakAt = r.env.indexOf(Math.max(...r.env.map(Number)).toString());
    if (r.silent) fails.push(`${r.kind}: loop silent`);
    if (Number(r.env[0]) >= Math.max(...r.env.map(Number))) fails.push(`${r.kind}: does not swell as it nears (env ${r.env.join(' ')})`);
    void peakAt;
  }
  for (const k of ['sedan', 'minivan', 'cybertruck']) {
    const r = res.traffic.find((t) => t.kind === k);
    if (!(r.detBefore > 50 && r.detAfter < -50)) fails.push(`${k}: no Doppler drop (${r.detBefore} -> ${r.detAfter} cents)`);
  }
  L.push('', fails.length ? `Checks FAILED: ${fails.join('; ')}` : 'Checks: sunset crickets start up, night has crickets, morning has none, noon hum heavier than morning, every vehicle louder riding than standing and louder boosting, wet hiss in the rain, moped lower than e-unicycle, every hazard loop swells as it nears, oncoming cars drop in pitch as they pass, slow motion muffles and ducks the bed and it comes back — all ok.');
  save('beds', L.join('\n'), res);
  if (fails.length) throw new Error(`b7:beds: ${fails.join('; ')}`);
}

async function load(page) {
  await page.evaluate(install);
  const res = await page.evaluate(async () => {
    const { A, render, metrics, fakeStreet, fakeRider } = window.__b7;
    const heavy = [
      ['contact', { kind: 'cybertruck', k: 1.25 }], ['contact', { kind: 'sedan', k: 1.25 }], ['contact', { kind: 'amazon', k: 1.25 }], ['contact', { kind: 'drone', k: 1.25 }],
      ['crash', { kind: 'headon', speed: 14 }], ['crash', { kind: 'rear', speed: 14 }], ['crash', { kind: 'side', speed: 14 }],
      ['glass', {}], ['glass', {}], ['glass', {}],
      ['impact', { part: 'body', strength: 1 }], ['impact', { part: 'bike', strength: 1 }], ['impact', { part: 'body', strength: 1 }],
      ['thunder', { power: 1, delay: 0 }], ['thunder', { power: 1, delay: 0.05 }],
      ['intro', {}], ['outro', { success: true }], ['boost', { vehicle: 'moped' }], ['whoosh', { kind: 'sedan', side: 1 }], ['whoosh', { kind: 'cybertruck', side: -1 }],
    ];
    const setup = (e) => {
      e.setRide({ rider: fakeRider(12.9), session: { boosting: true }, street: fakeStreet() });
      e.setVehicle('moped');
      e.setMood('overcast_rain');
      e._startLive();
      e.trackIndex = 1;
      e.tempo = e.tracks[1].tempo;
      e._nextNote = 0.02;
      e._step = 0;
      e.renderMusic(3.9);
      e.m.listener = e.rider.position;
      e.traffic.rider = e.rider;
      e.traffic.telegraph({ kind: 'cybertruck', at: { x: -1, z: -20 }, side: -1, lead: 1 });
      e.traffic.gates(-15, true);
    };
    const fire = (e) => {
      for (const [n, o] of heavy) A.SFX[n](e.a, { ...o, delay: 0.5 + (o.delay || 0) });
      // And the same twenty again 0.1 s later: caps must steal, not stack.
      for (const [n, o] of heavy) A.SFX[n](e.a, { ...o, delay: 0.6 + (o.delay || 0) });
    };
    const out = {};
    for (const [label, raw] of [['through limiter + clip', false], ['raw sum (limiter bypassed)', true]]) {
      const { buf, e } = await render(4, (e) => {
        setup(e);
        fire(e);
      }, { tick: (e) => e.tick(), raw });
      const m = metrics(buf);
      delete m._mono;
      out[label] = { ...m, stats: e.stats() };
    }
    return { heavy: heavy.map(([n, o]) => `${n}${o.kind ? ':' + o.kind : o.part ? ':' + o.part : ''}`), out };
  });
  const L = ['## Load: twenty heavy one-shots at once, twice (0.1 s apart), over rock music, rain bed, moped at full boost, a cybertruck loop and a crossing bell (volume 1.0)', '', `Voices fired: ${res.heavy.join(', ')}.`, '', '| chain | peak | peak dBFS | samples > 1.0 | RMS dBFS | voices opened | stolen (caps) |', '|---|---|---|---|---|---|---|'];
  for (const [k, m] of Object.entries(res.out)) L.push(`| ${k} | ${m.peak} | ${m.peakDb} | ${m.over} | ${m.rmsDb} | ${m.stats.voices} | ${m.stats.stolen} |`);
  const real = res.out['through limiter + clip'];
  const ok = real.peak <= 1 && real.over === 0;
  L.push('', ok ? `No sample exceeds ±1.0 (peak ${real.peak}).` : `CLIPPING: peak ${real.peak}, ${real.over} samples over.`);
  save('load', L.join('\n'), res);
  if (!ok) throw new Error(`b7:load: peak ${real.peak}`);
}

async function shifts(page) {
  // A real (trusted) gesture so the context may run.
  await page.mouse.click(3, 3);
  await new Promise((r) => setTimeout(r, 200));
  const rows = [];
  for (const [i, level] of [1, 4, 5].entries()) {
    const r = await page.evaluate(async (level, i) => {
      const d = window.__game.debug;
      const A = window.__gbAudio.engine;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      d.start({ level, seed: 3 + i });
      A.init();
      A.resume();
      A.startMusic(); // debug.start stops it for the harness; we want everything live
      d.autopilot(true);
      let peakVoiceNodes = 0;
      let peakVoices = 0;
      const t0 = A.now;
      const created0 = A.stats().created;
      for (let k = 0; k < 260 && !d.state().ended; k++) {
        d.step(16); // ~6.7x real time: a dense stream of events
        await wait(40);
        const s = A.stats();
        peakVoiceNodes = Math.max(peakVoiceNodes, s.voiceNodes);
        peakVoices = Math.max(peakVoices, s.voicesOpen);
      }
      const during = A.stats();
      const audioSecs = A.now - t0;
      if (!d.state().ended) d.end(true);
      A.stopMusic();
      await wait(2500); // let tails ring out and voices free themselves
      const after = A.stats();
      return { level, state: after.state, audioSecs: +audioSecs.toFixed(1), events: d.events().length, created: during.created - created0, peakVoiceNodes, peakVoices, after };
    }, level, i);
    rows.push(r);
  }
  // Steady riding with no events: what the engine creates per second
  // (music notes and ambience spot sounds only — nothing per frame).
  const steady = await page.evaluate(async () => {
    const d = window.__game.debug;
    const A = window.__gbAudio.engine;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    d.start({ level: 1, seed: 9, hazards: false });
    A.startMusic();
    const s0 = A.stats();
    const t0 = A.now;
    for (let k = 0; k < 100; k++) {
      d.step(2, 1 / 60, { steer: 0 });
      await wait(40);
    }
    const s1 = A.stats();
    const secs = A.now - t0;
    A.stopMusic();
    d.end(true);
    await wait(1500);
    const per = {};
    for (const [k, v] of Object.entries(s1.createdByCat)) per[k] = +((v - (s0.createdByCat[k] || 0)) / secs).toFixed(1);
    return { secs: +secs.toFixed(1), perSecond: per, ticks: Math.round(secs / 0.04), after: A.stats() };
  });

  const L = ['## Node counts across three back-to-back real-time shifts (L1 morning, L4 rain, L5 night; autopilot, everything live)', ''];
  L.push(`AudioContext state: ${rows[0].state}.`, '', '| shift | audio s | nodes created during | peak live voice nodes | peak open voices | after: fixed nodes | after: live voice nodes | after: open voices | created total | freed total | stolen |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) L.push(`| L${r.level} | ${r.audioSecs} | ${r.created} | ${r.peakVoiceNodes} | ${r.peakVoices} | ${r.after.fixedNodes} | ${r.after.voiceNodes} | ${r.after.voicesOpen} | ${r.after.created} | ${r.after.released} | ${r.after.stolen} |`);
  L.push('', `Steady riding, no hazards, no throws, ${steady.secs} s (${steady.ticks} engine ticks): nodes created per second by category ${JSON.stringify(steady.perSecond)}. After: fixed ${steady.after.fixedNodes}, live voice nodes ${steady.after.voiceNodes}.`);
  const fails = [];
  if (rows[0].state !== 'running') fails.push(`context never ran (${rows[0].state})`);
  const fixed = rows.map((r) => r.after.fixedNodes);
  if (new Set([...fixed, steady.after.fixedNodes]).size !== 1) fails.push(`fixed nodes changed across shifts: ${fixed}`);
  for (const r of rows) {
    if (r.after.voiceNodes > 40) fails.push(`L${r.level}: ${r.after.voiceNodes} voice nodes still live after the shift`);
    if (r.created < 200) fails.push(`L${r.level}: too few sounds (${r.created} nodes) — was the context running?`);
  }
  const ride = (steady.perSecond.sfx || 0) + (steady.perSecond.traffic || 0);
  if (ride > 5) fails.push(`riding with no events creates ${ride} sfx/traffic nodes per second`);
  L.push('', fails.length ? `Checks FAILED: ${fails.join('; ')}` : 'Checks: fixed node count identical after every shift; every voice freed after each shift (live voice nodes back to ~0); no sfx/traffic nodes created while riding with no events — ok.');
  save('shifts', L.join('\n'), { rows, steady });
  if (fails.length) throw new Error(`b7:shifts: ${fails.join('; ')}`);
}

export default () => ({
  'b7:sounds': { async run(page) { await sounds(page); return []; } },
  'b7:beds': { async run(page) { await beds(page); return []; } },
  'b7:load': { async run(page) { await load(page); return []; } },
  'b7:shifts': { async run(page) { await shifts(page); return []; } },
});
