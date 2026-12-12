"""Preview lifecycle guard (Phase 1 perf).

Run: HUB_URL=http://127.0.0.1:PORT/ python tests/preview_lifecycle.py

Asserts, on a phone-sized touch viewport with cache disabled:
  1. First paint downloads zero preview video and plays nothing.
  2. After a real scroll gesture at most one preview plays.
  3. Leaving a card releases its decoded buffer within ~4s (Android memory).
"""
from __future__ import annotations
import os, sys
from playwright.sync_api import sync_playwright

HUB = os.environ.get('HUB_URL')
if not HUB:
    sys.exit('Set HUB_URL to the hub root URL.')

ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
fails: list[str] = []


def check(ok: bool, msg: str) -> None:
    print(('ok   ' if ok else 'FAIL ') + msg)
    if not ok:
        fails.append(msg)


def main() -> int:
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS)
        ctx = b.new_context(
            viewport={'width': 390, 'height': 844}, device_scale_factor=3,
            is_mobile=True, has_touch=True,
            user_agent=('Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 '
                        '(KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36'),
        )
        page = ctx.new_page()
        errs: list[str] = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        cdp = ctx.new_cdp_session(page)
        cdp.send('Network.enable')
        cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        media = {'bytes': 0, 'ids': set()}

        def on_resp(e):
            if e.get('type') == 'Media':
                media['ids'].add(e['requestId'])

        def on_done(e):
            if e.get('requestId') in media['ids']:
                media['bytes'] += e.get('encodedDataLength', 0)

        cdp.on('Network.responseReceived', on_resp)
        cdp.on('Network.loadingFinished', on_done)

        page.goto(HUB, wait_until='load')
        page.wait_for_timeout(2500)
        state = page.evaluate("""() => ({
            playing: [...document.querySelectorAll('video')].filter(v => !v.paused).length,
            buffered: [...document.querySelectorAll('video')].filter(v => v.buffered.length).length,
            cards: document.querySelectorAll('.card').length })""")
        check(state['cards'] >= 10, f"catalog rendered ({state['cards']} cards)")
        check(state['playing'] == 0, f"no preview autoplay on first paint (playing={state['playing']})")
        check(state['buffered'] == 0, f"no preview buffer before interaction (buffered={state['buffered']})")
        check(media['bytes'] == 0, f"zero preview bytes on first paint ({media['bytes']} B)")

        page.mouse.wheel(0, 500)
        page.wait_for_timeout(1200)
        after = page.evaluate("""() => ({ playing: [...document.querySelectorAll('video')].filter(v => !v.paused).length })""")
        check(after['playing'] <= 1, f"at most one preview plays after scroll (playing={after['playing']})")

        for y in range(500, page.evaluate("() => document.documentElement.scrollHeight"), 320):
            page.evaluate(f"window.scrollTo(0,{y})")
            page.wait_for_timeout(180)
        page.wait_for_timeout(4000)
        rel = page.evaluate("""() => { const vs = [...document.querySelectorAll('video')];
            return { bufferedVids: vs.filter(v => v.buffered.length).length,
                     playing: vs.filter(v => !v.paused).length }; }""")
        check(rel['bufferedVids'] <= 2,
              f"decoded buffers released after leaving cards (buffered={rel['bufferedVids']}, playing={rel['playing']})")
        check(not errs, f"zero JS errors ({errs[:2]})")

        b.close()
    print('\nALL PASSED' if not fails else f'\n{len(fails)} FAILED')
    return 0 if not fails else 1


if __name__ == '__main__':
    raise SystemExit(main())
