// s563 (YJ 2026-12-24 "게시판 닉네임도 다시 복귀해줘") — 게시판 서버 글 · 댓글은 예전 닉네임 30개로
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const w = R('workers', 'src', 'board-writer.js'), g = R('workers', 'guarded', 'board-writer.js'), b = R('engine', 'board.js');
ok(/const nick = rnd\(TALK_NICKS\);/.test(w) && !/const nick = rnd\(NICKS\);/.test(w), '게시판 글: 예전 닉네임');
ok(/nick: talkNick\(x\.n\), text: holFix/.test(w) && /const personas = TALK_NICKS\.slice\(\)\.sort\(\(\) => Math\.random\(\) - 0\.5\)\.slice\(0, 12\)/.test(w), '게시판 댓글: 예전 닉네임');
ok(/ctxBlock\(kst, w, wcat, true\) \+ topicTxt/.test(w) && /slotLabel\(kst\) \+ ctxBlock\(kst, w, wcat, true\) \+ "\\n아래 글마다/.test(w), '게시판 프롬프트에 캐릭터 규칙을 넣지 않는다');
ok(/host: NICKS\[/.test(w) && /var FRIEND_PERSONA = /.test(w), '투표 브리핑 · 친구 대화는 그대로 길동무 친구');
ok(g.indexOf('const nick = rnd(TALK_NICKS);') >= 0, '감싼 사본에도');
const bd = require('../engine/board.js');
ok(typeof b === 'string' && /function brdLegacy\(nick\)/.test(b), '엔진: 예전 닉네임 알아보기');
const legacy = eval(/var BRD_LEGACY = (\[[^\]]*\])/.exec(b)[1]), chat = eval(/var CHT_PERSONAS = (\[[^\]]*\])/.exec(R('engine', 'chat.js'))[1]);
ok(JSON.stringify(legacy) === JSON.stringify(chat) && legacy.length === 30, '엔진 목록 = 실시간소통 목록(30)');
ok(/brdNick\(nick\) \{ return brdFriend\(nick\) \? String\(nick\)\.trim\(\) \+ ' · 길동무 친구' : nick; \}/.test(b), '예전 닉네임엔 길동무 친구 표시가 붙지 않는다');
console.log(pass + ' 통과 / ' + fail + ' 실패');
if (fail) process.exit(1);
