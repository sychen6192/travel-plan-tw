var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');
var v = require('../travel-plan-tw/assets/validate.js');
var b = require('../travel-plan-tw/assets/build.js');
var p = require('../travel-plan-tw/assets/parse.js');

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

// —— 契約層級的檢核 ——

function has(list, re) { return list.some(function (x) { return re.test(x); }); }
function patched(fn, opts) { var t = goodTrip(); fn(t); return v.validateTrip(t, opts); }

test('出發日跟第一天對不起來是 ERROR（提醒截止日會整批算錯）', function () {
  assert.ok(has(patched(function (t) { t.startDate = '2026-10-09'; }).errors, /startDate.*2026-10-09.*2026-10-10/));
});

test('日期倒退或重複是 ERROR，中間跳過幾天是警告', function () {
  assert.ok(has(patched(function (t) { t.days[1].date = '2026-10-10'; }).errors, /days\[1\]\.date/));
  assert.ok(has(patched(function (t) { t.days[2].date = '2026-10-09'; }).errors, /days\[2\]\.date/));
  var gap = patched(function (t) { t.days[2].date = '2026-10-14'; });
  assert.deepStrictEqual(gap.errors, []);
  assert.ok(has(gap.warnings, /days\[2\].*少了 2 天/));
});

test('不存在的日期是 ERROR', function () {
  assert.ok(has(patched(function (t) { t.days[1].date = '2026-02-30'; }).errors, /days\[1\]\.date.*2026-02-30/));
});

test('period 亂寫是 ERROR', function () {
  assert.ok(has(patched(function (t) { t.days[0].slots[0].period = '上午'; }).errors, /period.*morning/));
});

test('欄位打錯字會被點名並猜出正確寫法', function () {
  assert.ok(has(patched(function (t) { t.days[0].slots[0].opening_hours = '9'; }).warnings, /openingHours/));
});

test('型別錯到一半也不當機，其他問題照樣報', function () {
  var out = patched(function (t) { t.tips = '帶現金'; t.days[0].dining = '鹹粥'; t.days[1].slots = null; t.days[2] = 'x'; t.title = ''; });
  assert.ok(has(out.errors, /tips 要是陣列/));
  assert.ok(has(out.errors, /days\[0\]\.dining 要是陣列/));
  assert.ok(has(out.errors, /days\[2\] 要是物件/));
  assert.ok(has(out.errors, /缺 title/));
  [null, undefined, 3, 'x', [], {}, { days: {} }, { days: [] }, { days: [null] }].forEach(function (bad) {
    assert.ok(v.validateTrip(bad).errors.length > 0, JSON.stringify(bad));
  });
});

test('時區寫錯是 ERROR；出國又推不出時區是警告', function () {
  assert.ok(has(patched(function (t) { t.timezone = 'Tokyo'; }).errors, /timezone.*Tokyo.*Asia\/Tokyo/));
  var paris = patched(function (t) { t.days.forEach(function (d) { d.slots[0].lat = 48.8584; d.slots[0].lng = 2.2945 + Math.random() / 50; }); });
  assert.ok(has(paris.warnings, /timezone/));
  assert.ok(has(paris.warnings, /preTrip\.entry/));
  assert.ok(!has(patched(function () {}).warnings, /timezone|entry/), '國內行程不囉唆');
});

test('出發日與待辦截止日過了會提醒；沒給 today 就不判', function () {
  assert.ok(has(patched(function () {}, { today: '2026-12-01' }).warnings, /出發日 2026-10-10 已經過了/));
  var late = patched(function () {}, { today: '2026-10-01' });
  assert.ok(has(late.warnings, /高鐵早鳥票.*2026-09-12.*已經過了/));
  assert.ok(!has(patched(function () {}).warnings, /已經過了/));
});

