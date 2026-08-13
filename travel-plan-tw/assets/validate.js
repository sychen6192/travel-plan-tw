// 契約機械檢核：trip 資料結構 + 成品 HTML 是否符合 references/page-contract.md。
// 只驗「機械可判定」的事（欄位缺漏、座標越界／離群、必要區塊標記）；美感與文案不歸它管。
// ERROR 必須修，WARNING 供人工判斷。CLI：node validate.js <成品.html 或 trip.json>

var THEMES = ['tea', 'ocean', 'forest', 'sunset', 'night', 'blossom'];

function validateTrip(trip) {
  var errors = [];
  var warnings = [];
  if (!trip || typeof trip !== 'object') {
    return { errors: ['trip 不是物件'], warnings: [] };
  }
  if (!trip.title) errors.push('缺 trip.title');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trip.startDate || '')) {
    errors.push('trip.startDate 須為 YYYY-MM-DD，目前是：' + trip.startDate);
  }
  if (!trip.disclaimer || String(trip.disclaimer).length < 20) {
    errors.push('缺 trip.disclaimer（要涵蓋全部資訊的免責聲明）');
  }
  if (trip.theme && THEMES.indexOf(trip.theme) === -1) {
    warnings.push('trip.theme「' + trip.theme + '」不在內建主題清單，build 會改用標題雜湊選');
  }
  if (!trip.preTrip) warnings.push('缺 trip.preTrip（行前須知）');
  if (!trip.tips || !trip.tips.length) warnings.push('缺 trip.tips（實用提醒）');
  if (!trip.hotelAreas || !trip.hotelAreas.length) warnings.push('缺 trip.hotelAreas（住宿建議）');
  if (!trip.transport) warnings.push('缺 trip.transport（交通票券）');

  (trip.reminders || []).forEach(function (r, i) {
    if (!r.item || typeof r.leadDays !== 'number') {
      errors.push('reminders[' + i + '] 要有 item 與數字 leadDays');
    }
  });

  if (!Array.isArray(trip.days) || !trip.days.length) {
    errors.push('trip.days 缺漏或是空的');
    return { errors: errors, warnings: warnings };
  }

  var lats = [], lngs = [];
  trip.days.forEach(function (day, di) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date || '')) {
      errors.push('days[' + di + '].date 須為 YYYY-MM-DD');
    }
    (day.slots || []).forEach(function (s, si) {
      var at = 'days[' + di + '].slots[' + si + ']';
      if (!s.name) errors.push(at + ' 缺 name');
      if (typeof s.lat !== 'number' || typeof s.lng !== 'number') {
        errors.push(at + ' 缺數字 lat/lng');
        return;
      }
      // 越界通常是經緯度寫反（例如 lat: 121.5）
      if (s.lat < -90 || s.lat > 90) errors.push(at + ' lat 越界（是不是跟 lng 寫反了？）：' + s.lat);
      if (s.lng < -180 || s.lng > 180) errors.push(at + ' lng 越界：' + s.lng);
      lats.push(s.lat); lngs.push(s.lng);
      if (s.needsBooking && typeof s.leadDays !== 'number') {
        errors.push(at + ' needsBooking 是 true 但缺數字 leadDays');
      }
    });
    if (!day.slots || !day.slots.length) warnings.push('days[' + di + '] 沒有任何行程點');
  });

  // 離群偵測：跟中位數差超過 3°（約 300 公里）多半是查錯城市或數量級寫錯
  function median(arr) {
    var a = arr.slice().sort(function (x, y) { return x - y; });
    return a[Math.floor(a.length / 2)];
  }
  if (lats.length >= 3) {
    var mLat = median(lats), mLng = median(lngs);
    trip.days.forEach(function (day, di) {
      (day.slots || []).forEach(function (s, si) {
        if (typeof s.lat !== 'number' || typeof s.lng !== 'number') return;
        if (Math.abs(s.lat - mLat) > 3 || Math.abs(s.lng - mLng) > 3) {
          warnings.push('days[' + di + '].slots[' + si + '] 「' + s.name
            + '」座標疑似離群（跟行程中位點差超過 3°），請再確認：' + s.lat + ',' + s.lng);
        }
      });
    });
  }
  return { errors: errors, warnings: warnings };
}

