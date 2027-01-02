// 行程邏輯檢核：頁面自我矛盾是 ERROR，啟發式的提醒是 WARNING，看不懂就不判。
var test = require('node:test');
var assert = require('node:assert');
var v = require('../travel-plan-tw/assets/validate.js');
var p = require('../travel-plan-tw/assets/parse.js');

function baseTrip(daysPatch) {
  return {
    title: '測試',
    startDate: '2026-11-06',
    disclaimer: '本頁全部資訊為 AI 整理的參考，可能不準確或過時，請以官方公告為準。',
    days: daysPatch,
  };
}

test('parseWeekdaySpec：週X休、只開週X、範圍、解析不了回 null', function () {
  assert.deepStrictEqual(p.parseWeekdaySpec('週二休'), { closed: [2] });
  assert.deepStrictEqual(p.parseWeekdaySpec('05:00–12:30，週二休'), { closed: [2] });
  assert.deepStrictEqual(p.parseWeekdaySpec('只開週四、六、日'), { open: [4, 6, 0] });
  assert.deepStrictEqual(p.parseWeekdaySpec('週一至週三公休'), { closed: [1, 2, 3] });
  assert.strictEqual(p.parseWeekdaySpec('除夕休'), null);
  assert.strictEqual(p.parseWeekdaySpec('全年無休'), null);
  assert.strictEqual(p.parseWeekdaySpec(''), null);
});

test('帶限定詞的公休不機械展開（不誤殺）', function () {
  assert.strictEqual(p.parseWeekdaySpec('12 月第一個週三、四休（請以官網為準）'), null);
  assert.strictEqual(p.parseWeekdaySpec('隔週二休'), null);
  assert.strictEqual(p.parseWeekdaySpec('不定休'), null);
  // 2026-12-16 是 12 月第三個週三：排美麗海不該報公休撞期
  var out = v.validateTrip({
    title: 'X', startDate: '2026-12-16',
    disclaimer: '本頁全部資訊為 AI 整理的參考，可能不準確或過時，請以官方公告為準。',
    days: [{ date: '2026-12-16', slots: [{ period: 'morning', name: '美麗海水族館',
      lat: 26.6939, lng: 127.8779, closedDays: '12 月第一個週三、四休' }] }],
  });
  assert.deepStrictEqual(out.errors, []);
});

test('weekdayConflict：撞到公休回訊息、沒撞回 null', function () {
  // 2026-11-06 是週五
  assert.match(v.weekdayConflict('2026-11-06', { closed: [5] }), /週五公休/);
  assert.strictEqual(v.weekdayConflict('2026-11-06', { closed: [2] }), null);
  assert.match(v.weekdayConflict('2026-11-06', { open: [4, 6, 0] }), /沒有營業/);
  assert.strictEqual(v.weekdayConflict('2026-11-07', { open: [4, 6, 0] }), null);
});

test('parseTimeRanges：多時段與跨夜', function () {
  assert.deepStrictEqual(p.parseTimeRanges('05:00–12:30、17:00–22:30'),
    [[300, 750], [1020, 1350]]);
  assert.deepStrictEqual(p.parseTimeRanges('22:00–02:00'), [[1320, 1560]]);
  assert.deepStrictEqual(p.parseTimeRanges('全天開放'), []);
});

test('公休撞期是 ERROR：排週四去只開一二五的夜市，訊息先叫人重查營業日', function () {
  var trip = baseTrip([{ date: '2026-11-05', slots: [{ period: 'evening', name: '大東夜市', lat: 22.9826, lng: 120.2193, closedDays: '只開週一、二、五' }] }]);
  trip.startDate = '2026-11-05';
  assert.ok(has(v.validateTrip(trip).errors, /大東夜市.*沒有營業.*先重查營業日/));
});

