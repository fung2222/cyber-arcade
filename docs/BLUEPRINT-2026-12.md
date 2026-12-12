# 電玩次元 GAME DIMENSION — 長遠產品及 Android 廣告收益藍圖

> 版本：2026-12-12 第一版
> 適用：任何接手嘅 AI／開發者
> 性質：**方向文件＋執行規格**，唔係已完成嘅改動。
> 前置閱讀：`README.md`、`docs/ARCADE-HANDOFF.md`、`docs/PRODUCT-SPLIT.md`、`docs/MONETIZATION.md`。

---

## 0. 一句話策略

**先用一隻遊戲（DATA FUSE）證明「有人每日返來玩」，才做遊戲大廳 App；廣告係 bonus，唔係收入主力。**

---

## 1. 已核實現況（2026-12-12）

| 項目 | 狀態 | 證據 |
|---|---|---|
| 品牌 | 電玩次元 GAME DIMENSION（repo 名同路徑仍然係 `cyber-arcade`，**唔改**） | `index.html` h1 lockup |
| 大廳 | 搜尋／分類／收藏／會員頁／設定／中英切換，12 款遊戲（9 完成、3 WIP） | `games.json` |
| 遊戲部署 | 每隻獨立 repo＋獨立 GitHub Pages；大廳只做目錄同跳轉 | `games.json` `url` |
| 共用工具包 | `cyber-kit` v0.3.19（Three.js、輸入、音效、廣告、hub 契約） | 各遊戲 `vendor/cyber-kit` |
| 廣告模組 | `cyber-kit/platform/ads.js` 有 rewarded／interstitial／UMP／冷卻，但**測試 ID ＋ `testing:true`** | 未接正式 SDK |
| Android 外殼 | **未開始**（全 repo 冇 `capacitor.config`） | 2026-12-12 掃描 |
| 大廳付款 | `js/billing/play-revenuecat.js` 仍係骨架 | 未實機 |
| 預覽效能 | Phase 1 已上線：首屏零影片、單一播放、離開釋放 buffer、背景停播 | commit `b2eb503` |
| 體積 | 遊戲可打包部分（撇除 docs）：data-fuse 1.3MB、cyber-ninja 9MB、neon-recall 6MB、cyber-tower 5MB 級 | `du` 實測 |

**政策（已對官方核實）**
- 由 2026-08-31 起，新 App 同更新必須 target **Android 16 / API 36**。
- 個人帳戶 12 人 × 持續 14 日封測要求，係針對「2023-11-13 之後新開嘅帳戶」。本帳戶已有 production（港式 MBTI 已上架），**新 App 通常唔需要重做**，但每次上架前要在 Play Console 實際確認。
- 有廣告就要在 Play Console 如實申報（Ads declaration）；App 內同商店頁都要有私隱政策；Data safety 要按實際 SDK 申報。
- 若果分發到歐洲經濟區，UMP 同意流程必須生效；年齡分級要同實際內容一致。

---

## 2. 商業現實（唔好自欺）

```
廣告收入 ≈ (每日曝光次數 × eCPM) / 1000
```

用香港休閒遊戲估算（eCPM 約 HK$15–30）：

- 500 日活 × 每日 3 次曝光 = 1,500 次 → **每日 HK$22–45／每月 HK$700–1,300**
- 要每月 HK$5,000 → 約 **2,000–3,000 日活**
- 對照：一次性解鎖 HK$18，**50 個買家 ≈ 廣告半年收入**

結論：
1. 廣告係「加減」，唔係主力；**留存率** 決定一切。
2. 唔好為廣告破壞節奏（唔好開局前彈、唔好連環彈、唔好強制睇）。
3. 保留一次性「移除插屏」購買（HK$18–28）做定價權。

---

## 3. 產品線

- **主線 A：電玩次元** — 輕量、單手、1–5 分鐘一款嘅休閒合集（網站先行，Android 後上）。
- **主線 B：獨立大作** — 例如機甲雷台（`neon-stick-duel`），獨立開發、獨立上架，唔塞入大廳。

