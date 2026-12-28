var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');
var b = require('../travel-plan-tw/assets/build.js');
var icons = require('../travel-plan-tw/assets/icons.js');
var extractTripData = require('../travel-plan-tw/assets/load.js').extractTripData;
var fullTrip = require('./fixtures/trip.js');

var TEMPLATE = fs.readFileSync(path.join(__dirname, '../travel-plan-tw/assets/template.html'), 'utf8');

test('主題：參數 > trip.theme > 標題雜湊，同一個標題每次都一樣', function () {
  var t = fullTrip();
  assert.match(b.buildPage(t, 'night'), /data-theme="night"/);
  assert.match(b.buildPage(t), /data-theme="tea"/);
  delete t.theme;
  assert.match(b.buildPage(t), new RegExp('data-theme="' + b.pickTheme(t.title) + '"'));
  assert.ok(b.THEMES.indexOf(b.pickTheme('台南 3 天 2 夜')) !== -1);
  t.theme = 'neon';
  assert.match(b.buildPage(t), new RegExp('data-theme="' + b.pickTheme(t.title) + '"'), '不認識的主題退回雜湊，不寫進屬性');
});

test('內嵌資料一字不差取得回來，也逃不出 script 區塊', function () {
  var t = fullTrip();
  t.tips = ['</script><script>alert(1)</script>', '反斜線 \\ 引號 " 換行 \n 結束', '$& $1 $$'];
  var html = b.buildPage(t);
  assert.deepStrictEqual(extractTripData(html), t);
  assert.strictEqual(html.split('<script>alert(1)').length, 1);
});

test('行程文字長得像佔位符也只是普通文字', function () {
  var t = fullTrip();
  t.title = '{{SCRIPT}}';
  t.tips = ['{{TRIP_JSON}}', '$&'];
  var html = b.buildPage(t);
  assert.match(html, /<title>\{\{SCRIPT\}\}<\/title>/);
  assert.match(html, /<li>\{\{TRIP_JSON\}\}<\/li>/);
  assert.match(html, /<li>\$&amp;<\/li>/);
  assert.strictEqual(html.split('function initTravelMap').length, 2, '引擎只內聯一次');
});

test('樣板的佔位符全部有填', function () {
  assert.doesNotMatch(b.buildPage(fullTrip()), /\{\{[A-Z_]+\}\}/);
  assert.match(b.buildPage(fullTrip()), /<meta name="description" content="2026\/10\/10（六）｜赤崁樓、林百貨、花園夜市">/);
});

test('型別錯的欄位不進畫面，內嵌資料維持原樣', function () {
  var t = fullTrip();
  t.tips = '不是陣列';
  t.days[0].slots[0].rating = '4.4 顆星';
  t.days[0].dining = { meal: '午餐' };
  var html = b.buildPage(t), body = html.slice(html.indexOf('<body>'), html.indexOf('id="trip-data"'));
  assert.doesNotMatch(body, /undefined|\[object Object\]|不是陣列|4\.4 顆星/);
  assert.deepStrictEqual(extractTripData(html), t);
});

test('頁面用到的圖示都有定義，沒用到的不出貨', function () {
  var html = b.buildPage(fullTrip());
  html.replace(/href="#i-([a-z]+)"/g, function (_, name) {
    assert.ok(icons.ICONS[name], '沒有這個圖示：' + name);
    assert.ok(html.indexOf('id="i-' + name + '"') !== -1, 'sprite 少了 ' + name);
    return '';
  });
  assert.doesNotMatch(html, /id="i-ship"/);
});

test('內聯的腳本語法沒壞、整行註解有拿掉', function () {
  var html = b.buildPage(fullTrip()), script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  assert.doesNotThrow(function () { new Function(script); });
  assert.doesNotMatch(script, /^\s*\/\/ /m);
});

test('頁面自成一檔：除了 CDN 與圖磚，不引用任何外部資源', function () {
  assert.doesNotMatch(TEMPLATE, /<(?:script|link|img)[^>]+(?:src|href)="(?!data:)/);
  assert.doesNotMatch(TEMPLATE, /@import|url\((?!"data:)/);
});

test('fileName：去掉各系統不收的字元，全空有備援', function () {
  assert.strictEqual(b.fileName('台南 3/4 天: "吃" <爆>?'), '台南 34 天 吃 爆');
  assert.strictEqual(b.fileName('../../etc/passwd'), 'etcpasswd');
  assert.strictEqual(b.fileName('???'), '旅遊行程');
  assert.strictEqual(b.fileName(undefined), '旅遊行程');
});

test('頁面記得是哪一版做的，回報問題和改舊頁面都用得到', function () {
  var version = /version: "([\d.]+)"/.exec(fs.readFileSync(path.join(__dirname, '../travel-plan-tw/SKILL.md'), 'utf8'))[1];
  assert.ok(b.buildPage(fullTrip()).includes('<meta name="generator" content="travel-plan-tw ' + version + '">'));
});
