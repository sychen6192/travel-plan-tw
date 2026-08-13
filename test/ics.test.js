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

test('buildICS：產出合法骨架與正確的開始結束時間', function () {
  var out = ics.buildICS(trip());
  assert.match(out, /BEGIN:VCALENDAR/);
  assert.match(out, /END:VCALENDAR/);
  assert.match(out, /DTSTART:20261106T100000/);
  assert.match(out, /DTEND:20261106T113000/);
  assert.match(out, /GEO:22.9975;120.2025/);
});

test('沒有可解析時間的點不進行事曆；全部沒有就回 null', function () {
  var out = ics.buildICS(trip());
  assert.strictEqual((out.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.strictEqual(ics.buildICS({ title: 'X', startDate: '2026-01-01', days: [] }), null);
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

test('結束時間沒寫就抓一小時；跨夜順延到隔天', function () {
  var t = trip();
  t.days[0].slots = [{ name: '夜市', time: '23:30–01:00' }];
  var out = ics.buildICS(t);
  assert.match(out, /DTSTART:20261106T233000/);
  assert.match(out, /DTEND:20261107T010000/);
});
