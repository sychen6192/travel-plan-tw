// 契約有三份：給模型看的 page-contract.md、給程式用的 schema.js、給測試用的 fixtures。這裡確認三邊講的是同一件事。
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');
var schema = require('../travel-plan-tw/assets/schema.js');
var validate = require('../travel-plan-tw/assets/validate.js');
var parse = require('../travel-plan-tw/assets/parse.js');
var fullTrip = require('./fixtures/trip.js');

var DOC = fs.readFileSync(path.join(__dirname, '../travel-plan-tw/references/page-contract.md'), 'utf8');

// 拿掉 // 註解，字串裡的 https:// 要留著
function example() {
  var code = /```js\n([\s\S]*?)```/.exec(DOC)[1];
  return JSON.parse(code.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*/g, function (_, str) { return str || ''; }));
}

// schema 的每個末端欄位：'days[].slots[].name'
function leaves(spec, at) {
  if (typeof spec === 'string') return [at];
  if (Array.isArray(spec)) return leaves(spec[0], at + '[]');
  return Object.keys(spec).reduce(function (out, k) { return out.concat(leaves(spec[k], at ? at + '.' + k : k)); }, []);
}

function hasValue(data, at) {
  return at.replace(/\[\]/g, '.*').split('.').reduce(function (nodes, key) {
    return nodes.reduce(function (out, n) {
      if (key === '*') return out.concat(Array.isArray(n) ? n : []);
      return n && typeof n === 'object' && n[key] !== undefined ? out.concat([n[key]]) : out;
    }, []);
  }, [data]).length > 0;
}

// 同一種格式用在兩個地方（已訂與待選的票券、行程點與回住處的交通），其中一邊示範過就算
var TWINS = [['.candidates[]', '.booked[]'], ['.booked[]', '.candidates[]'], ['.stay.transport', '.slots[].transport']];

function uncovered(data) {
  return leaves(schema.TRIP, '').filter(function (at) {
    return !hasValue(data, at) && !TWINS.some(function (t) { return at.indexOf(t[0]) !== -1 && hasValue(data, at.replace(t[0], t[1])); });
  });
}

test('契約文件的範例：能解析，而且照抄不會有任何 ERROR 或 WARNING', function () {
  assert.deepStrictEqual(validate.validateTrip(example()), { errors: [], warnings: [] });
});

test('契約文件的範例涵蓋 schema 的每個欄位', function () {
  assert.deepStrictEqual(uncovered(example()), []);
});

test('共用 fixture 涵蓋 schema 的每個欄位', function () {
  assert.deepStrictEqual(uncovered(fullTrip()), []);
});

test('契約文件列出所有主題與交通種類', function () {
  schema.THEMES.concat(schema.KINDS).forEach(function (word) {
    assert.match(DOC, new RegExp('[ ｜：]' + word + '[ ｜\\n]'), '沒提到 ' + word);
  });
});

test('契約說「照這樣寫才抓得到撞期」的公休寫法，檢核真的讀得到', function () {
  var forms = /\n\| `closedDays` \| ([^。]+)。/.exec(DOC)[1].match(/`[^`]+`/g);
  assert.ok(forms.length > 1);
  forms.forEach(function (x) { assert.ok(parse.parseWeekdaySpec(x.slice(1, -1)), x + ' 檢核看不懂，不能寫成抓得到'); });
});
