// s553 (YJ 2026-12-23 "1,2,3 다 한번에 진행하자"): 커뮤니티 활성화 — 캐릭터(길동무 친구들)로 정직하게 · 자동 글 양 줄이기 · 아이디 문턱 없애기 ·
//   출퇴근길 한 줄(도착 뒤 카드) · 오늘의 투표 · 결과 공유.
const fs = require('fs'), path = require('path');
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const FR = ['히푸', '챙', '둘숑', '두덩', '죽순', '러블', '뽀푸', '독슐'];

// ── 엔진: 실시간소통 ──
const chat = require('../engine/chat.js');
ok(JSON.stringify(chat.CHT_FRIENDS) === JSON.stringify(FR), '캐릭터 8명');
const now = Date.now();
let sc = chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [['히푸', '오늘 출근길 어땠어요?', now - 1000, 0, '', ''], ['회식거절마스터', '옛 이름', now - 900, 0, '2호선', 'L1'], ['졸린펭귄27', '지옥철이었어요', now - 800, 0, '', '9']] });
const msgs = sc.body.filter((x) => x.t === 'msg');
ok(msgs[0].nick === '히푸' && msgs[0].badge === '길동무 친구' && msgs[0].bc === '#0090D2', '캐릭터 글은 이름 + 길동무 친구 표시');
ok(!msgs[2].badge && msgs[2].nick === '졸린펭귄27' && msgs[2].go === '신고', '이용자 글은 표시 없이 · 신고 단추 그대로');
ok(msgs[1].nick !== '회식거절마스터' && !msgs[1].badge, '옛 AI 이름은 예전처럼 호선별 아이디로(기존 동작 유지) · s560 표시 끔');
let sr = chat.chatScreen({ cap: 9, now }, { sel: '2호선' }, { r: [['5', now, '챙', '안녕', '']] });
ok(sr.body.some((x) => x.t === 'msg' && x.nick === '챙' && x.badge === '길동무 친구'), '노선 방에서도 캐릭터 표시');
// 투표 카드
const poll = { host: '챙', q: '오늘 점심 뭐 먹어요?', opts: ['한식', '분식', '굶어요'], n: [3, 1, 0], mine: -1 };
sc = chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [], poll });
const pi = sc.head.findIndex((x) => x.t === 'box' && /오늘의 투표 · 챙/.test(x.s));
ok(pi > 0 && sc.head[pi + 1].t === 'btnrow' && sc.head[pi + 1].items.map((x) => x.act.v).join() === 'pl.v.0,pl.v.1,pl.v.2' && sc.head[sc.head.length - 1].t === 'divider', '고르기 전: 보기 단추(pl.v.N)가 머리(칩 아래 · 구분선 위)에');
ok(sc.info.pshare === '', '고르기 전에는 공유 글이 없다');
sc = chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [], poll: Object.assign({}, poll, { mine: 1 }) });
const row = sc.head.find((x) => x.t === 'btnrow');
ok(row.items[0].label === '한식 75%' && row.items[1].label === '분식 25%' && row.items[1].on && row.items[1].act.v === 'pl.share' && row.items[0].act.v === 'pl.v.0', '고른 뒤: 비율(엔진 계산) · 내 칸 강조');
ok(sc.head.some((x) => x.t === 'btnrow' && x.items.some((i) => i.label === '결과 공유하기' && i.act.v === 'pl.share') && x.items.some((i) => i.label === '참여 4명')), '참여 수 · 결과 공유하기');
ok(/^\[길동무 오늘의 투표\] 오늘 점심 뭐 먹어요\?\n한식 75% · 분식 25% · 굶어요 0% \(참여 4명\)\n내 선택: 분식\n\n.*\nhttps:\/\/play\.google\.com\/store\/apps\/details\?id=com\.dullyyj\.subway$/.test(sc.info.pshare), '공유 글(info.pshare)은 엔진이 만든다');
ok(!chat.chatScreen({ cap: 9, now }, { sel: '2호선' }, { r: [], poll }).head.some((x) => x.t === 'btnrow'), '투표는 전체 방에만');
ok(chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [], poll: { q: 'x', opts: ['하나'] } }).head.length === chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [] }).head.length, '보기가 2개 미만이면 카드 없음');
ok(chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [] }).info.pshare === '', '투표 자료가 없으면(옛 앱) 카드 없음');