test('餐廳公休撞期是 ERROR：週五排了週五休的店', function () {
  var out = v.validateTrip(baseTrip([{
    date: '2026-11-06',
    slots: [{ period: 'morning', name: 'A', lat: 23, lng: 120.2 }],
    dining: [{ meal: '午餐', place: '某老店', hours: '11:00–14:00，週五休' }],
  }]));
  assert.ok(out.errors.some(function (e) { return e.indexOf('某老店') !== -1 && e.indexOf('週五公休') !== -1; }));
});

test('時間軸順序倒退是 ERROR', function () {
  var out = v.validateTrip(baseTrip([{
    date: '2026-11-06',
    slots: [
      { period: 'morning', name: 'A', time: '14:00–15:00', lat: 23, lng: 120.2 },
      { period: 'noon', name: 'B', time: '10:00–11:00', lat: 23.01, lng: 120.21 },
    ],
  }]));
  assert.ok(out.errors.some(function (e) { return e.indexOf('時間軸亂了') !== -1; }));
});

test('排訪時段與營業時間完全對不上是 ERROR；部分重疊不報', function () {
  var out = v.validateTrip(baseTrip([{
    date: '2026-11-06',
    slots: [{ period: 'evening', name: '安平古堡', time: '20:00–21:00',
      openingHours: '08:30–17:30', lat: 23.0016, lng: 120.1606 }],
  }]));
  assert.ok(out.errors.some(function (e) { return e.indexOf('完全對不上') !== -1; }));

  var ok = v.validateTrip(baseTrip([{
    date: '2026-11-06',
    slots: [{ period: 'morning', name: '牛肉湯', time: '04:50–06:00',
      openingHours: '05:00–12:30', lat: 23, lng: 120.2 }],
  }]));
  assert.ok(!ok.errors.some(function (e) { return e.indexOf('完全對不上') !== -1; }), '提早排隊的部分重疊不該報');
});

test('步行走不到是 WARNING：8 公里寫步行 10 分鐘', function () {
  var out = v.validateTrip(baseTrip([{
    date: '2026-11-06',
    slots: [
      { period: 'morning', name: 'A', time: '09:00–10:00', lat: 23.0, lng: 120.20 },
      { period: 'noon', name: 'B', time: '11:00–12:00', lat: 23.072, lng: 120.20,
        transport: { mode: '步行', duration: '約 10 分鐘' } },
    ],
  }]));
  assert.deepStrictEqual(out.errors, []);
  assert.ok(out.warnings.some(function (w) { return w.indexOf('走不到') !== -1; }));
});

test('haversineKm：台北到台南約 260–320 公里', function () {
  var km = v.haversineKm(25.033, 121.5654, 22.9975, 120.2025);
  assert.ok(km > 250 && km < 330, '實際算出 ' + km);
});

// —— 以下是一天的小工具：排幾個點，回傳檢核結果 ——

// 2026-11-06 是週五
function check(slots, more) {
  return v.validateTrip(Object.assign(baseTrip([Object.assign({ date: '2026-11-06' }, { slots: slots.map(function (s, i) {
    return Object.assign({ period: 'morning', name: '點' + i, lat: 23 + i / 100, lng: 120.2012 }, s);
  }) }, more)])));
}
function has(list, re) { return list.some(function (x) { return re.test(x); }); }

test('「週一至週五營業、週六日休」排在週五不誤殺（舊版會擋下）', function () {
  var out = check([{ name: '市場', time: '10:00–11:00', openingHours: '週一至週五 09:00–17:00，週六日休' }]);
  assert.deepStrictEqual(out.errors, []);
});

test('中場休息、除夕休寫在營業日後面，平日照樣排得進去；「公休：週五」抓得到', function () {
  ['週一至週五 09:00–18:00、12:00–13:00 休息', '週一至週五 09:00–18:00、除夕休', '每日 09:00–18:00、除夕休'].forEach(function (hours) {
    assert.deepStrictEqual(check([{ name: '郵局', time: '10:00–11:00', openingHours: hours }]).errors, [], hours);
  });
  assert.ok(has(check([{ name: '小店', time: '10:00–11:00', openingHours: '09:00–18:00 公休：週五' }]).errors, /小店.*週五公休/));
});

