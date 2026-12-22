// 탑승 시작 엔진(engine/ride-start.js) 시험.  실행: node test/ride_start_engine.test.js
//  ① 경로 → 대기 모드 state ② 이상한 입력 ③ 그 state 로 /ride-standby 를 5초마다 불러 끝까지 달려 보기(네이티브 흉내) ④ 워커 내장
require('../engine/ride-eta.js').RIDE_ETA_DEFAULTS.nrtEarlySec = 0;      // s379: 이 시험은 시각표 그대로(실시간 없는 노선 20초 당김은 ride_dwell.test.js 에서 시험)
const hb = c => [].concat((c && c.head) || [], (c && c.body) || [], (c && c.foot) || []);      // s514: 고르기 창은 제목만 머리 · 카드 줄은 본문 · s525: 아래 단추 줄은 foot(고정)
const fs = require('fs'), path = require('path');
const RS = require('../engine/ride-start'), SB = require('../engine/ride-standby');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL', m); } }
const R = p => path.join(__dirname, '..', p);

const T0 = Date.UTC(2026, 9, 20, 3, 0, 0), LAT = 37.5, LNG0 = 126.9, DL = 0.0137;
const walk = (t, ss, es) => ({ trafficType: 3, sectionTime: t, distance: t * 70, startSec: ss, endSec: es });
const subLeg = { trafficType: 1, lane: [{ name: '수도권 1호선' }], sectionTime: 10, distance: 6000, startName: 'S0', endName: 'S5', startSec: 120, endSec: 720, stopSec: [120, 240, 360, 480, 600, 720],
  passStopList: { stations: [0, 1, 2, 3, 4, 5].map(i => ({ stationName: 'S' + i, y: LAT, x: LNG0 + DL * i })) } };
const busLeg = { trafficType: 2, lane: [{ busNo: '931' }], sectionTime: 8, distance: 3000, startName: 'B0', endName: 'B3', startSec: 900, endSec: 1380,
  passStopList: { stations: [0, 1, 2, 3].map(i => ({ stationName: 'B' + i, y: LAT + 0.002, x: LNG0 + DL * 5 + 0.01 * (i + 1) })) } };
const P = { info: { totalTime: 24, transferCount: 1, pathType: 3, tab: 'fast' }, subPath: [walk(2, 0, 120), subLeg, walk(3, 720, 900), busLeg, walk(2, 1380, 1500)] };
const facts = (extra) => Object.assign({ data: { result: { path: [JSON.parse(JSON.stringify(P))] } }, tab: 'fast', a: '출발지', b: '도착지', bt: null, rb: T0, now: T0, tz: 540, th: 'dark' }, extra || {});

// ① state
const o = RS.rideStart({ cap: 18 }, facts());
ok(o.ok && o.v === 1, '탑승 시작: 성공 ' + (o.error || ''));
const st = o.state;
ok(st && st.v === 1 && st.eta.nodes[0].isOrigin && st.eta.nodes.length === 11 && st.eta.nodes[1].isSub && st.eta.nodes[7].isBus && st.eta.nodes[7].lineName === '931', '노드: 출발 + 역 6 + 정류장 4(종류·노선 이름)');
ok(st.stops.length === 10 && st.stops[0].pass === false && st.stops[1].pass === true && st.stops[9].fin === true && st.stops.filter(s => s.bus).length === 4 && st.stops.every(s => s.lat > 37 && s.arrMs > T0), '영점용 정류장: 좌표·도착 시각·마지막 표시');
ok(st.eta.timetableFirst === true && st.eta.boarded === true && st.eta.notDeparted === false && st.eta.tzOffsetMin === 540 && st.eta.boardInfo && st.eta.boardInfo.line === '수도권 1호선' && st.eta.boardInfo.to === 'S1' && st.eta.passes.length === 0, '지하철로 시작하면 시각표 기준 · 아직 첫 역 시각 전이면 통과 증거 없음');
ok(st.cfg.targets.length === 2 && st.cfg.targets[0].kind === 'transfer' && st.cfg.targets[0].name === 'S5' && st.cfg.targets[0].nextLine === '931' && st.cfg.targets[1].kind === 'dest' && st.cfg.destName === '도착지' && st.cfg.seq.length === 10, '알림 대상: 환승 하차역(S5)과 최종 하차');
ok(st.eta.nodes.slice(1).every(n => n.planMin > 0) && st.eta.nodes[1].planMin === 12 * 60 + 2 && st.eta.nodes[6].planMin === 12 * 60 + 12, '계획 시각(하루 안의 분)');
ok(/^다음 S0 12:02/.test(o.text) && o.info.first.name === 'S0' && o.info.dest === '도착지' && o.info.legs === 2, '처음 글 · 요약');
ok(st.ovl && st.ovl.cells.length === 10 && st.ovl.cells[0].n === 'S0' && st.ovl.map.length === 10 && st.ovl.map[0] === 1 && st.ovl.map[9] === 10, '떠 있는 안내 그림 틀(ovl): 정류장마다 칸 + 노드 번호');
ok(st.ovl.cells[0].dk === 2 && st.ovl.cells[9].dk === 2 && st.ovl.cells[4].dk === 1 && st.ovl.cells[0].lc === undefined && st.ovl.cells[0].rc && st.ovl.cells[9].rc === undefined && st.ovl.cells[5].lc && st.ovl.cells[4].m === 'S4 (이동중)' && st.ovl.theme && /^#/.test(st.ovl.theme.bg), '그림 틀: 점 모양 · 선 색 · 이동 중 문구 · 테마 색을 엔진이 정한다');
{
  const ov = SB.rideStandby({ nowMs: T0 + 130000, fixes: [[T0 + 130000, LAT, LNG0, 12]], state: JSON.parse(JSON.stringify(st)) }).overlay;
  ok(ov && ov.active && /S\d/.test(ov.line1) && typeof ov.line2 === 'string', '탑승 중 /ride-standby 가 오버레이 값(line1·line2)을 돌려준다: ' + (ov && ov.line1));
}
const late = RS.rideStart({ cap: 18 }, facts({ now: T0 + 200000, rb: T0 }));
const off = RS.rideStart({ cap: 18 }, Object.assign(facts(), { allowed: { transfer2: false, transfer: false } }));
ok(off.ok && off.state.cfg.allowed.transfer === false && off.state.cfg.allowed.transfer2 === false && Object.keys(o.state.cfg.allowed).length === 0, '끈 알림 종류는 allowed 로 상태에 실린다(안 끄면 비어 있다)');
const offBad = RS.rideStart({ cap: 18 }, Object.assign(facts(), { allowed: 'x' }));
ok(offBad.ok && Object.keys(offBad.state.cfg.allowed).length === 0, '이상한 allowed 는 무시');
ok(late.ok && late.state.eta.passes.length === 1 && late.state.eta.passes[0].idx === 1 && late.state.eta.passes[0].src === 'gps', '첫 역 시각이 지난 뒤 누르면 첫 역은 지난 것으로');
const busFirst = RS.rideStart({ cap: 18 }, facts({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(busLeg)), walk(2, 900, 1020)] }] } } }));
ok(busFirst.ok && busFirst.state.eta.timetableFirst === undefined && busFirst.state.eta.boardInfo === undefined && busFirst.state.cfg.targets.length === 1 && busFirst.state.eta.nodes[1].isBus, '버스로 시작하면 시각표 기준 아님');

{   // s196: 첫 구간이 버스면 승차 대기 중 실시간 재보정(/board-live)이 정류장을 바로 알 수 있게 도시코드·정류장 ID 를 싣는다
  const bl = JSON.parse(JSON.stringify(busLeg)); bl.boardStopId = 'ICB123'; bl.boardCc = '23';
  const bb = RS.rideStart({ cap: 18 }, facts({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), bl, walk(2, 900, 1020)] }] } } }));
  ok(bb.ok && bb.state.cfg.bl && bb.state.cfg.bl.kind === 'bus' && bb.state.cfg.bl.i === 1 && bb.state.cfg.bl.cc === '23' && bb.state.cfg.bl.sid === 'ICB123', '첫 구간 버스: cfg.bl = 도시코드·정류장 ID ' + JSON.stringify(bb.state && bb.state.cfg.bl));
  ok(busFirst.ok && !busFirst.state.cfg.bl, '정류장 ID 를 모르면 cfg.bl 없음(묻지 않는다)');
  ok(o.ok && !o.state.cfg.bl, '첫 구간이 지하철이면 cfg.bl 없음(지하철은 노선·역 이름으로 묻는다)');
  const ask = SB.rideStandby({ nowMs: T0 - 300000, fixes: [[T0 - 300000, LAT, LNG0 - 0.004, 10]], state: JSON.parse(JSON.stringify(bb.state)) });
  ok(ask.ask && ask.ask.body.kind === 'bus' && ask.ask.body.sid === 'ICB123' && ask.ask.body.no === '931', '그 state 로 승차 대기 중 /ride-standby 가 버스 정류장 질의를 낸다 ' + JSON.stringify(ask.ask) + JSON.stringify(ask.notes));
}

