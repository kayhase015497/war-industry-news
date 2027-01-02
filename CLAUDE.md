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
├── rewind-2026/                # 2026 Rewind 升級版「走廊、管道與絲路」主題版：真實地形 3D 地球＋沙盤（舊版 year-review-2026 保留）
│   ├── scripts/                    # build-data（沿用舊版 manifest）、bake-terrain（烘焙高程與向量）
│   ├── terrain/                    # 烘焙好的地形素材（已提交，每張地圖一組 webp＋json）
│   └── dist/                       # 建置產出（需手動 build 後提交）
├── cuba-sandtable/             # 古巴報導專用 3D 沙盤（單一 HTML，複製自 rewind-2026，獨立維護）
├── iran-sandtable/             # 美以空襲與伊朗反擊 3D 攻防沙盤（自動播放，單一 HTML，獨立維護）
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

## 戰場／資源地圖製作流程（war-map，最常見的工作）

使用者貼上新聞稿（文字或截圖）→ 做成 `siterep.html?d=<slug>` 地圖。範例可參考 `war-map/data/` 內近期檔案。

### 步驟
1. 建立 `war-map/data/<主題>_<YYYYMMDD>.json`（日期＝新聞日；稿件沒寫日期就用當天），用 `python3 -I -c "import json; json.load(open(...))"` 驗證。
2. 用 Playwright 載入 `http://localhost:8768/war-map/siterep.html?d=<slug>` 截圖確認（桌機 1200×760、手機 iPhone 13）。沙盒擋 cdnjs／OSM 底圖，需把 Leaflet 改走 `npm pack leaflet@1.9.4` 的本機檔，底圖不會載入屬正常。
3. 登錄到 `year-review-2026/manifest.json`（`maps.<slug>` 設 `category`：conflict／military／energy／minerals／corridor／disaster／reference；有戰役鏈再加 `series`），然後 `cd year-review-2026 && npm install && npm run build`，提交 `public/` 與 `dist/`。接著 `cd ../rewind-2026 && npm install && npm run build`，提交 `public/`、`terrain/`、`dist/`（只會補烘新地圖的地形，需要網路）。
4. commit → push → 開 PR。**merge 等使用者說「merge」才做**（預設 squash；使用者說「不用 squash」就用 plain merge）；使用者若明講「做好直接 PR Merge」才一氣呵成。
5. 回報時附：內容摘要、「請注意」（示意範圍、概略座標、稿件未提供的資訊）、嵌入碼，最後問要不要 merge。

### 嵌入碼格式
```html
<figure style="margin:0">
  <iframe src="https://kayhase015497.github.io/war-industry-news/war-map/siterep.html?d=<slug>" width="100%" height="600" style="border:none;display:block" loading="lazy" allowfullscreen title="…地圖"></iframe>
  <figcaption style="font-size:0.8em;color:#666;margin-top:4px">主題(日期)｜底圖 © OpenStreetMap｜來源:…、張威翔製圖</figcaption>
</figure>
```

### JSON 格式重點（`siterep.html`）
- 頂層：`meta`（title／titleEn／subtitle／date／status／theme／sources）、`map`、`infoPanel`、`polygons`、`lines`、`locations`、`legend`；`polygons`／`lines` 沒有也要給 `[]`。
- `meta.status`：breaking／ongoing／resolved／resource／reference；`meta.theme`：orange／blue／red／green（使用者會指定「UI 紅色系」等）。
- 座標一律 `[lat, lng]`。標記 `type`：confirmed（紅色脈衝）、capital／city（黃）、possible（藍）、other（綠）；可加 `shape`（triangle／square／circle）。
- 多邊形：`points`、`fillColor`、`fillOpacity`、`borderColor`、`borderWeight`；線：`points`、`color`、`weight`、`dashArray`；兩者皆可帶 `popup`（title／tag／tagClass／desc／source）。
- **視野**：桌機只要有 `map.bounds` 就用 `fitBounds`（`center`／`zoom` 被忽略）；手機用 `map.mobile.{center,zoom}`。要指定初始鏡頭就調 `bounds`。
- 內容要精簡時（使用者說「字不用太多」）資訊面板只留 2～3 段。

