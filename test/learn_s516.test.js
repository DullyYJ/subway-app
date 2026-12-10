// s516 시험 — ① 하차역 추천 학습(열쇠 · 가중치 · /learn/ev) ② 수요 지도(learnDemandOf · /learn/demand) ④ 콘텐츠(주간 카드 · SVG · AI 한 줄 검사 · Workers AI 대신 정해 둔 글)
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = p => path.join(__dirname, '..', p);
const L = require('../engine/learn'), C = require('../engine/content'), RT = require('../engine/reco-text');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };

const T0 = Date.UTC(2026, 11, 9, 9, 40, 0);      // 한국 2026-12-09(수) 18:40
const nd = (n, l, b, p) => ({ n, l, b: b ? 1 : 0, s: b ? 0 : 1, p });
const trip = { v: 1, tz: 540, nodes: [{ n: '', l: '' }, nd('대성베르힐', '75', 1, 1060), nd('아라역', '75', 1, 1068), nd('아라', '인천1호선', 0, 1072), nd('계산', '인천1호선', 0, 1090)],
  passes: [{ i: 1, ms: T0 - 1800000, src: 'board' }, { i: 2, ms: T0 - 1300000, src: 'gps' }, { i: 4, ms: T0, src: 'table' }] };

// ② 수요
{ const d = L.learnDemandOf(trip, T0 + 60000);
  ok(d.length === 2 && d[0].stn === '대성베르힐' && d[0].kind === 'on' && d[0].mode === 'b' && d[0].hr === 18 && d[0].dt === 0 && d[1].stn === '계산' && d[1].kind === 'off' && d[1].mode === 's' && d[1].hr === 18, '수요: 처음 탄 곳 · 마지막 내린 곳(시각표 기록도 쓴다) ' + JSON.stringify(d));
  ok(!L.learnDemandOf({ nodes: trip.nodes, passes: [] }, T0).length && !L.learnDemandOf(null).length, '수요: 기록이 없으면 세지 않는다'); }

// ① 열쇠 · 가중치
ok(L.learnLkOf('아라역', 'night', '치킨') === '아라역|night|치킨' && L.learnLkOf('a|b', 'night', 'x') === 'a b|night|x' && L.learnLkOf('아라', 'none', '치킨') === '', '열쇠 만들기');
ok(JSON.stringify(L.learnLk('아라역|night|치킨')) === '{"st":"아라역","slot":"night","item":"치킨"}' && L.learnLk('a|zz|b') === null && L.learnLk('a|night') === null && L.learnLk(null) === null, '열쇠 읽기 · 엉뚱한 값 거절');
ok(L.learnBoost(null, 0.2) === 1 && L.learnBoost({ s: 0, o: 0 }, 0.2) === 1 && Math.abs(L.learnBoost({ s: 100, o: 60 }, 0.2) - 62 / 110 / 0.2) < 1e-9, '가중치: 표본이 없으면 1배 · 많이 눌린 메뉴는 크게');
ok(L.learnBoost({ s: 200, o: 0 }, 0.2) === 0.5 && L.learnBoost({ s: 5, o: 5 }, 0.2) < 3, '가중치: 0.5 ~ 3배 · 표본이 적으면 평균 쪽으로');

// 추천 엔진: 학습값이 있으면 그 메뉴가 더 자주 · 답에 열쇠(lk)
{ const base = { arrMs: T0 + 7 * 60000, nowMs: T0, dest: '계산', seed: 1, weather: { temp: 5, feel: 3, tmin: 0, tmax: 8, rain: 0, txt: '맑음' },
    food: ['치킨집 A', '국밥집 B', '피자집 C', '떡볶이 D', '초밥 E'].map((n, i) => ({ n, c: '음식점 > ' + ['치킨', '국밥', '피자', '떡볶이', '초밥'][i], d: 200 + i * 50 })) };
  const cnt = (ext) => { const c = {}; for (let s = 1; s <= 300; s++) { const r = RT.recoAlert(Object.assign({}, base, { seed: s }), ext); c[r.menu] = (c[r.menu] || 0) + 1; } return c; };
  const c0 = cnt({}), c1 = cnt({ learn: { items: { '초밥': { s: 100, o: 60 } }, base: 0.2 } });
  ok((c1['초밥'] || 0) > (c0['초밥'] || 0) * 1.8, '많이 눌린 메뉴(초밥)가 더 자주 추천된다 ' + JSON.stringify({ before: c0, after: c1 }));
  ok(Object.keys(c1).length >= 2 && (c1['국밥'] || 0) > 0, '다른 메뉴도 계속 시험된다 ' + JSON.stringify(c1));
  const r = RT.recoAlert(base, {});
  ok(r.slot === 'night' && r.lk === '계산|night|' + r.menu, '답에 학습 열쇠 ' + r.lk);
  const r2 = RT.recoAlert(base, {}); ok(JSON.stringify(r2) === JSON.stringify(r), '학습값이 없으면 예전과 같은 결과(같은 씨앗)'); }

