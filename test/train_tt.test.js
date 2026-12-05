// s488 열차별 시각표(KRIC) — 9호선 급행·일반을 실제 열차로 골라 대기 · 역마다 시각 · 하차 시각을 정확히 (engine/train-tt.js + next-train-worker.js)
// 자료: test/fixtures/kric_s9_window.json = D1 kric_tt 9호선 김포공항~여의도 상선 일부(평일 05:55~06:35 · 토일 10:00~10:30, 11/16 개정 시각표)
// 실행: node test/train_tt.test.js
const path = require('path'), fs = require('fs');
const T = require('../engine/train-tt.js');
const W = require('./helpers/nt_load')();
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'kric_s9_window.json'), 'utf8'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const S = (hms) => { const p = hms.split(':').map(Number); return p[0] * 3600 + p[1] * 60 + (p[2] || 0); };
const hm = (s) => { s = ((s % 86400) + 86400) % 86400; return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const N = ['김포공항', '공항시장', '신방화', '마곡나루', '양천향교', '가양', '증미', '등촌', '염창', '신목동', '선유도', '당산', '국회의사당', '여의도'];
const N2 = N.slice(4);                         // 양천향교(일반만 서는 역) → 여의도

// 1) 한 줄 읽기 — 지나감 · 자정 넘김 · 이름 맞추기
const pr = T.ttxParse('0903', 'E9552,,101000,0902,938\nC9060,100525,100550,0901,938\nE9110,,055800,0903,938\nC9250,235930,000000,0901,0925\nC9251,001030,,0901,0903');
ok(pr.length === 5, '다섯 줄');
ok(pr[0].stop === false && pr[0].x === true, '도착이 비었고 출발역이 아니면 지나감(주말 급행)');
ok(pr[1].stop === true && pr[1].a === S('10:05:25') && pr[1].d === S('10:05:50'), '일반 정차');
ok(pr[2].stop === true && pr[2].a == null, '출발역은 도착이 비어도 선다');
ok(pr[3].a === S('23:59:30') && pr[3].d === 86400 + 0, '자정을 사이에 둔 정차: 출발 00:00 = 86400');
ok(pr[4].a === 86400 + S('00:10:30') && pr[4].stop === true, '03시 전 = 전날 운행(+86400), 종착역은 출발이 비어도 선다');
ok(T.ttxNorm('흑석(중앙대입구)') === '흑석' && T.ttxNorm('올림픽공원(한국체대)역') === '올림픽공원' && T.ttxNorm(' 여의도 ') === '여의도', '역 이름 맞추기');
ok(T.ttxLineOf('9호선') && T.ttxLineOf('9호선').opr === 'S9' && !T.ttxLineOf('2호선'), '노선: 9호선만');
ok(T.ttxKey(T.ttxLineOf('9호선'), 'DAY') === 'S9|9|8' && T.ttxKey(T.ttxLineOf('9호선'), 'SAT') === 'S9|9|9' && T.ttxKey(T.ttxLineOf('9호선'), 'SUN') === 'S9|9|9', '요일 코드');

// 2) 평일 — 번호 어긋남 이어 붙이기(염창→당산) + 2:1 급행
const ix8 = T.ttxIndex(fx['8']);
ok(ix8.fixed >= 4, '평일 상선 급행 번호 어긋남을 시각으로 이어 붙임: ' + ix8.fixed);
const P = (ix, names, at) => T.ttxPlan(ix, names, S(at));
const desc = (p) => p ? hm(p.dep) + '>' + hm(p.arr) + ' ' + p.segs.map(s => s.tn + '@' + s.i0 + '-' + s.i1).join(' ') : 'null';
let p = P(ix8, N, '05:50');
ok(p && p.segs.length === 1 && p.segs[0].tn === 'E9110' && p.dep === S('05:58') && p.arr === S('06:17:30'), '평일 05:50 김포공항 → E9110 05:58 급행 → 여의도 06:17:30: ' + desc(p));
ok(p && p.times[3] === S('06:01:30') && p.times[5] === S('06:05:30') && p.times[8] === S('06:09:30') && p.times[11] === S('06:13:30'), '급행이 서는 역 시각(마곡나루·가양·염창·당산)');
ok(p && p.times[1] == null && p.times[2] == null, '급행이 지나는 역은 비워 둔다(나중에 채움)');
p = P(ix8, N, '06:00');
ok(p && p.segs[0].tn === 'E9112' && p.dep === S('06:06') && p.arr === S('06:24:30'), '평일 06:00 → 06:01 일반(06:33:30 도착) 대신 E9112 06:06 급행 → 06:24:30: ' + desc(p));
ok(p && p.arr - p.dep === 1110, '김포공항→여의도 급행 18분 30초(번호만 믿으면 11분 30초로 잘못 나왔다)');
p = P(ix8, N, '06:06');
ok(p && p.segs[0].tn === 'E9112' && p.dep === S('06:06'), '승강장 도착 = 출발 시각이면 탄다');
p = P(ix8, N, '06:06:01');
ok(p && p.segs[0].tn === 'E9114' && p.dep === S('06:11') && p.arr === S('06:30:30'), '1초 늦으면 다음 급행: ' + desc(p));
p = P(ix8, N2, '05:50');
ok(p && p.segs.length === 2 && p.segs[0].tn === 'C9016' && p.segs[1].tn === 'E9110' && p.segs[1].i0 === 1 && p.arr === S('06:17:30'), '양천향교 05:50 → C9016 일반 → 가양에서 급행 E9110 → 06:17:30(그대로 가면 06:20:30): ' + desc(p));
ok(p && p.times[1] === S('06:00:30') && p.segs[1].dep === S('06:06'), '갈아타는 가양: 일반 도착 06:00:30 · 급행 출발 06:06');
p = P(ix8, N2, '06:05');
ok(p && p.segs.map(s => s.tn).join() === 'C9018,E9114' && p.arr === S('06:30:30'), '양천향교 06:05 → C9018 → 가양 E9114 → 06:30:30: ' + desc(p));
p = P(ix8, ['가양', '증미'], '06:00');
ok(p && p.segs[0].tn === 'C9016' && p.arr === S('06:02:30'), '급행이 서지 않는 역으로는 일반: ' + desc(p));
p = P(ix8, N.slice().reverse(), '06:00');
ok(p === null, '반대 방향(자료에 없는 하선)은 고르지 않는다');
ok(P(ix8, ['김포공항', '없는역'], '06:00') === null && P(ix8, N, '06:40') === null, '모르는 역 · 자료 밖 시각 → null(예전 계산으로)');

// 3) 주말 — 지나는 역 시각이 자료에 있다 · 번호가 어긋나지 않는다
const ix9 = T.ttxIndex(fx['9']);
ok(ix9.fixed === 0, '주말은 이어 붙일 것 없음');
p = P(ix9, N, '10:00');
ok(p && p.segs[0].tn === 'E9552' && p.dep === S('10:09') && p.arr === S('10:26:30'), '토 10:00 김포공항 → E9552 10:09 → 여의도 10:26:30: ' + desc(p));
ok(p && p.times.every(x => x != null) && p.times[1] === S('10:10:00'), '주말은 지나는 역 시각까지 있다');
p = P(ix9, N2, '10:00');
ok(p && p.segs.map(s => s.tn).join() === 'C9058,E9550' && p.arr === S('10:15:30'), '토 10:00 양천향교 → C9058 → 가양 E9550 → 10:15:30: ' + desc(p));

// 4) 빈 칸 채우기
ok(JSON.stringify(T.ttxFill([100, null, null, 400], null)) === '[100,200,300,400]', '고르게');
ok(JSON.stringify(T.ttxFill([100, null, 400], [0, 50, 200])) === '[100,175,400]', '원래 간격 비율대로');

// 5) 경로에 적기 — ntAttachPath (평일 월 2026-12-07 05:55 탐색, 3분 걸어 김포공항 05:58 → 1분 늦게 닿게 해서 대기 확인)
const MON0555 = new Date('2026-12-07T05:55:00+09:00').getTime();
const mk = (walkSec) => {
  const st = N.map(n => ({ stationName: n }));
  const ss = walkSec, xp = 134, ride = 690;            // 예전 엔진: 급행 대기 칸 추정 134초 + 걸리는 시간 690초
  return { info: { totalTime: Math.round((ss + xp + ride + 300) / 60), transferCount: 0, trip: { arrSec: ss + xp + ride + 300 } }, subPath: [
    { trafficType: 3, sectionTime: Math.round(walkSec / 60), startSec: 0, endSec: walkSec, arriveSec: 0 },
    { trafficType: 1, lane: [{ name: '9호선' }], startSec: ss, arriveSec: ss, endSec: ss + xp + ride, sectionTime: Math.round((xp + ride) / 60), xpWaitSec: xp,
      stopSec: st.map((_, i) => ss + xp + Math.round(ride * i / (st.length - 1))), passStopList: { stations: st }, trainChanges: null },
    { trafficType: 3, sectionTime: 5, startSec: ss + xp + ride, endSec: ss + xp + ride + 300, arriveSec: ss + xp + ride } ] };
};
const nt = W.ntCreate({});
const tx = { 'S9|9|8': W.ttxIndex(fx['8']), 'S9|9|9': W.ttxIndex(fx['9']) };
let path1 = mk(240);                                   // 05:59 승강장 → E9110(05:58) 놓침 → C9018 06:01? 아니다 — E9112 06:06 이 더 일찍 내린다
W.ntAttachPath(nt, path1, MON0555, false, null, tx);
let leg = path1.subPath[1];
ok(leg.ttWaitMs === 7 * 60000, '05:59 도착 → E9112 06:06 까지 7분 대기: ' + leg.ttWaitMs);
ok(leg.endSec - leg.startSec === 1110 && leg.xpWaitSec === null, '타는 시간 = 실제 18분 30초 · 급행 대기 추정은 지운다');
ok(leg.stopSec[0] === leg.startSec && leg.stopSec[13] === leg.endSec && leg.stopSec[3] === leg.startSec + 150, '역마다 시각(마곡나루 +2분 30초)');
ok(leg.stopSec.every((x, i) => i === 0 || x >= leg.stopSec[i - 1]), '역 시각은 차례로');
ok(leg.ttx && leg.ttx.trains[0].tn === 'E9112' && leg.ttx.trains[0].x === 1, '탈 열차 기록: E9112 급행');
const alight = MON0555 + (leg.stopSec[13] * 1000) + leg.ttWaitMs;      // 앱(rhead)의 그림 = 기준 + 역 시각 + 앞 대기
ok(alight === new Date('2026-12-07T06:24:30+09:00').getTime(), '여의도 하차 = 06:24:30 (예전 엔진 06:14:44): ' + new Date(alight + 9 * 3600000).toISOString().slice(11, 19));
ok(path1.subPath[2].startSec === leg.endSec && path1.subPath[2].endSec === leg.endSec + 300, '뒤 도보 구간은 그만큼 민다');
ok(path1.info.trip.arrSec === leg.endSec + 300, '도착 시각(trip.arrSec)도 함께');
ok(path1.info.ttx === 1 && path1.info.ttApplied === true, '경로 표시');

let path2 = mk(120);                                   // 05:57 승강장 → E9110 05:58
W.ntAttachPath(nt, path2, MON0555, false, null, tx);
ok(path2.subPath[1].ttWaitMs === 60000 && path2.subPath[1].ttx.trains[0].tn === 'E9110', '05:57 → E9110 05:58 (1분 대기)');
ok(MON0555 + path2.subPath[1].stopSec[13] * 1000 + 60000 === new Date('2026-12-07T06:17:30+09:00').getTime(), '여의도 06:17:30');

const SAT1000 = new Date('2026-12-05T09:55:00+09:00').getTime();
let path3 = mk(300);                                   // 토 10:00 김포공항
W.ntAttachPath(nt, path3, SAT1000, false, null, tx);
ok(path3.subPath[1].ttx && path3.subPath[1].ttx.trains[0].tn === 'E9552' && path3.subPath[1].ttWaitMs === 9 * 60000, '토요일은 주말 시각표(E9552 10:09)');

// 양천향교 출발: 갈아타기가 trainChanges 로 · 환승 횟수 +1
const mk2 = () => { const p = mk(60); const L = p.subPath[1]; L.passStopList.stations = N2.map(n => ({ stationName: n })); L.stopSec = L.stopSec.slice(0, N2.length); return p; };
const MON0549 = new Date('2026-12-07T05:49:00+09:00').getTime();
let path4 = mk2();
W.ntAttachPath(nt, path4, MON0549, false, null, tx);
leg = path4.subPath[1];
ok(leg.trainChanges && leg.trainChanges.length === 1 && leg.trainChanges[0].at === '가양' && leg.trainChanges[0].to === 'express' && leg.trainChanges[0].idx === 1, '가양에서 급행으로 갈아타기: ' + JSON.stringify(leg.trainChanges));
ok(path4.info.transferCount === 1, '환승 횟수에 급행 갈아타기 하나');
ok(leg.ttWaitMs === 6 * 60000 && MON0549 + leg.stopSec[leg.stopSec.length - 1] * 1000 + leg.ttWaitMs === new Date('2026-12-07T06:17:30+09:00').getTime(), '05:50 양천향교 → 06:17:30 여의도');

// 다른 노선 · 시각표 없음 → 예전 그대로
let path5 = mk(240); path5.subPath[1].lane = [{ name: '2호선' }];
const before = JSON.stringify(path5.subPath[1].stopSec);
W.ntAttachPath(nt, path5, MON0555, false, null, tx);
ok(!path5.subPath[1].ttx && JSON.stringify(path5.subPath[1].stopSec) === before, '9호선이 아니면 손대지 않는다');
let path6 = mk(240);
W.ntAttachPath(nt, path6, MON0555, false, null, null);
ok(!path6.subPath[1].ttx && path6.subPath[1].xpWaitSec === 134, '색인이 없으면(D1 실패) 예전 계산');

// 6) D1 읽기 — 노선·요일마다 한 번, 캐시
(async () => {
  W._ntReset();
  let calls = 0;
  const env = { DB: { prepare: (sql) => ({ bind: (...a) => ({ all: async () => { calls++; ok(/FROM kric_tt/.test(sql) && a[0] === 'S9' && a[1] === '9', 'D1 질의: ' + a.join()); return { results: fx[a[2]] || [] }; } }) }) } };
  const od = { result: { path: [mk(240), mk(240)] } };
  await W.ntAttachAll(env, od, MON0555, false, null);
  ok(od.result.path[0].subPath[1].ttx && od.result.path[0].subPath[1].ttx.trains[0].tn === 'E9112', 'ntAttachAll 이 D1 을 읽어 적용');
  ok(od.result.path[1].subPath[1].ttx && od.result.path[1].subPath[1].ttWaitMs === 7 * 60000 && od.result.path[1].subPath[1].endSec === od.result.path[0].subPath[1].endSec, '같은 구간 · 같은 시각의 두 번째 경로도 같은 계획(한 번만 계산)');
  ok(od.ttxN === 1, '색인 수 = 평일 하나(탐색 시각과 3시간 뒤가 같은 요일 · 계산 기억(memo)은 세지 않는다): ' + od.ttxN);
  const c1 = calls;
  await W.ntAttachAll(env, { result: { path: [mk(240)] } }, MON0555, false, null);
  ok(calls === c1 && c1 >= 1, '두 번째는 캐시(D1 다시 안 읽음): ' + calls);
  const od2 = { result: { path: [(() => { const q = mk(240); q.subPath[1].lane = [{ name: '2호선' }]; return q; })()] } };
  const c2 = calls;
  await W.ntAttachAll(env, od2, MON0555, false, null);
  ok(calls === c2, '9호선이 없는 응답은 D1 을 읽지 않는다');
  W._ntReset();
  const envBad = { DB: { prepare: () => ({ bind: () => ({ all: async () => { throw new Error('d1 down'); } }) }) } };
  const od3 = { result: { path: [mk(240)] } };
  await W.ntAttachAll(envBad, od3, MON0555, false, null);
  ok(!od3.result.path[0].subPath[1].ttx && od3.result.path[0].subPath[1].ttApplied !== true ? true : !od3.result.path[0].subPath[1].ttx, 'D1 이 죽어도 경로는 예전 계산으로 나온다');
  console.log(`train_tt: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
