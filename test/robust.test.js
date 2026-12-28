// 模型寫錯資料時，檢核要講得出哪裡錯，不能丟一串 stack trace；用 --force 硬產的頁面也不能冒出 undefined。
// 每次拿完整行程隨機弄壞幾格，亂數種子固定，結果可以重現。
var test = require('node:test');
var assert = require('node:assert');
var build = require('../travel-plan-tw/assets/build.js');
var validate = require('../travel-plan-tw/assets/validate.js');
var fullTrip = require('./fixtures/trip.js');

var JUNK = [null, '', 0, -1, 1e9, true, [], {}, 'x', '2027-02-30', '25:99', ['a', null], [[]], { name: null },
  '<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', 'javascript:alert(1)', '$&$1{{BODY}}', '\u202e😀\n\r'];

function cells(v, out) {
  if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { out.push([v, k]); cells(v[k], out); });
  return out;
}

test('隨機弄壞的行程：檢核與組裝都不會當掉，畫面沒有 undefined，也沒有逃出來的標籤', function () {
  var seed = 20270312;
  function pick(list) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return list[seed % list.length]; }
  for (var i = 0; i < 400; i++) {
    var trip = fullTrip(), broke = [];
    for (var n = 0; n <= i % 4; n++) {
      var cell = pick(cells(trip, [])), junk = pick(JUNK);
      cell[0][cell[1]] = junk;
      broke.push(cell[1] + ' = ' + JSON.stringify(junk));
    }
    validate.validateTrip(trip, { today: '2026-09-01' });
    var html = build.buildPage(trip), body = html.slice(html.indexOf('<body'), html.indexOf('id="trip-data"'));
    assert.doesNotMatch(body, /undefined|NaN|\[object |<script>alert|<img src=x|href="javascript/, broke.join('；'));
  }
});