### 內容與用語慣例
- 繁體中文；現今的中華人民共和國用「中國大陸」或「大陸」，不單用「中國」；葉門 Houthi 稱「青年運動」；採台灣慣用國名（喬治亞、亞塞拜然…）；Gulf 一律寫「波灣」（國家、地區）或「波斯灣」（水域），不寫「海灣」；人名、地名優先用使用者稿件裡的譯名，使用者說「人名翻譯用我的」就完全照用。
- 精確位置稿件沒給時，一律標「⚠️ 座標為概略位置」；範圍、路線、分區若為推測，彈窗與圖例都寫「示意」，不要畫得像官方邊界；稿件沒提到的資訊（運輸路線、發射點等）不要自行補寫，截斷的稿件只整理看得到的部分。
- **日期寫明確的「幾月幾日」**，不寫「今（5日）」「本週」「週六」「上週」等相對時間（地圖會長期保留）；稿件只寫相對時間時，換算或搜尋出實際日期。
- 使用者要求「實心填充」國境／省／礦區時用 `polygons`；要區分的區域用不同色塊與圖例。
- 國界、行政區資料：Natural Earth admin1（`https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson`，約 40 MB，放暫存目錄）或 npm `world-atlas`；用 shapely 簡化（本機以 `python3.13` 才有 shapely）；舊省界可能與現行行政區不同（例如剛果舊加丹加省），需註明。

### Git 與部署注意
- 在 Claude Code session 指定的 branch 開發；上一個 PR 還沒 merge 時，新工作會疊在同一個 PR 上，需更新 PR 標題與說明。
- GitHub 內建 MCP 工具已停用，改用 `gh api`（REST；`gh pr` 之類走 GraphQL 的指令不能用）。commit 與 PR 末尾附 Claude 署名（依 session 提示）。
- Pages 部署偶爾出現「Multiple artifacts named github-pages」或「Fetching artifact metadata failed」（常伴隨「No artifacts named github-pages」）：這是 GitHub 端暫時性問題（artifact 上傳後過幾秒才查得到；`static.yml` 已加入等待 20 秒與自動重試一次），不要連按 Re-run（會越重跑越卡）；改用新的 push 觸發。Claude 無權限重跑或 dispatch workflow（403）。

## 年度特輯：全球戰區地球儀

- **網址**：`/year-review-2026/dist/index.html`（內嵌建議 `height="600"`；`?debug=1` 顯示後端／FPS，`?renderer=webgl|webgpu|none` 強制後端）
- 新增或修改 `war-map/data/*.json` 後：`cd year-review-2026 && npm install && npm run build`，提交 `public/` 與 `dist/`（目前不改 CI）
- 分類、多版本（`variants`）、相關圖（`related`）、戰役鏈（`series`）、導覽精選（`featured`）、排除項目皆在 `manifest.json`；詳見 `PLAN.md`

## 2026 Rewind 走廊、管道與絲路（升級版）

- **網址**：`/rewind-2026/dist/index.html`（內嵌建議 `height="600"`）；舊版 `year-review-2026/` 並存，兩版共用 `year-review-2026/manifest.json`，只需維護一份
- 參數：`#<slug>` 直接開某張沙盤；`?mode=tour` 主題導覽、`?full=1` 蓋板內使用（單指可操作、隱藏全螢幕鈕）、`?menu=0` 跳過主選單；`?q=high|mid|low` 指定畫質、`?debug` 顯示 FPS、`?renderer=none` 純清單
- **收錄範圍**由 `theme.json` 決定：只收歷史路線、走廊、能源、礦產、災害。戰事衝突與軍事類**地圖**一律隱藏（使用者決定：事件沒有從頭追到尾，停在某一天會讓讀者誤會還沒結束）；`hide` 逐張隱藏、`move` 改主題、`tour` 為四章導覽順序、`related` 補相關圖。舊版仍收錄全部地圖。戰事類新地圖不必重建這一版
- **主選單四項**：主題導覽、自由探索、全球軍事基地（`?mode=bases`，依營運國篩選，資料同舊版 `bases.json`，也可在圖層疊到其他地圖；光柱與光點用 `baseVert`／`beamFrag`／`baseFrag`，單根亮度刻意壓低以免密集區過曝）、全球核試爆（`?mode=nuclear`，以疊層開啟 `nuclear-globe/`）；兩者都有「回主選單」按鈕
- 導覽中按「停下細看」、點標記或改選其他地圖時會保留進度，出現「繼續導覽」（從下一張接續）；回主選單才清除
- **不放背景音樂**（使用者決定，避免授權與商業糾紛）
- **全螢幕蓋板嵌入碼**：範本與測試頁在 `rewind-2026/embed.html`，用 HTML `popover` 屬性，不需 JavaScript；封面圖 `rewind-2026/cover.jpg`
- 跨度 36 度以內的地圖升起沙盤（實際高程，依起伏自動誇張並在畫面標示倍率），更大的地圖直接畫在地球上；範圍計算在 `scripts/region.mjs`
- 內容原則：路線標題寫明「→」才顯示流動方向，標題寫明無人機／飛彈／空運等才升成弧線（`src/config.js`）；使用者決定**不要遊戲功能**（分數、職階、挑戰、解鎖），也不做爆炸、擊殺等效果
- 架構：three.js WebGL2（`WebGLRenderer`＋GLSL），`src/engine.js` 引擎、`src/shaders.js`、`src/main.js` 介面；國名在 `src/labels.json`
- 自寫 shader 不直接呼叫 `pow`／`smoothstep`，改用 `src/shaders.js` 的 `pw`／`ss`／`sq`：真實顯卡上負數次方會得到 NaN，經輝光擴散成整片黑，沙盒的軟體渲染看不出來

