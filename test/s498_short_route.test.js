// s498 (YJ 12-06: 주안→동암→부평 처럼 3정거장 이내 경로는 탑승하자마자 '부평까지 2정거장' 안내 · 무지개 테두리 · 하차 추천이 뜨던 것)
//   짧은 경로(교통 노드 수 - 1 이 3 이하): 2정거장 전 단계(알림·테두리·글)가 없고 '전 정거장'부터 안내, 하차 추천은 내지 않는다. 긴 경로는 예전 그대로.
// 실행: node test/s498_short_route.test.js
'use strict';
const assert = require('assert');
const path = require('path');
const { rideStandby, rsAlerts } = require(path.join(__dirname, '..', 'engine', 'ride-standby.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.message).split('\n')[0]); } };
const DAY = Date.parse('2026-12-06T00:00:00+09:00');
const at = (h, m, s) => DAY + ((h * 60 + m) * 60 + (s || 0)) * 1000;
const LAT = 37.5, LNG0 = 126.9, DL = 0.0137;
// 1호선 한 노선 N개 역(노드 1..N). 계획: 노드 n = 12:50 + 2(n-1)분. 목적지 = 마지막 노드.
function mk(N, rcAd) {
  const nd = [{ name: '출발', isOrigin: true }], cells = [], map = [], stops = [], seq = [];
  for (let i = 1; i <= N; i++) {
    const pl = 12 * 60 + 50 + 2 * (i - 1);
    nd.push({ name: 'S' + (i - 1), isSub: true, lineName: '1호선', planMin: pl });
    cells.push({ n: 'S' + (i - 1), t: '--:--', dc: '#336699', dk: 1, m: 'S' + (i - 1) + '(이동중)' }); map.push(i);
    stops.push({ i: i, lat: LAT, lng: LNG0 + DL * (i - 1), arrMs: DAY + pl * 60000, pass: true, fin: i === N }); seq.push(i);
  }
  const st = { v: 1, tripSig: 'X498', eta: { nodes: nd, passes: [{ idx: 1, ms: at(12, 50, 0), src: 'gps' }], boarded: true, notDeparted: false, timetableFirst: true, tzOffsetMin: 540 },
    stops: stops, trail: [], cfg: { targets: [{ seqPos: N - 1, nodeIdx: N, name: 'S' + (N - 1), kind: 'dest' }], seq: seq, allowed: {}, destName: 'S' + (N - 1) }, fired: {},
    ovl: { cells: cells, map: map, base: 0, theme: { bg: '#fff', fg: '#111', sub: '#888' } } };
  if (rcAd) st.rcAd = rcAd;
  return st;
}
function run(N, rcAd) {
  let st = mk(N, rcAd); const rows = [];
  for (let ms = at(12, 50, 10); ms <= at(13, 5, 0); ms += 5000) {
    const r = rideStandby({ nowMs: ms, fixes: [], state: JSON.parse(JSON.stringify(st)) }); st = r.state;
    if (r.overlay && r.overlay.active) rows.push({ ms: ms, o: r.overlay, a: r.alert, reco: r.reco, st: st });
  }
  return rows;
}
const uniq = (rows, f) => rows.map(f).filter((x, i, a) => i === 0 || x !== a[i - 1]);
const AD = { at: at(12, 49, 0), a: '김초밥', b: '10도라 점심은 초밥', m: '', go: '', ch: 0 };

t('3노드(2정거장) 경로: 오버레이 단계에 2가 없고 "2정거장 남았어요" 글이 없다 · 전 정거장에서 1', () => {
  const rows = run(3);
  assert.ok(rows.length > 20);
  assert.ok(rows.every(r => r.o.alert !== 2), '단계 ' + uniq(rows, r => r.o.alert).join(','));
  assert.ok(rows.every(r => !/2정거장/.test(r.o.banner || '')), uniq(rows, r => r.o.banner).join(' | '));
  assert.ok(rows.some(r => r.o.alert === 1), '전 정거장에서 단계 1');
});
t('3노드 경로: 탑승역에서는 알림이 하나도 울리지 않고, 전 정거장에서 곧 하차 · 도착 순', () => {
  const rows = run(3), al = rows.filter(r => r.a).map(r => r.a.title);
  assert.deepStrictEqual(al, ['곧 하차', '곧 목적지 도착']);      // s499: 이 시험은 GPS 좌표 없이 시각표로만 따라가므로 도착은 '곧 목적지 도착'
});
t('4노드(3정거장) 경로도 같은 규칙', () => {
  const rows = run(4), al = rows.filter(r => r.a).map(r => r.a.title);
  assert.deepStrictEqual(al, ['곧 하차', '곧 목적지 도착']);      // s499: 이 시험은 GPS 좌표 없이 시각표로만 따라가므로 도착은 '곧 목적지 도착'
  assert.ok(rows.every(r => r.o.alert !== 2));
});
t('5노드(4정거장) 경로는 예전 그대로: 2정거장 전 알림 · 단계 2 · 글', () => {
  const rows = run(5), al = rows.filter(r => r.a).map(r => r.a.title);
  assert.deepStrictEqual(al, ['목적지 2정거장 전', '곧 하차', '곧 목적지 도착']);      // s499: 이 시험은 GPS 좌표 없이 시각표로만 따라가므로 도착은 '곧 목적지 도착'
  assert.ok(rows.some(r => r.o.alert === 2) && rows.some(r => /2정거장/.test(r.o.banner || '')));
});
t('하차 추천: 3정거장 이내 경로는 카드(reco 줄)도 알림(reco.fire)도 없고, 긴 경로는 예전처럼 나온다', () => {
  const rs = run(3, AD);
  assert.ok(rs.every(r => !(r.o.rows && r.o.rows.reco && r.o.rows.reco.on)) , '추천 카드가 떴다');
  assert.ok(rs.every(r => !(r.reco && r.reco.fire)), '추천 알림이 났다');
  const rl = run(8, AD);
  assert.ok(rl.some(r => (r.o.rows && r.o.rows.reco && r.o.rows.reco.on) || (r.reco && r.reco.fire)), '긴 경로 추천이 사라졌다(회귀)');
});
t('rsAlerts 직접: 환승 구간이 짧아도 전체가 길면 환승 2정거장 전은 그대로(짧은 경로 규칙은 경로 전체 기준)', () => {
  const cfg = { targets: [{ seqPos: 2, nodeIdx: 2, name: 'X', kind: 'transfer', nextLine: '2호선' }, { seqPos: 6, nodeIdx: 6, name: 'Y', kind: 'dest' }], seq: [0, 1, 2, 3, 4, 5, 6], allowed: {} };
  assert.strictEqual(rsAlerts(cfg, {}, 0, [], 0).alert.title, '환승 2정거장 전');
});

console.log('\ns498_short_route: pass ' + pass + ' fail ' + fail);
process.exit(fail ? 1 : 0);
