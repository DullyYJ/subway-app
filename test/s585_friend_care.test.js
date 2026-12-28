// s585 (YJ 2026-12-28 "서울 말고 사용자의 위치기반으로 말해줘 · 저런 소식 말고 시간에 따라 감성을 자극하는 문구 · 전용 위로 비서 느낌 ·
//   사람들이 어떻게 하면 클릭하고 앱을 켤지 데이터를 기반으로 학습해서 적용") — 길동무 친구 먼저 말 걸기
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const w = R('workers', 'src', 'board-writer.js');
const a = w.indexOf('var FR_SLOTS = {'), b = w.indexOf('__name(friendHello, "friendHello");', a);
const wc = w.slice(w.indexOf('function weatherCat(w)'), w.indexOf('__name(weatherCat'));

// ── 진짜 코드를 가짜 저장소 · 날씨 · AI 로 돌린다 ──
function mk(o) {
  const db = { cache: {}, learn: {}, net: [], prompts: [] };
  const run = (q, v) => {
    if (/INTO friend_learn/.test(q)) { const c = db.learn[v[0]] = db.learn[v[0]] || [0, 0]; c[0]++; c[1] += v[1]; }
    if (/INTO friend_cache/.test(q)) db.cache[v[0]] = v[2];
    return {};
  };
  const all = (q, v) => ({ results: /FROM friend_learn/.test(q) ? Object.keys(db.learn).map((k) => ({ k, s: db.learn[k][0], o: db.learn[k][1] })) : Object.keys(db.cache).filter((k) => k >= v[0] && k < v[1]).sort().map((k) => ({ k, v: db.cache[k] })) });
  const st = (q, v) => ({ bind: (...x) => st(q, x), run: async () => run(q, v || []), all: async () => all(q, v || []), first: async () => null });
  const env = { DB: { prepare: (q) => st(q), batch: async (l) => { for (const x of l) await x.run(); } } };
  const ctx = {};
  new Function('ctx', 'env', 'o', 'db', 'var _wxCoolUntil = 0; var NICKS = ["히푸"]; function __name(f) { return f; }' + w.match(/var FRIEND_PERSONA = \{[\s\S]*?\n\};/)[0] +
    'function frName(f) { const t = String(f == null ? "" : f).trim(); return FRIEND_PERSONA[t] ? t : ""; }' + wc +
    'async function ensureFriend() {} async function ownerHash(x) { return x + "0".repeat(30); } async function bumpLimit() { return true; } function bwErr(e) { throw e; }' +
    'function kstNow() { return o.now; } function isRestDay() { return !!o.rest; } function ctxBlock() { return "\\n날씨 정보 없음(날씨 얘기는 하지 마라)"; } function ctxReject() { return ""; } var FR_GEM_LITE = ["x"];' +
    'async function frGen(e, p) { db.prompts.push(p); return o.ai ? o.ai(p) : ""; }' +
    'async function fetch(u) { db.net.push(u); return { ok: true, status: 200, json: async () => ({ current: { temperature_2m: o.temp, weather_code: o.code || 0 } }) }; }' +
    w.slice(a, b) + ';Object.assign(ctx, { friendHello, frCity, frFill, frStyle, frPick, frLog, frWxBand, FR_LINES, FR_CARE, FR_REST, FR_DAYS, FR_CITY });')(ctx, env, o, db);
  ctx.call = async (body, get) => { const r = await ctx.friendHello(get ? { method: 'GET', headers: { get: () => '1' } } : { method: 'POST', headers: { get: () => '1' }, json: async () => body }, env, new URL('https://x/friend/hello' + (get || '')), {}); return r.json(); };
  ctx.db = db;
  return ctx;
}
/** 글 한 줄의 규칙 — 어기면 이유. */
function bad(s, care) {
  const first = (s.match(/^[^.?!]+[.?!]?/) || [''])[0].replace('{곳}', '남양주').replace('{기온}', '영하 12');
  if (s.length > 48) return '길다';
  if (first.length > 26) return '첫 문장이 잠금 화면 한 줄을 넘는다';
  if ((s.match(/[.?!]/g) || []).length < 2 || (s.match(/[.?!]/g) || []).length > 3) return '문장 수';
  if (/["'“”*#<>()!]|[A-Za-z]|[\u{1F000}-\u{1FFFF}]/u.test(s)) return '꾸밈';
  if (/뉴스|소식|기사|이슈|콘서트|서울|여러분|사용자|고객|앱|알림|클릭|눌러/.test(s)) return '소식 · 광고 말투';
  if (/힘내|파이팅|화이팅|더 힘든|시간이 (해결|약)|예민|긍정적|걱정 ?(하지|말)|다 잘될|노력하면/.test(s)) return '상처 주는 위로';
  if (/왜 안|안 오|잊었|서운|기다렸|기다리고|외로|보고 있었/.test(s)) return '죄책감 · 감시';
  if (care ? !/^\{곳\}/.test(s) || /\d/.test(s) : /[{}]|날씨|기온|영하/.test(s)) return '자리표';
  if (!/(요|죠|라)[.?]$/.test(s)) return '해요체';
  return '';
}
const NOW = new Date('2026-12-28T08:00:00Z');                                   // 한국 시각을 UTC 칸에 담은 값
(async () => {
  const c = mk({ now: NOW, temp: -3.4 });
  // 글은 모두 규칙을 지킨다
  let n = 0; const seen = {};
  const flat = (o) => Object.values(o).flatMap((x) => (typeof x === 'string' ? [x] : Array.isArray(x) ? x : flat(x)));
  for (const [set, care] of [[flat(c.FR_LINES), false], [flat(c.FR_REST), false], [flat(c.FR_DAYS), false], [flat(c.FR_CARE), true]])
    for (const l of set) { n++; const why = bad(l, care); ok(!why, '글 규칙(' + why + '): ' + l); ok(!seen[l], '겹치는 글: ' + l); seen[l] = 1; }
  ok(n >= 140, '글 ' + n + '개');
  ok(!flat(c.FR_REST).some((x) => /출근|퇴근|회사/.test(x)), '쉬는 날 글에 출퇴근이 없다');
  for (const x of ['오늘 권진아 님의 부산 라이브 투어 소식이 눈에 띄던데, 하루 잘 마치셨나요?', '힘내요. 다 잘될 거예요. 오늘도 화이팅이에요.', '당신보다 더 힘든 사람도 많아요. 조금만 견뎌 봐요.', '서울은 지금 2도예요. 옷깃 여미고 가요.', '왜 안 왔어요? 많이 기다렸어요.']) ok(bad(x, false), '걸러야 한다: ' + x);
  // 위치: 시 · 군 이름으로만, 모르면 날씨를 말하지 않는다
  ok(c.frCity('인천').n === '인천' && c.frCity('경기 수원').n === '수원' && !c.frCity('') && !c.frCity('constructor') && !c.frCity('인천 서구'), '시 · 군 이름');
  ok(Object.values(c.FR_CITY).every((p) => p[0] > 33 && p[0] < 38.7 && p[1] > 126 && p[1] < 131.1) && Object.keys(c.FR_CITY).length >= 155, '시 · 군 자리 ' + Object.keys(c.FR_CITY).length);
  ok(c.frFill('{곳}은 지금 {기온}도예요. {곳}이 추워요.', '제주', -3) === '제주는 지금 영하 3도예요. 제주가 추워요.' && c.frFill('{곳}은 지금 {기온}도예요.', '인천', 2) === '인천은 지금 2도예요.', '받침 · 영하');
  const cared = []; for (let i = 0; i < 60; i++) { const m = mk({ now: NOW, temp: -3.4 }); const r = await m.call({ f: '러블', slot: 'am', r: '인천', log: [] }); ok(!/\{|서울/.test(r.t), '자리표 · 서울 없음 ' + r.t); if (/^care/.test(r.st)) { cared.push(r.t); ok(/^인천/.test(r.t) && m.db.net[0].includes('latitude=37.49'), '인천 날씨 ' + r.t); } }
  ok(cared.length > 3 && cared.length < 45, '날씨 말투도 섞인다 ' + cared.length);
  for (let i = 0; i < 30; i++) { const m = mk({ now: NOW, temp: 2 }); const r = await m.call({ f: '챙', slot: 'pm', r: '' }); ok(!/^care/.test(r.st) && !m.db.net.length && !/\d도/.test(r.t), '위치를 모르면 날씨 없음'); }
  { const m = mk({ now: NOW, temp: 2 }); const r = await m.call(null, '?f=%EB%9F%AC%EB%B8%94&slot=pm'); ok(r.ok && r.f === '러블' && r.t.length > 10 && !/서울|\d도/.test(r.t) && !Object.keys(m.db.learn).length, '예전 앱(GET)도 새 말투 · 학습에는 섞지 않는다'); }
  { const m = mk({ now: NOW, rest: 1, temp: 2 }); const r = await m.call({ f: '챙', slot: 'am', r: '인천' }); ok(r.rest === 1 && !/^care/.test(r.st) && !/출근|퇴근/.test(r.t), '쉬는 날'); }
  // 받은 글을 또 보내지 않는다 — 석 달을 하루 두 번(아침 · 저녁) 받아 본다
  { const o = { now: NOW, temp: 2 }, m = mk(o); let log = [], rep = 0, tot = 0; const last = {}, sts = {}; let same = 0, prev = '';
    for (let d = 0; d < 90; d++) for (const [slot, h] of [['am', 8], ['pm', 19]]) {
      o.now = new Date(Date.UTC(2026, 11, 28 + d, h)); if (o.now.getUTCDay() % 6 === 0) continue; o.temp = -6 + (d % 25);
      const r = await m.call({ f: '러블', slot, r: '인천', log }); const k = slot + r.st, stl = r.st.replace(/[\d_].*$/, '');
      if (last[k] != null && tot - last[k] < 40) rep++; last[k] = tot++; sts[stl] = (sts[stl] || 0) + 1; if (stl === prev) same++; prev = stl;
      ok(r.t.length > 10 && !/[{}]|undefined/.test(r.t), '글 ' + r.t); log = log.concat([[slot, r.st, d % 3 ? 0 : 1, 1]]).slice(-40); log.slice(0, -1).forEach((x) => { x[3] = 0; });
    }
    ok(rep <= 6 && Object.keys(sts).length === 6 && same < tot * .12, '석 달 ' + tot + '번: 한 달(40번) 안에 같은 글 ' + rep + '번 · 이어서 같은 말투 ' + same + '번 · ' + JSON.stringify(sts)); console.log('  석 달 ' + tot + '번 · 40번 안 되풀이 ' + rep + ' · 연속 같은 말투 ' + same + ' · ' + JSON.stringify(sts)); }
  { const p = (d, slot, st, log) => c.frPick(slot, st, '', new Date(Date.UTC(2026, 11, d, 8)), 0, log || [], 3);
    ok(/월요일/.test(p(21, 'am', 'ease').t) && /금요일/.test(p(18, 'pm', 'praise').t) && /올해/.test(p(28, 'pm', 'praise').t) && !/올해|월요일/.test(p(28, 'pm', 'praise', [{ k: 'pm', id: 'praise_end' }, { k: 'pm', id: 'praise_mon' }]).t) && /praise\d/.test(p(22, 'pm', 'praise').id), '요일 · 연말 글은 그날에만, 한 번만'); }
  // 학습
  { const m = mk({ now: NOW, temp: 2 }); await m.call({ f: '챙', slot: 'pm', r: '', log: [['am', 'praise2', 1, 0], ['am', 'listen4', 1, 1], ['zz', 'listen', 1, 1], ['am', '__proto__', 1, 1], ['pm', 'praise_fri', 0, 1]] }); ok(JSON.stringify(m.db.learn) === '{"am:listen":[1,1],"pm:praise":[1,0]}', '처음 알리는 것만 합계에 ' + JSON.stringify(m.db.learn)); }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cnt = (learn, log, wx) => { const o = {}; for (let i = 0; i < 4000; i++) { const s = c.frStyle('pm', learn, log, wx, rnd); o[s] = (o[s] || 0) + 1; } return o; };
  const c0 = cnt({}, [], 'cold'), c1 = cnt({ 'pm:scene': [200, 60], 'pm:listen': [200, 4], 'pm:ask': [200, 8] }, [], 'cold'), c2 = cnt({}, [{ s: 'ask', o: 0 }, { s: 'listen', o: 0 }], 'cold');
  ok(Object.keys(c0).length === 6 && Math.min(...Object.values(c0)) > 200, '처음에는 여섯 말투를 고루 시험한다 ' + JSON.stringify(c0));
  ok(c1.scene > 3000 && (c1.listen || 0) < 60, '많이 누른 말투로 기운다 ' + JSON.stringify(c1));
  ok((c2.listen || 0) < c0.listen * .3 && c2.ask < c0.ask, '방금 받은 말투는 쉰다 ' + JSON.stringify(c2));
  // 대화도 서울로 짐작하지 않는다
  ok(/const city = frCity\(b\.r\);/.test(w) && /const w = city \? await frCityWx\(city\) : null;/.test(w) && /frRegionWx\(text, city\)/.test(w), '1:1 대화의 날씨도 이용자 시 · 군');
  // ── 앱 ──
  const nd = R('native', 'shell', 'FriendNudge.java'), fa = R('native', 'shell', 'FriendActivity.java'), sa = R('native', 'shell', 'ShellActivity.java');
  ok(!/getLastKnownLocation|requestLocation|LocFused/.test(nd + fa), '알림을 만들 때 새 위치를 찾지 않는다(백그라운드 위치 없음)');
  ok(!/K_LASTLOC|lastLocGet|K_DONG/.test(nd + fa), '좌표 · 동 이름은 보내지 않는다');
  ok(/logSent\(log\)/.test(nd) && /logAdd\(log, slot, style\)/.test(nd) && /EX_NUDGE, true/.test(nd) && /logOpen\(/.test(fa) && /setLargeIcon/.test(nd), '누른 결과 기록 · 얼굴 그림');
  ok(/FriendCore\.parseCity\(r\.body\)/.test(sa), '앱을 쓰는 동안 시 · 군 이름을 알아 둔다');
  console.log(pass + ' pass, ' + fail + ' fail'); if (fail) process.exit(1);
})();
