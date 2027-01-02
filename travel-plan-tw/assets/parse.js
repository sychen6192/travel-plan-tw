// 中文時間、公休、時長字串的解析器。純函式、只跑在 Node，ics／render／validate 共用這一份。
// 原則：看得懂才回結果，看不懂就回空。下游拿這些結果擋行程，寧可漏報也不誤殺。

var DAY_IDX = { '日': 0, '天': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6 };
var DAY_NAME = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

// —— 日期（一律用 UTC 運算，避免本地時區造成前後偏一天） ——

function toUTC(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso == null ? '' : iso));
  if (!m) return null;
  var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  // Date 會把 2/30 進位成 3/2，要反查才知道日期存不存在
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
}

function isISODate(iso) { return toUTC(iso) !== null; }

function addDays(iso, n) {
  var d = toUTC(iso);
  if (!d || !isFinite(n)) return null;
  d.setUTCDate(d.getUTCDate() + n);
  return isNaN(d) ? null : d.toISOString().slice(0, 10); // 天數大到超出日期範圍
}

// 從 a 到 b 幾天，b 比較早就是負數；日期壞掉回 null
function daysBetween(a, b) {
  var x = toUTC(a), y = toUTC(b);
  return x && y ? Math.round((y - x) / 86400000) : null;
}

function weekdayIndex(iso) {
  var d = toUTC(iso);
  return d ? d.getUTCDay() : null;
}

// —— 時間 ——

// 全形轉半形、連接號統一成 –、「下午 5 點半」轉成 17:30
function normalize(str) {
  return String(str == null ? '' : str)
    .replace(/[\uFF10-\uFF19]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/：/g, ':')
    .replace(/[~〜～\-‐‑‒–—―─−－]/g, '–')
    .replace(/(\d{1,2})\s*點半/g, '$1:30')
    .replace(/(\d{1,2})\s*點\s*(\d{1,2})\s*分/g, function (_, h, m) { return h + ':' + ('0' + m).slice(-2); })
    .replace(/(\d{1,2})\s*點(?!\s*\d)/g, '$1:00')
    .replace(/(上午|早上|清晨|凌晨|中午|下午|傍晚|晚上|晚間)\s*(\d{1,2}):(\d{2})((?:[\s、，,\/和及–至到]*\d{1,2}:\d{2})*)/g, function (_, w, h, m, more) {
      var from = /晚/.test(w) && +h === 12 ? 24 : to24(+h, /下午|傍晚|晚/.test(w) ? 'pm' : w === '中午' && +h < 11 ? 'pm' : w === '中午' ? '' : 'am');
      var last = +(from + m);
      // 「下午 5:00–9:00」後面那個也是下午；「晚上 10:00–2:00」加了十二小時還是比較早，那是隔天
      return from + ':' + m + more.replace(/(\d{1,2}):(\d{2})/g, function (_, h, m) {
        if (+h <= 12 && +(h + m) <= last && +(h + m) + 1200 > last) h = +h + 12;
        last = +(h + m);
        return h + ':' + m;
      });
    })
    .replace(/(?:(\d{1,2}):(\d{2})(\s*[–至到]\s*))?(\d{1,2}):(\d{2})\s*(am|pm)/gi, function (_, h, m, to, h2, m2, ap) {
      var end = to24(+h2, ap.toLowerCase());
      // 「5:30–9:30 PM」兩個都是下午；「11:30–2:00 PM」前面那個加了十二小時就比結束晚，是上午
      var late = to && /pm/i.test(ap) && +h < 12 && +(h + m) + 1200 < +(end + m2);
      return (to ? (late ? +h + 12 : h) + ':' + m + to : '') + end + ':' + m2;
    })
    .replace(/翌日?|隔[天日]|次日/g, '');
}

function to24(h, half) {
  if (half === 'pm') return h < 12 ? h + 12 : h;
  if (half === 'am') return h === 12 ? 0 : h;
  return h;
}

function minutes(h, m) {
  return +h <= 29 && +m < 60 ? +h * 60 + +m : null; // 29:59 為止：日本店家會寫 26:00 表示隔天兩點
}

function clock(min) {
  return ('0' + Math.floor(min / 60) % 24).slice(-2) + ':' + ('0' + min % 60).slice(-2);
}

