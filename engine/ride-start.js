// 길동무 — 탑승 시작(경로 확정) 엔진 (route-v2 Worker 에 붙여 넣는 순수 함수)
//
// ★ 원칙(YJ): "모든 계산은 엔진이 한다. 앱은 그림만 그린다."  (2026-10-20 s94 — 4번 탑승 추적)
//   예전엔 웹이 경로 화면을 짓는 중에 만든 노드 목록(_transitNodeData)·도착시각 증거(_etaPayload)·영점용 정류장(_arrEndStops)·알림 대상(_buildTransitAlertTargets)을
//   네이티브 대기 모드(KeepAliveService)에 '여정 상태'로 맡겼다. 웹이 없는 앱에서는 그 상태를 엔진이 직접 만든다.
//   앱은 지금 보고 있는 경로 응답(받은 그대로)과 눌린 탭을 보내고, 돌아온 state 를 그대로 들고 있다가 5초마다 /ride-standby 에 실어 보낸다(해석하지 않는다).
//
// 입력  rideStart({ cap(12 이상) }, r)    r = 결과 화면 사실과 같다: { data(경로 응답 그대로), tab, a, b, bt, rb, now, tz, th, allowed? }
// 출력  { ok:true, v:1, state(/ride-standby 의 state), info:{ n(노드 수), first:{name,hm}, dest, tab, legs }, text(처음 보일 상주 알림 글) }
//       | { ok:false, error:'route'|'longdist'|'notimes'|…, msg(사용자에게 보일 글) }
// 1단계 범위: 지하철·버스 구간(장거리 열차·버스는 안내하지 않는다). 탑승 확정은 사용자가 누르는 시점에 이미 탔다고 본다(승차 전 대기 판정은 하지 않는다).
// 맨 아래 module.exports 는 시험(Node)용이고 Worker 에서는 함수 선언만 쓰인다.
'use strict';
var RST_V = 1;

function rstDeps() {
  var d = {};
  d.apply = (typeof resApplyRv === 'function') ? resApplyRv : require('./result').resApplyRv;
  d.pick = (typeof resPickTabs === 'function') ? resPickTabs : require('./result').resPickTabs;
  d.conv = (typeof resConvertPath === 'function') ? resConvertPath : require('./result').resConvertPath;
  d.facts = (typeof resTrkFacts === 'function') ? resTrkFacts : require('./result').resTrkFacts;
  d.prep = (typeof rheadTrkPrep === 'function') ? rheadTrkPrep : require('./rhead').rheadTrkPrep;
  d.points = (typeof rheadTrkPoints === 'function') ? rheadTrkPoints : require('./rhead').rheadTrkPoints;
  d.times = (typeof rheadTrkTimes === 'function') ? rheadTrkTimes : require('./rhead').rheadTrkTimes;
  d.targets = (typeof raTargets === 'function') ? raTargets : require('./ride-alert').raTargets;
  return d;
}
function rstHash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function rstHmMin(hm) { var m = String(hm || '').match(/(\d{1,2}):(\d{2})/); return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null; }
function rstFail(error, msg) { return { ok: false, error: error, msg: msg }; }

// 떠 있는 안내(오버레이)가 그릴 칸 틀: 정류장 이름 · 도착 시각 · 노선 라벨(첫 칸·환승 칸) · 점과 선 색 · 이동 중 문구 · 테마 색.
//   색·점 모양·라벨은 엔진이 정한다(앱 경로 화면의 타임라인과 같은 규칙: 지나는 칸 속 빈 점, 출발·도착 꽉 찬 점, 환승 칸은 노선 배지).
function rstOvl(pts, th) {
  var last = pts.length - 1;
  var cells = pts.map(function (p, q) {
    var nm = String(p.nm || '').slice(0, 24), lbl = String(p.lineLabel || p.lineNm || '').slice(0, 12), col = String(p.col || '#8e8e93');
    var c = { n: nm, t: String(p.arrT || ''), m: nm ? nm + ' (이동중)' : '', dk: (q === 0 || q === last) ? 2 : 1, dc: col };
    if (q > 0) c.lc = String(p.lC || col);
    if (q < last) c.rc = col;
    if (lbl && (q === 0 || p.xfIn)) { c.g = (q === 0 ? '' : '↔ ') + lbl; c.gp = q !== 0; c.gc = col; }
    return c;
  });
  return { cells: cells, map: pts.map(function (p, q) { return q + 1; }), base: 0,
    theme: th === 'pastel' ? { bg: '#ffffff', fg: '#1a2533', sub: '#6b8299' } : { bg: '#1c1c1e', fg: '#f2f2f7', sub: '#8e8e93' } };
}

