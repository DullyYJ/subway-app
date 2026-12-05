// 길동무 — 열차별 시각표(KRIC)로 지하철 구간의 '탈 열차'와 역마다 시각을 정확히 정한다 (2026-12-05 s488)
//
// ★ YJ: "9호선 급행도 정확히 맞춰야지".
//   예전: 경로 탐색이 급행 구간을 '급행 대기 3분 칸 평균(xpWaitSec) + 역 사이 걸리는 시간 중앙값'으로 그렸고, 그 위에 시각표(아무 열차나) 대기를 더했다.
//   그래서 9호선 출근 2:1(급행:일반) 시간대에 내리는 시각이 2~3분씩 어긋났다(예: 월 06:00 김포공항→여의도 = 엔진 06:14:44, 실제 E9112 06:06 출발 → 06:24:30).
//   이제: D1 kric_tt(코레일 철도정보 열차별 시각표 — 열차 번호 · 역마다 도착/출발 · 급행 여부, 크론이 계속 새로 받아 둔다)를 그대로 써서
//   그 시각에 승강장에 닿았을 때 '목적지에 가장 일찍 내리는' 열차(필요하면 같은 승강장 급행↔일반 갈아타기 포함)를 고르고,
//   그 열차의 실제 시각으로 대기 · 역마다 시각 · 하차 시각을 다시 적는다.
//
// 순수 함수만 둔다(Worker 연결 · D1 읽기는 next-train-worker.js). 시험: test/train_tt.test.js
//
// KRIC 자료 한 줄 = '열차번호,도착HHMMSS,출발HHMMSS,출발역코드,종착역코드' (열차번호 E… = 급행, C… = 일반)
//   · 도착이 비었는데 이 역이 열차의 출발역이 아니면 = 서지 않고 지나감(주말 자료에 있다). 출발이 비었는데 종착역이 아니면 = 지나감.
//   · 03:00 전 시각은 전날 운행의 연장(24시 넘김) — 하루 안 초에 86400 을 더한다.

// 노선 이름(경로 응답의 lane.name) → KRIC 운영기관·노선 코드와 요일 코드(8 = 평일, 9 = 토·일·공휴일, 7 = 토요일이 따로 있는 노선)
var TTX_LINES = { '9호선': { opr: 'S9', ln: '9', day: { DAY: '8', SAT: '9', SUN: '9' } } };
var TTX_SWAP_SEC = 30;          // 같은 승강장에서 급행↔일반 갈아탈 때 최소 여유(내린 열차 도착 → 탈 열차 출발)
var TTX_MAX_WAIT_SEC = 1800;    // 첫 열차를 이보다 오래 기다려야 하면 쓰지 않는다(막차 뒤 · 자료 빈 시간 — 예전 계산으로 간다)
var TTX_HORIZON_SEC = 2 * 3600; // 승강장 도착 뒤 이 안의 시각만 본다(첫 대기 30분 + 9호선 끝에서 끝 일반 약 75분)
var TTX_TAIL_SEC = 3 * 3600;    // 03:00 전 = 전날 운행

function ttxLineOf(name) {
  var s = String(name || '').replace(/\s+/g, '');
  for (var k in TTX_LINES) if (s === k || s.indexOf(k) === 0) return TTX_LINES[k];
  return null;
}
// 요일 코드: dayCode = 'DAY'|'SAT'|'SUN'(ntSvcDayInfo 가 정한 운행일 기준) → KRIC day
function ttxDayKey(L, dayCode) { return L && L.day ? (L.day[dayCode] || L.day.DAY) : null; }
function ttxKey(L, dayCode) { return L ? L.opr + '|' + L.ln + '|' + ttxDayKey(L, dayCode) : null; }

