<div align="center">

# 🗺️ travel-plan-tw

**說一句「幫我排台南三天兩夜」，就拿到一頁好看、離線可讀、手機優先的行程網頁**

互動地圖 ・ 每日時間軸 ・ 出發前訂票提醒 ・ 行前須知 ・ 待選班次 ・ 片區住宿

台灣版的旅遊行程視覺化 Skill，給 Claude Code 使用（Codex 等其他 Agent 也裝得起來）

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![output: single-file HTML](https://img.shields.io/badge/output-single--file%20HTML-ff7a59?style=flat-square)](#產出長什麼樣)
[![tests](https://img.shields.io/badge/tests-38%20passing-brightgreen?style=flat-square)](#測試)

</div>

---

## 這是什麼

`travel-plan-tw` 是一個 Claude Code Skill。你只要說「幫我排大阪五天四夜」或丟一份現成行程給它，它就會聯網調研、跟你確認計畫，然後產出一個**單檔 HTML 行程頁**：手機隨時打開、文字行程離線可讀、整頁可截圖存相簿，之後把檔案丟回來就能繼續改行程。

改作自 [zexuanw958-svg/travel-plan-viz](https://github.com/zexuanw958-svg/travel-plan-viz)（MIT）。原版的工程底子非常好，但語言與生態系是給中國使用者設計的；這個版本針對台灣使用者重新開發，並把生成架構改成更省 token 的固定樣板方案（見下方原理）。

## 跟原版差在哪

| | 原版 travel-plan-viz | 台灣版 travel-plan-tw |
| :-- | :-- | :-- |
| 語言 | 簡體、中國用語 | 繁體台灣用語、全形標點 |
| 生成方式 | 模型每次從零寫整頁 HTML（約 66 KB） | 模型只寫 trip.json（約 15 KB），`build.js` 機械組裝——**省下約七成輸出 token**，版面每次都穩 |
| 設計 | 依賴外部設計 skill，沒裝才用內建準則 | 設計系統直接做進樣板，六套主題輪替 |
| 地圖連結 | 高德優先 | Google 地圖優先；中國行程才附高德 |
| 交通區塊 | 只有航班 | 航班／高鐵／台鐵／客運／渡輪（國內遊主力是高鐵台鐵） |
| 在地常識 | 八達通、內地卡、飛豬滴滴 | 悠遊卡、高鐵早鳥 28 天、連假疏運、夜市開市日、入境準備（Visit Japan Web 這類） |
| 幣值 | 人民幣 | NT$；出國附當地幣別與台幣換算參考 |

保留原版的關鍵資產：資料與呈現分離（trip JSON 內嵌成品頁）、契約機械檢核、WGS-84 座標紅線與 GCJ-02 轉換（去中國玩用得到）、誠實的「離線可讀」表述、涵蓋全部資訊的免責聲明。

## 怎麼用

裝好之後（見 [INSTALL.md](INSTALL.md)），在 Claude Code 裡直接說：

- 「幫我排台南三天兩夜」——從頭規劃，先在對話裡跟你確認逐日計畫，確認後才出頁面。
- 「這是我的東京行程（貼上文字），幫我做成網頁」——直接視覺化，順便給你幾條克制的建議。
- 「（丟回之前產的 HTML）第二天太趕，把美術館挪到第三天」——改內嵌資料重新組裝，秒級完成。

## 產出長什麼樣

看 [`samples/tainan-3d2n.html`](samples/tainan-3d2n.html)（瀏覽器直接開）。內容包含：出發前待辦（依截止日排序、可勾選且記得住）、行前須知、交通票券（已訂高亮、待選標示）、住宿片區三檔價位、互動地圖（編號點位、依序虛線、點開導航）、每日時間軸（營業時間、公休日、門票、點對點交通、季節限定、訂票徽章）、每日必吃與實用提醒。

## 原理

```
你的一句話
  → 聯網調研（references/research-guide.md 的台灣生態系指南）
  → 產出 trip.json（references/page-contract.md 的資料契約）
  → node assets/build.js   固定樣板 + 資料 → 單檔 HTML（模型不寫任何 HTML）
  → node assets/validate.js 機械檢核（欄位、座標越界／離群、必要區塊）
```

易錯的機械邏輯全部固化成可測試的純 JS：`reminders.js`（截止日計算）、`map.js`（Leaflet、導航連結、GCJ-02 轉換）、`render.js`（資料→HTML）、`build.js`（組裝）、`validate.js`（檢核）。視覺放在 `template.html` 的設計系統：行動優先、桌面 RWD、六套主題、圖片與地圖離線優雅降級。

## 測試

```bash
node --test test/*.test.js
```

38 個測試涵蓋日期計算、導航連結境內外分流、GCJ-02 轉換、各區塊渲染與 XSS 跳脫、組裝與注入防護、契約檢核規則。

## 開發文件

本專案照 superpowers 流程開發，設計決策與取捨都寫在：

- [`docs/superpowers/specs/2026-08-13-travel-plan-tw-design.md`](docs/superpowers/specs/2026-08-13-travel-plan-tw-design.md)——為什麼重做、架構取捨
- [`docs/superpowers/plans/2026-08-13-travel-plan-tw.md`](docs/superpowers/plans/2026-08-13-travel-plan-tw.md)——分任務實作計畫

## 授權與致謝

MIT。改作自 [zexuanw958-svg/travel-plan-viz](https://github.com/zexuanw958-svg/travel-plan-viz)（MIT），感謝原作者把混合架構、契約檢核這些好設計開源出來。