function rideStart(opt, r) {
  var cap = Math.floor(Number(opt && opt.cap) || 0);
  if (cap < 12) return rstFail('cap', '앱을 업데이트해 주세요');
  r = (r && typeof r === 'object') ? r : {};
  var D = rstDeps();
  var data = (r.data && typeof r.data === 'object') ? r.data : {};
  var raw = ((data.result || {}).path);
  raw = Array.isArray(raw) ? raw : [];
  var pick = D.pick(D.apply(data, raw));
  var tab = ['fast', 'less', 'sub', 'bus', 'longdist'].indexOf(r.tab) >= 0 ? r.tab : 'fast';
  var route = pick[tab] ? D.conv(pick[tab]) : null;
  if (!route) return rstFail('route', '경로 정보가 없어요');
  if (tab === 'longdist' || route.ld) return rstFail('longdist', '장거리 경로는 탑승 안내를 지원하지 않아요');
  var tz = isFinite(Number(r.tz)) ? Number(r.tz) : 540, now = Number(r.now);
  if (!isFinite(now) || now <= 0) return rstFail('now', '시각을 알 수 없어요');
  var tf = D.facts(route, r, false);
  var pp = D.prep(tf);
  if (pp.error) return rstFail(pp.error, '이 경로는 시각 정보가 없어 안내할 수 없어요');
  var pts = D.points(pp.facts).filter(function (p) { return p.type === 'stn' && !p.ld; });
  if (pts.length < 2) return rstFail('nopoints', '안내할 정류장이 부족해요');
  // ★ s265 (YJ: 같은 구간을 가는 버스가 여러 번호일 때 사용자가 고른 번호로): 팝업에서 고른 번호(r.pick.no)가 경로가 알려 준 대체 번호(첫 버스 구간의 altBus)에 있으면
  //   첫 버스 구간의 노선 번호를 그 번호로 바꿔 안내한다(실시간 도착을 그 번호로 따라가고, 오버레이·타임라인에도 그 번호가 보인다). 시간은 경로의 것을 그대로 쓴다(같은 정류장 사이를 가는 버스).
  var pickNo = (r.pick && typeof r.pick === 'object' && r.pick.no != null) ? String(r.pick.no).replace(/\s+/g, '').slice(0, 14) : '';
  var firstAlts = [], firstEnds = {};
  try {
    var rawSub0 = (pick[tab] && Array.isArray(pick[tab].subPath)) ? pick[tab].subPath : [], fs0 = null, q0;
    for (q0 = 0; q0 < rawSub0.length; q0++) { var s0 = rawSub0[q0]; if (s0 && (s0.trafficType === 1 || s0.trafficType === 2 || s0.trafficType === 4)) { fs0 = s0; break; } }
    if (fs0 && fs0.trafficType === 2 && fs0.altEnd && typeof fs0.altEnd === 'object') {      // s293b: 대체 번호마다 내리는 곳(정류장 이름 · 계획 하차 지점에서 m · 좌표) — 환승역은 번호마다 출구가 다를 수 있다
      Object.keys(fs0.altEnd).slice(0, 6).forEach(function (kk) {
        var e0 = fs0.altEnd[kk], no0 = String(kk).replace(/\s+/g, '').slice(0, 14);
        if (!no0 || !e0 || typeof e0 !== 'object') return;
        var d0 = Number(e0.d), la0 = Number(e0.la), lo0 = Number(e0.lo);
        firstEnds[no0] = { n: String(e0.n == null ? '' : e0.n).slice(0, 24), d: isFinite(d0) && d0 >= 0 && d0 <= 400 ? Math.round(d0) : 0, la: isFinite(la0) && Math.abs(la0) <= 90 ? la0 : null, lo: isFinite(lo0) && Math.abs(lo0) <= 180 ? lo0 : null };
      });
    }
    if (fs0 && fs0.trafficType === 2 && Array.isArray(fs0.altBus)) firstAlts = fs0.altBus.map(function (x) { return String(x).replace(/\s+/g, ''); }).filter(function (x) { return x.length > 0 && x.length <= 14; }).slice(0, 6);
  } catch (eA) { firstAlts = []; }
  var planNo = pts[0].sty === 2 ? String(pts[0].lineNm || '') : '';
  var renamed = false, endSwap = null;
  if (pickNo && planNo && pickNo !== planNo && firstAlts.indexOf(pickNo) >= 0) {
    var endK = -1;
    for (k = 0; k < pts.length; k++) {
      if (pts[k].sty !== 2 || String(pts[k].lineNm || '') !== planNo) break;           // 첫 버스 구간(같은 번호로 이어지는 칸)까지만
      pts[k].lineNm = pickNo; if (pts[k].lineLabel != null) pts[k].lineLabel = pickNo;
      renamed = true; endK = k;
    }
    // s293b (YJ: 환승역이면 탈 수 있는 버스마다 내리는 출구가 다르다): 고른 번호가 계획과 다른 정류장(40m 넘게)에서 내려 주면 하차 칸의 이름·좌표를 그 정류장으로 바꾼다 — 하차 알림·영점이 그 정류장 기준이 된다.
    //   시각은 계획 그대로(같은 구간 다른 번호) — 내린 뒤 걷는 거리 차이는 알 수 없어 시각표는 건드리지 않는다(알림 글에 정류장 이름이 나온다).
    var en = firstEnds[pickNo];
    if (endK >= 0 && en && en.n && (en.d >= 40 || en.n !== pts[endK].nm) && en.la != null && en.lo != null) {
      endSwap = { n: en.n, d: en.d, from: pts[endK].nm };
      pts[endK].nm = en.n; pts[endK].la = en.la; pts[endK].lo = en.lo;
    }
  }

  var aName = String(r.a || '').slice(0, 40), bName = String(r.b || '').slice(0, 40);
  var nodes = [{ name: aName || '출발', isOrigin: true }], tnodes = [{ k: null }], stops = [], etaMs = [null], pkQ = [], prevMin = null, last = pts.length - 1, i, k;
  for (k = 0; k < pts.length; k++) {
    var p = pts[k], idx = k + 1, pm = rstHmMin(p.arrT);
    if (pm != null) { if (prevMin != null && pm < prevMin) pm += 1440; prevMin = pm; }      // 자정을 넘기는 경로
    // s584 (YJ 06:47 실제 부평삼거리): 역마다 시각이 시각표 '출발' 분인 구간(te)은 열차가 그 35초쯤 앞에 닿는다 → 계획(도착)은 한 분 앞(:25)에 두고 화면 글자만 시각표 분으로(lb = 글자에 더할 분). 타는 역은 출발이라 그대로. lb 를 모르는 옛 앱(tp 없음)은 시각표 분을 그대로 계획으로.
    var lb = (r.tp && p.te && pm != null && !p.tts) ? 1 : 0; if (lb) pm -= 1;
    nodes.push({ name: p.nm, isSub: p.sty === 1, isBus: p.sty === 2, lineName: String(p.lineNm || ''), planMin: pm }); if (lb) nodes[idx].lb = 1;
    if (p.tts && pm != null) {      // s584: 지하철 승차역(그 구간 첫 칸)의 시각표 출발 분 — 안내 중에도 이 목록의 열차에만 맞춘다. xm = 앞 구간에서 내려 이 승차역에 설 때까지(초)
      nodes[idx].tt = p.tts.map(function (x) { return Math.round((pm + x) * 1000) / 1000; });
      if (k > 0 && p.xmMs != null && pts[k - 1].ms != null) nodes[idx].xm = Math.max(0, Math.round((p.xmMs - pts[k - 1].ms) / 1000));
      if (p.pkd != null) pkQ.push({ i: idx, after: p.pkd - 50000, at: now, n: 0, ms: p.pkd, pk: 1 });      // 결과 화면에서 고른 열차 — 역에 일찍 닿아도 그 앞 열차로 당기지 않는다(ride-standby rsPickTrain 과 같은 모양)
    }
    tnodes.push({ k: p.sty === 1 ? 's' : 'b', l: String(p.lineNm || ''), n: p.nm });
    var ms = (p.ms != null && isFinite(p.ms)) ? Math.round(p.ms - (lb ? 35000 : 0)) : null;
    etaMs.push(ms);
    if (p.la != null && p.lo != null && ms != null) stops.push({ i: idx, lat: p.la, lng: p.lo, arrMs: ms, pass: k > 0, fin: k === last, bus: p.sty === 2 });
  }
  if (stops.length < 2) return rstFail('nocoords', '정류장 위치를 알 수 없어요');
  var tg = D.targets(tnodes);
  var dest = bName || pts[last].nm;
  // ★ s196: 첫 구간이 버스면 승차 대기 중 실시간 재보정(/board-live)이 정류장을 바로 알 수 있게 도시코드·정류장 ID 를 싣는다(경로 응답의 첫 대중교통 구간 boardCc · boardStopId).
  var firstBl = null;
  try {
    var rawSub = (pick[tab] && Array.isArray(pick[tab].subPath)) ? pick[tab].subPath : [], fsp = null, qq;
    for (qq = 0; qq < rawSub.length; qq++) { var sp0 = rawSub[qq]; if (sp0 && (sp0.trafficType === 1 || sp0.trafficType === 2 || sp0.trafficType === 4)) { fsp = sp0; break; } }
    if (fsp && fsp.trafficType === 2 && fsp.boardStopId) { var cc0 = String(fsp.boardCc || fsp.line || '').split('_')[0]; if (/^[0-9]{2,5}$/.test(cc0)) firstBl = { kind: 'bus', i: 1, cc: cc0, sid: String(fsp.boardStopId) }; }
  } catch (eBl) { firstBl = null; }
  // ★ s200 (YJ: 첫 구간이 버스면 10분 안에 오는 버스를 팝업으로 골라 타게): 앱이 고른 버스의 도착 시각(ms). 승차 대기 중 실시간 재보정(/board-live)이 그 차를 따라간다.
  var pickMs = (r.pick && typeof r.pick === 'object' && isFinite(Number(r.pick.ms))) ? Math.round(Number(r.pick.ms)) : null;
  if (firstBl && pickMs != null && Math.abs(pickMs - now) <= 30 * 60000) firstBl.pickMs = pickMs;
  if (firstBl && firstAlts.length) firstBl.alts = firstAlts;                                  // s265: 같은 구간을 가는 다른 번호들(팝업이 쓴다)
  if (firstBl && Object.keys(firstEnds).length) firstBl.ends = firstEnds;                      // s293b: 대체 번호별 내리는 곳(선택창이 '○○ 하차'를 보인다)
  if (firstBl && renamed) firstBl.no = pickNo;
  if (firstBl && endSwap) firstBl.endSwap = endSwap;
  var wkMin = 0, egMin = 0;                                                                     // s507: 출발지 → 첫 정류장 걷기(분) · 마지막 정류장 → 목적지 걷기(분) — 버스 고르기 창이 '놓칠 수 있어요' · 목적지 도착 시각을 셈한다
  try {
    var rsp = (pick[tab] && Array.isArray(pick[tab].subPath)) ? pick[tab].subPath : [], fT = -1, lT = -1, qw;
    for (qw = 0; qw < rsp.length; qw++) { var sw = rsp[qw]; if (sw && (sw.trafficType === 1 || sw.trafficType === 2 || sw.trafficType === 4)) { if (fT < 0) fT = qw; lT = qw; } }
    for (qw = 0; qw < rsp.length; qw++) { var sx = rsp[qw]; if (!sx || sx.trafficType !== 3) continue; var tm = Number(sx.sectionTime); if (!isFinite(tm) || tm < 0) continue; if (qw < fT) wkMin += tm; else if (qw > lT) egMin += tm; }
    wkMin = Math.min(60, Math.round(wkMin)); egMin = Math.min(60, Math.round(egMin));
  } catch (eW) { wkMin = 0; egMin = 0; }
  // ★ s511 (YJ: 출발점에서 경유지까지 누군가의 차로 — 이미 계산된 경로 위 정류장 · 역 중에서 고른다): r.car = 경유지 노드 번호. 고를 수 있는 곳이 아니면 거절한다.
  var carI = (r.car != null && isFinite(Number(r.car))) ? Math.floor(Number(r.car)) : null;
  if (carI != null && rstCarOk(nodes, stops, carI) == null) return rstFail('car', '그 경유지에서는 이어서 탈 수 없어요');
  var firstSub = carI != null ? !!nodes[carI].isSub : pts[0].sty === 1, passes = [];
  if (carI == null && etaMs[1] != null && now >= etaMs[1]) passes.push({ idx: 1, ms: etaMs[1], src: 'gps' });      // 첫 정류장 시각이 이미 지났다면 지난 것으로
  var eta = { nodes: nodes, passes: passes, boarded: true, notDeparted: false, tzOffsetMin: tz };
  if (firstSub && carI == null) { eta.timetableFirst = true; eta.boardInfo = { boardIdx: 1, line: String(pts[0].lineNm || ''), from: pts[0].nm, to: pts[1] ? pts[1].nm : '' }; }
  if (carI != null) {
    eta.carBd = carI;
    if (firstSub) { eta.timetableFirst = true; eta.boardInfo = { boardIdx: carI, line: String(nodes[carI].lineName || ''), from: nodes[carI].name, to: nodes[carI + 1] ? nodes[carI + 1].name : '' }; }
    stops.forEach(function (sq) { sq.pass = sq.i !== carI; });                             // 처음 탈 차 대기는 경유지에서
    if (firstBl && firstBl.i !== carI) firstBl = null;                                     // 첫 버스 실시간 보정은 그 정류장에서 탈 때만
  }
  var allowed = (r.allowed && typeof r.allowed === 'object') ? r.allowed : {};
  var sig = rstHash(nodes.map(function (n) { return n.name + '|' + (n.lineName || ''); }).join('>') + '@' + Math.floor(now / 3600000));
  var state = { v: 1, tripSig: sig, eta: eta, stops: stops, trail: [], cfg: { targets: tg.targets, seq: tg.seq, allowed: allowed, destName: dest, waitBoard: r.wait !== false, bl: firstBl, pfLive: r.pf === true }, fired: {}, notYet: {}, etaMs: etaMs, steps: 0, startedAt: now,
    ovl: rstOvl(pts, r.th) };   // 떠 있는 안내(오버레이)가 그릴 칸 틀: 정류장 이름 · 도착 시각
  if (pkQ.length && carI == null) { state.nxt = pkQ.shift(); if (pkQ.length) state.nxq = pkQ; }
  if (carI != null) state.dt = { i: carI, name: rstCarName(nodes[carI]), at: now, car: 1 };      // s511: 차로 경유지까지(대기 엔진이 GPS 로 남은 거리 · 도착 예상을 센다)
  var legs = 0; for (i = 1; i < tnodes.length; i++) if (i === 1 || tnodes[i].l !== tnodes[i - 1].l) legs++;
  return { ok: true, v: RST_V, state: state, text: '다음 ' + pts[0].nm + (pts[0].arrT ? ' ' + pts[0].arrT : '') + ' · ' + dest + '까지 ' + (tg.seq.length ? tg.seq.length - 1 : 0) + '정거장',
    info: { n: nodes.length, first: { name: pts[0].nm, hm: pts[0].arrT || '' }, dest: dest, tab: tab, legs: legs, sig: sig, wk: wkMin, eg: egMin, car: carI != null ? { i: carI, name: state.dt.name } : undefined } };
}
// ★ s511 경유지 후보: 경로 위 정류장 · 역 중 거기서 같은 노선으로 이어 탈 수 있는 곳(다음 칸이 같은 노선) · 위치를 아는 곳. 맞으면 그 정류장(stops 칸), 아니면 null
function rstCarOk(nodes, stops, i) {
  var n = nodes && nodes[i], nx = nodes && nodes[i + 1], k;
  if (!n || i < 1 || !(n.isSub || n.isBus) || !nx || !!nx.isSub !== !!n.isSub || !!nx.isBus !== !!n.isBus || String(nx.lineName || '') !== String(n.lineName || '')) return null;
  for (k = 0; k < (stops || []).length; k++) if (stops[k].i === i && isFinite(stops[k].lat) && isFinite(stops[k].lng)) return stops[k];
  return null;
}
function rstCarName(n) { var nm = (n && n.name) || ''; return n && n.isSub && !n.isBus && nm && !/역$/.test(nm) ? nm + '역' : nm; }
// 경유지 고르기 창의 줄: [{ i, name, line, sub, hm(계획 시각 HH:MM) }] — 경로 순서대로(최대 40)
function rideCarPoints(opt, r) {
  var s = rideStart(opt, r);
  if (!s || !s.ok || !s.state || !s.state.eta) return [];
  var nodes = s.state.eta.nodes || [], stops = s.state.stops || [], em = s.state.etaMs || [], tz = isFinite(Number(r && r.tz)) ? Number(r.tz) : 540, out = [], i;
  var hm = function (ms) { if (ms == null || !isFinite(ms)) return ''; var d = new Date(ms + tz * 60000), h = d.getUTCHours(), m = d.getUTCMinutes(); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; };
  for (i = 1; i < nodes.length && out.length < 40; i++) if (rstCarOk(nodes, stops, i)) out.push({ i: i, name: rstCarName(nodes[i]), line: String(nodes[i].lineName || ''), sub: nodes[i].isSub && !nodes[i].isBus ? 1 : 0, hm: hm(em[i] != null && nodes[i].lb ? em[i] + 35000 : em[i]) });
  return out;
}

