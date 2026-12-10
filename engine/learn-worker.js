// ★ s515 지연 학습 Worker 연결부 — POST /learn/ride (앱이 여정 끝에 한 번) · GET /learn/stats (모인 양 보기). 표는 D1(env.DB)에 스스로 만든다.
//   learn_seg: 노선 · 구간(a→b) · 요일(dt) · 시간대(hr)마다 합계(n · 계획 분 합 sp · 실제 분 합 sa · 차이 제곱 합 sd2) — 여정 한 건은 남기지 않는다.
//   learn_day: 날마다 받은 여정 수 · 구간 수.
var LEARN_READY = false, LEARN_IP = {};
async function learnTables(env) {
  if (LEARN_READY) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS learn_seg (line TEXT, mode TEXT, a TEXT, b TEXT, dt INTEGER, hr INTEGER, n INTEGER, sp REAL, sa REAL, sd2 REAL, ts INTEGER, PRIMARY KEY (line, a, b, dt, hr))").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS learn_day (day TEXT PRIMARY KEY, trips INTEGER, segs INTEGER)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS learn_dem (stn TEXT, mode TEXT, kind TEXT, dt INTEGER, hr INTEGER, n INTEGER, ts INTEGER, PRIMARY KEY (stn, kind, dt, hr))").run();      // s516 ② 수요 지도
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS learn_reco (st TEXT, slot TEXT, item TEXT, s INTEGER, o INTEGER, ts INTEGER, PRIMARY KEY (st, slot, item))").run();      // s516 ① 추천 학습
  LEARN_READY = true;
}
function learnH() { return { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Cache-Control": "no-store" }; }
async function handleLearnRide(request, env) {
  var H = learnH();
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (request.method !== "POST") return new Response(JSON.stringify({ ok: false, error: "post-only" }), { status: 405, headers: H });
  var ip = request.headers.get("CF-Connecting-IP") || "", now = Date.now();
  if (ip) { var last = LEARN_IP[ip] || 0; if (now - last < 20000) return new Response(JSON.stringify({ ok: false, error: "slow-down" }), { status: 429, headers: H }); LEARN_IP[ip] = now; }      // 한 기기가 20초에 한 번(여정은 그보다 길다)
  var raw = await request.text();
  if (raw.length > 40000) return new Response(JSON.stringify({ ok: false, error: "body-too-long" }), { status: 413, headers: H });
  var body; try { body = JSON.parse(raw); } catch (e) { return new Response(JSON.stringify({ ok: false, error: "bad-json" }), { status: 400, headers: H }); }
  var ex = learnExtract(body, now);
  if (!ex.ok && !learnDemandOf(body, now).length) return new Response(JSON.stringify({ ok: true, n: 0, why: ex.why, ver: ENGINE_VERSION }), { headers: H });
  if (!env || !env.DB) return new Response(JSON.stringify({ ok: false, error: "no-db" }), { status: 503, headers: H });
  try {
    await learnTables(env);
    var st = (ex.segs || []).map(function (s) {
      var d = s.act - s.plan;
      return env.DB.prepare("INSERT INTO learn_seg (line, mode, a, b, dt, hr, n, sp, sa, sd2, ts) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?) ON CONFLICT(line, a, b, dt, hr) DO UPDATE SET n = n + 1, sp = sp + excluded.sp, sa = sa + excluded.sa, sd2 = sd2 + excluded.sd2, ts = excluded.ts")
        .bind(s.line, s.mode, s.a, s.b, s.dt, s.hr, s.plan, s.act, d * d, now);
    });
    var day = new Date(now + 540 * 60000).toISOString().slice(0, 10);
    learnDemandOf(body, now).forEach(function (d) {      // s516 ② 처음 탄 곳 · 마지막에 내린 곳
      st.push(env.DB.prepare("INSERT INTO learn_dem (stn, mode, kind, dt, hr, n, ts) VALUES (?, ?, ?, ?, ?, 1, ?) ON CONFLICT(stn, kind, dt, hr) DO UPDATE SET n = n + 1, ts = excluded.ts").bind(d.stn, d.mode, d.kind, d.dt, d.hr, now));
    });
    st.push(env.DB.prepare("INSERT INTO learn_day (day, trips, segs) VALUES (?, 1, ?) ON CONFLICT(day) DO UPDATE SET trips = trips + 1, segs = segs + excluded.segs").bind(day, (ex.segs || []).length));
    await env.DB.batch(st);
  } catch (e2) { return new Response(JSON.stringify({ ok: false, error: "db" }), { status: 500, headers: H }); }
  return new Response(JSON.stringify({ ok: true, n: (ex.segs || []).length, ver: ENGINE_VERSION }), { headers: H });
}
async function handleLearnStats(request, env) {
  var H = learnH();
  if (!env || !env.DB) return new Response(JSON.stringify({ ok: false, error: "no-db" }), { status: 503, headers: H });
  try {
    await learnTables(env);
    var tot = await env.DB.prepare("SELECT COUNT(*) AS rows, COALESCE(SUM(n), 0) AS segs FROM learn_seg").first();
    var days = await env.DB.prepare("SELECT day, trips, segs FROM learn_day ORDER BY day DESC LIMIT 14").all();
    var top = await env.DB.prepare("SELECT line, mode, a, b, dt, hr, n, sp, sa FROM learn_seg ORDER BY n DESC LIMIT 20").all();
    return new Response(JSON.stringify({ ok: true, ver: ENGINE_VERSION, rows: tot ? tot.rows : 0, segs: tot ? tot.segs : 0, days: (days && days.results) || [],
      top: ((top && top.results) || []).map(function (r) { var c = learnCorr(r); return { line: r.line, mode: r.mode, a: r.a, b: r.b, dt: r.dt, hr: r.hr, n: r.n, avgMin: c ? c.avgMin : null, ratio: c ? c.ratio : null }; }) }), { headers: H });
  } catch (e) { return new Response(JSON.stringify({ ok: false, error: "db" }), { status: 500, headers: H }); }
}

// ── s516 ① POST /learn/ev { a:'show'|'open', lk } — 하차 추천이 보였다 · 눌렸다(열쇠는 엔진이 /reco-text 답에 실어 준 것 그대로) ──
var LEARN_EV_IP = {};
async function handleLearnEv(request, env) {
  var H = learnH();
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (request.method !== "POST") return new Response(JSON.stringify({ ok: false, error: "post-only" }), { status: 405, headers: H });
  var raw = await request.text();
  if (raw.length > 2000) return new Response(JSON.stringify({ ok: false, error: "body-too-long" }), { status: 413, headers: H });
  var body; try { body = JSON.parse(raw); } catch (e) { return new Response(JSON.stringify({ ok: false, error: "bad-json" }), { status: 400, headers: H }); }
  var a = body && body.a === 'open' ? 'open' : (body && body.a === 'show' ? 'show' : ''), k = learnLk(body && body.lk);
  if (!a || !k) return new Response(JSON.stringify({ ok: false, error: "bad-ev" }), { status: 400, headers: H });
  var ip = request.headers.get("CF-Connecting-IP") || "", now = Date.now(), key = ip + '|' + a;
  if (ip) { if (now - (LEARN_EV_IP[key] || 0) < 3000) return new Response(JSON.stringify({ ok: false, error: "slow-down" }), { status: 429, headers: H }); LEARN_EV_IP[key] = now; }
  if (!env || !env.DB) return new Response(JSON.stringify({ ok: false, error: "no-db" }), { status: 503, headers: H });
  try {
    await learnTables(env);
    await env.DB.prepare("INSERT INTO learn_reco (st, slot, item, s, o, ts) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(st, slot, item) DO UPDATE SET s = s + excluded.s, o = o + excluded.o, ts = excluded.ts")
      .bind(k.st, k.slot, k.item, a === 'show' ? 1 : 0, a === 'open' ? 1 : 0, now).run();
  } catch (e2) { return new Response(JSON.stringify({ ok: false, error: "db" }), { status: 500, headers: H }); }
  LEARN_RECO_MEM = {};
  return new Response(JSON.stringify({ ok: true, ver: ENGINE_VERSION }), { headers: H });
}
// 추천 학습값 { items:{메뉴:{s,o}}, base } — 그 역의 기록이 30번보다 적으면 같은 시간대 전체(모든 역)로. 10분 기억.
var LEARN_RECO_MEM = {};
async function learnRecoStats(env, st, slot) {
  if (!env || !env.DB || !st || !LEARN_SLOTS[slot]) return null;
  var key = st + '|' + slot, hit = LEARN_RECO_MEM[key], now = Date.now();
  if (hit && now - hit.ts < 600000) return hit.v;
  var v = null;
  try {
    await learnTables(env);
    var mk = function (rows) { var items = {}, S = 0, O = 0; (rows || []).forEach(function (r) { var s = +r.s || 0, o = Math.min(s, +r.o || 0); items[r.item] = { s: s, o: o }; S += s; O += o; }); return { items: items, S: S, O: O }; };
    var a = mk((await env.DB.prepare("SELECT item, s, o FROM learn_reco WHERE st = ? AND slot = ?").bind(st, slot).all()).results);
    var w = a.S >= 30 ? a : mk((await env.DB.prepare("SELECT item, SUM(s) AS s, SUM(o) AS o FROM learn_reco WHERE slot = ? GROUP BY item").bind(slot).all()).results);
    if (w.S > 0) v = { items: w.items, base: (w.O + 1) / (w.S + 2), n: w.S, scope: w === a ? 'st' : 'slot' };
  } catch (e) { v = null; }
  LEARN_RECO_MEM[key] = { ts: now, v: v };
  return v;
}
// ── s516 ② GET /learn/demand?stn=아라 — 그 역의 요일 · 시간대별 탄 사람(on) · 내린 사람(off) 하루 평균 예측. stn 이 없으면 내린 사람이 많은 역 20곳.
async function handleLearnDemand(request, env) {
  var H = learnH();
  if (!env || !env.DB) return new Response(JSON.stringify({ ok: false, error: "no-db" }), { status: 503, headers: H });
  var u = new URL(request.url), stn = learnStr(u.searchParams.get("stn"), 40);
  try {
    await learnTables(env);
    var days = ((await env.DB.prepare("SELECT day FROM learn_day").all()).results || []).map(function (r) { return r.day; });
    var dn = [0, 0, 0]; days.forEach(function (d) { var wd = new Date(d + 'T00:00:00Z').getUTCDay(); dn[wd === 0 ? 2 : (wd === 6 ? 1 : 0)]++; });
    if (!stn) {
      var top = (await env.DB.prepare("SELECT stn, mode, SUM(n) AS n FROM learn_dem WHERE kind = 'off' GROUP BY stn ORDER BY n DESC LIMIT 20").all()).results || [];
      return new Response(JSON.stringify({ ok: true, ver: ENGINE_VERSION, days: dn, top: top }), { headers: H });
    }
    var rows = (await env.DB.prepare("SELECT kind, dt, hr, n FROM learn_dem WHERE stn = ? ORDER BY kind, dt, hr").bind(stn).all()).results || [];
    return new Response(JSON.stringify({ ok: true, ver: ENGINE_VERSION, stn: stn, days: dn, rows: rows.map(function (r) { return { kind: r.kind, dt: r.dt, hr: r.hr, n: r.n, perDay: dn[r.dt] ? Math.round(r.n / dn[r.dt] * 10) / 10 : null }; }) }), { headers: H });
  } catch (e) { return new Response(JSON.stringify({ ok: false, error: "db" }), { status: 500, headers: H }); }
}