test('公休寫在 openingHours 裡也抓得到', function () {
  var out = check([{ name: '小店', time: '10:00–11:00', openingHours: '09:00–17:00，週五公休' }]);
  assert.ok(has(out.errors, /小店.*週五公休/));
});

test('「週五/週六公休」兩天都算', function () {
  ['週五/週六公休', '週五，週六休'].forEach(function (c) { assert.ok(has(check([{ name: '小店', closedDays: c }]).errors, /小店.*週五公休/), c); });
});

test('打烊前到，可是過了最後入館、最後點餐的時間：提醒', function () {
  // 2026-11-06 是週五
  function late(time, hours) { return has(check([{ name: '玉泉洞', time: time, openingHours: hours }]).warnings, /玉泉洞.*才到，但資料寫「/); }
  [['17:45–18:25', '08:30–18:30（最後入館 17:30）'], ['17:45–18:25', '08:30–18:30，17:30 停止入園'], ['17:45–18:25', '每日 08:30–18:30、最後入場時間：17:30'],
    ['21:10–21:30', '08:30–21:30（售票到 21:00）'], ['13:45–14:00', '平日 11:30–14:00（最後點餐 13:30）、17:30–21:00（最後點餐 20:30）'],
    ['01:15–01:50', '18:00–02:00（最後點餐 01:00）'], ['16:45–17:15', '週六日 09:00–17:30，平日 09:00–17:30（最後入館 16:30）']].forEach(function (x) {
    assert.ok(late(x[0], x[1]), x.join('｜'));
  });
  [['17:30–18:25', '08:30–18:30（最後入館 17:30）'], ['12:00–13:00', '08:30–18:30（最後入館 17:30）'],
    ['18:00–19:30', '平日 11:30–14:00（最後點餐 13:30）、17:30–21:00（最後點餐 20:30）'], ['20:30–21:30', '08:00–22:00，二樓食堂最後點餐 20:00'],
    ['20:30–21:30', '08:00–22:00，餐廳 最後點餐 20:00'], ['23:00–23:50', '18:00–02:00（最後點餐 01:00）'],
    ['16:45–17:15', '09:00–17:30，週六日最後入館 16:00'], ['17:00–17:40', '平日 09:00–18:00（最後入館 17:30），週末 09:00–17:00（最後入館 16:30）']].forEach(function (x) {
    assert.ok(!late(x[0], x[1]), x.join('｜') + ' 不該提醒');
  });
  assert.ok(has(check([{}], { dining: [{ place: '麵店', time: '13:45', hours: '11:30–14:00（最後點餐 13:30）' }] }).warnings, /麵店.*13:45 才到，但資料寫「最後點餐 13:30」/));
});

test('夏季開得比較晚、24 小時都開的，不會說已經打烊', function () {
  [['16:30–17:45', '夏季 08:00–18:00、冬季 08:00–17:00'], ['23:00–00:30', '00:00–24:00'], ['23:00–00:30', '00:00–23:59'], ['23:30–02:00', '每日 06:00–06:00']].forEach(function (x) {
    var out = check([{ name: '燈塔', period: 'evening', time: x[0], openingHours: x[1] }]);
    assert.deepStrictEqual(out.errors, [], x.join('｜'));
    assert.ok(!has(out.warnings, /打烊|才開/), x.join('｜') + '：' + out.warnings);
  });
  assert.ok(has(check([{ name: '燈塔', time: '16:30–18:45', openingHours: '夏季 08:00–18:00、冬季 08:00–17:00' }]).warnings, /燈塔.*18:00 就打烊/));
});

