// s526 차량 이동이 포함되면 브리핑(안내 글) 구간도 '내 위치 → 경유지 차량 이동' + 남은 대중교통으로. 실행: node test/car_brief_s526.test.js
'use strict';
const assert = require('assert'), path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hcards.js')), HB = require(path.join(__dirname, '..', 'engine', 'home-brief.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.stack).split('\n').slice(0, 3).join(' | ')); } };
const rt = {
  segs: [{ type: 2, line: '75', from: '이음대로.대성베르힐', to: '아라역1번출구', min: 12 }, { type: 1, line: '인천1호선', from: '아라', to: '계양', min: 5 },
    { type: 1, line: '공항철도', from: '계양', to: '김포공항', min: 7 }, { type: 1, line: '서해선', from: '김포공항', to: '시우', min: 45 }],
  stns: [['이음대로.대성베르힐', '검단로', '아라역1번출구'], ['아라', '계양'], ['계양', '김포공항'], ['김포공항', '원종', '부천종합운동장', '소사', '시흥대야', '신천', '신현', '시흥시청', '시흥능곡', '달미', '선부', '초지', '시우']]
};
const rn = (name, line, s) => ({ nodes: Object.assign([], { 7: { name, lineName: line } }), car: { n: name + '역', on: true, mv: true, i: 7, s } });
t('구간 중간 경유지(서해선 시흥능곡): 차량 이동 + 시흥능곡부터 서해선', () => {
  const o = H.hcCarSegs(rt, rn('시흥능곡', '서해선', 2220));
  assert.strictEqual(o.length, 2); assert.deepStrictEqual([o[0].type, o[0].to, o[0].min], [5, '시흥능곡', 37]);
  assert.ok(o[1].line === '서해선' && o[1].from === '시흥능곡' && o[1].to === '시우' && o[1].stops === 4, JSON.stringify(o[1]));
});
t('환승역 경유지(계양 · 공항철도 승차): 그 구간부터 남는다', () => {
  const o = H.hcCarSegs(rt, rn('계양', '공항철도', 480));
  assert.deepStrictEqual(o.map(s => s.type === 5 ? 'car' : s.line), ['car', '공항철도', '서해선']);
});
t('못 찾으면 그대로(null)', () => { assert.strictEqual(H.hcCarSegs(rt, rn('없는역', '서해선', 60)), null); });
t('브리핑 글: 내 위치에서 경유지까지 차량 이동 · 환승 수에서 뺀다', () => {
  const o = HB.homeBrief({ from: '내 위치', to: '시우', compact: true, mins: 40, nowMs: Date.UTC(2026, 11, 11, 1, 0), segs: H.hcCarSegs(rt, rn('시흥능곡', '서해선', 2220)) });
  const js = JSON.stringify(o.paras);
  assert.ok(/내 위치에서 .*시흥능곡.*까지 차량 이동\. \(약 37분\)/.test(js) && /"없고"/.test(js) && !/이음대로/.test(js), js.slice(0, 400));
});
console.log('car_brief_s526: pass ' + pass + ' fail ' + fail);
process.exit(fail ? 1 : 0);
