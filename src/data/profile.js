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

const KEY = 'gigaboy.profile';
export const NAME_MAX = 12;
export const DEADZONE = 0.22;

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
    deadzone: Number.isFinite(dz) ? Math.max(0.05, Math.min(0.5, dz)) : DEADZONE,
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
  if (out.run && (typeof out.run !== 'object' || typeof out.run.scores !== 'object')) out.run = null;
  out.v = 2;
  return out;
}

let memo = null; // the last save, for a browser without storage (the ID must still not change)

export function loadProfile() {
  let parsed = null;
  try {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      raw = memo; // storage blocked: this visit's copy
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
  } catch (e) {
    // storage unavailable; keep going in-memory
  }
}
