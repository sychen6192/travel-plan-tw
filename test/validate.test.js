var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');
var v = require('../travel-plan-tw/assets/validate.js');
var b = require('../travel-plan-tw/assets/build.js');

var ASSETS = path.join(__dirname, '..', 'travel-plan-tw', 'assets');
var template = fs.readFileSync(path.join(ASSETS, 'template.html'), 'utf8');
var mapJs = fs.readFileSync(path.join(ASSETS, 'map.js'), 'utf8');

function goodTrip() {
  return {
    title: '台南 3 天 2 夜',
    startDate: '2026-10-10',
    disclaimer: '本頁全部資訊為 AI 整理的參考，可能不準確或過時，請以官方公告為準。',
    preTrip: { packing: '短袖加薄外套' },
    transport: { candidates: [{ kind: 'hsr', label: '台北 → 台南' }] },
    hotelAreas: [{ area: '中西區', options: [] }],
    tips: ['帶現金逛夜市'],
    reminders: [{ item: '高鐵早鳥票', leadDays: 28 }],
    days: [
      { date: '2026-10-10', slots: [{ period: 'morning', name: '赤崁樓', lat: 22.9975, lng: 120.2025 }] },
      { date: '2026-10-11', slots: [{ period: 'morning', name: '安平古堡', lat: 23.0016, lng: 120.1606 }] },
      { date: '2026-10-12', slots: [{ period: 'morning', name: '奇美博物館', lat: 22.9345, lng: 120.2266 }] },
    ],
  };
}

test('好資料通過，零 ERROR', function () {
  var out = v.validateTrip(goodTrip());
  assert.deepStrictEqual(out.errors, []);
});

test('缺 title／壞 startDate／短 disclaimer 都是 ERROR', function () {
  var t = goodTrip();
  delete t.title;
  t.startDate = '2026/10/10';
  t.disclaimer = '太短';
  var out = v.validateTrip(t);
  assert.ok(out.errors.some(function (e) { return e.indexOf('title') !== -1; }));
  assert.ok(out.errors.some(function (e) { return e.indexOf('startDate') !== -1; }));
  assert.ok(out.errors.some(function (e) { return e.indexOf('disclaimer') !== -1; }));
});

test('經緯度寫反抓得到', function () {
  var t = goodTrip();
  t.days[0].slots[0] = { period: 'morning', name: '赤崁樓', lat: 120.2025, lng: 22.9975 };
  var out = v.validateTrip(t);
  assert.ok(out.errors.some(function (e) { return e.indexOf('lat 越界') !== -1; }));
});

test('離群座標給 WARNING（查錯城市）', function () {
  var t = goodTrip();
  t.days[2].slots[0] = { period: 'morning', name: '淺草寺', lat: 35.7148, lng: 139.7967 };
  var out = v.validateTrip(t);
  assert.deepStrictEqual(out.errors, []);
  assert.ok(out.warnings.some(function (w) { return w.indexOf('離群') !== -1; }));
});

test('needsBooking 沒給 leadDays 是 ERROR', function () {
  var t = goodTrip();
  t.days[0].slots[0].needsBooking = true;
  var out = v.validateTrip(t);
  assert.ok(out.errors.some(function (e) { return e.indexOf('leadDays') !== -1; }));
});

test('reminders 缺欄位是 ERROR', function () {
  var t = goodTrip();
  t.reminders = [{ item: '訂票' }];
  var out = v.validateTrip(t);
  assert.ok(out.errors.some(function (e) { return e.indexOf('reminders[0]') !== -1; }));
});

test('build 出來的成品 HTML 全檢核通過', function () {
  var html = b.buildHTML(template, goodTrip(), mapJs, 'ocean');
  var out = v.validateAll(html);
  assert.deepStrictEqual(out.errors, []);
});

test('缺 trip-data 的 HTML 是 ERROR', function () {
  var out = v.validateHTML('<html><body>hi</body></html>');
  assert.ok(out.errors.some(function (e) { return e.indexOf('trip-data') !== -1; }));
});

test('extractTripData 壞 JSON 回 null', function () {
  assert.strictEqual(v.extractTripData('<script id="trip-data" type="application/json">{oops</script>'), null);
});
