'use strict';
// s498 실제 가상 시뮬 — 가상 세계(걸어서 역 → 승강장 대기 → 탑승 → 지하 GPS 끊김 → 하차)에서 5초 루프로 엔진을 돌려
// 하차 안내(알림 · 무지개 테두리 단계 · 오버레이 글) · 하차 추천이 언제 나왔는지를 진짜 열차 위치와 맞춰 본다.
// 실행: node test/sim/real_sim.js [--rec 파일.jsonl] [--filter 정규식] [--out 결과.json]   (s498·s499 — 68건 · 수 분)
//   다른 사본을 재려면 GILDONGMU_ROOT=<저장소> node test/sim/real_sim.js
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(process.env.GILDONGMU_ROOT || path.join(__dirname, '..', '..'));
process.env.GILDONGMU_ROOT = ROOT;
const M = require(path.join(ROOT, 'test', 'sim', 'multimodal_sim.js'));
const { T, hms, RT, RT2, NR, BUS, E } = M;
const { rideStandby, rsBoardLive } = E;
const args = process.argv.slice(2), OUT = args.indexOf('--out') >= 0 ? args[args.indexOf('--out') + 1] : null, REC = args.indexOf('--rec') >= 0 ? args[args.indexOf('--rec') + 1] : null, FIL = args.indexOf('--filter') >= 0 ? new RegExp(args[args.indexOf('--filter') + 1]) : null;
const clone = (o) => JSON.parse(JSON.stringify(o));

// multimodal_sim 의 세계 · 상태 · 가짜 서버를 그대로 빌려 쓴다(run 은 상태를 못 바꾸므로 루프만 새로)
const src = fs.readFileSync(path.join(ROOT, 'test', 'sim', 'multimodal_sim.js'), 'utf8');
const sandbox = {}; new Function('module', 'require', 'exports', '__dirname', 'process', src + '\nmodule.exports.__in = { buildWorld, initState, installMocks, mockEnv, SIM };')(sandbox, require, {}, path.join(ROOT, 'test', 'sim'), process);
const { buildWorld, initState, installMocks, mockEnv, SIM } = sandbox.exports ? sandbox.exports.__in : sandbox.__in || {};

const cut = (L, n) => { L.stops = L.stops.slice(0, n); return L; };
function ovlOf(W) {
  const cells = [], map = [];
  W.nodes.forEach((n, i) => { if (!i) return; cells.push({ n: n.name, t: '--:--', dc: '#336699', dk: 1, m: n.name + '(이동중)' }); map.push(i); });
  return { cells: cells, map: map, base: 0, theme: { bg: '#fff', fg: '#111', sub: '#888' } };
}

async function sim(sc) {
  const W = buildWorld(sc.spec); installMocks(W);
  const env = mockEnv();
  let st = initState(W);
  st.ovl = ovlOf(W);
  if (sc.rcAt) st.rcAd = { at: sc.rcAt, a: '김초밥', b: '점심은 초밥', m: '', go: '', ch: 0 };
  if (sc.allowed) st.cfg.allowed = sc.allowed;
  let now = W.t0, last = now - 1, pending = null;
  const ev = { alerts: [], lv: [], banner: [], reco: [], recoCard: [], done: null, steps: 0 };
  const destT = W.truthArr[W.nodes.length - 1], endBy = destT + 7 * 60000;
  const rec = [];
  while (now <= endBy) {
    SIM.now = now;
    const fx = (sc.gpsOff && sc.gpsOff(now)) ? [] : W.fixesBetween(last, now);
    const req = { nowMs: now, fixes: fx, state: clone(st) };
    if (pending) { req.bl = pending; pending = null; }
    const pre = REC ? clone(req) : null;
    const r = rideStandby(req);
    if (r.error) throw new Error(r.error);
    if (REC) rec.push(JSON.stringify({ fn: 'standby', in: pre, out: clone(r) }));
    ev.steps++; last = now; st = r.state;
    if (r.ask) pending = await rsBoardLive(env, clone(r.ask.body));
    const seg = W.segAt(now), tag = seg.type + (seg.j != null ? seg.j : '') + '/L' + seg.leg;
    if (r.alert) ev.alerts.push({ t: now, type: r.alert.type, title: r.alert.title, body: r.alert.body, tag });
    const o = r.overlay;
    if (o && o.active) {
      const lv = o.alert || 0; if (!ev.lv.length || ev.lv[ev.lv.length - 1].v !== lv) ev.lv.push({ t: now, v: lv, tag });
      const b = o.banner || ''; if (!ev.banner.length || ev.banner[ev.banner.length - 1].v !== b) ev.banner.push({ t: now, v: b, tag });
      if (o.rows && o.rows.reco && o.rows.reco.on && !ev.recoCard.length) ev.recoCard.push({ t: now, tag });
    }
    if (r.reco && r.reco.fire) ev.reco.push({ t: now, tag });
    if (r.done) { ev.done = now; break; }
    now += Math.max(2500, Math.min(10000, r.nextMs || 5000));
  }
  return { W, ev, rec };
}

