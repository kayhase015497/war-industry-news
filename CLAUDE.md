# 戰爭即工業力｜交錯地帶 — 專案說明

張威翔的新聞數據視覺化專案，部署於 GitHub Pages。所有頁面為獨立 HTML 檔案，可嵌入 iframe 使用。

## 部署

- **平台**：GitHub Pages，repo: `kayhase015497/war-industry-news`
- **上線網址**：`https://kayhase015497.github.io/war-industry-news/`（舊網址會自動轉址到下方自訂網域）
- **自訂網域**：不綁定本 repo。`usmidtermelection2026.chinatimes.com` 已綁定獨立 repo `kayhase015497/usmidtermelection2026`；本 repo 不放 `CNAME`、Settings → Pages 不要設 Custom domain
- **觸發條件**：push 到 `main` branch 後，CI 自動部署（約 2~5 分鐘）
- **工作流程**：`.github/workflows/static.yml`（含 game-v2 Vite build）

## 開發慣例

### Branch
- 所有新功能在 feature branch 開發，完成後 merge 到 `main`
- Claude Code session 自動分配 branch，開發完直接 merge main 推送即可

### 頁面風格（所有 HTML 都應遵守）
- **語言**：繁體中文（zh-Hant）
- **主題**：深色（背景 `#0b0f1a` 或近似深藍黑）
- **字型**：`Noto Sans TC` 或 `Noto Serif TC`（中文）+ `Space Mono`（數字/標籤）
- **設計系統**：無框架，純 CSS + Vanilla JS
- **iframe 友善**：CSS class 加命名空間前綴（如 `.ue-`、`.cri-`），避免污染外部樣式
- **RWD**：行動優先，用 `clamp()` 處理字型大小，breakpoint 約 900px

### 常用外部資源（CDN）
- D3.js v7：`https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js`
- TopoJSON：`https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js`
- US Atlas：`https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json`
- Leaflet 1.9.4：`https://unpkg.com/leaflet@1.9.4/`
- Google Fonts：Noto Sans TC / Noto Serif TC / Space Mono

## 目錄結構

```
war-industry-news/
├── index.html                  # 首頁
├── CLAUDE.md                   # 本文件
├── misc-data/                  # 數據視覺化頁面（可 iframe 嵌入）
│   ├── us-election-2026.html       # 美國期中選舉前台（含互動地圖）
│   ├── us-election-2026-data.json  # 選舉資料（編輯室更新用）
│   ├── us-election-2026-admin.html # 選舉後台管理 UI
│   ├── china-russia-infra-embed.html
│   ├── philippines-timeline-rwd.html
│   └── ...（其他數據頁面）
├── war-map/                    # 戰場地圖頁面（Leaflet）
│   ├── siterep.html
│   ├── data/                   # 各地圖的 GeoJSON / TopoJSON 資料
│   └── ...
├── year-review-2026/           # 年度特輯：3D 全球戰區地球儀（Vite + three.js，dist 已提交）
│   ├── PLAN.md                     # 完整規劃書與進度
│   ├── manifest.json               # 分類／多版本／相關圖等人工設定
│   ├── scripts/build-index.mjs     # 從 war-map/data 產生 public/index.json
│   └── dist/                       # 建置產出（需手動 npm run build 後提交）
├── nuclear-globe/              # 全球核試爆 3D 互動地球儀 1945–2017（Vite + three.js，dist/index.html 為單檔可離線，已提交）
├── misc-data/nuclear-tests/    # 核試爆資料：scripts/（PDF 解析與驗證）、data/（tests.json／csv／validation.json）
├── game-v2/                    # Phaser 互動遊戲（Vite 建置）
│   ├── src/
│   ├── dist/                   # 建置產出（CI 自動產生）
│   └── package.json
├── medias/                     # 前台圖文區塊的 GIF／圖片／MP4（後台可直接上傳）
├── images/
├── music/
└── .github/workflows/static.yml
```

## 美國期中選舉頁面（2026）

> **已搬遷**：選舉專題現行版本在獨立 repo `kayhase015497/usmidtermelection2026`，網址 `https://usmidtermelection2026.chinatimes.com/`，後台 `…/admin.html`，資料檔 `data.json`。本 repo 內的 `misc-data/us-election-2026.html`、`us-election-2026-admin.html` 只是導向頁。
> 以下說明保留作為功能與資料格式的參考（路徑以新 repo 為準：前台 `index.html`、資料 `data.json`、素材 `medias/`）；搬遷前的完整程式可由 git 歷史（`47ab802` 及之前）取得。

### 前台
- **網址**：`https://usmidtermelection2026.chinatimes.com/`
- D3 + TopoJSON SVG 地圖、參眾院席次計分板、關鍵選區列表、地圖下方圖文區塊
- 每 60 秒自動 fetch `us-election-2026-data.json` 更新資料
- 預設亮色，右上角可切換暗色（記憶在 localStorage；網址參數 `?theme=dark|light` 優先，方便 CMS 嵌入時指定）
- 字體：標題/大數字 Noto Serif TC、內文 Noto Sans TC、標籤與數字 Barlow Condensed（CSS 變數 `--ff-display/--ff-body/--ff-label`）；`?font=b|c` 可臨時預覽其他字體組合（LXGW WenKai TC／Chiron GoRound TC），定案後可移除

