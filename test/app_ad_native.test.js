// s501 시작 화면 직접 광고 — 앱 쪽 점검. 실행: node test/app_ad_native.test.js   (javac · java 필요)
//   ① AdCore(순수 자바)가 서버 답을 읽고 · 그림을 받아 둔 광고만 · 기간 · 하루 횟수 · 비중대로 고른다 (AdJvmTest)
//   ② 켤 때 통신을 기다리지 않는다 · 광고가 없으면 예전 오프닝 그대로 · 탑승 중 · 가족 화면으로 켤 때는 넣지 않는다 · 길동무 패밀리는 광고 없이
//   ③ 그림은 https · 1.5MB · 그림 종류만 받고 반쯤 받은 파일을 쓰지 않는다 · 링크는 https 만 · '광고' 표시
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e && e.message || e).split('\n').slice(0, 12).join('\n        ')); } };
const ENV = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', LC_ALL: 'C.UTF-8', LANG: 'C.UTF-8' });
const N = f => path.join(ROOT, 'native/shell', f), rd = f => fs.readFileSync(N(f), 'utf8');

t('AdCore(AdJvmTest): 읽기 · 고르기 · 하루 횟수 · 돌림 · 그림 파일', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-'));
  let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out, N('AdCore.java'), N('SceneModel.java'), N('SceneUtil.java'), N('SceneCv.java'), path.join(ROOT, 'test/java/AdJvmTest.java')], { env: ENV, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, (r.stderr || r.stdout).slice(0, 1500));
  r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-cp', out, 'com.dullyyj.subway.AdJvmTest'], { env: ENV, encoding: 'utf8', timeout: 60000 });
  assert.ok(/ALL OK/.test(r.stdout) && r.status === 0, (r.stdout || '') + (r.stderr || ''));
});
t('AdCore 는 안드로이드를 쓰지 않는다(순수 계산)', () => {
  assert.ok(!/import android\./.test(rd('AdCore.java')));
});
t('ShellActivity: 처음 켤 때 오프닝에만 · 탑승 중엔 빼고 · 목록은 켠 뒤 뒤에서 받는다', () => {
  const a = rd('ShellActivity.java');
  assert.ok(/private void showOpening\(\) \{ OpenHost\.show\(this, RideService\.running \? null : SplashAd\.pick\(this\)\); \}/.test(a));
  assert.ok(/if \(b == null\) SplashAd\.refreshLater\(this, 5000L\);/.test(a));
  assert.ok(/if \(b == null && !kidsStart\) showOpening\(\);/.test(a), '가족 화면으로 켤 때 · 화면 회전 때는 오프닝(=광고)이 없다(예전 그대로)');
});
t('OpenHost · OpenView: 광고 없는 예전 호출이 그대로 있고(길동무 패밀리) · 광고가 없으면 예전 그림 그대로', () => {
  const h = rd('OpenHost.java'), v = rd('OpenView.java');
  assert.ok(/public static void show\(Activity a\) \{ show\(a, null\); \}/.test(h));
  assert.ok(/OpenView\(Context ctx, OpenCore\.Script script, OpenCore\.Slot s, OpenCore\.Actor\[\] c, Done d\) \{ this\(ctx, script, s, c, d, null\); \}/.test(v));
  assert.ok(/boolean adOn = ad != null && !adFail;/.test(v) && /adH = adOn \?/.test(v) && /nb = adOn \?/.test(v), '광고가 없으면 칸 0 — 띠 · 제목은 예전 자리');
  assert.ok(/if \(adOn\) drawAd\(/.test(v) && /if \(adBmp == null\) return;/.test(v));
  assert.ok(/AD_LABEL = "\\uAD11\\uACE0"/.test(v) && /drawText\(AD_LABEL/.test(v), "'광고' 표시");
  assert.ok(/ad\.link && ad\.tap != null/.test(v) && /finish\(\);\s*\n\s*if \(onAd\)/.test(v), '광고 칸 누르면 닫고 링크 · 그 밖은 닫기만');
  assert.ok(/if \(!adSeen\) \{ adSeen = true;/.test(v), '횟수는 그림을 실제로 그렸을 때 한 번');
});
t('SplashAd: 켤 때는 파일 목록만(통신 없음) · 그림 https/그림 종류/1.5MB · .part 뒤 이름 바꾸기 · 링크 https 만 · 20분 간격', () => {
  const s = rd('SplashAd.java');
  const pick = s.slice(s.indexOf('static OpenView.Ad pick('), s.indexOf('static void open('));
  assert.ok(!/NetPost|HttpURLConnection|download\(/.test(pick), 'pick 은 통신하지 않는다');
  assert.ok(/MAX_BYTES = 1536 \* 1024/.test(s) && /startsWith\("image\/"\)/.test(s) && /\.part"/.test(s) && /renameTo\(to\)/.test(s));
  assert.ok(/if \(!AdCore\.https\(link\)\) return;/.test(s) && /if \(!AdCore\.https\(url\)\) return;/.test(s));
  assert.ok(/GAP_MS = 20L \* 60000L/.test(s) && /\/app-ad\?app=gdm/.test(s));
});
t('보안 점검(s501): 압축 폭탄 막기(받을 때 · 그릴 때) · 받기는 한 번에 하나', () => {
  const s = rd('SplashAd.java'), v = rd('OpenView.java');
  assert.ok(/sizeOk\(tmp\)\) \{ if \(!tmp\.renameTo\(to\)\)/.test(s) && /AdCore\.sampleFor\(o\.outWidth, o\.outHeight\) > 0/.test(s), '받은 그림의 크기 · 비율을 보고 나서야 쓴다');
  assert.ok(/BUSY\.compareAndSet\(false, true\)/.test(s) && /finally \{ BUSY\.set\(false\); \}/.test(s));
  const la = v.slice(v.indexOf('private void loadAd()'), v.indexOf('@Override public boolean onTouchEvent'));
  assert.ok(/w <= 8192 && h <= 8192 && \(long\) w \* h <= 24000000L/.test(la) && /\(long\) \(w \/ ss\) \* \(h \/ ss\) > 2200000L/.test(la), '그릴 때도 화소 한도');
  assert.ok(!/AdCore/.test(v), 'OpenView 는 AdCore 없이도 컴파일된다(길동무 패밀리와 같은 파일)');
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
