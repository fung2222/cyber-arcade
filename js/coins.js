// Game Dimension — coin wallet (arcade economy).
//
// Rules (2026-12, v1):
//   * every player starts with 20 coins
//   * a play costs the game's price (1–5 coins); a new player can try 4–20 runs
//   * winning pays the price back plus a bonus (Phase B; until then runs are refunded)
//   * optional rewarded ad: +8 coins, up to 3 per day
//   * 3 daily tasks: play 3 games (+5), clear today's daily challenge (+8), watch 1 ad (+4)
//
// Storage: localStorage 'cyber.coins.v1'  { v, coins, day, plays, dailyDone, adWatched, adCoins, pending, claimed:{task:day} }
// Pure-ish: no DOM, storage injected → unit-tested in tests/coins.test.mjs

export const COIN_KEY = 'cyber.coins.v1';
export const START_COINS = 20;
export const AD_COINS = 8;
export const AD_DAILY_CAP = 3;

export const PRICES = {
  'cyber-ninja': 5, 'neon-stick-duel': 5,
  'cyber-board': 3, 'cyber-tower': 3, 'cyber-mini-pack': 3,
  'cyber-snake': 2, 'neon-stick-run': 2, 'neon-recall': 2,
  'data-fuse': 1, 'neon-sort': 1, 'neon-swarm': 1, 'corrupt-pet': 1,
};

export const TASKS = {
  play3: { reward: 5, label: { zh: '玩 3 局遊戲', en: 'Play 3 games' } },
  daily: { reward: 8, label: { zh: '完成今日挑戰', en: "Clear today's challenge" } },
  ad1: { reward: 4, label: { zh: '觀看 1 次獎勵廣告', en: 'Watch 1 rewarded ad' } },
};

// Weekly goals (reset Monday 00:00 local).
export const WEEK_TASKS = {
  wplay10: { reward: 30, target: 10, label: { zh: '本週玩 10 局', en: 'Play 10 games' } },
  wdaily3: { reward: 25, target: 3, label: { zh: '本週完成 3 日挑戰', en: 'Clear 3 daily challenges' } },
  wad5: { reward: 15, target: 5, label: { zh: '本週觀看 5 次廣告', en: 'Watch 5 ads' } },
};