// ── ★ s584 (YJ 12-28: "역을 한 번 누르면 출발시간 변경 가능토록 — 시간표 기반"): 타임라인의 지하철 역을 누르면 그 구간 승차역의 시각표 열차 목록 ──
//   r = /ride/start 본문의 r 과 같다 + seg(구간 번호 — 타임라인 칸의 nd.time id). 안내 중이면 r.ride · r.lv(안내 엔진의 역 시각)도 들어 있다.
//   답: { stn, line, end(내리는 역), items:[{ ms, h(출발), ah(내리는 역 도착), dh(목적지 도착), late(1 = 걸어가면 놓칠 수 있다), cur(1 = 지금 잡힌 열차) }], multi(뒤에 더 갈아타나), picked, i(안내 노드 번호), seg } | { msg } | null
//   줄마다의 도착 시각은 그 열차를 고른 것으로 놓고 타임라인과 같은 계산(rheadTrkTimes)을 돌린 값 — 뒤 환승은 시각표의 다음 열차로 이어진다.
var RST_TP_MAX = 14;
function rideTrainAsk(opt, r) {
  r = (r && typeof r === 'object') ? r : {};
  var si = Math.floor(Number(r.seg)), D = rstDeps(), data = (r.data && typeof r.data === 'object') ? r.data : {}, raw = ((data.result || {}).path);
  if (!isFinite(si) || si < 0 || si > 11) return null;
  var tab = ['fast', 'less', 'sub', 'bus', 'longdist'].indexOf(r.tab) >= 0 ? r.tab : 'fast', pick = D.pick(D.apply(data, Array.isArray(raw) ? raw : [])), route = pick[tab] ? D.conv(pick[tab]) : null;
  if (!route) return null;
  var tf = D.facts(route, r, false), pp = D.prep(tf); if (pp.error) return null;
  var f = pp.facts, sg = f.secs[si]; if (!sg || sg.ty !== 1 || !sg.td || !sg.st.length) return null;
  var names = sg.st.map(function (x) { return String(x.n || '').replace(/역$/, ''); }), T = D.times(f), d = sg.td, now = f.now, tz = f.tz, k, first = T.first === si, riding = !!(r.ride && r.ride.on && tf.lv && tf.lv.na), cur = T.i[si] >= 0 ? d[T.i[si]] : null;
  var hm = function (ms) { var q = new Date(ms + tz * 60000), h = q.getUTCHours(), m = q.getUTCMinutes(); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; };
  var near = function (t) { var m = rstHmMin(t); if (m == null) return null; var c = ((now / 60000 + tz) % 1440), x = m - c; x = x - Math.round(x / 1440) * 1440; return Math.round((now + x * 60000) / 60000) * 60000; };
  var pts = D.points(D.prep(tf).facts).filter(function (p) { return p.type === 'stn' && !p.ld; }), node = -1;
  for (k = 0; k < pts.length; k++) if (pts[k].si === si && pts[k].ni === 0) { node = k + 1; break; }
  if (node < 1) return null;
  var reach = first ? null : T.a[si];
  if (riding) {
    var nn = tf.lv.nn, L = (r.lv && typeof r.lv === 'object') ? r.lv : {}, w = L.wait && isFinite(Number(L.wait.i)) ? Math.floor(Number(L.wait.i)) : -1, want = pts[node - 1].nm;
    if (nn && String(nn[node] || '').replace(/역$/, '') !== want) { var alt = -1; for (k = 1; k < nn.length; k++) if (String(nn[k] || '').replace(/역$/, '') === want && (alt < 0 || Math.abs(k - node) < Math.abs(alt - node))) alt = k; if (alt < 0) return null; node = alt; }
    if (w !== node && isFinite(Number(L.cur)) && Number(L.cur) >= node) return { msg: '이미 탄 열차예요. 시각은 위치에 맞춰 바뀌어요' };
    var lc = near(tf.lv.na[node]); if (lc != null) cur = lc;
    if (!first) { var pv = near(tf.lv.na[node - 1]), ps = si - 1; while (ps > 0 && f.secs[ps].ty === 3) ps--; if (pv != null) reach = pv + Math.max(0, T.a[si] - T.e[ps]); }
  }
  var bt = f.bt != null && !riding, lo = first ? (bt ? f.bt - 20 * 60000 : now - 30000) : reach - 1000, walk = first && !bt && !riding ? T.a[si] - T.base : 0, l = [], ci = -1;
  for (k = 0; k < d.length; k++) if (d[k] >= lo) { if (cur != null && Math.abs(d[k] - cur) <= 60000 && ci < 0) ci = l.length; l.push(d[k]); }
  if (!l.length) return { msg: '시각표에 남은 열차가 없어요' };
  if (ci > 5) { l = l.slice(ci - 5); ci = 5; }
  l = l.slice(0, RST_TP_MAX);
  var last = f.secs.length - 1, multi = false; for (k = si + 1; k <= last; k++) if (f.secs[k].ty !== 3) multi = true;
  var keep0 = f.keep, dp0 = sg.dp; f.keep = 1;      // 줄마다 계산은 기준 시각을 옮기지 않는다
  var items = l.map(function (ms, q) { sg.dp = ms; var t = D.times(f); return { ms: ms, h: hm(ms), ah: hm(t.e[si]), dh: hm(t.e[last]), late: walk > 0 && ms < now + walk - 30000 ? 1 : 0, cur: q === ci ? 1 : 0, x: t.x[si] === 1 ? 1 : 0 }; });
  f.keep = keep0; sg.dp = dp0;
  return { stn: names[0], line: sg.nm, end: names[names.length - 1], items: items, multi: multi, picked: dp0 != null && !riding, i: node, seg: si, riding: riding };
}