// 역 이름 맞추기: 띄어쓰기 · 괄호 속 부기명 · 끝의 '역' 을 뗀다 ('흑석(중앙대입구)' = '흑석', '올림픽공원(한국체대)' = '올림픽공원')
function ttxNorm(nm) {
  return String(nm || '').replace(/\s+/g, '').replace(/\([^)]*\)/g, '').replace(/역$/, '');
}
function ttxSec(h) {
  h = String(h || '');
  if (!/^\d{6}$/.test(h)) return null;
  var s = (+h.slice(0, 2)) * 3600 + (+h.slice(2, 4)) * 60 + (+h.slice(4, 6));
  return s < TTX_TAIL_SEC ? s + 86400 : s;
}
// 한 역의 자료 → [{ tn, a, d, stop, x, o, e }] (a/d = 운행일 안 초 · null, stop = 이 역에 서는가, x = 급행, o/e = 열차의 출발·종착역 코드)
function ttxParse(st, data) {
  var out = [], lines = String(data || '').split('\n');
  for (var i = 0; i < lines.length; i++) {
    var p = lines[i].split(',');
    if (p.length < 3 || !p[0]) continue;
    var a = ttxSec(p[1]), d = ttxSec(p[2]);
    if (a == null && d == null) continue;
    var org = p[3] || '', dst = p[4] || '';
    var pass = (a == null && org !== '' && org !== st) || (d == null && dst !== '' && dst !== st);
    if (a != null && d != null && d < a) d += 86400;          // 자정을 사이에 둔 정차(23:59:30 도착 · 00:00:00 출발)
    out.push({ tn: p[0], a: a, d: d, stop: !pass, x: p[0].charAt(0) === 'E', o: org, e: dst });
  }
  return out;
}
function ttxT0(r) { return r.d != null ? r.d : r.a; }      // 이 역을 떠나는 시각
function ttxT1(r) { return r.a != null ? r.a : r.d; }      // 이 역에 닿는 시각