// ── 판정 ────────────────────────────────────────────
function judge(sc, W, ev) {
  const P = [], seqLen = W.nodes.length - 1, short = seqLen - 1 <= 3;
  const legs = W.legs, L0 = legs[0], depBoard = L0.stops[0].aD;
  const lastL = legs[legs.length - 1], dS = lastL.stops, destT = dS[dS.length - 1].aA;
  // 구간마다 승차역 출발 전에는 그 구간 안내가 없어야(짧은 경로)
  const before = (t) => t < depBoard;
  if (short) {
    ev.alerts.forEach((a) => { if (before(a.t)) P.push('탑승역 출발 전 알림: ' + a.title + ' @' + hms(a.t) + ' ' + a.tag); });
    ev.lv.forEach((x) => { if (x.v === 2) P.push('짧은 경로인데 테두리 2단계 @' + hms(x.t)); if (x.v > 0 && before(x.t)) P.push('탑승역 출발 전 테두리 ' + x.v + '단계 @' + hms(x.t) + ' ' + x.tag); });
    ev.banner.forEach((x) => { if (/정거장/.test(x.v) && before(x.t)) P.push('탑승역 출발 전 글 "' + x.v + '" @' + hms(x.t)); if (/2정거장/.test(x.v)) P.push('짧은 경로 "2정거장" 글 @' + hms(x.t)); });
    if (ev.reco.length) P.push('짧은 경로 추천 알림 @' + hms(ev.reco[0].t));
    if (ev.recoCard.length) P.push('짧은 경로 추천 카드 @' + hms(ev.recoCard[0].t));
  }
  // 알림은 종류마다 한 번
  const cnt = {}; ev.alerts.forEach((a) => { cnt[a.key = a.type] = (cnt[a.type] || 0) + 1; });
  Object.keys(cnt).forEach((k) => { if (cnt[k] > 1 && k !== 'offroute') P.push('알림 중복 ' + k + ' x' + cnt[k]); });
  // 도착 알림: 있어야 하고, 실제 도착 30초 전보다 이르면 안 됨
  const arr = ev.alerts.find((a) => a.type === 'arrive');
  const blindArr = arr && arr.title === '곧 목적지 도착';
  const L_ = [];
  if (!arr) P.push('도착 알림 없음'); else if (arr.t < destT - 30000) (blindArr ? L_ : P).push('도착 알림이 실제보다 ' + Math.round((destT - arr.t) / 1000) + '초 이름' + (blindArr ? '(시각표만 · 문구 "곧 도착")' : ''));
  // 곧 하차: 목적지 앞 역에 실제로 닿은 뒤여야(짧은 경로는 그 역이 탑승역이면 없어야)
  const nearA = ev.alerts.find((a) => a.type === 'near_arrive');
  const prev = dS.length >= 2 ? dS[dS.length - 2] : null, prevIsBoard = !prev || dS.length === 2;
  if (short && prevIsBoard && legs.length === 1 && dS.length === 2) {      // s499: 1정거장 — 탑승역을 떠난 뒤 · 도착 전에 곧 하차
    if (!nearA && !(sc.allowed && sc.allowed.near_arrive === false)) P.push('1정거장 경로 곧 하차 없음');
    else if (nearA && nearA.t < depBoard) P.push('1정거장 곧 하차가 탑승역 출발 전 @' + hms(nearA.t));
    else if (nearA && nearA.t > destT - 20000) P.push('1정거장 곧 하차가 도착 20초 전보다 늦음 @' + hms(nearA.t));
  } else if (nearA && prev && nearA.t < prev.aA - 30000) (blindArr ? L_ : P).push('곧 하차가 앞 역 도착보다 ' + Math.round((prev.aA - nearA.t) / 1000) + '초 이름');
  if (!short && legs.length === 1 && dS.length >= 3 && !nearA) P.push('곧 하차 없음');
  const n2 = ev.alerts.find((a) => a.type === 'near_arrive2');
  if (short && n2) P.push('짧은 경로 2정거장 전 알림');
  if (n2 && dS.length >= 3 && n2.t < dS[dS.length - 3].aA - 30000) (blindArr ? L_ : P).push('2정거장 전이 실제보다 ' + Math.round((dS[dS.length - 3].aA - n2.t) / 1000) + '초 이름');
  if (n2 && before(n2.t)) P.push('(긴 경로) 탑승역 출발 전 2정거장 전 알림 @' + hms(n2.t));
  if (sc.wantReco && !short && !ev.reco.length && !ev.recoCard.length) P.push('긴 경로 추천이 안 나옴');
  const late = (a, ideal) => a ? Math.round((a.t - ideal) / 1000) : null;
  return { P, L: L_, short, seqLen, lat: { near: nearA && prev ? late(nearA, prev.aA) : null, arrive: late(arr, destT) } };
}

