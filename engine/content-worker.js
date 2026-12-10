// ★ s516 ④ 콘텐츠 Worker 연결부 — GET /content/weekly(주간 데이터 카드 JSON) · GET /content/card.svg(그 카드 그림) · contentAiLine(우리 서버 안 AI 한 줄).
//   AI 는 Cloudflare Workers AI(바인딩 env.AI)만 쓴다 — 바인딩이 없거나 실패하면 정해 둔 글로 대신한다(앱 · 추천은 그대로 돈다).
//   주간 카드는 D1 content_cache 에 주마다 한 번 만들어 둔다(AI 를 매번 부르지 않는다).
var CONTENT_MODELS = ['@cf/google/gemma-3-12b-it', '@cf/meta/llama-3.1-8b-instruct-fp8-fast'];
async function contentAiLine(env, kind, q) {
  if (!env || !env.AI || typeof env.AI.run !== 'function') return null;
  var msgs = contentPrompt(kind, q), i;
  for (i = 0; i < CONTENT_MODELS.length; i++) {
    try {
      var guard = new Promise(function (res) { setTimeout(function () { res(null); }, 4000); });
      var r = await Promise.race([env.AI.run(CONTENT_MODELS[i], { messages: msgs, max_tokens: 80, temperature: 0.8 }), guard]);
      var t = contentClean(r);
      if (t) return { text: t, model: CONTENT_MODELS[i] };
    } catch (e) { /* 다음 모델 */ }
  }
  return null;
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
  if (card.ready) { var ai = await contentAiLine(env, 'week', card); if (ai) { card.line = ai.text; card.ai = ai.model; } }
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
