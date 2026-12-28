// 出發前待辦的日期計算。只跑在 Node（build 時）；渲染歸 render.js。

var parse = require('./parse.js');

// startDateISO: 'YYYY-MM-DD'；items: [{item, leadDays, date, opens}]
// 從 date 那天往前數 leadDays 天，沒寫 date 就從出發日數。回程票和場次票的開賣日要從用的那天算，才不會早好幾天。
// 回傳依 deadline 升冪的 [{item, opens, deadline, before}]，before 是出發前幾天（旅途中才要做的是負數）。
// opens 是「這天才開放」（高鐵早鳥開賣），沒寫就是「這天以前要辦完」——兩者講反了會害人撲空。
function computeReminders(startDateISO, items) {
  return (items || [])
    .map(function (it) {
      var deadline = parse.addDays(it.date || startDateISO, -it.leadDays);
      return { item: it.item, opens: !!it.opens, deadline: deadline, before: parse.daysBetween(deadline, startDateISO) };
    })
    .filter(function (r) { return r.item && r.deadline; })
    .sort(function (a, b) {
      return a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0;
    });
}

module.exports = { computeReminders: computeReminders };