// D1 행들 [{ st, nm, data }] (한 노선 · 한 요일의 모든 역) → 색인 { by:{역이름:{st,pos}}, trips:[{ tn, x, s:[{pos,a,d,stop}] }], at:{pos:[[trip,k]…]} }
//   ① 역 순서(pos): 가장 많은 역에 서는 일반 열차의 시각 순서. ② 열차마다 역 순서대로 묶는다(출발·종착역 코드로 방향).
//   ③ ★ 이어 붙이기: KRIC 평일 9호선 상선 급행은 염창→당산 사이에서 열차 번호가 한 대씩 어긋나 있다(같은 번호인데 당산 시각이 염창보다 앞선다 —
//      2026-12-05 확인: 평일 급행 121대 전부, 주말 0대). 번호를 믿지 않고, 시각이 거꾸로 가는 자리에서 열차를 끊은 뒤
//      끊긴 앞 조각을 '그 뒤 역에서 가장 먼저 시작하는 같은 종류(급행/일반)·같은 방향 뒤 조각'(15분 안)에 시간순으로 잇는다.
function ttxIndex(rows) {
  var by = {}, st = [], i, j;
  (rows || []).forEach(function (r) {
    if (!r || !r.nm) return;
    var k = ttxNorm(r.nm);
    if (!k || by[k]) return;
    by[k] = { st: String(r.st || ''), pos: -1 };
    st.push({ k: k, st: String(r.st || ''), recs: ttxParse(String(r.st || ''), r.data || '') });
  });
  // ① 역 순서
  var cnt = {}, tBy = {};
  st.forEach(function (S, si) { S.recs.forEach(function (r) { if (r.x) return; cnt[r.tn] = (cnt[r.tn] || 0) + 1; (tBy[r.tn] = tBy[r.tn] || []).push([si, ttxT1(r)]); }); });
  var refTn = null;
  for (var tn in cnt) if (refTn == null || cnt[tn] > cnt[refTn]) refTn = tn;
  var posOf = {}, np = 0;
  if (refTn) {
    var ref = tBy[refTn].slice().sort(function (p, q) { return p[1] - q[1]; });
    if (ref.length >= 2 && st[ref[0][0]].st > st[ref[ref.length - 1][0]].st) ref.reverse();      // 코드가 작은 쪽을 앞으로(방향만 정하는 것)
    ref.forEach(function (x) { if (posOf[st[x[0]].st] == null) posOf[st[x[0]].st] = np++; });
  }
  st.slice().sort(function (p, q) { return p.st < q.st ? -1 : 1; }).forEach(function (S) { if (posOf[S.st] == null) posOf[S.st] = np++; });
  st.forEach(function (S) { by[S.k].pos = posOf[S.st]; });
  // ② 열차 묶기
  var raw = {};
  st.forEach(function (S) {
    var pos = posOf[S.st];
    S.recs.forEach(function (r) {
      var T = raw[r.tn] || (raw[r.tn] = { tn: r.tn, x: r.x, o: r.o, e: r.e, s: [] });
      T.s.push({ pos: pos, a: r.a, d: r.d, stop: r.stop });
    });
  });
  var pieces = [];
  for (var t in raw) {
    var T = raw[t], po = posOf[T.o], pe = posOf[T.e], up;
    if (po != null && pe != null && po !== pe) up = pe > po;
    else { var s0 = T.s.slice().sort(function (p, q) { return ttxT1(p) - ttxT1(q); }); up = s0.length < 2 || s0[s0.length - 1].pos >= s0[0].pos; }
    T.s.sort(function (p, q) { return up ? p.pos - q.pos : q.pos - p.pos; });
    var cur = { tn: T.tn, x: T.x, up: up, s: [T.s[0]], pre: false, suf: false };
    for (j = 1; j < T.s.length; j++) {
      var p0 = T.s[j - 1], p1 = T.s[j];
      if (p1.pos === p0.pos || ttxT1(p1) < ttxT0(p0)) {                  // 시각이 거꾸로(또는 한 역에 두 번) — 여기서 끊는다
        cur.pre = true; pieces.push(cur);
        cur = { tn: T.tn, x: T.x, up: up, s: [p1], pre: false, suf: true };
      } else cur.s.push(p1);
    }
    pieces.push(cur);
    if (!cur.suf && po != null) cur.orph = up ? cur.s[0].pos > po : cur.s[0].pos < po;      // 끊기지 않았는데 출발역보다 뒤에서 처음 나타나는 열차 — 번호 어긋남의 끝 조각일 수 있다
  }
  // ③ 이어 붙이기
  var heads = pieces.filter(function (P) { return P.pre; }).sort(function (p, q) { return ttxT1(p.s[p.s.length - 1]) - ttxT1(q.s[q.s.length - 1]); });
  var tails = pieces.filter(function (P) { return P.suf || P.orph; });
  var gone = [];
  for (i = 0; i < heads.length; i++) {
    var H = heads[i], hl = H.s[H.s.length - 1], te = ttxT0(hl), bestP = null;
    for (j = 0; j < tails.length; j++) {
      var C = tails[j];
      if (C.used || C === H || C.x !== H.x || C.up !== H.up) continue;
      var c0 = C.s[0], ts = ttxT1(c0);
      if ((H.up ? c0.pos <= hl.pos : c0.pos >= hl.pos) || ts < te || ts - te > 900) continue;
      if (!bestP || ts < ttxT1(bestP.s[0])) bestP = C;
    }
    if (!bestP) continue;
    bestP.used = true; gone.push(bestP);
    H.s = H.s.concat(bestP.s); H.pre = bestP.pre;
    if (H.pre) { heads.splice(i + 1, 0, H); }                         // 이어 붙인 뒤에도 또 끊겨 있으면 한 번 더
  }
  var trips = pieces.filter(function (P) { return gone.indexOf(P) < 0; }).map(function (P) { return { tn: P.tn, x: P.x, s: P.s }; });
  var at = {};
  trips.forEach(function (P, pi) { P.s.forEach(function (r, k) { (at[r.pos] = at[r.pos] || []).push([pi, k]); }); });
  return { by: by, n: st.length, trips: trips, at: at, fixed: gone.length };
}
function ttxPos(ix, nm) { var e = ix && ix.by && ix.by[ttxNorm(nm)]; return e ? e.pos : null; }

