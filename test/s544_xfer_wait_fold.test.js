// s544 (YJ 12-21: "환승 대기 시 바탕화면 오버레이가 안 접혀. 대기 중에 사용자가 접으면 접혔다가 해당 시간에 다시 펼쳐지게"):
//   s535 로 환승역에 닿자마자 [환승완료] 줄(board)이 뜨는데, 2분보다 먼 때 위로 쓸어 접어도(act:'close') 다시 board 로 돌아와 접히지 않았다.
//   이제 접으면 차 오기 2분 전(RS_LEAD_MS)까지 wait(알약) · 그 뒤 board 로 다시 펼친다. 2분 안에 접은 것은 예전처럼 차 시각까지 알약.
// 실행: node test/s544_xfer_wait_fold.test.js
'use strict';
const assert = require('assert');
const path = require('path');
require(path.join(__dirname, '..', 'engine', 'ride-eta.js')).RIDE_ETA_DEFAULTS.nrtEarlySec = 0;
const SB = require(path.join(__dirname, '..', 'engine', 'ride-standby.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.message).split('\n').slice(0, 4).join(' | ')); } };

const XF = require(path.join(__dirname, 'helpers', 'xfer_fold_scenario.js')).build(SB.rideStandby);
const run = XF.run;
const stAt = (R, a, b) => R.rows.filter(x => x.t >= a && x.t <= b);

console.log('환승역에 420초에 닿음(다음 차 720초) — 접지 않으면 닿자마자 [환승완료](s535 그대로)');
const N = run(420, null);
t('닿은 뒤 대기 중에는 board([환승완료]) 가 떠 있다', () => {
  const r = stAt(N, 440, 560); assert.ok(r.length && r.every(x => x.st === 'board'), JSON.stringify(r.slice(0, 5)));
});

console.log('480초에 접음(차 오기 4분 전) → 2분 전(600초)까지 알약 → 다시 펼침');
const F = run(420, 480);
t('접은 뒤 차 오기 2분 전까지는 wait(알약)', () => {
  const r = F.rows.filter(x => x.t >= 488 && x.dep != null && x.t < x.dep - 120); assert.ok(r.length >= 10 && r.every(x => x.st === 'wait'), JSON.stringify(r.filter(x => x.st !== 'wait').slice(0, 5)));
});
t('차 오기 2분 전부터 다시 board([환승완료])', () => {
  const r = F.rows.filter(x => x.dep != null && x.t >= x.dep - 120 && x.t < x.dep); assert.ok(r.length >= 10 && r.every(x => x.st === 'board' && x.bt === '환승완료'), JSON.stringify(r.slice(0, 5)));
});

console.log('520초에 펼치기(act:open)를 보내면 바로 board');
t('펼치기(open/pill)를 보내면 접힘이 풀린다', () => {
  const R = run(420, 520, 'open');
  const r = stAt(R, 524, 560); assert.ok(r.length && r.every(x => x.st === 'board'), JSON.stringify(r.slice(0, 4)));
});

console.log('2분 안(640초)에 접음 → 차 시각(720초)까지 알약, 그 뒤 다시 펼침(s229 그대로)');
const L = run(420, 640);
t('640~716초는 wait', () => {
  const r = stAt(L, 648, 716); assert.ok(r.length && r.every(x => x.st === 'wait'), JSON.stringify(r.filter(x => x.st !== 'wait').slice(0, 5)));
});

console.log('\n' + pass + ' 통과 · ' + fail + ' 실패');
process.exit(fail ? 1 : 0);
