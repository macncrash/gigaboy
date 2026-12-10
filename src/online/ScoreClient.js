// The game's side of the online scoreboard: a port of the reference console's
// ScoreClient protocol to fetch + WebCrypto.
//
//   POST   /v1/players                 { id, name }               -> 201 { token }      (no auth)
//   POST   /v1/tickets                 { game, stage }            -> 200 { ticket }
//   POST   /v1/runs                    { ticket, score, build }   -> 200 { status, reason, rank, of }
//                                      (no ticket: { game, stage, score, build }; 409 = ticket refused)
//   GET    /v1/leaderboard/<game>/<stage>                         -> 200 { game, stage, total, top: [row], you?: row }
//                                      row = { rank, name, short_id, score, you }
//   GET    /v1/stats                                              -> 200 { games: [...] }  (no auth)
//   DELETE /v1/players/me                                         -> 200
//   auth:  X-S3-Auth (online/sign.js); a 401 means the server no longer knows
//          us: the sign-up is forgotten and the player can join again.
//
// Off unless features.onlineScores is on AND ONLINE.baseUrl / ONLINE.game are
// set (online/config.js): until then nothing here touches the network.
// Every call is quiet: it never throws, never blocks the game, and records
// what happened in `status`. Runs that cannot be handed in (offline, server
// busy) wait in a small queue in localStorage and are retried later: when the
// browser comes back online, at the next shift start, and on a backing-off timer.
//
// Stored under 'gigaboy.online' (never in the profile):
//   { token, id, upload: 'ask'|'always'|'never', declined, askedAt, pending: {id, name}?, queue: [...] }
import { features } from '../game/features.js';
import { ONLINE, serverUrl, slugOk } from './config.js';
import { signature } from './sign.js';

const KEY = 'gigaboy.online';
const RETRY_MIN = 15000;
const RETRY_MAX = 300000;

const json = (s) => JSON.stringify(String(s ?? ''));

export class ScoreClient {
  constructor({ config = ONLINE, isOn = () => !!features.onlineScores, storage = safeStorage(), fetchFn = null, now = () => Date.now() } = {}) {
    this.config = { ...config };
    this.isOn = isOn;
    this.storage = storage;
    this._fetch = fetchFn;
    this.now = now;
    this.token = '';
    this.id = '';
    this.upload = 'ask';
    this.declined = false;
    this.askedAt = 0;
    this.pending = null; // a JOIN that could not reach the server yet
    this.queue = [];
    this.ticket = '';
    this.ticketStage = -1;
    this._ticketP = null;
    this.board = null;
    this.stats = null;
    this.status = { error: '', lastStatus: '', lastReason: '', lastRank: 0, lastOf: 0, busy: 0 };
    this._listeners = new Set();
    this._retryTimer = 0;
    this._retryDelay = RETRY_MIN;
    this._load();
    if (typeof window !== 'undefined') window.addEventListener('online', () => this.enabled && this.flush());
  }

  // ---- state ------------------------------------------------------------------

  get url() {
    return serverUrl(this.config.baseUrl);
  }

  /** A server and a game slug are configured. */
  get configured() {
    return !!this.url && slugOk(this.config.game);
  }

  /** The feature flag is on and a server is configured: the only state in which a request is ever made. */
  get enabled() {
    return !!this.isOn() && this.configured;
  }

  get registered() {
    return !!this.token && !!this.id;
  }

  /** Point the client at a server (the owner, or the harness's local mock). */
  configure({ baseUrl, game, build } = {}) {
    if (baseUrl != null) this.config.baseUrl = baseUrl;
    if (game != null) this.config.game = game;
    if (build != null) this.config.build = build;
    this._changed();
  }

  setUpload(u) {
    this.upload = u === 'always' || u === 'never' ? u : 'ask';
    this._save();
    this._changed();
  }

  /** NEVER: do not offer the scoreboard again (the player can still join from the standings page). */
  decline() {
    this.declined = true;
    this._save();
    this._changed();
  }

