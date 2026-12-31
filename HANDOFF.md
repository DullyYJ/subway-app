# HANDOFF (길동무 앱 + 엔진) — 작업 묶음이 끝날 때마다 이 파일 하나를 갱신한다


## 2026-11-08 길동무 키즈 → 길동무 패밀리 이름 변경 (부모 쪽 문구)
- 설정 > 약관 '8. 길동무 패밀리 연동'(엔진 `settings.js` + `route-v2-worker.ascii.js`)과 `KidsHub.java`(GD_SEED 는 키즈 엔진 `gdScreen('가족구성원')` 과 같은 글)·주석의 '자녀/키즈' 를 '가족구성원/패밀리' 로 바꿨다. 이름·패키지·딥링크(gildongmu-kids://)는 그대로. 워커 재배포 + 앱 새 빌드 필요(앱 안 문구는 KidsHub.java 시드).

## ★ 핵심 기술 규칙 (YJ 확정 · 2026-10-22 — 앞으로의 모든 개발 · 네이티브 이식에 항상 적용한다)
1. **100% 최신 네이티브 기술 원칙** — 레거시 방식 · 웹뷰 의존 구현을 배제한다. 안드로이드 최신 표준 네이티브 기술(비동기 분할 렌더링 · SWR 패턴 · 디바운싱 · FusedLocationProvider Fast-path 등)을 최우선으로 쓴다.
2. **메인 스레드 부하 제로 (0초 체감 속도)** — 대용량 데이터 파싱 · 지도 웜업 · 위치 감지 같은 무거운 일은 백그라운드(IO) 스레드에서 한다. 탭 전환 때 메인 스레드가 멈추는 렉을 원천 차단한다(디스크 · 통신 · 큰 해석은 주 스레드 금지 · 그릴 때 새 객체 금지 · 캐시 먼저 보이고 뒤에서 새로 받기).
3. **상용화 수준(100만 유저 목표)의 무결성** — 토스 · 네이버 같은 대형 플랫폼 수준의 즉각 반응성과 정확한 실시간 데이터 동기화를 보장한다. 디자인 · 기능 · 성능 모두 웹과 완벽히 일치하거나 더 뛰어나야 한다.
4. **탑승 확정 뒤 서버 요청 0 (100만 동시 접속 방어)** — 서버/엔진은 최초 탑승 판정(열차 가리기) 때만 부른다. 탑승 뒤 마커 전진 · GPS 영점은 이미 받은 시간표로 폰 안의 엔진(`RideLocal`)이 한다. 새 기능도 탑승 중에 서버를 부르지 않게 만든다(필요한 것은 탑승 전에 미리 받아 둔다). 자세한 것은 맨 아래 "s149".
### ★ 최신 네이티브 기술 스택 표준 (YJ 확정 · 2026-10-22 — 남은 웹 기능을 100% 네이티브로 옮기는 모든 작업에 최우선 적용)
1. **비동기 렌더링 · 백그라운드 데이터 분할** — 큰 목록은 Paging 3 방식(한 번에 한 쪽씩 받아 붙이기)과 직접 만든 비동기 해석기를 쓰고, 해석 · 디스크 · 통신은 전부 백그라운드 IO 스레드에서 한다(메인 스레드 부하 0). 목록 갱신은 DiffUtil 로 바뀐 칸만, 그림은 Canvas 부분 그리기(바뀐 영역만 무효화)로 해서 프레임 드랍을 원천 차단한다.
2. **통신 · 데이터 동기화** — SWR(Stale-While-Revalidate) 전면 적용: 캐시를 0.1초 안에 먼저 보여 주고 뒤에서 최신으로 바꾼다. 디바운싱 300ms + 쓰로틀링(검색어 입력 · 지도 이동 · 위치 버튼 연타는 불필요한 요청 차단). 비동기 데이터 흐름은 Coroutines/Flow(StateFlow)의 구조 — 이 앱은 100% 순수 자바이므로 같은 구조를 자바로 쓴다(Executor + 마지막 값 보관 + 구독자 알림, 값이 바뀔 때만 통지).
3. **고속 위치 · 지도** — FusedLocationProvider Fast-path 로 1초 안에 현재 정밀 위치를 비동기로 받는다(옛 위치 금지). 지도 · 노선 틀은 미리 데우기(Engine Warm-up)로 탭을 바꿀 때 0.1초 안에 반응한다.
4. **100만 유저 안정성** — Lifecycle-aware 구성요소로 화면이 바뀔 때 콜백 · 스레드 · 구독을 반드시 해제해 메모리 누수를 막는다. 실시간 계산은 Cloudflare Workers + Edge 캐시로 나누고, 탑승 확정 뒤에는 서버를 부르지 않는다(위 4번 규칙).
- 새 기능을 넣을 때마다 위 4항 중 걸리는 것을 점검하고, 어긋나면 고친 뒤에 끝났다고 한다.
- 기존 대원칙은 그대로: "앱은 그림만 그리고 모든 계산 · 문구 · 판단은 엔진이 한다." 옛 위치(last-known)는 쓰지 않는다. 시험(JVM · 소스 점검)과 CI 초록 확인 뒤에만 끝났다고 한다.

**마지막 갱신: 2026-10-22 s149(승차 확정 뒤 서버 요청 0 — 맨 아래 "s149") · s148(주변 정류장 1초 · 반경 300m 전부 — 맨 아래 "s148") · s147(경로 카드 안내 전 [경로 확정] 단추 — 맨 아래 "s147") · s146(경로 카드 버튼 줄 칸 — 맨 아래 "s146") · s145(하단 탭 위로 쓸어 탑승 시트 열기 — 맨 아래 "s145") · s144(탑승 버튼 보정 — 맨 아래 "s144") · s143(탑승 시트 — 맨 아래 "s143") · s142(긴 이름 흐르기 — 맨 아래 "s142") · s141(캐릭터 놀이터 — 맨 아래 "s141") · s140(역 팝업 끌기 — 맨 아래 "s140") · s139(역 팝업 노선 알약·숫자 동그라미 — 맨 아래 "s139") · s138(앱 크기 줄이기 — 맨 아래 "s138") · s137(타임라인 지나간 칸 흐림 · 지금 칸 강조 — 맨 아래 "s137") · s136(예상 경로 라벨 · 무지개 테두리 — 맨 아래 "s136") · s135(세부경로 줄 — 맨 아래 "s135") · s134(안내 카드 호스트) · s133(경로 탐색 로딩 캐릭터) · 그 앞 2026-10-19 (KST) — 맨 아래 "2026-10-19 엔진 s49 — 환승완료 규칙·12초 정차·:30 도착·버스 GPS(네비식)·영점 5초·위치감지 재탐색" · 그 앞 "2026-10-19 서버 구동 네이티브 화면 8호 — 홈 탭 경로 입력 카드(s48)" · 그 앞 "2026-10-19 엔진 s47 짧은 버스 한 구간 → 걷기" · 이전: "2026-10-18 (밤 10) 서버 구동 네이티브 화면 5·6·7호(게시판·실시간소통·하단 탭 막대)" · 이전: "2026-10-18 (밤 9) 서버 구동 네이티브 화면 4호(커뮤니티 > 뉴스)" · 이전: "2026-10-18 (밤 8) 서버 구동 네이티브 화면 3호(맛집)" · 이전: "2026-10-18 (밤 5) 서버 구동 네이티브 화면 1호(쇼핑)" · 이전: "2026-10-18 (밤) 엔진 s40·엔진 원본 백업·전 노선 점검·GPS 영점 보수화·혼잡도 카드 네이티브" · 이전: 맨 아래 "09:21 추가(캐릭터 잡기·문구 통일·엔진 s30)" · 이전: 맨 아래 "07:43 추가(한 화면 맞춤·엔진 s29)" · 이전: 맨 아래 "06:00 추가(장면 세로 확장·제목줄 문구, 엔진 s28)" · 이전: 맨 아래 "22:32~23:05 추가(혼잡도 장면·/scene s27)" · 이전: 맨 아래 "11:49 추가(캐릭터 시계 위젯)" 참고 · 이전 2026-10-14 "2026-10-14(5)" · 이전 갱신 2026-10-06** · 다음 Claude는 이 파일부터 읽고, 아래 "주의·원칙"을 지킨다. **작업 3·4(서구청→서해구청 표기, 번들 누락역 추가)는 [`HANDOFF-작업3-4-서해구청-누락역.md`](HANDOFF-작업3-4-서해구청-누락역.md)로 넘겼다.** **2026-10-06 세션의 최신 변경(엔진 인천2호선 수정 06a~d, 총시간/타임라인 정합 06e·06f, 라이브 스윕 시험, 앱 셀 수정, 시험·시뮬 하네스, 작업 방법·남은 일)은 [`HANDOFF-2026-10-06.md`](HANDOFF-2026-10-06.md)에 있다 — 함께 읽을 것. 원칙: 모든 결정은 엔진이, 앱은 그리기만.**

## 0. 현재 상태 한눈에
| 대상 | 버전·커밋 | 상태 |
|---|---|---|
| 앱 `DullyYJ/subway-app` main | 마지막 앱 동작 변경 `fc0a74a`(자동 확정 오탐 방지·승강장 늦은 열차 4분 유예). 그 앞 `fd48d76`이 경로 미확정 시 탑승 감지 자동 확정·카카오 장소 ID 직링크·네이버 좌표 검색, 그 앞 `df32cdb`가 분 표시 통일·승차/대기 합 보정·'분 남음'·주황 배지·역 사이 지연 반영, 그 앞 `43e816b`가 재탐색 차단·PF 단일 위치원·복합 승차판정·가속도계 삭제. 그 뒤는 시험 파일과 이 문서뿐 | Build APK #759(`df32cdb`) 성공, `fd48d76` #762, `fc0a74a` #765 성공. **실기기 검증은 아직 안 함(다음 승차에서)** |
| 엔진 `DullyYJ/route-v2` main | `ENGINE_VERSION = route-v2-2026-10-06f` (06e·06f 총시간/타임라인 정합 + 라이브 스윕 시험 `test/live_sweep.js` — `HANDOFF-2026-10-06.md` 2-1·3-1b; 인천2호선 중간역 누락 수정 06a~d; 그 앞은 05g 버스 실측 `예상` 줄이기 — 3-1번) | main push 시 Cloudflare Workers Builds 자동 배포. 지연 추정은 `EST_ENABLED` 꺼짐 |
| board-writer (`route-v2/board-writer/index.js`, main) | 신버전(호선 방 `line` 저장·`/talks` 모으기·호선별 AI 글) | **대시보드에 배포됨** — Cowork 클로드 확인: `/talks` 항목에 `line` 필드·`L숫자` id, `/lroom?line=…` 정상, 경춘선·GTX-A는 빈 방으로 열림 |
| 중계 gentle-lab (`subway-app/worker/index.js`) | 강화 코드(재시도·키 정리·진단) + **한국 IP 중계 수신부(`/relay/wanted`·`/relay/push`, 4-1번)** | 강화 코드까지는 **대시보드에 붙여 넣어 배포됨**(YJ가 Deploy). **수신부도 배포됨**(`RELAY_TOKEN` 등록·Deploy 완료, 응답 헤더 `x-seoul-cache: RELAY` 확인 — 3-1번). `SEOUL_DEBUG` 변수는 진단 후 YJ가 삭제. 배치(Placement)는 AWS ap-northeast-2로 바꿨으나 swopenapi 차단에는 효과 없음 |

## 1. 저장소·배포 방법
| 저장소 | 역할 | 배포 |
|---|---|---|
| `DullyYJ/subway-app` | 앱. 화면 `www/index.html`, 방침 `www/privacy.html`, 중계 `worker/index.js`, 시험 `test/`·`worker/test/` | Actions `Build APK`(build-apk.yml): **main push 때만 자동**, 다른 브랜치는 수동 실행. 결과 아티팩트 `subway-app-debug`. 중계(gentle-lab)는 자동 배포 꺼짐 → **대시보드 Deploy**(코드 붙여넣기) |
| `DullyYJ/route-v2` | 경로 엔진 `route-v2-worker.js` + 게시판/실시간소통 서버 `board-writer/index.js`(별도 워커) + 시험 `test/` | 엔진은 main push → Workers Builds 자동 배포. board-writer는 병합만으로 배포 안 됨 → **대시보드에 파일 전체 붙여넣기** |

- 서버 주소: 엔진 `route-v2.phg0643.workers.dev`, 게시판 `board-writer.phg0643.workers.dev`, 중계 `gentle-lab-7e47subway-api.phg0643.workers.dev`
- 작업 방식: YJ가 두 저장소 main 직접 push와 대시보드 배포를 허용했다. 단 **병합·Deploy·프로덕션 설정 클릭은 YJ가 직접 누른다**(자동 승인 분류기가 Cowork의 그런 클릭을 막은 적이 있다).
- 브랜치: route-v2의 옛 `claude/jolly-darwin-dtzab9`는 삭제됨. **subway-app의 같은 이름 브랜치는 미완성 커밋 `ac3e4ff`('설정에서 이용 노선 직접 고르기') 등이 있다 — YJ 지시가 있을 때까지 삭제하지 말 것.** 그 커밋은 하단 호선 탭 개편으로 대체돼 폐기 대상이고, 그 브랜치의 HANDOFF.md는 옛 사본이다.

## 2. 구조 요약 (이어받는 사람용)
**위치·승차 판정 (2026-10-04 저녁 개편, `www/index.html` 끝부분 `PosFusion` 주변 46500~46900줄 + 7500~7900·11300~11900·13400~14700줄)**
- **위치의 단일 출처는 PF(PosFusion, 은닉 마르코프 필터)다.** 마커·오버레이(한 정거장 앞)·혼잡도 카드·알림·도착 예상은 모두 `_gpsMaxIdx`(=PF가 채택한 '마지막으로 도착한 역')를 읽는다. 시각표는 역 사이 보간에만 쓰며 증거보다 앞서 나가지 못한다. 채택 로직: `_pfTrusted`(신뢰 조건) → `_pfPosOverride`(역↔역 사이 비율, 최대 0.85, 정차 중이면 역 위에 고정) → `_pfAdopt`(역 전진 채택, 히스테리시스로 아현↔충정로 같은 깜빡임 억제) → `_pfApplyLive`. PF 상수 `_PF_HM_ON=0.28, _PF_HM_MEAN=0.30, _PF_COH=0.7, _PF_SHAKE=1.8`(46512줄). PF 의 동작(Capacitor Motion `_pfM*` 가속 파이프라인)은 그대로이고, 아래 3번에서 지운 옛 `_accel`과는 별개다.
- **승차 증거 모듈(`_ev`, `_rideEv()`, `_evSample`, `_evSpan`, `_evNearNode`, `_missProof`)**: GPS 이동(150초 창에서 350m·4.5m/s 이상=2점, 200m·3.5m/s=1점) + 기지국 변화(180초 안 2회=1점, 3회=1.5점) + PF 주행 확률(≥0.7)을 **함께** 본다. 한 번 확인되면 20분 유지(지하 신호 약화로 풀리지 않게). `_missProof()`는 '정말 못 탔다'의 증명(최근 2분간 GPS가 역 근처에서 거의 안 움직였고 기지국도 안 바뀌었고 PF도 주행 아님)일 때만 true — **시각만으로는 놓침 판정 불가**.
- **재탐색 차단**: 탑승 증거가 있으면 `_etaResearchIfStale`·시각 기반 '열차 놓침' 3곳(14347·14635·14681줄 근처)·앱 복귀(`_onForegroundResume`)가 재탐색하지 않는다(복귀 시에는 토스트만). 원인(2026-10-04 열차 시험): GPS 가 재획득될 때마다·몇 분마다 '방금 지난 역에서 다음 열차를 탄다'로 재탐색해 시각표 기준점(`_routeBaseMs/_trackSig`)과 PF 가 리셋됐다.
- **대기 중 승차(`_htlBoardWatch`)**: 기존(승차역 이탈/출발시각 경과+위치 없음/셀 2회 변화) 외에 **증거 분기** 추가 — 이미 승강장에 있다가 일찍 탄 열차도 GPS·기지국·PF 증거로 확정(로그 `승차확정`). 승차역 근처가 아니면 확정 안 함(근접 가드 `_evNearNode`).
- **환승**: `_xferHoldIdx/_xferDeparted`(GPS+기지국+시각)로 '환승 후 다음 열차를 실제로 탔는지'를 확인한다. 환승 승차 전에는 셀 변화·드리프트 전진이 막힌다(13437줄 등). 사용자가 앱이 제안한 열차를 못 탈 수 있다는 전제.
- **지연·도착은 증거 기반**: 실제 통과 시각 `_nodePassMs[idx]`(PF 채택 때 기록)를 닻으로 이후 시각표를 같은 만큼 민다(11700~11900줄). 도착(하차) 확정은 시각이 아니라 위치 증거.
- **총 소요 분 통일(`df32cdb`)**: 카드 숫자·`전체 N분 · 승차 · 대기 · 도보·환승` 줄·AI 승무원 예상시간이 모두 **화면 타임라인의 총 소요**(`_renderHtlTrack`이 `window._htlTlTotalMin = (끝 시각 − 탐색 기준시각)/60000` 으로 기록, 엔진 `totalTime`과 15분 넘게 다르면 엔진 값 유지)를 따른다. 원인: 엔진 총합은 앱이 얹는 지하철 시각표 대기(`_ttShiftMs`)·구간 사이 틈을 몰라 카드 69분 / 분리 합 65분 / 타임라인 72분처럼 따로 놀았다. `_routeTimeSplit`은 구간 합이 총 소요보다 작으면(15분 이내) 모자란 만큼을 **대기**에 더한다. 이동 중에는 헤더 단위가 `분 남음`으로 바뀐다(`transitResultMinUnit`, `_updateRouteRemaining`) — 분리 줄은 '처음 계획 전체'라 `전체 N분`을 앞에 붙여 구별.
- **역 사이 지연 반영(`_pfOverdueShift`, `_pfTick` 끝에서 호출)**: 탑승 증거가 있고 PF가 채택한 역(`_pf.A.td`) 다음 역의 예정 시각 + 60초가 지났는데 PF가 그 역 이후라고 보지 않으면(`_pfBest.td < 다음 역` 또는 확신 50% 미만), 다음 역을 '지금 + 30초'로 미루고 그 뒤 시각을 같은 만큼(최대 15분) 민다. 20초에 한 번만, **앞당기지는 않는다**(당김은 PF 채택 때 `_recalcArrivalsFrom`/`_htlSanityCheck`). 로그 태그 `지연반영`. 이로써 늦는 열차에서 남은 시간이 0분에 굳지 않는다.
- 주황 대기 배지(`.htl-wait-badge`): 역 이름 줄(30px)과 겹치던 것을 노선 줄(18px) 높이 안(`top:-18px; height:12px`)에 들어가게 줄였다. 시험이 이름 줄과 안 겹치고 카드 안에 있음을 확인한다. 실기기 확인 필요.
- 표시 수정: 시각 `13:60` 오류(분 올림) 수정, 혼잡도 카드 라벨이 지하철에서 `버스`로 남던 것(`updateCong`에서 라벨 리셋), 환승 이동 `도보 0m` → `환승 이동`, 알림 ETA는 알림 노드의 `arrTime`에서 계산, 탑승 중 주황 대기 배지 숨김.
- 로그 태그(`_ovlDiag`/`_evLog`): `승차판단`(탑승 증거 확인·초기화·미탑승 증명 정지), `승차확정`(대기 모드에서 확정, 근거와 출발 경과), `PF채택`(역 전진 때 PF 위치·신뢰도·지연). 기록 모드 로그에서 이 세 줄로 이번 개편의 동작을 대조한다.
- 맛집 탭: 카카오/네이버 버튼은 길찾기가 아니라 **가게 상세·리뷰**를 연다(`_placeInfo`: 앱 `nmap://search`·`kakaomap://search` → 웹 `map.naver.com/p/search/…`·`map.kakao.com/link/search/…` 폴백). 길찾기는 `_navBtnsHtml`로 별도 버튼(`네이버 길찾기`·`카카오 길찾기`)으로 남겼다. **카카오**는 `_placeKakaoId(name,lat,lng)`가 `_kakaoLocal('search/keyword.json')`(반경 500m·거리순)으로 같은 이름(정규화 후 일치·포함) 가게를 찾아 ID 를 얻으면 `kakaomap://place?id=ID`/`https://place.map.kakao.com/ID`로 가게 페이지를 바로 연다(4초 제한, 캐시, 실패·`_kakaoDead`면 검색으로 폴백). **네이버**는 장소 ID 를 얻을 방법이 없어 검색으로 열되 좌표 편향(`nmap://search…&lat&lng&zoom=17`, 웹 `?c=17.00,lng,lat,…`)을 줘 같은 이름의 다른 지점이 앞에 오지 않게 했다 — 네이버 직링크는 불가(한계).
- **경로 미확정 자동 확정(`_autoLockOnRide`, 46924줄 근처)**: '경로 확정'을 안 누르면 `_routeLocked`가 false 라 추적·PF·시각 보정이 모두 꺼졌다. `_pfTick`의 미확정 분기가 이 함수를 부른다. 조건: 미확정·지하철 경로(노선도 미리보기·예상 모드 아님)·`_lastHtlNodes` 있음, 지금 실제 이동 증거(`_rideEv().now`), 승차역 400m 안을 지났음(`_evNearNode`), 승차 예정 −15분~+25분 안, 마지막 시도 60초 뒤. 만족하면 `_routeLocked=true`, `_lockedRouteType=_pendingRouteType||'fast'`, 버튼 문구 '탑승 감지로 확정됨', 토스트, `_beginJourneyTracking()`, `_pipArmNow()`, 로그 `자동확정`. 서 있거나 승차역에서 멀면 확정하지 않는다. **2026-10-04 보강(`fc0a74a`)**: ① `_evTowardNext(bi)` — 승차역 근처 점에서 다음 역 쪽으로 150m 이상 가까워졌을 때만 확정(반대 방향·다른 길이면 안 함). ② `_autoLockVerify`(`_pfTick` 확정 분기에서 호출) — 확정 뒤 5분(아직 이동 중이면 10분) 안에 `_htlBoarded` 또는 `_gpsMaxIdx>승차역`이 안 보이면 오탐으로 보고 `_routeLocked=false`·버튼 문구·`S.boarded` 복원·토스트·로그 `자동확정 취소`(5분간 재확정 금지). 사용자가 직접 확정하면(`confirmSelectedRoute/confirmCurrentRoute`가 `_autoLockInfo=null`) 검증·취소 대상이 아니다.
- **승강장에서 늦은 열차 기다리기(`fc0a74a`)**: 승차역 300m 안·미승차(`_platformWaiting`)면 예정 출발 후 4분(`_PLAT_GRACE_MIN`)까지는 '놓쳤다'(재동기화·재탐색 3곳 + `_etaResearchIfStale`)로 보지 않고(`_platGrace`) `_platformLateShift`가 승차역·이후 시각을 20초 간격으로 '지금+30초'로 민다(로그 `지연반영 승강장 대기 중`). 유예(원래 예정 기준 4분)가 지나도 안 타면 기존대로 정지 증명(`_missProof`)이 있을 때 놓침 처리. 원래 예정 시각은 `_platDep0`에 보관.
- 승차 판정 일부(`detectBoardingState`의 GPS·기지국·시각표 근거, 수동 탑승 버튼 경로)와 `_startTimetableAdvance`·`_doTimetableAdvance`(지연 측정)는 그대로다.

**커뮤니티 > 실시간소통**
- 상단 칩 4개(실시간소통·게시판·뉴스·설정), 스와이프 순서 그대로. 맨 아래 줄 = `전체` + **모든 호선 칩**(`_LR_KNOWN` 18개: 1~9호선, 신분당·수인분당·경의중앙·공항철도·경춘선·GTX-A·인천1·2호선·김포골드라인) 가로 스크롤. **내가 탄 노선(`my_lines`, 경로 안내 시작 때 `startTracking()`→`_myLinesRecord()`가 기록, 많이 탄 순)은 앞쪽에 `📍`+굵은 테두리.** 안내문구 `📍 내가 탄 노선은 앞에 표시돼요`(탄 노선 없을 때만).
- 호선 방: 읽기 `GET /lroom?line=<호선>&since=<ts>`(6초마다), 쓰기 `POST /react {nick,text,line}`(AI 반응이 그 방에 달림), 제보 `POST /lroom`, 신고 `POST /lreport`, 경보 `GET /lalerts`. **`/talks`는 `line` 파라미터를 읽지 않는 "전체 모아보기"**(앱은 `?since=&limit=`만 쓴다). 전체 방에서만 닉네임 앞 `(N호선)`. 전체에서 쓴 글은 가장 많이 탄 노선 방으로 전송.
- 빈 방: `아직 {호선} 방에 글이 없어요. 첫 글을 남겨보세요!`, 로딩 `불러오는 중…`, 실패 `연결이 불안정해요…`. 공식 공지 줄(`_lrRenderOfficial`)·지연/혼잡 제보·신고는 호선 방 안에 그대로.
- 서버: board-writer가 20분마다 호선별 AI 대화를 만든다(`generateLineTalks`, 노선 비중 `LR_AI_ROOMS` 2호선 10 … 인천2호선 1, 지연·혼잡 제보는 만들지 않음, AI 글 2일 뒤 삭제). `/react`의 AI 반응은 IP당 시간당 12회 제한(넘으면 429이지만 글은 `stored:true`로 저장).

**공식 공지** — 엔진 `/line-notices`(서울교통공사 공지 API 1~8호선). 앱 `_lrRenderOfficial`: 공지 있음=`🚇 서울교통공사 공지 …`, 1~8호선 공지 없음=`✅ N호선 정상 운행 중입니다 (방금 확인)`, 경의중앙선·공항철도=`환승역 관련 공지만 가끔 올라와요`, 그 밖의 노선=`공식 공지 연동 전이에요`. 공지가 해제되면(엔진 `NTCE_RESOLVED_RE`) 자동으로 '정상 운행' 문구로 바뀐다. 공지 API 과거 300건 실측: 1~8호선이 거의 전부, 그 외 경의중앙선 4건·공항철도 3건뿐.

**지연 추정(도착 간격 기반) — 현재 중단 (YJ 결정)** — 상세는 4번.

## 3. 이번 세션(2026-10-04)에 한 일
**저녁: 열차 시험(계양 12:52 → 잠실 14:01, 69분) 문제 일괄 수정 — Cowork 클로드가 직접 수정·push**
- 앱 `7a63fc1`(줄바꿈이 CRLF 로 들어가 폐기) → **`43e816b`**(LF 로 재커밋, 실제 반영본). 위 2번 구조 전부가 이 커밋. 가속도계(`_accel`·`_startAccel`·`_accelState`·`'진동 보조'` 문구·설정의 측정 카드·`_bgDiag` 줄)를 **전부 삭제**했다. 실측(열차 운행 98회 샘플, stddev 최소 0.06/중앙 0.16/90% 0.17/최대 0.38)이 임계 `TRAIN_THRESH 1.8` 보다 한참 낮았고 걷기보다 작아 구분 불가였다. 가속도 쪽 신호는 PF 의 `_pfM*`(정차/주행 확률)만 남는다.
- 시험: `test/ride_evidence.ui.test.js`(처음 19건, 이후 24건, 30건, 현재 35건)를 추가하고 `test/accel_auxiliary.ui.test.js`는 삭제(이력에 있음). 시나리오: 승차역에서 3분 서 있어도 승차증거 없음·정지 증명, 역방향(경도 감소) 17:10 마커가 역을 지나치지 않음, **23역·188초 간격 69분 시나리오에서 재탐색 0회·남은 시간 0~2분**, 그려 둔 지 1시간이 지난 경로도 `_etaResearchIfStale` 가 탑승 중엔 재탐색 안 함, 앱 복귀 재탐색 없음, 맛집/네이버 버튼, `13:60` 잔존 여부, 가속도 코드 삭제 확인.
- 코드 검토에서 나온 논리 오류는 모두 고쳤다(증거 캐시의 시각 역행 등). 검토가 지적했으나 **안 고친 것**은 6번 목록.
- **커밋 방법(이 환경 제약)**: 6.7MB 파일은 GitHub 편집기가 안 열린다. 내장 브라우저(GitHub 로그인된 DullyYJ)에서 `POST /DullyYJ/subway-app/tree-save/main/<경로>`(필드: message, placeholder_message, description, commit-choice=direct, target_branch=main, quick_pull, guidance_task, commit=현재 head oid, same_repo=1, pr, content_changed, filename, new_filename, value, authenticity_token; 헤더 accept json·github-verified-fetch true·x-fetch-nonce·x-requested-with)로 저장한다. 토큰·oid 는 편집 페이지 `script[data-target="react-app.embeddedData"]`. 새 파일은 `/create/main/<폴더>`(파일명에 폴더를 넣으면 최상위로 올라간다 — 폴더 경로로 POST 하고 이름만 넣을 것, 잘못 올리면 `new_filename`으로 이동 가능), 삭제는 `DELETE` 로 `blob/main/<경로>`. **함정: Chrome FormData 멀티파트가 값의 LF 를 CRLF 로 바꾼다 → LF 파일은 `Blob`으로 멀티파트 본문을 직접 만들고(파트 사이만 `\r\n`) content-type 헤더에 boundary 를 지정.** 올린 뒤 `raw/main/…` 를 sha256 으로 대조한다.
- 장기 시험 실행: `nohup node test/ride_evidence.ui.test.js <html 경로> &`(약 4분, 포그라운드로는 시간 초과).

**2026-10-05 추가 (Cowork 클로드)**
- 맛집 카드(`_foodShowMap`) 하단의 네이버·카카오 길찾기 버튼 제거(리뷰·정보 버튼만 유지, YJ 요청 — 리뷰 화면에서 길찾기 가능). 정류장 지도(`_busShowMap`)의 길찾기 버튼과 `_navBtnsHtml` 함수는 그대로. 앱 `a5d6e61`(Build #788 성공).
- 서울 버스 실시간 도착: route-v2 엔진 05k(`7879aa6`, 05j `15d80ed`에서 한도 휴식 20분→5분) — `fetchSeoulArrivals`(서울시 버스도착정보 `ws.bus.go.kr/api/rest/arrive/getLowArrInfoByStId`, 같은 공공데이터포털 키, traTime 초). SEL+9자리 정류장만 조회(서울 stId 는 형제 id 규칙 적용 금지). 한도 응답이면 키2, 둘 다면 5분 휴식, 끄기: 환경변수 `SEOUL_BUS_LIVE=0`. 시험 `route-v2/test/seoul_live.test.js` 9건. 임시 진단 `/seoul-bus-test` 는 삭제함. 실측: 시청→강남 경로에서 `liveStat.via=seoul`, 472번 `waitLive`, `liveMissing 0`. 남은 것: 경기 버스(GGB, 경기버스정보 API 15080346 승인·시험 필요), 서울 하루 1만건 한도(사용자 늘면 키2·휴식 로직이 흡수, 초과 시 '예상' 유지).

- 경기 버스 실시간 도착: route-v2 엔진 05l~05n(`250f59a`·`0ed39e1`·`b72a9e2`) — 경기도_버스도착정보 v2(`apis.data.go.kr/6410000/busarrivalservice/v2/getBusArrivalListv2`, 같은 공공데이터포털 키 승인됨, v1 `getBusArrivalList` 는 폐기). GGB+9자리 정류장을 `stationId`로 조회, 응답 `busArrivalList[]`의 `routeName`·`predictTime1/2`(분 단위 — 초×60으로 환산, 최대 1분 오차)·`flag`(STOP 이면 제외). `tagoFetch(env, qs, baseUrl, parseFn, hedgeMs)` 의 길 경쟁(직접 vs 바인딩, 경기는 300ms 뒤 바인딩 추가)을 재사용, 실패하면 기존 TAGO 경로로 한 번 더. 경기 정류장은 형제 id 호출 안 함(호출 상한 30 소진 방지). 끄기: `GBIS_BUS_LIVE=0`. 시험 `test/gbis_live.test.js` 8건. 실측: 수원 경로에서 `via=gbis-env-key`, 92번 `waitLive`, `liveMissing 0`. **남은 문제**: Cloudflare→apis.data.go.kr 직접 호출이 간헐적으로 막혀(차단기 `live-breaker`) 일부 요청은 경기·TAGO 모두 '예상'(앱이 12·16·20초 뒤 재조회). 근본 해결은 NCP 중계 확대 검토.
- **엔진 커밋 주의**: `raw.githubusercontent.com/.../main/...` 는 최대 5분 캐시라 방금 커밋한 내용이 안 보일 수 있다 — 수정 기반 파일은 `commits/main/<파일>` 페이지의 최신 oid 로 `raw/<oid>/<파일>` 을 받을 것(캐시본을 기반으로 올리면 직전 커밋이 덮인다. 05k 가 그렇게 덮여 05l 에서 복구함).
- **웹 커밋 줄바꿈 주의**: 깃허브 편집 화면으로 올릴 때 `FormData` 로 보내면 모든 줄바꿈이 CRLF 로 바뀌어 커밋된다(2026-10-05 `www/index.html` 에서 발생 → `90b3f33` 로 복구). 직접 만든 multipart 를 `Blob` 으로 보내되 **`content-type: multipart/form-data; boundary=...` 를 헤더에 직접 지정**할 것(Blob 의 type 만 믿으면 500). 올린 뒤에는 `raw/<oid>/<파일>` 의 sha256 과 `\r` 개수를 확인한다.
- 실시간소통 호선 칩 좌우 스와이프(앱 `1c25b5c`→`90b3f33`, YJ 요청): `_commSwipeStep` 이 실시간소통에서는 칩 순서(`_chatItems()` = 전체 → 내가 탄 노선 → 나머지 호선)로 먼저 이웃 칩을 고르고, 마지막 호선에서 왼쪽으로 밀면 종전처럼 게시판으로 넘어간다. 전체에서 오른쪽은 그대로 멈춘다. 칩 바·입력창·가로 스크롤 영역에서 시작한 스와이프는 기존 `_swipeBlocked` 규칙대로 무시. 시험은 `test/chat_line_tabs.ui.test.js`(24건).
- 엔진 05o(공유 캐시): 같은 정류장 도착정보를 25초 안에 다시 물으면 Cache API 의 직전 성공값을 그대로 쓴다(`LIVE_SHARE_MS=25000`, 끄려면 0). 호출 수·한도를 아끼고 응답이 4.3초→0.6~1.4초로 줄었다. 4분 보관값(`LIVE_STALE_MS`)은 실패 시 대체용으로 그대로.
- 엔진 05p: 서울 한도 휴식(5분) 중인 서울 구간은 `liveMissing` 에서 뺀다(앱이 12·16·20초 재조회를 해도 같은 답이라 헛호출). 05q: 외부 도착정보 API 하루 호출량 계측 — `GET /live-usage?days=N` (항목: `seoul.call/.err/.quota`, `gbis.<경로>(.err)`, `tago.<경로>(.err)`, `share.hit`). 메모리 카운터를 60초마다 D1 `live_usage` 표에 합산. 05r: 표 이름을 `api_usage` 에서 `live_usage` 로 변경(`api_usage` 는 같은 D1 에 다른 구조로 이미 있어 쓰기가 조용히 실패했음). 한도 임박(서울 하루 1만건)을 미리 보려는 내부 진단용이며 사용자 화면과 무관.
- 서울 버스 `busType`(일반/저상) 확인: API 가 노선 전체를 돌려주고(저상 전용 아님) 문제 없음. 연결 예열(cron 으로 data.go.kr 연결을 미리 여는 안)은 isolate 마다 연결이 따로라 효과가 불확실해 하지 않기로 함. NCP 중계 확장(경기 직접 호출 간헐 지연 대응)은 YJ 결정으로 **사용자가 늘면** 진행.

**Code 클로드 (이 저장소 커밋)**
- subway-app `2c883e0` — (저녁에 삭제됨, 기록용) **가속도계를 승차 확정 지표에서 보조 지표로**. `www/index.html`: `detectBoardingState` 확정 규칙 변경·문구 변경, `_accelStats()`(읽기 전용 요약)·직접 측정 도구 추가, 설정에 `📳 가속도계 측정 (보조 지표)` 카드(측정 시작 90초 / 지금 상태 / 중지: 상태 train·walk·still·unknown, stddev, 평균, 샘플 수·Hz, 임계값, 마지막 승차 판정 근거, 끝나면 상태 비율·stddev 최소/중앙/90%/최대 요약). `_bgDiag`에도 같은 줄 추가. 시험 `test/accel_auxiliary.ui.test.js` 20건. **수집(`_onDeviceMotion`)·상태 판정(`_accelState`)·임계값·로그·시각표 타이머·`_doTimetableAdvance`·`_htlBoardWatch`·기지국 전진은 한 줄도 바꾸지 않았다**(diff로 확인).
  - 시험 중 발견한 사고: 설정 화면의 **개발자용 진단 카드 3종(배터리 최적화 제외·백그라운드 추적 진단·버스 도착정보 진단)은 HTML 주석 안에 숨겨져 있다**(YJ 요청, 2026-09-29, `www/index.html` 19441~19510줄 근처). 그 안에 `<!-- -->`를 넣으면 HTML 주석은 중첩되지 않아 바깥 주석이 끊기고 숨긴 카드가 드러나며 `-->`가 글자로 보인다. 처음에 그렇게 넣었다가 시험이 잡아 **주석 밖으로 옮겼다**. 시험 `숨겨 둔 개발자용 진단 카드…는 계속 숨겨져 있다`가 이를 지킨다(고의로 사고를 재현해 실패함을 확인).
- subway-app `6b5d2fe`(Build #743 성공) — 하단 줄을 호선별 채팅방 탭으로 개편(2번 구조). 시험 `test/chat_line_tabs.ui.test.js` 21건. board-writer 변경 없음.
- route-v2 `26b58cc`(엔진 04bw) — 지연 추정 스위치 `EST_ENABLED`(기본 꺼짐), 시험 75건. 같은 날 앞서: `b66fe7d`(04bt)·`a4beb05`(04bu 기준선)·`4d922cb`(04bv 거절 시 10분 쉼)·`cd0b195`(시험).
- subway-app `2a594a9`·`2c26859` — 중계 `/seoul` 강화(본문 없는 4xx 재시도 std→plain→http, 빈 400 대신 JSON 오류+30초 쿨다운, `SEOUL_API_KEY` 따옴표·공백 제거)와 진단(`SEOUL_DEBUG=1`일 때만 `/seoul?…&debug=1`, 키 값은 어디에도 안 나옴). 시험 `worker/test/seoul_relay.test.js` 13건. **YJ가 대시보드에 붙여 넣어 배포함.**
- 공지 문구: `16abcfe`(경의중앙선·공항철도 '환승역 관련 공지만 가끔'), `60eb8d7`(1~8호선 `N호선 정상 운행 중입니다`, #735 성공), `04c2da3`(추정 표시 — 지금은 추정이 오지 않아 안 보임).
- route-v2#1(board-writer 노선별 실시간소통) 병합 `a504d1a`(YJ가 ready로 바꿔 병합). 병합 뒤 main 빌드 성공, 엔진 04bw 유지.

**Cowork 클로드가 한 일 (브라우저·대시보드 쪽)**
- gentle-lab 중계에 강화 코드를 대시보드로 붙여 넣어 배포(YJ가 Deploy 클릭). `SEOUL_DEBUG`는 진단 후 YJ가 삭제. 배치를 AWS ap-northeast-2로 바꿨으나 효과 없음.
- **서울 swopenapi가 Cloudflare 출구 IP를 거부**함을 진단: 한글 경로는 즉시 빈 400, ASCII 경로는 522(지연). 해결에는 **한국 IP 중계**가 필요. Oracle Cloud 무료 서버는 가입 화면의 홈 리전 목록에 한국이 없어 중단(일본·싱가포르는 리전 변경이 안 되고 서울 API의 해외 IP 허용 여부도 불명이라 선택 안 함). Cowork 작업 폴더에 중계 Node 초안(`relay.js`: `x-relay-token` 인증, `SEOUL_API_KEY` 환경변수, 허용 경로 정규식, 10초·15초 캐시, 키 마스킹)이 있으나 **저장소에는 올리지 않았다.**
- 호선별 채팅방(#743)의 서버 쪽 확인: 배포된 board-writer는 이미 신버전, `/lroom` 호선별 조회, 경춘선·GTX-A 빈 방 정상. (위 0번 표)
- route-v2 옛 브랜치 삭제(subway-app 쪽은 YJ 지시 대기).

## 3-1. 2026-10-05 세션 — NCP 중계 가동 · 버스 '예상' 줄이기
- **서울 실시간 지하철 중계 가동(노트북 대신 NCP 서버):** NCP Micro 서버 `seoul-relay`(Ubuntu 24.04, 서비스 `gildongmu-relay`, 경로 `/opt/subway-app`)가 `tools/seoul-relay/relay.js`로 서울 API를 한국 IP에서 받아 워커에 푸시한다. 워커 `/seoul`은 `x-seoul-cache: RELAY`로 답한다(첫 요청은 `503 relay pending`). 호출은 **05~24시에 하루 1,000건을 고르게** 분산한다. 조절값은 서버 `.env`의 `SERVICE_START_HOUR`·`SERVICE_END_HOUR`·`BURST_MAX`·`DAILY_BUDGET_PER_KEY`, 키는 `SEOUL_API_KEYS`(쉼표로 여러 개). 서버 갱신 순서: `cd /opt/subway-app && git pull && systemctl restart gildongmu-relay && node tools/seoul-relay/relay.js --check`. 추가 서울 키 2개(위치정보·시간표)는 **나중에** `.env`에 쉼표로 붙인다(워커 `SEOUL_API_KEY`와 겹치는지 먼저 확인). `EST_ENABLED`는 꺼둔 채(YJ 결정 대기).
- **NCP 비용:** Micro 1년 무료(2027년 10월 말까지). 공인 IP 월 약 4,032원은 크레딧(2027-01-31까지)이 덮는다. 무료가 끝나면 Micro 월 16,600원(공식 계산기, 디스크 50GB, VAT 별도). 서버를 멈춰도 과금된다. 서버·공인 IP 삭제는 YJ만 한다. 아웃바운드는 월 20GB까지 무료, 초과 GB당 100원.
- **버스 '예상' 줄이기(엔진 `05f`~`05g`):** Cloudflare→apis.data.go.kr(TAGO) 직접 호출이 간헐적으로 522(연결 시간초과, 20~40초)로 막힌다. NCP 한국 IP 중계를 버스에도 쓰는 안은 YJ가 **당분간 안 하기로** 했다(버스는 Cloudflare만). 대응: ① `tagoFetch` 길 경주 — 직접 호출이 `TAGO_HEDGE_MS`(800ms) 안에 안 끝나면 다른 길(바인딩 gentle-lab)만 추가로 부르고 먼저 성공한 답을 쓴다. 키2(`TAGO_KEY2`)는 **키1이 호출량 초과 같은 응답 오류를 낼 때만 순서대로** 쓴다(동시 사용 안 함, YJ 지시). 막힌 길이 판명되면 10분간 성공한 길을 앞에 둔다(`TAGO_PREF`). ② 동시 호출 상한 `LIVE_CONC`=6 ③ 직전 성공값 보관(Cache API, 4분 이내, 지난 시간만큼 보정, 요청당 호출 상한을 다 쓴 경우엔 쓰지 않음) ④ 차단기 `LIVE_BRK_MS`=8초 ⑤ 실측 총시간 `LIVE_BUDGET_MS`=3500, 호출당 `LIVE_TIMEOUT_MS`=1500. 측정(검단→서울 경로): 한 곳 이상 실제 반영된 비율 8회 중 7회(이전 2~5회). 막힘이 심한 순간엔 한 요청이 4~5초 걸린다.
- **05g — 10~20초 뒤 다시 조회:** 엔진 응답 `liveStat.liveMissing` = '조회를 시도했는데 못 받았거나 4분 전 보관값으로 메운 버스 구간 수'. 조회가 닿았는데 노선이 없는 구간, 서울(11)·경기(31xxx) 구간(TAGO 미지원)은 세지 않는다(다시 물어도 같은 답). 앱(Build APK #786~)은 `liveMissing > 0`이거나 실시간 반영본을 못 받은 빠른 응답이면, 화면이 열려 있는 동안 12·16·20초 뒤 **최대 3번** 같은 요청을 `baseMs`를 지금으로 바꿔 다시 보내고(화면 시간축 `_routeBaseMs`도 같이 옮김), 실제값이 더 많아진 응답이 오면 다시 그린다(`_estRetry`, 결과 카드로 스크롤하지 않음). 하지 않는 경우: 기준시각을 직접 고른 탐색, 새 탐색이 시작됨, 이미 탑승, 세부경로 모달이 열림·화면 숨김(잠시 뒤 재확인). 확정한 경로는 타기 전일 때만 같은 유형으로 다시 확정한다. 구엔진(`liveMissing` 없음)에서는 아무것도 하지 않는다. 시험: 노드 모의 6개 시나리오(개선 후 종료·변화 없음·기준시각 지정·구엔진 등)만 — **실기기 미확인.**
- **남은 '예상'의 구조적 원인:** (해결됨 — 서울·경기 버스도 05j~05n 에서 실시간 조회로 연동했다. 지금 '예상'이 남는 경우는 조회 실패·한도 휴식·노선 없음뿐이고, 앱이 12·16·20초 뒤 조용히 다시 조회한다.)
- **TAGO 한도:** 버스도착정보 운영계정 하루 500,000건(YJ 확인). 동시 세션 30개는 앱과 공유.
- 시험 파일: `route-v2/test/tago_hedge.test.js`(11), `live_stale.test.js`(8).

## 4. 지연 추정 중단 (YJ 결정) — 막힌 원인과 다시 켤 조건
- **결정:** 9호선 포함 지연 추정 전체 비활성. 엔진 환경변수 **`EST_ENABLED`가 `"1"`/`"true"`일 때만 켜지고 기본 꺼짐**. 꺼짐 상태: 서울 `realtimePosition`·KV 호출 0건, `/line-notices`에 추정 없음(저장돼 있던 상태도 안 내보냄), `/est-status`는 `enabled:false`와 5개 노선(9호선·신분당·공항철도·경의중앙·수인분당) 모두 `hold:"disabled"`, 앱은 아무것도 표시하지 않음. **1~8호선 공식 공지는 그대로 정상.**
- **막힌 원인:** 서울 지하철 서버(`swopenapi.seoul.go.kr`)가 **Cloudflare 출구 주소를 거부**한다. 코드·진단으로 키/헤더/스킴/Worker 일반 외부 호출 문제는 배제됐다(공개 `sample` 키·http·헤더 변경에도 동일, 같은 Worker의 `/tago`→apis.data.go.kr는 정상, 배치 변경 무효). 이 Code 환경은 서울 서버를 호출할 수 없어 직접 재현은 못 했고 YJ·Cowork의 진단에 따른다.
- **코드는 지우지 않았다.** 판정(같은 방향 인접 열차 간격 ≥ `min(2×배차간격, 배차간격+6분)` 연속 2회 → 의심, 정상 연속 2회 → 해제), 9호선 시간표 기준(`SUBWAY_BUNDLE.lines[*].tt`), 시간표 없는 4개 노선의 기준선(최근 관측 간격 중앙값: 표본 20개·30분 이상 쌓이기 전 보류, 지연 중 표본 제외), 보류 조건(첫차+30분 전·막차−60분 이후·23시 이후·막차 열차·자료 오래됨/부족), 하루 호출 상한 `EST_DAILY_CAP`(기본 400), 거절 시 10분 쉼, `/est-status` 진단이 모두 남아 있다. 진입점 `estimateNotices`·`estimateCached`·`estRefreshLine`·`/est-status`에 스위치 검사. 데이터는 엔진이 `env.BUSAPI`(gentle-lab `/seoul`, 키 `SEOUL_API_KEY`는 gentle-lab 시크릿)로 호출 — 엔진에 새 시크릿 없음, 앱은 직접 호출 금지.
- **다시 켤 조건 = 한국 IP 중계 확보.** 순서: ① 그 중계에서 swopenapi가 200으로 오는지 먼저 확인(Cowork의 `relay.js` 초안 참고) ② gentle-lab `/seoul`의 업스트림을 그 중계로 돌리는 수정(키는 중계/Worker 시크릿에만, 앱에 넣지 않음) ③ Deploy 후 `SEOUL_DEBUG=1`로 `debug=1`의 `hint`·`probes` 확인(끝나면 변수 삭제) ④ 엔진에 `EST_ENABLED=1` ⑤ `/est-status`에서 `enabled:true`, 9호선 `hold` 비고 시간표 없는 노선의 `baseline.samples`가 느는지 확인 ⑥ 며칠간 오탐(`lastMaxGapSec` vs `thresholdSec`)·호출량(`budget.usedToday`) 관찰. 다른 대안: 서울시에 Cloudflare 출구 허용 문의. 앱에서 직접 호출은 키가 앱에 들어가므로 권하지 않는다.
- **같은 중계를 쓰는 기존 기능도 영향:** 앱의 평소 도착정보(`realtimeStationArrival`)와 앱의 `realtimePosition` 기존 기능(RT 진단·구간 열차 위치 `_rtPosParam`)은 `/seoul` 중계를 지나므로 중계가 막힌 동안 실패하고 **시간표 폴백으로 동작**하는 것으로 보인다(확인 필요 — 6번).
- 운영 원칙: **앱은 표시 전용, 처리는 서버에서.** 기존 기능은 반드시 보존. 키·토큰 정리는 마지막.

## 4-1. 한국 IP 중계 — NCP 서버에서 가동 중 (아래 설계는 그대로, 실행 장소만 노트북→서버)
> 2026-10-05: 아래 "노트북"은 NCP 서버 `seoul-relay`로 대체돼 가동 중이다(3-1번). `.env`·`--check`·자동 시작은 서버에서 systemd(`gildongmu-relay`)로 한다.
- 구조: 노트북은 **밖으로만** 호출한다(사용자 요청을 직접 받지 않음). 앱 → `/seoul` → ① 메모리 ② 엣지 캐시 ③ **중계 값(D1 `relay_cache`)** ④ (중계가 죽었을 때만) 옛 직접 호출. 노트북 `tools/seoul-relay/relay.js`는 8초마다 `GET /relay/wanted`(앱이 최근 150초 안에 찾은 경로)를 받아 **없거나 오래된 경로만** 서울 API에서 받아 `POST /relay/push`로 올린다. 값이 신선하면 앱 수만 명이 같은 경로를 찾아도 서울 호출은 1번이다.
- 신선도: 도착정보 75초·위치 90초·기타 30분 이내만 사용. 노트북은 도착 25초·위치 30초 지난 것만 다시 받는다. 중계 소식(heartbeat)이 180초 넘게 없으면 '꺼짐'으로 보고 옛 동작(앱은 정적 시각표)으로 돌아간다. 중계가 살아 있는데 값이 아직 없으면 `503 relay pending`(Retry-After 5)을 주고 그 경로를 '찾는 목록'에 올리므로 **첫 요청은 실패하고 수 초 뒤부터 채워진다**.
- 워커: `RELAY_TOKEN`(16자 이상, 노트북 `.env`와 같은 값) 시크릿이 필요하다. 새 바인딩은 없다(기존 D1 `DB`). 표 3개(`relay_cache`·`relay_want`·`relay_state`)는 첫 호출 때 자동 생성, 24시간 지나면 정리. 한도·키 오류(`ERROR-*`·`INFO-100`)는 올리지 않는다(`INFO-200` 없음 응답은 허용).
- 노트북: 키별 하루 예산(기본 950)을 남은 운행시간에 고르게 쓰고(토큰 버킷), `ERROR-337`/`INFO-100`/`ERROR-336` 때 다음 키로 넘어간다. 상태 `state.json`, 로그 `relay.log`. `node relay.js --check`로 설정·서울 응답(한국 IP에서)·워커 인증을 한 번에 점검한다. 설치 순서는 `tools/seoul-relay/README.md`(Node LTS → `.env` → `--check` → `install-autostart.ps1` → `schtasks /Run /TN GildongmuRelay`). `run-forever.bat`은 라벨 없는 `for /l` 반복문(GitHub가 LF로 저장해도 동작).
- 서울 한도: 실시간 지하철 API는 **키당 하루 1,000건**. 열린데이터광장 '활용사례 갤러리'에 앱을 등록하고 그 키를 쓰면 한도가 풀린다(YJ가 직접). 워커 무료 플랜 요청 상한(하루 10만 건)은 별개의 규모 문제 — 수만 명 규모면 엣지 캐시 히트가 대부분이어야 한다.
- 시험(클라우드, 모의): `worker/test/relay_push.test.js` 8건, `tools/seoul-relay/relay.test.js` 9건(종단 간). **실제 서울 API·노트북 환경은 미검증.**
- 남은 순서: ① 워커 시크릿 `RELAY_TOKEN` 등록 ② 대시보드에 `worker/index.js` 붙여 넣고 Deploy(YJ) ③ 노트북에 Node 설치·`.env`(키·토큰)·`--check`·자동 시작 등록 ④ 앱에서 `x-seoul-cache: RELAY` 확인 ⑤ 4번 순서대로 `EST_ENABLED=1`.

## 5. 확인 안 된 것 · 빌드 · 가속도계 삭제 근거
**빌드**
| 커밋 | Build APK | 결과 |
|---|---|---|
| `18ef908`(subway-app#1 병합) | #734 | 성공 |
| `60eb8d7` | #735 | 성공 |
| `6b5d2fe`(하단 호선 탭) | #743 | 성공 |
| `c26e5ea` | #746 | 성공 |
| `2c883e0`(가속도계 보조) | **#747** | 성공 (2026-10-04 확인) |
| 이 문서+주석 날짜 정정 커밋 | **#748** | 성공 (2026-10-04 확인). 문서·주석만 바뀜(동작 동일) |
| `7a63fc1`(CRLF 로 올라간 첫 수정본) | #753 | 성공(폐기본) |
| **`43e816b`(재탐색 차단·PF 단일 위치원, LF)** | **#754** | **성공** (2026-10-04 확인) |
| `4d205d9`(새 시험 파일, 최상위에 잘못 올라감) | #755 | 성공 |
| `956aa85`(시험을 test/로 이동) · `16ffdca`(가속도계 시험 삭제) · HANDOFF 커밋 | #756·#757·#758 | 성공 |
| **`df32cdb`(남은 문제 4건 수정)** | **#759** | **성공** (2026-10-04 확인) |
| `da309ca`(시험 5건 추가) | #760 | **성공** |
| **`fd48d76`(자동 확정·카카오 ID)** | **#762** | **성공** (2026-10-04 확인) |
| `0a62dad`(시험 30건) | #763 | **성공** (APK 는 `fd48d76` 과 같은 앱) |
| **`fc0a74a`(자동 확정 보강·승강장 유예)** | **#765** | **성공** (2026-10-04 확인) |
| `3f811e8`(시험 35건) | #766 | **성공** (APK 는 `fc0a74a` 와 같은 앱) |

**가속도계(`_accel`) — 삭제됨(2026-10-04 저녁).** 실측으로 열차 구간 stddev 가 임계(1.8)의 1/10 수준이라 판정 근거가 될 수 없음이 확인됐다(2번·3번). 앞의 '보조 지표'(`2c883e0`, #747·#748) 도입분과 설정의 측정 카드도 함께 지웠다. **되살리지 말 것** — 위치 증거는 GPS·기지국·PF 이다. 옛 시험은 `test/accel_auxiliary.ui.test.js`(이력 `2c883e0`)에 있다.

**그 밖의 미확인**
- 엔진 04bw 자동 배포 결과: Code 환경은 Cloudflare·workers.dev에 접속할 수 없어 못 본다. 루트 `version`이 `route-v2-2026-10-04bw`인지, `/est-status`가 `enabled:false`·`hold:"disabled"`인지 확인 필요(코드·시험으로는 확인됨). 과거 PR 브랜치에서 Workers Builds가 0초 만에 실패한 적이 있다 — main 결과 확인.
- 실제 Gemini 경로(호선별 AI 글)는 못 돌려 봤다(시험은 폴백 경로). 폴백은 6개월 중복 금지 때문에 글이 적게 나온다. 배포된 서버에서 방별 글 수가 비중대로 나오는지 확인.
- `S.route.lp`의 노선 이름 형식(`2호선` 등)은 코드로만 확인. 실기기 경로 안내로 `my_lines`가 쌓이는지 확인. lp에서 못 찾으면 `_lrRouteLines()`(검색 결과 1번 경로)로 대체하므로, 다른 경로를 골랐다면 어긋날 수 있다.
- 노선 칸이 빈 공지 33건은 엔진에서 어느 노선에도 표시되지 않는다(고치지 않음). ride_log는 **0건**(역 이름이 없어 역별 편차는 못 냄).
- 지연 추정을 다시 켤 때 확인할 것(지금은 꺼짐): 서울 `realtimePosition` 실호출·필드명(`statnNm, trainNo, updnLine, recptnDt, lstcarAt`)·BUSAPI 내부 경로, 서울 키 일일 한도(주석상 키 1개 1,000건, 앱 도착정보와 공유), `tt`가 일반열차만의 간격인지, 기준선 방식의 오탐(공항철도 직통·일반 혼합, 경의중앙·수인분당 분기), 판정 구간·임계값(YJ 규칙+해석의 합).

## 6. 남은 과제 (우선순위 없이)
1. **서울 실시간 지하철은 NCP 중계로 복구됨(3-1번).** 남은 것: 추가 서울 키 2개 등록, `EST_ENABLED=1` 여부는 YJ 결정(4번 순서). 서울·경기 버스 도착 연동은 완료(05j~05n, 위 2026-10-05 항목).
2. **앱 도착정보가 실시간인지 시간표 폴백인지 확인** — 서울 `/seoul`이 막혀 있으면 시간표로 동작할 것으로 보인다. 실기기에서 확인.
3. **경로 검색 지연 프로파일링**(0.6~2.4초).
4. **환승 보정**: ride_log n≥30, 환승 1회 이상, 일관된 2분 내외일 때만 역별 편차로. `xfer_pos.secs` 평균(255초)을 통째로 쓰지 말 것. ride_log가 0건이라 보류.
5. **다음 승차 실기기 검증(가장 중요)**: 기록 모드를 켜고 ① 탑승 중 재탐색이 없는지(`경로 N역 시작`이 안 나오는지) ② 마커·오버레이·혼잡도 카드가 PF 위치와 같은지(`PF채택` 로그) ③ 승강장에 이미 서 있다가 일찍 탄 열차를 `승차확정`으로 잡는지 ④ 백그라운드 갔다 와도 재탐색 안 되는지 ⑤ 역방향(잠실→강변) ⑥ 계양→잠실 69분 도착 예상이 실제 14:01 과 맞는지 ⑦ 환승 1~2정거장 전 무지개 하이라이트를 확인한다.
5-1. **남은 개선(미수정)**: ⓐ 네이버 맛집 버튼은 장소 ID 를 못 얻어 좌표 편향 검색(카카오는 ID 직링크로 해결) ⓑ 자동 확정은 방향 확인과 5분 검증 취소가 붙었지만 휴리스틱이라 실기기 확인 필요(버스 노선이 지하철과 나란할 때 등) ⓒ 승강장 유예 4분은 경험값 — 실제로 놓친 경우 '다음 열차 맞춤'이 4분+1.5분 늦게 뜬다 ⓓ (해결) 서울 실시간 도착은 NCP 중계로 가동 중(3-1번) ⓔ 총 소요가 '엔진 총합'과 '화면 타임라인'이 어긋나는 실제 원인은 코드·합성 시험으로만 확인했다 — 실기기에서 카드 숫자·`전체 N분` 줄·도착 시각이 서로 맞는지 확인(어긋나면 기록 모드 로그와 `window._htlTlTotalMin` 값 대조). (이전에 여기 있던 분 불일치·'8분 vs 16분' 라벨·주황 배지·역 사이 지연 재계산 4건은 `df32cdb`에서 고쳤다.)
6. **키·토큰 정리** — 기능 작업이 끝난 뒤. 앱에 새 키를 넣지 않는다. (YJ가 "이번에는 패스"라고 했다.)
7. subway-app의 옛 브랜치 `claude/jolly-darwin-dtzab9`(`ac3e4ff` 등) 삭제 — **YJ 지시를 기다릴 것.**
8. 선택: 사용자가 적은 노선(GTX-A 등)의 AI 글이 너무 적거나 어색한지 배포 서버에서 확인.

## 7. 테스트·빌드 확인 방법
- 앱 문법: `www/index.html`의 인라인 `<script>`를 `new Function`으로 검사(`type="text/x-metro-svg"` 블록은 JS가 아니라 제외).
- 앱 화면(헤드리스, 서버만 모의, 외부 요청 전부 차단, Playwright `/opt/node-tools/node_modules/playwright` + Chromium `/opt/pw-browsers/chromium-1194`): `node test/chat_line_tabs.ui.test.js [스크린샷 폴더]`(21건) · `node test/ride_evidence.ui.test.js [html 경로]`(35건, 약 6분 — 백그라운드로 실행: 재탐색 차단·승차 증거·69분 시나리오·역방향·버튼·가속도 삭제 확인). 첫 실행 위치 안내 팝업(`locDiscOv`)은 시험에서 '확인'을 누른 상태로 시작한다.
- 중계: `node worker/test/seoul_relay.test.js`(13건)·`node worker/test/relay_push.test.js`(8건)·`node tools/seoul-relay/relay.test.js`(9건) (subway-app). 엔진: `node test/est_delay.test.js`(75건) · `node test/est_line_notices.test.js`(통합) — route-v2. 모의 위치·KV·BUSAPI라 네트워크가 필요 없다. board-writer: `node --check board-writer/index.js`, `node:sqlite`로 D1을 흉내 낸 모의 env로 `scheduled()`·`/talks`·`/lroom`·`/react`를 호출(Node 22).
- 빌드: main push → `Build APK` 자동. 다른 브랜치는 Actions → Run workflow. 성공하면 `subway-app-debug` 아티팩트. 서명 릴리스(AAB)는 시크릿이 있을 때만.
- Code 환경 제약: 아웃바운드가 프록시를 거치며 `workers.dev`·`apis.data.go.kr`·`api.cloudflare.com`은 막혀 있다(403). 외부 API가 필요하면 Actions 러너에서 시크릿(`TAGO_KEY`, `CF_API_TOKEN`, `CF_ACCOUNT_ID` — subway-app에만 있음)으로. 키·본문은 로그에 출력하지 말 것.

## 8. 주의·되돌릴 것
- **AI 승무원 문구는 건드리지 말 것.** 승차·대기 분할, 경로 선택 이유, 문 위치 팁은 경로 카드에만 있다 — AI 승무원에 다시 넣지 않는다(중복 금지).
- **개발자용 진단 카드 주석 블록 안에 `<!-- -->`를 넣지 말 것**(3번 사고 참고).
- 임시 파일: `ntce-lines.yml`(공지 분포 집계)은 삭제함 — 필요하면 git 히스토리 `5772a90`/`7bb6764`. 예전 Cowork 초안 `relay.js`는 폐기하고 `tools/seoul-relay/`로 대체했다. 로컬 시험 스크린샷은 저장소에 없다.
- 코드 주석에 `2026-10-05`로 적었던 날짜는 오기였고 `2026-10-04`로 정정했다.

- 줄바꿈: `www/index.html`·`HANDOFF.md`는 LF(파일 끝 CRLF 한 줄만 예외). 커밋 도구가 CRLF 로 바꾸지 않았는지 올린 뒤 sha256/`CR` 개수로 확인.

- **쇼핑 상품 즉시 반영(2026-10-05)**: 앱이 쇼핑 화면을 열 때·켤 때 gildongmu-shop `/version` 만 가볍게 확인(2분 간격)하고 저장본과 다르면 `/shop` 을 받아 바로 그린다(`_shopCheck`). 같은 시기에 `_shopFetch` 가 받은 뒤 `_renderShopGrid()` 를 인자 없이 불러 새 상품이 다음 렌더까지 안 뜨던 숨은 버그도 `renderShop()` 으로 고쳤다. 시험: `test/shop_version.ui.test.js`. 상품 교체 = 서버 PAYLOAD 교체 + version 올리기 + 대시보드 Deploy(코드 편집 화면은 iframe 이라 전체 코드를 클립보드에 넣고 붙여넣는다). 현재 913개(v20261005-2130). 엑셀 `카테고리별_분류결과_7종.xlsx` 양식: 번호·추천 아이템·연결링크·이미지URL, 시트=카테고리.

- 서울 버스 도착 API(하루 1만 건) 보호 (2026-10-05): ①서버 gildongmu-bus 워커에 정류장별 공유 캐시 추가 — ws.bus.go.kr getStationByUid 20초, getStationByPos 60초, TAGO/경기 도착정보 15초, 같은 요청 동시 진입 시 1회만 상위 호출(INFLIGHT 합치기), 정상 응답(headerCd 0/4, resultCode 00/0/4)만 캐시하고 오류·인증실패는 캐시 안 함, 그 외 경로(노선 경유정류장 등)는 기존 그대로 통과. 응답 헤더 x-gm-cache(HIT/MISS/JOIN)와 /health 의 cache.entries 로 확인. 워커는 Cache API 가 workers.dev 에서 안 돼서 isolate 메모리 Map + 상위 fetch 의 cacheTtlByStatus 를 같이 쓴다. 배포: 대시보드 편집 화면(iframe)에 클립보드 붙여넣기 후 배포. 코드에 역슬래시가 있으면 javascript_tool 전달 중 사라지니 자리표시자로 보낸 뒤 페이지에서 되돌리고 sha256 으로 확인할 것. ②앱 _refreshMapBusArrivals 간격 조절(_busPollGap): 화면에 보이고 가장 빠른 도착이 10분 이내면 30초(기존 그대로), 10분보다 멀거나 도착 정보가 없으면 60초, 화면 밖·숨은 탭 카드는 90초. 남은 시간은 1초 카운트다운이 계속 흘리므로 화면은 같다. 시험: node test/bus_poll_gap.test.js (10개). 앱 반영은 새 APK 필요, 서버 캐시는 즉시 적용.


## 2026-10-05 API 호출량 집계 페이지 (/usage)
공개 링크: https://gildongmu-bus.phg0643.workers.dev/usage (JSON: /usage.json). 2026-09-01부터 날짜별 전체 표시, 호출명(공공데이터포털 서비스/오퍼레이션)별 x 키별(키1=TAGO_KEY, 키2=TAGO_KEY2, 중계서버=gentle-lab, 앱 버스서버=gildongmu-bus), CSV 내려받기 지원.
데이터는 D1 subway-db 의 live_usage(day,k,n) 에 저장. gildongmu-bus(바인딩 DB=subway-db)는 bus.* 키, route-v2 는 tago.* gbis.* seoul.k1/k2 ld.TrainInfo|ExpBusInfo|SuburbsBusInfo.* xfer.* ntce.* kric.* est.* share.hit 키를 기록(약 1분 단위 flush, 근사치).
집계 시작일은 2026-10-05. 그 이전(9월) 호출량은 이 서버에 기록이 없으므로 공공데이터포털 활용현황에서 확인해야 함.
(2026-10-06 정정: 예전에 배포본에만 있던 집계·KRIC 상한 패치는 06a 에서 route-v2 소스로 되살려 이제 배포본과 저장소 소스가 같다.) gentle-lab 은 아직 미계측(binding 경유 /tago 는 route-v2 쪽 'binding' 카운트로만 확인 가능).

## 2026-10-06 밤 — YJ 실승차(캠퍼스타운→아라) 개선 4건
상세 원인·로그 근거는 저장소 밖 기록 `IMPROVEMENTS_2026-10-06.md` 요약. 코드 위치:
1. **승차 직후 시각표 6분 점프(17:35→17:29)** — `_recalcArrivalsFrom`(앵커 하한: 승차 확정 + 시각표 구간 소요 60%)·`_htlSnapBoardArr`(승차 2분 전보다 앞선 열차로 스냅 금지). 원인: 기지국 선행이 승차 52초 뒤 '다음 역 통과'를 찍어 앵커가 3분 앞섬 → 정적 시간표의 더 이른 열차로 스냅. 시험: `test/ride_evidence.ui.test.js` '승차 직후 시각표 점프'.
2. **오버레이·혼잡도 카드가 마커보다 한 역 늦음(부평/동수)** — `window._markerPos`(마커가 GPS 로 그려진 위치)를 `_pipHereIdx`·혼잡도 카드가 따름(85%↑이면 다음 역, 한 역까지만 앞섬). PF·기지국 규칙은 그대로.
3. **하차 전 팝업 버튼 먹통** — 원인 미특정. 팝업 최상단 z-index·touchend 대체·가림 요소 점검/진단(`_ovlDiag('팝업', …)`). 재발 시 설정 → 오버레이 진단 기록에서 `팝업` 줄을 볼 것.
4. **오버레이 화살표(-->)** — `native/OverlayPlugin.java`(ArrowView, 깜박임 0.55초) + `_ovlMoving()`(PF seg/dwell → `moving`). **APK 재빌드 필요.**
- 손대지 않은 것: PF 채택 문턱(60%)·셀 혼선(문학경기장 17:46~47 에서 PF 5↔6 왕복으로 ≈1분 지연) — 다음 로그에서 `PF▶`→`PF채택` 간격을 더 모은 뒤 조정.
- **기준 시각 보정(2026-10-06 밤, 무작위 시뮬레이션 `test/fuzz/` 결과)**: `_recalcArrivalsFrom` 이 같은 열차에서 승차 이후 찍힌 통과가 2개 이상이면 최근 3개 지연값(통과 시각−시각표) 중 최댓값을 기준으로 삼음(`window._ANCHOR_MODE`: 'max3' 기본 · 'med3' · 'last'=예전). 기지국 선행(항상 이른 쪽 오차)이 도착 예정을 끌어당기던 것을 막음. 시뮬레이션(시드 41·55, 70경로씩): 도착 예정 오차 2.9→1.4분, 1.5분 넘는 튐 180→41~62회, 오버레이 2역 이상 어긋남 54~68→9~13회. 승차 확정 지연(3~6분)·버스 실시간 보정은 아직 손대지 않음.


### 2026-10-07 새벽 — 셀 선행 통과시각 교체 + 전 노선 시뮬
- `_cellHopAdvance` 가 찍은 통과 stamp(`_cellStampMs[idx]`, 값 비교로 식별)는 실제보다 1~3분 이르다. 같은 역을 PF 가 채택하면(`_pfAdopt`, td==gm) 채택시각−35초로 교체(10초 넘게 늦을 때만). 도착예정이 선행 stamp 에 끌려 5분 일찍 고정되던 경우 보정. 시뮬(140경로): 평균 오차 1.9→1.6분, 도착 직전 1.3→1.0분, ETA 튐 증가 없음.
- 진단 기록(설정 → 오버레이 진단 기록)에 '정확도'(역마다 화면 시각 vs 실제 통과 시각, 도착 시 처음 말한 도착예정 오차)와 '통과시각'(교체 사건) 줄 추가. 다음 실주행 뒤 전체 복사해 오면 실제 오차를 숫자로 볼 수 있다.
- 시뮬 도구: test/fuzz/route_fuzz_real.js(인천1호선 실제 시간표 상·하행), route_fuzz_alllines.js(21개 노선 프로파일·급행·심야 자정 넘김·새벽 포함). 사용: `ANOM=pullback,skip3,late6 LEADFIX=2 node <파일> <index.html> <N> <seed>`.
- (같은 날) `_htlSnapBoardArr`: 승차 뒤 실제 통과 기록(idx > 승차역)이 하나라도 있으면 정적 시간표 스냅을 하지 않는다 — 앵커(`_recalcArrivalsFrom`)가 만든 시각을 시간표의 더 이른 열차로 끌어당겼다 놓았다 하던 문제. 이상상황(승차확인 3~6분 지연·위치 되돌림·역 건너뜀) 시뮬: 평균 1.52→1.34분, 도착 직전 0.74→0.44분, 최악 10.9→7.9분.

### 2026-10-07 아침 — 전국·이상상황 시뮬에서 잡은 3건
- **타임라인 시각 역전**: 위치 판단이 건너뛴 역(통과 기록 없음)이 이웃 역보다 이르거나 늦게 나왔다(`_schedMin` 이 기록 있는 역만 통과 시각으로 덮이므로). `_recalcArrivalsFrom`·`_htlSanityCheck` 에서 기록 있는 두 역 사이의 역은 예정 비율로 배분, 순서 단조 보장. 자정 넘는 경로는 `_schedMin` 이 25:28/01:28 로 섞이므로 앵커와의 차이를 ±12시간으로 접어 비교한다(시뮬 역전 300+건 → 0).
- **환승 뒤 승차 시각 하한**: 일찍 탄 열차가 일찍 가도 환승해 탈 열차·버스는 시각표대로 출발한다. 노드마다 `_plan0`(처음 안내받은 `_schedMin`)를 두고, 앞으로 탈 승차 구간의 시작이 `_plan0` 보다 이르지 않게 한다(recalc·sanity 양쪽). 늦으면 종전처럼 그대로 뒤로 전파.
- 시뮬 도구 route_fuzz_alllines.js 에 ANOM 추가: `early`(2~6분 일찍 탐)·`late1`(2~8분 늦게 탐)·`ug`(지하: 2~5개 역 근거 끊김)·`miss`·`late6`·`pullback`·`skip3`, 부산·대구·대전·광주·KTX 프로파일, 규칙 위반 자동 검사(역전·도착예정이 이미 지난 시각). 결과(80경로, 수정 전→후 평균오차): 일찍/늦게 3.7→2.1분, 지하 2.9→1.2분, 복합 3.9→2.2분, 도착직전 ≤0.5분.
- (같은 날) **앞 구간 시각 고정**: 환승해 탄 뒤에는 앵커가 속한 승차 구간 앞쪽 노드(앞 열차·도보)를 `_recalcArrivalsFrom`·`_htlSanityCheck` 모두 건드리지 않는다. 시뮬에서 지나간 역 시각이 뒤 구간 지연에 끌려 최대 17분 바뀌던 것이 775회→230회·최대 4분으로. 마지막 안전망 `_monoDisplayFix()` 가 표시 순서 역전을 막는다. 남은 230회는 같은 구간 안에서 근거가 늦게 들어와 시각이 정정되는 정상 정정.

### 2026-10-07 낮 — ★ 도착시각 계산을 전부 엔진으로 (YJ 절대 규칙: "논리계산은 엔진, 앱은 그림만")
- **엔진 `engine/ride-eta.js`**(route-v2 Worker 에 `POST /ride-eta` 로 붙인다. 합치는 법 = 배포 폴더 `build.js`: 덤프한 route-v2 에 이 파일을 `handleFetch` 앞에 넣고 `handleFetch` 맨 앞에 `if (url.pathname === "/ride-eta") return handleRideEta(request);`). 순수·무상태: 입력은 '지금까지의 증거 전부'(통과 기록+출처 gps/pf/cell/drift/board, 승차 여부, 승강장 대기, 실시간 도착정보 `live`, 다음 차 시각 `boardNext`, 내가 승차역에 닿는 시각 `boardArriveMs`, 첫 승차역 시각표 `timetable`, 각 노드의 처음 예정 `planMin`), 출력은 노드별 `arr`(HH:MM)·`schedMin`·`delayMin`·`boardShiftMin`·`notes`. 시험 `node test/ride_eta.test.js`(63개), 시뮬 `test/fuzz/ride_eta_sim.js`(README 주석 참고: `<N> <seed>`, ANOM/OPTS/TICKS 환경변수).
- **앱 `www/index.html`**: `_recalcArrivalsFrom`·`_htlSanityCheck`·`_htlSnapBoardArr`·`_htlShiftFrom`·`_htlDelayTrack`·`_htlEarlyTrack`·`_htlBoardFixWait`·`_platformLateShift`·`_pfOverdueShift`·`_rtArrPoll`·`applyDelay`·`_resyncBoardToNextTrain`·`_pfAdopt` 안의 시각 계산을 지웠다(이름은 호출처가 많아 남겨 두고 `_etaRequest(...)` 만 한다). 앱은 증거를 모아 `/ride-eta` 로 보내고(`_etaPayload`/`_etaRequest`, 15초 `tick`·증거 변화는 즉시, 직렬화·재시도) 돌려받은 `arr` 를 그대로 그린다(`_etaApply`). 응답을 못 받는 동안은 마지막 값이 남는다(앱이 대신 계산하지 않는다). 통과 출처는 `window._nodePassSrc[idx]`, PF 채택 원값은 `_nodePassPf`, 라이브·다음 차·닿는 시각은 `_etaLive`·`_etaBoardNext`·`_etaBoardArrive`. 경로가 바뀌면 `_etaResetEvidence()`.
- **배포 순서 주의**: 앱이 `/ride-eta` 를 부르므로 **엔진(Worker)을 먼저 배포**하고 앱 APK 를 낸다. 엔진 없이 앱만 나가면 시각이 예정 그대로(갱신 없음)다.
- **UI 시험**: `test/helpers/eta_mock.js` 가 `/ride-eta` 요청을 Node 에서 진짜 엔진으로 답한다(`installEtaMock`, `autoWait`, `etaWait`). 모든 `*.ui.test.js` 가 이걸 쓴다. 시각을 직접 주입하던 옛 시험은 '증거를 주고 엔진 응답을 기다린 뒤 그려진 값'을 보는 방식으로 바꿨다. `ONLY='정규식'` 환경변수로 일부만 돌릴 수 있다(앞 시험이 만든 상태에 기대는 것이 있어 단독 실행하면 실패하는 것이 있다).
- 정확도(시뮬 80×4 조건 + 12개 새 시드, 사건 단위): p50 0.26분 · p90 0.62분 · p99 1.00분 · 최대 3.13분, 82% ≤ 0.5분, 99% ≤ 1분. 남은 큰 오차는 '늦은 승차 확정 vs 늦은 열차'를 구분할 정보가 없는 구간(승차 확정 직후 1~3개 역)이다. 0.5분 최악은 정보 한계로 불가 — 승차 전 위치 흔적(역에 처음 나타난 시각)을 엔진 입력에 넣는 것이 다음 단계.
- 엔진 수정(같은 날): 승강장 대기 지연을 '내가 닿는 시각' 바닥보다 먼저 적용(바닥이 먼저면 이미 역에 서 있을 때 늦음 증거가 사라졌다).

### 2026-10-07 오후 — 엔진 입력에 '움직임 시작'(src `move`) 추가 · 승차 직후 오차 측정
- 앱이 승차를 '위치 증거'로 확정할 때 찍는 통과 시각(`_rideEvStartMs` = 탑승 증거가 선 시각 − 60초)은 확정 시각이 아니라 되짚어 찍은 출발 근사값이다. 엔진에 `src:'move'` 로 보낸다(`_etaSrc(bi,'move')`). 엔진은 실제 출발이 −35~+60초 안에 있다고 보고(`moveLagMinSec/MaxSec`, 오차 ±10초) 지연 가능도를 만든다. **이 분포는 가정이다** — 실차 진단 기록('승차판단' 줄과 첫 역 통과 시각)으로 보정할 것.
- 위치 증거가 없는 확정(지하 승강장·GPS 없음)은 종전대로 `board`(3~6분 늦은 확정 가능성을 감안).
- 시뮬: `MOVE=p`(승차 확정 때 move 증거를 줄 수 있는 비율, 별도 난수라 다른 시나리오는 그대로). 승차 확정 직후 사건까지 포함한 오라클 대비 오차(16 시드×80): MOVE=0 p99 2.02분·최대 4.59 → MOVE=0.5 p99 1.70 → MOVE=1 p99 1.05·최대 3.53. 즉 '승차 직후 위치 흔적이 얼마나 자주 남느냐'가 승차 직후 큰 오차를 좌우한다.
- 남은 큰 오차는 알 수 없는 것: 지하 구간(증거 끊김) 뒤 확정, 노선 자체의 지연, 도착 뒤에 늦게 찍힌 확정.

### 2026-10-07 저녁 — 돌발 변수 9종 시뮬 + 엔진 '변화점 필터(HMM)'
- 시뮬(`test/fuzz/ride_eta_sim.js`) ANOM 추가(별도 난수라 기존 시나리오는 그대로): `halt`(구간 중 2~6분 정차) `slowseg`(몇 구간 서행) `express`(구간 건너뜀·빨라짐) `traffic`(앞 열차 간격 정체) `falsepf`(엉뚱한 역 통과 오탐) `dupe`(같은 통과 중복) `restart`(앱 재시작→증거 유실) `offline`(통신 끊김) `badmove`(움직임 시작 시각이 크게 틀림). 매트릭스 도구: 스크래치 mat.sh(12조건×3시드).
- 문제: 종전 엔진은 '지연이 천천히 변한다'만 가정해, 정차·서행으로 지연이 계단식으로 바뀌면 다음 사건 하나 뒤에도 2분 넘게 틀렸다(halt 후 첫 사건 ≤1분 23%).
- 해결: `_reLegModel` 에 구간 지연 격자(0.05분) 위의 **변화점 순방향 필터**(`opts.hmm=1`). 전이 = 완만한 변동 + 비대칭 점프(위로 4분·아래로 1.5분 규모, 역 수에 비례). 방출 = 이상치 혼합(오탐 1개가 전체를 끌지 않게). 초기 사전분포는 '일찍'보다 '늦게' 쪽이 넓다. 최근 60개 통과만 사용. 셀 힌트·정적 시간표 스냅은 최종 분포에 그대로 얹는다. 옵션: hmm, epsJump, epsOut, robustFloor, jumpUpScaleMin, jumpDnScaleMin, jumpUpW, priorNegWideSd, looseOnlyAtStart(기본값은 코드 참조). `hmm:0` 으로 끄면 종전 동작.
- 결과(오라클 대비, 3시드×80, 승차 확정 포함): base p50 0.29/p99 1.50, halt p99 4.8(첫 사건 ≤1분 98%), slowseg 1.5, express 1.7, traffic 1.5, falsepf 2.8, dupe 2.0, restart 1.9, offline 2.0, badmove 1.9, 종전 7종 복합 2.0, 전부 겹친 극단 p99 9.6. 표준 4조건 새 시드 p99 0.9~1.2(퇴보 없음). 호출당 계산 ≈5ms(40개 역).
- 남은 한계: 정차 직후 첫 사건·`offline`(통신 끊김=화면 갱신 불가)·전부 겹친 극단은 정보 부족. `move` 의 지연 분포(−35~+60초)는 가정이라 실주행 로그로 보정해야 한다.
- 시험: `node test/ride_eta.test.js` 66개 통과(계단식 변화 시험 추가).

### 2026-10-07 오후 — 실서비스 검증(HMM 엔진) + 경로 검색 속도 기준선
- 배포 확인: workers.dev 에서 `/ride-eta` 4건(계단식 지연·정시·move+pf)이 로컬 엔진과 도착시각·지연값 모두 일치(지연 3.53/3.38/−0.22/0.26분).
- 경로 검색 속도(`/route-v2-app`, live=0, 70개 대표 구간, 내장 브라우저에서 측정 — 이 브라우저는 LAX 엣지로 접속해 기본 왕복 ≈0.3초가 포함됨, `cf-placement: remote-ICN`): 처음 호출 p50 1.57s·p90 2.29s·p99 3.32s, 같은 요청 재호출 p50 1.11s·p90 1.67s·p99 2.64s. 짧은 구간(≤30분) 0.7~1.4s, 장거리(KTX 포함) 1.7~3.3s. `live=1` 은 +0.35s 안팎. 캐시 효과는 약 30%뿐 → 장거리는 계산이 지배.
- 주의: bench/compare.py 의 카카오 대조는 시각이 다른 참고값(21건)이라 정확도 지표로 부적합(같은 질의가 몇 분 사이 KTX 출발 변경으로 176→246분). 정확도 비교는 출발시각을 고정해 같은 시각에 수집해야 한다.

### 2026-10-07 오후(2) — 실시간 도착정보(live)를 지연 필터로 · 후보 전부 전달 · 동승자 기록은 효과 없음(폐기)
- 발견(시뮬 `LIVE=p`/`LIVEC=min|all`, 3시드×80, 다음 역 도착시각 오차 — `near.js`): **옛 엔진의 live 처리(가장 가까운 역 한 곳을 그 시각으로 맞추고 뒤를 통째로 밂)는 엉뚱한 열차 값이 섞이면 live 가 없을 때보다 나빴다**(앞 1번째 역 오차 ≤1분 93.2% → 78.4%, p99 2.5 → 6.4분). 앱이 '가장 빨리 오는 한 대'만 보내 앞차가 뽑히면 그대로 틀어진다.
- 엔진: `opts.liveHmm=1`(기본) — 현재 구간에서 아직 안 지난 역의 live 를 변화점 필터의 측정값으로(가우시안 sd `liveSdSec`=30초 + 이상치 `epsLive`=0.35). 같은 역에 여러 열차 후보(`live` 에 같은 idx 가 여럿, 최대 4)가 오면 후보 혼합으로 내 열차를 통과 기록과 맞춰 고른다. 구간 밖 역은 종전 방식(`liveMinSec` 이상 어긋나면 뒤를 민다). `liveHmm:0` 이면 옛 동작.
- 앱: `_rtArrPoll` 이 가장 빨리 오는 한 대를 고르지 않고 이 역에 오는 같은 노선 열차 후보 전부(가까운 4대)를 `_etaLive` 로 넘긴다(고르는 일은 엔진). 시험 `test/rt_arrival_cands.ui.test.js`(5).
- 결과(live 있는 시나리오, 앞 1번째 역 ≤1분 / 3번째 / 5번째): live 없음 93.2 / 78.1 / 61.4 → 새 엔진+앱이 한 대만 보냄 92.0 / 79.7 / 63.7 → **새 엔진+후보 전부 95.2 / 84.2 / 68.0**. 앞 1번째 역 ≤0.5분 67 → 73%. 엉뚱한 열차 35%의 극단에서도 91.8%(live 없음 93.2, 옛 방식 76). 전부 겹친 극단 시나리오: 62.6 → 69.3%. live 입력이 없으면 출력은 이전과 바이트 단위로 같다.
- **동승자 기록 공유(peers)는 시뮬에서 효과가 없었다 → 코드 폐기**: 같은 열차 다른 승객의 통과 기록(역마다 50% 존재, 10% 다른 열차)을 별도 측정값/지하 구간 대체로 넣어도 다음 역 오차는 ±0.5%p(중립). 지하 구간에서 지연은 천천히 변해 내 기록 없이도 오차가 작고, 큰 오차는 '앞으로 생길 정차'라 남의 과거 기록이 못 줄인다. 실주행 로그로 '지하 구간이 긴 노선'의 효과를 다시 보기 전에는 만들지 않는다.
- 시뮬 환경변수 추가: `LIVE=p`(live 입력 비율) `LIVEBAD=1`(엉뚱한 열차 35%) `LIVEC=min|all`.

### 2026-10-07 밤 — 경로 정확도 기준표(카카오 대조, 같은 시각 70건)
- `test/bench/route_cmp_20261007.json` + `route_cmp_score.py`(수집 절차 `kakao_collect.md`). 기준선: 시내·광역 **54.5%** 가 ±max(3분,10%) 이내, 장거리는 같은 기준(대기 제외) **90.9%**(대기 포함 총시간은 정의 차이로 +37분).
- 정의 차이(결함 아님): 카카오 시내는 출발지→역 도보·출구까지 걷기 포함, 장거리는 대기 제외·가장 빠른 열차.
- 진짜 결함 후보: **1호선 급행 미반영**(서울역→오산/수원/평택 계열: 카카오 48/63/79분 vs 엔진 51~57/78~83/80~98분). 그 밖에 엔진이 9~19분 빠른 케이스(43,31,111,32,14)·느린 케이스(53,29,42)는 개별 확인 필요.
- **1호선 급행 조사 결과(결함 아님으로 판단)**: D1 `kric_xp` 에 서울역→오산(hop 68분)·수원(53분) 급행 간선이 있고 `xpWait` 가 시각·배차로 쓴다. 공식 시간표(KRIC)의 해당 시간대 최속 열차(K1937)는 서울역 16:18→오산 17:27(69.5분, 정차 11곳)이라 엔진 값이 시간표와 맞다. 카카오의 "1호선 급행 56분·8개 역"에 해당하는 열차는 시간표 데이터에 없다 — 카카오는 **대기 없는 정적 운행시간**이라 비교 기준이 다르다(같은 화면의 '일반' 1호선도 1시간28분, 환승 경로는 4호선 일반급행→금정→1호선 급행). 따라서 이 격차는 엔진이 아니라 카카오 값의 성격 차이로 보고 고치지 않았다. 확실히 가리려면 실제 탑승 기록(승하차 시각)이 필요하다.
- 수집 스크립트 `test/bench/kakao_collect.js`, 케이스 좌표 `route_cases_70.json` 추가.

### 2026-10-07 밤(2) — 경로 검색 속도: 엔진 계산 2~3배 (재배포 필요, 결과 동일)
- 원인 진단: 워커 안의 `Date.now()` 는 계산 중 멈춰서(`liveStat.msBreak` 의 total 이 5ms 로 찍힘) 엔진 내부 시간표시가 의미 없다. 대신 실제 정류장 3만 행·지하철 급행 데이터를 D1 에서 받아 로컬에서 같은 코드를 돌려 프로파일: 요청당 ①탐색(노드당 ~10µs, 문자열 키 객체) ②주변 정류장 찾기(accessNodes 가 3만 개 전수×여러 번, ~140ms) ③addBus(그래프 생성 100~300ms) ④급행 대기(xpWait 의 Date 생성).
- 패치(`tools/route-speed/`, 앵커 실패 시 중단): 탐색 자료구조 교체 · 지도 칸 색인 · xpWait Date 제거 · addBus 결과 재사용. **결과는 원본과 동일** — 무작위 탐색 수천 건(옵션 7종·라이브/rtw/accessSec 상태 포함, 부작용 통계까지) + 전체 응답 13건 차이 0.
- 로컬(따뜻한 상태) 요청당: 서울역→수원 461→217ms, 강남→수원 296→164, 단거리 56→15. 탐색만 노드당 9.9→4.0µs.
- 배포본 `route-v2-worker-with-ride-eta.js`(엔진 버전 `route-v2-2026-10-07s1`). 배포 후 같은 70건으로 실측 비교 필요(이전: 브라우저 측정 중앙 767ms·p90 1570ms, 왕복 ≈0.3~0.4초 포함).
- 아직 안 한 것: 콜드 스타트(격리 첫 요청, JIT·KV 읽기), 장거리(KTX 등) 구간의 ld 처리 시간(로컬 재현 데이터 없음 — 배포 후 실측으로 판단), 앱의 '빠른 경로 먼저' 분할(전체가 1초 안이면 불필요).

### 2026-10-07 밤(3) — 장거리(ld) 캐시 콜드 I/O 단축 (s2, 재배포 필요, 결과 동일)
- 원인: live=0 일 때 `ldTagoCached` 가 KV 캐시 미스마다 `ld:`/`ldn:` 병렬 읽기 → 다시 `ld2:` 직렬 읽기를 하며(후보 열차·구간마다) 콜드 격리에서 ldTrainMs ≈ 830~890ms.
- 패치 `tools/route-speed/patch_ldcache.js`: ①`ld:`·`ldn:`·`ld2:` 3개를 한 번에 병렬 읽기(+`cacheTtl:60`, `ld2:` 중복 읽기 제거) ②`live=0` 에서 KV 미스가 확인된 키는 격리 안에서 60초간 KV 재조회 생략(별도 `LD_MISS` 메모, `LD_TAGO_NEG` 와 분리 → 이후 live 호출이 막히지 않음). 반환값(items/via)은 기존과 동일 — `ld_cache_test.mjs` 모의 KV 로 5개 시나리오 확인(미스 경로 2단→1단, 두 번째 호출 읽기 0).
- 엔진 버전 `route-v2-2026-10-07s2`. kric(KV 캐싱)는 D1 쿼리 자체가 ~25ms 라 이득이 불확실해 보류.
- 빌드: `IN=.../route-v2-worker.mjs tools/route-speed/make.sh out.js` (dijkstra→access→addbus→ldcache→version).
- **s2 배포 후 실측(2026-10-07 21:50, 70건×2회, live=0, 내장 브라우저·왕복 기준선 ≈300ms)**: 처음 호출 p50 1082 / p90 1608 / p99 2356ms, 재호출 p50 717 / p90 1358 / p99 1931ms (이전 s0: 1570/2290/3320 · 1110/1670/2640). 구간별 재호출 p50: 시내 A 364·H 445, 광역 B 782, C 973, 장거리 D 894·E 891·G 768. 1초 초과 12건(재호출), 대부분 C/D/E. 70건 중 69건이 `cacheTier:"kv"` — 요청마다 다른 격리로 가서 매번 콜드 경로(rows 풀기·addBus·kric)를 탄다. 다음 병목은 격리 재사용 실패(콜드 비용).

### 2026-10-07 밤(4) — s3: 콜드/따뜻 CPU 추가 정리 (결과 동일, 재배포 필요)
- 진단: s2 실측에서 `cacheTier:"kv"` 69/70 은 '격리 재사용 실패'가 아니라 **지역 키(0.005° 반올림 bbox)가 케이스마다 달라 6칸 메모리 캐시에 안 걸린 것**이다. KV 읽기+JSON+rowsUnpack 은 30000행 기준 ≈10ms(로컬)이라 KV/Cache API 로 바꿔도 이득이 없다(D1 d1Ms 9~15ms 도 확인).
- 진짜 비용은 요청당 JS 계산: 로컬 콜드 부산 ≈800ms vs 따뜻 ≈230ms(JIT 지배), 서울→수원 콜드 ≈500ms. prod 는 ≈2.2배 느림.
- `patch_s3.js` 3종(위 README). 따뜻 장거리 ≈12%↓, 콜드 변화 미미. 70건 전체 응답·퍼즈 차이 0.
- 한계/다음: 콜드 JIT 는 코드로 못 줄인다. 선택지: (a) 앱 시작 시 가벼운 워밍업 호출(엔진에 `/warm` 추가, 요청 수 증가 비용), (b) ld 순위 계산(터미널별 dijkstra 18~25회)의 후보 가지치기 — 결과가 바뀔 수 있어 별도 검증 필요.
- **s3 배포 확인·실측(2026-10-07 22:50 KST, 70건×2회, live=0, 요청마다 왕복 기준선을 같이 측정)**: 버전 `route-v2-2026-10-07s3` 확인, 오류 0. 왕복 중앙 315ms. 서버 몫(총시간−왕복) 처음 호출 p50 470 / p90 965 / p99 1652ms, 재호출 p50 356 / p90 951 / p99 1837ms. 구간별 재호출 p50: 시내 A 74·H 141, 광역 B 378·C 591, 장거리 D 816·E 532·G 630. 서버 몫이 1초를 넘는 건 5~6/70(대부분 C·D·G 꼬리). 주의: 심야(22시 이후)라 버스·열차 구성이 낮과 달라 s2(21:50) 수치와 직접 비교는 불가. 같은 질의 응답 내용은 s2 때와 동일(서울역→수원 66분/버스 80분 등).

### 2026-10-07 밤(5) — s4: `/warm` 예열 엔드포인트
- 목적: 첫 검색이 느린 이유(격리 첫 요청의 JIT·kric·rows)를 앱이 시작 때 `GET /warm` 한 번으로 미리 치르게 한다. 엔진만 변경(앱은 아직 호출하지 않음). 효과는 격리 재접속에 달려 있어 실서비스에서 `busDiag.iso`(같은 값이면 같은 격리)로 먼저 확인한 뒤 앱에 한 줄을 넣는다.
- **s4 배포 완료(사용자 Chrome 의 Cloudflare 편집기에 붙여넣고 배포, 엔진 버전 `route-v2-2026-10-07s4` 확인). 배포 후 응답(서울역→수원, 강남→양재)은 s3 와 동일.**
- **`/warm` 실측 결과 — 효과 불확실, 앱에 연결하지 않음**: 한 클라이언트의 연속 요청이 최소 4개 격리(`busDiag.iso`)에 분산됐다. `/warm` 두 번이 서로 다른 격리를 데웠고(둘 다 `warmed:true`), 이후 검색 일부는 데워지지 않은 격리(isoN=1)로 갔다. 격리 친화성이 약해 앱 시작 때 한 번 부르는 방식은 일부만 데운다. 엔진에는 남겨 둠(속도제한 적용, 60초 내 재호출은 즉시 반환).
- **새로 발견한 큰 변수 — 지역 KV 미스(`cacheTier:"none"`, D1 경로)**: 70건 벤치 구간은 이미 KV 에 쌓여 `kv` 로 나오지만, 새 좌표(0.005° 반올림 bbox 가 처음인 곳)는 D1 조회 후 KV 에 기록하느라 1.4~3.5초(왕복 포함)가 걸렸다. 실사용 좌표는 대부분 다양하므로 이 경로 비중이 크다. 엔진에는 이미 **버스 타일 모드(`bt=1`, 0.04° 타일을 KV 에 미리 채워 조립, `btFillTile`/채우기 라우트 존재)**가 있으나 앱이 보내지 않고 기본값도 꺼져 있다. 켜기 전 타일 조립 결과와 D1 결과의 동일성(`onlyTile/onlyD1` 진단 라우트) 검증과 타일 사전 채우기 범위 확인이 필요.

## 2026-10-08 (아침) bt=1 타일 검증·전국 사전 채움 (s5 배포, s6 미배포)

- **s5 배포됨 (운영 중)**: `/bt-verify` 강화(patch_btverify.js) — 실제 경로와 같은 JOIN SQL(고아 route_key 제외)로 D1 bbox 조회 후 busRowsSort → 13필드 전부·순서까지 비교. (기존 검증은 JOIN 없이 세서 고아 행 4개가 onlyD1로 잘못 잡혔었음: bus_route_stops 중 bus_routes에 없는 행 20,984개/280노선)
- **타일 == D1 bbox 행 검증**: 지정 10개 구역 + 무작위 60개 구역, onlyTile/onlyD1/rowDiff 전부 0 (최대 24,881행).
- **전국 타일 사전 채움 완료**: `/bt-fill r=4` 격자 순회(ix 3153..3277, iy 834..961 중심, 9타일 간격, 210구역, 4동시). 오류 0, dense 0. 빈 타일도 저장(`s:[]`). 약 15분. BT_TTL 14일(만료 시 재채움 필요) — 데이터 갱신 시 BT_VER 올릴 것.
- **종단 비교(70건, bt=1 vs bt=0, rc=0, live=0, baseMs 고정)**: 경로 결과 동일. 타일 경로 29건 중 28건은 `warnings`만 다름, 1건(케이스 20)은 `rtwStat.miss`만 다름.
  - warnings 차이 원인: 캐시(mem/KV/tile) 경로에서 `busDiag.nearRoutes`가 0 → "2.5km 안 버스 노선 없음" 경고가 **운영 캐시 응답에도 이미 잘못 붙어 있음**(결과엔 무영향, 진단/콘솔 경고만). 수정본 = patch_nearcount.js(s6, 빌드만 됨·**미배포**; Chrome 편집기가 붙여넣기 후 3회 멈춰 중단).
  - rows 차이 원인(케이스 20): D1 경로가 `restLimit = MAX_STOPS - near행수`로 rest를 자른 뒤 dedupe → near+rest > 30000이면 합집합(19,156)이 아닌 17,825행만 남음(D1 스캔 순서 의존으로 임의 정류장 누락). 타일은 완전한 합집합. **기존 D1 경로의 조용한 누락 버그** — 수정은 결과가 바뀌므로 사용자 결정 대기.
- **속도**: 신규 지역 16곳에서 D1 경로 d1Ms 12–105ms(D1 따뜻함; 직전 전체 읽기로 데워짐), 타일 경로 ≈ 280ms(콜드 KV 병렬 읽기). 즉 D1이 따뜻하면 타일이 오히려 느림. 타일의 이점은 D1 콜드(1.4–3.5s) 구간 회피뿐 → **타일 모드 기본 활성화 보류**.
- 빌드: make.sh = dijkstra→access→addbus_memo→s3→ldcache→warm→btverify→nearcount→version(s6). 운영 = s5(= s6에서 nearcount 제외).

## 2026-10-08 (낮) s6 배포 — rest 상한 누락 수정 + nearRoutes 진단 수정 (운영 중: route-v2-2026-10-07s6)

- **버그 수정 (patch_restlimit.js)**: D1 경로가 `rest`를 `slice(0, MAX_STOPS - near행수)`로 자른 뒤 dedupe → near+rest 합집합이 30000 미만이어도 일부 정류장 누락(케이스 20: 합집합 19,156행인데 17,825행만 사용). 이제 rest 전체를 순회하며 미확인 행만 추가, 총 행이 MAX_STOPS에 닿으면 중단. 합성 데이터 재현: s5 15,000행 → s6 27,000행(기대 27,000). 로컬 70건 s5 대비 출력 동일. 운영 70건 bt=1 vs bt=0: 케이스 20 포함 결과·warnings 일치.
- **진단 수정 (patch_nearcount.js)**: 캐시(mem/KV/tile) 경로의 `busDiag.nearRoutes`가 0이라 "2.5km 안 버스 노선 없음" 경고가 캐시 응답에 잘못 붙던 문제. 이제 rows에서 near 박스 안 노선 수를 계산(최대 600). 한계: near 박스(±0.025°)가 bbox 밖으로 삐져나오는 경우 D1 경로 값보다 약간 작을 수 있음(204 vs 206 등) — 진단값일 뿐 결과 무영향.
- **타일 모드 결론: 기본 활성화 보류(휴면 유지)**. 무작위 지역 40곳(bt=1 vs bt=0 교차, rc=0): D1 경로 d1Ms p50 22 / p90 70 / max 151 ms, 타일 경로 p50 284 / p90 301 ms(콜드 KV 병렬 읽기). 행 수 차이 0, 타일 40/40 적중. 지금은 D1이 훨씬 빠름 → 타일은 이득 없음. 전국 타일은 채워져 있으나(14일 TTL로 자연 만료) 앱은 bt=1을 보내지 않으므로 영향 없음. D1이 느려지는 시간대(과거 1.4–3.5s 관측)가 다시 보이면 `rc=0&bt=0/1` 교차로 d1Ms 재측정 후 판단.
- 관찰: 용량 큰 장거리 케이스(40, 105; 양쪽 모두 D1 경로)에서 한 번 해시가 달랐으나(live=0, baseMs 고정) 8회 반복·교차에서는 재현 안 됨 → 일시적(콜드 isolate 상태 의존 추정). 원인 미확정, 재현되면 조사.
- Chrome 배포 팁: Cloudflare 편집기는 695KB 붙여넣기 후 2~4분 렌더러가 멈춤. 붙여넣기 → 3분 대기 → ctrl+f로 새 코드 검색해 반영 확인 → 배포. 전달용 임시 페이지에는 안내 문구(<p>) 넣지 말 것(복사 때 섞여 문법 오류).

## 2026-10-08 (오후) s7 배포 — 장거리 전용 응답의 진단 경고 정리 (운영 중: route-v2-2026-10-08s7)

- patch_ldwarn.js: `out.longDistance`만 있고 minTime/minTransfer/minWalk/bus 가 모두 없는 응답(예: 서울→부산)에서 "버스만으로…못했습니다", "경로없음: 모든 모드가 비었습니다", "정류장 상한 도달" 경고를 내지 않는다. `warnings` 필드만 변경, 경로 계산·결과 무변경. 로컬 70건 s6와 출력 동일.
- 운영 검증(33건: 시내·광역·장거리, SN/EN 포함 앱 방식 요청, baseMs 고정): bt=1 vs bt=0 응답 전부 동일(warnings 포함), 전 케이스 경로 있음. 장거리 15건 중 11건은 경고 없음. 나머지 4건(21,40,43,74)은 장거리+시내 모드가 같이 있는 혼합 응답이라 경고가 그대로 남는다 — 정류장 30,000 상한 도달은 실제 사실(넓은 bbox에서 버스 정류장이 잘림).
- **남은 한계**: 중거리(서울→천안·수원, 인천→춘천 등) 넓은 bbox는 정류장이 30,000개에서 잘려 시내 버스 모드 일부 노선이 빠질 수 있음(원래부터). 해결하려면 거리별 정류장 선별(예: 먼 구간은 간선만) 같은 엔진 로직 변경이 필요 → 결과가 바뀌므로 별도 결정 사항.
- 앱 UI 직접 클릭 테스트는 불가(앱은 Capacitor APK, 웹 호스팅 없음; 아티팩트 페이지는 외부 fetch 차단). 대신 앱이 보내는 요청 형식(SN/EN/baseMs 포함)으로 엔진 응답 계약(전체 JSON 해시)이 변하지 않음을 확인.

## 2026-10-08 — 수동 입력 시 4개 탭 경로가 전부 같게 나오던 문제 (앱 수정, 엔진 변경 없음)
- 증상: 서울역→수원을 직접 입력하면 최단시간/최소환승/지하철/버스 탭이 전부 같은 경로(GTX-A/수인분당선).
- 원인: 직접 친 역 이름이 STNDB 로 풀려 type 'subway' 가 되고, `fmapDoRoute` 의 `useBFS`(역↔역 같은 도시) 분기가
  앱 자체 BFS(`doRoute` + `_renderBfsToTransitBox`)로 한 경로만 그렸다. 엔진은 탭별 후보를 따로 주는데 쓰지 않았다
  (YJ 절대규칙 위반: 논리계산은 엔진).
- 수정(www/index.html): `useBFS=false` 고정 → 모든 검색이 엔진 분기로. 같은 BFS 경로를 쓰던 입구도 엔진으로 연결:
  `_applyFavRoute`(즐겨찾기/최근), `applyMapRouteToHome`(노선도 시트→홈), 설정시트 검색(`mk_r` 저장부).
  노선도 탭의 경로 시트(`calcFmapRouteMap`/`_showMapRouteSheet`) 자체는 기존 BFS 표시 그대로 유지.
- 확인: 헤드리스 브라우저에서 앱 코드로 서울역→수원 입력 → `route-v2-app?SX..&SN=서울역&EN=수원` 요청이 나가고 엔진 응답으로 탭 렌더(BFS 호출 없음).
- 폰 반영: main 푸시 → GitHub Actions `Build APK` 로 새 APK 생성 → 설치해야 보인다(엔진만 배포하는 것과 달리 앱 변경은 APK 필요).

## 2026-10-08 (오후 늦게) s8 배포 — 상한(3만) 걸린 요청 '복도 우선 선정' 실험 장치 (기본 꺼짐, 켜지 않기로 결론)
- 배경: bbox 안 정류장이 3만을 넘으면(MAX_STOPS) near 이후 rest 가 ORDER BY 없이 임의로 잘림. 로컬 mock(rows.json=3만 행 표본)은 실제 빈도를 못 보여 줌 → 실제 D1/운영 워커로 측정.
- 실제 D1 bbox 행 수: 서울 단거리 5천~2만(안 걸림), 20~37km급 2만~12만(걸림).
- patch_corridor.js(s8): `?cs=1`일 때만, 상한에 닿은 요청에서 출발~도착 직선 복도(박스 2~16개, 반폭 기본 0.04°, `?cw=`)를 한 번 더 조회해 near → 복도 → 기존 rest 순으로 채움. 기본 `CS_DEFAULT=false`(`?cs=0`/미지정은 기존 동작), 캐시 키는 `c8:` 접두로 분리.
- 운영 A/B(rc=0, live=0, 70건, cs=0 vs cs=1, 내장 브라우저): 상한 걸린 요청 40건 / 안 걸린 30건. 안 걸린 30건은 전부 동일. 걸린 40건 중 31건 동일(서울~수원·인천·성남 등 20~37km급 21·22·23·25·27·29·32·34 전부 동일), 9건만 차이(대부분 장거리 마지막 탭의 몇 분 차이, 75·81은 장거리에서 후보가 하나 이상 추가).
- 비용: 걸린 요청 d1Ms 중앙값 291→598ms, 전체 응답 중앙값 2030→2326ms(+300ms). → **이득 없이 느려져서 기본 켜지 않음.** 걸린 요청은 원래 중앙값 2.0초로 느림(안 걸린 요청 ~0.5초) — 속도 개선 여지는 상한 자체(3만 행 로딩·계산)에 있음.
- 운영 상태: 엔진 버전 `route-v2-2026-10-08s8`(동작은 s7과 동일, cs 미지정 시 기존 경로). 롤백은 s7 재배포.

## 2026-10-08 (저녁) 운영 엔진(s8) 정확도·속도 종합 측정 — 100구간(기존 70 + 시내 주소↔주소 30)
- 방법: 내장 브라우저(map.kakao.com 탭)에서 구간마다 엔진(live=0 첫 호출·재호출·전체(live))을 연달아 부르고 카카오 대중교통 목록(숨은 iframe)을 같은 시각에 수집. 왕복 기준선(엔진 루트 `/`)을 빼서 서버 몫만 계산. 새 30구간(ci 200~229, /tmp 한정 목록)은 서울·경기·부산·대구·대전·광주·울산 등 장소↔장소.
- 속도(서버 몫 ms, p50/p90): live=0 첫 호출 742/1360(p99 1859), 재호출 403/893, 전체(실시간 포함) 1565/3685(최대 3969 — 실시간 도착 조회 상한). 거리별 live=0 p50: <5km 345, 5~20km 446, 20~60km 958, 60~150km 933, >150km 942, 주소 복합 863.
- 정확도(장거리·카카오 실패 제외 74건, 엔진 최단 vs 카카오 목록 최단): ±max(3분,10%) 이내 64%, 엔진 3분↑빠름 28·3분↑느림 6, 편차 중앙 −2분, |편차| p50 3분·p90 9분. 10/07 측정(54.5%, 빠름 19·느림 10)보다 느림 쪽이 줄었다. 카카오는 출발지 좌표→역 도보를 합산하므로 가까운 구간은 엔진이 짧게 나오는 게 정상(큰 차이 9건 중 8건이 엔진이 더 빠름, 1건 +14분: ci 111).
- 일관성: 같은 입력 연속 2회 결과 동일 98/100. 불일치 2건(ci 34 fast 43↔46, ci 205 less 83↔82)은 정류장 상한/near LIMIT 600 쿼리가 ORDER BY 없이 임의 부분집합을 돌려주는 것이 원인으로 추정(10/08 낮의 ci 40·105 일시 불일치와 같은 계열) — 미수정.
- 탭 의미: 'fast'(최단시간)보다 'sub'(지하철) 총시간이 짧은 경우 2/100(ci 21: fast 52 vs sub 47, ci 41: fast 82 vs sub 76) — 최단시간 탭이 도보 가중치(walkPenalty minTime 1.6) 때문인지 확인 필요, 미수정.

## 2026-10-08 (밤) s9/s10 배포 — ① '결과 불일치' 원인 규명 ② '최단시간 탭 역전' 수정
**① 같은 입력인데 결과가 다르다 → 엔진 비결정성이 아니라 '시각 의존'이었다 (코드 수정 없음)**
- 엔진은 baseMs(요청 시각, 미지정 시 지금)로 지하철 시간표 대기·막차를 계산한다. 연속 호출은 시각이 달라 결과가 달라질 수 있고, 위 100구간 측정의 불일치 2건(ci 34·205)도 baseMs를 고정하지 않은 측정 방식 때문이었다(정류장 상한 ORDER BY 추정은 철회).
- 검증: baseMs 고정 + live=0 으로 15구간 × 12회 = 180호출 → 전부 동일. 20초 단위로 시각만 바꾸면 시간표 경계에서 1~3분 단위로 바뀌는 구간이 재현됨. 상한(3만) 걸린 요청도 고정 baseMs 에선 동일.
- 앱이 같은 시각 결과를 원하면 baseMs 를 넘기면 된다(미지정이 기본 동작).

**② 최단시간(fast) 탭이 다른 탭보다 오래 걸리던 역전 — 원인 2가지, 엔진에서 수정**
- 원인 A(s9): minTime 탐색은 환승당 480초·도보 1.6배를 얹은 '가중 비용'으로 고르므로, 실제론 짧아도 환승이 하나 더 있으면 밀린다. 기존 후처리는 minTransfer/minWalk 와만 비교했다 → 같은 규칙(실제 totalMin 이 엄격히 짧으면 교체)을 subway/bus/direct 까지 확장(`patch_fasttab.js` 앞부분).
- 원인 B(s10): 장거리 경로가 fast 로는 "8분/8% 이상 빠를 때만", less 로는 "환승 적고 1.25배+5분 이내"면 올라가서, less 탭(175분)이 fast(184→181분)보다 짧은 경우가 남았다. buildAppResponse 에서 최종 탭 경로 중 fast 보다 엄격히 짧은 것이 있으면 fast 를 그 경로로 교체(`patch_fasttab.js` 뒷부분).
- 전후 비교(운영 엔진 s8 → s9 → s10, 100구간 × 3개 시각(baseMs 고정) = 300건, live=0):
  - 역전(fast > 다른 탭) 건수: s8 10건 → s9 1건 → s10 **0건**. fast ≠ 전체 탭 최솟값인 건수 0.
  - 바뀐 건은 fast 값이 달라진 10건뿐이고 전부 더 짧아짐(악화 0): 21@1 62→60, 41@1 91→87, 43@1 184→175, 51@1 77→73, 201@0 71→70, 215@0/1/2 44→38, 228@0/1 63→60.
  - 나머지 290건은 해시까지 완전 동일. 다른 탭(less/walk/sub/bus) 변경 0, 탭 구성 변경 0.
  - 응답 시간 중앙/p90: s8 666/1311ms → s10 549/1120ms(차이는 캐시 상태 영향, 악화 없음).
- 파일: tools/route-speed/patch_fasttab.js, make.sh(체인에 corridor·fasttab 추가), patch_version.js(s10). 운영 엔진 버전 `route-v2-2026-10-08s10`. 롤백은 s8 재배포.

## 2026-10-08 (밤) 전 탭 기능 점검 — 알림·오버레이·탭 연결 (앱 수정 5건, 엔진 변경 없음)
요청: "각 탭의 모든 기능이 정상 작동하나, 알림·오버레이 포함 유기적으로 연결되는지 점검". 헤드리스 Chromium(가짜 시계·가짜 Capacitor 플러그인·모의 서버)으로 시나리오 시험을 새로 만들어 돌렸다.
**새 시험(모두 `node test/<파일>`로 실행, 현재 전부 통과)**
- `test/journey_alerts.ui.test.js`(26) — 환승·하차 알림 순서/중복, 설정 스위치별 차단, 구형 경로 알림, 오버레이 갱신·경고 단계·keepAlive, 하차 전 추천, 출퇴근 브리핑.
- `test/journey_e2e.ui.test.js`(24) — 홈 검색→결과 4탭→세부경로→경로 확정→GPS 이동→알림·오버레이·상주알림→× 종료·도중 취소.
- `test/tabs_smoke.ui.test.js`(37) — 5개 탭 전환, 커뮤니티(게시판·댓글·공감·뉴스·실시간소통·설정 스위치·테마·아이디), 노선도(버스 주변/즐겨찾기·지하철 SVG·역 팝업→홈·엔진 호출), 쇼핑, 맛집(경로 없음/있음), 알림 탭 처리(환승 알림 팝업·닫기·출퇴근 브리핑).
- `test/helpers/engine_fixture.js` — 모의 엔진 응답.
**고친 것(전부 `www/index.html`)**
1. 알림 설정 스위치가 엉뚱한 알림을 막음: `_fireTransitAlert`/`_bgArrivalNotify`가 알림 종류(transfer/near_arrive/arrive 등)를 `showNotification`·`_notifAllowed`·`_vibrateFor`에 넘기지 않아 '환승 알림 끔'이 도착 알림까지, 반대로 도착 끔이 환승까지 영향. 종류별로 넘기도록 수정(기본값 동일).
2. 홈 결과 카드의 × (`closeTransitResult`)가 오버레이·백그라운드 GPS·상주 알림·남은 알림을 안 껐음 → `_cleanupBgTracking()` 호출 추가.
3. 맛집 탭을 다시 열면(공공데이터 캐시 10분) `_fetchPublicFood`가 `_foodPublicData=c.data`로 덮어써 서버 맛집이 사라짐 → `_foodMergeList`로 병합.
4. 하늘 파스텔 테마에서 설정의 '다크 블랙' 카드 제목이 흰 글씨(배경만 밝아짐)라 안 보임 → 파스텔일 때 글자색도 테마색으로(CSS).
5. 홈 출발지가 '내 위치 찾는 중...'에서 멈출 수 있음(첫 `getCurrentPosition` 무응답) → 실시간 위치 구독(`_startMyLocationLiveWatch`)이 위치를 받으면 그때 '내 위치'로 채움(수동·기존 출발지는 건드리지 않음).
**확인했지만 문제 아님**: 노선도 지하철 탭의 역 선택→홈은 `svgSetRoute`→`fmapDoRoute`(엔진)로 간다. `onMapStnClick`/`mspSetRoute`/`_goHome`(앱 자체 BFS+경로 유형 선택창)은 호출처가 없는 옛 코드(죽은 코드, 지우지 않음). 버스 지도·목록은 320~412px 폭에서 겹치지 않음.
**이 환경에서 못 본 것(실기기 필요)**: 실제 서버 응답(gentle-lab `/bus-stops`·`/tago`·`/weather`, board-writer, 맛집 서버 — 샌드박스에서 workers.dev 접속 불가), 실제 지도 타일, 안드로이드 알림·오버레이·백그라운드 위치 권한 동작. **새 APK 빌드 필요**(main push → Actions `Build APK`).

## 2026-10-08 (밤, 이어서) 추가 수정 4건 — 글 사라짐·맛집 서버 실패 안내·5분 뒤 옛 경로 팝업
1. **게시판에 쓴 글이 약 3분 뒤 사라짐**: 글은 기기 안(`_AI_POSTS`)에만 있고 서버에 받는 라우트가 없어(board-writer에 글 등록 POST 없음), 서버 목록으로 갈아끼울 때 지워졌다. → `localStorage 'myPosts'`(최대 50개·30일)에 따로 보관해 서버 목록 위에 매번 얹는다(`_myPostsMerge`). id 는 `Date.now()`(서버 글 id 100번대와 겹침 방지). 캐시(`commPostsCache`)에는 넣지 않는다. **다른 사람에게는 여전히 보이지 않는다 — 공유하려면 board-writer에 글 등록 라우트(+검열)가 필요(YJ 결정 사항).**
2. **맛집 서버 실패 안내**: 내장 목록(`STN_FOOD`)이 비어 있어 전부 서버 의존인데, 실패하면 스피너가 안 꺼지거나 "음식점이 없습니다"로 잘못 안내. → `_foodSrvFail` 표시 후 "맛집 정보를 불러오지 못했어요 · 새로고침" 안내. 서버가 성공했지만 비어 있으면 기존 문구.
3. **노선도에서 경로를 정하면 5분 뒤 옛 '경로 유형 선택' 팝업이 뜸**: `startAutoRefresh`(5분 주기)와 `clearBaseTime`이 `S.start&&S.dest` 만 보고 옛 `doRoute`(앱 자체 BFS)를 불렀다. 엔진 경로(`_fmapDest` 있음)면 부르지 않도록 가드. (옛 BFS 코드 자체는 지우지 않음 — `toggleDestSearch`·`calcFmapRoute` 등 일부 호출처가 남아 있어 별도 정리 과제.)
4. 쓸모없는 `X-Frame-Options` meta 제거(콘솔 오류 제거).
시험: `test/tabs_smoke.ui.test.js` 41개(내 글 유지·맛집 실패/빈/복구·11분 경과 팝업 없음 추가) 전체 통과, 기존 시험 전부 통과.

## 2026-10-09 — 내가 쓴 글을 모든 사용자가 보게 + 옛 계산코드 정리

### 1) 공유 게시글 (board-writer 서버 + 앱)
- **서버(배포 완료, 2026-10-09 00:24 KST)**: `DullyYJ/route-v2` `board-writer/index.js` (커밋 192eadd). 시험 `test/board_writer_userposts.test.mjs`(16개, `cd test && node board_writer_userposts.test.mjs`).
  - 새 경로: `POST /post`(닉·제목·본문·cat·owner_key), `POST /post/mine-delete`(owner_key 일치만), `POST /report`(3건 누적 시 자동 숨김),
    관리자 `GET /reports?token=` · `GET /post/delete?id=&token=` (ADMIN_TOKEN).
  - posts 테이블에 `user`, `hidden`, `owner` 컬럼을 **첫 글 등록 때 자동 ALTER**(ensureUserPostCols). owner 는 SHA-256 해시만 저장, IP 도 해시로만(신고 기록 14일 뒤 삭제).
  - 한도: IP당 시간 5·하루 15건, 광고/링크/전화번호/욕설 차단, MAX_POSTS=500 초과분은 id 오래된 순으로 정리(AI 글 포함).
  - 배포 방법: Cloudflare 대시보드 편집기에 코드 통째로 붙여넣기(자동화 브라우저 클립보드가 막혀 사람이 Ctrl+A/V → Deploy). 배포 직후 라이브 POST→목록→본인삭제 확인함.
- **앱**: `submitPost` 가 서버에 올리고(실패·오프라인이면 '⏳ 전송 대기'로 두었다가 재시도, 중복 없음), `_loadServerPosts` 가 남의 글도 `user:1` 로 받아 표시. 내 글 🗑 삭제, 남의 글 🚩 신고(두 번 눌러 확인, 내 기기에서는 즉시 숨김). 글쓰기 오류는 `#wErr` 에 인라인(토스트는 앱 전체에서 꺼져 있음).
- 개인정보: 앱 안 처리방침(`_POLICY_DOCS.privacy`)·`www/privacy.html` 에 "글은 모든 사용자에게 공개·신고·삭제" 문구 추가.
- 한계: 댓글에는 신고 버튼이 없음, 닉네임만 있고 로그인은 없음(owner_key 로 본인 글만 삭제).

### 2) 옛 계산코드 정리 (YJ 절대규칙: 계산은 엔진, 앱은 그리기만)
- 시험(48개 UI 흐름)에 호출 계측을 걸어 보니 정상 흐름에서 옛 코드는 한 번도 안 불렸고, 아래만 실제 사용자 경로로 남아 있었다:
  - **홈 ⇅ 바꾸기 버튼**(`swapFmapRoute`): 엔진 상태(_fmapStart/_fmapDest)는 안 바꾸고 옛 BFS+'경로 유형 선택' 팝업을 띄웠고, 내 위치·장소·정류장이면 아무 일도 안 했음 → 엔진 상태를 서로 바꾸고 `fmapDoRoute()` 로 다시 탐색.
  - `calcFmapRoute`/`calcFmapRouteMap`(노선도 검색줄)·`doRoute` → 전부 엔진 호출로 바꿈(`doRoute` 는 호환용 얇은 껍데기: S.start/S.dest 를 엔진 입력으로 옮기고 `fmapDoRoute()`).
- **삭제**: `_showRouteModePopup/_closeRouteModePopup/_selectRouteMode/_applyRoute`, 경로 유형 선택 팝업(`#routeModePopup` HTML·CSS), 옛 역 팝업(`#mapStnPopup`·`onMapStnClick`·`mspSetRoute`), `_goHome`, `calcOptimal`, `findPath`, `_fetchPublicRouteTime`, `_applyApiRouteData`, `_applyExpressTime/EXPRESS_SEGMENTS`, 옛 doRoute 본문(약 700줄).
- **폴백도 삭제(YJ 지시: 정확하지 않은 임의 경로는 보여주지 않는다)**: 앱 자체 BFS(`bfsMinTime/bfsMinXfer/bfs`, 고정 구간시간 표 기반이라 시간표·실시간이 없어 부정확), `_renderBfsToTransitBox`, 노선 그래프 `G`+`edge()` 데이터 1,150여 줄, 급행 메타(`EXPRESS_*`), 우선순위 큐 헬퍼, `lineOrder` 까지 제거. 지방역을 `STNDB` 에 추가하는 코드는 유지(엣지 연결만 뺌).
  - 엔진이 응답하지 못하면: `_routeFailShow()` 가 홈 결과 영역에 **이유 + [다시 시도]** 를 보여준다(연결 실패 / 경로 없음 / 응답 지연 3종). 토스트는 앱 전체가 꺼져 있어 예전엔 아무 안내도 안 떴다. 첫 실패는 기존처럼 8.5초 뒤 1회 자동 재시도(실패 안내는 '결과'로 치지 않음).
  - 남은 것: `S.route` 를 쓰는 옛 '지하철 탭 관제'(renderPath/updateRouteDetailUI/startTracking 등)는 엔진 경로에서 S.route=null 이라 휴면 상태 — 다음 정리 후보.
- 시험: `tabs_smoke.ui.test.js` 52개(바꾸기 2개·옛 코드 제거 확인 1개·엔진 실패 안내 1개·공유글 8개 포함) + 나머지 12개 파일 전부 통과(병렬로 돌리면 타이밍 시험 몇 개가 느려 실패할 수 있으니 단독 재실행. `journey_alerts.ui.test.js` 의 '하차 10분 전 추천 알림' 은 정리 전 코드에서도 4번 중 1번꼴로 흔들리는 기존 타이밍 flake).

### 안 쓰는 코드 정리 (2026-10-09)
- 어디서도 참조되지 않는 함수 111개 + 미사용 변수/헬퍼 6개(`_batNativeAvailable` 등), `switchRouteTab` 및 `.kakao-tab` 제거. acorn 도달성 분석 + 블록별 `node --check` + 미선언 식별자 diff(기준선 112개와 동일)로 검증.
- **2차(같은 날)**: `S.route` 는 운영에서 항상 null(대입은 전부 null)이라는 전제로 AST 상수 접기를 적용 → 죽은 `if(S.route…)` 분기 73곳 제거, 연쇄로 호출이 끊긴 함수 35개와 껍데기가 된 함수 7개(`_updateTrackingHUD`·`_rebaseAllFromNow`·`checkArrivalAlerts` 등)와 호출부 제거(약 570KB 감소). 옛 지하철 탭 알림 테스트(`_bgArrivalNotify`) 삭제. 아래 '남겨둔 것'은 1차 시점 기록이며, 남은 `S.route` 참조는 약 90곳(대부분 `startTracking`·`_doArrival`·`startApiPoll` 체인 안쪽).
- **(1차 기록) 남겨둔 것**: `S.route` 가 null 인 운영 환경에서 사실상 휴면인 "지하철 탭 관제" 서브시스템(`startTracking/_doArrival/startApiPoll/detectBoardingState` 등). `_updateTrackingHUD`, `advanceToNextStation`, `_rebaseAllFromNow` 등 13개 가드 함수를 지우면 12곳의 호출이 남아 끊어지므로(여러 살아있는 함수와 얽힘) 되돌렸다. 지우려면 진입점부터 호출 체인 전체를 한 번에 걷어내야 한다.
- 테스트는 단독 실행 권장(병렬 시 타이밍 flake).
- **3차(2026-10-09)**: 숨김(display:none !important) 영역 `#boardSection`의 버튼(toggleTracking/manualBoard/stopTracking)과 한 번도 열리지 않는 모달 `#boardConfirmModal`·`#boardAskModal`이 관제 체인(`startTracking`→`_onGPSUpdate`→`_doArrival`→`onStationArrival` 등)의 유일한 진입점이었음을 확인 → 해당 onclick/모달 제거 후 도달 불가가 된 함수 52개(`startTracking`, `_onGPSUpdate`, `_doArrival`, `renderMap`, `checkRouteOperating`, `calcOptimalDeparture` 등) 제거. 이제 `S.route` 는 조건식 읽기 몇 곳에만 남음. 검증: 12개 스위트 전부 통과 + 무작위 클릭 1,600회 이전 버전과 오류 집합 동일(0건).

### 알림 중복 정리 (2026-10-09, YJ: "출퇴근 알람이 두 번씩 온다 / 같은 시간에 두 번 올 필요 없다")
- **출퇴근 브리핑**: 같은 시각에 ①요일 반복 OS 예약(9110+d·9120+d) ②'정확한 시각' OS 예약(9101·9102) ③앱이 켜져 있을 때 `_cmTick` 이 모두 울렸다. → 반복 예약 폐지, '정확한 시각(at)' 예약만 앞으로 28일치(선택한 요일만) 걸어 둔다(id 9200+i 출근 · 9300+i 퇴근). 앱 시작 4초 뒤와 앞으로 돌아올 때(30분 간격 제한) 다시 채운다. 예전 id 는 취소 목록에 남겨 기존 설치본의 반복 예약도 지운다. `window._cmOsOk===true` 면 `_cmTick` 은 보내지 않는다(웹·예약 실패 때만 직접 발송).
- **하차 10분 전 추천**: 앱을 보는 중에는 팝업+상단 알림이 같이 떴다 → 앱 화면을 보는 중이면 팝업만, 아니면(화면 꺼짐·다른 앱 위) 상단 알림만. PiP 는 코드째 제거했다(아래 PiP 제거 항목). 정책상 '조용히'인 알림이 `navigator.vibrate` 로 울리던 것도 제거(`showNotification` 맨 위 `_vibrateFor` 한 곳에서만 정책대로 울림).
- **환승·하차 알림**: 한 번의 판정에서 둘이 겹치면(환승역과 목적지가 가까울 때) 가장 급한 하나만 보내고 나머지는 보낸 것으로 처리.
- 브리핑 본문의 '피크 시간대' 중복 문구 제거. `_initLocalNotifications` 한 번만 초기화(탭 리스너 중복 방지).
- 28일 넘게 앱을 한 번도 안 열면 예약이 끊긴다(앱을 열면 다시 채워짐).

### PiP(작은 요약 화면) 제거 (2026-10-09, YJ: "pip 죽이고 오버레이 했잖아")
- `_PIP_FEATURE=false` 로 꺼 둔 PiP 의 화면·네이티브 신호·설정 UI 를 코드째 삭제: `_pipEnabled/_pipSetEnabled/_pipEl/_pipPaint/_pipRecoPaint/_pipFit/_pipWant/_pipGrow/_pipSizeOpts/_pipNative/_pipNativeSync/_pipOnResize/_pipSyncToggle/_pipPreview/_pipShow/_pipHide/_pipCheerPaint/_pipMinText`, 관련 상수·리스너·타이머, 설정의 숨김 HTML(주석 처리돼 있던 스위치·미리보기).
- **남긴 것(오버레이가 같이 쓴다)**: `_pipTrip*`·`_pipHasRoute`·`_pipHereIdx`·`_pipStations`·`_pipData`·`_pipClampText/_pipClampLines`·`_pipReco*`(오버레이 3째 줄 추천)·`_arrPipText`·`_pipArmNow`·`_pipIsRealName`·`_pipResultDestName`. 이름만 pip 일 뿐 오버레이·알림·남은시간 계산이 쓴다.
- 1초 감시 루프는 이름을 `_pipTick/_pipTickLoop/_pipWatchTimer` → `_ovlTick/_ovlTickLoop/_ovlWatchTimer` 로 바꾸고, 하는 일을 `_ovlSync()`+`_ovlKeepAliveSync()` 둘로 줄였다(오버레이 갱신·백그라운드 깨우기는 이 루프가 맡는다).
- 네이티브 PiP 는 다음 항목("깨끗하게 정리")에서 걷어냈다.

### 깨끗하게 정리 (2026-10-09, YJ: "확인하고 깨끗하게 정리해줘")
- **앱(www/index.html)**: 어디서도 읽히지 않는 최상위 변수 70개와 함수 3개, 어떤 요소·클래스·토큰에서도 쓰이지 않는 CSS 규칙 209개(@keyframes 포함) 삭제. 6,343,457 → 6,307,758 자. 방법: acorn 으로 사용처 분석 + 동적 클래스(접두어 조합) 검사 + 화면 캡처 비교(홈·노선도·경로 결과 동일).
- **네이티브**: `native/PipPlugin.java` 삭제, 워크플로에서 `registerPlugin(PipPlugin.class)`·`onUserLeaveHint`·`onPictureInPictureModeChanged`·미사용 import 제거. 매니페스트 패치는 `resizeableActivity="true"` 와 configChanges(폴드 화면 변화)만 남김(`supportsPictureInPicture` 는 더 넣지 않음). **APK 설치 후 오버레이·알림·폴드 화면 전환을 실기기에서 한 번 확인할 것**(네이티브는 이 환경에서 테스트 불가).
- **저장소**: PiP 설치 안내였던 루트 `README.md` 삭제(내용이 현재 구조와 맞지 않음).
- **일부러 남긴 것**: `window.median_back_pressed`(외부 Median 브리지가 호출), 이미 정의돼 있지 않던 `rmSuggest` 핸들러(기존부터 있던 것이라 건드리지 않음).
- 검증: 누락 식별자 신규 0건(기준 대비), 스크립트 블록 12개 문법 통과, 테스트 13개 스위트 전부 통과(ride_evidence 62, ride_eta 68 포함), 무작위 클릭 3시드 오류 0.

### 빌드 전 테스트 + 조용히 실패하던 호출 정리 (2026-10-09)
- **CI**: `.github/workflows/build-apk.yml` 에 `test` 작업 추가 — 테스트 14개를 파일별 머신에서 돌리고, 하나라도 실패하면 `build`(APK)가 실행되지 않는다. 테스트 파일은 `test/helpers/pw.js` 로 Playwright 를 불러 로컬(/opt)·CI 양쪽에서 돈다. 새 테스트 파일을 만들면 워크플로의 `matrix.file` 목록에도 넣을 것.
- **정의된 적 없는 이름을 부르던 곳**(정의되지 않은 식별자 110 → 점검): 대부분은 브라우저·Capacitor 전역이거나 `window.x=` 로 만든 전역(오탐). 진짜 문제는 아래 셋.
  - `_metroNextTrainInfo`(노선도 경로 AI 브리핑의 '다음 열차'): 방향 판정이 한 번도 정의된 적 없는 함수를 불러 항상 '하'였다 → 경로 카드와 같은 `_ttSegDir` 로 교체(수정함).
  - `_stopsParamOk`: 거리 검사가 `_hav`(없음)라 try/catch 에 삼켜져 400m 검사가 항상 건너뛰어졌다 → `_distM` 으로 교체(수정함).
  - **(→ 아래 '다음 열차 엔진 이전'에서 TAGO 지하철 코드째 삭제)** `tagoGetNextDep` 이 `_tagoFindNext`(없음)를 불러, TAGO 시각표를 받은 뒤 예외 → 5회 누적 시 TAGO 조회 자동 비활성화. 고치면 실서버 TAGO 호출이 늘어나고 이 환경에서 검증할 수 없어 보류. 쓸지 말지 결정 필요(쓰려면 '정렬된 분 목록에서 baseMin 이상 첫 값' 함수 하나 추가).
  - 남겨둔 무해한 죽은 가드: `typeof closeWriteSheet/clearRoute/clearRouteHighlight==='function'`(정의 없음 → 그냥 건너뜀), `_ttNorm` 대체 람다.

### 지하철 '다음 열차' 계산을 엔진으로 이전 (2026-10-09, YJ: "엔진으로 다 옮겨서 계산은 엔진이 그림은 앱이 그리기로 했잖아")
- **원칙 그대로**: 시각표 데이터·방향 판정·다음 열차 계산은 앱에서 전부 지웠다. 앱은 엔진이 준 값을 그리기만 한다. (앱 −215KB)
- **엔진(route-v2 s11, `route-v2-2026-10-09s11`)** — 소스는 `engine/next-train.js`(계산), `engine/next-train-data.js`(인천 1·2호선 시각표 [차분 압축]·지방 노선 역순서), `engine/next-train-worker.js`(Worker 연결부). `tools/route-speed/patch_nexttrain.js` 가 route-v2 에 앵커 기반으로 끼운다(make.sh 에 포함).
  - `/route-v2-app` 응답의 지하철 구간마다 `ttWaitMs`(다음 열차까지 기다리는 시간, ms; 0~30분일 때만)·`nextTrain`({found,depMin,firstMin,dir}) + 응답에 `ntVer`(시각표 번들 버전). 대기는 앞 구간 대기가 뒤 구간 시각에 이어지게(앱이 합산) 계산한다 — 옛 앱 타임라인과 같은 식.
  - `&bf=1` 쿼리: 앱이 '예상 시각' 모드(기준시각을 직접 고름)일 때 막차 뒤 보정(svcWarn.shift)을 대기 계산에 쓰지 않게 알린다(옛 앱 규칙).
  - `GET/POST /next-train` — `op=board`(승차역에서 atMin 이후 첫 열차 + 방향키) · `op=times`(그날 방향별 출발 분 배열) · `op=info`(첫차/막차 안내) · `op=fwd`(실시간 도착정보 열차가 내 진행 방향인지). POST `{items:[…]}` 는 한 번에 최대 20건.
  - `/ride-eta` 가 `boardInfo:{boardIdx,line,from,to}` 를 받으면 시각표를 엔진이 채운다(옛 `timetable` 이 같이 오면 그걸 우선).
  - 시각표 번들은 gildongmu-tt(`/tt`)에서 받아 KV(`nt:bundle:v1`, 6시간)에 둔다 — **gildongmu-tt 워커는 계속 필요**하다(시각표를 고치면 그 워커만 재배포, 엔진은 최대 6시간 안에 반영). 못 받으면 경로는 그대로 나가고 값(`ttWaitMs`·`nextTrain`)만 빠진다 — 앱은 대기 0 으로 그린다.
  - **배포 순서**: 엔진(s11)을 먼저 배포 → 그 뒤 새 APK. 새 앱 + 옛 엔진이면 지하철 승차 대기가 0 으로 그려진다(오류는 없음). 옛 앱 + 새 엔진은 문제 없다(새 필드를 무시).
- **앱 변경**: ① 경로 변환이 구간의 `ttWaitMs`·`nextTrain` 을 싣는다 ② 타임라인은 `ttWaitMs` 를 더해 그린다 ③ 브리핑 '다음 열차'(`_metroNextTrainInfo`)는 첫 구간의 `nextTrain` 을 옮긴다(탐색 90초 후엔 엔진에 지금 기준으로 다시 묻고 다음 브리핑부터 반영) ④ 승차 시각 재조회(`_boardNextDepTable`/`_boardNextDep`/`_resyncBoardToNextTrain`/`_resolveTrainDepartMs`)는 `/next-train` 비동기 ⑤ 실시간 열차 방향 판정은 `_ntForward`(엔진 `op=fwd`, 결과 기억) ⑥ `/ride-eta` 로는 `boardInfo` 만 보낸다 ⑦ 예상 시각 모드면 요청에 `&bf=1`.
- **앱에서 지운 것**: `_REAL_TT/_GIMPO_TT/_INCHEON_TT/_BUILTIN_TT/LINE_SCHEDULE/_REAL_SEG/_TT_ORDER_HARD` 데이터와 `_ttSegDir/_ttNextDepForSeg/_ttOfficialTimes/getNextDepartureMins/_realNextDep/_incheonNextDep/_gimpoNextDep/_genNextDep/_ttDerivedTimes/_ttOrderOf/_rtArrForward/_boardDirKey` 등 계산 함수, 시각표 번들 내려받기(`_ttApplyBundle/_ttHydrate/_ttFetchBundle`, localStorage `ttBundle`), `loadTimetable`(timetable.json), TAGO 지하철 시각표(`tagoGetNextDep`·`_htlTagoWarm`; 버스용 TAGO 는 그대로).
- **달라진 점(의도)**: ① 환승 후 구간의 승차역을 '그 구간의 진짜 첫 역'으로 본다(옛 앱은 중복 역 제거 때문에 2번째 역을 쓰는 경우가 있었다) ② 날짜 구분(평일/휴일)은 '탐색 요청 시각' 기준(옛 앱은 그릴 때의 기기 시각) ③ 상세 화면의 역별 시각(`_toggleDetailSec` 목록)은 앱의 실측 역간시간 대신 엔진의 `stopSec` ④ 탐색 후 5분이 지나 타임라인 기준이 기기 시계로 바뀐 경우, 대기(ttWaitMs)는 탐색 시각 기준 값 그대로(옛 앱은 그릴 때마다 다시 계산) — 이때는 어차피 재탐색을 안내한다.
- **검증**: ① `test/next_train_parity.ui.test.js` — 엔진 vs 옛 앱 계산(`test/fixtures/legacy_timetable.js`, 앱에서 지운 원본 그대로) 15만 건+진행 방향 1.5만 건 차이 0 ② `test/next_train_attach.ui.test.js` — 경로 4,000개(합성)+실제 엔진 응답 경로 990개의 구간별 대기가 옛 타임라인 계산과 같음, KV/fetch/`/next-train`/`/ride-eta` 모의 ③ `test/next_train_app.ui.test.js` — 앱이 엔진 값을 그리고(실제 엔진 코드가 `/next-train` 에 답함) 앱에 시각표 계산이 남지 않음 ④ 옛 앱 vs 새 앱 실제 응답 990회 렌더 비교(대기 737건 포함): 대기·총 소요·모든 시각 라벨 동일 ⑤ 엔진 s10 vs s11 전체 응답 70건 비교: 기존 필드 차이 0(새 필드만 추가).
- **못 한 것**: 실제 단말·운영 서버에서의 확인(샌드박스에서 workers.dev 접근 불가). 배포 후 확인: `/route-v2-app?...` 응답에 `ntVer`·구간 `ttWaitMs`/`nextTrain`, `/next-train?op=info&line=2호선&from=강남&to=역삼`.

### 시각표 번들 출처 (s13, 2026-10-09) — 중요
- route-v2 워커가 `gildongmu-tt.phg0643.workers.dev` 를 fetch 로 직접 부르면 **404** 가 온다(같은 계정 워커끼리 workers.dev 호출 제한; 브라우저·앱에서는 정상). s11/s12 는 이 때문에 값이 안 붙었다.
- s13 부터 번들(`gildongmu-tt` 의 TT_BUNDLE, tt-2026-09-06)을 엔진에 **내장**(`engine/next-train-tt.js`, 생성: `node tools/route-speed/gen_nt_tt.js <번들.json>`). 우선순위: KV(`nt:bundle:v1`) → 서비스 바인딩 `env.TT_SVC` → 내장본.
- gildongmu-tt 시각표를 새로 배포하면: 새 번들 JSON 을 위 스크립트로 다시 내장하고 엔진을 다시 배포한다(또는 route-v2 에 서비스 바인딩 `TT_SVC` → gildongmu-tt 를 연결하면 엔진 재배포 없이 6시간 안에 반영된다).
- 확인: `GET /next-train?op=info&line=2호선&from=강남&to=역삼` 응답의 `ver`(번들 버전)·`src`(embed|kv|svc).

### 시각표 확장 (s14, 2026-10-09) — 수도권 광역·지방 도시철도 역별 시각표
- 번들(`engine/next-train-tt.js` 에 내장)에 **520역** 추가: 신분당선·수인분당선·에버라인·경의중앙선·GTX-A·서해선·경춘선·경강선·의정부선·우이신설선(TAGO), 대구1~3·대전1·광주1·신림선·공항철도(KRIC, D1 `kric_tt`), 부산1~4호선(부산교통공사 웹). 서울 1~9호선 등 기존 기록은 그대로(`RT[key]` 가 이미 있으면 건드리지 않음).
- 출처·수집 도구(모두 GitHub Actions 수동 실행, 결과는 orphan 브랜치):
  - TAGO: `collect-subway-tt.yml` (tools/collect-tt/collect.js, 비밀 TAGO_KEY) → `data/subway-tt`
  - KRIC(D1 내보내기): `export-kric-tt.yml` → `data/kric-tt`
  - 부산: `collect-busan.yml` (tools/collect-tt/busan.js; POST view.do 에 `updown=0|1` 로 양방향, 행을 파싱해 저장) → `data/busan-tt`
  - 가져오기: `git fetch -q origin +data/<이름>:refs/remotes/origin/<이름>` (force-push 라 `+` 필요) → `git show origin/<이름>:<파일>`
- 변환: `node tools/collect-tt/build_tt.js <기존번들.json> <출력.json> --tago a.json b.json --kric k1.json k2.json --busan busan.json` → `validate_tt.js`(방향 일관성·낮 시간 대기시간) → `node tools/route-speed/gen_nt_tt.js <출력.json>` 로 내장 → 엔진 빌드(make.sh; deploy/speed 의 patch_*.js 는 repo tools/route-speed 것으로 먼저 복사).
- 번들 형식 확장: `_REAL_TT[노선|역] = {D:평일, W:일·공휴일, S:토요일(자료 있을 때만)}`; 엔진은 토요일에 S 가 있으면 S, 없으면 W. `_TT_ORIENT[노선]={order:[역…], fwd:'상'|'하'}` — 'order 번호가 커지는 쪽으로 가는 열차'의 방향 키. 있으면 `_ttSegDir` 가 시각표 상관(xcorr) 대신 이것으로 방향을 정한다(밀집 노선에서 xcorr 가 불안정).
- 알려진 빈칸(엔진은 파생/격자 시각으로 대체): 수인분당 청량리·신길온천, 경의중앙 지평·문산(토)·운천·임진강, 경춘 광운대, 대전 토요일 자료 없음(일요일 대용), 경의중앙은 갈라지는 노선이라 방향을 xcorr 로 정함.
- 시각표는 스냅샷(2026-10-09). 개정되면 위 절차로 다시 수집·내장·배포하거나 TT_SVC 바인딩 사용.

### 시각표 분기 자동 갱신 (s15) — `.github/workflows/refresh-subway-tt.yml`
- 자동 실행: 1·4·7·10월 3일 03:17 KST(cron `17 18 2 1,4,7,10 *` UTC). 수동 실행 시 `dry=true` 면 커밋·KV 쓰기 없이 보고서(Actions 요약)만.
- 흐름: 내장 번들 꺼내기(`extract_embed.js`) → TAGO(10개 노선, `LINES`)·KRIC(D1 `PAIRS`)·부산 수집 → `refresh.js` 가 관리 대상 21개 노선(MANAGED)만 다시 만들어 **달라진 역만** 반영 → 달라졌으면 ① `engine/next-train-tt.js` 재생성·시험·main 커밋 ② **KV `nt:bundle:v1`(route-v2-rows-cache)에 전체 번들 PUT** → 엔진은 재배포 없이 최대 1시간 안에(KV cacheTtl 3600) 새 시각표 사용.
- 안전장치(노선 단위, 걸리면 그 노선은 옛 기록 유지 + GitHub 이슈 자동 생성): 역 수 90% 미만 / 옛 평일 20편 이상 역 중 절반 미만으로 준 역이 30% 초과 / validate_tt 방향 검증이 옛것보다 나빠짐. 새 자료에 없는 역은 옛 기록 유지. 변경이 없으면 버전도 안 올림.
- 엔진 규칙(s15): KV·서비스 바인딩 번들의 `version` 이 내장본보다 사전순으로 작으면 무시하고 내장본을 쓴다(오래된 KV가 새 내장본을 가리지 않도록). 버전 문자열 `tt-날짜+tago-날짜`.
- KRIC 쪽은 엔진이 D1 `kric_tt` 를 크론으로 갱신해 두는 값을 읽는다(별도 갱신 불필요). MANAGED 밖(서울 1·2·4~9호선, 인천, 김포)은 자동 갱신 대상이 아니다 — 아래 '서울·인천·김포 시각표 점검' 참조. 실행 주기는 이후 **매달 3일**로 늘렸다(달라진 게 없으면 아무것도 안 바뀐다).
- 번들 형식 기능(_TT_ORIENT·S)은 엔진 s14 이상이 필요하다 — 엔진 배포 전에 KV 에 새 형식 번들을 올리지 말 것(force 도 엔진 s15 배포 확인 뒤에만).
- 필요한 시크릿: TAGO_KEY, CF_API_TOKEN(D1 읽기 + Workers KV 쓰기), CF_ACCOUNT_ID. KV 권한은 `kv-probe.yml` 로 확인 가능.
- 코레일(KRIC) 보충: TAGO 에 없는 역(신길온천·광운대 등)은 `--kric-fill`(FILL_MAP K1→수인분당선, K2→경춘선, K4→경의중앙선)로 채우고, 방향은 TAGO 종착역 U/D 다수결 + 몇 곳(HAND)만 지리로 직접 지정.

### 공휴일 단일 출처 + 매일 자동 갱신 (s16, 2026-10-09) — `.github/workflows/refresh-holidays.yml`
- **왜**: 엔진·앱에 공휴일 목록이 따로따로 하드코딩돼 있었고 틀렸다(2026 노동절 5/1·제헌절 7/17 누락 — 2026년부터 둘 다 공휴일, 5/25·8/17 대체, 6/3 지방선거 등).
- **구조**: `engine/holidays.js`(단일 출처) → 다음열차(`ntDayInfo`), KTX(LD) 요일 구분, 버스 배차·지하철 주말 판정(`holDowKST`), 앱(`GET /holidays`)이 모두 이걸 쓴다. 데이터 우선순위: KV `nt:holidays:v1` → 내장(`engine/holidays-data.js`). KV가 내장보다 옛것(asOf)이면 무시. 내장본이 없는 해는 고정 양력 공휴일만 인식.
- **자동 갱신(매일 03:40 KST)**: A=정부 특일 API(가중 3, `TAGO_KEY` 그대로 사용 — data.go.kr '특일 정보' 신청 완료), B=Nager.Date(1), C=규칙 계산(2, `tools/holidays/rules.js`: 양력 고정+음력 `Intl` chinese+대체공휴일 법규). 공휴일 = 찬성 ≥2 이고 찬성 > 반대. A가 '완전'하면 `verified`, 아니면 `provisional`. 고정 공휴일 누락·14개 미만·독립 출처 2개 미만이면 이전 자료를 유지하고 이슈("공휴일 자동 갱신: 확인 필요")로 알림. 바뀌면 KV 쓰기(+읽기검증) → 내장본(`holidays.json`, `holidays-data.js`, `www/index.html` HOL_BUILTIN 블록)을 main에 커밋.
- **앱**: `_holName(y,m,d)` — 내장값 + `/holidays`(6시간마다, 로드 2.5초 후, 화면 복귀 시) 캐시 `gdm_hol_v1`.
- **수동 도구**: `node tools/holidays/make_initial.js; gen_embed.js; gen_app.js` (초기값 재생성), 워크플로 `dry` 입력으로 시험 실행.
- **테스트**: `test/holidays.test.js`, `test/holidays_decide.test.js`, `test/next_train_attach.ui.test.js`(앱 내장 공휴일 = 엔진 공휴일, 2026~2028 전 날짜).
- **빌드**: `tools/route-speed/patch_*.js` 를 `deploy/speed/` 로 복사한 뒤 `make.sh`. s16 = 이 모든 것 + 신길온천·광운대 시각표 + '옛 KV 번들 무시' 규칙.
- **미해결/주의**: board-writer(대시보드 배포 서버)에 별도 공휴일 목록이 있으면 `/holidays` 를 부르도록 바꿔야 함(대시보드 배포 필요). 2028년은 정부 API 미공표라 `provisional`.

### 서울·인천·김포 시각표 점검 (s16 이후, 2026-10-09) — 왜 서울 3호선만 자동 갱신인가
- **수집**: `collect-covered-tt.yml`(수동; `COVERED_MODE=1 node tools/collect-tt/collect.js`, 역 ID 접두로 노선을 가림 — TAGO 노선 이름이 '1호선'처럼 도시 구분이 없다. MTRS1<숫자>=서울교통공사 1~8, MTRS99=9호선, MTRKR<숫자>=코레일 구간, MTRGMG=김포, 인천은 노선 이름 '인천1호선' 등). `OUT_DIR` 로 출력 폴더를 바꿀 수 있다.
- **대조**(`tools/collect-tt/compare_covered.js`): 지금 번들과 TAGO 를 역·요일·방향별로 ±1분 허용 짝짓기로 비교(두 자료는 같은 원본이라 초 단위 버림 차이로 ±1분 다르다). 실측 일치도(평일/휴일): 3호선 .95/.96, 5호선 .98/.98, 6호선 .95/.95, 8호선 .94/.95, 인천1호선 .97, 김포 .95/.99 → 같은 원본. 1호선 .59/.63(갈라지는 선로), 4호선 .64/.86, 9호선 .67/.66, 인천2호선 .50 → 차이 큼. **2·7호선은 TAGO 에 일요일 자료가 아예 없다**(03 코드 빈 응답), 토요일(02)은 서울 전 노선 없음.
- **방향이 핵심**: `NT_STNORDER`(앱 역 목록)의 서울 노선 순서는 선로 순서가 아니다. 방향 힌트(`_TT_ORIENT`)는 선로 순서가 확실해야만 맞다. `build_tt.js` 가 번들의 `_REAL_SEG`(실측 인접)로 TAGO 역들의 이웃 그래프를 만들어 '한 줄 경로'(`physicalPath`)나 '첫 역에서 바깥으로 뻗는 나무'(`outwardTreeOK`)일 때만 서울 노선에 힌트를 만든다. 역 ID 순서가 선로 순서와 다른 노선이 있다(7호선 석남→장암 끊김, 8호선 별내선 뒤섞임, 9호선 노량진 위치, 4호선 초지/신길온천). `orient_audit.js` 로 기존 힌트를 점검했고 s14 때 넣은 노선들은 모두 이상 없음.
- **결론**: 서울 3호선만 `refresh.js` 의 MANAGED 에 넣었다(TAGO 일치 .95, 선로 순서가 `_REAL_SEG` 로 43/43 확인, 새 데이터로 바꾸니 방향 판정 오류가 0 — 옛 번들은 종점역에서 방향 라벨이 거꾸로이고 인접 역쌍 2/43 이 같은 방향으로 나왔다). 나머지는 TAGO 로 통째 교체하면 방향 검증(`validate_tt`)이 나빠지거나(5·8·9호선) 일요일 자료가 없어(2·7호선) 자동 교체하지 않는다.
- **감시**: `watch-covered-tt.yml`(매주 월요일 04:10 KST) → `tools/collect-tt/drift.js` 가 나머지 노선의 일치도를 기준선(`drift-baseline.json`)과 비교해 0.1 넘게 떨어지거나 TAGO 역 수가 줄면 이슈 '시각표 달라짐 감시: 확인 필요'를 만든다(바꾸지는 않음).
- **인천·김포는 별도 표**: 인천1·2호선은 엔진 내장 `NT_INCHEON_TT`(`test/fixtures/incheon_tt.json` → `tools/route-speed/gen_nt_data.js`), 김포는 번들 `_GIMPO_TT`. `_REAL_TT` 에 같은 노선을 또 넣으면 두 표가 겹치므로 넣지 않았다.
- 버전 문자열: 같은 날 두 번 바뀌어도 `…2026-10-09.2` 처럼 뒤에 번호를 붙여 사전순으로 커지게 한다(엔진은 내장보다 작은 KV 번들을 무시).
- 앞으로 할 수 있는 것: 7호선(일요일 자료를 다른 출처에서 구하면), 5·6·8·9호선(`outwardTreeOK` 를 잡음 있는 `_REAL_SEG` 에도 견디게 고치고 8호선 별내선 U/D 라벨 확인), 2호선(고리라 `_TT_ORIENT` 모델이 맞지 않음).
- **적용 상태 (2026-10-09 저녁)**: 3호선 TAGO 데이터 + 방향 힌트가 저장소 내장본(`engine/next-train-tt.js`, 버전 `…2026-10-09.2`)과 KV(`nt:bundle:v1`)에 올라갔고 라이브(s16)가 `src:"kv"` 로 읽는다. 확인: 대화→마두=하행, 일원→경찰병원=하행(옛 번들은 둘 다 상행으로 틀렸음).
- **주간 감시 오탐 방지**: 첫 실행이 갱신 워크플로와 동시에 TAGO 를 두드려 호출이 막혀(`UND_ERR_CONNECT_TIMEOUT`) 4·5호선이 '떨어졌다'고 잘못 알렸다(이슈 #2, 닫음). 이제 ① TAGO 를 쓰는 워크플로(`refresh-subway-tt`, `watch-covered-tt`, `collect-*`)는 `concurrency: tago-collect` 로 한 번에 하나만 ② `drift.js` 는 수집 실패 2% 초과·TAGO 쪽 빈 비율 5%p 증가·TAGO 역 수 감소면 '판정 보류'. TAGO 가 통째로 먹통이면 `refresh.js` 의 안전장치(역 수 90% 미만 등)가 옛 기록을 지킨다.
- **갱신 워크플로의 시험 단계**는 Playwright 가 필요하다(변경이 있을 때만 돈다 — 처음 force 실행에서 브라우저 미설치로 실패해 고침).
- **앱이 지원하는 33개 노선 중 시각표 역 누락**: 대구1(5), 대구2(4), 광주1(4), 대전1(3)역 — `NT_STNORDER`(앱 역 목록)와 KRIC 역 이름이 달라서다(대구1 목록에 2호선 역이 섞여 있음 등). 엔진 시각표 문제가 아니라 앱 역 목록(STNDB) 쪽 정리가 필요하다.

### 서울 4·5·6·9호선도 자동 갱신으로 (2026-10-09 밤) — KRIC 사용
- **발견**: KRIC(우리 D1 `kric_tt`, 엔진 크론이 매일 갱신 — S1:1~8·S9:9·KR:1/3/4·NU·GU·IC·GM 등)와 TAGO 는 서로, 그리고 옛 번들과도 같은 원본(±2분)이다. 문제는 옛 번들의 **방향 라벨**: 노선·역마다 뒤집혀 있어 엔진 `segDir` 가 인접 역쌍의 25~30%(5·9호선 실측)에서 같은 방향을 양쪽에 답하거나 못 정했다. 새 자료는 라벨이 일관(KRIC: 도착역 코드가 이 역보다 크면 '하')이고 역 코드 순서가 선로 순서라 `_TT_ORIENT` 힌트를 만들 수 있다 → 모호 0%, 먼 거리 쌍 오류도 0(옛 번들은 소수파 10~30%).
- **채택 규칙**: 서울 노선은 힌트를 만들기 전에 `orient_audit.js` 로 번들의 `_REAL_SEG`(실측 인접)와 대조 — 어긋난 이웃쌍이 2개 이하이고 5% 이하일 때만(갈라짐·자료에 없는 역 정도). 통과: 3호선(TAGO) 0/43, 4호선 2/50(초지가 `_REAL_SEG` 에 없음), 5호선 2/55(마천·하남 갈라짐), 6호선 0/32, 9호선 0/37. 6호선은 응암 순환 역(응암·역촌·불광·독바위·연신내·구산)을 힌트 순서에서 빼고(`ORIENT_EXCLUDE`) 그 역들은 시각표 상관으로 둔다.
- **MANAGED**(refresh.js): 서울 3(TAGO)·4·5·6·9(KRIC) + 기존 20개. 갱신 워크플로 `PAIRS` 에 `S1:4,S1:5,S1:6,S9:9,KR:4,NU:4` 추가. 감시(`drift.js`)에서는 이 노선들을 뺐다.
- **아직 아닌 노선과 이유**: 1호선(갈라짐 10곳 어긋남·코레일 코드 혼재), 2호선(순환선·일요일 자료 없음), 7호선(일요일 자료 없음 + 코드 순서가 석남→장암에서 끊김), 8호선(별내선 코드 어긋남 5곳), 인천·김포(별도 표). 7·2호선은 KRIC(S1:7, S1:2)에도 휴일(9) 자료가 없다 — 같은 원본.
- 대조 허용 오차: ±1분 → ±2분 (9호선은 도착/출발 시각 차이로 2분까지 벌어진다). 감시 기준선도 새로 만들었다.

### 지방 노선 역 목록 정정 + 공휴일 표 통일 + 엔진 s17 (2026-10-09 밤)
- **역 목록 정정**: 대구1(23→35역)·2(23→29)·3(21→30)·광주1(21→20)·대전1(23→22). 앱의 옛 목록은 2호선 역이 1호선에 섞이고(죽전·감삼·두류·내당), 없는 역이 많고, 이름이 바뀐 역(대공원→수성알파시티)·엉뚱한 역(죽곡·태평로·벤처밸리·서광주·용산·시청·광주터미널·용운·대전시청·봉명)이 있었다. 이제 KRIC·TAGO 시각표 역 이름과 100% 일치(검증: 번들 `_REAL_TT` 키와 1:1).
- **좌표 출처**: 공공데이터포털 15093755 「국가철도공단_도시광역철도_역사정보」= 철도 데이터 포털(KRIC) 파일데이터 `전체_도시철도역사정보_20260630.xlsx`(기준 2026-06-30). 받은 방법: `tools/station-coords/probe.js`(워크플로 `probe-station-coords.yml`, 수동) — `https://data.kric.go.kr/rips/dataset/download.file?type=filedata&id=32&operation=1`. 이 자료의 좌표를 `tools/station-coords/regional_coords.json` 에 남기고 `www/index.html` 의 지방 역(`_REGIONAL_STNS`)에 반영. (ODsay 저장본·OpenStreetMap 과 대조해 보니 평균 수십 m 안에서 일치했지만, 최종은 공식 자료를 썼다.)
- **순서 규칙(중요)**: 앱 `_REGIONAL_STNS` 순서 = 엔진 `NT_STNORDER` 순서 = KRIC 역 코드가 커지는 방향(= 하). 광주1호선은 녹동→평동. 앱과 엔진의 방향 판정이 이 순서를 같이 쓰므로(`next_train_parity` 시험이 잡아냄) 한쪽만 바꾸면 방향이 뒤집힌다.
- **KRIC 방향 판정 보정**(`build_tt.js`): 대구1호선 중앙로의 KRIC 역 코드가 3140 이라(나머지는 0115~0149) '코드가 큰 쪽으로 가는 열차=하' 규칙이 모든 열차를 상으로 분류하고 방향 힌트에서도 맨 끝으로 밀렸다. `ORDER_FIX`(대구1·2·광주1·대전1 = `NT_STNORDER`)의 선로 순서로 비교하도록 고침 — KRIC·TAGO 두 경로 모두.
- **공휴일**: 엔진(`route-v2-worker.js`)에는 `LD_HOLIDAYS`(장거리 시간표) 한 곳뿐이었고 `patch_nexttrain.js` 가 이미 `holIs` 로 바꿔 준다. 두 번째 표는 게시판 글쓰기 워커 `board-writer/index.js` 의 `HOLIDAY_NAMES`(2026·2027만) — 이제 시작·크론마다 엔진 `/holidays` 를 받아(6시간 캐시, 4초 시간 제한) 받은 자료에 있는 해는 그것만 쓰고, 못 받으면 옛 표로 대체. 배포는 board-writer 를 따로 Deploy 해야 한다(엔진 재배포와 별개). 저장소 `DullyYJ/route-v2` 커밋 `02f05f0`.
- **엔진 s17**: `NT_STNORDER` 변경 반영(버전 문자열만 s17). s16 대비 차이 = 위 데이터 + 내장 시각표 `.3`. 검증: 구문 검사, `/next-train` 13쌍(대구1·2·3, 광주1, 대전1 양방향) 방향 일치, 앱 시험(attach·parity·app·ride_eta·journey_e2e·latent_refs) 통과.
- **남은 것**: 위 시각표 변경(중앙로 방향 정정)은 갱신 워크플로(`refresh-subway-tt.yml`)를 한 번 돌려야 KV·내장에 반영된다.
- **route-v2 저장소 자동 배포 해제 (2026-10-09 밤)**: 저장소(`DullyYJ/route-v2`) main 푸시가 Cloudflare Workers Builds 로 route-v2 워커를 옛 소스(06f)로 덮어쓴 사고가 있었다. 연결(트리거 `b3bbe542-…`)을 `tools/cf/builds_triggers.js`(워크플로 `cf-builds-triggers.yml`, list/delete)로 끊어 지금은 푸시해도 배포되지 않는다(확인: 푸시 후 check-run 0, 라이브 s17 유지). 저장소의 `route-v2-worker.js` 도 운영 엔진(s17)과 같게 맞췄고 README 에 적어 두었다. 엔진을 새로 빌드하면 그 저장소 파일도 같은 것으로 바꿔 둘 것. 배포는 항상 대시보드에서 직접. 자동 배포를 다시 켜려면 대시보드 Builds 에서 연결(켜기 전 저장소 파일이 운영 엔진과 같은지 확인).

### 경의중앙선·7호선 방향 힌트, 인천·김포 검증 (2026-10-09 밤)
- **경의중앙선**: `build_tt.js` 의 `FIXED_ORDER`(고정 순서) + TAGO 일관성 97% 검사로 `_TT_ORIENT` 를 만든다. KRIC 정답 106쌍 모두 일치(시뮬레이션). 갱신 실행에서 내장에 반영.
- **7호선**: 시각표 자료는 그대로(일요일 자료 없음) 두고 방향 힌트(`_TT_ORIENT`)만 `tools/collect-tt/hints.js` 로 붙인다. KRIC 열차별 정차 순서(가장 긴 열차)를 선로 순서로 쓰고, KRIC 정답과 어긋나는 인접쌍이 늘거나 새로 틀리는 쌍이 생기면 그 쌍의 역을 순서에서 빼고 재확인(최대 6번), 끝내 나빠지면 안 붙인다. 결과: 어긋난 쌍 3→0(논현>학동, 면목>상봉, 먹골>태릉입구). `refresh.js` 5b 단계가 하고, 갱신 워크플로의 'KRIC(D1) 내보내기 — 방향 힌트용' 단계가 `kric-hint.json`(KR:1,S1:1,S1:7,IC:7)을 만든다(`OUT_FILE` 환경변수).
- **1호선**: 힌트를 시험했으나 개선 없음(어긋난 2쌍 = 신창>온양온천, 동인천>제물포: 끝 역 라벨이 반대) → 붙이지 않고 보고서에 '미적용'으로만 적는다. 1호선에는 KRIC 와 시각이 80% 미만으로 맞는 쌍이 74개 있다(소요산~의정부 구간 등) — 어느 쪽이 맞는지는 제3의 출처가 필요해 미해결.
- **8호선·2호선**: KRIC 와 방향 판정이 이미 모두 일치(틀림 0) — 바꿀 것 없음.
- **방향 힌트만 바뀌어도 '변경'** 으로 보고 버전을 올린다(엔진은 KV 번들을 `cacheTtl 3600` 으로 읽고 같은 버전이면 바뀐 줄 모른다).
- **인천1·2호선·김포**: KRIC(IC:I1, IC:I2, GM:G1) 출발 시각과 앱 표를 역·요일별로 맞춰 보니 인천1 99~100%, 인천2 99~100%, 김포 97~100%(±2분, 출발 시각만 비교; 종점의 도착 전용 행은 제외해야 맞는다). 즉 지금 표는 정답이다 — 갱신할 이유 없음. 토요일 자료는 KRIC 에도 없다(평일·휴일만).
- **2·7호선 일요일 자료**: KRIC·TAGO 에 없다. 후보 출처는 서울 열린데이터광장 「서울교통공사_역코드로 지하철 열차 시간표 검색」(OA-101, 1~8호선, 평일/토/일, 2026-10-09 갱신)이며 인증키(시간표용)가 필요하고 한국 IP 중계 경유가 필요할 수 있다. 키 확보 전엔 진행 불가.

### 서울 열린데이터광장 시간표 API 연결 + 종점 역 출발 시각 정정 (2026-10-09 밤)
- **API**: 「서울교통공사_역코드로 지하철 열차 시간표 검색」 `http://openapi.seoul.go.kr:8088/{KEY}/json/SearchSTNTimeTableByFRCodeService/{from}/{to}/{FR_CODE}/{WEEK_TAG}/{INOUT_TAG}/` — WEEK_TAG 1 평일·2 토·3 휴일(일), INOUT_TAG 1 상행·내선 / 2 하행·외선. 키는 GitHub Actions 시크릿 **`SEOUL_TT_KEY`**(일반인증키, YJ 등록). **GitHub Actions 에서 호출 가능**(Cloudflare 출구는 따로 시험 안 함 — 실시간 API 는 거부했음). FR 코드 = 2호선 201~243, 3호선 309~, 4호선 405~, 5호선 510~, 6호선 610~, 7호선 709~761, 8호선 804~. **1호선·9호선은 이 API 에 없다**(코드 100~899 훑어 확인 — 1호선 미해결은 그대로).
- **도구**: `tools/seoul-tt/probe.js`(시험), `collect.js`(1~8호선 298역×평일·토·일×상·하 = 약 29만 행, 약 4분; 키는 로그·결과에서 가림), `compare.js`(번들과 대조), `terminals.js`(종점 역 정정). 수동 워크플로 `probe-seoul-tt.yml`·`collect-seoul-tt.yml`(결과 브랜치 `data/seoul-tt`, `data/seoul-tt-all`). 갱신 워크플로(`refresh-subway-tt.yml`)가 매번 수집(실패해도 계속)해서 `refresh.js --seoul` 의 5c 단계가 종점 정정을 한다.
- **대조 결과**: 2~8호선 평일·일요일 모두 번들과 98~99% 일치(±2분). **토요일 시간표 = 일요일 시간표(100% 동일)** 라 토요일에 휴일 기록(W)을 쓰는 지금 동작이 맞다 — S 기록 추가 불필요. 2·7호선 일요일 자료는 이미 맞았다(출처 확인 완료).
- **종점 역 정정**: 번들의 종점 역 기록 일부에 '출발'이 아니라 들어오는 열차의 '도착' 시각이 들어 있었다(예: 7호선 장암 평일 05:48 = 도착, 실제 출발 05:35). 서울 시간표의 출발 시각(LEFTTIME)으로 그 역·요일·방향 키만 바꾼다. 조건: 서울 출발 행이 한 방향뿐(종점) · 번들도 한 방향 키뿐 · ±2분 일치 90% 미만 · ±12분 일치 80% 이상 · 편수 차이 8% 이내. 바꾼 곳(.6): 7호선 장암·석남, 8호선 별내·모란 등 8곳. KRIC 와도 일치해 7호선 '시각일치낮음' 2→0. 이미 맞는 곳은 건드리지 않아 멱등.
- **공휴일 → 게시판**: 같은 계정 워커끼리 workers.dev 로 부르면 404(진단 `bw_diag` k=holidays status 404). 그래서 갱신 워크플로(`refresh-holidays.yml`)가 D1 `holidays_live` 표에도 사본을 두고, board-writer 가 `env.DB` 로 읽는다. 배포 후 `bw_diag` 에 `ok:true, years:[2026,2027,2028]` 확인.

### 1호선 구간 시각표 KRIC 재작성 (2026-10-09 밤, 번들 .7)
- `tools/collect-tt/seg_fix.js`: 1호선 구간(연천~광운대, 광운대~구로, 구로~인천, 구로~신창)을 KRIC 출발 시각으로 다시 만든다(`refresh.js` 5b). 방향은 `north`(`northKey:'상'`)로 명시. 갈라지는 역(금천구청 등)은 정차 순서 밖 다음 역이 3% 넘으면 건너뛰고, 열차 10대 미만이면 건너뛴다. 광명·서동탄 지선은 새 어긋난 쌍(금천구청>광명)이 생겨 제외.
- 안전장치: 다시 만든 뒤 `hints.wrongPairs` 가 늘거나 새 어긋난 쌍이 생기면 되돌린다. 두 번째 실행은 '변경 없음'(멱등).
- 확인: 소요산>동두천 첫 열차 등 웹 시간표와 일치.

### 버스 운행시간 — '타는 시각' 기준 재탐색 + 막차 뒤 분류 정정, 엔진 s18 (2026-10-09 밤)
- **증상(YJ 제보, 인천 서구 아라동 → 구의, 23:15 출발)**: 버스만으로 총 113분, 타임라인 00:20~00:36인데 배너가 "버스이(가) 아직 운행 시작 전이에요 / 2000번(아직 운행 전) / 아래 시각은 버스 첫차 05:30 기준". 재현은 1700번(막차 22:30)으로 됐다 — 같은 종류.
- **원인 3가지**: ①엔진 그래프는 '출발 시각'에 운행 중인 노선만 넣고, 타는 시각 확인(`svcAtBoard`)은 경로를 다 고른 뒤 경고만 붙였다 → 타는 시각엔 끝난 버스로 경로가 나옴. ②`svcOffState` 가 자정 넘은 시각(막차 뒤)을 '첫차 전(before)'으로 분류. ③앱이 버스에도 "첫차 기준"이라 적었지만 엔진은 지하철만 첫차로 옮기고 버스 시각은 옮기지 않는다.
- **엔진(`tools/route-speed/patch_svcboard.js`, make.sh 에 추가, 버전 s18)**: ①`svcOffState` = 막차 끝난 뒤 경과 vs 첫차까지 남은 시간(원형)으로 가까운 쪽(after/before). ②`dijkstra` 를 감싸(`dijkstraRaw`) 결과에 버스 경고(`svcWarn` type=bus)가 있으면 그 노선을 막고(`G.svcBan`) 최대 8번 다시 탐색. 경고 없는 결과를 얻으면 그걸 쓰고(`svcRerouted:true`), 못 얻으면 원래 경로 + 경고(정직한 안내). 모든 `dijkstra` 호출(탭 전부·장거리 접근/이탈 포함)에 적용. `svcWarn` 버스 항목에 `rk`(노선 키)·`first` 추가.
- **검증**: 합성 시험 `tools/route-speed/test/svc_board.test.mjs <엔진.js>`(낮 경고 없음 / 23:20 출발 X노선 → Y노선 재탐색 / 대안 없음 → after 경고). s17 대비 무작위 질의 비교 — 16시: 420건 차이 0, 23:10·00:40: 버스 경고가 없던 결과는 전부 동일(차이 0), 경고가 있던 결과의 약 60~65%가 경고 없는 경로로 바뀜(나머지는 대안 없음). 밤에는 재탐색 때문에 탐색 시간이 늘 수 있다(질의당 약 2배, 경고 있는 질의만).
- **앱(`www/index.html`)**: `_svcModeText` 조사(버스가/지하철이), `_svcFootText` 신설 — "첫차 기준" 문구는 지하철에만, 버스는 엔진 state 그대로(before: 첫차 이후부터 탈 수 있어요·옮기지 않았어요 / after: 막차가 지난 시각이에요). 앱은 계산하지 않고 옮겨 적기만 한다.
- **배포**: 엔진 s18 파일을 Cloudflare 에서 Deploy(YJ).

### 게시판·실시간소통 로딩 단축 (2026-10-10)
- **원인(코드 추적, 실측 아님)**: ①board-writer `fetch` 가 모든 요청 앞에서 `holRefresh`(D1 왕복 3번)를 기다림 — 격리가 새로 뜨는 첫 요청이 그만큼 늦음. ②`ensureLineRoom` 이 격리마다 표 만들기 3번을 차례로 기다림. ③workers.dev 에서는 엣지 캐시(`caches.default`)가 동작하지 않는다(Cloudflare 문서: 사용자 지정 도메인에서만) → `/posts`·`/talks`·`/lroom` 의 '5~30초 캐시'가 사실상 없었고 6초 폴링이 매번 D1 로 감. ④`/lroom` 은 대화·지연 제보 집계(질의 3개)를 차례로, `/posts` 는 열 목록 조회 2개를 차례로 읽음. ⑤앱 호선 방은 첫 응답까지 '불러오는 중…'만 보임(게시판·전체 대화는 이미 사본이 있었음).
- **서버(`route-v2/board-writer/index.js`)**: 공휴일 읽기는 `ctx.waitUntil`(응답과 별개) · `ensureLineRoom` 은 batch 1번을 응답과 별개로 보내고 표가 없다는 오류가 나면 기다렸다 한 번 재시도 · `/posts`(15초)·`/talks`·`/lroom`(5초) 격리 메모리 스냅샷(글·제보·댓글 POST 때 비움) · `/lroom` 대화+집계 동시 조회, `lrAlerts` 두 질의 동시, `/posts` 열 조회 동시 · 댓글 표 색인 `idx_comments_post`(post_id, ts) 1회 생성. 시험: `test/board_writer_userposts.test.mjs`(16), 신규 `test/board_writer_speed.test.mjs`(쓰기 직후 읽기·메모리 캐시·표 없음 재시도).
- **앱(`www/index.html`)**: 호선 방을 열면 6시간 안에 받아 둔 사본(`lrc:<호선>`, 최근 60줄)을 먼저 그리고 새 글만 이어 붙임 · `/lroom` 요청 12초 제한(응답 없을 때 busy 가 안 풀리던 문제).
- **배포**: board-writer 는 대시보드에서 붙여 넣고 Deploy(YJ). 앱은 main push → APK.
- **미확인**: 실제 단축 폭은 이 환경에서 workers.dev 에 못 붙어 측정하지 못했다. 배포 뒤 앱에서 체감 확인.

### 게시글·댓글·실시간소통이 밤새 멈추고 문장이 깨지던 문제 (2026-10-10)
- **원인(D1 실측)**: ①무료 Gemini 키는 `gemini-2.5-flash-lite` 하루 약 20회뿐(이 키에서 2.5-flash·2.0-flash 는 404). 소통방 18개가 4시간치씩 미리 만드느라 오후 16시 한도 초기화 직후 16회를 써 버리고, 21:30경부터 다음 날 오후까지 429 → 글·댓글·소통방 모두 정지(템플릿 폴백은 6개월 중복 원장에 걸려 0개). ②temperature 1.15 가 flash-lite 에서 "치맥… 🍗… 🤤" 같은 말줄임표 조각을 만들었다.
- **서버(`board-writer/index.js`)**: 한도가 따로 잡히는 Gemma(`gemma-3-27b-it`, `-12b-it`)를 예비 모델에 추가, 소통방 대량 생성은 Gemma 먼저(`GEM_BULK_ORDER`) · gemini-* 는 24시간 `GEMINI_TALK_BUDGET`=8회까지만 소통방에 씀(나머지는 게시글·댓글 몫, 사용량은 bw_diag `gemuse`) · 400·403 도 다음 모델로 넘어감 · ListModels 로 이 키에서 쓸 수 있는 모델 탐색(bw_diag `gemmodels`, 3시간에 한 번) · temperature 0.9~0.95 · `parseJsonArr`(설명 문구가 붙어도 JSON 추출) · `aiJunk`(말줄임표 2개 이상·이모지 2개 이상·글자 없음 거름, 소통방·글·댓글 모두) · 소통방 미리 만드는 길이 4→6시간, 시간당 최소 9→6개, 한 번에 최대 60개 · 읽을 때도 AI 글 중 말줄임표 2개 이상은 숨김(`LR_HIDDEN_SQL`, 행은 지우지 않음, 이용자 글은 대상 아님).
- **시험**: `test/board_writer_gemma.test.mjs`(flash-lite 429 → Gemma 로 459개 생성, 깨진 문장 저장 안 됨, 기존 깨진 AI 글 /lroom·/talks 에서 숨김, 이용자 글 유지) + 기존 16개·speed 통과.
- **배포 뒤 확인**: `SELECT k,v FROM bw_diag WHERE k IN ('gemmodels','gemuse','linetalks') ORDER BY ts DESC LIMIT 10` — gemmodels 에 gemma 가 있고 linetalks.gem.model 이 gemma 인지. 이 키에서 Gemma 도 404/429 면 같은 정지가 반복되므로 Gemini 유료 전환(결제 설정) 또는 다른 키가 필요.
- **미확인**: 이 환경에서 Gemini API 에 직접 못 붙어 Gemma 가 이 키에서 실제로 응답하는지는 확인하지 못했다(모의 응답으로만 시험).

### 오버레이를 앱 경로 화면 모양으로 · 환승 합치기 엔진 s19 (2026-10-11 오후)
- **오버레이(`native/OverlayPlugin.java`, `www/index.html`)**: 검정 바탕 3칸(지나간 곳·현위치·다음) 대신 앱 경로 화면(타임라인)과 같은 **카드(테마의 `--card`) + 다섯 칸**(정류장명 · 노선 라벨 `931번`/`↔ 노선` 배지 · 점과 선 · 시각)으로 그린다. 현위치 칸(앱 화면처럼 둘째 칸, 끝에서는 뒤로 밀림) 글씨만 테마 글자색(밝은 테마에서 검정), 나머지는 `--sub` 회색. 현위치 점은 주황+은은한 테두리. **정류장명은 한 줄, 칸보다 길면 `…`** (`TextUtils.ellipsize`). 남은시간·추천 제목 줄도 회색.
- **데이터**: `_ovlStrip()` 이 `_transitNodeData[_pipHereIdx()].el` 의 부모(타임라인 줄)에서 칸 네 줄(이름·라벨·axis·시각)을 DOM 그대로 읽어 `{n,t,g,gp,gc,lc,rc,dc,dk}` 로 `Overlay.update({cells, cur, theme:{bg,fg,sub}})` 에 보낸다(웹이 정하고 네이티브는 그리기만). 타임라인 DOM 을 못 읽으면 `_pipStations().path` 이름 목록으로 대신, 끄기 `window._ovlStripOff=true`(예전 track 3칸 데이터만 보냄 — 이 경우 네이티브는 `line1` 한 줄만 보여 준다). 이동 중(`moving`)이면 현위치↔다음 칸 사이 선이 깜박인다(예전 화살표 `-->` 대체, 정차 중엔 그대로). 하차 임박 무지개 테두리·탭하면 앱 열기·드래그 이동은 그대로.
- **APK 재빌드 필요**(네이티브 변경). 컴파일은 CI 에서만 확인(로컬에 Android SDK 없음) — Build APK 가 실패하면 `OverlayPlugin.java` 의 `StripView`/`update()` 부분부터 볼 것.
- 시험: `test/overlay_strip.ui.test.js` 13건(실제 `_renderHtlTrack` 로 그린 타임라인과 칸 대조, 창 이동, 다크 테마, 예비 경로, 끄기 스위치). `overlay_stale`·`journey_alerts`·`journey_e2e`·`tabs_smoke`·`ride_sheet` 회귀 통과.
- **엔진 s19 (route-v2 `4e4e5b9`, 저장소 파일만 갱신 — 배포는 대시보드에서 직접)**: `collapseLeapfrog` — 첫 버스 R1 → R2 환승인데 R2 가 R1 의 승차 정류장 S 도 지나고 S→환승 정류장 X 구간이 있으면, 환승 대기를 R2 실제 도착(S 의 실시간 목록 + 이미 지난 앞 차 가상 1~2대)으로 다시 계산해 직행(S 에서 R2)이 환승보다 180초 안쪽으로 늦으면 한 구간으로 합친다(`transfers`·`totalMin` 같이 보정). 환승이 정말 빠르면 그대로 두고 대기만 늘려 잡는다(`raise`). 순환 노선 제외. 시험 `test/leapfrog.test.js` 6건. 증상: 75번→인천e음89(갈현교입구) 가 처음부터 e음89 와 같은 시간인데 환승으로 나옴.

## 2026-10-11 추천 문구 엔진 (광고처럼 보이지 않게 — 날씨·요일·시간·월급날을 읽는다)
- `www/index.html`: `_arrCx(arrMs)`(상황: 기온·체감·강수확률·일교차·요일·내일 휴일 여부·24~26일) / `_arrHook(slot, cx, menu)`(아침·점심·저녁·야식·쇼핑별 규칙표 `_ARR_HOOKS`, 맞는 규칙이 없으면 `_ARR_HOOK_DEFAULT`) / `_arrPickDrink(cx)`(더우면 아이스·추우면 따뜻한 음료) / `_arrShopLine(it, cx)`(쿠팡 아이템 한 줄: 비·추위·더위 상품은 이름으로 먼저, 그다음 테마 `_ARR_SHOP_SAY`).
- 규칙: ① 사실만(없는 값은 말하지 않고 다음 규칙으로) ② '추천·할인·구매·지금 주문' 같은 광고 말투 금지 ③ 모든 한 줄 26자 이하(오버레이 한 줄). 같은 날·같은 시각엔 같은 문구, 날짜가 바뀌면 바뀐다.
- `_arrBuildAlert`: 본문 4번째 줄 = 상황 문구(예전 `_ARR_WIT_*` 위트 대신). 쇼핑은 '오늘의 추천 ·' 라벨을 없애고 상품 이름 + 상황 이유. 반환값에 `hook`·`hookStrong`·`cx`. `_arrPipText`(오버레이 a/b 줄): 음식 = 상황 문구 + 근처 가게(없으면 부드러운 문장), 쇼핑 = 상황 이유 + 상품 이름.
- `_arrFireAlertNow`: 상황 규칙에 맞은 문구(`hookStrong`)는 AI 문구(`_arrAiCopy`)로 덮어쓰지 않는다. 평범한 날(규칙 없음)엔 예전처럼 AI 문구.
- 쿠팡 아이템 팝업(`_showBriefingModal` shop)에 상품 사진(`item.i`, 없거나 못 불러오면 숨김). 밥집·카페는 사진 데이터가 없어 넣지 않았다(소상공인 CSV·D1·카카오에 사진 없음 — Google Places 사진은 유료·키 필요).
- 시험: `test/overlay_reco.ui.test.js` 50건(③ 엔진: 26자·금칙어, 비/추위 우선순위, 날씨 없을 때 지어내지 않음, 월급날, 음료·기온, 아이템 테마 전부, AI 덮어쓰기 조건, 사진). 앞쪽 테스트가 바꾼 함수를 ②부터 되돌리도록 정리.
- 실기기 확인 필요: 실제 날씨(/weather)가 들어온 상태의 문구, 오버레이 하단 두 줄 길이.

## 2026-10-12 상단 알림·진동·오버레이 테두리를 세 시점으로 제한
- YJ: "오버레이 알림은 환승 1정거장 전 · 목적지 2정거장 전 · 1정거장 전에 엣지 하이라이트와 진동. 상단 알림도 이 부분만 하고 나머지는 다 없애줘."
- 세 시점 = 환승 1정거장 전(`transfer`, 제목 '환승 준비') · 목적지 2정거장 전(`near_arrive2`) · 목적지 1정거장 전(`near_arrive`, '곧 하차'). `_NOTIF_TOP` 에 있는 종류만 `_notifAllowed`(상단 알림)·`_vibeAllowed`(진동)가 true. 환승 2정거장 전·목적지 도착·GPS 근접·하차 전 추천 알림·출퇴근 브리핑 예약·이동 중 상주 알림(id 1, 꺼질 때 남은 것 한 번 지움)은 나가지 않는다. 예전 동작: `window._notifLegacy = true`.
- 기능 스위치는 따로: `_featureAllowed(type)` = 예전 `_notifAllowed`(설정 토글 기준). 하차 전 추천의 오버레이 하단 줄·앱 안 팝업은 이걸 본다(상단 알림만 빠짐). 화면 밖일 때 추천은 오버레이 하단으로만 보인다(진단 문구도 그렇게 표시).
- 오버레이 테두리: `_ovlAlertLevel` 이 `_ovlAlertLevelRaw` 를 감싼다. 뒤에 더 탈 구간이 있는 구간(환승역)은 2단계 없이 1정거장 전(1단계)부터, 최종 구간은 2단계→1단계. 구간 끝 = 걷기 노드 또는 노선(lineName) 변경. 단계가 켜지거나 바뀐 시각을 `window._ovlAlertAt` 에 남겨 `alertAt` 으로 보낸다.
- 오버레이 진동(네이티브 `OverlayPlugin.vibrateAlert`): update() 의 `alert>0 && alertVibe && alertAt 이 새것(마지막 진동 시각과 다름, 20초 이내)` 일 때 한 번. 2단계 = 두 번, 1단계 = 세 번. 웹의 `alertVibe` 는 설정의 환승/도착 알림 스위치를 따른다. **네이티브 변경 — APK 재빌드 필요**(컴파일은 CI 에서만 확인).
- 남은 상시 알림: 백그라운드 위치(@capacitor-community/background-geolocation)가 안드로이드 규칙상 쓰는 포그라운드 서비스 알림 '길동무 경로 안내'는 없앨 수 없다(없애면 화면이 꺼진 동안 위치 추적이 끊긴다).
- 설정 > 알림 종류 목록에서 'GPS 근접' 행 삭제, 설명 갱신.
- 시험: journey_alerts 47건(새 정책·환승 오버레이 장면·예전 동작 보존), journey_e2e 24건, overlay_reco 50건 갱신. **실기기 확인 필요**: 오버레이 진동 세기·횟수, 환승역 1정거장 전 테두리.

## 2026-10-12 오버레이 칸이 40개에서 끊기던 문제
- 증상(YJ: "오버레이가 신길에서 끊겼어"): 버스 정류장·1호선 역이 많은 긴 경로에서 오버레이 맨 끝으로 넘기면 40번째 칸(신길)에서 끝났다. 앱 타임라인은 공덕·청구까지 계속 있었다.
- 원인: `_ovlStrip` 이 N=40 칸만 잘라 보냈다(네이티브 상한도 60). 긴 경로는 칸이 50개를 넘는다.
- 수정: 웹 N=120, 네이티브 `Math.min(arr.length(), 150)`. 시험: overlay_strip 에 '칸 45+개 긴 경로가 끝까지 간다' 추가(이전 코드에서는 40/57 로 실패).
- 참고: 칸이 많아질수록 오버레이 갱신 JSON 이 커진다(120칸 ≈ 20KB). 값이 바뀔 때와 20초 하트비트에만 보낸다.

## 2026-10-13 인천1호선 시험 주행 제보 — 늦게 누른 탑승 · 오버레이 한 역 늦음 · 도착 뒤 종료 · 센서 끔
**원칙(YJ 재확인): 모든 계산은 엔진, 앱은 증거를 모아 보내고 답을 그림만 그린다.** 이번 건의 판정은 전부 엔진에 있다 → **엔진 3개 파일을 Cloudflare 에 다시 배포해야 동작**한다(`engine/ride-track.js`, `engine/next-train-worker.js`, `engine/ride-eta.js`). 배포 전 엔진이면 앱은 아무것도 안 바꾸고 기존대로 간다(영점·도착 종료 없음, 1분 전 차량 인정 없음 = 예약).
- **1분 전 차량 인정**: 엔진 `/next-train?op=late&line&from&to&atMin&back=1&baseMs` → `{dk, depMin, late}`; 시각표상 지금 분~한 분 전에 떠난 차가 있으면 `late`=그 출발 분, 없으면 null. 앱 `_rsLateCheck` 는 승차역 600m 넘게 먼 위치가 분명하면 묻지 않고(증거 확인), 답에 `late` 가 있고 예약·구간이 그대로면 `_rsPress(true)`. 끄기 `window._rsLateOff = true`. 시험 `next_train_late.test.js` 9건, `ride_sheet` ⑩.
- **영점 · 도착 확인**: 엔진 `/ride-track` 에 `plan.stops:[{i,lat,lng,arrMs,fin?}]` + `want.zero:true` 를 보내면 `zero:{stops:[…], final}` 로 답한다. 각 정류장(중간 포함) 시각표 도착 15초 전~30초 뒤(45초)에 정확도 150m 이하 GPS 가 정류장 200m(최종 250m, 오차 반경 뺌) 안이면 `state:'near'`(`apply:true` — 도착 3초 전부터). 앱 `_zeroFollow` 는 apply 인 정류장까지 `_gpsMaxIdx`/`_gpsConfirmIdx` 만 올린다. **시각표(arrTime)·통과 시각(_nodePassMs)·엔진 증거는 건드리지 않는다**(GPS 가 오차범위에서 잡혔다 = 제대로 달리는 중이라는 확인일 뿐). 안 잡혀도 벌 없음. 최종 목적지 `final.verdict`: `confirmed` → `_arrEndFinish`(= × 와 같은 정리: 오버레이·백그라운드 위치·상주 알림·예약 알림), `unknown` → 앱 아래 `#arrEndBar` + 오버레이 맨 아래 줄 **[안내 종료]** 버튼, `notyet`/`verify` → 아무것도 안 함(버튼이 떠 있었다면 내림). 늦게 도착해도 30분까지 최근 45초로 다시 판정. 마지막 칸이 도보인 경로는 보내지 않는다. 앱은 승차 확정 뒤 1초 틱(`_arrEndPoll`)에서 8초 간격으로 요청만 한다(위치 소식이 끊긴 지하에서도 '위치 없음'을 엔진이 알 수 있게). 확인 창이 열려 있고 앱이 보이면 위치를 10초마다 한 번 더 받아 증거로 쌓는다. 끄기 `window._arrEndOff = true`(`_stnZeroOff` 도 같은 효과). 시험 `ride_track.test.js` 53건(엔진), `arrival_end.ui.test.js` 28건(진짜 엔진으로 응답 — CI 매트릭스 등록).
- **오버레이가 한 정거장씩 늦음**: PF 위치(`_pfPosOverride`)는 구간 비율이 85% 에서 막히는데 `_pipHereIdx` 다음 역 문턱이 0.9 라 PF 가 다음 역을 채택할 때까지 현재 역에 머물렀다 → `_OVL_NEXT_RATIO = 0.75`. (앱이 혼자 한 역 앞서 읽던 PF lead 는 **걷어냈다** — 계산은 엔진. 증거가 끊긴 백그라운드에서는 GPS 가 잡혀야 영점으로 따라잡는다.)
- **앱이 뒤로 갈 때 즉시 갱신**: 웹 `앱→뒤`·`visibilitychange(hidden)` 에서 `_ovlSync(true)`, 네이티브 `handleOnStop` 에서 0.3·1.5초 뒤 웹을 깨움(`wakeWebSoon`). 진단 `오버레이송신`.
- **이동 중 다음 역 이름 진하게**(네이티브 `StripView.onDraw`).
- **가속도 센서 끔**: `_pfMotionStart()` 가 `window._pfSensorOn !== true` 면 바로 반환.
- **탑승 확정 뒤 시각표 기준 이동(YJ 결정, 2026-10-13)**: 지하철 탑승이 확정되면(`_ttFirstOn()` = `_trkSubConfirmed`) 앱이 `/ride-eta` 에 `timetableFirst:true` 를 보낸다. 엔진은 ① '증거가 없다 = 연착'으로 도착시각을 미는 연착 푸시를 끄고 ② 정차 25초(`stopDwellSec`)로 `pos:{from,to,t0,t1,ratio,moving,floor}`(어느 역에서 어느 역으로, 몇 시부터 몇 시까지)를 답한다. 앱은 `window._etaPos` 에 받아 `_estimateTimelinePos` 가 시각→비율로 **그리기만** 한다(바닥 = `_gpsMaxIdx`, 환승 대기 `_xferHoldIdx` 유지). 오버레이는 같은 pos 에서 here=`fromIdx`, 이동 중=ratio∈(0,1) (`_pipHereIdx`/`_ovlMoving` 의 `_ttf` 분기) → 앱 마커와 오버레이 마커가 한 데이터. 도착(중간 경유 포함)은 위 영점(GPS)이 확인하되 시각표는 안 바꾼다. 끄기 `window._ttFirstOff = true`(옛 증거 우선·PF/셀 경로가 그대로 남아 있다). 옛 엔진(pos 없음)이면 `_etaPos=null` 이라 옛 경로로 간다.
- **알려진 한계**: GPS 없는 지하에서 기지국 선행 기록이 실제 통과보다 늦게 찍히면 엔진이 '선행 → 1~3분 뒤 통과'로 읽어 도착시각이 뒤로 밀리고 마커가 한 역쯤 뒤처진다(`cell_hop_lead` 정시·미학습 셀 MAE 0.82, 한계 0.9 로 완화). 실기기 기지국 기록 지연은 미검증. 증거가 오래 끊긴 채 열차가 실제로 늦으면 시각표 기준 마커가 열차보다 앞설 수 있다(GPS 영점이 잡히면 바닥이 올라가 따라잡는다 — 앞서는 쪽은 못 내린다).
- **실기기 확인 필요**: 엔진 배포 후 영점·도착 종료·버튼·시각표 기준 이동, 네이티브 즉시 갱신·다음 역 강조(APK 재빌드), 백그라운드에서 탑승~도착까지 앱이 살아 있는지(보장 안 됨).


## 2026-10-13 캐릭터 3D 렌더링 — 경로탐색 로딩 · 오버레이 추천 (YJ: "고양이는 걷고 강아지는 뛰고 독수리는 날고 올챙이는 수영하고 두더지는 땅에서 나오게 · 예전 방식은 안 돼, 무조건 3D")
- **방식**: 3D 모델(three.js 로 만든 6종 — 돌솜·뽀푸 강아지 둘, 러블 고양이, 챙챙 올챙이, 술 독수리, 두덩 두더지)을 미리 렌더링한 **동작 프레임 시트**를 시간 순으로 그릴 뿐이다(변형 없음). 실시간 3D 연산은 없다. 시트 = `www/chars3d/<id>.webp`(256px 칸 4×4, 16프레임 루프) + `dudung_intro.webp`(14프레임, 땅에서 솟는 장면). 동작: 고양이 걷기(대각 다리), 돌솜·뽀푸 뛰기(공중에 뜸), 술 날갯짓, 챙챙 꼬리 물결 헤엄, 두덩 솟은 뒤 뒤뚱 걷기.
- **앱 로딩(`_RC`)**: 옛 한 장 그림(가로줄 일그러뜨림) 방식과 `www/chars/` 는 **지웠다**(폴백 없음). 시트는 앱 시작 때 바로 읽어 두고, 읽기가 어긋나면 700ms×n 간격(최대 12회)으로 다시 받는다. 시트를 받는 동안에만 예전 로딩 바퀴가 보인다. 두덩은 `x0`(화면 16%)에서 솟은 뒤(1초) 걸어 나가고, 나머지는 왼쪽 밖에서 들어와 오른쪽으로 지나간다. 크기·속도·바닥 높이는 `_RC.d3`(cell/base/ox/fps/T/lift).
- **오버레이 추천(네이티브 `OverlayPlugin.RecoView`)**: 같은 시트(`public/chars3d/<id>.webp`)를 줄 뒤에서 올라온 자리에서 제자리 프레임으로 재생(독수리 +16dp·올챙이 +6dp 띄움). 옛 `bmp()`·손으로 짠 까딱 모션은 지웠다. 시트 읽기에 실패하면 1.5초 뒤 다시 읽는다(그동안은 그리지 않음). 시트는 지금 쓰는 두 캐릭터만 메모리에 둔다(시트 하나 ≈ 4MB). 문구·시각·갈 곳은 그대로 웹이 정한다.
- **다시 렌더링하려면** `tools/chars3d/`(models.js = 모델·동작, render.html = 카메라·조명, export.js = 프레임 뽑기, assemble.py = 시트 만들기; 사용법은 export.js 머리 주석). 모델을 고치면 시트를 다시 뽑아 `www/chars3d` 로 복사하고, 크기·바닥 높이가 달라지면 `_RC.d3` 와 `OverlayPlugin.cfg3` 도 같이 맞출 것.
- **시험**: `loading_chars.ui.test.js` 28건(시트 크기·동작 프레임 변화·두덩 솟기·읽기 실패 뒤 재시도·reco 캐릭터 둘).
- **한계·미확인**: 3D 모델은 원본 그림을 본떠 직접 만든 것이라 원본과 똑같지는 않다(색·비율·소품은 맞췄지만 털결·표정은 다르다). 실기기에서 보지 못했다 — 네이티브 오버레이 그리기(APK 재빌드 필요, 컴파일은 CI 에서 확인), 로딩 크기 비율, 시트 4MB 비트맵의 메모리·부드러움.

## 2026-10-13 캐릭터를 원본 그림 그대로 3D화 + '추천 캐릭터 미리보기' 버튼 (YJ: "2D 이미지와 너무 다르게 생겼다 · 똑같이 3D화 · 도착 추천 때 어떻게 나오는지 보게 테스트 버튼")
- **원본 얼굴·가슴·배를 3D 머리에 덧씌움(decal)**: 원본 스프라이트(`tools/chars3d/src2d/*.webp`)에서 머리(독수리 가슴, 두더지 주둥이·배 포함)를 잘라(`prep_tex.py` → `tex.js`, 투명 가장자리 색 번짐 처리) 모델 머리의 +x 반구에 평면 투영한 구 조각으로 붙인다(`models.js decal()`, 발광 0.5 + 틴트 0x9a9a9a 로 조명에 안 죽게). 그래서 눈·코·표정·털 무늬가 원본과 같다. 몸은 둥근 치비 비율로 다듬었다(강아지 머리 0.66×0.58×0.72, 몸통 털뭉치 제거 + 범프맵 털결, 뽀푸 목걸이 반지름 0.34).
- **각도**: 모델은 +x 를 보고 카메라는 +z. yaw -π/2 가 정면이라 **yaw -0.85(3/4 정면)** — 강아지·고양이·두더지 -0.85, 올챙이·독수리 -0.8. 옛 -0.4 는 옆모습에 가까워 얼굴이 돌아가 보였다.
- **다시 뽑는 순서**: `prep_tex.py`(원본 자르기, 사각형 표는 파일 안) → `export.js`(프레임, 2패스 자동 카메라, `fr/meta.json` 에 view/base/ox) → `assemble.py`(시트) → 시트를 `www/chars3d` 로 복사 → `fr/meta.json` 의 base·ox 를 `index.html _RC.d3` 와 `OverlayPlugin.cfg3` 에 옮김. 올챙이 꼬리는 한 덩어리 메쉬를 프레임마다 CPU 로 휘게 한다(`P.tailUpdate`). `tex.js`·`three.min.js`·`fr/`·`out/` 는 커밋하지 않는다(three r160 min 을 같은 폴더에 두고 실행).
- **현재 `_RC.d3`**: dolsom cell86 base250 ox121 / lovel 88·249.5·133 / ppopu 88·248.5·120.5 / chaeng 88·244.5·154.5(lift12) / sul 104·230.5·131 / dudung 106·222.5·128(intro14). `loading_chars` 시험 ⑤ 가 D3 base 와 시트의 가장 낮은 불투명 행(±3)을 대조한다.
- **미리보기 버튼**: 설정 > '하차 10분 전 추천' 카드의 **[추천 캐릭터 미리보기]**(`#rcDemoBtn`, `_ovlRecoDemo()`). 누를 때마다 다른 두 캐릭터 조합(6쌍 순환)으로 오버레이 추천을 **14초** 보여 주고, 아무 곳이나 누르면 닫힌다. 앱이 화면에 있어도 뜬다. '다른 앱 위에 표시' 권한이 없으면 토스트. 네이티브 `OverlayPlugin.recoDemo({ch,ch2,a,b,go,secs})`: 현재 오버레이 상태를 저장(`demoSaved`) → 데모 칸 3개(지나간 곳/미리보기/다음 정거장)와 추천 필드를 채우고 `demoUntil` 까지 `refresh()` 가 `show = wanted && (!appVisible || demoActive())` 로 강제 표시. 데모 중 웹 `update()` 는 무시, 끝나면(`endDemo`) 저장해 둔 상태로 복원. 구버전 앱에서는 '이 앱 버전에서는 미리보기를 지원하지 않아요'. **네이티브 변경 — APK 재빌드 필요(컴파일은 CI)**.
- **시험**: `loading_chars.ui.test.js` 32건(미리보기 버튼 6회 클릭 → 서로 다른 유효 조합이 6캐릭터를 모두 덮음·문구 26자 이하·권한/미지원 토스트).
- **알려진 플레이크**: `tabs_smoke` 의 '내 글 삭제'는 CPU 경합 때 타이밍으로 가끔 실패(3D 이전 버전에서도 재현). 실패 잡만 다시 돌리면 통과.
- **한계·미확인**: 푸들·비숑 털뭉치, 고양이 다리, 독수리 날개의 세부는 원본과 다르다(얼굴·색·비율 위주로 맞춤). 실기기에서 오버레이의 모양·크기와 미리보기 버튼, 시트 4MB 비트맵 메모리는 보지 못했다.

## 2026-10-14 추천 오버레이: 캐릭터 하나가 오른쪽에서 줄을 끌고 들어옴 · 위아래 잘림 수정 · 광고에 실제 가게·상품 이름 (YJ: "좌우로 움직이게 · 랜덤 하나가 우측에서 광고를 쫙 당겨서 · 위아래로 잘림 · 실제 식당명·카페명·쿠팡 제품명")
- **연출(네이티브 `OverlayPlugin.RecoView`, 전면 교체)**: 추천이 뜨면 웹이 무작위로 정한 캐릭터 **하나**(`reco.ch`, `ch2` 는 더 이상 보내지도 그리지도 않는다)가 줄 왼쪽 칸(58dp)에 서고, 캐릭터+줄 묶음이 오른쪽 화면 밖에서 왼쪽으로 1.15초 동안 들어온다(처음부터 걷다가 끝에서 서서히 멈춤, 앞으로 5° 숙임). 시트는 오른쪽을 보는 그림이라 **왼쪽으로 갈 때는 좌우 반전**(`cv.scale(-1,1)`), 줄을 다 끌어온 0.3초 뒤 줄 쪽으로 돌아서서 동작을 0.6배 속도로 늦춘다. 캐릭터→줄 사이에 밧줄(선 뒤에는 약간 처짐).
- **잘림 수정**: 예전엔 캐릭터가 줄 '뒤'에서 올라와 `clipRect` 로 윗부분만 보였고 줄 높이만 늘어났다. 지금은 캐릭터가 줄 옆 칸 전체(`rowDp()` 62dp)를 쓰고 `clipRect` 가 없다. 몸 높이(`bodyDp`: 일반 50 · 챙챙 46 · 술 38) + 띄운 높이(`cfg3[4]`: 챙챙 6 · 술 16) ≤ 58dp. 새 캐릭터·크기를 넣을 땐 이 부등식을 지킬 것(시험이 소스를 읽어 확인한다).
- **광고 문구**: 웹 `_arrAd(a, slot)` → `{k, a, b}`. a = 실제 가게 이름(`a.place.n`, 없으면 `a.spots[0]`) 또는 쿠팡 상품 이름(`a.shop.n`), b = '거리 · 업종'(식당·카페) 또는 지금 상황에 맞춘 한 줄(`_arrShopLine`). `_arrFireAlertNow` 의 `send()` 가 `window._pipReco.ad` 에 싣고, `_ovlLines().reco` 가 `ad` 가 있으면 a(40자)·b(28자)를 첫·둘째 줄로 보낸다(없으면 예전 문구 두 줄 — 가게 후보가 하나도 없는 곳에서만). 네이티브는 이름을 13sp→10.5sp 까지 줄여 맞추고 그래도 길면 '…'. 알림 본문·[보기] 가 가리키는 곳과 같은 가게다(이미 `_arrBuildAlert` 가 고른 것).
- **[추천 캐릭터 미리보기]**: 이제 캐릭터 하나 + 실제 데이터 — `_ovlAdSample(kind)` 가 카페·식당은 맛집 탭이 들고 있는 근처 목록(`_foodPublicData`, 업종 정규식 `_ARR_CAFE_RE`/`_ARR_NIGHT_RE`), 쿠팡은 `_shopPick().rec` 에서 고른다(추천 기록은 건드리지 않는다). 누를 때마다 캐릭터(6종 순환, 시작은 무작위)와 종류(카페→쿠팡→식당)가 바뀐다. 목록이 하나도 없으면 가짜 이름을 만들지 않고 '가게 이름이 여기에 나와요 / 맛집 탭을 한 번 열면…' 안내만 보인다.
- **시험**: `loading_chars.ui.test.js` 40건(reco 에 ch 하나·ch2 없음, `_arrAd` 규칙, 광고가 reco 줄에 실리는지, 시연 줄에 실제 이름, 네이티브 소스의 칸 높이·clipRect 없음·좌우 반전).
- **실기기 확인 필요(보지 못함)**: 줄이 끌려오는 속도·밧줄 모양·돌아서는 타이밍, 좁은 폰에서 긴 상품 이름이 줄어드는 정도, 캐릭터 크기(50dp). 네이티브 변경이라 APK 재빌드 필요(컴파일은 CI).

## 2026-10-14(2) 추천 줄: 글자 키움 · 추천 설명 두 줄 · 업종별 한마디 (YJ: "광고판에 문구가 너무 없다 — 제품·식당·카페별로 추천 음식이나 제품을 날씨·시간에 맞게 설명 · 글자 키워줘")
- **글자 크기(네이티브 `RecoView`)**: 이름 16sp(길면 12sp 까지 줄임, 그래도 길면 …) · 설명 13.5sp 최대 **두 줄**(띄어쓰기에서 끊고 마지막 줄만 …) · 거리/종류 12sp · 버튼 13sp(높이 34dp). 줄 높이는 글 양에 맞춰 달라진다(`layoutFor`: 최소 70dp, 캐릭터 칸 = 몸 58·52·44dp + 띄움 ≤ 66dp). 새 필드 `reco.m`(거리·종류, `recoDemo` 의 `m` 도).
- **배치**: 글자 칸이 210dp 이상이면 버튼은 오른쪽 가운데, 거리·종류는 이름 줄 오른쪽(안 들어가면 따로 한 줄). 폰처럼 좁으면(`stack`) 버튼을 글 아래 줄로 내리고 거리·종류는 그 줄 왼쪽. 폰 폭 360dp 에서 줄 높이 약 120dp(시뮬레이션 기준)로 커진다 — 부담스러우면 `layoutFor` 의 desc 줄 수(2)를 1 로.
- **설명 문구(웹 `_arrAd(a, slot, destStn)` → `{a, b, m}`)**: 식당·카페 = 상황 문구 엔진(`_arrHook`: 날씨·기온·요일·월급날) + (아침이면 메뉴+브런치 권유) + 문구가 짧으면 업종별 한마디(`_ARR_FOOD_PITCH` — 국밥·치킨·햄버거·피자·고기·분식·중식·일식·한식·카페 + 기본). 메뉴에 맞는 가게(spots)가 있으면 그 가게+메뉴, place 만 있으면 그 가게 업종 이름으로 말한다(안 파는 메뉴를 권하지 않음). `m` = 거리 · 업종 · 걸어서 N분(1km 이하, 70m/분). 가게 상세(거리·업종)는 `_arrFoodList(destStn)` 에서 이름으로 찾는다. 쿠팡 = `_arrShopSay`(기온·강수·상품 성격) + 상품별 이유 `_arrShopLine`(너무 일반적이면 대체, 숫자가 겹치면 생략), `m` = 상품 분류 · 쿠팡.
- **미리보기 버튼**: 실제 발사와 같은 길로 만든다 — 식당은 `_arrBuildAlert('', null, 지금+10분)` → `_arrAd`(21시 이후·심야면 18:30 저녁 시간대로), 쿠팡은 `_shopPick`. 가게 추천 기록(`_arrRecoMark`)이 한 번 남는 부작용이 있다(발송 기록은 아님).
- **시험**: `loading_chars.ui.test.js` 45건(`_arrAd` 카페·점심(spots/place)·저녁·야식·쿠팡 규칙, 설명 길이, 시연 줄에 이름·설명·m, 네이티브 글자 크기·stack 규칙).
- **실기기 확인 필요**: 글자 크기가 적당한지, 폰 폭에서 줄 높이(약 120dp), 설명이 잘리는 정도. 설명 문구는 문구 엔진 후보를 날짜·시각으로 고르는 방식이라 같은 날·같은 시각엔 같은 문구가 나온다.


## 2026-10-13(2) 경로 탭 섞임 수정: 최단=복합 최단 · 최소환승=복합 최소환승 · 버스=버스만 · 지하철=지하철만 (YJ: "탭을 누르면 각자 맞는 경로가 나와야 해, 지금 혼합된다")
- **원인(엔진)**: ① `XPEN.minTransfer` 가 900초라 "환승 1번 줄이려고 15분 더 걸리는 경로"는 안 골라 최소환승이 환승 3번짜리가 나왔다. ② 지하철 탭(`o.subway`)이 `mustSubway` 만 걸려 있어 중간에 버스가 섞였다. **원인(앱)**: `_doSelectRouteOption` 폴백 체인이 sub/bus 경로가 없으면 다른 탭(fast/less/…) 경로로 바꿔 그렸다.
- **엔진(`route-v2-worker.js`, `route-v2-2026-10-13s2`)**: `XPEN = {minTime:480, minTransfer:7200, minWalk:150}` (최소환승은 시간보다 환승 횟수 우선, 같으면 빠른 쪽). `dijkstraRaw` 에 `opt.noBus` 추가(버스 노드·버스 간선 금지). `_search()`: `subway = {mustSubway, subwayNearest, noBus}`, `bus = {noSubway}`. 지하철 탭은 `subwayTabRoute()`: 가까운 역이 걸어서 12분 이내면 버스 없이 지하철만(noBus), 12분 넘게 멀거나 지하철만으론 못 가면 버스+지하철(역까지 버스) 중 더 빠른 쪽 — YJ 정정: "버스를 타야 하는 경우는 버스를 태워야지, 경로없음은 말이 안 된다". 둘 다 없을 때만 null. 시험: `test/tab_modes.test.js` 8건.
- **앱(`www/index.html`)**: `_showTabNoRoute(type)` — 지하철/버스 탭에 엔진 경로가 없으면 "지하철만으로(버스만으로) 갈 수 있는 경로가 없어요"만 보이고 타임라인·확정 버튼은 숨긴다(`window._tabNoRoute`). 다음에 경로가 그려지면 `_renderTransitResultCard` 첫 줄의 `_clearTabNoRoute()` 가 복원. 폴백 체인은 최단↔최소환승 사이에만 남고 `all[]` 순회도 fast/less 만. 앱은 계산·대체하지 않고 엔진이 준 경로만 그린다. 시험: `test/tab_no_mix.ui.test.js` 13건(예전 앱에서는 4건 실패).
- **주의**: 지하철 탭의 "없음"은 지하철 경로가 정말 하나도 없을 때만 나온다. 버스 탭은 지하철 금지(버스만으로 못 가면 "없음"). 엔진 배포 전까지는 앱만 바뀐 상태 — 엔진을 배포해야 실제 경로가 바뀐다.
- **실데이터 확인 못 함**: 송도 사례는 이 환경에서 라이브 엔진을 못 불러 합성 그래프 시험으로만 검증했다. 배포 후 송도에서 4개 탭을 직접 눌러 확인 필요.

## 2026-10-13(3) 엔진 s3: 새벽버스 저녁 운행 · 한 정거장 버스 · 최소환승 50분 도보 (YJ 실기기 스크린샷: 송도→고려대)
- **새벽A148이 19:20 에 나옴**: 서울 새벽·심야 노선은 `bus_routes.start_time/end_time` 이 null 이라 기본 04~24시로 취급됐다. `busSvcNameWindow()` — 이름이 `새벽*` 이면 03:30~05:30, 심야버스 `N숫자` 면 23:30~05:00(자료에 시각이 있으면 그것이 우선). 시각은 추정치(공식 시간표 아님).
- **같은 곳에서 타고 내림(지식정보단지역(4번출구)→지식정보단지역 240m)**: 원인은 정류장→역 도보 연결 `addBus`. 격자(CELL 0.003°≈265~333m)를 ±1칸만 훑어 '500m 안'이 실제론 265~530m 로 들쭉날쭉 → 걸을 수 있는 정류장이 연결 안 돼 버스 한 정거장을 타야 했다. ±2칸으로 넓혀 500m 를 정확히 지킨다. 추가로 `HOP_WALK_M`(600m) 안 한 정거장 버스 뒤에 곧장 걷는 길이 있으면 걷기로 바꾸는 후처리를 `dijkstraRaw` 에 넣었다. **주의**: 정류장↔역 도보 연결이 늘어나 경로 전반이 약간 달라질 수 있다.
- **최소환승이 53분 걸음**: 처음 걷는 구간은 환승으로 세지 않아 환승 1번(XPEN 7200)보다 걷기가 싸게 계산됐다. `WPEN.minTransfer` 1→5 (약 24분 걷기 ≈ 환승 1번).
- 시험: `test/tab_modes.test.js` 12건(옛 엔진은 3건 실패 — 한 정거장·새벽·최소환승 도보). 로컬 재현: 송도(37.355,126.66)→고려대, D1 에서 버스 정류장 2218행을 받아 엔진을 직접 돌림(`순환43`·`앰코코리아(블루오션골프클럽)` 가 스크린샷과 일치). ENGINE_VERSION `route-v2-2026-10-13s3`.
- 미확인: 실제 배포 엔진에서 송도 4개 탭 재확인 필요. 새벽 버스 운행 시각은 추정.

## 2026-10-13(4) 엔진 s4: 시뮬로 찾은 최소환승 직행 놓침 + 로컬 시뮬레이터
- **시뮬 결과(서울·수원·부산·송도 정류장 자료, 750쌍×4지역, 5개 시간대)**: 지하철 탭 버스 섞임 위반 예전 엔진 133~375건 → 새 엔진 0건. 새벽버스 시간 위반 서울 146건 → 0건. 최소환승 평균 환승 서울 0.49→0.44, 수원 0.89→0.71, 부산 0.79→0.60, 송도 0.38→0.32(소요 +1~4분). 최단시간 평균은 그대로(31.2→31.3 등).
- **새로 찾은 문제**: 탐색 중엔 같은 정류장에서 노선만 바꿔도 환승(XPEN)으로 세지만 나중에 `collapseLeapfrog` 가 '그냥 계속 타기'로 합쳐 실제 환승은 0 이다. 환승 비용을 7200 으로 키우니 환승 0번 직행(26분)을 놓치고 환승 1번(47분)을 고르는 경우가 생겼다. → `pickMinTransfer()` : 최소환승 탭은 후처리까지 끝나 환승 수가 확정된 후보(minTransfer·minTime·minWalk·지하철·버스) 중에서 환승 적은 순 → 빠른 순으로 고른다(처음 걷기 20분 초과 제외, 전부 길면 그대로).
- **남은 것**: 한 정거장(<600m) 버스 구간이 전체의 1~1.4%(서울 20건은 350m 미만) — 대부분 버스→버스 환승 사이의 2정거장이다. 수원 똑버스(수요응답)는 출발·도착 정류장 이름이 같게 나온다.
- **로컬 시뮬레이터** `test/sim_tabs.js <엔진> <D1결과.json> <쌍수> <라벨>` — D1 의 `bus_route_stops JOIN bus_routes` 결과(지역 bbox)를 파일로 받아 엔진을 직접 돌린다(라이브 접속 불필요). ENGINE_VERSION `route-v2-2026-10-13s4`.

## 2026-10-13(5) 엔진 s5: 지하철 탭 — 탄 버스가 바로 닿는 역이 있으면 환승시키지 않는다 (YJ 스크린샷: 순환43 → 테크노파크 → 6777-1 → 지식정보단지역)
- 원인: `subwayTabRoute` 의 버스+지하철 경로가 `subwayNearest`(출발지에서 가장 가까운 역에서만 승차) 를 강제 → 첫 버스가 바로 테크노파크역에 닿는데도 버스를 갈아타 가까운 역(지식정보단지)까지 갔다.
- 수정: 버스로 역까지 가는 경우는 어느 역이든 승차 가능(`mustSubway` 만). 후보 = minTime·minTransfer 탐색 + 순수 지하철(있으면). 가장 빠른 것보다 5분·20% 넘게 느리거나 처음 걷기 25분 초과는 제외, 남은 것 중 환승 적은 순 → 빠른 순. 가까운 역이 걸어서 12분 이내면 예전처럼 순수 지하철.
- 시뮬(4지역 750쌍): 지하철 탭 평균 소요 수원 51.5→47.4분, 환승 1.90→1.32회, 버스 2번 이상 쓰는 경로 송도 104→40, 부산 66→31, 수원 303→210. 시험 `tab_modes.test.js` 14건. ENGINE_VERSION `route-v2-2026-10-13s5`.

## 2026-10-13(6) 승용차를 탔는데 역으로 잡힘 + 버스는 GPS 더 / 지하철은 시각표+역마다 영점 (YJ 스크린샷 17:38, "역으로 지나가지도 않았는데 역으로 잡혔어")
- **원인(시험으로 재현)**: 위치 판단기 PF(`_pfApplyLive`→`_pfAdopt`) 의 상태가 지하철역뿐이라, 버스로 시작하는 경로에서 승용차로 달리기만 해도 '역에 있다'는 믿음이 정규화돼 첫 채택(conf≥0.6)이 **버스 정류장을 건너뛰고 지하철역으로 진행도(`_gpsMaxIdx`)를 올렸다**(역 근처를 지나지 않아도). 그러면 `_trkSubConfirmed()` 가 참 → 이탈 판정 중단·시각표 우선(`_ttFirstOn`)까지 이어졌다. 승차 '확정'도 차량 속도만으로 서므로 승용차·택시가 버스로 읽혔다.
- **엔진 `/ride-track`(engine/ride-track.js, 워커에 내장 → ENGINE_VERSION `route-v2-2026-10-13s6`)**:
  - `bus` 판정(요청 `plan.busLeg={boardPt,boardIdx,proof?}`, `plan.stops[].planMs/bus`): `confirmed`(탑승 버튼·실시간 차량 매칭) · `plausible`(승차 정류장 150m 안을 지났고 계획보다 앞서 달리지 않음) · `notBus`(차량 속도로 움직이는데 승차 정류장을 지난 적 없음[`no_stop`], 또는 뒤 정류장 2곳 이상에 처음 계획보다 5분 넘게 먼저 닿음[`ahead`]) · `idle` · `unknown`(궤적이 움직임 시작을 덮지 못함 — 아무 일도 안 함). 움직임 시작 시각을 앱이 모르면 엔진이 궤적 맨 앞의 정지→출발로 찾는다. 지하철 '확정'이어도 버스를 안 탔으면 거짓이라 notBus.
  - `mode`(위치를 무엇으로 잡을지, 엔진이 정함): 지하철 탑승 확정 = `{kind:'sub',gps:'zero'}`(시각표로 움직이고 GPS 는 역마다 영점 — 기존 `timetableFirst`·`want.zero` 그대로) · 버스 탑승(confirmed/plausible) = `{kind:'bus',gps:'heavy',snapM:500,advanceSec:8}`(GPS 정류장 투영 반경 200→500m, GPS 로 정류장을 올리는 간격 15→8초).
- **앱(www/index.html, 판정 없음 — 증거를 보내고 답을 따른다)**: `_trkBusLeg()`(승차 정류장 좌표·증거 이름 전송) · `_trkPlanMs()` · `_trkApply`: notBus 두 번 연속이면 `_handleOffRoute()`(현재 위치에서 재탐색, 쿨다운 2분) · notBus 동안 `_trkSubConfirmed()` 거짓 + 진행도 올리지 않음 · 버스 모드일 때 `_snapM`/`_advMs9` 를 엔진 값으로. **`_busGapBetween()`**: 아직 지나지 않은 버스 정류장 너머의 역으로는 PF 채택·셀 추정(`_cellAssist`)이 진행도를 올리지 못한다(근본 수정).
- **시험**: `test/ride_track.test.js` 73건(bus·mode 추가), `test/ride_car_not_bus.ui.test.js` 8건(승용차 시나리오 — 옛 앱 4건 실패, 새 앱 통과; 진짜 버스는 재탐색 없이 bus 모드). 워커 `/ride-track` 직접 호출로 확인.
- **한계(정직)**: 실기기·라이브 검증 없음. 승차 정류장 150m 안에서 승용차로 출발해 계획 시각대로 달리면 plausible 로 남는다(속도만으로 버스와 승용차를 가를 수 없다 — 탑승 버튼·차량 매칭이 확실한 증거). 승용차 상태가 계속되면 재탐색이 2분 간격으로 반복될 수 있다.
- **배포 순서**: 엔진(워커 s6)을 먼저 배포하고 APK. 엔진 없이 앱만 나가면 notBus 판정이 안 와서 `_busGapBetween`(PF 건너뜀 차단)만 작동한다.

## 2026-10-13(7) 시각표 창 밖에서 닿은 열차의 시각 영점 + 마커 안 굳기 + 오버레이 이름 (YJ 로그 17:35~18:07, "선학에 시간표보다 빠르게 왔는데 위치는 맞고 시간이 안 맞춰져")
- **원인(로그로 확인)**: ① 영점(`rtZeroStop`)은 '표시 도착 15초 전 ~ 30초 뒤' 창에서만 GPS 를 본다. 열차가 표시보다 1~2분 빨리 닿으면 창 밖이라 못 보고(선학: 표시 18:08, 실제 ~18:06:48), 위치(진행도)만 다른 길(PF·기지국·복귀 스냅)로 올라가고 통과 시각은 엔진에 가지 않았다(`정확도` 줄이 선학엔 없음). 또 `_maybeRecordPass` 는 이미 PF·기지국 시각이 찍힌 역이면 GPS 통과를 버렸다. ② 영점 로그가 '시각표는 그대로' — 영점은 진행도만 올렸다.
- **엔진 `/ride-track` zero(워커 `route-v2-2026-10-13s7`)**: 요청 `plan.stops[].pass:true` 인 정류장은 표시 도착 시각 앞 5분~뒤 7분(`passAheadSec`·`passLateSec`)의 넓은 창에서 **정확도 60m 이하** 좌표가 **150m 안**에 든 가장 가까운 순간을 `passMs`(+`passDistM`, `passEarlySec`=통과−표시 초)로 돌려주고 `apply:true`. 판정·시각은 전부 엔진, 앱은 적기만 한다.
- **앱**: `_arrEndStops` 가 승차역 뒤·환승 승차역 아닌·아직 GPS 로 못 박지 않은 역에 `pass:true`. `_zeroFollow` → `_zeroStampPass(s)`: `passMs` 를 `_nodePassMs[i]`·src `gps` 로 적고(PF·기지국의 약한 시각은 덮어씀) `_recalcArrivalsFrom(i)` 로 엔진에 다시 묻는다 → 엔진(`/ride-eta`)이 뒤 시각을 밀거나 당긴다(시험: 신연수 −1.45분·선학 −1.5분 GPS → 수준 −1.22분, 문학경기장 18:09→18:08). 앞 역보다 이르게 찍힌 값·뒤 GPS 역보다 늦은 값·이미 같은 값은 버린다. 로그: `영점 … 통과 −1.5분(표시 대비) 시각 반영`.
- **마커 굳음(노란색)**: 백그라운드에서 `/ride-eta` 응답이 끊기면 마지막 `pos` 구간이 끝난 채 굳어 `_ovlMoving()` 이 false(= 주황). 엔진이 `pos.segs`(앞으로 14구간)를 함께 주고 앱 `_estimateTimelinePos` 가 지금 시각이 드는 구간을 찾아 이어 그린다(찾기만 한다). 원인은 로그로 확정하지 못했고(추정) 진단 줄 `시각표위치`가 다음 로그에 남는다.
- **오버레이 이름**: 엔진 `/ride-eta` `op:'labels'` 가 6글자 + `…`, 이동 중 `다음역(이동중)` 을 만든다. 앱은 받은 값을 그린다. 네이티브 `pill` 필드는 APK 필요.
- **시험**: ride_track 88 · ride_eta 74 · ride_press_labels.ui 16(버튼 덮어쓰기·GPS 확인·마커 segs·이름·영점 통과 시각) · ride_car_not_bus.ui 8.
- **한계(정직)**: 지하 구간은 GPS 정확도가 100m 대라(`GPS무시`) 60m 이하 좌표가 없으면 통과 시각을 못 찾는다 — 그 역은 PF·기지국 시각(약한 증거)으로 남는다. 실기기 검증 없음. 테스트 중 시계 어긋남·환승 승차 고정(`_xferOK`)으로 마커 시험이 잠시 실패했던 건 시험 쪽 문제였다.
- **배포 순서**: 워커 s7 먼저, 그다음 APK.

### 2026-10-13(7) 추가 — 밀고 당기는 영점 · 마커가 계속 엔진에 묻기 (YJ: "박촌과 굴현 도착시간이 같아", "역 도착 때마다 시간을 앞뒤로 밀고 영점", "마커도 계속 엔진에 위치를 물어봐라", 워커 `route-v2-2026-10-13s9`)
- **원칙 확인**: 계산은 엔진, 앱은 증거를 보내고 받은 값을 그린다. 이번에 앱이 구간·비율을 계산하던 분기(진행도가 구간표보다 앞설 때)를 **뺐다** — 대신 엔진에 다시 묻는다.
- **엔진 `/ride-eta`(영점 따라가기, `zeroFollow:1`)**: 가장 최근 통과가 GPS(src `gps`)면 `지연 수준 = 통과 − 예정` 그대로(deadband·부드러운 추정 없이) → 뒤 시각을 일찍 닿으면 당기고 늦게 닿으면 민다. 두 GPS 통과 사이 약한 증거(PF·기지국) 역은 두 GPS 시각 사이를 예정 비율로 나눈다. 약한 증거끼리는 예정 간격의 `minRunRatio`(0.6)만큼 앞서게 해 같은 시각으로 뭉치지 않는다(PF 몰림 → 박촌=굴현 18:38 증상). GPS 통과가 추정과 `zeroMaxJumpMin`(6분) 넘게 다르면 이상치로 보고 쓰지 않는다.
- **엔진 `/ride-eta` `notYet:[idx]`**: GPS 가 '아직 안 닿았다'고 한 다음 정류장은 시각표 기준에서도 연착으로 본다(지금+0.5분으로 올리고 뒤를 민다). 증거 없음만으로는 안 민다.
- **엔진 `/ride-track` zero**: `plan.stops[].pass:true` 정류장에 `passMs`(일찍·늦게 닿은 열차의 통과 시각, 넓은 창 −5분~+7분, 정확도 60m 이하·150m 안)와 `notYet`(표시 도착이 지났는데 신선한 GPS 가 앞 정류장과 이 정류장 '사이'에서 400m 넘게 멂)을 준다.
- **앱(그리기·전달만)**: `_zeroFollow` — 진행도가 오르면 즉시 `_etaRequest('pass')` · `passMs` 를 gps 증거로 적고 엔진에 다시 묻기(`_zeroStampPass`) · `notYet` 를 `_etaNotYet` 에 모아 `/ride-eta` 입력 `notYet` 으로 보내기 · `_etaApply` 후 오버레이 즉시 갱신 · 가려진 동안에도 네이티브 틱마다 `_etaRequest('tick')`(15초 간격) · `_estimateTimelinePos` 는 진행도가 받은 구간보다 앞서면 엔진에 다시 묻고(4초 간격) 그동안만 그 역에 둔다 · `마커` 진단 줄(30초마다 시각표기준·엔진구간·그림·이동·진행도).
- **시험**: ride_eta 76 · ride_track 96 · ride_marker_follow.ui 8(옛 앱은 엔진 구간이 낡으면 정지·한 역 늦음으로 재현, 새 앱 통과; 늦는 열차 notYet·빠른 열차 passMs 끝에서 끝까지) · ride_press_labels.ui 16.
- **한계(정직)**: 지하 구간은 GPS 정확도가 60m 넘는 경우가 많아 그때는 영점이 없다(PF·기지국·시각표로 감). 엔진 답이 계속 안 오면(백그라운드 네트워크 끊김) 진행도가 앞선 역에서 마커가 굳을 수 있다 — `마커` 진단 줄로 확인. 실기기 검증 없음.
- **후보 경로 오탐 수정**: 추천 안 한 버스(급행 등)로 경로를 바꾼 직후 엔진 `bus` 가 notBus('ahead')로 답해 재탐색이 도는 회귀가 있었다 → 앱이 `_applyRiddenRoute` 뒤 `proof:'ridden'` 을 보내고(엔진 `rtBus` 가 confirmed 로 인정), 엔진은 `ridden.ok` 인데 notBus 면 plausible(`candidate_route`)로 낮춘다. ride_bus_guard 25/0 · ride_car_not_bus 8/0.
- **엔진 질문 간격 5초**(YJ: "15초는 너무 길다, 앱·오버레이 모두 5초"): `_ETA_TICK_MS` 15000→4500(네이티브 오버레이 틱 5초가 쓸려 나가지 않게 약간 짧게). 오버레이 네이티브 틱(`TICK_MS`)은 원래 5초. 엔진 호출이 3배 늘지만 워커 한 번이 가볍다.
- **배터리 최적화 제외 안내**(YJ: "설치 시 배터리 최적화 제외도 요청"): `_batAsk(why)` — 위치 안내 [동의] 직후 · 앱 켠 지 5초 뒤(동의한 사용자) · 경로 확정 2.5초 뒤, 아직 제외 안 됐으면 이유 설명 창(나중에/설정하기). [설정하기] 를 눌러야만 `Power.requestIgnoreOptimizations`. 평생 한 번(`gdm_bat_asked_at` — YJ: 처음 설치 때 한 번만; 이후엔 설정 화면 카드), 이미 제외·웹·다른 안내(`locDiscOv`·`bgPermOv`)가 떠 있으면 건너뜀. 시험 `test/bat_ask.ui.test.js` 7개. ⚠ Play 심사: REQUEST_IGNORE_BATTERY_OPTIMIZATIONS 는 제한 권한 — 콘솔 '권한 선언'에서 핵심 기능(화면 꺼진 채 하차 알림·경로 안내)을 사유로 적어야 한다.
- **백그라운드 위치 서비스 되살리기 4.5초**(YJ: "30초는 너무 길다"): 예전 30초 점검은 웹 표시 `_bgGeoActive` 만 봐서 서비스가 죽어도 true 로 남아 되살리기가 일어나지 않았다. 이제 `OverlayPlugin.bgServiceState()`(ActivityManager 로 `BackgroundGeolocationService` 가 도는지 · 1/0/-1)를 5초 틱이 `_ovlNativeTick(svc)` 로 넘기고 `_ovlBgGuard` 가 0 이면 표시를 리셋하고 `_startBgGeolocation()` 을 4.5초 간격으로 다시 부른다(5번 연속 실패하면 30초로 물러남, -1 이면 아무것도 안 함). 시험 `test/bg_guard.ui.test.js` 5개. **APK 빌드 필요 · 실기기 미확인**(백그라운드에서 서비스 시작이 Android 12+ 에서 막힐 수 있다). 상주 알림: Android 14+ 는 사용자가 밀어 지울 수 있고 앱이 막을 수 없다(지워도 서비스는 계속 돈다); 앱 자체 상주 알림(LocalNotifications id 1)은 정책으로 꺼 둠.
- **프로세스 유지 서비스 `KeepAliveService`**(YJ: "경로 이동 중 앱이 죽는 예외를 다 막아야, 카카오지하철은 안 죽는다"): 위치 플러그인의 포그라운드 서비스는 '앱이 화면에서 사라질 때' 뒤늦게 켜진다 → 경로 확정(`OverlayPlugin.keepAlive(on)`) 순간 앱이 보일 때 우리 서비스(위치 유형 FGS, 알림 최소 중요도 '길동무 경로 안내 중')를 먼저 켜 두 겹으로 지킨다. 5초 틱이 서비스가 없으면 다시 켠다. `START_NOT_STICKY`(프로세스가 죽으면 웹뷰도 죽어 되살려 봐야 알림만 남는다). 여정 끝/액티비티 종료 때 끈다. CI(`build-apk.yml`)가 파일을 복사하고 매니페스트에 `<service … foregroundServiceType=location stopWithTask=false>` 를 넣는다. **이 환경에서 컴파일 못 함 → 푸시 후 Actions 결과로 확인.**
- **못 막는 것(정직)**: ① 최근 앱 목록에서 앱을 밀어 닫으면 액티비티·웹뷰(JS)가 사라진다(우리 로직은 JS 라서 서비스만 남아도 안내가 멈춘다 — 카카오지하철은 로직이 네이티브라 버틴다) ② 제조사 '모두 닫기'·강제 중지 ③ 여정 상태가 저장되지 않아 프로세스가 죽으면 다시 켜도 경로를 잃는다. 근본 해결은 여정 상태 저장 + 앱 재시작 시 복원(다음 과제).
- **대기 모드 1단계 — 안내를 네이티브가 이어받기**(YJ: "카카오지하철처럼 안내 로직을 네이티브로", 방식: 단계적 이전). 원칙 그대로 **계산은 엔진, 네이티브는 GPS 모아 보내고 받은 값을 그리기만**.
  - **엔진 `/ride-standby`**(`engine/ride-standby.js`, 워커 s11): 요청 `{nowMs, fixes, state}` → 응답 `{state(갱신본), ongoing{title,text}, alert{key,type,title,body,vib}|null, done}`. 상태(state)는 요청에 실려 오가고 서버는 기억하지 않는다. 안에서 `rideTrack`(영점 passMs·notYet) → `rideEta`(밀고 당기기) → 하차·환승 알림 규칙(앱 `_checkTransitAlerts`/`_fireTransitAlert` 와 같은 규칙: 환승 2·1정거장 전, 목적지 2·1정거장 전·도착, 한 번에 가장 급한 하나) → 상주 알림 문구. 도착 알림 3분 뒤 done. 시험 `test/ride_standby.test.js` 11개.
  - **앱(JS)**: `_ovlStandbyBuild/_ovlStandbyPush/_ovlStandbyEnd` — 지하철 탑승 확정(`_ttFirstOn`) 여정의 상태(`_etaPayload`·`_arrEndStops`·알림 대상·허용 종류·이미 보낸 알림·최근 궤적 60개)를 엔진 응답마다(8초 간격) `Overlay.standbyPacket` 로 맡긴다. 알림을 보내면 즉시 다시 맡긴다(fired 공유). `_cleanupBgTracking` 이 `standbyEnd`.
  - **네이티브**(`KeepAliveService`): 액티비티가 사라지면(`OverlayPlugin.handleOnDestroy`, 여정 중 + 맡긴 상태 있음) ACTIVATE → 위치(GPS·네트워크) 직접 수집 → 5초마다 `/ride-standby` 호출 → 상주 알림 문구 갱신·알림 표시·done 이면 종료. 알림에 [안내 종료] 단추. 부분 웨이크락. 웹이 다시 뜨면 `keepAlive(off)` 로 끄지 않는다(대기 모드 중엔 무시); `keepAlive(on)` 이면 DEACTIVATE(주도권 반환).
  - **1단계 한계(정직)**: ① 지하철 탑승 확정 여정만(버스는 프로세스 유지만) ② 대기 중에는 오버레이(알약)·앱 화면 없음 — 상주 알림 문구와 하차 알림만 ③ 앱을 다시 열면 웹이 여정을 복원하지 못해(여정 상태 저장·복원 없음) 화면은 빈 홈이고 대기 모드는 계속 돈다(알림의 [안내 종료]로 끔) — 2단계에서 복원 ④ 제조사 '모두 닫기'·강제 중지는 못 막음 ⑤ **자바는 이 환경에서 컴파일·실행 못 함 — CI 컴파일 + 실기기 확인 필요**. 다음 단계: 여정 상태 저장·복원 → 오버레이를 서비스로 → 버스 포함.
- **대기 모드 2단계 — 오버레이·재개 카드·버스**(YJ: "웹뷰를 안 쓰고 네이티브로 가능하면 그렇게, 카카오 방식으로, 끝까지"). 원칙 그대로 **계산은 엔진, 그리기는 네이티브**.
  - **엔진**(`engine/ride-standby.js`, 워커 s12): 응답에 `overlay`(OverlayPlugin.update 와 같은 모양: cells·cur·base·theme·line1·pill·line2·alert·alertAt·pre·moving·rs)와 `view`(재개 카드용 {text,line1,line2,curIdx,at}) 추가. 입력 state 에 `ovl` = 웹이 맡겨 둔 **그림 틀**(`cells`: 앱 경로 화면 칸의 이름·노선 라벨·점/선 색 + 이동 중 문구 `m`, `map`: 칸→노드 번호(도보 칸 -1), `base`, `theme`)이 있을 때만 `overlay` 를 만든다. 엔진이 채우는 것: 칸 시각(`arr`), 현위치 칸(도보 칸 제외), 이동 중(`pos.moving` — 시각표 기준일 때만), 알약 문구(다음역(이동중)), 남은시간 줄(목적지 기준), 하차 임박 단계(2→1, 목적지 3정거장 전 pre), 도착하면 rs=[안내 종료] 줄, done 이면 `active:false`. 오버레이 진동은 끈다(알림이 진동한다 — 중복 방지).
  - **앱(JS)**: `_ovlStrip(st, full)`(처음 칸부터 전부 + 칸→노드 `map`), `_ovlStandbyFrame()`(그림 틀, 같은 경로면 60초 캐시, 끄기 `_ovlStripOff`)를 `_ovlStandbyBuild` 가 state.ovl 로 맡긴다. **버스 포함**: `_ttFirstOn` 조건 제거(승차 전 `_htlNotDeparted` 는 맡기지 않음) — 엔진이 시각표/GPS 증거를 가려 계산. 앱을 다시 열면 1.8초 뒤 `Overlay.standbyStatus()` 로 물어 **'경로 안내가 이어지고 있어요' 카드**(엔진 view 문구 + [안내 종료], 5초마다 갱신)를 띄운다(`_ovlStandbyCardPoll/Draw`, `#sbCard`). 대기 모드가 돌려준 오버레이를 웹이 되받을 때(`keepAlive(on)` 전환) 오버레이 키를 비워 바로 다시 보낸다.
  - **네이티브**: `OverlayPlugin` — `update()` 본문을 `applyUpdate(JSONObject)` 로 분리(웹·대기 모드 공용). 액티비티가 사라져 대기 모드로 넘어갈 때 오버레이 창을 내리지 않고 `hosted` 로 쥔다(`hostedOk` = 넘길 때 오버레이를 쓰던 경우만). `KeepAliveService.step()` 이 엔진 답의 `overlay` 를 `OverlayPlugin.standbyPush` 로 넘겨 그린다; `view` 는 prefs 에 적어 `standbyStatus()` 가 돌려준다. 앱을 다시 열면(새 인스턴스 `load()`) 쥐기를 이어받고 옛 창은 거둔다(다시 밀어 닫아도 이어짐: `handOver = (journeyOn||hosted) && hasPacket`). hosted 동안 웹 `update` 는 무시, 5초 틱·서비스 끄기 로직은 건너뜀. 손짓: 알약/손잡이=앱 열기, [안내 종료]=서비스 STOP, 그 밖(탑승·되돌리기·추천)은 웹이 있어야 하는 일이라 안 함. 대기 모드가 끝나면(`stopStandbyLoop`) `standbyHide` 로 창을 내린다.
  - **한계 우회 라운드**(YJ: "한계를 우회해줘, 카카오처럼 / 탑승 확정되면 시간표 기준으로 전진하고 GPS 는 영점 / 모든 계산은 엔진, 앱은 그림만"; 워커 s13): ① **전체 화면 이어보기**(`#sbScreen`, `_sbScreenDraw`) — 앱을 다시 열면 빈 홈 대신, 엔진이 준 `overlay`(칸·현위치·배너·남은시간·도착 시 [안내 종료])를 그대로 그리는 전체 화면을 띄운다. 웹은 계산 없음(엔진 응답을 그리기만). [홈 보기]=카드로 접기, [안내 종료]=서비스 STOP. ② **엔진 배너**(`overlay.banner`: 하차/환승 임박 문구 "OO까지 2정거장 남았어요"·"다음 정거장 OO — 내릴 준비하세요"·"OO에 도착했어요")·`destName` 추가. ※ "시각표 기준 진행 중" 같은 기준 표시는 화면에 **없다**(YJ: 사용자는 내 위치와 마커만 맞으면 됨) — 탑승 확정 후 시각표로 전진하고 GPS 는 영점만 쓰는 건 엔진 내부 동작일 뿐 보여주지 않는다. ③ **프로세스가 죽어도 되살리기**: `KeepAliveService` START_STICKY — `intent==null` 재시작이면 prefs 에 저장해 둔 상태(`state`·`view`·`overlay`)로 대기 루프를 이어 알림·알림음을 계속한다(안드로이드 12+ 의 FGS 재시작 제한이면 `showForeground` 가 잡고 stopSelf). 되살아난 프로세스엔 Activity/Bridge 가 없어 **오버레이 창은 못 띄움(알림만)**.
  - **한계(정직)**: ① 앱 '타임라인 지도 화면' 자체의 복구는 못 함 — 전체 화면 이어보기(엔진이 그린 칸 목록)로 대체. 완전한 복구는 확정 경로 원본(`secs`)을 저장·복원해야 함(미구현, 위험) ② 대기 중 오버레이/이어보기에서 [탑승]/추천/되돌리기 없음 ③ 탑승 **전** 여정은 대기 모드로 안 넘김(탑승 확정은 웹 로직) ④ 버스 대기 모드는 GPS 증거 기반이라 지하·터널에서 지하철보다 정확도 낮음 ⑤ 제조사 '모두 닫기'·강제 중지는 못 막음(카카오도 동일) ⑥ **자바(OverlayPlugin hosted·KeepAliveService·sticky)는 이 환경에서 컴파일·실행 못 함 — CI 컴파일 + 실기기 확인 필요**. 확인할 것: 앱 밀어 닫은 뒤 알림·오버레이 계속 갱신, 다시 열면 전체 화면 이어보기, [홈 보기]→카드, [안내 종료], 최근 앱에서 지운 뒤/프로세스 종료 뒤 알림이 되살아나는가.
- **시뮬 재확인 라운드 (2026-10-14, 워커 s14)**: YJ "내가 문제 제기했던 부분들 시뮬 돌려봐" → `test/sim/ride_sim.js` 116개 재실행 + 새 `test/sim/standby_sim.js` 66개(대기 모드). 결과·해석은 `test/sim/RESULTS_2026-10-14.md`. 고친 것 2가지: ① **버스 정상 탑승이 10분쯤 뒤 '승용차'로 오판돼 재탐색**(5efa1c9 회귀) — `rtBus` 가 궤적이 점 수 상한(240)·10분 창 끝까지 찼으면 '승차 정류장을 지난 적 없음'을 단정하지 않는다(`trail_capped`), ② **버스(시각표 기준 아님) 대기 모드에서 GPS 가 10분 넘게 끊겼다 돌아오면 영점이 영영 안 잡혀 알림이 하나도 안 나감** — `engine/ride-standby.js rsResync`(앞쪽 정류장 150m 안의 신선한 정확한 두 점 + 계획 소요 40% 경과 시 통과로 인정). 남은 것: 지하철 먼저 계획의 이탈(다른 차·중간 하차)은 설계상 재탐색 안 함 / 4분 넘게 늦는 버스는 정류장에서 3분 서 있으면 재탐색 / sub_sub 마커 최대 1정거장 어긋남(지하 GPS 없음).
- **시뮬 추가 라운드 (2026-10-14, 워커 s15)**: YJ "고치지 못한 것 전부 진행 · 계산은 엔진 · 카카오지하철처럼 네이티브 활용". ① `ride-track rtOffSubRiding` — 지하철 탑승 확정 중에도 정확한 지상 좌표가 2분 가까이 전부 경로선 600m 밖이면 이탈(후보 경로 갈아타기는 계속 막음). ② 앱 `_PLAT_GRACE_BUS_MIN`=10분(늦는 버스를 놓친 것으로 보지 않음). ③ 대기 모드 엔진: GPS 3분 끊기면 버스도 계획 시각표대로 이어감(`st.dr`), 대기 모드 이탈 알림(`type:'offroute'`, 한 번, 벗어난 동안 하차 알림 보류, 15분 뒤 종료) — 네이티브 자바는 변경 없음(엔진이 준 알림을 그리기만). 시뮬 116개 문제 36→10, 정상 탑승 재탐색 0/35, 대기 모드 84건 통과. 결과·남은 한계: `test/sim/RESULTS_2026-10-14.md` §3.
- **배포 순서**: 워커 s15 먼저(s14 이하는 지하철 중 이탈·대기 모드 이탈 알림·버스 GPS 끊김 시각표 이어가기가 없음)(s12 이하에는 banner/destName 이 없어 배너만 빠짐, s11 에는 overlay/view 도 없어 오버레이가 안 뜸 — 앱은 깨지지 않음), 그다음 APK.
- **갤럭시 절전 제외 (2026-10-14, 앱+APK만 — 워커 변경 없음)**: YJ "이앱은 대부분 갤럭시에서 구동될거야 · 우리앱에 필요한거 추가해줘 · 계산은 엔진 · 그림은 앱". 삼성 One UI 는 일반 '배터리 최적화 제외'와 별개로 Sleeping(약 3일 미사용: Job·Alarm·**포그라운드 서비스까지** 제한)·Deep sleeping(16일 등 장기 미사용)을 둔다 → 사용자가 '자동으로 절전하지 않는 앱(Never sleeping)'에 넣어 줘야 한다(출처: developer.samsung.com/mobile/app-management.html, dontkillmyapp.com/samsung).
  - **네이티브**(`PowerPlugin`, 추가 메서드 3개): `deviceInfo()`(제조사·모델·sdk·`samsung`), `backgroundStatus()`(`bgRestricted`=앱 배터리 '제한됨', `standbyBucket` 1~5, `ignoring`), `openAutoSleepSettings()`(삼성 `com.samsung.android.sm.ACTION_OPEN_CHECKABLE_LISTACTIVITY` + 패키지 `com.samsung.android.lool` + `activity_type=2`; 못 열면 앱 정보 화면, 결과 `target`). 계산 없음.
  - **앱**: `_samAsk(why)` — 삼성에서만, **평생 한 번**(`gdm_sam_asked_at`), [설정하기]를 눌러야만 화면 이동. 순서: 위치 [동의] 1.8초 뒤 / 앱 켠 지 9초 뒤(동의한 사용자) / 배터리 안내의 [나중에] 직후 / 배터리 시스템 화면에서 앱으로 돌아온 직후. 다른 안내(`batAskOv`·`locDiscOv`·`bgPermOv`)가 떠 있으면 겹치지 않고 건너뜀. 설정 탭에 삼성에서만 보이는 카드 `#samSetCard`(다시 열기 + 앱 배터리 '제한됨' 경고). 안내문에 "최근 앱 화면에서 **모두 닫기**를 누르면 안내가 멈춘다"를 적음.
  - ⚠ 발견한 기존 결함: `toast()` 는 콘솔에만 쓰는 함수라 사용자에게 안 보인다 → 앱 정보로 빠졌을 때 안내(배터리 `fallback` 포함)는 `_samNote()` 가 화면 아래 안내줄을 직접 그린다. 다른 곳의 `toast()` 호출은 그대로(이번 범위 밖).
  - 시험: `test/sam_ask.ui.test.js` 13개 + `test/bat_ask.ui.test.js` 7개 둘 다 CI 매트릭스에 추가(bat_ask 는 그동안 CI 에 없었음). 네이티브는 스텁으로 javac 컴파일만 확인 — **실기기 검증은 못 했다**.
  - **한계(정직)**: ① 앱이 Never sleeping 목록에 들어갔는지는 읽을 방법이 없다(그래서 "설정됨" 표시 없음, 화면만 열어 줌). ② 삼성 딥링크가 막힌 One UI 버전은 앱 정보 화면으로 대체된다. ③ 최근 앱 "모두 닫기"·강제 중지는 어떤 앱도 못 막는다. ④ Play 심사: 배터리 최적화 제외 권한 사유 필요(위 배터리 안내 항목).
  - **실기기 확인 체크리스트(YJ)**: 첫 실행 → 위치 동의 → 배터리 안내(허용) → 갤럭시 안내 → [설정하기] → 목록 화면에서 + 로 길동무 추가 → 설정 탭에 '갤럭시 백그라운드 유지' 카드 보임 → 여정 시작 후 화면 끄고 5분 → 상주 알림이 계속 갱신되는지.
  - **누르는 횟수 줄이기 (2026-10-14, YJ: "누르는 횟수를 줄이게 해줘")**: 접근성 서비스로 설정 화면을 대신 누르는 자동화는 Play 심사·One UI 버전별 깨짐·사용자가 접근성을 따로 켜야 하는 번거로움 때문에 쓰지 않는다. 대신 갤럭시에서 배터리 안내가 필요한 경우 **두 안내 창을 한 창으로 합쳤다**(`_batAsk` 가 `deviceInfo` 로 삼성 확인 → 두 단계 설명). [설정하기] 한 번 → 기기 허용 창 → 앱으로 돌아오면 두 번째 창 없이 곧바로 삼성 목록(`window._samAuto`). 터치 수: 이전 6(설정하기·허용·설정하기·+·길동무·추가) → 5. [나중에]면 둘 다 건너뜀(설정 탭 카드에서 다시). 이미 배터리 제외했거나 배터리 안내를 이전에 본 갤럭시는 예전처럼 단독 갤럭시 안내(설정하기 → + → 길동무 → 추가). 더 줄이려면 목록 화면 위에 '+ 를 누르세요' 힌트를 띄우는 방법(다른 앱 위 표시 권한 사용)이 있으나 터치 수는 같고 헷갈림만 줄어든다 — 실기기 사용 뒤 필요하면.
  - **실기기 확인 + 순서 뒤집기 (2026-10-14, YJ 갤럭시 스크린샷)**: 앱 배터리가 **제한 없음**이면 삼성 '자동 절전 예외 앱' 선택 목록(제목은 "모든 앱")에 길동무가 **나오지 않는다**. 같은 화면에서 배터리를 **최적화**로 바꾸자 목록에 길동무가 나타남(YJ 확인, 11:37). 이전 순서(기기 허용 → 삼성 목록)는 허용하는 순간 목록에서 앱이 사라져 헛걸음이었다 → **순서를 뒤집음**: 합친 안내 [설정하기] → 삼성 목록(`_samOpen`, 이때는 아직 '최적화'라 보임) → 앱으로 돌아오면(`window._samFirst`) 기기 허용 창(`_batRequest`). 목록을 못 열어도 허용 창은 이어진다. 이미 '제한 없음'인 갤럭시는 단독 갤럭시 안내를 띄우지 않고(헛걸음 방지), 설정 탭 카드에 `#samSetTip`(목록에 안 나오는 이유 + 잠시 '최적화'로 바꿔 추가하고 되돌리는 방법)를 보인다.
  - **아직 모르는 것(정직)**: ① 삼성 목록에 먼저 넣고 나서 배터리를 '제한 없음'으로 바꿔도 목록 항목이 **유지되는지**(YJ 확인 대기). ② '제한 없음' 하나만으로 Sleeping 에서 보호되는지(삼성 문서에 없음 — 선택 목록에서 빼는 걸 보면 이미 제외 취급일 가능성이 크지만 확정 아님). ③ 앱 정보의 "사용하지 않는 앱 관리"(미사용 앱 권한 자동 삭제) 스위치가 켜져 있으면 몇 달 뒤 위치·알림 권한이 회수될 수 있다 — 앱에서 읽고 설정 화면을 여는 방법은 아직 안 만듦. ④ YJ 기기는 '다른 앱 위에 표시'가 꺼져 있어 오버레이가 안 뜬다(권한 안내는 별도).


## 2026-10-14(3) 네이티브 노선도 + 역 시간표 (YJ: "지하철 노선도가 확대 축소를 할때 렉이 걸리고 깨진다 → 네이티브지도화면을 기능을 현재처럼 완벽히 구현할 수 있으면 진행해줘 · 추가로 역을 눌렀을 때 시간표도 볼 수 있게")
원칙 그대로: **계산은 엔진, 앱(웹·네이티브)은 그림만.**

### A. 네이티브 노선도 (APK 재빌드 필요 · **실기기 검증 못 함**)
- **왜 부드러워지나**: 웹은 거대한 SVG(글자 600+개·선 수천 개)를 확대할 때마다 다시 그려 렉·깨짐이 났다. 네이티브는 노선도를 비트맵으로 한 번 그려 두고 손가락 중에는 GPU 행렬로만 확대·이동, 멈추면 선명하게 다시 그린다(주변 20% 여유 · 배율 0.6 미만에서는 영문 글자 생략 = 웹 `.lz` 규칙).
- **구조**
  - 데이터: `tools/metro-native/build.js` 가 SVG → `www/metro_native.bin`(GMN1, gzip, little-endian; 도형·라벨 글리프·클립·필터 25종 상태)를 만든다. **SVG 를 고치면 `node tools/metro-native/build.js` 로 다시 만들 것** — CI 가 `--check` 로 낡았는지 본다. 필터 상태는 앱의 진짜 `gmFilterLine` 을 돌려 기록한다.
  - 순수 Java(안드로이드 클래스 없음, JVM 에서 시험): `MetroMapData`(파서·역 찾기·누른 곳 판정) · `MetroCamera`(배율·이동·범위) · `MetroRenderer`(무엇을 어떤 순서로 그릴지; `Sink` 인터페이스).
  - 안드로이드 얇은 껍데기(CI 컴파일로만 확인): `MetroMapView`(비트맵 캐시·제스처·flash·hint) · `NativeMapPlugin`(Capacitor `NativeMap`: show/setRect/hide/destroy/setFilter/fit/centerOn/ensureVisible/setHint/snapshot/status, 이벤트 station·gesture·ready·error·centered).
  - 웹(`www/index.html`, `_nm*` 블록): 네이티브 View 를 WebView 위 사각형(CSS px × dpr)에 얹는다. 하단 막대·역 팝업·시간표 시트는 **지도 사각형을 줄여 피하고**, 지도 한가운데를 덮는 모달은 지도를 사진(snapshot)으로 깔고 네이티브를 숨긴다(`_nmDesired`).
- **기능 동등성**: 호선 필터(25종, 흐림 단계 포함) · 역 탭→같은 팝업 · 역 검색·내 위치 찾아가기(깜박임) · 처음 맞춤(서울역 중앙, 화면 높이에 전체 높이) · 최대 20배 · 지도 밖으로 안 밀림 · 안내 문구.
- **안전장치(자동으로 예전 웹 SVG 로 복귀)**: 플러그인 없음(웹/구 APK) · error 이벤트 · show 거절 · 보인 지 8초 안에 `ready` 없음 · 빈 그림. 연속 2번 실패하면 네이티브를 끈다. 설정 탭 `#nmSetCard` 스위치(`_nmSetUse`). localStorage: `gdm_nm_fail`, `gdm_nm_why`, `gdm_nm_off`.
- **시험(전부 CI 매트릭스)**: `metro_native_data`(원본 SVG ↔ 데이터 12) · `metro_native_java`(Java ↔ Canvas2D 기준 렌더러 픽셀 비교 14) · `metro_native_js.ui`(가짜 플러그인으로 앱 연결 20). 기준 렌더러 자체는 원본 SVG 와 픽셀로 맞춰 검증돼 있다.
- **실기기 확인 체크리스트(YJ)**: ① 지하철 지도 탭에서 두 손가락 확대·축소가 부드러운지 · 멈춘 뒤 글자가 선명해지는지 ② 호선 버튼 필터 · 역 이름 탭 → 팝업 · 검색·내 위치 ③ 팝업/시간표가 뜰 때 지도 깜박임 ④ 다른 탭 갔다 와도 지도 살아 있는지 ⑤ 설정 탭에서 네이티브 지도를 끄면 예전 웹 지도로 돌아오는지.
- **한계(정직)**: 안드로이드 자바 코드는 이 환경에서 **컴파일·실행을 못 해 봤다**(CI 컴파일만). 부드러움은 측정 못 함. WebView 위에 네이티브 View 를 얹는 방식이라 모달이 뜨는 순간 작은 깜박임이 있을 수 있다. 문제가 있으면 설정 스위치로 끄면 이전과 똑같다.

### B. 역 시간표 (엔진 + 앱 · 워커 s16 배포 필요)
- **엔진** `engine/next-train.js` `timetable(q)` + `engine/next-train-worker.js` `op=timetable`: `GET /next-train?op=timetable&line=&from=&day=DAY|SAT|SUN&baseMs=` (POST items 도 가능) → `{dayCode, today, days:[{code,label}], nowMin, dirs:[{dk,toward,times,first,last,nextMin,tomorrow}], noData}`.
  - 공식 시각표가 있는 노선(서울 1~9 · 인천1·2 · 김포골드라인)만. 없는 노선(신분당·경의중앙·공항철도…)은 `noData:true` — **지어내지 않는다**.
  - 토요일 자료가 따로 있는 노선만 평일/토/일 세 갈래, 아니면 평일 / 토·일·공휴일.
  - 방향 이름(`toward`): 노선 순서 끝 역. 2호선(순환+지선)과 두 방향이 모호한 경우는 비워 두고 앱이 상행/하행으로 표시. 지선이 있는 노선은 "OO 방면"이 부정확할 수 있음.
  - 자정 직후(04시 전)에는 전날 영업일의 1440+ 열차까지 보고, 오늘 남은 열차가 없으면 `tomorrow=true` + 내일 첫차.
  - 시험: `test/next_train_timetable.test.js`(493 확인). 워커 `/home/claude/route-v2/route-v2-worker.js` 에 이식(ENGINE_VERSION `route-v2-2026-10-14s16`) — **YJ 가 대시보드에 붙여 넣어야 앱에서 시간표가 나온다**(배포 전에는 "불러오지 못했어요" + 다시 시도).
- **앱** (`www/index.html`, `nmTtOpen/nmTtClose/nmTtLoad/nmTtRender`): 역 팝업의 3번째 버튼 `🕒 시간표`(출발역·도착역 0·1번 순서는 그대로) → 아래 시트 `#nmTtSheet`. 노선 탭(이 역의 모든 노선을 한 번에 POST — 시각표가 있는 첫 노선을 자동 선택) · 요일 칩(엔진 `days`) · 방향 탭 · 시(時)별 분 목록 · 다음 열차 강조/지난 열차 흐림 · 자정 넘은 열차 "익일". 같은 (노선·요일) 응답은 60초 재사용. 웹 노선도·네이티브 노선도 모두 같은 시트(네이티브에서는 시트 위까지로 지도 사각형을 줄이고, 지도를 만지면 닫힘).
  - 시험: `test/station_timetable.ui.test.js` 12개(진짜 엔진 코드를 요청 가로채기로 연결). CI 매트릭스에 `next_train_timetable.test.js`·`station_timetable.ui.test.js` 추가.
- **배포 순서**: 워커 s16 먼저 → APK(또는 웹 배포). 워커가 구버전이면 시간표만 실패 안내가 나오고 나머지는 그대로.

### 2026-10-14(4) 실기기 점검 후 수정 — ㅁ·ㅂ 글자 · 시간표 "자료 없음" · 워커 한글 깨짐 (엔진 s17)
- **ㅁ·ㅂ 이 이상하게 나옴(네이티브 지도)**: 글자(글리프) 도형 2286개 중 1084개가 `fill-rule="evenodd"` 로 안쪽 구멍(ㅁ·ㅂ·ㅍ·ㅇ 일부)을 뚫는데 데이터에 이 규칙을 담지 않아 구멍이 막힌 채 칠해졌다(마곡나루 → "▮곡나루"). 이전 시험은 글자를 가까이서 비교하지 않아 놓쳤다(임계치 0.4% 가 글자 몇 개를 못 잡음). 수정: 글리프 use·라벨 조각의 shape 번호 맨 윗비트에 evenodd 를 실었다(`format.js`·`build.js`·`refrender.js`·`MetroMapData.opEo/inEo`·`MetroRenderer`·flash 그리기). 시험에 글자 10배 확대 엄격 비교(임계 0.12%) 4건 + 자바 2건 추가 — 옛 데이터에서는 실패함을 확인.
- **시간표가 "공식 자료 없음"**: 엔진 자체는 지도의 모든 (역, 노선) 824쌍에 시각표가 있다(TAGO·KRIC·서울 열린데이터 묶음 `tt-2026-09-06+tago-2026-10-09.7`). 실제 원인은 아래 **워커 한글 깨짐**. 남은 1건(7호선 총신대입구 = 이수)은 엔진에 별칭 `_TT_ALIAS` 추가로 해결. 새 시험 `test/timetable_coverage.ui.test.js`(앱의 진짜 역 목록 × `_metroLines` × 엔진 전수, 평일/휴일) — 하나라도 비면 실패, CI 매트릭스에 포함.
- **워커 한글 깨짐(중요)**: 13:26 에 배포된 route-v2 워커를 Cloudflare 에서 읽어 보니 모든 한글이 깨져 있었다('평일' → 'ÌèâÏùº'). 휴대폰에서 파일을 열어 복사할 때 UTF-8 로 못 읽은 것으로 보인다 → 경로 탐색까지 위험. 대책: `route-v2` 저장소 `make-ascii.js` 가 워커를 **ASCII 전용(\uXXXX)** 으로 바꾼다(acorn 토큰 비교로 동일함 검증 + 두 워커 응답 동일 확인). **대시보드에 붙여 넣을 파일은 항상 `route-v2-worker.ascii.js` 를 쓸 것.** 엔진 `route-v2-2026-10-14s17`.

### 2026-10-14(5) 경로 탭 규칙 재정리 · 걷기 15분 규칙 · 시간표 테마/밀어 닫기/캐릭터 놀이터 · 강아지·고양이 재렌더링 (엔진 s18~s19)
- **엔진 s18 (탭 규칙, route-v2 `ca38d95`)**: 최단시간 = 모든 후보 중 가장 빠른 것 · 최소환승 = `pickMinTransfer`(환승 최소, 같으면 빠른 쪽, 최단시간 탭보다 환승이 많을 수 없음 — `tabNormalize` 가 마지막에 다시 확인) · 지하철 탭 = `pickSubwayTab`(버스 타는 시간이 가장 짧은 것, 버스 여러 번 갈아타면 한 번당 10분 가산, 후보에 `dijkstra opt.busW`(버스 시간 배수 3·8)로 찾은 경로 포함) · 버스 탭 = 버스만 타는 후보 중 가장 빠른 것(`isBusOnlyRoute`, 지하철·열차 든 경로는 절대 안 들어감). 심야버스(`심야A21`·`N`·`12심야` 등 이름 기준)는 운행시각이 없어도 야간 창(밤~새벽)만 운행으로 본다(`busSvcNameWindow`). 시험 `test/tab_modes.test.js`.
- **엔진 s19 (걷기 15분 규칙, route-v2 `9882ea9`)**: 상수 `WALK_MAX_MIN = 15` (조절 변수, 0 이하면 꺼짐). 처음·마지막 걷기가 15분(표시 분 반올림 기준) 이상이면 그 정류장·역을 후보에서 빼고 걷기가 짧은 다른 정류장·역에서 버스/지하철을 타는 경로를 쓴다(`walkCapNodes`, `dijkstraRaw` 의 출발/도착 후보에 적용 — 모든 탭 공통, 탭별 기존 규칙은 그대로). 15분 안쪽 후보가 하나도 없으면(주변에 정류장·역이 없음) 어쩔 수 없이 그대로 두고 경로에 `walkOver:true` 를 붙인다. 15분 안쪽 정류장만으로 목적지에 닿지 못하면 상한을 풀고 다시 찾는다(경로없음보다 오래 걷는 경로). `shiftBoard`(순환 보정)와 직행 빨간버스 접근 거리도 상한 안. 최소환승(20·35분)·지하철 탭(25·12분)의 기존 걷기 기준은 `WALK_MAX_MIN` 을 넘지 않게 따라간다. **앱은 아무 계산도 안 한다**(엔진이 준 경로를 그리기만). 시험 `tab_modes.test.js` 6건(옛 엔진 s18 은 이 6건 실패), 합성 퍼즈에서 15분 이상 걷는 경로 182→81건(남은 건 모두 근처 정류장 없음 + `walkOver` 표시).
- **배포**: 엔진 s18·s19 는 YJ 가 `route-v2-worker.ascii.js` 를 Cloudflare 대시보드에 붙여 넣어야 적용(푸시만으로는 배포 안 됨). 배포 뒤 실제 엔진으로 탭 규칙 확인(`window.__run` 스윕)이 남아 있다 — 지금까지는 합성 노선망·단위시험으로만 검증.
- **앱: 시간표 시트·역 팝업 테마** — 고정 다크색을 CSS 클래스(`.nmp-*`, `.nmtt-*`)로 바꿔 다크/파스텔 변수(`--card`·`--text`·`--blue` …)를 따른다. 테마를 바꾸면 열려 있는 시트도 바로 바뀐다.
- **앱: 밀어서 닫기** — `_nmDragDismiss(el, closeFn, {scroller})` 공용(팝업·시트). 손가락을 따라 내려가고, 25% 이상 또는 빠르게 털면 닫히고, 모자라면 제자리. 목록이 위로 스크롤돼 있으면 스크롤 우선, 가로 끌기·칩 위 시작도 안전(끈 뒤 버튼 눌림 삼킴, 바깥 눌림으로 오인 방지 `_nmDragLast`). 네이티브 노선도에서는 닫으면 지도 사각형이 다시 넓어진다.
- **앱: 캐릭터 놀이터** — (16:07 수정, YJ "위쪽 공백 제거, 역명 옆 빈 칸에서 놀게, 배경 그라데이션 다양하게, 배경에 따라 행동도 다르게") 손잡이~제목 사이 띠를 없애고 놀이터(`#nmTtPlay`, 터치 안 가로챔)를 **역명 줄의 제목↔✕ 사이 빈 칸**(높이 46)에 둔다. 열 때마다 장면 8가지(`_RC.scenes`: day·sunset·meadow·candy·snow·sea·night·aurora) 중 하나 + 6종 캐릭터 중 2~3마리를 무작위로 뽑는다(`window._rcScene` 로 고정 가능). 장면마다 다크/파스텔 그라데이션 두 벌 · 배경 장식(구름·노을·나비·꽃잎·눈·파도·별·오로라) · 행동 비중/속도(밤=쉬기·느림+z 표시, 눈·꽃잎=콩콩·빙글·빠름, 풀밭=친구에게 다가가기, 노을=느긋). 버벅임 방지: 캐릭터 16프레임을 그릴 크기로 한 번 줄인 아틀라스, 배경 그라데이션·바닥 캐시(테마 바뀔 때만 재생성), 30fps 제한, 화면 숨김 시 정지(1회 그리기 평균 약 0.3ms, `window._rcPerf` 로 측정). 순수 장식 — 경로·시간 계산은 없다. 네이티브(Java) 그리기로 옮기는 것은 시트가 웹 DOM 이라 위치·터치·테마를 맞춰야 해 실기기 검증 없이 넣기 위험해서 하지 않았다(필요하면 다음 과제).
- **강아지(돌솜·뽀푸)·고양이(러블) 재렌더링** — `tools/chars3d/models.js` 에 다리 관절(`leg2`, `setLeg`)을 몸에 붙여 걷기·뛰기에서 몸과 다리가 떨어지지 않게 새로 만들고 스프라이트 3장(`www/chars3d/{dolsom,lovel,ppopu}.webp`) 교체, `D3` 기준선(base/ox)과 네이티브 `OverlayPlugin.cfg3` 도 새 시트에 맞춤. 시험 `test/timetable_theme_swipe_play.ui.test.js` 16건(CI 매트릭스에 추가), `loading_chars.ui.test.js` 가 기준선↔시트 일치 확인.
- **한계**: 실기기에서 보지 못했다(캐릭터 겉모습은 렌더 이미지로만, 네이티브 Java 는 CI 컴파일로만 확인). 엔진 규칙은 합성 망 기준 — 배포 후 실제 데이터 스윕 필요.
- **(16:47~17:00 추가, YJ) 놀이터 칸 없애기 · 캐릭터별 행동 · ✕ 제거** — 놀이터는 더 이상 칸(테두리·배경)이 아니다: 제목 오른쪽부터 시트 오른쪽 끝까지(높이 70, 위로 24px 트임), 배경(하늘·장식·바닥·나무·웅덩이)은 따로 그려 **좌우·위 가장자리를 투명 마스크로 흐려** 시트 배경과 섞는다. 캐릭터별 행동(`_RC.playStart` 상태기계): 두더지=땅속 두둑 이동→솟아남(솟는 3D 시트)→걷기→삽질(흙 튐)→거꾸로 쏙 들어감, 올챙이=웅덩이 헤엄→펄쩍 나와 돌아다님→웅덩이로 풍덩, 독수리=하늘 비행→내려앉아 걷기→다시 이륙, 고양이=나무로 가서 오름(몸 세움)→가지에 앉음→뛰어내리거나 뒷걸음으로 내려옴, 강아지=킁킁·쭈그려 응가(바닥에 남았다 사라짐). 장식물은 그 캐릭터가 있을 때만 나온다(고양이→나무, 올챙이→웅덩이). 시험용 훅: `window._rcIds`(캐릭터 고정)·`_rcScene`·`_rcClimb`, `_RC.playInfo()`. 시트의 ✕ 버튼은 삭제(밀어 내리기·바깥 누르기·네이티브 지도 만지기로 닫힘). 시험: `timetable_theme_swipe_play.ui.test.js` 21건(캐릭터별 행동은 시드 고정 난수로 240초 분량 시뮬레이션).
- **(18:03~18:10 추가, YJ) 역 팝업에도 놀이터 · 시간표로 이어받기** — 역을 누르면 나오는 팝업(`#svgStationPop`)의 역명 줄 오른쪽 빈 칸(`#nmPopPlay`, 시트의 `#nmTtPlay` 와 같은 칸 없는 스타일)에서 같은 놀이터가 돈다. 🕒 시간표를 누르면 `nmTtOpen` 이 팝업에서 놀던 장면을 `_RC.playSnap()`(장면·캐릭터·서 있던 가로 비율·방향·나무/웅덩이 자리)으로 받아 `playStart(host, snap)` 에 넘겨 같은 배경·같은 캐릭터가 같은 자리에서 이어 논다(팝업→시트 때 캔버스는 항상 1개). 팝업을 거치지 않고 시트를 열면 예전처럼 무작위. `svgRemovePopup()` 이 놀이터도 멈춘다. 그림 상태일 뿐 계산 없음(엔진 규칙 그대로). YJ 가 "화면전환 부드럽게 네이티브 가능하면 네이티브"라 했지만 팝업·시트는 웹 DOM 이라 네이티브로 그릴 수 없어(지도 위에 덮는 웹 화면) 웹 캔버스 최적화 + 장면 이어받기로 끊김을 줄였다. 시험: `timetable_theme_swipe_play.ui.test.js` 에 4건 추가(25건).
- **(19:00~19:15 추가, YJ) 인천1호선 도착 15초 늦음 → 중간역 10초 일찍 판정 (엔진 s20, route-v2 `6d3e160`)** — 원인: 시각표 기준 위치(pos)는 표시 도착 시각이 지나야 '그 역에 닿음'으로 본다(승차역 시각표 기준·실시간 위치 없는 노선). `ride-eta` 조절값 `arriveEarlySec: 10`(0 이면 끔) — `_rePos` 가 중간 경로역(승차역·최종 목적지 제외)의 도착을 이만큼 일찍 보고 from/to/t0/t1/segs 를 준다. 표시하는 도착 시각(etaMs·arr)은 그대로. **호선 구분 없이 지하철 탑승 확정(timetableFirst) 전 호선에 적용.** 영점 창(`ride-track` `zeroLeadSec`) 도착 15초 전 → 25초 전(끝은 도착 30초 뒤 그대로, `zeroWinSec` 55, 최종 목적지 '최근 구간' 재판정은 `zeroSlideSec` 45 유지). 버스 정류장도 같은 창을 쓴다 — YJ: 버스는 지상이라 GPS 가 계속 되니 일단 유지, 나중에 시험해 보고 수정. 영점 계산(GPS 통과 → 시각 밀고 당기기·notYet)은 그대로. 앱 코드 변경 없음(엔진이 계산, 앱은 받은 구간을 그린다). 시험: `ride_eta.test.js` 2건·`ride_track.test.js` 4건 추가. **배포 필요**: `route-v2-worker.ascii.js`(엔진 `route-v2-2026-10-14s20`)를 Cloudflare 에 붙여 넣어야 적용.
- **처음 설치 때 '다른 앱 위에 표시' 설정창 안내** — `_ovlAsk()` (평생 한 번, 키 `gdm_ovl_asked_at`): 위치 동의 → 배터리/삼성 절전 안내가 끝난 뒤(2.5초마다 살펴보다 다른 안내가 없을 때) 아직 권한이 없으면 이유를 설명하는 창을 띄우고, [설정하기] 를 누르면 시스템 '다른 앱 위에 표시' 화면을 연다(`Overlay.requestPermission`)·오버레이를 켠 것(`ovlOn=1`)으로 기록. [나중에] 는 요청 없이 닫고 꺼진 채(설정 탭 카드에서 켠다). 이미 허용·웹·안드로이드 8 미만은 건너뜀. 배터리·삼성 안내(`_batAsk`/`_samAsk`)의 '다른 안내 떠 있음' 검사에 `ovlAskOv` 추가. 시험 `test/ovl_ask.ui.test.js` 9건(CI 매트릭스 추가).
- **(19:20 추가, YJ 실기기 로그: 부평에서 마커 멈춤 · 갈산 뒤 도착시각 이상) 엔진 s21 + 앱** — 로그 분석(백그라운드 H 상태): ① 가려진 동안 엔진 응답이 18:46 이후 갱신되지 않았다 — 구간표(`pos.segs`)가 14구간(`posSegCount`)뿐이라 19:12 부평에서 끝나 마커가 `그림=16→16 이동=0` 으로 굳었다(앱을 켜면 다시 물어 풀림) → 엔진 `posSegCount` 14→80(남은 구간 전부). 앱 `_etaRequest`: 응답 없는 요청이 `_etaSt.busy` 로 굳어 새 요청이 막혔을 가능성(가려진 동안 중단 타이머가 안 돎) → 제한 시간+3초 넘기면 끊고 새로 보내며 옛 요청의 뒤늦은 응답은 seq 로 버린다. ② 앱을 켠 19:16:12 에 쌓였던 위치가 한꺼번에 와 모두 '지금' 시각(`Date.now()`)이 찍혔다 → 엔진 영점이 동수 +6.2분·부평 +4.2분·부평시장 +2.2분…(통과 시각이 전부 19:16)으로 읽었다 → 앱: BG 위치 콜백이 `location.time`(잡힌 시각)을 쓰고(없거나 미래·1시간 전이면 받은 시각), `_evAddFix` 로 궤적(`_ev.trail`)에 제 시각 순서대로 넣는다. 엔진 `rtSane`(ride-track, `trailMaxSpeedMps` 60): 같은 시각인데 멀리 떨어진 좌표는 사실일 수 없어 뒤에서부터 보며 버리고 최신 것만 쓴다(영점·통과·아직안닿음 모두). 시험: `ride_track` 4건·`ride_eta` 1건(엔진), `bg_fix_time.ui.test.js` 3건. '갈산 → 작전 19:51(+34분)' 은 로그가 19:16:22 에서 끝나 확정하지 못했다 — 위 몰림 증거 때문일 가능성이 높다(배포 뒤 재현되면 로그 요청). **엔진 재배포 필요**(`route-v2-worker.ascii.js`, `route-v2-2026-10-14s21`).
- **(19:36 추가, YJ) 게시판 한 번에 한 글만 펼침** — `_renderPost` 헤더를 누르면 이미 열린 다른 글은 접고(`window._commOpenPosts` 를 새 글 하나로 교체), 위쪽 글이 접혀 화면이 밀리지 않게 스크롤 보정. 시험: `tabs_smoke` 의 '한 번에 한 글만' 항목.
- **(19:38 추가, YJ 실기기 로그: 계양역에서 아라역 가는 중 갑자기 버스 경로로 바뀜) 지하철 탑승 확정 중 버스 전환 금지** — 원인: 엔진 쪽 `suppress:'subRiding'` 은 이탈 판정에만 걸려 있었고, 앱의 실시간 차량 매칭(`_vehTick/_vehApply`)이 계양역 곁(327m)의 버스 30번을 잡아 `_applyRiddenRoute` 로 경로를 갈아 끼웠다. 수정: `_trkSubConfirmed()`(탔다 확정 + 지하철 + 엔진이 버스 아님이 아님) 이면 차량 매칭은 묻지도 않고 이미 잠긴 차량은 풀며, `_applyRiddenRoute` 도 false. 시험: `ride_vehicle_app` ⑨(38/0).
- **(19:34 추가, YJ) 영점 초 단위 밀고 당김 (엔진 s22)** — 엔진은 이미 ms·소수 분으로 계산했지만 (가) 통과 시각이 '가장 가까운 샘플'이라 샘플 간격만큼 틀렸고 (나) 앱 `_zeroStampPass` 가 15초 안 변화를 '같은 값'으로 버려 초가 쌓였다. 수정: `rtPassTime` 이 앞뒤 두 샘플(간격 ≤ `passInterpMaxGapSec` 30초, 정확도 통과) 사이에서 역에 가장 가까운 순간을 직선 보간(ms), 앱 임계값 15초→1초. 시험: ride_track(보간 5건), ride_eta('초 단위까지' — 통과 12초 차이는 뒤 etaMs 12초 차이, 이전 수준 24초 안이어도 영점이면 유지 안 함). 표시(HH:MM)는 여전히 분 반올림이지만 내부 etaMs 는 초 단위로 쌓이지 않고 매번 통과 − 예정으로 다시 계산된다.
- **배포**: 엔진 s20~s22 는 `route-v2-worker.ascii.js` 를 Cloudflare 에 붙여 넣어야 적용. 실기기 미확인.
- **(20:28 추가, YJ) 시간표 시트 오르내림을 120Hz 처럼 부드럽게** — 원인: ① 시트를 열 땐 애니메이션이 없었고 ② 닫을 땐 시트가 움직이는 동안 150ms 틱(`_nmTick`→`_nmSync`)이 시트의 '움직이는 위치'를 보고 네이티브 지도 크기를 계속 바꿔(`setRect` → 비트맵 재생성) 계단처럼 끊겼다. 수정: 시트는 WAAPI transform(`_nmSheetMove`, 열기 320ms `cubic-bezier(.2,0,0,1)` / 닫기 240ms `(.4,0,.2,1)`, 합성기가 돌려 메인 스레드가 바빠도 부드러움, WAAPI 없으면 CSS transition). `_nmDesired` 는 시트의 '멈출 자리'(`_nmRest`: innerHeight−offsetHeight, 닫는 중엔 `_nmTop`=innerHeight)를 기준으로 해 움직이는 동안 지도 사각형이 바뀌지 않는다. 지도는 `_nm.animNext` 로 같은 시간·곡선을 받아 `NativeMap.setRect({anim,e1..e4})` 한 번 — 네이티브(`NativeMapPlugin.animateRect`)가 실제 크기는 한 번만 바꾸고 그 사이는 `setClipBounds` 로 '보이는 아래쪽 끝'을 ValueAnimator(PathInterpolator)로 옮긴다(커질 땐 먼저 큰 크기+잘라내기, 줄 땐 끝에서 크기 변경). `MetroMapView.dispatchTouchEvent` 는 잘라낸 아래쪽 만짐을 받지 않아 아래 시트가 받는다. 닫을 땐 시트가 지도 확장이 시작된 뒤(`_nmAfterSync`, 최대 120ms)에 내려가고 `pointer-events:none`+`_nmClosing` 으로 지도 가림 판정에서 빠진다; 끌어서 닫을 땐 손가락 위치(dy)에서 이어 내려간다. 시험: `station_timetable` '부드러운 시트'. 한계: 실기기 미확인(특히 clipBounds 가 MetroMapView 에서 기대대로 보이는지 · 크기 변경 시점의 지도 한 번 튐), 네이티브 Java 는 스텁 컴파일만 해 봤고 진짜는 CI 가 컴파일. 역 팝업(`svgStationPop`)은 아직 예전 방식.
- **(21:42 추가, YJ 사진: 시간표가 올라오는 도중 지도 아래가 흰 빈 공간 · 역 팝업도 부드럽게 · 내려가는 만큼 뒤의 지도가 자연스럽게 나오게) 지도가 시트 위쪽 끝을 따라간다** — 원인: 앞 수정(20:28)은 지도의 '보이는 끝'을 처음→최종 크기로 곡선 이동시켰는데 시트가 가는 길(화면 아래→멈춘 자리)과 범위가 달라, 시트가 아직 도착 전인 자리가 흰 빈칸으로 보였다(지도는 이미 줄어든 최종 크기). 수정: ① `NativeMap.setRect` 에 `tFrom`·`tTo`(시트 위쪽 끝의 CSS y 시작·끝)와 `fullH`(팝업이 사라진 뒤의 지도 전체 높이) — 네이티브(`animateRect`)가 같은 시간·곡선의 진행도 p 로 `보이는 끝 = clamp(tFrom+(tTo−tFrom)·p)` 를 매 프레임 계산 → 시트가 지나간 자리에 지도가 바로 이어진다. ② 신규 `NativeMap.follow({x,y,w,h,bottom,dpr})` — 손가락으로 끄는 동안 지도를 전체 크기로 두고 보이는 끝만 프레임당 한 번 따라 옮긴다(`_nmFollowStart/Move/Snap`, `_nm.following` 동안 `_nmSync` 는 지도 크기를 안 건드림, 8초 안전장치). 놓아서 닫을 땐 손가락 자리(tFrom=멈춘 자리+dy)에서 setRect, 모자라면 180ms 되돌림(`_nm.rect=null` 로 다시 보냄). ③ 시트는 지도가 시작을 받은 뒤(`_nmAfterSync`, 최대 120ms)에 올라오고 내려간다. ④ **역 팝업도 같은 방식**: `svgClosePopup(dy)`(끌어서·바깥 눌러서 닫기, 다른 곳의 `svgRemovePopup` 은 즉시 제거 그대로), `_nmRest`·follow. 팝업 '열기' 애니메이션은 아직 없다. 시험: `station_timetable`(14) 신규 '지도가 시트 위쪽 끝을 따라간다'. 한계: 실기기 미확인(follow 호출이 프레임당 1회 브리지 — 느리면 끊길 수 있음), Java 는 스텁 컴파일만 + CI.
- **(06:05 추가, YJ) 역 팝업 열릴 때도 올라오는 애니메이션** — `svgShowPopup` 이 `_nmSheetPrepareIn(pop)`(시간표 시트와 같은 320ms 곡선, 팝업 transform + 지도 보이는 끝이 팝업 위쪽 끝 vh→vh−H 를 따라 줄어듦, `fullH`) 을 쓴다. 이미 팝업이 떠 있다가 다른 역을 누르면 애니메이션 없이 바로 교체(`_hadPop`). 시험: `station_timetable`(15) '역 팝업이 열릴 때도 올라온다'. 한계: 실기기 미확인.
- **(06:38 추가, YJ: 가끔 팝업 애니메이션이 안 나옴 · 팝업을 위로 밀면 시간표) ** — ① 애니메이션이 빠지던 원인: `svgShowPopup` 이 '이미 팝업이 있으면 바로 교체'로 판단했는데, 닫히는 중이거나 아직 올라오는 중인 옛 팝업(`_nmClosing`/`_nmIn`)도 '있는 것'으로 쳤다(닫자마자·연달아 누를 때). 이제 자리 잡은 팝업만 '떠 있음'으로 치고, 그 경우 교체엔 작은 페이드(180ms)를 준다. ② `_nmDragDismiss` 에 `o.onUp`: 위로 밀기(−8px 넘으면 시작, 손가락을 30%만 따라가는 고무줄, 56px 넘게 또는 빠르게 털면 실행, 모자라면 제자리, 되돌려 아래로 가면 아래로 끌기로 전환). 역 팝업만 `onUp → nmTtOpen(name, _ls)`(시간표). 시험: `station_timetable`(16) '위로 밀면 시간표'. `timetable_theme_swipe_play` 의 팝업 놀이터 시험은 올라오는 애니메이션이 끝난 뒤 자리를 재도록 고쳤다.
- **(08:05 추가, YJ 사진 3장: 역 팝업을 위로 댕겨도 시간표가 부드럽게 안 나옴 · 팝업 오른쪽 애니메이션(캐릭터)이 가끔 빠짐)** — ① **캐릭터가 빠지던 진짜 원인**: 놀이터(`_RC` 의 `play`)는 전역에 하나뿐인데 (가) 옛 팝업·시트가 닫히며 늦게 부르는 `playStop()` 이 새 팝업의 놀이터까지 껐고 (나) 닫히는 중인 옛 호스트가 쥐고 있으면 새 `playStart` 가 조용히 false 로 끝났다. 수정: `playStart` 는 가장 나중에 부른 쪽이 이김(`S.host`), `playStop(only)` 는 그 칸(host)의 놀이터일 때만 멈춤, `svgRemovePopup`/`svgClosePopup`/`nmTtClose` 는 자기 칸만 정리(시트는 내려가는 애니메이션이 끝난 뒤). ② **위로 댕기면 시간표가 손가락을 따라 올라옴**: `_nmDragDismiss` 에 `onUpStart/onUpMove/onUpEnd` 훅. 댕기기 시작하면 `nmTtOpen(name, lines, pop)`(drag 모드)이 시트를 화면 아래에 만들어 `_nmTtDragCtl` 컨트롤러를 돌려주고, 손가락 위치만큼 시트 transform, 뒤의 네이티브 지도는 `follow`(보이는 끝 = min(시트 위쪽 끝, 팝업 위쪽 끝))로 따라간다(팝업은 그대로 · 캐릭터도 팝업에서 계속 놂). 놓으면: 56px 넘게/빠르게 → 올라온 자리에서 이어서 끝까지(`_nmSheetPrepareIn(s, fromDy, tFrom)`, 지도 setRect tFrom=손가락 자리) 후 팝업 제거·캐릭터를 시트로 이어받음, 모자라면 도로 내림(`nmTtClose(false, fromDy, {tFrom,tTo})`, 팝업·캐릭터 그대로), 위로 가다 되돌려 아래로 끌면 시트는 조용히 치우고 아래로 닫기. 곁다리 수정: 팝업 바깥 눌림 닫기에 `_nmDragLast` 검사(끌다 바깥에서 놓아도 안 닫힘), 팝업 `user-select:none`, 마우스 mousedown 때 남은 글자 선택 해제(끌어가기 가로채기 방지). 시험: `station_timetable.ui.test.js`(위로 댕기기 전 과정, 캐릭터 소유권 2개 시험). **실기기 미확인** — 네이티브 `follow` 가 프레임마다 브리지를 거쳐 기기에서 끊길 수 있음. 엔진 변경 없음.
- **(09:41 추가, YJ 사진: 버스 경로에서 정류장을 누르면 지도·위치가 나옴 → 없애고 출발/도착 설정 흐름으로)** — 버스 경로 시트(`#busRouteModal`)의 정류장 줄을 누르면 더는 지도·네이버/카카오 길찾기 패널이 펼쳐지지 않는다(`_brStopMap` → `_brStopPick`; 근처 정류장 카드의 🗺️ 버튼은 그대로). 흐름: ① 정류장 누름 → 시트 하단 바(`#brPickBar`)에 [출발지로 설정] ② 누르면 '출발지로 설정되었습니다' 팝업(`_pickPop`, 앱엔 토스트가 없다) + `_fmapSetLocation('start', {type:'bus',…})`(이전 도착지는 먼저 비움 — 안 비우면 옛 도착지로 바로 탐색), 경로 화면 유지, 하단은 '다른 정류장을 누르면 도착지로 설정됩니다' + [도착지는 역으로 설정]·[취소] ③ 다른 정류장 누름(출발지와 같은 이름은 무시) → '도착지로 설정되었습니다' + `_fmapSetLocation('dest', …)`(두 곳이 갖춰지면 기존 코드가 `fmapDoRoute` 를 부름 = 엔진 탐색) + 홈 이동 ④ [도착지는 역으로 설정] → 노선도 탭·지하철 화면(`_pickDestMode`, 하단 안내 글 `svgHint` 가 '도착지로 설정할 역을 누르세요'), 역을 누르면(`svgShowPopup` 이 가로채 `_pickStationTt`) 출발/도착 팝업 없이 시간표 시트 + 하단 [도착지로 설정]만(`#nmTtPick`) → 누르면 `_fmapSetLocation('dest', {type:'subway',…})` + 홈. 출발지를 정한 상태는 15분간 유지(`window._pick`, 닫았다 열어도 이어짐), 노선도 탭을 떠나거나 버스 화면으로 가면 '역 고르기'는 끝난다. 노선도 탭이 처음 열릴 때 버스로 되돌리는 MutationObserver 를 `_mapBusOpened=1` 로 막는다. 경로 계산은 전부 엔진(fmapDoRoute) — 앱은 선택 상태·화면만. 시험: `bus_pick_flow.ui.test.js`(CI 매트릭스에 추가). 실기기 미확인. 엔진 변경 없음.
- **(10:16 추가, YJ 사진: 하단 버튼이 가려짐 · 사람 모양 캐릭터 지워 달라)** — ① 버스 경로 시트 하단 바(`.brp-bar`)가 하단 탭(`.bnav`, 56px)에 가려져 [출발지로 설정] 버튼이 안 보였다 → 바 아래 여백에 탭 높이(56px)를 더해 탭 위로 올림(목록 `.bus-route-body` 도 아래 56px 여백). 시험: `bus_pick_flow` 에 '버튼 한가운데가 그 버튼에 닿고 탭 위쪽을 넘지 않음' 검사. ② 사람 모양처럼 보이던 것은 정류장 이모지 🚏(삼성 이모지로 사람이 서 있는 모양) — 앱 안 두 곳(노선 상단 칩·승차 줄의 기준 정류장 이름 앞, 하단 바)에서 모두 제거(`🚏` 0건). 경로 안내의 도보 🚶 아이콘은 '걷기' 구분 표시라 그대로 둠.
- **(10:33 추가, YJ: 출발지만 고르고 화면을 벗어나면 출발지를 없애고 처음부터)** — `_pickSetStart` 가 고르기 전 앱 상태(`_fmapStart/_fmapDest/S.start/S.dest`·입력창·화면 글자)를 `_pickSnap` 으로 적어 두고, 경로 화면을 벗어나면(`closeBusRoute` — ✕·바깥 누름·탭 이동) / [취소] / 역 고르기 중 노선도 탭을 떠나거나 버스 화면으로 가면 `_pickAbandon` 이 그 상태로 되돌리고 흐름을 끝낸다(다음엔 처음부터). 그 사이 출발지를 다른 곳에서 바꿨으면 건드리지 않는다. 예외: [도착지는 역으로 설정] 으로 가는 이동은 `_pickKeep` 플래그로 유지. 이전의 '닫았다 열어도 도착지 고르기가 이어짐'은 없앴다. 15분 지나도 같은 방식으로 정리. 시험: `bus_pick_flow` 6개(복원·바깥 눌러 닫기·탭 이동·역 고르기 유지/이탈).
- **(10:35 추가, YJ: 팝업을 위로 올리면 시간표가 팝업을 '가리는' 게 아니라 팝업이 올라가면서 시간표로 전환 — 팝업은 올라온 높이만큼 서서히 블러, 시간표는 진해지게)** — `_nmTtDragCtl` 이 손가락 높이 rev(0~H)로 진행도 p=rev/H 를 잡아 매 프레임: 시트 `translateY(H−rev)` + 투명도 `min(1, p·1.3)`, 팝업 `translateY(−rev·dk)` + `blur(p·8px)` + 투명도 `max(0, 1−p·1.5)`(dk=(팝업 위쪽 끝 − 시트 위쪽 끝)/H — 다 올라오면 팝업 위쪽 끝이 시트 위쪽 끝(vh−H)에 닿는다). 네이티브 지도 끝은 min(시트 위쪽 끝, 팝업 위쪽 끝)을 `follow` 로 따라가(`_nmFollowMove(dy, bottom)`) 지도가 줄었다 늘지 않고 단조롭게 시트 자리로 이어진다. 놓아서 올림: 시트(`_nmSheetPrepareIn(s, fromDy, tFrom, op0)` — `_nmSheetMove` 가 opacity 키프레임도 받음)와 팝업(끝까지 올라가며 blur 10px·투명 0 → 끝나면 제거, `_nmClosing`)이 같은 곡선·시간으로 마무리, 모자라면 시트는 내려가며 옅어지고(`PrepareOut` 의 `ov.o0`) 팝업은 또렷하게 제자리로(인라인 스타일 정리), 되돌려 아래로 끌면 팝업 스타일을 곧바로 풀고 시트는 치운다. `_nmDragDismiss` 는 up 모드에서 `onUpEnd` 가 있으면 팝업 transform 을 건드리지 않는다(컨트롤러가 담당). 계산은 손가락 위치→그림 값 변환뿐(엔진 무관). 시험: `station_timetable` '팝업을 위로 댕기면…' 보강. 실기기 미확인 — 매 프레임 blur·follow 가 기기에서 무거울 수 있음.
- **(11:00 추가, YJ: 시간표를 아래로 내리면 출발역·도착역 버튼이 있는 팝업이 다시 보이게, 올릴 때와 반대 애니메이션)** — 올릴 때의 `_nmTtDragCtl` 을 거꾸로 쓴다(`_nmTtDragCtl(sh, snap, popEl, rv)` 의 `rv`=되돌림). 시트를 끌어내리기 시작하면(`nmTtOpen` 이 등록한 `_nmDragDismiss` 의 `onStart`) `svgShowPopup(name, ls, {back:true})` 로 같은 역의 팝업을 만들어 (애니메이션·캐릭터 시작 없이) 시트가 다 올라온 때의 모습(위로 dk·H, 블러 8px, 투명)으로 대기시키고, 손가락이 내려간 만큼 rev=H−dy 로 같은 그림 함수를 쓴다: 시트는 `translateY(dy)`·점점 옅어지고(`min(1,p·1.3)`), 팝업은 위에서 내려오며 블러가 풀리고 또렷해진다. 지도 끝=min(시트 위쪽 끝, 팝업 위쪽 끝)을 `follow`. 놓을 때: 닫힘(25%·빠른 털기) → `end(false)` = 시트는 손가락 자리에서 내려가며 사라지고(240ms) 팝업은 같은 곡선으로 제자리·블러 0·불투명, 지도 setRect tFrom=끄던 끝 → tTo=팝업 위쪽 끝, 캐릭터는 `playSnap` 으로 팝업이 이어받음; 모자람 → `end(true)` = 시트가 도로 올라와 또렷해지고 팝업은 올라가며 흐려진 뒤 제거(시트 캐릭터 그대로). 도착지 고르기 모드(`_pickDestMode`)에선 되돌아갈 팝업이 없어 예전처럼 그냥 내려간다. 바깥 누르기·네이티브 지도 만지기로 닫는 길은 그대로(팝업 없이 닫힘). 시험 스위치 `window._nmNoBack`(옛 동작). 시험: `station_timetable` 신규 1건(19건) + 옛 '지도가 시트 위쪽 끝을 따라간다'는 `_nmNoBack` 으로 옛 경로 유지. 계산은 손가락 위치→그림 값 변환뿐, 엔진 변경 없음(s22 그대로). 실기기 미확인 — 팝업을 끌기 시작할 때 DOM 으로 새로 만들어 첫 프레임이 살짝 무거울 수 있고, 매 프레임 blur·follow 비용은 올릴 때와 같다.
- **(11:49 추가, YJ: 캐릭터 시계 위젯 — 가로·세로 × 블랙·화이트 4종, 시계 주변을 캐릭터가 돌아다님, 출퇴근 시각엔 응원/위로 + [출근하기]/[퇴근하기] → 앱 열려 길찾기; 12:07 "버튼 나올 땐 시계가 줄어들어도 좋겠다")** — 전부 네이티브(`native/`), 앱은 설정 전달·열림 처리뿐, 문구는 엔진, 길찾기는 기존 엔진 경로탐색.
  · **구조**: `WidgetGeo`(자리 계산, dp)·`WidgetSim`(캐릭터 상태기계: 걷기·쉬기·콩콩·시계 위 걷기·뛰어오르기·매달리기(진자)·강아지/고양이 응가(최대 3개, 8초 뒤 사라짐)·출퇴근 줄서기 cheer/comfort/warn)·`WidgetArt`(Surface 인터페이스로 그리기)는 android 와 무관한 순수 자바 → JVM 에서 시험(`test/java/WidgetJvmTest.java check`). `WidgetCore`(설정·장면·알람·RemoteViews·비트맵 갱신·화면 켜짐/꺼짐 수신) + `GdmWidgetBase/HB/HW/VB/VW/Receiver/Plugin`(Capacitor 플러그인 이름 `GdmWidget`: setConfig·takeLaunch·state·requestPin) + `native/res/`(레이아웃 4·위젯정의 4·배경 그림·문구).
  · **시계 글자는 시스템 TextClock**(분이 바뀌어도 깨울 필요 없음, 세로형은 시/분 두 줄). 캐릭터는 TextClock 위에 겹친 ImageView 비트맵을 프레임마다 `partiallyUpdateAppWidget` 으로 갈아 끼운다(10fps, 화면이 켜져 있을 때 45초만; 이후 바닥에서 쉬는 자세로 마지막 그림 → 정지 → 시트 해제; 화면 꺼지면 즉시 정지). 깨우기: 화면 켜짐/잠금해제(동적 수신기), 위젯 탭, 런처 갱신, 알람, 설정 변경.
  · **출퇴근 장면**: 앱이 `setConfig({on,mOn,eOn,morn,eve,days,mLat,mLng,eLat,eLng})` 전달(`_gwSync`, `_cmPersist` 뒤·시작·복귀 때, 같은 값이면 안 보냄). `on/mOn/eOn` 은 장소가 해석되는(= `_cmRouteFor` 성공) 쪽만 켠다 — 브리핑 알림 스위치와 별개. 위젯이 `evalScene`(요일·[시각, +90분)·오늘 끝낸 건 제외)으로 장면을 만들고 `scheduleNext` 가 정확 알람 1개만 건다(위젯이 없으면 알람 없음). 장면 시작 시 기본 문구 → 엔진 `GET /widget-say?kind&baseMs&lat&lng` 응답(`say`≤2줄·`mood`·`btn`)으로 교체. 버튼 → 앱 실행 + 인텐트 extra `gdm_widget_go` → `MainActivity`(CI 템플릿)가 `WidgetCore.captureLaunch` → JS `takeLaunch()` → `_gwGo(kind)` = `_cmRouteFor` → `_cmBriefRoute` → `_cmRouteFromBriefing()`(기존 브리핑 [경로탐색]과 같은 흐름). 열리면 그 장면은 끝난 것으로 침(`lastDone`).
  · **시계 축소(12:07)**: 장면 동안 `WidgetGeo.setCommute(true)` → 시계 글자 ×0.62(최소 14dp), 줄 서는 폭 `stageW` 은 캐릭터 3마리가 겹치지 않을 만큼 확보, 남는 폭을 말풍선·버튼에 준다. `WidgetCore.applyCommute` 가 바뀔 때만 글꼴을 다시 잰다. **위젯 칸 크기 자체는 런처가 정하므로 앱이 못 줄인다**(그 안에서 시계만 줄임).
  · **엔진 s23**: `/widget-say` (요일×출퇴근 문구 풀, 비·기온·공휴일·노선 공지 우선순위 위로/경고, 날씨는 좌표가 한국 범위일 때만). 시험 `route-v2/test/widget_say.test.js`. **YJ가 `route-v2-worker.ascii.js` 를 배포해야 s23 문구가 나온다** — 미배포여도 위젯은 기본 문구("오늘도 화이팅!"/"오늘도 수고 많았어요")로 동작.
  · **CI**: build-apk.yml 에 위젯 java 11개 + `native/res` 복사, MainActivity(`registerPlugin(GdmWidgetPlugin)`, `captureLaunch`, `onNewIntent` → JS 이벤트 `gdmWidgetGo`), 매니페스트 리시버 5개(위젯 4 + 알람/부팅/시간변경/앱업데이트 수신기). 시험 2개 추가: `widget_native_java.test.js`(JVM 자체점검 + android 스텁 컴파일 + XML 검증 + 워크플로·매니페스트 패치 실행), `widget_app.ui.test.js`(8건: 설정 전달·중복 방지·장소 없음·열림 → 길찾기·반대 방향·미설정 안내·추가 버튼·웹 폴백). 설정 화면 '🕒 캐릭터 시계 위젯' 카드(4종 추가 버튼 → `requestPin`).
  · **미확인(실기기 없음)**: RemoteViews 레이아웃·TextClock 숫자 상자와 실측(Paint) 정렬(삼성 One UI 글꼴), 런처의 부분 갱신 제한, 시트 메모리, 핀 요청 지원 런처. 로컬엔 진짜 android.jar 가 없어 android 부분은 손으로 쓴 스텁(`test/android-stubs`)으로만 컴파일했다 — **진짜 컴파일은 CI(gradle)가 처음**이다. 한계: 앱 프로세스가 죽어 있으면 화면 켜짐만으로는 움직임이 안 시작된다(위젯 탭·런처 갱신·알람 때는 시작). 배터리: 상시 서비스·폴링 없음, 알람 1개 + 화면 켜진 45초 동안만 10fps.
  · **위젯 CI 메모(12:50~)**: ① `.gitignore` 의 `android/` 규칙이 `test/android-stubs/android/**` 를 가려 CI 에서 스텁이 빠졌다 → `!test/android-stubs/android/` 예외 추가. ② 진짜 빌드(aapt)에서 `android:format24Hr` 속성 오타가 처음 드러났다 → `format24Hour/format12Hour`(시험에 속성 이름 대조 추가). 이제 **진짜 gradle 빌드 통과**(run 38681289051, debug APK 생성; 실기기 동작은 여전히 미확인). ③ CI 가 실패하면 시험 실패 항목·gradle 오류를 주석(annotation)으로 남기도록 워크플로 수정(로그 전체를 못 내려받아도 `gh api repos/.../check-runs/<job id>/annotations` 로 읽는다). ④ `tabs_smoke`·`station_timetable` 은 부하가 걸리면 가끔 실패하는 기존 흔들림이다(변경 전 코드도 로컬 부하 시험 4번 중 1번 실패) — 실패하면 `gh api -X POST repos/DullyYJ/subway-app/actions/runs/<id>/rerun-failed-jobs`.
- **(14:14 추가, YJ 실기기 스크린샷 보고: 배경 투명 + 위젯 크기를 시계 크기로 크게 + 버튼은 생성 후 3분만)** — ① 배경 없음: 레이아웃 루트의 `gdm_bg_*` 제거(파일 삭제), 시계 글자에 옅은 그림자, 말풍선·버튼은 판이 있는 모양(블랙=옅은 흰 판+검정 버튼, 화이트=진한 반투명 판+흰 버튼). **'블랙'=검정 글자, '화이트'=흰 글자**로 뜻을 바꿨다(레이아웃 파일 이름 `_dark`=블랙 변종은 그대로). 날짜 글자는 뺐다(GONE). ② 크기: 위젯 기본 칸을 가로 3×1·세로 2×2 로 줄이고(`targetCellWidth/Height`, 최소 크기 조정) `WidgetGeo` 를 다시 짜서 시계가 칸을 꽉 채운다 — 캐릭터가 올라설 머리 공간(charH+4)만 남기고 아래쪽에 크게 둔다(`T=min(높이 기준, 폭 기준)`, 최대 120dp). 시계가 칸을 채워 바깥 모서리 자리가 없으면 매달리기는 숫자 앞(안쪽 모서리)에서 한다(`hangX`). ③ 출퇴근 장면의 시계 축소는 최대 0.5배(+말풍선·버튼 자리가 모자라면 더; 세로는 아래 자리 계산 `fit`, 가로는 폭 `W-136`), 줄 서는 폭 `stageW`. ④ **버튼 3분**: 장면은 시작 시각부터 최대 90분 '대기'하지만 **화면이 켜져 처음 그려지는 순간(wake: 화면 켜짐·위젯 탭·런처 갱신·알람 때 화면이 켜져 있으면)부터 3분**(`armScene`, `SHOW_MS`)만 보이고, 알람이 3분 뒤 장면을 치우며 시계로 돌아간다. 안 눌렀어도 `lastDone` 에 기록해 같은 장면을 다시 띄우지 않는다. 설정 전달(`wake(…,"cfg")`)은 앱을 만지는 중이라 세지 않는다. 시험: `WidgetJvmTest check` 크기 7종(가로 230×90·180×80·300×100·360×160, 세로 170×210·130×250·160×320)에서 '시계가 칸에 크게', '(출퇴근) 말풍선·버튼 겹침 없음·말풍선 크기', '매달리기'. **3분 로직(armScene)은 안드로이드 쪽(SharedPreferences·알람)이라 JVM 시험이 없다 — 스텁 컴파일만 했고 실기기 확인이 필요하다.**
- **(15:04 추가, YJ 실기기: ① 위젯 고르는 화면에 시계 화면이 보이게 ② 강아지 두 종류에 꼬리 ③ 화면을 켤 때마다 캐릭터 교체; 15:13 비숑=길고 곱슬한 꼬리, 푸들=짧고 부드러운 꼬리)** — ① 위젯 4종의 provider xml 에 `android:previewImage`(`native/res/drawable-nodpi/gdm_preview_{hb,hw,vb,vw}.png`) 추가. 그림은 `WidgetJvmTest preview`(시계 화면 + 캐릭터가 시계 위·매달림·걷는 장면을 찾아 그림, 옅은 바탕 카드 위; 실제 위젯은 투명). 위젯 크기를 바꾸면 `java … WidgetJvmTest preview <시트 png 폴더> <out.png> <h|v> <W> <H> <dark|light> 10:09` 로 다시 만든다. ② 꼬리: 원인은 3D 모델(`tools/chars3d/models.js buildDog`)의 꼬리가 몸통 뒤 낮은 공 하나라 3/4 시점에서 머리·엉덩이에 가려진 것. 이제 **비숑(돌솜)=털공 7개가 등 뒤로 솟아 끝이 앞으로 말리는 긴 곱슬 꼬리, 푸들(뽀푸)=3개짜리 짧은 둥근 꼬리**(`o.tail:'long'|'short'`), 위로 솟아 머리 왼쪽에 보인다. **카메라는 예전 값 그대로**(`export.js` 에 `FIXV` 환경변수 추가: `FIXV='{"dolsom":[2.501,1.054,0.07],"ppopu":[2.6,1.101,0.078]}' node export.js dolsom,ppopu 16 14 && python3 assemble.py`) — 그래서 시트 크기·바닥줄·중심(앱 D3·`cfg`의 base/ox)이 하나도 안 바뀐다. 렌더 환경: three r160 은 `/home/claude/mrdoob/three.js/build/three.min.js`(npm 은 이 샌드박스에서 막힘), `NODE_PATH=/opt/node-tools/node_modules`. 앱 전체(로딩 캐릭터·시간표 놀이터·위젯)가 같은 시트를 쓰므로 모두 꼬리가 생긴다. 시험: `widget_native_java` 에 '꼬리가 보이고 칸 밖으로 안 잘린다'(꼬리 없던 옛 시트로 돌리면 실패하는 것 확인). ③ 화면 켜짐(`ACTION_SCREEN_ON`)마다 `reshuffle` 로 3마리를 새로 뽑아 갈아 끼운다(`WidgetSim.pickSet` — 직전과 다른 구성, 6마리 골고루; JVM 시험 포함). 잠금해제(`USER_PRESENT`)는 켜짐 직후 이어서 오므로 다시 안 바꾼다. 켜짐 경로에 빠져 있던 `refreshAll` 도 넣었다(장면이 시작될 때 말풍선·버튼이 엔진 응답을 기다리지 않고 바로 뜸 — 엔진이 실패해도 기본 문구로 뜬다). 한계: 켜짐 수신기는 앱 프로세스가 살아 있을 때만 동작(죽어 있으면 위젯 탭·런처 갱신 때 새 프로세스가 무작위로 뽑는다). 실기기 미확인.
- **(16:04~16:30 추가, YJ 실기기: 다른 앱을 쓰다 홈으로 돌아오면 캐릭터가 멈춰 있음 → "1~2분 움직이다 잠자기. 잘 땐 동물마다 종류에 맞는 집이 그라데이션으로 무작위 자리에 생기고 거기 들어가 자고, 자동으로 깨는 건 무작위, 사람이 위젯을 누르면 깨어나 돌아다니기")** — 원인: 예전엔 켜짐·잠금해제·위젯 탭·런처 갱신 뒤 45초만 움직이고 멈췄고, '홈으로 돌아옴'은 안드로이드가 위젯에 알려 주지 않아 앱이 그 순간을 알 수 없다. 그래서 화면이 켜져 있는 동안 순환한다: **놀기 1~2분(`AWAKE_MIN/MAX_MS`, 매번 무작위) → 잘 시간(`WidgetSim.bed`): 동물 종류별 집이 무작위 가로 자리에 0.9초에 걸쳐 서서히 생기고(스케일 0.82→1 + 투명도 0→1, 세로 그라데이션 색) 모두 자기 집으로 걸어가 들어감(`BED_WALK`→`ENTER`→`SLEEP`) → 동물마다 20~60초 뒤 무작위로 깨어 나오고(`EXIT`, 집은 서서히 사라짐) 모두 깨어 집이 없어지면 다시 놀기.** 집: 돌솜·뽀푸=개집(돌솜 크림벽+파란 지붕, 뽀푸 갈색벽+붉은 지붕), 러블=분홍 쿠션 바구니, 두덩=흙 굴, 술=나뭇가지 둥지, 챙챙=연잎 연못(`WidgetSim.houseKind`; `hides`: 개집·굴은 몸이 안 보이게 쏙 들어가고, 바구니·둥지·연못은 웅크린 몸이 보이며 앞벽 `houseFront` 가 아래를 덮음). 머리 위 zzz 는 시각으로 계산해 떠오르며(`WidgetArt.zed`, `Ch.zz` 로 서서히 진해짐) 멈춘 프레임에서도 보인다. 그라데이션을 위해 `WidgetArt.Surface.polyGrad`(안드로이드 `LinearGradient`, PC `GradientPaint`) 추가 — 시험용 스텁 `android/graphics/{Shader,LinearGradient}.java` 추가. 마지막으로 깨운 뒤 `SESSION_MS`(10분)가 지나 잘 시간이 되면 '깨울 때까지' 모드(`bed(true)`)로 모두 집에서 자는 모습(zzz)으로 멈춘다(`endAsleep`, 배터리 상한). 화면 켜짐·잠금해제·위젯 탭(`wake`→`resume`→`wakeAll`)은 자는 중에도 한 마리씩 시차(0.25초)로 즉시 깨운다(자러 가는 길·시계에서 뛰어내리는 중이어도). 출퇴근 장면은 안 잔다(옛 방식: 45초 뒤 줄 선 자세로 멈춤; 자러 가거나 자는 중 장면이 시작되면 깨어 줄을 서고 집은 사라짐 — `bedding` 플래그). 프레임: 깨어 있는 동안·집에 들어가는 동안 10fps, 모두 잠든 동안 5fps(`SLEEP_FRAME_MS`). 시험: `WidgetJvmTest check` '잠자리' 항목들(가로·세로 각각 40판: 종류 맞음·서서히 생김·자리 무작위·걸어 들어감·zzz 진해짐·20~60초 무작위로 깸·집 사라짐 + 깨울 때까지 모드·wakeAll·자러 가는 중 깨움·출퇴근 때 안 잠·자다가 출퇴근 시작·그림에 Z 3개씩+그라데이션) + `render … sleep|beddingMid` 그림으로 눈으로 확인(집 모양·앞벽·zzz). 한계: `WidgetCore` 의 위상 전환(phase 0/1/2, `bedUntil` 20초 타임아웃, `snapBed`, `endAsleep`)은 안드로이드 코드라 스텁 컴파일만 했고 실행 시험은 없다. 앱 프로세스가 죽어 있으면 이 순환도 못 돈다(위젯 탭·런처 갱신·알람이 깨움; 항상 돌리려면 포그라운드 서비스 토글이 따로 필요 — 논의만 했고 만들지 않음). 집 그림은 PC 에서 렌더해 본 것이고 실기기 모습은 미확인. '그라데이션'은 '서서히 나타남 + 집 색을 위→아래 그라데이션'으로 해석했다.
- **(16:27~16:55 추가, YJ: "동물들은 정해진 시간에 돌아다니게" → 곧바로 "안돼, 잠자는 건 최소화. 깨울 수 있는 신호를 받으면 일어나서 돌아다니고, 한 번 돌아다니면 2분 돌아다니게 하고 그냥 재워" + "시계 위젯을 누르면 앱이 열리며 커뮤니티 탭으로")** — ① 최종 동작(`16:30` 항목의 '1~2분 놀고 무작위로 자고 깨기' 순환과 중간에 만들었다 되돌린 '매시 정각 2분'제를 **대체**): 평소엔 모두 종류별 집(무작위 자리, 그라데이션)에서 zzz 하며 자고 있고(그림 한 장, 루프·갱신 없음), **깨울 수 있는 신호가 오면**(화면 켜짐 `ACTION_SCREEN_ON`·잠금 해제·런처의 위젯 갱신 `onUpdate`·크기 변경·알람) 마리마다 무작위(`ROAM_SPREAD`=0~3초)로 일어나 나와 **2분**(`WidgetSim.ROAM_LEN_MS`) 돌아다니다가 집으로 들어가 잔다(`bed(true)` → `endAsleep`: 다음 신호까지). 이미 돌아다니는 중에 오는 신호는 시간을 늘리지 않는다(켜짐 직후 잠금 해제가 이어서 와도 2분 그대로; 자러 가는 중이면 다시 일어난다). 화면을 켤 때마다 캐릭터 셋을 바꾸고 곧장 깨어난 모습으로 시작(`awakeHold`), 화면이 꺼지거나 2분이 끝나면 집에서 자는 모습(`settleFrame`). **앱 프로세스가 죽어 있으면 화면 켜짐을 들을 수 없으므로**, `ROAM_EVERY_MIN`(=10) 분마다 정각 기준 정확 알람(기존 `scheduleNext` 한 슬롯에 다음 출퇴근·장면 끝과 함께 가장 빠른 것을 건다; 소리·알림 없는 조용한 내부 타이머)이 프로세스를 되살려 수신기를 다시 달고, 그때 화면이 켜져 있으면 2분 돌아다닌다(화면이 꺼져 있으면 아무것도 안 함). 알람 간격은 상수 한 줄(60 의 약수). 배터리: 하루 144번의 짧은 깨어남 + 화면이 켜진 채 다른 앱을 쓰는 중에도 10분마다 2분 움직임(홈이 보이는지는 알 수 없으므로) — 실측 못 함. 앱 안에서 설정을 바꿀 때(`cfg`)는 동물을 깨우지 않는다. 출퇴근 장면은 그대로(안 잠, 45초 뒤 줄 선 자세로 멈춤). **위젯을 누르면 더 이상 동물을 깨우지 않는다**(누르면 커뮤니티 탭으로 가므로; 옛 `ACTION_POKE` 는 이미 깔린 위젯의 낡은 버튼용으로만 남김). ② 위젯 본체·말풍선을 누르면 `communityIntent`(런처 인텐트 + extra `gdm_widget_tab=community`) → `captureLaunch` 가 `pendingTab` 에 담고 → 플러그인 `takeLaunch()` 가 `{go, tab}` 을 돌려주고 → 앱 JS `_gwCheckLaunch` → `_gwOpenTab('community')` → `switchTab('community', #ni-community)`(막 켜져 탭 막대가 없으면 0.5초 간격 12번 기다림). 버튼([출근하기]/[퇴근하기])은 그대로 `gdm_widget_go`. 시험: JVM 알람 시각 계산(5개 시간대)·`asleepNow`·`wakeAll(20)` 무작위 기상(가로·세로) + UI 시험 2개(커뮤니티 탭 이동·한 번만 / 탭 막대가 늦게 생겨도 이동). 한계: `WidgetCore` 의 신호 처리·알람·위상 전환은 안드로이드 코드라 스텁 컴파일만 했고 실행 시험은 없다. 실기기 미확인 — 특히 삼성에서 '알람 및 리마인더' 권한이 꺼져 있으면 알람이 정확하지 않고, 화면 켜짐 수신기는 앱 프로세스가 죽으면 다음 알람(최대 10분) 때까지 못 듣는다.
- **(17:02 추가, YJ: "앱을 살리는 신호를 계속 넣어주면 안돼?" → 알림 없이 배터리 예외 + 알람 간격 줄이기)** — 알람 간격 10분 → **3분**(`ROAM_EVERY_MIN`, 60 의 약수). 알람은 프로세스를 되살리고 화면 켜짐 수신기를 다시 다는 용도이므로, 알람마다 2분씩 움직이면 배터리만 쓴다 → 마지막 움직임이 끝난 지 `ROAM_ALARM_COOLDOWN_MS`(10분)가 안 됐으면 알람으로는 안 움직인다(프로세스가 막 되살아나 `lastRoamEnd` 가 0 이면 움직임; 화면 켜짐·잠금해제·런처 갱신은 쿨다운 없이 항상 깨움). 배터리 최적화 제외·삼성 '절전 안 함'은 앱에 이미 있는 기능(`PowerPlugin`, 설정 탭 `_batRequest`/`_samOpen`)을 위젯 설정 카드에서 링크 두 줄로 바로 열게 했다(같은 앱 프로세스를 지켜 주므로 위젯에도 그대로 적용). 한계: 알람은 Doze(화면 꺼진 채 가만히 있음) 중엔 시스템이 약 9분에 한 번으로 미룰 수 있어 3분이 지켜지지 않을 수 있고, 삼성 '알람 및 리마인더' 권한이 꺼져 있으면 정확하지 않다. 화면 켜짐 신호는 프로세스가 죽은 동안 못 듣는다(다음 알람까지 최대 몇 분). 항상 켜져 있는 포그라운드 서비스(상단바 알림)는 YJ 가 알림 없는 쪽을 골라 만들지 않았다. 실기기 미확인.
- **(17:23~ 추가, YJ 스크린샷 3장: ① 부드러운 노선도 토글이 반응 없고 켜짐/꺼짐 모양이 안 맞음 ② 출퇴근 장소 자동완성에서 역 이름이 세로로 나옴 ③ 위젯 말풍선 칸이 너무 크고 버튼이 작음)** — ① `#nmSetOn:checked ~ #nmSetKnob/#nmSetDot` CSS 규칙이 인라인 style 에 져서 모양이 안 바뀌던 것 → `!important`(`_nmSyncCard` 가 인라인으로 칠하는 값과 겹치지 않게). 시험: `metro_native_js` '스위치: 켜짐=금색+점 오른쪽, 꺼짐=회색+점 왼쪽 — 눌러서 바뀌고 글자와 항상 같다'. ② `.cm-sug-name{flex:0 0 auto;max-width:72%;white-space:nowrap;ellipsis}` + 노선 안내 `.cm-sug-line` 은 줄임표로 먼저 줄어듦(역·버스 두 템플릿 모두). 시험: `widget_app.ui.test.js` '자동완성 목록: 역 이름이 가로 한 줄'. ③ **출퇴근 장면 크기 위계 = 시계 > 말풍선 글자 > 버튼 글자**(`WidgetGeo.sizeText`): 말풍선 글자 `bubTs`=세로는 상자 폭/12.5(13~18dp), 가로는 높이×0.11(12~18dp)에서 시작해 가로형은 높이가 모자라면 줄이고, 시계 글자보다 항상 작게; 버튼 글자 `btnTs`=말풍선×0.88; 버튼 높이=`btnTs×2.5`(최소 24~30dp, 옛 30dp·14dp보다 커짐), 가로 패딩 `btnTs×1.8`. **말풍선 상자는 글 줄 수만큼만**: `bubbleHeight()=줄수×bubTs×1.3+2×bubPad`(옛: 남는 높이를 전부 차지). 줄 수는 `WidgetCore.bubbleLines`(Paint.measureText 로 띄어쓰기 줄바꿈 시뮬)로 재서 `setCommute(true, lines)` 에 넣고, 줄 수↔글자 크기가 서로 오가면 큰 줄 수로 잡는다. **시계는 필요한 만큼만 줄어든다**: 세로형 시계 크기=`(H−머리공간−(캐릭터줄+말풍선+버튼+여백))/…`와 원래 크기 중 작은 쪽(옛 ×0.5 강제 축소 폐지), 가로형은 옆 칸 폭만큼만. 레이아웃 4종: 말풍선·버튼 `wrap_content`, `gw_cmt` `gravity=bottom`(아래 버튼부터 쌓임 — 줄 수를 잘못 재도 버튼은 안 밀림). 런타임에 글자 크기·버튼 패딩·말풍선 패딩을 `views()` 가 넣는다. 시험: `WidgetJvmTest check`(크기 7종: 글자 위계, 버튼 비례, 말풍선 높이=줄 수, 세로 시계 아래 자리 충분·남는 자리 적음, 줄 수 1→4 때 위젯 밖으로 안 나감) + 미리보기 그림(`render … -DbubLines=N`)으로 비율 확인. **한계(실기기 미확인)**: 말풍선 줄 수는 내 글꼴 측정 기준이라 삼성 글꼴·줄 간격과 오차가 있을 수 있다(그래도 아래부터 쌓여 버튼은 제자리, 어긋나면 말풍선 위쪽 간격만 변함); `WidgetCore.bubbleLines`/`applyCommute` 는 안드로이드 코드라 스텁 컴파일만. 가로형 낮은 위젯(예 180×80)에서는 글자가 10dp 안팎까지 작아진다.
- **(17:53 추가, YJ: "길동무 앱을 열었다가 닫으면 동물들이 다시 움직이게")** — 앱과 위젯은 같은 프로세스라 신호를 바로 줄 수 있다. CI 가 쓰는 `MainActivity` 에 `onStop()`(앱 화면이 안 보이게 될 때 = 홈·다른 앱으로 나감) 추가 → `WidgetCore.onAppLeft` = `evalScene` + `wake(c,"app")`: 집에서 자던 동물이 일어나 2분 돌아다니고 다시 잔다(이미 돌아다니는 중이면 시간 연장 없음, 알람 쿨다운은 적용 안 함, 화면이 꺼져 있으면 안 함). 앱을 *여는* 순간엔 안 움직인다(위젯이 안 보이므로). 출퇴근 때가 됐으면 같은 길로 장면이 뜬다. 시험: `widget_native_java` 에 워크플로의 `onStop`/`onAppLeft` 연결 검사 + 스텁 컴파일. MainActivity 는 CI 가 생성하는 파일이라 로컬에선 문자열 연결만 확인 — **진짜 컴파일·동작은 CI·실기기 확인 필요.** 한계: 화면을 끄는 순간에도 `onStop` 이 오지만 `wake` 가 화면 꺼짐이면 아무것도 안 해서 무해. 앱 안에서 팝업·권한창으로 잠깐 가려질 때는 `onStop` 이 안 와서(onPause 만) 움직이지 않는다.
- **(17:58 추가, YJ: "돌아다니는 시간을 설정에서 2~10분으로, 6분 추천·그 이상은 배터리 소모 조금 증가 표기, 동물을 깨우려면 시계를 눌러 앱에 접속하면 된다고 표기")** — 위젯 설정 카드에 '🐾 돌아다니는 시간' 슬라이더(2~10분, 1분 단위, 기본 **6분**, 6분 옆에 '추천' 표기) + 안내 두 줄('6분 추천이에요. 그보다 길면 배터리 소모량이 조금 늘 수 있어요.' / '자고 있는 동물들은 시계 위젯을 눌러 앱에 들어갔다 나오면 깨어나요.'). 값은 `localStorage.gwRoamMin`(범위 밖이면 6), 바꿀 때 `_gwSync` 가 설정 JSON 에 `roam`(분)을 실어 위젯에 새로 넘긴다. 네이티브: `Cfg.roamMin`(`WidgetSim.roamMs` 로 2~10 밖은 6 으로), `WidgetCore.roamMs(ctx)` 가 `wake` 의 깨어 있는 시간(`burstUntil`)에 쓴다(출퇴근 장면 45초는 그대로). 기본이 2분 → 6분으로 바뀜(`ROAM_LEN_MS`=6분). 이미 돌아다니는 중에 바꾸면 그 회차엔 적용 안 되고 다음 깨어남부터. 알람 쿨다운(10분)은 그대로. '깨우는 방법' 문구는 실제 동작 기준: 위젯을 눌러 앱이 열렸다가 **닫힐 때**(`onStop`) 깨어난다(앱을 여는 순간엔 안 움직임). 시험: `WidgetJvmTest` `roamMs` 경계, `widget_app.ui.test.js` 신규 2건(슬라이더 범위·기본·문구·전달·유지·이상한 값). `WidgetCore.cfg` 의 JSON 해석은 안드로이드 코드라 스텁 컴파일만. 배터리 영향 미측정.
  · **(17:58 CI 메모)** 앱 닫을 때 깨우기용 `MainActivity.onStop()` 을 `protected` 로 만들었다가 CI 컴파일 실패(`BridgeActivity.onStop()` 이 public — 접근 범위를 줄일 수 없음). `public void onStop()` 으로 수정. 로컬엔 MainActivity 를 컴파일할 길이 없어(CI 가 생성) 문자열 검사만 했던 탓 — 이후 MainActivity 를 건드릴 땐 상위 클래스 메서드의 접근 수준을 확인할 것.
- **(18:39 추가, YJ: 스크린샷 — 신연수에 도착하지 않았는데 마커가 신연수(원인재→신연수 구간) → "당긴 시간 몇 초? → 5초로")** — 당김 값은 엔진 `ride-eta` 의 `arriveEarlySec`(중간역 도착을 표시 시각보다 앞당겨 마커·오버레이 위치 pos 만 당김, 승차역·최종 목적지 제외, 표시 시각 etaMs·arr 은 그대로). 10초 → **5초**(엔진 `route-v2-2026-10-15s24`, route-v2 repo 커밋 `엔진 s24`; 앱 repo `engine/ride-eta.js` 사본·`test/ride_eta.test.js`(기준 5초: 7초 전은 앞 역, 4초 전은 도착, 구간 시각 −5초) 같이 수정). 영점 창 `zeroLeadSec` 25초와 정차 `stopDwellSec` 25초는 그대로. **배포 필요**: `route-v2-worker.ascii.js` 를 Cloudflare 에 붙여 넣어야 적용(s23 위젯 멘트도 같이 나간다). 앱 코드 변경 없음. 원인 추정만 했고 그 순간의 엔진 값은 확인 못 함 — 시각표가 분 단위 표시라 신연수 예정이 18:36:5x 였다면 10초 당김으로 올라갔을 수 있다. 5초로 줄이면 인천1호선 '도착 표시 15초 늦음'(10-14)이 일부 되살아날 수 있다. 시험: `ride_eta` 80/80, `ride_track` 120/120.
- **(19:00 추가, YJ: "계속 5초씩 땡기니까 안 맞는다 — 경유역 도착하며 영점을 맞추고 도착시간을 다시 초 단위로 조절한 뒤, 이후 마커 도착 시간 표시를 5초 땡기자")** — 엔진 s25(route-v2 `엔진 s25`): `arriveEarlySec`(5초) 당김을 **GPS 영점(`passes` 의 src 'gps')이 하나라도 잡힌 뒤, 그 영점 역보다 뒤의 중간역에만** 적용(`arriveEarlyAfterZero: true`). 영점이 없으면(승차 직후·지하·약한 증거 pf/move/board 뿐) 시각표 그대로 — 당기지 않는다. 영점 역 자신은 당기지 않는다(실제 통과 시각이 기준). 영점이 잡히면 뒤 도착 시각(etaMs)은 이미 s22 로 **초 단위**로 밀고 당겨지고(`ride-track` 영점 보간), 그 맞춰진 시각에서 5초만 당긴다. 되돌리는 스위치: `opts.arriveEarlyAfterZero=false`(예전: 항상 당김). 앱 사본 `engine/ride-eta.js`·시험 `ride_eta.test.js`(81건: 영점 없으면 안 당김, pf 만 있어도 안 당김, 8초 늦은 영점 뒤 동춘은 맞춘 시각 4초 전 도착·6초 전 아직 동막, 영점 역은 안 당김, 옛 스위치) 갱신, `ride_track` 120/120. **배포 필요**: `route-v2-worker.ascii.js`(`route-v2-2026-10-15s25`). 한계: 영점이 안 잡히는 지하 구간은 이제 5초 당김이 없어 인천1호선 '도착 표시 15초 늦음'(10-14)이 그 구간에선 되살아날 수 있다 — 영점이 자주 잡히는 구간(지상·역 근처 GPS)에서만 당김이 켜진다.
- **(18:52~19:00 추가, YJ: 내 위치·도착시간을 카카오톡으로 — 혼잡도 분석 줄 오른쪽에 위치 공유 버튼, 빨간 부분(타임라인) 압축)** — ① 버튼 `#shareLocBtn`('📍 위치 공유', 즐겨찾기와 같은 `--gold` 테두리 알약, 혼잡도 분석 제목 줄 오른쪽 `margin-left:auto`). ② `_shLoc()` 이 화면에 이미 있는 값만 모은다 — 현위치 역은 마커와 같은 `_pipHereIdx`(두 역 사이면 `_estimateTimelinePos` 로 'A→B 이동 중', 승차 전이면 '승차 대기'), 도착·남은 시간은 화면 헤더와 같은 `_journeyEta`, 출발·도착은 `_journeyFromFixed`/`_transitResultStart`/`Dest`. 새 계산 없음. 글: `출발지 - 현위치 - 도착지 (도착예정시간: 18시51분)\n[남은시간: 00시29분]`(YJ 양식 그대로 — 남은시간은 `00시29분`, 75분이면 `01시15분`). ③ `_shPng()` 이 타임라인을 압축한 360×214(×2) PNG 를 캔버스로 그린다: 출발·지금 역 앞뒤·도착만 남기고 사이는 `··· N`, 지난 역은 흐리게, 지금 역은 파란 점+번짐, 색은 테마 CSS 변수(`--card/--text/--sub/--arex/--blue`)를 읽어 따른다, 이름은 칸 폭에 맞춰 …. ④ 보내기: 새 네이티브 플러그인 `GdmShare.shareImage({png, text, pkg:'com.kakao.talk'})`(`native/GdmSharePlugin.java`) — 그림을 앱 캐시 `cache/gdmshare` 에 쓰고 `FileProvider`(권한 `<패키지>.gdmshare`, 경로 정의 `native/res/xml/gdm_share_paths.xml`, 매니페스트는 워크플로 파이썬이 패치)로 `ACTION_SEND`(image/png + 글). 카카오톡이 있으면 그 앱의 대화 고르기를 바로 열고(없거나 못 열면 안드로이드 공유 목록), **누구에게 보낼지는 사용자가 카톡에서 고른다**(자동 발송 없음). 플러그인이 없거나 실패하면 `navigator.share`/클립보드로 글만. 워크플로: 복사 목록·`registerPlugin(GdmSharePlugin.class)`·FileProvider 매니페스트·시험 매트릭스에 `share_loc.ui.test.js` 추가. 시험: `share_loc.ui.test.js` 7건(버튼 위치·테마, 글 양식, 이동 중 표기, 플러그인 호출 인자·PNG 크기 720×428, 역 3개·파스텔, 경로 없을 때 안내, 거절 시 복사) + `widget_native_java`(스텁 컴파일에 GdmShare 포함·FileProvider 패치 확인). **한계(실기기 미확인)**: ① 카카오톡이 **그림과 글을 함께** 받을지(앱에 따라 글을 버리고 그림만 보낼 수 있음 — 그래서 글 내용이 그림 안에도 들어 있다) ② 카카오톡 직접 열기가 안 되면 공유 목록이 뜬다 ③ `GdmSharePlugin` 은 스텁 컴파일만 — 진짜 컴파일·동작은 CI·실기기. 지금 공유하는 건 '현재 역 이름·도착 예정'뿐이고 좌표·실시간 위치 추적 링크는 보내지 않는다.
- **(20:12~20:16 추가, YJ: ① 위치공유 팝업 테마·한 줄/두 줄·누르면 검은 화면 ② 퇴근 20:15인데 퇴근 버튼 안 뜸 ③ 평일·주말·매일을 요일처럼 파랗게 ④ 추운 날 고무장갑 추천 개선)**
  · ① `_pickPop(msg, sub, 'sh')` — 테마 카드색(`--card`·`--text`·`--sub`)·테두리, 제목 한 줄(`nowrap`), 아래 글은 `\n`→`<br>` 두 줄(`word-break:keep-all`로 낱자 "요"가 줄 머리에 안 남음). 검은 화면 원인은 **추정**(KakaoTalk 을 `setPackage` 로 곧장 띄운 것) → `GdmSharePlugin` 을 공유창(chooser)+`ClipData`+`EXTRA_INITIAL_INTENTS`(카카오톡을 맨 앞에 고정)+Activity 컨텍스트로 변경. **실기기 미검증.** 시험: `share_loc.ui.test.js` 10개(dark·pastel·light 팝업 색·줄 수).
  · ② 가장 유력한 원인(추정): 위젯 장면 열쇠가 `날짜+eve` 라서, 오늘 앞서 다른 시각(18:30 기본)에 장면이 한 번 보였거나 버튼을 눌러 `lastDone` 이 찍혔으면 시각을 20:15로 바꿔도 "이미 끝난 장면"으로 취급돼 안 떴다. → `sceneKey = 날짜+kind+시작분`, 시각이 바뀌면 옛 장면 치움, `evalScene` 이 boolean 반환(앱 닫을 때·잠금 해제 때 새 장면이 열리면 `refreshAll`). 알람 지연·권한 문제는 코드로 확인 못 함(USE_EXACT_ALARM 선언은 있음). **실기기 미검증.**
  · ③ `#cmDayPresets` 를 `_cmRenderDays` 가 그린다 — 요일이 평일/주말/매일과 정확히 같을 때만 `--chip-on-bg` 파랑(요일 칩과 같은 변수).
  · ④ 원인: `_SHOP_SEASON_KW.winter` 의 `장갑`(그리고 fall/winter 의 `니트`)이 고무장갑·위생장갑·니트릴 장갑에 걸려 "쌀쌀해서 하나쯤 있으면 든든해요"가 나왔다. → `_SHOP_NOWX`(고무장갑·위생장갑·비닐장갑·니트릴·설거지·수세미·세제·물티슈…)는 계절·기온 점수 0, `_arrShopLine/_arrShopSay/_arrShopReason` 에서 방한·더위 문구 제외, `장갑` 정규식에 부정 lookbehind, `니트(?!릴)`. 서버가 내려주는 규칙(`_cfg.kw`)을 써도 `_shopSeasonScore` 맨 앞에서 0 으로 막는다. 시험: `day_preset_shop_wx.ui.test.js` 7개(CI 목록에 추가).
- **(21:09 추가, YJ: 퇴근 말풍선 "늦게까지 정말 수고했어요"가 매일 달라지는 하루 마무리 응원이게 / 출근은 하루 시작 멘트 / 퇴근하기 버튼 폭을 문구 폭과 같게)** — ① 엔진 s26(`route-v2` repo, YJ 가 `route-v2-worker.ascii.js` 를 붙여 넣어야 반영): `WSAY_CLOSE`(30)·`WSAY_START`(30)·`WSAY_CLOSE_LATE`(12)·`WSAY_LATE_TIP`(4) — 날짜 시드로 순환(같은 날은 같은 말, 28일 동안 겹치지 않음을 시험). 21시 이후 퇴근은 첫 줄=늦은 마무리 멘트, 둘째 줄=막차 안내류. 날씨·공지·공휴일 분기는 그대로, 날씨 말이 없는 날 둘째 줄이 고정문구("오늘도 수고 많았어요/오늘도 화이팅!")에서 마무리(퇴근)·시작(출근) 멘트로. 엔진에 닿지 않을 때의 앱 기본 문구는 그대로. ② 버튼 `gw_btn` 폭을 `match_parent` 로(말풍선과 같은 좌우 여백 안이라 폭이 같다), 가로형 `WidgetGeo.btnW = bubW`. "문구" = 말풍선(글 상자)으로 해석했다. 시험: `WidgetJvmTest`(btnW==bubW), `widget_native_java`(4개 레이아웃 match_parent), `widget_say` 12개. **실기기 미검증.**
- **(21:26 추가, YJ 스크린샷: 혼잡도 분석 카드 — 버스는 칸별 필요 없으니 그래프를 키우고, 지하철 환승 때 칸별을 보이고, 지하철→버스면 다시 숨기고, "보통 😐" 을 화살표 자리로, 그래프 칸을 넓히고, 현재 시각 막대를 가운데로, 밝은 테마에서 안 보이던 흰 테두리를 검정으로)** — ① `_congApplyMode(mode)`(칸별 제목·칸·버스 안내 표시/숨김 + `#congCard.bus` 클래스)를 `updateBusCong` 맨 앞(비동기 응답 전)·`updateCong`·`_resetCongToWaiting` 에서 부른다. 버스 정보를 못 받으면(`res` null) 앞 지하철의 수치·그래프를 지우고 "정보 없음". ② **버그**: GPS 구간 전환 경로(~14845)의 `updateCong` 이 force 없이 불려, 버스 표시 중(`_congMode==='bus'`)엔 지하철 갱신이 통째로 무시됐다(= 버스→지하철 환승에도 칸별이 안 돌아옴) → `true` 전달. ③ `congStatusTxt` 를 `.cong-top` 오른쪽(세로 가운데)으로. ④ 그래프: `--bars-h` 112px(지하철)/160px(버스, `.cong-card.bus`), 막대 배율 `_chartBarK()` 0.9/1.38. ⑤ `_chart24Center`: 실제 막대 위치로 가운데 맞춤 + 양끝 반 폭 여백(옛 계산은 막대 폭을 30·38 로 잘못 가정해 오른쪽으로 치우쳤고, 끝쪽 시각은 스크롤 한계로 가운데가 불가능했다) · `initChart24Scroll` 의 2초 뒤 복귀도 같은 함수. 안 보이는 탭이면 IntersectionObserver 로 보일 때 맞춤. ⑥ 현재 시각 값을 기본으로 보여 준다("현재 21시  38%", 줄 가운데 정렬 — "해당시간의 혼잡도를 가운데로"를 막대·값 둘 다로 해석). ⑦ 현재 막대 테두리·라벨 색 `--cur-ol`: 다크 #fff, 파스텔 #111. 시험 `cong_card.ui.test.js` 7개(CI 목록 추가). `ride_evidence.ui.test.js` 는 이 샌드박스에서 변경 전에도 끝나지 않는다(로컬 한정, CI 는 통과해 왔다). **실기기 미검증.**
- **(22:12 추가, YJ 스크린샷: M6659 "정보 없음" + 빈 그래프 — 가운데 "현재 시각·퍼센트" 줄 삭제 / 버스 혼잡도가 없으면 경로의 지하철을 / 지하철도 환승하면 바뀌어야 / 현재 시각 그래프 가운데)** — ① `.chart-tooltip` 줄(HTML)과 기본 툴팁 호출 삭제(`showChartTooltip` 은 null 안전으로 남김). ② `_congFallbackSubway()`: 버스 응답 null 이면 경로에서 지금 위치(`_pipHereIdx`) 이후 첫 지하철 노드(없으면 마지막으로 지난 것)를 `updateCong(...,true)` 로 보여 주고 meta 에 "버스 정보가 없어 경로의 지하철을 보여줘요". 경로에 지하철이 없으면 "정보 없음" 그대로. ③ `_congSyncRoute()` + 4초 폴링: GPS 가 없어도(시각표 추정 포함) `_pipHereIdx` 가 가리키는 '타고 있거나 곧 탈' 구간(`_congLegNode`: 버스·지하철 노드면 그것, 도보면 다음 탈것)으로 카드를 따라간다 → 버스→지하철, 지하철→지하철(노선·역 바뀜) 환승 모두 반영. 서명(`_congLegSig`)으로 같은 구간은 다시 부르지 않는다(GPS 경로와 공유). ④ 현재 막대 가운데: `ResizeObserver` 로 카드 폭이 바뀔 때도 다시 맞춘다. 실기기에서 21:26 버전이 가운데로 안 왔던 원인은 화면(빈 그래프)만으로 알 수 없었다 — 폭 변화·탭이 숨어 있다 보일 때를 보강했을 뿐 **실기기 미검증**. 시험 `cong_card.ui.test.js` 11개.
- **(22:32~23:05 추가, YJ: ① 러블(러시안블루) 고양이 다듬기 ② 경로 없을 때 혼잡도 파란 창에 시간대·날씨별 3D 캐릭터 놀이 장면 ③ 버스 구간 대기·탑승·하차 장면 ④ 버스 탑승 시 "지하철 탑승시 혼잡도가 나와요!" ⑤(23:05) 혼잡도와 장면은 함께 보이지 않는다 — 혼잡도는 지하철 탑승 확정 뒤에만)** — ★ "계산은 엔진, 앱은 그림만" 규칙(22:45 재강조)을 지켰다.
  · **엔진 `POST /scene` (s27, `engine/scene.js` = route-v2 워커에 그대로 내장, `test/scene.test.js` 가 동일성 검사)**: 앱이 보낸 근거(노드·here·boarded·key·GPS·시각)로 엔진이 구간(`sceneLegNode`)·단계(wait/ride/alight)·장소(bus/sub/street)·시간대(새벽4–6·아침7–10·점심11–13·오후14–17·저녁18–20·밤21–3, KST)·날씨(`WSAY_WX_URL` 을 엔진이 직접 가져옴, 10분 캐시·2.5초 제한 / 못 받으면 날씨 문구 없음)·대표 캐릭터·등장 무리·문구·안내문·혼잡도 여부(`cong`)를 정한다. 지하철을 탄 것이 확정(타는 중)일 때만 `mode:null`+`cong`(앱이 기존 `updateCong` 호출), 그 밖은 전부 장면. 버스 구간은 혼잡도 없음(21:26의 '버스 그래프 키우기'·22:12의 '버스 정보 없으면 지하철 혼잡도' 동작은 이 규칙으로 대체됨).
  · **앱 `_CS`(www/index.html)**: 엔진 응답을 그리기만 한다 — 캔버스 2D 의사 3D(깊이 줄·배경 레이어 캐시·구름·비·눈·안개·별·새·차량·정류장/지하철 입구 소품), 캐릭터는 미리 렌더한 스프라이트 시트. 장면이 켜지면 `#congCard.cs-on` 으로 게이지·그래프·상태·칸별·배지를 전부 숨김. `_scenePayload`/`_sceneRequest`/`_sceneApply` 가 배관. 앱에는 구간·날씨·시간대 판정 코드가 없다(시험이 확인).
  · **고양이(러블)**: 모델 재작업(귀·통통한 다리·꼬리), 시트 `www/chars3d/lovel.webp` 교체, `models.js`·`OverlayPlugin.java` 의 기준 크기(base 250, ox 117.9) 갱신.
  · **시험**: `scene_engine.test.js`(11), `cong_scene.ui.test.js`(11, CI 목록에 추가), `cong_card.ui.test.js`(11, 23:05 규칙으로 개정), route-v2 `scene.test.js`·`widget_say.test.js`(s27). 회귀(loading_chars·latent_refs·share_loc·day_preset_shop_wx·station_timetable·timetable_theme_swipe_play) 통과. tabs_smoke 는 돌릴 때마다 다른 1건이 시간초과로 흔들림(기준선에선 통과 · 이전부터 알려진 불안정).
  · **한계(정직)**: 실기기에서 확인하지 못했다(그림·움직임·성능). 네이티브 자바는 로컬에서 스텁 컴파일만, 실제 컴파일은 CI. **엔진 s27 을 YJ 가 Cloudflare 에 붙여 넣어야 한다**(`route-v2-worker.ascii.js`) — 안 붙이면 `/scene` 응답이 없어 장면이 안 바뀌고 마지막 상태가 남는다. 이전부터 앱에 있던 일부 계산(혼잡도 노드 고르기 `_cgBest`/`_pf`, 쇼핑 추천·장갑 제외·요일 프리셋)은 이번에도 엔진으로 옮기지 못했다.
- **(06:00 추가, YJ 스크린샷: ① 경로 없을 땐 장면을 세로로 키워 홈 화면을 꽉 채우기 ② 버스 장면일 때 '혼잡도 분석' 제목줄(체크한 자리)에 "지하철을 타면 혼잡도가 나와요")** — 엔진 **s28**(`route-v2-2026-10-16s28`): 안내 문구 `SCENE_HINT_BUS` 를 "지하철을 타면 혼잡도가 나와요" 로 바꿨다(문구는 엔진이 정한다 → **엔진 s28 을 다시 붙여 넣어야 문구가 바뀐다**; 안 붙이면 s27 문구 "지하철 탑승시 혼잡도가 나와요!"가 제목줄에 나온다).
  · 앱: `#congBusHint` 를 카드 밑에서 '혼잡도 분석' 제목줄(배지와 [위치 공유] 사이)로 옮김(한 줄·말줄임). `_sceneFit()` — 엔진이 idle 이라고 한 동안 `#congScene` 높이를 `#tabContentWrap` 남는 세로(하단 탭 바로 위)까지 늘린다(배치 계산뿐, 장면 종류는 엔진이 정함; `resize`·1초 점검·장면 적용 때 다시 맞춤). 버스·지하철 장면은 150px 그대로. `_CS.boot` 에 배율 k(세로로 큰 장면은 같은 그림을 최대 2배로 키워 하늘·건물·캐릭터가 함께 커짐; 폭 200 이상 유지)와 `geom` 의 tall 변형(인도를 넓혀 돌아다닐 자리)을 추가.
  · 시험: `cong_scene.ui.test.js`(꽉 채움·제목줄 문구·버스 150px), `scene_engine`·route-v2 `scene`/`widget_say`/`tab_modes`(s28) 통과. 로컬에서 `timetable_theme_swipe_play` 는 시간 초과(이전부터 로컬에서 느림, CI 에서 확인).
  · 한계: 실기기 미확인(큰 화면에서 캐릭터 크기·성능). 홈 화면 아래의 AI 승무원·실시간 대화는 장면 아래로 내려가 스크롤해야 보인다.
- **(07:43 추가, YJ 스크린샷: 장면이 너무 커서 스크롤해야 함 → ① 경로 없는 대기 땐 홈 화면 전체(검색·혼잡도·AI 승무원·실시간 대화)가 스크롤 없이 폰 화면 크기에 딱 맞게 ② 경로 결과가 나오기 시작하면(확정 전이라도) 기존 크기로 부드럽게 복귀)** — 06:00 의 '남는 세로 전부 채우기'(장면이 화면보다 커짐)를 고쳤다. 엔진 **s29**(`route-v2-2026-10-16s29`): `/scene` 이 `fill`(경로·경로 결과 둘 다 없을 때만 true)을 정해 준다 — 앱은 근거 `routeShown`(경로 결과 카드가 보이는가)만 보낸다.
  · 앱 `_sceneFit()`: 엔진이 fill:true 인 동안 `#tab-home` 내용 아래에 남는(모자란) 세로를 재서 장면 칸 높이를 그만큼 늘리거나 줄인다(최소 90px). 그래도 모자란 작은 폰은 실시간 대화의 오래된 줄부터 접는다(`#tab-home[data-hf]`, 최소 2줄 남김). fill:false 가 되면 높이를 비워 150px 로 돌아가며(CSS height 전환 .5s, 캔버스는 `object-fit:cover` 로 늘어나지 않게, 전환이 끝나면 `_CS.refit()` 으로 다시 그림). `_CS.boot` 배율 k: 150px 보다 낮으면 같은 그림을 줄여 그림(최소 .55), 크면 키움(최대 2). 장면이 보일 땐 카드 안쪽 여백도 줄였다. 경로 결과 카드(`transitResultCard`/`Box`)의 style 변화를 MutationObserver 가 보고 곧바로 엔진에 다시 묻는다.
  · 확인한 화면(헤드리스, 같은 내용 기준): 412×915 → 장면 약 131px 로 한 화면에 딱 맞음, 390×844 → 약 110px + 대화 3줄, 430×932 → 약 127px. **360×740 같은 작은 폰은 장면 90px·대화 2줄로도 100px 쯤 모자라 스크롤이 조금 남는다**(숨길 수 있는 건 장면·대화 줄뿐). AI 승무원 글 길이에 따라 높이가 달라지므로 1초마다 다시 맞춘다.
  · 시험: `cong_scene.ui.test.js` 12건(한 화면에 맞음·경로 결과 시 150px 복귀·닫으면 다시 맞춤·fill 은 엔진값), `scene_engine` 12건(fill), route-v2 `scene`/`widget_say`/`tab_modes`(s29). **엔진 s29 를 붙여 넣어야** 한다(안 붙이면 `fill` 이 없어 장면이 기본 150px 로만 보인다).
- **(09:21 추가, YJ 스크린샷: ① 경로 확정 전에도 제목줄에 안내 문구 통일 ② '혼잡도 분석' → '혼잡도' ③ 애니메이션 캐릭터를 꾹 눌러 잡아 원하는 곳에 두기)** — 엔진 **s30**(`route-v2-2026-10-16s30`): 안내 문구를 "지하철을 타면 혼잡도가 표시돼요" 로 바꾸고, 경로 없음(idle)·경로 결과만 나온 때·대기·버스·내림 모두 같은 문구를 준다(`hint`; 지하철 탑승 확정으로 혼잡도가 보일 땐 null). **엔진 s30 을 붙여 넣어야 문구가 바뀐다**(안 붙이면 s29 문구 "…나와요").
  · 앱: 제목줄 '혼잡도'. `_CS` 에 '잡아서 옮기기' 추가 — 캐릭터를 꾹(.38초) 누르면 손에 들려(진동 14ms, 먼지, 1.12배, 손가락이 앞서면 몸이 뒤로 흔들림, 손가락 위로 26px 떠서 가리지 않음) 손가락을 따라다니고, 놓으면 떨어져 한 번 튕긴 뒤 그 자리에 서서 6~9초 머문 뒤 다시 돌아다닌다(하늘에서 놓으면 도로 건너편 끝에 내려앉음). 길게 누르기 전에 손가락이 10px 넘게 움직이면 잡지 않고 평소처럼 화면이 스크롤된다(`touch-action:pan-y`, 잡은 뒤에는 touchmove preventDefault 로 화면 스크롤 막음). 버스 안(ride)에서는 잡히지 않는다. 대기 장면의 대표 캐릭터는 놓은 자리에 머문다(`pinned` — 정류장으로 되돌아가지 않음), 하차 장면의 걷던 길은 놓은 자리에서 이어서. 잡는 동안 프레임 상한 30→~60fps. 판단·계산 없음(손가락 위치→그림 자리 변환과 떨어지는 모양뿐).
  · **네이티브는 쓰지 않았다**: 장면 전체(배경·날씨·스프라이트)가 WebView 캔버스라 드래그만 네이티브로 옮길 수 없고, 장면 전체를 자바로 다시 만드는 건 실기기 확인 없이는 위험이 크다. 대신 잡는 동안 60fps 로 올리고 부드럽게 따라오게 보간했다. 실기기에서 끊기면 그때 네이티브(SurfaceView) 이전을 검토.
  · 시험: `cong_scene.ui.test.js` 15건(꾹 눌러 잡기·따라오기·놓은 자리 머물기·하늘에서 떨어짐·움직이면 안 잡힘·ride 불가·대기 대표 캐릭터), CDP 실제 터치 이벤트로도 확인(잡은 동안 스크롤 147→147 변화 없음, 빠른 스와이프는 147→42 스크롤·잡힘 없음). scene_engine 12건, route-v2 s30 통과.
- **(10:18~10:23 추가, YJ: ① 캐릭터가 손가락을 안 따라다님 ② 버스 대기 때 독수리만 나옴)** — ① 실기기 원인은 확인하지 못했다(헤드리스에서는 따라옴). 안드로이드 WebView 에서 길게 누른 직후 `pointercancel`/`lostpointercapture` 가 와서 '놓은 것'으로 처리되던 것으로 의심 → 터치는 `touchend`/`touchcancel` 로만 놓고, 손가락 위치는 `touchmove` 로도 받는다. 캐릭터 몸 위에만 투명 판(`.cs-pad`, `touch-action:none`)을 깔아 거기서 시작한 손가락은 브라우저가 스크롤로 가져가지 않게 했다(대신 캐릭터 몸 위에서 시작한 쓸기는 스크롤되지 않음). 시험: 가짜 pointercancel 을 보내도 안 놓고 따라옴. ② 엔진 **s31**: 대표 캐릭터(`hero`)·등장 순서를 경로 확정 키 + 탈것 구간(leg)마다 새로 뽑는다(같은 경로라도 구간이 바뀌면 다른 캐릭터, 360번 시험에서 6종이 골고루·구간별로 다름). 독수리가 계속 나온 정확한 원인은 못 찾았다 — 해시 분포는 고르다. 가능성: 같은 경로를 같은 키로 다시 보는 경우. **엔진 s31 을 붙여 넣어야** 한다.
- **(10:39 YJ: "모든 계산은 엔진이, 앱은 그림만 그린다 원칙 지켜야 해" — 점검 결과)** 앱 안에 엔진이 정하지 않은 결정 두 곳이 남아 있어 제거했다: ① 엔진이 `hero` 를 안 줬을 때 앱이 `'lovel'` 로 대신 정하던 것 → 안 주면 주인공 장면 대신 배경만 그린다(idle 로 그림), ② 엔진이 `cast` 를 안 줬을 때 앱의 `_RC.order` 로 등장 순서를 대신 정하던 것 → 안 나온다. 정적 검사(`앱에는 …판정 코드가 없다`)에 이 둘이 다시 생기지 않게 추가. 남은 것은 그림 연출뿐(걸음 걸이·동동·하품 같은 장식 동작, 손가락 좌표→그림 좌표 변환, 놓은 자리에 내려앉는 모양). 장면 종류·캐릭터·순서·키울지·안내문은 전부 엔진 값.
- **(12:00~12:30 YJ: 놓으면 바로 움직이기 · 캐릭터별 동작 다양화(TXT) · 캐릭터별 착지 연출)** 엔진 **s32**: `/scene` 응답에 `traits:{id:{land, acts[]}}` 추가(`engine/scene.js` `SCENE_LAND`·`SCENE_ACTS`·`sceneTraits`). 동작 대본은 전용 동작을 시드로 섞고 사이에 기본 동작(걷기·콩콩·돌기·쉬기)을 끼운 것, 낙엽 다이빙(dive)은 가을·눈 올 때만. **앱은 이름대로 그리기만 한다**: `ACT` 표(몸 기울이기·늘이기·소품·반짝이·땅 위 그림), `nextName` 이 엔진 `acts` 를 차례로 꺼낸다(앱의 가중치 랜덤 삭제). 착지(`land`): dolsom=cotton(몸이 부풀었다 복구 + 하트) · ppopu=pose(두 발 착지 + 포즈 + 씨익 스티커) · dudung=dig(땅속 2초 → 나와서 화냄) · lovel=flip(앞 한 바퀴) · sul=fly(날개 펴고 다른 곳에 착지) · chaeng=puddle(웅덩이 + 첨벙). 놓자마자 바로 다음 동작(엔진 대본)을 한다(예전엔 6~9초 쉬었음). **원칙 주의(YJ)**: 하얀강아지 '솜사탕'은 별도 그림을 덧붙이지 않고 캐릭터 몸 자체가 자연스럽게 커졌다 복구되게 했다(정체성 보호). 소품(선글라스·쌍안경·개껌·돋보기·깃발·상자·거울 …)은 TXT 대로 덧그린다. 캐릭터 그림은 미리 렌더링한 걷기 16장뿐이라 새 동작은 기울이기·늘이기·돌리기(옆면 뒤집기)로 흉내낸다 — 팔·표정이 바뀌는 진짜 동작은 아님. 실기기 미확인. 네이티브 미채택(이유는 보고). 테스트: `cong_scene.ui.test.js` 18개(6종 모든 동작·착지가 오류 없이 돈다), `scene_engine.test.js` 14개. 임시 훅 `_CS._play/_drop`(시험 전용).

## 2026-10-16 캐릭터 장면 네이티브화 (YJ: "우리 앱 자체를 네이티브로 — 백엔드 엔진(/scene)과 캐릭터/놀이터 비즈니스 로직·데이터 구조는 그대로, 프론트엔드·렌더링을 Kotlin/Jetpack Compose Canvas + 햅틱으로 · 60~120fps · 6종 캐릭터 드래그/착륙 햅틱 · 360x740 반응형·스크롤 꼬임 해결")

**범위(내가 정한 해석)**: 혼잡도 카드 위 '캐릭터 장면'(렌더링·터치·진동)만 네이티브로 옮겼다. 앱 전체(검색·경로·설정 등)는 여전히 WebView(HTML) 화면이다 — 한 번에 앱 전체를 Kotlin 으로 다시 짜는 건 엔진/로직을 그대로 두는 조건과 검증 가능성 모두에서 현실적이지 않아서 장면부터 했다. **엔진(`/scene`, `engine/scene.js`)과 웹 `_CS` 로직은 한 줄도 바꾸지 않았다**(웹 `_CS` 는 플러그인이 없거나 실패하면 그대로 자동 대체 화면).

### 구조 (계산은 엔진, 그림은 네이티브)
- 엔진 `/scene` 답 JSON → 앱(JS `_CS.apply`)이 **한 글자도 안 고치고** `SceneNative.apply({res})` 로 전달 → `SceneDriver` → `SceneCore`(**순수 자바**, android.* 없음; 움직임·그림·터치·진동 이름 결정) → `SceneCv` 인터페이스 → `AndroidCv` → Compose `Canvas` 의 `nativeCanvas`(GPU).
- 파일(`native/`): `SceneCore/Acts/Art/Model/Util/Cv/Haptics.java`(순수 자바 코어, 웹 `_CS` 이식), `AndroidCv.java`, `SceneDriver.java`, `SceneHost.java`(터치 투명), `SceneNativePlugin.java`(Capacitor 플러그인 "SceneNative"), `SceneCompose.kt`(ComposeView + `withFrameNanos` 프레임 시계), `inject_kotlin_compose.py`(CI 가 `cap add android` 뒤 Gradle 에 Kotlin 1.9.22·Compose 컴파일러 1.5.8·BOM 2024.02.00 주입).
- 프레임: 평소 60Hz(배터리), 만지거나 잡거나 놓은 뒤 3.2초(착륙 연출)는 화면 주사율 그대로(최대 120Hz, `preferredRefreshRate` 힌트).
- 진동(`SceneHaptics`): grab·release·flap·land(_cotton/pose/dig/flip/fly/puddle)·angry·hearts·grin·thud·splash → `VibrationEffect.createWaveform`. 설정 카드에서 끌 수 있고 플러그인 `setHaptics` 로 전달.
- **스크롤 꼬임 해결**: `MainActivity.dispatchTouchEvent` → `SceneNativePlugin.route(ev)`. 캐릭터 위 DOWN 은 코어가 '대기'로 받고(꾹 0.38초, 10dp 이내) 웹뷰에도 동시에 전달. 10dp 넘게 움직이면 웹뷰 스크롤(코어는 포기), 꾹 눌러 잡히면 웹뷰에 CANCEL 을 직접 보내고 이후 MOVE/UP 은 장면이 삼킴 → 스크롤과 드래그가 섞이지 않는다.
- **스크롤·팝업과의 동기화**: 오버레이는 웹 스크롤을 지연 없이 못 따라가므로 JS 가 칸이 움직이거나(스크롤)·덮이거나(`elementFromPoint` 격자)·다른 탭이면 네이티브를 `hide` 하고 같은 그림의 WebP 정지 사진(`snapshot`)을 호스트 배경으로 깔았다가, 4프레임 정지 후 다시 `show`. 스크롤 영역 밖으로 나간 부분은 `clip` 으로 자른다. 위/아래에 붙은 넓은 막대는 그만큼만 비켜 준다.
- **안전장치**: 플러그인 오류 이벤트·`show` 거절·8초 안에 첫 그림(ready) 없음 → 즉시 웹 캔버스 장면으로 복귀(같은 엔진 답), 실패 횟수 `gdm_sn_fail` 저장(연속 2회면 다음 실행부터 안 씀), 설정 카드(`#snSetCard`) 스위치(`gdm_sn_off`)로 끄기/켜기.

### CI(`.github/workflows/build-apk.yml`)
네이티브 파일 복사·플러그인 등록·`MainActivity` 터치 전달 수정·`inject_kotlin_compose.py` 실행이 추가됐고, 시험 매트릭스에 `scene_native_java.test.js`·`scene_native_js.ui.test.js` 가 들어갔다. **Gradle/Compose 실제 빌드는 CI 에서만 확인된다**(로컬은 npm/maven 접근 불가). 빌드가 깨지면 workflow_dispatch 의 `skip_tests` 로 Gradle 쪽만 반복하며 고친다.

### 시험(로컬 통과)
- `test/java/SceneJvmTest.java` + `scene_native_java.test.js`(14, 진짜 android.jar API33 로 안드로이드 계층 컴파일·kotlinc 로 Kotlin 컴파일·Gradle 주입·CI 템플릿): 웹↔자바 **같은 시드 난수로 초 단위 상태·픽셀 비교**(장면 14종 + 6종 착지)가 일치.
- `scene_native_js.ui.test.js`(14, 가짜 SceneNative): 엔진 답 무가공 전달·사각형/clip/dpr/dark·스크롤/팝업/막대/탭 전환 숨김·복귀·stop·오류/거절/8초 지연 폴백·실패 카운터·설정 스위치·플러그인 없는 웹 무변화.
- 기존 `cong_scene`·`scene_engine`·`cong_card`·`metro_native_js` 등 회귀 통과.

### 한계(정직)
- **실기기 미검증**: 햅틱 세기/타이밍, 120Hz, 주사율 힌트, 터치 분배, 스크롤 시 사진 교체 체감은 CI 빌드 APK 로 YJ 가 확인해야 한다. Compose 컴파일도 CI 에서 처음 검증된다.
- 스크롤을 시작하면 2~4프레임 지연 뒤 정지 사진으로 바뀌고, 스크롤 중엔 캐릭터가 멈춰 보인다(멈추면 이어서 움직임).
- 앱의 나머지 화면은 아직 WebView. 장면 코드는 웹 `_CS`(JS)와 네이티브 코어(Java) 두 벌 — 장면 규칙을 바꿀 땐 둘 다 맞춰야 한다(패리티 시험이 어긋남을 잡는다).
- **웹 `_CS` 버그 발견**: `dance` 동작이 음표를 영영 안 낸다(`a.act.n` 과 `S.every(A,'n',…)` 키 충돌). 패리티를 위해 자바에 `WEB_DANCE_NOTE_BUG=true` 로 똑같이 재현. 고치려면 웹·자바 양쪽 키 이름을 바꾸고 이 상수를 false 로.
- 끄는 법: 설정 → 네이티브 장면 스위치(`gdm_sn_off`=1). 문제가 계속 나면 자동으로도 꺼진다.

## 2026-10-16(2) 키보드가 올라와도 화면을 줄이지 않기 (YJ 스크린샷: "키보드 올라올 때 화면축소 시키지 마, 키보드만 올라오는 거야")
- 원인: Capacitor 기본 매니페스트 `windowSoftInputMode="adjustResize"` — 키보드가 뜨면 웹뷰 높이를 줄여 홈 화면이 찌그러지고 하단 탭이 키보드 위로 올라붙었다.
- 수정: CI 의 매니페스트 패치(파이썬)가 `adjustPan` 으로 바꾼다(속성이 없으면 MainActivity 에 추가). 웹뷰 크기는 그대로, 키보드가 위에 덮이고, 입력칸이 가려질 때만 창을 밀어 올린다. 웹 쪽 `initKeyboardGuard`(visualViewport 로 하단 탭 올리기)는 높이가 안 변하므로 자연히 작동하지 않는다(그대로 둠).
- 시험: `test/keyboard_pan.test.js`(CI 의 패치 코드를 꺼내 가짜 매니페스트에 실행: adjustResize→adjustPan, 속성 없음→추가, 기존 폴드 패치 유지, 다른 곳에서 되돌리지 않음).
- 한계: APK 를 다시 빌드해야 적용된다. 실기기 확인 못 함 — 하단 근처 입력칸(채팅 등)에서 키보드에 가려지지 않고 창이 밀려 올라오는지, 밀려 올라온 뒤 키보드를 닫으면 제자리로 오는지 YJ 가 확인해야 한다. 문제가 있으면 알려 주면 `adjustNothing`+웹에서 직접 스크롤로 바꿀 수 있다.

## 2026-10-16(3) 스크롤 흔들면 장면이 멈춤 대책 + TV 전원 전환 (YJ: "스크롤을 위아래로 흔들면 애니메이션이 먹통" · "경로 탐색·취소·애니메이션이 바뀌면 TV 처럼 꺼졌다 켜지게, 네이티브로")
- **먹통**: 실기기 원인은 특정하지 못했다(로컬에서 숨김/표시 상태 기계는 브리지 지연 5~120ms 로 4초 흔들어도 정상 복귀). 그래서 원인과 무관하게 막는다 — ① 네이티브: 숨길 때마다 Compose 를 부수고 다시 만들던 것을 없앴다(`SceneDriver.setPaused` 로 쉬기만, 3초 넘게 숨어 있을 때만 `lateDispose` 가 거둔다. 프레임 시계가 1.5초 넘게 안 불렸으면 `show` 가 새로 만든다). `status` 가 `age`(프레임 시계 나이)·`visible`·`running` 을 알려 준다. ② JS `natHealth`: 보이는 동안 2초마다 `status` 를 보고 어긋남/멈춤/시계 죽음이면 다시 켜고, 3번 연속이면 웹 캔버스로 복귀(`gdm_sn_why` = "멈춤 3번 …" — 설정 카드에 이유가 나온다). ③ 응답이 2.5초 넘게 안 오는 호출(`busy`/`snapBusy`)은 놓아준다. 시험: `scene_native_js.ui.test.js` 19건(고착·어긋남·멈춤·시계 죽음·정상 시 무동작). **다시 멈추면 설정 카드의 문구(문제가 있어…(이유))를 알려 줄 것.**
- **TV 전원 전환**(`SceneCore.tvDraw` = 네이티브, 웹 `_CS.tvDraw` = 예비 화면, 같은 수식): 장면 종류(mode)가 바뀔 때만(엔진이 정한다) — 꺼짐 0.30초(옛 장면이 납작한 선 → 점) · 암전 0.08초 · 켜짐 0.42초(점 → 가로선 → 위아래로 열리며 새 장면이 번쩍). 같은 장면 재적용·크기 변경·장면 없음(stop)은 전환 없음, 전환 중엔 캐릭터를 못 집고 주사율을 끝까지 쓴다(`interactive()`), 움직임 줄이기면 생략. 시험: JVM 7번 항목 · `cong_scene` 19번째(시계 단계) · `java SceneJvmTest tvframes …`(눈으로 보는 프레임 덤프). 실기기 미확인.

## 2026-10-16(4) 도착시각 엔진 응답 굳음 · 진행도 역행/건너뜀 · 영점 뒤 10초 정차 (YJ 로그 + "도착하면 마커가 바로 다음역으로 넘어간다", 엔진 s33)
- **로그 분석**: ① 가려진 동안(`H`) `도착시각 … 엔진 요청이 15초째 응답 없음 — 끊고 다시 보냄` 이 15초마다 37번 → 화면 시각이 시각표 그대로 굳음(동막 화면 18:02, 실제 18:00:55). 원인: 가려진 웹뷰는 15초에 한 번만 깨어나는데(`틱간격 15초`), 응답은 그 사이 이미 와 있는데 깨어나자마자 '오래 걸린 요청 끊기'가 먼저 돌아 막 도착한 답을 seq 불일치로 버렸다. 네이티브 장면 전환과 무관(10-14 로그에서 이미 같은 증상, 장면은 그림만 그린다). ② 동막 도착 → 진행도 4 → PF채택 `앞 2→3`(PF 가 5~70초 늦게 따라오는 것)이 `_pfAdopt` 의 `td<gm` 분기로 진행도를 3 으로 되돌리고 동막 통과 기록(GPS 시각)을 지워 18:00:55(PF 시각)로 다시 찍힘 → 곧 다시 4 → 동춘에서 5 로 보여 '건너뜀'처럼 보임.
- **수정(앱)**: `_etaRequest` — 가려진 동안은 60초까지 끊지 않고 기다림, 중단 타이머도 가려졌으면 안 끊음, 늦게 온 답도 더 새로 그려진 답(`appliedSeq`)이 없으면 그림. `_pfAdopt` — PF 의 '앞으로' 채택이 진행도보다 뒤 역이면 PF 상태만 따라잡고 진행도·통과 기록은 그대로, '뒤로' 채택도 GPS 영점(src gps)으로 2분 안에 확정한 역은 안 낮춤(순서: 시각표 1순위 · GPS 영점 2순위 · PF 3순위). `마커` 진단 줄에 `시각표기준=0` 이유 추가(`승차미확정`·`엔진버스아님판정` 등) — 로그에서 계속 0 이었던 원인은 아직 모른다(다음 로그 확인).
- **영점 뒤 정차(엔진 s33)**: `ride-eta` 가 `hold:{idx,src,atMs,untilMs}` 를 준다 — 가장 앞선 통과(gps·pf·move) 역에서 통과 시각(영점은 실제 통과 시각) + `markerDwellSec`(10초) 동안. 승차 확정·기지국 선행·목적지는 제외. `stopDwellSec` 25→10(시각표 기준 pos 의 정차도 10초). 앱은 `_etaHold` 를 받아 `_ovlMoving()` 이 그 역이 현위치인 동안 정지(노란색)로 그린다(계산 없음, 폰 시계 `Date.now()` 기준 절대 시각). 영점마다 5초 당김은 기존 `arriveEarlySec 5`(영점 뒤 중간역) 그대로.
- **시험**: `ride_eta` +2건(83), `bg_fix_time.ui` +5건(8). **배포 필요**: `route-v2-worker.ascii.js`(엔진 `route-v2-2026-10-16s33`) 를 Cloudflare 에 붙여 넣어야 정차(hold)가 적용된다(앱만 먼저 나가도 안전 — hold 가 없으면 예전대로). **한계**: 실기기 미확인. 앱을 가린 채 15초 주기 깨어남에서 답이 늦게 그려지므로 가린 동안 화면 시각은 최대 15초 늦다. 지하에서 GPS 정확도 60m 초과면 영점 없음(시각표 기준).

## 2026-10-16(5) 시각표 1순위 · 정차 10초 · 탑승/환승/도착 버튼 행 (YJ: "시간표는 부동의 1순위, GPS·PF는 값이 오면 오차만 조절" · "탑승 버튼 애니메이션")
- **원칙(YJ)**: 지하철을 타고 있으면(`_ttFirstOn`) 마커는 엔진 `/ride-eta` 의 `pos`(구간표 `segs`)대로만 움직인다. 역 도착 판정(시각표상 도착) 순간 **10초 정차(노란색)** → 다음 구간 이동은 엔진이 정한다. GPS 영점·PF 채택은 늦거나 없어도 마커를 멈추거나 움직이지 않고, **값이 도착했을 때만** 진행도(`_gpsMaxIdx`)·오차를 고친다. 엔진 답이 늦으면(숨김 15초 깨움) 받아 둔 구간표로 이어 그린다. 영점 뒤 정차(`hold`)는 시각표 기준이 아닐 때만 쓴다.
- **`_trkSubConfirmed` 완화**: 예전엔 `_htlBoarded`(명시 확정)까지 요구해 자동 감지로 탄 여정은 로그 두 번 모두 `시각표기준=0`(원인 가설, 실기기 미확인 — `마커` 진단줄에 꺼진 이유가 찍힌다). 이제 `_routeLocked` + 진행역이 지하철 + 출발 전 아님이면 탄 것으로 본다. **단 지하철 앞에 버스 구간이 있으면** 엔진 판정 confirmed/plausible 을 한 번이라도 받아야 한다(승용차 규칙 유지, `ride_car_not_bus` 가 잡았다).
- **PF 보류**: PF '앞'이 확정 진행도보다 뒤거나 PF '뒤'가 GPS 영점(120초 이내)과 어긋나면 진행도는 안 건드린다(`PF보류` 진단). 도착시각 엔진 응답이 늦게 와도 버리지 않는다(`_etaRequest`).
- **탑승/환승/도착 버튼 행**(`#routeActRow`): 경로 확정 후 [세부경로][확정됨] 줄어들며 [탑승]이 오른쪽에서 밀고 들어옴(셋 같은 너비) → 환승이 있으면 [환승]이 위에서 내려오며 [탑승]을 아래로 → 마지막 탑승 확정 뒤 [도착]이 아래에서 올라오며 [환승]을 위로. **무엇을 보일지·언제는 엔진**(`/ride-eta op:'row'`, s34), 앱은 받은 대로 그린다. **애니메이션은 네이티브**(`RowCore`/`RowOverlayView`/`RowNativePlugin`, 웹 버튼은 항상 최종 모양, 네이티브가 0.4초 위에 떠서 전환을 그림; 플러그인이 없으면 같은 수식 `_rowFrame` 웹 폴백). 엔진이 `op:'row'` 를 모르면 행은 숨는다.
- **시험**: `ride_eta` 85, `bg_fix_time.ui` 10, `route_row.ui` 11, `row_native` 5, `RowJvmTest` 26. **배포 필요**: 엔진 `route-v2-worker.ascii.js`(`route-v2-2026-10-16s34`) 를 Cloudflare 에 붙여 넣어야 정차(hold)·행(row)이 적용된다.
- **한계**: 실기기 미검증(애니메이션 체감·네이티브 오버레이 위치). 네이티브 자바는 android.jar+스텁으로만 컴파일했고 Gradle/Compose 는 CI 에서 처음 검증된다.

## 2026-10-16(6) 오버레이 추천: 접힘에서도 펼침 · 5분 전 · 2정거장 무지개 · 광고 버튼 셋 (YJ 스크린샷)
- **접힌 알약에서도 추천이 보인다**: 알약(접힘) 중에 새 추천(`reco.at`)이 오면 알약이 저절로 펼쳐져 추천 줄을 보여 준다(경고 펼침과 같은 방식: 맨 위로 이동, 끝나면 원래 자리의 알약으로). 사용자가 그 추천으로 다시 접으면 같은 추천으로는 다시 펼치지 않는다(`dismissedRecoAt`). 설정의 추천 테스트 버튼(90초 미리보기)도 같다.
- **도착 5분 전**: `_ARR_PRE_MIN` 10 → 5 (알림이 나가는 때). 오버레이 추천 줄도 같은 값(예전엔 3분 전 고정이라 알림보다 2분 늦게 뜸 → 알림과 같이 뜬다). 문구·설정 설명도 5분으로.
- **2정거장 전 / 1정거장 전**: 접힌 알약은 2정거장 전(`alert 2`)에 **알약 둘레에 무지개 테두리**(6초에 한 바퀴)만 돌고 펼치지 않는다. 1정거장 전(`alert 1`, 환승 1정거장 전 포함)에 **펼친다**(진동은 기존대로). 테두리는 알약 모양(반지름 15dp) 그대로 둘러싼다.
- **광고 버튼 [맛집 보기] [주변버스 보기] [종료]**: 오버레이 추천 줄과 앱 안 도착 팝업이 같은 셋. [맛집 보기]는 쿠팡 슬롯이면 [쿠팡 보기], 야식이면 [주문하기]로 이름만 바뀐다(예전 규칙 유지). [주변버스 보기] = 노선도 탭 > 버스 > 주변 정류장(앱을 앞으로 가져온다), [종료] = 이 추천 끄기(예전 [확인]). **버튼 자리**: 글 아래 줄로 내리지 않고 오른쪽 블록(1행 [맛집 보기][종료], 2행 [주변버스 보기])에 모아 줄 높이를 줄였다(≈99dp → 글 높이에 맞춰 약 68dp).
- **시험**: `overlay_reco.ui`(53, 5분 전 창·버튼 이름·recoBus·팝업 버튼), 새 `overlay_pill_native`(8, 네이티브 규칙 소스 확인), `loading_chars.ui`(버튼 블록), `scene_native_java`(RowNativePlugin 스텁 누락 수정). CI 매트릭스에 `overlay_pill_native`·`overlay_reco.ui` 추가.
- **한계**: 실기기 미검증(알약 무지개·버튼 블록 위치·펼침 타이밍). `OverlayPlugin.java` 는 android.jar 로 문법·타입만 확인(Capacitor 스텁 한계로 전체 링크는 CI). 앱 안 팝업의 야식/쿠팡 아래 줄은 그대로 둠. (정정 2026-10-16 19:59 YJ: "종료는 앱 종료로 정확히, 도착 거의 전이니 앱 종료해도 상관없다") **[종료] = 앱 완전 종료**: 네이티브 `quitApp` — 웹에 `recoEnd`(추천 닫기 + `_exitConfirm`) 통보 → 0.35초 뒤 대기 서비스 중지·화면 켜 둠 해제·오버레이 내림·알림 모두 지움·`finishAndRemoveTask`. **프로세스는 죽이지 않는다**(YJ 20:17: "앱 종료 전 시계 위젯은 살려둬야 동물들이 돌아다니지" — 위젯 동물은 앱과 같은 프로세스의 핸들러로 돈다, `WidgetCore`). 그래서 웹이 `closeTransitResult`(백그라운드 GPS·알림·타이머 정리)를 하고 `WidgetCore.onAppLeft` 로 위젯을 바로 깨운다. 앱 안 도착 팝업의 [종료]도 `_exitConfirm`. 미리보기(시연) 중에는 시연만 닫는다. 한계: 종료 뒤 도착 기록·마지막 위치 저장은 하지 않는다. 프로세스가 남아도 안드로이드가 메모리 때문에 나중에 정리할 수 있다(그땐 위젯이 알람으로 다시 깨운다).

## 2026-10-16(7) 설정 > 🧪 오버레이 테스트 버튼 (YJ: "설정에 테스트 버튼 넣어줘. 출시 전에 없앨 거야")
- 목적: 이번에 만든 네이티브 오버레이 동작(접힘에서 추천 펼침 · 2정거장 전 알약 무지개 · 1정거장 전 펼침 · 버튼 3개 · [종료]=앱 종료 + 시계 위젯 유지)을 **실제 여정 없이** 실기기로 확인한다.
- 방식(JS만, 네이티브 변경 없음): 설정 카드(`#ovlTestCard`)의 버튼이 가짜 여정(임학→박촌→굴현→계양→아라)을 `Overlay.update` 로 직접 보낸다. `_ovlSync` 맨 앞의 `_ovlTest` 줄이 진짜 값 대신 이 값을 보내고, 시험 중엔 `keepAlive` 를 켜 앱이 가려져도 네이티브가 웹을 깨운다. 버튼: ▶전체 시나리오(75초: 0~15 평상시 → 추천 → 2정거장 전 → 1정거장 전 → 마무리) · 평상시 · 추천 · 2정거장 전 · 1정거장 전 · ■중지. 쓰는 법: '다른 앱 위에 표시'를 켜고 → 버튼 → 홈으로 나가기 → (알약으로 접으려면 오버레이를 위로 쓸기).
- **출시 전 삭제**: `www/index.html` 에서 `TEST-BUTTONS:BEGIN` ~ `TEST-BUTTONS:END` 두 구간(설정 카드 HTML, JS 블록) + `_ovlSync`·`_ovlKeepAliveSync`·`_ovlNativeTick` 안의 `// TEST-BUTTONS (출시 전 삭제)` 한 줄씩 + `test/overlay_test_buttons.ui.test.js` + CI 매트릭스 한 줄.
- 시험: `overlay_test_buttons.ui` 12.
- 한계: 실제 여정·엔진 판단은 거치지 않는다(네이티브가 그리는 모습만 확인). [종료]는 진짜 앱 종료다.

## 2026-10-16(8) 도착 광고 문구 재설계 + 커뮤니티 제목 제거 + 맛집 헤더 정리 (YJ 스크린샷)
- 광고(`_arrAd`): 식당·카페 첫 줄 = "가게 이름 · 추천 메뉴", 둘째 줄 = 날씨·요일·월급날 문구(`_arrHook`) + 그 메뉴 권유 한 문장(카페는 아침 음료). 거리·종류·"걸어서 N분"(`m`)은 비운다. 쿠팡도 같은 느낌: 첫 줄 = 상품 이름, 둘째 줄 = 상황 감성 한 줄(`_arrShopLine`, 없으면 `_arrShopSay`), 분류·"쿠팡" 표기 삭제. 앱 JS만 변경(네이티브는 `m` 이 비면 그리지 않음 — 기존 동작).
- 커뮤니티 탭: 상단 "🔥 커뮤니티" 제목 줄 삭제 → 칩 줄이 그만큼 위로(하단 탭이 이름을 알려 준다).
- 맛집 탭: "내 주변 맛집" 글자 삭제, "📍 ○○역 인근"을 "도착역 맛집" 제목 옆으로. 도착역이 있을 때도 같은 자리에 "○○역 인근".
- 시험: `loading_chars.ui` 45 · `tabs_smoke.ui` 53 · overlay_reco/test_buttons/journey_alerts/journey_e2e 통과.
- 한계: 실제 가게·메뉴는 알림을 만든 `_arrBuildAlert` 가 고른 것을 그대로 쓰므로, 가게 목록이 비면 예전 문구 줄로 간다. 화면 배치는 실기기 확인 전(헤더 줄바꿈은 flex-wrap).

## 2026-10-17(9) 도착 전 순서 개편 — 기준 = 마지막 대중교통 하차 (YJ: "최종 목적지 도착이 아니라 경로의 마지막 대중교통을 내리는 순서 · 모든 계산은 엔진이, 앱은 그림만 · 네이티브도 변경", 엔진 s35)
- **기준**: 최종 목적지가 아니라 경로의 마지막 대중교통(버스·지하철) 하차 노드. 내린 뒤 10분을 더 걸어도 같다. 엔진 `/ride-eta` 새 `op:'arrive'`(`rideArrive`, route-v2 s35)가 하차 노드·시각, 추천을 보일 창(`reco.fromMs`=하차 7분 전 ~ 하차+30초), 두/한 정거장 전 단계(`level` 2/1, `pre` 3정거장 전), 내릴 준비 문구(`getoff` — 날짜·시간·날씨별 응원), 하차 판정 시각(`alightedAt`)과 앱 종료 시각(`quitAtMs`=판정+180초)을 정한다. 앱은 증거(노드별 도착 시각·현재 진행 노드·차량 안인지·환승 대기인지·도착 확인 여부)만 보내고 받은 값을 그린다(`_arriveEnsure`·`_arrAlightEta`·`_arrHomeEta`). 엔진 답이 없으면 추천·내릴 준비·자동종료는 만들지 않는다(두/한 정거장 전만 예전 계산). 끄기: `window._arriveOff = true`.
- **추천(7분 전)**: `_ARR_PRE_MIN` 5→7. 추천 가게는 마지막 하차 정류장·역(`_arrAlightCoord`) 근처에서 고른다. 버튼은 **[맛집 보기](쿠팡이면 [쿠팡 보기]) · [확인]** 둘뿐(주변버스 보기·종료 삭제, 오버레이·앱 팝업 같다). [맛집 보기] = `_arrOpenPlace`(맛집 탭에서 그 가게 카드를 찾아 지도 패널까지 연다, 4초 안에 목록에 없으면 추천이 들고 있던 정보로 카드를 만든다) · [쿠팡 보기] = `_arrShopOpen`(그 상품 링크를 `openExternalApp` 으로).
- **2정거장 전**: 알약이면 둘레 무지개(펼치지 않음), 펼쳐 있으면 경로 둘레 하이라이트 — 단계는 엔진 `level`. **1정거장 전**: 화면 펼침 + 캐릭터 + "내릴 준비를 해주세요" + 응원 문구(엔진 `getoff`) + [앱 종료] 버튼(네이티브 `getoff` 키, 추천 줄 자리에 우선 싣는다).
- **하차 판정 3분 뒤 앱 자동 종료**: 판정 = 진행 노드가 마지막 대중교통 노드를 지나 도보 구간에 들어섬(또는 도착 확인). 엔진이 준 `quitAtMs` 를 네이티브 `quit.at` 로 보내면 네이티브 타이머가 그 시각에 `quitApp`(웹이 멈춰도, 시계 위젯용 프로세스는 유지). 도착 확인(`_arrEndFinish`)은 여정을 닫기 전에 엔진에 한 번 더 물어 시각을 받아 둔다. 새 여정이면 예약 취소(`quit.at=0`).
- **네이티브**(`OverlayPlugin.java`): 추천 줄 버튼 2개(한 줄), `rcKind`(0 추천/1 내릴 준비), `rcHideAt`(확인으로 닫은 추천은 다시 안 그림), `quitAtMs`·`setQuitAt`.
- **설정 테스트 카드**에 "⏱ 앱 자동종료(15초 뒤 진짜 종료)" 추가, 1정거장 전 단계에 내릴 준비 줄 포함(출시 전 삭제 구간 그대로).
- 시험: `ride_eta` 91(arrive 6) · `overlay_pill_native` 11 · `overlay_reco.ui` 54 · `overlay_test_buttons.ui` 14 · `journey_e2e.ui` 27(실제 엔진 `rideEta` 로 arrive 응답) · `loading_chars.ui` 45 · `bg_fix_time.ui`(arrive 요청은 세지 않음). 전체 CI 매트릭스 56개를 로컬로 돌려 병렬 부하·시간 초과 외 실패 없음(cong_scene 은 간헐).
- **배포**: 엔진 s35 는 사용자가 Cloudflare 에 `route-v2-worker.ascii.js` 를 붙여 넣어야 적용된다(그 전에는 추천·내릴 준비·자동종료가 나오지 않고 두/한 정거장 전만 예전 계산).
- **한계**: 실기기 확인 전(오버레이 그림·[앱 종료]·3분 뒤 종료는 설정의 테스트 카드로 확인). `하차 판정`은 GPS 진행이 도보 구간에 들어선 순간 또는 도착 확인이며, 마지막 하차 뒤 GPS 가 늦게 잡히면 종료도 그만큼 늦다.

## 2026-10-17(9) 도착 전 순서 개편 — 마지막 대중교통 하차 기준 (YJ: "이 알람 기준은 최종 목적지가 아니라 마지막 대중교통을 하차하는 순서" · 엔진 s35, 네이티브 변경)
- **기준**: 최종 목적지가 아니라 경로의 **마지막 대중교통을 내리는 노드**. 내린 뒤 10분을 더 걸어도 같다. 엔진 `/ride-eta op:'arrive'`(`rideArrive`)가 정한다 — 하차 노드·시각, 추천 창(`reco.fromMs`=하차−7분 ~ 하차+30초), 마지막 구간 단계(`level` 2=두 정거장 전·1=한 정거장 전, `pre`=세 정거장 전), 내릴 준비 문구(`getoff`: 날짜·시간·날씨 응원), 하차 판정 `alightedAt`과 앱 종료 시각 `quitAtMs`(판정+180초). 앱은 증거(노드 시각·진행 노드·타는 중/환승 대기·도착 확인)만 보내고 받은 값을 그린다. 엔진 답이 없으면 추천·내릴 준비·자동종료는 만들지 않는다(두/한 정거장 전만 예전 계산).
- **순서**: ① 하차 7분 전 추천(`_ARR_PRE_MIN` 7) — 버튼 [맛집 보기](쿠팡이면 [쿠팡 보기])·[확인] ② 두 정거장 전: 알약이면 둘레 무지개, 펼친 상태면 경로 하이라이트 ③ 한 정거장 전: 화면 펼침 + 캐릭터 + "내릴 준비를 해주세요" + 응원 문구 + [앱 종료] ④ 하차 판정 3분 뒤 앱 자동 종료.
- **버튼 동작**: [맛집 보기] = 앱을 앞으로 가져와 맛집 탭에서 **그 가게 카드**를 열어 지도 패널까지(`_arrOpenPlace`; 목록에 없으면 추천이 들고 있던 가게 정보로 카드를 만든다). 추천 가게는 마지막 하차 정류장·역 좌표 근처에서 고른다(`_arrAlightCoord`). [쿠팡 보기] = 그 상품 링크를 `openExternalApp`(허용된 쿠팡 주소만)으로. [확인] = 추천만 닫음. [주변버스 보기]·[종료] 버튼은 없앴다.
- **네이티브(`OverlayPlugin`)**: RecoView 한 줄 버튼(추천: [보기][확인] / 내릴 준비: [앱 종료] 하나, `rcKind`), `getoff` 페이로드, `quit:{at}` 예약(`setQuitAt` — 웹이 멈춰도 그 시각에 `quitApp`, `at:0`=취소·새 여정), [확인]은 `rcHideAt` 으로 같은 추천을 다시 그리지 않는다. 시계 위젯은 `quitApp`(프로세스 유지)로 그대로 산다.
- **테스트 카드**: 설정 > 오버레이 테스트에 "⏱ 앱 자동종료(15초 뒤 진짜 종료)" 추가, 1정거장 전은 내릴 준비 줄. 출시 전 삭제 구간(TEST-BUTTONS)에 포함.
- 시험: `ride_eta` 91(arrive 6개 추가) · `overlay_reco.ui` 57 · `overlay_test_buttons.ui` 14 · `overlay_pill_native` 11 · `journey_e2e.ui` 27 · `loading_chars.ui` 45 · `journey_alerts.ui` 50.
- **엔진 배포 필요**: route-v2 `route-v2-worker.ascii.js`(버전 `route-v2-2026-10-17s35`)를 Cloudflare 에 붙여 넣어야 `op:'arrive'` 가 켜진다. 배포 전에는 앱이 엔진 답을 못 받아 추천·내릴 준비·자동종료가 나오지 않는다(예전 두/한 정거장 전 계산은 계속).
- 한계: 네이티브 컴파일·실기기 확인은 CI APK 로 한다(이 컨테이너엔 android.jar 가 없어 OverlayPlugin 을 javac 로 돌리지 못했다). 하차 판정은 앱이 가진 도착 확인 증거(`_arrEnd` done) 또는 진행 노드가 하차 노드를 지난 것을 엔진에 넘겨 정한다.

## 2026-10-17(10) 네이티브 이전 로드맵 — 화면 단위 점진 이전, 첫 화면 = 홈 경로 화면 (YJ: "앱 자체를 웹뷰에서 네이티브로 구현하는 개선작업도 추가 진행" → 점진 이전 · 홈 경로 화면 선택)
**원칙(변하지 않음)**: 계산은 엔진이, 앱은 엔진이 계산한 그림만. 화면마다 ① 웹 화면은 폴백으로 남긴다 ② 설정 스위치(기본 꺼짐으로 시작 → 실기기 확인 뒤 기본 켜짐) ③ 실패·8초 무응답이면 자동으로 웹 복귀 + 실패 횟수 저장 ④ 같은 데이터로 웹·자바 패리티 시험.

**이미 네이티브인 것(재사용 대상)**: 오버레이 전체(알약·펼침·추천·내릴 준비·무지개·`StripView` 가로 칸 그리기) · 장면(Compose Canvas, `SceneNativePlugin`) · 탑승/환승/도착 버튼 행 연출(`RowNativePlugin`) · 노선도(`MetroMapView`) · 위젯. JS 쪽 '웹 칸 위에 네이티브를 얹는 연결'(`natMeasure`·`natCover`·`natDesired`·스냅샷·건강 확인·실패 카운터)은 장면 전용 코드로 `www/index.html` 의 `cs-native` 블록에 있다.

**홈 경로 화면의 구성(`#transitResultCard`)과 이전 순서**
| 단계 | 내용 | 데이터(엔진/앱이 이미 가진 것) | 비고 |
|---|---|---|---|
| P1 | 가로 타임라인(`#transitHtlTrack`) 칸 그리기 + 가로 스크롤(관성) | `_ovlStrip(st, true)` 가 이미 만드는 칸 목록(역명·노선 라벨·점/선 색·시각·점 모양) · 현위치 칸 `cur` | 오버레이 `StripView` 의 그리기를 `HtlView`(순수 자바 `HtlCore` + 안드로이드 뷰)로 일반화. 웹 칸은 `visibility:hidden` 으로 레이아웃만 유지 |
| P2 | 현위치 마커·대기 뱃지·깜박임·지나간 역 흐림 | 엔진 `/ride-eta` `pos`(구간표)·`hold`·상태 문구 | 웹은 `htl-gps-here`·`htl-gps-wait`·`htl-passed` 클래스로 그린다 — 같은 상태 이름을 네이티브가 읽는다 |
| P3 | 칸 탭(역 정보 열기)·길게 누르기·환승 도보 칸 상세 | 웹 `onclick` 이 부르는 함수 이름만 넘기고 실행은 웹 | 손짓은 `MainActivity.dispatchTouchEvent` 분배(장면과 같은 방식) |
| P4 | 경로 카드 머리줄(소요시간·요금·옵션 탭)·버튼 행(세부경로·확정·탑승…) 통합 | 엔진 `row` 답 | `RowNativePlugin` 과 합친다 |
이후 화면 후보(위험 작은 순): 맛집 탭 → 쇼핑 탭 → 설정 → 커뮤니티 → 하단 탭 막대(가장 마지막).

**왜 한 번에 못 하나(정직)**: 홈 화면 하나만 해도 `www/index.html`(약 660만 자)에서 타임라인 DOM·CSS 상태 10여 가지·타이머·터치가 얽혀 있고, 네이티브를 웹뷰 위에 얹으면 세로 스크롤·팝업·탭 전환 때 따로 움직이는 문제(장면에서 스냅샷+가림 판정+건강 확인으로 겨우 푼 것)가 매번 생긴다. 이 환경에선 실기기·Gradle 빌드를 직접 확인할 수 없어(CI APK 로만 확인) 한 번에 크게 바꾸면 되돌릴 수 없는 회귀 위험이 크다. 그래서 P1 만 설정 스위치(기본 꺼짐) 뒤에서 먼저 넣고, 실기기에서 스크롤·팝업·탭 전환·다크모드가 맞는지 보고 P2 로 간다.

**P1 착수 조건/다음 할 일**
1. 이번 APK 에서 도착 전 순서(오버레이 네이티브 변경)가 실기기에서 잘 도는지 확인(`🧪 오버레이 테스트`).
2. P1: `HtlCore.java`(순수 자바: 칸 폭·스크롤 한계·현위치 가운데 맞춤·관성) + `HtlView`/`HtlNativePlugin`(Capacitor "HtlNative": show·setRect·update·hide·snapshot·status) + JS 연결을 장면의 `nat*` 함수들에서 공통 함수로 뽑아 두 군데가 같이 쓰게 한다. 패리티 시험: 같은 칸 목록을 웹 DOM 과 자바 코어가 같은 칸 위치·색·글자로 내는지.
3. 설정 카드에 스위치 + 실패 이유 표시(장면 카드 `#snSetCard` 와 같은 모양).

## 2026-10-17(11) 네이티브 이전 P1 구현 — 홈 경로 화면 가로 타임라인 (설정 스위치 `🧪 네이티브 경로 화면`, 기본 꺼짐)
(YJ: "핸드오프는 실패했어. 일단 점진적 네이티브 진행해줘" — 실패 원인은 불안정한 `cong_scene.ui` 시험이었고 (커밋 1046c14) 안정화함)

**구조(원칙 그대로: 계산은 엔진·웹이, 그림은 네이티브가)**
- `native/HtlCore.java` — 순수 자바(안드로이드·네트워크·시계 없음). 칸을 가로 좌표에 놓기 · 스크롤 한계 · 보이는 칸 · 마커의 선형 이동(웹 `left Nms linear` 와 같음) · CSS 색(`#rgb`·`#rrggbb`·`#aarrggbb`·`rgb()`·`rgba()`) 읽기. JVM 시험 `test/java/HtlJvmTest.java`(29개).
- `native/HtlView.java` — 칸 4줄(이름·노선 라벨/배지·선과 점·시각)과 마커(점·번지는 고리·승차 대기 주황 맥박·뱃지)를 그린다. 손가락은 받지 않는다(`dispatchTouchEvent`/`onTouchEvent` 가 false) → 웹뷰가 그대로 스크롤·탭을 받는다.
- `native/HtlNativePlugin.java` — Capacitor "HtlNative": `show · setRect · update · scroll · marker · hide · destroy · status`, 이벤트 `ready`(첫 그림)·`error`. `marker` 는 `x` 가 없으면 `wait`·`badge` 만 바꾼다.
- `www/index.html` — `_placeGpsMarkerSmooth` 뒤의 즉시실행 블록(`window._htlNat`): 웹이 그린 DOM 칸을 읽어(이름·시각·노선 라벨·점/선/글자 색(rgba·투명도 반영)·글자 크기·칸 x/폭) 플러그인에 넘기고, 칸 사각형·가로 스크롤·마커(`_placeGpsMarkerSmooth` 끝의 `_htlNatMk` 훅이 목표 x·y·ms·snap 을 알림)만 전달. `_renderHtlTrack` 끝에서 `_htlNat.kick()`.
- 설정 카드 `#htlSetCard`(플러그인이 있을 때만 보임) · 키 `gdm_htl_on`(기본 꺼짐) · `gdm_htl_fail` · `gdm_htl_why`.

**동작 규칙**
- 칸이 세로로 움직이는 동안(페이지 스크롤·화면 전환)·팝업이 덮는 동안·다른 탭에서는 네이티브를 숨긴다 — 웹 타임라인을 숨기지 않고 늘 그려 두기 때문에 곧바로 웹이 이어받는다. 약 4프레임 가만히 있으면 다시 켠다. 가로 스크롤은 숨기지 않고 `scroll({sx})` 로 따라간다.
- 다시 켤 때 마커는 웹 점이 있는 자리(이동 중이면 그 순간의 위치)에 먼저 놓고 남은 이동을 잇는다.
- 안전장치: `error` 이벤트·`show` 거절·8초 안에 첫 그림(`ready`) 없음·상태 점검(2초마다) 3번 이상 → `fail()` = destroy + 웹만 사용 + 실패 횟수 저장, 2번 누적되면 다음 실행부터 안 씀. `ready` 가 오면 횟수 0. 설정 스위치를 껐다 켜면 다시 시도.
- 상태 점검에서 `age`(마지막 그림 후 경과)는 마커가 보일 때만 본다(정지 화면은 다시 그리지 않으므로).

**시험**: `test/htl_native.test.js`(JVM·android.jar 컴파일·구조) · `test/htl_native_js.ui.test.js`(가짜 플러그인: 꺼짐/없음=호출 0, 칸·색·점 모양·자리 패리티, 마커 snap/이동/대기 뱃지, 가로 스크롤 추적, 세로 이동·팝업 덮임 시 숨김/재개, 재렌더·테마 변경 시 update, error·show 거절·누적 실패·ready·상태 이상 3번·스위치 끔/켬). CI 매트릭스에 둘 다 등록, `MainActivity` 생성부에 `registerPlugin(HtlNativePlugin.class)`.

**정직한 한계 / 실기기에서 볼 것**
- 아직 실기기 미확인(APK 로 확인 필요). 웹 타임라인이 네이티브 밑에 그대로 그려져 있어 지금 단계는 '그림 주체 교체'일 뿐 배터리·속도 이득은 거의 없다(P2 이후 웹 칸을 숨기면서 생김).
- 가로 스크롤을 웹뷰가 받고 네이티브가 따라가므로 1~2프레임 늦게 따라올 수 있다 — 거슬리면 스크롤 중에도 숨기는 쪽으로 바꿀 수 있다(`H.fast` 구간).
- 글꼴은 웹(Noto Sans KR)과 기기 기본(Typeface.DEFAULT)이 달라 글자 폭이 조금 다를 수 있다. 마커는 점·고리·대기 맥박·뱃지만 재현.
- 칸 탭·길게 누르기(P3), 지나간 역 흐림 등 CSS 상태 완전 이관(P2), 카드 머리줄·버튼 행(P4)은 아직.
- 확인 순서: 설정 → `🧪 네이티브 경로 화면` 켜기 → 경로 화면에서 ① 칸 모양이 웹과 같은지 ② 가로로 넘길 때 ③ 위아래로 스크롤할 때 깜박임 ④ 팝업이 덮일 때 ⑤ 현재 위치 점이 움직일 때 ⑥ 다크/파스텔 전환.

## 2026-10-17(12) 홈 복귀 시 장면 높이 + 네이티브 P2(웹 타임라인 가리기)
**① 다른 탭에 다녀오면 장면이 줄었다 커지던 문제(YJ 스크린샷)**
- 원인: 네이티브 장면(`natTick`)은 홈이 숨어 있어도 1초마다 `FIT`(= `_sceneFit`)를 불렀고, 홈이 숨으면 `offsetParent` 가 없어 `fill=false` 로 판정돼 맞춰 둔 높이가 지워졌다(150px 로 접힘). 돌아온 뒤에야 다시 키웠다.
- 수정: `_sceneFit` — 엔진이 fill 이라 한 상태에서 '탭이 숨어 있기만 한' 경우엔 높이를 지우지 않고 그냥 돌아온다. `switchTab('home')` — 애니메이션을 끄고 바로 `_sceneFit`+`_CS.refit()`, 두 프레임 뒤 전환 효과 복구, 350ms 뒤 한 번 더 보정.
- 시험: `cong_scene.ui` (10:12 YJ) — 떠나 있는 동안 `_sceneFit` 를 불러도 높이가 그대로, 돌아온 뒤 프레임마다 재도 줄지 않음(수정 전 코드에선 실패 확인).
**② P2 — 네이티브가 그리는 동안 웹 타임라인을 가린다**
- `.htl-nat-on #transitHtlTrack{visibility:hidden}`(레이아웃은 그대로라 측정·마커 좌표 동일). 네이티브 `ready`(또는 0.4초) + 0.12초 뒤부터 가리고, 네이티브를 숨기기 '전에' 먼저 풀어 웹이 곧바로 이어받는다. 실패·끄기·덮임·움직임 모두 같다. 끄기 스위치: `window._htlKeepWeb = true`.
- 시험: htl_native_js.ui — 가림·레이아웃 유지·hide 호출 시점에 이미 풀려 있음·실패/끄기 때 풀림.
- 실기기에서 볼 것: 켜졌을 때 깜박임·빈 칸이 생기는지, 가로 스크롤이 1~2프레임 늦는지(웹이 가려져 있어 이제 네이티브만 보임).

## 2026-10-17(13) 네이티브 P4a — 경로 카드 머리줄('NN분 출발 → 도착')을 네이티브로 + 영역(region) 구조
(YJ: "진행해줘" — 머리줄은 글자만이라 먼저. 카드의 즐겨찾기·× 버튼과 경로 옵션 탭은 눌림이 있어 웹 그대로 둔다.)
- **구조 변경**: 플러그인 `HtlNative` 가 영역(id)마다 뷰를 따로 가진다(`"tl"` 타임라인=기본, `"hd"` 머리줄). 모든 호출은 `id`(없으면 tl). `hide`/`destroy` 는 id 없으면 모든 영역. `ready` 이벤트에 `id`.
- **글자 덩어리(`runs`)**: 웹이 이미 배치한 한 줄 글자를 `TreeWalker`+`Range.getClientRects()` 로 읽어 `{t,x,y,w,h,s(글자 크기),c(rgba),b(굵게)}` 로 넘긴다. 네이티브(`HtlView` runs 모드)는 줄바꿈·배치를 하지 않고 그 자리에 그리며, 기준선은 코어 `HtlCore.baseline`(글꼴 상자를 글자 상자 가운데에)으로 잡고, 폭을 넘으면 말줄임(웹의 `text-overflow:ellipsis` 와 같게; 보이는 오른쪽 끝은 overflow 조상까지). 글자가 여러 줄로 접히면 읽지 않는다(웹이 그린다).
- **JS**: `www/index.html` 의 네이티브 경로 화면 블록을 `makeRegion(id, cfg)` 공장으로 재구성 — 영역마다 상태·반복 확인·덮임 판정·웹 가리기·상태 점검이 따로, 설정 스위치·실패 카운터·`error` 는 공통(어느 영역이든 실패하면 모두 웹으로). 머리줄은 `#transitResultHeader` 를 감시(MutationObserver)해 숫자가 바뀌면 `update`. 웹 가리기는 머리줄 안의 글자만(`#transitResultHeader.htl-nat-on-hd > *{visibility:hidden}` — 영역 자신은 남겨 덮임 판정이 정상).
- **시험**: htl_native_js.ui 26개(머리줄: 별도 뷰·사각형/글자 자리·크기·색, 가림, 숫자 변경 update, 접힌 글자 안 읽음, 영역별 덮임 판정 포함) · htl_native 7개(영역별 뷰·runs 코드 구조) · JVM 32개.
- **한계**: 글꼴이 웹(Noto Sans KR)과 기기 기본이라 글자 폭이 조금 다를 수 있어 말줄임이 웹과 한두 글자 다를 수 있다. 진짜 기기에서 머리줄 위치(세로 기준선)가 웹과 맞는지 확인 필요.
- **다음 후보**: 같은 `runs` 방식으로 분리·대기·출발 문구줄(`transitSplitRow` 등 — 글자가 여러 줄이면 못 읽으므로 한 줄짜리만), 그다음 눌림이 필요한 탭·버튼 행(P3: 네이티브가 누른 자리만 웹에 알리고 실행은 웹 함수).

## 2026-10-17(14) 네이티브 P4b — '그림 영역' 범용화: 상자(배경·테두리·둥근 모서리) + 여러 줄 글자, 눌림은 투명한 웹이 받는다
(YJ: "목표는 기능을 100% 유지하며 전부 네이티브로" — 이 방식이 그 방향의 기본 도구다.)
**원리(모든 화면에 재사용)**: 웹(DOM)은 레이아웃·상태·눌림을 그대로 맡고(기능 100% 유지), 네이티브가 그 위에 그림만 그린다. 네이티브가 그리는 동안 웹 요소는 `opacity:0`(CSS `.htl-nat-op`)로 제자리에 남는다 — opacity 는 눌림 판정에 영향이 없고, 네이티브 뷰는 손가락을 안 받으므로(`dispatchTouchEvent` false) 버튼·탭·링크가 지금과 똑같이 눌린다. 네이티브를 숨기기 전에 먼저 웹을 되살린다.
- `paintOf(host)`(index.html): 호스트 안을 DOM 순서로 돌며 상자(`{k:'r',x,y,w,h,r,f,sc,sw}` — 배경색·균일 테두리·평균 모서리 반지름)와 글자 줄(`{t,x,y,w,h,s,c,b}`)을 읽는다. 글자는 글자마다 자리를 재서 줄별로 나눈다(이모지 코드포인트 단위, 접힌 공백 제외). 말줄임이 필요한 줄만 보이는 끝에서 자르고 나머지는 호스트 오른쪽까지 여유(글꼴 폭 차이로 '…' 이 생기지 않게). 투명도(opacity 곱)는 색의 알파로 반영. **그리지 못하는 것**(img·canvas·svg·video·input·select, 그라데이션 배경, `::before/::after` 내용, 변마다 다른 테두리)이 하나라도 있으면 `null` = 그 영역은 웹이 그린다.
- 영역(region) 목록: `tl`(타임라인·마커) · `hd`(머리줄 행: 분 숫자·구간명·즐겨찾기·×) · `tb`(경로 옵션 탭) · `r:transitSplitRow` · `r:transitDepRow` · `r:transitOfficialRow` · `r:transitAlertRow`(안내 문구 줄들, 호스트 자신의 배경·테두리·안쪽 여백까지 테두리 상자로). 새 영역 추가 = `makeRegion('id', paintCfg(function(){ return 호스트요소; }))` 한 줄.
- 자바: `HtlCore.Run` 에 상자 필드(`box,r,fill,stroke,sw`)와 `clampRadius`; `HtlView` runs 모드가 목록 순서대로 상자(채움+테두리)·글자를 그린다; 플러그인 `runs` 항목의 `k:'r'` 이 상자.
- 시험: htl_native_js.ui 29개(상자·글자·여러 줄·이모지·그릴 수 없는 것 폴백·투명이어도 눌림(즐겨찾기·탭)·내용 변경 update·호스트 상자·영역별 덮임 판정), htl_native 7개, JVM 34개.
- **한계/정직**: 이것은 '웹뷰가 레이아웃과 눌림을 맡고 네이티브가 그린다'는 구조라 앱 전체를 Compose 로 새로 짜는 것(웹뷰 제거)과는 다르다. 웹뷰를 완전히 없애려면 ① 화면별 상태/로직 JS(약 660만 자)를 코틀린으로 옮기고 ② 엔진 호출·저장소·GPS·알림을 네이티브로 다시 연결해야 한다 — 이 환경에선 실기기 확인이 안 돼 한 번에 하면 회귀 위험이 크다. 지금 방식으로 화면을 하나씩 '그리기만' 네이티브로 옮기고, 각 화면이 실기기에서 확인되면 그 화면의 웹 그리기를 영구 제거 → 마지막에 로직 이전 순서로 간다.
- **다음 후보(눌림 없는 것부터)**: 혼잡도 카드(`congCard`: 칸별 게이지·24시간 막대는 그라데이션/캔버스 여부 확인 필요), AI 승무원 카드, 실시간 대화 목록, 하단 탭 막대(아이콘 svg → 그릴 수 없어 웹 그대로이므로 svg 경로 그리기가 먼저), 맛집/쇼핑 탭 목록(이미지 → 이미지 그리기 필요).

## 2026-10-17(15) 환승 표시 + 장거리 고르기 상자 정리 + 네이티브 P4c(환승 줄) — 엔진 s36 재배포 필요
(YJ 13:00: "최단시간에 저 고르는 게 왜 뜨지? 환승이 필요한 부분은 알려줘야해. 수정하고 다음 네이티브. 모든 계산은 엔진이 앱은 그림만")
**① 최단시간 탭에 뜬 '열차 13:47 ▾'**: 부평→두정처럼 80km 이상이면 엔진이 최단시간 경로로 장거리(열차) 경로를 고르는데, 그 경로에 `route.ld` 가 붙어 있어 `_renderLdGradeChips` 가 어느 탭에서든 그렸다. 수정: 장거리 탭이 그릴 때(`cacheSource==='engine_longdist'`)만 그린다. 열차↔고속버스 고르기는 `🚄 장거리` 탭에서 그대로 된다(기능 보존).
**② 환승 표시 — 엔진(route-v2 s36)이 정하고 앱은 그린다**
- 엔진: `info.transfers[]` = `{kind:'line'|'walk'|'bus'|'train', at, boardAt, fromType/fromLine, toType/toLine, walkMin, secIdx, xferSecIdx, (train) service/stopIdx}` + 구간 `trainChanges`. **같은 1호선 안에서 일반→급행으로 갈아타는 경우(구로에서 천안급행)** 는 길찾기에서 구간이 하나라 환승으로 안 잡혔다 → 간선 종류가 `ride`↔`xpress` 로 바뀌는 역을 `leg.swaps` 로 기록. 순위·환승 횟수(`transferCount`)는 건드리지 않았다(그래서 헤더 '환승 N' 과 이 목록 개수는 다를 수 있다).
- 앱: ① `#transitXferRow`(주황 상자): "구로에서 1호선 → 천안급행 환승 · 도보 1분" 등 문장 ② 타임라인 환승 이동 노드는 '도보' 대신 **환승**(굵게) + 갈아탈 노선 배지(6.5px→8px) ③ 같은 노선 일반↔급행 역에 `↔ 급행 환승` 배지. 옛 엔진 응답(`transfers` 없음)이면 아무것도 지어내지 않고 숨긴다 → **엔진 s36 을 올려야 보인다** (`route-v2-worker.ascii.js`).
- 시험: 엔진 `test/transfers.test.js`(8) · 앱 `transfer_row.ui.test.js`(7: 문장·타임라인·옛 엔진·고르기 상자 탭별 노출·다시 그려도 같음) · CI 매트릭스에 추가.
**③ 네이티브 P4c**: `r:transitXferRow` 를 그림 영역에 추가(문장을 줄별로 넘김, 눌림 없음). 시험 `htl_native_js.ui` 30개.
**④ 같이 고친 실제 버그(P4b)**: 덮임 판정(`coverOf`)이 표본점에서 *조상*(부모·카드)을 '덮는 것'으로 오판했다. 둥근 모서리 줄은 소수점 높이에서 모서리 표본이 바깥(부모)을 짚어 네이티브가 영영 안 켜질 수 있었다 → 조상은 덮개가 아님.
- 한계: 기기 미검증(APK 필요). 환승 문구의 정확도는 엔진 그래프(급행 간선)에 달려 있다 — 카카오와 다른 환승점이 나오면 엔진 쪽 문제로 본다.

## 2026-10-18 (밤) 엔진 s40 · 엔진 원본 백업 · 전 노선 점검 · GPS 영점 보수화 · 혼잡도 카드 네이티브
(다른 Claude가 s37~s39를 배포했지만 문서·원본이 저장소에 없었다. 이 절이 그 빈자리를 메운다.)

**① 엔진 원본 복구** — 저장소 `engine/route-v2-worker.ascii.js` = 배포 엔진(ASCII 이스케이프 번들, 한글은 `\uXXXX`)의 **s40 사본**이다. 이 저장소가 엔진 원본 백업이다(`DullyYJ/route-v2`에는 s39 소스·시험이 없다). 배포 방법: 이 파일 전체를 Cloudflare 대시보드 `route-v2` → Edit code에 붙여 넣고 Deploy (YJ가 직접). 배포 후 `/route-v2-app` 응답의 `engineVersion`이 `route-v2-2026-10-18s40`이면 반영된 것.
- s37~s39는 문서가 없다. 코드에서 확인된 것만: `patchSubwayBundle`(초지·광운대 등 번들 누락역 보강), `trainSwap` 환승 벌점(10-17), `expressVia`(급행 두 역 사이 중간역 BFS, 10-17), 도착 연산(s35). 그 외 s37~39 변경은 **원인 미상** — 필요하면 s39(`route-v2-worker.deployed-s39`)와 s40을 diff 하면 s40의 변경만 나온다(아래 ②③).

**② 되돌림(루프) 버그 — 부평→두정에서 영등포·신길을 두 번 지나던 경로** (다른 Claude 조사 이어받음)
- 원인: 같은 노선에서 급행↔급행(또는 일반↔급행)으로 갈아탈 때, **방금 지나온 역 쪽으로 되돌아가는** 간선이 허용됐다(예: 송내→신길 인천급행 다음 신길→두정 천안급행). 최단 시간 탐색은 급행 간선이 싸서 이런 경로를 골랐다.
- 수정(s40): `dijkstraRaw` 간선 루프에 되돌림 검사를 넣었다.
  · **급행(xpress) 간선**이 직전 구간(급행·일반)과 같은 노선에서 방금 지나온 역 쪽으로 되돌아가면(`isTrainBacktrack`, 역 사슬 `rideChain` 비교) 건너뛴다.
  · **일반(ride) 간선**은 직전이 급행일 때만 따진다(`isRideEscape`): 급행이 지나친 구간(급행 출발역~도착역 사이)을 일반열차로 **되돌아오는 것은 허용**한다 — 목적지가 급행 미정차역일 때의 정상 경로(덕정→관악·석수, 언주→한성백제, 오산→신도림). 단 급행 출발역 너머로 더 가거나, 되돌아오는 구간이 5정거장을 넘으면 막는다.
  · 처음 버전은 이 예외 없이 모든 되돌림을 막아 정상 경로가 최대 12분 늘었다 → 전수 점검의 '시간 악화' 비교로 발견해 두 번 다듬었다. 교훈: **이상 0건**만 보지 말고 수정 전후 소요시간 비교(`cmp2.js`)를 같이 볼 것.
- 하네스: `tools/route-sweep/`(README 참고). 노선별 모든 역 쌍 × 평일 07:00·12:40·17:20(1호선) / 17:20·일 14:00(그 외)로 `/route-v2-app`을 로컬에서 부르고 이상(`dupInLeg` 같은 역 두 번·`revisit` 비환승역 재방문·`timeBack` 정차 시각 역행)을 센다.
- 결과(수정 전 → s40 최종): 전 노선·역 쌍·시각 점검. **1호선** 32,136건(평일 07:00·12:40·17:20): 이상 경로 883건 → 9건(전부 오탐: 급행이 서지 않고 지나친 역이 통과역 목록에 한 번, 되돌아오는 일반열차에 한 번 나와 중복으로 잡힘 — 오산→신도림·동두천→의왕 등). **9호선** 2,812건: 5 → 0. **공항철도·GTX-A·4호선·경의중앙선·수인분당선** 이상 0(수정 전후 같음). 시간이 늘어난 구간은 대부분 ±1분(시각표 반올림)이고, 큰 변화는 모두 되돌림 경로가 사라지며 다른 탭이 더 빨라진 쪽(예: 의정부→대방 최소환승 189→62분, 오산→동인천 최단 92→87분). 늘어난 것은 디지털미디어시티→회기(+2, 환승 경로 대신 경의중앙선 직통 41분으로 바뀜) 등 극소수 — 원인은 끝까지 못 밝힘(되돌림 차단 구간에는 걸리지 않는 경로라 후보 선택의 동률 차이로 추정). 부평→두정은 05:00~23:40 20분 간격 평일·일요일 전 시각에서 이상 없음.
- **함정**: 워커에 IP 당 10초 40건 제한이 있어 하네스가 한 IP로 돌리면 429가 '결과 없음=이상 없음'으로 보인다 — 하네스는 요청마다 `CF-Connecting-IP`를 바꿔 보낸다. 처음 한 번 이 때문에 '이상 없음' 결과를 잘못 믿을 뻔했다.

**③ GPS 영점 보수화 (`engine/ride-eta.js`, 옵션 `zeroSoloMaxMin: 8`)** — GPS 통과 기록이 현재 구간에서 **딱 하나**뿐이고 기준(앱이 그린 지연 `prevLevelMin`, 없으면 시각표 0분)에서 **8분** 넘게 벗어나면 그 하나로는 시각을 옮기지 않고 노트('영점: … 참고만 함')만 남긴다. 두 번째 GPS 통과가 오면 그때 따른다. 0이면 옛 동작. 시험 `ride_eta.test.js` '영점 보수화'(92개). 임베드된 엔진(워커 안 ride-eta)에도 같은 값으로 넣었다(s40).
- **교훈(CI #1158 실패)**: 처음엔 3분이었는데 `test/sim/standby_sim.js`(d300 = 5분 늦은 열차)가 '현위치 칸 오차 최대 3'·'도착 300초 빠름' 27건으로 깨졌다 — 진짜 5분 지연의 첫 GPS 통과를 '의심'으로 오인해 따라가지 않았다. 8분으로 올리니 84/84. **ride-eta를 만지면 `node test/ride_eta.test.js` 뿐 아니라 `node test/sim/standby_sim.js`도 반드시 돌릴 것**(이전 베이스라인 통과 84, 문제 0).
- **기기 미검증.**

**④ 혼잡도 카드 네이티브(`www/index.html`, 영역 5개 `cs:top·gauge·carttl·cars·busnote`)** — 그림 영역 틀(`makeRegion`) 위에 추가. 캔버스·SVG·그라디언트가 있으면 그 영역만 웹으로 남는다. 시험 `htl_native_js.ui.test.js` 31개. **기기 미검증**(설정 '네이티브 경로 화면'을 켜야 보임).

**⑤ 남은 일**: 실기기에서 ③④ 확인, 시험용 버튼 제거(TEST-BUTTONS), `DullyYJ/route-v2` 저장소에 s40 소스·시험 반영 여부는 YJ 판단(지금은 이 저장소가 원본).

## 2026-10-18 (밤 2) 네이티브 이전 5번째 화면 — 맛집 탭 (`www/index.html` 영역 틀 + `test/htl_native_js.ui.test.js`)
같은 영역 틀(`makeRegion`·`paintCfg`) 위에 영역만 추가했다. 자바(플러그인·뷰) 변경 없음 — `HtlNative`가 영역 id만 다르게 받아 그린다. 설정 스위치 '네이티브 경로 화면'이 꺼져 있으면 예전과 똑같다.
- 영역: `fd:hdr`(머리: 제목·'○○역 인근'·새로고침 단추) · `fd:k0~k5`(카테고리 칩 6개 — 가로로 밀리는 줄이라 줄 전체가 아니라 칩마다 따로, 밀리는 동안은 영역이 '움직임'으로 보아 웹이 그린다) · `fd:msg`(빈 상태·불러오기 실패 문구) · `fd:c0~c19`(맛집 칸 앞 20개). 뒤쪽 칸·공공데이터 구분줄·'불러오는 중' 빙글이(테두리 색이 달라 읽을 수 없음)는 계속 웹.
- 맛집 목록이 새로 그려지면(`#foodList` childList) `watchFood()`의 관찰자가 `kick()`을 불러 영역들이 새 칸을 읽는다. `switchTab` 첫 줄에도 `_htlNat.kick()`을 넣었다(꺼져 있으면 아무 일 없음).
- 한계(정직): ① 칸을 누를 때 웹의 `:active{transform:scale(.98)}` 줄어듦은 투명한 웹에서만 일어나 안 보인다(눌러서 지도 여는 동작은 그대로). ② 스크롤 중엔 웹이 그리다 멈추면(≈0.07초) 네이티브로 바뀐다 — 그 전환이 눈에 띄는지는 **실기기 확인 필요**(글꼴 두께·줄 간격 차이). ③ 칸이 21개 이상이면 뒤쪽은 웹(같은 모양이라야 이질감이 없다 — 이것도 실기기에서 볼 것).
- 시험: `htl_native_js.ui.test.js` 32개(맛집 탭 1개 추가: 머리 글자·칩 상자/글자·칸 글자/상자 3개 이상·웹 투명·4번째 칸 영역 없음·칩 바꾸면 update·빈 상태 영역·끄면 호출 0). `tabs_smoke` 53 · `cong_card` 11 · `route_row` 11 · `transfer_row` 7 · `journey_e2e` 27 통과.
- 추가 수정: ① `tick()` 에서 호스트가 사라지면(`!w`, 예: 맛집 목록이 다시 그려져 칸이 없어짐) 보이던 네이티브 뷰를 `hideNative()` 로 내린다(예전엔 그대로 남을 수 있었다). ② 시험 교훈 — 가짜 플러그인 `show` 는 `autoReady`(30ms 뒤 `ready` 전송)로 진짜처럼 만들 것(안 보내면 8초 감시가 '첫 그림이 안 나왔다'로 끈다). ③ 영역이 먼저 켜졌을 수 있으니 `clear()` 직후 같은 영역의 `show` 를 기다리지 말 것(같은 글자면 update 도 안 간다). ④ 타임라인 hide 순서 시험은 `id==='tl'` 인 hide 만 본다(다른 영역 hide 가 덮어써 부하 때 흔들림). 부하(병렬 6회) 6/6 통과 확인.
- 다음 후보(위험 작은 순): 쇼핑 탭(상품 이미지가 섞여 칸 단위로만 가능) → 설정 → 커뮤니티 → 하단 탭 막대(맨 마지막).

## 2026-10-18 (밤 3) 네이티브 이전 6번째 화면 — 쇼핑 탭 (`www/index.html` 영역 틀 + `test/htl_native_js.ui.test.js`)
**원칙(YJ 재확인)**: 웹 기능은 그대로 이식(눌림·열기는 투명하게 제자리에 남은 웹 요소가 받는다) · 렉 없이 · 목표는 100% 네이티브 · **계산은 엔진, 앱은 그림만** — 이 화면 이전도 DOM 이 이미 정한 값(글자·색·자리)을 읽어 그리기만 한다(새 계산 없음). 설정 '네이티브 경로 화면'이 꺼져 있으면 예전과 똑같다. 자바 변경 없음.
- 영역: `sh:note`(대가성 안내 상자) · `sh:k0~k9`(카테고리 칩, 가로 스크롤이라 칩마다) · `sh:foot`(하단 안내 문구) · `sh:p0~p13`(상품 칸의 **이름+최저가 줄** — 지금 스크롤 영역에 걸친 앞 14개를 문서 순서로 배정, `shopRows()` 가 0.12초 안엔 다시 안 잰다). 상품 사진은 그림이라 웹이 그대로 그린다(사진 칸은 투명 처리 안 함), 검색 입력줄(입력칸)·새로고침 단추(아이콘)도 웹.
- 스크롤: 움직이는 동안은 웹이 그리고(영역이 '움직임'으로 판단), 멈추면 그 자리의 줄을 다시 읽어 네이티브가 그린다. 줄이 다른 상품으로 바뀌어도 이전 줄에 `htl-nat-op`(투명)이 남지 않게 줄 영역만 `webIs/webSet` 을 덮어 썼다(남으면 글자가 사라져 보인다) — 시험이 확인.
- `paintOf` 일반 개선: `-webkit-line-clamp`(상품명 2줄)는 넘친 줄의 글자를 마지막 줄에 이어 붙이고 그 줄을 요소 오른쪽 끝에서 잘라 네이티브가 '…'로 줄이게 한다(예전엔 넘친 줄까지 다 그렸을 것).
- 시험: `htl_native_js.ui.test.js` 33개(쇼핑 1개 추가: 안내·칩·이름줄·2줄 제한·14개 상한·사진 칸 비투명·스크롤 후 줄 교체·지나간 줄 투명 해제·칩 다시 그리기·끄면 호출 0). 스크롤 4초 연속(100개 상품)에서 프레임 최대 간격이 켬/끔 같음(17ms).
- 한계(정직): 사진이 없는 칸(이모지)만 시험했다. 실기기에서 ① 멈춘 뒤 웹→네이티브 전환 때 글꼴 두께·줄 간격 차이 ② 이름이 길 때 '…' 위치가 웹과 같은지 ③ 칸 눌림 효과 확인 필요. 점검: 배포 엔진 루트 `version` = `route-v2-2026-10-18s40` 확인됨(YJ 배포 반영).
- **스크롤 부드러움(YJ: '120Hz 느낌으로 매우 부드럽게')**: 스크롤 자체는 웹뷰(컴포지터)가 하고 네이티브는 멈춘 뒤에만 그리므로 스크롤은 웹 그대로다. 우리 JS 가 스크롤 중 하는 일을 줄였다 — ① 움직이는 영역은 덮임 검사(`elementFromPoint` 최대 15번)를 건너뜀 ② 어디선가 스크롤 중(0.5초 안)이면 가만히 있는 영역의 재검사도 미룸 ③ 스크롤 이벤트는 프레임당 한 번 모아, 스크롤한 요소 '안'의 영역만 깨움(이미 프레임마다 보는 중이면 다시 깨우지 않고, 안 보이는 탭 영역은 깨우지 않음). 쇼핑 100개 상품 1.5초 스크롤: `elementFromPoint` 654번 → 6번(시험 '부드러운 스크롤', 40번 이하). **실기기 120Hz 체감은 미확인** — 남은 위험: 스크롤 시작 순간 영역 십수 개의 `hide` 호출이 한꺼번에 나가는 것(다음에 한 번에 묶는 호출 `hideAll` 고려), 네이티브 `hide` 가 도는 1~3프레임 동안 글자가 잠깐 안 따라오는 것.
- 다음 후보: 설정 → 커뮤니티 → 하단 탭 막대(맨 마지막). *(설정은 아래 7번째로 진행됨)*

## 2026-10-18 (밤 4) 네이티브 이전 7번째 화면 — 설정 탭 (`www/index.html` + `test/htl_native_js.ui.test.js`)
**원칙(YJ 재확인)**: 계산은 엔진, 앱은 그림만 — 이 화면도 DOM 이 이미 정한 글자·색·자리를 읽어 그리기만 한다. 웹 기능은 그대로(입력·스위치·눌림은 투명하게 제자리에 남은 웹 요소가 받는다). 설정 '네이티브 경로 화면'이 꺼져 있으면 예전과 똑같다. 자바 변경 없음.
- 영역 `ss:b0~b23`: 설정 탭(`#settingsTabView`)의 **글자 블록**을 화면에 보이는 앞 24개까지. 블록 = 입력칸·그림·SVG 가 없고 글자가 있는 가장 큰 요소(카드가 글자·단추뿐이면 카드째; 입력칸이 든 카드는 안으로 들어가 제목·설명·단추만). 입력칸·스위치·아이디 입력·테마 고르기 등은 웹이 그대로 그린다. `display:none` 카드는 블록이 아니다. 투명도가 걸린 블록(조상 포함)은 읽지 않는다(웹이 그린다). 블록 목록은 `ssBuild()`(변화 관찰자가 '다시 만들 것'만 표시, 0.3초 이상 간격), 보이는 것만 `ssVisible()`(0.12초 메모).
- **칸 고정 배정(`stableSlots`)**: 영역 번호 ↔ 요소를 '보이는 동안은 같은 칸'으로 고정한다(쇼핑 줄도 같이 적용). 목록 번호로 배정하면 앞쪽 블록이 늘고 줄 때마다 모든 영역의 칸이 밀려 전부 새로 읽혀 깜박인다.
- **영역이 가리키는 요소가 바뀌면 예전 내용을 버린다**(`tick` 의 `hostEl` 비교: `H.cur=null` → 웹이 그리다 새로 읽은 뒤 네이티브). 예전엔 칸이 바뀐 뒤 최대 0.6초 동안 이전 글자가 새 칸 위에 그려질 수 있었다(쇼핑 줄에서 발견). 스크롤 중(마지막 스크롤 이벤트 0.1초 안)엔 글자 읽기(`refresh`)도 미룬다(120Hz).
- **되먹임 깜박임 2건 수정**: ① `syncCard()` 가 같은 상태 글자를 계속 다시 써서(`textContent=`) 변화 관찰자가 깨어났다 → 같으면 안 쓴다. ② 블록 투명도 검사가 **우리가 건 `htl-nat-op`(웹을 가리는 opacity:0)** 를 '투명한 블록'으로 읽어 그릴 때마다 꺼졌다 켜졌다 했다 → 우리가 건 것은 셈하지 않는다. 시험('가만히 두면 3초 동안 hide/show/update 0')이 잡는다. **교훈: 영역 읽기에서 `htl-nat-op` 효과를 계산에 넣지 말 것 · 영역을 깨우는 관찰자가 영역이 만든 변화(상태 글자·클래스)에 다시 깨어나지 않게 할 것.**
- 설정 탭 열 때 `showSettingsTab` 끝에서 `_htlNat.kick()` 을 부른다(꺼져 있으면 아무 일 없음).
- 시험: `htl_native_js.ui.test.js` 35개(설정 1개 추가: 글자·단추 그리기·입력칸 비투명·입력은 웹이 받음·가만히 두면 깜박임 0·스크롤 뒤 새 블록·이전 글자 잔상 0·화면 밖 투명 0·투명도 걸리면 웹·끄면 호출 0). 부하 6/6 통과.
- 한계(정직): 스위치(입력칸이 든 라벨)와 입력칸은 웹이 그린다(눈에 보이는 글자는 네이티브·스위치는 웹이라 섞여 보임). 카드의 배경·테두리는 입력칸이 든 카드에선 웹이 그린다(글자 블록만 네이티브). 실기기 확인 필요: 글꼴 두께·줄 간격 차이, 설정 스크롤 감촉, 테마 바꿀 때 색 따라가는지.

## 2026-10-18 (밤 5) 서버 구동 네이티브 화면 1호 — 쇼핑 탭 (엔진 s41 `/screen/shop` + `native/Screen*.java` + 앱 접착 `_scrShop`)
**YJ 최종 목표: "웹뷰를 100% 네이티브로".** 선택한 방식 = **엔진이 화면 구성까지 내려주는 방식(server-driven UI)**. 반영한 보완 3가지(YJ가 Gemini 의견을 첨부): ① **로컬 캐시** — 플러그인이 받아들인 마지막 정상 JSON 을 카테고리별로 저장(`gdm_scr_c:<카테고리>`)해 두고, 쇼핑 탭을 열면 네트워크를 기다리지 않고 곧바로 그린다(5분 넘은 저장본이면 뒤에서 새로 받아 제자리 갱신, 스크롤 유지). ② **폴백** — 엔진 JSON 이 틀린 모양이면 그리지 않는다: 저장본이 있으면 그걸 계속 쓰고(설정 카드에 표시), 없으면 예전 웹 쇼핑 화면. 저장본이 틀리면(앱 규격이 바뀐 경우) 버리고 새로 받는다. ③ **단계적 전환** — 쇼핑 → 설정 → 맛집 → 커뮤니티 → 하단 탭 막대 순, 화면마다 설정 스위치(기본 꺼짐)로 되돌릴 수 있고 앱 스토어 심사 없이 엔진 배포만으로 화면 구성이 바뀐다.

**역할(절대규칙: 계산은 엔진, 앱은 그림만)**
- **엔진 `GET /screen/shop?cat=&lat=&lng=[&now=&tz=]`** (route-v2 워커에 내장, 원본 `engine/shop.js` + `engine/shop-worker.js`, 내장 도구 `node tools/engine/embed-shop.js [--version …]`, `ENGINE_VERSION` = `route-v2-2026-10-18s41`). 앱 `_shopPick`(시드·mulberry32·계절·날씨·시간대·요일 점수·카테고리 편중 방지) **전부를 엔진으로 옮겼다.** 상품은 쇼핑 서버(`gildongmu-shop` `/shop`)에서 60초 메모리로(서버가 죽으면 마지막 것, 없으면 503), 계절 규칙은 `gildongmu-food /app-config?k=shop` 10분, 날씨는 장면 엔진과 같은 `sceneWeather(lat,lng)`(subway-api `/weather`) — 앱은 위치만 보낸다(GPS 없으면 마지막 날씨 격자). 응답은 화면 JSON: 칩 줄(`chips`) · 카드 격자(`grid` 2열) · 문구(`text`) · 단추(`button`) · 간격(`spacer`), 행동 `act` = `cat`/`open`/`refresh`. 색은 역할 이름(`text/sub/gold/orange/card…`)만 쓰고 실제 색은 앱 테마에서 온다.
- **네이티브 `ScreenCore`(순수 자바)**: 작은 JSON 파서(깊이 24·크기 3MB·노드 6000 한도) + **검증**(규격 `v:1`, 알려진 노드의 필드 모양·범위·http(s) 주소·모르는 행동 거절; 모르는 노드 종류는 건너뛰어 앞으로 늘려도 옛 앱이 안 깨짐; 이상한 그림 주소는 그림만 뺌) + 배치(줄바꿈·2줄 말줄임·카드 높이 = 같은 줄 최대·본문 높이) + 보이는 조각 이진 탐색 + 눌림 찾기. `ScreenView`(안드로이드): 캔버스로 그리기, 자체 스크롤(`OverScroller` 관성·`VelocityTracker`·화면 박자 `postInvalidateOnAnimation`), 그릴 때 새 객체 없음, 그림은 백그라운드 3스레드로 받아 LruCache + 파일 캐시(40MB 상한). `ScreenNativePlugin`(`ScreenNative`): `show/update/setRect/hide/destroy/status` + 이벤트 `ready/error/action`; JSON 이 검증을 못 넘으면 `invalid` 오류.
- **앱 접착 `_scrShop`**(`www/index.html`, 쇼핑 섹션 끝): 엔진 JSON **글을 한 글자도 안 고치고** 플러그인에 넘기고 행동만 처리(칩 → 그 카테고리 요청/저장본, 상품 → 기존 `openExternalApp`, 새로고침 → 강제 새로 받기 + 기존 토스트). 덮는 범위 = **카테고리 칩 줄부터 탭 맨 아래**(안내 상자와 쿠팡 검색 입력줄은 웹 — 입력칸은 아직 네이티브가 아님). 탭 전환·키보드로 사각형이 연달아 바뀌는 동안·팝업이 덮는 동안은 숨겨 웹이 이어받는다. 안전장치: show 거절·`error`(예외)·첫 그림 8초 지연·상태 3번 이상 → 즉시 웹, 연속 2번이면 다음 실행부터 웹. 웹 쇼핑(`renderShop`)은 늘 뒤에서 그려져 있다. 네이티브가 쇼핑을 맡는 동안 예전 `sh:*` 영역은 쉰다(`shOwned()`). 다른 카테고리는 한가할 때 미리 받아 저장 → 칩을 누르면 곧바로 바뀐다. **설정 카드 '네이티브 쇼핑 화면'(기본 꺼짐)**, 안드로이드 앱에서만 보임.
- **버그 발견·수정**: 앱 `_shopScore` 의 테마 글자가 `'캔핑나들이'`(캔) 로 오타라 캠핑 테마의 주말 +18·비 -60/-25 점수가 **한 번도 적용되지 않았다**(상품 데이터는 '캠핑나들이'). 앱·엔진 모두 '캠핑나들이'로 맞췄다 → 주말엔 캠핑 상품이, 비 오는 날엔 덜 올라온다(의도된 동작).

**시험(전부 통과)**: `shop_engine.test.js` 264(앱 `_shopPick` 원본 코드를 vm 으로 돌려 **엔진과 같은 입력 60가지(날짜·시각·날씨·운영설정)에서 추천 100선·카테고리 순서가 같음**, 화면 JSON 모양, 위험한 링크 제외, 워커 끝에서 끝까지(가짜 상품서버·날씨) 6개, 워커 내장 사본 = `engine/shop.js`) · `screen_native.test.js`(JVM 자체 점검 69개 — 파서 거절·검증·배치·눌림·1000장 배치 14ms·범위 찾기 10만 번 17ms; 안드로이드 계층 컴파일은 CI) · `screen_native_js.ui.test.js` 23(꺼짐=호출 0 · JSON 글 그대로 전달 · 사각형 · 칩/열기/새로고침 · 저장본 즉시 · 네트워크 끊김 · 틀린 JSON 3가지 · 덮임/탭 이동/움직임 · 8초 지연 · 스위치). 이웃: `htl_native_js` 35 · `tabs_smoke` 53 · `day_preset_shop_wx` · `shop_version` · `cong_scene` 20 · `journey_e2e` 27 · `cong_card` 11 · `transfer_row` 7 · `route_row` 11(부하에서 1회 흔들림, 단독 통과) · `scene_native_js` · `loading_chars` 45 · `latent_refs` · `keyboard_pan` 통과.

**YJ가 해야 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s41) 전체를 붙여 넣고 Deploy. 확인: 루트 `version` = `route-v2-2026-10-18s41`, `…/screen/shop?cat=추천` 이 `ok:true` JSON. 그 뒤 APK 를 받아 설정 → '네이티브 쇼핑 화면' 켜기. (새 워커는 필요 없다.)
**실기기 미검증(정직)**: 안드로이드 계층(`ScreenView`·플러그인)은 로컬에 `android.jar` 가 없어 문법만 확인, 실제 컴파일은 CI. ① 스크롤 120Hz 체감·관성 ② 글꼴 폭 차이로 말줄임 위치 ③ 그림 로딩 속도·깜박임 ④ 웹→네이티브 전환 시 겹침(칩 줄 위쪽 간격 4px 가정) ⑤ 키보드 올라올 때(검색줄 입력) 숨김/복귀 ⑥ 다크/파스텔 색. 엔진의 `rain` 값이 앱 날씨(`_wxMem`)와 같은 필드인지는 같은 `/weather` 응답이라 가정(실제 값은 라이브에서 확인).
**다음**: 쇼핑 검색 입력줄(네이티브 EditText) → 설정 → 맛집 → 커뮤니티 → 하단 탭 막대 순으로 같은 틀(`ScreenCore` 노드 종류 추가 + 엔진 화면 JSON)로 옮긴다. 노드가 늘 때는 `ScreenJvmTest` 와 `screen_native_js` 에 검증/폴백 시험을 같이 넣을 것(규격 변경은 `v` 를 올리고 옛 `v` 는 앱이 거절 → 저장본/웹으로 폴백).

## 2026-10-18 (밤 6) 서버 구동 네이티브 쇼핑 — 안내 상자·쿠팡 검색줄까지 (엔진 s42, `ScreenCore` 노드 `box`·`search`)
**목표**: 쇼핑 탭에서 웹으로 남아 있던 맨 위 두 조각(대가성 안내 상자, 쿠팡 검색 입력줄)을 네이티브로. 이제 네이티브가 **탭 맨 위부터** 덮는다. 계산은 엔진·앱은 그림 원칙 그대로.
- **엔진 `/screen/shop?cap=2`**: 앱이 `cap=2`(= 상자·검색줄을 그릴 수 있다)를 보내면 `head` 가 `[box, search, chips]` 이고 `cover:'tab'`. 안 보내면(옛 앱) 예전 모양 그대로 `[chips]`. → **엔진을 먼저 배포해도, APK 를 먼저 받아도 서로 안 깨진다**(옛 APK + 새 엔진 = 칩만 / 새 APK + 옛 엔진 = 예전처럼 칩 줄부터 덮고 안내·검색줄은 웹). 저장본이 옛 모양이면 새 응답이 올 때 사각형을 다시 재서 `setRect`.
  · 검색 주소 템플릿(`https://www.coupang.com/np/search?q={q}`)과 파트너스 추적 링크(`https://coupa.ng/coRT4D`, 검색어 없이 누르면 이 링크 → 수수료 인식)는 **엔진이 정한다**(`SHOP_SEARCH_TPL`/`SHOP_PARTNER_URL`). 웹은 앱을 여는 일(`_openCoupangQuery(q, tpl)` 의 AppLauncher/intent/웹 순서)만 한다. 웹의 옛 상수와 같은 값인지 `shop_engine.test.js` 가 대조.
  · 대가성 문구는 `shopRich` 로 글 + 굵은 구간(`hl`)을 엔진이 만든다(웹과 같은 두 곳이 굵게).
- **`ScreenCore`(검증·배치)**: `box{pad,ip,s,hl,size,lh,color,fill,line,r}` · `search{pad,max,hint,badge,accent,maxlen,act:{a:'search',tpl,empty}}` · `screen.cover`. 색은 역할 이름 또는 CSS 색(읽을 수 없으면 화면 전체 거절). `search` 행동은 tpl 에 `{q}` 가 있는 http(s) 와 http(s) empty 가 없으면 거절. 머리 조각은 `fixed`(상자·검색줄)와 칩(가로로 밈)으로 나뉘고 `chipsTop/chipsBot` 이 칩 줄 범위. 굵은 구간은 줄바꿈 뒤 줄별 조각(`segs/segBold`)으로 미리 쪼개 그릴 때 새 객체를 안 만든다(줄바꿈은 굵은 폭으로 재서 넘치지 않게). 모르는 노드는 건너뛴다 → 옛 앱이 새 JSON 을 받아도 칩만 그림.
- **`ScreenView`**: 상자·검색줄(알약·C 배지·돋보기 단추) 그리기. 검색 입력은 **진짜 `EditText`**(한글 조합·붙여넣기·키보드 검색 키는 안드로이드가 한다)를 검색줄 입력 자리에 올린다 — 뷰가 안 보이거나 잘리면(clip) 내리고, 목록을 밀기 시작하거나 칩을 누르면 키보드를 내린다. 검색 키/돋보기 단추 → 플러그인 `action {a:'search', v:검색어, url:tpl, empty}`. 머리는 칩 줄에서만 가로로 밀린다.
- **웹 접착(`_scrShop`)**: 요청에 `&cap=2`, 사각형 위쪽은 `cover==='tab'` 이면 탭 맨 위. 플러그인 `input` 이벤트(검색 입력 포커스)가 켜져 있는 동안은 **키보드가 올라와 웹뷰 크기가 연달아 바뀌어도 숨기지 않고 따라간다**(안 그러면 키보드가 켜지자마자 네이티브가 숨겨져 키보드가 닫힌다).
- **시험**: `ScreenJvmTest` 109(+40: 검증 거절 12종·머리 배치·검색줄 자리·굵은 구간 조각·고정/밀림 눌림·옛 앱 건너뜀) · `shop_engine` 277(+13: cap 유무·문구·검색 주소/링크 = 웹 값·워커 cap) · `screen_native_js` 29(+6 ⑧: cap=2 요청·옛 엔진·저장본 cover 전환·검색 행동 2종·입력 중 숨김 안 함) · `screen_native` 7(+1: EditText·검색 키·길이·포커스·잘림·키보드 내리기).
- **기기 미검증(정직)**: 안드로이드 계층(`EditText` 얹기·z순서·IME)은 로컬에 `android.jar` 가 없어 문법만 눈으로 점검, 실제 컴파일은 CI. 실기기에서 확인: ① 입력칸이 알약 안 제자리에 정확히 얹히는지(1px 어긋남·글자 높이) ② 키보드가 올라올 때 웹뷰가 줄어드는 방식(adjustResize/Pan)에서 네이티브 뷰·입력칸이 따라오는지, 입력 중 깜박임 ③ 검색 → 쿠팡 앱/웹 열림 ④ 다크/파스텔에서 입력 글자·힌트 색 ⑤ 안내 상자 줄바꿈 위치가 웹과 같은지(굵은 글자 폭으로 재서 웹보다 한 줄 더 나올 수 있음).
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s42) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-18s42`, `…/screen/shop?cap=2` 의 `head` 가 `box,search,chips`. 새 APK 에서 설정 '네이티브 쇼핑 화면'이 켜져 있으면 바로 적용.
- **다음**: 설정 탭(스위치·입력칸 노드 필요: `switch`, `field` 등) → 맛집 → 커뮤니티 → 하단 탭 막대. 노드를 늘 때는 지금처럼 `cap` 을 올려(3…) 옛 앱과 새 엔진이 서로 안 깨지게 할 것.


## 2026-10-18 (밤 7) 서버 구동 네이티브 화면 2호 — 설정 탭 (엔진 s43 `/screen/settings`, `ScreenCore` 노드 8종 추가, 앱 접착 `_scrSet`)
- **범위(YJ 선택: '사용자용 카드만 네이티브')**: 커뮤니티 아이디(입력칸·저장·삭제) · 알림 설정 3종 + 권한 거부 안내 · 갤럭시 절전(웹 카드 시트로) · 부드러운 노선도/캐릭터 장면/네이티브 경로 화면/쇼핑 화면/**설정 화면** 스위치 + 상태 문구 · 도착 오차 기록 · 테마 고르기 · 약관/오류 로그. 입력이 많거나 시험용인 카드(출퇴근 브리핑·캐릭터 시계 위젯·하차 5분 전 추천 시험·다른 앱 위에 표시·개발자 도구·갤럭시 절전)는 `›` 행으로 두고, 누르면 **기존 웹 카드를 그대로 '웹 카드 시트'로 옮겨** 연다(아이디·핸들러가 그대로 살고, 닫으면 제자리로 돌아감, 안드로이드 뒤로가기는 시트부터 닫음).
- **엔진**(`engine/settings.js` + `engine/settings-worker.js`, 내장 `node tools/engine/embed-shop.js --version route-v2-2026-10-18s43` — 이 도구가 이제 쇼핑·설정 두 블록을 내장): `GET /screen/settings?cap=3&f=<기기 사실 JSON>`. **앱은 사실만 보낸다**(아이디·알림 켜짐·권한 거부·테마·갤럭시·오류 개수·기능 스위치 `feat.{nm,sn,htl,scr,scrs}={h,on,f,w,b}`); 무엇을 어떤 순서·문구로 보일지(켜짐/꺼짐/문제/저장본 사용 문구 포함)는 전부 엔진이 정해 화면 JSON(`cover:'tab'`)으로 내린다. 사실이 이상해도(긴 아이디·엉뚱한 타입) 걸러서 기본값으로. 같은 입력 → 같은 출력, `rev` = 본문 해시. 새 화면 글에는 이모지를 쓰지 않는다. `cap` 3 미만이면 `{ok:false}` — 옛 앱은 이 경로를 아예 부르지 않는다.
- **`ScreenCore`(검증·배치) 새 노드**: `panel{kids}`(안에 panel/grid/chips/search 금지, 모르는 자식은 건너뜀) · `toggle{key,title,sub,on,big,top,onc}`(행동 `set`) · `navrow{title,sub,act,top}` · `select{title,sub,on,act:{a:'sel'},fill,line,onl,chk,ckf,prev[5]}` · `field{key,hint,value,maxlen,h}` · `box.tc`(글자색) · `button{fill,line,tc,bold,r}` 변형 · 색 역할 `border2`/`none`. 새 행동: `set{key}` · `call{v}` · `web{v}` · `sel{v}` (v/key 는 영문·숫자·`_.:-` 40자). 레이아웃은 `stack()` 재귀(패널 안 자식은 패널 안쪽 폭), 눌림은 `Layout.hits`(스위치는 스위치+8dp 만).
- **`ScreenView`**: 패널·스위치(켜짐 색 `onc`, 꺼짐 `border2`)·이동줄·고르기 카드(미리보기 5색+체크 원)·입력칸 그리기. **스위치는 누르면 화면이 바로 뒤집히고**(`pi.on = !pi.on`) 플러그인 `action {a:'set',key,on}` 으로 알린다 — 앱이 진짜 설정을 바꾼 뒤 엔진 새 화면이 오면 그걸로 덮어쓴다(못 바꿨으면 제자리로). **입력칸(`field`)은 평소엔 캔버스가 글자만 그리고, 눌렀을 때만 진짜 `EditText` 를 그 자리에 올린다**(편집 중엔 키보드로 웹뷰가 줄어도 칸이 보이게 자동 스크롤, 끝나면 글자를 `fields` 에 보관하고 입력칸을 뗀다). 모든 `action` 이벤트에 `fields`(키→글자)가 실린다. 플러그인에 `toast({text})` 추가(웹 toast 는 네이티브 뷰 밑에 가려지므로 기기 토스트로).
- **웹 접착(`_scrSet`, `www/index.html`)**: 기본 꺼짐 스위치(설정의 '네이티브 설정 화면' 카드 `scrsSetCard`, 키 `gdm_scrs_on/fail/why/c`). 사각형 = `#settingsTabView` 전체. 기기 사실 수집(`facts()`: 읽기만) → `fetch ?cap=3&f=` → 받은 글 그대로 `show/update`(id `settings`). 사실이 바뀌면(0.7초마다 읽음) 새로 받아 제자리 갱신(스크롤 유지). 저장본은 **기기 사실이 같을 때만** 곧바로 그리고 그 뒤 엔진 최신본으로 한 번 갱신. 행동은 **허용 목록만**: `set`(알림 3종·`rl`·`f.nm/sn/htl/scr/scrs` → 기존 setter), `call`(`saveId`: 입력칸 글자 `fields.cid` → `#commIdInput` → `_saveCommId`, `clearId`, `pol.privacy|location|opensource`, `errlog`), `sel`(`applyTheme`), `web`(시트). 약관·오류 로그·시트가 덮으면(`covered`) 네이티브를 숨기고 웹이 이어받는다. 실패는 쇼핑과 같은 규칙(8초 ready 지연·status 이상·플러그인 오류 → 웹, 연속 2번이면 다음 실행부터 웹). 네이티브 설정이 탭을 맡는 동안 밤 4 의 `ss:*` 글자 영역은 쉰다(`ssOwned`).
- **시험**: `ScreenJvmTest` 154 · `settings_engine` 61(모양·숨김 규칙·**서로 다른 사실 64가지로 만든 화면이 모두 앱 검증기(`ScreenCheck.java` → `ScreenCore.load`+배치)를 통과**·웹 문구 = 엔진 문구·워커 내장 사본·워커 끝에서 끝까지) · `screen_set_js.ui` 27(플러그인 없음/꺼짐=호출 0·사실 전송·사각형·스위치 set·아이디 저장/삭제/거절·토스트 복원·테마·시트 열기/닫기/뒤로가기·약관·덮임·입력 중 안 숨김·저장본 사실 일치·폴백) · `screen_native` 8(+설정 노드). CI 매트릭스에 `settings_engine`·`screen_set_js.ui` 추가.
- **기기 미검증(정직)**: 안드로이드 계층(`ScreenView`/`ScreenNativePlugin` 의 패널·스위치·입력칸 편집·토스트)은 로컬에 `android.jar` 가 없어 눈으로만 점검, 실제 컴파일은 CI. 실기기에서 확인: ① 스위치 눌림 감 + 켜짐/꺼짐 색(파스텔에서 `border2`) ② 입력칸을 눌렀을 때 키보드가 올라오며 칸이 가려지지 않는지·입력 글자 위치가 칸과 맞는지 ③ 아이디 저장 후 기기 토스트 ④ 웹 카드 시트(출퇴근 브리핑의 역 자동완성 목록·시간 고르기 팝업, 시계 위젯 슬라이더)가 시트 안에서 정상인지 ⑤ 약관 팝업이 네이티브 위로 뜨는지(네이티브가 숨겨지는지) ⑥ 긴 화면의 스크롤 부드러움.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s43) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-18s43`, `…/screen/settings?cap=3` 가 `ok:true`. 새 APK 의 설정 탭 안 '네이티브 설정 화면' 스위치를 켜면 적용(기본 꺼짐).
- **다음**: 맛집 → 커뮤니티 → 하단 탭 막대. 노드를 늘 때는 `cap` 을 올려(4…) 옛 앱과 새 엔진이 서로 안 깨지게 할 것.


## 2026-10-18 (밤 8) 서버 구동 네이티브 화면 3호 — 맛집 탭 (엔진 s44 `POST /screen/food`, `ScreenCore` 노드 3종 추가, 앱 접착 `_scrFood`) + 네이티브 글꼴 = 웹 Noto Sans KR
- **글꼴(YJ: '네이티브 글자가 너무 작아 — 기존 웹과 같은 크기로')**: 웹이 쓰는 Noto Sans KR 400/700 을 CI 가 받아 `assets/fonts/NotoSansKR-{Regular,Bold}.ttf` 로 넣고(가변 글꼴 인스턴스화 + 한글 부분집합, 단계 'Bundle Noto Sans KR') `ScreenView.face(bold)` 가 쓴다(없으면 기기 기본). 재기·그리기·입력칸·`HtlView` 모두 같은 글꼴. 크기 숫자 자체는 웹과 같다 — 그래도 작으면 크기를 따로 조정할 것(기기 미검증).
- **범위**: 맛집 탭 전체(머리줄 '도착역 맛집 ○○역 인근' + 새로고침, 칩 6개, 순위·별점 카드, 공공데이터 구분선·카드, 안내/빈 상태 문구). 가게를 누르면 **기존 웹 지도(`_foodShowMap`: 도보 길찾기·네이버/카카오 앱 열기)를 '시트'에 띄운다**(뒤로가기는 시트부터). 가게 목록을 받아 오는 일(내장 STN_FOOD · 맛집 서버 · 공공데이터 API)은 예전 그대로 웹이 한다.
- **엔진**(`engine/food.js` + `engine/food-worker.js`, 내장 `node tools/engine/embed-shop.js --version route-v2-2026-10-18s44` — 쇼핑·설정·맛집 세 블록): `POST /screen/food` (본문 JSON 글, `Content-Type: text/plain` 으로 보내 사전 요청 회피) `{cap:4, f:{stn,st,flt,fail}, c:[[이름,업종,주소,거리]…], p:[…]}`. **업종 분류(`foodKind`, 웹 `_foodKind` 와 표본 대조)·칩 거르기·위쪽과 중복인 공공데이터 제거·순위·별점·거리 글·주소 끝 두 마디·'길찾기 · 지도 →'·빈/로딩/실패 문구·화면 구성은 전부 엔진**. 눌린 가게 번호(`fm.c.<n>`/`fm.p.<n>`) = 앱이 보낸 배열의 원래 위치. 위·아래 각각 150곳, 입력은 위 400 / 아래 1500 까지, 본문 600KB 한도.
- **`ScreenCore` 새 노드(cap 4)**: `bar{title,sub,btn,act}`(머리줄: 제목 + 같은 줄 금색 작은 글(좁으면 아래 줄) + 오른쪽 알약 단추, 단추만 눌림) · `place{rank,pub,name,sub,stars,badge,dist,go,act}`(장소 카드 — 웹 `.food-card` 치수) · `divider` · `chips.onc/onfg`(켜진 칩 바탕·글자색; 없으면 예전 주황 → 쇼핑 그대로, 지정하면 꺼진 칩도 카드색 바탕). 이모지 대신 ★ 글자.
- **웹 접착(`_scrFood`, `www/index.html`)**: 기본 꺼짐 스위치(설정 '네이티브 맛집 화면' 카드 `scrfSetCard`, 키 `gdm_scrf_on/fail/why/c`; 설정 엔진 `SETTINGS_FEATS` 에 `scrf` 추가). 사각형 = `#tab-food` 전체. 웹은 지금 상태를 사실로만 적는다(`_foodUi(stn, st)`: idle/locating/noperm/loading/none/ready) → 가게 목록이 바뀔 때(`_renderFoodList` 시작에서 `changed()`) 80ms 모아 한 번 요청 → 받은 글 그대로 `show/update`(id `food`). 같은 요청(칩을 오감)은 이번 실행의 기억에서 네트워크 없이, 같은 요청의 저장본은 처음 열 때 바로. 탭을 막 열어 아직 '경로 없음'이면 450ms 기다려 안내 문구가 깜빡이지 않게. 시트·팝업이 덮는 동안은 네이티브 숨김(그 사이 바뀐 목록은 쌓았다가 올림). 하차 추천의 '맛집 보기'(`_arrOpenPlace`)는 `openNamed` 로 받아 둔 목록에서 이름으로 찾아 같은 시트를 연다. 켜진 동안 예전 `fd:*` 영역은 쉰다(`fdOwned`). 웹 목록은 늘 뒤에서 그려진다(폴백).
- **시험**: `ScreenJvmTest` 184(+30: 맛집 노드 검증 거절·머리줄/카드/구분선 치수·눌림·긴 이름·300장 시간) · `food_engine` 91(분류 = 웹 `_foodKind`·상태별 문구·거르기/중복/번호/별점/한도·**상태 6×칩 6×실패 2×자료 3 + 큰 목록이 모두 앱 검증기 통과**·워커 내장 사본·워커 POST 끝에서 끝까지) · `screen_food_js.ui` 27(플러그인 없음/꺼짐=호출 0·요청 모양·그대로 show·칩/새로고침/데이터 변화·연속 변화 1회 요청·가게→시트→뒤로가기·덮임·저장본/틀린 응답/엔진 다운/오류 폴백) · `screen_native` 10. CI 매트릭스에 `food_engine`·`screen_food_js.ui` 추가.
- **기기 미검증(정직)**: 안드로이드 계층(`drawBar`/`drawPlace`/칩 색)은 로컬에 `android.jar` 가 없어 눈으로만 점검, 실제 컴파일은 CI. 실기기에서 확인: ① 새 글꼴이 웹과 같은 크기·굵기로 보이는지(설정·맛집·타임라인) ② 머리줄 제목/작은 글 밑선·알약 단추 모양, 카드 줄 간격·★ 글자 폭 ③ 칩을 누른 뒤 새 목록이 올 때까지(네트워크 왕복, 같은 칩 재선택은 즉시) 체감 지연 — 길면 칩 누름 즉시 표시를 앱 쪽에 넣거나 목록 요청 크기를 줄일 것(요청은 가게 최대 1100곳 ≈ 수십~200KB) ④ 가게 → 지도 시트 → 뒤로 → 네이티브 복귀 때 스크롤 위치 ⑤ 스크롤 부드러움(카드 150~300장).
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s44) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-18s44`. 새 APK 의 설정 탭 안 '네이티브 맛집 화면' 스위치를 켜면 적용(기본 꺼짐; s44 가 배포돼야 켜진다 — 안 되면 알아서 웹 맛집 화면으로 돌아간다).
- **다음**: 커뮤니티(실시간소통·게시판·뉴스) → 하단 탭 막대. 설정에 남은 웹 카드(출퇴근·위젯·시험·오버레이·개발자)도 나중에 노드로.

## 2026-10-18 (밤 9) 서버 구동 네이티브 화면 4호 — 커뮤니티 > 뉴스 (엔진 s45 `POST /screen/news`, `ScreenCore` 노드 1종 추가, 앱 접착 `_scrNews`)
- **YJ 지시 재확인**: "모든 계산은 엔진이, 앱이 그림을 그린다는 규칙 유지". 그래서 웹 `index.html` 에 있던 **뉴스 분류 규칙(`_NEWS_RULES`)·잡음/묶음 기사 거르기·제목+링크 중복 정리·HTML 글자 코드 풀기·'전체'에서 분류를 돌아가며 뽑기(200)·3일 컷·'N분 전' 문구·상세 팝업의 요약 정리(`_newsCleanDesc`)·언론사 이름(`_newsSourceLabel`)·안내 글·화면 구성은 전부 엔진**(`engine/news.js` 가 웹 코드를 글자 그대로 옮긴 것 + 새 부분; `news_engine.test.js` 가 웹 함수와 같은 결과인지 표본 대조). 앱 접착 코드는 분류·시간·요약·언론사 계산을 하지 않는다(시험이 접착 구간에 그런 함수 이름이 없는지 검사).
- **범위**: 커뮤니티 칩 줄(실시간소통·게시판·뉴스·설정)은 **웹 그대로**, 그 아래 뉴스 칩 8개(전체·증시·경제·사회·정치·연예·스포츠·IT) + 기사 목록(최대 300줄, '전체' 200)을 네이티브로. 기사를 받아 오는 일(서버 `/news/all`·`/newsfeed`·저장본·`_newsMerge`)은 예전 그대로 웹. 기사를 누르면 **엔진이 준 상세 문구**(분류 딱지·제목·'N분 전 · 언론사'·정리된 요약 또는 안내·출처 안내·'○○ 원문 보기 ›')로 웹 팝업(`#newsDetailOv`)을 띄우고 원문은 인앱 브라우저(`_newsOpenInApp`). 엔진 상세 응답이 없으면 예전 `_openNewsDetail`. 뒤로가기는 팝업부터.
- **엔진**(`engine/news.js` + `engine/news-worker.js`, 내장 `node tools/engine/embed-shop.js --version route-v2-2026-10-18s45` — 쇼핑·설정·맛집·뉴스 네 블록): 목록 `POST /screen/news` `{cap:5, f:{cat}, n:[[제목,링크,언론사,시각ms,서버분류,요약]…]}` → 화면 JSON(`screen:'news'`, head=칩 1줄, body=`news{title,sub,act:{a:'call',v:'nw.<번호>'}}` 줄들 + 간격, 번호 = 앱이 보낸 배열의 원래 위치). 상세 `{cap:5, d:기사}` → `{detail:{cat,title,meta,desc,empty,src,notice,btn,close,open}}`. 시각은 **엔진 시계**(Date.now) — 요청에는 5분 단위 구간을 해시에 넣어 같은 목록도 5분이 지나면 새로 받는다('N분 전'이 낡지 않게). 본문 한도 1.5M 글자, 기사 1200건·300줄 한도. 설정 엔진 `SETTINGS_FEATS` 에 `scrn` 추가.
- **`ScreenCore` 새 노드(cap 5)**: `news{pad,title,sub,act}` — 금색 막대(3) · 제목(14 굵게, 최대 4줄 …) · 작은 글(11) · 오른쪽 › · 아래 가는 선(웹 `.news-row` 치수: 위아래 13, 좌우 4, 간격 10). 칩은 기존 `chips`(onc 'gold', onfg #121214).
- **웹 접착(`_scrNews`, `www/index.html`)**: 기본 꺼짐 스위치(설정 '네이티브 뉴스 화면' 카드 `scrnSetCard`, 키 `gdm_scrn_on/fail/why/c`). 사각형 = 커뮤니티 칩 줄 아래 ~ 탭 맨 아래(`#filterRow` 하단 기준). `_commFilter==='뉴스'` + `#commScrollView` 보임일 때만 올라오고, 게시판/실시간소통/설정/다른 탭으로 가면 숨김(`filterCat`·`showChatTab`·`showSettingsTab`·`switchTab` 끝에서 `kick()`). 네이티브가 맡는 동안 웹 뉴스 줄은 비우고(`webClear`) `_renderNewsTab` 은 아무것도 안 만든다(`owns()` → `changed()` 만) — 실패/끄기 시 `webBack()` 으로 곧바로 다시 만든다. 기사가 바뀔 때(`_newsMerge` 끝) 80ms 모아 한 번 요청. 같은 요청은 기억에서, 같은 칩의 저장본은 처음 열 때 바로(**저장본 화면은 줄이 눌리지 않는다** — 새 응답이 오면 눌림; 저장본에는 어느 기사인지 풀 스냅샷이 없어서). 막 열었는데 기사가 아직 없으면 450ms 기다림(깜빡 '불러오는 중' 방지).
- **한계**: 네이티브 위에서는 **좌우 스와이프로 탭/카테고리 넘기기가 안 된다**(칩을 누른다). 기사 요청이 최대 1200건(≈ 수백 KB; 보통 ~300KB)이라 칩을 처음 누를 때는 네트워크 왕복이 든다(같은 칩 재선택은 기억에서 즉시) — 길면 칩 누름 즉시 표시나 요청 줄이기(서버가 기사를 들고 있게 해서 칩 이름만 보내기) 필요.
- **시험**: `ScreenJvmTest` 197(+13: 뉴스 노드 검증·치수·4줄 …·눌림·300줄 시간) · `news_engine` 111(웹 함수 대조 — 분류 504건·잡음·디코드·요약·언론사·'N분 전' / 거르기·중복·3일 컷·골고루·번호·상세 문구 / **칩 8×자료 3 화면이 모두 앱 검증기 통과**·워커 내장 사본·이름 충돌 없음·워커 POST 끝에서 끝까지) · `screen_news_js.ui` 24(플러그인 없음/꺼짐=호출 0·요청 모양·그대로 show·사각형·웹 줄 비움·칩/기사/상세 팝업/원문 열기/뒤로가기·연속 변화 1회 요청·탭/칩 전환 숨김·덮임·저장본(눌림 없음→갱신 후 눌림)·틀린 응답/엔진 다운/오류 폴백·상세 폴백) · `screen_native` 11. CI 매트릭스에 `news_engine`·`screen_news_js.ui` 추가.
- **기기 미검증(정직)**: 안드로이드 계층(`drawNews`)은 로컬에 `android.jar` 가 없어 눈으로만 점검, 실제 컴파일은 CI. 실기기에서 확인: ① 뉴스 줄 제목 줄바꿈·막대·› 모양이 웹과 같은지 ② 칩 줄이 웹 칩 줄 바로 밑에 붙는지(사각형 위쪽 경계) ③ 칩 첫 클릭 지연 ④ 스와이프 불가가 거슬리는지 ⑤ 기사 → 팝업 → 원문 브라우저 → 돌아오면 네이티브 복귀 ⑥ 300줄 스크롤.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s45) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-18s45`. 새 APK 의 설정 탭 '네이티브 뉴스 화면' 스위치를 켜면 적용(기본 꺼짐; s45 배포 전이면 알아서 웹 뉴스로 돌아간다).
- **다음**: 커뮤니티 게시판(글 목록·펼침·댓글·공감·글쓰기) → 실시간소통(채팅 방·입력) → 하단 탭 막대. 뉴스 칩 줄 스와이프는 필요하면 네이티브 제스처로.

## 2026-10-18 (밤 10) 서버 구동 네이티브 화면 5·6·7호 — 커뮤니티 > 게시판 · 실시간소통 + 하단 탭 막대 (엔진 s46 `POST /screen/board|chat|tabs`, `ScreenCore` 노드 6종·`foot`·`anchor` 추가, 앱 접착 공용 틀 `_scrKit`)
- **YJ 지시**: "1,2,3 한번에 실행해" + "최종목표는 웹으로 구동되는 것은 하나도 없는거야" + "모든 계산은 엔진이, 앱이 그림을 그린다". 세 화면을 한 번에 했고 각각 설정 스위치(기본 꺼짐)·cap 6.
- **엔진**(`engine/board.js`·`chat.js`·`tabs.js` + `*-worker.js`, 내장 `node tools/engine/embed-shop.js --version route-v2-2026-10-18s46` — 이제 7블록): 
  · 게시판 `POST /screen/board` `{cap:6, f:{n,st,arm,rx,rep}, p:[[번호,분류,제목,본문,글쓴이,시각,조회,좋아요,ㅋㅋ,ㅠㅠ,서버댓글수,표시비트(1내글·2이용자·4전송대기·8서버·16뉴스),링크,댓글들]…]}` → 뉴스 글·신고한 글 빼기(웹 `_isNewsPost` 와 같은 판정)·최신순·제목 끝 지역 괄호 지우기·분류 딱지 색(웹 CAT_COLOR)·메타 줄('전송 대기 · N분 전 · 조회 · 댓글'; `_timeAgo` 와 같다)·반응/삭제/신고 단추 글('삭제 확인'/'신고 확인' 두 번 누르기 상태는 앱이 `arm` 으로 보낸다)·댓글/답글 줄·'더 보기 · 남은 글 N개'를 정해 `post{kids}` 노드로 내려준다. 행동 `bd.lk|lo|sd|dl|rp|cm.<번호>`·`bd.more`·`bd.write`, `info.ids/idx`(글 id ↔ 보낸 배열 번호).
  · 실시간소통 `POST /screen/chat` `{cap:6, f:{sel,mine,lc,st,tzo,me,hid}, d:{g,r,off,offOk,offAt,al}}` → 칩 순서(전체→내 노선→나머지; 웹 `_chatItems`)·노선 색·공식 공지/지연 제보 배너 문구(웹 `_offText`/`_lrRenderOfficial`/`_lrRenderAlert` 를 이모지 없이)·말풍선(전체 방은 `(노선)` 접두, 노선 방은 지연/혼잡 딱지·남의 글 신고)·시각 HH:MM(기기 시간대 `tzo`)·빈/불러오는/실패 문구·아래 고정 입력줄을 정한다. `anchor:'bottom'`. 행동 `ch.send`·`ch.x.<번호>`·칩 `cat`.
  · 탭 막대 `POST /screen/tabs` `{cap:6, f:{tab,badge}}` → 5칸(커뮤니티·노선도·홈·쇼핑센터·맛집; 아이콘 경로는 웹 `.bnav` SVG 와 글자 그대로 — 시험이 대조) · 행동 `tab.<이름>`.
  · 설정 엔진 `SETTINGS_FEATS` 에 `scrb`·`scrc`·`scrt` 추가(설정 화면 스위치).
- **`ScreenCore`/`ScreenView` 새 기능(cap 6)**: 노드 `post`(펼침 카드 — 머리만 보이다 누르면 그 자리에서 아코디언으로 펼침, 한 번에 하나, 스크롤 고정; `tog` 행동은 앱이 바로 처리하고 `onSet` 으로 알림)·`cmt`(댓글, `ind` 답글)·`btnrow`(작은 단추 줄, 좁으면 `right` 단추가 둘째 줄로)·`inbar`(입력칸+단추; 키보드 보내기도 단추)·`msg`(말풍선 — 내 글 오른쪽)·`tabbar`(아이콘 경로를 코어가 파싱: M L C Z 절대 좌표 + 호는 곡선으로) + 칩 항목 색 `c` + 팔레트 `card2`·`nav` + 화면 `foot`(맨 아래 고정 줄 — 키보드가 올라와도 입력줄이 위로 따라옴) + `anchor:'bottom'`(처음·맨 아래 80dp 안일 때 새 글이 오면 맨 아래로). 플러그인 `setField({id,key,value})`(보낸 뒤 입력칸 비우기).
- **웹 접착**(`www/index.html`, 공용 틀 `window._scrKit(cfg)` → `_scrBoard`·`_scrChat`·`_scrTabs`): 뉴스 접착과 같은 구조(캐시·기억·폴백·워치독·사각형 따라가기·덮임/움직임 숨김) + 입력 중(`input` 이벤트) 키보드로 웹뷰가 줄어도 숨기지 않기 + 원자료 바뀜 감시(`sig`). 글·대화를 받아 오는 일(서버 `/posts`·`/comments`·`/talks`·`/lroom` 6초 폴링)·보내는 일(`/post`·`/comment`·`/react`·`/report`·`/lreport`)·커뮤니티 아이디·욕설 검사는 **그대로 웹**(`dcAddComment(pid, 글자)`·`sendChatMsg(글자)`·`_lrSend(글자, 성공콜백)` 에 글자를 직접 받는 길을 추가했고 성공 여부를 돌려준다; 신고/삭제는 웹 `dcReport`/`dcDeleteMine` 를 껍데기 단추로 불러 같은 처리). 네이티브가 맡는 동안 웹 글 목록/말풍선은 만들지 않는다(`renderCommList`·`_renderChatTab`·`_lrAppend` 가 `owns()` 면 `changed()`/`feed()` 만) — 실패/끄기 시 `webBack()` 이 곧바로 다시 만든다. 반응은 이 기기에서 누르면 +1, 다시 누르면 취소(웹은 늘 +1 이었음 — 네이티브만 취소 가능). 탭 막대는 `.bnav`(position:fixed 라 `offsetParent` 대신 크기·보임으로 판단) 위에 덮이고 `tab.<이름>` → `switchTab`.
- **한계**: 아직 웹인 것 — 글쓰기 시트(`openWriteSheet`)·글 쓰기 후 팝업·삭제 실패 안내 일부·커뮤니티 칩 줄(실시간소통·게시판·뉴스·설정)·홈 탭·경로 입력/검색 등. 네이티브 위 좌우 스와이프로 칩 넘기기 불가. 데이터 계층(글/대화 받기·합치기·중복 거르기·6초 폴링)은 웹 JS 에 남아 있다(= 화면은 네이티브지만 WebView 가 살아 있어야 한다). 엔진 왕복이 필요한 눌림(반응·두 번 누르기·보내기 후 새 화면)은 ≈100~300ms 후 반영(체감 지연은 기기 확인 필요).
- **시험**: `ScreenJvmTest` 253 · `screen_native` 12 · `tabs_engine` 29 · `board_engine` 75 · `chat_engine` 74 (웹 함수 대조·거르기·두 번 누르기·배너 문구·tz·앱 검증기 통과·워커 내장 사본·이름 충돌 없음·워커 POST) · `screen_bct_js.ui` 19(플러그인 없음/꺼짐=호출 0·그대로 show·사각형·웹 목록 비움·펼침/반응/댓글/신고 2단계/더 보기/글쓰기·전체 방 보내기/방 칩/신고/방 보내기·탭 이동·폴백 3종·스위치 켜고 끄기). CI 매트릭스에 4개 추가.
- **기기 미검증(정직)**: 안드로이드 계층(`drawPostHead/drawCmt/drawRbtn/drawInbar/drawMsg/drawTab`·`foot`·`anchor`·아코디언 스크롤 보정·`setField`)은 로컬에 `android.jar` 가 없어 CI 컴파일로만 확인. 실기기에서 확인: ① 입력줄 터치 → 키보드 → 입력줄이 키보드 위로 올라오는지(채팅/댓글) ② 글 펼침/접힘 때 머리가 화면에서 안 튀는지 ③ 탭 막대가 웹 막대 자리에 정확히 겹치는지(키보드/`rs-up` 때 따라가는지) ④ 채팅 새 글이 맨 아래에 붙는지 ⑤ 반응·신고 눌림 지연 ⑥ 말풍선 폭/글꼴/아이콘 모양이 웹과 비슷한지 ⑦ 글 많을 때(300) 스크롤.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s46) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-18s46`. 새 APK 설정 탭의 '네이티브 게시판 화면'·'네이티브 실시간소통 화면'·'네이티브 탭 막대' 스위치를 켜면 적용(모두 기본 꺼짐; s46 배포 전이면 알아서 웹으로 돌아간다). 아직 켜지 않았다면 s45 뉴스 스위치도.
- **다음**: 설정에 남은 웹 카드(출퇴근 브리핑·캐릭터 시계 위젯·하차 추천 시험·다른 앱 위에 표시·개발자 도구·갤럭시 절전)·홈 탭(경로 입력/검색·경로 카드)·커뮤니티 칩 줄·글쓰기 시트/팝업을 노드로. 최종 목표(WebView 없이 100% 네이티브)를 위해서는 데이터 계층(글/대화 받기·합치기·폴링·아이디/욕설 검사)을 엔진/네이티브로 옮기는 단계가 따로 필요하다.

## 2026-10-19 엔진 s47: 짧은 버스 한 구간 → 버스 환승이면 걷기로 (YJ 스크린샷: 검단대성베르힐 → 용두)
- **증상**: 순환83 을 검단대성베르힐→이음대로.대성베르힐 3분만 타고(두 정류장 사이 약 174m) 곧바로 1101 로 갈아타는 경로가 나왔다. 걸으면 되는데 버스를 타라고 한다.
- **원인**: s3 의 `HOP_WALK_M`(600m) 후처리는 '짧은 버스 한 구간 뒤에 곧장 걷는 길'(버스→도보)만 걷기로 바꿨다. 버스→버스 환승은 대상이 아니었다.
- **수정(`dijkstraRaw`, 같은 후처리 바로 뒤)**: 같은 노선이 아닌 버스를 이어 타는 한 구간이 `HOP_WALK_M` 안이면 걷기로 바꾼다. ① 그 구간이 출발 정류장(path[0])에서 시작하면 첫 정류장을 빼고 둘째 정류장을 출발점으로(접근 도보는 `starts` 에 이미 있고, 둘째 정류장 접근 도보가 첫째보다 500초 넘게 길면 바꾸지 않는다) ② 중간 구간이면 두 정류장 사이 도보 간선이 있을 때만 도보로. 조건이 안 맞으면 예전 그대로.
- **검증 상태**: 문법 검사만 통과. 합성 시험·실데이터 재현은 못 했다(운영 엔진이 s43 이고 같은 시각·출발점으로 순환83 경로가 재현되지 않았다 — 순환83 은 야간 시각표가 있을 때만 잡히는 것으로 보임). **배포 후 같은 출발지·목적지로 확인 필요**. ENGINE_VERSION `route-v2-2026-10-18s47`.

## 2026-10-19 서버 구동 네이티브 화면 8호 — 홈 탭 경로 입력 카드 (엔진 s48 `POST /screen/home`, `ScreenCore` 노드 확장 inbar·swap·sug, 앱 접착 `_scrHome`)
- **YJ 지시**: "모든 계산은 엔진이 앱은 그림만 그린다 유지" + "1. 홈탭 경로 입력 탐색부터 네이티브해". 설정 스위치(기본 꺼짐) '네이티브 경로 입력'(`scrh`).
- **범위**: 홈 탭 맨 위 카드 — 출발/도착 입력칸(동그라미·굵은 글·`위치 감지`·`경로 탐색` 단추)·출발↔도착 바꾸기 동그란 단추·자동완성 목록·기준시각 줄. **웹 카드(HTML)는 폴백으로 그대로 두고 네이티브가 그 위(`#homeRouteWrap`)를 덮는다.** 경로 결과 카드(타임라인·혼잡도 등)는 아직 웹.
- **엔진**(`engine/home.js` + `engine/home-worker.js`, 내장 `node tools/engine/embed-shop.js --version route-v2-2026-10-18s48` — 이제 8블록): `POST /screen/home` `{cap:7, f:{start,dest,active,startSet,destSet,gps,base:{ms,tzo,today,hol}}, d:{u:[{n,l}],b:[{n,d}],p:[{n,a}]}}` → 입력줄 2·바꾸기·분리선·후보 줄·기준시각 줄을 담은 `panel`. 엔진이 정하는 것: 후보 몇 줄을 어떤 순서·딱지·문구로(종류마다 3줄 먼저, 최대 7줄 — 지하철 → 버스 → 장소), 거리 글(m/km), `경로 탐색` 단추를 흐리게(`dim`)할지(출발·도착 글자 없고 고른 것도 없을 때), `위치 감지` → `감지 중`, 기준시각 문구('현재'|'오늘 오후 2:30'|'내일 …'|'10/25(일) …')와 평일/주말·공휴일, 기준시각을 골랐을 때만 `현재` 단추. 행동 `rt.gps|swap|go|enter` · `bt.pick|now` · `sg.<u|b|p>.<번호>`. `info.h` = 앱이 배치하는 높이와 같다(시험이 대조). 설정 엔진 `SETTINGS_FEATS` 에 `scrh` 추가.
- **`ScreenCore`/`ScreenView`/플러그인 새 기능(cap 7)**: `inbar` 확장(`dot` 동그라미 · `bold` · `bh`/`bsize` 단추 높이·글자 · `watch` 글자 바뀔 때 알림 · `dim` 흐린 단추 · `eact` 키보드 확인 키 행동) · `swap`(두 줄 경계 한가운데 얹힌 동그란 단추 — 높이 안 차지, 눌림은 뒤에서부터 찾아 위에 그려진 게 먼저) · `sug`(딱지+이름+작은 글+오른쪽 작은 단추, 높이 44). 플러그인 새 이벤트 `text {id,key,value,kind: focus|edit|blur}`(watch 입력줄만; 웹이 비운 글은 안 알림) · `size {id,h}`(그린 내용 높이 dp). 글자 입력은 기존 진짜 `EditText` 방식.
- **웹 접착**(`www/index.html`, `_scrHome`): 입력칸 글자는 웹 `fmapStartInp`/`fmapDestInp` 에 그대로 옮겨 적는다(예전 웹 로직이 같은 값을 읽음). 후보는 예전 `fmapSearch` 와 같은 자료(STNDB 걸러내기 · `_busStopSearchByName` · 카카오 `_kakaoLocal`, 300ms 디바운스)를 원자료로 엔진에 보낸다. 고르기는 예전 `_fmapSetLocation`, 단추는 `fmapGpsLocate`·`swapFmapRoute`·`fmapDoRoute`·`openDtPicker`·`clearBaseTime` 그대로. 감싸개 높이는 `size` 이벤트를 따른다(`flex-shrink:0; overflow:hidden`). 사각형은 홈 탭 스크롤 영역과 겹치는 부분만(`clip`) — 헤더/하단 탭 밑으로 스크롤되면 네이티브가 넘치지 않는다. 팝업(기준시각 선택 등)이 덮으면 자동으로 숨는다.
- **공용 틀 수정 2건**: ① `_scrKit.place()` 가 `id` 를 안 실어 `setRect` 가 늘 'shop' 화면으로 갔다(설정·맛집·뉴스·게시판·실시간소통·탭 막대 모두 — 높이/키보드로 사각형이 바뀌어도 따라가지 못하던 숨은 버그) → 모든 `place()` 에 `id` 추가. ② `place()` 가 `r.clip` 을 받는다.
- **한계**: 카드 위에서 시작한 손가락 끌기는 네이티브가 가져가서 홈 페이지가 안 스크롤된다(카드 바깥을 끌면 된다). 카드 높이는 웹보다 조금 크다(기준시각 줄 44). 후보 모으기(STNDB·TAGO·카카오)와 출발/도착 정하기·경로 찾기는 아직 웹 데이터 계층.
- **시험**: `ScreenJvmTest` 264 · `screen_native` 13 · `home_engine` 45(후보 고르기·기준시각 문구·앱 검증기 통과+높이==info.h·워커 내장·워커 끝에서 끝까지) · `screen_home_js.ui` 12(가짜 플러그인+엔진: 꺼짐/없음 무호출 · show · size→높이 · text→웹 입력칸·후보 모으기 · 고르기 · 경로/바꾸기/위치/기준시각 · 허용 목록 밖 무시 · 폴백 · 스위치).
- **기기 미검증(정직)**: 안드로이드 계층(`drawSug/drawSwap/drawInbar` 확장·`TextWatcher`·`onContentH`)은 로컬에 `android.jar` 가 없어 CI 컴파일로만 확인. 실기기에서 확인: ① 입력줄 동그라미·굵은 글·단추 모양이 웹과 같은지 ② 글을 쓰는 동안 자동완성이 끊기지 않는지(엔진 왕복 지연) ③ 바꾸기 단추 위치/눌림 ④ 키보드 올라올 때 카드가 따라가는지 ⑤ 기준시각 선택 팝업이 위에 뜨는지.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s48) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-18s48`(s47 의 짧은 버스 → 걷기 수정 포함). 새 APK 설정 탭의 '네이티브 경로 입력' 스위치를 켜면 적용(기본 꺼짐).
- **다음**: 홈 경로 결과 카드 → 설정에 남은 웹 카드 → 커뮤니티 칩 줄 → 글쓰기 시트/팝업 → 데이터 계층을 웹뷰 밖으로.

## 2026-10-19 엔진 s49 — 환승완료 규칙 · 12초 정차 · :30 도착 · 버스 GPS(네비게이션식) · 영점 5초 · 위치감지 재탐색 (YJ 요청 묶음)
- **규칙(모두 엔진이 계산, 앱은 그림만)**
  · **환승완료/탑승 버튼 = 그 시각에 다음 대중교통을 탔다**. 누른 분을 기준으로 엔진(`/next-train op=late`)이 가른다: 시각표상 지금 분·한 분 전에 막 떠난 차가 있으면 그 차(`late`), 아니면 다음 차(`depMin`; 12분 넘게 멀면 건드리지 않음). 답의 시각 +30초를 승차역 통과(board)로 적고 시각을 다시 짠다(`_rsPressTrain`, 끄기 `_rsPickOff`). 다음 역에서 평소처럼 영점(GPS)이 바로잡는다. `_rsLateCheck` 가 이미 물은 답은 다시 묻지 않고 그대로 쓴다.
  · **버튼 바닥(`_rsFloor`)**: 누른 노드 아래로는 GPS 되돌림(`_pbOk`)·진행도 가드(`_progGuard`)·PF 채택(`_pfAdopt`)이 진행도를 내리지 못한다(원인: 18분 환승완료 → GPS 되돌림이 진행도를 내려 통과 기록이 지워져 17→27 로 감).
  · **지하철 역 정차 12초**(`stopDwellSec`/`markerDwellSec` = 12, 버스는 정차 없음 — GPS 기준): 도착하면 12초 동안 역 위(ratio 0, hold) → 그 뒤 이동. 정차 동안 GPS 영점. 
  · **시각표 도착 06:38 → 06:38:30 에 도착으로 확정**(`planSecOffset` 30) · 표시는 분 내림(`rounding:'floor'`). GPS 영점이 잡히면 그 통과 시각이 우선.
  · **환승 버튼이 떠 있는 동안 오버레이 마커는 환승 칸(도보)에서 기다린다**(`_ovlXferCell`, `out.xfer`).
- **버스(네비게이션식)** — `engine/ride-track.js` 에 `motion`(최근 14초 좋은 좌표 순 이동 속도 → moving true/false/null)과 `busPos`(같은 구간 `plan.stops[].lg` 의 버스 정류장을 이은 선 위 위치·이미 지난 정류장 `passed:[{i,ms}]`(선 위 거리로 초 단위 보간)·`passedUnknown`) 추가. 앱: `_trkApply` 가 `window._trkMotion` 에 두고 `_ovlMoving` 이 버스 노드면 PF 대신 이 값을 그린다(노랑 고착 수정) · `_busPosFollow` 가 진행도를 올리고 시각을 아는 정류장은 통과 증거(gps)로 적어 엔진에 다시 보낸다(이미 gps 로 확정된 정류장은 건드리지 않음) → `ride-eta` 가 남은 정류장을 당기고 민다(새벽·야간; 시험 `ride_eta` 에 추가). 버스 구간에서는 `_pfAdopt` 가 지하철 역을 채택하지 않는다. 끄기: `_busPosOff`·`_busMotionOff`·`_pfBusGuardOff`.
- **영점 5초**: 표시 도착 시각 앞 30초~뒤 40초 안에는 `/ride-track` 요청 간격 2.5초(그 밖 8초; `_trkGapMs`, 끄기 `_trkNearGapOff`). 한계: 앱이 가려지면(웹뷰 정지) 응답이 앱이 다시 보일 때 몰려 온다 — 네이티브 대기 모드 인수(Java)가 필요하고 로컬에서 검증 불가.
- **위치 감지 재누름**: 결과 카드가 떠 있고(안내 확정 전) 도착지가 있으면 새 위치를 출발지로 정한 뒤 `fmapDoRoute` 를 자동 실행(`_locReSearchOff` 로 끔). 시험 `locate_research.ui` 6.
- **도구**: `tools/engine/sync-module.js <engine/모듈.js …> [--version v]` — Worker 붙여넣기 파일 안의 그 모듈 구간(`// ===== 이름 (…) 시작` ~ `이름 끝`)을 모듈 파일 본문(ASCII 이스케이프, 'use strict' 줄 뺌)으로 통째로 바꾼다. 이번에 `ride-eta`·`ride-track` 을 동기화했다. 버전 시험(`*_engine.test.js`)은 날짜를 고정하지 않도록 `10-\d\ds\d\d` 로 풀었다.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s49) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s49`. 설정 탭 스위치(s45 뉴스 · s46 게시판/실시간소통/탭 막대 · s48 경로 입력)는 기본 꺼짐.
- **기기 미검증(정직)**: 버스 `motion`/`busPos` 임계값(1.4m/s·0.7m/s·선에서 150m·14초 창)은 시뮬/합성 궤적으로만 확인했다. 실제 버스 GPS(터널·고가 아래 끊김)에서 `moving:null` 이 얼마나 나오는지·정류장 선(직선)과 실제 도로의 차이는 실기기 로그로 확인 필요 — `_ovlDiag` 의 `버스위치` 줄과 진단 로그로 본다. 영점 2.5초 간격이 서버 호출량을 얼마나 늘리는지(도착 창 안에서만)도 확인 필요.

## 2026-10-19 엔진 s50 — 5번(데이터 계층을 웹뷰 밖으로) 1단계: 숨김 인계 (앱이 가려지면 자바 서비스가 엔진으로 안내를 이어받는다)
- **YJ 지시**: "5번 진행해줘"(순서 근거: 1~4번 화면을 먼저 네이티브로 만들면 웹 접착을 두 번 쓰게 된다 → 데이터·상태를 자바로 먼저). 최종 목표 '웹으로 구동되는 것은 하나도 없게'. 규칙 "모든 계산은 엔진이, 앱은 그림만".
- **왜 이 단계**: 앱이 가려지면(홈 화면·다른 앱·화면 끔) 웹뷰 JS 가 드물게 돌아 `/ride-track` 응답이 몰려 영점이 늦었다. 앱을 밀어 닫았을 때 이미 있던 대기 모드(KeepAliveService → `/ride-standby`)를 **가려지는 순간부터** 쓰게 넓혔다.
- **흐름**: 설정 '가려진 동안 엔진이 이어받기'(`sbh`, 키 `gdm_sbh`, 기본 꺼짐) ON → 웹이 맡기는 패킷에 `handoff:true` → `OverlayPlugin.handleOnStop` 이 조건(스위치·여정 중·맡긴 상태 있음)이 맞으면 `startHandoffSoon`(웹에 `_ovlStandbyPush(true)` 시키고 0.7초 뒤) → `tryHandoff`(`hosted=true`·`handoff=true`·`KeepAliveService.ACT_ACTIVATE`, 웹에 `window._sbHanded=true`). 서비스는 5초(엔진이 정한 `nextMs`: 도착 앞 30초~뒤 40초 안 2.5초)마다 `/ride-standby` 를 불러 영점·시각 밀고 당기기·하차 알림·오버레이를 이어간다. 다시 보이면(`handleOnStart`) 1초 간격으로 웹의 `_sbHandback()` 을 재촉 → 웹이 `standbyTake()` 로 서비스가 쥔 엔진 상태를 받아 `_sbAdopt`(GPS 통과 시각·진행도·보낸 알림만 받아 적는다 — 계산 없음). 8초 안에 못 받으면 `endHandoff(true)` 로 서비스를 멈추고 웹이 예전처럼 스스로 잇는다(폴백). 인계가 안 되는 조건이면 예전 `wakeWebSoon` 이 그대로 돈다.
- **엔진 `engine/ride-standby.js`**(워커 사본 동기화, 버전 `route-v2-2026-10-19s50`): ① 응답에 `nextMs`(`rsNextMs` — 웹 `_trkGapMs` 와 같은 창 30초 앞~40초 뒤 → 2500, 그 밖 5000, 승차 전·끝나면 5000) ② 버스: 진행 노드가 버스면 `plan.progIsBus` 로 `rideTrack` 의 `busPos`/`motion` 을 쓴다 — `busPos.passed` 를 통과 증거(src gps)로 적고(이미 gps/move 인 통과는 건드리지 않음), `motion.moving` 이 오버레이 이동중 표시를 정한다(웹 `_ovlMoving` 과 같은 규칙) ③ 응답에 `motion` 추가.
- **자바**: `KeepAliveService` — `nextDelayMs`(엔진 `nextMs` 2~8초만 인정), `handoff`/`liveState`/`liveAt`/`liveDone` 정적 값, `savePacket` 은 인계 중 낡은 웹 값으로 덮지 않음, `standbyTakeJson`, `step()` 은 응답이 늦게 도착했을 때 대기 모드가 이미 끝났으면 버림. `OverlayPlugin` — `handoffOk`/`handoff`/`handback` 재촉 러너/`HANDBACK_GIVEUP_MS`=8초, `standbyTake`(@PluginMethod), `endHandoff`(오버레이 창은 내리지 않고 `wanted=hostedOk` 로 돌려줌·깨우기 틱 되살림), `keepAlive` 는 인계 중 서비스를 끄지 않음, `handleOnDestroy` 는 인계 표시를 풀고 기존 '앱 닫힘 대기 모드'로 이어짐.
- **웹 `www/index.html`**: `_sbhOn`/`_sbhSetUse`/`_sbhSyncCard`(설정 카드 `sbhSetCard`, 엔진 설정 화면 `f.sbh`), `_sbAdopt`/`_sbHandback`, `_ovlStandbyPush` 가 `handoff` 를 싣는다. 인계 중(`_sbHanded`)에는 `_checkTransitAlerts`·`_trkRequest`·`_ovlStandbyPush` 가 아무것도 하지 않는다(같은 알림 이중 발사 방지). `_onForegroundResume`·`visibilitychange` 도 돌려받기를 부른다. 환승완료 바닥(`_rsFloorIdx`) 아래 통과·다른 여정(tripSig)·웹이 이미 아는 값(1초 안)은 받지 않는다.
- **설정 엔진** `engine/settings.js`: `sbh` 카드 추가(워커 사본 `embed-shop.js --version …s50`).
- **시험**: `ride_standby` 24(+3: 버스 busPos 통과 증거·이른 도착 당김, motion 이동중/정지 표시, nextMs 창) · `sbh_handback.ui` 11(스위치·패킷 handoff·인계 중 웹 정지·돌려받기 받아 적기·무시 규칙·폴백·복귀 호출) · `sbh_native` 9(자바 소스 약속: 이름·순서·8초 포기·가드 — 자바는 이 환경에서 못 돌려 소스 글로 점검) · `settings_engine` 69. CI 매트릭스에 `sbh_native.test.js`·`sbh_handback.ui.test.js` 추가.
- **기기 미검증(정직)**: 안드로이드 계층은 로컬에 `android.jar` 가 없어 javac 문법 검사(파싱 오류 없음)와 소스 글 점검뿐 — 실제 컴파일은 CI. 실기기에서 확인할 것: ① 스위치 켜고 지하철/버스 안내 중 홈으로 나갔다 오면 오버레이·알림이 끊기지 않고, 다시 열었을 때 통과 시각이 이어지는가 ② 인계 중 하차 알림이 한 번만 울리는가(웹과 서비스 이중 발사) ③ 화면을 껐다 켰을 때 ④ 돌려받기가 8초 안에 되는가(안 되면 서비스가 멈추고 웹이 잇는다 — 진단 기록에 '인계' 줄) ⑤ 버스 임계값(motion/busPos)은 합성 궤적으로만 확인.
- **알려진 한계**: 서비스는 `_ovlStandbyBuild` 가 만든 상태만 이어받는다(승차 전·기준시각 미래 모드·확정 전 경로는 인계 안 함). 인계 중 환승완료 버튼은 없다(앱이 가려져 있으므로). 서비스가 쥔 상태 중 웹이 받아 쓰는 것은 GPS 통과·보낸 알림뿐 — 이탈 판정은 서비스가 알림으로만 알리고 웹은 돌아온 뒤 자기 판정으로 잇는다.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s50) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s50`. 새 APK 설정 탭의 '가려진 동안 엔진이 이어받기'를 켜고 실제로 타 보며 위 ①~④ 확인(진단 기록 '인계' 줄 복사).
- **다음(5번 2단계~)**: 후보 검색(지하철역 거르기·버스정류장·장소)을 자바로 → 경로 탐색 요청·결과 상태를 자바로 → 저장값·설정·알림 → 그 뒤 홈 결과 카드 등 1~4번.

## 2026-10-19 엔진 s51 — 5번(데이터 계층을 웹뷰 밖으로) 2단계: 후보 검색 (지하철역은 엔진이, 버스정류장·장소는 앱 본체(자바)가)
- **YJ 지시**: "다음 진행해줘"(5번 계획의 2단계). 규칙: 모든 계산은 엔진이 · 앱은 그림만 · 예전 웹 방식은 폴백으로 그대로 · 새 스위치는 기본 꺼짐.
- **왜 이렇게 나눴나**: 홈 자동완성 후보는 세 갈래다. ① 지하철역 = 앱 안의 역 표(STNDB)를 글자로 거르기(순수 계산) ② 버스정류장 = TAGO 를 서버(/tago)로 조회 ③ 장소 = 카카오 로컬을 서버(/kakao-local)로 조회. ①은 '계산'이라 엔진 몫, ②③은 '통신'이라 앱 본체(자바) 몫이다. 웹은 결과를 받아 엔진 요청에 끼워 줄 뿐이다.
- **엔진 `engine/home.js` + 새 데이터 `engine/home-stations.js`**(워커 HOME 블록에 같이 내장 — `tools/engine/embed-shop.js` 의 HOME 항목에 `pre:` 추가): `homeStnFind(q)` = 이름에 글자가 든 역을 표 순서대로 모아 같은 이름은 하나로(호선은 ` · ` 로 이음) 8개까지 — 앱의 예전 `STNDB.filter → _dedupeStnByName → slice(0,8)` 과 같다. `data.u` 가 **배열로 오면 예전 그대로**(웹이 걸러 보낸 후보 사용 — 폴백), **없으면** 엔진이 눌린 칸의 글자로 직접 거른다. 이때 고르기에 필요한 값은 응답 `info.pk.u[번호] = {name,line,lat,lng}` 로 준다. 모든 응답에 `info.sx = 1`(이 엔진은 역을 직접 거른다 — 웹이 옛 엔진인지 알아보는 표시). 역 표는 앱이 단일 출처: `node tools/engine/gen-home-stations.js`(playwright 로 앱을 띄워 STNDB 를 뽑아 파일 생성). 앱 역 표를 고치면 이 도구를 다시 돌려야 하고, 안 돌리면 `home_stations.ui.test.js` 가 잡는다.
- **자바 `native/HomeSearchCore.java`**(순수 — android·네트워크·시계 없음, JVM 시험): 주소 만들기(웹과 글자까지 같음: `/tago?url=<TAGO 주소>` · `/kakao-local?path=search/keyword.json&qs=query=<q>&size=5`), 응답 읽기(`parseBus`: response.body.items.item 이 객체·배열·없음(`"items":""` 포함) 모두 처리, 앞 5개 / `parsePlaces`: x·y 가 0 이 아닌 것만 앞 5개), 엔진 입력 줄(`busDisp` {n,d} · `placeDisp` {n,a}), 이벤트 JSON, 저장본 `Cache`(LRU+기한: 장소 90일·300개, 버스 10분·60개, 깨진 저장본은 무시), `ScreenCore.parse` 재사용.
- **자바 `native/HomeSearchPlugin.java`**(플러그인 이름 `HomeSearch`; 통신·타이머·저장만): `query({q,base,delay})` — 2글자 이상, **디바운스 300ms**, 새 query 가 이전 것을 취소(`gen`), 버스·장소를 병렬로 찾아 종류마다 `cands` 이벤트 `{q,kind:'b'|'p',ok:true,raw:[원본…],disp:[엔진 줄…]}` 또는 `{ok:false,why}`; 장소 저장본은 SharedPreferences(`gdm_homesearch`)에 남음; 빈 결과는 저장 안 함(예전 웹 규칙); 통신 제한 6초/8초, 200 이 아니면 실패. `cancel` · `status`. `ScreenNativePlugin` 은 여전히 통신이 없다(섞지 않음). CI 워크플로가 두 파일을 복사하고 `registerPlugin(HomeSearchPlugin.class)` 를 넣는다.
- **웹 `www/index.html`(`_scrHome`)**: 새 설정 스위치 `cnd`(키 `gdm_cnd`, 카드 `cndSetCard`, 엔진 설정 화면 `f.cnd`, 기본 꺼짐; 카드는 HomeSearch 플러그인이 있을 때만). 켜면 `request()` 가 `d.u` 를 **보내지 않고**(`d:{b,p}`), `gather()` 는 STNDB 를 안 쓰고 `HomeSearch.query` 를 같은 글자에 한 번만 부르며, `cands` 이벤트의 `disp`/`raw` 를 후보로 받는다(글자가 다른 늦은 응답은 무시). 고르기(`choose`)는 지하철이면 응답 `info.pk.u`, 버스·장소면 `raw` 로 **예전과 같은** `_fmapSetLocation` 값을 만든다. `_scrKit` 에 `cfg.onPresent(j,z)` 훅 추가(홈이 응답의 `info.sx` 를 살핀다).
- **폴백(전부 자동)**: ① 플러그인이 없음 → 스위치가 켜져 있어도 예전 방식·카드 숨김 ② `query` 가 거절·예외 → `cndFail` : 예전 방식으로(u 를 다시 보내고 `webBus`·`webPlace` 가 현재 글자를 다시 찾음), 카드에 사유 ③ 옛 엔진(응답에 `info.sx` 없음) → 같은 방식으로 복귀, 사유 '엔진이 아직 역 검색을 못 해요' ④ 한 종류만 통신 실패(`ok:false`) → 그 종류만 웹 `webBus`/`webPlace` 로 다시(전체를 끄지는 않음). 스위치를 껐다 켜면 다시 시도. 예전 코드(`webBus`·`webPlace`·STNDB 걸러내기)는 그대로 남아 있다.
- **설정 엔진** `engine/settings.js` 에 `cnd` 카드('후보 검색을 앱과 엔진이 하기') — 워커 사본 동기화 `embed-shop.js --version route-v2-2026-10-19s51`.
- **시험**: `home_engine` 70(+23: 엔진 걸러내기 == 예전 웹 방식 7개 검색어·`data.u` 있음/없음/빈 배열·info.pk/sx·워커 끝에서 끝까지·역 표 내장) · `home_stations.ui` 3(앱 STNDB == 엔진 표·생성 도구 글 == 파일·여러 검색어에서 예전 걸러내기 == 엔진) · `home_search_native` 8(+1 건너뜀: android.jar 필요) · `HomeSearchJvmTest` 31 · `home_cnd.ui` 14(꺼짐=예전·켜짐=u 없음·query 한 번·cands→요청 b/p·늦은 응답 무시·고르기 3종·폴백 4종·스위치) · `settings_engine` 70. CI 매트릭스 78 → 81.
- **기기 미검증(정직)**: `HomeSearchPlugin` 은 로컬에 `android.jar`·Capacitor 가 없어 최소 스텁 컴파일(문법·이름·타입)과 소스 글 점검뿐 — 실제 컴파일은 CI. 실기기에서 확인할 것: ① 설정 탭 '후보 검색을 앱과 엔진이 하기' 카드가 보이는지(플러그인이 등록됐다는 뜻) ② 켜고 홈 탭에서 '강남' 입력 시 지하철 줄이 바로(엔진 응답 한 번 안에) 나오고 곧이어 버스·장소 줄이 붙는지 ③ 후보를 눌러 출발/도착이 정해지고 경로 탐색이 되는지(지하철·버스·장소 각각) ④ 비행기 모드 등으로 통신이 막히면 웹 방식 폴백이 되는지 ⑤ 서버 `/tago`·`/kakao-local` 이 실제 앱(WebView 가 아닌 HttpURLConnection)에서도 같은 응답을 주는지(이 환경에서는 workers.dev 접속 불가라 실서버 응답은 못 봤다) ⑥ 입력이 예전보다 부드러운지.
- **알려진 한계**: 지하철 후보는 엔진 응답 한 번 안에서 나오므로 입력 직후 엔진 왕복(네이티브 경로 입력이 이미 그렇게 동작)만큼 걸린다. 앱 본체 검색은 이 홈 후보 입력에만 쓰인다(노선도 탭 `fmapSearchMap`·기타 검색은 아직 웹). 카카오 `_kakaoLocal` 의 웹 저장본과 앱 본체 저장본은 따로다. 역 표가 엔진에 한 벌 더 있다(생성 도구 + 어긋남 시험으로 관리).
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s51) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s51`(엔진을 먼저 배포해야 새 방식이 쓰인다; 안 하면 앱이 알아채고 예전 방식으로 돌아간다). 새 APK 에서 설정 탭 '후보 검색을 앱과 엔진이 하기'(안드로이드 앱에서만 보임)를 켜고 위 ①~⑥을 확인. 이 스위치는 '네이티브 경로 입력'(`scrh`)이 켜져 있을 때 쓰인다.
- **다음(5번 3단계~)**: 경로 탐색 요청·결과 상태를 자바로 → 저장값·설정·알림 → 그 뒤 홈 결과 카드 등 1~4번.

## 2026-10-19 엔진 s52 — 5번(데이터 계층을 웹뷰 밖으로) 3단계: 경로 탐색 요청·결과 상태 (판단은 엔진 `follow`, 통신·보관은 앱 본체(자바))
- **YJ 지시**: "엔진 배포했어. 다음 이어서 네이티브화 해줘. 모든 계산은 엔진이 앱은 그림만 그린다는 규칙 필수" + (작업 중) "현재는 구글지도로 되어있는데 네이티브했을 때 사용 가능한 무료지도가 있으면 그걸 사용해줘" → **지도 결정은 맨 아래**.
- **왜 이렇게 나눴나**: 경로 요청 흐름(`fmapDoRoute`)에는 '통신'(경로 서버 GET·응답 보관)과 '판단'(빠른 응답을 그릴지/전체를 기다릴지·전체를 뒤따라 받을지·'예상' 버스를 언제 다시 조회할지·다시 받은 게 나아졌는지)이 섞여 있었다. 판단은 예전엔 웹이 응답의 `liveStat` 를 읽고 스스로 정했다 → **엔진으로 옮겼다**. 통신·보관만 자바로 간다.
- **엔진 `engine/route-follow.js`**(워커 사본 `// ===== route-follow (…) 시작/끝` 구간, `sync-module.js` 로 동기화; 버전 `route-v2-2026-10-19s52`): `routeFollow({liveStat,n,bf,ver,pm,pa})` → `follow = {v:1, ver, n(경로 수), draw(false=이 응답은 그리지 않는다: ldWait), next('full'=같은 요청을 live=0 없이 한 번 더), miss(못 받아 '예상'인 버스 구간 수), applied, retry([12000,16000,20000] 또는 null: 기준시각을 직접 골랐거나(bf=1) miss=0 이면 null), better(요청에 pm 이 있을 때만: miss 가 줄었거나 같은데 applied 가 늘었나)}`. `/route-v2-app` 응답 **맨 앞**에 `follow` 키로 실린다(`Object.assign({follow}, _od)`; 실패해도 원본 응답은 나간다). 요청 쿼리 `pm`·`pa` = 웹이 직전에 그린 응답의 miss·applied(없으면 `better` 없음). 옛 엔진은 `follow` 가 없다.
- **자바 `native/RouteFetchCore.java`**(순수 — 안드로이드·네트워크·시계·스레드 없음; 통신·시계·낡은 요청 확인은 `Env` 로 받는다 → JVM 에서 가짜 Env 로 그대로 시험): `isRouteUrl`(https 이고 `/route-v2-app` 경로만) · `clampTimeout` · `extractFollow`(응답 맨 앞 `{"follow":{…}` 만 읽는다 — 응답 전체를 파싱하지 않음) · `run`(단계 진행: `url&live=0` → follow 없음=legacy / draw=false 면 전체를 받아 first 로(전체 실패면 빠른 응답을 forced) / 그 밖은 first 후 next=full 이면 전체를 받아 full 이벤트) · `once`(한 건: 경로 있으면 보관, 엔진이 better=false 라 한 응답은 보관 안 함) · `logEntry`(웹 `_routeFetchLog` 와 같은 모양·문구) · `State`(가장 최근에 받은 '경로 있는 응답' 보관). **자바에는 `liveStat/livePending/ldWait/liveMissing` 를 읽는 코드가 없다** — 시험이 글자로 막는다.
- **자바 `native/RouteFetchPlugin.java`**(플러그인 `RouteFetch`): `request({id,url,timeoutMs})`(첫 응답이 준비되면 resolve, 뒤따르는 전체는 이벤트 `route`) · `once` · `last`(보관된 최근 결과) · `cancel` · `status`. HttpURLConnection(연결 ≤8초·읽기 timeoutMs·본문 8MB 상한·200 아니면 실패), 새 request 가 오면 이전 것은 `stale`, 호출은 어떤 경우에도 resolve 로 끝난다.
- **웹 `www/index.html`**: 설정 스위치 `rtf`(키 `gdm_rtf`, 카드 `rtfSetCard`, 엔진 설정 화면 `f.rtf`, 기본 꺼짐; 카드는 플러그인이 있을 때만). `fmapDoRoute` 의 `_routeStaged` 가 켜져 있으면 `_rjStart`(플러그인 request) 를, 아니면 예전 `_routeStagedWeb` 를 쓴다. 뒤따르기: 앱 본체 모드는 `follow.next==='full'`(forced 면 안 함), 예전 모드는 `liveStat.livePending`. `_estRetry` 는 `follow.retry` 간격·`follow.miss/applied`·요청 `pm/pa`·`follow.better` 를 우선하고 없으면(옛 엔진) 예전 상수·비교를 쓴다. 재조회 한 건·보조 요청(`_routeGetJson`: 다른 편 고르기 `_ldReselect` · 출발 시각 비교 `_depCompareStart` · 출퇴근 미리 받기 `_commutePrefetch`)도 켜져 있으면 앱 본체가 받고 못 받으면 예전 fetch.
- **폴백(전부 자동, 예전 코드 `_routeStagedWeb`·`_fetchJson`·fetch 그대로 남김)**: ① 플러그인 없음 ② request 거절/예외 ③ 시간초과가 아닌 통신 실패 ④ 옛 엔진(follow 없음 = legacy) → `_rjFail(사유)` 로 스위치를 쓰지 않은 것처럼 예전 방식으로 그 탐색을 다시 이어간다(카드에 사유, 껐다 켜면 재시도). 시간초과는 예전처럼 실패 안내(웹으로 다시 묻지 않음). 옛 엔진일 때 첫 탐색만 요청이 두 번 나간다(자바 한 번 + 웹 폴백).
- **시험**: `route_follow` 14(엔진 판단 == 예전 웹 규칙 · 워커 내장본 끝에서 끝까지 · 응답 맨 앞 follow) · `RouteFetchJvmTest` 44(단계 진행 9갈래·follow 읽기·진단 문구·once·보관) · `route_fetch_native` 9(+1 건너뜀: android.jar 필요 — CI) · `route_rtf.ui` 18(진짜 `fmapDoRoute` 를 가짜 서버+가짜 플러그인에: 꺼짐=예전·켜짐=웹 직접 요청 없음·뒤따르기·ldWait·재조회 간격/pm·pa/better·폴백 4종·시간초과·보조 요청) · `settings_engine` 71. CI 매트릭스 81 → 84. `scene_native_java` 의 가짜 MainActivity 플러그인 목록에 `RouteFetchPlugin` 추가(지난번 CI 실패 원인과 같은 곳).
- **기기 미검증(정직)**: `RouteFetchPlugin` 은 로컬에 `android.jar`·Capacitor 가 없어 최소 스텁 컴파일과 소스 글 점검뿐 — 실제 컴파일은 CI. 실기기에서 확인할 것: ① 설정 탭 '경로 요청을 앱 본체가 하기' 카드가 보이는지 ② 켜고 경로를 찾으면 예전과 똑같이 그려지는지(진단 기록에 '앱 본체 1건' 계획 문구, 카드에 '마지막 응답 N KB · N ms') ③ 느린 구간에서 빠른 응답 → 전체로 바뀌는지 ④ '예상' 버스가 12초 뒤쯤 실제값으로 바뀌는지 ⑤ 네트워크를 막았을 때 실패 안내/폴백 ⑥ **큰 응답을 Capacitor 다리로 넘길 때의 속도**(응답이 수백 KB 면 웹 fetch 보다 느릴 수 있음 — 카드의 ms 로 비교, 느리면 스위치를 끄면 된다).
- **알려진 한계**: 결과를 그리는 일(`_handleRouteResults`·`_parseRouteOptions`·`_renderTransitResultCard`)은 아직 웹이다(홈 결과 카드 네이티브화는 뒤 단계) — 자바는 가장 최근 응답을 쥐고 있을 뿐(`RouteFetch.last()`), 아직 읽는 곳은 없다. 재조회 타이머와 '지금 다시 그려도 되나'(확정·탑승 중·세부경로 보는 중) 판단은 화면 상태라 웹에 남았다. `_ensureStopsParam`(주변 정류장 목록)·길찾기 외 다른 경로 서버 호출(`/ride-track`·`/ride-eta`·`/next-train`·`/scene`)은 이 단계 밖이다.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s52) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s52`(엔진을 먼저 배포해야 새 방식이 쓰인다; 안 하면 앱이 알아채고 예전 방식으로 돌아간다). 새 APK 설정 탭 '경로 요청을 앱 본체가 하기'(안드로이드 앱에서만 보임)를 켜고 위 ①~⑥ 확인.
- **지도 결정(YJ 지시 반영)**: 조사 결과 앱에는 구글지도가 **없다**. 웹 지도(맛집·버스 정류장 등 Leaflet+MapLibre GL)는 이미 무료 **OpenFreeMap(Liberty)** 이고 실패 시 OSM 래스터로 자동 전환된다(`_TILE_LIBERTY`·`_TILE_OSM`, `_addBaseTiles`). 노선도는 앱이 직접 그리는 자체 도면(`metro_native.bin`)이라 지도 서비스를 쓰지 않는다. 안드로이드 매니페스트에 Google Maps 키·`play-services-maps` 도 없다. → **앞으로 지리 지도를 네이티브로 옮길 때는 MapLibre Native(안드로이드 SDK) + 같은 OpenFreeMap 스타일(`https://tiles.openfreemap.org/styles/liberty`, 키 불필요·무료)을 쓴다. 구글지도/Mapbox 는 쓰지 않는다.** 그때 폴백은 지금처럼 웹 Leaflet(OpenFreeMap → OSM).
- **다음(5번 4단계~)**: 저장값·설정·알림 → 홈 결과 카드 등 1~4번(결과 카드를 네이티브로 그릴 때 `RouteFetch.last()` 가 입력이 된다) → 지리 지도 네이티브(MapLibre Native + OpenFreeMap).

## 2026-10-19 엔진 s53 — 5번(데이터 계층을 웹뷰 밖으로) 4단계: 저장값·설정(4-1) + 하차·환승 알림 시점(4-2)
- **YJ 지시**: "지금부터 엔진파일도 올려줘. 다음 4단계 진행해. 100%네이티브화 하려면 얼마나 남았는지도 알려줘" (규칙: 모든 계산은 엔진이, 앱은 그림만). 엔진 파일은 채팅으로 전달(YJ가 직접 배포 — 운영 에디터에 내가 붙여 넣는 건 막혀 있으니 시도하지 말 것).
- **4-1 저장값을 앱 본체에도 보관** (설정 스위치 `sto`, 키 `gdm_sto`, 카드 `stoSetCard`, 엔진 설정 화면 `f.sto`, 기본 꺼짐, 카드는 플러그인이 있을 때만):
  - **엔진 `engine/store-sync.js`**(워커 사본 `// ===== store-sync (…)` 구간): `GET /store-policy`(보관할 키 규칙: exact 목록 · prefix `gdm_` · 거절 `gdm_err_log` · 끝이 `_c/_fail/_why` · 값 ≤20000자 · 키 ≤160 · 합계 ≤160000 · 센티넬 `gdm_sto_seen`) · `POST /store-merge`(웹·앱 본체 **지문**만 받아 `toWeb/toNat/delNat` 키 목록을 돌려준다; 본문 ≤100000). **값은 서버로 가지 않는다** — 키·글자 수·FNV-1a 32비트 지문(UTF-16 코드 단위 + 길이)만. 어느 쪽 값을 따를지(웹이 지워졌으면 앱 본체 값, 둘 다 있으면 웹 우선 등)도 엔진이 정한다.
  - **자바 `native/StoreCore.java`(순수) · `native/StorePlugin.java`(플러그인 `Store`: snapshot·apply·get·clear·status)**: SharedPreferences `gdm_store` 에 JSON 한 덩어리. 자바는 **구조 검사만**(키 글자 `[A-Za-z0-9_:.-]` ≤64자 · 값 ≤20000 · 키 ≤200 · 합계 ≤200000) — 어떤 키를 보관할지 목록은 자바에 없다(시험이 확인). 다른 자바 기능이 읽을 `read()` 있음.
  - **웹**: 정책을 받아(실패하면 내장 처음 정책 `_STO_POL0` = 엔진과 같은지 시험) `Storage.prototype.setItem/removeItem` 을 localStorage 에만 덧씌워 쓰기를 앱 본체로 따라 보낸다(읽기는 예전 그대로 localStorage). 웹 저장소가 지워진 걸 알아채면(센티넬 없음 + 앱 본체에 값 있음) 엔진이 정한 키를 되돌리고 **딱 한 번** 다시 연다(`gdm_sto_rl` 세션 표시로 되풀이 방지). 스위치 자체가 웹에서 지워져도 앱 본체에 켠 기록이 있으면 켠 것으로 본다.
  - **폴백(자동)**: 플러그인 없음 · 보관 실패 · 옛 엔진(404) → 예전 방식(웹 저장소만). 옛 엔진이어도 '되돌리기'만 최소 규칙으로 한다. 스위치를 껐다 켜면 재시도.
- **4-2 하차·환승 알림 시점을 엔진이** (설정 스위치 `ra`, 키 `gdm_ra`, 카드 `raSetCard`, 엔진 설정 화면 `f.ra`, 기본 꺼짐, 카드는 늘 보임 — 플러그인 없이 웹+엔진만):
  - **엔진 `engine/ride-alert.js`**(워커 사본 `// ===== ride-alert (…)` 구간): `POST /ride-alert` ← `{nodes[{k:'s'|'b'|null,l,n}], allowed, fired, curIdx, nowMin, eta{노드:'HH:MM'}, jr}` → `{v:1, alert:null|{key,type,title,body,vib}, extra[], curPos, nt}`. 규칙은 **새로 만들지 않고** 앱을 가렸을 때의 `rsAlerts`(ride-standby.js; `mtFn` 6번째 인자 추가 — 덧말 '(약 N분 후)' 를 앞 화면 규칙으로) 를 그대로 쓴다 → 앞 화면·대기 모드 규칙이 한 곳. 알림 대상(환승 하차역·최종 하차)도 `raTargets` 가 엔진에서 만든다.
  - **웹 `_checkTransitAlerts`**: 얇은 겉옷 — `_sbHanded`/`_baseTimeMs` 이면 예전처럼 아무것도 안 하고, 스위치가 켜져 있고 쉬는 중이 아니면 `_raCheck`(엔진에 노드 이름·순번·fired·끈 종류만 보냄, **좌표 없음**), 아니면 예전 본체 `_checkTransitAlertsLocal`. 같은 상태(curIdx · fired · 끈 종류 · 노드)는 다시 묻지 않는다. 돌아온 알림은 그대로 `showNotification`(+extra 는 보낸 것으로 처리, 대기 모드에 알림). 기다리는 동안 숨김 인계/예상 모드가 되면 울리지 않는다.
  - **폴백(자동)**: 엔진 404 · 오류 · 이상한 응답 · 2.5초 무응답 → **그 호출에서 바로** 예전 규칙으로 울리고 60초 동안은 엔진에 묻지 않는다(그 뒤 다시 묻는다). 카드에 사유 표시, 껐다 켜면 즉시 재시도.
- **시험**: `store_sync` 23(정책·지문·병합 · 워커 내장본 끝에서 끝까지) · `StoreJvmTest` 23(구조 검사·인코딩 왕복) · `store_native` 8(+1 건너뜀: android.jar 필요 — CI) · `store_sto.ui` 13(진짜 index.html 을 가짜 Store 플러그인+진짜 엔진 모듈에: 꺼짐=예전·값이 서버로 안 감·웹 지움 후 되돌림+한 번만 재열기·폴백) · `ride_alert` 15(엔진 == 예전 웹 규칙 · rsAlerts 와 같은 규칙) · `ride_ra.ui` 22(같은 장면에서 예전 경로와 엔진 경로 나란히 비교: 문구·진동·종류·순서 일치 · 같은 상태 한 번만 묻기 · 좌표 없음 · 끈 종류 · 숨김 인계/예상 모드 · 404/bad 2종/무응답 폴백 · 60초 쉬기 후 재시도 · 카드) · `ride_standby` 24 · `settings_engine` 73(`sto`·`ra` 항목, 카드 문구 = 엔진 문구). CI 매트릭스 84 → 88(실제 줄 수 88). `build-apk.yml`: StoreCore/StorePlugin 복사 + MainActivity `registerPlugin(StorePlugin.class)`; `scene_native_java` 가짜 MainActivity 목록에 `StorePlugin` 추가.
- **기기 미검증(정직)**: ① `StorePlugin` 은 로컬에 android.jar 가 없어 최소 스텁 컴파일뿐 — 실제 컴파일은 CI. ② 실제 WebView 에서 '웹 데이터 지움 → 앱 본체 값으로 복원 → 한 번 다시 열기' 흐름(시험은 가짜 플러그인). ③ 알림: 앞 화면에서 실제 GPS 로 따라가며 환승 준비·목적지 2정거장 전·곧 하차·도착이 예전과 같은 때·같은 문구로 울리는지(시험은 같은 장면 비교). ④ workers.dev 가 샌드박스에서 막혀 있어 실제 서버 응답으로는 확인하지 못했다(시험은 진짜 엔진 모듈을 가짜 서버로 연결).
- **알려진 한계(4단계에서 아직 웹인 것)**: 알림 정책 표(`_NOTIF_ALLOW`·`_VIBE_ALLOW`·종류별 설정 `notifPref`)와 '울릴지' 최종 판단(`showNotification` 안) · 근접 알림 · 도착 직전 추천(arrive_reco) · 출퇴근 브리핑 · 알림 대상 만들기(`_buildTransitAlertTargets` — 폴백/대기 모드 입력으로 남김; 엔진은 노드로 자기 대상을 만들지만 웹이 만든 대상은 대기 모드가 쓴다). 저장값은 '같이 보관' 단계 — 웹이 읽는 원천은 아직 localStorage 이다.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s53) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s53` (엔진을 먼저 배포해야 새 스위치가 쓰인다; 안 하면 앱이 알아채고 예전 방식으로 돌아간다 — s52 파일은 이 파일에 포함됨). 새 APK 설정 탭에서 '설정·저장값을 앱 본체에도 보관하기'(앱에서만 보임), '하차·환승 알림 시점을 엔진이 정하기'를 켜고: 웹 데이터를 지운 뒤 설정이 돌아오는지(한 번 다시 열림) · 이동 중 알림 때·문구가 같은지 확인.
- **다음(5번 5단계~)**: 홈 결과 카드(`RouteFetch.last()` 가 입력) · 남은 설정 카드 · 커뮤니티 칩 줄 · 글쓰기 시트/팝업 → 지리 지도 네이티브(MapLibre Native + OpenFreeMap, 위 s52 결정) → 마지막에 웹뷰 껍데기 제거.

## 2026-10-19 엔진 s54 — 5번 5단계 첫 조각(데이터·판단): 알림 정책을 엔진이 정한다
- **YJ 지시**: "데이터판단부분부터 네이티브. 진행해줘" (규칙: 모든 계산은 엔진이, 앱은 그림만). 데이터·판단 영역(남은 약 4~5단계)의 첫 조각으로 '알림 종류 허용 여부'를 골랐다 — 알림·진동·기능이 모두 이 판단을 거치므로 뒤 조각(근접 알림·하차 직전 추천·브리핑)의 바탕이 된다.
- **왜**: '이 알림을 상단 알림으로 보낼까·진동을 줄까·이 기능을 켤까'는 웹의 `_NOTIF_ALLOW`·`_VIBE_ALLOW`·`_NOTIF_TOP`·`_notifPrefGroup`·`_notifAllowed`·`_vibeAllowed`·`_featureAllowed` 가 정했다(사용자가 끈 분류·출퇴근 브리핑 토글·예전 모드 `_notifLegacy` 포함).
- **엔진 `engine/notif-policy.js`**(워커 사본 `// ===== notif-policy (…)` 구간, `sync-module.js`; 버전 `route-v2-2026-10-19s54`): `notifPolicy({prefs, legacy, cm})` → `{v:1, types:{종류:{n:상단 알림, v:진동, f:기능}}, groups, top}`. 규칙은 예전 웹과 글자 그대로(표에 없는 종류는 셋 다 거절 = 표에 안 나옴). `POST /notif-policy`(본문 ≤4000자).
- **웹 `www/index.html`**: 설정 스위치 `npol`(키 `gdm_npol`, 카드 `npolSetCard`, 엔진 설정 화면 `f.npol`, 기본 꺼짐, 카드는 늘 보임). `_notifAllowed/_vibeAllowed/_featureAllowed` 는 얇은 겉옷 → `_npAnswer(type, 'n'|'v'|'f')` 가 엔진 표를 읽고, 표가 없거나 낡았으면 예전 본체(`…Local`)로 답한다. 부르는 쪽이 동기 답을 필요로 해서 표를 받아 두고 쓴다 — 상태(분류 스위치·브리핑·예전 모드) 서명이 표의 서명과 다르면(방금 스위치를 건드림) **새 표가 오기 전에도 틀린 답이 나가지 않게** 예전 규칙으로 답하고 새 표를 요청한다(두 규칙은 같다). 엔진에는 `{prefs, legacy, cm}` 만 간다.
- **폴백(자동)**: 스위치 꺼짐 · 404 · 오류 · 이상한 응답 · 2.5초 무응답 → 바로 예전 규칙, 60초 쉬기(그 뒤 다시 물음), 카드에 사유, 껐다 켜면 즉시 재시도.
- **시험**: `notif_policy` 8(모든 조합 896개가 예전 웹 규칙의 얼린 사본과 같음 · 워커 내장본 끝에서 끝까지 · /notif-policy 길) · `notif_npol.ui` 15(진짜 index.html: 꺼짐=엔진 안 부름 · 켜짐=예전 모드2×브리핑2×분류16×종류11 전부 예전 `…Local` 과 같음 + 엔진 표가 실제로 답함(hits) · 같은 상태 한 번만 묻기 · 상태 바뀐 순간 틀린 답 없음 · showNotification 이 끈 종류를 안 보냄 · 404/bad/무응답 폴백 · 60초 뒤 재시도 · 카드) · `settings_engine` 74 · 회귀: `journey_alerts` 50 · `ride_ra` 22. CI 매트릭스 88 → 90.
- **기기 미검증(정직)**: 실제 폰에서 스위치를 켜고 알림 종류 스위치(도착 임박·환승·하차 전 추천)를 껐다 켜며 상단 알림·진동이 예전과 같게 오가는지. workers.dev 가 샌드박스에서 막혀 실제 서버 응답으로는 못 봤다.
- **알려진 한계(아직 웹인 것)**: 표를 *읽어 답하는* 일은 아직 웹 함수(겉옷)다 — 규칙(어느 종류가 허용인가)만 엔진으로 갔다. `showNotification` 안의 발송(LocalNotifications 호출·알림 버튼 종류)·진동 호출은 입출력이라 웹에 남는다. 이어서 남은 판단: 근접 알림(`_checkRouteProximityAlert`) · 하차 직전 추천(arrive_reco) · 출퇴근 브리핑 · 알림 대상 만들기(`_buildTransitAlertTargets`) · 추적 흐름 조율 · 저장값을 읽는 쪽.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s54) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s54` (s53 내용 포함 — s53 파일은 안 올려도 된다). 새 APK 설정 탭에서 '알림 종류 허용 여부를 엔진이 정하기'를 켜고 알림 종류 스위치를 바꿔 가며 알림·진동이 예전과 같은지 확인.
- **다음 조각 후보**: ① 근접 알림 + 하차 직전 추천의 '언제·무슨 문구' ② 출퇴근 브리핑 ③ 알림 대상 만들기·추적 흐름.

## 2026-10-19 엔진 s55 — 5번 5단계 둘째 조각(데이터·판단): 하차 전 추천 '언제 보낼까'를 엔진이 정한다
- **YJ 지시**: "진행해줘" (데이터·판단 영역 이어서). 이번 조각은 추천 *문구·가게 고르기*가 아니라 *시점 판단*만이다 — 문구 엔진(날씨·위트 문구 풀·가게 고르기·쿠팡 아이템)은 1500줄 규모라 따로 뒤 조각으로 남겼다.
- **왜**: `_arrCheckPreAlert`(내리기 7분~1분 전 구간에서만 · 여정당 1회 · 30분 안 재발송 없음) · `_arrSlot`(도착 시각 → 아침/점심/저녁·야식/쇼핑/없음) · `_arrIsDinner` · `_arrRemainMin` 은 순수한 시간 규칙인데 웹이 정했다.
- **엔진 `engine/arrive-reco.js`**(워커 사본 `// ===== arrive-reco (…)`; 버전 `route-v2-2026-10-19s55`): `arrRecoWhen({arrMs, remSec, dest, lastKey, lastAt, nowMs})` → `{v:1, fire, why:'ok'|'input'|'window'|'dup'|'recent', key, slot, dinner, remMin, pre, askMs}`. 시간대는 **한국시간 기준**(웹은 기기 시간대; 한국 앱이라 같다 — 시험은 Asia/Seoul). `askMs` = 다시 물을 때까지 기다릴 시간(5~60초: 구간보다 많이 남았으면 길게) — 20초마다 도는 감시(`_arrWatchTick`)가 여정 내내 엔진을 부르지 않게. `POST /arrive-reco`(본문 ≤4000자).
- **웹 `www/index.html`**: 설정 스위치 `arw`(키 `gdm_arw`, 카드 `arwSetCard`, 엔진 설정 화면 `f.arw`, 기본 꺼짐). `_arrCheckPreAlert` 는 겉옷 → 켜져 있으면 `_arwCheck`(엔진에 도착 시각·남은 초·목적지·지난 기록만 보냄, 답을 받으면 `fire` 일 때 기록 키를 남기고 `_arrFireAlert`), 아니면 예전 본체 `_arrCheckPreAlertLocal`. 기다리는 사이 이미 보냈거나 예상 모드가 되면 보내지 않는다. 엔진이 알려 준 시간대·저녁 여부(`_arwDec`)는 같은 도착 시각에 한해 `_arrSlot`/`_arrIsDinner` 가 쓴다(그 밖은 예전 `…Local`). 추천 본문(`_arrFireAlert` 이후)은 건드리지 않았다.
- **폴백(자동)**: 스위치 꺼짐 · 404 · 오류 · 이상한 응답 · 2.5초 무응답 → 그 호출에서 바로 예전 규칙, 60초 쉬기, 카드에 사유, 껐다 켜면 즉시 재시도.
- **시험**: `arrive_reco` 9(하루 1440분×이틀 시간대·저녁이 얼린 예전 규칙과 같음 · 구간 경계 · 1회/30분 규칙 조합 · 이상한 입력 · 워커 내장본 · /arrive-reco 길) · `arrive_arw.ui` 17(진짜 index.html: 꺼짐=엔진 안 부름 · 켜짐=남은 초10×기록3×시각3×목적지2 = 180조합이 예전 `…Local` 과 같은 판정·기록 · 시간대 사용 · 길게 기다리기/다시 묻기 · 중복 방지 · 예상 모드 · 404/bad/무응답 폴백 · 60초 뒤 재시도 · 카드) · `settings_engine` 75 · 회귀 `journey_alerts` `loading_chars` `overlay_reco` `notif_npol` `ride_ra`. CI 매트릭스 90 → 92.
- **기기 미검증(정직)**: 실제 폰에서 하차 7분 전쯤 추천이 예전과 같은 때·한 번만 뜨는지, 오버레이 하단 줄이 같은 때 나오는지. workers.dev 가 샌드박스에서 막혀 실제 서버로는 못 봤다.
- **알려진 한계(아직 웹인 것)**: 추천 본문 만들기(`_arrBuildAlert`·`_arrCx` 날씨 문구·위트 풀·가게 고르기) · 오버레이 하단 줄을 *언제 보일지*(도착 3분 전~30초 뒤·TTL 25분·닫음 기록 — 매 틱 동기 판단이라 별도 설계 필요) · 근접 알림(`_checkRouteProximityAlert` 는 코드가 없는 죽은 기능 — 정책 표에만 남음) · 출퇴근 브리핑 · 알림 대상 만들기 · 추적 흐름 조율.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s55) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s55` (s53·s54 내용 포함). 새 APK 설정 탭에서 '하차 전 추천 시점을 엔진이 정하기'를 켜고 하차 7분 전 추천이 한 번 뜨는지 확인.
- **다음 조각 후보**: ① 추천 문구 엔진 이전(큰 덩어리 — 여러 단계) ② 출퇴근 브리핑 ③ 알림 대상 만들기·추적 흐름.

## 2026-10-19 엔진 s56 — 5번 5단계 셋째 조각(데이터·판단): 출퇴근 브리핑 '언제 울릴까'를 엔진이 정한다
- **YJ 지시**: "다음단계 진행해줘". 이번 조각은 브리핑 *내용*(날씨·혼잡도)이 아니라 *시각 판단*만이다. 장소(집·회사)·좌표가 얽힌 경로 미리 받기(`_commutePrefetch`)·`_cmPair` 는 개인 장소를 엔진에 보내야 해서 개인정보 결정이 필요하므로 뒤로 미뤘다.
- **왜**: `_cmTick`(앱이 켜져 있을 때 30초마다 '지금이 출근/퇴근 시각과 같은 분인가 · 설정한 요일인가 · 같은 분에 이미 보냈나') 와 `_cmOccurrences`(앞으로 4주치 OS 예약 알림 시각) 는 순수한 시간 규칙인데 웹이 정했다.
- **엔진 `engine/commute-alarm.js`**(워커 사본 `// ===== commute-alarm (…)`; 버전 `route-v2-2026-10-19s56`): `cmDue({nowMs,on,osOk,morn,eve,days,lastKey})` → `{v:1, fire:null|'morn'|'eve', key:'Mon Oct 19 2026|07:30', askMs}`(키는 예전 `toDateString()|HH:MM` 과 같은 글자 — 저장된 `lastKey` 와 호환; 꺼짐·OS 예약 있음 → 안 보냄; 같은 키 → 안 보냄; 요일 목록이 비면 매일). `cmOccurrences({nowMs,morn,eve,days})` → `{v:1, morn:[ms…], eve:[ms…]}`(예전과 같게 36일 안에서 지금보다 2초 넘게 뒤 · 선택한 요일 · 최대 28개). 한국시간 기준. `askMs` = 다시 물을 때까지 기다릴 시간(대상 분이 1분 반 안이면 0, 멀면 최대 9분, 꺼짐·OS 예약이면 10분). `POST /commute-alarm`(본문 ≤4000자, `op:'occ'` 면 예약 목록). **엔진에는 시각·요일·켜짐·기록만 간다** — 장소·좌표·알림 내용은 가지 않는다.
- **웹 `www/index.html`**: 설정 스위치 `cmw`(키 `gdm_cmw`, 카드 `cmwSetCard`, 엔진 설정 화면 `f.cmw`, 기본 꺼짐). `_cmTick` 은 겉옷 → 켜져 있으면 `_cmwTick`(엔진 답이 `fire` 면 기록 키를 남기고 `_fireCommuteBriefing`), 아니면 예전 본체 `_cmTickLocal`. 시각·요일을 바꾸면 기다림을 건너뛰고 바로 묻는다(`sig`). `_cmScheduleOS` 도 겉옷 → 켜져 있으면 `{op:'occ'}` 로 시각 목록을 받아 `_cmScheduleOSLocal(occ)` 에 넘겨 예약(없으면 예전 `_cmOccurrences`). 늦게 온 옛 답은 버린다(`occSeq`).
- **폴백(자동)**: 스위치 꺼짐 · 404 · 오류 · 이상한 응답 · 2.5초 무응답 → 그 호출에서 바로 예전 규칙, 60초 쉬기, 카드에 사유, 껐다 켜면 즉시 재시도.
- **시험**: `commute_alarm` 18(1주일×1분 격자×설정 7종×켜짐/꺼짐×OS예약 40만 조합이 예전 규칙과 같음 · 같은 분 1회 · 키 글자 호환 · askMs 로 쉬어도 대상 분을 놓치지 않음 · 4주치 시각 3천여 조합 · 이상한 입력 · 장소 필드 안 읽음 · 워커 내장본 · /commute-alarm 길) · `commute_cmw.ui` 22(진짜 index.html: 꺼짐=엔진 안 부름 · 시각90×설정5종=450조합이 `_cmTickLocal` 과 같음 · 보내는 값 · 길게 기다리기/시각 변경 시 즉시 · 같은 분 1회 · OS 예약·꺼짐 · 예약 목록 12조합이 예전과 같음 · 404/bad/무응답 폴백 · 60초 뒤 재시도 · 카드) · `settings_engine` 76 · 회귀 `journey_alerts` `screen_set_js` `notif_npol` `arrive_arw` `ride_ra`. CI 매트릭스 92 → 94.
- **기기 미검증(정직)**: 실제 폰에서 출퇴근 시각에 브리핑이 예전과 같은 때·한 번만 뜨는지, 4주치 예약이 OS 에 같은 시각으로 걸리는지. workers.dev 가 샌드박스에서 막혀 실제 서버로는 못 봤다.
- **알려진 한계(아직 웹인 것)**: 브리핑 본문(날씨·혼잡도) · 경로 미리 받기·`_cmPair`(장소 개인정보 결정 필요) · 추천 본문 만들기 · 오버레이 하단 줄 보임 시점 · 알림 대상 만들기 · 추적 흐름 조율.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s56) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s56` (s53~s55 내용 포함). 새 APK 설정 탭에서 '출퇴근 브리핑 시각을 엔진이 정하기'를 켜고 설정 시각에 브리핑이 한 번 뜨는지 확인.
- **다음 조각 후보**: ① 추천 문구 엔진 이전(큰 덩어리) ② 알림 대상 만들기·추적 흐름 ③ 오버레이 보임 시점.

## 2026-10-19 엔진 s57 — 5번 5단계 넷째 조각(추천 문구 1단계): 하차 전 추천 알림 본문을 엔진이 만든다
- **YJ 지시**: "추천문구 엔진이전 시작해줘". 큰 덩어리라 단계로 나눈다 — **1단계(이번) = 하차 전 추천 *알림 본문*** (상황 한 줄 · 메뉴·가게 고르기 · 줄 맞춤). 2단계 = 작은 화면(PiP) 문구·오버레이 광고 줄(`_arrPipText`·`_arrAd`) · 3단계 = 쿠팡 상품 고르기(`_arrPickShopItem`) · 가게 목록 받기(`_arrEnsureFood`).
- **엔진 `engine/reco-text.js`**(워커 사본 `// ===== reco-text (…)`, 버전 `route-v2-2026-10-19s57`): `recoAlert({arrMs, nowMs, dest, weather:{temp,feel,tmin,tmax,rain,txt}, food:[{n,c,d}], recent:[이름], shop:{n,_t,_cat}, seed})` → `{v:1, slot, kind, title, body, remMin, dinner, menu, brunch, spots, placeIdx, hook, hookStrong, cx, shop}`(슬롯 'none' 이면 `{v:1,slot:'none'}`). 문구 풀·상황 규칙(비·추위·금요일·월급날…)·조사 함수는 **웹 코드를 글자 그대로 옮겼다**(이름만 `rtx…`; 생성 스크립트로 추출해 오타 방지). 가게 고르기(`rtxPickPlace`·`rtxSpotsFor`·`rtxMenusWithSpots`)도 같은 순서. **무작위는 씨앗**(`seed` → mulberry32)으로 정해 같은 입력이면 같은 결과; 앱이 씨앗만 보낸다. 시간은 한국시간. 시간대·저녁·남은 분은 `arrive-reco.js` 의 `arrSlot/arrIsDinner/arrRemainMin`, 계절·살림용품 표는 `shop.js` 의 `SHOP_SEASON_KW/SHOP_NOWX` 를 같이 쓴다(shop.js 내보내기에 두 표 추가 — 워커 사본은 그대로). `POST /reco-text`(본문 ≤60000자, 가게 목록 최대 300곳).
- **웹 `www/index.html`**: 설정 스위치 `rtx`(키 `gdm_rtx`, 카드 `rtxSetCard`, 엔진 설정 화면 `f.rtx`, 기본 꺼짐). 예전 `_arrBuildAlert` 는 `_arrBuildAlertLocal` 로 이름만 바꾸고, 같은 이름의 새 겉옷이 엔진이 만든 답(`_RTX.pack`, 60초 안·같은 목적지·같은 도착 시각)이 있으면 그걸 예전 모양(`place` 는 가게 목록의 원래 객체, `shop` 은 고른 상품 객체)으로 돌려주고 없으면 예전 본체를 쓴다. 답은 **알림을 보내는 순간**(`_arrFireAlert` → `_arrFireAlertGo` → `_rtxPrefetch`)에 한 번 받아 두고 한 번만 쓴다. 쇼핑 시간대는 상품을 앱이 먼저 고르고(`_arrPickShopItem`) 엔진 실패 시 그 상품을 그대로 예전 본문에 건넨다(`_rtxTakeShop`) — 두 번 고르지 않는다. 엔진이 고른 가게는 앱이 '최근 추천' 기록(`_arrRecoMark`)에 남긴다.
- **폴백(자동)**: 스위치 꺼짐 · 404 · 오류 · 이상한 응답 · 2.5초 무응답 → 그 호출에서 바로 예전 본체, 60초 쉬기, 카드에 사유, 껐다 켜면 즉시 재시도.
- **시험**: `reco_text` 19(시간대별 모양 · 반경 · 파는 메뉴만 · 최근 피하기 · 상황 문구 · 조사 · 날짜 시드 · 이상한 입력 · 전역 무작위/웹 상태 미사용 · 워커 내장본 · /reco-text 길) · `reco_rtx.ui` 16(진짜 index.html: 시간대 6×날씨 6×가게목록 4×최근 2×씨앗 4×날 4×상품 5 중 솎은 수백 조합에서 **엔진 경로 본문이 `_arrBuildAlertLocal` 과 글자·객체 모양까지 같음** · 최근 기록 · 한 번만 사용 · 낡은 답 무시 · 404/bad/무응답 폴백 · 60초 뒤 재시도 · 쇼핑 상품 한 번만 고름 · 카드) · `settings_engine` 77 · 회귀 `arrive_arw` `journey_alerts` `overlay_reco` `loading_chars` `screen_set_js` `commute_cmw`. CI 매트릭스 94 → 96.
- **기기 미검증(정직)**: 실제 폰에서 하차 7분 전 추천 알림 문구가 예전과 같은 모양으로 뜨는지(엔진 답이 오는 데 최대 2.5초 더 걸릴 수 있음), 서버에서 받은 실제 가게 목록 크기(최대 300곳 전송)로 속도 괜찮은지. workers.dev 가 샌드박스에서 막혀 실제 서버로는 못 봤다.
- **알려진 한계(아직 웹인 것)**: 작은 화면(PiP) 문구(`_arrPipText`) · 오버레이 광고 줄(`_arrAd`)·오버레이 새로고침의 `_arrBuildAlert('',…)` 호출(엔진 답이 없으면 예전 본체) · `_arrShopLine`/`_arrHook` 을 직접 부르는 곳(홈 브리핑 등) · 쿠팡 상품 고르기 · 가게 목록 받기 · 배달 앱 열기.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s57) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s57` (s53~s56 내용 포함). 새 APK 설정 탭에서 '하차 전 추천 문구를 엔진이 만들기'를 켜고 하차 7분 전 추천 알림이 정상으로 뜨는지 확인.
- **다음 조각**: 2단계 = PiP 문구·오버레이 광고 줄을 같은 엔진 호출에서 함께 받기(`recoAlert` 결과에 `pip`·`ad` 추가) → 3단계 = 쿠팡 상품 고르기·가게 목록.

## 2026-10-19 엔진 s58 — 5번 5단계 다섯째 조각(추천 문구 2단계): 작은 화면(PiP) 문구와 오버레이 추천 줄도 엔진이 만든다
- **YJ 지시**: "2단계 시작해줘". s57(알림 본문)에 이어 같은 알림에서 쓰는 두 가지 — 작은 화면 문구(`_arrPipText`)와 오버레이 추천 줄(`_arrAd`: 가게/상품 이름 + 감성 한 줄)을 엔진이 만든다.
- **엔진 `engine/reco-text.js`**(버전 `route-v2-2026-10-19s58`): `recoAlert` 결과에 `pip:{title,lines}` 와 `ad:{k,a,b,m,pn,piIdx}|null` 이 함께 온다(알림 본문 그대로 쓸 때). 꼬리 문구 풀 · 줄 자르기(`_pipClampLines`: 한 줄 46자 · 전체 7줄) · 가게/상품 한마디 표(`_ARR_FOOD_PITCH`) · `_arrShopSay` · `_stripEmoji` 도 웹 코드를 글자 그대로 옮겼다(생성 스크립트). 무작위 흐름은 본문과 이어진다(같은 씨앗). `ad.piIdx` = 보낸 가게 목록에서의 번호 — 앱이 원래 목록 항목을 다시 붙여 `[맛집 보기]` 가 예전처럼 그 가게를 연다. 새 길: `POST /reco-text {op:'pip', slot, dest, body, nowMs, seed, a:{remMin,menu,brunch,hook,spots,shopN,shopT,cx,dinner}}` → `{v:1, pip}` — 본문 한 줄이 AI 문구로 바뀐 경우(`_arrAiCopy`)에만 작은 화면 문구를 다시 만든다(가게 목록·최근 기록은 보내지 않는다).
- **웹 `www/index.html`**: `_arrFireAlertNow` 안의 `send` 가 둘로 나뉨 — `sendNow(body, ePt, ePad)`(예전 본체; 엔진 값이 있으면 그걸, 없으면 `_arrPipText`·`_arrAd`) + 겉옷 `send`(엔진이 만든 본문(`_RTX.pad`)이면 본문 그대로일 때 함께 온 pip/ad 사용, AI 문구로 바뀌었으면 `_rtxPipFetch` 로 pip 만 다시, 실패하면 예전). 모양이 이상한 pip/ad 는 쓰지 않는다. 설정 카드 문구에 '작은 화면·오버레이 추천 줄' 추가. `loading_chars` 의 원본 모양 확인(`_pipReco.ad = _arrAd(...)`)을 겉옷 모양도 받게 고침.
- **시험**: `reco_text` 23(pip/ad 모양 · 가게 번호 일치 · 줄 길이 자르기 · recoPip 이상한 입력 · op=pip 길 포함) · `reco_rtx.ui` 26(대조 시험이 알림 본문뿐 아니라 pip·ad 까지 같음 + **실제 발송 함수 `_arrFireAlertGo→_arrFireAlertNow` 를 끝까지 돌려** 알림 제목·본문·작은 화면·`_arrLast.ad` 가 스위치 껐을 때와 같음(6가지 상황 × 씨앗 3) · AI 문구로 바뀐 경우 pip 만 다시 묻기 · op=pip 가 예전 `_arrPipText` 와 같음 · 이상한 pip 은 안 씀) · 회귀 `settings_engine` 77 `arrive_arw` `journey_alerts` `overlay_reco` `loading_chars` 45 `screen_set_js` `commute_cmw` `notif_npol`. CI 매트릭스 수 변화 없음(96).
- **기기 미검증(정직)**: 폰에서 작은 화면·오버레이 추천 줄이 예전과 같은 모양인지, [맛집 보기] 가 그 가게를 여는지. workers.dev 가 샌드박스에서 막혀 실제 서버로는 못 봤다.
- **알려진 한계(아직 웹인 것)**: 오버레이 새로고침의 `_arrBuildAlert('',…)`·`_arrAd` 호출(엔진 답이 없으면 예전) · 홈 브리핑이 `_arrCx/_arrVar/_ARR_*` 를 직접 쓰는 곳 · 쿠팡 상품 고르기(`_arrPickShopItem`) · 가게 목록 받기(`_arrEnsureFood`) · AI 위로 문구 요청(`_arrAiCopy`).
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s58) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s58` (s53~s57 포함). 설정 탭의 '하차 전 추천 문구를 엔진이 만들기'가 켜져 있으면 알림·작은 화면·오버레이 줄 모두 엔진이 만든다.
- **다음 조각(3단계)**: 쿠팡 상품 고르기 + 가게 목록 받기를 엔진으로, 오버레이 새로고침 미리보기도 같은 길로.

## 2026-10-19 엔진 s59 — 5번 5단계 여섯째 조각(추천 문구 3단계): 쿠팡 상품 고르기·도착지 가게 목록 받기·오버레이 시연 줄을 엔진이 한다
- **YJ 지시**: "다음단계해줘" (s58 의 '다음 조각(3단계)'). 앞 단계에서 입력으로 받기만 하던 두 가지 — 쿠팡 상품 *고르기*(`_arrPickShopItem`)와 도착지 가게 목록 *받기*(`_arrEnsureFood`) — 를 엔진이 하게 하고, 설정 화면의 오버레이 시연 버튼(`_ovlAdSample`)도 같은 길로 줄을 받는다.
- **엔진 `engine/reco-text.js`**(워커 사본 `// ===== reco-text (…)`, 버전 `route-v2-2026-10-19s59`): 요청에 선택 값 추가(없으면 s58 과 똑같이 동작). `pickShop:1`+`shopRecent:[이름]` → 쇼핑 시간대에 쇼핑 서버 목록(`shopLoad()` 60초 메모리)에서 `shopPick`(추천 100선)의 위 30개 중 최근 추천하지 않은 것을 씨앗 무작위로 고른다 → 응답 `shopItem:{n,u,i,_cat,_t}`(링크·그림 주소가 http(s) 가 아니면 쓰지 않음), 못 고르면 `shopMiss:true`. `foodPref:'server'`+`loc:{lat,lng}`(역·정류장 좌표 — 집·직장 좌표 아님; 한국 범위 밖이면 무시, 소수 5자리로 다듬음) → 엔진이 맛집 서버(`gildongmu-food /food?r=800&limit=200`, 1.8초 제한, 10분 메모리)에서 받아 그 목록으로 만들고 `foods:[{n,c,a,d}]`(최대 200)로 돌려준다(번호 `placeIdx`·`piIdx` 가 이 목록 순서); 못 받으면 앱이 보낸 `food` 를 쓴다. `recoAlert(body, ext)` 는 여전히 순수(바깥 자원은 `ext` 로 받음), `handleRecoText` 가 필요할 때만(쇼핑 시간대·좌표 있음) 불러오고 `rtxSetLoaders` 로 시험이 가짜를 끼운다.
- **웹 `www/index.html`**: `_arrFireAlert` — 스위치가 켜져 있으면 앱이 맛집을 먼저 받아 기다리지 않고(`_arrEnsureFood` 건너뜀) 바로 `_arrFireAlertGo`. `_rtxPrefetch` 는 서버 목록이 신선하지 않으면 도착지 좌표(`_arrFoodCoord` — 예전 `_arrEnsureFood` 의 좌표 계산을 뽑아냄)를 `loc` 로 보내고 앱이 가진 목록(내장·맛집 탭)은 대신 쓸 것으로 함께 보낸다; 쇼핑 시간대는 앱이 고르지 않고 `pickShop`·`shopRecent`(= `arrShopLog`) 만 보낸다. 응답의 `shopItem` 은 앱이 '최근 추천' 기록(`_arrShopMark`)을 남기고 `_rtxShopPre` 에도 둔다; `foods` 는 모양을 검사해 `_arrFoodCache` 를 채운다(순서가 어긋나면 통째로 쓰지 않고 폴백). `shopMiss` 면 앱이 예전 규칙으로 하나 골라 한 번 더 묻는다. 대기 한도는 목록·상품을 받을 땐 4초(그 밖 2.5초). **폴백**: 엔진이 답을 못 주면(`_RTX.pack` 없음) `_arrFireAlertGo` 가 예전 길(`_arrEnsureFood` 후 예전 본체)로 이어가고, 쉬는 60초 동안은 처음부터 예전 길. 시연 버튼 `_ovlRecoDemo` — 켜져 있으면 `_rtxDemoAd`(같은 `/reco-text` 의 `ad`; 쿠팡은 22시로 시각을 맞춰 `pickShop`)로 줄을 받고, 안 되면 그 종류는 `_ovlAdSample`(예전), 꺼져 있으면 동기 그대로. 카드·엔진 설정 화면 문구 갱신.
- **시험**: `reco_text` 54(상품 고르기: 위 30개 안·씨앗 결정성·최근 피하기·앱이 보낸 상품 우선·목록 없음 shopMiss·이상한 링크·날씨 반영·비쇼핑 시간대 / 가게 목록: 서버 목록 우선·앱 목록 대신·foodPref 없으면 무시·ad 와 번호 일치 / 연결부: 필요할 때만 부름·좌표 다듬기·이상한 좌표 7종·불러오기 예외·op=pip 은 안 부름·옛 앱 요청 그대로) · `reco_rtx.ui` 42(진짜 index.html + 진짜 `handleRecoText`: 기존 대조 전수 그대로 통과 + 서버 목록 없을 때 앱이 기다리지 않고 좌표만 보냄·캐시 채움·기록 · 신선하면 좌표 안 보냄 · 엔진이 못 받으면 앱 목록 · 이상한 목록은 통째로 폴백 · 404/bad 때 예전 길(맛집 받기 1회) · 꺼짐/쉬는 중 예전 길 · 상품은 앱이 안 고르고 기록만 알림→엔진 상품·기록 · shopMiss 때 앱이 한 번만 고름 · 시연 가게/쿠팡/폴백/꺼짐/기능없음).
- **기기 미검증(정직)**: 폰에서 알림이 최대 4초 늦을 수 있는지(엔진이 맛집 서버를 부르는 시간 포함), 엔진이 받아 온 실제 맛집 목록으로 만든 문구·[맛집 보기]가 맞는 가게를 여는지, 쇼핑 서버가 잠깐 안 될 때 shopMiss 폴백이 실제로 자연스러운지. workers.dev 가 샌드박스에서 막혀 실제 서버(쇼핑·맛집)로는 못 봤다. 엔진 쪽 쇼핑 목록은 서버 `/shop` 데이터라 앱에 내장된 목록과 상품이 조금 다를 수 있다(쇼핑 탭 엔진과 같은 정책).
- **개인정보**: 엔진에 새로 가는 것은 도착지 *역·정류장* 좌표와 최근 쿠팡 추천 이름뿐 — 집·직장 좌표는 보내지 않는다(`_homeBriefCoord('dest', 역이름)`·`_arrAlightCoord` 만 사용).
- **알려진 한계(아직 웹인 것)**: 홈 브리핑이 `_arrCx/_arrVar/_ARR_*` 를 직접 쓰는 곳 · AI 위로 문구 요청(`_arrAiCopy`) · 오버레이 새로고침의 `_arrBuildAlert('',…)` 호출은 시연 버튼만 엔진으로 옮김(실제 알림 경로는 이미 엔진) · 맛집 탭 자체의 목록 받기(`_foodServerBase` 계열)는 별개.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s59) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s59` (s53~s58 포함). 설정 탭의 '하차 전 추천 문구를 엔진이 만들기'가 켜져 있으면 쿠팡 상품·가게 목록도 엔진이 한다. 설정 탭 오버레이 시연 버튼으로 줄이 나오는지, 하차 7분 전 알림이 평소보다 눈에 띄게 늦지 않은지 확인.
- **다음 조각 후보**: ① 알림 대상 만들기·추적 흐름 ② 오버레이 보임 시점 ③ 출퇴근 경로 미리 받기(개인 장소 결정 필요) ④ 이후 홈 결과 카드/화면 → MapLibre 지도 → 웹뷰 제거.

## 2026-10-19 엔진 s60 — 5번 5단계 일곱째 조각(알림 대상): 환승 하차역·최종 하차 대상 만들기를 엔진이 한다
- **YJ 지시**: "다음 진행해줘". s59 의 '다음 조각 후보' 중 ① 알림 대상 만들기를 했다. (② 오버레이 보임 시점은 매 틱 동기 판단이라 비동기 엔진에 맞게 별도 설계가 필요해 뒤로 미뤘다 — 아래 '남은 것'.)
- **왜**: 앞 화면 알림 시점은 이미 엔진(`/ride-alert`)이 정하지만, 그 판단의 입력인 '어느 역이 환승 하차역·최종 하차인가'(`window._transitAlertTargets`·`_transitSeqIdx`)는 웹(`_buildTransitAlertTargets`)이 DOM 노드(`_transitNodeData`)에서 만들어 대기 모드(`_ovlStandbyBuild` cfg)와 폴백에 넘겼다. 같은 규칙이 엔진 `raTargets` 에 이미 있어, 웹이 두 번 계산하던 것이다.
- **엔진 `engine/ride-alert.js`**(워커 사본 `// ===== ride-alert (…)`; 버전 `route-v2-2026-10-19s60`): `POST /ride-alert {op:'targets', nodes:[{k,l,n}]}` → `{v:1, op:'targets', targets:[{seqPos,nodeIdx,name,kind:'transfer'|'dest',nextLine?}], seq:[노드 인덱스], nt}`. 알림 판단은 하지 않는다. 노드는 400개까지만 본다. `op` 가 없으면 예전 그대로(알림 판단).
- **웹 `www/index.html`**: 스위치는 새로 만들지 않고 기존 `ra`(`gdm_ra`, '하차·환승 알림 시점을 엔진이 정하기')에 합쳤다 — 카드·엔진 설정 화면 문구에 '어느 역에서 울릴지'를 더했다. `_buildTransitAlertTargets` 는 겉옷: 스위치 켜짐·쉬는 중 아님이면 `_raBuildTargets`(엔진에 노드의 노선·역 이름만 보냄, 좌표 없음; 대상은 답이 온 뒤 채움, 그 전엔 비어 있어 알림 판단은 대상이 온 뒤부터), 아니면 `_buildTransitAlertTargetsLocal`(예전 규칙, 동기). 보낸 알림 기록(`_transitAlertFired`)은 빌드 시작 때 비운다(예전과 같다). **폴백**: 2.5초 무응답·404·오류·이상한 응답(모양·인덱스 범위 검사)이면 `_transitTargetsCompute`(예전 규칙)로 바로 채우고 60초 쉰다; 기다리는 동안 경로(`_transitNodeData`)가 바뀌면 낡은 답은 버린다; 스위치를 끄는 순간 대상이 비어 있으면 예전 규칙으로 채운다. 답이 오면 대기 모드(`_ovlStandbyPush`)에 바로 다시 맡긴다.
- **시험**: `ride_alert` 19(대상 op: 모양·이상한 입력(아주 많은 노드 포함)·예전 계산식 참고 구현과 무작위 경로 3000개가 같음·op 없으면 예전·워커 내장본 포함) · `ride_ra.ui` 33(진짜 index.html: 켜면 엔진이 대상을 만들고 예전 규칙과 같음·좌표 없음 · 대상 오기 전엔 비어 있어 알림 판단을 묻지 않음 → 온 뒤 알림 정상 · 404/bad/모양 이상/인덱스 범위 밖/무응답 폴백 · 경로가 바뀐 낡은 답 무시 · 꺼짐/쉬는 중은 동기 예전 규칙 · 끄는 순간 채움).
- **기기 미검증(정직)**: 폰에서 경로 확정 직후 대상이 늦게(최대 2.5초) 채워져도 첫 알림에 문제가 없는지, 대기 모드(앱을 가렸을 때)가 엔진이 만든 대상으로 같은 시점에 울리는지. workers.dev 가 샌드박스에서 막혀 실제 서버로는 못 봤다.
- **알려진 한계(아직 웹인 것)**: 추적 흐름 조율(`_startTransitGpsTracking`·`_updateTransitGps` — GPS·스크롤·타이머와 얽힌 입출력) · 오버레이 추천 줄 *보임 시점*(`_ovlState` 안, 도착 3분 전~30초 뒤·TTL 25분·닫음 기록 — 매 틱 동기 판단) · 출퇴근 경로 미리 받기(개인 장소 결정 필요) · 홈 브리핑이 `_arrCx` 등을 직접 쓰는 곳 · AI 위로 문구 요청.
- **YJ가 할 일**: Cloudflare route-v2 워커에 `engine/route-v2-worker.ascii.js`(s60) 전체를 붙여 넣고 Deploy → 루트 `version` = `route-v2-2026-10-19s60` (s53~s59 포함). 설정 탭의 '하차·환승 알림 시점을 엔진이 정하기'가 켜져 있으면 대상도 엔진이 만든다 — 경로를 확정하고 환승·하차 알림이 평소처럼 뜨는지 확인.
- **다음 조각 후보**: ① 오버레이 보임 시점(엔진이 '보임 구간'을 절대 시각으로 알려 주고 앱은 그 안인지만 보는 설계) ② 추적 흐름 조율 ③ 출퇴근 경로 미리 받기(개인 장소 결정 필요) ④ 이후 홈 결과 카드/화면 → MapLibre 지도 → 웹뷰 제거.

## 2026-10-19 엔진 s61 — 오버레이 추천 줄 보임 창을 엔진 값으로 · 실기기 문제 수정(홈 입력·단추·키보드) · 도착 :50 / 정차 20초
- **YJ 지시**: "1번 진행해줘"(오버레이 보임 시점) + 실기기 제보 3건: "홈화면 키보드가 안 열려 · 위치감지/경로탐색이 원래 둥글었는데 이상해졌어 · 스크롤하면 잔상(다른 탭도 화면이 깨져)" + "지하철 도착을 확정하는 마커도 20초쯤 빠른 것 같다 · 도착 후 역에 머무는 시간을 20초로 · 기존 규칙을 수정".
- **① 오버레이 추천 줄 보임 창(엔진)**: `engine/ride-eta.js` `rideArrive` 의 `reco` 가 `{fromMs, untilMs, ttlMs}`(7분 전 ~ 도착 30초 뒤, 묵은 추천 25분)를 준다. 앱 `_arrAlightEta`/`_arrHomeEta` 가 이 창을 `reco` 로 실어 `_ovlState` 가 지금 시각이 창 안인지만 비교한다. 창이 없으면(엔진 답 전·옛 응답) 예전 규칙(남은 초)으로 그대로. 한 정거장 전(`_ovlFinLv`)·닫음·정책·끄기·테스트 미리보기는 예전과 같다. 시험: `overlay_reco.ui` 70(남은 시간 9가지가 예전 규칙과 같음·묵은 추천 숨김·창 우선·이상한 창 폴백), `ride_eta` ttlMs.
- **② 홈 입력줄 단추 모양(네이티브)**: 홈 입력줄은 칸 모서리 `r:0`(네모)인데 단추도 같은 값을 써서 네모가 됐다 → `ScreenView.drawInbar` 단추 둥글기를 `r>0 ? r : 9`(웹과 같은 9)로. 
- **③ 키보드(네이티브 `ScreenView`)**: 정확한 원인은 못 찾았다(실기기에서만 보임 — 샌드박스에 안드로이드 없음). 방어 3가지: 편집 시작 직후 키보드 올리기를 배치 뒤에도 두 번 더 시도(`kbSoon`) · 시작 500ms 안에 포커스가 잠깐 빠지면 되찾음 · 시작 600ms 안엔 '화면 밖'이라며 편집을 닫지 않음. **실기기 확인 필요.**
- **④ 실험 카드 한 번 끄기**: 위 세 가지가 '네이티브 경로 입력(실험)' 카드에서 나와, 이 빌드에서 한 번만 `gdm_scrh_on` 을 꺼 웹 카드(예전 모습)로 돌려놓는다(표시 `gdm_scrh_mig1`). 설정에서 다시 켜 볼 수 있다. 시험 `screen_home_js.ui` 13.
- **⑤ 스크롤 잔상·화면 깨짐**: **원인 미확인.** 사진(홈·커뮤니티 설정)에서 글자가 위아래로 겹쳐 보이는 곳은 모두 네이티브 화면/영역이 웹 위에 얹힌 곳이다. 네이티브 화면은 스크롤 중 웹 쪽이 숨겼다 보였다 하며 따라가는데(`_scrKit.tick` 60~200ms·영역 `wake`), 그 사이 겹쳐 보이는 것으로 의심. 코드로는 재현 못 함 → YJ 가 설정의 네이티브 스위치(경로 입력·게시판·실시간소통·탭 막대·뉴스·설정·맛집·쇼핑·경로 화면)를 하나씩 끄며 어느 것을 끄면 사라지는지 알려 주면 좁힌다.
- **⑥ 도착·정차 규칙(엔진 `RIDE_ETA_DEFAULTS`)**: `planSecOffset` 30→**50**(06:38 → 06:38:50 에 도착으로 확정; 화면 시각은 여전히 06:38) · `stopDwellSec` 12→**20** · `markerDwellSec` 12→**20**. 웹 폴백 `_RT_NOCOVER_DWELL_MIN` 0.2→20/60. 시험 `ride_eta` 97 갱신. '20초 빠르다'는 도착 확정 시각(:30)이 실제 도착보다 이르다는 뜻으로 읽어 +20초로 옮겼다 — 아니면 `planSecOffset` 한 숫자만 바꾸면 된다.
- **YJ가 할 일**: 워커에 `engine/route-v2-worker.ascii.js`(s61) 붙여 넣고 Deploy → `version` = `route-v2-2026-10-19s61`. 새 APK 로 ①~④ 확인(홈 카드는 웹 카드로 보임 · 실험을 다시 켜면 단추 둥글기·키보드 확인).
- **기기 미검증**: 모두. 특히 ③ 키보드와 ⑤ 잔상.

## 2026-10-19 엔진 s62 — 오버레이 하단 줄 깜박임 · 네이티브 경로 화면 스크롤 잔상 · 버스 정류장 새로고침
- **YJ 제보 3건**: ① "도착 즈음 나오는 오버레이가 금방 사라져 · 추천문구도 앱은 나오는데 오버레이는 안 나오거나 빨리 사라져 · 하단문구가 계속 사라졌다 나왔다 해" ② "네이티브 경로 화면을 켜면 나오는 스크롤 잔상도 해결해줘" ③ "버스정류장이 계속 새로고침돼서 볼 수가 없어 · 현재 위치가 이전 조회 대비 100m 미만이면 재조회하지 마 · 시간이 바뀌는 건 계속 새로고침하지 말고 시간만 조용히 바꿔".
- **① 오버레이 하단 줄(추천 · 내릴 준비)**: **정확한 원인은 못 찾았다**(실기기 값이 필요). 확인한 것: 추천 줄은 `_ovlFinLv !== 1`(한 정거장 전이 아닐 때)이고 엔진 창 안일 때만, 한 정거장 전이면 같은 자리에 내릴 준비 줄이 대신 뜬다 → 두 줄이 한 자리를 번갈아 쓰고, 진행 칸(`_pipHereIdx`)·승차 판정이 흔들리면 번갈아 깜박일 수 있다. 추천이 하차 7분 전이 아니라 3분 전쯤 늦게 만들어지는 것도 보였다(사진: 알림 '하차 3분 전') — 늦게 만들어지면 이미 한 정거장 전이라 오버레이엔 내릴 준비만 뜬다. 이것도 원인 미확인.
  - **보강(엔진 `rideArrive`)**: `reco.holdMs`(기본 30초, `ARRIVE_DEFAULTS.rowHoldSec`). **앱 `_ovlLines`**: 한 번 보인 줄은 마지막으로 보인 뒤 holdMs 동안 그대로 둔다(우선순위 내릴 준비 > 추천 > 없음, 낮은 줄로 내려가는 것만 붙잡음 · 올라가는 건 즉시). [확인]으로 닫은 추천·기능 끔·앱 종료 예약 시각 이후엔 붙잡지 않는다. 엔진 답에 holdMs 가 없으면(옛 엔진) 예전과 같다. 끄기 `window._ovlRowHoldOff = true`.
  - **진단**: 줄이 바뀔 때마다 설정 > 진단에 `하단줄` 로그(전→후 · 진행칸 · 한정거장전 · 남은초 · 창 안/밖)를 남긴다 — 또 깜박이면 이 로그로 원인을 가린다.
- **② 스크롤 잔상(웹 `www/index.html`, 네이티브 영역 팩토리)**: 확인한 원인 후보 2개를 고쳤다 — (a) 예전엔 네이티브를 숨기기 *전에* 웹 글자를 먼저 되돌려서, 비동기 `hide` 가 끝나기까지 1~3프레임 동안 '옛 자리 네이티브 글자 + 스크롤된 웹 글자'가 겹쳤다 → 이제 `P.hide` 가 끝난 뒤(`done`)에 웹 글자를 되돌린다(겹침 대신 한두 프레임 글자가 빈다) · `webSync` 도 갱신·숨김 중엔 웹을 되돌리지 않는다. (b) 스크롤 이벤트 → rAF → tick 비교 → 숨김까지 늦던 것을, 떠 있는 영역은 스크롤 이벤트 안에서 곧바로 `hideNow()`(문서 스크롤 · 영역이 든 요소 스크롤; 가로 스크롤 요소 `scrollEl` 자신은 제외). 끄기 `window._htlHideOrderOff`(예전 순서) · `window._htlHideNowOff`. **기기 미검증** — 이게 진짜 원인인지는 폰에서 확인해야 한다. 안 고쳐졌으면 스위치를 끄고 쓰게 하고(`gdm_htl_on` 기본 꺼짐), 어느 화면에서 어떻게 겹치는지 영상이 필요하다.
- **③ 버스 정류장(웹)**: 새로고침처럼 보이던 두 원인을 고쳤다 — (a) 도착 갱신이 '내 정류장만(partial)' → '이웃 병합(최종)' 두 번 그리는데, 노선이 더 적은 partial 을 '구성이 바뀜'으로 보고 줄을 허물고 펼침 애니메이션·'방향 확인 중…'으로 다시 만들었다 → 이미 줄이 있는 카드는 partial 에서 구조를 건드리지 않고 시간만 제자리 갱신, 최종에서 구성이 정말 바뀌어도 애니메이션 없이·방향 글자 유지(`card._dirTxt`)로 조용히. (b) 주변 정류장: 화면에 목록이 있으면 다시 그리지 않고(🔄 force 제외), 기준 위치는 *화면에 그린* 자리(`_busNearShownPos`), **100m 미만이면 60초가 지나도 재조회하지 않고** 도착 시간만 갱신(`_BUS_MOVE_M` 150→100 · `_busCoordClose` 200→100 · 탭 복귀 250→100). 끄기 `window._busQuietOff = true`.
- **시험**: `ride_eta` 97(holdMs) · `overlay_reco.ui` 76(⑥ 하단 줄 붙잡기 6건) · `htl_native_js.ui` 37(⑤-3 잔상 2건) · `bus_quiet.ui` 6(새 파일; 옛 코드에선 4건 실패 확인).
- **YJ가 할 일**: 워커에 `engine/route-v2-worker.ascii.js`(s62) 붙여 넣고 Deploy → `version` = `route-v2-2026-10-19s62`(s53~s61 포함). 새 앱에서 ② 네이티브 경로 화면을 켜고 스크롤 잔상, ③ 버스 탭 새로고침, ① 도착 즈음 하단 줄을 확인.
- **기기 미검증**: ①②③ 전부. 특히 ① 은 원인 미확인(보강만).

## 2026-10-19 엔진 s63 — 네이티브화 4단계 첫 조각: 저녁·야식·쇼핑 'AI 위로 문구'를 엔진이 받아 끼운다
- **옮긴 것**: 예전엔 앱(`_arrAiCopy`)이 AI 서버(`/ai-talk` · `nightsnack`)에서 한 줄을 받아 검사(60자 이하 · 정치/분쟁 금지어)하고 본문 네 번째 줄에 조사를 맞춰 끼운 뒤 작은 화면 문구를 엔진에 다시 물었다(왕복 2번 + 앱 계산). 이제 앱이 `/reco-text` 에 `aiCopy:1` 만 얹어 보내면(저녁·야식·쇼핑, 상황 문구가 약할 때 = `hookStrong` 아님, 본문 4줄 이상) 엔진이 AI 서버에서 받아(2.5초 제한) 같은 검사를 하고 끼운 뒤 **작은 화면 문구·오버레이 줄까지 그 본문으로** 한 번에 돌려준다(같은 씨앗 → 나머지는 그대로). 엔진 `engine/reco-text.js`: `rtxAiClean` · `rtxLoadAi` · `rtxAiSubject` · 로더 `ai`(시험용 주입) · 응답 `aiTried:true`(받아 보았다) / `ai:true`(끼웠다).
- **앱(`www/index.html`)**: `_rtxPrefetch` 가 저녁·야식·쇼핑에 `aiCopy:1`(대기 +3초) · `_rtxUnpack` 은 `ai` 키만 빼고 `aiTried` 는 남김 · `_arrFireAlertNow` 는 `a.aiTried===true` 면 웹 `_arrAiCopy` 와 pip 재요청을 건너뛴다. **폴백**: 엔진이 꺼졌거나 실패·옛 엔진(aiTried 없음)이면 예전 웹 길(`_arrAiCopy`) 그대로. 끄기 `window._rtxAiOff = true`.
- **엔진이 AI 를 못 받은 경우**: 본문은 AI 줄 없이 그대로 + `aiTried:true` (앱이 또 부르지 않는다 — 같은 서버를 두 번 두드려 봐야 같은 결과).
- **시험**: `reco_text` 에 ⑦ 구간(rtxAiClean · 끼우기 · 결정성 · hookStrong 제외 · 연결부 aiCopy · 실패 5종) · `reco_rtx.ui` 에 s63 5건(엔진이 받음 · 못 받음 · 점심 제외 · 옛 엔진 · 끄기).
- **YJ가 할 일**: `engine/route-v2-worker.ascii.js`(s63) Deploy → `version` = `route-v2-2026-10-19s63`. 저녁/야식 도착 알림에 AI 한 줄이 들어가는지 확인.
- **기기 미검증**: 전부(웹 시험은 가짜 AI 서버로만).

## 2026-10-19 엔진 s64 — 네이티브화 4단계 둘째 조각: 출퇴근 경로 '미리 받기' 때를 엔진이 정한다
- **YJ 지시**: "다음 네이티브 진행해줘" → 남은 후보 중 '출퇴근 경로 미리 받기 판단'(개인 장소 문제는 *시각만* 엔진에 보내기로 해서 해결).
- **옮긴 것**: 예전엔 웹 `_commutePrefetch` 가 '지금이 출근/퇴근 시각의 -45분 ~ +20분인가 · 설정한 요일인가 · 같은 구간을 20분 안에 이미 받았나'를 정했다. 이제 설정 스위치 `gdm_cmw`(출퇴근 브리핑 시각을 엔진이 정하기; 같은 스위치)가 켜져 있으면 엔진 `/commute-alarm` `op:'pre'`(`cmPreDue` · `engine/commute-alarm.js`)가 `due:['morn','eve']` 를 돌려준다. 앱은 due 순서대로 **저장된 장소(좌표)가 있는 첫 구간만** 받는다(한 번에 한 구간 — 예전과 같다).
- **엔진에 가는 것**: `nowMs · morn · eve · days · ageMorn · ageEve`(그 구간을 마지막으로 받은 지 몇 ms; 없으면 null) — **집·회사 이름과 좌표는 가지 않는다**(경로 요청은 예전처럼 앱이 직접). 앱에 남은 것: 온라인/데이터 절약/화면 숨김/진행 중 같은 기기 상태 검사 · 장소 조회 · 받은 시각 기록 · 실제 경로 요청.
- **폴백(자동)**: 스위치 꺼짐 · 엔진 응답 없음(2.5초)·오류·이상한 응답 → 예전 규칙(`_cmPreDueLocal`)으로 바로 정하고 60초는 엔진에 묻지 않는다(브리핑 시각 판단과 같은 쉬기 상태 공유). 카드 문구는 그대로(엔진 설정 화면과 같아야 해서) — 응답 횟수에만 포함.
- **시험**: `commute_alarm` 21(예전 웹 규칙 얼린 사본과 5천 조합 대조 · 자정 넘김 · 20분 경계) · `commute_cmw.ui` 30(새 구간 8건: 꺼짐 · 39시각×4설정 대조 · 엔진에 장소 안 감 · 20분 중복 · 장소 없음 · 404/bad/무응답 폴백).
- **YJ가 할 일**: `engine/route-v2-worker.ascii.js`(s64) Deploy → `version` = `route-v2-2026-10-19s64`(s63 포함). 설정 > '출퇴근 브리핑 시각을 엔진이 정하기'를 켠 상태에서 출근 45분 전쯤 미리 받기가 도는지(`window._cmPf.last` — 개발자 콘솔에서만 보임; 설정 진단에는 아직 안 나옴).
- **기기 미검증**: 전부(웹 시험은 가짜 경로 요청으로).

## 2026-10-19 엔진 s65 — 네이티브화 4단계 셋째 조각: 홈 'AI 승무원' 브리핑 문장을 엔진이 만든다 (새 스위치 `gdm_e2`)
- **YJ 지시**: "일단 다 하고 확인하고 수정하자. 남은 네이티브화해줘. 모든 계산은 엔진이 앱은 그림그리기만" → 남은 계산을 한꺼번에 옮기고, 끝난 뒤 YJ와 확인·수정 단계.
- **새 공용 스위치**: 설정 '남은 계산을 엔진이 하기'(`gdm_e2`, 기본 꺼짐 · `_e2On/_e2Use/_e2Ask`). s65 이후 조각은 모두 이 한 스위치 아래에 둔다. 엔진에 물을 수 없으면(응답 없음 2.5초·오류·이상한 응답) 예전 웹 방식으로 바로 이어가고 60초 쉰다.
- **옮긴 것**: 홈 맨 위 AI 승무원 카드의 문장(소요시간 · 환승 안내[버스 첫 구간·환승 횟수·장거리] · 도착 시각/노선도 다음 열차·막차 후 첫차 · 혼잡 한마디 · 날씨·준비물 · 목적지 미설정 · 마무리 문구)을 엔진 `/home-brief`(`engine/home-brief.js` `homeBrief`)가 만든다. 앱은 '지금 상태'(출발/도착 이름 · 시 · 혼잡도 · 휴일 · 소요 · 날씨 · 경로 구간 · 다음 열차 · 난수 하나)만 보내고, 돌아온 조각(`{b}` 굵게 · `{stn}` 역 배지 · `{ln}` 노선 배지 · `{id}` 갱신용 칸)을 색 배지·굵은 글씨로 그리기만 한다(`_hbInput/_hbGood/_hbRender`). 으로/로 조사 · 문장 순서 · 문턱값은 모두 엔진.
- **폴백**: 스위치 꺼짐 · 엔진 실패 → 예전 문장 만들기(`buildLocal`) 그대로. 비상 끄기 `window._hbeOff=true`. 더 최신 브리핑이 오면 늦은 답은 버린다(`_homeWxSeq`).
- **시험**: `home_brief`(엔진 20) · `home_brief_e2.ui`(26: 꺼짐/켜짐 카드 HTML 이 글자 하나까지 같음[경로 종류×시간대×날씨 54 + 노선도 6 + 특수 7] · 엔진에 보내는 값은 상태만 · 404/bad/무응답/쉬기/_hbeOff/늦은 답 폐기) · `settings_engine` 78(본문 높이 상한 6000→7000, 카드가 늘어서).
- **기기 미검증**: 전부.

## 2026-10-19 엔진 s66 — 네이티브화 4단계 넷째 조각: 경로 결과 정리(겹침 정리 · 탭 대표 · 왜 이 경로 · 승차/대기/도보 나눔)를 엔진이 한다
- **옮긴 것**: 경로 응답을 받은 웹이 하던 `_pathSig/_dedupPaths`(같은 노선·승하차는 하나 · 더 짧은 쪽 · 탭 합치기 · 소요/환승/종류 같은 것 제거) · `_routeWhyText`('가장 빨리 도착하는 경로예요…') · `_routeTimeSplit/_routeSplitText`('전체 N분 · 승차 · 대기 · 도보·환승')를 엔진 `engine/route-view.js`(`rvAnnotate`)가 같은 규칙으로 한다. **응답 시간 늘지 않음**: 별도 왕복 없이 같은 경로 응답에 `result.rv` 로 실린다(요청에 `&rv=1` 이 있을 때만; 스위치 `gdm_e2` 가 켜지면 앱이 붙인다). 엔진은 `ntAttachAll` 뒤에 돌아 환승 대기 정보가 붙은 값으로 나눈다.
- **앱**: `_rvApply`(맞는 모양일 때만: v=1 · 경로 수 일치 · 번호 범위/중복 · 탭 배열 · 문장 문자열) → 엔진이 남긴 번호 순서대로 고르고 `info._tabs/_rvWhy/_rvSplit` 를 채운다. 경로 객체의 `why`/`rvSplit` 으로 그리기(`_renderSplitRow`)는 엔진 값 그대로(총 소요가 지금 보이는 값과 같을 때만 — 타임라인 보정으로 달라졌으면 예전 계산). **폴백**: 스위치 꺼짐 · rv 없음(옛 엔진) · 이상한 rv → 예전 방식(`_dedupPaths` · `_routeWhyText` · `_routeTimeSplit`) 그대로.
- **시험**: `route_view`(엔진 8) · `route_view_rv.ui`(7: 무작위 경로 묶음 600개를 진짜 예전 웹 함수와 엔진에 똑같이 태워 남는 경로·탭·why·나눔이 같음 · `_rvApply` 거절 12종 · 그리기) · `route_view_e2e.ui`(4: 진짜 탐색 흐름 끝까지 — 꺼짐/켜짐/옛 엔진 세 경우 결과 동일, 요청에 rv=1 은 켜짐에서만).
- **YJ가 할 일**: `engine/route-v2-worker.ascii.js`(s66) Deploy → `version` = `route-v2-2026-10-19s66`(s63~s65 포함). 설정 > '남은 계산을 엔진이 하기'를 켜고 홈 AI 브리핑 문장 · 경로 결과 줄(전체 N분 · 승차/대기)이 평소와 같은지 확인.
- **기기 미검증**: 전부(진짜 Worker 의 `rv=1` 응답은 배포 뒤에 처음 실물로 돈다 — 시험은 같은 모듈을 가짜 서버에 태워 확인).
- **아직 앱에 남은 계산(다음 조각 후보)**: `_svcCheck`(운행종료 판단) · `_depCompareStart` · `_trkSubConfirmed/_trkApply` 카운터 · 오버레이 단계/남은 역 계산 · 승차 판정 · 버스 화면 묶음 · 쇼핑/맛집 점수.

## 2026-10-19 엔진 s67 — 칩(호선·카테고리·탭)을 눌러도 기다리지 않게: 엔진이 모든 칩 화면을 한 번에 계산해 보내고, 앱은 받아 둔 화면만 그린다
- **문제(YJ 보고)**: 네이티브로 바꾼 뒤 실시간 소통 호선 칩 · 도착역 맛집 칩 · 뉴스 카테고리 칩을 누를 때마다 엔진 왕복을 기다려 느렸다(칩마다 목록 전체를 엔진에 보내 새 화면을 받는 구조).
- **고침(규칙 그대로: 계산은 엔진, 앱은 그림만)**: 요청에 `alts` 를 실을 수 있다. 엔진이 `out.alts[칩]` 에 칩별 전체 화면을 같이 계산해 돌려주고, 앱은 각 화면을 "그 칩을 눌렀을 때 보냈을 요청의 해시(`fk`)"로 메모에 넣는다 → 칩 탭은 메모 적중(**네트워크 0회**). 앱은 플러그인에 넘기기 전에 `alts` 를 지운다. `alts` 가 없으면(옛 엔진) 예전 탭마다 요청하는 길 그대로.
  - 뉴스 `alts:'chips'` → `newsScreens`(카테고리 전부, 최대 12) · 맛집 `alts:'chips'` → `foodScreens`(최대 12) · 탭 막대 `alts:'tabs'` → `tabsScreens`(탭 전부, 현재 배지 유지) · 실시간 소통은 이미 받아 둔 방만 `alts:{호선:{f,d}}`(방 8개까지, 요청 본문 400000바이트 넘으면 중단, 이미 메모에 있으면 생략) → `chatScreens`(최대 24). 첫 응답 한 번에 첫 화면 + 나머지 칩 화면이 같이 온다.
  - 앱 `www/index.html`: 뉴스/맛집/`_scrKit`/채팅/탭의 `request()` 가 `post`(alts 포함 본문)·`fkOf`/`fkChip`/`altFkOf` 를 돌려주고 `splitAlts` 가 메모에 채운다. 이미 채운 키는 `S.altDone` 으로 다시 안 보냄. 메모 상한 24.
- **같이 들어간 길찾기 고침(엔진 route-v2 s40, 이 파일에 포함)**: '왜 다르지'(부평→두정이 카카오와 다름) — 급행 쌍 간선이 서로 독립이라 용산급행으로 신길까지 갔다가 천안급행으로 되돌아오는 길이 구로에서 기다리는 길과 시간이 같아 뽑히던 문제. ① 같은 선로를 되돌아가는 연결 금지(`trackEnds`) ② 급행→급행 갈아타기(5분 넘게 기다림)도 환승 1회로 센다. 라이브 D1 자료로 로컬 재현해 확인(평일 18:46 최소환승에서 더 이상 안 돈다). 회귀 시험 `route-v2/test/transfers.test.js`(옛 엔진은 가→다→나로 되돌아와 실패, 새 엔진 통과). route-v2 저장소 `8a74ee8`. 같은 시기 s37(같은 노선 일반↔급행 갈아타기도 환승 비용·횟수) · s38(급행 사이 중간역 되살림) · s39(전체 노선 점검: 4호선 초지·경춘선 광운대 복구)도 HANDOFF 에 따로 안 적혀 있었다 — 위 세 조각이 앱 워커에도 이미 들어 있다.
- **시험**: `news_engine` 130 · `food_engine` 111 · `chat_engine` 83 · `tabs_engine` 39 · `screen_news_js.ui` 28 · `screen_food_js.ui` 29 · `screen_bct_js.ui` 21 모두 통과(가짜 엔진이 alts 를 돌려주는 UI 시험: 칩 탭 = 요청 0회 · 옛 엔진 폴백 · 오래된 데이터 · 방 왔다갔다). `scene`/`widget_say` 의 1건 실패는 s67 이전부터 있던 것(옛 엔진도 같음).
- **YJ가 할 일**: `engine/route-v2-worker.ascii.js`(s67) 를 붙여 넣고 Deploy → `version` = `route-v2-2026-10-19s67`. (앱 APK 도 새로 빌드해야 칩 즉시 전환이 된다. 엔진만 올리면 옛 앱은 그대로, 앱만 올리고 엔진이 옛것이면 예전처럼 탭마다 요청.)
- **기기 미검증(전부)**: 첫 응답에 화면이 여러 개 실려 커진다(뉴스 8 · 맛집 6 · 탭 5 · 채팅 받은 방) — LTE 에서 첫 로딩이 얼마나 늘었는지 **재 보지 않았다**. 크게 느리면 `NW_ALTS_MAX`/`FOOD_ALTS_MAX`/`CHT_ALTS_MAX` 를 줄이거나 첫 화면만 먼저 보내고 나머지를 두 번째 요청으로 미룬다. 실시간 소통은 아직 안 받은 방은 미리 못 채운다(엔진이 방 내용을 가진 게 아니라 앱이 가진 목록을 보내는 구조 — 방 목록이 엔진 쪽 저장소로 가면 `alts:'chips'` 로 바꿀 수 있다).
- **이 s67 코드는 이전 클로드의 중단된 작업을 같은 설계로 다시 만든 것**(그 작업물은 저장소에 없었다).

## 2026-10-19 엔진 s68 — 네이티브화: 설정의 웹 카드 시트 6개를 엔진이 구성한 네이티브 하위 화면으로 (출퇴근 브리핑 · 캐릭터 시계 위젯 · 하차 5분 전 추천 시험 · 다른 앱 위에 표시 · 개발자 도구 · 갤럭시 절전)
- **YJ 지시**: "다음 네이티브 진행해줘. 목표는 100%네이티브 현기능 100%구현. 모든 계산은 엔진이 앱은 그림만 그린다 규칙 절대지켜."
- **옮긴 것**: 설정 첫 화면에서 '웹 카드 시트'로 열리던 6개 카드가 이제 네이티브 하위 화면이다. 제목·문장·요일 칸·시각·안내·경고·남은 시간 문구는 전부 엔진(`engine/settings.js` `settingsPageScreen`)이 만들고, 앱은 **기기 사실(`f.pf`)만** 읽어 보낸다(켜짐·저장값·읽은 숫자·입력칸 글자). 같은 입력 → 같은 출력.
  - 요청: `?cap=8&p=<sam|ovl|dev|arr|gw|cm>&f={"pf":{...}}`. 첫 화면(설정 루트)도 cap 8 로 요청하면 카드 행이 `pg.<이름>` 호출이 된다(cap 3 이하는 예전 그대로 `web` 행동).
  - 출퇴근 브리핑은 하위의 하위 화면 둘이 더 있다: 시각 고르기(`sub:'tp'`: 오전/오후 · 1~12시 · 5분 단위 칸) · 장소 고르기(`sub:'pick'`: 입력칸 + 직접 저장/지우기/취소 + 내 장소·버스 정류장 후보 `pk.u.N`/`pk.b.N`). 뒤로 단추는 '‹ 출퇴근 브리핑 알림'.
- **엔진/화면 규격 변경**: 새 노드 `row`(칸 1~8개를 가로로 같은 너비 · 칸은 button/box/text만 · `gap`) — `ScreenCore.java`(검증·배치) · `ScreenJvmTest` 277 통과. **새 APK 필요**: 플러그인 `status` 가 `cap:8` 을 돌려주고(`ScreenNativePlugin.java`), 웹이 첫 요청 전에 한 번 읽어 cap 8 일 때만 `cap=8&p=` 로 요청한다. 옛 APK(cap 없음)는 cap 3 → 설정 카드 행이 예전 웹 카드 시트 그대로(시험 있음).
- **앱(`www/index.html` `_scrSet`)**: `pgCall`(허용 목록 정규식만: `pg.* sam.open bat.req ovl.diag pf.live pf.rec dev.start.<모드> dev.stop arr.t.<종류> arr.demo arr.stat gw.add.<k> gw.roam.dn|up cm.day.N cm.preset.* cm.test cm.tp.* cm.pick.* tp.* pk.*`)가 **기존 웹 함수를 그대로 부른다**(`_cmDayToggle` `_cmSaveTimes` `_gwAdd` `_gwRoamSet` `_ovlTestStart` `_arrTestUI` `_samOpen` `_batRequest` …) → 기능 100% 유지. 스위치 `set cm`/`set ovl`. 입력칸 `cmq` 글자는 `text` 이벤트로 받아 버스 정류장 검색(350ms) → 후보 이름만 엔진에 보낸다. 안드로이드 뒤로가기는 시각/장소 고르기 → 그 화면 → 설정 순서로 한 단계씩.
- **폴백(자동)**: 엔진이 옛 버전이라 `info.page` 가 다르거나, 응답이 없거나, 틀린 모양이면 → 예전 웹 카드 시트(`openSheet`)로 연다. 더 새 요청에 밀려 버려진 응답은 폴백으로 치지 않는다(시험에서 잡은 버그).
- **시험**: `settings_engine` 180(새 ⑦: cap 문지기 · 화면별 모양/이모지 없음/결정성 · 행동 허용 목록 · ScreenCheck 검증 20건 · 웹 문구와 같음 · 워커 끝에서 끝) · `ScreenJvmTest` 277 · `screen_native` 13 · `screen_set_js.ui` 45(새 ⑥ 18건: 옛 APK cap 3 유지 포함 ·: 열기·요일·시각 고르기[확인/취소]·장소 고르기[저장/지우기/취소]·모르는 행동 무시·뒤로·6개 화면의 기존 웹 함수 호출·옛 엔진/다운 폴백).
- **YJ가 할 일**: ① `engine/route-v2-worker.ascii.js`(s68) 붙여 넣고 Deploy → `version` = `route-v2-2026-10-19s68`(s67 포함). ② **새 APK 빌드**(CI) — `row` 노드 때문. ③ 설정 > '네이티브 설정 화면'을 켠 상태에서 6개 카드 행을 눌러 본다.
- **기기 미검증(전부)**: ① 안드로이드에서 `row` 단추 그림(칸 너비·글자 잘림) ② 스크롤 안의 입력칸(`cmq`)에서 키보드가 올라올 때 ③ 시각 고르기는 슬라이더 대신 5분 단위 칸(스테퍼) ④ 진단창(`_ovlDiagShow`)·예전 장소 팝업(`_pickPop`)은 **여전히 웹 팝업**이라 뜨는 동안 네이티브를 숨긴다 ⑤ 갤럭시 절전 상태 읽기(`backgroundStatus`)는 실기기 값.
- **아직 100% 네이티브가 아닌 것(정직하게)**: 홈 경로 결과 카드 · 커뮤니티 칩 줄 · 글쓰기 시트/팝업 · 데이터 계층(경로·도착 데이터 로딩). 이 조각은 설정 화면 안의 마지막 웹 시트만 옮겼다.

## 2026-10-19 엔진 s69 — 네이티브화: 커뮤니티 맨 위 칩 줄(실시간소통 · 게시판 · 뉴스 · 설정)을 엔진이 구성
- **YJ 지시**: "계속 진행해줘"(s68 이어서) — 남은 웹 조각 중 커뮤니티 칩 줄. 새 설정 스위치 `네이티브 커뮤니티 칩 줄`(`scrq`, 기본 꺼짐).
- **엔진**(`engine/cchips.js` + `cchips-worker.js`, `POST /screen/cchips`, 내장 블록 `CCHIPS`): `{cap:6, f:{mode:'chat'|'board'|'news'|'set'}, alts:'chips'}` → 칩 네 개(순서·글자·켜진 칸·실시간소통 켜졌을 때 빨강)를 `head` 의 `chips` 한 줄로. 글자는 웹 칩과 같고 **이모지만 뺐다**(새 네이티브 화면 규칙). `alts:'chips'` 로 네 칸 화면을 한 번에 받아 칩을 눌러도 요청 없이 올린다(s67 방식).
- **앱**(`www/index.html` `_scrCchips`, 공용 틀 `_scrKit`): `#filterRow` 위를 덮는다. 켜진 칸은 웹 칩의 `.on` 위치로 읽고(`sig` 로 400ms 마다 확인 → 다른 곳이 `showChatTab` 등을 불러도 따라간다), 눌림 `cc.chat|board|news|set` 은 예전 `showChatTab`/`filterCat`/`showSettingsTab` 을 그대로 부른다. 커뮤니티 탭이 열릴 때 `switchTab` 이 `kick()` 한다.
- **폴백**: 스위치 꺼짐·플러그인 없음·엔진 실패·플러그인 오류 → 웹 칩 줄(기존 그대로, 계속 눌린다).
- **시험**: `cchips_engine` 29(웹 칩 글자 대조·cap·검증기·워커 내장·워커 끝에서 끝까지·alts) · `screen_cchips_js.ui` 12(꺼짐/없음 무호출·show+사각형·칩 4종·무시·웹 쪽 변경 따라감·탭 이동·폴백·스위치) · `settings_engine` 181(`scrq` 설명 웹=엔진) · CI 매트릭스에 2개 추가.
- **YJ가 할 일**: `engine/route-v2-worker.ascii.js`(s69) Deploy → `version` = `route-v2-2026-10-19s69`(s68 포함). APK 는 s68 때 새로 빌드했다면 그대로 쓰면 된다(새 노드 없음, 기존 `chips`). 설정 > '네이티브 커뮤니티 칩 줄'을 켠다.
- **기기 미검증**: 네이티브 칩 줄이 웹 칩 줄 높이(≈29)와 같은지 · 글자 크기(웹 11 → 네이티브 12) · 가로 스크롤 필요 여부(칩 4개라 폭은 충분).

## 2026-10-19 엔진 s70 — 네이티브화: 커뮤니티 '제보 글쓰기' 시트를 엔진이 구성 + CI 실패(HOME_STNS 이름 충돌) 수리
- **CI 수리**: s68/s69 빌드가 `home_engine` 의 '다른 엔진과 이름이 겹치지 않는다' 에서 실패했다. 원인 = `engine/settings.js` 의 `var HOME_STNS;` 가 `home-stations.js` 와 워커 안에서 겹침. `settingsStns()`(전역이 있으면 그걸, 노드에서는 require)로 바꿔 해결. 같은 때 `screen_native_js.ui`(테마 팔레트 update) 가 #1197 에서만 한 번 실패 — #1198 에서는 통과, 로컬 29/29 → CI 부하로 인한 일시 실패로 본다(다시 나오면 조사).
- **YJ 지시**: "계속 진행해줘" — 남은 웹 조각 중 글쓰기 시트. 새 설정 스위치 `네이티브 글쓰기 시트`(`scrw`, 기본 꺼짐).
- **엔진**(`engine/write.js` + `write-worker.js`, `POST /screen/write`, 내장 블록 `WRITE`): `{cap:9, f:{rc, err, busy, t, b}}` → 제목 줄('제보 글쓰기' + 닫기) · 카테고리 · 현장제보 횟수 안내 · 안내 빨간 상자(이모지 제거) · 제목 입력칸 · 여러 줄 내용 입력칸(`multi`) · 등록 단추('등록 중...' 포함). 계산(횟수 문구·단추 글)은 전부 엔진.
- **화면 규격 변경(새 APK 필요)**: `field` 노드에 `multi`(여러 줄), `maxlen` ≤ 1000, `value` ≤ 1000자, `h` ≤ 160. `ScreenCore.java`(검증) · `ScreenView.java`(`drawFieldLines`, 편집기 여러 줄) · 플러그인 `status` 가 `cap` 9 를 돌려준다. 웹은 `cap>=9` 일 때만 요청한다(옛 APK 는 웹 시트 그대로). `ScreenJvmTest` 282 통과.
- **앱**(`www/index.html` `_scrWrite`): `#wsheet` 위를 덮되 하단 탭바 위까지만(탭바가 시트 아래쪽을 덮고 있어 그대로 두면 '가려짐'으로 보류됨 — 시험으로 잡은 버그). 네이티브가 맡는 동안 웹 시트 속은 숨김(`scrw-own`, 자리는 그대로). `wr.submit` → 입력칸 글을 웹 입력칸에 옮겨 `submitPost`(욕설 거르기·서버 등록·포인트는 웹 그대로), 결과 토스트는 등록이 끝날 때까지 기기 토스트로, 성공이면 네이티브 입력칸도 `setField` 로 비운다. `wr.close` → `closeWrite`.
- **버린 것**: 웹의 '호선 선택(wLine)' 은 아무 데서도 읽지 않아 옮기지 않았다. 카테고리는 '잡담' 하나.
- **시험**: `write_engine` 35 · `screen_write_js.ui` 13 · `ScreenJvmTest` 282 · `screen_native` 13 · `screen_cchips_js.ui` 12 · `screen_bct_js.ui` 21 · `home_engine` 70 통과. CI 행렬에 `write_engine`, `screen_write_js.ui` 추가.
- **YJ가 할 일**: ① `engine/route-v2-worker.ascii.js`(s70) 붙여 넣고 Deploy → `version` = `route-v2-2026-10-19s70`. ② **새 APK 빌드**(Java 변경: 여러 줄 field · cap 9). ③ 설정 > '네이티브 글쓰기 시트' 켜고 확인.
- **기기 미검증(전부, Java 는 CI 컴파일로만 확인됨)**: 여러 줄 입력칸 그리기·타이핑·줄바꿈 · 키보드가 올라올 때 시트 사각형 · 웹 시트 속 숨김 · 토스트 라우팅 · 등록 뒤 입력칸 비우기.
- **아직 100% 네이티브가 아닌 것**: 홈 경로 결과 카드 · 글쓰기 뒤 팝업 · `_ovlDiagShow`/`_pickPop` 팝업 · 데이터 계층 · 지도 탭(SVG).

## 2026-10-20 수리 — 네이티브 화면이 올림·숨김을 끝없이 되풀이하던 버그 (CI 의 screen_native_js 실패의 진짜 원인)
- **증상**: CI(#1197·#1201)에서 `screen_native_js.ui` '테마가 바뀌면 팔레트만 다시 보낸다'가 계속 실패. 처음엔 CI 부하 탓으로 봤으나 **틀린 판단**이었다 — 로컬에서 CPU 를 느리게 하면 재현됐고, 고치기 전 코드에서는 새 시험이 느리게 하지 않아도 바로 실패한다.
- **원인(앱 `_scr*` 반복 확인 `tick` 5곳 공통)**: 사각형이 연달아 바뀌면(탭 전환·키보드) `S.chg >= 3` 이 남는다. 화면을 올리는 `present()` 가 `S.still = 0` 으로 되돌리므로 올린 바로 다음 확인에서 `moving = chg>=3 && still<3` 이 참 → 숨김 → 3번 가만히 있으면 다시 올림 → 또 숨김 … 기기에서는 화면이 계속 깜박였을 것이다(기기 미검증).
- **고침**: `moving` 계산 직후 `if(S.still >= 3) S.chg = 0;` — 가만히 3번 확인되면 '연달아 바뀜' 기록을 지운다(쇼핑·뉴스/맛집·채팅/탭·칩/글쓰기 공용틀·홈 5곳).
- **시험**: `screen_native_js.ui` 에 회귀 시험 추가(움직임이 멈추고 다시 올라온 뒤 1.5초 동안 hide/show 가 없다) → 30/30. 나머지 screen_*_js.ui 7개(bct 21 · cchips 12 · food 29 · home 13 · news 28 · set 45 · write 13) 통과.
- **같이 고친 시험**: `loading_chars` 점심 문구 길이 하한(요일마다 템플릿이 달라 월요일에 짧은 문구) · `cong_card` 현재 시각 막대(자정~4시 실행 시 운행 시간 밖) — 둘 다 실행 시각 의존이었다.

## 2026-10-20 엔진 s71 — 네이티브화: 홈 '경로 결과 카드' 윗부분(머리줄·요약·환승 안내·경로 탭)을 엔진이 구성
- **YJ 지시**: "남은거 진행해줘". 새 설정 스위치 `네이티브 경로 결과 윗부분`(`scrr`, 기본 꺼짐). 결과 카드 1단계 — 나머지(출발 시각·공식 안내·알림 줄, 구간 타임라인, 실시간 위치, 혼잡도, AI 브리핑, 장거리 등급 칩)는 아직 웹.
- **엔진**(`engine/rhead.js` + `rhead-worker.js`, `POST /screen/rhead`, 내장 블록 `RHEAD`): `{cap:10, part:'h'|'t', f:{...}}`. part h = 머리줄(`rhd` 노드: 큰 숫자 + 분/분 남음 + 'A → B' + 즐겨찾기 + ×) · '전체 N분 · 승차 · 대기 · 도보·환승' · 이유 글 · 호차/문 안내 · 환승 안내 상자. 경로 없는 탭이면 `rhd` 가 안내 글('지하철만으로 갈 수 있는 경로가 없어요'). part t = 경로 탭 한 줄(고른 탭 금색, 장거리는 `ld` 일 때만). 글에 이모지 없음(웹 탭 라벨의 이모지는 뺌).
- **화면 규격 변경(새 APK 필요)**: 노드 `rhd`(머리줄 한 덩이 — 눌리는 곳은 즐겨찾기·× 두 곳뿐) · 화면 `bg`('bg'|'card'|'card2' — 카드 안에 들어가는 화면이 카드 색으로 칠함) · `status().cap` = 10. `ScreenCore`(검증·배치·`rhdAct`) · `ScreenView`(`drawRhd`) · `ScreenNativePlugin`.
- **앱**(`www/index.html` `_scrRhead`, 공용 틀 `_scrKit` 둘: `rhead`=#trHeadWrap, `rtabs`=#routeOptionTabs): 감싸개 `#trHeadWrap` 을 새로 만들어 머리줄·요약·환승 줄을 묶었다. 사실만 읽어 보낸다(DOM 의 숫자·이름·`_routeSplitNow`·`_rhRoute`(엔진 경로의 why/transfers/sections 원자료)·고른 탭). 높이는 'size' 이벤트를 따른다. 옛 페인트 구역(hd/tb/split/xfer)은 `rhOwned()` 일 때 양보. 한 스위치로 두 틀을 함께 켜고 끈다. 눌림은 `rh.fav`→`_openFavPopup`, `rh.close`→`closeTransitResult`, `rh.tab.<종류>`→`selectRouteOption`(허용 목록 밖 무시).
- **폴백**: 스위치 꺼짐·플러그인 없음·옛 APK(cap<10)·엔진 실패·플러그인 오류 → 웹 카드 그대로.
- **시험**: `rhead_engine` 65 · `screen_rhead_js.ui` 13 · `ScreenJvmTest` 295 · `settings_engine` 183. CI 행렬에 `rhead_engine`, `screen_rhead_js.ui` 추가.
- **YJ가 할 일**: ① `engine/route-v2-worker.ascii.js`(s71) 붙여 넣고 Deploy → `version` = `route-v2-2026-10-20s71`. ② **새 APK 빌드**(새 노드 `rhd`, `bg`, cap 10). ③ 설정 > '네이티브 경로 결과 윗부분' 스위치 켜기.
- **기기 미검증(전부)**: `rhd` 그리기(숫자·단위·경로 한 줄 기준선, 즐겨찾기 알약, ×) · 카드 색 배경 · 감싸개 높이가 내용 높이를 따라가는지 · 옛 페인트 구역 양보 · 탭 누름 · 경로 없음 안내 · 환승 상자 줄바꿈.
- **아직 100% 네이티브가 아닌 것**: 결과 카드 나머지 · 글쓰기 뒤 팝업 · `_ovlDiagShow`/`_pickPop` 팝업 · 데이터 계층 · 지도 탭(SVG).

## 2026-10-20 수리 — '네이티브 경로 화면'을 켜면 설정 글씨가 자글자글 (스크롤이 서서히 멈추는 꼬리의 켜짐↔꺼짐 되풀이)
- **증상(YJ 스크린샷·녹화)**: 설정 탭을 스크롤하면 글자가 웹 글자와 네이티브 글자로 번갈아 보이고 일부 블록 글자가 비어 보인다.
- **원인(재현함)**: 그림 영역(`makeRegion`)이 '가만히 4프레임'이면 네이티브를 켜는데, 손가락을 뗀 뒤 스크롤이 서서히 멈추는 꼬리는 프레임당 0.5px 미만이라 '가만히'로 읽힌다. 켜자마자 다음 스크롤 이벤트가 와서 `hideNow` 로 꺼지고, 다시 4프레임 뒤 켜짐 — 되풀이. 재현 스크립트(설정 탭, 0.5px 씩 90ms 간격 2.3초)에서 켜짐·꺼짐 223번.
- **고침**: 이 영역을 지나는 스크롤 이벤트가 마지막으로 온 뒤 0.25초(`H.scAt`)는 켜지 않는다. 같은 재현에서 12번(멈춘 뒤 한 번 켜짐).
- **시험**: `htl_native_js.ui` 에 회귀 시험 추가(느리게 멈추는 스크롤에서 켜짐·꺼짐 40번 이하 · 멈춘 뒤 다시 켜짐) → 단독 38/38. **기기 미검증**.
- 주의: 시험을 동시에 여러 개 돌리면 부하로 htl_native 등이 무더기로 실패한다(단독 실행하면 통과). 전체 확인은 CI 로 본다.
- (같은 날 보정) 첫 수정이 CI 의 htl_native 를 깼다 — 자기 가로 스크롤 요소의 움직임까지 '스크롤'로 세어 숨겼고, 떠 있는 영역까지 tick 이 숨겼다. 이제 **꺼져 있던 영역을 켜는 것만** 0.25초 늦추고(`!H.shown`), 자기 `scrollEl` 의 스크롤은 세지 않는다. CPU 6배 느리게(`throttle.js`) 해도 38/38.
- 시험 버그: `route_follow`·`store_sync` 가 엔진 버전 날짜(10-19)를 박아 두어 날짜가 바뀌면 실패했다 → 날짜 무관 정규식으로 고침.

## 2026-10-20 엔진 s72 — 네이티브화: 결과 카드 '공식 공지 · 지연 제보' 줄을 엔진이 구성
- **YJ 지시**: "다음 네이티브 진행해줘"(웹 중간 방식에서만 생기는 문제는 고치지 말고 네이티브 전환을 먼저 — 08:43).
- **범위**: 결과 카드의 `transitOfficialRow`(서울교통공사 공지·지연 의심) · `transitAlertRow`(지연 제보 3명 이상 + '노선 방 보기'). `transitDepRow`(출발 시각 비교)는 이미 AI 승무원에 합쳐져 숨겨져 있어 대상 아님.
- **엔진**: 기존 `rhead` 에 `part:'n'` 추가(같은 `POST /screen/rhead`, cap 10 그대로 — **새 APK 필요 없음**). 웹은 사실만 보낸다: `ln`(내 경로 지하철 노선), `off`(노선별 공지 원자료 `{text,title,ts,estimated,suspect}`), `al`(노선별 `{reporters,stations}`), `now`(분 단위로 내림). 엔진이 글(웹 `_offText` 와 한 글자 같음, 그림말 제외)·파란/빨간 상자·굵은 앞부분·'노선 방 보기'(`rh.room.<순번>`) 단추를 정한다. 보일 것이 없으면 높이 0 spacer.
- **앱**: 감싸개 `#trNoteWrap`(공지·제보 줄을 묶음) + 세 번째 틀 `rnote`(스위치는 같은 `scrr`; 저장값 `gdm_scrr3_on` 은 틀을 만들기 전에 머리줄 값에 맞춘다). 웹이 줄을 보여 주는 동안에만 덮는다(자리가 있어야 덮을 수 있다 — 보일지 여부의 글은 엔진이 짓는다). 원자료는 웹이 가져오던 그대로(`_offGet`·`/lalerts`) `window._rnOff/_rnAl/_rnLn` 에 담아 넘긴다 — 데이터 계층은 아직 웹. 옛 페인트 구역(r:transitOfficialRow·r:transitAlertRow)은 `rhOwned()` 일 때 양보.
- **시험**: `rhead_engine` 85(웹 `_offText` 문구 대조 포함) · `screen_rhead_js.ui` 16 · `settings_engine` 183. 시험 버그 2개도 같이 고침(버전 날짜).
- **YJ가 할 일**: 워커 s72(`route-v2-2026-10-20s72`) Deploy. APK 는 s71 것을 쓰면 된다(Java 변경 없음). 설정 스위치는 기존 '네이티브 경로 결과 윗부분' 하나로 세 줄 모두 켜고 끈다.
- **기기 미검증**: 공지 줄 높이 따라가기 · 웹 줄이 사라질 때 자리 반환 · '노선 방 보기' 누름.
- **아직 100% 네이티브가 아닌 것**: 결과 카드 나머지(구간 타임라인 · 실시간 위치 · 혼잡도 · AI 브리핑 · 장거리 등급 칩) · 글쓰기 뒤 팝업 · `_ovlDiagShow`/`_pickPop` 팝업 · 데이터 계층 · 지도 탭(SVG). 웹 중간 방식에서만 생기는 문제(스크롤 꼬리 자글자글 등)는 웹을 걷어낼 때 사라지므로 더 고치지 않는다.

## 2026-10-20 엔진 s73 — 네이티브화: 결과 카드 '장거리 열차·버스 고르기' 상자를 엔진이 구성
- **YJ 지시**: "일단 계속 진행해줘" + "모든 계산은 엔진이 앱은 그림만 그린다는 규칙 절대 지키고".
- **엔진**: `rhead` 에 `part:'l'` 추가(같은 `POST /screen/rhead`, cap 10 — **새 APK 필요 없음**). 웹은 서버가 준 장거리 원자료 `lg`(mode·grade·depTs·candidates·options·noWaitMin·fastRide)만 그대로 보낸다. 엔진이 수단 라벨('열차'·'고속버스'·'시외버스'; 이모지 뺌) · 시각 · 소요 분 · 요금 쉼표('12,300원') · **선택 표시**(모드+정확한 시각 / 등급+시각; depTs 가 없으면 모드·등급만 — 웹과 같은 판단) · 후보 2개 이상일 때만 노출 · 줄 나눔(폭 어림) · '대기 시간을 빼면 약 N분…' · '이동만 가장 빠른 편…' 문구를 정한다. 드롭박스(펼침 목록) 대신 단추 줄로 모두 보여 준다(기능은 같고 한 번 덜 누른다). 눌림은 `rh.ld.m|g.<원자료 번호>`.
- **앱**: 네 번째 틀 `rld`(root `#ldGradeChips`, 같은 스위치 `scrr`, 저장값 `gdm_scrr4_on`). `_renderLdGradeChips` 가 `window._rhLd` 에 원자료를 담는다. 눌림은 번호의 원자료로 예전 `_ldReselect(수단, 등급, 시각)`(엔진 재요청)을 그대로 부른다 — 번호 밖·허용 밖은 무시.
- **시험**: `rhead_engine` 99(선택 표시·요금 쉼표·이상한 값·앱 검증기) · `screen_rhead_js.ui` 19 · `settings_engine` 183.
- **YJ가 할 일**: 워커 s73(`route-v2-2026-10-20s73`) Deploy. APK 는 s71 것 그대로.
- **기기 미검증**: 단추 줄 폭·줄바꿈(긴 라벨) · 높이 따라가기 · 고른 뒤 재요청 흐름. 장거리 탭에서만 보인다.
- **남은 비네이티브**: 결과 카드 구간 타임라인 · 실시간 위치 · 혼잡도 · AI 브리핑 · 글쓰기 뒤 팝업 · `_ovlDiagShow`/`_pickPop` 팝업 · 데이터 계층 · 지도 탭(SVG).

## 2026-10-20 엔진 s74 + APK 변경 — 네이티브화: 결과 카드 '구간 타임라인'(1단계, 정적)
- **YJ 지시**: "가장 오래걸리고 어려운것부터해줘. 엔진은 계산만 앱은 그림그리기 규칙지켜".
- **엔진**: `rhead` 에 `part:'k'`(같은 `POST /screen/rhead`, cap 10). 예전 웹 `_renderHtlTrack`·`_segStopOffsets`·`_transitColor`·`_brightenForTimeline`·`_htlBaseMs` 가 하던 계산을 전부 옮겼다:
  단일 시간축(예상 시각/탐색 시각/기기 시계 + 막차 뒤 첫차까지 이동) · 구간별 시작/끝 · 지하철 시각표 대기(`ttWaitMs`) 누적 · 역별 시각(엔진 역별 시각 → 좌표 거리 비례 → 균등) · 같은 이름 역 중복 제거(장거리 앞뒤는 지우지 않음) ·
  노선 색(LC 표·별칭·어두운 테마 밝힘)·버스 여러 개면 구간마다 다른 색 · 환승 도보 '환승'/'도보' · 환승·급행/일반 환승·장거리 출발/도착·총 소요 배지 · 점/선 색 · 시작/끝 점 색(테마) · 기기 시간대 HH:MM.
  웹은 **원자료만** 보낸다: 구간(`ty,nm,du,di,ws,ar,ss,es,sts,tw,we,tc,st[이름,위도,경도]`) · 환승 원자료(`xf`) · `bt`(예상 시각) · `rb`(탐색 시각) · `now`(그릴 때 기기 시계) · `sw`(첫차 이동 분) · `tz` · `th`. 색·시각 글·배지 글은 요청에 없다(시험으로 확인).
  구간 시각을 하나도 못 받은 옛 응답은 엔진이 `notimes` 로 거절 → 웹이 그린다. 출력은 `head:[{t:'trk', cells:[…]}]`, 본문은 `spacer h:0`.
- **APK(새 노드 `trk`)**: `ScreenCore` 에 `trk` 노드(머리의 가로로 밀리는 칸 줄; 칸마다 폭·이름·배지·왼/오른 선·점 e/r/m·시각), `ScreenView.drawTrk`. 규격 번호(cap)는 10 그대로 — **s71 APK 에는 trk 가 없어서** 이 단계는 **새 APK 를 빌드해 깔아야** 켜진다(옛 APK 는 trk 를 '모르는 노드'로 건너뛰고 빈 줄이 되므로, 아래 '기기 미검증' 참고).
- **앱**: 다섯 번째 틀 `rtrk`(root `#transitHtlWrap`, 같은 스위치 `scrr`, 저장값 `gdm_scrr5_on`). `_renderHtlTrack` 가 `window._rhTrk` 에 그릴 때의 원자료를 담는다. 예전 그림 영역(`tl`)은 이 틀이 맡는 동안 비킨다.
- **아직 안 된 것(2단계)**: 내 위치 점(파란 점/링) · 지나간 역 흐리게 · 현재 역 강조 · 승차 대기 배지 — 네이티브 타임라인이 켜져 있는 동안은 보이지 않는다(웹 쪽 추적은 숨은 웹 줄에서 계속 돈다). 그래서 이 단계는 **기본 꺼짐으로만** 쓸 것.
- **알려진 한계**: 네이티브 줄 위에서 세로로 쓸어도 페이지가 안 움직인다(기존 rhead 줄들과 같다 — 웹을 지우면 사라지는 문제).
- **시험**: `ScreenJvmTest` 309 · `rhead_engine` · `screen_rtrk_js.ui`(웹이 DOM 으로 그린 타임라인과 엔진 칸을 칸마다 대조: 이름·배지·시각·선 색·점 종류/색·폭; 6개 경로 모양 × 다크/파스텔).
- **YJ가 할 일**: 워커 s74(`route-v2-2026-10-20s74`) Deploy + **새 APK 빌드·설치**.
- **기기 미검증**: 칸 그리기(이름 두 줄 맞춤·알약 배지·선 이음·점 겹침) · 가로 밀기 · 높이(105dp) 따라가기 · 옛 APK 에서의 동작.

## 2026-10-20 엔진 s75 + APK 변경 — 네이티브화: 구간 타임라인 2단계(내 위치 마커 · 대기 배지 · 지금 보이는 시각) + s74 CI 실패 수정
- **s74 CI 실패 원인**: `ScreenView.drawTrk` 가 환승 점을 `new LinearGradient` 로 그려 '그릴 때 새 객체를 만들지 않는다'(`screen_native.test.js`) 검사에 걸렸다. 좌우 반원으로 나눠 칠하도록 고침(반지름 3dp 라 눈에 안 띈다). `overlay_pill_native` 는 CI 에서 exit 152(CPU 제한)로 죽은 것 — 로컬 11/11 통과, 재실행으로 확인.
- **YJ 지시**: "이어서해줘. 한계도 100%네이티브되면다 구현되는거잖아".
- **엔진**: `part:'k'` 요청에 선택 필드 `lv`(웹이 정한 상태를 원자료로만): `p:{f,t,r,sn}`(마커가 있는 칸 번호 f→t, 구간 비율 r(0.1 단위), sn=점프) · `w:{d}`(승차 대기 중이면 승차역까지 m) · `ea:[HH:MM…]`(웹이 지금 보여 주는 칸별 시각). 엔진이 (1) 역 칸 시각을 `ea` 로 덮고(칸 수가 안 맞으면 무시 · 장거리 '총 …' 은 유지) (2) trk 노드에 `mk`(칸 번호 · 비율 · 이동 ms 3000 · 점/테두리/번쩍임/고리 색 · 맥박 주기 · 대기면 주황 맥박 + 배지 글 '대기 중 · 350m')를 붙인다. **part k 는 이제 cap 12 가 있어야 만든다**(cap 11 = s74 APK 는 마커를 못 그리니 웹 타임라인 그대로).
- **APK**: `ScreenCore.Mark`/`mk` 파서(검증: 칸 번호·pu·색·비율·크기) + 배치(칸 가운데 사이 x · 점 y · 배지 자리), `ScreenView.drawMk`(고리·번쩍임/맥박·점·배지, 새 화면이 오면 지금 자리에서 새 자리까지 엔진이 준 ms 로 이어 감 · 처음/sn 이면 곧바로 · 마커가 있을 때만 초당 15번 다시 그림). 규격 번호 **12**.
- **웹**: `_placeGpsMarkerSmooth` 가 가드를 거친 최종 위치를 `window._rhLive` 에, `_htlWaitBadge` 가 `window._rhWait` 에 남기고 `trkFacts` 가 `lv` 로 보낸다(`_etaApply` 가 고치는 `_transitNodeData[].arrTime` 을 그대로 읽는다). 새로 그리면 둘 다 지운다.
- **웹에 남은 데이터 계층(아직 네이티브 아님)**: GPS→역 인덱스 추적 상태 머신 · 역주행 가드(`_markerMaxProg`) · 시각 정합성 교정 · 대기 모드 판단 · 5초 eta 요청. 마커 '위치를 정하는 일'은 여기라 웹이 하고, 엔진은 그 결과를 어떻게 그릴지만 정한다.
- **알려진 한계(웹 삭제 때 사라짐)**: 마커는 엔진 응답이 올 때 움직인다(0.1 구간 단위 + 3초 이어가기 — 웹의 매 틱 부드러운 이동보다 거칠다). 지나간 역 흐리게(`htl-passed`)·현재 역 강조는 아직 없다.
- **시험**: `ScreenJvmTest` 315 · `rhead_engine` 140 · `screen_rtrk_js.ui`(마커 위치가 웹 노드 이름과 같은 칸에 놓이는지 · 요청 폭주 없음 · 대기 배지 글이 웹 배지와 같음 · 탑승 중이면 안 켬 · 시각 덮어쓰기 · 새 경로에서 지움 · cap 11 은 웹 그대로).
- **YJ가 할 일**: 워커 s75(`route-v2-2026-10-20s75`) Deploy + **새 APK 빌드·설치**(cap 12).
- **기기 미검증**: 마커 그리기·이동 애니메이션·맥박 · 대기 배지 위치(노선 줄 안) · 가로 밀기 중 마커.

## 2026-10-20 엔진 s76 + APK 변경 — 네이티브화: 홈 '혼잡도 카드' 본문(머리줄 · 게이지 · 24시간 막대 · 칸별 혼잡 / 버스 안내)
- **YJ 지시**: "다음 네이티브 진행해줘. 네이티브다하면 웹은 다 뺄거야. 모든 계산은 엔진이 그림은 앱이 그리기".
- **엔진**: 새 `POST /screen/cong`(cap 13). `engine/cong.js`(+`cong-data.js` = 웹 `_REAL_CONG` 245역×24시 표 그대로, `cong-worker.js`). 웹은 사실만 보낸다: `mode`(sub/bus/none), 지하철이면 역·호선·(로드됐다면) 실시간 칸 `live`, 버스면 노선·정류장·국토부 원자료 `[시간대, 승객 수]`, `now`(5분 단위 ms)·`tz`·`th`.
  엔진이 정한다: 혼잡 비율(역 프로필·평일/주말/공휴일 감쇠·실시간 섞기) · 상태 글/색/배지(원활·보통·혼잡·매우혼잡 / 쾌적해요…지옥이에요; 이모지 없음) · 24시간 막대 높이·색·피크·출처·현재 시각 칸 · 칸별 8칸 혼잡 · 버스 평균/최대 승객·막대 · 카드 띠 색·배지 `info`. 웹 `getCongPct/getCong24/renderChart24/renderCarGrid/_renderBusChart24/_processCongItems` 와 숫자·색 일치를 시험으로 대조.
- **APK(새 노드 `cgh` `gauge` `chart` `cars`, `box.hc`)**: `ScreenCore`(검증·배치; 막대 줄은 머리의 가로 밀기 줄, 현재 시각이 가운데로 오게 `initScrollX`) · `ScreenView.drawCgh/drawGauge/drawChart/drawHbar/drawCars`(새 객체 없이) · `ScreenNativePlugin` cap 13.
- **앱(웹)**: `#congBody` 감싸개(장면 `#congScene` 은 밖) · `_cgSet()` 이 사실 변화를 알림(`updateCong`·`_resetCongToWaiting`·`updateBusCong`) · 틀 `cong`(저장값 `gdm_scrg_on`, 설정 > '네이티브 혼잡도 카드' 기본 꺼짐) · 엔진 `info` 로 카드 띠 색·`#congBadge` 글/색 적용 · 장면(`.cs-on`)이면 쉼 · 네이티브가 맡는 동안 옛 그림 영역(`cs:*`) 비킴.
- **폴백**: 스위치 꺼짐·플러그인 없음·옛 APK(cap<13)·엔진 실패 → 웹 본문 그대로.
- **알려진 한계(웹 삭제 때 정리)**: 게이지 채움 애니메이션 없음 · 현재 막대는 점프로 가운데(웹의 300ms 두 번째 이동 없음) · 막대 눌러 말풍선 없음(웹도 요소가 없음) · 버스 로딩/없음은 머리줄만(웹은 이전 값 유지) · 빈 버스 차트 생략 · 없음 상태 간격 10(웹 8) · 웹 쪽 중복 계산 코드는 웹 제거 때까지 폴백으로 남음.
- **시험**: `cong_engine` 50 · `screen_cong_js.ui` 14 · `ScreenJvmTest` 335 · `settings_engine` · `screen_native` · 기존 `cong_card`/`cong_scene`(DOM 감싸개 변경에 맞춰 시험의 '보임' 판정을 offsetParent 로 바꿈) 통과. CI 행렬에 `cong_engine`, `screen_cong_js.ui` 추가.
- **YJ가 할 일**: 워커 s76(`route-v2-2026-10-20s76`) Deploy + **새 APK 빌드·설치**(cap 13). 설정에서 '네이티브 혼잡도 카드'를 켠다.
- **기기 미검증(전부)**: 머리줄·게이지·막대(가로 밀기·현재 칸 가운데)·칸별·버스 안내 그리기 · 감싸개 높이 따라가기 · 카드 띠 색/배지 · 장면 전환 시 겹침.
- **남은 비네이티브**: AI 브리핑 카드 · 실시간 소통방 · 글쓰기 뒤 팝업 · `_ovlDiagShow`/`_pickPop` 팝업 · 데이터 계층(fetch · GPS→인덱스 추적 · 마커 가드 · eta 요청 · 버스 혼잡 fetch/카카오 지역) · 지도 탭(SVG).

## 2026-10-20 엔진 s77 + APK 변경 — 네이티브화: 홈 'AI 승무원' 카드(제목 · 브리핑 문장 · 노선 색 글씨 · 카운트다운 · 새로고침)
- **YJ 지시**: "남은 내이티브도 해줘". 남은 목록 중 AI 브리핑 카드를 먼저.
- **엔진**: 새 `POST /screen/ai`(cap 14, `engine/aicard.js` + `ai-worker.js`; 문장은 기존 `home-brief.js` 의 `homeBrief` 를 그대로 부른다). 웹은 사실만 보낸다: `mode`(empty/loading/prep/route/brief/preview), 제목 틀 `tk`, 출발/도착 이름, 기준 시각 `base`(ms), 혼잡도, 날씨, 경로 구간, 다음 열차, `mins`·`dist`(소요 모르면 엔진이 거리로 어림: `max(5, round(km*2.5)+5)`), 남은 분 `rem`, 도착 예정 `arrMs`, 출발 비교 문구 `dm`, 다음 갱신 `nextAt`, 단추 눌림 `busy`.
  엔진이 정한다: 제목(실시간 `출발 → 도착 · 남은시간/소요시간: N분` · 미리보기 `… · 예상 · 오후 02:35` · 기본 `AI 승무원 브리핑`) · 한국어 시각 글 · 날짜 문장(요일·오전/오후) · 미리보기 혼잡 전망 · 브리핑 문단 · 굵은 글 색(#2f7cf6)과 노선 이름→글자색 표(웹 `_lineColor` 와 같음) · 빈/생성 중/준비 중/경로 확인 안내(이모지 없음) · 단추 상태.
- **APK(규격 14)**: `ScreenCore` — 새 노드 `aih`(제목 한 줄 · 카운트다운 알약 · 새로고침 단추; 단추 자리만 눌림) · `text`/`box` 의 `hl` 구간에 선택 색 `[시작,끝,색]`(조각마다 글자색, `Item.segCol`) · hl 상한 20→48. `ScreenView.drawAih`(새 객체 없이; 마감 시각(`to`, 기기 시계 ms)까지 남은 시간을 매초 m:ss 로 그림) · `ScreenNativePlugin` cap 14.
- **앱(웹)**: `#homeAiInner` 감싸개 · `_haiSet()`(사실 알림: `requestHomeBrief` 생성 중 · `_renderHomeBriefLocal` 미리보기 · `_renderHomeConductorBrief` compose · 준비 중 · 경로 확인 중) · 틀 `ai`(저장값 `gdm_scra_on`, 설정 > '네이티브 AI 승무원 카드' 기본 꺼짐) · 남은 분/도착 예정/출발 비교/마감 시각은 요청 때 현재 값을 읽는다(0.5초마다 확인 — 바뀔 때만 요청) · 허용 행동은 `ai.refresh` 하나(→ 예전 `requestHomeBrief(true)`).
- **폴백**: 스위치 꺼짐·플러그인 없음·옛 APK(cap<14)·엔진 실패 → 웹 카드 그대로. 웹의 `buildLocal`/`_hbRender` 경로와 날씨·경로 구간 수집·5분 주기·`/ai-brief` 호출은 데이터 계층이라 웹에 남는다.
- **알려진 한계**: 새 글이 올 때 웹의 0.2초 페이드 없음 · 카운트다운 숫자 형식(m:ss)은 기기가 그린다(엔진은 마감 시각만 줌) · 미리보기 라벨 `#aiPreviewLabel`(이모지 포함)은 아직 웹 · 브리핑 안의 줄바꿈은 기기 글자 폭 기준(웹과 줄 끊김 위치가 다를 수 있음).
- **시험**: `aicard_engine` 110 · `screen_ai_js.ui` 14(웹이 DOM 으로 그린 제목·미리보기·브리핑 문단과 엔진 글이 같은지 대조) · `ScreenJvmTest` 344 · `settings_engine` 185. 혼잡도 UI 시험(`screen_cong_js.ui`)의 시작 타이밍 불안정(앱이 먼저 올리는 빈 상태와 시험이 정한 사실이 섞임)을 고침. CI 행렬에 `aicard_engine`, `screen_ai_js.ui` 추가.
- **YJ가 할 일**: 워커 s77(`route-v2-2026-10-20s77`) Deploy + **새 APK 빌드·설치**(cap 14). 설정에서 '네이티브 AI 승무원 카드'를 켠다.
- **기기 미검증(전부)**: 머리줄 그리기(제목 말줄임 · 알약 폭 · 단추) · 색 글씨 줄바꿈 · 카운트다운 매초 갱신 · 감싸개 높이 따라가기.
- **남은 비네이티브**: 실시간 소통방(`livetalk`) · 글쓰기 뒤 팝업 · `_ovlDiagShow`/`_pickPop` 팝업 · `#aiPreviewLabel`/`#congPreviewLabel` 미리보기 라벨 · 데이터 계층(fetch · GPS→인덱스 추적 · 마커 가드 · eta 요청 · 버스 혼잡 fetch) · 지도 탭(SVG).

## 2026-10-20 엔진 s78 + APK 변경 — 네이티브화: 홈 '실시간 대화' 게시판(머리줄 · 최근 5줄 · 입력줄)
- **YJ 지시**: "남은 내이티브도 해줘". 남은 목록 중 실시간 대화 게시판.
- **엔진**: 새 `POST /screen/talk`(cap 15, `engine/talkcard.js` + `talk-worker.js`). 웹은 사실만 보낸다: 받아 둔 대화 `[닉네임, 글, 시각(ms), 내 글]` 뒤쪽 8개 · `fold`(작은 폰에서 웹이 화면 높이를 재서 접은 줄 수, `#tab-home[data-hf]`) · 기기 시간대 `tzo`.
  엔진이 정한다: 머리줄 글('실시간 대화' + 꼬리 ›)·색 점 · 보여 줄 줄(최근 5줄, 접으면 5-fold줄)·순서 · 줄 글 정리(공백 한 칸, 빈 글 건너뜀, 닉네임 40자/글 200자) · 시각 글(HH:MM, 기기 시간대) · 게시판 높이(줄 영역 120/95/70/45 고정 — 줄이 모자라면 빈 칸으로 채움; 머리 21 + 줄 + 간격 10 + 입력 38) · 입력줄 글(힌트·최대 100자·둥근 보내기 단추).
- **APK(규격 15)**: `ScreenCore` — 새 노드 `lth`(색 점 + 굵은 제목 + 꼬리 글, 줄 전체가 눌림) · `ltr`(닉네임 굵게 최대 80dp 말줄임 + 글 한 줄 말줄임 + 오른쪽 시각 9sp) · `inbar` 에 `bicon`(둥근 아이콘 단추: 지름 `bh`, 금색 원 + 흰 아이콘). `ScreenView.drawLth/drawLtr` + 둥근 단추 그리기(새 객체 없이). `ScreenNativePlugin` cap 15.
- **앱(웹)**: `#homeTalkInner` 감싸개 · 틀 `talk`(저장값 `gdm_sclt_on`, 설정 > '네이티브 실시간 대화 게시판' 기본 꺼짐) · `_renderLiveTalk()` 가 새 줄을 알림(`_scrTalk.changed()`) · `_homeTalkSend(글)` 이 글을 직접 받고 올렸는지(true) 돌려줌 · 허용 행동 둘: `tk.open`(→ 예전 `_goCommunityChat()`) · `tk.send`(→ 예전 `_homeTalkSend`, 올라가면 입력칸 비움).
- **폴백**: 스위치 꺼짐·플러그인 없음·옛 APK(cap<15)·엔진 실패 → 웹 게시판 그대로. 대화 받아 오기(서버 폴링)·가짜 대화 만들기·욕설 거르기·커뮤니티 아이디 확인은 데이터 계층이라 웹에 남는다.
- **알려진 한계**: 새 줄이 올라올 때의 0.4초 슬라이드 없음 · 빨간 점 깜박임 없음(정지) · 기기가 그린 줄은 글꼴 폭 기준으로 말줄임(웹과 끊는 위치가 다를 수 있음) · 접힘(`fold`) 계산 자체는 아직 웹 DOM 을 재는 방식(`_sceneFit`).
- **시험**: `talkcard_engine` 44 · `screen_talk_js.ui` 13(웹 DOM 최근 5줄과 엔진 줄이 같다 · 웹 속 높이 ≈ 엔진 계산 189 · 접힘 · 머리줄/보내기 행동) · `ScreenJvmTest` 353 · `settings_engine` 186. CI 행렬에 `talkcard_engine`, `screen_talk_js.ui` 추가.
- **YJ가 할 일**: 워커 s78(`route-v2-2026-10-20s78`) Deploy + **새 APK 빌드·설치**(cap 15). 설정에서 '네이티브 실시간 대화 게시판'을 켠다.
- **기기 미검증(전부)**: 머리줄·줄 그리기(말줄임 폭) · 둥근 보내기 단추 · 키보드가 올라올 때 입력줄 위치 · 감싸개 높이 따라가기.
- **남은 비네이티브**: 글쓰기 뒤 팝업 · `_ovlDiagShow`/`_pickPop` 팝업 · `#aiPreviewLabel`/`#congPreviewLabel` 미리보기 라벨 · 데이터 계층(fetch · GPS→인덱스 추적 · 마커 가드 · eta 요청 · 버스 혼잡 fetch) · 지도 탭(SVG).

## 2026-10-20 엔진 s79 + APK 변경 — 네이티브화: 안내창(대화상자) 공통 틀 — 권한 안내 · 오버레이 진단 기록 · 잠깐 뜨는 알림
- **YJ 지시**: "계속해줘"(남은 팝업).
- **엔진**: 새 `POST /screen/dlg`(cap 16, `engine/dialog.js` + `dlg-worker.js`). 웹은 사실만 보낸다: `kind`(perm · diag · pop) · (diag) 기록 줄 목록(최대 600)과 복사 결과 `cp` · (pop) 글 두 줄 `msg`/`sub` 와 모양 `cls`. 엔진이 정한다: 모든 문구 · 글자 크기 · 색 · 단추 이름 · 카드 폭/최대 높이/뒤 흐림/위치/모서리 · 진단 기록의 최신이 위 정렬과 덩어리 나누기 · 알림의 이모지 제거와 길이 제한 · 행동 이름(dl.ok · dl.no · dl.copy · dl.clear · dl.close).
- **APK(규격 16)**: `ScreenCore` — 화면 JSON 에 `dlg:{w,maxh,dim,top,r,mx,fit,fill,line,tap}`(안내창 모드), 단추줄 `eq`/`bsize`/`r`. `ScreenNativePlugin` — 안내창 모드는 웹 칸 위가 아니라 화면 가운데 둥근 카드로 띄우고(내용 높이에 맞춤) 뒤 흐림 View 를 깔며, 흐린 곳 누르면 `dlg.tap` 행동. `ScreenView` — 테두리 · 내용 폭에 맞춘 카드.
- **앱(웹)**: 틀 `dlg`(저장값 `gdm_scrd_on`, 설정 > '네이티브 안내창' 기본 꺼짐). `_pickPop` · `_showOvlPermDialog` · `_ovlDiagShow` 가 먼저 `window._ndlg.*` 를 시도하고, 꺼짐·옛 APK·처음 능력 확인 중·2.5초 안에 못 띄움이면 예전 웹 함수(`_pickPopWeb` · `_showOvlPermDialogWeb` · `_ovlDiagShowWeb`)로 돌아간다. 뒤로가기는 안내창부터 닫는다(권한 안내는 '취소'와 같다). 알림은 1.5초 뒤 저절로 닫힌다.
- **알려진 한계**: 처음 한 번은 능력 확인(약 1.8초 뒤 자동) 전이라 웹 안내창이 뜬다 · 페이드 없음 · 알림 카드 안은 터치가 막힌다 · 진단 복사 단추의 웹 '✓' 표시는 글자('복사됨')로 바뀜 · `exitConfirmPopup` · 글쓰기 뒤 팝업은 아직 웹.
- **시험**: `dialog_engine` 39 · `screen_dlg_js.ui` 12 · `ScreenJvmTest` 360 · `settings_engine` 187 · `screen_native` · 기존 `screen_set_js.ui` 45 · `screen_talk_js.ui` 13 · `screen_ai_js.ui` 14 회귀 통과.
- **YJ가 할 일**: 워커 s79(`route-v2-2026-10-20s79`) Deploy + **새 APK 빌드·설치**(cap 16). 설정에서 '네이티브 안내창'을 켠다.
- **기기 미검증(전부)**: 카드 가운데 배치 · 내용 높이 맞춤 · 뒤 흐림 · 진단 기록 스크롤 · 알림 카드 크기 · 뒤로가기.
- **남은 비네이티브**: `exitConfirmPopup` · 글쓰기 뒤 팝업 · `#aiPreviewLabel`/`#congPreviewLabel` 미리보기 라벨 · 데이터 계층(fetch · GPS→인덱스 추적 · 마커 가드 · eta 요청 · 버스 혼잡 fetch) · 지도 탭(SVG).

## 2026-10-20 엔진 s80 — 안내창에 '앱 종료 확인' 추가(APK 변경 없음, 규격 16 그대로)
- **YJ 지시**: "남은거 계속진행해줘". 참고: **웹을 다 걷어낸 뒤 애니메이션(페이드·슬라이드·깜박임 등)을 다시 구현할 예정** — 지금 네이티브 화면에 애니메이션이 없는 건 의도된 보류.
- **엔진**: `engine/dialog.js` 에 `kind:'exit'` 추가(고정 어두운 카드 `#1c1c1e` · 흐림 0.7 · 흐린 곳 눌러도 안 닫힘 · '아니요'(dl.no) / '종료'(dl.ok)). 글 색은 색 역할만 받으므로 흰색 + 투명도 0.56 으로 웹의 `#8e8e93` 을 근사.
- **앱(웹)**: `_showExitPopup` 이 먼저 `_ndlg.exit()` 를 시도하고 안 되면 웹 `#exitConfirmPopup`. 아니요·뒤로가기 → 닫고 `_backPressCount = 0`, 종료 → 닫고 `_exitConfirm()`. 설정 카드 문구에 '앱 종료 확인창' 추가.
- **글쓰기 뒤 알림**: 앱 전체에서 토스트가 꺼져 있어(`submitPost` 주석) 그릴 대상이 없다. 삭제 실패 알림은 단추 글자 바꿈이라 별도 팝업 아님. 남은 `confirm()` 은 신고 확인 1곳(`window.confirm`).
- **시험**: `dialog_engine` 44 · `screen_dlg_js.ui` 13(종료 확인 포함) · `settings_engine` 187 · `ScreenJvmTest` 360 · `screen_native` · `screen_set_js.ui` 45.
- **YJ가 할 일**: 워커 s80(`route-v2-2026-10-20s80`) Deploy(APK 재빌드는 s79 것 그대로면 됨).
- **남은 비네이티브**: 신고 `confirm()` · `#aiPreviewLabel`/`#congPreviewLabel` · 데이터 계층 · 지도 탭(SVG) · 그 뒤 웹 제거 → 애니메이션.

## 2026-10-20 엔진 s81 + APK 변경 — 네이티브화: 미리보기 라벨(알약) · 글 신고 확인창
- **YJ 지시**: "진행해줘"(남은 것 계속). 웹을 다 걷어낸 뒤 애니메이션을 다시 구현할 예정이므로 무지개 테두리(`preview-glow`, CSS 애니메이션)는 지금 웹 그대로 둔다.
- **엔진**: 새 `POST /screen/pvl`(cap 17, `engine/pvlabel.js` + `pvl-worker.js`). 웹은 사실만: `kind`(route · cong · ai) · `mode`(custom=예상 · metro=노선도) · `lbl`(웹 `#baseTimeDisplay` 글). 엔진이 글('예상 경로 · 오후 2:30' / '예상 혼잡도 · …' / '예상 브리핑 · …' / '노선도에서 설정한 경로'; 이모지 제거·40자) · 색(#ff9500 · 바탕 rgba(255,149,0,0.14)) · 크기(11 굵게, 여백 4/11, 둥글기 9)를 정한다. `dialog.js` 에 `kind:'report'`(글 신고 확인: 취소 / 신고) 추가.
- **APK(규격 17)**: `ScreenCore` 새 노드 `pill`(글 폭 + 좌우 여백만큼만 차지, 칸보다 길면 말줄임) · `ScreenView.drawPill`. 플러그인 cap 17.
- **앱(웹)**: 라벨 3개(경로 `#routePreviewLabel` · 혼잡도 · AI)마다 틀(`pvr` · `pvc` · `pva`, 저장값 `gdm_scrp_on` 공유, 설정 > '네이티브 미리보기 라벨' 기본 꺼짐). 카드 맨 위에 `#<kind>PvlNat` 자리를 만들고 네이티브가 맡는 동안 웹 라벨만 감춘다(`.pv-own`). `_updatePreviewHighlight` 끝에서 `_ndpvl.changed()`. `_lrReportMsg` 가 먼저 `_ndlg.report()` 를 시도(신고는 `_lrReportGo`), 안 되면 예전 `window.confirm`.
- **알려진 한계**: 라벨 자리 높이는 기기가 알려 주기 전 첫 순간 33dp 로 잡았다가 바로 따라간다 · 무지개 테두리·펄스 애니메이션 없음(웹 그대로) · 경로 결과 카드(`transitResultCard`)는 경로가 있을 때만 보이므로 그때만 route 라벨이 뜬다.
- **시험**: `pvlabel_engine` 24 · `screen_pvl_js.ui` 8 · `dialog_engine` 49 · `screen_dlg_js.ui` 15 · `ScreenJvmTest` 364 · `settings_engine` 188(본문 높이 상한 8200 으로) · 회귀 `screen_set_js.ui` · `screen_cong_js.ui` · `screen_ai_js.ui` · `screen_talk_js.ui` 통과.
- **YJ가 할 일**: 워커 s81(`route-v2-2026-10-20s81`) Deploy + **새 APK 빌드·설치**(cap 17). 설정에서 '네이티브 미리보기 라벨'을 켠다('네이티브 안내창'은 s79 것 그대로).
- **기기 미검증(전부)**: 알약 위치·크기 · 카드 맨 위 자리 높이 · 신고 확인창.
- **남은 비네이티브**: 데이터 계층(fetch · GPS→인덱스 추적 · 마커 가드 · eta 요청 · 버스 혼잡 fetch) · 지도 탭(SVG) · 무지개 테두리 · 그 뒤 웹 제거 → 애니메이션.

## 2026-10-20 엔진 s82 + APK 변경 — 데이터 계층 첫 조각: '네이티브 통신'(엔진 화면 요청을 앱 본체가 대신 보냄)
- **YJ 지시**: "진행해줘"(데이터 계층). 데이터 계층은 화면 그리기와 성격이 달라 먼저 웹의 통신을 훑었다: 웹 `fetch` 호출 약 100곳(엔진 `/screen/*` · `/route-v2-app` · `/ride-eta` · `/ride-alert` · `/commute-alarm` · `/reco-text` · board-writer `/talks` `/lroom` `/react` · 중계 `/weather` `/bus-stops` `/tago` · 외부 Valhalla/OSRM 등), 위치 `watchPosition` 계열 56곳, 타이머 `setInterval` 42 · `setTimeout` 414. 웹을 걷어내려면 이 중 '화면에 쓰는 데이터를 가져오는 일'과 '센서(GPS·기지국)를 모아 엔진에 보내는 일'을 앱 본체(자바)가 맡아야 한다. 계산 판정은 이미 대부분 엔진(`ride-track` · `ride-eta` · `ride-standby` · `ride-alert` · `route-follow`)에 있다.
- **이번 조각**: 서버 구동 네이티브 화면 틀(`_scrKit` 및 옛 틀 2곳)이 엔진에 화면을 요청하는 POST 를 웹 `fetch` 대신 플러그인 `ScreenNative.post({url, body, timeoutMs})`(순수 자바 `NetPost`)가 보낸다. 허용 범위는 길동무 서버 세 곳(https · 기본 포트 · 사용자 정보/역슬래시/공백 없음 — `ScreenCore.netAllowed`), 본문 20만자 · 응답 2MB · 제한 시간 1~20초 · 리다이렉트 안 따름.
- **APK(규격 18)**: `NetPost.java` 새 파일(CI 복사 목록에 추가) · `ScreenNativePlugin.post` · cap 18.
- **앱(웹)**: `window._nnet`(설정 > '네이티브 통신' 기본 꺼짐, 저장값 `gdm_nnet_on`). 꺼짐·옛 APK(cap<18)·post 가 막힘이면 같은 요청을 예전 웹 `fetch` 로 다시 보내 화면은 그대로 뜬다. 연속 3번 실패하면 이번 실행 동안 접는다. 서버가 4xx/5xx 로 답한 건 통신 실패로 세지 않는다. 공통 도우미 `window._nnetText(url, body, ms, ctl)`.
- **아직 웹 fetch 인 것**: 위 목록 중 화면 틀 밖의 모든 호출(경로 요청은 이미 `RouteFetchPlugin` · 후보 검색은 `HomeSearchPlugin` 이 앱 본체). 다음 조각 후보: ① 대화/게시판 서버 폴링(`/lroom` `/talks` 6초) ② 날씨·버스 혼잡 fetch ③ 센서 수집(GPS→`ride-track` 전송)을 `KeepAliveService` 상시화 ④ eta 요청.
- **시험**: `net_native_js.ui` 7 · `ScreenJvmTest` 368(허용 주소·주소 속임수 거절·제한 시간·보내기 거절) · `settings_engine` 189 · `screen_native` 13 · 회귀 `screen_set/dlg/pvl/talk/cong/ai` 통과.
- **YJ가 할 일**: 워커 s82(`route-v2-2026-10-20s82`) Deploy(설정 카드 문구 때문) + **새 APK 빌드·설치**(cap 18). 설정에서 '네이티브 통신'을 켠다.
- **기기 미검증(전부)**: 실제 HTTPS 요청·응답(한글 본문 인코딩) · 응답 시간 · 기기 네트워크 전환 중 실패 시 웹 복귀.

## 2026-10-20 엔진 s83 — 위치 판단기(PosFusion)를 엔진으로 옮김 + 방향 확정(웹 제거 · 한 번에 네이티브)
- **YJ 지시**: "gps부터해줘" / "어짜피 웹은 다 제거할거야. 최종적으로는 웹버전은 데이터 관리용 파일만. 지금부터 네이티브화된 부분은 웹 다 제거 (웹버전은 따로 데이터를 가지고 있어야 함, iOS 개발용)" / "이전에 네이티브된 부분도 웹은 제거" / "우선 모든부분 한번에 네이티브 시켜, 안되는 부분은 수정하는 방향".
- **엔진**: `engine/posfusion.js` + `pf-worker.js` → `POST /pos-fuse`. 상태 없는 함수 `posFuseRun({nowMs, stations:[{lat,lng,schedMs,xferFromPrev,name}], state?, seed?, startMs?, ev:[gps|motion|cell|arrived]})` → `{ok,state,best,median,fed}`. 웹 원본(지연 가설 31개 × (2N−1) 상태 HMM)과 같은 결과를 `test/posfusion_engine.test.js` 25개로 대조.
- **iOS 기준본**: `ios-reference/`(웹 전체 동결 사본, 앱 빌드 제외, 수정 금지). 이후 웹을 제거해도 여기에 남는다.
- **APK 변경 없음**(규격 18 그대로). **YJ가 할 일**: 워커 s83(`route-v2-2026-10-20s83`) Deploy.
- **다음**: 네이티브 껍데기(Activity·탭·상태·행동 라우터) 설계 후 구현. GPS 수집 → `/pos-fuse` → ride-standby 를 KeepAliveService 에서 돌리는 것부터. 기기 미검증(전부).

## 2026-10-20 s84 (브랜치 `native-shell`) — 웹 전부 제거, 순수 네이티브 껍데기 첫 APK
- **YJ 지시**: "웹 폴백/웹뷰 연동 코드는 1%도 남기지 마. 에러는 네이티브 안에서 처리·수정. www 는 삭제/보관, Activity·하단 탭·상태 관리까지 100% 네이티브로."
- **구조(이 브랜치에서만; main 은 그대로 옛 웹 앱)**: `www/` 삭제(웹 기준본 = `ios-reference/`), Capacitor·플러그인 12개·옛 CI·웹(Playwright) 시험·안드로이드 스텁·아이콘 원본(assets)·옛 인수인계 문서는 이 브랜치에서 지웠다(main 과 git 기록에 남아 있다 — 필요하면 `git show main:경로`). 새 Gradle 프로젝트 `shell-android/`(AGP 8.2.1, minSdk 26, Capacitor 없음, 소스는 `native/shell/` 뿐) + 새 워크플로 `.github/workflows/build-shell.yml`(push to native-shell, 시험 26개 → debug APK 아티팩트 `gildongmu-native-debug`).
- **`native/shell/`**: `ScreenCore`·`ScreenView`(그리기) · `NetPost`(허용 목록 통신, GET 추가) · `ShellCore`(순수: 탭·설정 사실·눌림→효과·팔레트, JVM 시험 37) · `ShellActivity`(웹뷰 없음: 위 내용 ScreenView + 아래 엔진이 그린 탭 막대 ScreenView, 저장은 SharedPreferences, 뒤로가기는 홈으로).
- **지금 되는 것(기기 미검증)**: 탭 막대(엔진 /screen/tabs) · 커뮤니티 탭 = 설정 화면(엔진 /screen/settings, 알림 스위치·도착 오차 기록·테마·아이디 저장/삭제). 나머지 탭은 '옮기는 중' 임시 화면. 설정의 하위 화면(web 행동)·약관·오류 로그는 '아직 옮기는 중' 알림.
- **엔진 쪽 남은 정리**: settings.js 의 웹 기능 스위치 행(scr* 등)·`/screen/*` 의 웹 전용 분기는 웹이 사라졌으니 걷어낼 대상(아직 안 건드림, 껍데기는 feat 를 비워 보냄).
- **다음 조각**: 홈/쇼핑/맛집/뉴스/게시판 탭을 엔진 화면에 잇기 → GPS 수집(KeepAliveService) → /pos-fuse · /ride-standby → 지도 탭 → 위젯·오버레이·알림.
- **남겨 둔 것(재사용 예정)**: native/ 의 Htl·Row·Scene·Metro·Widget 코어/뷰(빌드에는 아직 안 들어감). 옛 Capacitor 플러그인의 안드로이드 로직은 `git show main:native/XxxPlugin.java` 로 꺼내 쓴다.

## 2026-10-20 s85~s86 (브랜치 `native-shell`) — 탭 연결(커뮤니티·쇼핑) + 홈 탭 입력
- **s85**: 커뮤니티 탭 = 칩 줄(cchips) + 뉴스(원자료 받아 엔진 /screen/news, 기사 상세 대화상자) / 설정. 쇼핑 탭 = /screen/shop. `ShellCore` 에 슬롯 모델·Req·NewsRows 추가.
- **s86 홈 탭 입력(기기 미검증)**: `HomeCore`(순수 자바: 입력칸 글·활성 칸·고른 장소·후보·기준시각·경로 질의) + `HomeSearchCore`/`RouteFetchCore`(native/shell 로 이동). `ShellActivity` 가 입력 이벤트→엔진 /screen/home 재요청, 버스·장소 후보 받기, 위치 감지(LocationManager, 권한 요청), 기준시각 고르기(네이티브 대화상자), 경로 탐색 첫 응답(live=0)까지. 매니페스트에 위치 권한.
- **아직 없음**: 경로 결과 화면(엔진 `result.js` 이식 필요 — rhead 사실을 route 응답에서 만든다), 탑승 추적, 맛집/게시판/채팅/지도 탭, GPS 상시 수집(KeepAliveService), 위젯·오버레이·알림.
- **시험**: `node test/shell_native.test.js`(ANDROID_JAR 지정) 5 통과 · JVM 89점검.

## 2026-10-20 엔진 s87 + native-shell — 경로 결과 카드(엔진 `/screen/result`)
- **YJ 지시**: "전부 네이티브로, 웹의 규칙·애니메이션 다 적용, 모든 계산은 엔진" / "웹은 다 지울 거야. 모든 구동이 네이티브와 엔진만으로".
- **엔진**: `engine/result.js` + `result-worker.js` → `POST /screen/result` `{cap≥12, r:{data(경로 응답 그대로), tab, a, b, bt, rb, now, tz, th, fav}}`. 웹 `_convertEngineRoutes`·`_normStop`·`_rvApply`·탭 대표 고르기·머리줄/탭/타임라인 사실 모으기를 엔진으로 옮겼다(`ios-reference` 와 대조 시험 22). 출력은 rhead 의 h·t·l·k 를 한 panel 로 묶은 화면.
- **앱**: `HomeCore` 가 받은 경로 응답을 그대로 들고(가공 없음) 탭·닫기·즐겨찾기 누름을 구분, `ShellCore.mergeBodies` 가 홈 입력 화면 뒤에 결과 본문을 이어 붙임, `ShellActivity.goRoute` 가 live=0 → follow 지시대로 전체를 받음.
- **없음/다음**: 즐겨찾기 저장·목록(현재 안내만), 장거리 고르기(rh.ld.*), 공지·제보 줄(part n), 내 위치 마커/대기(lv, 탑승 추적과 함께), 재조회(follow retry), 기준시각 재탐색.
- **YJ가 할 일**: 워커 s87(`route-v2-2026-10-20s87`) Deploy + 새 APK.

## 2026-10-20 엔진 s88 + native-shell — 게시판·실시간소통 탭 네이티브 연결
- **게시판(`BoardCore`)**: 서버 `/posts` 글을 엔진 줄로 옮겨 `/screen/board` 에 보냄. 반응(좋아요/ㅋㅋ/ㅠㅠ: 켜면 표시 +1, 한 번 더 누르면 끔)·신고/삭제 두 번 눌러 확정(3.5초)·댓글(서버 `/comments`, 글 펼칠 때 받음)·내 글 보관·글쓰기 시트(엔진 `/screen/write`, 서버 `/post`). 엔진 `board.js` 가 서버 글 규칙(정치·분쟁 소재 빼기, 숫자만 다른 같은 글 하나만, 조회수 0 이면 번호·경과시간으로 보정)을 웹과 같게 한다(웹 함수 대조 시험).
- **실시간소통(`ChatCore`)**: 전체 방 `/talks`, 노선 방 `/lroom`(6초 폴링, 화면이 보일 때만), 공식 공지 `/line-notices`, 보내기 `/react`, 글 신고 `/lreport`(안내창 확인). 엔진 `chat.js` 가 '내 노선'(지금 경로의 지하철 구간 + 탄 기록) 순서와 노선 색(타임라인과 같은 표)을 정하고 `info.pl`(전체 방 글에 붙일 노선)을 준다.
- **경로 결과 → 실시간소통 연결**: `/screen/result` 의 `info.sec` 를 앱이 `ChatCore.routeSec` 로 넘김.
- **없음/다음**: 포인트(글쓰기 +10P)·현장제보 하루 3회·욕설 거르기(지금은 서버가 거절하는 것만), 탄 노선 기록(my_lines)은 경로 확정/탑승 시작과 함께, 맛집·지도·AI/혼잡도/대화 카드, 탑승 추적·GPS 서비스·알림·위젯.
- **YJ가 할 일**: 워커 s88(`route-v2-2026-10-20s88`) Deploy + 새 APK.

## 2026-10-20 엔진 s90 + native-shell — 맛집 탭 네이티브 연결
- **엔진 `food.js`**: 앱이 보내는 것은 사실(`stn`·`gps`·`dl`·`st`·`flt`·`fail`)과 서버/공공데이터 **원자료**(`s`·`u`)뿐. 도착역 → 표(HOME_STNS) 좌표, 도착역이 없으면 기기 위치에서 **가장 가까운 역**(웹 `_foodLoadNearby`와 같은 계산), 서버·공공데이터 중복 정리·거리 재기(웹 `haversineM`)·거리순(웹 `_foodMergeList`)을 모두 엔진이 한다. `st:'done'` 은 엔진이 ready/none 으로 정함. 응답 `info.ctr`(중심)·`info.go`(눌림 번호 → 가게 사실).
- **가게 시트**: `f.sel`(가게)+`f.me`(기기 위치)를 보내면 `foodsheet` 화면과 `info.nv`(네이버/카카오 걷기 길찾기·가게 정보의 앱 스킴+웹 주소)를 돌려줌. 웹의 Leaflet 지도 시트는 외부 지도 앱 열기로 대체.
- **앱 `FoodCore`**: 도착지(홈에서 고른 것)·기기 위치 보관, 서버 `gildongmu-food /food`(400곳) + 공공데이터 `/tago`(최대 3쪽) 받기, 10분 캐시, 칩은 엔진이 `alts:'chips'` 로 한꺼번에 계산해 요청 없이 전환. 통신 허용 목록에 `gildongmu-food.phg0643.workers.dev` 추가.
- **웹과 다른 점**: 웹의 오프라인 내장 목록(STN_FOOD)은 옮기지 않음 → 위쪽(순위·별점)은 서버 맛집, 아래쪽('공공데이터')은 공공데이터. 카카오 가게 ID 검색(장소 상세 바로 열기)은 검색 주소로 대체.
- **시험**: food_engine 140(원자료 정리·가까운 역·시트 웹 대조 포함), JVM FoodCore 점검 추가.
- **YJ가 할 일**: 워커 s90(`route-v2-2026-10-20s90`) Deploy + 새 APK. 기기 미확인(위치 권한 흐름·외부 지도 앱 열기).

## 2026-10-20 엔진 s91 + native-shell — 지도 탭 네이티브 연결(지하철 노선도 + 버스)
- **엔진 `map.js`** (`POST /screen/map`): 머리줄(버스/지하철 · 지역 · 역 검색 · 내 위치 · 14호선 필터), 본문, 역 팝업(`mapstn`: 출발/도착/시간표), 시간표(`maptt`). 역 → 노선 표(MSM+별칭), 검색, 가까운 역, 시간표 요약 모두 엔진. 웹 MSM 869역과 동치 시험.
- **노선도 그림**: 옛 `MetroMapView/Renderer/Camera/Data` 를 `native/shell/` 로 옮겨 `assets/metro_native.bin` 을 읽음. 역을 누르면 엔진 팝업 시트.
- **버스(수도권 우선)**: 앱은 내 위치만 보냄 → 엔진이 `info.bus.need`(받아 올 공공 API 주소)를 돌려줌 → 앱이 `/tago?url=` 프록시로 받아 본문 그대로 `f.bus.res` 에 담아 다시 묻기(위치→정류장→도착정보, 최대 3번). 해석(서울 TOPIS XML / TAGO JSON, 중복 25m 정리, 역 출구 350m 안 우선·목록 길이 확장, 도착 줄)은 전부 엔진. 앱이 받는 주소는 `apis.data.go.kr`·`ws.bus.go.kr` 만.
- **웹과 다른 점**: 경기 GBIS·D1 `/bus-stops` 폴백·즐겨찾기/순서/별명·버스 지도는 아직 안 옮김(경기권은 TAGO 결과만). 서울 TOPIS 가 키 인증 실패면 TAGO 로 내려감.
- **시험**: map_engine 63, JVM MapCore(버스 중계 포함) 통과.
- **YJ가 할 일**: 워커 s91(`route-v2-2026-10-20s91`) Deploy + 새 APK. 기기 미확인(노선도 터치·위치 권한·실제 공공 API 응답).

## 2026-10-20 엔진 s92 + native-shell — 경로 결과 카드 남은 부분(장거리 다시 고르기 · 공지/제보 줄 · 예상 재조회 · 즐겨찾기)
- **장거리 다른 편**: 엔진 `result.js` 가 칩 번호별 질의(`info.ld.m/g` = `&ldMode=…&ldGrade=…&ldDepTs=…`)를 만들어 준다. 앱은 지난 탐색 질의(`lastQs`)에 덧붙여 다시 받아 `r.ld2` 로 보내면, 엔진이 그 응답의 장거리 경로만 바꿔 끼운다(웹 `_ldReselect`).
- **공지·지연 제보 줄**: 앱이 `info.sec`(내 지하철 노선, 최대 6)을 보고 `/line-notices`(route-v2)·`/lalerts?lines=`(board-writer) 원자료를 받아 `r.off`·`r.al` 로 보낸다(60초 캐시). 문장·색·'노선 방 보기'(`rh.room.<i>` → 실시간소통 탭 그 노선) 는 엔진 rhead part n.
- **'예상' 버스 재조회**: 엔진 `follow.retry`(12/16/20초)마다 `&pm=&pa=` 를 붙여 다시 받고, `follow.better` 일 때만 결과를 바꾼다(웹 `_estRetry`). 기준시각을 직접 고른 탐색은 안 한다. 기준시각을 바꾸면(결과가 떠 있고 출발·도착이 정해졌으면) 그 시각으로 다시 찾는다.
- **즐겨찾기**: 새 엔진 `fav.js` → `POST /screen/fav`(최대 8개 · 중복 · 같은 역 규칙 · 이름 기본 'A→B' · 역 이름 → 노선/좌표 풀기). 앱 `FavCore` 는 저장 목록 글(`mk_favorites`)을 그대로 보내고 엔진이 준 새 목록을 그대로 저장. 시트에서 즐겨찾기를 누르면 출발·도착을 정하고 바로 경로 찾기.
- **웹과 다른 점**: 즐겨찾기는 지하철역 경로만(웹과 같음, 웹의 '새로 등록' 입력 폼은 안 옮김 — 경로를 찾은 뒤 '빠른 등록'). 예전 웹 저장값(localStorage)은 옮기지 않음.
- **아직**: 내 위치 마커/대기(`lv`)는 탑승 추적과 함께(#261).
- **시험**: result_engine 30, fav_engine 14, JVM(HomeCore·FavCore) 통과.
- **YJ가 할 일**: 워커 s92(`route-v2-2026-10-20s92`) Deploy + 새 APK. 기기 미확인(실제 재조회 응답·노선 방 이동).

## 2026-10-20 엔진 s93 + native-shell — 홈 카드 4종(AI 크루 · 혼잡도 · 대화 · 세부경로 시트)
- 엔진 `engine/hcards.js` + `hcards-worker.js`(POST `/screen/hcards`): 기기 사실(위치·시각·경로 사실·최근 대화)만 받아 기존 AI(cap14)·혼잡도(cap13)·대화(cap15) 엔진을 한 번에 묶어 패널 3장을 만든다. 시험 `test/hcards_engine.test.js` 15개(CI 표에 추가).
- 앱 `HcardsCore`(5분 AI 갱신 시각·열쇠·눌림 ai.refresh/tk.open/tk.send), `ChatCore.recentTalksJson/talkCount/talkMark`, `HomeCore.resultFacts`(결과·카드 묶음 공용, 경로 없으면 "null"), `ShellActivity`(홈 5초 틱, 카드 병합 `ShellCore.mergeBodies`).
- 세부경로 시트: `result.js` `view:'detail'`(`resDetailScreen`) — 구간마다 노선·소요·시각 범위, 누르면 정거장별 시각 펼침(rd.tg.N), 카카오맵/네이버 길안내 주소는 엔진이 만든다(`info.nav`, 앱 주소 + 웹 대체). 결과 카드에 `rh.detail` 단추. 앱은 `HomeCore.actDetail/detailRequest/onDetail` + `ShellActivity.openDetailSheet`(Dialog+ScreenView, 앱 주소는 kakaomap:// · nmap:// 만 허용).
- 한계: 혼잡도 3D 캐릭터 장면 미이식, AI 브리프의 날씨·다음 열차 null, 기기 미확인. 안드로이드 계층 컴파일은 CI에서만 한다.
- **YJ가 할 일**: 워커 s93(`route-v2-2026-10-20s93`) Deploy + 새 APK.

## 2026-10-20 엔진 s94 + native-shell — 탑승 추적(경로 확정 → 포그라운드 서비스 → 하차/환승 알림 · 결과 카드 내 위치)
- 엔진 `engine/ride-start.js` + `ride-start-worker.js`(POST `/ride/start`, 시험 `test/ride_start_engine.test.js` 19개·CI 표에 추가): 결과 화면 사실(r)로 `/ride-standby` 의 초기 state 를 만든다 — 노드(출발+역·정류장, 노선·계획 분), 영점용 정류장(좌표·도착 ms·버스 여부·마지막), 알림 대상(`raTargets`: 환승 하차역 · 최종 하차), 시각표 기준(첫 구간이 지하철이면). 장거리·시각/좌표 없는 옛 응답은 `{ok:false,msg}`.
- `rhead.js`: `rheadTrkPrep`(화면과 시작이 같은 사실 정리) · `rheadTrkPoints` 내보냄, 점마다 `la/lo/ms/sty` 추가. 타임라인 마커·칸별 시각은 노드 번호 `lv.pn/lv.na` → 칸 번호로 엔진이 바꾼다. `result.js`: `r.lv`(대기 모드 pos·arr·curIdx) → 마커/시각, `r.ride` → 상태 박스 + [안내 종료], 세부경로 시트에 [이 경로로 탑승 시작]/[탑승 안내 종료]. `ride-standby.js` 출력에 `pos`·`arr` 추가(워커 사본 sync).
- 앱: `RideCore`(요청 본문·응답 읽기·위치 모으기·저장/복원, 순수 자바) · `RideService`(포그라운드 서비스, foregroundServiceType=location, GPS+네트워크 위치 → 5초(엔진 nextMs, 2~8초)마다 `/ride-standby`, 상주 알림 + 알림 채널 + 엔진이 준 진동 무늬, START_STICKY 복원 30분) · `RideWidget`(홈 위젯: 엔진 글 그대로) · `HomeCore`(routeId·rideJson/lvJson·rh.stop/rd.confirm/rd.stop) · `ShellActivity`(권한 요청, startRide/stopRide, 5초 틱에서 서비스 상태를 카드에 반영). 매니페스트: FOREGROUND_SERVICE(+LOCATION)·POST_NOTIFICATIONS·VIBRATE, service, widget receiver, res/layout·xml·drawable 추가.
- 한계(정직하게): 기기 미확인. 승차 전 대기/승차 확정 판정은 옮기지 않았다(누른 시점에 이미 탔다고 본다). `/pos-fuse` 위치 융합·기지국 선행·버스 경로 확정 UI·플로팅 오버레이(SYSTEM_ALERT_WINDOW)·알림 종류별 끄기(allowed)는 미이식 — 알림은 상주 알림 + 헤드업 알림으로 대신한다. 앱 프로세스가 죽었다 서비스만 되살아나면 결과 카드는 다시 안 뜬다(알림·위젯은 이어짐).
- **YJ가 할 일**: 워커 s94(`route-v2-2026-10-20s94`) Deploy + 새 APK. 첫 사용 시 위치·알림 권한 허용.

## 2026-10-20 엔진 s95 + native-shell — 마무리(앱 규칙 엔진 · 화면 움직임 · 설정 정리 · 옛 웹 시절 자바 걷어냄)
- **규칙 엔진** `engine/rules.js` + `rules-worker.js`(POST `/rules`, 상태 없음, 시험 `test/rules_engine.test.js` 26개·CI 표에 추가): `check`(비었나 · 욕설 — 웹 `_BAD_WORDS` 와 같은 목록, 공백 끼워 넣기 우회 막음 · 현장제보 하루 3회) · `award`(글쓰기 +10P · 탑승 안내 시작 +10P · 현장제보 3~8P 확률 35/25/18/12/7/3 추첨 — 무작위 수는 기기가 보냄) · `view`(총점 · 등급 · 다음 등급까지) · `mylines`(탄 노선 기록 정리). 저장값 `pt` 는 엔진이 만든 그대로 앱이 보관(`mk_pt`).
- 앱: `RulesCore`(요청 본문 · 답 읽기 · 저장, 순수 자바) + `ShellActivity` 연결 — 글쓰기(엔진 검사 → 서버 등록 → 포인트 문구), 댓글 · 채팅 · 홈 한마디(검사 통과해야 올림, 거절되면 입력칸 유지), 탑승 안내 시작(+10P, 탄 노선 `my_lines` 기록). 엔진이 안 닿으면 막지 않는다(서버 필터가 한 번 더 거른다). `ShellCore.settingsFacts` 에 `pt`·`day`(`mk_today`, 화면 요청 직전에 껍데기가 넣음) 추가.
- **설정** `settings.js`: 웹 기능 스위치(feat) 줄 · settingsStat 제거, "포인트" 칸 추가(등급 · 다음 등급까지). 시험 157.
- **움직임**: 시트는 아래에서 올라오며 나타나고(220ms) 탭 화면은 살짝 페이드(140ms). 지도 마커 맥박/이동은 기존 `ScreenView` 것.
- **걷어냄**: 이 브랜치에서 쓰지 않는 옛 캐패시터 시절 자바(`native/*.java · *.kt · res/`)와 그 JVM 시험(Htl · Row · Scene · Store · Widget · AwtCv). `main` 에는 그대로 있다. 워크플로(`.github/workflows/*`)는 데이터 수집용이라 그대로 둠(공휴일 갱신은 `main` 의 `www/` 를 고치는 것이라 이 브랜치와 무관). `ios-reference/` 는 iOS 기준본이자 동등성 시험 입력이라 유지.
- **한계(정직하게)**: 전부 기기 미확인. 혼잡도 3D 캐릭터 장면 · 웹 역 맛집 목록 · 카카오 장소 ID 조회 · Leaflet 지도 · 버스(경기 GBIS · D1 · 즐겨찾기 · 지도) 미이식. 즐겨찾기 '새로 등록' 입력 폼 · 옛 웹 localStorage 즐겨찾기 이전 없음. AI 브리프에 날씨 · 다음 열차 없음. 탑승 추적: 승차 전 대기 판정 · `/pos-fuse` · 떠 있는 오버레이 · 알림 종류별 켜기/끄기 연결(`np_arrive`/`np_transfer` → `allowed`) 없음, 앱이 죽으면 결과 카드는 안 돌아옴(알림 · 위젯은 계속).
- **YJ가 할 일**: 워커 s95(`route-v2-2026-10-20s95`) Deploy + 새 APK. 첫 탑승 안내 때 위치 · 알림 권한 허용.

## 2026-10-21 s95b — 탑승 알림 종류별 켜기/끄기 연결 (엔진 변경 없음, 워커 그대로 s95)
- 설정의 "도착 알림"(np_arrive) · "환승 알림"(np_transfer)을 끄면 탑승 시작 때 `RideCore.offKinds` 가 끈 종류(near_arrive2 · near_arrive · arrive / transfer2 · transfer)를 `allowed:{종류:false}` 로 실어 보내고, 엔진 `ride-start` 가 state.cfg.allowed 에 넣어 `ride-standby` 가 그 종류를 막는다. 시험: ride_start_engine 21, JVM RideCore.
- 앱이 죽은 뒤 결과 카드 복원은 하지 않기로 함: 경로(홈 결과)가 저장되지 않아 붙일 카드가 없다. 알림(종료 버튼)·위젯은 계속 동작.
- 남은 큰 것: 승차 전 대기 판정(boarded:false 일 때 승차 감지), `/pos-fuse`, 떠 있는 오버레이.

## 2026-10-21 엔진 s96 — 승차 대기 → 승차 감지 (`ride-standby.rsWait`, `ride-start` cfg.waitBoard)
- `/ride/start` 가 만든 state 는 `cfg.waitBoard:true`(요청 `r.wait:false` 로 끌 수 있음). `/ride-standby` 첫 위치 틱에서 첫 승차역(pass:false 정류장) 출발 시각이 아직 안 지났거나 90초 안쪽이면 **승차 대기**를 건다 — `eta.boarded=false · notDeparted=true` (ride-eta 가 승차역 이후를 예정 시각 그대로 둠), 상주 글 `승차 대기 · 역 시각 · 도착지까지`, 하차·환승 알림 보류.
- 감지: 승차역 150m 안에 한 번이라도 있었고(`seen`) → 400m 이상 벗어나며 최근 15초 이상 구간 속도가 4m/s(걷는 속도 3.0 보다 빠름) 이상이면 승차 확정 — 첫 승차역 통과 증거(gps, 역 근처 마지막 시각)를 넣고 평소 흐름. 걷는 속도로 멀어지면 승차가 아니다. 출발 시각 8분 뒤까지 감지 못 하면 시각표대로 이어간다(알림이 영영 안 울리는 것 방지). 출발 시각보다 90초 넘게 늦게 시작했으면 이미 탄 것으로 본다.
- 시험: ride_start_engine 32(대기 시작·역 도착·승차 확정·걸어서 멀어짐·8분 뒤 시각표·늦은 시작·끄기·알림 보류). 워커 `route-v2-2026-10-20s96`. 기기 미확인(실제 GPS 정확도 · 지하 신호 끊김).
- 남은 것: `/pos-fuse` 위치 융합, 떠 있는 오버레이. 대기 중엔 결과 카드 내 위치 마커(pos)가 비어 있다.

## 2026-10-21 엔진 s97 — AI 브리프에 날씨 (앱 수정 없음)
- `hcards.js`: `hcWxPoints(f)` 가 날씨를 볼 두 지점을 정한다(wF = 지금 위치, 없으면 경로 출발역 · wT = 경로 도착역; 역 이름은 `home-stations` 표에서 찾고, 버스 정류장처럼 표에 없으면 지점 없음). `f.wx = {wF,wT}`({temp,txt,rain}) 가 있으면 AI 브리프(`aicard` → `home-brief`)에 그대로 쓴다. 날씨 값이 없으면 날씨 말을 하지 않는다.
- `hcards-worker.js`: Worker 가 `sceneWeather`(subway-api `/weather`, 10분 캐시, 2.5초 제한)로 두 지점 날씨를 받아 `f.wx` 에 넣어 준다. 앱은 바뀐 게 없다(새 APK 불필요). 실패하면 날씨 없이 계산.
- 시험: hcards_engine 23(지점 정하기 · 값 반영 · 값 없을 때 · 워커 안에서 /weather 두 번 호출). 워커 `route-v2-2026-10-20s97`.
- 지하철 '다음 열차'(`af.nt`)는 이미 경로 응답 구간의 `nextTrain`(next-train 엔진이 붙임)을 쓰고 있었다 — 이전 인수인계의 '다음 열차 없음' 한계는 틀린 말이었고, 경로 응답에 그 값이 실려 오면 AI 글에 들어간다(없으면 말하지 않음). 날씨만 비어 있던 것을 이번에 채웠다.

## 2026-10-21 엔진 s98 + native-shell — 즐겨찾기 "새로 등록" 폼
- 엔진 `fav.js`: 즐겨찾기 시트에 새 칸 — 이름(`fvn`) · 출발역(`fvs`) · 도착역(`fvd`, 글자 바뀔 때마다 알림 `watch`) · "⭐ 즐겨찾기 등록". 앱은 폼 상태 `f.form={n,s,d,act}` 를 들고 있다가 그대로 보내고, 엔진이 후보 줄(이름이 같은 역 > 앞부분이 같은 역 > 나머지, 노선 모아서 최대 6개)과 채우기(`op:pick`)·등록(`op:new`: 정확한 역 이름이거나 후보가 하나뿐일 때만, 출발=도착 · 중복 · 최대 8개 거름, 이름 비면 A→B, 20자)을 정한다. 돌려주는 `info.form` 을 앱이 다시 들고 있는다.
- 앱 `FavCore`(폼 상태 · `onText` · `sync` · `endActive` · pick/new 요청), `ShellActivity.SheetHost.onText` 로 칸을 쓰는 동안 시트를 다시 받는다(포커스가 빠지면 250ms 뒤 후보 닫음, 후보 줄 누르기 허용).
- 시험: fav_engine 26 · JVM FavCore 폼. 워커 `route-v2-2026-10-20s98` + 새 APK. 기기 미확인(실제 키보드 · 포커스 이동 중 다시 그리기).
- 예전 웹 localStorage 즐겨찾기 이전은 여전히 없다.

## 2026-10-21 엔진 s99 + native-shell — 경기 버스(GBIS) · 서버 정류장 표(D1) · 정류장 위치 보기, 그리고 `/tago` 주소 바로잡기
- **버그 수정(중요)**: 지도 탭 버스 도착정보(`MapCore.busFetchUrl`)와 맛집 공공데이터(`FoodCore.publicUrl`)가 `/tago?url=` 을 **route-v2 가 아니라** 서버 주소(`ShellCore.BASE`)로 불러 왔다. `/tago` 프록시는 subway-api(gentle-lab) 워커에만 있다(`deploy-worker.yml` 가 확인하는 라우트) → 둘 다 `ShellCore.NEWS_BASE` 로. 이 수정 전에는 버스 도착정보·맛집 공공데이터가 404 였을 것(기기 미확인).
- 엔진 `map.js` 버스: 경기 상자(남36.9 북38.3 서126.3 동127.9) 안이면 GBIS `getBusStationAroundListv2` 를 TAGO 와 같이 요청(서울이면 TOPIS 도). 정류장 고르기는 웹 `_fetchNearStops` 와 같은 우선순위 — 서울 TOPIS > (인천 상자 밖 경기: GBIS > TAGO | 인천 상자 안: TAGO > GBIS) > 모두 비면 서버 정류장 표 `GET /bus-stops?lat&lng&radius=800`(D1, 시 코드 0 이면 좌표 상자로 추정). GBIS 도착정보(`getBusArrivalListv2?stationId=…`)는 웹 `_ggArrivals` 규칙 그대로: 초 우선(없으면 분×60), 1시간 넘는 예측과 운행종료(STOP) 제외, 첫 차만 잘렸으면 둘째를 앞으로, 노선 유형(일반 · 마을 · 직행좌석…) 글, 행선지가 곧 방면. `resultCode` 0·4 만 정상(JSON 이 아니면 인증 실패로 보고 TAGO 로).
- 정류장마다 "위치 보기 · 길찾기" 단추(카카오맵 링크, 앱은 `open` 행동으로 외부 열기) — 웹의 Leaflet 정류장 위치 패널 대신.
- 웹의 버스 즐겨찾기는 `_selectBusFavRoute(){return false}` 로 이미 꺼진 자리였고 실제 기능이 없어서 옮길 것이 없다. 웹에 있던 정류장 위치 패널(Leaflet 지도)은 외부 지도 단추로 대신했고, 앱 안 차량 위치 지도는 없다.
- 시험: map_engine 76(GBIS 정류장/도착/우선순위/D1/위치 단추) · JVM(`busFetchUrl` GBIS 프록시 · D1 직접 · 막힘). 워커 `route-v2-2026-10-20s99` + 새 APK.

## 2026-10-21 엔진 s100 + native-shell — 혼잡도 카드 3D 캐릭터 장면
- 엔진 `hcards.js`: 혼잡도 카드 맨 위에 `scene` 노드(`h:170`, `sc`=sceneDecide 결과를 JSON 글로 담음). 시간대·날씨(f.wx.wF)·계절·대표 캐릭터·등장 순서·동작 대본은 모두 `sceneDecide` 가 정한다. 홈에서는 늘 idle(대기실) 장면 — 탑승 중 wait/ride/alight 장면은 탑승 안내 쪽 사실(here/boarded)이 필요해 아직 안 보낸다.
- 앱: 예전 장면 코드(SceneCore · SceneActs · SceneArt · SceneModel · SceneUtil · SceneHaptics · SceneCv · AndroidCv · SceneDriver)를 `native/shell` 로 다시 가져왔다(순수 자바 + 안드로이드 도화지). `ScreenCore` 가 `scene` 노드를 읽고(K_SCENE), `ScreenView.drawScene` 이 화면 픽셀 좌표로 그린다: 보이는 동안만 화면 박자로 이어 그리고(안 보이면 저절로 멈춤), 창에서 떨어지면 비트맵을 돌려준다. 캐릭터를 꾹 누르면 잡혀서(진동) 끌 수 있고 — 잡고 있는 동안은 목록이 밀리지 않으며 — 놓으면 캐릭터별 착지 연출(land)이 나온다.
- 스프라이트 시트 7장(`assets/chars3d/*.webp`, 약 830KB)은 `ios-reference/chars3d` 와 같은 파일을 복사.
- 시험: `scene_native.test.js`(엔진 장면 7개를 SceneCore 에 먹여 JVM 점검 + 시트 동일 + 순수성 + 연결) · hcards_engine 26 · ScreenJvmTest(scene 노드). SceneJvmTest 의 솜사탕 크기 점검은 "착지 연출이 끝난 순간" 기준으로 고쳤다(그 뒤 평소 동작이 마음대로 키워서 장면마다 달랐음). 워커 `route-v2-2026-10-20s100` + 새 APK.
- **기기 미확인**: 실제 그림(웹 그림과 눈으로 비교 안 함), 스크롤과 잡기 충돌, 진동, 프레임 속도.

## 2026-10-21 엔진 s101 + native-shell — 예전 즐겨찾기 가져오기 · 떠 있는 안내(오버레이) · 새 위치 판단기 보정(실험)
- **예전 즐겨찾기 가져오기** (`LegacyCore` + `ShellActivity.importLegacy`): 같은 앱 이름(`com.dullyyj.subway`)으로 덮어 설치하면 예전 웹뷰의 localStorage(크롬 leveldb) 파일이 앱 폴더에 남아 있다. 거기서 `mk_favorites`([{s,d,name}] — 새 앱과 같은 키·모양)를 한 번만 찾아, 새 앱 즐겨찾기가 비어 있을 때만 넣는다. 쓰기 기록(.log)은 압축이 없어 찾을 수 있고, 압축된 표(.ldb) 안의 값은 못 찾을 수 있다 — 못 찾으면 아무것도 안 한다. 합성 바이트로만 시험(실제 파일 모양은 기기 미확인). 다른 옛 데이터(최근 경로 등)는 가져오지 않는다.
- **떠 있는 안내(오버레이)**: 엔진 `ride-start` 가 상태에 `ovl`(정류장 이름·도착 시각 칸 + 노드 번호)을 실어 주고, `ride-standby` 가 `overlay{line1 현재▸다음, line2 남은시간, banner, alert 0~2}` 를 돌려준다(원래 있던 계산). 앱: `RideCore` 가 값을 읽고, `RideService` 가 설정(`ovl_on`)이 켜져 있으면 `RideOverlay`(TYPE_APPLICATION_OVERLAY 작은 막대: 누르면 앱으로, 위아래로 끌어 옮김, 하차 2정거장 전=주황 · 1정거장 전=붉게)에 그린다. 매니페스트에 `SYSTEM_ALERT_WINDOW`. 설정 화면의 "다른 앱 위에 표시" 줄(`pg.ovl`)을 누르면 하위 화면 시트가 열리고(엔진 `settingsScreen({cap:8,p:'ovl'})`, `pf.nv` 로 웹 진단 도구 버튼은 뺌) 스위치를 켜면 권한이 없을 때 기기의 허용 화면으로 보낸다. `SETTINGS_CAP` 3→8: 나머지 하위 줄(출퇴근 브리핑·위젯·하차 추천 시험·개발자 도구)은 아직 "옮기는 중" 안내만 뜬다.
- **새 위치 판단기 보정(실험, 기본 꺼짐)**: 같은 하위 화면의 "새 위치 판단기 보정" 버튼(`pf.live`)으로 켠다. 켜면 `/ride/start` 요청에 `pf:true` → 상태 `cfg.pfLive`. `ride-standby` 가 받은 위치들을 PosFusion(`posFuseRun`)에 먹여(상태 `st.pf` 가 요청에 실려 오감 — 10역 7KB · 40역 32KB) 확신 0.9 이상이면 그 역(dwell=서 있음 · seg=막 떠남)을 통과 증거로 보탠다(최대 3역 앞까지). 영점이 못 잡는 낮은 정확도 위치에서 역을 메운다. 승차 대기 중에는 안 쓴다. 한계: 터널처럼 위치가 아예 끊긴 구간을 메우는 힘은 약하다(판단기도 증거가 있어야 확신한다). 실제 지하철 탑승으로 검증 안 됨 — 그래서 실험 스위치.
- 시험: ride_start_engine 39(ovl 틀 · 오버레이 값 · 판단기 켬/끔) · settings_engine 159(nv) · JVM(LegacyCore · routePage · RideCore 오버레이/pf 본문). 워커 `route-v2-2026-10-20s101` + 새 APK. **기기 미확인**: 오버레이 창 모양·끌기·권한 화면 이동, 옛 leveldb 파일 모양, 판단기 켠 상태의 실제 정확도.
- 남은 것: 설정 하위 화면 4개(출퇴근 브리핑·캐릭터 위젯·하차 추천 시험·개발자 도구), 탑승 중 장면(wait/ride/alight), 옛 최근경로·포인트 등 가져오기.

## 2026-10-21 엔진 s102 + native-shell — 탑승 중 캐릭터 장면(기다림·탑승·하차)

- 혼잡도 카드 맨 위 장면(`scene` 노드)이 탑승 중에도 바뀐다. 엔진 `hcards` 요청 `f.rd`(탑승 장면 재료: 현재 위치·탄 곳·남은 정류장·키)를 받아 `hcRideNodes(rd)` → `sceneDecide` 가 wait/ride/alight 를 고르고 `hcSceneNode(...,rd)` 가 `{t:'scene',sc}` 를 만든다. 지하철 탑승 중은 장면 대신 기존 혼잡도 카드를 그대로 보여 준다(mode null + cong).
- 앱: `RideCore.sceneJson()` 이 저장된 탑승 상태에서 재료를 뽑고, `RideService.liveScene` 이 5초 주기 결과로 갱신, `HcardsCore.rideScene` 이 `rd` 로 실어 보낸다. 앱은 그림만 그리고 판단은 엔진.
- 시험: hcards_engine 31 · JVM(RideCore.sceneJson · HcardsCore rd 키). 워커 `route-v2-2026-10-20s102`. 기기에서는 확인 못 함.
- 남은 것: 설정 하위 화면(출퇴근 브리핑·하차 추천 시험·절전 제외·캐릭터 위젯·개발자 도구), 옛 최근경로·포인트 가져오기.

## 2026-10-21 엔진 s103 + native-shell — 설정 하위 화면 2개(절전 제외 · 하차 추천 시험) + 하차 7분 전 추천 알림

- **절전 제외(`sam`)**: `PowerInfo` 가 기기 사실(배터리 최적화 제외 여부 · 앱 배터리 제한됨 · 앱 대기 등급)을 읽어 엔진 `sam` 화면에 보낸다. `sam.open` = 삼성 자동 절전 목록 → 안 열리면 앱 정보, `bat.req` = 배터리 최적화 제외 요청(매니페스트 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`) → 목록 → 앱 정보. 설정 첫 화면의 갤럭시 줄은 `onResume` 에서 저장소 `dev_sam/dev_samw` 로 갱신.
- **하차 7분 전 추천 알림(새 기능 — 네이티브엔 원래 없었다)**: 엔진 `ride-standby` 가 `reco{fire,why,dest,remSec,slot,dinner,alertAt,key,arrMs,remMin,loc}` 를 돌려준다(`arrRecoWhen` 규칙: 도착 7~1분 전 · 한 여정 한 번 · 30분 중복 방지 · `cfg.allowed.arrive_reco===false` 면 끔 · 대기/이탈 중엔 안 함). `RideCore.onStep` 이 fire 면 `/reco-text` 본문(`recoBody`: 도착지 좌표로 맛집 서버, aiCopy, pickShop)을 만들고 `RideService.fireReco` → `RecoNotify.send`(두 번까지 시도, 제목·본문은 엔진 글 그대로). 설정의 "하차 추천" 알림 스위치(`np_arrive_reco`)는 `RideCore.offKinds` 에 `arrive_reco` 로 실린다. **날씨는 아직 안 보낸다**(엔진은 날씨 없이도 문구를 만든다).
- **하차 추천 시험(`arr`)**: 커피/점심/야식/쇼핑 버튼 = 그 시간대(한국시간 08:30·12:30·19:30·22:00 도착, 5분 전 기준)로 `/reco-text` 를 불러 알림을 지금 띄운다(도착지 강남역 좌표). "상태 확인" = 탑승 서비스가 마지막으로 받은 `reco` 값(남은 시간·시간대·마지막 발송) + 마지막 시험 결과. 웹 시절의 "추천 캐릭터 미리보기"는 오버레이 애니메이션이라 앱에선 감췄다(`f.nv`).
- 설정 첫 화면 `pgs:['sam','ovl','arr']` 사실로 아직 안 옮긴 줄(출퇴근 브리핑·캐릭터 시계 위젯·개발자 도구)은 엔진이 감춘다.
- 시험: ride_standby 26(추천 한 번 · 끔/대기) · settings_engine 164(arr nv · pgs) · JVM(PowerInfo 제외 — routePage sam/arr · arrTestBody · pageUrlArr · recoBody/recoText · recoStatJson · offKinds). 워커 `route-v2-2026-10-20s103`. 기기 확인 못 함.
- **안 옮긴 것과 이유**: 출퇴근 브리핑(`cm`) — 화면만이 아니라 "날씨 + AI 역무원 요약" 알림 본문을 만드는 엔진 엔드포인트가 아직 없고(`/commute-alarm` 은 시각 판단만), 시간 예약(AlarmManager) · 장소 입력의 버스 정류장 검색이 새로 필요. 캐릭터 시계 위젯(`gw`) — 안드로이드 위젯 + 동물 애니메이션. 개발자 도구(`dev`) — 출시 전 삭제 예정 시험 도구. 옛 최근경로·포인트 가져오기도 아직.

## 2026-10-21 엔진 s104·s105 + native-shell — 출퇴근 브리핑 · 옛 데이터 가져오기 · 캐릭터 시계 위젯 · 개발자 도구 (설정 하위 화면 6개 모두 이식 끝)

- **출퇴근 브리핑(`cm`)**: 엔진 `commute-brief.js`(`cbPlan`·`cbCompose`·`cbBrief`) + `commute-brief-worker.js`(`/commute-brief`, 날씨는 `cbWeather`). 제목 "출근길 브리핑 · A→B", 본문은 경로·날씨·오늘 최저~최고·도착지 날씨(다를 때)·혼잡도(버스 정류장 출발이면 생략)·추천 최대 3줄·주마다 도는 끝말. 시각은 기존 `/commute-alarm` op `occ`(28일치).
- 앱: `CmCore`(설정 화면 상태 · 순수) · `CommuteAlarm`(AlarmManager 한 번짜리 알람, 정확 알람 권한 있으면 exact 아니면 setAndAllowWhileIdle) · `CommuteReceiver`(울린 뒤 다음 알람 다시 걸기 · 부팅 · 앱 교체 후 재등록). 매니페스트에 SCHEDULE_EXACT_ALARM · RECEIVE_BOOT_COMPLETED 추가. 설정 `cm` 화면(정류장·버스 고르기, 시험 알림)은 `ShellActivity.cmAct` 등.
- **옛 데이터 가져오기**: `LegacyCore` 를 즐겨찾기 외에 mk_comm_id · 포인트(mk_pt/mk_pts) · commuteAlarm 까지 읽도록 넓혔다. 먼저 옛 앱의 SharedPreferences `gdm_store`/`kv` 미러를 보고, 없으면 leveldb 스캔. 옛 "최근 경로"는 네이티브에 원래 없는 기능이라 옮길 대상이 없다.
- 시험: commute_brief 15 · settings_engine 167 · JVM(CmCore · LegacyCore). 
- **캐릭터 시계 위젯(`gw`)**: 옛 웹 시절 자바(WidgetCore · Geo · Sim · Art · GdmWidgetHB/HW/VB/VW · Receiver, 커밋 `eb94ab5^`)를 `native/shell` 로 되살렸다. 바뀐 것: 엔진 주소는 `ShellCore.BASE`, 시트는 `assets/chars3d/`(앱 장면과 같은 파일), Capacitor 플러그인(`GdmWidgetPlugin`)은 버리고 `WidgetCore.pin()`(핀 추가) · `sameConfig()` 로 대체. 리소스(레이아웃 4 · xml 4 · 말풍선/버튼 모양 · 미리보기 png · 문구)는 `shell-android/.../res`, 매니페스트에 위젯 4종 + `GdmWidgetReceiver`(알람 · 재부팅 · 시간 바뀜 · 앱 교체).
  - 설정 `gw` 화면: `GwCore`(순수) 가 돌아다니는 시간(2~10분, 기본 6) · 위젯 종류 · 위젯 설정 JSON 을 만들고, 화면 글은 엔진(`settingsPageGw`). 출·퇴근 장소 좌표는 엔진이 이름으로 찾아 주므로 `/commute-brief` 의 `route` 를 받아 적는다(`gwSync`; 위젯이 없으면 건너뜀, 같은 설정이면 다시 안 그림, 연달아 바꾸면 마지막만).
  - 위젯 본체 누름 → 커뮤니티 탭 · [출근하기]/[퇴근하기] → `/commute-brief` 의 route 로 출발·도착을 채워 길찾기(`ShellActivity.widgetLaunch`). 앱 화면이 닫히면 `WidgetCore.onAppLeft` 가 동물을 깨운다.
  - 옛 설계 그대로 남은 것: 출퇴근 장면을 언제 띄울지(`evalScene`)는 위젯 자바가 정한다(응원 문구와 말은 엔진 `/widget-say`). 좌표를 모르는 역 출발은 날씨 좌표 없이 문구만 받는다(버스정류장 출발이나 엔진이 찾은 역만 좌표가 간다).
  - 시험: `widget_native.test.js`(옛 `WidgetJvmTest check` 265개 + 매니페스트 · 리소스 · 시트 · /widget-say) · JVM(`GwCore`) · android.jar 컴파일. CI 매트릭스에 추가.
- **개발자 도구(`dev`)**: 옛 웹 오버레이의 알약 · 무지개 · 캐릭터 · 버튼은 네이티브 막대에 없다. 그래서 같은 화면을 `nv` 사실로 막대 기준으로 바꿨다(엔진 `settingsPageDev`). `DevCore`(순수)가 전체 75초(평상시 0~15 → 추천 15~30 → 2정거장 전 30~45 → 1정거장 전 45~60 → 마무리) / 한 단계 15초의 단계표와 막대 시험 글(가짜 여정 임학→아라, 제품 문구 아님 — 출시 전 이 화면과 함께 삭제)을 갖고, `ShellActivity.devStart/devStep` 이 1초마다 `RideOverlay` 를 갱신한다. 추천 단계는 실제 하차 추천 알림(`testReco("lunch")`)을 한 번 보낸다. `quit` 은 15초 뒤 진짜 앱 종료(위젯 동물이 계속 움직이는지 확인용).
- 설정 첫 화면 `pgs` 가 `[sam, ovl, arr, cm, gw, dev]` 로 늘어 설정의 모든 하위 화면 줄이 보인다.
- 시험: commute_brief 15 · settings_engine 169 · widget_native 7 · JVM(CmCore · LegacyCore · GwCore · DevCore · pgs). 워커 `route-v2-2026-10-20s105`. **기기 미확인**: 알람 실제 발화 · 권한 흐름 · 가져오기(실제 옛 앱 데이터) · 위젯 그림과 움직임(홈 화면 추가 포함) · 위젯 누름 → 앱 이동 · 개발자 막대. 새 권한: SCHEDULE_EXACT_ALARM · RECEIVE_BOOT_COMPLETED.

## 2026-10-21 엔진 s106~s108 + native-shell — 미이식 점검 후 이식 (약관 · 오류 로그 · 위치 고지 · 카톡 공유 · 떠 있는 안내 풍부화)

점검에서 나온 미이식 중 아래를 이식했다. 계산은 모두 엔진, 앱은 그림만.
- **약관 3종 + 오류 로그 + 위치 수집 고지**: 엔진 `settings.js` 에 `SETTINGS_POL`(개인정보 · 위치기반 · 이용약관 `polp/poll/polo`), `erl`(오류 로그: 복사 · 지우기), `locd`(위치 수집 동의 고지 — 맨 위 ‹ 설정 없음, 동의/거절 `locd.ok/no`). 앱: `ErrCore`(순수 · 오류 목록 문자열) · `ErrLog`(미처리 예외를 기록하고 원래 핸들러에 넘김 · ShellActivity/RideService 시작에서 설치). `ShellCore.routePage` 에 locd/pol/erl 분기, PG_ERLCOPY~PG_POLOPEN. 위치 권한을 처음 요구하기 전에 `locGate` 가 고지를 먼저 띄운다(동의 전엔 닫을 수 없음).
- **카카오톡 위치 공유**: 엔진 `ride-standby.js` 가 `overlay.share`(글 · 압축 타임라인 재료 `rsShare`)를 주고, `hcards.js` 가 `f.sh` 일 때 [내 위치 공유] 버튼(`share.loc`)을 홈 카드에 넣는다. 앱: `ShareCore`(순수 · 재료 읽기 · 그림에 넣을 칸 고르기) · `ShareArt`(비트맵 그리기) · `ShareProvider`(앱 캐시 `gdmshare` 의 `gildongmu_<숫자>.png` 만 읽게 하는 ContentProvider, 매니페스트 등록) · `ShellActivity.shareLoc`(글+그림을 ACTION_SEND, 카카오톡이 깔려 있으면 선택창 맨 앞에 올림). `HcardsCore.share` 는 탑승 중이고 재료가 있을 때만 `sh:1`.
- **떠 있는 안내(오버레이) 풍부화**: 엔진 `ride-start.js` 의 `rstOvl` 이 칸 틀에 점 모양(`dk`) · 선 색(`lc/rc`) · 점 색 · 노선 라벨(첫 칸 · 환승 칸 배지) · 이동 중 문구(`m`) · 테마 색을 채운다(전엔 이름과 시각뿐이라 선이 없었다). 앱: `OvCore`(순수 · overlay JSON → 모델 · 다섯 칸 창 위치) · `RideOverlay` 를 칸 줄(`StripView`) · 접힌 알약(위로 쓸면 접기, 아래로 쓸거나 누르면 펼침, 목적지 3정거장 전부터 깜박) · 무지개 테두리(2정거장 전 느리게, 1정거장 전 빠르게) · 하차 임박 큰 글 · 도착 줄 [안내 종료] 로 다시 그렸다. 칸이 없으면(개발자 도구 · 엔진이 틀을 못 받았을 때) 예전 3줄 막대로 그린다. 칸 줄은 좌우로 밀어 넘겨 볼 수 있고 10초 뒤 현위치로 돌아온다. 꾹 누르면 위아래로 옮긴다.
- (정정) 오버레이의 추천 줄 · 내릴 준비 줄 · 탑승/되돌리기 줄 · 앱 종료는 처음엔 안 옮긴다고 적었으나 s109 에서 모두 이식했다(아래 항목).
- **기지국(CellInfo) · 움직임 센서(Motion) 플러그인**: YJ 확인 — 옛 웹에서도 이미 죽은 기능이라 이식하지 않는다(엔진에도 소비자 없음). 지하 정확도 우려는 해당 없음.
- 시험: settings_engine 206 · ride_standby 27 · hcards_engine 33 · ride_start_engine 40 · JVM(ErrCore · ShareCore · OvCore · 홈 카드 공유 열쇠) · android.jar 컴파일(ShellActivity · RideOverlay · ShareArt · ShareProvider 포함). 워커 `route-v2-2026-10-20s108`. **기기 미확인**: 약관 · 고지 화면 흐름 · 오류 로그가 실제 크래시를 담는지 · 공유 그림과 카톡 선택창 · 파일 제공자 권한 · 오버레이 칸 줄 그림 · 알약 접기/펼치기 · 무지개 테두리 · 쓸기와 꾹 눌러 옮기기 · [안내 종료] 누름.

## 2026-10-21 엔진 s109 + native-shell — 남은 코드 이식 (오버레이 추천·내릴 준비·탑승 줄 · 앱 종료 · 카카오 장소 ID · 결과 카드 복원)

YJ 요청("코드로 남은거 일단 다 이식")으로 점검에서 남았던 코드 항목을 옮겼다. 계산은 엔진, 앱은 그림만.
- **오버레이 줄 3종 (엔진 `ride-standby.js`)**: `overlay.reco {on,ch,a,b,m,go,ok,at}`(추천), `overlay.getoff {on,ch,a,b,end,at}`(내릴 준비 — 최종 목적지 알림 1단계에서만, 우선순위 getoff > reco, 30초 붙잡기), `overlay.rs {st:hidden|wait|board|undo,...}`(탑승 줄; 도착하면 `end:true` · 안내 종료). 최상위 `quit:true` 는 도착으로 끝날 때만(+180초).
- **오버레이 탑승/되돌리기**: 요청 `act:'press'|'undo'|'open'|'pill'`. 대기 중 press → `src:'gps'` 승차 추가 + 20초 되돌리기. 출발 2분 전 탑승 줄 자동 열림.
- **추천 광고 줄**: 앱이 `/reco-text` 응답을 `RideCore.recoAd` 로 읽어 `rc {a,b,m,go}` 로 한 번 보내고, [확인]/[보기]는 `rcDis=at` 로 알린다. [보기]는 쿠팡(https 만) 또는 목적지 근처 카카오맵 검색(`RecoGo`).
- **앱 종료 예약**: 도착 후 `quit` → `RideService` 가 `ShellActivity.quitAll()`. 오버레이의 [앱 종료]도 같은 길.
- **카카오 장소 ID**: 엔진 `POST /screen/food {op:'kakaoId',name,la,lo}` → `{ok,id,app,web}`; 앱 `FoodCore.kakaoIdLink` 가 `kakaomap://place?id=` / `https://place.map.kakao.com/` 만 받고, 실패하면 이름 검색으로 대체.
- **앱이 죽은 뒤 결과 카드 복원**: 탑승 시작 때 `HomeCore.rideSnapshot()`(경로 원문 · 탭 · 출발/도착 · 좌표)을 `ride_snap` 에 저장, `ShellActivity.onCreate` 의 `restoreRideCard()` 가 탑승 저장 상태(`RideCore.restore`, 30분 안)가 살아 있을 때만 되살린다. `stopRide` 에서 지운다.
- **안 옮긴 것(이유)**: 오프라인 맛집 CSV(2026-09-14 부터 비어 있음) · Leaflet 지도(외부 지도 앱으로 대체) · 오버레이 진동(알림이 이미 울림, 엔진이 `alertVibe:false`).
- **알려진 한계**: 장소 [보기]는 옛 앱 안 맛집 탭이 아니라 카카오맵 검색을 연다. 워커 `route-v2-2026-10-20s109`.
- **기기 미확인(전부)**: 오버레이 추천/내릴 준비/탑승 줄 그림과 쓸기 · [보기]/[확인] 누름 · 앱 종료 · 카카오 장소 ID 열기 · 앱 강제 종료 후 결과 카드 복원.

## 2026-10-21 엔진 s110·s111 + native-shell — 기기 시험 1차 수정 (쇼핑 · 내 위치 자동 · 탭 전환 · 지도)

YJ 기기 시험(07:55): 지도가 없다 · 내 위치가 자동이 아니다 · 탭 전환이 길다 · 쇼핑 탭이 "화면을 받지 못했어요".
- **쇼핑(원인 추정, 실서버 접속 불가라 코드로만 좁힘)**: 엔진이 쇼핑 서버(`gildongmu-shop /shop`, 상품 913개)를 4초 안에 못 받으면 503 → 앱은 토스트만 띄우고 이전 탭 화면이 그대로 남았다(스크린샷의 "홈 화면 위 쇼핑 탭"). 고침: `shop-worker.js` 가 상품 · 운영 설정을 **동시에** 받고, 메모리가 비어 있으면 상품을 **한 번 더**(7초 + 6초) 시도. 앱 쪽 쇼핑 요청 제한은 16초. 시험: 첫 실패 뒤 재시도.
- **못 받음 안내**: 칸이 비어 있는데 화면을 못 받으면 `ShellCore.errorScreen()`(안내 + [다시 시도], 행동 `gdm_retry`)을 그린다. 이전 탭 화면이 남아 보이지 않게 탭을 바꿀 때 칸을 비운다(`ScreenView.clearScreen`).
- **탭 전환 속도**: ① 화면 글 캐시(`scrCache`): 탭을 오가면 마지막 화면을 **바로** 올리고 새 글은 뒤에서 받아 바꾼다(스크롤 유지). 쇼핑·칩 줄·탭 막대는 앱 캐시 폴더(`cache/scr`, 6시간)에도 둬서 앱을 다시 켜도 바로 뜬다. 홈·게시판·채팅·맛집·노선도·소식은 눌림이 화면 상태에 묶여 있어 메모리에만 둔다. ② 켠 뒤 2.5초에 다른 탭의 탭 막대 · 쇼핑 · 칩 줄을 미리 받는다(`prefetchTabs`). ③ 홈은 홈 화면 · 경로 결과 · 홈 카드 3요청을 **동시에** 받는다(차례로 받던 시간 → 가장 느린 하나). ④ 다른 탭의 늦은 응답이 지금 칸을 덮거나 캐시를 오염시키지 못하게, 올리기 전에 엔진 화면 이름(`sc.id`)이 그 칸의 것인지 확인한다(`expectId`).
- **내 위치 자동**: 홈 탭이 열릴 때(`showTab("home")`) 경로도 출발지도 없으면 `autoGps()` → 기존 `startGps()`. 권한이 없으면 안내(위치 고지) → 권한 요청을 **처음 한 번만** 하고(`gps_asked`), 거절하면 다시 조르지 않는다(위치 감지 단추로).
- **지도(버스 탭 · 정류장 지도)**: 옛 웹 `_busNearMapRender`(번호 핀 + 내 위치) 대응. 엔진 `map.js` 버스 본문 맨 위에 `tmap` 노드(핀: 정류장 번호 `k:'s'` · 내 위치 `k:'m'`, 누르면 `mp.all`), 정류장 [위치 보기] 는 `mp.f<핀번호>`(그 핀을 가운데 둔 크게 보기). 앱: `ScreenCore` 노드 `tmap`(K_TMAP) → `ScreenView.drawTmap`(목록 안 작은 지도, 맞춤 줌) → 누르면 `ShellActivity.openTileMap`(`TileMapView`: 끌기 · 두 손가락 확대 · 핀 누르면 이름표 · [닫기]). 순수 계산은 `TileMapCore`(메르카토르 · 맞춤 · 타일 목록 · 핀 글 읽기, JVM 시험), 타일은 `TileLoader`(OpenStreetMap 표준 타일 `tile.openstreetmap.org`, 메모리 96장 + 디스크 7일, 동시 3개, User-Agent `Gildongmu/1.0`), 그림은 `TileMapArt`. 옛 웹의 OpenFreeMap 벡터 지도는 쓰지 않는다(래스터 OSM). **주의**: OSM 공개 타일 서버는 대량 사용에 약관 제한이 있다 — 사용자가 늘면 유료/전용 타일 서버로 `TileMapCore.tileUrl` 한 곳만 바꾸면 된다.
- **아직 없는 지도**: 맛집 탭의 지도(옛 `_foodShowMap`), 결과 카드/탑승 중 내 위치 지도. 같은 `tmap` 노드로 엔진이 핀만 주면 붙는다.
- 시험: shop_engine 278 · map_engine 78 · JVM(오류 안내 · 칸 이름 · 캐시 열쇠 · TileMapCore 계산 · tmap 노드) · android.jar 컴파일(TileLoader · TileMapArt · TileMapView 포함). 워커 `route-v2-2026-10-20s111`. **기기 미확인(전부)**: 쇼핑이 실서버에서 뜨는지 · 캐시로 탭 전환이 얼마나 빨라졌는지 · 자동 위치 흐름(고지 → 권한 → 출발지) · 지도 타일이 실제로 받아지는지 · 핀 위치 · 크게 보기 제스처.

## 2026-10-21 엔진 s112 + native-shell — 기기 시험 2차 수정 (맨 위 응원 문구 · 탭/분류 전환 렉)

YJ 기기 시험(09:10): "맨 위에 흐르던 응원 문구가 사라졌다 · 앱이 불안정 · 탭/카테고리 이동 때 계속 렉 · 웹과 똑같이".
- **맨 위 응원 문구(옛 웹 헤더 마퀴, 네이티브 이식에서 빠져 있었다)**: 엔진 `engine/hdr.js` + `hdr-worker.js` → `GET /screen/hdr?tz&now`. 웹 `HDR_MSGS`(출근 7~10 · 점심 10~15 · 오후 15~18 · 퇴근 18~20 · 밤 20~07, 각 50개+) · `_pickMarqueeCat` · 날짜·시각 씨앗 섞기 · `_stripEmoji` 를 그대로 옮겨 `marq` 노드(`msgs` 최대 60 · `pass` 16초 · `grad` 6초 · `line`)로 준다. 앱: `ScreenCore` 노드 `marq`(K_MARQ) → `ScreenView.drawMarq`(오른쪽에서 왼쪽으로 한 바퀴 흐르면 다음 문구, 금 → 주황 → 파랑 색이 도는 글자, 양끝 8% 흐려짐, 보이는 동안만 화면 박자로 그림) → `ShellActivity.hdr`(맨 위 43dp 칸, 켤 때 · 10분마다 · 5분 넘게 쉬었다 돌아오면 새로 받음, 마지막 글은 디스크 캐시). 워커 `route-v2-2026-10-20s112`. 시험: `hdr_engine.test.js`(CI 매트릭스에 추가), JVM(`marq` 노드 · 엉터리 거부).
- **전환 렉 — 원인(추정)과 고침**: ① 탭/분류를 누를 때마다 화면 요청이 직렬로 2~3번(채팅: 공지 → 대화 → 화면) 나가고 그동안 옛 화면·옛 칩이 그대로였다. ② 같은 글이 다시 와도 매번 읽고 배치하고 페이드를 다시 했다.
  - 칩 optimistic: 분류 칩(`act.a=='cat'`)을 누르면 새 화면 전에 그 칩을 먼저 켜 보인다(`ScreenView.pickChip`).
  - 변형별 화면 캐시: 채팅 방 · 노선도 방식/지역/분류 · 쇼핑/소식 분류마다 마지막 화면을 기억해 두고 본 적 있으면 즉시 올린 뒤 새 글을 받는다(`ShellCore.cacheKey` 가 변형을 반영, `keyedShow`/`refreshLast`).
  - 같은 글이면 다시 안 그린다(`shownJson`), 받는 스레드에서 미리 해석(`warm`/`parsedScr`), 캐시는 LRU 28개(메모리 한도), 채팅은 공지와 대화를 동시에 받는다.
  - 처음 보는 방/분류는 여전히 네트워크를 기다린다(채팅 방 데이터는 서버에서 와야 한다). 엔진 `alts`(한 번에 모든 칩 화면)는 소식 · 탭 막대 · 맛집이 지원하고 앱은 맛집만 쓴다 — 소식 칩에 쓰면 첫 방문도 즉시가 된다(미적용).
  - JVM 에서 100개 대화 화면 해석 2~3ms · 배치 6ms(가짜 측정기). 실기기의 글자 측정(Paint)은 더 느릴 수 있어 큰 화면의 배치를 주 스레드 밖으로 빼는 것이 다음 후보다.
- **기기 미확인(전부)**: 흐르는 글자 속도·색·가장자리 · 칩 누르는 즉시 켜지는지 · 캐시 덕에 전환이 실제로 부드러운지 · 처음 보는 분류 대기 시간. 불안정 증상이 더 있으면 설정 > 오류 로그를 같이 봐야 원인을 확정할 수 있다.


## 2026-10-21 native-shell — 즉시 반응 구조로 전환 (0초 미리 받기 · 모든 화면 디스크 캐시 · 스켈레톤 · 마지막 위치)

YJ(09:36): "2.5초 지연 · 탭별 예외 처리는 웹뷰보다 체감이 떨어진다 → 0초 병렬 · 캐시 먼저(Stale-While-Revalidate) · 예외 탭 제거 + 스켈레톤 · 쇼핑/지도/위치 매끄럽게". 엔진 변경 없음(워커 s112 그대로).
- **0초 병렬**: `onCreate` 끝에서 `captureLastLoc(); prefetchTabs();` — 지연 타이머 없음. 탭 막대 · 홈 · 커뮤니티 · 대화방 · 노선도 · 맛집 · 쇼핑이 각자 스레드로 동시에 나간다(`pfGo`). 10분 넘게 쉬었다 돌아오면 다시.
- **예외 없음**: 지금 보는 칸의 상태를 건드리지 않으려고 대화 · 노선도 · 맛집은 **따로 만든 상태기(고스트 `pfChat`/`pfMap`/`pfFood`)**로 받는다.
  - 대화: 전체 + 화면 칩에서 읽은 모든 방(`ShellCore.catValues`) — `ChatCore.requestFor(sel, live=false, …)`(방을 직접 정하고 눌림 번호표 `ridsR` 는 안 건드림).
  - 노선도: 버스 · 지하철 두 방식 모두(`MapCore.modeOverride`, `ShellCore.mapKey`). 버스는 마지막 위치로 위치 → 정류장 → 도착정보 왕복(최대 4번)까지 마친 최종 화면만 캐시.
  - 맛집: 도착지 또는 마지막 위치로 화면 → 원자료(`foodDataNow`) → 최종 화면(칩 `alts` 포함이라 칩 전환도 즉시).
  - 소식: 엔진 `alts:"chips"` 한 번으로 모든 분류(`prefetchNews`, `ShellCore.newsBody`). 쇼핑: 화면 칩에서 읽은 분류를 차례로(서버가 느려 연달아 두 번 실패하면 멈춤). 칩 줄은 방식마다. 설정도.
  - 홈 · 게시판은 지금 상태기를 쓰되 캐시에 넣은 뒤 `onScreen` 을 불러 눌림 상태를 맞춘다(`prefetchPut(..., restore=true)`).
- **SWR**: 모든 화면 글을 디스크에 둔다(`ShellCore.diskTtl`: 대부분 24시간 · 홈 6시간 · 버스 도착정보 5분). 탭/분류/칩을 열면 캐시를 바로 올리고(`showCached`) 새 글은 뒤에서 받아 바꾼다. 경로를 보는 중의 홈은 디스크에 두지 않는다(다시 켜면 그 경로 상태가 없어서).
  - 캐시를 올릴 때 눌림 상태도 되살린다(`restoreState`: 홈 · 대화 · 맛집 · 노선도 `onScreen`). 게시판은 글 번호표가 목록 상태에 묶여 있어 새 글을 받은 뒤에만 맞는다(그 사이 눌림은 무시).
- **스켈레톤**: 캐시가 없는 칸은 빈 화면 대신 앱이 스스로 그리는 뼈대(`skel` 노드: list · cards · map, 1.3초 주기로 옅어졌다 짙어짐, 새 객체 없이 그림)를 즉시 올린다(`showSkeleton`/`ShellCore.skeletonScreen`). 못 받으면 오류 안내 + [다시 시도]. 같은 화면 안의 칩(분류) 전환은 칩이 화면 안에 있어 옛 화면을 두고 칩만 먼저 켠다(미리 받아 둔 캐시가 있으면 즉시).
- **위치**: 켤 때 권한이 이미 있으면 기기의 마지막 위치를 조용히 저장(`captureLastLoc`), 위치 받을 때마다 저장(`saveLoc`, 저장값 `last_loc`). 노선도(버스) · 맛집은 **마지막 위치로 먼저 그리고**(`seedMapLoc`, `loadFood`) 권한이 있을 때만 조용히 새 위치를 받아 0.003도 넘게 달라졌을 때만 다시 그린다(`locateQuiet`). 권한 안내는 사용자가 위치 단추를 누르거나 홈 자동 위치(처음 한 번)에서만 뜬다.
- **쇼핑 미수신**: 지난 s111/s112 의 재시도 · 오류 안내에 더해 첫 성공 뒤에는 디스크 캐시로 항상 화면이 있다. 실서버 접속이 안 돼서 근본 원인(쇼핑 서버 응답 지연 추정)은 여전히 미확인.
- 알려진 위험(정직하게): ① 소식 분류를 캐시에서 올린 직후(새 글 받기 전) 기사를 누르면, 그 사이 피드가 바뀌었을 때 다른 기사가 열릴 수 있다. ② 버스 도착정보 캐시는 5분 넘으면 버린다(그 이상 지난 정보를 보여 주지 않으려고) — 그땐 스켈레톤. ③ 데이터 사용량 · 배터리는 켤 때마다 10여 개 요청이 한꺼번에 나가므로 늘어난다(측정 못 함). ④ 설정 화면을 디스크 캐시하므로 앱 밖에서 값이 바뀌면 잠깐 옛 값이 보인다.
- 시험: JVM(`diskTtl` · 마지막 위치 · `catValues` · `shopUrl` · `mapKey` · `newsBody` · 고스트 요청 · `skel` 노드 레이아웃/거부) · shell_native 정적 검사(0초 시작 · 요청 번호 안 올림 · 권한 안내 없음 · 스켈레톤 · 상태 복원). **기기 미확인(전부)**: 실제 체감 속도 · 스켈레톤 모양 · 백그라운드 요청이 켠 직후 화면을 느리게 하지 않는지 · 위치 흐름.


## 2026-10-21 native-shell — 한계 3가지 극복 (고유 id 행동 · 우선순위 큐/배치 · ETag/304) · 워커 route-v2-2026-10-21s113

YJ(09:51): "① 캐시 화면에서 눌러도 엉뚱한 기사 · 무시되는 클릭 방지(고유 id) + 목록만 자연스럽게 갱신 ② 켜자마자 몰리는 요청 10여 개 분산(배치/우선순위) ③ ETag/304 로 트래픽 · 배터리 절감. 더 나은 방안 있으면 제안."
- **규칙 유지**: 어떤 걸 보낼지 · 얼마나 신선한지 · 같은지 판단은 전부 엔진. 앱은 엔진이 준 `id`/`ETag`/`max-age` 를 그대로 따른다.
- **① 고유 id 행동** (엔진 → 앱)
  - 엔진: 소식 `act.id`=기사 링크(없으면 제목) + `act.t`=제목, 게시판 `act.id`=실제 글 id (+ 댓글 `act.key`), `info.sid`(화면 번호 ↔ 글 id), 채팅 신고 `act.id`=메시지 id. 번호(`nw.3`)만 오던 옛 경로는 그대로 남겨 옛 워커와도 동작.
  - 앱: `ScreenCore.Act.id/t/key`(id 400자 · t 160자 · key 는 식별자 검사). `ShellActivity.openNewsById`(→ `NewsRows.rowJsonById`: 목록에서 사라진 기사도 눌린 줄이 준 제목/링크로 연다), `BoardCore.act(v, actId, actKey, …)`, `ChatCore.act(v, actId, …)`. 캐시 화면에서 게시판도 `info.sid` 가 있으면 눌림 상태를 되살린다(`restoreState`).
  - **목록만 갱신(키 기준)**: `ScreenView.setScreen(keep)` 가 보던 첫 id 칸의 화면 위치를 기억했다가 새 목록에서 같은 id 를 찾아 같은 자리에 맞춘다(`anchorKey`). 채팅의 "맨 아래 따라가기"는 그대로 우선. 중간 화면 깜빡임 방지: 맛집 · 지도 버스 도착정보를 더 받아야 하면 캐시 화면 위에 "받는 중" 화면을 덮지 않는다.
- **② 요청 분산**
  - 엔진: `POST /screen/batch` — `{r:[{k,u,m,b,t}]}` ≤16개, 안에서 다시 같은 `/screen/*` 라우터를 불러 `{res:{k:{s,e,m,b}}}` (중첩 배치 · `/screen/*` 아닌 주소 거부). `engine/screen-cache-worker.js`.
  - 앱: 우선순위 큐(`PfTask`, 일꾼 2개) — 지금 보는 탭 High 즉시, 나머지는 요청 사이 100~300ms(`pfGap`). 같은 종류 여러 개는 `pfBatch` 로 한 번에. 최근 2분 안에 받은 화면은 건너뜀(`PF_SKIP_MS`). 옛 워커(배치 404)는 개별 요청으로 자동 대체.
- **③ ETag/304**
  - 엔진: 모든 `/screen/*` 응답에 `ETag` + `Cache-Control: private, max-age=N`(화면별 표 `SC_MAXAGE`), `If-None-Match` 일치하면 304(본문 없음). `engine/screen-cache.js`, `handleFetchCond`.
  - 앱: `NetPost.postCond/getCond`(If-None-Match 전송, ETag/max-age 읽기), `ShellCore.Cond` 메모(`cm_<hex>`), `screenCall`: 신선 시간 안이면 네트워크 없이 캐시, 아니면 조건부 요청 → 304 면 받은 시각만 갱신. 날것 피드(뉴스 RSS 등)도 `feedGet` 으로 같은 방식.
- **더 나은 방안(이번에 같이 한 것)**: 신선 시간도 엔진이 헤더로 정함(앱에 숫자 없음) · 행동이 자기 id 를 들고 있어 화면이 바뀌어도 자급자족 · 부분 화면(`partialScreen`)은 캐시 안 함 · 켜자마자 몰리는 일 방지를 위해 최근 받은 화면 건너뛰기. 남은 제안: 서버 푸시/폴링 대신 짧은 `max-age` + 304 로 충분한지 실측 후 결정, 홈 화면의 부분 갱신(diff 패치 응답)은 서버 변경이 커서 보류.
- **필수 배포**: `engine/route-v2-worker.ascii.js` (s113) 를 사용자가 Cloudflare 에 재배포해야 배치 · ETag · id 행동이 켜진다. 재배포 전엔 앱이 옛 방식(번호 · 개별 요청)으로 동작.
- **기기 미확인(전부)**: 실제 304 비율 · 데이터/배터리 절감량(측정 안 함) · 스크롤 앵커 체감 · 100~300ms 간격이 첫 화면 렌더에 영향 없는지 · 배치 응답 크기/시간. 소식 같은 링크가 두 기사에 있으면 처음 것이 열린다(엔진 id 중복 한계). 설정 화면도 디스크 캐시라 토글 상태가 잠깐 옛값으로 보일 수 있음. 쇼핑 503 근본 원인(서버 지연)은 실서버 접속 불가로 여전히 미검증.
- 시험: `test/screen_cache.test.js`(ETag/304/배치 23), 소식 · 게시판 · 채팅 엔진 id 단언, JVM(`Cond` · `parseMaxAge` · `rowJsonById` · Act id/t/key · 게시판 sid/act id · 채팅 id), shell_native 정적(큐 · 배치 · NOT_MOD · openNewsById · 앵커).


## 2026-10-21 native-shell — 남은 한계 3가지 보완 (중복 기사 식별 · 설정 토글 깜빡임 · 쇼핑 지연 안내/재시도) · 워커 route-v2-2026-10-21s114

YJ(10:18): "① 같은 링크 기사 정확히 열기(id + 위치) ② 설정 토글 옛 값 깜빡임 방지 ③ 쇼핑 503 → '서버 연결이 지연되고 있습니다' 안내 + 백그라운드 재시도".
- **① 중복 기사**: 엔진 news `act` 에 `ix`(앱이 보낸 목록에서의 원래 위치) 추가. 앱 `Act.ix`(−1~100000, 없으면 −1) → `NewsRows.rowJsonById(id, title, ix)`: 같은 id(링크, 없으면 제목)의 줄이 여럿이면 ix 에 가장 가까운 줄, ix 가 없으면 첫 줄. (엔진 자체도 제목/링크가 같은 기사는 한 번만 싣는다.) 분류 경로는 엔진이 다시 분류한 값이라 앱 줄의 분류와 달라 쓰지 않았다.
- **② 설정 토글**: 설정 화면 캐시 열쇠 = `settings|<기기 저장값(settingsFacts) 지문>`(`ShellCore.settingsKey`). 저장값이 바뀌면 열쇠가 달라져 옛 화면이 절대 안 뜨고(로컬 최신 우선), 같은 값일 때만 캐시를 즉시 보여 준다. 지난 값의 글 · 파일 · 메모는 치운다(`dropOldSettings`). 토글 직후엔 기존대로 keep 재로드. 미리 받기도 같은 열쇠 + 날짜(K_DAY)를 먼저 정해 둔다.
- **③ 쇼핑 지연**: 엔진 `shopDelayScreen()` — 쇼핑 서버가 없거나 실패하면 HTTP 503 + 유효한 화면(`delayed:true`, `retry:[4,8,15,30]`초, "서버 연결이 지연되고 있습니다" + [지금 다시 시도] `gdm_retry`). 앱: `screenCall` 이 503 안내 본문을 캐시에 넣지 않고 따로 건네(`delayBodies`) → `present` → `showDelayed`(보이는 내용이 이미 있으면 그대로 두고 조용히, 없으면 안내 화면) + `scheduleRetry`(엔진 간격마다 뒤에서 다시 받기, 탭 바뀌거나 앱이 가려지면 중단, 사람이 연 로드는 횟수 초기화). 통신 자체가 안 될 때의 `errorScreen` 도 같은 문구 + 기본 간격(4·8·16·30초)으로 재시도.
- **필수 배포**: 워커 s114 재배포(ix 와 쇼핑 안내 화면은 엔진 쪽). 재배포 전엔 옛 방식(가장 앞 줄 · 일반 오류 안내)으로 동작.
- 기기 미확인(전부). 쇼핑 서버 자체의 지연 원인은 여전히 미검증 — 안내 + 재시도로 빈 화면/무한 대기를 막을 뿐 서버를 빠르게 하지는 않는다. 재시도 4회가 끝나면 [지금 다시 시도] 단추로만.
- 시험: shop_engine(안내 화면 검증기 통과 · 워커 503), news_engine(ix), JVM(`retryHint` · `settingsKey` · ix 매칭 · Act ix 거부 케이스), shell_native 정적(설정 열쇠 · 재시도 · 지연 화면 캐시 안 함). 전체 48/48.


## 2026-10-21 native-shell — 홈 카드 순서를 웹과 같게 · 정류장 지도 먼저 띄우기 · 워커 route-v2-2026-10-21s115

YJ(10:35, 스크린샷 2장): "웹이랑 화면구성이 다르다 — 브리핑이 아래로 가야 한다. 그리고 정류장탭 지도가 안 나온다."
- **홈 순서**: 웹 `#tab-home` 은 경로 입력 → 혼잡도(캐릭터 장면 포함) → AI 승무원 → 실시간 대화. 엔진 `hcardsScreen` 이 AI → 혼잡도 → 대화 순으로 내려 주던 것을 혼잡도 → AI 승무원 → 대화로 바꿨다(`engine/hcards.js`; 앱은 받은 순서대로 그릴 뿐). 시험이 순서를 고정한다.
- **정류장(버스) 지도**: 원인 후보 두 가지를 고쳤다(실기기 미확인 — 어느 쪽이 사용자의 원인인지는 모른다).
  1. 지도 칸(`tmap`)이 도착정보 API 를 전부 받은 뒤(최대 3왕복 · 한 번에 최대 12초)에야 올라왔다. 이제 엔진이 받는 중에도 지도를 먼저 준다: 정류장 찾는 중 = 내 위치 핀만, 정류장을 찾았으면 정류장 핀 + 내 위치(+ "도착정보 가져오는 중..."), 정류장이 없어도 내 위치 지도(`mapBusTmap`).
  2. 위치도 마지막 위치도 없고 권한이 아직 없으면 지도가 아예 안 뜬다(안내 화면만). 이제 지도 탭(버스)을 열 때 앱을 켠 뒤 한 번 위치 권한을 묻고(동의 안내 → 권한), 받으면 바로 지도와 정류장을 그린다(`mapPermAsked`).
  - 타일(OSM) 못 받으면 8초 뒤 최대 4번 다시 받고 이후엔 60초 간격(`TileLoader`). OSM 이 앱의 User-Agent 를 막는 경우는 실기기 확인이 필요하다.
- **배포**: 워커 s115 재배포 필요(홈 순서 · 지도 먼저 뜨기는 엔진). 앱 쪽 권한 묻기 · 타일 재시도는 앱 빌드.

## 2026-10-21 native-shell — 버스 탭을 웹 화면 그대로(주변 정류장 · 지도 · 번호 카드 · 즐겨찾기 · 별명) · 워커 route-v2-2026-10-21s116

YJ(10:40~10:41, 웹 스크린샷): "버스탭은 키자마자 주변 버스정류장정보를 바탕으로 이렇게 구현" · "웹이랑 모든 화면과 클릭 애니메이션 100% 동일, 계산은 엔진이 앱은 그림만".
- **엔진(`engine/map.js`, 워커 s116)**: 밑줄 탭(🚌버스/🚇지하철) → `[📍주변 정류장][⭐즐겨찾기][🔄]` → 고정 지도(번호 핀 · 내 위치 점 · +/- · 안내 글) → 번호 정류장 카드(★ · ✏️ · 거리 · 방면 · 노선 번호 색 · → 방향 · 굵은 도착시간 · n번째전 · 벨). 색 · 문구 · 정렬 · 초 단위 표기(`sec`)는 모두 엔진이 정한다. `MAP_SCREEN_V=2`. 노드 `btog` · `bcard` · `tmap` 확장(`live` `foc` `bl` `hint` · 핀 `v`(행동) `g`(카드 열쇠)).
- **앱(그림/전달만)**: `ScreenCore`(btog · bcard 파싱 · 높이 재기) · `ScreenView`(핀 눌림 → 지도 이동 + 카드 강조 + 350ms 부드러운 스크롤, 카드 눌림 → 지도 가운데로, ★ 즉시 뒤집기, 나타남 · 밑줄 이동 애니메이션) · `TileMapArt`(웹 색 · 내 위치 맥박) · `MapCore`(주변/즐겨찾기 전환 · 선택 · 즐겨찾기 12곳 · 별명 10자 · 기기 저장 값은 불투명 JSON 으로 엔진에 전달) · `ShellActivity`(별명 입력창, 30초 자동 새로고침 — 지도 탭이 보이고 버스 화면일 때만, 도착정보만 비우고 엔진이 다시 계산).
- **캐시**: 보기(주변/즐겨찾기)가 캐시 열쇠에 들어간다(`ShellCore.mapKey`). 앱을 켜면 항상 주변부터.
- **웹과 아직 다른 점(정직)**: ① 초 단위 카운트다운(M분 SS초)은 엔진이 `sec` 을 주지만 앱이 1초마다 다시 그리지는 않는다(새로고침 때마다 갱신) ② 노선 줄을 눌러 여는 "노선·현위치 보기" 시트 없음 ③ 길게 눌러 즐겨찾기 순서 바꾸기 없음 ④ 이웃 정류장 합치기 · TAGO 다음 정류장 방향 없음 ⑤ 줄 높이 펼침 애니메이션은 투명도+밀림만 ⑥ 벨 눌러도 웹 동작 없음 ⑦ 핀 크기 애니메이션 · 랜드마크 "(X 방향)" 글 없음. **전부 실기기 미확인**(OSM 타일의 앱 User-Agent 허용 여부 포함).
- **배포**: 워커 s116 재배포 필요(화면 구조가 바뀜 — 앱은 새 구조만 이해). 앱은 새 빌드.

## 2026-10-21 native-shell — 모든 탭 웹 대조 1차: 칩 줄을 웹 값으로(커뮤니티·뉴스·노선도·맛집·채팅·쇼핑) · 핀 숫자 글꼴 · 워커 route-v2-2026-10-21s117

YJ(11:16, 기기 스크린샷 4장 + "모든 탭 화면을 웹과 동일하게"). 웹 기준본(`ios-reference/index.html`)을 폰 크기(411×890)로 headless 로 띄워 탭별로 캡처·계산 스타일(크기·여백·색)을 쟀다(동의 팝업은 '동의'를 눌러 닫음; 데이터는 오프라인이라 목록은 비어 있음).
- **칩 줄 확장(`chips` 노드)**: `fs`(글자) · `px`(좌우 안쪽 여백) · `offf`/`offb`/`offt`(꺼진 칩 바탕·테두리·글자 색 역할) · 칩마다 `oc`(꺼진 칩 테두리·글자색, 노선 색) · `pl`(켜져도 글자만). 값이 없으면 옛 모양 그대로. 색은 역할(card2/border/border2/sub)이라 다크 모드도 따라간다. ⚠ `pad` 는 [왼, 위, 오른, 아래] 순서.
- **웹 값 반영**: 커뮤니티 칩(27px · 11px · 왼쪽 14 · 이모지 🔴/📰/⚙️ · 켜진 칩은 파랑 — 이전엔 화면 왼쪽 끝에 붙어 있었음) · 뉴스 분류 칩(33px · 12px · 바탕 없음 · 테두리 border2) · 노선도 지역 칩/입력줄(웹은 '📍 내 위치' 파란 단추 + 엔터=찾기)/호선 칩('전체' 굵은 글자만 · 노선은 노선 색 테두리) · 맛집 칩(31px · 이모지) · 맛집 제목줄 이모지 · 채팅 노선 칩(32px · 14px) · 쇼핑 칩 이모지 · 게시판 첫 줄 간격.
- **버스 지도 핀 숫자**: 기기에서 숫자가 기울어져 보였다 → 핀/라벨 글자를 시스템 기본 글꼴이 아니라 앱에 넣은 Noto Sans KR 로 그린다(`TileMapArt`). 기기 재확인 필요.
- **기기 스크린샷에서 확인한 것(원인 미확정)**: ① 뉴스 탭 '서버 연결이 지연되고 있습니다'(앱 쪽 기본 안내 화면 = 요청이 200 이 아니게 끝남) — 엔진은 빈/정상 본문 모두 200 으로 답함(로컬 확인) → 워커 재배포 직후 일시 오류거나 기기 통신 문제로 추정, **미확인**. ② 쇼핑 '상품 서버가 깨어나는 중'은 상품 서버가 잠든 정상 안내(엔진 503). ③ 버스 카드 '도착정보 없음' — 실제로 도착 차량이 없는지 도착정보 호출이 실패했는지 샌드박스에서는 가릴 수 없다(공공 API 접근 불가).
- **아직 웹과 다른 곳(미완)**: 홈 탭(웹은 데이터가 있어야 보여서 기기 화면과 대조 필요) · 뉴스/게시판/설정 본문 줄 모양 · 노선도 지하철 하단 시트 위치 · 머리 아래 구분선(웹 뉴스 분류 줄 아래 선) · 쇼핑 카드/맛집 카드 세부 · 클릭 애니메이션 전반.

## 2026-10-21 s118–s119 — 홈·게시판·뉴스·설정·채팅을 웹 실측 수치로, 그리고 속도(디스크/해석 분리)
- **원칙 유지**: 계산·비교는 엔진(`engine/*.js`), 앱(`native/shell`)은 그림만. 웹 기준본(`ios-reference/index.html`)을 Playwright 로 직접 열어 요소 위치·크기를 뽑아(`/tmp/.../web/dump.js`) 엔진 JSON 을 `tools/layout-dump/LayoutDump.java` 로 레이아웃한 숫자와 대조했다(스크린샷 없이).
- **s118 홈**: 경로 카드(여백 14 · 입력줄 57 · 기준시각 줄 34) · 혼잡도/AI 제목줄(`sec`) · 왼쪽 파란 띠(panel `lb`) · 장면 높이를 남는 자리에 맞춤(`fit`, 접기 `fo`) · 떠 있는 단추(`fab`).
- **s119 게시판**: 머리 = 구분선만(글쓰기 줄 삭제) → 아래 떠 있는 `✏️ 제보 글쓰기`(`fab`) · 위 12 / 아래 72 · 글 카드 좌우 14 · 머리줄 `mp`(조각)+`cm`(댓글 수): 닉네임 · 시각 · 👁 조회 · 💬 댓글, 점(·)은 border2 10px, 간격 5, 💬 숫자 줄만 19.4 (웹 71/67px 과 일치).
- **s119 뉴스**: 분류 칩 아래 구분선 · 첫 줄 위 12 · 보조줄 높이 15 → 행 66px(웹과 같음).
- **s119 설정**: 카드 좌우 16(안쪽 글 345폭) · 아이디 입력 40 / 저장 42 · 머리 구분선.
- **s119 채팅**: 노선 칩 12.5px·높이 31·내 노선은 `📍` + 노선색 2px 테두리(`bw`,`ob`) · 안내줄 · 머리 103 · 말풍선 간격 76 · 입력줄 = 위 구분선 + 입력 37 + 파란 동그라미 ➤ 38 (foot 59).
- **누름 애니메이션**: 글 카드 누르면 card2 바탕(웹 `.dc-post:active`), 반응 단추 누르면 0.95배(웹 `.dc-react-btn:active`).
- **속도(실기기 버벅임)**: 디스크 읽기/쓰기는 전용 IO 스레드 하나(`ioExec`), 켤 때 `preloadDisk()` 로 미리 읽어 해석(`warm`)해 두고 메모리 LRU 가 먼저(`cacheGet` 은 메모리만). 네트워크 응답 해석도 백그라운드 스레드. JVM 측정: 해석 ~0.3ms · 레이아웃 ~0.2ms. ※ 앱은 순수 자바 뷰라 Compose/코루틴(Dispatchers.IO, @Stable, derivedStateOf)은 쓰지 않는다 — 같은 뜻의 장치(IO 스레드·LRU·같은 JSON 건너뛰기·보이는 줄만 그리기)로 대응했다.
- **기기 확인 필요**: 위 수치는 JVM 폰트(Noto CJK)로 잰 값이라 글자 폭에 따른 줄바꿈은 실기기에서 ±1줄 차이 가능. 핀 숫자 글꼴, 레이아웃 시간(기기), 클릭 느낌은 실기기 확인 대기.
- **아직 웹과 다른 곳**: 홈 추천어 목록(웹은 떠 있는 상자, 앱은 줄) · 노선도 지하철 하단 시트 · 쇼핑/맛집 카드 세부 · 설정 하위 화면(웹 실험 카드) · 버스 카드 오른쪽 여백.
- 워커: `route-v2-2026-10-21s119`. 배포 파일 `engine/route-v2-worker.ascii.js`.

## 2026-10-21 s120 — 기기에서 안 뜨던 뉴스·쇼핑·맛집 (스크린샷 3장: 뉴스 '서버 연결이 지연', 쇼핑 '깨어나는 중', 맛집 '불러오는 중' 고정)
샌드박스는 실서버에 못 붙어 **원인을 확정하지 못했다.** 코드에서 확인된 결함 3개를 고쳤고, 다음 스크린샷만 봐도 원인이 보이게 안내 화면에 이유를 붙였다.
- **뉴스**: 앱이 엔진에 보내는 기사 목록이 `NET_MAX_REQ`(20만 자)를 넘으면 `NetPost` 가 요청을 보내지도 않고 `too-long` 으로 실패 → 안내 화면. 기사 줄 수(최대 1200·요약 400자)와 원자료 두 곳의 중복 때문에 쉽게 넘는다. → 같은 기사(공백 뺀 제목) 한 번만 · 최대 900줄 · 요약 240자 · 한도 80만(워커 한도 150만 안). 원자료 두 곳은 **동시에** 받는다(차례로 받으면 느린 한 곳이 8초씩 붙잡았다).
- **맛집**: 서버 가게 + 공공데이터 3쪽을 **차례로** 받아 최악 8+30초 → 4곳을 동시에(`foodDataNow`).
- **쇼핑**: 엔진(route-v2)이 상품 서버(`gildongmu-shop.workers.dev`)를 워커→워커로 받는다. 같은 계정 workers.dev 끼리 호출은 Cloudflare 에서 막힐 수 있다(error 1042) — 확인 못 함. → 엔진 `POST /screen/shop`(앱이 받은 상품 JSON·운영 설정을 실어 보냄) 추가, 앱은 엔진이 503 안내를 주면 직접 받아 POST 하고(`shopDirect`), 성공하면 이후엔 처음부터 직접(`shop_direct`). 엔진 안내 화면과 앱 안내 화면에 **못 받은 이유**(HTTP 코드 / 통신 오류 / `1042` …)가 작은 글씨로 붙는다.
- 같은 방식으로 엔진이 워커→워커로 받는 것: 날씨(`sceneWeather`: 홈 장면·카드·쇼핑) · 맛집 장소 ID(kakao-local). 이들이 막혀 있으면 날씨 없이 계산한다(화면은 뜸). 안내 화면의 이유가 1042 로 나오면 서비스 바인딩이나 앱 직접 수신으로 옮길 것.
- 워커 `route-v2-2026-10-21s120` · 시험: shop_engine 286(POST·이유 표시) · ShellJvmTest(중복 제거·한도·안내 화면 이유).

### s121 보강 — 뉴스 원인 확정 근거와 요청 다이어트
- 원인(코드로 확인): `/news/all?per=100`(gentle-lab `readAllNews`)은 분류별 최대 100건·줄마다 link/cat/title/source/ts — 구글 뉴스 링크가 수백 자라 700줄이면 요청이 20만 자를 넘는다. 앱의 `NET_MAX_REQ` 가 20만이라 **서버에 보내지도 않고 실패**(`too-long`) → 안내 화면. 웹은 기기 안에서 계산해 이 문제가 없었다.
- 고침: 한도 80만 · 중복 제거 · 최대 900줄 + **목록 요청 줄에서 링크·언론사 제거, 요약 120자**(`NewsRows.listJson`; 엔진은 제목·시각·서버 분류·요약만 쓴다 → 요청 198KB → 118KB). 링크 없이 온 기사 id(=제목)로도 눌린 기사를 찾는다(`rowJsonById`), 상세 요청은 전체 줄을 그대로 보낸다.
- 엔진: 같은 기사 분류 결과 메모(`nwClassifyMemo`, 데워진 워커에서 목록 계산 CPU ↓). 워커 `route-v2-2026-10-21s121`.

## s122 (2026-10-21) — SWR(캐시 먼저 · 뒤에서 새로고침) 확실히
- **요청**: 켜거나 탭을 누르면 저장해 둔 화면을 0.1초 안에 바로 보이고, 뒤에서 최신으로 갱신하며, 주 스레드는 읽기·쓰기에 멈추지 않을 것.
- **이미 있던 것(점검만)**: 메모리 LRU(`scrCache`) → IO 스레드가 읽어 둔 것(`diskPre`) 순서로만 캐시를 본다(주 스레드는 파일을 열지 않는다) · 캐시 hit 이면 먼저 올리고(`showCached`) `keepX=true` 로 새 글을 받는다 · `present(keep)` 는 같은 글이면 다시 읽지도 그리지도 않는다 · 받는 쪽은 ETag/304/신선 시간(`screenCall`).
- **이번에 고친 것**
  1. 켤 때 미리 읽기가 지금 탭 것만이었다 → `ShellCore.warmKeys`(머리글 → 지금 탭 → 나머지 모든 탭의 탭바·화면)를 IO 스레드가 읽고 해석(warm). 열쇠를 만드는 설정 읽기도 IO 스레드에서.
  2. `onCreate` 순서: 미리 읽기 시작 → 칸 만들기 → 그 뒤에 설정 값이 필요한 준비(BoardCore · ChatCore · MapCore · 출퇴근 알람 · 옛 앱 가져오기). 설정 파일 읽기(시스템이 따로 시작)가 칸 만드는 동안 끝나 주 스레드가 기다리지 않는다.
  3. 탭바(`loadTabs`)는 캐시를 보였어도 `present(.., false)` 라서 새 글이 같아도 다시 그리고 깜빡였다 → 캐시를 보였으면 `keep=true`(같은 글은 건너뜀, 다르면 자리 유지).
  4. 디스크에서 읽는 중인 열쇠는 뼈대를 120ms 미룬다(곧 마지막 화면이 올라와 뼈대→화면 깜빡임이 없다). 안 올라오면 120ms 뒤 뼈대.
  5. `captureLastLoc`(위치 서비스 IPC)를 IO 스레드로.
- **시험**: ShellJvmTest +5(warmKeys 순서·모든 탭·중복 없음·디스크 가능한 것만·모르는 탭) · shell_native +1(순서·keep·뼈대 미룸·cacheGet 에 diskGet 없음) · android.jar 컴파일 통과. 엔진/워커 변경 없음(워커 s121 그대로).
- **정직(기기 미확인)**: 시간은 JVM 기준. 남은 주 스레드 일: 설정 값 읽기(메모리, 파일 읽기가 끝난 뒤), 글꼴 2개 불러오기(`preloadFaces`, 글자 폭이 글꼴에 달려 먼저 있어야 배치가 맞는다), 처음 한 번의 배치(relayout), `prefetchTabs` 의 캐시 파일 존재 확인 몇 번. "바뀐 칸만 갱신"은 화면 전체가 한 캔버스라 글이 같으면 건너뛰고(위 3), 다르면 보던 글 위치를 id 로 붙잡아 전체를 다시 배치한다(칸 단위 부분 배치는 아님).

## s123 (2026-10-21) — 주 스레드 잔여 I/O 제거
- **`GdmApp`(새 Application, 매니페스트 `android:name=".GdmApp"`)**: 프로세스가 시작되는 순간 뒤 스레드가 설정 파일 2개(`gdm_shell` · `gdm_ride`)와 글꼴 2개(`ScreenView.preloadFaces`)를 미리 읽는다. 화면이 같은 것을 부르면 이미 끝나 있거나 잠깐만 기다린다(`preloadFaces` 는 synchronized).
- **캐시 파일 "있나?"(`haveCached` · `cacheAge`)**: 파일을 열지 않고 메모리 목록 `diskIdx`(파일 이름 → 수정 시각)에서 답한다. 목록은 IO 스레드가 켤 때 폴더를 한 번 훑어 채우고(`preloadDisk`), 쓰기(`diskPut`)·지우기가 맞춘다. 주 스레드 밖에서 부르면 첫 훑기가 끝나기를 최대 1초 기다린다(주 스레드는 기다리지 않음). `prefetchTabs` 는 훑기가 끝난 직후(IO 큐 순서) 주 스레드에서 시작.
- **마지막 위치(`captureLastLoc`)**: IO 스레드.
- **시험**: shell_native +1(Application 등록 · 설정/글꼴 미리 · 파일 안 여는 haveCached/cacheAge · 주 스레드 비대기 · 훑기는 IO) · 기존 '켜는 즉시 prefetch' 점검을 새 순서로 고침 · widget/scene native 통과 · android.jar 컴파일 통과.
- **남은 주 스레드 일(피할 수 없는 것)**: 처음 화면 배치(relayout), 메모리 값 읽기, 화면 올리기(그리기). 기기 미확인: 실제 첫 화면 시간. APK 는 push 하면 CI(`build-shell.yml`) 가 `gildongmu-native-debug` 로 만든다.

## s124 (2026-10-21) — 홈부터 · 키보드 · 교환 단추 · 버스 초 카운트다운
- **켜면 홈부터**: `onCreate` 에서 `savedInstanceState == null`(새로 켬)이면 저장된 탭을 `home` 으로(회전 등 다시 만들기는 보던 탭 유지).
- **도착지 키보드가 올라오다 사라짐 — 원인**: 배치가 바뀔 때마다(키보드가 올라와 창이 줄어들 때 포함) `syncInput()` 이 불리는데, 검색줄이 없는 화면(홈)에서는 `hideInput()` 이 `endEdit()` 로 글자 입력칸 편집까지 끝냈다. 이제 `hideInput()` 은 검색 입력칸만 내린다(보이지 않게 될 때만 `endEdit()`).
- **교환 단추 가운데 줄**: 단추를 먼저 그리고 그 밑의 구분선(`divider`)이 나중에 그려져 단추를 가로질렀다. 본문 그리기에서 `K_SWAP` 을 맨 마지막 패스로(웹 z-index 20).
- **버스 도착 시간이 안 줄던 것**: 웹은 1초마다 로컬로 `_busFmtCd` 카운트다운(+ `_busArrKeep`: 흐르던 값과 45초 이내면 시작점 유지)을 하는데 앱에는 없었다. 엔진이 준 `sec`(brow 도착의 `a.val`)를 `Item.bs/ck` 로 싣고, `ScreenView.markCountdowns/cdRem` 이 받은 순간(캐시 화면은 `setSourceAge` 로 받은 뒤 흐른 만큼 먼저 줄임)부터 1초마다 다시 그린다. 글자 규칙 `ScreenCore.cdFmt` = 엔진 `mapCdFmt` = 웹 `_busFmtCd`(JVM 시험). 60초 이하는 임박색. 앞으로 돌아오면(`busResume`) 마지막 갱신이 20초 넘었을 때 30초 박자를 기다리지 않고 바로 다시 받는다.
- 엔진/워커 변경 없음.

## s125 (2026-10-21) — 버스는 실시간만 · 8초 스마트 카운트다운 · 노선 상세(정류장 줄 + 버스 위치)
- **버스 도착정보 원칙(YJ)**: 지나간 값·캐시는 쓰레기, 지금 이 순간의 서버 값만 믿는다. ① 평상시 **8초**마다(`BUS_POLL_MS`) 도착정보만 새로 받아 화면을 덮는다(정류장 목록·위치는 그대로). ② 갱신이 실패·지연돼도 화면을 멈추거나 에러를 띄우지 않는다 — 갱신 한 번은 "전부 받았을 때만" 적용(하나라도 비면 통째로 버려 옛 값이 섞이지 않는다)하고, 보던 화면은 1초 로컬 카운트다운이 이어 준다. ③ 새 값이 들어오면 줄어들던 옛 값을 버리고 **그 값에서 다시 센다**(`markCountdowns` 의 "45초 이내면 이어 가기"를 없앴다). 갱신이 오가는 중에는 다음 박자가 겹쳐 시작하지 않고(느린 통신이 끊기지 않게) 20초가 지나면 포기한다. 돌아오면 8초가 넘었을 때 바로 다시 받는다. 화면이 안 보이면(탭 이동·앱 뒤로) 타이머는 다시 걸지 않는다.
- **버스 캐시 화면**: 디스크/메모리 캐시 화면은 받은 지 **8초(`ShellCore.BUS_FRESH_MS`)** 가 넘으면 보여 주지 않고(뼈대) 곧바로 새로 받는다. 8초 안이면 흐른 초만큼 줄어든 채로 바로 뜬다.
- **노선 상세(웹 `busRouteModal`)**: 도착정보 줄을 누르면 전체 화면 시트. 엔진 `part:'br'`(`mapBusRouteSheet`): GBIS/TAGO 선택(경기·시코드 불명=GBIS 먼저, 아니면 TAGO) · 정류장+위치 동시 요청 · 기준 정류장(id→좌표300m→이름, 없으면 내 위치 800m) · 도착 예상(정거장 수·분) · 상행/하행 구간·회차 · 출발지/도착지 고르기 바. 앱은 받아 온 본문만 넘기고 그리기만 한다. 정류장 목록은 기기에 7일(최근 8개 노선, `brc_*`) 보관해 바로 그리고, **버스 위치는 항상 새로 받은 값**. 위치는 8초마다(시트가 앞에 있을 때만), 실패하면 0.8초 간격으로 최대 4번 더, 그래도 비면 이번 갱신은 버리고 보던 화면을 둔다.
- **바뀐 줄만 다시 그리기**: 새 노드 `brh · brt · brsec · brturn · brs`(`K_BRX`)에 줄 지문(`sig`)을 달고, `ScreenView.dirtyOnly` 가 이전 배치와 자리가 모두 같으면 지문이 달라진 줄 자리만 `invalidate(rect)`(손가락이 닿은 채 와도 스크롤을 끊지 않음). 버스·내 위치 마커 맥박은 그 마커 자리만 초당 15번(보일 때만).
- **출발/도착 고르기**: 정류장 탭 → [출발지로 설정](`HomeCore.setBusStop` + `pickSnap`) → 다른 정류장 탭 = 도착지(홈으로 이동·경로 찾기) / [도착지는 역으로 설정] = 지하철 지도로 / [취소]·그냥 나가기 = 고르기 전 상태로 되돌림(`pickRestore`).
- **엔진**: `engine/map.js` 도착정보 줄에 `act: br.<정류장>.<줄>` · `info.rts` · 화면 버전 `MAP_SCREEN_V=3`. 워커 `route-v2-2026-10-21s125`(재배포 필요).
- **시험**: map_engine +15(노선 상세·도착 줄 act·앱 검증기 통과) · ScreenJvmTest +(brx 노드·지문·bcard 줄 행동) · ShellJvmTest +(MapCore 노선 열기·요청·출발/도착·HomeCore 되돌리기) · shell_native +(8초 갱신·실패 유지·노선 시트 수명·dirty rect).
- **정직(기기 미확인)**: 실제 GBIS/TAGO 응답(샌드박스는 네트워크 차단)과 노선 화면의 실제 모양·부드러움은 기기에서 봐야 한다. 상단 구간 머리의 "붙박이(sticky)"는 단순화(스크롤되며 지나감). TOPIS(서울) 노선 id 가 TAGO 에서 먹는지는 웹과 같은 결정 규칙을 따랐을 뿐 실데이터로 확인 못 했다.

## s126 (2026-10-21) — 노선 상세 속도 · 지도 만져도 카운트다운 유지 · 뉴스 시트 · 웹과 같은 벡터 지도
- **지도 만지면 버스 시간이 재설정되던 원인(둘)**: ① `markCountdowns` 가 다시 배치(relayout)할 때마다 시작점을 덮어씀 → 새 화면(`setScreen`)일 때만 새로 잡고(`cdFresh`) 나머지는 흐르던 값 유지. ② 8초 갱신이 실패하면 `dropArrivals` 로 비워진 채 남아 이후 어떤 다시 그리기도 "도착정보 없음" → 비우기 전 값을 챙겨 두고(`arrStash`) 실패하면 `restoreArrivals`, 성공하면 `commitArrivals`. 엔진이 옛 도착정보로 다시 그린 화면은 `MapCore.arrAge()` 를 `setSourceAge` 로 넘겨 받은 뒤 흐른 만큼 줄여 시작.
- **노선 상세 속도**: 예전엔 정류장+위치 요청을 모두 기다린 뒤 한 번에 다시 그림(위치는 실패 시 최대 5×(9s+0.8s)). 이제 주소(`gs/gp/ts/tp`)마다 따로 받아 오는 대로 엔진에 다시 묻고 그린다(`brRound`/`brFetchOne`, 요청 번호 `brReq` 로 늦은 옛 답 무시, 같은 주소 중복 방지 `brFlight`). 도착정보가 뜬 가장 가까운 정류장의 앞 4개 노선은 정류장 목록을 미리 받아 기기에 둔다(`brPrefetch` · `MapCore.routeClone`).
- **뉴스 상세**: AlertDialog → 앱 테마 색 시트(분류 칩 · 제목 · 시각 · 요약 · 출처 안내 · `○○ 원문 보기 ›` · 닫기, 웹 `_openNewsDetail`). 기사 id 가 제목인 기사는 링크가 비어 단추가 사라지던 문제 수정(`NewsRows.indexById` 로 줄에서 링크). 원문은 앱 안에서(크롬 맞춤 탭, `openInApp`).
- **정류장 지도(웹과 같은 지도)**: `VecMap`(MapLibre Native 11.8.0, OpenFreeMap Liberty 벡터, 텍스처 모드)이 화면 글 위 지도 자리에 얹히고, 핀 · 안내 · 확대 단추는 그 위 투명 덮개가 `ScreenView.vecDraw` 로 그린다(지도와 같은 가운데·배율로 계산 → 확대·이동해도 안 어긋남). 배율 = MapLibre + 1 + log2(밀도). 웹 맞춤과 같게(핀 1개 17배 · 여백 36 · 최대 17 · 정수 배율). 스타일을 12초 안에 못 받으면 준비되지 않은 채 아래 OSM 타일 그림이 그대로 보인다. 핀 탭 → `tmTap`(카드 이동 + `mp.pm.N`).
- 엔진/워커 변경 없음(s125 그대로).
- **정직(기기·CI 미확인)**: MapLibre 의존성은 이 샌드박스에서 받을 수 없어(Maven 차단) 로컬은 스텁(`test/java/maplibre-stubs`)으로 컴파일만 확인 — 실제 API 일치는 CI 빌드가 확인한다. 지도 속 정류장 아이콘(OSM 데이터)과 번호 핀(공공 API 좌표) 사이의 수십 m 차이는 웹과 같은 데이터라 같게 남는다. 실제 지도 모양 · 부드러움은 기기에서 봐야 한다.

## s127 (2026-10-21) — 현재 위치 빠르게 · 버스 정류장 목록 캐시 · 맛집 가게 지도 펼침(웹과 같게)
- **현재 위치(`LocFused`, 마지막 알려진 위치 안 씀)**: ① `FusedLocationProviderClient.getCurrentLocation(HIGH_ACCURACY, 캐시 0, 제한 2초)` 과 `LocationManager` 네트워크 위치를 동시에 요청 → 먼저 온 것을 곧바로 화면에 반영(네트워크가 먼저면 4초까지 더 정확한 것을 기다려 60m 넘게 다르면 한 번 더). ② 2초 안에 못 받으면 Fused 연속(1초)+GPS 로 첫 위치까지. 모든 요청은 콜백(주 스레드를 막지 않음). ③ `track()`: 화면이 켜진 동안만 15초·30m(`BALANCED`)로 이어 받고 170m 이상 움직이면 정류장 목록을 다시 찾음. `onPause`→`trackStop`, `onDestroy`→`cancelAll`. `ShellActivity.liveLL()` 은 20~60초 안의 방금 받은 위치만(예전 `lastLocGet` 시드 제거). 의존성 `play-services-location:21.3.0`(샌드박스에서 못 받음 — 로컬은 `test/java/maplibre-stubs/gms` 스텁으로 컴파일만, 실제 확인은 CI).
- **버스 탭 속도**: 정류장 목록 `res` 를 ~110m 격자로 24시간 보관(`MapCore.saveStopsCache/loadStopsCache`) → 같은 자리 재진입은 목록을 기다리지 않고 도착정보부터. 도착정보 요청은 5초+4초 재시도. 도착 시간은 캐시를 쓰지 않는다(8초 새로고침이 덮음).
- **맛집 탭 = 웹 `_foodShowMap`**: 가게를 누르면 팝업 대신 **그 카드 바로 아래**에 패널이 펼쳐짐(이름 · 📍거리 · ✕ / 260 높이 지도 / 🚶 ○○역 → 가게 도보 경로 · 약 N m / 네이버 `#03C75A` · 카카오 `#FEE500` 리뷰·정보). 같은 카드를 또 누르면 접힘. 칩·새로고침은 접음.
  - 엔진 `food.js`: `f.pn=1`+`f.sel`+`f.ctr`+`f.stn` → `foodPanel`(screen `foodpanel`) · 출발 `k:'a'`/도착 `k:'b'` 핀 · `fp:46 fz:18`(웹 fitBounds padding 46 · maxZoom 18) · 경로는 웹 `_footRoute` 와 같게 Valhalla(polyline6) → OSRM → 직선. 받아 올 주소는 `info.need [{k,url}]`, 앱이 받은 글(실패=빈 글)을 `f.res[k]` 로 다시 보내면 엔진이 풀어 `tmap.line`(≤300점)과 거리를 정함. 화면 버전 `FOOD_SCREEN_V=2`(rev `f2:`). 워커 `route-v2-2026-10-21s126`(**재배포 필요**).
  - 앱: `ScreenCore` tmap `line/fp/fz` · 핀 종류 a/b → `TileMapArt.drawPath`(주황 `#f07830` 4px 점선 2,9 + 방향 화살표 ≤8개) · `drawEnd`(알약 글+점) · `ScreenView.drawTmap` 맞춤(정수 배율). `FoodCore.openKey/withPanel/onPanel/panelRequest`: 앱은 엔진이 준 펼침 노드를 목록 화면의 그 카드(act `fm.c.N`) 뒤에 **끼우기만** 하고, 목록 캐시에는 펼침 없는 글만 남김(`foodBase`). 펼침은 목록 원자료를 보내지 않는 작은 요청이라 빠름. 펼친 뒤 카드가 가려지면 `ScreenView.revealBelow` 가 부드럽게 올림.
  - 지도는 **정적**(끌기·확대 없음 — 라이브 지도는 머리 영역에서만). 웹은 Leaflet 으로 끌 수 있음.
- **시험**: food_engine +12(패널·경로 3단계·300점 제한·단추 색·앱 검증기 통과) · ScreenJvmTest +(tmap 길/맞춤/핀 종류/엉터리 거부) · ShellJvmTest(FoodCore 펼침) · shell_native +1.
- **정직(기기 미확인)**: Play 서비스 위치의 실제 속도·MapLibre 지도·펼침 패널의 실제 모양과 스크롤은 기기에서 봐야 함. 옛 `openFoodSheet`/시트 코드는 쓰이지 않지만 남겨 둠(정리는 기기 확인 뒤).

## s127b (2026-10-21) — 켜자마자 위치 · 위치감지 1초 · 탭 진입 버벅임 제거
- **켜는 순간 위치(`launchLocate`)**: 권한이 있으면 `onCreate` 에서 캐시 0 으로 현재 위치(Fused 1.5초 + 네트워크 동시) → 오면 `map.setBusLoc`(지도 탭 버스 화면이면 바로 `loadMapBody`) + 다른 탭이면 뒤에서 `pfBusRun`(위치→정류장→도착정보 왕복 → 캐시, 이어 `brPrefetch(pfMap)` 로 가까운 정류장의 앞 4개 노선 정류장 목록 7일 캐시). 권한을 방금 받았을 때도 같은 흐름. `prefetchTabs` 의 버스 작업은 위치가 없으면 하지 않음(예전엔 '위치 없음' 화면을 캐시에 넣을 수 있었다).
- **위치 요청 한 번으로**: `locateNow(waitMs, fastMs, maxAge, cb)` + `LocBatch` — 켤 때·탭·위치감지가 겹쳐도 요청은 하나를 같이 쓴다.
- **홈 위치 감지 버튼**: 누르면 ① 30초 안에 받은 현재 위치가 있으면 0초에 먼저 채우고 ② 새 현재 위치(Fused 1초 + 네트워크, 캐시 2.5초 이내만 재사용)로 바로잡음(90m 넘게 다를 때만 다시 잡음). 버튼 UX: `ScreenView.drawInbar` — 누르면 0.94 로 작아지고, 눌린 즉시(`hintAct`, 엔진 답 전) 글자 왼쪽에 도는 스피너 + 흐린 단추, 엔진이 `on` 상태를 주면 이어서, 끝나면 멈춤(`inbarBusy` 가 보이는 동안만 화면 박자).
- **탭 진입 버벅임**: ① 맛집 — 6칩 화면(`alts`)을 읽고 다시 글로 만들던 일을 주 스레드에서 통신 스레드로(`FoodCore.parseScreen`/`apply`), 엔진에 보낼 원자료 글은 받을 때 미리(`Data.srvJ/pubJ`), 펼침 끼우기도 IO 스레드. ② 지도 — `VecMap.create` 를 그리는 도중이 아니라 다음 박자에, `MapLibre.getInstance` 를 켠 뒤 1.5초 한가할 때(`addIdleHandler`) 미리. ③ 노선도 — `MetroMapData` 읽기+`MetroMapView` 생성을 같은 시점에 숨긴 채(`INVISIBLE`) 만들어 두어 그림을 쥐고 있다(예전 GONE 은 크기를 잃어 다시 그렸다).
- **Paging 3 는 쓰지 않음**: 이 앱 목록은 RecyclerView 가 아니라 `ScreenView` 가 직접 그리는 화면이다(Paging 3 는 PagingDataAdapter/RecyclerView 전제). 실측(JVM): 300개 화면 읽기 4~70ms · 배치 1~8ms · 6칩 읽기/글 만들기 7~30ms — 이 중 읽기/글 만들기가 주 스레드에 있던 것이 끊김의 주범이라 옮겼다. 그리기는 화면에 보이는 칸만(`bodyRange`).
- 시험: shell_native +1(14→15). 엔진 변경 없음(워커는 s126 그대로).
- **정직(기기 미확인)**: 실제 위치 속도·스피너 모양·탭 전환 체감은 기기에서 봐야 한다. 숨긴 노선도/지도 뷰가 차지하는 메모리(비트맵 2장)와 켠 직후 1.5초 뒤의 준비 비용은 기기에서 확인 필요.

## s127 (2026-10-21) — 홈 추천어 목록을 웹 `.sug` 상자처럼
- 웹 `.sug`: 입력창 아래 둥근 상자(배경 card2 · 테두리 border2 · 반지름 11 · 위 3px). 앱은 panel 안에서 **연속한 `sug` 줄을 상자 하나(K_PANEL 항목)로 묶어** 그린다(ScreenCore panel 배치, `SUG_BOX_GAP 3`, `SUG_BOX_R 11`). 줄 사이 가는 선·딱지·단추는 그대로.
- 엔진 `home.js`: `HOME_SCREEN_V 2`, `info.h` 에 후보 묶음마다 위·아래 3px 더함. 워커 `route-v2-2026-10-21s127`.
- **남은 차이**: 웹은 상자가 아래 내용 위에 **떠서 덮고**, 앱은 아래 내용을 **밀어 내린다**(스크롤 범위·눌림 순서 때문에 흐름 안에 둠).

## s128 (2026-10-21) — 노선도 역 팝업(하단 시트)을 웹 `.nmp`(svgShowPopup)처럼
- 웹: 아래 붙은 시트, 위 16 · 손잡이 40×4(#555 / 파스텔 #c3d6e6) · 이름 22 굵게 · 노선 알약(간격 7, 아래 20) · `🚉 출발역`/`🏁 도착역`(패딩 15, 반지름 14, 파랑/빨강) · `🕒 시간표`(패딩 13, card2) · 아래 36. 아래로 밀면 닫힘(닫기 단추 없음).
- 엔진 `map.js`(`MAP_SCREEN_V 4`, `MAP_STN_TOP 36`): `bar(닫기)` 대신 22px 굵은 이름 `text`(`lines:1`), 알약 h34, 단추 이모지 · size 15 · r14 · 테두리 없음, 파스텔 색은 웹 `--blue/--red`. 워커 `route-v2-2026-10-21s128`.
- 앱 `ShellActivity.stnSheetBox`: 시트 높이 330 → 276dp(내용 높이), 손잡이 뷰를 맨 위에 얹고 위 44dp 에서 아래로 40dp 끌면 `closeSheet`. 지도 만지기·뒤로가기로도 닫힘(그대로).
- **남은 차이**: 웹은 위로 끌면 시간표가 따라 올라옴(앱은 단추만) · 이름 오른쪽 놀이터(캐릭터) · 노선 알약 안의 호선 숫자 동그라미 · 올라오는 애니메이션은 앱 기본(Animation_InputMethod). 기기 미확인.

## s129 (2026-10-21) — 하차 뒤 도보 안내(웹 `walkModal`) 네이티브 이식
- 웹 `openWalkModal('arrive')`(수동 하차 1.2초 뒤 `_tryWalkAutoArrive`)를 이식. 죽은 웹 모달(`boardModal`·`gpsModal`)은 이식 대상이 아님.
- 엔진 `dialog.js` 새 종류 `walk`(`POST /screen/dlg`, `f.walk={my,dest,mode,nowMs,tzoMin,theme}`): 직선거리(`<1000 → m 반올림, 아니면 x.x km`) · 도보 예상(`round(거리/67)` · 0분이면 "1분 미만" · 목적지 없으면 `-`) · "오전/오후 hh:mm 기준"(KST, 내 위치 있을 때만) · 카카오맵 `kakaomap://route?[sp=…&]ep=…&by=FOOT` · 네이버지도 `nmap://route/walk?…&appname=com.dullyyj.subway` 와 각 웹 주소를 `info.nav`로 준다. 이 종류만 `screen:'walk'`이고 `dlg` 모양이 없다(시트용). 워커 `route-v2-2026-10-21s129` — **Cloudflare 에 `engine/route-v2-worker.ascii.js` 를 붙여 배포해야 앱이 동작**(없으면 400 `kind` → 시트는 뜨지만 비어 있고 토스트).
- 앱: `WalkCore`(순수) · `ShellActivity.openWalkSheet/walkRefresh/walkLoad/walkAct`(아래 시트 262dp·위 모서리 20·흐림 0.8·최대 너비 520, 30초마다 새 위치로 다시 요청) · `stopRide()` 1.2초 뒤 자동 · `ScreenCore` row 칸에 `panel` 허용(두 칸 타일) · `HomeCore.navAppOk` 가 `nmap://route/walk?` 허용.
- 규칙: 옛 위치는 쓰지 않는다(웹의 `S.lastGPSFix` 대체 없음) — 위치를 못 받으면 `-`. 웹의 "한 번만 자동"(`_walkAutoFired`)은 이식하지 않음(하차마다 뜸).
- 시험: `test/dialog_engine.test.js`(72) · `ShellJvmTest`(WalkCore) · `ScreenJvmTest`(row+panel). 안드로이드 계층은 이 환경에 android.jar 가 없어 CI 컴파일로만 확인. **기기 미확인**.

## s130 (2026-10-21) — 탑승 위치 Fused 고정밀 · 버스 도착정보 엔진 왕복 1회 절약 · 새 말풍선 등장 애니메이션
- **탑승 중 위치(하차·환승 판정)**: `RideService.listen()` 이 `LocFused.ride()`(Fused 고정밀 1초 간격 + 시작 즉시 `getCurrentLocation`, 콜백은 서비스 스레드 Looper — 주 스레드 IPC 없음, 마지막 알려진 위치 안 씀)를 쓴다. Play 서비스 실패 시에만 옛 방식(GPS 1초 + 네트워크 3초)으로 대신한다(`fail()`). 도보 안내 시트는 원래부터 `locateNow`(Fused fast-path, 20초 안 연속 위치 또는 새 현재 위치) — 옛 위치 없음.
- **버스 탭 "엔진에게 묻지 않고 곧장 받기"**: `MapCore.rememberNeed/speculativeNeed` — 엔진이 지난번에 받아 오라고 한 도착정보 주소(a0.. · f0..)를 기억(+기기 `bsn`)하고, 정류장 목록·보기·즐겨찾기 열쇠(`arrSig`)가 같으면 `ShellActivity.busRefresh()` 가 그 주소들을 병렬로 먼저 받고(`busSpeculate`) 엔진을 **한 번만** 부른다(전: 엔진→받기→엔진 3단계, 후: 받기→엔진 2단계). 하나라도 비거나 열쇠가 다르면 옛 길로. 주소는 계속 엔진이 만든 것만 쓴다. 버스 탭 진입(`reloadMap`)에서도 도착정보가 8초 넘었으면 같은 길. 미리 받기(`pfBusRun`)도 주소를 남긴다. 효과는 **기기 미확인**(측정 필요).
- **새 말풍선 등장**(웹 `.chat-bubble.anim-l/.anim-r` 0.34초, 타인 왼쪽·내 글 오른쪽 24dp 슬라이드+페이드): `ScreenView.trackMsgs/drawMsgAnim` — 같은 화면 갱신에서 새로 생긴 글(≤3개)만, 첫 로드·화면 전환엔 없음.
- 남은 웹 애니메이션(미이식 확인): `kbusSlideDown`(0.3s) · `busJiggle`(즐겨찾기 순서 바꾸기 모드) · `delayFadeIn`/`delayFlash`(지연 안내) · `hdrMarquee` 비교(이식 여부 재확인) · `tdNowPulse`·`rsPulse`·`htlWaitPulse`·`pin-pulse`·`rtlRoll`·`pv-flow`.

## s131 (2026-10-22) — 주변 정류장 끌어서 순서 바꾸기(웹 `busNearOrder` · `_busReorderEnter` · `_bd*` · `busJiggle`)
- **엔진 `map.js` (워커 `route-v2-2026-10-22s130`)**: 요청 `f.bus.ord`(정류장 열쇠 목록)를 `mapApplyNearOrder` 로 적용 — 저장된 정류장은 그 순서로, 저장 안 된 새 정류장은 뒤에 원래(가까운) 순서로, 하나도 안 맞으면(다른 동네) 원래 순서. 첫 주변 카드에만 `rol`('끌어서 순서 변경') · `rod`('완료') 를 싣는다 → 줄 글도 엔진 것. 정류장 목록(`info.stops`)·지도 핀·도착정보 열쇠(`a0..`)가 모두 이 순서를 따른다. **워커 붙여넣기(Deploy)가 있어야 순서가 실제로 적용된다**(없으면 앱은 `rol` 이 없어 편집 모드가 켜지지 않는다).
- **앱 `ScreenView`**: 주변 카드를 꾹(420ms) 누르면 편집 모드 — 카드 흔들림(.24초 ±0.8°) · 위에 '끌어서 순서 변경 [완료]' 줄(웹 `#busReorderBar`) · 편집 모드에서는 카드에 닿자마자 끌기(mode 7). 끌린 카드 1.03배 + 그림자, 다른 카드는 ~.18초에 비킴(높이가 달라도 맞게 새 순서로 쌓은 자리로 계산 — 웹은 끌린 카드 높이로 근사), 위·아래 90dp 에서 자동 스크롤(프레임당 최대 18). 놓으면 `ReorderHost.onReorder(keys, perm)` — 새 화면이 올 때까지 제자리에 앉혀 둔다(1.5초 안 오면 원위치). 안 움직이고 떼면 그냥 누름(★ · ✏️ · 카드). 새 배치(relayout)가 오면 끌던 상태는 끝나고 카드가 둘 미만이면 편집 모드도 끝.
- **앱 `MapCore.reorderNear`**: 열쇠 목록을 `bus_ord` 에 저장 → 요청 `bus.ord` 로 실어 보냄. 이미 받아 둔 도착정보 `a0..`(+stash)와 미리 받기 주소(`lastArrNeed`)는 `perm` 만큼 번호를 옮겨 다시 받는 동안 비지 않게 한다(`arrSig` 에 ord 해시 포함 — 다른 순서의 주소가 섞이지 않게). `ShellActivity.reorderBusNear` → `loadMapBody(body, true)`.
- 시험: `map_engine`(ord 6건) · `ScreenJvmTest`(rol/rod) · `ShellJvmTest`(reorderNear 9건) · `screen_native`(소스 확인). **기기 미확인**: 끌기 감각·그림자·자동 스크롤 속도(안드로이드 계층은 CI 컴파일만).
- 웹과 다른 점(알려 둠): 즐겨찾기 보기 순서 바꾸기는 웹에도 없다(주변 정류장만). `kbusSlideDown` 은 이미 이식돼 있다(노선 줄 .3초 슬라이드; `drawBcard` 의 `rt`). 남은 미이식 웹 애니메이션: `delayFadeIn`/`delayFlash`(지연 안내) · `tdNowPulse` · `rsPulse` · `htlWaitPulse` · `pin-pulse` · `rtlRoll` · `pv-flow` (+ `hdrMarquee` 비교 재확인).

## s132 (2026-10-22) — SWR(Stale-While-Revalidate) · 디바운스 · 연타 막기
- **이미 있던 SWR**(건드리지 않음): 화면 글 캐시(메모리+디스크 `cacheGet/showCached`) · 엔진 ETag/max-age 조건부 요청(`screenCall`) · 켠 직후 미리 받기(`prefetchTabs`) · 버스 도착정보 미리 받기(`busSpeculate`) · 실패해도 1초 카운트다운 유지(`busFail`).
- **새 순수 코어**(JVM 시험): `Debounce`(trailing 디바운스 · gate 연타 막기, 시계는 `Clock` 으로 받음 — 앱은 `ShellActivity.deb` 에서 `Handler`/`SystemClock.uptimeMillis` 연결) · `Swr`(FRESH/STALE/MISS · LRU · 빈 글은 옛 글을 지우지 않음) · `HomeCore.routeSwrKey`(지금 시각 baseMs 를 뺀 열쇠).
- **디바운스(300ms = `Debounce.TYPE_MS`)**: 홈 출발/도착 입력(`homeq` — 후보 받기 + 다시 그리기, 후보를 고르면 취소) · 즐겨찾기 시트 입력(`favq`) · 설정 검색 입력(`cmq`) · 탭 위치 이동 170m 넘음(`busloc` — 위치가 연달아 와도 멈춘 뒤 한 번 새 자리 정류장). focus/blur 는 즉시.
- **탭 SWR**: `loadSlotX` — 캐시 화면을 0초에 올린 뒤에만 새로 받기를 `Debounce.TAB_GAP_MS`(120ms) 미룬다(`slot0/slot1`). 탭을 연달아 옮기면 지나친 탭의 통신은 나가지 않는다. 캐시가 없으면 곧장 받는다.
- **경로 SWR**: `goRoute` — 같은 출발·도착(·같은 고른 시각)이면 지난 결과를 0초에 먼저 보임(8초 안 `FRESH` 면 통신 없음, 10분 안 `STALE` 면 뒤에서 새로 받아 조용히 바꿈). 옛 결과가 떠 있으면 근사(live=0) 결과로 덮지 않고 전체를 기다린다. 읽을 수 있는 결과만 보관.
- **조용한 실패**: 뒤에서 받다 실패해도(`present` 빈 글 · 맛집 · 경로) 옛 화면이 떠 있으면 알림 없이 그대로 둔다. 사람이 연 로드(빈 칸)는 안내 화면 그대로.
- **연타 막기**: 탭 버튼(350ms) · 다시 시도(600ms) · 내 위치(1200ms, 권한 요청 뒤) · 경로 검색(800ms).
- **엔진은 바꾸지 않았다**: 엔진은 이미 ETag/max-age 를 주고 앱이 그대로 따른다. 디바운스는 입력·연타가 생기는 앱 쪽 일이다.
- 시험: `ShellJvmTest`(디바운스 · SWR · 경로 열쇠 24건) · `shell_native`(배선 소스 확인). **기기 미확인**: 체감 시간(120/300ms)이 적당한지.

## s133 (2026-10-22) — 경로 탐색 로딩 카드(웹 #transitLoading) 이식: 뛰어가는 3D 캐릭터
- **엔진**: `engine/dialog.js` 에 `kind:'rload'`(cap ≥ 19) — 가운데 카드(`dlg`: w296 · dim .7 · r20 · 흐린 곳 눌러도 안 닫힘) + `runner` 노드(`ttl` "복합경로 탐색 중" · `sub` "잠시만 기다려주세요"). 문구·모양은 엔진, 캐릭터 그림만 앱. `ShellCore.CAP` 18 → 19(옛 앱은 runner 를 몰라 rload 를 못 받는다 · 다른 엔진은 cap 18 이상이면 그대로 받는다). **워커 `route-v2-2026-10-22s133` 을 YJ 가 직접 Cloudflare 에 붙여넣어야 한다**(안 붙여넣으면 카드 없이 기존 토스트만 — 해롭지 않음).
- **앱**: `RunnerCore`(순수: 6캐릭터 규격 = SceneModel.D3 와 같음 · 시간→프레임/위치 · 바퀴 · 점 3개 깜박임) · `RunnerArt`(시트 `chars3d/*.webp` 를 뒤 스레드에서 읽고 SoftReference 로 쥠 · 두덩 intro 포함) · `ScreenCore` `K_RUNNER=44` · `ScreenView.drawRunner`(바닥 점선 40dp/초 · 그림자 · 시트 4×4 · 시트가 아직 없으면 굴러가는 바퀴 · 새 객체 없이 그림 · 화면을 다 가로지르면 다음 캐릭터(방금 것 제외)).
- **ShellActivity**: 켜자마자 prefetch 큐에서 rload 화면을 한 번 받아 둔다. `goRoute` 에서 **보여 줄 옛 결과가 없고 새 통신을 할 때만** 가운데 `Dialog`(dim .7, 모서리 20, 높이는 엔진 화면 높이)를 띄운다. `postRoute`/`postFail`/`onDestroy`/50초 안전 타이머가 닫고 `RunnerArt.release()`. 화면을 못 받았으면 이번엔 카드 없이 토스트(다음부터 카드).
- 시험: ShellJvmTest(RunnerCore 규격 = SceneModel.D3 · pick · at · 바퀴 · 점) · ScreenJvmTest(runner 파싱 · 높이 · 잘못된 값 거절) · dialog_engine(rload) · shell_native(소스 점검). 기기 체감은 미확인.
- 다음 후보: 엔진 dlg 종류(exit/report/perm/pop/diag)도 이 가운데 카드 호스트로 네이티브 표시 · 웹 애니메이션 남은 것(htlWaitPulse · pin-pulse · rsPulse · tdNowPulse · pv-flow 등) 점검.

## s134 (2026-10-22) — 엔진 안내 카드 호스트: 종료 · 신고 · 권한 · 작은 알림
- `ShellActivity` 의 `dlgKind/dlgOpen/dlgAct/dlgPopSh`: 엔진 `/screen/dlg`(kind exit · report · perm · pop)가 준 `dlg` 카드(폭 · 최대 높이 · 흐림 · 위치 · 모서리 · 바탕 · 글에 맞춘 너비 · 바깥 누름 행동)를 가운데 `Dialog` 로 띄우고, 단추(dl.ok / dl.no / dl.close)만 되돌려 준다. 고정 카드(exit · report · perm)는 켜자마자 prefetch 큐에서 받아 두고, 못 받았으면 이전 방식(바로 닫기 · 시스템 확인창 · 안내 글)으로 대신한다.
- 홈 탭에서 뒤로 가기 → 웹처럼 "앱을 종료하시겠습니까?"(엔진 카드). 채팅 글 신고 · 내 위치 공유 안내(경로 없음) · '다른 앱 위에 표시' 설정 이동 확인도 엔진 카드. 시험: shell_native 소스 점검. 기기 체감 미확인.

## s135 (2026-10-22) — 세부경로 시트 줄(웹 `.tdsec-row` / `td-rail` / `td-now-mark`) 네이티브 이식
- **엔진 `engine/result.js` (워커 `route-v2-2026-10-22s135`)**: 세부경로(`view:'detail'`, cap ≥ 20)는 구간마다 `tdrow` 노드 하나(`pos f/m/l/o` · `ic w/s/b` · `col` · `trk` 레일색 · `ibg` 아이콘 바탕 · `lab`+`bbg`+`bfg` 뱃지 · `path` · `cnt` · `time`+`tcol` · `rng` · `dep`/`arr`(기기 시계 ms) · `ex`/`op` · `stops` [이름, 시각, 끝점] · 펼칠 수 있으면 `act: rd.tg.N`)로 보낸다. 투명도는 웹 `col+'30'/'28'/'22'` 와 같은 .1875/.157/.133. 버스 색은 웹 `_BUS_LEG_COLS`(2개 이상이면 순서대로, 하나면 어두운 테마 흰색 · 파스텔 #1a1a1a), 도보·기타는 sub/border/card2. cap 20 미만(옛 앱)은 `resDetailLegacy`(예전 글 줄)로 보낸다.
- **앱 `ScreenCore`**: `K_TDROW=45` 파싱(`optLong` 로 ms 를 정밀하게 · 잘못된 ic/pos/시각/정거장은 거절) · 배치(안쪽 여백 13/16 · 레일 34 · 틈 12 · 뱃지 24 · 펼침 줄 27) · `ShellCore.CAP = 20`.
- **앱 `ScreenView.drawTdrow`**: 바탕 레일 3px + 지나온 만큼 색 채움(**기기 시계 기준 비율**, 첫 줄은 가운데부터 · 마지막 줄은 가운데까지) · 지금 가는 구간은 카드2 바탕 + 빨간 현재위치 점(흰 테두리 · 옅은 고리 · 1.4초 ease-out 맥박) · 아이콘은 이모지 대신 손으로 그린 선 아이콘(도보/지하철/버스) · 뱃지 알약 · 펼침 동그라미(▾, 열리면 뒤집힘) · 펼친 정거장 목록(끝점은 채운 점 · 굵은 글). 그릴 때 새 객체 없음.
- **다시 그리기**: 지금 가는 구간이 화면에 있으면 화면 박자(`postInvalidateOnAnimation`, 맥박용), 구간만 보이면 웹처럼 2초마다 진행만 갱신, 안 보이면 멈춤. 엔진 통신 없이 앱이 시계로 그린다.
- 시험: `result_engine`(tdrow 9건) · `ScreenJvmTest`(tdrow 파싱 · 높이 · 잘못된 값 거절) · `shell_native`(소스 확인). **엔진을 Cloudflare 에 직접 붙여넣어야** 새 모양이 나온다(붙이기 전에는 옛 엔진이 예전 글 줄을 주므로 앱이 그 글 줄을 그대로 그린다 — 깨지지 않음). **기기 미확인**: 맥박 · 레일 정렬 · 아이콘 크기.
- 웹과 다른 점(알려 둠): 웹의 그림자(`box-shadow`)는 그리지 않았고, 이모지(🚶🚇🚌) 대신 선 아이콘이다. 웹이 세부경로를 2초마다 통째로 다시 만드는 것과 달리 앱은 같은 노드를 시계로 다시 그리기만 한다.

## s136 (2026-10-22) — 예상 경로 라벨 + 무지개 테두리(웹 `preview-glow` · `pv-flow` 3초)
- **엔진 (워커 `route-v2-2026-10-22s136`)**: `pvlabel.js` 에 `pvlBaseLabel`(기준시각 글 '오늘 오후 2:30' · '내일' · '10/25(일)') · `pvlPillNode`(예상 라벨 알약 노드) 추가. 기준시각을 정했을 때(`r.bt` 가 null 이 아님) 또는 노선도에서 정한 경로(`r.metro`)일 때 경로 결과 패널(`result.js`)과 홈 혼잡도 · AI 승무원 카드(`hcards.js`) 맨 위에 라벨을 붙이고 패널에 `glow:true` 를 준다. 현재 기준이면 둘 다 없다. (`metro` 는 앱이 아직 보내지 않는다 — 노선도에서 경로를 정하는 네이티브 화면이 생기면 `r.metro` 만 실으면 된다.)
- **앱 `ScreenCore`/`ScreenView.drawGlow`**: `panel.glow` → 카드 둘레(바깥 2 · 안쪽 0.5, 웹 inset -2px + padding 2.5px)에 무지개 원뿔 그라데이션이 3초에 한 바퀴(위에서 시계 방향). 스윕 그라데이션은 한 번만 만들고 행렬 회전만 바꿔 그린다(그릴 때 새 객체 없음). 무지개 카드가 보이는 동안만 **그 카드 자리만** 화면 박자로 다시 그린다.
- 시험: `hcards_engine`(예상 라벨 3건) · `result_engine`(4건) · `ScreenJvmTest`(panel glow) · `shell_native`(소스). **기기 미확인**: 색 · 두께 · 회전 방향이 웹과 같은지. 엔진은 Cloudflare 에 직접 붙여넣어야 라벨이 나온다.

## s137 (2026-10-22) — 타임라인 지나간 칸 흐리게 · 지금 칸 강조(웹 `htl-passed` · `htl-gps-here` · `gps-pulse`)
- **엔진 `rhead.js` (워커 `route-v2-2026-10-22s137`)**: 내 위치 마커(`mk`)가 있을 때 "지금 칸" = 비율이 0.9 이상이면 도착 칸(`mk.t`), 아니면 출발 칸(`mk.f`)(웹: 역에 90% 다가가야 다음 칸). 출발 칸(맨 앞)은 건드리지 않고, 그 앞 칸들에 `ps:true`(지나감), 지금 칸에 `hr:true`. 위치를 모르면 아무것도 안 붙는다.
- **앱**: `ScreenCore` trk 칸이 `ps`/`hr` 를 읽는다(`Item.ps/hr`). `ScreenView.drawTrk` — 지나간 칸은 이름·시각 알파 .35 · 선 .3 · 점은 회색 알파 .3(웹 opacity 와 같은 값), 지금 칸은 이름 금색(#ffd60a) 굵게 + 금색 점(14) + 파란 고리가 3→8 로 숨 쉼(웹 `gps-pulse` 1.5초). 점이 보이는 동안만 다시 그린다(`hrDrawn`).
- 시험: `rhead_engine`(2건) · `ScreenJvmTest`(ps/hr 읽기) · `shell_native`(소스). **기기 미확인**: 파란 마커와 금색 점이 겹쳐 보이는 모양(웹은 둘 다 같은 자리). 엔진은 Cloudflare 에 직접 붙여넣어야 한다.

## s138 (2026-10-22) — 앱 크기 줄이기
- 원인: 앱 크기의 대부분은 지도 엔진(MapLibre) 네이티브 라이브러리 × 기기 종류 2개(64·32비트) + 최적화 없는 디버그 빌드. 그림(chars3d 1MB)·정적 자료(metro_native.bin 0.5MB)는 작다.
- 조치: `shell-android/app/build.gradle` — `abiFilters 'arm64-v8a'` 하나(32비트 전용 폰은 지원 밖, 요즘 폰은 전부 64비트) · `resConfigs 'ko','en'` · `release` 빌드에 R8(`minifyEnabled true`) + `proguard-rules.pro`(우리 코드 `com.dullyyj.subway.**` 는 그대로 보존 → 위젯 `getIdentifier`·서비스·오류 기록 영향 없음) · 설치용으로 debug 열쇠 서명 · lint 가 릴리스를 막지 않게.
- `shrinkResources` 는 일부러 안 켰다: 위젯이 `getIdentifier` 로 리소스를 이름으로 찾는다.
- CI(`build-shell.yml`): `assembleRelease` 먼저, 실패하면 경고를 남기고 `assembleDebug` 로 대신(앱이 안 나오는 일 방지). 올림 이름 `gildongmu-native`(release/debug 중 만들어진 것). 로그에 "APK 크기:" 가 찍힌다.
- **기기 미확인**: R8 이후 지도·위치가 정상인지(MapLibre·Play 서비스 소비자 규칙에 맡김). 이상하면 `proguard-rules.pro` 에 `-keep class org.maplibre.** { *; }` 를 더한다. 이전 앱과 열쇠가 다르면 기존 앱을 지우고 설치해야 할 수 있다.
- **앱 아이콘 크기(s138 추가, 사용자 요청 "아이콘이 너무 크니 딱 맞게")**: 어댑티브 아이콘 앞 그림(`ic_launcher_fg.png`)이 1024 칸의 74%(가장 먼 점 반지름 378/512)를 차지해 런처 틀(원·둥근 네모)에 크고 잘려 보였다. `mipmap-anydpi-v26/ic_launcher.xml` 의 foreground 를 `<inset android:inset="8.6%">` 로 감싸 가장 먼 점이 안전 영역(지름 66/108 → 반지름 313/512) 안에 들어오게 했다(그림 파일은 그대로). 저장소 맨 위 `proguard-rules.pro` 는 경로 실수로 만든 빈 사본 — 쓰이지 않으니 지워도 된다(진짜는 `shell-android/app/proguard-rules.pro`).

## s139 (2026-10-22) — 역 팝업 노선 알약 + 호선 숫자 동그라미(웹 `_linePillHtml`) · **노선 알약이 아예 안 그려지던 버그 수정**
- **버그(s128 부터)**: 역 팝업(`mapStationSheet`)의 노선 알약을 `chips` 노드로 **본문**에 넣었는데, 앱은 `chips` 를 **머리**에서만 배치한다(본문의 `chips` 는 건너뜀) → 팝업에 노선 알약이 안 보였다. JVM 으로 확인(본문 chips → 항목 0개).
- 엔진 `map.js`(`MAP_SCREEN_V 5`): 새 노드 `lpills`(`{pad, gap:7, items:[{s, c, num?}]}`) — `num` 은 웹 `_lineNumOf`(`n호선` → n, `GTX-A` → A, 그 밖은 없음; `mapLineNum`). 누르는 칸이 아니다(웹 알약도 span).
- 앱: `ScreenCore.K_LPILL=46`(파싱 `lpills` · 배치: 숫자가 하나라도 있으면 높이 34, 없으면 27 · 글 13 굵게 · 좌우 14(숫자 있으면 왼쪽 6, 동그라미 22, 동그라미–글 6) · 칸이 모자라면 다음 줄 · 간격 7) · `ScreenView.drawLpill`(노선 색 알약 + 흰 글자 + 알파 .28 흰 동그라미 안에 굵은 숫자 12). 옛 앱은 모르는 노드라 건너뛴다(예전과 같이 알약 없음). `ShellCore.CAP` 은 그대로 20.
- 시험: map_engine(알약·`mapLineNum`) · ScreenJvmTest(4개: 개수·높이·줄 바꿈·숫자 폭·숫자 없음) · shell_native(소스). 워커 `route-v2-2026-10-22s139` — Cloudflare 에 직접 붙여넣어야 새 알약이 나온다. **기기 미확인**.
- 남은 차이(역 팝업): 위로 끌면 시간표가 따라 올라옴 · 이름 오른쪽 놀이터(캐릭터). 웹 `delayNoticeBadge`/`delayFlash` 는 웹에서도 쓰이지 않는 죽은 코드(요소만 있고 채우는 곳 없음)라 이식 대상이 아니다.

## s140 (2026-10-22) — 역 팝업: 위로 끌면 시간표 · 아래로 끌면 닫힘(웹 `svgShowPopup` 끌기)
- 웹은 팝업 어디서든 위로 끌면 시간표가 올라오고 아래로 끌면 닫혔다. 앱 `ShellActivity.stnSheetBox` 의 박스가 `onInterceptTouchEvent` 로 세로 40dp 넘고 세로가 가로의 1.2배 이상일 때(웹 규칙과 같은 값)만 가로채 위 → `openTimetable()` · 아래 → `closeSheet()`. 역 팝업일 때만(`S_MAPSTN`), 한 번만(`fired`), 그 전에는 가로채지 않아 단추·누르기는 그대로. 손잡이 둘레 끌기(아래로 닫기)는 그대로 둔다.
- 웹은 손가락을 따라 시간표가 끌려 올라오는 모양이고, 앱은 끌기가 확정되면 시간표로 바뀐다(따라오는 모양은 없음). 엔진·워커 변경 없음(s139 그대로). 시험: shell_native(소스). **기기 미확인**: 끌기 감도 · 알약/단추 누르기와의 충돌.
- 웹 `transferCarPopup`(환승 추천 칸 팝업) · `board-banner`(탑승 감지 띠) · `metroWrap`(경로 노선도 띠)은 웹에서 `display:none` 이거나 켜는 코드가 없는 죽은 요소라 이식 대상이 아니다. `htlWaitPulse`(승차 대기 맥박)는 이미 마커 `pu:'w'` 로 이식돼 있다.
- 남은 큰 것: 웹 탑승 시트(`rs-sheet`: 도착 2분 전 '탑승/환승완료' 버튼 · 대기 알약 · 되돌리기) — 앱은 [이 경로로 탑승 시작] + 승차 자동 감지로 대신한다. 환승 구간 수동 확정은 아직 없다.

## s141 (2026-10-22) — 캐릭터 놀이터 네이티브(웹 `_RC.playStart`: 역 팝업 · 시간표 시트의 이름 옆 빈 칸)
- 웹: 역 이름 오른쪽(팝업) · 시간표 제목 오른쪽(시트)의 빈 칸(높이 70, 최소 너비 90)에서 3D 캐릭터 2~3마리가 논다. 장면 8가지(낮·노을·풀밭·사탕·눈·바다·밤·오로라) × 다크/파스텔 그라데이션 · 장식(구름·별·눈·꽃잎·파도·오로라…) · 행동 비중이 다르고, 캐릭터마다 자기 놀이(강아지 킁킁·응가, 고양이 나무 타기·훌쩍, 두더지 땅속·솟기·삽질, 올챙이 웅덩이 헤엄·펄쩍, 독수리 날기·내려앉기). 순수 장식.
- **앱 `PlayCore.java`(순수 자바 · JVM 시험)**: 웹 `step/decide/generic/target/moveToward` 1:1 이식(상태 기계 · 장면 표 · 종류별 가중치 · 입자/응가 한도 · 규격 `RunnerCore.spec`). 무작위는 `Random` 을 밖에서 받는다. `snap()` = 웹 `playSnap`(장면·캐릭터·서 있던 자리 비율·방향·나무/웅덩이 자리) → 팝업에서 시간표로 올라오면 같은 장면이 이어진다. `popupHost/ttHost` = 칸 놓기(이름/제목 오른쪽 · 최소 90 못 내면 null → 놓지 않음).
- **앱 `PlayView.java`**: 그리기만. 캐릭터 16프레임은 그릴 크기로 반씩 줄여 작은 아틀라스로(뒤 스레드 `shell-play-atlas`, 시트는 달리기 로딩과 같은 `RunnerArt`), 배경(하늘 그라데이션 · 장식 · 바닥 · 나무 · 웅덩이 · 응가 · 두더지 흙두둑)은 `saveLayer` 한 겹에 그린 뒤 좌우 20% · 위 50% 를 DST_IN 그라데이션 3장으로 지운다(웹 마스크와 같은 곱). 30fps(`postInvalidateDelayed(26)` + 누적 ≥0.030s 일 때만 진행), 그릴 때 새 객체 없음, 창이 떼어지거나 안 보이면 멈춤, 만져지지 않음(`setClickable(false)`), 동작 줄이기(애니메이터 배율 0)면 한 장면만. 웹과 다른 점 하나: 웹은 `jit`(응가 떨림) 값이 응가 뒤에도 남던 것을 앱은 매 걸음 0 으로 되돌린다.
- **`ScreenView.playAnchor(kind)`**: 첫 `K_TEXT`(역 이름) · `K_BAR`(시간표 머리줄)의 글 자리/너비/줄 높이/오른쪽 한계(dp). `ShellActivity.playPlace()` 가 팝업·시간표 화면이 올라온 직후 칸을 놓고(`stnSheetBox` 안에 `PlayView` 를 얹는다) `closeSheet()` 가 끝낸다.
- **엔진 `map.js`(MAP_SCREEN_V 6, 워커 `route-v2-2026-10-22s141`)**: 시간표 머리줄(`bar`)의 위 여백 0 → `MAP_STN_TOP`(36). 웹은 손잡이(16+4+16) 아래에 제목이 오는데 앱은 제목이 시트 맨 위(y=0)에 붙어 손잡이와 겹쳤다 — 놀이터 칸이 제목 옆 위로 솟을 자리도 필요하다. **Cloudflare 에 `engine/route-v2-worker.ascii.js` 를 직접 붙여넣어야** 시간표 여백/놀이터 위치가 맞는다(안 붙여도 놀이터는 나오지만 칸이 위로 잘려 보일 수 있다).
- 시험: `PlayJvmTest`(20개: 장면 8 · 90초×8장면×12시드 칸 밖으로 안 나감/NaN 없음 · 캐릭터별 놀이 13가지 전부 등장 · 이어받기 · 칸 놓기) · `shell_native`(소스 3건) · `map_engine`(시간표 위 여백). **기기 미확인**(이 환경엔 android.jar 가 없어 PlayView/ShellActivity 컴파일은 CI 가 처음 확인): 배경 가장자리 지우기 모양 · 아틀라스 크기/선명도 · 30fps 부드러움 · 장식 색.

## s142 (2026-10-22) — 긴 역 이름 · 시간표 제목은 놀이터 칸을 남기고 좌우로 흐른다(마키)
- **문제**: 이름이 길어 남는 칸이 90dp 미만이면 놀이터를 아예 놓지 않았다(s141 `popupHost`/`ttHost` → null). YJ: "이름 길이만큼만 좌우로 흐르게 해서 애니메이션 살려줘".
- **엔진 `map.js`(MAP_SCREEN_V 7, 워커 `route-v2-2026-10-22s142`)**: 역 이름 `text` 와 시간표 `bar` 에 `rw: 100`(= 놀이터 90 + 사이 10, `MAP_PLAY_RW`) · `mq: true`. **Cloudflare 에 `engine/route-v2-worker.ascii.js` 를 다시 붙여넣어야** 한다(안 붙이면 예전처럼 긴 이름은 … 로 줄고 놀이터가 빠진다 — 옛 엔진은 mq 를 모르는 노드 필드로 무시된다).
- **앱 `ScreenCore`**: `Node.rw/mq` 읽기. `text`: `mq && rw>0` 이면 보이는 칸 = `max(40, 안쪽폭 − rw)`, 한 줄을 줄이지 않고 통째로 둔다(`Item.mqW` 전체 폭, `mqVis` 보이는 칸, `mq` = 넘칠 때만 true). `bar`: 같은 방식으로 제목 칸에서 rw 를 뺀다.
- **앱 `ScreenView`**: `mqOff(it)` — 넘친 길이(over)만큼만 초당 30dp 로 왼쪽으로 흐르고(1.2초 멈춤 → 흐름 → 1.2초 멈춤 → 되돌아옴), `clipRect` 로 보이는 칸만 그린다. 그리는 동안 새 객체 없음. 흐르는 동안 `mqDrawn` 으로 `postInvalidateOnAnimation()` 을 이어 간다(안 흐르면 멈춤). `playAnchor` 의 글 폭은 `min(mqVis, mqW)` 라 놀이터가 항상 이름(보이는 칸) 오른쪽 90dp 에 놓인다.
- **시험**: `ScreenJvmTest`(짧은 이름 안 흐름 · 긴 이름 … 없이 통째 · mq 없으면 예전 … · 제목줄), `map_engine`(rw/mq), `shell_native`(mqOff 소스 점검).
- **기기 미확인**: 흐르는 속도/멈춤 느낌, 놀이터와 이름 사이 간격.

## s143 (2026-10-22) — 탑승 시트(웹 `rs-sheet`) 네이티브: 도착 2분 전 [탑승]/[환승완료] · 되돌리기 · 대기 알약 (환승 구간 수동 확정 포함)
- **무엇**: 앱 안(하단 탭 바로 위)에 웹 탑승 시트가 생겼다. 도착 2분 전에 올라오는 줄(탈것 동그라미 · "2분 안에 도착 · 12:59" · 노선 알약 · 역 이름 · [탑승]/[환승완료] · 출발 뒤 줄어드는 막대) / 누른 직후 [되돌리기] / 줄어든 "● 대기" 알약. 아래로 쓸면 알약으로, 알약을 위로 쓸면 다시 열린다. 앱에는 이 시트가 없어 [이 경로로 탑승 시작]+자동 감지뿐이었고, 환승 구간 수동 확정은 아예 없었다.
- **엔진 `ride-standby.js`**(워커 사본 동기화 `sync-module.js`, 버전 `route-v2-2026-10-22s143`): `rsLegsOf`(노선·모드가 바뀔 때마다 한 구간) · `rsXwait`(둘째 구간부터 환승 대기 `st.xw` — 앞 구간을 내렸을 때: 통과 기록 ≥ 승차 노드−1 / 시각표상 앞 구간 하차 시각 경과 / 위치가 승차 지점 150m 안에서 멈춤) · `rsXCommit`(눌러서 `passes` 에 `{idx, ms:now, src:'gps'}`). 눌렀을 때 도착이 1분 반(90초)보다 먼 것은 예약(`st.xPend`, 되돌리기 가능)으로 받고 그 시각이 되면 확정. 'close'(아래로 쓸기)는 도착 2분 안이면 알약으로 두고, 2분보다 먼 때 닫은 것은 2분 안이 되면 자동으로 다시 올라온다. `rsRsState` 가 앱이 그릴 값을 더 준다: `kick`(웹 `_rsFill` 문구: 환승 예정/2분 안에 도착/1분 안에 도착/곧 도착해요/도착했어요/타셨다면·환승하셨다면 눌러 주세요 + " · HH:MM") · `mode` · `chip`(노선 글, 버스는 "번") · `cbg/cfg`(그림 틀의 노선 점 색 + 글자색) · `bar`(출발 뒤 3분 동안 줄어드는 0~1) · `x`(환승 구간) · `late`. 오버레이의 탑승 줄도 같은 값을 쓰므로 환승 구간에서 [환승완료] 가 뜬다.
- **주의(워커 사본이 낡아 있었다)**: 이번 `sync-module` 로 워커의 ride-standby 구간이 34KB → 67KB 로 크게 바뀌었다 — 이전 워커 사본에는 s109 의 오버레이 추천·내릴 준비 줄(`rsRows`·`rsReco`)·위치 공유(`rsShare`) 등이 빠져 있었다. 이번 워커를 붙여넣으면 그것들도 함께 켜진다.
- **앱**: `OvCore.Ov` 에 `rsKick/rsMode/rsChip/rsCbg/rsCfg/rsBar/rsX/rsLate` · `OvCore.rsShown`. `RsCore`(순수 — 높이 92/54/44dp · 단추 칸 · 알약 칸 · `tap` · `swipe`) · `RsSheetView`(그리기: 새 도구 없이, 260ms 올라오는 모션, 알약 점이 숨 쉬듯, 눌림 햅틱) · `RideService.liveOv/rsListener/rsAct`(서비스가 5초 걸음마다 값을 올리고 메인 스레드로 알림, 손짓은 오버레이와 같은 `queueAct` 길) · `ShellActivity`(탭 바로 위에 `rs` 를 넣고 onResume 에서 듣기 시작, onPause 에서 끊음). 떠 있는 안내(오버레이)가 켜져 있으면 같은 줄이 거기 있으니 앱 안 시트는 그리지 않는다.
- **시험**: `ride_standby`(환승 대기 · 올라옴 · 문구 · 누름/예약/되돌리기 · 닫기/알약 · 첫 구간 값), `ShellJvmTest`(값 읽기 · 칸 · 눌림 · 쓸기), `shell_native`(소스 점검). 안드로이드 계층은 CI 에서만 컴파일된다.
- **기기 미확인(전부)**: 시트 모양/간격, 올라오는 모션, 쓸기 감도, 환승 대기가 알맞은 때 뜨는지(앞 구간 하차 판정), 눌렀을 때 ETA 가 튀지 않는지. **워커(`engine/route-v2-worker.ascii.js`)를 Cloudflare 에 다시 붙여넣어야** 시트가 뜬다.
- **남은 것**: 웹의 `_rsLateCheck`(탑승 버튼 지각 시 방금 떠난 차 자동 인정) · `_rsPressTrain`(어느 차를 탔나 시각표로 가르기) · `_rsPressVerify`(누른 자리가 승차역에서 먼지 GPS 로 확인)는 아직 옮기지 않았다 — 눌러서 통과 기록만 남긴다. 하단 탭을 위로 쓸어 시트를 여는 손짓과 경로 카드 맨 아래 [탑승/환승/도착] 칸(`routeActRow`)도 아직 없다.
## s144 (2026-10-22) — 탑승 버튼 보정 3종 엔진화: 방금 떠난 차 인정 · 어느 차를 탔나 · 승차역에서 먼 곳에서 누르면 거두기
- **무엇**: 웹 `_rsLateCheck` · `_rsPressTrain` · `_rsPressVerify` 를 `engine/ride-standby.js` 로 옮겼다(앱 코드는 안 바뀜 — 엔진이 모든 걸 정하고 앱은 이미 `act:'press'` 를 보낸다). 탑승/환승완료를 누르면 ① 시각표상 지금 분·한 분 전에 떠난 차가 있으면(승차역에서 600m 안이거나 위치를 모를 때) 도착이 멀어도 예약하지 않고 바로 확정 ② 승차 통과 시각을 누른 시각이 아니라 그 차의 출발(:30) 또는 다음 차(12분 안) 출발(:30)로 적는다 ③ 누른 순간 GPS 가 승차역에서 800m 넘게 멀면(ride-track `press` 가 'away') 확정을 되돌리고 시트 문구(`kick`)에 "승차역에서 Nm 떨어져 있어요. 도착해서 다시 눌러 주세요" 를 8초 보인다(`st.rsToast`).
- **시각표 연결**: 순수 함수라 시각표(비동기)를 못 읽는다 → `handleRideStandby(request, env)` 가 `rsPressQuery(body)` 로 물을 것을 정하고 `ntEnsure(env)` 의 `boardTable` 로 읽어 `req.pressTT = {i, nowM, depMin, late}` 로 넣어 준다(`rsAttachPressTT`). 시각표를 못 불러오거나 버스·기타면 그냥 누른 시각대로(예전 동작). 워커 라우터 줄도 `handleRideStandby(request, env)` 로 바뀌었다(수동 편집 — `sync-module` 은 모듈 본문만 바꾸므로 다음에 라우터를 만질 때 유의).
- **시험**: `ride_standby` 40개(새 5개: 질문 만들기 · 환승 즉시 확정/예약 · 600m 넘으면 인정 안 함 · 첫 구간 시각표 시각 · 800m 넘으면 거둠/지하는 그대로). 워커 사본 동기화 + 버전 `route-v2-2026-10-22s144`.
- **워커를 Cloudflare 에 다시 붙여넣어야** 적용된다(s143 과 같이 한 번에).
- **남은 것**: 하단 탭을 위로 쓸어 시트 열기 · 경로 카드 맨 아래 [탑승/환승/도착] 칸(`routeActRow`)은 아직 앱에 없다. 기기 확인은 전부 아직.
## s145 (2026-10-22) — 하단 탭 막대를 위로 쓸어 탑승 시트 열기(웹 `_rsInitSwipe`)
- **무엇**: 하단 탭 막대(`tabs`)를 위로 쓸면(세로 28dp 넘고 가로의 1.2배 넘게) 도착이 멀어도 탑승 시트를 연다(`act:'open'` → 엔진이 20초 열어 둠), 올라와 있는 시트가 있을 때 아래로 쓸면(36dp) 닫아 알약으로 줄인다(`act:'close'`). 시트가 이미 올라와 있으면 위로 쓸기는 무반응. 판단은 `RsCore.tabSwipe`(순수, JVM 시험), 연결은 `ShellActivity` 의 `tabs.setOnTouchListener`(이벤트를 먹지 않아 탭 누름은 그대로) → `RideService.rsAct`. 안내(서비스)가 돌지 않으면 아무 일도 안 한다.
- **남은 것**: 경로 카드 맨 아래 [탑승/환승/도착] 칸(`routeActRow`) — 아직 앱에 없다. 기기 확인은 전부 아직.
## s146 (2026-10-22) — 경로 카드 버튼 줄의 오른쪽 칸 [탑승 → 환승 → 도착] + 전환 연출(웹 `routeActRow`/`routeSlotBtn`)
- **무엇**: 안내 중인 경로 카드의 버튼 줄이 [세부경로][안내 종료] 두 칸에서 오른쪽에 세 번째 칸이 붙은 세 칸이 된다. 칸의 뜻(탑승/환승/도착)·누를 수 있는지(`can`)·전환 종류(밀고 들어옴 push_in / 위에서 내려옴 slide_down / 아래에서 올라옴 slide_up, 420·380ms, 곡선 [0.2,0,0,1])는 전부 엔진이 정한다 — `ride-standby.js` 의 `rsRowOut` 가 `ride-eta.js` 의 `rideRow` 로 칸을 정하고, 전환이 일어난 시각(`sq`)·바뀌기 전 칸(`o`)을 상태(`st.rowSlot`/`st.rowAnim`)에 들고 있다가 다음 전환까지 그대로 내보낸다.
- **흐름**: 엔진 `row` → `RideCore`(`rowJson`) → `HomeCore` → `r.ride.row` → `result.js` 가 3번째 단추(`rh.slot`, 색은 웹 `_ROW_COLORS`와 같음)와 전환 값 `an` 을 내보냄(cap ≥ 21 인 앱에만) → `ScreenCore` 가 단추 뒤에 `K_ROWANIM` 덮개 항목을 만들고 → `ScreenView.drawRowAnim` 이 카드색 덮개 위에 네 조각(옛 칸 · 새 칸 · 나머지 두 칸 폭 변화)을 그린다. 그리는 수식은 순수 `ActRowCore`(`ease`/`frame`/`fresh`, JVM 시험) — `sq` 가 방금(2초 안) 일 때만 그리고, 그릴 때 새 객체 없음. 눌림·행동은 아래 단추가 받는다.
- **누르면**(`ShellActivity.rideSlot`): 도착 칸 = 안내 종료, 탑승/환승 칸 = 탑승 시트와 같은 확정(`RideService.rsAct("press")`). 안내가 안 돌면 무반응.
- **cap 21**: `ShellCore.CAP` 20→21 (앱이 보내고 엔진이 새 노드를 cap 으로 거른다 — 옛 앱은 두 칸 그대로).
- **시험**: `ride_standby` 'row' 시험 · `result_engine` 칸/연출 값/옛 앱 · `ScreenJvmTest`(덮개 조각) · `ShellJvmTest`(ActRowCore) · `shell_native` 소스 검사. 워커 사본 동기화 + 버전 `route-v2-2026-10-22s146`.
- **워커를 Cloudflare 에 다시 붙여넣어야** 적용된다(s143~s146 한 번에 — `engine/route-v2-worker.ascii.js`).
- **다른 점**: 웹의 가운데 [경로 확정] 은 네이티브에서 [안내 종료] 로 되어 있다(탑승 확정은 오른쪽 칸/탑승 시트가 한다).
- **남은 것**: 기기 확인은 전부 아직(시트 모양 · 쓸기 · 칸 전환 시간/곡선). 루트의 `proguard-rules.pro` 는 YJ 가 직접 지울 것.
## s147 (2026-10-22) — 경로 카드 안내 전 버튼 줄 [세부경로 보기][경로 확정](웹 `routeActRow` / `mainConfirmRouteBtn`)
- **무엇**: 웹은 결과 카드 맨 아래에 안내 전부터 [세부경로 보기][경로 확정(파랑 #2f7cf6)]이 있다. 네이티브는 [세부경로 보기] 하나뿐이고 탑승 시작은 세부경로 시트 안에만 있었다. 이제 안내 전에도 두 칸 줄이 나오고 [경로 확정]을 누르면 시트의 [이 경로로 탑승 시작]과 같이 `startRide()`(위치 동의 · 권한 · 엔진 `/ride/start`)를 탄다. 안내 중에는 s146의 [세부경로][안내 종료][탑승/환승/도착] 그대로.
- **연결**: 엔진 `result.js` 가 cap ≥ 22 인 앱에만 `rh.confirm` 단추를 낸다(`RES_CONF_CAP`) → `HomeCore.actResult("rh.confirm")` = 경로가 있고 안내 중이 아닐 때만 `R_CONFIRM`(14) → `ShellActivity` 가 `startRide()`. `ShellCore.CAP` 21→22.
- **시험**: `result_engine`(cap 22/21 모양 · 앱 검증기) · `ShellJvmTest`(rh.confirm) · `shell_native`(소스) · cap 22 문자열. 워커 사본 `route-v2-2026-10-22s147`.
- **워커를 Cloudflare 에 다시 붙여넣어야** 적용된다(s143~s147 한 번에).
- **웹과 다른 점**: 웹은 확정 뒤 가운데 칸이 초록 "확정됨"으로 남지만 네이티브는 [안내 종료]로 바뀐다. 웹 애니메이션 점검 결과: 남았다던 `htl-gps-blink`·`htl-gps-ring`·`htlBlink`(움직이는 열차)는 이미 마커(mk) 맥박·고리로 옮겨졌거나 웹에서 `display:none` 인 죽은 코드(`htlMovingTrain`)라 이식 대상이 아니다.
- **남은 것**: 기기 확인은 전부 아직.

## s148 (2026-10-22) — 노선도 > 버스 > 주변 정류장: 위치 1초 + 정류장·도착정보를 서버가 한 번에 + 반경 300m 전부
- **요청(YJ)**: "내 위치를 1초만에 위치파악하고 바로 떠야 해 · 최신 기술 다 써서 위치 바로 탐색하고 버스 조회 · 반경 300m 의 모든 정류장이 다 나와야 해."
- **느렸던 까닭**: ① 위치를 새로 받을 때까지 "찾는 중…"(옛 위치는 안 씀) ② 엔진 왕복 3번(정류장 → 도착정보 → 그림) 사이마다 기기가 공공 API 를 따로 받음 ③ 정류장이 6곳 안팎만 나옴(한도 20 · 거리 기준이 API 가 준 값).
- **엔진(`engine/map.js`)**: 목록 조회는 0.001° 칸 중심 좌표 + 반경 450m 로 통일(칸 안에서 같은 응답 = 엣지 캐시 적중, 300m 에 칸 어긋남 여유). 거리는 언제나 진짜 좌표로 `mapHav` 재계산. 같은 id · 3m 안 같은 이름 중복 제거. 출구 ≤350m 먼저 → 정류장 ≤300m 거리순(최대 40) → 하나도 없으면 가까운 3곳. 비면 "주변에 정류장을 찾지 못했어요."
- **워커(`engine/map-worker.js` → route-v2 `handleScreenMap(request, env)`)**: `cap>=23 && f.bus.sv===1` 이고 엔진이 need 를 주면 서버가 `env.BUSAPI`(gentle-lab 서비스 바인딩)로 병렬로 받아(최대 3바퀴: 정류장 → 도착정보) 완성 화면 + `info.bres`(받은 본문) + `info.svf`(못 받은 도착정보 수)를 한 번에 돌려준다. 정류장 목록은 엣지 캐시 12시간(칸 열쇠), 한 곳 3.5초 제한 · 빨리 실패하면 한 번 더. 하나도 못 받으면 예전처럼 need 화면을 그대로 돌려줘 앱이 옛 길로 받는다(호환).
- **앱**: `ShellCore.CAP` 23. `MapCore`: 요청에 `"sv":1`, `onScreen` 이 `bres` 를 `addBusRes` 로 모음(`svServer`/`svFail`), 받을 주소 한도 64 · 정류장 40, `fillFromStash()`(8초 갱신에서 못 받은 곳만 보던 값으로 채워 한 번 더 그림 — 한 곳 때문에 전체 갱신이 막히지 않게). `ShellActivity`: 서버가 받아 주는 중이면 `busSpeculate` 를 건너뜀, 버스 요청 제한 12초, 처음 그릴 때 빈 곳이 있으면 1.5초 뒤 즉시 한 번 더, 위치 차이 기준 0.003° → 0.0005°(약 55m, 버스만)·이동 추적 0.0008°. **위치 즉시**: `seedMapLoc` 이 ① 방금(60초) 받은 위치 ② 30분 안 저장 위치(`ShellCore.lastLocFresh`) ③ 없으면 `LocFused.lastKnown`(Fused `getLastLocation`, 5분 안 · 정확도 500m 이내, 비동기)로 먼저 그리고, 새 위치가 오면 바로잡는다.
- **시험**: `map_engine`(126) · `map_server_fetch`(새로 10) · `ShellJvmTest`(sv/bres/한도/lastLocFresh) · `shell_native`(소스) · cap 23 문자열. 워커 사본 `route-v2-2026-10-22s148`.
- **워커를 Cloudflare 에 다시 붙여넣어야** 서버 한 번에 받기가 켜진다(s143~s148 한 번에; `BUSAPI` 서비스 바인딩이 route-v2 에 있어야 함 — 없으면 자동으로 옛 길). 시간 측정 · 기기 확인은 못 했다.

## s149 (2026-10-22) — ★ 승차 아키텍처 규칙: 탑승 확정 뒤 서버 요청 0 (폰 안의 승차 엔진)
- **YJ 규칙**: ① 최초 탑승 판정 때만 서버/엔진을 부른다("1분 전 출발 열차 ~ 2분 후 도착 열차" 후보와 GPS 비교). ② 탑승이 확정된 뒤에는 외부 서버 요청을 일체 하지 않는다 — 이미 받은 시간표로 앱 안의 타이머와 로직이 마커를 전진시키고, GPS 와 시간표 예상 위치의 오차(영점)도 앱 안에서 비교해 맞춘다. ③ 100만 명이 동시에 타도 서버 호출량이 최소가 되게 한다. (마커는 시간표대로 움직이고 GPS 로 영점 조절하는 규칙 자체는 기존 웹 규칙 그대로.)
- **구현**: 서버 엔진의 순수 함수를 자바로 한 줄씩 옮겼다 — `RideJs`(JS 의미 도우미: StrictMath=V8 fdlibm · for-in 순서 · toFixed) · `RideTrackJ`(ride-track) · `RideEtaJ`(ride-eta, HMM 격자) · `RideStandbyJ`(ride-standby + arrive-reco) · `RidePosFusionJ`(posfusion) · 입구 `RideLocal`(글→글; 요청/응답 모양이 서버 `/ride-standby` 와 같아 `RideCore` 는 그대로). `RideService` 5초 걸음은 `RideLocal.step` 으로 폰 안에서 계산(2.5~5초, 네트워크 0).
- **서버가 남는 곳은 둘뿐**: ⓐ 사용자가 [탑승]을 눌러 열차를 가릴 때 시각표를 읽는 한 번(`RideLocal.needsTable` → `/ride-standby`, 실패하면 누른 시각으로 로컬 확정) = '최초 탑승 판정'. ⓑ 하차 추천 문구(`/reco-text`)는 탑승 전(승차역 대기 중 또는 안내 시작 직후)에 한 번 받아 두고(`prefetchReco`), 터질 때(`fireReco`)는 받아 둔 글만 쓴다 — 시간대(아침·점심·저녁·쇼핑)·도착지가 달라졌으면 보내지 않는다. 탑승 뒤 `/ride-standby`·`/reco-text` 호출은 0.
- **시험**: `test/ride_local.test.js` + `test/java/RideLocalJvmTest.java` — 서버 JS 가 낸 실제 답을 녹화해(ride_eta · ride_standby · ride_track · posfusion 시험이 부르는 11,871건) 자바 답과 숫자 끝자리(8ulp)까지 비교: 전부 같음. CI 에는 작은 대표본 `test/fixtures/ride_corpus.jsonl`(42건)이 들어 있다. 전체 녹화본(54MB)은 올리지 않았다(`hook.js` 로 다시 만들 수 있음: 기존 JS 시험에 `node -r hook.js` 로 모듈 내보내기를 감싸 호출을 기록). 합격 기준(역 도착 시각 3초 이내)보다 훨씬 엄격하다.
- **알아 둘 것**: 서버 `ride-*.js` 를 고치면 자바 포팅도 같이 고쳐야 한다(시험이 어긋남을 잡는다 — 녹화본을 다시 뜨면 된다). `pf.live`(위치 판단기 보정)는 이제 폰 안에서 돈다(서버 호출 없음). 기기에서의 시간·배터리 측정은 못 했다.

## s150 (2026-10-22) — 홈·시간표·버스 7건 보정 (YJ 스크린샷 7장)
- **요청(YJ)**: ① AI 승무원 브리핑이 너무 늦게 뜬다 ② 내 위치 1초 안에 잡고 바로 ③ 버스 정류장·도착정보 1초 ④ [경로 탐색] 단추가 누르지 않아도 계속 돈다 ⑤ 혼잡도 장면 왼쪽 위 오전/오후 알약이 구름과 섞인다 ⑥ 시간표 머리 애니메이션이 스크롤을 안 따라온다 ⑦ 시간표를 열면 지금 시각 다음 열차 줄로 내려가 보여라.
- **④ 스피너**: 원인 = 엔진이 도착지가 비었을 때 단추를 `dim`(흐림)으로 내고, 앱이 `dim` 을 곧 '도는 중'으로 그렸다. 이제 `inbar.spin`(새 필드)이 따로다 — 엔진: 위치 단추는 `f.gps`(감지 중), 경로 단추는 `f.rs`(경로 찾는 중). 앱: `HomeCore.routing`(경로 요청이 나간 동안 true → 요청 `f.rs`) · 못 받으면 `rloadHide()` 가 끄고 다시 그린다. 옛 엔진(spin 없음)은 위치 단추만 흐릴 때 돌던 옛 동작 그대로(`ScreenCore` 기본값).
- **⑤ 알약**: `ScreenView.drawScene` 의 `.cs-tag` 알약을 거의 불투명(0xF2)+밝은 테두리로 — 구름과 안 섞인다.
- **⑥ 시간표 머리**: 시간표 제목줄은 본문 안에 있어 글은 스크롤되는데 놀이터(`PlayView`)는 고정 위치였다. `ScreenView.setScrollHook` + `playAnchor()[7]`(본문 칸 표시) → `ShellActivity.playScroll()` 이 스크롤 양만큼 `PlayView.setTranslationY`.
- **⑦ 다음 열차로 내려가기**: 엔진 `map.js` 가 다음 열차가 든 줄(box)에 `fc`(열쇠 = 노선|요일|방향)를 붙이고, `ScreenView.applyFocus()` 가 그 열쇠가 새로 보일 때 한 번 그 줄(위 56dp 여유)로 스크롤한다. 같은 열쇠는 다시 안 끌어서 보던 자리를 지킨다.
- **① ② 위치·브리핑**: 브리핑이 늦던 까닭 = 홈 카드(`/screen/hcards`)가 위치(`hc.fix`)가 없으면 "분석해드릴게요" 자리표시를 내고, 위치는 권한+`getLastKnownLocation` 이 있을 때만 채웠다. 이제 `quietFix()`: 0초에 저장 위치(6시간 안)로 채움 → Play 서비스 `getLastLocation`(0.1초) → 새 위치(`fastMs` 1초)로 바로잡음. `hcFixFrom()` 은 처음 채울 때·300m 넘게 움직였을 때만 홈을 다시 그린다. `locateNow(…, lkMs, cb)` 새 인자: 기기가 방금 알던 위치를 먼저 알리고 새 위치가 오면 바로잡는다(위치 감지 · 앱 켤 때 · 홈). 홈 카드는 지난 카드가 있으면 그것을 0초에 먼저 그리고 새 카드는 뒤에서(SWR) — 홈 화면이 카드 응답을 기다리지 않는다.
- **③ 버스**: 엔진이 `a0` 하나만 보고 '대기'를 정해 나머지 정류장이 "도착정보 없음"으로 보이다 채워졌다. 이제 정류장마다 `res['a'+i]` 가 없으면 "불러오는 중", 못 받은 정류장만 `need`. 왕복 수를 줄이는 근본 해결은 s148 의 서버 한 번에 받기(워커 재붙여넣기 필요).
- **시험**: `home_engine`(75: spin/dim/rs) · `map_engine`(129: fc · 정류장별 대기) · 앱 검증기 통과. 안드로이드 계층은 CI 컴파일. 워커 사본 `route-v2-2026-10-22s150`.
- **워커를 Cloudflare 에 다시 붙여넣어야** 스피너·시간표 내려가기·정류장별 대기가 적용된다(s143~s150 한 번에).
- **남은 것**: 기기 시간 측정(위치 1초 · 브리핑 · 버스 1초)은 아직 못 했다 — 기기에서 확인해야 한다.

## s151 (2026-10-22) — 탭 이동 부드럽게 · 버스 탭 복귀는 조용히 · 새 버스 줄 스프링
- **요청(YJ, 실기기 시험)**: 탭 이동 반응이 느리다(아이폰처럼 부드럽게). 버스 정류장에 새 버스 번호가 나오면 아래로 스프링처럼 보여라. 위치가 같으면 다른 탭에 갔다 버스 탭에 돌아와도 새로고침하지 말고 기억해 둔 정보를 지난 시간만큼 줄여 보이고, 도착시간만 다시 받아 조용히 바꿔라.
- **탭 이동**: `showTab` 이 매번 하단 탭 막대를 서버에 다시 물었다 → `loadTabs` 는 10분 안에 받은 화면이면 요청 생략(`tabsAt`). `tabSettle()`: 새 화면이 8dp 떠오르며 투명도 0.7→1(0.18초, 내용은 캐시가 이미 올라가 있다). 안 한 것: 레이아웃을 백그라운드에서 미리 계산 — `ScreenCore.layout` 이 `Screen`(공유 Node)을 고쳐 쓰므로 스레드 안전하지 않다(하려면 Screen 복제본이 필요).
- **버스 탭 복귀**: `loadSlotX` 가 `S_MAPB` 에서 캐시를 먼저 올린 경우 `busReturnQuiet()` — 같은 위치(정류장 목록 그대로 · 기억해 둔 도착정보 주소 있음)면 `busRefresh()` 의 빠른 길(엔진 왕복 없이 도착정보만 병렬로 받아 한 번에 그림)만 하고, 위치가 90m 넘게 바뀌었을 때만 예전처럼 전체를 다시 받는다. 캐시 화면의 초는 받은 뒤 흐른 만큼 이미 줄어 있고(`setSourceAge`), 새 값은 45초 안이면 같은 차로 이어 붙어 숫자가 튀지 않는다.
- **새 버스 줄 스프링**: `drawBcard` 의 노선 줄 등장을 감쇠 스프링으로(0.52초 · 16dp 위에서 내려와 약 15% 지나쳤다 되돌아옴, 투명도는 앞 1/3 에서 완성). 카드 높이가 늘어나는 것 자체는 즉시 — 카드 아래 칸까지 함께 미끄러지게 하려면 배치 애니메이션이 필요하다(남은 것).
- **기기 확인 전부 아직**: 탭 전환 체감 · 스프링 모양 · 버스 복귀 시 깜빡임 없음.
## s152 (2026-10-22) — 버스 복귀 때 줄 사라짐 · 맛집 로딩 · 역 시트 · 전환 부드럽게
- **요청(YJ, 실기기 스크린샷)**: 도착역 맛집이 너무 늦다 / 버스 탭을 다녀오면 정류장 줄이 "도착정보 없음"으로 사라진다 / 노선도 역을 누르면 빈 시트가 올라와 뒤늦게 채워진다 — 올라오면서 채워지고, 위로 한 번 쓸면 시간표, 시간표를 아래로 쓸면 닫혀야 한다 / 전환이 너무 빠르다(부드럽게).
- **버스 줄 사라짐**: 8초 갱신이 도착정보를 병렬로 받는데 한 정류장 응답이 잠깐 비어(공공 API 일시 빈 응답 · 연달아 부른 제한) 오면 엔진이 "도착정보 없음"을 그렸다. `MapCore.addBusRes` — 새 응답에 도착 값(`arrtime`·`traTime`·`predictTime` 등)이 없고 45초 안에 받은 값이 있으면 보던 값을 둔다(`arrKeyAt`). 45초가 넘으면 그대로 "없음". 한계: 지킨 줄의 초는 최대 45초 낡을 수 있다(정류장별 나이를 따로 셀 수 없다 — 엔진이 줄 나이를 받게 하면 정확해진다).
- **맛집**: ① 중심(`food.ctr`)을 이미 알면 엔진 첫 왕복과 원자료 받기를 동시에 보낸다 ② 서버 가게(8초 제한)가 먼저 오면 그것만으로 한 번 그리고, 느린 공공데이터 3쪽이 오면 합쳐 다시 그린다(`fetchFoodData`/`foodStage`, 단계 번호 `foodStageSeq` 로 늦은 답이 새 답을 덮지 않게). 처음 쓰는 도착지(중심을 모를 때)는 여전히 엔진 첫 답이 먼저다.
- **역 시트**: 요청 본문을 열쇠로 `stnCache`(메모리 40개)에 두고, 본 역은 시트를 보이기 전에 `setScreen` 으로 채운 채 올린다. 처음 보는 역은 시트를 투명하게 두고 내용이 오는 대로(최대 450ms) 올린다. 한 번 쓸기 28dp(위=시간표 · 아래=닫기), 시간표가 맨 위일 때 아래로 36dp 쓸면 닫힘. 시간표로 커질 때 창 높이를 300ms 로 키운다(ValueAnimator).
- **전환**: 시트 340ms · 탭 정착 300ms · fadeIn 240ms, 곡선은 `PathInterpolator(0.32,0.72,0,1)`(아이폰 시트 곡선).
- **기기 확인 전부 아직**: 맛집 첫 화면 체감 · 역 시트 채워서 올라오기 · 시간표 자라기/쓸어 닫기 · 버스 복귀 시 줄 유지.

## s153 (2026-10-22) — 세부경로 시트를 웹과 똑같이 (모양 · 움직임 · 확정 뒤 동작)
- **요청(YJ, 스크린샷 2장)**: "경로탐색화면 세부경로 웹이랑 똑같이 맞춰. 애니메이션까지 똑같이. 이에 따른 오버레이 기능도 웹이랑 똑같이." 스크린샷의 문제 = 뱃지 글이 안 보임 · 아래 단추가 오른쪽으로 넘침.
- **원인 둘**: ① `ScreenView.drawTdrow` 가 뱃지 글 색을 정한 *다음* `ellipsizeTd`(Paint 를 색 0 으로 되돌림)를 불러 글이 투명했다 → 먼저 줄이고 색을 정한다. ② 엔진 pad 를 [위, 왼, 오른, 아래]로 착각해 `[10,0,0,14]` 를 줬는데 앱은 [왼, 위, 오른, 아래] → 왼 10 · 오른 0 으로 넘쳤다 → `[14,10,14,…]`.
- **웹 구조 그대로(CAP 24)**: 엔진 `result.js` `RES_SHD_CAP=24` — 머리 `shd`(손잡이 40x5 · 제목 15px 800 · 28 동그란 ×, 앱 `K_SHD=48`) / 본문 tdrow / 아래 `foot`: 파랑 `✅ 이 경로로 확정하기`(#2f7cf6, h48) → 줄 → `🗺️ 카카오맵 길안내`(#fee500) · `🗺️ 네이버지도`(#03c75a). 화면 속성 `bg:'card'` · `fl:false`(아래 줄 맨 위 선 없음 — 선은 단추 아래 `divider`). 옛 앱(cap<24)은 예전 모양 그대로(pad 만 고침). `info.opt` = 웹 optName(최단시간·최소환승·지하철·버스·장거리).
- **구간 펼침(웹 _toggleDetailSec)**: 정거장 목록을 처음부터 보내고(`row.i`=구간 번호) 앱이 서버 없이 바로 펼친다. `ScreenView.toggleTd` → `openKey="td:,1,3,"` → `ScreenCore.layout` 이 그 줄만 정거장 높이를 더함. ▾ 는 0.2초 동안 180° 돈다(`cv.rotate`). 펼친 번호는 `onSet` → `HomeCore.actDetail` 로만 적는다(다시 그리지 않음). 줄 아래 선은 웹처럼 펼쳐도 그대로, 눌림 배경은 card2.
- **시트 틀(웹 transitDetailModal)**: `ShellActivity.openDetailSheet` — 화면 전체 0.82 어둡게, 시트는 탭바 위에 떠서(높이 = 탭바 위 – 상태줄 – 10dp) 위쪽 모서리 20 · 너비 최대 520 · 어두운 바깥 누르면 닫힘 · 머리에서 아래로 120dp 넘게 끌면 .25초 ease 로 내려가 닫히고 못 넘기면 .25초로 되돌아옴 · 처음엔 '경로를 불러오는 중...' 글 · 본 경로는 `detCache`(12개)로 채운 채 올라옴.
- **확정(웹 confirmSelectedRoute + _pipArmNow)**: `startRide` 성공 시 토스트 `○○ 경로로 확정했어요`(`HomeCore.optName`), 시트가 열려 있으면 다시 받아 단추가 초록 `✅ ○○ 경로로 확정됨`(엔진, 다시 눌러도 `rd.done` = 아무 일 없음)이 되고 0.6초 뒤 닫힘. 오버레이: `ovlHintOnce()` — 오버레이 지원 + 권한 없음 + 설정 켜짐 + 아직 안 알림이면 한 번만 `설정 > '다른 앱 위에 표시'를 켜세요`(`K_OVLHINT`). 그 밖의 오버레이(떠 있는 안내 자체)는 이전 세션들에서 이미 엔진이 계산하고 앱이 그린다.
- **시험**: `result_engine` 77(shd · 펼침 번호 · 확정/초록 · 옛 앱 pad) · `ScreenJvmTest`(shd 높이 · × 자리 · 앱이 펼치면 높이 +정거장 · fl/bg) · `shell_native` 31(s153 구조) · map 129 · home 75 · food 157 · screen_cache 23. 안드로이드 계층은 CI 컴파일.
- **워커**: `route-v2-2026-10-22s153` — **Cloudflare 에 `route-v2-worker.ascii.js` 를 다시 붙여넣어야** 새 시트 모양이 나온다(안 붙이면 cap 24 앱이 받은 옛 화면을 그대로 그려 — 머리 `bar` 모양 + 올바른 pad).
- **한계(정직)**: 실기기 미확인(시트 위치 계산 = `tabs.getLocationOnScreen`, 끌어 닫기 감도, ▾ 회전). 웹의 확정 단추는 누르는 즉시 초록이 되지만 앱은 `/ride/start` 가 성공한 뒤에 초록이 된다(실패하면 안 바뀌는 게 맞다). 웹의 '지금 여기' 깜박임은 이미 s135 에서 그렸다.

## s154 (2026-10-22) — 역 시트: 손가락을 따라 시간표가 자라 오르고 · 아래로 끌면 시트가 따라 내려감(웹 `_nmDragDismiss` / `nmTtOpen(drag)`)
- **점검 결과(남은 웹 기능)**: 웹 애니메이션 `htlWaitPulse`(마커 `pu:'w'`) · `pv-flow`(`drawGlow`) · `rsPulse`(`RsSheetView` pulse) · `tdNowPulse` · `rtlRoll` · `kbusSlideDown` 은 앱에 이미 있다. `delayNoticeBadge`/`delayFlash`/`delayFadeIn` · `transferCarPopup` · `board-banner` · `train-pin.boarding`/`pin-pulse`(`metroWrap` 은 `display:none`) 는 웹에서도 채우는 코드가 없는 죽은 요소다 — 이식 대상 아님. 즐겨찾기 새 등록 폼 · 포인트 · 설정 하위 화면 6개 · 가운데 안내 카드 5종은 이미 이식돼 있다. 시트(`sheet`/`wsheet`/`lfsheet`/`favSheet`)도 대응이 있다.
- **남아 있던 진짜 차이 하나**: 웹은 역 팝업을 위로 끌면 시간표가 *손가락을 따라* 올라오고(놓으면 이어서 올라가거나 되돌아감), 아래로 끌면 시트가 따라 내려갔다 놓으면 닫힘/제자리인데, 앱은 28dp 를 넘는 순간 한 번에 바뀌었다(s140 에 적어 둔 "따라오는 모양은 없음").
- **앱(`ShellActivity.stnSheetBox`)**: 세로로 10dp 넘게 끌려(세로 ≥ 가로×1.2) 끌기가 확정되면 그때부터 가로채고(그 전엔 단추·알약 누르기 그대로) `VelocityTracker` 로 속도를 잰다.
  - **위로(역 시트)**: 창 높이를 `276dp → 화면 62%` 사이에서 손가락 거리만큼 키운다(2px 이상 변할 때만). 놓을 때 28dp 이상 올렸거나 위 속도 700dp/s 이상이면 *지금 높이에서* 이어서 시간표(`openTimetable(curH, …)` — 남은 거리에 비례해 .12~.3초, 곡선 0.32,0.72,0,1), 아니면 .18초 만에 제자리(`animSheetH`).
  - **아래로(역 시트 · 시간표 맨 위)**: 창(decor)을 손가락만큼 `translationY` 로 내린다. 놓을 때 역 시트 40dp · 시간표 56dp 이상이거나 아래 속도 600dp/s 이상이면 웹 `_NM_SHEET_OUT`(0.4,0,0.2,1, 약 .16~.24초)로 끝까지 내려가 `closeSheet()`, 아니면 .18초(0,0,.58,1)로 제자리. 시간표는 스크롤이 맨 위(`top0`)일 때만(스크롤 중이면 목록이 먼저).
  - 애니메이션 중(`busy`)엔 다른 끌기를 막고, 창이 바뀌었거나 닫히면 조용히 멈춘다. 새 객체는 끌기 시작/끝에만(움직이는 동안은 없음), 엔진·워커 변경 없음.
- **시험**: `shell_native` 31(s140/s152 구조 시험을 새 규칙으로 갱신) · 나머지 JS/JVM 시험 그대로 통과. 안드로이드 계층은 CI 컴파일.
- **한계(정직)**: 기기 미확인(끌기 감도 · 창 높이 키울 때 `ScreenView` 재배치 비용 · 아래로 끌 때 decor 이동이 창 경계에서 잘리는 모양). 웹처럼 뒤의 노선도가 시트 끝을 따라 같이 늘어나지는 않는다(앱은 시트가 지도 위에 뜬다). 시간표가 *내려가며* 역 팝업이 되돌아오는 웹 동작(`backOK`)은 아직 없다 — 시간표를 아래로 끌면 닫힌다.

## s155 (2026-10-22) — 시간표를 내리면 역 팝업이 되돌아옴 · 지도는 시트가 덮은 만큼을 빼고 역을 맞춤
- **요청(YJ)**: s154 에 적은 한계 둘 — "시트 끌 때 뒤의 노선도가 시트 끝을 따라 늘어나는 동작", "시간표를 내릴 때 역 팝업이 되돌아오는 동작" 을 웹과 같게. 기술 스택은 순수 Java + 뒤 스레드 + FusedLocationProvider + SWR 로 유지(코루틴 · Paging 3 는 올리지 않는다 — YJ 확인).
- **되돌아오기(웹 `nmTtOpen` 의 `backOK`)**: `ShellActivity.backToStation` — 시간표를 56dp 넘게(또는 아래 속도 600dp/s 이상) 놓으면 닫지 않고, 시간표가 팝업 자리까지 .2초(0.4,0,0.2,1) 내려가며 옅어진다 → 그 자리에서 창을 팝업 높이(276dp)로 줄여 본 역 화면(`stnCache`, 서버 요청 없음)을 채우고 .16초 만에 또렷해진다(`sheetName` 도 역으로). 늦게 오는 시간표 답이 덮지 않게 `map.ttSeq++`. 캐시가 없으면 팝업을 새로 연다. 역 팝업이 이미 보이면 아래로 끌기는 예전처럼 닫기.
- **지도가 시트 끝을 따라가기**: 웹은 지도 사각형을 시트 위쪽 끝까지로 줄여(`_nmDesired`) 시트가 내려갈수록 지도가 보이는 영역이 늘어난다. 앱은 지도를 크게 둔 채 시트가 그 위에 뜨므로 시트가 내려가면 지도가 그대로 드러난다(보이는 모양 같음). 다른 점은 *역이 어디에 오느냐*였다 → `MetroMapView.setCover(px)`(시트가 덮은 높이): `ensureVisible` 이 덮인 아래쪽을 안 보이는 자리로 치고, 가운데 맞추기도 덮이지 않은 영역의 가운데로. 열 때(276dp) · 시간표로 커질 때(62%) · 되돌아올 때 값을 바꾸고 닫으면 0.
- **시험**: `shell_native` 32(s155 구조 시험 + closeSheet 문구 갱신). 안드로이드 계층은 CI 컴파일.
- **한계(정직)**: 기기 미확인. 웹은 되돌아올 때 팝업이 위에서 내려오며 블러가 풀리지만 앱은 옅어졌다 또렷해지는 교차(.2초 + .16초)다. 끌어 올리는 *동안* 지도를 다시 맞추지는 않는다(놓은 뒤 시간표로 커질 때 한 번 맞춘다).

## s156 (2026-10-22) — 실기기 3건: 시트 아무 데나 끌기 · 지하철→버스 탭 · 버스 간헐 로딩 (YJ 스크린샷 8장)
- **3. 시트를 아무 데나 잡고 끌기가 안 됨 — 원인**: `ScreenView.onTouchEvent` 가 `ACTION_DOWN` 마다 `getParent().requestDisallowInterceptTouchEvent(true)` 를 불러, 부모 박스의 `onInterceptTouchEvent` 가 그 뒤 움직임에 **아예 불리지 않았다**. 그래서 s140/s153/s154 의 끌기는 ScreenView 가 아닌 손잡이 둘레 뷰(`grab`)에서만 먹었다(시험은 소스 글자만 봐서 못 잡았다). 고침: `ScreenView.setParentIntercept(true)` 면 막지 않는다 — 역 시트(시간표 포함)와 세부경로 시트의 화면 뷰에 켠다. 세부경로 시트는 머리뿐 아니라 **목록이 맨 위면 어디를 잡아도** 아래로 끌면 따라 내려가 닫힌다(세로가 가로의 1.2배 · slop 넘을 때만 가로채, 누르기 · 가로 칩 밀기는 그대로).
- **2. 지하철 → 버스 탭이 늦거나 안 됨 — 원인**: 버스 본문 캐시는 8초(`BUS_FRESH_MS`)만 보여 준다. 지하철을 8초 넘게 보다가 버스를 누르면 캐시가 없어, 막대는 바뀌어도 본문은 **노선도 뷰가 그대로 덮인 채** 위치 → 정류장 → 도착정보 왕복(여러 번)을 기다렸다. 고침: ① SWR — 버스 캐시 화면은 90초(`BUS_STALE_MS`)까지 먼저 보이고(받은 뒤 흐른 초만큼 줄인 채) 뒤에서 새로 받는다 ② 그보다 오래됐거나 처음이면 눌린 즉시 뼈대(`showSkeleton`)를 올리고 노선도 뷰(`syncMapView`)를 내린다(`MapCore.cat` 가 모드를 바꿀 때 `view` 도 비움). 본 적 있는 화면은 예전처럼 즉시.
- **1. 버스 간헐 로딩(도착정보 없음 · 노선 상세 비어 있음)**: ① 노선 상세(`brRound`)는 처음 한 번 못 받으면 토스트만 띄우고 **빈 시트로 끝났다** → 0.4 · 1.2 · 2.5초 뒤 조용히 세 번까지 다시(`brRetryN`), 그래도 안 되면 알림. ② 정류장 도착정보 주소 중 응답이 빈 곳이 있으면(`busBadFetch`) 서버가 못 받았다는 신호(`svFail`)와 함께 1.5 · 3 · 4.5초 뒤 그 곳만 다시(`busRetryN`, 사람이 탭 · 보기를 바꾸면 0 부터). 근본 원인(공공 API 일시 빈 응답 · 연달아 부른 제한)은 서버 쪽이라 완전히 없앨 수는 없다.
- **시험**: `shell_native` 33(s156 구조 시험 + 기존 둘 갱신) · 나머지 그대로. 안드로이드 계층은 CI 컴파일.
- **한계(정직)**: 기기 미확인. 간헐 로딩은 재시도로 줄일 뿐 재현 로그가 없어 원인 하나를 확정하지 못했다 — 또 나면 설정 > 오류 로그와 시각을 알려 주면 좋다. 시트 끌기는 이제 ScreenView 위에서도 먹지만 감도(10dp) 는 기기에서 봐야 한다.

## s157 (2026-10-22) — 경로 카드 타임라인 · 시간표 내리기 · 정류장 병렬 (YJ 스크린샷 3장 · 엔진 `route-v2-2026-10-22s157`)
- **경로 결과 카드에 '전체 경로 + 내 위치 점'(웹 `#transitHtlTrack`)이 안 나옴 — 원인**: 엔진(`engine/result.js`)은 타임라인 `trk` 노드를 카드(panel) 안에 담아 내려 주는데, 네이티브 배치(`ScreenCore.stack`)에는 `trk` 가 **머리(head) 영역에만** 있어 카드 안에서는 **노드가 통째로 사라졌다**(165개 실제 경로 모두 엔진은 `trk` 를 낸다 — 앱이 안 그렸다). 고침: `stack` 에 `trk` 추가(칸 치수는 머리와 같다). 칸 줄은 카드 틀 안에서 **가로로 민다**: `Item.band/cl/cr/cr2/bmk`, `Layout.bandTop/bandBot/bandL/bandView/bandR/bandMax()/bandSig/mkBody`. `ScreenView`: 손가락이 줄 위에서 가로로 끌면 `mode 8`(`bandX`, 관성 `flingBand`), 칸은 틀로 자르고 `translate(-bandX)`, 마커(`drawMk`)도 같이 민다. 새 경로(`bandSig` 바뀜)이면 내 위치 점이 가운데 오게.
- **내 위치 점(승차 전)**: 예전엔 탑승 추적(`lv`)이 있어야만 점이 나왔다. 이제 `rhead.js rheadTrkMeCell` — 출발이 '내 위치'면 처음 칸, 아니면 기기 위치 600m 안 가장 가까운 역·정류장 칸(`mk.sn=1` 곧바로). 탑승 추적이 있으면 그쪽이 우선. `result.js resTrkFacts` 가 `me`·`ra`(출발 이름)를 넘긴다. 시험: JVM `본문 타임라인` 4건 · `result_engine` ⑤-b 5건.
- **시간표를 아래로 내릴 때**: 팝업 높이까지 내려오면 `stationNow()` 가 **그 자리에서** 역 팝업(캐시)을 다시 만들고(창 높이 → 팝업, 덜 내린 만큼 `translationY` 로 손가락 밑 위쪽 가장자리 유지, 0.35→1 페이드 0.14초) 손가락을 이어 따라간다(더 내리면 닫힘). 캐시가 없으면 놓을 때 예전처럼 `backToStation`.
- **정류장 도착정보 병렬·먼저 온 곳부터**: 받기는 원래 정류장마다 스레드로 병렬이었지만 **전부 온 뒤에야** 그렸다. 이제 하나 올 때마다 `busPaint`(엔진에 다시 그리게 — 못 받은 카드는 엔진이 '불러오는 중…'으로 그린다; 겹치는 요청은 하나로 합침)로 그 카드만 채운다. 단 캐시 화면(SWR)이 떠 있거나 8초 갱신 중이면 부분 그림 없음(옛 값을 섞지 않는다). 공공 API 일시 빈 응답은 0.3초 뒤 한 번 더(최대 3번).
- **탭 전환**: 웹은 탭을 곧바로 바꾼다(애니메이션 없음) — 이전 요청(아이폰처럼 부드럽게)과 절충해 `tabSettle` 을 0.18초 · 4dp · 투명도 0.85→1 로 줄였다.
- 시험: `screen_native`(JVM 본문 타임라인) · `result_engine` 82 · `shell_native` 34 · `rhead_engine` 142(워커 내장 일치). **엔진이 바뀌었다 — 워커 `route-v2-2026-10-22s157` 을 Cloudflare route-v2 에 다시 붙여 넣어야 '내 위치 점'이 나온다**(타임라인 자체의 가로 밀림은 앱만 업데이트하면 된다).
- **한계(정직)**: 기기 미확인(안드로이드 계층은 CI 컴파일). 출발이 내 위치가 아니고 근처 역도 없으면 점이 없다(웹이 GPS 로 구간 사이 보간을 하는 것까지는 안 옮김). 마커 위치는 승차 전이라 첫 칸/가까운 칸에 고정.

## s158 (2026-10-22) — 키보드 · 칩 전환 · 버스탭 스프링 (YJ 스크린샷 3장 · 엔진 변경 없음)
- **키보드가 올라오면 화면이 눌림 → 화면은 그대로, 키보드만 위로**: 원인은 `AndroidManifest` 의 `adjustResize`(창 높이를 줄여 안의 화면이 찌그러짐). `adjustPan` 으로 바꿨다 — 입력칸이 키보드에 가릴 때만 창이 밀리고, 위쪽 입력칸(도착지 검색 등)은 전혀 안 밀린다. 단 **채팅(밑에 붙은 입력줄)** 은 입력줄이 키보드 위에 붙어야 하므로 `ShellActivity.applyIme()` 가 그때만 `ADJUST_RESIZE`(탭 열 때 · 입력칸에 포커스 갈 때 정한다). 글쓰기 시트(Dialog)는 예전대로 resize.
- **최단시간 · 최소환승 · 지하철 · 버스 칩 렉**: 원인은 칩을 누를 때마다 `loadHome` 이 서버에 홈 화면(8초)·결과 화면을 새로 묻고 **전부 올 때까지 기다린** 것(웹은 이미 받은 `_allRouteResults` 로 즉시). 고침: ① `HomeCore.dataRev`(경로 자료·공지·탑승 추적이 바뀔 때만 오른다 — 칩만 바꾸면 그대로) 로 결과 캐시 열쇠 `dataRev:탭:테마` ② `resCache`(LRU 16 · 2분) ③ 경로 결과가 나오면 **다른 탭(최소환승 · 지하철 · 버스) 결과를 뒤에서 미리 받는다**(`resultRequestTab`, 탑승 중엔 안 함) ④ 칩만 바꾼 경우(`homeChip`) 홈 화면 응답은 `homeCache`(요청이 같으면)에서 — 서버 통신 0. 홈 카드(AI 승무원 등)는 예전처럼 지난 것을 먼저 그리고 뒤에서 갱신.
- **버스탭: 뼈대 → 정류장 1번부터 차례로 스프링**: `ScreenView.markBcards` — 이번에 처음 나온 정류장 카드는 `90ms` 간격(최대 8장)으로 시작, 각각 위에서 18dp 에서 감쇠 스프링(`spring(f)`, 0.56초 · 살짝 지나쳤다 되돌아옴)으로 내려앉는다. 카드 속 노선 줄은 그 카드가 자리잡은 뒤(+140ms) 55ms 씩. 도착정보가 하나씩 채워져 화면이 다시 와도 `cardLn`/`rowLn` 으로 진행 중인 움직임을 이어 간다(멈추거나 튀지 않는다). 뼈대는 예전처럼 빈 칸이면 바로 깔린다.
- **버스탭 첫 진입이 오래 뼈대로 남던 것**: 위치를 잡는 순간(`saveLoc`) `warmBus` 가 뒤에서 '주변 정류장' 화면을 미리 받아 둔다(`/screen/map`, 같은 요청 본문일 때만 45초 안에 한 번 씀) — 탭에 들어가면 서버를 기다리지 않고 곧바로 정류장이 내려앉는다.
- 시험: `shell_native` 35(s158 정적 5건 추가) · 나머지 그대로. **기기 미확인**(안드로이드 계층은 CI 컴파일).
- **한계(정직)**: adjustPan 은 입력칸이 키보드에 가리면 창 전체가 올라간다(아래쪽 입력칸이 있는 다른 화면이 생기면 그 화면도 `applyIme` 에 넣을 것). 칩 미리 받기는 경로마다 서버 호출 4번이 더 든다(탑승 중·이미 받은 것은 건너뜀). `warmBus` 는 요청 본문이 한 글자라도 다르면 못 쓴다(그땐 예전처럼 기다림).

## s159 (2026-10-23) — 버스 정보 몰래 갱신 · 지도 크기 · 이름 한 줄 · 칩 (YJ 스크린샷 1장 · 엔진 `route-v2-2026-10-23s159`)
- **버스 정보가 사라지던 원인**: 위치가 55m 이상 움직이면 `busRes` 를 비우고 정류장 · 도착을 다시 받아 "불러오는 중" 자리표시가 비쳤다. → `ShellActivity.busMove`: 화면은 그대로 두고 뒤 스레드(버려질 MapCore)가 정류장+도착을 모두 받은 뒤 한 번에 바꿔 끼운다(깜박임 없음). 정류장이 없거나 버스탭이 아니면 예전 경로(`loadMapBody`). 15초 안에 다시 오면 건너뛴다.
- **1분 폴링**: `BUS_POLL_MS = 60000L` (초 단위 카운트다운은 앱이 그대로 센다). `MapCore.stopSig()` 로 정류장 구성이 달라졌는지 본다.
- **지도 크기**: 엔진 `mapBusTmap` 에 `hv:24, hmin:137, hmax:231` (웹 `#mapBusMapWrap` 24vh · 137~231). `ScreenCore` tmap 이 `winH`(ScreenView 가 `getRootView().getHeight()/dpr` 로 알림) 로 높이를 정한다. **워커 재붙여넣기 필요**.
- **이름 한 줄**: 타임라인(trk) 이름은 `ellipsize` 한 줄(웹 nowrap · …), 칸 아래 정렬(웹 row1 `align-items:flex-end`).
- **경로 방식 칩**: `ScreenView.pickRtab` — 누르는 즉시 칩 색을 바꾸고(웹 `transition:all .15s` 의 체감), 화면은 캐시 · 선요청으로 바뀐다. `loadHome` 은 다른 탭 본문을 뒤 스레드에서 미리 만든다.
- 테스트: `shell_native` (s159 정적), `screen_native` (tmap hv · 한 줄 이름). 기기 실측은 못 했다.
- **칩 0.15초 전환(후속)**: `ScreenView.rtColor` — 경로 방식 칩의 바탕 · 테두리 · 글 색이 0.15초 동안(ease-out) 옛 색에서 새 색으로 섞인다(웹 `#routeOptionTabs button{transition:all .15s}`). 테두리는 웹과 같이 1.5. 그리는 동안만 화면 박자(`rtAnim`).

## s160 (2026-10-23) — 버스 도착정보 "없음" 굳음 · 탭 첫 화면 속도 (YJ 스크린샷 2장 · 엔진 `route-v2-2026-10-23s160`)
- **원인**: 서버(`mapSvResolve`)가 도착정보를 못 받으면 빈 글을 res 에 넣어 엔진이 "도착정보 없음"으로 그렸고, 기기의 직접 받기(옛 길 · /tago 프록시)는 need 가 없어 열리지 않았다. 서버가 막히면 전 정류장이 영영 "없음".
- **서버**: 도착정보 바퀴(`arrWave`)는 `svb`(기기가 정한 ms; 기본 2200, 300~3500) 안에 온 것만 res/bres 에 싣고, 못 받았거나 늦은 곳은 **비워 둔다** → 엔진이 다시 need 로 알리고 기기가 직접 받는다(그 곳 카드는 "불러오는 중"). 도착정보 바퀴는 한 번만.
- **앱**: 요청에 `svb` — 처음 그리기 300ms(서버 최소 대기 — 정류장·칩·지도가 바로 그려지고 도착정보는 이어 채운다) · 조용한 갱신/`busMove` 2500ms. (YJ 원칙: 앱은 그림만 · 계산·판단은 서버 — 앱에 도착정보 유효성 판단을 더 넣지 않는다. 기존 `KEEP_OLD_MS` 45초는 그대로.)
- 테스트: `map_server_fetch`(⑤ 일부 실패 → need · ⑤-b 느린 한 곳), `shell_native` s160. **워커 재붙여넣기 필요**. 기기 실측은 못 했다.
- **s161 되돌림**: 버스 뼈대 머리에 앱이 칩 줄 JSON 을 직접 만들어 까는 것(`busToggleJson`)과 `busMove` 의 도착정보 유효성 판단을 뺐다 — 앱이 UI 정의·판단을 하면 엔진과 어긋난다(YJ). 뼈대 칩 줄이 필요하면 **엔진이 준 머리를 캐시해 재사용**하는 방식으로(앱은 그리기만).

## s164 (2026-10-23) — 버스 도착정보가 계속 "없음" — 진짜 원인: 앱이 쓰던 서버가 막혀 있었다 (YJ 스크린샷 · PC 크롬으로 직접 확인)
- **확인(PC 크롬, 같은 요청을 두 서버에 보냄)**: 검단 정류장 5곳 → 정류장 목록은 둘 다 200(약 1.8~2.1초). 도착정보는 **웹이 쓰는 `gildongmu-bus.phg0643.workers.dev/tago` 가 200 · 약 1초(첫 정류장 `arrtime`·`arrprevstationcnt` 정상)**, **앱이 쓰던 `gentle-lab…/tago` 는 한 곳 `HTTP_ERROR`(코드 04), 두 곳 `522`(약 39초)**. 서버 쪽 도착정보도 같은 gentle-lab(BUSAPI 바인딩)을 지나므로 서버·기기 모두 "없음"이 됐다.
- **웹이 쓰는 서버**: `_BUS_PROXY_DEFAULT = https://gildongmu-bus.phg0643.workers.dev`(웹 `_busProxyBase()`). 네이버클라우드(NCP) 서버는 서울 지하철 중계(`seoul-relay`)용이고, 버스는 NCP 를 쓰지 않는다(3-1번 YJ 결정 — Cloudflare만). 웹에 `busProxyUrl` 를 따로 저장해 둔 경우만 달라진다.
- **앱 고침**: `ShellCore.BUS_BASE`(= gildongmu-bus). `MapCore.busFetchUrl` 이 TAGO · ws.bus.go.kr 주소를 `BUS_BASE/tago` 로 받는다(서버 정류장 표 D1 `bus-stops` 만 gentle-lab 직접). 정류장 이름 검색(`HomeSearchCore.busUrl` 호출 2곳)도 `BUS_BASE`. 식당·상가(`FoodCore`)는 웹도 `_SERVER_URL` 이라 그대로.
- **서버(route-v2)**: 코드 변경 없음. 도착정보를 gentle-lab 으로 받다 실패하면 비워 두고(s160) 기기가 위 서버로 직접 받는다. **원하면** route-v2 의 `BUSAPI` 서비스 바인딩을 gentle-lab → `gildongmu-bus` 워커로 바꾸면 서버 쪽 도착정보도 같은 길로 빨라진다(대시보드 설정 — YJ 가 할 일. 바꾸면 `/bus-stops`(D1) 는 gildongmu-bus 에 없으므로 정류장 표 `d1` 는 앱이 직접 받는 길만 남는다는 점 유의).
- 시험: `shell_native` 37 · `screen_native` 12 · `map_server_fetch` 12 · JVM(`busFetchUrl` 기대값을 `BUS_BASE` 로). 기기 실측은 못 했다.

## s165 (2026-10-23) — 버스 탭 SWR: 앱을 다시 켜도 90초 안이면 마지막 화면이 바로
- **확정(YJ)**: 네이버클라우드는 지하철 중계용으로 두고 버스는 s164 의 `gildongmu-bus`(웹과 같은 Cloudflare 워커)를 쓴다.
- **고침**: 버스 화면 디스크 보관 시간(`ShellCore.diskTtl` 의 `|bus|`)이 8초(`BUS_FRESH_MS`)라 앱을 껐다 켜면 마지막 버스 화면이 파일에서도 버려졌다 → `BUS_STALE_MS`(90초)로. 메모리 캐시는 원래 90초(SWR)였다. 이제 90초 안이면 켜자마자 마지막 정류장·도착정보가 (받은 뒤 흐른 초만큼 줄인 채) 바로 뜨고, 뒤에서 `gildongmu-bus` 로 새로 받아(약 1초) 바꾼다. 90초를 넘으면 예전처럼 뼈대(틀린 도착정보를 보이지 않는다).
- 시험: `shell_native` 37 · JVM(`diskTtl` 기대값 `BUS_STALE_MS`). 기기 실측은 못 했다.

## s166 (2026-10-23) — 콜드 스타트: 버스 마지막 화면 5분까지 바로 (SWR 창 90초 → 5분)
- **요청(YJ)**: 앱을 완전히 껐다 처음 켰을 때도 네트워크를 기다리지 않고 로컬에 남은 가장 최근 버스·정류장 화면을 0.1초에 그리고, 바로 뒤에서 `gildongmu-bus` 로 새로 받아 바꾼다.
- **흐름(이미 있던 길 + 창만 늘림)**: 켜자마자 `preloadDisk` 가 IO 스레드에서 현재 탭 화면 파일을 읽어 해석해 두고(`warmKeys`), `loadSlotX` 가 캐시를 `showCached` 로 먼저 올린다(디스크 읽는 중이면 뼈대를 120ms 미뤄 깜박임 없음) → 곧바로 `loadMapBody(keep)` 가 위치 · 정류장 · 도착정보를 새로 받아 `present(keep)` 로 바꾼다(정류장이 안 바뀌면 카드는 그대로, 숫자만 바뀜).
- **고침**: `BUS_STALE_MS` 90초 → **5분**(디스크 보관 `diskTtl`·메모리 `cacheGet` 둘 다). 받은 뒤 흐른 초만큼 줄인 채 보이고(`pendAgeMs`), 새 답이 오면 바뀐다. 5분을 넘으면 틀린 도착정보를 보이지 않으려고 뼈대.
- **한계(정직)**: 열쇠에 위치가 없어서, 5분 안에 다른 동네로 이동해 켜면 옛 동네 정류장이 먼저 보였다가 새로 받은 것으로 바뀐다. 새 답이 오지 않으면(통신 실패) 옛 값이 남는다. 기기 실측은 못 했다.
- 시험: `shell_native` 37 · JVM.

## s167~s168 (2026-10-23) — 버스: 앱 통신 허용 목록 누락 수정 · 옛 숫자 없이 정류장 뼈대 먼저 · 도착정보만 곧장 · 사전 연결
- **s167 (중대)**: s164 에서 버스 서버를 `gildongmu-bus` 로 바꿨는데 `ScreenCore.NET_HOSTS`(앱이 말할 수 있는 서버 목록)에 없어서 기기의 도착정보 받기가 전부 `blocked` 였다. 목록에 추가(+ JVM 시험: `busFetchUrl` 결과 · `BUS_BASE` · `HomeSearchCore.busUrl` 모두 `netAllowed`). 이 수정이 없던 s164~s166 은 서버가 못 받은 도착정보를 기기가 채우지 못했다.
- **s168 요청(YJ)**: 옛 도착 숫자는 화면에 남기지 말 것 · 정류장 뼈대만 0.1초에 · 도착정보는 곧장 실시간 요청 · 연결 사전 맺기 · 파싱은 IO 스레드.
- **옛 숫자 제거**: `BUS_STALE_MS` = `BUS_FRESH_MS` = 8초(s165·s166 의 90초/5분 되돌림). 8초 안은 받은 뒤 흐른 초만큼 줄어든 채(사실상 실시간), 그보다 오래면 도착정보 화면을 아예 쓰지 않는다.
- **정류장 뼈대(엔진이 그림)**: 정류장을 다 받으면 `saveBusSkeleton` 이 같은 정류장 목록을 **도착정보(a·f) 없이 · sv 끄고**(`MapCore.bodyRequest(cap, theme, true)`) 엔진에 한 번 더 그리게 해 `busSkelKey`(`mapb|busskel|…`, 디스크 24시간)에 저장한다 — 엔진이 정류장 카드를 `"ld":"도착 정보 불러오는 중..."` 줄로 그린 화면(직접 엔진 호출로 확인). 앱은 그 JSON 을 그대로 저장·그릴 뿐 만들지 않는다. `showSkeleton` 이 버스 본문이고 같은 동네(`stopsCell` = 약 110m 칸 = 저장해 둔 `bsk_cell`)일 때만 이 뼈대를 그린다(아니면 예전 일반 뼈대). `warmKeys` 가 켤 때 미리 읽는다.
- **도착정보만 곧장**: `loadMapBodyFast`(탭 진입 · 뼈대에서 시작) — 보여 줄 옛 화면이 없으면 `clearArrivals`(옛 a·f 를 엔진에 넣지 않음) → 지난번 도착정보 주소(`speculativeNeed`, 엔진이 알려 준 것을 기기에 보관)를 **엔진 왕복 없이** `gildongmu-bus` 로 병렬로 받고 → 한 번에 엔진에 그리게 한다(`fetchBusNeed`). 주소를 모르면 평소 길. `busRefresh`(1분 갱신)도 서버 경유(`svServer`) 대신 이 길을 우선(서버 도착정보 경로는 gentle-lab 이 막혀 있다).
- **사전 연결 · 연결 재사용**: `preconnectBus()` — 버스 탭에 들어올 때(20초에 한 번) `BUS_BASE/health` 를 IO 스레드에서 가볍게 불러 DNS·TLS·HTTP/2 를 미리 맺는다. `NetPost` 는 응답을 끝까지 읽으면 `disconnect()` 하지 않는다(예전엔 매번 끊어 연결 재사용이 안 됐다) → 이어지는 도착정보 요청이 그 연결을 쓴다.
- **파싱**: `busPaint` 도 엔진 응답을 IO 스레드에서 `warm`(해석)한 뒤 주 스레드로 넘긴다(주 스레드는 그리기만).
- **한계(정직)**: 앱은 켜면 늘 홈부터라 '콜드 스타트 직후 버스 화면'은 버스 탭을 누를 때 처음 그려진다. 지난번 도착정보 주소가 없는 처음 한 번(또는 정류장 목록이 바뀐 직후)은 엔진 왕복이 한 번 더 든다. 안드로이드 계층(ShellActivity · NetPost 연결 재사용 · 사전 연결)은 로컬 컴파일이 안 돼 CI 로 확인한다. 기기 실측(1초 이내)은 못 했다.
- 시험: `shell_native` 38(s168 정적 + JVM: 뼈대 요청 · `clearArrivals` · 열쇠) · `map_engine` 129 · `map_server_fetch` 12 · `screen_native` 12.

## s169 (2026-10-23) — 홈에서 시작해도 버스 탭을 미리 준비(Warm-up) · 웹 애니메이션 대조
- **요청(YJ)**: 앱이 홈으로 시작해도 뒤에서 버스 탭에 쓸 정류장 뼈대와 연결을 미리 준비해, 버스 탭을 누르는 순간 0초에 가깝게 반응.
- **`preconnectBus()`**: 켜자마자(탭과 상관없이) 버스 서버 연결을 맺는다(예전엔 지도 탭일 때만).
- **`warmBusStructure(la, lo)`**(`saveLoc` 에서 위치를 잡을 때, 버스 탭이 아닐 때만): 버려질 `MapCore` 로 정류장 → 도착정보까지 엔진 왕복 후 ① 정류장 목록을 기기에 보관(`saveStopsCache`) ② 도착정보 주소를 기억(`rememberNeed` — 모두 받았을 때만) ③ 도착정보 없이 엔진이 그린 정류장 뼈대를 저장(`busSkelKey` · `bsk_cell`). 같은 동네는 10분에 한 번, 이미 준비된(뼈대 + 도착정보 주소 있음) 동네는 건너뛴다. 저장소 쓰기는 주 스레드로. 앱은 엔진이 준 화면 · 주소를 저장만 한다.
- 이렇게 하면 처음 버스 탭을 누를 때도 s168 의 빠른 길(뼈대 즉시 → 엔진 왕복 없이 도착정보만 gildongmu-bus)을 탄다(예전엔 지난번에 버스 탭을 한 번 써 봐야 준비됐다).
- **웹 애니메이션 대조(34종 `@keyframes`)**: 앱에 없다고 의심한 것(`brsBusBeat` · `ltSlide*` · `pin-blink` · `rsDot`)을 코드에서 확인 — `brsBusBeat`/`brsBusPing`(`ScreenView.drawBr…` 버스 점 1.1초 박동 + 고리), `ltSlideUp/Left/Right`(`msgAnimOn` 채팅 말풍선), `rsDot`(`RsSheetView` 숨쉬는 점)은 이미 있다. `pin-blink`는 웹에도 `@keyframes` 정의만 있고 어디서도 쓰지 않는다(죽은 코드). 즉 알려진 미이식 웹 UI/애니메이션은 없다 — 남은 건 기기에서 본 차이뿐(스크린샷을 주면 바로 잡는다).
- 시험: `shell_native` 39(s169 정적). 안드로이드 계층은 CI 컴파일. 기기 실측은 못 했다.

## s170 (2026-10-23) — 버스 도착정보가 계속 '없음'으로 뜨던 진짜 원인: 공공 API 오류 봉투
- **실기기(s168/s169) 스크린샷**: 정류장은 뜨는데 모든 카드가 '도착정보 없음'. 서버(gildongmu-bus)·화이트리스트는 정상이었다.
- **실측(PC 크롬으로 gildongmu-bus 에 앱과 같은 주소 직접 호출)**: 같은 주소가 어떨 땐 정상 JSON, 어떨 땐 **HTTP 200 + `{"OpenAPI_ServiceResponse":{"cmmMsgHeader":{"errMsg":"HTTP_ERROR",…}}}`** 로 온다(공공 API 쪽 오류를 프록시가 그대로 건넨다). 한 번에 8곳을 물으면 5곳이 이 오류 — 앱은 정류장 수만큼 동시에 묻기 때문에 대부분이 오류였다. 캐시 우회 값을 붙여도 같고(상류 상태), 한 곳씩 쉬어 가며 물으면 거의 정상.
- **앱이 이걸 '받았다'로 쳐서** 엔진에 넘겼고 엔진은 '도착정보 없음'으로 그렸다(본문이 비어 있지 않아 재시도도 안 탔다). 웹도 같은 오류 글자를 알아보고(`_safeParseResponse` ERR 목록) 요청을 동시 3건으로 줄 세운다.
- **고침**: `NetPost.getBus(url, firstMs, retryMs)` — ① 동시 4곳까지만(Semaphore) ② 빈 본문 · 오류 봉투(`OpenAPI_ServiceResponse`·`cmmMsgHeader`·키 오류 글자, 웹과 같은 목록; 짧은 본문일 때만 검사)는 받지 못한 것으로 보고 0.3 · 0.6초 뒤 다시(최대 3번), 끝내 못 받으면 status -3 · 빈 본문. 본문이 맞는지(버스가 있는지 없는지)는 계속 엔진이 판단한다. 버스 받기 5곳(`fetchBusNeed` · `fetchAll` · 사전 받기 · 노선 목록 · 노선 정류장/위치)이 모두 `getBus` 를 쓴다.
- `MapCore.addBusRes`: 도착정보(a*·f*)를 **빈 본문(통신 실패)으로 받으면 '없음'으로 굳히지 않고 비워 둔다** → 엔진이 '불러오는 중'으로 그리고 기존 재시도(1.5·3·4.5초, 8초 박자)가 다시 받는다. 받았는데 버스가 없으면 본문은 비어 있지 않아(`items:""`) 그대로 '도착정보 없음'.
- 엔진·워커 변경 없음(경로 v2 붙여넣기 불필요). 서버 쪽 도움: route-v2 의 `BUSAPI` 바인딩을 gildongmu-bus 로 돌리면 서버가 한 번에 받는 길도 산다(YJ 대시보드 설정, 선택).
- 시험: `shell_native` 40(s170 정적) · ShellJvmTest(busBodyBad · addBusRes 빈 본문 · getBus 차단). 기기 실측은 못 했다.

### s170 추가 (YJ: 오류 응답 정밀 판정 · 자동 재시도 · '없음' 섣부른 표출 방지)
- **기기**: `NetPost.getBus` 재시도 간격 0.2 · 0.4초(+무작위 0~0.1초)로 줄여 오류 봉투를 받아도 1초 안쪽에 최대 3번 다시 묻는다(통신 자체가 느리게 실패하면 매달리지 않는다).
- **엔진 `route-v2-2026-10-23s170`(YJ 가 `route-v2-worker.ascii.js` 를 Cloudflare 에 붙여넣어야 적용)**: ① `map.js` — `mapArrErr`(공공 API 오류 봉투 판별: `OpenAPI_ServiceResponse`·`cmmMsgHeader`·키 오류 글자) · `mapArrMissing`: 주변·즐겨찾기 도착정보 본문이 오류 봉투면 '아직 못 받음'으로 쳐서 카드를 '도착 정보 불러오는 중...'으로 그리고 `need` 로 다시 받으라고 한다(정상 응답인데 버스가 없으면 그대로 '도착정보 없음'). 앱이 옛 디스크 캐시·서버가 건넨 `bres` 로 오류 봉투를 들고 있어도 '없음'으로 굳지 않는다. ② `map-worker.js` — `mapSvOne` 이 200 오류 봉투를 받지 못한 것으로 보고 한 번 더 · 끝내 못 받으면 비운다(`res`/`bres` 에 싣지 않음).
- **화면 유지**: 60초 갱신 중 받기가 하나라도 실패하면 이번 갱신을 버리고 보던 도착정보를 그대로 둔다(`busFail` → `restoreArrivals`, 1초 카운트다운 계속) · 정상이지만 빈 응답은 45초 동안 보던 줄을 지킨다 · 처음 그릴 때 못 받은 곳은 '불러오는 중' + 1.5 · 3 · 4.5초 뒤 그 곳만 다시.
- 시험: `map_engine` 132 · `map_server_fetch` 13(오류 봉투 시험 추가) · `shell_native` 40 · `screen_native`.

## s171 (2026-10-23) — 공공데이터 키 2개 반반 · 맛집/쇼핑/지방 노선도 미리 받기 앞당김
- **실측(PC 크롬으로 route-v2 `/live-test`·`/xfer-probe`)**: route-v2 에는 공공데이터 키가 2개(`TAGO_KEY`/`TAGO_KEY2`) 등록돼 있고 **둘 다 동작**한다. 다만 `HTTP_ERROR` 는 키와 무관하게 무작위(같은 정류장이 키1 오류·키2 정상, 키2 오류·키1 정상이 섞여 나옴 · 한 번에 6곳 동시 호출 때 특히 많음 · gentle-lab 바인딩도 가끔 오류). 즉 키를 나눠도 오류가 사라지진 않지만 **오류가 나면 다른 키로 바로 넘기는 것**이 효과가 있다.
- **엔진 `route-v2-2026-10-23s171`(YJ 붙여넣기 필요)**: `map-worker.js` `mapSvAttempts` — 도착정보(apis.data.go.kr)를 서버가 받을 때 정류장을 **키1/키2 반반**(짝수 번째 키1 먼저 · 홀수 번째 키2 먼저)으로 나눠 묻고, 오류 봉투(200)·빈 본문이면 **같은 정류장을 다른 키로 바로**, 마지막엔 BUSAPI 바인딩. (이전엔 BUSAPI 바인딩 하나뿐이었다.) 새 주소 `GET /bus-split-test?n=8&mode=single|split` — 같은 정류장들을 동시에 n번 불러 키 하나만 쓸 때 vs 반반일 때의 오류 수·평균 시간을 보여 준다(키 값은 안 나옴). 붙여넣은 뒤 `mode=single` 과 `mode=split` 을 몇 번 비교하면 반반이 실제로 더 빠른지 확인된다.
- **앱 미리 받기**: ① 켤 때 위치가 아직 없으면 **마지막으로 안 위치(6시간 안)** 로 먼저 받는다(`pfLL`). 예전엔 위치가 없으면 버스 · 맛집 미리 받기가 통째로 건너뛰어졌다. ② 새 위치가 잡히면 `warmLocTabs` 가 맛집(도착지가 없으면 현위치, 있으면 도착지) · 버스 노선도를 다시 맞춰 받아 둔다(같은 곳에서는 3분에 한 번). ③ 맛집 · 쇼핑을 대화방보다 앞순서(우선순위 1)로 · 일꾼 2→3(느린 쇼핑 서버가 한 줄을 막지 않게). ④ 지하철 노선도의 지방 노선(부산 · 대구 · 광주 · 대전) 머리·본문도 묶음 요청에 포함.
- 아직 미리 받지 않는 것: 지하철 역 팝업 · 시간표(역마다 · 노선마다 달라 양이 많다 — 처음 눌렀을 때 받고 7일 두는 기존 방식).
- 시험: `map_server_fetch` 17(두 키 반반 · 오류 시 다른 키) · `shell_native` 41. 기기 실측은 못 했다.


## s172 — 공공데이터 키 2개 반반 · 가까운 지하철역 미리받기

- **엔진(route-v2 `route-v2-2026-10-23s172`) — 사용자가 `engine/route-v2-worker.ascii.js` 를 Cloudflare route-v2 에 다시 붙여 넣어야 적용된다.** 새 `GET /bus-tago?url=<인코딩된 공공 API 주소>`(`handleBusTago`, engine/map-worker.js): `TAGO_KEY`(또는 `DATA_GO_KR_KEY`)·`TAGO_KEY2` 를 번갈아 쓰고, 한쪽이 오류 봉투(200)·키 오류면 바로 다른 키로. 둘 다 안 되면 502. apis.data.go.kr · ws.bus.go.kr 만 허용(그 밖 400), 들어온 serviceKey 는 지우고 서버 키를 붙인다, 응답에 키 없음, CORS 열림.
- **기기**: `MapCore.busAltUrl(raw)`(= BASE+"/bus-tago?url=…") · `MapCore.busGet(key, raw, firstMs, retryMs)` → `NetPost.getBus2(url, alt, pref, hedge, …)`. 도착정보 키(`a<i>`/`f<i>`)는 번호 짝·홀로 길을 나눠 먼저 보내고(반반), 시도마다 길을 바꾼다. 정류장 목록 등 하나뿐인 요청은 두 길에 동시에(race) 보내 먼저 온 정상 본문을 쓴다(위치 `…p` 는 제외). route-v2 가 404/403/405 를 주면(엔진 미배포) 이번 실행 동안 그 길을 끄고 예전처럼 gildongmu-bus 만 쓴다(`NetPost.altOff`). 모든 버스 받기 호출부(fetchBusNeed · fetchAll · pfBusRun · brPrefetch · brFetchOne)가 `MapCore.busGet` 을 쓴다.
- **미리받기**: `pfNearStnRun(ll, theme)` — 고스트 MapCore(gps) 로 머리 요청 → 서버가 고른 `nearName` → `tapStation` → 역 팝업 요청을 보내 `stnCachePut`(역을 누르면 바로 뜸). prefetchTabs 와 warmLocTabs 에서 prio 2. 모든 역의 팝업 · 시간표는 받지 않는다(너무 무거움). 노선도 지하철(서울 · 부산 · 대구 · 광주 · 대전) · 맛집 · 쇼핑은 s171 에서 이미 미리 받는다.
- **검증 안 된 것**: 기기에서 돌려 보지 않았다. 속도 이득은 엔진 붙여 넣은 뒤 `/bus-split-test?mode=single|split` 와 실제 앱으로 확인해야 한다(공공 API 오류는 키와 무관하게 무작위라 2배가 되리라는 보장은 없음).

## s173 — 주변 정류장 300m 엄격 적용
- 사용자 요청: 주변 정류장이 너무 많이 나온다 → 현재 위치 기준 최대 300m. 엔진(`engine/map.js` `mapStopOrder`)만 바뀜(앱은 그대로 그린다): 지금 위치에서 300m 이내만(최대 40곳, 역 출구 먼저 · 가까운 순). 예전의 **역 출구 350m 예외**와 **300m 안이 없으면 가까운 순 3곳** 폴백을 없앴다 — 300m 밖은 절대 넣지 않는다(하나도 없으면 "주변에 정류장을 찾지 못했어요").
- **사용자가 `engine/route-v2-worker.ascii.js`(`route-v2-2026-10-23s173`)를 Cloudflare route-v2 에 붙여 넣어야 적용된다.** 앱 쪽 캐시는 다음 갱신 때 새 화면으로 바뀐다(SWR).
- 시험: `map_engine` 134(300m 엄격 · 출구 예외 없음 · 정확히 300m 포함 시험 추가, GBIS/TAGO 시험의 좌표를 실제 위치 근처로 고침). 기기 확인은 못 했다.

## s174 — 버스 도착정보 더 빠르게
- 실측(route-v2 s172, 검단 좌표): `/screen/map` 정류장만 ≈0.33초(왕복 지연이 대부분) · `sv:1`(서버가 정류장+도착정보 8곳 한 번에) ≈0.95초(처음 찬 캐시일 땐 2초). 기기가 도착정보를 정류장마다 따로 받고 그때마다 다시 그리면 이보다 느리다.
- **기기**(`loadMapBodyRound` → `mapBodyApply`): 처음 그릴 때(`round==0` · 새로고침 아님 · 미리받은 화면 없음) 정류장만 요청(svb 300)과 전체 요청(svb 3500 · 서버가 도착정보까지)을 **동시에** 보낸다. 정류장만 화면이 먼저 오면 그리고(도착정보 받기는 미룸), 전체 화면이 오면 그것으로 바꾼다. 전체가 실패하면 정류장만 화면에서 예전처럼 기기가 도착정보를 받는다(`fetchBusNeed`). 전체가 먼저 오면 늦게 온 정류장만 화면은 버린다. 엔진(route-v2) 연결도 `preconnectBus` 에서 미리 맺는다. `NetPost` 두 번째 길(`/bus-tago`)은 자기 줄(ALT_GATE 4)을 써서 두 길이 동시에 4곳씩(모두 8곳).
- **엔진** `route-v2-2026-10-23s174` (map-worker `mapSvOne`): **헤지** — 첫 길이 0.7초 안에 안 오면 기다리지 않고 다른 키를 동시에 띄워 먼저 온 정상 본문을 쓴다. 오류 봉투면 즉시 다음 길. 최대 3번. **사용자가 `engine/route-v2-worker.ascii.js` 를 붙여 넣어야 적용**(기기 쪽 동시 요청은 엔진 없이도 동작).
- 시험: `map_server_fetch` 29(헤지 4건) · `shell_native` 43. 기기에서는 못 돌려 봤다.

## s175 — 홈 경로 결과 카드 너비
- 앱의 결과 카드(37분 · 탭 · 타임라인 · 세부경로/경로 확정)가 화면 끝까지 닿았다(입력 카드는 좌우 14). 원인: `engine/result.js` 의 panel `pad:[l,t,r,b]` 가 `[0,4,0,8]`. 웹 홈은 입력 카드·결과 카드가 같은 바깥 여백(14)을 쓴다 → `[14,4,14,8]`. 엔진만 바뀜(앱은 그린다) — **`engine/route-v2-worker.ascii.js`(`route-v2-2026-10-23s175`)를 route-v2 에 붙여 넣어야 적용.** 시험 `result_engine` 83. (즐겨찾기 카드 `fav.js` 의 `[0,8,0,10]` 은 그대로 — 필요하면 같은 방식으로.)

## s176 — 버스 재조회는 위치가 바뀔 때만
- 사용자 요청: 정류장이 나온 뒤 다른 탭을 다녀오면 다시 조회됐다(원인: 버스 화면 캐시가 8초뿐이라 탭 복귀 때 캐시 미스 → 뼈대 + 전체 재조회 · 그리고 1분마다 도착정보 갱신). → 시간만 줄이고, 재조회는 현위치가 바뀌었을 때만. 위치 재확인은 탑승 중이 아니면 30초마다.
- `ShellCore.BUS_FRESH_MS` 8초 → **10분**: 버스 화면 캐시는 10분 안이면 받은 뒤 흐른 초만큼 줄어든 채 바로 뜬다(`showCached` 의 setSourceAge). 그보다 오래면 예전처럼 뼈대 → 재조회.
- `ShellActivity`: `BUS_POLL_MS` 60초 → **30초**(위치 재확인 박자). `busTick`/`busResume`/`busReturnQuiet` 은 도착정보를 곧바로 받지 않고 `busLocCheck()` 만 부른다: 탑승 중(`home.riding()`)이면 아무것도 안 함 · `locateNow` 로 새 위치를 받아 55m(`BUS_MOVE_DEG`) 넘게 바뀌었을 때만 `busMove`(조용히 새 자리 정류장 · 도착정보 → 한 번에 바꿔 끼움) · 같으면 아무것도 안 받는다(숫자는 기기에서 줄어들기만). 예외: 마지막으로 받은 지 10분(BUS_FRESH_MS)이 넘으면 위치가 같아도 `busRefresh()`(그 이상은 쓸 수 없는 숫자). 새로고침 단추 · 주변/즐겨찾기 전환 · 즐겨찾기 새로고침은 예전대로 받는다.
- 시험: `shell_native` 44(s176). 기기에서는 못 돌려 봤다. 엔진 변경 없음(새 APK 필요).

## s177 — 버스 탭 첫 진입 10초 → 정류장 목록을 기다리는 시간 단축
- 사용자 요청: 앱을 켜고 버스 정류장 탭을 누르면 10초쯤 뒤에 버스가 나온다. 받은 것부터 먼저 보이고, 전체를 1초 안으로.
- 실측(브라우저에서 route-v2 · gildongmu-bus 직접 호출): **정류장 목록 단계가 병목**이었다. 서버는 정류장 목록(서울 tp · 경기 gg · TAGO tn)을 **전부** 기다렸는데 TAGO(tn)가 첫 호출에 3~10초(성남 5.4초 · 부산 5.3초 · 인천 6초) 걸렸다. 같은 정류장을 서버 정류장 표(D1, `/bus-stops`)는 0.3초에 준다(부산 시청역 근처: TAGO 와 D1 의 node_id · 거리 9곳 모두 동일). 서울 tp · 경기 gg 는 0.4초.
- **엔진** `route-v2-2026-10-23s177` (map.js): `mapBusNeedStops` 가 d1 도 함께 요청. 새 `mapBusReady(f)` — 출처를 우선순위로(서울 tp → 경기 gg(인천 상자 안은 TAGO 먼저) → TAGO 칸[tn 또는 d1: 같은 정류장이라 먼저 온 쪽]) 보아 앞 출처가 300m 안 정류장을 줬으면 true. 아직 안 온 앞 출처가 있으면 false(D1 은 덤이라 없어도 기다리지 않는다). 화면은 `mapBusReady` 가 false 일 때만 '주변 정류장 찾는 중' + 못 받은 주소만 need.
- **서버** (map-worker.js `mapSvResolve`): 정류장 단계(tp·gg·tn·d1 만 있는 need)는 `Promise.all` 대신 하나 올 때마다 `mapBusReady` 로 확인해 충분하면 바로 도착정보 단계로 넘어간다. 못 기다린 출처는 빈 값('')으로 둔다(응답 info.bres 에도 ''). 서울은 D1 이 먼저 와도 TOPIS 를 기다려 출처가 섞이지 않는다.
- 기기(앱) 변경 없음 — 엔진만 바뀌었으므로 **route-v2 에 `engine/route-v2-worker.ascii.js` 를 붙여 넣어야** 효과가 난다(앱 새 빌드 불필요).
- 시험: `map_engine` 139(준비 판정 5건) · `map_server_fetch` 32(느린 TAGO 4.5초에도 D1 로 즉시 · 서울은 TOPIS 우선). 실제 속도는 배포 뒤 브라우저에서 /screen/map 으로 다시 재 볼 것.
- 남은 느린 곳: 도착정보 자체(TAGO 도착정보 API 가 인천 등에서 10초 넘게 걸림 — 공공 API 가 원인). 서울·경기 도착정보는 0.5~1.5초.

## s178 — 인천 도착정보 전부 '없음' 회귀 고침(엔진만)
- 증상(사용자 화면): 검단 정류장 카드가 전부 '도착정보 없음'. 원인은 s177: D1 정류장 표를 TAGO 와 경쟁시켰더니 D1 이 먼저 와서 쓰였는데, **인천 D1 번호는 ICB1…, TAGO 도착정보는 ICB3…**(웹 `_tagoAltNodeIds` 가 같은 이유로 ICB1↔ICB3 변환). ICB1 로 물으면 빈 응답(134자) → '없음'. 실측: ICB168001466 → 도착 0건 · ICB368001466 → 7건.
- 고침(map.js `mapD1Stops`): `ICB1` 접두를 `ICB3` 로 바꿔 쓴다(정류장 id 도 ICB3 — TAGO 정류장 목록과 같은 번호). 시험 `map_engine` 140(인천 D1 시험 추가).
- 엔진 `route-v2-2026-10-23s178`. 앱 변경 없음.

## s179 — 홈 위치와 버스 탭 위치 즉시 연동(위치 허브) · 버스 화면 캐시를 위치 칸마다
- 사용자 보고(스크린샷): 홈은 '이태원' 기준인데 버스 탭엔 '검단' 정류장 — 연동이 즉시 안 된다. 연동 1초 이내 · 정류장과 버스도 바로.
- 원인 ① 버스 본문 화면 캐시 열쇠(`mapb|bus|지역|필터|near`)에 **위치가 없어서** 다른 동네의 정류장 화면이 캐시(s176 에서 10분으로 늘림)에서 먼저 떴다. ② 홈 카드 위치(`hcFixFrom`)는 기기가 알던 위치(0.1초)를 받아도 버스 탭은 그 위치를 못 받고 30분 안 저장 위치/옛 `map.busLL` 을 썼다(위치를 받는 길이 여러 갈래).
- **위치 허브**(`ShellActivity.locHub`): 현재 위치(1초, `liveSet`) · 기기가 알던 위치(0.1초, `locateNow` lastKnown) 둘 다 한 곳에서 홈 카드(`hcFixFrom`)와 버스 탭(`busLocFollow`)에 곧바로 반영. `busLocFollow`: 탑승 중이면 안 함 · 55m 안이면 그대로 · 버스 탭이 아니면 조용히 위치만 바꿔 둔다(다음에 열면 그 동네 화면이 바로) · 보는 중이면 165m(`BUS_FAR_DEG`) 넘게는 곧바로 `setBusLoc` + `reloadMap(false)`(그 동네 캐시 → 뼈대 → 새로 받기), 55~165m 는 예전처럼 조용히 바꿔 끼움(`busMove`). 즐겨찾기 화면은 건드리지 않는다.
- `locKick()`: 버스 본문을 처음 그릴 때(`loadMapBodyFast`) · `busLocCheck` 에서 위치를 한 번 더 확인(lastKnown 0.1초 → 새 위치 1초). `seedMapLoc` 은 이미 위치가 있어도 방금 받은 더 새 위치가 165m 넘게 다르면 그쪽으로.
- **캐시 열쇠에 위치 칸**: `ShellCore.mapKey(screen, mode, st, cell)` — 버스 '주변'만 `|near|bsc_<위도*1000>_<경도*1000>`(즐겨찾기는 그대로). `MapCore.primary`(실제 화면 상태기만) 가 `setBusLoc` 때 `bus_cell` 저장 → `cacheKey` 가 따라간다. 미리 받기(`pfBusRun` · `warmLocTabs` · `prefetchTabs`)는 그 위치 칸 열쇠로 넣고 확인한다(`MapCore.cellOf`). 응답이 오는 사이 칸이 바뀌어도 그 동네 화면으로 저장되게 `rekeyMapBody()`. 칸별 캐시는 최근 6곳만(`trimBusKeys`).
- 시험: `shell_native` 45(s179 정적 + ShellJvmTest 열쇠) — 기기에서는 못 돌려 봤다. 새 APK 필요.

## s180 (정류장 번호 서버↔API 전국 대조)
- 전국 32곳(D1 /bus-stops vs TAGO 좌표 정류장)을 돌려 비교: 부산·대구·광주·대전·울산·수원·성남·용인·전주·청주·제주·포항·천안·김해 번호 100% 일치. 인천(city 23)만 다름: D1 `ICB1…`·`GGB1…` ↔ TAGO `ICB3…`(도착정보 조회 실증: 원래 번호 0건, ICB3 변환 시 부평 10건 등).
- `mapD1Stops`: city_code 23 이면 `^(ICB|GGB)1` → `ICB3`(s178 은 ICB1 만). 경기 GGB2… 는 그대로. 서울(GGB1·cc11)은 TOPIS 가 우선이라 영향 없음.
- ENGINE_VERSION route-v2-2026-10-23s180 · 테스트 1건 추가. 엔진 변경 → route-v2 에 붙여넣기 필요.

## s181 (인천 검단 '도착정보 없음' 2곳 — 버스 서버가 캐시한 오류 봉투)
- 사용자 스크린샷: 검단 정류장 1번(검단대성베르힐)·3번(이음대로.대성베르힐)만 도착정보 없음, 2번은 정상.
- 실측: 버스 서버(gildongmu-bus `/tago`)가 이 정류장 번호(ICB368001467·ICB368001441 등)에 공공 API 오류 봉투(`HTTP_ERROR`)를 **같은 주소로는 계속 되돌려준다**(두 번째부터 0.17초 — 오류가 캐시됨). 주소 뒤에 아무 글자(`&_r=…`)를 붙이면 바로 정상(5건). route-v2 `/bus-tago` 도 정상(1~2초).
- 고침(앱): `NetPost.busBust(url, attempt)` — 다시 묻는 시도(2번째부터)에만 일회용 `_r` 를 붙여 캐시를 피한다(`getBus` · `getBus2`). 첫 시도는 그대로. 엔진 변경 없음 → 새 APK 필요.
- 서버 쪽 근본 원인(gildongmu-bus 가 오류 응답을 캐시)은 이 저장소 밖이라 못 고침 — 웹에도 같은 증상이 있을 수 있다.

## s182 (처음 설치 승인 — 웹과 같은 순서로 한 가지씩 차례로)
- 요청: 앱 설치 때 해야 하는/승인해야 하는 휴대폰 설정 창을 웹과 똑같이, 승인이 되면 다음 승인이 나오는 방식으로.
- 웹 순서(`_notifBoot` → `_showLocDisclosure` → `_batAsk` → `_samAsk` → `_ovlAsk`)를 그대로: ① 알림 권한(기기 창) ② 위치 정보 이용 안내(동의/거부) → 위치 권한(기기 창) ③ 배터리 최적화 안내(갤럭시는 '자동 절전 제외'까지 한 창 · 절전 목록 → 돌아오면 기기 허용 창) ④ 다른 앱 위에 표시 안내(→ 기기 설정 화면). 각 안내는 평생 한 번(`bat_ask`·`sam_ask`·`ovl_ask`·`notif_ask`), 위치 안내를 거부하면 이번 실행엔 더 묻지 않는다.
- 엔진(`settings.js`): 화면 `askbat`(일반/갤럭시 `pf.sm`) · `asksam` · `askovl` — 웹 글 그대로(이모지만 뺌), 단추는 `ask.no`(나중에) · `ask.ok`(설정하기) 둘뿐, 뒤로 가기 없음. **엔진 변경 → route-v2 에 붙여넣기 필요**(붙여넣기 전엔 앱이 이 안내들을 건너뛰고 다음 승인으로 간다).
- 앱: `ShellActivity.setupNext/setupSoon/setupResume/askDone` — 기기 창이 닫히면(권한 결과 · 설정에서 돌아옴 `onResume`) 0.6초 뒤 다음 승인. `autoGps` 의 첫 위치 권한 묻기는 이 순서가 맡는다(동시에 두 곳에서 묻지 않게). 새 APK 필요 · 기기 미검증.

## s183 (2번 정류장 '도착정보 없음' 재요청 · 오버레이 기본 켜짐 · 확정하면 탑승 시트)
- 요청: 경로 확정 뒤 하단 탭의 탑승 시트(스위치)와 바탕화면 오버레이 구현, 탑승 누르면 웹과 동일, 데이터가 안 오면 한 번 더 보내서 꼭 받기.
- 도착정보(`NetPost.getBusArr`, `MapCore.busGet` 의 a·f 번호): 받았지만 비어 있는 본문(`totalCount:0` · `"items":""` = `busEmpty`)도 다른 길 + 일회용 `_r` 로 최대 두 번 더 묻는다. 끝내 비어 있으면 빈 본문을 그대로(엔진이 '도착정보 없음'). 오류 · 못 받음도 같은 두 번 추가. 엔진 변경 없음.
- 오버레이: `ShellCore.ovlOn(v)` — 저장값이 "0"(사용자가 끔)이 아니면 켜짐(웹은 기본 꺼짐이었음). 읽는 곳 모두 교체(`ShellCore` 두 곳 · `RideService.updateOverlay` · `rsApply`). 실제로 뜨려면 '다른 앱 위에 표시' 허용이 필요 → 경로 확정 때 허용이 없으면 안내 창(`askovl`)을 이번 실행에 한 번 띄운다(`ovlHintOnce`, [설정하기] = 켬 + 권한 화면).
- 탑승 시트: 경로 확정 2.6초 뒤 `RideService.rsAct("open")` 한 번(`rsOpenSoon`) — 엔진이 20초 열어 둔다. 그 뒤는 웹처럼 도착 2분 전 자동 · 하단 탭 위로 쓸면 열림.
- 탑승 버튼 점검: 엔진 `ride-standby.js rsActs` 가 웹 `_rsPress`(1분 반 넘게 이르면 예약 · 방금 떠난 차 인정 · 시각 바닥/통과 시각 · 승차역 800m 밖이면 거둠 · 20초 되돌리기)를 이미 같게 옮겨 두었고 앱은 손짓과 진동만 한다 → 변경 없음.
- 시험: shell_native 48 통과(`ShellJvmTest` 에 busEmpty · ovlOn, 기본 기기 사실 `ovl:1`). 기기 시험 못 함.

## s184 (오버레이: 앱을 내렸을 때만 · 카드 높이 버그 · 웹 규칙 · 기본 꺼짐 복원)
- YJ 스크린샷(홈 위에 화면 높이만큼 늘어난 흰 카드: 칸 줄 + 남은시간 + [탑승] 줄) + "오버레이는 앱을 내렸을때 나와야지 / 크기나 규칙 작동방식 애니메이션이 웹과 달라".
- **카드가 화면 높이로 늘어나던 원인**: `Border`(경고 테두리 뷰)가 카드(WRAP_CONTENT)에 MATCH_PARENT 로 들어가는데 처음 VISIBLE 이고 `setMode(0)` 은 `m == mode` 로 바로 돌아와 GONE 이 안 됐다 → FrameLayout 이 그 뷰의 AT_MOST 높이(=화면)를 카드 높이로 잡았다. 고침: 처음 GONE + `onMeasure` 가 EXACTLY 일 때만 크기를 갖는다.
- **앱이 보이는 동안은 오버레이 창을 숨긴다**(웹 OverlayPlugin 과 같다 — 앱 안에서는 탑승 시트·경로 카드가 같은 줄을 그린다): `RideService.appFront`(ShellActivity onResume=true · onStop=false → `setAppFront` 가 창을 바로 맞춤), `updateOverlay` 가 `on && !appFront`. 앱 탑승 시트(`rsApply`)는 이제 오버레이 설정과 무관하게 항상 그린다.
- **기본 꺼짐 복원**: s183 에서 기본 켜짐으로 바꾼 것은 웹 결정(2026-10-03 YJ "처음엔 꺼 두기", `_ovlEnabled` = 저장값 '1' 일 때만)과 어긋나 되돌렸다 — `ShellCore.ovlOn(v) = "1".equals(v)`. 경로 확정 때 허용이 없으면 안내(`askovl`)는 이번 실행에 한 번(일부러 끈 "0" 인 사람에게는 묻지 않음), [설정하기] 가 켬 + 권한 화면.
- **웹 규칙 맞춤(`RideOverlay`)**: ① 접힌 알약은 1정거장 전(alert 1) · 새 추천(`row.at`)이 오면 저절로 펼치고(2정거장 전은 펼치지 않고 알약 둘레 무지개만 — 6초에 한 바퀴 `OvCore.spinMs(2)=6000`, 알약 반지름 15dp) 펼칠 때 맨 위로 옮겼다가 끝나면 원래 자리의 알약으로, 사용자가 접은 추천은 다시 안 펼침(`dismissedRecoAt`) ② 추천 줄 입장 연출: 캐릭터+줄 묶음이 오른쪽에서 1.15초(감속)로 들어오며 5° 숙이고 좌우 반전, 다 들어온 0.3초 뒤 줄 쪽으로 돌아서 동작 0.6배속(`RowView`, 55ms 간격으로 다시 그림 — 전엔 엔진 갱신 때만 프레임이 바뀌었다).
- **못 한 것(정직)**: 웹 플러그인(`OverlayPlugin.java`)의 원본 소스가 이 저장소에 없어 크기·위치 숫자는 HANDOFF 설명(카드 + 다섯 칸, 반지름 14/15, 추천 줄 62~68dp)에 맞춘 것이고, 밧줄(캐릭터→줄)은 그리지 않았다. 기기 미확인. 컴파일은 CI.

## s185 (탑승 시트 — 웹 `.rs-sheet/.rs-pill/.rs-undo` 숫자 · 움직임 그대로)
- YJ: "깃허브 ios레퍼런스에 웹데이터있잖아" — `ios-reference/index.html` 의 CSS/JS 숫자와 맞출 것. 엔진 변경 없음(엔진 `rsActs` · overlay.rs 값은 그대로).
- `RsCore`: 시트 83 · 되돌리기 53 · 알약 52dp, 단추 46(최소 폭 92, 환승완료 98), 알약 높이 38 · 오른쪽 14, 되돌리기 캡슐 39(가운데 정렬 · [되돌리기] 64). `heightDp(v, sheet)` 로 두 뷰가 일을 나눈다.
- `RsSheetView(ctx, sheetMode)` 재작성: 시트 뷰(하단 탭 **아래**, 위 둥근 20 · 윗선 · 손잡이 36×4 · 탈것 칸 42 둥근 13 · 금색 kick 12 · 노선칩 11 + 이름 16 · 금색→진금색 135° 단추 둥근 15 + 맥동 링 2초 · 막대) / 떠 있는 뷰(탭 **위**: 대기 알약 점 1.4초 · 되돌리기 캡슐).
- 움직임: 올라옴 0.46초 `cubic-bezier(.22,1,.36,1)` + 투명도 0.3초, 하단 탭이 시트 높이만큼 같이 올라가고(`html.rs-up .bnav`) 내려갈 때도 같이. 닫으면 오른쪽 아래(34%/64%)로 0.2배 줄며 사라지고 알약이 0.12초 뒤 0.4초로 떠오름(대기로 갈 때), 그 외엔 아래로 112% 내려감. 아래로 끌면 손가락을 따라 내려오고 36dp 넘게 놓으면 close, 아니면 원위치 0.2초.
- `ShellActivity`: `rsF`(탭 위) · `rs`(탭 아래, `setSibling(tabs)`), `rsApply` 가 둘 다에 값을 준다.
- 한계(정직): 기기 시험 못 함, 안드로이드 쪽은 CI 에서만 컴파일. 탈것 그림은 웹 `_RS_ICON` SVG 를 단순화한 도형. 시험: shell_native 51 통과.

## s186 (결과 카드 "탑승 안내 중" 박스 삭제 · 대기 알약 투명하게 본문 위에)
- YJ 스크린샷 2장: ① 경로 결과 카드의 "탑승 안내 중 / 승차 대기 · … " 박스 지우기 ② 대기 알약이 뜰 때 뒤(AI 승무원 칸)가 흰 띠로 가려짐 → 투명하게 뒤가 보이게.
- ① 엔진 `result.js` 에서 박스 노드(`t:'box'`, `r.ride.text`)를 뺐다(같은 줄을 탑승 시트가 보여 준다). 남는 건 [세부경로 보기][안내 종료][탑승]. `route-v2-worker.ascii.js` 재내장(`embed-shop.js`) · `ENGINE_VERSION` = `route-v2-2026-10-23s186`. **YJ가 할 일: 워커 파일을 Cloudflare 에 붙여 Deploy.** 시험 result_engine 83.
- ② 떠 있는 뷰(`rsF`)를 `root` 가 아니라 본문 칸(`holder`, 아래 정렬)에 넣어 자리를 차지하지 않고 본문 위에 투명하게 뜬다(알약 아래 14dp 가 하단 탭 위 간격). 알약·캡슐 자리 밖 터치는 `return false` 로 뒤 화면에 넘긴다. 지도 뷰가 나중에 들어오면 `bringToFront`. 시험 shell_native 52.

## s187 (버스 탭: "도착 정보 불러오는 중…"에 묶이던 것 · 아래 카드가 스프링으로 내려옴 — 엔진 변경 없음)
- YJ 스크린샷 2장(노선도 > 주변 정류장: 한 장은 모든 카드가 "도착 정보 불러오는 중…", 다른 탭에 갔다 오면 도착정보가 나옴) + "해당 탭에 있을 때 데이터가 오면 스프링처럼 아래로 나오면 좋겠다".
- 원인 추정(기기 미확인): 탭에 처음 들어올 때 도착정보 받기(`loadMapBodyFast` → `fetchBusNeed`)는 `partial=false` 라 **전체 정류장이 다 끝나야** 그렸다 — s183 에서 '비어 있음'도 두 번 다시 묻게 한 뒤로 한 곳이 느리면(최대 십수 초) 전체가 묶였다. 탭 복귀(`busRefresh` 빠른 길)는 먼저 온 곳부터 그려서 나왔다.
- 고침: ① `fetchBusNeed(..., partial=true)` — 먼저 온 정류장부터 바로 그린다 ② `NetPost.getBusArr` 의 '비어 있음' 재요청은 한 번(오류는 두 번 그대로) ③ `ScreenView.markBcards` 가 카드 열쇠별 마지막 y 를 기억해, 위 카드에 줄이 생겨 y 가 바뀌면(3초 안 · 1.5dp 넘게) 옛 자리에서 `spring()` 으로 미끄러져 내려온다(`Item.yo/yt`, `drawBcard` 의 `dy`). 새 줄이 위에서 내려오는 기존 스프링(s151/s158)은 그대로.
- 한계: 카드 자신의 아래 끝은 즉시 늘어난다(줄이 스프링으로 채움). 터치 영역은 실제 자리 기준. 기기 미확인.

## s188 (경로 확정 유지 · 설치 안내 가운데 팝업 · 미리 채우기 — 엔진 변경 없음)
- 경로 확정이 홈에 나갔다 오면 풀리던 것: `ShellActivity.reviveRide()` — 앞으로 돌아올 때(onResume)와 `pollRide` 가 탑승 서비스가 꺼진 걸 보면, 저장된 탑승 상태(`gdm_ride`/`saved`, 30분 안)로 서비스를 다시 켜고 결과 카드를 되살린다.
- 설치 안내(`askbat`·`asksam`·`askovl`)와 위치 안내(`locd`)는 웹처럼 가운데 팝업(바깥 .68 어둡게, 둥근 카드, 높이는 `onContentH` 로 `popResize`). 설정 쪽 전체 화면 시트는 그대로.
- 엔진(워커)이 안내 화면을 아직 모르면(s182+ 워커 미배포) 예전엔 '이미 물었다' 표시만 굳고 건너뛰어 오버레이 안내가 영영 안 떴다 → 이제 표시를 지우고(`askUnburn`) 이번 실행엔 더 두드리지 않는다(`setupNoEngine`). `K_SETUPV`="2" 로 이미 굳은 기기를 한 번 되돌린다. **워커를 Cloudflare 에 붙여넣어야 팝업이 보인다.**
- 탭 전환 빈 화면: 미리 받기는 이미 전 탭을 채운다. 추가로 `prefetchIfCold()` — 탭을 옮긴 1.5초 뒤 캐시에 없는 탭이 있으면(1분 간격) 미리 받기를 다시 돌린다.
- (s188 추가, YJ "경로확정이 계속 풀려 · 오버레이도 안 돼") 코드로 찾은 원인과 고침 — 기기 미확인:
  - 확정이 풀리는 길: ① 찾기 결과가 두 번 올 때(근사 → 전체) 확정 사이에 둘째가 `home.setRoute` → `routeId++` → `riding()` 거짓. → `postRoute` 가 `my == rideSeq && home.riding()` 이면 버린다(`rideSeq` = 확정한 찾기 번호). ② 서비스가 `running` 인데 첫 `liveRide` 가 비어 있는 틈에 `pollRide` 가 `setRide("")` → 첫 값 전엔 지우지 않는다. ③ 시스템이 서비스를 내렸을 때 → `reviveRide()`(4초에 한 번 · 6번).
  - 엔진 쪽 후보(손대지 않음): `ride-standby.js` 이탈 판정은 대기(`st.wait`) 중에도 `boarded:true` 로 돌려, 경로선 600m 밖에 15분(`offGiveUpSec` 900) 있으면 `done` → 서비스 종료 → 확정 풀림. 탑승 전엔 이탈을 보지 않게 하려면 `RideStandbyJ` 와 `ride-standby.js` 를 같이 고쳐야 한다.
  - 오버레이: 기본 꺼짐(`K_OVL` 비어 있음). 허용만 해 둔 기기는 켜기/끄기를 고른 적이 없어 막대가 영영 안 떴다 → `ovlAuto()` 가 허용돼 있고 값이 비어 있으면 켬("1")으로(온레줌 · 확정 때). 허용이 없으면 확정 때 `askovl` 팝업(엔진이 모르면 토스트).

## s189 (2026-10-25) 기본 브랜치 전환 · 웹↔네이티브 1:1 대조 · 탑승 전 대기 중 '이탈' 오판으로 확정이 풀리던 엔진 결함

- **기본 브랜치**: GitHub 기본 브랜치를 `native-shell` 로 바꿨다. `main`(웹 옛 줄, s83)은 지우지 않고 그대로 둔다 — 새 일은 모두 `native-shell`. 자동 갱신 3개(`refresh-holidays`·`refresh-subway-tt`·`watch-covered-tt`)는 결과를 `native-shell` 에 올리도록 바꿨다(기본 브랜치가 바뀌면 `main` 으로 올라가 엔진 데이터가 앱에 안 닿는다).
- **웹(`ios-reference/index.html`) ↔ 네이티브 대조 결과**: ① 화면 글자: 웹 UI 문자열 중 네이티브에 없는 것을 뽑아 하나씩 확인 — 남은 것은 죽은 코드(`gmPop` = 비어 있는 격자 노선도 팝업, `gmRouteSet` 호출자 없음)와 이미 통합된 흐름(배달앱 버튼 → 도착 팝업 통합)뿐이었다. ② 색: `ShellCore.palette` 가 웹 CSS 변수와 같다. ③ 움직임 수치: 탑승 시트 `.46s cubic-bezier(.22,1,.36,1)` · 알약 `.4s` + 지연 `.12s` · 점 `1.4s` 등이 `RsSheetView` 상수와 같다(이미 s169 에서 맞춤). **기기에서 눈으로 본 대조는 못 했다.**
- **고친 것(엔진 s189, 시험 `ride_standby` 42개 — 새 1개)**: `ride-standby.js` 의 이탈 판정이 `plan.boarded:true` 로 불러서, **아직 안 탄 대기 중(`st.wait` · `eta.boarded:false` · `notDeparted`)에도** 경로선 600m 밖을 걸으면 '이탈'로 읽혔다 → '경로를 벗어났어요' 알림 + 15분(`offGiveUpSec`) 뒤 `done` → 서비스 종료 → **경로확정이 풀림**. 역으로 걸어가는 사람은 당연히 경로선에서 멀다. 이제 대기 중엔 이탈을 보지 않고 `offOn/offAlertAt` 을 지운다(탄 뒤부터만 판정). 시험은 30분 걸으며 이탈 알림 0 · 종료 없음 · 상주 문구가 이탈이 아님을 확인(고치기 전엔 '안내 종료'로 실패).
- **같은 수정을 폰 안 자바에도**: `RideStandbyJ.java`(실제 기기의 5초 걸음은 이 자바가 돈다 — `RideLocal`)에 같은 `preBoard` 규칙을 넣었다. 서버 녹화본 `test/fixtures/ride_corpus.jsonl` 에 대기 중 걷기 4건을 더했고(`ride_local` 시험: 고치기 전 자바는 4건 다름, 고친 뒤 46건 모두 같음).
- **배포**: 워커 `engine/route-v2-worker.ascii.js`(ENGINE_VERSION `route-v2-2026-10-25s189`)를 Cloudflare 에 붙여넣어야 반영된다. 앱은 `RideStandbyJ.java` 한 곳이 바뀌었으니 CI(`build-shell.yml`)로 새 APK 를 받아야 폰에 반영된다. 기기에서 눈으로 확인한 것은 아니다.

## s190 (2026-10-25) 버스 정류장·경로 종류 전체 점검(실서버) · 경로 0건 이유 문구

- **무엇을 했나**: 배포된 엔진(s186→s189)에 브라우저로 직접 물어 실측했다(읽기 전용). ① 정류장: 전국 61곳+30곳 좌표로 서버 정류장 표(D1 `/bus-stops`)와 TAGO(`gildongmu-bus /tago` getCrdntPrxmtSttnList)를 비교. ② 경로: 23개 시나리오(수도권·부산·대구·대전·광주 지하철, 지방 버스, 장거리, 초단거리, 끊긴 지역)와 버스 많은 도시 16쌍(기본 vs `cs=1`).
- **정류장 결과**: 시·군 대부분은 두 출처 중 하나 이상에서 나온다. **둘 다 비는 곳은 강원 영동·산간**: 동해 · 삼척 · 평창 · 정선 · 화천 · 양구 · 인제 · 고성, 강릉(역 근처)·속초해변 일부 — TAGO 에 이 지역이 없고 D1 표에도 없다(양양은 D1 9건, 속초·영월·강릉시청은 D1 소수). 익산은 D1 0 이지만 TAGO 11. 서울은 TOPIS(TAGO 0 이 정상). 진주에서 TAGO 가 한 번 `resultCode 99(가용한 세션 없음)` — 일시 오류, 앱은 `/bus-tago`(키 2개) 보조 길이 있다.
- **경로 결과**: 지하철·버스·장거리 모두 정상 응답. 강릉·동해→삼척·평창→정선은 `warnings: 출발·도착 2.5km 안을 지나는 버스 노선이 없습니다` → 경로 0건(노선 자료 자체가 없음). 제주시청→서귀포시청은 `정류장 상한 도달(30000)` 로 직행 후보가 잘렸을 수 있고(환승 2번 83~89분), 서울 은평→송파도 상한. `cs=1`(복도 탐색)은 16쌍 중 대부분 같거나 ±몇 분이라 기본값으로 바꾸지 않았다(공항→성산만 116→107).
- **고친 것(엔진 `result.js`, 시험 +5)**: 경로가 0건일 때 네이티브는 '경로 정보가 없어요' 한 줄뿐이었다(웹은 운행 종료 안내·'경로를 찾지 못했어요'). 이제 `resNoRouteNodes` 가 응답의 `liveStat.subOff/svcOff(+svcOffList[].state · subFirstTrain)` 와 `warnings` 로 이유를 쓴다 — ① 밤: '지하철·버스 지금은 운행이 끝났어요'(버스만 전부 시작 전이면 '아직 운행 시작 전이에요') + 지하철 첫차 시각 + 버스 안내 ② 노선 자료 없는 지역: '이 지역은 아직 길 안내 정보가 없어요' ③ 그 밖: 웹 문구. 앱(Java) 변경 없음. 배포: 워커 `engine/route-v2-worker.ascii.js`(ENGINE_VERSION `route-v2-2026-10-25s190`)를 Cloudflare 에 붙여넣어야 반영.
- **고치지 못한 것(정직)**: ① 강원 위 지역의 정류장·노선 자료 — 공공 API(TAGO)에 없는 지역이라 데이터를 따로 들여와야 한다(후보: 국토교통부 '전국 버스정류장 위치정보' 파일 15067528 → D1 `bus_stops` 적재. 정류장 목록은 채우지만 도착 정보·경로는 여전히 없다). ② 정류장 상한(30000) 때문에 노선이 잘리는 것 — 올리면 D1 읽기·응답이 느려질 수 있어 실측 없이 바꾸지 않았다. 기기에서 눈으로 본 확인은 못 했다.

## s191 (2026-10-25) 서버 응답 속도 · 실시간 도착 조회 대기 줄임

- **실측(10개 도시, 처음 부르는 경우)**: 서버 계산 1~4초. 표(D1)는 80~320ms 뿐. 가장 느린 곳은 실시간 도착 조회 단계(0.6~3.2초)인데 실제로 반영된 정류장은 0~1곳 — 제주·대구는 약 3초를 쓰고도 반영 0곳이었다. 이미 불러 둔 경로는 서버 시간 0(캐시).
- **고친 것(워커 `route-v2-worker.ascii.js`, ENGINE_VERSION `route-v2-2026-10-25s191`)**: `LIVE_BUDGET_MS` 3500→2000, `LIVE_TIMEOUT_MS` 1500→1000. 제때 못 받은 정류장은 시간표로 대신한다(기존 동작 그대로). 전 시험 50개 통과.
- **배포**: Cloudflare route-v2 에 이 파일을 붙여넣어야 반영된다. 앱(자바) 변경 없음.
- **규칙 재확인(코드)**: 경로 확정 뒤에는 `RideLocal.step` 이 폰 안에서 시간표+GPS 로 돈다(외부 호출 없음). 서버는 `[탑승]` 때 시간표가 필요하면 `/ride-standby` 한 번, 안내문 `/reco-text` 는 탑승 전 최대 2번만 미리 받아 둔다. 자동 종료: 도착+180초, 탑승 뒤 경로 이탈 900초, 3시간 이상 갱신 없음.
- **열린 질문(YJ 결정)**: 탑승 뒤 이탈 900초 자동 종료를 '사용자가 취소하지 않는 한 계속'에 맞춰 없앨지.

## s192 (2026-10-25) 실시간을 3초 안에 · 서울 지하철 [탑승] 영점을 실시간 도착정보로 · 예상 구간 재조회 앞당김

- **YJ 요구**: 실시간을 못 받은 정류장·서울 지하철은 어떻게든 최대 3초 안에 받는다(웹 규칙) · 먼저 보여 주고 실시간이 오면 조용히 바꾼다(카카오·네이버 방식).
- **s191 되돌림(내 실수)**: 한 호출 1.0초는 느린 상위 응답을 시간초과로 잘라 8초 차단기(`LIVE_BRK`)를 더 자주 걸었다. 실측 진단(`liveDiag`): `queueRej` 22 · `staleMiss` 215 · `maxLiveMs` 3329 — 동시 6개 줄이 막혀 대기열에서 거절되고 응답은 3초대까지 걸렸다. 고침: `LIVE_BUDGET_MS` 3000 · `LIVE_TIMEOUT_MS` 2500 · `LIVE_CONC` 6→10. 그리고 `applyLiveWaits` 의 마감이 고정 1.5초(`setTimeout(res, LIVE_TIMEOUT_MS)`)여서 1.5~3초에 끝난 호출을 버리던 것을 남은 예산(`budgetLeft`)을 따르게 했다(총 3초 한도).
- **서울 지하철 실시간 = 중계가 '당겨 가는' 방식**: `/seoul` 은 값이 없으면 찾는 경로로 적어 두고 503 "relay pending" 을 주고, 중계(NCP `relay.js`)가 `POLL_SEC`(기본 8초)마다 목록을 가져가 채운다 → 첫 요청은 늘 빈손이었다. 고침(`worker/index.js` = **배포본(gentle-lab)에 이 수정만 얹은 파일** — 저장소 옛 사본보다 배포본이 75줄 앞서 있어 배포본 기준으로 맞췄다): `realtimeStationArrival`·`realtimePosition` 은 값이 없으면 `RELAY_WAIT_MS`(2.6초)까지 300ms 간격으로 D1 을 다시 봐 중계가 채우면 바로 돌려준다. **중계 서버 `POLL_SEC` 를 3(최소값)으로 낮춰야 효과가 크다**(8초면 2.6초 안에 닿을 확률이 낮다) — YJ 가 NCP 서버 환경변수로 바꾼다.
- **[탑승] 영점(엔진 `ride-standby.js`)**: 네이티브는 영점을 시각표로만 잡았다(웹은 `realtimeStationArrival` 의 `barvlDt`). 이제 `handleRideStandby` 가 시각표 조회와 동시에 `env.BUSAPI /seoul` 로 승차역 도착정보를 최대 `RS_LIVE_MS`(2.8초) 받고 `rsPickLive` 가 열차 한 대를 가린다: 호선(`subwayId`) 일치 · 방향 일치(`trainLineNm` 의 "○○행 - △△방면" 의 △△ = 우리 경로의 다음 역) · 진입·도착(0·1)은 지금 · 그 밖은 `barvlDt` 초 뒤 · 이미 출발(2)·시각 모름·12분 초과는 건너뜀. 받으면 `pressTT.liveMs` 로 시각표보다 먼저 쓰고(메모 '실시간 N초'), 못 받으면 시각표 그대로. 일찍 눌러 예약(`xPend`)이 되면 `xPend.lv` 에 적어 두었다가 확정 때 그 시각을 쓴다(폰 안 자바 `RideStandbyJ.xwait` 에도 같은 한 줄). 시험 `ride_standby` 46개(+4: 열차 가리기 · liveMs 우선 · 첫 승차 · 워커 HTTP 3초 한도).
- **예상 구간 재조회 앞당김(`route-follow.js`)**: 12·16·20초 → 3·6·10·15초(예상 구간이 남았을 때만, 엔진이 '나아졌다'고 할 때만 조용히 교체 — 이 구조는 네이티브에 이미 있다: `live=0` 빠른 응답 → 전체 → `retryEstimated`). 시험 14개 통과.
- **엔진 버전** `route-v2-2026-10-25s192`. 배포: route-v2 에 `engine/route-v2-worker.ascii.js`, gentle-lab 에 `worker/index.js` 를 각각 붙여넣는다.
- **하지 못한 것(정직)**: ① 경로 목록의 지하철 첫 구간 대기 시간을 실시간으로 조용히 바꾸는 것(버스는 `applyLiveWaits`; 지하철은 시각표가 경로 시간축에 이미 박혀 있어 구간 시간을 되짚어 바꿔야 한다 — 다음 단계) ② 서울 중계는 키당 하루 1,000건 한도라 `POLL_SEC` 를 낮추면 한도를 더 빨리 쓴다 ③ 실서버·실기기 미확인(서울 실시간은 중계 대기 상태라 이 환경에서 응답을 못 받아 봤다).

## s193 (2026-10-25) [탑승] 실시간 영점을 웹과 똑같이 — YJ: "네이티브화는 일단 무조건 웹과 100% 세부적인 것까지 일치"

- s192 에서 내가 임의로 정한 규칙을 웹(`fetchRealtimeArrival` · `_filterByDirection` · `resolveRealtimeDepartMs`) 그대로로 되돌렸다: ① 경로 `realtimeStationArrival/1/5/역명`(웹과 같은 경로 — 중계 캐시를 같이 쓴다; 역명은 끝의 '역'만 떼고 trim) ② 방향은 '방면' 글자 맞추기를 버리고 시각표가 정한 방향(`boardTable` 의 `dk` 상/하 → 상행/하행, 모르면 하행)과 `updnLine` 이 같거나 포함하는 열차, 하나도 없으면 전부 ③ `barvlDt` 가 가장 작은 열차 ④ `arvlCd` 0·1 이면 지금, 아니면 `barvlDt` 초 뒤(음수 0) — 호선 거르기·12분 한도·'이미 출발(2) 건너뛰기' 는 웹에 없어서 뺐다. 시험 `ride_standby` 46개(실시간 규칙 시험을 웹 규칙으로 다시 씀).
- 웹과 다른 곳(의도적, 둘): ⓐ 기다리는 시간 5초 → 2.8초(YJ 의 3초 한도 · 앱이 서버를 5초까지만 기다린다) ⓑ 서울 수도권 호선이 아닌 노선은 부르지 않는다(웹은 부르지만 답이 비어 시각표로 간다 — 결과는 같다, 호출만 아낀다). 알려진 약점(웹과 같음): 환승역에서 다른 호선 열차를 집을 수 있다(웹이 호선을 안 거른다) — 웹과 달라지는 것을 YJ 가 원치 않는다고 해서 그대로 뒀다.
- 재조회 간격(3·6·10·15초)은 엔진(`follow.retry`)이 정해 웹과 네이티브가 같이 따른다 — 둘이 어긋나지 않는다.
- 엔진 버전 `route-v2-2026-10-25s193`. route-v2 에 `engine/route-v2-worker.ascii.js` 를 다시 붙여넣는다(s192 를 이미 붙였어도 이 버전으로).

## s194 (2026-10-25) [탑승] 실시간 영점 — 웹과 같게 + 웹의 약점 보완 (YJ: "앱이라 다 똑같이 하고 약점은 개선해 · 100% 네이티브화, 웹은 데이터용으로만")

- **방침(YJ)**: 네이티브는 웹과 똑같이 하되 웹의 약점은 고친다. 웹(`ios-reference/`)은 데이터용 보관본 — 손대지 않는다.
- 규칙은 s193 그대로(방향 dk → 상행/하행 · 가장 작은 `barvlDt` · 진입·도착은 지금)이고, 웹의 약점 넷을 고쳤다: ① 호선(`subwayId`)이 다른 열차는 거른다(웹은 환승역에서 다른 호선 열차를 집을 수 있었다 — 우리 호선 열차가 없으면 시각표) ② 방향이 안 걸러질 때(2호선 내선·외선처럼 `updnLine` 이 상행/하행이 아닐 때)는 도착정보의 '△△방면'(= 경로의 다음 역)으로 가린다 ③ 이미 출발(`arvlCd` 2)한 열차는 쓰지 않는다(웹은 '지금'으로 잡았다 — 놓친 열차; 없으면 시각표의 '방금 떠난 차' 규칙) ④ 요청 건수 `1/5` → `1/20`(환승역에서 다른 호선이 5건을 채워 우리 호선이 빠지던 것).
- 웹과 다른 곳 전체 목록: 기다리는 시간 2.8초(웹 5초) · 수도권 호선이 아닌 노선은 부르지 않음 · 위 약점 보완 넷. 시험 `ride_standby` 47개(+1: 약점 보완 6건).
- 엔진 버전 `route-v2-2026-10-25s194` — route-v2 에 `engine/route-v2-worker.ascii.js` 를 다시 붙여넣는다.

## s195 (2026-10-25) [탑승] 실시간 영점 — 호선 번호표 바로잡음

- s194 의 호선 → `subwayId` 번호표를 웹의 두 표 중 틀린 쪽(`getSubwayIdByLine`)에서 가져왔었다. 웹의 실기기 확인값(`_RT_LINE2ID` · `_RT_ARR_LINE2ID`)으로 바로잡았다: 경의중앙 1063 · 경춘 1067 · 경강 1081 · 신림 1094 · 서해 1093 · 우이신설 1092 · 수인분당 1075 · 공항철도 1065 · 신분당 1077.
- 도착 정보가 없는 노선(인천1·2호선 · 김포골드라인 · GTX-A)은 표에서 뺐다 → 실시간을 부르지 않고 시각표로 간다.
- 시험 `ride_standby` 48개(+1: 번호표 시험). 전체 시험 통과.
- 엔진 버전 `route-v2-2026-10-25s195` — route-v2 에 `engine/route-v2-worker.ascii.js` 를 다시 붙여넣는다(s194 는 건너뛰어도 됨).

## s196 (2026-10-25) 승차 대기 중 실시간 재보정 — 웹 `_applyRealBoardTime` · `_boardNextDep` · `_htlResyncBoard` · `_htlWaitArrived` 를 앱으로 (YJ: "웹의 모든 기능은 네이티브로 다 앱에 옮겨야 해")

- **무엇이 빠져 있었나**: 웹은 경로를 확정한 뒤 승차역으로 가는 동안(그리고 기다리는 동안) 15초마다 '내가 탈 수 있는 다음 차'의 실제 도착(지하철 = 서울 실시간 도착정보 ↔ 시각표, 버스 = 정류장 도착정보)을 물어 열차·버스가 당겨지거나 밀리면 승차역 이후 모든 시각을 그만큼 옮겼다. 앱 엔진(`ride-standby`)에는 이 흐름이 없었다(`ride-eta` 의 `boardNext` 입력은 있었으나 아무도 채우지 않았다).
- **흐름(승차 대기 `st.wait` 중에만)**: 엔진이 응답에 `ask:{kind:'boardlive', body}` 를 실어 '지금 물어라'고 알린다 → `RideService.fetchBoardLive` 가 `POST /board-live` → 받은 답을 `RideCore.setBl` 이 들고 있다가 다음 걸음 요청의 `bl` 로 **한 번만** 싣는다 → `rsBlApply` 가 `eta.boardNext`(+`boardArriveMs`)로 적고 `ride-eta` 가 승차역 이후 시각을 옮긴다. **승차가 확정되면(감지 · [탑승] 누름) 증거를 지우고 더는 묻지 않는다 — 탑승 뒤 서버 요청 0 은 그대로.**
- **웹과 같은 규칙(숫자 그대로)**: 15초 간격 · 승차역에 닿은 첫 순간은 즉시 + 앞당김 허용 + 최대 90분 · 그 뒤 평소 30분 · 승차역 250m 안이면 앞당김 허용(밖이면 늦춤만) · 내가 역에 닿는 시각 = 지금 + 직선거리×1.25÷1.2m/s(역 근처면 지금) · 내가 닿기 전에 떠나는 차 제외(+30초) · 역에 닿아 예정 출발 −30초~+2분에는 다음 차로 밀지 않음 · 승차까지 20분 넘게 남으면 실시간 생략하고 시각표 · 실시간이 시각표와 4분 넘게 어긋나면 시각표 · 방향은 엔진 `nt.forward`(종착역) · 실시간 값은 앞당김도 허용.
- **서버 `POST /board-live`**(`ride-standby.js` 의 `handleBoardLive` · `rsBoardLive`): 지하철은 `realtimeStationArrival/1/20/<역>` 를 서울 중계(`/seoul`)로 받아(최대 2.8초) 고르고 시각표(`nt.boardTable`)와 맞춘다. 버스는 `fetchStopArrivalsAny`(경로 탐색이 쓰는 그 함수)로 정류장 도착정보를 받는다. 못 구하면 `ms:null` — 폰은 직전 값을 그대로 둔다. `handleFetch` 에 `/board-live` 한 줄을 넣었다.
- **웹의 약점 보완**: ① 버스는 번호가 **정확히 같은** 노선만(웹은 1·10·100 을 섞는 느슨한 비교) ② 버스 정류장은 경로가 아는 ID 를 그대로(웹은 출발지 둘레 정류장을 다시 찾아 이름이 같은 것을 골랐다) — 이를 위해 경로 응답 `subPath` 에 `boardCc`(도시코드)를 더했고 `ride-start` 가 첫 구간이 버스면 `cfg.bl={kind:'bus',i,cc,sid}` 를 싣는다 ③ 서울 도착정보를 20건까지(웹 10건) ④ [탑승]과 **같은 주소(1/20)** 로 받아 서울 중계의 캐시를 함께 쓴다(역마다 따로 받으면 서울 지하철 일일 한도 1,000건/키를 두 배로 쓴다) ⑤ 늦게 도착한 답(90초 넘음)·다른 정류장 답은 버린다 ⑥ 감지 유예(`wait.arrMs`)를 새 시각으로 따라간다(다음 차가 밀리면 8분 유예도 그만큼).
- **웹과 의도적으로 다른 곳(전부)**: ① 위치가 60초 넘게 없으면 묻지 않는다(웹은 렌더 때 계산해 둔 도착 예정 시각으로 대신했다 — 앱 엔진엔 그 값이 없다) ② 대기 모드가 아닌 여정(출발지가 수동이거나 대기 없이 시작)은 묻지 않는다(웹도 수동 출발지는 건너뛴다) ③ 환승 구간 대기(`xw`)는 묻지 않는다(웹도 첫 대중교통 노드만 보정한다) ④ 기다리는 시간 2.8초(웹 5초) · 수도권 도착정보 노선만(인천1·2호선 · 김포골드라인 · GTX-A 는 시각표).
- **자바 쌍둥이**: `RideStandbyJ.blTarget · blAsk · blApply · blClear`. `test/fixtures/ride_corpus.jsonl` 의 standby 답을 새 엔진으로 다시 녹화했고(다른 점은 `ask`·`state.bl` 뿐임을 확인) 질문·답 반영·앞당김·보류·탑승 확정·버스 9건을 더했다 — 자바와 서버 JS 가 27건 모두 숫자 끝자리까지 같다.
- **시험**: `ride_standby` 62(+14: 질문 간격 · 도보 ETA · 역 근처 · 도착 순간 · 보류 구간 · 위치 끊김 · 늦음/앞당김/한도 · 오래된 답 · 탑승 확정 뒤 0 · 되돌리기 · 서버 고르기 · 맞춤 · 버스 · HTTP) · `ride_start_engine` 44(+4) · `ride_local`(서비스가 서버를 부르는 곳은 시각표 · /board-live · 추천 문구 미리 받기 3곳뿐) · `ShellJvmTest`(RideCore 의 ask → 본문 · bl 한 번만 싣기). 전체 50개 통과.
- **기기·서버에서 아직 확인 못 한 것**: 실제 폰에서 15초 질문이 나가고 시각이 움직이는 것 · 서울 중계가 `1/20` 을 캐시해 두 번째 질문부터 즉시 답하는 것 · 버스 정류장 ID(`boardCc`) 로 TAGO 도착정보가 받아지는 것.
- 엔진 버전 `route-v2-2026-10-25s196` — route-v2 에 `engine/route-v2-worker.ascii.js` 를 다시 붙여넣는다(`/board-live` 와 `boardCc` 가 들어 있어 **붙여넣기 전에는 앱이 물어도 404 라 시각이 안 움직인다** — 오류는 없고 s195 와 같게 동작). gentle-lab 은 s192 에서 붙인 것 그대로다.

## s197 (2026-10-25) 경로 목록의 지하철 첫 구간 대기를 서울 실시간으로 조용히 교체 + 가속도 입력 제거

- **YJ 지시**: "계속 개선 및 웹과 모든 기능 100% 네이티브 맞춰줘" · "가속도는 의미없어 제거해".
- **웹 승차 추적 함수 대조(이번에 한 것)**: `_htl*`·`_pf*`·`_rs*`·`_pip*` 이름을 엔진·앱과 하나씩 맞춰 봤다. 엔진에 없는 것은 ① `_htlDriftCheck`(시각표가 확정 위치보다 2역 앞서면 재동기화) — 엔진 `ride-eta` 가 통과 증거로 뒤 시각을 밀어 같은 일을 하므로 따로 옮기지 않음 ② `_pfMotionFeed`/`_pfPulseFeed`(가속도 센서) — 웹에서도 2026-10-13 에 꺼 둔 기능이고 YJ 가 제거를 지시 → 아래 '가속도 제거'. 나머지(`_rsPressTrain/_rsPressVerify/_rsLateCheck/_rsAlightGps/_htlResyncBoard` 등)는 s196 이전에 엔진에 있다.
- **새 기능(엔진 `next-train-worker.js`)**: `/route-v2-app` 응답을 만들 때, 경로의 **첫 대중교통이 서울권 지하철**이면 승차역 `realtimeStationArrival/1/20/<역>`(중계 캐시 경로는 [탑승] 영점·`/board-live` 와 같다)을 최대 2.8초 받아 `ttWaitMs`(시각표 대기)를 **실시간으로 가린 열차까지의 대기**로 바꾼다. 가리는 규칙은 s196 `/board-live` 와 같은 함수(`rsBlLivePick`·`rsBlTable`·`rsBlReconcile`): 호선(subwayId) · 내 방향(`nt.forward`) · 내가 닿은 뒤(+30초) 가장 빠른 차 · 시각표 차와 4분 안이면 실시간, 아니면 시각표. 20분 넘게 먼 승차·예상 시각 모드(`baseMs` 가 지금과 10분 넘게 다름, `bf=1`, `live=0` 빠른 응답)·운행 종료 보정(`svcWarn.shift`)이 걸린 경로는 건드리지 않는다. 못 받으면 아무것도 안 바꾼다(시각표 그대로).
  - 동시 실행: 버스 `applyLiveWaits` 와 같은 때에 시작(`_subLiveP`)해 응답 시간이 더해지지 않는다. 경로 목록의 합계·도착 시각은 `rhead.js` 가 `ttWaitMs` 를 더해 만들므로 폰 쪽은 바꿀 게 없다(앱 코드 변경 없음). `_liveStat.subLiveN` = 실시간으로 바꾼 경로 수(진단).
  - 웹과 다른 점(알려 둠): 웹은 이 교체를 [탑승] 눌렀을 때 한 번만 했고 경로 목록은 시각표였다. 이번엔 YJ 요구("먼저 보여 주고 실시간이 오면 조용히 교체")대로 목록 단계에서 한다. 첫 구간만 — 환승 뒤 지하철은 시각표(그때엔 실시간 목록에 그 차가 없다).
- **가속도 제거**: 엔진 `posfusion.js` 의 `motion` 증거 통로(`self.motion`·`MOTION_CONF`·`{t:'motion'}` 입력·`fed.motion`)와 자바 쌍둥이 `RidePosFusionJ` 의 같은 부분을 지웠다. 네이티브는 처음부터 센서를 안 읽었고 이 통로에 먹이는 곳도 없어서 동작은 같다(옛 클라이언트가 `motion` 이벤트를 보내도 '건너뜀'으로 센다). GPS 속도로 정하는 `ride-track` 의 `motion`(버스 달리는 중/정지 표시)은 가속도가 아니라 GPS 라 그대로 둔다. 웹(`ios-reference`)의 센서 코드는 이미 꺼져 있고 웹은 데이터용이라 건드리지 않았다. `main` 브랜치의 `native/MotionPlugin.java`(Capacitor 센서 플러그인)는 이제 쓸 곳이 없다 — 지우고 싶으면 YJ 가 직접 지울 것.
- **시험**: 새 `test/next_train_live_first.test.js` 27개(대상 가리기 · 실시간 채택/시각표/방향/호선/4분/접근 도보/20분/지금 아닌 탐색/던지는 호출 · `ntAttachPath` 교체·버스 첫 구간·30분 초과·옛 값 지움·운행 종료 보정) · `posfusion_engine` 에서 motion 제거. 전체 시험 파일 통과. 워크플로 matrix 에 새 시험 추가.
- **엔진 버전** `route-v2-2026-10-25s197`. 배포: route-v2 에 `engine/route-v2-worker.ascii.js` 를 붙여넣는다(gentle-lab 은 그대로).
- **기기 미검증**: 서울 중계가 비어 있으면(첫 요청은 늘 빈손) 이 교체는 일어나지 않고 시각표가 간다 — 폰의 빠른 응답(live=0) 뒤 전체 응답(live)이 중계가 채워진 뒤에 오면 교체된다. `liveStat.subLiveN` 으로 확인할 수 있다.

## s198 (2026-10-25) 오버레이·알람을 웹과 100% 맞춤 — 하이라이트 래치 · 환승 칸 대기 · 진동 · 위치 저장 · 알약 글

- **YJ 지시**: "오버레이 및 알람부분도 100% 맞춰야해. 모든 계산은 엔진이 앱은 그림만 그린다는 규칙 지키고."
- **대조한 것**: 웹 `_ovlAlertLevelRaw`·`_ovlXferCell`·`_ovlLines`·`_vibeAllowed`·`_fireTransitAlert` 와 `OverlayPlugin.java`(웹 때 오버레이)를 엔진 `ride-standby.js` 의 `rsOverlay`·`rsRows`, 앱 `RideOverlay`·`OvCore` 와 한 줄씩 맞췄다. **알림(rsAlerts / ride-alert)은 이미 같았다**(환승2·환승·도착2·도착1·도착 · 한 번에 가장 급한 하나 · 분 문구 규칙). 하차 추천 줄의 보임 창(7분 전~30초 뒤 · 25분 묵음 · 30초 붙잡기)도 숫자가 같아 바꾸지 않았다.
- **엔진(`rsOverlay`)에 새로 넣은 것** — 자바 쌍둥이 `RideStandbyJ` 에도 똑같이:
  1. **하차·환승 하이라이트 단계 래치** (`rsOvlLevel`, 상태 `st.ovlLatch`): 타고 있는 구간(승차 대기·환승 대기가 아니고 차량 노드 위)의 하차 대상까지 남은 정거장 `rem` → 2 → 2, 1 이하(0 포함) → 1. 뒤에 더 탈 구간이 있는 **환승역은 2정거장 전을 알리지 않는다**(환승은 1정거장 전부터). 한 번 켜진 단계는 2→1 로만 바뀌며 **내린 뒤 걷는 동안·환승 대기 동안 유지**, 다음 구간 승차가 확인되면(탑승 기록 `rsDone` · 통과 증거 · 진행도) 풀려서 새 구간에서 다시 계산, 마지막 구간이면 하차 노드를 지날 때 푼다. 옛 엔진은 환승역을 지나는 순간 꺼졌다.
  2. **`pre`(알약 깜박임)** 는 단계가 0 일 때만, 타고 있는 구간이 마지막일 때만. **내릴 준비 줄(getoff)** 은 래치된 '마지막 구간 1정거장 전' 기준(`finLv`)으로 — 환승역 1정거장 전에는 안 나온다.
  3. **환승 칸 대기** (`rsXferCell`, `overlay.xfer`): 환승 탑승 시트(board/wait)가 떠 있는 동안 현위치 칸(`cur`)이 환승 걷기 칸(없으면 환승 직전 역)으로 가서 기다리고 `moving` 은 꺼진다. 줄 글(`line1`)은 원래 현위치 기준 그대로(웹과 같다).
  4. **진동 신호** `alertVibe`: 단계 > 0 이고 설정(`cfg.allowed`)이 허용(마지막 구간 `near_arrive` · 환승 `transfer`)일 때 true. `alertAt` 은 단계가 켜지거나 바뀔 때만 갱신.
  5. **알약 글** `pillTxt`: 탑승 대기면 `대기 · 탈 것`, 탄 뒤엔 `현위치 · HH:MM 도착`(이동 중이면 `다음역(이동중)`). 예전엔 앱이 이 글을 스스로 골랐다.
- **앱(`RideOverlay`·`OvCore`) — 엔진 값을 그리고 손짓만 받는다**:
  - **진동**: 새 `alertAt` 에서 `alertVibe` 가 true 면 한 번(20초 지난 묵은 경고는 안 울림) — 1정거장 전 `0,300,100,300,100,300` · 2정거장 전 `0,400,150,400`(웹과 같은 무늬). *웹과 마찬가지로 알림 진동과 따로 한 번 더 울린다.* 겹치는 게 싫으면 엔진 `rsOverlay` 의 `vibe` 한 줄만 `false` 로.
  - **위치·접힘 저장**: 웹 때와 같은 `overlay_pos`(`y`·`px`·`pill`). 알약은 가로로도 끌 수 있다(펼친 카드는 폭이 화면 가득이라 세로만 — 웹은 폭이 좁아 가로로도 끌었다: **알려 둔 차이**).
  - **경고로 저절로 펼침**: 웹 `applyMode` 그대로 — 알약 위치(가로·세로)를 기억해 맨 위(0, 36dp)로 갔다가 끝나면 돌려놓음. **접은 경고(`dismissedAlertAt`)·추천은 다시 안 펼침.** 옛 앱은 1정거장 전엔 접지 못하게 막았는데 웹은 접을 수 있어 웹대로 바꿨다.
  - **스프링(520ms, 넘쳤다 안착)**: 모드가 바뀔 때. **관성 스크롤**(떼는 속도 × 0.38칸, 320~1200ms) · 10초 뒤 현위치로 **380ms 부드럽게** 복귀. 현위치 점 맥동 650ms · 알약 깜박임은 카드 전체 1→0.28(650ms). 무지개 테두리: 2.5dp · 웹 색 9개 · 1정거장 전 1.1초(옛 앱 1.4초) · 2정거장 전 6초. 알약: 점(달리는 중 파랑 · 그 밖 주황) + 12sp 굵게, 폭 화면의 72%.
  - **웹과 다르게 둔 것(이유)**: ① 웹의 `STALE_MS`(6분 갱신 없으면 숨김)·`rebuildIfResized`(접힘 화면 크기 변화)는 웹이 5초마다 밀어 넣던 구조 때문이라 필요 없음 — 네이티브는 서비스가 5초마다 엔진을 부르고 창은 MATCH_PARENT 라 화면이 바뀌면 저절로 맞는다. ② 웹의 '손잡이'(탑승 줄이 hidden 일 때 아래 작은 막대)는 없음(아래로 쓸면 열림).
- **시험**: 새 `test/ride_overlay_level.test.js` 7개(환승 래치 · 환승/최종 진동 설정 · alertAt 갱신 · 환승 칸 대기 · 래치 해제 · getoff 줄 · 승차 대기 중 0). `ride_standby.test.js` 의 진동 기대값(`alertVibe` 항상 false)을 웹 규칙으로 바꿈. `shell_native.test.js` s198 소스 점검 + s184 점검 문구 갱신, `ShellJvmTest` OvCore 읽기. **녹화본 `test/fixtures/ride_corpus.jsonl` 에 오버레이 시나리오 64건을 더했다**(환승 래치 · 환승 칸 · 진동 설정 끔) — 자바 쌍둥이와 서버 JS 가 standby 91건 모두 숫자 끝자리까지 같다. CI 시험 목록에 새 파일 추가.
- **엔진 버전** `route-v2-2026-10-25s198`(`ride-standby.js` → 워커 `sync-module`). 배포: route-v2 에 `engine/route-v2-worker.ascii.js` 를 붙여넣는다. 앱은 CI 가 만든 APK.
- **기기 미검증**: 이 환경엔 android.jar 가 없어 `RideOverlay` 는 CI 컴파일이 첫 검증이다. 진동·스프링·관성 스크롤·접힘 저장은 실제 폰에서 봐야 한다. 오버레이 권한이 꺼져 있으면 창 자체가 안 뜬다(사용자 기기 설정).

## s211 (2026-10-26) 캐릭터 몸체 3D 다듬기 (시트 전부 다시 렌더)

- 원본 2D 그림과 나란히 놓고 몸체 약점을 고쳤다. 모델은 `tools/chars3d/models.js`(렌더 도구), 결과는 `assets/chars3d/*.webp`.
- 돌솜·뽀푸: 구슬 사슬 다리 → 허벅지~발목이 매끈히 가늘어지는 관 다리 + 털뭉치(푸들 다리), 몸통은 가슴·허리·엉덩이 세 타원의 배 모양, 털 요철을 더 잘게(머리 그림에도 약하게), 귀 뭉치를 줄여 몸통이 덜 뚱뚱해 보이게.
- 러블: 다리/꼬리 관의 면 방향(winding) 버그로 안쪽이 보이던 것 수정(음영이 제대로 나옴), 귀 밑동이 머리 밖으로 튀어나와 각져 보이던 것을 안쪽으로.
- 챙챙: 머리·몸이 구슬 쌓은 모양 → 목·몸·엉덩이가 이어지는 물방울 모양, 꼬리는 얇은 칼날 → 두툼한 잎 모양, 얼굴 그림 경계가 어색한 것 완화.
- 술: 몸 볼륨 키우고 가슴·등에 깃털 비늘(겹쳐 붙인 납작 타원), 목 둘레 흰 깃, 꽁지 깃 길게. 앉은 자세에서 날개가 앞뒤로 삐죽 튀던 것을 몸 옆에 접어 붙이게 수정.
- 두덩: 발톱을 조금 굵게.
- 카메라·바닥줄은 기존 `fr/meta_all.json` 값 그대로 고정(FIXV)해서 앱 상수(`SceneModel`·`RunnerCore` 등)는 바뀐 게 없다. 바닥줄(bottomRow)은 기존과 같거나 1px 안쪽. 6종 모든 프레임에서 칸 가장자리 잘림 없음.
- 다시 뽑은 것: 걷기 시트 6 + 두덩 등장 시트 + 자세 시트 6. 크기 합계 약 800KB(전과 비슷).
- 주의(편차 보고): 웹 기준본 `ios-reference/chars3d` 는 고정이라 그대로 → 앱 그림이 웹과 바이트가 다르다(의도). `test/scene_native.test.js` 의 "원본과 같다" 비교를 "칸 배치(1024 폭·256 배수 높이)·형식" 확인으로 바꿨다.
- 확인은 오프라인 렌더 이미지와 CI 컴파일/JVM 시험까지. 실기기에서 보는 것은 아직 안 함.
- 남은 약점: 러블 귀 밑동 미세한 각, 챙챙 얼굴의 머리 위 번짐(원본 그림의 하이라이트), 술 날개가 얇은 판 모양.

## s227 (2026-10-26) 다른 워커에도 API 남용 방어 (게시판 · 버스 · 음식 · 쇼핑 · 중계) + route-v2 s227
- **같은 모듈을 재사용**: `engine/guard.js`(판정) + `engine/guard-worker.js`(연결부). 종류별 통(`light`/`heavy`/`write`/`admin`)에 `write`(글·댓글·채팅 쓰기, 20개 버스트 · 분당 30개)를 추가했고, `gdDecide` 가 `o.cls`('free' 면 통과)·`o.cfg`(종류별 크기 덮어쓰기)를 받는다. `guardEnter(request, env, opt)` 의 `opt = { cls(path, method), cfg, heavyMax }`.
- **내부 호출은 검사하지 않는다**: `CF-Connecting-IP` 가 없는 요청(서비스 바인딩으로 엔진이 중계 gentle-lab 등을 부르는 호출)은 통과. 바깥에서 오는 요청에는 클라우드플레어가 항상 붙인다. route-v2(s227)에도 같은 규칙 적용.
- **도구**: `node tools/guard-wrap.js`(`--check` 는 최신 여부만) — `workers/src/<이름>.js`(배포된 원본, 한 글자도 안 바꿈)에 ASCII 방어 블록을 넣고 마지막 `export` 한 줄만 `export default gdWrap(...)` 로 바꿔 `workers/guarded/<이름>.js` 를 만든다. **결과 파일 전체가 ASCII**(비 ASCII 는 `\uXXXX` — 문자열·정규식·주석 모두 같은 뜻, 구문 트리 비교로 확인; 원본 `workers/src` 는 그대로). 종류 분류와 한도는 도구 안 `PROFILES`. 시험 `test/guard_workers.test.js`(33건: 최신 여부 · 원본 보존 · ASCII · 정상 통과 · 매크로 429 · 공유 IP 분리 · 내부 호출 통과 · `/relay/*` 면제).
- **워커별 분류**: bus — `/tago` heavy(버스트 80 · 4/s) · `/usage*` admin. food — `/food` `/health` heavy · `/cells/report` write · `/admin/*` admin(30 · 0.5/s, 토큰은 원래대로) · 나머지 light(120 · 10/s, 길찾기 엔진이 서버에서 `/app-config` 를 부르므로 넉넉). shop — 전부 light(200 · 20/s). board-writer — 모든 POST write · `/gen` `/post/delete` `/reports` admin · `/newsfeed` heavy · 읽기 light(80 · 6/s). gentle-lab — `/tago` `/seoul` `/kakao-local` `/bus-stops` heavy(60 · 3/s) · `/admin/*` admin · `/relay/*` 면제(한국 중계 서버 + 토큰) · 나머지 light.
- **주의(출처)**: `workers/src/bus.js`·`food.js` 는 대시보드 배포본을 읽어 **옮겨 쓴** 것(구문 검사 통과, 동작 변경 의도 없음). board-writer·gentle-lab·shop 은 배포본 파일을 그대로 저장. gentle-lab 은 저장소 `worker/index.js` 와 배포본이 조금 다르다(배포본 기준으로 감쌌음). 쇼핑 서버는 `xlsx-to-shop.py` 로 다시 만들면 방어가 사라진다 → 다시 만든 뒤 `workers/src/shop.js` 를 갈아 끼우고 `node tools/guard-wrap.js`.
- **한계**: 인스턴스별 계산(분산 공격은 `GDM_RL` 바인딩 필요 — 이 워커들은 `env.GDM_RL` 있으면 한 번 더 건다) · 공공 API 일일 한도 소진 시 단계적 축소는 없음 · 기기 번호가 같은 곳에서 계속 바뀌면(120개/분) 번호 무시 · 새 앱 이전 버전은 IP 기준.
- **배포**: 대시보드에서 각 워커에 파일 전체 붙여넣기 + Deploy. 문제가 생기면 Cloudflare 배포 기록에서 직전 버전으로 되돌리기.

## s226 (2026-10-26) API 남용·매크로 보호 (엔진 `route-v2-2026-10-26s226` + 앱)
- **원칙(YJ)**: 서비스 과부하 방지, 사용자는 불편 없게. 보통 사용자는 걸리지 않는 넉넉한 한도 + 걸려도 앱이 조용히 한 번 다시 보낸다.
- **구조**: `engine/guard.js`(순수 판정 gdDecide) + `engine/guard-worker.js`(연결부 guardEnter) → route-v2 워커에 `GUARD ENGINE` 블록으로 내장(`fetch` 맨 앞 · finally 에서 done). 연결부는 어떤 오류도 통과시킨다(fail-open).
- **통(토큰 버킷, 인스턴스별)**: 가벼운 화면 cap60 · 4/s, 무거운 조회(길찾기·도착·AI 문구·지도 등 `GD_HEAVY_PATHS`) cap40 · 2/s, 관리/진단 주소(`GD_ADMIN_PATHS`) cap5 · 분당 5, IP 전체 cap600 · 30/s. `/screen/batch` 는 3칸. OPTIONS 는 공짜.
- **기기 번호**: 앱이 설치 때 만든 무작위 번호를 `X-Gdm-Id` 로 보낸다(`GdmApp.loadIid` → `NetPost.iid`, 위젯 포함). 통 키 = IP|번호 → 이동통신 공유 IP(CGNAT) 사용자끼리 안 섞임. 한 IP 가 1분에 번호 120개 넘게 바꾸면(우회) 번호 무시 + 한도 절반.
- **차단**: 30초 안에 한도 8번 넘으면 60초 차단, 반복 시 2배씩 최대 10분. 차단은 풀리면 정상.
- **관리 주소**: `env.ADMIN_KEY`(비밀값) 등록 시 `x-admin-key` 헤더 또는 `?k=` 없으면 403, 미등록이면 분당 5회 제한만. 비밀값은 YJ 가 직접 등록.
- **붐빔**: 무거운 조회가 인스턴스당 동시 64 넘으면 대기 없이 503 + Retry-After 2.
- **선택 2차**: Cloudflare 속도 제한 바인딩 `GDM_RL`(`.limit({key})`)이 있으면 IP|종류로 한 번 더(분산 공격 대비) — YJ 가 대시보드에서 추가. 없으면 건너뜀.
- **앱**: `NetPost.send` = `sendOnce` + 429/503 이고 Retry-After ≤3초면 0.3~3.7초 뒤 한 번만 다시(사용자에겐 안 보임). 오래 차단(수십 초)이면 기다리지 않고 그대로 반환. 기존 `rateLimited`(40/10초, /route-v2*·/warm)도 IP|번호 키로 유지.
- **정직한 한계**: 인스턴스별로 세므로 여러 인스턴스로 흩어진 대규모 분산 공격은 `GDM_RL`/Cloudflare 쪽 방어가 필요. WAF 규칙은 workers.dev 주소에는 적용 안 됨(커스텀 도메인이면 가능). 다른 워커(board-writer·gildongmu-bus·food·shop·gentle-lab)는 이번 범위 밖. 공공 API 일일 한도(TAGO 50만, 서울버스 1만) 소진 대비 단계적 축소는 미구현. 옛 앱(번호 없음)은 IP 기준으로만 센다.
- **시험**: `test/guard_engine.test.js` 30개(정상 사용 통과·버스트·매크로 429+Retry-After·단계 차단·공유 IP 분리·번호 위조·관리 주소·워커 연결·GDM_RL·fail-open), `ShellJvmTest`(Retry-After·retryable·iidOk), `shell_native` s226. 전체 통과.
- **배포**: 워커 s226 붙여넣기 + APK. (선택) `ADMIN_KEY` 시크릿, `GDM_RL` 바인딩.

## s225 (2026-10-26) 점검: 하차 추천 · 마커 이동 (엔진 `route-v2-2026-10-26s225` + 앱)

- **YJ 요청**: ① 오버레이 도착 전 추천(맛집·카페·쇼핑)이 시간대별로 맞게 나오는지·애니메이션 정상인지. ② 경로 확정 후 마커가 튀지 않고 경로대로 가는지·웹 보완 사항이 다 들어왔는지.
- **① 점검 결과(정상)**: `arrRecoWhen`/`recoAlert` 를 새벽·아침(7~10)·점심(10~17)·저녁(17~19)·야식(19~21)·쇼핑(21~)·심야(없음)로 돌려 시간대·종류(cafe/food/shop)·오버레이 줄(`ad`)·버튼 이름(맛집/쿠팡)이 맞게 나온다. 오버레이 줄은 1.15초 입장(감속) → 0.3초 뒤 돌아서기, 캐릭터 6종 에셋·`RecoGo` 열기 확인.
- **① 고친 것**: 탑승 전에 받아 둔 추천 글이 '하차 7분 전'·'도착 예정 HH:MM'을 받아 둘 때 값으로 그대로 띄웠다(2분 남았는데도 7분 전). `RideCore.freshenReco` 가 터진 시점의 남은 분(1~7)·도착 시각으로 고쳐 `RecoNotify.sendCached` 가 쓴다(`RideService.fireReco` 가 본문에서 arrMs·nowMs 를 읽어 넘김). 가게·문구는 그대로. JVM 시험 2줄.
- **② 점검 결과**: 폰 안 엔진(Java 포트)은 서버 엔진 녹화 답과 같다(ride_local 3). 대기 모드 시뮬 84건 통과 — 마커(현위치 칸) 평균 오차 0.05칸, 최대 1칸. `standby_sim.js` 의 '이탈 후 done 있어야 함' 기대는 10/26 지시(확정은 사용자가 끝내거나 도착할 때까지 안 풀림)와 어긋나 있어 '이탈해도 끝나지 않아야 함'으로 바꿨다(15건 → 0).
- **② 고친 것 둘**: (a) `ScreenView.syncMk` 역주행 가드 — 노이즈 GPS(40m)에서 역에 서 있을 때 마커가 0.05~0.2구간 되돌아가던 것(시뮬 17/84 시나리오)을 반 구간 이하의 뒤로 가기는 두 번까지 무시, 세 번 이어지면 받아들인다(웹 `_markerMaxProg` 대응). (b) **승차 대기 마커**: 엔진이 `state.wait` 를 주는데 홈 카드 마커로는 안 가서(`resLiveFacts` 가 `w:null`) 탑승 지점 대기 중에는 마커·'대기 중 · 120m' 배지가 안 보였다. `RideCore` 가 `state.wait`(노드 · 좌표)와 마지막 위치로 `lv.wait:{i,d}` 를 만들고 `result.js resLiveFacts` 가 `w:{d}`·마커를 그 노드에 놓는다(주황 맥박).
- **남은 것(알림)**: 마커 이동은 5초마다 3초 이어가기라 정지-이동이 보이는 거친 느낌은 남아 있다(웹 매 틱 이동보다). 엔진 `RTRK_MK.ms` 를 5000 으로 올리면 이어지지만 이번엔 안 바꿨다. 받아 둔 추천은 탑승 전 한 번뿐이라 받기 두 번 실패하면 그 여정엔 추천이 없다(서버 요청 0 규칙).
- **배포**: 워커 s225(result 블록) 붙여넣기 필요(대기 마커). 나머지는 APK.
- **시험**: result_engine 102, shell_native 69(JVM 새 5줄), standby_sim 84/84.

## s224 (2026-10-26) 밀어서 카테고리를 옮길 때 위 칩 줄이 따라가기 · 쇼핑 탭도 좌우 밀기 (앱만, 엔진 변경 없음)

- **YJ 요청**: ① 좌우로 밀어 카테고리(호선·뉴스 분류)를 옮기면 위쪽 칩 줄도 켜진 칩을 따라 같이 움직이게. ② 같은 좌우 밀기 카테고리 이동을 쇼핑 탭에도.
- **① `ScreenView`**: `slideNext` 로 넘어온 화면이면 `followChip` 을 켜 두고, `relayout` 뒤 `followOnChip()` 이 켜진 칩(`it.on`)을 칩 줄 가운데로 `flingX.startScroll`(260ms)로 옮긴다. 새 화면이 올 때 `scrollX` 를 0으로 되돌리지 않게(`if (!followChip) scrollX = 0f`) — 처음으로 튀었다가 다시 가는 일 없음. 칩 줄이 화면보다 짧으면(가로 밀림 0) 아무것도 안 함.
- **② `ShellActivity.commSwipe`/`canSwipe`**: 쇼핑 탭이면 `body.chipActs` 의 카테고리 칩을 한 칸씩(오른쪽으로 밀면 이전 · 왼쪽으로 밀면 다음), 양 끝에서 멈춤. 고르는 행동은 칩 탭과 같은 `cat`.
- **시험**: `shell_native` 69(새 s224 두 줄 + s199 canSwipe 식 갱신).
- **기기 미검증**: 칩 줄 따라가기 느낌(가운데 맞춤이 과한지) · 쇼핑 카드 위에서 시작한 밀기가 잘 먹히는지.

## s223 (2026-10-26) 홈 카드 탑승 버튼 제거 · 오버레이 첫 위치 맨 위 · 상태표시줄 검정 · 응원문구 상하 여백 (엔진 `route-v2-2026-10-26s223` + 앱)

- **YJ 요청**: ① 경로 확정 뒤 카드 오른쪽 [탑승] 버튼은 하단 알약 버튼과 중복 → 없앰. ② 오버레이는 처음에 화면 맨 위. ③ 앱 실행 시 상태표시줄 검정. ④ 맨 위 응원문구 상하 여백을 같게(하단 기준으로 상단을 줄임).
- **① 엔진 `result.js`**: 탑승 중 버튼 줄은 [세부경로 보기][안내 종료] 두 칸만(`resSlotNode` · `rh.slot` 은 그대로 둠 — 다시 쓸 때를 위해). 시험 갱신(result_engine 100).
- **② `RideOverlay`**: 기본 y = 0(전엔 36dp), 알림으로 펼칠 때 맨 위도 0. 저장 키를 `y` → `y3` 로 바꿔 예전에 끌어 둔 위치는 버리고 맨 위부터 시작(이후 끌면 새 키에 저장).
- **③ `ShellActivity.applyTheme`**: `setStatusBarColor(0xFF000000)` + 밝은 상태표시줄 플래그 해제(흰 아이콘). targetSdk 34 라 색이 적용된다.
- **④ 엔진 `hdr.js`**: marq pad `[8,14,8,14]`(L,T,R,B) → `[8,8,8,9]` — 줄 높이 43dp 안에서 글자가 가운데에 온다(전엔 위 여백이 아래보다 컸음).
- **배포**: 워커 `route-v2-2026-10-26s223` 붙여넣기 필요(①④). ②③ 은 APK 만으로 적용.
- **기기 미검증**: 오버레이 맨 위가 상태표시줄 시계와 겹쳐 보이는지(NO_LIMITS 라 y=0 이 화면 맨 끝) · 응원문구 가운데 정렬 느낌.

## s222 (2026-10-26) 긴 경로에서 탑승 안내가 시작하자마자 끝나던 것 고침 — 저장본 문자열 8천 자 한도 (앱만, 엔진 변경 없음)

증상(YJ): 경로 확정 → [안내 종료] 로 바뀐 채 유지되는데 하단 탭 [탑승]·알약 대기·오버레이가 전혀 안 나온다(= `home.riding()` 은 참인데 `RideService.liveRide` 가 안 올라옴, s215 의 '확정 유지'가 가린 상태). 운영 워커(s218)에 같은 경로로 `/ride/start` · `/ride/buspick` · `/ride-standby` 를 직접 보내 본 결과 모두 정상(done=false, state 정상) → 서버 문제 아님, 폰 안 `RideService` 5초 걸음(`RideLocal.step` → `RideCore.onStep`)이 값을 못 내거나 서비스가 안 뜨는 쪽. 하단 토스트를 없앤(s216) 뒤라 실패가 화면에 안 보인다.
- 진단 추가: `RideService.stepRunnable` 이 `resp==null`·`onStep ok=false`·예외를 오류 기록에 `RIDE_STEP …` 으로 남긴다(같은 까닭은 한 번만, `diagOnce`). `ShellActivity.rideCommit` 이 `RIDE_START <까닭>` 과 서비스 켜기 예외를 기록. 설정 > 오류 기록에서 `RIDE_LOST` · `RIDE_END` · `RIDE_STEP` · `RIDE_START` 줄을 본다.
- **원인 확정(YJ 오류 기록 `RIDE_END no-saved` @ `RideService.onStartCommand`)**: 저장본 복원이 null. `RideCore.save` 는 탑승 상태 JSON 을 **문자열 값으로** 저장본에 넣는데, `ScreenCore.parse` 의 문자열 한도가 `MAX_STR*4 = 8000자`라 긴 경로(역 40개 이상 → 상태 1만 자↑)의 저장본이 '문자열이 너무 길다'로 읽히지 않아 `restore` 가 null → 서비스가 시작하자마자 `no-saved` 로 끝났다(확정 잠금은 s215 로 유지되지만 값이 없어 탑승 버튼·알약·오버레이가 안 나옴). 짧은 경로(예: 두정 짧은 구간)는 8천 자 아래라 멀쩡했다 — 인천→수원→두정, 인천→도봉산처럼 긴 경로에서만 터진다.
- **고침**: `ScreenCore.parseSaved`(앱이 스스로 저장한 글 전용, 문자열 한도 = 전체 크기 한도 3MB) 추가 → `RideCore.restore` · `HomeCore.restoreRide`(결과 카드 저장본, 17KB 경로 원본이 문자열로 들어 있어 같은 문제) 가 사용. 화면 JSON 파서는 그대로. 시험: `ShellJvmTest` 120역(1만 자↑) 저장·복원.

## s221 (2026-10-26) 구간 문장 형식 변경 (엔진 `route-v2-2026-10-26s221`, 앱 변경 없음)

YJ 요청: `테크노파크에서 인천1호선 탑승 후 원인재 하차. (00분 소요)` 형식. `home-brief.js` compact 구간 줄 = `A에서 노선 탑승 후 B 하차. (N분 소요)` / 버스 `A에서 146번 버스 탑승 후 B 하차. (N분 소요)` / 장거리 `(출발, 도착, 소요)`. 마지막 줄은 날씨+옷 추천 그대로. **CI 교훈**: GitHub 웹 업로드는 `FormData` 문자열 값을 쓰면 브라우저가 줄바꿈을 CRLF 로 바꿔 올려 워커 내장 사본 시험이 전부 깨진다 → 직접 만든 multipart 본문(Blob, 줄바꿈 LF)으로 올릴 것. 그리고 워커가 날씨를 직접 받게 되어 hcards 시험의 첫 비교는 fetch 를 막아(오프라인) 한다.

## s220 (2026-10-26) 구간별 한 줄에 소요시간 추가 (엔진 `route-v2-2026-10-26s220`, 앱 변경 없음)

YJ 요청: 구간별 문장 끝에 `(00분 소요)` 를 구간마다 붙임. `home-brief.js` compact: `A에서 2호선을 타고 B에서 내려요. (12분 소요)` / 버스 `(9분 소요)` / 1시간 넘으면 `(1시간 5분 소요)` / 장거리 `(10:46 출발, 13:50 도착, 3시간 4분 소요)`. 소요 분은 hcards 가 넘기는 구간 `min`(없으면 생략). 시험: home_brief 21 · 전체 통과. 워커 s220 - 새로 붙여 넣어야 적용.

## s219 (2026-10-26) 호차·문 안내 → 세부경로 · 구간별 한 문장 · 마지막 날씨/옷차림 한 줄 · 날씨 소스 수리 (엔진 `route-v2-2026-10-26s219`, 앱 변경 없음)

YJ 요청(스크린샷 빨간 동그라미): ① 호차/문 안내 줄을 [세부경로 보기]로 옮김 ② "어디서 몇 번 버스를 타고 어디서 내려요"를 구간마다 한 문장, 한 줄씩 ③ 마지막에 출발지·도착지 날씨 + 옷차림 한 줄.

- `rhead.js`: 통합 카드(`f.cp`)에서는 머리의 `rheadDoorLines` 줄을 만들지 않는다(예전 앱·cp 없는 호출은 그대로). `result.js`: 세부경로 시트(규격 25 이상)에서 환승 순서 상자 바로 아래에 `호차·문 안내` 상자(대림 환승 1호차 1번 문 …, 하차 엘리베이터 …)를 넣는다.
- `home-brief.js` compact: ① 첫 문장 그대로 ② 구간마다 한 문단 한 문장 - `A에서 2호선을 타고 B에서 내려요.` / `A에서 146번 버스를 타고 B에서 내려요.` / 장거리 `A에서 KTX를 타고 B에서 내려요. (10:00 출발, 12:40 도착)` + `승차권과 출발 시각은 한 번 더 확인해 주세요.` ③ 혼잡 한마디 ④ 맨 마지막 한 줄 `출발지 12도 맑음 · 도착지 9도 흐림, 자켓이나 가벼운 코트에 니트 추천해요. 우산 하나 챙기세요.`(더 쌀쌀한 쪽 기준 옷차림, 비 40% 이상이면 우산).
- **날씨가 한 번도 안 나온 진짜 원인**: 엔진이 부르던 `subway-api` 워커 `/weather` 가 배포본에 없다(`Not found`). 장면(scene) 날씨 · 출퇴근 브리핑 · 위젯 한마디 · 홈 카드 날씨 모두 같은 주소였다 → `scene-worker.js` 에 `wxMeteo`(Open-Meteo 직접, 키 없음)를 넣고 `sceneWeather` · `cbWeather` · 위젯 한마디가 모두 이 함수를 쓴다. 10분 캐시, 3.5초 제한.
- 시험: result_engine 100 · rhead_engine 151 · home_brief 21 · commute_brief 16 · 새 wx_meteo 3 · 전체 통과. 워커 s219 갱신 - YJ 가 새 워커를 붙여 넣어야 적용된다(앱 변경 없음).

## s218 (2026-10-26) 통합 카드 손봄 — 칩 줄 · AI 제목줄 · 맺음말 삭제, 브리핑을 말로 (엔진 `route-v2-2026-10-26s218`, 앱 변경 없음)

YJ 스크린샷 요청(빨간 표시): ① 칩 줄('환승 3회' · '지하철 + 버스' · 거점) 지움 ② 'AI 승무원 브리핑 · 3:02 · 새로고침' 제목줄 지움 ③ '이동 중에도 5분마다…' 맺음말 지움. 브리핑은 `환승은 N회, 도착은 HH:MM경 예정이에요. 총 H시간 M분 걸려요.` 로 시작하고, 경로는 예전처럼 말로(핵심만), 출발지·도착지 날씨와 추천 옷차림.

- `result.js`: 칩 줄(part g) 삽입을 뺌(rhead `g`·앱 `tags` 노드는 남겨 둠 — 안 쓸 뿐). 홈 카드에 환승 횟수는 브리핑 첫 문장으로만.
- `hcards.js`: 통합(fuse) 때 AI 카드에서 `aih`(제목·카운트다운·새로고침) 노드를 뺌. 새로고침 단추도 같이 사라진다 — 갱신 시각 판단은 앱의 `ai.nextAt` 타이머 쪽이라 영향 없는지 기기에서 확인 필요.
- `home-brief.js` compact: ① `환승은 N회(없으면 '환승은 없고'), 도착은 …경 예정이에요. 총 …` ② `A에서 2호선을 타고 출발하세요. 가는 길에 B에서 9호선으로, C에서 공항철도로 갈아타시면 돼요.`(+장거리면 `KTX는 10:46 출발, 13:50 도착이에요. 승차권…`) ③ 혼잡 한마디 ④ `날씨는 출발지 12도 맑음, 도착지 9도 흐림이에요. 추천 옷차림은 …이에요.` + 비 40%/60% 우산 — 옷차림은 둘 중 더 쌀쌀한 쪽 기준(≤4 패딩/코트 · ≤8 코트 · ≤11 자켓+니트 · ≤16 가디건 · ≤22 얇은 긴팔 · ≤27 반팔+겉옷 · 그 위 반팔). 맺음말 없음. `을/를` 조사(hbJosEul) 추가. 날씨는 서버가 날씨를 못 받으면(wF/wT null) 그 문단이 통째로 안 나온다 — 스크린샷에도 날씨가 없었음(원인 미확인: 날씨 응답 실패 의심).
- 시험: result_engine 98 · hcards_engine 56 · home_brief 21 · 전체 통과. 워커 s218 갱신.

## s217 (2026-10-26) 경로 통합 카드 — 환승 긴 목록 → 요약 칩 · AI 승무원을 경로 카드 안으로 합침 · 짧은 브리핑 · '부산_부산' 정리 (엔진 `route-v2-2026-10-26s217` + 앱 규격 CAP 25 — 엔진을 붙여 넣어야 완전해진다)

YJ 요청: 홈 경로 카드의 상단 "환승 5번 1~5." 긴 상자와 하단 AI 승무원 브리핑이 겹쳐 답답함 → ① 상단은 `환승 5회 · 293분` · `KTX + 지하철` · 거점(부평/구로/광명/부산) 칩 ② AI 브리핑은 핵심 시각(10:46 출발, 13:50 도착) · 탑승 팁 · 혼잡 위주 ③ 1~N번 환승 순서·정류장은 [세부경로 보기] 시트에서만 ④ 타임라인과 AI 카드 사이를 장면(애니메이션) 카드가 끊지 않게 한 장의 통합 카드로 ⑤ '부산_부산' 중복 표기 정리.

- **앱(CAP 24→25)**: `ScreenCore`/`ScreenView` 에 눌리지 않는 알약 줄 **`tags`**(K_TAGS=49; `pad,gap,h,size,px,items[{s,b,c,oc,tc}]`, 글 폭+좌우 여백, 줄이 차면 다음 줄로 흐름, 항목 12개 한도·빈 글은 건너뜀). `ShellCore.mergeBodies` 끝에 **`fuseAi`**: 본문에 `{"into":"ai"}` 가 달린 카드가 있고 다른 카드 안에 `{"t":"spacer","slot":"ai"}` 가 있으면 AI 카드의 kids 를 그 자리로 옮기고(위에 `divider` 하나) 따로 있던 카드를 지운다. 짝이 없으면 아무것도 안 바꾼다(자리만 있으면 0 높이, AI 카드만 있으면 그대로 남아 내용이 사라지지 않는다). 홈 본문은 [결과 카드] → [혼잡도 제목+장면] → [대화] 순이라 합쳐지면 장면 카드가 경로 카드 **아래**로 간다.
- **엔진(규격 25 이상에서만; 24 이하는 예전 모양 그대로)**: `rhead.js` — part `g`(요약 칩 줄: `환승 N회 · M분`(없으면 `직통 · M분`) / 수단 묶음 / 거점 최대 4) · facts `cp` 이면 part `h` 가 긴 환승 상자를 뺌 · `rheadXferBox`(세부경로 시트용) · `rheadNmFix`. `result.js` — 칩 줄을 **타임라인 바로 위**에, `slot:'ai'` 자리를 타임라인 아래·버튼 줄 위에 놓음 · 세부경로 시트 맨 위에 `환승 N번 / 1. … 2. …` 상자(`RES_TAGS_CAP`) · `resNmFix` 를 정류장·환승·머리줄 이름에 적용. `hcards.js` — 경로가 있고 cap≥25 면 AI 카드를 `into:'ai'`·제목줄('AI 승무원') 없이 body 맨 앞에 두고 `cp`/`fz` 를 AI 사실에 실음. `aicard.js` — `fz` 면 제목 `AI 승무원 브리핑`(예상은 `… · 예상 시각`), `cp` 를 homeBrief 에 넘김. `home-brief.js` — `compact:true`(노선도 미리보기 metro 제외)면 짧은 문단: ① 장거리 `KTX 10:46 출발, 13:50 도착이에요. 타는 시간은 약 N분이에요. 총 M분 걸려요.` / 그 밖 `도착은 HH:MM경 예정이에요. 총 M분 걸려요.`(id `homeAiArr` 유지) ② 첫 탑승 + 환승 횟수 한 줄 + `[세부경로 보기]` 안내 ③ 혼잡 ④ 날씨·준비물 ⑤ 마무리. 기본 모양(compact 아님)은 그대로. `hbNmFix`/`hcNmFix` 로 `A_A`(역 뗀 앞뒤가 같으면) → `A`; `서울_1호선` 같은 건 건드리지 않음.
- 워커: RHEAD·RESULT·HCARDS·AICARD 내장 구간 + home-brief 구간 갱신, 버전 `route-v2-2026-10-26s217`, 순수 ASCII 확인.
- 시험: `rhead_engine` 150(+8) · `result_engine` 99(+11) · `hcards_engine` 56(+7) · `home_brief` 21(+1) · `aicard_engine` 113(+3) · `ScreenJvmTest`(+5 tags) · `ShellJvmTest`(+4 fuseAi, cap 25 기대값) · `shell_native` 69 · 전체 `test/*.test.js` 통과.
- **옛 엔진 + 새 앱**: 엔진이 `into`/`slot`/`tags` 를 안 주므로 예전 모양 그대로(해 없음). **새 엔진 + 옛 앱**: 앱이 cap 24 를 보내므로 예전 모양. 둘 다 새것이어야 통합 카드.
- 기기에서 볼 것: ① 경로를 찾으면 머리줄 아래 긴 환승 상자 대신 칩 줄이 타임라인 바로 위에 나오는가 ② 타임라인 바로 아래에 가는 선 하나 + `AI 승무원 브리핑` 이 이어지고 그 아래에 [세부경로 보기][경로 확정] 줄인가 ③ 장면(애니메이션) 카드가 그 아래로 내려갔는가 ④ [세부경로 보기] 시트 맨 위에 환승 1~N번 상자가 있는가 ⑤ '○○_○○' 중복이 사라졌는가.

## s216 (2026-10-26) 현위치(동 이름) 브리핑 · 쇼핑 그림 미리 받기 · 하단 토스트 · 포인트 전부 삭제 (엔진 `route-v2-2026-10-26s216` — YJ 가 워커에 붙여 넣어야 완전해진다)

YJ 요청 4가지: ① 홈 AI 승무원 브리핑을 현위치 기준으로 일단 나오게(○○동) ② 쇼핑 탭 미리 받기 ③ 하단 팝업(토스트)은 전부 삭제 ④ 포인트 관련 코드 전부 삭제("포인트는 없어").

- **브리핑(경로 없을 때)**: 엔진 `hcards.js` — 경로가 없고 `gps` 가 있으면 `from = f.dong || 가까운 역 || '내 위치'` 로 항상 brief(전엔 3km 안 지하철역이 있어야만 떴고 없으면 빈 안내 문구). 문장은 "역삼동 일대 교통은 …". 혼잡도 카드는 그대로 가까운 역 기준. 경로가 있으면 동 이름은 쓰지 않는다. 앱은 새 엔진 없이도 동작(옛 엔진은 `dong` 을 무시하고 가까운 역 이름).
  - 앱: `HcardsCore` 에 `dong/dongLL/dongNow()/setDong/dongUrl/parseDong/dongSaved/dongLoad`. 동 이름은 `gentle-lab` 워커의 `/kakao-local?path=geo/coord2regioncode.json&qs=x=…&y=…`(D1 100m 격자 캐시·키는 서버) 로 묻는다 — 행정동(H) 3단계 > 법정동(B) > 구 이름. 요청 본문 `f.dong` 은 지금 위치와 300m 안에서 알아낸 이름일 때만 싣는다. `ShellActivity.hcEnsureDong()`: 위치(fix)가 있고 이름을 모르면 뒤 스레드로 묻고(30초에 한 번 · 홈 5초 틱 · 위치 잡힐 때마다), 알아내면 `hc_dong` 에 저장해 다음 실행에서 같은 곳이면 바로 쓴다. 첫 위치 시드는 6시간 → 24시간 안에 안 마지막 위치로 넓혔다(새 위치가 잡히면 바로잡힘).
  - **기기 미확인**: 위치 권한이 없거나 위치가 한 번도 안 잡힌 폰은 그대로 빈 안내가 뜬다(gps 없음). 스크린샷의 빈 카드가 gps 없음 때문인지 역 없음 때문인지는 모른다.
- **쇼핑 미리 받기**: 화면(JSON) 미리 받기는 전부터 있었다. 빠져 있던 건 **상품 그림 파일** — 탭을 열면 곰돌이 자리표시자가 한참 보였다. `shopCall` 이 화면을 받을 때마다(+ 캐시된 화면) `ScreenCore.imageUrls(txt, 240)` 로 `img` 주소를 뽑아 `ScreenView.ImageBank.warm()` 이 파일 캐시에만 내려받는다(동시 2개 · 낮은 우선순위 · 이미 있거나 받는 중이거나 60초 안에 실패한 건 건너뜀 · 40MB 상한 기존 trim 그대로). 그릴 때는 파일에서 바로 읽는다(`load` 를 `fetch`+decode 로 나눔).
- **하단 토스트**: `ShellActivity.toast()` 본문을 비웠다(호출 101곳은 그대로 두고 삼킨다). 오류 문구("…를 열지 못했어요")·s214 의 "경로를 확정해 안내 중이에요" 안내도 같이 사라진다 — 잠금은 소리 없이 막는다. 되돌리려면 `toast` 본문만 `Toast.makeText` 로 복구.
- **포인트 삭제**: 엔진 `rules.js`(award · view · 등급 · 추첨 · **현장제보 하루 3회 한도** — 포인트 저장값 `pt.rc` 에 달려 있어 같이 삭제), `settings.js`(포인트 칸 · 안내 문구 · `pt`/`day` 사실), 앱 `RulesCore`(K_PT · day · ptOf · awardBody · applyAward), `ShellCore`(K_DAY · 설정 사실의 pt/day), `LegacyCore`(예전 웹 포인트 가져오기), `ShellActivity`(글쓰기/탑승 시작 적립 · 예전 값 가져오기의 포인트 · K_DAY 쓰기). 옛 앱이 `pt` 를 보내도 새 엔진은 무시(시험으로 확인). `check` 요청은 `cat` 을 그대로 싣는다(엔진은 안 씀).
- 워커 `engine/route-v2-worker.ascii.js`: SETTINGS · HCARDS · RULES · WRITE 내장 구간 갱신 + 버전 `route-v2-2026-10-26s216` + 파일 안 한글 주석 3줄(2167·2168·2181행)을 `\uXXXX` 로 바꿔 순수 ASCII 로 맞춤.
- 시험: `rules_engine`(포인트 없음 확인) · `settings_engine` 226 · `hcards_engine` 49(+5: 동 이름/내 위치/옛 앱/경로 우선) · `shell_native` 68 · `ShellJvmTest`(+동 이름 12 · 그림 주소 2, 포인트·날짜 항목 제거) · `worker_undef` 9 · 전체 `test/*.test.js` 통과. 안드로이드 계층(ShellActivity·ScreenView)은 로컬에 android.jar 가 없어 javac 로 내 식별자 해석만 확인 — 실제 컴파일은 CI.
- 기기에서 볼 것: ① 위치 허용된 폰에서 앱을 켜면 AI 승무원 카드가 "○○동 · 시각 기준" 으로 열리는가(엔진을 붙여 넣은 뒤) ② 쇼핑 탭을 처음 열 때 그림이 바로 보이는가 ③ 하단 문구가 어디에도 안 뜨는가 ④ 설정 화면에 포인트 칸이 없는가.

## s215 (2026-10-26) 확정이 12초쯤 뒤 풀림 — 서비스가 뜻밖에 사라져도 확정 유지 (앱만, 엔진 변경 없음)
- 증상(YJ 스크린샷 2장): 확정 직후 [안내 종료] → 약 12초 뒤 같은 카드가 [경로 확정] 으로 돌아옴(경로 카드·시간표는 그대로, AI 승무원 타이머 0:52→0:40). 새로 찾기가 아니라 `home.riding()` 만 거짓이 된 것 = `pollRide()` 가 서비스 없음(`!RideService.running`, 유예 8초 뒤, 저장본 없음)으로 `setRide("")` 한 길.
- 운영 엔진으로 같은 경로(선광→아라, 승차 대기)를 `/ride/start` → `/ride-standby` 로 재현: GPS 없음 · 1km/5km 밖 · 움직임 · 낮은 정확도 · [탑승]/열기 손짓 모두 `done` 없음 → 엔진 문제 아님. 서비스가 뜨지 않았거나 시스템이 내렸거나 폰 안 엔진이 뜻밖에 끝낸 것으로 보이며 **기기에서 원인은 아직 모른다**.
- 고침: `RideService.endReason` — "user"(사용자 종료 · 알림/오버레이 종료) · "arrive"(도착) 만 확정을 풀 수 있는 끝. 그 밖("engine-done" · "no-saved" · 시스템이 내림 · 처음부터 안 켜짐)은 뜻밖의 끝: 저장본을 지우지 않고(`finishRide(String)`), 앱 `pollRide()` 가 확정을 풀지 않고 `resumeLostRide()` 로 앱이 가진 상태(`ride`)를 저장본으로 다시 써서 서비스를 30초에 한 번 20번까지 다시 켠다. `reviveRide()` 는 켠 뒤 1분 넘게 살아야 횟수를 지운다(켜자마자 끝나는 되풀이도 30초 간격).
- 진단: 뜻밖의 끝은 앱 오류 기록(설정의 오류 기록)에 `RIDE_END engine-done` · `RIDE_END no-saved` · `RIDE_LOST reason=…` 로 남는다 — 또 풀리면 이 기록을 보면 원인이 나온다.
- 시험: `shell_native` 정적 점검 추가(끝난 까닭 · 저장본 유지 · 다시 켜기 한도). 전체 통과.

## s214 (2026-10-26) 경로 확정 잠금 · 이탈 팝업 · 엔진 ntLiveFirst 복구
- **"경로를 받지 못했어요" 원인**: `route-v2-worker` 가 `ntLiveFirst`(+ `ntNz` `ntLiveKey` `ntLiveTargets`)를 부르는데 정의가 빠져 있어 전체 응답이 500. 네 함수를 `next-train-worker.js` 에서 옮겨 넣음. `test/worker_undef.test.js` 가 호출되는 `nt*`/`rsBl*` 함수가 모두 정의됐는지 본다.
- **"확정한 경로가 풀린다" 원인과 고침**
  - 탑승 엔진(`ride-standby.js` · `RideStandbyJ.java` · 워커 사본)이 경로를 벗어난 채 15분(`offGiveUpSec`) 지나면 `done` → 서비스 종료 → 확정 풀림. **없앴다**(이탈 알림만 하고 안내는 사용자가 끝내거나 도착할 때까지 이어짐). 시험은 2시간 이탈해도 `done` 이 없음을 본다.
  - 앱: `ShellActivity.rideLocked()` — 확정 중이면 길찾기(`goRoute`)·기준시각 바꾸기·즐겨찾기/위젯/지도 길찾기·출발/도착 고르기가 확정을 건드리지 못하고 토스트만. `HomeCore.R_LOCK`(15): 확정 중 `rh.close`(X) · `rt.go` · `rt.swap` 은 받지 않는다. 풀리는 길은 [안내 종료] · 도착 · 다시 찾기(아래)뿐.
  - `reviveRide()` 가 6번 못 켜도 포기하지 않고 30초마다 다시 켠다(시스템이 서비스를 내려 확정이 지워지던 길).
- **이탈 팝업**: 엔진이 `off:{at}`(벗어나기 시작한 시각; 이탈 중에만, 오차 범위·판정은 엔진 `rsTrack` 의 `off.confirmed`)를 내면 → `RideCore.offAt` → `RideService.liveOff` → 앱 `rerouteAsk()` 가 같은 이탈에 한 번 "경로를 벗어났어요 / 지금 있는 곳에서 도착지까지 경로를 다시 찾을까요?" [다시 찾기]/[계속 안내]. [다시 찾기] = `rerouteFromHere()`: 지금 위치를 받아 지난 안내를 조용히 끝내고(`RideService.stop`) 내 위치→같은 도착지로 `goRoute()` (자동 확정은 하지 않는다). 위치를 못 잡으면 안내를 그대로 둔다. 확인 시점: 서비스가 알릴 때(rsApply) · 앱을 다시 열 때 · 홈 5초 틱.
- 시험: `ride_standby` 62(이탈 중 off 값) · `shell_native` 67(잠금·팝업 정적 점검 + `ShellJvmTest` s214) · `worker_undef` 9. 전체 `test/*.test.js` 통과.
- ENGINE_VERSION `route-v2-2026-10-26s214`. **YJ 가 워커를 다시 붙여넣어야** "경로를 받지 못했어요"가 풀린다.
- 아직 안 한 것: 이탈 팝업은 실기기 확인 전(앱 새 빌드 필요). 오차 범위(경로선 거리)는 엔진 기본값 그대로.

- **s214 배포 확인 + 정류장 상한 A/B(운영 실측, 2026-10-26)**: 운영 엔진이 `route-v2-2026-10-26s214`, 전체 응답 정상(ntLiveFirst 오류 없음). 같은 출발·도착을 `bd=0` 과 `bd=auto` 로 24쌍 비교(수도권·부산·대구·광주·대전·울산·창원·청주 + 장거리·경기 북부): **경로 후보·소요시간·노선 모두 24/24 동일**. 상한(rows=30000)에 걸린 곳은 인천~수원, 파주·의정부·포천·동두천·연천·춘천 방면, 서울~부산/대전/강릉 등이고 `auto` 는 그때만 띠로 다시 받는다(`bd` 진단 k=8 · per=5625, 띠마다 꽉 참=trunc). 결과가 안 바뀌므로 **효과 입증도 해도 없음 → `BD_DEFAULT` 는 "off" 유지**. 다음 단서: 걸린 지역에서 정류장 목록(지도)이 실제로 고르게 나오는지는 따로 봐야 한다(경로 결과는 `bus_route_stops` 로 계산하므로 `bus_stops` 상한과 무관한 듯).
- 강원도(s214 조사): D1 `bus_stops` 시·군별 — 강릉 20 · 동해 4 · 양구 2 · 횡성 20 · 속초 53 · 정선 58 · 평창 63 · 인제 63 · 화천 0. 강릉 일대 `bus_route_stops` 도 0 행 → 정류장만 채워도 버스 길찾기 불가(OSM 정류장 보충은 도착정보·노선이 없어 보류). 필요한 건 노선·정류장 순서 자료(각 시·군 BIS 제공 요청).
- 발견(미조사): 원주→수원 1순위 1694분, 대구→광주 후보 0건 — 장거리·시외 구간 점검 후보.

## s212 (2026-10-26) 강원도 정류장 조사 결과 (DB 변경 없음)

- 국토부 "전국 버스정류장 위치정보_20251031"(공공데이터 15067528, CSV, 로그인 없이 다운로드, 이용 제한 없음, 22만 행)을 브라우저 안에서 읽어 강원 행만 뽑아 D1 `bus_stops` 와 시군별로 비교했다.
- 결과: 파일의 강원 정류장은 8,348개이고 D1 `bus_stops` 의 강원(32010~32410)도 시군별 개수까지 정확히 8,348개 → 이미 같은 데이터가 들어 있다. 이 파일로 새로 넣을 정류장은 없다.
- 강원이 적은 이유는 이 파일이 TAGO 연동 지자체만 담기 때문: 강릉 20 · 동해 4 · 속초 53 · 삼척 126 · 양구 2 · 정선 58 · 평창 63 · 인제 63 · 영월 634 등은 사실상 비어 있고, 고성·화천은 코드 자체가 없다. 춘천 1,860 · 원주/횡성 3,173 · 홍천 1,110 · 태백 416 · 철원 350 · 양양 396 은 있다.
- 따라서 강원 보강은 다른 출처가 필요하다(강릉·속초·동해·삼척·고성·화천·양구·정선·평창·영월·인제 지자체 자체 BIS 파일/API). 아직 정하지 않음. D1 에는 아무것도 쓰지 않았고 받은 파일은 브라우저 메모리에서만 쓰고 지웠다.
- 정류장 상한 자동 모드: 위 s210 항목. 엔진 파일은 `route-v2-2026-10-26s214`.

## s210 (2026-10-26) 정류장 상한(3만) 위도 띠 균등 추출 (기본 꺼짐 · 자동 모드 포함)

- 문제(실측): 박스 안 정류장이 3만(`MAX_STOPS`)을 넘으면 D1이 위도 인덱스 순서로 "가장 남쪽부터 3만 개"만 돌려줘 북쪽이 통째로 빠진다. 서울~수원 구간 13만7천 개 중 남쪽 약 39% 위도대만 남았다.
- 변경(`engine/route-v2-worker.ascii.js`): `bandedRest()` = 박스를 위도 8띠(`BD_K`)로 쪼개 병렬 조회(띠당 LIMIT 5625), 짧은 띠는 전부, 긴 띠는 라운드로빈으로 3만까지. 한 띠에 몰려 합계가 3만 미만이면 남은 예산으로 2차 조회 1회.
- 모드 `bd`(요청 매개변수, 기본은 상수 `BD_DEFAULT="off"`): `off` = 기존 그대로 · `auto`(`bd=auto`) = 기존 한 번 조회 결과가 3만에 닿았을 때만 띠 조회로 다시 채움 → 상한에 안 닿는 지역은 쿼리 수·결과·속도 모두 이전과 같다 · `force`(`bd=1`) = 나머지 조회를 항상 띠 조회로 대체(비교용).
- 캐시 키: 모드가 off 가 아니면 `b9:` 접두(기존 남쪽 편향 캐시와 섞이지 않음).
- 진단: `d1Diag.bd = {k, per, n[띠별 개수], r2, trunc, ms, auto}`, 오류는 `d1Diag.bdErr`. 합계가 3만 미만이어도 어느 띠가 잘렸으면 `capped:true`.
- auto 추가 비용: 3만에 닿은 요청(수도권 등)만 D1 조회 8개(최대 약 4.5만 행) + 필요시 2차 조회. 상한 3만은 올리지 않음.
- ENGINE_VERSION `route-v2-2026-10-26s214`.
- 테스트: `test/banded_rest.test.js` (가짜 D1: 균등 분포 13만 개에서 북쪽 포함, 성긴 지역, 몰림 2차 조회, 오류 전달 + 기본 off·auto 조건 정적 확인).
- 남은 일: 워커 붙여넣기 후 같은 출발·도착을 `bd=auto`/`bd=0`으로 비교(`d1Ms`, `d1Diag.bd`, 경로 결과). 이득이 확인되면 `BD_DEFAULT="auto"`.

## s209 (2026-10-25) 홈 장면: 장소 7곳 · 날씨 연출 · 친구들 날씨 반응 · 자세/표정 시트

(엔진 `engine/scene.js`·`scene-worker.js`·`hcards.js` 변경 = 워커 `engine/route-v2-worker.ascii.js` 를 route-v2 에 새로 붙여야 장소·반응이 나온다. 옛 엔진이면 앱은 예전처럼 거리 한 곳 + 예전 동작으로 그대로 동작한다 — 모르는 동작 이름은 걷기로 대신한다)

YJ: "캐릭터들을 좀더 3d로 세심하게… 각 상황을 섬세하게… 홈화면 배경도 다양한 장소를 랜덤으로, 날씨에 맞춰 비·눈·햇빛·바람 연출, 친구들 리액션도 달라져야".

1. **장소 7곳(엔진이 고른다)** — 거리·공원·강변·학교 앞·시장 골목·바닷가·산길. 경로가 없는 idle 장면만 20분 단위로 바뀌고(같은 key·같은 시각이면 같다), 정류장·역이 있는 장면(wait·alight)과 타는 중은 늘 거리. 겨울·추울 땐 바닷가를 뺀다. 응답 `look.place`·`look.placeKo`. 앱은 그림만: 새 `ScenePlaces`(장소별 하늘·먼 풍경·가운데·바닥, 시간·날씨·계절 색 반영), 차는 거리에서만 지나간다.
2. **날씨 연출** — 새 `SceneFx`: 햇빛 줄기·더위 아지랑이·추위 입김·바람(나뭇잎·먼지 줄·구름 속도·비 기울기·나무 흔들림)·장소별 분위기(분수·나비·강물·파도·깃발 등). 세기는 엔진 `look.wind`(0~2)·`hot`·`cold`·`sun`·`bright`.
3. **친구들 날씨 반응** — 엔진 `sceneWxActs`: 추위 shiver · 더위 pant · 햇빛 squint · 바람 gust · 비 splash/shakeoff · 눈 snowcatch · 안개 peer(최대 3개, 동작 대본 사이에 두 번씩 끼움). 말은 엔진 `SCENE_SAY`(캐릭터별 2줄)에서 골라 `traits[id].say[동작]` 로 준다. 날씨를 못 받으면 반응을 지어내지 않는다. 앱 `SceneActs.registerWx`: 떨림+입김, 헐떡+땀+부채, 눈 찡그림→선글라스, 바람 맞서 버티기, 첨벙+물방울·파문, 몸 털기, 눈송이 받아먹기, 두리번. 추운 날은 걷는 중에도 가끔 입김.
4. **자세·표정 시트(`<id>_pose.webp`, 256칸 4×2, 6마리 각 약 30~55KB)** — 앉기·잠·웃는 눈·덜덜·헥헥(입 벌림)·눈 찡그림. 걷기 시트와 같은 카메라·바닥줄로 따로 렌더(`tools/chars3d`: `faces.py` 표정 얼굴 그림, `models.js` 자세, `exportpose.js`·`assemble_pose.py`). 앱: `Actor.pose`(0~5, -1=걷기 시트). 쉬기(rest)는 밤에 눈 감고 자고 낮엔 앉아 쉰다 · loaf/melt 는 졸다 엎드려 잠 · 기쁜 착지(L_cotton)는 웃는 눈. 자세 시트를 못 읽어도 걷기 시트로 그려 장면은 멈추지 않는다. 독수리는 앉기·잠·덜덜 자세에서 땅에 내려앉는다.
5. **시험**: `scene_engine` 16(+2: 장소 · 날씨 반응), `scene_native` 5(+1: 자세 시트·반응 동작 등록), JVM 장면 점검 통과. `scene_native`·`screen_native`·`shell_native` 컴파일 목록에 `SceneFx`·`ScenePlaces` 추가. 전체 `test/*.test.js` 통과.
- **웹과 다른 점(의도)**: 웹엔 장소·날씨 반응·자세 시트가 없다(웹은 얼린 기준). 앱만 풍성해졌다.
- **기기 미검증 · 한계**: 이미지로는 JVM 렌더(`SceneJvmTest`)로만 확인했다. `ShellActivity`·안드로이드 클래스는 CI 컴파일만. 바람 단위는 날씨 응답 `wind` 가 km/h 라는 가정(문서로 확인 못 함 — 28 이상 강풍·14 이상 산들). 캐릭터 3D 모델 몸체(털 덩어리 등)는 그대로 두고 자세·표정만 늘렸다(몸체를 새로 빚는 일은 하지 않았다).

## s208 (2026-10-25) 지하철 탭 실기기 4건 — 시간표 칩 한 줄 · 내려 놓기 · 전체 칩 · 권역 구분

(엔진 `engine/map.js` 변경 = 워커 `route-v2-worker.ascii.js` 새로 붙여야 칩 한 줄·권역 구분이 적용된다. ENGINE_VERSION 은 s207 그대로)

1. **시간표 요일·방면 한 줄** — 엔진이 요일 칩(평일/토·일·공휴일)과 방면 칩(○○ 방면)을 칩 줄 하나로 낸다(누름 신호 mt.d.· mt.k. 그대로). 폭을 넘으면 그 줄만 가로로 밀린다.
2. **시간표를 내려 놓으면 그 높이에서 그대로 내려가 닫힌다** — 전엔 시간표가 팝업 높이까지 내려오면 역 팝업으로 바꿔치기(`stationNow`)하고, 놓으면 `backToStation`이 역 팝업을 다시 위로 띄워 "올라갔다 내려감"이 됐다. 두 함수를 지웠다(웹의 "시간표를 내리면 역 팝업이 되돌아온다"와 **의도적으로 다름** — YJ 요청). 작게 끌고 놓으면 제자리로 돌아오는 건 그대로(문턱 56dp · 속도 600).
3. **켜진 '전체' 칩** — 바탕 없이 흰 글자라 안 보였다. 칩 색(금색) 굵은 글자 + 밑줄(`ScreenView.drawChip`, `plainOn`).
4. **수도권/지방 같은 이름 역 구분** — 같은 이름이 다른 권역에 있는 역 23곳(중동·시청·교대·용산…). 엔진 `mapRegionOfLine`(노선 앞글자로 권역)·`mapRegOf(f)`(고른 노선 → 아니면 보는 권역 → 수도권)로 `mapLinesOf/mapPickRow/mapFind/mapNearest`가 같은 권역만 본다(그 권역에 이름이 없으면 예전처럼 전체). 앱은 역 팝업·시간표 요청에 `reg`·`sl`만 더 보낸다. 예전 앱(reg 없음)은 수도권으로 본다.
5. **같은 이름 역 구분을 다른 곳에도(이어서)** — 홈 검색 후보(`homeStnFind`): 권역(`homeRegOf`)이 다르면 후보를 따로 낸다(중동 1호선 / 중동 부산2호선 — 각자 자기 좌표 pk). 같은 권역 환승역은 예전처럼 호선 합침. 맛집(`foodResolve`): 이름이 같은 역이 여럿이면 앱이 준 도착지 좌표(dl)에 가까운 쪽. 출퇴근 브리핑(`cbFindStn`): 저장된 좌표에 가까운 쪽(좌표 없으면 처음 만난 역 — 예전 그대로).
6. **즐겨찾기·홈 카드 날씨(이어서)** — 즐겨찾기(`fav.js`): 이름이 여러 권역에 있는 지방 역만 저장 이름 뒤에 권역 표시를 붙인다(`중동(부산)`; 수도권 역·예전에 저장한 이름·권역이 하나뿐인 역은 표시 없음 = 하위 호환). `favFind(name, line)`·`favCands`(권역별 후보)·`favKeyOf`·`favBase`; 경로 찾기로 넘기는 `info.go`는 표시를 뗀 이름 + 그 권역 역의 노선·좌표. 빠른 등록은 앱이 보내는 `cur.sl/dl`(노선 힌트 — `ShellActivity.loadFav`가 지하철로 정한 출발·도착의 `Loc.line`)로 구분. 홈 카드 날씨(`hcards.js`): 경로 구간에 `fromLL/toLL`(경로가 준 좌표)를 싣고 `hcStnByName(nm, ll)`이 같은 이름 중 가까운 쪽을 고른다(좌표 없으면 예전처럼 처음 만난 역).
7. **홈 검색 후보 순서(s208d)** — `homeStnFind` 가 정확히 같은 이름 > 앞부분 일치 > 나머지 순으로 줄 세운다(각 묶음 안은 표 순서). 8개 제한에 정확 일치가 밀리지 않는다(예: '강남' → 강남구청보다 강남이 먼저). 지금 역 표에서는 정확 일치가 8개 밖으로 잘리는 이름은 없었고 순서만 바뀐다. 웹은 표 순서 그대로라 이 점은 웹과 다르다(웹 약점 보완). 시험 `home_engine` 93(+7, 예전 웹 대조 시험은 정렬만 같게 맞춤).
- 앱에 남은 문구·상수 점검(s208d, 코드 변경 없음) — 옮기지 않기로 한 이유: ① `CommuteAlarm` 대체 제목·위젯 첫 문구(`WidgetCore` '출근하기/오늘도 화이팅')는 엔진에 닿지 못할 때(오프라인·응답 전) 보이는 글이라 엔진이 줄 수 없다(평소 글은 이미 `/commute-brief`·`/widget-say` 가 준다). ② 예전 앱 가져오기 토스트는 이 기기 저장소만 보는 일회성 안내. ③ s205·s206 시간 상수(미리받기 건너뛰기 120초 · 같은 장소 30분 · 위치만 10분 · 감시 1.5초 등)는 호출 한도·배터리를 지키는 앱 쪽 호출 조절이라 엔진이 대신할 수 없다.
- 시험: `map_engine` 210, `home_engine` 86, `fav_engine` 36, `hcards_engine` 44, `shell_native` 67 · JVM. ShellActivity 컴파일은 CI 에서만 확인된다.

## s207 (2026-10-25) 점검에서 나온 "앱이 계산하던 것"을 엔진으로 — 4건 + GPS 통과 보수화

(워커 `engine/route-v2-worker.ascii.js` 를 route-v2 에 새로 붙여야 1~4번 효과가 난다 · ENGINE_VERSION route-v2-2026-10-25s207. 옛 엔진이면 앱은 예전 값/직접 주소로 그대로 동작)

1. **홈 평일/휴일** — 앱이 요일만 보고 보내던 `hol` 을 없애고 `now` 만 보낸다. 엔진 `homeHolAt(ms)`(공휴일표 `holDowKST`)가 기준 시각의 날짜로 정한다. 웹과 달라서 생기던 버그(공휴일·고른 기준 시각이 홈 탭·혼잡 카드에서 무시됨)가 고쳐진다. `hcards.js` 도 같은 방식(`hcHolAt`).
2. **버스 즐겨찾기 규칙·문구** — `info.favp`(max 12, 별명 10자, 추가/해제/가득 문구). 앱은 값을 읽어 쓰기만(없으면 예전 12/10).
3. **앱이 만들던 문구·판단** — 지도 고르기 토스트(`info.msg`, `info.br.msg`, `{n}` 채우기만), 공유 푸터·라벨(`share.foot/lb`, Java 쌍둥이 `RideStandbyJ` 도 같음), 출퇴근 종류 `kind:'auto'`(KST 15시 전 morn, 이후 eve).
4. **후보 검색** — 새 `GET /suggest?k=b|p&q=` (버스 정류장: TAGO getSttnNoList 하루 캐시 / 장소: gentle-lab `/kakao-local` 30일 캐시, KV `sg:v1:`, 같은 질의 동시 요청은 하나로). 앱은 `/suggest` 5초 → 실패하면 예전 직접 주소.
5. **GPS 통과 기록 보수화** (`rtPassTime`) — 가장 가까운 점이 "지금 막" 찍힌 샘플이면 아직 통과로 치지 않는다: 20초 지났거나 100m 이상 멀어진 뒤 정확한 샘플이 있어야 확정(`passConfirmSec 20 · passAwayM 100`, `RideTrackJ` 동일). 시뮬(`/tmp/sim/passsim.js`)에서 첫 기록의 중앙값 오차 -22초 → 약 0초(±12초), 확정이 15~20초 늦어진다. **실기기 자료 없이 시뮬로 정한 값**이라 실사용 뒤 조정 여지 있음.
- 시험: `ride_corpus.jsonl` 에 track 78건(통과 장면) 추가 + share foot/lb 64건 갱신 → `ride_local` 197건 엔진=자바 일치. `shell_native` s207 항목 추가.
- **안 한 것**: 미리받기 확대(경로 검색·글 댓글·가까운 역 시간표) — 호출 한도를 지켜야 하고 실사용 호출량을 본 뒤 정하는 게 안전해서 보류. 앱에 남은 문구: 옛 자료 가져오기 안내, 위젯 대체 문구, `CommuteAlarm` 대체 제목, s205·s206 시간 상수.
- `/suggest` 카카오 경로는 워커→gentle-lab(같은 계정 workers.dev 호출이 404 일 수 있음) — 실패해도 앱이 예전 직접 주소로 간다. 기기 확인 전부 안 됨.

## s206 (2026-10-25) 맛집 공공데이터 공유 저장소 — 다른 사람이 받아 둔 같은 동네 맛집을 나눠 쓴다
YJ: "도착지 맛집은 계속 서버에 저장해서 다음번에 다른 사용자가 비슷한 위치의 맛집 누르면 공유하면 되잖아. 저장은 계속하고 한 달 주기로 요청 오면 업데이트."
(워커 파일 `engine/route-v2-worker.ascii.js` 를 route-v2 에 새로 붙여야 효과가 난다 · ENGINE_VERSION route-v2-2026-10-25s206)
- 엔진: `GET /food-pub?lat=&lng=` (`engine/food-worker.js` `handleFoodPub`, 워커 FOOD 블록에 내장 + handleFetch 에 경로 등록). 좌표를 0.002도(약 200m) 칸으로 맞춰 칸 중심으로 소상공인 상가 API(storeListInRadius, 반경 1500m, I2 음식, 200곳×최대 3쪽)를 받아 ROWS_KV `fpub:v1:<위도칸>:<경도칸>` 에 저장한다(필요한 7칸만 · 약 600곳 이하). 저장한 지 30일 미만이면 그대로 나눠 주고(src:hit), 30일이 넘었으면 요청이 올 때 다시 받아 덮어쓴다(src:fresh). 요청이 없으면 갱신도 없다. 갱신이 실패하면 묵은 것을 준다(src:stale · 저장본은 그대로). 저장본도 없고 받기도 실패하면 502(저장 안 함). KV 만료는 400일(안 쓰는 칸 정리용).
- 받는 길: tagoFetch(env 열쇠 · BUSAPI 바인딩) → 실패하면 기존 앱이 쓰던 gentle-lab `/tago?url=` 길. 같은 칸을 동시에 누르면 isolate 안에서 한 번만 받는다.
- 응답: 공공데이터 원래 모양 `{response:{body:{items:[…]}}, ok, src, at, cell, ver}` — 앱 `FoodCore.rows` 가 그대로 읽는다.
- 앱: `FoodCore.sharedUrl()`; `ShellActivity.foodPubPages(shared, pu)` 가 공유 저장소에서 한 번 받고(9초) 읽히면 끝, 못 받으면 예전 3쪽 직접. 미리받기(`pfFoodRun→foodDataNow`)와 맛집 탭(`fetchFoodData`) 모두 서버 가게 GET 과 동시에 진행. 서버 가게 먼저 그리는 1단계는 그대로.
- 효과: 공공 서버 호출이 "사용자당 3번/10분"에서 "칸당 3번/30일"로 줄고, 응답도 빠르다(공공 서버 느림을 사용자가 안 기다림).
- 한계/미확인: ① route-v2 의 열쇠(TAGO_KEY 등)가 소상공인 API 사용 승인이 돼 있는지 확인 못 함 — 안 돼 있으면 gentle-lab 길로 받는다(앱이 쓰던 길). 둘 다 막히면 502 → 앱이 예전 방식으로 받으니 동작은 그대로. ② 칸 중심 기준 반경 1500m 라 실제 위치와 최대 약 140m 어긋남(엔진이 거리를 다시 계산해 정렬). ③ 서버 가게(gildongmu-food)는 원래 서버 쪽이라 손대지 않음.

## s205 (2026-10-25) 미리받기 확대: 맛집(도착지·위치 확정) · 호선 방 밀기 · 화면 캐시 120
YJ: "내 위치나 도착지가 확정되면 맛집을 미리 불러서 빈 화면 없이 바로 · 게시판 호선별 스와이프 렉 · 그 밖에도 미리 받을 수 있는 건 미리."
(앱 쪽만 바뀜 — 엔진/워커 변경 없음, 워커 파일 새로 붙일 필요 없음)
- 이미 있던 것(조사): 켤 때 모든 탭 화면 미리받기(pf 큐), 위치가 새로 잡히면 warmLocTabs(맛집·버스·가까운 역). 빠졌던 것: ① 도착지를 정해도 맛집을 다시 안 받음(캐시 열쇠가 'food' 하나라 옛 장소 화면이 먼저 뜨고, pfNeeds 120초 규칙에 막힘) ② 화면 메모리 캐시가 40개라 켤 때 미리 받은 호선 방 화면(최대 24) + 탭·모드·지역 화면이 서로 밀어냄 → 밀면 캐시 없는 방이라 새로 받는 동안 옛 방이 멈춘 듯 보임.
- 맛집: 캐시 열쇠 `food|<장소표시>`(ShellCore.foodSig: 도착지는 55m 칸 'd…', 없으면 위치 550m 칸 'g…'). `foodSyncSig()` 가 맛집을 열 때 맞춘다. 도착지가 확정되면(`foodWatch` 1.5초 확인 · 바뀐 뒤 1.2초 가만히) 뒤에서 미리 받는다. 위치가 새로 잡혀도 같은 규칙. 호출 보호: 같은 장소 30분 안이면 안 받고, 도착지 없이 위치만으로 받는 건 10분에 한 번(공공데이터 3쪽 + 서버 1회 = 4호출).
- 호선 방 밀기: 캐시 못 찾으면 곧장 뼈대로 넘겨 밀기 모션 시작(옛 방이 남지 않음) · 새로 받기는 220ms 디바운스(연달아 밀면 마지막 방만) · 방이 바뀌면(0.7초 뒤) 앞뒤 2칸 방을 고스트 상태기로 미리 받음(45초 안에 받은 방은 건너뜀, 최대 4방) · 캐시된 방 글은 IO 스레드에서 미리 해석(warm).
- 화면 메모리 캐시 40→120, 해석 캐시 20→48.
- 일부러 안 한 것(호출 한도): 경로 검색 미리 돌리기, 게시글 댓글 미리받기, 가까운 역 시간표 미리받기. 필요하면 한도를 정해 추가.
- 한계: 실기기에서 렉을 측정하지 못함(원인은 코드로 추정: 캐시 밀림 + 미캐시 방 대기).

## s204 (2026-10-25) 시간표 시트: 닫기 단추 제거 · 머리 고정 · 지금 시 줄 강조
YJ: "닫기버튼은 지워줘. 스크롤시 저 부분은 유지하고 현시간 부분을 하이라이트해줘."
- 엔진 `mapTimetableSheet`(engine/map.js): 제목줄(btn '닫기' 삭제) · 노선/요일/방면 칩 · 첫차·막차·다음 열차 요약을 `head` 로 옮겨 스크롤해도 고정(웹 #nmTtSheet 머리 + 따로 스크롤하는 #nmTtBody 와 같은 구조). 본문 `body` 는 시(時) 줄만. 닫기는 아래로 끌기/뒤로가기로(웹과 같다).
- 몰랐던 버그: 칩 노드는 head 에서만 그려지는데 시간표는 body 에 칩을 넣어 노선·요일·방면 칩이 앱에 안 보였다. 머리로 옮기며 같이 고쳐짐(웹 일치).
- 지금 시 강조(오늘 요일일 때만, 응답 `nowMin`): 지금 시 줄은 금색 바탕·테두리 + 시각 글자 금색 굵게 + 다음 열차 분 굵게, 그 시 이전 줄은 흐리게(웹 .past 를 줄 단위로). 지금 시 줄이 없으면(열차 없는 시간) 다음 열차가 든 줄. 00시대(익일)는 24시 줄. 자동 스크롤(fc)은 이 줄로. 오늘이 아닌 요일을 보면 강조·흐림·스크롤 표시 없음.
- 앱 `ScreenCore` 머리 배치: 바로 이어진 칩 줄들은 가로 미는 구역(chipsTop~chipsBot)을 한 덩어리로(전에는 마지막 줄만). 떨어진 칩 줄(지도 머리: 칩·검색·칩)은 예전 그대로 마지막 줄.
- 웹과 다른 점(정직): 웹은 다음 열차 분을 파란 알약으로 그리고 지난 분마다 흐리게 하지만, 앱은 글 묶음(hl)이 굵게+색만 지원해 '줄 단위' 강조·흐림으로 했다.
- 워커 `route-v2-2026-10-25s204`.

## s203 (2026-10-25) 버스 탭 호출 낭비 줄이기 · 안내 줄 웹 일치
- **좌표 보정 번호 저장**: s202 의 좌표 조회(`getCrdntPrxmtSttnList`)는 비는 정류장마다 앱을 켤 때마다 1건씩 더 불렀다. 웹은 `_tagoNodeFix` 로 저장해 두고 다시 안 묻는다 → 앱도 찾은 번호를 `info.nx['fx|정류장ID'] = '번호|시코드'` 로 돌려줘 기기가 저장하고(LRU 400, 방면 이름·방향과 같은 저장소) 다음부터는 좌표 조회 없이 곧장 그 번호로 도착정보를 받는다. 못 찾은 것은 저장하지 않는다(웹은 굳혔다 — 일시 오류가 영영 남는 약점 보완).
- **안내 줄(웹 `.kbus-empty-row` · `.kbus-err-row`)**: 비면 "운행 정보 없음 ›다시 시도"(옛 글 "도착정보 없음"은 경유노선 줄에만 남는다), 자동 다시 받기 3번을 다 쓰고도 못 받은 카드는 "정보 불러오기 실패 ›다시 시도"(전엔 영영 "불러오는 중"). 엔진은 `bus.fl`(앱이 `busRetryN>=3` 일 때 실음)을 보고 카드에 `em`+`rt`(`mp.rt`)를 준다. 앱은 `ScreenCore` bcard `rt` → 안내 줄 오른쪽 파랑 굵게 "다시 시도 ›", 누르는 자리는 `zs/za` 네 번째 칸. `mp.rt` = 도착정보(ARR)·경유노선(THRU)·좌표 보정 열쇠만 비우고 정류장 목록은 두고 다시 받기(`R_BUS_REF`, 횟수 처음부터).
- **s202 에서 고친 실수**: 이름 옆 방향 글을 안내 줄 글과 같은 `Item.t2` 에 넣어 둘이 겹칠 뻔했다 → 따로 `lmt`.
- **이미 웹과 같아 건드리지 않은 것**: "예상" 재시도 간격은 웹과 같은 엔진 값(`follow.retry`) · 탑승 중 `/board-live` 는 웹과 같이 15초(승차 20분 전부터, 서울은 [탑승] 영점과 같은 중계 캐시를 씀)·`/ride-standby` 는 시각표가 필요할 때만 서버 · 노선 목록 `r` 은 방면 이름·방향이 한 번 받아 같이 쓴다.
- 엔진 버전 `route-v2-2026-10-25s203`. 시험: `map_engine` 190 · `ScreenJvmTest`(방향 글·다시 시도 칸) · `ShellJvmTest`(`mp.rt`) · `shell_native`(s202·s203). 기기 미확인.

## s202 (2026-10-25) 버스 탭 웹 100% 일치 — 좌표 정류장 ID 보정 · 이름 옆 "(○○역 방향)"
- **좌표 ID 보정(웹 `_tagoResolveStop`)**: 본문·이웃·바꾼 ID(ICB1↔ICB3)까지 비면 `getCrdntPrxmtSttnList`(좌표·시코드·30건)로 가까운 TAGO 정류장을 다시 찾아 그 번호의 도착정보를 받는다. 점수 = 거리 − (이름 같으면 300m), 400m 안만 인정, 가장 좋은 후보가 자기 자신·이미 물은 번호면 보정 없음(웹과 같다). 열쇠: 좌표 목록 `t/u(100+i)`(경유노선 족 — 한 번 받으면 둔다), 보정 번호 도착 `g/h(500+i)`(8초마다 비우는 족). 기다리는 동안 카드는 "불러오는 중"(없음으로 굳히지 않는다). 바퀴 한도 `MapCore.BUS_ROUNDS` 6 → **8**(좌표 두 단계가 더해져). 시험: `map_engine` s202 6개.
- **이름 옆 "(○○역 방향)"(웹 `_busFindLandmark`)**: 오는 차 앞 8줄 중 서로 다른 노선 2개의 경유 정류장 목록(방면 이름 `r`과 같은 목록 — 받을 주소 늘지 않음)에서 진행 방향·회차 전 첫 지하철역 > 시청 > 구청 > 동사무소류를 뽑고 노선 다수결. 결과는 `info.nx['lm|정류장ID']`(빈 값 = 못 찾음, 다시 안 묻는다 — 웹은 7일, 앱은 기기 저장소 LRU 400). 카드 JSON `lm`, `ScreenCore` `Node.lm`/`Item.t2·lx·ly·lh`, `ScreenView.drawBcard` 금색 굵게 11 — 이름 뒤 같은 줄에 안 들어가면 다음 줄로 내려가 카드가 그만큼 커진다. 시험: `map_engine` 8개 · `ScreenJvmTest` 3개.
- **(정정, s203)** 위에 적었던 "앱은 8초 전체 갱신이라 호출이 웹보다 많다" 는 **틀렸다**. 앱 버스 탭은 8초마다 받지 않는다 — 처음 열 때·위치가 55m 넘게 바뀔 때·새로고침 단추·받은 지 10분(`BUS_FRESH_MS`)이 넘었을 때만 도착정보를 받고 그 사이 초는 기기에서 줄인다(YJ 결정, `BUS_POLL_MS` 30초는 위치 확인 박자일 뿐). 그래서 웹 `_busPollGap`(30초·60초·90초)을 그대로 옮기면 호출이 오히려 **늘어난다** — 옮기지 않았다. ④ 서울 노선 종류 정렬: 웹도 서울 줄에는 routetp 가 없어 이미 같다.
- **알려진 한계**: 좌표 목록 호출이 네트워크 실패(빈 본문)로 계속 못 오면 그 카드는 "불러오는 중"으로 남는다(웹은 "운행 정보 없음 · 다시 시도"). 실기기·실제 TAGO 응답으로는 못 봤다.
- **엔진 버전** `route-v2-2026-10-25s202`. 배포: route-v2 에 `engine/route-v2-worker.ascii.js` 를 붙여넣는다.

## s201 (2026-10-25) 경로탐색 API 호출 절감 — 출발지 주변 정류장 단계 조회

- **YJ 질문**: "경로탐색시 API를 몇 번 호출하나 · 지금이 최적화인가". 코드 확인 결과 서울 버스 도착(하루 1만 건 한도)이 가장 빠듯 — 한 번 검색이 출발지 주변 6곳 + 승차 정류장 최대 6곳을 한꺼번에 조회했다(캐시 60초/공유 25초).
- **고침(`prefetchAccessLive`, route-v2 워커)**: 걷기 가깝고 목적지 쪽인 앞 `LIVE_ACCESS_FIRST = 3` 곳만 먼저 조회하고, **버스가 잡힌 정류장이 2곳 미만**(야간·노선 적음)이고 앞 3곳이 전부 오류가 아니고 남은 시간이 900ms 넘을 때만 6곳까지 넓힌다. 후보 3곳 이하·예상 시각 모드는 전과 같다.
- **안전망(그대로)**: 고른 경로의 승차 정류장이 조회 밖이면 뒤의 `fillBoardStopLive`가 그 정류장만 채워 다시 찾는다. 알려 둘 약점: 조회 밖 정류장의 실시간이 더 빠른 드문 경우 그 경로가 후보에서 밀릴 수 있다(걷기 먼 정류장이라 차이는 작다).
- **계측**: 진단 `preWide`·`preStops`, 사용량표 `pre.wide`/`pre.narrow` — 며칠 뒤 넓힘 비율을 보고 3을 조정한다.
- **안 한 것**: 앱의 "예상" 재시도(3·6·10·15초)가 서버 전체 검색을 다시 돌리는 구조는 그대로(캐시 덕에 실제 낭비는 작다). 탑승 중 `/ride-standby`·`/board-live` 호출량은 아직 안 셌다.
- **엔진 버전** `route-v2-2026-10-25s201`. 배포: route-v2 에 `engine/route-v2-worker.ascii.js` 를 붙여넣는다. **시험**: 새 `test/prefetch_access_live.test.js` 10개. 서버 실측(실제 TAGO·서울)은 못 했다.
- **s201 추가 (YJ: "기다려도 5초 안에만 뜨고, 새로 조회되면 화면 전체를 다시 새로고침하지 말고 새로운 곳만 스프링되면서 버스가 보이면 돼")**:
  - **서버 대기 5초**: `LIVE_BUDGET_MS` 3000 → 5000. 처음 결과는 실시간 없이(`live=0`) 바로 보이고 실시간은 뒤에서 오므로 기다림이 보이지 않는다. 못 받는 정류장이 줄어든다(위 3곳 먼저 조회의 "예상이 늘 수 있다" 약점도 같이 줄어듦).
  - **바꿔 끼우기(앱 `ShellActivity.postRoute`·`HomeCore.replaceRouteSame`)**: 옛 결과(SWR)나 근사 결과가 이미 떠 있으면 새 응답은 `setRoute`(탭을 "최단시간"으로 되돌리고 펼친 세부를 닫고 경로 번호를 올림) 대신 `replaceRouteSame` — **보던 탭 · 펼친 세부 · 경로 번호는 그대로**, 탐색 시각만 새로. "예상" 재시도(`retryEstimated`)도 같은 길.
  - **바뀐 칸만 스프링(`ScreenView.springChanges`·`markChanged`)**: 새 화면이 오면 칸마다 내용 지문(글 · 시각 · 색 역할 등; 자리·ms 값은 뺌)을 이전 배치와 견주어 **이전에 없던 내용의 칸만** 위에서 10dp · 0.52초 스프링+페이드로 나타내고 나머지는 가만히 둔다. 칸의 절반 넘게 새것이면(다른 화면) 표시하지 않는다. 5초 안에 오는 화면에만 켜진다.
  - **알려 둠**: 칸이 밀려 내려간 경우(위 칸이 길어짐)는 옛 자리에서 미끄러지지 않고 바로 옮겨 간다(내용이 같으면 스프링 없음). 기기 미검증 — `ScreenView`/`ShellActivity` 는 CI 컴파일이 첫 검증, 스프링 손맛은 실기기 확인 필요.
  - **시험**: `shell_native` 61(+1 · SWR 줄 정규식 갱신), `ShellJvmTest` +1(`replaceRouteSame`).

## s200 (2026-10-25) 버스 정류장이 "다른 탭을 다녀와야" 나오던 일 · 커뮤니티 밀기 가로 잠금 · 첫 구간 버스 고르기 팝업

- **YJ 제보(s199 기기 확인 뒤)**: ① 안 나오던 정류장이 다른 탭을 다녀오면 나온다. ② 커뮤니티 좌우 밀기가 잘 안 되고 위아래로 흔들린다 — 왼쪽→오른쪽으로 밀면 왼쪽 칸, 오른쪽→왼쪽으로 밀면 오른쪽 칸. ③ 경로탐색에서 처음에 버스를 타면 10분 안에 오는 버스를 팝업으로 골라 타게.
- **① 원인(직접 시뮬레이션으로 확인)**: s199 로 한 정류장 화면이 끝나려면 엔진과 5바퀴가 든다 — 정류장(0) → 본문·이웃·경유노선(1) → 바꾼 ID(2) → 방면 목록 r(3) → 마무리(4). 그런데 앱은 바퀴를 3으로 막고(`round < 3`) · 캐시 화면을 중간 그림으로 덮지 않으려고 "받을 게 남았으면 그리지 않는" 규칙(`shownNow`)이 있어서, 3바퀴째(방면 r 만 남은 완성 화면)가 **버려지고** 정류장만 나온 처음 화면(불러오는 중/없음)이 남았다. 다른 탭에 다녀오면 기기에 쌓인 값(`busRes`)으로 다시 그려 나왔다. 시험 `map_engine` s200 이 이 체인을 그대로 돌려 5바퀴째에 `st ok` 가 됨을 못박는다.
- **고침**: `MapCore.BUS_ROUNDS = 6`(화면 · 미리 받기 · 조용한 새로고침 모두) + `needOptionalOnly()` — 남은 주소가 방면 목록(r)뿐이면 화면은 이미 완성이므로 **지금 그리고** 방면 글자만 나중에 덧붙인다. 바퀴가 끝나도 마지막 그림은 반드시 그린다.
- **② 원인**: 손가락이 슬롭을 넘으면 곧바로 세로 스크롤로 들어가 목록이 따라 움직였고, 밀기 판정은 손을 뗄 때만 했다. **고침**: 첫 움직임이 가로가 세로의 1.25배를 넘으면 `mode 9`(가로 잠금)으로 들어가 세로 스크롤을 멈추고, 본문이 손가락을 반쯤(최대 36dp) 따라 움직이다 32dp 넘게 밀고 놓으면 칸을 넘긴다(아니면 제자리로 0.18초). 세로로 80dp 넘게 벗어나면 다시 스크롤로 돌아간다(웹 `_SWIPE_MAX_OFF`). 스크롤 중 시작된 몸짓은 넘김으로 치지 않는다. 방향은 그대로 — 손가락 오른쪽 = 왼쪽(이전) 칸, 왼쪽 = 오른쪽(다음) 칸. 커뮤니티 탭에서만 가로로 잠근다(`SwipeHost.canSwipe`). 웹과 다른 점(알림): 웹의 1.2초 제한은 뺐다(끌어 보며 천천히 밀어도 넘어가게).
- **③ 첫 구간 버스 고르기**: 엔진 `rideBusAsk`(첫 대중교통 구간이 버스면 정류장·노선) · `rideBusItems`(정류장 도착정보에서 10분=600초 안의 차 최대 4대) · `dialog.js` 새 종류 `bpick`(카드: 정류장·노선 · "N번째 3분 20초 후 도착" 단추 · 취소 · 고르지 않고 시작) · 워커 `POST /ride/buspick`(`handleRideBusPick` — 시작 요청과 같은 본문, 고를 것이 없으면 `ask:false`). 앱은 `/ride/start` 와 동시에 `/ride/buspick` 을 보내고, 카드가 오면 띄워 고른 번호의 도착 시각(ms, 카드와 함께 온 `info.items`)을 `r.pick.ms` 로 시작 엔진에 돌려준다. 엔진은 `cfg.bl.pickMs` 에 싣고, 승차 대기 중 15초 재보정(`rsBlAsk`)이 `near` 로 그 차에 가장 가까운 도착(±2분 반)을 계속 따라간다(지나가 버리면 탈 수 있는 첫 차로). 노선은 경로의 버스 한 가지만 보여 준다(경로 계산이 이 번호로 되어 있어서) — 다른 번호는 고르게 하지 않는다. 앱은 계산하지 않는다.
- **엔진 버전** `route-v2-2026-10-25s200`(`ride-start.js`+`ride-start-worker.js`, `dialog.js`, `ride-standby.js` → 워커 블록 교체 + handleFetch 에 `/ride/buspick`). **붙여넣기 전에는** 팝업이 안 뜨고(그냥 시작) ①②는 앱만으로 동작한다.
- **시험**: `map_engine` 165(+4 체인), `ride_start_engine` 61(+17), `dialog_engine` 88(+6), `shell_native`(+1). 기기 미검증: 가로 잠금의 손맛 · 팝업 카드 모양 · 고른 버스 따라가기.

## s199 (2026-10-25) 버스 탭 "도착정보 없음" — 웹의 세 보강 이식 + TAGO 방면 · 노선 정렬 · 커뮤니티 좌우 밀기

- **YJ 제보**: 인천 검단에서 주변 정류장 일부(가장 가까운 56m·276m)가 "도착정보 없음", 다른 정류장은 정상. "저런 부분이 또 없는지 전국적으로 웹과 대조해 확인" + "커뮤니티 좌우 슬라이딩 카테고리 넘어가는 모션도 똑같이".
- **원인(웹 `_busArrFetchMerged`/`_loadMapBusArrival` 와 대조)**: 웹은 TAGO 정류장 하나에 ① 같은 자리(60m·같은 이름)에 따로 등록된 **이웃 정류장 도착정보를 합치고**(`_busFindPeers`) ② 본문이 비면 **인천 ID 를 ICB1↔ICB3 로 바꿔 다시** 받고(`_tagoAltNodeIds`) ③ **경유노선 목록(`getSttnThrghRouteList`)으로 뼈대를 깔아** 지금 오는 차가 없는 노선도 "도착정보 없음" 줄로 보였다. 앱 엔진은 본문 하나만 받아 비면 곧장 "도착정보 없음"으로 굳었다. 이 환경에서는 TAGO 를 직접 칠 수 없어 실제 응답으로 확인하지는 못했다 — 실기기에서 검단 정류장으로 확인 필요.
- **엔진(`map.js`)**: `mapBusStopRows` — 정류장마다 본문(a) + 이웃(g, 4i+1..3) + 바꾼 ID(g, 4i — 이웃까지 비었을 때만, ICB1↔ICB3 양쪽) + 경유노선(t) 을 한 바퀴에 부탁하고, 본문에 줄이 있으면 이웃·경유노선은 오는 대로 얹는다(웹 onPartial). 비었는데 바꾼 ID 가 아직이면 "불러오는 중" 유지(성급히 "없음" 안 굳음). 즐겨찾기는 f/h/u. 서울(TOPIS)·경기(GBIS)는 웹처럼 본문만. 이웃 후보는 TAGO 주변 목록 전체(300m 밖 포함). 시 코드 모르면 좌표 상자로 추정(웹 `_tagoCityCode`).
- **줄 정렬**: 웹 `_paintArr` 처럼 종류(간선→지선→광역/급행→마을→순환→그 밖) 먼저, 같은 종류는 빠른 도착 순. 오는 차 없는 경유노선은 각 종류 뒤쪽(같은 값은 받은 순서).
- **TAGO 줄 "→ ○○방향"(웹 `_fetchBusNextStop`)**: TAGO 는 방면을 안 줘서 노선 경유 정류장 목록(큰 본문, `r`+번호)에서 **이 정류장 다음 정류장 이름**(목록에 없으면 종점)을 엔진이 뽑아 `info.nx`({"정류장id|노선id":이름})로 돌려준다. 앱(`MapCore.nxTake/nxJson`)은 **이름만** 저장(400개, 저장소 `bnx`)해 다음 요청 `bus.nx` 로 보내고 큰 본문은 곧바로 버린다. 한 바퀴에 4노선씩, 다른 받기가 다 끝난 뒤에만 부탁(8초 갱신을 붙들지 않게) → 처음 한 동네는 몇 번 갱신하는 동안 방면이 하나씩 채워진다. 서버(`mapSvResolve`)는 r 열쇠를 기다리지 않는다. 응답 노선 id 가 다르면 쓰지 않는다.
- **앱(`MapCore`·`ShellActivity`)**: 도착정보 열쇠 `[afgh]`·경유노선 `[tu]`(8초마다 비우지 않음 · 정류장 목록이 바뀌면 비움 · 못 받은 건 저장 안 함). 이웃·바꾼 ID·경유노선·방면(덤)은 못 받아도 이번 갱신을 버리지 않는다(`coreKey` = a·f 만 꼭). 끌어서 순서 바꾸면 g(4칸)·t 도 같이 옮김. 서버 `failA` 도 a·f 만 센다.
- **커뮤니티 좌우 밀기(웹 `_commSwipeInit`/`_commSwipeStep`)**: 앱에는 이 몸짓이 아예 없었다. `ScreenView` 가 웹 판정값(32px 이상 · 1.2초 안 · 세로로 80px 넘게 벗어나면 스크롤 · 가로 ≥ 세로)대로 알아보고, 칩 줄·고정 줄·단추·입력칸·가로 영역에서 시작한 건 무시(`_swipeBlocked`). 무엇으로 넘길지는 엔진 칩의 순서·켜진 칸을 읽어 정한다(`ShellActivity.commSwipe`): 실시간소통=호선 칩 먼저 → 끝에서 게시판 · 처음에서 오른쪽은 멈춤, 게시판=앞뒤 탭, 뉴스=카테고리 먼저 → 마지막에서 왼쪽은 멈춤(설정으로 안 감) · 처음에서 오른쪽은 게시판, 설정=오른쪽만(뉴스 마지막 카테고리로). 게시판→뉴스는 첫 카테고리(`NEWS_FIRST`), 설정→뉴스는 마지막(`NEWS_LAST`, 엔진 `NW_CATS` 와 같아야 함 — 시험이 지킴).
- **넘어갈 때 모션**: 웹 CSS 에는 카테고리 전환 전용 애니메이션이 없다(탭이 바로 바뀜). 웹에 있는 말풍선 등장 `ltSlideInLeft/Right`(24px 옆에서 + 투명→불투명, 0.34초, cubic-bezier(.22,.8,.3,1))를 같은 값으로 가져와 본문이 미는 방향 반대쪽에서 미끄러져 들어오게 했다(`ScreenView.slideNext`, `saveLayerAlpha`). **웹보다 더한 것** — YJ 가 "모션도 똑같이"라 하셨는데 웹에 전환 모션 자체가 없어 가장 가까운 웹 값을 썼다. 다르게 하려면 `SLIDE_DP`/`SLIDE_MS`.
- **웹과 대조해 찾았지만 이번엔 안 한 것(알려 둠)**: ① 웹의 좌표 기반 ID 보정 `_tagoResolveStop`(바꾼 ID 도 비면 `getCrdntPrxmtSttnList` 로 같은 이름 가장 가까운 정류장 400m 안으로 갈아끼움 + 저장) — 이웃(60m)·ICB1↔ICB3 까지만 이식. D1 정류장의 ID 가 TAGO 와 다른 도시(인천 외)에서 여전히 비면 이 단계가 다음 후보. ② 랜드마크 방향 `(○○역 방향)`(`_busFindLandmark`). ③ 웹의 카드별 갱신 간격(`_busPollGap`: 임박 매 틱·먼 도착 60초·화면 밖 90초)은 앱이 8초 일괄. ④ 서울 TOPIS 줄 종류 정렬은 서울 줄에 종류가 없어 시간순 그대로.
- **시험**: `map_engine` 161(새 s199 18개: 이웃 합침·바꾼 ID·경유노선·방면 뽑기·정렬·즐겨찾기), `map_server_fetch` 32, `shell_native` 58(밀기 · nx 저장 · 열쇠 규칙). 서버 속도 시험의 모의 응답에 경유노선 추가.
- **엔진 버전** `route-v2-2026-10-25s199`(`map.js`+`map-worker.js` → 워커 MAP ENGINE 블록 교체). 배포: route-v2 에 `engine/route-v2-worker.ascii.js` 를 붙여넣는다. **붙여넣기 전에는** 새 앱의 이웃·경유노선·방면이 안 나온다(앱은 엔진이 부탁한 대로만 받는다).
- **기기 미검증**: `ScreenView`/`ShellActivity` 밀기·모션은 CI 컴파일이 첫 검증. 실기기: 검단 정류장 "도착정보 없음" 해소 여부 · 경유노선 줄이 많을 때 카드 길이 · 방면이 채워지는 속도 · 밀기 판정이 세로 스크롤을 방해하지 않는지.

## s228 (2026-10-26) 확정·탑승 진동 + 한진→선광 탑승 정류장 뒤집힘 수정 (route-v2 s228)
- **진동**: `RideService.buzz(Context)` = 45ms · 세기 180 한 번(API 26 미만은 `vibrate(45)`). [경로 확정] 은 `ShellActivity.startRide()` 맨 앞에서, [탑승] 은 앱 시트 · 알약 · 경로 카드 칸(`rideSlot` → `rsAct("press")`) · 오버레이(`dAct("press")`)가 모두 지나는 `ovHost.act("press")` 에서 한 번만 울린다(되돌리기 · 열기 · 닫기는 울리지 않음). 예전 `performHapticFeedback(KEYBOARD_TAP)` 은 뺐다. 시험: `shell_native` 의 '진동(s228)'.
- **한진 대신 선광에서 타라고 나오던 원인**(순환43 하행 한진 42번 → 선광 43번 · 같은 버스가 한진을 먼저 지난다): `shiftBoard`(순환 노선 탑승 정류장 앞당기기/뒤로 밀기)가 `boardAbsSec` 로 두 정류장의 '버스 도착 절대 시각'을 비교한다. 한진은 실시간이 있는데 버스가 곧 와서 걸어서 못 타면(`다놓침`) 대기를 배차 한 바퀴(assumed×2)로 잡고, 선광은 실시간이 비어 있으면 평균(assumed)로 잡아 선광이 120초 넘게 이겨 버렸다 — 같은 버스인데 정보 있는 쪽이 정보 없는 쪽에 진다(간헐적인 까닭: 그 순간 TAGO 가 한진만 주고 선광은 비는 경우).
- **고침(엔진 route-v2 s228)**: ① `neighborLiveList(G, rk, stopId)` — 같은 노선 · 같은 방향의 앞뒤 4정거장(480초 안)에 이 노선 실시간이 있으면 시간 차(`busSegSec` 합 · 아래쪽은 ×1.15, 위쪽은 ×0.85 — 도착을 늦게 알려 놓치게 하는 쪽으로는 절대 틀리지 않게)만큼 옮겨 빈 정류장을 채운다. `busWaitAtRaw` · `boardAbsSec` 가 자기 목록이 없을 때 쓴다(출처 라벨은 `실측` 그대로). ② `shiftBoard`: 원래 정류장이 `실측`/`다놓침`(실시간 근거)인데 후보 정류장이 실시간 근거가 없으면(`real` 아님) 후보에서 뺀다(근거 없는 추정으로 실측을 이기지 않는다). ③ `applyLiveWaits`: 이웃에서 채운 실측 대기는 '이 노선 안 보임'으로 두 배 되지 않는다.
- 시험 `test/neighbor_live.test.js`(11건; `W_PATH` 로 다른 엔진 파일에 돌려 볼 수 있음 — 고침을 빼면 6건이 실패해 옛 버그를 재현한다). ENGINE_VERSION `route-v2-2026-10-26s228`.
- 확인 못 한 것: 실제 TAGO 응답으로 재현하진 못했다(원인은 코드 경로 추적 + 합성 시험). 기기에서 같은 장소에서 다시 보고 `/route-v2-debug` 의 `__loopCand`(`skip(가정치)` 가 찍히는지)를 보면 된다.

## s229 (2026-10-26) — 역까지 이동(자차 이탈) · 대기 알약 이름 · 알약 자동 펼침 · 정차 30초
- **요청(YJ)**: ① 버스 탑승을 눌렀는데 실제로는 자차를 탔을 때 알림에 [역까지 이동]을 두고, 경로 첫 지하철역까지 GPS 로 남은 거리·시간을 보여 줘라. 역에 닿으면 그 시각 가장 빠른 열차를 탄 것으로 경로를 조용히 바꾸고 환승 버튼이 뜨게. ② 대기 알약에 정류장·역 이름이 나와야 한다(`대기 · 테크노파크역 · 인천1호선`). ③ 알약으로 접어 뒀어도 탑승·환승 때가 되면 알약이 펼쳐져 버튼이 보여야 한다. ④ 역 도착 뒤 다음 역으로 넘어가는 게 너무 빠르다 — 약 10초 늦춰라.
- **엔진(`engine/ride-standby.js` · 자바 쌍둥이 `RideStandbyJ.java`)**: 액션 `detour` → `st.dt = { i, name, at }`(첫 지하철 승차 노드 · 앞에 버스 구간이 있고 아직 안 지났을 때만: `rsDtTarget`). 그동안 영점 · 재동기(`rsResync`) · 이탈 판정 · 하차 알림을 쉰다(차로 달리는 중이라 버스 정류장을 지나도 통과가 아니다). 걸음마다 `{ n, d(m), s(초), a }` 를 `dt` 로 내보내고 `ongoing.text`·오버레이 글도 `역까지 3.2km · 약 5분` 으로 바꾼다. 역 150m(정확도 뺀 값) 안이면 `dt.arr`. 다음 걸음에 시각표(`dtTT`: 워커 `rsDetourQuery` → `nt.boardTable`, 폰은 `RideLocal.needsTable` 이 서버 한 번 호출)를 읽어 승강장까지 2분 뒤 가장 빠른 열차로 `rsDtRebase`: 지난 노드 통과 증거를 고르게 적고 뒤 노드 `planMin` 을 열차 시각만큼 밀고/당기며 `xw`(환승 대기)를 세운다(이미 지난 하차·환승 알림은 보낸 것으로 → **조용히**). 시각표 답이 10초 안 오면 계획 시각표(없으면 승강장 뒤 5분). 이탈 출력 `off.stn`(역 이름)이 있으면 앱이 [역까지 이동]을 보인다.
- **앱**: `RideCore`(`offStn` · `dtOn` · `queueAct("detour")` · `rideJson.dt`), `RideService`(`ACT_DETOUR` 알림 버튼 · `liveOffStn`), `ShellActivity.rerouteAsk`(대화상자 가운데 버튼 [역까지 이동] → `rsAct("detour")`), `engine/result.js`(`r.ride.dt` 있으면 경로 카드에 거리·시간 글). 역에 닿아 이어 붙이면 기존 환승 슬롯(`row.slot=transfer`)이 그대로 [환승완료] 를 띄운다.
- **알약**: `rsPillTxt`/`pillTxt` = `대기 · 이름 · 노선`(18자 넘으면 이름만). 닫아 둔(`shr`) 환승 알약은 출발 시각(`dt<=0`)이 되면 `board` 로 다시 펼친다(`rsState0`). 오버레이(`RideOverlay.wantOpen` → `boardOpen()`): 엔진 `rs.st=="board"` 이면 접혀 있어도 펼치고, 사용자가 그 차례(`mode|nm|chip`)를 접으면 그 차례만 다시 안 펼친다(`dismissedRsKey`).
- **정차 20→30초**: `RIDE_ETA_DEFAULTS.stopDwellSec`/`markerDwellSec` (JS · `RideEtaJ.java`). 시험 `ride_eta` 갱신. 영점 GPS 창은 그대로(도착 25초 전 ~ 30초 뒤, `ride-track zeroLeadSec 25 / zeroWinSec 55`; `rsNextMs` 가 도착 −30~+40초 동안 2.5초 걸음). 지하(GPS 없음)는 시각표대로 가다가 다음 역 창에서 다시 맞춘다. 버스는 `progBus`(마지막 통과 노드가 버스)일 때 `busPos`·`motion` 으로 GPS 기준, GPS 가 3분 넘게 끊겨야 시각표로 이어간다 — 탄 수단에 따라 저절로 바뀐다.
- **시험**: 새 `test/ride_detour.test.js` 7건(워크플로 목록에 추가) · `ride_local` 말뭉치 `ride_corpus.jsonl` 재녹화(+ 역까지 이동·알약 30건 → 227건 엔진=자바 일치) · `shell_native` s229 항목. ENGINE_VERSION `route-v2-2026-10-26s229`(`ride-standby` · `ride-eta` sync-module + `embed-shop` RESULT).
- **알려 둔 한계**: 역까지 이동 중 마커·타임라인은 계획(시각표)대로 흐르고 글(거리·시간)이 진짜 진행이다. 열차 시각은 정적 시각표(서울 실시간 도착 아님). 기기 미검증. **배포**: 워커 `engine/route-v2-worker.ascii.js` 를 route-v2 에 붙여넣고, CI APK 를 새로 설치.

## s230 (2026-10-26) — 지하에서 영점이 안 잡혀 마커가 열차보다 뒤처짐
- **증상(YJ, 인천1호선)**: 실제로는 18:14 에 인천시청 · 18:16 에 간석오거리로 가는데 마커는 시각표대로 인천터미널 → 예술회관(열차가 시각표보다 약 3분 앞섬). GPS 영점조절이 안 하는 것 같다.
- **원인(추정 · 모의로 재현)**: `ride-track` 통과 시각(`rtPassTime`)이 정확도 60m 넘는 좌표를 전부 버렸다(`passAccM: 60`). 터널·역사 안 좌표는 정확도가 60~100m 로 나오는 일이 흔해 증거가 하나도 안 남아 마커가 시각표에 갇힌다. 정확도 35m 좌표가 역 근처에서만 들어오면 엔진은 3분 앞선 열차도 따라잡는다(모의 확인).
- **고침**: `passAccM` 60→100(JS `ride-track.js` · `RideTrackJ.java` · 워커 sync). 100m 넘는 좌표는 그대로 버린다. 시험: `ride_track`(90m 사용 · 150m 버림) · `ride_detour` 의 s230(3분 앞선 열차 + 정확도 90m → 18:15:30 마커가 인천시청 이후). ENGINE_VERSION `route-v2-2026-10-26s230`.
- **한계**: 지하에서 좌표가 아예 없거나 정확도 100m 넘게만 나오면(기지국 위치 등) 영점 증거가 없어 시각표를 따른다 — 그 뒤 GPS 가 다시 잡히는 역에서 따라잡는다. 기기 미검증. 배포: 워커 붙여넣기 + CI APK.

## s231 (2026-10-26) — 도착 확정 없이 역 건너뛰지 않음 · 연쇄 2회 실패 → 5분 GPS 탐색 · 실시간 노선 보정 · 정류장 재탐색 금지 · 노선 상세 내 위치 중앙
- **증상(YJ, 인천1호선)**: 임학은 도착하지도 않았는데 마커가 박촌 이동중. **규칙(YJ)**: 첫 승차를 빼고 3정거장 이상 간 뒤에는 지하철이든 버스든 도착 확정이 없으면 역을 건너뛰지 않는다. 지하철은 영점, 버스는 GPS 로 확정된다. 지하철은 도착 확정이 연달아 2번 실패하면 5분 동안 GPS 를 탐색해 다음 역의 영점을 맞춘다.
- **ride-eta `holdAfterStops: 3`(`_rePos` · `_reLegPos` · `RideEtaJ.pos/legPos`)**: 승차 구간(같은 노선·같은 종류의 이어진 정차 노드)에서 승차역 뒤 3번째 정류장부터, 통과 증거(src gps·move·pf)가 그 정류장 이후로 없으면 마커가 그 정류장에 닿지 않고 앞에서 기다린다(`pos.hold` = 그 노드, `pos.ttFrom` = 시각표 위치). 도착 시각·하차 알림은 시각표대로(알림은 `ttFrom`) — 지하에서 GPS 가 없어도 알림은 나간다.
- **ride-standby**: `st.hd/hdLast/xf` 로 '서로 다른 역에서 연달아 실패' 를 센다(제때 확정된 다른 역이 있으면 0부터). 2회 → `st.srch{i,from,until}` 5분 탐색(`rsSearch`: 최근 2분~ 좌표 중 정확도 400m 이하 · 350m 안에서 가장 가까웠던 순간을 통과로 강제). 영점(정상 또는 강제)이 잡히면 `xf` 를 0 으로(다시 GPS 영점부터). 앱은 이미 GPS 를 계속 켜 두므로 '5분 GPS' = 이 탐색 창.
- **실시간 노선 보정(`rsRtArm/rsRtAsk/rsRtApply/rsRtPick`, `rsBoardLive` kind `subrt`)**: `rsSubwayId(노선)` 이 있는 노선(1~9호선·경의중앙 등)만. 연쇄 2회 실패 뒤 영점이 잡힌 바로 그 순간에만 다음 역 한 곳의 도착정보를 묻는다(15초 간격 · 최대 2번 · 3분 창). 답 → `eta.live=[{idx,ms}]`(ride-eta 가 anchor 이후 노드를 그 시각으로 맞춤). GPS 가 시각표와 맞는 동안은 부르지 않는다(API 절약). 인천1호선처럼 ID 가 없는 노선은 GPS 탐색만. 채널은 기존 `ask`(boardlive) → POST /board-live → 다음 걸음 `req.bl`.
- **시험**: `ride_eta`(hold 2건) · `ride_standby` 68건(+ s231 7건) · `ride_local` 말뭉치 재녹화 + s231 54건 → 엔진=자바 281건 일치. ENGINE_VERSION `route-v2-2026-10-26s231`.
- **정류장 화면(앱)**: `ShellActivity.busMove` · `busLocFollow` — 정류장 위치 탭을 보는 중(정류장이 이미 떠 있음)이면 계속 이동 중이어도 실시간 위치로 자동 재탐색하지 않는다(YJ: 수동 재탐색 = 새로고침 단추 `mp.rf` 를 누를 때만). 도착정보 갱신(8초 박자)은 그대로. 처음 그릴 때(정류장 없음)와 탭을 떠나 있는 동안의 조용한 위치 갱신은 그대로. `NetPost.getBusArr` — 첫 길이 1.5초 안에 못 주면 다른 길로도 같이 보내 먼저 온 정상 본문을 쓴다(지하 느린 망에서 5초+4초 걸리던 것). 노선 상세: `ScreenView.applyFocus` — 내 정류장(`mine`) 줄이 새로 나오면 한 번 화면 가운데로 스크롤.
- **한계**: 기기 미검증. 실시간 API 의 열차 고르기는 '내 방향으로 오는 가장 가까운 열차'(이미 들어온 차 제외)라 앞 열차 간격이 매우 짧으면 틀릴 수 있다 — 시각표와 15분 넘게 어긋나면 ride-eta 가 무시한다. 배포: 워커 붙여넣기 + CI APK.

## s232 (2026-10-26) — 혼잡도 카드가 지나는 역을 따라간다 · 옆으로 밀면 지하철 객실 장면(이동 배경 · 정차 시 친구들 승하차)
- **요청(YJ)**: ① 혼잡도를 출발역 고정이 아니라 지금 지나는 역에 맞추되 사용자가 변화를 못 느끼게 조용히 역명만 바꾼다. ② 지하철을 탄 동안 혼잡도 카드를 좌우로 밀면 길동무 친구들이 지하철을 타고 가는 장면 — 달리는 중엔 이동하는 배경, 서면 친구 일부가 랜덤으로 내리고 타는 애니메이션.
- **엔진(계산은 엔진)**: `engine/hcards.js` — 탑승 재료 `f.rd` 로 장면 엔진을 먼저 돌려 `sc0.cong.idx`(지금 역) 노드의 이름·호선으로 `cs.stn/cs.line` 을 덮어쓴다(카드 모양·높이·색은 그대로 — 제목줄 `cgh.nm` 과 24시간 막대만 그 역 것으로 바뀜). 지하철 구간이면 혼잡도 `panel` 에 `sc2`(JSON 글, <6000자)를 붙인다(`hcTrainJs`). `engine/scene.js` `sceneTrain(nodes, first, last, hero, cast, seed)` = 객실 계획: `names[]`(구간 역 이름) · `init`(처음 타고 있는 친구, 비트 = SCENE_CHARS 순서) · `stops[k]=[직전 탑승자, 내림, 탐]` · 첫 역은 변화 없음 · 대표는 종점까지 · 종점에서 모두 내림 · 말풍선 글 · 라벨. 시드는 여정 키(역 목록+대표)라서 역이 지나가도 계획이 안 바뀐다. 달림/섬·도착 시각은 탑승 엔진이 이미 주는 `pos.segs`(`{from,to,a,t0,t1}`, epoch ms) 그대로 — 새 계산 없음.
- **앱(그림만)**: `ScreenCore` panel `sc2` → `Item.sc2/pgN`(뒤따르는 pgN 칸이 첫 쪽). `ScreenView` 두 쪽 카드 — `drawPager`(틀은 두고 안쪽만 가로로 밀어 첫 쪽 칸들 ↔ 객실 장면, 점 둘) · 손가락 mode 10(첫 쪽에서 왼쪽으로, 둘째 쪽에서 오른쪽으로 밀 때만 잡고 바깥으로 미는 몸짓은 화면 넘기기에 양보 · 500dp/s 이상 쓸면 넘김 · 놓으면 부드럽게 정착) · 객실 장면은 기존 `SceneDriver` 를 그대로 쓴다(같은 시트 — 메모리 두 배 아님). 객실 장면에 건네는 건 `RideService.livePos`(= `core.posJson`, 탑승 서비스가 올림) 와 지금 시각뿐. 둘째 쪽이 안 보이면 장면은 프레임을 안 돌린다(배터리).
- **`SceneTrain.java`(순수 자바)**: `SceneCore` mode `"train"`(`setup/step/draw`, `trainPos/trainClock`). 모든 움직임은 '지금 시각'의 함수 — 객실 장면을 중간에 열어도 그 순간(달리는 중·정차 몇 초째)이 바로 나온다. 달림: 터널 벽·간판 불빛이 흐르고 가속·감속 따라 손잡이가 흔들림. 정차: 승강장·역 이름 표지가 들어오고 문이 열리며 내리는 친구는 문으로 걸어 나가고 타는 친구는 걸어 들어와 자리에 앉는다(낮잠 자는 친구 zzz). 시각표가 없으면(위치 모름) 멈춰 서지 않고 계속 달리는 그림. 크기가 바뀌어도 시각표·시계 유지, 같은 여정 재적용은 자리 그대로.
- **시험**: `scene_engine` +1(승하차 계획 불변식) · `hcards_engine` +9(역 따라가기·sc2·버스 없음·워커 내장) · `scene_native` +2(JVM `SceneJvmTest` 11번: 4개 크기 200초 · 시각표 해석 · 중간 열기 · 시각표 없음 + 두 쪽 카드 연결) · `ScreenJvmTest` +4(panel sc2/pgN). 눈으로: `java SceneJvmTest trainframes <시트폴더> <접두> <train.json> W H light|dark 초…`(PNG 덤프).
- **워커**: ENGINE_VERSION `route-v2-2026-10-26s232`. `scene.js` 는 워커 안 '장면 엔진' 구간(`// ===== 장면 엔진 … =====` 다음 줄 ~ `var WX_CODES` 앞)에 들어 있다 — `sync-module` 대상이 아니다(이름 불일치): 그 구간만 본문으로 갈아 끼우고(`handleScene` 등 뒤쪽 글은 그대로) `embed-shop.js` 로 hcards 를 내장한다. ★ `git checkout` 으로 워커를 되돌리지 말 것(로컬 git 이 낡았다).
- **한계**: 기기 미검증(JVM 렌더로만 확인). 객실 장면은 지하철 탑승 확정 중에만(`RideService.running`) 나온다. 인천1호선처럼 실시간 ID 가 없는 노선은 정차·출발 시각이 시각표/GPS 영점 기준. 배포: 워커 붙여넣기 + CI APK.

## s233 (2026-10-26) — 맛집 탭: 도착지가 있으면 '도착역 맛집', 없으면 '주변 맛집'
- **요청(YJ)**: 도착지가 정해지면 도착역 맛집, 없으면 주변 맛집을 보여주고 글자도 그에 맞게. (전에는 도착지가 없어도 가까운 역을 '도착역'이라 불렀다.)
- **엔진 `engine/food.js`**: 사실 `dst`(도착지 있음) 추가 — 앱이 안 보내면 `stn` 이 왔는지로 정한다(`foodFacts`). 도착지 없음이면 제목 `🍽️ 주변 맛집` · 부제 `내 위치 주변`(확인 중 `위치 확인 중...`, 권한 없음 `위치 권한이 필요해요`) · 안내 글도 '내 주변 …'. 도착지 있음은 종전 그대로(`🍽️ 도착역 맛집` · `○○역 인근`).
- **중심 좌표**: 도착지 없음이면 `foodResolve` 의 ctr 을 가까운 역 좌표가 아니라 기기 위치(gps)로 한다(stn 은 가까운 역 이름 그대로 info 에 남는다). 서버 `/food` · 공공데이터 거리가 내 위치 기준이 된다.
- **지도 펼침(`foodPanel`)**: 도착지 없음이면 출발 핀 `내 위치` · 아래 글 `🚶 내 위치 → 가게 도보 경로`. 앱(`FoodCore.panelRequest`)이 `dst`(0|1)를 함께 보낸다 — 앱은 그리기만.
- **시험**: `test/food_engine.test.js` 193 통과(주변/도착역 제목·부제·상태 글·펼침 출발 라벨). 워커 `route-v2-2026-10-26s233`(embed-shop).

## s234 (2026-10-26) — 도보 안내 시트 없앰 · 혼잡도 카드 끝없이 넘기기 · 객실 안 친구들 여러 동작
- **도보 안내 없앰(YJ: 목적지까지 도보 안내는 아예 없애줘)**: 안내 종료(`stopRide`) 1.2초 뒤 뜨던 `openWalkSheet("arrive")` 와 시트 코드(`walk`·`walkRefresh`·`walkLoad`·`walkAct` · `S_WALK` 눌림 분기)를 `ShellActivity` 에서 지웠다. `WalkCore`(순수 자바) · 엔진 `dialog.js` 의 walk 화면은 안 쓰이지만 남겨 두었다(시험 유지). `shell_native` 시험이 `// ───────────── 도보 안내 시트` 머리말을 `rerouteFromHere` 구간 끝 표시로 쓰므로 머리말 줄은 남겨 둔다.
- **끝없이 넘기기(YJ: 우측이든 좌측이든 밀면 무한 반복)**: `ScreenView` 두 쪽 카드 — `pgPage`/`pgPos` 가 끝이 없는 수(제한 없음). 밀면 어느 쪽으로든 다음 쪽(혼잡도 ↔ 객실 장면 번갈아). 그리는 쪽 = `floorMod(floor(pgPos),2)`, 쪽 번호는 멈추면 짝수 칸씩 되돌린다(`pgPage -= k`). 쪽 표시 점은 객실 장면이 보이는 정도로. 예전의 '끝 쪽에서 바깥으로 밀면 탭 이동에 양보' 조건은 없앴다 — 이 카드 위에서는 가로로 밀면 늘 쪽 넘기기.
- **객실 안 안무(YJ: 앉았다 일어서서 다른 자리 · 다양한 행동)** `SceneTrain`: 달리는 동안 12초(`EP`)마다 친구 1~2명이 자리를 바꾼다 — 일어서고(.45초) → 통로로 내려와 걷고 → 새 자리 앞에서 앉는다(`nextEpoch`·`movePath`·`moveAt`; 같은 자리의 친구와 맞바꾸거나 빈 자리로. 자리는 늘 순열(겹치지 않음)). 가만히 있을 때는 9초(`SL`) 칸마다 친구별 시드로 졸기 · 일어나 기지개 · 두리번 · 서성이기(몇 걸음 갔다 돌아옴) · 콧노래/하트/별(`restAt`). 정차 중(`z.stop`)에는 새 자리 바꿈을 시작하지 않는다(`chor` 가 그 칸 끝에서 멈춤) — 문 앞이 막히지 않게; 타고 내리는 친구는 지금 자리(`cur`)에서 걷는다. 무작위는 엔진이 준 시드의 해시만(`h(seed+…)`). `spotOf` 는 처음 자리(시험이 봄), 지금 자리는 `cur`/`prv`.
- **시험**: `SceneJvmTest` 안무 4건(순열 유지 · 150초 자리 바꿈 6번 이상 · 걷기/졸기/앉기/서기 모두 등장 · 정차 중 epoch 0) · `scene_native` 두 쪽 카드/안무 소스 검사. 눈으로: `SceneJvmTest trainframes`(앉은 고양이가 일어나 걸어가 다른 자리에 앉는 컷 확인).
- **워커**: 엔진 변경 없음 — s233 워커(`route-v2-2026-10-26s233`, 맛집 탭) 그대로.

## s235 (2026-10-26) — 모든 호선 방 백그라운드 갱신 · 맛집 탭 좌우 끝없이 넘기기
- **모든 호선 방을 뒤에서 계속(YJ: 모든 호선이 백그라운드에서 계속 작동 · 눌러도 빈 화면 없이 바로)**: 전엔 켤 때 한 번 받고(120초 안 것은 건너뜀) 지금 방만 6초 주기, 앞뒤 2칸만 칩을 옮길 때 다시 받아서 오래 안 본 방은 낡은/없는 화면이 떴다. 이제 `ShellActivity.chatBg`(20초 주기, 앱이 앞에 있을 때) → `chatBgSweep` 이 켤 때 미리 받기가 엔진 칩으로 알아 둔 방 목록(`chatSels`, 'all' + 호선들)을 뒤 스레드 큐(우선순위 2)로 차례로 새로 받아 화면 캐시(`ChatCore` 고스트 `pfChatB` 따로)에 둔다. 지금 보는 방은 6초 주기가 받으므로 건너뛰고, 15초 안에 받은 방도 건너뛴다. 받은 글은 `warm()` 으로 미리 읽어 둬 칩을 누르면 주 스레드가 읽지 않고 바로 뜬다(`keyedShow`).
- **맛집 탭 좌우 끝없이(YJ)**: `commSwipe` 에 맛집 분기 + `canSwipe` 에 "food" — 칩(전체·카페·밥집·…) 순서대로 한 칸씩, 끝에서 더 밀면 반대쪽 끝으로 돈다(`((idx - dir) % n + n) % n`). 칩별 화면은 엔진이 한 번에 만들어 앱이 기억해 두므로(`foodPresent(altOf)`) 요청 없이 바로 뜬다. 쇼핑·커뮤니티 밀기는 종전(양 끝에서 멈춤).
- **시험**: `shell_native` s235 소스 검사(chatBg·chatSels·맛집 순환).

## s236 (2026-10-26) — 아래로 당겨 새로고침(스프링) · 커뮤니티/쇼핑 좌우 밀기 막힘·딱딱함 개선
- **아래로 당겨 새로고침(YJ: 버스가 계속 안 나올 때 목록을 아래로 내리면 스프링처럼 튀어오르며 새로고침)**: `ScreenView.PullHost{canPull,onPull}` + `pullY/pullFrom/pullRelT`. 본문이 맨 위(`scrollY<=0`)에서 아래로 끌면 목록이 고무줄처럼 늘어나고(저항 `0.6/(1+pullY/90)`, 최대 150dp) 그 자리에 고리 화살표가 차오른다. 놓으면 감쇠 스프링(`springF(t, .42, 11)`, ~0.95초)으로 살짝 위로 넘어갔다 제자리로 튀어 오르고, 64dp 이상 당겼으면 진동 한 번 + `onPull()`. `ShellActivity` 가 노선도 버스(`mp.rf` = 위 🔄 와 같은 행동)와 맛집(`refresh`)에 연결. 머리(지도 · 칩)는 안 움직인다(머리 항목이라). 늘어난 동안 터치 좌표는 보정하지 않는다(스프링 0.95초 안에 끝남).
- **좌우 밀기 막힘 · 딱딱함(YJ: 커뮤니티·쇼핑 좌우 스크롤이 자주 막히고 안 부드럽다)** 원인과 처리: ① 첫 움직임이 세로에 조금만 가까우면 그대로 세로 스크롤로 굳어 이후 가로로 밀어도 안 넘어감 → 가로 판정 1.25배→1.0배(`SW_LOCK_SW`) + 세로로 잡혀도 36dp 넘게 확실히 가로(세로의 2.2배, 목록이 20dp 미만 움직임)면 가로로 전환(`SW_RECOVER_DP`). ② 단추 위에서 시작하면 무시되던 것 해제(`swBlock` 에서 `K_BUTTON` 제거 — 입력칸·검색·입력줄·가로 영역·머리·아래줄은 종전). ③ 32dp 이상 밀어야만 넘어감 → 520dp/s 이상 빠르게 쓸면 10dp 만 밀어도 넘김(`SW_FLING_DP`). ④ 손가락을 절반(최대 36dp)만 따라가던 것 → 1:1 로 따라가다 88dp 에서 고무줄처럼 느려짐(`SW_DRAG_DP`·`exp`). ⑤ 놓았을 때 되돌아오는 것: 0.18초 감속 → 0.42초 감쇠 스프링(`springF(.62, 13)`). ⑥ 넘어온 새 화면: 24dp·0.34초 → 56dp·0.38초(같은 곡선).
- **시험**: `shell_native` s199 단언을 새 값으로 갱신 + s236 소스 검사 4건. 기기 미검증(스프링 손맛은 폰에서 보고 `springF` 값 · `PULL_*` · `SW_*` 조절).

## s237 (2026-10-26) — 경고 테두리 빛이 둘레를 따라 달림 · 도착 전 추천 줄(맛집·카페·쿠팡) 살림 · 앱 종료 도착 3분 뒤/5분 뒤 자동 종료
- **테두리(YJ: 테두리를 따라 하이라이트가 돼야 하는데 테두리 자체가 빙글빙글 돈다)**: 원인 — `RideOverlay.Border` 가 캔버스(`cv.rotate`)와 무지개 SweepGradient 를 통째로 돌려, 둥근 사각 테두리가 카드 밖으로 돌고 무지개 띠가 카드 안을 가로질렀다. 이제 카드 둘레 길(`PathMeasure`, 120조각)은 가만히 있고 옅은 무지개 띠(진하기 `OvCore.GLOW_BASE`) 위를 밝은 빛 하나가 달린다(`OvCore.glow/ringAlpha` — 머리 1 → 꼬리 `GLOW_TAIL`=0.34 에서 0, 제곱 감쇠). 한 바퀴 시간은 그대로(`spinMs` 1정거장 전 1.1초 · 2정거장 전 6초). 조각 길은 크기가 바뀔 때만 만들고 그릴 때 새 객체 없음.
- **추천이 안 나오던 원인(YJ: 도착 전 맛집·카페·쿠팡이 안 나온다)** ① 한 정거장 전에 '내릴 준비' 줄(getoff)이 추천 줄을 덮었다(`rsRows` 우선순위) → 도착 전에는 getoff 를 없앴다. ② 추천 문구(/reco-text)는 탑승 전에 한 번 받아 둔 글만 쓰는데, 못 받았거나 시간대가 달라지면 한 여정에 한 번뿐인 추천이 영영 안 떴다 → `RideService.fireReco` 가 받아 둔 글이 없을 때만 지금 서버에서 바로 한 번 받는다(`recoLive`, 알림 + 오버레이 줄 같이).
- **아이템별 클릭 유도 문구(YJ: 시간 · 날씨에 따라 매번 다르게)** — 엔진 `reco-text.js`: `rtxAd` 가 셋째 줄 `m`(≤16자 클릭 유도 문구)을 아이템 종류(점심·저녁·야식·카페·쿠팡)·도착 시각·날씨(비·추위·더위)·주말·늦은 밤/이른 아침에 맞춰 고른다(`RTX_TEASE`, `rtxPickWx` — 날씨 문구를 앞세우고 기본 문구 둘을 섞음, 고르기는 호출 씨앗이라 여정마다 다름). 앱은 날씨를 안 보내므로 `handleRecoText` 가 좌표로 `sceneWeather`(Open-Meteo, 10분 캐시, 2.5초 제한)를 받아 `weather` 로 쓴다(문구 · 쿠팡 고르기도 같이 날씨를 탐). 앱 쪽은 받은 글을 그리기만: `RideCore.recoAd` 가 `go` 를 읽고(없으면 맛집/쿠팡 보기), `ride-standby` `rsActs`/`RideStandbyJ` 가 8자로 자르며 전달, 버튼 폭 78→100dp([확인] 46→42dp).
- **앱 종료(YJ: 도착 3분 뒤에 뜨고 안 누르면 5분 뒤 자동 종료)** — 엔진 `ride-standby.js`: `rsRows` 의 getoff 는 `arrived && now-arrivedAt >= RS_END_BTN_MS(180000)` 일 때만(문구 '도착했어요' · 응원 · [앱 종료]), `doneAfterSec` 180→300(5분 뒤 `done+quit`). 도착 알림을 꺼 둬도 기준 시각이 서도록 `rsOverlay` 가 도착(`curPos>=dest.seqPos`) 때 `st.arrivedAt` 을 찍는다. 옛 `arrivedAt+150000` 붙잡기 해제 규칙은 뺐다. Java 쌍둥이 `RideStandbyJ`(rows · arrivedAt · doneAfterSec · rcAd go) 도 같이. 도착 줄의 [안내 종료](rs)는 그대로.
- **시험**: `reco_text` +6(버튼·셋째 줄 길이·날씨 풀·여러 모양·날씨 서버 연동), `ride_standby`(추천은 한 정거장 전에도 · 앱 종료 3분 · go 전달 · 5분 done), `ride_overlay_level` 앱 종료 3분/5분/알림 꺼도 2건, `ride_local` 서비스 소스 점검 갱신 + 녹화본 `ride_corpus.jsonl` standby 재녹화(6건 변경) + 신규 17건(추천 줄 · 도착 직전/직후 · 3분 · 5분) → 엔진=자바 298건 일치, `ShellJvmTest` 테두리 빛, `shell_native` s237.
- **워커**: ENGINE_VERSION `route-v2-2026-10-26s238`(`ride-standby` · `reco-text` sync-module + embed-shop). YJ 가 이 워커를 붙여 넣어야 날씨·새 문구가 나온다(앱만 먼저 깔아도 추천 줄 · 앱 종료 타이밍은 폰 안 엔진이라 바로 적용).
- **한계**: 기기 미검증(테두리 빛 속도·굵기, 버튼 글이 7자에 맞는지는 폰에서 보고 `RTX_GO`/`GLOW_*` 조절). 0~7시 도착은 추천 시간대가 아니라(`arrSlot` 'none') 줄이 안 뜬다.
- **s238 보정(YJ: 버튼 이름이 아니라 특정 식당·카페·쇼핑 아이템을 추천하라)**: 추천 줄 버튼 글 `go` 는 일반 문구(`RTX_GO` 목록)가 아니라 추천한 그 가게·상품 이름이다 — `rtxGoLabel(이름)` = `<이름> 보기`(괄호 뒤 제거, 5자 넘으면 4자+…, 8자 안). 첫 줄 `a`(가게 · 메뉴 / 상품명) · 둘째 줄 `b`(날씨·요일 감성 문구) · 셋째 줄 `m`(날씨·시간 클릭 유도)은 그대로. 버튼 폭 100dp. 워커 `route-v2-2026-10-26s238`(위 s237 워커를 이것으로 바꿔 붙인다). `reco_text` 시험 갱신(버튼=대상 이름).

## s239 (2026-10-26) — 죽전 지방 표시 수정 · 수도권/지방 자료 분리 점검 · 세부경로 점 맥박 부하 줄임
- **죽전이 지방으로 나옴(YJ)**: 원인은 코드가 아니라 `engine/home-stations.js` 자료 — 수인분당선 죽전 좌표가 대구 죽전(35.85,128.54)으로 들어가 있었다(`mp.start`/`mp.dest` 가 그 좌표로 경로를 찾음). 같은 식으로 지방 좌표를 단 수도권 11개 행도 고침: 중앙(수인분당·4호선) · 양정 · 양원 · 운천 · 용문 · 금곡(경춘) · 화정(3호선) · 동천(신분당) · 동백(에버라인) · 고촌(김포골드). 지방 행·멀리 있는 정상 수도권 행(천안·아산·연천·춘천 등)은 그대로.
- 권역 분리 규칙(`mapPickRow`/`mapLinesOf`/`mapFind`/`mapNearest`, `homeStnFind` 의 이름|권역 묶음)은 s208 때 이미 있었다 — 자료만 맞으면 수도권에서는 수도권 줄만 나온다.
- 시험: `map_engine` ③-2 — 수도권 노선 행은 좌표 상자(위도 36.7~38.2 · 경도 126.3~127.9) 안 · 같은 좌표를 수도권과 지방이 함께 쓰지 않음 · 죽전 reg=seoul → 수인분당선(용인) / reg=daegu → 대구2호선 / 노선 힌트. 워커 `route-v2-2026-10-26s239`(`embed-shop.js` 로 HOME 표 다시 내장).
- **버벅임(실기기 미측정)**: 노선도(`MetroMapView`)는 비트맵 캐시 + 뒤 스레드 그리기라 구조는 그대로 둔다(JVM 으로 센 그리기 양: 처음 배율 채움 ~2,700 · 선 ~540 · 경로 조각 ~5만, 확대할수록 급감). 확인된 낭비 하나를 고침 — `ScreenView` 세부경로에서 '지금 가는 구간'이 보이면 맥박 점 때문에 **화면 전체를 매 프레임(최대 120Hz)** 다시 그렸다. 이제 점 자리만 33ms 간격, 전체는 1초에 한 번(줄 바탕·시간 갱신용). 펼침 움직임(`tdAnim`)은 예전처럼 화면 박자.
- 아직 남은 후보(실기기에서 눈으로 확인 후): 머리 흐르는 문구(`marqDrawn`)·타일지도 내 위치 고리(`tmDrawn` 50ms)·`hrDrawn` 은 여전히 화면 전체 재그림 — HW 가속에서는 부분 무효화도 `onDraw` 전체를 다시 기록하므로 간격을 늘리는 쪽이 효과적. 노선도 이동 중 빈 가장자리가 보이면 `MetroMapView.startRender` 의 여백(0.2)/`considerRender` 문턱(0.55)을 키운다(메모리 ↑).
- 기기에서 볼 것: 죽전(수도권 지도)→출발/도착이 용인 위치인지 · 경로탐색 세부경로 스크롤이 더 부드러운지.

## s240 (2026-10-27) — 설정 화면을 웹 설정 탭과 같은 구성·순서로
- 요청(YJ): "설정화면도 웹이랑 똑같이". 기준은 `ios-reference/index.html` 의 `settingsTabView`. 웹의 실험 스위치 카드(네이티브 X 화면 켜기 등)는 웹 폴백용이라 앱에는 의미가 없어 옮기지 않는다.
- **카드 순서**(웹과 같음): 커뮤니티 아이디 → 알림 설정 → (갤럭시) 백그라운드 유지 → 안내 정확도 → 출퇴근 브리핑 → 캐릭터 시계 위젯 → 하차 추천 → 다른 앱 위에 표시 → 개발자 도구 → 테마 → 약관·정책. 예전 '기능 설정' 한 묶음(눌러서 여는 5줄)은 없앴다.
- 각 기능 카드 = 웹 카드와 같은 제목(15 굵게)·설명(12)·아래 한 줄(눌러서 같은 내용의 하위 화면을 연다. 출퇴근·오버레이는 오른쪽에 켜짐/꺼짐). 입력이 많은 부분(시간·장소·요일 고르기, 시험 버튼들)은 기존 하위 화면 그대로 — 동작·저장값은 건드리지 않았다.
- 현재 아이디 상자: 웹 `#curIdBox` 처럼 두 줄(작은 '현재 아이디' 아래 금색 굵은 아이디). 갤럭시 카드: 웹처럼 금색 전체 폭 단추(`pg.sam`). 한계: 상자 안 두 줄의 글자 크기를 따로 줄 수 없어 13 한 가지(웹은 12/15).
- 엔진 `settings.js` + 시험 `settings_engine` 229(카드 순서·아이디 상자·갤럭시 단추·카드 제목 7분/5분). 워커 `route-v2-2026-10-26s240`.
- 기기에서 볼 것: 설정 탭 카드 순서·간격이 웹과 같은지, 각 카드 아래 줄을 눌러 하위 화면이 열리고 뒤로 가기로 돌아오는지.

## s241 (2026-10-27) — 반응 속도 점검: 측정 기록(개발자 도구) + 글자 폭 기억
- 요청(YJ): "약간 버벅이는 부분들이 있나 응답 및 반응속도도 점검해줘". 점검 결과: **엔진 계산은 화면당 0.02~0.11ms**(설정 0.11 · 지도 팝업 0.08 · 역 검색 0.04 — 병목 아님). 응답 체감은 네트워크 왕복(Worker + 외부 API)과 앱의 주 스레드 일(배치·그리기)이 좌우한다. 이 샌드박스는 Worker 에 닿지 않아 실제 응답 시간은 못 쟀다.
- **측정 도구 추가**(`PerfLog`, 순수 자바): 그리기 한 번(`ScreenView.onDraw`) · 화면 구성 한 번(`relayout`) · 서버 요청 한 번(`NetPost.send` 한 곳, 주소의 ? 앞 경로별)의 ms 를 모은다. 질문·위치 같은 내용은 담지 않고 앱을 끄면 사라진다. **설정 > 개발자 도구 > 반응 속도 기록**에 엔진(`settingsPerfLines`)이 글로 보인다(그리기 17ms · 구성 16ms 넘는 비율, 최대, 서버 평균/최대/실패, 판정: 느린 비율 5%↑ 또는 최대 100ms↑ · 서버 평균 800ms↑ 를 짚음). [기록 지우기] = `perf.reset`.
- **개선 하나**: `ScreenView` 글자 폭 기억(`widthMemo`) — 8초마다 오는 새 화면은 글이 대부분 같아서 배치 때 같은 글을 다시 재지 않는다(결과는 같고 밀도 바뀌면 비움, 6000개 넘으면 비움).
- 앞서(s239) 고친 것: 세부경로 점 맥박의 전체 재그림.
- 시험: settings_engine 236 · shell_native 75(+PerfLog 컴파일 목록) · ShellJvmTest(PerfLog 집계) · widget_native 7. 워커 `route-v2-2026-10-26s241`.
- 기기에서 할 일: 평소처럼 쓰다가 설정 > 개발자 도구 > 반응 속도 기록을 열어 판정 줄을 알려 주세요 — 느린 곳(그리기/구성/서버 경로)이 숫자로 나옵니다.

## s242 (2026-10-27) — 좌우 밀기는 엔진이 정한다: 실시간소통·뉴스는 끝없이 돈다 · 게시판은 실시간소통/뉴스로
- **YJ**: 실시간소통에서 김포골드라인 다음은 게시판이 아니라 전체로(계속 반복) · 뉴스도 IT 다음은 전체로 · 게시판에서 좌우로 밀면 실시간소통/뉴스. + 규칙 재확인: 계산은 엔진, 앱은 그림만.
- **구조**: 화면 규격에 `sw` 추가 — `{ l: 행동, r: 행동, lh/rh: 머리(탭 칩) 쪽 행동인가, lc/rc: 뉴스로 갈 때 먼저 켤 카테고리 }`. l = 왼쪽으로 밀기, r = 오른쪽으로 밀기, 없으면 멈춤. 앱 `ShellActivity.commSwipe` 는 `body.currentScreen().swL/swR` 를 그대로 실행하고 미끄러지는 그림만 낸다(칩 순서·끝에서 도는 계산·`NEWS_FIRST/LAST` 상수 삭제).
- **엔진**: chat(호선 칩 끝없이: 마지막 → 전체) · news(카테고리 끝없이: IT → 전체) · board(왼쪽 = `cc.news` + 전체, 오른쪽 = `cc.chat`) · settings 최상위(오른쪽 = `cc.news` + 마지막 카테고리 IT, 왼쪽 없음 — NW_CATS 끝과 같음을 시험이 확인) · shop(양 끝에서 멈춤) · food(끝없이). 화면 버전 board/chat/news/food 3 · settings 는 sw 를 지문에 넣음 · shop rev 끝에 `:s`(옛 화면이 sw 없이 남지 않게). 워커 `route-v2-2026-10-27s242`.
- **바뀐 동작**: 뉴스·실시간소통을 밀어서 설정/게시판으로 가던 길이 없어졌다(탭을 눌러서 간다). 설정 하위 화면에는 sw 가 없어 밀어도 멈춘다.
- 시험: chat/news/board/settings/shop/food 엔진 sw · ScreenJvmTest(sw 읽기·엉터리 거절) · shell_native(commSwipe 는 sw 만 실행, 앱에 계산 없음).
- 기기 미확인: 실제 미끄러지는 느낌과 새 화면이 늦게 올 때의 되돌림. 워커 배포 전에는 옛 화면(sw 없음)이라 밀어도 멈춘다.

## s243 (2026-10-27) — 설정탭은 단독: 좌우 밀기 없음
- **YJ**: "설정탭 좌우 슬라이딩 없어야해 단독이야". 설정 최상위에서 s242 가 넣었던 `sw`(오른쪽 = 뉴스 IT)를 뺐다. 이제 설정 화면 규격에는 `sw` 가 없고 어느 쪽으로 밀어도 아무 일도 없다(앱 쪽 변경 없음 — 엔진이 안 주면 멈춘다).
- 시험: settings_engine(sw 없음 단언). 워커 `route-v2-2026-10-27s243`.

## s244 (2026-10-27) — 위젯 잠자리 개편: 캐릭터마다 소품과 함께 그린 '자는 장면'
- **YJ**: "잠자는 공간인데 캐릭터들의 몸이 다 나와있어 · 좀더 고화질이고 행동에 맞는 애니메이션 · 캐릭터별 자는 모습의 특징(고양이 캣타워 / 올챙이는 물속·웅덩이에 zzz / 독수리 나무에 매달려 / 비숑 솜사탕처럼 웅크림 / 갈색 강아지 엎드림 / 두더지 흙집)".
- **방식**: 예전엔 걷는 스프라이트를 눌러 담고(`sq`) 벡터 집(개집·바구니…)을 그렸다. 이제 **3D 로 새로 그린 장면 한 장**(소품+잠든 모습, 256px 칸 4×4 = 16프레임 반복, `assets/chars3d/<id>_sleep.webp`)이 걷는 모습과 같은 자리에서 서서히 바뀐다(`Ch.mix`, 들어갈 때 `alpha+mix=1`).
  · lovel: 캣타워 꼭대기 분홍 쿠션에서 턱을 괴고(꼬리는 몸을 감싸고 끝이 까딱 · 장난감 공이 흔들) · chaeng: **몸은 안 보임** — 물웅덩이에 번지는 물결 고리와 올라와 톡 터지는 방울만 · sul: 큰 가지에 거꾸로 매달려 날개로 몸을 감싸고 천천히 흔들 · dolsom: 하늘색 방석 위 솜사탕처럼 동그랗게(숨 쉬는 몸, 머리를 가슴에 파묻고 꼬리가 덮음) · ppopu: 빨간 매트 위 엎드려 턱을 괴고(꼬리는 늘어뜨림) · dudung: 흙덩이를 쌓은 흙집, 문턱에 머리만 내밀고 안전모는 지붕에 걸어 둠(삽은 집 옆).
- **움직임**: 시트 16프레임(숨 쉬기·꼬리·물결·방울·흔들림) × 초당 5프레임(`WidgetSim.sleepCfg` fps). 잠든 뒤 **30초만** 200ms 간격으로 갱신(`WidgetCore.SLEEP_SHOW_MS`)하고 그 뒤는 멈춘 그림 한 장(배터리). 시간이 길면 `SLEEP_SHOW_MS` 를 늘리면 된다.
- **코드**: `WidgetSim`(hides=항상 true · houseSize 새 값 · `sleepCfg(id)` = {칸 크기(캐릭터 키 배수), 바닥점 x/y, fps, zzz 자리 x/y} · ENTER/SLEEP/EXIT 가 mix 를 움직임 · 잠자리 간격 1.35 키) · `WidgetArt`(`sleepScene` — 벡터 집 그림 삭제 · zzz 는 장면의 머리 자리에서) · `WidgetCore`(잠든 뒤 30초 갱신).
- **도구**: `tools/chars3d/scenes.js`(장면 6개) · `sleep.html`(렌더 하네스) · `export_sleep.py`(시트·`sleep_meta.json`) · `rs.py`(한 장 미리보기). 값(칸 크기·바닥점·zzz 자리)은 `sleep_meta.json` 에서 `WidgetSim.sleepCfg` 로 옮긴 것이다. 장면을 고치면 `python3 export_sleep.py <ids>` → assets 로 복사 → sleepCfg 갱신.
- 설정 > 위젯 설명 문구 갱신(엔진). 워커 `route-v2-2026-10-27s244`.
- 시험: widget_native(잠든 동안 `<id>_sleep` 칸만 그려짐 · 프레임 0~15 · 시간이 가면 프레임이 돎 · 들어갈 때 alpha+mix=1) · settings_engine.
- **기기 미확인**: 실제 위젯에서 크기·겹침(시계 숫자 위에 올라오는 높이), 30초 갱신의 부드러움, 독수리 거꾸로 매달린 모습이 마음에 드는지.

## s245 (2026-10-27) — 내 위치 공유를 움직이는 GIF 로: 마커 깜박임 + 길동무 친구가 노선선 위를 오간다
- **YJ**: "내위치 내보내기를 gif로 해서 마커 깜박이고 길동무 친구들 중 하나가 랜덤으로 돌아다니게".
- `ShareArt.gif(ctx, share, pal, seed)`: 카드 바탕(기존 그림에서 현재역 마커만 뺀 것)을 프레임마다 복사해 ① 마커(연한 테두리 + 퍼지는 물결 + 깜박이는 점) ② 친구(걷는 시트 한 칸, 발이 노선선 위)를 얹고 `GifEnc` 로 묶는다. 글·역·시각은 엔진이 준 것 그대로(앱은 짓지 않는다).
- `ShareAnim`(순수): 친구 6마리 중 무작위 한 마리가 선 위 두 점(80~140 단위 떨어진)을 오간다 — 98프레임(마커 깜박임 14프레임의 7배라 반복이 끊기지 않음) × 70ms ≈ 6.9초, 양 끝에서 잠깐 멈춰 돌아선다, 걸음은 간 거리에 맞춰 시트를 넘겨 미끄러지지 않는다.
- `GifEnc`(순수): 256색(0=투명, 지킬 색 → 중앙값 분할), 달라진 네모만 담는 프레임(disposal 1), 무한 반복. 카드는 보통 ~200KB.
- `ShellActivity.shareLoc`: GIF 를 만들어 `image/gif` 로 공유, 만들다 실패하면(에러 기록 후) 예전처럼 PNG. `ShareProvider` 가 `.gif` 를 열고 형식을 안다.
- 시험: `test/share_gif.test.js` + `ShareGifJvmTest`(ImageIO 로 다시 읽어 복원 · 무작위 크기 · LZW 사전 비움 · 반복 · 순간이동 없음) · PIL 로도 열림 확인.
- **기기 미확인**: 카카오톡이 GIF 를 움직이게 보여 주는지(앱마다 다름), 안드로이드에서 그리는 실제 모습(여기선 같은 계획을 AWT 로 그려 확인), 만드는 시간(98프레임, 백그라운드 스레드).

## s246 (2026-10-27) — 내 위치 = AI 승무원과 같은 동 이름 · 장소가 바뀔 때 함께 걸으며 배경이 이어짐 · 배경 날씨는 내 위치 날씨
- **YJ**: ① "내위치를 AI승무원에서 보여주는 00동으로 맞춰줘" ② "캐릭터들이 있는 애니메이션의 배경이 바뀔때 … 캐릭터가 이동하면서 새로운 배경이 기존배경과 자연스럽게 이어지도록 — 실제 캐릭터가 이동하면서 배경도 같이 바뀐다는 느낌" ③ "비·눈·바람 등 기상상황에 맞춰 배경도 같이 … 사용자의 지역의 날씨".
- **① 동 이름**: `HomeCore.setGpsStart(lat, lng, dong)` — 출발칸 글자는 `hc.dongNow()`(AI 승무원 카드와 같은 출처 · 같은 이름), 모르면 "내 위치". 늦게 알아내면 `HomeCore.relabelGps`(입력 중이 아닐 때만)로 바꾼다. 엔진에 보내는 이름(`Loc.qname`/`sendName`)은 계속 "내 위치" — 엔진(rhead 의 '출발=내 위치' 판정 등)이 그 글자를 알아본다.
- **② 장소 전환**: 엔진은 `look.pdir`(+1 오른쪽/-1 왼쪽, 20분 칸마다 고정)만 정한다(`scenePanDir`). 앱 `SceneCore.startPan`: 캐릭터들은 화면 안에서 함께 걷고(상태 `pan`, 발걸음 배율 = 땅 흐르는 속도/걸음 속도, 느슨하게 모여 섬), 옛 배경은 반대쪽으로 흘러 나가며 새 배경이 `panF()`(≤64) 폭으로 점점 진하게 겹쳐 이어진다(`drawPanBack`, 10줄 스트립 알파). 옛 거리의 차(`oldTraffic`)는 옛 배경과 같이 흘러 나간다. 끝나면 `st=walk` 로 평소 놀이 복귀. 날씨·시간대만 바뀌면 이동 없이 1.1초 크로스페이드(`snapshotFade`). 움직임 줄이기/크기 변경/모드 전환은 예전 그대로(바로·TV).
- **③ 날씨**: (a) 장면 날씨는 기기 위치(gps) 날씨만 쓴다(`hcards.js` wxS) — 위치를 모르면 경로 출발역 날씨로 대신하지 않고 '날씨 모름'. (b) **버그 수정**: 날씨 서버(wxMeteo)가 바람을 m/s 로 주는데 장면·출퇴근 브리핑은 km/h 눈금(14/28/30)이라 바람 효과가 사실상 안 났다 → `wind_speed_unit=kmh`.
- 워커 `route-v2-2026-10-27s246`(장면 엔진 구간 + hcards 내장 갱신).
- 시험: scene_engine(pdir·바람 눈금) · hcards_engine(내 위치 날씨만) · SceneJvmTest 7b(양방향 전환·화면 안 머묾·겹침 폭·복귀·크로스페이드·움직임 줄이기) · ShellJvmTest(동 이름 표시/서버 이름 분리/늦은 이름) · panframes 모드로 프레임 확인.
- **기기 미확인**: 실제 폰에서의 부드러움(프레임 시간), 전환이 5분 갱신 주기 안에서 일어나는 타이밍(장소 칸이 바뀐 뒤 홈이 다시 받을 때), 동 이름이 늦게 잡히는 첫 순간의 "내 위치" 깜박임.

## s247 — 호선 방 넘길 때 빈(회색 뼈대) 화면 없애기
- 원인: 못 받은 방으로 넘기면 `showSkeleton` 이 범용 회색 뼈대를 그려 칩 줄까지 사라졌다.
- 고침: 엔진 `chatScreens` 의 `alts`(기존) 로 모든 방의 '불러오는 중' 화면(칩 줄 유지 · 고른 칩만 바뀜)을 한 요청으로 받아 `chatLoad` 에 둔다(`ChatCore.loadingBatchRequest/parseLoadingBatch`, `ShellActivity.chatLoadBuild`). 못 받은 방은 이 화면을 먼저 보인다. `chatBgSweep` 은 지금 방에서 가까운 방부터.
- 엔진·워커 변경 없음 → 워커 재배포 불필요.
- 기기에서 확인 못 한 것: 앱을 처음 켠 직후 배치가 오기 전 첫 진입은 예전 뼈대로 폴백. 뉴스/쇼핑/맛집 분류 넘김은 아직 범용 뼈대.

## s248 — 시간표 '아직 받지 못했어요' 없애기(서버가 채움 + 미리 받기) · 가까운 정류장 두고 다음 정류장에서 태우지 않기
- **시간표**: 시트를 열 때 '화면 요청'과 '시간표 요청'이 동시에 나가 노선 목록이 비었거나 응답이 엇갈리면 빈 res 로 '자료를 아직 받지 못했어요'가 나왔다. 이제 `f.tt.sv=1` 이면 `/screen/map`(map-worker `mapTtFill`)이 `ntEnsure` 의 시각표로 이 역의 모든 노선(+고른 노선·요일)을 직접 채워 **한 번에 완성된 화면**을 준다. 채운 것은 `info.fill` 로도 돌려주고 앱(`MapCore.onTt`)이 모아 다음 요청에 res 로 보낸다. 못 채우면(`need` 가 남음) 예전 길(`ttWantFetch` → `/next-train`)로 한 번만 잇는다.
- **미리 받기**: 역 팝업이 뜬 직후 `ttWarm()` 이 첫 시간표 요청(`ttInitRequest`)을 보내 두고(150초 유효), 시간표 단추는 그 화면을 바로 쓴다. 열 때 `ttFetch` 를 따로 부르지 않는다.
- **승차 정류장**(s249 에서 넓히기 추가): `accessNodes(…, nearFirst)` — 출발지 쪽 버스 정류장은 가장 가까운 곳 + max(150m, 그 거리의 절반) 안만 후보(반대편 길 포함). 앱이 준 주변 목록(allowBus)이 있어도 같다. **가까운 정류장들에 없는 노선(route_key)이 있는 정류장만** 도보 10분(`BOARD_EXPAND_M` 720m) 안에서 넓힌다(같은 노선뿐이거나 노선 정보가 없으면 뺀다). 노선 색인이 비면 예전 동작. 도착지 쪽은 건드리지 않는다. 지하철역·즐겨찾기 승차(prefBoard)는 그대로. `shiftBoard`(순환선 뒤쪽 정류장으로 옮겨 타기)는 첫 정류장이 사용자에서 500m 안이면 하지 않는다.
- 시험: `test/access_near_bus.test.js`(신규), `map_server_fetch`(시간표 서버 채우기), ShellJvmTest(첫 요청 = 미리 받기 요청 · fill 모으기 · need 한 번만), shell_native(미리 받기 연결).
- 엔진 변경 → 워커 `route-v2-2026-10-27s248` 재배포 필요. 앱만 먼저 받으면 옛 워커는 sv 를 무시해 예전처럼 동작(need 가 남아 기기가 받음).

## s250 — 세부경로 시트에서 하단탭 살리기 · 탈 버스 고르기는 여러 대일 때만
- **세부경로 시트(`openDetailSheet`)**: 창을 탭 막대 위까지만 덮고(`w.setLayout(MATCH, tabsScr)`, 위 정렬) 어둡게 하는 0.82 는 창 안(root 배경 0xD1000000)에서만 — `FLAG_DIM_BEHIND` 를 쓰지 않아 하단탭·탑승 시트가 밝게 보이고, `FLAG_NOT_TOUCH_MODAL` 로 그 영역 터치는 앱이 받는다. 탭을 누르면(`E_TAB`) 세부경로를 닫고 그 탭으로 간다.
- **탈 버스 고르기(`/ride/buspick`, 엔진 s250)**: 10분 안에 오는 버스가 **하나뿐이면 묻지 않는다** — 응답은 `{ask:false, auto:{ms,sec}}`, 앱(`busPickAsk`)이 그 도착 시각으로 바로 `/ride/start` 를 다시 불러 그 버스를 따라간다. 둘 이상일 때만 카드를 띄우고 단추 글은 `순환43번 (9분 36초 후)`(버스 번호 + 예상 시간).
- 워커 `route-v2-2026-10-27s250`(s249 의 정류장 확장 포함) 재배포 필요. 옛 워커면 예전처럼 한 대여도 묻는다.

## s251 — 날씨 API 한도를 다 쓰면 날씨 연동을 하지 않는다 (YJ)
- Open-Meteo 무료 한도: 분 600 · 시간 5,000 · 일 10,000. 비상업 용도만 무료 — 오버레이 추천(광고)을 붙이기 전까지는 무방하다고 YJ 확인. 광고 후에는 유료 플랜 또는 다른 API 필요.
- `wxMeteo`(scene-worker.js)가 429 를 받으면 `WX_COOL_UNTIL` = 지금+10분: 그동안 API 를 부르지 않고 `sceneWeather`·`cbWeather`·위젯 한마디 모두 날씨를 내지 않는다(옛 캐시 포함). 장면·브리핑은 날씨 없이(wxKnown=false) 그린다.
- 게시판 워커(`workers/src/board-writer.js` → `guarded/`, **별도 워커**)의 `getWeather` 도 429 면 10분 쉬고 null(옛 값 3시간 사용 규칙은 429 일 때만 끈다). 다른 실패는 예전대로.
- 워커 `route-v2-2026-10-27s251` + 게시판 워커(guarded/board-writer.js) 재배포 필요.

## s252 — 출퇴근 브리핑 설정창을 웹처럼 · 하차 추천 팝업 (YJ)
- 출퇴근 알람 설정(`settingsPageCm`): 예전 목록 줄(navrow) 4개를 없애고 웹 #cmCard 처럼 두 칸씩 나란히 — 위에 이름(출근 출발지/도착지, 퇴근 출발지/도착지), 아래에 입력 상자 모양 칸(`settingsFieldPair`). 값이 없으면 웹과 같은 흐린 안내 글(placeholder), 누르면 장소 고르기(cm.pick.*). 이를 위해 button 노드에 `al:'left'`(글을 왼쪽에 붙임) 추가 — ScreenCore 파싱/배치(`Item.left`), ScreenView.drawButton.
- 하차 7분 전 추천 전달 규칙(웹 `_arrFireAlertNow` 와 같다): 앱 화면을 보는 중 → 팝업 하나만(엔진 `/screen/dlg` kind:`reco`, [맛집·쿠팡 보기] [확인]) · 다른 앱 위이고 오버레이를 쓸 수 있고 추천 줄이 있으면 → 오버레이가 펼쳐지며 추천 줄(알림 없음, 기존 `wantOpen`) · 그 밖 → 알림. 판단은 `RecoNotify.route`, 팝업은 `ShellActivity.recoPopup`(못 띄우면 알림으로 대신).
- 워커 `route-v2-2026-10-27s252`(s251 포함) 재배포 필요.

## s253 — 홈 장면 날씨 알약 삭제 · 'AI 승무원' → '길동무 브리핑' (YJ)
- 홈 혼잡도 장면 왼쪽 위 '저녁 · 맑음 12°' 알약(idle tag)을 없앴다 — 바로 아래 브리핑 카드의 날씨 문장과 겹침. 시간대·날씨는 장면 그림(look)에 그대로 반영. 탑승 중 알약(타고 가는 중 등)은 그대로.
- 홈 카드 제목 'AI 승무원'(hcards) · 카드 제목 'AI 승무원 브리핑'(aicard) → '길동무 브리핑'. 워커 `route-v2-2026-10-27s253` 재배포 필요.

## s254 — 시간표 자료를 기다리는 동안 '불러오는 중' 막대 (YJ)
- 시간표 시트에서 자료를 아직 못 받았을 때(받는 중 · 요청 전) '○호선의 시간표 자료를 아직 받지 못했어요' 대신 '○호선 시간표를 불러오는 중이에요' + 0→99% 막대 + 퍼센트(새 노드 `lbar`, 규격 CAP 26). '받지 못했어요'는 서버가 '자료 없음(noData)'이라 확정한 노선에만. 실패는 예전처럼 '다시 시도'.
- 진행률은 시간 곡선(1.8초 시정수, 99%에서 대기) — 실제 받은 양이 아니다. 자료가 오면 막대 줄이 내용으로 바뀐다. 옛 앱(CAP<26)은 글('불러오는 중…')만.
- 워커 `route-v2-2026-10-27s254` 재배포 필요(앱 CAP 26 이상에서만 막대).

## s255 — 식당 한가운데서 '내 주변 등록 음식점 정보가 없어요' (YJ, 송도1동)
- 운영 서버(공유 저장소·맛집 서버)는 이 환경에서 직접 부를 수 없어 원인을 코드로 추적: ① `/food-pub` 이 공공데이터의 **빈 답**(오류 봉투가 아닌 성공 응답의 0곳)도 칸에 30일 저장 → 한 번 빈 답이 저장되면 그 칸은 한 달간 '없음'. ② 앱이 공유 저장소의 빈 답(0곳)을 정상으로 믿고 공공 직접 호출을 건너뜀. ③ 맛집 서버 응답에 `items` 가 없어도(오류 봉투) 정상 '가게 없음'으로 취급.
- 수정: 워커 — 빈 답은 KV 에 저장하지 않고, 이미 저장된 빈 칸은 10분만 믿고 다시 받는다(`FOODPUB_EMPTY_MS`). 앱 — 공유 저장소가 0곳이면 공공 서버 3쪽을 직접 받아 보고(`pageCount > 0`), `items` 없는 서버 답은 실패(srvOk 거짓), 두 쪽 다 비었는데 공공 쪽이 아예 안 읽히면 failed(→ '불러오지 못했어요 · 새로고침').
- 앱 쪽 수정만으로도 (워커 배포 전에) 직접 호출 길로 받아진다. 워커 `route-v2-2026-10-27s255` 재배포 필요(이미 저장된 빈 칸 풀림).

## s256 — 경로 탐색 반응 · 탑승 버튼 시점 (YJ)
- 탑승 버튼: 처음 탈 차의 시트가 '알약(wait)'에서 [탑승] 버튼이 있는 'board' 로 바뀌는 때를 도착 2분 전 → **10분 전**(`RS_WAIT_LEAD_MS`). 환승 차량은 그대로 2분. 사용자가 접어 두면(close) 2분 전까지 알약 유지(`st.wait.shr`), 알약을 누르면 다시 열림. 이르게 누르면 엔진이 예약으로 처리(기존 규칙). 오버레이도 같은 rs 값을 그리므로 같이 10분 전부터 펼쳐진다.
- 경로 탐색 느림: 엔진 `/warm`(첫 경로 계산 예열 — 서울역→수원 한 번)을 앱이 한 번도 부르지 않고 있었다 → `preconnectBus`(켜자마자·복귀·탭 이동, 20초 간격 중 90초에 한 번)에서 뒤 스레드로 부른다. 서버 격리마다 60초에 한 번만 실제로 돈다.
- 한계(정직): 운영 서버를 이 환경에서 못 불러 경로 계산 시간을 직접 재지 못했다. 예열은 '콜드 스타트' 분만 줄인다. 느림이 계속되면 YJ 개발자 도구의 반응 속도 기록(`/screen/result`·`/route-v2-app` 평균·최대 ms)을 보내 주면 병목을 짚는다.
- 워커 `route-v2-2026-10-27s256`.

## s257 (2026-10-27) 지하철 대기 = 역 안 승강장 · 객실/승강장 역명 · 마커 되돌아감 방지
- 엔진 `scene.js`: 지하철 wait 는 `inside:true` + `sta`(기다리는 역) + 실내 look(날씨·바람·시간대 무관, 날씨 반응 동작 없음). venue 는 옛 앱 호환으로 'sub' 유지. 앱은 `ScenePlatform.back` 으로 승강장만 그리고 하늘·비·바람·햇빛·차·우산을 쓰지 않는다. 같은 wait 에서 버스↔지하철이 바뀌면 `venueKey` 로 장면을 다시 만든다.
- `SceneTrain`: 창밖 승강장 간판은 방금 떠난 역(shift≥0)/곧 닿을 역(shift<0)을 따라간다 · 달리는 중 '다음 역', 도착 10초 전부터 '이번 역' · 달리는 동안 객실을 훑던 흰 번쩍임 제거.
- `ride-standby.js rsMonoPos`: 새 시각표가 지난번 마커 자리보다 뒤로 가면 그 구간 출발 시각만 당겨 자리를 유지(t1 그대로). 승차 되돌리기·다른 여정이면 해제. GPS 확정(영점) 판정 자체는 건드리지 않았다.

### s257 추가 (YJ 19:57~19:59: 타임라인 마커 2개 · 중앙 정렬 · 지난 칸 회색 · 영점)
- **마커 2개의 원인**: 파란 점(내 위치)은 앱이 부드럽게 옮기고, 엔진이 뒤로 보낸 값은 앱의 '역주행 방지'(`syncMk` back 가드)가 무시한다. 그런데 금색 '지금 칸'·회색 '지난 칸'(`hr`/`ps`)은 엔진이 화면 값을 줄 때 정한 채라 새 값을 그대로 따라가 둘이 갈라졌다. **고침**: `ScreenView.drawTrk` 가 마커가 있으면 화면에 보이는 마커 자리(`mkCurX`)에서 `hh`(엔진 값 0.9) 이상 가면 그 칸이 '지금' · 그 앞 칸은 회색으로 다시 정한다(`Item.ci` = 줄 안 자리). 엔진 `rhead` 는 `mk.hh` 를 내리고, 출발 칸도 마커가 지나가면 `ps`(회색).
- **마커 가운데**: `ScreenView` 가 마커가 가운데 오도록 줄(`bandX`)을 따라가게 한다(손가락으로 밀면 6초 쉼). `ScreenCore.stack` 의 band 줄은 마커가 있을 때 양 끝에 여백(lead/endX)을 둬 첫·끝 칸도 가운데 올 수 있다.
- **마커 뒤로 가기(엔진)**: `ride-standby.js rsMonoPos` + 폰 안 쌍둥이 `RideStandbyJ.monoPos`(실제 기기의 5초 걸음은 자바) — 새 시각표가 지난번 마커 자리보다 뒤면 그 구간 출발 시각만 당겨 자리를 유지. `test/fixtures/ride_corpus.jsonl` 재녹화(state.mk 추가, 그 밖의 차이 0) + 가드가 작동하는 6건 추가 → `ride_local` 304건 엔진=자바 일치.
- **영점(GPS 도착 확정)**: 원인을 기기 기록 없이 단정할 수 없어 코드는 바꾸지 않았다(s230·s231 한계 그대로: 지하에서 좌표가 없거나 정확도 100m 초과면 증거가 없다). 대신 `RideService.zeroDiag` — 역별 영점 판정(상태·표본·가까움·멂·최단 거리)과 '영점/마커 되돌아감/도착 확정/GPS 탐색' 메모가 바뀔 때만 오류 기록에 남긴다(탑승 한 번에 최대 60줄). 다음에 '영점이 안 된다' 하면 오류 기록의 `RIDE_ZERO`·`RIDE_NOTE` 줄로 원인을 본다.

## 2026-10-27 s258 — 마커 70% 상한 · 도착 추천 동기화/재시도 · 진단 로그 (워커 route-v2-2026-10-27s259)
- **마커(YJ 선택 1번)**: `rheadTrkMark` 에서 이동 중(구간 f→t) 비율 r 을 `RTRK_MK.cap = 0.7` 까지만(점프 sn · 대기 w 제외). 도착(시각표·GPS 증거)으로 f 가 넘어가면 그때 다음 칸. 앱·타임라인 화면(워커)만 해당 — 오버레이 칸 줄·장면은 그대로. **기기 미확인**(열차가 빠르면 70% 에서 잠깐 서 있는 것처럼 보일 수 있다).
- **도착 추천(카페·식당·쿠팡) 동기화**: 엔진 `rcDis:-1`(= 지금 보이는 ad 닫기)·`rcRetry:1`(= recoKey/recoAt 비워 다시 판정) 추가(JS+Java 쌍). 앱 팝업의 [확인]·[보기]·닫기 → `RideService.recoDone()` → 오버레이 줄 정리 + 알림 취소. 오버레이 [확인]·[보기] → `recoClosedHere()` → 앱 팝업 닫기 + 알림 취소. 보내기 실패(통신)는 세 번까지 `retryReco`.
- **왜 안 떴는지는 미확정**: 오류 로그에 `RIDE_RECO 이유=… 시간대=… 발사=… 남은=…분`(판정 이유: off·noeta·window·dup·recent·ok) 와 `RIDE_RECO 보내기 실패` 가 남는다. 다음에 안 뜨면 그 줄로 원인을 본다.
- 진단 추가: `RIDE_NOTE`(연착·재동기·통과·지연), `BUS_ARR`(버스 도착정보 못 받음/빔). 버스 도착정보 대기 5/4초 → 8/5초, 8초 갱신 중 일부만 비어도 온 것은 쓰고 빈 곳만 다시 받는다. 알약 테두리: 접혀도 alert 1·2 무지개.

## 2026-10-27 s259~s260 — 추천 한 번만 · 날씨·요일별 메뉴 · 메뉴↔식당 짝 (워커 route-v2-2026-10-27s260)
- **앱(RideService)**: 추천 보내기 처음 + 다시 2번 = 모두 3번까지, **한 번이라도 성공하면(`recoSentOk`) 이후 발사·재시도 없음**.
- **엔진(reco-text.js)**: 메뉴를 무작위가 아니라 날씨·요일 가중치로 고른다(`rtxPickMenu`/`rtxMenuWeight`) — 추운·비·눈 → 국물류(+비 오는 날 따뜻한 메뉴), 더움 → 시원한 메뉴(국물 감점), 주말 → 여유로운 한 끼(파스타·피자·삼겹살·초밥…), 평일 점심 → 빠른 한 끼(덮밥·국밥·돈가스…), 금요일·월급날 저녁/야식 → 보상 메뉴(삼겹살·곱창·족발·회…), 월요일 → 뜨끈한 것. 쿠팡은 원래 날씨·요일 반영(`shop.js` WEEKEND/WEEKDAY·rain·temp).
- **짝 맞추기**: 메뉴를 추천하면 그 메뉴를 파는 식당을(점심 본문도 `🍚 오늘의 점심 · 메뉴` + `근처에서 드실 거면 · 식당…`), 메뉴 파는 곳이 없어 식당만 고른 경우는 식당 분류에서 메뉴를 뽑아 같이 보여 준다(`rtxMenuFromCat`). 오버레이 줄(`rtxAd`)은 원래 `식당 · 메뉴`.
- 주의: 점심 본문 첫 줄이 `🍚 이 근처 한 끼` → `🍚 오늘의 점심 · 메뉴` 로 바뀌었다(웹 글자 대조 시험은 없음 — reco_text.test.js 갱신). **기기 미확인.**

## 2026-10-27 s261 — 쿠팡 추천: 비 안 오는 날 우산·레인부츠 제외 · 날마다 달라지는 추천 (워커 route-v2-2026-10-27s261)
- **원인**: 아침/밤 시간대 목록에 '우천대비' 테마가 있어 비와 상관없이 시간대 가산점(+100/+45)을 받았고, 이름 '레인부츠'의 '부츠'가 가을 계절 단어와 맞아 +90 을 더 받았다. 비 점수(-55)는 날씨를 받았을 때만 깎였다.
- **고침(`engine/shop.js`)**: `shopIsRainGear`(테마 우천대비 또는 이름 우산·레인·장화·우비·판초·빗물·방수) 이고 `ctx.wet`(강수 30%+ 또는 날씨 글에 비·소나기·눈)이 아니면 -400(사실상 제외, 날씨 못 받았을 때 포함). `shopThemeJitter`: 날짜·테마별 고정 흔들림 ±22(하루 안에선 결정적). `reco-text.js rtxPickShopItem` 도 마른 날 우산류를 한 번 더 걸러낸다. 웹 쌍둥이(`ios-reference/index.html _shopScore`)도 같은 규칙으로 맞춤(shop_engine 동등성 시험).
- 시험: shop_engine(마른 날 위쪽 8개에 우산류 없음 · 비/소나기면 올라옴 · 14일간 윗줄 5가지+), reco_text(상품 고르기 마른 날 제외).
- 한계: 앱이 최근 추천 상품 목록(`shopRecent`)을 보내지 않아 '어제 본 상품 피하기'는 없다(날짜 흔들림과 도착 시각 씨앗으로만 달라짐). **기기 미확인**.

### s262 — 쿠팡 최근 추천 기억 (앱만 바뀜 · 워커 변경 없음)
- `ShopRecent.java`(순수 자바): 보여 준 쿠팡 상품 이름을 최대 20개·5일 기억(`add/names/inject/itemName`). `RecoNotify.withRecent/remember`가 SharedPreferences(`shop_recent`)에 저장·읽기.
- 요청(`/reco-text` 바로 받기 · 미리 받기)에 `"shopRecent":[…]` 를 실어 보내면 엔진 `rtxPickShopItem`이 그 이름을 뺀 나머지에서 고른다(전부 최근이면 다시 허용). 알림/팝업을 실제로 띄운 뒤에만 기억한다. 설정의 시험 알림도 기억에 남는다. **기기 미확인**.

## 2026-10-27 s263 — 탭 안 카테고리 미리 받기 (YJ: 앱 켜면 미리 받아 두고, 카테고리 전환이 버벅·안 됨 · 계산은 엔진) (워커 route-v2-2026-10-27s263)
- **쇼핑**: 예전엔 카테고리 8개 안팎을 앱이 서버에서 하나씩 차례로 받고 연달아 2번 실패하면 나머지를 포기했다. 이제 엔진 `shopScreen` 이 `alts=1`(GET) / `"alts":1`(POST)이면 모든 카테고리 화면을 한 번에 계산해 `out.alts[카테고리]` 로 준다(각각 따로 요청한 화면과 글자까지 같다 — shop_engine 시험). 앱 `shopCallAll`/`shopSplitAlts` 가 alts 를 떼어 `shop|카테고리` 캐시에 넣는다(옛 워커면 예전처럼 하나씩).
- **쇼핑 날씨**: 쇼핑 요청에 위치(0.1° 단위)를 싣는다 — 이전엔 위치가 없어 엔진이 날씨를 몰랐고(s261 규칙상 비 오는 날에도 우산류가 안 나왔다). 워커는 날씨를 2.5초 안에만 기다린다.
- **노선도 지하철 호선 칩**(전체·1~9호선·공항·경의중앙·수인분당·신분당): 칩마다 열쇠가 따로라 눌렀을 때 뼈대 + 네트워크 대기였다 → 칩마다 머리·본문을 `/screen/batch` 한 번으로 미리 받는다(칩 목록은 엔진의 머리 화면에서 읽는다).
- 이미 되어 있던 것: 소식(alts), 대화방 전부, 맛집 칩(앱 안 계산 altOf), 노선도 지방 노선.
- 한계(정직): 기기 로그·화면 없이 '버벅임'의 렌더 쪽 원인은 확인 못 했다 — 이번 수정은 '데이터가 없어서 기다리는' 경우만 없앤다. **기기 미확인**.

## 2026-10-28 s264 — 쇼핑 탭 좌우 밀기 끝없이 돈다 (워커 route-v2-2026-10-28s264)
- `engine/shop.js shopScreenOf`: `sw.l`/`sw.r` 를 `(si±1) % n` 으로 — 마지막 칩에서 왼쪽 = 처음(추천) · 처음에서 오른쪽 = 마지막 칩(맛집·소식과 같다). 앱은 엔진이 준 sw 를 그대로 실행하므로 앱 코드 변경 없음. shop_engine 시험 갱신. **기기 미확인**.

## 2026-10-28 s265 — 타임라인 왼쪽 시작·10초 스프링 · 하차 가장 가까운 역 · 출발지 동네 역 우선 · 버스 번호 고르기 (워커 route-v2-2026-10-28s265)
- **타임라인(앱)**: `ScreenCore.stack` 의 trk 앞 여백(lead) 제거 → 처음엔 경로·마커가 왼쪽 끝에서 시작, 진행할수록 마커가 가운데로. `ScreenView` 는 손 뗀 뒤 `BAND_RETURN_MS`(10초)가 지나면 스프링으로 마커를 가운데로 되돌린다(만지는 동안·미끄러지는 동안은 안 돌아옴).
- **하차(엔진 코어 `optimizeAlight`)**: 이름이 같은 더 이른 정류장(아라역 4번 출구 vs 3번 출구)을 막던 `ALIGHT_MIN_GAIN 60초` 규칙을 완화(`bestHit`). 실기기 확인 못 함.
- **출발지 동네 역 우선(`accessNodes`, nearFirst 일 때만)**: 출발지에서 3km(`HOME_STN_M`) 안 가장 가까운 지하철역은 늘 출발 후보로 두고, 그보다 `HOME_STN_EXTRA`(1km) 넘게 먼 역은 후보에서 뺀다(아라역 vs 계양역). 진단 `stat.homeStn`. 한계: 계양역이 버스 환승으로만 나오는 경로(버스→계양역)는 이 규칙으로 안 바뀐다 — 실제 사례 로그 없이는 확정 못 함.
- **버스 번호 고르기**: 코어가 버스 구간마다 같은 정류장→하차 정류장을 가는 다른 번호들을 `subPath.altBus` 로 낸다(`busAltNos`). `ride-start.js` 가 첫 버스 구간의 altBus 를 `cfg.bl.alts` 로 싣고, `/ride/buspick`(`handleRideBusPick`) 은 내 번호 + 대체 번호들의 10분 안 도착을 번호마다 빠른 2대씩 모아(`rideBusItemsMulti`) 한 팝업에 보여 준다(줄마다 `no`). 앱은 고른 줄의 `no` 를 `r.pick.no` 로 돌려보내고(`RideCore.startBody(...,pickNo)`), 엔진이 첫 버스 구간 번호를 그 번호로 바꿔 안내(실시간 도착도 그 번호로 추적). 번호가 다른 차가 둘 이상이어야 묻고, 하나뿐이면 `auto:{ms,no}`. 한계: 첫 버스 구간만 · 구간 시각·결과 카드 글자는 계획 번호 그대로.

## 2026-10-28 s266 — 환승역 대기: 시각표 기준 · 승강장 위치가 탑승으로 잡히지 않게 · 오류 로그 화면 (워커 route-v2-2026-10-28s266)
- **원인(YJ: 아라역 14분 도착 후 대기를 눌렀더니 14분 탑승처럼 · 위치 못 찾음)**: ① 환승역(지하철) 승차 노드 근처에 GPS 가 있으면 영점이 그 역을 '통과'(= 탑승)로 잡아 계획 시각(버스가 닿은 14분)에 탔다고 나왔다. ② 환승 대기(`st.xw`)는 예정 시각이 밀리면 풀렸다 다시 서서 마커가 환승 칸 ↔ 버스 하차 칸을 오갔다. ③ 환승 구간은 시각표 다음 차를 묻지 않아 계획 시각을 그대로 보였다.
- **고침(`engine/ride-standby.js` + `RideStandbyJ.java` 둘 다)**: `rsAtBoard`(승차 노드 150m 안에서 걷는 속도로 머문 기록) 로 역 도착 인정 · `st.xAl` 로 붙잡기(깜박임 없음) · 처음 도착 인정 때 버스 하차 노드를 통과로 기록 · 환승 대기 중 `rsBlAskX` 가 `/board-live`(kind sub)로 시각표 다음 차를 물어(승강장 1분 뒤부터, 15초 간격 6번, 답이 있으면 그 차 출발 75초 뒤 다시) 답을 `eta.live` 로 적어 역 시각을 옮긴다 · 환승 대기(지하철) 동안 `dtHold` 로 영점이 승차역 근처를 통과로 안 잡는다 · 시각표 출발 20초가 지나도 승강장 근처 위치 기록(60초 안, 150m 안)이 없으면 자동 승차 처리(`rsXCommit`) 후 이후 GPS 영점이 이어 간다.
- **한계**: 인천1호선은 서울 실시간 도착정보가 없어 시각표(`nt.boardTable`)만 쓴다 — 그 노선 시각표가 워커에 없으면 계획 시각 그대로다(실기기·실데이터 미확인). 환승이 버스인 경우는 이번에 안 바뀜.
- **오류 로그(`ErrCore.pageFacts(st, budget)`)**: 40건을 전부 주소(GET)에 실어 서버가 f 6000자 초과로 400 → 빈 화면이었다. 최신 기록부터 주소 한도(인코딩 6400자) 안에서만 싣고 나머지 개수는 `more`(엔진이 '오래된 N건은 [복사]로' 안내). 복사는 전체. (옛 워커여도 앱 쪽 한도로 열린다.)

## 2026-10-28 s266 — 환승역 대기: 시각표 먼저 · 이후 GPS 영점 · 환승 전후 3분 GPS 촘촘히 · 오류 로그 화면 (워커 route-v2-2026-10-28s266)
- **원인(YJ: 아라역 14분 도착 후 대기를 눌렀더니 14분 탑승처럼 · 18분 탑승 뒤 계양 23분 도착인데 시간이 이상)**: ① 환승역(지하철) 승차 노드 근처 GPS 를 영점이 '통과'(= 탑승)로 잡아 역에 닿은 시각(계획상 14분)이 탑승 시각이 됐다. ② 환승 대기(`st.xw`)가 예정 시각이 밀리면 풀렸다 다시 서서 마커가 환승 칸 ↔ 버스 하차 칸을 오갔다. ③ 환승 구간은 시각표 다음 차를 묻지 않아 계획 시각(버스가 닿는 시각)을 그대로 보였다. ④ 시각표로 탔다고 확정한 직후에도 영점이 승차 통과를 역에 닿은 시각으로 다시 덮어썼다.
- **규칙(YJ)**: 버스는 GPS 우선 · 지하철은 시각표 먼저 전진 → 이후 GPS 영점. 환승 목적지에 닿았다고 판단되면(`rsAtBoard`: 승차 노드 150m 안에서 걷는 속도로 머문 기록 · 한 번 인정하면 `st.xAl` 로 붙잡아 깜박임 없음) 앞 구간 마지막 노드(버스 하차)를 통과로 적고, 환승 대기 중 시각표 다음 차를 `/board-live`(kind sub)로 물어(`rsBlAskX`: 승강장 1분 뒤부터 · 15초 간격 6번 · 답이 있으면 그 차 출발 75초 뒤 다시) `eta.live` 로 역 시각을 옮긴다. 그 차 시각 20초 뒤에 **첫 열차는 일단 탔다고 보고 자동 승차**(`rsXCommit`) → 이후 GPS 영점이 바로잡는다. 환승 대기 동안은 영점이 승차역 근처를 통과로 안 잡는다(`dtHold`) · 확정한 환승 승차 노드는 영점이 덮어쓰지 않는다 · 시각표 다음 차를 못 구하면(6번 실패) `st.xFree` 로 풀어 예전처럼 위치 증거에 맡긴다.
- **환승 전후 3분 GPS(`rsXferNear`)**: 모든 구간의 승차 노드와 마지막이 아닌 구간의 하차 노드(환승 하차) 표시 시각 앞뒤 3분(`RS_XFER_WIN_MS`)은 승차 대기 중이어도 `nextMs` 를 2.5초로(영점·도착·탑승 확인). 위치 기록 자체는 늘 계속 모은다.
- **쌍둥이**: `engine/ride-standby.js` + `RideStandbyJ.java` 둘 다. `test/fixtures/ride_corpus.jsonl` 을 새 엔진으로 다시 녹화(달라진 곳은 nextMs · xAl/xwAt · bl/ask · 버스 하차 통과 기록뿐임을 확인)하고 환승 장면 113건을 더했다 → 서버 JS = 폰 자바 311건 일치. 새 시험 `test/ride_xfer_next.test.js`.
- **한계**: 인천1호선 시각표(`nt.boardTable`)가 워커에 없으면 계획 시각 그대로(`xFree`) · 환승이 버스인 경우는 이번에 안 바뀜 · 실기기 확인 못 함.
- **오류 로그(`ErrCore.pageFacts(st, budget)`)**: 40건을 전부 주소(GET)에 실어 서버가 f 6000자 초과로 400 → 빈 화면이었다. 최신 기록부터 주소 한도 안에서만 싣고 나머지 개수는 `more`(엔진이 '오래된 N건은 [복사]로' 안내). 복사는 전체. (옛 워커여도 앱 쪽 한도로 열린다.)

## s267 (2026-10-28) — 버스에서 환승한 지하철 구간도 역 사이 '중간 이동'을 그린다 (도착 판정 규칙은 그대로)
- **증상(YJ, 인천1호선 · 부평구청행)**: 지하철을 탄 뒤 마커가 역 위에서 역 위로 건너뛰고 역 사이 이동이 안 나온다(임학→계산→경인교대, 갈산→부평구청). YJ 확인: 역 도착 판정(GPS)은 잘 된다 → **건드리지 말 것**.
- **원인(코드로 확인)**: 구간 중간 위치 `pos`(from/to/ratio/segs)는 `eta.timetableFirst`(= 첫 구간이 지하철, `ride-start.js`)일 때만 `rideEta` 가 계산한다. 첫 구간이 버스인 경로는 지하철을 탄 뒤에도 pos 가 없어 마커가 노드에서 노드로 뛴다.
- **고침(범위를 '보여 주기'로 한정, 엔진 → 자바 쌍둥이 동일)**: `ride-standby rsTtSub`(자바 `ttSub`) — 가장 뒤 통과 노드가 지하철이고 다음 정차 노드가 같은 노선 지하철이며 승차 대기·미탑승이 아니면 그 걸음의 ride-eta 입력에 `ttSub:true`. `ride-eta` 는 `ttSub` 면 `pos` 만 더 만든다(`holdAfterStops` 역 앞 대기는 적용 안 함). 도착 시각·연착(증거 없음 → 밀기)·영점·재동기·이탈·dr 은 **전부 기존 GPS 우선 그대로**. 처음부터 지하철인 경로(timetableFirst)도 그대로.
- **시험**: `ride_eta` +1(ttSub: pos 만 생기고 etaMs 동일 · hold 없음) · `ride_standby` +1(버스→지하철 환승 14분, GPS 따라가며: 매 구간 중간 위치 · 되돌아감 없음 · 영점 6개 이상 정상) · 녹화본 재녹화(s266 환승 5건만 pos/overlay 차이) + 166건 추가 → 엔진=자바 477건 일치. ENGINE_VERSION `route-v2-2026-10-28s267`.
- **한계**: 기기 미검증. 위치(GPS)가 안 잡히는 지하에서는 기존대로 예정 시각이 지나면 연착 보정(지금+30초)으로 마커가 다음 역 앞에서 기다린다 — 'GPS 못 잡으면 시각표대로 전진' 규칙을 이 경로에 전면 적용하는 건 YJ 가 도착 판정이 잘 된다고 해서 보류(원하면 `ttSub` 를 연착·재동기 규칙까지 넓히면 된다 — 이번 작업 중 구현해 시험까지 했다가 되돌렸다). 버스→버스 환승 대기는 손대지 않음.

## s268 (2026-10-28) — 지하철 규칙 2가지를 구간마다 적용 (서울 실시간 노선 / API 없는 노선) · 영점 연속 실패 → 시각표 전진 · 3회 실패 → 실시간 API · 하차까지 반복
- **YJ 규칙**: ① 실시간 위치가 있는 서울 지하철 — API 로 현재 위치·환승·탑승 확정 → 이후 시각표 전진 + GPS 영점 보정, 영점 실패 땐 시각표대로 가다가 **연속 3회 실패하면 실시간 API 로 내 차량 위치 맞추기**, 하차까지 반복. ② 실시간 API 없는 노선 — 탑승·환승 확정 뒤 무조건 시각표 전진 + GPS 로 1~2분 오차 영점, 하차까지 반복. 다음 수단이 버스면 버스 규칙(GPS 우선), 지하철이면 위 둘 중 해당하는 것.
- **s267 까지의 상태(보고한 사실)**: 시각표 우선 `eta.timetableFirst` 는 '처음부터 지하철'인 경로 전체에만 켜짐(ride-start). 버스→지하철은 GPS 우선, 지하철 시작 경로는 뒤의 버스도 시각표 우선. 실시간 API 위치 보정은 '연속 2회 실패 → GPS 5분 탐색 → 영점 강제 직후'에만 최대 2번(s231). s231 '역 앞 대기'가 마커를 세워 둠, 실패는 3번째 역부터만 셈. (s267 은 pos 만 그리게 한 중간 단계였고 이번에 `ttSub` 는 없앴다.)
- **`ride-standby rsTtNow`(자바 `ttNow`)**: 걸음마다 구간을 판정 — 가장 뒤 통과 노드가 지하철이고 다음 정차 노드가 같은 노선 지하철이면 시각표 우선, 버스·환승 사이는 GPS 우선. 승차·환승 대기(`st.wait/xw/xPend`)·통과 없음·목적지 뒤는 원래 `eta.timetableFirst`. `ein.timetableFirst` 를 그 값으로 덮고, 재동기(rsResync) 건너뜀 · 시각표 이어가기(dr) 안 씀 · `notYet`(GPS '아직 안 닿음') 전달 · 이탈 판정 `progIsSub` 에 같은 값 사용.
- **`ride-eta`**: `holdAfterStops` 3→1(승차역 뒤 첫 역부터 센다), `holdGraceSec 60`. 마커는 **세우지 않는다**(s231 대기 삭제 — `pos.hold` 제거). 지하철 정차 노드 중 통과 증거(gps·move·pf)가 이후로 없고 예정 +60초가 지난 노드 목록을 `pos.miss` 로 준다. `live[].fix:true` 는 지연 필터에 섞지 않고 (마) 단계에서 그 시각으로 직접 맞춘다(영점이 오래 없던 뒤의 API 답이 오래된 통과 기록에 묻히던 것).
- **실패 처리(standby, 걸음마다 `r.pos.miss`)**: `st.xf` = 연속 실패 수(영점이 잡히면 그 역 이하가 목록에서 빠져 0 부터). 2회 이상 → GPS 5분 탐색(가장 최근 실패 역, `st.sd` = 이미 탐색한 역 번호 — 같은 역 반복 안 함) — 모든 호선. 3회(`st.mb` 이후 실패 역 기준) → `rsRtArm(마지막 실패 역)`: 서울 실시간 노선(`rsSubwayId`)만 다음 역 도착정보를 최대 2번(15초 간격, 3분) 묻고 `eta.live={idx,ms,fix:true}`; 답/시간초과 뒤 실패가 3개 더 쌓이면 또 — 하차까지 반복. ID 없는 노선(인천1호선 등)은 API 없이 GPS 탐색만. 영점 강제(탐색) 직후 API 를 부르던 s231 방식은 삭제.
- **시험**: `ride_eta` miss/live.fix/구간별 pos 4건 · `ride_standby` s268 6건(연속 실패·탐색·API 3회·반복·구간 판정 `rsTtNow` 단위) + s231 옛 시험 교체 · 녹화본 재녹화(xf·hold·dr·pos 차이만, 환승 pos 포함) + 88건 추가 → 엔진=자바 565건 일치. ENGINE_VERSION `route-v2-2026-10-28s268`.
- **한계**: 기기 미검증. GPS 가 안 잡히는 지하에서는 시각표가 틀려도(열차 지연) 마커가 시각표대로 가고 하차 알림도 시각표대로 나간다(YJ 규칙) — 서울 실시간 노선은 3회 실패 때 API 로 맞춰지고, 인천1호선은 다음 영점·탐색에서 맞춰진다. 영점 판정 지연(위치 채택 5~70초)이 60초 여유보다 길면 실패로 잘못 셀 수 있다(연속 3회여야 API). 실시간 API 의 '내 열차 고르기'는 s231 와 동일한 한계(앞 열차 간격이 짧으면 오선택, 15분 넘게 어긋나면 ride-eta 가 무시). 버스→버스 환승 대기는 손대지 않음. s267 의 '지하철 도착 판정은 건드리지 마' 요청은 이번 명시 규칙(YJ 07:04)으로 대체됨 — 영점(GPS 통과)·연착(notYet) 판정은 그대로이고 '증거 없음을 연착으로 미는' 것만 지하철 구간에서 빠졌다.

## s269 (2026-10-28) — 경로 카드: 닫기(X) 뺌 · 즐겨찾기 오른쪽 끝 · 글자와 버튼 간격
- **요청(YJ)**: 날씨 글(`출발지 7도 맑음…`)과 아래 버튼([세부경로 보기]/[경로 확정]·[안내 종료])이 너무 붙음 → 버튼 아래 간격과 같게. 경로 카드 머리줄(안내 전·안내 중 둘 다)의 X 버튼 제거, 즐겨찾기를 오른쪽으로.
- **엔진**: `rhead.js rheadHeadNodes` 머리줄 `rhd` 에서 `xact`(rh.close) 제거(앱은 xact 가 없으면 즐겨찾기 알약을 오른쪽 끝에 붙인다 — 레이아웃 코드 그대로). `result.js` 버튼 줄(`row`/단일 `button`) pad `[8,0,0,4]` → `[8,12,0,4]`: 위 간격 12 = 줄 아래 4 + 카드 안쪽 아래 8.
- **앱**: `ScreenCore` rhd 파서가 '누를 곳 없음'(즐겨찾기 숨김 + X 없음)을 거절하던 것을 허용(안 그러면 안내 중 머리줄이 통째로 파싱 오류) · `ScreenView` rhd 탭에서 행동이 null 이면 무시. `rh.close` 처리(ShellCore/HomeCore)는 그대로 남겨 둠 — 다른 경로로는 안 쓰이지만 지워도 무방.
- **시험**: `rhead_engine`(xact 없음) · `result_engine`(줄 위 간격 = 아래 간격) · `ScreenJvmTest`(즐겨찾기 오른쪽 끝 · 누를 곳 없는 머리줄). ENGINE_VERSION `route-v2-2026-10-28s269`.
- **한계**: 기기 미검증(눈으로 간격 확인 필요). 닫기를 없앴으니 결과 카드를 지우는 방법은 [안내 종료](안내 중)·출발/도착 바꾸기·새 탐색뿐이다.

## s270 (2026-10-28) — 회차 첫 정류장 대기시간(도착정보 API 가 줄을 비우는 정류장)
- **요청(YJ)**: 순환43 한진(38541) 선광 방면처럼 회차 뒤 첫 정류장이 우리 앱엔 '도착정보 없음', 카카오는 `2분 5초 · 1번째전`.
- **원인(추정 — 기기 미확인)**: TAGO 도착정보 API 가 회차 첫 정류장 줄을 비운다. 우리는 경유노선 뼈대(`mapThruFill`)로 '도착정보 없음' 줄만 깔았다. 노선 상세는 버스 위치(`getRouteAcctoBusLcList`)로 `1정거장 전 · 약 2분`을 이미 계산한다.
- **엔진(`map.js` 만, 앱 수정 없음)**: `mapNxPass` 가 `none` 줄(도착정보 없음)의 노선에 대해 ① 노선 정류장 목록(기존 `r0…` 요청)에서 이 정류장의 순번을 `nx['od|정류장|노선']`("순번,순번" · 못 찾으면 '-')로 저장 ② 순번을 알면 노선 버스 위치를 `r4…`(최대 3개 노선, `MAP_EST_ASK`)로 부탁 ③ 순번 앞(같은 순번 포함, 30정거장 이내)에 있는 가장 가까운 차 2대를 `mapEstRows` 가 `{est:1, prev:정류장 수}` 줄로 바꿔 `mapBusRows` 가 `약 N분`(정류장 수 × 1.5분, 노선 상세와 같은 식) · `N번째전` 으로 그린다. 순번 0 이면 '곧 도착'. 초 단위 카운트다운이 아니므로 `sec:0`.
- **키 규칙**: 버스 위치는 `r` 열쇠(`r4…`) — 앱은 이미 `r` 본문을 화면마다 버리고 `needOptionalOnly` 로 먼저 그리므로 앱 변경이 없다. 순번은 기기 `nx` 에 저장돼(이름처럼) 다음부터 큰 노선 목록을 다시 안 받고 위치만 받는다. 옛 nx(이름만 있고 순번이 없음)는 한 번 목록을 다시 받는다.
- **어림이 안 되는 경우는 그대로 '도착정보 없음'**: 위치 응답이 없음 · 운행 차 없음 · 순번 앞에 차가 없음(전부 지나감) · 30정거장 초과.
- **시험**: `map_engine` s270 7건(약 2분/15분 · 곧 도착 · 지나간 차 · 빈 응답 · 30정거장 초과 · 저장된 순번이면 위치만 부탁) + s200 바퀴 시험은 nx 를 `bus.nx` 로 실어 보내도록 바로잡음(예전엔 바깥에 둬서 엔진에 안 닿았다) + s199 즐겨찾기 시험 nx 에 od 추가. ENGINE_VERSION `route-v2-2026-10-28s270`.
- **한계**: 기기 미검증. 어림값이라 카카오의 초 단위 값과 다르다(약 N분). 노선 정류장 목록에 같은 정류장 ID 가 회차 양쪽에 있으면 가장 가까운 차가 나오는 쪽 순번을 고른다.

## s271 (2026-10-28) — 앱에 있던 계산 두 가지를 엔진으로 (YJ: "모든 계산은 엔진이 앱은 그림만" 점검 1번)
- **점검 결과(읽기만, 보고함)**: 앱이 계산·문구를 만들던 분명한 곳 — ① `RideCore.freshenReco`(받아 둔 하차 추천 글의 "하차 N분 전"·"도착 예정 HH:MM" 을 앱이 정규식으로 고침, +9시간 박힘) ② `RideCore.meters`(승차 대기 거리 m 를 앱이 haversine 으로 잼) ③ `WidgetCore.evalScene`(위젯 출퇴근 장면 판단 — 이번엔 안 건드림, 영향이 커서 따로 상의).
- **① 추천 문구**: 엔진 `ride-standby.js rsRecoFresh(texts, arrMs, nowMs)` 로 이동(남은 분 1~7 · KST 시각). 폰 안 사본 `RideStandbyJ.recoFresh`. `RideCore.freshenReco` 는 그것을 부르기만 한다(기존 시험 그대로 통과). 같은 시험 벡터가 JS(`ride_standby.test.js`)와 자바(`ShellJvmTest`)에 있다.
- **② 대기 거리**: 앱은 `lv.wait` 에 `{i, lat, lng, me:[내 위도,경도]}` 만 싣고(거리 `d` 는 더 이상 안 보냄), 엔진 `result.js resLive` 가 `resMeters` 로 잰다. 옛 `d` 가 오면 그대로 쓴다(호환). `RideCore.meters` 삭제.
- **시험**: `ride_standby` 1건 · `result_engine` 2건 · `ShellJvmTest` wait JSON 기대값 교체. ENGINE_VERSION `route-v2-2026-10-28s271`(s270 회차 대기시간 포함 — s270 은 커밋만 하고 푸시 전이었다).
- **남은 점검 항목(안 고침)**: 위젯 출퇴근 판단·문구, 토스트·확인창 문구(앱 직접), 마지막 위치 재사용(30분/6시간/24시간), 버스 도착정보 45초 유지·본문 글자 판정, 탭별 화면 칸 구성(`ShellCore.slotsOf`), 갱신 주기 상수, 버스 초 카운트다운 서식(`ScreenCore.cdFmt`).

## s272 (2026-10-28) — 위젯 출퇴근 장면 판단을 엔진으로 (YJ: "계속 진행해줘" — s271 점검 3번)
- **전**: `WidgetCore.evalScene/startScene/scheduleNext` 가 요일·시각(기본 07:30/18:30)·90분 대기·3분 표시·장면 키·버튼 이름("출근하기/퇴근하기")·기본 문구를 앱에서 정했다.
- **엔진**: `commute-alarm.js cmWidgetScenes({nowMs,on,mOn,eOn,morn,eve,days})` (POST `/commute-alarm` `op:'wscene'`) → `{validMs:90분, showMs:3분, btn, say, list:[{k,key,at,until}]}` 14일치(설정 요일 · 켜진 쪽만 · 끝이 안 지난 것). 키 = `yyyymmdd + morn|eve + 시작 분` (옛 키와 같은 글자 — 진행 중인 장면이 업데이트 뒤에도 이어진다). 시각은 KST. 예전 위젯과 같이 **오늘 시작분만** 본다(자정을 넘기는 어제 장면 없음). 공휴일은 여전히 안 본다(예전과 같음 — 나중에 이 한 곳에서 정책을 정하면 된다).
- **앱**: 새 순수 클래스 `WidgetSceneCore`(요청 본문 · 응답 읽기 · "지금이 목록의 어느 칸에 드는가" `pick` · `nextAt` · 설정 서명 `sig`). `WidgetCore` 는 목록을 기기(`wsPlan`/`wsSig`/`wsAt`)에 두고 오프라인에서도 그 목록으로 판단한다. 목록은 설정이 바뀔 때(`setConfigJson`) 새로 받고, 없거나 12시간 넘으면 `evalScene` 이 뒤 스레드에서 받는다(실패하면 5분 뒤). **설정이 바뀌면 새 목록이 오기 전엔 옛 목록을 쓰지 않는다(서명 다름 → 장면 없음).** `Calendar`·`hm`·`startMs`·`sceneKey`·`SHOW_MS/WAIT_MS`·버튼/기본 문구 제거.
- **시험**: `commute_alarm` 4건(목록 · 꺼짐/기본값 · 예전 규칙과 분 단위 비교 · op) · `widget_native` 2건(엔진 응답을 자바가 읽고 20분 간격으로 훑어 예전 규칙과 같은 칸 · 위젯 자바에 규칙/문구 없음) · `WidgetSceneJvmTest` · 안드로이드 컴파일 목록에 `WidgetSceneCore`. ENGINE_VERSION `route-v2-2026-10-28s272`.
- **한계(기기 미검증)**: ① 처음 설치/설정 직후 엔진을 한 번 받아야 장면이 뜬다(오프라인이면 목록이 올 때까지 안 뜸) ② 알람이 목록의 다음 시작 시각에 걸리는지 · 화면 켜짐에서 장면이 뜨는지는 실기기 확인 필요.

## s273 (2026-10-28) — 다음 카테고리 화면이 안 와도 좌우 밀기가 이어서 넘어가게 (YJ: "다음 카테고리 화면이 로딩이 안되면 밀어도 안넘어가는것같아")
- **원인**: 좌우 밀기는 *지금 화면에 떠 있는* 화면의 `sw`(l/r) 로 넘길 곳을 정했다. 분류(뉴스·쇼핑·맛집·호선)를 바꿔 새 화면이 아직 없으면 옛 화면이 그대로 남는데(`loadSlotX(…, clearOnMiss=false)`), 그 `sw` 는 옛 칸 기준이라 다시 밀어도 같은 칸을 또 요청할 뿐이었다. 실패해도 마찬가지(오류 화면·뼈대에는 `sw` 자체가 없다).
- **엔진**: `news.js nwSwipe` · `food.js` · `chat.js` · `shop.js` — `sw` 에 `k`(이 화면의 칸 = 켜진 칩의 v) 와 `t`(칸마다 `{l,r}` — 순환 전부)를 더 싣는다. `l`·`r` 은 그대로(옛 앱 호환). 계산은 엔진, 앱은 표를 찾아보기만 한다.
- **앱**: 새 순수 클래스 `SwipeCore`(표 · 지금 고른 칸). `ScreenCore` 가 `sw.k`·`sw.t` 를 읽는다(≤40칸 · 키 ≤60자). `ShellActivity.commSwipe` 는 밀 때마다 `SwipeCore.pick`(표가 쓸 만한 때만 — 같은 탭 · 같은 화면 id)으로 '고른 칸' 기준 행동을 쓰고, 밀기/칩 누름마다 `note` 로 고른 칸을 적는다. 새 화면이 오면 그 화면의 `k` 로 맞춘다. 뼈대·오류 화면(`sw` 없음)은 앞의 표를 그대로 둔다. 표 없는 sw(게시판·옛 엔진)는 표를 버리고 예전 동작.
- **덤**: `ScreenView.lightChip` — 밀어서 넘긴 칸의 칩을 새 화면이 오기 전에 먼저 켠다(칩을 눌렀을 때 `pickChip` 과 같다).
- **시험**: 엔진 4곳 순환표 불변식(news·food·chat·shop) · `ScreenJvmTest` 의 SwipeCore 시나리오(옛 화면 남은 채로 연속 밀기 · 뼈대 · 오른쪽 · 한 바퀴 · 다른 탭/화면 · 새 화면 맞춤). ENGINE_VERSION `route-v2-2026-10-28s273`.
- **한계(기기 미검증)**: 게시판 → 뉴스(머리 탭 넘김) 직후 뉴스 화면이 처음이라 아직 안 왔을 때는 표가 없어 여전히 한 번 더 밀어도 안 넘어간다(화면이 오면 풀린다). 로딩 중 옛 화면의 목록은 그대로 보인다(칩만 먼저 켜진다).

## s274 (2026-10-28) — 켜자마자 쇼핑·커뮤니티 모든 분류를 병렬로 (YJ: "병렬로 받아서 로딩 없애고 싶어")
- **이미 하나로 받던 것**: 쇼핑(`shopCallAll` · 엔진 alts 로 모든 분류) · 소식(`prefetchNews` · alts) — 요청 수는 이미 1. 게시판은 분류 칩이 없다.
- **차례로 받던 것 = 실시간소통 방들**: 방마다 [원자료 GET → 엔진 POST → 100~300ms 쉼]. 호선이 많으면 수십 번의 왕복.
- **바꾼 것**
  - `ChatCore.batchRequest/parseBatch` + `ShellActivity.pfChatAll`: ① 공지 · 전체 방 · 노선 방들의 원자료를 동시에(`PF_CHAT_PAR`=6) 받고 ② 한 요청(`/screen/chat` + `alts`, **엔진 변경 없음**)으로 방마다 화면을 계산받아 ③ 방별 캐시에 둔다. 글을 못 받은 방은 싣지 않아 오류 화면이 캐시에 남지 않는다. 노선 방 항목은 전체 방 줄(g)을 빼 크기를 줄인다(엔진 시험이 g 와 무관함을 확인). 순회가 겹치면 건너뜀(`pfChatBusy`).
  - 켤 때 미리 받기와 20초 주기 갱신(`chatBgSweep`) 모두 이 길을 쓴다(예전 순차 루프 · 가까운 방부터 정렬 삭제).
  - 방 목록(엔진이 칩으로 준 순서)을 `chat_sels` 로 저장(`ChatCore.encSels/decSels`) → 다음 켤 때 목록을 기다리지 않고 바로 모든 방을 받는다. 엔진이 준 목록이 바뀌면 맞춘다.
  - 켠 직후 20초(`PF_BURST_MS`)는 미리 받기 동시 5개 · 쉬는 틈 15ms(그 뒤 예전 3개 · 100~300ms). 쇼핑 · 소식 · 게시판 · 대화방은 맨 앞순서(0)로.
  - `ImageBank.warm` 동시 2 → 6: 쇼핑 모든 분류의 상품 그림이 곰돌이 자리표시자로 오래 남지 않게.
- **시험**: `ShellJvmTest`(batchRequest 모양 · parseBatch · 방 목록 저장/복원) · `chat_engine`(노선 방 화면은 g 와 무관) · `shell_native` 정규식 갱신. 워커는 그대로(ENGINE_VERSION s273).
- **한계(기기 미검증)**: 켠 직후 20초는 통신이 더 몰려 지금 보는 화면과 겹칠 수 있다(미리 받기는 낮은 스레드 우선순위). 대화 서버에 방 원자료 GET 이 6개씩 동시에 간다 — 429 가 보이면 `PF_CHAT_PAR` 를 줄인다.

## s275 (2026-10-28) — 분류를 밀었는데 옛 분류가 오래 남는 문제 (YJ: "옆으로 안 넘어가거나 너무 늦게 넘어가")
- **증상(스크린샷)**: 쇼핑에서 '식사' 칩은 켜졌는데 내용은 음료 — 새 분류 화면이 안 온 채로 칩만 먼저 켜져 있다.
- **원인(코드로 확인 · 기기 미검증)**: 분류만 바꿀 때(`loadSlotX(…, clearOnMiss=false)`)는 옛 화면을 두고 새 화면을 기다린다. 새 분류가 메모리 캐시(`scrCache` 120칸 LRU)에서 밀려났고 디스크에만 있으면, `adoptDisk` 가 '빈 칸이거나 뼈대일 때만' 올려서 디스크에서 막 읽은 화면을 버리고 네트워크 응답(쇼핑 서버 수 초)을 기다렸다. 실시간소통 방이 20초마다 캐시를 다시 쓰며 MRU 로 유지돼 쇼핑 · 소식 같은 한 번 받은 분류가 먼저 밀려난다. s274 에서 쇼핑을 맨 앞순서로 올려 받은 시점이 더 오래돼 밀려나기 쉬워졌다.
- **고침**: ① `shownKey`(칸이 지금 보여 주는 화면의 캐시 열쇠)를 적고, `adoptDisk` 가 '다른 분류가 떠 있고 이 칸이 이 열쇠를 기다리는 중'이면 올린다(`otherShown`). ② 화면 글 메모리 캐시 120 → 180.
- **시험**: `shell_native` s275(구조 확인) · 캐시 한도 정규식 갱신. 엔진 변경 없음(워커 그대로).
- **한계(기기 미검증)**: 디스크에도 없는 분류(앱 첫 실행 · 24시간 지난 것)는 여전히 네트워크를 기다린다 — 그때는 옛 분류 내용 위에 새 분류 칩만 켜져 있다.

## s276 (2026-10-28) — 앱을 켠 뒤 첫 미리 받기는 강제 (YJ: "강제로 처음 앱을 켰을 때 받도록 해줘")
- **전**: 미리 받기가 '최근 120초 안에 받았다' · 엔진 ETag '신선' · 엔진 '같다'(304) 면 쇼핑·소식·실시간소통 분류를 건너뛰었다. 특히 쇼핑은 304 이면 alts 를 못 풀어 분류를 하나씩 차례로 다시 받는 느린 길로 빠졌다.
- **지금**: `prefetchTabs` 의 `cold`(= 이 프로세스의 첫 미리 받기)일 때 — 쇼핑: 신선 검사 생략 + `forceNet`(그 스레드만, ETag 없이 전체 글) · 소식: `prefetchNews(…, force)` 로 120초/60초 건너뛰기 생략 · 실시간소통: `pfChatAll(…, force)` 로 싱싱한 방도 새로 받는다. 이후(10분 뒤 onResume 등)는 예전처럼 건너뛰기를 지킨다.
- **덤(버그)**: 쇼핑 alts 응답이 304 인데 모든 분류가 이미 저장돼 있으면 분류마다 다시 받는 순차 루프를 타지 않는다.
- **시험**: `shell_native` s276(구조 확인). 엔진 변경 없음(워커 그대로 s273).
- **한계(기기 미검증)**: 켤 때마다 모든 분류를 새로 받아 데이터가 조금 더 든다(쇼핑 alts 1회 + 소식 1회 + 방 원자료 수십 개). 엔진 쪽 화면 캐시(max-age)는 우회하지 않는다.

## s277 (2026-10-28) — 보던 분류로 돌아오면 렉 · 늦게 나옴 (YJ: "다음 화면으로 갔다가 다시 전 화면으로 돌아가면 렉 걸리거나 늦게 나와")
- **원인 추정(코드 · 데스크톱 JVM 시험으로 확인, 기기 미검증)**: ① 읽어 둔 화면 캐시(`parsedScr`)가 48칸 — 미리 받은 화면(분류 · 방)이 100개가 넘어 오래된 것부터 다 밀려나 돌아올 때 주 스레드가 큰 JSON(채팅 200줄 · 쇼핑 160장)을 다시 읽음 ② 주 스레드의 배치(글 폭 재기 + 칸 배치) ③ `ChatCore.onScreen` 이 방마다 화면 전체를 다시 읽음 ④ 분류 바꿀 때마다 `applyTheme()` 가 다섯 화면을 다시 그림 ⑤ 그림 비트맵 재해독 · 받을 때마다 파일 캐시 천 개 훑기.
- **바꾼 것(앱은 준비만 · 계산 결과는 그대로 · 엔진 변경 없음)**
  - `parsedScr`: 48칸 → 100칸 + 600만 글자 한도(`PARSED_MAX`·`PARSED_CHARS`·`parsedTrim`).
  - `ScreenView.preLayout/takePre`: 이웃 분류의 `ScreenCore.layout` 을 뒤 스레드(`scr-prelay`, 개인 Paint · 폭 기억)에서 같은 폭·높이로 미리 돌려 두고 `relayout()` 이 한 번 쓰고 버린다(최대 8개). 남는 세로를 채우는 노드(`fitNode`)가 있는 화면 · 안내창(`openKey`)은 제외.
  - `ImageBank.preDecode`: 미리 배치한 화면에서 처음 보일 큰 그림(16장까지, 파일에 이미 있는 것)을 뒤에서 풀어 메모리 캐시에 — 돌아왔을 때 곰돌이 자리표시자 없이. `trim()` 은 열여섯 장에 한 번만.
  - `ShellActivity.neighborPre`: 쇼핑·소식·실시간소통 화면을 올릴 때 엔진 `sw.t[sw.k]` 의 왼쪽·오른쪽 분류 캐시를 읽고 배치까지(`present` · `showCached`). 채팅 앞뒤 방 미리받기(`chatWarmSoon`)도 배치까지.
  - `ChatCore.onScreen`: 같은 글이면 `info.pl` 읽기를 건너뜀(최근 8개). `applyTheme()`: 색이 같으면 건너뜀(`lastPal`).
- **시험**: `shell_native` s277(구조 확인 + 진짜 android.jar 컴파일 통과) · 63개 파일 전부 통과. 엔진 변경 없음 — 워커 재배포 불필요(s273 그대로).
- **한계(기기 미검증)**: 미리 배치는 이웃 분류가 이미 캐시에 있을 때만 한다(디스크에도 없으면 네트워크를 기다림). 창 크기가 바뀌면(회전) 미리 배치는 버려지고 예전처럼 주 스레드에서 한다. 정말 몇 ms 줄었는지는 기기 PerfLog 로 봐야 한다.

## s278 (2026-10-28) — 출퇴근 브리핑을 설정 화면 안으로 · 장소는 같은 화면에서 바로 입력 (YJ: "출퇴근 알림 설정을 설정창으로 빼줘 · 역 선택할 때 두 번째 화면으로 바뀌지 말고 바로 넣을 수 있게")
- **전**: 설정 → '시간 · 장소 · 요일 설정' 줄 → 하위 시트(cm) → 장소 칸을 누르면 또 다른 화면(장소 고르기)으로 바뀌어 거기서 입력 + [저장].
- **엔진**(`engine/settings.js`, 워커 s278 — **재배포 필요**): 새 앱이 `cmi:1` + `cmf`(출퇴근 기기 사실)를 보내면 설정 화면 안에 패널을 통째로 펼친다(`settingsCmInline`): 스위치 · 설명 · 장소 네 칸(`inbar` `cmp.<칸>` · [저장]/엔터 = `pk.save.<칸>` · 글자 바뀜 알림) · 요일 · 평일/주말/매일 · 출근/퇴근 시각 · 지금 미리보기. 고치는 중인 칸(`cmf.pick`)이 있으면 그 칸 바로 아래에 지하철 후보(엔진 역 표 · `pk.n` + `id`=이름)와 버스 후보(앱이 찾은 순번 `pk.b.<i>`)를 끼운다. 요일~미리보기 줄은 옛 하위 화면과 `settingsCmRest` 를 같이 쓴다. **옛 앱(cmi 없음)은 예전 그대로**(줄 → 하위 화면) — 워커와 앱 배포 순서가 어긋나도 안 깨진다.
- **앱**
  - `ShellCore.settingsFacts`: `cmi:1`, `cmf`(= `CmCore.inlineFacts`). 열쇠에도 들어가 바뀔 때마다 새 화면을 받는다(`dropOldSettings` 가 옛 것을 치운다).
  - `CmCore`: `inl`(설정 화면 안에서 고치는 중) · `inlX`(요청에 싣는 `pick`+`bus` 조각) · `focusInline/onInline/endInline` · `pk.save.<칸>` · `pk.n`. 하위 화면용 옛 `sub=pick` 흐름은 그대로 둔다(옛 엔진과 같이 쓸 때).
  - `ShellActivity`: 설정 본문의 눌림(`cm` 스위치 · `cm.*` · `pk.*`)과 `cmp.*` 입력 이벤트를 `cmInlineAct/cmText` 로. 친 글자는 0.3초 가만히 있으면 후보 갱신(2글자부터 버스 정류장 검색), 저장 안 하고 나가면(blur 350ms 뒤) 글자를 버리고 저장된 값으로 되돌린다. `cmReload()` 는 위치 · 입력을 유지하며(`present(keep)`) 설정 화면만 다시 받는다.
  - 시각 고르기(오전/오후 · 시 · 분)만 기존 시트 그대로 열고(`cm.sub=tp`), [확인]/[취소]/뒤로 → 시트를 닫고 설정 화면을 새로(`cmFromInline`).
- **시험**: `settings_engine`(옛 앱 호환 · 새 앱 입력칸 4개 · 후보 줄 위치/동작 · 안내 문구 · rev) · `ShellJvmTest`(inline 상태기계: focus/edit/bus/저장/후보/지움/무시) · `shell_native` s278(구조) + 진짜 android.jar 컴파일.
- **한계(기기 미검증)**: 키보드가 올라온 채 화면이 다시 그려질 때 포커스/스크롤 유지는 코드상(`syncFieldBases` · `present keep`)으로만 확인했다. 후보 줄이 칸 아래에 끼면 아래 칸이 밀려 내려간다(키보드에 가려질 수 있음).

## s279 (2026-10-28) — 출퇴근 출발지 · 도착지를 가로로 (YJ: "출퇴근 출발지 도착지 가로로 배치해줘")
- s278 에서 장소 네 칸이 세로로 한 줄씩 쌓여 길었다 → 출근 줄(출발 | 도착) · 퇴근 줄(출발 | 도착)로 가로 배치(예전 하위 화면 모양).
- **앱**: `ScreenCore` 가 `row` 안에 `inbar` 를 허용(레이아웃은 기존 `stack` 이 칸 폭으로 그대로). 설정 요청에 `cmh:1`(가로 칸을 그릴 수 있음) 추가.
- **엔진**(워커 s279 — 재배포): `cmh` 가 있을 때만 `row[입력칸, 입력칸]`(안내 글은 '예: 아라' 처럼 짧게 · 이름은 위 라벨 줄 `row`). 후보 줄은 그 줄 바로 아래. `cmh` 없는 앱(s278 빌드 포함)에는 세로 입력칸 그대로 — 그 앱은 row 안 inbar 를 거부하므로 꼭 필요한 구분.
- **시험**: `settings_engine`(가로 줄 · 라벨 줄 · 후보 위치 · cmh 없는 앱 세로) · `ScreenJvmTest`(row 안 inbar 파싱 · 두 칸 같은 높이/폭) · `ShellJvmTest` 사실 문자열.
- **한계(기기 미검증)**: 칸 폭이 좁아(약 130dp − 저장 단추) 긴 역 이름은 칸 안에서 옆으로 밀려 보인다.

## s280 (2026-10-28) — 긴 역 이름은 칸에서 줄여 보이기 (YJ: "긴 이름 역은 이름을 사용자가 선택할 때만 다 보여주고 칸에 들어갈 때는 줄여줘")
- `ScreenView.drawInbar`: 편집 중이 아닐 때 입력칸 글자가 글자 자리(저장 단추 앞까지)보다 길면 `…` 으로 줄여 그린다(`inbarShown` · 같은 글 · 같은 폭이면 지난 계산 기억 — 매 프레임 재지 않는다). 칸을 눌러 편집하면 진짜 입력칸이 전체 글자를 보인다. 후보 줄(sug)은 이름 전체(원래 폭이 넓다).
- 모든 inbar 에 적용(출퇴근 장소 칸 · 홈 경로 입력 등 — 둘 다 예전엔 칸 밖이 그냥 잘렸다). 엔진 변경 없음(워커 s279 그대로).
- **한계(기기 미검증)**: 줄어든 글자는 저장된 이름의 앞부분이다.

## s281 (2026-10-28) — 출퇴근 설정 빠르게·자동 저장·시각 팝업·알림 누르면 앱 안 브리핑 창→자동 경로탐색 (YJ 3장 스크린샷 요청, "모든 계산은 엔진이 앱은 그림만" · "네이티브로")
- **역 입력 속도**: 글자가 0.11초 멈추면(예전 0.3초) 지하철역 후보를 바로 엔진에서 받아 그리고(`onInline` → `R_RENDER|R_BUS`), 버스정류장은 찾아 오는 대로 한 번 더 그린다(예전엔 버스 API 답을 기다린 뒤에야 첫 그림).
- **저장 단추 없음**: 엔진 station `inbar` 에 `nobtn:true`(옛 앱은 `btn:'저장'` 그대로). ScreenCore `nobtn`(단추 자리 0 → 입력칸 전체 폭) · ScreenView 는 `sw<=0` 이면 단추 안 그린다/안 누른다. 자동 저장: 후보 줄 누름(기존) · Enter(기존 act) · **입력칸 벗어남**(`CmCore.blurInline` — 저장된 것과 다른 비어있지 않은 글자면 저장+알림 재예약, 다 지우고 벗어나면 그대로 둠. 비우기는 Enter 로만).
- **시각 고르기 = 가운데 팝업**: `cm.pop` → `openSetPage("cm")` 가 `tpPop` 으로 Dialog 팝업(바깥/뒤로 = 취소). 엔진 `settingsPageTp` 가 `pf.pop` 일 때 뒤로가기 줄 없이 `grp`('ap'/'h'/'m') 단추를 준다. 앱은 `grp` 단추를 누르면 `ScreenView.pickGrp` 로 즉시 켜 보이고(엔진 답 안 기다림), 엔진 글(오전 7:30)은 0.16초 가만히 있으면 한 번만 다시 받는다. 화면 JSON 은 설정 화면이 뜰 때 `cmPrefetchTp()` 가 출근/퇴근 것을 미리 받아 `tpCache` 에 둔다(적중하면 네트워크 없이 바로).
- **알림 → 앱 안 브리핑 창**: `CommuteAlarm.show` 의 contentIntent 에 `EXTRA_CB_KIND/TITLE/BODY` 를 싣고(요청코드 7710/7711), `captureBrief/takeBrief` → `ShellActivity.briefLaunch()` → `openSetPage("cmb")`(엔진 `p=cmb`, `pf.cb`) 가운데 창: 제목 · 본문(경로 · 출발/도착 날씨·옷차림 · 혼잡 · 응원 한마디) · [확인](닫기) · [출근하기]/[퇴근하기](`startCommuteRoute` = 위젯과 같은 길: `/commute-brief` route → 출발·도착 넣고 `goRoute()` 자동 경로탐색, 이후는 경로탐색 그대로). 알림의 액션 단추도 같은 `WidgetCore.goIntent`. 미리보기도 같은 길(응답의 `kind` 로 출근/퇴근을 엔진이 정함 — `commute-brief.js` 반환에 `kind` 추가).
- **브리핑 내용(엔진)**: 도착지 날씨(체감·강수 ≥20%) · 도착지 혼잡 줄(출발과 다른 역일 때) · 옷차림/우산 추천은 출발+도착 둘 다 보고 · 응원 문구 풀을 요일×(출근/퇴근)당 6개로 확대(날짜·주에 따라 매일 바뀜).
- 워커 `route-v2-2026-10-28s281`(settings + commute-brief 내장). 테스트: settings_engine(nobtn · grp · cmb · pop), commute_brief, shell_native s281, ShellJvmTest(blurInline · tpPopFacts · parseBrief kind), ScreenJvmTest(nobtn · grp).
- **한계(기기 미검증)**: ① "교통상황" = 시간대·노선 혼잡 추정이지 실시간 지연 정보가 아니다. ② 입력칸을 벗어날 때 쓰다 만 글자도 그대로 저장된다(예: "강남"). ③ 팝업 속도는 첫 한 번(미리 받기 전)은 네트워크 한 번을 기다릴 수 있다.

## s282 (2026-10-28) — 앱 아이콘: 그림과 글자 사이 간격을 절반으로 (YJ: "앱 아이콘의 그림과 글자간격을 반으로 줄여줘")
- `ic_launcher_fg.png`: 그림(버스·사람·전철·보행자)과 '길동무' 글자 사이 빈 틈 166px → 83px. 그림을 42px 아래로, 글자를 41px 위로 옮겨 묶음의 가운데는 그대로(그림·글자 크기·배경·inset 8.6% 불변). 원본은 git 이력. 해석 주의: "간격"을 그림↔글자 사이 틈으로 읽었다 — 글자 자간이나 그림 크기를 뜻했다면 다시 알려 주면 된다.

## s283 (2026-10-28) — 버스 새로고침은 현재 위치를 다시 확인해 정류장 최신화 (YJ: "새로고침을 하면 현재위치도 다시 확인해서 정류장을 최신화해줘")
- 예전: 당기기/🔄 → `mp.rf` → 주변 보기는 `locateOnce`(20초 안에 받은 위치는 재사용) + 같은 110m 칸의 정류장 목록은 24시간 보관본을 그대로 씀. 즐겨찾기 보기 새로고침은 위치를 안 봤음.
- 지금: `locateFresh`(재사용 없이 `locateNow(8000,1000,0)`) → `MapCore.setBusLocFresh`(= setBusLoc; 같은 110m 칸 정류장 목록 보관본은 그대로 써서 빠르게, 도착정보는 늘 새로). `mp.loc`(📍)도 같은 길. 즐겨찾기 보기 새로고침(`mp.rf` → `refLoc` 표시 → `takeRefLoc`)도 현재 위치를 다시 확인하고 55m 넘게 옮겼으면 주변 정류장 위치를 갱신(즐겨찾기 목록은 그대로) 뒤 도착정보를 받는다. 카드 '다시 시도'(`mp.rt`)는 위치를 안 본다. 위치를 못 받으면 즐겨찾기는 예전처럼 도착정보만, 주변은 토스트.
- 엔진 변경 없음(워커 s281 그대로). **한계(기기 미검증)**: 위치 확인에 1~수 초 걸릴 수 있다(실내 · 권한 없음이면 토스트).

## s283b (2026-10-28) — 위치확인 · 정류장 목록 · 버스시간 최대 3초 (YJ: "위치확인 및 정류장목록, 버스시간 보여주는거 최대 3초 넘지않게해")
- 위치: 새로고침이 위치를 기다리는 시간 최대 8초 → **1.3초**(`LOC_BUDGET_MS`). 새 위치가 그때까지 안 오면 `bestKnownLoc()`(이어 받던 위치 → 위치 허브 → 버스 탭 위치, 5분 안)로 진행. 늦게 온 새 위치는 위치 허브가 이어 받는다.
- 정류장 목록: 같은 110m 칸의 보관본을 새로고침에도 쓴다(엔진이 정류장 찾기를 건너뛰어 빠름). 위쪽 s283 의 "목록 폐기" 는 이 때문에 취소.
- 도착정보: 처음 그릴 때 두 요청(정류장만 0.3초 · 전체) 중 전체의 서버 대기 3.5초 → **2.2초**, 소켓 한도 12초 → 5초. 못 오면 기기가 정류장별로 이어 받아 먼저 온 곳부터 그린다(기존 partial 경로). 정류장별 이어 받기 한도(8초/5초, s258 요청으로 늘렸던 값)는 그대로 — 느린 정류장은 3초 뒤에도 채워 넣는다.
- **한계(기기 미검증)**: 3초는 "그때까지 온 것을 반드시 그린다"는 약속이다. 서버/공공 API 가 3초보다 느린 정류장은 '불러오는 중…' 으로 남았다가 오는 대로 채워진다(강제로 자를 수는 없다).

## s284 (2026-10-28) — 주변 정류장 300m 이내 가까운 순 최대 8곳 (YJ: "300m이내 최대8곳으로 해줘")
- 엔진 `engine/map.js`: `MAP_NEAR_CAP` 40 → 8(반경 300m 그대로 · 역 출구 먼저 · 가까운 순). 도착정보를 받는 정류장이 적어 느린 한 곳에 덜 걸리고 요청 · 응답 · 카드 수가 줄어든다. 워커 `route-v2-2026-10-28s284`(MAP ENGINE 내장 사본 교체). 앱 변경 없음.
- 시험: map_engine(8곳 상한 · 8곳 미만이면 있는 만큼 · 출구 먼저). 전체 시험 통과.
- 주의: 사용자가 끌어서 정한 순서(`mapApplyNearOrder`)는 8곳 안에서만 적용된다 — 예전 순서에 있던 9번째 이후 정류장은 이제 안 보인다. 즐겨찾기는 이 상한과 무관.

## s285 (2026-10-28) — 설정창 역 제안 빠르게 · 브리핑 정리(소요 · 도착 · 출발지 혼잡도 · 매일 다른 응원) · 타임라인 끝 공백 없음
- 역 제안: `ShellActivity.cmReload` 가 더 새 응답이면(`seqCmApplied`) 적용 — 버스 검색이 두 번째 reload 를 만들며 이미 오던 빠른 응답을 버리던 문제 수정. 디바운스 40ms. 엔진 왕복 한 번은 남는다(계산은 엔진에서만).
- 브리핑(`engine/commute-brief.js` · `-worker.js`): 경로줄 · "오늘 최저~최고" · 도착지 혼잡도 삭제. 첫 줄 `예상 N분 소요 · HH:MM경 도착 · 환승 …`(알림 요청에서만 `eta:1` → 워커가 `handleRouteV2` 로 2.8초 안에 가장 빠른 경로 소요를 구한다; 못 구하면 줄만 빠진다). 출발지 혼잡도는 유지(버스 출발지 제외). 마무리 문구 `CB_CHEER` 출근 63 · 퇴근 63개, 한국 날짜 번호로 매일 다르게(63일 순환). 설정 `cmb` 화면 첫 줄(도착 포함) 굵게.
- 앱: `CmCore.briefBody(...,eta)` 5인자 · `CommuteAlarm` 은 eta 요청 · POST 10초.
- 타임라인(`ScreenCore`): s265 의 끝 여백(`padR` 로 마지막 마커 가운데) 제거 → 마지막 칸 + padR 에서 멈춘다. 왼쪽 끝 공백 없음.
- 워커 `route-v2-2026-10-28s285`(CBRIEF 사본 · 설정 내장 교체). 기기에서는 확인하지 못했다.

## s286 (2026-10-28) — 응원 문구: 서버가 달마다 만들어 KV 에 두고 알림이 가져온다 · 날씨 · 요일에 따라 매일 다르게 (YJ)
- `engine/commute-brief.js`: 문구 조각 `CB_IMG`(달 12 × 풍경 3 × 출근/퇴근) · `CB_WISH`(출근 14 힘찬 응원 / 퇴근 14 수고·위로) · `CB_DOW`(요일 7 × 주 2가지). `cbCheerMonth(ms)` = 한 달 치 꼬리 31개(달·해 씨앗으로 소원 순서를 섞고, (소원,풍경) 짝이 31일 동안 겹치지 않는다). `cbClosing(kind, ms, wx, month)` = [날씨 머리말(출발지 실시간: 눈>비>무더위>추위>바람>맑음>흐림) + 요일 + 아침/저녁, 요일 응원] + 그날 꼬리. 이전 s285 의 63개 고정 목록(`CB_CHEER`)은 없앴다.
- `engine/commute-brief-worker.js`: `cbCheerLoad`(KV `cheer:YYYY-MM` 읽기, 없으면 그 자리에서 같은 문구를 만들고 저장) · `cbCheerCron`(이달 것이 없으면 만들어 `ROWS_KV` 에 50일 보관, 25일부터는 다음 달 것도). 워커 `scheduled` 에 `cbCheerCron` 추가 → 기존 cron 이 돌 때마다 한 번 확인(이미 있으면 읽기만).
- 앱 변경 없음(알림 때마다 `/commute-brief` 를 부르므로 서버가 바꾼 문구를 그대로 받는다). 워커 `route-v2-2026-10-28s286`.
- 한계: LLM 키가 없어 문구는 조각 조합(결정적). KV 의 `cheer:YYYY-MM` 값을 직접 고치면 그 달 문구가 바뀐다(`morn`/`eve` 각 31개 배열). 기기에서는 확인하지 못했다.

### s287 — 응원 문구를 Gemini 로 (YJ: "서버에 재미나이 키 있을텐데")
- 워커 `cbCheerGen`: `env.GEMINI_API_KEY`(route-v2 워커의 비밀값 — 다른 워커 food/board-writer 에 있는 키와는 별개이니 route-v2 에도 넣어야 한다)가 있으면 cron(`cbCheerCron`)이 달마다 한 번 Gemini 로 출근 31 · 퇴근 31문장을 쓰게 한다(모델 순서 `gemini-flash-latest` → `2.5-flash` → `2.5-flash-lite` → `2.0-flash`, 20초 제한, JSON 응답). `cbCheerValidate` 가 31개 이상 · 6~60자 · 중복/이모지 없음을 검사해 통과해야 저장(`src:'gemini'`), 아니면 조각 조합(`src:'macro'`)을 저장하고 하루(20시간) 뒤 다시 시도. 알림 요청 경로는 AI 를 부르지 않고 KV 만 읽는다(KV 가 비면 조각 조합으로 즉석 생성, 저장은 cron 만).
- 키가 없거나 AI 가 실패해도 s286 의 조각 조합이 그대로 나온다. 워커 `route-v2-2026-10-28s287`. 실제 Gemini 응답은 이 환경에서 호출하지 못해 모의 응답으로만 시험했다.

## s288 (2026-10-28) — 소통방 좌우 밀기: 방이 제멋대로 오가던 문제 안전장치 + 바로 나오게 (YJ 영상: 3·4·6·8호선이 저절로 오가고, 바뀔 때 글이 흐릿)
- 원인(영상 · 코드): ① `loadChat` 가 방을 넘기는 사이(220ms 디바운스 · 6초 새로고침) 늦게 도착한 옛 방 화면을 그대로 올려 칩 · 글이 옛 방으로 되돌아갔다(`chat.onScreen` 도 글 올릴 방 `postLine` 을 옛 방으로 바꿈). ② `SwipeCore.onScreen` 이 새 화면 객체마다 '지금 칸'을 그 화면의 칸으로 되돌려, 다음 밀기가 옛 방에서 시작했다. ③ 못 받은 방은 뼈대 → 받은 뒤 `fadeIn`(알파 0.35)으로 흐릿하게 떠올랐고, 이웃 방 미리 받기(`chatWarmSoon`)는 700ms 가만히 있을 때만 돌아 계속 밀면 한 번도 안 돌았다.
- 고침: `loadChat` 는 받은 방(`sel`)이 지금 방(`chat.sel()`)이 아니면 올리지 않는다(캐시에는 이미 들어감). `SwipeCore.onScreen(sc, tab, want)` — want(지금 고른 방)와 화면의 `sw.k` 가 다르면 무시하고 표에 want 가 있으면 칸을 want 로 맞춘다. 방을 넘기고 1.5초 안에는 6초 새로고침이 끼지 않는다(`chatSwipeAt`). 소통방은 `fadeIn` 을 쓰지 않는다. `chatWarmSoon` 은 0.5초에 한 번은 바로 돌고(앞뒤 3칸, 받는 중인 방은 `chatWarmBusy` 로 중복 방지), 받아 둔 방은 220ms · 못 받은 방은 60ms 뒤 새로 받는다. 소통방을 열 때 `chatBgKick` 으로 모든 방을 20초 주기를 기다리지 않고 훑는다(15초 간격 제한).
- 시험: ScreenJvmTest(SwipeCore want) · shell_native s286 핀. 엔진 · 워커 변경 없음. 기기에서는 확인하지 못했다(처음 켠 직후 한 번도 받지 못한 방은 여전히 뼈대가 잠깐 보일 수 있다 — 네트워크 왕복).

## s289 (2026-10-28) — 영상 2개: 소통방 '글 없음' 깜빡임 · 버스 탭 7초 뼈대 (YJ)
- 영상 A(소통방 연속 밀기): 글이 있던 방(수인분당선·경의중앙선·경춘선…)이 "아직 ○○ 방에 글이 없어요"로 바뀌었다가 다시 글이 나옴. 원인: `ChatCore.fdFor` 의 live 상태 `st` 가 기기 전체의 `loaded` 플래그(어느 방이든 하나만 받으면 true)로 결정돼, 다른 방을 받은 직후 아직 글이 없는 방을 `ready`(=글 없음)로 엔진에 보냈고, `chatBody` 가 받은 방(`sel`)이 아니라 그 사이 바뀐 `chat.sel()` 로 묻고 그 화면을 받은 방의 캐시 열쇠에 넣어(독 캐시) 나중에 그 방을 열면 틀린 화면이 먼저 떴다.
  고침: ① `st` 는 '이 방 글을 받아 둔 적이 있나'(`have`)로 — 있으면 ready, 없으면 live=loading/fail · 고스트=fail. ② `chatBody` 는 `requestFor(sel…)` 로 받은 방을 묻는다. ③ `pfChatRoom`(이웃 미리받기)은 글을 못 받았으면 화면을 만들지 않는다(오류 화면이 캐시에 남지 않게). (s288 의 늦은 화면 무시 · 칸 기억 보정과 함께)
- 영상 B(노선도 버스): 홈 → 노선도로 돌아오면 회색 뼈대가 약 7초. 원인(코드 추정 · 기기 로그 없음): 버스 '주변' 화면 캐시 열쇠가 위치 칸(약 110m)을 포함해, 실내 GPS 가 조금만 흔들려도(55m↑ 이동 판정 시 `setBusLoc`) 칸이 바뀌어 캐시 miss → 뼈대 → 서버 왕복(정류장 · 도착정보). `bsk` 정류장 뼈대도 칸이 정확히 같을 때만 썼다.
  고침: `MapCore.cellsNear`(칸 번호 차이 ≤3 = 약 330m) · `nearBusKey` — 같은 동네 이웃 칸의 가장 최근 화면(10분 신선 시간 안, 받은 뒤 흐른 초만큼 줄어든 채)을 회색 뼈대 대신 먼저 보이고, 뼈대(`bsk`)도 이웃 칸이면 쓴다. 새 위치 화면이 오면 바뀐다. 10분이 넘은 화면은 예전처럼 쓰지 않는다(옛 도착 숫자를 남기지 않는 원칙 유지).
- 한계: 앱을 완전히 새로 켠 직후(메모리 캐시 없음) · 10분 넘게 떠난 뒤 · 먼 곳으로 옮긴 뒤에는 여전히 서버 왕복(정류장 · 도착정보 공공 API) 시간이 걸린다. 엔진 · 워커 변경 없음. 기기에서는 확인하지 못했다.

## s290 (2026-10-28) — 1·2단계: 어디가 느린지 숫자로 재기 + 버스 서버 쪽 빠르게 (YJ: "1번부터 3번까지 순차적으로")
- **1단계 구간 측정**: `PerfLog.begin/end/drop(열쇠, 이름)` — 사람이 느끼는 한 동작의 시작~끝(최대 10 이름, 한 동작은 한 번만 센다). 버스 `loadMapBodyFast`(새로 열 때) → "버스 진입→정류장"(`mapBodyApply` 첫 그림에 정류장이 있을 때) · "버스 진입→도착정보"(need 가 비었을 때). 소통방 `chatAct` → "소통방 전환(받아 둔 방)"(캐시 화면이 바로 뜬 때) · `loadChat` → "소통방 전환(못 받은 방)" · "소통방 받기→화면"(6초 새로고침 포함, 받는 일 자체의 시간).
  서버: 워커 `fetch` 가 모든 응답에 `Server-Timing: app;dur=ms`(`serverTimed`)를 붙이고, `NetPost.sendOnce` 가 읽어 `PerfLog.srv` 로 경로별 평균을 모은다. 개발자 도구(설정 `settings.js` `settingsPerfLines`): "서버 /screen/map … (서버 처리 150ms · 전송 750ms)" + "구간 …" 줄. 스냅샷 JSON: `n` 행 끝에 서버 평균(없으면 -1), `s` 구간 배열. 읽는 법: 앱이 잰 시간 − 서버 처리 = 전송·기다림.
- **2단계 버스 서버**(`engine/map-worker.js`): ① 정류장 목록(tp·gg·tn·d1)은 데이터센터 캐시 12h 위에 **KV `bs:<해시>`(14일)** 를 둔다(`mapSvKvGet/Put`, 값에 원본 주소 `u` 를 같이 저장해 해시가 겹쳐도 확인) · 받은 주소는 `bsreg`(최대 240) 에 기억 · cron(`mapBusWarmCron`)이 6일 넘은 것을 오래된 순 8개씩 다시 받아 둔다(자주 가는 동네가 늘 따뜻). 저장은 `MAPSV_CTX.waitUntil`(handleFetch 첫 줄에서 ctx 전달)이라 응답을 붙잡지 않는다. ② 도착정보는 같은 주소 동시 호출 합치기 + **5초 기억**(빈 값·실패는 기억 안 함) — 앱이 '정류장만 먼저'와 '한 번에'를 동시에 보내므로 공공 API 호출이 절반. 워커 `route-v2-2026-10-28s290`. `embed-shop.js` 의 fetch 연결 확인을 `await handleFetchCond(request, env, ctx)` 로 느슨하게 · `screen_cache` 핀 갱신.
- **앱 HTTP 스택(OkHttp/Cronet) 교체는 하지 않았다**: 안드로이드의 `HttpURLConnection` 은 내부가 OkHttp 이고 HTTP/2·연결 재사용을 이미 한다(`NetPost` 는 응답을 끝까지 읽어 연결을 돌려주고 `preconnectBus` 가 미리 맺는다). 바꿔도 얻는 것이 작고(HTTP/3 정도) 이 환경은 Maven/AGP 저장소가 막혀 빌드를 확인할 수 없다.
- 한계: 실제 병목은 이제 기기에서 개발자 도구 숫자로 확인해야 한다. 워커는 직접 올려야 한다(KV 는 기존 ROWS_KV 재사용 — 새 바인딩 없음). 기기에서는 확인하지 못했다.

## s291 (2026-10-28) — 3단계: 소통방 롱폴(붙들고 기다리는 요청) + 가장 나중 것만 쓰는 구조(Latest) (YJ: "1번부터 3번까지 순차적으로")
- **서버(board-writer `workers/src/board-writer.js` → `node tools/guard-wrap.js` → `workers/guarded/board-writer.js` 배포)**: `GET /lroom?line=&since=&wait=N` · `GET /talks?since=&wait=N` — since 이후 새 줄이 생길 때까지 최대 20초(`LW_MAX_S`) 붙들고, 1초(`LW_STEP_MS`)마다 (line, ts) 색인으로 `LIMIT 1` 확인(`lrWaitNew`) → 생기면 이 격리의 5초 스냅샷(`_MEM`)을 버리고 다시 읽어 즉시 돌려준다. 응답에 `changed:true|false` 가 붙는다(없으면 옛 서버). since=0 · wait 없음/음수/글자면 예전과 똑같다. 한 격리에서 붙든 요청이 60개를 넘으면 더 붙들지 않는다. 시험 `test/chat_longpoll.test.js`(CI 매트릭스에 추가).
- **앱**: `Latest`(순수 자바 · begin/cancel/Token.live/onCancel — 코루틴 `collectLatest` 와 같은 생각) · `NetPost.getLive(url, readMs, tok)`(취소되면 연결을 그 자리에서 끊고 · PerfLog 에 안 넣고 · 429 재시도 없음) · `ChatCore.liveUrl(sel, waitS)`(글이 없는 방은 서버 `now` 기준 `nowR/nowG`) · `ChatCore.liveFlag`(응답 머리 90글자의 changed: 1/0/-1).
  `ShellActivity`: `chatTick` 은 1초 감시자 — 소통방이 앞이면 `chatLiveCheck()` 가 지금 방의 라이브 스레드(`chatLiveStart`)를 보장하고, 방이 바뀌면 `chatLive.begin()` 이 앞 방 요청을 끊고 새 방으로, 화면을 떠나거나 `onPause` 면 `chatLive.cancel()`. 라이브 스레드: 롱폴 → `addRoom/addTalks`(`synchronized(chat)`) → 새 글이면(옛 서버는 늘 · 조용해도 30초마다) `loadChat(body, true, false)` 로 다시 그림 · 옛 서버(changed 없음)는 6초 간격으로 대신 · 실패는 2·4·6…30초 쉼. 사람이 연 받기(`chatFetching`)가 도는 중에는 가로채지 않고 끝난 뒤 한 번 더(`chatRebuildAgain`). 공지는 60초에 한 번(`chatNoticesMaybe`, 바뀐 때만 다시 그림). `loadChat` 의 순번표 `seqChat` 은 `chatLatest`(Latest)로 대체.
- 효과(설계상): 새 글 도착 지연 평균 ~3초(최악 11초: 6초 폴링 + 서버 5초 스냅샷) → 최대 ~1초 · 조용한 방은 요청이 6초 → 18초에 한 번 · 방을 넘기면 옛 방의 대기 요청이 즉시 끊김.
- **하지 않은 것**: Durable Object + WebSocket/SSE 진짜 푸시(대시보드 붙여넣기 배포로는 DO 클래스를 못 올려 wrangler 배포·마이그레이션이 필요) · Kotlin 코루틴/Flow(이 환경에서 AGP/Kotlin 플러그인 저장소가 막혀 빌드를 확인할 수 없음 → 같은 구조를 순수 자바 `Latest` 로, JVM 시험 가능하게).
- 한계: board-writer 를 새로 올리기 전에는 앱이 옛 서버로 인식해 6초 간격으로 동작한다(깨지지 않음). 기기에서는 확인하지 못했다.

## s292 (2026-10-29) — 폰에서 읽은 첫 숫자 · 측정 보강 (YJ 스크린샷)
- 읽은 것(YJ 폰 05:39): 서버 처리 시간은 거의 0~380ms 인데 앱이 잰 시간은 `/health` 1002ms(처리 1ms · 전송 1001ms) · `/screen/home` 684ms(처리 0 · 전송 684) · `/screen/dlg` 435ms(전송 435) — **가벼운 요청도 한 번에 0.4~1초**가 전송에 쓰인다(약한 LTE/연결 맺기). 서버 코드는 병목이 아니다 → 왕복 횟수를 줄이는 것이 답. 버스 진입→정류장 1.5초, **진입→도착정보 15.6초(1회)**. 오류 기록 `BUS_ARR g0 받았지만 빔`은 새벽 5시38분이라 이웃 정류장에 도착 버스가 없는 정상 경우(진단 기록).
- 기록에 `/screen/map` · `/bus-tago` 가 없었다: `PerfLog` 경로 12개 제한이 먼저 찬 주소(헬스 · 홈 …)로 가득 차 밀렸다. 제한 40개로 · 개발자 도구는 총 걸린 시간(평균×횟수)이 큰 14개를 위에 보인다. 구간 추가: "버스 진입→첫 도착정보"(처음 도착 줄이 그려질 때 — 전체 완료와 분리) · "버스 직접 받기 한 바퀴"(`PerfLog.span`, 서버가 한 번에 못 채워 기기가 직접 받은 횟수와 시간). 15.6초는 선택 주소(g·h·t·u)와 '빈 응답 재시도'(`NetPost.getBusArr` 의 1회 재질의 × 3바퀴 × 1초 왕복)가 전체 완료를 붙잡은 것으로 추정 — 첫 도착정보 숫자가 짧으면 체감은 괜찮다는 뜻이다. 워커 `route-v2-2026-10-29s292`(설정 내장만 바뀜).

## s293 (2026-10-29) — 영상 검수: 오류 로그 안 열림 · 9903 대신 77 추천 · 애니메이션 버스 번호 (YJ 영상 + 스크린샷)
- **오류 로그 38개가 안 열림**: 설정 화면 사실(`f`)이 원문 6000자를 넘으면 서버가 400(`facts-too-long`)으로 거절한다. 기존 예산은 '퍼센트 인코딩 뒤 6400' 만 봤는데, 영문·숫자 위주(스택 트레이스)는 인코딩이 거의 안 늘어 원문이 6000을 넘겼다. `ErrCore.RAW_BUDGET=5600`(원문 길이) 예산 추가 — 둘 중 먼저 차는 쪽에서 자르고 나머지는 `more` 로 센다. 38개 ASCII 항목 JVM 시험 추가(`ShellJvmTest`).
- **9903 을 탔는데 앱은 77 추천**: 선택창은 경로의 대체 번호(`altBus`)가 있을 때만 뜨는데, 대체 번호 판정(`busAltNos`)이 '내리는 곳 70m 안에 서는 번호'뿐이라 9903 이 후보가 못 됐다 → 후보가 77 하나뿐이라 s250 규칙(하나뿐이면 묻지 않음)으로 자동 선택. YJ 지침: **경로 일치가 아니라 목적지 일치** — 내 목적지·환승 지점에 가는 번호면 후보, 정류장에 오는 버스를 다 보여 주는 것은 아님. `busAltNos` 를 '같은 승차 정류장(35m) + 이후 정류장 중 내리는 곳(목적지·환승 정류장)에서 300m 안'(`ALT_BUS_DEST_M`)으로 넓혔다. 시험: `ride_start_engine` 에 판정 시험. ⚠ 기기·실데이터에서 9903 이 실제로 잡히는지는 확인 못 함(노선 좌표 의존).
- **애니메이션 버스 번호**: `SceneCore` 가 버스 번호를 무작위 목록(`BUS_NOS`)에서 뽑아 77을 타는데 472 가 보였다. 엔진이 이미 주는 `res.line`(고른 번호 반영)으로 기다리는 버스·타는 중 간판·내릴 때 버스를 그리고, 무작위는 지나가는 다른 차 장식만. `scene_native` 에 고정 시험.
- 워커 `route-v2-2026-10-29s293` 배포 필요.

## s294 (2026-10-29) — 환승을 안 눌러도 자동 탑승 · 중간역 정차 15초 (YJ 스크린샷: 아라역 환승 안 누름)
- **증상**: 버스→1호선 환승 역(아라)에서 [환승]을 안 눌렀는데 열차를 탔다 → 장면은 '열차를 기다리는 중'에 멈추고 타임라인 파란 마커만 시각표대로 가며 노란 점(지난 역)은 아라에 남아 마커가 둘로 보였다. 계양 도착 판정(영점)도 없었다(탑승 확정 전엔 GPS 영점이 안 걸린다).
- **원인**: 환승 열차 자동 승차(`rsXwait`)는 시각표 다음 차(`bl.x`)를 구했을 때만(출발+20초) 걸렸고, 못 구하면 영영 `xw`(환승 대기)로 남았다. GPS 로 이동하는 걸 보는 규칙은 '첫 승차'(`rsWait`)에만 있었다.
- **수정**: `rsXGo`(JS `engine/ride-standby.js` · 자바 `RideStandbyJ.xGo`) — 환승 열차 대기 중 (1) 역 150m 안에서 걷는 속도로 머문 적이 있고(`rsAtBoard`, `st.xGo.ts` 에 기억) (2) 그 뒤 역에서 400m 넘게 4m/s 이상(≥3개 좌표·15초 창)으로 벗어나면 눌렀어도 안 눌렀어도 탑승 확정 — 통과 시각은 역에서 떠난 마지막 시각, 이후 GPS 영점이 바로잡는다. 증거가 하나도 없어도 계획 출발 4분(3분 뒤 '환승하셨다면' 알약이 먼저 뜬다) 뒤에는 시각표대로 탄 것으로 본다. 걸어서 멀어지거나 좌표가 부족하면 확정하지 않는다.
- **중간역 정차 30 → 15초**: `ride-eta` `stopDwellSec`·`markerDwellSec` (자바 `RideEtaJ` 같음). 도착(GPS 영점이면 실제 통과 시각, 아니면 시각표 도착 − arriveEarly 5초) 뒤 15초 동안 역 위(ratio 0, hold), 그 뒤 '다음 역 이동 중'. 영점이 안 잡히면 하던 대로 시각표 이동.
- **노란 점**: `ScreenView.drawTrk` 의 금색 점 = 엔진 마커의 '지난 역'(`mk.f`, `rheadTrackScreen` here). 영점(GPS 통과)이 있으면 그 역·그 시각, 없으면 시각표 도착 역. 순수 GPS 마커는 아님 — 화면 코드는 바꾸지 않았다.
- 시험: `ride_standby`(자동 탑승 2건) · `ride_eta`(정차 15초로 갱신) · `ride_local` 녹화본(`ride_corpus.jsonl`, 671건) 서버 새 답으로 다시 녹화 — 자바=JS 일치. 워커 `route-v2-2026-10-29s294`.

### s294 추가 (YJ 06:47~06:50)
- **노란 '지난 역' 표시 끔**: `ScreenView.drawTrk` 금색 점·이름·고리를 `SHOW_HERE=false` 로 그리지 않는다(엔진 `hr`·지난 칸 흐림 `ps` 계산은 그대로). 마커(파랑) 하나만 위치 표시.
- **도착 판정된 역은 되돌아가지 못함**: 엔진 `st.mkFloor`(`rsMonoPos` · 자바 `monoPos`) — 마커가 닿은 가장 앞 역(`pos.from`)을 붙잡고, 새 계산이 그보다 앞 역이면 그 역에서 시작하는 구간으로 끌어올린다(사용자가 [되돌리기]를 누른 때만 풀림). 앱 `ScreenView.syncMk` 도 같은 경로(칸 수 같음)에서 이미 지난 칸보다 뒤 칸으로 가라는 값은 버린다(예전 '3번 이어지면 받아들임' 규칙은 반 구간 넘는 되돌림을 바로 받았다). ⚠ 이름 충돌 주의: `st.pf` 는 위치 융합 상태라 `mkFloor` 로 지었다.
- **도착 시각 정시 +20~30초(노드마다 고정 난수)·정차 20초**: `ride-eta` `planSecMin/Max`(기본 20/30, FNV-1a(노드 이름 | 예정 분) — 5초마다 다시 계산해도 같은 값, 자바 `RideEtaJ.planSec` 와 같은 식, 같은 분 이웃 노드가 앞지르지 않게 이전 노드 시각 이상으로 자름). `opts.planSecOffset` 숫자를 주면 모든 노드를 그 초로 고정(시험용 :50 / 0). `stopDwellSec`·`markerDwellSec` 20.
- **환승역 번호별 하차 정류장 · 이름으로 거르기(YJ 06:57 지시)**: 대체 번호는 '내리는 곳 300m 안을 지나는 버스'가 아니라 **내리는/환승하는 역 이름이 든 정류장에 서는 번호만**(`altEndKey`: 다음 구간이 지하철이면 그 역 이름+'역', 아니면 하차 정류장 이름에서 '○○역'까지, 역이 아니면 정류장 이름 전체 · 승차 정류장 35m 같고 이후 그 이름의 정류장이 600m 안, 괄호·공백 뺀 이름 비교). 이름 열쇠를 못 만들면 예전 300m 거리 규칙. 환승지 주변을 그냥 지나는 버스는 후보에서 빠진다. 번호마다 내리는 정류장(`altEnd`: 이름 · m · 좌표)을 같이 주고, 선택창은 **버스마다 한 줄** '932번 (1분 40초 후) · ○○에서 내려요'(내 번호는 계획한 하차 정류장 이름), 그 번호를 고르면 `rideStart` 가 하차 칸 이름·좌표를 그 정류장으로 바꾼다(하차 알림·영점 기준). 시각표는 건드리지 않는다.
- 시험: `ride_eta`(난수 초 · 정차 20) · `ride_standby`(되돌아감 방지 · 4건 :50 고정 옵션) · `ride_start_engine`(altEnd · 하차 칸 교체 · 선택창 줄) · 녹화본 재녹화(자바=JS 일치 671건).

### s295 — 정차=노랑 · 이동=파랑 마커(앱 타임라인 · 오버레이) + 하차 추천 전달 보강 (YJ 07:03 · 목적지 도착 때 추천이 알림으로만 옴)
- **한 마커, 색은 상태**: 승차 대기 주황 맥박 · 달리는 중 파랑 · **역에 서 있는 동안(도착~출발 = 정차 20초) 노랑**. 엔진 `rheadTrkMark` 가 `dw:1` + 노랑 값(`dc/dhc/dring/dd`)을 싣는다(`!대기 && !p.sn && (한 칸 머묾 || 비율 0)`; 70% 도착 확정 대기·고정 위치는 노랑 아님). 색 바꾸는 때는 앱이 정한다: `ScreenView.mkDwelling` = `mk.dw` + 마커가 역 자리에 **실제로 닿은 뒤**(미끄러져 오는 3초는 아직 파랑) → 점·번쩍임·고리 노랑 + 점 16. 그 역 이름은 금색 굵게(`dwCell`). 금색 '지금 칸' 점(SHOW_HERE)은 그대로 끔 — 마커 하나만.
- **오버레이**: `OvCore.stateRgb` 한 곳에서 현재 칸 점·알약 점 색을 정한다(대기 주황 · 달리는 중 파랑 · 그 밖(도착~출발, 목적지 도착 포함) 노랑 + 짙은 노랑 테두리). 오버레이는 엔진 `moving`(= 구간 비율 0<r<1) 그대로라 20초 정차 뒤 자동으로 파랑.
- **추천이 알림으로만 오던 문제(원인은 실기기 확인 전 — 후보를 모두 막고 이유를 남김)**: `RecoNotify.deliver` 가 `RideService.recoRoute` 에 '팝업/오버레이 줄/알림 + (앱 앞 · 오버레이 가능 · 추천 줄 유무)' 를 남기고 설정 '상태 확인'에 붙는다. ① 팝업 길: 다른 창이 떠 있으면(예전엔 곧바로 알림) 최대 12초 기다렸다 띄움(`recoPopWait`), 팝업 화면(/screen/dlg kind:reco)을 못 받거나 못 열면(옛 워커 등) 기본 확인창으로 + 오류 기록 `RIDE_RECO 팝업 실패 …`. ② 오버레이 줄 길(알림 없음): `watchRecoRow` — 20초 안에 줄이 한 번도 그려지지 않으면(`recoRowSeen`) 알림으로 대신 + 오류 기록. ③ 그 밖은 기존대로 알림.
- 시험: `rhead_engine`(dw 5건) · `shell_native`(s295 5건) · `ShellJvmTest`(OvCore.stateRgb) · `ScreenJvmTest`(mk dw 파싱) · `ride_overlay_level`(정차 20초로 도착이 앞당겨져 '도착 전 앱 종료 줄 없음'을 시각 대신 도착 기준으로). 안드로이드 계층은 로컬에서 컴파일 못 함 → CI 로 확인.
- ⚠ 실기기 미확인: 노랑↔파랑 전환 느낌 · 추천 전달 경로(위 recoRoute 가 다음에 알려 줄 것). 워커 `route-v2-2026-10-29s295` 재배포 필요(rhead 마커 값).

### s296 — 글만 있는 추천도 오버레이 줄·팝업으로 + 알약에도 도착 전 하이라이트 (YJ 07:19)
- **원인(정황)**: 7분 전 추천 알림 본문이 가게·상품 이름 없이 '하차 7분 전이에요. ○○ 도착 예정 07:18' 뿐 — 서버가 가게·상품(`ad`)을 못 고른 글만 추천이었고, 길 고르기(`RecoNotify.route`)가 '추천 줄(ad) 있음'을 요구해 오버레이 줄·(앱 밖) 모두 건너뛰고 알림만 갔다. 실기기 로그로 확정한 건 아님(s295 `recoRoute` 가 다음에 증거를 남김).
- **고침**: `RideCore.textAd(title, text)` — ad 가 없으면 제목(≤40)+본문 한 줄(≤64)로 추천 줄을 만든다(`n=true`, go 빈 값). `RecoNotify.send/sendCached` 두 길 모두 적용 → 오버레이 줄·팝업이 뜬다. 엔진 `rc.n=1` → `rcAd.go=''`(JS `ride-standby.js` · 자바 `RideStandbyJ` 쌍둥이), 오버레이 `RowView` 는 go 가 비면 [보기] 없이 [확인]만(넓은 버튼), 앱 팝업 기본 확인창도 [보기] 없음.
- **알약 하이라이트**: 접힌 알약에도 경고 단계(1정거장 전 빨강 · 2정거장 전 주황)의 경고 줄(엔진 banner)을 알약 둘째 줄로 붙인다(둘레 무지개는 s258 부터 알약에도 있음). ⚠ 알약 둘레 무지개가 실기기에서 실제로 보이는지는 미확인 — 이번 스크린샷의 알약(07:14)에는 둘레가 안 보였음.
- 워커 `route-v2-2026-10-29s296` 재배포 필요(`rc.n`). 옛 워커면 글만 추천 줄에 [보기]('맛집 보기')가 남는다 — 누르면 지도 검색이 열리니 워커를 먼저 올릴 것.

### s297 — 오버레이 도착 줄: 캐릭터 줄만 (YJ 07:26)
- 도착하면 오버레이에 ① 글만 있는 '목적지에 도착했어요 [안내 종료]' 줄(rs)과 ② 캐릭터가 나오는 '도착했어요 [앱 종료]' 줄(getoff, row kind 2)이 둘 다 뜨던 것(②는 도착 3분 뒤)을 정리: ②를 도착 즉시(`RS_END_BTN_MS` 180000→0, JS·자바 쌍둥이)로 올리고, ②가 있으면 ①은 그리지 않는다(`RideOverlay.apply`: `!(ar && v.row.kind == 2)`). 5분 뒤 자동 종료는 그대로. 옛 워커(②가 3분 뒤)면 처음 3분은 ①이 남고 ②가 뜨면 ①이 사라진다.
- 워커 `route-v2-2026-10-29s297` 재배포. 시험: ride_standby · ride_overlay_level(도착 즉시) · shell_native · 녹화본 재녹화.

### s298 — 새 길동무 친구 둘: 죽순이(판다) · 뽀송(아기 하마) (YJ: "좋아" + 성격)
- **이름은 임시**: id `juksun`(죽순이) · `bbosong`(뽀송). 이름을 바꾸려면 화면에 보이는 이름만 바꾸면 된다(id·파일은 그대로).
- **성격**: 죽순이 = 대나무를 늘 들고 다니며 먹는 걸 좋아하는 활발이, 잠꾸러기(잘 땐 대나무를 끌어안고 잔다). 뽀송 = 머리에 데이지, 꽃을 좋아하는 깔끔이 — 깨끗한 걸 좋아해 늘 신발을 신고, 신발 모으기가 취미라 자주 갈아 신는다. 꼬리는 짧고 동글게 말림, 눈은 납작하게(튀어나오지 않게), 얼굴은 무섭지 않게.
- **시트(앱 assets/chars3d)**: `juksun.webp`(걷기 4×4) · `juksun_pose.webp`(자세 4×2: 앉기·잠·기쁨·떨기·헐떡·찡그림·x1=대나무 먹기(입 닫힘)·x2=먹기(입 벌림)) · `juksun_sleep.webp` / `bbosong_{0..3}.webp` · `bbosong_{0..3}_pose.webp`(x1=데이지 냄새 맡기, x2=신발 자랑 다리 들기) · `bbosong_sleep.webp`. 신발: 0 흰 운동화 · 1 노란 장화 · 2 보라 메리제인 · 3 민트 하이탑.
- **신발 규칙(`Chars.java`, 순수 자바)**: 20분마다 바뀌고 이어지는 두 칸은 절대 같지 않다(4칸씩 섞어 신고 묶음 이음새만 앞 둘을 맞바꿈). 시트를 읽는 다섯 곳(SceneDriver · RideOverlay · RunnerArt · ShareArt · WidgetCore)이 모두 `Chars.file(key, now)` 를 거친다. 시트를 새로 읽을 때(앱 열기·장면 다시 만들기·위젯 새로 그리기) 바뀐 신발이 반영된다.
- **목록 끝에 덧붙임**: `SCENE_CHARS`(= 기차 장면 비트마스크 `1<<index`) · `SceneModel.ORDER` · `RunnerCore.ORDER` · `WidgetSim.ORDER` · `RS_CHARS` 모두 끝에 `juksun, bbosong`. 앞 여섯의 번호는 안 바뀐다. `Spec` 은 `SceneModel`↔`RunnerCore` 쌍둥이.
- **전용 동작**(`SceneActs`): 죽순이 `munch`(냠냠) · `snooze`(꾸벅 졸기) · `hooray`(야호 뛰기), 뽀송 `sniff`(꽃 냄새) · `shoeshow`(신발 자랑) · `sparkle`(반짝). 엔진 `SCENE_ACTS` 에 넣었고 날씨 말풍선(`SCENE_SAY`)도 둘 몫을 추가. 옛 앱은 모르는 동작을 건너뛰므로 워커를 먼저 올려도 안전.
- **만든 방법**: `tools/chars3d/friends/`(rig.js · render2.html · export2.py · export_sleep2.py · shot2/3.js · walk_meta/sleep_meta.json). three.js 로 봉제 인형 렌더 → Playwright(SwiftShader) 캡처 → webp 시트. three.min.js 는 저장소에 없음(필요하면 npm three).
- **시험**: `test/chars_native.test.js`(신발 규칙·시트 크기·목록 일치·로더 경유·새 동작/문구) + `test/java/CharsJvmTest.java`. 여덟 마리로 달라진 값은 hcards_engine · scene_engine · 녹화본 등을 갱신.
- ⚠ **실기기 미확인**: 두 친구의 실제 크기(자동 크기 조정이 `base-8` 기준이라 개 크기 캐릭터보다 조금 작게 보일 수 있음 ~48dp vs ~52dp) · 잠자는 위치 · 위젯 신발 교체. 걷기 중에는 장면을 다시 만들기 전까지 신발이 안 바뀐다.
- 워커 `route-v2-2026-10-29s298` 재배포 필요 + CI APK 설치.

## s299 (2026-10-29) — 오프닝 화면: 켜자마자 길동무 친구들이 2초 인사 (YJ: "앱을 처음 킬때 길동무친구들이 2초정도 화면에 뜨면좋겠어")
- **무엇**: 앱을 처음 켤 때(`onCreate` 의 `b == null` — 화면 회전 같은 다시 만들기는 건너뜀) 전체 화면 오프닝이 뜬다. 하늘·해/달·땅 + 화면 **가운데에 모인 길동무 친구 셋**(왼쪽·가운데·오른쪽, 가운데 친구가 말풍선으로 인사) + 상단 **"우리들의 길동무"** 한 줄. 또렷이 2초 보인 뒤 0.7초 동안 앱 화면으로 녹아든다. 누르거나 뒤로 가기를 누르면 바로 닫힌다. 켜는 준비(위치 · 정류장 · 탭 미리 받기 · 디스크 읽기 · 버스 연결)는 `showOpening()` 호출 **앞에서 이미 시작**돼 있고 오프닝은 아무것도 기다리지 않는다(`open_native.test.js` 가 순서를 본다).
- **s299-2 (YJ: "움직임이 너무 많아 · 캐릭터가 너무 커 30%만 줄여 · 가운데에서 다같이 사용자를 바라보며 · 상단에 '우리들의 길동무' · 앱 화면과 겹쳐 → 사라지면 그라데이션으로 자연스럽게")**: ① 걸어 들어오기·뛰기 없음 — 친구는 제자리에서 0.3초에 조용히 떠오르고, 콩콩은 키의 5% 안쪽 · 말풍선은 가운데 친구 하나. ② 친구 키 ×0.70(`charH = min(폭×0.30, 108dp) × 0.70`). ③ 가운데 모임(x = .30/.50/.70 · 잠잘 땐 .27/.50/.73), 바닥선은 화면 58% 높이. ④ 상단 글은 대본의 `brand`. ⑤ 사라질 때 **글·친구·효과가 먼저(앞 절반) 흐려지고 하늘·땅이 부드럽게(ease) 뒤따라** 앱 화면이 비쳐 나온다(`OpenCore.fgAlpha`/`bgAlpha` + `saveLayerAlpha` 두 겹) — 겹쳐 보이는 시간을 줄였다. 말풍선에 효과(하트·음표…)가 있으면 글을 안 가리게 한 뼘 위로.
- ⚠ **"사용자를 바라본다"는 지금 있는 그림의 한계 안에서**: 걷기 시트는 오른쪽 3/4 옆모습이라 오프닝은 **자세 시트의 앉기(0)·신남(2)** 칸을 쓴다(이 칸들이 카메라 쪽을 보는 각도). 완전한 정면 그림은 새로 렌더해야 한다(옛 여섯은 `tools/chars3d` 포즈 파이프라인, 새 둘은 `tools/chars3d/friends` 의 yaw 값).
- **시간대 7칸(YJ)**: 07-09 아침 맞이(해가 떠오름 · 죽순이 대나무 먹기 6↔7) · 09-11 오전 일상 · 11-13 점심(음식 효과) · 13-17 오후 일상(살짝 들썩) · 17-20 퇴근(노을 · "오늘도 수고했어요!") · 20-23 야간 휴식(달 · 하트) · 23-07 잠자기(잠 시트 + zzz). 칸마다 두 가지가 있어 날마다 번갈아 나온다(`(오늘 날 수) % 2`).
- **구조(엔진이 정하고 앱은 그리기만)**: `engine/open.js` 가 대본(시간 범위 · 하늘/땅 색 · 가운데 친구의 인사 · 친구 셋의 구간별 자세·효과)을 만들고 `node tools/engine/gen-open.js` 가 `shell-android/app/src/main/assets/open.json`(v2) 으로 내린다 — **켜자마자 떠야 해서 네트워크를 기다리지 않는다.** `OpenCore.java`(순수)가 JSON 을 읽어 시(時)에 맞는 칸 · 그날의 한 가지 · 시각 t 의 친구 모습을 돌려주고, `OpenView.java` 가 그린다(글·색·움직임은 앱 코드에 없다). 대본을 고치면 `engine/open.js` 를 고치고 gen-open 을 돌린다(시험이 둘이 같은지 본다). Worker 에는 들어가지 않는다(서버가 하는 일이 없음 → 워커 재배포 불필요).
- **그림**: 걷기 `<id>.webp`(쓰지 않음 — 걷기 구간은 대본·코드에 남아 있다) · 자세 `<id>_pose.webp`(0 앉기 · 2 신남 · 6/7 새 친구 전용) · 잠 `<id>_sleep.webp`(뽀송은 `Chars.file` 로 지금 신은 신발). 필요한 시트만 뒤 스레드에서 읽고 닫을 때 `recycle`. 시계는 첫 그림을 그린 순간부터.
- **시험**: `test/open_native.test.js` + `test/java/OpenJvmTest.java`(7칸 경계 · 자정 · 날마다 번갈아 · 제자리/걷지 않음/콩콩 5% · 가운데 대칭 · 말풍선 하나 · 사라짐 단조·글이 먼저) · `shell_native`/`screen_native` 안드로이드 컴파일 목록에 OpenCore·OpenView(+screen 은 WidgetGeo·WidgetSim) 추가. 미리보기는 웹 캔버스 복제본으로 7칸 배치를 눈으로 확인.
- ⚠ **실기기 미확인**: 사라지는 구간의 부드러움(saveLayerAlpha 두 겹) · 이모지 효과 글꼴 · 시스템 스플래시와 이어지는 모습. 길이는 `OPEN_DUR`/`OPEN_FADE`(2700/700ms), 문구·자세는 `engine/open.js`.
- **s299-3 (YJ: "화살표 방향으로 옮겨줘 · 동물들이 있는 곳만 배경, 나머지는 파스텔 화이트 · 앱 화면이 오프닝에 보이면 안 돼 · 시간 규칙은 지키되 길동무 친구들도 랜덤으로")**: ① 대본 v3(`{v:3, bg:"#FAF9F7", ink, chars[8], x, xs, slots[{kind, roles[3], special{}}]}`) — 칸은 하늘·해/달·땅·자리별 연기(`roles`: 가운데만 인사)만 정하고, **누가 서는지는 앱이 켤 때마다 8마리 중 3마리를 무작위**(`OpenCore.pickIds` — 서로 다른 셋 · 방금 조합(`PrefStore open_last`)은 연속으로 안 나옴 · seed 를 받아 시험 가능). 죽순이(먹기 6↔7)·뽀송(꽃 냄새/신발 자랑)은 칸의 `special` 로 어느 자리에 서도 자기 동작을 한다(`OpenCore.cast(sc, slot, ids)`; 자리의 말풍선은 이어받음). 옛 variants(날마다 번갈아)는 없앴다. ② 화면 전체는 **불투명 파스텔 화이트**, 하늘·땅 배경은 **둥근 판**(폭 min(W−40dp, 420dp) · 높이 min(H×31%, 240dp) · 화면 세로 가운데) 안에만, 제목은 판 바로 위(`panelTop − 22dp`, 글 색 `ink`). ③ **앱이 비치던 원인**: 한 개의 `Paint p` 에 옅은 알파가 남은 채 `setShader(sky)` 로 그려, 셰이더에 붓 알파가 곱해져 하늘만 반투명이 됐다 → 하늘을 그리기 전에 `p.setColor(0xFF000000); p.setAlpha(255)`. 켜져 있는 내내 바탕이 불투명, 사라질 때만 판·글·친구 → 바탕 순으로 녹아든다. ④ 시험: `open_native`(8마리 고르게 · 4000번 연속 같은 조합 0 · 칸×300 조합에서 자리·말풍선·제자리 · 코드에 하늘 알파 복구/clipPath/불투명 바탕 확인). 워커 재배포 불필요(open.js 는 워커에 안 들어감).
- ⚠ **실기기 미확인**: 둥근 판 clipPath + saveLayerAlpha 조합의 부드러움 · 이모지 글꼴. 앞모습(정면) 그림은 아직 없다 — 지금은 앉기/신남 칸(3/4 시점)으로 바라보는 모습.
- **s299-4 (YJ 화살표 스크린샷: "위치 이동(아래로) · 가로로 여백없이 · 테두리는 그라데이션으로 배경과 분리됐다는 느낌 최소화 · 캐릭터 아래 이름표")**: ① 배경 판 → **가로 꽉 찬 띠**(둥근 모서리·윤곽선 없음, `clipRect`), 위·아래 40dp 가장자리가 바탕색(`bg`)으로 번진다(`OpenView.feather` — LinearGradient 둘, 붓 알파 복구 후). ② 띠 위치 = 화면 세로 72% 중심(아래쪽, `H − ph − 20dp` 로 하단 제한), 높이 min(H×36%, 280dp), 바닥선은 띠의 62%; 제목은 띠 바로 위(`panelTop − 4dp`). ③ **이름표**: 친구 발밑에 하얀 둥근 상자 + 이름(`nameTag`; 이름은 대본 `names` — 두더지 두덩 · 독수리 독슐 · 비숑(dolsom) 둘숑 · 푸들(ppopu) 뽀푸 · 올챙이 챙챙 · 판다(juksun) 쮸르 · 하마(bbosong) 베비히포, 고양이(lovel)는 말씀이 없어 기존 러블). 오프닝 대본에만 적용 — 앱의 다른 곳(위젯·오버레이 등)의 옛 이름(돌솜·술·죽순이·뽀송)은 건드리지 않았다. 시험: `open_native` 7건(이름표·띠·번짐·아래 위치 확인).
- **s299-5 (YJ: "우리들의 길동무 글자는 화면 가운데 있어야해")**: 제목을 화면 가로·세로 한가운데로(`baseline = H×0.5 + 글자크기×0.35`), 배경 띠는 그 바로 아래(`pt = H×0.5 + 글자크기×0.35 + 6dp`, 하단 `H − ph − 8dp` 제한). 같은 메시지의 "(…)동물 종류는 빼줘"는 이름표에 동물 종류 글이 들어가는 것으로 읽었다 — 이름표는 이름만(종류 글은 원래 없음)이라 변경 없음.
- **s299-6 (YJ: "이미지는 하단 끝 바닥에 닿도록 · 우리들의 길동무는 바닥에서 65% 높이 · 배경도 날씨 연동되는지 확인하고 가능하면 연동")**: ① 띠는 화면 맨 아래에 닿는다(`pt = H − ph`, 아래 번짐 삭제 — 위쪽만 번짐), 제목은 바닥에서 65% 높이(= 위에서 35%, `H×0.35 + 글자×0.35`). ② **날씨 연동**: 날씨는 엔진 `/scene`(sceneWxKind: clear·cloudy·overcast·rain·snow·fog)이 정해 앱 장면 노드에 `look.wk/wxKnown` 으로 내려온다. 오프닝은 네트워크를 기다리지 않으므로 `SceneDriver.apply` 가 엔진 답을 받을 때(`wxKnown` 일 때만) `OpenWx.save`(SharedPreferences `gdm_open` wk/at)로 적어 두고, 다음에 켤 때 `OpenWx.read`(6시간 안만, 없으면 "")를 `OpenCore.withWeather(sc, slot, wk)` 에 넘겨 칸의 하늘·땅 색에 대본(`wx`)의 색을 섞고(낮/밤 색 따로) 해·달·별을 가리고 구름을 늘리고 비·눈·안개 효과(`OpenView.weatherFx`, 시각 함수·새 객체 없음)를 얹는다. 눈은 땅이 하얗게. 값이 없거나 모르면 맑은 그림 그대로(날씨를 지어내지 않는다). ⚠ 처음 설치 직후·날씨가 아직 한 번도 안 받아진 첫 실행은 맑음, 홈의 캐릭터 장면이 한 번 뜬 뒤부터 반영된다. 시험: `OpenJvmTest`(5종 날씨 × 7칸: 연기 유지 · 하늘색 변경 · 해/달/별 가림 · 밤은 어두운 채 · 눈 땅 하양 · 모르는 값은 칸 그대로) + `open_native`(저장·읽기·연결 코드 확인) + android 컴파일 목록에 `OpenWx.java`.
## s300 (2026-10-29) — 오프닝 하늘 늘리기 · 홈 제목 "길동무 친구들" · 두 쪽 카드 제목이 밀리는 정도에 맞춰 바뀜 (YJ 스크린샷 2장)
- **오프닝(s299-7)**: 띠를 빨간 선 높이까지 키움 — `ph = H×0.40`(화면 아래 40%), 친구 크기·발 자리는 그대로(`gy = ph − 106dp` 고정, 땅 띠 106dp). 해·달·별·구름은 하늘 기준 높이 `R = gy/0.62` 에 비례해 놓는다(하늘이 늘어도 예전과 같은 자리·비율).
- **홈 제목**: 장면 카드(`scn`)일 땐 제목줄 `혼잡도` → **`길동무 친구들`**(옆 작은 글 "지하철을 타면 혼잡도가 표시돼요"는 그대로 — 지우길 원하면 `hint` 만 빼면 된다). 지하철 타고 가는 중(혼잡도 카드 + 옆으로 밀면 객실 장면 `sc2`)이면 제목 `혼잡도` + 둘째 제목 `s2 = "길동무 친구들(이동중)"`(`hcSec` 의 `alt`; 객실 장면이 없으면 s2 도 없다). **앱**: `ScreenCore` sec 노드에 `s2`(레이아웃 `it.lines[1]`), `ScreenView.drawSec` 가 `pgSceneShare()`(미는 위치 pgPos 에서 바로 계산, 0=혼잡도 쪽 · 1=객실 쪽)만큼 첫째 글은 사라지고(위로 3dp 떠오르며) 둘째 글이 나타난다(아래서 3dp) — 손가락을 따라 되돌아가기도 하고, 혼잡도 알약(badge)은 첫째 제목과 함께 사라진다. 시험: `hcards_engine`(제목 문구·s2 조건) · `ScreenJvmTest`(sec s2 레이아웃) · `open_native`.
- ⚠ **워커 재배포 필요**: `engine/hcards.js` 수정 → `engine/route-v2-worker.ascii.js`(HCARDS 구간 직접 반영, ENGINE_VERSION `route-v2-2026-10-29s300`). 배포 전에는 옛 "혼잡도" 제목이 그대로 내려온다(앱은 s2 가 없으면 옛 모양 그대로 그린다 — 호환).

## s301 (2026-10-29) — 쮸르·베비히포 전용 동작 10가지 + 놓았을 때 연출 (YJ: "쮸르랑 베비히포 안 나와 확인 / 모든 캐릭터 10가지 모션 / 쮸르 앞구르기·죽순 찾기 / 베비히포 물대포")
- **안 나오던 이유(추정)**: 엔진·앱 모두 8마리 순서가 일치한다(검증됨). 배포된 워커가 s299 이전이라 `/scene` 이 6마리만 주면 둘이 안 나온다 → 워커를 새로 붙이면 나온다(s301 워커 첨부). 기기에서 직접 확인한 것은 아니다.
- **엔진(scene.js, 워커 s301)**: `SCENE_LAND` juksun=`tumble`, bbosong=`hose`(옛 앱은 모르는 land/acts 를 건너뛰므로 워커 먼저 올려도 안전). `SCENE_ACTS` juksun 10 = munch snooze hooray roll twirl peek bellypat yawn kungfu sneeze / bbosong 10 = sniff shoeshow sparkle fountain tapdance blowbub gape shoeswap polish flower. (이름 충돌 주의: chaeng 이 이미 `bubbles`, ppopu 가 `dance` 를 씀 → 하마는 `blowbub`·`tapdance`.) 날씨·상황 공통 동작(shiver…peer, walk/hop/spin/rest)은 그대로 사이사이 끼어든다.
- **새 시트(3D 렌더, `tools/chars3d/friends/`)**: `render3.html`(키포즈 `frameSpec`) · `act_specs.json`(칸별 포즈 값) · `export_act.py` → `juksun_act.webp`, `bbosong_{0..3}_act.webp`(4×4 칸 256px, 걷기 시트와 같은 카메라/원점 — walk_meta.json) + `juksun_nb.webp`(대나무 없는 걷기 16프레임; 죽순을 떨어뜨린 동안만). three.min.js 는 저장소에 없다(scratch 에서 복사해 실행). 칸: 쮸르 0 웅크림·1 버둥·2 쭈그림·3 두리번·4 킁킁·5 찾았다·6 기지개·7 빼꼼·8 배 두드림·9 하품·10/11 쿵푸·12/13 재채기·14 오물오물·15 만세 / 베비히포 0 버둥·1 물대포 아래·2 쭈그림·3 물대포 앞·4 으쓱·5 분수·6/7 탭댄스·8 하품·9 신발 갈아신기·10 닦기·11 머리꽃·12 신발 자랑·13 반짝·14 킁킁·15 후~.
- **앱**: `Actor.cell`(전용 칸, -1=안 씀)·`Actor.sk`(걷기 시트 대체)·`Actor.chain`(착지 연출 뒤 이어질 동작). `drawActor`: `<id>_act` 시트 → 없으면 자세 시트 → 걷기 시트 순으로 그린다(옛 설치·읽기 실패 안전, 시트는 SceneDriver 가 `ACT_IDS` 만 try/catch 로 읽음, 뽀송은 `Chars.file("bbosong_act")`).
  - **쮸르 `tumble`**: 놓으면 `Bam`(대나무)이 공중에 튀어 오르며 떨어지고(2번 튕기다 눕는다) 주인은 버둥(1)→몸 말아 앞으로 한 바퀴(0)→쭈그려 착지(2) → `L_tumble`(어이쿠, 별) → `search`(두리번 3 → 킁킁 4 → 대나무 없는 걷기 → 집기 → 찾았다 5, 하트) → 평소 동작. 잡히면 땅의 대나무는 사라진다(`dropBams`).
  - **베비히포 `hose`**: 떨어지는 동안 입에서 땅으로 물줄기 소품(`jet`)을 쏘며 낙하 속도를 85 로 눌러 사뿐히(1) → `L_hose`(웅덩이·첨벙) → `squirt`(가까운 친구 최대 3명에게 차례로 물줄기, 1칸 3) → 맞은 친구에게 `SceneCore.startle` → `flee`(펄쩍 "!!" 후 반대로 달아남). 헤로·퇴장 중·잡힌/낙하/착지 연출 중인 친구는 건드리지 않는다.
  - 진동: `land_tumble`, `land_hose`, `squirt` 추가.
- **시험**: scene_engine(착지·대본 갱신) · chars_native(새 동작 등록) · SceneJvmTest 3-c(쮸르: 대나무가 떨어져 눕고 한 바퀴·찾아 집음)·3-d(베비히포: 물줄기·낙하 속도·친구가 flee) · 진동 무늬 표. 기기에서 보이는 모양·타이밍은 아직 직접 확인하지 못했다(JVM 시험만).
- **나머지 여섯 친구(s302 워커)**: 전용 동작을 5개 → 10개로(ppopu 는 낙엽 다이빙이 계절 한정이라 11개 중 비수기 10). `SceneActs.registerMo2` — 이 친구들은 몸 그림이 걷기 16프레임 + 자세 6칸뿐이라 새 동작은 기존 칸을 골라 쓰고 몸 기울임·늘림·소품·입자로 연출한다(새로 렌더한 포즈 칸은 없음 = 쮸르·베비히포만큼 '고화질 전용 포즈'는 아니다). 돌솜 sit howl snuffle rollover zoomies / 뽀푸 beg scratch bark frisbee chew zoomies / 러블 groom purr knead yarn cuke / 두덩 digdig lantern popup nap treasure / 술 soar preen swoop scan flapshow / 챙챙 swim wiggle leap whirl tailsplash. 새 소품(`disc yarn cuke lantern gem`)은 SceneCore.drawProps. 이름 충돌 주의: 동작 이름은 전체에서 유일해야 한다.
- **s303 — 나머지 여섯 친구도 고화질 3D 전용 동작 시트**(YJ "낭서지 여섯친구도 고화질로 렌더링 해줘 · 쮸르랑 베비히포처럼"): 돌솜·뽀푸·러블·두덩·술·챙챙 각 `<id>_act.webp`(1024², 4×4 칸, 76~135KB)를 3D 로 새로 뽑아 `assets/chars3d/` 에 넣었다. 돌솜·뽀푸는 같은 강아지 포즈표(`dog_acts.json`)에 각자 모델·텍스처만 다르다. 카메라는 기존 걷기 시트에 맞춰 구해(`fitview.py` → `meta_fit.json`, IoU≈0.98) 칸 정렬(ox/base)이 앱 D3 사양과 같다. 도구: `tools/chars3d/act6/`(README 참고 — three.min.js·tex_all.js 는 저장소에 없음), `models.js` 는 M3 에 `quad/legsTo/setFace` 를 내보내고 `faces.py` 는 `closedopen/happyopen/…` 입 벌린 표정을 더 만든다.
  - 앱: `SceneDriver.ACT_IDS` 8마리 전부 · `SceneActs.CELLS`(동작→구간→칸 표, 약 50동작) + `applyCells` — 원래 몸짓·소품·말풍선은 그대로 두고 **그림 칸만** 시트 칸으로 바꾼다(번갈음 `{…, 칸B, 초당 횟수, 칸A 비율}` 지원). 시트가 없는 옛 설치는 `a.pose`(자세 시트)·걷기 시트로 그대로 그린다. 엔진·워커는 **바뀐 게 없다**(s302 워커 그대로 · 재배포 불필요).
  - 칸 뜻: 강아지·고양이 0 앉기 1 앞발 모음 2 아우~ 3 킁킁 4 두리번 5 낮잠 6 엎드림 7·8 달리기 9 놀자 10 긁기 11 짖기 12 덮치기 13 와작 14 점프 15 신남 / 두더지 0 앉기 1 만세 2·3 삽질 4 빼꼼 5 기지개 6 킁킁 7 깜짝 8 어질 9 인사 10·11 달리기 12 손흔들기 13 시무룩 14 낮잠 15 덜덜 / 독수리 0 앉기 1 졸기 2·3 날갯짓 4 활공 5 급강하 6 꾸욱 7 부풀림 8 깃 다듬기 9 착지 10 이륙 11 날개 펴기 12 두리번 13 깡충 14 시무룩 15 신남 / 올챙이 0 둥실 1 빙글 2 잠수 3 점프 4 방울 5 잠 6 꼬물 7 깜짝 8 손흔들기 9 시무룩 10 질주 11 하품 12 데굴 13 신남 14 빼꼼 15 덜덜.
  - 한계(정직하게): 술의 비행 동작(안경·깃털·쌍안경·정지비행)은 날갯짓 프레임 흐름이 필요해 걷기(비행) 시트 그대로 둔다. 두더지·독수리는 관절 구조상 자세 변화 폭이 개·고양이보다 작다. 배 뒤집기(개)는 모델 회전이 화면 밖으로 나가 낮잠 자세로 대체했다. 일부 칸은 꼬리 끝이 칸 가장자리에 닿는다. 시험: chars_native(시트 8장·ACT_IDS·표↔엔진 동작 이름·구간/칸 범위) · SceneJvmTest `render` 가 `_act.png` 도 읽는다(눈으로 확인: `render <시트폴더> out.png scene.json W H seed 초 light play <id> <동작>`). **실기기 미확인** — 칸 전환 타이밍과 모양은 기기에서 봐야 안다.

## s303-2 (2026-10-29) — 장거리: 못 가는 탭엔 글 없음 · 시간 고정 · 시간순 세로 목록(최대 5줄 + 안에서 밀기) (YJ 스크린샷 7장)
- **못 가는 탭의 글**: 지하철/버스 탭에 경로가 없는데 다른 경로의 AI 브리핑 글이 아래에 남던 문제. 엔진(`result.js`)이 그 탭엔 `{t:'spacer',h:0,slot:'ai',drop:1}` 을 달고, 앱 `ShellCore.fuseAi` 가 `drop` 을 보면 AI 카드를 지운다(없으면 예전처럼 따로 남음 — 옛 앱 호환).
- **장거리 시간이 눌렀다 하면 바뀌던 원인**: 장거리 칸을 누를 때마다 서버(`ldFinish`/`ldPickBest`)가 후보를 현재 시각 기준 접근시간으로 다시 계산해 목록이 달라졌다. 고침: ① 엔진 `result.js` `ldOrigPath`/`resLdView` — 처음 응답의 후보·옵션·합계를 그대로 두고 다시 받은 경로는 "고른 줄"만 바꾼다. ② 서버 `ldPickBest(..., depWant)` — 사용자가 고른 출발(`ldDepTs`)은 지금 보면 빠듯해도 그대로 존중한다. 반영: ENGINE_VERSION `route-v2-2026-10-29s303`.
- **시간순 세로 목록**: 가로 단추줄 대신 새 노드 `pickl`(`rhead.js` `rheadLdRows`, 앱 캡 `ShellCore.CAP`=27). 줄 = 수단 · 출발 시각 · 소요, 시간순, 고른 줄 강조. 최대 5줄이 보이고 더 있으면 **목록 안에서 위아래로 밀어** 고른다(`ScreenView` 터치 모드 11 · 플링). 한계: 목록 끝에서 바깥 화면으로 스크롤이 이어지지 않는다(안 밀리는 끝에선 바깥 스크롤은 목록 밖을 밀어야 함). 옛 앱(캡<27)은 예전 단추줄 그대로.
- **⚠ 워커 재배포 필요**(s303 `engine/route-v2-worker.ascii.js`). 배포 전엔 서버 쪽 시간 고정(depWant)만 빠지고, 엔진 화면 고정·목록은 워커에 들어 있어 같이 올려야 한다. **실기기 미확인** — 안쪽 목록 터치·플링 감촉은 직접 봐야 한다.
- 시험: `result_engine`(④-c), `rhead_engine`, `ScreenJvmTest`(pickl 높이·밀 거리·거절), `ShellJvmTest`(drop 시 AI 글 제거), `shell_native`(CAP 27).

## s304 (2026-10-29) — 러블 상자 동작에서 몸이 아래로 삐져나오던 것 수정 · 위젯 그림 고화질화 (YJ 스크린샷 2장)
- **러블 `box`(상자에 들어가기)**: 상자 앞판보다 몸이 넓어서 앞판 양옆·아래로 몸이 보였고, 끝에 상자 위치 그대로 내려앉아 몸 아래쪽이 상자에 겹쳤다. 고침(`SceneActs` box): ① 몸을 상자 앞판 윗선(`SceneCore.BOX_H`)에서 잘라 그리게(`a.cut`) — 상자 안에 있는 동안(들어가는 착지 ~ 나오는 점프 전)만, 몸이 림 위로 떠 있을 땐 자르지 않아 튀지 않는다. ② 상자 폭 1.0→1.3(`BOX_W`)·높이 .46→.38(머리·가슴이 더 보이게), 들어간 깊이 .14→.03. ③ 나올 땐 폴짝 뛰어 **들어온 쪽 상자 옆(1.1배 키)**에 내려앉는다(예전엔 상자 자리에 그대로 내려앉음). 이전 3D 렌더 확인(`SceneJvmTest render … play lovel box`, 이번에 `_act.png` 시트도 읽게 보강): 7장면 모두 상자 아래로 몸이 안 나온다. 실기기 미확인.
- **위젯 고화질**: 원인 — 위젯 그림판 배율을 `min(화면밀도, 1.6)` 으로 눌러 놓아(밀도 2.75~3 폰에서 1.6배로 그린 뒤 런처가 늘려 보임) 시계 글자(TextClock)는 선명한데 캐릭터만 흐렸다. 고침: `WidgetGeo.bmpScale(den,w,h)` = 화면 밀도 그대로(최대 3배), 한 장이 120만 화소를 넘는 큰 위젯만 배율을 낮춤(RemoteViews 메모리 보호). 캐릭터 칸 그림은 원래 256px 시트를 목표 크기에 맞춰 읽는다(칸 크기가 커지니 더 큰 해상도로 읽음). 한계/주의: 그림판이 ~3배 커져(250×110dp 기준 400×176 → 750×330px) 움직이는 6분 동안 프레임당 전달량이 늘어난다 — 배터리·부드러움은 실기기에서 확인 필요. 걷기·잠 시트 외에 새 동작 시트는 위젯에 쓰지 않는다. 시험: `WidgetJvmTest` 배율 2건.

## s305 (2026-10-29) — 위젯 동작 다양성(배터리 그대로) (YJ: "배터리를 더 소모하지 않는 선에서 위젯 동작의 다양성도 추가해줘")
- **새 동작 8가지**(`WidgetSim`): 두리번(LOOK) · 기지개(STRETCH: 앞으로 기울며 옆으로 늘어남 `Ch.sx`) · 흔들흔들(WIGGLE) · 질주(DASH: 2.3배 속도 + 발밑 먼지) · 빙글(SPIN: 작게 뛰며 좌우 휙휙) · 통통(BOUNCE: 높이 3번, 닿을 때 납작 + 먼지) · **인사**(VISIT→WAITP→GREET: 친구 곁으로 걸어가 마주 보고 번갈아 콩콩 + 하트) · **술래잡기**(CHASE/FLEE: 쫓고 도망, 잡으면 술래 교대 최대 2번). 시계 위에 앉아 있을 땐 몸을 살랑살랑(TOP_REST).
- **캐릭터별 성격**(`WidgetSim.mood(id)` 가중치 표): 돌솜 질주·술래잡기·빙글 / 뽀푸 인사·흔들 / 러블 쉬기·두리번·기지개 / 두덩 두리번·흔들 / 술 높이 통통·두리번 / 챙챙 통통·빙글 / 죽순 쉬기·기지개(느림) / 뽀송(bbosong) 인사·흔들. 같은 동작을 연달아 하지 않도록(`Ch.last`) 가중치 ×.25.
- **배터리**: 그림 주기(FRAME_MS 100ms)·알람·움직이는 시간(6분)·그림판 크기·시트(걷기+자는 시트만)는 **그대로**. 새 동작은 걷기 16칸 시트를 기울이고·늘이고·뒤집어 그리는 계산뿐 — 시험이 "새 시트를 읽지 않는다"를 확인한다. 먼지(Spark type 2)만 원 2개를 더 그린다(최대 24개 상한 그대로).
- **짝 동작 안전장치**: `Ch.pal` 은 늘 서로 맞물림(`palOk` 시험) · 한쪽이 잠자리/출퇴근으로 빠지면 상대도 즉시 REST 로 풀림(`palIn`/`freePal`) · 방문은 9초 제한 · 멈추기(`requestSettle`) 후 모두 REST 로 돌아옴(시험).
- 시험: `WidgetJvmTest` s305 8건(상태 출현 · 범위·유한 · 짝 맞물림 · 하트/먼지/늘어남 · 새 시트 없음 · 성격 차이 · 멈추기/출퇴근 전환). ⚠ **실기기 미확인**: 눈으로 본 감이(기지개 각도·질주 속도·술래잡기 재미)는 직접 보셔야 한다 — 숫자는 `WidgetSim` 한 곳(`case LOOK … FLEE`)에 모여 있어 조정이 쉽다.

## s306 (2026-10-29) — 안내 글 규칙 · 노선도 좌우 무한 루프 · 호선별 커뮤니티 아이디 · 둘숑 거울 속 얼굴 (YJ 4건)
- ① **"지하철을 타면 혼잡도가 표시돼요"**: 장면 `hint` 는 이제 **지하철 탑승 대기(wait, !bus)** 때만 나간다(`engine/scene.js`). 대기 아님·idle·버스 대기·탑승 중엔 `null` → 앱이 기본 제목으로 돌려놓는다(좌우 스와이프 제목 교체 `pgSceneShare` 그대로). ⚠ 해석: "탑승시"는 탑승 중엔 혼잡도 자체가 나오므로 안내 글을 숨겼다 — 탑승 중에도 보이길 원하면 `scene.js` 한 줄.
- ② **노선도 탭 좌우 스와이프 무한 루프** 버스↔지하철: `engine/map.js` 가 body 화면에 `sw`(`m:bus`/`m:subway` 전환 act)를 싣고, `ShellActivity.canSwipe/commSwipe` 가 `"map"` 탭을 허용. 헤드(타일 지도) 팬은 그대로(헤드는 스와이프 모드 9 차단).
- ③ **커뮤니티 아이디 호선별 고유**: `engine/chat.js chtLineNick` — AI 승객 닉을 (호선 번호, 페르소나 번호)로 40×40 어휘 표에서 뽑아 **18호선×30명=540개가 서로 다르다**. 전체 탭에서 닉 앞 호선 표기(`pre`) 삭제. ⚠ **한계**: 실사용자 닉의 호선 내 중복 금지는 서버(`workers/src/board-writer.js`) 쪽 일이라 이번엔 안 건드림(엔진 쪽 매핑만, 워커 재배포 필요).
- ④ **둘숑 거울 얼굴**: `SceneCore.Gfx.own` + `drawReflect` — 거울 act 에서 둘숑의 머리 칸을 좌우로 뒤집어 유리 위쪽에 옅게(알파 .5) 그린다(유리 사각형 clip). 렌더 확인(JVM `SceneJvmTest render … play dolsom mirror`). ⚠ 실기기 미확인.
- 워커: `ENGINE_VERSION route-v2-2026-10-29s306` — **재배포 필요**(chat/scene/map 엔진 변경).

## s307 (2026-10-29) — 장거리: 가장 빠른 한 줄 → 눌러 아래로 스프링 펼침 · 편별 브리핑 즉시 전환 · 탑승 방법 고정 (YJ)
- **A. 접었다 펴기(CAP 28)**: 엔진 `rhead.js` 가 규격 28 앱에 `pickl` 에 `fold:true` 를 단다(27 이하는 예전 그대로). 앱 `ScreenCore`(`Node.fold/open` · `Item.fold/open/onIdx/collH/openH` · `applyFold` · `pickSelect`) — **처음엔 고른(= 서버가 정한 가장 빠른) 한 줄만**, 누르면 위 5줄(밀어 고르기)로 펼치고, 줄을 고르면 위로 접히며 그 줄만 남는다. 높이·아래 칸(타임라인·AI 브리핑·단추)·카드(패널)가 `ScreenView` 에서 **스프링(FOLD_MS 640ms, 살짝 지나쳤다 되돌아)** 으로 내려가고 올라온다(그릴 때만 옮기고 배치는 최종값 — `foldDy`). ▾/▴ 표시. 고른 줄이 바뀐 새 화면이 오면 다시 접는다. ⚠ 실기기 미확인(움직임 감).
- **B. 편별 브리핑 + 미리받기**: ① 브리핑(`hcards.js hcRoute`)이 `ld2`(다른 편 응답)를 몰라 처음 편에 머물던 것이 원인 — 결과 카드와 같은 바꿔 끼우기를 넣었다. ② `resultScreen` 이 장거리 탭이 아니어도 `info.ld` 를 준다(장거리 경로가 있을 때). ③ `ShellActivity.maybePrefetchLd` — 결과가 뜬 직후 뒤에서 **모든 편(최대 6)을 한 번에 하나씩(0.4초 간격)** 미리 받아 `ldPf` 에 두고, `ldReselect` 가 미리 받은 게 있으면 **통신 없이** `ld2Raw` 를 바꿔 끼운다(경로 · 브리핑 같이). 남는 지연은 엔진 화면 왕복(`/screen/result`, `/screen/hcards`)뿐. 서버 호출이 최대 6건 늘어난다(장거리 탐색 때만).
- **C. 탑승 방법 고정**: 원인 후보 둘을 막았다 — (1) `rhead.js` 타임라인 기준 시각이 "탐색 5분 뒤엔 기기 시계(now)로 갈아타던" 것 → **장거리 편이 든 경로는 처음 찾은 시각(rb)을 끝까지** 기준으로. (2) `retryEstimated`(버스 도착 예상 다시 받기: `baseMs=now` 로 다시 물어 결과를 통째로 바꿈) → **장거리 경로가 든 응답에서는 하지 않는다**(`HomeCore.hasLdRoute`). 다른 편 고르기(`ldReselect`)는 처음 질의의 기준 시각 그대로라 흔들리지 않는다. ⚠ 스크린샷 없이 코드로 추정한 원인이라, 아직 바뀌는 곳이 있으면 어느 글자인지 알려 주세요.
- 시험: result 3건 · rhead 1건 · hcards 3건 · ScreenJvm 8건 · shell_native 1건. 워커 `ENGINE_VERSION route-v2-2026-10-29s307` **재배포 필요**(+ 앱 CAP 28 — 새 앱에서만 접기 동작). 옛 워커+새 앱은 예전 목록 그대로(안전).

## s308 (2026-10-29) — 장거리 목록 위아래 간격 · 다른 편 고를 때 브리핑 전환 속도 (YJ)
- **간격**: `rhead.js` pickl `pad [0,12,0,8]` — 탭 줄과 아래 "대기 시간을 빼면…" 글 사이를 위아래 같게(아래는 8 + 글 위 2 + 줄 여백).
- **속도**: s307 은 경로 응답만 미리 받아 두어, 누르면 엔진 화면 왕복(결과 카드 · 홈 카드)이 남았고 미리받기도 한 번에 하나라 아직 안 온 편을 누르면 30초 재조회가 새로 시작됐다. 이제 ① 3개씩 병렬(최대 8편) ② 받는 즉시 `ldWarmScreens` 가 그 편을 골랐다고 가정한 요청 본문으로 `/screen/result` · `/screen/hcards` 까지 미리 받아 `ldScr` 에 둔다 ③ 고르면 `ldPick` 이 경로 · 결과 화면 캐시(`resPut`) · 브리핑(`hcJson`)을 같이 바꿔 통신 없이 그린다 ④ 오는 중인 편을 누르면 새로 묻지 않고 그 응답이 오면 바로(`ldWant`). 서버 호출은 편마다 3건(경로 · 결과 · 브리핑)으로 늘어난다(장거리 탐색 때만). ⚠ 실기기 미확인 — 처음 결과가 뜬 직후 몇 초 안에 누르면 아직 오는 중이라 대기가 남는다.
- 워커 `route-v2-2026-10-29s308` 재배포 필요.

## s309 (2026-10-29) — [안내 종료] = 여정 종료 (YJ)
- `ShellActivity.stopRide`(결과 카드 [안내 종료] · 세부경로 시트 종료 · 도착 칸)가 서비스를 끄는 데서 더 나아가 `HomeCore.endJourney()` — 경로 · 고른 탭 · 기준시각 · **도착지**를 비우고 출발지(내 위치)는 그대로 둔다. 홈은 도착지를 넣기 전 첫 화면으로 돌아가고 바로 새 도착지를 넣을 수 있다. 미리 받아 둔 장거리 편 캐시도 비운다. 앱만 바뀜(워커 변경 없음). ⚠ 실기기 미확인.

## s310 (2026-10-29) — 경로 확정 전 버튼 줄 = [안내 종료][경로 확정] (YJ: "상세보기 버튼 대신 안내종료, 세부경로는 경로확정 눌렀을 때만")
- `result.js` 안내 전 버튼 줄(cap ≥ 22): 첫 버튼 [세부경로 보기] → 주황 [안내 종료](`rh.stop`). 세부경로는 경로 확정 뒤 버튼 줄([세부경로 보기][안내 종료])에서만 열린다(그대로). `HomeCore.actResult("rh.stop")` 가 경로가 있으면(탑승 전에도) R_STOP → `stopRide` = 여정 종료(s309: 경로·도착지를 비우고 첫 홈 화면). 옛 앱(cap 22 미만)의 단추 하나는 그대로. 워커 `route-v2-2026-10-29s309` 재배포 필요(ENGINE_VERSION 은 embed 스크립트가 s309 로 적음).

## s311 (2026-10-29) — 경로 확정 전 결과 카드 좌우 밀기 = 탭 넘기기 + 탭 데이터 미리 받기 (YJ: "저 네모부분을 좌우 슬라이딩하면 최단시간·최소환승·지하철·버스 경로… 즉각 답 · 데이터수신부도 더 빠르고 정확하게")
- **엔진(규격 29)** `result.js`: 경로 확정 전(`r.ride.on` 아님) 이고 경로 있는 탭이 둘 이상이면 `out.sw = { l, r, k, t }` — 경로 있는 탭끼리 돌려 넘김(왼쪽으로 밀면 다음 탭 `rh.tab.<다음>` · 오른쪽으로 밀면 앞 탭 · 끝에서 처음으로), `t` 는 탭마다 {l,r} 순환표. 지금 탭에 경로가 없어도(예: 버스 없음) 밀어서 경로 있는 탭으로 나갈 수 있다. 결과 카드 panel 에 `swp:true`. 규격 28 이하 앱엔 안 준다.
- **앱**: `ScreenCore` panel `swp` 파싱(Item.swp) · `ScreenView.swOutside` — 화면에 swp 카드가 있으면 그 카드 **밖**에서 시작한 몸짓은 좌우 밀기가 아니다(세로 스크롤 그대로; 타임라인 줄·머리·고정 줄은 기존대로 제외) · `lightChip` 이 `rh.tab.*` 도 받아 밀 때 위 탭 단추를 먼저 켠다. `ShellCore.mergeBodies` 가 결과 카드의 `sw` 를 합친 홈 화면에 이어줌. `ShellActivity` `canSwipe`/`commSwipe` 에 "home" 추가(경로 있음 · 탑승 전 · 엔진이 sw 를 줄 때만) — 행동은 칩을 누른 것과 같은 `rh.tab.*`(→ `actResult` → `reloadHome`). `SwipeCore.note` 가 `rh.tab.*` 도 '지금 고른 탭'으로 적어, 새 화면이 오기 전에 또 밀어도 이어 넘어감.
- **즉시 전환(미리 받기)**: ① `HomeCore.resHas`(info.has) · `resultFactsTab` ② 홈 카드 열쇠 `hc.key(...)` 의 `resRev` → `dataRev`(탭을 되돌아와도 같은 열쇠) + `HcardsCore.tabKey`(분 뺀 탭별 열쇠) · `hcTab` 캐시: 탭 전환 때 그 탭 브리핑이 있으면 곧바로 쓰고(50초 안이면 다시 안 묻고, 오래됐으면 먼저 보이고 뒤에서 갱신) 예전엔 옛 탭 브리핑이 잠깐 보였다 ③ `warmTabs()`(loadHome 마다): 지금 탭이 아닌 탭의 결과 화면 + 홈 카드를 **요청 둘**로 받아 둔다.
- **수신부 개선**: 예전엔 다른 탭 결과 화면을 탭마다 따로(경로 응답 통째로 4번 업로드) 받았고 홈 카드는 미리 받지 않았다. 이제 `/screen/result` · `/screen/hcards` 가 `alts:[탭…]` 를 받아 한 번에 여러 탭 화면을 돌려준다(`resultScreens` · `hcardsScreens`; 각 alts[탭] 은 따로 요청한 것과 글자 하나까지 같다 — 시험이 대조, 경로 없는 탭은 결과 쪽에서 뺀다). 앱은 `ShellCore.altsBody`(요청 끝에 alts 를 단다; 요청 자체가 첫 탭) · `altsParse`(답을 탭마다 나눠 저장). 업로드 6회(결과 1+4, 카드 1) → 4회(결과 1+alts 1, 카드 1+alts 1), 연결 수도 줄었다.
- **하지 않은 것**: 첫 근사 응답(`live=0`)과 전체 응답(`wantsFull`)을 동시에 쏘는 것 — 서버(ODsay·실시간 API) 호출이 모든 탐색에서 두 배가 될 수 있어 보류. 엔진이 '전체가 필요하다'고 할 때만 즉시 이어 받는 지금 방식 유지.
- 시험: `result_engine`(밀기 표 · swp · 여러 탭 한 번에 대조) · `hcards_engine`(alts 대조) · `ShellJvmTest`(mergeBodies sw · SwipeCore 순환 · tabKey · resHas · altsBody/altsParse) · `ScreenJvmTest`(panel swp) · `shell_native`(소스 점검 · CAP 29). 워커 `route-v2-2026-10-29s311` **재배포 필요**. 기기 체감(밀기 감각 · 슬라이드 · 전환 속도)은 미확인.

## s312 (2026-10-29) — 게시판 글쓰기 단추 = 게시판 칩과 같은 파랑 (YJ)
- `ScreenView.buildFab/drawFab`: 단추 바탕을 GOLD2→GOLD 그라데이션에서 칩 켠 색과 같은 한 가지 `pal[R_GOLD]` 로, 그림자 띠도 같은 색조(하드코딩 금색 → R_GOLD 반투명), 연필 아이콘은 글자색(`R_ONGOLD`)과 같게. 엔진 · 워커 변경 없음(앱만). 기기 체감 미확인.

## s313 (2026-10-29) — 글쓰기 단추 진하게 · 왼쪽 하얀 연필 그림 제거 (YJ)
- 흐리게 보인 원인(추정 — 기기 확인 전): `drawFab` 가 그라데이션 셰이더로 칠해 앞 그림에서 남은 붓 투명도(alpha)를 그대로 받았다. 단색 `pal[R_GOLD]` + `setAlpha(255)` 로 불투명하게.
- 맨 왼쪽 하얀 연필(엔진 `fab.icon` 경로)은 앱이 그리지 않는다(`ScreenCore` L.fabIcon 비움 · 폭 계산에서 뺌). 글자의 ✏️ 는 그대로. 엔진 · 워커 변경 없음.

## s314 (2026-10-29) — 결과 카드 밀기: 전체가 아니라 브리핑 글 영역만 부드럽게 (YJ: "전체가 왼쪽으로 이동해. 브리핑 박스 부분만 개별적으로")
- `ScreenView.onDraw`: 화면에 `panel swp` 가 있으면 본문 전체 레이어 이동(swLayer)을 끄고, 그 카드 안 **타임라인 아래**(`lay.bandBot` 아래 ~ 카드 끝)의 칸(`swIn`: 카드 자신 · 단추 줄 제외)만 따로 한 레이어로 그려 `swOx`(손가락 따라 · 놓으면 스프링 · 새 화면 슬라이드 인)만큼 옮기고 투명도를 줄인다. 카드 좌우 가장자리에서 잘린다. 위 탭 줄 · 타임라인 · 아래 [안내 종료][경로 확정] 은 제자리. swp 없는 화면(커뮤니티 등)은 예전대로 전체 이동. 앱만 변경(워커 없음). 기기 체감 미확인 — 타임라인도 같이 밀려야 하면 `rgT` 기준만 바꾸면 된다.

## s315 (2026-10-29) — 경로 탭 밀기가 부드럽지 않다 (YJ 화면녹화 분석)
- **녹화(118fps) 프레임 분석**: ① 놓은 뒤 글이 반쯤 민 자리에 ~0.45초 멈춰 있다가(hold) ② 한 프레임 비고 ③ 새 글이 투명에서 들어옴. 새 화면은 놓은 뒤 0.3~0.5초(첫 밀기는 1.1초) 걸려 도착했다. 첫 밀기는 미리받기가 끝나기 전, 나머지는 통신이 아니라 **주 스레드/합치기 비용**이 주범으로 보인다(기기 계측은 못 함).
- **그림(ScreenView)**: 넘기기로 정해진 뒤(`swFire`) 가던 쪽으로 0.11초 계속 미끄러지며 사라지고(`SW_OUT_MS`), 새 화면이 오면 반대쪽에서 들어온다(투명 0이 아니라 0.25 에서 시작 — 빈 틈 제거). 끝내 안 오면(450ms 뒤) 제자리에서 다시 나타난다. 놓기 전 드래그는 그대로.
- **데이터(ShellActivity)**: ① `cachedRes` 가 있으면 결과 요청 본문(경로 응답 통째 문자열)을 주 스레드에서 만들지 않는다 ② `finCache`: 홈+결과+홈카드를 합친 화면을 해시 열쇠로 보관, `premerge()` 가 미리 받은 탭마다 뒤 스레드에서 미리 합쳐 읽어(parsedGet) 둔다 → 밀면 통신·합치기·JSON 읽기 없이 바로 `setScreen` ③ `home.onScreen` 은 합친 큰 글이 아니라 홈 화면 글(txt0)만 읽는다. 엔진·워커 변경 없음.
- 못 한 것/한계: 첫 밀기가 미리받기(검색 직후 ~1초)보다 빠르면 그때는 통신을 기다린다. `relayout`(글 측정)은 여전히 주 스레드. 기기 체감 미확인.

## s316 (2026-10-29) — 탭 밀기 즉답: 홈 화면 캐시 열쇠의 `now` 때문에 매번 다시 받던 문제
- 원인: `homeCache` 열쇠가 요청 본문 통째였고 본문엔 밀리초 `now` 가 있어 절대 적중하지 않았다 → 밀 때마다 `/screen/home` 재요청(0.4~0.55초 빈 화면)이고 `premerge` 도 못 돌았다.
- `ShellCore.homeKey(json)` = `"now":숫자` 를 0 으로 바꾼 열쇠. `homeCache` 읽기·쓰기 모두 이것을 쓴다.
- `ScreenView`: 놓은 뒤 `onSwipe` 를 나가는 그림(`SW_OUT_MS`) 끝난 뒤에 부른다(`swHold = 450 + SW_OUT_MS`).

## s317 (2026-10-29) — 경로 탐색 → 결과 전환이 어색하다 (YJ: "경로탐색 전환화면이 어색") 
- **주의**: 이 불평은 탭 밀기가 아니라 [경로 탐색] 누른 뒤 검색 화면 → 결과 화면으로 바뀌는 순간이다.
- 녹화 분석: 스피너 ~5.5초(서버 응답 대기, 앱에서 줄일 수 없음) → 결과 카드가 브리핑 글 없이 먼저 뜨고, 옛 "길동무 브리핑" 단독 카드가 ~0.6초 아래에 남아 있다가 → 브리핑이 카드 안으로 합쳐지며 레이아웃이 한 프레임에 튄다.
- 원인: `loadHome` 의 SWR(`staleCards`)이 경로 없을 때 받은 옛 `hcJson` 을 새 경로 결과와 먼저 합쳐 그렸다.
- 수정: `hcFor`(그 카드를 받은 때의 경로 상태 `n:탭` / `r<routeId>:탭`)를 두고 `hcJson` 을 넣는 모든 곳에서 같이 갱신. `staleCards` 는 현재 상태(`hcSig`)와 같을 때만 참 → 경로 탐색 직후엔 홈카드를 기다려 결과 + 합쳐진 브리핑을 한 번에 그린다. 같은 경로 안에서 탭 바꾸기·새로고침은 기존대로 즉시(옛 카드 → 갱신).
- 한계: 새 경로의 카드를 기다리므로 결과가 홈카드 응답만큼(대개 수백 ms) 늦을 수 있다. 기기 체감 미확인. 엔진/워커 변경 없음.

## s318 (2026-10-29) — 지하철 노선도를 끝까지 밀면 버스 탭으로 (YJ: "노선도가 움직여서 버스로 스와이프가 안 돼")
- 원인: `MetroMapView` 가 만짐을 전부 받아 지도만 밀어서, 화면 본문의 좌우 밀기(엔진 `sw` 표 `m:subway` → 버스)가 노선도 위에서는 닿지 않았다.
- `MetroCamera.panByLeftoverX`(못 간 가로 양) · `edgeSwipe(over, overY, thr)`(문턱 72dp · 세로보다 1.5배 이상 가로일 때만 넘김 방향 ±1) — JVM 시험 추가(`MetroJvmTest`).
- `MetroMapView`: 가로 끝에서 더 밀린 양을 모아 두고, 놓을 때 문턱을 넘었으면 `Listener.onEdgeSwipe(dir)`(fling 대신). 모으는 동안 View 를 0.4배로 살짝 딸려 보내(translationX) '넘어간다'를 알리고 놓으면 제자리. 딸려 간 만큼은 손가락 좌표에서 보정. 확대 안 한 상태처럼 지도가 화면보다 좁으면 어느 쪽이든 끝이라 바로 넘길 수 있다. 두 손가락(확대)·취소 땐 되돌림.
- `ShellActivity`: `onEdgeSwipe` → 노선도 탭 · metro 화면일 때만 `commSwipe(dir)`(엔진이 준 sw 표 그대로, 계산 없음). 엔진 · 워커 변경 없음.
- 한계: 기기 체감 미확인(문턱 72dp · 딸려 가는 0.4배는 감으로 정한 값). 지도 중간에서 끝까지 밀다 이어서 계속 밀면 끝에 닿은 뒤 더 민 양부터 센다.

## s318b (2026-10-29) — 실시간소통 호선 칩 순서: 경로 연동 · 안내 종료 뒤 원복 (YJ)
- 증상: 안내 종료 뒤 커뮤니티에 들어가도 지난 경로의 노선(인천1호선 …)이 맨 앞(📍).
- 원인 둘: ① `chat.routeSec` 은 경로 결과가 올 때만 채워지고 경로를 비워도 안 비워졌다 ② 칩 줄이 '탄 기록'(`my_lines`, 경로 확정 때 `mylines` 로 쌓인다)도 앞에 붙잡았다.
- 엔진(`engine/chat.js`, ENGINE_VERSION `…29s318`, 워커 재배포 필요): `chtMineLines(sec, my, ride)` 는 **경로 노선만** 앞에(탄 기록은 칩 순서에서 뺌 — 글 붙일 노선 `info.pl` 은 `chtMyOrder(my)` 로 그대로). 탑승 중이면 `ride`(`RideCore.sceneJson`: here · nodes[isSub,lineName])로 '지금 타는 노선부터 남은 노선'만 앞에: 1→2→3호선 경로면 1호선 구간 1·2·3 · 2호선 구간 2·3 · 3호선 구간 3. `here` 가 0 · 엉터리면 전부.
- 앱: `ChatCore.liveRide`(정적) 를 요청 f.ride 로 싣고, `ShellActivity.chatRouteSync()` 가 경로 없음(`!home.hasRoute()`)이면 `routeSec` · `liveRide` 를 비운다. 부르는 곳: 경로 비움 3곳 · 안내 종료 · 결과 도착 · 탑승 위치 바뀜(rsApply) · 소통방 열 때. 경로 노선이 바뀌면 옛 칩 줄로 받아 둔 소통방 화면(메모리 · 파일 `S_CHAT|…`)을 버리고, 소통방이 보이는 중이면 위치가 바뀔 때마다 다시 그린다.
- 한계: 기기 확인 전. 노드 위치(`here`)는 탑승 서비스가 알려 주는 값 그대로(서비스가 안 돌면 경로 전체 순서).

## s319/s320 (2026-10-29) — 중간 환승 버스 고르기 · 역까지 이동 타임라인 · 경로 이탈 팝업 테마 · 환승 대기 마커 (YJ)
- **중간 환승 버스 고르기(A)**: 환승 대기/승차 대기 중인 버스 구간(`RideCore.boardI/boardJ`, state `xw`(mode bus)·`wait` 읽기)이 생기면 앱(`ShellActivity.legAsk`, 경로·구간마다 한 번)이 `/ride/buspick` 에 `r.leg · r.arr · r.now` 를 얹어 묻는다. 엔진(`rideBusLegAsk` / `rideBusLegItems`): 계획 번호와 **5분 이내**에 오는 다른 번호가 있을 때만 `ask:true`(오는 버스 하나뿐이어도 auto 로 처리하지 않음), 카드는 `bpick` + `mid:1`(제목 '갈아탈 버스를 골라 주세요', 단추 '추천대로 탈게요'). 응답 `leg.patch[번호]` = 엔진이 번호마다 미리 만든 변경분(`rideBusLegPatch`: cfg.bl · 노드 lineName · 하차 정류장 이름/좌표 · 환승 대상). 앱은 고른 번호의 patch 에 `bl.pickMs` 만 더해 `RideService.busSwap` → `RideCore.pendingSwap` → **다음 걸음을 보낼 때** `applySwap` 으로 state 에 끼운다(걸음이 도는 중 덮어쓰기 방지). 첫 구간 버스(boardI<2)는 시작 때 이미 묻는다.
- **역까지 이동(B)**: `RideCore.dtJson`(엔진 `dt{n,d,s,a}`) → `lvJson.dt` → `resLiveFacts.dt` → `rheadTrackScreen` 이 첫 지하철 승차역 앞 칸(버스 정류장 · 걷기)을 접고 '내 위치 4.2km 남음 → 역 12:12 도착'. 역에 닿아 이어 붙이면(`rsDtRebase`) dt 가 없어져 원래 타임라인 · 환승 과정으로 돌아간다(기존 엔진 동작).
- **경로 이탈 팝업(C)**: 엔진 `dialog.js` kind `offroute`(f.stn 있으면 [역까지 이동]=dl.bp.0 · [계속 안내]=dl.no · [다시 찾기]=dl.bp.1, 세 단추 폭 같음 `eq`). `ShellActivity.rerouteAsk` 가 엔진 카드를 받아 띄우고 못 받으면 옛 AlertDialog(`offAskLegacy`).
- **환승 대기 마커**: `RideCore` 가 `state.xw.i`(환승 승차 노드)도 대기(`wait`)로 보고 마커를 대기 칸에 세운다(전에는 `state.wait` 만 봐서 환승 대기 중에도 내린 칸에 있었다).
- 엔진(worker `route-v2-2026-10-29s320`, **재배포 필요**): dialog · result(`resLiveFacts` export) · rhead · ride-start · ride-start-worker. 시험: dialog 100 · rhead 165 · result 137 · ride_start 95 · shell_native 100(JVM 포함).
- 한계: 기기 확인 전. 중간 버스 질문은 앱이 켜져 있고(resumed) 환승 대기/승차 대기 상태일 때 뜬다(화면이 꺼져 있으면 켜질 때 뜸). 승차 대기(wait) 시 실시간 따라가기는 `st.wait.i === bl.i` 일 때만 동작(환승 대기 `xw` 만 있고 wait 가 없으면 따라가기는 계획 시각 기준).

## s321 (2026-10-29) — 마커 정차 15초(GPS 확정/시각표) · 영점이 잡혀도 타이머 리셋 없음 · 오류 로그/개발자 도구 받기 보강 (YJ)
- 요청: "GPS 도착 확정 후 15초는 노랑 마커로 멈췄다가 파랑으로 이동. 지금은 그냥 지나친다. GPS 가 약해 판정이 안 되면 시간표 도착 규칙대로 역에 15초 서 있다가 도착. 서 있는 도중 GPS 영점이 잡혀도 15초 타이머를 리셋하지 마."
- 원인: 정차가 '엔진이 아는 도착 시각 + 20초'로만 정해졌다 — GPS 확정이 늦게 오거나(통과 시각이 확정 시각보다 일러) 영점으로 시각이 다시 맞춰지면 그 정차가 이미 끝났거나 다시 계산돼 마커가 서지 않고 지나쳤다.
- 수정(`engine/ride-standby.js rsMonoPos` + 자바 쌍둥이 `RideStandbyJ.monoPos`): 마커가 역에 서는 첫 걸음에 정차 시작 시각을 `st.dw={key,i,s,g}` 에 붙잡는다 — GPS 확정이 처음이면 **확정 시각(지금)**, 시각표 도착이면 그 도착 시각. 이후 영점이 반영돼 시각이 바뀌어도 `s` 는 그대로(리셋 없음, 서 있는 중 GPS 가 들어오면 `g` 만 1로). 첫 구간 `t0` 를 `s+15초` 로 늦춰 pos(ratio 0 · moving false = 노랑)를 15초 유지한 뒤 이동(파랑). 버스 정류장·목적지는 서지 않고, 이미 구간의 12% 넘게 떠난 마커는 되돌려 세우지 않는다(되돌아감 방지 유지, GPS 확정이 12% 안으로 늦으면 그 역으로 되돌려 선다). 되돌리기(`doUndo`)는 `st.dw` 도 지운다.
- 정차 길이 20 → **15초**(`ride-eta stopDwellSec`/`markerDwellSec`, `RideEtaJ`). `test/fixtures/ride_corpus.jsonl` 재녹화(정차 변경분 395건 + dw 11건 → 서버 JS = 폰 자바 671건 일치). 새 시험 `test/ride_dwell.test.js`(시각표만 · 서 있는 중 영점 · GPS 확정 시각부터), `ride_eta` 정차 시험 15초로.
- 워커 `route-v2-2026-10-29s321`(재배포 필요).
- **오류 로그 · 개발자 도구가 안 열림**: 코드 경로(설정 탭 → `ShellCore.route` → `E_PAGE` → `openSetPage` → 엔진 `/screen/settings`)와 엔진 화면 생성은 정상(로컬 확인). 서버를 못 받았을 때 원인을 알 수 있게 토스트에 응답 코드를 붙이고, 실패하면 줄인 사실(오류 로그 1800자 · 개발자 도구는 반응 속도 기록 없이)로 한 번 더 받는다. **실제 원인은 기기에서 확인 필요** — 다시 눌렀을 때 뜨는 토스트(코드)를 알려 주세요.

## s322 (2026-10-29) — 문 열림 규칙: 역 근처 GPS 가 잡히는 동안 마커 정차 유지, 끊기면 출발 (YJ)
- 요청: "gps 가 잡혔다는 건 문이 열려서 잡히는 것. gps 가 잡히는 동안 계속 추적하다가 끊기면 열차가 출발했다고 판단. 기존 규칙과 논리적으로 호환되게."
- 규칙(`engine/ride-standby.js rsMonoPos` + 자바 `RideStandbyJ.monoPos`, 상수 `RS_DOOR_M=250m · RS_DOOR_ACC_M=80m · RS_DOOR_LOST_MS=10s · RS_DOOR_MAX_MS=180s`): 정차가 시작된 뒤(`dw.s` 이후) 그 역에서 250m 안 · 정확도 80m 이하의 위치가 들어오는 동안은 문이 열린 것으로 보고 마지막으로 들어온 시각을 `dw.h` 에 붙잡는다. 정차 끝 = `max(s+15초, min(h+10초, s+180초))` — 기존 15초가 **바닥(최소)**이라 GPS 가 없으면 s321 그대로(시각표 폴백 · 영점이 잡혀도 타이머 리셋 없음). 끊기고 10초(깜빡임 방지)가 지나면 출발.
- 호환성: ① 끝 시각을 한 번 지나면 `dw.e` 로 굳혀 그 뒤 역 근처 GPS 가 더 들어와도 마커를 다시 세우지 않는다(되돌아감 방지). ② 정차가 끝난 뒤에도 구간 `t0` 를 정차 끝 시각으로 유지해 마커가 0 에서 출발한다(전에는 끝나는 순간 ratio 가 0.15~0.25 로 앞으로 튀었다). ③ 이미 지나간 자리(`prevP`)보다 뒤로 가지 않게 `t0` 보정. ④ 다음 역 시각표 도착(`t1-1초`)이 지나면 정차는 그때 끝난다(시각표 우선 — 무한 대기 없음). 버스·목적지는 서지 않음(그대로).
- 시험: `test/ride_dwell.test.js` 6건(문 열림 유지→끊긴 10초 뒤 출발 · 튐 없음 · 3분 상한 · 출발 뒤 재정차 없음). 코퍼스 재녹화(변경 236건) 후 서버 JS = 폰 자바 671건 일치.
- 워커 `route-v2-2026-10-29s322`(재배포 필요). 한계: 기기 확인 전. 열차가 출발한 직후 몇 초 GPS 가 남으면 출발 판정이 그만큼(최대 10초+) 늦을 수 있다. 값(250m/80m/10초/3분)은 현장 보고 조정.

## s323 (2026-10-29) — 실측 출발로 다음 역 도착 이어 붙이기(정속) · 속도 기반 출발 판정 (YJ 승인 4항목)
- **① 출발 실측 → 다음 도착 재계산**: 정차가 끝나는 걸음(`now >= dwEnd`, 한 번만 `dw.dl`)에 `delta = dwEnd − 구간 t0(계획 출발)` 가 1초 넘으면 그 구간의 `t1`(다음 역 도착)을 같은 만큼 늦춘다 → 출발→도착 소요는 시각표와 같아 마커 속도가 일정(가속 없음). `st.dly={key,i,d,to,arr}` 에 붙잡아 이후 걸음마다 그 구간 `t0/t1 += d`(엔진이 새로 계산한 시각표 위에 적용) — `rsChainSegs` 로 뒤 구간은 **겹칠 때만** 민다(엔진이 영점으로 이미 늦어짐을 알면 이중으로 밀지 않는다). 다음 역 정차 시작은 `dly.arr`(늦게 닿은 시각) 이후(시각표 도착이 이미 지나 있어도 15초 선다). `doUndo` 가 `st.dly` 도 지운다.
- **② 속도 기반 출발**: GPS 가 안 끊겨도(지상 · 고가) 정차 뒤 최근 12초의 좋은 위치(정확도 ≤80m) 4점 이상·6초 이상에서 **앞 절반→뒤 절반 무게중심**이 `RS_XGO_MPS(4m/s)` 이상 · 40m 이상 역에서 멀어지면 `dw.go = now` → 정차는 `max(s+15초, go)` 에서 끝난다(끊김 대기 `h` 대신). 무게중심이라 제자리 흔들림(±30m)·걷기(1.2m/s)는 출발로 오판하지 않는다(시험 포함). 15초 최소 정차는 유지.
- **③ 유지**: 되돌아감 방지 최우선(`mk`/`mkFloor`·구간 12% 규칙) 그대로. 정차가 끝난 뒤 이미 지나간 자리보다 뒤로 가는 계산은 `prevP` 로 막는다.
- **④ 유지**: 끊김 허용 10초(`RS_DOOR_LOST_MS`), 반경 250m · 정확도 80m · 최대 3분 그대로 — 실기기 결과 보고 조정.
- 파일: `engine/ride-standby.js`(rsChainSegs · rsPosFromSegs · rsMonoPos) · `native/shell/RideStandbyJ.java`(chainSegs · posFromSegs · monoPos 쌍둥이). 코퍼스에 s323 시나리오 217건 추가(늦은 출발 · 속도 출발 · 흔들림, `_s323` 표시) → 서버 JS = 폰 자바 888건 일치. 시험 `test/ride_dwell.test.js` 10건(새 4건: 정속 · 다음 역 15초 · 속도 출발 · 오판 없음).
- 워커 `route-v2-2026-10-29s323`(**재배포 필요**). 한계: 기기 확인 전. 늦은 GPS 확정(`dw.s=now`)도 '늦은 출발'로 보아 다음 도착을 늦춘다(그 뒤 영점이 바로잡음).

## s324 (2026-10-29) — 안내 창 문구·여백 정리 (YJ)
- 위치 안내 창 맨 아래 '개인정보처리방침 보기' 줄: 글자 위(구분선→글자)와 아래(글자→카드 테두리) 여백을 같게. 카드 안쪽 여백(16)이 줄 아래에 이미 있어 줄 자체는 `vp:16, vb:0`(위 16 · 아래 0)으로 — `ScreenCore` navrow 에 `vb`(아래 여백, 생략하면 vp 와 같음) 추가(옛 앱은 vb 를 모르고 위아래 16 씩 그린다). 엔진 `settingsNavPrivN`.
- '갤럭시' → '휴대폰': 기기 설정 안내 창 2곳(`settingsPageAskBat` 갤럭시용 · `settingsPageAskSam`)의 제목·본문. (설정 탭의 '갤럭시 백그라운드 유지' 화면 글자는 그대로.)
- '다른 앱을 보면서도 내 위치 확인' 창: 아래 글을 '· 안내정보를 보여줘요.' 한 줄로(광고 문구 · '나중에 설정 탭의…' 줄 삭제).
- 워커 `route-v2-2026-10-29s324`(**재배포 필요**) · 앱도 새로 설치해야 방침 줄 여백(vb)이 반영된다. 시험: settings_engine · ScreenJvmTest(navrow vb).

## s325 (2026-10-29) — 버스 첫 화면 정류장 늦게 뜨는 문제: 앱 쪽 보완 (YJ)
- 증상(영상 분석): 켠 직후 노선도(버스)에서 정류장이 한참 뒤에 뜨고, 다른 탭 갔다 오면 바로 뜬다. 영상 시간표상 지연은 위치·도착정보·그리기가 아니라 **첫 `/screen/map` 정류장 요청(≈11초)** 에 있다.
- 유력 원인(코드 근거, 기기 계측은 못 함): ① 서버 `mapSvResolve` 의 정류장 단계(stopWave)에는 시간 상한이 없어, 그 칸(0.001°)의 정류장 목록이 서버 캐시(엣지 12h/KV 14일)에 없으면 느린 TAGO(3~10초)를 기다린다. ② 앱 보관본(`bsc_*`)은 **정확히 같은 칸**만 써서, 켤 때 GPS 흔들림·마지막 위치로 칸이 달라지면 빠른 길을 잃는다. ③ 처음엔 뼈대(생김새)도 일반 뼈대로 시작한다.
- 이번 변경(앱만, 워커 변경 없음): `MapCore.loadStopsCache` 가 같은 칸에 없으면 **이웃 칸(위·경도 1칸 이내)** 보관본을 빌려 쓴다. 빌려 온 것은 원래 저장 시각 그대로 되저장(`stopsT`)해 신선해지지 않고, 서버가 새 목록을 주면(`addBusRes`) 빌린 시각은 버린다. 보관 유효 24h → 72h(정류장 목록은 며칠 안 바뀜).
- 시험: ShellJvmTest s325 2건(이웃 빌림/먼 칸 거절 · 원래 시각 되저장/72h 초과 거절). 
- 남은 일(기기 확인 필요): 서버 정류장 단계 상한(예: 4초 뒤 있는 것만으로 응답) · 켤 때 /warm 과의 경쟁 · D1 바인딩이 실제로 정류장을 주는지. 계측 로그 없이는 단정 못 함.

## s326 (2026-10-29) — 밤 오프닝: 바탕·제목 어둡게 (YJ)
- 요청: 하단 이미지(하늘)가 어두운 시간대(20~07시)에는 오프닝의 하얀 바탕도 그라데이션 끝색에 가깝게 어둡게, 제목 '우리들의 길동무'는 흰색.
- 엔진 `engine/open.js`: 밤(night)·잠자기(sleep) 칸에만 `bg`(= 하늘 맨 위색 `sky[0]`) · `ink`(#F4F6FF) 추가. 낮 칸은 없음(대본의 파스텔 화이트·진한 글). → `assets/open.json` 재생성(`node tools/engine/gen-open.js`). 워커에는 안 들어가므로 **워커 재배포 없음**.
- 앱: `OpenCore.Slot.bg/ink` 읽기, `withWeather` 가 바탕을 하늘과 같은 비율로 물들임(비·눈 등에도 이음매 없음) · `OpenView.pageBg()` 가 바탕·띠 위 번짐(feather)에 쓰고, 제목만 칸의 `ink`. 이름표·말풍선은 흰 상자라 그대로.
- 시험: OpenJvmTest(어두운 칸만 bg==sky0 · 밝은 ink / 날씨 4종에서도 유지) · open_native 정규식. 기기 확인 전(앱 새로 설치 필요).

## s328 (2026-10-29) — 도착지를 고르면 바로 경로 탐색 · 맛집 가게 지도 바로 열기 (YJ) — 앱만, 엔진 변경 없음
- 도착지(또는 출발지) 후보를 골라 출발·도착이 모두 정해지면 [경로 탐색]을 안 눌러도 바로 찾는다: `HomeCore.act` 가 후보 고르기(`sg.`) 직후 `autoGo = !riding() && bothSet()` 를 세우고, `ShellActivity.homeAct` 의 `R_FIELDS` 처리가 `takeAutoGo()` 이면 `goRoute()`. 탑승 확정 중이거나 한쪽이 비어 있으면 안 찾는다. 바꾸기(`rt.swap`)는 자동으로 찾지 않는다.
- 맛집 가게를 눌러도 지도가 바로 안 열리던 것(화면 녹화 확인: 눌러도 서버 `/screen/food` 펼침 답이 올 때까지 빈 채): ① 누른 순간 `FoodCore.showPanelSkeleton()`(뼈대 `skel map`)으로 자리를 먼저 펼치고, 답이 오면 그 자리에서 진짜 펼침으로 바꾼다(`applyPanel`) ② 목록이 올라오면 1.2초 뒤 목록의 가게 16곳(위에서부터)의 첫 펼침 본문(`FoodCore.panelRequestFor` = 눌렀을 때 첫 왕복 본문과 글자까지 같다)을 뒤에서 받아 `panelCache`(5분 · 64개)에 두고, 눌렀을 때 같은 본문이 캐시에 있으면 서버 없이 바로 올린다. 경로 주소를 더 받아 오는 뒷 왕복은 그대로.
- (YJ) 도착지가 정해져 경로를 찾는 즉시(`goRoute` → `foodWatch(150L)`) 그 도착지 주변 맛집 목록뿐 아니라 가게 지도(펼침) 16곳까지 뒤에서 받아 `panelCache`에 둔다(`pfFoodRun` 끝). 요청 글의 `me`(내 위치)가 맛집 화면과 달라 캐시가 안 맞는 일이 없게 `pfFood.gps` 를 `food.gps` 에 맞춘다. 맛집 탭을 보는 중이면 그쪽 로더(`foodPfRun`)가 한다.
- 시험: `ShellJvmTest`(자동 찾기 · 뼈대 · 미리 받기 본문), `shell_native.test.js` s328. 기기 미확인.

## s329/s330 (2026-10-29) — 맛집 가게 안 눌림 · 내 대화 즉시 표시 · 경로 결과가 늦게 뜸 (YJ) — 엔진 `route-v2-2026-10-29s330` 배포 필요(앱은 옛 엔진에서도 동작)
- **맛집 가게가 안 눌리던 것(화면 녹화)**: ① 눌림이 앱의 번호표(`info.go`, 칩마다 따로)에 기대 칩이 바뀌면 어긋나 조용히 무시되던 것 → 엔진이 가게 사실을 눌림에 직접 싣는다(`food.js foodSelId` → `act.id` = `[이름,업종,주소,위도,경도]` 400자 안, 좌표 없으면 `go` 글 '위치 정보 없음'). 앱 `FoodCore.act(v, id)` 는 `id` 를 쓰고 없으면(옛 엔진) 번호표(`go`)로. 칩을 바꿀 때도 칩별 번호표(`altGo`)로 맞춘다. ② 펼침을 받는 동안(`panelSkel`/`panelNodes==null`) 같은 카드를 또 눌러도 닫지 않는다(조급한 연타가 열고 닫기를 되풀이). ③ 눌림 뼈대 그리기(`foodRender`)와 미리 받기 통신(`foodNet`, 3곳씩 병렬)을 디스크 IO 줄(`ioExec`) 밖으로 — 미리 받기가 길어도 뼈대가 그 뒤에 서지 않는다.
- **내가 친 대화가 늦게 뜸**: 보낸 즉시 입력칸을 비우고 엔진이 화면에 담아 준 내 말풍선 틀(`chat.js info.echo`, 시각 칸 '전송 중')에 글만 채워 통신 없이 맨 끝에 그린다(`ShellActivity.chatEcho` ← `ChatCore.withEcho`). 보낸 글은 `ChatCore.pends`(45초)에 적어 요청의 `f.pend` 로 실으면 엔진이 서버 글에 같은 글이 생길 때까지 '전송 중' 말풍선으로 맨 끝에 그린다(`chtPend`/`chtPendNodes`) — 폴링이 다시 그려도 사라지지 않는다. 글 검사 · 전송이 실패하면 말풍선을 거두고 입력칸에 글을 되돌린다.
- **경로 결과가 로딩이 끝나고 한참 뒤에 뜸(화면 녹화: 카드 닫힘 → 결과까지 ~8초)**: ① 경로 응답을 받자마자 로딩 카드를 닫고 단추의 도는 표시도 남은 채 홈 화면을 새로 만드느라 빈 시간이 보였다 → `rloadHideSoon()`: 단추 표시는 바로 끄고 카드는 결과가 올라온 직후(`loadHome` 의 present)에 닫는다(4초 안전). ② 홈 화면 재구성이 홈 카드(AI 승무원 · 대화) 응답까지 최대 16초 기다리던 것 → 경로 결과가 준비되면 카드는 0.5초만 기다리고 결과부터 올린다. 카드는 도착하는 대로 `cardsLate` 로 끼운다(s317 '옛 카드를 먼저 보이지 않는다'는 그대로 — 옛 카드를 보이는 게 아니라 카드를 뒤늦게 끼운다).
- 시험: `food_engine`(act.id · 긴 이름) · `chat_engine`(pend · echo) · `ShellJvmTest`(act(id) · 연타 · altGo · withEcho · pend) · `shell_native.test.js` s329/s330. 기기 미확인.
## s331 (2026-10-29) — 앱을 백그라운드에서 다시 켰을 때 출발칸·맛집이 새 위치를 따라가지 않던 것 (YJ) — 앱만 바뀜(엔진 그대로)
- **원인**: 위치 허브(`locHub`)가 브리핑(`hc.fix`)과 버스만 새 위치로 옮기고, 출발칸('내 위치'로 잡힌 `home.loc[START]`)은 켤 때(`autoGps`) 한 번만, 맛집(`food.gps`)은 처음 한 번만 잡았다(`needGps()`가 한 번 잡히면 false) — 그래서 석남으로 옮겨도 아라1동 · 검단 가게가 그대로였다.
- **고침**: `placesFollow(la, lo)` — 위치 허브가 새 위치(출발칸 90m · 맛집 330m 넘게)를 받으면 ① 출발지가 '내 위치'(type gps)이고 경로를 보는 중도 안내 중도 아니고 출발칸을 고치는 중도 아니면 `setGpsStart` + `setHomeFields` + `reloadHome`(동 이름은 `hcEnsureDong`→`relabelGps`가 곧 채운다), ② 도착지 없이 '내 위치 주변'이면 `food.setGps`(목록 무효화) + `reloadFood`(맛집 탭을 보는 중이면 바로, 아니면 다음에 열 때 새 자리로). `resumeLocate()` — 앞으로 돌아오면(`onResume`) 15초 · 30m 이어받기를 기다리지 않고 지금 위치를 한 번 바로 받는다(3초 안 연타 막음). 시험: `shell_native.test.js` s331(+s179 · 미리받기 정규식 갱신). 기기 미확인.

## s332 (2026-10-30) — 서울 지하철 실시간 도착이 첫 구간 승차 시각에 안 쓰이던 것(서울역→남영, 시각표 38분 열차가 연착해 40분에 왔는데 다다음 차 안내) (YJ) — 엔진 `route-v2-2026-10-30s332` 배포 필요(앱은 그대로)
- **실서버 확인(2026-10-30 07:49 KST)**: 서울역→남영 경로 응답에 `ttLive` 없음 = 시각표 대기만 반영(`liveStat.subLiveN:0`). 원인 둘. ① 서울 중계(`/seoul`)가 한동안 안 불린 역은 처음 두세 번 `503 relay pending`(약 6초 뒤 `RELAY`)이라 `ntLiveFirst` 의 2.8초 안에 못 받고 조용히 시각표로 갔다(재조회 신호도 없음). ② 받아도 `rsBlLivePick` 이 `barvlDt ≤ 0` 항목을 통째로 버렸다 — 서울 API 는 열차가 가까워지면 남은 초를 0 으로 주고 `arvlCd`(0진입·1도착·2출발·3전역출발·4전역진입·5전역도착·99운행중)·`arvlMsg2`('[2]번째 전역 (종각)'·'전역 도착'·'서울 도착')로만 알려 주므로, 곧 들어오는 연착 열차가 후보에서 빠지고 시각표의 다음 차(다다음 차)만 남았다.
- **고침(엔진만)**: `ride-standby.js` `rsArrivalMs(item, nowMs)` — 남은 초가 있으면 `recptnDt`(받은 시각, KST) + 초(받은 시각이 없으면 지금), 없으면 `arvlCd`/글자로 어림(출발=제외 · 진입/도착=받은 시각 · 전역출발/진입/도착=+130/70/100초 · '[N]번째 전역'=N×110초 · 'N분 M초 후'), 받은 지 4분 넘은 항목은 믿지 않는다. `rsBlLivePick` 이 이것을 쓴다(첫 구간 승차 시각 · `/board-live` 재보정 공통). `next-train-worker.js` `ntLiveFirst` — 20분 안 첫 지하철 구간인데 목록을 못 받았으면 결과의 비열거 속성 `miss` 로 세고, 경로 핸들러가 `liveStat.liveMissing` 에 더해 `follow.retry`(3·6·10·15초)가 켜진다 → 앱(기존 재조회 로직)이 중계가 준비된 뒤 다시 묻는다. 앱 변경 없음.
- **그대로인 것**: 접근 도보(내 위치→승차역)가 4분으로 잡히면 그 앞 열차는 '못 탄다'로 본다(도착 30초 전 여유 포함). 역 안에 이미 있는 사람은 승차 대기 재보정(`rsBlAsk`, 역 250m 안이면 지금 기준)이 같은 함수로 앞당긴다. 시각표↔실시간 4분 맞춤 규칙(`rsBlReconcile`)도 그대로.
- 시험: `next_train_live_first.test.js` 38(+11: 도착 어림 6 · 연착 열차 고르기 · 떠난 차 · miss 3), `ride_standby` 79 · `route_follow` 14 · `next_train_*` 통과. 기기·실서버 재확인 필요(엔진 배포 후 같은 구간 `ttLive` · `liveStat.subLiveMiss` 확인).

## s333 (2026-10-30) — 처음 경로에서도 앞당기기 (YJ: "처음 경로에서도 앞당겨줘") — 엔진 `route-v2-2026-10-30s333` 배포 필요(앱은 그대로, s332 포함)
- **문제**: 첫 경로의 지하철 승차 시각은 '지금 + 승차역까지 걸음(accessWalkMin)'에 닿는 것으로 계산해, 이미 승강장에 있는 사람도 그 앞에 오는 열차(연착 열차 포함)는 '못 탄다'로 건너뛰었다(서울역에서 4분 걸음이면 7:40 열차를 건너뛰고 7:47).
- **고침(엔진만, `next-train-worker.js`)**: ① `NT_NEAR_SEC=260`(≈250m, 승차 대기 재보정 `RS_BL_NEAR_M` 과 같은 기준) — 승차역까지 걸음이 이 안이면 `ntLiveTargets` 가 `near` 로 표시하고 `ntLiveFirst` 가 '지금'부터(`fromMs=baseMs`) 오는 열차를 후보로 본다. ② `ntAttachPath` 에서 고른 열차가 걸어서 닿는 시각보다 앞이면(near 만) `ntHurry` 가 마지막 도보를 줄여 승강장에 도착 30초 전에 닿는 것으로 그린다 — 도보 `endSec`·`sectionTime`, 뒤 모든 구간 `startSec`·`arriveSec`·`endSec`·`stopSec`, `info.totalTime`·`info.trip.arrSec` 을 같은 만큼 당기고 `info.ttHurry` 를 올린다(대기 30초 · `ttLive`). 걸음이 260초를 넘거나, 열차가 걸어서 닿은 뒤에 오면 예전 그대로(앞당김 없음).
- **주의(한계)**: '걸어서 260초 안'이면 역 안(승강장)에 있다고 가정한다 — 실제로 250m 밖에서 뛰어야 닿는 사람에게도 앞선 열차를 보여 줄 수 있다. 승차 대기 재보정과 같은 가정이며, 오탐이 보이면 `NT_NEAR_SEC` 만 줄이면 된다(예: 130초).
- 시험: `next_train_live_first.test.js` 46(+8: near 표시 · 가까우면 앞 열차 후보 · 5분 걸음은 그대로 · 걸음/뒤 구간/총 시간 당김 · 늦은 열차는 앞당김 없음), `ride_standby` 79 · `route_follow` 14 · `next_train_*` · `shell_native` 103 통과. 기기·실서버 재확인 필요.

## s334 (2026-10-30) — 탑승·환승·하차 전 과정 실시간 도착 계산 통일 (YJ: "시각표 기반 + 실시간 호선은 탑승 시 규칙에 실시간을 넣어 논리적으로, GPS·시간표·실시간 API 복합 연동") — 엔진 `route-v2-2026-10-30s334` 배포 필요(앱은 그대로, s333 포함)
- **점검 결과**: 구조는 이미 요청대로다 — 시각표(+GPS 영점)가 기준이고, 서울 실시간 호선만 ① 첫 승차·환승 대기(`rsBlAsk/rsBlAskX` → `/board-live`, 시각표↔실시간 4분 맞춤 `rsBlReconcile`) ② 탑승 중 영점 3연속 실패 시 `rsRt*` 로 내 열차 맞추기 에서 실시간을 쓴다. 인천1호선 등 실시간이 없는 호선은 `rsSubwayId` 가 비어 시각표+GPS 로만 간다(그대로).
- **고친 불일치**: 도착 시각 어림(`rsArrivalMs`, s332)이 `/board-live`(`rsBlLivePick`)에만 쓰이고 있었다. `rsPickLive`(탑승 버튼 영점)는 남은 초 `barvlDt` 만 봐서, 남은 초가 0 인 먼 열차(운행중 99·'[3]번째 전역')가 '지금 온다'로 뽑혔고, `rsRtPick`(내 열차 맞추기)은 `barvlDt ≤ 0` 인 열차(전역 출발·진입·도착)를 버려 다음 차를 내 차로 잡을 수 있었다. 이제 셋 다 `rsArrivalMs` 로 같은 규칙: 진입·도착(0/1)=지금, 전역출발/진입/도착=+130/70/100초, '[N]번째 전역'=N×110초, 어림 못 하면 건너뛰고(없으면 시각표).
- 시험: `ride_standby.test.js` 79(+ rsPickLive 어림 4 · rsRtPick 어림 3, 음수 초 케이스 기대값 N→N+130초로 갱신). 전체 ride_*·next_train_*·route_*·shell_native 통과. 기기·실서버 재확인 필요.

## s335 (2026-10-30) — 내 열차 기억(btrainNo) + 로컬 시각표 우선 보정 (YJ: "첫 탑승 때 내가 탄 열차 번호를 상태에 저장하고, 보정은 그 번호로 · GPS 영점 때마다 API 를 부르지 말고 로컬 시각표와 먼저 맞춰 보고 어긋날 때만 1회(쿨타임)") — 엔진 `route-v2-2026-10-30s335` 배포 필요(앱 코드 변경 없음 — 폰 안 자바 엔진 `RideStandbyJ` 는 앱 빌드에 들어감)
- **원칙**: 계산·판단은 전부 엔진 상태 기계(`ride-standby.js` + 폰 안 쌍둥이 `RideStandbyJ.java`). 앱(`RideCore`/`RideService`)은 위치를 보내고 엔진이 낸 `ask` 를 `/board-live` 로 전달·답을 `bl` 로 돌려줄 뿐이다 — 건드리지 않았다.
- **내 열차 기억 `st.mt = { tn, line, i, at, src, tl }`**: 승차 대기 중 실시간 답(`/board-live`)이 채택되면 답에 고른 열차 번호(`tn` = 서울 도착정보 `btrainNo`)가 실린다 → `st.bl.tn`(환승 대기는 `st.bl.x.tn`, 탑승 버튼은 `pressTT.liveTn`). 탑승이 확정되는 순간(GPS 승차 감지 · 수동 [탑승] · 환승 확정/예약/자동) `rsMtBind` 가 그 번호를 `st.mt` 에 적는다 — 단 열차 도착 시각과 탄 시각이 -90초 ~ +240초 안일 때만(다른 열차를 탄 것 같으면 안 적고 노트로 남김). 시각표로 맞춘 답(`src:'table'`)은 번호 없음. 환승·재승차는 그때마다 새로 정함, 되돌리기는 지움. `tl` = 탄 순간의 뒤 역 도착 시각 사본(최대 80). `rsMtFor` 는 같은 노선 구간 안에서만 기억을 쓴다(사이에 환승·도보·버스가 끼면 옛 기억).
- **번호로 찾기(서버 `/board-live` subrt)**: `rsRtPickX` — `q.tn` 이 있으면 호선이 같고 `btrainNo` 가 같은 열차만(방향·순서 무관), 떠났다(2)/들어왔다(0,1)면 지금, 0초 열차는 `rsArrivalMs` 로 어림. **목록에 없으면 null — 앞뒤 열차로 대신하지 않는다**(시각표+GPS 로 간다). 번호가 없으면 예전 규칙(가장 먼저 닿는 열차) + 고른 번호를 답에 실어 `rsRtApply` 가 **늦게 기억**(`src:'late'`)한다. `rsBlLivePickX` · `rsPickLiveX` 도 번호를 돌려주고 옛 함수는 시각만 주는 래퍼로 남김.
- **로컬 우선 보정(평상시 API 0회)**: `rsRtWatch`(매 걸음, 좋은 GPS(정확도 100m·15초 안)가 있을 때) — 위치를 이웃한 두 역 구간에 얹어 그 자리를 지나는 시각(로컬 타임라인 `etaMs` 를 구간 비율로 보간, 없으면 `mt.tl`)과 지금을 비교(`rsTlErr`, 경로에서 400m 넘게 멀면 무시). 예외 호출 조건: ① 오차 ≥ 150초 ② GPS 가 3분 넘게 끊겼다 돌아온 뒤 1분 안에 오차 ≥ 60초 ③ 기존 영점 연속 3회 실패. 조건이 되면 그 구간(→ 다음 역)으로 기존 `rsRtArm`→`rsRtAsk`(한 보정 안 재시도 15초 간격 최대 2번). **쿨타임 1분**(`rsRtGate`, 직전 호출로부터) · **한 여정 24번 한도** · 이미 실시간으로 맞춘 구간(`rtc.fx`)은 다시 안 부름. 장부 `st.rtc = { n, at, g, rec, chk, fx, why }`.
- **시험**: `ride_standby` 95(+9: 번호로 찾기 · 번호 실리기 · 탑승/감지/환승 기억 · 늦게 기억 · 반복 보정 · 평상시 0회 · 신호 복구 · 오차 호출 · 답 뒤 멈춤 · 쿨타임 · 보간 오차), `ride_local` 녹화본 **897건 서버 JS = 폰 자바 일치**(s334 9건 추가; 옛 녹화본은 `state.rtc` 장부가 없어 `RideLocalJvmTest` 가 그 키만 무시), 나머지 ride_*·next_train_*·route_*·shell_native 통과. 기기·실서버 재확인 필요.
- **알아둘 점**: 열차 번호가 중간에 바뀌는 노선(번호 체계가 도중 바뀌는 열차)은 번호로 못 찾을 수 있다 → '못 찾음'(최대 2번)이고 마커는 시각표+GPS 로 계속 간다. 실제 기기에서 `내 열차 기억`/`로컬 시각표와 GPS 위치가` 노트(오류 기록의 영점 진단)를 보고 임계값(150초/60초/쿨타임 60초/한도 24)을 조정하면 된다.

## s336 (2026-10-30) — 다중 모달 시뮬레이션 한계 보완: 승강장 신호 끊김 승차 + 후보 열차 고정 · 종착 되돌아감 방지 · 거리 트리거 + 적응형 버스트 (YJ: "지하 첫 승차 직후 신호 유실 시 선제적 btrainNo 기억 · 종착역 도착 직후 마커 1프레임 뒤로 튐 해결 · 지상 구간 연착 오차를 줄이는 스마트 API 호출 최적화(거리 트리거 · 적응형 버스트 · API 폭주 금지)") — 엔진 `route-v2-2026-10-30s336` 배포 필요(앱 코드 변경 없음 — 폰 안 자바 `RideStandbyJ` 는 앱 빌드에 들어감)
- **원칙**: 계산·판단은 전부 엔진 상태 기계(`ride-standby.js` + 폰 안 쌍둥이 `RideStandbyJ.java`). 앱은 위치를 보내고 엔진의 `ask` 를 `/board-live` 로 전달할 뿐이다. 서버 `/board-live` 는 바뀐 것이 없다.
- **① 승차 후보 열차 고정(`st.bl.cand = { tn?, ms, src }`) + 승강장 신호 끊김 승차 판정**: 승차 대기 중 받은 실시간 답이 가리킨 열차를 후보로 붙잡는다(`rsBlCand`). 후보가 도착할 즈음(도착 22초 전 ~ 도착 4분 뒤) 내가 승강장(역 둘레 60m, `w.pf` = 처음 닿은 시각)에 있었으면 다른 답(다음 차)이 후보를 덮지 못한다(예전엔 '진입'이 되면 서버가 다음 차로 넘겨 번호가 바뀌었다). 시각표 답은 실시간 후보를 덮지 않는다. `rsWait` 는 지하철 규칙('GPS 가 끊기면 출발')대로, 후보 도착 뒤 승강장 근처에서 마지막으로 잡힌 신호가 20초(시각표 후보 30초) 이상 끊겼고 마지막 위치가 역 300m 안이면 그 열차를 탄 것으로 판단해 다음 역 신호를 기다리지 않고 승차를 확정한다 → `mtBind` 가 후보 열차 번호를 바로 기억(`st.mt`). 승강장 증거(`w.pf`)가 없으면(걸어오는 중에 지나간 열차) 고정·판정하지 않는다.
- **② 종착 되돌아감 방지(`rsMonoPos`)**: 마커가 이미 종착(마지막 구간의 끝)에 닿은 뒤 도착 시각이 늦게 다시 계산돼 구간이 다시 생기면 끌어올릴 구간이 없어 마커가 0.3칸 뒤로 튀었다 → 종착에 그대로 세운다(`종착 도착 뒤 되돌아감 방지` 메모). 구간이 없는 걸음(종착에 서 있는 걸음)도 `st.mkFloor` 를 올려 둔다.
- **③ 거리 트리거 + 적응형 버스트(`rsRtWatch`)**: 시각 오차 150초(신호 복구 직후 60초) 규칙에 더해, GPS 위치와 로컬 시각표가 말하는 구간 비율의 거리 차(`rsTlErr.dm`)가 500m 이상이고 시각 오차도 75초 이상이면 호출한다(사유 `dist`). 첫 호출(징후)을 한 직후 2분 동안은 쿨타임을 20초로 줄여 최대 2번 더 확인한다(`st.rtc.bu = { n, until, last }`; 이미 맞춘 구간(fx)도 오차가 60초·300m(+30초) 이상 남았을 때만 다시 본다). 버스트는 횟수 소진 · 2분 경과 · 연이은 두 답이 15초 안으로 같을 때(`집중 확인 끝`) 끝나고 평소 쿨타임 1분 백오프로 돌아온다. 한 여정 한도(24)는 버스트 호출도 센다 — 최악의 경우도 징후 한 번당 3회 + 이후 분당 1회로 폭주하지 않는다.
- **상수**: `RS_RT_DEV_M=500`, `RS_RT_DEV_M_MIN_MS=75000`, `RS_BU_N=2`, `RS_BU_COOL_MS=20000`, `RS_BU_WIN_MS=120000`, `RS_BU_DEV_MS=60000`, `RS_BU_DEV_M=300`, `RS_BU_DEV_M_MIN_MS=30000`, `RS_BU_SAME_MS=15000`, `RS_WL_GAP_MS=20000`, `RS_WL_GAP_TBL_MS=30000`, `RS_WL_NEAR_M=300`, `RS_WL_AFTER_MS=40000`, `RS_WL_TBL_MS=150000`, `RS_WL_KEEP_MS=240000`, `RS_WL_PRE_MS=90000`, `RS_WL_PLAT_M=60` (자바는 `RT_*`/`BU_*`/`WL_*`).
- **시뮬레이션 전후(s335 → s336, `sim_multimodal`)**: D2(지상 4분 연착) 1호선 마커 오차 평균 351→148m · 최대 1281→421m(거리 트리거가 12:38:03 에 발동, 시간 규칙은 12:40:15); A/E 1호선 최대 1500→547m(승강장 신호 끊김 승차로 12:12:23 에 4017번 기억, 따라다니는 호출 없음); 종착 되돌아감 0회; API 총 호출 A 34→31 · E 35→32, 나머지 동일 또는 ±1.
- **시험**: `ride_standby` 103(+8: 후보 고정 · 시각표 답이 후보를 못 덮음 · 승강장 신호 끊김 승차 · 걸어오는 중 열차는 고정 안 함 · 거리 트리거 · 버스트 3회 한도 · 수렴 종료 · 종착 고정), `ride_local` — 이전 녹화본(897건)은 새 상태 키만 허용 오차로 두고, 새 녹화(새 파일 `test/sim/multimodal_sim.js` 가 시나리오 A·B·C·D·D2·D3·E 를 서버 JS 로 돌려 그때그때 뽑는 35건, v:336 — 큰 파일을 저장소에 두지 않는다)는 `-Dstrict=1` 로 모든 키를 비교 → 자바 = JS 전부 일치. 전체 시험(ride_* · route_* · next_train_* · arrive_reco · reco_text · shell_native · guard_workers · worker_undef) 통과.
- **알아둘 점 / 한계**: 실기기 미검증(시뮬레이션과 단위 시험까지). 시각표 구간(GPS 없음)에서 마커가 0.01칸(약 15m) 안팎으로 뒤로 가는 미세한 되돌림이 D2·D3 에 1회씩 남아 있다(종착과 무관 — 영점 반영 순간). 열차 번호 체계가 도중에 바뀌는 노선은 번호로 못 찾을 수 있다(s335 와 같음). 지하에서 승강장 GPS 가 처음부터 안 잡히면(승강장 증거 없음) 승차 판정은 예전처럼 다음 역 신호/출발 후 8분 시각표 규칙이다.
- **시뮬레이션 다시 돌리기**: `node test/sim/multimodal_sim.js [A|B|C|D|D2|D3|E]` — 시나리오별 API 호출 수 · 마커 오차(평균/95%/최대) · 되돌아감 요약. `--record <파일>` 은 `ride_local` 시험이 쓰는 대표 장면 녹화.

## s337 (2026-10-30) — 최종 안정화: 위치 없이도 대기·탑승 · 신호 끊김 승차 확대 · 실시간 교차 검증 · 환승 리셋 · 미세 되돌림 제거 (YJ: "완벽한 실기기 배포 전 비실시간선 시각표 매칭 · 실시간선 시간표 교차 검증 · 시각표 구간 미세 되돌림 · GPS 없는 수동 탑승/환승 추정 · 승강장 GPS 미수신 점검 · 실기기 체크리스트") — 엔진 `route-v2-2026-10-30s337` 배포 필요(폰 안 `RideStandbyJ` 는 앱 빌드에 들어감)
- **원칙**: 계산·판단은 엔진(`ride-standby.js` + 쌍둥이 `RideStandbyJ.java`). 앱은 위치를 보내고 `ask` 를 `/board-live` 로 전달할 뿐. 서버 `/board-live` 변경 없음(누른 순간 서버 첨부 `rsAttachPressLive` 에 교차 검증만 추가).
- **① 위치 없이 대기(`rsWaitInit`, `st.waitT0`)**: 위치를 한 번도 못 받아도 15초 뒤 승차 대기를 건다(예전엔 첫 위치까지 영원히 미뤄 대기·버튼이 안 먹었다). [탑승]은 대기가 아직 안 걸렸어도 받는다(`force`).
- **② 신호 끊김 승차 확대(`rsWait`, `w.lf` = 마지막 위치)**: 위치가 60초 넘게 없고(한 번도 못 받았거나 마지막 위치가 역 150m 안 — 승강장에 닿은 적이 있으면 300m) 기준 열차(실시간 후보 → 시각표 후보 → 계획 출발)가 떠난 뒤 실시간 후보 40초 · 시각표 90초가 지나면 그 열차를 탄 것으로 본다(통과 시각 = 기준 열차 시각). 예전엔 다음 역 신호 또는 출발 8분 뒤(`waitGraceSec`)까지 걸렸다. 역에서 먼 곳에서 끊기면 쓰지 않는다(걸어오는 중).
- **③ 위치 없이 묻기(`rsBlAsk`)**: 위치가 없거나 끊겨도(마지막 위치가 역 300m 안 · 출발 6분 안) 승강장에 있다고 보고 묻는다. 위치를 한 번도 못 받았으면 '지금 가장 가까운 차'가 아니라 계획한 차(계획 출발 90초 전부터)를 찾고 앞당기지 않는다. 후보 고정(`rsPlatAssume`)도 같은 가정. 시각표만 있는 호선(실시간 id 없음)은 60초 간격(실시간·버스 15초).
- **④ 실시간 교차 검증**: (a) 누른 순간 실시간(`rsAttachPressLive`)이 시각표 다음 차와 5분 넘게 어긋나면 버리고 시각표 시각 사용(`pressTT.liveRej`), (b) 중간 보정(`rsRtApply` → `rsRtCross`)은 로컬 시각표(없으면 탄 열차 타임라인)와 12분 넘게 다르거나, 좋은 위치→그 역 거리 400m 이상인데 답이 말하는 속도가 1~40m/s 밖이면 거절('실시간 보정 거절' 메모). 서버 방향·번호 규칙(`rsBlReconcile` 4분)은 그대로.
- **⑤ 번호 붙이기 예약(`st.mtq`)**: 탑승(자동·수동·환승)했는데 내 열차 번호를 못 붙였으면(실시간이 안 닿음) 45초 뒤 한 번 실시간 보정(`rsRtArm`)을 걸어 번호를 늦게 붙인다(5분 안, 실시간 노선 한정).
- **⑥ 환승 리셋(`rsLegReset`, `rsXCommit`)**: 환승 탑승 확정 때 앞 구간의 내 열차 기억 · 진행 중 보정 · GPS 탐색 · 연속 실패 장부 · 지연 이음 · 대기 후보를 지운다(마커 바닥 `mkFloor` · 통과 기록 · 시각표는 유지 → 마커 안 튐).
- **⑦ 미세 되돌림 제거(`rsMonoPos`)**: 구간 끝 가까이(98% 넘는 자리)에서 '자리 유지' 상한이 .98 이라 최대 2%(≈15m) 되돌아가던 것 → 98% 넘으면 출발은 두고 도착(t1)을 수 초 당겨 지금 자리 유지. D2·D3 되돌아감 1→0. 이전 녹화(`ride_corpus.jsonl`) 한 줄(#304)은 옛 동작이라 새 출력으로 갱신.
- **자바 쌍둥이 정정**: `RideStandbyJ.pickMs` 에 s192 '실시간 먼저' 규칙이 빠져 있었다(서버와 달랐다) → 맞춤, 수동 확정 메모도 동일.
- **상수**: `RS_WL_NOFIX_MS=15000`, `RS_WL_LOST_MS=60000`, `RS_WL_TBL_NOFIX_MS=90000`, `RS_BL_BLIND_MS=360000`, `RS_BL_PLAN_BACK_MS=90000`, `RS_BL_STEP_TBL_MS=60000`, `RS_MTQ_AFTER_MS=45000`, `RS_MTQ_WIN_MS=300000`, `RS_RT_XC_MS=720000`, `RS_RT_XC_MIN_M=400`, `RS_RT_XC_VMIN/VMAX=1/40`.
- **시뮬레이션 전후(s336 → s337, `node test/sim/multimodal_sim.js N1..N6`)**: N2(위치 전혀 없음 + 버튼) 1호선 마커 오차 평균 573→166m · 최대 868→478m; N3(위치 없음·버튼 없음) 573→217m · 868→522m(탑승 확정 12:11:50, 열차 4017 정확); N4(승강장 직전부터 끊김) 평균 514→197m · 최대 1918→447m(승차 확정 12:19→12:11:50); N5 환승 버튼은 2호선 번호(7788) 즉시 고정; N6 시각표에 없는 열차(95초 먼저)가 끼어도 4017 유지.
- **시험**: `ride_standby` 114(+11), `ride_local` 이전 녹화 897(갱신 1줄 포함) + 새 엄격 비교 57건 모두 같음, 나머지 묶음 모두 통과.
- **알아둘 점 / 한계**: 실기기 미검증 — 체크리스트는 별도 문서(실기기 필드 테스트 가이드). 위치 없이 묻는 질의는 출발 6분 안일 때만. 시각표에 없는 임시열차가 4분 이내에 끼는 경우는 여전히 실시간 번호(tn) 규칙이 1차 방어.

## s338 (2026-10-30) — 홈 장면(길동무 친구들 카드)을 3초 꾹 누르면 친구 8마리 전원이 시간대 인사 (YJ: "애니메이션을 꾹 3초 이상 누르고 있으면 모든 길동무 친구들이 나와서 시간대별 인사를 하게 해줘") — 워커 재배포 불필요(대본은 앱 assets/open.json · 서버가 하는 일 없음)
- **동작**: 홈의 장면 카드 위를 손가락 안 움직이고 3초(`SCENE_LP_MS=3000`) 누르고 있으면 진동(LONG_PRESS) + 오프닝 같은 전체 화면 장면이 뜬다 — 지금 시간대(07-09·09-11·11-13·13-17·17-20·20-23·23-07)의 하늘·해/달·땅(날씨도 입힘)에 **8마리 전원이 3줄(뒤 3 · 가운데 2 · 앞 3, 엇갈려)** 로 서서 한 마리씩 차례로 말풍선 인사를 한다(약 7.5초 + 0.7초 녹아듦). 누르거나 뒤로 가기로 바로 닫힌다. 누가 어느 자리에 서는지는 매번 무작위(`castAll(seed)`). 죽순이는 아침·점심에 먹고 뽀송은 아침에 하트·오후에 반짝(오프닝과 같은 전용 동작), 잠자는 시간엔 8마리 모두 잠든 모습 + zzz 로 "잘 자요" 인사.
- **구조(엔진이 정하고 앱은 그리기만)**: `engine/open.js` 에 전원 인사 판 `allScript()`(길이 8200ms · 첫 인사 900ms · 간격 700ms · 친구 키 0.82배 · 줄 간격 0.72 · 자리 8개 `{x, r(줄), t(나타남)}` · 인사 차례 `order`) 와 칸마다 `slot.all`(친구별 인사 글 `say` 7칸×8마리=56가지 · 자세 p · 콩콩 hop(5% 안쪽) · 효과 fx · 전용 동작 special). `node tools/engine/gen-open.js` → `assets/open.json` v4. **글·자리·차례·시간은 앱 코드에 없다**(시험이 인사 글 56가지가 앱 코드에 없음을 본다). 인사 차례는 같은 시각에 뜨는 말풍선이 2~3개를 넘지 않고 같은 줄에서 동시에 말하는 친구끼리는 멀리(≥0.3) 떨어지게 이어 놓았다(JVM 시험이 모든 칸에서 확인).
- **앱**: `OpenCore`(순수) — `canAll`(대본에 판·인사 글 8개·자리 8개 있나) · `forAll`(길이·사라짐만 전원 인사 것인 시간표) · `castAll(sc, slot, seed)`(8마리를 무작위 자리에 · 뒤 줄 → 앞 줄 순서로 돌려줌) · `Actor.row/scale/gap/say/sayAt`(오프닝은 기본값이라 그대로) · `at()` 가 `sayAt` 차례에 한 번 말풍선. `OpenView` 두 번째 생성자(`all=true`) — 띠를 `max(H×0.44, 285dp)`(≤H×0.62)로 키우고 친구를 대본 배율로 줄이고 줄마다 `row×gap×키` 만큼 위로, 땅은 맨 뒷줄 발 높이에서 시작, **말풍선은 모든 친구를 그린 뒤 맨 위에**(`later()`; 앞 줄 말이 뒤 줄 친구에 가리지 않게 — 오프닝도 같은 방식). `ScreenView.setSceneLongPress(Runnable)` — 장면 카드(`K_SCENE`) 위에서 누르면 3초 뒤 `sceneLpRun`: 손가락이 슬롭×2 넘게 움직였거나 떼면 취소 · 목록을 밀거나 쪽을 넘기는 중(mode≠3,4)이면 아님 · 캐릭터를 잡고 있었으면(mode 4) 놓고 · 놓을 때 '눌림'으로 안 침(`downT=0`, mode 0). `ShellActivity.showAllHello()` — 이미 오프닝/전원 인사가 떠 있으면 무시 · 대본에 전원 인사가 없으면 아무것도 안 함 · 실패해도 앱은 그대로.
- **시험**: `open_native` 12건(+4: 엔진 대본 · 앱 코드에 글 없음 · 연결/취소 조건 · 그리기) + `OpenJvmTest` ⑩(모든 칸 전원 가능 · 3/2/3줄 · 뒤→앞 순서 · 자기 차례에만 말함 · 동시 말풍선 2~3 · 같은 줄 동시 발화는 멀리 · seed 600개에서 배치 서로 다름/친구마다 8자리 모두 · 전용 동작 · 잠자기 칸 · 오프닝 친구는 기본값 그대로). 나머지 묶음(shell_native 103 · screen_native · scene_native · chars_native · widget_native · scene_engine · guard_workers) 통과.
- ⚠ **실기기 미확인**: ① android.jar 가 없는 이 환경에선 `OpenView/ScreenView/ShellActivity` 는 컴파일하지 못했다(CI 러너에서 컴파일) ② 3줄 배치·말풍선 겹침·이름표가 뒤 줄 친구에 가리는 정도는 화면에서 봐야 한다(앞 줄 머리 위로 뒤 줄 이름표가 놓이게 줄 간격을 잡았다) ③ 장면 카드 위에서 3초 누르는 동안 캐릭터가 집혀 들려도(0.38초 뒤) 손가락을 안 움직이면 놓고 전원 인사가 뜬다 — 움직이면 평소처럼 끌기. 전체 화면 장면이 너무 크면 `ALL_*` 만 줄이면 된다(앱 코드 수정 없음).
## s339 (2026-10-30) — 전원 인사: 갑자기 나타나지 않고 친구마다 자기 성격대로 화면 밖에서 들어와 줄 선 다음 인사 (YJ: "자연스럽게 화면 안으로 각자의 특성에 맞게 와서 시간대별로 인사해주면 돼") — 워커 재배포 불필요(앱 assets/open.json 만 바뀜 · 앱 다시 빌드)
- **흐름**: 0~약 2.6초 각자 들어온다(아무도 말 안 함) → 2.8초부터 700ms 간격으로 한 마리씩 시간대 인사(s338 그대로) → 10.1초(+0.7초 녹아듦). `ALL_DUR 10100 · ALL_T0 2800`.
- **친구별 등장(엔진 `ALL_ENTER`)**: 둘숑 왼쪽에서 신나게 달려옴(빠름·콩콩) · 뽀푸 왼쪽에서 우아한 종종걸음 · 챙챙 왼쪽에서 통통 튀며 · 베비히포 왼쪽에서 아장아장(느림) · 러블 오른쪽에서 어슬렁(콩콩 없음) · 쮸르 오른쪽에서 뒤뚱뒤뚱 · 독슐 오른쪽 위에서 날아와 포물선으로 사뿐히 내려앉음 · 두덩 제자리에서 땅 쏙 튀어나옴(반짝). 항목: `from`(시작 x · 화면 밖 · 없으면 자기 자리) `t0` `speed`(화면 폭/초) 또는 `dur` `hop` `hz` `arc`(포물선) `k/p/fx`. 걷는 동안엔 걷기 시트(걷는 프레임은 위젯과 같은 빠르기), 도착하면 칸의 자세(앉기/신남/잠)로 바뀐다. 잠자는 칸도 졸린 듯 걸어 들어와 눕고 잠든다.
- **앱(OpenCore)**: `All.enter`(Enter) 파싱 · `castAll` 이 친구마다 등장 구간을 맨 앞에 붙임(도착 시각 = |자리−from| ÷ speed — 자리는 앱이 무작위로 정하므로 앱이 센다) · 전용 동작(쮸르 먹기·뽀송 하트)은 도착한 뒤부터 · `Actor.arrive` · `Seg.arc` · `at()` 의 arc = 구간 동안 한 번 큰 포물선. 자리의 `t`(나타남)는 없어졌다. OpenView/ScreenView/ShellActivity 는 안 바뀜(이미 걷기·콩콩·방향 그리기를 한다).
- **시험**: 엔진(8마리 모두 등장 방식 · 가장 먼 자리여도 인사 0.2초 전에 도착 · 양쪽에서 입장 · 독슐 아크/두덩 제자리) + JVM ⑪(모든 칸 × 40 seed: 도착 후 자리 · 화면 밖에서 시작 · 한 방향으로만 · 가는 쪽을 봄 · 말은 도착 뒤 · 성격별 · 친구마다 빠르기 다름). 나머지 묶음 통과.
- ⚠ 실기기 미확인: 걷는 발 모양이 속도와 정확히 안 맞을 수 있음(프레임 빠르기는 고정) · 뒤 줄에 서는 친구가 앞 줄 뒤로 지나가는 모습 · 독슐이 화면 위로 날아갈 때 높이. 조정은 `ALL_ENTER`/`ALL_T0` 만(앱 코드 수정 없음).

## s340 (2026-10-30) — 인사 방식을 바꿈: 새 전체 화면 대신 '길동무 친구들' 카드가 배경 그대로 세로 2배로 슬라이드로 늘어나 인사 → 남을 친구만 남고 줄어든다 (YJ: "이 화면이 배경을 유지한 채 세로로 2배 확장되고 약 3초간 인사를 하고 다시 남을 친구들만 남고 들어가는 거야 … 새 화면이 나오는 인사 방식은 지워줘") — 워커 재배포 불필요(앱 assets/open.json v5 + 앱 다시 빌드)
- **s338/s339 의 전체 화면 인사(OpenView all 모드 · ALL_* · castAll · All.enter)는 모두 삭제**(위 두 절은 옛 기록 — 대체됨).
- **흐름(엔진 `engine/open.js` HELLO_T)**: 3초 꾹(ScreenView HELLO_LP_MS) → 0.65초 ease-in-out 로 카드가 2배 높이로 늘어남(아래 카드들이 같이 밀림) → 2.3초부터 380ms 간격 8마리 차례(HELLO_ORDER)로 시간대 인사(말풍선 0.9초) → 5.9초 손님 퇴장 → 6.15~6.8초 줄어듦. 한 번 더 누르면(탭) 바로 퇴장·축소.
- **누가 남나**: 평소 카드에 지금 나와 있던 친구(SceneCore.folks)는 자리로 걸어가 인사하고 끝나면 평소로 돌아가 남음. 나머지(손님)는 양쪽 가장자리에서 자기 걸음(둘숑은 땅에서 솟음)으로 들어오고 끝나면 걸어 나감.
- **구조**: `SceneHello`(순수 · Plan/ext/mix/seats/rank) · `SceneCore.startHello/helloManage/folks` · `SceneDriver.hcore`(늘어난 크기로 한 번만 layout 한 두 번째 장면, forceK 로 캐릭터 크기 고정 · 평소 장면과 mix 로 크로스페이드) · `ScreenView`(1.5초에 준비 → 3초 시작 · 높이 ext 를 foldDy 방식으로 그림) · `ShellActivity.helloPlan()` 이 open.json → `OpenCore.helloFor` 로 지금 칸의 대본만 넘김. 시간 · 자리 · 차례 · 인사 글은 전부 엔진(HELLO_*·HELLO_SAY) → `node tools/engine/gen-open.js`.
- **시험**: open_native 9(엔진 hello · 앱에 글/숫자 없음 · 옛 전체 화면 없음) · OpenJvmTest ⑩(모든 칸 대본 · 곡선 단조 · 자리 순열 · seed 배치) · SceneJvmTest 6b(손님 입장/인사/퇴장/원래 친구 잔류/일찍 끝내기, 일반·잠자는 칸).
- ⚠ 실기기 미확인(Android 클래스는 CI 컴파일만): 크로스페이드 이음새 · 뒤 줄 자리 겹침 · 3초 직전 준비 끊김 · 늘어난 높이에서 카드 배경 비율. 조정은 engine/open.js 의 HELLO_* 만 고치고 gen-open.

## s341 (2026-10-30) — 카드 확장 인사 다듬기: 테두리(틀)도 같이 늘어남 · 아래 칸이 부드럽게 내려갔다 올라옴 · 120프레임 (YJ: "태두리들도 같이 확장돼야지 / 슬라이딩되면서 하단 내용들도 자연스럽게 내려가고 다시 올라올 때도 부드럽게 / 120프레임처럼 굉장히 부드럽게") — 워커 재배포 불필요(앱 assets/open.json + 앱 다시 빌드)
- **틀**: 장면을 담은 K_PANEL(흰 틀 · 파란 왼쪽 테두리 · 그림자)이 장면과 같은 높이만큼 늘어난다(접힘 애니메이션과 같은 `bit.h += gh`) — 이전엔 장면만 늘어나고 틀은 그대로였다.
- **부드러움**: ① 카드 높이 · 아래 칸 이동 · 장면 바뀜(ext/mix)은 장면 계산 시계가 아닌 **실제 시계**(`helloNowMs`, nanoTime)로 — 장면이 프레임을 건너뛰어도 높이는 매 프레임 변함 ② 인사 동안 `SceneDriver` 가 60Hz 절약을 끄고(`hot`) 화면 주사율 그대로 계산 ③ `hiRate` 가 창 `preferredRefreshRate` 를 지원 최고값으로 올림(1.5초 준비 때부터 · 끝나면 0=시스템에 맡김) ④ 곡선을 smootherstep 으로(시작·끝 속도·가속 0) ⑤ 늘어남 0.9초 · 줄어듦 0.9초(엔진 HELLO_T: expand 900 · greet 2500 · leave 6100 · collapse 6300 · end 7200) ⑥ 내려가는 칸이 가장자리에서 빠지지 않게 그릴 범위를 늘어난 높이만큼 넓힘.
- ⚠ 실기기 미확인: 주사율이 실제 120Hz 로 오르는지는 기기(적응형 주사율 정책)마다 다를 수 있음 · 장면 두 개(평소 + 늘어난)를 동시에 그리는 동안의 프레임 시간.

## s342 (2026-10-30) — 카드 확장 인사를 '같은 장면 하나'로 다시 만듦: 배경 · 친구가 끊김 없이 이어짐 + 1초 진동 (YJ 영상: "확장 및 축소에서 배경이 유지가 안 되는 게 부자연스러워 / 축소 시 길동무 친구들이 사라지는 게 부자연스러워 / 배경에 손을 올리면 1초 지나고 짧게 진동") — 워커 재배포 불필요(앱 코드만 · open.json 은 그대로) · 앱 다시 빌드
- **원인**: s340/s341 은 늘어난 카드용으로 **두 번째 장면(hcore, 2배 높이)** 을 따로 만들어 평소 장면과 크로스페이드했다. 높이가 2배면 장면 구도(`SceneArt.geom` 의 hy · nearTop 이 H 비례, H>230 이면 "tall")가 달라 하늘 · 도시 · 길이 다른 그림이 되고, 줄어들 땐 늘어난 장면의 친구가 평소 장면의 다른 위치 친구로 바뀌며 사라졌다.
- **새 구조**: 평소 장면(SceneCore 하나) 그대로. 카드가 늘어난 만큼 `stretch`(디자인 좌표)만 더해 **길(nearTop) 위는 1:1 · 그 아래 인도만 세로로 늘려**(`drawGnd`) 그리고, 친구 발 자리 `zy(z)` 는 `g.floor + stretch` 로 같이 내려간다(줄어들 땐 올라옴). 두 번째 장면 · 크로스페이드(mix) · forceK · helloPrepare · drawHello 는 모두 삭제. 차 · 버스 · 날씨 · 지금 나와 있던 친구(가까운 빈 자리로 걸어감)는 끊김 없이 이어지고, 손님은 가장자리에서 걸어 들어왔다가 걸어 나간다(줄어드는 동안에도 계속 걸어 나감 → 사라지지 않음).
- **ScreenView**: 카드 높이(hExt)는 그대로 실제 시계로 · 장면에는 `scene.helloStretch(gh)` 한 줄만 건넨다(그림은 장면 안). 틀(K_PANEL)과 아래 칸 이동은 s341 그대로.
- **진동**: 배경(장면 카드)에 손을 올린 채 1초가 되면 25ms 한 번(`tickBuzz`, Vibrator 직접 — 시스템 '터치 진동' 설정과 무관)·이때 주사율도 올려 둔다. 3초에 시작할 때 LONG_PRESS 진동은 그대로. 손가락이 움직이면(스크롤) 둘 다 취소.
- **시험**: SceneJvmTest 6a(늘어나도 길 위쪽 픽셀이 평소와 같다 · 늘어난 아래가 빈틈 없이 채워진다 · 발 자리 이동) · 6b(시작 순간 원래 친구 · 차 그대로, 8마리 서로 다른 자리, 손님만 퇴장) · `helloframes` 모드로 프레임 확인 · open_native(둘째 장면 없음 · 1초 진동).
- ⚠ 실기기 미확인(Android 클래스는 CI 컴파일만). 인도를 세로로 늘리므로 바닥 타일 격자가 길어 보인다(의도). 늘어난 아래 영역에는 햇살 줄무늬 · 비/눈 효과가 안 덮인다(위쪽 평소 영역에만).
## s343 (2026-10-30) — 경로(탭 · 장거리 편)를 넘길 때 브리핑이 같이 안 넘어가던 것 (YJ: "경로 넘길때 브리핑이 같이 안넘어가는 오류") — 앱만 바뀜(엔진 · 워커 변경 없음) · 앱 다시 빌드
- **해석**: 결과 카드를 밀거나(최단시간 · 최소환승 · 지하철 · 버스) 장거리에서 다른 편을 골라 경로가 바뀔 때, 경로(타임라인)는 바뀌는데 아래 `길동무 브리핑` 이 비거나 앞 경로의 글로 남았다. ⚠ 스크린샷에는 경로가 없어 이 해석은 코드로 추정 — 다른 상황이면 알려 주세요.
- **원인 ①(탭)**: 탭마다 미리 받아 둔 브리핑의 열쇠(`tabKey`)에 대화 수 · 마지막 대화 · 다음 갱신 시각이 들어 있어, 대화가 한 줄만 와도 열쇠가 어긋나 미리 받은 것을 못 찾았다. 못 찾으면 0.5초만 기다리다 브리핑 없이 결과부터 올리고 나중에 끼워 넣었다(레이아웃이 튐).
- **원인 ②(장거리 편)**: 브리핑이 '어느 경로의 것인지' 이름표(`hcSig`)가 경로 번호 + 탭뿐이라, 같은 경로에서 다른 편을 고르면 이름표가 그대로 → 앞 편의 브리핑을 "최신"으로 먼저 그렸다(미리 받아 둔 화면이 없을 때).
- **수정(ShellActivity)**: `hcSigOf(탭)` 이름표에 고른 편(`ld2Raw` 해시)을 넣었다 · `hcLast`(이름표 → 가장 최근 브리핑)를 두어 정확한 열쇠가 없어도 **같은 경로·같은 탭의 최근 브리핑을 먼저** 보이고 뒤에서 갱신(SWR) · 그것도 없으면(처음 넘길 때) 같은 경로에서는 1.5초까지 브리핑을 기다려 **결과와 같이** 그린다(첫 탐색은 s330 그대로 0.5초). 탭 미리받기(`warmTabs`) · 편 미리받기(`ldPick`) · 본 요청 모두 `hcLast` 에 기록.
- 시험: shell_native(s343 소스 점검 · s317/s330 점검 갱신). ⚠ 실기기 미확인.

## s344 (2026-10-30) — 카드 확장 인사: 바닥을 늘이지 않고 같은 무늬로 더 길게 이어 그림 (YJ: "인도가 늘어나는 부위가 어색 · 구조물도 어색 · 바닥 줄이 같은 각도로 내려와야지 · 횡단보도 수정") — 앱만 바뀜(엔진 · 워커 변경 없음) · 앱 다시 빌드
- **원인**: s342 는 바닥 그림(비트맵)을 세로로 늘렸다 → 손수레 · 가로등 같은 바닥 위 구조물이 길쭉해지고, 바닥 줄이 휘고 꺾였다(시장은 바닥이 nearTop 보다 위에서 시작해 그 줄에서 꺾임).
- **수정**: 바닥 레이어를 처음부터 `H + g.ext`(= 카드가 가장 길게 늘어난 높이)까지 그려 두고(`SceneArt.Geom.ext`, 거리 · 공원 · 강변 · 학교 앞 · 시장 · 바닷가 · 산길 모두), 늘어나면 `drawGnd` 가 그 위쪽 부분을 **1:1 로 더 보여 줄 뿐** 그림을 늘이지 않는다. 바닥 줄은 같은 식 · 같은 기울기로 아래까지 이어진다(가로줄은 같은 간격 식으로 계속, 부챗살 세로줄은 같은 기울기로 끝까지, 공원 · 산길의 길은 같은 기울기로 넓어짐). **타일 가로줄(세로 간격)은 평소 카드 안은 그대로 · 늘어난 아래쪽은 마지막 간격과 같은 간격으로 이어진다**(`SceneArt.gridRows`; 거리 · 강변 · 시장 · 바닷가, YJ: "타일의 세로 간격도 같아야지"). 구조물(손수레 · 가로등 · 벤치 · 표지판)은 원래 자리 그대로. 친구 발 자리(`zy`)는 다시 단순 선형(`g.floor + stretch`).
- **횡단보도**(학교 앞): 줄 6개를 부챗살처럼 같은 비율(폭 : 간격)로 벌어지게 다시 그림 — 평소 카드 아래(H-3)까지만 그리고 **카드가 늘어난 아래쪽은 일반 바닥**(YJ: "저 선까지 자르고 아래는 일반 바닥으로"). 평소 화면에서도 줄이 또렷해짐(아래 폭 ×1.5).
- 한계: 비 · 눈 웅덩이/눈 무늬 · 햇살 줄무늬(SceneFx) 같은 장식은 평소 영역 기준이라 늘어난 아래쪽에는 적다(바닥 줄 · 색은 이어짐). 바닥 레이어 메모리가 약 2배(약 3MB). ⚠ 실기기 미확인(JVM 렌더 확인: 시장 · 거리 · 공원 · 강변 · 학교 · 바닷가 · 산길).
- 시험: open_native(바닥 레이어 g.ext · 늘이기 코드 없음 · 모든 장소), SceneJvmTest 6a(길 위쪽 같은 그림 · 늘어난 아래 채워짐 · 발 자리).

## s346 (2026-10-30) — 출퇴근 브리핑 설정: 시각 창이 바로 뜸 · 역 입력 중 화면이 안 움직임 · 후보가 키보드에 안 가림 (YJ 영상: "시간 설정이 늦게 나와서 불편 · 역설정시 화면이 마음대로 움직이고 역추천이 잘 안 나와") — 앱만 바뀜(엔진 · 워커 변경 없음) · 앱 다시 빌드
- **원인 ①(시각 창)**: 시각 칸을 누르면 높이 200dp 의 빈 상자가 먼저 뜨고 엔진 화면(미리 받은 것이 없으면 네트워크)이 온 뒤에야 글이 차며 높이가 커졌다. 미리 받기(`cmPrefetchTp`)는 **2분에 한 번**만 돌았고, 화면 주소에 시각 · 요일 · 장소가 들어 있어 무엇이든 바꾸면 주소가 달라져 그 뒤 첫 탭은 늘 미리 받은 것이 없었다.
- **수정 ①**: 미리 받기를 2분 제한 없이 설정 화면이 그려질 때마다(이미 있거나 받는 중인 주소는 건너뜀 · `tpFly`) 돌리고 받자마자 읽어 둔다 · 미리 받은 화면은 **창을 열기 전에** 올려 열리는 순간 글이 있다(`tpPresented`) · 창 높이는 지난번 높이(`tpPopH`, 처음엔 390dp)로 처음부터 열려 열린 뒤 커지지 않는다.
- **원인 ②(역 입력)**: 앱 창이 키보드에 `adjustPan`(창을 통째로 밀어 올림)이라, 아래쪽 칸(퇴근 출발 · 도착)을 고치면 후보 줄이 입력칸 **아래 키보드 뒤**에 그려져 안 보였다(= 후보가 안 나온다). 그리고 후보 줄이 바뀔 때마다 화면이 '고유 id 가 있는 첫 줄'(= 후보 줄)을 따라 위치를 옮겨(`setScreen` 키 기준 위치 맞춤) 화면이 제멋대로 움직였다. 칸이 화면 밖으로 밀리면 키보드가 저절로 내려가기도 했다(`syncEditor`).
- **수정 ②(ShellActivity)**: 설정 화면에서 글자 칸에 포커스가 오면 `settingsKb` 가 창을 `adjustResize` 로 바꾸고 위 문구줄(hdr) · 아래 탭을 접는다(키보드 위 남은 높이를 화면이 쓴다). 칸을 떠나면 0.3초 뒤(칸→칸 옮김 중 깜빡임 방지) 되돌리고, 탭을 바꾸면 곧바로 되돌린다.
- **수정 ②(ScreenView)**: `ensureEditVisible` 이 입력줄 바로 아래 후보 줄(`sugBottom`)까지 보이게 스크롤(입력칸은 위로 밀려 나가지 않음) · 글자를 치는 중엔 `setScreen` 의 키 기준 위치 맞춤을 건너뜀 · 키보드로 크기가 바뀌어 칸이 밀렸을 땐(손가락이 안 닿고 2.5초 넘게 안 민 때) 키보드를 내리지 않고 칸을 다시 보이게(손으로 민 때는 예전처럼 끝냄).
- 시험: shell_native(s346 소스 점검 · s158 점검 갱신). ⚠ 실기기 미확인(Android 클래스는 CI 컴파일만): 키보드 · 창 크기 전환 순간의 깜빡임, 접은 hdr/탭이 되돌아올 때 화면 점프. 후보 줄 수(지하철 12 + 버스 5)는 엔진(`SETTINGS_PICK_MAX`) 값 그대로 — 더 줄이려면 engine/settings.js 변경 + 워커 붙여넣기 필요.

## s347 (2026-10-30) — 역 입력 중 화면 끊김 개선: 후보 줄이 늘고 줄 때 아래 칸이 미끄러짐 · 스크롤도 부드럽게 · 키보드 오르내릴 때 다시 배치 안 함 (YJ 영상: "역 입력시 화면이 부드럽지 않고 끊기고 있어") — 앱만 바뀜(엔진 · 워커 변경 없음) · 앱 다시 빌드
- **원인(영상 분석)**: ① 한글 조합(ㅇ → 의 → 원 → 원이 …)마다 엔진 답이 달라 후보 줄이 10줄 ↔ 1줄 안내 ↔ 없음으로 바뀌고, 그때마다 아래 칸 전체가 **한 프레임에 100dp 넘게 순간이동**했다 ② 후보가 길어져 스크롤해야 할 때도 순간 점프 ③ s346 의 위 문구줄 · 아래 탭 접기/펴기가 키보드 내려가는 중에 한꺼번에 튀었다 ④ 키보드 애니메이션 동안 창 높이가 매 프레임 바뀌어 설정 화면 전체를 매번 다시 배치했다.
- **수정(ScreenView)**: `setScreen` 이 글자 치는 중(`editKey != null`)이면 새로 배치하기 전 칸마다 보이는 자리를 적어 두고(`shSnap`), 배치 뒤 같은 칸(종류 · 열쇠 · 행동 · 글로 짝지음, 틀(K_PANEL)은 순서로)의 옛 자리와 차이를 `Item.shy`(위치) · `shh`(틀 높이)에 넣어 240ms 동안 3차 감속으로 미끄러뜨린다(`shApply` · 그리기 루프의 `sdy`/`gh`; 접기 애니메이션과 합쳐짐 · 도중에 또 바뀌면 지금 보이는 자리에서 이어서). 후보 때문에 스크롤해야 할 때는 `smoothScrollTo`(칸을 막 누른 700ms 안엔 바로), 그동안 글자 칸 위의 진짜 입력칸도 따라온다. 설정 화면은 폭이 그대로고 높이만 바뀌면(키보드 오르내림) 전체 배치를 건너뛰고 스크롤 보정만 한다.
- **수정(ShellActivity)**: 위 문구줄 · 아래 탭을 더는 접지 않는다(창 줄이기 `adjustResize` 는 그대로) · `cmReload` 가 새 화면을 올리기 전 `springChanges(400)` 로 새로 생긴 후보 줄이 스프링으로 나타나게 한다.
- 시험: shell_native(s347 소스 점검 · s346 점검 갱신 · s278 점검 범위 확대) · screen_native(ScreenCore 컴파일). ⚠ 실기기 미확인(Android 클래스는 CI 컴파일만): 미끄러지는 느낌 · 새 줄이 나타나는 모양 · 후보 줄이 없다가 생길 때 틀이 늘어나는 모습. 한글 조합 중 엔진 답이 오가는 것(10줄 ↔ 안내 한 줄) 자체는 그대로 — 거슬리면 엔진에서 조합 중(1글자) 후보를 고정하는 쪽을 검토.

## s348 (2026-10-30) — 열차를 탄 뒤(역에서 멀어진 뒤) 누른 [탑승]이 적용되도록 (YJ: "37분에 역에 도착해 40분 열차를 타고 승차를 눌렀는데 마지막에 적용이 안 되는 것 같아")
- **원인**: 엔진 `engine/ride-standby.js` 의 탑승 버튼 보정이 '타기 전에 역에서 누르는 것'만 가정했다. ① `rsPressVerify` — 누른 순간 승차역에서 800m 밖이면 버튼을 거두고 8초짜리 안내만 띄웠다(타고 가며 누르면 그대로 취소) ② 방금(1분 안) 떠난 차만 인정했고 그것도 600m 밖이면 버려 '다음 차(17:46)'로 잡았다.
- **수정(엔진)**: `rsRodeEv(st, trail, i, now)` — GPS 궤적이 '승차역 250m 안에 있었고(15초 넘게) 그 뒤 400m 넘게 멀어졌다'를 보이면 이미 탄 것으로 본다. `rsAttachPressTT` 는 이때 시각표(`boardTable`)를 거슬러 올라가며(최대 12분) '사용자가 역에 닿은 뒤(1분 전부터) 마지막으로 떠난 차'를 `pressTT.late` · `rode:true` 로 붙이고, `rsActs` 의 600m 규칙과 `rsPressVerify` 의 800m 거둠은 `rode` 일 땐 적용하지 않는다(승차 통과 시각 = 그 차 출발 :30). 역에 온 적이 없는 채 멀리서 누른 것은 예전처럼 거둔다.
- 워커: `tools/engine/sync-module.js engine/ride-standby.js --version route-v2-2026-10-30s348` 로 맞춤 → ⚠ **Cloudflare 에 route-v2-worker.ascii.js 다시 붙여넣어야 반영**(앱 쪽 변경 없음).
- 시험: ride_standby(s348 2건: 2km 밖에서 눌러도 12:50 차로 확정·안내 없음 / 역에 온 적 없으면 거둠 · 역 닿기 전 출발한 차는 제외). ⚠ 실기기 미확인. 같은 때 동막에서 마커가 튄 것은 GPS 가 지하에서 끊겼다 돌아올 때 자동 승차 감지(`rsWait`)가 늦게 걸려 대기 상태의 마커가 한 번에 앞 역으로 가는 것으로 보인다 — 이번 수정은 '눌렀을 때' 바로 그 열차로 맞춰 주는 쪽이고, 감지 지연 자체(끊김 뒤 복귀 시)는 이어서 점검 필요.

## s349 (2026-10-30) — 도착 확정 실패 3회 → 가장 가까운 역 GPS 탐색 루프 · 마커 위치 일원화 · 문 열림 GPS 가 말하는 역으로 앞선 마커 내림 · 자바 쌍둥이 이식 (YJ: "신연수 도착했는데 마커가 원인재로 갔다가 선학 이동중 · 오버레이와 앱 마커가 달라 · 모든 계산은 엔진이, 앱은 그림만")
- **엔진 `engine/ride-standby.js`**
  - `rsSearch`: 연속 실패 `RS_SRCH_MISS`(3)회부터 5분 창으로 탐색을 켠다. 마지막 실패 역 한 곳이 아니라 '마지막 GPS 확정 역(gMax) 뒤의 모든 지하철 역' 중 신호(정확도 400m 이하)가 350m 안에서 가장 가까운 역을 문 열림(도착)으로 적는다. 확정하면 끝, 5분 못 잡아도 실패가 이어지면 다시 켠다(루프). 실패가 3회 밑으로 내려가면 탐색을 쉰다. 신호가 끊기면 출발은 기존 s322 정차 규칙이 맡는다.
  - 마커 위치 일원화: `showIdx`(= 마커 `pos.from`) 하나를 오버레이 현재 칸 · 알약 · 다음 역 문구 · `view.curIdx` · 반환 `curIdx` 에 쓴다. 시각표 위치(`pos.ttFrom`)는 하차·환승 알림 판정에만 쓴다.
  - 되돌아감 방지 예외 `rsMkRelease`(rsMonoPos 안): ① 마커가 닿은 역에 '아직 안 옴' 증거(45초)가 있고 가드가 실제로 마커를 붙잡는 중 ② 최근 90초 안에 GPS 로 확정한 지하철 역 p 가 마커보다 뒤인데 8초 안의 좋은 위치(정확도 80m 이하)가 p 문 열림 반경(250m) 안 — 열차는 아직 p 에 서 있으니 마커를 p 로 내리고 정차 시계를 지금부터 다시 시작한다. 같은 역은 한 번만(`st.rel2`), p 에서 GPS 확정 뒤 출발이 굳었으면(`dw.e`/`dw.go` ≥ 확정 시각) 풀지 않는다. 버스는 대상 아님. 그 밖의 모든 되돌아감 방지(mk · mkFloor · 12% · s294)는 그대로다.
  - ⚠ 중간에 만들었다 고친 결함: 처음 해제 규칙은 매 걸음 정차 기록(`st.dw`)을 지워 출발이 막히고 도착으로 건너뛰었다(ride_dwell 3건 실패로 발견) → 위 조건(역마다 한 번 · 8초 · 80m · 출발 굳음 제외)으로 좁혔다.
  - s348(탑승 버튼 rode) 포함해 자바 쌍둥이에 이식.
- **자바 `native/shell/RideStandbyJ.java`**: s348 `rodeEv` · 탑승 조건, s349 `search()` · `mkRelease(held)` · `showIdx` · `overlay(..., showIdx)` 이식. `ride_local.test.js` 가 말뭉치(`ride_corpus.jsonl`)의 standby 줄은 입력만 쓰고 기대 답을 지금 서버 엔진으로 다시 계산해 자바와 비교한다(엔진을 고칠 때마다 7MB 녹화본을 다시 올리지 않아도 됨 · eta/track 줄은 녹화 그대로 · `ALL OK 897`). 시뮬 녹화(`multimodal_sim.js --record`)는 '해제' · 'GPS 탐색:' 장면도 고르게 했다(61건 같음).
- 워커: `route-v2-2026-10-30s349` → ⚠ **Cloudflare 에 `engine/route-v2-worker.ascii.js` 를 다시 붙여 넣어야 한다**(탑승 버튼 시각표 조회에 쓰임).
- 시뮬(N7 인천1호선: 열차가 역마다 75초씩 시각표보다 늦음 · GPS 는 정차 중에만): 마커 오차 평균 480m → 240m (95% 797 → 571). 대신 이 장면에서 마커가 문 열림 역으로 내려오는 되돌아감이 1 → 6회(역마다 한 번 · 의도된 보정). 다른 장면은 되돌아감 0~3회(A 1 · C 2 · D 1 · D2 1 · D3 3 · N6 1, 이전엔 0) — 문 열림 GPS 가 분명할 때만이다. 완전 차단이 필요하면 `rsMkRelease` ② 를 끄면 된다(① 만 남기기).
- 시험: ride_standby 117 · ride_dwell 10(s322/s323 정차→출발 유지) · ride_local(자바 말뭉치 ALL OK) · 전체 test/*.test.js 통과.
- ⚠ 확인 못 한 것: ① 17:43 에 마커가 20분 앞섰던 근본 원인(기기의 `st.eta.passes` 가 필요) ② 오버레이 "문학경기장 18:30 도착" vs 앱 카드 "신연수 18:39" 도착 시각 차 — 앱 카드/워커 `rhead.js` 가 자체 캡·정차 그림 논리를 아직 쓴다 ③ 실기기 미확인(Android 클래스는 CI 컴파일만).

## s350 (2026-10-30) — 하차 전 추천을 눌렀더니 카카오맵 검색창에 안내 문구가 들어가던 것 → 추천하는 식당·카페를 지도에서 보여줌 (YJ 영상: 검색창에 "🚇 하차 6분 전 · 아라 🍽️", 결과 없음)
- **원인**: 도착지 주변 가게 목록을 못 받으면(`reco-text.js rtxAd` 가 가게를 못 고름 → `ad: null`) 앱이 글만 있는 추천(`RideCore.textAd`, 제목이 `ad.a`)으로 바꿨고, `RecoGo.open` 이 `ad.a`(=안내 문구 제목)를 카카오맵 검색어로 썼다. 가게를 골랐을 때도 `ad.a`("가게 · 메뉴")를 통째로 검색어로 써 이름이 어긋날 수 있었다.
- **엔진 `engine/reco-text.js`**: 가게를 못 골라도 추천 줄(`ad`)을 항상 만든다 — 점심·저녁·야식 `"<도착지> <메뉴> 맛집"` · 아침 `"<도착지> 카페"` · `go:'맛집 보기'/'카페 보기'` · `q`(지도에서 찾을 말: `"<메뉴> 맛집"`/`"카페"`, 도착지 좌표 근처로 열림) · `pn:''`. 가게를 골랐으면 `q = 가게 이름`(`pn` 과 같음). 안내 문구(제목)는 검색어로 쓰지 않는다.
- **앱(그림만)**: `RideCore.RecoAd` 에 `q` · `pn` 을 받고, `RideCore.recoQuery(ad)`(순수 계산 — 시험함)가 검색어를 고른다(q → pn → 이름줄의 ' · ' 앞). `RecoGo.open` 은 이 값만 카카오맵(`kakaomap://search?q=…&p=도착지좌표`, 없으면 웹)으로 연다. 글만 있는 추천(n)·찾을 말이 없으면 안내 문구로 검색하지 않고 앱을 연다.
- 워커: `route-v2-2026-10-30s350`(reco-text 내장본 갱신) → ⚠ **Cloudflare 에 `engine/route-v2-worker.ascii.js` 를 다시 붙여 넣어야 반영**(그 전엔 예전 글만 추천 → 앱은 안내 문구로 검색하지 않고 앱만 연다). 탑승 전에 받아 둔 예전 추천 글은 다음에 새로 받을 때 바뀐다.
- 시험: reco_text(가게 목록 없을 때 ad · q · 카페/맛집 · 가게 고른 경우 q=이름 · 기존 `ad===null` 기대는 새 규칙으로 갱신) · ShellJvmTest(recoAd q/pn 읽기 · recoQuery) · 전체 test/*.test.js 통과. ⚠ 실기기 미확인(RecoGo 는 Android 클래스라 CI 컴파일만). 근본적으로 '왜 아라 주변 가게 목록이 비었나'(맛집 서버 데이터 · loc 전달)는 확인하지 못했다 — 목록이 오면 구체적인 가게 이름으로 열린다.

## s351 (2026-10-30) — 카페·맛집은 무조건 그 가게로 연동 (YJ: "카페나 맛집은 무조건 연동해서 해당 카페나 맛집이 연동되게 해야 해")
- 확인: 맛집 서버(`gildongmu-food`)는 아라역 주변(800m)에 가게 200곳을 정상으로 준다 — 목록이 오면 엔진은 항상 구체적인 가게(`ad.pn`/`ad.q`)를 고른다(시험: 점심·저녁·아침 모두 가게 이름으로 연동). s350 영상처럼 글만 나간 건 그 요청에서 목록이 안 왔다는 뜻(워커→맛집 서버 1.8초 제한 · 빈 응답이 의심, 실제 원인은 기기 로그가 필요).
- **엔진 `engine/reco-text.js`**: ① `rtxLoadFood` — 반경 800m 3초, 못 받거나 비면 반경 1500m 로 2초 한 번 더(총 5초 이내: 앱 응답 대기 9초 안). ② `rtxPickPlace` — 반경 안에 없으면 받아 온 목록 중 가장 가까운 5곳에서 고른다(한적한 역도 가게 연동). 그래도 목록이 없을 때만 s350 의 '<메뉴> 맛집 / 카페' 지도 검색으로 간다.
- 앱 변경 없음(s350 `recoQuery` 가 q → 가게 이름을 카카오맵 + 도착지 좌표로 연다).
- 워커: `route-v2-2026-10-30s351` → ⚠ Cloudflare 에 `engine/route-v2-worker.ascii.js` 다시 붙여 넣어야 반영. 시험: reco_text(반경 밖 카페·식당도 가게 이름으로 연동). ⚠ 실기기 미확인.

## s352 (2026-10-30) — 추천도 맛집 탭과 같은 자료(맛집 서버 + 공공데이터)로, 전국 어디서나 그 가게로 연동 (YJ: "맛집탭에 나온다면 거기서 채택 — 아라역뿐 아니라 전국")
- 원인 추정: 추천은 맛집 서버(`/food`)만 봤고, 맛집 탭은 서버(r=1500·400곳) + 공공데이터(`/food-pub`, 소상공인 등록 음식점)를 합쳐 쓴다 → 서버가 비는 지역에서 탭에는 나와도 추천은 글만 나갈 수 있었다.
- **엔진 `engine/reco-text.js`**: ① `handleRecoText(request, env, ctx)` — Worker 가 env·ctx 를 넘기고(`handleFetch` 길 `/reco-text` 수정), `rtxLoadPub` 가 같은 Worker 의 `handleFoodPub` 를 직접 불러(자기 주소로 다시 요청하지 않는다) 공공데이터 행(`bizesNm·indsMclsNm·indsSclsNm·rdnmAdr·lat·lon`)을 `{n,c,a,d}` 로 바꾼다(거리 d 는 엔진이 계산, 4초 제한). ② `rtxLoadFood` — 맛집 서버(r=1500·limit=400, 비면 r=3000)와 공공데이터를 동시에 받아 `rtxMergeFood`(이름+주소 앞 8자 기준 중복 제거)로 합친다. 10분 메모리 캐시. ③ s351 의 `rtxPickPlace`(반경 안이 없으면 가장 가까운 5곳)와 s350 의 검색 줄(목록이 아예 없을 때만)은 그대로 마지막 수단.
- 앱 변경 없음. 시험: reco_text(공공데이터 행 변환 · 합치기 중복 · 서버 빈 목록이어도 공공데이터로 가게 선택 · 공공데이터 실패 시 서버 목록) + 전체 67개 통과.
- 워커 `route-v2-2026-10-30s352` → ⚠ Cloudflare 에 `engine/route-v2-worker.ascii.js` 다시 붙여 넣어야 반영(ROWS_KV 바인딩이 있는 같은 Worker 라 공공데이터 사용 가능). ⚠ 실기기 미확인.

## s353 (2026-10-30) — 지방(부산·대구·광주·대전) 노선도에 역이 안 나오던 것 (YJ: "지방노선도가 안 나와. 원래 있었는데 사라졌어")
- 증상: 노선도 > 지하철 > 부산/대구/광주/대전 에서 호선 알약("부산1호선 (40개 역)")만 있고 그 아래 역 이름 칩이 빈칸. 원인: 엔진(`engine/map.js` `mapRegionBody`)은 호선마다 `chips` 줄(역 목록)을 본문에 보내는데, 앱 `ScreenCore.stack()` 은 `chips` 를 머리(head)에서만 그리고 본문에서는 아무것도 안 그렸다(높이만 차지 → 빈칸). s139 에서 역 시트의 호선 알약만 `lpills` 로 바꿔 고쳤고 지방 목록은 남아 있었다.
- **앱 `ScreenCore.stack()`**: 본문 `chips` 노드를 그린다 — 머리 칩과 같은 칩(K_CHIP, 눌림 `act`·꺼진 칩 모양 `offf/offb/offt`·켜진 색), 폭이 차면 다음 줄로 흘려 쓴다(칩이 칸보다 길면 칸 폭까지). 눌림은 기존 본문 눌림 길 그대로(`mr.N` → `MapCore` 가 역 시트).
- **엔진 `mapRegionBody`**: 역 칩 꺼진 모양을 엔진이 정한다(`offf:'card2', offb:'border', offt:'text'`). 워커 `route-v2-2026-10-30s353` → ⚠ Cloudflare 재붙여넣기.
- 시험: ScreenJvmTest(본문 chips 12개 · 줄바꿈 · 눌림 · 꺼진 모양) 560개, map_engine(호선 알약 수 = 역 칩 줄 수 · `mr.N`) 233개. ⚠ 실기기 미확인.

## s354 (2026-10-30) — 길동무 친구를 떨어뜨릴 때 연출 6가지 새로 (YJ: "떨어트릴때 모션 변경 — 쮸르·베비히포는 유지")
- **엔진 변경 없음**(앱 쪽 그림 연출만) → 워커 재배포·Cloudflare 붙여넣기 없음. 어떤 연출인지는 그대로 엔진 `traits[id].land`(`SCENE_LAND`: dolsom cotton · ppopu pose · dudung dig · lovel flip · sul fly · chaeng puddle · juksun tumble · bbosong hose) 값이 정하고, 앱은 그 이름대로 그린다. 쮸르(tumble)·베비히포(hose)는 손대지 않음.
- **둘숑 cotton**: 떨어지는 동안 몸이 3배로 풍선처럼 부풀며 천천히 내려오고(`fallStep` gg 110·`feetScale` = 발 기준 확대), 땅에 닿는 순간 몸이 하트 모양으로 바뀌며(`a.heart` 0→1, 원래 그림 옅어짐) 큰 하트가 뿅(`bigheart` gfx)·작은 하트 입자 → 풍선 몸으로 돌아온다(`L_cotton` 3.0초).
- **뽀푸 pose**: 두 발로 꼿꼿이 떨어져 착지 → 화면이 흔들리고(`SceneCore.shake`) 땅이 갈라지며(`crack` gfx) 먼지·물결, 주변 친구는 `shock`(펄쩍·덜덜 "깜짝이야!") → 뽀푸 "히힛~" + 선글라스 + 반짝(`L_pose` 4.6초).
- **두덩 dig**: 떨어지자마자 땅 파고 들어감(구멍) → 땅속 이동(안 보임, 두둑이 움직임) → 다른 자리 새 구멍을 뚫고 높이 점프(회전·칸 1/7) → 착지(흔들림) → 인사(칸 9). 화면 가장자리·위로 벗어나지 않게 자리·높이 제한(`L_dig` 5.4초).
- **러블 flip**: 같은 자리에서 공중 앞구르기 3번(착지 시간 1.4초 이상 벌게 `vy`·`gg 250`, 회전 축은 몸 중심 `pvy = a.y − h/2`) → 앉아 노려보면 주변이 어두워지고(`SceneCore.dim` 비네트) 두 눈에서 노란 빛(`SceneCore.eyes`) → 친구들이 `flee`(`fearK="scary"`, "으악 무서워!") (`L_flip` 4.8초).
- **독슐 fly**(`carry` 8.8초): 고공낙하 → 가까운 친구를 향해 급강하 → 낚아채(친구 `carried`) → 안고 올라가 한 바퀴(수직 루프, 친구는 독수리 몸 아래에 매달려 같이 돎) → 안고 내려와 내려놓으면 친구 `dizzy`("어질어질~", 별). 친구가 없으면 혼자 한 바퀴. 친구가 잡히거나 사라져도 끊기지 않게 보호(`bigAct` — 큰 연출 중엔 퇴장 시간·다른 연출이 끼어들지 못함).
- **챙챙 puddle**(`heli` 7.6초 + `rage` 4.2초): 꼬리에 헬리콥터 날개(`rotor` 소품)가 빠르게 돌아 떨어지다 멈추고 하늘을 돌아다니다 천천히 내려옴 → 마구 화냄(발 구르기·김·화남 스티커). 웅덩이 그림은 더 이상 안 만든다(`L_puddle` 삭제).
- 공통: 회전 축이 공중에 뜬 높이를 빼먹어 크게 도는 몸이 궤도를 그리던 것을 `pvy` 에 높이를 더해 고침. 주사율 120Hz 유지 시간(`hotFor`)을 연출 길이에 맞춤. 새 진동 이름 없음(`land_*`·`thud`·`hearts`·`angry`·`flap`·`grin` 재사용).
- 시험: SceneJvmTest 에 6가지 각각(흔들림·깜짝·선글라스 / 땅속 이동·구멍 2개·높이 점프 / 3회전·어둠·눈빛·도망 / 납치·고도·어질어질 / 날개·화냄) + 기존 착지 시험을 새 동작에 맞춰 수정. 프레임 그림으로 눈 확인(JVM). ⚠ 실기기 미확인.
- **s354 다듬기**(YJ: "쮸르·베비히포처럼 세심하고 고화질로"): 6가지 모두 쮸르·베비히포처럼 전용 동작 시트(`<id>_act`) 칸을 단계마다 쓴다 — 둘숑 신남(15)→폴짝(14) · 뽀푸 점프→앞발 모음(1)→선(11)→앉아 으스댐(0)+선글라스 · 두덩 삽질(2·3 번갈아)→빼꼼(4)→만세(1)·깜짝(7)→인사(9)→손 흔들기(12) · 러블 점프(14)→몸 말기(5)→엎드림(6)→고개(4)→노려봄(12) · 독슐 급강하(5)·날갯짓·활공 · 챙챙 꼬리 돌리기(1·12 번갈아)→깜짝(4)→화난 얼굴(15·9 번갈아). 새 도구: `SceneCore.flash`(착지 번쩍) · `wave` gfx(땅 위로 번지는 충격파 고리) · 큰 하트 후광 · 목적지 두둑이 부풀어 오름(두덩) · 낚아챌 때·내려놓을 때 흔들림 · 낮게 나는 독수리 먼지. **그림자가 떠 있는 높이(낙하·점프·비행)만큼 작고 옅어지게** 전체 공통으로 고침(`drawActor`). 러블 눈빛 위치를 칸에 맞춤.

## s355 (2026-10-31) — 커뮤니티 정리 · 실시간 점 깜박임 · 게시글 댓글 같이 나오게 (YJ 3가지)
- ⚠ **엔진 변경 있음 → `engine/route-v2-worker.ascii.js` 를 Cloudflare 에 다시 붙여넣어야 앱에 반영된다**(`engine/chat.js` · `engine/talkcard.js` 를 `tools/engine/embed-shop.js` 로 내장함).
- **실시간 소통 탭 위쪽 안내 상자 지움**: `chtOfficial` 이 올라온 공지가 없을 때 만들던 회색 상자(노선 정상 운행 중입니다 · 연동 전이에요 · 환승역 공지만 가끔…)와 "정상 운행 중으로 보여요" 추정 상자를 더 만들지 않는다. **실제 공식 공지(파랑)와 지연 의심(주황) · 지연 제보 집계 상자는 그대로 둔다**(시간이 중요한 정보). 시험 `chat_engine` 에 반영.
- **홈 '실시간 대화' 빨간 점 깜박임**: 엔진 `lth` 노드에 `live: true`(참거짓) 를 실었고(`talkcard.js`), 앱(`ScreenView.drawLth`)은 그리기만 한다 — 점 안쪽이 숨 쉬듯 밝아졌다 어두워지고(1.8초) 바깥 그라데이션 고리(`RadialGradient`, 셰이더 하나를 행렬로 키움 — 새 객체 없음)가 번지며 옅어진다. 점이 화면에 보이는 동안만 화면 박자로 다시 그린다(`liveDrawn`). 반응형 `ScreenCore` 가 `live` 를 `n.on` → `it.on` 으로 옮긴다.
- **게시판 글을 눌렀을 때 댓글이 늦게 나오던 것**: 전에는 글을 펼친 *뒤에* 댓글을 받아(`tog` → `/comments`) 다시 그렸다. 이제 글 목록이 그려지면 곧바로 위쪽 14개 글(댓글 수 > 0)의 댓글을 4개 스레드로 미리 받아 두고(`ShellActivity.prefetchComments`) 다 받으면 한 번만 다시 그린다 → 글을 펼치면 댓글이 이미 같이 있다. 아직 못 받은 글은 눌렀을 때 바로 받는다(예전 15초 막이는 미리 받은 글에만). `BoardCore.cmts` 는 여러 스레드가 쓰므로 `synchronizedMap`.
- ⚠ 실기기 미확인(JVM 시험은 통과; ScreenView/ShellActivity 는 안드로이드 라이브러리가 없어 CI 컴파일로 확인).
- 줄바꿈 주의(s355): 워커 파일(`engine/route-v2-worker.ascii.js`, 큰 파일)은 편집기 `FormData` 로 올리면 CRLF 로 바뀐다 → 직접 만든 multipart `Blob`(LF) + `Content-Type: multipart/form-data; boundary=…` 헤더로 올리고, 올린 뒤 `raw` 의 `\r` 개수(0)를 확인할 것. 이번에 한 번 CRLF 로 올라가 LF 로 바로잡았다.

## s355-2 (2026-10-31) — 맛집: 현위치에서 가까운 것부터 한 줄로 (YJ: "사용자의 현위치기준 가장 가까운 것부터 차례대로")
- ⚠ **엔진 변경 → `engine/route-v2-worker.ascii.js` 를 Cloudflare 에 다시 붙여넣어야 반영**. `engine/food.js` `foodScreenOf`: 전에는 위쪽(서버 가게 · 순위 번호 + 별점)과 아래쪽(공공데이터 · 딱지)을 따로 거리순으로 보여 줘서 공공데이터의 더 가까운 곳이 아래에 묻혔다. 이제 두 목록을 **한 줄로 합쳐 거리 오름차순**(가까운 것 먼저 · 거리 모르면 맨 뒤 · 같으면 서버 가게 먼저)으로 낸다. 서버 가게는 번호(1,2,3…)+별점, 공공데이터는 `공공데이터` 딱지(번호 없음)로 섞여도 구분된다. 구분선 · "공공데이터 · 주변 N곳" 제목은 없앴다. 거리는 기준 좌표(내 위치, 도착역 모드면 도착역)에서 엔진이 잰 값. 앱 변경 없음. 시험 `food_engine` 갱신(210 통과).

## s356 (2026-10-31) — 출시 전 점검
- **출퇴근 알람**(`CommuteAlarm.reschedule`): 재부팅·앱 업데이트 직후 네트워크가 없으면 `cancelAll` 뒤 엔진 답을 못 받아 알람이 통째로 사라지던 것을 고쳤다 — 마지막으로 받은 답을 설정 지문(`cm_occ_fp`)과 함께 저장(`cm_occ_resp`)해 두고, 못 받으면 **같은 설정이면** 그 답에서 앞으로 남은 시각으로 다시 건다(SWR). 설정이 바뀌었으면 쓰지 않는다. 시험 `shell_native` 에 소스 점검 추가.
- 점검 결과 요약: 로컬 시험 67개 전부 통과 · CI #732 초록 · 앱 컴파일 통과. 남은 위험(실기기 확인 필요 · 출시 차단 항목)은 채팅 보고 참고: 릴리스 서명이 디버그 열쇠, 추천 팝업·오버레이의 쿠팡 파트너스 고지, 정확한 알람 권한 안내, CI 에 안 도는 시험 23개.

## s357 (2026-10-31) — 처음 설치 안내 창 부드럽게 (YJ: "설정알림창이 버벅거리면서 나와. 아래로 슬라이딩되면서 부드럽게")
- 원인(녹화 분석): 위치·배터리·절전·다른 앱 위 안내 창이 ① 글을 받기 *전에* 빈 흰 상자(200dp)로 먼저 뜨고 ② 글이 오면 창 높이가 뛰고(`popResize`) ③ 기본 창 애니메이션(페이드)과 겹쳐 ④ 닫을 땐 `closeSheet()` 로 즉시 사라져 다음 창과 사이가 끊겼다.
- 고침(`ShellActivity`): 이 4개 안내 창(`slidePop`: locd · askbat · asksam · askovl)만 ① 창은 화면 전체(투명) · 카드(`popBox`)만 가운데에서 움직인다(카드가 창 밖으로 미끄러져도 안 잘림) ② 글 높이(`onContentH`)가 정해지고 두 프레임 뒤에야 나타난다(`popRevealSoon`) — 위에서 34dp 아래로 내려앉으며 투명→불투명(440ms, 감속 곡선) · 어둡게도 같이 0→0.68(300ms) ③ 단추를 누르면 더 아래로 30dp 사라지며(240ms) 닫힌다(`closeSheetOut`, 이중 눌림은 `popLeaving` 으로 막음) ④ 글을 못 받으면 빈 상자를 남기지 않고 닫는다 ⑤ `setupPrefetch`: 알림 허용 창이 떠 있는 동안 안내 글 4개를 스레드로 미리 받아 `tpCache` 에 두고, 창을 열기 전에 올려 열리는 순간 글이 이미 있다.
- 시험: `shell_native.test.js` s357 추가 · 바뀐 문구에 맞춰 s311/s188/브리핑 정규식 3곳 갱신(104 통과). ⚠ ShellActivity 는 로컬에서 컴파일 못 함 → CI 로 확인. 실기기 미확인.
- 자동 설정 조사 결과(채팅 보고): 알림·위치는 기기 창을 사용자가 눌러야 함(앱이 대신 허용 불가), 배터리 최적화 제외는 한 번 누르기, 다른 앱 위 표시·정확한 알람은 설정 화면 토글이라 자동 불가 → 첫 실행에는 알림+위치만 묻고 나머지는 해당 기능을 처음 쓰는 순간으로 미루는 방식이 누르기를 가장 줄인다(미적용 · YJ 선택 대기).

## s358 (2026-10-31) — 처음 켤 땐 알림 · 위치만 (YJ: "기능에 문제 없으면 그렇게 수정해줘" — 누르는 횟수 줄이기)
- 전: 첫 실행에 알림 → 위치 안내 → 위치 → 배터리(갤럭시는 절전 목록까지) → 다른 앱 위 표시까지 10번 안팎 눌러야 했다. 앱이 대신 허용할 방법은 없다(전부 기기 창 · 설정 화면, 안드로이드 규칙).
- 후(`ShellActivity.setupNext`): 처음 켤 땐 ① 알림 ② 위치 안내 · 위치까지만. 배터리 · 절전 · 다른 앱 위 안내는 **첫 기능을 쓰는 순간**으로 미뤘다 — 첫 경로 확정(`ovlHintOnce` → `setupLateOn(true)`: 배터리 → 갤럭시 절전 → 다른 앱 위) · 출퇴근 알람 켜기/바꾸기(`setupLateOn(false)`: 배터리 · 절전만 — 갤럭시 '사용 안 하는 앱 절전'이 알람을 지우는 것을 막으려고. 알람이 이미 켜진 기기는 다음 실행에 한 번). 각 안내는 예전처럼 평생 한 번(저장소 열쇠), 다른 앱 위는 허용이 없으면 실행마다 첫 경로 확정 때 한 번 다시 묻고 일부러 끈 사람(`K_OVL`="0")에겐 묻지 않는다. 설정에서 오버레이 스위치를 켜면 예전대로 바로 설정 화면으로 보낸다(`PG_NEEDPERM`).
- 안내 글 미리 받기는 두 단계(`setupPrefetch(false/true)`): 처음 켠 직후엔 위치 안내, 기능을 쓰는 순간엔 나머지.
- 이미 예전 방식으로 다 물은 기기는 영향 없음(열쇠가 그대로). 시험 s358 추가 · s183/s357 정규식 갱신(105 통과). ⚠ 실기기 미확인 · 앱 컴파일은 CI 로 확인.
- 아직 안 한 것: 정확한 알람(SCHEDULE_EXACT_ALARM) 안내 — 안내 글을 엔진이 만들어야 해서(새 안내 페이지 = 엔진 변경) 따로. 지금은 권한이 없으면 근사 알람(`setAndAllowWhileIdle`)으로 동작.

## s359 (2026-10-31) — s358 되돌림: 첫 실행에 필수 안내를 한 번에 (YJ 결정)
- YJ: "모빌리티 앱 특성상 경로 확정·주행 중에 권한 팝업이 뜨면 흐름이 끊기고 알림 누락 위험이 크다 → 권한 요청을 미루지 말고 첫 실행 온보딩에서 알림·위치·배터리 최적화·다른 앱 위 표시 등을 한 번에 받아 두는 일괄 방식을 유지. 대신 새 부드러운 안내창 애니메이션(s357)으로 팝업이 툭툭 튀지 않게."
- 그래서 s358(배터리 · 절전 · 다른 앱 위 안내를 첫 기능 사용 때로 미룸)을 **되돌렸다**: `ShellActivity.java` · `shell_native.test.js` 를 s357(acdd4cf) 상태로 복원. 첫 실행 순서는 그대로 — ① 알림 ② 위치 안내 · 위치 ③ 배터리(갤럭시는 절전까지 한 창) ④ 다른 앱 위 표시, 한 가지가 끝나야 다음이 나온다. 안내 글 4개는 알림 창이 떠 있는 동안 미리 받아 두고(`setupPrefetch`), 각 안내는 s357 의 내려앉는/아래로 사라지는 움직임으로 이어진다.
- 첫 경로 확정 때 '다른 앱 위' 허용이 없으면 실행마다 한 번 다시 묻는 예전 동작(`ovlHintOnce`)도 그대로.
- 방침: 첫 실행 온보딩은 일괄 요청 유지 — 이동 중 팝업이 흐름을 끊는 것이 누르는 횟수보다 큰 비용이다(제품 결정). 줄이는 건 횟수가 아니라 피로감(부드러운 움직임 · 글 미리 받기)으로.

## s360 (2026-10-31) — 맛집 가게 지도 부드럽게 펼침/접힘 (YJ: "슬라이드되면서 나오고, 열려 있던 다른 지도는 자연스럽게 접혀")
- 전: 카드를 누르면 아래 지도 칸이 즉시 끼어들고(밑 카드들이 툭 밀림) 이전 지도는 사라지듯 없어졌다.
- 후: 엔진 변경 없음(워커 재배포 불필요). 앱이 카드 앞 `act.v`("fm.<키>")를 닻으로 삼아 지도 묶음(K_PANEL/K_SKEL 항목들)을 찾는다 — `ScreenView.slideStruct(oldAfter,newAfter,ms)` 가 다음 `setScreen` 한 번에만 적용(1.5초 안에 못 쓰면 버림).
  · 펼침: 카드 아래에서 클립으로 열리며 페이드 인, 아래 카드들은 같이 밀려 내려감(s347 이동 애니메이션 `shy/shh` 재사용, 400ms).
  · 접힘: 이전 지도는 유령(old 항목 그대로 그림)으로 위로 접히며 페이드 아웃, 아래 카드들은 같이 올라옴. 다른 가게를 누르면 접힘과 펼침이 동시에.
  · 뼈대(skeleton) → 실제 내용: 같은 닻이면 제자리 교체(`sdFill`)라 크로스페이드만, 높이 변화는 이동 애니메이션이 처리.
- `ShellActivity`: `foodSlide`·`foodShownAfter` — R_PANEL/R_UNPANEL/R_CLOSE/applyPanel 이 표시하고 `foodPresent` 가 한 번 소비.
- 시험 s360 추가(105 통과). ⚠ ScreenView · ShellActivity 는 로컬 컴파일 불가 → CI 로 확인, 실기기 미확인.

## s361 (2026-10-31) — 기준시각 달력을 앱 테마에 맞춤 (YJ: "달력도 앱 테마와 맞춰서 수정해줘")
- 전: `pickBase` 의 날짜 · 시각 대화상자가 시스템 기본(청록 띠 · 각진 흰 상자)이라 앱과 따로 놀았다.
- 후: 새 `res/values/gdm_picker.xml` 의 스타일 2개(`GdmPickerPastel` 파랑 0E7DD6 · `GdmPickerDark` 금색 B8922F — `ShellCore.palette` 의 nav 색과 같게) 를 `ShellActivity.pickTheme()` 이 이름으로 찾아 날짜 · 시각 대화상자에 준다(못 찾으면 기본). `pickRound` 가 바탕을 앱 카드 색 + 둥근 모서리(20dp, 맨 위 색 띠도 같이 잘림)로 바꾼다. 앱 테마를 바꾸면 다음에 여는 달력부터 따라간다.
- 시험 s361 추가. ⚠ 로컬 컴파일 불가 → CI · 실기기 확인 필요.

## s362 (2026-10-31) — 버스 도착시간이 늦게 나오고 탭을 다녀오면 정상이 되는 원인 · 시간표 놀이터 간격 (YJ 영상 `Screen_Recording_20261031_112241_2.mp4`)
**① 시간표 놀이터 애니메이션과 노선 칩이 붙어 보임 — 엔진 `route-v2-2026-10-31s362`(워커 붙여넣기 필요)**
- 놀이터 칸 = 제목 줄 위로 24 + 높이 70(`PlayCore.ttHost`) → 제목 줄 아래로 약 46dp 까지 내려오는데, 제목 줄(`mapSheetTt`) 아래 여백이 4 라 칩 줄(위 여백 4)과 닿았다. `engine/map.js` 제목 줄 `pad` 아래 4 → 12(역 팝업 이름 줄은 이미 12). 시험 `map_engine` 234.
**② 버스 도착시간이 늦다 — 영상(41초) 구간 분석**
- 0~7초: 4번째 정류장은 1.5초 안에 숫자가 뜨는데 1~3번째는 "도착 정보 불러오는 중…" 에 6초 이상 묶여 있다. 7.5초에 1번째 정류장은 줄(991·77·9903·순환83·9901)만 있고 전부 "도착정보 없음", 2번째는 숫자가 뜬다. 11~12초에 "약 17분 · 약 18분"(버스 위치 어림, s270)이 잠깐 나왔다 13초에 다시 전부 "없음". 15초에 홈으로 갔다 16초에 돌아오니 첫 정류장에 실제 초 단위 숫자(77 8분 45초)가 내려온다.
- **원인(코드 확인)**: 공공 API(TAGO·인천 검단)가 도착정보를 *일시적으로 비워서* 준다(`{"items":"","totalCount":0}` — `NetPost.busEmpty`, s178 · s258 기록과 같은 현상). 이 '받았지만 빔'은 **어디서도 실패로 세지 않았다**: ① 서버(`map-worker.js mapSvResolve`)는 본문이 문자열로 오면 성공으로 치고 `svf`(실패 수)는 *아예 못 받은 것*만 센다 ② 기기 `fetchBusNeed` 의 `busBadFetch` 도 `length()==0`(통신 실패)만 센다 ③ `NetPost.getBusArr` 의 즉시 재질문은 한 번(0.2초 뒤)이라 같은 일시 빈 응답에 또 걸린다. 그 결과 엔진이 "도착정보 없음"을 그리고, 탭 안에서는 위치가 55m 넘게 바뀌거나 10분이 지나야 다시 받는다(s176: 재조회는 위치가 바뀔 때만) — 통신 실패만 1.5/3/4.5초 재시도.
- **탭을 다녀오면 정상인 이유**: `reloadMap` 이 탭에 들어올 때마다 도착정보를 새로 받는다(`loadMapBodyFast`). 탭 안에서 비어 있는 곳을 다시 받는 길이 없어서, 나갔다 들어오는 것이 사실상 유일한 재시도였다(공공 API 가 그 사이 값을 채워 주면 정상).
- 느린 쪽(1~3번째가 6초 이상): 한 번에 8곳을 동시에 받는 첫 진입에서 일부 정류장의 TAGO 응답이 늦는 것 — 서버·기기 모두 타임아웃(8초/5초)·두 길 경주로 이미 줄여 둔 부분이라 이번엔 건드리지 않았다(공공 API 속도 문제). **기기 로그(`BUS_ARR … 받았지만 빔/못 받음`, 개발자 도구)로 어느 정류장이 어느 쪽인지 확인 가능** — 이 영상만으로는 서버 응답 시간을 직접 볼 수 없어 위 설명은 코드 · 화면 추적에서 낸 결론이다(실기기 로그로 확정되지 않음).
- **고침(앱만, 새 APK)**: `MapCore.emptyArrCount()`(a·f 중 받았지만 빈 것) · `ShellActivity.busEmptyCheck()` — 도착정보 받기가 끝난 자리에서 비어 있는 곳이 남아 있으면 버스 탭이 보이는 동안 1.5 · 3 · 4.5 · 8 · 8 · 12초 뒤(여섯 번, 약 37초)에 조용히 다시 받는다(`busRefresh` — 보던 화면 유지, 값이 오면 그 줄만 바뀜). 정말 버스가 없는 밤에도 여섯 번에서 멈춘다. 탭을 다시 열면 처음부터(`reloadMap`). 시험 `shell_native` s362 · `ShellJvmTest`(emptyArrCount).
- 하지 않은 것(제안): 비어 있는 동안 "도착정보 없음" 대신 "불러오는 중…"으로 그리기(엔진이 다시 받는 횟수를 알아야 해서 엔진 변경) · 서버 `workers/src/bus.js` 가 빈 응답도 15초 캐시하는 것(`okBody` 가 빈 본문을 정상으로 봄 — 같은 주소 첫 시도만 영향, 재질문은 `_r=` 로 우회) — 필요하면 다음 단계.
- 배포: 엔진 `engine/route-v2-worker.ascii.js`(`route-v2-2026-10-31s362`)를 route-v2 에 붙여 넣어야 시간표 간격이 적용된다. 앱은 새 APK. ⚠ ShellActivity · MapCore 는 로컬 컴파일 불가(MapCore 는 JVM 시험으로 컴파일 확인됨) → CI · 실기기 확인.

## s363 (2026-11-01) — 길동무 ↔ 길동무 키즈 연동 (부모 쪽) · 키즈 캐릭터 진동
**원칙**: 계산·글·결정은 전부 키즈 엔진(Cloudflare 워커 `kids-worker.js`, D1)이 하고 앱은 화면 글(ScreenCore JSON)을 그리기만 한다. 실시간은 D1 `rev` 카운터 + 긴 대기(`/c/wait`·`/p/wait` 최대 15초) + 같은 isolate 안 즉시 깨우기.
- **새 `KidsHub.java`**: 연동 상태 보관 · 홈 버튼 3초 꾹 → 키즈 감시 화면이 오른쪽에서 왼쪽으로 · 다시 3초 꾹 → 왼쪽에서 오른쪽(연동 안 된 사람은 아무 변화 없음) · 시크릿 키 입력 / QR 스캔(Google 코드 스캐너, `play-services-code-scanner:16.1.0`) · 긴 대기 · 화면 안 알림(`note()`, 토스트 금지 규칙).
- **ScreenCore**: 노드 `tmap`(live·pts·lp) · `lp`(지도 3초 꾹 → 엔진 `kpl.new`) · `settingsExtra`(엔진이 준 설정 줄 3개를 설정 탭에 끼움 — 연동된 사람에게만 키즈 설정/응원문구 줄이 나온다). **ScreenView**: 지도 3초 꾹(`tmLpRun`) + 짧은 진동.
- **ShellActivity**: `kids` 훅(onPause/onResume 뒤에 `kids.pause()/resume()`, 래퍼는 `android.R.id.content` 위에 올림 — `setContentView(root)` 순서 시험 때문).
- **엔진 규칙**: 장소(hh:mm · 요일 비트 Mon=0) → 30분 전 `due` → 자녀 `seen`(확인)/`go`(출발) → 100m 이내 + GPS 90초 이내 → `done` + 별 50개(한 번만). 150m 안에 있으면 도착 시각 기록. 지도 알림 글("00이가 00에 도착하지 않았어요" / "가고 있어요")도 엔진이 만든다. 응원문구는 부모당 최대 20개(`MAX_CHEER`, 40자) → 키즈 맨 위 흐르는 문구가 부모 문구로 바뀜.
- **키즈 앱(`gildongmu-kids`, 번들 p-kids23)**: 시크릿 키·QR 표시, 긴 대기 `waitLoop`, 알림 시트(`promptSheet`: 확인/출발), 5초 안내, 하단 남은 km 알약(`pill`), 응원문구(`cheers`). 
- **키즈 진동(p-kids24)**: 키즈 매니페스트에 `VIBRATE` 권한이 없어 홈 장면의 길동무식 진동이 조용히 막혀 있었다 → 권한 추가. 마을(`VillageView`)에 새 `Buzz.java`(SceneHaptics 무늬 재사용): 친구 터치=캐릭터별 착지(dolsom cotton · ppopu pose · dudung dig · lovel flip · sul fly · chaeng puddle) · 응가 치우기=squirt · 응가 생김=thud · 동작 시작=grin.
- **시험**: `shell_native.test.js` 컴파일 목록에 `KidsHub.java` 추가, `test/java/maplibre-stubs/ml/` 에 QR 스캐너 스텁 추가. ⚠ 진동 상수 `FLAG_IGNORE_GLOBAL_SETTINGS` 는 쓰지 말 것(CI android.jar 에서 컴파일 오류).
- **배포**: 워커(`kids-worker.js`)는 YJ 가 붙여 넣는다(D1 표는 첫 요청에 자동 생성 · 응답 모양이 바뀌었으니 키즈 앱과 함께 배포). 앱은 새 APK.
- **남은 것**: 커뮤니티 '가족대화' 카테고리 연동(지금은 허브 대화가 시트로 열림) · 앱이 꺼져 있을 때 푸시는 FCM 없이 불가 · 키즈 알약은 버스 대기 알약과 비슷하지만 같은 뷰는 아님 · 응원문구 "ㅈ0개" 는 20개로 해석.

## s364 — 푸시(FCM) · 커뮤니티 '가족대화' · 키즈 진동 보강 (2026-11-01)
- **Firebase 프로젝트** `gildongmu-311b3`(앱 2개: `com.dullyyj.subway` · `com.dullyyj.kids`). `shell-android/app/google-services.json` 이 있으면 빌드에서 구글 서비스 플러그인을 켠다(없으면 푸시만 빠지고 빌드는 그대로). 공개 저장소라 이 파일의 클라이언트 키가 보이지만 FCM 클라이언트용 공개 키다(서버 키 아님). 서비스 계정 비공개 키는 저장소에 올리지 말 것 — 워커 시크릿 `FCM_SA` 로만.
- **부모 앱**: `KidsPush.java`(FirebaseMessagingService · 토큰을 `/p/ft` 로 올림 · 앞에 떠 있으면 알림 생략 · 탭하면 키즈 허브). `KidsHub.postFt` · `KidsPush.start`(연결된 부모만). 매니페스트 서비스 등록 · gradle `firebase-bom 33.5.1` + `firebase-messaging`.
- **커뮤니티 '가족대화'**: 칩 줄 맨 앞(연결된 부모에게만). `ScreenCore.famChip`(0 없음 · 1 보임 · 2 선택) 이 `/screen/cchips` 답에 칩 `{가족대화 · cc.fam}` 을 맨 앞에 끼운다(엔진 답은 안 고침). `ShellCore.S_FAM` · `famOn` · `mode()`(연결 안 됐으면 기본 방식으로) · `slotsOf`. 본문은 `KidsHub.showFamily/hideFamily/familyAct` 가 키즈 워커 `/p/screen?v=fam` + `/p/wait?v=fam` 긴 대기로 그린다(웹뷰·시트 아님). 보내기는 `kf.send`.
- **워커(kids-worker.js)**: `/c/ft` · `/p/ft` 토큰 저장(devices.ft), FCM v1 발송(JWT RS256 · 죽은 토큰 정리), 크론 `scheduled()`(출발 30분 전 자녀 푸시 · 도착 예정+5분 미도착 부모 푸시), 채팅·미션·출발·도착 푸시. 필요: 시크릿 `FCM_SA`(서비스 계정 JSON 통째) + 크론 트리거 `* * * * *`.
- **키즈 앱(p-kids26/27)**: `Push.java`(토큰 `/c/ft` · 알림 채널 kids_push · 앞이면 생략) · `Buzz.java` 보강(VibratorManager · 세기 조절 없으면 세기 없이 · 무늬 거부되면 짧은 진동) · gradle 조건부 플러그인.
- **키즈 알약**: 키즈 앱은 처음부터 `pillView`(엔진 `pill()` 의 `trip` 화면)로 버스 대기 알약과 코드·뷰를 공유하지 않는다(버스 알약은 길동무 쪽).
- **확인 못 한 것**: 실기기 푸시 도착 · 실기기 진동 · 가족대화 화면의 실제 터치 · 안드로이드 컴파일은 CI 통과(#753)로만 확인.

## s365 — 키즈 확인 화면 개편 · 부모 이름 · 키즈 홈 진동 최소 (2026-11-01)
- **확인 화면(워커 `hubScreen`)**: 지도 아래가 빨간 점(깜박임) `○○ 뭐하니?`(지금 상태 줄 + 활동 기록 8줄, 아래로 갈수록 최근, 더 보려면 '지난 활동 보기' → `kd.open` 시트 `kidev`) · 노란 점 `퀘스트`(그대로) · 파란 점 `가족 실시간 대화`(말풍선 6개 + 바로 아래 입력줄 `khc` → `kh.say`, '지난 대화 보기'). 깜박임은 빨간 점만(ScreenView 는 live 점이 보이는 동안 화면 박자로 통째로 다시 그린다 — 여러 개 켜지 않는다).
- **활동 기록**: D1 표 `evs(cid,k,x,t)`(3일·150줄). 종류 `loc`(동네 바뀜) `at`/`lv`(등록 장소 150m 안 들어옴/210m 밖으로 나감) `go`/`done`(출발·도착) + 키즈 앱이 `/c/ev` 로 알리는 `feed` `play` `study` `sleep` `poop`(같은 일 60초 한 번). `/c/loc` 에 `dn`(동네 이름) 추가, `loc.dn`·`loc.hp` 열. 글은 화면을 만들 때 `evText` 가 짓는다(부모가 정한 자녀 이름 따라감).
- **부모 이름**: `links.pnm`(부모 한 명이 연결된 모든 자녀에게 같은 이름), 연결 시트 `내 이름 (자녀에게 보여요)` + `kl.pname`, 키로 연결할 때 같이 적어도 됨. 자녀 쪽: 가족대화 말풍선 시각 앞에 `이름 · `(`chat.pn`), 푸시 제목이 `부모님` 대신 그 이름.
- **키즈 홈 진동**: `SceneCore.quietAuto`(정적) — true 이면 SceneActs 가 부르는 `S.haptic`(친구들이 스스로 놀 때)을 모두 끈다. 손으로 잡기·놓기·내려앉기·헬리콥터는 `tHaptic` 으로 그대로. 길동무(부모 앱)는 이 값을 켜지 않으므로 변화 없음. 키즈 `KidsApp` 이 켜고 `VillageView` 의 자동 grin/thud 도 뺐다(p-kids28).
- **`KidsHub`**: 확인 화면 아래 입력줄(`khc`)도 보낸 뒤 글을 비운다(`src == hubV`) · 시트 종류 `ev`.
- **렉 점검(실기기 측정 없음)**: 워커 `/c/loc` 가 제자리(15m 안)에서는 1분에 한 번만 `rev` 를 올려 부모 화면·자녀 긴 대기를 덜 깨운다. 코드로 본 의심 지점: ① ScreenView 의 live 점은 보이는 동안 매 프레임 전체를 다시 그림 ② 이동 중에는 7~15초마다 부모 확인 화면 JSON 이 바뀌어(지도 핀) 다시 짜임 ③ 키즈 `step()` 이 매초 `pill()`·`hdr()`·`village()` JSON 을 문자열로 만듦(바뀐 것만 그리지만 만들기는 매번). 확인 못 한 것: 실기기 프레임·메모리.
- **배포**: 워커 `kids-worker.js` 는 YJ 가 붙여 넣는다(표·열은 첫 요청에 자동 추가). 앱은 두 개 새 APK. 시험: 가짜 D1 로 워커 26개 통과 · `ScreenCore.load` 로 hub/kidev 화면 통과 · `scene_native` · `screen_native` 통과 · 안드로이드 컴파일은 CI 로만.

## s366 · s367 — 키즈 팝업 · 아래 대화 칸 · 키즈 모드 탭 · 공용 오프닝 (2026-11-01)
- **s366(출하됨)**: 키즈 팝업을 모두 같은 넓은 폭(`dlg().w=460`, `fit:false`) · 대화는 아래에서 올라오는 시트(`KidsHub.showSheet` kind `chat`, 높이 0.72, translationY 슬라이드 · 뒤로/바깥 누름도 내려가며 닫힘) · 미션은 별 점수를 눌러 고르고 `확인`(`kq.pt` 로컬 → `kq.send`)으로만 저장 · 시크릿 키 입력은 `XXXXX-XXXXX` 자동 하이픈(`fmtKey`) · 키즈 QR 은 `https://gildongmu-kids.phg0643.workers.dev/q?k=키` 안내 페이지(인텐트 링크 `gildongmu-kids://pair`) + 매니페스트 딥링크 · 커뮤니티 '가족대화' 칩 삭제 · 중간 종료 두 건 수정(`ShellCore.expectId(null)` NPE · 분리된 창의 `removeView` NPE).
- **s367 키즈 모드(탭)**: 가운데(홈) 칸 3초 꾹 → 키즈 모드 켬/끔. 켜 두면 아래 탭의 홈 칸이 `키즈` + 어린이 아이콘으로 바뀌고(글자·아이콘은 **엔진**: 워커 `/p/setrow` 응답의 `tab`, 앱은 `kid.tab` 에 저장해 그대로 입힘 — `KidsHub.patchTabs`, `ShellActivity.parsedGet` 이 `tab.home` 이 든 탭 막대 글에 입히고 캐시 열쇠에 `tabKey()` 를 붙임), 다른 탭을 눌러도 · 앱을 껐다 켜도(`kid.mode`) 키즈 칸을 누르면/켜면 키즈 화면으로 돌아옴. 키즈 화면에서 뒤로 가기는 홈처럼 종료 확인으로, 다른 탭에서 뒤로 가기는 키즈 화면으로. 연결이 끊기면 모드도 끝. 키즈 모드 동안 `SceneCore.quietAuto = true`(친구들 스스로 놀 때 진동 없음, 손으로 만질 때는 그대로). 키보드는 키즈 화면이 열려 있으면 `ADJUST_RESIZE`(아래 대화 칸이 키보드 위에 붙음).
- **s367 키즈 확인 화면**: 가족 실시간 대화가 화면 맨 아래 고정 네모칸(`foot` 의 panel: 제목 + 최근 3개 + 입력줄 `khc` + `지난 대화 보기`). `scr()` 의 `rev` 에 foot 포함.
- **s367 오프닝 공용화**: `OpenHost.show(Activity)`(길동무 `ShellActivity.showOpening` 과 길동무 키즈 `MainActivity.onCreate` 가 같은 한 줄) — 시간대 · 날씨(`OpenWx`) · 친구 셋 · 그리기가 모두 같은 코드. 키즈는 `/scene` 답을 받을 때 `OpenHost.saveWx` 로 날씨를 적어 둔다. 키즈 CI(`build-apk.yml`)의 복사 목록에 `OpenCore OpenView OpenHost` 추가, 키즈 묶음 `p-kids32`. 시험: `shell_native` 컴파일 목록 · `open_native` 단언을 OpenHost 로 옮김.
- **배포**: 워커 `kids-worker.js` 는 YJ 가 붙여 넣는다. 실기기 확인 없음(안드로이드 컴파일은 CI).

## s368 — 키즈 줄 위치 · 연결 팝업 미리 받기 · 시크릿 키 자동 하이픈 (2026-11-01)
- **설정의 키즈 줄**: 이제 '약관 및 정책' 카드 바로 위에 끼운다(`ScreenCore.load` 의 settingsExtra 삽입 위치 — 그 카드를 못 찾으면 예전처럼 맨 위).
- **시크릿 키 `-`**: s366 에서 `field.watch` 를 워커가 줬지만 `ScreenCore` 는 `inbar` 의 watch 만 읽어 실제로는 동작하지 않았다. 이제 `field` 도 `watch` 를 읽고 `Item.watch` 로 넘겨 `ScreenView` 가 `onText` 를 부른다(`KidsHub.Host.onText` 의 `fmtKey` 가 5자리 뒤 `-` 를 붙임). 워커도 10자리가 하이픈 없이 와도 `XXXXX-XXXXX` 로 맞춰 찾는다.
- **연결 · 미션 · 대화 팝업 미리 받기**: `KidsHub.warm()` — 이미 등록(`kid.reg=1`)된 기기만, 설정 화면이 뜰 때/키즈 화면을 열 때 5분에 한 번 `kl.open`(연결되어 있으면 `kq.open` · `kc.open` 도) 화면을 뒤에서 받아 메모리(`memScr/memJs`)에 해석까지 마쳐 둔다. `send()` 는 눌리자마자 메모리 화면을 주 스레드에서 바로 띄우고 서버 답이 오면 바꾼다. 처음 쓰는 사람의 서버 등록은 첫 누름 때(설정만 열어 본 사람은 등록하지 않음).

## s369 — 키즈 하단 탭 비는 일 · 대화 칸 늘리기 · 연결 직후 위치 · 미션 팝업 (2026-11-01)
- **하단 탭이 빈 띠(YJ 사진: 키즈 모드로 껐다 켜면)**: 실기기 재현 없이 코드로 좁힌 것 — 켠 직후 `kids.open(false)` 가 탭 막대를 다시 읽게 하는데(`kidsTabsRedraw`) 그때 캐시·답이 없으면 탭 막대가 안 그려진 채 남을 수 있었고, 받기 실패 때는 탭 막대 칸에 안내 화면(오류)을 얹고 있었다. 이제 `ShellActivity.kidsTabsEnsure()`: 키즈 모드면 켠 직후 · 앞으로 올 때(`onResume`) 0.6 · 2.5 · 7초 뒤에 탭 막대가 비어 있으면(항목 0 · 높이 0 · 숨김) 캐시를 지우고 다시 읽는다(이미 그려져 있으면 아무 일도 안 한다). `present()` 는 탭 막대를 못 받았을 때 안내 화면 대신 2.5초 뒤 조용히 다시 받는다. **확인 못 한 것: 실기기에서 같은 증상이 사라졌는지.**
- **가족 실시간 대화 칸 늘리기**: `ScreenCore.footGrow`(layout 뒤에 한 번) — 아래 고정 줄(foot) 안의 `spacer.ffill`(늘어나는 빈칸: `fk` 최소 글 수 3 · `fdh` 말풍선 한 줄 높이 어림 · `ffmax`) 과 `msg.fd`(1=가장 오래됨). 처음엔 최근 `fk` 개만 보이고, 화면에 남는 세로(`viewH − head − body − foot`)가 있으면 말풍선 한 줄(`fdh`)씩 더 오래된 글을 위로 펼치고, 다 펼치고도 남으면 빈칸이 채운다(글은 아래 · 입력줄은 맨 아래 그대로). 키보드가 올라와 화면이 줄면 자동으로 다시 접힌다. 워커 `HUB_CHAT` 3→12. JVM 시험 7개(`ScreenJvmTest`).
- **자녀 위치가 연결 직후 안 나옴(원인)**: 워커는 연결된 부모가 있을 때만 위치를 저장한다(`/c/loc` 의 `linkedCount>0`). 그래서 연결 전에 올린 위치는 버려지고, 연결된 뒤에는 자녀 앱이 다음 위치 소식(15초 간격 · 제자리면 오래 안 옴)을 올려야 부모 화면에 나왔다. 키즈 앱 `Engine.remGot`: 연결 수가 0→1 이상으로 바뀌는 순간 마지막으로 잡은 위치를 곧바로 한 번 올린다(`kidLocNow`, 위치가 아직 없으면 다음 위치는 15초 간격에 걸리지 않고 바로 올림 `locPending`).
- **미션 팝업**: 확인 화면의 `자녀 미션 N` · `부모님 미션 N` 이 단추가 되어(`kq.open` + t=c/p) 팝업이 해당 쪽으로 열린다. 팝업(`questSheet`): 진행 중 · 완료 수 줄 + 목록. **자녀 미션**(부모→자녀): 부모가 `완료 (스타 +n)`(`kq.ok`, 이제 s=0 에서도 바로)을 누르면 자녀에게 스타포인트가 쌓인다(자녀가 먼저 눌러야 하던 단계 없음). **부모님 미션**(자녀→부모): 자녀가 자녀 앱에서 `quest.pdone:` 으로 완료를 누르면 s=1 → 부모 화면·자녀 화면 모두 완료로 표시(부모 쪽 `해냈어요` 단추는 없앰, `kq.done` 은 옛 앱 호환으로 안내만). 화면의 `sw`(`{k:'c', r:call(kq.tab,p)}` / `{k:'p', l:call(kq.tab,c)}`)로 좌우로 밀어 두 쪽을 오간다 — `KidsHub.showSheet` 가 kind `quest` 일 때 `SwipeHost` 를 달아 `sw` 의 행동을 `Host.onAction` 으로 보낸다(dir −1 = swL). 쪽마다 따로 기억(`kq.open` · `kq.open:p`), 쪽 바꿀 땐 기억해 둔 것을 먼저 보이고 서버 답으로 바꾼다.
- **키즈 앱(자녀)**: 퀘스트 화면 — 자녀 미션은 누르는 단추 없음(부모가 완료해 주면 스타 + 완료 표시), 부모님 미션은 `부모님이 해 주셨으면 눌러서 완료해요` 카드를 눌러 완료. `Engine.questLocal` · `quest.pdone:` 은 눌린 즉시 로컬 완료 표시.
- **시험**: 워커 — `node:sqlite` 가짜 D1 로 연결 → 위치 → 허브(spacer·fd·입력줄) → 미션 보내기/완료/스타/부모님 미션 완료 20개 통과(`/tmp` 임시 하니스, 저장소에는 안 넣음). 앱 — `ScreenJvmTest`(foot 늘리기) + `shell_native.test.js` s369. 안드로이드 컴파일은 CI.
- **배포**: 워커 `kids-worker.js` 는 YJ 가 붙여 넣는다(새 표 없음). 부모 앱(길동무 native-shell)과 키즈 앱(p-kids35 이후) 모두 새 APK.

## s370 — 키즈 대화 칸 안쪽 스크롤 · 보내기/탭 전환 속도 · 하단 탭 감시 (2026-11-01)
- **대화 칸이 처음부터 빈 자리를 다 채우고, 지난 글은 칸 안에서만 민다**: `ScreenCore.footGrow` 를 다시 썼다. 말풍선(`fd`)을 전부 담아 높이(`msgsH`)를 재고, 칸 높이 `vh = max(fk×fdh, 남는 세로)` 보다 짧으면 아래에 붙이고 위는 빈칸(`ffill`)이, 길면 `Layout.vsOn/vsTop/vsBot/vsContent` 를 켜서 `ScreenView` 가 그 칸만 민다(모드 12 · `flingV` · 처음엔 맨 아래에 붙음 `vsStick` · `clipRect` 로 틀 밖 자름). 계산은 `ThreadLocal VS` 로 `stack()` 이 `fd` 말풍선을 흐름 높이 0 으로 쌓고 칸 자리에서 이어 그린다. 높이를 모르면(viewH 0) 예전처럼 최근 `fk` 개만. 입력줄은 항상 맨 아래. 화면 전체는 이 칸에서 시작한 세로 밀기로는 움직이지 않는다.
- **보내기**: 앱(`KidsHub.Host.onAction` → `optimistic`)이 `kh.say` 를 누른 즉시 내 말풍선을 마지막 화면 JSON 에 끼워 그리고 입력칸을 비운다(서버 답을 기다리지 않음). 워커 `kh.say` 는 화면을 다시 만들지 않고 `{cid, clear, light:1}` 만 돌려주며, 새 화면은 긴 대기(0.6초 안)가 이어 받는다. `HUB_CHAT` 12→40.
- **탭 전환(홈/키즈 버튼)**: `KidsHub.open` 160ms · `close` 140ms, 아래 화면(slide)은 더 밀지 않는다, 저장·탭 막대 다시 그리기·저장본 읽기·긴 대기는 첫 프레임 뒤(`main.post`), `warm()` 은 1.5초 뒤.
- **하단 탭이 계속 사라짐**: 원인은 실기기에서 못 봤다. `ShellActivity.tabsWatch` 가 키즈 모드가 켜져 있고 앞에 있는 동안 2.5초마다 `tabs` 의 보임·높이·투명도·이동·칸 수를 보고 이상하면 보이게 고쳐 다시 읽는다. 이때 `TABS_BLANK vis h a ty n open fix` 를 `ErrLog` 에 최대 3번 남긴다 — 다음에 또 보이면 이 기록으로 원인을 좁힐 것. **기기 확인 못 함**.
- **BUS_ARR g0 받았지만 빔 … ICB168001467**: 충돌이 아니라 진단 기록(`busDiag`/`ErrLog`). 그 정류장 도착정보 API 가 `totalCount 0`(빈 items)을 돌려줬다는 뜻(막차 후/운행 없음 시간대).
- **시험**: `ScreenJvmTest` 대화 칸 블록을 새 동작으로 다시 씀(569점검) · `shell_native` s370 소스 점검 추가(109). 안드로이드 계층은 이 컨테이너에서 컴파일하지 못했다(CI 가 한다).
- **배포**: 워커 `kids-worker.js`(HUB_CHAT 40 · kh.say 가볍게 · 자녀 행동만 보이는 활동 목록) 는 YJ 가 붙여 넣는다. 부모 앱 새 APK, 키즈 앱 새 빌드(수동).
- **s370 추가(같은 날)**: ① 서버(워커)를 새로 올리지 않아도 대화 칸이 처음부터 빈 자리를 채우도록 `ScreenCore.legacyChat` — 아래 고정 줄에 입력줄(key `khc`)이 있는데 `spacer.ffill` · `msg.fd` 가 없는 옛 서버 화면이면 파서가 제목줄 밑에 빈칸을 끼우고 말풍선에 오래된 순서 번호를 매긴다(서버가 이미 준 화면은 안 건드린다). 시험 3개(ScreenJvmTest). ② 키즈 앱: 자녀가 직접 누른 **재우기 · 공부 시키기 · 같이 놀기**도 부모 '뭐하니?' 에 나온다 — `Engine.kidEv` 허용 종류에 `psleep`/`pstudy`/`pplay` 추가, `setTm` 은 밥(`eat`)만 알리고(친구들 스스로의 공부·잠·놀기는 알리지 않음) 장면 친구 누르기(`pickFor`)와 홈의 같이 하기 단추(`groupSet`, 한꺼번에는 '친구들' 한 줄)에서 따로 알린다. 워커 `evText`: `psleep` '…를 재웠어요' · `pstudy` '…에게 공부를 시켰어요' · `pplay` '…를 놀게 했어요'(옛 종류 `play/study/sleep/poop` 는 계속 숨김).
- **s370 추가 2**: 허브 아래 고정 줄 모양을 워커(`hubScreen`)에서 바꿨다 — 제목 `가족 실시간 대화` 는 네모칸 **밖(위)** · 네모칸(panel) 안은 위 = 대화 내용(`spacer.ffill` + `msg.fd`, 남는 세로를 처음부터 다 차지 · 지난 글은 칸 안에서만 밀림) · 맨 아래 = 입력줄(`khc`) · `지난 대화 보기`(navrow)는 네모칸 **아래 밖**. 앱 코드는 그대로(ScreenJvmTest 에 이 모양의 채움·안쪽 밀림 시험 추가). 워커만 다시 붙여 넣으면 된다.

## s371 — 미션 승낙 · 완료 · 확인 흐름 (2026-11-01)
- **상태(quests.s, `fl=1` = 새 값)**: 0 대기 · 1 승낙(진행) · 2 완료 보고(확인 대기) · 3 종료 · 4 거절. 옛 값은 한 번 옮겼다(init 의 `UPDATE … WHERE fl=0`: 자녀 미션 0→1 · 1→2 · 2→3 / 부모님 미션 0→1 · 1→3). 새 행은 반드시 `fl=1` 로 넣는다.
- **자녀 미션(k='c', 부모 → 자녀)**: 부모가 보냄(`kq.send`, 스타 1~5) → 자녀 승낙/거절(`quest.accept:`/`quest.reject:`) → 자녀 완료(`quest.fin:`) → 부모 확인(`kq.ok`, 이때만 자녀에게 스타 지급 · `kq.redo` 는 2→1).
- **부모님 미션(k='p', 자녀 → 부모)**: 자녀가 보냄(`quest.send`, **한 번에 스타 50** — 보유 스타에서 대기 중인 것 몫(50×개수)을 뺀 값이 50 이상이어야 보낼 수 있음) → 부모 승낙(`kq.accept`: 자녀 스타 **50 차감**, 모자라면 승낙 취소하고 안내 · `takeStars` 가 0 아래로 못 내려가게 조건부 UPDATE) / 거절(`kq.reject`, 차감 없음) → 부모 완료(`kq.fin`) → 자녀 확인(`quest.confirm:`) → 종료.
- 모든 전이는 `WHERE s=<이전 상태>` 조건부 UPDATE 라 두 번 눌러도 한 번만 적용(중복 차감·지급 없음). 알림(푸시)은 상대에게 바로. 부모 화면(`questSheet`)·자녀 화면(`questScreen` + `btns` 단추)·허브의 '내가 할 일 N개' 는 모두 서버가 그린다(부모 앱 변경 없음). 키즈 앱은 `Engine` 에 4개 act(`quest.accept/reject/fin/confirm:`)만 추가(서버로 전달). 옛 키즈 앱의 `quest.done:`(자녀 완료) · `quest.pdone:`(→ 확인)은 호환.
- **시험**: node:sqlite 가짜 D1 로 27개(차감·예약 규칙·중복 눌림·거절·모자람·양쪽 흐름·화면 문구) + 옛 값 이전 5건. 실기기 확인 못 함. 워커는 YJ 가 붙여 넣는다(새 열 `fl` 은 자동으로 붙는다).

## s372 — 키즈 하단 탭 · 대화 박스 팝업 · 입력칸 키보드 (2026-11-01)
- 하단 탭 막대가 앱을 다시 켠 뒤 몇 초간 빈 띠(초록)로 보이던 것: 마지막으로 잘 받은 탭 막대 글을 설정 파일(`tabs.last|<탭>`)에 두고(`tabsLast`), 디스크 캐시를 못 읽었어도 곧바로 보인다(loadTabs · kidsTabsRedraw(Now)).
- 가족 실시간 대화: '지난 대화 보기' 줄 삭제 · 박스를 맨 아래까지(워커 panel pad 아래 6). 박스 전체를 누르면 `kc.open`(전체 대화 팝업, 위아래 밀기). 코어: `panel.act` 파싱 + 아래 고정 줄 누름 판정을 위에 그려진 것부터(입력·단추 우선). 옛 서버 화면은 `legacyNav` 가 줄을 없애고 박스에 같은 행동을 붙인다.
- 퀘스트 입력칸 키보드 사라짐: (1) ScreenView.syncEditor — 키보드로 팝업이 줄어 칸이 가려져도 손가락 뗀 지 2.5초 안이라고 편집을 끝내던 것을 칸을 다시 보이게 미는 것으로(막 시작한 뒤 3초까지는 기다렸다 재시도) (2) KidsHub 팝업 창 크기가 같으면 setAttributes 를 다시 부르지 않는다 (3) 키즈 앱 MainActivity.show — 치는 중 같은 화면이 오면 다시 그리지 않고, 다른 화면이 오면 새 입력칸에 포커스·커서·키보드를 되돌린다.
- 기기 미확인. 워커 재배포 + 부모 APK · 키즈 APK 설치 필요.

## s373 — 키즈 화면으로 켤 때 하단 탭 자리 초록 (2026-11-01)
- 원인: 오프닝(OpenView · 바닥색 slot.ground = #80AB7B)이 켤 때 전체 화면으로 얹히는데, 키즈 화면(KidsHub layer)이 그 위로 bringToFront 되며 탭 막대 자리(아래 56dp)만 덮지 않아 오프닝 바닥이 초록 띠로 비쳤다(탭 막대는 오프닝 아래라 안 보임). s372 의 마지막 탭 막대 즉시 표시는 이 원인이 아니었음(그대로 둠 — 무해).
- 수정: 키즈 화면으로 시작하는 경우(kidsStart) 오프닝을 건너뛴다.

## s374 (YJ: 키즈 밥·응가 대기 / 버튼 진동 / 장소 팝업 느림 / 미션 팝업 밀기)
- SceneHaptics: "tap"(12ms, 100) 추가 — 키즈 앱(Buzz.play "tap")과 부모 KidsHub(buzz 14ms)가 버튼 눌림마다 울린다.
- KidsHub.Host.onAction: 모든 call 눌림에 buzz. 장소 팝업: kpl.t/kpl.d 는 placeLocal() 이 시트 JSON 을 고쳐 통신 없이 바로 그림, kpl.cancel 은 즉시 닫기(닫히며 초안 버리기 전송), kpl.save 는 이름·요일이 갖춰지면 즉시 닫고 뒤에서 kpm(분)/kpd(요일 비트)와 함께 전송. 열림 폴백 450→220ms, 애니메이션 단축.
- kids-worker.js: kpl.save 가 f.kpm/f.kpd 를 받아 저장(없으면 서버 초안 값), kpl.new 는 초안을 다시 읽지 않고 바로 화면 반환, questSheet 의 제목·스타포인트·알약을 head(고정)로 옮김 — 밀기 연출은 head 아래(body)만 움직인다. 워커 재배포 필요.
- 시험: node test/shell_native.test.js (s374). 기기 미확인.

## s375 (YJ: 자녀 위치 점 · 지도 두 번 탭 · 키즈 전환 슬라이드)
- kids-worker.js: 자녀 위치/퀘스트/가족 실시간 대화 머리줄을 lth(점)+live 로 — 자녀 위치는 검정 점(#111111). 모두 뭐하니처럼 깜박인다.
- ScreenView: live 점이 한 화면에 여럿이면 점 자리 부분 갱신 대신 화면을 30fps 로 다시 그린다(liveN) · 색별 그라데이션 캐시. 끌 수 있는 지도(lp 가 있는 것)를 380ms 안에 두 번 탭하면 자녀 핀(m)으로 돌아온다(tmHome, ± 단추 자리는 제외).
- KidsHub: preload() — 앱 켠 뒤 2.5초 · 앱 앞으로 올 때 · 키즈 화면을 나갈 때 뒤에서 hub 화면을 받아 해석까지 해 둔다(45초 제한). open() 은 미리 받은 화면을 먼저 꽂고, 첫 프레임(preDraw)에 오른쪽→왼쪽 200ms 로 민다.
- 워커 재배포 필요(점). 기기 미확인.

## s376 (YJ: 키즈는 커뮤니티만 다녀오면 키보드가 계속 올라온다)
- 원인(코드 추적, 기기 미확인): ScreenView 의 입력칸 EditText(편집 칸 editor · 검색 칸 input)는 편집 때만 쓰는데 포커스를 받을 수 있는 채로 부모 틀에 붙어 있었다. 창에 포커스 가진 뷰가 없으면 안드로이드가 첫 입력칸에 포커스를 주고, 키즈 화면이 열려 있는 동안은 adjustResize(applyIme) 라 키보드가 저절로 뜬다. 커뮤니티(검색·채팅 입력)를 다녀오면 그 칸이 다시 보이며 포커스를 가져갔다.
- 수정: focusOk() — 입력칸은 만들 때 포커스 불가, 누른 순간(beginEdit · tapSearch)에만 가능, commitEdit · blurInput · hideInput 에서 다시 불가.
- 시험: shell_native s376.

## s377 (YJ: 홈에서 체크한 부분 활동을 최대 4줄 · 박스 크기 고정 · 위아래로 밀어 지난 글 보기)
- 키즈 확인 화면 '뭐하니?' 박스의 활동 기록을 pickl(plain:true) 로 바꿈 — 최대 4줄(vis)만 보이고 박스는 안 늘어난다. 처음엔 맨 아래(가장 최근)에서 시작, 위로 밀면 지난 활동(최대 50줄). 줄을 누르면 전체 기록 창(kd.open).
- ScreenCore: pickl 에 plain(글줄만 · 줄 높이 16~60 · size) · 줄 act 선택 · 줄 최대 60. ScreenView.drawPick: plain 은 카드 없이 글만(켜진 줄=굵게) · 맨 아래 따라가기(pickLastMax).
- 워커(kids-worker.js) 재배포 필요: EV_SHOW 50 · EV_VIS 4 · '지난 활동 보기' 줄 제거. 옛 앱은 카드형 줄로 보인다(행동 act 를 같이 보내 파싱은 된다).
- 시험: shell_native s377 + 검증기로 1·2·4·8·50 줄 높이 확인(4줄 이상은 같은 높이).

## s378 (YJ: 키즈 홈 아래 3칸을 글 수와 상관없이 고정 · 넘치면 칸 안에서 위아래로)
- ScreenCore.footGrow: 대화 칸(spacer ffill) 높이는 남는 세로를 다 쓰되 엔진이 준 `ffmax` 를 넘지 않는다(전에는 ffmax 를 읽기만 하고 안 썼다). 모자라는 화면에서는 남는 만큼.
- 워커(kids-worker.js hubScreen): 활동 칸 = 상태 글 정확히 2줄(한 줄씩 … 줄임, 3째 줄부터는 목록 맨 위 줄로) + 활동 4줄 pickl(글이 적으면 빈 줄로 채워 같은 높이) · 퀘스트 칸 스타포인트 글 한 줄 · 대화 칸 ffmax = CHAT_BOX(230dp).
- 옛 화면 보정(s370 shim)의 ffmax 는 0(=상한 없음)으로 — 옛 서버 화면은 예전처럼 남는 세로를 다 채운다. ffmax 0 = 상한 없음.
- 시험: shell_native s378 · ScreenJvmTest(ffmax=230 은 700/1200 화면에서 같은 높이, 기존 채움 시험은 ffmax 0). 옛 앱 + 새 워커는 대화 칸만 예전처럼 남는 세로를 다 쓴다.


## s379 (2026-11-02) — 실시간 없는 호선(인천1호선 등): 시각표 기준 고정 · 늦은 출발로 다음 도착 안 밀기 · 지난 역 시각 잠금 · 도착 20초 당김 (YJ)
- **증상(YJ 07:01)**: 인천1호선에서 신연수 07:01 도착인데 마커가 선학에 멈추고 신연수 도착이 07:02 로 밀렸다가 나중에 되돌아옴 · 도착 알람이 이미 내린 뒤에 울림. 실제 운행은 시각표(신연수 07:01 · 원인재 07:03)대로였다.
- **원인**: s322(문 열림 GPS 로 정차 연장) + s323(늦은 출발이면 그 구간 t1 을 같은 만큼 뒤로 밀기). 지하·고가 근처 위치가 역 250m 안에 오래 잡히면(최대 3분) 정차가 길어지고, 정차가 끝날 때 "출발이 늦었다"며 다음 도착과 하차 알람 시각까지 뒤로 밀렸다. 실시간 위치가 없는 노선은 이걸 바로잡을 기준(실시간)이 없어 시각표가 곧 기준이어야 한다.
- **규칙(엔진 · 자바 쌍둥이 동일)**: `rsNrtLeg`/`nrtLeg` = 달리는 구간의 도착 노드가 지하철이고 노선 이름이 실시간 표(`RS_SUBWAY_ID` · `RE_RT_LINES`)에 없으면 '실시간 없는 노선'. 이 구간에서는 ① 문 열림(`dw.h`)·속도(`dw.go`) 정차 연장 없음 — 정차는 시작 + 15초 ② 늦은 출발로 다음 도착을 밀지 않음(`st.dly` 안 만든다) ③ 문 열림으로 마커를 역에 다시 내리지 않음(`rsMkRelease` nrt). 서울 실시간 노선(1~9호선·경의중앙 등)은 s322/s323 그대로.
- **도착 20초 당김(`ride-eta` `nrtEarlySec: 20` · `RideEtaJ.nrtEarlySec`)**: 실시간 없는 노선 노드 중 가장 뒤 통과 증거(passes idx 최대)보다 뒤 역의 도착 시각(etaMs)을 20초 당긴다. 승차역·통과 증거가 있는 역·버스·도보·서울 실시간 노선은 그대로. 지금 계산 기준으로 매 걸음 같은 식(누적 없음). 하차 알람도 이 etaMs 를 보므로 20초 일찍 울린다.
- **지난(확정) 역 시각 잠금(`rsFreeze`/`freeze` · `st.fz{key,m,g}` → 입력 `ein.frozen` → `_reNrtFreeze`/`nrtFreeze`)**: GPS 영점(src 'gps')이 있는 역 이하(idx ≤ 가장 뒤 gps 통과)에서 도착 시각이 지금 이전인 역의 시각을 처음 본 값으로 고정. 뒤 역을 다시 맞춰도 바뀌지 않는다(그 역에 gps 통과가 새로 생기면 한 번만 실제 통과 시각으로 갱신). 증거 없이 시각표로만 지난 역은 잠그지 않는다(뒤 증거가 오면 바로잡을 수 있게).
- **시험**: `test/ride_dwell.test.js` — 옛 s321~s323 시험은 서울 실시간 노선('1호선')으로 옮겨 그대로 통과, s379 3건 추가(실시간 없는 노선: 문 열림 90초 GPS 에도 정차 안 늘림·다음 도착 안 밂 / 20초 당김 · 실시간 노선은 그대로 / 지난 역 시각 불변). 옛 시험(ride_eta·standby·alert·xfer_next·start_engine)은 `RIDE_ETA_DEFAULTS.nrtEarlySec = 0` 으로 시각표 그대로 시험. `test/ride_local.test.js`: eta 줄도 지금 서버 엔진으로 다시 계산해 자바와 비교(standby 791·eta 14·track 92·s336 58 모두 같음). Worker 번들은 `tools/engine/sync-module.js` 로 맞춤(`route-v2-2026-11-02s379`, **재배포 필요**).
- **한계 / 이어서**: 기기 미확인. GPS 영점이 시각표와 1~2분 안으로 어긋날 때 시각표 유지 · 2분 넘게 어긋나면 시각표 전진(YJ 규칙)은 기존 영점 보간(ride-eta level)·s334 `rsTlErr`(실시간 노선) 그대로라 이번엔 건드리지 않았다. 영점 정확도·반경 점검(`ride-track` zeroNearM 등)과 영점 신뢰 필터(정확도 80m · 신선도 · 같은 좌표 반복 제외)는 다음 후보.

## s380 (2026-11-02) — 도착 확정이 너무 빠름: 실시간 없는 호선 당김 20→10초 · 역 대기 15→18초 · GPS 영점 조임 (YJ, 22:03 동막)
- **증상(YJ 22:03)**: 인천1호선 동막 도착이 너무 빨리 확정됨. 요청: GPS 영점 재검토 · 도착시간 10초 미루기 · 역에 도착해 대기하는 시간 3초 늘리기.
- **도착 시각**: `ride-eta` `nrtEarlySec` 20 → **10초**(s379 의 실시간 없는 노선 당김; 자바 `RideEtaJ.nrtEarlySec`). `arriveEarlySec`(영점 뒤 중간역 5초)는 그대로.
- **역 대기**: `stopDwellSec`·`markerDwellSec` 15 → **18초**(`RideEtaJ` 같음), 대기 모드 `RS_DWELL_MS`/`RideStandbyJ.DWELL_MS` 15000 → 18000.
- **영점 재검토(`ride-track` `rtZeroStop` · `RideTrackJ`)**: 원인 후보 — 오차 반경(정확도)을 거리에서 전부 빼 주어(정확도 150m 좌표가 350m 밖에서도 '근처') 도착 확정이 일렀다. ① 거리에서 빼는 정확도는 `zeroAccCapM` **50m 까지만** ② 증거로 쓰는 정확도 상한 `zeroAccMaxM` 150 → **100m** ③ 중간 역 반경 `zeroNearM` 200 → **150m**(최종 목적지 250m 그대로). 통과 시각 보간(`rtPassTime`: 150m·정확도 100m·확인 20초)은 이미 보수적이라 그대로.
- **시험**: ride_eta 102 · ride_dwell 13 · ride_track 148(+정확도 캡·상한 2건) · ride_standby 117 · ride_local(track 줄도 지금 서버 엔진으로 다시 계산) 모두 통과. 워커 번들 `route-v2-2026-11-02s380`(**재배포 필요**).
- **한계**: 기기 미확인. 영점 반경을 줄이면 지하·고가에서 영점이 덜 잡힐 수 있다(그땐 시각표 기준으로 감 — 벌 없음).

## s381 (2026-11-02) — 오버레이 추천: 상품이면 버튼을 '상품 보기'로 (YJ)
- 오버레이/알림 추천 줄의 상품(쿠팡 등 `k:'shop'`) 버튼이 '<상품명 5자…> 보기'(예: '기모 융… 보기')로 잘려 보였다 → 상품이면 `engine/reco-text.js` 의 `go` 를 고정 **'상품 보기'** 로. 맛집·카페(`k:'food'|'cafe'`)는 그대로 '<가게 이름> 보기'(`rtxGoLabel`). 앱 코드 변경 없음(엔진이 준 글을 그린다).
- 시험: `reco_text` 89 · ride_standby 117 · ride_local 897 · hcards 78 통과. 워커 번들 `route-v2-2026-11-02s381`(**재배포 필요**, s380 영점·도착 변경도 같은 번들에 들어 있다). 기기 미확인.

## s382 (2026-11-02) — 키즈 확인 화면: 자녀가 여럿이면 좌우로 밀어 다음·이전 자녀 (YJ)
- **요청**: 자녀가 여러 명일 수 있으니 '쭈르 뭐하니?' 칸을 좌우로 밀면 2번째·3번째 자녀를 보고, 지도·'OO 뭐하니?'도 그 자녀 이름으로 바뀌게.
- **서버(`kids-worker.js` · 키즈 워커 — 파일로 전달, YJ 가 Cloudflare `gildongmu-kids` 에 붙여넣고 배포)**: `hubScreen` 이 자녀가 둘 이상이면 화면에 `sw:{k,l,r}` 를 담는다 — 왼쪽으로 밀면 다음 자녀(`kc.<다음 cid>`), 오른쪽으로 밀면 이전 자녀(끝에서 처음으로 돈다). 자녀 칩 줄(기존)은 그대로. `kc.<cid>` 는 이미 그 자녀의 확인 화면(지도 핀·이동 경로·'<이름> 뭐하니?'·퀘스트·대화)을 새로 만들어 준다 — 그래서 지도와 제목이 함께 바뀐다. 자녀가 한 명이면 `sw` 없음(밀기 안 씀).
- **앱(`KidsHub.java`)**: 확인 화면(`hubV`)에 `SwipeHost` — `dir == -1 ? swL : swR` 행동을 `Host.onAction` 으로 그대로 보낸다(미션 팝업과 같은 방식, 계산 없음) + `slideNext(dir)` 로 미끄러지는 그림. 밀기는 본문(활동·퀘스트·장소 칸)에서 시작한 몸짓만 — 위쪽 지도(머리 칸)·아래 대화 칸에서는 밀기가 아니라 지도 끌기·대화 스크롤 그대로. 현재 자녀는 `K_CID` 에 저장돼 이후 폴링·알림·대화가 같은 자녀를 따른다.
- **시험**: `shell_native` s382(소스 연결) · 키즈 서버 시험 하네스(자녀 3명: 각 화면의 sw 가 순환 — 1번 l→2번·r→3번, 3번 l→1번 · 제목이 '쭈르/뽀리/두두 뭐하니?' 로 바뀜) 통과. (`shell_native` 의 기존 2건 실패는 sparse checkout 으로 빌드 파일이 없어서 — 이번 변경과 무관.)
- **기기 미확인**. 서버 워커 재배포 + APK 재빌드 필요. 한계: 자녀가 한 명뿐이면 아무 일도 없다 · 밀어서 새 화면이 올 때까지(네트워크) 잠깐 걸린다.

## s383 — 버스 '주변 정류장' 새로고침은 정류장 목록을 다시 조회
- **요청**: 노선도 > 버스 > 주변 정류장에서 새로고침하면 주변 버스정류장을 다시 조회해 달라(원하는 정류장이 안 나오는 경우가 있음).
- **원인**: 새로고침(🔄 · 당겨서 · 📍)도 같은 칸(약 110m)의 정류장 목록을 기기 보관본(72시간 · 이웃 칸 빌려 쓰기 포함)과 서버 캐시(데이터센터 12시간 + KV 14일)에서 그대로 꺼내 썼다 — 한 번 빠진 정류장은 다시 조회해도 안 나왔다. 또 TAGO 가 정류장을 주면 우리 정류장 표(D1)는 아예 안 봤다.
- **앱(`MapCore`)**: `setBusLocFresh`(새로고침 전용)는 보관본으로 채운 목록을 비우고 `stopsFresh=true` — 요청 본문 `f.bus.nf=1`. 일반 `setBusLoc`(처음 열기 · 탭 전환)는 보관본을 그대로 써 빠르게 뜬다. 새로 받은 목록은 보관본을 덮어쓴다.
- **서버(`map-worker.js`)**: `nf=1` 이면 `mapSvOne0` 이 데이터센터 캐시·KV 를 건너뛰고 공공 API 에서 새로 받은 뒤 캐시·KV 를 새것으로 덮는다(도착정보 경로는 그대로).
- **엔진(`map.js mapBusStops`)**: TAGO 가 정류장을 줘도 D1(같은 TAGO 열쇠로 정규화됨)에 더 있으면 합쳐 보여 준다(같은 정류장은 하나로). 반경 300m · 최대 8곳 규칙은 그대로.
- **시험**: `map_server_fetch`(nf 우회 · 새 목록이 보관본이 됨 · TAGO+D1 합치기) · `ShellJvmTest`(새로고침은 보관본 안 씀 · 일반 설정은 씀) · `shell_native` s383. 워커 번들 `route-v2-2026-11-02s383`(s380·s381 포함).
- **공공 API 보호(YJ 지시: 평소엔 가진 데이터·서버 데이터를 쓰고, 빠졌다고 판단해 새로고침할 때만 다시 조회)**: 다시 조회하는 것은 주변 새로고침 단추(🔄·당기기·📍)뿐. 같은 칸을 1분 안에 또 누르면 방금 새로 받아 둔 보관본(`FRESH_GAP_MS`) · 즐겨찾기 새로고침 중 위치가 옮겨진 때·처음 열기·탭 전환·자동 갱신은 모두 보관본(도착정보만 새로).
- **🔄 단추 제거(YJ 지시)**: 버스 탭 위 토글 줄의 🔄 를 없앴다(`mapBusToggle` 의 `rf` 삭제) — 새로고침은 아래로 당기기(= `mp.rf`)만. 📍(내 위치)·즐겨찾기 흐름은 그대로.
- **기기 미확인**. 한계: 반경 300m 안 · 가까운 8곳까지만 · 공공 API 에 없는 정류장은 앱이 만들어 낼 수 없다. 워커 재배포 + APK 재빌드 필요.

## s384 — 키즈 탭 가족대화방(확장 팝업)을 카톡처럼 전체 화면으로
- **요청**: 가족대화방을 펼친 뒤 글자를 입력하면 키보드에 입력줄이 가려 글자가 안 보인다 → 카톡처럼 전체 화면 대화방으로.
- **원인**: `KidsHub.showSheet` 의 대화 팝업은 창 높이를 화면의 72%(아래 정렬)로 고정했다. 키보드가 올라오면 창이 줄지 않고 위로 밀려 맨 아래의 입력줄이 키보드 뒤로 숨었다.
- **고침(앱만, 서버 변경 없음)**: 대화방(`chat`)은 창을 화면 전체(MATCH_PARENT)로 · 흐림 없음 · 모서리 각짐(바탕 `R_BG`) · 맨 위에 '‹ 뒤로' 줄(누르면 닫힘 · 뒤로가기도 그대로) · `SOFT_INPUT_ADJUST_RESIZE` 로 키보드가 올라오면 창이 줄어 입력줄이 키보드 바로 위에 남는다 · 상태줄/키보드만큼은 인셋 리스너가 안쪽 여백으로(API30+ `systemBars|ime`, 이하 `getSystemWindowInset*`). 아래에서 올라오는 애니메이션·긴 대기(`startLoop("chat")`)·닫힐 때 허브 복귀는 그대로. 다른 팝업(미션·활동 기록 등)은 예전 가운데 카드 그대로.
- **시험**: `shell_native` s384(소스 연결). 안드로이드 계층은 이 환경에서 컴파일하지 못했다(android.jar 없음) — 빌드가 실패하면 `showSheet` 의 새 블록을 먼저 볼 것.
- **기기 미확인**. APK 재빌드 필요. 한계: 커뮤니티 탭의 가족대화(`kidfam`)·허브 안쪽 작은 입력칸은 이번에 안 건드렸다.

## s385 — 가족대화 읽음 표시(카톡의 '1') + 대화 알림 조건
- **요청**: 상대가 내 글을 읽었는지 확인(카톡처럼) · 부모앱/키즈앱 모두 가족대화방에 글이 올라오면 알림(카톡처럼).
- **서버(`kids-worker.js` — 파일로 전달, 붙여넣고 배포)**: 새 표 `chat_rd(cid, s, id)`(s = p 부모 · c 자녀, id = 어디까지 읽었나) · `markRd()`(바뀔 때만 `bump` → 서로 화면이 곧바로 갱신). **부모 읽음**: `/p/screen?v=chat|fam` · `/p/wait`(v=hub|chat|fam — 키즈 화면이 떠 있는 동안에만 거는 긴 대기) · `kc.open/kc.send/kf.send/kh.say`. 허브 미리 받기(`/p/screen?v=hub`)는 읽음이 아니다. **자녀 읽음**: `/c/wait` · `/c/screen` 의 `tab=chat&fg=1`(앱이 앞에서 대화 탭을 보는 중) · 자녀가 보낼 때. 화면: 내가 보낸 글에 상대가 아직 안 읽었으면 msg 노드에 `un`(부모 화면 `un:true` · 자녀 화면 `un:'1'`). 시험 `x/t_rd.mjs` 7/7(안 읽음 → fg 없으면 그대로 → 읽으면 사라짐 · 허브 미리 받기는 읽음 아님 · 부모 긴 대기는 읽음).
- **부모앱**: `ScreenCore` msg `un` → `Item.unW`(시각 앞 자리) · `ScreenView.drawMsg` 가 시각 앞에 노란 굵은 '1'. 허브 낙관적 말풍선도 `un`. 시험 `ScreenJvmTest`(un 이면 자리 · 높이 그대로) · `shell_native` s385.
- **알림**: 서버는 이미 `k:'chat'` FCM 을 보내고 있었다(토큰 등록 기기 다수 확인). 문제는 앱이 화면에 떠 있기만 하면 숨긴 것 — 이제 **키즈 화면(허브·대화방)을 실제로 보고 있을 때만** 숨긴다. 부모앱: `KidsPush.hub.viewing()`(= 키즈 탭 열림 && 일시정지 아님, 기존 `fg` 대체). 키즈앱: 대화 탭을 보는 중일 때만 숨김(`fg && tab=="chat"`). 다른 탭이거나 앱이 뒤에 있으면 알림이 온다. 알림을 누르면 키즈 화면이 열린다(기존).
- **키즈앱(`gildongmu-kids`)**: `Renderer.msg` 가 `un=1` 이면 시각 앞 노란 '1' · `Engine` 대기·폴링 URL 에 `fg=1`(앞에 있을 때만) · 방금 보낸 글(chatPatch)도 `un` · `Push` 숨김 조건.
- **기기 미확인**. 서버 워커 배포 + 부모앱·키즈앱 APK 재빌드 필요. 알림이 여전히 안 오면 Cloudflare `gildongmu-kids` 워커의 비밀값 `FCM_SA`(서비스 계정 JSON)·앱의 google-services.json·기기 알림 권한을 확인(서버·토큰은 정상). 한계: 배포 직후엔 기존 글이 양쪽 모두 '1'로 보이다가 상대가 대화방을 열면 사라진다.

## s388 — 혼잡도 카드: 제목이 겹친 채 멈추고 옆으로 밀어도 길동무 친구들이 안 나옴 (YJ)
- 증상(스크린샷): 제목 "혼잡도"와 "길동무 친구들(이동중)"이 반투명으로 겹쳐 있고 카드는 첫 쪽 그대로, 밀어도 안 넘어감.
- 원인 추정(기기 미확인): 둘째 쪽(객실 장면)을 처음 그릴 때 SceneDriver 오류 → ScreenView.sceneFailed=true 가 영영 켜짐. 그러면 pagerAt 이 null(밀기 불가) · drawPager 가 안 불려 pgStep 이 멈춰 쪽 위치(pgPos)가 중간(≈0.5)에 얼어붙고, 제목 섞는 비율(pgSceneShare)이 그 값을 그대로 읽어 두 글이 반투명으로 겹쳐 보임.
- 오류가 난 진짜 이유는 기기 로그가 없어 못 찾음. 단, 재현한 결함 하나: 탑승 엔진 pos.segs 는 환승 뒤·지난 구간(번호가 장면의 역 범위 밖)까지 80구간을 이어서 보내는데 SceneTrain.phase 가 그대로 써서 k 가 역 수 밖(예: 12)으로 나갔음 → 범위 안 구간만 쓰도록 거름(시험이 거름 없이는 실패).
- 고친 것(ScreenView): ① sceneFail() — 오류 때 쪽 위치를 첫 쪽으로 되돌리고(제목 겹침 불가) 1.5·3·4.5초 뒤 장면을 처음부터 다시 만들어 본다(최대 3번, 창에서 떨어지면 멈춤) ② 장면이 죽었으면 pgSceneShare()=0 ③ pgStep 을 drawAll 맨 앞에서 프레임당 한 번만(카드가 화면 밖이어도, 제목줄이 카드보다 먼저 그려져도 같은 값) ④ 제목은 차례로 바뀐다(0~½ 앞 글 사라짐, ½~1 뒤 글 나타남 — 한가운데에서도 두 글이 같이 안 보임) ⑤ 오류 문구는 Log.w("ScreenView","scene failed: …") 로 남김(adb logcat 으로 진짜 원인 확인 가능).
- 시험: test/scene_native.test.js(복구 규칙) · test/java/SceneJvmTest.java(범위 밖 구간이 섞인 시각표) 추가. 전체 통과. 안드로이드 계층은 여기서 컴파일 못 함 → 기기 미확인.
- 엔진 JS 는 안 바뀜(워커 재배포 불필요). 부모 앱 APK 만 다시 빌드.

## s389 — 키즈 노선도 탭(버스): 즐겨찾기·별명·갱신 박자 판단을 엔진으로 (개선 1번)
- **옮긴 것**: 이전엔 키즈 `MapPane` 이 ① 별을 누르면 목록에 넣을지/뺄지·12곳 상한 검사·안내 글 고르기 ② 별명 다듬기(공백·글자 수) ③ 확인 10초 · 20초 지나면 새로 받기 · 실패 땐 8초 앞당기기를 직접 판단했다. 이제 모두 엔진(`engine/map.js`)이 정한다.
- **엔진**: 요청 `f.bus.act` = `{k:'fv', stop:{…}}`(별 누름) | `{k:'al', id, t}`(별명 저장). `mapBusAct` 가 새 목록·별명을 만들어 같은 응답의 카드에도 바로 반영하고 `info.edit = {fav, al, msg}` 로 돌려준다(msg = 추가/해제/최대 12개 안내). `info.poll = {tick:10000, stale:20000, retry:8000}`(MAP_POLL). act 가 없으면 edit 도 없다.
- **키즈 앱**: 눌린 정류장/쓴 글을 `pendAct` 로 한 번만 실어 보내고, 돌려받은 `info.edit` 를 저장(응답이 늦어 화면에 못 그려도 저장은 한다)·`msg` 만 토스트, 박자는 `info.poll` 값. 앱에서 목록 넣고 빼기·상한·안내 글·20000/12000 같은 상수가 사라졌다. 끌어서 바꾼 순서(ord)는 보기 쪽이 알려 주는 입력이라 그대로 두고, 검증(60개·64자)은 엔진.
- **시험**: `test/map_engine.test.js` s389 10건(박자 · 추가/해제/가득 · 이상한 정류장 · 별명 다듬기/삭제 · 모르는 동작 · 같은 응답 카드 반영). 244 통과. 워커 번들 `route-v2-2026-11-03s389` 동기화(`engine/route-v2-worker.ascii.js` 맵 엔진 구간 통째 교체).
- **⚠ 워커 재배포 필요**(Cloudflare 에 route-v2-worker.ascii.js 다시 붙여넣기) · 키즈 APK 재빌드. 워커를 먼저 올려야 별 누름이 먹는다(옛 워커는 act 를 모르므로 별이 안 바뀐다). 기기 미확인.

### s389 (이어서) — 개선 3번: 계산 ↔ 그림 경계 자동 시험
- `test/boundary_native.test.js` 신설(42건). ① 그림 클래스(ScreenView · SceneDriver · AndroidCv · MetroRenderer/MapView · RunnerArt · OpenView · PlayView · RsSheetView · ShareAnim · SceneCv)는 시드 없는 무작위 · SharedPreferences · 직접 네트워크를 쓰지 않는다 ② 계산 클래스 42개(*Core · Scene 계산 · Chars)는 android/Handler/Looper/Context 를 모른다 ③ 앱 어디서든 시드 없는 무작위는 허용 목록에서만 ④ 허용 목록이 낡으면(사라진 예외) 실패. 예외는 이유와 함께 파일 안에 적혀 있다: ScreenView 이미지 내려받기 · PlayView/SceneDriver 난수 공급기 · HcardsCore(AI 문구 씨앗을 엔진에 넘김) · NetPost/ShellActivity(재시도 간격 흔들기) · WidgetCore(위젯 접착).
- 이 점검으로 찾아 고친 것: ScreenView 로딩 캐릭터 고르기가 `Math.random()` 을 직접 뽑던 것 → `RunnerCore.unit(시각)`(같은 시각이면 같은 값). ShellJvmTest 에 1건.
- 일부러 남긴 것(예외 목록에 이유 기록): PlayView·SceneDriver 가 난수 공급기(`new Random()`)를 코어에 꽂아 준다 — 값을 쓰는 규칙은 코어. 더 줄이려면 코어가 시드를 엔진에서 받게 바꿔야 한다.

## s390 — CI 복구: 안드로이드 컴파일 깨짐(s383 이후 CI 실패 전부)의 원인과 재발 방지
- **원인**: `ShellActivity.java` R_BUS_REF(즐겨찾기 새로고침 위치 재확인) 줄에서 s383 때 넣은 한 줄 뒤 주석(`// s383: …`)이 같은 줄의 `loadMapBody(body, true); }` 를 주석으로 삼켜 `fix()` 가 닫히지 않았다 → 진짜 android.jar 컴파일(shell_native 의 '안드로이드 계층' 시험)만 실패(JVM 시험·로컬은 android.jar 가 없어 건너뛰므로 통과로 보였다). 그 결과 `build` 잡(APK)이 #817 부터 한 번도 돌지 않았다.
- **고침**: 주석을 윗줄로 올리고 코드는 그대로(`fix` 가 위치를 옮겼으면 `setBusLoc` 후 `loadMapBody`). 즐겨찾기 새로고침 동작은 s383 설계 그대로.
- **재발 방지**: `test/boundary_native.test.js` ⑤ — 모든 자바 파일의 `{ } ( ) [ ]` 개수를 문자열·주석을 뺀 뒤 센다. 같은 사고를 일부러 되살려 시험이 잡는 것을 확인(43 통과). 키즈 저장소 자바도 같은 점검에서 이상 없음.
- **CI 로그**: `.github/workflows/build-shell.yml` — 시험이 실패하면 로그 맨 끝 `===== 실패 요약 =====` 에 실패한 시험과 이유(컴파일 오류 줄 포함)를 다시 찍는다(앞부분이 잘려 안 보이던 문제).
- **기기 미확인**: 앱 쪽 동작은 CI(android.jar 컴파일) 통과 뒤 APK 로 확인해야 한다.

## s393 — 키즈 탭 실시간 따라가기: 점이 부드럽게 움직이고 지도가 따라가며 가는 방향 화살표(북쪽 고정)
- **엔진 약속(키즈 엔진 `kids-worker.js`)**: `tmap` 에 `fol:1`(따라가기), 핀에 `h`(가는 방향 · 도 · 북쪽 0 · 시계 방향, 없으면 생략)를 줄 수 있다. 계산은 모두 엔진이 하고 앱은 그리기만 한다.
- **ScreenCore**: `tmap.fol` → `Item.fol` · 핀 `h`(−1~359) → 핀 글 8번째 칸(`la,lo,k,n,name,v,g,h`). 옛 엔진(필드 없음)은 그대로 동작.
- **TileMapCore**: `Pin.h`(기본 −1) · `parsePins` 가 8번째 칸을 읽는다(범위 밖/숫자 아님은 −1).
- **TileMapArt**: 내 위치 점(`m`)에 `h ≥ 0` 이면 점 둘레에 작은 화살표(흰 테두리 + 주황, `drawMe`). 지도는 회전하지 않는다.
- **ScreenView 따라가기**: `fol` 지도에서 값(핀 · 걷는 길)이 바뀌어도 다시 맞추지(fit) 않고 `tmFollowUpdate` — 줌과 손으로 옮긴 자리를 지키며 내 위치 점만 지금 보이는 자리에서 새 자리로 보고 간격(0.7~3초)만큼 천천히 옮긴다(`tmFolRun` 33ms 반복). 그동안 카메라도 점을 따라간다(`setCamera`). 손으로 지도를 60px 넘게 옮기면 10초 동안은 따라가지 않는다(`vecCamera` 가 감지). `fol` 이 처음 오면 점이 가운데 · 17 배율. 화면에서 떨어지면(`onDetachedFromWindow`) 반복을 멈춘다.
- **한계 · 기기 미확인**: 안드로이드 계층은 여기서 컴파일하지 못했다(괄호 균형 시험 통과, CI android.jar 컴파일 확인 필요). MapLibre 카메라를 33ms 마다 `setCamera` 하는 부하 · 손으로 옮김 감지 임계값(60px)은 기기에서 봐야 한다. 화살표 크기(점 둘레 20dp)도 실제 화면에서 확인.
- **시험**: 키즈 저장소 `test/watch.test.mjs` 가 엔진 쪽(보는 중 · 방향 · 따라가기)을 시험하고, 실제 `ScreenCore.load` + `TileMapCore.parsePins` 로 `fol` · `h` 해석을 확인했다(JVM).

## s397 (2026-11-03) — 장소 등록 팝업이 두 번 열리고 취소가 느리던 것
- 원인(영상): ① `KidsHub.kindOf` 가 `kidreg`·`kidrt` 를 모르고 "link" 로 돌려줘서, 미리 띄운 팝업(종류 link)에 서버 답(`sheet:"ev"`)이 오면 종류가 달라 팝업을 닫고 새로 열었다(화면이 다시 열리는 것처럼 보임). ② `kpg.cancel` 은 서버 답이 올 때까지 안 닫혔다(약 1.5초).
- 고침(KidsHub.java): `kindOf` 가 `kidreg`·`kidrt` 도 "ev" 로 돌려준다 · `kpg.cancel` 은 누르자마자 `closeSheet(false)` 하고 서버 알림은 뒤에서 보낸다 · `.cancel` 답의 `close` 는 무시한다(그 사이 새로 연 팝업을 닫지 않게).
- 한계: 안드로이드 계층은 CI 컴파일로만 확인. 기기 체감은 미확인.

## s399 (2026-11-03) — 키즈 긴급 호출 알림(부모 쪽)
- `KidsPush`: 푸시 k=sos 는 키즈 화면을 보고 있어도 숨기지 않고, 전용 채널 `kids_sos`(알람 용도 소리 · 긴 진동 · CATEGORY_ALARM)로 알린다. 카드 · 버튼 · 판단은 모두 키즈 서버(`/p/screen` 의 맨 위 카드, `kx.ack`/`kx.done`)가 그린다 — 자세한 것은 gildongmu-kids HANDOFF s399.

## s401 (2026-11-03) — 장소 등록 · 등록한 장소 두 단추
- 키즈 허브 "뭐하니?" 칸 맨 아래 한 줄이 두 단추로: 왼쪽 "+ 장소 등록"(`kpg.open`) · 오른쪽 "등록한 장소 N"(`kps.open`). 펼쳐 있던 "등록한 장소" 목록 칸은 없애고 팝업(`kidpls`)으로 옮겼다. `KidsHub.kindOf` 가 `kidpls` 도 "ev" 로 돌려준다(미리 띄운 팝업과 서버 답의 종류가 같아야 팝업이 다시 열리지 않는다).

## s402 (2026-11-03) — 키즈 허브 지도가 튀는 것
- `ScreenView.drawTmap`: 자녀 점이 있는 `lp` 지도는 장소 핀이 그대로면(`tmPlacesSame`) 시점을 새로 맞추지 않고 점만 옮긴다. 따라가기(fol)가 꺼졌다 켜질 때 시점이 건너뛰던 것을 고침(켜질 때는 점 쪽으로 미끄러짐 · 손으로 옮기는 중이면 그대로). `tmFol`=살아 있는 지도 · `tmFolCam`=카메라 따라가기 · `vecCamera` 의 손으로 옮김 판정은 `tmFolCam` 일 때만.
- 서버 쪽 원인(튄 위치 거르기)은 키즈 저장소 HANDOFF s402. **기기 미확인.**

## s403 (2026-11-03) — '길동무 키즈 연결' 팝업이 늦게 뜨는 것
- 원인: 연결 전 처음 누르면 저장해 둔 팝업이 없어 `ensureReg`(/reg) → `/p/act kl.open` 두 번의 통신이 끝나야 떴다(영상에서 8초). 이미 한 번 열어 본 뒤에는 저장해 둔 화면이 바로 뜬다(그대로).
- 고침: `KidsHub.LINK_SEED` — 서버 `linkSheet`(자녀 없음 · 내 이름 비어 있음)와 같은 화면을 앱에 넣어 두고, 연결 전 + 저장본 없음 + `kl.open` 일 때 통신 없이 바로 띄움. 서버 답이 오면 그 화면으로 바뀜(기존 동작). 연결 전에는 통신 0 원칙은 그대로(누른 뒤에만 통신).
- 서버 `linkSheet` 모양을 바꾸면 LINK_SEED 도 다시 뽑을 것(kids 저장소 `kids-worker.js` 로 `kl.open` 응답을 받아 붙여 넣는다). **기기 미확인.**

## s404 (2026-11-03) — 뽀푸 떨어뜨리기: 노란 별빛 ✨ 연출
- 요청: 뽀푸를 잡았다 놓으면 공중에서 노란 별빛이 몸을 감싸고 → 땅에 닿는 순간 별빛이 흩어지고 → 빛이 다시 모여 뽀푸가 되고 → 뽀푸가 웃는다. 별빛은 ✨ 모양으로 반짝. 계산은 엔진, 앱은 그림만.
- 엔진: `SCENE_LAND.ppopu` = `"star"`(예전 `pose` 는 앱에 남겨 둠 — 옛 워커 응답이 와도 그대로 그려진다). `engine/scene.js` + `engine/route-v2-worker.ascii.js`. **워커 배포 필요**(키즈 앱도 같은 장면 엔진을 쓴다).
- 앱(그림만): `SceneCore.fallStep` star 갈래(느긋하게 낙하·웃는 칸 15) · `starLight()`(a.sl 1 감쌈 / 2 흩어짐 / 3 다시 모임 / 4 여운, a.slU 진행 — 무작위 없이 황금각으로 별 위치 고정) · `SceneArt.sparkle`(오목한 4갈래 ✨ + 금빛 그라데이션 + 흰 심지 + 번짐)·`halo` · 입자 `gold` · `SceneActs L_star`(3.9초: 닿자마자 몸이 빛으로 풀림 → 흩어짐 0.75초 → 모임 0.9초 → 몸이 되살아나며 살짝 넘치게 커졌다 자리잡음 → 웃는 칸 15·7·0·1·8 돌려가며 "히히~" + 콩콩 + 여운 ✨).
- 몸 그림은 기존 3D 렌더 시트(`ppopu_act` 웃는 칸) 그대로 — 별빛은 기기 해상도 그대로 그리는 벡터(그라데이션 입체감). 새로 렌더한 3D 시트는 없음(Blender 없음).
- 시험: scene_engine 20 · scene_native 9(뽀푸 별빛 순서·몸 사라졌다 돌아옴·상태 풀림) · JVM 필름스트립으로 눈으로 확인. **기기 미확인.**

## s405 (2026-11-03) — 키즈탭 첫 진입 즉시 · 보호자 확인/자녀 호출 가운데 팝업 · 누르면 바로 닫힘 (앱 쪽, 서버는 gildongmu-kids s415)
- `KidsHub`: `GD_SEED`(처음 보호자 확인 팝업 시드) · `K_GD`(확인했다고 기억) · 연결 직후 `preload()` · `putScreen`/`take`/`preload` 가 `kidgd`(→ 가운데 팝업 kind `gd`)와 `pop`(→ `syncCallPop`/`showCallPop`/`callPopJson` — 그리기만) 처리 · `onCallPush`(FCM, 앱이 앞에 있으면 어느 탭이든 팝업) · `popFromIntent`(알림 탭) · `kg.ok`/`kx.ack`/`kx.done` 은 누르자마자 팝업을 닫고 서버엔 뒤에서 · `kx.open` 은 받아 둔 값으로 통신 없이.
- `KidsPush.onMessageReceived`: 호출 푸시는 팝업이 떴으면 알림 생략(긴급 제외) · 알림 탭 extra `kids_pop` → `ShellActivity.kidsPushLaunch` 가 `popFromIntent`.
- **안드로이드 계층은 이 PC 에 android.jar 가 없어 CI 컴파일로만 확인. 기기 미확인.**

## s406 (2026-11-03) — 설정 개편: 알림 설정 · 편의 기능 팝업 + 길동무 키즈 탭(팝업) + 자녀 마커 사진 변경 (서버는 gildongmu-kids s416)
- **엔진 `settings.js`**: 새 하위 화면 `notif`(알림 알약 3개 + **하차 7분 전 추천** 시험·상태 줄)와 `conv`(캐릭터 시계 위젯 줄 · **다른 앱 위에 표시** 알약 · **백그라운드 유지** 알약(`bg`, 켜짐=배터리 최적화 제외) · 갤럭시면 절전 제외 줄 · **안내 정확도 향상** 알약) — 둘 다 가운데 팝업, 위 뒤로 줄 없이 [닫기]. 첫 화면은 `f.pgs` 에 `notif`·`conv` 가 있으면(새 앱) "알림 · 편의 기능" 패널 줄 둘만 남기고 알림 알약·갤럭시·정확도·위젯·하차·오버레이 카드를 팝업으로 옮긴다(옛 앱은 예전 긴 화면 그대로). 출퇴근 브리핑 · 개발자 도구 · 테마 · 약관은 첫 화면에 그대로. 사실(f)에 `ig`(배터리 최적화 제외) · `gr`(오버레이 허용) · `sup` 추가.
- **앱**: `ShellCore.popFacts`(팝업용 작은 사실) · `isMenuPage` · `routePage` 의 notif/conv 분기(`PG_SUB`=하위 화면 열기, `PG_BATOFF`=끄기는 앱 정보로) · `ShellActivity.openSetPage(page, back)` — 팝업에서 연 위젯/하차/갤럭시 절전 화면은 [뒤로]에서 그 팝업으로 돌아온다(`setBack`). 팝업은 바깥을 눌러도 닫힌다.
- **마커 사진(키즈)**: `MarkerCropCore`(순수: 동그라미가 사진 안에만 있게 끌기·확대 제한) · `MarkerCropDialog`(사진 위 동그라미, 끌기 + 두 손가락 확대, [취소][적용]) · `MarkerPhoto`(`files/markers/<열쇠>.png` 160px 동그란 그림 + 메모리 캐시 — 이 폰에만 저장, 서버로 안 보냄) · `TileMapArt.drawMePhoto`(핀 `g="kid.<열쇠>"` 인 내 핀 'm' 만 사진으로: 퍼지는 고리 · 흰 테두리 · 방향 화살표). `KidsHub`: `km.pick`(ACTION_GET_CONTENT) · `km.clr` · `onPick` ← `ShellActivity.onActivityResult` · 설정 줄은 `/p/setrow?kn=1` 로 받아 새 레이아웃.
- 시험: settings_engine 292(팝업·메뉴·옛 앱) · shell_native 119(JVM: 팝업 routePage · 자르기 계산) · 새 팝업 JSON 을 실제 ScreenCore 검증기에 넣어 전부 통과. **안드로이드 계층(사진 고르기·자르기 화면·지도 그리기)은 CI 컴파일로만 확인, 기기 미확인. 워커 두 개(route-v2 · kids) 배포 필요.**

## s407 (2026-11-04) — 부모 앱 키즈 알림: 진동 + 알림음 확실히 (가족대화 포함, 자녀 앱은 gildongmu-kids s417)
- `KidsPush`: 채널 `kids_alert2`(기기 알림음 + 진동 0.3초×3 + 잠금화면 표시, 옛 `kids_push` 삭제) · 카드를 숨기던 두 경우(키즈 화면을 보는 중 · 호출 팝업으로 보여 준 때)에도 `cue()` 로 진동 + 알림음. 긴급(sos) 채널은 그대로(알람음). **기기 미확인.**

## s408 (2026-11-04) — 설정 순서 · 아이디 안내 글 이동
- 새 앱(pgs 에 notif · conv) 설정 순서: 커뮤니티 아이디 → 출퇴근 브리핑 알림 → 테마 설정 → 알림 · 편의 기능 → 길동무 키즈(앱이 끼움) → 개발자 도구 → 약관 및 정책. 옛 앱은 예전 순서.
- "아이디는 기기에만 저장됩니다" 를 카드 아래 안내 글에서 제목 옆 작은 회색 글(row 의 오른쪽 칸 · 오른쪽 정렬 10.5)로. row 는 같은 폭 칸이라 아주 좁은 폰에선 두 줄로 접힐 수 있다.
- `ScreenCore.settingsExtra`(키즈 줄)는 '개발자 도구' 카드 바로 위에(없으면 '약관 및 정책' 위). 시험 settings_engine 295. **워커(route-v2) 배포 필요, 기기 미확인.**

## s409 (2026-11-04) — 장소 등록 팝업 속도(앱 쪽)
- 영상 분석: 주소 찾기 때 팝업이 닫혔다 빈 채로 다시 열리던 건, `kpg.open` 답이 늦어 서버에 초안이 없을 때 `kpg.find` 가 `{close:true}` 를 받고, 그 뒤 늦게 온 열기 답이 빈 팝업을 다시 띄운 것. 고침: 서버가 초안이 없어도 그 자리에서 만들고(kids s419), 앱은 이미 글을 쓰고 있으면 늦은 열기 답으로 덮지 않는다(`lateOpen`).
- `KidsHub.regFast`: 주소 찾기 = 누르자마자 단추가 "찾는 중…"(연타는 2.5초 한 번, 못 찾고 끝나면 `finally` 에서 되돌림) · 결과 고르기 = 서버 없이 앱이 지도 점 · 이름 칸 · 위치 글을 고치고 `kpg.sv` 로 저장만 뒤에서 · 등록 = 이름이 있으면 바로 닫고 지도 좌표(`la,lo`)를 같이 보내 뒤에서 저장, 안내는 끝나면 note.
- 열기 답이 `close`+`notice` 일 때(장소 가득) 팝업을 닫은 뒤 note 로 안내. 시험 shell_native 120. **기기 미확인(자바는 CI 에서만 컴파일).**

## s410 (2026-11-04) — 장소 등록: 지도를 눌러 위치 지정
- 고정 지도(tmap, live 아님)에 `act:{call kpg.map}` 가 있으면 한 번 누른 자리의 위도·경도를 `위도|경도|` 로 t 에 실어 보낸다(`ScreenView.tmPickAt`, `tmView.toLatLng`). 점 · 이름 칸 · "위치 …" 글은 앱이 바로 고치고(`regFast` 결과 고르기와 같은 길) 저장만 `kpg.sv` 로 뒤에서.
- text 노드에 `cc`(CSS 색) 추가 — 옛 앱은 모르는 열쇠라 무시하고 `color` 로 그린다(파싱 오류 없음). 시험 shell_native 121. **기기 미확인(자바는 CI 에서만 컴파일). 지도는 고정이라 끌기 · 확대는 없다 — 누른 자리 그대로 점이 옮겨 가고 지도는 그 점 가운데로 다시 맞춰진다.**

## s411 (2026-11-04) — 지난 경로 고르기 속도(앱 쪽)
- 영상: 지난 경로를 고르면 서버가 허브 화면을 다 만들어 돌려줄 때까지(1~2초) 팝업이 그대로 남고, 허브가 다시 그려지는 동안에도 팝업이 위에 남아 보였다.
- 고침: `kr.<id>` 를 누르면 즉시 팝업을 닫고(`closeSheet(true)` — 긴 대기를 다시 걸지 않아 옛 허브가 끼어들지 않는다) 키즈 화면 위에 "경로를 불러오는 중이에요…"(note). `kr.live`(실시간으로 돌아가기)도 같은 즉시 안내. 답이 오면 안내를 걷고, `close` 와 허브 화면이 같이 오면 허브를 그리기 전에 팝업부터 걷는다(`wasShown`). 시험 shell_native 122. **기기 미확인.**

## s412 (2026-11-04) — 자녀가 꾸민 길동무 친구들이 부모 홈 장면에 그대로 (연동된 부모만)
- 요청: 자녀가 연동된 사람은 홈 "길동무 친구들"이 자녀가 키즈 앱에서 꾸민 모습(모자 · 옷 · 소지품)으로 보이게, 버벅임 없이 즉시.
- 길: 자녀 앱이 꾸민 모습(`Dress.export` 에서 고른 친구 · 탭을 뺀 글)을 `POST /c/wear` 로 올린다(멈춘 뒤 1.2초에 한 번, 못 올리면 10초 간격 재시도, 앱 켠 뒤 한 번) → 엔진이 `wear` 표에 저장하고 연결된 부모에게 **조용한 푸시**(`k:'wear'`, 알림 카드 없음) → `KidsPush` 가 앱이 떠 있으면 `KidsHub.onWearPush`(보고 있는 자녀 것만), 꺼져 있으면 폰 저장(`kid.wear`)에 적어 둔다. 앱을 켤 때마다 하던 `/p/setrow?kn=1&cid=` 한 번의 통신에도 `w` 가 실려 와 놓친 것을 메운다. 연결이 끊기면 빈 글로 원래 친구들.
- 즉시 · 끊김 없음: 폰에 남긴 글(`kid.wear`)로 켜자마자 입은 모습이 나온다(통신을 기다리지 않음). 큰 시트는 뒤 스레드(`FriendWear` 단일 실행기)에서만 읽고, 도감 시트(9MB)는 필요한 칸(192px)만 오려 쓴 뒤 바로 버려 여덟이 모여도 메모리가 넘치지 않는다. 구운 옷 시트(`wear/<친구>_g<n>.webp`)가 읽히기 전에는 그림 문장(`FriendArt`)으로 먼저 그린다. 입은 게 없으면 `draw` 가 첫 줄에서 지나간다.
- 계산은 엔진: 자리 · 크기 · 줄 단위 입히기 · 모자 기울기 · 소지품 둥실거림은 도감 엔진(`FriendWardrobe` — 키즈 `Wardrobe` 의 복사본)이 계산하고 `FriendWear` 는 붓질만 한다. 두덩이 새 모자를 쓰면 안전모 없는 시트(`dudung_nh` · `dudung_act_nh`).
- 장면 연결: `SceneCore.WEAR_HOOK`(기본 null · 키즈 앱이 쓰는 같은 파일이라 부모 전용 클래스를 모른다). `drawActor` 의 몸 그리는 줄 바로 뒤에서 부른다(키즈 앱이 붙이는 자리 문장은 그대로).
- 앱 크기: 입을 것 시트 193개(약 16MB)를 `shell-android/app/src/main/assets/wear/` 에 넣었다(키즈 앱 것과 같은 파일). **APK 약 16MB 커짐.**
- 시험 shell_native 123(새 s412) · 키즈 wear 12. **기기 미확인(자바는 CI 에서만 컴파일). 엔진(kids-worker.ascii.js) 배포 + 부모 · 키즈 앱 새로 설치 필요.** 자녀가 새 키즈 앱을 켜야 처음 모습이 올라간다.

## s413 (2026-11-04) — 통신이 끊겼을 때 재시도 간격(부하 대비)
- `KidsHub.backoffMs`: 처음 두 번 0.5초 · 1초(예전 그대로), 길게 끊기면 최대 12초까지 늘리고 기기마다 흩는다 — 서버가 살아날 때 한꺼번에 몰리지 않게. 정상일 때 속도는 그대로. 시험 shell_native 124. **기기 미확인.**

## s414 (2026-11-04) — 부모 앱: 서버 초인종(WebSocket) 만들어 두고 **꺼 둠**
- 키즈 서버(s427)가 허락(응답 `ws:1`)한 가족에게만 쓴다. 서버가 꺼 두면(기본) 요청이 예전과 똑같고 긴 대기 그대로 — 속도 · 동작 변화 없음.
- `Door`(자녀 앱과 같은 클래스: OkHttp WebSocket · 울림 횟수 · 5번 연속 실패면 10분 쉼) + `KidsHub`: 허브/대화/미션 루프(`startLoop`)와 가족대화(`startFam`)가 힌트가 있고 연결돼 있으면 `nw=1`(붙들지 않는 요청)로 부르고, 바뀐 게 없으면(`same:1`) 울릴 때까지 쉰다 — **허브 화면은 20초**(서버가 '보는 중' 표시를 40초 안에 받아야 자녀 위치 보고가 촘촘해진다), 그 외 45초. `pause()` 에서 연결을 닫고 `stopLoop()` 은 기다리던 것을 깨운다. 재시도 흩뿌림은 `SystemClock.elapsedRealtime()`(무작위 금지).
- `shell-android/app/build.gradle` 에 okhttp 4.12.0(지도 엔진 MapLibre 가 이미 OkHttp 를 쓴다 · proguard 는 이미 `-dontwarn okhttp3.**`).
- 시험 shell_native 125(새 s426: 힌트 없으면 요청 동일 · nw 조건 · 닫기 · 20초). **기기 미확인 · 자바는 CI 에서만 컴파일(스텁 OkHttp 로 Door 만 JVM 에서 컴파일 · 동작 13건 확인).** 켜는 방법 · 되돌리기는 키즈 HANDOFF s427.

## s415 (2026-11-04) — 초인종 기다리는 시간은 서버가 준 wa 를 따른다
- `KidsHub`: 허브 화면 20초 · 그 밖 45초를 앱이 정하던 것을 서버 응답의 `wa` 로 바꿨다(없으면 45초). `Door.await` 는 5초~2분으로 묶는다. 서버 `WATCH_MS` 가 바뀌어도 앱을 고칠 필요가 없다. 시험 shell_native 125. **기기 미확인.**

## s417 (2026-11-04) — 구독 결제 문(BillingGate, 서버가 켜기 전까지 쓰이지 않음)
- 서버(gildongmu-kids s431)가 구독이 필요한 부모에게 `kidpay` 화면을 보낼 때만 쓰인다. 서버 `BILLING_MODE` 기본 꺼짐 → 그 화면이 오지 않으므로 이 앱에서는 결제 코드가 실행되지 않는다(개발·시험에 결제 불필요).
- `BillingGate.java`(Play Billing 8.3.0): 단추 `sub.buy`(id=상품 · t=요금제) · `sub.restore` 를 `KidsHub.Host.onAction` 이 가로채 **처음 누를 때에야** 결제에 연결한다(앱 시작 속도 그대로). 14일 무료 체험이 있는 혜택을 먼저 고른다. 결제가 끝나면(PURCHASED) 구매 토큰을 `POST /p/sub` 로 서버에 보내고, 서버가 구글에 직접 확인해 `sub:1` 을 줄 때만 '구독이 시작됐어요' + 허브를 다시 받는다. acknowledge 도 서버가 한다.
- 시험용 스텁 `test/java/billing-stubs`(CI 컴파일용 — 진짜 라이브러리가 아님). 의존성 `com.android.billingclient:billing:8.3.0`(2026-08-31부터 8 이상 필수; 9 는 targetSdk 35 요구라 보류). 시험 shell_native 127.
- **진짜 라이브러리 컴파일은 CI(gradle)에서만 확인. 결제 동작은 Play Console 에 앱·구독 상품을 올린 뒤 라이선스 테스터로 확인해야 한다. 기기 미확인.**

## s416 (2026-11-04) — 보호자 확인 팝업에 처리방침·이용약관 보기
- 서버 `gdScreen` 에 두 버튼(`a:'open'`, 키즈 서버 `/legal/privacy` · `/legal/terms`)이 생겨 시드(`GD_SEED`)를 다시 뽑아 넣었다(`gdseed` 시험이 두 글이 같은지 본다). `KidsHub.Host.onAction` 이 `open` 동작을 `ShellCore.linkOk`(http/https) 를 통과한 주소만 `ACTION_VIEW` 로 연다. 시험 shell_native 126. **기기 미확인.**

## s432 (2026-11-04) 계획한 승차역 대신 앞 역에서 기다리는 경우 (YJ: 다른 버스로 지식정보단지가 아닌 테크노파크에 먼저 와서 대기 — 탑승 버튼도 시각 갱신도 없었다)
- **원인**: 아직 안 탄 지하철 구간의 승차역은 경로에 적힌 한 역(지식정보단지)뿐이라, 같은 노선 앞 역(테크노파크)에 서 있으면 ① 위치 재동기가 그 역을 '지나감'으로 적어 탑승 전인데 탄 것으로 처리 ② 환승 대기(rsXwait)는 계획 승차역만 보므로 탑승 버튼 · 시각표 · 도착 시각이 안 나왔다.
- **조치**: `engine/ride-standby.js` `rsSkipAhead` — 안 탄 지하철 구간의 승차역 뒤 · 내릴 역 앞 역에서 45초↑ 걷는 속도 이하로 머물면(60초 창 3점↑, 모든 점 150m 안, 순속도 2m/s 이하) `eta.skipBd={from,to,at}` 로 승차역을 옮긴다. `rsLegsOf` 가 그 구간 승차 노드를 to 로 바꾸므로 이후(환승 대기 · 탑승 버튼 · board-live 질문)가 그 역 기준. 건너뛴 노드는 통과로 적고(마지막 통과~지금 보간) `planMin` 을 역까지 이동(dtRebase)과 같게 옮겨 '환승 유지'·이상치 규칙에 안 눌리게 했다. 계획 승차역 근처에 있었거나 이미 탔거나 스친 정도(<45초)면 안 건드린다. 메모 `승차역 이동 a→b번(…)`(RideService.zeroDiag 가 오류 기록에 남김).
- **자바**: `RideStandbyJ.legsOf`(skipBd) · `skipAhead`(xwait 앞). 시험: `test/ride_standby.test.js` s432 3건 · `test/ride_local.test.js` s432(자바 = 서버 JS 66걸음 strict 동일) · 시나리오 `test/helpers/skip_ahead_scenario.js`.
- **배포**: `engine/route-v2-worker.ascii.js`(`route-v2-2026-11-04s432`) 를 Cloudflare 에 붙여 넣고 새 APK. 기기 미확인.
- **알려진 한계**: 같은 방향 가정(반대 방향 승강장은 구별 못 함) · 승차역과 내릴 역 사이 역만.

## s442 (2026-11-05) — 도착 판정 3초 늦춤 · 역 도착하자마자 이동 원인 추적용 기록 (YJ)
- 요청: "도착시간을 3초 더 늦게"(대기시간은 18초 유지) · "가끔 역에 도착하자마자 다음으로 이동하는 경우 원인 추적 및 개선".
- 도착 3초 늦춤: `ride-eta arriveEarlySec` 5→2(영점 뒤 중간역), `nrtEarlySec` 10→7(실시간 없는 노선). 정차 `stopDwellSec/markerDwellSec/RS_DWELL_MS` 는 **18초 그대로**. 자바 쌍둥이 `RideEtaJ` 같이.
- 원인 추적: 시뮬레이션(걸음 간격·GPS 끊김/오차/지연/일찍 도착·두 노선 유형, 960 역 시도)에서는 정차를 못 보인 경우를 재현하지 못했다(클라이언트가 받은 pos.segs 기준). 코드상 정차가 생략되는 경로는 ① 처음 본 걸음에 마커가 이미 떠난 뒤(`dwGone`, 되돌아감 방지) ② 시각표 도착이 18초보다 더 전인데 이제 처음 봄(`dw.s` 가 과거). 그래서 동작은 바꾸지 않고, 이 두 경우를 notes 에 `정차 못 봄 N번 — …` 으로 남기고 폰이 오류 로그(RIDE_NOTE)에 올리게 했다. **다음에 또 보이면 설정 → 오류 로그에서 `정차 못 봄` 줄과 시각(@HH:mm:ss)을 알려 주세요.** 그 줄의 까닭(걸음 끊김 / 영점 늦음 / 시각표 수정)으로 고칠 곳을 정한다.
- 워커 번들 `route-v2-2026-11-05s442`(**재배포 필요**, 엔진 변경은 폰 안 엔진(자바)에도 들어가 새 APK 필요). 시험: ride_eta 102 · ride_dwell 14 · ride_standby 120 · ride_local 897 · shell_native 130.

## 2026-11-05 s443 — 쇼핑 문구 · 맛집 별점 · 채팅 신고 (YJ)
- **쇼핑 탭**: 카드 오른쪽 `최저가 ›` → `쿠팡 보기 ›` (근거 없는 '최저가' 표현 제거). `engine/shop.js` · 웹 대체 `ios-reference/index.html` · JVM 시험 문구.
- **맛집 별점 제거**: 예전 `foodStars()` 는 목록 순서로 ⭐ 개수를 지어낸 값(실제 평점 자료 없음)이었다. 함수·내보내기·웹 `_foodStars` 삭제. 서버 가게는 순위 번호(목록 순서일 뿐 평점 아님)만, 공공데이터는 `공공데이터` 딱지만 남긴다. 시험: `별점은 싣지 않는다`.
- **커뮤니티 신고·차단 점검 결과**: 게시판 = 신고(`bd.rp`) + 차단(`bd.bk`, 두 번 눌러 확정) + 모두 해제(`bd.ub.all`) 이미 있음. 노선 방 = 신고(`ch.x.<i>`) 시 글 숨김 + 글쓴이 자동 차단(게시판과 같은 `bd_blk` 목록). **빠져 있던 곳 = 채팅 '전체' 방**(남의 글에 신고 단추 없음) → 추가: 앱이 전체 방 줄 5번째에 글 id 를 실어 보내면(`ChatCore.talk` 행 index 5) 엔진 `chtMsgG` 가 남의 글에 `신고` 단추(`ch.x.g` + act.id)를 붙이고, 신고해 숨긴 글(`f.hid`)은 뺀다. 신고하면 노선 방과 똑같이 숨김 + 글쓴이 차단. 서버 `/lreport` 는 숫자 id 만 받으므로 `L123` 은 `123` 으로(`ChatCore.reportBody`), 숫자가 아닌 옛 글은 서버에 올리지 않는다(`reportable`) — 이 기기에서 숨김·차단만. **서버(board-writer) 변경 없음.**
- 워커 번들 `route-v2-2026-11-05s443`(**재배포 필요**) + 새 APK. 시험: food_engine 210 · shop_engine 369 · chat_engine 124 · board_engine 96 · shell_native 130.

## 2026-11-05 s444 — 운영 보드용 익명 이용 통계 (YJ)
- **목적**: 운영 보드(Claude 아티팩트 '길동무 운영 보드')에 방문·역·경로·매출을 매일 보여 주되 **개인정보는 받지 않는다.**
- **서버(board-writer `/gx`, POST)**: `gx(d,k,n)` 하루·항목별 횟수(dau·mau·new·ride) · `gx_stn(d,k,s,n)` 하루·역별(o출발/d도착) · `gx_od(d,o,t,n)` 하루·출발→도착 쌍. 아이디·기기정보·IP·위치는 받지도 저장하지도 않는다. 역 이름은 `…역` 꼴만 받는다(주소·장소 이름 버림). 역·경로 표는 90일 뒤 지움(요청 중 2% 확률로 정리). 보드는 5회 미만 줄을 보여 주지 않는다. 표 3개 + `ops_revenue(month,src,amount,note)`(손으로 적는 매출)은 D1 `subway-db` 에 이미 만들어 뒀다. **board-writer 재배포 필요**(`workers/guarded/board-writer.js`).
- **앱(ShellActivity)**: `gxPing()` — 앱을 열 때 오늘/이번 달/설치 뒤 처음인지 **폰이 스스로** 정해(`gx_day`·`gx_mon`·`gx_new` 저장) 해당 이벤트만 보낸다. `gxRide(o,d)` — 탑승 안내 시작 성공 때 출발·도착 이름. 설정의 '익명 이용 통계'(= 예전 '도착 오차 익명 기록', `K_RIDELOG_OFF`)를 끄면 둘 다 안 보낸다. 설정 문구 · `privacy.html` 수집 항목에 한 줄 추가. **새 APK 필요.**
- **키즈**: 서버에 이미 있는 `mx`(하루·항목별 횟수: reg·pair·act_c·act_p·tot_*·sub)를 그대로 읽는다. 변경 없음. 키즈는 월간 방문(MAU)을 따로 세지 않는다.
- **보드**: Cloudflare 커넥터로 위 표들을 열 때마다 읽는다(`kind: call`, 집계 SQL 만). 개인 행(위치·경로·기기 id)은 읽는 질의가 없다.
- 워커 번들 `route-v2-2026-11-05s444`(재배포 필요; 설정 문구 변경분). 시험: settings_engine 295 · chat_engine 124 · food 210 · shop 369 · board 96 · shell_native 130.

## s445 (2026-11-06): 키즈 연동 구독 잠금 (부모 앱)
- `KidsHub.java`: 서버(키즈 워커)가 구독을 켰는데(bg) 이 폰이 구독자(sb)가 아니면 설정의 '길동무 키즈 연결' 줄을 `LOCK_ROW`(눌리지 않는 안내 + [구독하기])로 바꾼다. [구독하기]=`sub.open` → 서버가 구독 팝업을 보내고 `sub.buy`/`sub.restore` 는 기존 BillingGate 그대로. 구독이 확인되면 `refreshLink(true)` 로 줄이 풀린다.
- 아직 키즈 서버에 등록하지 않은 폰은 공개 `GET /bill`(10분 간격)만 묻는다 — 기기 정보를 보내지 않는다.
- 구독이 꺼져 있으면(BILLING_MODE 기본 off) 아무것도 달라지지 않는다. 시험 `test/shell_native.test.js` s445. **기기 미확인 · APK 새 빌드 필요.** 서버 변경은 gildongmu-kids HANDOFF s445.

## s446 (2026-11-06): iOS 는 별도 저장소로 분리
- YJ: "ios 와 안드로이드를 나눠서 관리해줘 · 헷갈려". iOS 부모 앱은 **`DullyYJ/subway-app-ios`**(SwiftUI · XcodeGen · 클라우드 맥 CI), iOS 키즈 앱은 **`DullyYJ/gildongmu-kids-ios`**(빈 저장소 — 시작 전). 이 저장소(`subway-app`)는 안드로이드 전용이다. iOS 에서 맞춰야 할 글자 · 간격 값의 출처는 이 저장소의 `native/shell/ScreenCore.java` · `ScreenView.java`.

## 2026-11-08 설정 화면: 개발자 도구 · 오류 로그 숨김
- engine/settings.js `SETTINGS_SHOW_DIAG = false` (SETTINGS_SCREEN_V 2). 일반 사용자 설정에서 '개발자 도구' 카드와 '약관 및 정책'의 '오류 로그' 줄이 안 보인다.
- 진단이 필요하면 true 로 바꾸고 `node tools/engine/embed-shop.js` 후 엔진 재배포. 하위 화면(dev · erl)과 앱의 기록 수집은 그대로.
- 엔진 파일 수동 배포 필요(route-v2-worker.ascii.js). 앱(APK) 변경 없음.

## 2026-11-08 공개 방침 페이지 (플레이 콘솔 '개인정보처리방침 주소')
- 엔진에 GET `/legal/privacy` 추가(engine/legal.js + legal-worker.js, embed-shop.js 의 LEGAL 묶음, ENGINE_VERSION s448). `?doc=terms`(위치기반서비스 이용약관) · `?doc=open`(데이터 출처 및 고지). 글은 SETTINGS_POL 하나를 그대로 쓴다(앱 안 글과 항상 같음).
- 주소: https://gentle-lab-7e47subway-api.phg0643.workers.dev/legal/privacy (엔진 배포 뒤 열림). 콘솔 개인정보처리방침 · 데이터 보안 · 위치 선언에 넣는다.

## 2026-11-09 경로 확정 → 다음 화면이 느림 (YJ 녹화 18:43)
- 원인: [경로 확정]을 누르면 그때서야 `/ride/start`(+`/ride/buspick`, 같은 큰 본문을 두 번 업로드)를 보내 둘 다 기다린 뒤 화면을 넘겼다(녹화에서 약 2초, 첫 구간이 버스면 `/ride/start` 를 한 번 더 불러 더 길다).
- 수정(앱만, 엔진 변경 없음): `ShellActivity.rideWarm()` — 결과가 뜨면 0.6초 뒤 뒤에서 `/ride/start` 를 한 번 받아 두고(첫 구간이 버스면 `state.cfg.bl` 이 있어 `/ride/buspick` 도), [경로 확정]은 `rwTake()` 로 꺼내 `rideCommit` 으로 바로 넘어간다(서버 대기 0). 열쇠 = 경로 id · 탭 · 꺼 둔 알림 · 새 판단기 · 테마. 시작 답 45초 · 버스 고르기 답 15초 안일 때만 쓰고(버스 도착 시각은 낡은 값을 쓰지 않는다), 아니면 예전 경로. 한 경로·탭에서 미리 받기는 두 번까지.
- 아직 그대로: [경로 탐색] 뒤 '복합경로 탐색 중' 로딩(엔진 탐색 시간).

## 2026-11-10 엔진 s449 — 가까운 정류장 우선 (YJ: "가까이 있는 정류장 무시하고 다른 정류장 걸어가게 해. 1순위는 가까운 정류장")
- **원인**: `accessNodes` 가 '가까운 정류장에 없는 노선이 있는 먼 정류장(도보 12분 안)'을 후보로 넓히는데(`BOARD_EXPAND_M`), 그쪽이 1분이라도 빠르면 가까운 정류장을 제치고 걸어가게 했다.
- **수정**: `dijkstra` 를 `dijkstraBase` 로 감싸고, 결과가 '넓힌 먼 정류장에서 타는 버스'면 넓히지 않고(`G.__noFar`) 한 번 더 찾아 총 소요가 `NEAR_PRIO_MIN`(7분) 이내로만 느리면 가까운 쪽을 쓴다(`nearPrio:true`). 7분 넘게 아끼는 먼 정류장은 그대로. 상수 0 이하면 꺼짐.
- 시험: `node test/near_priority.test.mjs`(옛 엔진은 실패), 무작위 세계 300건 비교에서 16건만 달라졌고 전부 걷기가 줄고 7분 이내. `access_near_bus` 등 기존 시험 통과. ENGINE_VERSION `route-v2-2026-11-10s449`.

## 2026-11-11 엔진 s450 — 노선 상세 np:1 (길동무 패밀리가 노선 상세 시트를 연다)
- `engine/map.js` `mapBrFacts` 에 `np`(출발·도착을 고르지 않는 화면) 추가. `np:1` 이면 `mapBusRouteSheet` 가 정류장 줄의 `act`(br.p.N)·`lab`(선택 ›)·`ps` 를 빼고 아래 바(foot)도 비운다. `np` 가 없으면(길동무) 예전과 똑같다. ENGINE_VERSION `route-v2-2026-11-11s450`. 시험: `test/map_engine.test.js` 246 통과(np 두 줄 추가).
- 패밀리 앱(gildongmu-kids `MapPane.BrSheet`)은 np 를 모르는 옛 엔진(s449)이어도 `noPick()` 으로 같은 모양을 만든다 — 엔진 배포는 필수는 아니지만 하면 군더더기가 없다.

## 2026-11-11 엔진 s451 — 역 근처는 출구 먼저 + 지도 2초 꾹 누르면 100 m 정류장 (YJ: 아라역5번출구가 계속 안 나옴)
- **원인(데이터는 있다)**: 아라역은 D1 · TAGO 모두 1·3·4·5·6·7·8번출구가 있다. 앱을 껐다 켜도 안 나온 것은 저장 층 때문 — 기기 목록 캐시(`bsc_*` 72시간 · 이웃 칸 빌려오기), 서버 캐시(12시간 · KV 14일), 껍데기 캐시, 직접 정한 순서(`b.ord`)가 옛 목록을 그대로 돌려줬다.
- **엔진(map.js)**: `mapStopOrder` — 역 근처면 `…역N번출구`가 항상 맨 앞(가까운 순 · 번호순), 저장한 순서(`b.ord`)보다 우선. `mapExitMore` — TAGO · D1 · TOPIS · GBIS 가 서로 빠뜨린 출구를 합집합으로 채운다. 출구는 최대 12곳까지.
- **캐시 무효화**: 기기 `MapCore.STOPS_V=2`(옛 목록 캐시는 `"v":2` 가 없으면 버린다), 서버 엣지 키 `s?v=2&k=` · KV `bs2:`.
- **꾹 누르기**: 지도(타일/벡터)에서 2초(`hms`, 500~5000ms) 누르면 진동 후 `mp.lp.<lat>_<lng>` 행동 → 요청 `f.bus.pin:[lat,lng]` → 엔진 `mapBusCenter` 가 그 점을 기준으로 100 m(`MAP_PIN_R`) 정류장을 보여 준다. 배너 + [내 위치로 돌아가기] 단추. 핀이 있는 동안은 정류장 목록 캐시(`stopsKey()` 빈 값)를 읽지도 쓰지도 않는다. 새로고침 · 내 위치 단추 · 새 위치는 핀을 푼다.
- **ScreenCore/ScreenView/VecMap**: 노드 `hold`(행동 이름) · `hms`(ms). 기존 `lp`(3초, 가족 따라가기)와 따로 둔다. 서버(`mapSvResolve`)도 `pin` 으로 준비 여부를 판단한다(내 위치 없이도 됨).
- 길동무 패밀리(`MapPane`): `busPin` — 같은 `mp.lp.` 행동을 받아 `pin` 으로 다시 묻는다. 새로고침/내 위치는 핀을 푼다. 가족 앱은 타일 모드(VecMap 없음)라 ScreenView 의 타일 꾹 누르기를 쓴다.
- ENGINE_VERSION `route-v2-2026-11-11s451`. 시험: map_engine 260 · map_server_fetch 58 · shell_native 132 · guard_workers 33 · worker_undef 9 · near_priority 통과. **엔진 배포 필수**(출구 우선 · 합집합 · 핀).

## 2026-11-13 s452 — 환승 승차 시트가 뜨면 마커는 승차역 칸에 (YJ: "환승역에 도착했다고 판단되면 2분 전부터는 마커가 내가 표시한 역 부분에 있어야 할 것 같아")
- **원인**: 오버레이 엔진(`rsOverlay`, s198 규칙)은 환승 시트·알약이 떠 있는 동안 현위치 칸을 '환승 걷기 칸(없으면 승차역 바로 앞 칸)'에 세웠다. 버스 정류장에서 내린 뒤 걷기 칸이 따로 없고 승차역 칸이 바로 다음이면(`bj - 1 == cur`) 옮길 칸이 없어 마커가 내린 정류장(예: 테크노파크 17:43)에 그대로 남았다.
- **수정**: `rsXferCell(map, cur, bi, atBoard)` — 시트 단계(`rs.st === 'board'`, 출발 2분 전~ · 늦음 · 손잡이로 연 때)이면 승차역 칸(`map` 에서 `xw.i` 인 칸) 자체로 간다. 알약 단계(`wait`, 2분보다 이르다)는 예전처럼 환승 걷기 칸에서 기다린다. JS `engine/ride-standby.js` + Java `RideStandbyJ.xferCell(…, atBoard)` + Worker 붙여넣기 파일 동기화(`ENGINE_VERSION route-v2-2026-11-13s452`).
- 앱 안 결과 카드 타임라인(`lv.wait` → 주황 대기 마커)은 원래 승차역 칸이라 손대지 않았다.
- 시험: `ride_overlay_level`(환승 칸 시험을 board=승차역 칸 · wait=걷기 칸으로 고침) 8 · `ride_standby` 120 · `ride_local`(Java = JS) 4 · 환승 오버레이 179걸음 Java=JS 대조 통과. **Google Play 에는 올리지 않았다**(YJ 테스트가 끝난 뒤 최종본으로). Worker 는 배포하지 않았다(폰 안 엔진은 Java 라 앱만으로 반영된다).

## 2026-11-13 s453 — 가족 지도: 3초 꾹 누르기 · 두 번 탭 · 이동경로 줄 (+ 키즈 엔진 10분·50m 정지)
- 증상(YJ): 키즈(가족) 탭 지도에서 두 번 탭하면 마커로 이동 · 3초 꾹 누르면 장소 등록이 안 됨 · 이동경로 흔적이 안 보임.
- 원인: s451 에서 지도가 MapLibre(벡터)로 바뀌며 손가락을 `VecMap.Box` 가 직접 받는데, ① 꾹 누르기는 `hold` 만 읽고 가족 지도가 쓰는 `lp`(`kpl.new`)는 안 읽음 ② 두 번 탭은 타일 지도(`tmTouch`)에만 있고 MapLibre 는 두 번 탭을 확대로 씀 ③ `vecDraw` 가 핀만 그리고 `tmPath`(엔진 `line` 흔적)를 안 그림.
- 앱: `ScreenView.tmLpCur`(drawTmap 이 `it.lp` 기록) → `vecHoldMs()` 3000 · `vecHold()` 가 `kpl.new`+"위도,경도" 호출(진동). `vecDoubleTapOn()/vecHome()`, `VecMap` 에서 두 번 탭 감지(380ms · 44dp · 짧고 안 움직인 탭) + `setDoubleTapGesturesEnabled(false)`. `TileMapArt.drawTrail`(흰 테두리 + 주황 실선)을 `vecDraw` 에서 핀 아래에 그림. `tmHome` 은 1.5초간 따라가기 판정을 막아 이동이 끊기지 않게.
- 엔진(gildongmu-kids `engine/kids-worker.js`, SCHEMA_V `s453-1`): 정지 판정 30분·100m → **10분·50m**(`RT_DWELL_MS`/`RT_DWELL_M`). 10분 넘게 50m 안이면 길을 닫아 저장(`routes`)하고 허브 흔적 줄은 비운다(출발하면 출발 자리부터 새로 그림). 낯선 곳 알림(`strangeStop`)은 예전 30분 기준 그대로(`od`/`odd`).
- 시험: kids route_keep 47 · scale · 나머지 전부 통과 / 여기 shell_native 에 s453 항목.
- 배포: 앱 새 빌드(구글 플레이 업로드는 YJ 테스트 끝난 뒤) + 키즈 워커 `engine/kids-worker.ascii.js` 붙여 넣기.

## 2026-11-13 s454 - 버스 탭: 지나간 버스가 1분으로 남는 문제 / 정류장 · 노선 정류장이 늦게 뜨는 문제
- 원인: (1) 도착정보를 위치가 바뀔 때나 10분마다만 받아(s176) 오래된 숫자가 기기에서 그대로 줄어들었다. (2) 서버 캐시(서울 20초, TAGO 15초)와 기기의 빈 응답 45초 유지가 겹쳐 지나간 차가 더 오래 남았다. (3) 노선 정류장 목록(brFetchOne)은 빈 응답 한 번에 두 번만 시도하고 곧바로 API 응답 없음 실패 화면을 그렸다. (4) 정류장 요청이 통째로 실패하면 재시도 없이 빈 화면.
- 앱: ShellActivity 10초 박자 busArrTick, busArrCheck: 화면의 가장 빠른 도착 남은 초(ScreenView.minArrRemainSec)가 2분 안이면 20초, 5분 안이면 60초, 그 밖 3분마다 busRefresh (탑승 중, 받는 중, 화면 밖은 안 함). MapCore.keepOldOk: 빈 응답이 올 때 보던 값에서 가장 빠른 차가 30초 안이면 붙들지 않는다 (minArrSec 로 arrtime 읽음, 못 읽으면 예전처럼 45초). brFetchOne 목록 4번 시도 (0.5, 1, 1.5초 간격), 노선 미리 받기 4개를 6개로, 기기 보관 8개를 12개로. 정류장 요청이 통째로 실패하고 정류장이 하나도 없으면 1.5, 3, 4.5초 뒤 처음부터 다시 (mapBodyApply).
- 서버 workers/src/bus.js (+ workers/guarded/bus.js 재생성): 캐시 TTL 서울 도착 20초를 15초로, TAGO/경기 15초를 10초로 (서울 API 는 하루 1만 건이라 조금만 줄임). 반영은 gildongmu-bus 워커 재배포(붙여넣기) 필요. 앱만으로도 20초 재조회는 동작.
- 시험: shell_native s454 항목, ShellJvmTest (minArrSec, keepOldOk, 곧 오던 차 빈 응답), 전체 134 통과.

## 2026-11-16 s455 - 버스 탭: 경로 확정 뒤 기다리는 동안 남은 시간만 줄고 '몇 번째 전'은 굳는 문제
- 증상(YJ 실기기, 검단모아미래도엘리트에서 991 · 9903 대기): 남은 시간은 줄어 '곧 도착'인데 '3번째전'은 그대로. 같은 화면의 다른 노선도 전부 굳어 있었다(77 '2분 56초 · 12번째전'). 노선 상세는 '2정거장 전 · 약 3분'으로 맞았다. 화면 아래 '대기 991번' 알약 = 경로를 확정하고 승차 대기 중.
- 원인: 버스 탭이 새로 받는 세 길(busArrCheck 20초/60초/3분 · busLocCheck 10분 · busLocFollow 위치 따라가기)이 모두 `home.riding()` 으로 막혀 있었다. `riding()` 은 경로를 확정한 순간부터 참이라, 정류장에서 기다리는 동안(엔진 state.wait · xw)에도 도착정보를 한 번도 다시 받지 않고 기기에서 숫자만 줄었다(s454 의 20초 갱신도 이 경우엔 돌지 않았다).
- 앱(이것만 바뀜): `ShellCore.rideWaiting(lv)` — 탑승 서비스의 내 위치 글(lv)에 `"wait":{"i":…}` 칸(RideCore.waitJson 이 state.wait · xw 로 만든다)이 있으면 대기 중. `ShellActivity.rideAboard()` = `home.riding() && !rideWaiting(서비스가 돌면 RideService.liveLv, 아니면 home.lvJson)`. 버스 탭 네 곳(busLocFollow · busLocCheck 둘 · busArrCheck)을 `rideAboard()` 로 바꿨다 — 대기 중에는 평소처럼 받고, 타고 가는 중에만 멈춘다.
- 규칙 확인: s149 '탑승 확정 뒤 서버 요청 0' 은 그대로다(타고 가는 중에는 버스 탭도 받지 않는다). 대기 중에는 탑승 엔진도 실시간 다음 차를 묻는다(/board-live) — 같은 기준.
- 남은 것(YJ 결정 필요): 타고 가는 중에 버스 탭을 열면 여전히 숫자만 줄고 '몇 번째 전'은 굳는다(서버 요청 0 규칙 때문). 환승할 버스를 미리 보는 경우를 위해 버스 탭을 보는 동안만 풀지, 굳은 숫자임을 화면에 표시할지 정해야 한다.
- 시험: shell_native s455 항목(+ s176 · s179 · s454 의 `home.riding()` 확인 줄을 `rideAboard()` 로), ShellJvmTest(rideWaiting — 승차 대기 · 환승 대기의 실제 lv 글, 대기 끝난 글, 빈 글). shell_native 135 통과, CI 묶음 45개 파일 전부 통과(로컬). 안드로이드 계층 컴파일은 CI.
- 배포: 앱 새 빌드만(엔진 · 워커 변경 없음).

## 2026-11-16 s456 - 탑승 안내: 지하철 시각이 오락가락 (YJ: "경로 설정시에는 무조건 시간표 기반 · 지나간 것이 확정된 역은 시간 바꾸지 마 · 영점은 아직 안 지난 역만")
- 증상(YJ 실기기 11-16, 991 버스 → 아라 06:18 인천1호선): 아라가 06:20 → 06:21 → 06:20 → 06:17 → 06:18 … 로 바뀌고, 탄 뒤에도 지난 정류장·역 시각이 계속 바뀜. 홈 브리핑은 '도착은 07:20경'(탑승 안내는 07:01).
- 재현: `test/helpers/xfer_tt_scenario.js`(그 화면 그대로 — 위치 받는 방식 none/stale/ground/live · 버스 지연 · 열차 지연 · [탑승]). 옛 엔진: 아라 4~7번 바뀜 · 지난 역 변경 최대 10번. 지금: 아라 06:18 한 번도 안 바뀜 · 지난 역 변경 0.
- 원인과 고친 곳(엔진 ride-eta · ride-standby · ride-track + 자바 쌍둥이 RideEtaJ · RideStandbyJ · RideTrackJ 같은 줄):
  1. 버스를 기다리거나 타는 동안 뒤 지하철을 '예정 + 버스가 늦은 만큼'으로 밀었다 → `_reXferTT`(승차 전 · 탑승 중 두 길 모두): 버스 → 지하철 환승 승차역은 **시각표대로**. 승강장에 닿는 시각(버스 하차 + `xferPlatSec` 60초)이 처음 안내한 열차 전이면 그 열차 그대로, 넘으면 그 역 시각표(`node.tt`)의 다음 열차. 판단은 `xferHystSec` 45초 붙든다(`eta.prevXfer` ← 결과 `xfer`) — 아슬아슬할 때 걸음마다 뒤집히던 것. 서버가 준 다음 차(live)가 반영되면 그 값 우선. 지하철↔지하철 · 지하철→버스는 예전 그대로.
  2. `node.tt` 는 서버 `/ride/start` 가 싣는다(`rstAttachXferTT` — 그 역 공식 시각표에서 예정 분 뒤 60분 · 16개까지. `handleRideStart(request, env)` 로 바뀜 · 시각표는 2초에서 끊고 못 읽으면 안 싣는다 → 예전처럼 늦은 만큼 밀다가 환승역 /board-live 로 맞춘다). 폰은 추가 요청 없음(규칙 4 그대로).
  3. 시각표 답(분:00)에 실시간 없는 노선 7초 당김(`nrtEarlySec`)이 겹쳐 06:18 열차가 06:17:53 = '06:17' → 시각표 답에 `tt:1` 표시(rsBlApply · rsBlApplyX), ride-eta `_reTtMs` 가 그 역의 예정 초 자리(:20~:30)로 옮긴다(같은 열차면 시각 그대로). 실시간 답은 받은 그대로.
  4. 탄 뒤 지난 역이 바뀜: (가) 영점이 이미 지난 정류장의 GPS 통과 시각을 계속 다시 썼다 → 뒤에 통과 증거가 있는 정류장은 다시 쓰지 않는다. (나) 잠금(`st.fz`)이 GPS 통과가 있는 역을 건너뛰고 마지막 GPS 통과 앞만 잠갔다 → **마커가 닿은 역(번호 ≤ pos.from)과 뒤에 증거가 있는 역**을 그 순간 값으로 잠그고(마커 자리를 정한 뒤 `rsFreeze`), GPS 통과가 있어도 잠근 값 그대로(`_reNrtFreeze`), 순서 보정(`_reFinish`)도 잠근 역은 안 건드린다. 시각표로만 잠근 역이 아직 안 지난 것으로 드러나면(GPS '아직 안 닿음' · 뒤 증거가 1분 넘게 늦음) `rsFzPrune` 이 푼다.
  5. 늦는 열차에서 다음 역 시각 · 마커가 1분마다 오락가락: '아직 안 닿음'으로 시각을 올리면 그 올린 시각 때문에 ride-track 판정(`late < 0`)이 끊겨 45초 뒤 시각표로 되돌아갔다 → 살아 있는 '아직 안 닿음' 정류장은 `ny` 표시로 계속 판정(계양 06:22 → 06:23 → 06:24 로 밀리기만).
  6. 홈 브리핑 도착 시각: `RideCore.sceneJson()` 이 엔진이 계산한 `state.etaMs` 마지막 칸을 `rd.eta` 로 옮기고 `hcards.js` 가 그 값을 쓴다(없으면 예전 '지금 + 소요시간').
- 안 바꾼 규칙: GPS 영점 판정(반경 · 통과 인정) · 환승 대기(s266 — 지금+60초부터 묻기 · 열차 시각 20초 뒤 자동 확정 · dtHold) · [탑승] 시각(시각표 분 + 30초) · 마커 정차(s321) · 예정 초(:20~:30) · 7초 당김. 모든 계산은 엔진(서버 JS = 폰 안 자바 쌍둥이), 앱은 값을 옮겨 그리기만.
- 알려 둘 것: 승강장까지 60초는 고정값(환승 대기가 묻는 기준과 같다). 위치가 끊기면 '아직 안 닿음'이 45초 뒤 만료되어 시각표로 돌아간다(GPS 영점 실패 → 시각표, 기존 규칙). 시각표를 못 실은 경로는 환승역에 내릴 때까지 '예정 + 늦은 만큼'으로 보인다.
- 시험: `ride_xfer_tt.test.js`(새 · CI 묶음에 추가 — 21), `ride_local.test.js` s456(시나리오 10개 3048걸음 + 낱개 146줄을 자바와 strict 대조), `ride_start_engine`(node.tt 싣기 · 워커 env), `hcards_engine`(rd.eta), ShellJvmTest(sceneEta), ride_standby · ride_xfer_next 기대값 2곳(시각표 답은 예정 초 자리). CI 묶음 46개 전부 통과(로컬).
- 배포: 앱 새 빌드 + route-v2 워커 다시 붙여넣기(`route-v2-2026-11-16s456`). 순서 무관 — 워커가 옛것이면 node.tt 만 없고(위 '시각표를 못 실은 경로') 나머지는 폰 안에서 동작한다.

## 2026-11-16 s457 - 탑승 안내: 지하에서 굳은 좌표가 마커를 승차역에 붙드는 문제 (YJ: "GPS 가 지하철에서 안 흔들려야 해")
- 재현(`xfer_tt_scenario` `{mode:'stale', staleSec:600}`): 지하에서 폰이 같은 좌표(와이파이·기지국, 정확도 25~60m)를 새 시각으로 계속 주면 ride-track 이 '아직 계양에 안 닿음'으로 읽어, 계양이 06:22 → 06:29 로 1분마다 밀리고 마커가 아라에 7분 붙어 있다가 4역을 한 번에 건너뛰었다([탑승]을 눌러도 같다). s456 의 '아직 안 닿음 이어가기(ny)'로 이 상태가 끊기지 않고 이어지게 되어 꼭 필요한 보완이다.
- 수정(ride-track `rtFrozen` + RideTrackJ `frozen`): 정확도가 20m 보다 나쁘고(`frozenAccM`) 마지막 30초 이상 · 4개 이상(`frozenSec` · `frozenMinN`) 3m 안(`frozenM`)에 머문 좌표는 '아직 안 닿음' 판정에 쓰지 않는다 → 시각표대로 간다(실시간 없는 노선의 기존 규칙). 정확도 좋은 진짜 GPS(지상에서 열차가 서 있는 경우) · 정확도 모름 · 움직이는 좌표는 그대로 증거. 영점 통과 판정 · 승차 대기는 건드리지 않았다.
- 알려 둘 것: 지하 승강장에서 열차가 늦게 떠나는 경우는 구별할 수 없어 시각표대로 앞서 간다(지상역 GPS · 다음 통과 증거가 오면 바로잡힌다 — s456 전과 같은 동작).
- 시험: ride_xfer_tt 23(시나리오 3 + 판정 8가지), ride_local s456 묶음에 stale 2개 추가(3826줄 strict 대조), CI 묶음 46개 통과(로컬). 워커 `route-v2-2026-11-16s457`(ride-track 구간만 바뀜).
- 배포: 앱 새 빌드(폰 안 자바가 실제 계산) + 워커 붙여넣기(서버 쪽은 [탑승] 한 번에만 쓰인다).

## 2026-11-16 s458 - 버스 탭: 역 주변인데 출구 정류장이 빠지고 먼 정류장이 나옴 (YJ 18:40 화면 — 아라역 사거리)
- 화면: 1번 · 3번 · 6번출구 + (7번출구) + 아라동행정복지센터 2곳 = 6곳. 바로 옆 4번 · 5번 · 8번출구가 없다(s451 에서 고친 줄 알았던 것과 같은 증상).
- 원인: 새 출구 정류장(ICB…1432 · 1434 · 1435)은 우리 정류장 표(D1)에만 있고 TAGO 주변 목록에는 없다. s451 의 '모든 출처 합집합'(mapExitMore)은 D1 을 받았을 때만 된다. 그런데 서버 한 번에 받기(mapSvResolve · s177)는 TAGO 가 먼저 정류장을 주면(서버 보관본이라 보통 먼저 온다) D1 을 기다리지 않고 **빈 값**으로 돌려줬고, 기기가 그 목록을 72시간 보관했다.
- 재현(실제 D1 자료 `test/fixtures/ara_bus_stops.json`, `map_server_fetch` ⑨): TAGO 0.05초 · D1 0.3초 → 예전 방식은 YJ 화면과 똑같은 6곳. 지금은 출구 7곳(1 · 3 · 4 · 5 · 6 · 8 · 7번, 가까운 순)이 맨 앞 + 다른 정류장 1곳.
- 수정
  - 엔진 `map.js`: `mapBusTagoLed`(목록이 TAGO 에서 나오는가) · `mapBusWantD1`(D1 을 더 기다릴까) · `mapBusNoKeep` → D1 없이 그린 목록이면 `info.bus.nc = 1`(보관하지 말 것). `mapBusReady` 는 그대로.
  - 서버 `map-worker.js`: 정류장 단계에서 `mapBusWantD1` 이 참인 동안 D1 을 최대 1.5초(`MAPSV_D1_WAIT_MS`) 더 기다린다. D1 이 먼저 온 경우 · 서울(TOPIS) · 경기(GBIS)는 예전 그대로.
  - 앱 `MapCore`: `nc` 를 받으면 정류장 목록을 보관하지 않는다(앱은 따르기만). 보관본 버전 `STOPS_V` 2 → 3(출구가 빠진 채 남은 옛 보관본 버림).
- 배포: 워커 붙여넣기(`route-v2-2026-11-16s458`)만으로 새로 받는 목록은 고쳐진다. 기기에 남은 옛 보관본은 앱 새 빌드를 깔아야 바로 사라진다(안 깔면 최대 72시간).
- 남은 것: 서울 · 경기에서 TOPIS/GBIS 가 빠뜨린 출구를 D1 로 채우는 것은 여전히 D1 이 먼저 왔을 때만 된다(느려질 수 있어 건드리지 않음). TAGO 에 실제로 그 정류장이 없는지는 TAGO 를 직접 불러 확인하지 못했다(D1 자료와 화면이 정확히 맞아떨어지는 것으로 판단).
- 시험: map_server_fetch 64(⑨ 6건), ShellJvmTest(v:3 · nc), CI 묶음 46개 통과(로컬).


## 2026-11-16 s459 — 버스 탭: D1(우리 정류장 표)을 못 기다린 뒤에도 다시 받는다 (YJ: 역 주변에서 출구 정류장이 안 나온다 — 받은 s458 검증)
- 검증: s458 묶은 워커를 통째로 vm 에 올려 `test/map_server_fetch.test.js` 64개 + 아라역 실제 정류장 표 시나리오(TAGO 먼저 · D1 0.9초 / 2.5초 / 실패 / D1 먼저)를 돌렸다. s458 자체는 맞게 동작: D1 이 1.5초 안에 오면 출구 7곳(1·3·4·5·6·8·7)이 맨 앞 거리순, 보관본 저장 정상.
- 빈틈: D1 이 1.5초를 넘기거나 실패하면 TAGO 만으로 그리고(nc=1 은 의도대로) `res.d1=''` 가 info.bres 로 기기에 남아 8초 갱신마다 똑같이 출구 없는 목록이 반복됐다(엔진이 D1 을 다시 받으라고 하지 않았다). 앱을 끄거나 새로고침(setBusLocFresh)해야 풀렸다. 시뮬로 1·2·3차 갱신 재현.
- 수정(엔진만 · 앱 변경 없음): `engine/map-worker.js` mapSvResolve 만(map.js 는 그대로 — mapBusBody 의 need 에 넣었더니 map_engine 시험 10개가 깨져 되돌림) — TAGO 만으로 그렸고 `res.d1` 이 아직 없으면(`mapBusWantD1`) 그 바퀴의 need 에 D1 주소를 덧붙여 도착정보와 함께 받는다(기기가 보는 need 는 그대로 · 기기가 받아 실패한 `''` 는 되묻지 않는다). 정류장 바퀴에서 D1 을 못 받으면 빈 값으로 굳히지 않고(res.d1 비워 둠 → bres 에도 안 실림), 도착정보 바퀴(arrWave)에 d1 이 끼어도 함께 받되 `mapSvArrWait` 로 도착정보를 붙들지 않는다(도착정보가 다 온 뒤 최대 `MAPSV_D1_AGAIN_MS` 0.6초 · 예산 안). 못 오면 다음 갱신에 또 묻는다.
- 시험: `map_server_fetch` ⑨ 'D1 4초' 경우 기대를 `bres.d1 === undefined` 로(need 에는 d1 이 남지 않는다 — 서버 안에서 되묻기 때문). 묶은 워커로 64/64 통과.
- 결과: 1차에 1.5초 넘겨 출구가 빠져도 같은 응답 끝(도착정보 바퀴)이나 다음 8초 갱신에 4·5·8번출구가 채워진다. 처음 그리기 추가 대기는 svb(0.3초) 안.
- 배포: YJ 에게 s459 묶음 파일(`route-v2-2026-11-16s459`)을 따로 건냈다(Cloudflare 붙여넣기). **저장소의 `engine/route-v2-worker.ascii.js` 는 아직 s458** — 다음 세션에서 sync 도구로 맞출 것(이번 세션은 클론 없이 웹 편집기로 원본 3파일만 커밋).
- 남은 작은 길: TAGO 가 '정류장 0곳'(또는 실패)으로 빨리 오고 D1 만 정류장이 있을 때 서버는 D1 을 기다리지 않고 need 를 돌려준다(s177 그대로, 기기가 받음) — 드문 경우라 두었다.

## 2026-11-17 s460 - 탑승 안내: 늦은 열차에서 마커·알림이 한 역 앞서 가던 문제 (YJ: "귤현에 도착했는데 계양 도착이라 뜨고 알람이 잘못 왔어 — 이 앱의 가장 중요한 건 정확도")
- 화면: 인천1호선 귤현 도착 때 앱 카드가 '계양 도착', '목적지 2정거장 전 · 곧 하차' 알림이 일찍 울림. 재현 시뮬 `test/helpers/gyul_scenario.js`(계산→임학→박촌→귤현→계양→아라, 박촌 뒤 0~4분 늦은 열차, 위치 live/ground/none).
- 원인 넷(전부 '열차가 늦어 시각표보다 뒤에 있는데 엔진이 시각표대로 마커를 앞으로 보냄'):
  1. ride-track `rtNotYet`: 이 정류장 notYetFarM(400m) 안이면 판정을 접었다. 영점 반경(150m) 밖 150~400m 는 '근접'도 '아직'도 아닌 빈칸 → 늦은 열차가 400m 안까지 오면 엔진이 시각표로 돌아가 마커가 앞 역으로 튀고 '곧 하차'가 울림.
  2. ride-eta: '아직 안 닿음'(notYet)을 앵커(마지막 통과 증거) 뒤 **첫** 정차 노드에만 적용. 지하에서 GPS 가 드문드문이면 앵커가 한참 뒤(임학)라 귤현의 '아직'이 무시됨.
  3. 마커가 도착 시각보다 몇 초 먼저 역에 올라가 알림 판단이 '아직'보다 먼저 나감(`late < 0` 이면 판정 안 함).
  4. 영점 반경 안(150m)에서 천천히 들어오는 동안 '아직 안 닿음'이 45초 만에 만료 → 시각표로 복귀(4분 늦은 열차 · 4m/s).
- 수정(엔진 JS + 자바 쌍둥이 RideTrackJ · RideEtaJ · RideStandbyJ 같은 줄 · 워커 `route-v2-2026-11-17s460`):
  - `rtNotYet`: 400m 안 빈칸 메움 — 영점 반경(zeroNearM 150m) 밖이고 이 거리를 달려 올 시간(`notYetGapMinSec` 20 + dn ÷ `notYetGapMps` 15, 150초까지)이 지나도록 안 닿았으면 '아직'. 이미 올려 둔(ny) 정류장은 반경 밖이면 계속. 표시 도착 `notYetLeadSec`(15초) 전부터 봄. 제때 오는 열차의 마지막 접근은 늦다고 보지 않는다.
  - ride-eta: notYet 노드가 앵커 뒤 어디에 있든 가장 앞 노드부터 '지금 + 30초'로 올리고 뒤를 민다(그 앞 노드는 시각표대로 지난 것).
  - ride-standby: ① 영점 반경 안이어도 통과 확정 전까지 '아직'을 이어 둠(마지막 좋은 위치가 정류장 150m 안) ② `rsMkRelease` — 마지막 좋은 위치가 그 역 150m 안이면 낡은 '아직'으로 마커를 뒤로 끌지 않음 · '아직'으로 풀 때 직전 역에서 정차를 새로 시작하지 않음(예전: 마커가 직전 역에 18초 섬, 다중 시뮬에서 최대 오차 1.4km 로 드러남) ③ '아직'이 살아 있는 역 앞 구간은 마커가 98% 를 넘지 않음.
  - ride-track `rtPassTime`: ny 정류장은 가장 가까운 좌표가 50m 안이면 6초 만에 통과 확정(예전 20초).
- 결과(시뮬): 위치가 열차를 따라 잡히면 늦은 정도(0~4분)와 관계없이 '2정거장 전 · 곧 하차 · 도착' 알림이 실제 도착 −20 ~ +10초 안(예전 2분 늦은 열차: 귤현 도착 2분 전에 '2정거장 전' + 마커 계양→아라). 지상역에서만 위치가 잡히는 경우도 위치가 처음 잡힌 뒤로는 마커가 열차 쪽으로 돌아오고 '곧 하차'가 일찍 울리지 않음. 다중 시뮬 `multimodal_sim` 인천1호선 마커 오차: 평균 325→245 · 최대 664→563(A), 352→262 · 862→696(D2), 288→204 · 664→563(N6), C 는 평균 같고 최대 594→548. standby_sim 은 기준선과 같음.
- 못 고치는 것(알 수 없는 것): **위치가 전혀 없는 지하 구간**은 열차가 늦었는지 알 길이 없어 시각표대로 알림이 나간다(그동안 늦은 열차면 알림이 그만큼 일찍 — 한 번 나간 알림은 되돌릴 수 없음). 지상역·승강장 GPS 가 처음 잡히는 순간부터 바로잡힌다. 인천1호선 실시간 도착 API 가 있으면 가장 확실하지만 확인되지 않음.
- 알려 둘 것: 늦은 열차가 서행해 영점 반경(150m) 안으로 들어오면 마커가 도착을 최대 서행 25~40초 먼저 보일 수 있다(반경 안 = 도착으로 본다). 마커가 앞서 있다가 GPS 가 '아직'을 알려 오면 마커를 열차 위치로 한 번 되돌린다(되돌아감 1회, 오차는 줄어듦).
- 시험: `ride_gyul.test.js`(새 · CI 묶음에 추가 — 14: 지연 0·1·2·3·4분 알림 시각 · 마커 · 지상 only · 위치 없음 특성 · ride-eta 한 걸음), `ride_track` 153(경계 6건 추가), `ride_local` s460(2631걸음 자바 strict 대조 — live/ground/none × 지연 5가지 + 낱개 eta 12 · track 84). CI 묶음 47개 + ride_dwell · ride_xfer_next 통과(로컬).
- 배포: 앱 새 빌드(폰 안 자바가 실제 계산 — 구글 플레이 비공개 테스트 뒤 한 번에) + 워커 붙여넣기(`route-v2-2026-11-17s460`, ride-eta · ride-track · ride-standby 구간).
## s461 (2026-11-18) — 버스 도착시간 신뢰도 · 탭 전환 지연 · 경로 탐색 한 번에 그리기 (YJ, 화면 녹화) — 엔진 `route-v2-2026-11-18s461` · 앱 새 빌드 · gildongmu-bus 워커 붙여넣기
- **증상(YJ: "이미 지나간 75번이 '곧 도착'으로 뜬다 · 탭을 다녀오면 첫 시간이 다시 로딩된다 · 탭 전환이 너무 느려졌다 · 카카오버스는 이렇게 안 틀린다")**. 원인(실측 2026-11-18 06:10~06:17 KST): ① 인천 BIS 도착값은 **1분에 한 번 바뀌는 스냅샷**(초가 줄지 않는다) — 앱이 그 스냅샷을 0까지 세고 '곧 도착 · 4번째전'을 계속 붙들어 이미 지나간 차가 남았다(유통기한 없음). ② 같은 값을 다시 받을 때마다 카운트다운이 처음부터 다시 시작해 시간이 뒤로 갔다. ③ 받기가 실패해도 '방금 받았다'로 적혀 다음 시도가 최대 3분 뒤였다. ④ 탭에 돌아와도 15초가 넘은 값을 바로 다시 받지 않았다. ⑤ **원본이 HTTP 200 + `resultCode 99 "가용한 세션이 존재하지 않습니다. (30/30)"`(세션 소진 · 약 5초 지연)을 주면** 엔진 · 앱 모두 그것을 '도착정보 없음'으로 읽을 수 있었고, gildongmu-bus 의 엣지 캐시(`cacheTtlByStatus 200-299`)가 그 오류를 10초간 **모든 사용자에게** 돌려줬다.
- **엔진(`engine/map.js` → 워커 번들 MAP ENGINE 구간)**: 도착 한 칸마다 `ex`(받은 시점부터 유통기한 초 = min(sec+45, 240))와 `xs`('확인 중')를 싣는다. `mapSecFloor` — 앞 정류장이 3개 이상(`prev≥3`)이면 남은 초가 (prev−2)×25초 아래로 내려가지 않게(먼 차가 '곧 도착'이 될 수 없다). `mapArrErr` 가 `resultCode 99` 를 '오류 봉투'로 친다(= 받지 못한 것 → 불러오는 중 + 다시 받기). 시험: `map_engine` 269(A1~A6 + 99 두 가지).
- **앱(`ScreenCore`·`ScreenView`·`ShellActivity`·`NetPost`)**: 칸이 `ex/xs`를 읽는다(`Item.bex/xa`). 받은 뒤 `ex` 초가 지나면 낡은 숫자 대신 옅은 '확인 중'으로 그린다. 같은 (초, 몇 번째전)을 다시 받으면 카운트다운을 이어 간다(바뀔 때만 다시 센다 — `cdState` 에 지문 추가). 유통기한이 지난 칸 · 실패한 받기는 **8초 뒤** 곧바로 다시, 앞으로 돌아오거나 탭에 돌아왔을 때 15초가 넘었으면 곧바로 다시(`busStaleKick`). 받는 박자는 가장 빠른 차 2분 안 **15초** · 5분 안 **30초** · 그 밖 **90초**(박자 확인 5초). `NetPost.busBodyBad` 도 `resultCode 99` 를 못 받은 것으로 쳐 다른 길(route-v2 `/bus-tago`)로 다시 받는다. 10분 화면 캐시(`BUS_FRESH_MS`)는 그대로.
- **gildongmu-bus(`workers/src/bus.js` → `guarded/bus.js`)**: 캐시 가능한 요청이 HTTP 200 + `resultCode 99` 면 후보 주소(키 모양 · 매개변수 순서가 달라 엣지 캐시 열쇠가 서로 다르다)를 바꿔 최대 두 번(150·300ms 뒤) 다시 받는다 → 오류가 엣지 캐시에 굳어 모두에게 가지 않는다. 시험: `bus_worker_retry.test.mjs`(새 — CI 묶음 `build-shell.yml` 에는 아직 못 넣음: `.github/**` 는 이 작업 공간에서 못 씀).
- **탭 전환 느림**: 탭 이동 경로 자체는 캐시 화면 0초 · 새로 받기 120ms 미룸(변경 없음). 찾은 것: `saveBusSkeleton` 이 **디스크 읽기 전용 줄(`ioExec` 스레드 1개) 안에서 서버 통신(최대 8초)** 을 해 그동안 다른 탭의 캐시 화면 읽기가 뒤에 섰다 → 따로 달리는 스레드(`shell-bsk`)로 뺐다. 그리고 버스 탭에서 보이는 '도착 정보 불러오는 중…' 이 8~10초 가는 것은 위 ⑤(세션 소진 · 재시도)가 주된 원인이다. ⚠ 위치 칸(약 110m)이 바뀌면 그 칸의 캐시 화면이 없어 다시 로딩된다 — GPS 가 칸 경계에서 흔들리는 경우의 완화(칸 이력 · 이웃 칸 도착정보 빌리기)는 이번에 넣지 못했다.
- **경로 탐색에서 경로만 먼저 나오고 나머지 화면이 뒤늦게 나옴**: s330 이 결과를 먼저 올리려고 홈 카드(AI 승무원 · 혼잡도 · 대화)를 0.5초만 기다렸다 → 카드가 뒤늦게 끼어들어 화면이 밀렸다. 첫 탐색도 **2초(`HC_FIRST_WAIT_MS`)** 까지 기다려 한 번에 그린다(카드가 그보다 늦으면 s330 처럼 도착하는 대로 끼움). 탭·편을 넘길 때는 1.5초 그대로.
- 시험: `map_engine` 269 · `screen_native` 12 · `shell_native` 136(ShellJvmTest 포함 — `busBodyBad` 99) · 전체 `test/*.test.js` 통과 · `guard_workers`/`guard-wrap --check` 최신. ⚠ **실기기 미확인**(안드로이드 SDK 가 없는 작업 공간이라 ShellActivity · ScreenView 는 문법 확인까지 — CI 의 android.jar 컴파일로 최종 확인).
- 한계(솔직하게): 원본 도착값이 1분 단위라 ±30초 어긋남은 남는다. 대신 **낡은 값을 '곧 도착'으로 붙들지 않고 · 틀린 값을 확인 중으로 내리고 · 더 자주 받는다**. 카카오버스와 같은 정확도는 같은 원본(또는 더 촘촘한 위치 API)이 있어야 한다.
- 배포: 엔진 워커 붙여넣기(`route-v2-2026-11-18s461`) + gildongmu-bus 워커(`workers/guarded/bus.js` 배포된 코드와 먼저 대조) + 앱 새 빌드(PR #4 `engine-s460-gyul` 에 얹음).

## s462 (2026-11-20) — 버스 정류장 · 도착정보 "3초 안에" (YJ: "카카오는 바로 뜨는데 우리는 바로 안 뜨는 게 너무 많다") — 엔진 `route-v2-2026-11-20s462` · gildongmu-bus 워커 · 앱 새 빌드
- **실측(2026-11-20 오후, 실제 배포된 s461 엔진 · 전국 50곳 · 앱과 같은 순서로 정류장 전용(svb 300) + 전체(svb 2200) 동시 요청 → 남은 주소는 기기처럼 받아 다시 요청)**: 정류장 **48/50곳 3초 이내**(못 뜬 2곳은 그 좌표에 정류장 자체가 없음 — 인천 송도 공원 한가운데 · 강릉) · 첫 도착정보 42/50 · 핵심 도착(a·f·g·h) 전부 38/50 · 경유노선(덤)까지 전부 16/50. 3초를 넘긴 곳: 부천역 15.5초 · 진주 14초 · 안동 6.7초 · 익산 4.8초 · 청주 5.6초 · 인천 계양 8.7초 · 고양 8.9초 · 세종 8.7초 · 목포 12.2초 · 여수 10초 · 대구 동대구역 28초(이 중 일부는 **측정이 공공 API 에 짧은 시간 연속으로 쏘아** 생긴 일시 지연이 섞였다 — 같은 대구를 20분 뒤 다시 재니 도착정보 0.2~1.6초).
- **구조적 원인 4개**: ① 경유노선(getSttnThrghRouteList · t/u) · 좌표 정류장(t100+) · 노선 정류장(r) 호출은 **버스 워커 TTL 0 · 서버 캐시 없음**이라 매번 2~21초 — 도착정보 8곳 + 경유노선 8곳을 한꺼번에 부르니 서로 느려지기도 했다. ② 서버 대기(`mapSvArrWait`)가 **모든 덤이 올 때까지 예산(2.2초) 끝까지** 붙들었다. ③ 앱은 캐시 화면이 있으면(`keep`) **방면 r 만** 덤으로 쳐서, 느린 경유노선 하나(최대 20초)가 새 도착정보를 붙잡았다. ④ 좌표 정류장 → 바꾼 ID 도착정보는 기기가 요청을 한 바퀴씩(2~4번) 더 돌아야 했다.
- **엔진(`engine/map-worker.js` → 번들 MAP ENGINE 구간 · 버전 `route-v2-2026-11-20s462`)**: `mapSvStaticCls` — 경유노선 · 좌표 정류장 · 노선 정류장 목록은 **조회 종류(tl/rl) 열쇠로 데이터센터 캐시 12시간**(빈 목록 · 오류 봉투는 굳히지 않는다 · KV 는 쓰지 않아 쓰기 한도 보호) — 서버가 받을 때와 `/bus-tago`(기기 직접 받기 · 두 번째 길) 모두. 새 요청 신호 `f.bus.svo=1`(새 앱): ⓐ 도착정보 core 를 먼저 띄우고 경유노선은 core 가 오거나 0.5초 뒤에 ⓑ core 가 다 오면 덤은 0.25초만 더 기다리고 응답 ⓒ 시간이 남으면(전체 약 svb+0.6초) **같은 요청 안에서 최대 3바퀴**(좌표 정류장 → 바꾼 ID 도착정보) ⓓ 응답 뒤에도 못 끝낸 받기는 `waitUntil` 로 끝까지 → 캐시 · 5초 기억에 채워져 기기의 다음 요청이 즉시. **옛 앱(svo 없음)은 예전 그대로**(동시 · 예산 끝까지 · 한 바퀴).
- **gildongmu-bus(`workers/src/bus.js` → `guarded/bus.js`)**: 경유노선 · 좌표 정류장 · 노선 정류장 목록 TTL **6시간**(메모리 + 데이터센터 Cache API `HIT-S` · 검증된 본문만 · 빈 목록/오류 봉투 제외 · 업스트림 `cacheEverything` 은 쓰지 않는다 — 200 상태 오류 봉투가 6시간 굳는 것을 막는다 · 큰 본문(노선 정류장)은 메모리 대신 Cache API 만). 도착정보는 10초 그대로.
- **앱(`MapCore`·`NetPost`)**: `optionalKey` — 경유노선(t·u 0~99) · 방면 r 만 남았으면 캐시 화면 위에도 지금 그린다(좌표 정류장 t·u 100+ · 도착정보는 아님) · 요청에 `"svo":1` · 보조 길(키 2개) 시작 1.5초 → 0.9초(`HEDGE_LATE_MS`).
- 시험: `map_server_fetch` 82(+18: 경유노선 캐시 · svo 덤 안 기다림 · waitUntil 이어받기 · 두 번째 바퀴로 요청 횟수 감소 · /bus-tago 캐시) · `bus_worker_static.test.mjs`(새 8) · `shell_native` 137(ShellJvmTest 에 optionalKey · needOptionalOnly) · CI 매트릭스 + guard · bus_worker 전체 통과. ⚠ **실기기 미확인**.
- 한계(솔직하게): 처음 가는 동네의 **도착정보 자체**(TAGO 실시간)는 공공 API 가 1~5초(가끔 10초 이상) 걸리고 캐시할 수 없다(낡은 숫자를 보여 주지 않는다는 원칙) — 이 부분은 헤지(두 키 · 0.9초)와 몰림 방지로 줄였지 "카카오 개인 서버"처럼 0초로 만들 수는 없다. 경유노선 · 좌표 정류장 · 노선 정류장은 두 번째 방문부터 즉시.
- 배포: ① gildongmu-bus 워커 붙여넣기(`workers/guarded/bus.js` — 배포된 코드와 먼저 대조) ② 엔진 워커 붙여넣기(`route-v2-2026-11-20s462`) ③ 앱 새 빌드(옛 앱도 ①②만으로 경유노선 캐시 이득을 본다 · svo 신호와 덤 안 기다림은 새 앱부터). Play 반영 시점은 비공개 테스트 종료 후(PR #4 설명 참고).

## s463 (2026-11-20) — API 호출량 조절 + 카카오식 공유 (YJ: "API호출량 조절 및 기술적으로 최대한 카카오처럼 구현" · "NCP서버는 비용때문에 클라우드플레어만" → 클라우드플레어 전용) — 엔진 `route-v2-2026-11-20s463` · gildongmu-bus 워커 (앱 변경 없음)
- **배포 순서(s462 와 합쳐서 한 번에)**: ① gildongmu-bus 워커 붙여넣기(`workers/guarded/bus.js` — s462 + s463 모두 들어 있다) ② 엔진 워커 붙여넣기(`engine/route-v2-worker.ascii.js` · 버전 `route-v2-2026-11-20s463`) · 앱은 s462 빌드 그대로. 배포 뒤: `GET /health` 의 version 확인 → `GET /bus-budget?refresh=1&probe=1` 로 모드 · 요금제 확인.
- **발견**: 지도 서버(`mapSvOne0` · `/bus-tago`)가 공공 API 로 내는 호출은 `live_usage` 에 **전혀 세어지지 않았다**(세던 곳은 버스 워커 `bus.tago.arr` 와 route-v2 라이브 `tago.*` 뿐). 그래서 하루 사용량이 실제보다 적게 보였다.
- **엔진(`engine/map-worker.js` → 번들)**:
  - 세기: `map.arr.tago|seoul|gbis`(나간 호출 — 바인딩 길도 포함) · `map.hedge`(헤지로 더 띄운 호출) · `map.arr.saved`(5초 기억/공유 캐시로 아낀 호출) · `map.st`(정류장·노선 목록) · `map.etc`. `handleScreenMap`/`handleBusTago` 가 `_liveCtx` 를 알려 주고 끝에 `usageFlush(env)`(isolate 당 1분에 한 번 D1 에 올림).
  - 조절기 `mapSvBudRefresh`: 오늘(한국 날짜) `live_usage` 를 **뒤에서 1분에 한 번**(응답을 막지 않음 · 1.5초 포기 · 못 읽으면 지난 모드 유지) 읽어 TAGO(50만/일 — `TAGO_ARR_LIMIT` 로 바꿈) · 서울(1만/일 — `SEOUL_ARR_LIMIT`) 모드를 따로 정한다. 70% = saver · 90% = critical. 합산 열쇠: TAGO = `bus.tago.arr + map.arr.tago + tago.env-key + tago.env-key2` · 서울 = `bus.seoul.arr + map.arr.seoul`(**가정**: gentle-lab 바인딩이 같은 호출을 `bus.*` 로 또 세지 않는다 — 두 번 세면 모드가 일찍 올라갈 뿐이고 도착정보가 최대 9~15초까지 기억될 뿐이다).
  - 모드별 효과(도착정보만): 5초 기억 + 공유 캐시 TTL **5 → 9 → 15초**(15초를 넘기지 않는다 — s454 의 '지나간 버스' 교훈) · 헤지 지연 **0.7 → 1.2 → 1.8초** · 세 번째 길(헤지 3번째)은 saver/critical 에서 띄우지 않는다. 정류장·노선 목록은 도착정보와 **쿼터가 따로**(BusSttnInfo 등)라 조절 대상이 아니다.
  - 공유 캐시(`mapSvArrGet/Put`): 도착정보(TAGO · 경기 · 서울) 정상 본문을 데이터센터 Cache API 에 `x-at`(받기 시작한 시각) 과 함께 30초 max-age 로 두고, **TTL 안에서만** 쓴다. 빈 목록 · 오류 봉투 · 열쇠가 박힌 주소는 두지 않는다. `/bus-tago`(기기 직접 길)도 같은 캐시(`X-Cache: HIT-A`).
  - **무료 요금제 하위 요청 50개 한도 대비**(문서: Cache API 호출도 하위 요청 한도를 나눠 쓴다): 요청 하나(`mapSvResolve`) 안에서 fetch · Cache API · KV 를 세어(`ops`) 32개를 넘으면 이 공유 캐시는 건너뛴다. **요금제는 모른다** — `/bus-budget?probe=1` 이 Cache API 를 60번 불러 50번째에서 막히면 무료, 모두 되면 유료로 알려 준다. 무료라면 **s462 의 콜드 첫 요청(정류장 + 도착정보 8 + 경유노선 8 + 캐시 쓰기)도 50개에 닿을 수 있다** → 그때는 알려 줘야 한다.
  - 진단: `GET /bus-budget[?refresh=1][&probe=1]`(모드 · 사용량 · 한도 · 비율 · TTL · 요금제) · `/screen/map` 응답 머리 `X-Bus-Mode: tago모드/seoul모드`.
- **gildongmu-bus(`workers/src/bus.js` → `guarded/bus.js`)**: 같은 조절기(`budRefresh` — 요청 시작에 뒤에서 · `budTtl`): 도착정보 캐시 TAGO **10 → 12 → 15초** · 서울 **15 → 20 → 25초** · 경기는 그대로 10초 · 정적 목록(6시간)은 무관. `/usage.json` 에 `budget`.
- 시험: `map_server_fetch` 82 → **135**(+53: 순수 계산 · D1 읽기/1분 · 실패 유지 · 공유 캐시 TTL 5/9/15 · 비공유 조건 · 세기 · 헤지 지연/횟수 · 머리 · /bus-budget · probe) · `bus_worker_static` +10(모드별 TTL · 서울/TAGO/경기 분리 · D1 실패) · `shell_native` 138(s174/s454 정규식 갱신 + s463 구조 시험) · 전체 54개.
- **한계(솔직하게)**: ① 공유는 **같은 데이터센터 안**에서만(Durable Object 없이는 전 세계 단일 복사본이 불가능 · 무료 요금제 · 쓰기 한도 때문에 쓰지 않음). 사용자가 적은 지금은 같은 정류장을 5초 안에 두 번 부르는 일이 드물어 **절감 효과는 사용자가 늘수록 커진다**. ② 카카오처럼 서버가 모든 정류장을 미리 끌어다 두는 방식은 이 구조로는 못 한다(cron 은 사용자와 다른 데이터센터 · KV 쓰기 1000/일). ③ 처음 가는 동네의 TAGO 도착정보 자체(1~5초, 가끔 10초 이상)는 그대로 — 낡은 숫자를 보여 주지 않는 원칙. ④ D1 쓰기: 세는 키가 늘어(isolate 당 분당 ~5행) 활성 isolate 가 많으면 무료 D1 쓰기 한도(10만 행/일)에 가까워질 수 있다 — 필요하면 `usageFlush` 간격(60초)을 늘린다.

## s464 (2026-11-20) — 첫 도착정보 3초 안 (YJ: "클라우드플레어 배포 다했어. 검토하고 3초 이내 다 들어오는지 체크하고 아닐시 해결방안 제안" → "순서대로 해줘") — 엔진 `route-v2-2026-11-20s464` · 앱 새 빌드(선택)
- **실측(2026-11-20 밤 · 배포된 s463 · 신규 전국 50곳 · 앱과 같은 순서 A(svb 300)+B(svb 2200) 동시 → 남은 주소는 기기처럼 받아 다시 요청)**: 정류장 **47/47곳 3초 이내**(중앙 1.2초 · 최대 1.3초) · 첫 도착정보 **콜드 26/46곳(57%) · 5분 뒤 재측정 39/47곳(83%)** · 모든 카드 완성 3초 이내 20/47 → 31/46. 권역별 콜드 첫 도착정보: 수도권 16/16 · 광역시·세종 3/12 · 중소도시 7/18. TAGO 사용량 하루 4,142/500,000(0.83%).
- **3초 초과 원인(콜드 20곳)**: ① 전체 요청(B)이 서버 대기 상한 ≈3.1초(2.2+0.6+왕복)까지 붙잡힘 17곳(그중 12곳은 이미 도착정보 일부가 있었다 — 가장 느린 정류장을 기다림) ② 상류 TAGO 콜드 지연 1.5~5.5초(제천 · 안동 · 거제 · 통영 …; 같은 안동 정류장이 몇 분 뒤 0.4~0.6초 — 편차가 큼) 8곳은 B 에도 도착정보 0건 ③ 앱이 A(1.2초)를 받고도 B 가 올 때까지 기기가 놀았다 ④ **(측정 도구가 놓친 것)** 앱 `mapBodyApply` 는 도착정보를 더 받아야 하면(`shownNow` 거짓) 중간 화면을 그리지 않아, 서버가 먼저 준 도착정보도 가장 느린 한 곳을 기다리며 안 보였다.
- **엔진(`engine/map-worker.js` → 번들 · `route-v2-2026-11-20s464`)**:
  - ① 조기 반환 `mapSvArrWait`(svo): 쓸 만한(버스가 있는) 첫 a·f 도착정보가 오면 **0.4초만(받기 시작 0.6초 이후) 더** 기다리고 돌려준다(`MAPSV_EARLY_GRACE_MS`/`MIN_MS`) — 못 받은 정류장은 `waitUntil` 로 응답 뒤에서 계속(캐시에 채움) · 같은 요청 안의 추가 바퀴는 건너뜀(`earlyRet`). 예전 앱(svo 없음)은 그대로.
  - ② A(정류장만 먼저 · svo · svb ≤300 · res 에 정류장 본문 없음) 요청은 **도착정보를 받지 않는다**(`stopsOnly`) — 전체 요청과 같은 곳을 두 번 부르던 것(공공 API 호출 절감) + 정류장 표시 ≈1.2초 → ≈0.6~0.9초. 정류장을 이미 받은 뒤 바퀴(svb 300)는 예전 그대로.
  - ③ 가까운 정류장 셋(a0~a2 · 즐겨찾기 f0~f2)의 도착정보는 **normal 모드에서 두 길(키1·키2)을 동시에**(`MAPSV_NEAR_GAP = 0`) — 상류의 느린 꼬리를 피함. saver/critical(70%/90%) 은 예전 간격 · 호출은 `map.hedge` 로 센다. 사용량이 하루 1% 미만이라 여유가 크다.
  - ④ 정류장 `0건`: 청라 한 지점이 같은 자리인데 어떤 때는 0건(D1 이 잠깐 빈 값) → 결과가 empty 이고 요청이 1.5초 안이며 pin(지도에서 고른 곳)이 아니면 **캐시를 건너뛰고(nf=1) 한 번만 다시 받는다**(`map.empty.retry`/`map.empty.fix`).
  - ⑤ 엔진을 터뜨린 받은 본문(`f.bus.res` 한 개)이 500 을 만들던 것(콜드 측정에서 `/screen/map` 500 두 번 — 원인은 재현 안 됨) → `mapSvSalvage`: 범인 본문 하나만 빼고 다시 그린다(빠진 곳은 '불러오는 중' → 기기가 다시 받음) · 안 되면 예전처럼 500 · **마지막 일은 `/bus-budget` 의 `lastErr`**(stage `salvage`/`500` · key · msg · 본문 앞 160자)에 남고 `map.err.*` 로 센다 — Cloudflare 로그 없이 원인을 볼 수 있다.
- **앱(`ShellActivity`)**: ⑥ `mapBodyApply(…, progressive)` — 정류장만 먼저 그린 화면 위에 B 가 오면 받은 도착정보부터 **바로 채워 그리고** 이어 오는 곳도 오는 대로(partial) 그린다 · ⑦ `busEarly` — A 를 그린 뒤 B 가 0.7초 안에 안 오면 가까운 3곳(a0~a2) 도착정보를 **기기가 직접 한 번 더**(서버와 별개의 길 — 먼저 오는 쪽이 이김) 받아 `busPaint`(엔진이 그림). 앱은 받아서 전달만. ⚠ 안드로이드 SDK 가 없어 컴파일 · 실기기 확인은 못 했다(정규식 시험만) — 새 빌드 때 확인. **Play 배포는 폐쇄형 테스트 종료 뒤.**
- 시험: `map_server_fetch` 135 → **152**(조기 반환 · 모두 빠를 때 · 정류장만 먼저 · 이중 요청 normal/saver · 0건 재시도 · 진짜 빈 곳 · pin · 오류 본문 제거 · lastErr) · `shell_native` 139(s160/s174/s200 정규식 갱신 + s464) · 전체 `test/*` 74개 파일 통과.
- 배포(서버만으로도 효과 · 앱 변경 없이): **엔진 워커 붙여넣기(`engine/route-v2-worker.ascii.js` · `route-v2-2026-11-20s464`)** → 배포 뒤 `/health`(버전) · `/bus-budget`(`lastErr` 필드) 확인 · 앱 새 빌드는 ⑥⑦ 이득(옛 앱도 ①~⑤ 이득).
- 한계(솔직하게): 처음 가는 동네의 도착정보 자체는 상류(TAGO)가 1~5초 걸릴 수 있어(제천 · 안동 · 거제 · 통영 …) "도착정보 3초 보장"은 불가능 — 이중 요청(③) · 기기 직접 한 번 더(⑦) · 조기 반환(①)으로 3초 이내 비율을 끌어올리는 것이 목표. 대도시 자체 BIS API(부산 · 대구 · 대전 · 광주 · 울산)는 키 발급(사용자)이 필요해 미착수. 동해(우리 DB 기준 990m 안 정류장 없음) · 전주 혁신도시(최근접 403m — 검색 반경 밖) · 속초(정류장 2곳 모두 도착 데이터 없음)는 속도가 아니라 데이터 문제.

## s465 (2026-11-20) — 서울 TOPIS 응답이 JSON 으로 올 때 정류장을 통째로 놓치던 문제 (s464 배포 검증 중 발견)
- **증상**: 서울 사당(37.4875,126.9906) 근처에서 `/screen/map` 이 항상 `st:"empty"`("주변에 정류장을 찾지 못했어요"). D1 에는 163m 이내 정류장이 있고, 서울 TOPIS 응답(`bres.tp`)에도 33곳이 들어 있었다(4번 연속 같은 결과).
- **원인**: TOPIS(ws.bus.go.kr) 응답이 이 좌표에서는 XML 이 아니라 JSON(`{"msgBody":{"itemList":[…]}}`)으로 왔고, 엔진(`mapSeoulStops`·`mapSeoulArr`)은 XML(`<itemList>`)만 읽어 0곳으로 처리했다. TOPIS 가 비면 경기 GBIS(1곳, 370m 밖)로 넘어가고 반경 300m 필터에서 모두 걸러져 빈 화면. 즉 s464 회귀가 아니라 기존에 있던 해석 구멍(옛 엔진에서도 같은 입력으로 재현 확인).
- **수정**(`engine/map.js`): `mapTopisItems`·`mapTopisVal`·`mapTopisErr` 추가 — XML · JSON(항목이 1개여서 객체로 오는 경우 포함) 겸용, 오류 봉투(headerCd 1~9)는 XML · JSON 모두 빈 목록. `mapSeoulStops`(정류장)와 `mapSeoulArr`(도착정보) 둘 다 적용. (`engine/map-worker.js`): `mapSvOkBody('tp')` · `mapSvArrOk` 가 JSON itemList 도 정상 본문으로 인정(공유 캐시에 둘 수 있게).
- **시험**: `test/map_engine.test.js` ⑦-d 신설(JSON=XML 같은 4곳 · 항목 1개 객체 · 오류/깨진/빈 글 0곳 · `mapStopsOf` · 사당 재현 · `mapBusReady` · 도착정보 JSON), `test/shell_native.test.js` s465. 전체 71개 파일 통과. 옛 엔진 + 같은 입력 = EMPTY 재현, 새 엔진 = 정류장 표시.
- **배포**: `route-v2-worker.ascii.js`(ENGINE_VERSION `route-v2-2026-11-20s465`) 한 파일만 붙여넣기. 확인: `/health` · `/bus-budget` 의 ver 가 s465.
- **한계**: TOPIS 가 왜 이 좌표에서만 JSON 으로 오는지(BUSAPI 중계/캐시 쪽 형식 차이로 보임)는 확인 못 함 — 엔진이 둘 다 읽으므로 증상은 해결되지만 근본 원인은 버스 서버(gildongmu-bus) 쪽에서 볼 일.
- **범위 확인(배포 s464 실측)**: 서울 12곳(원 좌표 6 + 어긋난 좌표 6) 전부 `bres.tp` 가 JSON 이었다(12/12). 버스 서버 바인딩(`BUSAPI /tago?url=ws.bus.go.kr…`)은 정류장(getStationByPos)·도착정보(getStationByUid) 모두 JSON 을 주고(필드 이름은 XML 과 같고 값은 문자열, 일부 null), route-v2 자신의 `/bus-tago` 는 XML 을 준다. 그래서 s464 까지는 서울에서 TOPIS 를 못 읽어 TAGO · 우리 표(D1)로 대신 그렸다(정류장은 나왔지만 TOPIS 가 아닌 출처 · 사당처럼 가까운 정류장을 통째로 놓치는 곳 발생). s465 로 TOPIS 를 다시 읽는다 — 서울 도착정보는 이제 TOPIS(arsId) 로 받으므로 배포 직후 서울 몇 곳에서 도착정보가 뜨는지 다시 재 볼 것.

## s466 (2026-11-21) — 병목 측정(낮 시간 62곳) + 추가 도착정보 바퀴 한도 + 단계별 진단/시험 스위치 (YJ: "계속 테스트 해줘. 병목부분 찾고")
- **낮 실측(s465 배포본, 오전 9시대, 같은 방식 62곳·새 좌표 칸)**: 서울은 s465 로 TOPIS 가 살아나 B 응답 0.6~0.9초에 도착정보까지 완성. 비서울(TAGO·GBIS): 정류장은 전부 3초 안(최대 1.3초, 한 사람처럼 1곳씩 잰 값), 첫 도착정보 3초 안 41/49(84%) · 중앙값 1.0초, 도착정보 전체 3초 안 27/45. 3곳씩 동시에 돌리면 부하가 3배라 더 나쁘게 나온다(첫 도착정보 중앙값 1.6초 · 마감(≈3.1초) 도달 17%) — 측정 도구의 동시성이 결과를 흔든다는 점에 주의.
- **병목 ①(확정, 고침)**: 마감(약 3.1초)에 걸린 응답 6건 중 3건(부산 동래 · 서면 · 순천)은 첫 바퀴에서 도착정보를 이미 받았는데 같은 요청 안의 2·3번째 바퀴(좌표로 다시 찾은 정류장 t100+ · 바꾼 ID 도착정보)가 끝날 때까지 붙잡혀 응답이 늦었다. → `MAPSV_W2_CAP_MS=700`: 쓸 만한 도착정보(a·f, mapSvArrOk)를 처음 받은 때부터 추가 바퀴는 합쳐서 0.7초까지만 기다리고 돌려준다(빠른 경우는 예전처럼 한 요청에서 끝까지 — 시험 13-b). 못 끝낸 것은 waitUntil 로 응답 뒤에서 계속 받고 기기가 이어 받는다.
- **병목 ②(원인은 정리, 완화책은 측정 뒤)**: 마감 사례 나머지(광주 충장로 · 정읍 · 수원)는 첫 바퀴 도착정보 자체가 2초 넘게 느렸다(상류 TAGO/GBIS). 상류는 평소 0.07~0.5초지만 약 1~4%의 호출이 3.5~8초 멈춘다(/bus-tago 에서 3.94초 = 시간 제한 3.5초 + 재시도 0.44초로 재현 · 한 번은 16개가 8초 동시에 멈춤). 한 요청이 내보내는 호출이 10~20개라(Cloudflare 는 요청 하나당 동시 외부 연결 6개 · 초과분은 줄 섬 — `/bus-split-test` 에서 6개 중앙 151ms · 12개 294ms 로 확인) 멈춘 호출이 자리를 오래 잡는다. 정류장 1~3곳 요청은 마감 0/10, 4~6곳 3/18, 7~8곳 7/30.
- **진단/시험 스위치**(요청 `f.bus.dbg=1` 일 때만 · 이 요청에만): 응답 `info.svt` = {ms, budget, waves, tune, r:[{r 바퀴 · w s/a/x · t0 · t1 · wb 기다린 한도 · early · cap 한도 적용 · ks:[[키, 완료 ms 또는 -1]]}]}. 조절 `f.bus.tune` = {old:1 예전 동작(추가 바퀴 한도 없음) · w2:ms · to:ms(시도 시간 제한 500~6000) · gap:ms(느린 도착정보에 동시에 한 번 더 띄우는 간격 100~3000) · near:ms(가까운 셋 두 번째 길 간격 0~3000)}. 같은 시각 · 같은 도시에서 예전/새 방식을 번갈아 비교하는 용도(dbg 없이 tune 만 보내면 무시).
- **시험**: map_server_fetch ⑬(13-a 느린 좌표 목록 2.5초에도 1.5초 안에 돌려줌 · old 는 기다림 · 13-b 빠르면 한 요청에서 도착정보까지 · 13-c svt 구조/tune/무시) 포함 158 · 전체 71개 파일 통과. shell_native s466.
- **배포**: `route-v2-worker.ascii.js`(ENGINE_VERSION `route-v2-2026-11-21s466`) 한 파일. 확인: /health · /bus-budget ver 가 s466.
- **다음**: 배포 뒤 같은 도시에서 old vs 새 A/B(번갈아 · 20초 간격), `svt` 로 마감에 걸린 바퀴 · 상류 멈춤(시도 시간 제한/hedge 간격) 조절 효과 측정. 멈춘 연결 취소(AbortController)는 tagoAttempts(번들 바깥)에 signal 을 넣어야 해서 측정 결과를 보고 결정.

### s466 배포 검증 (2026-11-21 낮 10시대 · 배포된 s466 · 전국 62곳 · 앱과 같은 순서 + 두 길 경주 · 한 곳씩 순서대로)
- **측정 방식(앱 모양)**: A(svb 300)+B(svb 2200) 동시 → 남은 주소는 기기처럼 두 길(gildongmu-bus `/tago` · route-v2 `/bus-tago`, 1.5초 늦은 헤지)로 받아 다시 요청, `info.nx`(방향 이름)는 다음 요청에 실어 보내고 `r번호` 본문은 그 요청 안에서만 쓴다(기기에 두지 않는다). 좌표는 각 지점의 0.001° 칸에서 무작위로 어긋낸 값 · `dbg=1`. (측정기: 세션 스크래치패드 `harness_v4.js` — 브라우저 `window.__H` · 결과는 localStorage 에도 남김)
- **정류장**: 정류장이 있는 55곳 **55/55 3초 이내**(중앙 0.62초 · 최대 2.03초). 정류장 단계(서버)는 중앙 306ms · p90 1.06초 — D1(우리 표)이 0.3초에 오고 TAGO 가 0.7~1.6초 걸리지만 `mapBusReady` 가 둘 중 먼저 온 쪽으로 넘어가므로 느린 TAGO 를 기다리지 않는다(기다리는 경우는 D1 이 이 반경 안에 정류장이 없을 때뿐). 클라이언트-서버 왕복 중앙 +0.33초.
- **첫 도착정보**: 도착정보가 나온 54곳 중 **52곳(96%) 3초 이내** · 중앙 1.35초 · p90 2.17초. 서버 마감(≈3.1초)까지 간 B 응답은 55건 중 2건. 3초를 넘긴 곳은 인천 송도 6.6초 · 익산 9.5초 — 둘 다 서버의 도착정보 8~10건이 **전부** 2.8초까지 못 받았고(`ks` 모두 -1) 기기 두 길로 받아도 2.5~5초 걸렸다 = 상류(TAGO 인천/익산) 순간 저하. 따로 다시 잰 부산 동래 3회 중 1회도 같은 증상(서버 B 가 3초에 `a5` 한 건이 멈추고 나머지는 오류/빈 본문 → 도착정보 0건, 기기 경로도 10초) — 같은 자리가 다른 때는 0.9초(상류 일시 저하). 전체 약 75건 중 약 5%.
- **'주변에 정류장을 찾지 못했어요' 7/62(고양 일산 · 세종 보람 · 원주 · 속초 · 청주 · 안동 · 김해)**: 실패가 아니라 **300m 안에 정류장이 없는 곳**이었다(내 무작위 좌표). 같은 좌표를 다시 불러도 같고 정류장 단계는 0.3~1.6초에 정상 응답(D1/TAGO 가 모두 응답). 일산은 348 · 369 · 434m 에 정류장이 있는데도 빈 화면 — 설계(`MAP_NEAR_R=300` "300m 밖은 하나도 넣지 않는다")대로다. 조회 반경(`MAP_QR`=450m)으로 이미 받아 둔 값이라 **0건일 때만 450m 까지 넓혀 가장 가까운 곳을 보여 주는 것**은 호출 추가 없이 가능(제안 — 제품 규칙이라 아직 안 바꿈). 또 빈 결과는 `map.empty.retry`(다시 받기) 때문에 왕복이 +0.8~1.2초 늘어 2.3~3.0초에 알려 준다.
- **도착정보 '완성'(`st:ok`)**: 3초 이내 23/45(중앙 3.0초) — 이건 도착시간이 아니라 **방향 이름('→○○방향')** 까지 끝난 시각이다. 노선 경유 정류장 목록(`r번호` · 한 번에 4노선 · 15KB 본문)이 라운드(약 0.4~1.2초)마다 이어서 오고, 노선이 많은 곳(청라 · 춘천 · 충주 · 전주)은 6라운드로도 다 못 끝낸다(`nx` 를 돌려보내는 앱 방식으로 재측정: 10곳 중 5곳 완료 · 나머지는 노선이 더 있어 계속). 도착시간은 이미 화면에 있고 방향 이름만 오는 대로 채워진다. (측정기가 `nx` 를 안 보내던 초기 측정에서는 같은 `r0` 를 되풀이 요청해 보였으나 앱 방식으로 고치니 사라졌다 — 측정기 문제.)
- **결론**: 서버 쪽 병목은 s464~s466 으로 해소(정류장 0.3~0.6초 · 도착정보 96%가 3초 이내 · 서울은 TOPIS JSON 으로 0.6~0.9초). 남은 약 4~5%는 상류(TAGO) 순간 저하로 서버 · 기기 두 길이 함께 느려지는 경우 — 헤지로 못 피한다(같은 상류). 낡은 숫자를 보여 주지 않는 원칙 때문에 캐시로 가릴 수도 없다.
- **다음 후보(근거 있는 순)**: ① 0건일 때 450m 까지 넓혀 가장 가까운 정류장 표시(호출 추가 없음 · 제품 규칙 변경이라 확인 필요) ② `mapSvArrWait`: 정류장 7/8곳이 오류·빈 본문으로 확정됐는데 1곳이 멈춰 마감까지 붙잡히는 경우 — 확정된 것만으로 일찍 돌려주고 멈춘 1곳은 기기가 받게(동래 사례) ③ 방향 이름 라운드: `MAP_NX_ASK` 4→6~8(라운드 수 감소 · 동시 연결 증가 — 시험 필요) ④ 앱 새 빌드(s464 `progressive` · `busEarly`)는 컴파일·실기기 확인 후 폐쇄형 테스트 종료 뒤 배포.

## s467 (2026-11-21) — 멈춘 호출 끊기 · 일부만 멈추면 일찍 응답 · 방향 이름 서버 채우기 (YJ: "2, 3번 먼저해줘") — 엔진 `route-v2-2026-11-21s467`
- **근거(s466 낮 실측)**: 마감 도달 · 3초 초과의 남은 원인은 상류(TAGO) 지연인데, ① 멈춘 호출을 끊지 않아(`Promise.race` 로 시간 제한만 알리고 fetch 는 계속) Cloudflare 요청당 동시 연결 6칸을 오래 잡았고 ② 쓸 만한 도착정보가 없을 때(밤 · 오류 · 빈 본문) 대부분이 끝났어도 멈춘 1~2곳 때문에 마감(≈3.1초)까지 붙잡혔으며(부산 동래: 7곳 0.15~0.3초에 끝, 1곳이 3초 멈춤) ③ 방향 이름('→ ○○방향')은 기기가 노선 정류장 목록(r · 15KB)을 4노선씩 여러 바퀴(청라 · 춘천 · 충주 · 전주는 6바퀴로도 못 끝냄) 받았다.
- **② 끊기**: `mapSvOne0` 의 시도마다 `AbortController` — 시간 제한(기본 3초 · 본문 읽기까지 포함)을 넘기면 끊고, 헤지에서 한 길이 정상 본문을 주면 아직 가는 다른 길을 끊는다. `mapSvAttempts` 의 시도가 `sig` 를 받아 `x.run(inner, sig)` / `mapSvViaBinding(env, url, sig)` 로 넘긴다. **번들 바깥의 `tagoAttempts` 도 고쳤다**: `run: (inner, signal) => fetch(url, signal ? { signal } : void 0)`(키1 · 키2 · 기본키 · BUSAPI 바인딩 4곳 · 인자 없는 기존 호출은 그대로). 옛 번들(run 이 두 번째 인자를 안 받음)이어도 신호만 무시되어 동작은 같다.
- **② 일찍 응답**: `mapSvArrWait` 에 `settled` — 쓸 만한 도착정보(a·f)가 한 건도 없고 core(a·f·g·h·t/u 100+, d1 제외)의 75% 이상이 끝났는데 몇 곳만 멈춘 채 받기 시작 1초(`MAPSV_SETTLE_MS`)가 지나면 마감까지 안 붙잡고 돌려준다(`early`) — 남은 곳은 `waitUntil` 로 계속 받고 기기가 이어 받는다. 쓸 만한 도착정보가 오면 예전대로 `first`(+0.4초). 진단: `info.svt.r[].why` = all | first | to | settled. 끄기: `dbg=1` + `tune.nosettle=1`.
- **③ 방향 이름**: `mapSvNxFill` — 요청에 도착정보 바퀴가 없었고(`arrWaves === 0`, 즉 도착정보는 이미 기기에 있는 재요청) 남은 need 가 r 열쇠뿐이면(엔진이 다른 받기가 다 끝난 뒤에만 r 을 부탁한다) 서버가 그 목록을 한 번에 동시에(`mapSvOne` · 정적 목록은 데이터센터 12시간 캐시 · 버스 위치(est)는 항상 새로) 받아 엔진을 다시 돌려 `info.nx` 를 채워 돌려준다(최대 3바퀴 · 12건 · 전체 1.8초 · 큰 본문은 `res` 에만 · `bres` 에 안 싣는다). **도착정보를 막 받은 첫 응답(B)은 이 일로 늦추지 않는다**(r 은 need 로 남음 → 기기가 예전처럼). 못 끝낸 목록은 `waitUntil` 로 계속해 캐시를 채운다. 예전 앱(svo 없음)은 그대로. 끄기: `tune.nonx=1`. 하위 요청은 `ops` 로 센다(재요청에는 도착정보 바퀴가 없어 여유).
- **시험**: map_server_fetch ⑭(14-a 취소 신호 전달 · 지는 길 끊김 / 14-b 시간 제한 · 본문 멈춤 · 신호 없는 옛 run / 14-c 3/4 끝나고 1곳 멈춤 → 1초대 `settled` · nosettle 은 예전 / 14-d r 만 남은 재요청 채움 · 첫 응답은 안 받음 · nonx · 옛 앱 · 목록이 멈춰도 1.8초 안) → 169 · 옛 엔진(s466)에서 이 시험이 실패하는 것도 확인 · shell_native s467(번들 구조) + s199 정규식 갱신 142 · 전체 74개 파일 통과.
- **배포**: `route-v2-worker.ascii.js`(ENGINE_VERSION `route-v2-2026-11-21s467`) 한 파일 붙여넣기. 확인: /health · /bus-budget `ver`. 앱 변경 없음(옛 앱도 ②③ 이득 — ③은 svo 앱만).
- **측정 계획(배포 뒤)**: 같은 방식(62곳 · `window.__H` 측정기)으로 ② 마감 도달 · 첫 도착정보 · ③ 방향 이름 완료(`st:ok` 까지 바퀴 수 · 시간)를 s466 과 비교. A/B 는 `dbg=1` + `tune`(nosettle · nonx)로 같은 시각 번갈아. 확인할 것: Cloudflare 대시보드 Workers 오류(어제 저녁 8건 이후 0)와 `/bus-budget` lastErr · TAGO 사용량이 ③ 때문에 늘지 않았는지(재요청에서 r 을 서버가 받으므로 기기 경유 호출은 줄고 서버 호출은 늘지만 12시간 캐시라 총량은 비슷할 것).
- **한계(솔직하게)**: 상류(TAGO)가 서버 · 기기 두 길 모두 느린 순간(인천 송도 · 익산 · 부산 동래 사례)은 이걸로도 3초를 못 지킨다 — ②의 일찍 응답은 그때 기기가 2초 먼저 시작하게 할 뿐이다. ③의 응답 시간은 재요청 한 번에 최대 1.8초까지 늘 수 있다(방향 이름만 늦게 채우는 화면이라 도착시간 표시에는 영향 없음).

### s467 배포 검증 (2026-11-21 저녁 18시 30분대 · 배포된 s467 · 같은 62곳 · 앱 방식 측정기 `harness_v4.js` `H.run4` = nx 되돌려 보내기)
- **정류장**: 정류장이 있는 55곳 **55/55 3초 이내**(중앙 0.31초 · 최대 0.66초 — s466 낮: 중앙 0.62 · 최대 2.03). 정류장 없음 7곳은 s466 과 같은 곳(300m 안에 없음 — 지리 문제).
- **첫 도착정보**: 53곳 **53/53 3초 이내**(중앙 0.86초 · p90 1.39초 · 최대 2.31초 — s466: 52/54 · 중앙 1.35 · 최대 9.5초). 서버 마감(≈3.1초) 도달 0건(s466: 2건). `/bus-budget` lastErr null · 오류 0.
- **도착정보 '완성'(방향 이름까지, `st:ok`)**: 55곳 전부 도달 · 3초 이내 44/55(중앙 1.83초 · p90 4.35초). s466 은 45곳 중 23곳 · 10곳은 끝내 `need`. 요청 바퀴 평균 1.6 → 1.0. 느린 곳: 창원 29.2초 · 충주 22.0초 · 청라 9.8초 · 부평 6.5초 · 춘천 5.6초 — **첫 도착정보는 이미 1.4/1.4/2.3초에 화면에 있음**, 방향 이름 쪽만 늦음(원인: 노선 경유 정류장 목록(r)이 콜드 TAGO 에서 1.8~5.7초 — 서버 채우기 창 1.8초 안에 다 못 끝나 재요청이 2~3초 간격으로 여러 번).
- **같은 시각 A/B (s467 기능 끈 쪽 = `dbg=1` + `tune {nonx:1, nosettle:1}`, 새 쪽 직후에 같은 62곳 — 새 쪽이 정적 캐시를 먼저 데웠으므로 옛 쪽에 유리한 순서)**: 마감 도달 새 0 · 옛 2 · 첫 도착정보 ≤3초 새 53/53 · 옛 51/53(최대 5.97초 — 부산 서면 · 진주 4.9초) · 완성 도달 새 55/55 · 옛 41/55(14곳은 끝내 `need`: 청라 · 광주 북구 · 울산 삼산 · 춘천 · 충주 · 천안 · 전주 · 정읍 · 남원 · 군산 · 광양 · 경주 · 창원 · 서귀포) · 완성 ≤3초 새 44 · 옛 26. 완성 시각이 옛 쪽에서 6~27초로 늘어난 곳이 많음(대전역 10.2초 vs 1.8초, 경주 27.5초 포기 vs 1.2초).
  - 주의: ② 취소(AbortController)는 끄는 스위치가 없어 두 쪽 모두 켜져 있다 → 이 A/B 는 `settled` 와 서버 nx 채우기 효과만 가린다. 첫 도착정보 차이(서면 · 진주)는 상류 순간 지연이 섞였을 수 있다(한 번씩 측정).
- **호출량**: TAGO 사용 2378 → 2566(두 번 62곳 측정 + 기타) · 서울 585/10000 · 모드 normal.
- **남은 것**: ① 방향 이름 완성이 20초대인 도시(창원 · 충주) = 콜드 노선 목록. 후보: 첫 도착정보 응답 직후 `waitUntil` 로 r 목록 미리 받아 데워 두기(12시간 캐시 · 다음 재요청이 캐시 적중) · 서버 채우기 창(`MAPSV_NX_MS`) 확대. ② 정류장 0곳일 때 450m 확대(제품 규칙 — 승인 대기). ③ 앱 새 빌드(s464) 미컴파일 · GitHub 푸시 403(세션 소스에 `DullyYJ/subway-app` 추가 필요).

## s468 (2026-11-21) — 카카오만큼: 방향 이름 저장소(D1) · 300m 안에 없으면 450m 까지 (YJ: "너가 진짜 사용자라고 생각하고 카카오랑 비교했을때, 카카오만큼은 할 수 있게 수정해줘야해") — 엔진 `route-v2-2026-11-21s468`
- **실사용자 눈으로 본 카카오와의 격차(s467 저녁 62곳 실측 기준)**: 정류장 55/55 · 첫 도착정보 53/53 이 3초 안(중앙 0.31초 · 0.86초)이라 여기는 카카오 수준. 남은 두 가지: ① '→ ○○방향'이 노선 정류장 목록(공공 API 15KB · 콜드 1~6초)에서 매번 새로 계산돼 새 기기 · 새 동네는 2~29초(창원 29초 · 충주 22초) 늦게 채워짐 — 카카오는 자기 서버에 노선 자료가 있어 처음부터 붙는다. ② 300m 안에 정류장이 없으면 빈 화면('찾지 못했어요' — 일산은 348m 에 정류장이 있는데도) — 카카오는 가장 가까운 정류장을 보여 준다.
- **① 방향 이름 저장소**(`engine/map-worker.js` `mapSvNx*`, D1 표 `bus_nx1(sid, k, v, ts, PK(sid,k))` — 이 워커의 다른 표들처럼 `CREATE TABLE IF NOT EXISTS` 로 스스로 만든다, 사용자가 Cloudflare 에서 할 일 없음): 방향 이름은 '정류장+노선 → 다음 정류장'이라 거의 안 바뀌는 사실 → 한 번 알아낸 것은 저장하고 다음 사람은 목록을 받지 않는다.
  - **읽기**: 정류장을 알게 되면(정류장 단계 직후, 재요청은 시작하자마자) 그 정류장들(TAGO · D1 출처, 최대 24곳)의 항목을 `WHERE sid IN (…) AND ts > 60일전` 한 번으로 읽는다 — 도착정보 받기와 나란히(기다리지 않음) 읽고, 도착정보 바퀴가 끝나면 최대 0.5초만 기다려 `f.bus.nx` 에 합친 뒤(기기가 보낸 같은 열쇠가 우선 · 저장소 것이 앞) 엔진을 다시 돌린다 → 합쳐진 열쇠는 엔진이 r 목록을 부탁하지 않으므로 **첫 응답(B)에 방향 이름이 바로 들어간다**. 기기가 이 정류장들의 `lm|ID` 를 이미 다 알면(8초 갱신 등) 읽지 않는다(읽기 한도 아낌). 노선 목록(r)이 필요해지는 재요청에서는 반드시 먼저 읽는다.
  - **쓰기**: 이 요청에서 엔진이 새로 뽑은 항목(`info.nx` 중 기기 입력·저장소에 없던 것, 지금 화면 정류장 것만, 최대 120개)을 응답 뒤(waitUntil)에 UPSERT. 빈 방향 이름·'<' '>' 제어문자·40자 초과는 저장 안 함(일시 오류 방지) — 단 이름 옆 방향 `lm` 의 빈 값(찾았지만 해당 역·시청 없음)은 `~` 로 저장해 읽을 때 빈 값으로 되돌린다(안 그러면 매번 r 을 다시 받는다). 같은 열쇠가 20일 안이면 다른 값으로 덮어쓰지 않는다(엉뚱한 본문이 굳는 것 방지) · 20일 지나면 새 값으로 고침(노선 변경) · 읽을 때 60일 넘은 항목은 버린다. 서버가 못 끝낸 r 목록(느린 상류)은 응답 뒤에 끝나면 이름을 뽑아 저장한다(`mapSvNxFill` late). `fx|ID`(좌표로 찾은 정류장 번호)·`od|ID|노선`(순번)도 같이 — 좌표 재조회(t100+)를 건너뛴다.
  - **안전장치**: D1 이 막히거나 느리거나(읽기 1.5초 한도) 표가 없거나 `env.DB` 가 없으면 없던 것처럼(s467 동작) 간다. 진단 `dbg=1` 이면 `info.svt.nxdb = {n 읽은 개수, ms, merged, saved}` · 끄기 `tune.nonxdb=1`. 사용량 세기: `map.nx.hit`(저장소에서 이름을 얻음) · `map.nx.save`(저장 배치) · 쓰기 오류는 `/bus-budget` lastErr(stage nxsave).
  - **한계(솔직하게)**: 처음 가는 동네의 첫 사람은 예전처럼 공공 API 에서 받아야 한다(콜드 상류가 느리면 그만큼 — 도착시간은 이미 표시됨). 저장소는 쓰는 사람이 늘수록 채워진다(카카오처럼 전국을 미리 채우는 것은 아님). 기기가 보낸 r 본문으로 계산된 이름도 저장하므로(서버가 직접 받은 것만 믿는 구조가 아님) 악의적 기기가 엉뚱한 이름을 먼저 넣을 수는 있다 — 20일 덮어쓰기 금지 · 값 검사 · 정류장 ID 범위로만 완화. D1 무료 한도(읽은 행 500만/일 · 쓴 행 10만/일) 안이지만 사용자가 크게 늘면 유료 플랜 전제.
- **② 가까운 정류장 넓히기**: `mapBusStops` — 300m 안(`MAP_NEAR_R`)이 0곳이고 '꾹 눌러 고른 곳'이 아니면 `MAP_FAR_R`(450m = 조회 반경 · 이미 받은 목록이라 호출 추가 없음)까지 가까운 순으로. 화면 맨 위에 안내 한 줄('300m 안에 정류장이 없어 가까운 정류장 N곳을 보여드려요.' · `info.bus.far=1`). 450m 밖이면 예전처럼 '찾지 못했어요' · 고른 곳(100m)은 그대로.
- **시험**: map_server_fetch ⑮(15-a 저장소가 비어도(표 없음) 예전처럼 채우고 표를 만들어 저장 · 15-b 새 기기는 목록 0건으로 바로 이름 · 15-c 도착정보를 막 받는 첫 응답에도 · 15-d tune.nonxdb · 15-e D1 읽기 실패/바인딩 없음 · 15-f 저장 규칙(범위·빈 값·덮어쓰기 20일·60일 만료·lm 빈 값 왕복·기기 우선) · 15-g 450m 넓히기(348m 표시 · 600m 빈 화면 · 고른 곳 그대로 · 300m 안에 있으면 예전과 같음) · 15-h 기기가 이미 알면 읽지 않음) 포함 188 · 전체 71개 파일 + mjs 3개 통과. shell_native s468(번들 구조) 143.
- **배포**: `route-v2-worker.ascii.js`(ENGINE_VERSION `route-v2-2026-11-21s468`) 한 파일 붙여넣기. 확인: /health · /bus-budget `ver`. 앱 변경 없음. 배포 직후 첫 몇 번은 표가 비어 예전과 같고(표 자동 생성), 같은 동네를 두 번째 열 때부터 방향 이름이 첫 응답에 붙는다.
- **측정 계획**: 배포 뒤 (1) 같은 62곳을 두 번 연속 재 본다 — 첫 번째(저장소 채움) vs 두 번째(저장소에서 읽음)의 '완성(st:ok)' 시각 · 바퀴 수 · r 호출 수 (2) `dbg=1` + `tune.nonxdb=1` 로 같은 시각 A/B (3) `info.svt.nxdb`.

### s468 배포 검증 (2026-11-21 21시경 KST · 배포된 s468 · 같은 62곳 · 앱 방식 측정기 `H.run4` · 한 번 4바퀴: ①1차(저장소 채움) ②2차(저장소 읽음) ③저장소 끔(`dbg=1`+`tune.nonxdb=1`) ④저장소 켬 재측정)
- **정류장**: 정류장 있는 곳 **59/62 → 59/59 가 3초 이내**(중앙 0.30초 · 최대 0.63~0.73초). s467 은 55곳 — 450m 넓히기(s468 ②)로 4곳이 더 보임. 남은 3곳(세종 보람동 · 속초 · 안동)은 450m 안에도 정류장 없음(`st:empty`).
- **첫 도착정보**(도착정보가 있는 57~58곳): ≤3초 ①54/57 ②56/57 ③56/57 ④58/58 · 중앙 0.85 → 0.75 → 0.66 → 0.64초 · p90 1.40 → 1.06 → 1.05 → 1.32초. 서버 마감 도달 ①2 ②1 ③1 ④0. 도착이 아예 없는 곳은 안양 · 강릉(카드 1장 · 도착 0건 — 밤 운행 정보 없음으로 보임).
- **완성(방향 이름까지 `st:ok`)**: ≤3초 ①49/59 ②52/59 ③50/59 ④51/59 · 중앙 1.78 → 1.82 → 1.42 → 1.50초 · p90 4.24 → 3.30 → 3.26 → 3.71초. s467(저녁)은 44/55 였으니 ≤3초 비율은 80% → 83~88%(① 83 · ② 88 · ③ 85 · ④ 86). 평균 요청 수 2.9 바퀴(A·B 두 요청 포함) 변화 없음.
- **저장소(D1 `bus_nx1`) 동작**: `/bus-budget` `hasDb:true` · `lastErr:null` · 쓰기 오류 0. ①에서 저장 544건 · 읽어 합친 요청 84건(읽은 키 251) / ② 저장 258건 · 합침 72건(키 1184) / ④ 저장 225건 · 합침 75건(키 1877) — 아직 채워지는 중(같은 정류장이라도 시각마다 도착 노선이 달라 `정류장|노선` 키가 새로 생김).
- **정직한 결론**: 저장소가 **켜진 ②④ 와 꺼진 ③ 의 완성 시간이 통계적으로 구분되지 않는다**(≤3초 52 · 51 vs 50, 중앙 1.82 · 1.50 vs 1.42 — 오히려 ③이 가장 마지막이라 캐시가 가장 따뜻했음). 이유: 이 측정은 상류(TAGO) 노선 목록이 데이터센터 12시간 캐시에 따뜻한 상태라 r 목록 받기가 이미 싸고, 완성 시간의 대부분은 도착정보 바퀴 + 재요청 한 바퀴. 저장소가 겨냥한 것은 **콜드 상류(처음 가는 동네의 첫 사용자)** 인데 이 측정기로는 따로 가릴 수 없다. 참고로 ① 에서만 보인 콜드 꼬리(부평 15.2 · 춘천 13.0 · 김해 12.3 · 청주 10.3초)는 ② 에서 3.3 · 1.9 · 3.3 · 1.7초로 줄었지만 ③(저장소 끔)에서는 그 도시들이 아닌 창원 20.1초(첫 도착정보 18.6초 = 도착정보 상류 정체, 방향 이름 문제 아님)가 튀어서 캐시 따뜻함과 상류 순간 지연을 분리하지 못한다 → **저장소 효과는 "기계적으로 동작 확인 · 효과 미입증"** 으로 적는다.
- **남은 꼬리(≤3초 못 지키는 곳)**: ④ 기준 완성이 3.1~5.2초(부산 서면 3.6 · 해운대 3.8 · 대전역 3.8 · 광주 충장로 4.3 · 북구 4.3 · 울산 삼산 3.7 · 천안 3.1 · 김해 5.2) — 첫 도착정보는 모두 3초 안(최대 2.8초)이고 방향 이름만 재요청 한 번 더 걸리는 곳. 후보: (1) 저장소에 쌓인 `정류장|노선` 이 늘수록(며칠 사용 후) 첫 응답에 붙는 비율이 올라가므로 며칠 뒤 재측정 (2) 새 정류장은 응답 뒤 `waitUntil` 로 그 정류장의 노선 r 목록을 미리 받아 저장(예열) (3) 서버 채우기 창(`MAPSV_NX_MS` 1.8초) 조정. 
- **호출량**: TAGO 사용 4374/500000(0.9%) · 서울 995/10000 · 모드 normal.
- **GitHub**: 클라우드에서 직접 푸시는 여전히 403(세션 소스에 `DullyYJ/subway-app` 미등록) → 사용자 컴퓨터의 Git GUI 로 번들을 받아 `s462-bus-speed` 로 푸시(병합 없음).

### 앱 컴파일 확인 (2026-11-21 22시대 · YJ: "앱 변경분도 컴파일 해야해. 확인후 컴파일 해줘")
- **확인**: 이 세션(클라우드)에서는 안드로이드 도구(dl.google.com · Maven)가 막혀 진짜 안드로이드 컴파일을 못 돌린다 → `node test/shell_native.test.js` 는 143 통과 · 0 실패 · **1 건너뜀**(③ ShellActivity 를 진짜 android.jar 로 컴파일 — jar 가 있는 CI 러너에서만 돈다). 또 `s462-bus-speed` 브랜치는 push 자동 빌드(`build-shell.yml`: native-shell 만)가 돌지 않아 s462~s464 앱 변경분(`MapCore` · `NetPost` · `ScreenView` · `ShellActivity` · `RideStandbyJ` · `RideTrackJ` · `RideEtaJ` · `ScreenCore`, native-shell 대비 8개 파일)은 컴파일된 적이 없었다.
- **실행**: GitHub Actions `Build native shell APK` 를 `s462-bus-speed`(커밋 0e1ecd7)로 수동 실행(workflow_dispatch) — **#934 성공(4분 9초)**: 시험 47개 전부 통과(shell_native 의 android.jar 컴파일 포함) · `build`(gradle release APK + 업로드 키 AAB) 성공 · 산출물 `gildongmu-native`(APK) · `gildongmu-release-aab-upload`(**업로드 키로 서명된 AAB**).
- **부작용(YJ 승인함)**: 수동 실행은 `latest` 사전 배포 릴리스를 지우고 다시 만든다 → 지금 `latest` = "Gildongmu build 934" · `gildongmu.apk` 34.3 MB · sha256 `54032037…ddfbcf`. ⚠ 릴리스 태그가 가리키는 커밋 표시는 기본 브랜치 끝(9b44a5f)이지만 **들어 있는 APK 는 s462-bus-speed 0e1ecd7 에서 빌드**했다. 이전 `latest`(native-shell 끝) 로 되돌리려면 native-shell 에서 수동 실행.
- **한계(솔직하게)**: 컴파일·단위시험 통과일 뿐 **실기기 확인은 아직 없다**(s464 progressive/busEarly · s462 optionalKey · 0.9초 헤지). 폰에 `latest` APK 를 깔아 버스 탭을 직접 봐야 한다. 플레이 반영은 비공개 테스트 종료 뒤(AAB 는 산출물에서 받는다).
- **측정 메모**: 같은 날 22시경 62곳을 한 번 더 쟀더니(RE) 정류장 중앙값이 300 → 580ms 로 두 배(정류장 단계는 s468 이 건드리지 않는 곳) — 측정 브라우저·망 잡음이라 **비교에 쓰지 않는다**. 지난 측정(RD) 꼬리 분석: 완성 시간이 3초를 넘기는 곳은 대부분 방향 이름이 아니라 **정류장 한두 곳의 도착정보(콜드 TAGO · 좌표로 다시 찾는 t100+ 정류장)** 가 느린 경우 — 첫 도착정보는 이미 3초 안(58/58). 이건 공공 API 지연이라 엔진으로 더 줄일 수 있는 폭이 작다.

### s469 — 경로 시험(147건) 결과와 고친 3건 (2026-11-21 밤)
- **시험 방법**: 배포된 엔진(`route-v2-2026-11-21s468`)을 브라우저 창(같은 출처)에서 `/route-v2-app` 로 147건 — 서울·경기·인천 지하철/버스 복합, 부산·대구·광주·대전·전주·청주·창원·울산·제주·춘천·천안·세종, 서울↔부산(장거리), 같은 지점·바다 한가운데 같은 가장자리 사례 49쌍 × 시각 3개(월 08:30 · 화 13:10 · 수 18:40 · 목 23:35 · 금 06:05 · 토 10:20 · 토 23:50 · 일 14:00 · 일 05:20 · 12/25 휴일 · 1/1 휴일 · 12/7 월 00:40 · 12/9 · 12/15). 시각은 `baseMs` 로 바꿨다(5분 넘게 다르면 실시간 도착을 건너뛰고 시각표로 계산). 응답 중앙값 1.4초 · p90 2.7초 · 최대 4.5초, 오류 0.
- **자동 점검 항목**: 경로 없음 · 환승 수와 구간 수 · 총시간과 타임라인 끝 · 구간 겹침/30분 넘는 빈틈 · 이름 이음 · 이름 없음 · '(미정차)' 정류장 · 도보 15분 초과 · 새벽 1~4시 지하철 · 속도 비정상 · 최단 탭이 정말 최단인지.
- **고친 것(엔진 3건, 시험 `test/s469_latenight_direct.test.js` 20건 — 옛 엔진에 돌리면 11건 실패)**
  1. **직행·광역 후보가 '(미정차)' 지점에서 타고 내리라고 안내** — `findDirectRed` 가 승·하차 정류장을 '가장 가까운 노드'로 골라 통과 지점(예: 4104 '반포IC진입(미정차)' 하차 뒤 14분 도보, 3201 '교보타워사거리(미정차)' 승차, 1330-4 '왕숙교(미정차)' 승차)이 뽑혔다. 147건 중 3개 쌍 · 5건에서 재현. → `dirNoStop`(G.noStop 표 또는 이름의 미정차·무정차·가상)인 노드는 승·하차 후보에서 뺀다. 실제 정류장이 접근 한도(승차 800m·하차 1000m) 밖이면 그 노선은 후보에서 빠진다.
  2. **자정~03시: '다음 열차'가 막차 구간을 못 보고 '첫차 05:39'로 안내** — 시각표 열은 24시 이후를 1440 이상으로 이어 쓰는데 `metroInfo`·`ntAttachPath` 가 하루 안의 분(0~1439)으로만 찾아 00:20 에도 '운행 중인 열차가 없어요(막차 이후)'가 나왔다(홈 AI 카드 문구도 같은 값을 쓴다). 구간별 대기(ttWaitMs)도 자정 넘어 타는 구간에서는 05시 첫차까지 320분이라 버려졌다. → `ntSvcDayInfo`: 00:00~02:59 는 '어젯밤 운행의 꼬리'로 보고 어제의 요일 구분 + 분에 1440 을 더해 찾는다. 남은 열차가 없으면 첫차는 오늘(달력 날짜) 시각표 값. `ntAttachPath` 도 승차 시각이 03시 전이면 1440+ 열을 본다. 낮 시각은 그대로(일주일 × 8개 노선 4032건 비교: 달라진 82건 전부 00시·01시대).
  3. **광역버스 한 건에서 구간 소요와 타임라인이 어긋남** — 판교→시청 9007: 구간 42분(총 47분)인데 정류장별 시각은 74분이라 도착 시각이 40분 늦게 그려졌다. 366개 버스 구간 중 이 한 구간만. → `legsToSubPath`: 정류장별 시각의 끝과 (구간 소요 − 대기)가 max(180초, 25%) 넘게 다르면 구간 소요에 맞춰 늘이고 줄인다. 맞는 구간은 그대로.
- **고치지 않은 것(관찰 — 결정이 필요하거나 자료 문제)**
  - **막차 경고(svcWarn) 누락**: 밤 시간대 지하철 구간 86개 중 승차 시각에 그 역에 열차가 없는 구간이 39개, 그중 14개는 svcWarn 이 그 노선을 안 담았다(`svcAtBoard` 가 노선 단위 막차 + 30분 여유 `SUB_GRACE_MIN` 으로만 판단, 역 단위 시각표와 불일치). 고치려면 막차 경고 기준을 역 단위로 바꿔야 해서 앱 표시와 맞춰 정해야 한다 — 결정 대기.
  - **새벽 첫차 직전**: 천안→온양온천 일 04:30~05:20 은 경로 0건(05:30 부터 22분 경로) — 노선 단위 첫차(`ft`)를 못 넘기면 그래프에서 노선이 빠진다. 서울은 같은 시간대에 막차·첫차 경고가 붙은 경로가 나온다. 지방 1호선 첫차 자료 확인 필요.
  - **장거리 시외·고속버스는 없다**: 강릉→속초는 세 시각 모두 경로 0건(`ldSkip: no-terminal-seed`). 서울→부산은 철도(KTX)로 나온다.
  - 심야 '버스' 탭에 아침 전용 노선(서울02출근 · 대구 401[평일,오전])이 00시에 쓰이는 사례, 영남대→칠곡경대병원 버스 탭 187분·환승 5회(지하철 탭은 71분).
  - 같은 지점(15m)이 4분 도보 두 구간 · 이름 빈칸. 현실에서는 안 만나는 입력.
- **한계**: 위 고침은 코드·단위시험까지다. 배포 엔진에는 아직 안 올라갔다(워커 붙여넣기 필요). 붙여넣은 뒤 같은 147건을 다시 돌려 NONSTOP · TOTALMISMATCH · 새벽 found:false 가 사라졌는지 확인해야 한다.
- **버전·파일**: ENGINE_VERSION `route-v2-2026-11-21s469`. 바뀐 파일: `engine/next-train.js` · `engine/next-train-worker.js` · `engine/route-v2-worker.ascii.js`(내장 사본 동기화 + 직행 후보 + 타임라인 정합) · `test/s469_latenight_direct.test.js`(CI 목록에 추가) · `test/shell_native.test.js`(버전 정규식 s469 허용). 전체 시험 72개 통과.

### s469 배포 검증 + s470 (2026-11-21 밤 · 배포된 `route-v2-2026-11-21s469` 로 147건 재시험)
- **배포 확인**: `/health` · `/bus-budget` 모두 `route-v2-2026-11-21s469` · `hasDb:true` · `lastErr:null`. 같은 147건(시각·요일 임의) 재시험에서 **NONSTOP 14 → 0 · TOTALMISMATCH 2 → 0**. 응답 시간 순차 기준 중앙 528ms · p90 1157ms · 최대 2737ms.
- **새벽 '다음 열차' 고침 확인**: 금→토 00:20(2026-11-28) 강남→시청이 이제 지하철 구간마다 `nextTrain.found:true` · `depMin ≥ 1440`(1461~1463 = 00:21~00:23) 으로 나온다(s468 까지는 `found:false` → '첫차' 안내). 월 00:40(일요일 꼬리, 막차 끝난 뒤) 은 열차가 없어서 `found:false` 가 맞다.
- **12/7 월 00:40 에서 부산·대구·대전 지하철 경로가 빠진 현상**: s469 가 만든 것이 아니다. (a) 그래프 단계에서 노선별 막차+30분(`SUB_GRACE_MIN`)을 넘기면 그 노선을 통째로 빼는 기존 동작, (b) **동시 요청 간섭**: `_G.subOff`·`_G.subFirst` 는 격리 인스턴스 안에서 요청끼리 공유되는데 요청 시각별 값을 `await` 앞에서 쓴 뒤 나중에 읽어서, 다른 시각의 동시 요청이 덮어쓸 수 있었다. 증거: 같은 147건을 동시 3개로 돌린 결과와 순차로 돌린 결과가 1건 달랐다(홍대입구→잠실 일 05:20: 순차 72분/환승 2 vs 동시 45분/환승 0).
- **s470 (코드만, 아직 배포 전)**: 요청마다 지역 변수 `_subOffReq`·`_subFirstReq` 로 계산해 그 요청의 `G`(`subOff`·`subFirst`)에만 넣는다(`_G` 쓰기는 호환 위해 유지). ENGINE_VERSION `route-v2-2026-11-21s470`. 시험 `s469_latenight_direct.test.js` 21건(마지막은 `_G.subOff` 가 지역 변수를 쓰는지 정규식 확인) · 전체 72개 시험 파일 통과.
- **배포 뒤 확인할 것**: 같은 147건을 동시 3개와 순차로 돌려 두 결과가 같은지(홍대입구→잠실 일 05:20 포함), 월 00:40 지방 지하철은 '막차+30분' 기준으로 여전히 빠질 수 있으니 그 부분은 별도 판단.
- **여전히 열린 것**: 막차 경고 누락(14/39) · 천안 새벽 첫차 직전 경로 없음 · 시외/고속버스 없음 · 같은 노선 버스 사이 이름 빈 도보 구간(`NONAME 58` · 화면 표시용이라 계산엔 영향 없음, 도보 구간에 `startName/endName` 이 없고 `legsToSubPath` 맨 끝에서 앞뒤 구간 이름으로 채우는데 앞뒤가 모두 도보일 때 빈칸이 남는다).

### s471 — 도착전·현재역 알림 가상 이동 시험과 고친 2건 (2026-11-21~22 밤 · 배포된 `route-v2-2026-11-21s470` 로 시험)
- **s470 배포 확인**: `/health` = `route-v2-2026-11-21s470`. 같은 147건을 순차와 동시 4개로 돌린 결과가 147/147 같다(요청 간 `_G.subOff` 간섭 사라짐).
- **시험 방법**: `tools/alert_trip_sim.js`(브라우저 창에서 배포 엔진을 직접 부름) — 실제 경로 21개(서울 지하철 환승·단순, 부산·광주·청주·대전 지방, 버스 단독·복합, 심야)를 `/route-v2-app` → `/ride/start` 로 상태를 만든 뒤, 상태의 정류장 좌표·도착 시각대로 사람이 움직인다고 보고 4~12초마다 `/ride-standby` 를 불렀다(GPS 잡음 8m · 3초마다 · 엔진의 `ask` 는 앱처럼 시각표 `/next-train?op=board` 로 답함). 판정: 알림 빠짐·중복·엉뚱한 키 · 알림 시각(실제 통과 대비) · 현재역(curIdx)이 앞서거나 뒤처진 정도 · 상주 알림 글(다음 역·남은 정거장) · 오버레이 줄 · done 시각. 규칙 자체는 `test/s471_alert_fuzz.test.js`(무작위 경로 · 진행 방식 · 끈 알림 32가지 · 변형 5개를 넣어 잡히는지 확인, 7건).
- **배포 엔진에는 기기당 요청 한도가 있다**: 무거운 요청(`/ride-standby` · `/next-train` · `/board-live` 등) 버스트 40건 뒤 초당 2건(`GD_CFG.heavy`) · IP당 합계 초당 30. 시험기를 그냥 돌리면 40건째에 `error:rate` 로 끊긴다 → `A.installGuard()` 가 여정마다 식별번호(`X-Gdm-Id`)를 따로 붙이고 한 기기의 호출을 0.7초 간격으로 줄 세운다(실제 앱은 2.5~5초마다 1건이라 정상 속도보다 빠르다). 응답 시간은 이 줄 세우기 때문에 부풀어 있어 이번엔 못 쟀다(이전 측정: 평균 약 320ms).
- **결과(s470 배포 엔진 · 21경로 · /ride-standby 7030건 · 요청 거절 0)**: 켜져야 할 알림 104개 중 100개가 울렸다(누락 3 = 김포 841번 2 · 청라→강남 M5422 1 · 1개는 같은 순간 더 급한 것에 묻힘=설계). **중복 0 · 엉뚱한 키 0 · 순서 뒤바뀜 0 · 안내 끝난 뒤 알림 0**. 알림이 실제 통과 −60초보다 일찍 울린 경로는 4개(위 문제들) · +60초보다 늦은 경로는 1개(청라→강남 +76초, 아래 3-ⓒ)이고, 나머지 16개는 −35~+48초(위치 확인에 최대 약 25초가 걸리는 설계 + 첫 구간 탑승 확인 지연). 현재역 뒤처짐은 보통 20초 안(최대 48초 1건).
- **찾은 문제와 처리**
  1. **환승 대기 중 시각표 다음 차를 못 구하면(`xFree`) 승차역에 서 있기만 해도 '탔다'고 처리** — 에버랜드→광교중앙(버스→신분당선)은 '목적지 도착'이 약 7분 일찍 울리고 안내가 도착 2분 전에 끝났고(done −128초), 의정부→홍대입구는 '2정거장 전'이 6분 일찍, 현재역이 100초 넘게 앞선 경로가 8개였다(지하철·버스→지하철 환승 5 · 버스→버스 환승 2 · 김포 841번 1 — 앞의 5개가 이 문제, 뒤의 둘은 아래 3-ⓑ, 하나는 2번). 원인: `dtHold`(승차역 근처 위치를 '통과'로 안 잡는 보호)가 `xFree` 가 서면 풀려 영점이 승차 노드를 통과로 적는다(`ask` 205건 중 답 105건 — 시각표 없는 노선이나 통신 실패에서 생긴다). → **고침**: `xFree` 일 때도 승차 노드 자체는 영점으로 통과 처리하지 않는다(`xfNode`). 탔다는 증거는 `rsXGo`(역에서 400m 넘게 4m/s 이상으로 벗어남 · 계획 출발 4분 뒤까지 증거 없으면 시각표대로)와 그 뒤 정류장의 영점이 맡는다. 시험 `test/s471_xfer_nofree.test.js` 8건(옛 엔진에 돌리면 5건 실패): 승차 예정 전에는 내린 역에 머문다 · 열차가 떠나면 +40초 안에 따라간다 · 시각표 답이 있으면 회귀 없음 · 늦게 떠나도 일찍 울리지 않는다 · 지하(위치 끊김)에서도 끝까지 이어진다.
  2. **버스 U자 구간에서 앞 정류장 건너뜀(김포 841번 사우역: 승차 5번과 하차 7번이 43m · 사이 6번이 204m)** — 재동기(`rsResync`)가 '가장 가까운' 7번을 고르고 영점의 넓은 창 통과가 5번 근처 위치로 7번을 6번보다 먼저 적어, 현재역이 4→7 로 건너뛰며 환승 '2정거장 전'·'환승 준비'가 둘 다 사라졌다. → **고침**: 후보가 여럿이면 거리가 아니라 '표시 도착 시각이 지금과 가장 가까운' 정류장을 고르고(`rsResync`), 앞의 150m 넘게 떨어진 정류장을 건너뛰는 통과는 위치 기록상 안 지났거나 마지막 통과 뒤 계획 소요의 40% 가 안 지났으면 보류한다(`rsSkipUnseen`, 영점·재동기 공통), 통과 시각이 앞 정류장 통과보다 이르면 그 시각으로 맞춘다(마커가 거꾸로 가지 않게). 시험 `test/s471_bus_loop_skip.test.js` 5건(옛 엔진에 돌리면 5건 전부 실패).
  3. **고치지 않은 것(관찰 · 결정 필요)**: ⓐ **'정거장 전' 세는 법**(알림 규칙 `rsAlerts` — YJ 규칙): 내린 노드와 탄 노드를 별개 정거장으로 센다 → 환승 뒤 정거장이 1개뿐이면(상현→광교중앙) 환승역에 내리자마자 '목적지 2정거장 전'이 울린다. 환승 뒤 구간에 아직 안 탔으면 그 구간 알림을 쉬게 하면 되지만(시험 몇 개가 옛 동작을 기대함) 알림 규칙이라 YJ 확인이 필요하다. ⓑ **버스→버스 환승 대기**: 환승 승차 정류장에 닿는 것만으로 통과 처리돼 대기 시간만큼 일찍 앞선다(부산 센텀시티 환승 84초 · 서울 몇 건) — 지하철과 달리 시각표 보호가 없고 버스는 도착 정보가 없다. 같은 방식(승차 노드 영점 보류 + 이동 증거)을 쓸 수 있으나 버스는 이동 증거가 다음 정류장(500m 안팎)에야 잡혀 마커가 한 정류장 늦을 수 있다. ⓒ **첫 구간이 1정거장인 환승**(청라→강남 702→M5422: +76초, 광교중앙→강남 720-2→M5422: 환승 준비 누락): 탑승 확인(이동 증거)이 구간 길이(74초)보다 오래 걸려 '환승 준비(1정거장 전)' 창이 지나간다. ⓓ 상주 알림 글 '다음 X · 도착지까지 N정거장'의 N 이 역을 지난 직후 약 12초 한 칸 뒤처지는 경우 3곳(부산 서면→해운대 등).
- **시험의 한계(정직)**: 사람은 정류장 좌표를 직선으로 이은 길을 계획 시각대로 움직인다(실제 도로·선로 모양 · 정차 시간 변동 없음). `ask` 는 시각표로만 답한다(실시간 `/board-live` 는 미래 시각이라 못 씀) — 그래서 `xFree` 가 실제보다 자주 나왔을 수 있다. 실기기 GPS·터널·절전 모드는 못 본다. 응답 시간은 못 쟀다. 이 시험은 읽기 전용 호출만 한다(서버에 저장 없음).
- **버전·파일**: ENGINE_VERSION `route-v2-2026-11-21s471`. 바뀐 파일: `engine/ride-standby.js`(`xfNode` · `rsSkipUnseen` · `rsResync` 후보 선택 · 영점 통과 시각 보정) · `engine/route-v2-worker.ascii.js`(내장 사본 동기화) · 새 시험 `test/s471_alert_fuzz.test.js` · `test/s471_xfer_nofree.test.js` · `test/s471_bus_loop_skip.test.js`(CI 목록에 추가) · `tools/alert_trip_sim.js`. 전체 78개 시험 파일 통과.
- **배포 뒤 확인할 것**: `/health` 가 `s471` 인지 → 같은 21경로 시험(`A.installGuard()` 먼저)을 다시 돌려 ① 에버랜드→광교중앙·의정부→홍대입구의 일찍 울린 알림(−428·−368초)이 사라졌는지 ② 현재역 앞섬(`aheadMaxSteps`)이 1 이하로 줄었는지 ③ 김포 841번에 환승 알림 2개가 다 울리는지 ④ 새로 생긴 누락·중복이 없는지.

### s471 배포 확인 + s472 (2026-11-22 · 배포된 `route-v2-2026-11-21s471` 로 21경로 재시험)
- **배포 확인**: `/health` = `route-v2-2026-11-21s471`. 시험기(`tools/alert_trip_sim.js`, `A.installGuard(700)`)로 21경로(원래 목록은 사라져 같은 종류로 다시 짬: 서울 환승 지하철·버스→지하철·버스 단독/복합·부산·대구·GTX-A·김포골드라인·4번 환승 포함 · 월 09:00) 동시 8개 · /ride-standby 7,845건 · 요청 거절 0.
- **결과**: 켜져야 할 알림 107개 중 104개 울림(누락 3 = 판교→광교중앙(버스 3번) 2 · 동탄→수서(버스 4번) 1 — 모두 첫 구간이 정거장 1개인 환승 = 3-ⓒ) · 중복 0 · 엉뚱한 키 0 · 순서 뒤바뀜 0 · 안내 끝난 뒤 알림 0. **s471 의 고침은 확인됨**: 에버랜드→광교중앙 목적지 알림 −428초 → −3~+32초(done +304초) · 의정부→홍대입구 −368초 → −40~+12초 · 김포 841 환승 알림 2개(7_2·7_1) 모두 울림(−25·−27초).
- **새로 찾은 문제(고침 s472)**: 청라→강남(지하철 탭: 702 → 공항철도 → 9호선 → 신분당선, 환승 4번) 마지막 환승 신논현 9호선→신분당선에서 '곧 도착(19_1)'·'도착(19_0)'이 **계획보다 450초 일찍**(안내 done 도 −154초). 원인: 환승 대기 중 시각표 다음 차(`rsBlAskX`)를 `fromMs = 지금+1분` 으로 물어, 걷는 시간이 4분인 환승에서 계획 승차(4710초)보다 8분 이른 시각표 차(4230초)를 받아들였다(`rsBlApplyX` → `eta.live` 로 뒤 시각을 모두 앞당기고 20초 뒤 `환승 열차 시각표 출발` 로 탄 것으로 처리 → GPS 가 '강남에서 882m · 정지'라고 해도 시각으로 도착 처리). 계획의 승차 시각은 걷는 시간을 넣어 이미 시각표에서 잡은 값이다. → **고침**: 시각표(table) 답이 계획 승차 시각보다 `RS_BLX_EARLY_TT_MS`(90초) 넘게 이르면 받지 않고 계획 시각을 그대로 둔다(`bx.src='plan'` · 기록 '환승 다음 차(table)가 계획 승차보다 N초 일러 …'). 그 차를 정말 탔다면 `rsXGo`(역에서 400m 넘게 4m/s 이상 이동)가 잡는다. 실시간(realtime) 답은 승강장에서 보이는 차라 그대로 받는다. 시험 `test/s472_xfer_early_table.test.js` 6건(옛 엔진에 돌리면 2건 실패): 일찍 오는 시각표 답은 버리고 계획대로 · 60초 안의 차이는 받음 · 늦은 차는 받음 · 실시간은 받음. 전체 79개 시험 파일 통과.
- **이번에 다시 보인 것(전과 같은 종류, 안 고침)**: ⓑ 버스→버스 환승 대기 — 판교→광교중앙(버스 3번) 도착 알림 −81·−127초, 동탄→수서(버스 4번) 환승 −106·도착 알림 −201·−55·−33초, 서면→해운대(버스 3번) 도착 2정거장 전 −72초(마커가 최대 2칸 앞섬). ⓒ 첫 구간이 정거장 1개: 판교·동탄 환승 준비 누락. 광교중앙→강남 버스(예약 노선) 환승 알림 +104초.
- **시험 방법 메모**: 브라우저 창이 숨겨져 있으면 JS 도구가 45초에 끊긴다 → 긴 일은 백그라운드로 돌리고(`A.runAll`) 짧게 조회. 21경로 한 번 돌리는 데 약 22분(동시 8개 · 한 기기 0.7초 간격). 상태 만들기(`/ride/start`)는 거절 한도 밖.
- **버전·파일**: ENGINE_VERSION `route-v2-2026-11-21s472`. 바뀐 파일: `engine/ride-standby.js`(`rsBlApplyX`) · `engine/route-v2-worker.ascii.js`(내장 사본 동기화 + 버전) · 새 시험 `test/s472_xfer_early_table.test.js`(CI 목록에 추가).
- **배포 뒤 확인할 것**: `/health` 가 `s472` 인지 → 청라→강남(지하철 탭)을 같은 방식으로 다시 돌려 19_1·19_0 이 계획(5190·5282초 · 가상 사람이 실제로 지나는 시각) 근처로 돌아왔는지 — 옛 엔진은 480초 일찍(4710·4826초), 나머지 20경로에 새 누락·중복이 없는지.

### s472 배포 확인 + s473 (2026-11-22 · 배포된 `route-v2-2026-11-21s472` 로 어려운 조건 시험 → 버스→버스 환승 고침 · 폰 자바 엔진 따라잡기)
- **s472 배포 확인**: `/health` = `route-v2-2026-11-21s472`. 청라→강남 지하철 탭 19_1·19_0 이 −28~+30초(옛 엔진 −480초)로 돌아왔고 나머지 20경로는 그대로. 어려운 조건 28건(`s472_hard`: 안내 시작이 늦음 · 승차 안내 없이 · 잡음 30m · GPS 없음 · 지연 +180/−60초 · 터널 · 터널+지연)에서 중복·엉뚱한 키 0 — 늦게 켠 의정부 한 건만 지난 역 알림 3개 누락(켠 뒤 지난 역은 설계상 안 울림), 터널+지연에서 환승 알림이 일찍(−112~−148초: 위치 기록이 끊기면 시각표만 따라가는 원래 한계).
- **새로 확인한 진짜 문제(고침 s473)**: 버스→버스 환승은 경로 상태에서 내리는 정류장과 다음 버스 승차 정류장이 **한 노드로 합쳐져** 있고, 그 노드 뒤 구간의 계획 소요에 기다림이 들어 있다(판교 3→4 479초 · 동탄 7→8 240초). 가상 사람이 그 정류장에서 기다렸다 출발(`realMove`)하면 실제 서비스 경로(판교→광교중앙 · 동탄→수서)에서:
  1. 영점이 환승 정류장 통과 시각을 위치 기록 창(2분)의 맨 앞으로 4초마다 미끄러뜨려(`rtPassTime` 은 같은 거리면 가장 오래된 좌표) 다음 정류장 도착 예상이 계속 뒤로 밀렸다 → 출발해 달려도 영점 창에 못 들어가 마커가 환승 정류장에 멈추고 목적지 1정거장 전(5_1 · 7_1 등)이 빠졌으며 맨 끝에서 재동기로 건너뜀(동탄 환승 알림 +502초 늦음).
  2. 환승 하차(7번)와 다음 승차(8번)가 52m 라 7번에서 기다리는 사람이 8번 영점 반경 안 → 8번도 통과로 적혀 '목적지 2정거장 전'(10_2)이 4분 일찍 울렸고, 달려 들어오는 사람은 8번 쪽을 먼저 150m 안에 들어 7번을 건너뜀.
- **고침(`engine/ride-standby.js`)**: ① `rsBusXferNode`(다음 노드가 버스이고 노선이 다름) 정류장은 영점이 한 번 적은 통과 시각(`st.zp`)을 더 늦게 다시 쓰지 않는다(재동기가 일찍 적은 시각을 영점이 처음 늦춰 잡는 것은 그대로) ② `rsBusXferHold` — 환승 정류장 바로 다음 정류장은 그 정류장에 닿은 지 (계획 소요 − 30초)가 안 됐고 300m 넘게 벗어나지도 않았으면 영점·재동기로 통과를 적지 않는다 ③ `rsResync` 가 150m 안에 붙은 정류장을 고르면 아직 안 지난 가장 앞 번호부터 적는다. 시험기 쪽: `tools/alert_trip_sim.js` 에 `realMove`(계획 구간이 느리면 정류장에서 기다리다 마지막에 움직임 · 계획대로 '기어가는' 가상 사람은 실제에 없다).
- **효과(로컬 재현 · 실제 경로 상태)**: 판교 5_1 누락 → −13초 · 동탄 7_2 +506초 → −18초 · 7_1 누락 → −14초 · 10_2 누락 → −21초(고치는 중간엔 −245초 일찍도 보였다). 새 시험 `test/s473_bus_xfer_wait.test.js`(8건 · CI 목록에 추가) · 실제 상태 2개는 `test/fixtures/s473_*_bus_state.json`.
- **★ 폰 안 자바 엔진(`RideStandbyJ.java`)이 s460 이후 서버 JS 를 따라가지 못하고 있었다**: 실제 기기의 5초 걸음은 자바가 돈다(탑승 확정 뒤 서버 호출 0). s471·s472 는 워커에만 들어가 있었고 자바에는 없었다(기존 `ride_local` 말뭉치가 그 경로를 안 건드려 시험이 안 잡았다). 이번에 s471(`skipUnseen` · `resync` 후보 선택 · `xfNode` · 영점 통과 시각 보정) · s472(`blApplyX` 이른 시각표 버림) · s473 · **s256 의 승차 대기 10분 전 시트 열림·접기(`RS_WAIT_LEAD_MS` · `wait.shr`)**(JS 에만 있었고 자바에 빠져 있었다)를 자바에 옮겼다. `test/ride_local.test.js` 에 새 항목 — U자(841) · 환승 xFree · 이른 시각표 · 판교 · 동탄(터널·잡음 포함) 7,579걸음을 서버 JS 와 자바가 상태까지 같은 답으로 냄(새 규칙의 기록 6종이 녹화에 들어 있는지 확인). **새 APK 를 받아 폰에 깔아야 앱에 반영**(자바는 CI 로 컴파일).
- **버전·파일**: ENGINE_VERSION `route-v2-2026-11-22s473`. 바뀐 파일: `engine/ride-standby.js` · `engine/route-v2-worker.ascii.js`(내장 사본 동기화 + 버전) · `native/shell/RideStandbyJ.java` · `test/ride_local.test.js` · `tools/alert_trip_sim.js` · CI 목록 · 새 시험·도우미·상태 파일.
- **배포 뒤 확인할 것**: `/health` 가 `s473` 인지 → 판교→광교중앙·동탄→수서를 `realMove` 로 다시 돌려 5_1(판교)·7_2·7_1·10_2(동탄)가 계획 통과 시각 근처(−60~+40초)에 울리는지, 서면→해운대·광교중앙→강남 버스 · 청라→강남 · 기본 21경로에 새 누락·중복이 없는지.
- **안 고친 것(제품 결정 필요)**: ⓑ '목적지 N정거장 전'이 하차+승차를 두 정거장으로 세는 점 · ⓒ 첫 구간이 정거장 1개인 환승(판교·동탄 2_1)은 승차 노드가 이미 지난 것이라 '환승 준비' 알림이 없음(설계) · 터널+지연에서 환승 알림이 일찍(시각표만 따라가는 한계) · 광교중앙→강남 버스(예약) 환승 +104초.

### s473 머지 · 배포 확인 · 추가 시험 (2026-11-22 · 배포된 `route-v2-2026-11-22s473` 로 시험)
- **머지(사용자 승인 "머지해")**: `native-shell` ← `merge-prep-s473` fast-forward(9b44a5f5 → 374b498f, s462~s473 전부). APK 빌드 #935(`merge-prep-s473` 수동 실행 · 3분 59초 · 시험 53개 통과 · Releases `latest` 에 시험용 APK) · #936(`native-shell` 푸시 · 성공). 폰 시험은 `latest` APK(#935)로. 폰 자바 엔진이 s471·s472·s473·s256 까지 따라잡은 첫 APK 다.
- **배포 확인**: `/health` = `route-v2-2026-11-22s473`. 클라우드플레어 대시보드의 코드 편집기에서 검색해 `rsBusXferHold`(3) · `rsBusXferNode`(3) · `RS_BX_AWAY_M`(2) · `zpX`(3) · `firstM`(29) 개수가 저장소 `engine/route-v2-worker.ascii.js` 와 같음을 확인(배포 기록: 현재 배포는 사용자가 직접 올린 것).
- **시험 방법 교훈(중요)**: 브라우저 탭에 붙여 둔 시험기의 `A.trip` 이 `realMove` 옵션이 없는 옛 함수(`A.tripReal` 만 있음)라 처음 돌린 판교 realMove 결과가 −115·−69초(기어가는 사람)로 나와 '배포가 다른가' 의심했다. 새 도구 `tools/alert_trip_sim_local.js`(브라우저 시험기를 노드에서 그대로 돌리되 /ride-standby 만 저장소 엔진으로 대신)로 같은 상태를 돌려 −39·−9초가 나오고 s472 때는 배포 결과와 로컬 결과가 걸음마다 정확히 일치했음을 확인 → 배포 문제가 아니라 시험기 문제. **탭에는 항상 이 저장소의 `tools/alert_trip_sim.js` 를 새로 붙이고, 이상하면 이 도구로 저장소 엔진과 걸음마다 견줘 볼 것**(`node tools/alert_trip_sim_local.js state.json '{"realMove":true}'`).
- **결과(배포 s473)**: ① 기본 21경로(기어가는 사람 모델 · s472 와 같은 방식) — 켜져야 할 알림 107 중 104(누락 3 = 판교 2_1·3_2 · 동탄 2_1 = 3-ⓒ 첫 구간 1정거장) · 중복 0 · 엉뚱 0 · 요청 거절 0 · s472 결과와 알림 시각 같음(curIdx 앞섬·뒤처짐 초 단위 흔들림뿐). ② 요일·시각 바꾼 36여정(일 06:20 · 토 23:45 · 수 18:10 — 의정부→홍대입구 · 광교중앙→강남 · 홍대입구→인천시청 · 판교→광교중앙 · 노원→대화 · 서울→인천 · 동탄→수서 · 부평→서울 · 서면→해운대 · 동대구→반월당 · 청라→강남 sub/fast) — 알림 164/164 울림 · 중복·엉뚱·이른(−60 보다) 0. 늦은 것은 토 23:45 의정부→홍대입구 '홍대입구 2정거장 전' +60초 · 청라→강남 석남 환승 준비 +59초(밤 시각표 · 도착 전이긴 함). ③ 버스 환승 실제 이동(`realMove`) — 판교 −39~−4초(알림 4개 모두 · 2_1·3_2 = 3-ⓒ) · 지연 +150/−60 · 흔들림 25 m 도 같음 · 서면→해운대 7/7 −35~−12(변형 4종 같음, n25 는 −45) · 동탄→수서 7/8 −55~+26(2_1 = 3-ⓒ) · 광교중앙→강남(버스 예약 환승) 4/4 −35~+104(전과 같음). 나머지 변형(동탄 지연 · 광교중앙 지연/흔들림 · 센텀시티→사상)은 이 기록을 쓸 때 아직 도는 중이었다.
- **상주 알림 글 '다음 X · N정거장' 어긋남(ongBad)**: 기본 6/21여정 · 변형 13/36여정에서 몇 걸음씩(이전과 같은 종류 · 알림은 아님). 이번에 안 고침.
- **그대로 남은 것(제품 결정 필요)**: ⓑ '목적지 N정거장 전'이 하차+승차를 두 정거장으로 셈 · ⓒ 첫 구간이 정거장 1개인 환승(판교·동탄)의 '환승 준비' 알림 · 터널+지연 환승 알림이 −112~−148초 일찍 · 광교중앙→강남 버스(예약) 환승 +104초 · 밤 시각표 환승 알림 +60초 · 상주 알림 글 N 어긋남 · 시외·고속버스 · 천안→온양온천 새벽 경로 없음.

### s474 지하철→버스 환승 대기 따라가기 (2026-11-22 · 공휴일 시험에서 발견 · 배포 전)
- **시험(배포 s473 · 가상 이동)**: 공휴일 12/25 10:00 · 막차 직후 월 00:25 · 새벽 첫차 전 04:50 21경로. 대부분 정상(알림 −60~+40초). 눈에 띈 것: ⓐ **12/25 의정부→홍대입구(1호선 → 1102 → 7101)** — 환승 2정거장 전(종로2가 8_2)이 +328초 늦고 1정거장 전(8_1)이 빠지고 현재역이 최대 1240초 뒤처짐 ⓑ 서울→인천 +53초 ⓒ 월 00:25 의정부→홍대 +60초(막차 시각표 환승). 같은 시점에 끝난 어려운 변형: 동탄→수서 d+150 −55~+26 · d−60 −55~+22 · 센텀시티 −30~−18 · 광교중앙→강남 d+150 −35~+96(버스 예약 노선) · noise25 에서 2_1 누락(3-ⓒ). **시험 탭이 닫혀 공휴일 4경로 결과는 잃어버렸고 `A.sum` 도 다시 못 봤다** — 아래 합성 시험과 저장해 둔 상태로 대신 확인.
- **원인(의정부→홍대입구)**: 도봉산역(4번 · 1호선)과 도봉산역(중)(5번 · 1102 승차)이 95m — 내려서 정류장 근처에서 버스를 9분 기다리는 동안 영점이 '가장 가까웠던 순간'을 계속 뒤로 다시 써 4번 통과 시각이 531 → 678 → 855초로 밀렸다(지하철이 늦은 것으로 보임 → 지연 수준 +345초). 그 지연이 환승 버스 승차 정류장(5번) 도착 예상에도 그대로 붙어 1080 → 1462초로 밀렸고, 실제 버스가 1080초에 5번을 지나 달려도 5번 영점 창에 못 들어가 마커가 4번에 멈췄다. 버스→버스 환승은 s473 에서 고쳤지만 지하철→버스에는 걸려 있지 않았다.
- **고침(엔진 `ride-standby.js` + 자바 `RideStandbyJ.java` 같이)**: ① `rsBusXferNode` 를 지하철→버스 환승 노드까지 넓힘(통과 시각 되쓰기 금지 `st.zp` · 환승 다음 정류장은 다음 버스 시각(계획 소요 − 30초)까지 영점으로 안 적음 `rsBusXferHold`). ② 새 `rsBusXferFloor`: 보류가 시간으로 풀릴 때(아직 환승 역 근처에 서 있음) 승차 정류장 통과 시각은 서 있던 자리에서 앞당겨 잡힌 순간이 아니라 풀리는 시각 이후로 적는다(다듬기 때도 같음) — 지하철→버스만. ③ 새 `rsBxAway`: '떠났다'로 볼 거리를 max(300m, 환승 노드~다음 승차 정류장 거리 + 150m) 로(역에서 500m 걸어 정류장에서 기다리는 사람은 정류장에 서 있는 것만으로 탄 것으로 보지 않는다 · 버스→버스 별개 노드도 같은 규칙).
- **시험**: `test/s474_sub_bus_xfer_wait.test.js` 20건(옛 엔진에서 5건 실패) — 실제 서비스가 만든 상태 `test/fixtures/s474_hol_subbus_state.json` + 합성 경로(`BX.subBus(D, W, third)` · 새 사람 모델 `walkFirst`: 내리자마자 걸어 정류장에서 기다림). `ride_local` 이 자바와 걸음마다 같은 답을 내는지 새 경로 10개로 확인. **합성 격자 480개**(역↔정류장 30~900m × 기다림 60~700초 × 사람 3 모델 × GPS 4 종 × 버스 1·2개) 옛(s473) vs 새: 누락 22 → 0 · 범위 밖 알림 3 → 0 · 현재역 건너뜀 21 → 0 · 거꾸로 가는 걸음 70 → 14 · 나빠진 경로 0 · 좋아진 경로 62. 의정부→홍대입구 realMove: 알림 7개 모두 −40~+8초(전 +328초 · 8_1 누락) · 뒤처짐 1240 → 192초.
- **버전·파일**: ENGINE_VERSION `route-v2-2026-11-22s474`. 바뀐 파일: `engine/ride-standby.js` · `engine/route-v2-worker.ascii.js`(내장 사본 + 버전) · `native/shell/RideStandbyJ.java` · `test/helpers/bus_xfer_scenario.js` · `test/ride_local.test.js` · 새 시험·도움 파일. **APK 는 새로 빌드해야 폰 안 자바에 반영**(`native-shell` 푸시 → 빌드).
- **배포 뒤 확인할 것**: `/health` = `s474` → 공휴일 의정부→홍대입구 realMove 로 8_2·8_1 이 −60~+40초 안인지, 평일 21경로가 s473 과 같거나 나아졌는지(지하철→버스 환승 경로: 의정부→홍대입구 · 서울→인천 · 청라→강남 · 광교중앙→강남).
- **아직 안 한 시험 후보**: 반대 방향·중간 하차 사람 모델 · 지방 도시(대전·광주·울산) · 앱 종료 뒤 상태 복구 · 실제 폰(GPS 흔들림 · 화면 꺼짐/도즈 · 알림음 · 터널 오프라인) — 이상한 점은 시각과 함께 알려 주면 된다.

## s475 (2026-11-24) — 홈 혼잡도 카드를 옆으로 밀어도 길동무 친구들이 안 나오던 문제 (YJ 화면: 선학→아라 안내 중 '칸별 혼잡 예상도' 카드) — 앱 새 빌드만 (엔진 · 워커 변경 없음)
- 원인: 친구가 8마리(`SceneModel.ORDER` — 죽순 · 뽀송이 추가)인데 객실 장면(`native/shell/SceneTrain.java`)은 6마리 · 자리 6칸으로 고정. 대표 친구가 죽순 · 뽀송이면 `setup` 의 `spotOf[hi]` 가 배열 밖(AIOOBE) → `ScreenView.sceneFail` → 두 쪽 카드(혼잡도 ↔ 객실)가 꺼지고, 같은 대표로 3번 다시 해도 같아 영영 안 켜졌다(점 표시 · 스와이프 없음). 7·8번째 친구는 나머지 곳에서도 무시됐다.
- 고친 것: `SceneTrain.NC = SceneModel.ORDER.length`, 자리 `NS = 8`(앉기 4 · 서기 4 — 새 서는 자리 .78/.38). 자리 · 안무(cur/prv/emo) · 승하차 순번 · 그리기 고리를 NC/NS 로. 낡은 상태(6칸)는 이어 쓰지 않는다.
- 시험: `SceneJvmTest` s475 — 8마리 각각 대표 × (원래 · 8마리 모두 탑승)으로 1200걸음 · 그리기, 오류 없음 · 자리 겹침 없음. 기존 순열 검사 6 → `SceneTrain.NS`. scene/boundary/screen/shell/widget native 통과, CI #940 녹색(#939 는 시험 파일보다 먼저 올라가 일시 실패).
- 기기 확인 전. ORDER 가 8을 넘게 늘면 `NS` 도 늘릴 것.
- 같이 받은 제보(18:23 귤현인데 오버레이에 계양 · 귤현/계양 도착 18:22 같음 · 아라 18:27): 화면 시각을 보면 지난 역(임학 · 박촌)은 계획보다 ~2.5분 늦게 찍혔는데 계양 · 아라는 계획 그대로 — 엔진이 늦음을 잃고 시각표로 돌아갔다. 배포 엔진(s474)으로 같은 경로(17:55 선학 출발 계획) · 2.5분 늦은 열차 · 역 근처에서만 위치(tunnel)로 돌려 보면 늦음이 유지되고(귤 18:43 · 계 18:44 · 아 18:49, 실제 18:43/18:45/18:49:30) 마커가 계양에 16초 일찍 닿는 정도 — 기기와 다르다. 폰 안 자바 엔진(설치된 APK 버전) 또는 실제 위치 패턴(지하 굳은 좌표 등) 차이로 보임 → 설치 빌드 확인 + 녹화/로그 필요. 미해결.
- **s475 후속 (같은 날 · YJ: "귤현과 계양 도착시간이 똑같이 22분") — 고침**: 재현 — 통과 증거가 승차(선학 board)뿐이고 지난 역은 마커가 늦게 떠나 잠금(frozen) 시각이 늦게 박혔는데, 그 뒤 역(계양 · 아라)은 시각표(지연 0) 그대로라 계양이 귤현보다 이르게 계산 → `_reFinish` 표시 순서 보정으로 같은 18:22, 마커는 계양으로 먼저 넘어감(화면과 같은 값: 임학 18:18 · 박촌 18:20 · 귤현 18:22 · 계양 18:22). `engine/ride-eta.js _reNrtFreeze` + 자바 `RideEtaJ.nrtFreeze`: 마지막 잠근 역 뒤(가장 뒤 통과 증거보다도 뒤) 같은 구간 역은 '앞 역 시각 + 예정 간격'보다 이르지 않게 올림(당기지 않음). 결과 귤현 18:22 · 계양 18:24 · 아라 18:29. 시험: `ride_local` s475(자바 = JS 60줄 + 재현 확인) · ride_eta/gyul/standby/track/xfer/s471~s473 전부 통과, CI #944 녹색(#942 는 엔진만 먼저 올라가 일시 실패). 워커 `route-v2-2026-11-24s475` 배포(대시보드 코드 편집기 찾아 바꾸기 5곳 — 저장소 묶음과 같은 내용, `/ride-eta` 로 위 값 확인). 폰은 새 APK 필요(탑승 중 계산은 폰 안 자바).

## s476~s478 (2026-11-24 · YJ: "계속 테스트하면서 에러 및 버그 점검해줘")
- **점검 범위**: CI 시험 전체(로컬 통과) · `multimodal_sim`/`standby_sim` s474 대비 비교 · 브라우저에서 실제 경로(배포 엔진 `/route-v2-app` → `/ride/start`) 13개 × 평일 아침/밤 × 탭 0·1 × GPS 정상/터널(+선학→아라 등 6경로 × 지연·GPS 없음) 가상 이동(`tools/alert_trip_sim.js`, `/ride-standby` 는 저장소 엔진을 페이지에서 직접 돌림).
- **s475 규칙 영향**: 인천1호선 마커 앞섬 최대 줄어듦(A 411→378m · C 548→525 · D 566→489 · D2 696→632) · 알림은 −5초 → 0~+5초로 덜 이름. A 시나리오 평균 오차는 165→197m(뒤처짐 쪽으로) — 앞섬(조기 알림)보다 낫다고 판단. 정거장 간격을 minRunRatio(0.6)로 하면 효과가 0이라 예정 간격 그대로 둠.
- **s476 (엔진 + 폰 자바)**: 상주 알림 '다음 X · N정거장' 에서 다음 역은 마커(showIdx), 정거장 수는 계산상 현위치(curPos) 기준이라 둘이 갈리는 몇 초 동안 한 정거장 어긋났다(터널 모드 선학→아라 4걸음 · 인천시청→계산 3걸음, s475 뒤 드러남) → 정거장 수도 showIdx 기준. `ride-standby.js` · `RideStandbyJ.java` · 워커 `route-v2-2026-11-24s476`. 다시 돌린 30경로 문구 불일치 0.
- **s477 (워커만)**: 9호선 급행 마곡나루→여의도가 3~9분 · 중간역 빠짐(실제 ~14분). 원인 = D1 `kric_xp.hk`(3분 시간대별 소요)가 그 시간대 '최솟값'이라 열차 번호가 꼬인 기록 하나가 끌어내림(염창→여의도 30초 · 중간값 405초). `xpWait` 에서 시간대 값이 중간값(e.w)의 70%(`XP_HOP_MIN_RATIO`) 미만이면 중간값 사용.
- **s478 (워커만)**: 가양→여의도 급행 중간값 자체가 390초(가양→염창 210 + 염창→여의도 405 = 615)라 `expressVia` 가 염창을 끼우지 못함. `kricLoad` 끝에 `xpChainFix`: 같은 노선 a→c · c→b 급행 간선이 다 있고 c 가 일반 열차 길로 a·b '사이'(xpLocalFrom 거리)면, a→b 가 합의 75% 미만일 때 '합 − 30초'로 올림(원래 값 w0, 고친 수 G.__xpFix). D1 데이터로 돌려 보면 9호선 2개(가양→여의도 390→585 · 가양→노량진 570→755) · 1호선 0개. 결과: 마곡나루→여의도 '마곡나루>가양>염창>여의도', 14:00 18분(대기 4분 포함) · 22:20 15분.
- 남은 것: 9호선 급행 당산 · 국회의사당은 여전히 정류장 목록에 안 나옴(그 쌍의 급행 간선이 D1 에 없음) · 08:10 가양→여의도 시간대 값 450초(실제보다 짧을 수 있음). 근본 해결은 `kricDeriveCore` 에서 시간대 최솟값 대신 시간대 중간값을 쓰고 재유도(`/kric-rederive`, 관리 키 필요 — YJ). 기존에 있던 인천터미널→여의도 밤 경로 '1정거장 전' 알림 누락(가양→여의도 1분 계획 때문)은 s478 로 계획 시각이 늘어 다시 볼 것.
- 앱: s475(SceneTrain · RideEtaJ) + s476(RideStandbyJ) 은 새 APK 필요. 워커는 `route-v2-2026-11-24s478` 배포·확인 완료(대시보드 코드 편집기 찾아 바꾸기 — 저장소 묶음과 같은 내용, 매번 개수 확인).

## s479 (2026-11-26) — 점검만 (코드 변경 없음) · 배포 `route-v2-2026-11-24s478` · CI #950 성공
- **확인**: `/health` = s478. CI #950(fd8dfd6): 시험 53개 · AAB · APK 모두 성공(s475~s478 포함). 'latest' 릴리스의 시험용 APK 는 11/22 것(수동 실행 때만 갱신) — 폰 시험은 Actions 산출물 `gildongmu-native` 또는 수동 실행으로.
- **로컬 시험**: CI 시험 53개 전부 통과(`ride_eta` 의 '1000번 호출 1초' 속도 시험은 여러 개를 동시에 돌리면 느려 실패 — 단독 통과).
- **밤 인천터미널→여의도 '1정거장 전' 누락 재확인(s478 뒤)**: 22:20 출발 경로(인천1호선>1400>9호선, 56분)에서 선유도→당산→국회의사당→여의도 4정거장이 정상으로 나오고 알림 7/7 · 누락·중복·엉뚱 0(realMove · 지연 150초 · 터널). 옛 가양→여의도 1분 계획 문제는 없어짐.
- **넓힌 시험(배포 s478 경로 · 저장소 엔진, 서버 시각표 사용)**: 16경로(반대 방향 · 공휴일 12/25 · 일요일 · 밤 23:40 · 부산 · 대구 · 대전 · 광주 포함) × [realMove · 지연 150초+오차 25m · 터널] 48건 + [GPS 없음 · 오차 60m · 열차가 120초 일찍 · 여정 중간에서 시작] 64건. 알림 누락·중복·엉뚱한 알림 0, 상주 알림 글 '다음 X · N정거장' 어긋남 0(s476 효과).
- **눈에 띈 것(안 고침)**: ⓐ 지연 150초 + 오차 25m 에서 환승·하차 알림이 최대 ~2분 일찍(송도센트럴파크→서울역 −121초) · 인천터미널→강남(M6439 버스) 지연 시 현재역이 2정거장 앞섬(472초) — 알려진 한계(시각표만 따라가는 터널·지연). ⓑ '여정 중간에서 새 상태로 시작'은 출발 정류장을 못 보면 출발 +8분까지 '승차 대기' 후 시각표대로 진행(설계) → 그 뒤 알림이 늦거나 빠지는 것은 인위적 상황(실제 앱은 현재 위치가 출발지).
- **시험 방법(클라우드 컨테이너는 workers.dev 접속이 막혀 있음)**: 워커 출처 브라우저 탭에서 저장소 엔진(`ride-standby` · `ride-track` · `ride-eta` · `arrive-reco` · `posfusion`, raw 고정 커밋)을 작은 모듈 로더로 올리고 `fetch` 를 덮어 `/ride-standby` 만 로컬 호출 · `/route-v2-app` · `/ride/start` · `/next-train` 은 배포 서버. `installGuard` 는 쓰지 않는다. 한 여정 약 4초(3번 합쳐 16경로 3분).
- **남은 것**: 9호선 급행 당산 · 국회의사당 급행 간선(D1 에 없음)과 08:10 가양→여의도 시간대 값 — 근본 해결은 `/kric-rederive`(관리 키 · YJ). 폰 안 자바(s475 · s476)는 새 APK 로 실제 기기 확인 필요.

## s480 (2026-11-27) — 쇼핑센터 "서버 연결이 지연되고 있습니다 (HTTP 404)" · 엔진이 상품 서버를 서비스 바인딩으로 받는다
- **증상(YJ 화면)**: 쇼핑센터 탭에 안내 화면 + `(HTTP 404)`. 다른 Claude 가 상품 +699개(3f3ae1c, 상품 파일 `20261126-2350`)를 올린 직후부터.
- **원인(코드·수치로 확인, 기기 오류 기록은 못 봄)**: 엔진(route-v2)이 상품 서버를 같은 계정 workers.dev 주소로 부르면 Cloudflare 가 막아 404(1042) → 앱이 상품 JSON 을 직접 받아 `POST /screen/shop` 에 **통째로** 실어 보내 우회해 왔다(`shopDirect`). 상품 파일이 815,000자(UTF-8 875KB)가 되어 앱의 요청 한도 `NET_MAX_REQ`(800,000자, `ScreenCore.java`)를 넘음 → `NetPost.post` 가 보내지도 않고 `too-long` → 첫 안내 화면(`HTTP 404`)만 남음. 이전 파일은 약 700K자라 한도 안이었다. 뉴스 탭의 s?? `too-long` 과 같은 패턴. 현재 상품: 식사 361·음료 222·패션 269·뷰티 188·건강 160·생활 261·완구 151 = 1,612개(이름 중복 497건), 평일·주말 슬롯이 같은 상품을 통째로 복제해 전체의 57%(463K자).
- **고침(엔진)**: `engine/shop-worker.js`(+ `route-v2-worker.ascii.js` 내장 사본·라우터 `handleScreenShop(request, env)`·`handleFetch` 가 `SHOP_ENV` 보관) — `env.SHOP_SVC`(→ gildongmu-shop) · `env.FOOD_SVC`(→ gildongmu-food, 운영 설정)가 **있으면 서비스 바인딩으로** 받고(호스트는 무시됨), 없으면 예전처럼 주소로 받는다. 못 받으면 안내 화면 이유가 `svc HTTP 503` 처럼 `svc` 가 붙는다. 앱이 큰 POST 를 할 필요가 없어져 상품이 더 늘어도 한도에 안 걸린다(POST 길은 옛 앱을 위해 그대로). 엔진 버전 `route-v2-2026-11-27s480`.
- **시험**: `test/shop_engine.test.js` +7(바인딩으로 받음 · 1MB 넘는 자료도 통과 · 주소 호출 0 · 60초 메모리 · 바인딩 실패 시 503+`svc HTTP 503` · 바인딩 없으면 예전 방식). shop_engine 375 pass · CI 시험 53개 파일 전부 0 fail.
- **배포 완료(2026-11-27 저녁, Claude 가 대시보드로 직접)**: ① route-v2 설정 → 바인딩에 서비스 바인딩 `SHOP_SVC`→gildongmu-shop · `FOOD_SVC`→gildongmu-food 추가(기존 `BUSAPI`→gentle-lab · D1 `DB` · KV `ROWS_KV` 그대로) ② 코드 편집기(Ctrl+H 찾아 바꾸기)로 s480 변경 11곳을 치환 — 매번 일치 개수 확인(버전 1 · 라우터/주석 2 · `shopFetchJson` 머리 1 · fetch 줄 1 · `shopLoad` 1 · 호출 3 · `handleScreenShop` 1 · `shopLoad(env)` 1 · `handleFetch` 1), 치환 뒤 `SHOP_ENV` 5 · `shopSv` 6 · `foodSv` 2 · `shopSvc` 3 · `handleScreenShop(request, env)` 3 · 새 버전 1, 전체 27,267줄이 저장소 파일과 같음 ③ 편집기 `배포`를 누르면 빨간 문구 'The Worker deploy did not complete' 가 떴지만 실제로는 배포돼 있었다(운영 `/health` = `route-v2-2026-11-27s480`) — 표시 오류로 보이니 문구가 떠도 `/health` 로 확인할 것. **확인**: 운영 `GET /screen/shop?cap=2&alts=1` 이 앱 POST 없이 200 · `delayed=false` · `shopVer=20261126-2350` · 카테고리 7개 alts · 추천 100장 · 0.4~1.5초(3회). 앱에서 쇼핑센터가 뜨는지는 YJ 폰으로 확인 필요(`FOOD_SVC`(운영 설정)가 실제로 적용됐는지는 응답에 안 보여 못 봄).
- **편집기 조작 메모**: 코드 편집기는 다른 도메인 iframe 이라 스크립트로 못 만진다 → 찾아 바꾸기 창에 `type` 으로 입력. **`type` 은 `\uXXXX` 를 한글로 바꿔 입력한다**(백슬래시 이스케이프가 안 남음) → 새 코드 주석은 ASCII 영문으로 쓴다(이번에 `engine/shop-worker.js` 주석 3줄을 영문으로 바꿈). 여러 줄 입력은 Ctrl+Enter, 전부 바꾸기는 Ctrl+Alt+Enter.
- (원래 계획) 배포 순서: ① Cloudflare 대시보드 → route-v2 → 설정 → 바인딩 → 서비스 바인딩 추가 두 개: 변수 이름 `SHOP_SVC` → 서비스 `gildongmu-shop`, `FOOD_SVC` → 서비스 `gildongmu-food`(환경은 production) ② `engine/route-v2-worker.ascii.js` 를 붙여넣어 배포(`route-v2-2026-11-27s480`). 순서는 상관없다(바인딩이 없으면 예전 방식으로 간다). ③ 확인: 쇼핑센터 탭을 열어 안내 화면 없이 상품이 뜨는지.
- **남은 것(안 고침)**: ⓐ 앱 `shopCall0` — `shop_direct=1` 이 저장된 기기(예전에 우회로가 성공한 기기)는 매번 상품 파일(0.8MB)을 먼저 받고 POST 가 `too-long` 으로 실패한 뒤에야 엔진 GET 으로 간다(화면은 뜸, 데이터·시간 낭비). 다음 앱 빌드에서 `shopDirect` 가 한도를 넘으면 `shop_direct` 를 지우고 바로 엔진으로 가게 하면 된다(이 환경은 안드로이드 SDK 가 없어 자바를 컴파일해 볼 수 없어 이번엔 안 건드림). ⓑ 같은 1042 가 걸리는 다른 워커→워커 호출(날씨 `sceneWeather`, 맛집 kakao-local)은 이번 범위 밖 — 필요하면 같은 방식으로 바인딩을 단다. ⓒ 평일·주말 슬롯의 상품 복제(57%)를 인덱스 참조로 바꾸면 상품 파일이 절반 이하가 된다(형식 변경이라 엔진·생성기 함께).

## s481 (2026-11-27) — 쇼핑 상품을 누르면 "쿠팡앱으로 연결하시겠습니까?" 팝업(그림 + 아니오/예)
- **요청(YJ)**: 아이템을 누르면 그 아이템 그림이 나오면서 쿠팡앱으로 연결하시겠습니까? 팝업 · 앱 디자인에 맞추고 버튼은 예/아니오.
- **엔진**: `engine/dialog.js` 에 `shopgo` 카드(`dlgShopgo`) — 질문 글 + 상품 카드(그림·이름, `grid` cols 1) + `아니오`(dl.no) / `예`(dl.ok, 파랑 #2f7cf6). 모양은 다른 안내 카드와 같다(폭 320 · 모서리 18 · 뒤 50% 어둡게 · 바깥을 누르면 아니오). 그림을 눌러도 닫히지 않게 카드 행동은 `dl.keep`. `route-v2-worker.ascii.js` 내장 사본에도 반영(DLG_KINDS · 분기 · 함수), ENGINE_VERSION `route-v2-2026-11-27s481`.
- **앱(새 APK 필요)**: `ScreenCore` — 격자 카드의 `open` 행동에 카드 이름(`act.t`)과 그림(`act.img`)을 실어 준다(엔진 화면은 그대로 · 용량 늘지 않음). `ShellActivity` — 쇼핑 화면에서 `open` 을 누르면 `shopGo()` 가 `/screen/dlg {kind:shopgo,n,i}` 를 받아 `dlgOpen` 으로 띄운다: 예 → `linkEffect(url)`(쿠팡 앱/웹) · 아니오 → 닫기. 카드를 못 받으면(오프라인 · 엔진 구버전) 예전처럼 바로 연다. `dlgAct` 에 `dl.keep`(무시) 추가.
- **옛 앱**: 새 앱이 아니면 엔진이 바뀌어도 동작 변화 없음(옛 앱은 카드를 누르면 바로 쿠팡). 새 앱 + 엔진 s480 이하면 카드 요청이 400 → 바로 연다(안전).
- **시험**: `test/dialog_engine.test.js` +10(shopgo 모양 · 문구 · 단추 · 빈 이름/이상한 주소 · 앱 검증기 통과 · 워커 사본). ScreenCore 가 `act.t/img` 를 싣는 것은 임시 자바 프로브로 확인. ShellActivity 는 안드로이드 SDK 가 없어 컴파일 못 함 — 괄호 균형(boundary_native)과 눈으로 확인, 실제 컴파일은 CI.
- **남은 것**: 새 APK 빌드·설치 후 폰에서 확인(그림이 안 뜨면 ImageBank 로딩 · 카드 높이). `guard_workers` 4건 실패는 이 변경 전부터(stash 로 확인).

## s482 (2026-11-28) — 버스 탭: 느린 TAGO 를 기다리는 상한(1.2초) — 서울·경기(GBIS)가 이미 정류장을 준 경우만
- **요청(YJ)**: 안드로이드에서 계속 탐색 · 길찾기 시간 단축/정확도 · 내 위치 주변 버스정류장 2~3초 안에 → "확인 후 앱과 서버 모두 개선이 필요하면 진행해줘" → "진행해줘".
- **실측(YJ 크롬 → route-v2 origin, RTT ≈295ms 뺌)**: 길찾기 첫 그림(`live=0`) p50 0.71s · p90 1.57s · 최대 1.95s / 실시간 완성 p50 2.6s · p90 3.5s · 이상 없음(24쌍). 버스 정류장(정류장만 먼저 요청 · 신선 `nf:1`): 정류장이 있는 곳 p50 ≈0.07s · p90 ≈0.9s · 최대 ≈1.5s(87곳 · 수도권 경기 62 + 인천 25 · 변경 전후 비슷). 3초 넘는 꼬리는 대부분 GBIS/TAGO 가 순간 느린 때(재측정하면 사라짐) · 정류장이 없는 산·공단은 "없음"을 확인하느라 2~2.6초(TAGO 까지 기다림 — 진짜 빈 곳인지 일시적 빈 값인지 구분 못 해 그대로 둠).
- **엔진(`engine/map-worker.js` · `engine/map.js` → 번들 MAP ENGINE 구간 · `route-v2-2026-11-28s482`)**: 정류장 목록 단계(`stopWave`)에서 `MAPSV_TN_CAP_MS`(1200ms)가 지나도 **TAGO(tn)만** 안 왔고, 서울 TOPIS(tp) 또는 경기 GBIS(gg · 인천 상자 밖)가 이미 정류장을 줬으면(`mapBusCapOk`) TAGO 를 기다리지 않고 그린다 — 이 경우 `mapBusStops` 의 목록은 TAGO 와 상관없이 그 출처에서 나온다(TAGO 는 역 출구만 더할 수 있다). 자른 요청은 `f.bus.cut=1` → `info.bus.nc=1`(기기가 72시간 보관 금지) · `res.tn=''` 으로 그리되 **`info.bres` 에는 tn 을 싣지 않는다**(기기가 "빈 TAGO"를 굳히지 않게 — 다음 요청에서 데워진 캐시로 다시 받아 목록이 좋아질 수 있다) · 늦은 TAGO 는 `waitUntil` 로 끝까지(캐시·KV 채움). 진단: `bus.dbg:1` 이면 `svt.r[].cut` · `bus.tune.nocap:1` 로 예전처럼 기다리기(A/B 용). 대기 타이머도 20ms 폴링을 없앴다(마감이 지난 뒤엔 타이머 없이 출처 완료만 기다림).
- **안 자르는 곳(의도)**: 인천 상자 안(TAGO 가 주 출처 — 실측에서 GBIS 2곳 vs TAGO 4곳이라 자르면 목록이 줄었다) · TAGO 만 있는 다른 도시 · 아무 출처에도 정류장이 없는 곳 · 꾹 눌러 고른 곳(pin).
- **효과(솔직히)**: 이번 87곳 재측정에서 상한이 발동한 요청은 0건(처음 넓게 만든 버전은 인천에서 1건 발동 → 목록이 줄어 범위를 좁힘). 즉 평소엔 달라지는 게 없고, GBIS 가 줬는데 TAGO 만 몇 초 걸리는 드문 순간의 안전망이다. 정류장 목록이 2~3초를 넘는 경우의 대부분은 이 대기가 아니라 상위 API 순간 지연 · 도착정보 단계였다.
- **발견(미해결 · 기존 동작)**: 서울 상자 경계 근처(예: 37.50275,126.78575)에서 TAGO 가 TOPIS 보다 먼저 오면 TAGO 에만 있는 역 출구 정류장 2곳이 더해지고(7곳), 늦으면 빠진다(5곳) — 출구 포함 여부가 경쟁 상태. s451 의 '출구는 모든 출처에서'가 응답 시점에 달려 있다. 고치려면 tp 가 먼저 와도 d1/tn 을 짧게(≈300ms) 더 기다리는 식 — 속도와 맞바꿔야 해서 YJ 결정 필요.
- **시험**: `test/map_server_fetch.test.js` ⑬ 13-a~h(수원 GBIS 먼 정류장 + TAGO 2.5s → 자름 · nc · far · bres 에 tn 없음 · waitUntil / 가까운 정류장이면 그대로 / 상한 안에 온 TAGO 는 자르지 않음 / 아무것도 없으면 기다림 / nocap · svt cut / pin / 인천 / 부산). 변경 전 코드에서는 5건 실패(2504ms)를 확인. 전체 CI 53 + 별도 28 통과.
- **배포(2026-11-28, Claude 가 대시보드 코드 편집기로 직접)**: 운영 코드는 s480 상태였고 저장소 번들은 s481(쇼핑 팝업 `shopgo` — 한글 이스케이프가 많아 `type` 입력으론 못 넣음)까지 들어 있어, **s480 + s482 수정만** 찾아 바꾸기로 12곳 적용(각 일치 1건 · `capCut` 6 · `capAt` 5 · `mapBusCapOk` 3 · `MAPSV_TN_CAP_MS` 2 · 새 버전 1 · 총 27,267줄 그대로). 배포 기록 2건(9eb466ce 최신). 편집기는 이번에도 빨간 'deploy did not complete' 를 띄웠지만 실제로는 반영(`/health` = `route-v2-2026-11-28s482` · 배포 목록 확인). **운영에는 s481 쇼핑 팝업 엔진이 아직 없다**(새 앱 + 엔진 s480 → 카드 요청 400 → 바로 쿠팡 열기로 안전 동작). 전체 번들 붙여넣기로 올릴 때 한 번에 들어간다.

## s483 (2026-12-03) — 늦은 환승 열차(실시간 없는 노선) 승강장 대기 중 마커가 앞서 가던 것 · 엔진 `route-v2-2026-12-03s483`
- **발견(자동 점검)**: `multimodal_sim D2`(인천1호선 열차가 약 7분 늦음) 인천1호선 마커 오차 최대 632m(기준 600m 초과). 사용자가 승차역(11번) 승강장에 아직 서 있고 GPS 도 그대로인데 시각표 다음 차 20초 뒤 '시각표대로 탔다'(s266)로 확정되고, 실시간 없는 노선은 문 열림 GPS 로 정차를 늘리지 않으므로(s379) 마커가 시각표대로 떠나 열차가 실제로 온 뒤에도 0.4칸 앞선 채 갔다.
- **고침(`engine/ride-standby.js` · `native/shell/RideStandbyJ.java` 같은 규칙 · `route-v2-worker.ascii.js` 내장 사본)** — 실시간 없는 노선의 환승 승차역에서만:
  ① `rsXwait`: 시각표 다음 차 시각이 지난 뒤 최근 30초 위치가 승차역 150m 안 · 걷는 속도 이하(`rsAtBoard`)이고 굳은 좌표(s457 규칙 — `rsTrFrozen`)가 아니면 `st.xBd = 승차역`. 시각표 가정 승차(시각 · 표시)는 예전 그대로(아라 06:18 처럼 승차역 시각은 안 바뀜).
  ② `rsMonoPos` 정차: `st.xBd` 역은 실시간 없는 노선이어도 문 열림 GPS 동안 마커를 세워 두고(3분 상한 없음, 끊기면 10초 뒤 출발 — s322) `dw.bd`. 늦게 떠나면 그 역 통과 시각을 실제 출발(`rsLastStill` = 승강장에 마지막으로 서 있던 위치 시각) − 18초로 고쳐 뒤 역 시각을 맞춘다 — 승차역 화면 시각은 이미 잠겨(`rsFreeze`) 그대로.
  실시간 노선 · 버스 · 중간역 · GPS 없음 · 굳은 좌표는 예전과 같다.
- **효과(시뮬)**: 인천1호선 D2 평균 322→187m · 최대 632→479m, D 평균 187→121 · 최대 489→285, C 평균 247→189(최대 같음). A · B · E · N1~N7 과 1호선 · 2호선 · 버스 구간 숫자 그대로. `standby_sim` 기준선과 같음.
- **시험**: `ride_local` +1(s483: C · D · D2 걸음 3,786개 자바 = JS strict · D2 최대 600m 미만 · `xBd` 기록). `shell_native` 버전 정규식이 날짜 `2026-11-2x` 만 받던 것을 `2026-1[12]-[0-3][0-9]` 로. CI 시험 53개 통과(`ride_xfer_tt` 23 포함 — 처음 시안(승차 확정 미루기)은 '열차가 2분 늦게 떠남' · stale 시험을 깨서 버림).
- **배포(2026-12-03 밤, Claude 가 대시보드 코드 편집기로 직접)**: 운영은 s482 였고 찾아 바꾸기 6곳(버전 · 상수+`rsTrFrozen`+`rsLastStill` · `rsXwait` 승강장 판정 · `dw.bd` · 정차 끝 · 출발 반영 블록, 각 일치 1건) — 편집기 오류 수 338 그대로. 이번에도 빨간 'deploy did not complete' 가 떴지만 `/health` = `route-v2-2026-12-03s483`. 새 알림 문구 한 줄은 편집기에 `\uXXXX` 대신 한글 그대로 들어감(실행 결과 같음). 배포 엔진에 D2 걸음 2개(승강장 대기 · 실제 출발 반영)를 `/ride-standby` 로 보내 저장소 엔진과 notes · pos · passes · xBd 모두 같음을 확인. 처음 커밋(f5b5a4f)엔 출발 반영 블록이 dly 줄 뒤에 있었고, 편집기 찾아 바꾸기(ASCII 기준)로 넣기 쉽게 dly 줄 앞으로 옮긴 것이 최종(동작 같음 · 시험 그대로 통과).
- **앱**: 폰 안 자바(RideStandbyJ)는 새 APK 필요(`native-shell` 푸시로 CI 빌드).

## s484 (2026-12-03) — `ride_eta` 속도 시험이 다른 시험과 동시에 돌면 실패하던 것 (시험만 · 엔진 변경 없음 · 운영 `route-v2-2026-12-03s483` 그대로)
- **증상**: CI 시험을 여러 개 동시에 돌리면 `ride_eta` 의 '호출 1000번 1초' 시험만 가끔 실패(벽시계 2,943ms · 단독은 약 400ms). CPU 를 다른 시험과 나눠 쓰면 벽시계 시간만 늘어서다(엔진이 느려진 게 아님).
- **고침(`test/ride_eta.test.js`)**: 벽시계(Date.now) 대신 이 프로세스가 실제로 쓴 CPU 시간(`process.cpuUsage`)을 재고, 1000번 묶음을 3번 돌려 가장 빠른 값이 1초 미만인지 본다(`SHOW_CPU=1` 이면 값 출력).
- **확인**: CPU 2개에 바쁜 프로세스 8개를 같이 돌려도 1000번 CPU 290~490ms(기준 1초). CI 시험 53개를 6개씩 동시에 두 번 돌려 모두 통과.
- **보류(준비만 함)**: 지연 필터 `hmmStep` 가우시안 번짐 반복을 범위 안 칸만 돌게 바꾸면(같은 항 · 같은 순서라 결과 비트까지 같음 — 시뮬 12,738걸음 출력 해시 같음) 1000번 CPU 약 400 → 300ms. `engine/ride-eta.js` · `native/shell/RideEtaJ.java` · 워커 사본 각 한 줄 + 버전 s484 — 워커 배포 확인을 받지 못해 이번엔 올리지 않음.

## s485 (2026-12-04) — 캐릭터 시계 위젯: 현재 시간 아래 '퇴근까지 00시간00분 / 출근까지 00시간00분' (설정 > 캐릭터 시계 위젯 > 남은 시간 표시 켜기/끄기 · 기본 꺼짐 · 새 APK + 엔진 `route-v2-2026-12-04s485`)
- **YJ 요구**: 설정에서 켜면 위젯 시계 아래에 지금 기준 다음 퇴근/출근까지 남은 시간이 글로 나온다. 시각은 설정 > 출퇴근 브리핑의 출근·퇴근 시각과 요일을 그대로 쓴다(새 입력 없음). 기상 시각은 이번에 넣지 않았다.
- **계산은 엔진(★ 엔진이 계산 · 앱은 그림만)**: `engine/commute-alarm.js` `cmWidgetLeft(o, now)` — 앞으로 14일(어제 밤샘 퇴근 포함)의 `{k:'morn'|'eve', at}` 목록 `lt`. `POST /commute-alarm {op:'wscene', left:true}` 응답에만 실린다(`left` 없으면 `lt` 없음 · 장소 설정(`on`)과 무관). 퇴근이 출근보다 이르면(밤샘) 퇴근은 다음 날로 본다.
- **앱(자바, 요일·시각 규칙 없음)**: `WidgetLeft.next(now, lt)` 가 지금 분(초 버림) 다음 첫 시각을 골라 `퇴근까지 00시간00분`(가로 1줄) · `퇴근까지\n00시간00분`(세로 2줄)을 만든다. 100시간 넘어도 그대로. 목록이 다 지나면 글을 숨기고 다음 갱신(12시간 · 설정 변경 · 화면 켜짐) 때 다시 받는다.
- **위젯 배치(`WidgetGeo` `setSub`)**: 글 줄만큼 시계를 위로 올리고 캐릭터 바닥(`ground`)도 줄여 겹치지 않는다. 꺼짐 · 출퇴근 장면(말풍선)일 땐 예전 배치와 똑같다. 레이아웃 4종에 `gw_left` TextView.
- **갱신**: `WidgetCore` SCREEN 수신기에 `ACTION_TIME_TICK` — 화면이 켜져 있고 앱 프로세스가 살아 있으면 1분마다 글만 부분 갱신(`tickLeft`). 프로세스가 죽었으면 3분 로밍 알람 · 화면 켜짐 때 새로 그린다(최대 몇 분 늦을 수 있음). 글이 생기거나 사라질 땐 전체 다시 그림.
- **설정 저장**: `GwCore.K_LEFT="gw_left"`(기본 0) · `setLeft`(gw.left.on/off) · `configJson` 의 `left` · `pageFacts` 의 `wleft`(`left` 는 개발자 화면 남은 초와 겹쳐 `wleft`). `ShellCore` 'gw' 화면이 눌림을 `PG_GWCFG` 로 보낸다. 엔진 `settingsPageGw` 에 '남은 시간 표시' 켜기/끄기 + 안내 글.
- **시험**: `commute_alarm` +3 · `settings_engine` +2(허용 행동 목록 포함) · `widget_native` +2(엔진 `lt` → 자바 판독을 독립 계산과 9일·약 200시점 비교 · 레이아웃/순수성) · `WidgetLeftJvmTest`(82) · `ShellJvmTest` +1 · `shell_native` 컴파일 목록에 `WidgetLeft.java`.
- **배포**: 앱은 `native-shell` 푸시 → CI APK. 엔진은 `sync-module.js engine/commute-alarm.js` + 설정 엔진 사본 교체 후 운영 route-v2 에 대시보드로 반영(운영 `/health` 버전 `route-v2-2026-12-04s485`).

## s486 (2026-12-04) — 남은 시간 알림 카드(설정 첫 화면, 출퇴근 브리핑 아래) + 내 알림 추가·수정 팝업(이름 6글자 · 요일 · 시작 시각) (새 APK + 엔진 `route-v2-2026-12-04s486`)
- **YJ 요구**: 남은 시간 표시를 브리핑 알림 아래 카드로 꺼내고, 새 남은 시간 알림을 만들 수 있게. 시작 시각만 넣으면 지금 기준 남은 시간이 나오고, 그 시각이 지나면 다음 남은 시간으로 계속 되풀이. 각 알림에 요일 · 시각 · 이름(최대 6글자), [+ 추가]를 누르면 팝업.
- **화면(엔진 `engine/settings.js`)**: `settingsWlPanel` — 스위치 `wleft`(= 위젯 남은 시간 글 켬/끔, 기존 `gw_left` 저장값 그대로) · 내 알림 줄(`navrow` 이름 / '오후 12:00 · 평일', 누르면 `wl.edit.N`) · `[+ 추가]`(`wl.add`, 6개 차면 안내 글). 새 앱만 보인다(사실 `wlc:1` + `pgs` 에 `wl`; `pgs` 자르기 8 → 12). 팝업 `p=wl` `settingsPageWl`: 이름 입력칸 `wln`(maxlen 6) · 요일 7칸 + 평일/주말/매일 · 오전/오후 · 시 12칸 · 분 5분 눈금 12칸 + −1분/+1분 · [삭제](수정일 때) · [취소] · [추가/저장]. 초안 사실 `wd:{i,n,ap,h,m,d}`.
- **계산(엔진 `engine/commute-alarm.js`)**: `cmWidgetLeft` 가 `o.wl=[{n,t,d}]`(최대 6 · 이름 6글자 · 비면 '일정' · 요일 비면 매일)을 14일치 `{k:'c', nm, at}` 로 `lt` 에 섞는다 → 위젯은 출근 · 퇴근 · 내 알림 중 '지금 분 다음 첫 시각'을 고르므로 지나면 다음으로 넘어가고 요일마다 되풀이.
- **앱(자바)**: 새 `WlCore`(순수: 목록 `wl_items` · 초안 `wl_draft` · `owns/mainAct/act/pageFacts`). `ShellActivity`: 설정 첫 화면 눌림 → `wlMainAct`(스위치 → 위젯 설정 다시 적고 화면 갱신 / 추가·항목 → 가운데 팝업 `wl`), 팝업 눌림 → `wlAct`(눌릴 때마다 이름칸 글을 초안에 옮김 · 저장/삭제 → 닫고 `wlSync` + `cmReload`). 팝업은 키보드에 맞춰 줄어든다(ADJUST_RESIZE). `GwCore.configJson` 에 `wl`, `WidgetCore.Cfg.wl` → `WidgetSceneCore.reqBody/sig(..., wl)`(left 이고 wl 이 있을 때만 실림 · 없으면 예전과 같은 요청/서명), `parse` 가 `k:'c'`/`nm` 를 읽음(lt 240칸까지), `WidgetLeft` 가 '이름까지'. 위젯 설정 화면(gw)의 켜기/끄기 줄은 그대로 둔다.
- **시험**: `settings_engine` +24 · `commute_alarm` +5(한 분씩 훑는 기준과 같음 포함) · `ShellJvmTest` +19(WlCore) · `WidgetSceneJvmTest` +4 · `WidgetLeftJvmTest` +6 · javac 목록에 `WlCore`(shell_native · ride_local).
- **배포**: 앱은 `native-shell` 푸시 → CI APK. 엔진은 `sync-module.js engine/commute-alarm.js --version route-v2-2026-12-04s486` + 설정 엔진 사본 교체 → 운영 route-v2.

## s487 (2026-12-04) — 하차 알람 점검 후 손봄(YJ: "전부 진행") + 9호선 시각표 갱신 워크플로 복구 (새 APK + 엔진 `route-v2-2026-12-04s487`)
- **① 타자마자 울림**: 처음 탄 걸음(대기 끝 · 승차역 그 자리, p0 = 0)에서 이미 2정거장 남은 대상의 '2정거장 전'(키 `노드_2`)을 보낸 것으로 처리 — '1정거장 전 · 도착'은 그대로. 엔진 `ride-standby.js`(rsAlerts 앞) · 폰 `RideStandbyJ`(alerts 앞) 같은 규칙, 상태 `st.al0`. 첫 걸음이 승차역보다 늦게 잡히면(p0 > 0) 아무것도 지우지 않는다(s473 동탄 시험이 잡아 줌).
- **② 이전 안내가 남아 있을 때**: `RideService.start(c, true)`(새 경로 시작 · `rideCommit`) — 서비스가 아직 살아 있으면 걸음 스레드에서 `core` 를 방금 저장한 새 경로로 바꾼다(이전엔 `core == null` 일 때만 받아 이전 경로가 남을 수 있었음). 다시 켜기(onResume 등)는 그대로 `start(c)`.
- **③ 다음 날**: 손댈 것 없음 — 도착 5분 뒤 종료 · 경로 마지막 도착 + 10분 지나면 종료(deadline) · 30분 넘은 저장본은 되살리지 않음.
- **④ 무음 · 잠금**: 하차 · 환승 알림 진동을 '알람' 용도(API 33+ `VibrationAttributes.USAGE_ALARM`, 26~32 `AudioAttributes USAGE_ALARM`)로 — 무음에서도 진동. 설정 > 알림 설정 팝업에 '무음일 때도 소리'(`nloud`, 기본 꺼짐, 저장 `ride_loud`) — 켜면 무음 · 진동 모드에서 알람 소리 길로 4초 울림(`RideService.loudIfSilent`). 소리 모드면 채널 소리 그대로.
- **9호선 11/16 새 시각표**: 매달 3일 자동 갱신(#12)이 9호선 38역 변경을 찾았으나 ① GitHub `ubuntu-latest`(26.04)에서 Playwright 설치 실패 → `runs-on: ubuntu-24.04` ② 없어진 웹 UI 시험(`next_train_*.ui.test.js`)을 부르던 단계 → `next_train_timetable · late · live_first · ride_eta` 로 바꾸고 Playwright 단계 삭제. 다시 돌림(#14).
- **시험**: `settings_engine` +1(nloud) · `ShellJvmTest` +2(nloud) · 탑승 시험 15묶음(ride_standby · ride_local · s471~s473 · ride_alert …) 통과.

## s488 (2026-12-05) — 9호선 급행 · 일반을 '실제 열차'로: 대기 · 역마다 시각 · 하차 시각 정확히 (엔진만 `route-v2-2026-12-05s488` · 앱 변경 없음)
- **YJ 요구**: "9호선 급행도 정확히 맞춰야지". 예전 엔진은 급행 구간을 '급행 대기 3분 칸 평균(`xpWaitSec`) + 역 사이 중앙값(옛 `kric_xp`, 10월 자료)'으로 그리고, 그 위에 아무 열차 기준 시각표 대기를 더했다 → 평일 06:00 김포공항→여의도가 06:14:44 로 나왔는데 실제는 E9112 06:06 → 06:24:30.
- **자료**: D1 `kric_tt`(코레일 철도정보 열차별 시각표 — 열차 번호 · 역마다 도착/출발, `E…`=급행). 크론이 계속 새로 받아 두며 11/16 개정이 들어 있다(평일 05:40~07:00 상선 급행:일반 2:1 확인).
  - 주말 자료에는 급행이 지나는 역도 있다(도착 칸이 비고 그 역이 출발역이 아니면 = 통과). 평일 자료에는 지나는 역이 없다 → 원래 역 간격 비율로 채운다(`ttxFill`).
  - ★ **평일 상선 급행 번호가 염창→당산 사이에서 한 대씩 어긋나 있다**(같은 번호인데 당산 시각이 염창보다 앞선다 — 평일 급행 121대 전부 · 주말 0대 · 하선 0대). 번호를 믿지 않고, 시각이 거꾸로 가는 자리에서 끊어 같은 종류·같은 방향의 '그 뒤 역에서 가장 먼저 시작하는 조각'(15분 안)에 시간순으로 잇는다(`ttxIndex` ③). 이어 붙인 결과 김포공항→여의도 급행 18분 30초~19분 30초(일반 32분 30초) — 번호만 믿으면 11분 30초로 잘못 나온다.
- **엔진**: 새 `engine/train-tt.js`(순수) — `ttxIndex`(역 순서 · 열차 묶기 · 이어 붙이기) · `ttxPlan`(승강장 도착 시각부터 열차를 시간순으로 훑어 '내리는 역에 가장 일찍 닿는' 방법 — 같은 승강장 급행↔일반 갈아타기(30초 여유) 허용, 첫 대기 30분 넘으면 null) · `ttxRewrite`(구간 `stopSec`·`endSec`·`sectionTime`·`trainChanges`·`ttx` 를 다시 적고 `xpWaitSec` 지움, 뒤 구간 · `info.trip.arrSec` · `totalTime` · 급행 갈아타기 수만큼 `transferCount` 를 맞춤).
  - `engine/next-train-worker.js`: `ttxEnsure`(D1 `SELECT st,nm,data FROM kric_tt WHERE opr=? AND ln=? AND day=?` — 노선·요일마다 한 번, 격리 6시간 캐시, 실패하면 1분 쉼) · `ttxLoadFor`(응답에 9호선 구간이 있을 때만, 탐색 시각과 3시간 뒤의 운행일 요일) · `ntAttachAll`→`ntAttachPath(…, tx)`: 9호선 구간은 시각표 대기 · 실시간 첫 열차 대신 이 계획으로(대기 `ttWaitMs` = 계획 출발 − 승강장 도착). 실패하면 예전 계산 그대로.
  - 노선 표: `TTX_LINES = { '9호선': S9/9, 평일 8 · 토일공휴 9 }` — 다른 급행 노선(경의중앙 · 수인분당 · 1호선 급행)도 같은 표에 넣으면 된다(자료 점검 먼저: 번호 어긋남 · 토요일 7).
  - Worker 사본: next-train 블록 안 `next-train-worker.js` 앞에 `train-tt.js` 본문, 연결부는 바뀐 네 곳만 교체(Worker 사본이 엔진 원본과 주석이 달라 통째 교체 불가). `tools/route-speed/patch_nexttrain.js` · `test/helpers/nt_load.js` 도 `train-tt.js` 를 이어 붙인다.
- **시험**: 새 `test/train_tt.test.js` 53개(자료 `test/fixtures/kric_s9_window.json` = D1 실제 9호선 김포공항~여의도 상선 일부, 평일 05:55~06:35 · 토일 10:00~10:30) — 한 줄 읽기(통과 · 자정 넘김) · 번호 어긋남 이어 붙이기 · 평일 2:1(05:58 E9110→06:17:30, 06:00→E9112 06:06→06:24:30, 1초 늦으면 E9114) · 양천향교→가양 급행 갈아타기 · 주말 · 반대 방향 · ntAttachPath(대기 · 역 시각 · 뒤 구간 밀기 · 환승 수) · ntAttachAll D1 캐시 · D1 실패. build-shell CI 목록에 추가. 전체 79묶음 통과.
- **배포(검증 완료)**: 엔진 커밋 `b758704` → 운영 route-v2 `route-v2-2026-12-05s488`(raw.githubusercontent 커밋 고정 주소 · sha1 2406804… 맞춤 · 바인딩 10). 이어서 **s489**(같은 구간·같은 시각 계획 한 번만 계산(`tx.memo`) · 보는 시간 3→2시간 · 내리는 역에 닿은 뒤 출발 열차는 그만 훑기) → `route-v2-2026-12-05s489`.
  - 운영 확인(`/route-v2-app`, 이전 → 이후 · 정답 = KRIC): 월 05:55 김포공항→여의도 06:11:30 → **06:17:30 E9110** · 월 06:00 06:12:30(06:01 일반을 급행처럼) → **06:06 E9112 → 06:24:30** · 월 05:50 양천향교→여의도 06:13:02 → **06:17:30 (C9016 → 가양 E9110)** · 토 10:00 김포공항→여의도 10:22:06 → **10:09 E9552 → 10:26:30**. 하선(신논현→김포공항 18:00 E9253 18:05→18:39:30) · 3단계(김포공항→중앙보훈병원 07:33→08:33:30) · 자정 넘김(당산→가양 00:29→00:36:30)도 적용됨.
  - 첫 요청(격리마다 · 요일마다 한 번) D1 38행(약 380KB) 읽기 + 색인 약 30ms. 이후 메모리.
- **남은 것**: 탑승 중 도착 예측(`ride-eta`)의 첫 승차역 스냅은 여전히 '모든 열차' 시각표(급행·일반 섞임)를 후보로 쓴다 — GPS 통과 증거가 생기면 구간 모델이 이기므로 그대로 둠.

## s490 (2026-12-05) — 출퇴근 준비 버튼: 브리핑 알림의 [출근 준비]/[퇴근 준비] → 출발지 구역을 나서는(밖이면 들어오는) 순간 경로 · 소요시간 알림 (새 APK + 엔진 `route-v2-2026-12-05s490` 개인정보 문구만)
- **명세**: YJ 문서 「출퇴근 준비 버튼 구현 명세 (Android)」. 검토 뒤 YJ 결정: ① **들어올 때 · 나갈 때 둘 다 판정**(누를 때 구역 안이면 나갈 때 · 밖이면 들어올 때) ② 기존 [출근하기]는 그대로 두고 [출근 준비]를 옆에 추가 ③ 나머지는 명세 기본값(반경 200m 고정 · 경로 기점 = 설정한 출발지 · 대기 알림은 거리만).
- **검토에서 고친 것(명세 대비)**: 출발지 좌표(`gw_m`/`gw_e`)는 위젯이 있을 때만 갱신돼(gwSync) 위젯이 없으면 구역 판정이 안 됐다 → 서비스가 시작할 때 `/commute-brief`(eta 없이)를 한 번 불러 엔진이 찾은 출발지 좌표를 쓰고 저장값도 갱신(못 받으면 저장값). 정확도 100m(반경 절반) 기준은 BALANCED 로 넘기 어려워 **구역 500m 안은 고정밀 · 10초**. `home.riding()` 은 서비스에서 못 써서 `RideService.running`. 출발지 유무는 좌표가 아니라 설정 이름(엔진 cbPair 규칙)으로.
- **앱(자바)**:
  - 새 `PrepCore`(순수): `arm` · `hav` · `onFix`(첫 좋은 점이 방향을 정함 · 정확도 > 반경/2 는 뺌(연속 횟수 유지) · 판정 쪽 점 연속 2번이면 확정 · 90분 만료) · `nextIntervalMs`(2km 넘게 60초 · 500m 안 10초 · 그 외 15초) · `highAcc` · `waitText`(“서울역까지 540m · 가까워지면 경로를 알려드려요” / “○○에서 출발하면 경로를 알려드려요”) · `originName/destName` · `save/load`(키 `prep_state`).
  - 새 `PrepService`(포그라운드 location, 알림 7105 · 채널 `gdm_prep` 낮음 · 소리/진동 없음 · [취소], START_NOT_STICKY, 90분 타이머, 끝낼 때 위치 해제). 결과는 `CommuteAlarm.send(c, kind, gps, true)` — 엔진 `/commute-brief` eta:1 글 그대로, 단추는 [경로 보기](goIntent → 기존 경로탐색). 출발지를 비워 두면 판정 없이 곧바로 결과.
  - 시작 경로: 알림 단추 → 위치 권한이 있으면 `CommuteReceiver`(ACT_ARM — 다시 확인하고 서비스 시작, 알람 다시 걸기는 안 함) · 없으면 앱을 열어(`EXTRA_APP=gdm_prep`) 기존 위치 안내(locGate) → 기기 창(REQ_PREP 77) → 허용되면 시작. 막히면(권한 · 위치 꺼짐 · 탑승 중 · 장소 없음) 알림 한 줄(7106). 두 번째 누름은 무시. 도착지가 없으면 단추를 달지 않는다.
  - `LocFused.prep/stopPrep`(Fused 우선 · 실패 시 LocationManager, 기존 track/ride 는 그대로) · `CmCore.K_RAD="cm_rad"`/`RAD_DEF=200`/`rad()` · `RideService.go()` 첫 줄에서 `PrepService.stop` · 매니페스트에 `PrepService`(location) 한 줄 — 새 권한 없음(백그라운드 위치 없음).
  - 요청 코드 7720~7726(위젯 7701/7702 · 브리핑 7710/7711 · 알람 9200~ 과 안 겹침), 알림 7105/7106(탑승 7101/7102 · 추천 7103 · 브리핑 7104).
- **엔진**: 개인정보처리방침(SETTINGS_POL, 법적 고지 페이지도 같은 글) 1항 위치정보에 '출퇴근 준비를 누른 때부터 결과 알림까지(최대 90분) 기기 안에서만 확인 · 백그라운드 위치 안 씀' 추가 → `route-v2-2026-12-05s490`. **Play Console Data safety / 위치 권한 설명에도 같은 문구를 넣어야 한다(YJ)**.
- **시험**: 새 `test/prep_native.test.js`(PrepJvmTest 64개: 반경 경계 ±1m · 정확도 필터 · 연속 2번 · 나갈 때 · 만료 · 간격 · 대기 글 · 저장/복원 · cm_rad · 출발/도착 규칙 + 소스 연결 점검) — build-shell CI 목록에 추가. shell_native 컴파일 목록(순수 · android.jar)에 PrepCore · PrepService.
- **실기기 확인 필요(YJ)**: 안드로이드 12~15 · 삼성에서 (1) 앱을 완전히 닫고 알림 단추 (2) 화면 꺼진 채 구역 나가기/들어오기 (3) 절전 켜짐 (4) 90분 만료 (5) [취소]. 특히 '앱 사용 중 허용'만으로 알림 단추에서 켠 서비스가 위치를 받는지 — 안 되면 명세의 폴백(단추가 앱을 잠깐 열어 시작 후 moveTaskToBack).

## s491 (2026-12-05) — 출퇴근 장소를 지도로 고르기: 설정 > 출퇴근 브리핑 알림의 출발지/도착지(퇴근 출발 · 도착도)를 누르면 팝업(입력칸 + 지도) (새 APK + 엔진 `route-v2-2026-12-05s491`)
- **YJ 요청**: 출발지를 누르면 팝업이 뜨고 지도와 입력칸이 나온다. 입력하면 지도가 그 위치로 가서 표시. 지도를 눌러서도 정한다. 도착지도 같다.
- **흐름**: 새 앱은 사실 `cmm:1` 을 보내고, 엔진(`settingsCmInline`)은 네 칸을 입력칸 대신 단추(`cpk.open.<from|to|eFrom|eTo>`)로 그린다. 예전 앱(cmm 없음)은 예전 입력칸 그대로.
- **팝업 페이지 `cpk`(엔진 `settingsPageCpk`, 뒤로 줄 없음 · 팝업)**: 제목 · 입력칸 `cpkq`(watch, 엔터 = `cpk.go` = 첫 후보, 장소 먼저) · 후보 줄(지하철 ≤4: 엔진 역 목록 + 좌표 / 버스 ≤3 / 장소 ≤4) · "지도를 누르면 그 자리로 정해져요." · 정적 tmap(h210 · fz17 · act `cpk.map`) · 고른 곳 줄 · 비우기/취소/저장. 핀 우선순위: 고른 곳 좌표 → 저장 이름의 역 → 친 글자의 역 → 현재 위치(24시간 안) → 기본(인천).
- **앱 `CpkCore`(순수)**: begin(저장 이름 · 좌표 읽기) · onText(2글자 이상 새 글자면 찾기, 150ms 디바운스) · setCands(늦게 온 다른 글자 결과는 버림) · act(u/b.i/p.i/map/go/clear/cancel/save) · nameFor(지도 누름 + 이름 없음 → "지도에서 고른 곳" → 동 이름 오면 "○○동 부근") · pageFacts. 저장 규칙: 지하철 = 이름만 · 버스 = `…,1`(예전과 같음, bus:true) · 장소/지도 = **`…,2` 지점**(엔진에 `pt:true`) · 지도 점 이름만 바꾸면 자리 유지 · 다른 글자로 저장하면 이름만.
- **엔진**: `CmCore.placeJson` 이 `pt:true` 를 보내면 `cbResolve` 가 좌표 그대로 쓰고, `cbCompose` 는 지점 근처 역을 찾아 경로를 짠다(버스와 같은 처리). ShellActivity: 후보는 기존 `suggestGet`(버스 · 카카오 장소), 동 이름은 `HcardsCore.dongUrl`. 저장하면 알람 다시 걸기 · gwSync · cmReload.
- **시험**: 새 `test/java/CpkJvmTest.java`(57) · `test/cpk_native.test.js`(build-shell CI 목록) · settings_engine(cpk 허용 · 뒤로 없음) · shell_native 컴파일 목록에 CpkCore.
- **실기기 확인 필요(YJ)**: 팝업에서 키보드가 올라올 때 지도 · 단추가 가려지지 않는지(ADJUST_RESIZE), 지도 누름 → 핀 이동 · 동 이름, 저장 뒤 브리핑 알림이 고른 지점 기준으로 오는지.

## s492 (2026-12-05) — 출퇴근 장소 팝업: 지도 끌기 · 확대/축소 후 누르기 + 팝업에서 길동무 패밀리 줄 빼기 (새 APK + 엔진 `route-v2-2026-12-05s492`)
- **YJ 요청**: 팝업에 '길동무 패밀리 연결' 줄은 필요 없다 · 지도를 확대 · 축소 · 이동해서 지정할 수 있게.
- **패밀리 줄**: `ScreenCore.settingsExtra`(KidsHub 가 주는 가족 줄)가 화면 id 'settings' 면 모두 끼워져, 하위 화면 · 팝업(cpk · wl · cmb …)에도 맨 위에 들어갔다 → 엔진 화면에 `info.page` 가 있으면(하위 화면) 끼우지 않는다. 설정 첫 화면은 그대로.
- **고르는 지도(tmap `pk:1`)**: 엔진 cpk 팝업 지도에 `pk:1`(높이 230, 안내 "지도를 끌거나 두 손가락으로 키워서 원하는 자리를 누르면 그 자리로 정해져요."). 앱(ScreenView): 본문 안의 pk 지도도 `liveMapAt` 이 잡아 mode 5(끌기 · 두 손가락 확대 · ± 단추) → 움직이지 않고 한 번 누르면 `tmPick` 이 '위도|경도|' 를 act(cpk.map)로 보낸다. 손가락 계산 위치는 화면 기준(headH + y − scrollY). 다시 그릴 때 새 핀이 지금 보이는 곳 안이면 가운데 · 배율을 그대로(누른 자리 그대로), 멀리 고른 곳(역 · 장소)이면 그 자리로 옮긴다. 살아 있는 지도(live · 가족 지도)와는 따로라 기존 동작은 그대로. 옛 앱은 pk 를 몰라 예전처럼 누르기만.
- **시험**: 새 `test/java/CpkScreenTest.java`(가족 줄: 첫 화면 +1 · 팝업 그대로 / pk 읽기) · cpk_native 에 s492 항목.

## s493 (2026-12-05) — 출퇴근 장소 팝업 지도: 끄는 동안에도 지도가 따라 보이게 (새 APK만, 엔진 변경 없음)
- **YJ**: 지도를 옮길 때 손가락을 놓아야 다른 위치의 지도가 나온다 → 옮기면서 같이 보이게.
- **원인**: 고정 지도 바탕은 VecSnap(MapLibre 스냅숏 한 장, 여백 1.4배)이라, 그림 밖으로 끌면 빈 바탕이고 새 그림은 손을 떼고 220ms 뒤에야 받았다.
- **고침**: `VecBack.covers(vw)` 추가. ① VecSnap: 받아 둔 그림이 지금 자리를 다 덮지 못하면 곧바로 새 그림을 받는다(받는 중이면 끝나자마자 이어서 — 끄는 동안 계속 따라온다), 그림 안에서 움직이면 예전처럼 멈춘 뒤. ② TileMapArt.draw(…, fill): 고르는 지도(pk)만 덮지 못한 동안 OSM 타일을 벡터 그림 아래 먼저 깐다(빈 자리 없이). 다른 고정 지도(맛집 · 장소 등록 · 큰 지도)는 fill=false 라 예전 그대로.
- **시험**: cpk_native s493 항목.

## s494 (2026-12-05) — 캐릭터 시계 위젯: 남은 시간 글 크게 · 한 줄 · 캐릭터와 겹치지 않게 (새 APK만)
- **YJ**: 위젯 글자가 너무 작다 → 2배쯤 · 한 줄로 · 캐릭터가 가리지 않게.
- **WidgetGeo**: 남은 시간 글 크기 = 위젯 폭(W−8)에 한 줄('출근까지 00시간00분')로 들어가는 가장 큰 크기, 최대 26dp(예전 13dp의 2배) · 가로형은 높이의 20%(9~24dp)까지. 세로형이라도 한 줄 크기가 12dp 아래로 내려가는 좁은 위젯(예: 70dp)만 예전처럼 두 줄. 글 폭은 WidgetCore 가 실제 글꼴(sans-serif-medium)로 잰 값(`setSubEm`), 글 폭이 달라지면(내 알림 이름) tickLeft 가 다시 그린다. 캐릭터 바닥과 글 사이를 2dp → 6dp(SUB_GAP 8, 발 · 그림자가 글에 닿지 않게).
- **참고**: 한 줄은 위젯 폭에 묶인다 — 폭 180dp(칸 2개쯤)면 약 18dp(예전의 1.4배), 폭 280dp 이상이면 26dp.
- **시험**: WidgetLeftJvmTest s494 항목(세로 넓으면 한 줄 26 · 폭 안 · 좁으면 두 줄 · 글 길어지면 다시 맞춤 · 바닥과 6dp · 가로형 한 줄 더 크게).

## s495 (2026-12-05) — 두덩 캐릭터: 팔이 두 쌍으로 보이던 것 고침 · 두덩 시트 전부 다시 뽑기 (새 APK, 엔진 변경 없음)
- **YJ**: "두덩이 팔이 따로 있는데 몸 양쪽에 팔이 또 붙어 있어. 두덩 캐릭터 전면 수정해 줘."
- **원인**: 3D 몸통 앞에 입히는 배 그림(`dudung_belly`)을 원본 2D 그림(src2d/dudung.webp)의 배 부분(5,100)-(115,196)에서 잘라 썼는데, 그 자리에 팔 · 분홍 손 · 삽 손잡이가 그려져 있었다. 3D 팔(양쪽 하나씩)과 겹쳐 배 위에 팔이 또 있는 모습이 됐다.
- **고침**: 새 `tools/chars3d/belly.py` — 팔 없는 깨끗한 배(밝은 타원 · 아래로 어두워짐 · 잔 털결, 배 밖은 투명이라 몸통 털색이 그대로). `prep_tex.py` 가 dudung_belly 를 이걸로 바꾼다. 3D 모양 · 크기 · 카메라는 그대로(옷 입히기 마스크 · 구운 옷 시트가 그대로 맞는다).
- **다시 뽑은 시트**(three r160 + swiftshader, 걷기 카메라 meta_fit view [2.739,0.825,−0.003]): `chars3d/dudung.webp`(걷기 16) · `dudung_intro.webp`(등장 14) · `dudung_pose.webp`(자세 6) · `dudung_act.webp`(동작 16) · `wear/dudung_nh.webp` · `wear/dudung_act_nh.webp`(패밀리 새 모자용 안전모 없음) · `ios-reference/chars3d` 두 장. 옛 시트와 알파 IoU 0.984~0.999(모양 그대로 · 배 그림만 바뀜). 같은 도구로 옛 그림을 다시 뽑아 보면 옛 시트와 IoU 0.986 · 색 차 4 — 렌더 환경이 같다는 확인. `dudung_sleep.webp` 는 머리만 나와 그대로.
- **도구**: `models.js` buildMole 에 `window.NOHELM`(안전모 숨김 + 얼굴 키 `dudung_head_nh`) — 키즈 tools/wardrobe/nh 의 export_nh.js · act5_nh.py 를 이 폴더에서 그대로 돌릴 수 있다. nh 얼굴 표정은 nh_head.png 의 안전모 자리만 표정 그림 위에 덮어 만든다(tex_all.js 에 `dudung_head_nh_<표정>`).
- **올리는 길**: 그림(바이너리)은 채팅 글로 못 옮겨, 미리보기 아티팩트(두덩 새 모습)가 시트를 들고 있다가 GitHub 올리기 창을 열어 postMessage 로 넘겨 올렸다(sha1 같음 확인).
- 키즈(패밀리) 앱은 빌드 때 이 저장소 assets 를 복사하므로 다음 키즈 빌드에 같이 들어간다.

## s496 (2026-12-05) — 두덩 오른팔(삽 든 팔)도 몸에 붙게 · 시트 · 패밀리 옷 다시 (새 APK, 엔진 변경 없음)
- **YJ**: "오른쪽 팔이 너무 몸과 떨어져 있게 보여. 왼쪽 팔처럼 오른쪽 팔도 수정해 줘."
- **models.js buildMole**: 삽 든 팔(s=−1)의 어깨를 (0.18, 0.24, −0.52) → (0.24, 0.24, −0.34)(몸 안쪽 · 앞으로)로 옮기고 rotation.x −0.35 로 손이 몸에 닿게 접었다. 왼팔(s=+1)은 그대로. 몇 가지 자리를 그려 보고 손이 몸 옆에 붙는 것으로 골랐다.
- **다시 뽑은 시트**: chars3d 걷기 · 등장 · 자세 · 동작, wear/dudung_nh · dudung_act_nh, ios-reference 두 장(s495 와 같은 카메라). 걷기 시트 맨 아래 줄이 삽 때문에 1px 내려갔을 뿐 발 자리는 같다.
- **패밀리 옷(구운 옷 20벌)**: 손이 몸통 앞으로 들어와 예전 구운 옷이 손을 덮게 되므로 다시 구웠다 — 키즈 tools/wardrobe 의 mask/mkall.py(새 모델로 부위 마스크) → bake.py 5(두르는 옷 17) · bake_acc.py 5(장신구 3) → `wear/dudung_g0..19.webp` 와 WTS[5](조각 자리 표)를 바꿨다. WTS[5] 만 갈아 끼웠고 다른 친구 · BACC · 모자 표는 그대로. 같은 도구로 옛 모델을 다시 구워 보면 옛 조각과 자리 ±1px · 내용 같음(도구 확인). FriendWardrobe.java(이 저장소)와 키즈 Wardrobe.java 의 WTS[5] 를 같은 글로 바꿨다(둘이 원래 같았음 확인).
- **안 바꾼 것**: MET · FITS(몸 윤곽 지표, 모자 · 소지품 자리)는 예전 값 — 삽 든 손이 몸 밖으로 덜 나와 몸 폭이 몇 px 줄었을 뿐이라 모자(머리 기준) · 둥실 소지품 자리에는 거의 영향 없음.

## s497 (2026-12-05) — 배터리: 안 쓸 때는 폰을 깨우지 않는다 (새 APK만, 엔진 변경 없음)
- **YJ**: "앱을 설치하고 며칠 있으면 배터리를 많이 사용하고 있다고 경고가 떠. 최적화해 줘. 사용 안 할 때는 앱 기능 실행 안 되고 특정 설정 시간에 깨어나면 될 것 같은데."
- **원인(가장 큼)**: 캐릭터 시계 위젯이 있으면 3분마다 `setExactAndAllowWhileIdle(RTC_WAKEUP)` 알람으로 절전 중인 폰을 깨웠다(하루 480번). 알람마다 프로세스를 되살리고 위젯 그림 전체를 다시 그려 런처로 보냈다 — 안드로이드의 '배터리 많이 사용(잦은 깨우기)' 경고 조건.
- **고침 — WidgetCore.scheduleNext**: 폰을 깨우는 알람은 사용자가 정한 출퇴근 장면 시각(시작 · 끝)뿐. 프로세스를 되살리는 건 '깨우지 않는' 30분 알람(`AlarmManager.RTC` · 정확하지 않음, REVIVE_MS) — 폰이 이미 깨어 있을 때만 온다. 그 알람이 왔는데 화면이 꺼져 있으면(GdmWidgetReceiver) 그리지 않고 수신기만 달고 끝(`WidgetCore.revive`).
- **위젯 그림 박자**: 깨어난 뒤 첫 1분(HELLO_MS)만 10장/초, 그 뒤 돌아다니는 동안은 0.16초(SLOW_FRAME_MS, 약 6장/초). 움직이는 속도는 같다(0.1초씩 나눠 걷는다). 잠든 뒤 숨 쉬는 모습도 이제 제 속도.
- **앱이 앞에 있으면 위젯을 그리지 않는다**: ShellActivity.onStart → `WidgetCore.setAppFront(true)`(돌던 그림은 쉬는 자세로 멈춤), onStop → onAppLeft 가 다시 깨운다.
- **앱이 뒤로 가면 멈추는 박자**: 홈의 5초 박자(새 대화 받기 · 승무원 갱신 — 뒤에서도 5초마다 네트워크를 썼다)와 소통방 20초 박자. onResume 이 다시 건다.
- **그대로 둔 것(이미 안 쓸 때 멈춤)**: 출퇴근 브리핑 알람(설정 시각에만) · 탑승 안내 서비스(도착/시간 초과로 스스로 끝) · 출근 준비(PrepService, 알림 단추로만 · 최대 시간) · 위치 추적(onPause 에서 끔) · 패밀리 초인종(WebSocket, pause 에서 닫음) · 위젯 updatePeriodMillis 0.
- **시험**: widget_native +1(12 통과) · shell_native 143 통과 · boundary_native 43 · commute_alarm 33.
- **기기 확인 필요**: 며칠 써 보고 경고가 다시 뜨는지. 앱이 오래 꺼져 있다가 화면을 켜면 동물들이 바로 안 나올 수 있다(폰이 다른 일로 깨어 30분 알람이 오면 다시 붙는다 · 앱을 한 번 열면 바로).
- **2차(YJ: "위젯을 안 했는데도 경고가 왔었어")**: 위젯이 없을 때도 돌던 것 · 끝나지 않을 수 있던 것을 막았다.
  - WidgetCore: 위젯이 하나도 없으면 화면 켜짐 · 1분(TIME_TICK) 수신기를 달지 않고(ensureReceiver), wake · evalScene 도 바로 끝(장면 목록 /commute-alarm 을 받지 않는다). 예전엔 앱을 나갈 때마다 수신기를 달아 화면이 켜져 있는 동안 1분마다 프로세스가 깨어났고, 화면을 켤 때마다 위젯용 장면 목록을 받으려 했다.
  - 탑승 안내(RideService · GPS 1초) 최대 시간: RideCore 에 시작 시각 t0(처음 저장 때 정함 · 저장본에 "t0") · `limitMs()` = 도착 예정 + 10분과 시작 + 6시간(MAX_RIDE_MS) 중 이른 것, 도착 예정을 모르면 시작 + 3시간(NO_DL_MS). 걸음마다 맨 앞에서 검사 — 예전엔 엔진 걸음이 성공할 때만 도착 예정 시각을 봐서, 답을 못 받거나 도착 예정이 없으면 GPS 서비스가 끝나지 않을 수 있었다(START_STICKY 로 되살아남 · 앱도 저장본으로 다시 켬). 최대 시간이 지난 저장본은 restore 가 null.
  - 시험: ShellJvmTest +1(limitMs · t0 저장/복원).
  - 아직 원인을 못 짚었다면: 폰 설정 → 배터리 → 길동무의 포그라운드/백그라운드 사용 시간 화면을 보면 어느 쪽인지 갈린다.
- **3차(검토에서 고친 것)**:
  - 남은 시간 글(s485)이 낡아 보일 수 있었다 — 예전엔 3분 알람이 화면이 꺼져 있어도 글을 새로 그렸는데, 그걸 없애고 프로세스가 죽으면 화면을 켜도 옛 남은 시간이 남는다. 남은 시간 글을 켰으면 깨우지 않는 알람을 30분이 아니라 '다음 분'에 건다(폰이 자는 동안은 오지 않고, 화면을 켜 폰이 깨어나면 밀린 알람이 바로 와서 글을 새로 그린다).
  - 깨우지 않는 알람이 왔을 때 프로세스가 이미 살아 있으면(rcvOn — 화면 켜짐 수신기가 맡는다) 그리지 않고 다음 알람만 건다 — 화면이 켜져 다른 앱을 쓰는 동안 1분/30분마다 위젯을 통째로 다시 그리고 동물을 깨우던 것을 막았다.
  - 잠든 뒤 숨 쉬는 0.2초 박자는 예전처럼 한 번에 0.1초만 진행(보이는 속도 그대로) — 0.1초씩 나눠 걷기는 느린 박자(0.16초)일 때만(lastGap).
  - 자러 가다 다시 깨우거나 출퇴근 장면으로 다시 깨면 wokeAt 을 새로 — 다시 깬 뒤 1분도 10장/초.

## 2026-12-06 s498 — 3정거장 이내 경로는 '전 정거장'에서만 하차 안내 · 하차 추천 없음 · 급행 표시
- **YJ 요청**: ① 급행은 급행이라고 표시 ② 3정거장 이내 경로는 전 정거장에서 하차 애니메이션·알람 ③ 경로 탐색 직후(탑승하자마자) 울려서 이상하다 ④ 하차 추천 알람도 3정거장 이내 경로면 내지 않기. (스크린샷: 주안→동암→부평, 탑승 기록 직후 "부평까지 2정거장 남았어요" 글 + 무지개 테두리 + 추천 카드)
- **원인**: 하차 안내 단계(`rsAlerts` · `rsOvlLevel` · 오버레이 글)가 '남은 정거장 2 · 1' 만 보고 탑승역에서도 켜졌다(2정거장짜리는 탑승하자마자 2 → 테두리·글, 추천은 남은 7분 이내라 바로).
- **엔진 `engine/ride-standby.js`** (+ 폰 안 사본 `RideStandbyJ.java` 같은 규칙): 짧은 경로 = 교통 노드 수 - 1 ≤ 3(`rsShortRoute`). 이때 ⓐ '2정거장 전' 단계(알림·테두리·글)를 건너뛰고 ⓑ '1정거장 전'은 구간 시작(탑승역)에서는 내지 않으며(`rsStageOk`) ⓒ 하차 추천(카드 `rsRows` · 알림 `rsReco`)을 내지 않는다. 긴 경로는 예전 그대로. 도착 알림은 그대로.
- **급행 표시**: `engine/result.js` `resSvc` — 구간에 `svc:'express'`(시각표 계획 `ttx` 열차가 전부 급행이거나, 계획 없이 급행 대기 `xpWaitSec`가 잡힌 갈아타기 없는 구간). 쓰는 곳: 홈 안내문 `home-brief`("1호선 급행 탑승 후"), 경로 타임라인 칸 `rhead`("1호선 급행"), 세부경로 줄 `result`("1호선 급행"), 홈 카드 구간 `hcards`(svc 전달). 일반·섞인 구간·버스는 그대로. ※ 앱 쪽 승차 시트·오버레이 칸의 노선 글은 앱이 자기 경로에서 만들어 이번엔 안 건드렸다.
- **시험**: 새 `s498_short_route`(6) · `s498_express`(4) · `ride_local`(자바↔JS 같은 답 +1건) · 기존 `ride_alert`·`ride_standby`·`s471_alert_fuzz`·`result_engine`·`cpk_native` 는 새 규칙에 맞게 조정(짧은 고정 경로를 늘림 · 오라클에 규칙 반영 · 버전 정규식 완화).
- **배포**: 엔진 `route-v2-2026-12-06s498`(워커 `engine/route-v2-worker.ascii.js`)을 운영 route-v2 에 반영해야 서버 쪽(탑승 전 시트·홈 문구·타임라인)에 급행이 나온다. 앱은 `native-shell` 푸시 → CI APK(폰 안 엔진 `RideStandbyJ` 가 탑승 중 알림·추천을 판단하므로 새 APK 필요). 실기기 미확인.

## 2026-12-06 s499 — 실제 가상 시뮬로 찾은 것 3가지: 급행 표시 누락 · 1정거장 구간 하차 준비 알림 · GPS 근거 없는 도착 문구
- **YJ 요청**: "실제 가상 시뮬레이션 테스트해서 버그 및 보완점 찾아봐" → "1,2,3 다 진행해줘".
- **새 시뮬 `test/sim/real_sim.js`** (68건 · 수 분, CI 밖): `multimodal_sim` 의 세계(걸어서 역 → 승강장 대기 → 탑승 → 지하는 역 200m 안에서만 GPS → 하차 · 가짜 서울 실시간)를 빌려 1~5정거장 · 실시간/시각표 노선 · 버스 · 환승 × 정상/4분 지연/1분 빠름/탑승 뒤 터널/승강장부터 GPS 끊김/18분 일찍 대기로 돌리고, 알림 · 테두리 단계 · 오버레이 글 · 추천을 진짜 열차 위치와 맞춰 판정. `--rec` 녹화 35,278걸음은 자바 쌍둥이와 전부 같음. s497 엔진에 돌리면 YJ 스크린샷 버그(승강장 대기 중 "R2까지 2정거장 남았어요" · 추천)가 그대로 재현된다.
- **① 급행 표시 누락(s498 버그)**: s498 `resSvc` 는 9호선(시각표 계획 `ttx`) 외에는 `xpWaitSec>0` 일 때만 급행으로 봤는데, 워커 경로 만들기는 급행 대기가 기본 대기보다 길 때만 `xpWait` 를 남긴다 → 실제 급행 구간 대부분이 빈 값. 워커 경로 → 구간(subPath)에 `express: 1`(급행 간선만 · 갈아타기 `swaps` 없음)을 싣고 `resSvc` 가 읽는다(`ttx` 가 있으면 그것이 먼저).
- **② 1정거장 구간(3정거장 이내 경로)**: s498 로 탑승역에서 '1정거장 전'을 막자 1정거장 경로는 '곧 하차'가 없어지고 도착 알림만 열차가 선 뒤 30~40초(문 닫힐 즈음)에 울렸다. 이제 구간 시작(탑승역)이라도 **마커가 그 역을 떠나 움직이기 시작하면**(`rsDeparted`: pos.from 이 그 노드보다 앞이거나, 그 노드에서 다음 노드로 ratio>0) '곧 하차'(환승이면 '환승 준비')를 한 번. 시뮬: 출발 뒤 약 1분 · 도착 1분 반~2분 전. 1+1 환승 경로도 환승 준비 · 곧 하차가 생김. `rsAlerts` 에 7번째 인자 `pos`(없으면 예전처럼 막음 — 앞 화면 `ride-alert` 는 그대로), `rsOvlLevel` · 오버레이 글도 같은 규칙.
- **③ GPS 근거 없는 도착(원래 있던 문제)**: 시각표만 있는 노선(인천1호선 등)에서 승강장부터 GPS 가 끝까지 안 잡히고 열차가 늦으면 늦은 만큼 일찍 울린다(5정거장 최대 2분 10초). 시각을 늦추면 정시 열차에서 내릴 역을 지나치므로 시각은 그대로 두고, `rsBlind`(목적지 구간 승차역 도착 예정 뒤로 위치 fix 가 없고 · 승차역 다음 역부터 gps/realtime/realboard 통과도 없음 — 승차역 통과는 시각표로도 'gps' 로 적혀 근거에서 뺀다)면 도착 알림을 **'곧 목적지 도착' · "○○ 도착 시간이에요 — 위치 신호가 없어 시각표로 알려 드려요. 내릴 준비하세요"**, 오버레이 글을 "○○ 도착 즈음이에요 — 내릴 준비하세요"로. 종류(type 'arrive') · 시각 · 도착 처리(arrivedAt · 5분 뒤 종료)는 그대로. 시뮬에서 이 문구는 GPS 가 없던 11건에서만 나옴.
- **자바** `RideStandbyJ`: `departed` · `stageOk(…, pos)` · `blind` · `alerts(…, pos)`(옛 서명은 null 로 넘김) · `ovlLevel(…, pos)` · 오버레이 글 · 도착 문구 — 엔진과 같은 규칙.
- **시험**: 새 `s499_sim_fix`(12) · `ride_local` s499(1정거장/2정거장 × GPS 있음/없음, 자바↔JS 같은 답) · `s498_short_route` 의 도착 기대값을 '곧 목적지 도착'으로(그 시험은 GPS 좌표 없이 시각표로만 따라간다). 옛 `standby_sim`(84건) · `multimodal_sim` 결과는 s498 과 글자까지 같음(긴 경로 영향 없음).
- **배포**: 엔진 `route-v2-2026-12-06s499`(워커에 `express` 구간 표시 + 엔진 사본) — 운영 route-v2 반영 필요. 탑승 중 알림은 폰 안 `RideStandbyJ` 라 새 APK 필요. 실기기 미확인.
- **배포 완료(2026-12-06 16:28 KST)**: 운영 route-v2 = `route-v2-2026-12-06s499`(s498 포함 · 배포 a03e7932 · 버전 aa1d02ac · 100% · 바인딩 10개 그대로 · 운영 코드 sha1 `ef33bf32…` = 저장소). 직전 운영은 s492(434f452d) — 되돌리려면 대시보드 → route-v2 → 배포 → 434f452d 로 롤백. 운영 확인: 동인천→부평 1호선 급행 구간에 `express:1` 이 실려 온다.
- **새 배포 방법 `.github/workflows/deploy-route-v2.yml`(손으로 실행)**: 대시보드 편집기에 4MB 파일을 붙여넣으면 편집기가 멈추고(이번에 멈춤 — 배포는 안 눌러 운영 무변화), 대시보드 내부 API(`/api/v4/...`)를 페이지에서 부르면 보안 확인(캡차) 403 이 난다. → 저장소 시크릿 `CF_API_TOKEN`/`CF_ACCOUNT_ID` 로 `PUT …/workers/scripts/route-v2/content`(코드만 교체 · 바인딩/설정 유지). 배포 전 지킴(route-v2 표식 · ASCII · LF · `node --check` · 노드 `/health` 버전) · 배포 뒤 확인(운영 `/health` 버전 · 운영 코드 sha1 = 저장소 · 바인딩 목록 같음). **다음부터 엔진 배포 = 엔진 커밋 → Actions 'Deploy route-v2 (engine)' → Run workflow(native-shell)**. 첫 실행 #1 19초 성공.

## 2026-12-07 s500 — 고른 버스(991) 표시 · 앞 열차(06:08)를 탄 경우 · 환승역 대기 장면 · 출퇴근 환승역(+)
- **YJ 요청(실기기 출근길)**: ① "991타기 눌렀는데 결과 카드 · 브리핑은 77번" ② "버스가 빨리 도착해 06:08 열차를 탔는데 계속 아라역 대기" ③ "아라역 도착하면 대기는 역에서 해야지 계속 버스 라인" ④ "06:16 아라 출발 열차는 없어 · 경인교대인데 박촌이라고 나와" ⑤ "출퇴근 경로설정 시 중간에 + 버튼으로 어느 역에서 환승할지(아라역으로 가고 싶은데 계양역을 추천)".
- **① 버스 번호**: 탑승 상태(eta.nodes)는 고른 번호로 바뀌어 있었지만 결과 카드 · 세부경로 · AI 브리핑은 경로 응답의 lane[0].busNo(77)를 그대로 썼다. `RideCore.rideJson` 이 `bus:["991",…]`(버스 구간 차례 · 노드 lineName 옮겨 담기) 를 싣고, 엔진 `result.js resRideBus` 가 그 구간의 lane · altBus 에 있는 번호면 사본 경로의 버스 번호(+ altEnd 하차 정류장 이름)를 바꾼다. `resultScreen` · `hcards.hcRoute` 가 쓴다.
- **② 지하 승강장에서 앞 열차**: s472 규칙이 계획(06:18)보다 이른 시각표 답(06:08)을 '걷다가 놓치는 차'로 버리고, 지하라 '연달아 빠른 이동' 증거도 없어 계획+4분까지 대기였다. `rsBlApplyX` 가 버린 답을 `bl.x.early` 로 남기고, `rsXGo` 에 '역에 있던 사람의 위치가 다시 한 점 잡혔는데 승차역에서 1km 넘게 떨어진 이 구간 앞 역 300m 안 · 걷는 속도로 못 갈 거리' 증거를 더했다(탄 시각 = early 열차, 없으면 역에서 마지막으로 본 시각 · 그 역도 통과로 적어 '혼자 큰 어긋남' 규칙에 안 걸리게).
- **④ 지하철 구간 앞 열차 재동기(`rsSubResync`)**: 지하철 구간은 영점 창(표시 앞 5분 ~ 뒤 7분) 밖이면 위치를 못 썼다. 타고 가는 중 신선한 좌표 두 점(5~90초 간격 · 정확도 100m)이 이 구간 앞 역 200m 안이고 그 역 표시 시각이 4분 반 넘게 남았으면: 구간 안 승차 뒤 통과를 지우고, 승차 통과 = 지금 − 계획 소요(early 열차와 2분 반 안이면 그 열차), 그 역 = 지금. 지난 목표 알림은 울린 것으로.
- **③ 장면**: `RideCore.sceneJson` 이 `xw`(state.xw.i) 를 싣고 `scene.js sceneDecide` 가 xw 면 다음 탈 구간(역 승강장 · inside)을 기다리는 장면. `hcards` 가 넘긴다(워커 장면 사본은 그 줄만 고쳤다 — 옛 사본이라 통째 교체 불가).
- **⑤ 환승역**: 워커 `dijkstraRaw` 의 상태 칸(mustSubway 가 쓰던 0/1)을 `G.__via`(지하철역 노드 묶음)를 지났나로 써서 지난 상태로만 도착(못 찾으면 `viaMiss` 로 평소 경로). `handleRouteV2` 가 `via=<역이름>` 를 받아 `_search`(동기) 안에서만 켜고, `viaEnforce` · `buildAppResponse(o.via)` 가 최단 · 최소환승 자리를 거치는 경로로, 응답 `via:{nm,ok}` → 결과 카드 한 줄('아라역에서 갈아타는 경로예요' / 못 찾음). 출퇴근: `CmCore.PK` 에 `via` · `eVia`(cm_via · cm_evia, 이름만), 설정(새 앱 `cmv:1`)에 출발 · 도착 아래 '+ 환승할 역 정하기' → cpk 팝업 지하철역 전용(`settingsPageCpkVia`). `commute-brief` 가 via(출근) · eVia(퇴근 — 비었고 퇴근 장소도 안 정했으면 출근 것) 로 `route.via` · 제목 'A→아라→B' · eta 탐색에 via. [출근하기] = `GwCore.Route.via` → `HomeCore.setVia`(그때의 출발 · 도착 칸일 때만 질의에 `&via=`).
- **자바** `RideStandbyJ`: `xGo`(먼 한 점) · `blApplyX`(early) · `subResync` — 엔진과 같은 규칙(`ride_local` s500: 걸음마다 같은 답).
- **④ 보탬 — 06:16 출발로 적힌 이유**: `rsXGo` 가 '역에 있었다(rsAtBoard)'면 `xGo.ts = now` 를 적었는데, rsAtBoard 는 궤적(10분)에 남은 역 부근 좌표를 보고 참이라 지하로 들어간 뒤에도 매 걸음 ts 가 지금으로 밀렸다 → 열차가 지상에 나와 자동 탑승이 걸릴 때 탄 시각이 늦게(06:16) 적혔다. 이제 그 역 부근 마지막 좌표의 시각(`rsNearTs` · 자바 `nearTs`)을 적고, '빠르게 벗어남' 증거로 확정할 때도 보류해 둔 이른 시각표 열차(`bl.x.early`)가 역에 있던 때 ~ 벗어난 때 사이면 그 열차 시각으로 적는다.
- **시험**: `ride_standby` +2 · `ride_local` s500 · `result_engine` +7 · `scene_engine` +1 · `settings_engine` +6 · `commute_brief` +1 · `ShellJvmTest` +7 · 새 `test/via_station.test.mjs`(CI 밖, 실제 지하철 그래프) · `shell_native` 버전 정규식 s5xx 허용. CI 목록 59개 모두 통과.
- **버전**: `route-v2-2026-12-07s500`. 엔진은 deploy-route-v2 워크플로로, 탑승 중 규칙(②④)은 폰 안 자바라 새 APK 필요.

## 2026-12-07 s501 — 시작 화면 직접 광고(미리 넣어 둠 · 지금은 꺼져 있음)
YJ: "업데이트 없이 앱 켤 때 광고 나오게 — 지금은 없지만 미래를 위해 직접광고 방식 기능을 미리 넣어두자" (블라인드 시작 화면의 카카오 선물하기 배너 같은 모양)
- **켜고 끄기 · 바꾸기 = 서버만**: Cloudflare KV `ROWS_KV` 의 열쇠 `app-ad` 하나. 열쇠가 없거나 `ads: []` 면 광고 없음(지금 상태). 엔진 배포 · 앱 업데이트 필요 없음(엔진 KV 캐시 5분 + 응답 캐시 5분 + 앱은 20분에 한 번 받음 → 바꾼 뒤 길면 30분쯤, 그리고 '다음에 켤 때'부터).
- 설정 예: `{"ads":[{"id":"kakao-2612","img":"https://…/a.jpg","link":"https://…","from":"2026-12-10","to":"2026-12-31","cap":3,"bg":"#FFE100","w":1}]}`
  - `to` 필수(잊고 계속 나가지 않게) · 날짜는 한국 기준(to 는 그날 24:00까지) · `cap` 하루 최대 횟수(0=무제한, 기본 3) · `w` 여러 장일 때 비중 · `bg` 그림 둘레색 · `link` 없으면 눌러도 닫히기만 · 광고별 `off:true` · 맨 위 `off:true` 면 전체 끔.
  - 그림: https · 그림 종류 · 1.5MB 이하. **권장 1080×480**(화면 아래 20% 칸, 비율이 달라도 칸 안에 맞춰 넣고 남는 곳은 bg 색).
- 엔진 `engine/app-ad.js`(adPlan: 끝난 · 틀린 칸 거르기 · https 만 · 최대 5장) → Worker `GET /app-ad?app=gdm`(handleAppAd, KV 읽기만) · ENGINE_VERSION s501.
- 앱: `AdCore`(순수 자바: 읽기 · 기간 · 받아 둔 그림만 · 하루 횟수 · 비중 돌림) · `SplashAd`(켤 때 고르기 — 통신 없음 / 켜고 5초 뒤 목록 · 그림 내려받기 · 안 쓰는 그림 지우기 / 링크 열기 https 만) · `OpenView`(광고 칸: 아래 20% + 내비 막대 위, 왼쪽 위 '광고' 표시, 칸을 누르면 닫고 링크 · 그 밖은 예전처럼 닫기만) · `OpenHost.show(a, ad)`(옛 `show(a)` = 광고 없음 → 길동무 패밀리는 그대로).
- 광고가 안 나오는 때: 받아 둔 그림이 없을 때(처음 켠 뒤 한 번 받아야 다음부터) · 탑승 안내 중 · 가족 화면으로 켤 때 · 화면 회전 · 하루 횟수 다 찼을 때.
- 보내는 정보는 앱 이름(gdm)뿐 — 개인정보 처리방침 변경 없음. 광고 네트워크(AdMob) SDK 는 넣지 않았다.
- 시험: `test/app_ad.test.mjs`(엔진 + Worker 연결부) · `test/app_ad_native.test.js`(AdJvmTest + 연결 점검) · open_native 정규식(HF) 갱신. iOS 는 아직(요청 시 같은 구조로).
- **s501 보안 점검(같은 날)**: ① 압축 폭탄 — 1.5MB 안쪽이라도 화소가 엄청난 그림은 풀 때 메모리가 터진다 → 받을 때 머리만 읽어 크기 · 비율 검사(`AdCore.sampleFor`: 한 변 8192 · 2400만 화소 넘음, 세로>가로×2, 가로>세로×8 이면 버림) 통과해야 파일로 남기고, 그릴 때도 가로 1440 · 220만 화소 안쪽으로 줄여 읽는다. ② 목록 받기는 한 번에 하나(`BUSY`) — 연달아 켜도 같은 .part 에 둘이 쓰지 않게.
  - 이미 괜찮던 것: https 만(앱 전체 평문 통신 금지) · 그림 종류/1.5MB/반쯤 받은 파일 안 씀 · 파일 이름은 id 글자 제한(경로 벗어남 없음) · 링크는 https 만(intent:/market: 막음) · 서버는 KV 읽기만, 입력은 비교에만 씀 · 보내는 정보 없음 · 모든 단계 실패해도 광고 없이 앱은 그대로.
  - 남은 위험(운영 판단): 광고 그림을 광고주 서버에 두면 그 서버가 사용자 IP 를 본다 → 그림은 우리 저장소(R2 등)에 올려 쓰기 권장. KV 'app-ad' 를 바꿀 수 있는 사람이 곧 광고를 바꾸는 사람 → Cloudflare 계정 2단계 인증 · 배포 토큰은 Workers 배포 권한만. 오프닝은 아무 데나 누르면 닫히는데 광고 칸을 누르면 링크가 열림 → 닫으려다 잘못 누르는 클릭이 생길 수 있음(플레이 '실수 클릭 유도' 정책) — 광고를 실제로 켜기 전에 [자세히] 단추로만 열지 정할 것.

## 2026-12-07 s502 — 앱 전체 보안 점검
YJ: "앱 전체적인 보안도 점검해줘"
- **고침 ① 밖에서 여는 인텐트 위조**: ShellActivity 는 아이콘 · QR 딥링크 때문에 exported 라서 폰의 다른 앱이 extras 를 넣어 열 수 있었다 → 가짜 가족 SOS/호출 팝업(`kids_pop`) · 가짜 출퇴근 브리핑 글(`CommuteAlarm` extras) · 출퇴근 준비(위치 서비스) 켜기 · 출근/퇴근 길찾기 시키기가 가능했다. `LaunchKey`(설치마다 무작위 48자, 백업 안 됨)를 우리 알림 · 위젯 · 서비스 인텐트 10곳 + 위젯 런처 인텐트 2곳에 달고, `onCreate`/`onNewIntent` 맨 앞 `LaunchKey.guard` 가 열쇠 없는 인텐트의 extras 를 통째로 버린다(아이콘 열기 · 딥링크 주소는 그대로). 새로 앱을 여는 인텐트를 만들면 반드시 `LaunchKey.tag(c, new Intent(c, ShellActivity.class))` — 시험 `security_native` 가 빠진 곳을 잡는다. 업데이트 전에 떠 있던 알림 1회분은 extras 가 버려질 수 있다(앱만 열림).
- **고침 ② QR 딥링크 자동 연결**: `gildongmu-kids://pair?k=` 링크를 누르기만 해도 바로 연결 요청을 보냈다 → 확인창([연결]/[취소]) 뒤에만 `joinFromUri`. 앱 안 QR 찍기는 그대로.
- **이미 괜찮던 것**: 밖으로 열린 구성요소는 ShellActivity 하나 · allowBackup=false · 평문 통신 금지 · 웹뷰 없음 · 공유 제공자 닫힘 · 난독화(minify) · 구독은 서버가 구글에 직접 확인 · 공공 API 키는 모두 서버 시크릿(저장소 · 이력에 키 없음, 얕은 사본 228커밋 검사) · 서버 4곳 요청 한도(guard) · 카카오/서울 중계는 허용 경로만 · 관리 경로는 ADMIN_TOKEN 없으면 닫힘 · 게시글은 IP 해시만 저장, 링크/전화번호 · 욕설 걸름, 본인 삭제는 기기 비밀키.
- **남은 것(배포/설정 필요 — YJ 판단)**: (a) 게시판 워커 `/comment` 는 글(`/post`)과 달리 링크 · 전화번호 걸름과 IP별 시간당 한도가 없다(방어 한도 0.5회/초만) → 댓글 광고 도배 가능. 고치면 board-writer 재배포 필요라 소스는 손대지 않았다(src = 배포본 원칙). (b) 관리 토큰을 `?token=` 주소로 받는다 → 로그(관측 10%)에 남을 수 있음 — 헤더(X-Admin-Token)만 받게 바꾸기 권장. (c) 저장소가 공개라 `google-services.json` 의 Firebase 키가 보인다(원래 앱에 들어가는 값) → Google Cloud 에서 Android 앱(패키지+SHA-1) 제한 걸기. (d) GitHub 비밀 검사 · 푸시 보호 켜기, Cloudflare · GitHub 계정 2단계 인증. (e) 오류 응답에 서버 오류 글(e.message)을 그대로 보냄 — 낮음.
- **s502 보완(같은 날, YJ "너가 보안이 완벽하게 남은것 보완해줘")**:
  - (a) 게시판 워커 고침 + **운영 배포 완료**: `/comment` 링크 · 전화번호 걸름 + IP별 시간당 20개(`COMMENT_PER_IP_HR`) · `/lroom` · `/react` 도 링크 · 전화번호 걸름 · 관리 토큰은 머리글 `X-Admin-Token`(옛 `?token=` 호환) + 시간 일정 비교 · 500 응답은 `server-error` 만(내용은 로그). 시험 `test/board_security.test.js`(21건, CI 행렬).
  - **새 배포 워크플로 `Deploy board-writer (게시판)`**(deploy-board-writer.yml): route-v2 처럼 코드만 교체(바인딩 ADMIN_TOKEN · DB · GEMINI_KEY 그대로). 배포 전에 운영 코드가 저장소의 어느 guarded 버전과 같은지 확인하고, 다르면 차이(앞 200줄)를 찍고 운영본을 아티팩트로 남긴 뒤 멈춘다. 차이를 보고 괜찮으면 입력 `allow_live` 에 그 운영본 sha1 을 넣어 다시 돌린다. 운영 확인: sha1 = 저장소 · 바인딩 그대로 · /status 200 · /reports 토큰 없이 401. 도구 `tools/cf/live-code.js`.
  - 첫 실행에서 운영본(sha1 c241370068cf, 247,243B)이 저장소와 달랐다 — 차이는 2026-11-05 `/gx` 이용 지표 블록(31줄)이 운영에 안 올라가 있던 것 + 끝줄 sourceMappingURL 뿐 → 확인 후 allow_live 로 배포. 그래서 **/gx 이용 지표도 이번에 함께 켜졌다**(HANDOFF 2026-11-05 '재배포 필요' 해소).
  - 운영 확인: 링크 댓글 → 400 "링크·전화번호는 올릴 수 없어요" · /reports 401.
  - (b) GitHub 비밀 보호(Secret Protection) · 푸시 보호: **이미 켜져 있었음**. Cloudflare 2단계 인증(모바일 앱): **켜져 있음**. GitHub 계정 2단계 인증: **꺼져 있음 → YJ 가 직접 켜야 함**(github.com/settings/security).
  - (c) Firebase 키: Google Cloud 에서 'Android key(Firebase 자동 생성)'가 이미 Firebase API 25개로만 쓰이게 제한돼 있다. 앱(패키지+SHA-1) 제한은 머리글로 흉내 낼 수 있어 실익이 적고, 틀리면 가족 푸시가 끊기므로 걸지 않았다.

## 2026-12-07 s503 — 하차 추천 맛집 · 카페는 도착지 1km 안에서만
YJ: "맛집추천이 너무 멀어 반경 1km로 제한해줘" (귤현 하차 추천 [맛집 보기]가 9km 떨어진 '한촌설렁탕김포'를 열었다)
- 원인: `rtxPickPlace` 의 s351 '반경 안에 없으면 받아 온 목록 중 가장 가까운 곳' 이 거리 제한이 없었고(서버를 3km 로 다시 받기도 함), 거리(d)를 모르는 가게는 반경 검사를 그냥 통과했다.
- 고침(엔진만 · 앱 업데이트 필요 없음): `RTX_MAX_M = 1000` — `rtxSpotsFor` · `rtxPickPlace` 는 거리를 아는 1km 안 가게만 고른다(카페 기본 500m, 없으면 1km 까지). 1km 안에 없으면 가게 없이 '<메뉴> 맛집' / '카페' 를 도착지 좌표 근처로 찾는 줄(s350)이 나간다. 맛집 서버를 3km 로 다시 받던 것도 뺐다. 시험 reco_text(+1, s351 기대값 수정). ENGINE_VERSION s503.

## 2026-12-07 s504 — 지나간 버스의 카운트다운이 탭을 갔다 오면 처음으로 돌아가던 것
YJ: "이미 버스가 갔는데 다른 탭을 갔다 오면 시간이 다시 초기화돼서 안 온 것처럼 보여" (아라역5번출구 75번 '2분 05초 2번째전')
- 원인: 공공 API 는 지나간 차를 한동안 같은 정거장 수 · 비슷한 초로 계속 준다. 탭에 머물 땐 값이 똑같으면 흐르던 시작점을 이어 갔지만(s461), 탭을 갔다 오며 새로 받은 값이 몇 초라도 다르면(다른 출처 · 다른 스냅샷 · 캐시 화면) '새 값'으로 보고 처음부터 다시 셌다.
- 고침(앱): `ScreenCore.cdHold(run, nw, samePh)` — 흐르던 카운트다운이 이미 다 됐거나 60초 안이고(run ≤ 60), 몇 번째전이 그대로인데 새 값이 더 길면(5분 안) 되돌려 세지 않는다 → 그 뒤는 유통기한이 지나 '확인 중' → 곧 다시 받기. 정거장 수가 바뀌면(차가 움직였다 · 다음 차) · 아직 한참 남은 차의 늘어난 값(정체)은 그대로 받아들인다. `ScreenView.markCountdowns` 가 부른다. 시험 ScreenJvmTest(+7). APK 업데이트 필요.

## 2026-12-07 s505 — 다른 탭을 다녀오면 받아 둔 버스 도착정보로 시간만 줄인다(5분 유지)
YJ: "앱에서 한번 훑어서 있는 데이터는 그대로 쓰고 다른 탭을 다녀와도 시간만 줄어들어도 돼. 약 5분 유지 후 다시 불러와도 되고"
- 전(s461): 아래 탭을 다녀오면 받은 지 15초만 지나도 곧바로 다시 받았고(값이 조금 다르면 숫자가 처음으로 돌아감), 버스/지하철을 바꾸면 버스 글(busRes)을 통째로 비워 정류장 · 도착정보를 처음부터 다시 받았다.
- 이제: 다른 탭(아래 탭 · 버스/지하철)을 다녀오면 받은 지 5분(`BUS_HOLD_MS`)까지는 다시 받지 않고 기억해 둔 화면에서 시간만 줄인다(`busHold` · `busHeld` — busArrCheck · busStaleKick 이 쉰다). 5분이 지나면 평소 박자로 새로 받는다. 버스 → 지하철로 바꿀 때 MapCore 가 버스 글을 `busKeep` 에 들고 있다가 같은 보기(주변/즐겨찾기)로 돌아오면 되살린다(`restoreBusKeep`, 못 쓰면 `forgetBus` 로 예전처럼).
- 그대로인 것: 버스 탭에 머물러 보는 동안의 박자(2분 안 15초 · 5분 안 30초 · 그 밖 90초), 위치가 55m 넘게 바뀌면 새 정류장으로 받기, 당겨서 새로고침, 앱을 다시 켤 때(busResume)는 붙들지 않았으면 15초 규칙. s504 cdHold 도 그대로. 시험 shell_native(+1, s454 정규식 수정). APK 업데이트 필요.

## 2026-12-08 s506 — 배터리: 갤럭시 '제한 없음 앱이 배터리를 많이 사용' 경고 (새 APK만, 엔진 변경 없음)
- **YJ**: 디바이스 케어 "배터리 문제 1개 발견됨 — 제한 없음 옵션으로 설정된 다음 앱(길동무)에서 배터리를 많이 사용" 스크린샷 + "이 부분 개선해줘". (s497 에서 폰을 깨우는 알람 · 위젯 박자는 이미 줄였다 — 이번엔 탑승 안내 중 쓰는 것.)
- **원인(가장 큼) — 다른 앱 위 오버레이**: `RideOverlay` 의 무한 반복 ValueAnimator 둘(현위치 점 맥박 `pulseAnim` · 접힌 알약 깜박임 `pillAnim`)이 안내 내내 화면 주사율(60~120Hz)로 창을 다시 그렸다. 알약 애니메이터는 깜박일 때(3정거장 전)가 아니어도 매 프레임 `setAlpha` 를 불러, 다른 앱을 쓰는 동안 화면이 낮은 주사율로 내려가지 못했다. 추천 줄(`RowView`)도 떠 있는 동안 0.055초마다 다시 그렸다.
- **고침**:
  - 맥박 · 알약 깜박임 = 주 스레드 박자 하나(`animTick`, 66ms ≈ 15장/초). 곡선은 예전과 같다(`pulseAt` — 650ms 왕복 · 가속-감속). 현위치 칸 줄이 숨었고 깜박일 알약도 아니면 스스로 멈추고 `apply()`(5초 걸음마다)가 필요할 때 다시 건다. 창을 치우면(`removeNow`) 멈춘다.
  - 화면이 꺼져 있으면(`PowerManager.isInteractive` 거짓) 맥박 · 이동 중 깜박임(blinker) · 추천 줄은 그리지 않고 1초에 한 번만 살핀다.
  - 추천 줄: 들어오는 1.45초 동안만 18장/초, 그 뒤는 캐릭터 동작 한 칸 박자(0.183초).
  - 무지개 테두리(1~2정거장 전)는 그대로(짧고 눈에 띄어야 하는 연출).
- **상주 알림 · 탑승 위젯**: `RideService` 가 5초 걸음마다 알림을 다시 올리고 위젯 글을 저장 · 런처로 보냈다 → 제목 · 글이 바뀔 때만(`lastNote` · `lastWidget`).
- **그대로 둔 것**: 탑승 중 GPS(Fused 고정밀 1초)는 하차 · 환승 판정 정확도 때문에 그대로. 안내는 도착 · 최대 시간(s497)으로 스스로 끝난다.
- **시험**: shell_native +1(145 · 1 건너뜀) · ride_overlay_level 8 · chars_native 6.
- **기기 확인 필요**: 안내 중 다른 앱을 쓸 때 오버레이 점 맥박 · 알약 깜박임이 예전처럼 보이는지(약 15장/초라 아주 살짝 덜 부드러울 수 있다), 며칠 뒤 경고가 다시 뜨는지. 다시 뜨면 설정 → 배터리 → 길동무 사용량에서 포그라운드/백그라운드 비율을 보면 원인이 갈린다.
- **2차(YJ: "도착지 도착 후 앱이 제대로 꺼지는지" + 배터리 화면 사진)**:
  - 사진: 오늘 길동무 배터리 **0.3%**(목록 아래쪽)인데 '백그라운드 배터리 사용량 많음' 표시 — 양이 아니라 백그라운드에서 돈 시간(탑승 안내 중 GPS 포그라운드 서비스)으로 걸린 것으로 보인다. 앱 배터리가 '제한 없음'이면 갤럭시가 이렇게 따로 표시한다.
  - 도착 뒤 끝나는 길 점검(코드): 도착(엔진 `arrivedAt` — 목적지 칸에 닿으면, GPS 가 없으면 시각표로) → 5분 뒤 엔진 `done+quit` → `finishRide("arrive")`(저장본 지움 · 알림 · 오버레이 치움 · GPS 해제 · 서비스 끝) → `ShellActivity.quitAll()`(앱 화면도 닫음). 저장본을 지웠으니 앱을 다시 열어도 되살리지 않는다(reviveRide · resumeLostRide 는 도착/사용자/시간 초과면 안 켠다). 도착을 못 봐도 도착 예정 + 10분 · 시작 + 6시간(s497)에 끝난다. → 정상.
  - **고침**: 도착 뒤 끝나기까지 5분 동안에도 GPS 1초를 계속 썼다 → `RideCore.arrived()`(state.arrivedAt) 가 참이면 `RideService.locForArrival` 가 위치 요청을 끈다(Fused · LocationManager 둘 다, 대체 GPS 도 다시 켜지 않음). 도착 화면 · 알림 · 끝나는 시각은 그대로. 도착이 풀리면 다시 켠다.
  - 시험: ShellJvmTest +1(arrived) · shell_native s506 에 GPS 끄기 확인.

## 2026-12-09 s507 — 경로 결과가 나오면 바로 탈 버스 고르기(버스 도착 · 환승지/목적지 도착 시각)
- **YJ**: "출퇴근 버스 설정 및 개별 경로탐색 시, 버스를 타는 부분이 있고 도착지나 환승지까지 여러 개의 버스가 있으면 경로가 나올 때 현위치 가장 가까운 정류장이 나와서 버스 선택 팝업으로 고르게. 버스 예상 도착시간 및 목적지 · 환승지 도착시간도 함께."
- **예전**: 첫 구간이 버스면 [경로 확정]을 누를 때에만 '탈 버스를 골라 주세요'(s200 · s265 · s293c, 10분 안 · 번호 · '○○에서 내려요').
- **엔진**(`route-v2-2026-12-09s507`):
  - `rideStart` info 에 `wk`(출발지→첫 정류장 걷기 분) · `eg`(마지막 정류장→목적지 걷기 분).
  - `rideBusAsk` 가 계획 시각을 함께: `planMs`(정류장) · `endMs`(내리는 곳) · `lastMs`(마지막 정류장) · `toDest`(버스로 목적지까지) · `wk` · `eg` · `tz`.
  - 새 `rideBusTimes(items, ask, now)`: 줄마다 `bh`(버스 정류장 도착 HH:MM) · `eh`(내리는 곳 도착 = 그 버스 도착 + 계획 승차 시간) · `dh`(목적지 도착: 버스로 끝나면 eh + 걷기, 갈아타면 계획 도착 + 늦게 내린 만큼 — `dx:1` '약') · `ek`('dest'|'xfer') · `late`(걸어서 정류장에 닿기 전에 오는 차 = '걸어가면 놓칠 수 있어요').
  - `/ride/buspick` 에 `view:'res'`(결과 화면): 20분 안(`RST_RES_MAX_SEC`) · 번호가 둘 이상일 때만 묻는다(하나뿐이면 ask:false · auto 없음 — 확정 때 예전대로). 확정 때 창(예전)에도 줄마다 시각이 붙는다.
  - `dlgBpick`: 단추(예전 글 그대로) 아래 작은 글 '정류장 05:59 → 아라역4번출구 06:07 환승 · 목적지 약 06:49 도착'(놓칠 차는 앞에 주황 글). 결과 화면 창(`res:1`)은 머리글 '같은 곳으로 가는 20분 안에 오는 버스' + '고르면 그 버스로 안내를 시작해요' + 아래 단추 [나중에 고를게요] 하나.
- **앱**(`ShellActivity`): 결과를 그릴 때의 미리 받기(`rideWarm`)에서 첫 구간이 버스면 `resPickWarm` — 경로 · 탭(rwKey)마다 한 번 `view:'res'` 로 묻고 ask:true 면 `resPickShow`(결과 화면이 그대로 · 안내 중 아님 · 다른 창 없음일 때). 고르면 `resPickKey/Ms/No` 를 남기고 `startRide()`(위치 권한 확인 → 다시 묻지 않고 `rideStartPicked` 로 그 버스 시각 · 번호로 시작). [나중에 고를게요]는 닫기만(확정 때 예전 창이 다시 묻는다). 못 띄우면 다음 그리기 때 다시.
- 탈 정류장은 경로 엔진이 고른 첫 버스 정류장(출발지에서 가까운 정류장 규칙) 그대로. 출퇴근 [출근하기/퇴근하기]도 같은 결과 화면이라 같이 적용된다.
- **시험**: ride_start_engine +10(120) · shell_native +1(146) · dialog_engine 111 · CI 목록 63개 통과.
- **배포**: 엔진 배포(Actions 'Deploy route-v2 (engine)') + 새 APK. 옛 앱은 view 를 보내지 않아 예전처럼(확정 때 창 — 줄마다 시각만 늘어남). 실기기 미확인. iOS 는 아직(같은 엔진 답을 쓰면 됨).

## 2026-12-09 s508 — 버스 타는 정류장 원을 꾹 누르면 탈 버스 다시 고르기 · 경로도 그 버스로 다시 맞춤
- **YJ**: "버스를 잘못 설정할 경우를 대비해서 버스를 타는 정류장의 원 부분(빨간색 표시)을 1-2초 누르고 있으면 다시 버스 팝업이 발생해서 다른 버스를 선택할 수 있게 해줘. 이에 따라 경로도 재설정되어야 해" (결과 카드 타임라인의 순환43 승차 정류장 '한진' 원 스크린샷).
- **엔진**(`route-v2-2026-12-09s508`):
  - `rhead` 타임라인 칸: 버스 구간을 타는 칸에 `lp:{a:'call',v:'bp.lp.<버스 구간 번호(0부터)>'}`. 앞 구간과 같은 이름이라 합쳐진 정류장은 그 앞 칸에(`cut0`). 이미 지난 칸(ps)은 지운다.
  - `/ride/buspick` `view:'lp'`: 번호 · 대수와 상관없이 묻는다(auto 없음). 볼 시간 `rideBusLpWin` = 20분 ~ 60분(그 정류장 계획 승차 + 15분). 줄은 `rideBusLpItems`(첫 버스는 지금부터 · 갈아타는 버스는 계획 - 1분 반부터, 6줄). 줄마다 시각(`rideBusTimes`) — 갈아타는 버스도(`rideBusLegAsk` 가 endMs · lastMs · toDest · eg · tz 를 함께, 실시간 승차 시각만큼 밀어서).
  - leg 없이 물었는데 첫 대중교통이 버스가 아니면 첫 버스 구간(leg 0)으로 묻는다. `rideBusLegAsk({lp:true})` 는 대체 번호가 없어도 답한다(같은 번호 다른 차).
  - `dlgBpick` `lp:1`: '탈 버스를 다시 골라 주세요' · '<정류장> · (같은 곳으로 가는 )N분 안에 오는 버스' · '고르면 그 버스에 맞춰 경로를 다시 정해요' · [취소].
- **앱**:
  - `ScreenCore` trk 칸 `lp` → 본문 칸 `Item.act2`(짧게 누르는 행동은 없다). `ScreenView` 본문 타임라인 위 손가락: 그 칸(가로 밀림 bandX 반영)에 act2 가 있으면 1초(`TRK_LP_MS`) 뒤 진동 + `listener.onAction(act2)` — 움직이면(slop) 취소, 꾹 누른 뒤 놓기는 아무것도 안 한다(mode 4).
  - `ShellActivity.busRepick`: 확정 전 첫 버스면 startBody, 안내 중이거나 갈아타는 버스면 legBody(안내 중이면 liveArr) + `view:'lp'`. 고르면 —
    - 안내 중: 엔진 변경분(leg.patch[번호]) → `RideService.busSwap`(s320 과 같은 길) '○번 버스로 경로를 다시 맞췄어요'.
    - 확정 전 · 첫 버스: s507 `resPick*` → `startRide`(그 버스로 경로 확정).
    - 확정 전 · 갈아타는 버스: `repick*` 에 담고 `startRide` → `rideCommit` 이 저장 전에 `repickApply` → `RideCore.swapNow`(state 에 바로 끼움). 2분 · 같은 경로 · 탭일 때만.
- **한계**: 타임라인의 노선 이름 글(예: 순환43)은 경로 결과 그대로 — 다른 번호를 골라도 시각 · 하차 정류장은 안내(state)가 따라가지만 칸 글자는 안 바뀐다(s265 와 같음). iOS 는 아직.
- **시험**: rhead_engine +2 · ride_start_engine +9 · ScreenJvmTest +2 · shell_native +1(147) · 전체 87개 통과.
- **배포**: 엔진 배포(Actions 'Deploy route-v2 (engine)') + 새 APK. 옛 앱은 lp 를 읽지 않아 그대로.

## 2026-12-09 s509 — 탈 버스 고르기 창 시인성(블랙/화이트 테마)
- **YJ**: s508 다시 고르기 창 스크린샷 + "보기가 어려워. 테마를 블랙 화이트에 맞춰서 좀 더 시인성을 좋게 해줘".
- **엔진만**(`dialog.js` `dlgBpick`, `route-v2-2026-12-09s509`): 버스마다 연한 단추 + 작은 회색 글 → **카드 하나**(panel · 누르면 예전과 같은 `dl.bp.N`). 카드 바탕 `bg`(창 card 와 다른 화면 바탕 — 다크는 검정 · 라이트는 연회색) + 진한 테두리 `border2`, 글은 모두 `text`(다크 흰 글 · 라이트 검은 글).
  - 1줄 '583번   4분 25초 후 도착'(17 · 번호 · 남은 시간 굵게) · 2줄 '정류장 13:24 → 아라역4번출구 13:29 환승'(13.5 · 시각 굵게) · 3줄 '목적지 약 14:21 도착'. 놓칠 차는 맨 위 주황 '걸어가면 놓칠 수 있어요'. 시각이 없으면 '○○에서 내려요'.
  - 머리글 제목 19 · 정류장 줄 본문색 14. 아래 단추([취소] · [고르지 않고 시작] · [나중에 고를게요] · [추천대로 탈게요])는 그대로.
  - 확정 때 · 결과 화면 · 중간 환승 · 꾹 눌러 다시 고르기 창 모두 같은 모양. 앱 변경 없음(panel act 는 s372 부터 그린다).
- **시험**: dialog_engine 111 · ride_start_engine 129 · ScreenCheck 로 앱 검증기 통과.

## 2026-12-09 s510 — '꾹 누르면 버스를 교체할 수 있어요' 말풍선(경로 확정 전에만)
- **YJ**: "사람들이 버스 번호를 바꿀 수 있다는 것을 인식하기 쉽게 하이라이트 같은 거 해서, 경로 확정 전에만 잠깐씩 말풍선으로 '꾹 누르면 버스를 교체할 수 있어요' 라고 나오게".
- **엔진**(`rhead`, `route-v2-2026-12-09s510`): 탑승 안내 전(facts.lv 없음)이면 첫 꾹 누르기 칸(lp)에 `lpt:'꾹 누르면 버스를 교체할 수 있어요'`. 안내 중에는 없다.
- **앱**: `ScreenCore` 칸 `lpt` → `Item.tipS`. `ScreenView.tipPick`(배치마다) — 타임라인 지문(bandSig = 칸 이름들)마다 한 번, 0.7초 뒤 4.5초 동안 `drawTip`: 그 칸 점에 퍼지는 고리 두 겹 + 점 아래 말풍선(위 꼬리 · 본문색 바탕/카드색 글 = 다크 흰 말풍선·검은 글, 라이트 검은 말풍선·흰 글 · 들어오기 0.25초/사라지기 0.45초). 틀 밖으로는 나가지 않게 붙인다. 꾹 누르면 바로 닫힌다. 같은 경로는 다시 안 띄운다(앱을 다시 켜면 다시).
- **시험**: rhead_engine +1 · ScreenJvmTest +1 · shell_native +1(148).

## 2026-12-09 s511 — 차량 이동(경유지): 출발점에서 경로 위 정류장 · 역까지 차로, 거기서부터 대중교통
- **YJ**: "출발점에서 특정 부분까지는 누군가의 차로 이동하고 대중교통을 탈 수도 있으니 출발점을 꾹 누르면 버스 선택 창 맨 위에 차량 이동(경유지 선택) 버튼 → 누르면 경유지를 선택. 그 부분까지는 네비게이션처럼 GPS 추적하고 도착 전에 이후 대중교통 탑승 시간을 업데이트. 근처에 도착하면 환승 or 탑승 알약" + "경유지 선택은 이미 계산된 경로 위에서" + "도착 예정 시간은 거리에 따라 추정, 도착 반경 500m 가 되면 대중교통 시간 계산 시작".
- **흐름**: 결과 카드 타임라인 출발점(첫 칸, 경로 확정 전에만 엔진 lp `car.lp`)을 1초 꾹 → `/ride/buspick` view:lp + car:1 — 첫 구간이 버스면 '어떻게 출발할까요?' + [차량 이동 (경유지 선택)](dl.car) + 버스 줄, 아니면 [차량 이동] 하나 → `/ride/carpick` 경유지 카드(kind wpick · 경로 위 정류장 · 역 중 같은 노선으로 이어 탈 수 있는 곳 · 노선 · 예정 시각) → 고르면 `r.car = 노드 번호` 로 경로 확정.
- **시작 엔진**(`ride-start.js`): `rstCarOk`(다음 칸이 같은 노선 · 좌표 있음) · `rideCarPoints` · `rideStart(r.car)` → `state.dt = {i, name, at, car:1}` · `eta.carBd = i` · 정류장 pass 는 경유지만 false(처음 탈 차 대기가 경유지에서) · 지하철이면 boardInfo 를 경유지로 · 첫 버스 실시간(bl)은 경유지가 그 정류장일 때만. 이어 탈 수 없는 곳은 error 'car'.
- **대기 엔진**(`ride-standby.js` + 자바 `RideStandbyJ` 같은 포팅): 기존 '역까지 이동'(s229 st.dt)을 넓힘. `rsLegsOf` 가 carBd 를 구간 승차 노드로. 차로 가는 동안 처음 탈 차 대기 · 환승 대기 · 영점 · 이탈 · 하차 알림 쉼. `rsCarTick`: 남은 거리(정확도 뺀 직선) × 1.35(도로) ÷ 거리별 속도(1.5km 미만 20 · 5km 27 · 15km 35 · 그 이상 45km/h) = 도착 예상. 500m 안(`RS_CAR_NEAR_M`)이면 dt.arr · dt.eta → 지하철은 시각표 질문(rsDetourQuery 가 도착 예상 + 승강장 2분 기준 — 폰은 서버에 한 번) 또는 10초 뒤, 버스는 바로 `rsCarEnd`: 지하철은 시각표 첫 열차(없으면 계획 · 승강장 뒤 5분), 버스는 계획(놓치면 도착 1분 뒤)으로 경유지 뒤 planMin · etaMs 를 밀거나 당기고 dt 를 끝냄(st.carDone) → 다음 걸음부터 경유지에서 처음 탈 차 대기([탑승] 알약 · 실시간 보정 · 탑승 판정 예전 그대로). 끝난 걸음 15초는 영점을 쉰다. 글: '차로 ○○까지 2.3km · 약 7분' / '○○ 곧 도착 · 탈 차 시각 맞추는 중'. 출력 dt 에 i(경유지 노드) · c(차량 이동 1).
- **타임라인**(`rhead` · `result`): lv.dt 에 c · i 가 있으면 경유지 칸까지 접어 '내 위치(보라 알약 차량 이동 · 남은 거리) → 경유지(도착 예상) → 그 뒤'.
- **앱**: `ShellActivity.carAsk/carAskOpen/carPick/carPickOpen` · `dl.car`(DLG_CAR) · `startRide` 가 carKey(2분 · 같은 경로 · 탭)면 `RideCore.withCar` 로 r.car 를 실어 `rideStartPicked`. 차로 가는 동안 계산 · 글은 엔진.
- **시험**: ride_car(새 4) · ride_local s511 자바=JS 걸음마다 같은 답(strict) · ride_start_engine +7 · rhead_engine +2 · dialog_engine(wpick) · shell_native +1(149) · ShellJvmTest withCar · 전체 88개 통과.
- **한계 · 다음**: 경로 확정 전에만(안내 중 차로 바꾸기는 아직). 도착 예상은 거리 추정(카카오 길찾기 키가 있으면 바꿀 수 있다). 경유지가 버스 구간 중간이면 그 정류장의 실시간 도착은 없다(계획 시각). iOS 는 아직.

## 2026-12-09 s512 — 고르기 창 글자 80% · 꾹 누르기 창 바로 · 차량 [탑승] 버튼
- **YJ**: 버스 고르기 창 스크린샷 + "글자가 너무 커, 현재의 80%로" · "팝업이 너무 늦게 떠, 꾹 누르고 1초로" · "자동차 탑승 버튼이 없어".
- **글자**(`dialog.js` dlgBpick · dlgWpick, `route-v2-2026-12-09s512`): 글자 크기 · 카드 안쪽 여백 0.8배(제목 15.2 · 줄 13.6/10.8 등). 결과 화면 · 확정 · 꾹 누르기 · 경유지 창 모두.
- **창 속도**: 꾹 누르기는 이미 1초(TRK_LP_MS) — 늦은 건 누른 뒤 서버(정류장 도착정보) 기다림. 결과가 뜰 때 `rideWarm` 이 `lpWarm` 으로 출발점 창(buspick lp+car)과 첫 버스 다시 고르기 창(lp)을 미리 받아 둔다(25초 · 한 번 쓰면 버림) → 1초에 바로. 낡았으면 예전처럼 받아서(토스트 '출발 방법을 불러오고 있어요').
- **차량 [탑승]**(대기 엔진 JS + 자바 같은 포팅): 차량 이동 중 탑승 시트 줄(overlay.rs) — 타기 전 `board` '○○까지 차량 이동' · kick '차량 탑승 예정' · [탑승] · mode 'car' · 칩 '차량 이동'(보라). [탑승](act press) → `st.dt.on` · 줄이 `wait` 알약 '차로 이동 중 · 2.3km · 약 7분'(dt.ld · dt.le). 처음 탈 차 대기는 걸지 않는다(500m 안에서 예전대로). 앱 `RsSheetView.carGlyph`(자동차 그림).
- **시험**: ride_car +1(5) · ride_local s511(+[탑승] 걸음) 자바=JS · dialog_engine · shell_native +1(150).

## 2026-12-09 s513 — 결과 화면 · 첫 버스 꾹 누르기 창에도 [차량 이동]
- YJ: "차량이동 버튼이 없어"(결과 화면 버스 창 · 버스 정류장 꾹 누르기 창 스크린샷). s511 은 출발점 칸을 꾹 눌렀을 때만 [차량 이동]을 붙였다.
- 엔진(`ride-start-worker.js`, `route-v2-2026-12-09s513`): `body.car === 2` = 버스 창 맨 위에 [차량 이동] 칸만 더한다(경유지 후보 `rideCarPoints` 가 있을 때 · 갈아타는 버스 창(legMode)은 제외). `dialog.js` `f.carKeep` 이면 제목 · 안내 글은 버스 창 그대로.
- 앱(`ShellActivity.java`): 결과 화면 창(`resPickBody`) · 첫 버스 꾹 누르기(`busRepick` j==0 확정 전 · `lpWarm` 미리 받기)에 `car:2`. 두 창 모두 `DLG_CAR` → `carPick`(경유지 카드). 예전 엔진은 car:2 를 모르므로 칸 없이 예전 그대로.
- 시험: `ride_start_engine` s513 · `shell_native` s513.

## 2026-12-10 s514 — 고르기 창 스크롤
- YJ: "아래로 스크롤이 안 돼"(경유지 고르기 창 · 줄이 많을 때). 앱 화면은 머리(head)는 고정 · 본문(body)만 스크롤하는데 고르기 창은 전부 head 에 있었다.
- 엔진(`dialog.js` `dlgSplit`, `route-v2-2026-12-10s514`): bpick · wpick 은 맨 앞 글 줄(제목 · 안내)만 head, 카드 줄 · 단추는 body. 창 높이(화면 85%)를 넘으면 본문이 스크롤된다. 앱은 그대로(예전 앱도 된다).
- 시험: `dialog_engine` s514 · `ride_start_engine` 은 head+body(hb)로 본다.

## 2026-12-10 s515 — 지연 학습(1단계: 모으기)
- YJ: "우리 앱을 AI 와 결합 — 직접 만든 AI 를 클라우드플레어에서 · 지연 학습부터 만들어 봐."
- 앱(`RideService.learnSend` · `RideCore.learnBody`): 안내가 도착 · 사용자 종료로 끝날 때 한 번 `POST /learn/ride` — 노선 · 정류장/역 이름 · 계획 분 · 지나간 시각(passes)만. 출발지 이름 · 좌표 · 궤적 · 기기 정보 없음. 설정 '익명 이용 통계'(K_RIDELOG_OFF)가 꺼져 있으면 안 보냄(설명 글도 고침).
- 엔진(`learn.js` · `learn-worker.js`, LEARN 블록, `route-v2-2026-12-10s515`): 실제로 본 시각(gps · board · realboard)만으로 같은 노선 이웃 칸 구간을 뽑아 D1 `learn_seg`(노선 · a→b · 요일 dt · 시간대 hr 마다 n · 계획 합 · 실제 합 · 차이 제곱 합)에 더한다. 여정 한 건은 남기지 않는다. `learn_day` 날마다 여정 수. 같은 IP 20초 제한. `GET /learn/stats` 모인 양 · 많이 모인 구간 20개.
- `learnCorr`: n ≥ 3 이면 보정(실제/계획 비 0.5~2.5 · 평균 늦은 분). 2단계(데이터가 모이면): 경로 결과 · 탑승 도착 시각에 적용.
- 시험: `learn_engine`(새) · `ShellJvmTest` s515 · `ride_local`(서버 호출 4개) · `dialog_engine`/`ride_start_engine`(s514).

## 2026-12-10 s516 — 자체 AI 마케팅 ① 추천 학습 ② 수요 지도 ④ 콘텐츠
- YJ: "실제 마케팅과 연관지을 수 있는 자체 AI — 1 · 2 · 4번 진행."
- ① 하차역 추천 학습: `/reco-text` 답에 `lk`('역|시간대|메뉴', `learnLkOf`). 앱(`LearnEv` · `RecoNotify.deliver` show · `RecoGo.open` open)이 `POST /learn/ev {a,lk}` → D1 `learn_reco`(st · slot · item · s 보임 · o 누름). `learnRecoStats`: 역 기록 30번 미만이면 시간대 전체 · 10분 기억 → `ext.learn` → `rtxMenuWeight × learnBoost`(표본 K=10 으로 평균에 당김 · 0.5~3배). 학습값 없으면 예전과 같은 결과.
- ② 수요 지도: `/learn/ride` 에서 처음 탄 곳(on) · 마지막 내린 곳(off)을 D1 `learn_dem`(stn · kind · 요일 dt · 시간 hr)에 더한다(`learnDemandOf`). `GET /learn/demand?stn=` 요일 · 시간대별 하루 평균(learn_day 날 수로 나눔) · stn 없으면 내린 사람 많은 역 20곳.
- ④ 콘텐츠: `content.js` · `content-worker.js`(CONTENT 블록). `GET /content/weekly`(주간 카드 JSON — 가장 늦은 구간 · 빨랐던 구간 · 많이 내린 역 · 여정 수, D1 content_cache 주마다) · `GET /content/card.svg`(1080×1350 인스타 카드). 첫 줄은 Workers AI(env.AI · gemma-3-12b → llama-3.1-8b-fp8-fast, 4초) — `contentClean`(한글 60% · 60자 · 영어/이모지/해시태그/금지어 없음) 통과한 것만. 하차 추천 'AI 위로 문구'(rtxLoadAi)도 env.AI 가 있으면 우리 AI 로. 바인딩이 없으면 정해 둔 글(앱 · 추천은 그대로).
- Workers AI 바인딩(AI)은 대시보드 route-v2 → 설정 → 바인딩에서 더한다(무료 하루 10,000 뉴런 · 무료 요금제는 넘으면 막힘).
- 시험: `learn_s516`(새) · `reco_text`(워커 사본에 학습 함수 넘김).

## 2026-12-10 s517 — 우리 AI 한 줄: 예시로 말투 잡기 · 기다리지 않게
- s516 배포 뒤 route-v2 에 Workers AI 바인딩(AI)을 더하고 실제로 불러 봤다: 한 줄에 약 6초 · 말투가 어색한 줄이 많았다("곱창을 사러 가세요", "당신").
- `contentPrompt`: 예시 세 개(few-shot) · 메뉴만(역 · 남은 분 없음 — 여러 번 다시 쓸 수 있게). `contentSnackOk`: 메뉴 이름 포함 · 40자 · '~요'로 끝 · 어색한 말(당신 · 내가 · 사러 가 · 권해 주세요 …) 거절.
- `contentSnackPick`(rtxLoadAi): 요청은 기다리지 않는다 — D1 content_cache 'snack:d|n:메뉴'(최대 8줄)에서 씨앗으로 고르고, 6줄 미만 · 3일 지나면 waitUntil 로 한 줄 더. 줄이 없으면 AI 줄 없이(예전과 같다). 쇼핑 시간대는 없음. 주간 카드 AI 는 8초까지.

## 2026-12-10 s518 — 우리 AI 한 줄 품질: 큰 모델 · 스스로 검사
- s517 실제 결과(약 0.45초 · 줄은 나옴)에 "비린내나는 회", "퇴근길의 정우는"처럼 이상한 줄이 섞였다.
- 모델 gemma-4-26b-a4b-it → gemma-3-12b-it 순. `contentAiJudge`: 같은 모델에 '자연스러운지 · 메뉴를 좋게 권하는지 · 이름/장소/사실을 지어내지 않았는지'를 물어 '예'일 때만. `contentSnackOk` 거절 말 더함(도착했 · 비린 · 냄새 · 느끼 · 싫 · 아파 · 별로 · 어떻게 지내). 줄 모음 열쇠 snack2:(예전 줄 버림).

## 2026-12-10 s519~s521 — 우리 AI 모델 고르기
- s519 `GET /content/try?menu=치킨&d=1&m=모델,모델&mt=토큰` 진단(같은 기기 20초 한 번): 모델마다 날 답 · 검사(contentSnackOk) · 판정(contentAiJudge) · 걸린 시간.
- s520 `contentAiText`: Workers AI 답이 { response } 또는 OpenAI 모양(choices[0].message.content) 둘 다 읽는다.
- 실제 비교(2026-12-10): gemma-3-12b 는 이 계정에서 막힘(5018 not allowed) · gemma-4-26b 는 생각(reasoning)만 하다 13초에 빈 답 · llama-3.1-8b 는 어색한 줄이 많았다. llama-3.3-70b-fp8-fast · llama-4-scout-17b 가 1~3초에 자연스럽고 판정도 통과("신선한 회 한 접시로 오늘 하루 마무리해요." 등).
- s521 `CONTENT_MODELS` = llama-3.3-70b-instruct-fp8-fast → llama-4-scout-17b-16e-instruct.
- s522 `contentClean`: 한글 · 숫자 · 문장부호만 허용(실제로 '今日의' · 'заказ'가 섞여 나왔다). 줄 모음 열쇠 snack3:.

## 2026-12-10 s523 — 우리 AI 줄은 쌓아서 돌려 쓴다
- YJ: "Workers AI 한도를 무료로 늘릴 수는 없어? 일정 부분 쌓으면 그것만 계속 돌려도 되잖아." 무료 한도(하루 10,000 뉴런)는 늘릴 수 없다(유료 요금제만).
- `contentSnackPick`: 메뉴마다 8줄이 차면 더 만들지 않고 그 줄만 돌려 쓴다 · 30일에 한 줄만 새로(가장 오래된 줄이 빠진다). `contentDayTake`: 하루 AI 줄 만들기 150번까지(D1 content_cache 'aiday:날짜') — 넘으면 그날은 쌓인 줄만.

## 2026-12-10 s524 — 우리 AI 줄: 하루 무료 몫을 거의 다 써서 쌓고, 주마다 리셋
- YJ: "하루 10,000 뉴런을 다 쓰고 저장해 두고, 같은 종류면 저장한 걸 돌려 쓰고, 새로운 거면 다음 날 다시 저장 · 리셋은 일주일에 한 번."
- `contentSnackPick`: 주마다 새 묶음(열쇠 'snack4:<그 주 월요일>:d|n:메뉴', 메뉴마다 최대 20줄). 새 주 묶음이 비어 있는 동안은 지난주 묶음을 쓴다. 20줄이 차면 더 만들지 않는다.
- `contentDayTake`: 하루 450번(한 줄 약 20 뉴런 → 약 9,000 뉴런 · 주간 카드 몫 남김)까지 — 다 쓰면 그날은 쌓인 줄만, 처음 보는 메뉴는 다음 날. 하루 첫 번에 2주 지난 묶음 · 날짜 기록 정리.

## 2026-12-11 s525 — 차량 이동: 알약 숨김 · 경유지 창 취소 고정 · 오픈카 장면
- YJ (동영상): 차량 탑승 시트를 아래로 쓸어도 알약으로 안 접혔다. `ride-standby` 'close' 때 st.dt.shr=1 → 차량 줄은 'wait'(알약) · 'open'/'pill' 이면 shr 지움(다시 펼침). 자바(RideStandbyJ) 같게.
- YJ: 경유지 · 버스 고르기 창의 [취소]는 아래 고정, 정류장 카드만 스크롤. `dlgSplit` 이 맨 끝 btnrow 를 foot 로(dlgBpick · dlgWpick).
- YJ: 자동차 전용 장면 — 오픈카를 탄 길동무 캐릭터, GPS 로 차가 서면 서고 달리면 달린다.
  - 탑승 엔진 `rsCarMove`(자바 carMove): 최근 위치 두 점(4~30초)으로 속도(정확도 반경 절반 뺌) → st.dt.mv(서 있던 중 2.2m/s 넘으면 1 · 달리던 중 1.2m/s 아래면 0) · st.dt.sp. 15초 넘게 위치 없으면 0.
  - 앱 `RideCore.sceneJson` 이 rd.car={n,on,mv} 를 옮기고 → `hcards` → `sceneDecide` 가 mode 'car'(venue 'car', out.car={on,mv,to}, tag '차 타기 전 / 차 타고 가는 중 / 잠깐 멈췄어요').
  - `SceneCore` mode car: `carStep`(천천히 출발 · 조금 빨리 섬, 출발!/잠깐 멈춤 말풍선) · `drawCar`(배경 · 가로등 · 차선이 속도만큼 흐름, 오픈카 · 앉은 대표 캐릭터 윗몸 · 바퀴 회전 · 달릴 때 바람 줄 · 서 있을 때 배기 연기 · 밤 전조등). 옛 앱은 rd.car 를 안 보내므로 예전 장면 그대로.
- 시험: ride_car +2(접기/펼치기 · mv), ride_local 차량 시나리오에 접기 · 신호 대기 추가(자바 = JS), dialog_engine foot, scene_native 오픈카 장면 2개.
- 엔진 `route-v2-2026-12-11s525`. 앱 새 빌드 필요(알약 숨김 · 장면). 취소 고정은 서버만.

## 2026-12-11 s526 — 차량 이동: 캐릭터가 차에 탄 모습 · 오버레이 · 안내 글 구간
- YJ: "오픈카 위에 캐릭터가 얹혀 있어 어색해 — 탑승한 것처럼." `SceneCore.drawCar`: 반대편 문 윗선 · 실내 그늘 · 좌석 등받이(머리받침) · 운전대를 먼저 그리고, `seatChar`가 캐릭터를 문 높이에서 잘라 머리 · 어깨만 보이게 앉힌 뒤 가까운 문(몸체)이 덮는다. 뒷자리에 친구 한 명(res.cast 중 대표가 아닌 첫 친구, `carMate`). 몸체 조금 높게(belt 0.19).
- YJ (사진): 차량 이동인데 오버레이는 원래 버스 구간 그대로였다. `rsCarOvl`(자바 `carOvl`): 차량 이동 중이면 오버레이 칸을 '내 위치(남은 거리 · 차량 이동 알약) → 경유지(도착 예상 HH:MM) → 그 뒤'로 접고 cur 0 · line1 '내 위치 ▸ 경유지'. 경유지에 닿아 차량 이동이 끝나면 원래 칸.
- YJ: 안내 글(브리핑)도 구간을 맞춰. 앱 `RideCore.sceneJson` rd.car 에 i(경유지 노드) · s(도착까지 초). `hcards.hcRoute` 가 구간 정류장 이름(stns)을 함께 내고, `hcCarSegs` 가 경유지를 찾아 [차량 이동(type 5) + 경유지부터 남은 구간]으로 바꾼다(노선 이름도 맞춰 본다 · 못 찾으면 그대로). af.from '내 위치', 총 소요는 도착 시각까지 남은 분.
  - `home-brief`: type 5 는 '내 위치에서 OO까지 차량 이동. (약 N분)' · 환승 수에서 뺀다. 긴 브리핑은 'OO까지 차로 가신 뒤 …'.
- 시험: ride_car +1(오버레이 접기), car_brief_s526(새 · 4), ride_local 차량 시나리오(자바 = JS)에 오버레이 포함.
- 엔진 `route-v2-2026-12-11s526`. 앱 새 빌드 필요(장면 · 오버레이 · rd.car i/s). 브리핑은 새 앱이 i/s 를 보내야 바뀐다.

## 2026-12-11 s527 — 차량 이동 중 경유지 뒤 시각을 미리 · 계속 맞추고, 도착 2분 전에 확정
- YJ: "경유지 뒤 시각을 미리 시간순으로 · 차로 가는 동안에도 GPS 로 대중교통 탈 시각을 계속 맞추고 · 도착 2분 전엔 확정." (예전: 500m 안에 들 때까지 계획 시각 그대로 → 경유지 '06:26 도착' 뒤 칸이 06:24 처럼 거꾸로)
- `rsCarPlan`(자바 `carPlan`, 걸음마다): 경유지 도착 예상(거리 추정 dt.le) + 승강장 2분(버스 1분) = 탈 수 있는 때. 지하철은 시각표 첫 열차(dt.pdep), 없으면 계획(놓치면 +5분) · 버스는 계획(놓치면 도착 1분 뒤) → 경유지부터 뒤 planMin · etaMs 를 그만큼 옮긴다(dt.sh = 지금까지 옮긴 분, dt.cdep = 지금 잡은 출발). 앱 화면 · 오버레이 · 브리핑 시각이 모두 이 값을 따른다.
- 시각표: `rsDetourQuery`(자바 `detourQuery`)가 차량 이동 중에도 1분마다(잡은 열차를 놓치게 되면 15초 만에) 묻는다(dt.pq). 묻는 차례였는데 답이 없어도 dt.pq 를 찍어 1분은 다시 안 묻는다. 앱 `RideLocal.needsTable` 은 dt 에 car 가 있으면 detourQuery 로 판단(그 걸음만 서버).
- 도착 2분 전(dt.le ≤ 120초) dt.fx: 그 열차로 확정 · 더 바꾸지 않는다(놓치게 될 때만 다시 계산 · 다시 묻기). 500m 안에 들면 확정 열차를 아직 탈 수 있으면 바로 그 열차로 끝(carDone.src 'fix').
- 시험: ride_car +1(시간순 · 1분마다 질문 · 2분 전 확정 · fix), ride_local 차량 시나리오 자바 = JS(질문 걸음 포함) · RideLocalJvmTest needsTable 판단에 detourQuery 포함.
- 엔진 `route-v2-2026-12-11s527`. 앱 새 빌드 필요(폰 안 엔진 · 서버 호출 판단).

## 2026-12-11 s528 · s529 — 노선 상세: 정류장마다 걸리는 시간 · 버스 위치는 1분에 한 번 받고 그 사이는 어림으로 옮김
- s528 YJ: "현위치에서 다음 정류장들까지 얼마나 걸리는지 [선택] 옆에." `map.mapBrTimes`: 기준 정류장(눌러 들어온 정류장 · 내 위치 800m) 줄은 '현위치', 뒤 정류장은 누적 시간('N분' · 'H시간 M분'). 정류장 사이 = 직선거리 × 1.3 ÷ 5.5m/s(20km/h) + 정차 20초, 좌표 없으면 90초(`mapBrSegSec`). brs 줄 `tm` → 앱 ScreenCore(n.s · Item.brTm · BR_TM 12) · ScreenView 가 [선택] 왼쪽에 오른쪽 맞춤(기준 줄은 빨강).
- s529 YJ: "버스 위치를 보는 동안 실시간 API 를 계속 받으면 낭비 — 거리 · 속도로 알아서 옮겨." 앱 `BR_POLL_MS` 8초 → 60초(공공 위치 API), `BR_TICK_MS` 10초마다 받은 위치 그대로 엔진에 `el`(받은 뒤 지난 초, MapCore.brPosAt) 을 보내 다시 그린다(공공 API 없음). 새로고침 단추는 그대로 바로 받는다.
  - 엔진 `mapBrAdvance`: el 만큼 정류장 사이 시간을 따라 버스를 앞으로(끝은 넘지 않음). 내 정류장 'N정거장 전 · 약 M분'도 1.5분 × 정류장 수 대신 정류장 사이 거리 합.
- 시험: map_engine(+4), shell_native(1분 · 10초 · el).
- 엔진 `route-v2-2026-12-11s529`. 앱 새 빌드 필요(시간 글 그리기 · 갱신 주기).

## 2026-12-11 s530 — 차량 이동 거리 · 시간을 실제 도로 기준으로 · 경유지 뒤 시각 뭉침 수정
- YJ: "차량 이동 거리를 직선으로 보는 것 같아 — 실제 도로 기준으로." 
  - `rsRoadQuery`(자바 `roadQuery`): 차량 이동 중 길이 없거나(dt.rd) 벗어났으면(dt.rq) 1분에 한 번 '지금 위치 → 경유지' 길을 묻는다(dt.rqAt — 답이 없어도 찍는다). 앱 `RideLocal.needsTable` 이 그 걸음만 서버로.
  - 서버 핸들러: `rsFetchRoad` — OSRM 공개 길찾기(router.project-osrm.org, 3.5초 제한, overview=simplified · geojson) → body.road = { i, d(도로 m), s(초), p:[[위도,경도]…] } · 실패면 { i, fail:1 }. ⚠ 공개 데모 서버(초당 1회 · 많이 쓰면 막힐 수 있음) — 사용자가 늘면 자체 OSRM 이나 유료 길찾기로 바꿀 것.
  - `rsCarRoadLeft`: 내 위치를 길 위에 내려 남은 길 × (도로 거리 ÷ 간추린 길 길이, 1~1.5) + 길 끝 → 경유지(직선 × 1.35). 길에서 300m 넘게 벗어나면 dt.rq(다시 받기) · 그동안 직선 × 1.35. dt.ld(남은 km) · dt.le(분)이 이 값. 500m 도착 판단은 그대로 직선.
- YJ 사진: 차량 이동 중 경유지 뒤 시각이 16:35 · 16:35 · 16:35 로 뭉쳤다 — 도착 시각 엔진(ride-eta)이 차에 탄 줄 모르고 지금 위치로 지하철 시각을 다시 계산한 탓. `rsCarEtaFix`(자바 `carEtaFix`): 차량 이동 중이면 경유지부터 뒤 etaMs · arr 를 rsCarPlan 이 맞춘 planMin 그대로.
- 시험: ride_car +2(길 따라 · 벗어남 · 시간순), ride_local 차량 + 도로 시나리오 2개(자바 = JS), RideLocalJvmTest needsTable 에 roadQuery.
- 엔진 `route-v2-2026-12-11s530`. 앱 새 빌드 필요.

## 2026-12-11 s531 — 한번 받은 도로 길은 저장해 두고 다시 쓰기
- YJ: "한번 작성한 도로는 따로 저장하고 있으면 안돼?"
- `rsRoadGet(env, q, now)` (engine/ride-standby.js): 길을 받기 전에 D1 `road_cache` (k=`road:` + 경유지 좌표 소수 4자리) 를 먼저 본다.
  - 저장된 길 중 지금 위치가 길에서 150m(`RS_ROAD_NEAR_M`) 안이면 그 길을 그대로 쓴다 — 남은 거리는 길 위 내 자리부터 재므로 출발점이 달라도 맞다.
  - 없으면 OSRM에서 받아 저장. 경유지마다 최근 쓴 8개(`RS_ROAD_KEEP`)까지, 60일(`RS_ROAD_TTL_MS`) 안 쓴 길은 버린다.
  - DB가 없거나 오류면 예전처럼 매번 받는다.
- 앱 변경 없음(서버만). 엔진 `route-v2-2026-12-11s531`. 시험: test/ride_car.test.js s531.

## 2026-12-11 s532 — 경유지 원 2.5초 꾹: [맛집 보기] · [목적지로 변경]
- YJ: "출발지를 제외하고 각 경유지를 2.5초 누르면 원이 커지고 원형태의 버튼으로 변하면서 왼쪽은 맛집보기 오른쪽은 목적지로 변경 — 자연스럽게 애니메이션"
- 엔진 rhead.js `rheadTrkCells`: 역 · 정류장 칸(출발점 · 걷기 · 1초 버스 고르기 칸 제외)에 `lq: { f: call nd.food, d: call nd.dest }` — id = `위도,경도,s|b,노선`, t = 이름. 지난 칸은 지운다.
- 앱 ScreenCore: cell `lq` → Item `fqa` · `dqa`. ScreenView: 0.35초부터 점이 커지며 고리가 차오르고 2.5초에 진동 + 펼침(뒤 어둡게 · 가운데 원 튕기듯 · 이름 알약 · 두 단추가 원에서 양옆으로). 단추 밖을 누르면 접힘. 경로가 바뀌면(bandSig) 닫힘.
- ShellActivity `nodeMenu`: 맛집 = `foodPin` 으로 그 곳 주변 맛집 탭(탭을 떠나면 도착지 기준으로 돌아감) · 목적지 = setStation/setBusStop(DEST) 후 goRoute(안내 중이면 rideLocked).
- 엔진 `route-v2-2026-12-11s532`. 앱 새 빌드 필요.

## 2026-12-13 s533 — 개인정보처리방침 · 위치기반 약관 갱신(실제 수집 항목 반영)
- `engine/settings.js` SETTINGS_POL: 개정일 2026-12-13. 수집 항목에 탑승 기록 익명 통계(지나간 정류장·역 이름·시각, 처음 탄 곳·마지막 내린 곳), 하차 추천 반응, 차량 이동 도로 경로(현재 위치·경유지 좌표 → OSRM, 경로선 60일 보관) 추가.
- 보관·파기: 도로 경로선 마지막 사용 후 60일 자동 삭제, 탑승 통계·추천 반응은 구간·역·시간대 합계로만 저장. 제3자: Workers AI(메뉴·시간대만), OSRM 추가. 위치기반 약관 제3조에 차량 이동 예외, 데이터 출처에 OSM 표기.
- 온보딩 '안내 정확도 향상' 토글 설명을 실제 전송 내용에 맞춤. 엔진 `route-v2-2026-12-13s533` (서버만, 앱 빌드 불필요).

## 2026-12-14 s534 — 위치 공유 글에 설치 링크 · 쇼츠 4편
- `ShellActivity.startShare`: 내 위치 공유 글(카톡 등) 끝에 "길동무로 보냈어요 ▶ Play 링크&referrer=utm_source%3Dlocshare" 를 붙인다. Play Console 에서 위치 공유로 온 설치를 따로 볼 수 있다.
- 유튜브 쇼츠 4편(탈 버스 고르기 · 하차 알림 · 커뮤니티/노선도 · 서울역→강남역)을 공개로 올림. 소스는 홍보 영상 9x16 을 장면별로 자른 것.

## 2026-12-14 s535 — 환승역 일찍 도착 시 이른 열차(5분 규칙) · 환승 버튼 즉시 · 앞 구간 건너뛰기 · 앱 타임라인 칸 맞춤 · 마커 즉시
- YJ 실기기(아라 06:13 도착 → 06:18 열차를 탔는데 엔진은 06:28 고정 · 오버레이는 맞고 앱 타임라인은 한 칸씩 밀림 · 앱을 열면 마커가 늦게 따라옴).
- `ride-standby` `rsXReach`/`rsXEarlyFrom`(자바 `xReach`/`xEarlyFrom`): 환승 지점에 닿은 시각 + 5분 뒤 첫 열차가 계획 열차보다 90초 넘게 이르면 그 열차로(YJ 규칙: 5분 넘게 남으면 그 열차, 5분 안이면 다음 열차).
  먼저 지금+1분 다음 차를 묻고, 5분 안이면 `bx.early` 로 기억(정말 타면 rsXGo 가 그 시각표 시각으로) 후 닿은 시각+5분 뒤 차를 다시 묻는다. 늦게 닿은 경우는 예전 그대로(s456 · s472).
- `rsXwait`: GPS 로 환승 지점 도착(하차 정류장 멈춤 · 승차역 근처)이 보이면 `st.xArr` → 탑승 시트 [환승완료] 버튼을 열차 시각 전이라도 바로 연다.
- `rsLegJump`(자바 `legJump`): 첫 승차 대기 중 대기 정류장에서 400m 넘게 떨어져 뒤 지하철 구간 승차역에 머물거나(→ 환승 대기) 그 노선 역 부근을 4m/s 이상 지나면(→ 탄 것) 앞 구간을 건너뛴다.
- `ride-eta` `_reXferTT`: 앞 구간에서 실제로 내렸고 하차 + 5분이 계획 열차보다 이르면 시각표(node.tt)의 이른 열차로. 환승 다음 차 답(live.xw)은 15분 넘게도 옮긴다.
- 앱 타임라인(`rhead`): `lv.nn`(엔진 노드 이름, `RideCore.nnJson`)으로 칸을 이름 차례대로 맞춘다 — 결과 카드 경로와 안내 경로의 정류장 수가 달라도 오버레이와 같은 자리에 같은 시각.
- 앱: 홈이 앞으로 오면 `pollRide()` 를 바로(5초 기다리지 않음) · 마커가 한 칸 반 넘게 앞으로 밀리면 미끄러지지 않고 곧바로(`ScreenView.syncMk`).
- 시험: `s535_xfer_arrive_early` · `s535_leg_jump` 새로, `s472` 1번 경우는 '서버가 계획보다 8분 이른 차를 줄 때'로 바꿈. 전체 통과 · 자바 대조(ride_local) 통과.

## 2026-12-14 s536 — 아직 지나지 않은 지하철 역 사이 시간은 시각표 간격 고정
- YJ: "간격 고정은 아직 지나지 않은 역과 경로 탐색 때 쓰고, 실제 타고 갈 때는 예전처럼 GPS 로 영점" (계양 06:20 → 귤현 06:21 처럼 간격이 줄던 화면).
- `ride-eta` `_reFixGap`(자바 `RideEtaJ.fixGap`): 지하철 같은 구간에서 가장 뒤 통과보다 뒤인 역은 '앞 역 시각 + 예정 간격'보다 이르게 보이지 않는다. 지난 역(GPS 영점) · 잠근 역은 그대로, 늦어지는 쪽은 그대로 민다.
- 시험 `s536_fix_gap` 새로. 전체 통과 · 자바 대조 통과.

## 2026-12-14 s537 — 검색 유입 페이지(지하철 시간표 /t/…) + sitemap/robots
- 목적: "검단 막차 몇 시"처럼 시간표를 찾는 사람이 검색으로 들어와 길동무 설치로 이어지게 한다(YJ 승인: 홍보 한 달 1,000명 목표의 1번 방안). 서버만 바뀌는 작업.
- `engine/seo.js`(새 모듈, Worker 의 `// ===== seo (search landing pages, s537) 시작 =====` 구간에 sync-module 로 반영) + Worker 연결부 `handleSeo`(ascii 파일에만 있음) + fetch 라우팅 `/robots.txt` `/sitemap.xml` `/t` `/t/<노선>` `/t/<노선>/<역>`.
- 시간표는 ntAnswer op=timetable(NT_STNORDER 의 33개 노선)을 그대로 읽는다. 새벽(0~4시) 열차는 24시대로 세어 첫차를 00:04 로 잘못 말하지 않는다. 막차가 저녁 8시 전에 끝나거나 첫차가 8시 뒤인 방향(중간 구간만 있는 불완전 자료)은 빼고, 자료 없는 역은 404 이며 사이트맵에도 없다(주소 약 1,080개).
- Play 링크에 `referrer=utm_source=web&utm_medium=seo&utm_campaign=tt|line|index` 출처 표시 → Play Console 에서 검색 유입 설치를 따로 본다.
- 개인정보: 아무것도 저장·수집하지 않는다(GET 만).
- 시험: `test/s537_seo_pages.test.js`(16개).
- 다음: 구글 서치 콘솔에 sitemap 제출(YJ 계정 설정이라 승인 필요), 버스 노선 시간표 페이지, 위치 공유 링크 웹 페이지(앱 빌드 필요).

## 2026-12-14 s538 — 검색 유입 페이지(s537) 제거
- YJ: "아까 만든 사이트는 다시 없애줘". 현실적으로 사람들은 시간표를 웹사이트로 검색하기보다 앱·지도로 보고, 네이버 검색에는 잡히지 않으며 workers.dev 새 주소는 큰 사이트 사이를 뚫기 어렵다고 판단했다.
- Worker 에서 `/t`, `/t/…`, `/sitemap.xml`, `/robots.txt` 연결(handleSeo)과 seo 모듈 구간을 뺐다(s536 Worker 와 버전 줄만 다름). `engine/seo.js`·`test/s537_seo_pages.test.js` 삭제.
- 위의 s537 항목은 기록으로만 남긴다. 다시 만들 일이 생기면 git 기록(238efd4)에서 꺼낼 수 있다.

## 2026-12-14 s541 — 버스 탭 로딩 멈춤 · 역 좌표 10곳
- 버스 탭(`ShellActivity.loadMapBodyRound`): 처음 들어갈 때 보내는 두 요청(정류장만 · 전체)이 **둘 다 곧바로 실패하면**(인터넷 끊김 · 비행기 모드 · 서버 오류) 정류장만 쪽은 "마무리는 전체 요청 몫"으로 넘기고, 전체 쪽은 "정류장 화면이 없으니 저쪽 몫"으로 넘겨 아무도 마무리하지 않았다 → 회색 뼈대에서 멈춤(다른 탭을 다녀와야 풀림). `st[3]`(정류장만 쪽이 먼저 실패)을 두고, 전체 쪽도 실패하면 빈 응답을 그대로 넘겨 기존 1.5 · 3 · 4.5초 다시 받기 → 안내 화면으로 간다(느린 실패 때 이미 타던 길과 같다). 패밀리 `BusTab`(s540)에서 먼저 재현 · 확인한 것과 같은 수정.
- 역 좌표(`engine/home-stations.js` + Worker 사본 + `ios-reference` 의 단일 이름 표): 공공데이터 KRIC 역사 표준데이터(`data/station-coords` 브랜치 `kric_stations_a.xlsx`) 와 1,049역 전체를 노선까지 맞춰 대조해 500m 넘게 어긋난 곳을 고쳤다.
  - 용답(2) 시청 좌표였다 → 37.562066,127.050879 · 신답(2) → 37.569847,127.047048 · 잠실새내(2) 잠실나루 좌표였다 → 37.511653,127.086224 · 발산(5) 마곡 좌표였다 → 37.558692,126.837633
  - 양평(경의중앙) 5호선 양평 좌표였다 → 37.492674,127.491858 · 신촌(경의중앙) 2호선 신촌 좌표였다 → 37.559768,126.942308 · 양정(경의중앙) → 37.604269,127.194602 · 금곡(경춘) → 37.637414,127.207931 · 동천(신분당) → 37.338684,127.102794
  - 운정중앙(GTX-A) 경의중앙 운정 좌표였다 → 37.716146,126.728092(KRIC 에 없어 레일블루 역 정보).
  - 고치지 않은 것(공공데이터 쪽이 틀림): KRIC 의 마곡(5) 은 발산 좌표 사본, 양원 은 영동선 양원, 이촌(4) 은 경의중앙 이촌과 0.9km 차이 — 우리 값이 맞다.
- 엔진 `route-v2-2026-12-14s541`(역 표만 바뀜) — `deploy-route-v2` 로 배포. 앱 새 빌드(버스 수정).
- 시험: `home_engine` 18개 추가(고친 역 300m 안 · 남의 좌표 베낀 역 없음(총신대입구=이수 환승역만 허용) · Worker 표 = 엔진 표), `shell_native` 1개 추가. map · map_server_fetch · settings · food 엔진 시험 통과.
- 플레이 프로덕션: AAB 1054(빌드 run 49283901397, play-drop)를 100% 전체 출시로 Google 검토에 제출(2026-12-14 22:20, 관리형 게시 꺼짐 → 승인되면 바로 게시). 출시 노트: 끊김 때 버스 화면 멈춤 수정 · 일부 지하철역 위치 바로잡음.

## 2026-12-15 s542 — 길동무 패밀리 연동 점검: 부모 앱 알림
- `KidsPush.show`: 알림 누름(PendingIntent)이 모두 요청 번호 7701 하나를 나눠 써(FLAG_UPDATE_CURRENT) 긴급 호출 뒤에 대화 알림이 오면 긴급 알림을 눌러도 호출 팝업(kids_pop) 대신 대화 쪽이 열렸다 → 태그 · 종류마다 다른 요청 번호.
- 가족 서버 s542 의 `k:'unlink'`(가족구성원이 연결을 끊음) 알림: 알림은 그대로 띄우고, 앱이 떠 있으면 `refreshLink(true)` 로 연결 상태를 곧바로 다시 받는다.
- 가족 서버 s542(같은 날 배포): 끊기 때 대화 · 미션까지 지움 · 보관 기간 크론 정리 · 30일 안 쓴 기기 연결 정리 · 한 명만 끊기 · QR 쪽 아이폰 · 알림 꺼진 부모 안내. 자세한 것은 gildongmu-kids HANDOFF s542.
- 시험: shell_native 2개 추가.
- 플레이 프로덕션: AAB 1057(run 49415725467)을 100% 전체 출시로 Google 검토에 제출(2026-12-15). 직전 1054 는 이미 게시됨.

## 2026-12-17 s543 — 역 도착 1분 규칙 · 못 탄 열차 → 다음 열차 · 앱 타임라인 한 칸 밀림 · [다음차 탑승]
- YJ 실기기(12-17): 77번 버스를 안 타고 걸어서 아라역 06:15 도착 → 06:18 열차 탑승. 앱은 06:28 열차(계양 06:28)로 잡았고, 타고 난 뒤엔 앱 타임라인이 아라 06:15 · 계양 06:18 · 계양에 있는데 귤현으로 보였다(오버레이는 맞았다).
- 원인 ① `rsXReach`(s535): '닿은 시각 + 5분' 안의 열차는 다음 열차로 넘겼다 → 06:15 + 5분 = 06:20 이라 06:18 을 버렸다.
  - 고침: GPS 로 승차역에 닿은 게 보이면(`rsAtBoard` · 앞 구간 건너뜀) `st.xReach` 에 그 시각을 적고 기준은 '닿은 시각 + 1분'(YJ: 1분 전까지 닿으면 탈 수 있다). 이미 받은 열차보다 이른 열차가 있을 수 있으면 다시 묻는다(`rsXReachSet`).
    아직 역에 안 닿고 앞 구간 하차만 있으면(걷는 시간을 모름) 예전대로 하차 + 5분(s472 의 '걷는 사이 놓치는 열차' 방지). 첫 승차 버퍼 `RS_BL_BUF_MS` 30초 → 60초.
- 원인 ② `rheadTrackScreen`(s535 이름 맞추기): 엔진 노드에만 있는 정류장이 하나 있으면 '못 찾으면 다음 칸에 붙임'이 그 뒤를 전부 한 칸씩 밀었다. → `rheadTrkAlign`(최장 공통 부분열로 같은 이름끼리 묶고, 남은 칸 수가 같을 때만 차례대로 · 아니면 칸 없음). 마커는 칸 없는 노드면 앞/뒤 칸으로.
- 못 탄 열차(YJ: "못 탔다고 판정되면 다음 시각으로"): 환승 대기 중 열차 시각이 지났는데 최신 위치(30초 안 · 정확도 100m 안)가 아직 승차역 150m 안에 걷는 속도면 시각표대로 탔다고 보지 않는다(`rsXStill`) → 열차가 떠나고 75초 뒤 다음 열차를 물어 그 역 이후 시각을 옮긴다. 위치가 없거나(지하 승강장) 떠났으면 예전대로. 늦게 온 열차를 타고 떠나면 `rsXGo` 가 떠난 시각으로 잡는다.
- [다음차 탑승](YJ: 승차역 · 환승역 꾹 누르기 창에서 맛집 보기는 아래로, 왼쪽은 다음차 탑승): 엔진 `act: 'next:<노드>'` → `st.nxt = {i, after}`. 기다리는 역이면 그 대기의 시각표 묻기가 after + 30초 뒤부터, 아직 안 닿은 역이면 `rsBlAskN` 으로 따로 물어 `eta.live`(nx:1) → `ride-eta _reNxtFloor` 가 그 역 이후를 늦추는 쪽으로만 민다. 그 역에서 타면(통과) 끝. 버스 정류장 · 지난 역은 거절(버스는 1초 꾹 버스 고르기가 있다).
  - 타임라인 칸: 탑승 안내 중(lv.nn 있음) 지하철 승차역 칸(그 구간 첫 역 · 같은 이름 환승역)의 `lq.n = {a:'call', v:'nd.next', id:'<엔진 노드>'}`. 앱 `ScreenView` 꾹 누르기 창: 왼쪽 초록 [다음차 탑승] · 아래 주황 [맛집 보기] · 오른쪽 파랑 [목적지로 변경](lq.n 없는 칸은 예전 두 단추). `ShellActivity.nextCar` → `RideService.rsAct("next:i")`.
- 자바(폰 안 엔진) 같은 규칙: `RideStandbyJ`(xReach · xStill · nextCar · blAskN · blApplyN) · `RideEtaJ.nxtFloor` · `RideCore.queueAct` 가 next:<노드> 를 받는다.
- 엔진 `route-v2-2026-12-17s543`(ride-standby · ride-eta · RHEAD 블록) — 타임라인 한 칸 밀림은 서버 배포만으로 고쳐진다. 1분 규칙 · 못 탄 열차 · [다음차 탑승]은 앱 새 빌드.
- 시험: `test/s543_board_rules.test.js`(8) · `ride_local` s543 녹화(자바 = JS) · s500 녹화의 '다시 잡힌 위치' 확인은 새 규칙(역 도착 기록)도 인정. 시나리오 `test/helpers/ara_walk_scenario.js`.

## 2026-12-21 s544 — 환승 대기 중 바탕화면 오버레이 접기(2분 전까지 알약 → 다시 펼침)
- YJ 실기기(12-21 06:12 아라역 · 06:18 열차 대기): 환승 대기 중 바탕화면 오버레이가 안 접힌다 → "대기 중에 접으면 접혔다가 해당 시간에 다시 펼쳐지게".
- 원인: s535 로 환승역에 닿으면(`st.xArr`) 열차 시각 전이라도 board([환승완료])를 띄우는데, 2분보다 먼 때 위로 쓸어 `act:'close'` 를 보내도 `xw.shr` 는 2분 안에서만 서서 board 가 그대로였다.
  오버레이도 board 중 위로 쓸기는 탑승 줄 닫기(close)만 보내고 카드는 그대로였다.
- 엔진(JS `ride-standby.js` · 자바 `RideStandbyJ`): 2분보다 먼 때 닫으면 `xw.fold = true` → 차 오기 2분 전(RS_LEAD_MS)까지 wait(알약), 그 뒤 board 로 다시 펼친다. 2분 안에 닫은 것은 예전대로 `shr`(차 시각까지 알약).
  open/pill · 되돌리기는 fold 를 푼다. xw 를 다시 잡을 때(다음 열차) fold 를 이어 간다.
- 오버레이(`RideOverlay`): 저절로 뜬 대기 줄(환승·탑승 대기, 차량 이동 제외)에서 위로 쓸면 close 와 함께 카드도 알약(`waitFold`, 저장 안 함). 엔진이 wait 를 거쳐 다시 board 가 되면 저절로 펼침 ·
  대기로 안 바뀌면 15초 뒤 펼침 · 알약을 누르면 바로 펼침. 손으로 연 줄(20초 안의 open)은 예전처럼 줄만 닫는다.
- 엔진 `route-v2-2026-12-21s544`. 시험: `test/s544_xfer_wait_fold.test.js`(5) · `ride_local` s544 녹화(자바 = JS 528줄) · 시나리오 `test/helpers/xfer_fold_scenario.js`.

## 2026-12-21 s545 — 주간 시장조사 대응: 출퇴근 원탭 · 메모리 · [출근 준비] 지오펜싱 제외
- YJ 지시(12-21 "1,2,3 진행해서 반영해줘. 엔진 및 플레이스토어 모두 적용"): ① Play 위치 정책(2027-01-27) ② 출퇴근 원탭 ③ 메모리 · DEX(2027-02-15).
- ① **[출근 준비]/[퇴근 준비] = 누르면 바로 알림**(YJ 결정 "A번"): s490 의 PrepService 는 누른 뒤 최대 90분 위치 포그라운드 서비스로 출발지 반경을 나서는 순간을 지켜봤다 = Play 가 2027-01-27 부터 FGS 용도에서 빼는 '지오펜싱'.
  `PrepService` 는 이제 서비스가 아니다 — 수신기(goAsync 뒤 스레드) · 앱에서 `CommuteAlarm.send(…, prep=true)` 한 번(엔진 /commute-brief eta:1 → [경로 보기] 알림). 위치 권한을 묻지 않는다. 매니페스트에서 PrepService 줄 삭제 → 위치 FGS 는 RideService(탑승 안내 = 내비게이션) 하나.
  옛 알림 단추(ACT_ARM 수신기 · EXTRA_APP 앱 열기)는 그대로 동작. `PrepCore`(구역 판정)는 시험용으로 남김 · `LocFused.prep` 은 안 쓰임. 개인정보처리방침 1항 문구 · 개정일 2026-12-21(engine/settings.js).
  **Play Console(YJ 계정, 브라우저로)**: 포그라운드 서비스 선언에서 지오펜싱 용도 없음 · 위치 FGS = 탑승 안내(내비게이션). 정밀 위치 사용 이유(2027-01-27 필수 선언).
- ② **홈 카드 [출근길 바로 찾기]**(엔진 `engine/home.js` `homeCmRow`): 앱이 요청 f.cm = 설정의 출퇴근 장소 이름 {f,t,ef,et,h}(`CmCore.homeFacts`)을 보내면 엔진이 기준시각 줄 아래 sug 한 줄(한국 4~12시 출근 · 그 밖 퇴근, 도착지가 없으면 반대쪽, 오른쪽 작은 단추 = 반대쪽)을 만든다.
  퇴근 장소가 비면 출근을 거꾸로(= commute-brief cbPair). 글자 입력 중 · 경로 찾는 중엔 없음. 누르면 `cm.morn|cm.eve` → `HomeCore.R_COMMUTE` → `startCommuteRoute`(위젯 [출근하기]와 같은 길) → [경로 확정] = 2탭. 옛 앱(f.cm 없음)은 화면 그대로.
  **앱 아이콘 길게 누르기 바로가기** [출근하기]/[퇴근하기](`ShellActivity.cmShortcuts`, 동적 바로가기 — 위젯과 같은 EXTRA_GO + LaunchKey, 도착지가 있는 쪽만, onResume 마다 상태가 바뀌었을 때만).
- ③ **메모리**: 홈 장면 시트(1024² = 4MB × 걷기·자세·동작 8명 + 인트로 ≈ 80MB)를 앱이 뒤로 간 지 20초(`MEM_BACK_MS`) · `onTrimMemory(≥BACKGROUND)` · `onLowMemory` 때 돌려준다(`ScreenView.releaseScene` = 떼어질 때와 같은 정리, 다시 그릴 때 새로 읽음) + 그림 LruCache 비움(`trimImages`).
  메모리가 작은 폰(isLowRamDevice 또는 memoryClass ≤ 192MB)만 시트를 inSampleSize 2 로(한 장 1MB) — `AndroidCv.AImg.k` 배율로 그리는 좌표는 원본 기준 그대로. 동작 시트 지연 읽기는 첫 동작 때 자세 시트로 한두 프레임 바뀌어 보여 하지 않았다.
  **DEX**: CI 'Check bundle' 이 줄인 APK 의 classes*.dex 합계를 주석(::notice/::warning)으로 남긴다 — 10MB 를 넘으면 proguard `-keep class com.dullyyj.subway.** { *; }` 를 좁혀야 한다(넘지 않으면 요건 대상 아님).
- 엔진 `route-v2-2026-12-21s545`(home · settings 내장 사본 교체, s544 포함). 시험: `home_engine` +8(⑩ 출퇴근 줄 · 앱 배치 높이 = info.h) · `prep_native`(새 설계) · 새 `s545_commute_mem.test.js`(JVM S545JvmTest + 소스 점검, CI 목록에 추가) · `settings_engine` 개정일.

## 2026-12-22 s546 — Play 공식 앱 내 평가 창(평점이 없어 스토어 노출 · 클릭이 약함)
- 배경: 12/22 Play 콘솔 — 설치 65건 중 46건이 Google Play 탐색 · 스토어 페이지 방문자의 약 50%가 설치(전환은 이미 높음) · 노출 1.16천 → 방문자 113(약 10%) · 스토어 페이지에 평점이 표시되지 않음 · 앱에 평가 요청 기능이 없었다.
- 추가만 함(기존 동작 그대로): `native/shell/ReviewAsk.java`(새 파일) — 안내가 '도착'으로 끝난 횟수 ≥ 3 · 첫 도착 2일 뒤 · 도착 뒤 24시간 안에 · 화면(ShellActivity)이 앞에 4초 있을 때 · 안내 중 아님 · 한 번. 평생 최대 2번, 사이 30일 이상. 보상 · 만족도 거르기 없음(Play 정책). 저장: SharedPreferences `gdm_review`(arr · first · pend · shown · shownAt).
- 연결(화면 코드 ShellActivity 는 건드리지 않음): `GdmApp.onCreate` → `ReviewAsk.attach(app)`(ActivityLifecycleCallbacks) · `RideService.finishRide` 의 `arrived` 일 때만 `ReviewAsk.onArrive(this)`. 의존성 `com.google.android.play:review:2.0.2`.
- 시험: `test/s546_review_ask.test.js` · `shell_native` 컴파일 목록에 `ReviewAsk.java` + 스텁(`test/java/maplibre-stubs/review/*` · `gms/OnCompleteListener` · `gms/Task` 에 addOnCompleteListener · isSuccessful · getResult).
- 주의: 실제 창이 뜨는지는 Google 한도가 정한다 — 안 뜨는 것은 오류가 아니다. 창이 뜨는 모양은 내부 테스트 트랙에서만 확인할 수 있다.

## 2026-12-22 s547 — 홈 카드 [출근길 바로 찾기] 줄 끄기(원래 카드로)
- YJ 실기기(1068, 12-22 09:44 송도3동): 기준시각 줄 아래 출근길 줄이 기준시각 글과 겹치고 [퇴근] 단추가 잘려 보임 → "이거 이상해. 이부분은 원래대로 복구해줘".
- 엔진 `engine/home.js`: `HOME_CM_ROW = false` — homeScreen 이 cmRow 를 만들지 않는다(줄 · 높이 · info.cm 없음 = s545 이전 카드). `homeCmRow` 계산 · 앱의 R_COMMUTE · 아이콘 길게 누르기 바로가기는 그대로.
- 다시 켜려면 HOME_CM_ROW = true 만 바꾸면 되지만, 앱 쪽 그리기(기준시각 줄과 겹침 · 오른쪽 단추 잘림)를 먼저 고쳐야 한다.
- 엔진 `route-v2-2026-12-22s547`(워커 안 홈 엔진 본문 교체). 시험: `home_engine` ⑩ 을 새 동작으로.
- 이 커밋은 워크플로 'Engine patch (manual)'(engine-patch-hedge.yml)이 러너에서 만들었다. HANDOFF-s546.md 는 여기 붙이고 지웠다.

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

# s550 (2026-12-23, YJ) — 화면 설명을 한 칸씩 차례로 · 커뮤니티 · 노선도 설명

- YJ: "화면에 설명이 한번에 나오는게 아니라 한부분씩 차례대로 나왔으면 좋겠어. 모든탭 동일 · 커뮤니티와 노선도는 설명이 없는것같은데 설명 넣어줘"
- GuideView: step — 지금 차례 한 칸만 뚫고 그 상자 · 지시선만, 누르면 다음(마지막에서 닫기). 안내 "1/4  화면을 누르면 다음". 자리는 칸마다 따로 잡는다.
- 커뮤니티 · 노선도가 안 보인 이유: guideTry 가 고르개 칸을 '모두' 찾을 때까지 기다렸다(커뮤니티 bd.write 는 게시판에만, 노선도 mp.loc 은 지하철 · 서울에만 있어 5초 넘게 기다리다 떠난 화면에서는 안 떴다).
  → 하나라도 찾으면 바로(없는 칸은 건너뛴다). ScreenView.guideFind: 앞부분 · 종류 고르개는 맞는 칸 전체를 감싼다.
- 엔진 tabs.js TABS_GUIDE_V 2: 노선도(버스 · 지하철 · 역 검색 · 역 누르기) · 커뮤니티(실시간 소통 · 게시판 · 뉴스 · 설정) 칸마다 한 단계. 엔진 s550.
- 시험: test/s550_guide_step.test.js

## s551 (2026-12-23) — 공공데이터포털 522 차단기 · 시외버스 실패 원인 확정

YJ: "그렇게 진행해주고 시외버스 원인도 구체적으로 확신해"

### 원인 (확정)
- 12/23 시외버스(SuburbsBusInfo) 실패는 전부 `error code: 522` = Cloudflare 가 apis.data.go.kr 에 연결을 못 맺고 시간초과.
  열쇠 문제(키 오류 · 사용량 초과)는 0건.
- 실패 시각은 전부 새벽 02:31~03:06 KST. route-v2 크론은 02:00~03:59 KST 에만 돈다(KRIC 크론 2개, UTC 17~18시) —
  그래서 새벽 노선쌍 채우기(ldPairsCron)가 이때 몰아서 부르고, 실패도 이때만 보인다.
- 같은 부하를 낮(12/23 12:58 KST)에 그대로 재현: /ld-pairs-warm subbus 천안 87건 호출 → 실패 0건, 5.2초. 단건 조회도 0.3초 정상.
  → 우리 쪽 키 · 코드 · 부하 문제가 아니라 공공데이터포털 쪽이 새벽 그 시간대에 연결을 받지 않은 것.
- 12/21~22 고속버스(ExpBusInfo)에도 같은 무렵 실패(38 · 92건)가 있어, 시외버스 한 서비스가 아니라 포털 게이트웨이 전체 현상.

### 고친 것 (워커 본체, test/s551_patch.py 로 적용)
- `TAGO_DOWN[svc]` · `TAGO_DOWN_MS = 12e4`: 한 서비스가 52x 를 한 번 돌려주면 2분 동안 그 서비스를 부르지 않고 바로 `{items:null, err:"down"}`.
  부르는 쪽(ldFetchLive 등)은 원래처럼 캐시 · 하루 시간표로 넘어간다. 진행 중이던 나머지 열쇠(헤지)도 더 띄우지 않는다.
- 52x 가 아닌 실패는 예전 그대로(열쇠별 5분 쉬기 · 사용량 초과는 자정까지).
- ldPairsWarm: 차단 중이면 시작하지 않고, 도중에 차단되면 '모름'으로 KV 에 굳히지 않는다. ldPairsCron 은 커서를 되돌려 다음 크론에 다시.
- 숫자: live_usage `ld.<svc>.down`(차단 시작) · `ld.<svc>.down.skip`(차단 중 건너뜀).
- 시험: test/s551_tago_down.test.js (13).

## s552 (2026-12-23) — 시외·고속버스 노선쌍 채우기를 낮 13~15시로

YJ: "테스트 시간을 바꾸자" → (선택) "새벽 노선 채우기 시간"

- 이유: s551 에서 확인 — 공공데이터포털이 새벽 02:31~03:06 KST 에 522 로 연결을 안 받는다. 낮에는 같은 부하가 실패 0건.
- 워커: `LD_PAIRS_CRON = "*/5 4-5 * * *"` (UTC 04~05시 5분마다 = KST 13:00~14:55, 하루 24번 — 새벽 크론 2개가 돌던 횟수와 같다).
  - `scheduled` 에서 이 크론이면 `ldPairsDay` 만(노선쌍 채우기 + KV `ldp:cronat` 기록) 하고 끝. KRIC · 시간표 데우기 · 응원문구 · 지도버스는 안 부른다.
  - 새벽 크론(KRIC 2개)은 예전 일을 그대로 하되, 노선쌍 채우기는 `ldPairsNight` — 36시간 안에 낮 크론 기록이 있으면 건너뛰고, 없으면 예전처럼 한다(대비책).
- Cloudflare: route-v2 → 설정 → Cron 트리거에 `*/5 4-5 * * *` 추가(대시보드). 이 문자열이 코드의 LD_PAIRS_CRON 과 정확히 같아야 한다.
  지우면 새벽 크론이 36시간 뒤부터 예전처럼 다시 채운다.
- 시험: test/s552_ld_cron_day.test.js (8).

## s553 (2026-12-23) — 커뮤니티 활성화 1·2·3단계 한 번에

YJ: "문제가 뭔지 판단해줘 … 커뮤니티를 활성화 시키는 방향" → 전략 제안 → "1,2,3다 한번에 진행하자"

### 진단 (D1 실측, 12/23)
- 실시간 대화 15,669줄(남은 기록 전부) · 최근 30일 게시글 500개 · 댓글 9,173개가 전부 자동 작성(ipk='ai' · user=0). 실제 이용자 글 0건.
- AI 가 사람 이름(회식거절마스터 등 30명 → 호선별 아이디)으로 시간당 100~200줄을 쓰고, 이용자 한마디에 여러 '사람'이 몰려 답했다.
- 글을 쓰려면 설정에서 커뮤니티 아이디를 먼저 등록해야 해서 첫 글 문턱이 높았다.

### 1단계 — 정직하게 · 양 줄이기 (서버 board-writer + 엔진)
- AI 이름은 '길동무 친구들' 8명(히푸 · 챙 · 둘숑 · 두덩 · 죽순 · 러블 · 뽀푸 · 독슐)만. 모든 AI 규칙(ctxBlock)에 FRIEND_RULE: 사람인 척 · 경험담 금지, 진행자로 말 걸기.
- 엔진 chat.js: 캐릭터 글에 '길동무 친구' 표시(badge, #0090D2). board.js: 캐릭터 글 · 댓글 이름 뒤 '· 길동무 친구', 캐릭터 글은 조회수 숨김.
- 양: 대화 모든 방 합쳐 시간당 0~6줄(밤 23~6시 0, 방마다 최소 글 수 · 3배 없앰) · 캐릭터 글 하루 3개(조회수 · 좋아요 0) · 댓글 글당 2개 · 이용자 한마디엔 캐릭터 한 명만 답.
- 정해진 대사(fallbackTalks)도 캐릭터 진행 말투(HOST_LINES). 옛 TALK_DIALOGS 는 더 쓰지 않는다.
- 예약 이름: 캐릭터 이름과 같거나 운영자 · 관리자 · 운영진이 든 아이디 — 서버(/post · /comment · /lroom · /react → error "reserved")와 앱(idError) 모두 막는다.
- 호선 칩 · 방은 그대로(기존 기능 유지). '전체'가 기본.

### 2단계 — 글쓰기 문턱 없애기 · 출퇴근길 한 줄 · 오늘의 투표
- 앱: 아이디 없이 보내기 · 댓글 · 글쓰기를 누르면 자동 아이디(ShellCore.autoId: 형용사+동물+두 자리)를 만들어 저장하고 알려 준다(설정에서 바꿀 수 있음). 이용 규칙 동의(UGC)는 그대로.
- 출퇴근길 한 줄: 안내가 도착으로 끝나면(RideService 도착 · [도착] 단추) 표시 → 앱 화면이 앞에 있고 안내 중이 아닐 때 엔진 카드(/screen/dlg kind:mood)로 한 번.
  도착 3시간 안 · 6시간에 한 번. 출근(평일 5~11시) · 퇴근(평일 16~22시) · 그 밖/주말 문구는 엔진(dialog.js MOOD_SETS). 고르면 /react 로 '전체'(info.pl 노선)에 올리고 캐릭터가 답한다.
  평가 창(ReviewAsk)은 이 카드를 띄운 뒤 2분 안이면 이번엔 묻지 않는다.
- 오늘의 투표: board-writer GET/POST /poll (평일 30 · 쉬는 날 12 질문, 진행 캐릭터 날마다 교대, AI 안 씀). 한 기기 하루 한 표(poll_dev 키의 해시만 저장) · IP 하루 20표 · 30일 보관.
  앱은 전체 방을 받을 때 30초에 한 번 받아 엔진에 d.poll 로 싣고(새 앱만 싣는다 → 옛 앱엔 카드 없음), 엔진 chat.js 가 칩 아래 카드(pl.v.N · pl.share)와 비율을 만든다.

### 3단계 — 밖으로 퍼지는 고리
- 투표한 뒤 [결과 공유하기] → 엔진이 만든 글(info.pshare: 질문 · 비율 · 내 선택 · 플레이 스토어 링크)을 공유 시트(카톡 · 인스타 등)로.
- (그림 카드 · 주간 출근 기록 카드는 아직 — 글 공유부터.)

### 안 한 것
- 내 글에 반응이 달리면 알림: 일반 사용자용 푸시(FCM 토큰 저장 · 발송)가 없어 이번엔 넣지 않았다(서버 비밀값 FCM_SA 를 board-writer 에 넣어야 함).

### 배포
- 엔진: test/s553_patch.py(354f0da 의 chat · board · dialog 옛 본문 → 새 본문) · 버전 route-v2-2026-12-23s553.
- board-writer: workers/src → tools/guard-wrap.js → workers/guarded, 'Deploy board-writer (게시판)'.
- D1: 옛 AI 글 이름을 캐릭터로(posts user=0 · line_msgs ipk='ai' · comments/talks 옛 30명 이름), AI 글 좋아요 0, 앞으로 예약된 AI 대화(ts > 지금)는 kind='ai_off' 로 숨김(지우지 않음).
- 앱: 새 빌드.
- 시험: test/s553_community.test.js (47).

### s553 고침 (같은 날) — 실시간소통은 그대로
- YJ: "실시간소통은 지금 유지해줘. 이미 전체방도 있으니 라인별로도 나눠놔야해" → board-writer 의 실시간소통 양(talkCount) · 호선별 방 최소 글 수(floorPerHour) · 3배(perHour) · 이용자 한마디 반응 수 · 정해진 대사(fallbackTalks)를 s552 때 그대로 되돌렸다.
  바뀐 것은 이름뿐(캐릭터 8명 + '길동무 친구' 표시). 호선 칩 · 방은 처음부터 그대로였다. 앞으로 예약된 AI 대화를 숨기는 D1 작업(ai_off)은 하지 않았다.
- 게시판(캐릭터 글 하루 3개 · 댓글 글당 2개 · 지어낸 조회수/좋아요 없음) · 투표 · 출퇴근길 한 줄 · 자동 아이디는 그대로.
- D1: posts(user=0) · line_msgs(ipk='ai') · 그 글들의 comments · talks(옛 30명)의 이름을 캐릭터로 바꿨다(id % 8). AI 글 좋아요 0.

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

## s555 (2026-12-23) — 개인정보처리방침: 커뮤니티 답글 알림 토큰
- YJ "제출해줘" — 1076(답글 알림 포함) Play 제출 전에 방침을 맞춤.
- engine/settings.js 1. 수집하는 항목에 "커뮤니티 답글 알림을 켠 경우: 기기 알림 토큰(FCM) … 90일 동안 갱신되지 않으면 삭제" 한 줄 추가. 개정일 2026-12-23.
- 서버(board-writer) push_reg 는 90일 지난 행을 크론이 지움(s554). FCM_SA 비밀값은 YJ가 2026-12-23 직접 등록.
- 방침은 route-v2 /legal/privacy 와 앱 설정 화면(서버 구동)에서 바로 바뀜 — 앱 재빌드 불필요.

## s556 (2026-12-23) — 설정 [길동무 친구들 이야기 · 유튜브에서 보기] 줄(채널 홍보)
- YJ "전부 진행해" — 채널(@GilDongMu_Official) 조회·구독이 신규 위주라(98%) 기존 앱 사용자를 채널로 잇는 입구를 앱 설정에 둔다.
- 앱: `ShellCore.route` 설정 화면에서 `open` 행동은 `linkEffect(url)`(https 주소만) · 기기 사실에 `yt:1`. 화면 코드는 그대로(설정 눌림은 이미 `ShellCore.route` 를 지난다).
- 엔진 `engine/settings.js`: `yt` 사실이 있을 때만 [사용 설명] 아래에 "길동무 친구들 이야기" 카드 — `{a:'open', url:'https://www.youtube.com/@GilDongMu_Official?utm_source=app&utm_medium=settings&utm_campaign=friends'}`. 옛 앱(yt 없음)은 줄이 안 보인다. 워커 본문은 `test/s556_patch.py` 로 교체(엔진 `route-v2-2026-12-23s556`).
- 시험: `test/s556_yt_link.test.js` · `ShellJvmTest` 기본 기기 사실에 `yt`. 새 앱 빌드를 올려야 줄이 보인다(엔진만 먼저 배포돼도 옛 앱은 변화 없음).

## s557 (2026-12-23) — 실시간소통 양 줄이기 · AI 표시 · 노선 뉴스 / 길동무 친구와 대화하기 · 먼저 말 걸기
- YJ: "실시간 댓글은 이전 처럼 AI가 대화하되, 글 수량을 줄이는 거야 · 커뮤니티 탭에 길동무 친구와 대화하기를 따로" · "실시간 소통은 실제 해당 역의 사건이나 뉴스에 따라 대화가 바뀌어야해" · "친구 대화탭은 사용자가 먼저 안 들어올 때 말을 거는 수준 · 출퇴근 +30분 · 날씨 · 핫이슈 · 안부".
- 실측(바꾸기 전, 수요일 21:07): 전체 탭 6분에 60줄(시간당 약 570줄). 친구 8명이 18개 방에서 동시에 말해 같은 이름이 1분 안에 5개 방에서 딴소리 · "나도 신입 때는" 같은 사람 행세.
- board-writer:
  - 실시간소통(노선방 · 전체 · 반응)은 예전 AI 이름 30개(TALK_NICKS = LEGACY_AI_NICKS) · 예전 역할(PERSONA_ROLES)로 되돌림. 프롬프트에서 FRIEND_RULE 제외(ctxBlock 4번째 인자 noFriend). 30개 이름은 이용자 예약어.
  - 양: lineTalkPerHour(노선방 합계 · 출퇴근 100 · 낮 60 · 오후 50 · 밤 45 · 23시 20 · 새벽 2) · 방 하한 낮 1줄 · 미리 만드는 창 3시간 · AI 는 k>=3.
  - 뉴스: lineNews — 구글 뉴스 검색 RSS("지하철 N호선" OR 역 이름 3개, when:1d) · 광고성(분양 · 역세권 …) 제외 · D1 line_news 1시간 · 한 회차 4개 노선만 새로 받음. lineReports — 실제 이용자 지연 · 혼잡 제보(최근 1시간). 둘 다 facts 로 geminiTalks 에 사실로 주고 "목록에 있는 것만 · 지어내지 말 것".
  - 친구 대화: POST /friend/chat(하루 40번/기기 해시 · IP 150 · 내용 저장 안 함 · Gemma 먼저) · GET /friend/hello?f=&slot=am|day|pm|night(날씨 · 오늘 가벼운 소식(사건 · 정치 제외) · 안부, D1 friend_cache 에 날 · 칸 · 친구마다 한 번, rest=1 쉬는 날).
  - 답글 알림(bwc) 제목 "실시간소통에 답이 달렸어요".
- 엔진: chat.js — AI 이름 줄에 'AI' 표시(회색, chtAiMark). cchips.js — 앱이 f.fr=1 을 보내면 실시간소통 뒤에 [길동무 친구](cc.friend) 칩.
- 앱: FriendActivity(친구 8명 · 1:1 대화 · 폰에만 저장 fr_h_<id> · 하루 남은 횟수) · FriendNudge(출퇴근 브리핑 설정 시각 + 30분 · 설정 요일 · 3시간 안 열었으면 건너뜀 · 쉬는 날 건너뜀 · 화면에서 끌 수 있음) · FriendCore(순수). 매니페스트에 화면 · 수신기.
- 남은 것: 개인정보처리방침에 '길동무 친구와 대화하기' 입력 내용이 Gemini 로 전달된다는 문장 추가는 YJ 승인 대기(앱 출시 전에 넣어야 함).
- D1 일회성: 이미 미래 시각으로 예약돼 있던 캐릭터 이름 AI 줄은 kind='aix' 로 숨김(지우지 않음 — 되돌리려면 kind='chat').

## s558 (2026-12-23) — 개인정보처리방침: 길동무 친구와 대화하기
- YJ "제출하고" — 1097(친구 대화 · 먼저 말 걸기) Play 제출 전에 방침을 맞춤.
- engine/settings.js 1. 수집하는 항목에 "길동무 친구와 대화하기 이용 시: 입력한 말(서버 저장 안 함 · 기록은 기기에만) · 하루 횟수용 기기 식별 코드(일방향 암호화)" 추가.
- 4. 제3자 제공의 Gemini 전달 문장에 "'길동무 친구와 대화하기'에 입력한 말과 직전 대화 몇 줄" 추가. 개정일은 2026-12-23 그대로.

## s559 (2026-12-23) — 오늘의 투표: 처음 열 때만 · 하루 두 번 · 결과는 친구 브리핑 알림
- YJ: "오늘의 투표가 화면을 가려. 처음 커뮤를 열때만 보여줘. 투표는 하루2번 아침 6시-9시, 결과는 12시 알림으로 · 오후 5시-8시, 결과는 오후 10시. 투표하면 사라지고 결과만 그래프와 비율로 길동무 친구들이 브리핑 해주는 알람".
- YJ 가 "처음에는 800-1200명 랜덤으로 투표했다고 가정"도 요청했으나 지어낸 참여 인원은 넣지 않음(이용자 기만). 대신 실제 표가 30명(POLL_SHOW_N) 안 되면 인원은 감추고 비율만.
- board-writer: POLL_SLOTS · pollSlotAt · pollToday(날짜:am|pm, 아침은 퇴근 얘기 · 저녁은 출근 얘기를 피해 고름) · 시간 밖 투표는 409 closed · pollState 에 slot/open/closeAt/resultAt/pct/showN · GET /poll/result?id= (결과 시각 뒤, 진행 친구 브리핑 friend_cache 'pollbrief:<id>', 카드 재료).
- 엔진 chat.js: slot 있는 투표는 open 이고 안 골랐을 때만 카드(예전 자료는 예전처럼).
- 앱: pollFetch — 칸마다 커뮤니티 처음 열 때만 싣고 떠날 때(showTab · onPause) poll_seen 에 적음. 고르면 poll_mine_<id> · poll_any 저장, PollNotify.schedule(결과 시각) · 알림 권한 물음. PollNotify — /poll/result 받아 ShareArt.poll 그래프 + 브리핑 알림, 누르면 실시간소통 전체.

## s560 (2026-12-24) — 실시간소통 'AI' 표시 끔(시험)
- YJ: "ai는 빼줘. 너무 이질적이야" → Claude 가 표시를 지우면 이용자가 AI 글을 사람 글로 믿게 된다고 알리고 덜 거슬리는 대안(닉네임 옆 작은 표시 · 맨 위 안내 한 줄)을 제안 → YJ "일단 다 빼줘봐. 그리고 결정할게".
- engine/chat.js: CHT_AI_SHOW = false(chtAiMark 가 아무것도 안 붙임). 다시 켜려면 true 로 바꾸고 엔진 패치 · 배포. 서버 · 앱 변경 없음.
- 남은 결정: YJ 가 보고 표시 방식(없음 · 닉네임 옆 작은 표시 · 맨 위 안내 한 줄)을 정한다.

## s561 (2026-12-24) — 길동무 친구: 칩 숨김 · 실시간소통을 돌아다니는 친구 · 친구마다 대화 화면 테마
- YJ: "커뮤니티탭에 길동무 친구 탭을 지워줘(숨김). 실시간 소통 화면에서 내가 고른 길동무 친구가 화면을 돌아다니게 해줘. 길동무친구를 누르면 길동무친구 대화 화면이 나오는 거야. 길동무 친구대화 화면은 친구에 따라 테마를 다르게 해줘(친구의 특성에 맞게 귀엽게)".
- 엔진 cchips.js: CCHIPS_FR_SHOW = false — [길동무 친구] 칩을 넣지 않는다(서버만, 모든 앱).
- 앱 FriendWalker(새 View): 실시간소통이 앞에 있을 때(키보드 · 화면 설명 · 가족 화면 · 시트 중엔 쉼) 고른 친구(fr_cur · 없으면 날마다)의 걷기 시트 16칸으로 입력줄 위 띠를 왕복 · 끝에서 자세 시트 첫 칸으로 쉼. 캐릭터만 터치를 받고 누르면 FriendActivity. ShellActivity.friendWalkerSync(1.5초 walkerTick · showTab · onPause 멈춤).
- 앱 FriendActivity: FriendCore.THEME(바탕 · 말풍선 · 강조 · 무늬색) + DECO(daisy · bubble · paw · pebble · leaf · star · heart · cloud) 를 DecoBg 로 옅게 흩뿌림(decoSpots 늘 같은 자리). 어두운 화면이면 바탕만 어둡게. 친구를 바꾸면 바로 테마가 바뀐다.

## s562 · s563 (2026-12-24) — 친구 대화 답변 · 화면 전체 돌아다니기 · 게시판 예전 닉네임
- s562 게시판 서버: 길동무 친구 1:1 대화는 묻는 말에 먼저 정확히 답한다(FR_CHAT_RULES) · 지역 날씨는 Open-Meteo 실제 예보(frRegionWx) · 모델은 flash-lite 계열만(FR_GEM_LITE, strict) → 한도면 Gemma · 서버 하루 상한 없음(YJ "냅둬") · 답이 끝내 없으면 "오늘 대화 한도가 끝났어요. 내일 다시 이야기해요."(FR_LIMIT_MSG).
- s562 앱: FriendWalker 가 입력줄 위 띠가 아니라 화면 전체(상태줄 아래 64dp ~ 입력줄 위)를 point(k) 로 정한 곳마다 걸어 다니고 닿으면 restMs(k) 만큼 앉아 쉰다. 빌드 1135 → Play 검토 제출.
- s563 (YJ "게시판 닉네임도 다시 복귀해줘"): 게시판 서버 글 · 댓글은 다시 예전 닉네임 30개(TALK_NICKS) · 게시판 프롬프트에서 FRIEND_RULE 뺌. 엔진 board.js: 예전 닉네임 서버 글에 조회 0 이면 조회수를 숨긴다(brdLegacy). 길동무 친구 8명은 투표 브리핑 · 친구 대화 · 돌아다니는 친구에만.

## s577~s580 (2026-12-24 저녁)
- s577 프로필 고화질 얼굴: 같은 3D 모델로 얼굴만 크게 다시 찍은 시트(assets/chars3d/face/<id>.webp · <id>_e1~e4.webp, 칸 256px). 표정 칸은 걷기 칸과 같은 자세라 어긋남 없음. FaceLife.peek 로 곧 쓸 표정 칸만 미리 읽는다. 없으면 예전 방식. 빌드 1180 출시.
- s578 실시간소통을 돌아다니는 친구(FriendWalker)도 길동무 패밀리에서 꾸민 옷(SceneCore.WEAR_HOOK)을 입는다.
- s579 홈으로 나온 친구: 무대 AI 대신 FriendWalker 와 같은 걸음으로 홈 화면 전체를 걷고 쉰다(SceneCore.bareWalk · bareCalm · bareDepth). 잡기 · 놓기 연출은 무대가 맡고 끝나면 다시 걷는다. 상자 안에 있는데 outId 가 남아 고른 친구가 아무 데도 안 보이던 버그 → S_IN 에서 popIn 으로 되돌림.
- s580 커뮤니티 '길동무영상' 칩(뉴스와 설정 사이, 앱이 f.vid 를 보낼 때만): 앱 VideoPane 이 본문 위를 덮고 채널 RSS(UCVrbCOm6ejmyWve4Wqn346g) 최신 영상을 위아래로 넘기며 유튜브 공식 플레이어(WebView 한 장, VideoPane 만 예외)로 재생. [유튜브에서 보기] 버튼.

## s581~s583 (2026-12-25~27)
- s581 유튜브 오류 152: VideoPane 플레이어 주소(Referer · origin)를 앱 아이디 https://com.dullyyj.subway 로. 홈 친구 상자 밖으로 나오기 끔(ShellActivity.HOME_FRIEND_OUT=false, 코드 유지). 빌드 1199 출시.
- s582 실시간소통 AI 채팅 짧게(board-writer: 프롬프트 2~12자 위주 · talkShortenAll 로 문장 나눔 · 34자 넘는 줄 버림 · 답장도). 게시판 워커 배포.
- s583 (YJ "커뮤니티에 유튜브 영상은 다시 없애줘. 이상해"): 엔진 CCHIPS_VID_SHOW=false(칩 숨김, 즉시) · 앱 MODES 에서 vid 뺌 · 칩 줄 요청에 vid 없음. VideoCore/VideoPane 코드는 남김(다시 켜려면 둘 다 되돌린다).

## s584 (2026-12-28) — 지하철은 무조건 시간표 기준 · 역을 누르면 출발 시각 고르기
- YJ(실기기): 06:07 검색 → 06:12 아라 06:23 … 06:19 아라 06:25(시각표는 06:18 · 06:28) · 06:47 실제 부평삼거리(정시)인데 앱은 06:49. "지하철은 무조건 시간표 기준 · 탑승 후 GPS 로 밀린 만큼만 뒤 역을 민다 · 역을 한 번 누르면 출발시간 변경(시간표) · 꾹 누르기는 유지".
- 원인: ① rhead 가 5분 뒤 기준을 '지금'으로 옮기고 처음 구한 대기를 그대로 더함 ② 그 값이 안내 계획(planMin)이 됨 ③ 대기 중엔 boardNext 로 맞다가 승차가 적히면 처음 계획으로 되돌아감 ④ '예상' 버스 재조회가 새 응답에 옛 탐색 시각을 씀(HomeCore.replaceRoute → replaceRouteSame) ⑤ 브리핑 도착 = 지금 + 소요시간.
- 엔진: 경로 응답 지하철 구간에 ttDeps(시각표 출발 초 목록) · ttRide/ttX(9호선) · ttSt(역마다 시각표 분으로 다시 맞춤, ntRetime). rhead `rheadTrkTimes` 가 유일한 시각 계산(타임라인 · 세부경로 · 브리핑 · 탑승 시작 · 고르기가 같이 쓴다) — 처음 탈 차가 떠나기 전엔 탐색 시각 고정, 떠나면 시각표의 다음 열차.
- 안내(ride-standby/ride-eta = RideStandbyJ/RideEtaJ): nodes.tt(시각표) · xm(환승 걸음 초) · lb(화면 글자 +1분: 계획은 도착 = 출발 35초 앞). 승차가 적히는 순간 rsBoardPin 이 탄 열차를 정하고 rsReplan 으로 계획을 옮긴다(passes.dep = 시각표 출발 — 승차역 시각은 늘 이 값). rsTtStill(4분 뒤에도 역 → 못 탐, 다음 열차) · rsTtFix(뒤 역 통과로 다른 열차 판정) · rsShowHold(1분 40초 안은 시각표 그대로 · 늦으면 위치 지연 30초 빼고 민다). 서울 실시간 답은 tb:1 요청이면 시각표 ms + 실제 lv.
- 역 누르기: 칸 tp(nd.time) → POST /ride/trainpick(카드 tpick) → 확정 전 r.dp[탭][구간]=ms, 안내 중 act 'pick:<노드>:<ms>'(rsPickTrain · st.nxt pk · st.nxq). 꾹 누르기(lp · lq)는 그대로. 앱은 r.tp=1 을 보낸다(옛 앱에는 tp · lb 를 안 준다).
- 시험: test/s584_subway_tt.test.js(하루 따라가기 + 자바 = JS), test/sim/s584_sub_day.js · s584_xfer_day.js.

## s585 (2026-12-28) — 길동무 친구 먼저 말 걸기: 그때그때 쓰는 위로 · 이용자 지역 날씨 · 어제 고민 한 번 묻기 · 눌림 학습
- YJ: "서울 말고 사용자의 위치기반으로 · 전용 위로 비서 느낌 · 클릭하고 앱을 켤지 학습해서" → "미리 써두지 말고 재미나이 api 활용해서 그때그때 시간, 상황에 따라 작성 · 고민상담을 하면 다음날에 잘 해결됐는지 딱 한 번만 물어봐줘".
- 서버(board-writer) POST /friend/hello { f, slot, nd, r, log, sent, talk } → { t, c, st, rest, fu }. frWrite: 시각 · 요일 · 내일 휴일 · 연말 · 시군 날씨(어제와 비교 · 곧 비)를 주고 여섯 개 쓰게 한 뒤 스스로 순위를 매겨 고른다. frHelloBad 가 거르고(뉴스 · 상처 주는 위로 · 죄책감 · 지어낸 숫자 · 반말) 못 쓰면 t="" (앱이 10분 뒤 두 번까지 다시). 담아 두는 글은 없다.
- 고민 묻기 frFollow: 앱이 다음 날(~사흘) 저녁, 살펴보지 않은 대화 최근 16줄을 보내면 topic · done · time 을 판단해 한 번만 묻는다. t = 잠금 화면(무슨 일인지 드러내지 않음 — frLeak) · c = 대화 화면. fu=1 이면 폰이 fr_fu_<친구> 에 적고 다시 보내지 않는다. 위험한 이야기(FR_CRISIS)는 AI 없이 정해 둔 말 + 109. 서버에 대화를 남기지 않는다. 쉬는 날에도 이 알림만은 온다(followAt).
- Gemini: maxOutputTokens 가 작으면(160) 빈 답이 온다. 이 키는 gemini-flash-lite-latest 만 되고 2.5-flash-lite · gemma-3 은 404 → ListModels 로 찾은 flash-lite · gemma 를 예비로 붙인다(_gemLite). 429 는 분당 한도면 40초만 쉰다(전에는 20분).
- 말투 6가지 학습(friend_learn, 톰슨 표본) · 위치는 시 · 군 이름만(fr_city, 앱을 쓰는 동안 알아 둔 것) — Gemini 에는 이름도 주지 않고 {곳} 자리표로 쓰게 한 뒤 서버가 채운다 · 백그라운드 위치 없음 · 알림에 친구 얼굴. 시험: test/s585_friend_care.test.js.

## s587 (2026-12-31) — 가족 지도: 끊긴 길을 곧은 선으로 잇지 않는다 · 지난 경로 전체가 보이게
- YJ: "추적 경로 확인 · 실제 다닌 길로만 · 출발점 도착점을 대각선으로 가로지르게 보이면 안 돼". 기록 · 서버 쪽은 gildongmu-kids s587.
- `tmap` 노드에 `segs`(토막들 `[[[위도,경도],…],…]`, 모두 합쳐 800점까지) — 있으면 `line` 대신 쓴다. 안에서는 토막 사이를 `NaN,NaN` 으로 두고 `TileMapArt.drawTrail` · `drawPath` 가 선을 끊는다. 점 하나짜리 토막은 점으로 그린다.
- `ScreenView.tmFitPins`: 지난 경로를 볼 때(내 위치 점 · 고른 핀 없음) 출발 · 도착 핀만이 아니라 길 전체가 들어오게 맞춘다(전에는 돌아간 길이 화면 밖으로 나갔다).
- 시험: `ScreenJvmTest`(segs → NaN). 기기 미확인.

## s589 (2027-01-01) — 가족 연동: 알림이 꺼진 폰 · 긴급 호출 계속 울리기 · 확인 다시 보내기 · 지난 경로 시각표
- YJ: "추가 경로추적 길동무와 패밀리앱 연동 기술적 결함 및 개선사항" → "전부 진행해줘". 기록 · 서버 쪽은 gildongmu-kids s589.
- `KidsPush`: 앱을 열 때 · 푸시가 올 때 이 폰의 알림(전체 · `kids_sos` 채널)이 꺼져 있는지 보고, 바뀌었으면 `/p/ft {tk,en}` 으로 알린다(`K_FTSENT` = 토큰|0/1). 토큰을 못 받으면 1분 뒤 다시(다섯 번).
- 긴급 호출 알림은 `FLAG_INSISTENT`(확인 · 닫기까지 계속). 서버가 10분째 보내는 `quiet:1` 은 지웠다가 소리 없이 다시 올린다 — 같은 알림을 고쳐 쓰기만 하면 울리던 소리가 이어진다. 멈추는 곳은 `KidsPush.hush`: 확인 · 사람이 팝업을 닫음 · `callx`(취소 · 다른 가족이 확인). **팝업에 지도를 붙이려고 조용히 갈아 끼울 때(`closeSheet(true)`)는 멈추지 않는다.**
- `KidsHub.ackPut/flushAck`: 확인은 `kid.ack` 에 적어 두고 갈 때까지 보낸다(3시간). `sayBack`: 못 보낸 대화는 입력칸으로. `pill`: 가족 화면 밖 · 팝업 위의 안내(하단 토스트는 쓰지 않는다).
- 핀 종류 `t`(길 위의 점 + 시각 알약, 누를 수 없음) · `a`/`b`/`t` 핀 글은 8자까지(나머지는 4자). 읽는 곳이 셋이다: `ScreenCore.tmapPin` · `TileMapCore.encodePin` · `parsePins`. 요청 머리말 `x-ui: 2` — 없으면 서버가 옛 모양(출 · 도)으로 바꿔 준다.
- 확인: `shell_native`(s589) + Robolectric 으로 실제 허브를 서버와 이어 확인(알림 끔/켬 → 호출 팝업 → 끊긴 채 확인 → 이어지면 저절로 보냄 → 못 보낸 대화 → 지난 경로 그림). **실제 폰에서 알람이 계속 울리는지 · 무음 모드는 확인 전.**
- 제출(2027-01-01 00:17): 빌드 1249 를 플레이 프로덕션(100%)에 제출 — 직전 프로덕션은 1240(s586). s587 · s589 의 가족 연동만 들어 있다.
