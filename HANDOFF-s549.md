# s549 (2026-12-22, YJ "추가 버그 및 개선사항 점검해줘" → "모두 진행해줘")

점검: Play 비정상 종료 · ANR 28일 0건, 리뷰 0건. 찾은 것과 고친 것:
1. (1071 회귀) 알림 권한을 첫 [경로 확정] 때만 물어, 그 전에 출퇴근 브리핑 · 남은 시간 알림 · 가족 알림을 켜면 안드로이드 13+에서 알림이 안 왔다
   → setupNext 가 K_SETUPGO 전이면 notifAskIfWanted()(CmCore.on · WlCore.items · kids.linked 중 하나면 한 번 묻기). closeSheet 끝에 setupSoon().
2. (1071) 화면 설명: 다른 탭으로 넘어가면 남았다 · 입력 중에도 떴다 · 뒤로가기로 안 닫혔다 → showTab 에서 close · kbEdit 면 안 띄움 · handleBack 맨 앞에서 close.
3. (서버) TAGO 고속버스(ExpBusInfo) 실패가 12/21 38 · 12/22 92(호출의 약 28%, 두 열쇠 모두) — 이유를 몰랐다
   → 워커 tagoFetchAny: 실패 이유 나누기(ld.<svc>.why.quota|key|nojson|nobody|exc|other) · 1분에 1건 bw_diag(k='ld.err', 열쇠 없음) ·
     하루 사용량 초과(LIMITED_NUMBER_OF_SERVICE_REQUESTS)면 그 열쇠를 자정(KST)까지 부르지 않는다(다른 실패는 예전처럼 5분 뒤로). 엔진 s549.
   → 하루 뒤 bw_diag · live_usage why 로 원인을 보고 다음 조치(캐시 · 미리 받기 줄이기 등).
4. (서버) 카카오 장소 오류 몰림(12/15 97 · 12/20 118)은 12/20 다른 세션이 gentle-lab 에서 한국 밖 · 잘못된 좌표를 걸러 고쳤다(12/21~22 오류 0, gl.kakao.skip 로 셈).
남은 후보: 지하철 GPS 통과 기록을 시각표 보정에 더 보수적으로(실기기 미검증).
시험: test/s549_fix.test.js · test/s549_tago_quota.test.js
