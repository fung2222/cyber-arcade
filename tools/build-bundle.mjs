#!/usr/bin/env node
// Assemble a self-contained www/ bundle (hub + games + one shared cyber-kit).
// Usage:
//   node tools/build-bundle.mjs --out dist/www            # all "done" games
//   node tools/build-bundle.mjs --out dist/www --games data-fuse,cyber-snake
//   node tools/build-bundle.mjs --out dist/www --dry      # plan only, no writes
import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const argv = process.argv.slice(2);
const opt = (name, dflt) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : dflt);
const OUT = opt('--out', join(ROOT, 'dist/www'));
const REPOS = opt('--repos', '/opt/data/github-repos');
const KIT = opt('--kit', join(REPOS, 'cyber-kit'));
const DRY = argv.includes('--dry');
const ONLY = opt('--games', null)?.split(',').map((s) => s.trim()).filter(Boolean);

const HUB_FILES = ['index.html', 'games.json', 'manifest.webmanifest', 'privacy.html', 'css', 'js', 'assets'];
const SKIP = new Set(['.git', 'docs', 'tests', 'tools', 'node_modules', 'shots', 'screenshots', 'dist']);
const SKIP_RE = /\.(md|map|zip|aab|apk)$/i;

const kb = (b) => `${(b / 1024).toFixed(0)}K`;
const mb = (b) => `${(b / 1048576).toFixed(2)}M`;

function size(dir) {
  if (!existsSync(dir)) return 0;
  if (statSync(dir).isFile()) return statSync(dir).size;
  let bytes = 0;
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(join(d, e.name)); continue; }
      if (SKIP_RE.test(e.name)) continue;
      try { bytes += statSync(join(d, e.name)).size; } catch { /* ignore */ }
    }
  };
  if (existsSync(dir)) walk(dir);
  return bytes;
}

function copyTree(src, dst) {
  mkdirSync(dst, { recursive: true });
  for (const e of readdirSync(src, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP.has(e.name)) copyTree(join(src, e.name), join(dst, e.name)); continue; }
    if (SKIP_RE.test(e.name)) continue;
    cpSync(join(src, e.name), join(dst, e.name));
  }
}

const catalogue = JSON.parse(readFileSync(join(ROOT, 'games.json'), 'utf8'));
const isArr = Array.isArray(catalogue);
const games = isArr ? catalogue : catalogue.games;
const picked = games.filter((g) => (ONLY ? ONLY.includes(g.id) : g.status === 'done'));

if (!picked.length) { console.error('no games selected'); process.exit(1); }
for (const g of picked) if (!existsSync(join(REPOS, g.id, 'index.html'))) { console.error(`missing repo for ${g.id}`); process.exit(1); }

const report = { out: OUT, dry: DRY, games: [], sharedKit: 0, hub: 0, totalBefore: 0, totalAfter: 0 };

if (!DRY) { rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true }); }

// hub
for (const f of HUB_FILES) {
  const src = join(ROOT, f);
  if (!existsSync(src)) continue;
  report.hub += size(src);
  if (!DRY) cpSync(src, join(OUT, f), { recursive: true });
}

// one shared kit + three
const kitOut = join(OUT, 'vendor/cyber-kit');
if (!DRY) copyTree(KIT, kitOut);
report.sharedKit = size(kitOut);
const threeOut = join(OUT, 'vendor/three');
if (!DRY) copyTree(join(KIT, 'three'), threeOut);

// games
const rewritten = [];
for (const g of picked) {
  const src = join(REPOS, g.id);
  const dst = join(OUT, 'games', g.id);
  const before = size(src);
  const vendorBefore = size(join(src, 'vendor'));
  if (!DRY) copyTree(src, dst);
  report.totalBefore += before;

  // dedupe: drop the per-game vendor copy, re-point every relative vendor ref
  // at the shared copy (depth-aware: games/<id>/ is 2 levels below the bundle root)
  if (!DRY) {
    rmSync(join(dst, 'vendor'), { recursive: true, force: true });
    const REWRITE_RE = /(?:\.{1,2}\/)+vendor\//g;
    const walk = (dir, depth) => {
      let changed = 0;
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, e.name);
        if (e.isDirectory()) { changed += walk(full, depth + 1); continue; }
        if (!/\.(html|js|mjs|css|json|webmanifest)$/.test(e.name)) continue;
        const txt = readFileSync(full, 'utf8');
        if (!REWRITE_RE.test(txt)) continue;
        REWRITE_RE.lastIndex = 0;
        const prefix = '../'.repeat(depth + 2);
        const out = txt.replace(REWRITE_RE, prefix + 'vendor/');
        if (out !== txt) { writeFileSync(full, out); changed++; }
      }
      return changed;
    };
    const n = walk(dst, 0);
    if (n) rewritten.push(`${g.id} (${n} files)`);
  }
  const after = DRY ? before - vendorBefore : size(dst);
  report.games.push({ id: g.id, before, vendor: vendorBefore, after });
  report.totalAfter += after;
}

// catalogue points at bundled copies
if (!DRY) {
  const outGames = picked.map((g) => ({ ...g, url: `games/${g.id}/`, demo: undefined, bundled: true }));
  const doc = isArr ? outGames : { ...catalogue, games: outGames };
  writeFileSync(join(OUT, 'games.json'), JSON.stringify(doc, null, 2) + '\n');
  writeFileSync(join(OUT, 'bundle-manifest.json'), JSON.stringify({
    built: new Date().toISOString(), games: report.games.map((g) => g.id),
    sharedKitBytes: report.sharedKit, totalBytes: report.totalAfter,
  }, null, 2) + '\n');
}

console.log(`bundle ${DRY ? '(dry run) ' : ''}-> ${OUT}`);
console.log(`hub ${mb(report.hub)}  shared kit ${mb(report.sharedKit)}  games ${mb(report.totalAfter)}  total ${mb(report.totalAfter + report.sharedKit + report.hub)}`);
console.log('id                     before   vendor   after');
for (const g of report.games) console.log(`${g.id.padEnd(22)} ${mb(g.before).padStart(7)} ${mb(g.vendor).padStart(8)} ${mb(g.after).padStart(7)}`);
const saved = report.games.reduce((n, g) => n + (g.vendor - (report.games.length ? 0 : 0)), 0) - report.sharedKit;
console.log(`duplicate kit removed: ${mb(report.games.reduce((n, g) => n + g.vendor, 0) - report.sharedKit)} (kept one shared copy)`);
if (rewritten.length) console.log(`import maps rewritten: ${rewritten.join(', ')}`);
