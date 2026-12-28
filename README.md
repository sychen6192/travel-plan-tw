<div align="center">

# travel-plan-tw

**說一句「幫我排台南三天兩夜」，拿到一頁手機好讀的行程網頁**

[![tests](https://github.com/sychen6192/travel-plan-tw/actions/workflows/test.yml/badge.svg)](https://github.com/sychen6192/travel-plan-tw/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

<img src="docs/images/hero.png" alt="台南三天兩夜的行程頁，左邊是桌機畫面，右邊是手機畫面" width="860">

</div>

這是給 Claude 用的 skill。Claude 會去查營業時間、交通和票價，排好先跟你確認，再產出一個 HTML 檔。整份行程就在這個檔案裡，傳 LINE 給同行的人、存在手機、在沒有網路的山上都打得開。

先看成品：[示範網站](https://sychen6192.github.io/travel-plan-tw/)，或直接打開[台南 3 天 2 夜](https://sychen6192.github.io/travel-plan-tw/tainan-3d2n.html)、[沖繩 4 天 3 夜](https://sychen6192.github.io/travel-plan-tw/okinawa-4d3n.html)。

## 安裝

**Claude Code**，需要 Node.js 18 以上：

```
/plugin marketplace add sychen6192/travel-plan-tw
/plugin install travel-plan-tw@travel-plan-tw
```

**Claude 網頁版和桌面版**：到[下載頁](https://github.com/sychen6192/travel-plan-tw/releases/latest)抓 `travel-plan-tw.zip`，在 Skills 設定裡上傳。

詳細步驟、手動安裝、其他 AI 工具的裝法，都在[安裝指南](INSTALL.md)。

## 怎麼用

直接跟 Claude 說話就好。

> 幫我排台南三天兩夜，三月中出發，兩個大人，搭高鐵

它會先給你逐日計畫，你點頭才做成頁面。

> 這是朋友給我的東京行程，幫我做成網頁：Day 1 淺草寺、晴空塔……

照原本的順序做，發現撞到公休日或時間不夠會告訴你。

> （附上之前做的 HTML）第二天太趕，把美術館挪到第三天早上

只改你說的地方，前後的交通和待辦會跟著調整。

## 頁面裡有什麼

- **出發前**：待辦清單自動算出日期，例如高鐵哪天零點開賣、餐廳最晚哪天訂。還有打包清單、天氣、入境、付款方式、預算。
- **每一天**：景點、已經訂好的車班、用餐、交通、今晚住哪，排在同一條時間軸上。每一站有營業時間、公休日、票價、導航連結。
- **地圖**：每天一個顏色，號碼跟時間軸相同。離線時是照座標畫的示意圖，連上網路會換成可以縮放的地圖。
- **旅途中**：打開就看到現在在哪、接下來去哪，走過的可以打卡。
- **帶著走**：一鍵加入行事曆，開賣前半小時會響；也能直接列印。配色有六套。

<img src="docs/images/phone.png" alt="手機上的三個畫面：出發前待辦、每日時間軸、旅途中" width="860">

## 出頁面之前會先檢查

AI 排的行程最常出的錯，是把人排到公休日，或兩點之間根本來不及。所以組裝頁面的程式會先把整份行程對過一遍，對不上就不輸出：

```
✗ ERROR   days[1].slots[0]「奇美博物館」 排在 2027-01-06，但資料寫「週三休」（當天週三公休）。先重查營業日，資料可能過期了；真的沒開就換一天或換一個點
! WARNING days[0].slots[1]「安平古堡」 從上一站過來要 25 分鐘，離上一站結束只有 10 分鐘
! WARNING 待辦「奇美博物館預約」的截止日 2026-12-22 已經過了，改成現在還做得到的事，或拿掉並告訴使用者

沒有輸出檔案：先修好上面 1 條 ERROR 再跑一次。
```

它也會檢查打烊時間、哪家店漏查公休、座標有沒有抄錯城市、要預訂的點有沒有排進待辦。看不懂的營業時間會跳過，不會亂擋。

## 先說清楚

- **內容是 AI 查的，會有錯。** 票價和營業時間隨時在變，出發前請到官方網站再確認一次。頁面上有同樣的提醒。
- **不查即時票價，也不代訂。** 班次和房價是參考，訂票請到官方平台。
- **iPhone 直接點開 HTML 是預覽模式。** 內容、連結、示意圖都看得到，打卡、倒數和互動地圖要從網址打開才會動。
- **隱私**：沒有後端，也沒有追蹤。連上網路時，頁面只向地圖和照片的來源抓檔案。打卡和勾選存在你自己的瀏覽器。行程內容就寫在 HTML 裡，拿到檔案的人都看得到。

## 運作方式

```
你說的話
  → Claude 查證、排順序、寫 trip.json        照 references/ 裡的調研指南與資料契約
  → assets/build.js 檢核，再套進固定樣板      不靠模型寫 HTML，每次版面都一樣
  → 行程.html、行程.ics
```

Claude 只寫資料，不寫版面。以台南那份範例來說，它寫約 14 KB 的資料，程式組出約 125 KB 的頁面，之後要改行程，也只動那份資料。

## 開發

```bash
npm test
```

不用安裝任何套件。瀏覽器實測、專案結構和常見改動的做法，在 [CONTRIBUTING.md](CONTRIBUTING.md)；設計取捨在 [docs/superpowers/specs](docs/superpowers/specs/2026-08-13-travel-plan-tw-design.md)；每一版改了什麼，看 [CHANGELOG.md](CHANGELOG.md)。

## 授權與致謝

[MIT](LICENSE)，可以商用，保留授權檔裡的兩行著作權聲明就好。

改作自 [zexuanw958-svg/travel-plan-viz](https://github.com/zexuanw958-svg/travel-plan-viz)（MIT）。資料與畫面分離、先檢核再交付的想法都來自原作。圖示取自 [Lucide](https://lucide.dev)，地圖與照片的來源和使用條件列在[第三方素材](travel-plan-tw/THIRD_PARTY_NOTICES.md)。

---

## English

`travel-plan-tw` is a Claude skill for travellers from Taiwan. Ask for a trip in Mandarin and Claude researches opening hours, transport and prices, confirms a day-by-day plan with you, then produces a single HTML file: a timeline, a route map, a booking checklist with real dates, an entry and packing guide, and a calendar export. It opens from a phone with no signal.

Claude only writes the data. A zero-dependency Node script checks it for closed days, impossible transfers and missed booking deadlines, refuses to build a page that contradicts itself, and assembles the HTML from a fixed template.

Install in Claude Code with `/plugin marketplace add sychen6192/travel-plan-tw`, then `/plugin install travel-plan-tw@travel-plan-tw`. The page text is Traditional Chinese. MIT licensed, adapted from [travel-plan-viz](https://github.com/zexuanw958-svg/travel-plan-viz).
