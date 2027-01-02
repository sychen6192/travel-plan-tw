// 中文時間／公休／時長字串解析：台灣店家實際會寫的各種格式
var test = require('node:test');
var assert = require('node:assert');
var p = require('../travel-plan-tw/assets/parse.js');

test('isISODate：格式對但日期不存在也要擋（2/30、13 月）', function () {
  assert.strictEqual(p.isISODate('2027-03-12'), true);
  assert.strictEqual(p.isISODate('2028-02-29'), true, '閏年');
  ['2027-02-29', '2027-02-30', '2027-13-01', '2027/03/12', '2027-3-12', '', null, undefined]
    .forEach(function (s) { assert.strictEqual(p.isISODate(s), false, String(s)); });
});

test('addDays：跨月跨年', function () {
  assert.strictEqual(p.addDays('2027-01-05', -10), '2026-12-26');
  assert.strictEqual(p.addDays('2027-02-28', 1), '2027-03-01');
});

test('parseTimeRanges：連接號、全形、翌日、上午下午、幾點半都吃得下', function () {
  var cases = {
    '08:30–21:30': [[510, 1290]],
    '05:00–12:30、17:00–22:30': [[300, 750], [1020, 1350]],
    '22:00–02:00': [[1320, 1560]],
    '09:00-17:00': [[540, 1020]],
    '09:00—17:00': [[540, 1020]],
    '09:00 ─ 17:00': [[540, 1020]],
    '09:00～17:00': [[540, 1020]],
    '09:00 至 17:00': [[540, 1020]],
    '09：00－17：00': [[540, 1020]],
    '０９：００－１７：００': [[540, 1020]],
    '11:00–翌 02:00': [[660, 1560]],
    '11:00–隔天 02:00': [[660, 1560]],
    '17:00–24:00': [[1020, 1440]],
    '11:00–26:00': [[660, 1560]],
    '上午 9:00 – 下午 5:00': [[540, 1020]],
    '早上 9 點到晚上 9 點半': [[540, 1290]],
    '9:00 AM – 5:30 PM': [[540, 1050]],
  };
  Object.keys(cases).forEach(function (s) {
    assert.deepStrictEqual(p.parseTimeRanges(s), cases[s], s);
  });
  ['全天開放', '24 小時', '', null, '25:99–30:00', '待確認'].forEach(function (s) {
    assert.deepStrictEqual(p.parseTimeRanges(s), [], String(s));
  });
});

test('parseRange：沒寫結束抓一小時；parseStart 抓得到第一個時間', function () {
  assert.deepStrictEqual(p.parseRange('09:00–10:30'), [540, 630]);
  assert.deepStrictEqual(p.parseRange('約 14:00 起'), [840, 900]);
  assert.deepStrictEqual(p.parseRange('23:30–01:00'), [1410, 1500]);
  assert.strictEqual(p.parseRange('上午時段'), null);
  assert.strictEqual(p.parseStart('下午 2:30 集合'), 870);
  assert.strictEqual(p.parseStart('看心情'), null);
});

test('parseWeekdaySpec：各種公休寫法', function () {
  var cases = {
    '週二休': { closed: [2] },
    '每週二公休': { closed: [2] },
    '週二店休': { closed: [2] },
    '星期一休息': { closed: [1] },
    '周一休館': { closed: [1] },
    '禮拜三、四公休': { closed: [3, 4] },
    '禮拜天公休': { closed: [0] },
    '週一至週三公休': { closed: [1, 2, 3] },
    '週六日休': { closed: [6, 0] },
    '週末公休': { closed: [6, 0] },
    '週一不營業': { closed: [1] },
    '公休日：週二、週四': { closed: [2, 4] },
    '定休日：週三': { closed: [3] },
    '05:00–12:30，週二休': { closed: [2] },
    '11:00–20:00 週二休': { closed: [2] },
    '平日 10:00–18:00，週一休': { closed: [1] },
    '週二休，週六日 10:00–20:00': { closed: [2] },
    '週二休 週六日 10:00–20:00': { closed: [2] },
    '週六、日僅提供外帶，週三休': { closed: [3] },
    '週四公休、每月最後一個週三公休': { closed: [4] },
  };
  Object.keys(cases).forEach(function (s) {
    assert.deepStrictEqual(p.parseWeekdaySpec(s), cases[s], s);
  });
});