// 高鐵、台鐵 28 天前開放，週五一次開放到四週後的週日
test('鐵路開賣日：週六是 29 天前、週日是 30 天前，寫錯會提醒', function () {
  function rail(start, reminder, days) {
    return patched(function (t) {
      t.startDate = start;
      t.days = [0, 1, 2].slice(0, days || 3).map(function (i) { return Object.assign({}, t.days[i], { date: p.addDays(start, i) }); });
      t.reminders = [reminder];
    }).warnings.filter(function (w) { return /leadDays 要寫|補上/.test(w); });
  }
  var ticket = function (more) { return Object.assign({ item: '高鐵早鳥票', leadDays: 28, time: '00:00', opens: true }, more); };
  // 2027-03-12 是週五
  assert.deepStrictEqual(rail('2027-03-12', ticket()), []);
  assert.match(rail('2027-03-13', ticket())[0], /2027-03-13（週六）.*2027-02-12（週五）.*要寫 29/);
  assert.match(rail('2027-03-12', ticket({ item: '台鐵回程票', date: '2027-03-14' }))[0], /2027-03-14（週日）.*2027-02-12（週五）.*要寫 30/);
  assert.deepStrictEqual(rail('2027-03-12', ticket({ item: '台鐵回程票', date: '2027-03-14', leadDays: 30 })), []);
  assert.match(rail('2027-03-15', ticket({ leadDays: 30 }))[0], /2027-02-15 開放，leadDays 要寫 28/);
  assert.match(rail('2027-03-12', ticket({ item: '高鐵回程票' }))[0], /補上 date/);
  assert.deepStrictEqual(rail('2027-03-12', ticket({ item: '高鐵 3/12 去程、3/14 回程' })), [], '來回寫在同一條');
  assert.match(rail('2027-03-12', ticket({ time: undefined }))[0], /零點就開賣.*"time": "00:00"/);
  assert.deepStrictEqual(rail('2027-03-13', { item: '高鐵早鳥最後購買日', leadDays: 5 }), [], '不是開放日就不管');
  assert.match(rail('2027-03-12', { item: '高鐵早鳥票開搶', leadDays: 28 })[0], /補上 "opens": true/, '寫的是開賣，卻會顯示成「最晚這天」');
  assert.match(rail('2027-03-12', { item: 'SHIBUYA SKY 夕陽場開賣', leadDays: 14 })[0], /補上 "opens": true/);
  assert.deepStrictEqual(rail('2027-03-12', { item: '先註冊好台鐵會員，隔天零點就開賣', leadDays: 29 }), [], '開賣前的準備有期限，不是開賣日');
  assert.deepStrictEqual(rail('2027-03-12', { item: '確認花火大會門票哪天開賣', leadDays: 60 }), [], '去查哪天開賣，也不是開賣日');
  assert.deepStrictEqual(rail('2027-03-13', { item: '預約奇美博物館', leadDays: 14, opens: true }), [], '不是鐵路就不管');
});

test('待辦的 date 是用到票的日子，寫成處理的日子會提醒', function () {
  var out = patched(function (t) { t.reminders[0].date = p.addDays(t.startDate, -28); });
  assert.ok(has(out.warnings, /reminders\[0\].*不在行程期間/));
});

test('待辦的 time 看不懂會提醒', function () {
  assert.ok(has(patched(function (t) { t.reminders[0].time = '一大早'; }).warnings, /reminders\[0\].*time「一大早」看不懂/));
});

test('票券種類認不得或沒寫，會提醒可以選哪些', function () {
  function kinds(kind) {
    return patched(function (t) { t.transport.candidates[0].kind = kind; }).warnings.filter(function (w) { return /kind/.test(w); });
  }
  assert.match(kinds('plane')[0], /「plane」認不得.*flight、hsr/);
  assert.match(kinds(undefined)[0], /沒寫 kind/);
  assert.deepStrictEqual(kinds('car'), []);
});

test('leadDays 不能是負數或小數', function () {
  assert.ok(has(patched(function (t) { t.reminders[0].leadDays = -3; }).errors, /reminders\[0\]\.leadDays/));
});

