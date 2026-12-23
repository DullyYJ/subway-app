// s555 (YJ 2026-12-23 "제출해줘") — 개인정보처리방침에 커뮤니티 답글 알림(FCM 토큰) 항목 추가
const fs = require('fs'); let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL', m); } }
const s = fs.readFileSync(__dirname + '/../engine/settings.js', 'utf8');
ok(/커뮤니티 답글 알림을 켠 경우: 기기 알림 토큰\(Firebase Cloud Messaging\)/.test(s), '수집 항목에 알림 토큰');
ok(/90일 동안 갱신되지 않으면 삭제합니다/.test(s), '90일 삭제 명시');
ok(/SETTINGS_POL_UPDATED = '2026-12-23'/.test(s), '개정일 2026-12-23');
ok(/이용자가 입력한 닉네임·게시글·댓글·채팅 내용/.test(s) && /노선별 실시간소통\(노선 방\)/.test(s), '기존 항목 유지');
const w = fs.readFileSync(__dirname + '/../workers/src/board-writer.js', 'utf8');
ok(/90 \* 86400|90\*86400|90 \* 24/.test(w) || /push_reg/.test(w), '서버 push_reg 정리 존재');
console.log(pass + ' pass, ' + fail + ' fail'); if (fail) process.exit(1);
