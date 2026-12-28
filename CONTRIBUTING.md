# 一起改進

回報問題、補一條檢核規則、修一個錯字都歡迎。改動比較大的話，先開 issue 講一下想法，免得白做工。

## 開發環境

只要 Node.js 18 以上，不用安裝任何套件：

```bash
npm test
```

想連瀏覽器一起測（版面、離線、互動地圖），再多裝這些：

```bash
npm install --no-save playwright leaflet@1.9.4 maplibre-gl@5.24.2 @maplibre/maplibre-gl-leaflet@0.1.4
npx playwright install chromium
npm run e2e
```

## 東西放在哪

| 位置 | 內容 |
| :-- | :-- |
| `travel-plan-tw/SKILL.md` | 給 Claude 看的流程 |
| `travel-plan-tw/references/` | 資料契約、調研指南，需要時才讀 |
| `travel-plan-tw/assets/template.html` | 版面與六套配色，只有 CSS 和骨架 |
| `travel-plan-tw/assets/render.js` | 資料變成 HTML |
| `travel-plan-tw/assets/validate.js`、`parse.js` | 檢核規則，以及看懂「週三休」「平日 11:00–21:00」的解析器 |
| `travel-plan-tw/assets/map.js`、`page.js` | 會嵌進頁面、在瀏覽器裡跑的程式 |
| `samples/` | 兩份完整範例，HTML 由 `npm run samples` 產生 |

動手前先看 [`CLAUDE.md`](CLAUDE.md) 的「架構紅線」，那裡寫了哪些設計是刻意的。

## 常見的改動

**檢核誤判或漏抓。** 先在 `test/parse.test.js` 或 `test/logic.test.js` 加一個會失敗的案例，用真實的營業時間字串，再改程式。原則是看不懂就跳過：漏報一條，使用者還有機會自己發現；誤擋一次，他就不再相信檢核了。

**新增資料欄位。** `schema.js`、`references/page-contract.md` 的範例、`test/fixtures/trip.js` 要一起加，測試會確認三邊一致。

**改版面。** 改完跑 `npm run samples` 重新產生範例，並附上 375px 和 1280px 的截圖。文字對比由測試把關，六套配色都要過。

**文字。** 全站用台灣用語和全形標點，`npm test` 會檢查範例裡的用語。

## 送 PR 之前

- `npm test` 全過
- 動到 `assets/` 有跑 `npm run samples`
- 使用者感覺得到的改動，寫進 `CHANGELOG.md`

送出的程式碼會以本專案的 [MIT 授權](LICENSE)釋出。
