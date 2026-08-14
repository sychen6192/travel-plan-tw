# travel-plan-tw 實作計畫

- 日期：2026-08-13
- 依據：`../specs/2026-08-13-travel-plan-tw-design.md`
- 原則：每個 Task 有明確產出與驗證方式；引擎先行、樣板次之、文件最後；全程 zh-TW。

## Task 1：reminders.js——截止日計算

- 產出：`travel-plan-tw/assets/reminders.js`。`computeReminders(startDateISO, items)` 回傳依截止日排序的 `{item, leadDays, deadline}`；UTC 運算避免時區偏移。渲染函式不放這裡（渲染統一歸 render.js）。
- 驗證：`test/reminders.test.js`——一般案例、同日排序穩定、leadDays 0、跨月跨年。

## Task 2：map.js——導航連結與地圖初始化

- 產出：`travel-plan-tw/assets/map.js`。
  - `buildNavLink(lat, lng, label, ua)`：iOS 給 Apple Maps https，其餘給 `geo:`。
  - `buildMapAppLinks(lat, lng, label)`：**Google 地圖優先**；點位落在中國 bbox 時回傳〔高德、Google〕（Google 在中國不可用，高德要在前）。
  - `gcj02ToWgs84(lat, lng)`：保留原版演算法；境外原樣回傳。
  - `initTravelMap(elementId, points, opts)`：編號 divIcon、依序虛線、彈窗含名稱／時間／導航連結；`opts.tileUrl` 可換磚源。
  - `escapeHTML` 自帶一份（與 render.js 各自獨立，Node require 與瀏覽器內聯互不依賴）。
- 驗證：`test/map.test.js`——UA 分流、境內外連結順序與 `coordinate=wgs84` 參數、GCJ 轉換（北京點位移、台北點不動）、routeCoordinates。

## Task 3：render.js——trip JSON → 區塊 HTML（純字串）

- 產出：`travel-plan-tw/assets/render.js`。每個區塊一個純函式（`renderHeader`、`renderChecklist`、`renderPreTrip`、`renderTransport`、`renderHotels`、`renderDisclaimer`、`renderDay`、`renderTips`、`renderSources`），`renderBody(trip)` 組合全部；所有使用者資料經 `escapeHTML`；可選欄位缺就不渲染、不留空塊。
- 驗證：`test/render.test.js`——各區塊給最小資料與完整資料各驗一次；XSS 跳脫（`<script>` 進資料不得出現在輸出）；可選欄位缺席不產生空標籤；訂票徽章與已預訂標記出現。

## Task 4：template.html——設計系統與六主題

- 產出：`travel-plan-tw/assets/template.html`。佔位符：`{{TITLE}}`、`{{THEME}}`、`{{BODY}}`、`{{TRIP_JSON}}`、`{{MAP_JS}}`（實作定案：boot JS 屬版面增強、直接寫死在樣板裡，不設 `{{BOOT_JS}}` 佔位符）。完整 CSS 設計系統：tokens、六主題（`html[data-theme=…]`）、RWD 斷點（≥768px 加寬 920px、卡片網格）、圖片固定比例 + onerror 降級、徽章系統、Leaflet 容器樣式。瀏覽器端只跑：地圖初始化（讀 trip-data）+ 清單勾選狀態存 localStorage。
- 驗證：併入 Task 5 的 build 測試與 Task 8 的截圖檢視。

## Task 5：build.js——機械組裝 CLI

- 產出：`travel-plan-tw/assets/build.js`。用法 `node build.js <trip.json> [-o out.html] [--theme name]`。流程：讀 trip → `renderBody` 預渲染 → 注入樣板 → 內嵌 trip JSON（跳脫 `</script`）→ 內聯 map.js → 未給 `-o` 時輸出以行程標題命名的檔案（實作定案：`<標題>.html`，標題本身已含「N 天 N 夜」，再加後綴是冗字）。主題未指定時依行程標題雜湊輪替六主題（同行程重跑結果穩定）。
- 驗證：`test/build.test.js`——組出的 HTML 含 trip-data 可解析、data-theme 正確、內聯了 `initTravelMap`、`</script>` 注入攻擊被跳脫。

## Task 6：validate.js——契約機械檢核

- 產出：`travel-plan-tw/assets/validate.js`。CLI `node validate.js <成品.html>`。ERROR：缺 title／startDate 格式錯／缺免責聲明／days 空／slot 缺座標／座標越界（抓經緯度寫反）／缺 trip-data／JSON 解析失敗／缺 Leaflet 或 initTravelMap／缺 @media。WARNING：座標離群（>3° 疑查錯城市）、缺行前須知／住宿／交通、免責聲明疑似只在 JSON 沒渲染進內文、圖片缺 onerror。
- 驗證：`test/validate.test.js`——好資料通過、各壞資料命中對應訊息。

## Task 7：skill 文件（SKILL.md／page-contract.md／research-guide.md）

- 產出：
  - `SKILL.md`：frontmatter（name、觸發詞充分的 description）＋精簡工作流：判斷模式 A/B → 調研（指路 research-guide）→ 寫 trip.json（指路 page-contract）→ `node build.js` → `node validate.js` → 告知使用者可把 HTML 丟回來改。目標 <120 行。
  - `references/page-contract.md`：trip 完整欄位契約（台灣化：`transport.kind`、`preTrip.entry`、NT$ 範例）＋硬性約束。
  - `references/research-guide.md`：聯網調查指南（台灣生態系：中央氣象署、高鐵早鳥 28 天、連假疏運、入境準備、Google 地圖）＋第三方 skill 通用適配三鐵律＋圖片 200 驗證。
- 驗證：SKILL.md 行數 <120；三份文件無簡體字、無中國用語（grep 檢查）；契約與 render.js 欄位一致。

## Task 8：端到端範例（台南 3 天 2 夜）

- 產出：`samples/tainan-3d2n.trip.json` + `samples/tainan-3d2n.html`。高鐵早鳥提醒、花園夜市只開四六日的排程邏輯、牛肉湯早餐、奇美博物館預約。圖片走 Wikimedia Special:FilePath 並逐一 curl 驗 200，失敗就拿掉走降級。
- 驗證：validate 零 ERROR；Playwright 375px／1280px 截圖人工檢視；`node --test` 全綠。

## Task 9：門面文件與授權

- 產出：`README.md`（zh-TW，含改作聲明與原版致謝）、`INSTALL.md`（零基礎安裝：Claude Code／Codex）、`CLAUDE.md`(維護紅線)、`LICENSE`（MIT，保留原作者聲明）、`.gitignore`。
- 驗證：連結有效、無簡體殘留。

## Task 10：自我審查與收尾

- 全部測試綠；`grep -rP "[\p{Han}]" --include="*.md" | grep -E "(信息|视频|软件|反馈|默认|支持列表|打车|出租车|靠谱|立马)"` 之類的簡體／中國用語掃描；行內再人工抽查。
- Commit 分主題（engines／template／skill docs／samples／facade），push 到 `claude/travel-plan-viz-taiwan-1utcfc`。

## 里程碑順序

1 → 2 → 3 →（4 與 3 交叉調整 class 命名）→ 5 → 6 → 7 → 8（發現問題回修 3–6）→ 9 → 10