### 資料格式（`us-election-2026-data.json`）
```json
{
  "meta": { "lastUpdated": "ISO 8601 -05:00", "reporting": "已開出 XX%", "source": "...", "note": "..." },
  "senate": { "dem": { "seats": 0, "net": 0 }, "rep": {...}, "ind": {...}, "uncalled": 0, "total": 100, "threshold": 51, "currentControl": "R" },
  "house":  { ... "total": 435, "threshold": 218 },
  "governor": { ... "total": 50 },
  "stories": [ { "id": "s-1", "title": "標題", "text": "文字", "src": "medias/xxx.mp4 或 https://… 或 YouTube/Vimeo 連結",
      "links": [ { "url": "https://www.chinatimes.com/…", "title": "報導標題" } ] } ],
  "states": {
    "TX": { "winner": "R", "called": true, "margin": 10.0, "office": "Senate" }
  },
  "keyRaces": [
    { "id": "PA-S", "state": "PA", "stateName": "賓夕法尼亞州", "office": "Senate",
      "dem": { "name": "候選人", "pct": 49.2, "votes": 0 },
      "rep": { "name": "候選人", "pct": 50.1, "votes": 0 },
      "reporting": 87, "called": false, "winner": null, "competitive": true }
  ]
}
```

### 後台管理 UI
- **網址**：`https://usmidtermelection2026.chinatimes.com/admin.html`
- 需要 GitHub Classic PAT（勾選完整 `repo` scope）
- Token 存在 sessionStorage，關閉分頁後自動清除
- 功能：從 GitHub 載入 → 表單編輯 → 直接透過 API 推送 JSON → 前台 2 分鐘後更新
- **Ctrl+S** 快速推送
- 手機優先、遊戲風 UI：手機底部分頁列／桌機左側選單（總覽、參議院、眾議院、地圖、戰區）；各州用方塊地圖點選設定
- 「內容」分頁：管理地圖下方圖文區塊（可多則、可排序；清空則前台不顯示）；檔案上傳至 `medias/`，src 副檔名自動判斷 圖片/GIF、MP4、YouTube/Vimeo 嵌入；前台影片一律純氛圍播放（靜音、自動播放、循環，無控制列、不可點擊暫停）
- 圖文「報導連結」：每則可加多個，貼上網址自動抓標題（microlink → allorigins 備援，去掉「- 中時新聞網」後綴；抓不到可手動輸入，不填則前台顯示網站名稱）；前台以文字超連結呈現（僅允許 http/https，新分頁開啟）
- 防呆：未確定席次、過半控制黨、最後更新時間皆由系統自動計算，不需手填；席次加總超過總數時禁止存檔

### 版本備份
- **正式版（目前）**：還原至 commit `c75f641`（單頁佈局：計分板 → 地圖＋戰區列表 → 圖文區塊，含報導連結功能）
- **ver_2（兩層版，備份）**：專頁首頁＋子頁 #p1…#p6（單一 iframe 內 hash 切換）、後台可編輯首頁文字與每則圖文所屬子頁
  - 前台：`/misc-data/us-election-2026-ver_2.html`；後台：`/misc-data/us-election-2026-ver_2-admin.html`
  - 使用獨立資料檔 `us-election-2026-ver_2-data.json`（與正式版互不影響）
  - 原始提交：`51c6af2`（可 `git show 51c6af2:misc-data/us-election-2026.html` 取回）
- 正式版資料檔內若殘留 `hub` / `topics` / `stories[].page` 欄位，目前版本會忽略，不影響運作

### 嵌入碼
```html
<iframe src="https://usmidtermelection2026.chinatimes.com/"
  width="100%" height="900" frameborder="0"
  style="border:none;max-width:100%"></iframe>
```

## 年度特輯：全球戰區地球儀

- **網址**：`/year-review-2026/dist/index.html`（內嵌建議 `height="600"`；`?debug=1` 顯示後端／FPS，`?renderer=webgl|webgpu|none` 強制後端）
- 新增或修改 `war-map/data/*.json` 後：`cd year-review-2026 && npm install && npm run build`，提交 `public/` 與 `dist/`（目前不改 CI）
- 分類、多版本（`variants`）、相關圖（`related`）、戰役鏈（`series`）、導覽精選（`featured`）、排除項目皆在 `manifest.json`；詳見 `PLAN.md`

## 全球核試爆地球儀

- **網址**：`/nuclear-globe/dist/index.html`（單一 HTML，內嵌 JS／CSS／資料，離線可開）；預設平面世界地圖，`?view=globe` 或右上角按鈕切換地球儀；英文版 `?lang=en`（右上角也可切換中文／EN，會記在 localStorage）；底部左側為「最新試爆」清單
- 資料來自 FOA／SIPRI《Nuclear Explosions 1945-1998》逐次表（2,051 列，PDF 總表為 2,052，差 1 為蘇聯 1972 年，PDF 自身不一致）＋北韓 6 次補充（估計值）；解析腳本與驗證見 `misc-data/nuclear-tests/`
- 修改後：`cd nuclear-globe && npm install && npm run build`，提交 `dist/`

## 新增頁面 SOP

1. 在 `misc-data/` 或 `war-map/` 建立新 HTML 檔案
2. 採用深色主題、繁中、Space Mono 標籤
3. CSS class 加命名空間前綴防衝突
4. 確認 RWD（測試 375px 與 1200px）
5. Merge 到 `main` 觸發部署
