// 길동무 — 탑승 중 도착시각 계산 모듈 (route-v2 Worker 에 붙여 넣는 순수 함수)
//
// ★ 원칙(YJ): "계산은 전부 엔진이 한다. 앱은 그리기만 한다."
//   예전에는 앱(www/index.html)이 역·정류장 통과 시각(_nodePassMs)을 보고 직접 도착시각을 다시 계산했다
//   (_recalcArrivalsFrom · _htlSanityCheck · _htlSnapBoardArr · _monoDisplayFix). 그 계산을 이 파일로 옮겨 다듬었다.
//   앱은 매번 '지금까지의 증거 전부'를 보내고, 이 함수가 노드별 도착시각을 돌려준다(상태 없음 = stateless).
//
// 입력  { nowMs, nodes:[{name,isSub,isBus,isWalk,isOrigin,lineName,planMin}], passes:[{idx,ms,src}], boarded,
//         timetable?:{boardIdx,times[]}, notDeparted?, platformWaiting?, live?:[{idx,ms}], boardNext?:{ms,src,allowEarlier,maxWaitMin}, boardArriveMs?, tzOffsetMin?, timetableFirst?(true 면 증거 없음을 연착으로 밀지 않는다), notYet?:[idx](GPS 가 '아직 안 닿음'이라 한 정류장 — 그 정류장은 연착으로 민다), opts? }
//   planMin : 처음 안내한 도착 예정(하루 안의 분, 자정을 넘으면 1440 이상). 앱이 덮어쓴 값이 아니라 '원래 값'을 항상 보낸다.
//   passes  : 통과 증거. src = 'board'(승차 확정) | 'move'(움직임 시작 시각 — 되짚어 찍은 값) | 'gps' | 'pf'(위치 채택) | 'cell'(기지국 선행) | 'drift'
//             같은 역에 증거가 여러 개여도 된다(예: 기지국 선행 + 뒤이은 PF 채택) — 어느 것을 믿을지는 여기서 정한다.
//   timetable: 첫 승차역의 정적 시각표 출발 분(승차 직후 한 번만 쓰인다)
// 출력  { arr:["HH:MM"…], etaMs:[ms…], schedMin:[분…], delayMin, anchorIdx, notes:[…], boardShiftMin?(승차 전만) }
//
// 이 파일은 의존성이 없다. 맨 아래 module.exports 는 시험(Node)용이고 Worker 에서는 함수 선언만 쓰인다.
'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// 조정값. 전부 '측정으로 고칠 수 있는' 값이다(근거는 각 줄 주석). 요청의 opts 로 덮어쓸 수 있다(민감도 점검용).
// ─────────────────────────────────────────────────────────────────────────────
var RIDE_ETA_DEFAULTS = {
  // ★ 2026-10-07 (PF 채택 지연): 위치 채택(PF)은 실제 통과보다 5~70초(평균 ≈ 37초) 늦게 찍힌다 → 실제 통과 ≈ 채택 시각 − 35초.
  pfLagSec: 35, pfLagMinSec: 5, pfLagMaxSec: 70,
  // 승차 확정이 실제 승차보다 늦은 정도: 보통 20~120초, 가끔(약 20%) 2~6.5분.
  //   ★ 2026-10-07: boardFloor(범위 밖 바닥 확률) 0.004 → 0.0008. 바닥이 높으면 '확정 지연 > 370초' 쪽으로 퍼진 평탄 꼬리가 분포의 10~90% 구간을 부풀려, 한쪽 봉우리가 분명한데도 값이 가운데로 끌려갔다.
  boardLagMinSec: 20, boardLagNormSec: 120, boardLateMinSec: 170, boardLagMaxSec: 370, boardNormW: 0.8, boardSoftMin: 0.25, boardFloor: 0.0008,
  // 기지국 선행 통과는 실제 통과보다 1~3분 이르다.
  cellLeadMinSec: 60, cellLeadMaxSec: 180,
  // GPS 통과: 가장 가까웠던 순간 ±15초
  gpsTolSec: 25,      // 2026-10-12: 15 → 25 (역 근처 확인 좌표의 시각 오차를 넉넉히: 정확도 60m 이내 좌표 + 반경 90~160m 최근접 판정)
  // 2026-10-12 (YJ: 시각이 1~2분씩 계속 바뀌어 보인다): 앱이 마지막으로 그린 지연 수준(prevLevelMin)과 새 수준 차이가 이 값(분) 안이면 그린 값을 유지한다. 새 통과 증거가 실제로 어긋남을 보일 때만 시각이 움직인다.
  levelDeadbandMin: 0.4,
  // ★ 2026-10-13: GPS 통과(영점)가 뒤 시각의 기준 — 통과 − 예정을 그대로 지연 수준으로(밀고 당김). 0 이면 예전(부드러운 추정)대로.
  zeroFollow: 1, zeroMaxJumpMin: 6,
  // ★ 2026-10-18 (개선 후보 1순위: 곡선 선로 위치 오차 등으로 GPS 통과 하나가 잘못 찍혀도 시각표 도착시각이 크게 흔들리지 않게 — '참고만 하고 시각표는 안 바꾼다'):
  //   한 구간에서 GPS 통과가 '하나뿐'(혼자)일 때, 그 통과가 기준 수준(앱이 마지막으로 그린 지연 prevLevelMin, 없으면 추정 수준, 없으면 시각표 0분)에서 zeroSoloMaxMin 분(기본 8) 넘게 벗어나면
  //   확인 안 된 증거로 두고 시각을 바꾸지 않는다(그 통과의 시각 자체는 증거로 계속 들고 간다). 같은 구간에서 GPS 통과가 하나 더 오면 더는 '혼자'가 아니므로 예전처럼 따른다(두 번째 통과가 확인해 준 셈).
  //   0 이면 끔(예전 동작). 작은 어긋남(zeroSoloMaxMin 안쪽)은 예전처럼 곧바로 밀고 당긴다.
  zeroSoloMaxMin: 8,
  // 움직임 시작(src 'move'): 앱이 위치 궤적에서 '달리기가 시작된 때'를 되짚어 찍은 값(앱: 탑승 증거가 선 시각 − 60초). 증거가 서는 때는 출발 뒤 25~120초라
  //   찍힌 값은 실제 출발보다 −35~+60초(이르거나 늦다)에 놓이고, 문턱 근처 오차 ±10초. (실측 전의 가정 — 실차 기록으로 보정할 값)
  moveLagMinSec: -35, moveLagMaxSec: 60, moveTolSec: 10,
  // ★ 2026-10-07 (원인: 승차 확정이 3~6분 늦으면 직후 PF 채택이 5초 간격으로 한꺼번에 몰려 찍힘): 앞 기록과 이 간격(초) 안에 찍힌 통과 = '몰림'.
  //   실제 통과보다 훨씬 늦은 시각이라 지연의 상한일 뿐이다 → 지연 수준을 정하는 데 쓰지 않는다.
  backlogGapSec: 12, burstExactSec: 6.5, burstAmbigW: 0.5,
  // 열차는 시각표 구간 소요의 60% 보다 빨리 달릴 수 없다(기존 앱 규칙 '앵커 하한'의 일반화). 뒤 통과가 이보다 빠르게 찍혔으면 앞 통과는 늦게 알게 된 기록이다.
  minRunRatio: 0.6, burstTolSec: 45,
  // 지연 수준을 정할 때 보는 '가장 최근 믿을 만한 통과' 개수(기존 앱: 최근 3개). 오래된 통과는 지연 변화를 못 따라가므로 버린다.
  levelWindow: 3,
  // 강건 가능도(robust): 통과 하나하나를 '맞다(지금 지연 수준을 알려 줌)'와 '이후 지연이 갑자기 바뀌었거나(구간 중 정차·서행) 이상치다'의 혼합으로 본다.
  //   그 통과 뒤 지나온 역 수 k 만큼 '바뀌었을' 확률 q = 1−(1−epsJump)^k + epsOut. 하드 창(levelWindow) 대신 오래된 통과는 서서히 영향이 줄고, 한 번의 엉뚱한 통과는 여러 통과가 한 목소리를 내면 무시된다.
  robust: 0, epsJump: 0.04, epsOut: 0.03, robustFloor: 0.03,
  //   hmm: 1 이면 위 아이디어를 변화점 필터로 정확히 푼다(통과를 순서대로 보며 사후분포를 이음). jumpScaleMin: 갑작스런 변화 폭(라플라스 척도, 분).
  earlyJumpMaxMin: 0,
  hmm: 1, bimodalSpanMin: 0, looseOnlyAtStart: 1, jumpUpScaleMin: 4, jumpDnScaleMin: 1.5, jumpUpW: 0.75, priorNegWideSd: 3.5,
  // 구간 안에서 지연은 서서히 변한다: 한 역당 변화폭(분, √역수로 늘어남)과, 늦어지는 쪽으로의 평균 기울기(분/역)
  driftPerStop: 0.12, driftBiasPerStop: 0.07,
  // 지연 사전 분포(분): 열차는 대개 예정 근처(좁은 봉우리) + 가끔 크게 어긋남(넓은 꼬리). 증거가 없을 때만 영향을 준다.
  priorDelayMin: 0.5, priorNarrowW: 0.5, priorNarrowSd: 3, priorWideSd: 8,
  // 범위 가장자리의 부드러움(분)
  softMin: 0.2,
  // 최종 지연 수준 = 확률 분포의 10~90% 구간 한가운데(둘로 갈리는 상황에서 어느 쪽이 맞아도 오차가 반으로 줄도록)
  quantile: 0.1,
  // ★ 2026-10-07 (몰림 증거를 확률로): 몰림 기록은 '실제 통과 + 채택 지연(5~70초) ≤ 기록'이라 가능도가 d 가 낮을수록 서서히 커지는 경사다.
  //   false 면 예전처럼 상한 계단(d ≤ 기록 − 5초)으로만 쓴다(되돌리기용).
  burstRamp: true,
  // 정적 시간표 스냅: 승차 확정 시각 N분 전까지의 열차만 후보(17:35 탑승인데 17:29 열차로 끌려가지 않게). 열차가 시각표보다 일찍 떠나지 않는다는 하한으로 쓴다.
  //   ★ 2026-10-07: 후보를 '확정 직전 snapCandMaxMin 분 안의 시각표 열차 전부'로 넓힘(확정이 늦은 경우 진짜 탄 열차는 더 앞 열차). 2분 안 열차 가중 1, 그보다 앞 열차 snapOldW,
  //   어느 후보에도 안 맞는 지연도 snapEps 만큼은 남겨 둔다(시각표를 벗어난 운행이 있어도 못박지 않게).
  snapBackMin: 2, snapLateMaxMin: 1.5, snapCandMaxMin: 6, snapEps: 0.5, snapOldW: 0.4,
  // 승차 전인데 예정 승차 시각이 '지금'보다 이만큼(분) 넘게 지났으면 경로 전체를 지금에 맞춘다(기존 _htlSanityCheck 의 40분)
  staleShiftMin: 40,
  // ★ 2026-10-07 (앱의 시각 계산을 엔진으로 옮김 — 'overdue' = 예전 앱의 _pfOverdueShift / _htlDelayTrack):
  //   앵커(마지막 통과) 뒤 첫 정차 노드의 예정 시각이 이만큼(초) 지났는데 도착 증거가 없으면 그만큼 늦는 것이다 → 그 노드를 '지금 + overdueExtraMin 분'으로 미루고 뒤를 같은 폭만큼 민다(최대 overdueMaxMin 분).
  //   엔진은 상태가 없어 매번 같은 식으로 다시 계산하므로 누적되지 않는다.
  // 정차 시간(초) — 실측 25초(표본 25,997). 시각표 기준 위치(pos)에서 도착 뒤 이만큼은 역 위에 머문다.
  // ★ 2026-10-16 (YJ: "역에 도착하면 마커가 바로 다음역으로 넘어간다 — GPS 영점을 고려해서 10초 동안 정차(노란색) 후 이동"): 25 → 10초.
  // ★ 2026-10-19 (YJ: "각 역에 도착하면 12초 동안 문이 열린다고 생각해줘 — 시간표상 역에 도착하면 12초 정지(정지 중엔 GPS 영점) 하고 다음 역으로. 버스는 네비게이션처럼 GPS 기준이니 적용 X"): 10 → 12초, 지하철 역에만(버스 정류장은 0).
  // ★ 2026-10-19 (YJ: "도착 후 역에 머무르는 시간을 20초로"): 12 → 20초.
  // ★ 2026-10-26 (YJ: 역에 도착한 뒤 다음 역으로 이동하는 게 너무 빠르다 — 약 10초 늦춰줘): 20 → 30초.
  // ★ 2026-10-29 s293 (YJ: "꼭 중간역 도착 후 15초 뒤에 다음 역 이동 중으로 나오게"): 30 → 15초(정차 표시 · 마커 모두).
  // ★ 2026-10-29 s294 (YJ: "도착 후 대기 시간은 20초로"): 15 → 20초.
  // ★ 2026-10-29 s321 (YJ: "GPS 도착 확정 후 15초는 노랑 마커로 멈췄다"): 20 → 15초.
  // ★ 2026-11-02 s380 (YJ: "역에 도착해서 대기하는 시간 3초 늘려줘"): 15 → 18초(정차 표시 · 마커 모두).
  stopDwellSec: 18,
  // 영점(GPS 통과)을 받은 역에서 마커가 멈춰 있어야 하는 시간(초). 통과 시각(영점이면 실제 통과 시각) + 이만큼까지 hold 로 알린다 — 시각표 기준 위치(pos)를 못 쓰는 경우에도 앱이 그린다.
  // ★ 2026-10-19 (YJ: 같은 요청): 12 → 20초 — 정차(pos)와 같은 값.
  // ★ 2026-10-26 (YJ: 같은 요청): 20 → 30초 — 정차(pos)와 같은 값.
  markerDwellSec: 18,
  // ★ 2026-10-14 (YJ: 인천1호선(실시간 위치 없음) 시험 — 도착 표시가 약 15초 늦다 → 현재보다 10초 일찍 도착으로 판정): 시각표 기준 위치(pos)에서 '중간 경로역'(승차역·최종 목적지 제외)에 닿았다고 보는 시각을
  //   표시 도착 시각보다 이만큼(초) 앞당긴다. 0 이면 끔. 표시하는 도착 시각(etaMs·arr)은 그대로이고 마커·오버레이가 읽는 pos(from/to/t0/t1/segs)만 당겨진다. (영점 창은 ride-track zeroLeadSec 가 같이 일찍 열린다)
  // ★ 2026-10-15 (YJ: 마커가 다음 역에 너무 일찍 올라간다 → 10초를 5초로): 값만 10 → 5.
  // ★ 2026-11-05 s442 (YJ: "도착시간을 3초 더 늦게"): 5 → 2초(당김을 3초 줄인다).
  arriveEarlySec: 2,
  // ★ 2026-10-15 (YJ: "계속 5초씩 땡기니까 조금 안 맞는다. 경유역에 도착하며 영점을 맞추고, 도착시간을 초 단위로 다시 맞춘 뒤 이후 마커 도착 표시를 5초 당기자 — 역·정류장마다 영점을 잡고 가니 마커가 빨리 도착했다고 안 나올 것"):
  //   당김(arriveEarlySec)은 GPS 영점(src 'gps' 통과)이 하나라도 잡힌 뒤, 그 영점 역보다 뒤의 중간역에만 적용한다 — 영점이 없으면(승차 직후·지하) 시각표 그대로.
  //   영점이 잡히면 뒤 도착 시각(etaMs)이 초 단위로 맞춰지고(ride-track 영점 보간), 그 맞춰진 시각에서 5초만 당긴다. false 로 두면 예전처럼 항상 당긴다.
  arriveEarlyAfterZero: true,
  // ★ 2026-11-02 s379 (YJ: "실시간 없는 호선만 도착 시간을 20초 앞으로 · 지금 기준 · 확정(지난) 역은 건드리지 않는다"): 실시간 위치가 없는 지하철 노선(예: 인천1호선)의 '아직 통과 증거가 없는 뒤 역'(가장 뒤 통과 증거보다 뒤)
  //   도착 시각을 이만큼(초) 당겨 보인다. 서울 실시간 노선(1~9호선 등)·버스·도보·승차역·이미 통과 증거가 있는 역은 그대로. 0 이면 끔.
  // ★ 2026-11-02 s380 (YJ: "도착 확정이 너무 빨리 난다 · 도착시간 10초 미뤄줘"): 20 → 10초.
  // ★ 2026-11-05 s442 (YJ: "도착시간을 3초 더 늦게"): 10 → 7초.
  nrtEarlySec: 7,
  // ★ 2026-11-16 s456 (YJ: "경로는 무조건 시간표 기반 — 아라 06:18 열차가 06:21 → 06:17 → 06:19 → 06:21 로 오락가락한다"): 지하철로 갈아탈 때 승강장까지 걷는 시간(초).
  //   앞 구간(버스 등)이 늦어도 열차는 시각표대로 온다 — '앞 구간 하차 + 이만큼'이 처음 안내한 열차 출발 전이면 그 열차 그대로, 넘으면 그 역 시각표(node.tt = 출발 분 목록)의 다음 열차.
  //   시각표를 모르면(node.tt 없음) 예전처럼 늦은 만큼 민다(환승역에 내리면 /board-live 가 시각표 다음 차로 맞춘다). 환승 대기가 묻는 기준(ride-standby RS_BLX_PLAT_MS 1분)과 같다.
  xferPlatSec: 60,
  // 같은 판단을 붙드는 폭(초): 버스 지연 추정이 수십 초씩 오르내려도 '그 열차 그대로 ↔ 다음 열차'가 걸음마다 뒤집히지 않게 — 직전 판단(input.prevXfer)을 이만큼 넘게 벗어나야 바꾼다.
  xferHystSec: 45,
  // ★ 2026-10-14 (실기기 로그: 부평에서 마커가 멈췄다 — 구간표가 14구간뿐이라 응답이 끊긴 26분 뒤 끝났다): 남은 구간 전부를 준다(상한은 안전장치).
  // ★ 2026-10-28 s268 (YJ: "GPS 영점 실패 → 시간표대로 가다가 연속 3회 실패하면 실시간 API 로 내 차량 위치 맞추기" — s231 의 '역 앞 대기'는 없앴다):
  //   지하철 구간(pos 가 있을 때)에서 승차역 뒤 holdAfterStops 번째 정류장부터, 통과 증거(gps·move·pf)가 그 정류장 이후로 없고 예정 시각 + holdGraceSec 이 지났으면 '도착 확정 실패'다.
  //   마커는 세우지 않고 시각표대로 간다. 실패한 노드 번호 목록을 pos.miss 로 준다 — 엔진(ride-standby)이 연속 실패를 세어 GPS 탐색(2회)·실시간 API(3회, 서울 실시간 노선만)를 켠다. 0 이면 끔.
  holdAfterStops: 1,
  holdGraceSec: 60,
  posSegCount: 80,        // pos.segs — 앞으로 그릴 구간 수(응답이 끊겨도 시각표대로 끝까지 이어 그리게)
  notYetLeadSec: 15,
  overdueSec: 60, overdueMaxMin: 15, overdueExtraMin: 0.5, overdueGain: 1, overdueMode: 'clamp',
  // 승강장에서 열차를 기다리는 중(platformWaiting): 예정 출발이 platMinOverMin 분 넘게 지났고 platGraceMin 분 안이면 늦는 것으로 보고 승차역부터 '지금 + platExtraMin 분'으로 민다(예전 앱의 _platformLateShift).
  platMinOverMin: 1, platGraceMin: 4, platExtraMin: 0.5,
  // 실시간 도착정보(live: 앱이 서울 열린데이터 등에서 받아 보내는 '이 역에 이 시각에 도착')가 현재 계산과 이만큼(초) 이상 어긋나면 그 노드를 그 시각으로 맞추고 뒤를 같은 폭만큼 민다(예전 앱의 _rtArrPoll → _htlShiftFrom).
  liveMinSec: 20, liveMaxSec: 900,
  // 실시간 도착정보를 구간 지연 필터의 측정값으로 쓴다(liveHmm=1): 표준편차 liveSdSec 의 가우시안 + 엉뚱한 열차를 집었을 확률 epsLive 의 이상치 혼합.
  liveHmm: 1, liveSdSec: 30, epsLive: 0.35,
  // 다음 차 시각(boardNext)을 반영하는 최대 대기(분) — 첫차 대기·운행 종료 같은 값은 반영하지 않는다(예전 앱 _maxWait)
  boardMaxWaitMin: 30,
  // 표시 반올림: 'round'(가장 가까운 분) | 'floor'(내림 — 예전 앱)
  rounding: 'floor',
  // ★ 2026-10-19 (YJ: "역 도착 시간이 06시38분이면 우리는 06시38분30초에 도착했다고 확정한다 — 거기서부터는 이전 규칙을 따른다"): 시각표의 분 단위 시각(06:38)은 그 분 안(38:00~38:59)의 어느 때든 될 수 있어 가운데(:30)를 도착으로 본다.
  //   예정 시각(planMs)을 이만큼(초) 뒤로 놓고, 화면 시각(HH:MM)은 분의 몫(floor)으로 쓴다 — 06:38:30 은 '06:38' 로 보인다.
  // ★ 2026-10-19 (YJ: "지하철 도착을 확정하는 마커도 20초쯤 빠른 것 같다"): :30 → :50 — 06:38 이면 06:38:50 에 도착으로 확정한다(그 뒤 20초 정차 → 06:39:10 에 출발). 화면 시각은 여전히 분의 몫이라 06:38.
  // ★ 2026-10-29 s294 (YJ: "도착시간이 7시10분이면 7시10분30초처럼 정시에서 랜덤으로 20~30초 뒤로"): 노드마다 정시(:00)에서 planSecMin~planSecMax 초 뒤(노드 이름·예정 분으로 정한 값 — 같은 입력이면 늘 같다).
  //   planSecOffset 을 숫자로 주면(옵션) 모든 노드를 그 초로 고정한다(시험·옛 규칙 :50 / 0).
  planSecMin: 20, planSecMax: 30
};
// 노드마다 안정적인 '무작위' 초(FNV-1a) — 매 5초 다시 계산해도 값이 바뀌지 않는다(바뀌면 마커가 떤다). 자바 RideEtaJ.planSec 와 같은 식.
function _rePlanSec(nd, O) {
  if (O.planSecOffset != null && isFinite(+O.planSecOffset)) return +O.planSecOffset;
  var lo = +O.planSecMin, hi = +O.planSecMax;
  if (!isFinite(lo) || !isFinite(hi) || hi < lo) return 0;
  var s = String((nd && nd.name) || '') + '|' + String(nd && nd.planMin), h = 2166136261 | 0, c;
  for (c = 0; c < s.length; c++) { h ^= s.charCodeAt(c); h = Math.imul(h, 16777619); }
  return lo + ((h >>> 0) % (Math.floor(hi - lo) + 1));
}

