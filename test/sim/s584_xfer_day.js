'use strict';
// s584 — 지하철 → 지하철 환승(인천1호선 계산 → 부평구청 → 7호선 상동): 앞 열차가 늦으면 뒤 열차는 시각표의 다음 열차로만 바뀌는지 본다.  실행: node test/sim/s584_xfer_day.js
const path = require('path'), ROOT = path.join(__dirname, '..', '..'), E = (m) => require(path.join(ROOT, 'engine', m));
const { ntCreate } = E('next-train.js'), D = E('next-train-data.js'), W = require(path.join(ROOT, 'test/helpers/nt_load'))(), B = require(path.join(ROOT, 'test/fixtures/tt_bundle.json'));
const RS = E('ride-start.js'), SB = E('ride-standby.js'), RES = E('result.js');
const nt = ntCreate(Object.assign({}, B.data || B, { _INCHEON_TT: D.NT_INCHEON_TT, STNORDER: D.NT_STNORDER }));
const DAY = Date.parse('2026-12-29T00:00:00+09:00'), T = (h, m, s) => DAY + ((h * 60 + m) * 60 + (s || 0)) * 1000, hms = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(11, 19);
const A = [['계산', 37.5432, 126.7284, 0], ['경인교대입구', 37.5383, 126.7226, 120], ['작전', 37.5303, 126.7225, 210], ['갈산', 37.5171, 126.7216, 330], ['부평구청', 37.5088, 126.7205, 450]];
const C = [['부평구청', 37.5083, 126.7210, 0], ['굴포천', 37.5070, 126.7313, 120], ['삼산체육관', 37.5064, 126.7422, 240], ['상동', 37.5058, 126.7533, 360]];
const leg = (l, s0, nm) => ({ trafficType: 1, lane: [{ name: nm }], sectionTime: Math.round(l[l.length - 1][3] / 60), distance: 4000, startName: l[0][0], endName: l[l.length - 1][0], startSec: s0, arriveSec: s0, endSec: s0 + l[l.length - 1][3], stopSec: l.map(x => s0 + x[3]), passStopList: { stations: l.map(x => ({ stationName: x[0], y: x[1], x: x[2] })) } });
function run(o) {
  const XW = 180, p = { info: { totalTime: 18, transferCount: 1, pathType: 1, tab: 'fast' }, subPath: [{ trafficType: 3, sectionTime: 3, distance: 200, startSec: 0, arriveSec: 0, endSec: 180 }, leg(A, 180, '인천1호선'), { trafficType: 3, sectionTime: 3, distance: 200, startSec: 630, arriveSec: 630, endSec: 810 }, leg(C, 810, '7호선'), { trafficType: 3, sectionTime: 1, distance: 50, startSec: 1170, arriveSec: 1170, endSec: 1230 }] };
  W.ntAttachPath(nt, p, o.search, true, null, null);
  const data = { result: { path: [p] } }, facts = (now, x) => Object.assign({ data, tab: 'fast', a: '내 위치', b: '상동', bt: null, rb: o.search, now, tz: 540, th: 'pastel', tp: 1 }, x || {});
  const s0 = RS.rideStart({ cap: 29 }, facts(o.search)); if (!s0.ok) throw new Error(s0.msg);
  let st = JSON.parse(JSON.stringify(s0.state)), bl = null; const nd = st.eta.nodes, dep = SB.rsTtList(st, 1, o.search).filter(x => x >= o.search + 180000)[0] + o.late * 1000;
  const alight = dep + 450000, l2 = SB.rsTtList(st, 6, o.search), dep2 = (o.train2 ? T(...o.train2) : l2.filter(x => x >= alight + XW * 1000)[0]) + 20000;
  const at = (l, d, ms) => { for (let i = 1; i < l.length; i++) if (ms < d + l[i][3] * 1000) { const f = Math.min(1, (ms - d - l[i - 1][3] * 1000) / ((l[i][3] - l[i - 1][3]) * 1000 - 25000)); return [l[i - 1][1] + (l[i][1] - l[i - 1][1]) * f, l[i - 1][2] + (l[i][2] - l[i - 1][2]) * f]; } return [l[l.length - 1][1], l[l.length - 1][2]]; };
  const pos = (ms) => ms < dep ? [A[0][1], A[0][2]] : ms < alight ? at(A, dep, ms) : ms < dep2 ? [C[0][1], C[0][2]] : at(C, dep2, ms);
  const near = (ms) => { const q = pos(ms); return A.concat(C).some(s => Math.hypot((s[1] - q[0]) * 111320, (s[2] - q[1]) * 88000) < 200); };
  const rows = []; let seed = 5, last = '';
  for (let ms = o.search; ms <= dep2 + 420000; ms += 5000) {
    const fx = []; for (let t = ms - 4000; t <= ms; t += 1000) if (near(t)) { const q = pos(t); seed = seed * 16807 % 2147483647; const j = (seed % 1000 / 1000 - .5) * 14 / 111320; fx.push([t, q[0] + j, q[1] - j, 15]); }
    const rq = { nowMs: ms, fixes: fx, state: st }; if (bl) { rq.bl = bl; bl = null; }
    const rq0 = o.rec ? JSON.parse(JSON.stringify(rq)) : null; if (o.acts && o.acts.length && ms >= o.acts[0][0]) { rq.act = o.acts.shift()[1]; if (rq0) rq0.act = rq.act; } const out = SB.rideStandby(rq); if (o.rec) o.rec(rq0, out); st = JSON.parse(JSON.stringify(out.state));
    if (out.ask && out.ask.kind === 'boardlive') { const q = out.ask.body, r = SB.rsBlTable(q, nt); bl = { ok: true, kind: q.kind, i: q.i, ms: r ? r.ms : null, src: 'table', at: ms, fromMs: q.fromMs, allowEarlier: q.allowEarlier, maxWait: q.maxWait }; }
    const s = (st.wait ? 'wait' : st.xw ? 'xw  ' : 'ride') + ' ' + out.arr.slice(1).map((v, i) => nd[i + 1].name.slice(0, 3) + v).join(' ');
    if (s !== last) rows.push(hms(ms) + ' ' + s); last = s;
    if (out.done) break;
  }
  return { rows, dep, dep2, alight, l2, l1: SB.rsTtList(s0.state, 1, o.search), st };
}
module.exports = { run, T, hms };
if (require.main === module) for (const [n, o] of [['정시', { search: T(7, 50), late: 20 }], ['앞 열차 5분 늦음', { search: T(7, 50), late: 300 }], ['앞 열차 2분 늦음', { search: T(7, 50), late: 120 }]]) { const r = run(o); console.log('\n== ' + n, '출발 ' + hms(r.dep), '하차 ' + hms(r.alight), '환승 출발 ' + hms(r.dep2), '| 7호선 ' + r.l2.map(x => hms(x).slice(0, 5)).slice(0, 14).join(' ')); r.rows.forEach(x => console.log(x)); }