// 탈 열차 고르기 — names: 구간의 역 이름(타는 역 … 내리는 역, 지나는 역 포함) · tSec: 타는 역 승강장에 닿는 운행일 안 초.
//   열차 시각표를 시간순으로 훑어 '내리는 역에 가장 일찍 닿는' 방법을 찾는다(같은 승강장 급행↔일반 갈아타기 허용).
//   도착이 같으면 먼저 찾은(=먼저 탈 수 있고 덜 갈아타는) 방법을 둔다.
//   → { dep, arr, times:[역마다 초|null], segs:[{ tn, x, i0, i1, dep, arr }] } | null
function ttxPlan(ix, names, tSec) {
  var n = names ? names.length : 0;
  if (!ix || !ix.trips || n < 2 || !(tSec >= 0)) return null;
  var lo = tSec - 60, hi = tSec + TTX_HORIZON_SEC, i, j, idxOf = {}, seen = {};
  for (i = 0; i < n; i++) {
    var ps = ttxPos(ix, names[i]);
    if (ps == null) { if (i === 0 || i === n - 1) return null; continue; }
    if (idxOf[ps] == null) idxOf[ps] = i;
  }
  var trs = {};
  for (var pk in idxOf) {
    var L = ix.at[pk] || [];
    for (j = 0; j < L.length; j++) {
      var P = ix.trips[L[j][0]], r = P.s[L[j][1]], t = ttxT0(r);
      if (t < lo || t > hi) continue;
      (trs[L[j][0]] = trs[L[j][0]] || []).push({ i: idxOf[pk], a: r.a, d: r.d, stop: r.stop });
    }
  }
  var conns = [];
  for (var id in trs) {
    var s = trs[id];
    if (s.length < 2) continue;
    s.sort(function (p, q) { return p.i - q.i; });
    var okDir = true;
    for (j = 1; j < s.length; j++) if (s[j].i === s[j - 1].i || !(ttxT1(s[j]) >= ttxT0(s[j - 1]))) { okDir = false; break; }    // 반대 방향 열차
    if (!okDir) continue;
    for (j = 1; j < s.length; j++) {
      var p0 = s[j - 1], p1 = s[j];
      conns.push({ id: id, i: p0.i, j: p1.i, dep: ttxT0(p0), arr: ttxT1(p1), board: p0.stop && p0.d != null, alight: p1.stop && p1.a != null });
    }
  }
  conns.sort(function (p, q) { return p.dep - q.dep || q.i - p.i; });
  var INF = 1e15, best = [], via = [], reach = {}, boardAt = {};
  for (i = 0; i < n; i++) best.push(INF);
  best[0] = tSec;
  for (var c = 0; c < conns.length; c++) {
    var cn = conns[c];
    if (cn.dep < tSec) continue;
    if (cn.dep > hi || cn.dep >= best[n - 1]) break;               // 이미 내리는 역에 닿은 시각 뒤에 떠나는 열차는 볼 필요 없다
    if (!reach[cn.id]) {
      if (!cn.board) continue;
      var ready = cn.i === 0 ? best[0] : best[cn.i] + TTX_SWAP_SEC;
      if (!(ready <= cn.dep)) continue;
      reach[cn.id] = 1; boardAt[cn.id] = cn.i;
    }
    if (cn.alight && cn.arr < best[cn.j]) { best[cn.j] = cn.arr; via[cn.j] = { id: cn.id, i0: boardAt[cn.id] }; }
  }
  if (!(best[n - 1] < INF)) return null;
  var segs = [], at = n - 1, guard = 0;
  while (at > 0 && guard++ < n) {
    var v = via[at];
    if (!v) return null;
    segs.unshift({ id: v.id, tn: ix.trips[v.id].tn, x: ix.trips[v.id].x, i0: v.i0, i1: at });
    at = v.i0;
  }
  if (at !== 0) return null;
  var times = [];
  for (i = 0; i < n; i++) times.push(null);
  segs.forEach(function (sg) {
    var ss = trs[sg.id];
    for (var q = 0; q < ss.length; q++) {
      var e = ss[q];
      if (e.i < sg.i0 || e.i > sg.i1) continue;
      if (e.i === sg.i0) { sg.dep = e.d; if (times[e.i] == null) times[e.i] = e.d; }      // 갈아타는 역은 앞 열차가 닿은 시각을 둔다
      else times[e.i] = ttxT1(e);
      if (e.i === sg.i1) sg.arr = ttxT1(e);
    }
    delete sg.id;
  });
  var dep = segs[0].dep, arr = best[n - 1];
  if (dep == null || dep - tSec > TTX_MAX_WAIT_SEC) return null;
  times[0] = dep; times[n - 1] = arr;
  return { dep: dep, arr: arr, times: times, segs: segs };
}