test('要預訂的點沒進待辦清單，使用者會漏掉', function () {
  var miss = patched(function (t) { Object.assign(t.days[2].slots[0], { needsBooking: true, leadDays: 7 }); });
  assert.ok(has(miss.warnings, /奇美博物館.*reminders/));
  var ok = patched(function (t) {
    Object.assign(t.days[2].slots[0], { needsBooking: true, leadDays: 7 });
    t.reminders.push({ item: '預約奇美博物館場次', leadDays: 7 });
  });
  assert.ok(!has(ok.warnings, /奇美博物館.*reminders/));
});

test('評分不是五分制是 ERROR', function () {
  assert.ok(has(patched(function (t) { t.days[0].slots[0].rating = 8.9; }).errors, /rating.*5/));
});

test('座標太粗、兩個不同的點座標一樣，都提醒', function () {
  assert.ok(has(patched(function (t) { t.days[0].slots[0].lat = 23; t.days[0].slots[0].lng = 120.2; }).warnings, /赤崁樓.*太粗/));
  assert.ok(has(patched(function (t) {
    t.days[1].slots[0].lat = t.days[0].slots[0].lat; t.days[1].slots[0].lng = t.days[0].slots[0].lng;
  }).warnings, /赤崁樓.*安平古堡.*座標一模一樣/));
});

test('環島、東京大阪這種本來就分散的行程不算離群', function () {
  var out = patched(function (t) {
    [[25.0338, 121.5646, '台北 101'], [23.9925, 121.6015, '花蓮市區'], [22.7554, 121.1503, '台東市區']].forEach(function (c, i) {
      t.days[i].slots[0] = { period: 'morning', name: c[2], lat: c[0], lng: c[1] };
    });
  });
  assert.ok(!has(out.warnings, /離群/));
});

test('標題寫的天數跟實際天數不同', function () {
  assert.ok(has(patched(function (t) { t.title = '台南五天四夜'; }).warnings, /標題寫 5 天.*3 天/));
  assert.ok(!has(patched(function (t) { t.title = '10 月 5 日出發的台南行'; }).warnings, /標題寫/));
  assert.ok(!has(patched(function (t) { t.title = '台南三天兩夜'; }).warnings, /標題寫/));
  ['北海道十二天', '北海道十二日遊', '北海道十二日十一夜'].forEach(function (title) {
    assert.ok(has(patched(function (t) { t.title = title; }).warnings, /標題寫 12 天.*3 天/), title + '：十二不是二');
  });
  assert.ok(has(patched(function (t) { t.title = '環島二十天'; }).warnings, /標題寫 20 天/));
});

test('一日遊不催住宿；每晚都寫了住哪也不催', function () {
  var day = patched(function (t) { t.title = '台南一日遊'; t.days = [t.days[0]]; delete t.hotelAreas; });
  assert.ok(!has(day.warnings, /hotelAreas/));
  var booked = patched(function (t) { delete t.hotelAreas; t.days[0].stay = { name: 'A' }; t.days[1].stay = { name: 'A' }; });
  assert.ok(!has(booked.warnings, /hotelAreas/));
  assert.ok(has(patched(function (t) { delete t.hotelAreas; }).warnings, /hotelAreas/));
});

test('已訂的票沒寫日期、或日期不在行程期間', function () {
  function ticket(date) { return patched(function (t) { t.transport.booked = [{ label: '去程', time: '09:00', date: date }]; }).warnings; }
  assert.ok(has(ticket(undefined), /去程.*沒寫 date/));
  assert.ok(has(ticket('2026-11-10'), /去程.*不在行程期間/));
  assert.ok(!has(ticket('2026-10-09'), /不在行程期間/), '前一晚出發很常見');
});

test('用語與簡體字會被點名', function () {
  assert.ok(has(patched(function (t) { t.tips = ['打車比較快']; }).warnings, /打車.*叫車/));
});

test('Commons 照片沒標作者、非 Commons 的照片，都提醒授權', function () {
  var out = patched(function (t) {
    t.days[0].slots[0].photo = 'https://commons.wikimedia.org/wiki/Special:FilePath/A.jpg?width=960';
    t.days[1].slots[0].photo = 'https://example.com/b.jpg';
  });
  assert.ok(has(out.warnings, /photoCredit.*赤崁樓/));
  assert.ok(has(out.warnings, /安平古堡.*授權/));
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
