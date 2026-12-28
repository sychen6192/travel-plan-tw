var test = require('node:test');
var assert = require('node:assert');
var p = require('../travel-plan-tw/assets/photos.js');

test('fileOf：各種寫法都認得出 Commons 檔名', function () {
  [
    'File:Chihkan Tower.jpg', 'https://commons.wikimedia.org/wiki/File:Chihkan_Tower.jpg',
    'https://commons.wikimedia.org/wiki/Special:FilePath/Chihkan_Tower.jpg?width=640',
    'https://commons.wikimedia.org/wiki/Special:Redirect/file/Chihkan%20Tower.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/a/ab/Chihkan_Tower.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Chihkan_Tower.jpg/960px-Chihkan_Tower.jpg',
  ].forEach(function (u) { assert.strictEqual(p.fileOf(u), 'Chihkan Tower.jpg', u); });
  assert.strictEqual(p.fileOf('https://commons.wikimedia.org/wiki/Special:FilePath/%E8%B5%A4%E5%B4%81%E6%A8%93.jpg'), '赤崁樓.jpg');
  ['https://example.com/File:a.jpg', 'https://upload.wikimedia.org/wikipedia/zh/a/ab/X.jpg', '', undefined, 'File:%E8.jpg'].forEach(function (u) {
    assert.strictEqual(p.fileOf(u), '', String(u));
  });
});

test('photoOf：寬度貼齊標準尺寸、連回授權頁；別處的照片原樣', function () {
  assert.deepStrictEqual(p.photoOf({ photo: 'https://commons.wikimedia.org/wiki/Special:FilePath/A_b.jpg?width=640' }), {
    src: 'https://commons.wikimedia.org/wiki/Special:FilePath/A_b.jpg?width=960',
    page: 'https://commons.wikimedia.org/wiki/File:A_b.jpg', credit: 'Wikimedia Commons',
  });
  assert.match(p.photoOf({ photo: 'File:赤崁樓 "夜".jpg' }).src, /FilePath\/%E8%B5%A4%E5%B4%81%E6%A8%93_%22%E5%A4%9C%22\.jpg\?width=960$/);
  assert.match(p.photoOf({ photo: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg' }).src, /width=960$/, '原圖可能有十幾 MB，改抓縮圖');
  assert.match(p.photoOf({ photo: 'https://commons.wikimedia.org/wiki/Special:FilePath/A.jpg?width=9999' }).src, /width=1920$/);
  assert.deepStrictEqual(p.photoOf({ photo: 'https://example.com/a.jpg', photoCredit: '自己拍' }), { src: 'https://example.com/a.jpg', page: '', credit: '自己拍' });
  [{}, { photo: 'data:image/png;base64,xx' }, { photo: 'javascript:alert(1)' }, { photo: 'a.jpg' }].forEach(function (s) {
    assert.strictEqual(p.photoOf(s), null);
  });
});

// —— 假的 Commons API：格式照 formatversion=2 的實際回應 ——

function page(title, extra) {
  return Object.assign({
    title: 'File:' + title,
    imageinfo: [Object.assign({
      width: 4000, height: 3000, mime: 'image/jpeg',
      extmetadata: {
        Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Ming"><b>王小明</b></a>&nbsp;&amp; 友人' },
        LicenseShortName: { value: 'CC BY-SA 4.0' }, ImageDescription: { value: '<p>台南\n赤崁樓</p>' },
      },
    }, extra)],
  });
}

function api(answer) {
  var calls = [];
  function fetcher(url, opts) {
    var q = new URL(url).searchParams;
    calls.push({ q: q, opts: opts });
    return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ query: answer(q) }); } });
  }
  fetcher.calls = calls;
  return fetcher;
}

test('search：照相關度排，剔掉直幅、太小、不是照片的', async function () {
  var f = api(function () {
    return { pages: [
      Object.assign(page('B.jpg'), { index: 2 }), Object.assign(page('A.jpg'), { index: 1 }),
      Object.assign(page('直幅.jpg', { width: 2000, height: 3000 }), { index: 3 }),
      Object.assign(page('小圖.jpg', { width: 400, height: 300 }), { index: 4 }),
      Object.assign(page('地圖.svg', { mime: 'image/svg+xml' }), { index: 5 }),
    ] };
  });
  var hits = await p.search('台南 赤崁樓', f);
  assert.deepStrictEqual(hits.map(function (h) { return h.file; }), ['A.jpg', 'B.jpg']);
  assert.strictEqual(hits[0].credit, '王小明 & 友人／CC BY-SA 4.0');
  assert.strictEqual(hits[0].about, '台南 赤崁樓');
  assert.match(f.calls[0].q.get('gsrsearch'), /台南 赤崁樓/);
});

