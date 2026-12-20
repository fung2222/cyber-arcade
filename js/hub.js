// CYBER ARCADE hub — free game list; monetisation = optional rewarded ads inside games.
import { i18n, t } from '../vendor/cyber-kit/core/i18n.js';
import { showGameLoading } from '../vendor/cyber-kit/ui/game-loading.js?v=0.3.22';
import { SynthAudio, MUSIC } from '../vendor/cyber-kit/audio/synth.js';
import './strings.js?v=0.5.15';
import { createEntitlements } from './entitlements.js';
import { createCoins, TASKS, WEEK_TASKS, AD_COINS, priceOf } from './coins.js';
import { fetchBoard } from './ranking.js?v=2';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Prefer wrap after CJK/Latin punctuation so titles/blurbs don't orphan mid-phrase.
const softBreak = (s) => esc(s).replace(/([：:·／/、，,（）()])/g, '$1<wbr>');
const params = new URLSearchParams(location.search);
const NO_NAV = params.get('nonav') === '1';          // tests: record launches instead of leaving the page
const L = () => (i18n.isZh() ? 'zh' : 'en');
let games = [], ent = null, inserting = false;
const coins = createCoins();
// bottom tabs: profile | cats | browse | favs | settings
const HUB_VERSION = '0.5.3'; // hub shell (About); per-game product versions live in games.json
const FAV_KEY = 'cyber.arcade.favorites';
const NAME_KEY = 'cyber.arcade.displayName';
const MUTE_KEY = 'cyber.arcade.muted';
let activeTab = 'browse';
let activeTag = 'all';
let searchQ = ''; // hub search: card # / version / id / name
function readFavs() {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch { return []; }
}
function writeFavs(ids) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify([...new Set(ids)])); } catch { /* */ }
}
function isFav(id) { return readFavs().includes(id); }
function toggleFav(id) {
  const set = new Set(readFavs());
  if (set.has(id)) set.delete(id); else set.add(id);
  writeFavs([...set]);
  return set.has(id);
}
function readDisplayName() {
  try { return String(localStorage.getItem(NAME_KEY) || '').slice(0, 24); } catch { return ''; }
}
function writeDisplayName(name) {
  try { localStorage.setItem(NAME_KEY, String(name || '').trim().slice(0, 24)); } catch { /* */ }
}

// ---- first-run onboarding (v0.5.30): name -> what to play -> coins & ranks ----
const ONBOARD_KEY = 'cyber.arcade.onboarded';
function obStep(n) {
  const el = $('onboard'); if (!el) return;
  el.querySelectorAll('.ob-step').forEach((s) => s.classList.toggle('hidden', s.dataset.ob !== String(n)));
  el.querySelectorAll('.ob-dots i').forEach((d, i) => d.classList.toggle('on', i === n - 1));
}
function showOnboard() {
  const el = $('onboard'); if (!el) return;
  el.classList.remove('hidden');
  document.body.classList.add('modal-open');
  const nm = $('ob-name');
  if (nm) { nm.value = readDisplayName(); nm.placeholder = t('onboard.namePh'); }
  try { i18n.apply(el); } catch { /* */ }
  obStep(1);
  if (nm) setTimeout(() => { try { nm.focus({ preventScroll: true }); } catch { /* */ } }, 80);
}
function hideOnboard(mark = true) {
  const el = $('onboard'); if (!el) return;
  el.classList.add('hidden');
  document.body.classList.remove('modal-open');
  if (mark) { try { localStorage.setItem(ONBOARD_KEY, '1'); } catch { /* */ } }
}
function obNameCommit() {
  const nm = $('ob-name');
  const v = (nm?.value || '').trim().slice(0, 12);
  if (!v) { toast(t('onboard.needName')); try { nm?.focus(); } catch { /* */ } return null; }
  writeDisplayName(v);
  if (nm) nm.value = v;
  return v;
}
function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}
function writeMuted(m) {
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* */ }
}
function allTags() {
  const s = new Set();
  games.forEach((g) => (g.tags || []).forEach((t) => s.add(t)));
  return [...s];
}
function catalogNo(g) {
  const i = games.findIndex((x) => x.id === g.id);
  return i >= 0 ? String(i + 1).padStart(2, '0') : '';
}

/** Match query against card # (01 / 1 / #01), version, id, and bilingual names. */
function matchesSearch(g, q) {
  const raw = String(q || '').trim().toLowerCase();
  if (!raw) return true;
  const stripped = raw.replace(/^#/, '');
  const no = catalogNo(g);                 // "01"
  const noInt = no ? String(parseInt(no, 10)) : '';
  const ver = String(g.version || '').trim().toLowerCase().replace(/^v/i, '');
  const id = String(g.id || '').toLowerCase();
  const nameZh = String(g.name?.zh || '').toLowerCase();
  const nameEn = String(g.name?.en || '').toLowerCase();
  // Card catalog #: exact ("1", "01", "#01") — memorable badge players type.
  if (no) {
    if (raw === `#${no}` || raw === `#${noInt}` || stripped === no || stripped === noInt) return true;
    if (/^\d+$/.test(stripped) && no === stripped.padStart(2, '0')) return true;
  }
  // Version string on the card badge (v0.3.16 / 0.3.16). Pure single-digit queries
  // stay catalog-# only so "1" → #01, not every 1.x semver.
  if (ver) {
    const qVer = stripped.replace(/^v/, '');
    const versionLike = qVer.includes('.') || raw.startsWith('v') || stripped.startsWith('v');
    if (versionLike && (ver === qVer || ver.startsWith(qVer) || ver.includes(qVer) || (`v${ver}`).includes(raw))) return true;
    if (/^\d+$/.test(qVer) && qVer.length >= 2 && ver.includes(qVer)) return true;
  }
  if (id.includes(stripped) || id.includes(raw)) return true;
  if (nameZh.includes(raw) || nameEn.includes(raw) || nameZh.includes(stripped) || nameEn.includes(stripped)) return true;
  return false;
}

function gamesForView() {
  let list = games;
  if (activeTab === 'favs') list = games.filter((g) => isFav(g.id));
  else if (activeTab === 'cats' && activeTag !== 'all') {
    list = games.filter((g) => (g.tags || []).includes(activeTag));
  }
  if (searchQ.trim()) list = list.filter((g) => matchesSearch(g, searchQ));
  return list;
}

// ---------------------------------------------------------------- audio (SynthAudio — lazy on first user gesture)
// Hub BGM starts only on card dwell (not on hub load). Optional games.json bgm/previewAudio
// plays at playbackRate 1.0; otherwise a kit music preset (drive/chill) at normal sequencer rate.
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const hubAudio = new SynthAudio({ music: 'chill', musicTrimDb: -4, sfxTrimDb: -2 });
let audioUnlocked = false, bgmStarted = false;
let hubBgmOn = false;
// Hub BGM (Roy 2026-12-20: 緊湊澎湃) — faster, four-on-the-floor synthwave bed that plays from the first
// gesture and keeps going while browsing (card previews no longer take it over unless the game ships bgm audio).
const HUB_BGM = { bpm: 126, bpmPerLevel: 0, bpmMax: 126, roots: [45, 48, 43, 41], chords: [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 3, 7]], kick: 'four', hats: true, bass: 'eighths', arp: true, pad: 0.02, gain: 0.4, trimDb: 4.6 };
function startHubBgm() {
  if (readMuted() || reduceMotion()) return;
  try { hubAudio.preset = HUB_BGM; hubAudio.startMusic(); hubBgmOn = true; bgmStarted = true; } catch { /* */ }
}
let cardBgmId = null;          // game id owning current card preview BGM
let cardHtmlAudio = null;      // HTMLAudioElement when using file preview
let cardHtmlFade = null;