// ── 엔진: 출퇴근길 한 줄 카드 ──
const dlg = require('../engine/dialog.js');
const am = dlg.dialogScreen({ cap: 20 }, { kind: 'mood', at: Date.UTC(2026, 11, 23, 23, 30) });          // 12/24(목) 08:30 KST
ok(am.ok && am.info.kind === 'mood' && am.info.slot === 'am' && am.info.items.map((x) => x.s).join('|') === '출근길 괜찮았어요|출근길 지옥철이었어요|출근길 지각할 뻔했어요', '출근 시간: 출근길 한 줄 3개');
const acts = JSON.stringify(am.head).match(/dl\.bp\.\d|dl\.no/g);
ok(acts.join() === 'dl.bp.0,dl.bp.1,dl.bp.2,dl.no', '단추: dl.bp.N · 건너뛰기(dl.no)');
ok(/커뮤니티 '전체' 방에 내 아이디로/.test(JSON.stringify(am.head)), '누르면 공개로 올라간다는 안내');
ok(dlg.moodSlot(Date.UTC(2026, 11, 24, 9, 0)) === 'pm' && dlg.moodSlot(Date.UTC(2026, 11, 26, 0, 0)) === 'etc' && dlg.moodSlot(Date.UTC(2026, 11, 23, 23, 30), 1) === 'etc' && dlg.moodSlot(Date.UTC(2026, 11, 24, 4, 0)) === 'etc', '퇴근 · 주말 · 쉬는 날 · 낮은 다른 묶음');
ok(!/[\u2600-\u27BF]|[\uD83C-\uD83E][\uDC00-\uDFFF]/.test(JSON.stringify(am)), '그림말 없음');

// ── 엔진: 게시판 ──
const bsrc = R('engine', 'board.js');
ok(/function brdNick\(nick\) \{ return brdFriend\(nick\) \? String\(nick\)\.trim\(\) \+ ' · 길동무 친구' : nick; \}/.test(bsrc) && /nick: brdNick\(p\.nick\)/.test(bsrc) && /nick: brdNick\(c\.nick\)/.test(bsrc), '게시판 글 · 댓글: 캐릭터 이름 뒤에 길동무 친구');
ok(/if \(!brdFriend\(p\.nick\) && !\(brdLegacy\(p\.nick\) && !\(p\.views > 0\)\)\) parts\.push\('👁 ' \+ p\.views\);/.test(bsrc), '캐릭터 글 · 예전 닉네임 서버 글(조회 0)에는 조회수를 보이지 않는다');