test('營業日與公休日寫在同一句時，只有「休」那段算公休（舊版會判成七天全休）', function () {
  assert.deepStrictEqual(p.parseWeekdaySpec('週一至週五 09:00–17:00，週六日休'), { closed: [6, 0] });
  assert.deepStrictEqual(p.parseWeekdaySpec('週一至週五 11:00-14:00、週末公休'), { closed: [6, 0] });
  assert.deepStrictEqual(p.parseWeekdaySpec('週一至週五 09:00–17:00 週六日休'), { closed: [6, 0] });
  assert.deepStrictEqual(p.parseWeekdaySpec('營業：週一至週五，週六日休'), { closed: [6, 0] });
});

test('接在時間後面的「休」講的是中場、除夕、國定假日，不是那幾天整天公休', function () {
  ['週一至週五 09:00–18:00、除夕休', '週一至週五 09:00–18:00、國定假日休', '週一至週五 09:00–18:00、閉館前 30 分鐘停止入館',
    '平日 09:00–18:00 公休日不定', '平日 09:00–18:00 公休待確認'].forEach(function (s) {
    assert.deepStrictEqual(p.parseWeekdaySpec(s), { listed: [1, 2, 3, 4, 5] }, s);
    assert.deepStrictEqual(p.hoursOn(s, 3), [[540, 1080]], s);
  });
});

test('中場休息：那段時間沒開，其他時間照常', function () {
  ['週一至週五 09:00–18:00、12:00–13:00 休息', '平日 09:00–18:00 12:00–13:00 休息', '平日 09:00–18:00（平日 12:00–13:00 休息）',
    '平日 09:00–18:00、中午休息 12:00–13:00', '平日 09:00–18:00（平日休息時間：12:00–13:00）', '平日 09:00–18:00、午休 12:00–13:00'].forEach(function (s) {
    assert.deepStrictEqual(p.parseWeekdaySpec(s), { listed: [1, 2, 3, 4, 5] }, s);
    assert.deepStrictEqual(p.hoursOn(s, 3), [[540, 720], [780, 1080]], s);
  });
  var weekday = '11:00–21:00，平日 14:00–17:00 休息', first = '平日 11:00–21:00（14:00–17:00 休息），週末 11:00–21:00';
  [weekday, first].forEach(function (s) {
    assert.deepStrictEqual([p.hoursOn(s, 3), p.hoursOn(s, 6)], [[[660, 840], [1020, 1260]], [[660, 1260]]], s + '：週末不休息');
  });
  ['11:00–21:00，館內餐廳 14:00–17:00 休息', '11:00–21:00（櫃台 14:00–17:00 休息）'].forEach(function (s) {
    assert.deepStrictEqual(p.hoursOn(s, 3), [[660, 1260]], s + '：休的是別的地方');
  });
  ['午休時間 12:00–13:00', '中午休息一小時-12:00~13:00', '中午休息 1 小時 12:00–13:00', '中午休息（12:00–13:00）'].forEach(function (s) {
    assert.deepStrictEqual(p.hoursOn(s, 3), [], s + '：只寫了休息時間，不是只有那時候有開');
    assert.deepStrictEqual(p.hoursOn('09:00–18:00，' + s, 3), [[540, 720], [780, 1080]], s);
  });
});

test('「公休：」寫在時間後面、或時間寫在公休後面，兩邊都要讀到', function () {
  var cases = {
    '09:00–18:00 公休：週一': [1], '09:00–18:00 公休日週一': [1], '09:00–18:00 休：週一、二': [1, 2],
    '週二至週五 09:00–18:00 公休：週六至週一': [6, 0, 1], '週一公休 09:00–18:00': [1], '週一休息 09:00–18:00': [1],
  };
  Object.keys(cases).forEach(function (s) {
    assert.deepStrictEqual(p.parseWeekdaySpec(s), { closed: cases[s] }, s);
    assert.deepStrictEqual(p.hoursOn(s, 3), [[540, 1080]], s);
  });
});

