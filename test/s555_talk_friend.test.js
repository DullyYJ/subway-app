// s555 (YJ 2026-12-23) — 실시간소통 양 줄이기 · AI 이름 + 'AI' 표시 · 노선 뉴스 반영 / 길동무 친구와 대화하기 · 먼저 말 걸기
//   "실시간 댓글은 이전 처럼 AI가 대화하되, 글 수량을 줄이는 거야 · 커뮤니티 탭에 길동무 친구와 대화하기를 따로"
//   "실시간 소통은 실제 해당 역의 사건이나 뉴스에 따라 대화가 바뀌어야해"
//   "길동무 친구들 전용 대화탭은 사용자가 먼저 안들어 올때나 말을 거는 수준 · 출퇴근 시간 +30분 · 날씨나 당일 핫한 이슈 및 안부"
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

// ── 서버 ──
const w = R('workers', 'src', 'board-writer.js');
const grab = (name) => { const i = w.indexOf('function ' + name + '('); const j = w.indexOf('\n}\n', i); return w.slice(i, j + 2); };
ok(/var TALK_NICKS = LEGACY_AI_NICKS;/.test(w) && /nick: talkNick\(x\.n\)/.test(w) && /const personas = TALK_NICKS\.slice\(\)/.test(w) && /nick: rnd\(TALK_NICKS\)/.test(w), '실시간소통 · 반응은 예전 AI 이름 30개');
ok((w.match(/ctxBlock\(kst, (?:w, wcat|rw, weatherCat\(rw\)|w, weatherCat\(w\)), true(?:, city && city\.n)?\)/g) || []).length === 5, '실시간소통 · 친구 · 게시판(s563) 프롬프트에는 캐릭터 규칙(FRIEND_RULE)을 넣지 않는다');
const pv = {}; new Function('ctx', 'function isRestDay(k){var d=k.getUTCDay();return d===0||d===6;}' + grab('lineTalkPerHour') + 'ctx.f = lineTalkPerHour;')(pv);
const at = (d, h) => new Date(Date.UTC(2026, 11, d, h, 10));
ok(pv.f(at(23, 8)) === 100 && pv.f(at(23, 18)) === 100 && pv.f(at(23, 12)) === 60 && pv.f(at(23, 3)) === 2 && pv.f(at(26, 8)) === 40, '시간당 합계: 출퇴근 100 · 낮 60 · 새벽 2 · 주말 아침 40');
ok(/const perHour = Math\.max\(floorPerHour, total \* room\.w \/ wsum\);/.test(w) && /const floorPerHour = kst\.getUTCHours\(\) < 6 \? 0 : 1;/.test(w) && /const HORIZON_MIN = 180;/.test(w), '예전(×3 · 낮 하한 6줄 · 6시간치)보다 약 10분의 1');
ok(/var LINE_POOL_SRC = \[/.test(w) && /_lpMemo/.test(w) && /yna\.co\.kr\/rss\/society\.xml/.test(w) && /k='linepool'/.test(w) && /30 \* 60e3/.test(w) && /분양\|청약\|역세권/.test(w), '노선 · 역 오늘 뉴스(s557: 워커에서 받아지는 머리기사 묶음 30분 · 이름이 든 기사만 · 광고성 제외)');
const lp = {}; new Function('ctx', 'async function linePool(){return ctx.pool;}' + 'async ' + grab('lineNews') + 'ctx.f = lineNews;')(lp);
ok(/kind IN \('delay','crowd'\) AND ipk<>'ai'/.test(w), '실제 이용자 지연 · 혼잡 제보만 사실로');
const newsP = (async () => { lp.pool = ['지하철 2호선 탈선사고 지연…출근길 시민 발동동', '신촌역 일대 용적률 1000% 고밀개발', '홍대입구역 앞 20층 관광호텔', '날씨 맑음']; const r = await lp.f({}, { name: '2호선', stns: ['강남', '홍대입구', '신촌'] }); ok(r.length === 2 && /탈선/.test(r[0]) && /관광호텔/.test(r[1]), '노선 뉴스 고르기: ' + JSON.stringify(r)); })();
ok(/geminiTalks\(env, Math\.min\(p\.k, 60\), recent, kst, w, wcat, p\.room, talkOrder, facts\)/.test(w) && /위 목록에 적힌 내용만 사실로 다루고/.test(w) && /목록에 없는 지연·사고·고장·혼잡은 지어내지 마라/.test(w), '뉴스는 사실로 주되 목록 밖은 지어내지 않는다');
ok(/title: "실시간소통에 답이 달렸어요"/.test(w) && !/\(길동무 친구\)님이 답했어요/.test(w), '실시간소통 답글 알림 제목');
// 친구 대화
ok(/if \(url\.pathname === "\/friend\/hello"\) return friendHello\(/.test(w) && /if \(url\.pathname === "\/friend\/chat" && req\.method === "POST"\) return friendChat\(/.test(w), '/friend/hello · /friend/chat 길');
ok(!/bumpLimit\(env, "fr:" \+ dk/.test(w) && !/bumpLimit\(env, "frip:"/.test(w) && !/left: left/.test(w), 's564: 친구 대화 하루 횟수 제한 없음 · 남은 횟수 안 보냄');
ok(!/INSERT[^"]*friend_chat|INSERT INTO friend_msgs/.test(w) && !/friendChat[\s\S]{0,3000}INSERT INTO/.test(grab('friendChat')), '대화 내용은 서버에 남기지 않는다');
const per = w.match(/var FRIEND_PERSONA = \{[\s\S]*?\n\};/)[0];
['히푸', '챙', '둘숑', '두덩', '죽순', '러블', '뽀푸', '독슐'].forEach((n) => ok(per.indexOf('"' + n + '":') >= 0, '성격: ' + n));
ok(/실제 사람인 척하지 마라/.test(w) && /자살예방상담전화 109/.test(w) && /이모지 · 이모티콘 기호는 쓰지 않는다/.test(w), '친구 규칙: 사람 행세 금지 · 위기 때 109 · 이모지 없음');
ok(/rest = isRestDay\(kst\) \? 1 : 0/.test(w) && /frPick\(slot, st, band, kst, rest, log, dn \+ fi\)/.test(w), '인사: 쉬는 날 표시 · 날 · 칸 · 친구로 돌아가며 고른다');
ok(/사망\|숨져/.test(w) && /대통령\|국회/.test(w), '오늘 이슈: 사건 · 사고 · 정치 머리기사는 뺀다');

// ── 엔진 ──
const chat = require('../engine/chat.js');
const now = Date.UTC(2026, 11, 23, 12, 0);
const sc = chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [['칼퇴요정', 'AI 말', now - 900, 0, '2호선', 'L1'], ['칼퇴요정', 'AI 말2', now - 800, 0, '9호선', 'L2'], ['졸린펭귄27', '사람 말', now - 700, 0, '', '9']] });
const ms = sc.body.filter((x) => x.t === 'msg');
ok(!ms[0].badge && !ms[1].badge && ms[0].nick !== ms[1].nick && ms[0].nick !== '칼퇴요정', 'AI 말: 노선마다 다른 아이디 · s560 표시 끔(YJ)');
ok(!ms[2].badge && ms[2].nick === '졸린펭귄27', '사람 말은 표시 없음');
ok(/var CHT_AI_BADGE = 'AI', CHT_AI_COLOR = '#8E8E93', CHT_AI_SHOW = false;/.test(require('fs').readFileSync(require('path').join(__dirname,'..','engine','chat.js'),'utf8')), 's560: AI 표시 끔(켜기는 CHT_AI_SHOW)');
const cc = require('../engine/cchips.js');
const ch1 = cc.cchipsScreen({ cap: 9 }, { mode: 'board', fr: 1 }).head[0].items, ch0 = cc.cchipsScreen({ cap: 9 }, { mode: 'board' }).head[0].items;
ok(ch1.length === 4 && ch0.length === 4 && /var CCHIPS_FR_SHOW = false;/.test(R('engine', 'cchips.js')), '칩: s561 [길동무 친구] 숨김(친구는 실시간소통을 돌아다닌다)');

// ── 앱 ──
const N = (f) => path.join(__dirname, '..', 'native', 'shell', f);
const sh = R('native', 'shell', 'ShellCore.java'), act = R('native', 'shell', 'ShellActivity.java'), fa = R('native', 'shell', 'FriendActivity.java'), fn = R('native', 'shell', 'FriendNudge.java'), fc = R('native', 'shell', 'FriendCore.java');
const man = R('shell-android', 'app', 'src', 'main', 'AndroidManifest.xml');
ok(/if \("call"\.equals\(a\) && "cc\.friend"\.equals\(v\)\) return new Effect\(E_FRIEND, ""\);/.test(sh) && /,\\"fr\\":1(,\\"vid\\":1)?\}\}/.test(sh), '칩 누름 → 친구 화면(커뮤니티 칸은 그대로) · 칩 줄 요청에 fr');
ok(/case ShellCore\.E_FRIEND: FriendActivity\.open\(this, null\); break;/.test(act) && /FriendNudge\.schedule\(this\);/.test(act), '앱: 화면 열기 · 앱을 열 때 먼저 말 걸기 다시 걸기');
ok(/android:name="\.FriendActivity"[\s\S]{0,200}android:exported="false"/.test(man) && /android:name="\.FriendNudge"[\s\S]{0,300}com\.dullyyj\.subway\.FRIEND_NUDGE/.test(man), '매니페스트: 화면 · 알람 수신');
ok(/K_HIST \+ FriendCore\.IDS\[i\]/.test(fa) && /\/friend\/chat/.test(fa) && !/BOARD_BASE \+ "\/friend\/log/.test(fa), '대화는 폰 저장소에만 · 답만 서버에서');
ok(/FriendCore\.quiet\(open, now\)/.test(fn) && /optInt\("rest", 0\) == 1\) return;/.test(fn) && /CmCore\.morn\(st\), CmCore\.eve\(st\), CmCore\.days\(st\)/.test(fn) && /setAndAllowWhileIdle/.test(fn), '먼저 말 걸기: 3시간 안 열었으면 · 쉬는 날 · 출퇴근 시각 + 30분');
ok(/FriendNudge\.schedule\(c\);/.test(R('native', 'shell', 'CommuteAlarm.java')), '출퇴근 시각을 바꾸면 따라간다');
ok(!/import\s+android\.|HttpURLConnection|System\.currentTimeMillis|SystemClock|Random|java\.io\.File/.test(fc), 'FriendCore 는 순수 계산');
ok(!/[\u2600-\u27BF]|[\uD83C-\uD83E][\uDC00-\uDFFF]/.test(fa + fn + fc), '앱 글자에 그림말 없음');
// FriendCore JVM 점검
const sn = R('test', 'shell_native.test.js');
const line = sn.split('\n').find((l) => /spawnSync\('javac', \['-encoding', 'UTF-8', '-d', core,/.test(l));
const files = (line.match(/N\('([A-Za-z0-9_]+\.java)'\)/g) || []).map((x) => x.slice(3, -2)).filter((f) => f !== 'ShellJvmTest.java');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'fr-'));
const jv = [...new Set(files.concat(['FriendCore.java']))].map(N).filter((f) => fs.existsSync(f));
let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out].concat(jv, [path.join(__dirname, 'java', 'FriendJvmTest.java')]), { encoding: 'utf8' });
ok(r.status === 0, 'FriendCore 컴파일 ' + (r.stderr || '').slice(0, 600));
if (r.status === 0) {
  r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', out, 'com.dullyyj.subway.FriendJvmTest'], { encoding: 'utf8' });
  ok(r.status === 0 && /ALL OK/.test(r.stdout), 'FriendJvmTest ' + (r.stdout || '').split('\n').filter((l) => /^FAIL/.test(l)).join(' / ') + (r.stderr || '').slice(0, 300));
}
newsP.then(() => { console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1); });