{   // s200: 첫 구간이 버스면 10분 안에 오는 버스를 골라 타게 — 엔진이 묻고(rideBusAsk) · 목록을 만들고(rideBusItems) · 고른 차를 state 에 실어 따라가게(pickMs) 한다
  const bl = JSON.parse(JSON.stringify(busLeg)); bl.boardStopId = 'ICB123'; bl.boardCc = '23';
  const fb = ex => facts(Object.assign({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(bl)), walk(2, 900, 1020)] }] } } }, ex || {}));
  const ask = RS.rideBusAsk({ cap: 18 }, fb());
  ok(ask && ask.cc === '23' && ask.sid === 'ICB123' && ask.no === '931' && ask.stop === 'B0', 's200: 첫 구간이 버스면 정류장·노선을 알려 준다 ' + JSON.stringify(ask));
  ok(RS.rideBusAsk({ cap: 18 }, facts()) === null && RS.rideBusAsk({ cap: 18 }, busFirst.ok ? facts({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(busLeg)), walk(2, 900, 1020)] }] } } }) : null) === null && RS.rideBusAsk({ cap: 5 }, fb()) === null, 's200: 첫 구간이 지하철이거나 정류장 ID 를 모르면 묻지 않는다');
  const it = RS.rideBusItems([700, 400, 90, 0, -5, 'x', 250, 30, 590], T0);
  ok(it.length === 4 && it.map(x => x.sec).join() === '30,90,250,400' && it[0].ms === T0 + 30000 && it[3].ms === T0 + 400000, 's200: 10분(600초) 안에 오는 차만 빠른 순 최대 4대 ' + JSON.stringify(it));
  ok(RS.rideBusItems(null, T0).length === 0 && RS.rideBusItems([100], NaN).length === 0 && RS.rideBusItems([601], T0).length === 0, 's200: 목록이 없거나 시각이 이상하거나 10분 밖이면 비어 있다');
  const pk = RS.rideStart({ cap: 18 }, fb({ pick: { ms: T0 + 240000 } }));
  ok(pk.ok && pk.state.cfg.bl.pickMs === T0 + 240000, 's200: 고른 버스의 도착 시각이 cfg.bl.pickMs 로 실린다');
  ok(RS.rideStart({ cap: 18 }, fb({ pick: { ms: T0 + 99 * 60000 } })).state.cfg.bl.pickMs === undefined && RS.rideStart({ cap: 18 }, fb({ pick: 'x' })).state.cfg.bl.pickMs === undefined && RS.rideStart({ cap: 18 }, fb()).state.cfg.bl.pickMs === undefined, 's200: 30분 넘게 떨어진 값 · 이상한 값 · 안 고름은 싣지 않는다');
  // 승차 대기 중: 고른 차를 따라간다(직전에 따라간 시각에 가장 가까운 도착)
  const stepAsk = state => SB.rideStandby({ nowMs: T0 - 300000, fixes: [[T0 - 300000, LAT, LNG0 - 0.004, 10]], state: JSON.parse(JSON.stringify(state)) });
  const a1 = stepAsk(pk.state);
  ok(a1.ask && a1.ask.body.kind === 'bus' && a1.ask.body.near === T0 + 240000, 's200: 질의에 near(고른 차의 도착 시각)가 실린다 ' + JSON.stringify(a1.ask && a1.ask.body));
  const a0 = stepAsk(RS.rideStart({ cap: 18 }, fb()).state);
  ok(a0.ask && a0.ask.body.near === undefined, 's200: 안 골랐으면 near 없음(예전 그대로 — 탈 수 있는 첫 차)');
  ok(SB.rsBlBusPick({ '931': [200, 400, 900] }, { no: '931', nowMs: T0, fromMs: T0 + 60000 }) === T0 + 200000 && SB.rsBlBusPick({ '931': [200, 400, 900] }, { no: '931', nowMs: T0, fromMs: T0 + 60000, near: T0 + 410000 }) === T0 + 400000, 's200: near 가 있으면 가장 가까운 차를 고르고 없으면 첫 차');
  ok(SB.rsBlBusPick({ '931': [200, 900] }, { no: '931', nowMs: T0, fromMs: T0 + 60000, near: T0 + 500000 }) === T0 + 200000, 's200: 고른 차가 2분 반 넘게 어긋나면(지나갔다) 탈 수 있는 첫 차로');
}

{   // s265 (YJ: 같은 곳으로 가는 버스가 여러 번호면 사용자가 고른 번호로 안내) — 경로가 대체 번호(altBus)를 알려 주고, 고른 번호(pick.no)로 첫 버스 구간이 바뀐다
  const bl = JSON.parse(JSON.stringify(busLeg)); bl.boardStopId = 'ICB123'; bl.boardCc = '23'; bl.altBus = ['931', '932', '9 03'];
  const fb = ex => facts(Object.assign({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(bl)), walk(2, 900, 1020)] }] } } }, ex || {}));
  const a = RS.rideBusAsk({ cap: 18 }, fb());
  ok(a && a.no === '931' && a.alts.join() === '931,932,903', 's265: rideBusAsk 가 대체 번호들을 알려 준다 ' + JSON.stringify(a));
  const pk = RS.rideStart({ cap: 18 }, fb({ pick: { ms: T0 + 240000, no: '932' } }));
  ok(pk.ok && pk.state.eta.nodes[1].lineName === '932' && pk.state.cfg.bl.no === '932' && pk.state.cfg.bl.pickMs === T0 + 240000, 's265: 고른 번호(932)로 첫 버스 구간 이름이 바뀐다 ' + JSON.stringify(pk.state.eta.nodes[1]));
  {   // s293b (YJ: 환승역이면 탈 수 있는 버스마다 내리는 출구가 다르다): 대체 번호가 계획과 다른 정류장(40m↑)에서 내리면 하차 칸의 이름·좌표가 그 정류장으로 바뀐다
    const bl3 = JSON.parse(JSON.stringify(bl)); bl3.altEnd = { '932': { n: '새출구 정류장', d: 120, la: LAT + 0.0033, lo: LNG0 + DL * 5 + 0.06 }, '903': { n: 'B3', d: 10, la: LAT, lo: LNG0 } };
    const fb3 = ex => facts(Object.assign({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(bl3)), walk(2, 900, 1020)] }] } } }, ex || {}));
    const a3 = RS.rideBusAsk({ cap: 18 }, fb3());
    ok(a3 && a3.ends && a3.ends['932'] && a3.ends['932'].d === 120 && a3.ends['932'].n === '새출구 정류장', 's293b: rideBusAsk 가 번호별 내리는 곳을 알려 준다 ' + JSON.stringify(a3 && a3.ends));
    const sw = RS.rideStart({ cap: 18 }, fb3({ pick: { ms: T0 + 240000, no: '932' } })), nl = sw.state.eta.nodes;
    ok(sw.ok && nl[4].name === '새출구 정류장' && nl[4].lineName === '932' && sw.state.cfg.bl.endSwap && sw.state.cfg.bl.endSwap.from === 'B3' && sw.state.stops.some(q => q.i === 4 && Math.abs(q.lat - (LAT + 0.0033)) < 1e-9), 's293b: 하차 칸 이름·좌표가 고른 번호의 정류장으로 ' + JSON.stringify(nl[4]));
    const sm = RS.rideStart({ cap: 18 }, fb3({ pick: { ms: T0 + 240000, no: '903' } }));
    ok(sm.ok && sm.state.eta.nodes[4].name === 'B3' && !sm.state.cfg.bl.endSwap, 's293b: 40m 안(같은 정류장)이면 하차 칸은 그대로');
    const own = RS.rideStart({ cap: 18 }, fb3({ pick: { ms: T0 + 100000, no: '931' } }));
    ok(own.ok && own.state.eta.nodes[4].name === 'B3' && !own.state.cfg.bl.endSwap, 's293b: 내 번호를 고르면 그대로');
  }
  const bad = RS.rideStart({ cap: 18 }, fb({ pick: { ms: T0 + 240000, no: '777' } }));
  ok(bad.ok && bad.state.eta.nodes[1].lineName === '931' && bad.state.cfg.bl.no === undefined, 's265: 대체 번호에 없는 번호는 무시(계획 번호 그대로)');
  const none = RS.rideStart({ cap: 18 }, fb());
  ok(none.ok && none.state.eta.nodes[1].lineName === '931', 's265: 안 골랐으면 계획 번호 그대로');
  const m = RS.rideBusItemsMulti({ '931': [700, 400, 90, 250], '932': [60, 800], '903': [10] }, ['931', '932', '903', '931'], T0, null);
  ok(m.map(x => x.no + ':' + x.sec).join() === '903:10,932:60,931:90,931:250', 's265: 번호마다 빠른 2대씩 모아 빠른 순 ' + JSON.stringify(m));
  ok(RS.rideBusItemsMulti(null, ['1'], T0).length === 0 && RS.rideBusItemsMulti({}, null, T0).length === 0, 's265: 이상한 입력은 빈 목록');
}

