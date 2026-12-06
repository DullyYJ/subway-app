// s499 (가상 시뮬로 찾은 것 3가지) — ① 급행 표시: 경로가 급행 열차로만 간 구간(sp.express)이면 급행 대기(xpWaitSec)가 없어도 '급행'
//   ② 3정거장 이내 경로의 1정거장 구간: 탑승역을 떠난 게 마커로 보이면 '곧 하차'(환승이면 '환승 준비')를 한 번 — 예전엔 도착 알림만, 열차가 선 뒤 30~40초에 울렸다
//   ③ 승차역 이후 위치(GPS · 실시간) 근거가 하나도 없으면(시각표로만 따라옴) '목적지 도착' 대신 '곧 목적지 도착 — 내릴 준비'(시각은 늦추지 않는다)
// 실행: node test/s499_sim_fix.test.js
'use strict';
const assert = require('assert');
const path = require('path');
const E = (n) => require(path.join(__dirname, '..', 'engine', n));
const { rideStandby, rsAlerts, rsBlind } = E('ride-standby.js');
const { resConvertPath } = E('result.js');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.message).split('\n')[0]); } };

// ① 급행
const stn = (n, i) => ({ stationName: n, x: 126.7 + i * 0.01, y: 37.47 + i * 0.01 });
const sub = (extra) => Object.assign({ trafficType: 1, sectionTime: 5, lane: [{ name: '1호선' }], passStopList: { stations: [stn('주안', 0), stn('동암', 1), stn('부평', 2)] } }, extra || {});
const svc = (sp) => resConvertPath({ info: { totalTime: 7, totalDistance: 5000, transferCount: 0 }, subPath: [sp] }).sections[0].svc;
t('급행 열차로만 간 구간(express:1)은 급행 대기가 없어도 svc=express', () => {
  assert.strictEqual(svc(sub({ express: 1 })), 'express');
  assert.strictEqual(svc(sub({ express: 1, xpWaitSec: null })), 'express');
});
t('시각표 계획(ttx)이 있으면 그것이 먼저(계획 열차가 일반이면 express 표시가 있어도 일반)', () => {
  assert.strictEqual(svc(sub({ express: 1, ttx: { trains: [{ tn: 'C1', x: 0, i0: 0, i1: 2 }] } })), '');
});
t('일반 구간 · 버스는 그대로 빈 값', () => {
  assert.strictEqual(svc(sub()), '');
  assert.strictEqual(svc({ trafficType: 2, sectionTime: 5, lane: [{ busNo: '8' }], express: 1, passStopList: { stations: [stn('a', 0), stn('b', 1)] } }), '');
});
t('워커 경로 만들기가 급행 구간 표시(express)를 결과 구간에 싣는다(갈아타기 있으면 싣지 않음)', () => {
  const w = require('fs').readFileSync(path.join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js'), 'utf8');
  assert.ok(w.includes('express: L.mode === "subway" && L.express && !(L.swaps && L.swaps.length) ? 1 : null,'));
  assert.ok(w.includes("if (sp.express) return 'express';"));
});

// ② 1정거장 구간 출발 알림
const c1 = { targets: [{ seqPos: 1, nodeIdx: 2, name: '동암', kind: 'dest' }], seq: [1, 2], allowed: {} };
t('1정거장 경로: 탑승역에 서 있는 동안(마커가 안 움직임)은 곧 하차 없음', () => {
  assert.strictEqual(rsAlerts(c1, {}, 1, [], 0, null, { from: 1, to: 2, ratio: 0 }).alert, null);
  assert.strictEqual(rsAlerts(c1, {}, 1, [], 0).alert, null);      // 위치 모름(앞 화면 알림)도 없음
});
t('1정거장 경로: 탑승역을 떠난 게 보이면 곧 하차 한 번', () => {
  const a = rsAlerts(c1, {}, 1, [], 0, null, { from: 1, to: 2, ratio: 0.2 });
  assert.strictEqual(a.alert.title, '곧 하차'); assert.strictEqual(a.alert.key, '2_1');
  assert.strictEqual(rsAlerts(c1, { '2_1': 1 }, 1, [], 0, null, { from: 1, to: 2, ratio: 0.5 }).alert, null);
});
t('1+1 환승 경로: 첫 구간 출발 뒤 환승 준비 · 둘째 구간도 출발 뒤 곧 하차', () => {
  const cx = { targets: [{ seqPos: 1, nodeIdx: 2, name: 'R1', kind: 'transfer', nextLine: '인천1호선' }, { seqPos: 3, nodeIdx: 4, name: 'N1', kind: 'dest' }], seq: [1, 2, 3, 4], allowed: {} };
  assert.strictEqual(rsAlerts(cx, {}, 1, [], 0, null, { from: 1, to: 2, ratio: 0 }).alert, null);
  assert.strictEqual(rsAlerts(cx, {}, 1, [], 0, null, { from: 1, to: 2, ratio: 0.3 }).alert.title, '환승 준비');
  assert.strictEqual(rsAlerts(cx, { '2_1': 1 }, 3, [], 0, null, { from: 3, to: 4, ratio: 0 }).alert, null);
  assert.strictEqual(rsAlerts(cx, { '2_1': 1 }, 3, [], 0, null, { from: 3, to: 4, ratio: 0.3 }).alert.title, '곧 하차');
});
t('2정거장 경로는 예전 그대로(탑승역 출발 직후가 아니라 앞 역에서 곧 하차)', () => {
  const c2 = { targets: [{ seqPos: 2, nodeIdx: 3, name: '부평', kind: 'dest' }], seq: [1, 2, 3], allowed: {} };
  assert.strictEqual(rsAlerts(c2, {}, 1, [], 0, null, { from: 1, to: 2, ratio: 0.5 }).alert, null);
  assert.strictEqual(rsAlerts(c2, {}, 2, [], 0, null, { from: 2, to: 3, ratio: 0 }).alert.title, '곧 하차');
});

// ③ 위치 근거 없는 도착
const DAY = Date.parse('2026-12-06T00:00:00+09:00'), at = (h, m, s) => DAY + ((h * 60 + m) * 60 + (s || 0)) * 1000;
const cB = { targets: [{ seqPos: 2, nodeIdx: 3, name: 'N2', kind: 'dest' }], seq: [1, 2, 3] };
const eta = [null, at(12, 10), at(12, 13), at(12, 16)];
t('rsBlind: 승차역 도착 예정 뒤로 GPS 가 없으면 true · 있으면 false', () => {
  assert.strictEqual(rsBlind({ lastFixMs: at(12, 8) }, cB, eta), true);
  assert.strictEqual(rsBlind({}, cB, eta), true);
  assert.strictEqual(rsBlind({ lastFixMs: at(12, 11) }, cB, eta), false);
});
t('rsBlind: 승차역 통과(시각표로도 gps 로 적힘)는 근거가 아니고, 다음 역부터의 gps · 실시간 통과는 근거', () => {
  assert.strictEqual(rsBlind({ lastFixMs: at(12, 8), eta: { passes: [{ idx: 1, src: 'gps', ms: at(12, 10) }] } }, cB, eta), true);
  assert.strictEqual(rsBlind({ lastFixMs: at(12, 8), eta: { passes: [{ idx: 2, src: 'gps', ms: at(12, 13) }] } }, cB, eta), false);
  assert.strictEqual(rsBlind({ lastFixMs: at(12, 8), eta: { passes: [{ idx: 2, src: 'realtime', ms: at(12, 13) }] } }, cB, eta), false);
});
// 대기 모드 한 바퀴: 탑승역 다음부터 GPS 가 없으면 도착 알림이 '곧 목적지 도착' · GPS 가 있으면 예전 '목적지 도착'
function mk(N) {
  const nd = [{ name: '출발', isOrigin: true }], cells = [], map = [], stops = [], seq = [];
  for (let i = 1; i <= N; i++) {
    const pl = 12 * 60 + 50 + 2 * (i - 1);
    nd.push({ name: 'S' + (i - 1), isSub: true, lineName: '인천1호선', planMin: pl });
    cells.push({ n: 'S' + (i - 1), t: '--:--', dc: '#336699', dk: 1, m: 'S' + (i - 1) + '(이동중)' }); map.push(i);
    stops.push({ i: i, lat: 37.5, lng: 126.9 + 0.0137 * (i - 1), arrMs: DAY + pl * 60000, pass: true, fin: i === N }); seq.push(i);
  }
  return { v: 1, tripSig: 'X499', eta: { nodes: nd, passes: [{ idx: 1, ms: at(12, 50, 0), src: 'gps' }], boarded: true, notDeparted: false, timetableFirst: true, tzOffsetMin: 540 },
    stops: stops, trail: [], cfg: { targets: [{ seqPos: N - 1, nodeIdx: N, name: 'S' + (N - 1), kind: 'dest' }], seq: seq, allowed: {}, destName: 'S' + (N - 1) }, fired: {},
    ovl: { cells: cells, map: map, base: 0, theme: { bg: '#fff', fg: '#111', sub: '#888' } } };
}
function run(N, gps) {
  let st = mk(N); const al = [], ban = [];
  for (let ms = at(12, 50, 10); ms <= at(13, 5, 0); ms += 5000) {
    const fx = gps ? [[ms - 1000, 37.5, 126.9 + 0.0137 * Math.min(N - 1, Math.max(0, (ms - at(12, 50, 30)) / 120000)), 10]] : [];
    const r = rideStandby({ nowMs: ms, fixes: fx, state: JSON.parse(JSON.stringify(st)) }); st = r.state;
    if (r.alert) al.push(r.alert); if (r.overlay && r.overlay.banner) ban.push(r.overlay.banner);
  }
  return { al, ban };
}
t('GPS 없이 시각표로만: 도착 알림 문구 "곧 목적지 도착" · 오버레이 "도착 즈음이에요"', () => {
  const r = run(3, false), a = r.al.find(x => x.type === 'arrive');
  assert.ok(a, '도착 알림 없음'); assert.strictEqual(a.title, '곧 목적지 도착'); assert.ok(/내릴 준비/.test(a.body));
  assert.ok(r.ban.some(b => /S2 도착 즈음이에요/.test(b)), r.ban.join('|'));
});
t('GPS 가 따라오면 예전 "목적지 도착" · "도착했어요"', () => {
  const r = run(3, true), a = r.al.find(x => x.type === 'arrive');
  assert.ok(a, '도착 알림 없음'); assert.strictEqual(a.title, '목적지 도착');
  assert.ok(r.ban.some(b => /S2에 도착했어요/.test(b)), r.ban.join('|'));
});

console.log('\ns499_sim_fix: pass ' + pass + ' fail ' + fail);
process.exit(fail ? 1 : 0);
