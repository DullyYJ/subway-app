// s549 (1071 점검): ① 알림 기능을 켰으면 첫 [경로 확정] 전이어도 알림 권한 ② 화면 설명 — 탭이 바뀌면 닫기 · 입력 중엔 안 띄움 · 뒤로가기로 닫기
const fs = require('fs'), path = require('path');
const a = fs.readFileSync(path.join(__dirname, '..', 'native', 'shell', 'ShellActivity.java'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
ok(/if \(!"1"\.equals\(store\.get\(ShellCore\.K_SETUPGO, "0"\)\)\) \{ notifAskIfWanted\(\); return; \}/.test(a), '경로 확정 전: 알림 기능이 켜졌으면 알림 권한만 묻는다');
ok(/return CmCore\.on\(store\) \|\| !WlCore\.items\(store\)\.isEmpty\(\) \|\| \(kids != null && kids\.linked\(\)\);/.test(a), '알림 기능: 출퇴근 브리핑 · 남은 시간 알림 · 가족 연결');
ok(/Build\.VERSION\.SDK_INT < 33 \|\| checkSelfPermission\(android\.Manifest\.permission\.POST_NOTIFICATIONS\) == PackageManager\.PERMISSION_GRANTED \|\| "1"\.equals\(store\.get\(ShellCore\.K_NOTIFASK, "0"\)\)/.test(a), '안드로이드 13+ · 권한 없음 · 한 번만');
ok(/sheetName = ""; setupSoon\(\); \}/.test(a), '설정 창을 닫으면 다시 살핀다');
ok(/private void showTab\(String tab\) \{\n\s*if \(guideOn != null\) guideOn\.close\(\);/.test(a), '탭이 바뀌면 설명을 닫는다');
ok(/if \(!resumed \|\| kbEdit \|\|/.test(a), '입력 중엔 띄우지 않는다');
ok(/private boolean handleBack\(\) \{\n\s*if \(guideOn != null\) \{ guideOn\.close\(\); return true; \}/.test(a), '뒤로가기로 닫는다');
console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