// ── 시나리오 ───────────────────────────────────────
const S0 = T(12, 3, 0);
const sub = (n, d, extra) => cut(RT(0, [12, 10], d, '4017', extra), n);
const nr = (n, d, step) => NR(0, [12, 10], n, d, step || 10);
const SC = [];
const conds = {
  clean: {},
  late4: { d: 240 },
  early: { d: -60 },
  tunnel: { bo: (W) => [[T(12, 12, 0), T(12, 40, 0)]] },          // 탑승 직후부터 끝까지 GPS 없음
  platformDark: { bo: (W) => [[T(12, 8, 30), T(12, 40, 0)]] },     // 승강장 들어가면서 GPS 끊김
  waitLong: { start: T(11, 52, 0) },                                 // 18분 일찍 와서 기다림
};
for (const n of [2, 3, 4, 5, 6]) for (const ck of Object.keys(conds)) {
  const c = conds[ck];
  SC.push({ name: 'rt' + (n - 1) + '정거장/' + ck, mk: () => ({ start: { x: -350, t: c.start || S0 }, blackout: [], legs: [sub(n, 70 + (c.d || 0))] }), bo: c.bo, rcAt: T(12, 9, 0), wantReco: true });
  SC.push({ name: 'nr' + (n - 1) + '정거장/' + ck, mk: () => ({ start: { x: -350, t: c.start || S0 }, blackout: [], legs: [nr(n, 50 + (c.d || 0), 15)] }), bo: c.bo, rcAt: T(12, 9, 0), wantReco: true });
}
// 버스 3정거장(4정류장)
SC.push({ name: 'bus3정거장/clean', mk: () => ({ start: { x: -250, t: S0 }, blackout: [], legs: [BUS('BS-A')] }), rcAt: T(12, 8, 0) });
SC.push({ name: 'bus2정거장/clean', mk: () => ({ start: { x: -250, t: S0 }, blackout: [], legs: [cut(BUS('BS-A'), 3)] }), rcAt: T(12, 8, 0) });
// 환승
SC.push({ name: 'xfer 1+1(짧음)/clean', mk: () => ({ start: { x: -350, t: S0 }, blackout: [], legs: [sub(2, 70), cut(NR(1500, [12, 20], 2, 50, 15), 2)] }), rcAt: T(12, 9, 0) });
SC.push({ name: 'xfer 2+2/clean', mk: () => ({ start: { x: -350, t: S0 }, blackout: [], legs: [sub(3, 70), cut(NR(3000, [12, 22], 3, 50, 15), 3)] }), rcAt: T(12, 9, 0) });
SC.push({ name: 'xfer 5+2/clean', mk: () => ({ start: { x: -350, t: S0 }, blackout: [], legs: [sub(6, 70), cut(NR(7620, [12, 30], 3, 50, 15), 3)] }), rcAt: T(12, 9, 0) });
SC.push({ name: 'xfer 2+5/clean', mk: () => ({ start: { x: -350, t: S0 }, blackout: [], legs: [sub(3, 70), NR(3000, [12, 22], 6, 50, 15)] }), rcAt: T(12, 9, 0) });
SC.push({ name: 'xfer 2+5/tunnel', mk: () => ({ start: { x: -350, t: S0 }, blackout: [[T(12, 12, 0), T(12, 50, 0)]], legs: [sub(3, 70), NR(3000, [12, 22], 6, 50, 15)] }), rcAt: T(12, 9, 0) });
// 알림 꺼 둠 · 추천 꺼 둠
SC.push({ name: 'rt2정거장/알림꺼짐', mk: () => ({ start: { x: -350, t: S0 }, blackout: [], legs: [sub(3, 70)] }), allowed: { near_arrive: false, near_arrive2: false }, rcAt: T(12, 9, 0) });

