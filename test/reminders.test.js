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

test('空清單回空陣列', function () {
  assert.deepStrictEqual(computeReminders('2026-10-10', []), []);
  assert.deepStrictEqual(computeReminders('2026-10-10', null), []);
});
