// s498 (YJ 12-06: 급행은 급행이라고 표시해 줘) — 급행 열차 구간에 '급행'이 붙는다. 일반 열차 · 급행·일반 섞인 구간 · 버스는 그대로.
// 실행: node test/s498_express.test.js
'use strict';
const assert = require('assert');
const path = require('path');
const E = (n) => require(path.join(__dirname, '..', 'engine', n));
const { resConvertPath } = E('result.js'), { rheadTrackScreen } = E('rhead.js'), { homeBrief } = E('home-brief.js');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.message).split('\n')[0]); } };
const stn = (n, i) => ({ stationName: n, x: 126.7 + i * 0.01, y: 37.47 + i * 0.01 });
const sub = (extra) => Object.assign({ trafficType: 1, sectionTime: 7, lane: [{ name: '1호선' }], passStopList: { stations: [stn('주안', 0), stn('동암', 1), stn('부평', 2)] } }, extra || {});
const path1 = (sp) => ({ info: { totalTime: 9, totalDistance: 9000, transferCount: 0 }, subPath: [sp] });

t('시각표 계획(ttx)의 열차가 전부 급행이면 svc=express · 하나라도 일반이면 아님', () => {
  assert.strictEqual(resConvertPath(path1(sub({ ttx: { trains: [{ tn: 'E1', x: 1, i0: 0, i1: 2 }] } }))).sections[0].svc, 'express');
  assert.strictEqual(resConvertPath(path1(sub({ ttx: { trains: [{ tn: 'E1', x: 1, i0: 0, i1: 1 }, { tn: 'C1', x: 0, i0: 1, i1: 2 }] } }))).sections[0].svc, '');
  assert.strictEqual(resConvertPath(path1(sub({ ttx: { trains: [{ tn: 'C1', x: 0, i0: 0, i1: 2 }] } }))).sections[0].svc, '');
});
t('시각표 없이 급행 대기(xpWaitSec)가 잡힌 구간은 express · 갈아타기(trainChanges)가 있으면 아님 · 일반 지하철·버스는 빈 값', () => {
  assert.strictEqual(resConvertPath(path1(sub({ xpWaitSec: 180 }))).sections[0].svc, 'express');
  assert.strictEqual(resConvertPath(path1(sub({ xpWaitSec: 180, trainChanges: [{ at: '동암', idx: 1, to: 'local' }] }))).sections[0].svc, '');
  assert.strictEqual(resConvertPath(path1(sub())).sections[0].svc, '');
  assert.strictEqual(resConvertPath(path1({ trafficType: 2, sectionTime: 10, lane: [{ busNo: '8' }], xpWaitSec: 100, passStopList: { stations: [stn('a', 0), stn('b', 1)] } })).sections[0].svc, '');
});
t('홈 안내문: 급행이면 "1호선 급행 탑승 후" · 일반이면 예전 글', () => {
  const mk = (svc) => JSON.stringify(homeBrief({ compact: true, from: '주안', to: '부평', hour: 11, mins: 9, segs: [{ type: 1, line: '1호선', from: '주안', to: '부평', min: 7, svc: svc }], nowMs: Date.UTC(2026, 11, 6, 2, 19), arrMs: Date.UTC(2026, 11, 6, 2, 25) }));
  assert.ok(/ 급행 탑승 후 /.test(mk('express')), '급행 문구가 없다');
  assert.ok(!/급행/.test(mk('')) && / 탑승 후 /.test(mk('')), '일반 문구가 달라졌다');
});
t('경로 타임라인 칸: 급행 구간의 승차역 칸 노선 글에 "급행" · 일반은 그대로', () => {
  const facts = (sv) => ({ lv: null, secs: [{ ty: 1, nm: '1호선', du: 420, di: 0, ss: 0, es: 420, sts: [0, 180, 420], tc: null, sv: sv, st: [['주안'], ['동암'], ['부평']] }], xf: null, bt: null, rb: null, now: Date.UTC(2026, 11, 6, 2, 19), sw: [], tz: 540, th: 'dark', me: null, ra: '' });
  const scr = (sv) => JSON.stringify(rheadTrackScreen(facts(sv)));
  const ex = scr('express'), lo = scr('');
  assert.ok(ex.indexOf('1호선 급행') > 0, '급행 칸 글이 없다');
  assert.ok(lo.indexOf('1호선') > 0 && lo.indexOf('급행') < 0, '일반 칸이 달라졌다');
});
console.log('\ns498_express: pass ' + pass + ' fail ' + fail);
process.exit(fail ? 1 : 0);
