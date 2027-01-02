var test = require('node:test');
var assert = require('node:assert');
var r = require('../travel-plan-tw/assets/render.js');
var schema = require('../travel-plan-tw/assets/schema.js');
var fullTrip = require('./fixtures/trip.js');

function count(html, piece) { return html.split(piece).length - 1; }
function flat(html) { return html.replace(/<span class="nb">([^<]*)<\/span>/g, '$1'); } // 拿掉只管折行的標記，比對文字用
function inOrder(html, pieces) {
  pieces.reduce(function (from, p) {
    var at = html.indexOf(p, from);
    assert.ok(at !== -1, '「' + p + '」沒出現，或順序不對');
    return at;
  }, 0);
}

test('日期：星期用算的，跨年才重複寫年份', function () {
  assert.strictEqual(r.weekdayOf('2026-10-10'), '週六');
  assert.strictEqual(r.weekdayOf('2026-02-30'), '', '不存在的日期不硬算');
  assert.strictEqual(r.shortDate('2026-10-05'), '10/5');
  assert.strictEqual(r.dateLabel('2026-10-10'), '10/10（六）');
  assert.strictEqual(r.dateRange({ startDate: '2026-10-10', days: [{ date: '2026-10-10' }] }), '2026/10/10（六）');
  assert.strictEqual(r.dateRange({ startDate: '2026-12-31', days: [{ date: '2026-12-31' }, { date: '2027-01-01' }] }), '2026/12/31（四）－2027/1/1（五）');
});

test('describe：聊天軟體預覽看得到日期和前幾站', function () {
  assert.strictEqual(r.describe(fullTrip()), '2026/10/10（六）｜赤崁樓、林百貨、花園夜市');
  var t = fullTrip();
  t.days[0].slots = t.days[0].slots.concat(t.days[0].slots);
  assert.match(r.describe(t), /等 6 站$/);
});

test('頁首：標題已經寫了天數就不重複，沒寫才補', function () {
  var t = fullTrip();
  assert.match(r.renderHeader(t), /3 個行程點/);
  assert.doesNotMatch(r.renderHeader(t), /1 天/);
  t.title = '府城散步';
  t.days.push({ date: '2026-10-11', slots: [] });
  assert.match(r.renderHeader(t), /2 天 1 夜/);
});

