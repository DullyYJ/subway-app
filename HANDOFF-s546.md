# s546 인수인계 — Play 공식 앱 내 평가 창 (2026-12-22)

(HANDOFF.md 는 1MB 가 넘어 웹 편집이 안 되고, 다른 세션이 s545 를 같은 날 올려 겹치지 않게 따로 둔다. 다음에 HANDOFF.md 를 손볼 때 아래를 그 끝에 붙이고 이 파일은 지워도 된다.)

## 2026-12-22 s546 — Play 공식 앱 내 평가 창(평점이 없어 스토어 노출 · 클릭이 약함)
- 배경: 12/22 Play 콘솔 — 설치 65건 중 46건이 Google Play 탐색 · 스토어 페이지 방문자의 약 50%가 설치(전환은 이미 높음) · 노출 1.16천 → 방문자 113(약 10%) · 스토어 페이지에 평점이 표시되지 않음 · 앱에 평가 요청 기능이 없었다.
- 추가만 함(기존 동작 그대로): `native/shell/ReviewAsk.java`(새 파일) — 안내가 '도착'으로 끝난 횟수 ≥ 3 · 첫 도착 2일 뒤 · 도착 뒤 24시간 안에 · 화면(ShellActivity)이 앞에 4초 있을 때 · 안내 중 아님 · 한 번. 평생 최대 2번, 사이 30일 이상. 보상 · 만족도 거르기 없음(Play 정책). 저장: SharedPreferences `gdm_review`(arr · first · pend · shown · shownAt).
- 연결(화면 코드 ShellActivity 는 건드리지 않음): `GdmApp.onCreate` → `ReviewAsk.attach(app)`(ActivityLifecycleCallbacks) · `RideService.finishRide` 의 `arrived` 일 때만 `ReviewAsk.onArrive(this)`. 의존성 `com.google.android.play:review:2.0.2`.
- 시험: `test/s546_review_ask.test.js` · `shell_native` 컴파일 목록에 `ReviewAsk.java` + 스텁(`test/java/maplibre-stubs/review/*` · `gms/OnCompleteListener` · `gms/Task` 에 addOnCompleteListener · isSuccessful · getResult).
- 주의: 실제 창이 뜨는지는 Google 한도가 정한다 — 안 뜨는 것은 오류가 아니다. 창이 뜨는 모양은 내부 테스트 트랙에서만 확인할 수 있다.
