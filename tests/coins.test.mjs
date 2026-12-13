// Coin economy — node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoins, START_COINS, AD_COINS, AD_DAILY_CAP, priceOf, COIN_KEY, TASKS, WEEK_TASKS } from '../js/coins.js';

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
}
const at = (h = 10, d = 12) => () => new Date(2026, 11, d, h);

test('new player starts with 20 coins and cheapest/most expensive prices', () => {
  assert.equal(START_COINS, 20);
  assert.equal(priceOf('data-fuse'), 1);
  assert.equal(priceOf('cyber-ninja'), 5);
  for (const p of Object.values({ a: priceOf('neon-recall') })) assert.ok(p >= 1 && p <= 5);
});

test('spending deducts the price; short balance is refused', () => {
  const c = createCoins({ storage: fakeStorage(), now: at() });
  assert.equal(c.spend('cyber-ninja').ok, true);
  assert.equal(c.balance(), 15);
  for (let i = 0; i < 3; i++) c.spend('cyber-ninja');
  assert.equal(c.balance(), 0);
  const r = c.spend('data-fuse');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'short');
});

test('returning without a result refunds the run', () => {
  const c = createCoins({ storage: fakeStorage(), now: at() });
  c.spend('cyber-board');            // 3
  assert.equal(c.balance(), 17);
  assert.equal(c.refundPending(), 3);
  assert.equal(c.balance(), 20);
  assert.equal(c.refundPending(), 0, 'no double refund');
});

test('settle: a win pays price + 2', () => {
  const c = createCoins({ storage: fakeStorage(), now: at() });
  c.spend('cyber-snake');            // 2 → 18
  const r = c.settle({ win: true, gameId: 'cyber-snake' });
  assert.equal(r.ok, true);
  assert.equal(c.balance(), 22, '2 spent then 4 back');
});

test('rewarded ads pay 8 coins, capped at 3 per day', () => {
  const c = createCoins({ storage: fakeStorage(), now: at() });
  for (let i = 0; i < AD_DAILY_CAP; i++) assert.equal(c.adReward().ok, true);
  assert.equal(c.balance(), START_COINS + AD_COINS * AD_DAILY_CAP);
  assert.equal(c.adReward().ok, false);
});

test('daily tasks unlock and pay once', () => {
  const c = createCoins({ storage: fakeStorage(), now: at() });
  assert.equal(c.claim('play3').ok, false);
  c.spend('data-fuse'); c.spend('data-fuse'); c.spend('data-fuse');
  assert.equal(c.taskDone('play3'), true);
  assert.equal(c.claim('play3').ok, true);
  assert.equal(c.claim('play3').ok, false, 'claimed once');
  c.adReward();
  const adClaim = c.claim('ad1');
  assert.equal(adClaim.ok, true);
  assert.equal(adClaim.gained, TASKS.ad1.reward);
  assert.equal(c.claim('ad1').ok, false, 'ad task claimed once');
});

test('counters reset at midnight, coins carry over', () => {
  const storage = fakeStorage();
  let now = new Date(2026, 11, 12, 23);
  const c = createCoins({ storage, now: () => now });
  c.adReward(); c.spend('data-fuse');
  const before = c.balance();
  now = new Date(2026, 11, 13, 1);
  assert.equal(c.balance(), before, 'coins carry');
  assert.equal(c.state.adCoins, 0, 'ad cap resets');
  assert.equal(c.state.plays, 0, 'play counter resets');
});

test('corrupt storage falls back to a fresh wallet', () => {
  const c = createCoins({ storage: fakeStorage({ [COIN_KEY]: '{' }), now: at() });
  assert.equal(c.balance(), START_COINS);
});

test('a stale pending fare is refunded automatically', () => {
  const storage = fakeStorage();
  let now = new Date(2026, 11, 12, 10, 0);
  const c1 = createCoins({ storage, now: () => now });
  c1.spend('cyber-ninja');                       // 20 → 15, pending marked now
  now = new Date(2026, 11, 12, 10, 5);           // 5 minutes later, no result
  assert.equal(c1.balance(), 20, 'stale fare refunded');
  assert.equal(c1.state.pending, null);
});

test('pending run survives a reload (no lost coins)', () => {
  const storage = fakeStorage();
  const c1 = createCoins({ storage, now: at() });
  c1.spend('cyber-ninja');
  const c2 = createCoins({ storage, now: at() });
  assert.equal(c2.balance(), 15);
  assert.equal(c2.refundPending(), 5);
  assert.equal(c2.balance(), 20);
});

test('weekly goals track plays and pay once per week', () => {
  const c = createCoins({ storage: fakeStorage(), now: at(10, 14) });
  for (let i = 0; i < WEEK_TASKS.wplay10.target; i++) c.spend('data-fuse');
  assert.equal(c.weekDone('wplay10'), true);
  const r = c.claimWeek('wplay10');
  assert.equal(r.ok, true);
  assert.equal(r.gained, WEEK_TASKS.wplay10.reward);
  assert.equal(c.claimWeek('wplay10').ok, false, 'weekly claim once');
});

test('weekly counters reset on a new week, coins carry', () => {
  const storage = fakeStorage();
  let now = new Date(2026, 11, 13, 10);         // Sunday
  const c = createCoins({ storage, now: () => now });
  c.spend('data-fuse'); c.spend('data-fuse');
  assert.equal(c.state.wPlays, 2);
  const coinsBefore = c.balance();
  now = new Date(2026, 11, 14, 10);              // Monday → new week
  assert.equal(c.state.wPlays, 0);
  assert.equal(c.balance(), coinsBefore);
});