  /** NOT NOW: ask again another day. */
  later() {
    this.askedAt = this.now();
    this._save();
    this._changed();
  }

  /** Should the JOIN / NOT NOW / NEVER card be shown now? */
  shouldOffer() {
    return this.enabled && !this.registered && !this.pending && !this.declined && this.now() - this.askedAt > 20 * 3600 * 1000;
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _changed() {
    for (const fn of [...this._listeners]) {
      try {
        fn(this);
      } catch {
        /* a screen that went away */
      }
    }
  }

  _load() {
    try {
      const s = JSON.parse(this.storage.get(KEY) || '{}');
      if (typeof s.token === 'string' && s.token.length === 64) this.token = s.token;
      if (typeof s.id === 'string' && s.id.length === 36) this.id = s.id;
      if (!this.id) this.token = ''; // a sign-up without its ID cannot sign requests: join again
      this.upload = s.upload === 'always' || s.upload === 'never' ? s.upload : 'ask';
      this.declined = !!s.declined;
      this.askedAt = +s.askedAt || 0;
      this.pending = s.pending && typeof s.pending.id === 'string' ? { id: s.pending.id, name: String(s.pending.name || '').slice(0, 12) } : null;
      this.queue = Array.isArray(s.queue) ? s.queue.filter((q) => q && Number.isFinite(q.stage) && Number.isFinite(q.score)).slice(-this.config.queueMax) : [];
    } catch {
      /* nothing saved, or garbage: start signed out */
    }
  }

  _save() {
    const s = { token: this.token, id: this.id, upload: this.upload, declined: this.declined, askedAt: this.askedAt, pending: this.pending, queue: this.queue };
    this.storage.set(KEY, JSON.stringify(s));
  }

  // ---- transport --------------------------------------------------------------

  /** One request. Resolves { code, body, json } — code 0 = never reached the server. Never rejects. */
  async _send(method, path, body, auth) {
    if (!this.enabled || (auth && !this.registered)) return { code: -1, body: '', json: null };
    const url = this.url + path;
    const headers = { 'Content-Type': 'application/json' };
    this.status.busy++;
    this._changed();
    let code = 0;
    let text = '';
    let timer = 0;
    try {
      if (auth) headers['X-S3-Auth'] = await signature({ id: this.id, token: this.token, method, path, body });
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      if (ctl) timer = setTimeout(() => ctl.abort(), this.config.timeoutMs || 20000);
      const init = { method, headers, credentials: 'omit', cache: 'no-store', signal: ctl?.signal };
      if (method !== 'GET') init.body = body;
      const doFetch = this._fetch || ((u, i) => fetch(u, i));
      const r = await doFetch(url, init);
      code = r.status;
      text = (await r.text()).slice(0, 262144);
    } catch {
      code = 0;
    } finally {
      clearTimeout(timer);
      this.status.busy--;
    }
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (code === 0) this.status.error = 'OFFLINE';
    else if (code === 429) this.status.error = 'SERVER BUSY';
    else if (code >= 500) this.status.error = 'SERVER ERROR';
    else if (code < 400) this.status.error = '';
    if (code === 401 && auth) {
      // The server does not know us any more.
      this.token = '';
      this.id = '';
      this.status.error = 'SIGNED OUT';
      this._save();
    }
    this._changed();
    return { code, body: text, json: parsed && typeof parsed === 'object' ? parsed : null };
  }

  // ---- calls ------------------------------------------------------------------

  /** JOIN: sign up with the profile's permanent ID and name. Offline, it is kept and retried. */
  async register(id, name) {
    if (!this.enabled) return { ok: false, error: 'OFF' };
    this.declined = false;
    this.pending = { id, name: String(name || '').slice(0, 12) };
    this._save();
    const r = await this._send('POST', '/v1/players', `{"id":${json(id)},"name":${json(this.pending.name)}}`, false);
    if (r.code === 201 && typeof r.json?.token === 'string' && r.json.token.length === 64) {
      this.token = r.json.token;
      this.id = id;
      this.pending = null;
      this.status.error = '';
      this._save();
      this._changed();
      this.flush();
      return { ok: true };
    }
    if (r.code === 0 || r.code === 429 || r.code >= 500) {
      this._schedule();
      return { ok: false, error: this.status.error || 'OFFLINE', queued: true };
    }
    this.pending = null;
    this.status.error = r.code === 409 ? 'ID ALREADY REGISTERED' : this.status.error || 'COULD NOT REGISTER';
    this._save();
    this._changed();
    return { ok: false, error: this.status.error };
  }

  /** At shift start: ask for a ticket for this stage (and hand in anything queued). */
  startRun(stage) {
    this.ticket = '';
    this.ticketStage = stage;
    this._ticketP = null;
    if (!this.enabled) return Promise.resolve(false);
    this.flush();
    if (!this.registered || this.upload === 'never' || !slugOk(this.config.game)) return Promise.resolve(false);
    this._ticketP = this._send('POST', '/v1/tickets', `{"game":${json(this.config.game)},"stage":${stage | 0}}`, true).then((r) => {
      if (r.code === 200 && typeof r.json?.ticket === 'string' && this.ticketStage === stage) this.ticket = r.json.ticket.slice(0, 200);
      return !!this.ticket;
    });
    return this._ticketP;
  }

  /** At shift end (SUBMIT, or ALWAYS): hand in a score. Queued if the server cannot be reached. */
  async submit(stage, score) {
    this.status.lastStatus = '';
    this.status.lastRank = this.status.lastOf = 0;
    if (!this.enabled || !slugOk(this.config.game)) return { status: 'off' };
    if (this._ticketP) await this._ticketP;
    const item = { stage: stage | 0, score: +score || 0, ticket: this.ticket && this.ticketStage === stage ? this.ticket : '', build: this.config.build, at: this.now(), tries: 0 };
    this.ticket = '';
    this._ticketP = null;
    if (!this.registered) {
      this._enqueue(item);
      return { status: 'queued' };
    }
    return this._submitItem(item, true);
  }

  async _submitItem(item, live) {
    const body = (withTicket) =>
      (withTicket ? `{"ticket":${json(item.ticket)}` : `{"game":${json(this.config.game)},"stage":${item.stage | 0}`) +
      `,"score":${(+item.score).toFixed(4)},"build":${json(item.build || this.config.build)}}`;
    let r = await this._send('POST', '/v1/runs', body(!!item.ticket), true);
    // An earlier try may have reached the server with only the answer lost
    // (offline / 5xx): then a 409 on our own ticket means it was already
    // filed — it is delivered, and must not go in a second time ticketless.
    if (r.code === 409 && item.ticket && item.uncertain) {
      this.status.lastStatus = 'accepted';
      this.status.lastReason = 'filed on an earlier try';
      this._changed();
      return { status: 'accepted', duplicate: true };
    }
    // A ticket the server no longer takes (it expired while the run waited in
    // the queue): hand it in without one; the server sends it for review.
    if (r.code === 409 && item.ticket) {
      item.ticket = '';
      r = await this._send('POST', '/v1/runs', body(false), true);
    }
    const st = this.status;
    if (r.code === 200 && r.json) {
      st.lastStatus = String(r.json.status || 'accepted').slice(0, 20);
      st.lastReason = String(r.json.reason || '').slice(0, 120);
      st.lastRank = r.json.rank | 0;
      st.lastOf = r.json.of | 0;
      this._changed();
      return { status: st.lastStatus, rank: st.lastRank, of: st.lastOf };
    }
    if (r.code === 0 || r.code === 429 || r.code >= 500 || r.code === 401 || r.code === -1) {
      if (r.code === 0 || r.code >= 500) item.uncertain = true; // it may have been filed
      if (live || item.tries < 8) this._enqueue(item, !live);
      st.lastStatus = r.code === 0 ? 'offline' : r.code === 401 ? 'signed out' : 'busy';
      this._changed();
      return { status: st.lastStatus, queued: true };
    }
    st.lastStatus = r.code === 409 ? 'ticket' : 'rejected';
    st.lastReason = String(r.json?.reason || '').slice(0, 120);
    this._changed();
    return { status: st.lastStatus };
  }

  _enqueue(item, front = false) {
    item.tries = (item.tries | 0) + 1;
    if (front) this.queue.unshift(item);
    else this.queue.push(item);
    while (this.queue.length > (this.config.queueMax || 20)) this.queue.shift();
    this._save();
    this._schedule();
    this._changed();
  }

  _schedule() {
    if (this._retryTimer || typeof setTimeout === 'undefined') return;
    this._retryTimer = setTimeout(() => {
      this._retryTimer = 0;
      this.flush();
    }, this._retryDelay);
    this._retryDelay = Math.min(RETRY_MAX, this._retryDelay * 2);
  }

  /** Retry what is waiting: a JOIN that never arrived, then queued runs, oldest first. */
  async flush() {
    if (!this.enabled || this._flushing) return;
    this._flushing = true;
    try {
      if (this.pending && !this.registered) {
        const p = this.pending;
        const r = await this.register(p.id, p.name);
        if (!r.ok) return;
      }
      if (!this.registered) return;
      while (this.queue.length) {
        const item = this.queue.shift();
        this._save();
        const r = await this._submitItem(item, false);
        if (r.queued) return; // still unreachable: the timer tries again
      }
      this._retryDelay = RETRY_MIN;
    } finally {
      this._flushing = false;
    }
  }

  /** The online standings for a stage, or null. */
  async fetchBoard(stage) {
    this.board = null;
    if (!this.enabled || !slugOk(this.config.game)) return null;
    const r = await this._send('GET', `/v1/leaderboard/${this.config.game}/${stage | 0}`, '', this.registered);
    if (r.code !== 200 || !r.json) return null;
    const j = r.json;
    const row = (x) => ({
      rank: x?.rank | 0,
      name: String(x?.name || '').slice(0, 12),
      shortId: String(x?.short_id || '').slice(0, 8),
      score: +x?.score || 0,
      you: !!x?.you,
    });
    this.board = {
      game: String(j.game || ''),
      stage: j.stage | 0,
      total: j.total | 0,
      top: Array.isArray(j.top) ? j.top.slice(0, 100).map(row) : [],
      you: j.you && typeof j.you === 'object' ? row(j.you) : null,
      loaded: true,
    };
    this._changed();
    return this.board;
  }

  async fetchStats() {
    if (!this.enabled) return null;
    const r = await this._send('GET', '/v1/stats', '', false);
    this.stats = r.code === 200 && Array.isArray(r.json?.games) ? r.json.games.slice(0, 100) : null;
    return this.stats;
  }

  /** Delete my online profile: the server deletes everything of ours; locally we forget the sign-up and the queue. */
  async forget() {
    if (!this.enabled || !this.registered) {
      this._forgetLocal();
      return { ok: !this.enabled ? false : true };
    }
    const r = await this._send('DELETE', '/v1/players/me', '', true);
    if (r.code === 200 || r.code === 401) {
      this._forgetLocal();
      return { ok: true };
    }
    return { ok: false, error: this.status.error || 'COULD NOT DELETE' };
  }

  _forgetLocal() {
    this.token = '';
    this.id = '';
    this.pending = null;
    this.queue = [];
    this.upload = 'ask';
    this._save();
    this._changed();
  }
}

function safeStorage() {
  const mem = new Map();
  return {
    get(k) {
      try {
        return localStorage.getItem(k) ?? mem.get(k) ?? null;
      } catch {
        return mem.get(k) ?? null;
      }
    },
    set(k, v) {
      mem.set(k, v);
      try {
        localStorage.setItem(k, v);
      } catch {
        /* in memory only */
      }
    },
  };
}
