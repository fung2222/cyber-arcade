# 電玩次元 Game Dimension（前稱 CYBER ARCADE 賽博街機）

> **2026-11-22 改名：** 品牌由 CYBER ARCADE 改為 **電玩次元 Game Dimension**；repo 名、網址 `/cyber-arcade/`、各遊戲 repo 一律不變（避免斷 link／斷 PWA）。

> 一系列賽博朋克 3D 小遊戲 · 適合搭車時玩幾分鐘 · 手機優先，電腦都玩得 · Three.js

> **金幣經濟 2026-12：** [`docs/ECONOMY-2026-12.md`](docs/ECONOMY-2026-12.md)（取消金銀銅；20 金幣開局、每局 1–5、只有自願獎勵廣告）。

> **遊戲架構 2026-12：** [`docs/GAME-ARCHITECTURE-2026-12.md`](docs/GAME-ARCHITECTURE-2026-12.md)（加遊戲契約＋一鍵打包 `tools/build-bundle.mjs`，共用一份 cyber-kit）。

> **長遠藍圖 2026-12：** [`docs/BLUEPRINT-2026-12.md`](docs/BLUEPRINT-2026-12.md)（先用 DATA FUSE 證明留存，才做 Android 大廳 App；廣告係 bonus）。

> **Product split 2026-10-25:** Hub = **short casual cyberpunk mini-games** only. **機甲雷台** (`neon-stick-duel`) is a **standalone Play fighter** — see [`docs/PRODUCT-SPLIT.md`](docs/PRODUCT-SPLIT.md).


## 簡介 Overview
CYBER ARCADE 係將舊 SONO 網站入面嘅小遊戲**由零重新製作**嘅系列。每隻遊戲都係獨立 repo，共用 [cyber-kit](https://github.com/fung2222/cyber-kit) 引擎（霓虹城市、bloom、粒子、合成音效、觸控、AdMob 封裝），目標係逐隻上架 Google Play。

## 遊戲 Games
遊戲清單同狀態以 [`games.json`](games.json) 為準（single source of truth）。

| 遊戲 | 類型 | Repo | 狀態 |
|---|---|---|---|
| 賽博蛇 CYBER SNAKE | 3D 貪食蛇 · **精選** | [cyber-snake](https://github.com/fung2222/cyber-snake) | ✅ 完成 |
| 數據熔合 DATA FUSE | 3D 數字合併 · **精選** | [data-fuse](https://github.com/fung2222/data-fuse) | ✅ 完成 |
| 霓虹記憶 NEON RECALL | 3D 記憶配對 | [neon-recall](https://github.com/fung2222/neon-recall) | ✅ 完成 |
| 賽博小遊戲合集 CYBER MINI PACK | 包剪揼 · 過三關 · 神經反射 | [cyber-mini-pack](https://github.com/fung2222/cyber-mini-pack) | ✅ 完成 |
| 異域凶間 XENO NIGHTMARE | 3D 直向射擊 | [cyber-ninja](https://github.com/fung2222/cyber-ninja) | ✅ 完成 |
| 機甲雷台 MECH THUNDER ARENA | 獨立格鬥作（非 hub 休閒 · 列表靠後） | [neon-stick-duel](https://github.com/fung2222/neon-stick-duel) | 原型／抽出中 · [PRODUCT-SPLIT](docs/PRODUCT-SPLIT.md) |

## 文件 Docs
- [docs/PRODUCT-SPLIT.md](docs/PRODUCT-SPLIT.md) — **2026-10-25** hub vs 機甲雷台 standalone fighter split
- [docs/CYBERHUB-EVAL-2026-11-01.md](docs/CYBERHUB-EVAL-2026-11-01.md) — **2026-11-01** 全項目誠實評估：好／壞／未完成／保留／抽出閘
- [docs/ARCADE-HANDOFF.md](docs/ARCADE-HANDOFF.md) — 風格指引、技術、結構、製作次序、Play/AdMob 計劃、命名規則
- [docs/MONETIZATION.md](docs/MONETIZATION.md) — 收費模式：免費／銀級／金級、試玩、廣告、Google Play Billing 計劃 · monetisation model
- [docs/SONO-AUDIT.md](docs/SONO-AUDIT.md) — 舊 SONO 遊戲審查報告

## 規則 Ground rules
1. **唔會由 sono 搬任何代碼、常數或設定**，只沿用概念，全部重寫。
2. 細遊戲（包剪揼、過三關、反應測試）合併成一隻 CYBER MINI PACK，避免 Play「重複/內容單薄」政策問題。
3. 所有頁面暫時 `noindex`，`robots.txt` 全站 Disallow。
