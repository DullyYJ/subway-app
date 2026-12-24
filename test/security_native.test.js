// s502 앱 보안 점검 — 실행: node test/security_native.test.js
//   ① 밖으로 열린 화면(ShellActivity)은 우리 쪽 인텐트(열쇠 LaunchKey)가 아니면 extras 를 버린다 — 다른 앱이 가짜 가족 SOS · 가짜 브리핑 · 출퇴근 준비를 시키지 못하게
//   ② 우리 알림 · 위젯 · 서비스가 앱을 여는 인텐트는 모두 열쇠를 단다(빠지면 그 기능의 extras 가 버려진다)
//   ③ QR 딥링크(gildongmu-kids://pair)는 바로 잇지 않고 한 번 묻는다
//   ④ 매니페스트: 밖으로 열린 것은 ShellActivity 하나 · 백업 끔 · 평문 통신 끔
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), D = path.join(ROOT, 'native/shell');
let pass = 0, fail = 0;
const t = (n, f) => { try { f(); pass++; console.log('  ok  ', n); } catch (e) { fail++; console.log('  FAIL', n, '\n       ', e && e.message); } };
const rd = f => fs.readFileSync(path.join(D, f), 'utf8');
const files = fs.readdirSync(D).filter(f => f.endsWith('.java'));

t('LaunchKey: 기기마다 무작위 열쇠(SecureRandom) · 시간 일정 비교 · 열쇠 없으면 extras 통째로 버림', () => {
  const k = rd('LaunchKey.java');
  assert.ok(/new SecureRandom\(\)\.nextBytes\(b\)/.test(k) && /new byte\[24\]/.test(k));
  assert.ok(/MessageDigest\.isEqual\(/.test(k));
  assert.ok(/if \(ok\(c, it\)\) return;\s*\n\s*try \{ it\.replaceExtras\(\(Bundle\) null\); \}/.test(k));
});
t('ShellActivity: onCreate · onNewIntent 맨 앞에서 guard — 그 뒤에야 위젯 · 브리핑 · 가족 · 준비 extras 를 읽는다', () => {
  const a = rd('ShellActivity.java');
  const oc = a.slice(a.indexOf('protected void onCreate(Bundle b)'));
  assert.ok(oc.indexOf('LaunchKey.guard(this, getIntent());') > 0 && oc.indexOf('LaunchKey.guard(this, getIntent());') < oc.indexOf('kidsPushLaunch(getIntent())') && oc.indexOf('LaunchKey.guard(this, getIntent());') < oc.indexOf('WidgetCore.captureLaunch(getIntent())'));
  const ni = a.slice(a.indexOf('protected void onNewIntent(Intent it)'));
  assert.ok(ni.indexOf('LaunchKey.guard(this, it);') > 0 && ni.indexOf('LaunchKey.guard(this, it);') < ni.indexOf('WidgetCore.captureLaunch(it)'));
});
t('앱을 여는 우리 인텐트는 모두 열쇠를 단다(new Intent(…, ShellActivity.class) · 런처 인텐트)', () => {
  let n = 0;
  for (const f of files) {
    const s = rd(f);
    const all = s.match(/new Intent\(\w+, ShellActivity\.class\)/g) || [];
    const tagged = s.match(/LaunchKey\.tag\(\w+, new Intent\(\w+, ShellActivity\.class\)\)/g) || [];
    assert.strictEqual(tagged.length, all.length, f + ' 에 열쇠 없는 인텐트');
    n += all.length;
    const li = (s.match(/getLaunchIntentForPackage\(/g) || []).length;
    if (li) assert.strictEqual((s.match(/if \(it == null\) it = new Intent\(\);\s*\n\s*LaunchKey\.tag\(c, it\);/g) || []).length, li, f + ' 런처 인텐트에 열쇠');
  }
  assert.ok(n >= 10, '찾은 인텐트 ' + n);
});
t('QR 딥링크는 확인창을 거친다(앱 안 QR 찍기는 그대로)', () => {
  const a = rd('ShellActivity.java');
  assert.ok(/it\.setData\(null\); confirmKidsJoin\(u\);/.test(a) && !/it\.setData\(null\); kids\.joinFromUri\(u\);/.test(a));
  const c = a.slice(a.indexOf('private void confirmKidsJoin('));
  assert.ok(/setPositiveButton\("연결"[\s\S]{0,200}kids\.joinFromUri\(u\)/.test(c) && /setNegativeButton\("취소", null\)/.test(c));
});
t('매니페스트: 밖으로 열린 것은 ShellActivity 하나 · 백업 끔 · 평문 통신 끔 · 공유 제공자 닫힘', () => {
  const m = fs.readFileSync(path.join(ROOT, 'shell-android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.strictEqual((m.match(/android:exported="true"/g) || []).length, 1);
  assert.ok(/android:name="\.ShellActivity"\s*\n\s*android:exported="true"/.test(m));
  assert.ok(/android:allowBackup="false"/.test(m) && /android:usesCleartextTraffic="false"/.test(m));
  assert.ok(/android:name="\.ShareProvider"[\s\S]{0,120}android:exported="false"/.test(m));
});
t('앱 안에 웹뷰 · 자바스크립트 다리가 없다', () => {
  // s580: 길동무영상(VideoPane) 한 곳만 유튜브 공식 플레이어용 WebView 를 쓴다 — 자바스크립트 다리 없음 · 파일/콘텐츠 접근 끔 · 다른 주소로 못 넘어감(유튜브 앱 · 브라우저로 연다) · 앱이 만든 플레이어 화면 하나만 띄운다.
  for (const f of files) {
    const s = rd(f);
    assert.ok(!/addJavascriptInterface/.test(s), f);
    if (f === 'VideoPane.java') {
      assert.ok(/setAllowFileAccess\(false\)/.test(s) && /setAllowContentAccess\(false\)/.test(s) && /shouldOverrideUrlLoading[\s\S]{0,200}isForMainFrame\(\)\) \{ open\(/.test(s) && (s.match(/loadDataWithBaseURL\(/g) || []).length === 1 && !/\.loadUrl\(/.test(s), 'VideoPane 웹뷰 잠금');
      continue;
    }
    assert.ok(!/\bWebView\b/.test(s), f);
  }
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
