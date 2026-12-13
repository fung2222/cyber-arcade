// CYBER ARCADE entitlements — single, tier-free model.
//
// Model (2026-12): every game is free; the only monetisation is OPTIONAL rewarded
// advertising inside the games (revive / undo / hint). There are no silver/gold tiers,
// no purchases, no trials and no forced interstitials.
//
//   const ent = createEntitlements({ games });
//   await ent.init();
//   ent.hasAccess(id)        → always true
//   ent.adsEnabled()         → false  (no interstitials anywhere)
//   ent.rewardedAdsEnabled() → true   (opt-in rewards stay)
//   ent.launchParams(id)     → 'hub=1&ads=0&rewarded=1&ret=…'
//
// Games read `ads=0` to suppress interstitials; rewarded() keeps working.

export const ENT_KEY = 'cyber.entitlement';

export function createEntitlements({ games = [] } = {}) {
  const byId = new Map(games.map((g) => [g.id, g]));
  const subs = new Set();

  const api = {
    async init() { return 'free'; },
    getTier: () => 'free',
    ownedProducts: () => [],
    gameTier: () => 'free',
    hasAccess: (id) => byId.has(id) || true,
    trialRuns: () => 0,
    trialRemaining: () => Infinity,
    consumeTrial: () => Infinity,
    adsEnabled: () => false,
    rewardedAdsEnabled: () => true,
    available: () => [],
    price: () => '',
    async purchase() { return { ok: false, error: 'disabled' }; },
    async restore() { return { ok: true, tier: 'free', products: [] }; },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
    /** URL params for launching a game from the hub. */
    launchParams(id, _opts = {}) {
      const p = new URLSearchParams({ hub: '1', ads: '0', rewarded: '1' });
      try {
        const u = new URL(location.href); u.hash = ''; u.searchParams.delete('store'); u.searchParams.delete('dev');
        p.set('ret', u.href);
      } catch { /* no location (tests) */ }
      return p.toString();
    },
    devResetTrials() {},
    devWipeCache() {},
  };
  return api;
}
