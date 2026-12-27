// s546: Google Play 공식 앱 내 평가 창 — 조건·연결·정책 점검(소스 검사). 실행: node test/s546_review_ask.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const t = (n, f) => { try { f(); pass++; console.log('  ok  ', n); } catch (e) { fail++; console.log('  FAIL', n, '\n      ', e.message.slice(0, 400)); } };
const ra = R('native/shell/ReviewAsk.java'), rs = R('native/shell/RideService.java'), sa = R('native/shell/ShellActivity.java'), gr = R('shell-android/app/build.gradle');

t('조건: 도착 3번 이상 · 첫 도착 2일 뒤 · 평생 2번 · 30일 간격 · 24시간 안', () => {
  assert.ok(/NEED_ARRIVALS = 3, MAX_SHOWS = 2/.test(ra));
  assert.ok(/MIN_USE_MS = 2L \* DAY, GAP_MS = 30L \* DAY, PENDING_MS = DAY/.test(ra));
  for (const k of ['"arr"', '"shown"', '"shownAt"', '"first"', '"pend"']) assert.ok(ra.includes(k), k);
  assert.ok(/getInt\("arr", 0\) < NEED_ARRIVALS\) return/.test(ra) && /getInt\("shown", 0\) >= MAX_SHOWS\) return/.test(ra));
  assert.ok(/now - p\.getLong\("shownAt", 0L\) < GAP_MS\) return/.test(ra) && /now - pend > PENDING_MS/.test(ra));
});
t('도착으로 끝날 때만 센다(사용자 종료 · 시간 초과 · 엔진 종료는 세지 않는다)', () => {
  assert.ok(/if \(arrived\) \{ ReviewAsk\.onArrive\(this\);/.test(rs));
  assert.strictEqual((rs.match(/ReviewAsk\./g) || []).length, 1);
  assert.ok(/arrived = "arrive"\.equals\(reason\)/.test(rs));
});
t('앱 화면(ShellActivity)이 4초 앞에 있고 안내 중이 아닐 때만 묻는다 — 화면 코드는 건드리지 않고 GdmApp 에서 건다', () => {
  const ga = R('native/shell/GdmApp.java');
  assert.ok(/ReviewAsk\.attach\(this\);/.test(ga));
  assert.ok(/a instanceof ShellActivity/.test(ra) && /postDelayed/.test(ra) && /4000L/.test(ra));
  assert.ok(/front\.get\(\) == a && !a\.isFinishing\(\) && !RideService\.running\) maybeAsk\(a\)/.test(ra));
  assert.ok(!/ReviewAsk|reviewAskLater/.test(sa), 'ShellActivity 는 그대로');
});
t('중복 요청을 막고(busy) 요청 전에 대기 표시를 지우지 않으며, 창을 띄울 때 기록한다', () => {
  assert.ok(/if \(busy \|\|/.test(ra) && /busy = true;/.test(ra) && /finally \{ busy = false; \}/.test(ra));
  assert.ok(/remove\("pend"\)\.putInt\("shown"/.test(ra) && /launchReviewFlow\(a, t\.getResult\(\)\)/.test(ra));
});
t('Play 정책: 보상 · 만족도 거르기(먼저 좋아요/싫어요 묻기) · 평점 유도 문구가 없다', () => {
  const code = ra.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/setPositiveButton|AlertDialog|Toast|쿠폰|혜택|포인트|좋아하시나요|만족/.test(code));
});
t('의존성: Play 평가 라이브러리 2.x 가 있고 결제 라이브러리 등 기존 줄은 그대로다', () => {
  assert.ok(/implementation 'com\.google\.android\.play:review:2\.\d+\.\d+'/.test(gr));
  for (const d of ["org.maplibre.gl:android-sdk:11.8.0", "com.google.android.gms:play-services-location:21.3.0", "com.android.billingclient:billing:8.3.0", "com.squareup.okhttp3:okhttp:4.12.0"]) assert.ok(gr.includes(d), d);
});
t('컴파일 시험 목록에 ReviewAsk 와 스텁이 있다', () => {
  const sn = R('test/shell_native.test.js');
  assert.ok(/N\('ReviewAsk\.java'\), N\('RideService\.java'\)/.test(sn));
  for (const f of ['review/ReviewManager.java', 'review/ReviewManagerFactory.java', 'review/ReviewInfo.java', 'gms/OnCompleteListener.java']) assert.ok(fs.existsSync(path.join(__dirname, 'java', 'maplibre-stubs', f)), f);
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
