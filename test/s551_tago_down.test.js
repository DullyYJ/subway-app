// s551 (YJ 2026-12-23 "그렇게 진행해주고 시외버스 원인도 구체적으로 확신해"): 공공데이터포털 522(연결 시간초과) 차단기.
//   한 서비스가 "error code: 52x" 를 한 번 돌려주면 그 서비스는 2분 동안 부르지 않고 바로 빈 결과(err "down") — 부르는 쪽은 원래처럼 캐시로.
const fs = require('fs'), path = require('path');
const w = fs.readFileSync(path.join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const grab = name => { const i = w.indexOf('function ' + name + '('); if (i < 0) return ''; const j = w.indexOf('\n}\n', i); return (w.slice(i - 6, i) === 'async ' ? 'async ' : '') + w.slice(i, j + 2); };
ok(/var TAGO_DOWN_MS = 12e4;/.test(w), '차단 시간 2분');
const src = 'var __name = function(f){return f;}; var TAGO_BAD = {}, TAGO_RR = 0, TAGO_ANY_HEDGE_MS = 30, TAGO_DOWN = {}, TAGO_DOWN_MS = 12e4; var CALLS = []; var USE = {};' +
  'function usageAdd(k){USE[k]=(USE[k]||0)+1;} function usageFlush(){} function tagoDiag(){}' +
  'var MODE = {r: "522"}; function tagoAttempts(env){ return ["env-key","env-key2","binding"].map(function(v){ return {via: v, run: async function(u){ CALLS.push(v + " " + u); var t = MODE.r === "522" ? "error code: 522\\n" : MODE.r === "quota" ? JSON.stringify({OpenAPI_ServiceResponse:{cmmMsgHeader:{errMsg:"LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR"}}}) : JSON.stringify({response:{header:{resultCode:"00"},body:{items:{item:[{a:1}]}}}}); return {text: async function(){ return t; }}; }}; }); }' +
  ['tagoParse', 'tagoWhyClass', 'tagoMidnightKST', 'tagoDownUntil', 'tagoIs52x', 'tagoFetchAny'].map(grab).join('\n') +
  'return {f: tagoFetchAny, D: TAGO_DOWN, C: CALLS, U: USE, M: MODE, down: tagoDownUntil, is: tagoIs52x};';
const T = new Function(src)();
(async () => {
  ok(T.is('JSON 아님: error code: 522\n') && T.is('error code: 524') && !T.is('error code: 404') && !T.is(''), '52x 알아보기');
  const S = 'https://apis.data.go.kr/1613000/SuburbsBusInfo/GetStrtpntAlocFndSuberbsBusInfo?x=1';
  const E = 'https://apis.data.go.kr/1613000/ExpBusInfo/GetStrtpntAlocFndExpbusInfo?x=1';
  let r = await T.f({}, S);
  ok(r.items === null && T.down('SuburbsBusInfo') > Date.now() + 110e3, '522 한 번이면 그 서비스 2분 차단');
  ok(T.C.length === 1, '차단되면 남은 열쇠(env-key2 · binding)는 더 부르지 않는다 (불린 수 ' + T.C.length + ')');
  ok(T.U['ld.SuburbsBusInfo.down'] === 1, '차단 시작 숫자');
  const n0 = T.C.length; r = await T.f({}, S);
  ok(r.items === null && r.err === 'down' && T.C.length === n0 && T.U['ld.SuburbsBusInfo.down.skip'] === 1, '차단 중에는 부르지 않고 바로 빈 결과');
  T.M.r = 'ok'; r = await T.f({}, E);
  ok(r.items && r.items.length === 1 && r.via, '다른 서비스(고속버스)는 그대로 부른다');
  T.D.SuburbsBusInfo = Date.now() - 1; r = await T.f({}, S);
  ok(r.items && r.items.length === 1, '2분 지나면 다시 부른다');
  T.M.r = 'quota'; const n1 = T.C.length; r = await T.f({}, 'https://apis.data.go.kr/1613000/TrainInfo/x?y=1');
  ok(r.items === null && !T.down('TrainInfo') && T.C.length - n1 === 3, '522 가 아닌 실패는 예전처럼 다른 열쇠로 이어서 (차단 안 함)');
  // 새벽 노선쌍 채우기: 차단 중이면 KV 에 '모름' 으로 굳히지 않고 커서를 되돌린다
  ok(/var svcNm = mode === "expbus" \? "ExpBusInfo" : "SuburbsBusInfo";\n\s*if \(tagoDownUntil\(svcNm\)\) return \{ idx, dep: dep\.nm, down: true \};/.test(w), '노선쌍 채우기: 차단 중이면 시작하지 않음');
  ok(/if \(unknown\.length && tagoDownUntil\(svcNm\)\) return \{ idx, dep: dep\.nm, down: true,[^\n]*\n\s*await env\.ROWS_KV\.put\("ldp:"/.test(w), '노선쌍 채우기: 도중에 차단되면 저장하지 않음(다음에 다시)');
  ok(/if \(r && r\.down\) \{\n\s*cur = \(cur - 1 \+ order\.length\) % order\.length;\n\s*break;/.test(w), '크론 커서 되돌리기');
  ok(/TAGO_BAD\[_svc \+ "\|" \+ a\.via\] = __why === "quota" \? tagoMidnightKST\(\) : Date\.now\(\);/.test(w), '기존 열쇠별 쉬기(s549) 그대로');
  console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
})();
