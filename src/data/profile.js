// The player profile, kept in localStorage ('gigaboy.profile'). Version 2
// adds who the player is and how they like their controls; everything from
// version 1 (campaign position, upgrades, tips, camera pick, the Gazette's
// records) is carried over untouched.
//
//   v       2
//   id      permanent random UUID (crypto.randomUUID), made once, never changed
//   name    1..12 chars: A-Z 0-9 space - . !  (upper case)   default 'YOU'
//   named   the player has been asked for a name (first Start Shift)
//   created ISO date the ID was made
//   controls { pad: { throw, boost, brake, camera, pause, music, mute } (button indices),
//              rumble: bool, deadzone: 0.05..0.5 }
//   run     the campaign run in progress: { id, scores: { [levelIndex]: score },
//           stars: { [levelIndex]: rating }, started }  (data/leaderboard.js)
//   starRating, tips, selectedVehicle, upgrades {bags, arm, battery}, levelIndex,
//   cameraPick ('iso' | 'chase' | null)
//   gz      UI records (ui/gazette/records.js): { reached, best: { [levelIndex]:
//           { score, net, stars, delivered, target, success } }, issue,
//           settings { volume, muted, track, quality, reduceMotion } }
//
// The online scoreboard keeps its own sign-up (token) under a separate key
// (online/ScoreClient.js), never in the profile.
import { cleanBindings, DEFAULT_PAD } from '../input/buttons.js';
import { LEVELS } from './levels.js';
import { UPGRADES } from './upgrades.js';

const KEY = 'gigaboy.profile';
export const NAME_MAX = 12;
export const DEADZONE = 0.28; // (was 0.22: a worn stick resting at 0.25 steered)
const OLD_DEADZONE = 0.22;

const DEFAULT_PROFILE = {
  v: 2,
  id: '',
  name: 'YOU', // leaderboard handle
  named: false,
  created: '',
  starRating: 5.0,
  tips: 0, // soft currency
  selectedVehicle: 'ebike',
  upgrades: { bags: 0, arm: 0, battery: 0 }, // owned upgrade levels
  levelIndex: 0, // campaign position (0-based), advanced on a completed shift
  cameraPick: null, // 'iso' | 'chase' once the player toggles (C / CAM); null = the default view
  controls: { pad: { ...DEFAULT_PAD }, rumble: true, deadzone: DEADZONE },
  run: null,
};

/** Upper-cased if allowed in a name, else '' (as the reference console does). */
export function nameChar(c) {
  const u = String(c).toUpperCase();
  return /^[A-Z0-9 .!-]$/.test(u) ? u : '';
}

/** A clean name: allowed characters only, at most 12, no leading / trailing spaces; '' if none. */
export function cleanName(s) {
  let out = '';
  for (const c of String(s ?? '')) {
    const n = nameChar(c);
    if (n && out.length < NAME_MAX) out += n;
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function validUuid(s) {
  return typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
}

/** A UUID v4 from the browser's crypto (randomUUID where it exists, else getRandomValues). */
export function newUuid() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* insecure context in an old browser: fall through */
  }
  const b = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); // (no crypto at all: still unique enough locally)
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** First 8 hex digits, upper case: how the ID is shown. */
export const shortId = (id) => String(id || '').slice(0, 8).toUpperCase();

function cleanControls(c) {
  const src = c && typeof c === 'object' ? c : {};
  const dz = +src.deadzone;
  return {
    pad: cleanBindings(src.pad),
    rumble: src.rumble !== false,
    deadzone: Number.isFinite(dz) && src.deadzone != null && dz !== OLD_DEADZONE ? Math.max(0.05, Math.min(0.5, dz)) : DEADZONE,
  };
}

/** Bring any stored profile (v1 or v2) up to date. Exported for tests. */
export function migrateProfile(parsed) {
  const p = parsed && typeof parsed === 'object' ? parsed : {};
  const out = {
    ...DEFAULT_PROFILE,
    ...p,
    // deep-merge so newly-added upgrade ids still get their default level
    upgrades: { ...DEFAULT_PROFILE.upgrades, ...(p.upgrades || {}) },
    controls: cleanControls(p.controls),
  };
  const name = cleanName(p.name);
  out.name = name || 'YOU';
  // A v1 player who changed the default handle has chosen a name already.
  if (typeof p.named !== 'boolean') out.named = !!name && name !== 'YOU';
  if (!validUuid(out.id)) {
    out.id = newUuid();
    out.created = new Date().toISOString().slice(0, 19) + 'Z';
  }
  // Coerce everything the game does arithmetic on: an old, hand-edited or
  // half-written save must never brick a shift (or concatenate "50abc").
  out.tips = Math.max(0, Math.round(fin(p.tips, 0)));
  out.starRating = Math.max(0, Math.min(5, fin(p.starRating, DEFAULT_PROFILE.starRating)));
  out.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, Math.trunc(fin(p.levelIndex, 0))));
  const ups = {};
  for (const u of UPGRADES) ups[u.id] = Math.max(0, Math.min(u.max ?? 10, Math.trunc(fin(out.upgrades[u.id], 0))));
  out.upgrades = ups;
  out.selectedVehicle = typeof p.selectedVehicle === 'string' && p.selectedVehicle ? p.selectedVehicle.slice(0, 24) : DEFAULT_PROFILE.selectedVehicle;
  out.cameraPick = p.cameraPick === 'iso' || p.cameraPick === 'chase' ? p.cameraPick : null;
  out.named = !!out.named;
  if (out.gz != null && (typeof out.gz !== 'object' || Array.isArray(out.gz))) delete out.gz;
  out.run = cleanRun(p.run);
  out.v = 2;
  return out;
}

const fin = (v, d) => (v != null && v !== '' && Number.isFinite(+v) ? +v : d);
const isMap = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// The campaign run: { id, scores: { [levelIndex]: score }, stars: { [levelIndex]: rating }, started } or null.
function cleanRun(r) {
  if (!isMap(r) || !isMap(r.scores)) return null;
  const scores = {};
  const stars = {};
  for (const [k, v] of Object.entries(r.scores)) {
    const i = +k;
    if (!Number.isInteger(i) || i < 0 || i >= LEVELS.length || !(fin(v, 0) > 0)) continue;
    scores[i] = Math.round(+v);
    stars[i] = Math.max(0, Math.min(5, fin(isMap(r.stars) ? r.stars[k] : 0, 0)));
  }
  return { id: typeof r.id === 'string' && r.id ? r.id.slice(0, 36) : newUuid(), scores, stars, started: fin(r.started, Date.now()) };
}

let memo = null; // the last save, for a browser without storage (the ID must still not change)
let unsaved = false; // the last write failed (storage full / blocked): memo is newer than storage

export function loadProfile() {
  let parsed = null;
  try {
    let raw = null;
    if (unsaved && memo) raw = memo; // storage full: reading it back would lose this visit's progress (and the ID)
    else {
      try {
        raw = localStorage.getItem(KEY);
      } catch {
        raw = memo; // storage blocked: this visit's copy
      }
    }
    if (raw) parsed = JSON.parse(raw);
  } catch (e) {
    // ignore corrupt storage
  }
  const p = migrateProfile(parsed);
  // Persist the ID straight away: it must never change between loads.
  if (!parsed || parsed.id !== p.id || parsed.v !== 2) saveProfile(p);
  return p;
}

export function saveProfile(profile) {
  memo = JSON.stringify(profile);
  try {
    localStorage.setItem(KEY, memo);
    unsaved = false;
  } catch (e) {
    unsaved = true; // storage unavailable or full; keep going in-memory
  }
}
