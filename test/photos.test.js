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
  await assert.rejects(p.search('x', function () { return Promise.resolve({ ok: false, status: 429 }); }), /HTTP 429/);
});

test('review：補授權、標出查無此檔、沒照片的列候選', async function () {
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
  var out = await p.review(trip, f), slots = trip.days[0].slots;
  assert.strictEqual(slots[0].photo, 'https://commons.wikimedia.org/wiki/Special:FilePath/Chihkan_Tower_2019.jpg?width=960');
  assert.strictEqual(slots[0].photoCredit, '王小明 & 友人／CC BY-SA 4.0');
  assert.strictEqual(out.changed, 1);
  assert.deepStrictEqual(out.missing, ['days[0].slots[1]「林百貨」 沒有.jpg']);
  assert.deepStrictEqual(out.candidates.map(function (c) { return c.at; }), ['days[0].slots[2]「安平樹屋・德記洋行（夜間）」']);
  assert.match(f.calls[1].q.get('gsrsearch'), /台南 安平樹屋$/, '拿主要的名稱去找，不帶括號與第二個名字');
  assert.deepStrictEqual(slots[3], { name: '自己的照片', photo: 'https://example.com/a.jpg' });
  assert.strictEqual((await p.review(trip, f)).changed, 0, '再跑一次不會一直改檔案');
});

test('對外請求不帶任何使用者資料', async function () {
  var f = api(function () { return {}; });
  await p.review({ title: '王家出遊', destination: '台南', days: [{ date: '2026-10-10', stay: { name: '某旅館' }, slots: [{ name: '赤崁樓' }] }] }, f);
  f.calls.forEach(function (c) {
    assert.doesNotMatch(decodeURIComponent(String(c.q)), /王家|某旅館|2026-10-10/);
    assert.match(c.opts.headers['User-Agent'], /^[\w-]+\/[\d.]+ \(Node\.js\)$/);
  });
});