// 「08:30–21:30」「05:00–12:30、17:00–22:30」→ [[分,分],…]；跨夜（22:00–02:00）自動 +24h
function parseTimeRanges(str) {
  var out = [], m, re = /(\d{1,2}):(\d{2})\s*[–至到]\s*(\d{1,2}):(\d{2})/g, s = normalize(str);
  while ((m = re.exec(s))) {
    var a = minutes(m[1], m[2]), b = minutes(m[3], m[4]);
    if (a === null || b === null) continue;
    out.push([a, b <= a ? b + 1440 : b]);
  }
  return out;
}

// 字串裡第一個時間點（分鐘），沒有就 null
function parseStart(str) {
  var m = /(\d{1,2}):(\d{2})/.exec(normalize(str));
  return m ? minutes(m[1], m[2]) : null;
}

// 行程點的時間區段：沒寫結束就抓一小時
function parseRange(str) {
  var r = parseTimeRanges(str)[0];
  if (r) return r;
  var a = parseStart(str);
  return a === null ? null : [a, a + 60];
}

// 「兩」「十二」「二十」→ 2、12、20
var ZH_DIGIT = { '一': 1, '二': 2, '兩': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };

function zhNumber(s) {
  var m = /^(?:([一二三四五六七八九])?(十))?([一二兩三四五六七八九])?$/.exec(s);
  return m && s ? (m[2] ? (ZH_DIGIT[m[1]] || 1) * 10 : 0) + (ZH_DIGIT[m[3]] || 0) : null;
}

// 「約 1 小時 20 分」「40–50 分鐘」「半小時」→ 分鐘。區間預設取下限，longest 為真取上限——
// 判斷「來不來得及」用短的、「走不走得到」用長的，兩邊都站在寬鬆那側。
function parseDurationMinutes(str, longest) {
  var s = normalize(str).replace(/[一二兩三四五六七八九十]+(?=\s*個?半?個?(?:小時|鐘頭|分(?:鐘|$)))/g, zhNumber).replace(/半個?小時/, function (x, i, all) {
    return /\d\s*個?\s*$/.test(all.slice(0, i)) ? x : '30 分';
  });
  // 「50 分鐘–1 小時」兩頭各有單位，是一段範圍，不能加起來
  var ends = /^(.*?(?:小時半?|鐘頭|分鐘?))\s*[–至到]\s*(約?\s*\d.*(?:小時|鐘頭|分).*)$/.exec(s);
  if (ends) return parseDurationMinutes(ends[longest ? 2 : 1], longest);
  var h = /(\d+(?:\.\d+)?)(?:\s*–\s*(\d+(?:\.\d+)?))?\s*(個半)?個?\s*(?:小時|鐘頭)(半)?/.exec(s);
  var m = /(\d+)(?:\s*–\s*(\d+))?\s*分/.exec(s);
  if (!h && !m) return null;
  function pick(x) { return +(longest && x[2] || x[1]); }
  return Math.round((h ? pick(h) * 60 + (h[3] || h[4] ? 30 : 0) : 0) + (m ? pick(m) : 0));
}

// 餐別 → 大致用餐時段（分鐘）。認不得回 null
var MEALS = [[/早午餐/, 540, 840], [/早餐|早點/, 300, 660], [/午餐|中餐|中午/, 660, 870],
  [/下午茶|點心/, 810, 1080], [/晚餐|晚飯/, 1020, 1260], [/宵夜|消夜/, 1260, 1620]];

function mealWindow(meal) {
  var hit = MEALS.filter(function (m) { return m[0].test(String(meal || '')); })[0];
  return hit ? [hit[1], hit[2]] : null;
}

// 上一件事過了晚上八點才結束，下一件寫 00:30，是隔天凌晨不是倒退
function afterMidnight(range, before) {
  return range && range[0] < 300 && before >= 1200 ? [range[0] + 1440, range[1] + 1440] : range;
}

// 一天裡每個行程點的時段，沒寫時間的是 null
function dayRanges(slots) {
  var last = 0;
  return slots.map(function (s) {
    var r = afterMidnight(parseRange(s.time), last);
    if (r) last = r[1];
    return r;
  });
}

function mealRange(m) {
  var win = mealWindow(m.meal);
  return afterMidnight(parseRange(m.time), win ? win[0] : 0);
}

// —— 公休與營業日 ——