// 從成品 HTML 取出內嵌的 trip JSON（<script id="trip-data" type="application/json">）。
// 迭代修改行程時就是改這塊 JSON 再重跑 build，不要反向解析畫好的 DOM。
function extractTripData(html) {
  var m = String(html).match(/<script[^>]*id="trip-data"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return null; }
}

function validateHTML(html) {
  var errors = [];
  var warnings = [];
  var s = String(html);
  var checks = [
    ['id="trip-data"', '缺內嵌 trip JSON（<script id="trip-data" type="application/json">）'],
    ['initTravelMap', 'map.js 引擎沒內聯進頁面（缺 initTravelMap）'],
    ['data-theme="', '缺 data-theme 主題屬性'],
  ];
  checks.forEach(function (c) {
    if (s.indexOf(c[0]) === -1) errors.push(c[1]);
  });
  if (!/leaflet/i.test(s)) errors.push('沒引入 Leaflet CSS/JS');
  if (s.indexOf('@media') === -1) errors.push('缺響應式 @media 斷點');
  if (s.indexOf('object-fit') === -1) warnings.push('沒看到 object-fit（圖片防變形），請確認');
  if (/<img\s(?![^>]*onerror)/.test(s)) warnings.push('有 <img> 沒掛 onerror 降級，離線或圖掛時會出現破圖');
  if (s.indexOf('trip-data') !== -1 && !extractTripData(s)) {
    errors.push('trip-data 區塊存在但 JSON 解析失敗');
  }
  var trip = extractTripData(s);
  if (trip && trip.disclaimer) {
    // 免責聲明全文要出現在內文（不能只藏在 JSON 裡）：JSON 之外至少再出現一次
    var probe = String(trip.disclaimer).slice(0, 15);
    var first = s.indexOf(probe);
    var second = s.indexOf(probe, first + 1);
    if (second === -1) warnings.push('免責聲明疑似只在 trip-data JSON 裡、沒渲染進內文，請確認');
  }
  return { errors: errors, warnings: warnings };
}

// 一次跑全：HTML 標記 + 內嵌 trip 結構
function validateAll(html) {
  var h = validateHTML(html);
  var trip = extractTripData(html);
  if (trip) {
    var t = validateTrip(trip);
    h.errors = h.errors.concat(t.errors);
    h.warnings = h.warnings.concat(t.warnings);
  }
  return h;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    validateTrip: validateTrip,
    validateHTML: validateHTML,
    extractTripData: extractTripData,
    validateAll: validateAll,
  };
  // CLI：吃 .html（全驗）或 .json（只驗 trip 結構）
  if (require.main === module) {
    var fs = require('fs');
    var file = process.argv[2];
    if (!file) { console.error('用法：node validate.js <成品.html 或 trip.json>'); process.exit(2); }
    var content = fs.readFileSync(file, 'utf8');
    var out;
    if (/\.json$/i.test(file)) {
      try { out = validateTrip(JSON.parse(content)); }
      catch (e) { out = { errors: ['JSON 解析失敗：' + e.message], warnings: [] }; }
    } else {
      out = validateAll(content);
    }
    out.errors.forEach(function (e) { console.error('✗ ERROR   ' + e); });
    out.warnings.forEach(function (w) { console.warn('! WARNING ' + w); });
    if (!out.errors.length) {
      console.log('✓ 契約檢核通過' + (out.warnings.length ? '（有 ' + out.warnings.length + ' 條 WARNING 請自行判斷）' : ''));
    }
    process.exit(out.errors.length ? 1 : 0);
  }
}