function unlockAudio() {
  if (audioUnlocked) { hubAudio.init(); return; }
  audioUnlocked = true;
  hubAudio.init();
  try { hubAudio.setMuted(readMuted()); } catch { /* */ }
  startHubBgm(); // hub BGM now owns the bed (card dwell previews keep their video; no preset swap)
}

// ---- sci-fi console SFX for every button (Roy 2026-12-20: 控制太空船聲效) ----
// One delegated pointerdown listener covers every button/tab/link; existing per-handler click() calls were removed.
function uiSfx(kind = 'tap') {
  if (!audioUnlocked || readMuted()) return;
  try {
    const a = hubAudio;
    if (kind === 'tab') {
      a.osc({ type: 'square', f: 300, f2: 170, dur: 0.07, vol: 0.05, lp: 1700 });
      a.osc({ type: 'sine', f: 1280, t: 0.03, dur: 0.09, vol: 0.045 });
      a.noiseHit({ dur: 0.05, vol: 0.02, type: 'bandpass', f: 2200, f2: 700, q: 1.2 });
    } else if (kind === 'primary') {
      a.osc({ type: 'sawtooth', f: 420, f2: 1500, dur: 0.16, vol: 0.06, lp: 5200 });
      a.osc({ type: 'square', f: 2400, t: 0.1, dur: 0.09, vol: 0.04 });
      a.noiseHit({ t: 0.02, dur: 0.12, vol: 0.03, type: 'bandpass', f: 1400, f2: 5200, q: 1.4 });
    } else if (kind === 'back') {
      a.osc({ type: 'triangle', f: 1100, f2: 260, dur: 0.14, vol: 0.05 });
      a.noiseHit({ dur: 0.09, vol: 0.025, type: 'bandpass', f: 2400, f2: 700 });
    } else {
      a.osc({ type: 'square', f: 1750, f2: 900, dur: 0.06, vol: 0.05, lp: 6000 });
      a.noiseHit({ t: 0.01, dur: 0.04, vol: 0.025, f: 5200 });
    }
  } catch { /* audio optional */ }
}
document.addEventListener('pointerdown', (e) => {
  const t = e.target;
  const el = t && t.closest ? t.closest('button, a, [role="tab"]') : null;
  if (!el || el.disabled) return;
  if (!audioUnlocked) unlockAudio();
  let kind = 'tap';
  if (el.matches('.tab')) kind = 'tab';
  else if (el.matches('.play-main')) kind = 'primary';
  else if (el.matches('.ghost, .ob-close, .rb-close')) kind = 'back';
  uiSfx(kind);
}, true);

function musicPresetFor(g) {
  const named = String(g?.music || '').toLowerCase();
  if (named === 'drive' || named === 'chill') return named;
  const tags = g?.tags || [];
  if (tags.some((t) => ['action', 'runner', 'shooter', 'survivor', 'fighter', 'arcade'].includes(t))) return 'drive';
  return 'chill';
}

function stopHtmlCardAudio(fadeSec = 0.2) {
  const el = cardHtmlAudio;
  if (!el) return;
  cardHtmlAudio = null;
  if (cardHtmlFade) { try { clearInterval(cardHtmlFade); } catch { /* */ } cardHtmlFade = null; }
  const steps = Math.max(1, Math.round(fadeSec * 20));
  let i = 0;
  const startVol = el.volume;
  cardHtmlFade = setInterval(() => {
    i += 1;
    el.volume = Math.max(0, startVol * (1 - i / steps));
    if (i >= steps) {
      clearInterval(cardHtmlFade); cardHtmlFade = null;
      try { el.pause(); el.removeAttribute('src'); el.load(); } catch { /* */ }
    }
  }, 50);
}

function stopSynthCardBgm(fadeSec = 0.25) {
  if (hubBgmOn) return; // hub BGM owns the bed now
  if (!bgmStarted) return;
  try { hubAudio.stopMusic(fadeSec); } catch { /* */ }
  bgmStarted = false;
}

function stopCardBgm(fadeSec = 0.25) {
  cardBgmId = null;
  stopHtmlCardAudio(fadeSec);
  stopSynthCardBgm(fadeSec);
}

function startCardBgm(g) {
  if (!g || readMuted() || reduceMotion()) return;
  unlockAudio();
  if (hubAudio.muted || readMuted()) return;
  const id = g.id;
  if (cardBgmId === id && (cardHtmlAudio || bgmStarted)) return;
  // switch cards: stop previous, then play
  stopCardBgm(0.18);
  cardBgmId = id;
  const url = String(g.bgm || g.previewAudio || '').trim();
  if (url) {
    try {
      const el = new Audio(url);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      try { el.playbackRate = 1; } catch { /* */ }
      cardHtmlAudio = el;
      const p = el.play();
      if (p && p.catch) p.catch(() => { if (cardHtmlAudio === el) { cardHtmlAudio = null; cardBgmId = null; } });
      // fade in ~0.25s at normal rate (never chipmunk / accelerated)
      let i = 0;
      const steps = 8;
      cardHtmlFade = setInterval(() => {
        i += 1;
        if (cardHtmlAudio !== el) { clearInterval(cardHtmlFade); cardHtmlFade = null; return; }
        el.volume = Math.min(0.85, i / steps * 0.85);
        try { el.playbackRate = 1; } catch { /* */ }
        if (i >= steps) { clearInterval(cardHtmlFade); cardHtmlFade = null; }
      }, 40);
    } catch {
      cardBgmId = null;
    }
    return;
  }
  // No file clip for this game — keep the hub BGM bed going (no per-card preset swap).
  cardBgmId = null;
  if (!hubBgmOn) startHubBgm();
}

