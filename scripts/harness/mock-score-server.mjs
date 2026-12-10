// A local stand-in for the online score server, for headless tests only.
// Binds to 127.0.0.1 on a free port; implements the endpoints the game's
// ScoreClient speaks (src/online/ScoreClient.js) and checks the X-S3-Auth
// signature the same way a real server would:
//
//   X-S3-Auth: id:ms:nonce:HMAC-SHA256(SHA-256(token), METHOD\nPATH\nms\nnonce\nhex(SHA-256(body)))
//
// It never talks to any other host. CORS is open (the game runs from file://,
// whose origin is "null").
//
//   import { startMockScoreServer } from './mock-score-server.mjs';
//   const mock = await startMockScoreServer();   // { url, state, log, setDown(bool), close() }
//
//   node scripts/harness/mock-score-server.mjs    // run by hand; prints the URL, Ctrl+C stops
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const sha = (s) => crypto.createHash('sha256').update(s).digest();
const hex = (b) => b.toString('hex');
const SKEW_MS = 5 * 60 * 1000;

export async function startMockScoreServer({ port = 0, quiet = true } = {}) {
  const state = {
    players: new Map(), // id -> { id, name, token }
    tickets: new Map(), // ticket -> { id, game, stage, used }
    runs: [], // { id, name, game, stage, score, status }
    nonces: new Set(),
    rejected: [], // { path, why }
  };
  const log = [];
  let down = false;
  let loseRuns = 0; // the next n filed runs get a 504 instead of their answer
  const sockets = new Set();

  const send = (res, code, obj) => {
    const body = obj == null ? '' : JSON.stringify(obj);
    res.writeHead(code, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-S3-Auth',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Max-Age': '600',
    });
    res.end(body);
  };

  // -> player, or a string saying why the signature is refused
  function verify(req, path, body) {
    const h = String(req.headers['x-s3-auth'] || '');
    const parts = h.split(':');
    if (parts.length !== 4) return 'no or malformed X-S3-Auth';
    const [id, ms, nonce, mac] = parts;
    const p = state.players.get(id);
    if (!p) return 'unknown player';
    if (!/^\d+$/.test(ms) || Math.abs(Date.now() - +ms) > SKEW_MS) return 'stale timestamp';
    if (!/^[0-9a-f]{32}$/.test(nonce)) return 'bad nonce';
    if (state.nonces.has(`${id}:${nonce}`)) return 'replayed nonce';
    const msg = `${req.method}\n${path}\n${ms}\n${nonce}\n${hex(sha(body))}`;
    const want = hex(crypto.createHmac('sha256', sha(p.token)).update(msg).digest());
    if (want.length !== mac.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(mac))) return 'bad signature';
    state.nonces.add(`${id}:${nonce}`);
    return p;
  }

  const board = (game, stage, me) => {
    const best = new Map();
    for (const r of state.runs) {
      if (r.game !== game || r.stage !== stage || r.status !== 'accepted') continue;
      if (!best.has(r.id) || best.get(r.id).score < r.score) best.set(r.id, r);
    }
    const rows = [...best.values()].sort((a, b) => b.score - a.score).map((r, i) => ({
      rank: i + 1,
      name: r.name,
      short_id: r.id.slice(0, 8).toUpperCase(),
      score: r.score,
      you: !!me && r.id === me.id,
    }));
    return { game, stage, total: rows.length, top: rows.slice(0, 10), you: rows.find((r) => r.you) || null };
  };

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 1 << 20) req.destroy();
    });
    req.on('end', () => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const path = url.pathname;
      log.push({ method: req.method, path, auth: !!req.headers['x-s3-auth'], origin: req.headers.origin || '' });
      if (down) return req.socket.destroy(); // "offline": the connection just drops
      if (req.method === 'OPTIONS') return send(res, 204, null);
      let j = {};
      try {
        j = body ? JSON.parse(body) : {};
      } catch {
        return send(res, 400, { error: 'bad json' });
      }
      const auth = () => {
        const p = verify(req, path, body);
        if (typeof p === 'string') {
          state.rejected.push({ path, why: p });
          send(res, 401, { error: p });
          return null;
        }
        return p;
      };

      if (req.method === 'POST' && path === '/v1/players') {
        if (!/^[0-9a-f-]{36}$/.test(j.id || '') || typeof j.name !== 'string' || !j.name || j.name.length > 12) return send(res, 400, { error: 'bad player' });
        if (state.players.has(j.id)) return send(res, 409, { error: 'id taken' });
        const token = hex(crypto.randomBytes(32));
        state.players.set(j.id, { id: j.id, name: j.name, token });
        return send(res, 201, { token });
      }
      if (req.method === 'POST' && path === '/v1/tickets') {
        const p = auth();
        if (!p) return;
        if (!/^[a-z0-9]{1,24}$/.test(j.game || '') || !Number.isInteger(j.stage)) return send(res, 400, { error: 'bad ticket request' });
        const ticket = hex(crypto.randomBytes(16));
        state.tickets.set(ticket, { id: p.id, game: j.game, stage: j.stage, used: false });
        return send(res, 200, { ticket });
      }
      if (req.method === 'POST' && path === '/v1/runs') {
        const p = auth();
        if (!p) return;
        let game = j.game;
        let stage = j.stage;
        let status = 'review'; // no ticket: a person has to accept it
        if (j.ticket != null) {
          const t = state.tickets.get(j.ticket);
          if (!t || t.used || t.id !== p.id) return send(res, 409, { error: 'ticket' });
          t.used = true;
          game = t.game;
          stage = t.stage;
          status = 'accepted';
        }
        if (!/^[a-z0-9]{1,24}$/.test(game || '') || !Number.isInteger(stage) || typeof j.score !== 'number') return send(res, 400, { error: 'bad run' });
        state.runs.push({ id: p.id, name: p.name, game, stage, score: j.score, status, build: j.build });
        if (loseRuns > 0) {
          loseRuns--;
          // Filed, but the answer is lost on the way back (a proxy timing out).
          // (Not a dropped socket: the browser silently re-sends a POST on a
          // reset keep-alive connection, which is a different test.)
          return send(res, 504, { error: 'gateway timeout' });
        }
        const b = board(game, stage, p);
        return send(res, 200, { status, reason: status === 'review' ? 'no ticket: held for review' : '', rank: b.you?.rank || 0, of: b.total });
      }
      let m;
      if (req.method === 'GET' && (m = /^\/v1\/leaderboard\/([a-z0-9]{1,24})\/(\d+)$/.exec(path))) {
        let me = null;
        if (req.headers['x-s3-auth']) {
          me = auth();
          if (!me) return;
        }
        return send(res, 200, board(m[1], +m[2], me));
      }
      if (req.method === 'GET' && path === '/v1/stats') {
        const games = [...new Set(state.runs.map((r) => r.game))].map((g) => ({ game: g, title: g, plays_7d: state.runs.filter((r) => r.game === g).length, plays_30d: 0, players_30d: 0, up: 0, down: 0 }));
        return send(res, 200, { games });
      }
      if (req.method === 'DELETE' && path === '/v1/players/me') {
        const p = auth();
        if (!p) return;
        state.players.delete(p.id);
        state.runs = state.runs.filter((r) => r.id !== p.id);
        return send(res, 200, { deleted: true });
      }
      send(res, 404, { error: 'not found' });
    });
  });
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  if (!quiet) console.log(`[mock-score-server] ${url}`);
  return {
    url,
    state,
    log,
    setDown(v) {
      down = !!v;
    },
    loseRunAnswers(n = 1) {
      loseRuns = n | 0;
    },
    close() {
      for (const s of sockets) s.destroy();
      return new Promise((r) => server.close(() => r()));
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const mock = await startMockScoreServer({ port: +(process.argv[2] || 0), quiet: false });
  process.on('SIGINT', async () => {
    await mock.close();
    process.exit(0);
  });
}