test('頁首：地名已經在標題裡就不再寫一次', function () {
  var t = fullTrip();
  assert.doesNotMatch(r.renderHeader(t), /hero__kicker/);
  t.title = '府城散步';
  assert.match(r.renderHeader(t), /hero__kicker">台南</);
});

test('加入行事曆是 data URI，沒有帶時間的項目就不出現', function () {
  assert.match(r.renderHeader(fullTrip()), /download="台南 3 天 2 夜\.ics" href="data:text\/calendar/);
  assert.doesNotMatch(r.renderHeader({ title: 'X', days: [] }), /加入行事曆/);
});

test('金額、時段、時長包成不折行的單位，其他文字照常折行', function () {
  function units(s) {
    var html = r.renderTips({ tips: [s] });
    assert.ok(flat(html).indexOf(r.esc(s)) !== -1, '字一個都不能少：' + s);
    return (html.match(/<span class="nb">[^<]*/g) || []).map(function (x) { return x.slice(17); });
  }
  assert.deepStrictEqual(units('約 ¥10,800–11,900／晚（約 NT$2,270–2,500）'), ['約 ¥10,800–11,900／晚', '約 NT$2,270–2,500']);
  assert.deepStrictEqual(units('雙人房 NT$3,399 起，總共約 NT$8,000–9,000／人'), ['NT$3,399 起', '約 NT$8,000–9,000／人']);
  assert.deepStrictEqual(units('週三至週五 08:30–15:00，車程約 1 小時 20 分鐘'), ['08:30–15:00', '約 1 小時 20 分鐘']);
  assert.deepStrictEqual(units('走 40–50 分鐘，打 0800-011-765'), ['40–50 分鐘', '0800-011-765']);
  assert.deepStrictEqual(units('1932 年開的百貨，3 天 2 夜，A&B 說 <b>it\'s</b>'), []);
});

test('只有一個地圖可選時按鈕寫「地圖」，有好幾個才寫是哪一家', function () {
  var t = fullTrip();
  assert.match(r.renderDay(t, 0), /<\/svg>地圖<\/a>/);
  assert.doesNotMatch(r.renderDay(t, 0), />Google 地圖</);
  Object.assign(t.days[0].slots[0], { lat: 31.2397, lng: 121.4998 });
  assert.match(r.renderDay(t, 0), /高德地圖<[\s\S]*Google 地圖</);
});

test('總覽：每天一行，編號跟時間軸、地圖一致，連到當天', function () {
  var t = fullTrip();
  t.days.push({ date: '2026-10-11', theme: '安平', slots: [{ period: 'morning', name: '安平古堡', lat: 23.0016, lng: 120.1606 }] });
  var html = r.renderOverview(t);
  inOrder(html, ['#day-1', '<b class="no">1</b>赤崁樓', '#day-2', '<b class="no">4</b>安平古堡']);
  assert.match(r.renderDay(t, 1), /id="s2-1"[^>]*><b class="stop__no">4<\/b>/);
  assert.match(r.renderMapSection(t), /href="#s2-1" aria-label="4 安平古堡"/);
});

test('待辦：照截止日排，開放訂票寫「開放」、最後期限寫「前」', function () {
  var html = r.renderChecklist(fullTrip());
  inOrder(html, ['9/11（五）00:00 開放', '高鐵早鳥票', '10/3（六）前', '預約赤崁樓夜間導覽']);
  assert.match(html, /出發前 29 天/);
  assert.match(html, /type="checkbox"[^>]*value="高鐵早鳥票"/, '勾選記憶用內容當鍵，不用順序');
  assert.match(html, /<label for="todo-0">/);
});

test('待辦：從 date 算的也標出發前幾天，旅途中的標第幾天', function () {
  var t = fullTrip();
  t.days.push({ date: '2026-10-11', slots: [] }, { date: '2026-10-12', slots: [] });
  t.reminders = [{ item: '回程票', date: '2026-10-12', leadDays: 28, opens: true }, { item: '取票', date: '2026-10-12', leadDays: 0 }];
  inOrder(r.renderChecklist(t), ['9/14（一）開放', '回程票', '出發前 26 天', '10/12（一）前', '取票', 'Day 3']);
});

test('時間軸：餐飲插在對的時間，當晚住宿排最後', function () {
  var html = r.renderDay(fullTrip(), 0);
  inOrder(html, ['赤崁樓', '阿堂鹹粥', '林百貨', '花園夜市', '阿川鹹酥雞', '今晚住', '友愛旅館']);
  assert.match(html, /宵夜 21:30/);
});

test('mergeMeals：沒寫時間照餐別，早餐不會跑到夜市後面', function () {
  var names = r.mergeMeals(
    [{ name: 'A', time: '10:00–11:00' }, { name: 'B', time: '14:00–15:00' }, { name: 'C', time: '19:00–20:00' }],
    [{ meal: '晚餐' }, { meal: '早餐' }, { meal: '午餐' }, { meal: '不明餐別' }]
  ).map(function (x) { return x.meal ? x.meal.meal : x.slot.name; });
  assert.deepStrictEqual(names, ['早餐', 'A', '午餐', 'B', '晚餐', 'C', '不明餐別']);
});

test('mergeMeals：宵夜寫 00:10 排在當晚最後，不會跑到早上', function () {
  var names = r.mergeMeals([{ name: 'A', time: '10:00' }, { name: 'B', time: '21:00' }], [{ meal: '宵夜', time: '00:10' }])
    .map(function (x) { return x.meal ? x.meal.meal : x.slot.name; });
  assert.deepStrictEqual(names, ['A', 'B', '宵夜']);
});

test('mergeMeals：半夜十二點以後還有行程，十一點半的宵夜排在它前面', function () {
  [{ meal: '宵夜', time: '23:30' }, { meal: '宵夜' }].forEach(function (m) {
    var names = r.mergeMeals([{ name: '夜市', time: '20:30–22:00' }, { name: '夜景', time: '00:30–01:30' }], [m])
      .map(function (x) { return x.meal ? x.meal.meal : x.slot.name; });
    assert.deepStrictEqual(names, ['夜市', '宵夜', '夜景']);
  });
});

test('mergeMeals：行程點沒寫時間也不會被排到前一站前面', function () {
  var names = r.mergeMeals([{ name: 'A', time: '15:00' }, { name: 'B', period: 'noon' }], [{ meal: '午餐' }])
    .map(function (x) { return x.meal ? x.meal.meal : x.slot.name; });
  assert.deepStrictEqual(names, ['午餐', 'A', 'B']);
});

test('行程點：契約裡的欄位都看得到', function () {
  var html = flat(r.renderDay(fullTrip(), 0));
  ['Day 1', '10/10（六）', '古蹟與小吃', '下午最熱', '也可以這樣排', '方案 A 奇美博物館', '09:00', '–10:30', '4.4', '清晨人少好拍',
    '08:30–21:30', '除夕休', '全票 NT$70', '夜間點燈', '要提前 7 天預訂', '步行・約 10 分鐘・免費', '散步地圖', '官網', '賣完就收', '15:00 後入住']
    .forEach(function (s) { assert.ok(html.indexOf(s) !== -1, '少了「' + s + '」'); });
});

test('沒寫時間才顯示上午／下午／晚上', function () {
  var t = fullTrip();
  assert.doesNotMatch(r.renderDay(t, 0), /上午/);
  delete t.days[0].slots[0].time;
  assert.match(r.renderDay(t, 0), /<b>上午<\/b>/);
});

test('站間路線：第一站沒有「看路線」，後面的站照交通方式帶 travelmode', function () {
  var html = r.renderDay(fullTrip(), 0);
  assert.strictEqual(count(html, '看路線'), 1);
  assert.ok(html.indexOf('看路線') > html.indexOf('id="s1-1"'));
  assert.match(html, /origin=22\.9975,120\.2025&amp;destination=22\.992,120\.1993&amp;travelmode=transit/);
  var near = fullTrip();
  delete near.days[0].slots[2].transport.from;
  assert.match(r.renderDay(near, 0), /travelmode=driving/);
  assert.match(html, /leg leg--walk/, '走路那段畫成點線');
  assert.match(html, /整天路線/);
});

test('交通從上一個行程點算：中間吃過飯就寫明從哪裡出發，晚上怎麼回去也看得到', function () {
  var html = flat(r.renderDay(fullTrip(), 0));
  inOrder(html, ['阿堂鹹粥', '從赤崁樓過去：公車 103 路・約 12 分鐘', '林百貨', '<p>從旅館過去：計程車・約 10 分鐘', '花園夜市', '阿川鹹酥雞', '<p>公車 0 左・約 20 分鐘・NT$18', '末班車', '今晚住']);
  var t = fullTrip();
  delete t.days[0].slots[1].transport;
  assert.match(r.renderDay(t, 0), /<p>從赤崁樓過去<a/, '沒寫交通方式也說得通');
  t.days[0].slots[1].transport = { mode: '從國華街走路', duration: '約 8 分鐘' };
  assert.match(flat(r.renderDay(t, 0)), /<p>從國華街走路・約 8 分鐘/, '自己寫了從哪裡出發，就不再加一次');
});

test('已訂的班次排進當天：照出發時間插入，搭完車的下一站從到站算起', function () {
  var t = fullTrip();
  Object.assign(t.transport.booked[0], { time: '11:00–12:30', label: '台南 → 台北' });
  t.days[0].dining = [];
  var html = flat(r.renderDay(t, 0));
  inOrder(html, ['id="s1-1"', 'id="r1-1" data-start="660" data-end="750"', '高鐵 <b>11:00</b><span>–12:30</span>', '台南 → 台北', '0837 班次・第 5 車', '<p>公車 103 路', 'id="s1-2"']);
  assert.strictEqual(count(html, '看路線'), 0, '赤崁樓到林百貨中間隔了一趟車，兩站之間的路線沒有意義');
  t.transport.booked[0].date = '2026-10-11';
  assert.doesNotMatch(r.renderDay(t, 0), /side--ride/, '不是那天的不排');
});

test('餐廳和旅館沒有座標，用名字給地圖連結', function () {
  var html = r.renderDay(fullTrip(), 0);
  ['阿堂鹹粥', '阿川鹹酥雞', '友愛旅館'].forEach(function (n) {
    assert.ok(html.indexOf('query=' + encodeURIComponent('台南 ' + n)) !== -1, n + ' 沒有地圖連結');
  });
});

test('沒有公休就跟營業時間寫同一行，不掛公休圖示', function () {
  var t = fullTrip();
  t.days[0].slots = [t.days[0].slots[1]];
  var html = flat(r.renderDay(t, 0));
  assert.match(html, /11:00–21:00，無休/);
  assert.doesNotMatch(html, /#i-closed/);
});

test('leadDays 是 0 就寫「要先預訂」', function () {
  var t = fullTrip();
  t.days[0].slots[0].leadDays = 0;
  assert.match(r.renderDay(t, 0), /要先預訂/);
});

test('有 destination 時地圖連結用名稱搜尋，開得到店家頁', function () {
  assert.match(r.renderDay(fullTrip(), 0), new RegExp('query=' + encodeURIComponent('台南 赤崁樓')));
});

test('旅途中模式用的資料屬性', function () {
  var html = r.renderDay(fullTrip(), 0);
  assert.match(html, /id="day-1" data-date="2026-10-10"/);
  assert.match(html, /id="s1-1" data-start="540" data-end="630"/);
  assert.match(html, /class="done-btn js-only" type="button" value="赤崁樓" aria-pressed="false" aria-label="打卡：赤崁樓"/);
});

test('同一個地點去兩次，打卡記憶分得開', function () {
  var t = fullTrip();
  t.days.push({ date: '2026-10-11', slots: [{ period: 'morning', name: '赤崁樓', lat: 22.9975, lng: 120.2025 }] });
  assert.match(r.renderDay(t, 0), /value="赤崁樓"/);
  assert.match(r.renderDay(t, 1), /value="赤崁樓#2"/);
});

test('沒座標的點照樣排進時間軸，但不編號、不給導航', function () {
  var t = fullTrip();
  t.days[0].slots = [{ period: 'morning', name: '自由活動' }];
  var html = r.renderDay(t, 0);
  assert.match(html, /自由活動/);
  assert.match(html, /<b class="stop__no"><\/b>/);
  assert.doesNotMatch(html, /導航/);
  assert.strictEqual(r.renderMapSection(t), '', '整趟沒座標就沒有地圖區');
});

test('照片：標出作者授權，載不到就整塊收掉；沒照片不留空框', function () {
  var html = r.renderDay(fullTrip(), 0);
  assert.strictEqual(count(html, '<figure'), 1);
  assert.match(html, /<a href="https:\/\/commons\.wikimedia\.org\/wiki\/File:Chihkan_Tower\.jpg"[^>]*>照片：王小明／CC BY-SA 4\.0<\/a>/);
  assert.match(html, /onerror="this\.parentNode\.hidden=true"/);
});

test('示意圖：點都在畫布內、重疊的圖釘會推開、有比例尺', function () {
  var here = [];
  for (var i = 0; i < 6; i++) here.push({ lat: 22.99, lng: 120.2, name: '同一個點', day: 1, slot: i, n: i + 1 });
  here.push({ lat: 23.05, lng: 120.3, name: '遠的點', day: 2, slot: 0, n: 7 });
  var svg = r.renderRouteSvg(here), pins = [];
  svg.replace(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="13"/g, function (_, x, y) { pins.push([+x, +y]); return ''; });
  assert.strictEqual(pins.length, 7);
  pins.forEach(function (p, a) {
    assert.ok(p[0] >= 13 && p[0] <= 387 && p[1] >= 13 && p[1] <= 307, '圖釘跑出畫布：' + p);
    pins.slice(a + 1).forEach(function (q) { assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) >= 25, '圖釘還疊在一起'); });
  });
  assert.strictEqual(count(svg, 'class="map-line d1"'), 5);
  assert.strictEqual(count(svg, 'class="map-line d2"'), 0, '不同天之間不連線');
  assert.match(svg, /公里/);
  assert.match(r.renderRouteSvg([{ lat: 25, lng: 121.5, name: '單點', day: 1, slot: 0, n: 1 }]), /<circle/);
  assert.strictEqual(r.renderRouteSvg([]), '');
});

test('地圖區：示意圖預設就看得到，多天才有篩選按鈕', function () {
  var t = fullTrip(), html = r.renderMapSection(t);
  assert.match(html, /<svg class="map-sketch"/);
  assert.doesNotMatch(html, /<svg[^>]*hidden/);
  assert.doesNotMatch(html, /map-days/);
  t.days.push({ date: '2026-10-11', slots: [{ period: 'morning', name: '安平古堡', lat: 23.0016, lng: 120.1606 }] });
  assert.match(r.renderMapSection(t), /data-day="2" aria-pressed="false">Day 2/);
});

test('交通票券：已訂在前、待選標清楚，日期票種都在', function () {
  var html = r.renderTransport(fullTrip());
  inOrder(html, ['已預訂', '台北 → 台南', '06:30', '10/10（六）', '0837 班次', '第 5 車', '高鐵官網', '台鐵', '待選・請自行確認', '台鐵官網']);
  assert.strictEqual(r.renderTransport({}), '');
});

test('交通票券：每個 kind 都有名稱；時間寫成一句話就不用大字印', function () {
  assert.deepStrictEqual(Object.keys(r.KIND).sort(), schema.KINDS.slice().sort());
  function time(s) { return r.renderTransport({ transport: { candidates: [{ kind: 'ferry', label: 'X', time: s }] } }); }
  assert.match(time('08:31–10:15'), /class="pass__time"/);
  assert.match(time('08:00 取車'), /class="pass__time"/);
  assert.match(time('每半小時一班，末班 21:40'), /class="pass__note">每半小時/);
});

test('住宿：訂好的排最前面', function () {
  var html = r.renderHotels(fullTrip());
  inOrder(html, ['中西區', '景點步行可達', '中價位', '已預訂', '友愛旅館', '平價', '巷口旅店', '訂房']);
  assert.strictEqual(r.renderHotels({}), '');
});

test('預算：項目、總計、註記；沒資料整段不出現', function () {
  var html = r.renderBudget(fullTrip());
  inOrder(html, ['高鐵來回', '約 NT$2,700', '早鳥 8 折', '總計', 'NT$11,000／人', '不含購物']);
  assert.strictEqual(r.renderBudget({}), '');
  assert.strictEqual(r.renderBudget({ budget: { items: [], total: '100' } }), '');
});

test('緊急聯絡：只撥第一支號碼，「24 小時」「分機」不會一起撥出去', function () {
  var cases = {
    '0800-085-095（24 小時）': '0800085095', '0800-011-765 24 小時免付費': '0800011765', '24 小時專線 0800-011-765': '0800011765',
    '02-2348-2999 分機 123': '0223482999', '(02)2343-2888#123': '0223432888', '06-221-1234~6': '062211234',
    '110、119': '110', '110（警察）／119（救護）': '110', '17': '17', '55688': '55688',
    '+81-80-8056-0122': '+818080560122', '＋８１－３－３２８０－７８１１': '+81332807811', '+44 (0)20 7881 2650': '+442078812650', '01.40.49.51.30': '0140495130',
  };
  Object.keys(cases).forEach(function (phone) {
    var html = r.renderPreTrip({ preTrip: { emergency: [{ name: '專線', phone: phone }] } });
    assert.strictEqual((/href="tel:([^"]*)"/.exec(html) || [])[1], cases[phone], phone);
    assert.ok(html.indexOf(phone + '</a>') !== -1, phone + '：畫面上照原樣寫');
  });
  assert.doesNotMatch(r.renderPreTrip({ preTrip: { emergency: [{ name: '旅館櫃台', phone: '待確認' }] } }), /tel:/);
});

test('行前須知：有寫的卡才出現', function () {
  var html = r.renderPreTrip(fullTrip());
  ['天氣', '穿搭與打包', '>證件<', '付款方式', '必備 App', '購票時機', '交通票券與周遊券', '緊急聯絡'].forEach(function (t) {
    assert.ok(html.indexOf(t) !== -1, '少了「' + t + '」卡');
  });
  var abroad = fullTrip();
  Object.assign(abroad.days[0].slots[0], { lat: 26.2206, lng: 127.6714 });
  assert.match(r.renderPreTrip(abroad), /入境與證件[\s\S]*支付與換匯/, '出國才談入境和換匯');
  assert.match(html, /href="tel:0800011765"/, '電話點了就能撥');
  assert.match(html, /data-check="pack" value="薄外套"/, '打包清單可以勾');
  var one = r.renderPreTrip({ preTrip: { packing: '帶傘' } });
  assert.match(one, /帶傘/);
  assert.doesNotMatch(one, /天氣|checkbox/);
  assert.strictEqual(r.renderPreTrip({}), '');
});

test('免責聲明帶資料整理日期', function () {
  assert.match(r.renderDisclaimer(fullTrip()), /資料整理於 2026\/9\/1（二）。本頁全部資訊/);
});

test('導覽列只列頁面上真的有的區塊，每個連結都有目標', function () {
  [fullTrip(), { title: 'X', startDate: '2026-01-01', days: [{ date: '2026-01-01', slots: [] }] }].forEach(function (t) {
    var html = r.renderBody(t);
    html.replace(/href="#([^"]+)"/g, function (_, id) {
      assert.ok(/^i-/.test(id) || html.indexOf('id="' + id + '"') !== -1, '#' + id + ' 沒有對應的區塊');
      return '';
    });
  });
});