// ★ s456: 시각표가 준 분(HH:MM:00)을 그 노드의 예정 초(:20~:30, _rePlanSec)와 같은 자리로 옮긴다 — 같은 열차면 예정 시각과 정확히 같다.
//   (예전엔 :00 그대로 맞춘 뒤 '실시간 없는 노선 7초 당김'이 겹쳐 06:18 열차가 06:17:53 = 화면 '06:17' 로 보였다.) tt 가 참인 답(시각표)만 옮기고 실시간 답은 받은 시각 그대로.
function _reTtMs(ms, nd, O, tt) { return tt ? +ms + _rePlanSec(nd, O) * 1000 : +ms; }
// ★ s456: 그 역 시각표(nd.tt = 하루 안의 출발 분 목록)에서 내가 승강장에 닿은 뒤(reachMs) 처음 떠나는 열차의 시각(ms, 예정 초 자리 유지) | null(목록이 없거나 1시간 안에 없음)
// s535: 시각표에서 내가 승강장에 닿은 뒤 처음 떠나는 열차 중 계획 열차보다 이른 것(없으면 null)
function _reTtEarly(nd, reachMs, planMsK) {
  var tt = nd && nd.tt, pm = nd ? +nd.planMin : NaN, best = null, j;
  if (!Array.isArray(tt) || !isFinite(pm)) return null;
  for (j = 0; j < tt.length; j++) {
    var t = +tt[j]; if (!isFinite(t)) continue;
    var ms = planMsK + _reFold(t - pm) * 60000;
    if (ms >= reachMs && ms < planMsK - 30000 && planMsK - ms <= 3600000 && (best == null || ms < best)) best = ms;
  }
  return best;
}
function _reTtNext(nd, reachMs, planMsK, O) {
  var tt = nd && nd.tt, pm = nd ? +nd.planMin : NaN, best = null, j;
  if (!Array.isArray(tt) || !isFinite(pm)) return null;
  for (j = 0; j < tt.length; j++) {
    var t = +tt[j]; if (!isFinite(t)) continue;
    var ms = planMsK + _reFold(t - pm) * 60000;
    if (ms >= reachMs && ms > planMsK && ms - planMsK <= 3600000 && (best == null || ms < best)) best = ms;
  }
  return best;
}
// ★ s584 (YJ 12-28: "18분 다음 열차는 28분인데 자기 맘대로 나와 — 지하철은 무조건 시간표 기준"): 그 역 시각표 열차들의 시각(ms, 예정 초 자리)을 시간순으로. 목록이 없으면 null.
function _reTtAll(nd, planMsK) {
  var tt = nd && nd.tt, pm = nd ? +nd.planMin : NaN, o = [], j;
  if (!Array.isArray(tt) || !tt.length || !isFinite(pm)) return null;
  for (j = 0; j < tt.length; j++) { var t = +tt[j]; if (isFinite(t)) o.push(planMsK + _reFold(t - pm) * 60000); }
  return o.sort(function (a, b) { return a - b; });
}
function _reTtFrom(l, ms) { for (var j = 0; j < l.length; j++) if (l[j] >= ms) return l[j]; return null; }      // ms 뒤 처음 떠나는 열차
var RE_TT_HOLD_MS = 120000;      // 떠날 시각이 지나도 이만큼은 그 열차로 둔다(지금 타는 중일 수 있다 — ride-standby RS_BL_HOLD_MIN 과 같다)
function _reFold(d) { return d - Math.round(d / 1440) * 1440; }          // 자정 접힘: 차이를 ±12시간 안으로
function _reHHMM(ms, tzMin, rounding) {
  var m = (ms + tzMin * 60000) / 60000;
  m = (rounding === 'floor') ? Math.floor(m + 1e-9) : Math.round(m);
  m = ((m % 1440) + 1440) % 1440;
  var h = Math.floor(m / 60), mi = m % 60;
  return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
}
function _reMin(ms, tzMin) { var m = ((ms + tzMin * 60000) / 60000) % 1440; return (m + 1440) % 1440; }
function _reIsTransit(n) { return !!n && !n.isWalk && !n.isOrigin && (!!n.isSub || !!n.isBus); }
function _reLegPos(nodes, n) {      // 같은 노선·같은 종류의 이어진 정차 노드에서 이 노드가 승차역 뒤 몇 번째인가(승차역 = 0)
  var c = 0, j = n, nd = nodes[n];
  while (j > 0) { var pv = nodes[j - 1]; if (_reIsTransit(pv) && _reIsTransit(nd) && !!pv.isBus === !!nd.isBus && (pv.lineName || '') === (nd.lineName || '')) { c++; j--; } else break; }
  return c;
}
function _reMerge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }
function _reSrcPri(src) { return src === 'gps' ? 6 : src === 'move' ? 5 : src === 'pf' ? 4 : src === 'drift' ? 3 : src === 'board' ? 2 : 1; }