// ④ 콘텐츠
{ const w0 = C.contentWeekly({ segs: [], dem: [], trips: 0, nowMs: T0 });
  ok(w0.ok && !w0.ready && w0.week === '2026-12-07' && /배우는 중/.test(w0.line), '주간 카드: 표본이 모자라면 모으는 중');
  const w = C.contentWeekly({ segs: [{ line: '75', a: '호반써밋', b: '아라역', n: 6, sp: 42, sa: 54 }, { line: '인천1호선', a: '아라', b: '계양', n: 4, sp: 16, sa: 14 }, { line: '88', a: 'x', b: 'y', n: 2, sp: 2, sa: 30 }],
    dem: [{ stn: '계산', n: 30 }, { stn: '아라', n: 12 }], trips: 41, nowMs: T0 });
  ok(w.ready && w.items[0].v === '75 호반써밋 → 아라역 · 평균 2분 늦음' && w.items.some(i => i.k === 'fast' && /0.5분 빠름/.test(i.v)) && w.items.some(i => i.v === '계산 · 다음은 아라') && w.items.some(i => i.v === '41번') && !w.items.some(i => /88/.test(i.v)), '주간 카드 ' + JSON.stringify(w.items));
  const svg = C.contentSvg(Object.assign({}, w, { title: '<b>&"' }));
  ok(svg.startsWith('<svg') && svg.includes('&lt;b&gt;&amp;&quot;') && svg.includes('75 호반써밋') && svg.endsWith('</svg>'), 'SVG 카드 · 글자 escape');
  ok(C.contentClean('오늘도 고생 많았어요, 따끈한 국밥 한 그릇 어때요?') === '오늘도 고생 많았어요, 따끈한 국밥 한 그릇 어때요?' && C.contentClean({ response: '"수고했어요 오늘도"' }) === '수고했어요 오늘도', 'AI 한 줄: 통과');
  ok(C.contentClean('Great job today 치킨!') === null && C.contentClean('수고했어요 😊 치킨 어때요') === '수고했어요  치킨 어때요'.replace(/\s+/g, ' ') && C.contentClean('가'.repeat(70)) === null && C.contentClean('정치 얘기는 그만하고 치킨') === null && C.contentClean('#퇴근 치킨 먹어요') === null, 'AI 한 줄: 영어 · 이모지 · 길이 · 금지어 · 해시태그');
  const pm = C.contentPrompt('snack', { menu: '국밥', dinner: true });
  ok(pm.length === 8 && pm[0].role === 'system' && /이모지/.test(pm[0].content) && /저녁 시간/.test(pm[0].content) && pm[2].role === 'assistant' && pm[7].content === '메뉴: 국밥', 'AI 지시문(예시 세 개 · 메뉴만 · 역 이름 없음)');
  ok(C.contentSnackOk('출출한 퇴근길엔 따끈한 국밥 어때요?', '국밥') === '출출한 퇴근길엔 따끈한 국밥 어때요?' && C.contentSnackOk('출출한 퇴근길엔 따끈한 라멘 어때요?', '국밥') === null, '메뉴 한 줄: 메뉴 이름이 있어야');
  ok(C.contentSnackOk('피자를 권해 주세요, 좋은 추억이 될 거예요.', '피자') === null && C.contentSnackOk('당신을 위한 치킨이에요.', '치킨') === null && C.contentSnackOk('치킨 한 마리 먹자', '치킨') === null && C.contentSnackOk('신선한 회 한 접시로今日의 피로를 달래요.', '회') === null && C.contentSnackOk('고생 많았으니 피자 한 판 заказ해봐요.', '피자') === null && C.contentSnackOk('고단한 하루 끝에 비린내나는 회 한 접시가 달콤해요.', '회') === null && C.contentSnackOk('집에 도착했어요, 피자가 맛있는 퇴근길의 끝이에요.', '피자') === null && C.contentSnackOk('계산에 7분 남았는데도 곱창을 사러 가세요, 힘들었던 하루에 작은 위로를 얻어보세요.', '곱창') === null, '메뉴 한 줄: 어색한 말투 · 반말 · 긴 줄 거절'); }