test('星期中間用斜線、逗號隔開也是「和」；「非假日」是平日', function () {
  var cases = {
    '週一/週二公休': { closed: [1, 2] }, '週一／二公休': { closed: [1, 2] }, '每週一/三/五休': { closed: [1, 3, 5] }, '週一，週二休': { closed: [1, 2] },
    '11:00–20:00，週一 / 週二休': { closed: [1, 2] }, '公休日：週一，週三': { closed: [1, 3] }, '只開週五/週六': { open: [5, 6] },
    '休館日：週一，週二至週日 09:00–17:00': { closed: [1] }, '休館日：週一/週二至週日 09:00–17:00': { closed: [1] },
    '週三休，週一至週五 09:00–17:00': { closed: [3] }, '營業：週一 至 週五，週六，週日休': { closed: [0] }, '週一、三、五，週二、四休': { closed: [2, 4] },
  };
  Object.keys(cases).forEach(function (s) { assert.deepStrictEqual(p.parseWeekdaySpec(s), cases[s], s); });
  assert.deepStrictEqual(p.hoursOn('非假日 17:00–22:00，假日 11:00–22:00', 3), [[1020, 1320]]);
  assert.deepStrictEqual(p.hoursOn('非假日 17:00–22:00，假日 11:00–22:00', 6), [[660, 1320]]);
  assert.strictEqual(p.parseWeekdaySpec('非假日 17:00–22:00，假日 11:00–22:00'), null, '七天都講到了');
});

test('只開某幾天', function () {
  assert.deepStrictEqual(p.parseWeekdaySpec('只開週四、六、日'), { open: [4, 6, 0] });
  assert.deepStrictEqual(p.parseWeekdaySpec('僅週末營業'), { open: [6, 0] });
  assert.deepStrictEqual(p.parseWeekdaySpec('只在週五、六、日營業'), { open: [5, 6, 0] });
});

test('只列出營業日、沒明說其他天休：回 listed，下游只給 WARNING', function () {
  assert.deepStrictEqual(p.parseWeekdaySpec('週三至週日 11:00–20:00'), { listed: [3, 4, 5, 6, 0] });
  assert.strictEqual(p.parseWeekdaySpec('週一至週五 11:00–18:00，週六日 10:00–20:00'), null, '七天都列了就沒有疑慮');
});

test('遇假日有例外的公休標記起來，不當成鐵律', function () {
  assert.deepStrictEqual(p.parseWeekdaySpec('週一公休（國定假日除外）'), { closed: [1], holidayException: true });
  assert.deepStrictEqual(p.parseWeekdaySpec('每週一休館（遇假日順延）'), { closed: [1], holidayException: true });
  assert.deepStrictEqual(p.parseWeekdaySpec('週一休館，國定假日照常開放'), { closed: [1], holidayException: true });
});

test('國定假日也休不是例外；「只開假日」碰到連假的平日也會開', function () {
  var cases = {
    '週日、國定假日公休': { closed: [0] }, '11:00–20:00，週日及國定假日休': { closed: [0] }, '國定假日、週日公休': { closed: [0] },
    '週日（含國定假日）公休': { closed: [0] }, '週日公休，國定假日也休': { closed: [0] },
    '週日公休，國定假日不休': { closed: [0], holidayException: true },
    '每週一（遇國定假日除外）休館': { closed: [1], holidayException: true }, '週一（國定假日照常開放）休館': { closed: [1], holidayException: true },
    '週一休（遇假日改週二休）': { closed: [1], holidayException: true },
    '只開週六、日與國定假日': { open: [6, 0], holidayException: true }, '只開假日': { open: [6, 0], holidayException: true }, '只開週末': { open: [6, 0] },
  };
  Object.keys(cases).forEach(function (s) { assert.deepStrictEqual(p.parseWeekdaySpec(s), cases[s], s); });
});

test('公休有期間的例外、或只有一部分店家休：講不準，標成 unsure', function () {
  ['週三休（7、8 月無休）', '週三休園，寒暑假照常開放', '週三休園（寒暑假除外）', '週三休，櫻花季無休', '週三休（7/1–8/31 無休）', '週三休館，寒暑假每日開放',
    '店家多半週三休', '部分店家週三公休'].forEach(function (s) {
    assert.deepStrictEqual(p.parseWeekdaySpec(s), { closed: [3], unsure: true }, s);
  });
  ['週三休，其他日營業', '24 小時營業，週三休', '週三休，每月 10 日開放預約', '週三休，12:00 開始營業', '週三休，無其他公休'].forEach(function (s) {
    assert.deepStrictEqual(p.parseWeekdaySpec(s), { closed: [3] }, s);
  });
});

