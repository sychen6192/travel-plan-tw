// 發佈前最容易忘的事：版本號、授權檔、範例、連結，分散在好幾個檔案，用測試守著。
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');
var validate = require('../travel-plan-tw/assets/validate.js');
var samples = require('../scripts/samples.js');

var ROOT = path.join(__dirname, '..');
function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
function json(p) { return JSON.parse(read(p)); }

test('版本號一致：plugin、marketplace、package、SKILL.md、CHANGELOG', function () {
  var v = json('.claude-plugin/plugin.json').version;
  assert.strictEqual(json('.claude-plugin/marketplace.json').plugins[0].version, v);
  assert.strictEqual(json('package.json').version, v);
  assert.strictEqual(/^\s+version: "([^"]+)"$/m.exec(read('travel-plan-tw/SKILL.md'))[1], v);
  assert.match(read('CHANGELOG.md'), new RegExp('^## \\[' + v.replace(/\./g, '\\.') + '\\]', 'm'));
});

test('skill 資料夾單獨拿走也帶著授權', function () {
  assert.strictEqual(read('travel-plan-tw/LICENSE'), read('LICENSE'));
  assert.match(read('travel-plan-tw/THIRD_PARTY_NOTICES.md'), /Lucide/);
});

test('SKILL.md 符合 Agent Skills 規格', function () {
  var text = read('travel-plan-tw/SKILL.md'), head = /^---\n([\s\S]*?)\n---\n/.exec(text)[1];
  assert.strictEqual(/^name: (.+)$/m.exec(head)[1], 'travel-plan-tw', 'name 要跟資料夾同名');
  assert.ok(/^description: (.+)$/m.exec(head)[1].length <= 1024);
  assert.ok(/^compatibility: (.+)$/m.exec(head)[1].length <= 500);
  assert.ok(text.split('\n').length <= 500);
  assert.doesNotMatch(head, /[<>]/, 'frontmatter 不能有角括號');
});

test('文件裡的相對連結都指得到檔案', function () {
  ['README.md', 'INSTALL.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'SECURITY.md', 'travel-plan-tw/SKILL.md', 'travel-plan-tw/THIRD_PARTY_NOTICES.md',
    'travel-plan-tw/references/page-contract.md', 'travel-plan-tw/references/research-guide.md', 'travel-plan-tw/references/porting.md'].forEach(function (doc) {
    read(doc).replace(/\]\((?!https?:|mailto:|#)([^)#\s]+)(?:#[^)]*)?\)|src="(?!https?:)([^"]+)"/g, function (all, a, b) {
      var target = path.join(ROOT, path.dirname(doc), decodeURIComponent(a || b));
      assert.ok(fs.existsSync(target), doc + ' 連到不存在的 ' + (a || b));
      return all;
    });
  });
});

test('README 示範的檢核訊息，跟程式真的會印的一樣', function () {
  function stop(name, time, lat, lng, more) { return Object.assign({ period: 'morning', name: name, time: time, lat: lat, lng: lng }, more); }
  var out = validate.validateTrip({
    title: '台南 2 天 1 夜', startDate: '2027-01-05', disclaimer: '本頁資訊由 AI 依公開資料整理，可能有誤或已經變動，出發前請以官方公告為準。',
    reminders: [{ item: '奇美博物館預約', leadDays: 14 }],
    days: [
      { date: '2027-01-05', slots: [stop('赤崁樓', '10:00–11:30', 22.9975, 120.2025), stop('安平古堡', '11:40–13:00', 23.0015, 120.1606, { transport: { mode: '公車', duration: '約 25 分鐘' } })] },
      { date: '2027-01-06', slots: [stop('奇美博物館', '10:00–12:00', 22.9347, 120.226, { closedDays: '週三休' })] },
    ],
  }, { today: '2026-12-28' });
  var shown = /```\n(✗ ERROR[\s\S]*?)\n\n沒有輸出檔案/.exec(read('README.md'))[1].split('\n').map(function (l) { return l.replace(/^\S+ \S+\s+/, ''); });
  assert.strictEqual(shown.length, 3);
  shown.forEach(function (line) { assert.ok(out.errors.concat(out.warnings).indexOf(line) !== -1, 'README 寫的不是現在的訊息：' + line); });
});

samples().forEach(function (s) {
  test('範例 ' + s.name + '：沒有 ERROR，HTML 跟資料同步', function () {
    assert.deepStrictEqual(validate.validateTrip(s.trip).errors, []);
    assert.ok(fs.readFileSync(s.out, 'utf8') === s.html, '跑 npm run samples 重新產生範例');
  });
});
