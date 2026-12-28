# CLAUDE.md

給在本 repo **開發／維護這個 skill** 的 AI。終端使用者怎麼用見 `README.md`，skill 執行邏輯見 `travel-plan-tw/SKILL.md`，貢獻流程見 `CONTRIBUTING.md`。

## 這是什麼

`travel-plan-tw`——台灣版旅遊行程視覺化 Skill，把行程變成單檔、離線可讀、手機優先的 HTML（地圖＋每日時間軸＋出發前待辦＋行前須知＋交通票券＋住宿＋預算）。改作自 `zexuanw958-svg/travel-plan-viz`（MIT），架構決策見 `docs/superpowers/specs/`。

## 架構紅線

- **模型不寫 HTML**：生成流程是「模型寫 trip.json → `build.js` 檢核後用固定樣板機械組裝」。這是本版最核心的省 token 設計，別改回「讓模型每次自己寫頁面」；也別把版面邏輯塞進 SKILL.md 叫模型現場發揮。
- **版面歸樣板、資料歸契約**：`assets/template.html` 是唯一的版面權威（含六主題與 RWD）；`references/page-contract.md` 是唯一的資料契約權威，`assets/schema.js` 是它的機器可讀版。改欄位要三處一起動：契約範例、`schema.js`、`test/fixtures/trip.js`（`contract.test.js` 會對）；改 class 要同步樣板 CSS（`template.test.js` 會雙向對）。
- **引擎純函式可測**：`parse`、`schema`、`wording`、`reminders`、`ics`、`render`、`validate`、`map.js` 除 `initTravelMap` 外、`build.buildHTML` 都有單元測試；`page.js` 與互動地圖由 `test/e2e/` 用真瀏覽器測。改動必跑 `node --test test/*.test.js`，動到頁面端 JS 或版面再跑 `npm run e2e`。
- **skill 本體零相依**：`travel-plan-tw/` 裡只用 Node 內建模組，Node 18 就要跑得動。Playwright 這類套件只准出現在 `test/e2e/`。
- **行程邏輯檢核別退化**：公休撞期、時間軸順序、營業時間撞期是 ERROR 級（頁面自我矛盾），其他啟發式規則是 WARNING。解析不了的字串（「除夕休」），以及看得懂但語意比「每週整天」窄的（「週三晚上休」「每月第二個週三休」），都要跳過不誤殺——收緊規則前先想清楚誤殺率。
- **頁面端 JS 只做增強**：互動地圖、旅途中面板、勾選、打卡都是漸進增強，內文與示意路線圖在 build 時已預渲染，JS 全掛頁面仍可讀（iPhone 從檔案點開就是這種情況）。別把必要內容改成 JS 才渲染。
- **圖磚供應商不能隨便換**：頁面多半從 `file://` 打開，瀏覽器不送 Referer，OSM 官方圖磚會擋、CARTO 要金鑰。`map.js` 的 `BASE_LAYERS` 只收公開免 key、不看 Referer、允許這種用法的來源，並照要求標示出處；載不到要能換下一家，最後退回示意圖。
- **CDN 檔案釘版本加 SRI**：`page.js` 的 `LIB` 升版時，版本號和 sha384 一起換，再跑 e2e（雜湊不符瀏覽器會拒收，測試就會紅）。
- **座標一律 WGS-84**：Google 地圖與維基百科的座標即是。`gcj02ToWgs84` 保留給中國行程用（中文網路來源常是 GCJ-02），別刪；台灣座標不用轉，`isInTaiwanBBox` 把台灣排除在中國偏移區外，也讓台灣點位的地圖連結維持 Google 優先——別「簡化」掉這個判斷。`isInChina` 用的是簡化過的邊界，`map.test.js` 有一份邊境城市對照表，改邊界要讓它全過。
- **HTML 跳脫在 map.js（`escapeHTML`）與 render.js（`esc`）各有一份，是刻意重複**：map.js 要內聯進瀏覽器頁面、render.js 只跑 Node，兩檔必須各自獨立，別合併去重。
- **資料與呈現分離**：完整 trip JSON 以 `<script id="trip-data" type="application/json">` 內嵌成品，迭代修改用 `extract.js` 取回這塊 JSON 重跑 build，不反解析 DOM。舊版產的 HTML 也要讀得回來。
- **照片只收 Wikimedia Commons**，而且一定標作者與授權。
- **離線能力照實說**：「離線可讀」（文字與示意圖看得到；互動地圖與照片需連線、有降級），別寫成「完全離線可用」。
- **不查即時票價、不代訂**：即時資料只可能來自使用者已裝的官方 skill，責任歸該 skill，頁面註明來源、措辭中性。
- **文字全站台灣用語**：繁體、全形標點、說人話（具體、不空話）。禁用中國用語（信息／视频／打车／靠谱這類），提交前 grep 一次；`assets/wording.js` 會檢查行程資料，不檢查文件。

## 測試

```bash
npm test                      # 全部單元測試，含範例與文件的一致性（數量以 CI 綠燈為準）
npm run samples               # 動到 assets/ 或 samples/*.trip.json 後，重新產生範例 HTML
npm run e2e                   # 真瀏覽器實測，要先裝的套件寫在 test/e2e/page.e2e.js 開頭
```

視覺回歸靠 `samples/` 手動看；改樣板 CSS 後用無頭瀏覽器截 375px 與 1280px 兩張確認（headless Chromium 直接 `--screenshot` 有 500px 最小寬限制，要真 375px 得用 Playwright 的 viewport 模擬）。

## 發版

版本號有五處要一致：`.claude-plugin/plugin.json`、`.claude-plugin/marketplace.json`、`package.json`、`SKILL.md` 的 `metadata.version`、`CHANGELOG.md` 最上面那段（`repo.test.js` 會對）。改完合併到 main，到 Actions → release 按 Run workflow，`release.yml` 會打標籤、打包 skill 附到 GitHub Release；在電腦上推 `v2.0.0` 這樣的標籤也一樣。雲端工作階段推不了標籤，要請使用者按。

## 文件分層

- `README.md`——給使用者與路過的人（zh-TW）
- `INSTALL.md`——零基礎安裝指南
- `CONTRIBUTING.md`——想幫忙改的人
- `CLAUDE.md`（本檔）——給維護的 AI
- `docs/superpowers/specs|plans/`——設計文件與實作計畫（含取捨紀錄）
- `travel-plan-tw/`——skill 本體（SKILL.md 保持精簡，細節放 references/ 漸進揭露）。這個資料夾會單獨打包，授權檔要跟著它走
