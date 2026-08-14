var test = require('node:test');
var assert = require('node:assert');
var m = require('../travel-plan-tw/assets/map.js');

var TAIPEI = { lat: 25.0330, lng: 121.5654 };
var TAINAN = { lat: 22.9975, lng: 120.2025 };
var BEIJING = { lat: 39.9042, lng: 116.4074 };
var TOKYO = { lat: 35.6762, lng: 139.7653 };
var LONDON = { lat: 51.5074, lng: -0.1278 };

test('buildNavLink：iOS 給 Apple Maps https，其餘給 geo:', function () {
  var ios = m.buildNavLink(25.03, 121.56, '故宮', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)');
  assert.match(ios, /^https:\/\/maps\.apple\.com\//);
  var android = m.buildNavLink(25.03, 121.56, '故宮', 'Mozilla/5.0 (Linux; Android 14)');
  assert.match(android, /^geo:/);
  assert.match(m.buildNavLink(25.03, 121.56, '故宮'), /^geo:/);
});

test('台灣點位：Google 地圖優先，不給高德', function () {
  var links = m.buildMapAppLinks(TAINAN.lat, TAINAN.lng, '赤崁樓');
  assert.strictEqual(links.length, 1);
  assert.strictEqual(links[0].label, 'Google 地圖');
  assert.match(links[0].url, /^https:\/\/www\.google\.com\/maps\//);
});

test('中國點位：高德排前（Google 在中國不可用），Google 備用', function () {
  var links = m.buildMapAppLinks(BEIJING.lat, BEIJING.lng, '故宮博物院');
  assert.strictEqual(links[0].label, '高德地圖');
  assert.strictEqual(links[1].label, 'Google 地圖');
  // 高德 URI：position 是 lng,lat 順序，且要聲明 wgs84 由高德換算
  assert.match(links[0].url, /position=116\.4074,39\.9042/);
  assert.match(links[0].url, /coordinate=wgs84/);
});

test('境外點位（東京、倫敦）：只給 Google', function () {
  assert.strictEqual(m.buildMapAppLinks(TOKYO.lat, TOKYO.lng, '淺草寺').length, 1);
  assert.strictEqual(m.buildMapAppLinks(LONDON.lat, LONDON.lng, '大英博物館').length, 1);
});

test('isInTaiwanBBox／isInChinaBBox：台灣不算進中國偏移區', function () {
  assert.strictEqual(m.isInTaiwanBBox(TAIPEI.lat, TAIPEI.lng), true);
  assert.strictEqual(m.isInChinaBBox(TAIPEI.lat, TAIPEI.lng), false);
  assert.strictEqual(m.isInChinaBBox(BEIJING.lat, BEIJING.lng), true);
  assert.strictEqual(m.isInTaiwanBBox(BEIJING.lat, BEIJING.lng), false);
});

test('日韓港澳不算中國偏移區：Google 優先、座標不平移', function () {
  var spots = [
    ['沖繩那霸', 26.2124, 127.6809],
    ['石垣島', 24.3448, 124.1572],
    ['九州福岡', 33.5902, 130.4017],
    ['首爾', 37.5665, 126.978],
    ['濟州', 33.4996, 126.5312],
    ['香港尖沙咀', 22.2988, 114.1722],
    ['澳門', 22.1899, 113.5439],
  ];
  spots.forEach(function (s) {
    assert.strictEqual(m.isInChinaBBox(s[1], s[2]), false, s[0] + ' 不該算中國');
    var links = m.buildMapAppLinks(s[1], s[2], s[0]);
    assert.strictEqual(links[0].label, 'Google 地圖', s[0] + ' 要 Google 優先');
    assert.deepStrictEqual(m.gcj02ToWgs84(s[1], s[2]), { lat: s[1], lng: s[2] }, s[0] + ' 座標不得平移');
  });
  // 中國大陸維持原判斷
  [['上海', 31.2304, 121.4737], ['深圳市區', 22.5431, 114.0579], ['青島', 36.0671, 120.3826]]
    .forEach(function (s) {
      assert.strictEqual(m.isInChinaBBox(s[1], s[2]), true, s[0] + ' 應算中國');
    });
});

test('離島與海峽對岸分得開：金門馬祖算台灣，廈門福州算中國', function () {
  assert.strictEqual(m.isInTaiwanBBox(24.44, 118.32), true, '金門');
  assert.strictEqual(m.isInTaiwanBBox(26.16, 119.93), true, '馬祖南竿');
  assert.strictEqual(m.isInTaiwanBBox(23.57, 119.58), true, '澎湖');
  assert.strictEqual(m.isInChinaBBox(24.48, 118.10), true, '廈門島');
  assert.strictEqual(m.isInChinaBBox(26.07, 119.30), true, '福州');
  var kinmenLinks = m.buildMapAppLinks(24.44, 118.32, '莒光樓');
  assert.strictEqual(kinmenLinks[0].label, 'Google 地圖', '金門點位要 Google 優先');
});

test('gcj02ToWgs84：北京點會位移、台北與倫敦原樣回傳', function () {
  var converted = m.gcj02ToWgs84(BEIJING.lat, BEIJING.lng);
  assert.ok(Math.abs(converted.lat - BEIJING.lat) > 0.001, '北京緯度應該有偏移量');
  assert.ok(Math.abs(converted.lng - BEIJING.lng) > 0.001, '北京經度應該有偏移量');
  assert.deepStrictEqual(m.gcj02ToWgs84(TAIPEI.lat, TAIPEI.lng), TAIPEI);
  assert.deepStrictEqual(m.gcj02ToWgs84(LONDON.lat, LONDON.lng), LONDON);
});

test('buildDirLink：Google Maps 官方 dir 規範、大眾運輸模式', function () {
  var url = m.buildDirLink(22.9975, 120.2025, 23.0016, 120.1606);
  assert.match(url, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1/);
  assert.match(url, /origin=22\.9975,120\.2025/);
  assert.match(url, /destination=23\.0016,120\.1606/);
  assert.match(url, /travelmode=transit/);
});

test('routeCoordinates 依序輸出 [lat,lng]', function () {
  assert.deepStrictEqual(
    m.routeCoordinates([{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }]),
    [[1, 2], [3, 4]]
  );
});

test('escapeHTML 擋掉標籤注入', function () {
  assert.strictEqual(m.escapeHTML('<b>"x"&\'y\'</b>'),
    '&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;');
});
