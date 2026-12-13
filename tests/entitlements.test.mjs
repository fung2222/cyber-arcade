// Single, tier-free monetisation model (2026-12): all games free, rewarded ads only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createEntitlements } from '../js/entitlements.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const { games } = JSON.parse(readFileSync(join(root, 'games.json'), 'utf8'));

test('games.json carries no tiers or trials', () => {
  for (const g of games) {
    assert.equal(g.tier, undefined, `${g.id}.tier`);
    assert.equal(g.trial, undefined, `${g.id}.trial`);
  }
});

test('every game is accessible; nothing is purchasable', async () => {
  const ent = createEntitlements({ games });
  await ent.init();
  for (const g of games) assert.equal(ent.hasAccess(g.id), true, g.id);
  assert.equal(ent.getTier(), 'free');
  assert.deepEqual(ent.available(), []);
  assert.equal(ent.trialRemaining(games[0].id), Infinity);
  const buy = await ent.purchase('tier_gold');
  assert.equal(buy.ok, false);
});

test('interstitials off, rewarded ads on', () => {
  const ent = createEntitlements({ games });
  assert.equal(ent.adsEnabled(), false);
  assert.equal(ent.rewardedAdsEnabled(), true);
});

test('launch params ask games to suppress interstitials', () => {
  const ent = createEntitlements({ games });
  const p = new URLSearchParams(ent.launchParams(games[0].id));
  assert.equal(p.get('hub'), '1');
  assert.equal(p.get('ads'), '0');
  assert.equal(p.get('rewarded'), '1');
  assert.equal(p.get('tier'), null);
});
