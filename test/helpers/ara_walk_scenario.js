// s543 (YJ 12-17) 시나리오: 77번 버스를 타지 않고 걸어서 아라역에 06:15 도착 → 06:18 열차 탑승 → 계양 06:22 · 귤현 06:26 · 박촌 06:29.
//   계획은 버스(아라역7번출구 06:15) → 걷기 4분 → 인천1호선 06:28. 시각표 열차 06:08 · 06:18 · 06:28 · 06:38 · 06:48.
//   opt: { line(지하철 노선 이름 — 기본 '인천 1호선'(실시간 없음) · '1호선' 이면 실시간 노선), miss(1이면 06:18 을 놓치고 06:28 탐), act('분:행동' — 예 '16.5:next:7'), until(분), rec(req, out), drop(결과 카드 경로에서 정류장 하나 뺌) }
'use strict';
const path = require('path');
const ENG = path.join(__dirname, '..', '..', 'engine');
const RS = require(path.join(ENG, 'ride-start.js'));
const T0 = Date.UTC(2026, 11, 16, 21, 0, 0), LAT = 37.59, L0 = 126.65;
const walk = (m, ss, es) => ({ trafficType: 3, sectionTime: m, distance: m * 70, startSec: ss, endSec: es });
const BUS = ['이음1로.모아미래도엘리트파크', '인천해든초등학교', '한신더휴', '아라센트럴파크', '아라중학교', '아라역7번출구'];
const SUBN = ['아라', '계양', '귤현', '박촌', '임학', '원인재'];
const busPos = i => [LAT + 0.004 * i, L0 + 0.0025 * i];
const subPos = i => [LAT + 0.022 - 0.0099 * i, L0 + 0.014];
const SUB0 = 1680;
function route(drop, line) {
  const bus = { trafficType: 2, lane: [{ busNo: '77', type: 1 }], sectionTime: 9, distance: 3000, startName: BUS[0], endName: BUS[5], startSec: 360, endSec: 900, stopSec: [360, 480, 600, 720, 820, 900],
    passStopList: { stations: BUS.map((n, i) => ({ stationName: n, y: busPos(i)[0], x: busPos(i)[1] })) } };
  const sub = { trafficType: 1, lane: [{ name: line || '인천 1호선' }], sectionTime: 44, distance: 20000, startName: '아라', endName: '원인재', startSec: SUB0, endSec: SUB0 + 2640, stopSec: [0, 240, 480, 660, 900, 2640].map(x => SUB0 + x),
    passStopList: { stations: SUBN.map((n, i) => ({ stationName: n, y: subPos(i)[0], x: subPos(i)[1] })) } };
  if (drop) { bus.passStopList.stations.splice(4, 1); bus.stopSec.splice(4, 1); }
  return { result: { path: [{ info: { totalTime: 57, transferCount: 1, pathType: 3, tab: 'fast' }, subPath: [walk(6, 0, 360), bus, walk(4, 900, 1140), walk(9, 1140, SUB0), sub, walk(1, SUB0 + 2640, SUB0 + 2700)] }] } };
}
const M = x => T0 + x * 60000;
const facts = (drop, line) => ({ data: route(drop, line), tab: 'fast', a: '아라1동 부근', b: '원인재', bt: null, rb: T0, now: T0, tz: 540, th: 'pastel' });
function run(rideStandby, opt) {
  opt = opt || {};
  const SH = opt.miss ? 10 : 0, TRAIN = [18, 22, 26, 29, 33].map(x => x + SH), origin = [LAT - 0.003, L0 - 0.002];
  const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  const pos = (ms) => {
    const m = (ms - T0) / 60000;
    if (m <= 1) return origin; if (m < 15) return lerp(origin, subPos(0), (m - 1) / 14);
    if (m < 18.3 + SH) { const j = Math.sin(ms / 7000) * 0.00004; return [subPos(0)[0] + j, subPos(0)[1] - j]; }      // 역에서 기다리는 동안 GPS 가 몇 m 씩 흔들린다
    for (let k = 0; k < TRAIN.length - 1; k++) { const a = k === 0 ? 18.3 + SH : TRAIN[k]; if (m < TRAIN[k + 1]) return lerp(subPos(k), subPos(k + 1), (m - a) / (TRAIN[k + 1] - a)); }
    return subPos(4);
  };
  const TT = [8, 18, 28, 38, 48].map(M);
  const o0 = RS.rideStart({ cap: 18 }, facts(false, opt.line));
  let st = JSON.parse(JSON.stringify(o0.state)), pend = null, last = null; const notes = [];
  const until = opt.until != null ? opt.until : 24;
  const act = opt.act ? opt.act.split(':') : null;
  for (let now = M(0); now <= M(until); now += 4000) {
    const fixes = []; for (let ft = now - 3000; ft <= now; ft += 3000) { const p = pos(ft); fixes.push([ft, p[0], p[1], 12]); }
    const req = { nowMs: now, fixes, state: JSON.parse(JSON.stringify(st)) }; if (pend) { req.bl = pend; pend = null; }
    if (act && now >= M(+act[0]) && now < M(+act[0]) + 4000) req.act = act.slice(1).join(':');
    const q = JSON.parse(JSON.stringify(req)), r = rideStandby(req); if (opt.rec) opt.rec(q, r);
    st = r.state; last = r;
    (r.notes || []).forEach(n => notes.push(Math.round((now - T0) / 1000) + ' ' + n));
    if (r.ask && r.ask.body) { const b = r.ask.body, ms = TT.find(x => x >= b.fromMs); pend = ms ? { ok: true, kind: b.kind, i: b.i, ms, src: 'table', at: b.nowMs, fromMs: b.fromMs, allowEarlier: !!b.allowEarlier, maxWait: b.maxWait } : null; }
  }
  return { st, last, notes, T0 };
}
const hm = (ms) => { const d = new Date(ms + 9 * 3600000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
module.exports = { run, facts, hm, M, T0, ARA: 7, GYE: 8 };
