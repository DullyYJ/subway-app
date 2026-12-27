// 탑승 시작 엔진 Worker 연결부 — POST /ride/start (engine/ride-start.js 의 rideStart). route-v2 의 handleFetch 에 `if (url.pathname === "/ride/start") return handleRideStart(request, env);` 를 넣는다.
//   본문(JSON 글, Content-Type: text/plain): { cap(12 이상), r:{ data(경로 응답 그대로), tab, a, b, bt, rb, now, tz, th, allowed? } }
//   엔진은 아무것도 저장하지 않는다. 돌려주는 state 는 앱이 그대로 들고 있다가 5초마다 /ride-standby 에 실어 보낸다.
// ★ s456 (YJ: "경로 설정시에는 무조건 시간표 기반으로"): 버스에서 내려 갈아타는 지하철 승차역에 그 역의 공식 시각표(출발 분)를 싣는다 — node.tt = [처음 안내한 열차 뒤 60분 안의 출발 분, 16개까지].
//   앞 구간(버스)이 늦어 처음 안내한 열차를 놓치게 되면 ride-eta 가 '예정 + 늦은 만큼'이 아니라 이 시각표의 다음 열차로 옮긴다(_reTtNext). 폰은 이 뒤로 서버에 묻지 않아도 된다(규칙 4).
//   방향을 알 수 없거나(다음 역이 같은 노선이 아님) 시각표가 없으면 싣지 않는다 — 그때는 예전처럼 '예정 + 늦은 만큼'으로 보이다가 환승역에 닿아 /board-live 답으로 맞춘다.
var RST_TT_SPAN_MIN = 60, RST_TT_MAX = 16;
function rstXferSubIdx(state) {
  var out = [], nodes = state && state.eta && state.eta.nodes, k;
  if (!Array.isArray(nodes)) return out;
  for (k = 2; k + 1 < nodes.length; k++) {
    var nd = nodes[k], pv = nodes[k - 1], nx = nodes[k + 1];
    if (!nd || !pv || !nx || nd.isSub !== true || nd.isBus === true || pv.isBus !== true || pv.isSub === true) continue;
    if (nd.planMin == null || !isFinite(+nd.planMin) || nx.isSub !== true || String(nx.lineName || '') !== String(nd.lineName || '') || !nd.name || !nx.name) continue;
    out.push(k);
  }
  return out;
}
function rstAttachXferTT(state, nt, baseMs) {
  var done = 0;
  try {
    if (!nt || typeof nt.boardTimes !== 'function') return 0;
    var idx = rstXferSubIdx(state), nodes = state.eta.nodes, q, j;
    for (q = 0; q < idx.length; q++) {
      var nd = nodes[idx[q]], nx = nodes[idx[q] + 1], pm = +nd.planMin, tb = null;
      try { tb = nt.boardTimes({ line: String(nd.lineName || ''), from: String(nd.name), to: String(nx.name), baseMs: baseMs }); } catch (e1) { tb = null; }
      var times = tb && Array.isArray(tb.times) ? tb.times : null, tt = [];
      if (!times) continue;
      for (j = 0; j < times.length; j++) {
        var t = +times[j]; if (!isFinite(t)) continue;
        var d = t - pm; d = d - Math.round(d / 1440) * 1440;          // 자정 접힘(ride-eta 의 _reFold 와 같다)
        if (d > 0 && d <= RST_TT_SPAN_MIN) tt.push(pm + d);
      }
      tt.sort(function (a, b) { return a - b; });
      tt = tt.filter(function (v, i2) { return i2 === 0 || v !== tt[i2 - 1]; }).slice(0, RST_TT_MAX);
      if (tt.length && !(Array.isArray(nd.tt) && nd.tt.length)) { nd.tt = tt; done++; }      // s584: 경로 응답의 시각표 목록(ride-start)이 이미 있으면 그대로
    }
  } catch (e) { }
  return done;
}
async function handleRideStart(request, env) {
  var H = { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Cache-Control": "no-store" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (request.method !== "POST") return new Response(JSON.stringify({ ok: false, error: "post-only" }), { status: 405, headers: H });
  var raw = await request.text();
  if (raw.length > 3000000) return new Response(JSON.stringify({ ok: false, error: "body-too-long" }), { status: 413, headers: H });
  var body;
  try { body = JSON.parse(raw); } catch (e) { return new Response(JSON.stringify({ ok: false, error: "bad-json" }), { status: 400, headers: H }); }
  if (!body || typeof body !== "object") return new Response(JSON.stringify({ ok: false, error: "bad-body" }), { status: 400, headers: H });
  var out;
  try { out = rideStart({ cap: Number(body.cap) || 0 }, body.r); } catch (e2) { return new Response(JSON.stringify({ ok: false, error: String(e2 && e2.message || e2) }), { status: 500, headers: H }); }
  // s456: 버스→지하철 환승이 있는 경로면 그 승차역 시각표를 state 에 싣는다(시각표는 보통 이미 메모리에 있다 — 늦으면 2초에서 끊고 싣지 않는다).
  try {
    if (out && out.ok && out.state && typeof ntEnsure === "function" && rstXferSubIdx(out.state).length) {
      var ttTimer = null, ttCut = new Promise(function (res) { ttTimer = setTimeout(function () { res(null); }, 2000); });
      var nt = await Promise.race([Promise.resolve().then(function () { return ntEnsure(env); }).then(function (v) { return v; }, function () { return null; }), ttCut]);
      if (ttTimer) clearTimeout(ttTimer);
      if (nt) rstAttachXferTT(out.state, nt, isFinite(Number(body.r && body.r.now)) ? Number(body.r.now) : Date.now());
    }
  } catch (e3) { }
  out.ver = ENGINE_VERSION;
  return new Response(JSON.stringify(out), { status: out.ok ? 200 : 400, headers: H });
}

// ★ s200 POST /ride/buspick — 첫 구간이 버스면 정류장 도착정보에서 10분 안에 오는 버스를 골라 보여 줄 안내창(kind:bpick)을 만든다. route-v2 의 handleFetch 에 `if (url.pathname === "/ride/buspick") return handleRideBusPick(request, env);` 를 넣는다.
//   본문은 /ride/start 와 같다({ cap, r }). 답: { ok:true, ask:false } (고를 것이 없다 — 그냥 시작) | 안내창 화면(dialogScreen) + ask:true + info.items:[{ sec, ms }]. 앱은 단추 dl.bp.N 의 N 번째 ms 를 /ride/start 의 r.pick.ms 로 보낸다.
async function handleRideBusPick(request, env) {
  var H = { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Cache-Control": "no-store" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (request.method !== "POST") return new Response(JSON.stringify({ ok: false, error: "post-only" }), { status: 405, headers: H });
  var raw = await request.text();
  if (raw.length > 3000000) return new Response(JSON.stringify({ ok: false, error: "body-too-long" }), { status: 413, headers: H });
  var body;
  try { body = JSON.parse(raw); } catch (e) { return new Response(JSON.stringify({ ok: false, error: "bad-json" }), { status: 400, headers: H }); }
  if (!body || typeof body !== "object") return new Response(JSON.stringify({ ok: false, error: "bad-body" }), { status: 400, headers: H });
  var nil = function () { return new Response(JSON.stringify({ ok: true, v: 1, ask: false, ver: ENGINE_VERSION }), { headers: H }); };
  var carTop = body.car === 2;      // s513 (YJ: "차량이동 버튼이 없어"): 결과 화면 버스 창 · 첫 버스 정류장 꾹 누르기 창에도 맨 위 [차량 이동] — 제목 · 버스 줄은 그대로(경유지 후보가 있을 때만)
  if (carTop) { var carN2 = 0; try { carN2 = rideCarPoints({ cap: Number(body.cap) || 0 }, body.r).length; } catch (eC2) { carN2 = 0; } if (!carN2) carTop = false; }
  var carAsk = body.car === 1 || body.car === true;      // s511: 출발점을 꾹 눌렀다 — 버스가 없어도 [차량 이동(경유지 선택)] 하나는 묻는다(경유지 후보가 있을 때)
  if (carAsk) {
    var carN = 0; try { carN = rideCarPoints({ cap: Number(body.cap) || 0 }, body.r).length; } catch (eC) { carN = 0; }
    if (!carN) carAsk = false;
    else { var nil0 = nil; nil = function () { var cc = null; try { cc = dialogScreen({ cap: Number(body.cap) || 0 }, { kind: 'bpick', items: [], car: 1, lp: 1 }); } catch (eD) { cc = null; } if (!cc || !cc.ok) return nil0(); cc.ask = true; cc.car = 1; cc.ver = ENGINE_VERSION; return new Response(JSON.stringify(cc), { headers: H }); }; }
  }
  var view = body.view === 'res' ? 'res' : (body.view === 'lp' ? 'lp' : '');      // s508: 'lp' = 버스 타는 정류장 칸을 꾹 눌러 다시 고르기(번호 수와 상관없이 · 하나여도 묻는다 · 고르면 경로를 그 버스로 다시 맞춘다) · s507: 'res' = 경로 결과 화면에서 바로 묻는 고르기(번호가 둘 이상일 때만 · 20분 안 · 고르면 그 버스로 안내 시작)
  var cap = Number(body.cap) || 0, ask = null, legMode = !!(body.r && typeof body.r === 'object' && body.r.leg != null);      // s319: r.leg = 중간에 갈아타는 버스 구간(0부터) — 없으면 첫 구간 버스(시작 때)
  try { ask = legMode ? rideBusLegAsk({ cap: cap, lp: view === 'lp' }, body.r) : rideBusAsk({ cap: cap }, body.r); } catch (e2) { ask = null; }
  if (!ask && view === 'lp' && !legMode && !carAsk && body.r && typeof body.r === 'object') {          // s508: 첫 대중교통이 버스가 아니면(지하철 뒤 버스) 첫 버스 구간을 중간 구간처럼 묻는다
    try { body.r.leg = 0; legMode = true; ask = rideBusLegAsk({ cap: cap, lp: true }, body.r); } catch (e2b) { ask = null; }
  }
  if (!ask) return nil();
  var m = null;
  try {
    if (typeof liveCityOk === "function" && !liveCityOk(env, ask.cc, ask.sid)) return nil();
    var timer = null, cut = new Promise(function (res) { timer = setTimeout(function () { res(null); }, 3800); });
    m = await Promise.race([Promise.resolve().then(function () { return fetchStopArrivalsAny(ask.cc, ask.sid, env, Date.now() + 3500, typeof LIVE_BUDGET_REF !== "undefined" ? LIVE_BUDGET_REF : { used: 0 }, null); }), cut]);
    if (timer) clearTimeout(timer);
  } catch (e3) { m = null; }
  var items = [];
  try { items = rideBusItemsMulti(m, [ask.no].concat(ask.alts || []), body.r && body.r.now, typeof noKey === "function" ? noKey : null, view === 'lp' ? rideBusLpWin(ask, body.r && body.r.now) : (view === 'res' && !legMode ? RST_RES_MAX_SEC : 0)); } catch (e5) { items = []; }
  if (view === 'lp') { try { items = rideBusLpItems(items, ask, body.r && body.r.now, legMode); } catch (e6b) { items = []; } }
  else if (legMode) { try { items = rideBusLegItems(items, ask, body.r && body.r.now); } catch (e6) { items = []; } }      // s319: 계획 번호와 5분 안에 오는 다른 번호가 있을 때만 묻는다
  if (!items.length) return nil();
  items.forEach(function (it) { var e = ask.ends && ask.ends[it.no]; it.en = (e && e.n) ? e.n : (it.no === ask.no ? ask.end : ''); });
  if (!legMode || view === 'lp') { try { items = rideBusTimes(items, ask, body.r && body.r.now); } catch (e7) { } }      // s507: 줄마다 정류장 도착 · 내리는 곳 도착 · 목적지 도착 시각
  if (view === 'res') {                                                                                 // s507: 결과 화면에서는 같은 곳으로 가는 번호가 둘 이상일 때만 묻는다(하나뿐이면 경로 확정 때 예전처럼)
    var vn = {}; items.forEach(function (it) { vn[String(it.no || '')] = 1; });
    if (Object.keys(vn).length < 2) return nil();
  }      // s293c: 버스마다 한 줄 — '○○에서 내려요'(대체 번호는 그 번호가 내리는 정류장, 내 번호는 계획한 하차 정류장)
  if (items.length === 1 && !legMode && view !== 'lp') {          // s250 (YJ: "어차피 버스 오는 게 하나뿐이면 묻지 말고 그 버스를 타게"): 하나뿐이면 묻지 않는다 — 그 버스를 따라가도록 도착 시각(ms)만 돌려준다(s265: 번호도)
    return new Response(JSON.stringify({ ok: true, v: 1, ask: false, auto: { ms: items[0].ms, sec: items[0].sec, no: items[0].no }, ver: ENGINE_VERSION }), { headers: H });
  }
  var card;
  try { card = dialogScreen({ cap: cap }, { kind: "bpick", no: ask.no, stop: ask.stop, items: items, mid: legMode ? 1 : 0, res: view === 'res' ? 1 : 0, lp: view === 'lp' ? 1 : 0, car: (carAsk || (carTop && !legMode)) ? 1 : 0, carKeep: (!carAsk && carTop && !legMode) ? 1 : 0, end: ask.end, win: view === 'lp' ? Math.round(rideBusLpWin(ask, body.r && body.r.now) / 60) : (view === 'res' && !legMode ? 20 : 10) }); } catch (e4) { card = null; }
  if (!card || !card.ok) return nil();
  card.ask = true; card.ver = ENGINE_VERSION; if (carAsk || (carTop && !legMode)) card.car = 1;
  if (legMode) card.leg = { j: ask.leg, i: ask.i, ek: ask.ek, cc: ask.cc, sid: ask.sid, no: ask.no, end: ask.end, ends: ask.ends, patch: ask.patch };      // 앱이 고른 번호를 달리는 안내(state)에 옮길 때 쓴다
  return new Response(JSON.stringify(card), { headers: H });
}

// ★ s511 POST /ride/carpick — 차량 이동 경유지 고르기 카드(kind:wpick). 본문은 /ride/start 와 같다({ cap, r }). 답: 카드 + ask:true + info.items:[{ i, name }] | { ok:true, ask:false }(고를 곳이 없다).
//   앱은 dl.bp.N 의 N 번째 i 를 r.car 로 /ride/start 에 실어 보낸다(엔진이 그 경유지까지 차로 · 거기서부터 대중교통).
async function handleRideCarPick(request, env) {
  var H = { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Cache-Control": "no-store" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (request.method !== "POST") return new Response(JSON.stringify({ ok: false, error: "post-only" }), { status: 405, headers: H });
  var raw = await request.text();
  if (raw.length > 3000000) return new Response(JSON.stringify({ ok: false, error: "body-too-long" }), { status: 413, headers: H });
  var body;
  try { body = JSON.parse(raw); } catch (e) { return new Response(JSON.stringify({ ok: false, error: "bad-json" }), { status: 400, headers: H }); }
  if (!body || typeof body !== "object") return new Response(JSON.stringify({ ok: false, error: "bad-body" }), { status: 400, headers: H });
  var cap = Number(body.cap) || 0, pts = [];
  try { pts = rideCarPoints({ cap: cap }, body.r); } catch (e2) { pts = []; }
  if (!pts.length) return new Response(JSON.stringify({ ok: true, v: 1, ask: false, ver: ENGINE_VERSION }), { headers: H });
  var card = null;
  try { card = dialogScreen({ cap: cap }, { kind: 'wpick', items: pts }); } catch (e3) { card = null; }
  if (!card || !card.ok) return new Response(JSON.stringify({ ok: true, v: 1, ask: false, ver: ENGINE_VERSION }), { headers: H });
  card.ask = true; card.ver = ENGINE_VERSION;
  card.info = { n: pts.length, items: pts.map(function (p) { return { i: p.i, name: p.name }; }) };
  return new Response(JSON.stringify(card), { headers: H });
}

// ★ s584 POST /ride/trainpick — 지하철 역을 눌러 출발 시각 고르기 카드(kind:tpick). 본문은 /ride/start 와 같다({ cap, r }) + r.seg(구간 번호). 답: 카드 + ask:true + seg · i(안내 노드) + info.items:[{ ms }] | { ok:true, ask:false, msg? }.
//   앱은 dl.bp.N 의 ms 를 결과 사실 r.dp[탭][구간] 에 넣어 다시 그리고(확정 전), 안내 중이면 안내 엔진에 act 'pick:<노드>:<ms>' 를 보낸다. dl.ok(자동으로) = 고른 것을 지운다.
async function handleRideTrainPick(request) {
  var H = { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Cache-Control": "no-store" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (request.method !== "POST") return new Response(JSON.stringify({ ok: false, error: "post-only" }), { status: 405, headers: H });
  var raw = await request.text();
  if (raw.length > 3000000) return new Response(JSON.stringify({ ok: false, error: "body-too-long" }), { status: 413, headers: H });
  var body;
  try { body = JSON.parse(raw); } catch (e) { return new Response(JSON.stringify({ ok: false, error: "bad-json" }), { status: 400, headers: H }); }
  if (!body || typeof body !== "object") return new Response(JSON.stringify({ ok: false, error: "bad-body" }), { status: 400, headers: H });
  var cap = Number(body.cap) || 0, ask = null, card = null, nil = function (m) { return new Response(JSON.stringify({ ok: true, v: 1, ask: false, msg: m || "", ver: ENGINE_VERSION }), { headers: H }); };
  try { ask = rideTrainAsk({ cap: cap }, body.r); } catch (e2) { ask = null; }
  if (!ask) return nil();
  if (!ask.items) {                                            // 고를 수 없는 까닭(이미 탐 · 남은 열차 없음)은 글만 있는 카드로 — 앱에는 아래쪽 알림(토스트)이 없다
    try { card = dialogScreen({ cap: cap }, { kind: "tpick", items: [], msg: ask.msg }); } catch (e4) { card = null; }
    if (!card || !card.ok) return nil(ask.msg);
    card.ask = false; card.msg = ask.msg; card.ver = ENGINE_VERSION;
    return new Response(JSON.stringify(card), { headers: H });
  }
  try { card = dialogScreen({ cap: cap }, Object.assign({ kind: "tpick" }, ask)); } catch (e3) { card = null; }
  if (!card || !card.ok) return nil();
  card.ask = true; card.seg = ask.seg; card.i = ask.i; card.ver = ENGINE_VERSION;
  card.info = { n: ask.items.length, items: ask.items.map(function (x) { return { ms: x.ms, h: x.h }; }) };
  return new Response(JSON.stringify(card), { headers: H });
}
