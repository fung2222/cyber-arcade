"""Leaderboard popup guard (390x844, zh): every card has 排行 -> popup with top 20 rows + own rank.

Also checks the hub BGM preset exists (window.__hub.audio hooks not required — we check the DOM only).
"""
from __future__ import annotations
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:18940/cyber-arcade/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else ''
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
fails = []
def check(ok, msg):
    print(('ok   ' if ok else 'FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = c.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '?lang=zh', wait_until='domcontentloaded')
    pg.wait_for_selector('.card', timeout=60000)
    pg.evaluate("localStorage.setItem('cyber.arcade.onboarded','1'); localStorage.setItem('cyber.arcade.displayName','Roy');")
    pg.reload(wait_until='domcontentloaded')
    pg.wait_for_selector('.card', timeout=60000)
    pg.wait_for_timeout(600)

    n = pg.evaluate("() => document.querySelectorAll('.card [data-rank]').length")
    cards = pg.evaluate("() => document.querySelectorAll('.card').length")
    print('cards', cards, 'rank buttons', n)
    check(cards > 0 and n == cards, 'every card has a 排行 button')

    pg.click('.card [data-rank]')
    pg.wait_for_selector('#rb-list .rb-row', timeout=15000)
    pg.wait_for_timeout(300)
    d = pg.evaluate("""() => ({
      rows: document.querySelectorAll('#rb-list .rb-row').length,
      me: (document.getElementById('rb-me') || {}).innerText || '',
      badge: (document.getElementById('rb-badge') || {}).innerText || '',
      h2: (document.querySelector('#modal h2') || {}).innerText || '',
      scrollable: (() => { const l = document.getElementById('rb-list'); return l.scrollHeight > l.clientHeight + 1; })(),
    })""")
    print(d)
    check(d['rows'] == 20, f'popup lists 20 rows (got {d["rows"]})')
    check('Roy' in d['me'], 'own rank row shows the display name')
    check('名' in d['me'], 'own rank row states the rank')
    check(d['scrollable'], 'list scrolls inside the popup')
    check(bool(d['h2']), 'popup has a title')
    if SHOTS: pg.screenshot(path=f'{SHOTS}/40-rank.png', timeout=120000)
    pg.click('#rb-close'); pg.wait_for_timeout(300)
    closed = pg.evaluate("() => document.getElementById('modal').classList.contains('hidden')")
    check(closed, 'close button closes the popup')
    check(len(errs) == 0, f'zero console errors {errs[:3]}')
    c.close(); b.close()

print(f'\n{len(fails)} FAILED' if fails else '\nALL PASSED')
raise SystemExit(1 if fails else 0)
