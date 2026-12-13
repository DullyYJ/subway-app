// s536 (YJ 12-14: "역간 걸리는 시간은 고정 — 간격 고정은 아직 지나지 않은 역에, 실제 타고 갈 때는 예전처럼 GPS 영점으로"):
//   아라 06:18 → 계양 06:22 → 귤현 06:24 → 박촌 06:27. 계양을 GPS 로 06:20 에 지났다고 잡혀도(지난 역은 그 시각 그대로) 아직 안 지난 귤현 · 박촌은 계양 + 시각표 간격(2분 · 3분)보다 이르지 않다.
// 실행: node test/s536_fix_gap.test.js
'use strict';
const assert = require('assert'), path = require('path');
const { rideEta } = require(path.join(__dirname, '..', 'engine', 'ride-eta.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.message).split('\n').slice(0, 3).join(' | ')); } };
const DAY = Date.parse('2026-12-14T00:00:00+09:00'), at = (h, m, s) => DAY + ((h * 60 + m) * 60 + (s || 0)) * 1000;
const nodes = [{ name: '아라2동', isOrigin: true }].concat([['아라', 378], ['계양', 382], ['귤현', 384], ['박촌', 387], ['임학', 389]].map(([n, m]) => ({ name: n, isSub: true, lineName: '인천1호선', planMin: m })));
const run = (passes, now) => rideEta({ nowMs: now, nodes, passes, boarded: true, tzOffsetMin: 540, timetableFirst: true });
t('계양을 06:20 에 지난 것으로 잡혀도 귤현은 06:22 이후 · 박촌은 귤현 + 3분 이후', () => {
  const r = run([{ idx: 1, ms: at(6, 18, 20), src: 'gps' }, { idx: 2, ms: at(6, 20, 10), src: 'gps' }], at(6, 20, 30));
  assert.ok(r.etaMs[3] - r.etaMs[2] >= 2* 60000 - 15000, '계양→귤현 ' + r.arr.slice(2, 4).join('→'));
  assert.ok(r.etaMs[4] - r.etaMs[3] >= 3* 60000 - 15000, '귤현→박촌 ' + r.arr.slice(3, 5).join('→'));
  assert.ok(r.etaMs[5] - r.etaMs[4] >= 2* 60000 - 15000, '박촌→임학 ' + r.arr.slice(4, 6).join('→'));
});
t('지난 역(GPS 영점으로 잡힌 계양)은 그 시각 그대로 — 간격 고정이 지난 역을 밀지 않는다', () => {
  const r = run([{ idx: 1, ms: at(6, 18, 20), src: 'gps' }, { idx: 2, ms: at(6, 20, 10), src: 'gps' }], at(6, 20, 30));
  assert.ok(Math.abs(r.etaMs[2] - at(6, 20, 10)) < 90000, '계양 ' + r.arr[2]);
});
t('열차가 늦으면(계양 06:24 통과) 뒤 역은 그만큼 밀린다', () => {
  const r = run([{ idx: 1, ms: at(6, 18, 20), src: 'gps' }, { idx: 2, ms: at(6, 24, 20), src: 'gps' }], at(6, 24, 40));
  assert.ok(r.etaMs[3] >= at(6, 26, 0), '귤현 ' + r.arr[3]);
});
console.log('\ns536_fix_gap: ' + pass + ' 통과 / ' + fail + ' 실패');
process.exit(fail ? 1 : 0);
