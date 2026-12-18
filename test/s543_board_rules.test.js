// s543 (YJ 12-17): "걸어서 아라역에 6시15분에 와서 18분 열차를 탔는데 앱은 아라 출발 15분 · 계양 28분 · 계양에 있는데 귤현으로 나온다(오버레이는 맞다)"
//   ① 승차역에 닿은 게 GPS 로 보이면 '닿은 시각 + 1분' 뒤 열차는 탈 수 있다(예전 5분) → 06:15 도착이면 06:18 열차
//   ② 열차 시각이 지나도 아직 승차역에 서 있으면 못 탄 것 → 시각표대로 탔다고 보지 않고 다음 열차(06:28)로 시각을 옮긴다
//   ③ [다음차 탑승](승차역 · 환승역 꾹 누르기): 지금 잡힌 열차 다음 열차로 — 기다리는 역이든 아직 닿지 않은 역이든
//   ④ 앱 타임라인: 엔진에만 있는 정류장이 하나 있어도 칸이 밀리지 않는다(이름 차례 맞추기) · 승차역 칸에만 [다음차 탑승]
// 실행: node test/s543_board_rules.test.js
'use strict';
const assert = require('assert'), path = require('path');
require(path.join(__dirname, '..', 'engine', 'ride-eta.js')).RIDE_ETA_DEFAULTS.nrtEarlySec = 0;
const SB = require(path.join(__dirname, '..', 'engine', 'ride-standby.js'));
const RES = require(path.join(__dirname, '..', 'engine', 'result.js'));
const AW = require(path.join(__dirname, 'helpers', 'ara_walk_scenario.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e && e.message).split('\n').slice(0, 4).join(' | ')); } };
const etaHM = (st, i) => st.etaMs && st.etaMs[i] != null ? AW.hm(st.etaMs[i]) : null;
const trkOf = (o) => { const w = (n) => { if (!n || typeof n !== 'object') return null; if (n.t === 'trk') return n; for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const x of v) { const y = w(x); if (y) return y; } } else if (v && typeof v === 'object') { const y = w(v); if (y) return y; } } return null; }; return w(o); };
function cells(r, until, drop) {
  const st = r.st, last = r.last;
  const lv = { cur: last.curIdx, pos: last.pos || null, arr: last.arr || null, nn: st.eta.nodes.map(n => n.name) };
  if (st.wait) lv.wait = { i: st.wait.i };
  const f = Object.assign({}, AW.facts(drop), { now: AW.M(until), ride: { on: 1 }, lv });
  return trkOf(RES.resultScreen({ cap: 30 }, f));
}

