# rank-worker — 電玩次元全球排行榜後端

Cloudflare Worker + D1。兩個 endpoint：

- `GET /board?game=<id>&limit=20&uid=<device id>` → `{ rows:[{rank,name,score,level}], me:{...}|null }`
- `POST /score` `{ game, uid, name, score, level }` → `{ ok:true, best:{score,level,rank} }`

一張表 `scores`，**每人每隻遊戲只留一條最佳成績**（`PRIMARY KEY (game, uid)`，只會更新更大的分數）。

## 部署（需要 Cloudflare API token：Edit Cloudflare Workers）

```bash
cd rank-worker
export CLOUDFLARE_API_TOKEN=<token>
npx wrangler d1 create cyber_rank           # 抄返 database_id 入 wrangler.toml
npx wrangler d1 execute cyber_rank --remote --file=./schema.sql
npx wrangler deploy
```

部署完，Worker URL（例如 `https://cyber-arcade-rank.<subdomain>.workers.dev`）填入
`js/ranking.js` 的 `RANK_API`，排行榜就由示範資料變真數據。

## 接線狀態

- [done] `js/ranking.js`：`fetchBoard()` 已支援 `RANK_API`；`submitScore()` 已寫好（遊戲完局報分未接）。
- [todo] 遊戲完局 → `submitScore(gameId, {score, level})`（同「贏局回幣」共用管道）。
- [todo] `uid`：`ranking.js` 用 localStorage `cyber.arcade.uid`（未生成之前用空字串，me 會係 null）。
