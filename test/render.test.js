var test = require('node:test');
var assert = require('node:assert');
var r = require('../travel-plan-tw/assets/render.js');

function goodTrip() {
  return {
    title: '台南 3 天 2 夜',
    startDate: '2026-10-10',
    disclaimer: '本頁全部資訊為 AI 整理的參考，可能不準確或過時，請以官方公告為準。',
    preTrip: {
      weather: { summary: '10 月台南約 24–30°C', alerts: '秋季仍可能有颱風，出發前三天留意中央氣象署警特報' },
      packing: '短袖加薄外套',
      entry: '國內旅遊免證件，記得帶健保卡',
      payment: '夜市多數只收現金',
      apps: ['Google 地圖', '台灣高鐵 T Express'],
      ticketTip: '高鐵早鳥 28 天前開賣',
    },
    transport: {
      booked: [{ kind: 'hsr', label: '台北 → 台南', code: '0837 班次', time: '08:31–10:15' }],
      candidates: [{ kind: 'hsr', label: '回程台南 → 台北', code: '0848 班次', time: '18:40–20:25', note: '早鳥 65 折' }],
    },
    hotelAreas: [{
      area: '中西區',
      reason: '景點步行可達',
      options: [{ tier: '平價', name: '某某旅店', priceRange: '約 NT$1,600/晚', note: '近赤崁樓' }],
    }],
    tips: ['牛肉湯熱門店早上六點就開始排'],
    reminders: [
      { item: '高鐵早鳥票', leadDays: 28 },
      { item: '訂民宿', leadDays: 14 },
    ],
    dataSources: [{ name: '某地圖 skill', scope: '路線規劃' }],
    days: [{
      date: '2026-10-10',
      theme: '古蹟與小吃',
      tips: ['下午最熱，室內行程排中段'],
      alternatives: [
        { label: '方案 A 奇美博物館', summary: '需預約' },
        { label: '方案 B 安平老街', summary: '免門票' },
      ],
      slots: [{
        period: 'morning',
        name: '赤崁樓',
        time: '09:00–10:30',
        lat: 22.9975, lng: 120.2025,
        photo: 'https://example.com/chihkan.jpg',
        rating: 4.4,
        review: '台南地標，清晨人少好拍',
        openingHours: '08:30–21:30',
        closedDays: '除夕休',
        ticketPrice: '全票 NT$70',
        transport: { mode: '步行', duration: '約 10 分鐘' },
        seasonal: '10 月有夜間點燈',
        needsBooking: true,
        leadDays: 7,
      }],
      dining: [{
        meal: '午餐',
        place: '阿堂鹹粥',
        hours: '05:00–12:30，週二休',
        dishes: [{ name: '綜合鹹粥', price: 'NT$150' }],
      }],
    }],
  };
}

test('weekdayOf／shortDate', function () {
  assert.strictEqual(r.weekdayOf('2026-10-10'), '週六');
  assert.strictEqual(r.shortDate('2026-10-05'), '10/5');
});

test('renderHeader：標題、日期範圍、行程點數', function () {
  var html = r.renderHeader(goodTrip());
  assert.match(html, /台南 3 天 2 夜/);
  assert.match(html, /10\/10/);
  assert.match(html, /1 個行程點/);
});

test('renderChecklist：依截止日排序、可勾選', function () {
  var html = r.renderChecklist(goodTrip());
  assert.ok(html.indexOf('高鐵早鳥票') < html.indexOf('訂民宿'), '早的截止日要排前面');
  assert.match(html, /9\/12（六）前/);
  assert.match(html, /type="checkbox"/);
});

test('renderPreTrip：六張卡都在，缺欄位就整卡不出現', function () {
  var html = r.renderPreTrip(goodTrip());
  ['天氣', '穿搭與打包', '入境與證件', '支付與換匯', '必備 App', '購票時機'].forEach(function (t) {
    assert.match(html, new RegExp(t));
  });
  var minimal = r.renderPreTrip({ preTrip: { packing: '帶傘' } });
  assert.doesNotMatch(minimal, /天氣/);
  assert.strictEqual(r.renderPreTrip({}), '');
});

test('renderTransport：已預訂與待選徽章、高鐵標籤', function () {
  var html = r.renderTransport(goodTrip());
  assert.match(html, /已預訂/);
  assert.match(html, /待選・請自行確認/);
  assert.match(html, /高鐵/);
  assert.strictEqual(r.renderTransport({}), '');
});

test('renderHotels：片區、價位、理由', function () {
  var html = r.renderHotels(goodTrip());
  assert.match(html, /中西區/);
  assert.match(html, /平價/);
  assert.match(html, /NT\$1,600/);
});

test('renderDay：主題、時段、徽章、公休、餐飲', function () {
  var html = r.renderDay(goodTrip().days[0], 0);
  assert.match(html, /Day 1/);
  assert.match(html, /古蹟與小吃/);
  assert.match(html, /上午/);
  assert.match(html, /建議提前 7 天預訂/);
  assert.match(html, /除夕休/);
  assert.match(html, /阿堂鹹粥/);
  assert.match(html, /綜合鹹粥/);
  assert.match(html, /當日二選一/);
});