// ─────────────────────────────────────────────────────────────────────────────
// 본체
// ─────────────────────────────────────────────────────────────────────────────
// ── 표시 이름(2026-10-13 YJ: "역 이동중에는 다음역이름(이동중) 이렇게, 역·버스 이름은 최대 6글자 뒤는 …. 계산은 엔진이 앱은 그림만") ─────────────────
//   입력 { op:'labels', names:[역·정류장 이름…], lines?:[버스·노선 이름…], max?:6, movingSuffix?:'(이동중)' }
//   출력 { v, max, labels:{ <이름>:{ s:'짧은 이름', m:'짧은 이름(이동중)' } }, lines:{ <노선>:'짧은 이름' } }
//   글자는 코드 포인트 단위로 센다(한글 한 글자 = 1). max 를 넘으면 앞 max 글자 + '…'. 앱은 받은 값을 그대로 그린다(없으면 원래 이름).
function reShort(name, max) {
  var s = String(name == null ? '' : name).replace(/\s+/g, ' ').trim(), a = Array.from(s);
  return a.length > max ? a.slice(0, max).join('') + '\u2026' : s;
}
function rideLabels(input) {
  var max = isFinite(input && input.max) && input.max > 0 ? Math.floor(input.max) : 6, suf = (input && typeof input.movingSuffix === 'string') ? input.movingSuffix : '(이동중)';
  var out = { v: 1, max: max, labels: {}, lines: {} }, i, n;
  var names = (input && input.names) || [], lines = (input && input.lines) || [];
  for (i = 0; i < names.length && i < 400; i++) { n = names[i]; if (n == null || out.labels[n]) continue; var sh = reShort(n, max); out.labels[n] = { s: sh, m: sh + suf }; }
  for (i = 0; i < lines.length && i < 400; i++) { n = lines[i]; if (n == null || out.lines[n]) continue; out.lines[n] = reShort(n, max); }
  return out;
}
// ★ 2026-10-16 (YJ: "경로 선택하면 탑승 버튼 생성 · 환승이 있으면 환승 버튼이 위에서 내려오며 탑승을 밀어 내리고 · 마지막 탑승 확정 땐 도착 버튼이 아래에서 올라오며 환승을 밀어 올림. 계산은 엔진이, 그림은 앱이 · 애니메이션은 네이티브"):
//   경로 카드 맨 아래 줄의 오른쪽 칸(slot)이 무엇인지·어떻게 바뀌는지는 엔진이 정한다. 앱은 증거(확정 여부·구간별 탑승 확정)만 보내고, 받은 칸·전환 종류를 네이티브가 그린다.
//   입력 { op:'row', locked:bool, legs:[{done:bool}], prev:'none'|'board'|'transfer'|'arrive'|null }
//   출력 { v, slot:'none'|'board'|'transfer'|'arrive', label, leg(다음에 탈 구간 번호, 도착이면 -1), transfers(경로의 환승 횟수), cols(2|3 — 한 줄의 칸 수, 칸 너비는 모두 같다),
//          anim:{ kind:'none'|'push_in'|'push_out'|'slide_down'|'slide_up', ms, ease:[x1,y1,x2,y2] } }
//   칸: 확정 전 none(2칸) → 확정 뒤 첫 구간 탑승 전 board('탑승') → 첫 구간을 탔고 아직 탈 구간이 남았으면 transfer('환승') → 마지막 구간까지 탔으면 arrive('도착').
//   전환: none→어떤 칸(push_in: 왼쪽 두 버튼이 줄고 오른쪽에서 밀고 들어옴) · 칸→none(push_out: 반대) · board→transfer / arrive→board / arrive→transfer(slide_down: 새 칸이 위에서 내려오며 옛 칸을 아래로 밀어냄) ·
//          transfer→board / transfer→arrive / board→arrive(slide_up: 새 칸이 아래에서 올라오며 옛 칸을 위로 밀어냄). 되돌리기(탑승 되돌림)는 같은 규칙의 반대 방향이 된다.
var ROW_ANIM = { pushMs: 420, slideMs: 380, ease: [0.2, 0, 0, 1] };
function rideRow(input) {
  var legs = (input && input.legs) || [], L = legs.length, b = 0, i;
  for (i = 0; i < L; i++) { if (legs[i] && legs[i].done) b++; else break; }
  var slot = 'none', label = '', leg = -1;
  if (input && input.locked === true && L > 0) {
    if (b >= L) { slot = 'arrive'; label = '도착'; leg = -1; }
    else if (b === 0) { slot = 'board'; label = '탑승'; leg = 0; }
    else { slot = 'transfer'; label = '환승'; leg = b; }
  }
  var prev = (input && input.prev) || 'none', kind = 'none';
  if (prev !== 'none' && prev !== 'board' && prev !== 'transfer' && prev !== 'arrive') prev = 'none';
  if (prev !== slot) {
    if (prev === 'none') kind = 'push_in';
    else if (slot === 'none') kind = 'push_out';
    else if ((prev === 'board' && slot === 'transfer') || (prev === 'arrive')) kind = 'slide_down';
    else kind = 'slide_up';      // transfer→board · transfer→arrive · board→arrive
  }
  return { v: 1, slot: slot, label: label, leg: leg, transfers: Math.max(0, L - 1), cols: slot === 'none' ? 2 : 3,
    anim: { kind: kind, ms: (kind === 'push_in' || kind === 'push_out') ? ROW_ANIM.pushMs : (kind === 'none' ? 0 : ROW_ANIM.slideMs), ease: ROW_ANIM.ease.slice() } };
}
// ★ 2026-10-17 (YJ: "도착 전 순서 — 최종 경로의 마지막 대중교통 하차 7분 전에 추천 · 2정거장 전 하이라이트 · 1정거장 전 내릴 준비 + 응원 · 하차 판정 3분 뒤 앱 종료.
//   기준은 최종 목적지 도착이 아니라 '마지막 대중교통을 내리는 순서'. 계산은 엔진이, 앱은 그림만"):
//   입력 { op:'arrive', nowMs, nodes:[{isWalk,isOrigin,isSub,isBus,lineName,name,lat,lng,ms(도착 시각 ms|null)}…], idx(현재 진행 노드 번호, 모르면 -1), riding:bool(지금 차량 안), hold:bool(환승 승차 대기),
//          alighted:bool(앱이 가진 하차·도착 확인 증거), alightedAt:ms|null(앞서 엔진이 준 하차 판정 시각), preMin?:7, quitAfterSec?:180, wx?:{rainy,snowy,temp}, tzMin?:540 }
//   출력 { v, ok, alight:{idx,name,lat,lng,ms}, legStart(마지막 구간을 탄 노드 번호), left(내릴 역까지 남은 정거장 수, 마지막 구간을 타는 중일 때만 아니면 null),
//          level(0|2|1 — 2=두 정거장 전 · 1=한 정거장 전), pre(0|1 — 세 정거장 전), reco:{fromMs,untilMs,ttlMs}(추천 문구를 보이는 시각 창 + 추천이 만들어진 지 이만큼(ms)이 지나면 묵은 것으로 보고 숨긴다),
//          getoff:{title,cheer}(내릴 준비 문구 — 날짜·시간·날씨에 맞춘 응원), alighted:bool, alightedAt, quitAtMs(하차 판정 + quitAfterSec | null), nextAtMs(다음에 다시 물을 시각) }
//   앱은 now 가 reco 창 안인지만 비교하고, 받은 level·문구·quitAtMs 를 그대로 그린다. 값이 모자라면(ok:false) 그리지 않는다.
//   ★ 2026-10-19 (s62, YJ: "하단문구가 계속 사라졌다 나왔다"): reco.holdMs — 오버레이 맨 아래 줄(추천·내릴 준비)이 한 번 보인 뒤 입력(진행 칸·승차 판정)이 잠깐 흔들려도 이만큼(기본 30초)은 그대로 둔다. 앱은 마지막으로 보인 시각과 비교만 한다.
//   ★ 2026-10-19 (s61): 오버레이 추천 줄 '보임 시점'(도착 7분 전~30초 뒤 · 묵은 추천 25분)의 숫자도 이 창(fromMs·untilMs·ttlMs)이 정한다 — 앱은 지금 시각과 비교만 한다.
var ARRIVE_DEFAULTS = { preMin: 7, quitAfterSec: 180, recoEndSec: 30, recoTtlSec: 1500, rowHoldSec: 30, tzMin: 540 };
var ARR_CHEER = {
  rain:    ['빗길 미끄러우니 천천히 내려요', '비 오는 날, 우산 챙기고 조심히 가요'],
  snow:    ['눈길 미끄러우니 천천히 내려요', '눈 오는 날, 발밑 조심해요'],
  cold:    ['쌀쌀해요, 따뜻하게 다녀요', '추운 날, 목도리 단단히 해요'],
  hot:     ['더운 날, 물 한 모금 챙겨요', '더위에 지치지 않게 천천히 가요'],
  friEve:  ['한 주 고생했어요, 주말 잘 보내요', '금요일 밤이에요, 푹 쉬어요'],
  monMorn: ['월요일도 가볍게 시작해요', '이번 주도 응원할게요'],
  weekend: ['즐거운 주말 보내요', '쉬는 날, 여유롭게 즐겨요'],
  payday:  ['월급날이에요, 오늘은 나를 챙겨요', '월급날, 맛있는 것 하나쯤 괜찮아요'],
  morning: ['오늘도 좋은 하루 보내요', '아침부터 고생 많아요, 화이팅이에요', '좋은 일이 기다리는 하루가 되길요'],
  midday:  ['점심 맛있게 먹고 힘내요', '오후도 거뜬히 해낼 수 있어요'],
  afternoon: ['남은 오후도 화이팅이에요', '조금만 더, 잘하고 있어요'],
  evening: ['오늘 하루도 수고 많았어요', '퇴근길 고생했어요, 푹 쉬어요'],
  night:   ['늦은 시간까지 고생했어요', '오늘 하루 정말 수고했어요'],
  late:    ['늦은 밤 조심히 들어가요', '고단한 하루, 푹 쉬어요']
};
function reArrCheer(nowMs, tzMin, wx) {
  var m = _reMin(nowMs, tzMin), h = Math.floor(m / 60), d = new Date(nowMs + tzMin * 60000), dow = d.getUTCDay(), dom = d.getUTCDate();
  var key;
  if (wx && wx.snowy) key = 'snow';
  else if (wx && wx.rainy) key = 'rain';
  else if (wx && isFinite(wx.temp) && wx.temp <= 3) key = 'cold';
  else if (wx && isFinite(wx.temp) && wx.temp >= 28) key = 'hot';
  else if (dow === 5 && h >= 17) key = 'friEve';
  else if (dow === 1 && h >= 5 && h < 11) key = 'monMorn';
  else if (dow === 0 || dow === 6) key = 'weekend';
  else if (dom >= 24 && dom <= 26 && h >= 11) key = 'payday';
  else key = h < 5 ? 'late' : h < 10 ? 'morning' : h < 14 ? 'midday' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
  var L = ARR_CHEER[key], seed = d.getUTCFullYear() * 400 + (d.getUTCMonth() + 1) * 31 + dom + h * 3;
  return L[Math.abs(seed) % L.length];
}
function rideArrive(input) {
  var nodes = (input && input.nodes) || [], n = nodes.length, i, now = +(input && input.nowMs);
  if (!isFinite(now)) now = Date.now();
  var O = _reMerge(ARRIVE_DEFAULTS, input && input.opts);
  var preMin = isFinite(input && input.preMin) && input.preMin > 0 ? +input.preMin : O.preMin;
  var quitSec = isFinite(input && input.quitAfterSec) && input.quitAfterSec >= 0 ? +input.quitAfterSec : O.quitAfterSec;
  var tz = isFinite(input && input.tzMin) ? +input.tzMin : O.tzMin;
  var ai = -1;
  for (i = n - 1; i >= 0; i--) { if (_reIsTransit(nodes[i])) { ai = i; break; } }
  if (ai < 0) return { v: 1, ok: false, reason: 'no_transit' };
  var an = nodes[ai], ams = (an.ms != null && isFinite(+an.ms)) ? +an.ms : null;
  if (ams == null) return { v: 1, ok: false, reason: 'no_time', alight: { idx: ai, name: an.name || '' } };
  var ls = ai;
  while (ls > 0) { var pv = nodes[ls - 1], cu = nodes[ls]; if (_reIsTransit(pv) && !!pv.isBus === !!cu.isBus && (pv.lineName || '') === (cu.lineName || '')) ls--; else break; }
  var idx = isFinite(input && input.idx) ? Math.floor(+input.idx) : -1;
  var riding = !!(input && input.riding === true) && !(input && input.hold === true);
  var onFinal = riding && idx >= ls && idx <= ai;
  var left = onFinal ? ai - idx : null;
  var level = onFinal ? (left === 2 ? 2 : (left <= 1 ? 1 : 0)) : 0;
  var alighted = !!(input && input.alighted === true) || (idx >= 0 && idx > ai);
  var prevAt = +(input && input.alightedAt);
  var alightedAt = alighted ? (isFinite(prevAt) && prevAt > 0 ? prevAt : now) : null;
  var quitAtMs = alighted ? alightedAt + quitSec * 1000 : null;
  var fromMs = ams - preMin * 60000, untilMs = ams + O.recoEndSec * 1000, ttlMs = O.recoTtlSec * 1000;
  var nxt = null, ts = [fromMs, untilMs, quitAtMs];
  for (i = 0; i < ts.length; i++) if (ts[i] != null && ts[i] > now && (nxt == null || ts[i] < nxt)) nxt = ts[i];
  return {
    v: 1, ok: true, alight: { idx: ai, name: an.name || '', lat: an.lat != null ? an.lat : null, lng: an.lng != null ? an.lng : null, ms: ams },
    legStart: ls, idx: idx, left: left, level: level, pre: (onFinal && left === 3) ? 1 : 0,
    reco: { fromMs: fromMs, untilMs: untilMs, ttlMs: ttlMs, holdMs: O.rowHoldSec * 1000 },
    getoff: { title: '내릴 준비를 해주세요', cheer: reArrCheer(now, tz, input && input.wx) },
    alighted: alighted, alightedAt: alightedAt, quitAtMs: quitAtMs, nextAtMs: nxt
  };
}
// 진입: 도착시각 계산(_rideEtaCore) + (timetableFirst 일 때) 지금 열차가 어느 역 사이 어디쯤인지(pos)
function rideEta(input) {
  if (input && input.op === 'labels') return rideLabels(input);
  if (input && input.op === 'row') return rideRow(input);
  if (input && input.op === 'arrive') return rideArrive(input);
  var r = _rideEtaCore(input);
  try { r.hold = _reHold(input, r); } catch (eH) { r.hold = null; }
  try { if (input && input.timetableFirst === true && input.notDeparted !== true && r && r.etaMs) r.pos = _rePos(input, r); } catch (e) { r.pos = null; }
  return r;
}
// ★ 2026-10-13 (YJ: "계산은 엔진이, 그림은 앱이"): 시각표 기준 위치. 앱은 이 구간(from→to)과 t0·t1 시각만 받아 그 사이를 시간 흐름대로 그린다(위치 계산 없음).
//   from = 도착 시각이 지난 마지막 노드(단, 통과 증거가 더 앞서 있으면 그 노드 = 바닥), to = 그 다음 노드. 정차(stopDwellSec) 동안은 역 위(ratio 0), 이후 to 의 도착 시각까지 0→1.
function _rePos(input, r) {
  var O = _reMerge(RIDE_ETA_DEFAULTS, input.opts), nodes = input.nodes || [], out = r.etaMs, nowMs = +input.nowMs, idxs = [], i, fl = -1;
  if (!isFinite(nowMs)) nowMs = Date.now();
  for (i = 0; i < nodes.length; i++) if (out[i] != null) idxs.push(i);
  if (!idxs.length) return null;
  var ps = input.passes || [];
  for (i = 0; i < ps.length; i++) { var pi = +ps[i].idx; if (isFinite(pi) && pi >= 0 && pi < nodes.length && pi > fl) fl = pi; }
  // 중간 경로역(승차역·최종 목적지 제외)은 arriveEarlySec 만큼 일찍 닿은 것으로 본다 — idxs 안의 자리 k 로 판단
  var early = Math.max(0, +O.arriveEarlySec || 0) * 1000, last = idxs.length - 1, zeroIdx = -1;
  if (O.arriveEarlyAfterZero !== false) { for (i = 0; i < ps.length; i++) { var zi = +ps[i].idx; if (ps[i].src === 'gps' && isFinite(zi) && zi > zeroIdx) zeroIdx = zi; } if (zeroIdx < 0) early = 0; }   // 영점이 없으면 당기지 않는다
  function eff(kk) { return out[idxs[kk]] - ((kk > 0 && kk < last && idxs[kk] > zeroIdx) ? early : 0); }
  var f = idxs[0], k;
  for (k = 0; k < idxs.length; k++) { if (eff(k) <= nowMs) f = idxs[k]; else break; }
  if (fl > f) f = fl;
  var pos = -1;
  for (k = 0; k < idxs.length; k++) if (idxs[k] === f) { pos = k; break; }
  if (pos < 0) { for (k = 0; k < idxs.length; k++) if (idxs[k] > f) { pos = Math.max(0, k - 1); break; } if (pos < 0) pos = idxs.length - 1; f = idxs[pos]; }
  // s268: 도착 확정 실패 목록(pos.miss) — 마커는 세우지 않는다(시각표대로 전진, 다음 역 영점에서 맞춘다)
  var missL = [], cf = -1;
  if (+O.holdAfterStops > 0) {
    for (i = 0; i < ps.length; i++) { var sr0 = ps[i].src, pi0 = +ps[i].idx; if ((sr0 === 'gps' || sr0 === 'move' || sr0 === 'pf') && isFinite(pi0) && pi0 > cf) cf = pi0; }
    for (k = 1; k < idxs.length; k++) {
      var nI = idxs[k]; if (nI <= cf || !nodes[nI] || !nodes[nI].isSub || _reLegPos(nodes, nI) < +O.holdAfterStops) continue;
      if (eff(k) + (+O.holdGraceSec || 0) * 1000 <= nowMs) missL.push(nI); else break;
    }
  }
  if (pos >= idxs.length - 1) return { from: f, to: f, t0: null, t1: null, ratio: 0, moving: false, floor: fl, segs: [] };
  var dwMs = function (nodeIdx) { var nn = nodes[nodeIdx]; return (nn && nn.isBus) ? 0 : O.stopDwellSec * 1000; };      // 정차(문 열림)는 지하철 역만 — 버스는 GPS 기준이라 정차를 두지 않는다
  var t = idxs[pos + 1], t0 = eff(pos) + dwMs(idxs[pos]), t1 = eff(pos + 1);
  if (!(t1 - t0 >= 5000)) t0 = eff(pos);
  var ratio = t1 > t0 ? Math.max(0, Math.min(1, (nowMs - t0) / (t1 - t0))) : 0;
  // ★ 2026-10-13 (YJ: 마커가 갑자기 멈추고 노란색 — 백그라운드에서 엔진 응답이 끊기면 마지막 구간이 끝난 채 굳었다): 앞으로의 구간 전부를 함께 준다.
  //   앱은 '지금 시각이 어느 구간(a~t1)에 드는지' 찾아 그리기만 한다 — 응답이 몇 분 끊겨도 시각표대로 이어서 그린다(새 증거가 오면 엔진이 다시 계산한다).
  var segs = [], q, lim = Math.min(idxs.length - 1, pos + O.posSegCount);
  for (q = pos; q < lim; q++) {
    var fa = idxs[q], fb = idxs[q + 1], s0 = eff(q) + dwMs(fa), s1 = eff(q + 1);
    if (!(s1 - s0 >= 5000)) s0 = eff(q);
    segs.push({ from: fa, to: fb, a: eff(q), t0: s0, t1: s1 });
  }
  var outP = { from: f, to: t, t0: t0, t1: t1, ratio: Math.round(ratio * 1000) / 1000, moving: ratio > 0 && ratio < 1, floor: fl, segs: segs };
  if (missL.length) outP.miss = missL;
  return outP;
}
// ★ 2026-10-16: 정차 표시 — 가장 앞선 통과(영점 gps · 위치 채택 pf · 움직임 move)가 난 역에서 markerDwellSec 동안은 마커를 그 역 위에 세운다.
//   시각은 엔진이 정한 그 역의 통과 시각(etaMs — gps 는 실제 통과 시각, pf 는 채택 지연을 뺀 값)이다. 앱은 now < untilMs 인 동안 정지(노란색)로 그리기만 한다.
//   승차 확정(board)·기지국 선행(cell)은 도착이 아니므로 세우지 않는다. 마지막 역(목적지)도 그리지 않는다(도착 처리는 따로).
function _reHold(input, r) {
  var O = _reMerge(RIDE_ETA_DEFAULTS, input && input.opts), ps = (input && input.passes) || [], nodes = (input && input.nodes) || [], now = +(input && input.nowMs), i, best = null;
  if (!isFinite(now)) now = Date.now();
  var dw = Math.max(0, +O.markerDwellSec || 0) * 1000;
  if (!dw || !r || !r.etaMs) return null;
  for (i = 0; i < ps.length; i++) {
    var P = ps[i], ix = +(P && P.idx), sr = (P && P.src) || 'pf';
    if (!isFinite(ix) || ix < 0 || ix >= nodes.length - 1 || sr === 'board' || sr === 'cell' || sr === 'drift') continue;
    if (nodes[ix] && nodes[ix].isBus) continue;        // 버스 정류장은 정차(hold)를 두지 않는다(2026-10-19)
    if (r.etaMs[ix] == null) continue;
    if (!best || ix > best.idx) best = { idx: ix, src: sr, ms: +P.ms };
  }
  if (!best) return null;
  // 정차 시작 = 앱이 그 통과를 기록한 시각(P.ms). 영점(gps)은 실제 통과 시각이고, 위치 채택(pf)은 실제보다 5~70초 늦게 찍히지만 '도착을 알아챈 때'부터 멈춰 보인 뒤 가야
  //   마커가 한 역을 건너뛰어 보이지 않는다(YJ 로그 18:10~18:30: 채택 때마다 마커가 노란색(역 앞 0.85에서 대기) → 곧바로 다음 역 이동 — 정차 없이 넘어감).
  var at = isFinite(best.ms) ? best.ms : r.etaMs[best.idx], until = at + dw;
  if (!(now >= at - 2000 && now < until)) return null;
  return { idx: best.idx, src: best.src, atMs: at, untilMs: until };
}
function _rideEtaCore(input) {
  input = input || {};
  var O = _reMerge(RIDE_ETA_DEFAULTS, input.opts);
  var tz = (typeof input.tzOffsetMin === 'number') ? input.tzOffsetMin : 540;     // 한국 표준시
  var nodes = input.nodes || [];
  var n = nodes.length;
  var notes = [];
  var passesIn = input.passes || [];
  var i, j, k, ii;

  var nowMs = +input.nowMs;
  if (!isFinite(nowMs)) {
    nowMs = 0;
    for (ii = 0; ii < passesIn.length; ii++) if (+passesIn[ii].ms > nowMs) nowMs = +passesIn[ii].ms;
    if (!nowMs) nowMs = Date.now();
  }

  // ── 1. 예정 시각(planMin)을 '지금' 기준 절대 시각(ms)으로. 자정을 넘는 경로도 이어서 센다(차이는 항상 ±12시간으로 접어서).
  var planMs = new Array(n), valid = new Array(n), firstValid = -1, prevValid = -1, chain = 0, nowMin = _reMin(nowMs, tz), ms0 = 0;
  for (i = 0; i < n; i++) {
    var pmI = nodes[i] && nodes[i].planMin;
    valid[i] = (pmI != null && isFinite(+pmI));
    if (!valid[i]) { planMs[i] = null; continue; }
    if (firstValid < 0) { firstValid = i; chain = +pmI; ms0 = nowMs + _reFold(+pmI - nowMin) * 60000; }
    else chain += _reFold(+pmI - (+nodes[prevValid].planMin));
    planMs[i] = ms0 + (chain - (+nodes[firstValid].planMin)) * 60000 + _rePlanSec(nodes[i], O) * 1000;
    if (prevValid >= 0 && planMs[i] < planMs[prevValid]) planMs[i] = planMs[prevValid];      // 같은 분의 이웃 노드가 앞질러 가지 않게
    prevValid = i;
  }
  if (firstValid < 0) return { arr: [], etaMs: [], delayMin: 0, anchorIdx: -1, notes: ['planMin 이 있는 노드가 없다'] };

  // ── 2. 승차 구간(leg) 구조 — 기존 _isLegStartIdx 와 같은 판정(앞이 도보·출발점이거나 노선·수단이 바뀌면 새 구간)
  var isLegStart = new Array(n), legOf = new Array(n), boardIdx = -1, curLeg = -1;
  for (i = 0; i < n; i++) {
    var nd = nodes[i], pv = nodes[i - 1];
    isLegStart[i] = !!(_reIsTransit(nd) && (!pv || pv.isWalk || pv.isOrigin || (pv.lineName || '') !== (nd.lineName || '') || !!pv.isBus !== !!nd.isBus));
    if (isLegStart[i]) curLeg = i;
    legOf[i] = _reIsTransit(nd) ? curLeg : -1;
    if (boardIdx < 0 && _reIsTransit(nd)) boardIdx = i;
  }

  // ── 3. 아직 안 탔으면 승차역부터 뒤는 건드리지 않는다(차는 시각표대로 온다 — 내가 걷는 속도와 무관하다).
  var out = new Array(n);
  function planOnly() { for (var q = 0; q < n; q++) out[q] = valid[q] ? planMs[q] : null; }
  if (input.notDeparted === true || input.boarded === false) {
    planOnly();
    notes.push('승차 전: 승차역 이후 시각은 예정 그대로');
    var bOk = boardIdx >= 0 && valid[boardIdx], shiftFrom = function (from, ms) { for (var q = from; q < n; q++) if (out[q] != null) out[q] += ms; };
    // (1) 실제 다음 차 시각(예전 앱 _applyRealBoardTime/applyDelay): 앱이 버스 도착정보·실시간 지하철·시각표에서 가져온 '내가 탈 수 있는 다음 차의 출발 시각'.
    //     열차는 이 시각에 오므로 승차역부터 그 시각으로 맞춘다(허용 범위 안일 때만 — allowEarlier 면 앞당김도, 아니면 늦춤만).
    if (bOk && input.boardNext && isFinite(+input.boardNext.ms)) {
      var bnx = input.boardNext, wN = (_reTtMs(bnx.ms, nodes[boardIdx], O, bnx.tt === true || bnx.tt === 1) - planMs[boardIdx]) / 60000, maxW = (bnx.maxWaitMin != null && isFinite(+bnx.maxWaitMin)) ? +bnx.maxWaitMin : O.boardMaxWaitMin;
      var okN = bnx.allowEarlier ? (Math.abs(wN) >= 1 && wN <= maxW && wN >= -180) : (wN > 0.5 && wN <= maxW);
      if (okN) { shiftFrom(boardIdx, wN * 60000); notes.push('다음 차 시각 ' + Math.round(wN * 10) / 10 + '분 반영(' + (bnx.src || '?') + ')'); }
    }
    // (2) 승강장 대기(예전 앱 _platformLateShift): 열차가 늦는 것으로 보고 승차역부터 시각을 민다. 처음 예정 기준 유예(platGraceMin)가 끝나면 '놓침' 판단은 앱의 몫이라 계산하지 않는다.
    var ttL = bOk && nodes[boardIdx].isSub && !nodes[boardIdx].isBus ? _reTtAll(nodes[boardIdx], planMs[boardIdx]) : null;      // s584: 첫 승차역 시각표 — 있으면 아래 (2)·(3) 대신 시각표 열차에만 맞춘다
    if (!ttL && input.platformWaiting === true && bOk) {
      var overP = (nowMs - out[boardIdx]) / 60000, origP = (nowMs - planMs[boardIdx]) / 60000;
      if (overP >= O.platMinOverMin && origP < O.platGraceMin) {
        var addP = (overP + O.platExtraMin) * 60000;
        shiftFrom(boardIdx, addP);
        notes.push('승강장 대기: 예정 출발 ' + Math.round(overP * 60) + '초 지남 → 열차 지연으로 보고 승차역 이후 +' + Math.round(addP / 1000) + '초');
      }
    }
    // (3) 승차역 시각은 내가 그 역에 닿는 시각보다 이를 수 없다(예전 앱 _htlBoardFixWait 불변식)
    if (ttL) {
      var bnL = input.boardNext, lvOn = !!(bnL && bnL.lv != null && isFinite(+bnL.lv) && +bnL.lv > nowMs - 30000);      // 실시간이 '아직 안 떠났다'고 하는 연착 열차는 시각표 시각 그대로 둔다
      var reT = Math.max(isFinite(+input.boardArriveMs) ? +input.boardArriveMs : -Infinity, (!lvOn && nowMs > out[boardIdx] + RE_TT_HOLD_MS) ? nowMs : -Infinity), cuT = out[boardIdx], wT = null;
      for (var qT = 0; qT < ttL.length; qT++) if (Math.abs(ttL[qT] - cuT) <= 45000) { wT = ttL[qT]; break; }      // 이미 시각표 열차에 서 있다
      if (wT == null) wT = _reTtFrom(ttL, cuT - 45000);
      if (wT != null && !lvOn && reT > wT + 1200) wT = _reTtFrom(ttL, reT);
      if (wT == null) { wT = cuT; if (reT > cuT + 1200) wT = reT; }
      if (Math.abs(wT - cuT) > 500) { shiftFrom(boardIdx, wT - cuT); notes.push('승차역 시각을 시각표 열차에 맞춤 ' + Math.round((wT - cuT) / 1000) + '초'); }
    }
    if (!ttL && bOk && isFinite(+input.boardArriveMs)) {
      var dA = (+input.boardArriveMs - out[boardIdx]) / 60000;
      if (dA > 0.02) { shiftFrom(boardIdx, dA * 60000); notes.push('승차역 시각을 내가 닿는 시각(' + Math.round(dA * 10) / 10 + '분 뒤)에 맞춤'); }
    }
    // (4) 예정 승차 시각이 '지금'보다 한참 지났으면(이미 떠난 차를 가리킴) 경로 전체를 지금에 맞춘다(예전 앱 _htlSanityCheck 의 40분)
    if (bOk) {
      var staleMin = (nowMs - out[boardIdx]) / 60000;
      if (staleMin > O.staleShiftMin) {
        shiftFrom(0, staleMin * 60000);
        notes.push('승차 전 예정이 ' + Math.round(staleMin) + '분 지나 경로 전체를 지금에 맞춤');
      }
    }
    var xfPre = _reXferTT(out, planMs, valid, isLegStart, nodes, boardIdx, 0, -1, input, O, notes);      // s456: 첫 차(버스)를 기다리는 동안에도 뒤 환승 지하철은 시각표대로
    _reNxtFloor(out, nodes, input, O, notes);      // s543 [다음차 탑승]
    var rPre = _reFinish(out, tz, O, -1, 0, notes, n, nowMs);
    _reLabel(rPre, nodes, tz, O);
    if (xfPre) rPre.xfer = xfPre;
    rPre.boardShiftMin = bOk ? Math.round(((rPre.etaMs[boardIdx] != null ? rPre.etaMs[boardIdx] : planMs[boardIdx]) - planMs[boardIdx]) / 600) / 100 : 0;      // 승차역 시각이 처음 예정보다 얼마나 밀렸나(분)
    return rPre;
  }

  // ── 4. 통과 증거 정리: 역마다 하나만(gps > pf > drift > board > cell), 같은 종류면 먼저 안 쪽, 시각 순서가 거꾸로면 버림
  var byIdx = {}, P;
  for (ii = 0; ii < passesIn.length; ii++) {
    P = passesIn[ii];
    if (!P || !isFinite(+P.idx) || !isFinite(+P.ms)) continue;
    var ix = +P.idx;
    if (ix < 0 || ix >= n || !valid[ix] || !_reIsTransit(nodes[ix])) continue;
    var src = P.src || 'pf', cur = byIdx[ix];
    if (!cur || _reSrcPri(src) > _reSrcPri(cur.src) || (_reSrcPri(src) === _reSrcPri(cur.src) && +P.ms < cur.ms)) {
      if (cur && cur.src === 'cell' && src !== 'cell') notes.push('역 ' + ix + ': 기지국 선행 대신 위치 채택을 씀');
      byIdx[ix] = { idx: ix, ms: +P.ms, src: src };
    }
  }
  var ps = [];
  for (k in byIdx) ps.push(byIdx[k]);
  ps.sort(function (a, b) { return a.idx - b.idx; });
  var kept = [], lastMs = -Infinity;
  for (ii = 0; ii < ps.length; ii++) {
    if (ps[ii].ms < lastMs - 20000) { notes.push('역 ' + ps[ii].idx + ' 통과 시각이 앞 역보다 이르다 → 버림'); continue; }
    kept.push(ps[ii]); if (ps[ii].ms > lastMs) lastMs = ps[ii].ms;
  }
  ps = kept;
  // ★ 2026-10-18 (개선 후보 1순위): 현재 구간에 GPS 통과가 하나뿐이고 기준(앱이 그린 지연 prevLevelMin, 없으면 시각표 0분)에서 zeroSoloMaxMin 분(기본 8) 넘게 벗어났으면, 확인될 때까지 증거에서 뺀다(참고만 — 시각표 그대로).
  //   (곡선 선로·가려진 하늘로 GPS 통과 하나가 잘못 찍혀도 도착 시각 전체가 흔들리지 않게. 같은 구간에서 GPS 통과가 하나 더 오면 더는 '혼자'가 아니므로 둘 다 예전처럼 쓴다.)
  if (O.zeroSoloMaxMin > 0 && ps.length) {
    var soloLeg = legOf[ps[ps.length - 1].idx], soloAt = -1, soloN = 0;
    for (ii = 0; ii < ps.length; ii++) if (ps[ii].src === 'gps' && legOf[ps[ii].idx] === soloLeg) { soloN++; soloAt = ii; }
    if (soloN === 1) {
      var soloP = ps[soloAt], soloLv = (soloP.ms - planMs[soloP.idx]) / 60000;
      var soloRef = (input.prevLevelMin != null && isFinite(+input.prevLevelMin)) ? +input.prevLevelMin : 0;
      if (isFinite(soloLv) && Math.abs(soloLv - soloRef) > O.zeroSoloMaxMin) {
        notes.push('영점: ' + (nodes[soloP.idx].name || soloP.idx) + ' GPS 통과 ' + (Math.round(soloLv * 10) / 10) + '분이 기준(' + (Math.round(soloRef * 10) / 10) + '분)에서 ' + O.zeroSoloMaxMin + '분 넘게 벗어났고 확인해 줄 다른 GPS 통과가 없어 참고만 함(시각 그대로)');
        ps = ps.filter(function (q, qi) { return qi !== soloAt; });
      }
    }
  }
  if (!ps.length) {
    planOnly();
    notes.push('통과 증거 없음: 예정 그대로');
    _reNxtFloor(out, nodes, input, O, notes);      // s543 [다음차 탑승]
    return _reFinish(out, tz, O, -1, 0, notes, n, nowMs);
  }

  // ── 5. 정적 시간표 후보: 첫 승차역에서 확정 시각 직전 snapCandMaxMin 분 안에 떠난 시각표 열차 전부.
  //     (예전에는 '확정 2분 전 이후 가장 최근 열차' 하나만 골라 지연 ≥ 그 열차로 못박았다 → 확정이 3~6분 늦은 경우(진짜 탄 열차는 더 앞 열차)엔 엉뚱한 열차에 끌려가 최대 5분 오차.
  //      이제 후보 전부를 '여러 봉우리' 가능도로 넘기고, 어느 열차였는지는 확정 지연 분포가 가른다.) 승차 뒤 믿을 만한 통과가 하나라도 생기면 구간 모델이 쓰지 않는다.
  var snapIdx = -1, snap = null;
  var TT = input.timetable;
  if (TT && isFinite(+TT.boardIdx) && TT.times && TT.times.length && byIdx[+TT.boardIdx]) {
    var anyAfter = false;
    for (k in byIdx) if (+k > +TT.boardIdx) { anyAfter = true; break; }
    var bp = byIdx[+TT.boardIdx], bIdx = +TT.boardIdx;
    var bMin = _reMin(bp.ms, tz), floorMin = Math.floor(_reMin(bp.ms - O.snapBackMin * 60000, tz)), best = null, cands = [], sub0 = (bMin - Math.floor(bMin)) * 60000;
    for (j = 0; j < TT.times.length; j++) {
      var t = +TT.times[j];
      var dBack = _reFold(Math.floor(bMin) - t);                      // 승차 확정 분 − 시각표 분 (≥0 = 이미 떠난 열차)
      if (dBack < 0 || dBack > 30) continue;
      if (_reFold(t - floorMin) >= 0 && (best === null || dBack < best)) best = dBack;       // 확정 2분 전 이후 가장 최근 열차(알림용)
      if (dBack <= O.snapCandMaxMin) cands.push({ d: (bp.ms - sub0 - dBack * 60000 - planMs[bIdx]) / 60000, w: (_reFold(t - floorMin) >= 0) ? 1 : O.snapOldW });
    }
    if (cands.length && !anyAfter) {
      snapIdx = bIdx;
      snap = { delays: cands, note: best === null ? null : '정적 시간표 스냅: ' + (nodes[bIdx].name || bIdx) + ' 승차 확정 ' + _reHHMM(bp.ms, tz, 'floor') + ' → 시각표 ' + _reHHMM(bp.ms - sub0 - best * 60000, tz, 'floor') + ' 이후 출발로 본다' };
    }
  }

  // ── 6. 구간(leg)별 모델: 구간마다 '그 구간의 통과'만으로 지연 수준과 각 역의 실제 통과 시각을 추정한다.
  //     → 이미 끝난 앞 구간 역 시각은 뒤 구간의 지연·일찍 도착에 끌려가지 않는다(앞 구간 고정).
  var legsMap = {}, legKeys = [];
  for (ii = 0; ii < ps.length; ii++) { var lg = legOf[ps[ii].idx]; if (!legsMap[lg]) { legsMap[lg] = []; legKeys.push(lg); } legsMap[lg].push(ps[ii]); }
  var est = {}, legLevel = {}, liveUsed = {};
  for (ii = 0; ii < legKeys.length; ii++) {
    var L = legKeys[ii];
    var prior = O.priorDelayMin;
    if (ii > 0) prior = Math.max(O.priorDelayMin, legLevel[legKeys[ii - 1]]);     // 앞 구간이 늦으면 환승 열차도 늦다(지연 전파)
    var liveL = null;
    if (O.liveHmm && ii === legKeys.length - 1) {          // 마지막(현재) 구간에서 아직 안 지난 역의 실시간 도착정보만 지연 필터에 넣는다
      liveL = [];
      var lastPs = legsMap[L][legsMap[L].length - 1].idx, liveSeen = {};
      for (var lj = 0; lj < (input.live || []).length; lj++) {
        var LV0 = input.live[lj];
        if (!LV0 || !isFinite(+LV0.idx) || !isFinite(+LV0.ms) || LV0.fix === true) continue;      // s268: fix = 영점 연속 실패 뒤 실시간 API 로 맞춘 내 열차 — 오래된 통과 기록과 섞지 않고 그 시각으로 직접 맞춘다((마) 단계)
        var li0 = +LV0.idx;
        if (li0 <= lastPs || li0 >= n || !valid[li0] || !_reIsTransit(nodes[li0]) || legOf[li0] !== L) continue;
        // 같은 역에 도착 예정 열차가 여러 대면(앞차·내 열차·뒤차) 모두 후보로 넘긴다 — 어느 것이 내 열차인지는 지연 필터가 통과 기록과 맞춰 가른다
        if (!liveSeen[li0]) { liveSeen[li0] = { idx: li0, ms: [] }; liveL.push(liveSeen[li0]); }
        if (liveSeen[li0].ms.length < 4) liveSeen[li0].ms.push(+LV0.ms);
      }
      liveL.sort(function (a, b) { return a.idx - b.idx; });
      for (lj = 0; lj < liveL.length; lj++) liveUsed[liveL[lj].idx] = 1;
    }
    var m = _reLegModel(legsMap[L], planMs, O, prior, snapIdx >= 0 && legOf[snapIdx] === L ? snap : null, notes, liveL);
    legLevel[L] = m.level;
    for (var e in m.est) est[e] = m.est[e];
  }
  // ★ 2026-10-13 (YJ: "각 역에 도착할 때마다 영점을 잡으면 그때마다 시간을 앞뒤로 밀고 당겨야지 — 박촌과 굴현 도착 시각이 같아"):
  //   GPS 로 못 박은 통과(src 'gps': 영점에서 엔진이 찾은 가장 가까웠던 순간)는 가장 믿을 만한 증거다.
  //   (가) 그 역의 시각은 통과 시각 그대로 · (나) 가장 최근 GPS 통과가 뒤 시각의 기준이다 — 지연 수준을 부드러운 추정이 아니라 그 통과가 말하는 값(통과 − 예정)으로 둔다(밀고 당김).
  //   (다) 두 GPS 통과 사이의 약한 증거(PF·기지국 등) 역은 두 GPS 시각 사이를 예정 비율로 나눈다(같은 시각으로 뭉치지 않게).
  var gpsIdx = [];
  for (ii = 0; ii < ps.length; ii++) if (ps[ii].src === 'gps' && legOf[ps[ii].idx] === legOf[ps[ps.length - 1].idx]) gpsIdx.push(ii);
  var zeroLevel = null;
  if (O.zeroFollow && gpsIdx.length) {
    var gLast = ps[gpsIdx[gpsIdx.length - 1]];
    zeroLevel = (gLast.ms - planMs[gLast.idx]) / 60000;
    var mLv = legLevel[legOf[gLast.idx]];
    if (mLv != null && Math.abs(zeroLevel - mLv) > O.zeroMaxJumpMin) { notes.push('영점: GPS 통과가 추정과 ' + O.zeroMaxJumpMin + '분 넘게 달라 이상치로 보고 쓰지 않음'); zeroLevel = null; gpsIdx = []; }
  }
  if (O.zeroFollow && gpsIdx.length) {
    for (ii = 0; ii < gpsIdx.length; ii++) { var gP = ps[gpsIdx[ii]]; est[gP.idx] = gP.ms; }
    for (ii = 0; ii + 1 < gpsIdx.length; ii++) {
      var gA = ps[gpsIdx[ii]], gB = ps[gpsIdx[ii + 1]], spanP = planMs[gB.idx] - planMs[gA.idx];
      if (!(spanP > 0)) continue;
      for (var gq = 0; gq < ps.length; gq++) {
        var wq = ps[gq];
        if (wq.idx <= gA.idx || wq.idx >= gB.idx || wq.src === 'gps') continue;
        est[wq.idx] = gA.ms + (gB.ms - gA.ms) * ((planMs[wq.idx] - planMs[gA.idx]) / spanP);
      }
    }
    notes.push('영점: ' + (nodes[gLast.idx].name || gLast.idx) + ' GPS 통과 ' + (Math.round(zeroLevel * 10) / 10) + '분(예정 대비)을 뒤 시각의 기준으로 삼음');
  }
  // (라) 약한 증거 역끼리 시각이 뭉치지 않게: 뒤 역보다 예정 간격의 minRunRatio 만큼은 앞서야 한다(PF 채택이 한꺼번에 찍힌 몰림 — 실제 통과는 더 이르다). GPS 통과는 건드리지 않는다.
  if (O.zeroFollow) {
    var eKeys = [];
    for (k in est) if (est[k] != null) eKeys.push(+k);
    eKeys.sort(function (a, b) { return a - b; });
    for (ii = eKeys.length - 2; ii >= 0; ii--) {
      var ea = eKeys[ii], eb = eKeys[ii + 1];
      if (!byIdx[ea] || byIdx[ea].src === 'gps' || !(planMs[eb] > planMs[ea])) continue;
      var limE = est[eb] - O.minRunRatio * (planMs[eb] - planMs[ea]);
      if (est[ea] > limE) est[ea] = limE;
    }
  }
  var anchor = ps[ps.length - 1];
  var level = legLevel[legOf[anchor.idx]];
  if (zeroLevel != null && gpsIdx.length && anchor.idx === ps[gpsIdx[gpsIdx.length - 1]].idx) level = zeroLevel;      // 가장 마지막 통과가 GPS 면 그 값이 곧 지연 수준(밀고 당김) — 작은 흔들림 유지(deadband)도 적용하지 않는다
  var zeroApplied = (zeroLevel != null && gpsIdx.length > 0 && anchor.idx === ps[gpsIdx[gpsIdx.length - 1]].idx);
  if (!zeroApplied && input.prevLevelMin != null && isFinite(+input.prevLevelMin) && O.levelDeadbandMin > 0 && !(input.prevAnchorIdx > anchor.idx) && Math.abs(level - +input.prevLevelMin) < O.levelDeadbandMin && Math.abs(level - +input.prevLevelMin) > 1e-6) {
    notes.push('지연 수준 ' + (Math.round(level * 100) / 100) + '분은 그려진 값(' + (Math.round(+input.prevLevelMin * 100) / 100) + '분)과 ' + O.levelDeadbandMin + '분 안이라 유지');
    level = +input.prevLevelMin;
  }
  if (legKeys.length > 1) notes.push('앞 구간 ' + (legKeys.length - 1) + '개는 자기 구간 통과만으로 고정(뒤 구간 지연에 안 끌려감)');

  // ── 7. 노드별 시각 만들기
  //  (가) 통과가 있는 역: 그 추정 시각       (나) 앵커 뒤: 예정 + 지연 수준(환승 열차는 처음 안내보다 이르지 않게)
  //  (다) 통과 기록 있는 두 역 사이의 기록 없는 역: 두 역 시각 사이를 예정 비율로 나눈다       (라) 첫 통과 앞: 예정 그대로(도보 구간)
  for (k = 0; k < n; k++) out[k] = null;
  for (k in est) out[+k] = est[k];
  var carry = 0, held = false;
  for (k = anchor.idx + 1; k < n; k++) {
    if (!valid[k]) continue;
    var base = planMs[k] + level * 60000 + carry;
    if (isLegStart[k] && k > boardIdx) {
      var need = planMs[k] - base;
      if (need > 3000) { carry += need; base += need; held = true; }
    }
    out[k] = base;
  }
  if (held) notes.push('환승 유지: 앞으로 탈 열차·버스는 처음 안내한 시각보다 이르게 나오지 않음');
  var stamped = [];
  for (k = 0; k <= anchor.idx; k++) if (est[k] != null) stamped.push(k);
  var interp = 0, frozenTail = 0;
  for (k = 0; k < n; k++) {
    if (out[k] != null || !valid[k]) continue;
    if (k < stamped[0]) { out[k] = planMs[k]; continue; }
    var lo = -1, hi = -1;
    for (j = 0; j < stamped.length; j++) { if (stamped[j] < k) lo = stamped[j]; else { hi = stamped[j]; break; } }
    if (lo < 0 || hi < 0) { out[k] = planMs[k] + level * 60000; continue; }
    var tLo = est[lo], tHi = Math.max(tLo, est[hi]);
    // 이미 끝난 앞 구간의 마지막 통과 뒤 역(통과 기록 없음)은 그 구간 자신의 지연 수준으로 — 뒤 구간 증거에 끌려가지 않게(다음 통과 시각은 넘지 않게)
    if (legOf[k] >= 0 && legOf[k] !== legOf[anchor.idx] && legLevel[legOf[k]] != null && legOf[lo] === legOf[k] && legOf[hi] !== legOf[k]) {
      out[k] = Math.max(tLo, Math.min(tHi, planMs[k] + legLevel[legOf[k]] * 60000));
      frozenTail++;
      continue;
    }
    var span = planMs[hi] - planMs[lo], f = span > 0 ? (planMs[k] - planMs[lo]) / span : 0.5;
    out[k] = tLo + (tHi - tLo) * Math.max(0, Math.min(1, f));
    interp++;
  }
  // (마) 실시간 도착정보: 앵커 뒤 가장 가까운 노드 하나를 그 시각으로 맞추고 뒤를 같은 폭만큼 민다(앞 구간·앞 역은 건드리지 않는다)
  var liveIn = input.live || [], liveBest = null, liveHit = -1;
  for (ii = 0; ii < liveIn.length; ii++) {
    var LV = liveIn[ii];
    if (!LV || !isFinite(+LV.idx) || !isFinite(+LV.ms) || +LV.idx <= anchor.idx || +LV.idx >= n || out[+LV.idx] == null || liveUsed[+LV.idx]) continue;
    if (!liveBest || +LV.idx < +liveBest.idx) liveBest = LV;
  }
  if (liveBest) {
    var dLv = (_reTtMs(liveBest.ms, nodes[+liveBest.idx], O, liveBest.tt === true || liveBest.tt === 1) - out[+liveBest.idx]) / 1000;      // s456: 시각표 답(tt)은 예정 초 자리로
    if (Math.abs(dLv) >= O.liveMinSec && Math.abs(dLv) <= (liveBest.xw ? 3600 : O.liveMaxSec)) {      // s535: 환승 다음 차 답(xw)은 일찍 닿아 훨씬 이른 열차를 타는 경우라 15분 넘게도 옮긴다
      for (k = +liveBest.idx; k < n; k++) if (out[k] != null) out[k] += dLv * 1000;
      liveHit = +liveBest.idx;
      notes.push('실시간 도착정보 ' + (nodes[+liveBest.idx].name || liveBest.idx) + ': ' + (dLv > 0 ? '+' : '') + Math.round(dLv) + '초 반영');
    }
  }
  // (바) 연착: 앵커 뒤 첫 정차 노드의 예정 시각이 지났는데 도착 증거가 없다
  var nxO = -1;
  for (k = anchor.idx + 1; k < n; k++) if (valid[k] && _reIsTransit(nodes[k]) && out[k] != null) { nxO = k; break; }
// ★ 2026-10-13 (YJ: "탑승이 확정되면 시간표 기준으로 마커를 움직인다. 도착 때 GPS 로 영점만 본다"): input.timetableFirst === true 면 증거가 없다고 연착으로 밀지 않는다 — 시각표(+통과 증거로 배운 지연)가 기준이다.
  // ★ 2026-10-13 (YJ: "마커도 계속 엔진에 위치를 물어보고 영점 잡고 보정 — 늦으면 밀고 빠르면 당겨라"): '증거 없음'은 연착이 아니지만 GPS 가 '아직 안 닿았다'고 말하면(input.notYet:[idx] — ride-track zero 의 notYet) 그 정류장은 연착이다 → 바로 지금 + overdueExtraMin 으로 올리고 뒤를 민다.
  var nyHit = false;
  if (nxO >= 0 && input.timetableFirst === true) {
    var nyl = input.notYet || [];
    // ★ s460 (YJ: "귤현에 도착했는데 계양 도착이라고 뜨고 알람이 잘못 왔다 — 정확도가 가장 중요"): 지하 구간은 GPS 가 드문드문이라 앵커(마지막 통과 증거)가 한참 뒤에 있다.
    //   그때 GPS 가 귤현 근처에서 '아직 안 닿음'을 말해도 '앵커 뒤 첫 정차 노드'(임학)만 보면 귤현은 무시돼, 시각표가 마커·알림을 늦은 열차보다 앞서 보냈다.
    //   '아직 안 닿음' 노드가 앵커 뒤 어디에 있든(정차 노드·유효한 시각) 그 가장 앞 노드부터 연착으로 올린다 — 그 앞 노드들은 시각표대로 지난 것으로 둔다.
    var nyBest = -1;
    for (var nyi = 0; nyi < nyl.length; nyi++) { var nyk = +nyl[nyi]; if (isFinite(nyk) && nyk >= nxO && nyk < n && valid[nyk] && _reIsTransit(nodes[nyk]) && out[nyk] != null && (nyBest < 0 || nyk < nyBest)) nyBest = nyk; }
    if (nyBest >= 0) { nyHit = true; nxO = nyBest; }
    if (!nyHit) { notes.push('시각표 기준: 증거 없음을 연착으로 보지 않음'); nxO = -1; }
    else notes.push('GPS 가 ' + (nodes[nxO].name || nxO) + ' 에 아직 안 닿았다고 함 → 연착으로 봄');
  }
  if (nxO >= 0) {
    var overO = (nowMs - out[nxO]) / 1000;
    if (overO >= (nyHit ? -(O.notYetLeadSec != null ? O.notYetLeadSec : 15) : O.overdueSec)) {      // s460: GPS 가 '아직 안 닿음'이면 예정 시각 15초 전부터 '지금 + 30초'로 올려 마커가 먼저 역에 올라가 '2정거장 전·곧 하차'가 일찍 울리는 것을 막는다
      if (O.overdueMode === 'shift') {
        // 뒤 시각을 통째로 민다(예전 앱 방식). 위치 판단이 지하에서 역을 건너뛴 경우(증거 없음 ≠ 연착)에도 밀어 버려 시뮬에서 정확도가 나빠진다 → 기본값 아님
        var addO = Math.min(O.overdueMaxMin, (overO / 60 + O.overdueExtraMin) * O.overdueGain) * 60000;
        for (k = nxO; k < n; k++) if (out[k] != null) out[k] += addO;
        notes.push('연착: ' + (nodes[nxO].name || nxO) + ' 예정 ' + Math.round(overO) + '초 지났는데 도착 증거 없음 → 이후 +' + Math.round(addO / 1000) + '초');
      } else {
        // 증거 없이 예정 시각이 지났다고 이미 도착한 것은 아니다(남은 시간이 0분으로 굳지 않게): 그 노드만 '지금 + overdueExtraMin 분'으로 올리고,
        // 뒤 노드는 '앞 노드 + 예정 간격의 minRunRatio' 보다 이르지 않게만 한다(밀 필요가 있을 때만 민다). 증거 없는 통과를 연착으로 오인해 뒤 전체를 미는 일이 없다.
        var floorO = nowMs + O.overdueExtraMin * 60000, prevO = null, movedO = 0;
        for (k = nxO; k < n; k++) {
          if (out[k] == null) continue;
          var lo = (k === nxO) ? floorO : (prevO == null ? -Infinity : prevO.t + O.minRunRatio * (planMs[k] - prevO.p));
          if (out[k] < lo) { out[k] = lo; movedO++; }
          prevO = { t: out[k], p: planMs[k] };
        }
        notes.push('연착 보정: ' + (nodes[nxO].name || nxO) + ' 예정 ' + Math.round(overO) + '초 지났는데 도착 증거 없음 → 지금 + ' + O.overdueExtraMin + '분으로 올림(' + movedO + '곳)');
      }
    }
  }
  if (frozenTail) notes.push('앞 구간 마지막 통과 뒤 역 ' + frozenTail + '곳: 그 구간 자신의 지연 수준으로 고정');
  if (interp) notes.push('통과 기록 없는 역 ' + interp + '곳: 앞뒤 기록 사이를 예정 비율로 나눔');

  var xfMain = _reXferTT(out, planMs, valid, isLegStart, nodes, boardIdx, anchor.idx + 1, liveHit, input, O, notes);      // s456: 버스 → 지하철 환승 승차역은 시각표대로

  _reFixGap(out, planMs, valid, isLegStart, nodes, input.frozen, notes, passesIn);      // s536: 아직 지나지 않은 지하철 역 사이 시간은 시각표 간격 고정
  _reNrtFreeze(out, nodes, passesIn, input.frozen, O, nowMs, notes, planMs, isLegStart);
  _reNxtFloor(out, nodes, input, O, notes);      // s543 [다음차 탑승]
  var rMain = _reFinish(out, tz, O, anchor.idx, level, notes, n, nowMs, input.frozen);
  if (xfMain) rMain.xfer = xfMain;
  _reLabel(rMain, nodes, tz, O);
  // s584: 승차역의 화면 시각은 늘 탄 열차의 시각표 출발 시각(pass.dep) — 늦게 떠난 만큼은 그 뒤 역에만 나타난다(YJ: "탑승 후 GPS 확인해서 밀린 시간만큼 앞으로의 도착역 시간을 뒤로 밀어").
  for (var qd = 0; qd < (passesIn || []).length; qd++) { var pd = passesIn[qd]; if (pd && pd.dep != null && isFinite(+pd.dep) && rMain.arr[+pd.idx] != null) rMain.arr[+pd.idx] = _reHHMM(+pd.dep + (nodes[+pd.idx] && nodes[+pd.idx].lb ? 60000 : 0), tz, O.rounding); }
  return rMain;
}

