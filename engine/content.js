// 길동무 — 콘텐츠 엔진(s516 ④). 우리 서버 안 AI(Cloudflare Workers AI)와 모은 데이터로 SNS · 앱에 쓸 글과 카드를 만든다.
//
// ★ YJ (2026-12-10): "실제 마케팅과 연관지을 수 있는 자체 AI 제작 및 활용 — ① 하차역 추천 학습기 ② 수요 지도 ④ 캐릭터 콘텐츠 자동 생성 진행."
//
// contentWeekly({ segs:[{line,a,b,n,sp,sa}], dem:[{stn,n}], trips, nowMs }) → { ok, ready, week, title, items:[{k,t,v}], line }
//   이번 주 데이터 카드 — 가장 늦은 구간 · 가장 많이 내린 역 · 여정 수. 표본이 모자라면 ready:false(모으는 중 카드).
// contentSvg(card) → 1080×1350 SVG 글(인스타 세로 카드). 글자는 모두 escape.
// contentPrompt(kind, q) → Workers AI 에 보낼 messages · contentClean(text) → 한 줄(한글 위주 · 60자 · 이모지/금지어 없음) 또는 null.
//   kind: 'snack'(하차 7분 전 추천의 위로 한 줄 — 예전 /ai-talk 자리) · 'week'(주간 카드 첫 줄, 길동무 친구 말투).

var CONTENT_BAN = /(정치|대통령|선거|국회|정당|전쟁|테러|종교|혐오|자살|마약|도박|성인|19금|욕설)/;
var CONTENT_KST = 9 * 3600000;

function contentStr(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
function contentEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

// 한국시간 그 주 월요일 날짜(YYYY-MM-DD)
function contentWeekKey(nowMs) {
  var d = new Date(Number(nowMs) + CONTENT_KST), wd = d.getUTCDay(), back = wd === 0 ? 6 : wd - 1;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back)).toISOString().slice(0, 10);
}

function contentWeekly(inp) {
  inp = inp && typeof inp === 'object' ? inp : {};
  var now = isFinite(+inp.nowMs) ? +inp.nowMs : Date.now(), week = contentWeekKey(now);
  var segs = (Array.isArray(inp.segs) ? inp.segs : []).map(function (r) {
    var n = +r.n || 0, sp = +r.sp || 0, sa = +r.sa || 0;
    return { line: contentStr(r.line, 20), a: contentStr(r.a, 24), b: contentStr(r.b, 24), n: n, late: n ? (sa - sp) / n : 0 };
  }).filter(function (r) { return r.line && r.a && r.b && r.n >= 3; });
  segs.sort(function (x, y) { return y.late - x.late || y.n - x.n; });
  var dem = (Array.isArray(inp.dem) ? inp.dem : []).map(function (r) { return { stn: contentStr(r.stn, 24), n: +r.n || 0 }; }).filter(function (r) { return r.stn && r.n > 0; });
  dem.sort(function (x, y) { return y.n - x.n; });
  var trips = Math.max(0, Math.round(+inp.trips || 0)), items = [];
  if (segs.length && segs[0].late >= 0.5) items.push({ k: 'late', t: '가장 많이 늦은 구간', v: segs[0].line + ' ' + segs[0].a + ' → ' + segs[0].b + ' · 평균 ' + (Math.round(segs[0].late * 10) / 10) + '분 늦음' });
  var fast = segs.slice().sort(function (x, y) { return x.late - y.late; })[0];
  if (fast && fast.late <= -0.5) items.push({ k: 'fast', t: '예정보다 빨랐던 구간', v: fast.line + ' ' + fast.a + ' → ' + fast.b + ' · 평균 ' + (Math.round(-fast.late * 10) / 10) + '분 빠름' });
  if (dem.length) items.push({ k: 'stn', t: '가장 많이 내린 역', v: dem[0].stn + (dem[1] ? ' · 다음은 ' + dem[1].stn : '') });
  if (trips) items.push({ k: 'trips', t: '길동무와 함께한 여정', v: trips + '번' });
  var ready = items.length >= 2;
  return { ok: true, ready: ready, week: week, title: '이번 주 길동무 리포트', items: items,
    line: ready ? '이번 주도 함께 다녀 줘서 고마워요. 다음 주 출근길도 길동무가 챙길게요.' : '길동무가 이번 주 출퇴근길을 배우는 중이에요. 함께 다닐수록 더 정확해져요.' };
}

