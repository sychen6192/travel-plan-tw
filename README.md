<div align="center">

# 🗺️ travel-plan-tw

**說一句「幫我排台南三天兩夜」，就拿到一頁好看、離線可讀、手機優先的行程網頁**

互動地圖 ・ 每日時間軸 ・ 出發前訂票提醒 ・ 行前須知 ・ 待選班次 ・ 片區住宿

台灣版的旅遊行程視覺化 Skill，給 Claude Code 使用（Codex 等其他 Agent 也裝得起來）

[![tests](https://github.com/sychen6192/travel-plan-tw/actions/workflows/test.yml/badge.svg)](https://github.com/sychen6192/travel-plan-tw/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![output: single-file HTML](https://img.shields.io/badge/output-single--file%20HTML-ff7a59?style=flat-square)](#產出長什麼樣)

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
| 在地常識 | 八達通、內地卡、飛豬滴滴 | 悠遊卡、高鐵早鳥 28 天、連假疏運、夜市開市日、入境準備（Visit Japan Web 這類）、周遊券建議 |
| 幣值 | 人民幣 | NT$；出國附當地幣別與台幣換算參考，另有預算試算區塊 |
| 行程檢核 | 欄位缺漏、座標越界／離群 | 再加**行程邏輯**：公休日撞期、時間軸順序、營業時間對不上（都是 ERROR 擋下）、步行距離合理性 |
| 離線時 | 文字可讀，地圖只剩一句「需連線」 | 文字可讀＋**SVG 示意動線圖**（build 時預渲染，離線也看得到路線） |
| 旅途中 | 靜態頁 | 行程當天自動高亮「今天」與現在時段、行程點可打卡劃掉（記在瀏覽器） |
| 行事曆 | 無 | 頁首一鍵下載 .ics，匯入 Google 行事曆 |
| 列印 | 無 | 黑白列印樣式（帶長輩的紙本場景） |
| 測試 CI | 只有 star 曲線圖的排程 | GitHub Actions 跑 64 個單元測試＋兩個範例端到端 |

保留原版的關鍵資產：資料與呈現分離（trip JSON 內嵌成品頁）、契約機械檢核、WGS-84 座標紅線與 GCJ-02 轉換（去中國玩用得到）、誠實的「離線可讀」表述、涵蓋全部資訊的免責聲明。

## 怎麼用

安裝只要兩行（其他裝法見 [INSTALL.md](INSTALL.md)）：

```
/plugin marketplace add sychen6192/travel-plan-tw
/plugin install travel-plan-tw@travel-plan-tw
```

然後在 Claude Code 裡直接說：

- 「幫我排台南三天兩夜」——從頭規劃，先在對話裡跟你確認逐日計畫，確認後才出頁面。
- 「這是我的東京行程（貼上文字），幫我做成網頁」——直接視覺化，順便給你幾條克制的建議。
- 「（丟回之前產的 HTML）第二天太趕，把美術館挪到第三天」——改內嵌資料重新組裝，秒級完成。

## 產出長什麼樣

瀏覽器直接開這兩個範例：

- [`samples/tainan-3d2n.html`](samples/tainan-3d2n.html)——國內範例：高鐵早鳥提醒、夜市開市日排程、牛肉湯早餐邏輯、預算試算
- [`samples/okinawa-4d3n.html`](samples/okinawa-4d3n.html)——出國範例：航班待選、Visit Japan Web 與駕照日文譯本、周遊券、日圓換台幣

內容包含：出發前待辦（依截止日排序、可勾選且記得住）、行前須知與周遊券、交通票券（已訂高亮、待選標示）、住宿片區三檔價位、預算試算、互動地圖（編號點位、依序虛線、點開導航與兩點間路線；離線退到 SVG 示意動線圖）、每日時間軸（營業時間、公休日、門票、點對點交通、季節限定、訂票徽章、打卡）、每日必吃、實用提醒，頁首還有一鍵加入行事曆。

## 原理

```
你的一句話
  → 聯網調研（references/research-guide.md 的台灣生態系指南）
  → 產出 trip.json（references/page-contract.md 的資料契約）
  → node assets/build.js   固定樣板 + 資料 → 單檔 HTML（模型不寫任何 HTML）
  → node assets/validate.js 機械檢核（欄位、座標、公休撞期、時間軸、營業時間、步行距離）
```

易錯的機械邏輯全部固化成可測試的純 JS：`reminders.js`（截止日計算）、`map.js`（Leaflet、導航與路線連結、GCJ-02 轉換）、`render.js`（資料→HTML＋SVG 動線圖）、`ics.js`（行事曆匯出）、`build.js`（組裝）、`validate.js`（契約與行程邏輯檢核）。視覺放在 `template.html` 的設計系統：行動優先、桌面 RWD、六套主題、列印樣式、圖片與地圖離線優雅降級。

## 測試

```bash
node --test test/*.test.js
```

64 個測試涵蓋日期計算、導航連結境內外分流、GCJ-02 轉換、公休日與營業時間解析、各區塊渲染與 XSS 跳脫、SVG 座標正規化、ICS 折行、組裝與注入防護、契約檢核規則。CI 於每次 push 全部重跑並對兩個範例做端到端 build → validate。想跑「有裝／沒裝 skill」的產出對比，題組在 [`evals/evals.json`](evals/evals.json)，配 skill-creator 的評測流程使用。

## 開發文件

本專案照 superpowers 流程開發，設計決策與取捨都寫在：

- [`docs/superpowers/specs/2026-08-13-travel-plan-tw-design.md`](docs/superpowers/specs/2026-08-13-travel-plan-tw-design.md)——為什麼重做、架構取捨
- [`docs/superpowers/plans/2026-08-13-travel-plan-tw.md`](docs/superpowers/plans/2026-08-13-travel-plan-tw.md)——分任務實作計畫

## 裝到其他 Agent

核心是指令＋純 JS，沒綁平台。Codex 等其他環境的裝法與通用移植提示詞見 [`travel-plan-tw/references/porting.md`](travel-plan-tw/references/porting.md)。

## 授權與致謝

MIT。改作自 [zexuanw958-svg/travel-plan-viz](https://github.com/zexuanw958-svg/travel-plan-viz)（MIT），感謝原作者把混合架構、契約檢核這些好設計開源出來。

---

## English

`travel-plan-tw` is a Claude Code skill for Taiwanese travellers: say "幫我排台南三天兩夜" and it researches the destination, confirms a day-by-day plan with you, then emits a single-file, offline-readable, mobile-first HTML itinerary — interactive map, daily timeline, pre-trip booking reminders, budget estimate, and one-tap calendar export.

Adapted from [zexuanw958-svg/travel-plan-viz](https://github.com/zexuanw958-svg/travel-plan-viz) (MIT) with a rearchitected pipeline: the model writes only a ~15 KB `trip.json` and a tested Node script assembles the page from a fixed template (six themes, RWD, print styles), cutting model output tokens by roughly 70% versus regenerating ~66 KB of HTML per trip. The validator also checks itinerary logic — closed-day clashes, timeline order, opening-hours conflicts, walking-distance sanity — not just data shape. Install with two commands in Claude Code (`/plugin marketplace add sychen6192/travel-plan-tw`, then `/plugin install travel-plan-tw@travel-plan-tw`), or symlink `travel-plan-tw/` into `~/.claude/skills/`; porting notes for other agents live in `travel-plan-tw/references/porting.md`.
