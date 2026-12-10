// Online scoreboard settings — the one place they live.
//
// The feature is OFF (features.onlineScores = false in game/features.js) and
// no server is configured here: with either missing the game makes no network
// request at all and shows local scores only. Going live is the owner's call
// and needs, on the server side, a game slug for GIGaBOY and CORS for the page
// (see the G package report). Only https://, or http:// to this machine (for
// the local mock in scripts/harness/mock-score-server.mjs), is accepted.
export const ONLINE = {
  baseUrl: '', // e.g. 'https://scores.example' — left empty on purpose
  game: '', // server slug for this game: lower-case letters and digits, ≤ 24
  build: 'gigaboy-0.1.0', // sent with each run
  timeoutMs: 20000, // per request (the reference uses 20 s)
  queueMax: 20, // runs kept for retry while offline
};

/** The server address, or '' when it is missing or not allowed. */
export function serverUrl(u) {
  let s = String(u || '').trim();
  while (s.endsWith('/')) s = s.slice(0, -1);
  if (!s || s === 'off' || s.length > 200 || !/^[A-Za-z0-9:/._\-[\]]+$/.test(s)) return '';
  const https = s.startsWith('https://');
  const local = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/.test(s);
  return https || local ? s : '';
}

export const slugOk = (s) => typeof s === 'string' && /^[a-z0-9]{1,24}$/.test(s);
