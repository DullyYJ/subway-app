## s554 (2026-12-23) — 커뮤니티 답글 알림 · 투표 결과 그림 카드

YJ: "빠진것도 해줘" (s553 에서 빠진 두 가지)

### 답글 알림(FCM)
- 서버 board-writer: POST /push/reg { owner_key, ft, on? } → push_reg(oh = 글 주인 키 해시, ft, ts). on:0 이면 지움. IP 하루 30번.
  - 보내는 때: ① 내 게시글(posts.owner)에 다른 사람이 댓글(/comment, 내 댓글은 빼고) ② 길동무 친구가 이용자 글에 댓글(generateComments — 이용자 글엔 바로 보이게 ts 지연 없음)
    ③ 대화 한마디(/react, owner_key 실림)에 길동무 친구가 AI 로 답했을 때(k=bwc). 한 기기 한 시간 6번. 죽은 토큰 · 90일 지난 토큰 정리.
  - 서비스 계정은 워커 비밀값 FCM_SA(가족 서버와 같은 Firebase 프로젝트의 서비스 계정 JSON) — 넣기 전까지는 알림만 조용히 건너뛴다.
- 앱: 글 · 댓글 · 대화 · 출퇴근길 한 줄을 처음 남기면 KidsPush.bwStart(토큰 → /push/reg, 키는 bd_owner) + 알림 권한(notifWanted 에 bw.push).
  KidsPush 가 k=bw/bwc 를 받아 '커뮤니티 답글' 채널로 알림(게시판 · 대화를 보고 있으면 생략, ShellActivity.frontScreen). 누르면 bw_open → 커뮤니티 게시판 · 대화.
  ChatCore.sendBody · BoardCore.commentBody 는 owner_key 를 싣는 새 형태를 더했다(예전 형태 그대로).

### 투표 결과 그림 카드
- 엔진 chat.js: 투표 뒤 info.pcard { t, q, rows:[{s,p,on}], foot } — 앱 ShareArt.poll 이 그리기만(360 폭, 막대 · 내 선택 강조). [결과 공유하기] = 그림 + 글(info.pshare).

### 남은 일(YJ)
- board-writer 에 비밀값 FCM_SA 등록(가족 서버 kids-worker 의 FCM_SA 와 같은 값).
- 개인정보처리방침에 '커뮤니티 답글 알림용 기기 알림 토큰' 항목 추가(승인 후).
- 시험: test/s554_reply_push.test.js (23).
