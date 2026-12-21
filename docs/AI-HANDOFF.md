# 電玩次元 Game Dimension — AI 交接（唯一入口）

> **任何 AI 接手：先讀呢份文件，再按需要讀下面「延伸文件」同各遊戲 repo 嘅 `docs/HANDOFF.md`。**
> 最後更新：2026-12-20（維護輪 + 機甲雷台刪除後）。Owner：fung2222（Roy）。

## 0. 一句講晒

Cyberpunk 迷你遊戲合集，目標 Google Play：一個 hub app 裝住 11 隻 web 遊戲。
GitHub `fung2222` account，全部 GitHub Pages 部署，hub 喺 `fung2222.github.io/cyber-arcade/`。

## 1. 倉庫地圖

| Repo | 角色 |
|---|---|
| `fung2222/cyber-arcade` | **hub**：games.json 目錄（`games`/`retired`/`tiers`/`productSplit`）、商店、每日任務、金幣、zh-HK/EN |
| `fung2222/cyber-kit` | **canonical 共用引擎**（Three.js r169 ES modules，no build step）。各遊戲 `vendor/cyber-kit` 係同步副本 — **改 kit 必須先改 cyber-kit 再 sync**，否則下次 sync 覆蓋 |
| 11 個遊戲 repo | cyber-snake · data-fuse · corrupt-pet · neon-recall · cyber-mini-pack · neon-stick-run · cyber-ninja（XENO NIGHTMARE）· cyber-board · cyber-tower（NEON BASTION）· neon-sort · neon-swarm（ROGUE UFO） |

## 2. 重要事實（唔好問 Roy，唔好「修正」）

- **機甲雷台 `neon-stick-duel` 已喺 2026-12-20 由 Roy 下令完全刪除**（hub catalog 移入 `retired` 陣列 + GitHub repo 刪埋）。原因：landscape 雙手格鬥遊戲唔適合直度休閒 hub（方向早喺 `docs/PRODUCT-SPLIT.md` 2026-10-25 已定）。將來想重做格鬥遊戲由 cyber-kit 重新起步。
- **品牌**：UI 顯示「電玩次元 / GAME DIMENSION」，但 repo 名、Pages 路徑 `/cyber-arcade/`、`cyber-kit` 套件名**維持原狀唔好改**（會斷 deep link / PWA scope / 遊戲返回 hub 路徑）。
- **統一 art bible**：香港霓虹夜景（九龍）、粉紅 `#ff2bd6` ＋青 `#00e5ff`、像素字、暗紫黑底、Orbitron ＋繁中標題。每隻遊戲标配：endless 模式、BEST 紀錄（localStorage）、mute、`?demo=1`、Android back、zh-HK 優先 + EN 細階、直度單手操控、開局 3 秒內有操控提示。

## 3. 鐵律（Roy 定嘅）

1. **冇 Roy 明確授權：唔好 push、唔好 force push、唔好刪 repo。**
2. **永遠唔好儲存 GitHub token**：push 用臨時 GIT_ASKPASS，用完即刪；每次用完提醒 Roy 去 GitHub 刪走個 token。Classic PAT 要 `repo` scope（刪 repo 要加 `delete_repo`）。
3. **每次改 CSS/JS 推大 index.html `?v=` cache-bust**（如 `game.css?v=0.9.206` → `0.9.207`），唔係玩家舊 cache 食舊檔。
4. 未喺 live 網站驗證之前，唔好宣稱已部署。

## 4. 2026-12-20 維護輪已完成（全部已 push + live 驗證，唔好重做）

- **kit `input/view.js` tap guard**：`this.h.tap` 冇守衛 → 只註冊 swipe handler 嘅遊戲（data-fuse、neon-recall、mini-pack）每次 tap 即炸 `this.h.tap is not a function`。Canonical（cyber-kit）+ 7 個 vendored 副本已修。
- **TAGLINE-CLAMP-001**（7 repos game.css）：kit `.menu-brand .tagline` 用 `-webkit-box` + `-webkit-line-clamp:3`，`<br>` 之後嘅長句會變成單條過闊 flex item（居中後兩邊裁切、見到「…」）。各 repo 已覆寫 `display:block; -webkit-line-clamp:unset; overflow:visible`。要根治需改 cyber-kit `ui/hud.css`。
- neon-swarm css v0.9.206/207：menu kicker 同頂部掣列重疊（`--menu-brand-top` 統一加 84px）。
- cyber-ninja css v3.3/3.4：hangar header 直度電話改 title/subtitle 兩行排（之前「3 airfram…」截斷）。
- cyber-tower css/js v1.1.1：hero tagline 溢出 + EN copy 縮短。
- neon-sort main.js v0.2.1：**MENU-ATTRACT-001** — menu 後面有 live demo board 自動行＋環迴鏡頭（取代黑洞）。
- cyber-mini-pack css v0.3.16b：menu 內容垂直置中（kit `.menu-cta` 有 `margin:auto 0 0`，要一併清零）。
- corrupt-pet css v0.1.4b：pet 放大（80vw/380px、54vh）。
- 每個 repo `docs/HANDOFF.md` 有維護記錄；本文件係總入口。

