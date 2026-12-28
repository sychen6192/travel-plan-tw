// 出發前待辦的日期計算。只跑在 Node（build 時）；渲染歸 render.js。

var addDays = require('./parse.js').addDays;

// startDateISO: 'YYYY-MM-DD'；items: [{item, leadDays, opens}]
// 回傳依 deadline 升冪的 [{item, leadDays, opens, deadline}]。
// opens 是「這天才開放」（高鐵早鳥開賣），沒寫就是「這天以前要辦完」——兩者講反了會害人撲空。
function computeReminders(startDateISO, items) {
  return (items || [])
    .map(function (it) {
      return { item: it.item, leadDays: it.leadDays, opens: !!it.opens, deadline: addDays(startDateISO, -it.leadDays) };
    })
    .filter(function (r) { return r.item && r.deadline; })
    .sort(function (a, b) {
      return a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0;
    });
}

module.exports = { computeReminders: computeReminders };