var DAY = '[一二三四五六日天]';
var DAYSET_SRC = '每?週' + DAY + '(?:(?:\\s*(?:[、及和與]|[–至到])\\s*)?(?:每?週)?' + DAY + ')*|平日|週末|例?假日|每[日天]';
var TIME_SRC = '\\d{1,2}:\\d{2}\\s*[–至到]\\s*\\d{1,2}:\\d{2}';
var CLOSE_SRC = '公休|店休|休館|休市|休園|休息|定休|固定休|閉[館園](?!前)|不營業|未營業|沒營業|不開放|沒開|休(?![閒旅憩])';
var ALWAYS_SRC = '全天候?(?!\\s*供)|24\\s*(?:小時|h)(?!\\s*[前內以客電])|隨時(?:可(?!能)|都|開放)';
// 語意比「每週整天」窄的限定詞（每月第幾個、某幾個月、只休晚上、17:00 後休）：機械展開必誤殺，整段跳過
var NARROW = /第\s*[一二三四五1-5]|最後|隔週|單週|雙週|每月|不定|不固定|旺季|淡季|暑假|寒假|\d\s*月|[一二三四五六七八九十]月|早上|上午|中午|午[間休餐]|下午|傍晚|晚[上間餐]|\d:\d{2}\s*以?[前後]|[遇逢]〔假〕.*週/;
// 後面接著時間的「午餐」「晚上」只是在說哪一段，那幾天還是有開：「週二至週日 午餐 11:30–14:00」
var PART_OF_DAY = /早上|上午|中午|午[間休餐]|下午|傍晚|晚[上間餐]/g;

function expandDays(token) {
  if (token === '平日') return [1, 2, 3, 4, 5];
  if (/週末|假日/.test(token)) return [6, 0];
  if (/^每[日天]$/.test(token)) return [0, 1, 2, 3, 4, 5, 6];
  var out = [], prev = null, range = false;
  function add(d) { if (out.indexOf(d) === -1) out.push(d); }
  for (var i = 0; i < token.length; i++) {
    var c = token[i];
    if (/[–至到]/.test(c)) { range = true; continue; }
    if (DAY_IDX[c] === undefined) continue;
    var d = DAY_IDX[c];
    if (range && prev !== null) for (var k = prev; k !== d;) { k = (k + 1) % 7; add(k); }
    else add(d);
    prev = d;
    range = false;
  }
  return out;
}

// 「週一/週二公休」「週一，週二休」：一天一天列出來、後面接著「休」或就結束了，中間的符號是「和」。
// 「週一至週五，週六日休」前面是一段範圍，講的是營業日，不能併進來
var DAY_LIST = new RegExp('(^|[^、–至到及和與，,一二三四五六日天\\s]\\s*[，,]?\\s*)(週' + DAY + '(?:\\s*[/／|｜，,]\\s*(?:每?週)?' + DAY + ')+)(?=\\s*(?:' + CLOSE_SRC + '|$))', 'g');
// 「週日、國定假日公休」：假日也休，不是例外（〔假〕是 parseClauses 換上去的）
var HOLIDAY_OFF = new RegExp('(?:^|[^遇逢到])〔假〕(?:\\s*[、及和與]\\s*(?:' + DAYSET_SRC + '))*\\s*[均皆都也]?\\s*(?:' + CLOSE_SRC + ')', 'g');
// 某段期間照開：「7、8 月無休」「寒暑假照常開放」「7/1–8/31 無休」（斜線切開後剩「31 無休」）
var EXCEPT = /(?:[月季假]|期間|春節|過年).*(?:[無不]\S{0,2}休|除外|照[常開]|營業|開放(?![預訂購售]))|\d\s*日?\s*(?:[無不]\S{0,2}休|除外|照[常開])/;
// 白天照舊、多開一段的講法：「週五、六夜間開放 18:30–21:00」
var EXTRA = /夜間|晚[上間場]|延長|延後|加[開場演]|另[外有]/;
// 某段期間開得比較晚：「7–8 月延長至 18:00」
var LATER = /(?:延長|延後|[月季假])\D*[至到]\s*(\d{1,2}):(\d{2})/;

// 「最後入館 17:30」「售票到 21:00」「17:30 停止入園」：過了就進不去。前面還有別的字的（「二樓食堂最後點餐 20:00」）講的不是這裡
var ENTER = '(?:入[館園場內]|進[館園場]|售票|購票|點餐)';
var DAY_OR_TIME = new RegExp(TIME_SRC + '|' + DAYSET_SRC, 'g');
var LAST_ENTRY = new RegExp('^[\\s、]*((?:最[後晚終]' + ENTER + '(?:時間)?|' + ENTER + '(?:時間)?\\s*[到至])\\s*[:到至為是]?\\s*(\\d{1,2}):(\\d{2})'
  + '|(\\d{1,2}):(\\d{2})\\s*(?:以?後)?\\s*(?:停止|截止|最[後晚終])' + ENTER + ')');

