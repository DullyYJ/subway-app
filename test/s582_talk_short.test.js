// s582 (YJ 2026-12-25 "실시간 대화가 글이 너무 길어. 진짜 사람은 저렇게 안 해. 진짜 사람처럼 수정해줘"): 실시간소통 AI 채팅은 짧게
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'workers', 'src', 'board-writer.js'), 'utf8');
const i = src.indexOf('var TALK_MAX'), j = src.indexOf('__name(talkShortenAll');
const T = new Function('__name', src.slice(i, j) + '; return { talkShortenAll, TALK_MAX };')((f) => f);
const run = (t) => T.talkShortenAll([{ nick: 'a', text: t, d: 10 }]).map((x) => x.text);
ok(T.TALK_MAX <= 34, '한 줄 34자 안쪽');
ok(JSON.stringify(run('춥다 ㄹㅇ.')) === '["춥다 ㄹㅇ"]', '짧은 말은 그대로 · 끝 마침표 없앰');
ok(JSON.stringify(run('영하 -1도면 양반이지 ㅋㅋㅋ 근데 바람 불면 체감온도 장난 아닐걸. 다들 오늘 나갈 때 목도리라도 꼭 챙겨.')) === '["영하 -1도면 양반이지 ㅋㅋㅋ","근데 바람 불면 체감온도 장난 아닐걸"]', '긴 말은 같은 사람이 연달아 친 짧은 줄로(최대 2줄)');
ok(run('회식거절마스터님 저도 과제 다 끝내고 늦잠 자다가 이제 일어남ㅋㅋ 날씨 보니까 밖에 나갈 엄두가 안 나는데 다들 진짜 나갈 거임?').length === 0, '중간을 잘라야 할 만큼 긴 줄은 버린다(어색하게 끊지 않는다)');
const many = T.talkShortenAll([{ nick: 'a', text: '2호선 왜케 느림. ㅋㅋ', d: 10 }, { nick: 'b', text: '낼 쉬는 사람?', d: 5 }]);
ok(many.length === 2 && many[0].text === '2호선 왜케 느림 ㅋㅋ' && many[1].nick === 'b', 'ㅋㅋ 같은 꼬리는 앞줄에 붙인다');
ok(/★가장 중요: 아주 짧게/.test(src) && /30자를 넘는 줄은 절대 쓰지 마/.test(src) && /return talkShortenAll\(raw\)/.test(src) && /replies = talkShortenAll\(/.test(src), '프롬프트 · 결과 · 답장 모두 짧게');
console.log(pass + ' 통과 / ' + fail + ' 실패');
process.exit(fail ? 1 : 0);