// ★ 2026-11-16 s456 (YJ: "경로는 무조건 시간표 기반 — 버스를 기다리거나 타고 있는 동안 아라 06:18 열차가 06:20 · 06:21 로 밀려 보인다"): 버스에서 지하철로 갈아타는 승차역(k0 부터 뒤)은 시각표대로다.
//   앞 구간(버스)이 늦어도 열차는 시각표대로 온다 — 내가 승강장에 닿는 시각(버스 하차 + xferPlatSec)이 처음 안내한 열차 출발 전이면 그 열차 그대로(그 뒤 구간 전체가 예정 그대로),
//   넘으면 그 역 시각표(node.tt)의 다음 열차만큼 민다. 시각표를 모르면 닿는 시각보다 이르지 않게만(예전처럼 늦은 만큼) — 환승역에 내리면 /board-live 가 시각표 다음 차를 알려 준다.
//   서버가 준 다음 차((마) 실시간·시각표 답 — liveHit)가 그 역에 반영됐으면 그 값이 우선이다. (바) 연착 보정이 환승 대기 시간을 '최소 주행 시간'으로 보고 승차역만 올리던 것도 여기서 바로잡힌다.
//   지하철끼리 갈아타는 구간은 다음 구간의 첫 칸이 환승역이 아닐 수 있어(같은 역 이름은 한 번만 그린다) 예전 그대로 둔다.
//   돌려주는 값 { 역번호: 0(그 열차 그대로) | 1(다음 열차 · 모름) } 은 ride-standby 가 다음 걸음에 input.prevXfer 로 되돌려 준다(판단을 붙든다 — xferHystSec).
// ★ s543 (YJ 12-17: 승차역 · 환승역을 꾹 눌러 [다음차 탑승]): 그 역 다음 열차 시각(live 의 nx 항목)보다 이르게 보이지 않는다 — 아직 그 역을 지나지 않았을 때만, 늦추는 쪽으로만 민다.
function _reNxtFloor(out, nodes, input, O, notes) {
  var lv = input.live || [], ps = input.passes || [], mp = -1, k, j, e;
  for (k = 0; k < ps.length; k++) if (ps[k] && isFinite(+ps[k].idx) && +ps[k].idx > mp) mp = +ps[k].idx;
  for (k = 0; k < lv.length; k++) {
    e = lv[k]; if (!e || !(e.nx === 1 || e.nx === true) || !isFinite(+e.idx) || !isFinite(+e.ms)) continue;
    var ix = +e.idx; if (ix <= mp || ix < 0 || ix >= out.length || out[ix] == null || !nodes[ix]) continue;
    var d = _reTtMs(+e.ms, nodes[ix], O, e.tt === true || e.tt === 1) - out[ix];
    if (d > 500) { for (j = ix; j < out.length; j++) if (out[j] != null) out[j] += d; notes.push('다음 차 탑승: ' + (nodes[ix].name || ix) + ' +' + Math.round(d / 1000) + '초'); }
  }
}
function _reXferTT(out, planMs, valid, isLegStart, nodes, boardIdx, k0, liveHit, input, O, notes) {
  var n = out.length, xKeep = 0, xNext = 0, xEarly = 0, k, j, xf = null, pxAll = (input.prevXfer && typeof input.prevXfer === 'object') ? input.prevXfer : null, hy = Math.max(0, +O.xferHystSec || 0) * 1000;
  for (k = Math.max(0, k0); k < n; k++) {
    if (!valid[k] || out[k] == null || !isLegStart[k] || k <= boardIdx || !nodes[k].isSub || nodes[k].isBus || liveHit === k) continue;
    var pk = k - 1; while (pk >= 0 && (!valid[pk] || out[pk] == null)) pk--;
    if (pk < 0) continue;
    var ssX = nodes[pk].isSub && !nodes[pk].isBus, xm = ssX && Array.isArray(nodes[k].tt) && nodes[k].xm != null && isFinite(+nodes[k].xm) ? Math.max(0, +nodes[k].xm) : null;      // s584: 지하철 → 지하철도 시각표 열차에만 — 앞 구간 하차 + 갈아타는 걸음(xm 초)이 계획 열차 안이면 그대로, 넘으면 시각표의 다음 열차
    if (ssX ? xm == null : (!nodes[pk].isBus || nodes[pk].isSub)) continue;
    var px = pxAll ? +pxAll[k] : NaN;
    // s535: 앞 구간에서 실제로 내렸고(통과 증거) 계획보다 일찍 내려 '하차 + 계획 환승 간격'이 계획 열차보다 이르면 시각표의 더 이른 열차로 당긴다.
    var alit = false, pq; for (pq = 0; pq < (input.passes || []).length; pq++) { var pp0 = input.passes[pq]; if (pp0 && +pp0.idx >= pk) { alit = true; break; } }
    if (!ssX && alit && planMs[pk] != null) {
      var rE = out[pk] + 5 * 60000, eW = _reTtEarly(nodes[k], rE, planMs[k]);
      if (eW != null) {
        var sE = eW - planMs[k], chE = false;
        for (j = k; j < n; j++) if (valid[j] && out[j] != null && Math.abs(out[j] - (planMs[j] + sE)) > 0.5) { out[j] = planMs[j] + sE; chE = true; }
        if (chE) xEarly++;
        (xf = xf || {})[k] = 2;
        continue;
      }
    }
    var reach = out[pk] + (ssX ? xm : O.xferPlatSec) * 1000, keepX = reach <= planMs[k] + (px === 0 ? hy : (px === 1 ? -hy : 0)), want = keepX ? planMs[k] : _reTtNext(nodes[k], reach, planMs[k], O), known = want != null;
    if (!known) want = Math.max(out[k], reach);
    var sX = want - planMs[k], chgX = false;
    for (j = k; j < n; j++) if (valid[j] && out[j] != null && Math.abs(out[j] - (planMs[j] + sX)) > 0.5) { out[j] = planMs[j] + sX; chgX = true; }
    if (chgX) { if (keepX) xKeep++; else if (known) xNext++; }
    (xf = xf || {})[k] = keepX ? 0 : 1;
  }
  if (xKeep) notes.push('환승 지하철: 앞 구간이 늦어도 처음 안내한 시각표 열차 그대로');
  if (xNext) notes.push('환승 지하철: 처음 안내한 열차는 놓친다 → 시각표의 다음 열차로');
  if (xEarly) notes.push('환승 지하철: 일찍 내려 시각표의 더 이른 열차로');
  return xf;
}