## 單篇報導用 3D 沙盤（`cuba-sandtable/`）

- 古巴 3D 沙盤：`/cuba-sandtable/dist/index.html`（單一 HTML，離線可開）；程式複製自 `rewind-2026/`，**兩者獨立，互不影響**
- 內容與 2D 共用 `war-map/data/cuba_us_strike_deployment_20261229.json`；3D 場景寫在該檔的 `scenes`（`id`／`label`／`region:[南,西,北,東]`／`text`），`siterep.html` 會忽略這個欄位
- `#strike`、`#strait`、`#cuba`、`#east`、`#bombers` 直接開場景；`?full=1` 供蓋板使用；全螢幕蓋板嵌入碼範本與測試頁在 `cuba-sandtable/embed.html`，封面圖 `cover.jpg`
- **小視窗版面**（寬 ≤700 且高 ≤460，class `is-mini`）：中時 App 會把蓋板鎖在文章內約 386×305 的框裡，此時改為「場景列＋整塊地圖＋底部說明列」，說明按鈕才展開文字；一般手機瀏覽器與桌機不套用
- 改資料後：`cd cuba-sandtable && npm install && npm run build`，提交 `src/assets/` 與 `dist/`
- 下一篇報導要用時：複製整個資料夾，改 `scripts/build-data.mjs` 的 `SLUG`、`src/files.js` 的場景 id、標題文字

## 自動播放攻防沙盤（`iran-sandtable/`）

- 2027年1月2日美以空襲與伊朗反擊：`/iran-sandtable/dist/index.html`（單一 HTML）；複製自 `cuba-sandtable/`，獨立維護
- 打開（或捲到畫面內）就自動播放，六段輪播：`#strike`、`#moab`、`#counter`、`#israel`、`#gulf`、`#oil`；點標記或「說明」會暫停，左下可播放／暫停
- 桌機右側說明**預設收合**（使用者決定，避免佔畫面），右上「說明」鈕或點標記才展開；收合時地圖上方留一句重點
- 內容與動畫腳本都在 `scripts/build-data.mjs`：`P` 標記、`maps` 各段文字與 `fx`（`drop` 正上方低空落下、開頭淡出、`arc` 弧線、`in` 自圖邊進入；`end`：`hit` 打擊／`claim` 單方聲稱的虛線圈／`intercept` 攔截）；`tables` 為地形範圍，多段可共用
- 內容原則：起飛基地未公布就不畫來向，打擊一律由目標正上方低空落下（使用者決定：不要從太空落下，也不要斜向飛入，以免被看成飛越伊拉克等鄰國）；反擊弧線共用示意起點，不標發射場；單方戰果一律用「聲稱」樣式；只有公布數量的才照數量畫
- 嵌入碼（內嵌自動播放＋全螢幕按鈕）範本在 `iran-sandtable/embed.html`；蓋板開啟時以 BroadcastChannel 讓內嵌版暫停
- 譯名依使用者定稿：穆吉塔巴、瓦希迪、阿瑞夫、卡利巴夫、埃傑伊、莫梅尼、賈利利、巴格瑞卡尼、阿拉奇、裴澤希齊揚；福爾多、法西島、塔斯尼姆社
- 自動換段時不可用 `scrollIntoView`（會捲動外層文章）
- 改內容後：`cd iran-sandtable && npm install && npm run build`，提交 `src/assets/` 與 `dist/`

## 社群分享短網址（OG 圖）

- 臉書等社群貼這三個：`/rewind/`、`/bases/`（軍事基地）、`/nuclear/`（核試爆）；各資料夾只有 `index.html`（OG 標籤＋轉址）與 `og.jpg`（1200×630）
- 臉書會快取預覽圖：改圖時請換檔名，或到 Facebook Sharing Debugger 重新抓取
- `siterep.html?d=` 的個別地圖由 JS 載入，爬蟲讀不到各自標題與圖；若要分享單張，需另做同樣的分享頁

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