(async () => {
  const rows = [], allRec = [];
  for (const s of SC) {
    if (FIL && !FIL.test(s.name)) continue;
    const spec = s.mk(); if (s.bo) spec.blackout = s.bo();
    const sc = { name: s.name, spec, rcAt: s.rcAt, allowed: s.allowed, wantReco: s.wantReco };
    let res; try { res = await sim(sc); } catch (e) { rows.push({ name: s.name, err: e.message }); continue; }
    const j = judge(sc, res.W, res.ev);
    rows.push({ name: s.name, j, ev: res.ev });
    if (REC) allRec.push(...res.rec);
  }
  for (const r of rows) {
    if (r.err) { console.log('ERR  ' + r.name + ' ' + r.err); continue; }
    const al = r.ev.alerts.map((a) => hms(a.t).slice(3) + ' ' + a.title + '[' + a.tag + ']').join(' → ');
    console.log((r.j.P.length ? 'FAIL ' : 'ok   ') + r.name.padEnd(22) + (r.j.short ? '짧음 ' : '보통 ') + '곧하차 ' + String(r.j.lat.near).padStart(4) + 's · 도착 ' + String(r.j.lat.arrive).padStart(4) + 's · 추천 ' + (r.ev.reco.length || r.ev.recoCard.length ? 'O' : '-') + ' · done ' + (r.ev.done ? hms(r.ev.done).slice(3) : '-'));
    console.log('       ' + al);
    r.j.P.forEach((p) => console.log('       ! ' + p));
    (r.j.L || []).forEach((p) => console.log('       ~ 한계: ' + p));
  }
  console.log('\n총 ' + rows.length + ' · 문제 ' + rows.filter((r) => r.err || r.j.P.length).length);
  if (REC) { fs.writeFileSync(REC, allRec.join('\n') + '\n'); console.log('녹화 ' + allRec.length + '걸음 → ' + REC); }
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(rows.map((r) => ({ name: r.name, P: r.j && r.j.P, ev: r.ev })), null, 1));
})();