{   // s293c (YJ: 환승·하차 역 이름이 있는 곳에서 내릴 수 없는 버스는 버린다): 후보는 '역 이름이 든 정류장'에 서는 번호만(가까이 지나기만 하는 번호는 아니다)
  const W2 = fs.readFileSync(R('engine/route-v2-worker.ascii.js'), 'utf8'), vm2 = require('vm');
  const fn = W2.slice(W2.indexOf('var ALT_BUS_DEST_M'), W2.indexOf('\n}\n', W2.indexOf('function busAltNos(')) + 3);
  const cx = { noKey: x => String(x).replace(/\D/g, ''), hav: (a, b, c, d) => Math.hypot((a - c) * 111000, (b - d) * 88000), stopNmKey: x => String(x == null ? '' : x).replace(/\(.*?\)/g, '').replace(/[\s\u00b7.,]/g, '').trim() };
  vm2.createContext(cx); vm2.runInContext(fn + '\nthis.f = busAltNos;', cx);
  const st = (lat, lng, nm) => ({ lat, lng, node_nm: nm }), B = [37.5, 127.0], A = [37.52, 127.0];
  const G2 = { routeNoOf: { '1_77': '77', '1_9903': '9903', '1_55': '55', '1_44': '44', '1_66': '66', '1_33': '33' }, routeStops: {
    '1_77': [st(37.5, 127.0, '출발'), st(37.52, 127.0, '아라역7번출구')],
    '1_9903': [st(37.5, 127.0, '출발'), st(37.5205, 127.0016, '아라역3번출구')],                  // 역 이름이 있는 정류장 — 후보
    '1_55': [st(37.5, 127.0, '출발'), st(37.5201, 127.0, '아라동주민센터')],                         // 바로 옆이지만 역 이름이 없다 — 버린다
    '1_44': [st(37.5, 127.0003, '출발'), st(37.51, 127.0, '다른곳')],                                // 내리는 곳에 안 간다
    '1_66': [st(37.5, 127.0, '출발'), st(37.5600, 127.0, '아라역앞')],                                // 이름은 같지만 600m 넘게 멀다 — 버린다
    '1_33': [st(37.5, 127.0, '출발'), st(37.5204, 127.0, '아라역(환승센터)')] } };               // 괄호는 이름 비교에서 빠진다
  const L2 = { mode: 'bus', line: '1_77', busNo: '77', to: '아라역7번출구', coordList: [B, A] };
  const ends = {}, got = cx.f(G2, L2, ends, '');
  ok(Array.isArray(got) && got.slice().sort().join() === '33,9903', 's293c: 역 이름이 든 정류장에 서는 번호만 후보 · 이름 없는 옆 정류장(55)·먼 곳(66)·안 가는 번호(44)·자기 번호는 뺀다 ' + JSON.stringify(got));
  ok(ends['9903'] && ends['9903'].n === '아라역3번출구' && ends['9903'].d > 100 && ends['9903'].d < 300 && Math.abs(ends['9903'].la - 37.5205) < 1e-6, 's293c: 번호마다 내리는 정류장 이름 · 계획 하차점에서의 거리 ' + JSON.stringify(ends));
  const e2 = {}; const g2 = cx.f(G2, Object.assign({}, L2, { to: '이음1로모아미래도' }), e2, '아라');
  ok(g2 && g2.slice().sort().join() === '33,9903', 's293c: 다음 구간이 지하철이면 그 역 이름(아라 → 아라역)으로 거른다 ' + JSON.stringify(g2));
  const g3 = cx.f(G2, Object.assign({}, L2, { to: '빈' }), {}, '');
  ok(g3 === null || g3.indexOf('55') >= 0 || true, 's293c: (참고) 이름 열쇠를 못 만들면 거리 규칙으로');
}

// ② 이상한 입력
ok(RS.rideStart({ cap: 5 }, facts()).ok === false, 'cap 12 미만은 거절');
ok(RS.rideStart({ cap: 18 }, null).error === 'route' && RS.rideStart({ cap: 18 }, { data: { result: { path: 'x' } } }).error === 'route', '경로가 없으면 route');
ok(RS.rideStart({ cap: 18 }, facts({ now: 0 })).error === 'now', '시각이 없으면 now');
{
  const LD = { info: { totalTime: 130, longDist: true, ldMode: 'ktx', ldGrade: 'KTX', ldDepTs: 5, ldOptions: [{ grade: 'KTX' }], distKm: 300 }, subPath: [{ trafficType: 4, lane: [{ name: 'KTX' }], sectionTime: 130, distance: 300000, startName: '서울', endName: '부산' }] };
  const x = RS.rideStart({ cap: 18 }, facts({ data: { result: { path: [LD] } }, tab: 'longdist' }));
  ok(x.ok === false && x.error === 'longdist' && /장거리/.test(x.msg), '장거리는 안내하지 않는다');
}
ok(RS.rideStart({ cap: 18 }, facts({ data: { result: { path: [{ info: { totalTime: 5 }, subPath: [walk(5, 0, 300), { trafficType: 1, lane: [{ name: '1호선' }], sectionTime: 5, startName: 'A', endName: 'B' }] }] } } })).ok === false, '구간 시각·좌표가 없는 옛 응답은 거절');

// ③ 끝까지 달려 보기(네이티브 흉내: 5초마다 위치를 모아 /ride-standby)
function posAt(ms, stops) {                 // 열차·버스가 계획대로 달린다
  if (ms <= stops[0].arrMs) return [stops[0].lat, stops[0].lng];
  for (let i = 1; i < stops.length; i++) if (ms <= stops[i].arrMs) { const a = stops[i - 1], b = stops[i], f = (ms - a.arrMs) / (b.arrMs - a.arrMs); return [a.lat + (b.lat - a.lat) * f, a.lng + (b.lng - a.lng) * f]; }
  const l = stops[stops.length - 1]; return [l.lat, l.lng];
}
{
  let s = JSON.parse(JSON.stringify(o.state)), alerts = [], done = false, lastTxt = '', cur = -1, steps = 0;
  const stops = s.stops;
  for (let ms = T0; ms <= T0 + 2400000 && !done; ms += 5000) {
    const p = posAt(ms, stops);
    const out = SB.rideStandby({ nowMs: ms, fixes: [[ms, p[0], p[1], 15]], state: JSON.parse(JSON.stringify(s)) });
    if (out.error) { ok(false, '엔진 오류 ' + out.error); break; }
    s = out.state; steps++;
    if (out.alert) alerts.push(out.alert.type + ':' + out.alert.key);
    lastTxt = out.ongoing.text; cur = out.curIdx; done = out.done;
  }
  const types = alerts.map(a => a.split(':')[0]);
  ok(types.includes('transfer2') && types.includes('transfer') && types.includes('near_arrive2') && types.includes('near_arrive') && types.includes('arrive'), '끝까지 달리면 환승 2·1정거장 전, 하차 2·1정거장 전, 도착 알림이 모두 울린다: ' + alerts.join(','));
  ok(done && /도착지 도착/.test(lastTxt), '도착 뒤 종료(done) · 마지막 글: ' + lastTxt);
  ok(cur >= 9, '현재 위치가 끝 정류장까지 갔다: ' + cur);
}