// 워커 연결: /learn/ev · learnRecoStats · /learn/demand · /content/weekly(가짜 D1 · 가짜 Workers AI)
(async () => {
  const strip = f => fs.readFileSync(R(f), 'utf8').replace(/if \(typeof module[\s\S]*$/, '');
  const src = strip('engine/learn.js') + '\n' + fs.readFileSync(R('engine/learn-worker.js'), 'utf8') + '\n' + strip('engine/content.js') + '\n' + fs.readFileSync(R('engine/content-worker.js'), 'utf8');
  const reco = {}, dem = {}, cache = {};
  const DB = { prepare(sql) { const st = { sql, args: [], bind(...a) { st.args = a; return st; },
      async run() { if (/INSERT INTO learn_reco/.test(sql)) { const [s, sl, it, sh, op] = st.args, k = [s, sl, it].join('|'); const r = reco[k] || (reco[k] = { st: s, slot: sl, item: it, s: 0, o: 0 }); r.s += sh; r.o += op; }
        if (/INSERT INTO content_cache/.test(sql) && /CAST/.test(sql)) { const k = st.args[0], c = cache[k]; cache[k] = { v: String((c ? +c.v : 0) + 1), ts: st.args[1] }; return {}; }
        if (/INSERT INTO content_cache/.test(sql)) cache[st.args[0]] = { v: st.args[1], ts: st.args[2] }; return {}; },
      async first() { if (/FROM content_cache/.test(sql)) return cache[st.args[0]] || null; if (/SUM\(trips\)/.test(sql)) return { t: 41 }; return null; },
      async all() {
        if (/FROM learn_reco WHERE st = \?/.test(sql)) return { results: Object.values(reco).filter(r => r.st === st.args[0] && r.slot === st.args[1]) };
        if (/FROM learn_reco WHERE slot = \?/.test(sql)) { const g = {}; Object.values(reco).filter(r => r.slot === st.args[0]).forEach(r => { const x = g[r.item] || (g[r.item] = { item: r.item, s: 0, o: 0 }); x.s += r.s; x.o += r.o; }); return { results: Object.values(g) }; }
        if (/SELECT day FROM learn_day/.test(sql)) return { results: [{ day: '2026-12-09' }, { day: '2026-12-08' }, { day: '2026-12-06' }] };
        if (/FROM learn_dem WHERE stn = \?/.test(sql)) return { results: [{ kind: 'off', dt: 0, hr: 18, n: 6 }] };
        if (/FROM learn_dem WHERE kind = 'off' GROUP BY/.test(sql)) return { results: [{ stn: '계산', mode: 's', n: 9 }] };
        if (/FROM learn_seg WHERE ts >= \?/.test(sql)) return { results: [{ line: '75', a: '호반써밋', b: '아라역', n: 6, sp: 42, sa: 54 }] };
        if (/FROM learn_dem WHERE kind = 'off' AND ts/.test(sql)) return { results: [{ stn: '계산', n: 30 }] };
        return { results: [] }; } }; return st; },
    async batch() { } };
  let aiCalls = 0;
  const AI = { async run(model, inp) { aiCalls++; if (/검사해/.test(inp.messages[0].content)) return { response: '예' }; if (model.includes('llama-3.3')) return { response: 'Have a nice day!' }; return { response: '이번 주도 무사히 다녀 줘서 고마워요.' }; } };
  const ctx = { ENGINE_VERSION: 'test', Response, URL, Request, Promise, setTimeout, Date, JSON, Math, String, Number, Array, Object, isFinite };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const ev = (a, lk, ip) => ctx.handleLearnEv(new Request('https://x/learn/ev', { method: 'POST', body: JSON.stringify({ a, lk }), headers: { 'CF-Connecting-IP': ip } }), { DB });
  ok((await (await ev('show', '계산|night|국밥', '1')).json()).ok && (await ev('show', '계산|night|국밥', '1')).status === 429, '/learn/ev 저장 · 같은 기기 3초 제한');
  await ev('open', '계산|night|국밥', '1'); await ev('show', '계산|night|치킨', '2');
  ok((await ev('show', '계산|zz|국밥', '3')).status === 400 && (await ev('buy', '계산|night|국밥', '4')).status === 400, '/learn/ev 엉뚱한 값 거절');
  ok(reco['계산|night|국밥'].s === 1 && reco['계산|night|국밥'].o === 1, '보였다 · 눌렀다 합계 ' + JSON.stringify(reco));
  const ls = await ctx.learnRecoStats({ DB }, '계산', 'night');
  ok(ls && ls.scope === 'slot' && ls.items['국밥'].o === 1 && ls.items['치킨'].s === 1 && Math.abs(ls.base - 2 / 4) < 1e-9, '역 기록이 적으면 시간대 전체로 ' + JSON.stringify(ls));
  const dm = await (await ctx.handleLearnDemand(new Request('https://x/learn/demand?stn=' + encodeURIComponent('계산')), { DB })).json();
  ok(dm.ok && dm.days.join() === '2,0,1' && dm.rows[0].perDay === 3, '/learn/demand 하루 평균 ' + JSON.stringify(dm));
  const wk = await (await ctx.handleContentWeekly(new Request('https://x/content/weekly'), { DB, AI })).json();
  ok(wk.ok && wk.ready && wk.line === '이번 주도 무사히 다녀 줘서 고마워요.' && /scout/.test(wk.ai) && aiCalls === 3, '주간 카드: 첫 모델 답이 영어면 버리고 다음 모델 ' + JSON.stringify(wk).slice(0, 300));
  const wk2 = await (await ctx.handleContentWeekly(new Request('https://x/content/weekly'), { DB, AI })).json();
  ok(wk2.line === wk.line && aiCalls === 3, '같은 주에는 저장해 둔 카드(AI 다시 안 부름)');
  const sv = await ctx.handleContentWeekly(new Request('https://x/content/card.svg'), { DB, AI });
  ok(/image\/svg\+xml/.test(sv.headers.get('Content-Type')) && (await sv.text()).includes('75 호반써밋'), '/content/card.svg');
  const noAi = await (await ctx.handleContentWeekly(new Request('https://x/content/weekly?fresh=1'), { DB })).json();
  ok(noAi.ok && noAi.ready && /함께 다녀 줘서 고마워요/.test(noAi.line) && !noAi.ai, 'Workers AI 가 없으면 정해 둔 글');
  ok(await ctx.contentAiLine({}, 'snack', {}) === null, 'AI 바인딩이 없으면 null');
  { const waits = [], ctxW = { waitUntil(p) { waits.push(p); } };
    const AI2 = { async run(m, inp) { return { response: /검사해/.test(inp.messages[0].content) ? '예' : '출출한 퇴근길엔 바삭한 치킨 어때요?' }; } };
    ok(await ctx.contentSnackPick({ DB, AI: AI2 }, ctxW, { menu: '치킨', dinner: false, seed: 3 }) === null && waits.length === 1, '메뉴 줄: 처음엔 줄이 없어 바로 null(기다리지 않음) · 뒤에서 하나 만든다');
    await Promise.all(waits);
    const pk = await ctx.contentSnackPick({ DB, AI: AI2 }, ctxW, { menu: '치킨', dinner: false, seed: 3 });
    ok(pk && pk.text === '출출한 퇴근길엔 바삭한 치킨 어때요?' && JSON.parse(cache[Object.keys(cache).find(k => k.startsWith('snack4:') && k.endsWith(':n:치킨'))].v).length === 1, '메뉴 줄: 다음부터는 만들어 둔 줄 ' + JSON.stringify(pk));
    ok(await ctx.contentSnackPick({ DB, AI: AI2 }, ctxW, { menu: '우산', slot: 'shop' }) === null, '쇼핑 시간대는 AI 줄 없음');
    { const day = Object.keys(cache).find(k => k.startsWith('aiday:')); ok(day && +cache[day].v >= 1, 's524: 하루 AI 횟수를 센다 ' + day + ' ' + (day && cache[day].v));
      const wk = Object.keys(cache).find(k => k.startsWith('snack4:') && k.endsWith(':n:치킨')); ok(!!wk && /^snack4:\d{4}-\d{2}-\d{2}:n:치킨$/.test(wk), 's524: 주마다 새 묶음 열쇠 ' + wk);
      cache[day].v = '450'; const w2 = []; await ctx.contentSnackPick({ DB, AI: AI2 }, { waitUntil(p) { w2.push(p); } }, { menu: '라멘', seed: 1 }); await Promise.all(w2);
      ok(!Object.keys(cache).some(k => k.endsWith(':n:라멘')) && cache[day].v === '451', 's524: 하루 몫(450번 ≈ 9,000 뉴런)을 다 쓰면 그날은 더 만들지 않는다 — 새 메뉴는 다음 날');
      const full = Array.from({ length: 20 }, (_, i) => '바삭한 치킨 ' + i + '번 어때요?'); cache[wk] = { v: JSON.stringify(full), ts: Date.now() }; cache[day].v = '0';
      const w3 = []; const p3 = await ctx.contentSnackPick({ DB, AI: AI2 }, { waitUntil(p) { w3.push(p); } }, { menu: '치킨', seed: 2 });
      ok(p3 && p3.text === full[2] && w3.length === 0, 's524: 20줄이 차면 더 만들지 않고 쌓인 줄만 돌려 쓴다');
      const lastWk = wk.replace(/\d{4}-\d{2}-\d{2}/, d => new Date(Date.parse(d) - 7 * 86400000).toISOString().slice(0, 10)).replace(':n:치킨', ':n:족발');
      cache[lastWk] = { v: JSON.stringify(['지난주 족발 한 접시 어때요?']), ts: Date.now() };
      const w4 = []; const p4 = await ctx.contentSnackPick({ DB, AI: AI2 }, { waitUntil(p) { w4.push(p); } }, { menu: '족발', seed: 5 });
      ok(p4 && p4.text === '지난주 족발 한 접시 어때요?' && w4.length === 1, 's524: 새 주 묶음이 비어 있으면 지난주 줄을 쓰면서 새로 쌓는다(리셋은 주마다)'); }
    const AI3 = { async run(m, inp) { return { response: /검사해/.test(inp.messages[0].content) ? '아니오' : '출출한 퇴근길엔 바삭한 피자 어때요?' }; } };
    ok(await ctx.contentAiLine({ AI: AI3 }, 'snack', { menu: '피자' }) === null, '검사에서 아니오면 쓰지 않는다'); }

  // 워커 내장 · 길 · 앱 연결
  const ascii = fs.readFileSync(R('engine/route-v2-worker.ascii.js'), 'utf8');
  ok(['/learn/ev', '/learn/demand', '/content/weekly', '/content/card.svg'].every(p => ascii.includes('url.pathname === "' + p + '"')) && /function contentWeekly\(inp\)/.test(ascii) && /function learnDemandOf\(body, now\)/.test(ascii) && /function rtxLearnBoost\(m\)/.test(ascii), '워커 내장 사본 · 길');
  ok(/learnRecoStats\(RTX_ENV, rtxStr\(body\.dest, 40\), sl2\)/.test(ascii) && /contentSnackPick\(RTX_ENV, RTX_CTX, q\)/.test(ascii), '추천 엔진이 학습값 · 우리 AI 를 쓴다');
  const sh = f => fs.readFileSync(R('native/shell/' + f), 'utf8');
  ok(/LearnEv\.send\(c, "show", ad == null \? "" : ad\.lk\)/.test(sh('RecoNotify.java')) && (sh('RecoNotify.java').match(/ad\.lk = RideCore\.recoLk\(/g) || []).length === 2, '앱: 추천이 보이면 show(받은 글 · 받아 둔 글 둘 다 열쇠를 싣는다)');
  ok(/LearnEv\.send\(c, "open", ad == null \? "" : ad\.lk\)/.test(sh('RecoGo.java')) && /K_RIDELOG_OFF, "0"\)\)\) return;/.test(sh('LearnEv.java')) && /"\/learn\/ev"/.test(sh('LearnEv.java')), '앱: [보기]를 누르면 open · 익명 이용 통계를 끄면 안 보냄');
  console.log(fail ? ('learn_s516: ' + pass + ' pass, ' + fail + ' FAIL') : ('learn_s516: ' + pass + ' pass, 0 fail'));
  process.exit(fail ? 1 : 0);
})();