// ── ★ s200 첫 구간이 버스일 때 '10분 안에 오는 버스' 고르기 ──
//   rideBusAsk(opt, r)   : 이 경로의 첫 대중교통 구간이 버스면 { cc, sid, no, stop } (도시코드 · 정류장 ID · 노선 번호 · 정류장 이름), 아니면 null. 시작 엔진과 같은 계산을 쓴다.
//   rideBusItems(list, nowMs) : 정류장 도착정보(초 목록)에서 10분 안에 오는 차를 빠른 순 최대 4대로 — [{ sec, ms }]
var RST_PICK_MAX_SEC = 600, RST_PICK_MAX_N = 4, RST_RES_MAX_SEC = 1200;
function rideBusAsk(opt, r) {
  var s = rideStart(opt, r);
  if (!s || !s.ok || !s.state || !s.state.cfg) return null;
  var b = s.state.cfg.bl;
  if (!b || b.kind !== 'bus' || !b.cc || !b.sid) return null;
  var nd = s.state.eta && s.state.eta.nodes ? s.state.eta.nodes[b.i] : null;
  var no = nd && nd.isBus ? String(nd.lineName || '') : '';
  if (!no) return null;
  var nds = s.state.eta.nodes, ek = b.i, end = nd.name ? String(nd.name) : '';      // s293c: 내 번호가 내리는 곳(첫 버스 구간의 마지막 칸 이름)
  while (nds[ek + 1] && nds[ek + 1].isBus && String(nds[ek + 1].lineName || '') === no) ek++;
  if (nds[ek] && nds[ek].name) end = String(nds[ek].name);
  var em = s.state.etaMs || [], last = nds.length - 1, num = function (v) { return v != null && isFinite(+v) ? +v : null; };      // s507: 계획 시각 — 정류장 도착 · 내리는 곳 도착 · 마지막 정류장 도착(ms)
  return { cc: String(b.cc), sid: String(b.sid), no: no, stop: nd.name ? String(nd.name) : '', end: end, alts: Array.isArray(b.alts) ? b.alts.slice(0, 6) : [], ends: (b.ends && typeof b.ends === 'object') ? b.ends : {},
    planMs: num(em[b.i]), endMs: num(em[ek]), lastMs: num(em[last]), toDest: ek === last, wk: (s.info && s.info.wk) || 0, eg: (s.info && s.info.eg) || 0, tz: isFinite(Number(r && r.tz)) ? Number(r.tz) : 540 };
}
// ★ s507 (YJ: 결과 화면에서 버스를 고를 때 버스 도착 · 환승지/목적지 도착 시각도 함께): 고르기 창 줄마다 붙일 시각.
//   it.ms(그 버스가 정류장에 닿는 시각)에 계획한 승차 시간(내리는 곳 계획 - 정류장 계획)을 더해 내리는 곳 도착, 버스로 목적지까지 가면 걷기(eg)를 더해 목적지 도착,
//   갈아타는 경로면 계획보다 늦게 내리는 만큼만 목적지 도착을 미룬다(그 뒤 열차·버스는 계획 시각이 기준 — 그래서 '약'). 걸어서 정류장에 닿기 전에 오는 차는 late(놓칠 수 있어요).
//   답: 줄마다 { bh(정류장 도착 HH:MM), eh(내리는 곳 도착), dh(목적지 도착), dx(목적지가 어림이면 1), late(1|0), ek('dest'|'xfer') } 를 붙인 새 배열.
function rideBusTimes(items, ask, nowMs) {
  if (!Array.isArray(items) || !ask) return [];
  var tz = isFinite(+ask.tz) ? +ask.tz : 540, now = Number(nowMs);
  var hm = function (ms) { if (ms == null || !isFinite(ms)) return ''; var d = new Date(ms + tz * 60000), h = d.getUTCHours(), m = d.getUTCMinutes(); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; };
  var ride = (ask.planMs != null && ask.endMs != null && ask.endMs >= ask.planMs) ? ask.endMs - ask.planMs : null;
  var egMs = Math.max(0, Number(ask.eg) || 0) * 60000, wkMs = Math.max(0, Number(ask.wk) || 0) * 60000;
  return items.map(function (it) {
    var o = {}, k; for (k in it) if (Object.prototype.hasOwnProperty.call(it, k)) o[k] = it[k];
    var ms = Number(it.ms); if (!isFinite(ms)) return o;
    o.bh = hm(ms); o.ek = ask.toDest ? 'dest' : 'xfer'; o.late = (isFinite(now) && wkMs > 0 && ms < now + wkMs - 60000) ? 1 : 0;
    if (ride != null) {
      var em = ms + ride; o.eh = hm(em);
      if (ask.toDest) { o.dh = hm(em + egMs); o.dx = 0; }
      else if (ask.lastMs != null) { o.dh = hm(Math.max(ask.lastMs + Math.max(0, em - ask.endMs), em) + egMs); o.dx = 1; }      // 내리는 곳보다 이른 목적지는 없다
    }
    return o;
  });
}
// ★ s319 (YJ: 중간에 버스로 환승할 때도, 내려서 타는 추천 버스 말고 비슷한 시각에 오는 다른 번호가 있으면 고르게): 경로의 j 번째 버스 구간(0부터, 연달아 같은 번호는 한 구간)의 탈 정류장 · 대체 번호 · 내리는 곳.
//   r = /ride/start 본문의 r 과 같다 + leg(j) + arr(탑승 서비스의 노드별 도착 시각 HH:MM — 있으면 계획 시각의 기준으로 쓴다). 첫 구간이 버스인 경우(시작 때 묻는다)는 rideBusAsk 가 맡고, 이것은 지하철 등을 타고 가다 갈아타는 버스를 위한 것이다.
//   답: { cc, sid, no, stop, end, alts, ends, i(탈 정류장 노드 번호), ek(내리는 노드 번호), leg, planMs(계획상 그 정류장에 닿는 시각 ms | null) } | null
function rideBusLegAsk(opt, r) {
  var j = Math.floor(Number(r && r.leg));
  if (!isFinite(j) || j < 0 || j > 8) return null;
  var s = rideStart(opt, r);
  if (!s || !s.ok || !s.state || !s.state.eta || !Array.isArray(s.state.eta.nodes)) return null;
  var nds = s.state.eta.nodes, runs = [], k;
  for (k = 1; k < nds.length; k++) {
    var n = nds[k];
    if (!n || !n.isBus || n.isSub) continue;
    var pv = nds[k - 1];
    if (pv && pv.isBus && !pv.isSub && String(pv.lineName || '') === String(n.lineName || '') && runs.length) { runs[runs.length - 1].ek = k; continue; }
    runs.push({ i: k, ek: k, no: String(n.lineName || '') });
  }
  var run = runs[j];
  if (!run || !run.no) return null;
  var D = rstDeps(), data = (r.data && typeof r.data === 'object') ? r.data : {}, raw = ((data.result || {}).path);
  raw = Array.isArray(raw) ? raw : [];
  var tab = ['fast', 'less', 'sub', 'bus', 'longdist'].indexOf(r.tab) >= 0 ? r.tab : 'fast', pk = D.pick(D.apply(data, raw));
  var rawSub = (pk[tab] && Array.isArray(pk[tab].subPath)) ? pk[tab].subPath : [], buses = [], q;
  for (q = 0; q < rawSub.length; q++) if (rawSub[q] && rawSub[q].trafficType === 2) buses.push(rawSub[q]);
  var sp = buses[j];
  if (!sp || !sp.boardStopId) return null;
  var cc = String(sp.boardCc || sp.line || '').split('_')[0];
  if (!/^[0-9]{2,5}$/.test(cc)) return null;
  var alts = Array.isArray(sp.altBus) ? sp.altBus.map(function (x) { return String(x).replace(/\s+/g, ''); }).filter(function (x) { return x.length > 0 && x.length <= 14; }).slice(0, 6) : [];
  if (!alts.length && !(opt && opt.lp)) return null;                      // s508: 꾹 눌러 다시 고를 때는 같은 번호의 다른 차만 있어도 묻는다
  var ends = {};
  if (sp.altEnd && typeof sp.altEnd === 'object') Object.keys(sp.altEnd).slice(0, 6).forEach(function (kk) {
    var e0 = sp.altEnd[kk], no0 = String(kk).replace(/\s+/g, '').slice(0, 14);
    if (!no0 || !e0 || typeof e0 !== 'object') return;
    var d0 = Number(e0.d), la0 = Number(e0.la), lo0 = Number(e0.lo);
    ends[no0] = { n: String(e0.n == null ? '' : e0.n).slice(0, 24), d: isFinite(d0) && d0 >= 0 && d0 <= 400 ? Math.round(d0) : 0, la: isFinite(la0) && Math.abs(la0) <= 90 ? la0 : null, lo: isFinite(lo0) && Math.abs(lo0) <= 180 ? lo0 : null };
  });
  var pm = null, tzm = isFinite(Number(r.tz)) ? Number(r.tz) : 540, nowM = Number(r.now);
  if (Array.isArray(r.arr) && typeof r.arr[run.i] === 'string' && isFinite(nowM)) {      // 탑승 중 실시간으로 고쳐진 그 정류장 도착 시각(HH:MM) — 경로를 찾은 때 기준 계획은 시간이 흐르면 어긋난다
    var hm = rstHmMin(r.arr[run.i]);
    if (hm != null) { var loc = nowM + tzm * 60000, d0 = Math.floor(loc / 86400000) * 86400000, c = d0 + hm * 60000 - tzm * 60000; if (c < nowM - 6 * 3600000) c += 86400000; pm = Math.round(c); }
  }
  if (pm == null && s.state.etaMs && s.state.etaMs[run.i] != null && isFinite(+s.state.etaMs[run.i])) pm = Math.round(+s.state.etaMs[run.i]);
  var patch = {};
  [run.no].concat(alts).forEach(function (no1) { if (no1 && !patch[no1]) patch[no1] = rideBusLegPatch(s.state, run, no1, cc, String(sp.boardStopId), ends); });
  var out = { cc: cc, sid: String(sp.boardStopId), no: run.no, stop: nds[run.i].name ? String(nds[run.i].name) : '', end: nds[run.ek] && nds[run.ek].name ? String(nds[run.ek].name) : '', alts: alts, ends: ends, i: run.i, ek: run.ek, leg: j, planMs: pm, patch: patch ,
    endMs: null, lastMs: null, toDest: run.ek === nds.length - 1, wk: 0, eg: (s.info && s.info.eg) || 0, tz: tzm };
  var em0 = s.state.etaMs || [], p0 = em0[run.i] != null && isFinite(+em0[run.i]) ? +em0[run.i] : null, sh0 = (pm != null && p0 != null) ? pm - p0 : 0;      // s508: 고르기 창 시각 — 계획을 실시간 승차 시각만큼 밀어 둔다
  if (em0[run.ek] != null && isFinite(+em0[run.ek])) out.endMs = +em0[run.ek] + sh0;
  if (em0[nds.length - 1] != null && isFinite(+em0[nds.length - 1])) out.lastMs = +em0[nds.length - 1] + sh0;
  return out;
}
// s319: 달리는 안내(state)에 옮길 '고른 번호' 변경분 — 엔진이 번호마다 미리 만들고, 앱은 그대로 끼워 넣기만 한다(계산 없음).
//   { bl:{kind,i,cc,sid,no[,ends][,endSwap]}, nodes:[{i,lineName[,name]}], stops:[{i,lat,lng}], targets:[{nodeIdx,name?,nextLine?}] }. 앱은 bl.pickMs(고른 차 도착 ms)만 더한다.
function rideBusLegPatch(state, run, no, cc, sid, ends) {
  var nds = state.eta.nodes, out = { bl: { kind: 'bus', i: run.i, cc: cc, sid: sid, no: no }, nodes: [], stops: [], targets: [] }, k;
  var en = no !== run.no ? ends[no] : null, endSwap = null;
  if (Object.keys(ends).length) out.bl.ends = ends;
  if (en && en.n && en.la != null && en.lo != null && (en.d >= 40 || en.n !== (nds[run.ek] && nds[run.ek].name))) endSwap = { n: en.n, d: en.d, from: nds[run.ek] ? String(nds[run.ek].name || '') : '' };
  for (k = run.i; k <= run.ek; k++) out.nodes.push({ i: k, lineName: no });
  if (endSwap) {
    out.bl.endSwap = endSwap;
    out.nodes[out.nodes.length - 1].name = en.n;
    out.stops.push({ i: run.ek, lat: en.la, lng: en.lo });
  }
  var tgs = (state.cfg && state.cfg.targets) || [], pre = null;
  tgs.forEach(function (t) {
    if (!t) return;
    if (endSwap && t.nodeIdx === run.ek) out.targets.push({ nodeIdx: t.nodeIdx, name: en.n });
    if (no !== run.no && t.nextLine != null && String(t.nextLine) === String(run.no) && t.nodeIdx < run.i && (!pre || t.nodeIdx > pre.nodeIdx)) pre = t;
  });
  if (pre) out.targets.push({ nodeIdx: pre.nodeIdx, nextLine: no });
  return out;
}
// 중간 환승 버스의 후보 줄: 계획한 번호(ask.no)와 비슷한 때(5분 이내)에 오는 다른 번호만 남긴다. 사용자가 그 정류장에 닿기 전에 떠나는 차(계획 시각 90초 전보다 이른 것)는 뺀다.
//   기준 = 계획 번호의 가장 이른(그 시각 이후) 도착 — 없으면 계획 시각. 다른 번호가 하나도 안 남으면 [] (묻지 않는다).
var RST_LEG_NEAR_MS = 5 * 60000, RST_LEG_MISS_MS = 90000;
function rideBusLegItems(items, ask, nowMs) {
  if (!Array.isArray(items) || !ask) return [];
  var plan = ask.planMs != null && isFinite(+ask.planMs) ? +ask.planMs : null, now = Number(nowMs);
  var floor = plan != null ? plan - RST_LEG_MISS_MS : (isFinite(now) ? now : 0);
  var live = items.filter(function (it) { return it && isFinite(+it.ms) && +it.ms >= floor; });
  var own = live.filter(function (it) { return String(it.no || '') === String(ask.no || ''); }), base = own.length ? +own[0].ms : (plan != null ? plan : (live.length ? +live[0].ms : null));
  if (base == null) return [];
  var keep = live.filter(function (it) { return String(it.no || '') === String(ask.no || '') || Math.abs(+it.ms - base) <= RST_LEG_NEAR_MS; });
  var nos = {}; keep.forEach(function (it) { nos[String(it.no || '')] = 1; });
  if (Object.keys(nos).length < 2) return [];
  return keep.slice(0, 6);
}
function rideBusItems(list, nowMs, maxSec) {
  var out = [], k, n = Number(nowMs), cap = isFinite(+maxSec) && +maxSec > 0 ? Math.min(+maxSec, 3600) : RST_PICK_MAX_SEC;      // s507: 결과 화면 고르기는 20분 안까지
  if (!Array.isArray(list) || !isFinite(n)) return out;
  var s = list.map(Number).filter(function (v) { return isFinite(v) && v > 0 && v <= cap; }).sort(function (a, b) { return a - b; });
  for (k = 0; k < s.length && out.length < RST_PICK_MAX_N; k++) out.push({ sec: Math.round(s[k]), ms: Math.round(n + s[k] * 1000) });
  return out;
}
// s265 (YJ: 같은 곳으로 가는 버스가 여러 번호면 팝업에서 고르게): 정류장 도착정보 맵(번호 → 초 목록)에서 내 번호 + 대체 번호들의 10분 안 도착을 번호마다 가장 빠른 2대씩 모아
//   빠른 순 최대 6줄 — [{ no, sec, ms }]. noOf(번호) = 도착정보 맵의 열쇠 규칙(숫자만 남기기 등)을 워커가 넘긴다(없으면 번호 그대로).
function rideBusItemsMulti(map, nos, nowMs, noOf, maxSec) {
  var out = [], seen = {}, k;
  if (!map || typeof map !== 'object' || !Array.isArray(nos)) return out;
  for (k = 0; k < nos.length; k++) {
    var no = String(nos[k] || ''); if (!no || seen[no]) continue; seen[no] = 1;
    var list = map[no] || (typeof noOf === 'function' ? map[noOf(no)] : null);
    rideBusItems(list, nowMs, maxSec).slice(0, 2).forEach(function (it) { out.push({ no: no, sec: it.sec, ms: it.ms }); });
  }
  out.sort(function (a, b) { return a.sec - b.sec; });
  return out.slice(0, 6);
}

