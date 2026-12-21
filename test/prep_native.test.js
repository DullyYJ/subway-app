// s490 출퇴근 준비(브리핑 알림의 [출근 준비]/[퇴근 준비]) — 안드로이드 앱 검증
//   ① PrepCore(순수 자바: 거리 · 들어올 때/나갈 때 · 정확도 · 연속 2번 · 간격 · 만료 · 저장 · 대기 글 · cm_rad · 출발/도착 규칙)를 JVM 에서 돌린다(PrepJvmTest)
//   ② s545: 누르면 바로 결과 알림(포그라운드 서비스 · 위치 지켜보기 없음 — Play 2027-01-27 지오펜싱 제외) · 알림 단추 · 수신기 · 매니페스트(소스 점검)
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
  await t('s545 누르면 바로 알림: 포그라운드 서비스 · 위치 지켜보기 · 상주 알림이 없다(Play 2027-01-27 지오펜싱 제외) — 결과는 기존 브리핑(엔진 /commute-brief eta:1)', () => {
    const s = R('PrepService.java');
    assert.ok(/public final class PrepService \{/.test(s) && !/extends Service/.test(s), '서비스가 아니다');
    assert.ok(!/startForeground|FOREGROUND_SERVICE_TYPE_LOCATION|startForegroundService|LocFused|requestLocationUpdates|loc\.prep\(/.test(s), '위치를 지켜보지 않는다');
    assert.ok(!/NOTI_ID\s*=\s*7105/.test(s) && !/setOngoing\(true\)/.test(s), '상주 알림 없음');
    assert.ok(/static void run\(Context c, String kind\) \{[\s\S]{0,120}running = true;\s*try \{ CommuteAlarm\.send\(c, "eve"\.equals\(kind\) \? "eve" : "morn", null, true\); \}[\s\S]{0,120}finally \{ running = false; \}/.test(s), '누른 순간 브리핑(eta:1) 한 번 · 결과 알림은 [경로 보기]');
    assert.ok(/static int arm\(final Context c, final String kind\) \{[\s\S]{0,300}new Thread\(/.test(s), '앱에서 부를 때도 통신은 뒤 스레드');
    assert.ok(/static void stop\(Context c\) \{ \}/.test(s), '탑승 시작 때 끌 것이 없다(옛 호출부 호환)');
    assert.ok(!/ACCESS_BACKGROUND_LOCATION/.test(s), '백그라운드 위치 권한 없음');
  });
  await t('시작 조건: 도착지 · 탑승 안내 중 · 이미 받는 중 — 위치 권한은 묻지 않는다', () => {
    const s = R('PrepService.java');
    assert.ok(/destName\(CommuteAlarm\.store\(c\), kind\)\.length\(\) == 0\) return NO_DEST/.test(s) && /if \(RideService\.running\) return RIDING;/.test(s) && /if \(running\) return BUSY;/.test(s), 'check 순서');
    assert.ok(!/return NO_PERM|return LOC_OFF/.test(s), '권한 · 위치 기능은 시작 조건이 아니다');
    assert.ok(/if \(r == BUSY\) return;\s*if \(r != OK\) \{ note\(c, kind, r\); return; \}\s*run\(c, kind\);/.test(s), '안 되면 알림 한 줄');
    assert.ok(/Intent i = new Intent\(c, CommuteReceiver\.class\)\.setAction\(ACT_ARM\)/.test(s) && !/if \(hasPerm\(c\)\) \{/.test(s.slice(s.indexOf('static PendingIntent button('), s.indexOf('static Intent appIntent('))), '단추는 언제나 수신기로(권한과 상관없이)');
  });
  await t('알림 · 수신기 · 탑승 · 앱 연결', () => {
    const ca = R('CommuteAlarm.java'), cr = R('CommuteReceiver.java'), rs = R('RideService.java'), sa = R('ShellActivity.java');
    assert.ok(/static boolean send\(Context c, String kind\) \{ return send\(c, kind, null, false\); \}/.test(ca) && /if \(gps == null\) gps = lastKnown\(c\);/.test(ca), '기존 send 그대로 · gps 오버로드');
    assert.ok(/prep \? "경로 보기" : \("eve"\.equals\(kind\) \? "퇴근하기" : "출근하기"\)/.test(ca) && /PrepService\.button\(c, kind\)/.test(ca) && /"eve"\.equals\(kind\) \? "퇴근 준비" : "출근 준비"/.test(ca), '[출근하기]는 그대로 + [출근 준비] · 결과 알림은 [경로 보기]');
    assert.ok(/if \(PrepService\.ACT_ARM\.equals\(act\)\) \{\s*[^\n]*\n\s*final PendingResult pp = goAsync\(\);[\s\S]{0,300}PrepService\.fromButton\(c, "eve"\.equals\(kind\) \? "eve" : "morn"\);[\s\S]{0,120}pp\.finish\(\);[\s\S]{0,80}return;\s*\}/.test(cr), '수신기: 뒤 스레드(goAsync)에서 곧바로 결과 · 알람 다시 걸기는 하지 않는다');
    assert.ok(/private static void go\(Context c, boolean fresh\) \{\s*PrepService\.stop\(c\);/.test(rs), '탑승 시작 호출부는 그대로(할 일 없음)');
    assert.ok(/widgetLaunch\(\); briefLaunch\(\); prepLaunch\(getIntent\(\)\);/.test(sa) && /widgetLaunch\(\); briefLaunch\(\); prepLaunch\(it\);/.test(sa), '앱이 열릴 때(처음 · 다시) 옛 알림의 준비 요청도 받는다');
    assert.ok(/private void prepStart\(final String k\) \{\s*if \(PrepService\.check\(this, k\) == PrepService\.NO_DEST\) \{ startCommuteRoute\(k\); return; \}[^\n]*\n\s*PrepService\.arm\(this, k\);/.test(sa), '앱에서는 권한을 묻지 않고 곧바로');
  });
  await t('매니페스트: PrepService 가 없다(위치 포그라운드 서비스는 탑승 안내 RideService 하나) · 새 권한 없음 · 요청 코드 · 알림 번호가 겹치지 않는다', () => {
    const m = fs.readFileSync(path.join(ROOT, 'shell-android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    assert.ok(!/\.PrepService/.test(m), 'PrepService 서비스 줄이 없다');
    assert.strictEqual((m.match(/android:foregroundServiceType="location"/g) || []).length, 1, '위치 포그라운드 서비스는 하나(RideService)');
    assert.ok(/<service\s+android:name="\.RideService"\s+android:exported="false"\s+android:foregroundServiceType="location" \/>/.test(m), 'RideService 그대로');
    assert.ok(!/ACCESS_BACKGROUND_LOCATION/.test(m), '백그라운드 위치 권한 없음');
    const all = fs.readdirSync(path.join(ROOT, 'native', 'shell')).filter(f => f.endsWith('.java') && f !== 'PrepService.java').map(f => R(f)).join('\n');
    for (const c of [7720, 7721, 7723, 7724, 7726, 7106]) assert.ok(!new RegExp('\\b' + c + '\\b').test(all), c + ' 는 다른 곳에서 안 쓴다');
  });
  console.log(`\n${pass} 통과 / ${fail} 실패`);
  process.exit(fail ? 1 : 0);
})();
