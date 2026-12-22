# s548 (2026-12-22, YJ) — 차량 이동(안내 중) · 권한 창은 쓸 때 · 화면 설명(지시선)

## 1. 안내 중 첫 버스 타기 전 [차량 이동] (앱, 커밋 37176fa · CI #1070)
- YJ: "특정 목적지까지 차량탑승이 사라졌어" — [차량 이동]은 원래 [경로 확정] 전에만 나왔다. 안내 중이어도 첫 버스 승차 대기(RideService.liveBoardJ==0 && liveBoardI==1)면 꾹 누르기 버스 창에 car:1.
- 경유지를 고를 때까지 안내는 그대로, 고르면 rideDropKeepRoute()(경로 · 도착지 유지) → startRide(). 시험: test/s548_car_riding.test.js, ride_start_engine s548 블록.

## 2. 권한 창은 그 기능을 쓸 때 (앱)
- YJ: "각 알람창을 각 기능을 이용할때 띄우는건 어때?" — setupNext()는 K_SETUPGO("setup_go")=1 일 때만. rideCommit 성공 때 1로 만들고 setupSoon() → 배터리 · 다른 앱 위 안내 차례.
- 위치: [위치 감지] · 출발지가 빈 채 [경로 탐색](R_NEED_BOTH → goAfterGps → startGps → gotGps 에서 goRoute). 알림: [경로 확정](startRide) 그대로.

## 3. 화면 설명 — 탭마다 처음 들어갈 때 실제 화면 위 지시선(돼지꼬리) (엔진 + 앱)
- YJ: "사용설명은 말풍선말고 실제 화면으로 해당 화면에 처음 진입할때 해당 화면에 대한 설명을 돼지꼬리로" + "길동무 친구들을 잡고 떨어뜨리면 애니메이션".
- 엔진 engine/tabs.js TABS_GUIDE → /screen/tabs 답의 guide{id,v,items[{s,t,hand}]} (rev 밖 · 옛 앱 무시). s = {v|p|a|k:'scene'}.
- 앱: ShellActivity.guideTake(loadTabs) · guideMaybe(showTab) · guideTry(칸 자리 = ScreenView.guideFind) → GuideView(어둡게 + 칸 뚫기 · 돼지꼬리 · 던지기 손짓 · "화면을 누르면 닫혀요"). 닫으면 guide_<탭>=1.
- 설정 '사용 설명 다시 보기'(engine/settings.js, 앱이 gd:1 을 보낼 때만) → gd.reset → guideReset().
- 엔진 버전 route-v2-2026-12-22s548. 시험: test/s548_guide.test.js.
