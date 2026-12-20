// CYBER ARCADE — global ranking Worker (Cloudflare Workers + D1).
//
//   GET  /board?game=<id>&limit=20&uid=<device id>
//        -> { rows: [{rank, name, score, level}], me: {rank, name, score, level} | null }
//   POST /score  { game, uid, name, score, level }
//        -> { ok: true, best: { score, level, rank } }
//
// One row per (game, uid) — the player's personal best — so the table stays tiny.
// No accounts, no emails: `uid` is a random id generated once in the browser (localStorage).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Max-Age': '86400',
};
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS },
});

const cleanGame = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32);
const cleanUid = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16) || 'PLAYER';
const int = (v, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0;
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    try {
      if (request.method === 'GET' && url.pathname === '/board') {
        const game = cleanGame(url.searchParams.get('game'));
        const uid = cleanUid(url.searchParams.get('uid'));
        const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
        if (!game) return json({ error: 'game required' }, 400);

        const { results } = await env.DB.prepare(
          'SELECT uid, name, score, level FROM scores WHERE game = ? ORDER BY score DESC, updated ASC LIMIT ?'
        ).bind(game, limit).all();
        const rows = (results || []).map((r, i) => ({ rank: i + 1, name: r.name, score: r.score, level: r.level }));

        let me = null;
        if (uid) {
          const mine = await env.DB.prepare('SELECT name, score, level FROM scores WHERE game = ? AND uid = ?').bind(game, uid).first();
          if (mine) {
            const higher = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE game = ? AND score > ?').bind(game, mine.score).first();
            me = { rank: (higher?.n || 0) + 1, name: mine.name, score: mine.score, level: mine.level };
          }
        }
        return json({ rows, me });
      }

      if (request.method === 'POST' && url.pathname === '/score') {
        let body = {};
        try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
        const game = cleanGame(body.game);
        const uid = cleanUid(body.uid);
        if (!game || uid.length < 8) return json({ error: 'game and uid required' }, 400);
        const name = cleanName(body.name);
        const score = int(body.score, 1e9);
        const level = int(body.level, 100000);
        const now = Date.now();

        await env.DB.prepare(
          `INSERT INTO scores (game, uid, name, score, level, updated) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(game, uid) DO UPDATE SET
             name = excluded.name, score = excluded.score, level = excluded.level, updated = excluded.updated
           WHERE excluded.score > scores.score`
        ).bind(game, uid, name, score, level, now).run();

        const best = await env.DB.prepare('SELECT score, level FROM scores WHERE game = ? AND uid = ?').bind(game, uid).first();
        const higher = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE game = ? AND score > ?').bind(game, best?.score || 0).first();
        return json({ ok: true, best: { score: best?.score || score, level: best?.level || level, rank: (higher?.n || 0) + 1 } });
      }

      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: 'server error', detail: String(e && e.message || e) }, 500);
    }
  },
};
