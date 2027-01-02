var test = require('node:test');
var assert = require('node:assert');
var ics = require('../travel-plan-tw/assets/ics.js');

function trip() {
  return {
    title: '台南 3 天 2 夜',
    startDate: '2026-11-06',
    days: [{
      date: '2026-11-06',
      slots: [
        { period: 'morning', name: '赤崁樓', time: '10:00–11:30', lat: 22.9975, lng: 120.2025,
          review: '台南地標', ticketPrice: '全票 NT$70' },
        { period: 'evening', name: '沒有時間的點' },
      ],
    }],
  };
}

function tokyo() {
  return {
    title: '東京 2 天', startDate: '2027-03-12', timezone: 'Asia/Tokyo',
    days: [{ date: '2027-03-12', slots: [{ period: 'morning', name: '淺草寺', time: '10:00–11:30', lat: 35.7148, lng: 139.7967 }] }],
  };
}

// 還原折行，切成一個個 VEVENT
function events(text) {
  var flat = text.replace(/\r\n /g, '');
  return (flat.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || []);
}
function uids(text) { return events(text).map(function (e) { return /UID:(.*)/.exec(e)[1].trim(); }); }

test('buildICS：產出合法骨架；台灣的 10:00 換成 UTC 的 02:00', function () {
  var out = ics.buildICS(trip());
  assert.match(out, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(out, /END:VCALENDAR\r\n$/);
  assert.match(out, /DTSTART:20261106T020000Z/);
  assert.match(out, /DTEND:20261106T033000Z/);
  assert.match(out, /GEO:22.9975;120.2025/);
  assert.strictEqual(out.replace(/\r\n/g, '').indexOf('\n'), -1, '換行一律 CRLF');
});

test('日本行程以當地時區換算，並把當地時間寫進說明', function () {
  var e = events(ics.buildICS(tokyo()))[0];
  assert.match(e, /DTSTART:20270312T010000Z/, '東京 10:00 是 UTC 01:00');
  assert.match(e, /當地時間 10:00–11:30/);
  assert.doesNotMatch(events(ics.buildICS(trip()))[0], /當地時間/, '國內行程不用提');
});

test('夏令時間換算正確；當天可以覆寫時區', function () {
  var t = tokyo();
  t.timezone = 'Europe/Paris';
  t.days = [
    { date: '2027-03-27', slots: [{ name: 'A', time: '10:00', lat: 48.8584, lng: 2.2945 }] },
    { date: '2027-03-29', slots: [{ name: 'B', time: '10:00', lat: 48.8584, lng: 2.2945 }] },
    { date: '2027-03-30', timezone: 'Europe/London', slots: [{ name: 'C', time: '10:00', lat: 51.5, lng: -0.12 }] },
  ];
  var es = events(ics.buildICS(t));
  assert.match(es[0], /DTSTART:20270327T090000Z/, '冬令時間 UTC+1');
  assert.match(es[1], /DTSTART:20270329T080000Z/, '夏令時間 UTC+2');
  assert.match(es[2], /DTSTART:20270330T090000Z/, '倫敦夏令 UTC+1');
});

test('時區推不出來或寫錯，退回不帶時區的當地時間', function () {
  var t = tokyo();
  t.days[0].slots[0].lat = 48.8584; t.days[0].slots[0].lng = 2.2945;
  delete t.timezone;
  assert.match(ics.buildICS(t), /DTSTART:20270312T100000\r\n/);
  t.timezone = 'Tokyo';
  assert.match(ics.buildICS(t), /DTSTART:20270312T100000\r\n/);
});

test('兩趟行程的事件 UID 不相撞，匯入第二趟不會蓋掉第一趟', function () {
  var a = uids(ics.buildICS(trip())), b = uids(ics.buildICS(tokyo()));
  assert.notStrictEqual(a[0], b[0]);
});

test('改時間、挪到別天，UID 不變，重新匯入是更新而不是多一筆', function () {
  var before = uids(ics.buildICS(trip()))[0];
  var t = trip();
  t.days[0].slots = [];
  t.days.push({ date: '2026-11-07', slots: [{ name: '赤崁樓', time: '14:00–15:00', lat: 22.9975, lng: 120.2025 }] });
  assert.strictEqual(uids(ics.buildICS(t))[0], before);
});

test('同一個地點去兩次，兩筆事件各有 UID', function () {
  var t = trip();
  t.days[0].slots[1] = Object.assign({}, t.days[0].slots[0], { time: '20:00–21:00' });
  var u = uids(ics.buildICS(t));
  assert.strictEqual(u.length, 2);
  assert.notStrictEqual(u[0], u[1]);
});

test('沒有可解析時間的點不進行事曆；全部沒有就回 null', function () {
  assert.strictEqual(events(ics.buildICS(trip())).length, 1);
  assert.strictEqual(ics.buildICS({ title: 'X', startDate: '2026-01-01', days: [] }), null);
});

test('待辦是全日事件：不佔時段、當天早上九點提醒', function () {
  var t = trip();
  t.reminders = [{ item: '高鐵早鳥票', leadDays: 28, opens: true }, { item: '訂住宿', leadDays: 30 }];
  var es = events(ics.buildICS(t));
  var hotel = es.filter(function (e) { return /訂住宿/.test(e); })[0];
  assert.match(hotel, /DTSTART;VALUE=DATE:20261007\r\nDTEND;VALUE=DATE:20261008/);
  assert.match(hotel, /SUMMARY:最晚今天：訂住宿/);
  assert.match(hotel, /TRANSP:TRANSPARENT/);
  assert.match(hotel, /BEGIN:VALARM[\s\S]*TRIGGER:PT9H[\s\S]*END:VALARM/);
  assert.strictEqual(hotel.split('BEGIN:VALARM').length, 2);
  assert.match(es.filter(function (e) { return /早鳥/.test(e); })[0], /SUMMARY:今天開放：高鐵早鳥票/);
});

test('開賣搶票：知道幾點就排成那個時間、半小時前提醒；不知道就前一晚和當天早上各提醒一次', function () {
  var t = trip();
  t.reminders = [{ item: '高鐵早鳥票', leadDays: 28, time: '00:00', opens: true }, { item: '展望台門票', leadDays: 14, opens: true }];
  var es = events(ics.buildICS(t));
  var rail = es.filter(function (e) { return /早鳥/.test(e); })[0];
  assert.match(rail, /DTSTART:20261008T160000Z\r\nDTEND:20261008T161500Z/, '台灣 10/9 零點');
  assert.match(rail, /SUMMARY:開放訂票：高鐵早鳥票/);
  assert.match(rail, /TRIGGER:-PT30M/);
  var tower = es.filter(function (e) { return /展望台/.test(e); })[0];
  assert.match(tower, /TRIGGER:-PT3H[\s\S]*TRIGGER:PT9H/);
  assert.match(tower, /DESCRIPTION:明天開放：展望台門票/);
});

test('有寫時間的餐廳也進行事曆，沒寫時間的不進', function () {
  var t = trip();
  t.days[0].dining = [{ meal: '晚餐', place: '訂位餐廳', time: '18:30' }, { meal: '午餐', place: '路邊攤' }];
  var es = events(ics.buildICS(t));
  assert.strictEqual(es.length, 2);
  assert.match(es[1], /SUMMARY:晚餐：訂位餐廳[\s\S]*/);
  assert.match(es[1], /DTSTART:20261106T103000Z/);
});

test('逛到半夜的行程與宵夜寫 00:30，事件排在隔天凌晨', function () {
  var t = trip();
  t.days[0].slots = [{ name: '酒吧', time: '21:00–23:30' }, { name: '夜景', time: '00:30–01:30' }];
  t.days[0].dining = [{ meal: '宵夜', place: '鹽水雞', time: '00:10' }];
  t.timezone = 'Asia/Taipei';
  var text = ics.buildICS(t);
  assert.match(text, /DTSTART:20261106T163000Z\r\nDTEND:20261106T173000Z\r\nSUMMARY:夜景/); // 台灣 11/7 00:30
  assert.match(text, /DTSTART:20261106T161000Z\r\nDTEND:20261106T171000Z\r\nSUMMARY:宵夜：鹽水雞/);
});

test('七點開始、散場過半夜的晚會，下一站也在隔天凌晨', function () {
  var t = trip();
  t.days[0].slots = [{ name: '跨年晚會', time: '19:00–00:30' }, { name: '熱炒', time: '00:45–01:45' }];
  t.timezone = 'Asia/Taipei';
  assert.match(ics.buildICS(t), /DTSTART:20261106T164500Z\r\nDTEND:20261106T174500Z\r\nSUMMARY:熱炒/); // 台灣 11/7 00:45
});

test('國內已訂的車票是有時間的事件，提前兩小時提醒', function () {
  var t = trip();
  t.transport = { booked: [{ kind: 'hsr', label: '去程 台北 → 台南', code: '0823 班次', date: '2026-11-06', time: '09:01–10:45' }],
    candidates: [{ kind: 'hsr', label: '回程待選', date: '2026-11-08', time: '18:00–19:45' }] };
  var es = events(ics.buildICS(t));
  assert.strictEqual(es.length, 2, '還沒訂的不進行事曆');
  assert.match(es[0], /DTSTART:20261106T010100Z/);
  assert.match(es[0], /SUMMARY:去程 台北 → 台南 0823 班次/);
  assert.match(es[0], /TRIGGER:-PT2H/);
});

test('出國的航班跨時區，不替使用者換算：放全日事件、時間原樣寫在標題', function () {
  var t = tokyo();
  t.transport = { booked: [{ kind: 'flight', label: '回程 成田 → 桃園', code: 'BR197', date: '2027-03-13', time: '14:15–17:10' }] };
  var flight = events(ics.buildICS(t)).filter(function (e) { return /BR197/.test(e); })[0];
  assert.match(flight, /DTSTART;VALUE=DATE:20270313/);
  assert.match(flight, /SUMMARY:回程 成田 → 桃園 BR197（14:15–17:10 各地當地時間）/);
  assert.match(flight, /TRIGGER:-PT4H/, '前一晚八點提醒');
});

test('出國行程裡的當地火車用目的地時區', function () {
  var t = tokyo();
  t.transport = { booked: [{ kind: 'other', label: '新幹線 東京 → 京都', date: '2027-03-12', time: '09:00–11:15' }] };
  assert.match(events(ics.buildICS(t))[0], /DTSTART:20270312T000000Z/);
});

test('出國行程在台灣的那一段用台灣時間：去機場的高鐵和台鐵、桃園機場報到', function () {
  var t = tokyo();
  t.timezone = 'Asia/Bangkok';
  t.days[0].slots = [{ name: '桃園機場', time: '09:00–11:30', lat: 25.0766, lng: 121.2322 }, { name: '大皇宮', time: '15:30–17:00', lat: 13.75, lng: 100.4914 }];
  t.transport = { booked: [{ kind: 'tra', label: '彰化 → 台中', date: '2027-03-12', time: '06:10–06:28' }, { kind: 'hsr', label: '台中 → 桃園', date: '2027-03-12', time: '07:25–08:05' }] };
  var es = events(ics.buildICS(t));
  assert.match(es[0], /DTSTART:20270311T221000Z/, '台灣 06:10');
  assert.match(es[1], /DTSTART:20270311T232500Z/, '台灣 07:25');
  assert.match(es[2], /DTSTART:20270312T010000Z/, '台灣 09:00');
  assert.match(es[3], /DTSTART:20270312T083000Z/, '曼谷 15:30');
  es.slice(0, 3).forEach(function (e) { assert.doesNotMatch(e, /當地時間/); });
});

test('舊版頁面的新幹線寫成 hsr，還是用日本時間', function () {
  var t = tokyo();
  t.transport = { booked: [{ kind: 'hsr', label: '新幹線 東京 → 京都', date: '2027-03-12', time: '09:00–11:15' }] };
  assert.match(events(ics.buildICS(t))[0], /DTSTART:20270312T000000Z/);
});

test('icsEscape：逗號分號換行都跳脫', function () {
  assert.strictEqual(ics.icsEscape('a,b;c\nd'), 'a\\,b\\;c\\nd');
});

test('foldLine：中文長行按位元組折行、續行以空白開頭', function () {
  var line = 'DESCRIPTION:' + '台南小吃巡禮'.repeat(10);
  var folded = ics.foldLine(line);
  assert.ok(folded.indexOf('\r\n ') !== -1, '要有續行');
  folded.split('\r\n').forEach(function (l) {
    assert.ok(Buffer.byteLength(l, 'utf8') <= 75, '每行不得超過 75 位元組：' + Buffer.byteLength(l, 'utf8'));
  });
});

test('foldLine：emoji 不會被攔腰切斷', function () {
  for (var pad = 0; pad < 6; pad++) {
    var line = 'SUMMARY:' + 'x'.repeat(pad) + '🚄🍜'.repeat(20);
    var back = Buffer.from(ics.foldLine(line), 'utf8').toString('utf8').replace(/\r\n /g, '');
    assert.strictEqual(back, line);
  }
});

test('結束時間沒寫就抓一小時；跨夜順延到隔天', function () {
  var t = trip();
  t.days[0].slots = [{ name: '夜市', time: '23:30–01:00' }];
  var out = ics.buildICS(t);
  assert.match(out, /DTSTART:20261106T233000/);
  assert.match(out, /DTEND:20261107T010000/);
});

test('同一份資料每次產出都一樣', function () {
  assert.strictEqual(ics.buildICS(trip()), ics.buildICS(trip()));
});
