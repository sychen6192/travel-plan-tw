var test = require('node:test');
var assert = require('node:assert');
var computeReminders = require('../travel-plan-tw/assets/reminders.js').computeReminders;

test('依截止日升冪排序', function () {
  var out = computeReminders('2026-10-10', [
    { item: '訂民宿', leadDays: 3 },
    { item: '高鐵早鳥', leadDays: 28 },
  ]);
  assert.strictEqual(out[0].item, '高鐵早鳥');
  assert.strictEqual(out[1].item, '訂民宿');
});

test('截止日 = 出發日往前推 leadDays 天', function () {
  var out = computeReminders('2026-10-10', [{ item: '高鐵早鳥', leadDays: 28 }]);
  assert.strictEqual(out[0].deadline, '2026-09-12');
});

test('leadDays 0 就是出發當天', function () {
  var out = computeReminders('2026-10-10', [{ item: '退房前確認', leadDays: 0 }]);
  assert.strictEqual(out[0].deadline, '2026-10-10');
});

test('跨年往前推不會壞', function () {
  var out = computeReminders('2026-01-05', [{ item: '訂機票', leadDays: 10 }]);
  assert.strictEqual(out[0].deadline, '2025-12-26');
});

test('有寫 date 就從那天往前算：回程票的開賣日不是從出發日算', function () {
  var out = computeReminders('2026-10-10', [{ item: '回程票', date: '2026-10-12', leadDays: 28, opens: true }]);
  assert.deepStrictEqual(out, [{ item: '回程票', opens: true, deadline: '2026-09-14', time: '', before: 26 }]);
});

test('before 是出發前幾天，旅途中才要做的是負數', function () {
  var out = computeReminders('2026-10-10', [
    { item: '訂房', leadDays: 14 }, { item: '退房前確認', leadDays: 0 }, { item: '取票', date: '2026-10-12', leadDays: 0 },
  ]);
  assert.deepStrictEqual(out.map(function (r) { return r.before; }), [14, 0, -2]);
});

test('time 整理成 HH:MM，同一天照時間排；看不懂就當沒寫', function () {
  var out = computeReminders('2026-10-10', [
    { item: '樂園', leadDays: 28, time: '晚上 11 點', opens: true }, { item: '高鐵', leadDays: 28, time: '0:00', opens: true }, { item: '訂房', leadDays: 28, time: '早一點' },
  ]);
  assert.deepStrictEqual(out.map(function (r) { return r.item + r.time; }), ['訂房', '高鐵00:00', '樂園23:00']);
});

test('空清單回空陣列', function () {
  assert.deepStrictEqual(computeReminders('2026-10-10', []), []);
  assert.deepStrictEqual(computeReminders('2026-10-10', null), []);
});

test('opens 帶得過去，沒寫就是 false', function () {
  var out = computeReminders('2026-10-10', [{ item: '高鐵早鳥', leadDays: 28, opens: true }, { item: '訂房', leadDays: 14 }]);
  assert.deepStrictEqual(out.map(function (r) { return r.opens; }), [true, false]);
});

test('出發日或天數壞掉就跳過那筆，不丟例外', function () {
  assert.deepStrictEqual(computeReminders('2026/10/10', [{ item: '訂房', leadDays: 3 }]), []);
  assert.deepStrictEqual(computeReminders('2026-10-10', [{ item: '訂房' }]), []);
});
