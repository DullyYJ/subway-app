// s511 차량 이동(경유지) 시나리오 — 출발점에서 경로 위 정류장 · 역(경유지)까지 누군가의 차로 가고, 거기서부터 대중교통.
//   ride-start(r.car)가 만드는 것과 같은 상태(st.dt.car · eta.carBd · 경유지만 처음 탈 정류장)로 5초 걸음을 돌린다. 지하철 경유지면 500m 안에서 시각표 질문(rsDetourQuery)에 답한다.
'use strict';
const DAY = Date.parse('2026-11-16T00:00:00+09:00');
const at = (h, m, s) => DAY + ((h * 60 + m) * 60 + (s || 0)) * 1000;
const LAT = 37.40, LNG0 = 126.64, DL = 0.0137;
// 노드: 0 출발, 1~3 버스 순환43(한진 · 선광 · 테크노파크), 4~7 인천1호선(테크노파크 · 센트럴파크 · 인천대입구 · 아라)
const NAMES = ['', '한진', '선광', '테크노파크(버스)', '테크노파크', '센트럴파크', '인천대입구', '아라'];
const PLAN = [null, 8 * 60 + 0, 8 * 60 + 4, 8 * 60 + 15, 8 * 60 + 20, 8 * 60 + 22, 8 * 60 + 24, 8 * 60 + 50];
function build(carI) {
  const nd = [{ name: '출발', isOrigin: true }], stops = [], seq = [], cells = [], map = [];
  for (let i = 1; i <= 7; i++) {
    const bus = i <= 3;
    nd.push({ name: NAMES[i], isBus: bus, isSub: !bus, lineName: bus ? '순환43' : '인천1호선', planMin: PLAN[i] });
    stops.push({ i, lat: LAT + (bus ? 0.01 : 0), lng: LNG0 + DL * (i - 1), arrMs: DAY + PLAN[i] * 60000, pass: i !== carI, fin: i === 7, bus });
    seq.push(i); cells.push({ n: NAMES[i], t: '--:--', dc: '#336699', dk: 1, m: NAMES[i] }); map.push(i);
  }
  const sub = !nd[carI].isBus;
  const eta = { nodes: nd, passes: [], boarded: true, notDeparted: false, tzOffsetMin: 540, carBd: carI };
  if (sub) { eta.timetableFirst = true; eta.boardInfo = { boardIdx: carI, line: '인천1호선', from: NAMES[carI], to: NAMES[carI + 1] }; }
  return { v: 1, tripSig: 'C1', eta, stops, trail: [], etaMs: [null].concat(PLAN.slice(1).map(m => DAY + m * 60000)),
    cfg: { targets: [{ seqPos: 6, nodeIdx: 7, name: '아라', kind: 'dest' }, { seqPos: 2, nodeIdx: 3, name: '테크노파크', kind: 'transfer', nextLine: '인천1호선' }], seq, allowed: {}, destName: '아라', waitBoard: true },
    fired: {}, notYet: {}, steps: 0, startedAt: at(7, 50, 0), dt: { i: carI, name: sub ? NAMES[carI] + '역' : NAMES[carI], at: at(7, 50, 0), car: 1 },
    ovl: { cells, map, base: 0, theme: { bg: '#fff', fg: '#111', sub: '#888' } } };
}
// 경유지에서 남쪽으로 startM 떨어진 곳에서 kmh 로 다가가 닿으면 그 자리에 선다. rec(req, out) 은 걸음마다 불린다.
function run(rideStandby, detourQuery, opt) {
  opt = opt || {}; const carI = opt.carI || 5, startM = opt.startM || 6000, kmh = opt.kmh || 40, from = opt.from || at(7, 51, 0), to = opt.to || at(8, 8, 0);
  let st = build(carI), out = null, ttAsked = 0; const s = st.stops[carI - 1], outs = [];
  let left = startM, k = 0;
  for (let ms = from; ms <= to; ms += 5000, k++) {
    if (k > 0 && !(opt.halt && k >= opt.halt[0] && k < opt.halt[1])) left = Math.max(0, left - 5 * (kmh / 3.6));      // s525: halt=[a,b) 걸음 동안은 그 자리에 선다(신호 대기)
    const req = { nowMs: ms, fixes: [[ms, s.lat - left / 111320, s.lng, 12]], state: JSON.parse(JSON.stringify(st)) };
    if (opt.pressAt != null && ms === from + opt.pressAt * 5000) req.act = 'press';      // s512: 차량 [탑승]
    if (opt.acts && opt.acts[k]) req.act = opt.acts[k];                                  // s525: 걸음마다 손짓(close · open …)
    if (opt.road && rideStandby.length >= 0) { const rq = (opt.roadQuery || (() => null))(req); if (rq) req.road = Object.assign({ i: rq.i }, opt.road); }      // s530: 서버가 붙이는 도로 길
    const q = detourQuery(req);
    if (q) { ttAsked++; req.dtTT = { i: q.i, nowM: q.atMin, depMin: (q.atMin + 3) % 1440 }; }
    out = rideStandby(JSON.parse(JSON.stringify(req)));
    if (opt.rec) opt.rec(req, out);
    outs.push(out); st = out.state;
  }
  return { st, outs, ttAsked };
}
module.exports = { run, build, at, DAY, NAMES, PLAN };
