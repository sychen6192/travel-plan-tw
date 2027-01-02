// 用真的瀏覽器把範例頁跑過一遍：版面、離線、互動地圖換供應商、旅途中模式。只有開發時需要，skill 本體不靠這些套件。
//   npm install --no-save playwright leaflet@1.9.4 maplibre-gl@5.24.2 @maplibre/maplibre-gl-leaflet@0.1.4
//   npx playwright install chromium && npm run e2e
// 全程不連外：CDN 的檔案從 node_modules 餵（雜湊不符瀏覽器會拒收，等於順便驗 SRI），圖磚用假的。
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var chromium = require('playwright').chromium;
var build = require('../../travel-plan-tw/assets/build.js');
var samples = require('../../scripts/samples.js')();

var MODULES = path.join(__dirname, '../../node_modules');
var DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'itinerary-e2e-'));
var PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==', 'base64');
var MIME = { '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png' };
var STYLE = JSON.stringify({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe8d8' } }] });

var pages = samples.concat([{ name: 'fixture', trip: require('../fixtures/trip.js')() }]).map(function (s, i) {
  var file = path.join(DIR, i + '.html');
  fs.writeFileSync(file, build.buildPage(s.trip));
  return { name: s.name, trip: s.trip, url: 'file://' + file };
});
var tainan = pages.filter(function (p) { return /tainan/.test(p.name); })[0];

// net：raster／vector 設 false 代表那家圖磚壞掉，dead 是連不到的 CDN，offline 全斷
function serve(net) {
  return function (route) {
    var url = route.request().url(), host = new URL(url).host;
    var cors = { 'access-control-allow-origin': '*' };
    if (net.offline) return route.abort('internetdisconnected');
    if (/jsdelivr|unpkg/.test(host)) {
      var m = /(?:\/npm|unpkg\.com)\/((?:@[^/]+\/)?[^@/]+)@[^/]+\/(.+)$/.exec(url), file = m && path.join(MODULES, m[1], m[2]);
      if (host.indexOf(net.dead) !== -1) return route.abort('failed');
      return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': MIME[path.extname(file)] }, cors), body: fs.readFileSync(file) });
    }
    if (/nlsc|gsi/.test(host)) return net.raster === false ? route.fulfill({ status: 403 }) : route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL });
    if (/openfreemap/.test(host) && net.vector !== false) return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: STYLE });
    return route.abort('failed');
  };
}

function text(page, sel) { return page.locator(sel).allTextContents(); }
function live(page) { return page.locator('.map-wrap.is-live').waitFor({ timeout: 15000 }); }

