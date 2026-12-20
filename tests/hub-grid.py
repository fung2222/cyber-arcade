#!/usr/bin/env python3
"""桌面版 hub grid 守門：shelf 標題唔可以佔走一格，卡要對齊 3 列。

用法：
    PLAYWRIGHT_BROWSERS_PATH=/opt/data/profiles/apps/cache/pw/browsers \
    /opt/data/profiles/apps/cache/pwpy/bin/python tests/hub-grid.py
"""
from __future__ import annotations

import functools
import http.server
import os
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
PARENT = os.path.dirname(REPO)
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
fails = []


def check(ok, msg):
    print(("ok   " if ok else "FAIL ") + msg)
    if not ok:
        fails.append(msg)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start():
    h = functools.partial(Quiet, directory=PARENT)
    s = Server(("127.0.0.1", 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, s.server_address[1]


def main():
    srv, port = start()
    url = f"http://127.0.0.1:{port}/cyber-arcade/"
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=ARGS)
            ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
            pg = ctx.new_page()
            pg.goto(url + "?lang=zh", wait_until="domcontentloaded")
            pg.wait_for_selector("main .card", timeout=60000)
            pg.wait_for_timeout(800)

            data = pg.evaluate("""() => {
              const main = document.querySelector('main');
              const mr = main.getBoundingClientRect();
              const mcs = getComputedStyle(main);
              const padL = parseFloat(mcs.paddingLeft), padR = parseFloat(mcs.paddingRight);
              const innerW = mr.width - padL - padR;
              const heads = [...main.querySelectorAll('.shelf-h')].map(h => {
                const r = h.getBoundingClientRect(); const cs = getComputedStyle(h);
                return {w: r.width, y: r.y, gc: cs.gridColumnStar || ''};
              });
              const cats = [...main.querySelectorAll('.cat-tiles')].map(c => c.getBoundingClientRect().width);
              const cards = [...main.querySelectorAll('.card')].map(c => {
                const r = c.getBoundingClientRect();
                return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)};
              });
              return {innerW, cols: mcs.gridTemplateColumns, gap: parseFloat(mcs.columnGap), heads, cats, cards};
            }""")

            ncols = len(data["cols"].split())
            check(ncols == 3, f"desktop grid 係 3 列（而家 {ncols}）")

            for i, h in enumerate(data["heads"]):
                check(abs(h["w"] - data["innerW"]) <= 2,
                      f"shelf 標題 {i} 橫跨全行（{h['w']:.0f}px vs 內容 {data['innerW']:.0f}px）")
            check(len(data["heads"]) == 0, "browse 用平鋪格：冇「精選／全部遊戲」小標題（Roy 2026-12-20）")

            widths = sorted({c["w"] for c in data["cards"]})
            check(len(widths) == 1, f"所有卡同一闊度（{widths}）")

            xs = sorted({c["x"] for c in data["cards"]})
            check(len(xs) == 3, f"卡只佔 3 個 x 位置（{xs}）")

            rows = {}
            for c in data["cards"]:
                rows.setdefault(c["y"], []).append(c)
            for y, row in sorted(rows.items()):
                row.sort(key=lambda c: c["x"])
                for prev, nxt in zip(row, row[1:]):
                    d = nxt["x"] - (prev["x"] + prev["w"])
                    check(abs(d - data["gap"]) <= 1,
                          f"row y={y}: 卡間距 {d:.0f}px = gap {data['gap']:.0f}px")

            for i, w in enumerate(data["cats"]):
                check(abs(w - data["innerW"]) <= 2,
                      f"分類格 {i} 橫跨全行（{w:.0f}px vs 內容 {data['innerW']:.0f}px）")

            b.close()
    finally:
        srv.shutdown()
        srv.server_close()

    print(f"\n{len(fails)} FAILED" if fails else "\nALL PASSED")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
