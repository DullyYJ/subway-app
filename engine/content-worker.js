// ★ s516 ④ 콘텐츠 Worker 연결부 — GET /content/weekly(주간 데이터 카드 JSON) · GET /content/card.svg(그 카드 그림) · contentAiLine(우리 서버 안 AI 한 줄).
//   AI 는 Cloudflare Workers AI(바인딩 env.AI)만 쓴다 — 바인딩이 없거나 실패하면 정해 둔 글로 대신한다(앱 · 추천은 그대로 돈다).
//   주간 카드는 D1 content_cache 에 주마다 한 번 만들어 둔다(AI 를 매번 부르지 않는다).
var CONTENT_MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-4-scout-17b-16e-instruct'];      // s521: /content/try 로 실제 비교 — gemma-3 은 이 계정에서 막혀 있고(5018) gemma-4 는 생각만 하다 13초, 이 둘이 1~3초에 자연스러웠다
// s518: 만든 줄을 같은 모델에게 한 번 더 묻는다(자연스러운지 · 음식을 좋게 권하는지 · 이름 · 장소 · 사실을 지어내지 않았는지) — '예'일 때만 쓴다.
async function contentAiJudge(env, model, text, menu, ms) {
  var q = '다음 문장을 검사해. ① 자연스러운 한국어 ② ' + (menu ? '"' + menu + '"을(를) 좋게 권함(맛 · 냄새를 나쁘게 말하지 않음) ③ ' : '') + '사람 이름 · 장소 · 사실을 지어내지 않음. 모두 맞으면 "예", 하나라도 아니면 "아니오"만 답해.\n문장: ' + text;
  try {
    var guard = new Promise(function (res) { setTimeout(function () { res(null); }, ms); });
    var r = await Promise.race([env.AI.run(model, { messages: [{ role: 'user', content: q }], max_tokens: 5, temperature: 0 }), guard]);
    var a = String(contentAiText(r) || '').trim();
    return /^예/.test(a);
  } catch (e) { return false; }
}
async function contentAiLine(env, kind, q, waitMs) {
  if (!env || !env.AI || typeof env.AI.run !== 'function') return null;
  var msgs = contentPrompt(kind, q), i, ms = waitMs || 15000;
  for (i = 0; i < CONTENT_MODELS.length; i++) {
    try {
      var guard = new Promise(function (res) { setTimeout(function () { res(null); }, ms); });
      var r = await Promise.race([env.AI.run(CONTENT_MODELS[i], { messages: msgs, max_tokens: 80, temperature: 0.7 }), guard]);
      var t = kind === 'snack' ? contentSnackOk(r, q && q.menu) : contentClean(r);
      if (t && await contentAiJudge(env, CONTENT_MODELS[i], t, kind === 'snack' ? contentStr(q && q.menu, 20) : '', ms)) return { text: t, model: CONTENT_MODELS[i] };
    } catch (e) { /* 다음 모델 */ }
  }
  return null;
}
// ★ 하차 추천의 위로 한 줄: 요청을 기다리게 하지 않는다 — 메뉴마다 미리 만들어 둔 줄(D1 content_cache 'snack3:d|n:메뉴', 최대 8줄)에서 씨앗으로 고르고,
//   모자라면(8줄 미만) 또는 30일에 한 번 답을 준 뒤 뒤에서(waitUntil) 한 줄 더 만든다. 처음에는 줄이 없어 AI 문구 없이 나간다(예전과 같다).
var CONTENT_DAY_MAX = 150;      // 하루 AI 줄 만들기 횟수 한도(한 번에 생성 + 검사 약 20 뉴런 → 150번 ≈ 3,000 뉴런)
async function contentDayTake(env) {
  try {
    var day = 'aiday:' + new Date(Date.now() + 540 * 60000).toISOString().slice(0, 10);
    await env.DB.prepare("INSERT INTO content_cache (k, v, ts) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + 1 AS TEXT), ts = excluded.ts").bind(day, Date.now()).run();
    var r = await env.DB.prepare("SELECT v FROM content_cache WHERE k = ?").bind(day).first();
    return !!r && (+r.v || 0) <= CONTENT_DAY_MAX;
  } catch (e) { return false; }
}
async function contentSnackPick(env, ctx, q) {
  var menu = contentStr(q && q.menu, 20);
  if (!env || !env.DB || !env.AI || !menu || (q && q.slot === 'shop')) return null;
  var key = 'snack3:' + (q.dinner ? 'd' : 'n') + ':' + menu,      // s518: 검사를 거친 줄만 모으려고 새 열쇠(예전 줄은 버린다)
    now = Date.now(), pool = [], ts = 0;
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS content_cache (k TEXT PRIMARY KEY, v TEXT, ts INTEGER)").run();
    var row = await env.DB.prepare("SELECT v, ts FROM content_cache WHERE k = ?").bind(key).first();
    if (row) { try { pool = JSON.parse(row.v) || []; } catch (e) { pool = []; } ts = +row.ts || 0; }
  } catch (e2) { return null; }
  // s523 (YJ: "일정 부분 쌓으면 그것만 계속 돌려도 되잖아"): 8줄이 차면 더 만들지 않고 그 줄만 돌려 쓴다 — 30일에 한 줄만 새로 바꿔 넣는다(가장 오래된 줄이 빠진다).
  //   하루 AI 호출도 CONTENT_DAY_MAX 번까지만(무료 한도 하루 10,000 뉴런 안에서 넉넉히 — 넘으면 그날은 쌓인 줄만 쓴다).
  if ((pool.length < 8 || now - ts > 30 * 86400000) && ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil((async function () {
      if (!(await contentDayTake(env))) return;
      var ai = await contentAiLine(env, 'snack', { menu: menu, dinner: !!q.dinner });
      if (!ai || pool.indexOf(ai.text) >= 0) return;
      var np = pool.concat([ai.text]).slice(-8);
      try { await env.DB.prepare("INSERT INTO content_cache (k, v, ts) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, ts = excluded.ts").bind(key, JSON.stringify(np), Date.now()).run(); } catch (e3) { /* 다음에 */ }
    })());
  }
  if (!pool.length) return null;
  var sd = Math.abs(Math.floor(+(q && q.seed) || now)) % pool.length;
  return { text: pool[sd] };
}
function contentH(ct) { return { "Content-Type": ct || "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=600" }; }
async function contentWeeklyBuild(env, fresh) {
  var now = Date.now(), week = contentWeekKey(now);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS content_cache (k TEXT PRIMARY KEY, v TEXT, ts INTEGER)").run();
  if (!fresh) {
    var hit = await env.DB.prepare("SELECT v, ts FROM content_cache WHERE k = ?").bind('week:' + week).first();
    if (hit && now - hit.ts < 6 * 3600000) { try { return JSON.parse(hit.v); } catch (e) { /* 다시 만든다 */ } }
  }
  await learnTables(env);
  var since = now - 7 * 86400000;
  var segs = (await env.DB.prepare("SELECT line, a, b, SUM(n) AS n, SUM(sp) AS sp, SUM(sa) AS sa FROM learn_seg WHERE ts >= ? GROUP BY line, a, b HAVING SUM(n) >= 3").bind(since).all()).results || [];
  var dem = (await env.DB.prepare("SELECT stn, SUM(n) AS n FROM learn_dem WHERE kind = 'off' AND ts >= ? GROUP BY stn ORDER BY n DESC LIMIT 5").bind(since).all()).results || [];
  var tr = await env.DB.prepare("SELECT COALESCE(SUM(trips), 0) AS t FROM learn_day WHERE day >= ?").bind(new Date(since + 540 * 60000).toISOString().slice(0, 10)).first();
  var card = contentWeekly({ segs: segs, dem: dem, trips: tr ? tr.t : 0, nowMs: now });
  if (card.ready) { var ai = await contentAiLine(env, 'week', card, 8000); if (ai) { card.line = ai.text; card.ai = ai.model; } }
  card.ver = ENGINE_VERSION;
  try { await env.DB.prepare("INSERT INTO content_cache (k, v, ts) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, ts = excluded.ts").bind('week:' + week, JSON.stringify(card), now).run(); } catch (e2) { /* 기억 못 해도 답은 준다 */ }
  return card;
}
async function handleContentWeekly(request, env) {
  if (!env || !env.DB) return new Response(JSON.stringify({ ok: false, error: "no-db" }), { status: 503, headers: contentH() });
  try {
    var u = new URL(request.url), card = await contentWeeklyBuild(env, u.searchParams.get("fresh") === "1");
    if (u.pathname === "/content/card.svg") return new Response(contentSvg(card), { headers: contentH("image/svg+xml; charset=utf-8") });
    return new Response(JSON.stringify(card), { headers: contentH() });
  } catch (e) { return new Response(JSON.stringify({ ok: false, error: "content" }), { status: 500, headers: contentH() }); }
}

