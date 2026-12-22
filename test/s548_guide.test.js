// s548 (YJ 2026-12-22): ① 권한 창은 그 기능을 쓸 때 ② 각 탭 화면에 처음 들어갈 때 실제 화면 위에 지시선(돼지꼬리) 설명 · 길동무 친구들 던지기 손짓
const fs = require('fs'), path = require('path');
const R = p => path.join(__dirname, '..', p);
const a = fs.readFileSync(R('native/shell/ShellActivity.java'), 'utf8'), sv = fs.readFileSync(R('native/shell/ScreenView.java'), 'utf8'), gv = fs.readFileSync(R('native/shell/GuideView.java'), 'utf8'), sc = fs.readFileSync(R('native/shell/ShellCore.java'), 'utf8');
const T = require('../engine/tabs.js'), S = require('../engine/settings.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
// ① 권한
ok(/private void setupNext\(\) \{\n[^\n]*\n\s*if \(!"1"\.equals\(store\.get\(ShellCore\.K_SETUPGO, "0"\)\)\) \{ notifAskIfWanted\(\); return; \}/.test(a), '앱을 열자마자 설치 승인 차례를 돌리지 않는다(첫 경로 확정 전 · s549: 알림 기능을 켰을 때의 알림 권한만)');
ok(/RideService\.save\(ShellActivity\.this, ride\);\n\s*if \(!"1"\.equals\(store\.get\(ShellCore\.K_SETUPGO, "0"\)\)\) \{ store\.put\(ShellCore\.K_SETUPGO, "1"\); setupSoon\(\); \}/.test(a), '첫 탑승 안내가 시작되면 배터리 · 다른 앱 위 안내를 차례로');
ok(/case HomeCore\.R_NEED_BOTH:\n\s*if \(home\.text\[HomeCore\.START\]\.trim\(\)\.length\(\) == 0 && home\.text\[HomeCore\.DEST\]\.trim\(\)\.length\(\) > 0\) \{ goAfterGps = true;[^\n]*startGps\(\); break; \}/.test(a), '출발지가 비었으면 [경로 탐색] 때 내 위치(권한은 이때)');
ok(/if \(goAfterGps\) \{ goAfterGps = false; if \(!home\.riding\(\)[^\n]*goRoute\(\); \}/.test(a), '내 위치를 찾으면 바로 경로 탐색');
ok(/if \(ok\) \{ startGps\(\); launchLocate\(\); \} else \{ goAfterGps = false;/.test(a) && /fail\(boolean noperm\) \{ goAfterGps = false;/.test(a), '거부 · 실패면 기다림을 푼다');
ok(/requestPermissions\(new String\[\] \{ android\.Manifest\.permission\.POST_NOTIFICATIONS \}, REQ_RIDE \+ 1\)/.test(a), '알림 권한은 [경로 확정] 때 그대로 묻는다');
// ② 화면 설명 — 엔진
const H = T.tabsScreen({ cap: 6 }, { tab: 'home' });
ok(H.ok && H.guide && H.guide.id === 'home' && H.guide.items.length === 3 && H.guide.items.some(x => x.hand && x.s.k === 'scene') && H.guide.items.some(x => x.s && x.s.v === 'rt.go') && H.guide.items.some(x => x.s && x.s.v === 'rt.gps'), '홈 설명: 출발 · 도착 · 친구들(손짓)');
ok(T.TABS_LIST.every(t => { const o = T.tabsScreen({ cap: 6 }, { tab: t.id }); return o.guide && o.guide.items.length >= 1 && o.guide.items.length <= 4 && o.guide.items.every(x => typeof x.t === 'string' && x.t.length > 0 && x.t.length <= 26); }), '탭마다 1~4줄 · 한 줄 글(26자 이하)');
ok(T.TABS_LIST.every(t => !/[\u{1F300}-\u{1FAFF}]/u.test(JSON.stringify(T.tabsScreen({ cap: 6 }, { tab: t.id }).guide))), '설명 글에 그림 문자 없음');
const al = T.tabsScreens({ cap: 6 }, { tab: 'home' }, 'tabs');
ok(Object.keys(al.alts).length === 5 && Object.keys(al.alts).every(k => al.alts[k].guide && al.alts[k].guide.id === k), '미리 받는 다른 탭 화면에도 그 탭 설명');
ok(H.rev === T.tabsScreen({ cap: 6 }, { tab: 'home' }).rev, '탭 막대 rev 는 그대로(설명은 rev 밖)');
ok(JSON.stringify(S.settingsScreen({ cap: 9 }, { gd: 1 })).indexOf('"v":"gd.reset"') > 0 && JSON.stringify(S.settingsScreen({ cap: 9 }, {})).indexOf('gd.reset') < 0, '설정 [사용 설명 다시 보기]는 설명을 그리는 앱(gd:1)에만');
// ② 화면 설명 — 앱
ok(/public RectF guideFind\(String v, String p, String a, String k\)/.test(sv) && /"scene"\.equals\(k\) && it\.kind == ScreenCore\.K_SCENE/.test(sv), '실제 칸 자리를 찾는다(행동 값 · 앞부분 · 종류 · 장면)');
ok(/if \(c != null\) guideTake\(tab, c\);/.test(a) && /tabsAt\.put\(ck, System\.currentTimeMillis\(\)\); guideTake\(tab, txt\);/.test(a), '탭 막대 답에서 설명을 받아 둔다');
ok(/guideMaybe\(tab\);/.test(a) && /"1"\.equals\(store\.get\(ShellCore\.K_GUIDE \+ tab, "0"\)\)/.test(a) && /store\.put\(ShellCore\.K_GUIDE \+ tb, "1"\)/.test(a), '탭마다 한 번 — 닫으면 기억');
ok(/if \(kids != null && kids\.mode\(\)\) return true;/.test(a) && /\(sheet != null && sheet\.isShowing\(\)\) \|\| \(dlgD != null && dlgD\.isShowing\(\)\)\) return false;/.test(a), '패밀리 모드 · 창이 떠 있을 땐 띄우지 않는다');
ok(/"gd\.reset"\.equals\(a\.v\)\) \{ guideReset\(\); return; \}/.test(a) && /for \(String t : ShellCore\.TABS\) store\.put\(ShellCore\.K_GUIDE \+ t, "0"\);/.test(a) && /b\.append\(",\\"gd\\":1"\);/.test(sc), '사용 설명 다시 보기');
ok(/Path\.FillType\.EVEN_ODD/.test(gv) && /private void pigtail\(/.test(gv) && /addArc\(/.test(gv) && /private void hand\(/.test(gv) && /new float\[\] \{ 40f, 28f, 18f \}/.test(gv) && /화면을 누르면 닫혀요/.test(gv), 'GuideView: 어둡게 + 칸 뚫기 · 돼지꼬리 지시선 · 던지기 손짓 · 닫기 안내');
console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