function applyMute(muted) {
  writeMuted(!!muted);
  try { hubAudio.setMuted(!!muted); } catch { /* */ }
  if (muted) stopCardBgm(0.15);
  else if (audioUnlocked) startHubBgm();
  syncMuteBtn();
}
function syncMuteBtn() {
  const b = $('btn-mute'); if (!b) return;
  const muted = readMuted();
  b.setAttribute('aria-pressed', muted ? 'true' : 'false');
  b.textContent = muted ? t('settings.muteOn') : t('settings.muteOff');
}
const PRESS_FX_MS = 180;
const LAUNCH_FX_MS = 900; // hub→game portal; Play only (not demo/howto)

function pressFx(el) {
  if (!el || reduceMotion()) return 0;
  el.classList.remove('btn-press');
  void el.offsetWidth;
  el.classList.add('btn-press');
  return PRESS_FX_MS;
}

function ensureLaunchFx() {
  let root = document.getElementById('launch-fx');
  if (root) return root;
  root = document.createElement('div');
  root.id = 'launch-fx';
  root.className = 'launch-fx';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = '<div class="launch-fx-wipe"></div><div class="launch-fx-scan"></div><div class="launch-fx-ring"></div><div class="launch-fx-label">LINK</div>';
  document.body.appendChild(root);
  return root;
}

function runLaunchFx(done) {
  if (reduceMotion()) { try { done(); } catch (e) { console.warn(e); } return; }
  const root = ensureLaunchFx();
  root.classList.remove('is-on');
  void root.offsetWidth;
  root.classList.add('is-on');
  root.setAttribute('aria-hidden', 'false');
  setTimeout(() => {
    try { done(); } catch (e) { console.warn(e); }
  }, LAUNCH_FX_MS);
}

function withConfirmThen(fn, btn) {
  unlockAudio();
  try { hubAudio.confirm(); hubAudio.whoosh(0.04); } catch { /* audio optional */ }
  const delay = pressFx(btn);
  const go = () => { try { fn(); } catch (e) { console.warn(e); } };
  setTimeout(go, delay);
}
['pointerdown', 'keydown', 'touchstart'].forEach((ev) => {
  document.addEventListener(ev, () => unlockAudio(), { once: true, passive: true });
});

// ---------------------------------------------------------------- modal helpers
function openSheet(html, { small = false, layer = 'modal' } = {}) {
  let m = $(layer);
  if (!m) { m = document.createElement('div'); m.id = layer; m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.style.zIndex = 25; m.innerHTML = '<div class="sheet"></div>'; document.body.appendChild(m); }
  const sheet = m.querySelector('.sheet'); sheet.className = 'sheet' + (small ? ' small' : ''); sheet.innerHTML = html;
  m.classList.remove('hidden'); document.body.classList.add('modal-open');
  m.onclick = (e) => { if (e.target === m) closeSheet(layer); };
  return sheet;
}
function closeSheet(layer = 'modal') {
  const m = $(layer); if (m) m.classList.add('hidden');
  if (![...document.querySelectorAll('.modal')].some((x) => !x.classList.contains('hidden'))) document.body.classList.remove('modal-open');
}
let toastT = 0;
function toast(msg, ms = 2400) { const el = $('toast'); el.textContent = msg; el.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), ms); }

function openHowto(g) {
  const body = (g.howto && g.howto[L()]) || '';
  if (!body) { toast(t('howto')); return; }
  const items = String(body).split(/\n+/).map((line) => line.trim()).filter(Boolean)
    .map((line) => `<li>${esc(line.replace(/^[•\-\*]\s*/, ''))}</li>`).join('');
  const s = openSheet(`<h2>${esc(t('howtoTitle', { name: g.name[L()] }))}</h2>
    <ul class="howto-list">${items}</ul>
    <div class="row"><button class="ghost" id="howto-close">${esc(t('close'))}</button>
    <button id="howto-play">${esc(t('play'))}</button></div>`);
  $('modal').dataset.kind = 'howto';
  s.querySelector('#howto-close').onclick = () => closeSheet();
  s.querySelector('#howto-play').onclick = (ev) => {
    const btn = ev.currentTarget;
    closeSheet();
    withConfirmThen(() => onPlay(g.id), btn);
  };
}

// Global ranking popup (per card): top 20 scrollable + your own row pinned at the bottom.
async function openBoard(g) {
  const s = openSheet(`<div class="rb">
    <div class="rb-kicker">GLOBAL RANK</div>
    <h2>${esc(t('rank.title', { name: g.name[L()] }))}</h2>
    <p class="rb-sub">${esc(t('rank.sub'))}</p>
    <div class="rb-badge hidden" id="rb-badge"></div>
    <div class="rb-list" id="rb-list"><div class="rb-empty">…</div></div>
    <div class="rb-me" id="rb-me"></div>
    <div class="row"><button class="ghost rb-close" id="rb-close">${esc(t('close'))}</button></div>
  </div>`, { small: true });
  s.querySelector('#rb-close').onclick = () => closeSheet();
  let data;
  try { data = await fetchBoard(g.id); } catch { data = { demo: true, rows: [], me: null }; }
  const list = document.getElementById('rb-list'); const me = document.getElementById('rb-me'); const badge = document.getElementById('rb-badge');
  if (!list || !me) return;
  if (data.demo && badge) { badge.textContent = t('rank.demo'); badge.classList.remove('hidden'); }
  if (!data.rows.length) {
    list.innerHTML = `<div class="rb-empty">${esc(t('rank.empty'))}</div>`;
    me.innerHTML = `<span class="rb-me-k">${esc(t('rank.you'))}</span><span class="rb-me-n">${esc(readDisplayName() || '—')}</span><span class="rb-me-v">${esc(t('rank.unranked'))}</span>`;
    return;
  }
  list.innerHTML = data.rows.map((r) => `<div class="rb-row${r.rank <= 3 ? ' r' + r.rank : ''}${data.me && data.me.rank === r.rank ? ' is-me' : ''}">
      <span class="rb-n">${r.rank}</span>
      <span class="rb-name">${esc(r.name)}</span>
      <span class="rb-val"><b>${Number(r.score).toLocaleString('en-US')}</b><em>${esc(t('rank.lv', { n: r.level }))}</em></span>
    </div>`).join('');
  if (data.me) {
    me.innerHTML = `<span class="rb-me-k">${esc(t('rank.youRank', { n: data.me.rank }))}</span>
      <span class="rb-me-n">${esc(readDisplayName() || data.me.name || '')}</span>
      <span class="rb-me-v">${esc(t('rank.youScore', { score: Number(data.me.score).toLocaleString('en-US'), lv: data.me.level }))}</span>`;
  } else {
    me.innerHTML = `<span class="rb-me-k">${esc(t('rank.you'))}</span><span class="rb-me-v">${esc(t('rank.unranked'))}</span>`;
  }
}

