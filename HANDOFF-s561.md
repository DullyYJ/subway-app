## s561 (2026-12-24) — 길동무 친구: 칩 숨김 · 실시간소통을 돌아다니는 친구 · 친구마다 대화 화면 테마
- YJ: "커뮤니티탭에 길동무 친구 탭을 지워줘(숨김). 실시간 소통 화면에서 내가 고른 길동무 친구가 화면을 돌아다니게 해줘. 길동무친구를 누르면 길동무친구 대화 화면이 나오는 거야. 길동무 친구대화 화면은 친구에 따라 테마를 다르게 해줘(친구의 특성에 맞게 귀엽게)".
- 엔진 cchips.js: CCHIPS_FR_SHOW = false — [길동무 친구] 칩을 넣지 않는다(서버만, 모든 앱).
- 앱 FriendWalker(새 View): 실시간소통이 앞에 있을 때(키보드 · 화면 설명 · 가족 화면 · 시트 중엔 쉼) 고른 친구(fr_cur · 없으면 날마다)의 걷기 시트 16칸으로 입력줄 위 띠를 왕복 · 끝에서 자세 시트 첫 칸으로 쉼. 캐릭터만 터치를 받고 누르면 FriendActivity. ShellActivity.friendWalkerSync(1.5초 walkerTick · showTab · onPause 멈춤).
- 앱 FriendActivity: FriendCore.THEME(바탕 · 말풍선 · 강조 · 무늬색) + DECO(daisy · bubble · paw · pebble · leaf · star · heart · cloud) 를 DecoBg 로 옅게 흩뿌림(decoSpots 늘 같은 자리). 어두운 화면이면 바탕만 어둡게. 친구를 바꾸면 바로 테마가 바뀐다.