test('早餐店比第一站還晚開：給警告', function () {
  var late = check([{ time: '09:00–10:00' }], { dining: [{ meal: '早餐', place: '晚開的店', hours: '10:30–20:00' }] });
  assert.ok(has(late.warnings, /晚開的店.*10:30 才開，第一站 09:00/));
  [['08:00–12:00', '09:00–10:00'], ['06:00–09:00、17:00–21:00', '09:00–10:00'], ['07:00–11:00', '05:30–06:30']].forEach(function (x) {
    assert.ok(!has(check([{ time: x[1] }], { dining: [{ meal: '早餐', place: '店', hours: x[0] }] }).warnings, /才開/), x.join(' 對 '));
  });
});

test('有國定假日例外的公休降成警告', function () {
  var out = check([{ name: '博物館', closedDays: '週五休館（遇國定假日照常開放）' }]);
  assert.deepStrictEqual(out.errors, []);
  assert.ok(has(out.warnings, /博物館.*週五公休/));
});

test('「週五、國定假日公休」是假日也休，週五去還是要擋', function () {
  assert.ok(has(check([{ name: '小店', closedDays: '週五、國定假日公休' }]).errors, /小店.*週五公休/));
});

test('連假的平日照假日開：只在假日開的、假日才開中午的，提醒不擋', function () {
  ['只開週六、日與國定假日', '只開假日'].forEach(function (c) {
    var out = check([{ name: '市集', closedDays: c }]);
    assert.deepStrictEqual(out.errors, [], c);
    assert.ok(has(out.warnings, /市集.*沒有營業.*若那天是國定假日可忽略/), c);
  });
  ['平日 17:00–22:00、假日 11:00–22:00', '平日 17:00–22:00，週六日及國定假日 11:00–22:00'].forEach(function (hours) {
    var out = check([{ name: '熱炒', time: '12:00–13:00', openingHours: hours }]);
    assert.deepStrictEqual(out.errors, [], hours);
    assert.ok(has(out.warnings, /熱炒.*完全對不上；若那天是國定假日可忽略/), hours);
    assert.ok(has(check([{ name: '熱炒', time: '09:00–10:00', openingHours: hours }]).errors, /熱炒.*完全對不上/), '假日也還沒開，照樣擋');
  });
  assert.ok(has(check([{ name: '熱炒', time: '12:00–13:00', openingHours: '平日 17:00–22:00、週末 11:00–22:00' }]).errors, /完全對不上/), '只寫週末就不管國定假日');
});

test('寒暑假照開、只有部分店家休的，提醒不擋', function () {
  ['週五休（7、8 月無休）', '週五休園，寒暑假照常開放', '店家多半週五休'].forEach(function (c) {
    var out = check([{ name: '園區', closedDays: c }]);
    assert.deepStrictEqual(out.errors, [], c);
    assert.ok(has(out.warnings, /園區.*週五公休.*確認當天有沒有開/), c);
  });
});

test('只列了營業日、沒說其他天休：給警告不擋', function () {
  var out = check([{ name: '咖啡店', openingHours: '週六至週四 11:00–20:00' }]);
  assert.deepStrictEqual(out.errors, []);
  assert.ok(has(out.warnings, /咖啡店.*沒有列到週五/));
});

test('不同日子不同時段，只拿當天的比', function () {
  var hours = '週一至週四 09:00–17:00，週五 13:00–21:00';
  assert.ok(has(check([{ name: '館', time: '10:00–11:00', openingHours: hours }]).errors, /完全對不上/));
  assert.deepStrictEqual(check([{ name: '館', time: '18:00–19:00', openingHours: hours }]).errors, []);
});

test('中午、晚上分兩段營業的店，排晚餐不誤殺；兩段中間去還是要擋', function () {
  var hours = '週二至週日 11:30–14:00，17:30–21:00';
  assert.deepStrictEqual(check([{ name: '麵店', time: '18:30–20:00', openingHours: hours }]).errors, []);
  assert.ok(has(check([{ name: '麵店', time: '15:00–16:00', openingHours: hours }]).errors, /麵店.*完全對不上/));
});