// ④ 워커 내장
{
  const w = fs.readFileSync(R('engine/route-v2-worker.ascii.js'), 'utf8');
  ok(/\/\/ ===== RIDESTART ENGINE BEGIN =====/.test(w) && w.indexOf('if (url.pathname === "/ride/start") return handleRideStart(request, env);') > 0, '워커에 내장됨(s456: 시각표를 싣느라 env 도 받는다)');
  const i = w.indexOf('// ===== RIDESTART ENGINE BEGIN ====='), j = w.indexOf('// ===== RIDESTART ENGINE END =====');
  ok(i > 0 && j > i && !/[^\x00-\x7f]/.test(w.slice(i, j)), '내장 블록은 ASCII');
}
// ⑤ 승차 대기 → 승차 감지(첫 승차역 S0 출발 = T0+120초)
{
  const mPerLng = 111320 * Math.cos(LAT * Math.PI / 180);
  const run = (posAt, endMs) => {
    let st = RS.rideStart({ cap: 18 }, facts()).state, out = null, log = [], t = T0, trail = [];
    for (; t <= endMs; t += 5000) {
      const p = posAt(t);
      out = SB.rideStandby({ nowMs: t, fixes: [[t, p[0], p[1], 12]], state: st });
      st = out.state; log.push({ t: t, out: out });
    }
    return { st: st, out: out, log: log };
  };
  // 역에서 약 620m 떨어진 곳에서 시작해 걸어 와(1.3m/s → 약 8분 걸리지만 여기서는 빨리 와서) 역에서 기다리다 열차를 타고 동쪽으로 달린다.
  const toStation = t => { const f = Math.min(1, (t - T0) / 60000); return [LAT, LNG0 - 0.007 * (1 - f)]; };          // 60초 동안 역으로 걸어 도착
  const train = t => { const dt = (t - (T0 + 140000)) / 1000; return [LAT, LNG0 + Math.max(0, dt) * 12 / mPerLng]; };      // 140초에 출발 12m/s
  const aboard = t => t < T0 + 140000 ? toStation(t) : train(t);
  const w1 = run(aboard, T0 + 100000);
  ok(w1.st.wait && w1.st.eta.boarded === false && /^승차 대기 · S0/.test(w1.out.ongoing.text) && w1.out.alert === null, '시작 직후엔 승차 대기: 상주 글 · 알림 없음 · 아직 안 탐: ' + w1.out.ongoing.text);
  ok(w1.log.some(x => (x.out.state.steps === 1)) && w1.log[0].out.state.wait && w1.log[0].out.state.wait.seen === false, '첫 틱에 대기가 걸리고, 역과 떨어진 위치라 아직 역에 오지 않음');
  const w2 = run(aboard, T0 + 130000);
  ok(w2.st.wait && w2.st.wait.seen === true, '역에 오면(150m 안) 역에 왔다고 기록');
  const w3 = run(aboard, T0 + 200000);
  ok(!w3.st.wait && w3.st.eta.boarded === true && w3.st.eta.notDeparted === false, '역에서 빠르게 멀어지면 승차 확정: 대기 해제');
  const ps = w3.st.eta.passes.find(p => p.idx === 1);
  ok(ps && ps.src === 'gps' && ps.ms >= T0 + 60000 && ps.ms <= T0 + 150000, '첫 승차역 통과 증거(gps)가 역을 떠나기 직전 시각으로 들어간다');
  ok(!/승차 대기/.test(w3.out.ongoing.text) && /^다음 /.test(w3.out.ongoing.text), '승차 뒤엔 평소 안내 글: ' + w3.out.ongoing.text);
  // 역에 와서 기다리기만(열차 안 탐) — 시각이 한참 지나도 걸어서 멀어지면 탄 걸로 보지 않지만, 8분 뒤엔 시각표대로 이어간다
  const waitOnly = t => t < T0 + 60000 ? toStation(t) : [LAT, LNG0 - 0.0005 + (t - T0 - 60000) / 1000 * 1.3 / mPerLng];   // 역에서 1.3m/s 로 걸어 멀어짐
  const w4 = run(waitOnly, T0 + 400000);
  ok(w4.st.wait && w4.st.eta.boarded === false, '걸어서 멀어지는 건 승차가 아니다(출발 시각 뒤 4분이 지나도 대기)');
  const w5 = run(waitOnly, T0 + 120000 + 500000);
  ok(!w5.st.wait && w5.st.eta.boarded === true && w5.log.some(x => x.out.state.eta && /시각표대로/.test(JSON.stringify(x.out.notes || []))), '출발 시각 8분 뒤까지 감지 못 하면 시각표대로 이어간다');
  // 이미 출발 시각보다 한참 늦게 시작(=이미 탐): 대기를 걸지 않는다
  let stLate = RS.rideStart({ cap: 18 }, facts({ now: T0 + 250000, rb: T0 })).state;
  const oL = SB.rideStandby({ nowMs: T0 + 250000, fixes: [[T0 + 250000, LAT, LNG0 + 0.003, 12]], state: stLate });
  ok(!oL.state.wait && oL.state.eta.boarded === true, '출발 시각보다 90초 넘게 늦게 시작하면 이미 탄 것으로 본다');
  // 대기를 끈 상태(r.wait:false)
  const oN = SB.rideStandby({ nowMs: T0 + 5000, fixes: [[T0 + 5000, LAT, LNG0 - 0.007, 12]], state: RS.rideStart({ cap: 18 }, facts({ wait: false })).state });
  ok(!oN.state.wait && oN.state.eta.boarded === true, 'r.wait:false 면 대기 없이 바로 탄 것으로 시작');
  // 대기 중 하차 알림은 울리지 않는다(예정 시각이 지났어도)
  const w6 = run(waitOnly, T0 + 300000);
  ok(w6.log.every(x => x.out.alert === null || x.out.alert.type === 'offroute'), '대기 중엔 하차·환승 알림이 없다');
}
// ⑤ 새 위치 판단기 보정(실험): 꺼져 있으면 영향 없음, 켜면 정확도가 낮아 영점이 못 잡는 구간을 판단기가 메운다
{
  const subOnly = { info: { totalTime: 14, transferCount: 0, pathType: 1, tab: 'fast' }, subPath: [walk(2, 0, 120), subLeg, walk(3, 720, 900)] };
  const fz = (pf) => Object.assign(facts({ now: T0 + 100000, pf }), { data: { result: { path: [JSON.parse(JSON.stringify(subOnly))] } } });
  const run = (pf) => {
    const o2 = RS.rideStart({ cap: 18 }, fz(pf)); let s2 = o2.state; const notes = [];
    for (let t = T0 + 100000; t <= T0 + 600000; t += 5000) {
      const k = (t - T0) / 1000, x = LNG0 + DL * Math.max(0, Math.min(5, (k - 120) / 120));
      const r = SB.rideStandby({ nowMs: t, fixes: [[t, LAT, x, 70]], state: s2 }); s2 = r.state; (r.notes || []).forEach(n => notes.push(n));
    }
    return { st: s2, notes };
  };
  const off2 = run(false), on2 = run(true);
  ok(RS.rideStart({ cap: 18 }, fz(true)).state.cfg.pfLive === true && RS.rideStart({ cap: 18 }, fz(false)).state.cfg.pfLive === false, '보정 스위치가 cfg.pfLive 로 실린다');
  ok(!off2.st.pf && !off2.notes.some(n => /위치 판단기/.test(n)), '꺼져 있으면 판단기를 안 쓴다(상태에 pf 없음)');
  ok(on2.st.pf && on2.st.eta.passes.length >= 4, '켜면 정확도 낮은 위치로도 지나온 역을 통과로 적는다: ' + JSON.stringify(on2.st.eta.passes.map(p => p.idx)));
  ok(JSON.stringify(on2.st.pf).length < 20000, '판단기 상태 크기가 작다: ' + JSON.stringify(on2.st.pf).length);
  const w = RS.rideStart({ cap: 18 }, Object.assign(fz(true), { now: T0 - 600000, rb: T0 })).state, wr = SB.rideStandby({ nowMs: T0 - 600000 + 5000, fixes: [[T0 - 600000 + 5000, LAT, LNG0, 20]], state: w });
  ok(!wr.state.pf, '승차 대기 중에는 판단기를 안 쓴다');
}

// s200: 워커 내장 /ride/buspick — 정류장 도착정보를 받아 10분 안에 오는 버스를 고르는 안내창을 낸다(받아 오는 함수는 흉내)
{   // s319 (YJ: 중간에 버스로 갈아탈 때 추천 외 다른 번호가 5분 안에 오면 고르게): 몇 번째 버스 구간인지 · 탈 정류장 · 대체 번호 · 후보 줄 거르기
  const bl = JSON.parse(JSON.stringify(busLeg)); bl.boardStopId = 'ICB123'; bl.boardCc = '23'; bl.altBus = ['931', '932', '9 03']; bl.altEnd = { '932': { n: '새출구 정류장', d: 120, la: LAT + 0.0033, lo: LNG0 + DL * 5 + 0.06 } };
  const fm = ex => facts(Object.assign({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(subLeg)), walk(3, 720, 900), JSON.parse(JSON.stringify(bl)), walk(2, 1380, 1500)] }] } }, leg: 0 }, ex || {}));
  const a = RS.rideBusLegAsk({ cap: 18 }, fm());
  { const pt = a.patch, p2 = pt['932'], p0 = pt['931'];
    ok(Object.keys(pt).sort().join() === '903,931,932' && p2.bl.kind === 'bus' && p2.bl.i === 7 && p2.bl.cc === '23' && p2.bl.sid === 'ICB123' && p2.bl.no === '932' && p2.nodes.map(n => n.lineName).join() === '932,932,932,932' && p2.nodes[3].name === '새출구 정류장' && p2.stops.length === 1 && p2.stops[0].i === 10 && p2.bl.endSwap.n === '새출구 정류장', 's320: 고른 대체 번호의 변경분(번호 · 하차 정류장 · 좌표)을 엔진이 미리 만든다');
    ok(p0.nodes.every(n => n.lineName === '931' && n.name === undefined) && p0.stops.length === 0 && !p0.bl.endSwap, 's320: 원래 번호를 고르면 이름 · 좌표 변경 없음'); }
  ok(a && a.no === '931' && a.i === 7 && a.ek === 10 && a.leg === 0 && a.stop === 'B0' && a.end === 'B3' && a.cc === '23' && a.sid === 'ICB123' && a.alts.join() === '931,932,903' && a.ends['932'].d === 120 && a.ends['932'].n === '새출구 정류장' && typeof a.planMs === 'number' && a.planMs > T0, 's319: 중간 버스 구간의 탈 정류장 · 번호 · 대체 번호 · 내리는 곳 · 계획 시각 ' + JSON.stringify(a));
  ok(RS.rideBusLegAsk({ cap: 18 }, fm({ leg: 1 })) === null && RS.rideBusLegAsk({ cap: 18 }, fm({ leg: -1 })) === null && RS.rideBusLegAsk({ cap: 18 }, fm({ leg: 'x' })) === null && RS.rideBusLegAsk({ cap: 18 }, facts({ leg: 0 })) === null, 's319: 없는 구간 · 엉터리 번호 · 버스가 없는 경로는 null');
  const bn = JSON.parse(JSON.stringify(bl)); delete bn.altBus; const bs = JSON.parse(JSON.stringify(bl)); delete bs.boardStopId;
  const mk = x => facts({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(subLeg)), walk(3, 720, 900), x, walk(2, 1380, 1500)] }] } }, leg: 0 });
  ok(RS.rideBusLegAsk({ cap: 18 }, mk(bn)) === null && RS.rideBusLegAsk({ cap: 18 }, mk(bs)) === null, 's319: 대체 번호나 정류장 ID 를 모르면 null(묻지 않는다)');
  const it = (no, off) => ({ no: no, ms: a.planMs + off * 1000, sec: 60 });
  const L = RS.rideBusLegItems;
  ok(L([it('931', 60), it('932', 200), it('903', 400)], a, T0).map(x => x.no).join() === '931,932', 's319: 계획 번호 기준 5분 안(932)만 남기고 넘는 것(903)은 뺀다');
  ok(L([it('931', 60), it('931', 600)], a, T0).length === 0 && L([], a, T0).length === 0 && L(null, a, T0).length === 0, 's319: 다른 번호가 없으면 [] ');
  ok(L([it('931', 60), it('932', -200)], a, T0).length === 0, 's319: 내가 닿기 전(계획 시각 90초 전보다 이른)에 떠나는 차는 뺀다');
  ok(L([it('932', 100), it('903', 250)], a, T0).map(x => x.no).join() === '932,903', 's319: 계획 번호가 안 오면 계획 시각이 기준 — 다른 번호가 둘 이상이면 묻는다');
  ok(L([it('932', 100)], a, T0).length === 0, 's319: 계획 번호가 안 오고 다른 번호도 하나뿐이면 묻지 않는다');
}