function launch(g) {
  const url = g.url + (g.url.includes('?') ? '&' : '?') + ent.launchParams(g.id);
  window.__hub.lastLaunch = { id: g.id, url };
  showGameLoading({ hold: 420, onLeave: () => { location.href = url; } });
}
function onPlay(id) {
  const g = games.find((x) => x.id === id); if (!g) return;
  if (inserting) return;
  inserting = true;
  unlockAudio();
  const before = coins.balance();
  const paid = coins.spend(id);
  if (!paid.ok) {
    inserting = false;
    try { hubAudio.denied(); } catch {}
    toast(t('coins.short', { n: priceOf(id) })); paintCoins(); return;
  }
  coinSfx();
  const chip = $('coin-chip'); if (chip) chip.classList.add('is-inserting');
  const n = $('coin-n');
  const dur = 380, t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    if (n) n.textContent = String(Math.round(before + (paid.coins - before) * k));
    if (k < 1) requestAnimationFrame(step);
    else setTimeout(() => {
      if (chip) chip.classList.remove('is-inserting');
      paintCoins(); inserting = false; launch(g);
    }, 140);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- coins + daily tasks
const COIN_SVG = '<svg class="coin-ico" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1"/><path d="M8 6.2v3.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
/** Arcade "coin drop" — metallic clink + low thunk (no emoji, no assets). */
function coinSfx() {
  try {
    hubAudio.osc({ type: 'triangle', f: 190, f2: 90, dur: 0.12, vol: 0.10 });
    hubAudio.osc({ type: 'square', f: 1180, f2: 1560, t: 0.02, dur: 0.07, vol: 0.07, lp: 6500 });
    hubAudio.osc({ type: 'sine', f: 2350, t: 0.06, dur: 0.18, vol: 0.05 });
    hubAudio.noiseHit({ t: 0.02, dur: 0.05, vol: 0.05, f: 6200 });
  } catch { /* audio blocked until first gesture */ }
}

function paintWallet(value) {
  const n = $('coin-n'); if (n) n.textContent = String(value ?? coins.balance());
}
function paintCoins() {
  paintWallet();
  const row = $('daily-tasks'); if (!row) return;
  const st = coins.state;
  const items = [
    { key: 'play3', done: st.plays >= 3, prog: `${Math.min(st.plays, 3)}/3` },
    { key: 'daily', done: !!st.dailyDone, prog: st.dailyDone ? '1/1' : '0/1' },
    { key: 'ad1', done: !!st.adWatched, prog: st.adWatched ? '1/1' : '0/1' },
  ];
  row.innerHTML = `<div class="tasks-h">${esc(t('tasks.title'))}</div>` + items.map(({ key, done, prog }) => {
    const T = TASKS[key];
    const claimed = st.claimed[key] === st.day;
    const right = claimed ? `<span class="tk-done">${esc(t('tasks.claimed'))}</span>`
      : done ? `<button type="button" class="tk-claim" data-claim="${key}">${esc(t('tasks.claim', { n: T.reward }))}</button>`
      : `<span class="tk-prog">${esc(prog)}</span>`;
    return `<div class="task${done ? ' is-done' : ''}"><span class="tk-name">${esc(t('tasks.' + key))}</span>${right}</div>`;
  }).join('')
  + `<div class="task ad-task"><span class="tk-name">${esc(t('coins.label'))}</span>`
  + `<button type="button" class="tk-ad" id="btn-ad-coins">${esc(t('tasks.watchAd', { n: AD_COINS }))}</button></div>`
  + `<div class="tasks-h week-h">${esc(t('tasks.week'))}</div>`
  + Object.keys(WEEK_TASKS).map((key) => {
    const T = WEEK_TASKS[key];
    const done = coins.weekDone(key);
    const claimed = st.wClaimed[key] === st.week;
    const right = claimed ? `<span class="tk-done">${esc(t('tasks.claimed'))}</span>`
      : done ? `<button type="button" class="tk-claim" data-claim-week="${key}">${esc(t('tasks.claim', { n: T.reward }))}</button>`
      : `<span class="tk-prog">${coins.weekProgress(key)}/${T.target}</span>`;
    return `<div class="task${done ? ' is-done' : ''}"><span class="tk-name">${esc(t('tasks.' + key))}</span>${right}</div>`;
  }).join('');
  row.querySelectorAll('[data-claim-week]').forEach((b) => {
    b.onclick = () => { const r = coins.claimWeek(b.dataset.claimWeek); if (r.ok) { toast(t('coins.got', { n: r.gained })); paintCoins(); } };
  });
  row.querySelectorAll('[data-claim]').forEach((b) => {
    b.onclick = () => { const r = coins.claim(b.dataset.claim); if (r.ok) { toast(t('coins.got', { n: r.gained })); paintCoins(); } };
  });
  const ad = $('btn-ad-coins');
  if (ad) ad.onclick = () => {
    const r = coins.adReward();
    if (!r.ok) { toast(t('coins.short', { n: 0 })); return; }
    toast(t('coins.got', { n: r.gained })); paintCoins();
  };
}

// ---------------------------------------------------------------- list

// 10x10 pixel-art glyphs for category tiles ('#' = bright, '+' = dim, '.' = empty)
const PIXEL_ICONS = {
  arcade: [
    '..........','....#.....','...###....','....#.....','....#.....',
    '....#.....','..#####...','..#...#...','..#####...','..........'],
  action: [
    '.....++...','....##....','...##.....','..#####...','.....##...',
    '....##....','...##.....','..##......','.#........','..........'],
  puzzle: [
    '..####....','..#..#....','####..####','#..#..#..#','#..#..#..#',
    '####..####','..#..#....','..####....','..........','..........'],
  pet: [
    '..#....#..','.##....##.','.#......#.','.#.#..#.#.','.#......#.',
    '.#..##..#.','..#....#..','...####...','..........','..........'],
  casual: [
    '..######..','..#....#..','..#.##.#..','..#....#..','..#.##.#..',
    '..#....#..','..######..','..........','..........','..........'],
  memory: [
    '.###..###.','.#.#..#.#.','.#.#..#.#.','.###..###.','..........',
    '.###..###.','.#.#..#.#.','.#.#..#.#.','.###..###.','..........'],
  mini: [
    '..####....','..#..#....','..####....','..........','..####....',
    '..#..#....','..####....','..........','..........','..........'],
  runner: [
    '.......##.','......##..','.....##...','..#######.','.....##...',
    '....##....','...##.....','..##......','.#........','..........'],
  shooter: [
    '....##....','....##....','..######..','..##..##..','###....###',
    '###....###','..##..##..','..######..','....##....','....##....'],
  board: [
    '##########','#........#','#.##..#..#','#.##..#..#','#........#',
    '#..#..##.#','#..#..##.#','#........#','##########','..........'],
  strategy: [
    '..#.......','..#######.','..#.....#.','..#.....#.','..#.......',
    '..#.......','..#.......','..#.......','..#.......','..........'],
  tower: [
    '...####...','...#..#...','.########.','.#......#.','.####..##.',
    '.#......#.','.########.','.#......#.','.########.','..........'],
  survivor: [
    '..........','..##..##..','.####.###.','.########.','.########.',
    '..######..','...####...','....##....','..........','..........'],
  fighter: [
    '..######..','.##.##.##.','.##.##.##.','.########.','..######..',
    '...####...','...####...','..##..##..','..........','..........'],
};
const PIXEL_COLORS = {
  arcade: '#00e5ff', action: '#ff2bd6', puzzle: '#ffd75a', pet: '#8ff6dd',
  casual: '#b48cff', memory: '#ff7ab8', mini: '#7cf0ff', runner: '#ffa24a',
  shooter: '#9dff6b', board: '#c9d6ff', strategy: '#ffe066', tower: '#7ad0ff',
  survivor: '#ff6b81', fighter: '#ffb347',
};
const PIXEL_FALLBACK = PIXEL_ICONS.mini;
function pixelIcon(tag) {
  const rows = PIXEL_ICONS[tag] || PIXEL_FALLBACK;
  let rects = '';
  rows.forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (c === '.') return;
      rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="currentColor"${c === '+' ? ' opacity=".45"' : ''}/>`;
    });
  });
  const color = PIXEL_COLORS[tag] || '#8ff6dd';
  return `<svg class="ct-ico" viewBox="0 0 10 10" aria-hidden="true" focusable="false" style="color:${color}">${rects}</svg>`;
}

function shelfHead(label) {
  const h = document.createElement('h3');
  h.className = 'shelf-h';
  h.textContent = label;
  return h;
}

function renderCatTiles() {
  const list = $('list');
  list.appendChild(shelfHead(t('cat.pick')));
  const wrap = document.createElement('div');
  wrap.className = 'cat-tiles';
  for (const tag of allTags()) {
    const n = games.filter((g) => (g.tags || []).includes(tag)).length;
    if (!n) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cat-tile';
    b.dataset.tag = tag;
    b.innerHTML = `<span class="ct-n">${n}</span>${pixelIcon(tag)}<span class="ct-name">${esc(t('tag.' + tag))}</span>`;
    b.onclick = () => { activeTag = tag; render(); };
    wrap.appendChild(b);
  }
  list.appendChild(wrap);
}

function renderCatBar() {
  const bar = $('cat-bar'); if (!bar) return;
  const show = activeTab === 'cats' && activeTag !== 'all';
  bar.classList.toggle('hidden', !show);
  if (!show) return;
  const tags = ['all', ...allTags()];
  bar.innerHTML = `<button type="button" class="cat-chip back" data-tag="all">← ${esc(t('cat.all'))}</button>` + tags.filter((x) => x !== 'all').map((tag) => {
    const label = tag === 'all' ? t('cat.all') : t('tag.' + tag);
    const on = activeTag === tag ? ' active' : '';
    return `<button type="button" class="cat-chip${on}" data-tag="${esc(tag)}">${esc(label)}</button>`;
  }).join('');
  bar.querySelectorAll('[data-tag]').forEach((b) => {
    b.onclick = () => { activeTag = b.dataset.tag; render(); };
  });
}

function renderProfile() {
  paintCoins();
  try { i18n.apply($('view-profile') || document); } catch { /* */ }
}

function renderSettings() {
  syncMuteBtn();
  const nameEl = $('profile-name');
  if (nameEl && document.activeElement !== nameEl) {
    nameEl.value = readDisplayName();
    nameEl.placeholder = t('settings.namePlaceholder');
  }
  try { i18n.apply($('view-settings') || document); } catch { /* */ }
  const meta = $('about-meta');
  if (meta) {
    const updated = window.__hub?.catalogUpdated || '—';
    meta.textContent = t('about.meta', { hub: 'v' + HUB_VERSION, updated });
  }
}

function setTab(tab) {
  if (!['browse', 'cats', 'favs', 'settings', 'profile'].includes(tab)) tab = 'browse';
  activeTab = tab;
  if (tab !== 'cats') activeTag = 'all';
  document.querySelectorAll('#tabbar .tab').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const home = $('view-home');
  const settings = $('view-settings');
  const profile = $('view-profile');
  const isSettings = tab === 'settings';
  const isProfile = tab === 'profile';
  if (home) home.classList.toggle('hidden', isSettings || isProfile);
  if (settings) settings.classList.toggle('hidden', !isSettings);
  if (profile) profile.classList.toggle('hidden', !isProfile);
  const header = $('hub-header');
  if (header) header.classList.toggle('hub-compact', tab === 'cats' || tab === 'favs' || tab === 'settings' || tab === 'profile');
  if (isSettings) renderSettings();
  else if (isProfile) renderProfile();
  else render();
}

function render() {
  document.title = t('doc.title');
  syncSearchChrome();
  if (activeTab === 'settings') { renderSettings(); return; }
  if (activeTab === 'profile') { renderProfile(); return; }
  if (!games.length || !ent) return;
  renderCatBar();
  const list = $('list'); stopActivePreview();
  list.innerHTML = '';
  const visible = gamesForView();
  const empty = $('empty-state');
  if (!visible.length) {
    if (empty) {
      empty.classList.remove('hidden');
      empty.textContent = searchQ.trim()
        ? t('search.empty')
        : (activeTab === 'favs' ? t('fav.empty') : t('cats.empty'));
    }
    setupTouchCenterPreview(list);
    devMeta();
    return;
  }
  if (empty) empty.classList.add('hidden');
  const O = L() === 'zh' ? 'en' : 'zh';
  // Keep original catalog index for ranking polish (featured order from games.json)
  const indexOf = new Map(games.map((g, i) => [g.id, i]));
  const renderCard = (g) => {
    const i = indexOf.get(g.id) ?? 0;
    const access = true;   // every game is free (no tiers, no trials)
    const state = '';
    const wipPill = g.status === 'wip' ? `<span class="state wip">${esc(t('status.wip'))}</span>` : '';
    const featPill = g.featured ? `<span class="state featured">${esc(t('featured'))}</span>` : '';
    const alt = g.thumbAlt?.[L()] || t('thumbAlt', { name: g.name[L()] });
    const preview = g.preview ? `<video muted loop playsinline preload="none" poster="${esc(g.thumb || '')}" aria-hidden="true"><source src="${esc(g.preview)}" type="video/webm">${g.previewMp4 ? `<source src="${esc(g.previewMp4)}" type="video/mp4">` : ''}</video>` : '';
    const favOn = isFav(g.id);
    const favBtn = `<button type="button" class="fav-btn${favOn ? ' on' : ''}" data-fav="${esc(g.id)}" aria-pressed="${favOn ? 'true' : 'false'}" aria-label="${esc(favOn ? t('fav.remove') : t('fav.add'))}">★</button>`;
    const verRaw = String(g.version || '').trim().replace(/^v/i, '');
    const verLabel = verRaw ? `v${verRaw}` : '';
    const verPill = verLabel
      ? `<span class="badge ver" title="${esc(verLabel)}">${esc(verLabel)}</span>`
      : '';
    // Subtle UPDATED cue only when game.updated is within ~14 days of catalog.updated (no fake urgency).
    const catUpdated = String(window.__hub?.catalogUpdated || '').slice(0, 10);
    const gUpdated = String(g.updated || '').slice(0, 10);
    let freshPill = '';
    if (verPill && catUpdated && gUpdated && /^\d{4}-\d{2}-\d{2}$/.test(catUpdated) && /^\d{4}-\d{2}-\d{2}$/.test(gUpdated)) {
      const catMs = Date.parse(catUpdated + 'T00:00:00Z');
      const gMs = Date.parse(gUpdated + 'T00:00:00Z');
      if (Number.isFinite(catMs) && Number.isFinite(gMs)) {
        const days = Math.abs(catMs - gMs) / 86400000;
        if (days <= 14) freshPill = `<span class="badge ver-fresh">${esc(t('version.updated'))}</span>`;
      }
    }
    const verOv = (verPill || freshPill)
      ? `<div class="ov ov-br" aria-label="${esc(verLabel || t('version.updated'))}">${verPill}${freshPill}</div>`
      : '';
    // Always keep the 16:9 thumb slot; missing thumb falls back to gradient (never omit the figure).
    const thumb = `<figure class="thumb${g.preview ? ' has-preview' : ''}${g.thumb ? '' : ' no-img'}">${g.thumb ? `<img src="${esc(g.thumb)}" alt="${esc(alt)}" loading="lazy" decoding="async" width="640" height="360">` : ''}${preview}
      <div class="ov ov-tl">${state}${featPill}${wipPill}</div>
      ${verOv}${favBtn}</figure>`;
    const btn = `<button class="play-main" data-play="${esc(g.id)}"><span class="pc-cost">${COIN_SVG}<b>${priceOf(g.id)}</b></span><span class="pc-go">${esc(t('startNow'))}</span></button>`;
    const howtoBtn = g.howto
      ? `<button type="button" class="howto" data-howto="${esc(g.id)}">${esc(t('howto'))}</button>`
      : '';
    const demoBtn = g.demo
      ? `<button type="button" class="demo" data-demo="${esc(g.demo)}">${esc(t('demo'))}</button>`
      : '';
    const rankBtn = `<button type="button" class="howto rank-btn" data-rank="${esc(g.id)}">${esc(t('rank.btn'))}</button>`;
    // One action row: Start/Play leftmost, then smaller 教學／示範 to its right (wraps on narrow phones).
    const el = document.createElement('article');
    el.className = `card${g.status === 'wip' ? ' wip' : ''}${g.featured ? ' featured' : ''}${g.productSplit ? ' standalone' : ''}${favOn ? ' is-fav' : ''}`; el.dataset.game = g.id;
    el.tabIndex = 0; el.setAttribute('role', 'group'); el.setAttribute('aria-label', g.name[L()]);
    const no = String(i + 1).padStart(2, '0');
    el.dataset.no = no;
    el.innerHTML = `${thumb}<div class="body"><div class="idx" title="#${esc(no)}" aria-label="#${esc(no)}">#${esc(no)}</div>
      <div class="name">${softBreak(g.name[L()])}</div><div class="alt">${softBreak(g.name[O])}</div>
      <div class="genre">${softBreak(g.genre?.[L()])}</div>
      ${g.stage ? `<div class="stage">${esc(t('stage'))}: ${softBreak(g.stage[L()])}</div>` : ''}
      <div class="links links-pri">${btn}${howtoBtn}${demoBtn}${rankBtn}</div></div>`;
    list.appendChild(el);
    wirePreview(el, g);
  };
  if (activeTab === 'cats' && activeTag === 'all') {
    renderCatTiles();
    setupTouchCenterPreview(list);
    return;
  }
  // Browse tab: one flat grid — no shelf headings (Roy 2026-12-20). Featured games stay first and keep
  // their in-card 精選 badge; the rest follow in catalog order.
  if (activeTab === 'browse') {
    const feat = visible.filter((g) => g.featured);
    const rest = visible.filter((g) => !g.featured);
    [...feat, ...rest].forEach(renderCard);
  } else {
    visible.forEach(renderCard);
  }
  setupTouchCenterPreview(list);
  list.querySelectorAll('[data-play]').forEach((b) => { b.onclick = () => withConfirmThen(() => onPlay(b.dataset.play), b); });
  list.querySelectorAll('[data-fav]').forEach((b) => {
    b.onclick = (ev) => {
      ev.stopPropagation();
      unlockAudio();
      pressFx(b);
      toggleFav(b.dataset.fav);
      render();
    };
  });
  list.querySelectorAll('[data-howto]').forEach((b) => {
    b.onclick = (ev) => {
      ev.stopPropagation();
      unlockAudio();
      pressFx(b);
      const g = games.find((x) => x.id === b.dataset.howto);
      if (g) openHowto(g);
    };
  });
  list.querySelectorAll('[data-rank]').forEach((b) => {
    b.onclick = (ev) => {
      ev.stopPropagation();
      unlockAudio();
      pressFx(b);
      const g = games.find((x) => x.id === b.dataset.rank);
      if (g) openBoard(g);
    };
  });
  // Demo: same shared launch transition, then navigate.
  list.querySelectorAll('[data-demo]').forEach((b) => {
    b.onclick = (ev) => {
      ev.stopPropagation();
      unlockAudio();
      const url = b.dataset.demo;
      if (!url) return;
      if (NO_NAV) { toast(t('demo')); return; }
      showGameLoading({ hold: 700, onLeave: () => { location.href = url; } });
    };
  });
  devMeta();
}

// Preview playback: desktop hover/focus-within; touch/coarse tap keeps one "active" card playing.
// Optional: on coarse pointers, the card nearest viewport center also becomes active (IntersectionObserver).
// Respects prefers-reduced-motion (no video autoplay).
const coarsePointer = () => typeof matchMedia === 'function'
  && (matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches);
// Phones: do not autoplay a preview on first paint (that downloaded ~630 KB before
// the user did anything). Center-card previews only start after a real gesture.
let interactionSeen = false;
['pointerdown', 'touchstart', 'wheel', 'keydown', 'scroll'].forEach((ev) => {
  try { window.addEventListener(ev, () => { interactionSeen = true; }, { once: true, passive: true }); } catch { /* */ }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopActivePreview(); }
  else { interactionSeen = false; } // returning to the tab must not resume silently
});
window.addEventListener('pagehide', () => stopActivePreview());
let activePreviewCard = null;
let stickyPreview = false; // set by touch/coarse activate; cleared on mouse leave or re-render
const previewCtl = new WeakMap(); // card → { play, stop, activate }
let previewIO = null;

function stopActivePreview() {
  if (!activePreviewCard) {
    stopCardBgm(0.2);
    return;
  }
  const ctl = previewCtl.get(activePreviewCard);
  activePreviewCard = null;
  stickyPreview = false;
  if (ctl) ctl.stop();
  else stopCardBgm(0.2);
}

function wirePreview(card, game) {
  const fig = card.querySelector('.thumb');
  const hasVideo = !!(fig && fig.classList.contains('has-preview') && fig.querySelector('video'));
  const vid = hasVideo ? fig.querySelector('video') : null;
  // Preview sources are kept in the DOM (preload=none) but the decoded buffer is
  // dropped ~2s after the card stops being previewed, so long browsing on Android
  // does not pin dozens of seconds of decoded video in memory.
  const sources = vid ? [...vid.querySelectorAll('source')] : [];
  const savedSrc = sources.map((s) => s.getAttribute('src'));
  let playing = false, releaseT = 0, detached = false;
  const detach = () => {
    if (!vid || playing || detached) return;
    try { if (!vid.buffered || !vid.buffered.length) return; } catch { return; }
    try { vid.pause(); } catch { /* */ }
    sources.forEach((s) => s.removeAttribute('src'));
    detached = true;
    try { vid.load(); } catch { /* */ } // free buffer, poster stays visible
  };
  const attach = () => {
    if (!vid || !detached) return;
    sources.forEach((s, i) => { if (savedSrc[i]) s.setAttribute('src', savedSrc[i]); });
    detached = false;
    try { vid.load(); } catch { /* */ }
  };
  const playVideo = () => {
    if (!vid || reduceMotion() || playing) return;
    clearTimeout(releaseT);
    attach();
    playing = true; fig.classList.add('playing');
    try { vid.playbackRate = 1; } catch { /* older browsers */ }
    const p = vid.play(); if (p && p.catch) p.catch(() => { fig.classList.remove('playing'); playing = false; });
  };
  const stopVideo = () => {
    if (!vid) return;
    clearTimeout(releaseT);
    const wasOn = playing || fig.classList.contains('playing');
    playing = false; fig.classList.remove('playing');
    if (wasOn) { try { vid.pause(); vid.currentTime = 0; } catch { /* */ } }
    releaseT = setTimeout(detach, 2000);
  };
  const play = () => {
    playVideo();
    startCardBgm(game);
    card.classList.add('is-previewing');
  };
  const stop = () => {
    stopVideo();
    if (cardBgmId === game?.id) stopCardBgm(0.22);
    card.classList.remove('is-previewing');
  };
  const activate = () => {
    if (reduceMotion() && !game) return;
    if (activePreviewCard && activePreviewCard !== card) {
      const prev = previewCtl.get(activePreviewCard);
      if (prev) prev.stop();
    }
    activePreviewCard = card;
    stickyPreview = true;
    play();
  };
  previewCtl.set(card, { play, stop, activate });

  // Desktop / fine pointer: hover plays, leave pauses.
  card.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch') return;
    play();
  });
  card.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return;
    if (activePreviewCard === card) { activePreviewCard = null; stickyPreview = false; }
    stop();
  });
  card.addEventListener('focusin', play);
  card.addEventListener('focusout', (e) => {
    if (card.contains(e.relatedTarget)) return;
    if (activePreviewCard === card && stickyPreview) return;
    stop();
  });

  // Phones / coarse pointer: tap/press sets this card as the active preview (video + BGM).
  // Does not steal the Play button — buttons stopPropagation via their own handlers.
  card.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' && !coarsePointer()) return;
    if (e.target.closest('button, a')) return;
    activate();
  }, { passive: true });
}

function setupTouchCenterPreview(list) {
  if (previewIO) { try { previewIO.disconnect(); } catch { /* */ } previewIO = null; }
  if (!list || reduceMotion() || !coarsePointer() || typeof IntersectionObserver !== 'function') return;
  const cards = [...list.querySelectorAll('.card')].filter((c) => previewCtl.has(c));
  if (!cards.length) return;
  let centerT = 0;
  const pickCenterNow = () => {
    const mid = window.innerHeight / 2;
    const bandTop = window.innerHeight * 0.18;
    const bandBot = window.innerHeight * 0.82;
    let best = null, bestDist = Infinity;
    for (const card of cards) {
      if (!card.isConnected) continue;
      const r = card.getBoundingClientRect();
      const cy = (r.top + r.bottom) / 2;
      if (cy < bandTop || cy > bandBot) continue;
      // Require a meaningful visible slice so off-screen cards stay quiet.
      const visible = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
      if (visible < r.height * 0.45) continue;
      const dist = Math.abs(cy - mid);
      if (dist < bestDist) { bestDist = dist; best = card; }
    }
    if (!best) return;
    const ctl = previewCtl.get(best);
    if (ctl) ctl.activate();
  };
  const pickCenter = () => {
    if (!interactionSeen || document.hidden) return;
    clearTimeout(centerT);
    centerT = setTimeout(pickCenterNow, 160);
  };
  previewIO = new IntersectionObserver(() => { pickCenter(); }, {
    threshold: [0.4, 0.55, 0.7, 0.85],
  });
  cards.forEach((c) => previewIO.observe(c));
}

// ---------------------------------------------------------------- hidden DEV panel (stub only)
let chipTaps = 0, chipT = 0;
function devMeta() { const m = $('dev-meta'); if (m) m.textContent = 'ads=rewarded-only · all games free'; }
function showDev() { $('dev').classList.remove('hidden'); devMeta(); }
$('tier-chip')?.addEventListener('click', () => {
  clearTimeout(chipT); chipT = setTimeout(() => { chipTaps = 0; }, 1500);
  if (++chipTaps >= 7) { chipTaps = 0; showDev(); }
});
$('dev-close').onclick = () => $('dev').classList.add('hidden');
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if ($('modal2') && !$('modal2').classList.contains('hidden')) return; closeSheet(); } });

// sticky bottom tabs
function syncSearchChrome() {
  const input = $('game-search');
  const clear = $('game-search-clear');
  if (input) {
    if (document.activeElement !== input) input.value = searchQ;
    input.placeholder = t('search.placeholder');
    const lab = document.querySelector('label[for="game-search"]');
    if (lab) lab.textContent = t('search.label');
  }
  if (clear) {
    clear.classList.toggle('hidden', !searchQ.trim());
    clear.setAttribute('aria-label', t('search.clear'));
  }
}

function wireSearch() {
  const input = $('game-search');
  const clear = $('game-search-clear');
  if (!input || input.dataset.wired === '1') return;
  input.dataset.wired = '1';
  let timer = 0;
  const apply = () => {
    searchQ = input.value || '';
    syncSearchChrome();
    if (activeTab === 'settings' || activeTab === 'profile') return;
    render();
    // keep caret: restore focus if we had it
    if (document.activeElement !== input) {
      try { input.focus({ preventScroll: true }); } catch { try { input.focus(); } catch { /* */ } }
      try {
        const n = input.value.length;
        input.setSelectionRange(n, n);
      } catch { /* */ }
    }
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(apply, 120);
  });
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      input.value = '';
      apply();
    }
  });
  if (clear) {
    clear.addEventListener('click', () => {
      input.value = '';
      apply();
      try { input.focus(); } catch { /* */ }
    });
  }
  syncSearchChrome();
}

wireSearch();

$('tabbar')?.querySelectorAll('[data-tab]').forEach((b) => {
  b.addEventListener('click', () => {
    unlockAudio();
    setTab(b.dataset.tab);
  });
});
$('btn-mute')?.addEventListener('click', () => {
  unlockAudio();
  applyMute(!readMuted());
});
$('btn-save-profile')?.addEventListener('click', () => {
  const v = ($('profile-name')?.value || '').trim().slice(0, 24);
  writeDisplayName(v);
  if ($('profile-name')) $('profile-name').value = v;
  toast(t('settings.nameSaved'));
});
// first-run onboarding events
$('ob-next')?.addEventListener('click', () => { if (obNameCommit()) obStep(2); });
$('ob-name')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (obNameCommit()) obStep(2); } });
$('ob-next2')?.addEventListener('click', () => obStep(3));
$('ob-finish')?.addEventListener('click', () => { if (obNameCommit()) hideOnboard(true); });
$('btn-lang-settings')?.addEventListener('click', () => {
  try { i18n.toggle(); } catch { /* */ }
});
// hydrate mute before first gesture where possible (setMuted applies once audio inits)
try { if (readMuted()) hubAudio.muted = true; } catch { /* */ }
syncMuteBtn();


window.addEventListener('pageshow', () => {
  const back = coins.refundPending();
  if (back) paintCoins();
});

// ---------------------------------------------------------------- boot
// language toggle lives in Settings only (no homepage top-right 中/英)
i18n.onChange(() => {
  const ob = $('onboard');
  if (ob && !ob.classList.contains('hidden')) {
    try { i18n.apply(ob); const nm = $('ob-name'); if (nm) nm.placeholder = t('onboard.namePh'); } catch { /* */ }
  }
  if (activeTab === 'settings') renderSettings();
  else if (activeTab === 'profile') renderProfile();
  else render();
  syncMuteBtn();
});
window.__hub = { get ent() { return ent; }, get games() { return games; }, hubVersion: HUB_VERSION, catalogUpdated: null, onPlay, lastLaunch: null, setTab, get tab() { return activeTab; }, get favs() { return readFavs(); } };
(async () => {
  try {
    const data = await (await fetch('./games.json', { cache: 'no-cache' })).json();
    window.__hub.catalogUpdated = data.updated || null;
    games = data.games.filter((g) => g.status === 'done' || g.status === 'wip');
    ent = createEntitlements({ games });
    ent.onChange(() => render());
    await ent.init();
    render();
    try {
      const dk = 'cyber.data-fuse.daily.v1';
      const rec = JSON.parse(localStorage.getItem(dk) || 'null');
      if (rec && rec.done) coins.markDaily(true);
    } catch { /* ignore */ }
    paintCoins();
    coins.onChange(paintCoins);
    try {
      if (localStorage.getItem(ONBOARD_KEY) !== '1') {
        if (readDisplayName()) localStorage.setItem(ONBOARD_KEY, '1');
        else showOnboard();
      }
    } catch { showOnboard(); }
    if (params.get('dev') === '1') showDev();
  } catch (e) {
    console.warn(e); $('list').innerHTML = `<div class="err">${esc(t('fail'))} · ${esc(e.message)}</div>`;
  }
})();