test('全天可參拜的神社，授與所關了照樣去得了', function () {
  assert.deepStrictEqual(check([{ name: '波上宮', time: '17:30–18:30', openingHours: '全天可參拜，授與所 09:00–16:30' }]).errors, []);
});

test('中場休息的時候去是撲空；跨過休息時間的不擋', function () {
  var hours = '11:00–21:00（14:00–17:00 休息）';
  assert.ok(has(check([{ name: '牛肉麵', time: '14:30–16:00', openingHours: hours }]).errors, /牛肉麵.*完全對不上/));
  assert.ok(has(check([{}], { dining: [{ meal: '午餐', place: '牛肉麵', time: '14:30', hours: hours }] }).errors, /牛肉麵.*完全對不上/));
  assert.deepStrictEqual(check([{ name: '牛肉麵', time: '12:30–13:30', openingHours: hours }]).errors, []);
  var museum = check([{ name: '故居', time: '11:00–14:30', openingHours: '09:00–17:00（12:00–13:30 休息）' }]);
  assert.deepStrictEqual(museum.errors, []);
  assert.ok(!has(museum.warnings, /打烊|才開/));
});

test('中場休息的各種寫法：有開的時候排得進去，休息的時候會擋，也還是會問哪天公休', function () {
  function blocked(hours, time) { return has(check([{ name: '老店', time: time, openingHours: hours }]).errors, /老店.*完全對不上/); }
  [['12:00–13:00', '18:00–19:00', '15:00–16:00', // 前兩個有開，第三個在休息
    ['11:30–21:00（14:00–17:30 中場休息）', '11:30–21:00（14:00–17:30 午休）', '11:30–21:00，14:00–17:30 為中場休息時間', '11:30–21:00（下午 2:00–5:30 中場休息）',
      '11:30–21:00 中場休息 14:00–17:30', '11:30–14:00、17:30–21:00（14:00–17:30 中場休息）', '11:30–14:00 休息 17:30–21:00', '11:30–14:00 中場休息 17:30–21:00',
      '11:30–14:00、中場休息、17:30–21:00', '11:30–14:00 下午休息 17:30–21:00', '午餐 11:30–14:00 休息 晚餐 17:30–21:00', '午餐 11:30–14:00 中場休息 晚餐 17:30–21:00']],
  ['10:00–11:00', '14:30–15:30', '12:15–13:00',
    ['09:00–12:00 午休 13:30–17:00', '09:00–12:00 中午休息 13:30–17:00', '上午 09:00–12:00 午休 下午 13:30–17:00', '09:00–17:00（12:00–13:30 中午休息）', '09:00–17:00，12:00–13:30 午間休息']],
  ].forEach(function (x) {
    x[3].forEach(function (hours) {
      assert.deepStrictEqual([blocked(hours, x[0]), blocked(hours, x[1]), blocked(hours, x[2])], [false, false, true], hours);
      assert.ok(has(check([{ name: '老店', time: x[0], openingHours: hours, closedDays: undefined }]).warnings, /沒寫哪天公休.*老店/), hours + '：中場休息不是公休');
      assert.strictEqual(blocked('平日 ' + hours, x[1]), false, '平日 ' + hours);
      assert.strictEqual(blocked(hours + ' 週三休', x[1]), false, hours + ' 週三休');
      assert.strictEqual(blocked('假日 08:00–22:00 平日 ' + hours + ' 週三休', x[1]), false, '假日、平日、週三休 ' + hours);
    });
  });
  assert.ok(blocked('09:00–12:00 下午休息', '15:00–16:00'), '只開上午');
});