t('① 06:15 에 아라역에 닿으면 06:18 열차 — 계양 06:22', () => {
  const r = AW.run(SB.rideStandby, { until: 17 });
  assert.strictEqual(etaHM(r.st, AW.ARA), '06:18', r.notes.join('\n'));
  assert.ok(r.notes.some(n => /승차역 도착\(GPS\)/.test(n)), '역 도착 기록');
  const r2 = AW.run(SB.rideStandby, { until: 23.5 });
  assert.strictEqual(etaHM(r2.st, AW.GYE), '06:22');
});
t('① 아직 역에 닿지 않고 앞 구간 하차 기록만 있으면 예전처럼 하차 + 5분(걷는 사이 놓치는 열차를 타지 않는다)', () => {
  const r = AW.run(SB.rideStandby, { until: 14.4 });
  assert.ok(r.notes.some(n => /닿은 뒤 5분 안/.test(n)), r.notes.join('\n'));
});
t('② (실시간 노선) 06:18 을 놓치고 역에 서 있으면 06:28 로 바뀌고, 06:28 을 타면 이어 간다', () => {
  const r = AW.run(SB.rideStandby, { line: '1호선', miss: 1, until: 20.5 });
  assert.strictEqual(etaHM(r.st, AW.ARA), '06:28', r.notes.join('\n'));
  assert.ok(r.notes.some(n => /못 탔다고 보고 다음 열차/.test(n)));
  assert.ok(!r.st.eta.passes.some(p => p.idx === AW.ARA), '못 탄 열차를 탄 것으로 적지 않는다');
  const r2 = AW.run(SB.rideStandby, { line: '1호선', miss: 1, until: 34 });
  assert.ok(['06:31', '06:32'].includes(etaHM(r2.st, AW.GYE)), '계양 ' + etaHM(r2.st, AW.GYE));      // 06:28 열차로 이어 간다(계양 06:32 ± 영점)
});
t('② (실시간 없는 노선 · 인천1호선) 늦는지 못 탔는지 몰라 시각표대로 탄 것으로 적지만, 역에서 [다음차 탑승]을 누르면 되돌리고 06:28', () => {
  const r0 = AW.run(SB.rideStandby, { miss: 1, until: 19.4 });
  assert.ok(r0.st.eta.passes.some(p => p.idx === AW.ARA), '예전처럼 시각표대로 탄 것으로(s483)');
  const r = AW.run(SB.rideStandby, { miss: 1, act: '19.5:next:7', until: 20.5 });
  assert.ok(r.notes.some(n => /승차\(시각표대로 적은 것\)를 되돌림/.test(n)), r.notes.join('\n'));
  assert.strictEqual(etaHM(r.st, AW.ARA), '06:28', r.notes.join('\n'));
  const r2 = AW.run(SB.rideStandby, { miss: 1, act: '19.5:next:7', until: 34 });
  assert.strictEqual(etaHM(r2.st, AW.GYE), '06:32', r2.notes.join('\n'));
});
t('③ [다음차 탑승] — 아라에서 기다리는 중: 06:18 → 06:28', () => {
  const r = AW.run(SB.rideStandby, { miss: 1, act: '16.5:next:7', until: 17.5 });
  assert.strictEqual(etaHM(r.st, AW.ARA), '06:28', r.notes.join('\n'));
});
t('③ [다음차 탑승] — 아직 닿지 않은 아라(계획 06:28): 06:38 로 미리 옮기고, 그래도 06:28 을 타면 탄 열차로', () => {
  const r = AW.run(SB.rideStandby, { act: '5:next:7', until: 12 });
  assert.strictEqual(etaHM(r.st, AW.ARA), '06:38', r.notes.join('\n'));
  const r2 = AW.run(SB.rideStandby, { miss: 1, act: '5:next:7', until: 34 });
  assert.strictEqual(etaHM(r2.st, AW.ARA), '06:28', r2.notes.join('\n'));
  assert.ok(!r2.st.nxt, '탔으면 [다음차 탑승]은 끝');
});
t('③ [다음차 탑승] — 버스 정류장 · 지난 역은 받지 않는다', () => {
  const r = AW.run(SB.rideStandby, { act: '5:next:3', until: 6 });
  assert.ok(!r.st.nxt && r.notes.some(n => /승차역이 아니다/.test(n)));
});
t('④ 앱 타임라인: 결과 카드에 엔진 정류장 하나가 없어도 아라 06:18 · 계양 06:22 · 지금 계양', () => {
  const r = AW.run(SB.rideStandby, { until: 23.5 }), k = cells(r, 23.5, true);
  const at = (nm) => k.cells.find(c => c.n === nm);
  assert.strictEqual(at('아라').t, '06:18'); assert.strictEqual(at('계양').t, '06:22');
  assert.strictEqual(k.cells[k.mk.f].n, '계양', '마커 ' + JSON.stringify(k.mk));
});
t('④ [다음차 탑승]은 지하철 승차역 칸에만(맛집 · 목적지 단추는 그대로)', () => {
  const r = AW.run(SB.rideStandby, { until: 12 }), k = cells(r, 12, false);
  const withN = k.cells.filter(c => c.lq && c.lq.n);
  assert.deepStrictEqual(withN.map(c => c.n), ['아라']);
  assert.deepStrictEqual(withN[0].lq.n, { a: 'call', v: 'nd.next', id: '7', t: '아라' });
  assert.ok(k.cells.filter(c => c.lq).every(c => c.lq.f && c.lq.d));
});
console.log('\n' + pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
