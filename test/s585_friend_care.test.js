// s585 (YJ 2026-12-28) — 길동무 친구 먼저 말 걸기
//   "서울 말고 사용자의 위치기반으로 · 전용 위로 비서 느낌 · 어떻게 하면 클릭하고 앱을 켤지 학습해서"
//   "미리 써두지 말고 재미나이 api 활용해서 그때그때 시간, 상황에 따라 작성해줘 · 고민상담을 하면 다음날에 잘 해결됐는지 딱 한 번만 물어봐줘"
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const w = R('workers', 'src', 'board-writer.js');
const a = w.indexOf('var FR_STYLES = ['), b = w.indexOf('async function friendChat(', a);
const fn = (n) => { const i = w.indexOf('function ' + n + '('); return w.slice(i, w.indexOf('\n}\n', i) + 2); };

// ── 진짜 코드를 가짜 저장소 · 날씨 · AI 로 돌린다 ──
function mk(o) {
  const db = { learn: {}, net: [], prompts: [] };
  const run = (q, v) => { if (/INTO friend_learn/.test(q)) { const c = db.learn[v[0]] = db.learn[v[0]] || [0, 0]; c[0]++; c[1] += v[1]; } return {}; };
  const all = () => ({ results: Object.keys(db.learn).map((k) => ({ k, s: db.learn[k][0], o: db.learn[k][1] })) });
  const st = (q, v) => ({ bind: (...x) => st(q, x), run: async () => run(q, v || []), all: async () => all(), first: async () => null });
  const env = { DB: { prepare: (q) => st(q), batch: async (l) => { for (const x of l) await x.run(); } } };
  const ctx = {};
  new Function('ctx', 'env', 'o', 'db', 'var _gemLite = [], _wxCoolUntil = 0, _gemLast = { status: 200, tried: "x:200" }; var NICKS = ["히푸"], DOW_KO = ["일","월","화","수","목","금","토"]; function __name(f) { return f; }' + w.match(/var FRIEND_PERSONA = \{[\s\S]*?\n\};/)[0] +
    fn('frName') + fn('weatherCat') + fn('skyWord') + fn('seasonText') +
    'function dayShift(k, n) { return new Date(k.getTime() + n * 864e5); } function dayInfo(k) { return { md: (k.getUTCMonth() + 1) * 100 + k.getUTCDate() }; }' +
    'async function ownerHash(x) { return x + "0".repeat(30); } async function bumpLimit() { return true; } function bwErr(e) { throw e; }' +
    'function kstNow() { return o.now; } function isRestDay(k) { return k.getUTCDay() % 6 === 0; } function ctxReject() { return ""; } var FR_GEM_LITE = ["x"];' +
    'async function frGen(e, p) { db.prompts.push(p); const r = o.ai ? o.ai(p, db.prompts.length) : ""; if (!r) _gemLast = { status: 429, tried: "x:429" }; return r; }' +
    'async function fetch(u) { db.net.push(u); const T = []; for (let i = 0; i < 48; i++) T.push(new Date(Date.UTC(2026, 11, 27, i)).toISOString().slice(0, 13) + ":00"); return { ok: true, status: 200, json: async () => ({ current: { time: "2026-12-28T19:00", temperature_2m: o.temp, apparent_temperature: o.temp - 5, weather_code: o.code || 0 }, hourly: { time: T.concat("2026-12-28T00:00"), temperature_2m: T.map(() => 6), precipitation_probability: T.map(() => o.wet || 0) } }) }; }' +
    w.slice(a, b) + ';Object.assign(ctx, { friendHello, frCity, frHelloBad, frStyle, frWxLine, frCityWx, frLeak, frNow, FR_CITY, FR_CRISIS });')(ctx, env, o, db);
  ctx.call = async (body, get) => { const r = await ctx.friendHello(get ? { method: 'GET', headers: { get: () => '1' } } : { method: 'POST', headers: { get: () => '1' }, json: async () => body }, env, new URL('https://x/friend/hello' + (get || '')), {}); return r.json(); };
  ctx.db = db;
  return ctx;
}
const NOW = new Date('2026-12-28T19:03:00Z');                                   // 한국 시각을 UTC 칸에 담은 값(월요일 저녁)
const SAT = new Date('2026-12-26T19:00:00Z');
const GOOD = '오늘 어깨, 많이 굳었죠? 여기 잠깐 내려놓고 가요.', G = '1. 힘내요. 다 잘될 거예요.\n2. ' + GOOD + '\n순위: 2,1';
(async () => {
  const c = mk({ now: NOW, temp: -3.4 });
  // 미리 써 둔 글이 없다
  ok(!/FR_LINES|FR_CARE|FR_REST|FR_DAYS|friend_cache[^"]*hello|"h2:/.test(w), '미리 써 둔 글 묶음 · 담아 둔 글이 없다');
  { const m = mk({ now: NOW, temp: 2, ai: () => G }); const r = await m.call({ f: '챙', slot: 'pm', nd: 1, r: '', sent: ['지난번 말이에요. 그렇죠?'] }); const p = m.db.prompts[0];
    ok(r.t === GOOD && r.st && !r.fu && m.db.prompts.length === 1, '그때그때 AI 가 쓴다 ' + JSON.stringify(r));
    ok(/오후 7시 3분, 월요일, 퇴근길/.test(p) && /한 주의 첫날/.test(p) && /한 해가 며칠 남지/.test(p) && /지난번 말이에요/.test(p) && /날씨 · 기온 · 지역 이름은 쓰지 마라/.test(p), '시각 · 요일 · 연말 · 받은 글을 알려 준다'); }
  { const m = mk({ now: NOW, ai: () => '' }); const r = await m.call({ f: '챙', slot: 'pm', nd: 1 }); ok(r.ok && r.t === '' && r.why, 'AI 가 답하지 않으면 지어내지 않고 빈 글(앱이 나중에 다시 묻는다)'); }
  { let k = 0; const m = mk({ now: NOW, ai: () => (++k < 2 ? '1. 힘내요! 다 잘될 거예요.\n2. 이불을 이기고 나온 사람, 여기 있네요. 오늘도 멋져요?\n3. 오늘 어깨 수고했어.\n순위: 1,2,3' : G) }); const r = await m.call({ f: '챙', slot: 'pm', nd: 1 }); ok(r.t === GOOD && k === 2, '나쁜 글은 버리고 다음 줄 · 다시 쓰게 한다 ' + r.t); }
  // 거르기
  const B = (s, o) => c.frHelloBad(s, Object.assign({ ok: ['7'], city: '', temp: 0 }, o || {}));
  ok(!B(GOOD) && !B('인천은 지금 영하 3도예요. 목도리 한 번 더 감고 가요.', { ok: ['3'], care: true, city: '인천', temp: -3 }), '좋은 글은 통과');
  for (const [x, o] of [['오늘 권진아 님의 콘서트가 눈에 띄던데요. 하루 잘 마치셨나요?'], ['당신보다 더 힘든 사람도 많아요. 조금만 견뎌 봐요.'], ['서울은 오늘도 바쁘네요. 옷깃 여미고 가요.'], ['왜 안 왔어요? 많이 기다렸어요.'], ['오늘도 수고했어. 푹 쉬어.'], ['오늘 가장 좋았던 일은요? 난 지금 퇴근하는 당신 본 거요.'], ['오늘 맛있는 건 뭐였어요? 저는 아까 데이지 잎을 씹어 봤죠.'], ['지금 2도예요. 옷깃 여미고 가요.'], ['인천은 영하 삼 도래요. 옷깃 여미고 가요.', { ok: ['3'], care: true, city: '인천', temp: -3 }], ['오늘 3번이나 참았죠? 이제 안 참아도 돼요.'],
    ['인천은 지금 3도예요. 목도리 한 번 더 감고 가요.', { ok: ['3'], care: true, city: '인천', temp: -3 }], ['인천은 지금 8도예요. 목도리 한 번 더 감고 가요.', { ok: ['3'], care: true, city: '인천', temp: 3 }], ['오늘 많이 춥죠? 목도리 한 번 더 감고 가요.', { care: true, city: '인천' }]]) ok(B(x, o), '걸러야 한다: ' + x);
  // 위치: 시 · 군 이름으로만, 모르면 날씨를 말하지 않는다
  ok(c.frCity('인천').n === '인천' && c.frCity('경기 수원').n === '수원' && !c.frCity('') && !c.frCity('constructor') && !c.frCity('인천 서구'), '시 · 군 이름');
  ok(Object.values(c.FR_CITY).every((p) => p[0] > 33 && p[0] < 38.7 && p[1] > 126 && p[1] < 131.1) && Object.keys(c.FR_CITY).length >= 155, '시 · 군 자리');
  { const x = c.frWxLine(c.frCity('제주'), { temp: -3, code: 0, feel: -8, diff: -9, wet: 80 }); ok(/\{곳\}은 지금 영하 3도, 맑음\. 바람 때문에 더 춥게 느껴진다\. 어제 이맘때보다 9도 낮다\. 몇 시간 안에 눈이 올 것 같다\./.test(x), '날씨 사실 ' + x); ok(!/눈가 |비이 /.test(x), '조사 ' + x); }
  let cared = 0;
  for (let i = 0; i < 60; i++) { const m = mk({ now: NOW, temp: -3.4, ai: (p) => (/지금 날씨 —/.test(p) ? '1. {곳}은 지금 영하 3도예요. 목도리 한 번 더 감고 가요.\n순위: 1' : G) }); const r = await m.call({ f: '러블', slot: 'pm', nd: 1, r: '인천', sent: ['인천은 어제 추웠죠?'] }); if (r.st === 'care') { cared++; ok(/^인천/.test(r.t) && m.db.net[0].includes('latitude=37.49') && /\{곳\}은 지금 영하 3도/.test(m.db.prompts[0]), '인천 날씨 ' + r.t); } ok(!/인천/.test(m.db.prompts[0]), '지역 이름은 AI 에 알리지 않는다'); }
  ok(cared > 3 && cared < 45, '날씨 말도 섞인다 ' + cared);
  { const m = mk({ now: NOW, temp: 2, ai: () => G }); const r = await m.call(null, '?f=%EB%9F%AC%EB%B8%94&slot=pm'); ok(r.f === '러블' && r.t === GOOD && r.st !== 'care' && !m.db.net.length, '예전 앱(GET)도 그때그때'); }
  // 쉬는 날 알림은 지난 고민 묻기만 · 처음 만난 인사는 쉬는 날에도
  { const m = mk({ now: SAT, ai: () => G }); const r = await m.call({ f: '챙', slot: 'pm', nd: 1 }); ok(r.rest === 1 && !r.t && !m.db.prompts.length, '쉬는 날 알림은 쓰지 않는다'); const r2 = await m.call({ f: '챙', slot: 'pm' }); ok(r2.t === GOOD && /쉬는 날 — 출퇴근/.test(m.db.prompts[0]), '쉬는 날 첫인사'); }
  // ── 지난 고민 묻기 ──
  const talk = { d: 1, h: [[1, '내일 회사 면접인데 너무 떨려'], [0, '많이 떨리겠어요.'], [1, '점심은 김밥 먹었어']] };
  const Q = JSON.stringify({ topic: '회사 면접', done: false, time: 'past', lock: '어제 그 일, 어떻게 됐어요? 계속 생각났어요.', chat: '어제 말한 면접은 어땠어요? 떨린 만큼 못 했어도 괜찮아요. 천천히 들려줘요.' });
  { const m = mk({ now: NOW, ai: () => '```json\n' + Q + '\n```' }); const r = await m.call({ f: '러블', slot: 'pm', nd: 1, talk });
    ok(r.st === 'follow' && r.fu === 1 && /면접/.test(r.c) && !/면접|회사/.test(r.t) && m.db.prompts.length === 1, '콕 집어 묻고 · 잠금 화면에는 드러내지 않는다 ' + JSON.stringify(r)); ok(/면접인데/.test(m.db.prompts[0]) && /잡담뿐이면 빈 글자/.test(m.db.prompts[0]) && /이미 어떻게 됐냐고 물은 일이면 true/.test(m.db.prompts[0]), '쓸데없는 것은 빼고 · 한 번만'); }
  { const m = mk({ now: NOW, ai: () => JSON.stringify({ topic: '회사 면접', done: false, time: 'past', lock: '어제 면접은 어떻게 됐어요?', chat: '어제 말한 면접은 어땠어요? 못 했어도 괜찮아요. 천천히 들려줘요.' }) }); const r = await m.call({ f: '러블', slot: 'pm', nd: 1, talk }); ok(!/면접/.test(r.t) && /어제 들려준/.test(r.t), '잠금 화면 글이 새면 바꾼다 ' + r.t); }
  { const m = mk({ now: NOW, ai: (p) => (/JSON 하나만/.test(p) ? '{"topic":"","done":false}' : G) }); const r = await m.call({ f: '러블', slot: 'pm', nd: 1, talk: { d: 1, h: [[1, '심심해'], [0, '저도요']] } }); ok(r.fu === 1 && r.t === GOOD && r.st !== 'follow', '고민이 없으면 묻지 않고 평소 말 · 다시 보내지 않게'); }
  { const m = mk({ now: SAT, ai: () => JSON.stringify({ topic: '헤어질까', done: true, chat: 'x', lock: 'y' }) }); const r = await m.call({ f: '러블', slot: 'pm', nd: 1, talk }); ok(r.fu === 1 && !r.t, '이미 풀린 일은 묻지 않는다'); }
  { let k = 0; const m = mk({ now: NOW, ai: () => JSON.stringify(k++ ? { topic: '엄마 수술', done: false, time: 'future', chat: '다음 주 어머니 수술 앞두고 오늘 마음은 좀 어때요? 천천히 말해도 돼요.', lock: '오늘은 마음이 좀 어때요? 자꾸 생각났어요.' } : { topic: '엄마 수술', done: false, time: 'future', chat: '어머니 수술은 어떻게 됐어요? 천천히 말해도 돼요.', lock: '어떻게 됐어요?' }) }); const r = await m.call({ f: '러블', slot: 'pm', nd: 1, talk: { d: 1, h: [[1, '다음주에 엄마 수술이라 걱정돼']] } }); ok(k === 2 && /어때요/.test(r.c), '아직 오지 않은 일은 결과를 묻지 않는다 ' + r.c); }
  { const m = mk({ now: SAT, ai: () => Q }); const r = await m.call({ f: '러블', slot: 'pm', nd: 1, talk }); ok(r.rest === 1 && r.st === 'follow' && r.c, '쉬는 날에도 지난 고민은 묻는다'); }
  { const m = mk({ now: NOW, ai: () => '' }); const r = await m.call({ f: '러블', slot: 'pm', nd: 1, talk }); ok(!r.fu && !r.t, 'AI 가 답하지 않으면 살펴본 것으로 치지 않는다'); }
  { const m = mk({ now: NOW, ai: () => G }); const r = await m.call({ f: '러블', slot: 'pm', nd: 1, talk: { d: 1, h: [[1, '그냥 다 사라지고 싶어']] } }); ok(r.st === 'follow' && r.fu === 1 && /109/.test(r.c) && !/해결|어떻게 됐/.test(r.c + r.t) && !/109/.test(r.t) && !m.db.prompts.length, '위험한 이야기에는 해결됐냐고 묻지 않는다'); }
  ok(!c.FR_CRISIS.test('배고파 죽겠다') && !c.FR_CRISIS.test('문제 다 맞았어'), '흔한 말은 위험으로 보지 않는다');
  ok(!/INSERT[^\n]*talk\b/.test(w.slice(a, b)), '대화는 서버에 남기지 않는다');
  // 학습
  { const m = mk({ now: NOW, ai: () => G }); await m.call({ f: '챙', slot: 'pm', nd: 1, log: [['am', 'praise', 1, 0], ['am', 'listen', 1, 1], ['zz', 'listen', 1, 1], ['am', '__proto__', 1, 1], ['pm', 'follow', 1, 1]] }); ok(JSON.stringify(m.db.learn) === '{"am:listen":[1,1]}', '처음 알리는 것만 합계에 ' + JSON.stringify(m.db.learn)); }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cnt = (learn, log, wx) => { const o = {}; for (let i = 0; i < 4000; i++) { const s = c.frStyle('pm', learn, log, wx, rnd); o[s] = (o[s] || 0) + 1; } return o; };
  const c0 = cnt({}, [], true), c1 = cnt({ 'pm:scene': [200, 60], 'pm:listen': [200, 4], 'pm:ask': [200, 8] }, [], true), c2 = cnt({}, [{ s: 'ask', o: 0 }, { s: 'listen', o: 0 }], true);
  ok(Object.keys(c0).length === 6 && Math.min(...Object.values(c0)) > 200, '처음에는 여섯 말투를 고루 ' + JSON.stringify(c0));
  ok(c1.scene > 3000 && (c1.listen || 0) < 60, '많이 누른 말투로 기운다 ' + JSON.stringify(c1));
  ok((c2.listen || 0) < c0.listen * .3 && c2.ask < c0.ask, '방금 받은 말투는 쉰다 ' + JSON.stringify(c2));
  ok(!/city && city\.n|\[city\.n,/.test(w), '1:1 대화에서도 지역 이름은 AI 에 알리지 않는다');
  // 1:1 대화
  ok(/const city = frCity\(b\.r\);/.test(w) && /frRegionWx\(text, city\)/.test(w) && /모든 문장은 해요체로 끝낸다/.test(w) && /이미 어떻게 됐냐고 물어본 일은 다시 묻지 마라/.test(w), '대화: 이용자 지역 날씨 · 해요체 · 고민 들어주기');
  // ── 앱 ──
  const nd = R('native', 'shell', 'FriendNudge.java'), fa = R('native', 'shell', 'FriendActivity.java'), sa = R('native', 'shell', 'ShellActivity.java');
  ok(!/getLastKnownLocation|requestLocation|LocFused|K_LASTLOC|lastLocGet|K_DONG/.test(nd + fa), '알림을 만들 때 새 위치를 찾지 않고 좌표 · 동 이름을 보내지 않는다');
  ok(/logSent\(log\)/.test(nd) && /EX_NUDGE, true/.test(nd) && /logOpen\(/.test(fa) && /setLargeIcon/.test(nd), '누른 결과 기록 · 얼굴 그림');
  ok(/optInt\("fu", 0\) == 1\) st\.put\(FriendCore\.K_FU/.test(nd) && /followAt\(/.test(nd) && /FriendNudge\.schedule\(this\);[^\n]*고민/.test(fa) && /intent\(c, name, chat\)/.test(nd), '한 번 살펴본 대화는 표시 · 다음 날 저녁 알람 · 누르면 콕 집은 말이 대화에');
  ok(/if \(!fire\(c, slot\)\) retry\(c, slot, tried\);/.test(nd) && /tried >= RETRY_MAX/.test(nd), '못 받으면 10분 뒤 다시');
  ok(/FriendCore\.parseCity\(r\.body\)/.test(sa), '앱을 쓰는 동안 시 · 군 이름을 알아 둔다');
  console.log(pass + ' pass, ' + fail + ' fail'); if (fail) process.exit(1);
})();