test('看不懂或語意比「每週」窄的一律回 null，不誤殺', function () {
  ['除夕休', '除夕至初二休', '全年無休', '年中無休', '', null, '週休二日', '不定休', '週二不定休',
    '隔週二休', '週五 17:00 後休館', '週三 10:00 以前不開放', '每月第二個週二休', '每月最後一個週一休館', '12 月第一個週三、四休（請以官網為準）',
    '週日至週四 11:00–21:00，週五六到 22:00，無公休', '每日 08:30–17:30', '7–8 月週一休',
    '週三晚間休', '週一早上不營業', '無公休日，但春節休'].forEach(function (s) {
    assert.strictEqual(p.parseWeekdaySpec(s), null, String(s));
  });
});

test('saysWhichDays：看得出是查過沒有公休，還是只抄了幾點開', function () {
  ['週二休', '無休', '全年無休', '除夕休', '每日 10:00–18:00', '週一至週五 09:00–17:00', '全天開放', '24 小時', '不定休'].forEach(function (s) {
    assert.ok(p.saysWhichDays(s), s);
  });
  ['10:00–18:00', '08:30–18:30（最後入館 17:30）', '11:00–14:00、17:00–21:00（14:00–17:00 休息）', ''].forEach(function (s) {
    assert.ok(!p.saysWhichDays(s), s);
  });
});

test('hoursOn：平日假日營業時間不同時，用當天那一組', function () {
  var s = '週一至週五 11:00–14:00，週六日 10:00–21:00';
  assert.deepStrictEqual(p.hoursOn(s, 3), [[660, 840]]);
  assert.deepStrictEqual(p.hoursOn(s, 6), [[600, 1260]]);
  assert.deepStrictEqual(p.hoursOn('11:00–21:00，週六日 10:00–22:00', 0), [[600, 1320]], '有指定當天的優先');
  assert.deepStrictEqual(p.hoursOn('11:00–21:00，週六日 10:00–22:00', 2), [[660, 1260]]);
  assert.deepStrictEqual(p.hoursOn('11:00–14:00、17:00–21:00（14:00–17:00 休息）', 2),
    [[660, 840], [1020, 1260]], '中場休息不是營業時間');
  assert.deepStrictEqual(p.hoursOn('週三至週日 11:00–20:00', 1), [], '沒列到的那天不亂猜');
});

test('hoursOn：星期後面用逗號、斜線、括號隔開的第二段時間，講的還是那幾天', function () {
  var two = [[690, 840], [1050, 1260]];
  ['週二至週日 11:30–14:00，17:30–21:00', '週二至週日 11:30–14:00 / 17:30–21:00', '週二至週日 午餐 11:30–14:00，晚餐 17:30–21:00',
    '週二至週日 11:30–14:00（最後點餐 13:30）、17:30–21:00（最後點餐 20:30），週一休'].forEach(function (s) {
    assert.deepStrictEqual(p.hoursOn(s, 6), two, s);
    assert.deepStrictEqual(p.hoursOn(s, 1), [], s + '：週一不在裡面');
  });
  assert.deepStrictEqual(p.parseWeekdaySpec('週二至週日 11:30–14:00，17:30–21:00'), { listed: [2, 3, 4, 5, 6, 0] });
  var weekend = '平日 11:30–14:00，17:30–21:00；週末 11:30–21:00';
  assert.deepStrictEqual([p.hoursOn(weekend, 3), p.hoursOn(weekend, 0)], [two, [[690, 1260]]]);
  ['週一 11:00–15:00，其他日 11:00–21:00', '週一 11:00–15:00，其餘 11:00–21:00', '週一 11:00–15:00，平時 11:00–21:00'].forEach(function (s) {
    assert.deepStrictEqual([p.hoursOn(s, 1), p.hoursOn(s, 4)], [[[660, 900]], [[660, 1260]]], s);
  });
});

test('hoursOn：全天開放的地方，後面寫的是櫃台或店家的時間，不拿來比', function () {
  ['全天可參拜，授與所 09:00–16:30', '24 小時開放，社務所 08:30–16:30', '戶外全天，店家約 12:00–21:00', '隨時可進入，遊客中心 09:00–17:00',
    '全天開放（遊客中心 09:00–17:00，週一休）'].forEach(function (s) {
    assert.deepStrictEqual(p.hoursOn(s, 3), [], s);
  });
  ['全年無休 09:00–17:00', '09:00–17:00（全天供餐）', '09:00–17:00，需 24 小時前預約', '09:00–17:00，週一全天休', '09:00–17:00（可能隨時調整）'].forEach(function (s) {
    assert.deepStrictEqual(p.hoursOn(s, 3), [[540, 1020]], s + '：不是全天開放');
  });
  var mixed = '週末 24 小時，平日 11:00–23:00';
  assert.deepStrictEqual([p.hoursOn(mixed, 3), p.hoursOn(mixed, 6), p.parseWeekdaySpec(mixed)], [[[660, 1380]], [], null]);
});