// 中場休息那一段只准有這些字。「館內餐廳 14:00–17:00 休息」休的是別的地方
var REST_ONLY = /^(?:[\s、\d:–至到]|營業|開放|每?週|平日|週末|例?假日|每[日天]|[一二三四五六日天]|中場|中間|[中下]午|午間?|休息?|時間|為|是|[半兩個]|小時|分鐘)*$/;

// 「中場休息」「午休」「下午休息」講的是一天裡的哪一段，不是哪一天
var PAUSE_SRC = '(?:[為是]\\s*)?(?:中場|中間|[中下]午|午間?)?';
// 後面接著寫的時間就是在休息：「午休時間 12:00–13:30」「中午休息一小時–12:00–13:00」
var REST_AT = /(?:休息時間|[中午間場]休息?(?:時間)?)(?:\s*[\d.一二兩半]+\s*個?半?(?:小時|分鐘))?[\s:–]*$/;
var BEFORE_PAUSE = new RegExp('^' + PAUSE_SRC + '$'), PAUSE = new RegExp('^[\\s、]*' + PAUSE_SRC.slice(0, -1) + '\\s*休息?(?:時間)?[\\s、:]*$');

// 把一整句營業描述切成一段一段：{days, ranges, closed, only, open, always, extra, narrow, partial, until, rests, entry}。
// 逗號、句號、括號是硬切點；同一段裡出現新的星期組合、而前一組已經講完（後面接過時間或「休」）也切開，
// 這樣「週一至週五 09:00–17:00 週六日休」才不會把平日一起算成公休。
function parseClauses(str) {
  var s = normalize(str)
    .replace(/周(?=[一二三四五六日天末])/g, '週')
    .replace(/(?:星期|禮拜)(?=[一二三四五六日天])/g, '週')
    .replace(DAY_LIST, function (_, head, days) { return head + days.replace(/[/／|｜，,]/g, '、'); })
    .replace(/非例?假日/g, '平日')
    .replace(/[遇逢]到?例?假日/g, '遇〔假〕')
    .replace(/(?:國定|連續)假日|連假/g, '〔假〕')
    .replace(new RegExp('([中午間場]休息?(?:時間)?)\\s*[(（]\\s*(' + TIME_SRC + ')\\s*[)）]', 'g'), '$1 $2') // 「中午休息（12:00–13:00）」
    // 「每週一（遇國定假日除外）休館」夾在中間的括號拆掉，星期和「休」才連得起來
    .replace(new RegExp('[(（]([^()（）]*〔假〕[^()（）]*)[)）](?=\\s*(?:' + CLOSE_SRC + '))', 'g'), '$1');
  var tokenRe = new RegExp('(' + TIME_SRC + ')|(' + DAYSET_SRC + ')|(無\\S{0,2}休|不休|沒有?公休)|(' + CLOSE_SRC + ')|(' + ALWAYS_SRC + ')|(營業|開放|開市)', 'gi');
  var out = [], said = null, lo = Infinity, hi = -Infinity; // said：上一段時間講的是哪幾天。lo、hi：到目前為止最早幾點開、最晚幾點關
  out.holiday = s.replace(HOLIDAY_OFF, '').indexOf('〔假〕') !== -1;
  s.split(/[，,；;。\n\/／|｜()（）【】]/).forEach(function (piece) {
    var cur = null, last = 0, m;
    function open(at) {
      cur = { days: null, ranges: [], closed: false, only: false, open: false, always: false, narrow: false, rests: [], from: at };
      out.push(cur);
    }
    function close(at) {
      if (!cur) return;
      var words = piece.slice(cur.from, at);
      var later = LATER.exec(words), entry = LAST_ENTRY.exec(words.replace(DAY_OR_TIME, ''));
      cur.narrow = NARROW.test(cur.ranges.length && !cur.closed ? words.replace(PART_OF_DAY, '') : words);
      cur.extra = EXTRA.test(words);
      cur.until = later && !cur.days && !cur.ranges.length ? minutes(later[1], later[2]) : null;
      cur.entry = entry && { at: minutes(entry[2] || entry[4], entry[3] || entry[5]), text: entry[1] };
      cur.partial = !cur.ranges.length && !cur.rests.length && !entry && /\d:\d{2}/.test(words); // 「週五、六至 20:00」只講了一頭
      // 公休有期間的例外，或只有「部分店家」休，都說不準
      if (cur.closed ? /多半|大多|多數|部[分份]|有[些的]|少數/.test(words) : !/\d:\d/.test(words) && EXCEPT.test(words.replace(/〔假〕/g, ''))) out.unsure = true;
      if ((cur.rests.length || (entry && !cur.ranges.length)) && !cur.days) cur.days = said;
      cur.pause = PAUSE.test(words);
      if (!REST_ONLY.test(words)) {
        cur.ranges = cur.ranges.concat(cur.rests.filter(function (r) { return apart(r, cur.ranges); }));
        cur.rests = [];
      }
      if (!cur.ranges.length || cur.closed) return;
      // 「週二至週日 11:30–14:00，17:30–21:00」第二段時間講的還是那幾天；「其他日 11:00–21:00」才是別天
      if (!cur.days && !/其[他餘]|平[時常]/.test(words)) cur.days = said;
      said = cur.days;
    }
    function split() { close(last); open(last); }
    // 「11:30–21:00（14:00–17:30 中場休息）」休的是前面那段。「09:00–17:00 中午休息」「11:30–14:00 中場休息 17:30–21:00」不是，前面講的是有開的時間
    function resting(between, r) { return !between || (BEFORE_PAUSE.test(between) && lo < r[0] && r[1] < hi); }
    open(0);
    tokenRe.lastIndex = 0;
    while ((m = tokenRe.exec(piece))) {
      var before = piece.slice(0, m.index), after = piece.slice(tokenRe.lastIndex);
      if (m[2]) {
        // 從上一個 token 結尾切，「每月最後一個」這種寫在星期前面的限定詞才會留在它修飾的那段
        if (cur.ranges.length || cur.rests.length || (cur.days && (cur.closed || cur.open))) split();
        cur.days = (cur.days || []).concat(expandDays(m[2]));
        if (/[只僅限](?:有|在|於)?(?:開放|開|營業)?\s*$/.test(before)) {
          cur.only = true;
          if (/假日/.test(m[2])) out.holiday = true; // 「只開假日」碰到連假，平日也會開
        }
      } else if (m[1] && cur.closed && REST_AT.test(before)) { // 「平日中場休息 14:00–17:00」：只休那段
        cur.closed = false;
        cur.rests = cur.rests.concat(parseTimeRanges(m[1]));
      } else if (m[1]) {
        // 「週二公休 11:00–20:00」後面講的是其他天，「中場休息 晚餐 17:30–21:00」後面又開了
        if (cur.closed && (cur.days || PAUSE.test(piece.slice(cur.from, last)))) split();
        parseTimeRanges(m[1]).forEach(function (r) {
          cur.ranges.push(r);
          lo = Math.min(lo, r[0]);
          hi = Math.max(hi, r[1]);
        });
      } else if (m[3]) out.never = true;
      else if (m[4] && cur.ranges.length && resting(piece.slice(last, m.index).trim(), cur.ranges[cur.ranges.length - 1])
        && !/^[公店定固]/.test(m[4]) && !/^(?:日|\s*:|週|平日|假日)/.test(after)) { // 「12:00–13:00 休息」：只休那段
        cur.rests.push(cur.ranges.pop());
      } else if (m[4]) {
        if (cur.ranges.length) split(); // 「09:00–17:00、除夕休」「10:00–18:00 公休：週一」：休的是另外講的那天
        cur.closed = true;
      } else if (m[5]) cur.always = cur.open = true;
      else if (m[6]) cur.open = true;
      last = tokenRe.lastIndex;
    }
    close(piece.length);
  });
  return out;
}

