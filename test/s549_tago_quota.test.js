// s549 (YJ 2026-12-22 "모두 진행해줘" — 고속버스 TAGO 실패 증가): 실패 이유를 나눠 세고, 하루 사용량 초과면 그 열쇠를 자정(KST)까지 쉰다.
const fs = require('fs'), path = require('path');
const w = fs.readFileSync(path.join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const grab = name => { const i = w.indexOf('function ' + name + '('); const j = w.indexOf('\n}\n', i); return w.slice(i, j + 2); };
const ctx = {}; new Function('ctx', grab('tagoWhyClass') + grab('tagoMidnightKST') + 'ctx.c = tagoWhyClass; ctx.m = tagoMidnightKST;')(ctx);
ok(ctx.c('LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR / x') === 'quota' && ctx.c('SERVICE ERROR / SERVICE_KEY_IS_NOT_REGISTERED_ERROR') === 'key' && ctx.c('JSON \\uC544\\uB2D8: <html>') === 'nojson' && ctx.c('body \\uC5C6\\uC74C / 03 NODATA') === 'nobody' && ctx.c('') === 'other', '실패 이유 나누기');
const mn = ctx.m(), kst = new Date(mn + 9 * 3600e3);
ok(mn > Date.now() && mn - Date.now() <= 864e5 && kst.getUTCHours() === 0 && kst.getUTCMinutes() === 0, '다음 자정(KST)');
ok(/TAGO_BAD\[_svc \+ "\|" \+ a\.via\] = __why === "quota" \? tagoMidnightKST\(\) : Date\.now\(\);/.test(w), '사용량 초과면 자정까지 표시');
ok(/bad\.filter\(function\(a\) \{\n\s*return !\(TAGO_BAD\[_svc \+ "\|" \+ a\.via\] > now0\);/.test(w), '자정까지 쉬는 열쇠는 부르지 않는다(다른 실패는 예전처럼 맨 뒤에서 한 번 더)');
ok(/usageAdd\("ld\." \+ _svc \+ "\.why\." \+ __why\);/.test(w) && /tagoDiag\(env, _svc, a\.via, __wt\);/.test(w) && /INSERT INTO bw_diag \(ts, k, v\) VALUES \(\?, \?, \?\)"\)\.bind\(n, "ld\.err"/.test(w), '이유별 숫자 · 1분에 1건 진단 기록(열쇠는 남기지 않는다)');
console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
