// s558 (YJ 2026-12-23 "제출하고") — 개인정보처리방침에 '길동무 친구와 대화하기' 수집 항목 · Gemini 전달 문장
const fs = require('fs'); let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL', m); } }
const s = fs.readFileSync(__dirname + '/../engine/settings.js', 'utf8');
ok(/길동무 친구와 대화하기 이용 시: 입력한 말\(친구의 답을 만들고, 털어놓은 고민이 어떻게 됐는지 다음 날 무렵 한 번 묻는 데만 쓰며 서버에 저장하지 않습니다/.test(s), '수집 항목: 친구 대화 입력 · 다음 날 안부 · 서버 저장 안 함');
ok(!/하루 대화 횟수를 세기 위한/.test(s) && /시·군 이름\(예: 인천/.test(s) && /알림을 눌렀는지 여부\(누구인지 알 수 없게/.test(s), '수집 항목(s586): 시·군 이름 · 눌림 합계 · 안 쓰는 하루 횟수 코드는 뺐다');
ok(/'길동무 친구와 대화하기'에 입력한 말과 직전 대화 몇 줄은 AI 답글을 만들기 위해 Google Gemini로 전달됩니다/.test(s), '제3자: Gemini 전달');
ok(/최근 대화 몇 줄\(최대 16줄\)이 한 번 더 전달될 수 있습니다\. 위치정보·지역 이름·기기 식별 코드는/.test(s), '제3자(s586): 다음 날 한 번 더 · 지역 이름은 안 감');
ok(/커뮤니티 답글 알림을 켠 경우/.test(s) && /노선별 실시간소통\(노선 방\)/.test(s), '기존 항목 유지');
console.log(pass + ' pass, ' + fail + ' fail'); if (fail) process.exit(1);