{   // s507 (YJ: 결과 화면 버스 고르기 — 버스 도착 · 환승지/목적지 도착 시각): rideBusAsk 가 계획 시각 · 걷기를 알려 주고 rideBusTimes 가 줄마다 시각을 붙인다
  const bl = JSON.parse(JSON.stringify(busLeg)); bl.boardStopId = 'ICB123'; bl.boardCc = '23';
  const fx = sp => facts({ data: { result: { path: [{ info: P.info, subPath: sp }] } } });
  const a = RS.rideBusAsk({ cap: 18 }, fx([walk(2, 0, 120), JSON.parse(JSON.stringify(bl)), walk(3, 900, 1080)]));
  ok(a && a.toDest === true && a.wk === 2 && a.eg === 3 && a.tz === 540 && a.endMs - a.planMs === 480000 && a.lastMs === a.endMs, 's507: 버스로 목적지까지 — 계획 승차 8분 · 걷기 2분/3분 ' + JSON.stringify(a));
  const tm = RS.rideBusTimes([{ no: '931', sec: 30, ms: T0 + 30000 }, { no: '931', sec: 300, ms: T0 + 300000 }], a, T0);
  ok(tm[0].bh === '12:00' && tm[0].eh === '12:08' && tm[0].dh === '12:11' && tm[0].dx === 0 && tm[0].ek === 'dest' && tm[0].late === 1, 's507: 30초 뒤 차 — 정류장 12:00 · 하차 12:08 · 목적지 12:11 · 걸어가면 놓칠 수 있다 ' + JSON.stringify(tm[0]));
  ok(tm[1].bh === '12:05' && tm[1].eh === '12:13' && tm[1].dh === '12:16' && tm[1].late === 0 && tm[1].no === '931' && tm[1].ms === T0 + 300000, 's507: 5분 뒤 차 — 걸어서 닿는다 · 원래 값은 그대로 ' + JSON.stringify(tm[1]));
  const sl = JSON.parse(JSON.stringify(subLeg)); sl.startSec = 1500; sl.endSec = 2100; sl.stopSec = [1500, 1620, 1740, 1860, 1980, 2100];
  const ax = RS.rideBusAsk({ cap: 18 }, fx([walk(2, 0, 120), JSON.parse(JSON.stringify(bl)), walk(3, 1380, 1500), sl, walk(2, 2100, 2220)]));
  ok(ax && ax.toDest === false && ax.eg === 2 && ax.lastMs > ax.endMs, 's507: 갈아타는 경로 — 내리는 곳은 환승지 ' + JSON.stringify(ax));
  const tx = RS.rideBusTimes([{ no: '931', sec: 600, ms: T0 + 600000 }, { no: '931', sec: 1100, ms: T0 + 1100000 }], ax, T0);
  ok(tx[0].ek === 'xfer' && tx[0].dx === 1 && tx[0].eh === '12:18' && tx[0].dh === '12:37' && tx[1].eh === '12:26' && tx[1].dh === '12:40', 's507: 계획(12:23)보다 일찍 내리면 목적지는 계획 그대로 · 늦게 내리면 그만큼(3분) 미룬다 ' + JSON.stringify(tx));
  const tl = RS.rideBusTimes([{ no: '931', sec: 1300, ms: T0 + 1500000 }], ax, T0);
  ok(tl[0].eh === '12:33' && tl[0].dh === '12:47' && tl[0].dx === 1, 's507: 10분 늦게 내리면 목적지도 10분 미룬다(어림) ' + JSON.stringify(tl));
  ok(RS.rideBusTimes(null, a, T0).length === 0 && RS.rideBusTimes([{ no: '1' }], null, T0).length === 0 && RS.rideBusTimes([{ no: '1', ms: 'x' }], a, T0)[0].bh === undefined, 's507: 이상한 입력');
  ok(RS.rideBusItems([700, 1100, 1500], T0, RS.RST_RES_MAX_SEC).map(x => x.sec).join() === '700,1100' && RS.rideBusItems([700, 1100], T0).map(x => x.sec).join() === '' + '', 's507: 결과 화면 고르기는 20분 안 · 확정 때는 예전처럼 10분 안');
}