function contentSvg(card) {
  card = card && typeof card === 'object' ? card : {};
  var W = 1080, H = 1350, items = Array.isArray(card.items) ? card.items.slice(0, 4) : [], y = 430, out = [];
  out.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">');
  out.push('<rect width="100%" height="100%" fill="#f5f1e8"/>');
  out.push('<rect x="60" y="60" width="960" height="1230" rx="48" fill="#ffffff" stroke="#e4dccb" stroke-width="4"/>');
  out.push('<text x="120" y="190" font-family="sans-serif" font-size="44" fill="#8a7f6a">' + contentEsc(contentStr(card.week, 10)) + ' 주간</text>');
  out.push('<text x="120" y="270" font-family="sans-serif" font-size="68" font-weight="700" fill="#1d1d1f">' + contentEsc(contentStr(card.title || '이번 주 길동무 리포트', 20)) + '</text>');
  var ln = contentStr(card.line, 60), l1 = ln.slice(0, 30), l2 = ln.slice(30);
  out.push('<text x="120" y="340" font-family="sans-serif" font-size="34" fill="#4a4a4a">' + contentEsc(l1) + '</text>');
  if (l2) out.push('<text x="120" y="388" font-family="sans-serif" font-size="34" fill="#4a4a4a">' + contentEsc(l2) + '</text>');
  items.forEach(function (it) {
    out.push('<rect x="120" y="' + y + '" width="840" height="170" rx="28" fill="#f7f4ee" stroke="#e4dccb" stroke-width="3"/>');
    out.push('<text x="160" y="' + (y + 62) + '" font-family="sans-serif" font-size="32" fill="#8a7f6a">' + contentEsc(contentStr(it.t, 20)) + '</text>');
    var v = contentStr(it.v, 44);
    out.push('<text x="160" y="' + (y + 122) + '" font-family="sans-serif" font-size="' + (v.length > 26 ? 34 : 42) + '" font-weight="700" fill="#1d1d1f">' + contentEsc(v) + '</text>');
    y += 200;
  });
  out.push('<text x="120" y="1230" font-family="sans-serif" font-size="36" font-weight="700" fill="#5e5ce6">길동무</text>');
  out.push('<text x="960" y="1230" text-anchor="end" font-family="sans-serif" font-size="28" fill="#8a7f6a">출퇴근길 친구 · 익명 이용 통계</text>');
  out.push('</svg>');
  return out.join('');
}

