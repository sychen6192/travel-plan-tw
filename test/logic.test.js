// validate 2.0：行程邏輯檢核（公休撞期／時間軸順序／營業時間／步行距離）
var test = require('node:test');
var assert = require('node:assert');
var v = require('../travel-plan-tw/assets/validate.js');

function baseTrip(daysPatch) {
  return {
    title: '測試',
    startDate: '2026-11-06',
    disclaimer: '本頁全部資訊為 AI 整理的參考，可能不準確或過時，請以官方公告為準。',
    days: daysPatch,
  };
}

test('parseWeekdaySpec：週X休、只開週X、範圍、解析不了回 null', function () {
  assert.deepStrictEqual(v.parseWeekdaySpec('週二休'), { closed: [2] });
  assert.deepStrictEqual(v.parseWeekdaySpec('05:00–12:30，週二休'), { closed: [2] });
  assert.deepStrictEqual(v.parseWeekdaySpec('只開週四、六、日'), { open: [4, 6, 0] });
  assert.deepStrictEqual(v.parseWeekdaySpec('週一至週三公休'), { closed: [1, 2, 3] });
  assert.strictEqual(v.parseWeekdaySpec('除夕休'), null);
  assert.strictEqual(v.parseWeekdaySpec('全年無休'), null);
  assert.strictEqual(v.parseWeekdaySpec(''), null);
});

test('帶限定詞的公休不機械展開（不誤殺）', function () {
  assert.strictEqual(v.parseWeekdaySpec('12 月第一個週三、四休（請以官網為準）'), null);
  assert.strictEqual(v.parseWeekdaySpec('隔週二休'), null);
  assert.strictEqual(v.parseWeekdaySpec('不定休'), null);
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
  assert.deepStrictEqual(v.parseTimeRanges('05:00–12:30、17:00–22:30'),
    [[300, 750], [1020, 1350]]);
  assert.deepStrictEqual(v.parseTimeRanges('22:00–02:00'), [[1320, 1560]]);
  assert.deepStrictEqual(v.parseTimeRanges('全天開放'), []);
});

test('公休撞期是 ERROR：排週五去只開四六日的夜市', function () {
  var out = v.validateTrip(baseTrip([{
    date: '2026-11-06',
    slots: [{ period: 'evening', name: '花園夜市', lat: 23.0119, lng: 120.2012,
      closedDays: '只開週四、六、日' }],
  }]));
  assert.ok(out.errors.some(function (e) { return e.indexOf('花園夜市') !== -1 && e.indexOf('沒有營業') !== -1; }));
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