// ★ s508 (YJ: 버스 타는 정류장 원을 꾹 누르면 탈 버스를 다시 고르게): 꾹 눌러 고르는 창의 줄 — 갈아타는 버스(leg)는 계획(또는 실시간) 승차 시각보다 1분 반 넘게 이른 차를 빼고, 번호 수와 상관없이
//   빠른 순 최대 6줄. 창이 볼 시간(maxSec): 그 정류장 승차가 한참 뒤인 중간 버스 구간이면 계획 시각 + 15분까지 본다(20분 ~ 60분).
function rideBusLpWin(ask, nowMs) {
  var n = Number(nowMs), p = ask && ask.planMs != null && isFinite(+ask.planMs) ? +ask.planMs : null;
  if (p == null || !isFinite(n)) return RST_RES_MAX_SEC;
  return Math.max(RST_RES_MAX_SEC, Math.min(3600, Math.round((p - n) / 1000) + 900));
}
function rideBusLpItems(items, ask, nowMs, leg) {
  if (!Array.isArray(items) || !ask) return [];
  var plan = ask.planMs != null && isFinite(+ask.planMs) ? +ask.planMs : null, now = Number(nowMs);
  var floor = (leg && plan != null) ? plan - RST_LEG_MISS_MS : (isFinite(now) ? now : 0);      // 첫 버스는 지금부터(늦을 차는 줄 글이 알린다) · 갈아타는 버스는 그 정류장에 닿는 때부터
  return items.filter(function (it) { return it && isFinite(+it.ms) && +it.ms >= floor; }).slice(0, 6);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { rideTrainAsk: rideTrainAsk, rideStart: rideStart, RST_V: RST_V, rideBusAsk: rideBusAsk, rideBusLegAsk: rideBusLegAsk, rideBusLegItems: rideBusLegItems, rideBusItems: rideBusItems, rideBusItemsMulti: rideBusItemsMulti, rideBusTimes: rideBusTimes, RST_RES_MAX_SEC: RST_RES_MAX_SEC, rideBusLpWin: rideBusLpWin, rideBusLpItems: rideBusLpItems, rideCarPoints: rideCarPoints, rstCarOk: rstCarOk };
