## s584 (2026-12-28) — 지하철은 무조건 시간표 기준 · 역을 누르면 출발 시각 고르기
- YJ(실기기): 06:07 검색 → 06:12 아라 06:23 … 06:19 아라 06:25(시각표는 06:18 · 06:28) · 06:47 실제 부평삼거리(정시)인데 앱은 06:49. "지하철은 무조건 시간표 기준 · 탑승 후 GPS 로 밀린 만큼만 뒤 역을 민다 · 역을 한 번 누르면 출발시간 변경(시간표) · 꾹 누르기는 유지".
- 원인: ① rhead 가 5분 뒤 기준을 '지금'으로 옮기고 처음 구한 대기를 그대로 더함 ② 그 값이 안내 계획(planMin)이 됨 ③ 대기 중엔 boardNext 로 맞다가 승차가 적히면 처음 계획으로 되돌아감 ④ '예상' 버스 재조회가 새 응답에 옛 탐색 시각을 씀(HomeCore.replaceRoute → replaceRouteSame) ⑤ 브리핑 도착 = 지금 + 소요시간.
- 엔진: 경로 응답 지하철 구간에 ttDeps(시각표 출발 초 목록) · ttRide/ttX(9호선) · ttSt(역마다 시각표 분으로 다시 맞춤, ntRetime). rhead `rheadTrkTimes` 가 유일한 시각 계산(타임라인 · 세부경로 · 브리핑 · 탑승 시작 · 고르기가 같이 쓴다) — 처음 탈 차가 떠나기 전엔 탐색 시각 고정, 떠나면 시각표의 다음 열차.
- 안내(ride-standby/ride-eta = RideStandbyJ/RideEtaJ): nodes.tt(시각표) · xm(환승 걸음 초) · lb(화면 글자 +1분: 계획은 도착 = 출발 35초 앞). 승차가 적히는 순간 rsBoardPin 이 탄 열차를 정하고 rsReplan 으로 계획을 옮긴다(passes.dep = 시각표 출발 — 승차역 시각은 늘 이 값). rsTtStill(4분 뒤에도 역 → 못 탐, 다음 열차) · rsTtFix(뒤 역 통과로 다른 열차 판정) · rsShowHold(1분 40초 안은 시각표 그대로 · 늦으면 위치 지연 30초 빼고 민다). 서울 실시간 답은 tb:1 요청이면 시각표 ms + 실제 lv.
- 역 누르기: 칸 tp(nd.time) → POST /ride/trainpick(카드 tpick) → 확정 전 r.dp[탭][구간]=ms, 안내 중 act 'pick:<노드>:<ms>'(rsPickTrain · st.nxt pk · st.nxq). 꾹 누르기(lp · lq)는 그대로. 앱은 r.tp=1 을 보낸다(옛 앱에는 tp · lb 를 안 준다).
- 시험: test/s584_subway_tt.test.js(하루 따라가기 + 자바 = JS), test/sim/s584_sub_day.js · s584_xfer_day.js.
