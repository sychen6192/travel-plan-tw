var test = require('node:test');
var assert = require('node:assert');
var m = require('../travel-plan-tw/assets/map.js');

var TAIPEI = { lat: 25.0330, lng: 121.5654 };
var TAINAN = { lat: 22.9975, lng: 120.2025 };
var BEIJING = { lat: 39.9042, lng: 116.4074 };
var TOKYO = { lat: 35.6762, lng: 139.7653 };
var LONDON = { lat: 51.5074, lng: -0.1278 };

test('buildNavLink：一律是 https，手機桌機平板都打得開（geo: 在 iPad 與桌機沒反應）', function () {
  var url = m.buildNavLink(25.03, 121.56, '故宮');
  assert.strictEqual(url, 'https://www.google.com/maps/dir/?api=1&destination=25.03,121.56');
});

test('buildNavLink：中國點位走高德導航', function () {
  var url = m.buildNavLink(BEIJING.lat, BEIJING.lng, '故宮博物院');
  assert.match(url, /^https:\/\/uri\.amap\.com\/navigation\?to=116\.4074,39\.9042,/);
  assert.match(url, /coordinate=wgs84/);
});

test('台灣點位：Google 地圖優先，不給高德', function () {
  var links = m.buildMapAppLinks(TAINAN.lat, TAINAN.lng, '赤崁樓');
  assert.strictEqual(links.length, 1);
  assert.strictEqual(links[0].label, 'Google 地圖');
  assert.match(links[0].url, /^https:\/\/www\.google\.com\/maps\//);
});

test('給了搜尋字串就用店名找地點頁（看得到最新營業時間），沒給就用座標', function () {
  var byName = m.buildMapAppLinks(TAINAN.lat, TAINAN.lng, '赤崁樓', '台南 赤崁樓')[0].url;
  assert.strictEqual(byName, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('台南 赤崁樓'));
  var byCoord = m.buildMapAppLinks(TAINAN.lat, TAINAN.lng, '赤崁樓')[0].url;
  assert.strictEqual(byCoord, 'https://www.google.com/maps/search/?api=1&query=22.9975%2C120.2025');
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

test('isInTaiwanBBox／isInChina：台灣不算進中國偏移區', function () {
  assert.strictEqual(m.isInTaiwanBBox(TAIPEI.lat, TAIPEI.lng), true);
  assert.strictEqual(m.isInChina(TAIPEI.lat, TAIPEI.lng), false);
  assert.strictEqual(m.isInChina(BEIJING.lat, BEIJING.lng), true);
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
    assert.strictEqual(m.isInChina(s[1], s[2]), false, s[0] + ' 不該算中國');
    var links = m.buildMapAppLinks(s[1], s[2], s[0]);
    assert.strictEqual(links[0].label, 'Google 地圖', s[0] + ' 要 Google 優先');
    assert.deepStrictEqual(m.gcj02ToWgs84(s[1], s[2]), { lat: s[1], lng: s[2] }, s[0] + ' 座標不得平移');
  });
  // 中國大陸維持原判斷
  [['上海', 31.2304, 121.4737], ['深圳市區', 22.5431, 114.0579], ['青島', 36.0671, 120.3826]]
    .forEach(function (s) {
      assert.strictEqual(m.isInChina(s[1], s[2]), true, s[0] + ' 應算中國');
    });
});

// [地名, 緯度, 經度]。邊境兩側成對挑，邊界畫歪一點就會有一邊判錯
var IN_CHINA = [
  ['北京', 39.9, 116.4], ['珠海拱北', 22.225, 113.55], ['深圳蛇口', 22.485, 113.915], ['三亞', 18.25, 109.5], ['潿洲島', 21.04, 109.12],
  ['憑祥', 22.1, 106.75], ['德天瀑布', 22.855, 106.722], ['河口', 22.507, 103.96], ['麗江', 26.87, 100.23], ['景洪', 22, 100.8], ['勐臘', 21.48, 101.56],
  ['瑞麗', 24.01, 97.85], ['騰衝', 25.02, 98.49], ['林芝', 29.65, 94.36], ['拉薩', 29.65, 91.12], ['亞東', 27.48, 88.91], ['珠峰北側大本營', 28.14, 86.85],
  ['普蘭', 30.29, 81.18], ['喀什', 39.47, 75.99], ['伊寧', 43.91, 81.32], ['喀納斯', 48.7, 87.02], ['敦煌', 40.14, 94.66], ['額濟納', 41.96, 101.07],
  ['二連浩特', 43.65, 111.98], ['滿洲里', 49.598, 117.378], ['漠河', 52.97, 122.54], ['哈爾濱', 45.8, 126.53], ['綏芬河', 44.4, 131.15], ['延吉', 42.89, 129.51],
  ['長白山', 42.03, 128.06], ['丹東', 40.12, 124.39], ['大連', 38.91, 121.6], ['威海', 37.51, 122.12], ['嵊泗', 30.73, 122.45], ['平潭', 25.5, 119.79],
];
var NOT_CHINA = [
  ['曼谷', 13.75, 100.5], ['清邁', 18.79, 98.98], ['清萊', 19.91, 99.83], ['普吉', 7.88, 98.39], ['河內', 21.03, 105.85], ['下龍灣', 20.95, 107.08],
  ['沙壩', 22.34, 103.84], ['老街', 22.486, 103.976], ['河江', 22.83, 104.98], ['諒山', 21.85, 106.76], ['峴港', 16.05, 108.2], ['胡志明市', 10.78, 106.7],
  ['富國島', 10.22, 103.96], ['龍坡邦', 19.89, 102.13], ['琅南塔', 20.95, 101.4], ['吳哥窟', 13.41, 103.87], ['新加坡', 1.29, 103.85], ['吉隆坡', 3.15, 101.7],
  ['檳城', 5.41, 100.33], ['沙巴', 5.98, 116.07], ['馬尼拉', 14.6, 120.98], ['長灘島', 11.97, 121.92], ['宿霧', 10.3, 123.9], ['巴拉望', 9.74, 118.74],
  ['峇里島', -8.5, 115.26], ['仰光', 16.87, 96.2], ['曼德勒', 21.97, 96.08], ['加德滿都', 27.71, 85.32], ['德里', 28.61, 77.21], ['大吉嶺', 27.04, 88.26],
  ['帕羅', 27.43, 89.42], ['列城', 34.15, 77.58], ['罕薩', 36.32, 74.65], ['阿拉木圖', 43.24, 76.9], ['烏蘭巴托', 47.92, 106.91], ['扎門烏德', 43.73, 111.9],
  ['海參崴', 43.12, 131.89], ['伯力', 48.48, 135.07], ['平壤', 39.02, 125.75], ['對馬', 34.2, 129.29], ['與那國', 24.45, 122.95],
];

test('中國範圍照邊界判斷：東南亞、南亞、中亞、蒙古都不算，導航維持 Google、座標不平移', function () {
  IN_CHINA.forEach(function (s) {
    assert.strictEqual(m.isInChina(s[1], s[2]), true, s[0] + ' 應算中國');
    assert.strictEqual(m.buildMapAppLinks(s[1], s[2], s[0])[0].label, '高德地圖', s[0]);
  });
  NOT_CHINA.forEach(function (s) {
    assert.strictEqual(m.isInChina(s[1], s[2]), false, s[0] + ' 不該算中國');
    assert.match(m.buildNavLink(s[1], s[2], s[0]), /^https:\/\/www\.google\.com\//, s[0]);
    assert.deepStrictEqual(m.gcj02ToWgs84(s[1], s[2]), { lat: s[1], lng: s[2] }, s[0] + ' 座標不得平移');
  });
});

test('離島與海峽對岸分得開：金門馬祖算台灣，廈門福州算中國', function () {
  assert.strictEqual(m.isInTaiwanBBox(24.44, 118.32), true, '金門');
  assert.strictEqual(m.isInTaiwanBBox(26.16, 119.93), true, '馬祖南竿');
  assert.strictEqual(m.isInTaiwanBBox(23.57, 119.58), true, '澎湖');
  assert.strictEqual(m.isInChina(24.48, 118.10), true, '廈門島');
  assert.strictEqual(m.isInChina(26.07, 119.30), true, '福州');
  var kinmenLinks = m.buildMapAppLinks(24.44, 118.32, '莒光樓');
  assert.strictEqual(kinmenLinks[0].label, 'Google 地圖', '金門點位要 Google 優先');
});

test('isInJapanBBox：日本各地都算，釜山、台灣、海參崴不算', function () {
  [['那霸', 26.21, 127.68], ['石垣', 24.34, 124.16], ['福岡', 33.59, 130.4], ['長崎', 32.75, 129.88], ['對馬', 34.2, 129.29],
    ['廣島', 34.39, 132.46], ['大阪', 34.69, 135.5], ['東京', 35.68, 139.76], ['金澤', 36.56, 136.65], ['函館', 41.77, 140.73],
    ['稚內', 45.41, 141.67], ['釧路', 42.98, 144.38]]
    .forEach(function (s) { assert.strictEqual(m.isInJapanBBox(s[1], s[2]), true, s[0]); });
  [['釜山', 35.18, 129.08], ['首爾', 37.57, 126.98], ['慶州', 35.86, 129.22], ['台北', 25.03, 121.57], ['花蓮', 23.99, 121.6], ['海參崴', 43.12, 131.89]]
    .forEach(function (s) { assert.strictEqual(m.isInJapanBBox(s[1], s[2]), false, s[0]); });
});

test('inferTimezone：整趟都在同一國才推得出來，跨國或沒把握就回空字串', function () {
  assert.strictEqual(m.inferTimezone([TAIPEI, TAINAN]), 'Asia/Taipei');
  assert.strictEqual(m.inferTimezone([TOKYO]), 'Asia/Tokyo');
  assert.strictEqual(m.inferTimezone([{ lat: 37.5665, lng: 126.978 }, { lat: 35.18, lng: 129.08 }]), 'Asia/Seoul');
  assert.strictEqual(m.inferTimezone([{ lat: 22.2988, lng: 114.1722 }]), 'Asia/Hong_Kong');
  assert.strictEqual(m.inferTimezone([TAIPEI, TOKYO]), '');
  assert.strictEqual(m.inferTimezone([LONDON]), '');
  assert.strictEqual(m.inferTimezone([]), '');
});

test('placeQuery：地名前面補目的地，括號註記拿掉，跨城市行程不亂補', function () {
  assert.strictEqual(m.placeQuery({ destination: '台南' }, '赤崁樓（夜間點燈）'), '台南 赤崁樓');
  assert.strictEqual(m.placeQuery({ destination: '台南' }, '台南美術館 2 館'), '台南美術館 2 館');
  assert.strictEqual(m.placeQuery({ destination: '東京、箱根' }, '淺草寺'), '淺草寺');
  ['京都・大阪', '京都‧大阪', '京都·大阪', '京都和大阪', '京都與大阪', '京都～大阪', '京都–大阪', '京都 → 大阪'].forEach(function (d) {
    assert.strictEqual(m.placeQuery({ destination: d }, '清水寺'), '清水寺', d);
  });
  ['和歌山', '與那國島', '昭和村', '日本 京都'].forEach(function (d) {
    assert.strictEqual(m.placeQuery({ destination: d }, '海邊'), d + ' 海邊', d + ' 是一個地方');
  });
  assert.strictEqual(m.placeQuery({}, '赤崁樓'), '', '不知道在哪個城市就交給座標');
});

test('collectPoints：day 從 1 起算、n 是全程連號，沒座標的點跳過', function () {
  var pts = m.collectPoints({ destination: '台南', days: [
    { slots: [{ name: 'A', lat: 23, lng: 120, time: '09:00' }, { name: '沒座標' }] },
    { slots: [{ name: 'B', lat: 23.1, lng: 120.1, transport: { mode: '步行' } }] },
  ] });
  assert.deepStrictEqual(pts, [
    { lat: 23, lng: 120, name: 'A', time: '09:00', day: 1, slot: 0, n: 1, mode: '', query: '台南 A' },
    { lat: 23.1, lng: 120.1, name: 'B', time: '', day: 2, slot: 0, n: 2, mode: '步行', query: '台南 B' },
  ]);
  assert.deepStrictEqual(m.collectPoints({}), []);
});

test('pickBaseLayers：台灣用國土測繪中心、日本用國土地理院，都以 OpenFreeMap 墊底', function () {
  function ids(pts) { return m.pickBaseLayers(pts).map(function (l) { return l.id; }); }
  assert.deepStrictEqual(ids([TAIPEI, TAINAN]), ['nlsc', 'openfreemap']);
  assert.deepStrictEqual(ids([TOKYO]), ['gsi', 'openfreemap']);
  assert.deepStrictEqual(ids([LONDON]), ['openfreemap']);
  assert.deepStrictEqual(ids([TAIPEI, TOKYO]), ['openfreemap'], '跨國行程沒有一家官方圖資蓋得到');
  m.pickBaseLayers([TAIPEI]).concat(m.pickBaseLayers([TOKYO])).forEach(function (l) {
    assert.ok(l.attribution, l.id + ' 要標出處');
    assert.doesNotMatch(l.url || '', /tile\.openstreetmap\.org/, 'OSM 官方圖磚會擋本機開啟的頁面');
  });
});

test('gcj02ToWgs84：北京點會位移、台北與倫敦原樣回傳', function () {
  var converted = m.gcj02ToWgs84(BEIJING.lat, BEIJING.lng);
  assert.ok(Math.abs(converted.lat - BEIJING.lat) > 0.001, '北京緯度應該有偏移量');
  assert.ok(Math.abs(converted.lng - BEIJING.lng) > 0.001, '北京經度應該有偏移量');
  assert.deepStrictEqual(m.gcj02ToWgs84(TAIPEI.lat, TAIPEI.lng), TAIPEI);
  assert.deepStrictEqual(m.gcj02ToWgs84(LONDON.lat, LONDON.lng), LONDON);
});

test('buildDirLink：Google Maps 官方 dir 規範，travelmode 跟著行程寫的交通方式走', function () {
  function link(mode) { return m.buildDirLink(22.9975, 120.2025, 23.0016, 120.1606, mode); }
  assert.match(link('公車'), /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=22\.9975,120\.2025&destination=23\.0016,120\.1606&travelmode=transit$/);
  assert.match(link('自駕'), /travelmode=driving/);
  assert.match(link('步行'), /travelmode=walking/);
  assert.doesNotMatch(link(''), /travelmode/, '沒寫交通方式就不替使用者決定');
});

test('buildDirLink：中國境內的路線走高德，Google 在那裡打不開', function () {
  var url = m.buildDirLink(39.9042, 116.4074, 39.9163, 116.3972, '地鐵');
  assert.match(url, /^https:\/\/uri\.amap\.com\/navigation\?from=116\.4074,39\.9042&to=116\.3972,39\.9163&mode=bus/);
});

test('travelModeOf：台灣人寫交通方式的各種講法', function () {
  var cases = {
    '步行': 'walking', '走路': 'walking', '散步過去': 'walking',
    '自駕': 'driving', '租車自駕': 'driving', '計程車': 'driving', '叫車': 'driving', 'Uber': 'driving', '包車': 'driving', '騎機車': 'driving',
    'YouBike': 'bicycling', '租腳踏車': 'bicycling', '單車': 'bicycling',
    '捷運': 'transit', '公車 2 號': 'transit', '台鐵區間車': 'transit', '高鐵': 'transit', '接駁車': 'transit', 'JR 電車': 'transit',
    '單軌電車': 'transit', '渡輪': 'transit', '台鐵＋步行': 'transit', '台灣好行': 'transit',
    '銀座線': 'transit', '京成 Skyliner': 'transit', '淡水信義線＋步行': 'transit', '自駕走海線': 'driving', '自駕，走台 11 線': 'driving',
    '步行（沿海岸線）': 'walking', '照步行路線走': 'walking', '天際線步道，散步過去': 'walking', '內灣支線': 'transit',
    '': '', '傳送門': '',
  };
  Object.keys(cases).forEach(function (k) { assert.strictEqual(m.travelModeOf(k), cases[k], k); });
  assert.strictEqual(m.travelModeOf(undefined), '');
});

test('buildSearchLink：餐廳和旅館用名字搜，中國境內開高德', function () {
  assert.strictEqual(m.buildSearchLink('台南 阿堂鹹粥', { lat: 22.99, lng: 120.2 }),
    'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('台南 阿堂鹹粥'));
  assert.match(m.buildSearchLink('上海 小籠包', { lat: 31.23, lng: 121.47 }), /^https:\/\/uri\.amap\.com\/search\?keyword=%E4%B8%8A/);
  assert.match(m.buildSearchLink('台南 阿堂鹹粥'), /google/, '整趟都沒座標時用 Google');
});

test('isAbroad：有一站不在台灣就算出國', function () {
  assert.strictEqual(m.isAbroad([{ lat: 23, lng: 120.2 }, { lat: 24.44, lng: 118.32 }]), false);
  assert.strictEqual(m.isAbroad([{ lat: 25.03, lng: 121.56 }, { lat: 26.2, lng: 127.7 }]), true);
  assert.strictEqual(m.isAbroad([]), false);
});

test('buildDayRoute：三站以上給整天路線，中途站放 waypoints', function () {
  var pts = [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }, { lat: 5, lng: 6 }, { lat: 7, lng: 8 }];
  assert.strictEqual(m.buildDayRoute(pts, ['自駕', '自駕', '自駕']),
    'https://www.google.com/maps/dir/?api=1&origin=1,2&destination=7,8&waypoints=3,4%7C5,6&travelmode=driving');
  assert.doesNotMatch(m.buildDayRoute(pts, ['捷運', '步行', '步行']), /travelmode/, 'Google 的大眾運輸模式不支援中途站');
  assert.match(m.buildDayRoute(pts, ['步行', '步行', '步行']), /travelmode=walking/);
  assert.strictEqual(m.buildDayRoute(pts.slice(0, 2), ['步行']), '', '兩站直接用站間連結就好');
});

test('buildDayRoute：超過 Google 上限的中途站就不給，免得默默少掉幾站', function () {
  var pts = [];
  for (var i = 0; i < 12; i++) pts.push({ lat: 23 + i / 100, lng: 120 });
  assert.strictEqual(m.buildDayRoute(pts, []), '');
});

test('buildDayRoute：中國行程不給（Google 在那裡打不開）', function () {
  assert.strictEqual(m.buildDayRoute([BEIJING, { lat: 39.91, lng: 116.4 }, { lat: 39.92, lng: 116.4 }], []), '');
});

test('escapeHTML 擋掉標籤注入', function () {
  assert.strictEqual(m.escapeHTML('<b>"x"&\'y\'</b>'),
    '&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;');
});