// ★ s536 (YJ 12-14: "역간 걸리는 시간도 고정 — 간격 고정은 아직 지나지 않은 역에, 실제 타고 갈 때는 예전처럼 GPS 영점으로"): 지하철 같은 구간에서 아직 지나지 않은 역(가장 뒤 통과보다 뒤)의 시각은
//   '앞 역 시각 + 예정(시각표) 간격'보다 이르게 보이지 않는다 — 지난 역(GPS 영점으로 잡힌 시각)이 기준이 되고 그 뒤는 시각표 간격대로(계양 06:20 → 귤현 06:21 처럼 간격이 줄던 것). 늦어지는 쪽은 그대로 민다. 잠근 역 · 지난 역은 건드리지 않는다.
function _reFixGap(out, planMs, valid, isLegStart, nodes, frozen, notes, passes) {
  var n = out.length, k, pk = -1, fx = 0, maxP = -1, sub = function (q) { return !!(q && q.isSub && !q.isBus && !q.isWalk); };
  for (k = 0; k < (passes || []).length; k++) { var pp = passes[k], ix = +(pp && pp.idx); if (isFinite(ix) && ix > maxP) maxP = ix; }
  for (k = 0; k < n; k++) {
    if (!valid[k] || out[k] == null) continue;
    if (pk >= 0 && k > maxP && !isLegStart[k] && sub(nodes[k]) && sub(nodes[pk]) && planMs[k] != null && planMs[pk] != null && !(frozen && frozen[k] != null && isFinite(+frozen[k]))) {
      var lo = out[pk] + Math.max(0, planMs[k] - planMs[pk]);
      if (out[k] < lo - 500) { out[k] = lo; fx++; }
    }
    pk = k;
  }
  if (fx) notes.push('지하철 역 사이 시간 시각표 고정 ' + fx + '곳');
}
// ★ 2026-11-02 s379: 실시간 위치가 있는 노선(서울 도착정보 subwayId 가 있는 노선) — ride-standby RS_SUBWAY_ID 와 같은 표. 이름이 '인천1호선'처럼 접두가 붙으면 해당 없다(= 실시간 없음).
var RE_RT_LINES = { '1호선': 1, '2호선': 1, '3호선': 1, '4호선': 1, '5호선': 1, '6호선': 1, '7호선': 1, '8호선': 1, '9호선': 1, '경의중앙선': 1, '수인분당선': 1, '공항철도': 1, '경춘선': 1, '신분당선': 1, '서해선': 1, '경강선': 1, '신림선': 1, '우이신설선': 1 };
function _reNrtNode(nd) { return !!(nd && nd.isSub && !nd.isBus && !nd.isWalk && nd.lineName && !RE_RT_LINES[nd.lineName] && !RE_RT_LINES[String(nd.lineName).replace(/호선$/, '') + '호선']); }
// ① 지난(확정) 역 시각 잠금: 앱이 이미 지난 역의 시각(input.frozen = {idx: ms})을 보내 오면 그 값으로 고정한다 — 뒤 역을 다시 맞추다 지난 역 시각이 바뀌는 일이 없다.
//    ★ s456 (YJ: "이미 지나간 것이 확정된 역은 시간을 바꾸지 말고, 영점으로 밀리거나 당겨지면 아직 지나지 않은 역만"): GPS 통과가 있는 역도 잠근 값 그대로다(예전엔 GPS 통과가 있으면 잠금을 건너뛰어, 지난 정류장의 통과 시각이 다시 쓰이면 화면 시각이 따라 바뀌었다). 어느 역을 잠글지는 ride-standby rsFreeze 가 정한다(마커가 이미 떠난 역).
// ② 실시간 없는 노선의 뒤 역 도착을 nrtEarlySec 당겨 보인다(가장 뒤 통과 증거보다 뒤 역만).
function _reNrtFreeze(out, nodes, passes, frozen, O, nowMs, notes, planMs, isLegStart) {
  var n = out.length, k, i, maxP = -1, nz = 0, ne = 0, lastF = -1, nr = 0;
  for (i = 0; i < (passes || []).length; i++) { var pp = passes[i], ix = +(pp && pp.idx); if (!isFinite(ix)) continue; if (ix > maxP) maxP = ix; }
  var early = Math.max(0, +O.nrtEarlySec || 0) * 1000;
  if (early > 0 && maxP >= 0) for (k = maxP + 1; k < n; k++) if (out[k] != null && _reNrtNode(nodes[k])) { out[k] -= early; ne++; }
  if (frozen) for (k = 0; k < n; k++) { var fm = frozen[k]; if (fm != null && isFinite(+fm) && out[k] != null) { lastF = k; if (Math.abs(out[k] - fm) > 0) { out[k] = +fm; nz++; } } }
  // ★ s475 (YJ 11-24: "귤현과 계양 도착시간이 똑같이 22분"): 지난 역(잠금)은 늦은 시각인데 그 뒤 역은 시각표(통과 증거 없음 → 지연 0) 그대로라
  //   다음 역(계양)이 방금 떠난 역(귤현)보다 이르거나 같게 나와 표시 순서 보정으로 같은 분이 되고, 마커가 다음 역으로 먼저 넘어갔다.
  //   마지막 잠근 역 뒤(가장 뒤 통과 증거보다도 뒤) 같은 구간의 역은 '앞 역 시각 + 예정 간격'보다 이르지 않게 민다(올리기만 — 당기지 않는다).
  if (lastF >= 0 && lastF >= maxP && planMs && isLegStart) {
    var pk = lastF;
    for (k = lastF + 1; k < n; k++) {
      if (out[k] == null || planMs[k] == null || planMs[pk] == null) continue;
      if (isLegStart[k]) break;
      var loF = out[pk] + Math.max(0, planMs[k] - planMs[pk]);
      if (out[k] < loF) { out[k] = loF; nr++; }
      pk = k;
    }
  }
  if (ne) notes.push('실시간 없는 노선 도착 ' + O.nrtEarlySec + '초 당김 ' + ne + '곳');
  if (nz) notes.push('지난 역 시각 잠금 ' + nz + '곳');
  if (nr) notes.push('잠근 역 뒤 ' + nr + '곳: 앞 역 + 예정 간격보다 이르지 않게');
}