function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

// 「週二休」→ {closed:[2]}；「只開週四、六、日」→ {open:[4,6,0]}；
// 「週三至週日 11:00–20:00」→ {listed:[…]}（沒明說其他天休，只夠給提醒）；
// 遇國定假日不一樣的 → 多帶 holidayException；寒暑假照開、只有部分店家休的 → 多帶 unsure；
// 看不懂（「除夕休」「不定休」）回 null。
function parseWeekdaySpec(str) {
  if (!str) return null;
  var clauses = parseClauses(str), closed = [], only = [], listed = [];
  clauses.forEach(function (c) {
    if (!c.days || c.narrow) return;
    if (c.closed) closed = closed.concat(c.days);
    else if (c.only) only = only.concat(c.days);
    else if (c.ranges.length || c.open || c.partial) listed = listed.concat(c.days);
  });
  if (closed.length || only.length) {
    var out = closed.length ? { closed: uniq(closed) } : { open: uniq(only) };
    if (clauses.holiday) out.holidayException = true;
    if (clauses.unsure) out.unsure = true;
    return out;
  }
  if (clauses.never) return null; // 明說「無公休」
  listed = uniq(listed);
  var general = clauses.some(function (c) { return !c.days && c.ranges.length && !c.closed; });
  return listed.length && listed.length < 7 && !general ? { listed: listed } : null;
}

