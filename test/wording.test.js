var test = require('node:test');
var assert = require('node:assert');
var w = require('../travel-plan-tw/assets/wording.js');

function found(trip) { return w.checkWording(trip).map(function (h) { return h.found; }); }

test('抓得到巢狀欄位裡的中國用語，並給出台灣講法', function () {
  var hits = w.checkWording({ days: [{ slots: [{ review: '從車站打車過去，性價比很高' }] }] });
  assert.deepStrictEqual(hits, [{ found: '打車', use: '叫車' }, { found: '性價比', use: 'CP 值' }]);
});

test('抓得到簡體字，並給出對應的繁體', function () {
  assert.deepStrictEqual(w.checkWording({ tips: ['这家要预约'] }),
    [{ found: '这', use: '這' }, { found: '预', use: '預' }, { found: '约', use: '約' }]);
});

test('日文漢字地名、台灣正常用詞、網址都不誤報', function () {
  assert.deepStrictEqual(found({
    a: '国際通、港区、中華楼、会津、点心', b: '大巴黎地區搭地鐵', c: '風景區的酒店，兩人均可入場', d: 'https://example.com/这个/視頻',
  }), []);
});

test('前後兩個詞湊巧連出來的不誤報，真的寫了還是抓得到', function () {
  ['從花蓮車站台灣好行 310 路過去', '台北車站台鐵在地下二樓', '高鐵站台南站', '車站台階多，推行李走電梯', '超值機加酒', '搶到超值機票',
    '電視頻道看得到 NHK', '適合自助遊客', '自助遊覽車', '停放出租車輛', '高品質量販店', '優質量身打造'].forEach(function (s) {
    assert.deepStrictEqual(found({ tips: [s] }), [], s);
  });
  assert.deepStrictEqual(found({ tips: ['花蓮車站台灣好行在第一站台上車', '機場值機櫃台', '出租車很好叫', '看視頻', '質量很好', '自助遊攻略'] }).sort(),
    ['值機', '出租車', '站台', '自助遊', '視頻', '質量']);
});

test('對照表成對、簡體那邊不重複', function () {
  assert.strictEqual(w.PAIRS.length % 2, 0);
  var seen = {};
  for (var i = 0; i < w.PAIRS.length; i += 2) {
    assert.notStrictEqual(w.PAIRS[i], w.PAIRS[i + 1]);
    assert.ok(!seen[w.PAIRS[i]], '重複：' + w.PAIRS[i]);
    seen[w.PAIRS[i]] = true;
  }
});