test('整頁的 id 不重複', function () {
  var seen = {}, t = fullTrip();
  t.days.push(JSON.parse(JSON.stringify(t.days[0])));
  t.days[1].date = '2026-10-11';
  r.renderBody(t).replace(/\sid="([^"]+)"/g, function (_, id) { assert.ok(!seen[id], 'id 重複：' + id); seen[id] = 1; return ''; });
});

test('可選區塊缺席就整段不出現，不留空殼', function () {
  var html = r.renderBody({
    title: 'X', startDate: '2026-01-01', disclaimer: '一二三四五六七八九十一二三四五六七八九十多字免責聲明',
    days: [{ date: '2026-01-01', slots: [] }],
  });
  ['行前須知', '交通票券', '住宿建議', '預算試算', '出發前待辦', '實用提醒', 'id="map"', 'undefined', 'null', 'NaN'].forEach(function (s) {
    assert.strictEqual(html.indexOf(s), -1, '不該出現「' + s + '」');
  });
});

test('XSS：每一個字串欄位塞 HTML 都會被跳脫', function () {
  var evil = '"><img src=x onerror=alert(1)><script>alert(2)</script>';
  function poison(v) {
    if (typeof v === 'string') return evil;
    if (Array.isArray(v)) return v.map(poison);
    if (v && typeof v === 'object') return Object.keys(v).reduce(function (o, k) { o[k] = poison(v[k]); return o; }, {});
    return v;
  }
  var html = r.renderBody(poison(fullTrip()));
  assert.strictEqual(html.indexOf('<img src=x'), -1);
  assert.strictEqual(html.indexOf('<script'), -1);
});

test('safeUrl 只放行 http(s)', function () {
  assert.strictEqual(r.safeUrl('https://ok.tw/a'), 'https://ok.tw/a');
  ['javascript:alert(1)', 'data:text/html,x', ' javascript:alert(1)', '//evil.com', undefined].forEach(function (u) {
    assert.strictEqual(r.safeUrl(u), '');
  });
});
