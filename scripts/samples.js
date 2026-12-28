// 重新產生 samples/*.html。範例是使用者第一眼看到的成品，要跟樣板、引擎同步；CI 會檢查有沒有忘記跑。
var fs = require('fs');
var path = require('path');
var build = require('../travel-plan-tw/assets/build.js');
var validate = require('../travel-plan-tw/assets/validate.js');

var DIR = path.join(__dirname, '..', 'samples');

function samples() {
  return fs.readdirSync(DIR).filter(function (f) { return /\.trip\.json$/.test(f); }).map(function (f) {
    var trip = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
    return { name: f, out: path.join(DIR, f.replace(/\.trip\.json$/, '.html')), trip: trip, html: build.buildPage(trip) };
  });
}

module.exports = samples;

if (require.main === module) {
  samples().forEach(function (s) {
    if (validate.report(validate.validateTrip(s.trip))) { process.exitCode = 1; return; }
    fs.writeFileSync(s.out, s.html);
    console.log('✓ ' + path.relative(process.cwd(), s.out));
  });
}
