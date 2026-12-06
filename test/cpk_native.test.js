// s491 출퇴근 장소 고르기 팝업(YJ: "출발지 누르면 팝업 — 지도와 출발지 쓰는 곳 · 쓰면 지도가 그 위치로 가서 표시 · 지도로 찍어서도 · 도착지도")
//   ① CpkCore(순수 자바: 초안 · 후보 · 지도 누름 · 저장 종류)를 JVM 에서 돌린다(CpkJvmTest)
//   ② 엔진(settings.js 'cpk' 팝업 · 설정 첫 화면 칸 → 팝업 · commute-brief 지점 pt)이 모양 · 행동 · 핀 자리를 정한다 — ScreenCore 로도 읽힌다
//   ③ 앱 연결(설정 칸 → 팝업 · 글자 → 버스/장소 찾기 · 지도 누름 · 동 이름 · 저장 → 알람 다시 걸기)
// 실행: node test/cpk_native.test.js   (javac · java 필요)
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e.message || e).split('\n').slice(0, 6).join('\n        ')); } };
const ENV = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', LC_ALL: 'C.UTF-8', LANG: 'C.UTF-8' });
const N = n => path.join(ROOT, 'native', 'shell', n);
const R = n => fs.readFileSync(N(n), 'utf8');
const E = require(path.join(ROOT, 'engine', 'settings.js'));
const CB = require(path.join(ROOT, 'engine', 'commute-brief.js'));
const flat = n => [n].concat((n.kids || []).flatMap(flat));
const nodes = sc => sc.body.flatMap(flat);
const PG = cpk => E.settingsScreen({ cap: 8, p: 'cpk' }, { pf: { pop: true, cpk } });
(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cpkjvm-'));
  await t('CpkCore 를 JVM 에서 컴파일하고 자체 점검(CpkJvmTest)이 모두 통과', async () => {
    const sn = fs.readFileSync(path.join(__dirname, 'shell_native.test.js'), 'utf8');
    const line = sn.split('\n').find(l => /spawnSync\('javac'/.test(l) && /N\('ShellCore\.java'\)/.test(l) && !/-cp', jar/.test(l));
    const core = (line.match(/N\('([A-Za-z]+\.java)'\)/g) || []).map(s => s.slice(3, -2));
    assert.ok(core.includes('CpkCore.java'), '순수 코어 목록에 CpkCore');
    const andLine = sn.split('\n').find(l => /-cp', jar/.test(l) && /N\('ShellActivity\.java'\)/.test(l));
    assert.ok(/N\('CpkCore\.java'\)/.test(andLine), 'android.jar 컴파일 목록에 CpkCore');
    let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out].concat(core.map(N), [path.join(__dirname, 'java', 'CpkJvmTest.java')]), { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stderr || '').slice(0, 1500));
    r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', out, 'com.dullyyj.subway.CpkJvmTest'], { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stdout || '').split('\n').filter(l => /^FAIL/.test(l)).join(' / ').slice(0, 1500));
    assert.ok(/ALL OK/.test(r.stdout) && (r.stdout.match(/^ok /gm) || []).length >= 50, '점검 수');
  });
  await t('엔진 팝업: 제목 · 입력칸 · 후보(지하철 · 버스 · 장소) · 지도(누르면 cpk.map) · 단추 — 뒤로 가기 줄 없음', () => {
    const sc = PG({ k: 'from', q: '검단', sel: null, gps: { la: 37.59, lo: 126.67 }, bus: [{ n: '검단사거리', a: '89001', la: 37.6, lo: 126.65 }], pl: [{ n: '검단신도시 푸르지오', a: '인천 서구', la: 37.61, lo: 126.66 }] });
    assert.ok(sc.ok && sc.info.page === 'cpk' && !JSON.stringify(sc).includes('pg.back'), '팝업');
    const ns = nodes(sc), inb = ns.find(n => n.t === 'inbar');
    assert.ok(ns[1].t === 'text' && /출근 출발지/.test(ns[1].s), '제목 = 칸 이름');
    assert.ok(inb && inb.key === 'cpkq' && inb.watch === true && inb.value === '검단' && inb.eact.v === 'cpk.go', '입력칸(글자마다 앱에 알림 · 엔터 = 첫 후보)');
    const sug = ns.filter(n => n.t === 'sug');
    const u = sug.filter(n => n.badge === '지하철');
    assert.ok(u.length >= 1 && u.length <= 4 && u.every(n => n.act.v === 'cpk.u' && n.act.id === n.name && /^\d+\.\d{6}\|\d+\.\d{6}\|$/.test(n.act.t)), '지하철 후보: 역 이름 + 좌표(앱이 지도 핀으로)');
    assert.ok(sug.some(n => n.badge === '버스' && n.act.v === 'cpk.b.0' && n.sub === '89001') && sug.some(n => n.badge === '장소' && n.act.v === 'cpk.p.0' && n.sub === '인천 서구'), '버스 · 장소 후보');
    assert.ok(sug[sug.length - 1].last === true, '마지막 줄 표시');
    const map = ns.find(n => n.t === 'tmap');
    assert.ok(map && map.act.v === 'cpk.map' && !map.live && map.pts.length === 1 && map.pts[0].k === 'm' && map.pts[0].la === 37.59, '아직 고르지 않았으면 지도는 내 위치(누르면 그 자리)');
    const btns = ns.filter(n => n.t === 'button').map(n => n.act.v).join();
    assert.ok(btns === 'cpk.clear,cpk.cancel,cpk.save', '비우기 · 취소 · 저장: ' + btns);
  });
  await t('엔진 팝업: 고른 곳이 있으면 지도가 그 자리로(역 이름만이면 역 표 좌표) · 후보 줄은 숨김', () => {
    let ns = nodes(PG({ k: 'to', q: '강남', sel: { nm: '강남', s: 'u' } }));
    let pin = ns.find(n => n.t === 'tmap').pts[0];
    assert.ok(pin.k === 's' && pin.l === '강남' && Math.abs(pin.la - 37.4979) < 0.01, '역 이름 → 역 좌표 핀 ' + JSON.stringify(pin));
    assert.ok(!ns.some(n => n.t === 'sug'), '고른 뒤에는 후보 줄 없음');
    assert.ok(ns.some(n => n.t === 'text' && n.s === '강남 · 지하철역'), '고른 곳 한 줄');
    ns = nodes(PG({ k: 'eTo', q: '우리집', sel: { nm: '우리집', s: 'm', la: 37.600123, lo: 126.650456 } }));
    pin = ns.find(n => n.t === 'tmap').pts[0];
    assert.ok(pin.la === 37.600123 && pin.lo === 126.650456 && pin.l === '우리집', '지도에서 고른 곳 핀');
    assert.ok(ns.some(n => n.t === 'text' && n.s === '우리집 · 지도에서 고른 위치'), '종류 글');
    ns = nodes(PG({ k: 'from', q: '서울역', sel: null }));
    assert.ok(Math.abs(ns.find(n => n.t === 'tmap').pts[0].la - 37.55) < 0.02, '고르기 전이라도 친 글자가 역 이름이면 그 역으로 지도가 간다');
    ns = nodes(PG({ k: 'from', q: '', sel: null }));
    assert.ok(ns.find(n => n.t === 'tmap').pts[0].la === 37.4563, '아무것도 모르면 인천시청');
    assert.ok(ns.some(n => n.t === 'text' && /현재 위치 기준/.test(n.s)), '출근 출발지를 비우면 현재 위치 기준 안내');
  });
  await t('엔진 사실: 이상한 값은 버린다(좌표 범위 · 후보 5개 · 모르는 칸/종류)', () => {
    const f = E.settingsPageFacts({ cpk: { k: 'zz', q: 'x'.repeat(99), sel: { nm: '여기', s: 'q', la: 999, lo: 1 }, gps: { la: 0, lo: 0 }, bus: Array(9).fill({ n: 'a', la: 37, lo: 127 }), pl: [{ n: '', la: 37, lo: 127 }, { n: 'b', la: 'x', lo: 1 }] } }).cpk;
    assert.ok(f.k === 'from' && f.q.length === 60 && f.sel.s === 'u' && f.sel.la === null && f.gps === null && f.bus.length === 5 && f.pl.length === 0, JSON.stringify(f).slice(0, 200));
    assert.ok(E.settingsPageFacts({}).cpk === null, '없으면 null');
  });
  await t('설정 첫 화면: 새 앱(cmm)은 장소 칸이 팝업 단추(cpk.open.<칸>) · 옛 앱은 예전 입력칸 그대로', () => {
    const base = { pgs: ['cm', 'wl'], cmi: 1, cmh: 1, cmf: { on: true, from: '아라', to: '' } };
    const nn = nodes(E.settingsScreen({ cap: 8 }, Object.assign({ cmm: 1 }, base)));
    const opens = nn.filter(n => n.act && /^cpk\.open\./.test(n.act.v));
    assert.ok(opens.map(n => n.act.v).join() === 'cpk.open.from,cpk.open.to,cpk.open.eFrom,cpk.open.eTo', opens.map(n => n.act.v).join());
    assert.ok(opens[0].s === '아라' && opens[0].tc === 'text' && opens[1].tc === 'sub', '저장된 이름 · 없으면 흐린 안내 글');
    assert.ok(!nn.some(n => n.t === 'inbar' && /^cmp\./.test(n.key)), '입력칸 대신 단추');
    const old = nodes(E.settingsScreen({ cap: 8 }, base));
    assert.ok(old.filter(n => n.t === 'inbar' && /^cmp\./.test(n.key)).length === 4 && !old.some(n => n.act && /^cpk/.test(n.act.v)), '옛 앱(cmm 없음)은 그대로');
  });
  await t('ScreenCore 가 팝업 화면을 읽는다(앱이 그릴 수 있다)', async () => {
    const cls = fs.mkdtempSync(path.join(os.tmpdir(), 'cpksc-'));
    let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', cls, N('ScreenCore.java'), path.join(__dirname, 'java', 'ScreenCheck.java')], { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stderr || '').slice(0, 800));
    const cases = [PG({ k: 'from', q: '검단', sel: null, gps: { la: 37.59, lo: 126.67 }, bus: [{ n: '검단사거리', a: '', la: 37.6, lo: 126.65 }], pl: [{ n: '푸르지오', a: '인천', la: 37.61, lo: 126.66 }] }),
      PG({ k: 'eTo', q: '우리집', sel: { nm: '우리집', s: 'm', la: 37.6, lo: 126.65 } }), PG({ k: 'to', q: '', sel: null })];
    cases.forEach((sc, i) => {
      const f = path.join(cls, 'c' + i + '.json'); fs.writeFileSync(f, JSON.stringify(sc));
      const q = spawnSync('java', ['-Dfile.encoding=UTF-8', '-cp', cls, 'com.dullyyj.subway.ScreenCheck', f], { env: ENV, encoding: 'utf8' });
      assert.ok(q.status === 0 && /^OK /m.test(q.stdout), 'case ' + i + ' ' + (q.stdout + q.stderr).slice(0, 300));
    });
  });
  await t('s492: 팝업 지도는 고르는 지도(pk: 끌기 · 확대 · 누르면 그 자리) · 길동무 패밀리 줄은 설정 첫 화면에만', async () => {
    const map = nodes(PG({ k: 'from', q: '', sel: null })).find(n => n.t === 'tmap');
    assert.ok(map.pk === 1 && !map.live && map.act.v === 'cpk.map', '엔진: pk:1 (살아 있는 지도와 따로)');
    const cls = fs.mkdtempSync(path.join(os.tmpdir(), 'cpkst-'));
    let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', cls, N('ScreenCore.java'), path.join(__dirname, 'java', 'CpkScreenTest.java')], { env: ENV, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, (r.stderr || '').slice(0, 800));
    const f = path.join(cls, 's.json');
    fs.writeFileSync(f, JSON.stringify(E.settingsScreen({ cap: 8 }, { pgs: ['cm', 'wl'], cmi: 1, cmh: 1, cmm: 1, cmf: { on: true } })) + '\n' + JSON.stringify(PG({ k: 'from', q: '', sel: null })) + '\n');
    r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-cp', cls, 'com.dullyyj.subway.CpkScreenTest', f], { env: ENV, encoding: 'utf8' });
    const L = (r.stdout || '').trim().split('\n'), M = L[0].split(' '), C = L[1].split(' ');
    assert.ok(r.status === 0 && +M[2] === +M[1] + 1, '설정 첫 화면에는 가족 줄이 끼워진다: ' + L[0] + (r.stderr || '').slice(0, 300));
    assert.ok(C[1] === C[2], '팝업(info.page)에는 가족 줄이 없다: ' + L[1]);
    assert.ok(C[3] === 'true' && C[4] === 'false' && C[5] === 'cpk.map', '앱이 고르는 지도로 읽는다: ' + L[1]);
    const sv = R('ScreenView.java');
    assert.ok(/it\.kind == ScreenCore\.K_TMAP && it\.pk && it\.act != null\) \{ float top = lay\.headH \+ it\.y - scrollY;/.test(sv), '본문 안 고르는 지도도 손가락(끌기 · 두 손가락 확대)을 받는다');
    assert.ok(/if \(tmPkV\.length\(\) > 0 && !tmOnBtn\(lx, ly\)\) tmPick\(lx, ly\);/.test(sv) && /b\.v = tmPkV; b\.id = tmPkId; b\.t = String\.format\(java\.util\.Locale\.US, "%\.6f\|%\.6f\|"/.test(sv), '움직이지 않고 한 번 누르면 그 자리 · ± 단추는 확대 · 축소');
    assert.ok(/tmT = it\.pk && lay != null \? lay\.headH \+ it\.y - scrollY : it\.y;/.test(sv) && /else if \(it\.pk\) drawTmapChrome\(cv, it\.label\);/.test(sv), '화면 기준 위치 · ± 단추 그리기');
    assert.ok(/if \(ks\[0\] >= km && ks\[0\] <= pw - km && ks\[1\] >= km && ks\[1\] <= ph - km\) \{ tmView\.cla = keepV\.cla;/.test(sv), '누른 자리가 보이는 곳 안이면 확대 · 가운데를 그대로 둔다');
  });
  await t('s493: 고르는 지도를 끄는 동안에도 지도가 따라 보인다(빈 가장자리는 타일로 먼저 · 벡터 그림은 그림 밖으로 나가면 곧바로 다시 받기)', () => {
    const art = R('TileMapArt.java'), vs = R('VecSnap.java'), tl = R('TileLoader.java'), sv = R('ScreenView.java');
    assert.ok(/if \(fill && vs != null && !vs\.useRaster\(\) && !vs\.covers\(vw\)\) raster\(cv, tl, vw\);\s*\/\/[^\n]*\n\s*boolean vec = vs != null && vs\.draw\(cv, vw, dpr\);/.test(art), '벡터 그림 아래에 타일을 먼저(덮지 못한 때만)');
    assert.ok(/boolean covers\(TileMapCore\.View vw\);/.test(tl) && /@Override public boolean covers\(TileMapCore\.View vw\)/.test(vs), 'VecBack.covers');
    assert.ok(/h\.postDelayed\(fire, s == null \|\| s\.bmp == null \|\| !covers\(s, vw\) \? 0L : DEBOUNCE_MS\);/.test(vs), '그림 밖으로 옮기면 곧바로 새 그림(받는 중이면 끝나자마자)');
    assert.ok(/tmLabel, it\.on \? now : 0L, tmPath, it\.pk\);/.test(sv), '고르는 지도만 채우기(다른 고정 지도는 예전 그대로)');
  });
  await t('commute-brief: 지점(pt)은 이름이 역 이름과 같아도 고른 좌표 그대로 · 혼잡도는 주변 역', () => {
    const p = CB.cbPlan({ kind: 'morn', from: { nm: '아라', lat: 37.6, lng: 126.65, pt: true }, to: { nm: '강남' } });
    assert.ok(p.fromStn && p.fromStn.pt === true && p.fromStn.lat === 37.6 && p.fromStn.name === '아라', JSON.stringify(p.fromStn));
    const p2 = CB.cbPlan({ kind: 'morn', from: { nm: '아라' }, to: { nm: '강남' } });
    assert.ok(p2.fromStn && !p2.fromStn.pt && p2.fromStn.line, '예전(pt 없음)은 역 표에서 찾는다');
    const b = CB.cbBrief({ kind: 'morn', nowMs: Date.UTC(2026, 11, 7, 22, 30), from: { nm: '우리집', lat: 37.6, lng: 126.65, pt: true }, to: { nm: '강남' } });
    assert.ok(b.route && b.route.from.name === '우리집' && b.route.from.lat === 37.6, '경로 출발 = 고른 자리');
    assert.ok(/혼잡도/.test(b.body) && !/우리집 혼잡도/.test(b.body), '혼잡도는 주변 역 이름으로: ' + b.body.split('\n').filter(l => /혼잡도/.test(l)).join());
    const nb = CB.cbPlan({ kind: 'morn', from: { nm: '정류장', lat: 37.6, lng: 126.65, bus: true }, to: { nm: '강남' } });
    assert.ok(nb.fromStn.bus === true && !nb.fromStn.pt, '버스는 그대로');
  });
  await t('앱 연결: 설정 칸 → 팝업 · 글자 → 버스/장소 찾기 · 지도 누름(cpk.map) · 동 이름 · 저장 → 알람 다시 걸기', () => {
    const sa = R('ShellActivity.java'), sv = R('ScreenView.java'), sc = R('ShellCore.java'), cm = R('CmCore.java');
    assert.ok(/a\.v\.startsWith\("cpk\.open\."\)\) \{\s*cpkOpen\(a\.v\.substring\(9\)\);/.test(sa), '설정 칸을 누르면 팝업');
    assert.ok(/"cpk"\.equals\(page\) \|\| ShellCore\.isMenuPage\(page\)/.test(sa) && /if \("wl"\.equals\(page\) \|\| "cpk"\.equals\(page\)\) w\.setSoftInputMode\(/.test(sa), '가운데 팝업 · 키보드가 오면 줄어든다');
    assert.ok(/if \("cpk"\.equals\(setPage\)\) return ShellCore\.pageUrlPlain\("cpk", cpk\.pageFacts\(\)\);/.test(sa), '팝업 화면 = 엔진 cpk + 초안 사실');
    assert.ok(/"cpk"\.equals\(setPage\)\) \{ if \("call"\.equals\(a\.a\)\) cpkAct\(a\); return; \}/.test(sa) && /"cpkq"\.equals\(key\) && "edit"\.equals\(kind\)\) cpkText\(value\)/.test(sa), '눌림(id · t 포함) · 글자');
    assert.ok(/suggestGet\("b", q,/.test(sa) && /suggestGet\("p", q, HomeSearchCore\.placeUrl/.test(sa) && /cpk\.setCands\(q, b, p\)/.test(sa), '버스정류장 · 장소(카카오)를 찾아 엔진에 후보로');
    assert.ok(/HcardsCore\.dongUrl\(HomeSearchCore\.DEFAULT_BASE, la, lo\)/.test(sa) && /cpk\.nameFor\(la, lo, dong\)/.test(sa), '지도에서 고른 곳 → 동 이름');
    assert.ok(/R_SAVED\) != 0\) \{ closeSheet\(\); CommuteAlarm\.rescheduleAsync\(this\); gwSync\(false\); cmReload\(\); return; \}/.test(sa), '저장하면 닫고 알람 · 위젯 · 설정 화면 갱신');
    assert.ok(/"kpg\.map"\.equals\(a\.v\) \|\| "cpk\.map"\.equals\(a\.v\)\)\) \{ blurInput\(\); tmPickAt\(pi, a, x, y\); \}/.test(sv), '지도를 누르면 그 자리 좌표(가족 장소 등록과 같은 길)');
    assert.ok(/b\.append\(",\\"cmm\\":1"\);/.test(sc), '새 앱 표시(cmm)');
    assert.ok(/"2"\.equals\(p\[2\]\.trim\(\)\) \? ",\\"pt\\":true" : ",\\"bus\\":true"/.test(cm) && /static void setPlace\(ShellCore\.Store st, String k, String name, double\[\] geo\) \{ setPlace\(st, k, name, geo, 1\); \}/.test(cm), '지점은 pt · 예전 버스 저장은 그대로');
  });
  await t('워커 사본: settings · commute-brief 가 같고 버전 s491', () => {
    const w = fs.readFileSync(path.join(ROOT, 'engine', 'route-v2-worker.ascii.js'), 'utf8');
    const esc = s => s.replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
    const cut = s => { const i = s.indexOf('if (typeof module'); return (i > 0 ? s.slice(0, i) : s).trimEnd(); };
    for (const f of ['settings.js', 'commute-brief.js']) assert.ok(w.includes(esc(cut(fs.readFileSync(path.join(ROOT, 'engine', f), 'utf8')))), f);
    assert.ok(/var ENGINE_VERSION = "route-v2-2026-12-(0[5-9]|[1-3]\d)s(49[1-9]|[5-9]\d\d)"/.test(w), '버전');
  });
  console.log(`\n${pass} 통과 / ${fail} 실패`);
  process.exit(fail ? 1 : 0);
})();
