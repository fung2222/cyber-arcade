// CYBER ARCADE — global ranking adapter (v1, 2026-12-20).
// Backend: Cloudflare Worker + D1 (see docs/AI-HANDOFF.md §9). Until RANK_API is set the hub shows
// clearly-labelled demo rows so the layout can be reviewed; the real fetch keeps the same shape:
//   GET {RANK_API}/board?game=<id>&limit=20  ->  { rows:[{rank,name,score,level}], me:{rank,name,score,level}|null }
export const RANK_API = ''; // e.g. 'https://cyber-arcade-rank.<acct>.workers.dev'

/** Random device id (localStorage) — anonymous, no login. Needed for the "your rank" row. */
export function deviceUid() {
  try {
    let u = localStorage.getItem('cyber.arcade.uid');
    if (!u || u.length < 8) { u = 'u' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem('cyber.arcade.uid', u); }
    return u;
  } catch { return ''; }
}

const DEMO_NAMES = [
  'KowloonKid', 'NeonFox', '零號機', 'Violet88', 'PixelRain', '阿Ken', 'GhostWok', '夜行者',
  'Ming_2087', 'CyanTiger', '豆腐花', 'TurboSheep', '阿詩', 'LaserPug', 'ZeroCool', '小巴司機',
  'SynthWave', '阿朗', 'MissChan', 'Mr_Rain',
];

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

/** Deterministic fake board (only used when RANK_API is empty). */
function demoBoard(gameId, limit = 20) {
  const h = hashStr(gameId);
  const base = 3200 + (h % 7) * 2600;
  const rows = [];
  for (let i = 0; i < Math.min(limit, DEMO_NAMES.length); i++) {
    rows.push({
      rank: i + 1,
      name: DEMO_NAMES[(i + h) % DEMO_NAMES.length],
      score: Math.round(base * Math.pow(0.9, i) * (0.94 + ((h >> (i % 16)) & 7) / 100)),
      level: Math.max(1, Math.round((22 - i) * (0.55 + (h % 5) / 10))),
    });
  }
  return rows;
}

/**
 * Fetch the top-N board for a game plus the caller's own row.
 * @returns {Promise<{demo:boolean, rows:Array<{rank:number,name:string,score:number,level:number}>, me:object|null}>}
 */
export async function fetchBoard(gameId, limit = 20) {
  if (RANK_API) {
    try {
      const r = await fetch(`${RANK_API}/board?game=${encodeURIComponent(gameId)}&limit=${limit}&uid=${encodeURIComponent(deviceUid())}`, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      return { demo: false, rows: Array.isArray(j.rows) ? j.rows : [], me: j.me || null };
    } catch (e) {
      console.warn('[ranking] fetch failed', e);
    }
  }
  const rows = demoBoard(gameId, limit);
  const me = rows.length > 12 ? rows[12] : null;
  return { demo: true, rows, me };
}

/** Submit a finished run. No-op until RANK_API is set. */
export async function submitScore(gameId, { score, level }) {
  if (!RANK_API) return { ok: false, demo: true };
  try {
    const r = await fetch(`${RANK_API}/score`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ game: gameId, uid: deviceUid(), name: (localStorage.getItem('cyber.arcade.displayName') || '').slice(0, 16) || 'PLAYER', score: Math.round(score) || 0, level: Math.max(0, Math.round(level) || 0) }),
    });
    return await r.json();
  } catch (e) { console.warn('[ranking] submit failed', e); return { ok: false }; }
}
