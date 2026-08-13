var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');
var b = require('../travel-plan-tw/assets/build.js');
var extractTripData = require('../travel-plan-tw/assets/validate.js').extractTripData;

var ASSETS = path.join(__dirname, '..', 'travel-plan-tw', 'assets');
var template = fs.readFileSync(path.join(ASSETS, 'template.html'), 'utf8');
var mapJs = fs.readFileSync(path.join(ASSETS, 'map.js'), 'utf8');

function trip() {
  return {
    title: '測試行程',
    startDate: '2026-10-10',
    disclaimer: '本頁全部資訊為 AI 整理的參考，可能不準確或過時，請以官方公告為準。',
    tips: ['</script><script>alert(1)</script>'],
    days: [{ date: '2026-10-10', slots: [{ period: 'morning', name: '赤崁樓', lat: 22.9975, lng: 120.2025 }] }],
  };
}

test('指定主題會落在 data-theme', function () {
  var html = b.buildHTML(template, trip(), mapJs, 'night');
  assert.match(html, /data-theme="night"/);
});

test('沒指定主題：trip.theme 優先，再來標題雜湊（結果穩定）', function () {
  var t = trip();
  t.theme = 'forest';
  assert.match(b.buildHTML(template, t, mapJs), /data-theme="forest"/);
  var picked = b.pickTheme('台南 3 天 2 夜');
  assert.ok(b.THEMES.indexOf(picked) !== -1);
  assert.strictEqual(b.pickTheme('台南 3 天 2 夜'), picked);
});

test('trip-data 內嵌可取回且資料不失真', function () {
  var html = b.buildHTML(template, trip(), mapJs, 'tea');
  var back = extractTripData(html);
  assert.ok(back, 'trip-data 要能解析');
  assert.strictEqual(back.title, '測試行程');
  assert.strictEqual(back.tips[0], '</script><script>alert(1)</script>');
});

test('JSON 裡的 </script> 不會逃出 script 區塊', function () {
  var html = b.buildHTML(template, trip(), mapJs, 'tea');
  var block = html.match(/<script[^>]*id="trip-data"[^>]*>([\s\S]*?)<\/script>/)[1];
  assert.strictEqual(block.indexOf('</script'), -1, 'JSON 內文不得含未跳脫的 </script');
});

test('nextStepHint：skill 在 cwd 底下用相對路徑', function () {
  assert.strictEqual(
    b.nextStepHint('/home/me/proj', '/home/me/proj/skills/travel-plan-tw/assets', 'out.html'),
    'node "skills/travel-plan-tw/assets/validate.js" "out.html"'
  );
});

test('nextStepHint：cwd 在別的目錄樹時印絕對路徑，不吐 ../home/…', function () {
  var hint = b.nextStepHint('/tmp', '/home/me/.hermes/skills/travel-plan-tw/assets', 'out.html');
  assert.strictEqual(hint, 'node "/home/me/.hermes/skills/travel-plan-tw/assets/validate.js" "out.html"');
  assert.strictEqual(hint.indexOf('../'), -1, '不該出現往上跳的相對路徑');
});

test('nextStepHint：中文檔名有空格，路徑要加引號才複製得動', function () {
  var hint = b.nextStepHint('/tmp', '/opt/skill/assets', '台南 3 天 2 夜.html');
  assert.match(hint, /"台南 3 天 2 夜\.html"$/);
});

test('佔位符全部換掉、引擎有內聯', function () {
  var html = b.buildHTML(template, trip(), mapJs, 'tea');
  assert.strictEqual(html.indexOf('{{'), -1, '不得殘留 {{ 佔位符');
  assert.match(html, /function initTravelMap/);
  assert.match(html, /<title>測試行程<\/title>/);
});
