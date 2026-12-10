// Quality tiers: 'high' / 'medium' / 'low'.
//
//   const q = new Quality('high')   // the tier passed is the CEILING; the device
//                                   // may start lower (detectTier) unless forced
//   q.tier                          // current tier name
//   q.pixelRatio()                  // min(devicePixelRatio, pixelRatioCap)
//   q.onChange(fn) -> off()         // fn(q, prevTier) after every tier change
//   q.sample(frameMs)               // the Renderer feeds wall frame times; a slow
//                                   // run of frames steps the tier DOWN (never up
//                                   // by itself; a step-down that does not help
//                                   // is reverted once — see below)
//   q.set(tier)                     // manual change (fires onChange)
//
// Forcing: `?quality=high|medium|low` in the URL fixes the tier and turns the
// automatic step-down off; `?quality=auto` keeps detection + step-down even
// under automation (puppeteer runs are otherwise fixed at their detected tier
// so screenshots stay deterministic).
//
// Settings per tier:
//   pixelRatioCap  render resolution cap (fill rate; the biggest lever)
//   shadows        sun shadow map on/off (startup only: toggling it recompiles
//                  every lit program; Atmosphere keeps the startup setting and
//                  throttles the map's refresh after a runtime step-down)
//   shadowMapSize  sun shadow map resolution (Atmosphere follows via onChange)
//   antialias      MSAA (startup only: fixed when the WebGL context is created)
//   drawDistance   chase camera far plane, metres (the sky dome is drawn at the
//                  far plane, so it is never clipped)
//   particles      particle budget multiplier
export const TIERS = {
  // drawDistance stays 220 on every tier: the backdrop ring sits at 176-205 m
  // and must stay inside the far plane. Lower tiers save on scenery instead.
  high: { pixelRatioCap: 2, shadows: true, shadowMapSize: 2048, antialias: true, drawDistance: 220, particles: 1 },
  medium: { pixelRatioCap: 1.5, shadows: true, shadowMapSize: 1024, antialias: true, drawDistance: 220, particles: 0.6 },
  low: { pixelRatioCap: 1, shadows: false, shadowMapSize: 512, antialias: false, drawDistance: 220, particles: 0.3 },
};
export const TIER_ORDER = ['low', 'medium', 'high'];

// Automatic step-down: if the MEDIAN frame interval over a WINDOW of wall time
// stays above BUDGET_MS, drop one tier — or straight to the bottom when it is
// more than twice the budget (a phone at 5-15 fps cannot wait for two
// windows). The median ignores the odd long task on the main thread, which a
// lower tier would not fix anyway. Frames right after a change (resize,
// upload) are ignored for GRACE seconds, and the tier never steps back up by
// itself, so it cannot oscillate.
//
// Only intervals over HITCH_MS are thrown away (a tab switch, a breakpoint, a
// window drag): a weak GPU's 100-400 ms frames are exactly what must count.
//
// A device that simply presents at 30 Hz (iOS Low Power Mode, a 30 Hz
// display) shows slow intervals too, but they are LOCKED: nearly all of them
// sit on one refresh multiple (~33 ms). A window like that is not a reason to
// step down (30 fps steady plays fine; a GPU-bound device usually jitters
// between refresh multiples). Anything slower than LOCK_MAX_MS still steps.
// Every step-down is also a TRIAL: if the next window is not clearly faster
// (TRIAL_GAIN), the slowness was not ours, the previous tier comes back and
// automatic stepping stops for the session (`capped`).
const BUDGET_MS = 1000 / 45;
const WINDOW_S = 2;
const GRACE_S = 1;
const MIN_FRAMES = 30; // at >= 1.5x budget a short window is enough
const HITCH_MS = 1000; // a tab switch / breakpoint, not a slow GPU
const TRIAL_GAIN = 0.85; // a real step-down must cut the median interval by 15 %+
const LOCK_TOL_MS = 2.5; // "locked": within this of the median ...
const LOCK_SHARE = 0.85; // ... for this share of the window's frames
const LOCK_MAX_MS = 36; // a lock slower than ~28 fps is still too slow

const rank = (t) => TIER_ORDER.indexOf(t);

