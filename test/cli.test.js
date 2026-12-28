// 命令列行為：使用者（和照 SKILL.md 跑的模型）實際碰到的樣子
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var spawnSync = require('child_process').spawnSync;
var fullTrip = require('./fixtures/trip.js');

var ASSETS = path.join(__dirname, '..', 'travel-plan-tw', 'assets');

function sandbox(t) {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), '行程 測試-')); // 中文加空格的路徑也要能跑
  t.after(function () { fs.rmSync(dir, { recursive: true, force: true }); });
  return {
    write: function (name, data) { fs.writeFileSync(path.join(dir, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2)); },
    read: function (name) { return fs.readFileSync(path.join(dir, name), 'utf8'); },
    files: function () { return fs.readdirSync(dir).sort(); },
    run: function (script, args) {
      var r = spawnSync(process.execPath, [path.join(ASSETS, script)].concat(args), { cwd: dir, encoding: 'utf8' });
      return { code: r.status, out: r.stdout + r.stderr };
    },
  };
}

test('build：檢核通過就輸出，檔名預設用標題', function (t) {
  var s = sandbox(t);
  s.write('trip.json', fullTrip());
  var r = s.run('build.js', ['trip.json']);
  assert.strictEqual(r.code, 0, r.out);
  assert.deepStrictEqual(s.files(), ['trip.json', '台南 3 天 2 夜.html']);
  assert.match(r.out, /✓ 已輸出 .*台南 3 天 2 夜\.html/);
});

test('build：有 ERROR 就不輸出，--force 才放行', function (t) {
  var s = sandbox(t), bad = fullTrip();
  bad.days[0].slots[0].closedDays = '週六公休'; // 2026-10-10 正好是週六
  s.write('trip.json', bad);
  var r = s.run('build.js', ['trip.json', '-o', 'a.html']);
  assert.strictEqual(r.code, 1);
  assert.match(r.out, /ERROR.*赤崁樓/);
  assert.match(r.out, /沒有輸出檔案/);
  assert.deepStrictEqual(s.files(), ['trip.json']);
  assert.strictEqual(s.run('build.js', ['trip.json', '-o', 'a.html', '--force']).code, 0);
  assert.deepStrictEqual(s.files(), ['a.html', 'trip.json']);
});

test('build：--ics 另外輸出行事曆檔', function (t) {
  var s = sandbox(t);
  s.write('trip.json', fullTrip());
  assert.strictEqual(s.run('build.js', ['trip.json', '-o', 'a.html', '--ics', '--theme', 'night']).code, 0);
  assert.match(s.read('a.ics'), /^BEGIN:VCALENDAR\r\n/);
  assert.match(s.read('a.html'), /data-theme="night"/);
});

test('build：輸出資料夾不存在時說清楚，不丟 stack trace', function (t) {
  var s = sandbox(t);
  s.write('trip.json', fullTrip());
  var r = s.run('build.js', ['trip.json', '-o', path.join('沒有這層', 'a.html')]);
  assert.strictEqual(r.code, 1);
  assert.match(r.out, /寫不進 .*a\.html：資料夾不存在/);
  assert.doesNotMatch(r.out, /at Object|node:fs/);
});

test('build：參數打錯會說怎麼用，不默默照跑', function (t) {
  var s = sandbox(t);
  s.write('trip.json', fullTrip());
  [[], ['trip.json', '--them', 'tea'], ['trip.json', '--theme', 'neon'], ['trip.json', '-o']].forEach(function (args) {
    var r = s.run('build.js', args);
    assert.strictEqual(r.code, 2, args.join(' '));
    assert.match(r.out, /用法|可用/);
  });
  assert.deepStrictEqual(s.files(), ['trip.json']);
});

test('build：檔案不在、JSON 壞掉都講得出是哪裡', function (t) {
  var s = sandbox(t);
  assert.match(s.run('build.js', ['沒有.json']).out, /找不到檔案 沒有\.json/);
  s.write('bad.json', '{\n  "title": "台南",\n  "days": [,]\n}');
  var r = s.run('build.js', ['bad.json']);
  assert.strictEqual(r.code, 1);
  assert.match(r.out, /JSON 第 3 行/);
  assert.doesNotMatch(r.out, /at .*\.js:\d+/, '不該吐堆疊給使用者看');
});

test('build：Windows 記事本存的 BOM 不影響', function (t) {
  var s = sandbox(t);
  s.write('trip.json', '\uFEFF' + JSON.stringify(fullTrip()));
  assert.strictEqual(s.run('build.js', ['trip.json', '-o', 'a.html']).code, 0);
});

test('extract → 改 → build：資料原封不動繞一圈', function (t) {
  var s = sandbox(t);
  s.write('trip.json', fullTrip());
  s.run('build.js', ['trip.json', '-o', 'a.html']);
  var r = s.run('extract.js', ['a.html']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /days\[0\] 2026-10-10 .+：\[0\] 赤崁樓、\[1\] 林百貨、\[2\] 花園夜市/);
  assert.doesNotMatch(r.out, /舊版/);
  assert.deepStrictEqual(JSON.parse(s.read('a.trip.json')), fullTrip());
  assert.strictEqual(s.run('build.js', ['a.trip.json', '-o', 'b.html']).code, 0);
  assert.strictEqual(s.read('b.html'), s.read('a.html'), '沒改資料，重組出來要一模一樣');
});

test('extract：2.0 之前做的頁面會說一聲，重組後外觀會變', function (t) {
  var s = sandbox(t);
  s.write('trip.json', fullTrip());
  s.run('build.js', ['trip.json', '-o', 'a.html']);
  s.write('old.html', s.read('a.html').replace(/<meta name="generator"[^>]*>/, ''));
  var r = s.run('extract.js', ['old.html']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /舊版.*外觀會變/);
});

test('extract：不蓋掉還沒重組的修改', function (t) {
  var s = sandbox(t);
  s.write('trip.json', fullTrip());
  s.run('build.js', ['trip.json', '-o', 'a.html']);
  s.write('a.trip.json', '我改到一半');
  assert.strictEqual(s.run('extract.js', ['a.html']).code, 1);
  assert.strictEqual(s.read('a.trip.json'), '我改到一半');
  assert.strictEqual(s.run('extract.js', ['a.html', '--force']).code, 0);
});

test('photos：只改 trip.json，拿 HTML 來不會把整份網頁蓋掉', function (t) {
  var s = sandbox(t);
  s.write('trip.json', fullTrip());
  s.run('build.js', ['trip.json', '-o', 'a.html']);
  var before = s.read('a.html'), r = s.run('photos.js', ['a.html']);
  assert.strictEqual(r.code, 2);
  assert.match(r.out, /extract\.js/);
  assert.strictEqual(s.read('a.html'), before);
});

test('extract：不是本 skill 產的 HTML 會講清楚', function (t) {
  var s = sandbox(t);
  s.write('x.html', '<!DOCTYPE html><p>別人的網頁</p>');
  var r = s.run('extract.js', ['x.html']);
  assert.strictEqual(r.code, 1);
  assert.match(r.out, /不是本 skill 產的/);
});

test('validate：json 和成品 HTML 都能檢查', function (t) {
  var s = sandbox(t);
  s.write('trip.json', fullTrip());
  s.run('build.js', ['trip.json', '-o', 'a.html']);
  assert.strictEqual(s.run('validate.js', ['trip.json']).code, 0);
  assert.strictEqual(s.run('validate.js', ['a.html']).code, 0);
  assert.strictEqual(s.run('validate.js', []).code, 2);
});