## 5. 測試環境（沙盒專用知識）

- **git 工作盡量喺 /tmp 做**：/mnt/agents 係 FUSE portal mount，會搞壞 git 細檔案操作（index.lock 寫入錯誤、sparse checkout 詭異行為）。commit 喺 portal 勉強做到，但大操作要用 tar/bundle 搬去 /tmp。
- 本地 serve：`python3 -m http.server`，Playwright 用 Pixel 7 viewport（390×844）。
- **WebGL 喺 headless Chromium 開唔到**：要 `xvfb-run`（headed under Xvfb）+ flag `--enable-unsafe-swiftshader --no-sandbox`。直接 headless 會全部 WebGL 遊戲報「browser does not support WebGL」。
- Push 去 GitHub 網絡間歇截斷 → 每個 repo 重試最多 5 次；push 完用 `git ls-remote` 對 SHA 驗證（管道尾 exit code 會呃人，一定要檢查 push 本身 exit code）。

## 6. Google Play 上架待辦（而家嘅工作，優先次序）

1. **Android 打包**：全部遊戲 games.json stage 都寫「not packaged for Android」。決定 TWA（推薦，似 hk-mbti 做法 `com.fung2222.hkmbti`）定 WebView 殼；每隻加 loading screen + offline cache（service worker）。
2. **Play Billing**：Silver/Gold 一次性解鎖（HK$18 / HK$28）而家 web 係 simulated purchases，上 Play 必須轉 Play Billing（數位商品政策）。Restore purchases 邏輯 hub 已有，保留。
3. **廣告**：rewarded ads（任務頁「WATCH AD +8」）接入真 SDK + Play Console 聲明。
4. **Launch checklist**：除 `noindex`（而家 meta 有，係刻意留到 launch）；privacy.html 已有（審批必需）；IARC 內容分級問卷。
5. **首發陣容**：CYBER SNAKE / NEON STICK RUN / NEON BASTION / XENO NIGHTMARE 最 ready；BOARD、SORT 次之；CORRUPT.PET MVP。
6. 每隻遊戲做一次「新手 5 分鐘體驗」測試（難度曲線、操控提示、首局體驗）。

## 7. 延伸文件

- `docs/HANDOFF-2026-12-20.md` — 維護輪詳細記錄（含 kit 陷阱、cache-bust 規矩）
- `docs/PRODUCT-SPLIT.md` — 2026-10-25 產品分裂決定（hub = 休閒；格鬥 = standalone，已刪）
- `docs/ARCADE-HANDOFF.md` — hub 商業化/視覺波次記錄（2026-10-15）
- `docs/HANDOVER-2026-12-14.md` — 經濟系統/任務波次記錄（部分已被本文件取代）
- `docs/MONETIZATION.md` · `docs/ECONOMY-2026-12.md` · `docs/GAME-ARCHITECTURE-2026-12.md`
- 各遊戲 repo `docs/HANDOFF.md` — 該遊戲嘅波次記錄（改邊隻讀邊份）

## 8. 交接紀律

做完任何嘢：更新該 repo `docs/HANDOFF.md`（日期 + 改咗乜 + 點驗證）+ 更新本文件第 4/6 節狀態。
Roy 話過：「一邊改一邊整理交接，我隨時畀第二個 AI 做。」

## 9. 進度記錄（2026-12-20 起）

- **2026-12-20 · CYBER SNAKE 新手 5 分鐘（已 live，commit `80914da`，v0.3.22）**
  - 問題：開始畫面冇操控提示；開局蛇即刻行，15 格 × 0.155 秒 = 2.3 秒就撞牆，新玩家未反應就 GAME OVER。
  - 改動：第一次玩（`localStorage cyberSnake.coach` 未有）→ `#coach` 提示卡（四方向箭咀＋「滑動轉向」＋「撳住「衝刺」加速」），`coach = true` 時 frame loop 唔 call `game.update`，直到第一個方向輸入／BOOST 才開始行並記 flag；`.snake-hint` 開始畫面提示行（touch = `touchHint`／desktop = `keysMove`）；`speedFor(1) = 0.17`、Level 2 起舊曲線（0.155 起）+1 關。
  - 陷阱：class 唔可以叫 `.controls-hint` / `.touch-hint` / `.keys-hint` —— cyber-kit `ui/hud.css` 用 `!important` 強制隱藏 `.menu-home .menu-meta` 底下嘅嗰啲 class。
  - 驗證：`tests/first-run.py`（local + live 兩個都 ALL PASSED）；390×844 截圖 vision 睇過（提示卡放 15vh 高，唔遮蛇／食物）。
  - 細節：`cyber-snake/docs/HANDOFF.md` §「First-run coach + control hint + L1 ease-in」。
  - 下一隻待做：NEON STICK RUN → NEON BASTION（cyber-tower）→ XENO NIGHTMARE（cyber-ninja）。