// 표시 마지막 안전망: 시각이 거꾸로 가지 않게(앞 시각보다 이른 값은 앞 시각에 맞춘다) + 도착 예정이 이미 지난 시각이 되지 않게 + 서식
// s584: lb 노드(시각표 출발 분이 도착보다 뒤) — 화면 글자만 한 분 뒤(시각표 분)로
function _reLabel(r, nodes, tz, O) { for (var q = 0; q < nodes.length; q++) if (nodes[q] && nodes[q].lb && r.arr[q] != null && r.etaMs[q] != null) r.arr[q] = _reHHMM(r.etaMs[q] + 60000, tz, O.rounding); }
function _reFinish(out, tz, O, anchorIdx, level, notes, n, nowMs, frozen) {
  var prev = null, mono = 0, arr = new Array(n), q, last = -1;
  // s456: 잠근(이미 지난) 역의 시각은 아래 순서 보정으로도 바꾸지 않는다 — 다른 역을 그 값에 맞춘다.
  var fzOn = function (x) { return !!frozen && frozen[x] != null && isFinite(+frozen[x]); };
  // 첫 통과 앞 도보 노드가 뒤 노드보다 늦을 수 있으므로 앞쪽은 뒤에서부터 상한을 먼저 적용
  var nextMin = null;
  for (q = n - 1; q >= 0; q--) { if (out[q] == null) continue; if (nextMin != null && out[q] > nextMin && q < anchorIdx && !fzOn(q)) out[q] = nextMin; if (nextMin == null || out[q] < nextMin) nextMin = out[q]; }
  for (q = n - 1; q >= 0; q--) if (out[q] != null) { last = q; break; }
  if (anchorIdx >= 0 && last > anchorIdx && out[last] < nowMs) { out[last] = nowMs; notes.push('도착 예정이 이미 지난 시각이라 지금으로 맞춤'); }
  for (q = 0; q < n; q++) {
    if (out[q] == null) continue;
    if (prev != null && out[q] < prev && !fzOn(q)) { out[q] = prev; mono++; }
    if (prev == null || out[q] > prev) prev = out[q];
  }
  if (mono) notes.push('표시 순서 보정 ' + mono + '곳');
  for (q = 0; q < n; q++) arr[q] = out[q] == null ? null : _reHHMM(out[q], tz, O.rounding);
  // schedMin: '지금(하루 안의 분) + 그 노드까지 남은 분' — 앱이 옛 필드(_schedMin)를 같은 값으로 맞출 때 쓴다(자정을 넘으면 1440 이상이 된다)
  var nowM = _reMin(nowMs, tz), sched = new Array(n);
  for (q = 0; q < n; q++) sched[q] = out[q] == null ? null : Math.round((nowM + (out[q] - nowMs) / 60000) * 1000) / 1000;
  return { arr: arr, etaMs: out, schedMin: sched, delayMin: Math.round(level * 100) / 100, anchorIdx: anchorIdx, notes: notes };
}

