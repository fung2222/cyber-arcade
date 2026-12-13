#!/usr/bin/env node
// Audit the hub catalogue against the local game repos.
// Usage: node tools/audit-games.mjs [--repos /opt/data/github-repos] [--json]
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const args = process.argv.slice(2);
const REPOS = args.includes('--repos') ? args[args.indexOf('--repos') + 1] : '/opt/data/github-repos';
const AS_JSON = args.includes('--json');

const SKIP_DIRS = new Set(['.git', 'docs', 'tests', 'tools', 'node_modules', 'shots', 'screenshots']);
const SKIP_RE = /\.(md|map|zip|aab|apk)$/i;
const REQUIRED = ['id', 'name', 'genre', 'url', 'thumb', 'status', 'tags', 'howto'];

function weight(dir) {
  let bytes = 0, files = 0;
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(join(d, e.name)); continue; }
      if (SKIP_RE.test(e.name)) continue;
      try { bytes += statSync(join(d, e.name)).size; files++; } catch { /* ignore */ }
    }
  };
  walk(dir);
  return { bytes, files };
}

const kb = (b) => `${(b / 1024).toFixed(0)}K`;
const mb = (b) => `${(b / 1048576).toFixed(1)}M`;

const catalogue = JSON.parse(readFileSync(join(ROOT, 'games.json'), 'utf8'));
const games = Array.isArray(catalogue) ? catalogue : catalogue.games;
const rows = [], errors = [], warnings = [];

for (const g of games) {
  const row = { id: g.id, status: g.status, bytes: 0, files: 0, kit: null, issues: [] };
  for (const f of REQUIRED) if (!g[f]) errors.push(`${g.id}: missing "${f}"`);
  const repo = join(REPOS, g.id);
  if (!existsSync(repo)) {
    row.issues.push('repo not found');
    warnings.push(`${g.id}: repo ${repo} missing (skipped weight)`);
  } else {
    const entry = join(repo, 'index.html');
    if (!existsSync(entry)) errors.push(`${g.id}: index.html missing`);
    else {
      const html = readFileSync(entry, 'utf8');
      if (/<(script|link)[^>]+(src|href)="\//.test(html)) row.issues.push('absolute path in <script>/<link>');
      if (/fonts\.googleapis|cdn\.jsdelivr|unpkg\.com|cdnjs/.test(html)) row.issues.push('remote CDN reference');
      if (row.issues.length) errors.push(`${g.id}: ${row.issues.join(', ')}`);
    }
    const w = weight(repo); row.bytes = w.bytes; row.files = w.files;
    const kv = join(repo, 'vendor/cyber-kit/VERSION');
    if (existsSync(kv)) row.kit = readFileSync(kv, 'utf8').trim();
    const vdir = join(repo, 'vendor');
    if (existsSync(vdir)) row.vendorBytes = weight(vdir).bytes;
  }
  if (g.preview && !existsSync(join(ROOT, g.preview.startsWith('assets/') ? '' : '', g.preview))) row.issues.push('preview file missing');
  if (g.thumb && !existsSync(join(ROOT, g.thumb))) row.issues.push('thumb file missing');
  rows.push(row);
}

rows.sort((a, b) => b.bytes - a.bytes);
const total = rows.reduce((n, r) => n + r.bytes, 0);
const vendor = rows.reduce((n, r) => n + (r.vendorBytes || 0), 0);
const done = rows.filter((r) => r.status === 'done');

if (AS_JSON) {
  console.log(JSON.stringify({ total, vendor, rows, errors, warnings }, null, 1));
} else {
  console.log(`games: ${rows.length} (done ${done.length})   payload: ${mb(total)}   vendor copies: ${mb(vendor)}`);
  console.log('id                     status  size     files  kit');
  for (const r of rows) console.log(`${r.id.padEnd(22)} ${(r.status || '?').padEnd(7)} ${mb(r.bytes).padStart(6)}  ${String(r.files).padStart(5)}  ${r.kit || '-'}${r.issues.length ? '  ! ' + r.issues.join(', ') : ''}`);
  const kits = [...new Set(rows.map((r) => r.kit).filter(Boolean))];
  if (kits.length > 1) warnings.push(`mixed cyber-kit versions: ${kits.join(', ')}`);
  if (warnings.length) { console.log('\nwarnings:'); for (const w of warnings) console.log('  - ' + w); }
  if (errors.length) { console.log('\nerrors:'); for (const e of errors) console.log('  - ' + e); }
  console.log(`\n${errors.length ? 'FAILED' : 'OK'} (${errors.length} errors, ${warnings.length} warnings)`);
}
process.exit(errors.length ? 1 : 0);