test('寫了「午餐」「晚上」再寫時間，講的還是那幾天有開：公休那天會提醒，有開的那天不會', function () {
  // 測試的這一天是週五
  function said(hours) { return check([{ name: '小館', time: '11:45–12:30', openingHours: hours }]).warnings.filter(function (x) { return /小館.*沒有列到週五/.test(x); }).length; }
  ['週六至週四 午餐 11:30–14:00、晚餐 17:30–21:00', '週六至週四 午餐 11:30–14:00（最後點餐 13:30）、晚餐 17:30–21:00（最後點餐 20:30）', '週末 中午 11:30–14:00'].forEach(function (h) {
    assert.strictEqual(said(h), 1, h);
  });
  ['週一至週四 09:00–18:00，週五 上午 09:00–13:00', '平日 午餐 11:30–14:00，週末 11:30–21:00', '平日 午餐 11:30–14:00，週末 晚餐 17:30–21:00', '11:00–14:00，週三晚上 18:00–21:00'].forEach(function (h) {
    assert.strictEqual(said(h), 0, h);
  });
  assert.ok(has(check([{ name: '小館', time: '11:45–12:30', openingHours: '只開週六 晚餐 17:30–21:00' }]).errors, /小館.*週五沒有營業/));
  // 「休」的是哪一段、或只有某幾個月的，還是不猜
  ['週五晚上休', '週五 晚上 18:00 後休', '每月第二個週三 上午 09:00–12:00', '7–8 月 週二至週四 中午 11:00–14:00'].forEach(function (h) {
    assert.strictEqual(p.parseWeekdaySpec(h), null, h);
  });
});

test('夜間加開、週五延長、旺季延長，白天和晚上都排得進去', function () {
  [['10:00–12:00', '每日 08:30–18:30，週五、六夜間開放 18:30–21:00'], ['19:00–20:30', '每日 08:30–18:30，週五、六夜間開放 18:30–21:00'],
    ['18:30–20:00', '週二至週日 09:30–17:30，週五延長至 20:30'], ['17:10–17:50', '09:00–17:00（7–8 月延長至 18:00）']].forEach(function (x) {
    assert.deepStrictEqual(check([{ time: x[0], openingHours: x[1] }]).errors, [], x.join('｜'));
  });
  assert.ok(has(check([{ name: '館', time: '21:30–22:30', openingHours: '每日 08:30–18:30，週五、六夜間開放 18:30–21:00' }]).errors, /館.*完全對不上/));
});

test('午休、跨夜營業、全形時間都不誤殺', function () {
  assert.deepStrictEqual(check([{ time: '10:00–11:00', openingHours: '09:00–17:00（12:00–13:30 休息）' }]).errors, []);
  assert.deepStrictEqual(check([{ time: '22:30–23:30', openingHours: '18:00–02:00' }]).errors, []);
  assert.deepStrictEqual(check([{ time: '１０：００～１１：００', openingHours: '09：00－17：00' }]).errors, []);
});

test('晚會散場過了半夜，再去吃宵夜：時間軸沒有亂', function () {
  ['19:00–00:30', '19:00–22:30'].forEach(function (show) {
    var out = check([{ period: 'evening', name: '跨年晚會', time: show }, { period: 'evening', name: '熱炒', time: '00:45–01:45' }]);
    assert.deepStrictEqual(out.errors, [], show);
    assert.ok(!has(out.warnings, /period|重疊/), show);
  });
  assert.ok(has(check([{ time: '14:00–16:00' }, { name: '夜市', time: '01:00–02:00' }]).errors, /夜市.*時間軸亂了/));
});

test('待到打烊後、開門前太早到，都提醒', function () {
  assert.ok(has(check([{ name: '樹屋', time: '16:30–18:30', openingHours: '08:30–17:30' }]).warnings, /樹屋.*17:30 就打烊/));
  assert.ok(has(check([{ name: '樹屋', time: '07:30–09:30', openingHours: '08:30–17:30' }]).warnings, /樹屋.*08:30 才開/));
  assert.ok(!has(check([{ name: '牛肉湯', time: '04:45–06:00', openingHours: '05:00–12:30' }]).warnings, /才開/), '早半小時內排隊不提醒');
});