/** The starting tier for this device (mobile, DPR, cores, memory). */
export function detectTier(env = globalThis) {
  const nav = env.navigator || {};
  const ua = nav.userAgent || '';
  const cores = nav.hardwareConcurrency || 4;
  const memKnown = nav.deviceMemory > 0; // Chrome only; others report nothing
  const mem = memKnown ? nav.deviceMemory : 8;
  const dpr = env.devicePixelRatio || 1;
  const coarse = typeof env.matchMedia === 'function' && env.matchMedia('(pointer: coarse)').matches;
  // iPadOS reports a desktop UA; touch points + a coarse pointer give it away.
  const apple = /iPhone|iPad|iPod|Macintosh/i.test(ua);
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (coarse && (nav.maxTouchPoints || 0) > 1);
  if (mobile) {
    // Apple phones/tablets with 6+ cores have strong GPUs. Elsewhere a phone
    // that hides its memory (Firefox, other engines) and drives a very dense
    // screen is usually a budget Android with 8 slow cores: start low (the
    // automatic step-down never steps back UP).
    if (!memKnown && !apple && dpr >= 2.6) return 'low';
    return cores >= 6 && mem >= 4 ? 'medium' : 'low';
  }
  if (cores <= 2 || mem <= 2) return 'low';
  // Small laptops with very dense screens pay heavily for pixel ratio 2.
  if (cores <= 4 || (dpr > 2 && cores <= 6)) return 'medium';
  return 'high';
}

function urlOverride(env = globalThis) {
  try {
    const v = new URLSearchParams(env.location?.search || '').get('quality');
    return v && (TIERS[v] || v === 'auto') ? v : null;
  } catch {
    return null;
  }
}

export class Quality {
  /**
   * @param {string} tier  the highest tier allowed ('high' = today's look)
   * @param {{ detect?: boolean, auto?: boolean }} opts
   *   detect: start at min(tier, detectTier()) (default true)
   *   auto:   step down on sustained slow frames (default true; off under automation)
   */
  constructor(tier = 'high', { detect = true, auto = true } = {}) {
    this._subs = new Set();
    this.ceiling = TIERS[tier] ? tier : 'high';
    const forced = urlOverride();
    const automated = !!globalThis.navigator?.webdriver;
    let start = this.ceiling;
    if (forced && forced !== 'auto') start = forced;
    else if (detect) {
      const d = detectTier();
      if (rank(d) < rank(start)) start = d;
    }
    this.auto = auto && (forced === 'auto' || (!forced && !automated));
    this.capped = false; // set when a step-down trial showed a frame-rate cap
    this._trial = null;
    this.detected = start;
    this._apply(start);
    this._resetMonitor();
  }

  _apply(tier) {
    this.tier = TIERS[tier] ? tier : 'high';
    Object.assign(this, TIERS[this.tier]);
  }

  set(tier) {
    const prev = this.tier;
    this._apply(tier);
    this._resetMonitor();
    if (this.tier !== prev) for (const fn of [...this._subs]) fn(this, prev);
    return this;
  }

  /** Subscribe to tier changes: fn(quality, prevTier). Returns off(). */
  onChange(fn) {
    this._subs.add(fn);
    return () => this._subs.delete(fn);
  }

  pixelRatio() {
    return Math.min(globalThis.devicePixelRatio || 1, this.pixelRatioCap);
  }

  /** Step one tier down; returns false at the bottom. */
  stepDown() {
    const r = rank(this.tier);
    if (r <= 0) return false;
    this.set(TIER_ORDER[r - 1]);
    return true;
  }

  _resetMonitor() {
    this._grace = GRACE_S;
    this._wall = 0;
    this._ms = [];
  }

  /** Feed one wall-clock frame time (ms). Returns true when the tier dropped. */
  sample(ms) {
    if (!this.auto || !(ms > 0) || ms > HITCH_MS) return false;
    const s = ms / 1000;
    if (this._grace > 0) {
      this._grace -= s;
      return false;
    }
    this._ms.push(ms);
    this._wall += s;
    if (this._wall < WINDOW_S) {
      // Under ~15 fps half a window is plenty: decide early.
      if (this._wall < WINDOW_S / 2 || this._ms.length < 5) return false;
      const sorted = this._ms.slice().sort((a, b) => a - b);
      if (!(sorted[sorted.length >> 1] > BUDGET_MS * 3)) return false;
    }
    const list = this._ms;
    const n = list.length;
    list.sort((a, b) => a - b);
    const med = list[n >> 1];
    let near = 0;
    for (let i = 0; i < n; i++) if (Math.abs(list[i] - med) <= LOCK_TOL_MS) near++;
    const locked = near >= n * LOCK_SHARE && med <= LOCK_MAX_MS;
    this._wall = 0;
    this._ms = [];
    this.last = { med, n, locked }; // debug / harness
    if (n < MIN_FRAMES && med < BUDGET_MS * 1.5) return false;
    const trial = this._trial;
    if (trial) {
      this._trial = null;
      if (med > trial.med * TRIAL_GAIN) {
        // No faster for the lower tier: a frame-rate cap, not our load.
        this.capped = true;
        this.auto = false;
        this.set(trial.from);
        return false;
      }
    }
    if (!(med > BUDGET_MS) || locked) return false;
    const from = this.tier;
    if (med > BUDGET_MS * 2 && rank(this.tier) > 0) this.set(TIER_ORDER[0]);
    else if (!this.stepDown()) return false;
    this._trial = { from, med };
    return true;
  }

  dispose() {
    this._subs.clear();
  }
}