test('search：查無結果、HTTP 錯誤', async function () {
  assert.deepStrictEqual(await p.search('x', api(function () { return undefined; })), []);
  await assert.rejects(p.search('x', function () { return Promise.resolve({ ok: false, status: 500 }); }), /HTTP 500/);
});

// 維基要求稍等時不真的等，記下等了幾秒
function noNap(t) {
  var real = p.nap, naps = [];
  p.nap = function (sec) { naps.push(sec); return Promise.resolve(); };
  t.after(function () { p.nap = real; });
  return naps;
}

function busy(after) { return { ok: false, status: 429, headers: { get: function (k) { return k === 'retry-after' ? after : null; } } }; }

test('維基說太多請求：照它給的時間等一下再試，一直不行才放棄', async function (t) {
  var naps = noNap(t), left = [busy('3'), busy(null), busy('9999')];
  var ok = api(function () { return { pages: [Object.assign(page('A.jpg'), { index: 1 })] }; });
  var hits = await p.search('x', function (url, opts) { return left.length ? Promise.resolve(left.shift()) : ok(url, opts); });
  assert.strictEqual(hits[0].file, 'A.jpg');
  assert.deepStrictEqual(naps, [3, 2, 30], '沒說等多久就自己加倍，再久也只等 30 秒');
  naps.length = 0;
  await assert.rejects(p.search('x', function () { return Promise.resolve(busy('1')); }), /HTTP 429/);
  assert.deepStrictEqual(naps, [1, 2, 4, 8], '每次都說等 1 秒卻一直擋，也要越等越久');
});

test('搜尋忙線時維基回 200 加一段 error：要重試，不能當成沒有照片', async function (t) {
  var naps = noNap(t);
  function says(code) { return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ error: { code: code, info: 'x' } }); } }); }
  var ok = api(function () { return { pages: [Object.assign(page('A.jpg'), { index: 1 })] }; }), n = 0;
  var hits = await p.search('x', function (url, opts) { return n++ ? ok(url, opts) : says('cirrussearch-too-busy-error'); });
  assert.strictEqual(hits.length, 1);
  assert.deepStrictEqual(naps, [1]);
  await assert.rejects(p.search('x', function () { return says('cirrussearch-too-busy-error'); }), /too-busy/);
  naps.length = 0;
  await assert.rejects(p.search('x', function () { return says('badvalue'); }), /badvalue/);
  assert.deepStrictEqual(naps, [], '問法有錯，重試也沒用');
});

test('suggest：找到一站就交一站，中途斷線不會連前面的一起丟掉', async function () {
  var trip = { destination: '台南', days: [{ slots: [{ name: '赤崁樓', photo: 'File:A.jpg' }, { name: '林百貨' }, { name: '神農街' }] }] };
  var ok = api(function () { return { pages: [Object.assign(page('A.jpg'), { index: 1 })] }; }), n = 0, got = [];
  await assert.rejects(p.suggest(trip, function (at) { got.push(at); }, function (url, opts) {
    return ++n > 1 ? Promise.reject(new TypeError('fetch failed')) : ok(url, opts);
  }), /連不到 Wikimedia/);
  assert.deepStrictEqual(got, ['days[0].slots[1]「林百貨」']);
});

test('授權標示：作者的完整要求留著，看不見的字元拿掉', async function () {
  var long = 'Photo by CEphoto, Uwe Aranas or alternatively © CEphoto, Uwe Aranas';
  var f = api(function () {
    return { pages: [Object.assign(page('A.jpg', { extmetadata: {
      Artist: { value: 'CEphoto' }, Attribution: { value: long }, LicenseShortName: { value: 'CC BY-SA 3.0' }, ImageDescription: { value: '\u200b安平古堡' },
    } }), { index: 1 })] };
  });
  var hit = (await p.search('x', f))[0];
  assert.strictEqual(hit.credit, long + '／CC BY-SA 3.0');
  assert.strictEqual(hit.about, '安平古堡');
});