// ─────────────────────────────────────────────────────────────────────────────
// 한 승차 구간의 통과 증거 → { level(분), est{idx:ms} }
//   '지연 수준(level)' = 이 구간 열차가 예정보다 얼마나 늦(+)거나 이른(−)지(분). 구간 안에서는 거의 일정하다.
//   증거마다 '그 증거가 허용하는 지연의 범위'를 만들고, 범위들을 곱한 확률 분포(격자)의 10~90% 구간 한가운데를 지연 수준으로 삼는다.
//     · 위치 채택(PF)        : 실제 통과는 채택보다 5~70초 앞 → 지연 ∈ [x−70초, x−5초]   (x = 채택 시각 − 예정)
//     · 승차 확정(board)     : 실제 승차보다 보통 20~120초, 가끔 2~6.5분 늦게 확정됨
//     · 몰림(backlog)        : 앞 기록과 12초 안에 찍힌 통과, 또는 뒤 통과가 '최소 주행시간'보다 가깝게 찍혀 늦게 알게 된 것으로 드러난 통과 → 상한으로만.
//                              채택 지연이 5~70초 균일이면 '실제 통과 + 지연 ≤ 기록'의 확률은 d 가 낮을수록 서서히 커지는 경사(burstRamp). 그래서 승차 확정이 3~6분 늦었다는 쪽(확정 지연 큰 쪽)에
//                              확률이 실리고, 확정 지연이 보통(20~120초)이어서 몰림이 생기려면 구간 간격이 1분 안팎이어야 한다는 사실이 자연스레 반영된다.
//     · 기지국 선행(cell)    : 실제 통과는 stamp 보다 1~3분 뒤 → 지연 ∈ [x+60초, x+180초]
//     · GPS                  : 지연 ∈ [x±15초]
//     · 정적 시간표(승차 직후) : 열차는 시각표보다 일찍 떠나지 않는다 → 확정 직전 6분 안의 시각표 열차마다 '지연 ∈ [시각표−예정, +1.5분]' 봉우리를 만들고 모두 더한 혼합 가능도(어느 열차였는지는 확정 지연 분포가 가른다)
//     · 사전 분포            : 믿을 만한 통과가 하나도 없을 때만(승차 직후 몰림뿐일 때) 영향
// ─────────────────────────────────────────────────────────────────────────────
function _reLegModel(S, planMs, O, priorMean, snap, notes, liveL) {
  var est = {}, i, g, MIN = 60000;
  var B = [], C = [];                 // B: 위치 증거(승차·PF·GPS·드리프트), C: 기지국 선행
  for (i = 0; i < S.length; i++) (S[i].src === 'cell' ? C : B).push(S[i]);
  var tolMs = O.burstTolSec * 1000;

  // 몰림 판별: 뒤 통과에서 거꾸로 '최소 주행시간만큼 앞선 시각'(U)보다 늦게 찍힌 기록 = 이제야 알게 된 기록(상한일 뿐)
  var U = new Array(B.length), loose = new Array(B.length), backlog = new Array(B.length), ambig = new Array(B.length), nBacklog = 0;
  for (i = B.length - 1; i >= 0; i--) {
    U[i] = B[i].ms;
    if (i < B.length - 1) { var cand = U[i + 1] - O.minRunRatio * (planMs[B[i + 1].idx] - planMs[B[i].idx]); if (cand < U[i]) U[i] = cand; }
    loose[i] = (B[i].ms - U[i]) > tolMs;
    backlog[i] = i > 0 && (B[i].ms - B[i - 1].ms) <= O.backlogGapSec * 1000;
    ambig[i] = backlog[i] && !loose[i] && (B[i].ms - B[i - 1].ms) > O.burstExactSec * 1000;
    if ((loose[i] || backlog[i]) && B[i].src !== 'board') nBacklog++;
  }
  // 늦게 알게 된 통과(몰림)는 승차 확정이 늦을 때 확정 직후에만 생긴다. 구간 중간에서 앞 통과가 '뒤 통과보다 늦다'고 나오면 앞 통과가 늦은 게 아니라 뒤 통과가 엉뚱한 값일 수 있다 → 중간에서는 몰림으로 보지 않는다.
  if (O.hmm && O.looseOnlyAtStart) { var okc = true; for (i = 0; i < B.length; i++) { var isEv = !(B[i].src === 'board' || loose[i] || backlog[i]); if (loose[i] && !okc) loose[i] = false; if (isEv) okc = false; } nBacklog = 0; for (i = 0; i < B.length; i++) if ((loose[i] || backlog[i]) && B[i].src !== 'board') nBacklog++; }
  var infList = [];
  for (i = 0; i < B.length; i++) if (B[i].src !== 'board' && !loose[i] && !backlog[i]) infList.push(i);
  var nInfo = infList.length;
  // 지연은 구간 안에서 서서히 변하므로 '가장 최근 믿을 만한 통과 몇 개'부터 뒤만 쓴다
  var useFrom = nInfo ? infList[Math.max(0, nInfo - O.levelWindow)] : 0;
  var lastIdx = S[S.length - 1].idx;

  // 격자 범위
  var xs = [];
  for (i = 0; i < S.length; i++) xs.push((S[i].ms - planMs[S[i].idx]) / MIN);
  var gLo = Math.min.apply(null, xs) - 8, gHi = Math.max.apply(null, xs) + 3, step = 0.05;
  if (gHi - gLo > 250) gHi = gLo + 250;
  var NG = Math.max(2, Math.round((gHi - gLo) / step) + 1), lp = new Array(NG);
  var snapOn = !!snap && nInfo === 0;
  if (snapOn && snap.note) notes.push(snap.note);
  var rbQ = function (lvl, k2) { if (!O.robust) return lvl; var q = 1 - Math.pow(1 - O.epsJump, k2) + O.epsOut; if (q > 0.9) q = 0.9; return Math.log((1 - q) * Math.exp(lvl) + q * O.robustFloor); };
  function win(d, a, b, sg) { if (d < a) { var z = (a - d) / sg; return -0.5 * z * z; } if (d > b) { var z2 = (d - b) / sg; return -0.5 * z2 * z2; } return 0; }
  var pfLo = O.pfLagMinSec / 60, pfHi = O.pfLagMaxSec / 60, sg = O.softMin;
  var bnMin = O.boardLagMinSec / 60, bnNorm = O.boardLagNormSec / 60, bnLateMin = O.boardLateMinSec / 60, bnMax = O.boardLagMaxSec / 60, bsg = O.boardSoftMin;
  var dNorm = O.boardNormW / (bnNorm - bnMin), dLate = (1 - O.boardNormW) / (bnMax - bnLateMin);
  function soft(x, a, b, sg2) { if (x < a) { var z = (a - x) / sg2; return Math.exp(-0.5 * z * z); } if (x > b) { var z3 = (x - b) / sg2; return Math.exp(-0.5 * z3 * z3); } return 1; }
  // 통과 i 가 지연 d(분)를 얼마나 지지하는지(로그 가능도). wid/sh/k2: 이 통과가 마지막 통과보다 몇 역 앞이라 생기는 창 넓힘·기울기(하드 창 방식), HMM 방식은 0.
  function emitLog(i, d, wid, sh, k2) {
    var st = B[i], xi = (st.ms - planMs[st.idx]) / MIN;
    if (st.src === 'board') {
      var lc = xi - d;                                                             // lc: 승차 확정이 실제 승차보다 늦은 정도(분)
      var f = O.boardFloor + dNorm * soft(lc, bnMin, bnNorm, bsg) + dLate * soft(lc, bnLateMin, bnMax, bsg);
      return Math.log(f);
    } else if (st.src === 'gps') {
      return rbQ(win(d, xi + sh - O.gpsTolSec / 60 - wid, xi + sh + O.gpsTolSec / 60 + wid, sg), k2);
    } else if (st.src === 'move') {
      return rbQ(win(d, xi + sh - (O.moveLagMaxSec + O.moveTolSec) / 60 - wid, xi + sh - (O.moveLagMinSec - O.moveTolSec) / 60 + wid, sg), k2);      // 지연 ∈ [x−(탐지 지연 최대+오차), x−(최소−오차)]
    } else if (loose[i] || backlog[i]) {
      if (O.burstRamp) {
        var cB = (U[i] - planMs[st.idx]) / MIN + sh + wid, accB = 0, nsB = 14, zq;
        for (var lq = 0; lq < nsB; lq++) { var lagM = pfLo + (pfHi - pfLo) * (lq + 0.5) / nsB; zq = Math.max(0, d + lagM - cB) / sg; accB += Math.exp(-0.5 * zq * zq); }
        accB /= nsB;
        // 앞 기록과 간격이 5초 간격 몰림(≈5초)보다 조금 넓으면(6.5~12초) 몰림일 수도, 우연히 바로 뒤에 찍힌 정상 채택일 수도 있다 → 두 가설의 혼합
        if (ambig[i]) accB = O.burstAmbigW * accB + (1 - O.burstAmbigW) * soft(d, xi + sh - pfHi - wid, xi + sh - pfLo + wid, sg);
        return Math.log(accB + 1e-12);
      } else return win(d, -1e9, (U[i] - planMs[st.idx]) / MIN - pfLo, sg);                // 몰림: 상한만
    } else if (st.src === 'drift') {
      return rbQ(win(d, xi + sh - 2 * pfHi - wid, xi + sh + 0.2 + wid, sg), k2);              // 드리프트 보정 위치: 지연이 더 클 수 있어 범위를 넓게
    } else {
      return rbQ(win(d, xi + sh - pfHi - wid, xi + sh - pfLo + wid, sg), k2);
    }
  }
  // ── 변화점(HMM) 필터: 통과를 시간 순으로 보며 지연 수준의 사후분포를 이어 간다. 역 사이에 지연은 서서히 변하고(가우시안·기울기), 작은 확률로 갑자기 바뀐다(구간 중 정차·서행: 라플라스).
  //     통과 하나가 이상치일 확률(epsOut)도 둔다 → 한 번의 엉뚱한 통과는 무시되고, 그 뒤 통과들이 새 수준을 가리키면 따라간다.
  var hmmAl = null;
  if (O.hmm) {
    var al = new Float64Array(NG), t1 = new Float64Array(NG), t2 = new Float64Array(NG), gg, kk, sm;
    var prW = nInfo ? 0.02 : O.priorNarrowW;
    for (gg = 0; gg < NG; gg++) {
      var d0 = gLo + gg * step, wSd = (d0 < priorMean && O.priorNegWideSd > 0) ? O.priorNegWideSd : O.priorWideSd;       // 일찍 달리는 쪽은 한계가 있다(시각표보다 20분 이른 열차는 없다): 아래쪽 꼬리를 좁힘
      al[gg] = prW * Math.exp(-0.5 * Math.pow((d0 - priorMean) / O.priorNarrowSd, 2)) / O.priorNarrowSd + (1 - prW) * Math.exp(-0.5 * Math.pow((d0 - priorMean) / wSd, 2)) / wSd;
    }
    var normA = function (arr) { var sum = 0, q; for (q = 0; q < NG; q++) sum += arr[q]; if (!(sum > 0)) { for (q = 0; q < NG; q++) arr[q] = 1 / NG; return; } for (q = 0; q < NG; q++) arr[q] /= sum; };
    normA(al);
    var prevI = -1;
    function hmmStep(dk) {
      var shC = O.driftBiasPerStop * dk / step, sdC = Math.max(0.3, O.driftPerStop * Math.sqrt(dk) / step), pj = 1 - Math.pow(1 - O.epsJump, dk);
      // 기울기: 분수 칸만큼 이동(선형 보간)
      var s0 = Math.floor(shC), fr = shC - s0;
      for (gg = 0; gg < NG; gg++) { var a0 = gg - s0, a1 = gg - s0 - 1; t1[gg] = (a0 >= 0 ? al[a0] * (1 - fr) : 0) + (a1 >= 0 ? al[a1] * fr : 0); }
      // 가우시안 번짐
      var R = Math.max(1, Math.ceil(3 * sdC)), ker = new Float64Array(2 * R + 1), ks = 0;
      for (kk = -R; kk <= R; kk++) { ker[kk + R] = Math.exp(-0.5 * kk * kk / (sdC * sdC)); ks += ker[kk + R]; }
      for (gg = 0; gg < NG; gg++) { sm = 0; for (kk = -R; kk <= R; kk++) { var gi = gg + kk; if (gi >= 0 && gi < NG) sm += t1[gi] * ker[kk + R]; } t2[gg] = sm / ks; }
      // 갑작스런 변화: 라플라스 컨볼루션(재귀 필터)
      if (pj > 1e-9) {
        // 갑작스런 변화는 비대칭: 늦어지는 쪽(정차·서행 — 크게 가능)과 일찍 달리는 쪽(회복 — 작게만 가능)의 지수 꼬리를 따로 둔다(재귀 필터로 O(NG)).
        var ru = Math.exp(-step / O.jumpUpScaleMin), rd = Math.exp(-step / O.jumpDnScaleMin), wU = O.jumpUpW * (1 - ru), wD = (1 - O.jumpUpW) * (1 - rd), Uc = 0, Dc = 0, Dv = new Float64Array(NG);
        for (gg = NG - 1; gg >= 0; gg--) { Dv[gg] = Dc; Dc = t2[gg] + rd * Dc; }                  // Dv[g] = Σ_{m≥1} rd^{m−1} α[g+m]
        for (gg = 0; gg < NG; gg++) { al[gg] = (1 - pj) * t2[gg] + pj * (wU * Uc + wD * Dv[gg]); Uc = t2[gg] + ru * Uc; }   // Uc = Σ_{m≥1} ru^{m−1} α[g−m]
      } else for (gg = 0; gg < NG; gg++) al[gg] = t2[gg];
    }
    for (i = Math.max(0, B.length - 60); i < B.length; i++) {      // 계산량 상한: 최근 60개 통과만(보통 한 구간은 그보다 훨씬 적다)
      if (prevI >= 0) hmmStep(Math.max(1, B[i].idx - prevI));
      var bs = B[i].src, mixOut = (bs !== 'board' && !(loose[i] || backlog[i]));
      for (gg = 0; gg < NG; gg++) { var ev = Math.exp(emitLog(i, gLo + gg * step, 0, 0, 0)); al[gg] *= mixOut ? ((1 - O.epsOut) * ev + O.epsOut * O.robustFloor) : ev; }
      normA(al); prevI = B[i].idx;
    }
    // 실시간 도착정보(앞으로 설 역의 도착 시각) — 그 역의 지연을 직접 재는 값. 이 역까지 지연이 변할 수 있으니 역 수만큼 전이한 뒤 가우시안(+이상치)으로 곱한다.
    if (liveL && liveL.length && prevI >= 0) {
      var sdL = Math.max(0.05, O.liveSdSec / 60), nUsed = 0;
      for (var lq = 0; lq < liveL.length; lq++) {
        var LQ = liveL[lq], xls = [], mq;
        for (mq = 0; mq < LQ.ms.length; mq++) xls.push((LQ.ms[mq] - planMs[LQ.idx]) / MIN);
        hmmStep(Math.max(1, LQ.idx - prevI));
        for (gg = 0; gg < NG; gg++) {
          var dg = gLo + gg * step, mixL = 0;
          for (mq = 0; mq < xls.length; mq++) { var zl = (dg - xls[mq]) / sdL; mixL += Math.exp(-0.5 * zl * zl); }
          al[gg] *= (1 - O.epsLive) * mixL / xls.length + O.epsLive * O.robustFloor;
        }
        normA(al); prevI = LQ.idx; nUsed++;
      }
      if (nUsed) notes.push('실시간 도착정보 ' + nUsed + '건을 지연 필터에 반영');
    }
    hmmAl = al;
  }
  for (g = 0; g < NG; g++) {
    var d = gLo + g * step;
    var v = Math.log((nInfo ? 0.02 : O.priorNarrowW) * Math.exp(-0.5 * Math.pow((d - priorMean) / O.priorNarrowSd, 2)) / O.priorNarrowSd
      + (1 - O.priorNarrowW) * Math.exp(-0.5 * Math.pow((d - priorMean) / O.priorWideSd, 2)) / O.priorWideSd);
    if (hmmAl) v = Math.log(hmmAl[g] + 1e-300);
    else for (i = useFrom; i < B.length; i++) {
      var k2 = Math.max(0, lastIdx - B[i].idx);
      v += emitLog(i, d, O.driftPerStop * Math.sqrt(k2), O.driftBiasPerStop * k2, k2);      // 오래된 통과일수록 그 사이 지연이 달라졌을 수 있다(대개 늦어지는 쪽)
    }
    for (i = 0; i < C.length; i++) {
      var xc = (C[i].ms - planMs[C[i].idx]) / MIN, wc = O.driftPerStop * Math.sqrt(Math.max(0, lastIdx - C[i].idx));
      v += win(d, xc + O.cellLeadMinSec / 60 - wc, xc + O.cellLeadMaxSec / 60 + wc, sg);
    }
    if (snapOn) { var mixS = O.snapEps; for (var sj = 0; sj < snap.delays.length; sj++) mixS += snap.delays[sj].w * soft(d, snap.delays[sj].d - 0.15, snap.delays[sj].d + O.snapLateMaxMin, sg); v += Math.log(mixS); }
    lp[g] = v;
  }
  var mx = -Infinity, tot = 0, w = new Array(NG);
  for (g = 0; g < NG; g++) if (lp[g] > mx) mx = lp[g];
  for (g = 0; g < NG; g++) { w[g] = Math.exp(lp[g] - mx); tot += w[g]; }
  var level = gLo, qLo = gLo, qHi = gLo, acc = 0, gotLo = false, gotHi = false, gotMed = false;
  for (g = 0; g < NG; g++) {
    acc += w[g];
    if (!gotLo && acc >= tot * O.quantile) { qLo = gLo + g * step; gotLo = true; }
    if (!gotMed && acc >= tot / 2) { level = gLo + g * step; gotMed = true; }
    if (!gotHi && acc >= tot * (1 - O.quantile)) { qHi = gLo + g * step; gotHi = true; }
  }
  if (O.quantile > 0 && O.quantile < 0.5) level = (O.bimodalSpanMin > 0 && qHi - qLo > O.bimodalSpanMin) ? level : (qLo + qHi) / 2;      // 사후분포가 두 봉우리(예: 엉뚱한 통과 vs 정말 바뀜)로 갈라지면 가운데(둘 다 아닌 값)가 아니라 중앙값
  if (nBacklog) notes.push('몰림 ' + nBacklog + '건: 지연 수준에서 제외(채택 지연을 감안한 상한 가능도로만 사용)');
  if (C.length) notes.push('기지국 선행 ' + C.length + '건: 실제보다 1~3분 이른 값이라 하한으로만 사용');
  notes.push('구간 지연 수준 ' + (Math.round(level * 100) / 100) + '분 (믿을 만한 통과 ' + nInfo + '개' + (nInfo ? '' : ', 사전값·승차 확정으로 추정') + ')');

  // 각 역 추정 시각
  for (i = 0; i < B.length; i++) {
    var b2 = B[i];
    if (b2.src === 'board' || loose[i] || backlog[i]) est[b2.idx] = Math.min(b2.ms - 5000, planMs[b2.idx] + level * MIN);   // 늦게 알게 된 기록은 실제 통과가 아니다
    else est[b2.idx] = b2.src === 'gps' ? b2.ms : b2.src === 'move' ? b2.ms - (O.moveLagMinSec + O.moveLagMaxSec) / 2 * 1000 : b2.ms - O.pfLagSec * 1000;
  }
  for (i = 0; i < C.length; i++) est[C[i].idx] = Math.max(C[i].ms, planMs[C[i].idx] + level * MIN);
  return { level: level, est: est };
}