大廳唔應該因為某一隻大作而變複雜。

---

## 4. 分階段路線（每階段可獨立驗收、可回退）

### Phase 1（W1–2）· DATA FUSE 代表作
- 每日挑戰（見 `data-fuse/docs/DAILY-CHALLENGE-PLAN.md`）、繼續上次、個人紀錄、徽章
- 操作：單手可完成、48dp 以上、暫停固定右上
- 驗收：390／360／430 幾何＋截圖；`node tests/logic.test.mjs` 全綠；新增每日挑戰種子測試（同一日同一局）；低階機 30 分鐘無 crash

### Phase 2（W3）· 單一遊戲 Android 外殼
- Capacitor 8 外殼（只包 DATA FUSE）
- API 36、AAB、返回鍵、暫停／恢復、WebGL 釋放
- 驗收：真機安裝、飛航模式可玩（全離線）、冷啟 < 3 秒、返回鍵行為正確

### Phase 3（W4）· 廣告（測試 ID）
- AdMob 測試 ID、rewarded（undo／復活）、interstitial（game over 後、冷卻 ≥120 秒）
- UMP 同意流程（先跑測試模式）
- 驗收：廣告出現位置合乎規格；rewarded 完成才派獎勵；連續 10 局唔會出現 >2 次插屏

### Phase 4（W5）· 封測＋上架
- Play Console 設定、Ads declaration、Data safety、私隱政策更新（實際 SDK）
- 封測（先確認要唔要 12 人）、修 bug
- 驗收：crash-free ≥ 99%、審核通過

### Phase 5（W6）· 用數據決定下一步
必讀指標：D1／D7 留存、每日局數、每局時長、廣告曝光／DAU、eCPM、卸載率。
- D7 ≥ 15% → 值得做第二隻遊戲接入同一外殼
- D7 < 10% → **停止加遊戲**，先改留存（每日挑戰、進度感、通知）
- 只有當「單一遊戲外殼」證明可行，才考慮 Phase 6

### Phase 6（未排期）· 大廳 App
把已驗證嘅遊戲逐隻接入同一個外殼；共用 cyber-kit 去重；資源離線打包。
**未到 Phase 5 數據門檻，唔准開始。**

---

## 5. 禁止事項（任何 AI 都要遵守）

1. 唔准重寫 `cyber-kit`；只可以加模組，舊 API 保持向後兼容。
2. 唔准在 Phase 5 之前把 12 款遊戲打包入一個 App。
3. 唔准改遊戲玩法、關卡數值、美術方向，除非 Roy 明確批准。
4. 唔准刪遊戲、刪入口、刪收藏／搜尋／語言功能。
5. 唔准用正式 AdMob ID 落測試 build；`testing:true` 只可以在 signed release 前改。
6. 唔准改 repo 名或 GitHub Pages 路徑（會斷 deep link、PWA scope、遊戲返回 hub）。
7. 每次改動要可以單獨 revert；唔准一次過大規模重構。
8. 手機（360–430）視覺係底線，改任何 UI 都要三寬度截圖對比。

---

## 6. 驗收與量度（唔准只講「快咗／靚咗」）

每次交付要附：
- commit SHA、改動檔案清單
- 功能測試：現有測試全綠＋新增守門斷言（先見紅後見綠）
- 效能（如適用）：首屏 bytes、影片 bytes、long task、buffered 秒數
- 真機（或模擬）：390 截圖、離線測試、返回鍵
- 回退方法（一句指令）

---

## 7. 交接格式

```text
階段：
分支：
修改前／後 commit：
檔案：
原因：
已確認問題／待驗證：
測試結果（逐項）：
量度數字（前 → 後）：
風險／限制：
回退方式：
建議合併？：
```

---

## 8. 下一步（等 Roy 批）

1. DATA FUSE 每日挑戰（規格已寫：`data-fuse/docs/DAILY-CHALLENGE-PLAN.md`）
2. 批核後才動 code；每次一個 commit。