// ── s519 GET /content/try?menu=치킨&d=1 — 우리 AI 한 줄 진단(모델마다 날 답 · 검사 결과 · 걸린 시간). 같은 기기 20초에 한 번.
var CONTENT_TRY_IP = {};
async function handleContentTry(request, env) {
  var H = contentH(); H["Cache-Control"] = "no-store";
  if (!env || !env.AI) return new Response(JSON.stringify({ ok: false, error: "no-ai" }), { status: 503, headers: H });
  var ip = request.headers.get("CF-Connecting-IP") || "", now = Date.now();
  if (ip && now - (CONTENT_TRY_IP[ip] || 0) < 20000) return new Response(JSON.stringify({ ok: false, error: "slow-down" }), { status: 429, headers: H });
  if (ip) CONTENT_TRY_IP[ip] = now;
  var u = new URL(request.url), menu = contentStr(u.searchParams.get("menu"), 20) || '치킨', q = { menu: menu, dinner: u.searchParams.get("d") === "1" }, msgs = contentPrompt('snack', q), out = [], i;
  var ms0 = (u.searchParams.get("m") || '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return /^@cf\/[\w.\/-]{3,80}$/.test(x); }).slice(0, 3);
  var models = ms0.length ? ms0 : CONTENT_MODELS, mt = Math.max(20, Math.min(1500, +u.searchParams.get("mt") || 80)), extra = {};
  try { var xj = JSON.parse(u.searchParams.get("x") || '{}'); if (xj && typeof xj === 'object') extra = xj; } catch (eX) { extra = {}; }
  for (i = 0; i < models.length; i++) {
    var t0 = Date.now(), raw = null, err = '';
    try { raw = await env.AI.run(models[i], Object.assign({ messages: msgs, max_tokens: mt, temperature: 0.7 }, extra)); } catch (e) { err = String(e && e.message || e).slice(0, 200); }
    var txt = contentAiText(raw) || JSON.stringify(raw).slice(0, 300), ok = contentSnackOk(raw, menu), judge = ok ? await contentAiJudge(env, models[i], ok, menu, 15000) : null;
    out.push({ model: models[i], ms: Date.now() - t0, raw: txt, err: err, ok: ok, judge: judge });
  }
  return new Response(JSON.stringify({ ok: true, ver: ENGINE_VERSION, menu: menu, tries: out }), { headers: H });
}
