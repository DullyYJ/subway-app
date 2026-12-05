// s490 출퇴근 준비(브리핑 알림의 [출근 준비]/[퇴근 준비]) — 안드로이드 앱 검증
//   ① PrepCore(순수 자바: 거리 · 들어올 때/나갈 때 · 정확도 · 연속 2번 · 간격 · 만료 · 저장 · 대기 글 · cm_rad · 출발/도착 규칙)를 JVM 에서 돌린다(PrepJvmTest)
//   ② 서비스 · 알림 단추 · 수신기 · 탑승 시작 때 끄기 · 앱에서 권한 묻기 · 매니페스트가 명세대로 이어져 있다(소스 점검)
// 실행: node test/prep_native.test.js   (javac · java 필요)
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e.message || e).split('\n').slice(0, 6).join('\n        ')); } };
const ENV = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', LC_ALL: 'C.UTF-8', LANG: 'C.UTF-8' });
const N = n => path.join(ROOT, 'native', 'shell', n);
const R = n => fs.readFileSync(N(n), 'utf8');
(async () => {
  await t('PrepCore 를 JVM 에서 컴파일하고 자체 점검(PrepJvmTest)이 모두 통과', async () => {
    const sn = fs.readFileSync(path.join(__dirname, 'shell_native.test.js'), 'utf8');
    const line = sn.split('\n').find(l => /spawnSync\('javac'/.test(l) && /N\('ShellCore\.java'\)/.test(l) && !/-cp', jar/.test(l));
    assert.ok(line, 'shell_native 의 순수 코어 컴파일 목록');
    const core = (line.match(/N\('([A-Za-z]+\.java)'\)/g) || []).map(s => s.slice(3, -2));
    assert.ok(core.includes('PrepCore.java'), '순수 코어 목록(ShellJvmTest)에 PrepCore 가 있다');
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'prepjvm-'));
    let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out].concat(core.map(N), [path.join(__dirname, 'java', 'PrepJvmTest.java')]), { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stderr || '').slice(0, 1500));
    r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', out, 'com.dullyyj.subway.PrepJvmTest'], { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stdout || '').split('\n').filter(l => /^FAIL/.test(l)).join(' / ').slice(0, 1500));
    assert.ok(/ALL OK/.test(r.stdout) && (r.stdout.match(/^ok /gm) || []).length >= 60, '점검 수');
    const andLine = sn.split('\n').find(l => /-cp', jar/.test(l) && /N\('ShellActivity\.java'\)/.test(l));
    assert.ok(andLine && /N\('PrepCore\.java'\)/.test(andLine) && /N\('PrepService\.java'\)/.test(andLine), 'android.jar 컴파일 목록에 PrepCore · PrepService');
  });
  await t('PrepCore 는 안드로이드 · 시계 · 네트워크를 쓰지 않는다', () => {
    const s = R('PrepCore.java');
    assert.ok(!/import android\./.test(s) && !/System\.currentTimeMillis|new Date\(|NetPost|Thread/.test(s), '순수');
    assert.ok(/static final long MAX_MS = 90L \* 60000L;/.test(s) && /static final int HITS = 2;/.test(s) && /if \(acc > s\.rad \/ 2\.0\) return R_SKIP;/.test(s), '90분 · 연속 2번 · 정확도 반경 절반');
    assert.ok(/s\.mode = in \? MODE_EXIT : MODE_ENTER/.test(s), '첫 점이 안이면 나갈 때 · 밖이면 들어올 때(YJ 결정: 둘 다 판정)');
  });
  await t('서비스: 포그라운드 location · 상주 알림 7105(gdm_prep, 조용히) · [취소] · 90분 · 되살리지 않음 · 끌 때 위치 해제', () => {
    const s = R('PrepService.java');
    assert.ok(/NOTI_ID = 7105/.test(s) && /CH = "gdm_prep"/.test(s) && /IMPORTANCE_LOW/.test(s) && /enableVibration\(false\)/.test(s) && /setSound\(null, null\)/.test(s), '알림 7105 · 낮은 중요도 · 소리 · 진동 없음');
    assert.ok(/startForeground\(NOTI_ID, n, ServiceInfo\.FOREGROUND_SERVICE_TYPE_LOCATION\)/.test(s), '포그라운드 location');
    assert.ok(!/START_STICKY/.test(s.replace(/START_NOT_STICKY/g, '')) && /return START_NOT_STICKY;/.test(s), '재부팅 · 종료 뒤 되살리지 않는다');
    assert.ok(/h\.postDelayed\(expire, PrepCore\.MAX_MS\)/.test(s), '위치가 안 와도 90분 뒤 끝');
    assert.ok(/"취소", stop/.test(s) && /setAction\(ACT_STOP\)/.test(s), '[취소] = ACT_STOP');
    assert.ok(/private void finish\(String why\) \{[\s\S]{0,200}loc\.stopPrep\(\)/.test(s) && /public void onDestroy\(\) \{\s*if \(loc != null\) loc\.stopPrep\(\);/.test(s), '끝낼 때 위치 요청 해제');
    assert.ok(/if \(running && h != null\) \{ startFg\(ongoing\(\)\); return START_NOT_STICKY; \}/.test(s), '두 번째 누름은 무시(서비스 하나)');
    assert.ok(/CommuteAlarm\.send\(this, kind, gps, true\)/.test(s), '결과는 기존 브리핑(엔진 /commute-brief eta:1) — 서비스가 가진 현재 좌표로');
    assert.ok(/if \(oName\.length\(\) == 0\) \{ fire\(null\); return; \}/.test(s), '출발지를 비워 두면 판정 없이 곧바로 결과');
    assert.ok(/GwCore\.parseRoute\(r\.body\)/.test(s) && /GwCore\.putOrigin\(store, kind, rt\)/.test(s) && /GwCore\.origin\(store, "eve"\.equals\(kind\) \? GwCore\.K_E : GwCore\.K_M\)/.test(s), '구역 중심: 엔진이 찾아 준 출발지(위젯이 없어도 새로) → 못 받으면 저장값');
    assert.ok(/PrepCore\.highAcc\(d\)/.test(s) && /PrepCore\.nextIntervalMs\(d\)/.test(s), '거리에 따라 간격 · 정밀도');
    assert.ok(!/ACCESS_BACKGROUND_LOCATION/.test(s), '백그라운드 위치 권한 없음');
  });
  await t('시작 조건: 도착지 · 위치 권한 · 위치 기능 · 탑승 안내 중 · 이미 도는 중', () => {
    const s = R('PrepService.java');
    assert.ok(/destName\(CommuteAlarm\.store\(c\), kind\)\.length\(\) == 0\) return NO_DEST/.test(s) && /if \(!hasPerm\(c\)\) return NO_PERM;/.test(s) && /if \(!locOn\(c\)\) return LOC_OFF;/.test(s) && /if \(RideService\.running\) return RIDING;/.test(s) && /if \(running\) return BUSY;/.test(s), 'check 순서');
    assert.ok(/if \(r == BUSY\) return;\s*if \(r != OK\) \{ note\(c, kind, r\); return; \}/.test(s), '안 되면 알림 한 줄(앱을 열면 이어서)');
    assert.ok(/if \(hasPerm\(c\)\) \{\s*Intent i = new Intent\(c, CommuteReceiver\.class\)\.setAction\(ACT_ARM\)/.test(s) && /PendingIntent\.getActivity\(c, eve \? REQ_APP_E : REQ_APP_M, appIntent/.test(s), '권한이 있으면 수신기로 · 없으면 앱을 열어 묻는다');
  });
  await t('알림 · 수신기 · 탑승 · 앱 연결', () => {
    const ca = R('CommuteAlarm.java'), cr = R('CommuteReceiver.java'), rs = R('RideService.java'), sa = R('ShellActivity.java');
    assert.ok(/static boolean send\(Context c, String kind\) \{ return send\(c, kind, null, false\); \}/.test(ca) && /if \(gps == null\) gps = lastKnown\(c\);/.test(ca), '기존 send 그대로 · gps 오버로드');
    assert.ok(/prep \? "경로 보기" : \("eve"\.equals\(kind\) \? "퇴근하기" : "출근하기"\)/.test(ca) && /PrepService\.button\(c, kind\)/.test(ca) && /"eve"\.equals\(kind\) \? "퇴근 준비" : "출근 준비"/.test(ca), '[출근하기]는 그대로 + [출근 준비] · 결과 알림은 [경로 보기]');
    assert.ok(/if \(PrepService\.ACT_ARM\.equals\(act\)\) \{[\s\S]{0,200}PrepService\.fromButton\(c, "eve"\.equals\(kind\) \? "eve" : "morn"\);[\s\S]{0,60}return;\s*\}\s*final PendingResult pr = goAsync\(\);/.test(cr), '수신기: 누른 즉시 켜고 알람 다시 걸기는 하지 않는다');
    assert.ok(/private static void go\(Context c, boolean fresh\) \{\s*PrepService\.stop\(c\);/.test(rs), '탑승 안내가 시작되면 끈다');
    assert.ok(/widgetLaunch\(\); briefLaunch\(\); prepLaunch\(getIntent\(\)\);/.test(sa) && /widgetLaunch\(\); briefLaunch\(\); prepLaunch\(it\);/.test(sa), '앱이 열릴 때(처음 · 다시) 준비 요청을 받는다');
    assert.ok(/private static final int REQ_PREP = 77;/.test(sa) && /if \(code == REQ_PREP\) \{[\s\S]{0,300}PrepService\.arm\(this, k\);/.test(sa) && /locGate\(new Runnable\(\) \{ @Override public void run\(\) \{ requestPermissions\([^)]*\}, REQ_PREP\)/.test(sa), '권한은 기존 흐름(위치 안내 → 기기 창)으로 묻고 허용되면 켠다');
  });
  await t('매니페스트: PrepService(location) 한 줄 · 새 권한 없음 · 요청 코드 · 알림 번호가 겹치지 않는다', () => {
    const m = fs.readFileSync(path.join(ROOT, 'shell-android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    assert.ok(/<service\s+android:name="\.PrepService"\s+android:exported="false"\s+android:foregroundServiceType="location" \/>/.test(m), 'service');
    assert.ok(!/ACCESS_BACKGROUND_LOCATION/.test(m), '백그라운드 위치 권한 없음');
    const all = fs.readdirSync(path.join(ROOT, 'native', 'shell')).filter(f => f.endsWith('.java') && f !== 'PrepService.java').map(f => R(f)).join('\n');
    for (const c of [7720, 7721, 7722, 7723, 7724, 7725, 7726, 7105, 7106]) assert.ok(!new RegExp('\\b' + c + '\\b').test(all), c + ' 는 다른 곳에서 안 쓴다');
  });
  console.log(`\n${pass} 통과 / ${fail} 실패`);
  process.exit(fail ? 1 : 0);
})();
