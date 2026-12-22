// s548 (YJ 2026-12-22: "특정 목적지까지 차량탑승이 사라졌어"): 안내 중이어도 첫 버스를 타기 전이면 버스 다시 고르기 창 맨 위에 [차량 이동(경유지 선택)].
//   경유지를 고를 때까지 안내는 그대로(취소하면 그대로) · 고르면 안내만 내려놓고(경로 · 도착지 유지) 그 경유지까지 차로 가는 경로로 다시 확정. 기존 확정 전 동작은 그대로.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'native', 'shell', 'ShellActivity.java'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
ok(src.includes('final String body0 = carRideOk(riding, j) ? topAdd(body00, "\\"car\\":1") : body00;') && src.includes('final String body = (!riding && j == 0) ? topAdd(body0, "\\"car\\":2") : body0;'), '확정 전 첫 버스는 car:2 그대로 · 안내 중 첫 버스 타기 전은 car:1');
ok(/static boolean carRideOk\(boolean riding, int j\) \{ return riding && j == 0 && RideService\.running && RideService\.liveBoardJ == 0 && RideService\.liveBoardI == 1; \}/.test(src), '첫 버스 승차 대기(첫 정류장)일 때만');
ok(src.includes('if (ix == DLG_CAR && !riding && rid == home.routeId && home.hasRoute() && !home.riding()) { carPick(key, rid); return; }'), '확정 전 [차량 이동] 동작 그대로');
ok(src.includes('if (ix == DLG_CAR && riding && rid == home.routeId && home.hasRoute() && home.riding()) { carPick(key, rid, true); return; }'), '안내 중 [차량 이동] → 경유지 창');
ok(src.includes('private void carPick(final String key, final int rid) { carPick(key, rid, false); }'), '예전 호출은 그대로(fromRide=false)');
ok(src.includes('if (fromRide) rideDropKeepRoute();'), '경유지를 고른 뒤에만 안내를 내려놓는다');
const m = src.match(/private void rideDropKeepRoute\(\) \{([\s\S]*?)\n    \}/);
ok(m && m[1].includes('RideService.stop(this)') && m[1].includes('home.setRide("", "")') && !m[1].includes('endJourney'), '경로 · 도착지는 지우지 않는다(여정 종료와 다름)');
ok(src.includes('if (!carCard && (ms.isEmpty() || (riding && patches.isEmpty())))'), '버스가 없어도 [차량 이동] 창은 띄운다');
console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