test('只講一頭的延長時間（週五、六至 20:00）拼不出時段，那天就不判斷，其他天照常', function () {
  ['10:00–18:00（週五、六延長至 20:00）', '10:00–18:00，週五、六至 20:00', '11:00–21:00（週五六 10:30 起）'].forEach(function (str) {
    assert.deepStrictEqual(p.hoursOn(str, 5), [], str);
    assert.strictEqual(p.hoursOn(str, 3).length, 1, str);
    assert.strictEqual(p.parseWeekdaySpec(str), null, str);
  });
  assert.deepStrictEqual(p.parseWeekdaySpec('平日 09:00–17:00，週六至 20:00'), { listed: [1, 2, 3, 4, 5, 6] });
});

test('hoursOn：某幾天延長、加開夜間場，白天的時間還在', function () {
  ['週二至週日 09:30–17:30，週六延長至 20:30', '每日 09:30–17:30（週五、六至 20:00）'].forEach(function (s) {
    assert.deepStrictEqual([p.hoursOn(s, 6), p.hoursOn(s, 3)], [[], [[570, 1050]]], s + '：週六只講了一頭，不判斷');
  });
  ['每日 08:30–18:30，週五、六夜間開放 18:30–21:00', '08:30–18:30（週六加開 18:30–21:00）', '週二至週日 08:30–18:30，週六晚上 18:30–21:00'].forEach(function (s) {
    assert.deepStrictEqual([p.hoursOn(s, 6), p.hoursOn(s, 3)], [[[510, 1110], [1110, 1260]], [[510, 1110]]], s);
  });
  assert.deepStrictEqual(p.hoursOn('平日晚上 17:00–22:00，假日 11:00–22:00', 3), [[1020, 1320]], '只有晚上開的，還是只有晚上');
});

test('hoursOn：旺季延長到幾點，兩種都算有開', function () {
  ['09:00–17:00（7–8 月延長至 18:00）', '09:00–17:00，暑假到 18:00', '每日 09:00–17:00，夏季延長到 18:00'].forEach(function (s) {
    assert.deepStrictEqual(p.hoursOn(s, 3), [[540, 1020], [540, 1080]], s);
  });
  ['09:00–17:00（售票到 16:30）', '09:00–17:00（最後入館 16:30）', '09:00–17:00，週三最後入館 16:00', '09:00–17:00，停車場到 22:00'].forEach(function (s) {
    assert.deepStrictEqual(p.hoursOn(s, 3), [[540, 1020]], s + '：不是延長');
  });
});

test('parseTimeRanges：只有一頭寫了上下午，另一頭照著算；晚上十二點是二十四點', function () {
  var cases = {
    '下午 5:00–9:00': [1020, 1260], '下午5:00 ~ 9:00': [1020, 1260], '晚上 6 點到 10 點': [1080, 1320], '下午 2 點到 5 點半': [840, 1050],
    '中午 11:30–2:00': [690, 840], '中午 12:00–12:30': [720, 750], '上午 9:00–5:00': [540, 1020], '早上 6:00–11:30': [360, 690], '早上 6:00–12:00': [360, 720],
    '晚上 10:00–2:00': [1320, 1560], '晚上 8:00–12:30': [1200, 1470], '下午 2:00–17:00': [840, 1020],
    '17:00–晚上 12:00': [1020, 1440], '下午 5 點到晚上 12 點': [1020, 1440], '17:00–凌晨 12:00': [1020, 1440],
    '5:30–9:30 PM': [1050, 1290], '11:30–2:00 PM': [690, 840], '9:00–5:00 PM': [540, 1020], '12:00–3:00 pm': [720, 900], '11:00 AM–9:00 PM': [660, 1260],
    '上午 9 點 30 分至下午 5 點': [570, 1020], '上午9點5分–10點': [545, 600], '17:00–9:00': [1020, 1980],
  };
  Object.keys(cases).forEach(function (s) { assert.deepStrictEqual(p.parseTimeRanges(s), [cases[s]], s); });
  assert.deepStrictEqual(p.parseTimeRanges('上午 11:30–2:00、5:00–9:00'), [[690, 840], [1020, 1260]], '一天兩段，只有第一段寫了上午');
  assert.deepStrictEqual(p.parseTimeRanges('上午 9:00–12:00，1:00–5:00'), [[540, 720], [780, 1020]]);
  assert.deepStrictEqual(p.parseTimeRanges('平日下午 5:00–9:00、週末 11:00–21:00'), [[1020, 1260], [660, 1260]], '換了一組星期就重新算');
});