// 有沒有交代哪幾天開：公休、無休、每日、平日、星期幾、全天開放都算。只寫「11:00–20:00」看不出是查過沒有公休，還是忘了查
function saysWhichDays(str) {
  var clauses = parseClauses(str);
  return clauses.never || /全天|全年|年中|24\s*(?:小時|h)|隨時/i.test(normalize(str))
    || clauses.some(function (c) { return c.days || (c.closed && !c.ranges.length && !c.pause); });
}

// 跟其他時段完全分開。「11:30–14:00 中場休息 17:30–21:00」休的是中間，寫在「休息」旁邊的那一段是有開的
function apart(r, ranges) {
  return ranges.length > 0 && (ranges.every(function (o) { return r[1] < o[0]; }) || ranges.every(function (o) { return o[1] < r[0]; }));
}

// 扣掉中場休息：11:00–21:00 扣掉 14:00–17:00，剩 11:00–14:00 和 17:00–21:00
function cut(ranges, rest) {
  return ranges.reduce(function (out, r) {
    return out.concat(r[0] < rest[0] && rest[1] < r[1] ? [[r[0], rest[0]], [rest[1], r[1]]] : [r]);
  }, []);
}

// 某個星期幾適用的營業時段。有指定那天的寫法就用它，否則用不分日子的；都沒有、或那天另有規定但沒講完整，回 []。
// 「全天可參拜，授與所 09:00–16:30」寫的是櫃台的時間，人隨時進得去，也回 []
function hoursOn(str, weekday) {
  var specific = [], general = [], extra = [], rests = [], until = null, unsure = false;
  parseClauses(str).forEach(function (c) {
    if (c.closed || (c.days && c.days.indexOf(weekday) === -1)) return;
    rests = rests.concat(c.rests);
    if (c.always || (c.days && c.partial)) unsure = true;
    until = c.until || until;
    if (!c.days) general = general.concat(c.ranges);
    else if (c.extra) extra = extra.concat(c.ranges);
    else specific = specific.concat(c.ranges);
  });
  if (unsure) return [];
  var out = specific.length ? specific : general, last = out[out.length - 1];
  if (last && until > last[1]) out = out.concat([[last[0], until]]); // 那天是不是旺季不一定看得出來，兩種都算有開
  out = out.concat(extra);
  return rests.reduce(function (list, r) { return apart(r, out) ? list.concat([r]) : cut(list, r); }, out);
}

// 某個星期幾最晚幾點要到：[{at: 1050, text: '最後入館 17:30'}]。一天開兩段的會有兩個
function lastEntriesOn(str, weekday) {
  return parseClauses(str).filter(function (c) {
    return c.entry && c.entry.at !== null && (!c.days || c.days.indexOf(weekday) !== -1);
  }).map(function (c) { return c.entry; });
}

module.exports = {
  DAY_NAME: DAY_NAME,
  isISODate: isISODate,
  addDays: addDays,
  daysBetween: daysBetween,
  weekdayIndex: weekdayIndex,
  normalize: normalize,
  clock: clock,
  parseTimeRanges: parseTimeRanges,
  parseStart: parseStart,
  parseRange: parseRange,
  zhNumber: zhNumber,
  parseDurationMinutes: parseDurationMinutes,
  mealWindow: mealWindow,
  dayRanges: dayRanges,
  mealRange: mealRange,
  parseWeekdaySpec: parseWeekdaySpec,
  saysWhichDays: saysWhichDays,
  hoursOn: hoursOn,
  lastEntriesOn: lastEntriesOn,
};
