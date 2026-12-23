// s556 (YJ 2026-12-23 "전부 진행해"): 설정 [길동무 친구들 이야기 · 유튜브에서 보기] 줄 — 주소를 열 줄 아는 새 앱(yt:1)만
const fs = require('fs'), path = require('path');
const R = p => path.join(__dirname, '..', p);
const sc = fs.readFileSync(R('native/shell/ShellCore.java'), 'utf8');
const S = require('../engine/settings.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const withYt = JSON.stringify(S.settingsScreen({ cap: 9 }, { yt: 1 })), without = JSON.stringify(S.settingsScreen({ cap: 9 }, {}));
ok(withYt.indexOf('"a":"open"') > 0 && withYt.indexOf('https://www.youtube.com/@GilDongMu_Official') > 0, '새 앱(yt:1)에는 유튜브 줄이 있다');
ok(without.indexOf('youtube.com') < 0, '옛 앱(yt 없음)에는 줄이 없다');
ok(/b\.append\(",\\"yt\\":1"\);/.test(sc), '앱이 yt:1 사실을 보낸다');
ok(/S_SETTINGS\.equals\(screen\)\) return "open"\.equals\(a\) \? linkEffect\(url\) : routeSettings/.test(sc), '설정에서 open 은 https 주소만 연다(linkEffect)');
const C = null;
console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