test('範例頁', { concurrency: 4 }, async function (t) {
  var browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  var jobs = [];

  // fn 拿到開好的頁面；頁面上任何沒接住的例外都算失敗
  function it(name, opt, fn) {
    jobs.push(t.test(name, async function () {
      var net = Object.assign({}, opt.net);
      var ctx = await browser.newContext({ viewport: { width: opt.width || 1280, height: 800 }, javaScriptEnabled: opt.js !== false });
      try {
        var page = await ctx.newPage(), errors = [];
        page.setDefaultTimeout(5000);
        page.on('pageerror', function (e) { errors.push(e.message); });
        if (opt.now) await page.clock.install({ time: new Date(opt.now) });
        await page.route(/^https?:/, serve(net));
        await page.goto((opt.page || tainan).url);
        await fn(page, net);
        assert.deepStrictEqual(errors, []);
      } finally { await ctx.close(); }
    }));
  }

  pages.forEach(function (p) {
    it(p.name + '：320 到 1280 都不會橫向溢出，頁內連結都有目標', { page: p, net: { offline: true } }, async function (page) {
      for (var width of [320, 375, 768, 1280]) {
        await page.setViewportSize({ width: width, height: 800 });
        var over = await page.evaluate(function () { return document.documentElement.scrollWidth - document.documentElement.clientWidth; });
        assert.strictEqual(over, 0, width + 'px 寬時多出 ' + over + 'px');
        // 卡片會把超出的部分裁掉，整頁寬度看不出來，要拿不折行的字跟它所在的容器比
        var cut = await page.evaluate(function () {
          return Array.prototype.filter.call(document.querySelectorAll('main .nb, main .price, main .btn, main .badge'), function (e) {
            return e.getBoundingClientRect().right > e.closest('li, .card, .info, .alt, section').getBoundingClientRect().right + 0.5;
          }).map(function (e) { return e.textContent; });
        });
        assert.deepStrictEqual(cut, [], width + 'px 寬時有字被切掉');
      }
      var broken = await page.evaluate(function () {
        return Array.from(document.querySelectorAll('a[href^="#"]')).map(function (a) { return a.getAttribute('href'); })
          .filter(function (h) { return !document.getElementById(decodeURIComponent(h.slice(1))); });
      });
      assert.deepStrictEqual(broken, []);
    });
  });

  it('關掉 JavaScript：每一站都讀得到，需要程式的按鈕不出現', { js: false, width: 375, net: { offline: true } }, async function (page) {
    var names = [].concat.apply([], tainan.trip.days.map(function (d) { return d.slots.map(function (s) { return s.name; }); }));
    for (var name of names) assert.ok(await page.locator('.stop__name', { hasText: name }).first().isVisible(), name);
    assert.ok(await page.locator('.map-sketch').isVisible());
    assert.strictEqual(await page.locator('.js-only:visible').count(), 0);
  });

  it('列印：電話號碼印得出來，按鈕、地圖連結、會過期的倒數不印', { net: { offline: true } }, async function (page) {
    await page.emulateMedia({ media: 'print' });
    var phones = tainan.trip.preTrip.emergency.map(function (e) { return e.phone; });
    assert.deepStrictEqual((await page.locator('a[href^="tel:"]:visible').allInnerTexts()).map(function (s) { return s.trim(); }), phones);
    assert.strictEqual(await page.locator('.btn:not([href^="tel:"]):visible, .side__map:visible, .todo__left:visible').count(), 0);
    assert.ok(await page.locator('.map-sketch').isVisible());
  });

  it('離線：待辦與打卡重新整理還在，按日篩選會淡化示意圖', { width: 375, net: { offline: true } }, async function (page) {
    await page.check('#todo-0');
    await page.locator('.done-btn').first().click();
    await page.click('.map-days [data-day="2"]');
    assert.ok(await page.locator('.map-pin.is-off').count() > 0);
    await page.reload();
    assert.ok(await page.isChecked('#todo-0'));
    assert.match((await text(page, '[data-progress]'))[0], /^已打卡 1／/);
  });

  var stops = tainan.trip.days.map(function (d) { return d.slots.length; });
  it('連線：換成互動地圖，按日篩選只留當天的點', { width: 375 }, async function (page) {
    await page.locator('.map-wrap').scrollIntoViewIfNeeded();
    await live(page);
    assert.strictEqual(await page.locator('.route-pin').count(), stops.reduce(function (a, b) { return a + b; }));
    await page.click('.map-days [data-day="2"]');
    assert.strictEqual(await page.locator('.route-pin').count(), stops[1]);
    assert.match((await text(page, '.leaflet-control-attribution'))[0], /國土測繪中心/);
  });

  it('桌機：讀到哪天，地圖就切到哪天', {}, async function (page) {
    await page.locator('.map-wrap').scrollIntoViewIfNeeded();
    await live(page);
    await page.evaluate(function () { document.getElementById('day-2').scrollIntoView({ behavior: 'instant' }); });
    await page.locator('.map-days [data-day="2"][aria-pressed="true"]').waitFor();
    assert.strictEqual(await page.locator('.route-pin').count(), stops[1]);
  });

  it('主要圖磚被擋：改用 OpenFreeMap', { net: { raster: false } }, async function (page) {
    await page.locator('.map-wrap').scrollIntoViewIfNeeded();
    await live(page);
    assert.match((await text(page, '.leaflet-control-attribution'))[0], /OpenStreetMap/);
  });

  it('圖磚全掛：留在示意圖', { net: { raster: false, vector: false } }, async function (page) {
    await page.locator('.map-wrap').scrollIntoViewIfNeeded();
    await page.locator('#map.leaflet-container').waitFor({ state: 'attached' }); // 試過了。地圖只出現零點幾秒，等它會漏看；這個 class 收掉之後還在
    await page.locator('.leaflet-map-pane').waitFor({ state: 'detached' }); // 收掉了
    assert.ok(await page.locator('.map-sketch').isVisible());
  });

  it('用鍵盤選到總覽、哪一天、地圖，外框看得到', {}, async function (page) {
    await page.locator('.map-wrap').scrollIntoViewIfNeeded();
    await live(page);
    await page.keyboard.press('Tab');
    for (var sel of ['.ov a', '.map-days button', '#map']) {
      // 外框畫在它自己或外層身上；往外找會裁切的容器，四邊都要在裡面
      var cut = await page.locator(sel).first().evaluate(function (e) {
        e.focus();
        while (getComputedStyle(e).outlineStyle === 'none') e = e.parentElement;
        var cs = getComputedStyle(e), r = e.getBoundingClientRect(), d = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth), out = [];
        for (var p = e.parentElement; p !== document.body; p = p.parentElement) {
          var b = p.getBoundingClientRect();
          if (getComputedStyle(p).overflowX !== 'visible' && (r.left - d < b.left || r.right + d > b.right || r.top - d < b.top || r.bottom + d > b.bottom)) out.push(p.className);
        }
        return out;
      });
      assert.deepStrictEqual(cut, [], sel + ' 的外框被裁掉了');
    }
  });

  it('第一個 CDN 連不到：改用第二個', { net: { dead: 'jsdelivr' } }, async function (page) {
    await page.locator('.map-wrap').scrollIntoViewIfNeeded();
    await live(page);
  });

  it('一開始離線、後來連上：地圖自己補載', { net: { offline: true } }, async function (page, net) {
    await page.locator('.map-wrap').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    assert.strictEqual(await page.locator('.map-wrap.is-live').count(), 0);
    net.offline = false;
    await page.evaluate(function () { window.dispatchEvent(new Event('online')); });
    await live(page);
  });

  var first = tainan.trip.days[0], stop = first.slots[1];
  it('出發前：顯示倒數', { now: new Date(Date.parse(first.date + 'T09:00:00') - 10 * 864e5), net: { offline: true } }, async function (page) {
    assert.deepStrictEqual(await text(page, '[data-now] p'), ['還有 10 天出發']);
  });
  it('旅途中：標出今天、現在這站', { now: first.date + 'T' + stop.time.slice(0, 5) + ':30', net: { offline: true } }, async function (page) {
    assert.deepStrictEqual(await text(page, '[data-now] p'), ['旅途第 1 天']);
    assert.match((await text(page, '[data-now] a'))[0], new RegExp('^現在：.*' + stop.name.slice(0, 2)));
    assert.strictEqual(await page.locator('.nav__day.is-today').count(), 1);
    assert.strictEqual(await page.locator('.is-now').count(), 1);
  });
  var fixture = pages[pages.length - 1], ride = fixture.trip.transport.booked[0];
  it('旅途中：已訂的車班也算一站', { page: fixture, now: ride.date + 'T' + ride.time.slice(0, 5) + ':30', net: { offline: true } }, async function (page) {
    var links = page.locator('[data-now] a');
    assert.match(await links.nth(0).textContent(), /^現在：.*台北 → 台南/);
    assert.match(await links.nth(1).textContent(), /^接下來：/);
    assert.ok(await page.locator('.side--ride.is-now').isVisible());
  });
  it('回來以後：不再倒數也不催待辦', { now: '2099-01-01T09:00:00', net: { offline: true } }, async function (page) {
    assert.ok(await page.locator('[data-now]').isHidden());
    assert.strictEqual(await page.locator('.is-late').count(), 0);
  });

  await Promise.all(jobs);
  await browser.close();
  fs.rmSync(DIR, { recursive: true, force: true });
});
