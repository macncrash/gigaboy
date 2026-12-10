// Local high scores, kept on this device in localStorage ('gigaboy.scores').
// No network: works offline and from file://.
//
//   per level   top 10 shifts on each street:
//               { name, id, score, stars, date, vehicle, delivered, success }
//   campaign    top 10 campaign runs: a run starts on Level 1 and adds the best
//               cleared score of each street it gets through:
//               { run, name, id, score, cleared, stars (average), date, vehicle }
//
// The version-1 table ('gigaboy.leaderboard': one top 10 of shifts from any
// street, rows { name, score, level: 'Level 3 — …', delivered, date }) is
// folded into the per-level tables once and left in place.
import { LEVELS } from './levels.js';
import { newUuid } from './profile.js';

const KEY = 'gigaboy.scores';
const OLD_KEY = 'gigaboy.leaderboard';
export const MAX = 10;

let memo = null; // in-memory copy when storage is unavailable
let unsaved = false; // the last write failed (storage full): memo is newer than storage

function read(key) {
  if (key === KEY && unsaved && memo) return memo;
  try {
    return localStorage.getItem(key);
  } catch {
    return key === KEY ? memo : null; // storage blocked: this visit's copy
  }
}

function blank() {
  return { v: 2, levels: {}, campaign: [] };
}

const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const str = (v, n = 24) => String(v ?? '').slice(0, n);

function cleanRow(r) {
  return {
    name: str(r.name || 'YOU', 12),
    id: str(r.id, 36),
    score: Math.round(num(r.score)),
    stars: Math.round(num(r.stars) * 10) / 10,
    date: num(r.date),
    vehicle: str(r.vehicle, 16),
    delivered: num(r.delivered) | 0,
    success: !!r.success,
  };
}

function cleanRun(r) {
  return { ...cleanRow(r), run: str(r.run, 36), cleared: num(r.cleared) | 0 };
}

const byScore = (a, b) => b.score - a.score || a.date - b.date;

/** Level index for a v1 row's level name ('Level 3 — Both-Sides Boulevard'). */
function levelIndexOf(name) {
  const s = String(name || '');
  const i = LEVELS.findIndex((l) => l.name === s);
  if (i >= 0) return i;
  const m = /Level\s*(\d+)/i.exec(s);
  const n = m ? +m[1] - 1 : -1;
  return n >= 0 && n < LEVELS.length ? n : -1; // an unknown street is dropped, never filed on the last board
}

export function loadScores() {
  let data = null;
  const raw = read(KEY);
  try {
    if (raw) data = JSON.parse(raw);
  } catch {
    data = null;
  }
  if (!data || typeof data !== 'object' || data.v !== 2) {
    data = blank();
    // One-time migration of the v1 board.
    try {
      const old = JSON.parse(read(OLD_KEY) || '[]');
      if (Array.isArray(old)) {
        for (const r of old) {
          const i = levelIndexOf(r?.level);
          if (i < 0 || !(r?.score > 0)) continue;
          (data.levels[i] ||= []).push(cleanRow({ ...r, success: true }));
        }
        for (const k of Object.keys(data.levels)) data.levels[k] = data.levels[k].sort(byScore).slice(0, MAX);
      }
    } catch {
      /* corrupt v1 table: start fresh */
    }
    save(data);
  }
  data.levels = data.levels && typeof data.levels === 'object' ? data.levels : {};
  data.campaign = Array.isArray(data.campaign) ? data.campaign.map(cleanRun) : [];
  for (const k of Object.keys(data.levels)) data.levels[k] = Array.isArray(data.levels[k]) ? data.levels[k].map(cleanRow) : [];
  return data;
}

function save(data) {
  memo = JSON.stringify(data);
  try {
    localStorage.setItem(KEY, memo);
    unsaved = false;
  } catch {
    unsaved = true; // storage unavailable or full; the board stays in memory for this visit
  }
}

/** Top 10 shifts on a street (0-based level index). */
export function levelBoard(i) {
  return loadScores().levels[i] || [];
}

/** Top 10 campaign runs. */
export function campaignBoard() {
  return loadScores().campaign;
}

/**
 * File a shift. Returns { rank, record, prevBest }: rank is 0-based (-1 if it
 * did not make the top 10); record = it is the new No. 1 on that street.
 */
export function recordLevelScore(i, entry) {
  const data = loadScores();
  const list = data.levels[i] || [];
  const prevBest = list[0]?.score ?? 0;
  const row = cleanRow({ ...entry, date: entry.date || Date.now() });
  list.push(row);
  list.sort(byScore);
  data.levels[i] = list.slice(0, MAX);
  save(data);
  const rank = data.levels[i].indexOf(row);
  return { rank, record: rank === 0 && row.score > prevBest, prevBest };
}

/**
 * Fold a finished shift into the campaign run on the profile and file the
 * run's total. A run starts when Level 1 is played after the run has moved
 * past it (or there is none); only cleared streets count, each with the best
 * score the run got there. Returns { rank, record, total, cleared } or null.
 */
const isMap = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

export function recordCampaign(profile, levelIndex, result, { vehicle = '', newRun } = {}) {
  let run = profile.run;
  if (newRun || !isMap(run) || !isMap(run.scores)) {
    run = profile.run = { id: runId(), scores: {}, stars: {}, started: Date.now() };
  }
  if (!isMap(run.stars)) run.stars = {};
  if (!result.success || !(result.score > 0)) return null;
  const prev = run.scores[levelIndex] || 0;
  if (result.score > prev) {
    run.scores[levelIndex] = Math.round(result.score);
    run.stars[levelIndex] = Math.round((+result.stars || 0) * 10) / 10;
  }
  const keys = Object.keys(run.scores);
  const total = keys.reduce((a, k) => a + run.scores[k], 0);
  const stars = keys.length ? keys.reduce((a, k) => a + (run.stars[k] || 0), 0) / keys.length : 0;
  const data = loadScores();
  const prevBest = data.campaign[0]?.score ?? 0;
  const list = data.campaign.filter((r) => r.run !== run.id);
  const row = cleanRun({ run: run.id, name: profile.name, id: profile.id, score: total, cleared: keys.length, stars, date: Date.now(), vehicle, success: true });
  list.push(row);
  list.sort(byScore);
  data.campaign = list.slice(0, MAX);
  save(data);
  const rank = data.campaign.indexOf(row);
  return { rank, record: rank === 0 && total > prevBest, total, cleared: keys.length };
}

/** Should a shift on `levelIndex` start a new campaign run? */
export function startsNewRun(profile, levelIndex) {
  const run = profile.run;
  if (!isMap(run) || !isMap(run.scores)) return true;
  return levelIndex === 0 && Object.keys(run.scores).some((k) => +k > 0);
}

const runId = () => newUuid();

export function clearScores() {
  memo = null;
  save(blank());
}

// ---- version-1 API (kept for any old caller) ---------------------------------

/** Every street's shifts as one top 10 (the old single board). */
export function loadLeaderboard() {
  const data = loadScores();
  const all = [];
  for (const [k, rows] of Object.entries(data.levels)) for (const r of rows) all.push({ ...r, level: LEVELS[+k]?.name || '' });
  return all.sort(byScore).slice(0, MAX);
}

export const clearLeaderboard = clearScores;
