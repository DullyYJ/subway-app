// s545 (YJ 2026-12-21 "1,2,3 진행해서 반영해줘") — 주간 시장조사 대응
//   ① 출퇴근 원탭: 홈 카드 [출근길 바로 찾기](엔진 줄 + 앱 R_COMMUTE) · 앱 아이콘 길게 누르기 바로가기 — 위젯 [출근하기]와 같은 길(startCommuteRoute)
//   ② 메모리(Play 2027-02-15 메모리 · 비트맵 P90): 뒤로 간 지 20초 · 시스템 요청 때 장면 스프라이트 · 그림 캐시를 돌려준다 · 메모리가 작은 폰은 시트를 절반으로
//   ③ 위치 정책(Play 2027-01-27 지오펜싱 제외)은 prep_native.test.js
// 실행: node test/s545_commute_mem.test.js   (javac · java 필요)
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e.message || e).split('\n').slice(0, 6).join('\n        ')); } };
const ENV = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', LC_ALL: 'C.UTF-8', LANG: 'C.UTF-8' });
const N = n => path.join(ROOT, 'native', 'shell', n);
const R = n => fs.readFileSync(N(n), 'utf8');
(async () => {
  await t('JVM: CmCore.homeFacts · HomeCore 요청 f.cm · cm.morn/eve 눌림(S545JvmTest)', () => {
    const sn = fs.readFileSync(path.join(__dirname, 'shell_native.test.js'), 'utf8');
    const line = sn.split('\n').find(l => /spawnSync\('javac'/.test(l) && /N\('ShellCore\.java'\)/.test(l) && !/-cp', jar/.test(l));
    const core = (line.match(/N\('([A-Za-z]+\.java)'\)/g) || []).map(s => s.slice(3, -2));
    assert.ok(core.includes('HomeCore.java') && core.includes('CmCore.java'), '순수 코어 목록');
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 's545jvm-'));
    let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out].concat(core.map(N), [path.join(__dirname, 'java', 'S545JvmTest.java')]), { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stderr || '').slice(0, 1500));
    r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', out, 'com.dullyyj.subway.S545JvmTest'], { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stdout || '').split('\n').filter(l => /^FAIL/.test(l)).join(' / ').slice(0, 1500));
    assert.ok(/ALL OK/.test(r.stdout), r.stdout.slice(-400));
  });
  await t('앱: 홈 [출근길 바로 찾기] → startCommuteRoute · homeEnv 가 출퇴근 장소를 싣는다', () => {
    const a = R('ShellActivity.java');
    assert.ok(/case HomeCore\.R_COMMUTE: startCommuteRoute\(home\.cmKind\); break;/.test(a), 'R_COMMUTE');
    assert.ok(/private HomeCore\.Env homeEnv\(\) \{[\s\S]{0,500}home\.cmFacts = CmCore\.homeFacts\(store, c\.get\(Calendar\.HOUR_OF_DAY\)\);/.test(a), 'homeEnv → cmFacts');
    assert.ok(/if \("cm\.morn"\.equals\(v\) \|\| "cm\.eve"\.equals\(v\)\) \{\s*[^\n]*\n\s*if \(riding\(\)\) return R_LOCK;/.test(R('HomeCore.java')), '탑승 중엔 잠금(새 경로를 찾지 않는다)');
  });
  await t('앱: 아이콘 길게 누르기 바로가기 [출근하기]/[퇴근하기] — 위젯과 같은 인텐트(EXTRA_GO + LaunchKey) · 도착지 있는 쪽만 · 같으면 다시 안 만든다', () => {
    const a = R('ShellActivity.java');
    const f = a.slice(a.indexOf('private void cmShortcuts()'), a.indexOf('private android.content.pm.ShortcutInfo cmShortcut('));
    assert.ok(/if \(sig\.equals\(cmScSig\)\) return;/.test(f) && /sm\.removeAllDynamicShortcuts\(\); else sm\.setDynamicShortcuts\(l\);/.test(f), '같은 상태면 그대로 · 없으면 뗀다');
    assert.ok(/\(ef\.length\(\) > 0 \|\| et\.length\(\) > 0\) \? \(et\.length\(\) > 0 \? et : f\) : f/.test(f), '퇴근 도착지 규칙 = 엔진 cbPair');
    const g = a.slice(a.indexOf('private android.content.pm.ShortcutInfo cmShortcut('), a.indexOf('private android.content.pm.ShortcutInfo cmShortcut(') + 800);
    assert.ok(/LaunchKey\.tag\(this, new Intent\(this, ShellActivity\.class\)\)/.test(g) && /putExtra\(WidgetCore\.EXTRA_GO, kind\)/.test(g), '위젯과 같은 표지 + 이 기기 열쇠');
    assert.ok(/prefetchTabs\(\); cmShortcuts\(\); busResume\(\);/.test(a.slice(a.indexOf('protected void onResume()'), a.indexOf('protected void onResume()') + 2500)), '앱이 앞에 올 때마다 맞춘다');
  });
  await t('메모리: 뒤로 간 지 20초 · 시스템이 모자라 하면 바로 장면 스프라이트와 그림 캐시를 돌려준다 · 앞으로 오면 취소', () => {
    const a = R('ShellActivity.java'), sv = R('ScreenView.java');
    assert.ok(/MEM_BACK_MS = 20000L/.test(a) && /protected void onStop\(\) \{[^\n]*main\.removeCallbacks\(memBack\); main\.postDelayed\(memBack, MEM_BACK_MS\); \}/.test(a), 'onStop → 20초 뒤');
    assert.ok(/protected void onStart\(\) \{ super\.onStart\(\); main\.removeCallbacks\(memBack\);/.test(a), 'onStart → 취소');
    assert.ok(/public void onTrimMemory\(int level\) \{[\s\S]{0,200}level >= TRIM_MEMORY_BACKGROUND\) \{ main\.removeCallbacks\(memBack\); memBack\.run\(\); \}/.test(a), '뒤에서 모자라면 바로');
    assert.ok(/for \(ScreenView v : new ScreenView\[\] \{ hdr, head, body, tabs, sheetView \}\) if \(v != null\) try \{ v\.releaseScene\(\); \}/.test(a) && /ScreenView\.trimImages\(\)/.test(a), '모든 화면의 장면 · 그림 캐시');
    assert.ok(/public void releaseScene\(\) \{\s*ui\.removeCallbacks\(sceneRetryRun\); sceneRetries = 0;\s*if \(scene != null\) \{ scene\.destroy\(\); scene = null; sceneJson = ""; sceneFailed = false; trainPosCache = null; \}/.test(sv), '떼어질 때와 같은 정리(다시 그릴 때 새로 읽는다)');
    assert.ok(/static synchronized void evictMem\(\) \{ if \(mem != null\) mem\.evictAll\(\); \}/.test(sv), '그림 메모리 캐시만 비운다(파일 캐시는 그대로)');
  });
  await t('메모리: 메모리가 작은 폰만 장면 시트를 절반으로 읽고, 그리는 좌표는 원본 기준 그대로(AImg 배율)', () => {
    const d = R('SceneDriver.java'), cv = R('AndroidCv.java');
    assert.ok(/am\.isLowRamDevice\(\) \|\| am\.getMemoryClass\(\) <= 192\)\) return 2;/.test(d) && /ss = sampleFor\(ctx\);/.test(d) && /o\.inSampleSize = ss;/.test(d), '저사양만 절반');
    assert.ok(/new AndroidCv\.AImg\(e\.getValue\(\), 1f \/ ss\)/.test(d) && /intro = new AndroidCv\.AImg\(introBmp, 1f \/ ss\);/.test(d), '배율을 함께 넘긴다');
    assert.ok(/public int w\(\) \{ return k == 1f \? bmp\.getWidth\(\) : Math\.round\(bmp\.getWidth\(\) \/ k\); \}/.test(cv) && /sx \*= k; sy \*= k; sw \*= k; sh \*= k;/.test(cv), '원본 좌표 → 비트맵 좌표');
    assert.ok(/drawImage\(img, 0, 0, img\.w\(\), img\.h\(\), dx, dy, dw, dh\);/.test(cv), '통째 그리기도 원본 크기 기준');
  });
  await t('AImg 배율 계산(자바 없이 같은 식): 1024 시트를 절반으로 읽어도 칸(256) 자리가 같은 그림을 가리킨다', () => {
    const k = 0.5, bmpW = 512, w = Math.round(bmpW / k);
    assert.strictEqual(w, 1024);
    const idx = 13, sx = (idx % 4) * 256, sy = Math.floor(idx / 4) * 256;
    assert.deepStrictEqual([sx * k, sy * k, 256 * k], [128, 384, 128]);
  });
  console.log(`\n${pass} 통과 / ${fail} 실패`);
  process.exit(fail ? 1 : 0);
})();
