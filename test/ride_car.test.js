// s511 차량 이동(경유지) — 대기 엔진. 실행: node test/ride_car.test.js
'use strict';
const assert = require('assert'), path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'ride-standby.js'));
const SC = require(path.join(__dirname, 'helpers', 'car_scenario.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.stack).split('\n').slice(0, 3).join(' | ')); } };

t('지하철 경유지(센트럴파크 · 구간 중간): 차로 가는 동안 대기 · 환승 대기 · 알림 없이 남은 거리 · 도착 예상(거리로 추정)', () => {
  const R = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 5 });
  const early = R.outs.slice(0, 20);
  assert.ok(early.every(o => o.dt && o.dt.c === 1 && o.dt.i === 5 && !o.state.wait && !o.state.xw && !o.alert), JSON.stringify(early[3].dt));
  assert.ok(/^차로 센트럴파크역까지 /.test(early[0].ongoing.text), early[0].ongoing.text);
  const d0 = early[0].dt; assert.ok(d0.d > 5900 * 1.35 && d0.d <= 6000 * 1.35 && Math.abs(d0.s - Math.round(d0.d / 9.7)) <= 1, JSON.stringify(d0));       // s530: 남은 거리는 도로 거리(길을 못 받으면 직선 × 1.35) · 8.1km → 35km/h
});
t('지하철 경유지: 500m 안에서 시각표(도착 예상 + 승강장 2분 뒤 첫 열차)로 뒤 시각을 맞추고, 다음 걸음부터 그 역에서 처음 탈 차 대기([탑승])', () => {
  const R = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 5 });
  const k = R.outs.findIndex(o => o.state.carDone);
  assert.ok(k > 0 && R.ttAsked >= 1, 'k=' + k + ' asked=' + R.ttAsked);
  const cd = R.outs[k].state.carDone, prev = R.outs[k - 1];
  assert.ok(['tt', 'fix'].indexOf(cd.src) >= 0, cd.src); assert.strictEqual(cd.i, 5);      // s527: 2분 전에 확정한 열차(fix)로 끝날 수 있다
  assert.ok(prev.dt && (prev.dt.a === 1 || cd.src === 'fix'), prev.ongoing.text);      // s527: 확정한 열차가 있으면 500m 안에 든 걸음에서 바로 끝난다
  const nd = R.outs[k].state.eta.nodes, dm = Math.floor(((cd.dep / 60000 + 540) % 1440));
  assert.strictEqual(nd[5].planMin, dm); assert.strictEqual(nd[7].planMin - nd[5].planMin, SC.PLAN[7] - SC.PLAN[5]);
  const w = R.outs.slice(k + 1).find(o => o.state.wait);
  assert.ok(w && w.state.wait.i === 5, 'wait at 5');
  assert.ok(E.rsLegsOf(R.st.eta).some(L => L.mode === 'sub' && L.bi === 5), '인천1호선 구간 승차 노드가 경유지로');
  assert.ok(!R.outs.some(o => o.state.xw && o.state.xw.i <= 5), '경유지 앞 환승 대기 없음');
});
t('버스 경유지(선광 · 첫 버스 구간 중간): 시각표 없이 500m 안에서 바로 맞추고 그 정류장에서 처음 탈 차 대기', () => {
  const R = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 2, startM: 3000, to: SC.at(8, 2, 0) });
  const k = R.outs.findIndex(o => o.state.carDone);
  assert.ok(k > 0 && R.ttAsked === 0, 'k=' + k);
  assert.ok(['plan', 'wait'].indexOf(R.outs[k].state.carDone.src) >= 0);
  const w = R.outs.slice(k + 1).find(o => o.state.wait);
  assert.ok(w && w.state.wait.i === 2, 'wait at 2 ' + JSON.stringify(w && w.state.wait));
  assert.strictEqual(E.rsLegsOf(R.st.eta)[0].bi, 2);
});
t('차량 이동이 아닌 역까지 이동(s229)은 그대로 — dt 출력에 c:0', () => {
  const st = SC.build(5); delete st.dt; delete st.eta.carBd; st.stops.forEach(s => s.pass = s.i !== 1); st.eta.passes = [{ idx: 1, ms: SC.at(8, 0, 10), src: 'gps' }];
  const r = E.rideStandby({ nowMs: SC.at(8, 5, 0), fixes: [[SC.at(8, 5, 0), 37.40, 126.66, 15]], state: st, act: 'detour' });
  assert.ok(r.state.dt && !r.state.dt.car && r.state.dt.i === 4 && r.dt && r.dt.c === 0 && r.dt.i === 4, JSON.stringify(r.dt));
});
t('s512 차량 [탑승]: 타기 전엔 시트 줄이 차량 이동 [탑승], 누르면 차로 이동 중 · 남은 거리 · 도착 예상(버튼 없음)', () => {
  const R = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 5, pressAt: 3 });
  const pre = R.outs[1].overlay.rs, post = R.outs[5].overlay.rs;
  assert.ok(pre && pre.st === 'board' && pre.mode === 'car' && pre.bt === '탑승' && pre.kick === '차량 탑승 예정' && pre.chip === '차량 이동', JSON.stringify(pre));
  assert.ok(R.outs[3].state.dt.on && post && post.st === 'wait' && post.mode === 'car' && /^차로 이동 중 · [0-9.]+k?m · 약 \d+분$/.test(post.kick) && !post.bt, JSON.stringify(post));
  assert.ok(!R.outs[3].state.wait, '[탑승]을 눌러도 처음 탈 차 대기를 걸지 않는다');
});
t('s525 차량 탑승 시트를 아래로 쓸면(close) 알약으로 접히고 다시 올라오지 않는다 · 알약을 누르면(pill) 다시 펼친다', () => {
  const R = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 5, acts: { 2: 'close', 8: 'pill' } });
  assert.strictEqual(R.outs[1].overlay.rs.st, 'board');
  for (let k = 2; k < 8; k++) assert.ok(R.outs[k].overlay.rs.st === 'wait' && R.outs[k].overlay.rs.mode === 'car', k + ' ' + JSON.stringify(R.outs[k].overlay.rs));
  assert.strictEqual(R.outs[8].overlay.rs.st, 'board'); assert.strictEqual(R.outs[12].overlay.rs.st, 'board');
});
t('s525 차량 장면 재료: 달리면 dt.mv=1, 신호 대기로 서 있으면 mv=0, 다시 달리면 1', () => {
  const R = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 5, pressAt: 1, halt: [6, 12] });
  assert.strictEqual(R.outs[4].state.dt.mv, 1, JSON.stringify(R.outs[4].state.dt));
  assert.strictEqual(R.outs[10].state.dt.mv, 0, JSON.stringify(R.outs[10].state.dt));
  assert.strictEqual(R.outs[15].state.dt.mv, 1, JSON.stringify(R.outs[15].state.dt));
});
t('s526 차량 이동 중 오버레이: 경유지 앞 칸을 접고 내 위치(차량 이동 · 남은 거리) → 경유지(도착 예상 시각) → 그 뒤', () => {
  const R = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 5, pressAt: 1 });
  const ov = R.outs[3].overlay, c0 = ov.cells[0], c1 = ov.cells[1];
  assert.ok(ov.cur === 0 && c0.n === '내 위치' && c0.g === '차량 이동' && /k?m$/.test(c0.t), JSON.stringify(c0));
  assert.ok(c1.n === SC.NAMES[5] && /^\d\d:\d\d$/.test(c1.t) && /▸ /.test(ov.line1), JSON.stringify(c1) + ov.line1);
  const k = R.outs.findIndex(o => o.state.carDone);
  assert.ok(k > 0 && R.outs[k].overlay.cells[0].n !== '내 위치', '차량 이동이 끝나면 원래 칸으로');
});
t('s527 차로 가는 동안 경유지 뒤 시각을 미리 맞춘다: 경유지 출발 ≥ 도착 예상 + 승강장 · 뒤 칸은 시간순 · 1분마다 시각표 · 2분 전 확정', () => {
  const asked = [];
  const R = SC.run(E.rideStandby, (req) => { const q = E.rsDetourQuery(req); if (q) asked.push(req.nowMs); return q; }, { carI: 5, pressAt: 1 });
  const k = R.outs.findIndex(o => o.state.carDone);
  for (let s = 2; s < k; s++) {
    const st = R.outs[s].state, nd = st.eta.nodes, dt = st.dt;
    if (!dt || dt.le == null) continue;
    const atMs = SC.at(7, 51, 0) + s * 5000 + dt.le * 1000 + 120000, atMin = Math.floor(((atMs / 60000 + 540) % 1440));
    assert.ok(nd[5].planMin >= atMin - 1, s + ': 경유지 출발 ' + nd[5].planMin + ' < 도착+승강장 ' + atMin);
    for (let j = 6; j < nd.length; j++) if (nd[j].planMin != null && nd[j - 1].planMin != null) assert.ok(nd[j].planMin >= nd[j - 1].planMin, s + ': 시간순 ' + j);
  }
  const fxStep = R.outs.findIndex(o => (o.notes || []).some(x => /2분 전 — 다음 대중교통 시각 확정/.test(x)));
  assert.ok(fxStep > 0 && fxStep <= k, '2분 전 확정 ' + fxStep + ' / 끝 ' + k);
  const fxAt = SC.at(7, 51, 0) + fxStep * 5000;
  assert.ok(asked.filter(ms => ms < fxAt).length >= 3, '확정 전 1분마다 물음 ' + asked.length);
  assert.ok(asked.filter(ms => ms > fxAt).length <= 1, '확정 뒤에는 거의 묻지 않음 ' + JSON.stringify(asked.map(x => (x - fxAt) / 1000)));
  assert.strictEqual(R.outs[k].state.carDone.src, 'fix');
});
t('s530 도로 길을 받으면 남은 거리는 길을 따라(도로 거리 비율) · 길에서 300m 넘게 벗어나면 다시 받기 · 1분에 한 번만 묻기', () => {
  const s = SC.build(5).stops[4], lat0 = s.lat - 6000 / 111320, kx = 111320 * Math.cos(s.lat * Math.PI / 180);
  const along = []; for (let k = 0; k <= 30; k++) along.push([lat0 + (k * 200) / 111320, s.lng]);      // 차가 가는 길 그대로(남 → 북 6km) · 도로 거리 8700m(× 1.45)
  const asked = [];
  const A = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 5, pressAt: 1, to: SC.at(7, 56, 0), roadQuery: (q) => { const r = E.rsRoadQuery(q); if (r) asked.push(q.nowMs); return r; }, road: { p: along, d: 8700, s: 600 } });
  const d5 = A.outs[5].state.dt, left = 6000 - 25 * (40 / 3.6);      // 5걸음(25초) 뒤 남은 직선
  assert.ok(d5.rd && !d5.rq && Math.abs(d5.ld - (left * 1.45 - 12)) < 60, '길 따라 남은 거리 ' + d5.ld + ' ~ ' + Math.round(left * 1.45));
  assert.strictEqual(asked.length, 1, '길을 받은 뒤에는 다시 묻지 않음 ' + asked.length);
  const east = along.map(p => [p[0], p[1] + 2000 / kx]);      // 2km 옆으로 비켜 난 길 → 벗어남
  const B = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 5, pressAt: 1, to: SC.at(7, 54, 0), roadQuery: E.rsRoadQuery, road: { p: east, d: 8700, s: 600 } });
  const b3 = B.outs[3].state.dt;
  assert.ok(b3.rq === 1 && Math.abs(b3.ld - (6000 - 15 * 40 / 3.6 - 12) * 1.35) < 60, '벗어나면 직선 × 1.35 · 다시 받기 표시 ' + JSON.stringify({ rq: b3.rq, ld: b3.ld }));
  assert.ok(B.outs.slice(0, 12).filter(o => (o.notes || []).some(x => /길에서 벗어남/.test(x))).length === 1, '벗어남 알림은 한 번');
});
t('s530 차로 가는 동안 경유지부터 뒤 시각은 맞춰 둔 계획 시각(시간순 · 같은 시각으로 뭉치지 않음)', () => {
  const R = SC.run(E.rideStandby, E.rsDetourQuery, { carI: 5, pressAt: 1, to: SC.at(7, 56, 0) });
  for (let k = 2; k < R.outs.length; k++) {
    const st = R.outs[k].state; if (!st.dt) continue;
    const em = st.etaMs; for (let j = 6; j < em.length; j++) assert.ok(em[j] > em[j - 1], k + ': ' + j + ' 시간순 ' + em.slice(5).map(x => new Date(x + 9 * 3600e3).toISOString().slice(11, 16)).join(' '));
  }
});
// s531: 한번 받은 도로는 경유지마다 저장해 두고, 지금 위치가 그 길에서 150m 안이면 다시 받지 않고 쓴다
const mkDB = () => { const m = new Map(); return { m, prepare: (sql) => ({ bind: (...a) => ({ first: async () => /SELECT/.test(sql) ? (m.has(a[0]) ? { v: m.get(a[0]) } : null) : null, run: async () => { if (/INSERT/.test(sql)) m.set(a[0], a[1]); else if (/UPDATE/.test(sql)) m.set(a[2], a[0]); } }), run: async () => {} }) }; };
const roadP = [[37.5955, 126.6735], [37.58, 126.68], [37.565, 126.70], [37.5381, 126.7186]];
const runAsync = async () => {
  const day = 86400000, now = Date.UTC(2026, 11, 11);
  assert.strictEqual(E.rsRoadKey([37.538149, 126.718611]), 'road:37.5381,126.7186');
  assert.ok(E.rsRoadPick([{ d: 9940, s: 900, p: roadP, t: now }], [37.5801, 126.6803], now), '길 위(출발점 아님)에서도 저장된 길 사용');
  assert.ok(!E.rsRoadPick([{ d: 9940, s: 900, p: roadP, t: now }], [37.60, 126.72], now), '길에서 멀면 사용 안 함');
  assert.ok(!E.rsRoadPick([{ d: 9940, s: 900, p: roadP, t: now - 61 * day }], [37.58, 126.68], now), '60일 넘은 길 버림');
  let L = []; for (let k = 0; k < 10; k++) L = E.rsRoadPut(L, { d: 1000 + k, s: 100, p: roadP }, now + k);
  assert.strictEqual(L.length, 8); assert.strictEqual(L[0].d, 1009);
  const og = global.fetch; let calls = 0;
  global.fetch = async () => { calls++; return { ok: true, json: async () => ({ code: 'Ok', routes: [{ distance: 9940, duration: 900, geometry: { coordinates: roadP.map(x => [x[1], x[0]]) } }] }) }; };
  try {
    const env = { DB: mkDB() }, q1 = { i: 5, a: [37.5955, 126.6735], b: [37.5381, 126.7186] };
    const x1 = await E.rsRoadGet(env, q1, now); assert.ok(x1 && x1.d === 9940 && calls === 1, 'first fetch');
    const x2 = await E.rsRoadGet(env, { i: 5, a: [37.5651, 126.7001], b: q1.b }, now + 1000); assert.ok(x2 && x2.d === 9940 && calls === 1, '저장된 길 재사용(받지 않음)');
    await E.rsRoadGet(env, { i: 5, a: [37.62, 126.65], b: q1.b }, now + 2000); assert.strictEqual(calls, 2, '길 밖이면 새로 받음');
    assert.strictEqual(JSON.parse(env.DB.m.get('road:37.5381,126.7186')).length, 2);
    const x3 = await E.rsRoadGet({}, q1, now); assert.ok(x3 && calls === 3, 'DB 없으면 그냥 받음');
    const bad = { DB: { prepare: () => ({ run: async () => { throw new Error('x'); }, bind: () => ({ first: async () => { throw new Error('x'); }, run: async () => { throw new Error('x'); } }) }) } };
    const x4 = await E.rsRoadGet(bad, q1, now); assert.ok(x4 && calls === 4, 'DB 오류면 그냥 받음');
    pass++; console.log('  ok  ', 's531 도로 길 저장 · 재사용 · 8개 · 60일 · DB 없거나 오류면 그냥 받기');
  } catch (e) { fail++; console.log('  FAIL', 's531 도로 길 저장', '\n      ', String(e && e.stack).split('\n').slice(0, 3).join(' | ')); }
  finally { global.fetch = og; }
};
runAsync().then(() => { console.log('ride_car: pass ' + pass + ' fail ' + fail); process.exit(fail ? 1 : 0); });
