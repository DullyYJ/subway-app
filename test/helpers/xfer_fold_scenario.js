// s544 시나리오(환승역에 일찍 닿아 기다리다 오버레이를 접는다) — test/s544_xfer_wait_fold.test.js · test/ride_local.test.js(자바 = JS) 가 함께 쓴다.
//   1호선 S0..S3(환승역) → 걷기 → 2호선 X3..X5. ARR 초에 S3 에 닿아 서 있고, actAt 초에 act('close' 접기 · 'open' 펼치기)를 보낸다.
'use strict';
const path = require('path');
const assert = require('assert');
const RS = require(path.join(__dirname, '..', '..', 'engine', 'ride-start.js'));
function build(SB) {
  const T0 = Date.UTC(2026, 10, 23, 0, 0, 0);     // 월 09:00 KST
  const LAT = 37.5, LNG0 = 126.9, DL = 0.0137;       // 역 간격 약 1.2km
  const walk = (m, ss, es) => ({ trafficType: 3, sectionTime: m, distance: m * 70, startSec: ss, endSec: es });
  // 1호선 S0..S3(2분 간격 · 8분 지점 S3=환승역) → 걷기 4분(같은 좌표) → 2호선 X3(환승역과 같은 좌표)..X5 → 걷기. 계획 승차 720초.
  function mkRoute() {
    const subA = { trafficType: 1, lane: [{ name: '수도권 1호선' }], sectionTime: 6, distance: 3600, startName: 'S0', endName: 'S3', startSec: 120, endSec: 480, stopSec: [120, 240, 360, 480],
      passStopList: { stations: [0, 1, 2, 3].map(i => ({ stationName: 'S' + i, y: LAT, x: LNG0 + DL * i })) } };
    const subB = { trafficType: 1, lane: [{ name: '수도권 2호선' }], sectionTime: 4, distance: 2400, startName: 'X3', endName: 'X5', startSec: 720, endSec: 960, stopSec: [720, 840, 960],
      passStopList: { stations: [3, 4, 5].map(i => ({ stationName: 'X' + i, y: LAT, x: LNG0 + DL * i })) } };
    const P = { info: { totalTime: 18, transferCount: 1, pathType: 1, tab: 'fast' }, subPath: [walk(2, 0, 120), subA, walk(4, 480, 720), subB, walk(2, 960, 1080)] };
    return { data: { result: { path: [P] } }, tab: 'fast', a: '출발지', b: '도착지', bt: null, rb: T0, now: T0, tz: 540, th: 'dark' };
  }
  const o0 = RS.rideStart({ cap: 18 }, mkRoute());
  assert.ok(o0.ok, 'rideStart 실패');
  const ST0 = o0.state;
  const STOPS = ST0.stops.slice().sort((a, b) => a.i - b.i);
  const PLAN = STOPS.map(s => s.arrMs);
  const NODE = { alight: 4, board: 5, dest: 7 };
  const BOARD_REL = Math.round((PLAN[4] - T0) / 1000);        // 720
  const rel = ms => Math.round((ms - T0) / 1000);


  const TT = [360, 480, 600, 720, 840, 960];
  const firstAfter = (b) => { const f = (b.fromMs - T0) / 1000; const s = TT.find(x => x >= f); return s == null ? null : { ms: T0 + s * 1000, src: 'table' }; };

  // 환승역(S3)에 ARR 초에 닿아 그대로 서 있는다. actAt 초에 오버레이를 위로 쓸어 접는다(act:'close').
  function run(ARR, actAt, act, rec) {
    const posAt = (ts) => {
      if (ts <= PLAN[0]) return [STOPS[0].lat, STOPS[0].lng];
      if (ts >= T0 + ARR * 1000) return [STOPS[3].lat, STOPS[3].lng];
      const tA = PLAN[0] + (ts - PLAN[0]) * (PLAN[3] - PLAN[0]) / Math.max(1, (T0 + ARR * 1000) - PLAN[0]);
      for (let k = 0; k < 3; k++) if (tA <= PLAN[k + 1]) { const f = (tA - PLAN[k]) / (PLAN[k + 1] - PLAN[k]); return [STOPS[k].lat + (STOPS[k + 1].lat - STOPS[k].lat) * f, STOPS[k].lng + (STOPS[k + 1].lng - STOPS[k].lng) * f]; }
      return [STOPS[3].lat, STOPS[3].lng];
    };
    let st = JSON.parse(JSON.stringify(ST0)), pend = null, sent = false; const rows = [], notes = [];
    for (let now = PLAN[0] - 120000; now <= T0 + 700000; now += 4000) {
      const fixes = []; for (let ft = now - 3000; ft <= now; ft += 3000) { const p = posAt(ft); fixes.push([ft, p[0], p[1], 12]); }
      const req = { nowMs: now, fixes: fixes, state: JSON.parse(JSON.stringify(st)) }; if (pend) { req.bl = pend; pend = null; }
      if (!sent && actAt != null && rel(now) >= actAt) { req.act = act || 'close'; sent = true; }
      const r = SB(req); if (rec) rec(req, r); st = r.state;
      (r.notes || []).forEach(n => notes.push(rel(now) + ' ' + n));
      if (r.ask && r.ask.body) { const b = r.ask.body; const a = firstAfter(b); pend = a ? { ok: true, kind: b.kind, i: b.i, ms: a.ms, src: a.src, at: b.at } : { ok: false, kind: b.kind, i: b.i, at: b.at }; }
      const rs = (r.overlay && r.overlay.rs) || r.rs || null;
      rows.push({ t: rel(now), st: rs ? rs.st : null, bt: rs ? rs.bt : '', dep: st.xw && st.xw.arrMs ? rel(st.xw.arrMs) : null });
    }
    return { rows, notes };
  }

  return { run, T0, rel };
}
module.exports = { build };