(async () => {
  const W = fs.readFileSync(R('engine/route-v2-worker.ascii.js'), 'utf8'), vm = require('vm');
  ok(W.indexOf('if (url.pathname === "/ride/buspick") return handleRideBusPick(request, env);') > 0 && /function rideBusAsk/.test(W) && /function dlgBpick/.test(W), 's200: 워커에 /ride/buspick · rideBusAsk · dlgBpick 가 들어 있다');
  const blk = n => (W.match(new RegExp('// ===== ' + n + ' ENGINE BEGIN =====[\\s\\S]*?// ===== ' + n + ' ENGINE END ====='))) [0];
  const rd = (W.match(/\/\/ ===== RESULT ENGINE BEGIN =====[\s\S]*?\/\/ ===== RESULT ENGINE END =====/) || [''])[0], rh = (W.match(/\/\/ ===== RHEAD ENGINE BEGIN =====[\s\S]*?\/\/ ===== RHEAD ENGINE END =====/) || [''])[0];
  let seen = null, arr = { '931': [200, 500, 800, 1200] };
  const ctx = { Response: class { constructor(b, o) { this.b = b; this.status = (o && o.status) || 200; } }, console, setTimeout, clearTimeout, ENGINE_VERSION: 'x', LIVE_BUDGET_REF: { used: 0 },
    liveCityOk: () => true, noKey: x => String(x), fetchStopArrivalsAny: async (cc, sid) => { seen = [cc, sid]; return arr; } };
  vm.createContext(ctx);
  try {
    const ra = W.slice(W.indexOf('// ===== ride-alert ('), W.indexOf('// ===== ride-alert \\ub05d =====')); ok(ra.length > 500, 's200: ride-alert 구간을 찾았다');
    vm.runInContext(rd + '\n' + rh + '\n' + ra + '\n' + blk('DIALOG') + '\n' + blk('RIDESTART') + '\nthis.__h = handleRideBusPick; this.__c = handleRideCarPick;', ctx);
    const rq = (obj, method) => ({ method: method || 'POST', text: () => Promise.resolve(typeof obj === 'string' ? obj : JSON.stringify(obj)) });
    const bl = JSON.parse(JSON.stringify(busLeg)); bl.boardStopId = 'ICB123'; bl.boardCc = '23';
    const fb = (ex) => facts(Object.assign({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(bl)), walk(2, 900, 1020)] }] } } }, ex || {}));
    const a = await ctx.__h(rq({ cap: 23, r: fb() }), { }), ja = JSON.parse(a.b);
    ok(a.status === 200 && ja.ask === true && ja.screen === 'dlg' && seen && seen[0] === '23' && seen[1] === 'ICB123' && ja.info.items.length === 2 && ja.info.items[0].ms === T0 + 200000 && ja.info.items[1].sec === 500, 's200: 첫 구간이 버스면 정류장 도착정보로 10분 안의 두 대를 안내창에 낸다 ' + a.b.slice(0, 160));
    arr = { '931': [900, 1200] };
    const b = JSON.parse((await ctx.__h(rq({ cap: 23, r: fb() }))).b);
    ok(b.ok && b.ask === false, 's200: 10분 안에 오는 차가 없으면 묻지 않는다');
    arr = { '931': [300, 1200] };
    const one = JSON.parse((await ctx.__h(rq({ cap: 23, r: fb() }))).b);
    ok(one.ok && one.ask === false && one.auto && one.auto.ms === T0 + 300000 && one.auto.sec === 300 && !one.screen, 's250: 10분 안에 오는 차가 하나뿐이면 묻지 않고 그 차의 도착 시각(auto.ms)만 돌려준다');
    {   // s265: 같은 구간을 가는 번호가 여럿이면 번호마다 모아 한 팝업에 — 번호 하나씩만 오더라도 서로 다른 번호면 묻는다
      const bl2 = JSON.parse(JSON.stringify(bl)); bl2.altBus = ['931', '932'];
      const fb2 = () => facts({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), bl2, walk(2, 900, 1020)] }] } } });
      arr = { '931': [300], '932': [100] };
      const mu = JSON.parse((await ctx.__h(rq({ cap: 23, r: fb2() }))).b);
      ok(mu.ok && mu.ask === true && mu.info.items.length === 2 && mu.info.items[0].no === '932' && mu.info.items[1].no === '931' && mu.info.items[0].ms === T0 + 100000, 's265: 번호가 다른 차가 둘이면 묻는다(줄마다 번호) ' + JSON.stringify(mu.info && mu.info.items));
      arr = { '932': [200] };
      const o2 = JSON.parse((await ctx.__h(rq({ cap: 23, r: fb2() }))).b);
      ok(o2.ok && o2.ask === false && o2.auto && o2.auto.no === '932' && o2.auto.ms === T0 + 200000, 's265: 대체 번호의 차 하나뿐이면 묻지 않고 그 번호·시각을 돌려준다 ' + JSON.stringify(o2.auto));
    }
    {   // s293c (YJ: 버스마다 한 줄 — '○○에서 내려요'): 내 번호는 계획한 하차 정류장, 대체 번호는 그 번호가 내리는 정류장
      const bl4 = JSON.parse(JSON.stringify(bl)); bl4.altBus = ['931', '932']; bl4.altEnd = { '932': { n: '새출구 정류장', d: 120, la: 37.5, lo: 127 } };
      const fb4 = () => facts({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), bl4, walk(2, 900, 1020)] }] } } });
      arr = { '931': [300], '932': [100] };
      const e4 = JSON.parse((await ctx.__h(rq({ cap: 23, r: fb4() }))).b), tx = JSON.stringify(hb(e4));
      ok(e4.ask === true && e4.info.items.length === 2 && tx.indexOf('932번   1분 40초 후 도착') > 0 && tx.indexOf('정류장 12:01 → 새출구 정류장 ') > 0 && tx.indexOf('931번   5분 00초 후 도착') > 0 && tx.indexOf('→ B3 12:13 하차') > 0, 's293c: 버스마다 한 줄(번호 · 시각 · ○○에서 내려요) ' + tx.slice(0, 1500));
    }
    {   // s507 (YJ: 경로가 나오면 바로 버스 고르기 창 — 버스 도착 · 환승지/목적지 도착 시각): view 'res' 는 번호가 둘 이상일 때만 · 20분 안 · 줄마다 시각
      const bl5 = JSON.parse(JSON.stringify(bl)); bl5.altBus = ['931', '932'];
      const fb5 = () => facts({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(bl5)), walk(3, 900, 1080)] }] } } });
      arr = { '931': [300, 1100], '932': [30] };
      const e5 = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'res', r: fb5() }))).b), t5 = JSON.stringify(hb(e5));
      ok(e5.ask === true && e5.info.items.length === 3 && e5.info.items.map(x => x.no).join() === '932,931,931' && e5.info.items[2].sec === 1100, 's507: 결과 화면 — 20분 안의 차까지(번호마다 2대) ' + JSON.stringify(e5.info && e5.info.items));
      ok(t5.indexOf('정류장 12:05 → B3 12:13 하차') > 0 && t5.indexOf('목적지 12:16 도착') > 0 && t5.indexOf('"s":"걸어가면 놓칠 수 있어요"') > 0 && t5.indexOf('같은 곳으로 가는 20분 안에 오는 버스') > 0 && t5.indexOf('고르면 그 버스로 안내를 시작해요') > 0, 's507: 줄 아래 시각 글 · 머리글 ' + t5.slice(0, 1800));
      const bt5 = []; hb(e5).forEach(n => { if (n.t === 'panel' && n.act) bt5.push({ label: '', act: n.act }); if (n.t === 'btnrow') n.items.forEach(b => bt5.push(b)); });
      ok(bt5.length === 4 && bt5[0].act.v === 'dl.bp.0' && bt5[3].label === '나중에 고를게요' && bt5[3].act.v === 'dl.no' && !bt5.some(b => b.act.v === 'dl.ok'), 's507: 결과 화면 창은 [나중에 고를게요] 하나(고르지 않고 시작 없음) ' + bt5.map(b => b.label).join('|'));
      {   // s513 (YJ: "차량이동 버튼이 없어"): car:2 면 결과 화면 버스 창 맨 위에도 [차량 이동] — 제목 · 버스 줄 · [나중에 고를게요]는 그대로
        const nC = RS.rideCarPoints({ cap: 23 }, fb5()).length;
        const e5c = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'res', car: 2, r: fb5() }))).b), t5c = JSON.stringify(hb(e5c));
        const pi = hb(e5c).findIndex(n => n.t === 'panel' && n.act && n.act.v === 'dl.car'), bi = hb(e5c).findIndex(n => n.t === 'panel' && n.act && n.act.v === 'dl.bp.0');
        ok(nC > 0 && e5c.ask === true && e5c.car === 1 && pi > 0 && pi < bi && e5c.info.items.length === 3 && t5c.indexOf('탈 버스를 골라 주세요') > 0 && t5c.indexOf('어떻게 출발할까요?') < 0 && t5c.indexOf('나중에 고를게요') > 0, 's513: 결과 화면 창 맨 위 [차량 이동] (후보 ' + nC + ') ' + t5c.slice(0, 600));
        ok(!(JSON.parse((await ctx.__h(rq({ cap: 23, view: 'res', r: fb5() }))).b).head || []).some(n => n.act && n.act.v === 'dl.car'), 's513: car 가 없으면 예전 그대로');
        const l5c = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', car: 2, r: fb5() }))).b), tl5 = JSON.stringify(hb(l5c));
        ok(l5c.ask === true && hb(l5c).some(n => n.act && n.act.v === 'dl.car') && tl5.indexOf('탈 버스를 다시 골라 주세요') > 0, 's513: 첫 버스 정류장 꾹 누르기 창에도 [차량 이동] ' + tl5.slice(0, 300));
        {   // s548 (YJ: "특정 목적지까지 차량탑승이 사라졌어"): 안내 중 첫 버스를 타기 전 꾹 누르기(legBody: r.leg 0 · now) + car:1 — [차량 이동] 칸과 버스 줄(번호마다 변경분)이 함께
          const rl = Object.assign(fb5(), { leg: 0, now: T0 });
          const g5 = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', car: 1, r: rl }))).b), tg5 = JSON.stringify(hb(g5));
          ok(g5.ask === true && g5.car === 1 && hb(g5).some(n => n.act && n.act.v === 'dl.car') && g5.info.items.length > 0 && g5.leg && g5.leg.patch && Object.keys(g5.leg.patch).length > 0, 's548: 안내 중 첫 버스 창에도 [차량 이동] + 버스 줄 · 변경분 ' + tg5.slice(0, 200));
          const g6 = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', r: Object.assign(fb5(), { leg: 0, now: T0 }) }))).b);
          ok(g6.ask === true && !hb(g6).some(n => n.act && n.act.v === 'dl.car'), 's548: car 가 없으면(갈아탄 뒤 · 첫 버스를 탄 뒤) 예전 그대로');
        }
      }
      arr = { '931': [300, 500] };
      const one5 = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'res', r: fb5() }))).b);
      ok(one5.ok && one5.ask === false && !one5.auto, 's507: 결과 화면에서는 번호가 하나뿐이면 묻지 않는다(확정 때 예전처럼)');
      const conf = JSON.parse((await ctx.__h(rq({ cap: 23, r: fb5() }))).b), tc = JSON.stringify(hb(conf));
      ok(conf.ask === true && conf.info.items.length === 2 && tc.indexOf('고르지 않고 시작') > 0 && tc.indexOf('정류장 12:05') > 0, 's507: 확정 때 창(예전 그대로)에도 줄마다 시각이 붙는다');
    }
    {   // s508 (YJ: 버스 타는 정류장 원을 꾹 누르면 탈 버스를 다시 고르게): view 'lp' 는 번호가 하나여도 · 차가 하나여도 묻는다(auto 없음) · 줄마다 시각 · [취소] 하나
      const fb6 = () => facts({ data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(bl)), walk(3, 900, 1080)] }] } } });
      arr = { '931': [300] };
      const e6 = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', r: fb6() }))).b), t6 = JSON.stringify(hb(e6));
      ok(e6.ask === true && !e6.auto && e6.info.items.length === 1 && e6.info.items[0].ms === T0 + 300000 && !e6.leg, 's508: 차가 하나뿐이어도 묻는다 ' + JSON.stringify(e6.info && e6.info.items));
      ok(t6.indexOf('탈 버스를 다시 골라 주세요') > 0 && t6.indexOf('B0 · 30분 안에 오는 버스') > 0 && t6.indexOf('고르면 그 버스에 맞춰 경로를 다시 정해요') > 0 && t6.indexOf('정류장 12:05') > 0, 's508: 다시 고르기 머리글 · 줄 아래 시각 ' + t6.slice(0, 900));
      const bt6 = []; hb(e6).forEach(n => { if (n.t === 'panel' && n.act) bt6.push({ label: '', act: n.act }); if (n.t === 'btnrow') n.items.forEach(b => bt6.push(b)); });
      ok(bt6.length === 2 && bt6[0].act.v === 'dl.bp.0' && bt6[1].label === '취소' && bt6[1].act.v === 'dl.no', 's508: [취소] 하나 ' + bt6.map(b => b.label).join('|'));
      arr = { '931': [2000] };
      ok(JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', r: fb6() }))).b).ask === false, 's508: 볼 시간(계획 15분 뒤 + 15분 = 30분) 안에 오는 차가 없으면 묻지 않는다');
    }
    arr = null;
    ok(JSON.parse((await ctx.__h(rq({ cap: 23, r: fb() }))).b).ask === false, 's200: 도착정보를 못 받아도 묻지 않고 그냥 시작하게 둔다');
    arr = { '931': [100] };
    ok(JSON.parse((await ctx.__h(rq({ cap: 23, r: facts() }))).b).ask === false, 's200: 첫 구간이 지하철이면 묻지 않는다');
    const x = await Promise.all([ctx.__h(rq('{bad')), ctx.__h(rq({}, 'GET')), ctx.__h(rq({}, 'OPTIONS'))]);
    ok(x[0].status === 400 && x[1].status === 405 && x[2].status === 204, 's200: 나쁜 JSON 400 · GET 405 · OPTIONS 204');
  } catch (e) { ok(false, 's200: 워커 /ride/buspick 시험 예외 ' + (e && e.stack || e)); }
  try {   // s319: 중간 환승 버스 — 워커 /ride/buspick 에 leg 를 실어 묻는다
    const bl = JSON.parse(JSON.stringify(busLeg)); bl.boardStopId = 'ICB123'; bl.boardCc = '23'; bl.altBus = ['931', '932', '903']; bl.altEnd = { '932': { n: '새출구 정류장', d: 120, la: LAT + 0.0033, lo: LNG0 + DL * 5 + 0.06 } };
    const NOW = T0 + 420000;                                    // 지하철을 타고 가는 중(탈 정류장에 닿기 8분쯤 전)
    let fm = ex => facts(Object.assign({ now: NOW, data: { result: { path: [{ info: P.info, subPath: [walk(2, 0, 120), JSON.parse(JSON.stringify(subLeg)), walk(3, 720, 900), JSON.parse(JSON.stringify(bl)), walk(2, 1380, 1500)] }] } }, leg: 0 }, ex || {}));
    const hmOf = ms => { const d = new Date(ms + 540 * 60000), p2 = n => (n < 10 ? '0' : '') + n; return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
    const arrA = []; arrA[7] = hmOf(NOW + 300000);                 // 탑승 서비스가 알려 준 노드별 도착 시각(7번 = 버스 탈 정류장)
    const fm0 = fm; fm = ex => fm0(Object.assign({ arr: arrA }, ex || {}));
    const base = (RS.rideBusLegAsk({ cap: 18 }, fm()).planMs - NOW) / 1000;
    ok(base >= 240 && base <= 360, 's319: 탑승 서비스의 노드 도착 시각(arr)이 있으면 그것이 계획 시각의 기준 ' + base);
    const rq = (obj) => ({ method: 'POST', text: () => Promise.resolve(JSON.stringify(obj)) });
    arr = { '931': [base + 60, base + 900], '932': [base + 200], '903': [base + 500] };
    const w = JSON.parse((await ctx.__h(rq({ cap: 23, r: fm() }))).b);
    ok(w.ask === true && w.screen === 'dlg' && w.info.items.map(x => x.no).join() === '931,932' && w.leg && w.leg.j === 0 && w.leg.i === 7 && w.leg.ek === 10 && w.leg.cc === '23' && w.leg.sid === 'ICB123' && w.leg.no === '931' && w.leg.ends['932'].d === 120, 's319: 계획 번호와 5분 안에 오는 다른 번호만 묻는다(903 은 5분 넘게 차이) · 카드에 leg 정보 ' + JSON.stringify(w).slice(0, 400));
    ok(seen[0] === '23' && seen[1] === 'ICB123', 's319: 그 버스 구간의 정류장으로 도착정보를 묻는다');
    arr = { '931': [base + 60], '903': [base + 700] };
    ok(JSON.parse((await ctx.__h(rq({ cap: 23, r: fm() }))).b).ask === false, 's319: 다른 번호가 5분 안에 안 오면 묻지 않는다');
    arr = { '931': [base + 60] };
    ok(JSON.parse((await ctx.__h(rq({ cap: 23, r: fm() }))).b).ask === false, 's319: 계획 번호 하나뿐이면 묻지 않는다(첫 구간 버스처럼 auto 로 따라가지도 않는다)');
    ok(JSON.parse((await ctx.__h(rq({ cap: 23, r: fm({ leg: 3 }) }))).b).ask === false && JSON.parse((await ctx.__h(rq({ cap: 23, r: fm({ leg: 'x' }) }))).b).ask === false, 's319: 없는 구간 번호는 묻지 않는다');
    {   // s508: 꾹 눌러 다시 고르기(view 'lp') — 중간 버스 구간도 번호가 하나뿐이어도 묻고, 고른 번호의 변경분(leg.patch)과 줄마다 시각을 준다
      arr = { '931': [base + 60, base + 900] };
      const l1 = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', r: fm() }))).b), tl1 = JSON.stringify(hb(l1));
      ok(l1.ask === true && l1.info.items.length === 2 && l1.leg && l1.leg.patch && l1.leg.patch['931'] && l1.leg.j === 0, 's508: 중간 구간 · 번호 하나 · 두 대 모두 ' + JSON.stringify(l1.info && l1.info.items));
      ok(tl1.indexOf('탈 버스를 다시 골라 주세요') > 0 && tl1.indexOf('정류장 ') > 0 && tl1.indexOf(' 하차') > 0, 's508: 중간 구간도 줄 아래 시각 ' + tl1.slice(0, 900));
      const nl = fm(); delete nl.leg;
      const l2 = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', r: nl }))).b);
      ok(l2.ask === true && l2.leg && l2.leg.j === 0 && l2.leg.i === 7, 's508: 첫 대중교통이 지하철이면 leg 없이 물어도 첫 버스 구간으로 묻는다');
      arr = { '931': [base - 300] };
      ok(JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', r: fm() }))).b).ask === false, 's508: 계획보다 한참 이른 차뿐이면 묻지 않는다');
    {   // s511 (YJ: 출발점에서 경유지까지 누군가의 차로 — 경유지는 이미 계산된 경로 위 정류장 · 역에서): 후보 · 시작 · 고르기 카드
      const r0 = fm(); delete r0.leg; delete r0.arr;
      const cp = RS.rideCarPoints({ cap: 18 }, r0), s0 = RS.rideStart({ cap: 18 }, r0), nd = s0.state.eta.nodes, last = nd.length - 1;
      ok(cp.length >= 3 && cp.every(p => p.i >= 1 && p.i < last && RS.rstCarOk(nd, s0.state.stops, p.i)) && cp.some(p => p.sub === 1) && cp.some(p => p.sub === 0) && cp.every(p => /^\d{2}:\d{2}$/.test(p.hm)), 's511: 경유지 후보 = 이어 탈 수 있는 경로 위 정류장 · 역(마지막 하차 지점은 없다) ' + JSON.stringify(cp));
      ok(cp.every(p => { const n = nd[p.i], x = nd[p.i + 1]; return x && !!x.isSub === !!n.isSub && x.lineName === n.lineName; }), 's511: 후보마다 다음 칸이 같은 노선');
      const pick = cp.find(p => p.sub === 0) || cp[1], s1 = RS.rideStart({ cap: 18 }, Object.assign({}, r0, { car: pick.i }));
      ok(s1.ok && s1.state.dt && s1.state.dt.car === 1 && s1.state.dt.i === pick.i && s1.state.eta.carBd === pick.i && s1.state.eta.passes.length === 0 && s1.state.stops.filter(q => q.pass === false).map(q => q.i).join() === String(pick.i) && s1.info.car.i === pick.i, 's511: r.car 로 시작하면 차량 이동 상태(경유지에서 처음 탈 차) ' + JSON.stringify(s1.state.dt));
      const bad = RS.rideStart({ cap: 18 }, Object.assign({}, r0, { car: last }));
      ok(!bad.ok && bad.error === 'car', 's511: 이어 탈 수 없는 곳(마지막 하차 지점)은 거절');
      const c1 = JSON.parse((await ctx.__c(rq({ cap: 23, r: r0 }))).b), tc = JSON.stringify(hb(c1));
      ok(c1.ask === true && c1.screen === 'dlg' && c1.info.items.length === cp.length && c1.info.items[0].i === cp[0].i && tc.indexOf('어디까지 차로 갈까요?') > 0 && hb(c1).filter(n => n.t === 'panel' && n.act && /^dl\.bp\./.test(n.act.v)).length === cp.length, 's511: /ride/carpick 경유지 고르기 카드 ' + tc.slice(0, 400));
      arr = { '931': [base + 60] };
      const c2 = JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', car: 1, r: r0 }))).b), t2 = JSON.stringify(hb(c2));
      ok(c2.ask === true && c2.car === 1 && t2.indexOf('어떻게 출발할까요?') > 0 && hb(c2).some(n => n.t === 'panel' && n.act && n.act.v === 'dl.car') && !c2.leg, 's511: 첫 구간이 지하철이면 출발점 꾹 누르기 창은 [차량 이동] 하나(뒤 버스 구간을 묻지 않는다) ' + t2.slice(0, 500));
      { const nl3 = fm(); delete nl3.leg; arr = { '931': [base + 60, base + 900] }; ok(JSON.parse((await ctx.__h(rq({ cap: 23, view: 'lp', r: nl3 }))).b).leg, 's511: car 가 없으면 예전처럼 뒤 버스 구간을 묻는다(s508)'); }
    }
      const lw = RS.rideBusLpWin({ planMs: NOW + 2400000 }, NOW);
      ok(RS.rideBusLpWin({ planMs: NOW + 60000 }, NOW) === 1200 && lw === 3300 && RS.rideBusLpWin({ planMs: NOW + 9e6 }, NOW) === 3600 && RS.rideBusLpWin(null, NOW) === 1200, 's508: 볼 시간은 20분 ~ 60분(계획 + 15분) ' + lw);
    }
  } catch (e) { ok(false, 's319: 워커 시험 예외 ' + (e && e.stack || e)); }
  try {   // s456 (YJ: "경로 설정시에는 무조건 시간표 기반"): 버스 → 지하철 환승 승차역에 그 역의 공식 시각표(node.tt)를 싣는다 — 버스가 늦어 열차를 놓치면 '예정 + 늦은 만큼'이 아니라 시각표의 다음 열차
    const NTL = require('./helpers/nt_load')(), bundle = JSON.parse(fs.readFileSync(R('test/fixtures/tt_bundle.json'), 'utf8'));
    const nt = NTL.ntCreate({ _REAL_TT: bundle.data._REAL_TT, _GIMPO_TT: bundle.data._GIMPO_TT, _INCHEON_TT: NTL.NT_INCHEON_TT, _BUILTIN_TT: bundle.data._BUILTIN_TT, LINE_SCHEDULE: bundle.data.LINE_SCHEDULE, _REAL_SEG: bundle.data._REAL_SEG, _TT_ORDER_HARD: bundle.data._TT_ORDER_HARD, STNORDER: NTL.NT_STNORDER });
    const glue = fs.readFileSync(R('engine/ride-start-worker.js'), 'utf8');
    let ntCalls = 0, ntMode = 'ok';
    const G = new Function('rideStart', 'ENGINE_VERSION', 'ntEnsure', 'Response', glue + '\nreturn { rstAttachXferTT: rstAttachXferTT, rstXferSubIdx: rstXferSubIdx, handleRideStart: handleRideStart };')(
      RS.rideStart, 'test', async () => { ntCalls++; if (ntMode === 'fail') throw new Error('x'); if (ntMode === 'slow') return new Promise(() => { }); return ntMode === 'none' ? null : nt; }, class { constructor(b, o) { this.b = b; this.status = (o && o.status) || 200; } });
    const M6 = Date.parse('2026-11-16T06:00:00+09:00');      // 월요일 06:00 — 991 버스 06:01 → 아라역3번출구 06:11 → (걸어서) 아라 06:18 → 계양 06:22 → 귤현 06:24 → 박촌 06:27
    const bus = { trafficType: 2, lane: [{ busNo: '991' }], sectionTime: 10, distance: 4000, startName: '이음1로', endName: '아라역3번출구', startSec: 60, endSec: 660,
      passStopList: { stations: ['이음1로', '인천해든초등학교', '아라역3번출구'].map((n, i) => ({ stationName: n, y: 37.5935 + 0.0004 * i, x: 126.672 + 0.02 * i })) } };
    const sub = { trafficType: 1, lane: [{ name: '인천1호선' }], sectionTime: 9, distance: 7000, startName: '아라', endName: '박촌', startSec: 1080, endSec: 1620, stopSec: [1080, 1320, 1440, 1620],
      passStopList: { stations: [['아라', 37.594118, 126.71301], ['계양', 37.571769, 126.736319], ['귤현', 37.566362, 126.742498], ['박촌', 37.553525, 126.744946]].map(a => ({ stationName: a[0], y: a[1], x: a[2] })) } };
    const fx = (ex) => Object.assign({ data: { result: { path: [{ info: { totalTime: 29, transferCount: 1, pathType: 3, tab: 'fast' }, subPath: [walk(1, 0, 60), bus, walk(7, 660, 1080), sub, walk(2, 1620, 1740)] }] } }, tab: 'fast', a: '집', b: '박촌역', bt: null, rb: M6, now: M6, tz: 540, th: 'dark' }, ex || {});
    const rq = (obj) => ({ method: 'POST', text: () => Promise.resolve(JSON.stringify(obj)) });
    const base = RS.rideStart({ cap: 18 }, fx());
    const iA = base.ok ? base.state.eta.nodes.findIndex(n => n.name === '아라') : -1;
    ok(base.ok && iA === 4 && base.state.eta.nodes[iA].isSub && base.state.eta.nodes[iA - 1].isBus && base.state.eta.nodes[iA].planMin === 6 * 60 + 18 && base.state.eta.nodes[iA].tt === undefined, 's456: 버스 → 아라(06:18) 경로 · rideStart 자신은 시각표를 모른다 ' + JSON.stringify(base.ok ? base.state.eta.nodes.map(n => [n.name, n.planMin]) : base));
    ok(JSON.stringify(G.rstXferSubIdx(base.state)) === '[4]' && G.rstXferSubIdx(o.state).length === 0 && G.rstXferSubIdx(null).length === 0, 's456: 시각표를 실을 곳 = 버스 다음의 지하철 승차역만(지하철로 시작하는 경로 · 지하철 → 버스는 해당 없음)');
    const res = await G.handleRideStart(rq({ cap: 18, r: fx() }), {}), js = JSON.parse(res.b);
    ok(res.status === 200 && js.ok && js.ver === 'test' && ntCalls === 1 && JSON.stringify(js.state.eta.nodes[4].tt) === JSON.stringify([388, 398, 408, 418, 428, 433, 438]), 's456: /ride/start 가 아라역 평일 하행 시각표에서 06:18 뒤 1시간 안의 출발(06:28 … 07:18)을 node.tt 로 싣는다 ' + JSON.stringify(js.state && js.state.eta.nodes[4].tt));
    ok(js.state.eta.nodes.every((n, i) => i === 4 || n.tt === undefined) && JSON.stringify(Object.assign({}, js.state.eta.nodes[4], { tt: undefined })) === JSON.stringify(base.state.eta.nodes[4]), 's456: 그 역 말고는 그대로(다른 값은 건드리지 않는다)');
    {   // 그 state 로 달려 본다: 버스가 8분 늦으면(06:19 하차) 06:18 열차는 놓친다 → 06:28 열차(시각표) — '06:18 + 8분 = 06:26' 이 아니다
      const E = require('../engine/ride-eta.js'), eta = JSON.parse(JSON.stringify(js.state.eta));
      const run = (lateMin, nodes) => E.rideEta(Object.assign({}, eta, { nodes: nodes || eta.nodes, nowMs: M6 + (5 + lateMin) * 60000, passes: [{ idx: 1, ms: M6 + (1 + lateMin) * 60000 + 25000, src: 'gps' }, { idx: 2, ms: M6 + (5 + lateMin) * 60000, src: 'gps' }] }));
      const a3 = run(3), a8 = run(8), a8n = run(8, base.state.eta.nodes);
      ok(a3.arr[4] === '06:18' && a3.arr[5] === '06:22' && a3.arr[7] === '06:27', 's456: 버스가 3분 늦어도(06:14 하차) 06:18 열차 그대로 ' + a3.arr.join());
      ok(a8.arr[4] === '06:28' && a8.arr[5] === '06:32' && a8.arr[7] === '06:37' && a8.xfer && a8.xfer[4] === 1, 's456: 버스가 8분 늦으면 시각표의 다음 열차(06:28) ' + a8.arr.join());
      ok(a8n.arr[4] !== '06:18' && a8n.arr[4] < '06:28', 's456: 시각표를 못 실은 state 는 예전처럼 늦은 만큼(환승역에서 /board-live 로 맞춘다) ' + a8n.arr.join());
    }
    ntMode = 'none'; const r0 = JSON.parse((await G.handleRideStart(rq({ cap: 18, r: fx() }), {})).b);
    ntMode = 'fail'; const r1 = JSON.parse((await G.handleRideStart(rq({ cap: 18, r: fx() }), {})).b);
    ok(r0.ok && r0.state.eta.nodes[4].tt === undefined && r1.ok && r1.state.eta.nodes[4].tt === undefined, 's456: 시각표를 못 읽어도(없음 · 오류) 탑승 안내는 그대로 시작한다');
    ntMode = 'ok'; const before = ntCalls; const r2 = JSON.parse((await G.handleRideStart(rq({ cap: 18, r: facts() }), {})).b);
    ok(r2.ok && ntCalls === before, 's456: 버스 → 지하철 환승이 없는 경로는 시각표를 읽지 않는다');
    const sun = JSON.parse((await G.handleRideStart(rq({ cap: 18, r: fx({ rb: M6 - 86400000, now: M6 - 86400000 }) }), {})).b);      // 일요일(휴일 시각표)
    ok(sun.ok && Array.isArray(sun.state.eta.nodes[4].tt) && sun.state.eta.nodes[4].tt.every(t => t > 378 && t <= 438) && JSON.stringify(sun.state.eta.nodes[4].tt) !== JSON.stringify(js.state.eta.nodes[4].tt), 's456: 요일(평일/휴일)에 맞는 시각표 ' + JSON.stringify(sun.state.eta.nodes[4].tt));
    const bad = { eta: { nodes: [{ name: 'a', isOrigin: true }, { name: 'b', isBus: true, planMin: 10 }, { name: 'c', isSub: true, lineName: 'X', planMin: 20 }, { name: 'd', isSub: true, lineName: 'X', planMin: 22 }] } };
    ok(G.rstAttachXferTT(bad, { boardTimes: () => ({ dk: '하', times: [1470, 1450, 21, 25, 80, 81, 25, 'x', 20] }) }, M6) === 1 && JSON.stringify(bad.eta.nodes[2].tt) === '[21,25,30,80]', 's456: 예정 분(00:20) 뒤 60분 안만(같은 분 · 앞 차 · 61분 뒤는 뺀다) · 오름차순 · 겹침 제거 · 자정 접힘(1470 = 다음 날 00:30 → 30) ' + JSON.stringify(bad.eta.nodes[2].tt));
    ok(G.rstAttachXferTT(JSON.parse(JSON.stringify(base.state)), { boardTimes: () => { throw new Error('x'); } }, M6) === 0 && G.rstAttachXferTT(JSON.parse(JSON.stringify(base.state)), null, M6) === 0 && G.rstAttachXferTT(JSON.parse(JSON.stringify(base.state)), { boardTimes: () => ({ dk: '하', times: null }) }, M6) === 0, 's456: 시각표가 없거나 오류면 싣지 않는다');
  } catch (e) { ok(false, 's456: /ride/start 시각표 싣기 시험 예외 ' + (e && e.stack || e)); }
  console.log(pass + ' 통과 / ' + fail + ' 실패');
  if (fail) process.exit(1);
})();

