// s535 (YJ 12-14: "18분에 아라역에서 열차를 탔는데 계속 밀린다 — 환승 대기 판정이 약하다"): 첫 구간(버스)을 타지 않고 뒤 구간(지하철) 승차역에 가 있으면
//   버스 승차 대기에 머물지 않고 앞 구간을 건너뛰어 그 역 환승 대기로 넘긴다(환승 버튼 · 닿은 뒤 5분 규칙 · 시각표 다음 차). 열차를 타고 지나가는 중이면 그 열차를 탄 것으로 본다.
// 실행: node test/s535_leg_jump.test.js
'use strict';
const assert = require('assert');
const path = require('path');
require(path.join(__dirname, '..', 'engine', 'ride-eta.js')).RIDE_ETA_DEFAULTS.nrtEarlySec = 0;
const RS = require(path.join(__dirname, '..', 'engine', 'ride-start.js'));
const SB = require(path.join(__dirname, '..', 'engine', 'ride-standby.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.message).split('\n').slice(0, 4).join(' | ')); } };

const T0 = Date.UTC(2026, 11, 13, 21, 0, 0);     // 월 06:00 KST
const LAT = 37.59, LNG0 = 126.66, DL = 0.0137;   // 약 1.2km
const walk = (m, ss, es) => ({ trafficType: 3, sectionTime: m, distance: m * 70, startSec: ss, endSec: es });
// 걷기 → 77번 버스 B0..B2(600~1020초) → 걷기 4분 → 인천1호선 X0(B2 와 같은 자리)..X3(1260~1620초) → 걷기
function mkRoute() {
  const bus = { trafficType: 2, lane: [{ busNo: '77' }], sectionTime: 7, distance: 2600, startName: 'B0', endName: 'B2', startSec: 600, endSec: 1020, stopSec: [600, 810, 1020],
    passStopList: { stations: [0, 1, 2].map(i => ({ stationName: 'B' + i, y: LAT, x: LNG0 + DL * i, localStationID: '16' + i, arsID: '8900' + i })) } };
  const sub = { trafficType: 1, lane: [{ name: '인천1호선' }], sectionTime: 6, distance: 3600, startName: 'X0', endName: 'X3', startSec: 1260, endSec: 1620, stopSec: [1260, 1380, 1500, 1620],
    passStopList: { stations: [0, 1, 2, 3].map(i => ({ stationName: 'X' + i, y: LAT, x: LNG0 + DL * (2 + i) })) } };
  const P = { info: { totalTime: 29, transferCount: 1, pathType: 3, tab: 'fast' }, subPath: [walk(10, 0, 600), bus, walk(4, 1020, 1260), sub, walk(2, 1620, 1740)] };
  return { data: { result: { path: [P] } }, tab: 'fast', a: '출발지', b: '도착지', bt: null, rb: T0, now: T0, tz: 540, th: 'dark' };
}
const o0 = RS.rideStart({ cap: 18 }, mkRoute());
assert.ok(o0.ok, 'rideStart 실패');
const ST0 = o0.state;
const nodes = ST0.eta.nodes;
const XB = nodes.findIndex(n => n && n.isSub && n.name === 'X0'), X2 = nodes.findIndex(n => n && n.isSub && n.name === 'X2');
const stop = i => ST0.stops.find(s => s.i === i);
const rel = ms => Math.round((ms - T0) / 1000);
// 시각표(초): X0 출발 300 · 600 · 900 · 1260 · 1500
const TT = [300, 600, 900, 1260, 1500];
const firstAfter = (b) => { const f = (b.fromMs - T0) / 1000; const s = TT.find(x => x >= f); return s == null ? null : { ms: T0 + s * 1000, src: 'table' }; };

function run(posAt, until, answer) {
  let st = JSON.parse(JSON.stringify(ST0)), pend = null; const notes = [], asks = [], snaps = [];
  for (let now = T0 - 60000; now <= T0 + until * 1000; now += 4000) {
    const fixes = []; for (let ft = now - 3000; ft <= now; ft += 3000) { const p = posAt(rel(ft)); fixes.push([ft, p[0], p[1], 12]); }
    const req = { nowMs: now, fixes: fixes, state: JSON.parse(JSON.stringify(st)) }; if (pend) { req.bl = pend; pend = null; }
    const r = SB.rideStandby(req); st = r.state;
    (r.notes || []).forEach(n => notes.push(rel(now) + ' ' + n));
    if (r.ask && r.ask.body) { const b = r.ask.body; asks.push({ t: rel(now), from: rel(b.fromMs), i: b.i }); const a = answer ? answer(b) : null; pend = a ? { ok: true, kind: b.kind, i: b.i, ms: a.ms, src: a.src, at: b.nowMs, fromMs: b.fromMs, allowEarlier: !!b.allowEarlier, maxWait: b.maxWait } : null; }
    snaps.push({ t: rel(now), wait: !!st.wait, xw: st.xw ? st.xw.i : null, board: st.etaMs ? rel(st.etaMs[XB]) : null, ci: r.curIdx });
  }
  return { notes, asks, snaps, st };
}
const sx = stop(XB);
console.log('버스를 안 타고 처음부터 지하철 승차역(X0)에 서 있다 — 대기 정류장(B0)에서 2.6km');
const A = run(() => [sx.lat, sx.lng], 700, firstAfter);
t('앞 구간 건너뜀 → 버스 승차 대기가 풀리고 X0 환승 대기가 걸린다', () => {
  assert.ok(A.notes.some(n => /앞 구간 건너뜀/.test(n)), '건너뜀 기록 없음: ' + A.notes.slice(0, 8).join(' / '));
  const s = A.snaps.filter(x => x.t >= 60 && x.t <= 280);
  assert.ok(s.length && s.every(x => !x.wait && x.xw === XB), JSON.stringify(s.slice(0, 3)));
});
t('[환승] 버튼이 바로 열리고 · 닿은 뒤(약 -40초) 5분 규칙으로 300초 열차(계획 1260초보다 16분 이르게)', () => {
  assert.ok(A.notes.some(n => /환승 버튼 열림/.test(n)), '버튼 기록 없음');
  const q = A.asks.filter(x => x.i === XB);
  assert.ok(q.length, '환승 다음 차 질문 없음');
  const b = A.snaps.filter(x => x.t >= 60 && x.t <= 260).map(x => x.board);
  assert.ok(b.length && b.every(v => v != null && v >= 290 && v <= 340), '승차 예정 ' + JSON.stringify(b.slice(0, 5)));
});

console.log('버스를 안 타고 지하철을 이미 타고 X2 부근을 지나는 중');
const sp0 = stop(XB), sp2 = stop(X2);
const B = run((s) => { if (s < 200) return [sp0.lat, sp0.lng]; const f = Math.min(1, (s - 200) / 240); return [sp0.lat, sp0.lng + (sp2.lng - sp0.lng) * f]; }, 460, firstAfter);
t('그 열차를 탄 것으로 본다(대기가 풀리고 X0 통과가 적힌다)', () => {
  const s = B.snaps.filter(x => x.t >= 440);
  assert.ok(s.length && s.every(x => !x.wait), JSON.stringify(s.slice(0, 2)));
  const ps = B.st.eta.passes.filter(p => p.idx >= XB);
  assert.ok(ps.length, 'X0 이후 통과 없음 ' + B.notes.filter(n => /건너|승차|환승/.test(n)).slice(0, 6).join(' / '));
});

console.log('대기 정류장(B0) 근처에 있으면 건드리지 않는다');
const sb = stop(nodes.findIndex(n => n && n.isBus && n.name === 'B0'));
const C = run(() => [sb.lat, sb.lng + 0.001], 400, firstAfter);
t('버스 승차 대기 그대로 · 건너뜀 없음', () => {
  assert.ok(!C.notes.some(n => /앞 구간 건너뜀/.test(n)));
  assert.ok(C.snaps.filter(x => x.t >= 60).every(x => x.wait));
});

console.log('\n' + pass + ' 통과 · ' + fail + ' 실패');
process.exit(fail ? 1 : 0);
