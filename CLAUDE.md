# CLAUDE.md

給在本 repo **開發／維護這個 skill** 的 AI。終端使用者怎麼用見 `README.md`，skill 執行邏輯見 `travel-plan-tw/SKILL.md`。

## 這是什麼

`travel-plan-tw`——台灣版旅遊行程視覺化 Skill，把行程變成單檔、離線可讀、手機優先的 HTML（互動地圖＋每日時間軸＋出發前提醒＋行前須知＋待選班次＋片區住宿）。改作自 `zexuanw958-svg/travel-plan-viz`（MIT），架構決策見 `docs/superpowers/specs/`。

## 架構紅線

- **模型不寫 HTML**：生成流程是「模型寫 trip.json → `build.js` 用固定樣板機械組裝」。這是本版最核心的省 token 設計，別改回「讓模型每次自己寫頁面」；也別把版面邏輯塞進 SKILL.md 叫模型現場發揮。
- **版面歸樣板、資料歸契約**：`assets/template.html` 是唯一的版面權威（含六主題與 RWD）；`references/page-contract.md` 是唯一的資料契約權威。改了 `render.js` 的欄位或 class，必須同步契約與樣板 CSS。
- **引擎純函式可測**：`reminders.js`、`map.js` 純函式部分、`render.js` 全部、`ics.js`、`build.buildHTML`、`validate.js` 都有單元測試。改動必跑 `node --test test/*.test.js`。
- **行程邏輯檢核別退化**：validate 2.0 的公休撞期、時間軸順序、營業時間撞期是 ERROR 級（頁面自我矛盾），步行距離是 WARNING（啟發式）。解析不了的字串（「除夕休」）要跳過不誤殺——收緊規則前先想清楚誤殺率。
- **頁面端 JS 只做增強**：地圖、行事曆下載、旅途中模式（今天高亮、打卡）、SVG 離線備援都是漸進增強，內文在 build 時已預渲染，JS 全掛頁面仍可讀。別把必要內容改成 JS 才渲染。
- **座標一律 WGS-84**：Google 地圖與維基百科的座標即是。`gcj02ToWgs84` 保留給中國行程用（中文網路來源常是 GCJ-02），別刪；台灣座標不用轉，`isInTaiwanBBox` 把台灣排除在中國偏移區外，也讓台灣點位的地圖連結維持 Google 優先——別「簡化」掉這個判斷。
- **`escapeHTML` 在 map.js 與 render.js 各有一份，是刻意重複**：map.js 要內聯進瀏覽器頁面、render.js 只跑 Node，兩檔必須各自獨立，別合併去重。
- **資料與呈現分離**：完整 trip JSON 以 `<script id="trip-data" type="application/json">` 內嵌成品，迭代修改讀這塊 JSON 重跑 build，不反解析 DOM。
- **離線能力照實說**：「離線可讀」（文字可讀；地圖與圖片需連線、有降級），別寫成「完全離線可用」。
- **不查即時票價、不代訂**：即時資料只可能來自使用者已裝的官方 skill，責任歸該 skill，頁面註明來源、措辭中性。
- **文字全站台灣用語**：繁體、全形標點、說人話（具體、不空話）。禁用中國用語（信息／视频／打车／靠谱這類），提交前 grep 一次。

## 測試

```bash
node --test test/*.test.js                      # 全部單元測試（數量以 CI 綠燈為準）
node travel-plan-tw/assets/build.js samples/tainan-3d2n.trip.json -o /tmp/t.html
node travel-plan-tw/assets/validate.js /tmp/t.html   # 端到端
```

視覺回歸靠 `samples/` 手動看；改樣板 CSS 後用無頭瀏覽器截 375px 與 1280px 兩張確認（headless Chromium 直接 `--screenshot` 有 500px 最小寬限制，要真 375px 得用 Playwright 的 viewport 模擬）。

## 文件分層

- `README.md`——給使用者與路過的人（zh-TW）
- `INSTALL.md`——零基礎安裝指南
- `CLAUDE.md`（本檔）——給維護的 AI
- `docs/superpowers/specs|plans/`——設計文件與實作計畫（含取捨紀錄）
- `travel-plan-tw/`——skill 本體（SKILL.md 保持精簡，細節放 references/ 漸進揭露）
