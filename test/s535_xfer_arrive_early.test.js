// s535 (YJ 12-14: "6:13 에 아라역에서 기다리는데 18분 열차가 아니라 28분 열차를 태운다"): 환승 지점에 계획보다 일찍 닿으면
//   닿은 시각 + 5분(계획 환승 간격이 더 길면 그만큼) 뒤의 첫 열차로 당긴다 · 5분 안에 오는 차는 다음 차로 · 닿자마자 [환승] 버튼을 연다.
// 실행: node test/s535_xfer_arrive_early.test.js
// (아래 경로·도구는 s472 시험과 같다)
// 환승 대기(rsBlAskX)에서 '시각표 다음 차'가 계획 승차 시각보다 훨씬 이르게 돌아오면(걷는 사이 놓치는 차) 받아들이지 않는다.
//   배포 엔진 가상 이동 시험(tools/alert_trip_sim.js · s471 배포본)에서 찾은 문제: 청라→강남 환승 4번 — 신논현 9호선→신분당선 환승은 걷는 시간이 4분인데
//   엔진은 승강장까지 1분만 더해 시각표 다음 차(계획 승차보다 8분 이른 차)를 물었고, 그 답을 받아들여 '탔다'고 보고 마커·알림이 7분 넘게 앞서 갔다
//   ('곧 도착'·'목적지 도착'이 실제보다 7분 일찍). 계획의 승차 시각은 걷는 시간을 이미 넣어 시각표에서 잡은 것이다.
//   성질: ① 시각표 답이 계획 승차보다 RS_BLX_EARLY_TT_MS(90초) 넘게 이르면 버리고 계획 그대로 ② 90초 안의 차이(같은 열차 · 분 단위 반올림)는 지금처럼 받는다
//         ③ 계획보다 늦은 차(놓친 열차)는 받는다 ④ 실시간(realtime) 답은 이르더라도 받는다 ⑤ 못 받아 되돌린 뒤에도 안내가 계획대로 끝까지 간다
// 실행: node test/s472_xfer_early_table.test.js
'use strict';
const assert = require('assert');
const path = require('path');
require(path.join(__dirname, '..', 'engine', 'ride-eta.js')).RIDE_ETA_DEFAULTS.nrtEarlySec = 0;
const RS = require(path.join(__dirname, '..', 'engine', 'ride-start.js'));
const SB = require(path.join(__dirname, '..', 'engine', 'ride-standby.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.message).split('\n').slice(0, 4).join(' | ')); } };

const T0 = Date.UTC(2026, 10, 23, 0, 0, 0);     // 월 09:00 KST
const LAT = 37.5, LNG0 = 126.9, DL = 0.0137;       // 역 간격 약 1.2km
const walk = (m, ss, es) => ({ trafficType: 3, sectionTime: m, distance: m * 70, startSec: ss, endSec: es });
// 1호선 S0..S3(2분 간격 · 8분 지점 S3=환승역) → 걷기 4분(같은 좌표) → 2호선 X3(환승역과 같은 좌표)..X5 → 걷기. 계획 승차 720초.
function mkRoute() {
  const subA = { trafficType: 1, lane: [{ name: '수도권 1호선' }], sectionTime: 6, distance: 3600, startName: 'S0', endName: 'S3', startSec: 120, endSec: 480, stopSec: [120, 240, 360, 480],
    passStopList: { stations: [0, 1, 2, 3].map(i => ({ stationName: 'S' + i, y: LAT, x: LNG0 + DL * i })) } };
  const subB = { trafficType: 1, lane: [{ name: '수도권 2호선' }], sectionTime: 4, distance: 2400, startName: 'X3', endName: 'X5', startSec: 720, endSec: 960, stopSec: [720, 840, 960],
    passStopList: { stations: [3, 4, 5].map(i => ({ stationName: 'X' + i, y: LAT, x: LNG0 + DL * i })) } };
  const P = { info: { totalTime: 18, transferCount: 1, pathType: 1, tab: 'fast' }, subPath: [walk(2, 0, 120), subA, walk(4, 480, 720), subB, walk(2, 960, 1080)] };
  return { data: { result: { path: [P] } }, tab: 'fast', a: '출발지', b: '도착지', bt: null, rb: T0, now: T0, tz: 540, th: 'dark' };
}
const o0 = RS.rideStart({ cap: 18 }, mkRoute());
assert.ok(o0.ok, 'rideStart 실패');
const ST0 = o0.state;
const STOPS = ST0.stops.slice().sort((a, b) => a.i - b.i);
const PLAN = STOPS.map(s => s.arrMs);
const NODE = { alight: 4, board: 5, dest: 7 };
const BOARD_REL = Math.round((PLAN[4] - T0) / 1000);        // 720
const rel = ms => Math.round((ms - T0) / 1000);


// 빠른 사람: 1호선 구간을 계획보다 일찍 끝내고(S3 에 ARR 초에 도착) 환승역에 그대로 서 있다.
function runEarly(ARR, answer) {
  const posAt = (ts) => {
    if (ts <= PLAN[0]) return [STOPS[0].lat, STOPS[0].lng];
    const tA = PLAN[0] + (ts - PLAN[0]) * (PLAN[3] - PLAN[0]) / Math.max(1, (T0 + ARR * 1000) - PLAN[0]);
    if (ts >= T0 + ARR * 1000) return [STOPS[3].lat, STOPS[3].lng];
    for (let k = 0; k < 3; k++) if (tA <= PLAN[k + 1]) { const f = (tA - PLAN[k]) / (PLAN[k + 1] - PLAN[k]); return [STOPS[k].lat + (STOPS[k + 1].lat - STOPS[k].lat) * f, STOPS[k].lng + (STOPS[k + 1].lng - STOPS[k].lng) * f]; }
    return [STOPS[3].lat, STOPS[3].lng];
  };
  let st = JSON.parse(JSON.stringify(ST0)), pend = null; const notes = [], asks = [], rsAt = [];
  for (let now = PLAN[0] - 120000; now <= T0 + 700000; now += 4000) {
    const fixes = []; for (let ft = now - 3000; ft <= now; ft += 3000) { const p = posAt(ft); fixes.push([ft, p[0], p[1], 12]); }
    const req = { nowMs: now, fixes: fixes, state: JSON.parse(JSON.stringify(st)) }; if (pend) { req.bl = pend; pend = null; }
    const r = SB.rideStandby(req); st = r.state;
    (r.notes || []).forEach(n => notes.push(rel(now) + ' ' + n));
    if (r.ask && r.ask.body) { const b = r.ask.body; asks.push({ t: rel(now), from: rel(b.fromMs) }); const a = answer(b, now); pend = a ? { ok: true, kind: b.kind, i: b.i, ms: a.ms, src: a.src, at: b.nowMs, fromMs: b.fromMs, allowEarlier: !!b.allowEarlier, maxWait: b.maxWait } : null; }
    rsAt.push({ t: rel(now), rs: r.rs || r.ride || null, eta: st.etaMs ? rel(st.etaMs[NODE.board]) : null });
  }
  return { notes, asks, rsAt, st };
}
// 2호선 X3 시각표(초): 계획 승차 720 앞뒤로 2분 간격
const TT = [360, 480, 600, 720, 840, 960];
const firstAfter = (b) => { const f = (b.fromMs - T0) / 1000; const s = TT.find(x => x >= f); return s == null ? null : { ms: T0 + s * 1000, src: 'table' }; };

console.log('환승역에 약 250초에 닿음(계획 480초) — 닿은 뒤 5분(약 560초) 이후 첫 열차 600초');
const A = runEarly(240, firstAfter);
t('물을 때 기준 시각은 닿은 시각 + 5분(약 560초) — 계획 승차(720)보다 이르다', () => {
  const xa = A.asks.filter(q => q.t >= 240 && q.t <= 600);
  assert.ok(xa.length, '환승 대기 질문 없음: ' + JSON.stringify(A.asks.slice(-5)));
  assert.ok(xa.some(q => q.from >= 540 && q.from <= 600), 'fromMs: ' + JSON.stringify(xa.slice(0, 4)));
});
t('600초 열차를 받아 승차 시각이 계획(720)보다 앞당겨진다', () => {
  assert.ok(A.notes.some(n => /환승 다음 차\(table\)/.test(n)), '받은 기록 없음: ' + A.notes.filter(n => /환승/.test(n)).join(' / '));
  assert.ok(!A.notes.some(n => /계획 승차보다 \d+초 일러/.test(n)), '잘못 버림: ' + A.notes.filter(n => /환승/.test(n)).join(' / '));
  const e = A.rsAt.filter(x => x.t >= 420 && x.t <= 560).map(x => x.eta).filter(v => v != null);
  assert.ok(e.length && e.every(v => v >= 590 && v <= 640), '승차 예정: ' + JSON.stringify(e.slice(0, 6)));
});
t('환승 지점에 닿자마자 [환승] 버튼이 열린다(열차 2분 전까지 기다리지 않는다)', () => {
  assert.ok(A.notes.some(n => /환승 버튼 열림/.test(n)), '열림 기록 없음');
});

console.log('환승역에 420초에 닿음 — 5분 안(480·600 놓침 판단)이면 그다음 차, 계획 720 그대로');
const B = runEarly(420, firstAfter);
t('600초 차는 닿은 뒤 3분이라 타지 않고 계획 720초 열차', () => {
  const e = B.rsAt.filter(x => x.t >= 480 && x.t <= 640).map(x => x.eta).filter(v => v != null);
  assert.ok(e.length && e.every(v => v >= 700), '승차 예정: ' + JSON.stringify(e.slice(0, 6)));
});

console.log('\n' + pass + ' 통과 · ' + fail + ' 실패');
process.exit(fail ? 1 : 0);