test('兩站時間重疊、交通時間不夠，都提醒', function () {
  assert.ok(has(check([{ time: '09:00–11:00' }, { name: '下一站', time: '10:30–12:00' }]).warnings, /下一站.*重疊 30 分鐘/));
  var tight = check([{ time: '09:00–11:00' }, { name: '下一站', time: '11:20–12:00', transport: { mode: '公車', duration: '約 40–50 分鐘' } }]);
  assert.ok(has(tight.warnings, /下一站.*從上一站過來要 40 分鐘.*只有 20 分鐘/));
  var ok = check([{ time: '09:00–11:00' }, { time: '11:40–12:00', transport: { mode: '公車', duration: '約 40–50 分鐘' } }]);
  assert.ok(!has(ok.warnings, /過來要/), '區間取下限，剛好趕得上不囉唆');
  var hour = check([{ time: '09:00–10:00' }, { time: '11:00–12:00', transport: { mode: '公車', duration: '50 分鐘–1 小時' } }]);
  assert.ok(!has(hour.warnings, /過來要/), '50 分鐘到 1 小時，不是 110 分鐘');
});

test('上一站沒寫結束時間，就不判重疊與趕車', function () {
  var out = check([{ time: '09:00' }, { time: '09:30–10:30', transport: { mode: '公車', duration: '40 分鐘' } }]);
  assert.ok(!has(out.warnings, /重疊|過來要/));
});

test('先回飯店再出門：寫了 from 就不拿上一站的距離去比', function () {
  var far = { name: '夜市', lat: 23.25, time: '18:00–20:00', transport: { mode: '步行', duration: '約 6 分鐘' } };
  assert.ok(has(check([{ time: '09:00–11:00' }, far]).warnings, /夜市.*走不到.*transport\.from/));
  far.transport.from = '飯店';
  assert.ok(!has(check([{ time: '09:00–11:00' }, far]).warnings, /走不到/));
  far.transport.from = '樹屋';
  assert.ok(has(check([{ name: '樹屋', time: '09:00–11:00' }, far]).warnings, /走不到/), 'from 就是上一站，照樣要比');
});

test('已訂的班次：該出發了還在逛、還沒到就開始，都提醒', function () {
  function ride(time, slots, kind) {
    var t = baseTrip([{ date: '2026-11-06', slots: slots.map(function (s, i) { return Object.assign({ period: 'noon', name: '第 ' + (i + 1) + ' 站', lat: 23 + i, lng: 120.2 }, s); }) }]);
    t.transport = { booked: [{ kind: kind || 'flight', label: '台北 → 台南', date: '2026-11-06', time: time }] };
    return v.validateTrip(t).warnings.filter(function (w) { return /就出發|才到/.test(w); });
  }
  assert.match(ride('18:00–18:40', [{ time: '15:00–17:30' }])[0], /第 1 站.*排到 17:30.*18:00 就出發/);
  assert.deepStrictEqual(ride('18:00–18:40', [{ time: '15:00–17:00' }]), [], '提早一小時離開就不囉唆');
  assert.deepStrictEqual(ride('18:00–18:40', [{ time: '15:00–17:30' }], 'hsr'), [], '搭車不用提早那麼多');
  assert.deepStrictEqual(ride('18:00–18:40', [{ name: '那霸機場', time: '16:00–17:40' }]), [], '人已經在機場了');
  assert.match(ride('18:00–18:40', [{ name: '那霸機場', time: '16:00–18:30' }])[0], /18:00 就出發/);
  assert.match(ride('08:10–10:50', [{ time: '10:00–12:00' }])[0], /第 1 站.*10:00 就開始.*10:50 才到/);
  assert.deepStrictEqual(ride('08:10–10:50', [{ time: '11:30–12:00' }]), []);
  assert.deepStrictEqual(ride('10:00–06:50', [{ time: '10:00–12:00' }]), [], '去程跨換日線，當地時間比起飛早');
  assert.deepStrictEqual(ride('09:00', [{ time: '09:00–12:00' }], 'car'), [], '取車時間不是班次');
});