// 維基對沒附聯絡方式的程式一分鐘只給 10 次。這一題走真的連線程式，用本機的假代理接，不會連出去
test('有設 HTTPS_PROXY 就走代理，被擋下會說是代理擋的；一分鐘最多查 10 次', async function (t) {
  var naps = noNap(t), asked = [], server = require('node:http').createServer();
  server.on('connect', function (req, socket) { asked.push(req.url); socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); });
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  var old = process.env.HTTPS_PROXY;
  process.env.HTTPS_PROXY = 'http://127.0.0.1:' + server.address().port;
  t.after(function () { server.close(); if (old === undefined) delete process.env.HTTPS_PROXY; else process.env.HTTPS_PROXY = old; });
  await assert.rejects(p.search('x'), /代理伺服器.*403/);
  assert.deepStrictEqual(asked, ['commons.wikimedia.org:443']);
  for (var i = 0; i < 9; i++) await assert.rejects(p.search('x'), /403/);
  assert.deepStrictEqual(naps, [], '前 10 次不用等');
  await assert.rejects(p.search('x'), /403/);
  assert.strictEqual(naps.length, 1);
  assert.ok(naps[0] > 50 && naps[0] <= 60, '第 11 次要等第 1 次滿一分鐘，等了 ' + naps[0]);
});

test('fill 補授權、標出查無此檔；suggest 替沒照片的找候選', async function () {
  var trip = { destination: '台南', days: [{ slots: [
    { name: '赤崁樓', photo: 'File:chihkan_Tower.jpg' },
    { name: '林百貨', photo: 'https://commons.wikimedia.org/wiki/Special:FilePath/%E6%B2%92%E6%9C%89.jpg' },
    { name: '安平樹屋・德記洋行（夜間）' },
    { name: '自己的照片', photo: 'https://example.com/a.jpg' },
  ] }] };
  var f = api(function (q) {
    if (q.get('titles')) return {
      normalized: [{ from: 'File:chihkan Tower.jpg', to: 'File:Chihkan Tower.jpg' }],
      redirects: [{ from: 'File:Chihkan Tower.jpg', to: 'File:Chihkan Tower 2019.jpg' }],
      pages: [page('Chihkan Tower 2019.jpg'), { title: 'File:沒有.jpg', missing: true }],
    };
    return { pages: [Object.assign(page('Anping.jpg'), { index: 1 })] };
  });
  var out = await p.fill(trip, f), slots = trip.days[0].slots, found = [];
  await p.suggest(trip, function (at, hits) { found.push(at + ' ' + hits[0].file); }, f);
  assert.strictEqual(slots[0].photo, 'https://commons.wikimedia.org/wiki/Special:FilePath/Chihkan_Tower_2019.jpg?width=960');
  assert.strictEqual(slots[0].photoCredit, '王小明 & 友人／CC BY-SA 4.0');
  assert.strictEqual(out.changed, 1);
  assert.deepStrictEqual(out.missing, ['days[0].slots[1]「林百貨」 沒有.jpg']);
  assert.deepStrictEqual(found, ['days[0].slots[2]「安平樹屋・德記洋行（夜間）」 Anping.jpg']);
  assert.match(f.calls[1].q.get('gsrsearch'), /台南 安平樹屋$/, '拿主要的名稱去找，不帶括號與第二個名字');
  assert.deepStrictEqual(slots[3], { name: '自己的照片', photo: 'https://example.com/a.jpg' });
  assert.strictEqual((await p.fill(trip, f)).changed, 0, '再跑一次不會一直改檔案');
});

test('對外請求不帶任何使用者資料', async function () {
  var f = api(function () { return {}; });
  var trip = { title: '王家出遊', destination: '台南', days: [{ date: '2026-10-10', stay: { name: '某旅館' }, slots: [{ name: '赤崁樓' }, { name: '林百貨', photo: 'File:A.jpg' }] }] };
  await p.fill(trip, f);
  await p.suggest(trip, function () {}, f);
  assert.ok(f.calls.length >= 2);
  f.calls.forEach(function (c) {
    assert.doesNotMatch(decodeURIComponent(String(c.q)), /王家|某旅館|2026-10-10/);
    assert.match(c.opts.headers['User-Agent'], /^[\w-]+\/[\d.]+ \(Node\.js\)$/);
  });
});