// ─────────────────────────────────────────────────────────────────────────────
// Cloudflare Worker 진입점 — route-v2 의 fetch 에서  if (url.pathname === "/ride-eta") return handleRideEta(request);
// ─────────────────────────────────────────────────────────────────────────────
function handleRideEta(request) {
  var H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
  if (request.method === 'OPTIONS') return Promise.resolve(new Response(null, { status: 204, headers: H }));
  if (request.method !== 'POST') return Promise.resolve(new Response(JSON.stringify({ error: 'POST only' }), { status: 405, headers: H }));
  return request.json().then(function (body) {
    var out;
    try { out = rideEta(body); } catch (e) { return new Response(JSON.stringify({ error: String(e && e.message || e) }), { status: 500, headers: H }); }
    return new Response(JSON.stringify(out), { headers: H });
  }, function () { return new Response(JSON.stringify({ error: 'JSON 아님' }), { status: 400, headers: H }); });
}

if (typeof module !== 'undefined') module.exports = { reArrCheer: reArrCheer, rideEta: rideEta, rideRow: rideRow, rideArrive: rideArrive, _reHold: _reHold, rideLabels: rideLabels, _rePos: _rePos, handleRideEta: handleRideEta, RIDE_ETA_DEFAULTS: RIDE_ETA_DEFAULTS };
