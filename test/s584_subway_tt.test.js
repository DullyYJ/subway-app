// s584 (YJ 2026-12-28: "18분 다음 열차는 28분인데 자기 맘대로 나와. 지하철은 무조건 시간표 기준이야. 탑승 후 GPS 확인해서 밀린 시간만큼 앞으로의 도착역 시간을 뒤로 밀어서 도착시간 조정 · 역을 한 번 누르면 출발시간 변경(시간표 기반)")
//   이용자 하루를 5초씩 따라가며: ① 승차역 시각은 언제나 시각표에 있는 분 ② 탄 뒤 뒤 역은 제시간이면 시각표 그대로 · 늦으면 늦은 만큼 ③ 폰 안 엔진(자바) = 서버 JS.   실행: node test/s584_subway_tt.test.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), S = require('./sim/s584_sub_day.js'), X = require('./sim/s584_xfer_day.js'), RES = require('../engine/result.js'), RS = require('../engine/ride-start.js'), SB = require('../engine/ride-standby.js');
const { T, hm } = S; let pass = 0, fail = 0;
const t = (n, f) => { try { f(); pass++; console.log('  ok  ', n); } catch (e) { fail++; console.log('  FAIL', n, '\n      ', String(e && e.message).split('\n').slice(0, 5).join('\n       ')); } };
const lines = [], rec = (q, o) => lines.push(JSON.stringify({ fn: 'standby', in: q, out: JSON.parse(JSON.stringify(o)) }));
const legal = new Set(S.TTA.map(m => hm(S.DAY + m * 60000)));
const seq = (r, i, from) => { const o = []; r.tl.forEach(q => { if (from && q.ms < from) return; const v = q.c[i][1]; if (v !== o[o.length - 1]) o.push(v); }); return o; };
const chk = (r) => r.tl.forEach(q => assert.ok(legal.has(q.c[0][1]), S.hms(q.ms) + ' 아라 ' + q.c[0][1] + ' 은 시각표에 없다'));
t('검색하고 9분을 둬도 아라 06:18 · 탄 뒤에도 끝까지 06:18 · 계양 06:23 · 캠퍼스타운 07:08(시각표 그대로 — 한 번도 안 바뀐다)', () => {
  const r = S.run({ search: T(6, 7), confirm: T(6, 16), walkSec: 240, goAt: T(6, 12), train: 378, late: 20, rec, end: T(7, 8) }); chk(r);
  assert.deepStrictEqual([seq(r, 0), seq(r, 1), seq(r, 24)], [['06:18'], ['06:23'], ['07:08']]);
});
t('YJ 화면: 200m 밖에서 06:18:50 에 [탑승] → 못 탔다(역에 남아 있다) → 06:28 열차. 06:25 같은 시각은 한 번도 안 나온다', () => {
  const r = S.run({ search: T(6, 7), confirm: T(6, 14), walkSec: 420, goAt: T(6, 13, 40), train: 388, late: 20, press: [T(6, 18, 50)], rec, end: T(6, 40) }); chk(r);
  assert.deepStrictEqual(seq(r, 0), ['06:18', '06:28', '06:18', '06:28']); assert.strictEqual(seq(r, 24).pop(), '07:18');
  const still = r.tl.find(q => (q.notes || []).some(n => /아직 있다/.test(n))); assert.ok(still && still.ms <= T(6, 22, 5), '4분 안에 다음 열차로');
});
t('열차가 3분 늦게 오면: 승차역은 06:18 그대로 · 뒤 역은 밀린 만큼(06:23 → 06:25~26 · 07:08 → 07:10~11)', () => {
  const r = S.run({ search: T(6, 7), confirm: T(6, 10), walkSec: 240, goAt: T(6, 11), train: 378, late: 180, rec, end: T(7, 10, 30) }); chk(r);
  const af = seq(r, 0, T(6, 23)); assert.deepStrictEqual(af, ['06:18']);
  assert.ok(seq(r, 1, T(6, 23)).every(v => v === '06:25' || v === '06:26')); assert.ok(seq(r, 24, T(6, 26)).every(v => v >= '07:09' && v <= '07:11'), seq(r, 24, T(6, 26)).join());
});
t('오늘 06:47 실제 부평삼거리(정시 열차): 역 밖 200m 에서 [탑승]을 눌렀고 지하 위치가 늦거나 끊겨도 06:47 부평삼거리 · 07:08 도착 그대로 · 마커는 부평삼거리에 닿아 있거나 바로 앞', () => {
  for (const v of [{}, { lag: 40000 }, { deaf: x => x > T(6, 26) }, { deaf: () => true }, { lag: 30000, lagAll: 1 }]) {
    const r = S.run(Object.assign({ search: T(6, 7), confirm: T(6, 14), walkSec: 280, goAt: T(6, 13, 40), train: 378, late: 15, press: [T(6, 18, 55)], rec, end: T(7, 8) }, v)); chk(r);
    assert.deepStrictEqual([seq(r, 0, T(6, 19)), seq(r, 13, T(6, 19)), seq(r, 24, T(6, 19))], [['06:18'], ['06:47'], ['07:08']]);
    const q = r.tl.find(x => x.ms === T(6, 47, 20)).pos; assert.ok(q.from + q.ratio >= 13.9 && q.from + q.ratio <= 14.6, '마커 ' + q.from + '+' + q.ratio);
  }
});
t('집에서 늑장 → 06:28 열차: 타는 순간 처음 찾은 06:18 로 되돌아가지 않는다', () => {
  const r = S.run({ search: T(6, 7), confirm: T(6, 8), walkSec: 600, goAt: T(6, 15), train: 388, late: 0, rec, end: T(7, 17) }); chk(r);
  assert.deepStrictEqual(seq(r, 0, T(6, 9)), ['06:28']); assert.deepStrictEqual(seq(r, 24, T(6, 9)), ['07:18']);
});
t('결과 화면: 떠난 열차는 시각표의 다음 열차로(06:19 → 06:28) · 고른 열차(dp)는 그 열차로 · 시각표에 없는 값은 무시', () => {
  const data = S.route(T(6, 7), 240), f = (now, dp) => { const s = RES.resultScreen({ cap: 29 }, { data, tab: 'fast', a: '내 위치', b: '캠', bt: null, rb: T(6, 7), now, tz: 540, th: 'dark', tp: 1, dp: dp ? { fast: { 1: dp } } : undefined }); let k; const w = n => { if (n.t === 'trk') k = n; (n.kids || []).forEach(w); }; s.body.forEach(w); return k.cells.filter(c => /^\d\d:/.test(c.t)); };
  assert.strictEqual(f(T(6, 17))[0].t, '06:18'); assert.strictEqual(f(T(6, 19, 30))[0].t, '06:28');
  assert.deepStrictEqual([f(T(6, 8), T(6, 38))[0].t, f(T(6, 8), T(6, 38))[24].t], ['06:38', '07:28']); assert.strictEqual(f(T(6, 8), T(6, 33))[0].t, '06:18');
  const c = f(T(6, 8)); assert.ok(c.every(x => x.tp && x.tp.v === 'nd.time' && x.tp.id === '1')); assert.ok(c[5].lq && c[5].lq.f, '꾹 누르기(맛집 · 목적지)는 그대로');
});
t('결과 화면에서 고른 열차로 확정하면 역에 일찍 닿아도 그 열차(06:38)를 지킨다 · 안내 중 역을 눌러 고르기(pick)도', () => {
  const r = S.run({ search: T(6, 7), confirm: T(6, 9), walkSec: 240, goAt: T(6, 9), train: 398, late: 0, dp: { 1: T(6, 38) }, rec, end: T(6, 50) }); chk(r);
  assert.deepStrictEqual(seq(r, 0, T(6, 9)), ['06:38']);
  const q = S.run({ search: T(6, 7), confirm: T(6, 9), walkSec: 240, goAt: T(6, 9), train: 388, late: 0, acts: [[T(6, 12), 'pick:1:' + T(6, 28)]], rec, end: T(6, 50) }); chk(q);
  assert.deepStrictEqual(seq(q, 0, T(6, 9)), ['06:18', '06:28']); assert.strictEqual(seq(q, 24, T(6, 13)).pop(), '07:18');
});
t('지하철 → 지하철 환승: 앞 열차가 늦어도 갈아탈 열차는 시각표에 있는 열차로만', () => {
  for (const late of [20, 120, 300]) { const r = X.run({ search: X.T(7, 50), late, rec }), ok = new Set(r.l2.map(x => X.hms(x).slice(0, 5))), ok1 = new Set(r.l1.map(x => X.hms(x).slice(0, 5)));
    r.rows.forEach(w => { const v = w.split(' ').filter(x => /[가-힣]\d\d:\d\d$/.test(x)).map(x => x.slice(-5)); assert.ok(ok1.has(v[0]) && ok.has(v[5]), late + '초: ' + w); }); }
  const p = X.run({ search: X.T(7, 50), late: 20, acts: [[X.T(7, 52), 'pick:6:' + X.T(8, 13)]], train2: [8, 13], rec }); assert.ok(p.rows[p.rows.length - 1].includes('부평구08:13'), p.rows[p.rows.length - 1]);
});
t('폰 안 엔진(자바)이 위 걸음 전부에서 서버 JS 와 같은 답 · 같은 상태를 낸다', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 's584-')), ENV = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', LC_ALL: 'C.UTF-8', LANG: 'C.UTF-8' }), N = n => path.join(ROOT, 'native', 'shell', n + '.java');
  const src = fs.readFileSync(path.join(__dirname, 'ride_local.test.js'), 'utf8'), CORE = eval(/const CORE = (\[[^\]]+\])/.exec(src)[1]), RIDE = eval(/const RIDE = (\[[^\]]+\])/.exec(src)[1]);
  let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out].concat(CORE.concat(RIDE).map(N), [path.join(__dirname, 'java', 'RideLocalJvmTest.java')]), { env: ENV, encoding: 'utf8' }); assert.strictEqual(r.status, 0, (r.stderr || '').slice(0, 1500));
  const f = path.join(out, 'c.jsonl'); fs.writeFileSync(f, lines.join('\n') + '\n');
  r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstrict=1', '-cp', out, 'com.dullyyj.subway.RideLocalJvmTest', f], { env: ENV, encoding: 'utf8', maxBuffer: 1e8 });
  assert.ok(/ALL OK \((\d+)\)/.test(r.stdout), (r.stdout || '').slice(0, 1800) + (r.stderr || '').slice(-400));
  console.log('        걸음 ' + lines.length);
});
console.log('\ns584_subway_tt: ' + pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
