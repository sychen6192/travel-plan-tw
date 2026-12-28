var test = require('node:test');
var assert = require('node:assert');
var load = require('../travel-plan-tw/assets/load.js');

test('JSON 壞掉時指得出是第幾行', function () {
  [
    ['{\n  "title": "台南"\n  "days": []\n}', 3],                 // 少逗號
    ['{\n  "title": "台南",\n}', 3],                               // 多逗號
    ['{\n  "a": [1,\n  2,,\n  3]\n}', 3],
    ['{\n  "a": 1,\n  // 註解\n  "b": 2\n}', 3],
    ['{\n  "a": "他說"好"",\n  "b": 2\n}', 2],                     // 引號沒跳脫
    ['{\n  "a": "第一行\n第二行"\n}', 2],                          // 字串裡直接換行
    ['{\n  "a": true,\n  "b": 1.5,\n  "c": [\n', 5],               // 檔案沒寫完
  ].forEach(function (c) {
    assert.throws(function () { load.parseTrip(c[0]); }, new RegExp('JSON 第 ' + c[1] + ' 行'), JSON.stringify(c[0]));
  });
});

test('json、帶 BOM 的 json、成品 HTML 都讀得進來', function () {
  assert.deepStrictEqual(load.parseTrip('{"title":"a"}'), { title: 'a' });
  assert.deepStrictEqual(load.parseTrip('\uFEFF{"title":"a"}'), { title: 'a' });
  assert.deepStrictEqual(load.parseTrip('<html><script id="trip-data" type="application/json">{"title":"a"}</script>'), { title: 'a' });
});

test('HTML 裡沒有行程資料，或資料壞掉，要說清楚', function () {
  assert.throws(function () { load.parseTrip('<html></html>'); }, /不是本 skill 產的/);
  assert.throws(function () { load.parseTrip('<script id="trip-data">{壞</script>'); }, /資料區塊壞了/);
  assert.strictEqual(load.extractTripData('<p>'), null);
});

test('檔案不存在', function () {
  assert.throws(function () { load.loadTrip('/沒有/這個.json'); }, /找不到檔案/);
});