export const priceOf = (id) => PRICES[id] ?? 1;

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const weekKey = (d = new Date()) => {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (t.getDay() + 6) % 7;              // Monday = 0
  t.setDate(t.getDate() - day);
  const y = t.getFullYear(), m = String(t.getMonth() + 1).padStart(2, '0'), dd = String(t.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;                       // key = that week's Monday
};
const blank = (day, week = weekKey()) => ({ v: 1, coins: START_COINS, day, week,
  plays: 0, dailyDone: false, adWatched: false, adCoins: 0, pending: null, claimed: {},
  wPlays: 0, wDailyDays: 0, wAds: 0, wClaimed: {} });
const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

function sanitize(raw, day, wk) {
  const b = blank(day, wk);
  if (!raw || typeof raw !== 'object') return b;
  const s = { ...b };
  if (Number.isFinite(raw.coins) && raw.coins >= 0) s.coins = Math.floor(raw.coins);
  if (raw.week === wk) {
    for (const k of ['wPlays', 'wDailyDays', 'wAds']) if (Number.isFinite(raw[k]) && raw[k] >= 0) s[k] = Math.floor(raw[k]);
    if (raw.wClaimed && typeof raw.wClaimed === 'object') s.wClaimed = { ...raw.wClaimed };
  }
  if (raw.day === day) {                       // day-specific counters reset at midnight
    for (const k of ['plays', 'adCoins']) if (Number.isFinite(raw[k]) && raw[k] >= 0) s[k] = Math.floor(raw[k]);
    s.dailyDone = !!raw.dailyDone;
    s.adWatched = !!raw.adWatched;
    if (raw.pending && raw.pending.gameId) s.pending = raw.pending;
    if (raw.claimed && typeof raw.claimed === 'object') s.claimed = { ...raw.claimed };
  }
  return s;
}

export function createCoins({ storage, now = () => new Date() } = {}) {
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : memory());
  const read = () => {
    let raw = null;
    try { raw = JSON.parse(store.getItem(COIN_KEY) || 'null'); } catch { raw = null; }
    return sanitize(raw, dayKey(now()), weekKey(now()));
  };
  const write = (s) => { try { store.setItem(COIN_KEY, JSON.stringify(s)); } catch { /* blocked */ } };
  const subs = new Set();
  const emit = () => subs.forEach((fn) => { try { fn(api.state()); } catch { /* */ } });

  const api = {
    get state() {
      const s = read();
      // A pending fare older than a minute means the game never reported back
      // (closed tab, failed launch): give the coins back instead of eating them.
      if (s.pending && now().getTime() - (s.pending.at || 0) > 60_000) {
        s.coins += s.pending.cost; s.pending = null; write(s);
      }
      if (s.day !== dayKey(now())) { write(s); }
      return s;
    },
    balance: () => api.state.coins,
    price: (id) => priceOf(id),
    canAfford: (id) => api.state.coins >= priceOf(id),
    /** Deducts the price and records a pending run (refunded if the game never reports). */
    spend(id) {
      const s = api.state;
      const cost = priceOf(id);
      if (s.coins < cost) return { ok: false, reason: 'short', cost, coins: s.coins };
      s.coins -= cost;
      s.plays += 1; s.wPlays += 1;
      s.pending = { gameId: id, cost, at: now().getTime() };
      write(s); emit();
      return { ok: true, cost, coins: s.coins };
    },
    /** Called when the player comes back without a result (Phase A: always refund). */
    refundPending() {
      const s = api.state;
      if (!s.pending) return 0;
      s.coins += s.pending.cost;
      const back = s.pending.cost;
      s.pending = null; write(s); emit(); return back;
    },
    /** Phase B: settle a finished run. win = price + 2, lose = price already spent. */
    settle({ win = false, gameId = null } = {}) {
      const s = api.state;
      const p = s.pending;
      if (!p || (gameId && p.gameId !== gameId)) return { ok: false };
      const cost = p.cost;
      let payout = 0;
      if (win) payout = cost + 2;
      s.coins += payout;
      s.pending = null; write(s); emit();
      return { ok: true, payout };
    },
    /** Optional rewarded ad → coins (capped daily). */
    adReward() {
      const s = api.state;
      if (s.adCoins >= AD_DAILY_CAP) return { ok: false, reason: 'cap', coins: s.coins };
      s.coins += AD_COINS; s.adCoins += 1; s.adWatched = true; s.wAds += 1;
      write(s); emit();
      return { ok: true, gained: AD_COINS, coins: s.coins, left: AD_DAILY_CAP - s.adCoins };
    },
    /** Marks today's challenge as cleared (called by the hub when it sees the daily record). */
    markDaily(done) {
      if (!done) return;
      const s = api.state;
      if (s.dailyDone) return;
      s.dailyDone = true; s.wDailyDays += 1; write(s); emit();
    },
    taskDone(key) {
      const s = api.state;
      if (key === 'play3') return s.plays >= 3;
      if (key === 'daily') return !!s.dailyDone;
      if (key === 'ad1') return !!s.adWatched;
      return false;
    },
    weekDone(key) {
      const s = api.state, T = WEEK_TASKS[key];
      if (!T) return false;
      return ({ wplay10: s.wPlays, wdaily3: s.wDailyDays, wad5: s.wAds })[key] >= T.target;
    },
    weekProgress(key) {
      const s = api.state, T = WEEK_TASKS[key];
      return T ? Math.min(T.target, ({ wplay10: s.wPlays, wdaily3: s.wDailyDays, wad5: s.wAds })[key] || 0) : 0;
    },
    claimWeek(key) {
      const s = api.state;
      if (!WEEK_TASKS[key] || !api.weekDone(key) || s.wClaimed[key] === s.week) return { ok: false };
      s.coins += WEEK_TASKS[key].reward; s.wClaimed[key] = s.week;
      write(s); emit();
      return { ok: true, gained: WEEK_TASKS[key].reward, coins: s.coins };
    },
    claim(key) {
      const s = api.state;
      if (!TASKS[key] || !api.taskDone(key) || s.claimed[key] === s.day) return { ok: false };
      s.coins += TASKS[key].reward; s.claimed[key] = s.day;
      write(s); emit();
      return { ok: true, gained: TASKS[key].reward, coins: s.coins };
    },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
  return api;
}
