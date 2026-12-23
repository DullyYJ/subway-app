## s559 (2026-12-23) — 오늘의 투표: 처음 열 때만 · 하루 두 번 · 결과는 친구 브리핑 알림
- YJ: "오늘의 투표가 화면을 가려. 처음 커뮤를 열때만 보여줘. 투표는 하루2번 아침 6시-9시, 결과는 12시 알림으로 · 오후 5시-8시, 결과는 오후 10시. 투표하면 사라지고 결과만 그래프와 비율로 길동무 친구들이 브리핑 해주는 알람".
- YJ 가 "처음에는 800-1200명 랜덤으로 투표했다고 가정"도 요청했으나 지어낸 참여 인원은 넣지 않음(이용자 기만). 대신 실제 표가 30명(POLL_SHOW_N) 안 되면 인원은 감추고 비율만.
- board-writer: POLL_SLOTS · pollSlotAt · pollToday(날짜:am|pm, 아침은 퇴근 얘기 · 저녁은 출근 얘기를 피해 고름) · 시간 밖 투표는 409 closed · pollState 에 slot/open/closeAt/resultAt/pct/showN · GET /poll/result?id= (결과 시각 뒤, 진행 친구 브리핑 friend_cache 'pollbrief:<id>', 카드 재료).
- 엔진 chat.js: slot 있는 투표는 open 이고 안 골랐을 때만 카드(예전 자료는 예전처럼).
- 앱: pollFetch — 칸마다 커뮤니티 처음 열 때만 싣고 떠날 때(showTab · onPause) poll_seen 에 적음. 고르면 poll_mine_<id> · poll_any 저장, PollNotify.schedule(결과 시각) · 알림 권한 물음. PollNotify — /poll/result 받아 ShareArt.poll 그래프 + 브리핑 알림, 누르면 실시간소통 전체.