test('中間搭了一段已訂的車，不拿兩站的距離去比', function () {
  var t = baseTrip([{ date: '2026-11-06', slots: [
    { period: 'morning', name: '東京車站', time: '09:00–10:00', lat: 35.6812, lng: 139.7671 },
    { period: 'noon', name: '大阪城', time: '14:30–16:00', lat: 34.6873, lng: 135.5259, transport: { mode: '步行', duration: '約 20 分鐘' } },
  ] }]);
  assert.ok(has(v.validateTrip(t).warnings, /大阪城.*走不到/));
  t.transport = { booked: [{ kind: 'train', label: '東京 → 新大阪', date: '2026-11-06', time: '10:30–13:00' }] };
  assert.ok(!has(v.validateTrip(t).warnings, /大阪城.*走不到/));
});

test('只寫幾點開、沒寫哪天休：提醒去查；寫了無休、除夕休、每日、全天都算查過', function () {
  function asked(slot, meal) {
    return check([Object.assign({ name: '老宅' }, slot)], { dining: [Object.assign({ place: '麵店' }, meal)] }).warnings
      .filter(function (w) { return /哪天公休/.test(w); }).join('');
  }
  assert.match(asked({ openingHours: '09:00–17:00' }, { hours: '11:00–20:00' }), /：麵店、老宅。/);
  ['無休', '除夕休', '每月第二個週三休', '不定休', '各店公休不同', '3 月底前無休', '公休待確認'].forEach(function (c) {
    assert.strictEqual(asked({ openingHours: '09:00–17:00', closedDays: c }, { hours: '11:00–20:00，' + c }), '', c);
  });
  ['每日 09:00–17:00', '平日 11:00–21:00、週末 10:00–22:00', '全天開放', '24 小時營業'].forEach(function (h) {
    assert.strictEqual(asked({ openingHours: h }, { hours: h }), '', h);
  });
  assert.match(asked({ openingHours: '11:00–14:00、17:00–21:00（14:00–17:00 休息）' }, {}), /老宅/, '中場休息不是公休');
});

test('車站、飯店不催營業時間；同名的只列一次', function () {
  var out = check([{ name: '花蓮車站', openingHours: '06:00–23:00' }, { name: '京成上野站' }, { name: '回飯店休息' }, { name: '將軍府' }, { name: '將軍府' }]).warnings
    .filter(function (w) { return /沒寫 openingHours|哪天公休/.test(w); });
  assert.strictEqual(out.length, 1);
  assert.match(out[0], /：將軍府。/);
});

test('period 跟時間對不起來', function () {
  assert.ok(has(check([{ period: 'morning', name: '夜市', time: '18:00–20:00' }]).warnings, /夜市.*period/));
  assert.ok(!has(check([{ period: 'noon', time: '11:30–13:00' }]).warnings, /period/));
});

test('餐廳寫了時間卻沒開是 ERROR；只寫餐別對不上是警告', function () {
  var err = check([{}], { dining: [{ meal: '晚餐', place: '鹹粥', time: '18:30', hours: '05:00–12:30' }] });
  assert.ok(has(err.errors, /鹹粥.*18:30.*05:00–12:30/));
  var warn = check([{}], { dining: [{ meal: '晚餐', place: '鹹粥', hours: '05:00–12:30' }] });
  assert.deepStrictEqual(warn.errors, []);
  assert.ok(has(warn.warnings, /鹹粥.*晚餐/));
  var ok = check([{}], { dining: [{ meal: '早餐', place: '鹹粥', hours: '05:00–12:30' }] });
  assert.ok(!has(ok.warnings, /鹹粥.*早餐/));
});

test('走路時間吃得下「1 小時 20 分」這種寫法', function () {
  var out = check([{}, { lat: 23.045, transport: { mode: '步行', duration: '約 1 小時 20 分' } }]);
  assert.ok(!has(out.warnings, /走不到/), '5 公里走 80 分鐘是合理的');
});