test('XSS：資料裡塞 script 不會逃出', function () {
  var trip = goodTrip();
  trip.days[0].slots[0].name = '<script>alert(1)</script>';
  trip.days[0].slots[0].photo = 'javascript:alert(1)';
  var html = r.renderDay(trip.days[0], 0);
  assert.strictEqual(html.indexOf('<script>alert'), -1);
  assert.strictEqual(html.indexOf('javascript:alert'), -1, 'javascript: 連結要被丟棄');
});

test('safeUrl 只放行 http(s)', function () {
  assert.strictEqual(r.safeUrl('https://ok.tw/a'), 'https://ok.tw/a');
  assert.strictEqual(r.safeUrl('javascript:alert(1)'), '');
  assert.strictEqual(r.safeUrl('data:text/html,x'), '');
});

test('renderRouteSvg：編號點落在 viewBox 內、有依序虛線', function () {
  var svg = r.renderRouteSvg([
    { lat: 22.9975, lng: 120.2025, name: '赤崁樓' },
    { lat: 23.0016, lng: 120.1606, name: '安平古堡' },
  ]);
  assert.strictEqual((svg.match(/<circle/g) || []).length, 2);
  assert.match(svg, /<polyline/);
  assert.match(svg, /viewBox="0 0 600 380"/);
  var coords = [];
  svg.replace(/cx="([\d.]+)" cy="([\d.]+)"/g, function (_, x, y) { coords.push([+x, +y]); return ''; });
  coords.forEach(function (c) {
    assert.ok(c[0] >= 0 && c[0] <= 600 && c[1] >= 0 && c[1] <= 380, '點超出 viewBox：' + c);
  });
  assert.match(r.renderRouteSvg([{ lat: 25, lng: 121.5, name: '單點' }]), /<circle/);
});

test('renderMapSection：含隱藏的 SVG 離線備援', function () {
  var html = r.renderMapSection(goodTrip());
  assert.match(html, /map-fallback" hidden/);
  assert.match(html, /<svg/);
});

test('renderBudget：項目、總計、註記；沒資料整段不出現', function () {
  var html = r.renderBudget({ budget: {
    items: [{ label: '高鐵來回', amount: '約 NT$2,700', note: '早鳥 8 折' }],
    total: '約 NT$11,000／人', note: '兩人同行、不含購物',
  } });
  assert.match(html, /預算試算/);
  assert.match(html, /高鐵來回/);
  assert.match(html, /NT\$11,000／人/);
  assert.strictEqual(r.renderBudget({}), '');
});

test('preTrip.passes：周遊券卡片', function () {
  var html = r.renderPreTrip({ preTrip: { passes: [
    { name: 'Yui-Rail 一日券', price: '¥800（約 NT$170）', note: '單軌電車坐到飽' },
  ] } });
  assert.match(html, /交通票券與周遊券/);
  assert.match(html, /Yui-Rail/);
});

test('頁首有「加入行事曆」按鈕（data URI 的 .ics）', function () {
  var html = r.renderHeader(goodTrip());
  assert.match(html, /加入行事曆/);
  assert.match(html, /data:text\/calendar/);
});

test('旅途中模式的資料屬性與打卡按鈕', function () {
  var html = r.renderDay(goodTrip().days[0], 0);
  assert.match(html, /data-date="2026-10-10"/);
  assert.match(html, /data-slot="0-0"/);
  assert.match(html, /data-start="540" data-end="630"/);
  assert.match(html, /done-btn/);
});

test('第二個點有「上一站到這裡的路線」連結、第一個點沒有', function () {
  var day = goodTrip().days[0];
  day.slots.push({ period: 'noon', name: '林百貨', time: '14:00–15:30', lat: 22.992, lng: 120.1993 });
  var html = r.renderDay(day, 0);
  var first = html.indexOf('上一站到這裡的路線');
  assert.ok(first !== -1, '第二個點要有路線連結');
  assert.ok(html.indexOf('maps/dir/?api=1') !== -1);
  assert.ok(first > html.indexOf('data-slot="0-1"'), '路線連結只該出現在第二個點');
});

test('renderBody：組得出完整頁，含免責聲明與地圖區', function () {
  var html = r.renderBody(goodTrip());
  assert.match(html, /disclaimer/);
  assert.match(html, /id="map"/);
  assert.match(html, /travel-plan-tw 產生/);
});

test('可選區塊缺席就整段不出現，不留空殼', function () {
  var bare = {
    title: 'X', startDate: '2026-01-01',
    disclaimer: '一二三四五六七八九十一二三四五六七八九十多字免責聲明',
    days: [{ date: '2026-01-01', slots: [] }],
  };
  var html = r.renderBody(bare);
  assert.strictEqual(html.indexOf('行前須知'), -1);
  assert.strictEqual(html.indexOf('交通票券'), -1);
  assert.strictEqual(html.indexOf('id="map"'), -1, '沒有座標就不放地圖區');
});