// ── 서버(board-writer) ──
const w = R('workers', 'src', 'board-writer.js');
const grab = (name) => { const i = w.indexOf('function ' + name + '('); const j = w.indexOf('\n}\n', i); return w.slice(i, j + 2); };
const ctx = {};
new Function('ctx', w.match(/var NICKS = \[[^\]]+\];/)[0] + w.match(/var LEGACY_AI_NICKS = \[[^\]]+\];/)[0] + 'var TALK_NICKS = LEGACY_AI_NICKS;' + 'function rnd(a){return a[0];}' + grab('friendNick') + grab('reservedNick') + 'ctx.f = friendNick; ctx.r = reservedNick; ctx.N = NICKS;')(ctx);
ok(JSON.stringify(ctx.N) === JSON.stringify(FR), '서버 AI 이름 = 캐릭터 8명');
ok(ctx.f('챙') === '챙' && ctx.f('회식거절마스터') === '히푸', 'AI 가 다른 이름을 내면 캐릭터로 바꾼다');
ok(ctx.r('히푸') && ctx.r(' 챙 ') && ctx.r('운영자김') && ctx.r('관리자') && !ctx.r('길동무_7') && !ctx.r('졸린펭귄27') && !ctx.r('') && ctx.r('칼퇴요정'), '예약 이름(캐릭터 · 운영자 · 관리자 · s555 실시간소통 AI 이름)');
ok((w.match(/if \(reservedNick\(nick\)\)/g) || []).length === 4, '/post · /comment · /lroom · /react 모두 예약 이름을 막는다');
ok(/DAY_RULES \+ \(noFriend \? "" : FRIEND_RULE\);/.test(w) && /실제 사람인 척하지 마라/.test(w), '게시판 AI 글 규칙에 캐릭터 규칙(s555: 실시간소통은 빼고)');
// s555 (YJ 2026-12-23 "실시간 댓글은 이전 처럼 AI가 대화하되, 글 수량을 줄이는 거야"): 실시간소통은 예전 AI 이름 · 역할로 되돌리고 양을 줄였다 → test/s555_talk_friend.test.js
ok(/var PERSONA_ROLES = \["직장인"/.test(w), '실시간소통 역할은 예전대로');
ok(/var LR_MAX_AI_ROOMS = 9;/.test(w) && /const who = TALK_NICKS\.slice\(\)/.test(w), '호선별 방 구성 그대로 · 정해진 대사도 AI 이름으로');
ok(!/replies\.slice\(0, 1\)/.test(w), '반응 수 그대로');
ok(/var CMT_TARGET_MAX = 2;/.test(w) && /var CMT_PER_CYCLE = 3;/.test(w) && /var POST_AI_DAY = 3;/.test(w) && /IFNULL\(user, 0\) = 0 AND ts >= \?1/.test(w), '댓글 글당 2개 · 캐릭터 글 하루 3개');
ok(/const views = 0;/.test(w) && /const likes = 0;/.test(w), '캐릭터 글에 지어낸 조회수 · 좋아요 없음');
// 투표
const pv = {}; new Function('ctx', w.match(/var POLLS_WORK = \[[\s\S]*?\];\nvar POLLS_REST = \[[\s\S]*?\];/)[0] + w.match(/var NICKS = \[[^\]]+\];/)[0] + w.match(/var POLL_SLOTS = [^\n]+/)[0] +
  'var KST = null; function kstNow(){return KST;} function ymdOf(d){return d.toISOString().slice(0,10);} function isRestDay(k){var w=k.getUTCDay();return w===0||w===6;}' + grab('pollSlotAt') + grab('pollToday') + 'ctx.p = pollToday; ctx.set = function(d){KST=d;}; ctx.W = POLLS_WORK; ctx.R = POLLS_REST;')(pv);
pv.set(new Date(Date.UTC(2026, 11, 24, 8))); const p1 = pv.p();
pv.set(new Date(Date.UTC(2026, 11, 24, 22))); const p2 = pv.p();
pv.set(new Date(Date.UTC(2026, 11, 25, 8))); const p3 = pv.p();
pv.set(new Date(Date.UTC(2026, 11, 27, 8))); const p4 = pv.p();
pv.set(new Date(Date.UTC(2026, 11, 24, 13))); const p5 = pv.p();
pv.set(new Date(Date.UTC(2026, 11, 25, 3))); const p6 = pv.p();
// s559: 하루 두 번(아침 6~9시 · 저녁 5~8시) — 칸마다 다른 질문 · 시간이 지나면 닫힘
ok(p1.day === '2026-12-24:am' && p1.open && p2.day === '2026-12-24:pm' && !p2.open && p1.q !== p2.q && FR.indexOf(p1.host) >= 0, '아침 · 저녁 두 칸 · 다른 질문');
ok(p5.day === '2026-12-24:am' && !p5.open && p5.q === p1.q && p6.day === '2026-12-24:pm' && !p6.open, '시간이 지나면 같은 칸을 닫힌 채로(결과만)');
ok(p1.q !== p3.q, '날마다 바뀐다');
ok(pv.R.some((x) => x.q === p4.q), '쉬는 날은 쉬는 날 질문');
ok(!/퇴근|저녁/.test(p1.q) && !/출근길|아침/.test(p2.q), '아침엔 퇴근 얘기 · 저녁엔 출근 얘기를 피한다');
ok(pv.W.concat(pv.R).every((x) => x.o.length >= 2 && x.o.length <= 4 && x.o.every((o) => o.length <= 14) && x.q.length <= 80), '보기 2~4개 · 14자 이하(엔진 규격)');
ok(/INSERT OR IGNORE INTO poll_votes/.test(w) && /ownerHash\("poll:" \+ dev\)/.test(w) && /bumpLimit\(env, "poll:" \+ ip, Math\.floor\(Date\.now\(\) \/ 864e5\), 20\)/.test(w) && /DELETE FROM poll_votes WHERE ts < \?1/.test(w), '한 기기 하루 한 표 · 기기 키 해시만 · IP 하루 20표 · 30일 보관');

