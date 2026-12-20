"""First-run onboarding guard (390x844, zh): name -> what to play -> coins & ranks.

Checks:
  1. fresh device: the onboarding is visible, step 1 (name) is the only step shown
  2. empty name is rejected (toast + stays on step 1)
  3. name -> step 2 -> step 3, each step's text is translated (no raw keys)
  4. finish: onboarding hidden, cyber.arcade.onboarded=1, displayName saved
  5. reload: onboarding does not come back, zero console errors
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
    pg.evaluate('localStorage.clear()')
    pg.reload(wait_until='domcontentloaded')
    pg.wait_for_selector('.card', timeout=60000)
    pg.wait_for_timeout(500)

    st = lambda: pg.evaluate("""() => {
      const ob = document.getElementById('onboard');
      const steps = [...ob.querySelectorAll('.ob-step')].filter(s => !s.classList.contains('hidden')).map(s => s.dataset.ob);
      return { open: !ob.classList.contains('hidden'), disp: getComputedStyle(ob).display, steps,
               title: (ob.querySelector('.ob-step:not(.hidden) .ob-title') || {}).textContent || '',
               text: (ob.querySelector('.ob-step:not(.hidden)') || {}).innerText || '' };
    }""")
    s1 = st()
    print('fresh:', s1['open'], s1['steps'], repr(s1['title']))
    check(s1['open'] and s1['disp'] != 'none' and s1['steps'] == ['1'], 'fresh device shows step 1 (name) — visible (computed display)')
    check('你叫什麼名字' in s1['title'], 'step 1 title is translated')
    if SHOTS: pg.screenshot(path=f'{SHOTS}/20-onboard-1.png', timeout=120000)

    # empty name is rejected
    pg.click('#ob-next'); pg.wait_for_timeout(300)
    toast = pg.inner_text('#toast')
    s1b = st()
    print('empty name ->', repr(toast), s1b['steps'])
    check(s1b['steps'] == ['1'], 'empty name stays on step 1')
    check('名字' in toast, 'empty name shows a hint')

    pg.fill('#ob-name', '阿明')
    pg.click('#ob-next'); pg.wait_for_timeout(400)
    s2 = st(); print('step2:', s2['steps'], repr(s2['title']))
    check(s2['steps'] == ['2'], 'name -> step 2')
    check('onboard.' not in s2['text'], 'step 2 has no raw i18n keys')
    if SHOTS: pg.screenshot(path=f'{SHOTS}/21-onboard-2.png', timeout=120000)

    pg.click('#ob-next2'); pg.wait_for_timeout(400)
    s3 = st(); print('step3:', s3['steps'], repr(s3['title']))
    check(s3['steps'] == ['3'], 'step 2 -> step 3')
    check('金幣' in s3['text'] and '排名' in s3['text'], 'step 3 explains coins + ranks')
    if SHOTS: pg.screenshot(path=f'{SHOTS}/22-onboard-3.png', timeout=120000)

    pg.click('#ob-finish'); pg.wait_for_timeout(400)
    done = pg.evaluate("""() => ({open: !document.getElementById('onboard').classList.contains('hidden'), disp: getComputedStyle(document.getElementById('onboard')).display,
      flag: localStorage.getItem('cyber.arcade.onboarded'), name: localStorage.getItem('cyber.arcade.displayName')})""")
    print('after finish:', done)
    check(not done['open'] and done['disp'] == 'none' and done['flag'] == '1' and done['name'] == '阿明', 'finish hides the overlay (computed display:none) and stores name + flag')

    pg.reload(wait_until='domcontentloaded')
    pg.wait_for_selector('.card', timeout=60000)
    pg.wait_for_timeout(500)
    s4 = st()
    check(not s4['open'] and s4['disp'] == 'none', 'reload: onboarding does not come back (computed display:none)')
    check(len(errs) == 0, f'zero console errors {errs[:3]}')
    c.close(); b.close()

print(f'\n{len(fails)} FAILED' if fails else '\nALL PASSED')
raise SystemExit(1 if fails else 0)
