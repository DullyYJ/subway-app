'use strict';
// s584 — 이용자 하루 따라가기(인천1호선 아라 → 캠퍼스타운): 검색 → 확정 → 걷기 → 대기 → (탑승 버튼) → 연착 열차 → 하차까지 5초 루프로 돌리며 화면 시각을 적는다.
//   실행: node test/sim/s584_sub_day.js [-v]     모듈: run(opt) → { rows, tl, … }
const path = require('path'), ROOT = process.env.GILDONGMU_ROOT || path.join(__dirname, '..', '..'), E = (m) => require(path.join(ROOT, 'engine', m));
const { ntCreate } = E('next-train.js'), D = E('next-train-data.js'), W = require(path.join(ROOT, 'test/helpers/nt_load'))();
const RS = E('ride-start.js'), SB = E('ride-standby.js'), RES = E('result.js');
const nt = ntCreate({ _INCHEON_TT: D.NT_INCHEON_TT, STNORDER: D.NT_STNORDER });
const DAY = Date.parse('2026-12-29T00:00:00+09:00'), T = (h, m, s) => DAY + ((h * 60 + m) * 60 + (s || 0)) * 1000;
const hms = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(11, 19), hm = (ms) => hms(ms).slice(0, 5);
const ST = '아라,37.5941,126.7130|계양,37.5715,126.7363|귤현,37.5664,126.7425|박촌,37.5535,126.7449|임학,37.5451,126.7386|계산,37.5432,126.7284|경인교대입구,37.5383,126.7226|작전,37.5303,126.7225|갈산,37.5171,126.7216|부평구청,37.5088,126.7205|부평시장,37.4985,126.7223|부평,37.4905,126.7234|동수,37.4854,126.7185|부평삼거리,37.4783,126.7105|간석오거리,37.4669,126.7079|인천시청,37.4576,126.7022|예술회관,37.4493,126.7012|인천터미널,37.4419,126.6997|문학경기장,37.4350,126.6984|선학,37.4270,126.6989|신연수,37.4180,126.6939|원인재,37.4124,126.6879|동춘,37.4047,126.6808|동막,37.3982,126.6736|캠퍼스타운,37.3882,126.6623'.split('|').map(s => { const a = s.split(','); return { stationName: a[0], y: +a[1], x: +a[2] }; });
const OFF = [0, 4.5, 6.5, 9.5, 11.5, 13.5, 15.5, 17, 19, 21, 23, 24.5, 26.5, 28.5, 30.5, 33.5, 35.5, 37, 38.5, 40, 42, 43.5, 45.5, 47.5, 50].map(m => m * 60);
const TTA = D.NT_INCHEON_TT['인천1호선']['아라']['평일하'];
function route(baseMs, walkSec) {
  const st = ST.map(s => Object.assign({}, s));
  const p = { info: { totalTime: Math.round((walkSec + 3000) / 60), transferCount: 0, pathType: 1, tab: 'fast' }, subPath: [] };
  if (walkSec) p.subPath.push({ trafficType: 3, sectionTime: Math.round(walkSec / 60), distance: Math.round(walkSec * 1.2), startSec: 0, arriveSec: 0, endSec: walkSec });
  p.subPath.push({ trafficType: 1, lane: [{ name: '인천1호선' }], sectionTime: 50, distance: 30000, startName: '아라', endName: '캠퍼스타운', startSec: walkSec, arriveSec: walkSec, endSec: walkSec + 3000, stopSec: OFF.map(o => o + walkSec), passStopList: { stations: st } });
  W.ntAttachPath(nt, p, baseMs, true, null, null);
  return { result: { path: [p] } };
}
// opt: { search, confirm, walkSec(걷는 데 걸리는 초), goAt(집을 나서는 시각), train(실제로 타는 열차 시각표 분), late(출발 연착 초), lateRide(가는 동안 더 늦는 초), press:[ms…], gpsUnder(지하에서도 신호), end }
function run(o) {
  const data = route(o.search, o.walkSec), walkM = o.walkSec * 1.2, S0 = ST[0];
  const facts = (now, extra) => Object.assign({ data, tab: 'fast', a: '내 위치', b: '캠퍼스타운', bt: null, rb: o.search, now, tz: 540, th: 'pastel', tp: 1 }, extra || {});
  const dep = DAY + o.train * 60000 + (o.late || 0) * 1000, total = 3000 + (o.lateRide || 0);
  const actAt = OFF.map(s => dep + s * 1000 * total / 3000);
  const pos = (ms) => {
    if (ms < o.goAt) return [S0.y + walkM / 111320, S0.x];
    if (ms < o.goAt + o.walkSec * 1000) return [S0.y + walkM * (1 - (ms - o.goAt) / (o.walkSec * 1000)) / 111320, S0.x];
    if (ms < dep) return [S0.y, S0.x];
    for (let i = 1; i < ST.length; i++) if (ms < actAt[i]) { const st = actAt[i] - 25000, f = ms >= st ? 1 : Math.max(0, (ms - actAt[i - 1]) / (st - actAt[i - 1])), a = ST[i - 1], b = ST[i]; return [a.y + (b.y - a.y) * f, a.x + (b.x - a.x) * f]; }
    return [ST[24].y, ST[24].x];
  };
  const near = (ms) => { const p = pos(ms); return ST.some(s => Math.hypot((s.y - p[0]) * 111320, (s.x - p[1]) * 88000) < 200); };
  const rows = [], tl = []; let seed = 7;
  const cells = (r) => { const s = RES.resultScreen({ cap: 29 }, r); let k = null; const f = (n) => { if (!n || k) return; if (n.t === 'trk') k = n; (n.kids || []).forEach(f); }; s.body.forEach(f); return k.cells.map(c => [c.n, c.t]).filter(c => /^\d\d:\d\d$/.test(c[1])); };
  for (let ms = o.search; ms < o.confirm; ms += 30000) { const c = cells(facts(ms)); tl.push({ ms, ph: 'res', c }); }
  const s0 = RS.rideStart({ cap: 29 }, facts(o.confirm, o.dp ? { dp: { fast: o.dp } } : null));
  if (!s0.ok) throw new Error(s0.error + s0.msg);
  let st = JSON.parse(JSON.stringify(s0.state)), bl = null; const press = (o.press || []).slice(), acts = (o.acts || []).slice();
  for (let ms = o.confirm; ms <= (o.end || dep + total * 1000 + 60000); ms += 5000) {
    const fx = []; for (let t = ms - 4000; t <= ms; t += 1000) if (ms < dep || o.gpsUnder || (near(t) && !(o.deaf && o.deaf(t)))) { const p = pos(t - (ms < dep && !o.lagAll ? 0 : (o.lag || 0))); seed = (seed * 16807) % 2147483647; const jx = (seed % 1000 / 1000 - .5) * 16 / 111320; fx.push([t, p[0] + jx, p[1] - jx, 15]); }
    const rq = { nowMs: ms, fixes: fx, state: st }; if (bl) { rq.bl = bl; bl = null; }
    if (acts.length && ms >= acts[0][0]) rq.act = acts.shift()[1];
    if (press.length && ms >= press[0]) { press.shift(); rq.act = 'press'; const q = SB.rsPressQuery ? SB.rsPressQuery(rq) : null; if (q) { const t2 = nt.boardTable({ line: q.line, from: q.from, to: q.to, atMin: q.atMin, baseMs: ms }), t1 = nt.boardTable({ line: q.line, from: q.from, to: q.to, atMin: q.atMin - 3, baseMs: ms }); rq.pressTT = { i: q.i, nowM: q.atMin, depMin: t2.depMin, late: t1.depMin <= q.atMin ? t1.depMin : null, dk: t2.dk }; } }
    const rq0 = o.rec ? JSON.parse(JSON.stringify(rq)) : null, out = SB.rideStandby(rq); if (o.rec) o.rec(rq0, out); if (out.error) throw new Error(out.error);
    st = JSON.parse(JSON.stringify(out.state));
    if (out.ask && out.ask.kind === 'boardlive') { const q = out.ask.body, r = SB.rsBlTable(Object.assign({}, q), nt); bl = { ok: true, kind: q.kind, i: q.i, ms: r ? r.ms : null, src: r ? r.src || 'table' : null, at: ms, fromMs: q.fromMs, allowEarlier: q.allowEarlier, maxWait: q.maxWait }; }
    const arr = out.arr || (out.eta && out.eta.arr) || [];
    const c = cells(facts(ms, { ride: { on: true }, lv: { cur: out.curIdx, pos: out.pos, arr: arr, nn: st.eta.nodes.map(n => n.name) } }));
    tl.push({ ms, ph: st.wait ? 'wait' : 'ride', c, arr, notes: out.notes, pos: out.pos, notify: out.notify, real: actAt });
  }
  return { tl, dep, actAt, st };
}
module.exports = { run, T, hm, hms, TTA, OFF, ST, route, nt, DAY };
if (require.main === module) {
  const v = process.argv.includes('-v');
  const cs = {
    '06:07 검색, 06:16 확정, 06:18 탑승': { search: T(6, 7), confirm: T(6, 16), walkSec: 240, goAt: T(6, 12), train: 378, late: 20 },
    '06:18:30 누름(201m)': { search: T(6, 7), confirm: T(6, 14), walkSec: 420, goAt: T(6, 13, 40), train: 388, late: 20, press: [T(6, 18, 50)], end: T(6, 40) },
    '3분 연착': { search: T(6, 7), confirm: T(6, 10), walkSec: 240, goAt: T(6, 11), train: 378, late: 180 },
    '집에서 늑장': { search: T(6, 7), confirm: T(6, 8), walkSec: 600, goAt: T(6, 15), train: 388, late: 0 },
  };
  for (const n in cs) {
    const r = run(cs[n]); console.log('\n== ' + n + ' 실제 출발 ' + hms(r.dep) + ' 도착 ' + hms(r.actAt[24]));
    let last = '';
    r.tl.forEach(q => { const s = q.ph + ' ' + q.c.filter((x, i) => i < 4 || i === q.c.length - 1).map(x => x[0] + x[1]).join(' '); if (s !== last || v) console.log(hms(q.ms), s, v ? (q.notes || []).join(' / ') : ''); last = s; });
  }
}
