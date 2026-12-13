# 電玩次元 — 遊戲架構（2026-12）

> 目的：**加新遊戲唔會令平台愈來愈重、路徑愈來愈亂。**
> 狀態：大廳＋9 隻完成遊戲已可一鍵打包；未做 Android 外殼（見 `BLUEPRINT-2026-12.md` Phase 2）。

---

## 1. 三層架構

```
cyber-arcade（大廳 / hub）        目錄、搜尋、收藏、會員、遊戲入口
        │
        ├── games/<id>/            每隻遊戲 = 獨立 repo，獨立開發、獨立測試
        │
        └── vendor/cyber-kit/      共用引擎（只保留一份）
```

- 遊戲**繼續獨立開發**（各自 GitHub Pages 可以照跑）。
- 打包時由工具合成一個 `www/`，大廳同遊戲同源，唔使跨網域。
- 共用引擎唔再每隻 copy 一份。

---

## 2. 打包後結構

```
www/
├── index.html            大廳
├── games.json            目錄（url 已改為 games/<id>/）
├── manifest.webmanifest
├── privacy.html
├── css/ js/ assets/      大廳資源
├── vendor/cyber-kit/     共用引擎（唯一一份）
├── vendor/three/         three.js（唯一一份）
├── games/
│   ├── data-fuse/
│   ├── cyber-snake/
│   └── cyber-ninja/
└── bundle-manifest.json  打包紀錄（時間、遊戲清單、體積）
```

遊戲內所有 `./vendor/…`、`../vendor/…` 會自動改成正確深度嘅 `../../vendor/…`（工具處理，唔用手改）。

---

## 3. 加一隻新遊戲（標準流程）

1. **建立 repo**：`fung2222/<game-id>`，入口 `index.html`，可以獨立上 GitHub Pages 玩。
2. **用共用 kit**：`vendor/cyber-kit/`（由 `/opt/data/github-repos/cyber-kit` 複製），唔好自己改 kit；要改就改 kit 再升版。
3. **登記目錄**：喺大廳 `games.json` 加一筆，最少要有：
   `id`、`name`、`genre`、`url`、`thumb`、`status`、`tags`、`howto`。
4. **跑審核**：`node tools/audit-games.mjs` → 0 errors 才算合格。
5. **試打包**：`node tools/build-bundle.mjs --out dist/www --games <id>` → 開 `dist/www/games/<id>/` 確認可以玩。

---

## 4. 契約（違反就會打包失敗或玩唔到）

| 規則 | 原因 |
|---|---|
| 所有資源用**相對路徑**（`./js/x.js`），唔可以用 `/js/x.js` | 打包後喺 `/games/<id>/` 子目錄，絕對路徑會 404 |
| 唔可以用外部 CDN（字體、JS、圖） | 離線／Android 會白畫面 |
| 每隻遊戲要有 `index.html` 入口 | 打包同 TWA 都靠佢 |
| `vendor/` 只可以放共用引擎，唔好塞私人素材 | 打包時會被刪走，改用 `vendor/cyber-kit` 共享 |
| 遊戲同名 localStorage key 要加 `cyber.<id>.` 前綴 | 同一個 App 內共用 origin，會撞資料 |
| 返回大廳用 `returnToHub()`（kit 提供），唔好 hardcode 網址 | 打包後網址唔同 |

---

## 5. 工具

### 審核
```bash
node tools/audit-games.mjs            # 表格＋錯誤
node tools/audit-games.mjs --json     # 機器讀
```
檢查：必要欄位、repo 存在、`index.html`、絕對路徑、外部 CDN、封面／預覽檔存在、kit 版本、體積。

### 打包
```bash
node tools/build-bundle.mjs --out dist/www                    # 全部 status=done
node tools/build-bundle.mjs --out dist/www --games data-fuse  # 指定
node tools/build-bundle.mjs --out dist/www --dry              # 只計數，唔寫檔
```

---

## 6. 實測（2026-12-12，全部 9 隻完成遊戲）

| 項目 | 數值 |
|---|---|
| 9 隻遊戲原始 payload | 21.20M |
| 其中 vendor 副本 | 8.79M |
| 打包後遊戲 | 12.42M |
| 共用 kit（唯一一份） | 0.91M |
| 大廳 | 6.74M |
| **打包總體積** | **20.07M** |
| 省去重複引擎 | 8.79M |

單隻例子：cyber-snake 1.80M → 0.21M；data-fuse 1.02M → 0.12M；cyber-ninja 8.88M → 7.98M。

**驗證**：打包目錄開 9 隻遊戲，**9/9 全部 0 JS error、0 個 404**（390 手機 viewport）。

## 7. 未做（下一階段）

- Service worker／完整離線（現時大廳冇 sw.js）
- Android TWA／Capacitor 外殼（Phase 2，要先有 JDK＋Android SDK）
- 大廳 ↔ 遊戲統一事件（完成局數、廣告位）——現時只用 kit 嘅 hub 契約
- 自動化：GitHub Actions 每次 push 跑 `audit-games` ＋打包（未有 workflow）