// 빈 칸(지나가는 역 — 평일 급행 자료에는 지나는 역이 없다) 시각을 앞뒤 아는 시각 사이에 나눠 넣는다.
//   w: 원래 역마다 시각(stopSec) — 길이가 맞으면 그 간격 비율대로, 아니면 역 수대로 고르게.
function ttxFill(times, w) {
  var n = times.length, out = times.slice(), i = 0;
  var useW = Array.isArray(w) && w.length === n && w.every(function (x) { return typeof x === 'number' && isFinite(x); });
  while (i < n) {
    if (out[i] != null) { i++; continue; }
    var a = i - 1, b = i;
    while (b < n && out[b] == null) b++;
    if (a < 0 || b >= n) { i = b; continue; }
    var span = useW ? (w[b] - w[a]) : (b - a);
    for (var k = a + 1; k < b; k++) {
      var f = span > 0 ? (useW ? (w[k] - w[a]) / span : (k - a) / span) : (k - a) / (b - a);
      out[k] = Math.round(out[a] + (out[b] - out[a]) * Math.min(1, Math.max(0, f)));
    }
    i = b;
  }
  return out;
}

// 계획을 구간에 적는다: 역마다 시각(stopSec) · 하차(endSec) · 급행↔일반 갈아타기(trainChanges) — 뒤 구간은 늘거나 준 만큼 민다.
//   대기(ttWaitMs)는 부르는 쪽이 적는다(plan.dep - tSec). 돌려주는 값 = 하차가 밀린 초(+ 늦어짐 · - 당겨짐).
function ttxRewrite(path, sub, k, plan, names) {
  var leg = sub[k], ss = leg.startSec, oldEnd = leg.endSec;
  var full = ttxFill(plan.times, leg.stopSec);
  if (full.some(function (x) { return x == null; })) return null;
  var newEnd = ss + (plan.arr - plan.dep);
  var d = newEnd - oldEnd;
  leg.stopSec = full.map(function (x, i) { return i === 0 ? ss : ss + (x - plan.dep); });
  leg.endSec = newEnd;
  leg.sectionTime = Math.max(1, Math.round((newEnd - (leg.arriveSec != null ? leg.arriveSec : ss)) / 60));
  leg.xpWaitSec = null;                               // 급행 대기는 이제 실제 열차 대기(ttWaitMs)에 들어 있다
  var oldTc = Array.isArray(leg.trainChanges) ? leg.trainChanges.length : 0;
  var tc = [];
  for (var s = 1; s < plan.segs.length; s++) tc.push({ at: names[plan.segs[s].i0], idx: plan.segs[s].i0, to: plan.segs[s].x ? 'express' : 'local' });
  leg.trainChanges = tc.length ? tc : null;
  leg.ttx = { trains: plan.segs.map(function (g) { return { tn: g.tn, x: g.x ? 1 : 0, i0: g.i0, i1: g.i1 }; }), dep: plan.dep, arr: plan.arr };
  for (var j = k + 1; j < sub.length; j++) {
    var g = sub[j]; if (!g || !d) continue;
    if (g.startSec != null) g.startSec += d;
    if (g.arriveSec != null) g.arriveSec += d;
    if (g.endSec != null) g.endSec += d;
    if (Array.isArray(g.stopSec)) g.stopSec = g.stopSec.map(function (x) { return x + d; });
  }
  var inf = path && path.info;
  if (inf) {
    if (d && typeof inf.totalTime === 'number') inf.totalTime = Math.max(1, Math.round(inf.totalTime + d / 60));
    if (d && inf.trip && typeof inf.trip.arrSec === 'number') inf.trip.arrSec += d;
    if (tc.length !== oldTc && typeof inf.transferCount === 'number') inf.transferCount = Math.max(0, inf.transferCount + tc.length - oldTc);
    inf.ttx = (inf.ttx || 0) + 1;
  }
  return d;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { TTX_LINES: TTX_LINES, ttxLineOf: ttxLineOf, ttxDayKey: ttxDayKey, ttxKey: ttxKey, ttxNorm: ttxNorm, ttxSec: ttxSec, ttxParse: ttxParse, ttxIndex: ttxIndex, ttxPos: ttxPos, ttxPlan: ttxPlan, ttxFill: ttxFill, ttxRewrite: ttxRewrite };