test('dayRanges：逛到半夜的下一站寫 00:30 是隔天凌晨；清晨的第一站不受影響', function () {
  function ranges(times) { return p.dayRanges(times.map(function (t) { return { time: t }; })); }
  assert.deepStrictEqual(ranges(['20:30–22:00', '', '00:30–01:30', '02:00–02:30']), [[1230, 1320], null, [1470, 1530], [1560, 1590]]);
  assert.deepStrictEqual(ranges(['04:30–06:00', '09:00–10:00']), [[270, 360], [540, 600]]);
  // 看上一站幾點結束：七點開始的晚會也會散到半夜
  assert.deepStrictEqual(ranges(['19:00–00:30', '00:45–01:45']), [[1140, 1470], [1485, 1545]]);
  assert.deepStrictEqual(ranges(['19:00–22:30', '00:10–01:10']), [[1140, 1350], [1450, 1510]]);
  assert.deepStrictEqual(ranges(['14:00–16:00', '01:00–02:00']), [[840, 960], [60, 120]], '下午的下一站寫 01:00 多半是寫錯，留給檢核抓');
});

test('mealRange：宵夜寫 00:30 是隔天凌晨，早餐寫 04:30 是當天', function () {
  assert.deepStrictEqual(p.mealRange({ meal: '宵夜', time: '00:30–01:30' }), [1470, 1530]);
  assert.deepStrictEqual(p.mealRange({ meal: '早餐', time: '04:30–05:00' }), [270, 300]);
  assert.strictEqual(p.mealRange({ meal: '宵夜' }), null);
});

test('parseDurationMinutes：取下限，看不懂回 null', function () {
  var cases = {
    '約 10 分鐘': 10, '40–50 分鐘': 40, '約 90 分鐘': 90, '約 1 小時 20 分': 80,
    '1.5 小時': 90, '半小時': 30, '1 個半小時': 90, '約 1–1.5 小時': 60, '': null, '很近': null,
  };
  Object.keys(cases).forEach(function (s) {
    assert.strictEqual(p.parseDurationMinutes(s), cases[s], s);
  });
});

test('parseDurationMinutes：兩頭各有單位的是一段範圍，不是加起來；國字、「小時半」也看得懂', function () {
  var cases = { // [短的, 長的]
    '50 分鐘–1 小時': [50, 60], '約 45 分鐘至 1 小時': [45, 60], '40 分鐘～1 小時 10 分': [40, 70], '1 小時–1 小時 20 分': [60, 80], '5 分鐘-10 分鐘': [5, 10],
    '半小時到 1 小時': [30, 60], '半小時–40 分鐘': [30, 40], '1 小時 20–30 分': [80, 90], '40–50 分鐘': [40, 50],
    '一個半小時': [90, 90], '兩個半小時': [150, 150], '兩小時': [120, 120], '2 個小時': [120, 120], '1 小時半': [90, 90], '二十五分鐘': [25, 25], '一小時三十分': [90, 90], '三四十分鐘': [null, null],
    '步行 10 分鐘到車站，搭車 1 小時': [70, 70], '步行十分方便': [null, null],
  };
  Object.keys(cases).forEach(function (s) {
    assert.deepStrictEqual([p.parseDurationMinutes(s), p.parseDurationMinutes(s, true)], cases[s], s);
  });
});

test('parseDurationMinutes：要上限就給上限', function () {
  assert.strictEqual(p.parseDurationMinutes('40–50 分鐘', true), 50);
  assert.strictEqual(p.parseDurationMinutes('1–1.5 小時', true), 90);
  assert.strictEqual(p.parseDurationMinutes('約 20 分鐘', true), 20);
});

test('mealWindow：餐別對應的時段，認不得回 null', function () {
  assert.deepStrictEqual(p.mealWindow('早餐'), [300, 660]);
  assert.deepStrictEqual(p.mealWindow('早午餐'), [540, 840]);
  assert.deepStrictEqual(p.mealWindow('Day 1 晚餐（訂位）'), [1020, 1260]);
  assert.strictEqual(p.mealWindow('補給'), null);
  assert.strictEqual(p.mealWindow(undefined), null);
});
