var test = require('node:test');
var assert = require('node:assert');
var s = require('../travel-plan-tw/assets/schema.js');

function trip(patch) {
  return Object.assign({
    title: 'X', startDate: '2027-03-12', disclaimer: '免責',
    days: [{ date: '2027-03-12', slots: [{ period: 'morning', name: 'A', lat: 23, lng: 120.2 }] }],
  }, patch);
}

test('最小的合法資料：沒有錯也沒有警告，乾淨版本跟原本一樣', function () {
  assert.deepStrictEqual(s.checkShape(trip()), { errors: [], warnings: [], clean: trip() });
});

test('乾淨版本丟掉型別錯的值、保住陣列索引', function () {
  var t = trip({ tips: '帶現金', zzz: 1 });
  t.days = ['x', t.days[0]];
  var clean = s.checkShape(t).clean;
  assert.strictEqual(clean.tips, undefined);
  assert.strictEqual(clean.zzz, undefined);
  assert.deepStrictEqual(clean.days[0], {});
  assert.strictEqual(clean.days[1].slots[0].name, 'A');
});

test('缺必填欄位指得出是哪一筆', function () {
  var out = s.checkShape(trip({ days: [{ date: '2027-03-12', slots: [{ period: 'morning', name: '赤崁樓', lng: 120.2 }] }] }));
  assert.deepStrictEqual(out.errors, ['缺 days[0].slots[0].lat（「赤崁樓」）']);
});

test('型別不對說得出要什麼、現在是什麼', function () {
  var out = s.checkShape(trip({
    tips: '帶現金', startDate: '2027-02-30', reminders: [{ item: '訂房', leadDays: '30' }],
    days: { date: '2027-03-12' },
  }));
  assert.deepStrictEqual(out.errors, [
    'startDate 要是存在的日期 YYYY-MM-DD，現在是 「2027-02-30」',
    'tips 要是陣列，現在是 「帶現金」',
    'reminders[0].leadDays 要是數字，現在是 「30」',
    'days 要是陣列，現在是 {"date":"2027-03-12"}',
  ]);
});

test('dishes 寫成字串陣列抓得到（以前會印出一排空白）', function () {
  var out = s.checkShape(trip({ days: [{ date: '2027-03-12', dining: [{ place: '阿堂', dishes: ['鹹粥'] }] }] }));
  assert.match(out.errors[0], /days\[0\]\.dining\[0\]\.dishes\[0\] 要是物件/);
});

test('packing 字串與字串陣列都收', function () {
  assert.deepStrictEqual(s.checkShape(trip({ preTrip: { packing: '薄外套' } })).errors, []);
  assert.deepStrictEqual(s.checkShape(trip({ preTrip: { packing: ['薄外套', '雨傘'] } })).errors, []);
  assert.strictEqual(s.checkShape(trip({ preTrip: { packing: [1] } })).errors.length, 1);
});

test('契約外的欄位是警告，並猜出原本想寫哪個', function () {
  function hint(slotPatch, diningPatch) {
    var t = trip();
    Object.assign(t.days[0].slots[0], slotPatch);
    if (diningPatch) t.days[0].dining = [Object.assign({ place: 'B' }, diningPatch)];
    var out = s.checkShape(t);
    assert.deepStrictEqual(out.errors, []);
    return out.warnings[0];
  }
  assert.match(hint({ opening_hours: '9' }), /是不是要寫 openingHours？/);
  assert.match(hint({ openingHour: '9' }), /是不是要寫 openingHours？/);
  assert.match(hint({ hours: '9' }), /是不是要寫 openingHours？/);
  assert.match(hint({}, { openingHours: '9' }), /是不是要寫 hours？/);
  assert.match(hint({ image: 'x' }), /是不是要寫 photo？/);
  assert.doesNotMatch(hint({ zzzzzz: 1 }), /是不是/);
});

test('null 與空字串當成沒寫，不報型別錯', function () {
  var out = s.checkShape(trip({ theme: null, timezone: '' }));
  assert.deepStrictEqual([out.errors, out.warnings], [[], []]);
});
