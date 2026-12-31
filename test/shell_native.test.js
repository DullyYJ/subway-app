// 네이티브 껍데기(ShellActivity — 웹뷰 없는 앱) 검증 — 2026-10-20 (s84)
//   ① 순수 자바 코어(ShellCore)를 JVM 에서 컴파일하고 자체 점검(ShellJvmTest)이 모두 통과
//   ② 코어는 안드로이드·네트워크·시계를 쓰지 않는다
//   ③ 안드로이드 계층(ShellActivity)을 진짜 android.jar 로 컴파일 — jar 가 없으면 건너뜀(CI 러너엔 SDK 가 있다)
//   ④ 껍데기는 웹뷰·글 만들기를 쓰지 않는다(엔진이 준 화면만 올린다)
//   ⑤ 순수 네이티브 프로젝트(shell-android)에 웹뷰·Capacitor·www 흔적이 없다
// 실행: node test/shell_native.test.js   (javac · java 필요)
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0, skipped = 0;
const t = async (name, fn) => { try { const r = await fn(); if (r === 'skip') { skipped++; console.log('  skip ', name); } else { pass++; console.log('  ok  ', name); } } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e.message || e).split('\n').slice(0, 6).join('\n        ')); } };
const ENV = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', LC_ALL: 'C.UTF-8', LANG: 'C.UTF-8' });
const N = n => path.join(ROOT, 'native', 'shell', n);
const walk = (d, ext, acc = []) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p, ext, acc); else if (p.endsWith(ext)) acc.push(p); } return acc; };
function findAndroidJar() {
  if (process.env.ANDROID_JAR && fs.existsSync(process.env.ANDROID_JAR)) return process.env.ANDROID_JAR;
  for (const base of [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, '/usr/local/lib/android/sdk'].filter(Boolean)) {
    const pl = path.join(base, 'platforms'); if (!fs.existsSync(pl)) continue;
    const vs = fs.readdirSync(pl).filter(x => /^android-\d+$/.test(x)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1]);
    for (const v of vs) { const j = path.join(pl, v, 'android.jar'); if (fs.existsSync(j)) return j; }
  }
  return '';
}
(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'shjvm-'));
  await t('커뮤니티 규칙 동의(Play UGC): 글쓰기 · 댓글 · 대화 보내기 전에 한 번 동의를 받고 기기에 기억한다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/case BoardCore\.R_WRITE:\s*if \(!ugcOk\(\)\)[^]*?openWrite\(\); break;/.test(a), '게시판 글쓰기');
    assert.ok(/case BoardCore\.R_COMMENT: \{[^]*?if \(!ugcOk\(\)\) \{ ugcAsk\(null\); break; \}/.test(a), '댓글');
    assert.ok(/case ChatCore\.R_SEND: \{\s*if \(!ugcOk\(\)\) \{ ugcAsk\(null\); break; \}/.test(a), '대화 보내기');
    assert.ok(/store\.put\(K_UGC, "1"\)/.test(a) && /커뮤니티 이용 규칙/.test(a) && /Google Gemini로 전달/.test(a), '동의를 기억하고 AI 전달을 알린다');
  });
  await t('실시간소통 빈 화면 없애기(s247): 못 받은 방으로 넘길 땐 회색 뼈대 대신 엔진이 만든 로딩 화면(칩 줄 유지) · 모든 방 로딩 화면은 한 번에 받는다 · 가까운 방부터 미리 받는다', async () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/ShellCore\.S_CHAT\.equals\(screen\)\) \{[^]*?chatLoad\.get\(chat\.sel\(\)\)[^]*?skelViews\.add\(v\); return;/.test(a.slice(a.indexOf('private void showSkeleton('), a.indexOf('private void showSkeleton(') + 1800)), '뼈대 자리에 방별 로딩 화면');
    assert.ok(/ChatCore\.parseLoadingBatch\(r\.body\)/.test(a) && /loadingBatchRequest\(sels/.test(a) && /chatLoadBuild\(sels\)/.test(a), '한 번의 요청으로 모든 방 로딩 화면을 받는다');
    assert.ok(/pfChatAll\(order, chatShown \? liveSel : "", theme, sec, false\)/.test(a) && !/Math\.min\(da, nn - da\)/.test(a), '모든 방을 한꺼번에 받는다(s274: 가까운 방부터 차례로 하던 정렬은 필요 없어졌다)');
  });
  await t('시간표 미리 받기(s248): 역 팝업이 뜨면 모든 노선 시간표를 미리 받아 두고 · 시간표 단추는 이미 받은 화면을 쓰고 · 서버가 못 채웠을 때만 예전 길', async () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/ttWarm\(\);\s*\/\/ 시간표\(모든 노선\)를 미리/.test(a) && /private void ttWarm\(\)[^]*?ttInitRequest\([^]*?ttCachePut\(json, txt\)/.test(a), '역 팝업 뒤 첫 시간표 요청을 미리 보낸다');
    assert.ok(/String hit = json\.equals\(map\.ttInitRequest\([^]*?ttCacheHit\(json\)[^]*?if \(hit != null\) \{ ttApply\(hit\); return; \}/.test(a), '시간표 단추: 받아 둔 첫 화면을 바로');
    assert.ok(/private void ttApply\(String txt\)[^]*?if \(map\.ttWantFetch\(\)\) ttFetch\(\);/.test(a), '서버가 못 채운 경우에만 기기가 /next-train 으로 받는다');
    assert.ok(!/sheetName = ShellCore\.S_MAPTT;\s*ttRender\(\);\s*ttFetch\(\);/.test(a) && /case MapCore\.R_TT_LOAD: ttRender\(\)/.test(a), '열 때 두 번 묻지 않는다(화면 요청과 시간표 요청 경합 없음)');
  });
  await t('s250: 세부경로 시트가 떠도 하단탭 · 탑승 시트는 밝고 눌린다 / 오는 버스가 하나뿐이면 묻지 않고 그 버스로', () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const op = v.slice(v.indexOf('private void openDetailSheet()'), v.indexOf('private void loadDetail()'));
    assert.ok(/clearFlags\(android\.view\.WindowManager\.LayoutParams\.FLAG_DIM_BEHIND\)/.test(op) && /FLAG_NOT_TOUCH_MODAL/.test(op) && /w\.setLayout\(ViewGroup\.LayoutParams\.MATCH_PARENT, Math\.max\(Math\.round\(200f \* dpr\), tabsScr\)\)/.test(op), '창은 탭 막대 위까지만 · 바깥 터치는 앱이 받는다 · 화면 전체 흐림 없음');
    assert.ok(/case ShellCore\.E_TAB: if \(sheet != null && ShellCore\.S_DETAIL\.equals\(sheetName\)\) closeSheet\(\); showTab/.test(v), '세부경로가 떠 있을 때 탭을 누르면 시트를 닫고 그 탭으로');
    assert.ok(/if \(!ask && autoMs > 0L\) \{ rideStartPicked\(RideCore\.startBody\(ShellCore\.CAP, facts, off, pfl, autoMs, autoNo\), rid\); return; \}/.test(v), '엔진이 auto.ms 만 주면(버스 하나) 묻지 않고 그 버스로 시작');
  });
  await t('s252: 하차 추천 — 앱을 보는 중이면 팝업 하나 · 오버레이면 오버레이 줄(알림 없음) · 그 밖이면 알림', () => {
    const rn = fs.readFileSync(N('RecoNotify.java'), 'utf8'), v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), rs = fs.readFileSync(N('RideService.java'), 'utf8');
    assert.ok(/static int route\(boolean appFront, boolean hasPopup, boolean ovlReady, boolean hasAd\) \{\s*if \(appFront && hasPopup\) return 0;\s*if \(!appFront && ovlReady && hasAd\) return 1;\s*return 2;/.test(rn), '앱 보는 중 → 팝업 · 앱 밖 + 오버레이 + 추천 줄 → 오버레이만 · 나머지 알림');
    assert.ok(/deliver\(c, t\[0\], t\[1\], ad, core\)/.test(rn) && (rn.match(/deliver\(c, t\[0\]/g) || []).length === 2 && !/send\(Context[\s\S]{0,400}show\(c, t\[0\]/.test(rn), '실시간 · 받아 둔 글 두 길 모두 deliver 를 지난다');
    assert.ok(/boolean recoPop\(final String title[\s\S]{0,200}if \(!resumed \|\| isFinishing\(\)\) \{[^}]*return false; \}/.test(v) && /"kind\\":\\"reco\\"/.test(v) && /RecoNotify\.show\(app, title, text\)/.test(v), '팝업은 엔진 카드(kind:reco) · 못 띄우면 알림으로 대신');
    assert.ok(/static boolean recoPopup\(String title[\s\S]{0,120}live;/.test(v) && /ShellActivity\.recoPopup\(title, text, ad,/.test(rn), '앱이 보이는 동안(appFront)에만 팝업 길을 탄다');
    assert.ok(/"dl\.go"\.equals\(v\)\) v = "dl\.ok"/.test(v), 'dl.go 는 확인 쪽(맛집·쿠팡 열기)');
    // s295 (YJ: 도착인데 추천이 알림으로만 오고 팝업·오버레이가 안 떴다): 이유를 남기고(recoRoute) · 팝업이 막히면 기다리고/기본 확인창으로 · 오버레이 줄이 안 그려지면 알림으로
    assert.ok(/RideService\.recoRoute = \(r == 0 \? "팝업" : r == 1 \? "오버레이 줄" : "알림"\)/.test(rn) && /RideService\.watchRecoRow\(c, title, text\); return;/.test(rn), 's295: 어디로 왜 보냈는지 남기고 · 오버레이 줄로 보냈으면 감시');
    assert.ok(/static void watchRecoRow\([\s\S]{0,500}if \(recoRowSeen\) return;[\s\S]{0,200}RecoNotify\.show\(app, title, text\)/.test(rs) && /core\.ov\.row\.kind == 1\) recoRowSeen = true/.test(rs), 's295: 20초 안에 오버레이 줄이 안 그려지면 알림으로 대신 · 그려지면 감시 끝');
    assert.ok(/recoPopWait\(title, text, ad, loc, 16\)/.test(v) && /private void recoPopWait\([\s\S]{0,1600}\}, 750L\)/.test(v), 's295: 다른 창이 떠 있으면 알림으로 새지 않고 닫히길 기다렸다 띄운다(최대 12초)');
    assert.ok(/new android\.app\.AlertDialog\.Builder\(ShellActivity\.this[\s\S]{0,200}setTitle\(title\)\.setMessage\(text\)/.test(v) && /RIDE_RECO 팝업 실패/.test(v), 's295: 팝업 화면을 못 받으면 기본 확인창으로 띄우고 오류 기록에 남긴다');
    assert.ok(/RideService\.recoStage \+ \(RideService\.recoRoute\.length\(\) > 0/.test(v), 's295: 설정 상태 확인에 보낸 곳·이유가 같이 보인다');
    const ov2 = fs.readFileSync(N('RideOverlay.java'), 'utf8');
    assert.ok((rn.match(/if \(ad == null\) ad = RideCore\.textAd\(t\[0\], t\[1\]\);/g) || []).length === 2, 's295: 가게·상품 없는 글만 추천도 두 길(바로·받아 둔 글) 모두 추천 줄로 만들어 오버레이·팝업이 쓴다');
    assert.ok(/row\.kind == 1 && row\.go\.length\(\) == 0\) \{ b2\.set/.test(ov2) && /if \(!b1\.isEmpty\(\)\) btn\(cv, b1, row\.go, true\)/.test(ov2), 's295: 오버레이 추천 줄 — go 가 비면 [보기] 없이 [확인]만');
    assert.ok(/boolean showRs = !pill && !\(ar && v\.row\.kind == 2\)/.test(ov2), 's297: 캐릭터 앱 종료 줄(row kind 2)이 있으면 글만 있는 도착 [안내 종료] 줄은 그리지 않는다(둘로 뜨지 않는다)');
    assert.ok(/pill && v\.alert > 0 && v\.banner\.length\(\) > 0/.test(ov2) && /v\.alert == 1 \? 0xFFFF453A : 0xFFFF9F0A/.test(ov2), 's295: 알약에도 펼친 카드와 같은 경고 줄(빨강/주황)');
    assert.ok(/static boolean overlayReady\(Context c\)/.test(rs) && /RideOverlay\.allowed\(c\)/.test(rs), '오버레이를 쓸 수 있는지는 서비스가 안다');
  });
  await t('s256: 켜자마자 엔진 경로 계산을 미리 예열(/warm — 뒤 스레드 · 90초 한 번) · 경로 탐색 눌렀을 때 콜드 스타트를 기다리지 않게', () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), pc = v.slice(v.indexOf('private void preconnectBus()'), v.indexOf('// ── 정류장 뼈대 저장'));
    assert.ok(/now - warmAt >= 90000L/.test(pc) && /NetPost\.get\(ShellCore\.BASE \+ "\/warm", 25000\)/.test(pc) && /tw\.setDaemon\(true\)/.test(pc), '/warm 은 뒤 스레드에서 90초에 한 번');
  });
  await t('ShellCore 를 JVM 에서 컴파일하고 자체 점검(ShellJvmTest)이 모두 통과한다', async () => {
    const core = path.join(out, 'core'); fs.mkdirSync(core);
    let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', core, N('ScreenCore.java'), N('ShellCore.java'), N('MarkerCropCore.java'), N('HomeSearchCore.java'), N('HomeCore.java'), N('WalkCore.java'), N('BoardCore.java'), N('ChatCore.java'), N('FoodCore.java'), N('MapCore.java'), N('FavCore.java'), N('HcardsCore.java'), N('RideCore.java'), N('RideStandbyJ.java'), N('RideEtaJ.java'), N('RideTrackJ.java'), N('RidePosFusionJ.java'), N('RideJs.java'), N('RulesCore.java'), N('LegacyCore.java'), N('CmCore.java'), N('GwCore.java'), N('WlCore.java'), N('PrepCore.java'), N('CpkCore.java'), N('DevCore.java'), N('ErrCore.java'), N('ShareCore.java'), N('OvCore.java'), N('RsCore.java'), N('ActRowCore.java'), N('TileMapCore.java'), N('NetPost.java'), N('PerfLog.java'), N('Latest.java'), N('Chars.java'), N('OpenCore.java'), N('SceneHello.java'), N('Debounce.java'), N('Swr.java'), N('RunnerCore.java'), N('SceneModel.java'), N('ShopRecent.java'), N('SwipeCore.java'), path.join(__dirname, 'java', 'ShellJvmTest.java')], { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stderr || '').slice(0, 1500));
    r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', core, 'com.dullyyj.subway.ShellJvmTest'], { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stdout || '').split('\n').filter(l => /^FAIL/.test(l)).join('\n') || r.stderr);
    assert.ok(/ALL OK/.test(r.stdout), r.stdout.slice(-300));
    console.log('        ' + (r.stdout.match(/^ok /gm) || []).length + '개 점검');
  });
  await t('코어는 안드로이드·네트워크·시계를 쓰지 않는다(순수 계산)', async () => {
    const src = fs.readFileSync(N('ShellCore.java'), 'utf8');
    assert.ok(!/import\s+android\.|HttpURLConnection|System\.currentTimeMillis|SystemClock|Random|java\.io\.File/.test(src), '순수 자바여야 한다');
  });
  await t('안드로이드 계층(ShellActivity)을 진짜 android.jar 로 컴파일', async () => {
    const jar = findAndroidJar(); if (!jar) return 'skip';
    const j = path.join(out, 'j'); fs.mkdirSync(j);
    let r = spawnSync('javac', ['-encoding', 'UTF-8', '-Xlint:all', '-Xlint:-deprecation', '-cp', jar, '-d', j, N('ScreenCore.java'), N('NetPost.java'), N('PerfLog.java'), N('Latest.java'), N('Chars.java'), N('OpenCore.java'), N('SceneHello.java'), N('OpenView.java'), N('OpenWx.java'), N('OpenHost.java'), N('AdCore.java'), N('SplashAd.java'), N('LaunchKey.java'), N('SceneModel.java'), N('FriendArt.java'), N('FriendWardrobe.java'), N('FriendWear.java'), N('SceneUtil.java'), N('SceneHaptics.java'), N('SceneTrain.java'), N('ScenePlatform.java'), N('SceneCv.java'), N('SceneArt.java'), N('SceneFx.java'), N('ScenePlaces.java'), N('SceneActs.java'), N('SceneCore.java'), N('AndroidCv.java'), N('SceneDriver.java'), N('ScreenView.java'), N('Door.java'), N('BillingGate.java'), N('KidsHub.java'), N('MarkerCropCore.java'), N('MarkerPhoto.java'), N('MarkerCropDialog.java'), N('KidsPush.java'), N('RunnerCore.java'), N('RunnerArt.java'), N('PlayCore.java'), N('PlayView.java'), N('ShellCore.java'), N('HomeSearchCore.java'), N('RouteFetchCore.java'), N('HomeCore.java'), N('WalkCore.java'), N('BoardCore.java'), N('ChatCore.java'), N('FoodCore.java'), N('MapCore.java'), N('FavCore.java'), N('HcardsCore.java'), N('RideCore.java'), N('RideJs.java'), N('RideTrackJ.java'), N('RideEtaJ.java'), N('RideStandbyJ.java'), N('RidePosFusionJ.java'), N('RideLocal.java'), N('RulesCore.java'), N('LegacyCore.java'), N('RideOverlay.java'), N('PowerInfo.java'), N('RecoNotify.java'), N('ShopRecent.java'), N('CmCore.java'), N('GwCore.java'), N('WlCore.java'), N('PrepCore.java'), N('PrepService.java'), N('CpkCore.java'), N('DevCore.java'), N('ErrCore.java'), N('ErrLog.java'), N('RecoGo.java'), N('LearnEv.java'), N('ShareCore.java'), N('OvCore.java'), N('GifEnc.java'), N('ShareAnim.java'), N('ShareArt.java'), N('ShareProvider.java'), N('RsCore.java'), N('ActRowCore.java'), N('RsSheetView.java'), N('TileMapCore.java'), N('TileLoader.java'), N('TileMapArt.java'), N('TileMapView.java'), N('WidgetGeo.java'), N('WidgetSim.java'), N('WidgetArt.java'), N('WidgetCore.java'), N('WidgetSceneCore.java'), N('WidgetLeft.java'), N('GdmWidgetBase.java'), N('GdmWidgetHB.java'), N('GdmWidgetHW.java'), N('GdmWidgetVB.java'), N('GdmWidgetVW.java'), N('GdmWidgetReceiver.java'), N('CommuteAlarm.java'), N('FriendCore.java'), N('FriendActivity.java'), N('FriendNudge.java'), N('PollNotify.java'), N('FriendWalker.java'), N('HomeFriendCore.java'), N('HomeFriend.java'), N('VideoCore.java'), N('VideoPane.java'), N('FriendFace.java'), N('CommuteReceiver.java'), N('GdmApp.java'), N('ReviewAsk.java'), N('RideService.java'), N('RideWidget.java'), N('MetroMapData.java'), N('MetroCamera.java'), N('MetroRenderer.java'), N('MetroMapView.java'), N('VecMap.java'), N('VecSnap.java'), N('LocFused.java'), N('Debounce.java'), N('Swr.java'), N('SwipeCore.java'), N('GuideView.java'), N('ShellActivity.java')].concat(walk(path.join(__dirname, 'java', 'maplibre-stubs'), '.java')).concat(walk(path.join(__dirname, 'java', 'okhttp-stubs'), '.java')).concat(walk(path.join(__dirname, 'java', 'billing-stubs'), '.java')), { env: ENV, encoding: 'utf8' });
    const jl = (r.stderr || '').split('\n').filter(l => !/^Picked up/.test(l)), je = [];   // 경고(-Xlint)에 오류가 묻히지 않게 오류 줄과 뒤 3줄을 앞에 보인다
    jl.forEach((l, i) => { if (/: error:/.test(l)) je.push(jl.slice(i, i + 4).join(' ')); });
    assert.strictEqual(r.status, 0, (je.length ? je.join(' / ') : jl.join(' / ')).slice(0, 1500));
    assert(fs.existsSync(path.join(j, 'com', 'dullyyj', 'subway', 'ShellActivity.class')));
  });
  await t('껍데기는 웹뷰를 쓰지 않고, 화면 글을 스스로 만들지 않는다(엔진이 준 JSON 만 올린다)', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(!/WebView|BridgeActivity|capacitor/i.test(v), '웹뷰 없음');
    assert.ok(/ScreenCore\.load\(/.test(v), '올리기 전에 검증');
    assert.ok(/NetPost\.(post|get)\(/.test(v), '통신은 허용 목록을 지키는 NetPost 로');
    assert.ok(!/HttpURLConnection|new URL\(/.test(v), '직접 통신 없음');
  });
  await t('SWR: 켜기·탭 전환은 디스크/설정 읽기를 주 스레드에서 기다리지 않고, 캐시를 먼저 보이고 같은 글이면 다시 그리지 않는다', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const oc = v.slice(v.indexOf('protected void onCreate('), v.indexOf('private void autoGps('));
    const pd = v.slice(v.indexOf('private void preloadDisk()'), v.indexOf('private void cachePut('));
    assert.ok(/ioExec\.execute/.test(pd) && /ShellCore\.warmKeys\(/.test(pd), '모든 탭 열쇠를 IO 스레드에서 미리 읽는다');
    assert.ok(oc.indexOf('preloadDisk();') > 0 && oc.indexOf('preloadDisk();') < oc.indexOf('setContentView(root)'), '미리 읽기를 화면 만들기보다 먼저 시작');
    assert.ok(oc.indexOf('setContentView(root)') < oc.indexOf('new BoardCore(store)') && oc.indexOf('setContentView(root)') < oc.indexOf('CmCore.on(store)'), '설정 값이 필요한 준비는 칸을 만든 뒤에');
    assert.ok(oc.indexOf('showTab(ShellCore.currentTab(store))') > oc.indexOf('setContentView(root)'), '캐시 화면 올리기는 칸을 만든 뒤');
    const lt = v.slice(v.indexOf('private void loadTabs('), v.indexOf('// ── 맨 위 흐르는 문구'));
    assert.ok(/present\(tabs, txt, shown\)/.test(lt), '탭바: 캐시를 보였으면 같은 글은 다시 그리지 않는다');
    assert.ok(/diskAsked\.contains\(ck\)/.test(v) && /postDelayed\([\s\S]{0,260}showSkeleton\(v, screen\)/.test(v), '디스크에서 읽는 중이면 뼈대를 미뤄 깜빡임을 없앤다');
    assert.ok(/if \(keep && v != sheetView && json\.equals\(shownJson\.get\(v\)\)\) return;/.test(v), '같은 글이면 다시 읽지도 그리지도 않는다');
    assert.ok(/if \(c != null && showCached\(v, c\)\) \{ keepX = true;/.test(v), '캐시를 먼저 올리고 그 위에 새 글을 갱신(위치 유지)');
    const dg = v.slice(v.indexOf('private String cacheGet('), v.indexOf('private final java.util.concurrent.ExecutorService ioExec'));
    assert.ok(!/diskGet\(/.test(dg), '주 스레드 캐시 읽기는 파일을 열지 않는다');
  });
  await t('주 스레드 잔여 I/O 제거: 설정 · 글꼴은 Application 에서 미리 · 캐시 파일 "있나?" 는 메모리 목록으로 · 위치 읽기는 IO', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), a = fs.readFileSync(N('GdmApp.java'), 'utf8');
    const man = fs.readFileSync(path.join(ROOT, 'shell-android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    assert.ok(/android:name="\.GdmApp"/.test(man), '매니페스트에 Application 등록');
    assert.ok(/new Thread\(/.test(a) && /preloadFaces\(/.test(a) && /getSharedPreferences\(ShellActivity\.PREFS/.test(a) && /getSharedPreferences\(RideService\.PREFS/.test(a), '설정 2개 · 글꼴을 뒤 스레드에서 미리');
    const hc = v.slice(v.indexOf('private boolean haveCached('), v.indexOf('private final java.util.concurrent.ConcurrentHashMap<String, String> delayBodies'));
    assert.ok(!/isFile\(|\.length\(\)|lastModified\(/.test(hc) && /diskMtime\(/.test(hc), 'haveCached 는 파일을 보지 않는다');
    const ca = v.slice(v.indexOf('private long cacheAge('), v.indexOf('private boolean pfNeeds('));
    assert.ok(!/isFile\(|lastModified\(/.test(ca), 'cacheAge 도 파일을 보지 않는다');
    const dm = v.slice(v.indexOf('private long diskMtime('), v.indexOf('private void cachePut('));
    assert.ok(/Looper\.myLooper\(\) != Looper\.getMainLooper\(\)/.test(dm) && /idxReady\.await/.test(dm), '주 스레드는 기다리지 않는다(다른 스레드만 목록 훑기를 기다림)');
    assert.ok(/listFiles\(\)/.test(v.slice(v.indexOf('private void preloadDisk()'), v.indexOf('private final java.util.concurrent.ConcurrentHashMap<String, Long> diskIdx'))), '캐시 폴더 훑기는 IO 스레드 안');
    const cl = v.slice(v.indexOf('private void captureLastLoc()'), v.indexOf('private void captureLastLoc()') + 400);
    assert.ok(/ioExec\.execute/.test(cl), '위치 읽기는 IO 스레드');
    assert.ok(/diskIdx\.put\(diskName\(key\)/.test(v) && /diskIdx\.remove\(diskName\(old\)\)/.test(v), '쓰기 · 지우기가 목록을 맞춘다');
  });
  await t('모든 탭 미리 받기(0초 병렬 · 예외 탭 없음): 지금 칸의 요청 번호를 올리지 않고 캐시에만 넣는다 · 스켈레톤 · 마지막 위치', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const m = v.slice(v.indexOf('private double[] pfLL()'), v.indexOf('private void cachePutAsync('));
    assert.ok(m.length > 2000, 'prefetchTabs 있음');
    for (const f of ['/screen/home', '/screen/cchips', '/screen/chat', '/screen/board', '/screen/map', '/screen/food', 'prefetchNews', 'shopCall(', 'S_SETTINGS', 'catValues', 'modeOverride']) assert.ok(m.includes(f), f + ' 미리 받기');
    assert.ok(!/\+\+seq/.test(m) && !/present\(/.test(m), '진행 중인 칸을 건드리지 않는다');
    assert.ok(!/loadFood\(|locateForFood|locateOnce\(/.test(m), '미리 받기가 권한 안내를 띄우지 않는다');
    assert.ok(!/postDelayed\([^)]*prefetchTabs/.test(v) && /captureLastLoc\(\);\s*ioExec\.execute\([^;]*main\.post\([^;]*prefetchTabs\(\);/.test(v), '지연 타이머 없이 켜는 즉시 시작(캐시 파일 목록 훑기 직후)');
    assert.ok(/prefetchPut\(/.test(m) && /expectId\(key\)/.test(v), '받은 글은 화면 이름을 확인하고 캐시에 넣는다');
    assert.ok(/showSkeleton\(v, screen\)/.test(v) && /skeletonScreen/.test(v), '캐시가 없으면 뼈대를 먼저 띄운다');
    assert.ok(/restoreState\(ck, json\)/.test(v) && /diskTtl\(key\)/.test(v), '캐시 화면은 눌림 상태까지 되살리고 모든 화면을 디스크에 둔다');
    assert.ok(/seedMapLoc\(\)/.test(v) && !/lastLocGet\(store\)/.test(v) && /liveLL\(\)/.test(v) && /locateQuiet\(/.test(v), '지도 · 맛집은 방금 받은 현재 위치(20~60초 안)로만 먼저 그리고(옛 위치는 쓰지 않는다) 조용히 새 위치를 받는다');
    const lf = fs.readFileSync(N('LocFused.java'), 'utf8');
    assert.ok(/lastLocFresh\(store, 30L \* 60000L/.test(v) && /locf\.lastKnown\(5L \* 60000L/.test(v) && /void lastKnown\(final long maxAgeMs/.test(fs.readFileSync(N('LocFused.java'), 'utf8')) && /getLastLocation\(\)/.test(fs.readFileSync(N('LocFused.java'), 'utf8')) && /BUS_MOVE_DEG = 0\.0005/.test(v), 's148: 버스 첫 화면은 방금 안 위치(30분 안 저장값 · Fused 마지막 위치 5분 안)로 위치 대기 없이 그리고, 새 위치가 55m 넘게 다르면 바로잡는다');
    assert.ok(/map\.svFail > 0 && round == 0 && map\.fillFromStash\(\) > 0/.test(v) && /spec\.isEmpty\(\)\) \{ loadMapBodyRound\(body, true, 0\)/.test(v) && /"bus"\.equals\(modeNow\) \? 12000 : 8000/.test(v), 's148: 서버가 한 번에 받아 주면 기기가 따로 받지 않고· 못 받은 곳만 보던 값으로 채워 갱신이 막히지 않는다');
    assert.ok(/getCurrentLocation\(/.test(lf) && /PRIORITY_HIGH_ACCURACY/.test(lf) && /setMaxUpdateAgeMillis\(0L\)/.test(lf) && /setDurationMillis\(fastMs\)/.test(lf) && /NETWORK_PROVIDER/.test(lf) && !/getLastKnownLocation/.test(lf), '고정밀 현재 위치(캐시 0 · 제한 시간) + 네트워크 위치 동시 · 마지막 알려진 위치는 쓰지 않는다');
    assert.ok(/void untrack\(\)/.test(lf) && /removeLocationUpdates\(trackCb\)/.test(lf) && /trackStop\(\); if \(vec != null\) vec\.onPause\(\)/.test(v) && /trackStart\(\); resumeLocate\(\); refreshPower/.test(v), '화면이 켜진 동안만 연속 위치 · 벗어나면 즉시 해제');
  });
  await t('고유 id 행동 · 우선순위 큐 · 배치 · 조건부 요청(ETag/304): 앱은 엔진이 준 id/ETag 를 따르기만 한다', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const pf = v.slice(v.indexOf('private void prefetchTabs()'), v.indexOf('private void cachePutAsync('));
    assert.ok(/PriorityBlockingQueue<PfTask>/.test(v) && /pfAdd\(/.test(pf) && /pfBatch\(/.test(v), '우선순위 큐와 한 번에 묶어 받기');
    assert.ok(/\/screen\/batch/.test(v) && /\/screen\/batch/.test(fs.readFileSync(path.join(ROOT, 'engine', 'screen-cache-worker.js'), 'utf8')), '배치 길은 엔진 쪽에도 있다');
    assert.ok(/pfGap\(\);/.test(v.slice(v.indexOf('private void pfKick'), v.indexOf('private boolean pfNeeds'))) && /Thread\.sleep\(/.test(v.slice(v.indexOf('void pfGap'), v.indexOf('void pfGap') + 600)), '낮은 순위 요청은 100~300ms 간격을 둔다');
    assert.ok(/NOT_MOD/.test(v) && /getCond\(|postCond\(/.test(v) && /If-None-Match/.test(fs.readFileSync(N('NetPost.java'), 'utf8')), 'ETag 를 보내고 304 면 캐시 그대로');
    assert.ok(/openNewsById\(a\.id/.test(v) && /rowJsonById\(/.test(v), '소식은 순번이 아니라 기사 고유 id 로 연다');
    assert.ok(/a\.id/.test(v.slice(v.indexOf('boardAct('))) , '게시판 행동은 글 고유 id 를 쓴다');
    assert.ok(/rowJsonById\(id, title, ix\)/.test(v) && /openNewsById\(a\.id, a\.t, a\.ix\)/.test(v), '같은 링크가 여럿이어도 엔진이 알려 준 원래 위치(ix)로 그 줄을 연다');
    assert.ok(/settingsKey\(store\)/.test(v) && /dropOldSettings\(/.test(v), '설정 화면 캐시는 기기 저장값 지문 열쇠(옛 토글 값이 안 나온다)');
    assert.ok(/retryHint\(/.test(v) && /showDelayed\(/.test(v) && /scheduleRetry\(/.test(v) && /delayBodies/.test(v), '서버 지연 안내(엔진) 그리기 + 뒤에서 재시도');
    assert.ok(!/cachePut\(ck, json\)/.test(v.slice(v.indexOf('private void showDelayed('), v.indexOf('private void scheduleRetry('))), '지연 안내 화면은 캐시에 두지 않는다');
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/anchorKey\(/.test(sv) && /ancKey/.test(sv), '목록이 바뀌어도 보던 글 위치를 id 로 붙잡는다');
    const od = sv.slice(sv.indexOf('protected void onDraw'));
    assert.ok(!/anchorKey\(/.test(od.slice(0, 3000)), '그리는 중엔 계산하지 않는다');
  });
  await t('디스크 캐시는 주 스레드에서 열지 않는다: IO 전용 스레드 하나 · 켤 때 미리 읽고 해석(warm) · 메모리 LRU 가 먼저 · 읽히면 빈 칸에 바로 올림', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const cg = v.slice(v.indexOf('private String cacheGet('), v.indexOf('private final java.util.concurrent.ExecutorService ioExec'));
    assert.ok(/scrCache\.get\(key\)/.test(cg) && /diskPre\.remove\(key\)/.test(cg) && /diskWarmAsync\(key\)/.test(cg) && !/diskGet\(/.test(cg), 'cacheGet: 메모리 → 미리 읽은 것 → IO 에 맡김(파일을 직접 열지 않는다)');
    assert.ok(/newSingleThreadExecutor/.test(v) && /"shell-io"/.test(v), 'IO 전용 스레드 하나(차례 보장)');
    const dw = v.slice(v.indexOf('private void diskWarmAsync('), v.indexOf('private void adoptDisk('));
    assert.ok(/ioExec\.execute/.test(dw) && /diskGet\(key\)/.test(dw) && /warm\(c\)/.test(dw) && /main\.post/.test(dw), '읽기 → 미리 해석 → 주 스레드엔 올리기만');
    const ad = v.slice(v.indexOf('private void adoptDisk('), v.indexOf('private void preloadDisk('));
    assert.ok(/scrCache\.get\(key\) != null\) return/.test(ad) && /itemCount\(\) == 0 \|\| skelViews\.contains\(v\)/.test(ad) && /showCached\(v, c\)/.test(ad), '네트워크 글이 먼저 왔으면 지키고 · 빈 칸/뼈대만 갈아 올린다');
    assert.ok(/preloadDisk\(\);/.test(v.slice(v.indexOf('protected void onCreate'), v.indexOf('protected void onCreate') + 1500)), 'onCreate 에서 바로 미리 읽기');
    const dp = v.slice(v.indexOf('private void diskPut('), v.indexOf('/** 캐시 글을 조용히 올린다'));
    assert.ok(/ioExec\.execute/.test(dp) && !/new Thread/.test(dp), '쓰기도 IO 스레드');
  });
  await t('버스 도착 초 카운트다운(웹 _busFmtCd/_busArrKeep): 1초마다 줄여 그림 · 흐르던 값 이어감 · 캐시 나이 반영 · 돌아오면 바로 갱신 · 켜면 홈부터 · 교환 단추 맨 위 · 키보드 편집을 배치 동기화가 끝내지 않음', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/public static String cdFmt\(/.test(sc) && /it\.bs\[i \* 2 \+ a\] = ar\.val/.test(sc), '남은 초를 항목에 싣는다');
    assert.ok(!/flowed/.test(sv) && /cdState\.put\(it\.ck\[k\], new double\[\] \{ sec, now - age, ph \}\)/.test(sv) && /cdDrawn\) postInvalidateDelayed\(1000L/.test(sv) && /rem <= 60\.0/.test(sv), '값이 바뀐 새 실시간 값은 옛 카운트다운을 버리고 덮어쓴다(같은 값이면 이어 간다, s461) · 초마다 다시 그리고 · 60초 이하는 임박색');
    assert.ok(/setSourceAge\(am > 0L/.test(v) && /diskIdx\.put\(diskName\(key\), System\.currentTimeMillis\(\)\)/.test(v), '캐시 화면은 받은 뒤 흐른 만큼 줄어 있다');
    assert.ok(/private void busResume\(\)/.test(v) && /busResume\(\); brResume\(\); if \(ShellCore\.S_SETPG/.test(v) && /busLocCheck\(\);\s+\/\/ 위치가 그대로면 아무것도 받지 않는다/.test(v), '앞으로 돌아오면 위치만 확인한다(그대로면 받지 않는다 · 시간만 줄어든다)');
    assert.ok(/if \(b == null\) store\.put\(ShellCore\.K_TAB, ShellCore\.DEFAULT_TAB\)/.test(v), '새로 켜면 홈부터');
    assert.ok(/kind == ScreenCore\.K_SWAP\) continue;/.test(sv) && /kind == ScreenCore\.K_SWAP\) drawItem/.test(sv), '교환 단추는 구분선 위에 그린다');
    const hi = sv.slice(sv.indexOf('private void hideInput()'), sv.indexOf('private void syncInput()'));
    assert.ok(!/endEdit\(\)|blurInput\(\)/.test(hi), '검색칸 숨기기가 글자 입력칸 편집을 끝내지 않는다');
  });
  await t('버스 탭: 8초 자동 새로고침은 지도 탭이 보일 때만 · 도착정보만 비우고 엔진이 다시 계산 · 앱은 시간표/도착 계산 없음', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    const bt = v.slice(v.indexOf('private boolean busShowing'), v.indexOf('private void startBusTick'));
    assert.ok(/BUS_POLL_MS = 30000L/.test(v) && /postDelayed\(busTick, BUS_POLL_MS\)/.test(v), '위치 재확인 30초 간격(그 사이 초는 기기에서 줄어든다)');
    assert.ok(/resumed/.test(bt) && /currentTab\(store\)/.test(bt) && /S_MAPB/.test(bt) && /dropArrivals\(\)/.test(bt) && /loadMapBodyRound\(/.test(bt), '보일 때만 · 도착정보만 비우고 다시 묻는다');
    // 끊겨도 화면을 멈추거나 에러를 띄우지 않는다: 실패한 갱신은 버리고(옛 값을 섞지 않음) 카운트다운이 이어진다 · 느린 통신이 다음 박자에 끊기지 않는다
    assert.ok(/txt\.length\(\) == 0 && busRefreshing\) \{ busFail\(\); return; \}/.test(v) && /if \(bad\) busKeepArrived = true;/.test(v) && /private void busFail\(\) \{ map\.restoreArrivals\(\); busFailAt = System\.currentTimeMillis\(\); busEnd\(\); \}/.test(v), '갱신 실패는 조용히 버리고 보던 도착정보를 되돌려 놓는다(비어서 "도착정보 없음"이 되지 않는다)');
    assert.ok(/if \(busRefreshing && System\.currentTimeMillis\(\) - busRefAt < 20000L\) \{ startBusTick\(\); return; \}/.test(bt), '갱신이 오가는 중이면 겹쳐 시작하지 않는다');
    assert.ok(/BUS_STALE_MS/.test(v) && /BUS_FRESH_MS = 600000L/.test(fs.readFileSync(N('ShellCore.java'), 'utf8')) && /BUS_STALE_MS = BUS_FRESH_MS/.test(fs.readFileSync(N('ShellCore.java'), 'utf8')), '버스 캐시 화면: 10분 안이면 흐른 초만큼 줄여 바로 · 그보다 오래면 옛 숫자 없이 정류장 뼈대(s176)');
    assert.ok(/ARR_KEY = "\[afgh\]\[0-9\]\{1,3\}"/.test(mc) && /matches\(ARR_KEY\)/.test(mc.slice(mc.indexOf('dropArrivals'))), '정류장 목록(tp·gg·tn·d1)은 남기고 도착정보(a·f)만 지운다');
    assert.ok(/mp\.pm\./.test(v) || /mp\.pm/.test(mc), '핀·카드 선택 행동');
    const svw = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/cdFresh = true;/.test(svw) && /if \(fresh \|\| st0 == null\) cdState\.put\(/.test(svw), '지도를 만져 다시 배치해도 흐르던 초는 그대로(새 화면일 때만 시작점을 새로 잡는다)');
    assert.ok(/arrAge\(\)/.test(mc) && /setSourceAge\(map\.arrAge\(\)\)/.test(v), '엔진이 옛 도착정보로 다시 그린 화면은 받은 뒤 흐른 만큼 이미 줄어 있다');
  });
  await t('노선 상세: 정류장은 기기에 7일 · 위치는 항상 새로 받은 값 · 8초 갱신은 이 화면이 앞에 있을 때만 · 벗어나면 즉시 멈춤 · 실패해도 화면 유지 · 바뀐 줄만 다시 그림', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    const br = v.slice(v.indexOf('private static final long BR_POLL_MS'), v.indexOf('private void closeSheet()'));
    assert.ok(/BR_POLL_MS = 60000L, BR_TICK_MS = 10000L/.test(br) && /BR_CACHE_MS = 7L \* 24L/.test(br) && /brc_/.test(br), 's529: 위치 API 는 1분 · 10초마다 옮긴 화면 · 정류장 7일 보관');
    assert.ok(/else brRound\(brGen, false\)/.test(br) && /\\"el\\":/.test(fs.readFileSync(N('MapCore.java'), 'utf8')), 's529: 1분이 안 됐으면 공공 API 없이 받은 뒤 지난 초(el)만 보내 다시 그린다');
    assert.ok(/private boolean brShowing\(\) \{ return resumed && brAlive/.test(br) && /if \(!brShowing\(\)\) return;/.test(br), '앞에 있을 때만 돈다(없으면 다시 걸지 않는다)');
    assert.ok(/private void closeSheet\(\) \{[^\n]*?if \(mapView != null\) mapView\.setCover\(0f\); detLoading = null; brStop\(\);/.test(v) && /private void brStop\(\) \{ main\.removeCallbacks\(brTick\)/.test(br) && /onPause\(\) \{ resumed = false; chatLive\.cancel\(\); chatLiveTok = null; trackStop\(\); if \(vec != null\) vec\.onPause\(\); main\.removeCallbacks\(brTick\)/.test(v) && /brResume\(\); if \(ShellCore\.S_SETPG/.test(v), '닫기·뒤로가기·onPause 에서 즉시 멈추고 onResume 에서만 다시');
    assert.ok(/poll && got\.length\(\) == 0\) \{ if \(brFlight\.isEmpty\(\)\) brBusy = false; return; \}/.test(br) && /txt\.length\(\) == 0\) \{\s*if \(my == brReq/.test(br), '갱신 실패는 버리고 보던 화면을 둔다');
    assert.ok(/for \(String\[\] nd : need\) if \(brFlight\.add\(nd\[0\]\)\) brFetchOne\(/.test(br) && /brFlight\.remove\(k\);[\s\S]*?brRound\(gen, poll\)/.test(br), '주소마다 따로 받아 오는 대로 바로 다시 그린다(목록이 위치를 기다리지 않는다)');
    assert.ok(/brPrefetch\(\)/.test(v) && /routeClone\(0, ri\)/.test(v) && /nd\[0\]\.endsWith\("s"\)/.test(v), '도착정보가 뜬 가까운 정류장의 앞 노선은 목록을 미리 받아 둔다(위치는 열 때 새로)');
    assert.ok(/a < \(pos \? 5 : 4\)/.test(br) && /Thread\.sleep\(pos \? 800 : 500L \* a\)/.test(br), '위치는 실패하면 0.8초 뒤 다시(최대 4번 더) · s454: 목록도 세 번 더');
    assert.ok(/home\.pickRestore\(map\.pkName\)/.test(br) && /home\.setBusStop\(HomeCore\.START/.test(br) && /home\.setBusStop\(HomeCore\.DEST/.test(br) && /goRoute\(\)/.test(br), '출발지/도착지 고르기 · 나가면 되돌림 · 도착지가 정해지면 경로');
    assert.ok(/dirtyOnly\(partialFrom\)/.test(sv) && /invalidate\(0, Math\.round/.test(sv) && /postInvalidateDelayed\(66L, Math\.round\(brxPing/.test(sv), '바뀐 줄 자리만 invalidate · 마커 맥박도 그 자리만');
    assert.ok(/K_BRX/.test(sc) && /it\.sig = /.test(sc), '줄 지문');
  });
  await t('맛집 가게 지도 펼침(웹 _foodShowMap): 가게를 누르면 팝업 대신 카드 바로 아래 펼침 · 경로 주소는 엔진이 정하고 앱은 받아 오기만 · 같은 카드를 또 누르면 접음 · 목록 캐시에는 펼침을 넣지 않음', async () => {
    const sa = fs.readFileSync(N('ShellActivity.java'), 'utf8'), fc = fs.readFileSync(N('FoodCore.java'), 'utf8'), ta = fs.readFileSync(N('TileMapArt.java'), 'utf8');
    assert.ok(/case FoodCore\.R_PANEL: \{[\s\S]{0,800}foodPanelRound\(\)/.test(sa) && !/case FoodCore\.R_SHEET: openFoodSheet/.test(sa), '가게 누름은 펼침(팝업 아님)');
    assert.ok(/R_UNPANEL/.test(sa) && /k\.equals\(openKey\)/.test(fc), '같은 카드를 또 누르면 접는다');
    assert.ok(/food\.panelNeed/.test(sa) && /NetPost\.get\(nd\[1\]/.test(sa) && /u\.startsWith\("https:\/\/"\)/.test(fc), '경로 주소는 엔진이 준 https 만 받아 온다');
    assert.ok(!/valhalla|osrm/i.test(sa + fc), '앱에는 경로 서버 주소·계산이 없다(엔진이 정한다)');
    assert.ok(/foodBase = txt/.test(sa) && /shownJson\.put\(v, withP\)/.test(sa) && !/cachePut\([^)]*withP/.test(sa), '펼친 글은 보이기만 하고 캐시에는 펼침 없는 목록만');
    assert.ok(/static void drawPath/.test(ta) && /DashPathEffect/.test(ta) && /C_ROUTE = 0xFFF07830/.test(ta) && /C_FROM = 0xFF2B7CFF/.test(ta) && /C_TO = 0xFFE8482E/.test(ta), '웹 경로 주황 점선 · 출발 파랑 · 도착 빨강');
  });
  await t('0초 체감: 켜자마자 현재 위치 · 위치감지 1초 · 누르는 즉시 스피너 · 무거운 준비물은 켠 직후 미리 · 맛집 큰 목록은 주 스레드에서 읽지 않음', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), vm = fs.readFileSync(N('VecMap.java'), 'utf8'), fc = fs.readFileSync(N('FoodCore.java'), 'utf8');
    assert.ok(/launchLocate\(\);/.test(v.slice(v.indexOf('captureLastLoc();') - 900, v.indexOf('captureLastLoc();') + 20)) && /locateNow\(10000L, 1000L, 0L, 120000L/.test(v), '켜는 순간 캐시 없이(maxAge 0) 현재 위치를 요청');
    const ll = v.slice(v.indexOf('private void launchLocate()'), v.indexOf('private void launchLocate()') + 1400);
    assert.ok(/map\.setBusLoc/.test(ll) && /pfBusRun\(ll, theme\)/.test(ll), '위치가 오면 정류장 기준을 잡고 주변 버스를 뒤에서 미리 받는다');
    assert.ok(/brPrefetch\(pfMap\)/.test(v) && /private boolean pfBusRun\(double\[\] ll/.test(v), '가까운 정류장의 노선 목록까지 미리');
    assert.ok(/locBatch/.test(v) && /locateNow\(12000L, 1000L, 2500L/.test(v) && /Location recent = liveRecent\(30000L\);\s*if \(recent != null\) gotGps\(recent\)/.test(v), '위치감지: 방금 받은 위치를 0초에 먼저 · 새 위치는 1초 제한 · 겹친 요청은 하나로');
    assert.ok(/hintAct/.test(sv) && /cv\.drawArc\(rf2/.test(sv) && /0\.94f, 0\.94f/.test(sv) && /inbarBusy\) postInvalidateOnAnimation/.test(sv), '위치 버튼: 누르면 작아지고 즉시 도는 스피너(엔진 답을 기다리지 않는다)');
    assert.ok(/addIdleHandler/.test(v) && /VecMap\.warmUp/.test(v) && /ensureMetro\(\);/.test(v) && /static void warmUp/.test(vm), '지도 엔진 · 노선도 자료를 켠 직후 한가할 때 미리');
    assert.ok(/h\.post\(new Runnable\(\) \{ @Override public void run\(\) \{ if \(!destroyed && box == null\) create\(\)/.test(vm), '지도 뷰는 그리는 도중이 아니라 다음 박자에 만든다');
    assert.ok(/mapView\.setVisibility\(View\.INVISIBLE\)/.test(v) && !/mapView\.setVisibility\(View\.GONE\)/.test(v), '노선도는 숨겨도 그림을 쥔다(다시 열면 바로)');
    assert.ok(/FoodCore\.parseScreen\(txt\)/.test(v) && /FoodCore\.parseScreen\(txt2\)/.test(v) && !/food\.onScreen\(/.test(v.slice(v.indexOf('private void loadFood('), v.indexOf('private void reloadFood()'))), '맛집 큰 화면 읽기는 통신 스레드');
    assert.ok(/srvJ/.test(fc) && /d\.srvJ = HomeSearchCore\.toJson/.test(fc), '엔진에 보낼 글은 받을 때 미리 만든다');
  });
  await t('SWR · 디바운스(s132): 탭은 캐시를 0초에 올리고 새로 받기는 연타 중 미룸 · 입력 300ms 디바운스 · 위치 이동은 멈춘 뒤 한 번 · 버튼 연타 막기 · 경로 결과 SWR · 뒤에서 받다 실패해도 옛 화면 유지(알림 없음)', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), d = fs.readFileSync(N('Debounce.java'), 'utf8'), w = fs.readFileSync(N('Swr.java'), 'utf8');
    assert.ok(!/import\s+android\.|System\.currentTimeMillis|SystemClock|Handler/.test(d + w), 'Debounce · Swr 는 순수 자바(시계는 Clock 으로 받는다)');
    assert.ok(/TYPE_MS = 300L/.test(d) && /TAP_MS = 350L/.test(d) && /void trailing\(/.test(d) && /boolean gate\(/.test(d), '디바운스 300ms · 연타 350ms');
    const ls = v.slice(v.indexOf('private void loadSlotX('), v.indexOf('/** 상태 없이 엔진에서 한 번에 받는 화면'));
    assert.ok(/!keep0 && keep\) deb\.trailing\("slot" \+ si, Debounce\.TAB_GAP_MS, go\); else \{ deb\.cancel\("slot" \+ si\); go\.run\(\); \}/.test(ls) && /if \(my != seq\[si\]\) return;/.test(ls), '탭: 캐시 화면을 올린 뒤에만 새로 받기를 미루고, 그 사이 다른 탭으로 가면 보내지 않는다(캐시가 없으면 곧장)');
    assert.ok(/cacheGet\(ck, ShellCore\.diskCacheable\(screen\)\);\s*if \(c != null && showCached\(v, c\)\)/.test(ls) && ls.indexOf('showCached(v, c)') < ls.indexOf('deb.trailing("slot"'), '캐시 화면이 먼저(0초) · 새로 받기는 그 뒤');
    const ht = v.slice(v.indexOf('private void homeText('), v.indexOf('private void fetchCands()'));
    assert.ok(/"edit"\.equals\(kind\)\) \{[^}]*deb\.trailing\("homeq", Debounce\.TYPE_MS/.test(ht), '홈 입력: 글자를 칠 때마다가 아니라 멈춘 뒤 한 번 후보를 받는다');
    assert.ok(/private void homeAct\([^)]*\) \{\s*deb\.cancel\("homeq"\)/.test(v), '후보를 고르면 기다리던 입력 갱신은 취소');
    assert.ok(/deb\.trailing\("favq", Debounce\.TYPE_MS/.test(v) && /deb\.trailing\("cmq", Debounce\.TYPE_MS/.test(v), '즐겨찾기 · 설정 검색 입력도 디바운스');
    const ts = v.slice(v.indexOf('private void trackStart()'), v.indexOf('private void trackStop()'));
    assert.ok(/deb\.trailing\("busloc", Debounce\.TYPE_MS/.test(ts) && /busMove\(la, lo\);/.test(ts), '위치가 연달아 와도 멈춘 뒤 한 번만 새 자리의 정류장(보던 화면은 두고 뒤에서 받아 한 번에 바꿔 끼운다)');
    assert.ok(/which == 2 && !deb\.gate\("tab:"/.test(v) && /deb\.gate\("retry"/.test(v) && /deb\.gate\("gps", 1200L\)/.test(v) && /deb\.gate\("route", 800L\)/.test(v), '탭 · 다시 시도 · 내 위치 · 경로 검색 버튼 연타 막기');
    assert.ok(v.indexOf('requestPermissions(new String[] { android.Manifest.permission.ACCESS_FINE_LOCATION', v.indexOf('private void startGps()')) < v.indexOf('deb.gate("gps"'), '내 위치: 권한을 받는 순간은 막지 않는다(권한 뒤에 연타를 센다)');
    const gr = v.slice(v.indexOf('private void goRoute()'), v.indexOf('/** \'예상\'으로 남은 버스 구간'));
    assert.ok(/routeSwr\.get\(sk, rb, ROUTE_FRESH_MS, ROUTE_STALE_MS\)/.test(gr) && /hit\.state == Swr\.FRESH\) \{[^}]*return;/.test(gr) && /postFail\(my, shown\)/.test(gr), '경로: 지난 결과를 0초에 먼저 · 신선하면 통신 없음 · 실패해도 옛 결과 유지');
    assert.ok(/if \(draw && \(full1 \|\| !shown\)\) \{ postRoute/.test(gr), '옛 결과가 떠 있으면 근사 결과로 덮지 않는다');
    assert.ok(/routeSwr\.put\(sk, rb \+ "\\n" \+ raw/.test(v) && /if \(keep && v\.itemCount\(\) > 0\) return;/.test(v) && /!\(keep && v\.itemCount\(\) > 0\)\) toast\("맛집 화면을 받지 못했어요"\)/.test(v), '읽을 수 있는 결과만 보관 · 뒤에서 받다 실패해도 옛 화면은 그대로(알림 없음)');
  });
  await t('경로 탐색 로딩(s133): 카드는 엔진(rload)이 그리고 앱은 보이고 숨기기만 · 새 통신이 있고 옛 결과가 없을 때만 · 어떤 끝이든 닫힘(50초 안전) · 캐릭터는 순수 장식', () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), rc = fs.readFileSync(N('RunnerCore.java'), 'utf8'), ra = fs.readFileSync(N('RunnerArt.java'), 'utf8');
    assert.ok(/kind\\":\\"rload\\"/.test(v) && /private void rloadShow\(\)/.test(v) && /private void rloadHide\(\)/.test(v), 'rload 화면은 엔진에서 받는다');
    assert.ok(/if \(!shown\) \{[^}]*rloadShow\(\);/.test(v), '보여 줄 옛 결과가 없을 때만 카드를 띄운다(SWR 로 이미 보이면 안 띄움)');
    const pr = v.slice(v.indexOf('private void postRoute('), v.indexOf('private void openLink('));
    assert.ok(/rloadHideSoon\(\);/.test(pr.slice(0, pr.indexOf('private void postFail'))) && /my != seqRoute\) return; rloadHide\(\)/.test(pr), '결과가 오든 실패하든 카드를 닫는다');
    assert.ok(/postDelayed\(rloadSafety, 50000L\)/.test(v) && /void onDestroy\(\) \{[^}]*rloadHide\(\)/.test(v) && /setCancelable\(false\)/.test(v), '50초 안전 닫기 · 끝날 때 닫기');
    assert.ok(/setDimAmount\(0\.7f\)/.test(v) && /setCornerRadius\(20f \* dpr\)/.test(v), '웹과 같은 70% 어둡게 · 모서리 20');
    assert.ok(/rloadFetch\(\); \} \}\);\s*\/\/ 경로 탐색 로딩 카드/.test(v) || /return rloadFetch\(\);/.test(v), '켜자마자 미리 받아 둔다(탐색 때 기다리지 않게)');
    assert.ok(/case ScreenCore\.K_RUNNER: drawRunner/.test(sv) && /runDrawn/.test(sv) && !/new Paint|new RectF|new Rect\(|new android\.graphics\.DashPathEffect/.test(sv.slice(sv.indexOf('private void drawRunner('), sv.indexOf('private boolean skelDrawn;'))), '캐릭터를 그리고 그리는 동안 새 그림 도구를 만들지 않는다');
    assert.ok(/private float mqOff\(ScreenCore\.Item it\)/.test(sv) && /mqDrawn = true/.test(sv) && /\|\| mqDrawn/.test(sv) && /it\.mq && it\.lines\.length > 0/.test(sv) && /clipRect\(it\.x, it\.y, it\.x \+ it\.mqVis/.test(sv) && /it\.mqVis > 0f \? Math\.min\(it\.mqVis, it\.mqW\)/.test(sv) && !/new Paint|new RectF|new Rect\(/.test(sv.slice(sv.indexOf('private float mqOff('), sv.indexOf('private void drawTextBlock('))), '긴 이름은 놀이터 칸만 남기고 좌우로 흐른다(mqOff · 그리는 동안 새 도구 없음 · 놀이터 칸은 흐르는 칸 기준)');
    const rssv = fs.readFileSync(N('RsSheetView.java'), 'utf8'), rscore = fs.readFileSync(N('RsCore.java'), 'utf8'), rsvc = fs.readFileSync(N('RideService.java'), 'utf8');
    assert.ok(!/import\s+android\./.test(rscore) && /RsCore\.heightDp/.test(rssv) && /RsCore\.tap/.test(rssv) && /RsCore\.swipe/.test(rssv) && /RsCore\.tabSwipe\(RideService\.liveOv/.test(v) && /RideService\.rsAct/.test(v) && /RideService\.rsListener = rsApply/.test(v) && /root\.addView\(rs,/.test(v) && /static void rsAct/.test(rsvc) && /liveOv = core\.ov; liveRev\+\+; rsNotify\(\)/.test(rsvc) && !/new Paint|new RectF|new Path|new Rect\(/.test(rssv.slice(rssv.indexOf('protected void onDraw'), rssv.indexOf('private String ell('))), '탑승 시트(s143): 칸 계산(RsCore)은 순수 · 뷰는 엔진 값을 그리고 손짓을 서비스로 보낸다 · 그릴 때 새 도구 없음 · 오버레이가 켜져 있으면 겹치지 않는다');
    assert.ok(!/import\s+android\./.test(rc) && /sheet|Sheet/.test(ra) && /SoftReference/.test(ra) && /new Thread\(/.test(ra), 'RunnerCore 는 순수 · 시트는 뒤 스레드에서 읽고 메모리가 모자라면 시스템이 버릴 수 있게 쥔다');
  });
  await t('엔진 안내 카드 호스트(s134): 종료 · 신고 · 권한 · 작은 알림 카드는 엔진이 그리고 앱은 띄우고 단추만 되돌려 준다 · 미리 받아 두고 못 받았으면 이전 방식으로 대신', () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/private boolean dlgOpen\(/.test(v) && /private boolean dlgKind\(/.test(v) && /private void dlgAct\(/.test(v) && /private void dlgPopSh\(/.test(v), '카드 호스트');
    assert.ok(/dlgFetch\("exit"\)/.test(v) && /dlgFetch\("report"\)/.test(v) && /dlgFetch\("perm"\)/.test(v), '고정 카드는 켜자마자 미리 받아 둔다');
    assert.ok(/return dlgKind\("exit", new Runnable\(\) \{ @Override public void run\(\) \{ finish\(\); \} \}, null\);/.test(v) && /if \(!handleBack\(\)\) super\.onBackPressed\(\)/.test(v), '홈에서 뒤로 가기: 종료 확인 카드(못 받았으면 바로 닫기)');
    assert.ok(/OnBackInvokedCallback/.test(v) && /registerOnBackInvokedCallback\(/.test(v) && /if \(!handleBack\(\)\) finish\(\);/.test(v), '안드로이드 16(targetSdk 36): onBackPressed 가 불리지 않아도 같은 뒤로가기 길을 탄다(콜백 등록)');
    assert.ok(/dlgKind\("report", doReport, null\)/.test(v) && /dlgKind\("perm", openSet, null\)/.test(v) && /dlgPopSh\("경로를 먼저 탐색해 주세요"/.test(v), '신고 · 권한 · 공유 안내가 엔진 카드를 쓴다');
    assert.ok(/"dl\.ok"\.equals\(v\)/.test(v) && /setOnCancelListener/.test(v) && /dg\.tap != null \|\| autoMs > 0L/.test(v) && /dg\.fit && v\.fitWidthDp\(\)/.test(v), '단추 · 바깥/뒤로 취소 · 카드가 정한 바깥 누름 · 글에 맞춘 너비');
  });
  await t('타임라인 지나간 칸 흐림 · 지금 칸 강조(s137): 칸 그리기에서 알파만 바꾸고 · 지금 칸 점의 고리가 숨 쉰다 · 그릴 때 새 객체 없음', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), d = sv.slice(sv.indexOf('private void drawTrk('), sv.indexOf('// ───────────── 혼잡도 카드'));
    assert.ok(/psNow \? alpha\(cc\(it\.nc/.test(d) && /psNow \? alpha\(cc\(it\.lc, 0\), 0\.3f\)/.test(d) && /it\.hr/.test(d) && /mkCurX\(SystemClock\.uptimeMillis\(\)\)/.test(d) && /k\.hh/.test(d) && /% 1500L/.test(d) && /hrDrawn = true/.test(d), '그리기 · 1.5초 고리');
    assert.ok(!/new Paint|new RectF|new Rect\(|new Path|new int\[|new String/.test(d), '그릴 때 새 객체 없음');
    assert.ok(/else if \(pulsing \|\| hrDrawn\) postInvalidateDelayed/.test(sv), '보이는 동안만 다시 그린다');
  });
  await t('무지개 테두리 카드(s136): 스윕 그라데이션을 한 번만 만들고 행렬로 돌린다 · 카드 자리만 다시 그린다 · 그릴 때 새 객체 없음', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/case ScreenCore\.K_PANEL: drawPanel\(cv, it\); if \(it\.pub\) drawGlow\(cv, it\)/.test(sv) && /glowSh\.setLocalMatrix\(glowMx\)/.test(sv) && /% 3000L/.test(sv), '그리기 · 3초 한 바퀴');
    assert.ok(!/new Paint|new RectF|new Rect\(|new Path|new SweepGradient|new Matrix|new int\[/.test(sv.slice(sv.indexOf('private void drawGlow('), sv.indexOf('private void drawTopLine('))), '그릴 때 새 객체 없음');
    assert.ok(/if \(glowDrawn && isShown\(\)\)[^\n]*postInvalidateOnAnimation\(Math\.round\(glX0/.test(sv), '보이는 동안 그 카드 자리만 화면 박자로');
  });
  await t('버튼 줄 칸(s146): 칸·전환은 엔진이 정하고 앱은 덮개로 그리기만 · 눌림은 단추가 받는다 · 그릴 때 새 객체 없음 · 도착은 안내 종료, 탑승·환승은 탑승 시트와 같은 확정', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), ar = fs.readFileSync(N('ActRowCore.java'), 'utf8'), v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), rc = fs.readFileSync(N('RideCore.java'), 'utf8'), hc = fs.readFileSync(N('HomeCore.java'), 'utf8');
    const body = sv.slice(sv.indexOf('private void drawRowAnim('), sv.indexOf('private void drawButton('));
    assert.ok(!/import\s+android\./.test(ar) && /case ScreenCore\.K_ROWANIM: drawRowAnim/.test(sv) && /ActRowCore\.frame\(/.test(body) && /ActRowCore\.fresh\(/.test(body) && /arAnim/.test(sv) && !/new Paint|new RectF|new Rect\(|new Path|new String|new float\[|new int\[/.test(body), '덮개 그리기: 수식은 순수 · 방금 일어난 전환만 · 그릴 때 새 객체 없음');
    assert.ok(/K_ROWANIM = 47/.test(sc) && /"push_in"\.equals\(ak\)/.test(sc) && /\.longValue\(\)/.test(sc.slice(sc.indexOf('n.asq ='), sc.indexOf('n.asq =') + 120)), 'row.an 파싱(시각은 long 그대로)');
    assert.ok(/R_SLOT = 13/.test(hc) && /R_CONFIRM = 14/.test(hc) && /"rh\.confirm"\.equals\(v\)\) return hasRoute\(\) && !riding\(\) \? R_CONFIRM/.test(hc) && /case HomeCore\.R_CONFIRM: startRide\(\)/.test(v) && /"rh\.slot"\.equals\(v\)\) return riding\(\) \? R_SLOT/.test(hc) && /case HomeCore\.R_SLOT: rideSlot\(\)/.test(v) && /"arrive"\.equals\(sl\)\) \{ stopRide\(\)/.test(v) && /RideService\.rsAct\("press"\)/.test(v.slice(v.indexOf('private void rideSlot('))) && /m\.get\("row"\)/.test(rc) && /"row\\":" \+ rowJson/.test(rc), '연결: 칸 누름 → 도착은 안내 종료 · 탑승/환승은 시트와 같은 press · 엔진 row 를 결과 카드로');
    { const rsvc = fs.readFileSync(N('RideService.java'), 'utf8');
    assert.ok(/static void buzz\(Context c\)/.test(rsvc) && /createOneShot\(45L, 180\)/.test(rsvc) && /if \("press"\.equals\(a\)\) buzz\(RideService\.this\);\s*\/\/[^\n]*\n\s*core\.queueAct\(a\)/.test(rsvc) && /private void startRide\(\) \{\s*\n\s*if \(!home\.hasRoute\(\) \|\| home\.riding\(\)\) return;\s*\n\s*RideService\.buzz\(this\)/.test(v) && !/performHapticFeedback/.test(v.slice(v.indexOf('private void rideSlot('), v.indexOf('private void rideSlot(') + 600)), '진동(s228): [경로 확정] 은 startRide 에서 · [탑승] 은 시트·알약·경로 카드·오버레이가 모두 지나는 ovHost.act(press) 에서 한 번만'); }
  });
  await t('역까지 이동 · 대기 알약 펼침(s229): 자바 쌍둥이 · 이탈 알림 버튼 · 이탈 대화상자 · 알약 자동 펼침', () => {
    const rsj = fs.readFileSync(N('RideStandbyJ.java'), 'utf8'), rc = fs.readFileSync(N('RideCore.java'), 'utf8'), rsv = fs.readFileSync(N('RideService.java'), 'utf8'), sa = fs.readFileSync(N('ShellActivity.java'), 'utf8'), ov = fs.readFileSync(N('RideOverlay.java'), 'utf8'), rl = fs.readFileSync(N('RideLocal.java'), 'utf8');
    assert.ok(/static Map<String, Object> dtTarget\(/.test(rsj) && /static Map<String, Object> detourQuery\(/.test(rsj) && /static void dtRebase\(/.test(rsj) && /static DtInfo dtTick\(/.test(rsj) && /"detour"\.equals\(a\)\) dtActStart/.test(rsj) && /static Map<String, Object> offOut\(/.test(rsj), '자바 쌍둥이에 역까지 이동이 있다');
    assert.ok(/RideStandbyJ\.detourQuery\(/.test(rl), '역에 닿은 걸음도 시각표를 한 번 읽는다(needsTable)');
    assert.ok(/"detour"\.equals\(a\)/.test(rc) && /offStn/.test(rc) && /ACT_DETOUR/.test(rsv) && /"역까지 이동"/.test(rsv) && /setNeutralButton\("역까지 이동"/.test(sa) && /RideService\.rsAct\("detour"\)/.test(sa), '이탈 알림 · 대화상자에 [역까지 이동]');
    assert.ok(/private boolean boardOpen\(\)/.test(ov) && /\|\| boardOpen\(\); \}/.test(ov) && /dismissedRsKey/.test(ov), '알약으로 접어 둬도 탑승·환승 때가 되면 저절로 펼친다');
  });
  await t('세부경로 줄(s135): 레일 · 현재위치 점 · 뱃지 · 펼침을 ScreenView 가 그리고 · 보이는 동안에만 다시 그린다 · 그릴 때 새 객체 없음', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/case ScreenCore\.K_TDROW: drawTdrow/.test(sv) && /tdDrawn/.test(sv) && /tdAct/.test(sv) && /System\.currentTimeMillis\(\)/.test(sv.slice(sv.indexOf('private void drawTdrow('), sv.indexOf('private String ellipsizeTd('))), '그리기 · 지금 시각으로 진행 비율');
    assert.ok(!/new Paint|new RectF|new Rect\(|new Path|new String|new int\[/.test(sv.slice(sv.indexOf('private void tdIcon('), sv.indexOf('private String ellipsizeTd('))), '그릴 때 새 객체 없음');
    assert.ok(/if \(tdAnim\) postInvalidateOnAnimation\(\);\s*else if \(tdAct && isShown\(\)\)/.test(sv) && /else if \(tdDrawn\) postInvalidateDelayed\(2000L\)/.test(sv), '펼침 움직임은 화면 박자 · 지금 가는 구간 점은 33ms(s239: 점 자리만) · 아니면 2초마다');
    assert.ok(/CAP = 2[456789]/.test(fs.readFileSync(N("ShellCore.java"), "utf8")) && /K_TDROW = 45/.test(sc) && /"tdrow"\.equals\(t\)/.test(sc), 'cap 21 · tdrow 파싱');
  });
  await t('세부경로 시트 웹 맞춤(s153): 머리(shd)·손잡이·× · 구간은 서버 없이 바로 펼침(▾ 0.2초) · 배경 0.82·탭바 위·끌어 닫기 120dp/.25초 · 확정 토스트·0.6초 뒤 닫힘·오버레이 안내 한 번', () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), hm = fs.readFileSync(N('HomeCore.java'), 'utf8');
    assert.ok(/K_SHD = 48/.test(sc) && /"shd"\.equals\(t\)/.test(sc) && /case ScreenCore\.K_SHD: drawShd/.test(sv) && /m\.kind == K_SHD\) return m\.sw > 0f/.test(sc), 'shd 노드: 파싱 · 배치 · 그리기 · × 자리만 눌림');
    assert.ok(/sc\.fl = /.test(sc) && /if \(lay\.fl\)/.test(sv), '아래 고정 줄 맨 위 선은 엔진이 끌 수 있다(fl)');
    const td = sv.slice(sv.indexOf('private void toggleTd('), sv.indexOf('private void toggleOpen('));
    assert.ok(/openKey = "td:" \+ b/.test(td) && /relayout\(\)/.test(td) && /listener\.onSet\(a, !wasOn\)/.test(td) && !/listener\.onAction/.test(td) && /K_TDROW && pi\.key\.length\(\) > 0\) toggleTd\(pi\)/.test(sv), '구간 펼침: 서버 왕복 없이 바로 다시 배치 · 알림은 onSet');
    const dt = sv.slice(sv.indexOf('private void drawTdrow('), sv.indexOf('private String ellipsizeTd('));
    assert.ok(/cv\.rotate\(ang, it\.ix, it\.iy\)/.test(dt) && /\/ 200f/.test(dt) && /final String bt = ellipsizeTd/.test(dt) && dt.indexOf('final String bt = ellipsizeTd') < dt.indexOf('setText(ScreenCore.TD_BADGE_TXT'), '▾ 는 0.2초 돌고 · 뱃지 글은 색을 정하기 전에 줄여서 보인다');
    const op = v.slice(v.indexOf('private void openDetailSheet()'), v.indexOf('private void loadDetail()'));
    assert.ok(/setBackgroundColor\(0xD1000000\)/.test(op) && !/FLAG_DIM_BEHIND\);\s*\n\s*w\.setDimAmount/.test(op) && /520f \* dpr/.test(op) && /20f \* dpr/.test(op) && /tabs\.getLocationOnScreen/.test(op) && /120f \* dpr/.test(op) && /PathInterpolator\(0\.25f, 0\.1f, 0\.25f, 1f\)/.test(op) && /setDuration\(250L\)/.test(op) && /root\.setOnClickListener/.test(op) && /경로를 불러오는 중/.test(op), '웹 틀: 어둡기 .82 · 너비 520 · 위 모서리 20 · 탭바 위 · 끌어 닫기 120dp .25초 ease · 바깥 누르면 닫힘 · 불러오는 중 글');
    assert.ok(/HomeCore\.optName\(home\.resTab\) \+ " 경로로 확정했어요"/.test(v) && /postDelayed\([\s\S]{0,160}closeSheet\(\)[\s\S]{0,40}600L/.test(v) && /ovlHintOnce\(\)/.test(v) && /RideOverlay\.supported\(\) && !RideOverlay\.allowed\(this\)/.test(v) && /optName\(String tab\)/.test(hm), '확정: 토스트(옵션 이름) · 초록 단추 다시 받기 · 0.6초 뒤 닫힘 · 오버레이 권한 안내는 한 번만');
  });
  await t('홈·시간표·버스 보정(s150): 단추 스피너는 spin 만 · 경로 찾는 동안만 · 시간표 머리 놀이터가 스크롤을 따라감 · 다음 열차 줄로 한 번 내려감 · 위치는 저장값→마지막 위치→새 위치', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), hm = fs.readFileSync(N('HomeCore.java'), 'utf8');
    assert.ok(/boolean spinOn = \(it\.spin && it\.on\)/.test(sv) && /if \(spinOn && it\.sw/.test(sv) && !/if \(busy && it\.sw/.test(sv), '흐린 단추(dim)는 돌지 않고 spin 일 때만 돈다');
    assert.ok(/n\.spin = optBool\(m, "spin"/.test(sc) && /public volatile boolean routing/.test(hm) && /\\"rs\\":/.test(hm), '엔진의 spin · 앱의 경로 찾는 중(rs) 사실');
    assert.ok(/home\.routing = true;/.test(v) && /home\.routing = false;/.test(v), '경로를 찾는 동안만 켜지고 끝나면 꺼진다');
    assert.ok(/setScrollHook\(new Runnable/.test(v) && /setTranslationY\(playScrollY > 0f \? -sv\.scrollPos\(\) \* dpr : 0f\)/.test(v) && /scrollHook != null && scrollY != hookY/.test(sv), '시간표 머리 놀이터가 스크롤과 함께 움직인다');
    assert.ok(/private void applyFocus\(\)/.test(sv) && /fcDone/.test(sv) && /optStr\(m, "fc"/.test(sc), '엔진이 표시한 줄(fc)로 새 열쇠일 때 한 번 스크롤');
    assert.ok(/private void hcFixFrom\(/.test(v) && /lastLocFresh\(store, 6L \* 3600000L/.test(v) && /locf\.lastKnown\(lkMs/.test(v) && /staleCards/.test(v), '위치 3단(저장값 → 기기가 아는 위치 → 새 위치) · 지난 홈 카드를 먼저 그림(SWR)');
  });
  await t('탭 이동·버스 복귀(s151): 탭 막대는 10분 안이면 다시 안 받음 · 새 화면이 살짝 떠올라 자리잡음 · 버스 탭 복귀는 도착정보만 조용히 · 새 버스 줄은 스프링', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/tabsAt\.get\(ck\)/.test(v) && /< 600000L\) return;/.test(v), '하단 탭 막대 재요청 생략');
    assert.ok(/private void tabSettle\(\)/.test(v) && /loadSlot\(i, false\);\s*tabSettle\(\);/.test(v), '탭 전환 정착 연출');
    assert.ok(/private boolean busReturnQuiet\(\)/.test(v) && /keep && !keep0 && busReturnQuiet\(\)/.test(v) && /map\.speculativeNeed\(\)\.isEmpty\(\)/.test(v), '버스 탭 복귀: 정류장 · 엔진 왕복 없이 도착정보만');
    assert.ok(/private static float spring\(float f\)/.test(sv) && /ROW_SPRING_MS/.test(sv) && /spring\(f\)/.test(sv), '새 버스 줄 스프링');
  });
  await t('역 시트·맛집·전환(s152): 시트는 내용이 찬 채 올라옴 · 위로 쓸면 시간표/아래로 쓸면 닫힘(시간표 맨 위 포함) · 맛집 원자료는 병렬·서버 먼저 · 전환 곡선', async () => {
    const v = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/stnCache\.get\(json\)/.test(v) && /private void stnCachePut/.test(v) && /main\.postDelayed\(startSlide, 450L\)/.test(v), '역 시트: 본 역은 먼저 채우고, 처음 보는 역은 내용이 올 때까지 잠깐 기다렸다 올린다');
    assert.ok(/tt && top0 && dy > 0f/.test(v) && /curH - from >= 28f \* dpr/.test(v) && /ty >= \(tt \? 56f : 40f\) \* dpr/.test(v), '시간표 맨 위에서 아래로 끌면 닫힘 · 위로 끌면 시간표(손가락을 따라가다 놓으면 마무리)');
    assert.ok(/private void foodStage\(/.test(v) && /if \(food\.ctr != null && food\.needData\(\)\) fetchFoodData\(my, v\);/.test(v) && /FoodCore\.parseData\(sbody, new ArrayList<String>\(\)\)/.test(v), '맛집: 중심을 알면 엔진 왕복과 동시에 · 서버 가게 먼저 그린 뒤 공공데이터까지');
    assert.ok(/PathInterpolator\(0\.32f, 0\.72f, 0f, 1f\)/.test(v) && /ValueAnimator\.ofInt\(a, b\)/.test(v), '아이폰 곡선 · 시간표 시트가 자란다');
  });
  await t('순수 네이티브 프로젝트: 소스는 native/shell 뿐 · 매니페스트에 ShellActivity 가 런처 · 웹뷰/Capacitor 흔적 없음', async () => {
    const g = fs.readFileSync(path.join(ROOT, 'shell-android', 'app', 'build.gradle'), 'utf8');
    assert.ok(/srcDirs = \['\.\.\/\.\.\/native\/shell'\]/.test(g), '소스 경로');
    assert.ok(/org\.maplibre\.gl:android-sdk:\d+\.\d+\.\d+/.test(g) && !/webkit|androidx\.webkit|cordova|capacitor/i.test(g), '지도는 MapLibre Native 하나만 더한다(웹 부품 없음)');
    const vm = fs.readFileSync(N('VecMap.java'), 'utf8');
    assert.ok(/tiles\.openfreemap\.org\/styles\/liberty/.test(vm) && /textureMode\(true\)/.test(vm) && /giveUp/.test(vm), '웹과 같은 Liberty 스타일 · 못 받으면 타일 그림으로 남는다');
    const m = fs.readFileSync(path.join(ROOT, 'shell-android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    assert.ok(/\.ShellActivity/.test(m) && /android\.intent\.category\.LAUNCHER/.test(m), '런처');
    const y = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'build-shell.yml'), 'utf8');
    assert.ok(/shell_native\.test\.js/.test(y) && /assembleRelease/.test(y) && /assembleDebug/.test(y) && /Bundle Noto Sans KR/.test(y), '워크플로');
    // s580: 길동무영상(VideoPane) 만 유튜브 공식 플레이어를 띄우려고 WebView 하나를 쓴다(앱 화면은 여전히 순수 네이티브 — 웹 앱 껍데기가 아니다).
    for (const x of walk(path.join(ROOT, 'native', 'shell'), '.java')) { if (path.basename(x) === 'VideoPane.java') { const v = fs.readFileSync(x, 'utf8'); assert.ok(!/capacitor|BridgeActivity|webDir|addJavascriptInterface|loadUrl\(/i.test(v) && (v.match(/loadDataWithBaseURL\(/g) || []).length === 1 && /loadDataWithBaseURL\(VideoCore\.ORIGIN \+ "\/", VideoCore\.html\(/.test(v), '영상 칸 WebView 는 유튜브 플레이어 한 장만'); } }
    for (const f of [g, m, y].concat(walk(path.join(ROOT, 'native', 'shell'), '.java').filter(x => path.basename(x) !== 'VideoPane.java').map(x => fs.readFileSync(x, 'utf8')))) assert.ok(!/capacitor|WebView|BridgeActivity|webDir/i.test(f), '웹 흔적');
    assert.ok(!fs.existsSync(path.join(ROOT, 'www')), 'www 폴더가 없어야 한다(웹 기준본은 ios-reference/)');
  });
  await t('노선 알약 숫자 동그라미(s138): 엔진이 알약 + 숫자를 주고 · 앱은 색 알약 안에 반투명 동그라미를 그린다 · 그릴 때 새 객체 없음', () => {
    const sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/K_LPILL = 46/.test(sc) && /"lpills"\.equals\(t\)/.test(sc) && /"lpills"\.equals\(n\.t\)/.test(sc), '파싱 · 배치');
    const d = sv.slice(sv.indexOf('private void drawLpill('), sv.indexOf('private void drawPill('));
    assert.ok(/case ScreenCore\.K_LPILL: drawLpill/.test(sv) && /0x47FFFFFF/.test(d) && /drawCircle/.test(d) && /it\.t1\.length\(\) > 0/.test(d), '그리기 · 동그라미 알파 .28');
    assert.ok(!/new Paint|new RectF|new Rect\(|new Path|new int\[|new String/.test(d), '그릴 때 새 객체 없음');
  });
  await t('역 팝업 위로 끌면 시간표 · 아래로 끌면 닫힘(s140): 박스가 끌기가 확정된 순간에만 가로채고 한 번만 반응한다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), d = a.slice(a.indexOf('private android.view.View stnSheetBox('), a.indexOf('private void mapSheetAct('));
    assert.ok(/onInterceptTouchEvent/.test(d) && /10f \* dpr/.test(d) && /Math\.abs\(dy\) > Math\.abs\(dx\) \* 1\.2f/.test(d) && /openTimetable\(curH,/.test(d) && /setTranslationY\(Math\.max\(0f, d\)\)/.test(d), '위/아래 끌기 규칙(10dp · 1.2배) + 손가락을 따라가기(창 높이 · 창 이동)');
    assert.ok(/ShellCore\.S_MAPSTN\.equals\(sheetName\)/.test(d) && /fired = true/.test(d) && /return false;/.test(d), '역 팝업일 때만 · 한 번만 · 평소엔 가로채지 않는다');
  });
  await t('시간표를 내려 놓으면 그 높이에서 그대로 내려가 닫힌다(s208 — 역 팝업이 다시 올라오지 않는다) · 지도는 시트가 덮은 만큼을 빼고 역을 맞춤(s155)', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), m = fs.readFileSync(N('MetroMapView.java'), 'utf8');
    assert.ok(!/backToStation|stationNow|swapOff/.test(a), 's208: 시간표를 내리다 역 팝업으로 바뀌어 다시 올라오는 길을 없앴다');
    const rel = a.slice(a.indexOf('boolean tt = ShellCore.S_MAPTT.equals(sheetName);'), a.indexOf('private void mapSheetAct('));
    assert.ok(/if \(!cancel && \(ty >= \(tt \? 56f : 40f\) \* dpr \|\| vy > 600f \* dpr\)\) \{[\s\S]*translationY\(dv\.getHeight\(\) \+ 40f \* dpr\)[\s\S]*closeSheet\(\)/.test(rel), '놓은 자리(ty)에서 그대로 아래로 내려가 닫는다(올라가지 않는다)');
    assert.ok(/public void setCover\(float px\)/.test(m) && /cam\.viewH - cover - m/.test(m) && /\(cam\.viewH - cover\) \/ 2f/.test(m), '지도: 덮인 높이를 뺀 영역에 역을 맞춘다');
    assert.ok(/mapView\.setCover\(hpx\)/.test(a) && /mapView\.setCover\(to\)/.test(a) && /mapView\.setCover\(0f\)/.test(a), '열 때 · 시간표로 커질 때 · 닫을 때 덮개 높이');
  });
  await t('실기기 3건(s156): 시트는 아무 데나 잡고 끌어도 · 버스 탭 즉시 뼈대 + 90초 SWR · 노선 상세 · 도착정보 자동 재시도', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/!parentMayIntercept && getParent\(\) != null\) getParent\(\)\.requestDisallowInterceptTouchEvent\(true\)/.test(sv) && /public void setParentIntercept\(boolean on\)/.test(sv), '화면 뷰가 부모의 가로채기를 막지 않을 수 있다');
    assert.ok((a.match(/sv\.setParentIntercept\(true\)/g) || []).length >= 2, '역 시트 · 세부경로 시트는 가로채기를 허용');
    assert.ok(/atTop = e\.getY\(\) < 64f \* dpr \|\| sv\.scrollPos\(\) <= 0\.5f/.test(a), '세부경로: 목록이 맨 위면 어디를 잡아도 아래로 끌어 닫는다');
    assert.ok(/if \(!shown\) showSkeleton\(body, ShellCore\.S_MAPB\);\s*\/\/[^\n]*\n\s*syncMapView\(\);/.test(a) && /view = "bus"\.equals\(mode\(\)\) \? "bus" : ""/.test(mc), '탭을 누르면 뼈대 · 노선도 뷰는 바로 내림');
    assert.ok(/brRetryN < 3/.test(a) && /busRetryN < 3/.test(a) && /busBadFetch = badN/.test(a), '노선 상세 · 도착정보는 비면 세 번까지 조용히 다시');
  });
  await t('실기기 4건(s157): 경로 카드 안 타임라인(가로 밀림 · 내 위치 점) · 시간표를 내리면 그 높이에서 역 팝업 재생성 · 정류장 도착정보 병렬 · 먼저 온 곳부터', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/if \("trk"\.equals\(n\.t\)\) \{\s*\/\/[^\n]*\n[\s\S]{0,700}?float tx = ox/.test(sc) && /it\.band = true; it\.cl = x0; it\.cr = x0 \+ width/.test(sc) && /L\.mkBody = true/.test(sc), '본문(카드) 안 타임라인 칸을 배치한다(예전엔 통째로 빠졌다)');
    assert.ok(/mode = 8/.test(sv) && /bandX = ScreenCore\.clamp\(bandX - dx \/ dpr, lay\.bandMax\(\)\)/.test(sv) && /cv\.clipRect\(bit\.cl, bit\.y - 4f, bit\.cr/.test(sv) && /pulsing = lay\.mkBody \? pulsingB : drawMk/.test(sv), '그 줄만 가로로 밀고(세로로 쓸면 목록) 틀 안에 자르고 마커도 같이 민다');
    assert.ok(!/private boolean stationNow\(/.test(a), 's208: 끄는 도중 역 팝업으로 바꿔치기하지 않는다(손가락 따라 내려가다 놓으면 닫힘)');
    assert.ok(/private void busPaint\(/.test(a) && /fetchBusNeed\(v, keep, round, my, shownNow && !busRefreshing\)/.test(a) && /if \(partial && body\.length\(\) > 0\) main\.post/.test(a) && /MapCore\.busGet\(need\.get\(k\)\[0\], need\.get\(k\)\[1\], 8000, 5000\)/.test(a), '정류장 도착정보는 병렬로 받아 먼저 온 곳부터 그리고 빈 응답은 0.3초 뒤 다시');
  });
  await t('실기기 3건(s158): 키보드는 화면을 누르지 않고 · 칩 전환은 캐시로 바로 · 버스 카드는 첫 정류장부터 스프링', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), h = fs.readFileSync(N('HomeCore.java'), 'utf8');
    const man = fs.readFileSync(path.join(ROOT, 'shell-android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    assert.ok(/windowSoftInputMode="adjustPan"/.test(man) && /private void applyIme\(\)/.test(a) && /SOFT_INPUT_ADJUST_PAN/.test(a) && /onInputFocus\(boolean on\) \{ if \(on\) applyIme\(\); if \(ShellCore\.S_SETTINGS\.equals\(screenName\(\)\) \|\| kbEdit\) settingsKb\(on\); \}/.test(a), '키보드: 화면은 그대로(adjustPan), 채팅 입력줄만 줄인다(s346: 설정 화면 글자 칸만 예외로 줄이고 접는다)');
    assert.ok(/public void touch\(\) \{ resRev\+\+; dataRev\+\+; \}/.test(h) && /resultRequestTab\(/.test(h) && /case HomeCore\.R_RESULT: homeChip = true; reloadHome\(\)/.test(a), '칩: 경로 자료가 바뀔 때만 dataRev 가 오른다(칩만 바꿔도 캐시 열쇠는 그대로)');
    assert.ok(/private String resGet\(String k\)/.test(a) && /home\.dataRev \+ ":" \+ home\.resTab/.test(a) && /"shell-warm-res"/.test(a) && /cachedHome = chip \? lruGet\(homeCache, ShellCore\.homeKey\(json\)\)/.test(a) && /for \(String tb : home\.resHas\.isEmpty\(\) \? java\.util\.Arrays\.asList\(HomeCore\.RTABS\)/.test(a), '칩: 다른 탭 결과를 뒤에서 미리 받아 두고(s311: 요청 하나에 alts 로 묶어) 칩을 누르면 서버 없이 바로 그린다');
    assert.ok(/CARD_STAGGER_MS \* Math\.min\(order, 8\)/.test(sv) && /dy = f <= 0f \? -18f : -18f \* \(1f - spring\(f\)\)/.test(sv) && /cardLn\.put\(it\.key, it\.ln\)/.test(sv), '버스: 정류장 카드가 첫 번째부터 차례로 위에서 스프링으로 내려앉는다(다시 그려도 멈추지 않는다)');
    assert.ok(/private void warmBus\(final double la, final double lo\)/.test(a) && /json\.equals\(warmBusJson\)/.test(a) && /warmBus\(l\.getLatitude\(\), l\.getLongitude\(\)\)/.test(a), '버스: 위치를 잡는 순간 정류장 화면을 미리 받아 둔다(요청이 같을 때만 쓴다)');
  });
  await t('앱 크기(s138): 64비트 한 가지 · 한국어·영어만 · 릴리스에서 라이브러리 코드 줄이기 · 실패하면 디버그로 대신', () => {
    const g = fs.readFileSync(path.join(ROOT, 'shell-android', 'app', 'build.gradle'), 'utf8');
    assert.ok(/abiFilters 'arm64-v8a' \}/.test(g) && !/armeabi/.test(g), '지도 엔진 네이티브 라이브러리는 64비트만');
    assert.ok(/resConfigs 'ko', 'en'/.test(g) && /minifyEnabled true/.test(g) && /proguard-rules\.pro/.test(g) && /signingConfigs\.debug/.test(g) && /GDM_KEYSTORE/.test(g), '글 두 가지 · R8 · 서명(업로드 키가 없으면 설치용 디버그 키)');
    const pr = fs.readFileSync(path.join(ROOT, 'shell-android', 'app', 'proguard-rules.pro'), 'utf8');
    assert.ok(/-keep class com\.dullyyj\.subway\.\*\* \{ \*; \}/.test(pr), '우리 코드는 그대로(이름으로 찾는 위젯 글자·서비스 보호)');
    const y = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'build-shell.yml'), 'utf8');
    const ic = fs.readFileSync(path.join(ROOT, 'shell-android', 'app', 'src', 'main', 'res', 'mipmap-anydpi-v26', 'ic_launcher.xml'), 'utf8');
    assert.ok(/<inset android:drawable="@drawable\/ic_launcher_fg" android:inset="8\.6%"/.test(ic), '앱 아이콘 그림은 안전 영역 안으로(너무 커 보이지 않게)');
    assert.ok(/assembleRelease[\s\S]*assembleDebug/.test(y) && /apk\/release\/\*\.apk/.test(y) && /apk\/debug\/\*\.apk/.test(y), '릴리스 먼저 · 실패하면 디버그 · 둘 다 올림 대상');
  });
  await t('캐릭터 놀이터(s141): 계산(PlayCore)은 JVM 에서 통과 · 안드로이드 없이 순수 · 시계/무작위는 밖에서 받는다', async () => {
    const o = fs.mkdtempSync(path.join(os.tmpdir(), 'playjvm-'));
    let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', o, N('RunnerCore.java'), N('PlayCore.java'), path.join(__dirname, 'java', 'PlayJvmTest.java')], { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stderr || '').slice(0, 1500));
    r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', o, 'com.dullyyj.subway.PlayJvmTest'], { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stdout || '').split('\n').filter(l => /^FAIL/.test(l)).join('\n') || r.stderr);
    assert.ok(/ALL OK/.test(r.stdout), r.stdout.slice(-300));
    const src = fs.readFileSync(N('PlayCore.java'), 'utf8');
    assert.ok(!/import\s+android\.|SystemClock|System\.currentTimeMillis|Math\.random/.test(src), '순수 자바(무작위는 Random 을 밖에서 받는다)');
  });
  await t('캐릭터 놀이터(s141): 그림(PlayView) — 30fps · 그릴 때 새 객체 없음 · 아틀라스는 뒤 스레드 · 안 보이면 멈춤 · 만져지지 않음', () => {
    const v = fs.readFileSync(N('PlayView.java'), 'utf8');
    const draw = v.slice(v.indexOf('protected void onDraw'), v.indexOf('private void cloud('));
    const rest = v.slice(v.indexOf('private void cloud('));
    assert.ok(!/\bnew\s+[A-Z]/.test(draw), 'onDraw/drawWorld 에 new: ' + (draw.match(/\bnew\s+[A-Z]\w*/) || [''])[0]);
    const body = rest.replace(/\/\/.*$/gm, '');
    const dd = body.slice(0, body.indexOf('private void drawActors(')) + body.slice(body.indexOf('private void drawActors('));
    assert.ok(!/\bnew\s+[A-Z]/.test(dd), '장식 · 캐릭터 그리기에 new: ' + (dd.match(/\bnew\s+[A-Z]\w*/) || [''])[0]);
    assert.ok(/acc >= 0\.030d/.test(v) && /postInvalidateDelayed\(26L\)/.test(v), '30fps (웹과 같다)');
    assert.ok(/new Thread\(/.test(v) && /shell-play-atlas/.test(v) && /createScaledBitmap/.test(v), '아틀라스는 뒤 스레드에서 한 번만 줄여 만든다');
    assert.ok(/onDetachedFromWindow\(\) \{ running = false/.test(v) && /onWindowVisibilityChanged/.test(v), '창이 떼어지거나 안 보이면 멈춘다');
    assert.ok(/setClickable\(false\)/.test(v) && /DST_IN/.test(v) && /saveLayer/.test(v), '만져지지 않는다 · 가장자리를 투명하게(DST_IN)');
    assert.ok(/RunnerArt\.warm/.test(v) && /dudung_intro/.test(v), '시트는 달리기 로딩과 같은 RunnerArt');
  });
  await t('캐릭터 놀이터(s141): 연결 — 팝업 이름 옆 · 시간표 제목 옆 · 팝업→시간표는 같은 장면 이어받기 · 닫으면 끝', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    const pp = a.slice(a.indexOf('private void playPlace('), a.indexOf('/** 웹 .nmp 역 팝업의 손잡이'));
    assert.ok(/PlayCore\.popupHost\(/.test(pp) && /PlayCore\.ttHost\(/.test(pp) && /playAnchor\(tt \? ScreenCore\.K_BAR : ScreenCore\.K_TEXT\)/.test(pp), '칸 위치: 팝업 이름 · 시간표 제목');
    assert.ok(/tt \? pv\.snap\(\) : null/.test(pp) && /pv\.begin\(/.test(pp) && /pv\.end\(\)/.test(pp), '시간표로 올라오면 팝업의 장면을 이어받고 · 칸이 없으면 놓지 않는다');
    assert.ok(/ANIMATOR_DURATION_SCALE/.test(pp), '동작 줄이기면 한 장면만');
    assert.ok(/map\.onStn\(txt\);[\s\S]{0,120}playPlace\(\);/.test(a) && /map\.onTt\(txt\);[\s\S]{0,120}playPlace\(\);/.test(a), '팝업 · 시간표 화면이 올라온 뒤 놓는다');
    assert.ok(/private void closeSheet\(\) \{[^\n]*playView\.end\(\)/.test(a), '시트가 닫히면 놀이터도 끝');
    assert.ok(/new PlayView\(this, dpr\)/.test(a), '역 팝업 박스에 얹는다');
    assert.ok(/public float\[\] playAnchor\(int kind\)/.test(sv), 'ScreenView 가 칸 자리를 알려 준다');
  });
  await t('s159: 버스 정보 몰래 갱신(busMove) · 1분 폴링 · 지도 vh 높이 · 이름 한 줄 · 칩 즉시 강조', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    const bm = a.slice(a.indexOf('private void busMove('), a.indexOf('private void busMove(') + 6000);
    assert.ok(/busShowing\(\)/.test(bm) && /stopCount\(\) > 0/.test(bm) && /new Thread\(/.test(bm) && /map\.addBusRes\(/.test(bm) && /present\(body, txt, true\)/.test(bm), '비우지 않고 뒤 스레드에서 받아 한 번에 바꿔 끼운다');
    assert.ok(/busMove\(ll\[0\], ll\[1\]\)/.test(a) && /busMove\(la, lo\);/.test(a), '위치가 바뀌면 busMove');
    assert.ok(/BUS_POLL_MS = 30000L/.test(a), '위치 재확인 30초에 한 번');
    assert.ok(/public String stopSig\(\)/.test(mc), '정류장 구성 서명');
    assert.ok(/hv = optNum\(m, "hv"/.test(sc) && /winH \* n\.hv \/ 100f/.test(sc) && /public static volatile float winH/.test(sc), '지도 높이는 창 높이 vh');
    assert.ok(/ScreenCore\.winH = /.test(sv), 'ScreenView 가 창 높이를 알려 준다');
    assert.ok(/pickRtab\(/.test(sv), '경로 방식 칩은 누르는 즉시 강조');
    assert.ok(/rtColor\(it, 0,/.test(sv) && /f \* \(2f - f\)/.test(sv) && /150f/.test(sv) && /rtAnim = false/.test(sv) && /rh\.tab\."\) \? 1\.5f/.test(sv), '칩 색은 0.15초 동안 섞인다(웹 transition .15s) · 테두리 1.5');
    assert.ok(/nameBot = TRK_NAME_H - c\.ipB/.test(sc) && /ellipsize\(c\.name\.replace/.test(sc), '타임라인 이름은 한 줄');
  });
  await t('s160: 도착정보 못 받은 곳은 비워 기기가 직접 받는다 · 처음 그리기는 서버 대기 짧게', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    const w = fs.readFileSync(path.join(__dirname, '..', 'engine', 'map-worker.js'), 'utf8');
    assert.ok(/public int svb = 300/.test(mc) && /\\"svb\\":" \+ svb/.test(mc), '요청에 svb(서버 대기 ms)');
    assert.ok(/map\.svb = busRefreshing \? 2500 : 300/.test(a) && /w\.svb = 2500/.test(a), '처음 그리기 300ms · 조용한 갱신 2500ms');
    assert.ok(/BUS_BASE = "https:\/\/gildongmu-bus\.phg0643\.workers\.dev"/.test(fs.readFileSync(N('ShellCore.java'), 'utf8')) && /ShellCore\.BUS_BASE \+ "\/tago\?url="/.test(mc), 's164: 버스 도착정보·정류장은 웹과 같은 버스 프록시(gildongmu-bus) — gentle-lab /tago 는 522');
    assert.ok(/HomeSearchCore\.busUrl\(HomeSearchCore\.BUS_BASE,/.test(a), 's164: 정류장 검색도 버스 프록시');
    assert.ok(/KEEP_OLD_MS = 45000L/.test(mc), '받아 둔 도착정보는 45초까지 둔다(앱은 판단하지 않는다 — 서버가 정한다)');
    assert.ok(/arrWave/.test(w) && /else if \(\/\^\[af\]\/\.test\(k\)\) failA\+\+;/.test(w) && /if \(arrWave\) \{ arrWaves\+\+; if \(!tUseful && mapSvHasUseful\(got\)\) tUseful = Date\.now\(\); if \(!svo \|\| earlyRet \|\| arrWaves >= MAPSV_SVO_WAVES/.test(w), '서버: 도착정보는 온 것만 싣고 못 받은 곳은 need 로 남긴다(예전 앱은 한 번만 · s462 새 앱 svo 는 시간이 남으면 같은 요청 안에서 최대 3바퀴)');
  });
  await t('s462: 3초 약속 — 경유노선(덤)은 화면을 막지 않고 · 새 요청 신호(svo) · 보조 길 0.9초 · 서버 캐시/먼저 도착정보', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8'), np = fs.readFileSync(N('NetPost.java'), 'utf8');
    const w = fs.readFileSync(path.join(__dirname, '..', 'engine', 'map-worker.js'), 'utf8'), b = fs.readFileSync(path.join(__dirname, '..', 'workers', 'src', 'bus.js'), 'utf8'), g = fs.readFileSync(path.join(__dirname, '..', 'workers', 'guarded', 'bus.js'), 'utf8');
    assert.ok(/public static boolean optionalKey\(String k\)/.test(mc) && /r\[0-9\]\{1,3\}/.test(mc) && /\[tu\]\[0-9\]\{1,2\}/.test(mc) && /if \(n == null \|\| !optionalKey\(n\[0\]\)\) return false;/.test(mc), '앱: 덤(경유노선 t·u 0~99 · 방면 r)만 남았으면 지금 그린다(좌표 정류장 100+ 는 아님)');
    assert.ok(/\\"svb\\":" \+ svb \+ ",\\"svo\\":1"/.test(mc), '앱: 요청에 svo:1 — 서버가 경유노선을 기다리지 않아도 된다는 신호');
    assert.ok(/map\.needOptionalOnly\(\)/.test(a), '앱: 덤만 남았으면 캐시 화면 위에도 새 도착정보를 바로 올린다');
    assert.ok(/HEDGE_LATE_MS = 900L/.test(np), '앱: 첫 길이 0.9초 안에 못 주면 다른 길(키 2개)도 같이');
    assert.ok(/function mapSvStaticCls\(url\)/.test(w) && /MAPSV_STATIC_OP = \/\\\/\(getSttnThrghRouteList\|getRouteAcctoThrghSttnList\|getCrdntPrxmtSttnList\)/.test(w) && /var sc = mapSvStaticCls\(raw\)/.test(w), '서버: 경유노선 · 노선 정류장 목록은 데이터센터 캐시(서버 받기 · /bus-tago 모두)');
    assert.ok(/function mapSvTier\(k\)/.test(w) && /MAPSV_CTX\.waitUntil\(Promise\.all\(lf\)/.test(w), '서버: 도착정보(core) 먼저 · 덤은 기다리지 않고 · 응답 뒤에도 받기는 이어 간다(waitUntil)');
    assert.ok(/isStaticPath\(p\)/.test(b) && /STATIC_TTL_SEC = 6 \* 3600/.test(b) && /HIT-S/.test(b) && b.replace(/\s+/g, ' ').indexOf('isStaticPath') >= 0 && g.indexOf('STATIC_TTL_SEC') >= 0, '버스 워커: 같은 정류장 경유노선 목록은 6시간(검증된 본문만 · 업스트림 엣지 캐시로는 굳히지 않는다) · 보호 래퍼에도 반영');
  });
  await t('s463: API 호출량 조절 — 호출 세기 · 하루 예산 조절기(70% saver · 90% critical) · 같은 데이터센터 도착정보 공유 · /bus-budget · 버스 서버도 같은 조절', () => {
    const R = (...x) => fs.readFileSync(path.join(__dirname, '..', ...x), 'utf8');
    const w = R('engine', 'map-worker.js'), b = R('workers', 'src', 'bus.js'), g = R('workers', 'guarded', 'bus.js'), r2 = R('engine', 'route-v2-worker.ascii.js');
    assert.ok(/MAPSV_LIMIT_DEF = \{ tago: 500000, seoul: 10000 \}/.test(w) && /MAPSV_BUD_SAVER = 0\.7, MAPSV_BUD_CRIT = 0\.9/.test(w) && /MAPSV_ARR_TTL = \{ normal: 5000, saver: 9000, critical: 15000 \}/.test(w), '서버: 한도(TAGO 50만 · 서울 1만) · 70%/90% · 도착정보 기억 5 · 9 · 15초(15초를 넘기지 않는다)');
    assert.ok(/function mapSvBudRefresh\(env, force\)/.test(w) && /SELECT k, n FROM live_usage WHERE day = \?/.test(w) && /MAPSV_CTX\.waitUntil\(run\)/.test(w), '서버: 사용량은 뒤에서 1분에 한 번만 읽는다(요청을 막지 않는다)');
    assert.ok(/MAPSV_OPS_SOFT = 32/.test(w) && /ops\.n >= MAPSV_OPS_SOFT/.test(w), '서버: 무료 요금제 하위 요청 50개 한도를 넘기지 않게 한 요청 안에서 세어 공유 캐시를 건너뛴다');
    assert.ok(/mapSvUse\(af \? 'map\.arr\.' \+ af/.test(w) && /map\.hedge/.test(w) && /map\.arr\.saved/.test(w) && (w.match(/mapSvUse\('map\.arr\.saved'\)/g) || []).length >= 3, '서버: 나간 호출 · 헤지 · 아낀 호출을 live_usage 에 센다(예전엔 이 길 호출이 아예 안 세어졌다)');
    assert.ok(/X-Bus-Mode/.test(w) && /async function handleBusBudget\(request, env\)/.test(w) && /probe/.test(w), '서버: 응답 머리 X-Bus-Mode · /bus-budget 진단 · 요금제 확인(probe)');
    assert.ok(/ENGINE_VERSION = "route-v2-2026-1[12]-[0-3][0-9]s(?:4(?:6[3-9]|[7-9]\d)|[5-9]\d\d)"/.test(r2) && /url\.pathname === "\/bus-budget"\) return handleBusBudget\(request, env\)/.test(r2) && r2.indexOf('function mapSvBudEval') > 0, 'route-v2 번들: 버전 s463 · /bus-budget 길 · 새 코드 포함');
    assert.ok(/BUD_LIMIT = \{ tago: 500000, seoul: 10000 \}/.test(b) && /budRefresh\(env\);/.test(b) && /function budTtl\(fam\)/.test(b) && g.indexOf('function budTtl') >= 0 && /budget: \{ modes: BUD\.modes/.test(b), '버스 서버: 같은 하루 예산 조절(TAGO 10→12→15초 · 서울 15→20→25초) · /usage.json 에 모드');
  });
  await t('s464: 첫 도착정보 3초 — 서버 조기 반환 · 정류장만 먼저 요청은 도착정보를 안 받는다 · 가까운 셋 이중 요청 · 0건 재시도 · 오류 본문 제거 · 앱은 받은 만큼 바로 그리고 느리면 직접 한 번 더', () => {
    const R = (...x) => fs.readFileSync(path.join(__dirname, '..', ...x), 'utf8');
    const w = R('engine', 'map-worker.js'), a = R('native', 'shell', 'ShellActivity.java'), r2 = R('engine', 'route-v2-worker.ascii.js');
    assert.ok(/MAPSV_EARLY_GRACE_MS = 400, MAPSV_EARLY_MIN_MS = 600/.test(w) && /why === 'first'/.test(w) && /return early;/.test(w) && /earlyRet = await mapSvArrWait\(/.test(w), '서버: 쓸 만한 첫 도착정보가 오면 0.4초(받기 시작 0.6초 이후)만 더 기다리고 돌려준다 · 추가 바퀴는 건너뛴다');
    assert.ok(/var stopsOnly = svo && budget <= MAPSV_ARR_MIN && !\(res\.tp \|\| res\.gg \|\| res\.tn \|\| res\.d1\)/.test(w) && /if \(stopsOnly && arrWave\) break;/.test(w), '서버: 정류장만 먼저(svb 300 · 정류장 본문 없음) 요청은 도착정보를 받지 않는다');
    assert.ok(/MAPSV_NEAR_GAP = 0/.test(w) && /\/\^\[af\]\[0-2\]\$\/\.test\(String\(k\)\)/.test(w) && /bm === 'normal'/.test(w), '서버: 가까운 셋(a0~a2)은 normal 모드에서 두 길을 동시에');
    assert.ok(/map\.empty\.retry/.test(w) && /bf2\.nf = 1/.test(w) && /!bf\.pin && Date\.now\(\) - tSv < 1500/.test(w) && /function mapSvSalvage\(cap, body, err\)/.test(w) && /lastErr: MAPSV_ERR/.test(w), '서버: 정류장 0건은 캐시 건너뛰고 한 번 더 · 엔진을 터뜨린 본문 하나만 빼고 다시 · 마지막 오류는 /bus-budget lastErr');
    assert.ok(/private void mapBodyApply\([^)]*final boolean deferNeed, final boolean progressive\)/.test(a) && /round >= MapCore\.BUS_ROUNDS \|\| progressive \|\|/.test(a), '앱: 정류장만 먼저 그린 위에는 받은 도착정보부터 바로 채워 그린다(가장 느린 한 곳을 기다리지 않는다)');
    assert.ok(/private void busEarly\(final ScreenView v, final int my, final boolean\[\] st\)/.test(a) && /n\[0\]\.matches\("a\[0-2\]"\)/.test(a) && /\}, 700L\);/.test(a) && /busEarly\(v, my, st\)/.test(a) && /map\.addBusRes\(n\[0\], got\);\s*busPaint\(v, my\);/.test(a), '앱: 전체 요청이 0.7초 안에 안 오면 가까운 3곳 도착정보를 기기가 직접 한 번 더 · 받은 본문은 엔진이 그린다(busPaint)');
    assert.ok(/ENGINE_VERSION = "route-v2-2026-1[12]-[0-3][0-9]s(?:4(?:6[4-9]|[7-9]\d)|[5-9]\d\d)"/.test(r2) && r2.indexOf('function mapSvSalvage') > 0 && r2.indexOf('MAPSV_EARLY_GRACE_MS') > 0, 'route-v2 번들: 버전 s464 · 새 코드 포함');
  });
  await t('s465: 서울 TOPIS 가 JSON 으로 와도 읽는다(사당 — 정류장 33곳을 놓쳐 찾지 못했어요) · 번들 포함 · 캐시 판정도 JSON 인정', () => {
    const r2 = fs.readFileSync(path.join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js'), 'utf8');
    assert.ok(/ENGINE_VERSION = "route-v2-2026-1[12]-[0-3][0-9]s(?:4(?:6[5-9]|[7-9]\d)|[5-9]\d\d)"/.test(r2), 'route-v2 번들: 버전 s465 이상');
    assert.ok(/function mapTopisItems\(text\)/.test(r2) && /function mapTopisVal\(item, tag\)/.test(r2) && /function mapTopisErr\(text\)/.test(r2) && /mapTopisItems\(text\)\.forEach/.test(r2), '번들: 정류장 · 도착정보 모두 JSON/XML 겸용 해석');
    assert.ok(!/mapXmlItems\(text, 'itemList'\)\.forEach/.test(r2.slice(r2.indexOf('function mapSeoulStops'), r2.indexOf('function mapTagoStops'))), 'mapSeoulStops 가 XML 만 읽지 않는다');
    assert.ok(/"itemList"\\s\*:\\s\*\[\\\[\{\]/.test(r2), '번들: 캐시 판정(tp · 도착)이 JSON itemList 도 정상으로 본다');
  });
  await t('s466: 병목 — 쓸 만한 도착정보를 받은 뒤 추가 바퀴는 합쳐서 0.7초 한도 · 진단(dbg=1 → info.svt) · 시험용 조절(tune: old · w2 · to · gap · near)은 dbg 일 때만', () => {
    const r2 = fs.readFileSync(path.join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js'), 'utf8');
    assert.ok(/ENGINE_VERSION = "route-v2-2026-1[12]-[0-3][0-9]s(?:4(?:6[6-9]|[7-9]\d)|[5-9]\d\d)"/.test(r2), 'route-v2 번들: 버전 s466 이상');
    assert.ok(/var MAPSV_W2_CAP_MS = 700;/.test(r2) && /function mapSvHasUseful\(got\)/.test(r2) && /tUseful \+ \(TUNE\.w2 !== undefined/.test(r2) && /if \(!tUseful && mapSvHasUseful\(got\)\) tUseful = Date\.now\(\);/.test(r2), '번들: 추가 바퀴 한도(W2)');
    assert.ok(/dbg = !!\(b && Number\(b\.dbg\) === 1\), TUNE = \(dbg && b\.tune/.test(r2) && /out\.info\.svt = \{ v: 1/.test(r2), '번들: 진단은 dbg=1 일 때만 · info.svt');
    assert.ok(/ops\.gap = Math\.max\(100/.test(r2) && /ops\.near = Math\.max\(0/.test(r2) && /\(ops && ops\.to\) \|\| 3000/.test(r2), '번들: 시험용 조절 범위 제한(to · gap · near)');
  });
  await t('s467: 멈춘 호출 끊기(취소 신호) · 대부분 끝났는데 몇 곳만 멈추면 1초에 일찍 응답 · 방향 이름(r)을 서버가 한 번에 받아 채우기', () => {
    const r2 = fs.readFileSync(path.join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js'), 'utf8');
    assert.ok(/ENGINE_VERSION = "route-v2-2026-1[12]-[0-3][0-9]s(?:4(?:6[7-9]|[7-9]\d)|[5-9]\d\d)"/.test(r2), 'route-v2 번들: 버전 s467 이상');
    assert.ok(/\(inner, signal\) => fetch\(inner \+ "&serviceKey=" \+ encodeURIComponent\(envKey\), signal \? \{ signal \} : void 0\)/.test(r2) && /new Request\("https:\/\/busapi\.internal\/tago\?url=" \+ encodeURIComponent\(inner \+ "&serviceKey="\), signal \? \{ signal \} : void 0\)/.test(r2), '번들: tagoAttempts 의 run 이 취소 신호를 받아 fetch 에 넘긴다(인자 없는 기존 호출은 그대로)');
    assert.ok(/new AbortController\(\)/.test(r2) && /o2\.ac\.abort\(\)/.test(r2) && /ac\.abort\(\)/.test(r2) && /att\(ac \? ac\.signal : undefined\)/.test(r2), '번들: 헤지에서 지는 시도 · 시간 제한을 넘긴 시도를 끊는다');
    assert.ok(/var MAPSV_SETTLE_MS = 1000, MAPSV_SETTLE_FRAC = 0\.75;/.test(r2) && /why === 'settled'/.test(r2) && /wi\.nosettle/.test(r2), '번들: 쓸 만한 도착정보 없이 core 75% 가 끝나고 1초가 지나면 일찍 돌려준다(tune.nosettle 로 끔)');
    assert.ok(/var MAPSV_NX_MS = 1800, MAPSV_NX_ROUNDS = 3, MAPSV_NX_MAX = 12;/.test(r2) && /async function mapSvNxFill\(/.test(r2) && /arrWaves === 0 && !stopsOnly && !TUNE\.nonx/.test(r2), '번들: 도착정보가 이미 있는 재요청에서만 서버가 r 목록을 받아 방향 이름을 채운다(첫 응답은 늦추지 않음 · tune.nonx 로 끔)');
  });
  await t('s468: 방향 이름 저장소(D1 bus_nx1) 읽기·쓰기 · 300m 안에 없으면 450m 까지', () => {
    const r2 = fs.readFileSync(path.join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js'), 'utf8');
    assert.ok(/ENGINE_VERSION = "route-v2-2026-1[12]-[0-3][0-9]s(?:4(?:6[89]|[7-9]\d)|[5-9]\d\d)"/.test(r2), 'route-v2 번들: 버전 s468 이상');
    assert.ok(/var MAPSV_NXDB_TBL = 'bus_nx1'/.test(r2) && /CREATE TABLE IF NOT EXISTS ' \+ MAPSV_NXDB_TBL/.test(r2) && /ON CONFLICT\(sid, k\) DO UPDATE SET v = excluded\.v, ts = excluded\.ts WHERE/.test(r2), '번들: 표를 스스로 만들고(IF NOT EXISTS) 같은 열쇠는 20일 안이면 덮어쓰지 않는 UPSERT');
    assert.ok(/async function mapSvNxLoad\(/.test(r2) && /var nxKick = function/.test(r2) && /await nxApply\(/.test(r2) && /TUNE\.nonxdb/.test(r2) && /mapSvNxSave\(env, out, nxs, ops\)/.test(r2), '번들: 정류장을 알게 되면 도착정보 받기와 나란히 읽어 첫 응답에 합친다(tune.nonxdb 로 끔) · 응답 뒤에서 저장');
    assert.ok(/var MAP_FAR_R = 450;/.test(r2) && /near = mapStopOrder\(s, MAP_FAR_R\)/.test(r2) && /300m \\uc548\\uc5d0 \\uc815\\ub958\\uc7a5\\uc774 \\uc5c6\\uc5b4/.test(r2), '번들: 300m 안에 정류장이 없으면 450m 안 가까운 정류장(안내 문구 포함)');
  });
  await t('s168: 옛 도착 숫자 없이 정류장 뼈대 먼저 · 도착정보만 곧장 · 사전 연결(Keep-Alive) · 해석은 IO 스레드', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), np = fs.readFileSync(N('NetPost.java'), 'utf8'), sc = fs.readFileSync(N('ShellCore.java'), 'utf8');
    assert.ok(/private void showSkeleton[\s\S]{0,1700}busSkelKey\(store\)/.test(a) && /bsk_cell/.test(a) && /stopsCell\(\)/.test(a), '버스 뼈대: 같은 동네(110m 칸)의 엔진이 그린 정류장 뼈대를 먼저 그린다');
    assert.ok(/saveBusSkeleton\(\)/.test(a) && /bodyRequest\(ShellCore\.CAP, ShellCore\.theme\(store\), true\)/.test(a), '정류장을 받은 뒤 도착정보 없는 화면을 엔진에게 받아 저장(백그라운드)');
    const f = a.slice(a.indexOf('private void loadMapBodyFast'), a.indexOf('private long preConnAt'));
    assert.ok(/if \(!keep\) map\.clearArrivals\(\)/.test(f) && /speculativeNeed\(\)/.test(f) && /fetchBusNeed\(v, keep, 0, \+\+seqMapB, true\)/.test(f) && /preconnectBus\(\)/.test(f), '콜드 스타트/탭 진입: 옛 도착정보 비우고 · 엔진 왕복 없이 도착정보만 곧장 받는다');
    assert.ok(/loadMapBodyFast\(body, shown\)/.test(a) && /loadMapBodyFast\(v, keep\); return; \}/.test(a), '탭 진입 두 길이 빠른 길을 쓴다');
    assert.ok(/NetPost\.get\(ShellCore\.BUS_BASE \+ "\/health"/.test(a) && /boolean reuse = false/.test(np) && /if \(c != null && !reuse\) c\.disconnect\(\)/.test(np), '사전 연결 + 연결 재사용(응답을 다 읽으면 끊지 않는다)');
    const bp = a.slice(a.indexOf('private void busPaint'), a.indexOf('private void fetchBusNeed'));
    assert.ok(/warm\(txt\)/.test(bp), '응답 해석은 IO 스레드(주 스레드는 그리기만)');
    assert.ok(/BUS_STALE_MS = BUS_FRESH_MS/.test(sc) && /busSkelKey\(Store st\)/.test(sc), '도착정보 화면 10분 · 뼈대 24시간');
  });
  await t('s169: 홈에서 시작해도 버스 탭을 미리 준비(연결 · 정류장 · 도착정보 주소 · 뼈대)', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const w = a.slice(a.indexOf('private void warmBusStructure'), a.indexOf('/** 켤 때: 권한이 이미 있으면'));
    assert.ok(/saveLoc\(Location l\)[^\n]*warmBusStructure\(/.test(a), '위치를 잡으면 버스 준비를 시작');
    assert.ok(/preconnectBus\(\)/.test(w) && /saveStopsCache\(\)/.test(w) && /rememberNeed\(arrNeed\)/.test(w) && /bodyRequest\(ShellCore\.CAP, theme, true\)/.test(w) && /store\.put\("bsk_cell", cell\)/.test(w), '연결 · 정류장 보관 · 도착정보 주소 기억 · 엔진이 그린 뼈대 저장');
    assert.ok(/"map"\.equals\(ShellCore\.currentTab\(store\)\)\) return/.test(w) && /600000L/.test(w) && /speculativeNeed\(\)\.isEmpty\(\)/.test(w), '버스 탭에선 하지 않고 · 10분에 한 번 · 이미 준비된 동네는 건너뜀');
    assert.ok(/main\.post\(new Runnable\(\) \{ @Override public void run\(\) \{ w\.saveStopsCache/.test(w) && /main\.post\(new Runnable\(\) \{ @Override public void run\(\) \{ store\.put\("bsk_cell"/.test(w), '저장소 쓰기는 주 스레드로');
    assert.ok(/^\s*preconnectBus\(\);\s+\/\/ 버스 서버 연결을 켜자마자/m.test(a), '켜자마자(홈에서도) 연결을 미리 맺는다');
  });
  await t('s170: 버스 공공 API 오류 봉투는 다시 묻고 · 동시 4곳 · 못 받으면 없음으로 굳히지 않는다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), np = fs.readFileSync(N('NetPost.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/Semaphore\(4\)/.test(np) && /OpenAPI_ServiceResponse/.test(np) && /public static Res getBus\(/.test(np) && /status == 200 \? -3/.test(np), '동시 4곳 · 오류 봉투 감지 · 못 받으면 -3');
    assert.ok(!/NetPost\.get\(u, a == 0 \? 5000/.test(a) && (a.match(/MapCore\.busGet\(/g) || []).length >= 5 && !/NetPost\.getBus\(/.test(a), '버스 받기는 모두 busGet(→getBus2→getBus) 로');
    assert.ok(/busRes\.remove\(k\); return;/.test(mc), '빈 본문은 없음으로 굳히지 않는다');
  });
  await t('s183: 도착정보가 비어 오면 다른 길로 다시 · 오버레이는 앱을 내렸을 때만(기본 꺼짐) + 경로 확정 때 허용 안내 · 확정 직후 탑승 시트 열기', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), np = fs.readFileSync(N('NetPost.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8'), rs = fs.readFileSync(N('RideService.java'), 'utf8');
    assert.ok(/public static boolean busEmpty\(/.test(np) && /public static Res getBusArr\(/.test(np) && /if \(arr\) return NetPost\.getBusArr\(/.test(mc) && /busBust\(useAlt \? alt : url, 1\)/.test(np), '도착정보: 비어 오면 다른 길 + 일회용 글자로 두 번 더');
    assert.ok(!/K_OVL, "0"\)\)/.test(a) && /ShellCore\.ovlOn\(/.test(rs), '오버레이 읽는 곳 모두 ovlOn');
    const f = a.slice(a.indexOf('private void ovlHintOnce()'), a.indexOf('private void restoreRideCard()'));
    assert.ok(/appFront/.test(rs) && /on = on && !appFront;/.test(rs) && /RideService\.setAppFront\(true\)/.test(a) && /RideService\.setAppFront\(false\)/.test(a), '오버레이 창은 앱이 화면에 있는 동안 숨긴다');
    assert.ok(/openSetPage\("askovl"\)/.test(f) && /ovlAskedRun/.test(f) && /RideService\.rsAct\("open"\)/.test(f) && /rsOpenSoon\(\);/.test(a), '확정하면 허용 안내(이번 실행 한 번) · 탑승 시트 열기');
  });
  await t('s184: 오버레이 웹 규칙 — 접힌 알약은 1정거장 전·새 추천에만 펼침(맨 위로 갔다 원위치) · 2정거장 전 알약 무지개 6초 · 추천 줄 오른쪽에서 1.15초 입장', () => {
    const o = fs.readFileSync(N('RideOverlay.java'), 'utf8'), oc = fs.readFileSync(N('OvCore.java'), 'utf8');
    assert.ok(/userPill && !wantOpen\(\)/.test(o) && /cur\.alert == 1 && cur\.alertAt != dismissedAlertAt\) \|\| \(cur\.row\.kind > 0 && cur\.row\.at != dismissedRecoAt/.test(o) && /dismissedRecoAt = cur\.row\.at/.test(o) && /dismissedAlertAt = cur\.alertAt/.test(o), '펼침 규칙(1정거장 전 · 새 추천, 접은 경고·추천은 다시 안 펼침)');
    assert.ok(/restoreX = lp\.x; restoreY = lp\.y; movedForAlert = true; lp\.x = 0; lp\.y = 0/.test(o) && /lp\.x = restoreX; lp\.y = restoreY; movedForAlert = false/.test(o), '펼쳐지면 맨 위로, 끝나면 원래 자리(가로·세로)');
    assert.ok(/border\.setMode\(v\.alert\);/.test(o) && /alert == 2 \? 6000L/.test(oc) && /alert == 1 \? 1100L/.test(oc) && /dp\(pill \? 15 : 14\)/.test(o), '알약 둘레 무지개 6초 · 반지름 15');
    assert.ok(/IN_MS = 1150L, TURN_MS = 300L/.test(o) && /cv\.translate\(\(1f - slide\) \* getWidth\(\), 0f\)/.test(o) && /cv\.scale\(-1f, 1f/.test(o) && /\? 183L : 110L/.test(o), '추천 줄 입장: 오른쪽에서 1.15초 감속 · 좌우 반전 · 5° · 0.3초 뒤 돌아섬 · 0.6배속');
  });
  await t('s198: 오버레이 웹 맞춤 — 엔진이 정한 진동(alertAt 새 경고에 한 번) · 위치·접힘 저장 · 알약 가로 이동 · 스프링 · 관성 스크롤 · 알약 글은 엔진 값', () => {
    const o = fs.readFileSync(N('RideOverlay.java'), 'utf8'), oc = fs.readFileSync(N('OvCore.java'), 'utf8');
    assert.ok(/v\.alert > 0 && v\.alertVibe && v\.alertAt > 0L && v\.alertAt != lastVibeAt && System\.currentTimeMillis\(\) - v\.alertAt < 20000L/.test(o) && /new long\[\] \{ 0, 300, 100, 300, 100, 300 \}/.test(o) && /new long\[\] \{ 0, 400, 150, 400 \}/.test(o), '진동: 엔진 alertVibe · 새 alertAt 한 번 · 웹과 같은 무늬');
    assert.ok(/PREF = "overlay_pos"/.test(o) && /putInt\("px", lp\.x\)/.test(o) && /putBoolean\("pill", v\)/.test(o) && /sp\.getBoolean\("pill"/.test(o) && /savePos\(\)/.test(o), '위치(y)·알약 가로(px)·접힘(pill) 저장');
    assert.ok(/if \(curPill\) lp\.x = startX \+ Math\.round\(mx\)/.test(o) && /OvershootInterpolator\(2\.4f\)/.test(o) && /startFling\(-vt\.getXVelocity\(\)/.test(o) && /setDuration\(380L\)/.test(o), '알약 가로 이동 · 스프링(520ms) · 관성 스크롤 · 380ms 되돌아오기');
    assert.ok(/pillTxt/.test(oc) && /v\.pillTxt\.length\(\) > 0\) return v\.pillTxt/.test(oc) && /alertVibe = Boolean\.TRUE\.equals/.test(oc), '알약 글 · 진동 신호는 엔진 값');
  });
  await t('s506 배터리: 오버레이는 화면 주사율로 계속 그리지 않고(약 15장/초) · 화면이 꺼지면 멈추고 · 상주 알림 · 위젯은 글이 바뀔 때만', () => {
    const o = fs.readFileSync(N('RideOverlay.java'), 'utf8'), rs = fs.readFileSync(N('RideService.java'), 'utf8');
    assert.ok(!/pulseAnim|pillAnim/.test(o), '무한 반복 애니메이터(맥박 · 알약)를 쓰지 않는다');
    assert.ok(/ANIM_MS = 66L, ANIM_IDLE_MS = 1000L, PULSE_MS = 650L/.test(o) && /ui\.postDelayed\(this, ANIM_MS\)/.test(o), '약 15장/초 박자');
    assert.ok(/if \(!pillBlink && !dot\) \{ animOn = false; return; \}/.test(o) && /ui\.removeCallbacks\(animTick\); animOn = false;/.test(o), '그릴 것이 없거나 창을 치우면 박자도 멈춘다');
    assert.ok((o.match(/if \(!screenOn\(\)\) \{/g) || []).length >= 3 && /pm\.isInteractive\(\)/.test(o), '맥박 · 깜박임 · 추천 줄: 화면이 꺼져 있으면 그리지 않는다');
    assert.ok(/IN_MS \+ TURN_MS \? 55L : 183L/.test(o), '추천 줄: 들어오는 동안만 18장/초');
    assert.ok(/updateOverlay\(\);\s*locForArrival\(\);/.test(rs) && /if \(arr && listening\) \{ unlisten\(\);/.test(rs) && /fail\(\) \{ if \(!stopped && listening\) listenLm\(lp\); \}/.test(rs), '도착하면 끝나기까지 남은 5분 동안 GPS 를 끈다(대체 GPS 도 다시 켜지 않는다)');
    assert.ok(/if \(k\.equals\(lastNote\)\) return;/.test(rs) && /if \(!wk\.equals\(lastWidget\)\)/.test(rs), '상주 알림 · 위젯 글이 그대로면 다시 보내지 않는다');
    // 맥박 곡선: 예전 ValueAnimator(0→1 650ms, REVERSE, 가속-감속)와 같은 값
    const pulseAt = now => { const ph = (now % 1300) / 650, tri = ph <= 1 ? ph : 2 - ph; return Math.cos((tri + 1) * Math.PI) / 2 + 0.5; };
    assert.ok(Math.abs(pulseAt(0)) < 1e-9 && Math.abs(pulseAt(650) - 1) < 1e-9 && Math.abs(pulseAt(1300)) < 1e-9 && Math.abs(pulseAt(325) - 0.5) < 1e-9, '0 → 1 → 0');
  });
  await t('s507: 경로 결과가 나오면 첫 버스 구간에 같은 곳으로 가는 번호가 여럿일 때 바로 고르기 창(엔진 view:res) — 고르면 그 버스로 경로 확정', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/resPickWarm\(body, key, rid\);/.test(a) && /if \(!resAsked\.add\(key\)\) return;/.test(a), '미리 받기(rideWarm)에서 경로 · 탭마다 한 번만 묻는다');
    assert.ok(/\+ ",\\"view\\":\\"res\\"(,\\"car\\":2)?\}"/.test(a) && /r\.body\.indexOf\("\\"ask\\":true"\) < 0\) return;/.test(a), '엔진에 view:res 를 실어 묻고 ask:true 일 때만 창');
    assert.ok(/!homeVisible\(\)\) return false;/.test(a) && /if \(!key\.equals\(rwWant\)\) return true;/.test(a) && /resAsked\.remove\(key\)/.test(a), '결과 화면이 그대로일 때만 · 못 띄우면 다음에 다시');
    assert.ok(/resPickKey = key; resPickMs = ms\.get\(ix\);[\s\S]{0,160}startRide\(\);/.test(a) && /if \(fresh && pk\.equals\(rwKeyOf\(rid, home\.resTab, off, pfl, ShellCore\.theme\(store\)\)\)\) \{ gxRide\(gxO, gxD\); rideStartPicked\(RideCore\.startBody\(ShellCore\.CAP, facts, off, pfl, pm, pn\), rid\); return; \}/.test(a), '고르면 권한 확인을 거쳐 그 버스(시각 · 번호)로 시작 — 다시 묻지 않는다');
  });
  await t('s508: 타임라인의 버스 타는 정류장 원을 1초 꾹 누르면 탈 버스 다시 고르기(엔진 view:lp) — 확정 전이면 그 버스로 경로 확정 · 안내 중이면 엔진 변경분을 바로 끼운다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), v = fs.readFileSync(N('ScreenView.java'), 'utf8'), rc = fs.readFileSync(N('RideCore.java'), 'utf8');
    assert.ok(/TRK_LP_MS = 1000L/.test(v) && /trkLpIt = \(!inHead && !inFoot && listener != null\) \? trkLpAt\(x, y\) : null;/.test(v) && /ui\.removeCallbacks\(lpRun\); ui\.removeCallbacks\(trkLpRun\); trkLpIt = null;/.test(v), '1초 꾹 누르기 · 손가락이 움직이면 취소');
    assert.ok(/it\.kind != ScreenCore\.K_TRK \|\| !it\.band \|\| it\.act2 == null/.test(v) && /float bx = x \+ bandX;/.test(v) && /mode = 4;[\s\S]{0,200}LONG_PRESS[\s\S]{0,60}listener\.onAction\(it\.act2\);/.test(v), '가로로 밀린 타임라인 칸을 찾고 진동 뒤 엔진이 준 행동을 보낸다');
    assert.ok(/a\.v\.startsWith\("bp\.lp\."\)\) \{ busRepick\(a\.v\); return; \}/.test(a) && /viewBody\(\(riding \|\| j > 0\) \? RideCore\.legBody\(/.test(a) && /"lp"\);/.test(a), '엔진에 view:lp 를 실어 묻는다(안내 중 · 갈아타는 버스는 leg)');
    assert.ok(/if \(riding\) \{\s*if \(RideService\.busSwap\(HomeSearchCore\.toJson\(p\), ms\.get\(ix\)\)\)/.test(a) && /repickKey = key; repickPatch = HomeSearchCore\.toJson\(p\);[\s\S]{0,120}startRide\(\);/.test(a) && /resPickKey = key; resPickMs = ms\.get\(ix\); resPickNo = no;[\s\S]{0,160}startRide\(\);/.test(a), '안내 중이면 바로 · 확정 전이면 확정하면서');
    assert.ok(/repickApply\(rid\);[^\n]*\n\s*RideService\.save\(ShellActivity\.this, ride\);/.test(a) && /if \(!ride\.swapNow\(p, m\)\)/.test(a) && /public boolean swapNow\(String patchJson, long pickMs\)/.test(rc), '확정할 때 고른 갈아탈 버스를 새 안내에 끼운다');
  });
  await t('s510: 경로 확정 전에만 잠깐 — 꾹 누르기 칸 점에 퍼지는 고리 + 말풍선(엔진 글 lpt · 경로마다 한 번 · 4.5초)', () => {
    const v = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/TIP_DELAY = 700L, TIP_MS = 4500L/.test(v) && /if \(tipSeen\.add\(lay\.bandSig\)\) tipT0 = now \+ TIP_DELAY;/.test(v) && /q\.act2 != null && q\.tipS\.length\(\) > 0/.test(v), '경로(타임라인 지문)마다 한 번 · 꾹 누르기 칸에 글이 있을 때만');
    assert.ok(/int ink = pal\[R_TEXT\], paper = pal\[R_CARD\];/.test(v) && /cv\.drawText\(it\.tipS,/.test(v) && /downT = 0L; tipIt = null;/.test(v), '테마 반전 말풍선(본문색 바탕 · 카드색 글) · 엔진 글 그대로 · 꾹 누르면 바로 닫힌다');
  });
  await t('s511: 출발점 꾹 누르기 → [차량 이동(경유지 선택)](엔진 buspick car:1) → 경유지 카드(/ride/carpick) → r.car 를 실어 경로 확정', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), rc = fs.readFileSync(N('RideCore.java'), 'utf8');
    assert.ok(/"car\.lp"\.equals\(a\.v\)\) \{ carAsk\(\); return; \}/.test(a) && /topAdd\(viewBody\(carStartBody\(\), "lp"\), "\\"car\\":1"\)/.test(a) && /"\/ride\/carpick"/.test(a), '출발점 꾹 → buspick(view lp · car 1) · 경유지 카드는 carpick');
    assert.ok(/if \("dl\.car"\.equals\(v\)\) \{ dlgPick = DLG_CAR; v = "dl\.ok"; \}/.test(a) && /if \(ix == DLG_CAR\) \{ carPick\(key, rid\); return; \}/.test(a), '[차량 이동] 단추 → 경유지 카드');
    assert.ok(/carKey = key; carI = idx\.get\(ix\);[\s\S]{0,200}startRide\(\);/.test(a) && /rideStartPicked\(RideCore\.withCar\(body, ci\), rid,/.test(a) && /public static String withCar\(String body, int carI\)/.test(rc), '고른 경유지를 r.car 로 실어 경로 확정');
  });
  await t('s512: 꾹 누르기 창을 결과가 뜰 때 미리 받아 1초에 바로 · 차량 이동 줄은 자동차 그림', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), v = fs.readFileSync(N('RsSheetView.java'), 'utf8');
    assert.ok(/lpWarm\(body, key, txt\.indexOf\("\\"bl\\":\{"\) >= 0\);/.test(a) && /LP_FRESH_MS = 25000L/.test(a) && /String pre = lpTake\(true, key\); if \(pre != null\) \{ carAskOpen\(pre, key, rid\); return; \}/.test(a) && /if \(!riding && j == 0\) \{ String pre = lpTake\(false, key\);/.test(a), '미리 받아 둔 답이면 바로 띄운다');
    assert.ok(/if \("car"\.equals\(v\.rsMode\)\) carGlyph\(/.test(v), '차량 이동 줄 자동차 그림');
  });
  await t('s513: 결과 화면 버스 창 · 첫 버스 정류장 꾹 누르기 창 맨 위에도 [차량 이동] (엔진 car:2) → 경유지 카드', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/",\\"view\\":\\"res\\",\\"car\\":2\}"/.test(a) && /String bb = topAdd\(viewBody\(body, "lp"\), "\\"car\\":2"\);/.test(a) && /final String body = \(!riding && j == 0\) \? topAdd\(body0, "\\"car\\":2"\) : body0;/.test(a), '결과 화면 · 첫 버스 꾹 누르기(미리 받기 포함)는 car:2');
    assert.ok((a.match(/if \(ix == DLG_CAR && [^\n]*\{ carPick\(key, rid\); return; \}/g) || []).length === 2, '두 창 모두 [차량 이동] → 경유지 카드');
  });
  await t('s184: 오버레이 카드가 화면 높이만큼 늘어나던 문제 — 테두리 뷰는 처음엔 숨기고 재는 동안 크기를 갖지 않는다', () => {
    const o = fs.readFileSync(N('RideOverlay.java'), 'utf8');
    assert.ok(/Border\(Context c\) \{\s*super\(c\);[^\n]*setVisibility\(View\.GONE\)/.test(o) && /MeasureSpec\.getMode\(ws\) == MeasureSpec\.EXACTLY \? MeasureSpec\.getSize\(ws\) : 0/.test(o), '테두리 뷰: 처음 숨김 + 재는 동안 0');
  });
  await t('s185: 탑승 시트 웹 숫자 맞춤 — 시트(탭 아래·탭이 같이 올라감) / 떠 있는 알약·되돌리기(탭 위) 두 뷰 · 0.46초 곡선 · 줄어들며 사라짐 · 끌어내리기', () => {
    const v = fs.readFileSync(N('RsSheetView.java'), 'utf8'), a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), c = fs.readFileSync(N('RsCore.java'), 'utf8');
    assert.ok(/H_BOARD = 83, H_UNDO = 53, H_PILL = 52/.test(c) && /BTN_H = 46f/.test(c) && /PILL_R = 14f/.test(c) && /Math\.max\(92f/.test(c), '웹 CSS 숫자(시트 83 · 단추 46 · 알약 38/14 · 단추 최소 92)');
    assert.ok(/new RsSheetView\(this, true\)/.test(a) && /new RsSheetView\(this, false\)/.test(a) && /rs\.setSibling\(tabs\)/.test(a) && /rsF\.setOv\(o\)/.test(a) && /holder\.addView\(rsF, new FrameLayout\.LayoutParams\([^)]*Gravity\.BOTTOM\)/.test(a) && a.indexOf('root.addView(tabs') < a.indexOf('root.addView(rs,'), '두 뷰: 알약은 본문 위에 떠서(자리 안 차지 · 뒤가 비침) · 시트는 탭 아래 · 시트가 탭을 올린다');
    assert.ok(/PathInterpolator\(0\.22f, 1f, 0\.36f, 1f\)/.test(v) && /RISE_MS = 460L, FADE_MS = 300L/.test(v) && /translationX\(w \* 0\.34f\)\.translationY\(hh \* 0\.64f\)\.scaleX\(0\.2f\)/.test(v) && /hh \* 1\.12f/.test(v) && /setStartDelay\(120L\)\.setDuration\(400L\)/.test(v) && /sibling\.animate\(\)\.translationY/.test(v), '올라옴 0.46초 · 닫힘은 오른쪽 아래로 0.2배 · 알약 0.12초 뒤 0.4초 · 탭 동행');
    assert.ok(/setTranslationY\(dy \* dpr\)/.test(v) && /ScreenView\.R_GOLD2/.test(v) && /new LinearGradient/.test(v) && /1400L/.test(v), '아래로 끌면 따라 내려옴 · 금색 그라데이션 단추 · 맥동 링 · 점 1.4초');
  });
  await t('s186: 대기 알약은 본문 위에 투명하게 뜨고(알약 자리 밖 터치는 뒤 화면으로) · "탑승 안내 중" 박스는 엔진에서 뺀다', () => {
    const v = fs.readFileSync(N('RsSheetView.java'), 'utf8'), a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), e = fs.readFileSync(path.join(__dirname, '..', 'engine', 'result.js'), 'utf8');
    assert.ok(/holder\.addView\(rsF,/.test(a) && !/root\.addView\(rsF/.test(a) && /rsF\.bringToFront\(\)/.test(a) && /!sheetMode\) \{[^}]*return false;/.test(v.replace(/\n/g, ' ')), '알약 뷰는 본문 칸 위(투명) · 알약 밖 터치는 통과');
    assert.ok(!/'탑승 안내 중'/.test(e), '결과 카드에 "탑승 안내 중" 박스가 없다');
  });
  await t('s187: 버스 탭 — 먼저 온 정류장부터 바로 그린다 · 비어 있음은 한 번만 더 · 카드가 커져 아래 카드 자리가 바뀌면 스프링으로 미끄러진다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), np = fs.readFileSync(N('NetPost.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/fetchBusNeed\(v, keep, 0, \+\+seqMapB, true\)/.test(a) && !/fetchBusNeed\(v, keep, 0, \+\+seqMapB, false\)/.test(a), '처음 들어올 때도 정류장마다 오는 대로 그린다');
    assert.ok(/k >= 1 \|\| !busEmpty\(r\.body\)/.test(np), '비어 있음은 한 번만 더');
    assert.ok(/public float yo; public long yt;/.test(sc) && /cardY\.get\(it\.key\)/.test(sv) && /it\.yo \* \(1f - spring\(fy/.test(sv), '카드 자리가 바뀌면 옛 자리에서 스프링으로');
  });
  await t('s328: 도착지를 고르면 바로 경로 탐색 · 맛집 가게 지도는 눌린 순간 뼈대부터 · 미리 받아 둔 펼침은 서버 없이 바로', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), hc = fs.readFileSync(N('HomeCore.java'), 'utf8'), fc = fs.readFileSync(N('FoodCore.java'), 'utf8');
    assert.ok(/autoGo = okc && !riding\(\) && bothSet\(\)/.test(hc) && /public boolean takeAutoGo\(\)/.test(hc) && /home\.takeAutoGo\(\)\) \{ goRoute\(\); break; \}/.test(a), '후보를 골라 출발·도착이 다 찼으면(확정 중 아님) 바로 찾는다');
    assert.ok(/case FoodCore\.R_PANEL: \{[\s\S]{0,400}food\.showPanelSkeleton\(\);[\s\S]{0,300}foodRedraw\(\);/.test(a) && /public void showPanelSkeleton\(\)/.test(fc) && /panelSkel = false;/.test(fc), '눌린 순간 뼈대부터 펼친다');
    assert.ok(/applyPanel\(my, key, hit\); return;/.test(a) && /private void panelCachePut\(/.test(a) && /food\.goKeys\(PANEL_PF_MAX\)/.test(a) && /panelRequestFor\(ShellCore\.CAP, k\)/.test(a) && /foodPfRun, 1200L/.test(a), '목록이 뜨면 목록의 가게 펼침(16곳까지)을 미리 받아 둔다(5분)');
    assert.ok(/foodWatch\(150L\);/.test(a) && /pfFood\.goKeys\(PANEL_PF_MAX\)/.test(a) && /if \(destOk\) \{ double\[\] fg = food\.gps;/.test(a), '경로를 찾는 즉시 도착지 주변 맛집 목록 · 가게 지도 16곳을 뒤에서 받아 둔다(내 위치 글자까지 같게)');
    assert.ok(/public String panelRequestFor\(int cap, String k\)/.test(fc) && /withRes && !panelRes\.isEmpty\(\)/.test(fc), '미리 받기 본문 = 눌렀을 때 첫 왕복 본문과 같다');
  });
  await t('s329: 맛집 가게 눌림 — 엔진이 가게 사실을 눌림에 실어 주고(act.id) · 받는 중 연타는 닫지 않고 · 칩 번호표 동기화 · 눌림/미리받기 전용 실행기', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), fc = fs.readFileSync(N('FoodCore.java'), 'utf8'), en = fs.readFileSync(path.join(__dirname, '..', 'engine', 'food.js'), 'utf8');
    assert.ok(/food\.act\(a\.v, a\.id\)/.test(a) && /static List<Object> selOfId\(String id\)/.test(fc) && /public int act\(String v, String id\)/.test(fc), '앱은 눌림에 실린 가게 사실을 그대로 쓴다(번호표는 옛 엔진 대비)');
    assert.ok(/function foodSelId\(p\)/.test(en) && /n\.act\.id = sid/.test(en) && /위치 정보 없음/.test(en), '엔진이 눌림에 가게 사실을 싣는다');
    assert.ok(/if \(panelSkel \|\| panelNodes == null\) return R_NONE;/.test(fc), '펼침을 받는 중에 또 눌러도 닫지 않는다');
    assert.ok(/altGo\.put\(e\.getKey\(\)/.test(fc) && /Map<String, Object> g = altGo\.get\(flt\);/.test(fc), '칩을 바꾸면 눌림 번호표도 그 칩 것으로');
    assert.ok(/foodRender\.execute\(new Runnable\(\) \{ @Override public void run\(\) \{\s+\/\/ 목록 화면에 펼침을 끼우는/.test(a) && /foodNet\.execute/.test(a) && !/ioExec\.execute\(new Runnable\(\) \{ @Override public void run\(\) \{\s+for \(String rq : reqs\)/.test(a), '카드 뼈대 그리기와 미리 받기 통신은 디스크 IO 줄 밖에서 달린다');
  });
  await t('s331: 백그라운드에서 돌아와 위치가 바뀌면 출발칸(내 위치)과 맛집(내 위치 주변)도 새 자리로 따라간다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/hcFixFrom\(la, lo\);\s+placesFollow\(la, lo\);/.test(a), '위치 허브가 출발칸 · 맛집도 따라가게 한다');
    assert.ok(/"gps"\.equals\(cur\.type\)[^\n]*!home\.hasRoute\(\)[^\n]*\{\s+home\.setGpsStart\(la, lo, hc\.dongNow\(\)\);\s+setHomeFields\(\); reloadHome\(\);/.test(a), '내 위치로 잡힌 출발칸을 새 자리로(경로를 보는 중 · 안내 중이면 건드리지 않는다)');
    assert.ok(/food\.dest\.length\(\) == 0 && food\.gps != null[^\n]*farLL\(food\.gps, la, lo, 0\.003\)\) \{\s+food\.setGps\(la, lo\);[^\n]*\s+reloadFood\(\);/.test(a), '맛집(내 위치 주변)은 새 자리로 다시 받는다');
    assert.ok(/trackStart\(\); resumeLocate\(\);/.test(a) && /private void resumeLocate\(\)/.test(a), '앞으로 돌아오면 지금 위치를 바로 한 번 받는다');
  });
  await t('s330: 내가 친 대화는 보낸 즉시(통신 없이) 내 말풍선으로 · 경로 응답은 카드(AI 승무원)를 기다리지 않고 그려진 직후 로딩 카드를 닫는다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), cc = fs.readFileSync(N('ChatCore.java'), 'utf8'), ch = fs.readFileSync(path.join(__dirname, '..', 'engine', 'chat.js'), 'utf8');
    assert.ok(/chat\.addPend\(vsel, text, System\.currentTimeMillis\(\)\);[\s\S]{0,200}src\.setField\(fk, ""\);\s+chatEcho\(text, vsel\);/.test(a) && /ChatCore\.withEcho\(cur, text\)/.test(a) && /public static String withEcho\(/.test(cc), '보내는 즉시 입력칸을 비우고 엔진 틀로 말풍선을 그린다(검사 · 서버 답 전에)');
    assert.ok(/function chtPendNodes\(/.test(ch) && /echo: \{ t: 'msg'/.test(ch) && /pendJson\(sel\)/.test(cc), '엔진이 전송 중 말풍선 · 틀(info.echo)을 정한다');
    assert.ok(/rloadHideSoon\(\);/.test(a) && /if \(rloadWantHide && home\.hasRoute\(\)\) rloadHide\(\);/.test(a), '로딩 카드는 결과가 올라온 직후에 닫는다(받자마자 닫아 빈 화면이 보이지 않게)');
    assert.ok(/tc\.join\(hcFor\.startsWith\(\"r\" \+ home\.routeId \+ \"#\"\) \? 1500L : HC_FIRST_WAIT_MS\);/.test(a) && /static final long HC_FIRST_WAIT_MS = 2000L;/.test(a) && /cardsLate\.get\(\) && nj\.length\(\) > 0/.test(a), '경로 결과가 준비됐는데 홈 카드가 늦으면 첫 탐색은 2초(s461 — 옛 0.5초는 결과만 먼저 뜨고 나머지가 뒤늦게 나왔다) · 탭·편을 넘길 땐 1.5초까지 기다리고 그보다 늦으면 결과부터 올린다(카드는 도착하는 대로 끼운다)');
  });
  await t('s461: 탭 전환이 느려지지 않게 — 정류장 뼈대 저장 통신은 디스크 IO 줄(ioExec)이 아니라 따로 달린다 · 경로 탐색은 홈 카드를 첫 탐색에서도 2초까지 기다려 한 번에 그린다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const f = a.slice(a.indexOf('private void saveBusSkeleton()'), a.indexOf('/** 버스는 엔진이 "이 주소들을 받아 와라" 하면'));
    assert.ok(f.length > 200 && !/ioExec\.execute/.test(f) && /"shell-bsk"/.test(f) && /NetPost\.post\(ShellCore\.BASE \+ "\/screen\/map", json, 8000\)/.test(f), '뼈대 저장의 서버 통신(최대 8초)은 ioExec 한 줄을 막지 않는다');
    assert.ok(/HC_FIRST_WAIT_MS = 2000L/.test(a), '첫 탐색 홈 카드 대기 2초');
  });
  await t('s357: 처음 설치 안내 창 — 글이 준비된 뒤에만 위에서 아래로 내려앉고 · 닫힐 땐 더 아래로 사라지고 · 안내 글은 미리 받아 둔다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/private boolean slidePop\(String page\) \{ return "locd"\.equals\(page\) \|\| ShellCore\.isAskPage\(page\); \}/.test(a), '위치 · 설치 안내만 움직인다');
    assert.ok(/box\.setAlpha\(0f\); box\.setTranslationY\(-34f \* dpr\);/.test(a) && /translationY\(0f\)\.setDuration\(440L\)/.test(a) && /alpha\(0f\)\.translationY\(30f \* dpr\)/.test(a), '위에서 아래로 내려앉고, 닫힐 땐 더 아래로');
    assert.ok(/popResize\(dp\); popRevealSoon\(\);/.test(a) && /if \(popSlide && popBox != null\) \{/.test(a), '글 높이가 정해진 뒤에야 나타난다(빈 상자 · 크기 뜀 없음)');
    assert.ok(/w\.setLayout\(ViewGroup\.LayoutParams\.MATCH_PARENT, ViewGroup\.LayoutParams\.MATCH_PARENT\)/.test(a) && /w\.setWindowAnimations\(0\)/.test(a), '창은 화면 전체(투명) · 카드만 움직여 잘리지 않는다');
    assert.ok(/private void setupPrefetch\(\)/.test(a) && /setupPrefetch\(\);\s*if \(setupPhase == 1\)/.test(a) && /tpPut\(u, r\.body\)/.test(a), '안내 글을 알림 허용 창이 떠 있는 동안 미리 받는다');
    assert.ok(/if \(r == ShellCore\.PG_LOCOK\) \{ closeSheetOut\(\);/.test(a) && /String pg = setPage; closeSheetOut\(\); askDone\(/.test(a) && /if \(popLeaving\) return;/.test(a), '단추를 누르면 아래로 사라지며 닫히고 중복 눌림은 막는다');
  });
  await t('s360: 맛집 가게 지도 — 카드 아래로 미끄러지며 펼쳐지고 · 열려 있던 다른 지도는 위로 접히며 사라지고 · 뼈대는 같은 자리에서 서서히 내용으로 바뀐다(그리는 일만)', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/public void slideStruct\(String oldAfter, String newAfter, long ms\)/.test(sv) && /private static int\[\] sdFind\(ScreenCore\.Layout L, String after\)/.test(sv) && /f\.kind != ScreenCore\.K_PANEL && f\.kind != ScreenCore\.K_SKEL\) return null;/.test(sv), '묶음 = 앞 카드 바로 뒤의 패널 또는 뼈대');
    assert.ok(/if \(sdOld != null\) sdApply\(sdOld, sdPrev\[0\], sdO, sdN, sdOg, sdOtop, sdOh, sdMs\);/.test(sv) && /nowSp - sdPendAt < 1500L/.test(sv), '1.5초 안에 오는 같은 목록 갱신에만');
    assert.ok(/final boolean inGrp = shOn && i >= sdA && i < sdB;/.test(sv) && /cv\.clipRect\(0f, sdTopN - 2f, w, gb\)/.test(sv) && /sdTopN \+ sdHFrom \+ \(sdHN - sdHFrom\) \* ge/.test(sv), '새 묶음은 열리는 만큼만 보이고 아래 카드들과 같은 곡선으로 내려간다');
    assert.ok(/for \(ScreenCore\.Item gi : sdGh\) drawItem\(cv, gi\);/.test(sv) && /cv\.translate\(0f, -sdShyO \* ge\)/.test(sv) && /Math\.round\(255f \* \(1f - ge\)\)/.test(sv), '접히는 묶음은 위로 줄어들며 사라진다');
    assert.ok(/shDur = ms;/.test(sv) && /private float shE\(long now\) \{ float f = \(now - shT0\) \/ shDur;/.test(sv), '움직임 길이는 하나의 시계(shT0)로 — 칸 이동 · 펼침 · 접힘이 함께 끝난다');
    assert.ok(/foodSlide = true;\s*\/\/ 펼침/.test(a) && /case FoodCore\.R_UNPANEL: case FoodCore\.R_CLOSE: foodSlide = true;/.test(a) && /v\.slideStruct\(foodShownAfter, food\.panelAfter, 400L\)/.test(a) && /v\.slideStruct\(foodShownAfter, "", 400L\)/.test(a), '펼침 · 접힘 · 내용 도착 때만 미끄러진다(8초 갱신은 그대로)');
  });
  await t('s361: 기준시각 달력 · 시각 대화상자가 앱 테마(pastel 파랑 · dark 금색 · 둥근 카드 바탕)로 나온다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const x = fs.readFileSync(path.join(ROOT, 'shell-android/app/src/main/res/values/gdm_picker.xml'), 'utf8');
    assert.ok(/name="GdmPickerPastel" parent="android:Theme\.Material\.Light\.Dialog"/.test(x) && /name="GdmPickerDark" parent="android:Theme\.Material\.Dialog"/.test(x), '밝은/어두운 대화상자 스타일 두 개');
    assert.ok(/colorAccent">#0E7DD6/.test(x) && /colorAccent">#B8922F/.test(x), 'ShellCore.palette 의 nav 색(pastel 0E7DD6 · dark B8922F)과 같아야 한다');
    assert.ok(/getIdentifier\(dk \? "GdmPickerDark" : "GdmPickerPastel", "style", getPackageName\(\)\)/.test(a) && /new android\.app\.DatePickerDialog\(this, pt,/.test(a) && /new android\.app\.TimePickerDialog\(ShellActivity\.this, pt,/.test(a), '날짜 · 시각 둘 다 같은 스타일');
    assert.ok(/pickRound\(dpd\)/.test(a) && /pickRound\(tpd\)/.test(a) && /setCornerRadius\(20f \* dpr\)/.test(a) && /setClipToOutline\(true\)/.test(a), '둥근 모서리 바탕');
  });
  await t('s362: 버스 도착정보가 비어 오면(받았지만 빔) 탭 안에서 조용히 다시 받는다 — 탭을 다녀와야 나아지던 것', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/public int emptyArrCount\(\)/.test(mc) && /coreKey\(e\.getKey\(\)\) && NetPost\.busEmpty\(e\.getValue\(\)\)/.test(mc), 'a · f 중 받았지만 빈 것을 센다');
    assert.ok(/BUS_EMPTY_WAIT = \{ 1500L, 3000L, 4500L, 8000L, 8000L, 12000L \}/.test(a) && /private void busEmptyCheck\(\)/.test(a), '1.5 · 3 · 4.5 · 8 · 8 · 12초 간격, 여섯 번까지');
    assert.ok(/else if \(map\.svFail == 0 && busBadFetch == 0\) \{ busRetryN = 0; busEmptyCheck\(\); \}/.test(a), '도착정보 받기가 끝난 자리에서 빈 곳이 남았는지 본다');
    assert.ok(/busRetryN = 0; busEmptyN = 0; main\.removeCallbacks\(busEmptyRun\);/.test(a) && /if \(busShowing\(\) && !busRefreshing && map\.emptyArrCount\(\) > 0\) busRefresh\(\);/.test(a), '탭을 다시 열면 처음부터 · 보이는 동안에만 다시 받는다');
  });
  await t('s188: 경로 확정이 홈에 다녀와도 풀리지 않는다 · 설치 안내는 가운데 팝업 · 엔진이 모르는 안내는 "물었다"로 굳지 않는다 · 안 받아 둔 탭은 다시 채운다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sc = fs.readFileSync(N('ShellCore.java'), 'utf8');
    assert.ok(/private boolean reviveRide\(\)/.test(a) && /RideService\.running\) && \(System\.currentTimeMillis\(\) < rideGraceUntil \|\| reviveRide\(\)\)|!RideService\.running && \(System\.currentTimeMillis\(\) < rideGraceUntil \|\| reviveRide\(\)\)/.test(a) && /reviveRide\(\);\s*rsApply\.run\(\)/.test(a), '앞으로 돌아오면 저장된 탑승 안내를 되살린다');
    const o = a.slice(a.indexOf('private void openSetPage('), a.indexOf('private void loadSetPage()'));
    assert.ok(/pop = "locd"\.equals\(page\) \|\| "cmb"\.equals\(page\) \|\| "wl"\.equals\(page\) \|\| "cpk"\.equals\(page\) \|\| ShellCore\.isMenuPage\(page\) \|\| tpPop \|\| ShellCore\.isAskPage\(page\)/.test(o) && /Theme_Material_Light_Dialog_NoActionBar/.test(o) && /setDimAmount\(sp \? 0f : 0\.68f\)/.test(o) && /Gravity\.CENTER/.test(o) && /setCancelable\((false|soft)\)/.test(o), '위치 · 설치 안내는 가운데 어두운 팝업(웹 .68)');
    assert.ok(/popResize\(dp\)/.test(a) && /private void popResize\(float dp\)/.test(a), '팝업 높이는 화면이 정한 글 높이에 맞춘다');
    assert.ok(/askUnburn\(setPage\); setupNoEngine = true;/.test(a) && /setupNoEngine \|\| setupPhase != 0/.test(a) && /K_SETUPV, ""\)\)\) \{ store\.put\(ShellCore\.K_SETUPV, "2"\)/.test(a) && /K_SETUPV = "setup_v"/.test(sc), '엔진이 모르는 안내는 건너뛰되 표시는 지우고 · 한 번 되돌린다');
    assert.ok(/RideService\.running && RideService\.liveRide\.length\(\) < 3\) return;/.test(a), '서비스가 돌지만 첫 값이 아직이면 확정을 지우지 않는다');
    assert.ok(/my == rideSeq && home\.riding\(\)\) return;/.test(a) && /rideSeq = seqRoute;/.test(a), '확정한 찾기의 뒤늦은 결과(근사 → 전체)가 확정을 풀지 않는다');
    {   // s214: 경로 확정은 사용자가 끝내거나 도착할 때까지 풀리지 않는다
        const rl = a.slice(a.indexOf('private boolean rideLocked()'), a.indexOf('private void goRoute()') + 80);
        assert.ok(/private boolean rideLocked\(\) \{\s*if \(!home\.riding\(\)\) return false;/.test(rl) && /private void goRoute\(\) \{\s*if \(rideLocked\(\)\) return;/.test(rl), '길찾기는 확정 중이면 시작하지 않는다');
        assert.ok(/private void pickBase\(\) \{\s*if \(rideLocked\(\)\) return;/.test(a) && /case HomeCore\.R_LOCK: rideLocked\(\); break;/.test(a), '기준시각 바꾸기 · 닫기/찾기/바꾸기 눌림은 확정 중이면 토스트만');
        assert.ok(/FavCore\.Go g = fav\.go\.get\(fav\.goIdx\);\s*closeSheet\(\);\s*if \(rideLocked\(\)\) break;/.test(a), '즐겨찾기 길찾기는 확정을 지우기 전에 막는다');
        const wl = a.slice(a.indexOf('private void widgetLaunch()'), a.indexOf('private int gwSeq'));
        assert.ok(/if \(rideLocked\(\)\) return;\s*toast\("출퇴근 경로를 찾는 중이에요"\)/.test(wl), '위젯 출퇴근 길찾기도 확정을 지우지 않는다');
        assert.ok(/case MapCore\.R_START:\s*if \(rideLocked\(\)\)/.test(a) && /case MapCore\.R_DEST:\s*if \(rideLocked\(\)\)/.test(a), '지도에서 출발/도착을 골라도 확정 중엔 바뀌지 않는다');
        const rv = a.slice(a.indexOf('private boolean reviveRide()'), a.indexOf('private void pollRide()'));
        assert.ok(/reviveN >= 6 \? 30000L : 4000L/.test(rv) && /try \{ RideService\.start\(this\); \} catch \(Throwable t\)/.test(rv) && !/reviveN >= 6\) return false/.test(rv), '서비스를 몇 번 못 켜도 확정을 포기하지 않고 계속 다시 켠다');
        const hc2 = fs.readFileSync(N('HomeCore.java'), 'utf8');
        assert.ok(/R_LOCK = 15/.test(hc2) && /"rh\.close"\.equals\(v\)\) \{ if \(riding\(\)\) return R_LOCK;/.test(hc2), '확정한 경로는 닫기로 풀리지 않는다');
        const rs = fs.readFileSync(path.join(ROOT, 'engine', 'ride-standby.js'), 'utf8');
        assert.ok(!/offGiveUpSec\s*:/.test(rs) && !/O\.offGiveUpSec/.test(rs), '탑승 엔진은 경로를 벗어났다고 스스로 안내를 끝내지 않는다');
        // 서비스가 뜻밖에 사라져도(켜지지 않음 · 시스템이 내림 · 엔진이 뜻밖에 끝냄) 확정을 풀지 않는다 — 사용자 종료 · 도착만 푼다
        {
            const rsv0 = fs.readFileSync(N('RideService.java'), 'utf8');
            assert.ok(/static volatile String endReason/.test(rsv0) && /ACT_STOP\.equals\(act\)\) \{ finishRide\("user"\)/.test(rsv0) && /finishRide\(q \? "arrive" : "engine-done"\)/.test(rsv0) && /static void stop\(Context c\) \{\s*endReason = "user";/.test(rsv0) && /static void start\(Context c\) \{\s*endReason = "";/.test(rsv0), '서비스가 끝난 까닭(user · arrive · 그 밖)을 남긴다');
            const fr = rsv0.slice(rsv0.indexOf('private void finishRide(String reason)'), rsv0.indexOf('// ── 알림 ──'));
            assert.ok(/if \(legit\) clearSaved\(this\);/.test(fr) && /RIDE_END/.test(fr) && !/clearSaved\(this\);\s*liveOff/.test(fr), '뜻밖의 끝은 저장본을 남겨 다시 켤 수 있게 한다');
            const pr = a.slice(a.indexOf('private void pollRide()'), a.indexOf('private int lostN'));
            assert.ok(/"arrive"\.equals\(RideService\.endReason\) \|\| "user"\.equals\(RideService\.endReason\)\)\) && resumeLostRide\(\)\) return;/.test(pr.replace(/\s+/g, ' ').replace('!(' , '!(') ) || /resumeLostRide\(\)\) return;/.test(pr), '뜻밖에 서비스가 없으면 확정을 풀지 않고 다시 켠다');
            const rl = a.slice(a.indexOf('private boolean resumeLostRide()'), a.indexOf('private long offAskedAt'));
            assert.ok(/lostN >= 20/.test(rl) && /now - lostAt >= 30000L/.test(rl) && /RideService\.save\(this, ride\)/.test(rl) && /RIDE_LOST/.test(rl), '30초에 한 번 · 스무 번까지 다시 켜고 까닭을 오류 기록에 남긴다');
        }
        // 경로 이탈 팝업: 엔진이 알린 이탈(off.at) → 서비스(liveOff) → 앱이 한 번 묻고, 고르면 지금 위치에서 다시 찾는다
        const rcj = fs.readFileSync(N('RideCore.java'), 'utf8'), rsv = fs.readFileSync(N('RideService.java'), 'utf8');
        assert.ok(/public long offAt;/.test(rcj) && /m\.get\("off"\)/.test(rcj) && /offAt = 0L; cur = -1;/.test(rcj), 'RideCore 가 엔진의 off.at 을 읽는다');
        assert.ok(/static volatile long liveOff/.test(rsv) && /liveOff = core\.offAt;/.test(rsv) && (rsv.match(/liveOff = 0L;/g) || []).length >= 2, '서비스가 이탈 시각을 앱에 알리고 끝나면 지운다');
        const ra = a.slice(a.indexOf('private void rerouteAsk()'), a.indexOf('private void rerouteFromHere()'));
        assert.ok(/!home\.riding\(\) \|\| !RideService\.running\) return;/.test(ra) && /at == offAskedAt/.test(ra) && /setPositiveButton\("다시 찾기"/.test(ra) && /setNegativeButton\("계속 안내", null\)/.test(ra), '확정 중에만 · 같은 이탈엔 한 번만 · [다시 찾기] / [계속 안내]');
        const rf2 = a.slice(a.indexOf('private void rerouteFromHere()'), a.indexOf('// ───────────── 도보 안내 시트'));
        assert.ok(/locateNow\(/.test(rf2) && /home\.setGpsStart\(l\.getLatitude\(\), l\.getLongitude\(\), hc\.dongNow\(\)\)/.test(rf2) && /RideService\.stop\(ShellActivity\.this\)/.test(rf2) && /goRoute\(\);/.test(rf2) && !/startRide\(/.test(rf2), '지금 위치를 출발지로 새로 찾는다(자동 확정은 안 한다)');
        assert.ok(/fail\(boolean noperm\) \{ if \(!once\[0\]\) toast\(/.test(rf2), '위치를 못 잡으면 안내를 그대로 둔다');
        assert.ok(/rsApply = new Runnable\(\) \{ @Override public void run\(\) \{ rerouteAsk\(\);/.test(a) && /rerouteAsk\(\); \}\s*\}, 1500L\)/.test(a) && /home\.setRide\(RideService\.liveRide, RideService\.liveLv\)\) \{ chatRouteSync\(\); reloadHome\(\); \}\s*rerouteAsk\(\);/.test(a), '서비스가 알릴 때 · 앱을 다시 열 때 · 홈 5초 틱에서 확인');
    }
    assert.ok(/private void ovlAuto\(\)/.test(a) && /RideOverlay\.allowed\(this\) && store\.get\(ShellCore\.K_OVL, ""\)\.length\(\) == 0\) store\.put\(ShellCore\.K_OVL, "1"\)/.test(a) && /ovlAuto\(\); if \(home\.riding\(\)/.test(a), '허용만 해 둔 기기는 오버레이를 켠 것으로');
    assert.ok(/private void prefetchIfCold\(\)/.test(a) && /prefetchIfCold\(\); \} \}, 1500L\)/.test(a), '캐시에 없는 탭이 있으면 미리 받기를 다시');
  });
  await t('s182: 처음 설치 승인을 한 가지씩 차례로 — 알림 → 위치 안내/권한 → 배터리(갤럭시는 절전까지) → 다른 앱 위에 표시', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sc = fs.readFileSync(N('ShellCore.java'), 'utf8');
    const f = a.slice(a.indexOf('private void setupNext()'), a.indexOf('private void askDone('));
    const iN = f.indexOf('POST_NOTIFICATIONS'), iL = f.indexOf('locGate('), iB = f.indexOf('openSetPage("askbat")'), iS = f.indexOf('openSetPage("asksam")'), iO = f.indexOf('openSetPage("askovl")');
    assert.ok(iN > 0 && iN < iL && iL < iB && iB < iS && iS < iO, '차례: 알림 → 위치 → 배터리 → 갤럭시 절전 → 오버레이');
    assert.ok(/K_LOCDISC, \"0\"\)\)\) return;/.test(f.replace(/\\"/g, '"')) || /K_LOCDISC, "0"\)\)\) return;/.test(f), '위치 안내에 동의한 뒤에만 이어서');
    assert.ok(/K_BATASK[\s\S]{0,160}K_SAMASK/.test(f) && /K_OVLASK/.test(f) && /K_NOTIFASK/.test(f), '각 안내는 평생 한 번(저장소 열쇠)');
    assert.ok(/setupDeclined = true/.test(a) && /setupDeclined \|\| setupNoEngine \|\| setupPhase != 0/.test(f), '위치 안내를 거부하면 이번엔 더 묻지 않는다');
    assert.ok(/code == REQ_SETUP_NOTIF\) \{ setupSoon\(\)/.test(a) && /setupSoon\(\);\s*\/\/ 위치 창이 닫혔다/.test(a) && /setupResume\(\); \}/.test(a), '기기 창이 닫히면(권한 결과 · 설정에서 돌아옴) 다음 승인으로');
    assert.ok(/setupPhase = 1; PowerInfo\.openSamsung/.test(a) && /PowerInfo\.requestIgnore\(ShellActivity\.this\)/.test(a) && /ACTION_MANAGE_OVERLAY_PERMISSION/.test(a.slice(a.indexOf('private void askDone('))), '갤럭시: 절전 목록 → 돌아오면 기기 허용 창 · 오버레이는 설정 화면');
    assert.ok(/if \(!perm\) return;/.test(a.slice(a.indexOf('private void autoGps()'), a.indexOf('private void autoGps()') + 700)), '첫 위치 권한은 승인 순서가 맡는다(두 곳에서 동시에 묻지 않음)');
    assert.ok(/PG_ASKOK = 16, PG_ASKNO = 17/.test(sc) && /isAskPage\(page\)/.test(sc) && /ShellCore\.isAskPage\(setPage\)\s*\? ShellCore\.pageUrlAsk/.test(a) && /isAskPage\(page\)\) sheet\.setCancelable\(false\)/.test(a.replace('"locd".equals(page) || ShellCore.', 'ShellCore.').replace(/"locd"\.equals\(page\) \|\| /, '')) || /setCancelable\(false\)/.test(a), '안내 화면: 바깥을 눌러도 닫히지 않는다 · 서버 엔진이 모르면 건너뛴다');
  });
  await t('s181: 버스 다시 묻기 — 캐시된 오류 봉투를 피해 일회용 글자(_r)를 붙인다', () => {
    const np = fs.readFileSync(N('NetPost.java'), 'utf8');
    assert.ok(/public static String busBust\(String url, int attempt\)/.test(np) && /get\(busBust\(url, a\), a == 0 \? firstMs : retryMs\)/.test(np) && /once\(busBust\(useAlt \? alt : url, a\)/.test(np), 'getBus · getBus2 의 다시 묻기에 일회용 글자');
  });
  await t('s179: 위치 허브 — 어디서 위치를 받든 홈 카드 · 버스 탭에 즉시 · 버스 화면 캐시는 위치 칸마다 · 미리받기도 그 칸 열쇠', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sc = fs.readFileSync(N('ShellCore.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/private void locHub\(Location l\)[\s\S]{0,260}hcFixFrom\(la, lo\);\s*placesFollow\(la, lo\);\s*busLocFollow\(la, lo\);/.test(a), '허브: 홈 카드 위치와 버스 탭을 한 곳에서');
    assert.ok(/saveLoc\(l\); locHub\(l\);/.test(a) && /got\[0\] = true; locHub\(l\);/.test(a), '현재 위치(1초) · 기기가 알던 위치(0.1초) 둘 다 허브로');
    const f = a.slice(a.indexOf('private void busLocFollow'), a.indexOf('private static final double BUS_FAR_DEG'));
    assert.ok(/rideAboard\(\)\) return;/.test(f) && /BUS_MOVE_DEG\)\) return;/.test(f) && /map\.busLL == null \|\| map\.stopCount\(\) == 0\) \{ map\.setBusLoc\(la, lo\); reloadMap\(false\); return; \}/.test(f) && !/busMove\(la, lo\);/.test(f) && /if \(quiet\) return;/.test(a.slice(a.indexOf('private void busMove('), a.indexOf('private void busMove(') + 900)), 's231: 탑승 중 제외 · 55m 안이면 그대로 · 정류장이 이미 떠 있으면 이동해도 자동 재탐색 없음(새로고침 단추만) · 처음 그릴 때만 그 동네 화면');
    assert.ok(/preconnectBus\(\); locKick\(\);/.test(a) && /private void locKick\(\)[\s\S]{0,200}locateNow\(8000L, 1000L, 60000L, 120000L/.test(a), '버스 탭에 들어올 때 위치를 한 번 더 확인(0.1초 → 1초)');
    assert.ok(/K_BUSCELL = \"bus_cell\"/.test(sc.replace(/\\"/g, '"')) || /K_BUSCELL = "bus_cell"/.test(sc), '위치 칸 저장 열쇠');
    assert.ok(/busViewSuffix\(String screen, String mode, Store st, String cell\)/.test(sc) && /\"\|\" \+ MapCore\.VW_NEAR \+ \"\|\" \+ \(cell == null/.test(sc.replace(/\\"/g, '"')) || /"\|" \+ MapCore\.VW_NEAR \+ "\|" \+ \(cell == null/.test(sc), '버스 주변 화면 열쇠에 위치 칸');
    assert.ok(/public boolean primary;/.test(mc) && /if \(primary\) st\.put\(ShellCore\.K_BUSCELL, cellKey\(\)\)/.test(mc) && /map = new MapCore\(store\); map\.primary = true;/.test(a), '실제 화면 상태기만 위치 칸을 적는다');
    assert.ok(/mapKey\(ShellCore\.S_MAPB, "bus", store, MapCore\.cellOf\(ll\[0\], ll\[1\]\)\)/.test(a) && (a.match(/MapCore\.cellOf\(ll\[0\], ll\[1\]\)/g) || []).length >= 3, '미리 받기는 그 위치 칸의 열쇠로');
    assert.ok(/private void rekeyMapBody\(\)/.test(a) && /rekeyMapBody\(\);\s*present\(body, txt, true\)/.test(a), '응답이 오는 사이 칸이 바뀌어도 그 동네 화면으로 저장');
    assert.ok(/private void trimBusKeys\(String key\)[\s\S]{0,160}busKeys\.size\(\) > 6/.test(a), '위치 칸 캐시는 최근 6곳만');
  });
  await t('s176: 버스 재조회는 위치가 바뀔 때만 · 탭을 다녀와도 시간만 줄어든다 · 위치 재확인은 탑승 중이 아니면 30초마다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sc = fs.readFileSync(N('ShellCore.java'), 'utf8');
    const lc = a.slice(a.indexOf('private void busLocCheck()'), a.indexOf('/** 앞으로 돌아왔을 때'));
    assert.ok(/if \(!busShowing\(\) \|\| rideAboard\(\)\) return;/.test(lc) && /BUS_FRESH_MS\) \{ busRefresh\(\); return; \}/.test(lc) && /farFrom\(map\.busLL, l, BUS_MOVE_DEG\)\) busMove\(/.test(lc) && !/busRefresh\(\);[^}]*busMove/.test(lc.replace(/BUS_FRESH_MS\) \{ busRefresh\(\); return; \}/, '')), '탑승 중엔 안 함 · 위치가 55m 넘게 바뀌면 busMove · 같으면 아무것도 받지 않는다(10분 넘은 숫자만 예외)');
    const bt = a.slice(a.indexOf('private final Runnable busTick'), a.indexOf('private void busLocCheck()'));
    assert.ok(/busLocCheck\(\); startBusTick\(\);/.test(bt) && !/busRefresh\(\)/.test(bt), '30초 박자는 위치만 본다(도착정보를 곧바로 받지 않는다)');
    const rq = a.slice(a.indexOf('private boolean busReturnQuiet()'), a.indexOf('private void startBusTick()'));
    assert.ok(/busLocCheck\(\);/.test(rq) && !/busRefresh\(\)/.test(rq), '탭을 다녀오면 위치만 확인한다');
    assert.ok(/BUS_FRESH_MS = 600000L/.test(sc), '버스 캐시 화면 10분');
  });
  await t('s174: 처음 그릴 때 정류장만(0.3초)·전체(서버가 도착정보까지) 두 요청을 동시에 · 늦은 정류장만 화면은 버린다 · 전체가 실패하면 예전처럼', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), np = fs.readFileSync(N('NetPost.java'), 'utf8');
    assert.ok(/final boolean dual = round == 0 && wtxt\.length\(\) == 0 && "bus"\.equals\(modeNow\) && !busRefreshing/.test(a) && /map\.svb = 2200; jf = map\.bodyRequest/.test(a) && /"shell-mapfull"/.test(a), '동시에 두 요청(전체는 svb 2200 — s283 3초 약속)');
    assert.ok(/if \(dual && st\[2\]\) return;/.test(a) && /mapBodyApply\(v, keep \|\| st\[0\], round, my, txt, false, st\[0\]\)/.test(a) && /if \(st\[0\] && !map\.busNeed\.isEmpty\(\)\) fetchBusNeed/.test(a), '늦은 정류장만 화면 버림 · 전체 성공이면 그 화면 · 실패면 기기가 이어 받는다');
    assert.ok(/if \(wait && txt\.length\(\) == 0\) st\[3\] = true;/.test(a) && /else if \(st\[3\]\) mapBodyApply\(v, keep, round, my, "", false\);/.test(a), 's541: 두 요청이 다 실패하면(정류장만 쪽이 먼저) 전체 요청 쪽이 실패를 넘겨 다시 받기 · 안내로 간다(뼈대에서 멈추지 않게)');
    assert.ok(/private void mapBodyApply\(/.test(a) && /if \(deferNeed\) return;/.test(a) && /NetPost\.get\(ShellCore\.BASE \+ "\/health"/.test(a), '응답 반영 분리 · 엔진 연결도 미리');
    assert.ok(/ALT_GATE = new java\.util\.concurrent\.Semaphore\(4\)/.test(np) && /isAlt \? ALT_GATE : BUS_GATE/.test(np), '두 번째 길은 줄을 따로(8곳 동시)');
    const w = fs.readFileSync(path.join(__dirname, '..', 'engine', 'map-worker.js'), 'utf8');
    assert.ok(/헤지/.test(w) && /setTimeout\(function \(\) \{ r\(null\); \}, launched === 1 \? g1 : gap\)/.test(w) && /MAPSV_HEDGE_GAP = \{ normal: 700, saver: 1200, critical: 1800 \}/.test(w), '서버 헤지(보통 0.7초 · s463: 아낌 모드는 1.2 · 1.8초)');
  });
  await t('s172: 공공데이터 키 두 개를 두 길(버스 서버 · route-v2 /bus-tago)로 반반 · 정류장 목록은 동시에 · 가까운 역 팝업 미리', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), np = fs.readFileSync(N('NetPost.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/public static Res getBus2\(/.test(np) && /private static Res race\(/.test(np) && /altOff = true/.test(np) && /r\.status == 404/.test(np), 'getBus2: 두 길 · 동시(race) · 404면 그 길을 끈다');
    assert.ok(/public static String busAltUrl\(/.test(mc) && /\/bus-tago\?url=/.test(mc) && /public static NetPost\.Res busGet\(/.test(mc) && /& 1/.test(mc) && /\[af\]\[0-9\]\{1,3\}/.test(mc), 'MapCore.busGet: 도착정보는 번호 짝·홀로 반반 · 나머지는 동시');
    assert.ok(/private boolean pfNearStnRun\(/.test(a) && /g\.gps = new double\[\]/.test(a) && /g\.tapStation\(g\.nearName\)/.test(a) && /stnCachePut\(json, txt\)/.test(a) && (a.match(/pfNearStnRun\(ll, theme\)/g) || []).length >= 2, '가까운 역 팝업 미리받기: 켤 때 · 위치가 잡힐 때');
  });
  await t('s171: 맛집 · 쇼핑 · 지방 노선도까지 켜자마자 미리 · 위치가 늦게 잡혀도 다시 맞춘다 · 서버 두 키 반반', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/private double\[\] pfLL\(\)/.test(a) && /lastLocFresh\(store, 6L \* 3600000L/.test(a) && /final double\[\] ll = pfLL\(\);/.test(a), '켤 때 위치가 아직 없으면 마지막으로 안 위치(6시간 안)로 미리 받는다');
    assert.ok(/pfAdd\(1, new PfJob\(\) \{ @Override public boolean run\(\) throws Exception \{ return pfFoodRun\(ll, dName, dLa, dLo\); \} \}\)/.test(a) && /pfAdd\(0, new PfJob\(\) \{ @Override public boolean run\(\) throws Exception \{                \/\/ 쇼핑/.test(a) && /w >= \(pfBurst\(\) \? 5 : 3\) \|\| pfQueue\.isEmpty\(\)/.test(a), '맛집 · 쇼핑은 대화방보다 앞순서(s274: 쇼핑 · 대화방은 맨 앞) · 일꾼 3(켠 직후 20초는 5)');
    assert.ok(/private boolean pfFoodRun\(/.test(a) && /needGps\(\)\) \{ if \(ll != null\) pfFood\.setGps/.test(a) && /synchronized \(pfFood\)/.test(a), '맛집: 도착지 전에는 현위치');
    assert.ok(/saveLoc\(Location l\)[^\n]*warmLocTabs\(/.test(a) && /private void warmLocTabs\(/.test(a) && /180000L/.test(a), '위치가 잡히면 맛집 · 버스 노선도를 다시 맞춘다(3분에 한 번)');
    assert.ok(/"busan", "daegu", "gwangju", "daejeon"/.test(a) && /gm\.bodyRequest\(ShellCore\.CAP, theme\)/.test(a), '지방 노선도(부산 · 대구 · 광주 · 대전)도 미리');
    const mw = fs.readFileSync(path.join(__dirname, '..', 'engine', 'map-worker.js'), 'utf8');
    assert.ok(/function mapSvAttempts\(/.test(mw) && /ks\.slice\(1\)\.concat\(ks\.slice\(0, 1\)\)/.test(mw) && /handleBusSplitTest/.test(mw), '서버: 두 키 반반 · 실측 주소');
  });
  await t('s199: 버스 이웃 정류장 · 바꾼 ID · 경유노선(덤) — 못 받아도 갱신을 버리지 않는다 · 번호 순서 바꿈에 같이 옮긴다 · 정류장 목록이 달라지면 경유노선을 비운다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/THRU_KEY = "\[tu\]\[0-9\]\{1,3\}"/.test(mc) && /public static boolean coreKey\(String k\)/.test(mc), '도착정보 열쇠 a·f·g·h · 경유노선 t·u · 꼭 받을 본문 a·f');
    assert.ok((a.match(/MapCore\.coreKey\(/g) || []).length >= 5, '못 받은 덤(g·h·t·u)은 갱신 실패로 세지 않는다');
    assert.ok(/permuteKeys\(m, perm, "g", 4\)/.test(mc) && /permuteKeys\(m, perm, "t", 1\)/.test(mc), '끌어서 순서를 바꾸면 이웃(4칸)·경유노선도 같이 옮긴다');
    assert.ok(/k\.matches\("tp\|gg\|tn\|d1"\)[^\n]*THRU_KEY/.test(mc) && /k\.matches\(THRU_KEY\) && \(body == null \|\| body\.length\(\) == 0\)/.test(mc), '정류장 목록이 바뀌면 경유노선을 비우고, 못 받은 경유노선은 저장하지 않는다');
  });
  await t('s199: 커뮤니티 좌우 밀기(웹 _commSwipeStep) — 판정값은 웹 그대로 · 순서는 엔진 칩에서 읽는다 · 넘어갈 때 24dp 슬라이드+페이드 0.34초', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sc = fs.readFileSync(N('ShellCore.java'), 'utf8');
    assert.ok(/SW_MIN_DP = 32f, SW_OFF_DP = 80f/.test(sv) && /Math\.abs\(sdx\) >= SW_MIN_DP \* dpr/.test(sv) && /ay9 > SW_OFF_DP \* dpr && ay9 > ax9/.test(sv), '웹 판정값: 32px 넘게 밀면 넘김 · 세로로 80px 넘게 벗어나면 스크롤로 되돌린다');
    assert.ok(/adx > ady \* SW_LOCK_SW && swCan\) \{ mode = 9;/.test(sv) && /else if \(mode == 9\) \{ swOx = swShift;/.test(sv) && /if \(mode == 9\) \{/.test(sv) && !/\(mode == 3 \|\| mode == 1\) && !fabDown/.test(sv), 's200: 가로로 먼저 움직이면 가로로 잠가(mode 9) 세로 스크롤을 멈춘다 — 비스듬히 밀어도 목록이 위아래로 흔들리지 않는다 · 스크롤 중에는 넘김이 안 된다');
    assert.ok(/sdx < 0f \? -1 : 1/.test(sv) && /dir == -1 \? sc\.swL : sc\.swR/.test(a) && /canSwipe\(\) \{ String ct = ShellCore\.currentTab\(store\); if \("home"\.equals\(ct\)\) \{[^}]*\} return "community"\.equals\(ct\) \|\| "shop"\.equals\(ct\)/.test(a), 's200: 손가락을 오른쪽으로 밀면(dx>0 → dir +1) 왼쪽 칸 · 왼쪽으로 밀면 오른쪽 칸');
    assert.ok(/swBlock = swipeHost == null \|\| inHead \|\| inBand \|\| inFoot/.test(sv) && /K_FIELD \|\| pressed\.kind == ScreenCore\.K_INBAR/.test(sv) && !/pressed\.kind == ScreenCore\.K_BUTTON \|\| pressed\.kind == ScreenCore\.K_FIELD/.test(sv), '칩 줄 · 가로 영역 · 입력칸에서 시작한 몸짓은 무시(s236: 단추 위에서 시작해도 밀린다)');
    assert.ok(/SLIDE_DP = 56f/.test(sv) && /SLIDE_MS = 380L/.test(sv) && /PathInterpolator\(0\.22f, 0\.8f, 0\.3f, 1f\)/.test(sv) && /saveLayerAlpha\(/.test(sv), '웹 ltSlideIn: 24px · 0.34초 · cubic-bezier(.22,.8,.3,1)');
    { const m = /private boolean commSwipe\(int dir\) \{[\s\S]*?\n    \}\n/.exec(a)[0];
      assert.ok(/body\.currentScreen\(\)/.test(m) && /dir == -1 \? sc\.swL : sc\.swR/.test(m) && /if \(a == null\) return true;/.test(m) && /body\.slideNext\(dir\)/.test(m) && /\(headHost \? hostHead : hostBody\)\.handle\(a, false\)/.test(m) && /K_NEWS_CAT, cat/.test(m),
        's241: 좌우 밀기는 엔진이 화면에 담은 sw(swL/swR)를 그대로 실행한다 — 넘길 곳이 없으면 멈춤');
      assert.ok(!/chipActs|% n|\+ n\) % n|NEWS_FIRST|NEWS_LAST|\.equals\("chat"\)|\.equals\("news"\)/.test(m), '앱은 칩 순서·끝에서 도는 것·뉴스 카테고리를 계산하지 않는다(계산은 엔진)');
      const sv2 = fs.readFileSync(N('ScreenCore.java'), 'utf8');
      assert.ok(/public Act swL, swR;/.test(sv2) && /m\.get\("sw"\)/.test(sv2) && /sc\.swLc = optStr\(wm, "lc"/.test(sv2), '화면 규격 sw: l · r 행동 · lh/rh(머리 쪽) · lc/rc(뉴스 카테고리)'); }
    assert.ok(/followChip = true;/.test(sv) && /private void followOnChip\(\)/.test(sv) && /if \(followChip\) followOnChip\(\);/.test(sv) && /if \(!followChip\) scrollX = 0f/.test(sv) && /flingX\.startScroll\(Math\.round\(scrollX \* dpr\)/.test(sv), 's224: 밀어서 카테고리가 바뀌면 위 칩 줄이 켜진 칩을 가운데로 따라간다(부드럽게 0.26초 · 처음으로 튀지 않음)');
    assert.ok(/mkBack/.test(sv) && /back > 0\.01f && back <= Math\.max\(24f, Math\.abs\(k\.x1 - k\.x0\)\) \* 0\.5f && \+\+mkBack < 3\) return;/.test(sv) && /mkBack = 0;/.test(sv), 's225: 마커 역주행 가드 — 역에 서 있을 때 GPS 흔들림으로 되돌아가는 작은 값(반 구간 이하)은 두 번까지 무시, 세 번 이어지면 받아들인다');
    { const np = fs.readFileSync(N('NetPost.java'), 'utf8'), ga = fs.readFileSync(N('GdmApp.java'), 'utf8'), wc = fs.readFileSync(N('WidgetCore.java'), 'utf8');
      assert.ok(/setRequestProperty\("X-Gdm-Id", id\)/.test(np) && /public static volatile String iid/.test(np) && /NetPost\.iid = loadIid\(app\)/.test(ga) && /UUID\.randomUUID\(\)\.toString\(\)\.replace\("-", ""\)/.test(ga) && /X-Gdm-Id/.test(wc), 's226: 요청마다 설치 때 만든 무작위 기기 번호(X-Gdm-Id)를 싣는다 — 공유 IP 의 다른 사용자와 한도가 섞이지 않게');
      assert.ok(/retryable\(r\.status, r\.retryS\)/.test(np) && /code == 429 \|\| code == 503/.test(np) && /sendOnce\(method, url, body, timeoutMs, etag\)/.test(np), 's226: 429 · 503(Retry-After 3초 이하)이면 사용자는 모르게 한 번만 다시 보낸다'); }
  });
  await t('s200: 버스 정류장이 다른 탭을 다녀와야 나오던 일 — 엔진과 주고받는 바퀴 한도(3)가 이웃·바꾼 ID·방면으로 길어진 체인보다 짧아 마지막 그림을 버렸다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/BUS_ROUNDS = 8/.test(mc) && /public boolean needOptionalOnly\(\)/.test(mc) && /matches\("r\[0-9\]\{1,3\}"\)/.test(mc), '바퀴 한도 8 · 남은 것이 방면 목록(r)뿐이면 완성된 화면');
    assert.ok(/round >= MapCore\.BUS_ROUNDS \|\| progressive \|\| map\.needOptionalOnly\(\)/.test(a) && /round < MapCore\.BUS_ROUNDS\) fetchBusNeed\(/.test(a), '앱: 방면만 남았거나 바퀴가 끝나면 지금 화면을 그린다 · 한도까지 계속 받는다');
    assert.ok(!/round < 3\) fetchBusNeed|round < 4; round\+\+\) \{\s*NetPost\.Res (br|r) = NetPost\.post\(ShellCore\.BASE \+ "\/screen\/map", (pfMap|w)\.bodyRequest/.test(a) && (a.match(/MapCore\.BUS_ROUNDS/g) || []).length >= 5, '미리 받기 · 조용한 새로고침도 같은 한도');
  });
  await t('s320: 경로 이탈 팝업은 엔진 카드(offroute) · 역까지 이동은 dl.bp.0 · 환승 대기 마커', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), rc = fs.readFileSync(N('RideCore.java'), 'utf8');
    assert.ok(/private void offAskOpen\(/.test(a) && /\\"kind\\":\\"offroute\\"/.test(a) && /ix == 0 && stn\.length\(\) > 0\) \{ RideService\.rsAct\("detour"\)/.test(a) && /ix == 1\) rerouteFromHere\(\)/.test(a) && /private void offAskLegacy\(/.test(a), '엔진 카드로 묻고 못 받으면 옛 창');
    assert.ok(/get\("xw"\)/.test(rc) && /dtJson/.test(rc), '환승 대기 마커 · 역까지 이동 dt');
    const sa = a, rs = fs.readFileSync(N('RideService.java'), 'utf8');
    assert.ok(/rerouteAsk\(\); legAsk\(\);/.test(sa) && /private void legAsk\(\)/.test(sa) && /RideCore\.legBody\(/.test(sa) && /RideService\.busSwap\(HomeSearchCore\.toJson\(p\), ms\.get\(ix\)\)/.test(sa) && /bi < 2\) return/.test(sa), '중간 환승 버스: 환승 대기 때 한 번 묻고 고른 번호의 변경분을 끼운다');
    assert.ok(/static boolean busSwap\(/.test(rs) && /liveBoardJ = core\.boardJ/.test(rs) && /pendingSwap = ""/.test(rc), '서비스 연결 · 다음 걸음에 끼움');
  });
  await t('s200: 첫 구간이 버스면 10분 안에 오는 버스를 고르는 팝업 — 엔진이 목록·카드를 만들고 앱은 띄워서 고른 번호의 도착 시각을 시작 엔진에 돌려준다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), rc = fs.readFileSync(N('RideCore.java'), 'utf8');
    assert.ok(/\/ride\/buspick/.test(a) && /tp\.join\(5000\)/.test(a) && /startOk && pick\.length\(\) > 0\) \{ busPickAsk\(/.test(a), '시작 요청과 동시에 /ride/buspick 을 보내고 고를 것이 있을 때만 카드');
    assert.ok(/private void busPickAsk\(/.test(a) && /Boolean\.TRUE\.equals\(m\.get\("ask"\)\)/.test(a) && /get\("items"\) instanceof List/.test(a) && /RideCore\.startBody\(ShellCore\.CAP, facts, off, pfl, ms\.get\(ix\), ix < nos\.size\(\) \? nos\.get\(ix\) : \"\"\)/.test(a), '카드와 함께 온 info.items 의 ms 를 읽어 고른 번호의 도착 시각을 그대로 돌려준다');
    assert.ok(/v\.startsWith\("dl\.bp\."\)/.test(a) && /dlgPick = Integer\.parseInt\(v\.substring\(6\)\)/.test(a) && /if \(!shown\) rideCommit\(txt0, rid\)/.test(a) && /private void rideCommit\(final String txt, final int rid\)/.test(a), '단추 dl.bp.N → 번호 · 카드를 못 띄우면 예전처럼 바로 시작');
    assert.ok(/pickMs > 0L/.test(rc) && /\\"pick\\":\{\\"ms\\":/.test(rc), '시작 본문에 r.pick.ms');
  });
  await t('s199: TAGO 줄 방면("→ ○○방향") — 큰 노선 목록은 기기에 두지 않고 이름만(info.nx) 저장해 요청에 실어 보낸다 · 서버는 첫 응답에서 기다리지 않는다', () => {
    const mc = fs.readFileSync(N('MapCore.java'), 'utf8'), w = fs.readFileSync(path.join(__dirname, '..', 'engine', 'map-worker.js'), 'utf8');
    assert.ok(/K_BNX = "bnx"/.test(mc) && /private void nxTake\(/.test(mc) && /append\(",\\"nx\\":"\)\.append\(nxJson\(\)\)/.test(mc) && /im\.get\("nx"\) instanceof Map\) nxTake/.test(mc), '엔진이 준 info.nx 를 저장하고 다음 요청 bus.nx 로 보낸다');
    assert.ok(/matches\("r\[0-9\]\{1,3\}"\)\) ri\.remove\(\)/.test(mc), '노선 경유 정류장 목록(r)은 엔진이 쓴 뒤 바로 버린다');
    assert.ok(/\^r\[0-9\]/.test(w) && /\/\/ s199: 노선 경유 정류장 목록/.test(w) && /arrWaves === 0 && !stopsOnly/.test(w), '서버(mapSvResolve)는 도착정보를 막 받은 응답에서는 r 열쇠를 기다리지 않는다(s467: 도착정보가 이미 있는 재요청에서만 직접 받아 채운다)');
  });
  await t('s201: 경로 결과가 새로 조회돼도 화면 전체를 다시 시작하지 않는다 — 같은 찾기의 새 응답은 바꿔 끼우고(탭·펼침 그대로) 내용이 바뀐 칸만 스프링으로 나타난다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/boolean on = shown;/.test(a) && /postRoute\(my, b1, a, b, bt, rb, full1 \? sk : null, on\); on = true;/.test(a) && /postRoute\(my, b2, a, b, bt, rb, sk, on\)/.test(a), '이미 이 찾기의 결과가 떠 있으면(옛 결과 · 근사 결과) 다음 응답은 바꿔 끼우기');
    assert.ok(/if \(replace && home\.hasRoute\(\)\) \{/.test(a) && /home\.replaceRouteSame\(raw, rb\)/.test(a) && /body\.springChanges\(5000L\)/.test(a) && /home\.replaceRouteSame\(nb, rb2\)\) \{ ShellActivity\.this\.body\.springChanges\(5000L\)/.test(a), '바꿔 끼울 때 setRoute(탭·펼침 초기화) 대신 replaceRouteSame · 5초 안의 새 화면은 바뀐 칸만 스프링');
    assert.ok(/public long sp;/.test(sc) && /private static String itemFp\(/.test(sv) && /private void markChanged\(/.test(sv) && /fresh \* 2 > total\) return;/.test(sv), '칸마다 내용 지문 · 이전에 없던 칸만 표시 · 절반 넘게 새것이면(다른 화면) 표시 안 함');
    assert.ok(/if \(keepScroll && lay != null && nowSp < spUntil\)/.test(sv) && /if \(spOld != null\) markChanged\(spOld, nowSp\)/.test(sv) && /private void drawItem0\(/.test(sv) && /SP_MS = 520f/.test(sv) && /-10f \* \(1f - spring\(f\)\)/.test(sv) && /\|\| bcAnim \|\| arAnim \|\| spAnim \|\|/.test(sv), '스프링: 위에서 10dp · 0.52초 · 바뀐 칸만 그리고 끝날 때까지 다시 그린다');
    const w = fs.readFileSync(path.join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js'), 'utf8');
    assert.ok(/var LIVE_BUDGET_MS = 5000;/.test(w), '서버 실시간 대기 한도 5초');
  });
  await t('s202·s203: 버스 카드 이름 옆 방향 글(lmt) · 안내 줄 다시 시도(rt) · 실패 신호(fl) — 앱은 그리기와 신호만', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/n\.lm = optStr\(m, "lm"/.test(sc) && /public String lmt = "";/.test(sc) && /it\.lmt = lt;/.test(sc) && !/it\.t2 = lt;/.test(sc), '방향 글은 t2(안내 줄 글)와 따로 lmt 에 둔다 — 안내 줄과 함께 있어도 안 덮는다');
    assert.ok(/it\.lmt\.length\(\) > 0\) \{ setText\(ScreenCore\.BC_LM, true, pal\[R_GOLD\]\)/.test(sv) && /append\(q\.lmt\)/.test(sv), '금색 굵게 11 로 그리고 지문에 넣는다');
    assert.ok(/n\.ract = act\(m\.get\("rt"\), false\)/.test(sc) && /z2\[12\]/.test(sc) && /it\.za\.length > 3 && it\.za\[3\] != null/.test(sv), "안내 줄 '다시 시도 ›' 누르는 자리는 네 번째 칸");
    assert.ok(/public boolean busFailShow;/.test(mc) && /"mp\.rt"\.equals\(v\)/.test(mc) && /busFailShow \? ",\\"fl\\":1" : ""/.test(mc), '요청에 fl · mp.rt 는 도착정보·경유노선만 비운다');
    assert.ok(/map\.busFailShow = busRetryN >= 3;/.test(a) && /case MapCore\.R_BUS_REF:\s*busRetryN = 0;/.test(a), '자동 재시도 세 번 뒤에만 실패로 그린다 · 다시 시도는 횟수를 처음부터');
  });
  await t('s205: 미리받기 — 맛집(도착지·위치 확정 · 장소별 열쇠 · 호출 한도) · 호선 방 밀기(앞뒤 방 미리 · 뼈대 · 디바운스 · 캐시 120)', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/size\(\) > 180; if \(over\) scrKeys\.remove/.test(a) && /PARSED_MAX = 100; private static final long PARSED_CHARS = 6000000L/.test(a), '화면 캐시 180(s275: 120 → 180) · 읽어 둔 화면 100칸 · 600만 글자(s277: 48 → 글자 수 한도, 미리 받은 화면이 밀려나지 않게)');
    assert.ok(/if \(ShellCore\.S_FOOD\.equals\(screen\)\) foodSyncSig\(\);/.test(a) && /private void foodSyncSig\(\)/.test(a) && /ShellCore\.K_FOODSIG/.test(a), '맛집을 열 때 장소 표시를 맞춘다');
    assert.ok(/FOOD_PF_FRESH_MS = 30L \* 60000L/.test(a) && /FOOD_PF_GPS_GAP_MS = 10L \* 60000L/.test(a) && /boolean fresh = cacheAge\(key\) < FOOD_PF_FRESH_MS/.test(a) && /prefetchPut\(key, r2\.body, false\)/.test(a), '맛집 미리받기: 같은 장소 30분 · 위치 기반은 10분에 한 번(공공데이터 호출 보호)');
    assert.ok(/private void foodWatch\(\) \{ foodWatch\(1200L\); \}/.test(a) && /deb\.trailing\("foodwarm", gapMs/.test(a) && /foodWatchStart\(\); resumed = true|resumed = true; foodWatchStart\(\)/.test(a) && /if \(!resumed\) return; foodWatch\(\);/.test(a), '도착지가 정해지면 1.2초 뒤 맛집을 미리 받는다(켜져 있을 때만 확인)');
    assert.ok(/deb\.trailing\("chatsel", shown \? 220L : 60L/.test(a) && /if \(!shown\) showSkeleton\(body, ShellCore\.S_CHAT\)/.test(a) && /private void chatWarmSoon\(\)/.test(a) && /new int\[\] \{ 1, -1, 2, -2, 3, -3 \}/.test(a) && /CHAT_NEAR_FRESH_MS = 45000L/.test(a) && /private boolean pfChatRoom\(/.test(a), '호선 방 밀기: 뼈대 먼저 · 연달아 밀면 마지막만 받기 · 앞뒤 3칸 미리(s286)');
  });
  await t('s206: 맛집 공공데이터 — 공유 저장소(/food-pub) 먼저, 실패하면 예전 3쪽 직접', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), f = fs.readFileSync(N('FoodCore.java'), 'utf8');
    assert.ok(/public String sharedUrl\(\) \{ return ShellCore\.BASE \+ "\/food-pub\?lat="/.test(f), '공유 저장소 주소');
    assert.ok(/private List<String> foodPubPages\(String shared, String\[\] pu\)/.test(a) && /NetPost\.get\(shared, 9000\)/.test(a) && /FoodCore\.pageCount\(sr\.body\) > 0\) \{ out\.add\(sr\.body\); return out; \}/.test(a), '공유 저장소에서 한 번 받고 읽히면 그것으로 끝');
    assert.ok(/res\[ii\] = NetPost\.get\(pu\[ii\], 10000\)/.test(a), '못 받으면 예전처럼 공공 서버 3쪽을 동시에');
    assert.ok(/foodDataNow\(su, pfFood\.sharedUrl\(\), pu\)/.test(a) && /foodPubPages\(shared, pu\)/.test(a) && /final String shared = food\.sharedUrl\(\);/.test(a), '미리받기 · 맛집 탭 모두 공유 저장소를 먼저 쓴다');
    assert.ok(/if \(tp\.isAlive\(\) && sbody\.length\(\) > 0\) foodStage/.test(a), '서버 가게 먼저 그리는 1단계는 그대로');
  });
  await t('s207: 앱이 하던 판단을 엔진으로 — 공휴일(now만 보냄) · 별 한도/문구 · 토스트 문구 · 후보 검색(/suggest 먼저) · 출퇴근 auto', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), m = fs.readFileSync(N('MapCore.java'), 'utf8'), h = fs.readFileSync(N('HomeCore.java'), 'utf8'), hs = fs.readFileSync(N('HomeSearchCore.java'), 'utf8');
    assert.ok(/\\"now\\":" \+ env\.nowMs/.test(h) && !/\.hol\b/.test(h) && !/DAY_OF_WEEK/.test(a.slice(a.indexOf('homeEnv'), a.indexOf('homeEnv') + 900)), '홈: 평일/휴일은 앱이 계산하지 않는다(now만 보냄)');
    assert.ok(/private void toastTx\(String m\) \{ if \(m != null && m\.length\(\) > 0\) toast\(m\); \}/.test(a) && /toastTx\(MapCore\.fill\(map\.msgS, map\.pickName\)\)/.test(a) && /toastTx\(map\.msgSame\)/.test(a), '지도 고르기 토스트는 엔진 문구를 채워 쓰기만');
    assert.ok(/favMax = 12/.test(m) && /info\.favp|"favp"/.test(m) && /static String fill\(/.test(m), '별 한도·문구는 엔진 info.favp (없으면 예전 값)');
    assert.ok(/private NetPost\.Res suggestGet\(String kind, String q, String directUrl\)/.test(a) && /suggestUrl\(/.test(a) && /suggestGet\("b", q, HomeSearchCore\.busUrl/.test(a) && /suggestGet\("p", q, HomeSearchCore\.placeUrl/.test(a), '후보 검색: 엔진 /suggest 먼저, 안 되면 예전 직접 주소');
    assert.ok(/"\/suggest\?k="/.test(hs), '/suggest 주소');
    assert.ok(/final String kind = "auto";/.test(a), '출퇴근 브리핑 종류는 엔진이 시각으로');
  });
  await t('s208: 즐겨찾기 — 현재 경로 역의 노선 힌트(sl·dl)를 엔진에 알린다(같은 이름 지방 역 구분은 엔진)', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), f = fs.readFileSync(N('FavCore.java'), 'utf8');
    assert.ok(/public String request\(int cap, String theme, String curS, String curD, String curSL, String curDL\)/.test(f) && /\.append\(",\\"sl\\":"\)\.append\(ShellCore\.q\(curSL == null \? "" : curSL\)\)/.test(f), '요청에 노선 힌트');
    assert.ok(/final HomeCore\.Loc favLa = home\.loc\[HomeCore\.START\]/.test(a) && /"subway"\.equals\(favLa\.type\) && favLa\.name\.equals\(favA\) \? favLa\.line : ""/.test(a), '지하철 역으로 정한 곳의 노선만 보낸다(이름이 다르면 빈 글)');
  });
  await t('s208: 시간표 요일·방면 한 줄(엔진) · 켜진 전체 칩이 보인다 · 권역(reg·sl)을 엔진에 보낸다', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/boolean plainOn = it\.on && it\.plain;/.test(sv) && /int fg = plainOn \? onFill/.test(sv) && /if \(plainOn\) \{ p\.setStyle\(Paint\.Style\.FILL\); p\.setColor\(onFill\)/.test(sv), '바탕 없는 켜진 칩(전체)은 칩 색 글자 + 밑줄 — 흰 글자가 배경에 묻히지 않는다');
    assert.ok(/\\"reg\\":" \+ ShellCore\.q\(reg\(\)\)/.test(mc) && /append\(",\\"sl\\":"\)\.append\(ShellCore\.q\(stnLine\)\)\.append\(",\\"reg\\":"\)\.append\(ShellCore\.q\(reg\(\)\)\)/.test(mc), '역 팝업·시간표 요청에 권역(reg)과 고른 노선(sl)을 싣는다 — 같은 이름의 지방 역 노선이 섞이지 않게(판단은 엔진)');
  });
  await t('s216: 하단 토스트 없음 · 포인트 코드 없음 · 현위치 동 이름 브리핑 · 쇼핑 그림 미리 받기', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    const all = fs.readdirSync(path.join(__dirname, '..', 'native', 'shell')).filter(f => f.endsWith('.java')).map(f => fs.readFileSync(N(f), 'utf8')).join('\n');
    assert.ok(/private void toast\(String m\) \{ \}/.test(a) && !/Toast\.makeText/.test(all) && !/import android\.widget\.Toast;/.test(a), '하단 토스트는 어디에서도 띄우지 않는다');
    assert.ok(!/rulesAward|applyAward|awardBody|K_PT\b|mk_pt|mk_today|K_DAY\b|totalOf\(/.test(all), '포인트(적립 · 저장값 · 날짜) 코드가 앱에 없다');
    assert.ok(!/포인트/.test(all.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')), '화면에 보이는 포인트 문구가 없다');
    assert.ok(/private void hcEnsureDong\(\)/.test(a) && /HcardsCore\.dongUrl\(HomeSearchCore\.DEFAULT_BASE, la, lo\)/.test(a) && /HcardsCore\.parseDong\(r\.body\)/.test(a), '위치를 알면 동 이름을 서버에 묻는다');
    assert.ok(/hc\.dongLoad\(store\.get\(HcardsCore\.K_DONG, ""\)\)/.test(a) && /store\.put\(HcardsCore\.K_DONG, hc\.dongSaved\(\)\)/.test(a), '동 이름을 저장해 다음 실행에서 바로 쓴다');
    assert.ok(/pollRide\(\);\s*hcEnsureDong\(\);/.test(a) && /hcFixFrom[\s\S]{0,600}hcEnsureDong\(\)/.test(a), '홈이 보이는 동안 5초마다 · 위치가 잡힐 때마다 확인(30초에 한 번만 묻는다)');
    assert.ok(/lastLocFresh\(store, 24L \* 3600000L, now\)/.test(a), '마지막 위치(하루 안)로 먼저 브리핑을 채운다');
    assert.ok(/private String shopCall\(String ck, String cat\) \{\s*String t = shopCall0\(ck, cat, false\);\s*shopWarm\(t\);/.test(a) && /ScreenView\.ImageBank\.warm\(this, ScreenCore\.imageUrls\(txt, 240\)\)/.test(a) && /shopWarm\(src\);/.test(a), '쇼핑 화면을 받을 때마다 상품 그림도 뒤에서 받아 둔다');
    assert.ok(/static void warm\(Context c, java\.util\.List<String> urls\)/.test(sv) && /private static File fetch\(String url\)/.test(sv) && /newFixedThreadPool\(6,/.test(sv) && /MIN_PRIORITY \+ 1/.test(sv), '그림 미리 받기: 파일만 · 동시 6개 · 낮은 우선순위');
  });
  await t('s217: 경로 통합 카드 — 알약 줄(tags, 규격 25) · AI 승무원이 경로 카드 안으로 합쳐짐(fuseAi) · 엔진은 규격 25부터만 쓴다', () => {
    const sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), shc = fs.readFileSync(N('ShellCore.java'), 'utf8');
    assert.ok(/K_TAGS = 49/.test(sc) && /"tags"\.equals\(t\)/.test(sc) && /"tags"\.equals\(n\.t\)/.test(sc), 'tags 노드를 읽고 배치한다');
    assert.ok(/case ScreenCore\.K_TAGS: drawTags\(cv, it\)/.test(sv) && /private void drawTags\(Canvas cv, ScreenCore\.Item it\)/.test(sv) && !/drawTags[\s\S]{0,900}new (Paint|RectF|Path)/.test(sv), 'tags 를 그린다(그릴 때 새 객체 없음)');
    assert.ok(/CAP = 29/.test(shc) && /static void fuseAi\(List<Object> body\)/.test(shc) && /"ai"\.equals\(\(\(Map<String, Object>\) o\)\.get\("into"\)\)/.test(shc) && /fuseAi\(body\);/.test(shc), '화면을 이어 붙일 때 AI 카드를 자리로 옮긴다');
    const hc = fs.readFileSync(path.join(ROOT, 'engine', 'hcards.js'), 'utf8'), rs = fs.readFileSync(path.join(ROOT, 'engine', 'result.js'), 'utf8'), rh = fs.readFileSync(path.join(ROOT, 'engine', 'rhead.js'), 'utf8');
    assert.ok(/HC_FUSE_CAP = 25/.test(hc) && /RES_TAGS_CAP = 25/.test(rs) && /Number\(inp\.cap\) < 25/.test(rh), '엔진은 규격 25부터만 합친다(옛 앱은 예전 모양)');
  });
  await t('s235: 모든 호선 방을 뒤에서 계속 받아 둔다(chatBg) · 맛집 탭 좌우 밀기는 카테고리를 끝없이 돈다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/CHAT_BG_MS = 20000L/.test(a) && /private void chatBgSweep\(\)/.test(a) && /chatSels = new ArrayList<String>\(sels\)/.test(a) && /chatBgStart\(\); setupResume/.test(a) && /removeCallbacks\(chatBg\)/.test(a), '모든 방 20초 주기 갱신(켤 때 방 목록 · onResume 시작 · 끝낼 때 정리)');
    assert.ok(/pfChatAll\(order, chatShown \? liveSel : "", theme, sec, false\)/.test(a) && /sel\.equals\(skipSel\)/.test(a) && /cacheAge\(ShellCore\.S_CHAT \+ "\|" \+ sel\) < CHAT_BG_FRESH_MS/.test(a) && /synchronized \(g\)/.test(a), '보는 방은 6초 주기가 · 싱싱한 방은 건너뛰고 · 따로의 상태기 · 한 줄기로만 만진다');
    assert.ok(/s274/.test(a) && /newFixedThreadPool\(Math\.min\(PF_CHAT_PAR, jobs\.size\(\)\)/.test(a) && /invokeAll\(cs, 20/.test(a) && /g\.batchRequest\(rooms, ShellCore\.CAP, theme, tzo, me\)/.test(a) && /ChatCore\.parseBatch\(r\.body\)/.test(a) && /pfChatBusy\.compareAndSet\(false, true\)/.test(a), 's274: 모든 방 원자료를 동시에 받고 한 요청(alts)으로 묻는다 · 순회가 겹치지 않는다');
    assert.ok(/ChatCore\.K_SELS/.test(a) && /ChatCore\.decSels\(savedSels\)/.test(a) && /store\.put\(ChatCore\.K_SELS, enc\)/.test(a) && /PF_BURST_MS = 20000L/.test(a) && /pfAdd\(0, new PfJob\(\) \{ @Override public boolean run\(\) throws Exception \{                \/\/ 대화방 전부/.test(a) && /pfAdd\(0, new PfJob\(\) \{ @Override public boolean run\(\) throws Exception \{ return prefetchNews/.test(a), 's274: 방 목록을 적어 둬 켜자마자 모두 받는다 · 쇼핑 · 소식 · 게시판 · 대화방은 맨 앞순서 · 켠 직후 20초는 넓게');
    assert.ok(/"food"\.equals\(tab\)/.test(a) && /"food"\.equals\(ct\)/.test(a) && !/\(si\[0\] - dir\) % n/.test(a), '맛집 탭: 좌우 밀기 = 엔진이 준 sw(카테고리 칩 끝없이 · 끝에서 반대쪽 끝으로) — 앱은 계산하지 않는다(food_engine 시험이 도는 것을 확인)');
  });
  await t('s276: 앱을 켠 뒤 첫 미리 받기는 강제 — 쇼핑 · 소식 · 실시간소통의 모든 분류를 \'최근에 받았다\' 며 건너뛰지 않고 새로 받는다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/final boolean cold = prefetchAt == 0L;/.test(a) && /prefetchNews\(live\.contains\(ShellCore\.S_NEWS\), cold\)/.test(a) && /private boolean prefetchNews\(boolean live, boolean force\)/.test(a), '켠 뒤 첫 미리 받기를 알아본다 · 소식에 넘긴다');
    assert.ok(/!force && nc != null && nowMs - nc\.at < PF_SKIP_MS/.test(a) && /!force && nc != null && nc\.sig == sg/.test(a), '소식: 강제면 신선 시간으로 건너뛰지 않는다');
    assert.ok(/pfChatAll\(java\.util\.Arrays\.asList\("all"\), liveRoom, theme, sec, cold\)/.test(a) && /pfChatAll\(sels, liveRoom, theme, sec, cold && !net\)/.test(a), '실시간소통: 강제면 싱싱한 방도 새로 받는다');
    assert.ok(/boolean missing = cold \|\| pfNeeds\(key\);/.test(a) && /forceNet\.set\(cold \? Boolean\.TRUE : null\)/.test(a) && /final boolean fn = Boolean\.TRUE\.equals\(forceNet\.get\(\)\);/.test(a) && /final boolean have = !fn && c != null/.test(a), '쇼핑: 강제면 신선 시간 · ETag 로 건너뛰지 않고 전체 글을 받는다(그 스레드만)');
    assert.ok(/if \(isNotMod\(base\) && cached != null\)/.test(a) && /haveCached\("shop\|" \+ c\)/.test(a), '쇼핑: 엔진이 같다(304)고 하고 모든 분류가 있으면 분류마다 다시 받지 않는다');
  });
  await t('s283: 버스 새로고침(당기기 · 🔄 · 📍)은 방금 받은 위치를 쓰지 않고 현재 위치를 다시 확인 · 정류장 목록도 새로 · 즐겨찾기 새로고침도 위치 재확인', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), m = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/private void locateFresh\(/.test(a) && /locateNow\(8000L, 1000L, 0L, new LocCb\(\)/.test(a) && /locateFresh\(REQ_MAP_LOC, new LocCb\(\) \{[\s\S]{0,160}map\.setBusLocFresh\(/.test(a), '주변 새로고침: 지금 위치를 다시 받는다(1.3초 안에 안 오면 아는 위치로)');
    assert.ok(/LOC_BUDGET_MS = 1300L/.test(a) && /private Location bestKnownLoc\(\)/.test(a) && /map\.svb = 2200; jf =/.test(a) && /jsonFull, 5000\)/.test(a), 's283b: 위치는 1.3초 안에 안 오면 아는 위치로 진행 · 서버 도착정보 대기 2.2초 · 전체 요청 5초(3초 약속)');
    assert.ok(/map\.takeRefLoc\(\) && hasLocPerm\(\)/.test(a) && /public void setBusLocFresh\(/.test(m) && /refLoc = true; return R_BUS_REF/.test(m), '즐겨찾기 새로고침도 위치를 다시 확인(옮겼으면 주변 정류장 갱신)');
  });
  await t('s383: 버스 새로고침은 정류장 목록을 보관본 없이 다시 조회(앱 보관본 건너뛰기 + 서버 nf) · TAGO 가 빠뜨린 정류장은 D1 로 채운다', () => {
    const m = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/setBusLoc\(la, lo\); busRes\.clear\(\); stopsSaved = false; stopsT = 0; stopsFresh = true;/.test(m), '새로고침: 위치를 잡은 뒤 보관본으로 채운 목록을 비운다');
    assert.ok(/FRESH_GAP_MS = 60000L/.test(m) && /cell\.equals\(freshCell\) && now - freshAt < FRESH_GAP_MS/.test(m), '공공 API 보호: 같은 칸 1분 안 재새로고침은 보관본');
    assert.ok(/farLL\(map\.busLL, l\.getLatitude\(\), l\.getLongitude\(\), BUS_MOVE_DEG\)\) map\.setBusLoc\(/.test(fs.readFileSync(N('ShellActivity.java'), 'utf8')), '즐겨찾기 새로고침으로 위치가 옮겨진 때는 보관본(정류장 재조회는 주변 새로고침 단추만)');
    assert.ok(/stopsFresh && !skel \? ",\\"nf\\":1"/.test(m) && /stopsFresh = false; if \(primary\)/.test(m), '서버에 nf=1 을 실어 보낸다 · 일반 위치 설정은 끈다');
    const w = fs.readFileSync(path.join(__dirname, '..', 'engine', 'map-worker.js'), 'utf8');
    assert.ok(/fresh \? null : await cache\.match/.test(w) && /\(fresh \|\| sc\) \? '' : await mapSvKvGet/.test(w) && /b && b\.nf/.test(w), '서버: nf 면 데이터센터 캐시·KV 를 건너뛴다');
  });
  await t('s384: 가족 가족대화방은 카톡처럼 전체 화면 — 창을 화면에 꽉 채워(키보드가 올라오면 창이 줄어 입력줄이 키보드 바로 위에 남는다) · 돌아가기 줄 · 안쪽 여백은 상태줄/키보드만큼', () => {
    const k = fs.readFileSync(N('KidsHub.java'), 'utf8');
    assert.ok(/float hh = bottom \? sh : fixedH \? fixH : Math\.min\(dp, sh \* dg\.maxh\)/.test(k) && /if \(bottom\) w\.setLayout\(ViewGroup\.LayoutParams\.MATCH_PARENT, ViewGroup\.LayoutParams\.MATCH_PARENT\)/.test(k) && !/sh \* 0\.72f/.test(k), '대화방 창이 화면 전체(옛 72% 높이는 키보드에 입력줄이 가렸다)');
    assert.ok(/SOFT_INPUT_ADJUST_RESIZE/.test(k) && /if \(!bottom\) \{ w\.addFlags\(WindowManager\.LayoutParams\.FLAG_DIM_BEHIND\)/.test(k) && /Type\.systemBars\(\) \| android\.view\.WindowInsets\.Type\.ime\(\)/.test(k) && /closeSheet\(false\); \} \}\);\s*col\.addView\(back/.test(k), '키보드에 맞춰 줄어듦 · 흐림 없음 · 키보드/상태줄 여백 · 돌아가기');
  });
  await t('s440: 미션 창은 미션이 몇 개든 같은 크기(화면 높이의 66%) — 창 높이는 내용을 따라가지 않고, 제목·알약은 고정 · 목록은 안에서 위아래로 민다', () => {
    const k = fs.readFileSync(N('KidsHub.java'), 'utf8');
    assert.ok(/QUEST_H = 0\.66f/.test(k) && /final boolean fixedH = "quest"\.equals\(kind\)/.test(k) && /final float fixH = sh \* QUEST_H/.test(k), '미션 창만 고정 높이');
    assert.ok(/fixedH \? fixH : 100f/.test(k), '처음 창 높이도 고정 높이로(뜨면서 크기가 바뀌지 않게)');
  });
  await t('s441: 탑승 안내는 경로 마지막 도착 예정 + 10분이 지나면 스스로 끝난다(GPS 를 계속 쓰지 않게) — 되살리지도 않고, 앱이 끝난 안내를 다시 켜지도 않는다', () => {
    const rc = fs.readFileSync(N('RideCore.java'), 'utf8'), rs = fs.readFileSync(N('RideService.java'), 'utf8'), sa = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/END_GRACE_MS = 10 \* 60 \* 1000L/.test(rc) && /public long deadlineMs\(\)/.test(rc) && /Boolean\.TRUE\.equals\(q\.get\("fin"\)\)/.test(rc), '마지막 정류장(fin) 도착 예정 + 10분');
    assert.ok(/long dl = r\.deadlineMs\(\); if \(dl > 0L && nowMs > dl\) return null;/.test(rc), '시간이 지난 저장본은 되살리지 않는다');
    assert.ok(/core\.deadlineMs\(\)[^]*?finishRide\("timeout"\)/.test(rs) && /"user"\.equals\(reason\) \|\| "timeout"\.equals\(reason\)/.test(rs), '매 걸음 시각을 보고 넘으면 정상 종료(저장본 삭제)');
    assert.ok(/"timeout"\.equals\(RideService\.endReason\)/.test(sa), '앱은 시간이 다 돼 끝난 안내를 뜻밖의 끝으로 보고 다시 켜지 않는다');
  });
  await t('s385: 가족대화 읽음 표시(안 읽은 글 옆 1) · 알림은 가족 화면(대화)을 보고 있을 때만 숨긴다 — 앱이 앞에 있어도 다른 탭이면 알림', () => {
    const k = fs.readFileSync(N('KidsHub.java'), 'utf8'), kp = fs.readFileSync(N('KidsPush.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/m\.put\("mine", true\); m\.put\("un", true\);/.test(k), '방금 보낸 글(낙관적 표시)도 안 읽음으로');
    assert.ok(/PendingIntent\.getActivity\(c, 7701 \+ \(key\.hashCode\(\) & 0xffff\)/.test(kp) && !/getActivity\(c, 7701, it/.test(kp), 's542: 가족 알림마다 누름 동작이 따로(긴급 호출 알림이 뒤에 온 대화 알림에 덮이지 않게)');
    assert.ok(/"unlink"\.equals\(k\) && h != null/.test(kp) && /hh\.refreshLink\(true\)/.test(kp), 's542: 가족구성원이 끊었다는 알림이 오면 연결 상태를 곧바로 다시 받는다');
    assert.ok(/static volatile KidsHub hub;/.test(kp) && /h != null && h\.viewing\(\)\) \{ cue\(getApplicationContext\(\)\); return; \}/.test(kp) && !/KidsPush\.fg/.test(k) && /public boolean viewing\(\) \{ return open && !paused; \}/.test(k), '알림 숨김: 가족 화면을 볼 때만(앱이 앞이어도 다른 탭이면 알림)');
    assert.ok(/n\.un = optBool\(m, "un", false\)/.test(sc) && /it\.unW = n\.un/.test(sc) && /it\.unW > 0f\) \{ setText\(ScreenCore\.MSG_TIME, true, pal\[R_GOLD\]\); cv\.drawText\("1"/.test(sv), '말풍선 un → 시각 앞 노란 1');
  });
  await t('s281: 역 입력 즉시 후보 · 저장 단추 없이 자동 저장 · 시각은 팝업(칸을 바로 켬) · 알림을 누르면 앱 안 브리핑 창 → 출근/퇴근하기 = 자동 경로탐색', async () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), cm = fs.readFileSync(N('CmCore.java'), 'utf8'), al = fs.readFileSync(N('CommuteAlarm.java'), 'utf8');
    const sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/return R_RENDER \| R_BUS;/.test(cm) && /deb\.trailing\("cmq", 40L/.test(a) && /if \(\(r & CmCore\.R_RENDER\) != 0\) cmReload\(\);\s*if \(\(r & CmCore\.R_BUS\) != 0\) cmBusSearch/.test(a), '지하철역 후보를 먼저 바로 그리고 버스정류장은 오는 대로 한 번 더 · 0.04초 기다림');
    assert.ok(/n\.nobtn = optBool\(m, "nobtn", false\)/.test(sc) && /it\.sw <= 0f\) return;/.test(sv) && /public int blurInline\(/.test(cm), '저장 단추 없는 입력칸(nobtn) · 벗어나면 자동 저장');
    assert.ok(/n\.grp = optStr\(m, "grp"/.test(sc) && /private void pickGrp\(ScreenCore\.Item pi\)/.test(sv) && /pi\.gk\.length\(\) > 0\) pickGrp\(pi\)/.test(sv), '같은 묶음(grp) 단추는 눌리면 앱이 바로 켜 보인다');
    assert.ok(/private void cmPrefetchTp\(\)/.test(a) && /tpCache\.get\(url\)/.test(a) && /public static String tpPopFacts\(/.test(cm) && /final boolean tpPop = "cm"\.equals\(page\) && cm\.pop && "tp"\.equals\(cm\.sub\)/.test(a), '시각 팝업 화면은 미리 받아 두고 가운데 팝업으로 연다');
    assert.ok(/EXTRA_CB_KIND/.test(al) && /static void captureBrief\(Intent it\)/.test(al) && /WidgetCore\.goIntent\(c, "eve"\.equals\(kind\) \? "eve" : "morn"\)/.test(al) && /\.putExtra\(EXTRA_CB_BODY, text\)/.test(al), '알림: 누르면 브리핑 글을 실어 앱을 열고 · [출근하기]/[퇴근하기] 단추');
    assert.ok(/private void briefLaunch\(\)/.test(a) && /openSetPage\("cmb"\)/.test(a) && /private void cmbAct\(String v\)/.test(a) && /startCommuteRoute\(k\)/.test(a) && /private void startCommuteRoute\(final String go\)/.test(a) && /setHomeFields\(\);\s*goRoute\(\);/.test(a), '알림 창 [확인] 닫기 · [출근하기] = 장소를 넣고 자동 경로탐색(goRoute)');
  });
  await t('s280: 입력칸의 긴 글자(편집 중 아닐 때)는 … 으로 줄여 보이고, 편집을 시작하면 전체 · 후보 줄은 이름 전체', async () => {
    const v = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/private String inbarShown\(ScreenCore\.Item it, String v\)/.test(v) && /cv\.drawText\(empty \? it\.label : inbarShown\(it, empty \? it\.label : v\), it\.textX/.test(v) && /inbarMemo/.test(v) && /tp\.measureText\(v\) > maxW/.test(v), '입력칸 글자가 자리보다 길면 … (같은 글 · 같은 폭은 계산 기억)');
  });

  await t('s278: 출퇴근 브리핑은 설정 화면 안에 · 장소는 같은 화면 입력칸(하위 화면으로 안 간다) · 시각 고르기만 시트', async () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const cm = fs.readFileSync(N('CmCore.java'), 'utf8');
    const sh = fs.readFileSync(N('ShellCore.java'), 'utf8');
    assert.ok(/\\"cmi\\":1,\\"cmf\\":"\)\.append\(CmCore\.inlineFacts\(st\)\)/.test(sh) || /cmi.{0,12}1.{0,20}cmh.{0,12}1.{0,30}cmf.{0,20}CmCore\.inlineFacts\(st\)/.test(sh), '설정 요청에 새 앱 표시(cmi)와 출퇴근 기기 사실(cmf)을 싣는다');
    assert.ok(/public static volatile String inlX/.test(cm) && /public void focusInline\(/.test(cm) && /public int onInline\(/.test(cm) && /public boolean endInline\(/.test(cm) && /v\.startsWith\("pk\.save\."\)/.test(cm) && /"pk\.n"\.equals\(v\)/.test(cm), '고치는 중인 칸 · 글자 · 후보를 요청에 싣고, 저장/지하철 후보 눌림을 받는다');
    assert.ok(/cmInlineOwns\(a\)/.test(a) && /private void cmInlineAct\(/.test(a) && /private void cmText\(final String k/.test(a) && /key\.startsWith\("cmp\."\)\) \{ cmText\(key\.substring\(4\)/.test(a) && /a\.v\.startsWith\("pk\."\)\) \{ cmInlineAct\("call", a\.v, null, false, q\)/.test(a), '설정 화면의 눌림 · 입력 이벤트가 출퇴근 패널로 간다');
    assert.ok(/private void cmReload\(\)/.test(a) && /present\(v, txt, true\);/.test(a.slice(a.indexOf('private void cmReload()'), a.indexOf('private void cmReload()') + 1600)), '화면을 새로 받아도 위치 · 입력은 그대로(keep)');
    assert.ok(/if \("tp"\.equals\(cm\.sub\)\) \{ cm\.pop = true; openSetPage\("cm"\); cmFromInline = true; return; \}/.test(a) && /if \(cmFromInline && cm\.sub\.length\(\) == 0\) \{ cmFromInline = false; cm\.pop = false; closeSheet\(\); cmReload\(\); return; \}/.test(a), '시각 고르기만 팝업으로 열고 마치면 닫고 설정 화면을 새로');
    assert.ok(/cm\.blurInline\(store, k, typed\)/.test(a) && /postDelayed[\s\S]{0,500}350L/.test(a.slice(a.indexOf('private void cmText('), a.indexOf('private void cmText(') + 1800)), '입력칸을 벗어나면 친 글자를 자동 저장한다(후보 줄을 누르는 동안은 기다림) — s281');
  });

  await t('s277: 분류를 오가도 안 끊긴다 — 이웃 분류는 뒤 스레드에서 미리 읽고 배치하고 · 큰 그림도 미리 풀고 · 채팅 읽기 한 번 · 테마 중복 적용 없음', async () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const v = fs.readFileSync(N('ScreenView.java'), 'utf8');
    const c = fs.readFileSync(N('ChatCore.java'), 'utf8');
    assert.ok(/private void neighborPre\(ScreenView v, ScreenCore\.Screen sc, String ck\)/.test(a) && /sc\.swT\.get\(sc\.swK\)/.test(a) && /ioExec\.execute[\s\S]{0,300}body\.preLayout\(n\)/.test(a) && /neighborPre\(v, sc0, ck\)/.test(a), '엔진 표(sw.t)의 이웃 분류를 뒤에서 읽고 배치까지');
    assert.ok(/public void preLayout\(final ScreenCore\.Screen s\)/.test(v) && /s\.fitNode != null/.test(v) && /PRE_EX\.execute/.test(v) && /private ScreenCore\.Layout takePre\(float w, float h\)/.test(v) && /ScreenCore\.Layout pl = takePre\(getWidth\(\) \/ dpr, getHeight\(\) \/ dpr\); lay = pl != null \? pl : ScreenCore\.layout/.test(v), '같은 ScreenCore.layout 을 뒤에서 돌려 두고 한 번 쓰고 버린다(남는 세로 채우는 화면 제외)');
    assert.ok(/static void preDecode\(String url, int w, int h\)/.test(v) && /ImageBank\.preDecode\(it\.img/.test(v) && /\(\+\+trimN & 15\) != 0/.test(v), '처음 보일 그림을 미리 풀고 · 파일 캐시 정리는 열여섯 장에 한 번');
    assert.ok(/plMemo\.get\(json\)/.test(c) && /private int\[\] lastPal;/.test(a) && /Arrays\.equals\(lastPal, pal\)\) return;/.test(a), '채팅 info.pl 읽기 기억 · 색이 같으면 다시 입히지 않는다');
    assert.ok(/body\.preLayout\(n\)[\s\S]{0,120}\/\/ 글 읽기 \+ 배치를 미리|글 읽기 \+ 배치를 미리/.test(a), '채팅 앞뒤 방 미리받기도 배치까지');
  });
  await t('s275: 같은 화면에서 분류만 바꿀 때, 메모리에서 밀려난 분류가 디스크에 있으면 네트워크를 기다리지 않고 바로 올린다 · 화면 캐시 한도 180', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    const ad = a.slice(a.indexOf('private void adoptDisk('), a.indexOf('private void adoptDisk(') + 1200);
    assert.ok(/shownKey\.get\(v\)/.test(ad) && /otherShown = sk != null && !key\.equals\(sk\)/.test(ad) && /skelViews\.contains\(v\) \|\| otherShown/.test(ad), '디스크에서 읽은 화면이 이 칸이 기다리는 열쇠이고 다른 분류가 떠 있으면 올린다');
    assert.ok(/private void shownKeyPut\(ScreenView v\)/.test(a) && /shownJson\.put\(v, json\); shownKeyPut\(v\); skelViews\.remove\(v\);/.test(a) && /if \(v != sheetView\) \{ shownJson\.put\(v, json\); shownKeyPut\(v\); neighborPre\(v, sc, ck\);/.test(a), '지금 보이는 화면의 열쇠를 적는다(캐시로 올릴 때 · 받아 올릴 때)');
    assert.ok(!/shownJson\.remove\(v\);(?! shownKey\.remove\(v\);)/.test(a), '화면을 비우면 열쇠도 지운다');
    assert.ok(/boolean over = size\(\) > 180;/.test(a), '화면 글 메모리 캐시 180칸(미리 받은 분류가 밀려나지 않게)');
  });
  await t('s237: 경고 테두리는 카드 모양을 그대로 두고 빛만 둘레를 따라 달린다 · 추천 버튼 글은 엔진 값 · 앱 종료 줄 3분/자동 종료 5분은 엔진 · 추천은 받아 둔 글이 없으면 바로 받는다', () => {
    const o = fs.readFileSync(N('RideOverlay.java'), 'utf8'), ov = fs.readFileSync(N('OvCore.java'), 'utf8'), rc = fs.readFileSync(N('RideCore.java'), 'utf8'), rs = fs.readFileSync(N('RideService.java'), 'utf8');
    const b = o.slice(o.indexOf('private final class Border'), o.indexOf('private static boolean hit('));
    assert.ok(!/cv\.rotate|SweepGradient|setShader/.test(b), '카드(테두리)를 돌리지 않는다');
    assert.ok(/PathMeasure/.test(b) && /OvCore\.ringAlpha\(pos, head\)/.test(b) && /ValueAnimator\.ofFloat\(0f, 1f\)/.test(b) && /OvCore\.spinMs\(m\)/.test(b), '둘레 조각 길 + 빛 위치(head)만 움직인다');
    assert.ok(!/new (Path|RectF|Paint|android\.graphics\.Path)/.test(b.slice(b.indexOf('protected void onDraw'))), '그릴 때 새 객체 없음');
    assert.ok(/public static double glow\(/.test(ov) && /public static double ringAlpha\(/.test(ov));
    assert.ok(/BoardCore\.s\(ad\.get\("go"\), 8\)/.test(rc) && /length\(\) == 0\) r\.go = shop/.test(rc), '버튼 글은 엔진이 준 값(없으면 예전 이름)');
    assert.ok(/recoLive/.test(rs) && /RecoNotify\.send\(app, body, core\)/.test(rs), '추천: 받아 둔 글이 없으면 바로 받는다');
  });
  await t('s262: 쿠팡 추천 최근 상품 — 요청에 shopRecent 를 실어 보내고(바로 받기·미리 받기) 알림을 띄운 뒤에만 기억한다', async () => {
    const rn = fs.readFileSync(N('RecoNotify.java'), 'utf8'), rs = fs.readFileSync(N('RideService.java'), 'utf8');
    assert.ok(/body = withRecent\(c, body\);[\s\S]{0,200}NetPost\.post\(ShellCore\.BASE \+ "\/reco-text", body/.test(rn), '바로 받기: 보내기 전에 최근 상품을 실어 보낸다');
    assert.ok(/deliver\(c, t\[0\], t\[1\], ad, core\);\s*remember\(c, r\.body\);/.test(rn) && /deliver\(c, t\[0\], t\[1\], ad, core\);\s*remember\(c, resp\);/.test(rn), '띄운 뒤에만 기억(받아 둔 글 · 바로 받은 글 둘 다)');
    assert.ok(/RecoNotify\.withRecent\(getApplicationContext\(\), RideLocal\.prefetchBody\(reqBody, resp\)\)/.test(rs), '미리 받기도 최근 상품을 실어 보낸다');
  });
  await t('s263: 탭 안 카테고리 미리 받기 — 쇼핑은 엔진이 모든 카테고리를 한 번에(alts) · 노선도 호선 칩은 묶음으로 · 날씨용 위치를 싣는다', async () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/private String shopCallAll\(String ck, String cat\)[\s\S]{0,200}shopCall0\(ck, cat, true\)/.test(a), '쇼핑 미리 받기는 alts 로 한 번에 받는다');
    assert.ok(/base = shopCallAll\(key, store\.get\(ShellCore\.K_SHOP_CAT, ""\)\);[\s\S]{0,260}if \(shopAltsOk\) return net;/.test(a), 'alts 가 오면 끝 · 아니면(옛 워커) 아래에서 하나씩');
    assert.ok(/m\.remove\("alts"\)[\s\S]{0,600}prefetchPut\(k, js, false\)/.test(a) && /prefetchPut\(ck, cur, false\);/.test(a), 'alts 를 떼어 카테고리별 캐시에 넣고 지금 화면은 뗀 글로 덮는다');
    assert.ok(/ShellCore\.shopUrl\(cat, all, pfLL\(\)\)/.test(a) && /\\"alts\\":1/.test(a), '주소·본문에 alts 와 날씨용 위치');
    assert.ok(/startsWith\("f:"\)[\s\S]{0,700}pfBatch\(fe\)/.test(a), '노선도 지하철 호선 칩(f:)마다 머리·본문을 묶음으로 미리 받는다');
    const w = fs.readFileSync(path.join(ROOT, 'engine/shop-worker.js'), 'utf8');
    assert.ok(/alts: q\.get\("alts"\) === "1"/.test(w) && /setTimeout\(function \(\) \{ res\(null\); \}, 2500\)/.test(w), '워커: alts 를 받고 날씨는 2.5초 안에');
  });
  await t('s265: 타임라인 — 앞 여백 없이 왼쪽 끝에서 시작 · 손 놓고 10초 뒤 스프링으로 마커 가운데 복귀', async () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/float lead = 0f, lastW = 0f;/.test(sc) && !/lead = Math\.max\(0f, width \/ 2f/.test(sc), '앞쪽 여백(lead)이 없다');
    assert.ok(/float endX = tx \+ n\.padR;/.test(sc) && !/lastW > 0f \? tx - lastW/.test(sc), 's285: 끝에도 여백 없이 — 마지막 칸에서 멈춘다(오른쪽 공백이 안 보인다)');
    assert.ok(/BAND_RETURN_MS = 10000L/.test(sv) && /long wait = BAND_RETURN_MS - \(SystemClock\.uptimeMillis\(\) - bandUserT\)/.test(sv), '놓은 뒤 10초');
    assert.ok(/postInvalidateDelayed\(Math\.min\(wait, 1000L\)\)/.test(sv) && /bandVel = bandVel \* 0\.78f \+ dlt \* 0\.045f/.test(sv), '쉬는 동안에도 깨어나고 스프링으로 돌아온다');
    assert.ok(/if \(flingBand && !flingX\.isFinished\(\)\) bandUserT = SystemClock\.uptimeMillis\(\);/.test(sv), '밀어서 미끄러지는 동안도 만지는 중');
  });
  await t('s265: 버스 번호 고르기 — 줄마다 번호를 엔진에 돌려준다(앱은 계산하지 않는다)', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), rc = fs.readFileSync(N('RideCore.java'), 'utf8');
    assert.ok(/nos\.add\(nv == null \? "" : String\.valueOf\(nv\)\)/.test(a) && /autoNo = String\.valueOf/.test(a), '줄마다 no · 자동 선택 no 를 읽는다');
    assert.ok(/startBody\(ShellCore\.CAP, facts, off, pfl, ms\.get\(ix\), ix < nos\.size\(\) \? nos\.get\(ix\) : ""\)/.test(a) && /startBody\(ShellCore\.CAP, facts, off, pfl, autoMs, autoNo\)/.test(a), '고른 줄의 번호를 시작 요청에 싣는다');
    assert.ok(/String pickNo\) \{/.test(rc) && /\\"no\\":" \+ ShellCore\.q\(pickNo\)/.test(rc), 'RideCore: r.pick.no');
  });
  await t('s236: 좌우 밀기가 막히지 않고 부드럽게(손가락 1:1 · 빠른 쓸기 · 비스듬히 시작해도 가로로 전환 · 스프링 복귀) · 아래로 당겨 새로고침(스프링)', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/SW_FLING_DP = 520f/.test(sv) && /vx9 \* sdx > 0f/.test(sv) && /SW_LOCK_SW = 1\.0f/.test(sv) && /SW_RECOVER_DP = 36f/.test(sv) && /scrollY = swScroll0; flingY\.forceFinished\(true\); mode = 9;/.test(sv), '빠른 쓸기 인식 · 가로 판정 1.0 · 세로로 잡혀도 확실히 가로면 전환');
    assert.ok(/SW_DRAG_DP = 88f/.test(sv) && /Math\.exp\(-Math\.abs\(dd9\) \/ SW_DRAG_DP\)/.test(sv) && /springF\(el <= 0L \? 0f : el \/ 1000f, 0\.62f, 13f\)/.test(sv), '손가락을 1:1 로 따라가다 고무줄 · 놓으면 스프링으로 제자리');
    assert.ok(/public interface PullHost/.test(sv) && /pullAllowed && \(pullY > 0f \|\| \(scrollY <= 0f && ddp > 0f\)\)/.test(sv) && /pullFrom \* springF\(pt, 0\.42f, 11f\)/.test(sv) && /pullY >= PULL_TRIG && pullHost != null/.test(sv) && /cv\.translate\(0f, lay\.headH - scrollY \+ pullNow\)/.test(sv), '맨 위에서 아래로 당기면 고무줄 → 놓으면 스프링 + 충분히 당겼으면 새로고침');
    assert.ok(/setPullHost\(new ScreenView\.PullHost\(\)/.test(a) && /"map"\.equals\(ct\) && "bus"\.equals\(map\.mode\(\)\)/.test(a) && /a\.v = "mp\.rf"; hostBody\.handle\(a, false\)/.test(a), '버스 탭(🔄 와 같은 mp.rf) · 맛집 탭에서 당겨 새로고침');
  });
  await t('s239: 세부경로 현재위치 점 맥박은 화면 전체를 매 프레임 다시 그리지 않는다(점 자리만 초당 30번 · 전체는 1초에 한 번)', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(!/if \(tdAct \|\| tdAnim\) postInvalidateOnAnimation\(\)/.test(sv), '예전 매 프레임 전체 그리기가 없다');
    assert.ok(/if \(tdAnim\) postInvalidateOnAnimation\(\);\s*else if \(tdAct && isShown\(\)\)/.test(sv) && /now - tdFullT >= 1000L/.test(sv) && /postInvalidateDelayed\(33L, Math\.max\(0, Math\.round\(tdX0 \* dpr\)\)/.test(sv), '점 자리만 33ms · 전체는 1초에 한 번');
    assert.ok(/tdFirst/.test(sv) && /tdX0 = Math\.min\(tdX0, ax\)/.test(sv), '맥박 자리를 그릴 때 모은다');
  });
  await t('s285: 설정창 역 제안 — 더 새 응답이면 적용(앞선 빠른 응답을 버리지 않는다) · 40ms 디바운스 · 알림만 소요 요청', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/if \(my <= seqCmApplied \|\| txt\.length\(\) == 0/.test(a) && /seqCmApplied = my;/.test(a), '적용 규칙');
    assert.ok(/deb\.trailing\("cmq", 40L/.test(a), '40ms');
    assert.ok(/"\,\\"eta\\":1"/.test(fs.readFileSync(N('CmCore.java'), 'utf8')), 'CmCore eta');
    assert.ok(/CmCore\.briefBody\(st, kind, System\.currentTimeMillis\(\), gps, true\)/.test(fs.readFileSync(N('CommuteAlarm.java'), 'utf8')), '알림은 eta 요청');
    { const al2 = fs.readFileSync(N('CommuteAlarm.java'), 'utf8'); assert.ok(/K_OCC_FP/.test(al2) && /fp\.equals\(st\.get\(K_OCC_FP/.test(al2) && /resp == null \|\| resp\.length\(\) == 0\) return/.test(al2), 's356: 알람 시각을 못 받아도(오프라인 재부팅) 같은 설정의 마지막 답으로 다시 건다'); }
  });
  await t('s286: 소통방 좌우 밀기 안전장치 — 늦게 온 옛 방 화면은 올리지 않고 · 칸 기억은 지금 고른 방 기준 · 넘기는 중엔 6초 새로고침이 끼지 않고 · 흐릿한 떠오름 없이 바로 · 이웃 방은 밀자마자 받는다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sw = fs.readFileSync(N('SwipeCore.java'), 'utf8');
    assert.ok(/if \(!my\.live\(\)\) return;\s*if \(!sel\.equals\(chat\.sel\(\)\)\) return;[^\n]*\n\s*present\(v, txt, keep\);/.test(a), '옛 방 화면은 올리지 않는다');
    assert.ok(/swc\.onScreen\(sc, tab, "community"\.equals\(tab\) \? chat\.sel\(\) : ""\)/.test(a) && /void onScreen\(ScreenCore\.Screen sc, String tab, String want\)/.test(sw) && /!want\.equals\(sc\.swK\)\) \{\s*if \(tbl != null && tbl\.containsKey\(want\)\) cur = want;\s*return;/.test(sw), '칸 기억은 지금 고른 방 기준');
    assert.ok(/chat\.select\(a\.v\); chatSwipeAt = android\.os\.SystemClock\.uptimeMillis\(\);/.test(a) && /uptimeMillis\(\) - chatSwipeAt < 400L\) return;\s*chatLiveStart\(sel\);/.test(a), '넘기는 중에는 새로고침이 끼지 않는다');
    assert.ok(/!\(ck != null && ck\.startsWith\(ShellCore\.S_CHAT \+ "\|"\)\)\) fadeIn\(v\)/.test(a), '소통방은 흐릿하게 떠오르지 않는다');
    assert.ok(/chatWarmSoon\(\);\s*\/\/ 이웃 방은 멈출 때까지/.test(a) && /n - chatWarmAt >= 500L\) \{ chatWarmAt = n; chatWarmRun\(\); return; \}/.test(a) && /chatWarmBusy\.add\(sel\)/.test(a) && /chatWarmSoon\(\); chatBgKick\(\); return;/.test(a), '이웃 방은 밀자마자 · 열 때 모든 방을 바로');
  });
  await t('s289: 소통방 — 받은 방 기준으로 묻는다(다른 방 화면이 이 방 열쇠로 캐시에 안 들어간다) · 글 못 받은 미리받기는 캐시에 안 남긴다 · 버스: 같은 동네 이웃 칸의 최근 화면을 회색 뼈대 대신 먼저', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8');
    assert.ok(/return chat\.requestFor\(sel, true, ShellCore\.CAP/.test(a) && !/return chat\.request\(ShellCore\.CAP/.test(a), '받은 방(sel)으로 묻는다');
    assert.ok(/if \(!\("all"\.equals\(sel\) \? pfChatN\.hasTalks\(\) : pfChatN\.hasRoom\(sel\)\)\) return false;/.test(a), '글을 못 받았으면 캐시에 남기지 않는다');
    assert.ok(/private String nearBusKey\(String cell\)/.test(a) && /MapCore\.cellsNear\(c, cell, 3\) && cacheGet\(k, true\) != null/.test(a) && /String nk = cell\.length\(\) > 0 \? nearBusKey\(cell\) : null;/.test(a) && /MapCore\.cellsNear\(cell, store\.get\("bsk_cell", ""\), 3\)/.test(a), '버스: 이웃 칸 최근 화면 · 뼈대');
  });
  await t('s291: 소통방 롱폴 — 6초 새로 받기 대신 붙들고 기다리는 요청 · 방을 바꾸면 앞 요청을 끊고 · 화면을 떠나면 끊고 · 옛 서버는 6초 간격으로 대신 · 가장 나중 것만 쓴다(Latest)', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), np = fs.readFileSync(N('NetPost.java'), 'utf8'), lt = fs.readFileSync(N('Latest.java'), 'utf8');
    assert.ok(!/import android/.test(lt) && /public synchronized Token begin\(\)/.test(lt) && /public void onCancel\(Runnable r\)/.test(lt), 'Latest 는 순수 자바(android 없음)');
    assert.ok(/public static Res getLive\(String url, int readMs, Latest\.Token tok\)/.test(np) && /tok\.onCancel\(new Runnable\(\) \{ @Override public void run\(\) \{ try \{ cc\.disconnect\(\)/.test(np) && !/PerfLog\.net[^\n]*getLive/.test(np), '롱폴 요청: 취소되면 연결을 끊고 · 반응 속도 기록에는 넣지 않는다');
    assert.ok(/private final Runnable chatTick[\s\S]{0,400}if \(!chatVisible\(\)\) \{ chatLive\.cancel\(\); chatLiveTok = null; return; \}[\s\S]{0,120}chatLiveCheck\(\);[\s\S]{0,80}postDelayed\(this, 1000L\)/.test(a), '1초 감시자: 화면을 떠나면 끊는다');
    assert.ok(/final Latest\.Token t = chatLive\.begin\(\);/.test(a) && /NetPost\.getLive\(url, CHAT_LIVE_READ_MS, t\)/.test(a) && /CHAT_LIVE_WAIT_S = 18, CHAT_LIVE_READ_MS = 24000/.test(a), '방마다 표를 받아 롱폴(서버 18초 · 읽기 24초)');
    assert.ok(/ChatCore\.liveFlag\(r\.body\)/.test(a) && /fl < 0 \? CHAT_POLL_MS - dt/.test(a) && /now - chatLiveBuildAt > 30000L/.test(a), '옛 서버는 6초 간격 · 조용해도 30초에 한 번 다시 그림');
    assert.ok(/synchronized \(chat\) \{ got = "all"\.equals\(sel\)/.test(a) && /synchronized \(chat\) \{ if \(rr\.status == 200\) chat\.addRoom/.test(a) && /synchronized \(chat\) \{ return chat\.requestFor/.test(a), '소통방 상태는 한 번에 한 스레드만 바꾼다');
    assert.ok(/final Latest\.Token my = chatLatest\.begin\(\)/.test(a) && !/\+\+seqChat|my != seqChat/.test(a), '화면 받기도 Latest 로(순번표 제거)');
    assert.ok(/if \(chatFetching > 0\) \{ chatRebuildAgain = true; return; \}/.test(a) && /chatFetching == 0 && chatRebuildAgain/.test(a), '사람이 연 받기를 라이브가 가로채지 않고 끝난 뒤 한 번 더');
    assert.ok(/loadChat\(body, shown, true\); chatWarmSoon\(\); chatLiveCheck\(\);/.test(a) && /onPause\(\) \{ resumed = false; chatLive\.cancel\(\)/.test(a), '방을 고르면 곧바로 새 방으로 다시 걸고 · onPause 에서 끊는다');
    assert.ok(/chatNoticesMaybe\(\);/.test(a) && /chatNoticeBusy/.test(a), '공지는 60초에 한 번(바뀐 때만 다시 그림)');
  });
  await t('s241: 반응 속도 기록 · 글자 폭 기억 — 숫자 몇 개만 모으고(내용 없음) 개발자 도구에서 읽는다', () => {
    const np = fs.readFileSync(N('NetPost.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ShellCore.java'), 'utf8'), a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), pl = fs.readFileSync(N('PerfLog.java'), 'utf8');
    assert.ok(!/import android/.test(pl) && /synchronized void draw\(/.test(pl) && /synchronized void layout\(/.test(pl) && /synchronized void net\(/.test(pl) && /MAX_PATHS = 40/.test(pl), 'PerfLog: 순수 자바 · 경로 40개까지');
    assert.ok(/final long t0 = PerfLog\.now\(\)/.test(np) && /PerfLog\.net\(url, t0, /.test(np), '서버 요청 시간을 잰다(NetPost.send 한 곳)');
    assert.ok(/final long pt0 = PerfLog\.now\(\);[\s\S]{0,120}drawAll\(cv\);\s*PerfLog\.draw\(pt0\)/.test(sv) && /PerfLog\.layout\(plt0\)/.test(sv), '그리기 · 화면 구성 시간을 잰다');
    assert.ok(/widthMemo/.test(sv) && /memoDpr != dpr/.test(sv) && /widthMemo\.size\(\) > 6000/.test(sv), '글자 폭 기억(밀도가 바뀌면 비움 · 6000개 넘으면 비움)');
    assert.ok(/"perf\.reset"\.equals\(v\)\) \{ PerfLog\.reset\(\); return PG_RENDER;/.test(sc), '기록 지우기');
    assert.ok(/PerfLog\.begin\("bus\.stops"\)[\s\S]{0,80}PerfLog\.begin\("bus\.arr"\)/.test(a) && /PerfLog\.end\("bus\.stops", "버스 진입→정류장"\)/.test(a) && /PerfLog\.end\("bus\.arr", "버스 진입→도착정보"\)/.test(a) && /PerfLog\.end\("bus\.first", "버스 진입→첫 도착정보"\)/.test(a), 's290: 버스 진입→정류장·첫 도착정보·전체 구간 시간');
    assert.ok(/PerfLog\.span\("버스 직접 받기 한 바퀴", rnd0\)/.test(a), 's292: 기기가 직접 받는 바퀴 시간');
    assert.ok(/PerfLog\.begin\("chat\.sw"\)/.test(a) && /PerfLog\.end\("chat\.sw", "소통방 전환\(받아 둔 방\)"\)/.test(a) && /PerfLog\.end\("chat\.sw", "소통방 전환\(못 받은 방\)"\)/.test(a) && /PerfLog\.end\("chat\.ld", "소통방 받기→화면"\)/.test(a), 's290: 소통방 전환 구간 시간');
    assert.ok(/PerfLog\.parseServerTiming\(c\.getHeaderField\("Server-Timing"\)\)/.test(np), 's290: 서버 처리 시간(Server-Timing)을 읽는다');
    assert.ok(/DevCore\.withPerf\(DevCore\.pageFacts\(devPh, devLeft\(\), devStopped\), PerfLog\.snapshot\(\)\)/.test(a), '개발자 도구를 열 때 기록을 보낸다');
  });
  await t('장거리 접었다 펴기·미리받기·고정(s307): 한 줄만 보이다 눌러 아래로 스프링 펼침 · 모든 편을 미리 받아 두고 누르면 통신 없이 바꿈 · 장거리 결과는 다시 받아 바꾸지 않는다', () => {
    const v = fs.readFileSync(N('ScreenView.java'), 'utf8'), a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), hm = fs.readFileSync(N('HomeCore.java'), 'utf8');
    assert.ok(/private void toggleFold\(ScreenCore\.Item it, boolean open\)/.test(v) && /FOLD_MS/.test(v) && /1f - spring\(/.test(v.slice(v.indexOf('private float pickVisH('), v.indexOf('private void toggleFold('))), '펼침·접힘은 스프링으로(살짝 지나쳤다 되돌아)');
    assert.ok(/foldDy/.test(v) && /sdy != 0f\) \{ cv\.save\(\); cv\.translate\(0f, sdy\)/.test(v) && /bit\.h \+= gh/.test(v), '목록 아래 칸들이 같이 내려가고 올라오며 카드(패널)도 같이 늘어난다');
    assert.ok(/if \(it\.fold && !it\.open\) \{ blurInput\(\); toggleFold\(it, true\); return; \}/.test(v) && /ScreenCore\.pickSelect\(screen, it\.key, i\); toggleFold\(it, false\)/.test(v), '접힌 한 줄을 누르면 펼치고 · 고르면 접는다');
    assert.ok(/ScreenCore\.applyFold\(screen, foldOpen, foldSig\)/.test(v) && /!foldOpen\.isEmpty\(\)\) return null/.test(v), '배치 전에 펼침 상태를 넣고 · 펼침이 있으면 미리 배치본을 쓰지 않는다');
    assert.ok(!/new Path|new RectF|new Paint/.test(v.slice(v.indexOf('private void drawPick('), v.indexOf('private static final float INBAR_BTN_R'))), '목록을 그릴 때 새 객체 없음');
    assert.ok(/private void maybePrefetchLd\(\)/.test(a) && /maybeFetchNotes\(\); maybePrefetchLd\(\)/.test(a) && /home\.ld2Raw = hit; home\.touch\(\)/.test(a) && /qs\.size\(\) > 8/.test(a) && /w < 3/.test(a), '모든 편을 뒤에서 3개씩 병렬로 미리 받아 두고(최대 8) 누르면 통신 없이 바꾼다');
    assert.ok(/private void ldWarmScreens\(/.test(a) && /"\/screen\/result"/.test(a.slice(a.indexOf('private void ldWarmScreens('))) && /ldScr\.put\(key/.test(a) && /resPut\(home\.dataRev \+ ":" \+ home\.resTab/.test(a) && /hcJson = sc\[1\]/.test(a), '결과 카드·브리핑 화면까지 미리 만들어 두었다가 고르면 그 화면을 바로 쓴다(s308)');
    assert.ok(/ldFly\.contains\(key\)\) \{ ldWant = key;/.test(a), '오는 중인 편을 누르면 새로 묻지 않고 그 응답을 기다린다');
    assert.ok(/public boolean hasLdRoute\(\)/.test(hm) && /if \(home\.hasLdRoute\(\)\) return;/.test(a) && /home\.hasLdRoute\(\)\) return;\s*\n\s*final long rb2 = [^\n]*\n\s*String u = url\.replaceFirst/.test(a), '장거리 결과는 실시간 재조회로 바꾸지 않는다(처음 찾은 것으로 고정)');
  });
  await t('안내 종료 = 여정 종료(s309): 경로 · 도착지를 비우고 도착지를 넣기 전 첫 홈 화면으로', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), st = a.slice(a.indexOf('private void stopRide()'), a.indexOf('private long reviveAt;'));
    assert.ok(/home\.endJourney\(\)/.test(st) && /setHomeFields\(\)/.test(st) && /RideService\.stop\(this\)/.test(st), '안내 종료가 여정 종료까지 한다');
  });
  await t('결과 카드 좌우 밀기(s311): 카드 안에서만 · 엔진 표대로 탭 순환 · 탭마다 결과 화면과 브리핑을 미리 받아 즉시 전환', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), shc = fs.readFileSync(N('ShellCore.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/n\.swp = optBool\(m, "swp", false\)/.test(sc) && /pn\.swp = n\.swp/.test(sc), 'panel swp 를 읽어 카드 칸에 단다');
    assert.ok(/private boolean swOutside\(float px, float py\)/.test(sv) && /swOutside\(x, y\) \|\|/.test(sv) && /it\.kind == ScreenCore\.K_PANEL && it\.swp/.test(sv), '카드 밖에서 시작한 몸짓은 밀기가 아니다(세로 스크롤 그대로) — swp 카드가 없는 화면은 영향 없음');
    assert.ok(/if \("home"\.equals\(ct\)\) \{ ScreenCore\.Screen hs = body\.currentScreen\(\); return hs != null && \(hs\.swL != null \|\| hs\.swR != null\) && home\.hasRoute\(\) && !home\.riding\(\)/.test(a) && /"home"\.equals\(tab\) \|\| "community"\.equals\(tab\)/.test(a), '홈은 경로가 있고 확정 전(탑승 전)이며 엔진이 sw 를 줄 때만 밀린다');
    assert.ok(/if \(ms\.get\("sw"\)|mb\.get\("sw"\) instanceof Map && ma\.get\("sw"\) == null/.test(shc), '합친 홈 화면이 결과 카드의 sw 를 이어받는다');
    assert.ok(/call"\.equals\(a\.a\) && a\.v\.startsWith\("rh\.tab\."\)/.test(sv), '밀어서 넘길 때도 위 탭 단추를 먼저 켜 보인다(lightChip)');
    assert.ok(/private void warmTabs\(\)/.test(a) && /\n        warmTabs\(\);/.test(a) && /home\.resHas/.test(a) && /\/screen\/hcards/.test(a.slice(a.indexOf('private void warmTabs()'), a.indexOf('private void warmTabs()') + 4600)) && /\/screen\/result/.test(a.slice(a.indexOf('private void warmTabs()'), a.indexOf('private void warmTabs()') + 4600)) && /ShellCore\.altsBody\(/.test(a) && /ShellCore\.altsParse\(/.test(a) && /static String altsBody\(/.test(shc), '다른 탭의 결과 카드 화면 + 홈 카드를 요청 둘(alts 로 묶어 경로 응답을 한 번씩만 올림)로 미리 받는다');
    assert.ok(/hc\.key\(home\.dataRev, home\.resTab/.test(a) && !/hc\.key\(home\.resRev/.test(a) && /hc\.tabKey\(/.test(a) && /hcTabFresh\(hcTk, 50000L\)/.test(a), '브리핑 열쇠는 경로 자료(dataRev) 기준 — 탭을 되돌아와도 미리 받은 것을 쓴다 · 50초 안이면 다시 묻지 않고 오래됐으면 먼저 보이고 뒤에서 갱신');
    assert.ok(/CAP = 29/.test(shc), '규격 29');
    assert.ok(/boolean swReg = false/.test(sv) && /final boolean swLayer = !swReg &&/.test(sv) && /private static boolean swIn\(/.test(sv) && /if \(swReg && swIn\(bit, rgL, rgR, rgT, rgB\)\) continue;/.test(sv) && !/swIn[\s\S]{0,300}new (Paint|RectF|Path)/.test(sv), 's314: 밀기 카드가 있으면 본문 전체가 아니라 카드 안 타임라인 아래 글 영역만 밀린다(카드 가장자리에서 잘림 · 단추 줄 제자리 · 그릴 때 새 객체 없음)');
    assert.ok(/swFire = true;/.test(sv) && /SW_OUT_MS = 110L/.test(sv) && /else if \(swFire && swRelT > 0L\)/.test(sv) && /swAl = 0\.25f \+ 0\.75f \* slF/.test(sv), 's315: 넘기기로 정한 뒤엔 반쯤 민 채 멈추지 않고 가던 쪽으로 계속 미끄러지며 사라지고(0.11초) 새 화면은 투명에서 시작하지 않고 반대쪽에서 들어온다(안 오면 제자리에서 다시 나타남)');
    assert.ok(/final String cachedRes = hasRes \? resGet\(resKey\) : null;/.test(a) && /hasRes && cachedRes == null \? home\.resultRequest/.test(a) && /private void premerge\(\)/.test(a) && /static String finKey\(/.test(a) && /lruGet\(finCache, fk\)/.test(a) && /home\.onScreen\(txt0\)/.test(a) && /premerge\(\); \} \}\);/.test(a), 's315: 탭을 밀면 통신도 · 요청 본문 만들기도 · JSON 합치기도 없이 — 미리 합쳐 읽어 둔 화면(finCache)을 바로 그린다');
    assert.ok(/ShellCore\.homeKey\(json\)/.test(a) && /lruPut\(homeCache, ShellCore\.homeKey\(json\)/.test(a) && /lruGet\(homeCache, ShellCore\.homeKey\(home\.request/.test(a), 's316: 홈 화면 캐시는 now 를 뺀 열쇠로 — 탭 전환 때 /screen/home 을 다시 받지 않는다');
    assert.ok(/ui\.postDelayed\(new Runnable\(\) \{ @Override public void run\(\) \{ if \(swipeHost != null\) swipeHost\.onSwipe\(ScreenView\.this, sdir\); \} \}, SW_OUT_MS\)/.test(sv) && /swHold = 450L \+ SW_OUT_MS/.test(sv), 's316: 나가는 그림이 끝난 뒤 새 화면을 부른다');
    assert.ok(/hcFor = ""/.test(a) && /final String hcSig = hcSigOf\(home\.resTab\);/.test(a) && /String hcSigOf\(String tab\) \{ return \(home\.hasRoute\(\) \? "r" \+ home\.routeId \+ "#" \+ home\.ld2Raw\.hashCode\(\) : "n"\) \+ ":" \+ tab; \}/.test(a) && /staleCards = hBody\.length\(\) > 0 && hcJson\.length\(\) > 0 && hcSig\.equals\(hcFor\)/.test(a) && (a.match(/hcFor = /g) || []).length >= 5, 's317: 경로 탐색 직후엔 경로 없을 때의 옛 브리핑 카드를 먼저 보이지 않고 결과 + 합친 브리핑을 한 번에 그린다');
    assert.ok(/lruGet\(hcLast, hcSig\)/.test(a) && /lruPut\(hcLast, hcSig, nj, 16\)/.test(a) && /lruPut\(hcLast, sigRoute \+ ":" \+ e\.getKey\(\), e\.getValue\(\), 16\)/.test(a) && /hcFor = hcSigOf\(home\.resTab\); lruPut\(hcLast, hcFor, sc\[1\], 16\)/.test(a) && /tc\.join\(hcFor\.startsWith\("r" \+ home\.routeId \+ "#"\) \? 1500L : HC_FIRST_WAIT_MS\)/.test(a), 's343: 경로(탭 · 장거리 편)를 넘길 때 브리핑도 같이 — 편이 바뀌면 이름표가 달라 앞 편의 브리핑이 남지 않고, 정확한 열쇠가 없어도 같은 경로·탭의 최근 브리핑을 먼저 보이며, 그것도 없으면 1.5초까지(첫 탐색은 s461 부터 2초) 기다려 같이 그린다');
    {
      const aa = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
      assert.ok(!/tpPreAt/.test(aa) && /private final java\.util\.HashSet<String> tpFly/.test(aa) && /if \(tpCache\.containsKey\(url\) \|\| !tpFly\.add\(url\)\) continue;/.test(aa) && /warm\(r\.body\); tpPut\(url, r\.body\)/.test(aa), 's346: 시각 고르기 팝업 화면은 2분 제한 없이 바뀔 때마다(주소가 다르면) 미리 받아 두고, 받는 즉시 읽어 둔다');
      assert.ok(/tpCache\.get\(ShellCore\.pageUrlCm\(cm\.pageFacts\(store\)\)\); if \(hit0 != null\) \{ present\(sheetView, hit0, true\); tpPresented = hit0; \}/.test(aa) && /try \{ sheet\.show\(\); \} catch \(Throwable t\) \{ toast\("설정을 열지 못했어요"\); return; \}\s*(if \(sp\) \{[^\n]*\s*)?loadSetPage\(\);\s*return;/.test(aa) && /if \(!hit\.equals\(tpPresented\)\) present\(sheetView, hit, true\); tpPresented = null; popGot = true; return;/.test(aa), 's346: 미리 받은 시각 고르기 화면은 창을 열기 전에 올려 열리는 순간 글이 있다(흰 빈 상자 없음)');
      assert.ok(/tpPopH > 0f \? tpPopH : 390f/.test(aa) && /tpPopH = Math\.min\(dp, sh \* 0\.9f\)/.test(aa), 's346: 시각 고르기 창은 지난번 높이로 처음부터 열려 열린 뒤 커지지 않는다');
      assert.ok(/private void settingsKb\(boolean on\)/.test(aa) && /SOFT_INPUT_ADJUST_RESIZE/.test(aa.slice(aa.indexOf('private void settingsKb'), aa.indexOf('private void settingsKb') + 900)) && !/hdr\.setVisibility\(View\.GONE\)/.test(aa) && /main\.postDelayed\(kbRestoreRun, 300L\)/.test(aa) && /settingsKb\(on\)/.test(aa), 's346: 설정 화면에서 글자를 칠 땐 창을 밀지 않고 줄이며(위 문구줄·아래 탭은 접는다), 칸을 떠나면 0.3초 뒤 되돌린다');
      assert.ok(/if \(kbEdit\) \{ main\.removeCallbacks\(kbRestoreRun\); kbRestoreRun\.run\(\); \}\s*applyIme\(\);/.test(aa), 's346: 탭을 바꾸면 접어 둔 줄을 곧바로 되돌린다');
      assert.ok(/scrollY > 1f && editKey == null\)/.test(sv), 's346: 글자를 치는 중엔 키 기준 위치 맞춤을 하지 않는다(후보 줄이 바뀌어도 화면이 따라 움직이지 않음)');
      assert.ok(/float sb = sugBottom\(f\); if \(sb > 0f\) bottom = Math\.max\(bottom, sb \+ 8f\)/.test(sv) && /if \(f\.y - 8f < want\) want = f\.y - 8f;/.test(sv) && /private float sugBottom\(ScreenCore\.Item f\)/.test(sv), 's346: 입력줄 바로 아래 후보 줄까지 보이게 스크롤하되 입력칸은 위로 밀려 나가지 않는다');
      assert.ok(/if \(mode == 0 && flingY\.isFinished\(\)\) \{\s*\/\/ s372[^\n]*\n\s*\/\/ s346[^\n]*\n\s*ensureEditVisible\(f\);/.test(sv), 's346: 키보드로 크기가 바뀌어 칸이 밀렸을 땐 키보드를 내리지 않고 칸을 다시 보이게 한다(손으로 민 때는 예전처럼 끝낸다)');
    }
    {
      const aa = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
      assert.ok(/public float shy, shh;/.test(sc) && /private java\.util\.HashMap<String, float\[\]> shSnap\(\)/.test(sv) && /if \(shOld != null\) shApply\(shOld\);/.test(sv) && /editKey != null && lay != null \? shSnap\(\) : null/.test(sv), 's347: 글자를 치는 중 화면이 바뀌면 옛 자리를 적어 두었다가 새 자리로 미끄러진다');
      assert.ok(/sdy \+= bit\.shy \* sr; gh \+= bit\.shh \* sr;/.test(sv) && /SH_MS = 240f/.test(sv) && /if \(shOn\) \{ if \(shE\(now\) >= 1f\) \{ shOn = false; sdA = 0; sdB = 0; sdGh = null; \} else \{ spAnim = true; fmg = Math\.max\(fmg, shMax\)/.test(sv) && /sdy \+= foldDy/.test(sv), 's347: 아래 칸은 옛 자리에서 240ms 로 미끄러지고 틀 높이도 같이 변하며, 접기 애니메이션과 합쳐진다');
      assert.ok(/smoothScrollTo\(want\)/.test(sv) && /ensureEditVisible\(f, true\)/.test(sv) && /if \(editKey != null\) syncLater\(\);\s*\/\/ s347/.test(sv), 's347: 후보 줄 때문에 스크롤할 때도 부드럽게, 글자 칸 위의 입력칸이 따라온다');
      assert.ok(/w == ow && oh > 0 && lay != null && screen != null && "settings"\.equals\(screen\.id\)/.test(sv), 's347: 키보드가 오르내리며 높이만 바뀔 땐 설정 화면 전체를 다시 배치하지 않는다');
      assert.ok(/v\.springChanges\(400L\);[^\n]*\n\s*present\(v, txt, true\);/.test(aa), 's347: 새 후보 줄은 스프링으로 나타난다');
    }
    {
      const mm = fs.readFileSync(N('MetroMapView.java'), 'utf8'), aa = fs.readFileSync(N('ShellActivity.java'), 'utf8');
      assert.ok(/void onEdgeSwipe\(int dir\);/.test(mm) && /cam\.panByLeftoverX\(/.test(mm) && /MetroCamera\.edgeSwipe\(edgeOver, edgeOverY, edgeThr\(\)\)/.test(mm) && /listener\.onEdgeSwipe\(ed\)/.test(mm) && /getTranslationX\(\)/.test(mm), 's318: 노선도가 가로로 더 못 가는 끝에서 더 밀면 onEdgeSwipe');
      assert.ok(/onEdgeSwipe\(int dir\) \{ if \("map"\.equals\(ShellCore\.currentTab\(store\)\) && "metro"\.equals\(map\.view\)\) commSwipe\(dir\); \}/.test(aa), 's318: 끝 밀기는 엔진의 sw 표대로 버스 탭으로(commSwipe)');
    }
    {
      const aa = fs.readFileSync(N('ShellActivity.java'), 'utf8'), cc = fs.readFileSync(N('ChatCore.java'), 'utf8');
      assert.ok(/public static volatile String liveRide = ""/.test(cc) && (cc.match(/b\.append\(rideFact\(\)\)/g) || []).length === 2, 's318: 칩 줄 요청에 탑승 장면 재료(ride)를 싣는다');
      assert.ok(/private void chatRouteSync\(boolean redraw\)/.test(aa) && /chat\.routeSec = sec; ChatCore\.liveRide = live;/.test(aa) && /boolean has = home\.hasRoute\(\);/.test(aa) && /String live = has && home\.riding\(\) && RideService\.running/.test(aa) && /private void chatDropShown\(\)/.test(aa), 's318: 경로가 없으면 경로 노선 · 탑승 위치를 비운다(호선 순서 원복) · 노선이 바뀌면 옛 칩 줄 화면을 버린다');
      assert.ok((aa.match(/home\.clearRoute\(\); chatRouteSync\(\);/g) || []).length === 3 && /home\.endJourney\(\); chatRouteSync\(\);/.test(aa) && /home\.onResult\(rsf\); chatRouteSync\(\);/.test(aa) && /if \(home\.setRide\(RideService\.liveRide, RideService\.liveLv\)\) \{ chatRouteSync\(\); reloadHome\(\); \}/.test(aa) && /chatRouteSync\(false\);\n        final Latest\.Token my = chatLatest\.begin\(\);/.test(aa), 's318: 경로 종료 · 새로 찾기 · 결과 · 탑승 위치 바뀜 · 소통방 열 때마다 맞춘다');
    }
  });
  await t('s369: 가족 모드로 켜면 하단 탭이 비지 않는다(켠 직후 · 앞으로 올 때 비었으면 다시 받는다) · 미션 팝업은 좌우로 밀어 가족구성원 ↔ 부모님 미션 · 대화 칸은 남는 세로만큼 위로 자란다', () => {
    const sa = fs.readFileSync(N('ShellActivity.java'), 'utf8'), kh = fs.readFileSync(N('KidsHub.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/private void kidsTabsEnsure\(\)/.test(sa) && /kids\.open\(false\); kidsTabsEnsure\(\);/.test(sa) && /if \(kids\.mode\(\)\) kidsTabsEnsure\(\);/.test(sa) && /if \(v == tabs\) \{ if \(v\.itemCount\(\) == 0\)/.test(sa), '켠 직후 · 다시 앞으로 올 때 · 못 받았을 때 모두 탭 막대를 채운다');
    assert.ok(/"quest"\.equals\(kind\)\) v\.setSwipeHost\(/.test(kh) && /dir == -1 \? cs\.swL : cs\.swR/.test(kh) && /"kq\.open"\.equals\(a\.v\)\) qt = /.test(kh), '미션 팝업 좌우 밀기는 엔진이 준 sw 대로');
    assert.ok(/footGrow\(sc, L, width, m, openKey, viewH\)/.test(sc) && /n\.hide && n\.fd > 0/.test(sc) && /sc\.footFill = n/.test(sc), '아래 고정 줄 대화 칸 늘리기(남는 세로 → 오래된 글 → 빈칸)');
  });
  await t('s370: 가족 대화 칸은 처음부터 남는 자리를 채우고 안쪽만 밀린다 · 보내면 바로 말풍선 · 열고 닫기 빠르게 · 하단 탭 감시', () => {
    const sa = fs.readFileSync(N('ShellActivity.java'), 'utf8'), kh = fs.readFileSync(N('KidsHub.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/public boolean vsOn; public float vsTop, vsBot, vsContent;/.test(sc) && /ThreadLocal<float\[\]> VS/.test(sc) && /L2\.vsOn = true/.test(sc), '대화 칸 안쪽 밀림 계산(코어)');
    assert.ok(/mode = 12/.test(sv) && /flingV/.test(sv) && /cv\.clipRect\(0f, lay\.vsTop, w, lay\.vsBot\)/.test(sv) && /vsHit = inFoot && lay\.vsOn/.test(sv), '대화 칸에서 시작한 위아래 밀기는 그 칸만 민다(화면 전체가 아니다) · 틀 밖은 잘린다');
    assert.ok(/private void optimistic\(String tx\)/.test(kh) && /"kh\.say"\.equals\(a\.v\) && me\(\) == hubV/.test(kh) && /hubV\.setField\("khc", ""\)/.test(kh) && /!"kh\.say"\.equals\(v\)/.test(kh), '보내면 서버를 기다리지 않고 내 말풍선을 먼저 그리고 입력칸을 바로 비운다');
    assert.ok(/setDuration\(200L\)/.test(kh) && /setDuration\(140L\)/.test(kh) && !/for \(final View v : slide\) if \(v != null\) v\.animate/.test(kh) && /main\.postDelayed\(new Runnable\(\) \{ @Override public void run\(\) \{ if \(open\) warm\(\); \} \}, 1500L\)/.test(kh), '열고 닫기 연출 단축 · 아래 화면은 따로 밀지 않는다 · 미리 받기는 첫 그림 뒤로');
    assert.ok(/TABS_BLANK/.test(sa) && /private void kidsTabsWatchStart\(\)/.test(sa) && /tabs\.itemCount\(\) == 0 \|\| tabs\.getTranslationY\(\) != 0f/.test(sa), '하단 탭 감시: 비면 상태를 오류 기록에 남기고 다시 채운다');
  });
  await t('s372: 가족 탭 막대 마지막 화면 즉시 · 박스 전체 누르면 대화 팝업 · 입력칸 키보드 유지', () => {
    const sa = fs.readFileSync(N('ShellActivity.java'), 'utf8'), kh = fs.readFileSync(N('KidsHub.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/private String tabsLast\(String tab\)/.test(sa) && /store\.put\("tabs\.last\|"/.test(sa) && (sa.match(/tabsLast\(/g) || []).length >= 4, '마지막으로 받은 탭 막대를 설정 파일에서 바로 읽어 먼저 보인다');
    assert.ok(/pn\.act = n\.act;/.test(sc) && /n\.act = act\(m\.get\("act"\), false\);/.test(sc) && /private static void legacyNav/.test(sc), '박스 전체 행동(panel act) + 옛 서버 지난 대화 보기 줄 정리');
    assert.ok(/for \(int i = lay\.foot\.length - 1; i >= 0; i--\)/.test(sv), '아래 고정 줄은 위에 그려진 것(입력·단추)이 먼저 눌린다');
    assert.ok(/if \(mode == 0 && flingY\.isFinished\(\)\) \{/.test(sv) && !/downT > 2500L\) \{\s*\/\/ s372/.test(sv) && /editBeganAt < 3000L\) \{ postDelayed\(syncRun, 200L\)/.test(sv), '키보드가 올라 팝업이 줄어도 편집을 끝내지 않는다');
    assert.ok(/shown\[0\] && lp\.width == nw && lp\.height == nh/.test(kh), '같은 크기면 팝업 창을 다시 손대지 않는다');
    assert.ok(/final boolean kidsStart = kids\.mode\(\)/.test(sa) && /if \(b == null && !kidsStart\) showOpening\(\);/.test(sa), 's373: 가족 화면으로 켜면 오프닝(초록 바닥)을 건너뛴다 — 가족 화면 아래 깔려 하단 탭 자리만 초록으로 비치던 일');
  });
  await t('s374: 가족 탭 버튼 진동 · 장소 등록 팝업 즉시 반응(시각/요일 로컬 · 취소/저장 즉시 닫기) · 열림 단축', () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8'), hp = fs.readFileSync(N('SceneHaptics.java'), 'utf8');
    assert.ok(/buzz\(act, 14L\);/.test(kh) && /p\("tap"/.test(hp), '가족 탭의 모든 버튼 눌림에 짧은 진동');
    assert.ok(/placeLocal\(a\)/.test(kh) && /private boolean placeLocal\(ScreenCore\.Act a\)/.test(kh) && /"kpl\.cancel"\.equals\(a\.v\) && sheetD != null/.test(kh), '시각 · 요일 바꾸기와 취소는 서버를 기다리지 않는다');
    assert.ok(/private boolean placeSave\(ScreenCore\.Act a\)/.test(kh) && /ff\.put\("kpm"/.test(kh) && /ff\.put\("kpd"/.test(kh) && /closeSheet\(true\);\s*send\(a\.v, a\.id, a\.t, ff, null\)/.test(kh), '저장은 바로 닫고 뒤에서 한 번에 보낸다(시각 · 요일 값을 함께)');
    assert.ok(/revealSheet\(box, shown, bottom, 0f\); \} \}, 220L\)/.test(kh) && /setDuration\(110L\)/.test(kh) && /setDuration\(240L\)/.test(kh), '팝업 열림이 빨라졌다');
  });
  await t('s375: 가족 화면 미리 받기 + 오른쪽에서 왼쪽 슬라이드 · 지도 두 번 탭 가족구성원 위치 · 깜박이는 점 여럿', () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/public void preload\(\)/.test(kh) && /hubPre = ScreenCore\.load\(js\)/.test(kh) && /if \(!open\) preload\(\); \} \}, 2500L\)/.test(kh) && /public void resume\(\) \{ paused = false; KidsPush\.hub = this; if \(!open\) preload\(\);/.test(kh), '가족 화면을 홈에서 미리 받아 해석까지 해 둔다');
    assert.ok(/hubV\.setScreen\(pre, !first\)/.test(kh) && /addOnPreDrawListener/.test(kh) && /translationX\(0f\)\.setDuration\(200L\)/.test(kh), '열 때 미리 받은 화면을 먼저 꽂고 첫 프레임에 오른쪽에서 왼쪽으로 민다');
    assert.ok(/private void tmHome\(\)/.test(sv) && /nt - tmTapT < 380L/.test(sv) && /tmLp\.length\(\) > 0 && tmTapT > 0L/.test(sv) && /!tmOnBtn\(lx, ly\)/.test(sv), '장소 등록 지도를 두 번 탭하면 가족구성원 위치로');
    assert.ok(/liveN > 1\) postInvalidateDelayed\(33L\)/.test(sv) && /liveShCache/.test(sv), '깜박이는 점이 여러 줄에 있어도 모두 깜박인다');
  });
  await t('s376: 쓰지 않는 입력칸은 포커스를 못 받는다(가족는 커뮤니티를 다녀오면 키보드가 저절로 오르던 일)', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/private static void focusOk\(EditText e, boolean ok\)/.test(sv) && /e\.setFocusable\(ok\); e\.setFocusableInTouchMode\(ok\)/.test(sv), '입력칸 포커스 켜고 끄기');
    assert.ok(/focusOk\(e, false\);\s*e\.addTextChangedListener/.test(sv) && /EditText e = new EditText\(getContext\(\)\);\s*focusOk\(e, false\);/.test(sv), '만들 때는 포커스를 받지 않는다(편집 칸 · 검색 칸)');
    assert.ok(/focusOk\(editor, true\);\s*editor\.requestFocus\(\);/.test(sv) && /focusOk\(input, true\);\s*input\.requestFocus\(\);/.test(sv) && /if \(editor != null\) focusOk\(editor, false\);/.test(sv) && /focusOk\(input, false\);/.test(sv), '누른 순간에만 포커스를 주고 끝나면 거둔다');
  });
  await t('s377: 활동 기록(pickl plain) — 박스는 4줄에서 안 늘어나고 안에서만 밀린다 · 처음엔 맨 아래(최근) · 눌러도 켜진 줄은 그대로', () => {
    const sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/n\.plain = optBool\(m, "plain", false\); n\.h = optNum\(m, "h", 38f, n\.plain \? 16f : 28f, 60f\)/.test(sc) && /it\.plog = n\.plain;/.test(sc) && /float tail = n\.plain \? 0f : 4f;/.test(sc), '글줄만 있는 목록(plain)은 줄 높이가 낮고 보이는 줄 수(vis)만큼만 자리를 차지한다');
    assert.ok(/c\.act = act\(im\.get\("act"\), !n\.plain\)/.test(sc), 'plain 줄은 행동이 없어도 된다');
    assert.ok(/if \(it\.plog\) \{\s*\/\/ 활동 기록/.test(sv) && /if \(bottom\) pickOff\.put\(it\.key, it\.pickMax\)/.test(sv) && /if \(it\.plog\) \{ setText\(r\.size, r\.on/.test(sv), '처음엔 맨 아래에서 시작 · 새 줄이 오면 맨 아래를 보던 중일 때만 따라 내려간다 · 카드 모양 없이 글만 그린다');
    assert.ok(/if \(it\.plog\) \{ blurInput\(\); if \(listener != null\) listener\.onAction\(r\.act\); return; \}/.test(sv), '활동 기록을 누르면 전체 기록 창(켜진 줄 표시는 안 바뀐다)');
  });
  await t('s378: 가족 홈 아래 칸은 글 수와 상관없이 고정 — 대화 칸은 엔진이 준 최대 높이(ffmax)까지만 자라고 넘치면 안에서만 민다', () => {
    const sc = fs.readFileSync(N('ScreenCore.java'), 'utf8');
    assert.ok(/if \(ff\.ffmax > 0f\) avail = Math\.min\(avail, ff\.ffmax\);/.test(sc) && /float vh = Math\.max\(msgsH > 0f \? minVh : 0f, avail\);/.test(sc), '대화 칸 높이는 ffmax 를 넘지 않는다(모자라는 화면에서는 남는 만큼)');
  });
  await t('s382: 가족 확인 화면 — 가족구성원이 여럿이면 좌우로 밀어 다음·이전 가족구성원으로(행동은 엔진의 sw, 앱은 그대로 보낸다)', () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8');
    assert.ok(/hubV\.setSwipeHost\(new ScreenView\.SwipeHost\(\)/.test(kh) && /dir == -1 \? cs\.swL : cs\.swR/.test(kh) && /sv\.slideNext\(dir\);\s*new Host\(sv\)\.onAction\(a\);/.test(kh), '확인 화면 밀기: 엔진이 준 swL/swR 행동을 Host 로 보낸다');
    assert.ok(/canSwipe\(\) \{ ScreenCore\.Screen cs = hubV\.currentScreen\(\); return cs != null && \(cs\.swL != null \|\| cs\.swR != null\); \}/.test(kh), 'sw 가 없으면(가족구성원 한 명) 밀기를 쓰지 않는다');
  });
  await t('s409: 장소 등록 팝업 — 주소 찾기는 곧바로 "찾는 중", 결과 고르기는 앱에서 바로(저장만 뒤에서), 등록은 바로 닫고 뒤에서', () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8');
    assert.ok(/\("kpg\.find"\.equals\(a\.v\) \|\| "kpg\.pick"\.equals\(a\.v\) \|\| "kpg\.map"\.equals\(a\.v\) \|\| "kpg\.add"\.equals\(a\.v\)\) && sheetD != null && regFast\(a\)\) return;/.test(kh), '세 눌림이 서버 답을 기다리지 않는 길(regFast)로 먼저 간다');
    assert.ok(/regBusy\(true\);\s*send\(a\.v, a\.id, a\.t, ff, null\);/.test(kh) && /now - regAt < 2500L\) return true;/.test(kh), '찾는 중 글을 바로 보이고 연타는 한 번만');
    assert.ok(/send\("kpg\.sv", a\.id, a\.t, ff, null\);/.test(kh) && /regRewrite\("pick"/.test(kh), '고른 곳은 지도 · 이름을 앱에서 고치고 저장만 뒤에서 보낸다');
    assert.ok(/sheetQuiet = true;\s*closeSheet\(true\);\s*send\(a\.v, a\.id, t, ff, null\);/.test(kh) && /%\.6f,%\.6f/.test(kh), '등록은 바로 닫고 지도 좌표와 함께 뒤에서 보낸다');
    assert.ok(/boolean lateOpen = "kpg\.open"\.equals\(v\) && sheetD != null/.test(kh) && /finally \{ if \(!applied\[0\] && "kpg\.find"\.equals\(v\)\)/.test(kh), '늦은 열기 답이 쓰던 글을 덮지 않고, 실패하면 찾는 중 글을 되돌린다');
  });
  await t('s410: 장소 등록 지도를 한 번 누르면 그 자리의 위도·경도가 엔진 행동(kpg.map)으로 가고, 앱이 점을 옮긴다 · 글 색은 cc(옛 앱은 무시)', () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), kh = fs.readFileSync(N('KidsHub.java'), 'utf8');
    assert.ok(/pi\.kind == ScreenCore\.K_TMAP && !pi\.on && a != null && \("kpg\.map"\.equals\(a\.v\) \|\| "cpk\.map"\.equals\(a\.v\)\)\) \{ blurInput\(\); tmPickAt\(pi, a, x, y\); \}/.test(sv) && /tmView\.toLatLng\(lx, ly\)/.test(sv) && /"%\.6f\|%\.6f\|"/.test(sv), '고정 지도 한 번 누르기 → 위도|경도| 를 t 로 보낸다');
    assert.ok(/n\.cc = optStr\(m, "cc", "", 9\)/.test(sc) && /if \(n\.cc\.length\(\) > 0\) it\.tc = col\(n\.cc, null\);/.test(sc) && /it\.tc != null \? cc\(it\.tc, 0\) : roleColor\(it\.color\), it\.alpha/.test(sv), '글 색을 CSS 색으로(cc)');
    assert.ok(/"kpg\.pick"\.equals\(a\.v\) \|\| "kpg\.map"\.equals\(a\.v\)\) \{/.test(kh) && /"kpg\.map"\.equals\(a\.v\) \|\| "kpg\.add"/.test(kh), 'KidsHub: 지도 눌림도 결과 고르기와 같은 길');
  });
  await t('s411: 지난 경로 고르기 — 누르자마자 팝업을 닫고 "불러오는 중", 답이 오면 안내를 걷고 팝업부터 걷은 뒤 허브를 다시 그린다', () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8');
    assert.ok(/a\.v\.matches\("kr\\\\\.d\?\\\\d\{1,12\}"\) && sheetD != null && "ev"\.equals\(sheetKind\)\) \{ closeSheet\(true\); routeWait\([^;]*\); send\(a\.v, a\.id, a\.t, null, null\); return; \}/.test(kh), '경로 한 줄을 누르면 바로 닫고 보낸다');
    assert.ok(/"kr\.live"\.equals\(a\.v\)\) routeWait\(/.test(kh) && /private void routeWait\(String m\) \{ if \(open\) note\(m\); \}/.test(kh), '실시간으로 돌아가기도 즉시 안내');
    assert.ok(/final boolean wasShown = sheetD != null;\s*if \(close && sc != null && "kids"\.equals\(sc\.id\)[^)]*\)[^)]*\)\) closeSheet\(true\);/.test(kh) && /if \(wasShown && notice\.length\(\) > 0\) note\(notice\);/.test(kh), '허브 화면을 그리기 전에 팝업부터 걷는다');
  });
  await t('s589: 가족 연동 — 알림이 꺼진 폰을 서버에 알린다 · 긴급 호출은 확인할 때까지 울린다 · 확인은 갈 때까지 보낸다 · 못 보낸 글을 돌려준다 · 지난 경로 시각표', () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8'), kp = fs.readFileSync(N('KidsPush.java'), 'utf8'), art = fs.readFileSync(N('TileMapArt.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/areNotificationsEnabled\(\)/.test(kp) && /getNotificationChannel\(CH_SOS\)/.test(kp) && /b\.put\("en", on \? 1 : 0\)/.test(kh) && /if \(linked\) KidsPush\.upload\(act\.getApplicationContext\(\), store\); flushAck\(\); \}/.test(kh), '앱을 열 때마다(그리고 푸시가 올 때) 알림이 켜져 있는지 확인해 바뀌었으면 알린다');
    assert.ok(/addOnFailureListener/.test(kp) && /\+\+fails > 5/.test(kp), '푸시 토큰을 못 받으면 1분 뒤 다시');
    assert.ok(/if \(urgent && !quiet\) n\.flags \|= Notification\.FLAG_INSISTENT;/.test(kp) && /if \(urgent && quiet\) \{ hush\(c\); b\.setGroup\("sos-quiet"\)\.setGroupAlertBehavior\(Notification\.GROUP_ALERT_SUMMARY\); \}/.test(kp) && /"callx"\.equals\(k\) && "sos"\.equals\(d\.get\("tag"\)\)\) hush\(/.test(kp), '긴급 호출만 계속 울리고, 서버가 그만하라고 하면 소리만 멈춘다');
    assert.ok((kh.match(/if \(!quiet && "call"\.equals\((?:sheetKind|kd)\)\) KidsPush\.hush\(act\);/g) || []).length === 2 && (kh.match(/KidsPush\.hush\(act\)/g) || []).length === 4, '확인 · 닫기 · 바깥을 눌러 닫기 · 서버가 끝난 호출이라고 하면 알람을 멈춘다 — 팝업에 지도를 붙이는 조용한 갈아 끼우기에는 멈추지 않는다');
    assert.ok(/KidsPush\.hush\(act\); ackPut\(a\.v, a\.t\); return;/.test(kh) && /store\.put\(K_ACK, new JSONObject\(\)/.test(kh) && /nap\(Math\.min\(15000L, 2000L \* fails\)\)/.test(kh), '확인은 적어 두고 갈 때까지 다시 보낸다');
    assert.ok((kh.match(/if \(!sayBack\(v, f\)\) note\(/g) || []).length === 3 && /hubV\.setField\("khc", tx\)/.test(kh), '못 보낸 대화는 입력칸에 되돌린다');
    assert.ok(/pill\(sheetD != null/.test(kh) && !/Toast\.makeText/.test(kh), '가족 화면 밖 · 팝업 위에서도 실패를 알린다(하단 토스트 아님)');
    assert.ok(/"t"\.equals\(p\.k\)\) drawTime\(/.test(art) && (sv.match(/"m"\.equals\(pn\.k\) \|\| "t"\.equals\(pn\.k\)\) continue;/g) || []).length === 2, '지난 경로의 시각표: 그리기만 하고 누름을 가로채지 않는다');
    const sc = fs.readFileSync(N('ScreenCore.java'), 'utf8'), tc = fs.readFileSync(N('TileMapCore.java'), 'utf8');
    assert.ok(/"t"\.equals\(k\) \? k : "s"\) \+ "," \+ tmapClean\(n, "a"\.equals\(k\) \|\| "b"\.equals\(k\) \|\| "t"\.equals\(k\) \? 8 : 4\)/.test(sc) && /"t"\.equals\(f\[2\]\) \? f\[2\] : "s"/.test(tc) && /c\.setRequestProperty\("x-ui", "2"\)/.test(kh), '시각 핀(t · 09:20 출)을 읽고 여덟 글자까지 · 서버에 이 앱이 그릴 줄 안다고 알린다(x-ui 2)');
  });
  await t('s412: 가족구성원이 꾸민 친구들 모습이 부모 홈 장면에 입혀진다 — 장면 훅(기본 null) · 폰에 남긴 모습으로 켜자마자 · 조용한 푸시로 즉시 · 연결이 끊기면 원래대로', () => {
    const sc = fs.readFileSync(N('SceneCore.java'), 'utf8'), kh = fs.readFileSync(N('KidsHub.java'), 'utf8'), kp = fs.readFileSync(N('KidsPush.java'), 'utf8'), fw = fs.readFileSync(N('FriendWear.java'), 'utf8');
    assert.ok(/public static volatile WearHook WEAR_HOOK;/.test(sc) && /c\.drawImage\(sheet, sx, sy, 256, 256, dx, dy, D\.cell \* s, D\.cell \* s\);/.test(sc) && /wh\.draw\(c, a, ash != null \? 2 : psh != null \? 1 : 0, idx, dx, dy, D\.cell \* s \/ 256\)/.test(sc), '장면: 훅은 기본 null, 몸을 그린 바로 뒤에 입힌다(패밀리 앱이 붙이는 자리 문장은 그대로)');
    assert.ok(!/FriendWear|FriendArt|KidsHub/.test(sc), 'SceneCore 는 부모 전용 클래스를 모른다(패밀리 앱이 이 파일을 그대로 가져다 쓴다)');
    assert.ok(/K_WEAR = "kid\.wear"/.test(kh) && /FriendWear\.I\.apply\(linked \? st\.get\(K_WEAR, ""\) : ""\)/.test(kh), '켜자마자: 폰에 남긴 모습으로');
    assert.ok(/"\/p\/setrow\?kn=1" \+ \(cid\.length\(\) > 0 \? "&cid=" \+ enc\(cid\) : ""\)/.test(kh) && /gotWear\(nl \? o\.optString\("w", ""\) : ""\)/.test(kh), '켤 때마다 받는 통신 한 번에 모습도 / 연결이 없으면 빈 글');
    assert.ok(/public void onWearPush\(String pcid, String w\)/.test(kh) && /!pcid\.equals\(cid\)\) return;/.test(kh), '푸시: 보고 있는 가족구성원의 것만');
    assert.ok(/if \("wear"\.equals\(k\)\) \{/.test(kp) && /h\.onWearPush\(wc, ww\)/.test(kp) && /st\.put\("kid\.wear", ww\)/.test(kp) && kp.indexOf('"wear".equals(k)') < kp.indexOf('h.onCallPush(d)'), '푸시: 알림 카드 없이 조용히, 다른 알림 처리보다 먼저');
    assert.ok(/SceneCore\.WEAR_HOOK = this;/.test(fw) && /if \(!anyLook \|\| a == null \|\| a\.intro \|\| a\.heart > 0 \|\| a\.id == null\) return;/.test(fw), '입은 게 없으면 바로 지나간다');
    assert.ok(!/getAssets\(\)\.open/.test(fw.slice(fw.indexOf('@Override public void draw'))), '그리는 길에서는 파일을 열지 않는다(읽기는 뒤 스레드)');
    assert.ok(fs.readdirSync(path.join(__dirname, '..', 'shell-android', 'app', 'src', 'main', 'assets', 'wear')).length >= 190, '입을 것 그림 시트가 앱에 들어 있다');
  });
  await t('s424: 통신이 끊겼을 때 재시도 — 처음 두 번은 예전 그대로, 길게 끊기면 늘리고 기기마다 흩는다(서버가 살아날 때 한꺼번에 몰리지 않게)', () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8');
    assert.ok(/if \(fails <= 2\) return 500L \* Math\.max\(1, fails\);/.test(kh) && /Math\.min\(500L << Math\.min\(fails - 1, 6\), 12000L\)/.test(kh) && /SystemClock\.elapsedRealtime\(\) % \(base \/ 3 \+ 1\)/.test(kh), '지수 대기 + 흩기');
    assert.strictEqual((kh.match(/nap\(backoffMs\(fails\)\)/g) || []).length, 2, '두 긴 대기 루프 모두');
  });
  await t('s426: 서버 초인종(WebSocket) — 서버가 허락(ws:1)할 때만 연결 · 평소 요청은 붙들지 않음(nw=1) · 허락이 없으면 예전 긴 대기 그대로 · 앱이 뒤로 가면 닫는다', () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8'), dr = fs.readFileSync(N('Door.java'), 'utf8');
    const gr = fs.readFileSync(path.join(__dirname, '..', 'shell-android', 'app', 'build.gradle'), 'utf8');
    assert.ok(/^package com\.dullyyj\.subway;/m.test(dr) && !/java\.util\.Random|android\./.test(dr.replace(/\/\*[\s\S]*?\*\//g, '')), 'Door: 패키지 · 안드로이드/무작위 안 씀(흩뿌림은 호출하는 쪽이 넘긴다)');
    assert.ok(/private volatile boolean wsHint = false;/.test(kh), '기본은 허락 없음');
    assert.ok(/"\/p\/wait\?v=" \+ view \+ "&cid=" \+ enc\(cid\) \+ "&since=" \+ since/.test(kh) && /\(bell \? "&nw=1" : ""\)/.test(kh), '허브 루프: 허락이 없으면 요청이 예전과 똑같고 nw=1 은 초인종이 이어졌을 때만');
    assert.ok(/wsHint = o\.optInt\("ws", 0\) == 1;/.test(kh), '서버 응답의 ws:1 로만 켜지고 응답에서 사라지면 꺼진다');
    assert.ok(/BASE \+ "\/p\/ws\?cid=" \+ enc\(cid\)/.test(kh) && /SystemClock\.elapsedRealtime\(\) % 3000L/.test(kh), '연결 주소 · 시계로 흩뿌림');
    assert.ok(/public void pause\(\) \{[^}]*door\.close\(\);/.test(kh) && /private void stopLoop\(\) \{\s*epoch\+\+;\s*door\.wake\(\);/.test(kh), '뒤로 가면 닫고 화면이 바뀌면 기다리던 것을 깨운다');
    assert.ok(!/"hub"\.equals\(view\) \? 20000L/.test(kh) && /wa = o\.optLong\("wa", 45000L\);/.test(kh) && /door\.await\(seen, wa\)/.test(kh) && /door\.await\(seen, o\.optLong\("wa", 45000L\)\)/.test(kh), '기다리는 시간은 서버가 알려 준 wa 를 따른다(앱이 숫자를 정하지 않는다 · 허브 화면은 서버가 20초로 준다)');
    assert.strictEqual((kh.match(/nap\(backoffMs\(fails\)\)/g) || []).length, 2, '재시도 간격 루프는 그대로 둘');
    assert.ok(/com\.squareup\.okhttp3:okhttp:4\.12\.0/.test(gr), 'okhttp 의존성');
  });
  await t('s430: 처리방침 · 이용약관 보기 — 서버가 준 https 주소만 연다(보호자 확인 팝업)', async () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8');
    assert.ok(/"open"\.equals\(a\.a\)/.test(kh) && /ShellCore\.linkOk\(a\.url\)/.test(kh) && /ACTION_VIEW/.test(kh), '열기 동작은 linkOk(https) 를 통과한 주소만');
    assert.ok(kh.includes('/legal/privacy') && kh.includes('/legal/terms'), '시드 팝업에 처리방침 · 약관 링크가 있다');
  });
  await t('s445: 연동 자체가 구독 — 구독이 켜져 있고 구독자가 아니면 가족 연결 줄이 눌리지 않고 [구독하기]만 눌린다', async () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8');
    const lock = (kh.match(/LOCK_ROW = "(.*)";/) || [])[1] || '';
    const row = JSON.parse(lock.replace(/\\"/g, '"'));
    const acts = JSON.stringify(row).match(/"v":"[a-z.]+"/g) || [];
    assert.deepStrictEqual(acts, ['"v":"sub.open"'], '잠긴 줄에서 눌리는 것은 sub.open 하나뿐(kl.open 이 없다)');
    assert.ok(/private boolean locked\(\) \{ return "1"\.equals\(store\.get\(K_BG, "0"\)\) && !"1"\.equals\(store\.get\(K_SB, "0"\)\); \}/.test(kh), '잠금 = 서버가 구독이 켜졌다고(bg) 하고 구독자가 아닐 때(sb)만 — 기본(꺼짐)은 잠기지 않는다');
    assert.ok(/if \(locked\(\)\) return LOCK_ROW;/.test(kh), '설정에 끼우는 줄은 잠겼으면 LOCK_ROW');
    assert.ok(/rawCall\("GET", "\/bill", null, "", "", 8000, false\)/.test(kh), '등록 전 기기는 공개 /bill 만 묻는다(기기 정보를 보내지 않는다)');
    assert.ok(/"bg", 0\) == 1/.test(kh) && /"sb", 0\) == 1/.test(kh), '등록된 기기는 /p/setrow 의 bg · sb 로 안다');
    assert.ok(/!"kidpay"\.equals\(sc\.id\)/.test(kh), '구독 화면은 연결 팝업 기억에 남기지 않는다');
  });
  await t('s431: 구독 결제 — 앱은 결제 창과 영수증 전달만(서버가 구글에 확인) · 단추를 눌렀을 때에야 연결 · 라이브러리 8 이상', async () => {
    const kh = fs.readFileSync(N('KidsHub.java'), 'utf8'), bg = fs.readFileSync(N('BillingGate.java'), 'utf8');
    const gr = fs.readFileSync(path.join(__dirname, '..', 'shell-android', 'app', 'build.gradle'), 'utf8');
    assert.ok(/^package com\.dullyyj\.subway;/m.test(bg) && !/java\.util\.Random|HttpURLConnection/.test(bg), 'BillingGate: 패키지 · 통신/무작위 안 씀(서버가 확인한다)');
    assert.ok(/"sub\.buy"\.equals\(a\.v\)\) \{ billing\(\)\.buy\(a\.id, a\.t\)/.test(kh) && /"sub\.restore"\.equals\(a\.v\)\) \{ billing\(\)\.restore\(\)/.test(kh), '구독 단추 두 개(구매 · 복원)가 결제 문으로 간다');
    assert.ok(/if \(bill == null\) bill = new BillingGate\(/.test(kh) && !/new BillingGate\(/.test(kh.replace(/if \(bill == null\) bill = new BillingGate\(/, '')), '결제 문은 단추를 처음 눌렀을 때에야 만든다(앱 시작 속도 그대로)');
    assert.ok(/httpPost\("\/p\/sub"/.test(kh) && /optInt\("sub", 0\) == 1/.test(kh), '영수증은 서버(/p/sub)에 보내고 서버가 열어 줬을 때만 구독 시작');
    assert.ok(/PurchaseState\.PURCHASED/.test(bg) && /contains\(PRODUCT\)/.test(bg), '결제가 끝난(승인 대기 아님) 우리 상품만 넘긴다');
    assert.ok(/enablePendingPurchases\(pp\)/.test(bg) && !/enablePendingPurchases\(\)/.test(bg) && /queryPurchasesAsync\(q, new PurchasesResponseListener/.test(bg), '라이브러리 8 방식(PendingPurchasesParams · QueryPurchasesParams)');
    assert.ok(/offerToken/.test(bg) && /getPriceAmountMicros\(\) == 0L/.test(bg), '14일 무료 체험(첫 단계 0원) 혜택을 먼저 고른다');
    const m = gr.match(/com\.android\.billingclient:billing:(\d+)\./);
    assert.ok(m && +m[1] >= 8, 'Play Billing 8 이상(2026-08-31부터 필수)');
    assert.ok(!/launchBillingFlow[\s\S]*Random/.test(bg), '무작위 없음');
  });
  await t('s455: 버스 탭 — 경로를 확정하고 기다리는 동안(승차 대기 · 환승 대기)에도 도착정보를 다시 받는다 · 타고 가는 중에만 멈춘다(탑승 뒤 서버 요청 0)', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), sc = fs.readFileSync(N('ShellCore.java'), 'utf8'), rc = fs.readFileSync(N('RideCore.java'), 'utf8');
    assert.ok(/private boolean rideAboard\(\) \{ return home\.riding\(\) && !ShellCore\.rideWaiting\(RideService\.running \? RideService\.liveLv : home\.lvJson\); \}/.test(a), '타고 가는 중 = 확정했고 대기 칸이 없다(서비스가 돌면 서비스의 최신 글로 본다)');
    assert.ok(/public static boolean rideWaiting\(String lv\) \{ return lv != null && lv\.indexOf\("\\"wait\\":\{\\"i\\":"\) >= 0; \}/.test(sc), '대기 = 내 위치 글(lv)의 wait 칸');
    assert.ok(/new StringBuilder\(",\\"wait\\":\{\\"i\\":"\)\.append\(waitI\)/.test(rc) && /get\("xw"\)/.test(rc), 'wait 칸은 RideCore 가 엔진 state.wait · xw 에서 만든다(글 모양이 바뀌면 rideWaiting 도 같이)');
    const bus = a.slice(a.indexOf('private void busLocFollow('), a.indexOf('private void reloadMap('));
    const busNoDef = bus.replace(/\/\*\* s455[\s\S]*?private boolean rideAboard\(\) \{[^\n]*\n/, '');      // 정의(주석 포함)만 빼고 본다
    assert.ok(busNoDef.length < bus.length && !/home\.riding\(\)/.test(busNoDef), '버스 탭의 위치 따라가기 · 위치 재확인 · 도착정보 박자는 home.riding() 으로 막지 않는다(대기 중에 숫자가 굳던 원인)');
    assert.ok((busNoDef.match(/rideAboard\(\)/g) || []).length === 5, '다섯 곳(busLocFollow · busLocCheck 둘 · busArrCheck · busStaleKick) 모두 rideAboard 로 본다');
  });
  await t('s505: 다른 탭(아래 탭 · 버스/지하철)을 다녀오면 받아 둔 도착정보로 시간만 줄이고 받은 지 5분까지는 다시 받지 않는다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8');
    assert.ok(/static final long BUS_HOLD_MS = 300000L;/.test(a) && /private boolean busHeld\(\) \{ return busHoldAt > 0L && busAt == busHoldAt && System\.currentTimeMillis\(\) - busAt < BUS_HOLD_MS; \}/.test(a), '5분 · 새로 받으면(busAt 이 바뀌면) 저절로 풀린다');
    const rq = a.slice(a.indexOf('private boolean busReturnQuiet()'), a.indexOf('private void startBusTick()'));
    assert.ok(/busHold\(\);/.test(rq) && rq.indexOf('busHold();') < rq.indexOf('busStaleKick();'), '아래 탭을 다녀오면 붙든 뒤 15초 재받기를 본다(붙든 동안은 안 받는다)');
    const ac = a.slice(a.indexOf('private void busArrCheck()'), a.indexOf('private void busStaleKick()'));
    assert.ok(/if \(busHeld\(\)\) return;/.test(ac), '붙든 동안은 박자 · 만료 재받기도 쉰다');
    assert.ok(/if \(shown && busShowing\(\) && busRestoreHeld\(\)\)/.test(a) && /else if \(shown && busShowing\(\) && System\.currentTimeMillis\(\) - busAt > ShellCore\.BUS_FRESH_MS\) busRefresh\(\);/.test(a), '버스/지하철을 다녀오면 받아 둔 버스 글을 되살린다(못 쓰면 예전처럼)');
    const rh = a.slice(a.indexOf('private boolean busRestoreHeld()'), a.indexOf('private void reloadMap('));
    assert.ok(/BUS_HOLD_MS \|\| !map\.restoreBusKeep\(\)\) return false;/.test(rh) && /map\.forgetBus\(\); return false;/.test(rh) && /busLocCheck\(\);/.test(rh), '5분 안 · 정류장이 있어야 · 위치가 바뀌었으면 새로');
    assert.ok(/toSub && "bus"\.equals\(mode\(\)\) && !busRes\.isEmpty\(\)\) \{ busKeep\.clear\(\); busKeep\.putAll\(busRes\);/.test(mc) && /busKeepVw\.equals\(busView\(\)\) && busRes\.isEmpty\(\)/.test(mc), '버스 → 지하철에서 버스 글을 들고 · 같은 보기(주변/즐겨찾기)일 때만 되살린다');
  });
  await t('s454: 버스 도착정보 — 가까운 차가 있으면 20초(2분 안)·60초(5분 안)·3분마다 다시 받고 · 지나갔을 빈 응답엔 보던 값을 붙들지 않고 · 정류장·노선 목록은 재시도를 늘렸다', () => {
    const a = fs.readFileSync(N('ShellActivity.java'), 'utf8'), mc = fs.readFileSync(N('MapCore.java'), 'utf8'), sv = fs.readFileSync(N('ScreenView.java'), 'utf8');
    assert.ok(/BUS_ARR_NEAR_MS = 15000L, BUS_ARR_MID_MS = 30000L, BUS_ARR_FAR_MS = 90000L, BUS_ARR_BEAT_MS = 5000L, BUS_ARR_RETRY_MS = 8000L, BUS_RESUME_MS = 15000L/.test(a) && /remSec <= 120f \? BUS_ARR_NEAR_MS : remSec <= 300f \? BUS_ARR_MID_MS : BUS_ARR_FAR_MS/.test(a), 's461: 2분 안 15초 · 5분 안 30초 · 그 밖 90초 · 박자 5초 · 실패·만료는 8초 뒤 · 복귀는 15초 넘으면 곧바로');
    const ac = a.slice(a.indexOf('private void busArrCheck()'), a.indexOf('private void reloadMap('));
    assert.ok(/!busShowing\(\) \|\| rideAboard\(\) \|\| busRefreshing\) return;/.test(ac) && /body\.minArrRemainSec\(\)/.test(ac) && /now - busAt >= busArrGap\(r\)\) busRefresh\(\)/.test(ac), '보일 때만 · 탑승 중 · 받는 중엔 안 함 · 간격이 지나면 busRefresh');
    assert.ok(/busFailAt > 0L && now - busFailAt >= BUS_ARR_RETRY_MS\) \{ busRefresh\(\); return; \}/.test(ac) && /body\.arrStale\(\) && now - busAt >= BUS_ARR_RETRY_MS\) \{ busRefresh\(\); return; \}/.test(ac), 's461: 실패했거나 엔진이 정한 유통기한이 지난 숫자가 있으면 박자를 기다리지 않고 8초 뒤 다시');
    assert.ok(/private void busFail\(\) \{ map\.restoreArrivals\(\); busFailAt = System\.currentTimeMillis\(\); busEnd\(\); \}/.test(a) && /private void busOk\(\) \{ busFailAt = 0L; map\.commitArrivals\(\); busEnd\(\); \}/.test(a), 's461: 실패 시각을 적고 성공하면 지운다');
    assert.ok(/private void busStaleKick\(\) \{ if \(busShowing\(\) && !rideAboard\(\) && !busRefreshing && !busHeld\(\) && System\.currentTimeMillis\(\) - busAt >= BUS_RESUME_MS\) busRefresh\(\); \}/.test(a) && (a.match(/busStaleKick\(\);/g) || []).length === 2, 's461: 다른 탭을 다녀오거나(busReturnQuiet) 앱을 다시 켤 때(busResume) 15초가 넘었으면 곧바로 다시 받는다');
    assert.ok(/startBusArrTick\(\); \}\n/.test(a) && /public float minArrRemainSec\(\)/.test(sv) && /public boolean arrStale\(\)/.test(sv), '5초 박자는 busTick 과 함께 시작 · 화면의 가장 빠른 남은 초와 유통기한 만료는 ScreenView 가 안다');
    assert.ok(/st0\.length >= 3 && st0\[0\] == sec && st0\[2\] == ph\) continue;/.test(sv) && /cdAge\(it\.ck\[bk\], now\) > it\.bex\[bk\]/.test(sv) && /staleNow \? pal\[R_SUB\]/.test(sv), 's461: 원본 값이 그대로면 카운트다운을 이어 가고 · 엔진이 정한 유통기한이 지나면 옅은 xs 를 그린다');
    assert.ok(/static boolean keepOldOk\(String old, long ageMs\)/.test(mc) && /hasArr\(old\) && keepOldOk\(old, now - at\)/.test(mc), '보던 값은 가장 빠른 차가 30초 안이면 두지 않는다');
    assert.ok(/busRetryN < 3\) \{ \/\/|map\.stopCount\(\) == 0 && busShowing\(\) && busRetryN < 3/.test(a), '정류장 목록을 못 받으면 1.5 · 3 · 4.5초 뒤 처음부터');
    assert.ok(/Math\.min\(6, src\.routeCount\(0\)\)/.test(a) && /ids\.size\(\) > 12/.test(a), '노선 목록 미리 받기 6개 · 기기에 12개');
    const bj = fs.readFileSync(path.join(__dirname, '../workers/src/bus.js'), 'utf8');
    assert.ok(/getStationByUid\/i\.test\(p\)\) return budTtl\("seoul"\);/.test(bj) && /BUD_TTL = \{ tago: \[10, 12, 15\], seoul: \[15, 20, 25\] \}/.test(bj) && /\/ArvlInfo\/i\.test\(p\) \? budTtl\("tago"\) : 10;/.test(bj), '서버 캐시 서울 15초 · TAGO 10초(s463: 하루 예산이 모자라면 서울 20 · 25초 · TAGO 12 · 15초까지만)');
  });
  await t('s453: 가족 지도(벡터) — 3초 꾹 누르기(lp)로 장소 등록 · 두 번 탭은 마커 위치로(지도 두 번 탭 확대는 끔) · 이동경로 흔적 줄', async () => {
    const sv = fs.readFileSync(N('ScreenView.java'), 'utf8'), vm = fs.readFileSync(N('VecMap.java'), 'utf8'), ta = fs.readFileSync(N('TileMapArt.java'), 'utf8');
    assert.ok(/tmLpCur = it\.lp == null/.test(sv) && /tmLpCur\.length\(\) > 0 \? \(int\) TM_LP_MS/.test(sv), '벡터 지도도 lp 를 읽어 3초 꾹 누르기를 켠다');
    assert.ok(/void vecHold\(double la, double lo\) \{\s*if \(tmLpCur\.length\(\) > 0\)[\s\S]*?a\.v = tmLpCur; a\.t = String\.format/.test(sv), '꾹 누르면 타일 지도와 같은 행동(lp + "위도,경도")');
    assert.ok(/boolean vecDoubleTapOn\(\)/.test(sv) && /void vecHome\(\) \{ tmHome\(\); \}/.test(sv) && /tmFolPauseUntil = SystemClock\.uptimeMillis\(\) \+ 1500L/.test(sv), '두 번 탭 → 가족구성원 위치(따라가기 끼어듦 방지)');
    assert.ok(/setDoubleTapGesturesEnabled\(false\)/.test(vm) && /sv\.vecDoubleTapOn\(\)/.test(vm) && /sv\.vecHome\(\)/.test(vm) && /now - tapT < 380L/.test(vm), '지도 두 번 탭 확대를 끄고 Box 가 두 번 탭을 받는다');
    assert.ok(/static void drawTrail\(/.test(ta) && /if \(tmPath\.length >= 4\) TileMapArt\.drawTrail\(cv, tmView, tmPath, dpr\);\s*\/\/[^\n]*\n\s*TileMapArt\.drawPins/.test(sv), '흔적 줄은 벡터 지도 덮개에서 핀 아래에 그린다');
  });
  await t('s447: 움직이지 않는 지도(맛집 · 장소 등록 · 큰 지도)도 정류장 지도와 같은 벡터 지도 — 앱은 엔진이 정한 가운데 · 배율의 바탕 그림만 깐다', async () => {
    const vs = fs.readFileSync(N('VecSnap.java'), 'utf8'), art = fs.readFileSync(N('TileMapArt.java'), 'utf8'), tl = fs.readFileSync(N('TileLoader.java'), 'utf8'), kh = fs.readFileSync(N('KidsHub.java'), 'utf8');
    assert.ok(/^package com\.dullyyj\.subway;/m.test(vs) && /MapSnapshotter/.test(vs) && /VecMap\.STYLE/.test(vs), 'VecSnap: 같은 스타일(OpenFreeMap Liberty)을 한 장 그림으로 받는다');
    assert.ok(/TileMapCore\.View vw/.test(vs) && /r\.la = vw\.cla/.test(vs) && /vw\.zoom/.test(vs), '가운데 · 배율은 ScreenView 가 정한 View 를 그대로 쓴다(새 계산 없음)');
    assert.ok(/withPixelRatio\(r\.dpr\)/.test(vs) && /1\.0 \+ Math\.log\(Math\.max\(0\.5f, r\.dpr\)\) \/ Math\.log\(2\.0\)/.test(vs), '배율: 화면 픽셀 배율 = MapLibre 배율 + 1 + log2(밀도) · 밀도 배로 받는다');
    assert.ok(/DEBOUNCE_MS/.test(vs) && /1\.96 > 5\.0e6 \? 1\.0 : 1\.4/.test(vs), '손을 떼고 잠시 뒤 새 그림 · 가장자리 여백(큰 화면은 없이)');
    assert.ok(/boolean useRaster\(\)/.test(vs) && /FAIL_HOLD_MS/.test(vs), '벡터를 못 받으면 잠시 OSM 타일로 대신');
    assert.ok(/TileLoader\.VecBack vs = tl\.vecBack\(\);/.test(art) && /boolean vec = vs != null && vs\.draw\(cv, vw, dpr\);/.test(art) && /if \(!vec && \(vs == null \|\| vs\.useRaster\(\)\)\)/.test(art) && /implements TileLoader\.VecBack/.test(vs) && !/maplibre/.test(tl + art), 'TileMapArt: 벡터 바탕 먼저 · 못 받는 동안만 타일');
    assert.ok(/void ping\(\)/.test(tl) && /interface VecBack/.test(tl) && /setVecBack\(VecSnap\.get\(this\)\)/.test(fs.readFileSync(N('ShellActivity.java'), 'utf8')), 'TileLoader: 받았다고 알리는 길 · 지도 라이브러리를 모르는 틈새(VecBack) · 켤 때 연결');
    assert.ok(/hubV\.setVecHost\(hubVec\)/.test(kh) && /preload\(\); vecOn\(\);/.test(kh) && /door\.close\(\); vecOff\(\); \}/.test(kh), '가족 허브 지도도 벡터(켜고 끄는 수명 연결)');
  });
  console.log(`\n${pass} 통과 / ${fail} 실패 / ${skipped} 건너뜀`);
  process.exit(fail ? 1 : 0);
})();
