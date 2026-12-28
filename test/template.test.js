// 樣板的品質守門：六主題對比、class 與樣式對得上。改配色或 class 後這裡會抓。
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');
var b = require('../travel-plan-tw/assets/build.js');
var fullTrip = require('./fixtures/trip.js');

function asset(name) { return fs.readFileSync(path.join(__dirname, '../travel-plan-tw/assets', name), 'utf8'); }
var CSS = /<style>([\s\S]*?)<\/style>/.exec(asset('template.html'))[1].replace(/\/\*[\s\S]*?\*\//g, '');

function tokens(block) {
  var out = {};
  block.replace(/(--[\w-]+):\s*(#[0-9A-Fa-f]{6})/g, function (_, k, v) { out[k] = v; return ''; });
  return out;
}

// 樣板裡 :root 是 tea，其他主題只寫跟 tea 不同的變數
var BASE = tokens(/:root\s*\{([^}]*)\}/.exec(CSS)[1]);
function palette(theme) {
  if (theme === 'tea') return BASE;
  var m = new RegExp('html\\[data-theme="' + theme + '"\\]\\s*\\{([^}]*)\\}').exec(CSS);
  assert.ok(m, '樣板沒有 ' + theme + ' 主題');
  return Object.assign({}, BASE, tokens(m[1]));
}

function luminance(hex) {
  var c = [1, 3, 5].map(function (i) {
    var v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, z) {
  var x = luminance(a), y = luminance(z);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

b.THEMES.forEach(function (theme) {
  test('配色 ' + theme + '：文字 4.5:1、線條與圖形 3:1（WCAG AA）', function () {
    var c = palette(theme), pairs = [
      ['--text', '--bg'], ['--text', '--bg-card'], ['--text', '--accent-soft'],
      ['--text-dim', '--bg'], ['--text-dim', '--bg-card'], ['--text-dim', '--accent-soft'],
      ['--accent', '--bg'], ['--accent', '--bg-card'], ['--accent', '--accent-soft'], ['--accent-ink', '--accent'],
      ['--ok', '--ok-soft'], ['--ok', '--bg'], ['--warn', '--warn-soft'], ['--warn', '--bg-card'],
      ['--hero-ink', '--hero'], ['--hero', '--hero-ink'],
    ];
    pairs.forEach(function (p) {
      var v = contrast(c[p[0]], c[p[1]]);
      assert.ok(v >= 4.5, p[0] + ' 在 ' + p[1] + ' 上只有 ' + v.toFixed(2) + ':1');
    });
    for (var i = 1; i <= 7; i++) {
      assert.ok(contrast(c['--day-ink'], c['--d' + i]) >= 4.5, '第 ' + i + ' 天的顏色上，文字看不清楚');
      assert.ok(contrast(c['--d' + i], c['--bg']) >= 3, '第 ' + i + ' 天的線在背景上看不清楚');
    }
  });
});

test('頁面上每個 class 都有樣式，沒有寫了沒人用的', function () {
  // 只給腳本或結構掛勾、本來就不需要樣式的
  var hooks = ['stop', 'day', 'sec', 'pass', 'info', 'hotel', 'area', 'alt', 'budget', 'trip__days', 'trip', 'wrap', 'side--stay', 'ov__day'];
  var used = {}, html = b.buildPage(fullTrip());
  html.slice(html.indexOf('<body>'), html.indexOf('<script id="trip-data"')).replace(/class="([^"]+)"/g, function (_, list) {
    list.split(/\s+/).forEach(function (c) { used[c] = 1; });
    return '';
  });
  var styled = {};
  CSS.replace(/\.([a-zA-Z][\w-]*)/g, function (_, c) { styled[c] = 1; return ''; });
  Object.keys(used).forEach(function (c) { assert.ok(styled[c] || hooks.indexOf(c) !== -1, 'class「' + c + '」在樣板裡沒有樣式'); });

  var source = asset('render.js') + asset('icons.js') + asset('map.js') + asset('page.js');
  Object.keys(styled).forEach(function (c) {
    if (/^(leaflet|d\d$|w3$|org$)/.test(c) || used[c]) return;
    assert.ok(source.indexOf(c) !== -1 || source.indexOf(c.replace(/^.*--/, '--')) !== -1, '樣式「.' + c + '」沒有地方用到');
  });
});

test('收錄的圖示都有用到', function () {
  var source = asset('render.js');
  Object.keys(require('../travel-plan-tw/assets/icons.js').ICONS).forEach(function (k) {
    assert.ok(source.indexOf("'" + k + "'") !== -1, '沒人用的圖示：' + k);
  });
});

test('CDN 版本釘死、帶 SRI', function () {
  var page = asset('page.js');
  var libs = page.match(/'(?:@[\w-]+\/)?[\w-]+@\d+\.\d+\.\d+\/[^']+', 'sha384-[A-Za-z0-9+\/]{64}'/g);
  assert.strictEqual(libs.length, 5);
  assert.match(page, /n\.integrity = lib\[1\]/);
  assert.match(page, /n\.crossOrigin = 'anonymous'/);
});
