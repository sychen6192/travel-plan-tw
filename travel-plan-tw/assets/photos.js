// 景點照片：網址整理、授權標示、到 Wikimedia Commons 找照片。只收 Commons——授權清楚、可以直接引用、不用金鑰。
// 用法：node photos.js <trip.json>            核對已填的照片並補上作者與授權；沒照片的點列出候選
//       node photos.js --search "赤崁樓 台南"  單獨找一個地點

var fs = require('fs');

var API = 'https://commons.wikimedia.org/w/api.php';
var AGENT = 'itinerary-photo-check/1.0 (Node.js)'; // 維基要求程式報上名字；用通用名稱，不帶使用者的資料

// 維基只對固定幾種寬度預先做好縮圖，其他寬度會慢、甚至被擋。貼齊到不小於原本要求的那一級
var WIDTHS = [330, 500, 960, 1280, 1920];

// 從各種寫法取出 Commons 檔名：File:x、Special:FilePath/x、upload 直鏈（含縮圖）。不是 Commons 的回空字串
function fileOf(photo) {
  var m = /^(?:https?:\/\/commons\.wikimedia\.org\/wiki\/)?(?:File|檔案):([^?#]+)/i.exec(photo || '')
    || /^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:(?:FilePath|Redirect\/file)\/([^?#]+)/i.exec(photo || '')
    || /^https?:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?\w\/\w\w\/([^\/?#]+)/i.exec(photo || '');
  if (!m) return '';
  try { return decodeURIComponent(m[1]).replace(/_/g, ' ').trim(); } catch (e) { return ''; }
}

function wikiName(file) { return encodeURIComponent(file.replace(/ /g, '_')); }

function urlOf(file, width) {
  var want = Math.min(width || 960, 1920);
  return 'https://commons.wikimedia.org/wiki/Special:FilePath/' + wikiName(file) + '?width=' + WIDTHS.filter(function (w) { return w >= want; })[0];
}

// 頁面要的三件事：圖在哪、授權頁在哪、怎麼標示。沒有可用的照片回 null
function photoOf(slot) {
  var photo = String(slot.photo || ''), file = fileOf(photo);
  if (file) {
    var width = /[?&]width=(\d+)/.exec(photo);
    return {
      src: urlOf(file, width && +width[1]), page: 'https://commons.wikimedia.org/wiki/File:' + wikiName(file),
      credit: slot.photoCredit || 'Wikimedia Commons',
    };
  }
  return /^https?:\/\//i.test(photo) ? { src: photo, page: '', credit: slot.photoCredit || '' } : null;
}

// —— Commons API ——

function plain(html) {
  return String(html || '').replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, function (_, n) { return n <= 0x10FFFF ? String.fromCodePoint(n) : ''; })
    .replace(/&(nbsp|lt|gt|quot|amp);/g, function (_, n) { return { nbsp: ' ', lt: '<', gt: '>', quot: '"', amp: '&' }[n]; })
    .replace(/\s+/g, ' ').trim();
}

function describe(page) {
  var info = (page.imageinfo || [])[0], meta = (info && info.extmetadata) || {};
  if (page.missing || !info) return null;
  function get(k) { return plain(meta[k] && meta[k].value); }
  return {
    file: page.title.replace(/^[^:]+:/, ''),
    width: info.width, height: info.height, mime: info.mime,
    credit: [(get('Attribution') || get('Artist') || '作者不詳').slice(0, 40), get('LicenseShortName')].filter(Boolean).join('／'),
    about: get('ImageDescription').slice(0, 60),
  };
}

async function query(params, fetcher) {
  var q = Object.assign({
    action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'size|mime|extmetadata',
    iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|ImageDescription', iiextmetadatalanguage: 'zh',
  }, params);
  var res = await (fetcher || fetch)(API + '?' + new URLSearchParams(q), { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('Wikimedia 回 HTTP ' + res.status);
  return (await res.json()).query || {};
}

// 橫的、夠大的點陣圖才適合放卡片；照搜尋相關度排
async function search(text, fetcher) {
  var got = await query({ generator: 'search', gsrsearch: 'filetype:bitmap ' + text, gsrnamespace: '6', gsrlimit: '12' }, fetcher);
  return (got.pages || []).sort(function (a, b) { return a.index - b.index; }).map(describe).filter(function (p) {
    return p && /^image\/(jpeg|png|webp)$/.test(p.mime) && p.width >= 960 && p.width >= p.height;
  }).slice(0, 4);
}

// 一次查多個檔名，回 { 查詢用的檔名: 資料或 null }
async function lookup(files, fetcher) {
  var got = await query({ titles: files.map(function (f) { return 'File:' + f; }).join('|'), redirects: '1' }, fetcher);
  var moved = {}, found = {};
  (got.normalized || []).concat(got.redirects || []).forEach(function (r) { moved[r.from] = r.to; });
  (got.pages || []).forEach(function (p) { found[p.title] = describe(p); });
  return files.reduce(function (out, f) {
    var title = 'File:' + f;
    while (moved[title] && moved[title] !== title) { var next = moved[title]; delete moved[title]; title = next; }
    out[f] = found[title] || null;
    return out;
  }, {});
}

// 核對整份行程的照片：查得到就補授權，查無此檔就報出來，沒照片的列候選。只改 photo 與 photoCredit 兩欄
async function review(trip, fetcher) {
  var slots = [], report = { changed: 0, missing: [], candidates: [] };
  (trip.days || []).forEach(function (d, di) {
    (d.slots || []).forEach(function (s, si) { slots.push({ slot: s, at: 'days[' + di + '].slots[' + si + ']「' + s.name + '」' }); });
  });

  var filled = slots.filter(function (x) { return fileOf(x.slot.photo); });
  for (var i = 0; i < filled.length; i += 40) { // API 一次最多 50 個檔名
    var batch = filled.slice(i, i + 40), info = await lookup(batch.map(function (x) { return fileOf(x.slot.photo); }), fetcher);
    batch.forEach(function (x) {
      var file = fileOf(x.slot.photo), got = info[file];
      if (!got) { report.missing.push(x.at + ' ' + file); return; }
      if (x.slot.photo === urlOf(got.file) && x.slot.photoCredit) return;
      x.slot.photo = urlOf(got.file);
      x.slot.photoCredit = x.slot.photoCredit || got.credit;
      report.changed++;
    });
  }
  for (var k = 0; k < slots.length; k++) { // 維基請大家一個一個來，不要平行打
    var s = slots[k].slot;
    if (s.photo || !s.name) continue;
    var name = s.name.replace(/[（(][^）)]*[）)]/g, '').split(/[・、／]/)[0].trim(), region = String(trip.destination || '').split(/[、・／\/,，]/)[0];
    var hits = await search((region + ' ' + name).trim(), fetcher);
    if (!hits.length && region) hits = await search(name, fetcher);
    report.candidates.push({ at: slots[k].at, hits: hits });
  }
  return report;
}

module.exports = { fileOf: fileOf, urlOf: urlOf, photoOf: photoOf, search: search, lookup: lookup, review: review };

function printHits(hits) {
  if (!hits.length) console.log('  （找不到合適的，就不放）');
  hits.forEach(function (p) { console.log('  File:' + p.file + '｜' + p.credit + (p.about ? '｜' + p.about : '')); });
}

async function main(argv) {
  if (argv[0] === '--search' && argv[1]) { printHits(await search(argv[1])); return 0; }
  if (!argv[0] || argv[0][0] === '-') { console.error('用法：node photos.js <trip.json>　或　node photos.js --search "赤崁樓 台南"'); return 2; }
  var trip = require('./load.js').loadTrip(argv[0]);
  var out = await review(trip);
  if (out.changed) fs.writeFileSync(argv[0], JSON.stringify(trip, null, 2) + '\n');
  console.log('✓ ' + out.changed + ' 張照片補好網址與授權標示');
  out.missing.forEach(function (m) { console.log('✗ Commons 沒有這個檔，拿掉或換一張：' + m); });
  out.candidates.forEach(function (c) { console.log('\n' + c.at + ' 還沒有照片，候選：'); printHits(c.hits); });
  if (out.candidates.length) console.log('\n挑一張確定是那個地方的，把 "photo": "File:檔名" 寫進 trip.json，再跑一次補授權');
  return 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then(function (code) { process.exitCode = code; }, function (e) {
    var why = (e.cause && (e.cause.code || e.cause.message)) || e.message;
    console.error('✗ ' + (/fetch|abort|timeout|HTTP/i.test(e.message + e.name) ? '連不到 Wikimedia（' + why + '）。照片是加分項，這次不放也沒關係，頁面不會留空框' : e.message));
    process.exitCode = 1;
  });
}