function contentPrompt(kind, q) {
  q = q && typeof q === 'object' ? q : {};
  var rules = ' 규칙: 부드러운 존댓말(~요)로 한국어 한 문장만. 이모지 · 영어 · 따옴표 · 해시태그 금지. "당신" · "내가" 같은 말은 쓰지 마.';
  if (kind === 'week') {
    var its = (Array.isArray(q.items) ? q.items : []).slice(0, 4).map(function (x) { return contentStr(x.t, 20) + ': ' + contentStr(x.v, 50); }).join(' / ');
    return [{ role: 'system', content: '너는 출퇴근 앱 "길동무"의 다정한 캐릭터야. 한 주 출퇴근 데이터를 보고 사용자에게 건넬 따뜻한 첫 문장을 40자 안쪽으로 써.' + rules },
      { role: 'user', content: '가장 많이 늦은 구간: 75 호반써밋 → 아라역 · 평균 2분 늦음 / 길동무와 함께한 여정: 41번' }, { role: 'assistant', content: '이번 주는 75번이 조금 늦었네요, 그래도 41번 함께해서 든든했어요.' },
      { role: 'user', content: '가장 많이 내린 역: 계산 · 다음은 아라 / 길동무와 함께한 여정: 18번' }, { role: 'assistant', content: '계산역에서 제일 많이 만났어요, 다음 주도 같이 다녀요.' },
      { role: 'user', content: its }];
  }
  var menu = contentStr(q.menu, 20), dinner = !!q.dinner;
  return [{ role: 'system', content: '너는 출퇴근 앱 "길동무"의 다정한 캐릭터야. ' + (dinner ? '저녁 시간' : '늦은 퇴근길') + '에 곧 내릴 사람에게 메뉴 하나를 권하는 짧은 한 문장을 30자 안팎으로 써. 메뉴 이름을 꼭 넣어.' + rules },
    { role: 'user', content: '메뉴: 국밥' }, { role: 'assistant', content: '오늘 고생 많았어요, 뜨끈한 국밥 한 그릇 어때요?' },
    { role: 'user', content: '메뉴: 치킨' }, { role: 'assistant', content: '수고한 나에게 바삭한 치킨 하나 선물해요.' },
    { role: 'user', content: '메뉴: 떡볶이' }, { role: 'assistant', content: '출출한 퇴근길엔 매콤한 떡볶이가 딱이에요.' },
    { role: 'user', content: '메뉴: ' + menu }];
}
// 메뉴 한 줄 검사(contentClean 에 더해): 메뉴 이름이 들어 있고 · 40자 안 · '~요'로 끝나고 · 어색한 말투가 없어야 한다
function contentSnackOk(t, menu) {
  var s = contentClean(t); menu = contentStr(menu, 20);
  if (!s || !menu || s.indexOf(menu) < 0 || s.length > 40) return null;
  if (!/요[.?!~]?$/.test(s) || /(당신|내가|^네[,\s]|사러 가|권해 주세요|드릴게요|도착했|비린|비린내|냄새|느끼|싫|아파|별로|어떻게 지내)/.test(s)) return null;      // s518: 실제로 나온 어색한 줄들
  return s;
}

// Workers AI 답에서 글만 — { response } 모양과 OpenAI 모양({ choices:[{ message:{ content } }] }) 둘 다
function contentAiText(t) {
  if (typeof t === 'string') return t;
  if (!t || typeof t !== 'object') return '';
  if (typeof t.response === 'string') return t.response;
  var c = Array.isArray(t.choices) && t.choices[0], m = c && (c.message || c.delta);
  return m && typeof m.content === 'string' ? m.content : (c && typeof c.text === 'string' ? c.text : '');
}
function contentClean(t) {
  var s = contentAiText(t);
  s = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '');
  s = s.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^["'“”‘’「]+|["'“”‘’」]+$/g, '').trim();
  if (!s || s.length > 60 || s.length < 6) return null;
  var han = (s.match(/[가-힣]/g) || []).length, lat = (s.match(/[A-Za-z]/g) || []).length;
  if (han < s.replace(/[\s.,!?~·]/g, '').length * 0.6 || lat > 0) return null;
  if (CONTENT_BAN.test(s) || /#/.test(s)) return null;
  if (!/^[\uac00-\ud7a3\u3131-\u318e0-9\s.,!?~·:%()\-]+$/.test(s)) return null;      // s522: 한글 · 숫자 · 문장부호만(실제로 '今日의' · 'заказ' 같은 다른 글자가 섞여 나왔다)
  return s;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { contentAiText: contentAiText, contentWeekly: contentWeekly, contentSvg: contentSvg, contentPrompt: contentPrompt, contentClean: contentClean, contentSnackOk: contentSnackOk, contentWeekKey: contentWeekKey };