- **2026-12-20 · hub 首次開 app 三步引導（`index.html` #onboard、`js/hub.js`、`css/hub.css` v0.5.30、hub.js v0.7.7）**
  - 步驟：① 輸入姓名（必填，最多 12 字 → 存 `cyber.arcade.displayName`）② 有什麼玩（8 款遊戲／無盡關卡／排行榜）③ 金幣・排名（投幣開局、贏局送金幣、分數排名）。
  - 觸發：boot 後 `localStorage cyber.arcade.onboarded !== '1'` 且未有 displayName → 彈 `#onboard`；完成後寫 flag。已有名（舊用戶）自動當完成。
  - 完成 | 空白名被拒（toast「請先輸入名字」）。
  - 測試 `tests/onboard.py`（local 390×844，ALL PASSED）；截圖 vision 睇過（3 步都清楚、無爆格）。
  - **Bug 修正 v0.5.31**：`.ob { display:grid }` 排喺 `.hidden { display:none }` 後面（同特異度）→ 加 `hidden` class 都照樣顯示，Roy 報「按開始入唔到」。已加 `.ob.hidden { display:none !important }`；`tests/onboard.py` 改為量 `getComputedStyle(...).display`（唔再只查 class）。**教訓：新 overlay 要檢查 `display` 生效值，唔好只係 class。**
  - **下一步（Roy 2026-12-20 要求）**：全球排名頁（Top 20 + 自己名次，要靚）—— 未開始，要後端（Cloudflare Worker / Firebase 未定）。
- **2026-12-20 · 瀏覽頁平鋪（v0.5.32 / hub.js 0.7.8）** — 依 Roy：刪走「精選」「全部遊戲」兩個 shelf 小標題，精選排先、其餘跟目錄次序，一個平鋪格；精選角標保留喺卡內（`.state.featured`）。`#hub-header` padding 上下都 26px、`main` 頂 padding 改 0 → 大標題上下留白一致（量過 cardTop == hdrBot）。守門：`tests/hub-grid.py` 加「冇 `.shelf-h`」。
- **2026-12-20 · 排行榜彈窗 + 控制台 SFX + Hub BGM（v0.5.33 / hub.js 0.7.9 / ranking.js）**
  - 每張卡新增「排行」掣（`.rank-btn`，`data-rank`）→ `openBoard(g)`：`#modal` sheet 內 `#rb-list` 可捲動 Top 20（頭三名金/銀/銅），底部 `#rb-me` 顯示「你 · 第 N 名 / 名 / 分數 · 第 X 關」。ES/EN 字串 `rank.*`。
  - 資料層 `js/ranking.js`：`RANK_API` 留空 → **示範資料**（畫面有黃框「示範資料 · 後台未接」）；設好 Cloudflare Worker URL 就自動用真數據（`GET {RANK_API}/board?game=&limit=` → `{rows,me}`；`submitScore()` 已寫好但未接）。
  - **SFX**：全域 `pointerdown` 委派 → `uiSfx('tap'|'tab'|'primary'|'back')`（科幻控制台聲）；已移除 4 個舊 `hubAudio.click()` 避免雙聲。
  - **BGM**：`HUB_BGM` preset（bpm 126、four-on-the-floor、eighths bass、arp）由第一個手勢起一直播；`hubBgmOn` 令卡 dwell 唔再 stop/換 preset（除非該遊戲有 bgm 檔）。
  - 測試 `tests/rank.py`（ALL PASSED，local）；截圖 `40-rank.png` vision 睇過。
  - **未接**：Cloudflare Worker（等 Roy Windows Hermes 開機 → token）；遊戲完局報分（submitScore）；贏局回幣。
- **2026-12-21 · 新遊戲：金環戰機（黑金版）gold-ring v0.1.0**
  - 新 repo `fung2222/gold-ring`（canvas 2D、零依賴）：拖曳移動＋自動開火、殺敵儲氣、右下「衝擊波」清屏（白閃＋震動＋hitstop＋慢動作）、每 5 波 Boss、3 血、BEST 分數。
  - 風格：K11 黑金銅（`design-library/atrium-k11.md`）——**唯一唔跟霓虹粉青嘅遊戲**（Roy：「同名後面括弧黑金版」）。
  - `games.json` 加 entry（featured、tags arcade/action/shooter、thumb `assets/thumbs/gold-ring.webp` 640×360）；`tests/smoke.py` ALL PASSED。
  - **未接**：完局報分去排行榜（`submitScore('gold-ring', {score, level: wave})`）、BGM。