// ── 앱 ──
const a = R('native', 'shell', 'ShellActivity.java'), sc2 = R('native', 'shell', 'ShellCore.java'), cc = R('native', 'shell', 'ChatCore.java'), rs = R('native', 'shell', 'RideService.java'), ra = R('native', 'shell', 'ReviewAsk.java');
ok(/if \(reservedId\(v\)\) return/.test(sc2) && /public static String autoId\(long bits\)/.test(sc2), '아이디 규칙: 예약 이름 · 자동 아이디');
ok(/if \("ch\.send"\.equals\(a\.v\) && ShellCore\.commId\(store\)\.length\(\) == 0\) ensureCommId\(\);/.test(a) && /if \(nick\.length\(\) == 0\) nick = ensureCommId\(\);/.test(a) && /if \(ShellCore\.commId\(store\)\.length\(\) == 0\) ensureCommId\(\);[^\n]*\n\s*writeErr = "";/.test(a), '대화 · 댓글 · 글쓰기: 아이디가 없으면 만들어 준다(설정으로 보내지 않는다)');
ok(/if \(a\.v != null && a\.v\.startsWith\("pl\."\)\) \{ pollAct\(a\.v\); return; \}/.test(a) && /pollFetch\(false\);/.test(a) && /"\/poll\?dev=" \+ pollDev\(\)/.test(a), '투표: 받기 · 고르기');
ok(/if \("all"\.equals\(sel\) && pj != null/.test(cc) && /public static volatile String pollJson/.test(cc), '투표 자료는 전체 방 요청에만 싣는다');
ok(/Intent\.ACTION_SEND/.test(a.slice(a.indexOf('private void pollAct'))) && /"pshare"/.test(a), '결과 공유는 엔진이 만든 글(info.pshare)');
ok(/if \(arrived\) \{ ReviewAsk\.onArrive\(this\); ShellActivity\.moodMark\(this\); \}/.test(rs) && /"arrive"\.equals\(sl\)\) \{ stopRide\(\); moodMark\(this\);/.test(a), '도착(서비스 · [도착] 단추)이면 표시');
ok(/dlgFetchF\(key, "\{\\"kind\\":\\"mood\\",\\"at\\":" \+ pend \+ "\}"\)/.test(a) && /MOOD_PEND_MS = 3L \* 3600000L, MOOD_GAP_MS = 6L \* 3600000L/.test(a), '도착 3시간 안 · 6시간에 한 번');
ok(/ChatCore\.sendBody\(me, text, chat\.postLine/.test(a) && /\\"stored\\":true/.test(a) && /if \(!ugcOk\(\)\) \{ ugcAsk\(new Runnable\(\) \{ @Override public void run\(\) \{ moodPost\(text\); \} \}\); return; \}/.test(a), '고른 한 줄은 이용 규칙 동의 뒤 /react 로');
ok(/ShellActivity\.moodShownAt < 120000L\) return;/.test(ra), '평가 창과 겹치지 않게');
// 앱 검증기(ScreenCore, JVM)가 새 화면을 받아들이는가
{
  const screenCheck = require('./helpers/screen_check');
  const sets = [
    chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [['히푸', '안녕', now, 0, '', '']], poll }),
    chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [['히푸', '안녕', now, 0, '', '']], poll: Object.assign({}, poll, { mine: 2 }) }),
    am, dlg.dialogScreen({ cap: 20 }, { kind: 'mood', at: Date.UTC(2026, 11, 24, 9, 0) })
  ];
  const rc = screenCheck(sets);
  ok(!rc.err && rc.out.length === sets.length && rc.out.every((l) => /^OK/.test(l)), '앱 검증기 통과 ' + (rc.err || rc.out.join(' ')));
}
console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
