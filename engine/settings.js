// 길동무 — 설정 화면 엔진(화면 구성 JSON) 순수 계산 모듈 (route-v2 Worker 에 붙여 넣는 순수 함수; 단일 출처)
//
// ★ 원칙(YJ): "모든 연산은 엔진이 한다. 앱은 엔진이 계산한 그림만 그린다."  (2026-10-18 서버 구동 화면 2호 — 설정 탭)
//   예전엔 설정 탭의 글·순서·상태 문구가 www/index.html 안에 흩어져 있었다(켜짐/꺼짐/문제 문구, 어떤 카드를 언제 보일지 등).
//   이제 앱은 '기기 사실(facts)'만 모아 보내고, 엔진이 무엇을 어떤 순서로 보일지·문구는 무엇인지까지 정해 화면 JSON 으로 내려 준다.
//   앱(네이티브 ScreenCore/ScreenView)은 그 JSON 을 검증해 그리기만 한다. 웹 설정 화면은 폴백(엔진·네이티브가 안 될 때)으로만 남는다.
//
// 입력  settingsScreen({ cap }, facts)
//        cap   = 앱이 그릴 수 있는 화면 규격 수준(3 이상이어야 설정 화면을 만든다)
//        facts = 앱이 모은 기기 사실(전부 선택 — 없으면 기본값):
//          id: 현재 커뮤니티 아이디('' 이면 없음) · np:{arrive,transfer,arrive_reco: 1|0} · npd: 알림 권한 거부(1|0) · rl: 도착 오차 기록(1|0)
//          th: 'dark'|'pastel' · sam: 갤럭시(1|0) · samw: 앱 배터리 '제한됨'(1|0) · errn: 오류 로그 개수 · cm: 출퇴근 알림(1|0|없음) · ovl: 오버레이(1|0|없음) · pgs: 앱이 열 수 있는 하위 화면 이름들(['sam','ovl','arr'] — 없으면 모두 보인다)
// 출력  { ok, v:1, screen:'settings', rev, cover:'tab', head:[], body:[노드…] }  ← 노드 종류는 native/shell/ScreenCore.java 와 같다
//        panel{kids} · text · box · toggle{key} · navrow{act} · select{act:{a:'sel'}} · field{key} · button · spacer
//        act = {a:'set',key} (스위치 — 앱이 먼저 뒤집고 알린다) | {a:'call',v} (앱 안 함수 호출: saveId·clearId·pol.*·errlog) | {a:'web',v} (웹 카드 열기) | {a:'sel',v} (고르기)
//        ★ 2026-10-20 하위 화면(cap 8): settingsScreen({cap:8, p:'cm'|'gw'|'arr'|'ovl'|'dev'|'sam'}, facts{pf:…}) — 예전에 웹 카드 시트로 열던 6개를 같은 방식(엔진이 구성, 앱은 그리기)으로.
//          pf = 그 화면의 기기 사실(켜짐·값·고른 상태만; 문구·요일 계산·시각 글·퇴근 안내는 엔진). 행동은 call(v: pg.back · sam.open · cm.day.N …) 허용 목록만.
// 맨 아래 module.exports 는 시험(Node)용이고 Worker 에서는 함수 선언만 쓰인다.
'use strict';
var SETTINGS_SCREEN_V = 2;
// 일반 사용자에게는 개발자 도구 · 오류 로그 줄을 보이지 않는다(YJ 2026-11-08). 진단이 필요할 때만 true 로 바꿔 다시 배포한다. 하위 화면(dev · erl)과 앱이 모으는 기록은 그대로 둔다.
var SETTINGS_SHOW_DIAG = false;
var SETTINGS_PAGE_CAP = 8;
// 지하철 역 표(HOME_STNS)는 Worker 에서는 앞/뒤에 붙은 engine/home-stations.js 가 채우는 공용 전역이고(여기서 다시 선언하지 않는다), Node(시험)에서는 파일을 불러온다. 요청 때 읽는다(Worker 에서 이 블록이 먼저 평가되므로).
function settingsStns() {
  if (typeof HOME_STNS !== 'undefined' && HOME_STNS) return HOME_STNS;
  try { if (typeof require === 'function') return require('./home-stations').HOME_STNS; } catch (eHs) {}
  return null;
}

// 스위치 키 → 알림 종류 이름
var SETTINGS_NOTIF = [
  { key: 'arrive', title: '도착 임박 알림', desc: '목적지 2정거장 전 · 1정거장 전 (알림·진동·오버레이 테두리)' },
  { key: 'transfer', title: '환승 알림', desc: '환승역 1정거장 전 (알림·진동·오버레이 테두리)' },
  { key: 'arrive_reco', title: '하차 전 추천', desc: '도착 5분 전 카페·야식 추천 (오버레이 하단·앱 안 팝업)' }
];
// 규칙 엔진(rules.js): Worker 에서는 같은 범위의 함수, Node 시험에서는 불러온다
function settingsFlag(v, def) { return v == null ? def : (v === 1 || v === true || v === '1'); }
function settingsStr(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
// ── s486: 남은 시간 알림(내가 만드는 시각 목록) — 이름 최대 6글자 · 시작 시각 · 요일. 위젯 시계 아래에 '이름까지 00시간00분' 으로 나온다 ──
var SETTINGS_WL_MAX = 6, SETTINGS_WL_NAME = 6;
function settingsWlName(v) {
  var a = Array.from(String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim());
  return a.slice(0, SETTINGS_WL_NAME).join('');
}
function settingsWlDays(d) {
  var out = [];
  (Array.isArray(d) ? d : []).forEach(function (v) { v = Math.floor(Number(v)); if (v >= 0 && v <= 6 && out.indexOf(v) < 0) out.push(v); });
  return out.sort();
}
function settingsWlList(a) {
  var out = [];
  (Array.isArray(a) ? a : []).forEach(function (x) {
    if (out.length >= SETTINGS_WL_MAX || !x || typeof x !== 'object') return;
    var t = settingsHm(x.t, ''); if (!t) return;
    out.push({ n: settingsWlName(x.n) || '일정', t: t, d: settingsWlDays(x.d) });
  });
  return out;
}
function settingsWlDraft(x) {
  if (!x || typeof x !== 'object') return null;
  return { i: settingsInt(x.i, -1, SETTINGS_WL_MAX - 1, -1), n: settingsWlName(x.n), ap: x.ap === 'pm' ? 'pm' : 'am', h: settingsInt(x.h, 1, 12, 9), m: settingsInt(x.m, 0, 59, 0), d: settingsWlDays(x.d) };
}
function settingsWlDaysTxt(d) {                                       // [] · 7개 → 매일 / 1~5 → 평일 / 0·6 → 주말 / 그 밖엔 요일 이름
  var k = d.join(',');
  if (!d.length || d.length === 7) return '매일';
  if (k === '1,2,3,4,5') return '평일';
  if (k === '0,6') return '주말';
  return d.map(function (x) { return SETTINGS_DAY_NM[x]; }).join(' ');
}
function settingsFacts(f) {
  f = (f && typeof f === 'object') ? f : {};
  var np = (f.np && typeof f.np === 'object') ? f.np : {};
  var o = {
    id: settingsStr(f.id, 12), np: {}, npd: settingsFlag(f.npd, false), rl: settingsFlag(f.rl, true), th: f.th === 'dark' ? 'dark' : 'pastel',
    sam: settingsFlag(f.sam, false), samw: settingsFlag(f.samw, false), ig: f.ig == null ? null : settingsFlag(f.ig, false), gr: f.gr == null ? null : settingsFlag(f.gr, false), sup: f.sup == null ? null : settingsFlag(f.sup, true), errn: Math.max(0, Math.min(999, Math.floor(Number(f.errn) || 0))),
    cm: f.cm == null ? null : settingsFlag(f.cm, false), ovl: f.ovl == null ? null : settingsFlag(f.ovl, false),
    yt: settingsFlag(f.yt, false),          // s556: 이 앱은 설정 줄의 https 주소를 열 줄 안다 — 그때만 [길동무 친구들 이야기]
    gd: settingsFlag(f.gd, false),          // s548: 이 앱은 화면 설명(처음 들어갈 때 지시선)을 그린다 — 그때만 [사용 설명 다시 보기]
    cmi: settingsFlag(f.cmi, false), cmh: settingsFlag(f.cmh, false), cmm: settingsFlag(f.cmm, false), cmv: settingsFlag(f.cmv, false),          // s500 cmv: 출퇴근 환승역 칸(새 앱만)          // s491 cmm: 장소 칸을 누르면 지도 팝업(새 앱만)
                                                         // s278: 새 앱은 출퇴근 브리핑을 설정 화면 안에 그대로 펼친다(옛 앱은 '시간 · 장소 · 요일 설정' 줄 → 하위 화면)
    cmf: f.cmf && typeof f.cmf === 'object' ? settingsPageFacts(f.cmf) : null,
    cmb: (f.cmf && Array.isArray(f.cmf.bus)) ? f.cmf.bus.slice(0, 12).map(function (x) { return settingsStr(x, 60).trim(); }) : [],
    nloud: f.nloud == null ? null : settingsFlag(f.nloud, false),                                  // s487: 무음일 때도 소리(새 앱만 보낸다)
    wlc: settingsFlag(f.wlc, false), wleft: settingsFlag(f.wleft, false), wl: settingsWlList(f.wl),                      // s486: 남은 시간 알림 카드(새 앱만 wlc=1) · 켬/끔 · 내 알림 목록
    pgs: Array.isArray(f.pgs) ? f.pgs.filter(function (x) { return typeof x === 'string'; }).slice(0, 12) : null          // 앱이 실제로 열 수 있는 하위 화면 이름들(없으면 모두 보인다)
  };
  SETTINGS_NOTIF.forEach(function (n) { o.np[n.key] = settingsFlag(np[n.key], true); });          // 알림은 기본 켜짐(저장값이 0 일 때만 꺼짐)
  return o;
}
function settingsHash(s) {                       // djb2 — 같은 화면이면 같은 rev (앱이 '바뀌었나'만 본다)
  var h = 5381;
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
// ── 노드 만들기(모양 한 곳) ──
function settingsTitleN(s, mb) { return { t: 'text', s: s, size: 15, bold: true, color: 'text', pad: [0, 0, 0, mb == null ? 4 : mb], lh: 1.3 }; }
function settingsDescN(s, mb, hl) { var n = { t: 'text', s: s, size: 12, color: 'sub', lh: 1.5, pad: [0, 0, 0, mb == null ? 12 : mb] }; if (hl) n.hl = hl; return n; }
function settingsPanelN(kids, mt) { return { t: 'panel', pad: [16, mt == null ? 12 : mt, 16, 0], ip: [16, 16, 16, 16], fill: 'card', line: 'border', r: 14, kids: kids }; }
function settingsBoldN(parts) {                           // [[글, 굵게 0|1], …] → { s, hl }
  var s = '', hl = [];
  parts.forEach(function (p) { if (p[1]) hl.push([s.length, s.length + p[0].length]); s += p[0]; });
  return { s: s, hl: hl };
}
function settingsStatN(s) { return { t: 'box', s: s, size: 11.5, lh: 1.6, color: 'text', fill: 'bg', line: 'border', r: 8, ip: [10, 8, 10, 8], pad: [0, 0, 0, 0] }; }
function settingsNavN(title, sub, act, top) { var n = { t: 'navrow', title: title, act: act, top: !!top, size: 13 }; if (sub) n.sub = sub; return n; }

function settingsScreen(inp, factsIn) {
  inp = inp || {};
  if (!(Number(inp.cap) >= 3)) return { ok: false, error: 'cap' };
  if (inp.p) return settingsPageScreen(inp, factsIn);
  var f = settingsFacts(factsIn), body = [];
  var pg = Number(inp.cap) >= SETTINGS_PAGE_CAP;                       // 새 앱이면 눌렀을 때 네이티브 하위 화면으로(act call pg.<이름>), 옛 앱이면 예전 웹 카드 시트로(act web)
  var pgHas = function (k) { return !f.pgs || f.pgs.indexOf(k) >= 0; };
  var pgAct = function (k) { return pg ? { a: 'call', v: 'pg.' + k } : { a: 'web', v: k }; };

  // 1) 커뮤니티 아이디
  var idKids = [{ t: 'row', gap: 8, pad: [0, 0, 0, 6], kids: [settingsTitleN('커뮤니티 아이디', 0), { t: 'text', s: '아이디는 기기에만 저장됩니다', size: 10.5, color: 'sub', lh: 1.3, align: 'right', pad: [0, 4, 0, 0] }] }];          // s407: 제목 옆 작은 회색 글(아래 안내 글은 없앴다)
  var d1 = settingsBoldN([['아이디를 등록하면 게시글 작성과 실시간 채팅에 참여할 수 있어요.\n아이디 없이도 글과 채팅을 ', 0], ['구경', 1], ['하는 건 자유롭게 가능합니다.', 0]]);
  idKids.push(settingsDescN(d1.s, 14, d1.hl));
  if (f.id) {
    var curS = '현재 아이디\n' + f.id;                                                 // 웹 #curIdBox: 작은 글 '현재 아이디' 아래 금색 굵은 아이디(두 줄)
    idKids.push({ t: 'box', s: curS, hl: [[7, curS.length]], hc: 'gold', size: 13, lh: 1.45, color: 'sub', fill: '#1c1c1e', line: '', tc: 'sub', r: 10, ip: [13, 11, 13, 11], pad: [0, 0, 0, 12] });
  }
  idKids.push({ t: 'field', key: 'cid', hint: '아이디 입력 (2~12자, 한글/영문/숫자)', value: f.id, maxlen: 12, h: 40, size: 14, r: 9, pad: [0, 0, 0, 10] });
  idKids.push({ t: 'button', s: '아이디 저장', size: 14, h: 42, r: 10, bold: true, fill: 'gold', line: 'none', tc: '#121214', act: { a: 'call', v: 'saveId' } });
  if (f.id) idKids.push({ t: 'button', s: '아이디 삭제', size: 12, h: 38, r: 10, bold: true, fill: 'none', line: 'border2', tc: '#ff453a', pad: [0, 8, 0, 0], act: { a: 'call', v: 'clearId' } });
  body.push(settingsPanelN(idKids, 16));

  // 2~4) 새 앱(pgs 에 notif · conv 가 있다): 알림 · 편의 기능은 줄 하나로 줄이고, 누르면 가운데 팝업에서 설정한다 / 옛 앱: 예전 긴 화면 그대로
  var menu = pg && pgHas('notif') && pgHas('conv') && !!f.pgs, menuPanel = null;
  if (menu) {
    var nOn = 0; SETTINGS_NOTIF.forEach(function (n) { if (f.np[n.key]) nOn++; });
    menuPanel = settingsPanelN([settingsTitleN('알림 · 편의 기능', 4), settingsDescN('눌러서 따로 설정해요.', 4),
      settingsNavN('알림 설정', '켜짐 ' + nOn + '/' + SETTINGS_NOTIF.length, { a: 'call', v: 'pg.notif' }, true),
      settingsNavN('편의 기능', '', { a: 'call', v: 'pg.conv' }, true)]);
  } else {
    // 2) 알림 설정
    var nk = [settingsTitleN('알림 설정', 4), settingsDescN('받고 싶은 알림만 골라서 켜고 끌 수 있어요. 끄면 진동도 함께 꺼져요.', 12)];
    if (f.npd) nk.push({ t: 'box', s: '알림 권한이 꺼져 있어요. 기기 설정 > 앱 > 길동무 > 알림에서 허용해주세요.', size: 12, lh: 1.5, tc: '#ff453a', color: 'text', fill: 'rgba(255,69,58,0.12)', line: 'rgba(255,69,58,0.35)', r: 10, ip: [12, 10, 12, 10], pad: [0, 0, 0, 4] });
    SETTINGS_NOTIF.forEach(function (n, i) {
      nk.push({ t: 'toggle', key: 'n.' + n.key, title: n.title, sub: n.desc, on: !!f.np[n.key], top: true, vp: 9, size: 13.5, ssize: 11, onc: '#30d158' });
    });
    body.push(settingsPanelN(nk));

    // 3) 갤럭시 전용
    if (f.sam) {
      var sk = [settingsTitleN('갤럭시 백그라운드 유지', 4)];
      var sd = settingsBoldN([['갤럭시는 며칠 안 쓴 앱을 자동 절전시켜 화면이 꺼진 동안의 하차 알림이 멈출 수 있어요. 길동무를 ', 0], ['자동으로 절전하지 않는 앱', 1], ['에 넣어 두면 안전해요.', 0]]);
      sk.push(settingsDescN(sd.s, 8, sd.hl));
      if (f.samw) sk.push({ t: 'box', s: '이 앱의 배터리 사용이 제한됨으로 되어 있어요. 앱 정보 > 배터리에서 제한 없음으로 바꿔 주세요.', size: 12, lh: 1.5, tc: '#ff9f0a', color: 'text', fill: 'rgba(255,159,10,0.12)', line: 'rgba(255,159,10,0.35)', r: 10, ip: [12, 10, 12, 10], pad: [0, 0, 0, 4] });
      if (pgHas('sam')) sk.push({ t: 'button', s: '자동 절전 제외 설정 열기', size: 13, h: 40, r: 10, bold: true, fill: 'gold', line: 'none', tc: '#121214', act: pgAct('sam') });      // 웹 samSetCard 의 금색 전체 폭 단추
      body.push(settingsPanelN(sk));
    }

    // 4) 안내 정확도
    body.push(settingsPanelN([
      settingsTitleN('안내 정확도 향상', 2),
      { t: 'toggle', key: 'rl', title: '익명 이용 통계', sub: '앱을 연 횟수, 예상과 실제 도착 시간의 차이, 안내 중 지나간 정류장·역 이름과 시각을 보내요. 노선마다 평소 얼마나 늦는지 배워 도착 시각을 더 정확하게 맞추는 데 써요. 누가 보냈는지·출발지·위치 좌표·기기 정보는 보내지 않아요.', on: f.rl, vp: 6, size: 13.5, ssize: 11, onc: '#30d158' }
    ]));
  }

  // 6) 웹 설정 탭과 같은 순서의 기능 카드: 출퇴근 브리핑 → 캐릭터 시계 위젯 → 하차 추천 → 다른 앱 위에 표시 → 개발자 도구 (웹은 카드 안에 입력칸을 펼치고, 앱은 카드 아래 줄을 눌러 같은 내용의 하위 화면을 연다)
  var onTxt = function (v) { return v == null ? '' : (v ? '켜짐' : '꺼짐'); };
  if (pgHas('cm') && f.cmi && f.cmf) {
    var cmInfo = {}, cmKids = settingsCmInline(f, cmInfo);
    body.push(settingsPanelN(cmKids));
  } else if (pgHas('cm')) {
    var cmd = settingsBoldN([['설정한 시각에 ', 0], [f.pgs ? '날씨 + 혼잡도 + 준비물 한마디' : '날씨 + AI 역무원 요약', 1], ['를 알림으로 보내드려요.', 0]]);
    body.push(settingsPanelN([settingsTitleN('출퇴근 브리핑 알림', 4), settingsDescN(cmd.s, 6, cmd.hl), settingsNavN('시간 · 장소 · 요일 설정', onTxt(f.cm), pgAct('cm'), true)]));
  }
  if (f.wlc && pgHas('wl')) body.push(settingsWlPanel(f));                              // s486: 출퇴근 브리핑 카드 바로 아래 — 남은 시간 알림
  if (pgHas('gw') && !menu) body.push(settingsPanelN([settingsTitleN('캐릭터 시계 위젯', 4),
    settingsDescN('평소엔 캐릭터들이 각자 집에서 자고 있다가, 화면을 켜면 일어나 시계 주변을 돌아다니며 시계에 매달리고 응가도 해요. 출·퇴근 시각이 되면 캐릭터가 모여 응원하고 [출근하기]·[퇴근하기] 버튼이 나와요.', 6),
    settingsNavN('위젯 추가 · 돌아다니는 시간', '', pgAct('gw'), true)]));
  if (pgHas('arr') && !menu) body.push(settingsPanelN([settingsTitleN(f.pgs ? '하차 7분 전 추천' : '하차 5분 전 추천', 4),
    settingsDescN(f.pgs ? '도착 7분 전에 시간대별로 보내는 추천이에요. 시험 버튼으로 실제 알림과 같은 내용을 미리 받아 볼 수 있어요.' : '도착 5분 전에 시간대별로 보내는 추천이에요. 시험 버튼으로 실제 알림과 같은 내용을 미리 받아 볼 수 있어요.', 6),
    settingsNavN('시험 알림 · 상태 확인', '', pgAct('arr'), true)]));
  if (pgHas('ovl') && !menu) body.push(settingsPanelN([settingsTitleN('다른 앱 위에 표시', 4),
    settingsDescN('다른 앱을 쓰는 동안 현재역 · 남은시간을 화면 위쪽에 작은 막대로 띄워요. 안내 정보만 보여주고 광고는 넣지 않아요.', 6),
    settingsNavN('표시 설정', onTxt(f.ovl), pgAct('ovl'), true)]));
  var devP = (SETTINGS_SHOW_DIAG && pgHas('dev')) ? settingsPanelN([settingsTitleN('개발자 도구', 4),
    settingsDescN('오버레이 시나리오 시험 같은 진단 도구예요.', 6),
    settingsNavN('도구 열기', '', pgAct('dev'), true)]) : null;
  if (!menu && devP) body.push(devP);

  // 7) 테마
  var dk = f.th === 'dark';
  var themeP = settingsPanelN([
    settingsTitleN('테마 설정', 4), settingsDescN('앱 전체 색상 테마를 변경할 수 있어요.', 14),
    { t: 'select', title: '다크 블랙', sub: '깊고 선명한 다크 테마', on: dk, act: { a: 'sel', v: 'dark' }, fill: '#18181a', line: 'border', onl: '#d4af37', tc: '#f2f2f7', sc: '#8e8e93', chk: '#d4af37', ckf: '#121214',
      prev: ['#121214', '#1c1c1e', '#3a3a3c', '#d4af37', '#3a3a3c'], pad: [0, 0, 0, 10] },
    { t: 'select', title: '하늘 파스텔', sub: '맑고 시원한 하늘색 테마', on: !dk, act: { a: 'sel', v: 'pastel' }, fill: 'card', line: 'border', onl: '#1d9bf0', chk: '#1d9bf0', ckf: '#ffffff',
      prev: ['#f0f4f8', '#ffffff', '#dce8f0', '#1d9bf0', '#dce8f0'] }
  ]);
  if (menu) { body.push(themeP, menuPanel); if (devP) body.push(devP); }          // s407 순서: 커뮤니티 아이디 → 출퇴근 브리핑 → 테마 → 알림 · 편의 기능 → (앱이 끼우는 길동무 패밀리) → 개발자 도구 → 약관
  else body.push(themeP);

  // 7-1) s548 사용 설명(화면 설명을 그리는 새 앱만)
  if (f.gd) body.push(settingsPanelN([settingsTitleN('사용 설명', 4), settingsDescN('각 화면에 처음 들어갈 때 보여 준 설명을 다시 볼 수 있어요.', 6),
    settingsNavN('사용 설명 다시 보기', '', { a: 'call', v: 'gd.reset' }, true)]));

  // 7-2) s556 길동무 친구들 이야기(유튜브) — 주소를 여는 새 앱(yt:1)만
  if (f.yt) body.push(settingsPanelN([settingsTitleN('길동무 친구들 이야기', 4), settingsDescN('길동무와 함께 다니는 친구들의 이야기와 이용 꿀팁을 유튜브에서 볼 수 있어요.', 6),
    settingsNavN('유튜브에서 보기', '', { a: 'open', url: 'https://www.youtube.com/@GilDongMu_Official?utm_source=app&utm_medium=settings&utm_campaign=friends' }, true)]));

  // 8) 약관
  body.push(settingsPanelN([
    settingsTitleN('약관 및 정책', 4),
    settingsNavN('개인정보처리방침', '', { a: 'call', v: 'pol.privacy' }, true),
    settingsNavN('위치기반서비스 이용약관', '', { a: 'call', v: 'pol.location' }, true),
    settingsNavN('데이터 출처 및 고지', '', { a: 'call', v: 'pol.opensource' }, true)
  ].concat(SETTINGS_SHOW_DIAG ? [settingsNavN('오류 로그', f.errn > 0 ? String(f.errn) : '', { a: 'call', v: 'errlog' }, true)] : [])));
  body.push({ t: 'spacer', h: 28 });

  var out = { ok: true, v: 1, screen: 'settings', cover: 'tab', head: [{ t: 'divider', pad: [0, 0, 0, 0], c: 'border' }], body: body };
  out.rev = 's' + SETTINGS_SCREEN_V + ':' + settingsHash(JSON.stringify(body));
  return out;
}

// ══════════════════════════════════════════════════════════════════════════
// ★ 하위 화면(cap 8) — 예전에 '웹 카드 시트'로 열던 6개: 갤럭시 절전 · 다른 앱 위에 표시 · 개발자 도구 · 하차 추천 시험 · 캐릭터 시계 위젯 · 출퇴근 브리핑.
//   앱은 pf(기기 사실)만 보낸다 — 켜짐·값·고른 칸·읽은 숫자. 글(상태 문구·시각 글·요일 안내·퇴근 힌트·시간대 이름)과 어떤 칸을 어떻게 보일지는 여기서 정한다.
//   행동(act call v): pg.back(설정으로) · sam.open · bat.req · ovl.diag · pf.live · pf.rec · dev.start.<모드> · dev.stop · arr.t.<종류> · arr.demo · arr.stat ·
//   gw.add.<hb|hw|vb|vw> · gw.roam.<dn|up> · erl.copy · erl.clear · locd.ok · locd.no · ask.ok · ask.no · cm.day.<0-6> · cm.preset.<weekday|weekend|all> · cm.tp.<morn|eve> · cm.test · cm.pick.<from|to|eFrom|eTo> ·
//   tp.ap.<am|pm> · tp.h.<1-12> · tp.m.<0-55> · tp.ok · tp.cancel · pk.save · pk.clear · pk.u.<번호> · pk.b.<번호> · pk.cancel.   스위치(toggle) 키: cm · ovl.
// ══════════════════════════════════════════════════════════════════════════
var SETTINGS_PAGES = { cpk: '출퇴근 장소', notif: '알림 설정', conv: '편의 기능', cmb: '출퇴근 브리핑', sam: '갤럭시 백그라운드 유지', ovl: '다른 앱 위에 표시', dev: '개발자 도구', arr: '하차 5분 전 추천', gw: '캐릭터 시계 위젯', wl: '남은 시간 알림', cm: '출퇴근 브리핑 알림', polp: '개인정보처리방침', poll: '위치기반서비스 이용약관', polo: '데이터 출처 및 고지', erl: '오류 로그', locd: '위치 정보 이용 안내', askbat: '화면을 꺼도 끊기지 않게', asksam: '갤럭시 절전 제외', askovl: '다른 앱 위에 표시' };
var SETTINGS_ASK = { askbat: 1, asksam: 1, askovl: 1 };      // 처음 설치 때 이어서 묻는 기기 설정 안내 — 뒤로 가기 없이 [나중에]/[설정하기] 만
var SETTINGS_DAY_NM = ['일', '월', '화', '수', '목', '금', '토'];
var SETTINGS_BK = ['알 수 없음', '활성', '작업 집합', '자주 사용', '드물게 사용', '제한'];
var SETTINGS_PICK = { from: ['출근 출발지 (집 근처)', '지하철·버스 (예: 아라)', '현재 위치 기준'], to: ['출근 도착지 (회사 근처)', '지하철·버스 (예: 강남)', '현재 위치 기준'],
                      eFrom: ['퇴근 출발지', '비우면 회사 근처 역', '출근 도착지와 같음'], eTo: ['퇴근 도착지', '비우면 집 근처 역', '출근 출발지와 같음'],
                      via: ['출근 환승역', '지하철역 (예: 아라)', '앱이 골라요'], eVia: ['퇴근 환승역', '지하철역 (예: 아라)', '출근 환승역 그대로'] };      // s500 환승역(새 앱 cmv — 지하철역만)
var SETTINGS_VIA = { via: 1, eVia: 1 };
var SETTINGS_PICK_MAX = 12, SETTINGS_BUS_MAX = 5;

function settingsHm(v, def) { return (typeof v === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v)) ? ('0' + v.split(':')[0]).slice(-2) + ':' + v.split(':')[1] : def; }
function settingsFmtTime(hm) {                                      // 예전 _cmFmtTime 과 같다: '07:30' → '오전 7:30'
  var p = String(hm || '07:30').split(':'), h = parseInt(p[0], 10) || 0, mi = p[1] || '00';
  return (h < 12 ? '오전' : '오후') + ' ' + ((h % 12) || 12) + ':' + mi;
}
function settingsInt(v, lo, hi, def) { v = Math.floor(Number(v)); return (isFinite(v) && v >= lo && v <= hi) ? v : def; }
// 반응 속도 기록(앱 PerfLog): d = 그리기 [횟수, 평균ms, 최대ms, 느린 수] · l = 화면 구성 [같은 모양] · n = 서버 요청 [[경로, 횟수, 평균ms, 최대ms, 실패], …]. 없으면 null(옛 앱).
function settingsPerfFacts(p) {
  if (!p || typeof p !== 'object') return null;
  var four = function (a) { a = Array.isArray(a) ? a : []; return [0, 1, 2, 3].map(function (i) { return settingsInt(a[i], 0, 99999999, 0); }); };
  var net = (Array.isArray(p.n) ? p.n : []).slice(0, 40).map(function (r) {
    r = Array.isArray(r) ? r : [];
    return { p: settingsStr(r[0], 40), n: settingsInt(r[1], 0, 99999999, 0), a: settingsInt(r[2], 0, 99999999, 0), m: settingsInt(r[3], 0, 99999999, 0), x: settingsInt(r[4], 0, 99999999, 0), sv: settingsInt(r[5], -1, 99999999, -1) };
  });
  var spans = (Array.isArray(p.s) ? p.s : []).slice(0, 14).map(function (r) {            // 구간 시간: [이름, 횟수, 평균ms, 최대ms]
    r = Array.isArray(r) ? r : [];
    return { p: settingsStr(r[0], 40), n: settingsInt(r[1], 0, 99999999, 0), a: settingsInt(r[2], 0, 99999999, 0), m: settingsInt(r[3], 0, 99999999, 0) };
  });
  return { d: four(p.d), l: four(p.l), n: net, s: spans };
}
// 반응 속도 글: 기준(느림) = 그리기 17ms · 화면 구성 16ms 이상, 서버 평균 800ms 이상. 느린 비율이 5% 를 넘거나 최대가 100ms 를 넘으면 짚어 준다.
function settingsPerfLines(pf) {
  var d = pf.d, l = pf.l, out = [];
  var pct = function (a) { return a[0] ? Math.round(a[3] * 1000 / a[0]) / 10 : 0; };
  out.push('그리기  ' + d[0] + '회 · 평균 ' + d[1] + 'ms · 최대 ' + d[2] + 'ms · 느린 것 ' + d[3] + '회(' + pct(d) + '%)');
  out.push('화면 구성  ' + l[0] + '회 · 평균 ' + l[1] + 'ms · 최대 ' + l[2] + 'ms · 느린 것 ' + l[3] + '회(' + pct(l) + '%)');
  var slowNet = [];
  pf.n.slice().sort(function (a, b) { return (b.a * b.n) - (a.a * a.n); }).slice(0, 14).forEach(function (r) {          // 총 걸린 시간(평균×횟수)이 큰 것부터 14개 — 오래 걸린 주소가 맨 위
    out.push('서버 ' + r.p + '  ' + r.n + '회 · 평균 ' + r.a + 'ms · 최대 ' + r.m + 'ms' + (r.sv >= 0 ? ' (서버 처리 ' + r.sv + 'ms · 전송 ' + Math.max(0, r.a - r.sv) + 'ms)' : '') + (r.x ? ' · 실패 ' + r.x + '회' : ''));
    if (r.n >= 2 && r.a >= 800) slowNet.push(r.p);
  });
  (pf.s || []).forEach(function (r) { out.push('구간 ' + r.p + '  ' + r.n + '회 · 평균 ' + r.a + 'ms · 최대 ' + r.m + 'ms'); });          // 사람이 느끼는 한 동작(진입→화면)의 시작부터 끝까지
  var notes = [];
  if (d[0] >= 30 && (pct(d) > 5 || d[2] > 100)) notes.push('그리기가 자주 느려요(17ms 넘는 비율 ' + pct(d) + '%, 최대 ' + d[2] + 'ms) — 한 화면에 그릴 것이 많거나 계속 다시 그리는 곳이 있다는 뜻이에요.');
  if (l[0] >= 5 && (pct(l) > 5 || l[2] > 100)) notes.push('화면 구성이 느려요(최대 ' + l[2] + 'ms) — 목록이 길거나 글이 많은 화면이에요.');
  if (slowNet.length) notes.push('서버 응답이 느려요: ' + slowNet.join(', ') + ' (평균 800ms 이상).');
  if (!notes.length) notes.push(d[0] + l[0] < 20 ? '아직 기록이 적어요. 앱을 쓰다가 다시 열어 보세요.' : '큰 문제 없음.');
  return out.concat(['', '판정: ' + notes.join(' ')]);
}
function settingsPageFacts(pf) {
  pf = (pf && typeof pf === 'object') ? pf : {};
  var tri = function (v) { return v == null ? null : settingsFlag(v, false); };
  var days = [];
  (Array.isArray(pf.days) ? pf.days : []).forEach(function (d) { d = Math.floor(Number(d)); if (d >= 0 && d <= 6 && days.indexOf(d) < 0) days.push(d); });
  days.sort();
  var tp = (pf.tp && typeof pf.tp === 'object') ? pf.tp : null, pk = (pf.pick && typeof pf.pick === 'object') ? pf.pick : null, st = (pf.st && typeof pf.st === 'object') ? pf.st : null;
  var dg = (st && st.dg && typeof st.dg === 'object') ? st.dg : {};
  return {
    sm: settingsFlag(pf.sm, false), w: settingsFlag(pf.w, false), ig: tri(pf.ig), bk: pf.bk == null ? null : settingsInt(pf.bk, 0, 5, 0), er: settingsFlag(pf.er, false), sok: tri(pf.sok),
    nat: settingsFlag(pf.nat, true), sup: tri(pf.sup), gr: tri(pf.gr), on: settingsFlag(pf.on, false), pfl: settingsFlag(pf.pfl, false), pfr: settingsFlag(pf.pfr, false), nv: settingsFlag(pf.nv, false),
    perf: settingsPerfFacts(pf.perf),
    ph: ['plain', 'reco', 'alert2', 'alert1', 'quit'].indexOf(pf.ph) >= 0 ? pf.ph : '', left: settingsInt(pf.left, 0, 600, 0), stopped: settingsFlag(pf.stopped, false),
    more: Math.max(0, Math.min(999, Math.round(Number(pf.more)) || 0)),
    errs: (Array.isArray(pf.errs) ? pf.errs : []).slice(-40).map(function (e) { e = e && typeof e === 'object' ? e : {}; return { t: settingsStr(e.t, 24), m: settingsStr(e.m, 300), f: settingsStr(e.f, 200), s: settingsStr(e.s, 600), n: settingsInt(e.n, 1, 9999, 1) }; }),
    roam: settingsInt(pf.roam, 2, 10, 6), wleft: settingsFlag(pf.wleft, false), wl: settingsWlList(pf.wl), wd: settingsWlDraft(pf.wd), mOn: settingsFlag(pf.mOn, false), eOn: settingsFlag(pf.eOn, false),
    morn: settingsHm(pf.morn, '07:30'), eve: settingsHm(pf.eve, '18:30'), days: days,
    from: settingsStr(pf.from, 60), to: settingsStr(pf.to, 60), eFrom: settingsStr(pf.eFrom, 60), eTo: settingsStr(pf.eTo, 60), via: settingsStr(pf.via, 60), eVia: settingsStr(pf.eVia, 60),
    pop: settingsFlag(pf.pop, false),                                                       // 팝업(가운데 창)으로 열린 화면 — 뒤로 가기 줄 없이
    cb: (pf.cb && typeof pf.cb === 'object') ? { kind: pf.cb.kind === 'eve' ? 'eve' : 'morn', title: settingsStr(pf.cb.title, 80), body: settingsStr(pf.cb.body, 900) } : null,
    sub: pf.sub === 'tp' ? 'tp' : (pf.sub === 'pick' ? 'pick' : ''),
    tp: tp ? { t: tp.t === 'eve' ? 'eve' : 'morn', ap: tp.ap === 'pm' ? 'pm' : 'am', h: settingsInt(tp.h, 1, 12, 7), m: settingsInt(tp.m, 0, 55, 0) - (settingsInt(tp.m, 0, 55, 0) % 5) } : null,
    pick: pk ? { k: SETTINGS_PICK[pk.k] ? pk.k : 'from', q: settingsStr(pk.q, 60) } : null,
    cpk: settingsCpkFacts(pf.cpk),                                                           // s491 출퇴근 장소 고르기 팝업(지도)
    st: st ? { timer: settingsFlag(st.timer, false), route: settingsFlag(st.route, false), dest: settingsStr(st.dest, 40), rem: st.rem == null ? null : settingsInt(st.rem, 0, 86400, 0),
               pre: settingsInt(st.pre, 1, 60, 10), slot: ['morning', 'lunch', 'night', 'shop', 'none'].indexOf(st.slot) >= 0 ? st.slot : 'none', dinner: settingsFlag(st.dinner, false),
               alertAt: (typeof st.alertAt === 'number' && isFinite(st.alertAt)) ? st.alertAt : null, tickAt: (typeof st.tickAt === 'number' && isFinite(st.tickAt)) ? st.tickAt : null,
               tzo: (typeof st.tzo === 'number' && isFinite(st.tzo) && Math.abs(st.tzo) <= 1000) ? st.tzo : -540, policy: settingsFlag(st.policy, false),
               dg: { stage: settingsStr(dg.stage, 60), at: (typeof dg.at === 'number' && isFinite(dg.at)) ? dg.at : null, err: settingsStr(dg.err, 100) },
               err: settingsStr(st.err, 100) } : null
  };
}
// 'HH:MM:SS' 시계 글(예전 toLocaleTimeString ko-KR 과 같은 '오후 3:07:12')
function settingsClock(ms, tzo) {
  var d = new Date(ms - tzo * 60000), h = d.getUTCHours();
  return (h < 12 ? '오전' : '오후') + ' ' + ((h % 12) || 12) + ':' + ('0' + d.getUTCMinutes()).slice(-2) + ':' + ('0' + d.getUTCSeconds()).slice(-2);
}
// 지하철 후보: 예전 _cmSug 와 같다 — 공백·끝 '역' 을 떼고, 이름이 글자로 시작하는 역을 먼저(12개까지), 글자가 들어 있는 역을 그다음에 모아 12개까지. 같은 이름은 하나.
function settingsStnFind(q) {
  q = String(q || '').replace(/\s+/g, '').replace(/역$/, '');
  var out = { u: [], pk: [] };
  var STNS = settingsStns();
  if (!q || !Array.isArray(STNS)) return out;
  var map = {}, order = [], i, s, it;
  for (i = 0; i < STNS.length; i++) {
    s = STNS[i];
    if (!s || typeof s[0] !== 'string') continue;
    if (!Object.prototype.hasOwnProperty.call(map, s[0])) { map[s[0]] = { name: s[0], plain: s[0].replace(/\s+/g, ''), lines: [], la: s[2], lo: s[3] }; order.push(map[s[0]]); }
    if (map[s[0]].lines.indexOf(s[1]) < 0) map[s[0]].lines.push(s[1]);
  }
  var pre = [], mid = [];
  for (i = 0; i < order.length; i++) {
    it = order[i];
    var p = it.plain.indexOf(q);
    if (p === 0) { pre.push(it); if (pre.length >= SETTINGS_PICK_MAX) break; }
    else if (p > 0 && mid.length < SETTINGS_PICK_MAX) mid.push(it);
  }
  pre.concat(mid).slice(0, SETTINGS_PICK_MAX).forEach(function (x) {
    out.u.push({ n: x.name, l: '지하철 · ' + x.lines.slice(0, 2).join('·') + (x.lines.length > 2 ? ' 외' : ''), la: x.la, lo: x.lo });
    out.pk.push({ name: x.name });
  });
  return out;
}

// ── 노드 만들기 ──
function settingsCall(v) { return { a: 'call', v: v }; }
function settingsBtnN(s, v, o) {                                    // o: { gold, on, h, size, mb, tc }
  o = o || {};
  var n = { t: 'button', s: s, size: o.size || 13, h: o.h || 42, r: 10, bold: true, act: settingsCall(v) };
  if (o.gold) { n.fill = 'gold'; n.line = 'none'; n.tc = '#121214'; }
  else if (o.on) { n.fill = 'gold'; n.line = 'gold'; n.tc = '#121214'; }
  else { n.fill = o.fill || 'none'; n.line = 'border2'; n.tc = o.tc || 'text'; }
  if (o.mb != null) n.pad = [0, 0, 0, o.mb];
  return n;
}
function settingsRowN(kids, mb) { return { t: 'row', gap: 8, pad: [0, 0, 0, mb == null ? 8 : mb], kids: kids }; }
function settingsBackN(label) { return { t: 'button', s: '‹ ' + (label || '설정'), size: 14, h: 42, r: 12, bold: true, fill: 'card', line: 'border', tc: 'text', pad: [14, 12, 14, 0], act: settingsCall('pg.back') }; }
function settingsWarnN(parts, mb) { var b = settingsBoldN(parts); return { t: 'box', s: b.s, hl: b.hl, size: 12, lh: 1.5, tc: '#ff9f0a', color: 'text', fill: 'rgba(255,159,10,0.12)', line: 'rgba(255,159,10,0.35)', r: 10, ip: [12, 10, 12, 10], pad: [0, 0, 0, mb == null ? 12 : mb] }; }
function settingsTipN(parts) { var b = settingsBoldN(parts); return { t: 'box', s: b.s, hl: b.hl, size: 11.5, lh: 1.6, color: 'text', fill: 'rgba(10,132,255,0.10)', line: 'rgba(10,132,255,0.3)', r: 8, ip: [10, 8, 10, 8], pad: [0, 10, 0, 0] }; }
function settingsSmallN(s, mt, mb, hl) { var n = { t: 'text', s: s, size: 11, color: 'sub', lh: 1.55, pad: [0, mt == null ? 0 : mt, 0, mb == null ? 0 : mb] }; if (hl) n.hl = hl; return n; }
function settingsLabelN(s, mb) { return { t: 'text', s: s, size: 11, bold: true, color: 'sub', lh: 1.3, pad: [0, 0, 0, mb == null ? 5 : mb] }; }

// ── 갤럭시 백그라운드 유지 ──
function settingsPageSam(f) {
  var k = [settingsTitleN('갤럭시 백그라운드 유지', 4)];
  var d = settingsBoldN([['갤럭시는 며칠 안 쓴 앱을 자동 절전시켜 화면이 꺼진 동안의 하차 알림이 멈출 수 있어요. 길동무를 ', 0], ['자동으로 절전하지 않는 앱', 1], ['에 넣어 두면 안전해요.', 0]]);
  k.push(settingsDescN(d.s, 12, d.hl));
  if (f.w) k.push(settingsWarnN([['이 앱의 배터리 사용이 ', 0], ['제한됨', 1], ['으로 되어 있어요. 앱 정보 > 배터리에서 ', 0], ['제한 없음', 1], ['으로 바꿔 주세요.', 0]]));
  k.push(settingsBtnN('자동 절전 제외 설정 열기', 'sam.open', { gold: true, mb: 10 }));
  var st;
  if (f.sok === true) {
    var parts = [['현재 상태 · 배터리 최적화 제외: ', 0], [f.ig ? '예' : '아니요', 1], [' · 앱 배터리 제한: ', 0], [f.w ? '제한됨' : '제한 없음/최적화', 1], [' · 기기가 보는 앱 등급: ', 0], [SETTINGS_BK[f.bk == null ? 0 : f.bk], 1]];
    st = settingsBoldN(parts);
    k.push({ t: 'box', s: st.s, hl: st.hl, size: 11.5, lh: 1.6, color: 'text', fill: 'bg', line: 'border', r: 8, ip: [10, 8, 10, 8] });
  } else k.push(settingsStatN(f.sok === false || f.er ? '현재 상태: 읽지 못했어요' : '현재 상태: 확인 중…'));
  if (f.sok === true && f.ig) k.push(settingsTipN([['앱 배터리가 ', 0], ['제한 없음', 1], ['이면 삼성 목록 선택 창에 길동무가 ', 0], ['나오지 않아요', 1], ['(이미 가장 높은 설정이에요). 목록에도 넣고 싶으면 앱 정보 > 배터리를 잠시 ', 0], ['최적화', 1], ['로 바꿔 추가한 뒤 다시 ', 0], ['제한 없음', 1], ['으로 돌려 주세요.', 0]]));
  var n = settingsBoldN([['목록 오른쪽 위 + 를 누르고 길동무를 체크(안 보이면 아래 검색창에 입력)한 뒤 추가하세요. 추가됐는지는 기기에서 확인해 주세요. 이동 중 최근 앱 화면에서 ', 0], ['모두 닫기', 1], ['를 누르면 안내가 멈춰요.', 0]]);
  k.push(settingsSmallN(n.s, 10, 0, n.hl));
  return [settingsPanelN(k, 8)];
}
// ── 다른 앱 위에 표시 ──
function settingsOvlStat(f) {                                       // 예전 _ovlSyncToggle 의 상태 문구와 같다
  if (!f.nat) return '이 앱 버전에서는 지원하지 않아요.';
  if (f.sup === false) return '이 기기(안드로이드 8 미만)에서는 지원하지 않아요.';
  if (f.gr === true) return f.on ? '사용 중 · 다른 앱을 쓰는 동안 위쪽에 표시돼요.' : '권한은 허용됨 · 지금은 꺼져 있어요.';
  return f.on ? '권한이 필요해요 · 설정에서 \'다른 앱 위에 표시\'를 허용해 주세요.' : '꺼져 있어요.';
}
function settingsPageOvl(f) {
  var k = [{ t: 'toggle', key: 'ovl', title: '다른 앱 위에 표시', on: f.on, big: true, size: 15, vp: 0, onc: 'gold', pad: [0, 0, 0, 6] },
    settingsDescN('다른 앱을 쓰는 동안 현재역 · 남은시간을 화면 위쪽에 작은 막대로 띄워요. 막대를 누르면 앱으로 돌아오고, 끌어서 위치를 옮길 수 있어요. 안내 정보만 보여주고 광고는 넣지 않아요. 처음 켜면 설정에서 \'다른 앱 위에 표시\' 권한을 허용해 주세요.', 8),
    { t: 'text', s: settingsOvlStat(f), size: 11.5, color: 'sub', lh: 1.6, pad: [0, 0, 0, 10] },
    f.nv ? null : settingsBtnN('오버레이 진단 기록 보기', 'ovl.diag', { size: 12, h: 38, tc: 'sub', mb: 6 }),
    settingsBtnN(f.pfl ? '새 위치 판단기 보정: 켜짐 (누르면 끔)' : '새 위치 판단기 보정: 꺼짐 (누르면 켬 · 실험)', 'pf.live', { size: 12, h: 38, on: f.pfl, mb: 6 }),
    f.nv ? null : settingsBtnN(f.pfr ? '정답 기록 버튼: 켜짐 (누르면 끔)' : '정답 기록 버튼: 꺼짐 (테스트 탑승용)', 'pf.rec', { size: 12, h: 38, on: f.pfr })].filter(function (x) { return !!x; });   // nv(네이티브 앱)에는 웹 진단 도구가 없다
  return [settingsPanelN(k, 8)];
}
// ── 개발자 도구(오버레이 테스트) ──
var SETTINGS_DEV_PH = { plain: '평상시', reco: '추천', alert2: '2정거장 전', alert1: '1정거장 전(내릴 준비)', quit: '앱 자동종료 예약(15초 뒤)' };
function settingsPageDev(f) {
  var b = f.nv
    ? settingsBoldN([['가짜 여정(임학→아라)을 떠 있는 안내 막대에 보내 평상시·2정거장 전(주황)·1정거장 전(빨강)의 색과 글이 바뀌는지 실기기로 확인해요. \'다른 앱 위에 표시\'를 켜 두고, 버튼을 누른 뒤 ', 0], ['홈 화면으로 나가세요', 1], ['. 안내 막대는 위아래로 끌어 옮길 수 있고, 누르면 앱으로 돌아와요.', 0]])
    : settingsBoldN([['가짜 여정(임학→아라)을 오버레이에 보내 접힘·펼침·무지개·버튼을 실기기로 확인해요. \'다른 앱 위에 표시\'를 켜 두고, 버튼을 누른 뒤 ', 0], ['홈 화면으로 나가세요', 1], ['. 알약으로 접어 두려면 오버레이를 위로 쓸어 올리세요(접힌 상태는 기억돼요).', 0]]);
  var stat = f.ph ? ('진행 중 · 지금 단계: ' + SETTINGS_DEV_PH[f.ph] + ' · ' + f.left + '초 남음') : (f.stopped ? '중지했어요.' : '');
  var k = [settingsTitleN('개발자 도구', 4), settingsDescN('오버레이 테스트 · 출시 전 삭제', 4), settingsDescN(b.s, 12, b.hl),
    settingsBtnN('▶ 전체 시나리오 (75초)', 'dev.start.all', { gold: true, mb: 8 }),
    settingsSmallN(f.nv ? '0~15초 평상시(회색 막대) → 15~30초 추천(하차 추천 알림이 실제로 와요) → 30~45초 2정거장 전(주황 막대+안내 문구) → 45~60초 1정거장 전(빨간 막대+\'내릴 준비를 해주세요\') → 60~75초 마무리 후 막대가 사라져요' : '0~15초 평상시(이때 알약으로 접기) → 15~30초 추천(접혀 있어도 펼쳐짐) → 30~45초 2정거장 전(알약 둘레 무지개, 펼치지 않음) → 45~60초 1정거장 전(펼침+빠른 무지개+진동+캐릭터+\'내릴 준비를 해주세요\'+응원 문구+[앱 종료]) → 마무리', 0, 10),
    settingsRowN([settingsBtnN('평상시', 'dev.start.plain', { size: 12 }), settingsBtnN('추천', 'dev.start.reco', { size: 12 }), settingsBtnN('2정거장 전', 'dev.start.alert2', { size: 12 }), settingsBtnN('1정거장 전', 'dev.start.alert1', { size: 12 })]),
    settingsBtnN('앱 자동종료 (15초 뒤 진짜 종료)', 'dev.start.quit', { mb: 8 }),
    settingsBtnN('■ 테스트 중지', 'dev.stop')];
  if (stat) k.push(settingsSmallN(stat, 8, 0));
  if (f.perf) {                                                            // 앱이 모은 반응 속도 기록(PerfLog) — 폰에서 어디가 느린지 숫자로 읽는다
    k.push(settingsLabelN('반응 속도 기록', 5));
    k.push(settingsStatN(settingsPerfLines(f.perf).join('\n')));
    k.push(settingsBtnN('기록 지우기', 'perf.reset', { size: 12, h: 38, mb: 0 }));
  }
  k.push(settingsSmallN(f.nv ? '※ 자동종료는 진짜 앱 종료예요(이때 시계 위젯 동물이 계속 움직이는지 확인). 추천 단계는 테스트용 가짜 도착지(강남)로 실제 알림을 한 번 보내요.' : '※ [앱 종료]·자동종료는 진짜 앱 종료예요(이때 시계 위젯 동물이 계속 움직이는지 확인). 추천의 [맛집 보기]는 앱을 앞으로 가져와 가게 화면을, [확인]은 추천만 닫아요(테스트 가짜 추천이라 가게는 실제로 없어요).', 6, 0));
  return [settingsPanelN(k, 8)];
}
// ── 하차 5분 전 추천 시험 ──
function settingsArrSlot(st) {                                      // 예전 _arrStatusShow 의 시간대 이름
  if (st.slot === 'morning') return '커피 (07:01~10:00)';
  if (st.slot === 'lunch') return '점심 (10:01~16:59)';
  if (st.slot === 'night') return st.dinner ? '저녁 식사 (17:00~18:59)' : '야식 (19:00~21:00)';
  if (st.slot === 'shop') return '쇼핑 (21:01~)';
  return '추천 없는 시간대 (00:00~07:00)';
}
function settingsArrLines(st, nv) {                                     // 예전 _arrStatusShow 와 같은 줄들
  var L = [];
  if (st.err) { L.push('상태 확인 오류: ' + st.err); return L; }
  L.push(nv ? '탑승 안내: ' + (st.timer ? '동작 중 (5초마다 확인)' : '꺼져 있음') : '감시 타이머: ' + (st.timer ? '동작 중 (20초마다)' : '없음'));
  L.push('현재 경로: ' + (st.route ? ((st.dest || '-') + ' 도착 예정') : '없음 (탑승 상태 아님)'));
  if (st.rem != null) L.push('남은 시간: ' + Math.floor(st.rem / 60) + '분 ' + (st.rem % 60) + '초' + (st.rem > st.pre * 60 ? '  (' + st.pre + '분 되면 발사)' : '  (발사 구간)'));
  else L.push('남은 시간: 아직 측정 전');
  L.push('지금 시간대: ' + settingsArrSlot(st));
  L.push('마지막 발송: ' + (st.alertAt != null ? settingsClock(st.alertAt, st.tzo) + '  (30분간 재발송 안 함)' : '없음'));
  L.push('알림 정책: ' + (st.policy ? '허용됨' : '차단됨'));
  L.push('마지막 감시: ' + (st.tickAt != null ? settingsClock(st.tickAt, st.tzo) : '없음'));
  L.push('발사 경과: ' + (st.dg.stage || '없음') + (st.dg.at != null ? '  (' + settingsClock(st.dg.at, st.tzo) + ')' : ''));
  if (st.dg.err) L.push('문구 생성 오류: ' + st.dg.err);
  return L;
}
function settingsPageArr(f) {
  var k = [settingsTitleN(f.nv ? '하차 7분 전 추천' : '하차 5분 전 추천', 4),
    settingsDescN(f.nv ? '도착 7분 전에 시간대별로 보내는 추천이에요. 버튼을 누르면 그 시간대의 실제 알림과 같은 내용이 바로 알림으로 와요(도착지는 강남역으로 가정, 알림 권한이 필요해요).' : '도착 5분 전에 시간대별로 보내는 추천이에요. 실제 알림과 같은 내용으로 바로 확인해 볼 수 있어요. 버튼을 누르면 오버레이 아래에도 90초간 뜹니다(오버레이를 켜 둔 상태 — 접혀 있어도 저절로 펼쳐져요).', 12),
    settingsRowN([settingsBtnN('커피', 'arr.t.morning', { size: 12 }), settingsBtnN('점심', 'arr.t.lunch', { size: 12 }), settingsBtnN('야식', 'arr.t.night', { size: 12 }), settingsBtnN('쇼핑', 'arr.t.shop', { size: 12 })]),
    f.nv ? null : settingsBtnN('추천 캐릭터 미리보기', 'arr.demo', { mb: 6 }),
    f.nv ? null : settingsSmallN('캐릭터 하나가 오른쪽에서 추천 줄(실제 가게·쿠팡 상품 이름)을 끌고 들어오는 모습을 14초간 보여 줘요(앱 위에 바로 떠요). 누를 때마다 다른 캐릭터와 다른 종류(식당·카페·쿠팡)가 나오고, 화면을 누르면 닫혀요. \'다른 앱 위에 표시\' 권한이 필요해요.', 0, 10),
    settingsBtnN('상태 확인', 'arr.stat', { gold: true, mb: 10 }),
    settingsStatN(f.st ? settingsArrLines(f.st, f.nv).join('\n') : '\'상태 확인\'을 누르면 감시 상태와 남은 시간이 표시됩니다.')].filter(Boolean);
  return [settingsPanelN(k, 8)];
}
// ── 캐릭터 시계 위젯 ──
function settingsPageGw(f) {
  var roamTxt = f.roam + '분' + (f.roam === 6 ? ' (추천)' : '');
  var note = f.roam > 6 ? '6분 추천이에요. 그보다 길게 두면 배터리 소모량이 조금 늘 수 있어요.' : '6분 추천이에요. 그보다 길면 배터리 소모량이 조금 늘 수 있어요.';
  var on = f.mOn || f.eOn;
  var gwNote = on ? ((f.mOn ? '출근 ' + f.morn : '') + (f.mOn && f.eOn ? ' · ' : '') + (f.eOn ? '퇴근 ' + f.eve : '') + ' 에 위젯이 응원해요') : '출·퇴근 장소를 설정하면 그 쪽 버튼이 나와요.';
  var k = [settingsTitleN('캐릭터 시계 위젯', 4),
    settingsDescN('평소엔 캐릭터들이 각자 잠자리(고양이는 캣타워 · 올챙이는 물웅덩이 · 독수리는 나뭇가지에 매달려 · 강아지는 방석 · 두더지는 흙집)에서 쌔근쌔근 자고 있다가, 화면을 켜면 일어나 정해 둔 시간 동안 시계 주변을 돌아다니며 시계에 매달리고 응가도 해요. 위젯을 누르면 앱이 열리며 커뮤니티 탭으로 가요. 배경은 투명이고, 시계가 칸을 꽉 채워요. 위에서 정한 출·퇴근 시각이 되면 캐릭터가 모여 응원하고, 시계가 작아지면서 [출근하기]·[퇴근하기] 버튼이 나와요. 버튼은 3분 동안만 떠 있고, 누르면 앱이 열리며 바로 길찾기를 해요. (블랙=검정 글자, 화이트=흰 글자)', 12),
    settingsRowN([settingsBtnN('가로 블랙', 'gw.add.hb'), settingsBtnN('가로 화이트', 'gw.add.hw')]),
    settingsRowN([settingsBtnN('세로 블랙', 'gw.add.vb'), settingsBtnN('세로 화이트', 'gw.add.vw')], 6)
  ];
  k.push({ t: 'text', s: '돌아다니는 시간', size: 13, bold: true, color: 'text', lh: 1.3, pad: [0, 14, 0, 6] });
  k.push(settingsRowN([settingsBtnN('− 1분', 'gw.roam.dn', { size: 13, h: 40 }), { t: 'box', s: roamTxt, size: 14, bold: false, lh: 1.3, color: 'gold', fill: 'bg', line: 'border', r: 10, ip: [8, 9, 8, 9] }, settingsBtnN('+ 1분', 'gw.roam.up', { size: 13, h: 40 })], 4));
  k.push(settingsSmallN('2분 · 6분 추천 · 10분 사이에서 골라요', 0, 4));
  k.push(settingsSmallN(note + '\n자고 있는 동물들은 시계 위젯을 눌러 앱에 들어갔다 나오면 깨어나요.', 0, 8));
  k.push(settingsSmallN(gwNote, 4, 8));
  k.push({ t: 'text', s: '남은 시간 표시', size: 13, bold: true, color: 'text', lh: 1.3, pad: [0, 6, 0, 6] });
  k.push(settingsRowN([settingsBtnN('켜기', 'gw.left.on', { size: 13, h: 40, on: !!f.wleft }), settingsBtnN('끄기', 'gw.left.off', { size: 13, h: 40, on: !f.wleft })]));
  k.push(settingsSmallN('켜면 위젯의 현재 시간 아래에 \'퇴근까지 00시간00분\' · 출근이 더 가까우면 \'출근까지 00시간00분\' 이 나와요(위의 출근·퇴근 시각과 요일 기준, 1분마다 바뀌어요).', 0, 8));
  k.push(settingsSmallN('앱이 백그라운드에서 꺼지면 캐릭터가 화면을 켜도 자고 있을 수 있어요(3분 안에 다시 깨워요). 덜 꺼지게 하려면 아래를 눌러 보세요.', 0, 2));
  k.push(settingsNavN('배터리 최적화 제외', '', settingsCall('bat.req'), true));
  k.push(settingsNavN('갤럭시 절전 설정 열기', '', settingsCall('sam.open'), true));
  return [settingsPanelN(k, 8)];
}

// ── 출퇴근 브리핑 ──
// s486: 남은 시간 알림 카드(설정 첫 화면, 출퇴근 브리핑 카드 아래). 스위치 하나로 위젯 시계 아래 글을 켜고 끄며, 아래에 내가 만든 알림이 줄로 나온다(누르면 수정 팝업) · [+ 추가] 는 새 알림 팝업.
function settingsWlPanel(f) {
  var d = settingsBoldN([['위젯 시계 아래에 ', 0], ['다음 시각까지 남은 시간', 1], ['을 보여줘요. 출근·퇴근은 위 브리핑 시각을 따르고, 아래에서 나만의 알림을 더할 수 있어요.', 0]]);
  var k = [{ t: 'toggle', key: 'wleft', title: '남은 시간 알림', on: f.wleft, big: true, size: 15, vp: 0, onc: '#30d158', pad: [0, 0, 0, 4] }, settingsDescN(d.s, 10, d.hl)];
  f.wl.forEach(function (it, i) { k.push(settingsNavN(it.n, settingsFmtTime(it.t) + ' · ' + settingsWlDaysTxt(it.d), settingsCall('wl.edit.' + i), true)); });
  if (f.wl.length < SETTINGS_WL_MAX) k.push(settingsBtnN('+ 추가', 'wl.add', { size: 13, h: 42, mb: 0 }));
  else k.push(settingsSmallN('남은 시간 알림은 ' + SETTINGS_WL_MAX + '개까지 만들 수 있어요.', 4, 0));
  if (!f.wl.length) k.push(settingsSmallN('예: 점심 12:00 · 휴식 15:30 처럼 시작 시각만 정하면 지금부터 남은 시간이 나와요. 시각이 지나면 다음 알림으로 넘어가고, 정한 요일마다 되풀이돼요.', 8, 0));
  return settingsPanelN(k);
}
// s486: 남은 시간 알림 추가·수정 팝업(가운데 창) — 이름(최대 6글자) · 요일 · 시작 시각. 고른 값은 앱이 임시로 쥐고(wd) 눌릴 때마다 다시 받아 그린다.
function settingsPageWl(f) {
  var w = f.wd || { i: -1, n: '', ap: 'am', h: 9, m: 0, d: [] }, edit = w.i >= 0;
  var g = function (n, grp) { if (f.pop) n.grp = grp; return n; };
  var k = [settingsTitleN(edit ? '남은 시간 알림 수정' : '남은 시간 알림 추가', 4),
    settingsDescN('시작 시각까지 남은 시간이 위젯 시계 아래에 나와요. 그 시각이 지나면 다음 알림으로 넘어가고, 정한 요일마다 되풀이돼요.', 12),
    settingsLabelN('이름 (최대 ' + SETTINGS_WL_NAME + '글자)', 6),
    { t: 'field', key: 'wln', hint: '예: 점심', value: w.n, maxlen: SETTINGS_WL_NAME, h: 42, size: 14, r: 9, pad: [0, 0, 0, 12] },
    settingsLabelN('요일', 6)];
  k.push({ t: 'row', gap: 5, pad: [0, 0, 0, 6], kids: SETTINGS_DAY_NM.map(function (nm, di) {
    var sel = w.d.indexOf(di) >= 0, n = settingsBtnN(nm, 'wl.day.' + di, { size: 13, h: 38, on: sel });
    if (!sel && di === 0) n.tc = '#e5484d'; else if (!sel && di === 6) n.tc = '#2f6fed';
    return n;
  }) });
  var key = w.d.join(','), presets = [['weekday', '평일', '1,2,3,4,5'], ['weekend', '주말', '0,6'], ['all', '매일', '0,1,2,3,4,5,6']];
  k.push({ t: 'row', gap: 6, pad: [0, 0, 0, 6], kids: presets.map(function (q) { return settingsBtnN(q[1], 'wl.preset.' + q[0], { size: 13, h: 38, on: key === q[2] }); }) });
  k.push(settingsSmallN(w.d.length ? ('선택한 ' + w.d.length + '일에만 나와요.') : '요일을 하나도 고르지 않으면 매일 나와요.', 0, 12));
  var now = (w.ap === 'pm' ? '오후' : '오전') + ' ' + w.h + ':' + ('0' + w.m).slice(-2);
  k.push(settingsLabelN('시작 시각', 4));
  k.push({ t: 'text', s: now, size: 26, bold: true, color: 'gold', lh: 1.25, pad: [0, 0, 0, 10] });
  k.push(settingsRowN([g(settingsBtnN('오전', 'wl.ap.am', { size: 13, on: w.ap === 'am' }), 'ap'), g(settingsBtnN('오후', 'wl.ap.pm', { size: 13, on: w.ap === 'pm' }), 'ap')], 10));
  k.push(settingsLabelN('시', 6));
  [[1, 6], [7, 12]].forEach(function (r, i) {
    var ks = []; for (var h = r[0]; h <= r[1]; h++) ks.push(g(settingsBtnN(String(h), 'wl.h.' + h, { size: 14, h: 40, on: w.h === h }), 'h'));
    k.push({ t: 'row', gap: 7, pad: [0, 0, 0, i ? 10 : 7], kids: ks });
  });
  k.push(settingsLabelN('분', 6));
  [[0, 25], [30, 55]].forEach(function (r, i) {
    var ks = []; for (var m = r[0]; m <= r[1]; m += 5) ks.push(g(settingsBtnN(('0' + m).slice(-2), 'wl.m.' + m, { size: 14, h: 40, on: w.m === m }), 'm'));
    k.push({ t: 'row', gap: 7, pad: [0, 0, 0, i ? 8 : 7], kids: ks });
  });
  k.push(settingsRowN([settingsBtnN('− 1분', 'wl.m.dn', { size: 13, h: 40 }), { t: 'box', s: ('0' + w.m).slice(-2) + '분', size: 14, bold: false, lh: 1.3, color: 'gold', fill: 'bg', line: 'border', r: 10, ip: [8, 9, 8, 9] }, settingsBtnN('+ 1분', 'wl.m.up', { size: 13, h: 40 })], 14));
  if (edit) k.push(settingsBtnN('삭제', 'wl.del', { size: 13, h: 42, tc: '#ff453a', mb: 8 }));
  k.push(settingsRowN([settingsBtnN('취소', 'wl.cancel', { size: 14, h: 46, tc: 'sub' }), settingsBtnN(edit ? '저장' : '추가', 'wl.save', { size: 14, h: 46, gold: true })], 0));
  return [settingsPanelN(k, f.pop ? 24 : 8)];
}
// ── s491 출퇴근 장소 고르기 팝업(YJ: "출발지 누르면 팝업이 켜지면서 지도와 출발지 쓰는 곳 · 쓰면 지도가 그 위치로 가서 표시 · 지도로 찍어서도") ──
//   앱 사실 pf.cpk = { k: from|to|eFrom|eTo, q: 친 글자, sel: { nm, s: u|b|p|m, la?, lo? }|null, gps: {la,lo}|null, bus: [{n,a,la,lo}], pl: [{n,a,la,lo}] }
//   행동: cpk.u(지하철 후보 — id 역 이름 · t "위도|경도|") · cpk.b.<i> · cpk.p.<i> · cpk.map(지도 누름 — 앱이 t 에 "위도|경도|") · cpk.go(엔터) · cpk.clear · cpk.cancel · cpk.save
var SETTINGS_CPK_KIND = { u: '지하철역', b: '버스정류장', p: '장소', m: '지도에서 고른 위치' };
var SETTINGS_CPK_DEF = [37.4563, 126.7052];                         // 위치를 하나도 모를 때(인천시청)
function settingsCpkGeo(o) {
  var la = Number(o && o.la), lo = Number(o && o.lo);
  return (isFinite(la) && isFinite(lo) && Math.abs(la) <= 85 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0)) ? [la, lo] : null;
}
function settingsCpkCands(a) {
  return (Array.isArray(a) ? a : []).slice(0, 5).map(function (c) { var g = settingsCpkGeo(c); return g ? { n: settingsStr(c && c.n, 60).trim(), a: settingsStr(c && c.a, 80).trim(), la: g[0], lo: g[1] } : null; })
    .filter(function (c) { return c && c.n; });
}
function settingsCpkFacts(x) {
  if (!x || typeof x !== 'object') return null;
  var sel = (x.sel && typeof x.sel === 'object') ? x.sel : null, sg = sel ? settingsCpkGeo(sel) : null;
  return {
    k: SETTINGS_PICK[x.k] ? x.k : 'from', q: settingsStr(x.q, 60),
    sel: sel && settingsStr(sel.nm, 60).trim() ? { nm: settingsStr(sel.nm, 60).trim(), s: SETTINGS_CPK_KIND[sel.s] ? sel.s : 'u', la: sg ? sg[0] : null, lo: sg ? sg[1] : null } : null,
    gps: settingsCpkGeo(x.gps), bus: settingsCpkCands(x.bus), pl: settingsCpkCands(x.pl)
  };
}
function settingsCpkStn(nm) {                                       // 역 이름 → 좌표(같은 이름 첫 줄)
  var S = settingsStns(), q = String(nm || '').replace(/\s+/g, '').replace(/역$/, '');
  if (!q || !Array.isArray(S)) return null;
  for (var i = 0; i < S.length; i++) if (S[i] && String(S[i][0]).replace(/\s+/g, '') === q && typeof S[i][2] === 'number') return [S[i][2], S[i][3]];
  return null;
}
function settingsPageCpk(f) {
  var c = f.cpk || { k: 'from', q: '', sel: null, gps: null, bus: [], pl: [] }, P = SETTINGS_PICK[c.k], q = c.q.trim(), sel = c.sel;
  if (SETTINGS_VIA[c.k]) return settingsPageCpkVia(f, c, P, q, sel);
  var k = [settingsTitleN(P[0], 4),
    { t: 'inbar', key: 'cpkq', hint: P[1].replace(/^지하철·버스/, '역 · 정류장 · 장소'), value: c.q, maxlen: 60, h: 44, size: 14, r: 9, fill: 'bg', line: 'border2', nobtn: true, btn: '찾기', onc: 'gold', watch: true, pad: [0, 0, 0, 6], act: settingsCall('cpk.go'), eact: settingsCall('cpk.go') }];
  var rows = [];
  if (q && !(sel && sel.nm === q)) {                                // 고르기 전(또는 다른 글자를 쳤을 때)만 후보 줄
    var st = settingsStnFind(q), nU = 0;
    st.u.forEach(function (u) {
      if (nU >= 4) return; nU++;
      var t = (typeof u.la === 'number' && typeof u.lo === 'number') ? (u.la.toFixed(6) + '|' + u.lo.toFixed(6) + '|') : '';
      rows.push({ t: 'sug', badge: '지하철', bc: '#0a84ff', name: u.n, sub: u.l.replace(/^지하철 · /, ''), act: { a: 'call', v: 'cpk.u', id: u.n, t: t } });
    });
    c.bus.slice(0, 3).forEach(function (b, i) { rows.push({ t: 'sug', badge: '버스', bc: '#00b341', name: b.n, sub: b.a, act: settingsCall('cpk.b.' + i) }); });
    c.pl.slice(0, 4).forEach(function (p, i) { rows.push({ t: 'sug', badge: '장소', bc: '#8e8e93', name: p.n, sub: p.a, act: settingsCall('cpk.p.' + i) }); });
  }
  if (rows.length) { rows[rows.length - 1].last = true; rows.forEach(function (r) { k.push(r); }); k.push({ t: 'spacer', h: 6 }); }
  else if (q && !(sel && sel.nm === q)) k.push(settingsSmallN(q.length < 2 ? '두 글자 이상 쓰면 찾아드려요.' : '찾는 중이거나 맞는 곳이 없어요. 지도를 눌러 정할 수도 있어요.', 0, 6));
  // 지도 핀: 고른 곳(좌표 · 역 이름) → 친 글자가 역 이름이면 그 역 → 내 위치 → 인천시청
  var g = sel ? (settingsCpkGeo(sel) || (sel.s === 'u' ? settingsCpkStn(sel.nm) : null)) : null, pin;
  if (!g && q) g = settingsCpkStn(q);
  if (g) pin = { la: g[0], lo: g[1], k: 's', n: '', l: sel ? sel.nm : q };
  else if (c.gps) pin = { la: c.gps[0], lo: c.gps[1], k: 'm', n: '', l: '현재 위치' };
  else pin = { la: SETTINGS_CPK_DEF[0], lo: SETTINGS_CPK_DEF[1], k: 's', n: '', l: '' };
  k.push(settingsSmallN('지도를 끌거나 두 손가락으로 키워서 원하는 자리를 누르면 그 자리로 정해져요.', 2, 6));
  k.push({ t: 'tmap', h: 230, r: 12, act: settingsCall('cpk.map'), pad: [0, 0, 0, 0], pts: [pin], foc: 0, fz: 17, pk: 1 });          // s492 pk: 끌기 · 확대 · ± 단추 · 누르면 그 자리(새 앱) — 옛 앱은 모르는 칸이라 예전처럼 누르기만
  var line = sel ? (sel.nm + ' · ' + SETTINGS_CPK_KIND[sel.s]) : (c.k === 'from' ? '아직 고르지 않았어요 · 비워 두면 현재 위치 기준이에요' : (c.k === 'to' ? '아직 고르지 않았어요' : '아직 고르지 않았어요 · 비워 두면 출근의 반대편을 써요'));
  k.push({ t: 'text', s: line, size: 12.5, bold: !!sel, color: sel ? 'text' : 'sub', lh: 1.45, pad: [0, 8, 0, 12] });
  k.push(settingsRowN([settingsBtnN('비우기', 'cpk.clear', { size: 13, h: 44, tc: 'sub' }), settingsBtnN('취소', 'cpk.cancel', { size: 13, h: 44, tc: 'sub' }), settingsBtnN('저장', 'cpk.save', { size: 14, h: 44, gold: true })], 0));
  return [settingsPanelN(k, f.pop ? 20 : 8)];
}
// s500 환승역 고르기(지하철역만): 입력칸 · 역 후보 · 고른 역 지도(누르기 없음) · 비우기/취소/저장. 저장하는 일은 앱(CpkCore) — 역은 이름만.
function settingsPageCpkVia(f, c, P, q, sel) {
  var k = [settingsTitleN(P[0], 4),
    { t: 'inbar', key: 'cpkq', hint: P[1], value: c.q, maxlen: 60, h: 44, size: 14, r: 9, fill: 'bg', line: 'border2', nobtn: true, btn: '찾기', onc: 'gold', watch: true, pad: [0, 0, 0, 6], act: settingsCall('cpk.go'), eact: settingsCall('cpk.go') }];
  var rows = [];
  if (q && !(sel && sel.nm === q)) {
    var st = settingsStnFind(q), nU = 0;
    st.u.forEach(function (u) {
      if (nU >= 6) return; nU++;
      var tt = (typeof u.la === 'number' && typeof u.lo === 'number') ? (u.la.toFixed(6) + '|' + u.lo.toFixed(6) + '|') : '';
      rows.push({ t: 'sug', badge: '지하철', bc: '#0a84ff', name: u.n, sub: u.l.replace(/^지하철 · /, ''), act: { a: 'call', v: 'cpk.u', id: u.n, t: tt } });
    });
  }
  if (rows.length) { rows[rows.length - 1].last = true; rows.forEach(function (r) { k.push(r); }); k.push({ t: 'spacer', h: 6 }); }
  else if (q && !(sel && sel.nm === q)) k.push(settingsSmallN('맞는 지하철역이 없어요. 역 이름으로 찾아 주세요.', 0, 6));
  var g = sel ? (settingsCpkGeo(sel) || settingsCpkStn(sel.nm)) : (q ? settingsCpkStn(q) : null);
  if (g) k.push({ t: 'tmap', h: 180, r: 12, act: settingsCall('cpk.noop'), pad: [0, 0, 0, 0], pts: [{ la: g[0], lo: g[1], k: 's', n: '', l: sel ? sel.nm : q }], foc: 0, fz: 15 });
  var line = sel ? (sel.nm.replace(/역$/, '') + '역에서 갈아타요') : (c.k === 'eVia' ? '아직 고르지 않았어요 · 비워 두면 출근 환승역을 거꾸로 써요' : '아직 고르지 않았어요 · 비워 두면 앱이 가장 빠른 곳을 골라요');
  k.push({ t: 'text', s: line, size: 12.5, bold: !!sel, color: sel ? 'text' : 'sub', lh: 1.45, pad: [0, 8, 0, 6] });
  k.push(settingsSmallN('이 역을 거치는 경로로 [출근하기] · 브리핑 소요 시간을 찾아요. 그 역을 거쳐 갈 수 없으면 평소 경로를 보여 드려요.', 0, 12));
  k.push(settingsRowN([settingsBtnN('비우기', 'cpk.clear', { size: 13, h: 44, tc: 'sub' }), settingsBtnN('취소', 'cpk.cancel', { size: 13, h: 44, tc: 'sub' }), settingsBtnN('저장', 'cpk.save', { size: 14, h: 44, gold: true })], 0));
  return [settingsPanelN(k, f.pop ? 20 : 8)];
}
function settingsEveHint(f) {                                       // 예전 _cmRenderEveHint
  var ef = f.eFrom.trim(), et = f.eTo.trim();
  if (!ef && !et) {
    var a = f.to.trim(), b = f.from.trim();
    return (a && b) ? ('비워 두면 출근의 반대 \u2014 ' + a + ' \u2192 ' + b + ' 로 보내요.') : '비워 두면 출근의 반대 방향으로 보내요.';
  }
  return '퇴근은 따로 설정한 곳으로 보내요.' + (ef && et ? '' : ' (한쪽만 채우면 나머지는 출근의 반대편을 써요)');
}
// 웹 입력칸 두 개(왼쪽 출발 · 오른쪽 도착): 위에 작은 이름, 아래에 입력 상자 모양 단추. 값이 없으면 웹과 같은 흐린 안내 글(placeholder). 누르면 장소 고르기.
function settingsFieldPair(k, a, b, f, mt) {
  k.push({ t: 'row', gap: 10, pad: [0, mt, 0, 5], kids: [settingsLabelN(SETTINGS_PICK[a][0], 0), settingsLabelN(SETTINGS_PICK[b][0], 0)] });
  k.push({ t: 'row', gap: 10, pad: [0, 0, 0, 8], kids: [a, b].map(function (x) {
    var v = (f[x] || '').trim();
    return { t: 'button', s: v || SETTINGS_PICK[x][1], size: 14, h: 42, r: 9, bold: false, al: 'left', fill: 'bg', line: 'border2', tc: v ? 'text' : 'sub', act: settingsCall('cm.pick.' + x) };
  }) });
}
// 요일 · 시각 · 미리보기 줄(옛 하위 화면과 설정 화면 안 패널이 같이 쓴다)
function settingsCmRest(k, f) {
  k.push(settingsLabelN('보낼 요일', 6));
  var dayKids = SETTINGS_DAY_NM.map(function (nm, di) {
    var sel = f.days.indexOf(di) >= 0;
    var o = { size: 13, h: 38, on: sel };
    var n = settingsBtnN(nm, 'cm.day.' + di, o);
    if (!sel && di === 0) n.tc = '#e5484d'; else if (!sel && di === 6) n.tc = '#2f6fed';
    return n;
  });
  k.push({ t: 'row', gap: 5, pad: [0, 0, 0, 6], kids: dayKids });
  var key = f.days.slice().sort().join(',');
  var presets = [['weekday', '평일', '1,2,3,4,5'], ['weekend', '주말', '0,6'], ['all', '매일', '0,1,2,3,4,5,6']];
  k.push({ t: 'row', gap: 6, pad: [0, 0, 0, 6], kids: presets.map(function (q) { return settingsBtnN(q[1], 'cm.preset.' + q[0], { size: 13, h: 38, on: key === q[2] }); }) });
  k.push(settingsSmallN(f.days.length ? ('선택한 ' + f.days.length + '일에만 보내요.') : '요일을 하나도 고르지 않아 매일 보내요.', 0, 12));
  k.push({ t: 'row', gap: 10, pad: [0, 0, 0, 5], kids: [settingsLabelN('출근 브리핑', 0), settingsLabelN('퇴근 브리핑', 0)] });
  k.push({ t: 'row', gap: 10, pad: [0, 0, 0, 12], kids: [settingsBtnN(settingsFmtTime(f.morn), 'cm.tp.morn', { size: 15, h: 44 }), settingsBtnN(settingsFmtTime(f.eve), 'cm.tp.eve', { size: 15, h: 44 })] });
  k.push(settingsBtnN('지금 미리보기', 'cm.test', { size: 13, h: 42 }));
  if (f.nv) k.push(settingsSmallN('기기 절전 설정에 따라 알림이 몇 분 늦게 올 수 있어요. 늦어지면 \'자동 절전 제외 설정\'을 확인해 주세요.', 8, 0));
}
// s278: 출퇴근 브리핑을 설정 화면 안에 펼친다(YJ: "설정창으로 빼줘 · 역 선택할 때 두 번째 화면으로 바뀌지 말고 바로 넣게").
//   장소 네 칸은 하위 화면으로 가지 않고 그 자리의 입력칸(inbar · 저장 단추/엔터) — 글자를 칠 때마다 앱이 검색어(cmf.pick)와 버스 후보(cmf.bus)를 실어 다시 물으면 엔진이 지하철 후보(역 표)와 버스 후보 줄을 그 칸 바로 아래에 끼운다.
function settingsCmInline(f, info) {
  var cf = f.cmf, d = cf.nv ? settingsBoldN([['설정한 시각에 ', 0], ['날씨 + 혼잡도 + 준비물 한마디', 1], ['를 알림으로 보내드려요.', 0]]) : settingsBoldN([['설정한 시각에 ', 0], ['날씨 + AI 역무원 요약', 1], ['을 알림으로 보내드려요.', 0]]);
  var k = [{ t: 'toggle', key: 'cm', title: '출퇴근 브리핑 알림', on: cf.on, big: true, size: 15, vp: 0, onc: '#30d158', pad: [0, 0, 0, 4] }, settingsDescN(d.s, 10, d.hl)];
  var pk = cf.pick;
  var HINT = { from: '예: 아라', to: '예: 강남', eFrom: '비우면 회사 근처', eTo: '비우면 집 근처' };          // 가로 칸은 좁아 짧은 안내 글(이름은 위 라벨)
  var inb = function (x, wide) {
    if (f.cmm) {                                                    // s491: 누르면 지도 + 입력칸 팝업(cpk) — 칸에는 저장된 이름(없으면 안내 글)
      var sv = (cf[x] || '').trim();
      return { t: 'button', s: sv || (wide ? SETTINGS_PICK[x][1] : HINT[x]), size: 14, h: 42, r: 9, bold: false, al: 'left', fill: 'bg', line: 'border2', tc: sv ? 'text' : 'sub', act: settingsCall('cpk.open.' + x) };
    }
    var active = !!(pk && pk.k === x), act = settingsCall('pk.save.' + x);
    return { t: 'inbar', key: 'cmp.' + x, hint: wide ? SETTINGS_PICK[x][1] : HINT[x], value: active ? pk.q : (cf[x] || ''), maxlen: 60, h: 42, size: 14, r: 9, fill: 'bg', line: 'border2', btn: '저장', nobtn: true, bh: 30, bsize: 11, bpx: wide ? 0 : 8, onc: 'gold', ckf: '#121214', watch: true, pad: [0, 0, 0, 8], act: act, eact: act };
  };
  var sug = function (x) {                                          // 고치는 중인 칸의 후보 줄(지하철: 엔진 역 표 · 버스: 앱이 찾아 온 이름)
    if (f.cmm || !(pk && pk.k === x)) return;
    var q = pk.q.trim(), rows = [];
    if (q) {
      var st = settingsStnFind(q), seen = {}, nb = 0;
      st.u.forEach(function (c) { rows.push({ t: 'sug', badge: '지하철', bc: '#0a84ff', name: c.n, sub: c.l.replace(/^지하철 \u00b7 /, ''), act: { a: 'call', v: 'pk.n', id: c.n } }); });
      f.cmb.forEach(function (nm, i) {
        if (nb >= SETTINGS_BUS_MAX || !nm || seen[nm]) return;
        seen[nm] = 1; nb++;
        rows.push({ t: 'sug', badge: '버스', bc: '#00b341', name: nm, sub: '', act: settingsCall('pk.b.' + i) });
      });
    }
    if (rows.length) { rows[rows.length - 1].last = true; rows.forEach(function (r) { k.push(r); }); k.push({ t: 'spacer', h: 8 }); }
    else if (q) k.push(settingsSmallN('맞는 역이나 정류장을 찾지 못했어요. 그대로 저장해도 돼요.', 0, 8));
  };
  // s500 (YJ: "출퇴근 경로설정 시 중간에 +버튼을 만들어서 어느 역에서 환승할지 사용자가 설정하는 칸"): 출발 · 도착 칸 바로 아래 '+ 환승할 역 정하기' — 누르면 지도 팝업(cpk, 지하철역만).
  //   정해 두면 '환승 · 아라역 ›'. [출근하기] · 브리핑의 경로 탐색이 그 역을 거친다(못 거치면 평소 경로).
  var viaRow = function (x) {
    if (!(f.cmm && f.cmv)) return;
    var sv = (cf[x] || '').trim();
    k.push({ t: 'button', s: sv ? ('환승 · ' + sv.replace(/역$/, '') + '역  ›') : (x === 'eVia' ? '+ 퇴근 환승역 정하기' : '+ 환승할 역 정하기'), size: 13, h: 36, r: 9, bold: !!sv, al: sv ? 'left' : 'center', fill: 'bg', line: 'border2', tc: sv ? 'text' : 'sub', pad: [0, 8, 0, 8], act: settingsCall('cpk.open.' + x) });
  };
  var pair = function (a, b, mt) {
    if (f.cmh) {                                                    // 출발지 · 도착지를 가로로(새 앱 cmh)
      k.push({ t: 'row', gap: 10, pad: [0, mt, 0, 5], kids: [settingsLabelN(SETTINGS_PICK[a][0], 0), settingsLabelN(SETTINGS_PICK[b][0], 0)] });
      k.push({ t: 'row', gap: 10, pad: [0, 0, 0, 0], kids: [inb(a, false), inb(b, false)] });
      sug(a); sug(b);
    } else {
      [a, b].forEach(function (x) { k.push(settingsLabelN(SETTINGS_PICK[x][0], 5)); k.push(inb(x, true)); sug(x); });
    }
  };
  pair('from', 'to', 0);
  viaRow('via');
  k.push(settingsSmallN(f.cmm ? '누르면 지도가 열려요. 지하철역 · 버스정류장 · 장소를 찾거나 지도를 눌러 정할 수 있어요. 비워두면 현재 위치 기준이에요.' : '지하철역과 버스정류장 모두 입력할 수 있어요. 검색 목록의 지하철/버스 표시로 구분돼요. 비워두면 현재 위치 기준이에요.', 0, 10));
  pair('eFrom', 'eTo', 0);
  viaRow('eVia');
  k.push(settingsSmallN(settingsEveHint(cf), 0, 12));
  settingsCmRest(k, cf);
  return k;
}
function settingsPageCm(f) {
  var d = f.nv ? settingsBoldN([['설정한 시각에 ', 0], ['날씨 + 혼잡도 + 준비물 한마디', 1], ['를 알림으로 보내드려요.', 0]]) : settingsBoldN([['설정한 시각에 ', 0], ['날씨 + AI 역무원 요약', 1], ['을 알림으로 보내드려요.', 0]]);
  var k = [{ t: 'toggle', key: 'cm', title: '출퇴근 브리핑 알림', on: f.on, big: true, size: 15, vp: 0, onc: '#30d158', pad: [0, 0, 0, 4] }, settingsDescN(d.s, 10, d.hl)];
  settingsFieldPair(k, 'from', 'to', f, 8);
  k.push(settingsSmallN('지하철역과 버스정류장 모두 입력할 수 있어요. 검색 목록의 지하철/버스 표시로 구분돼요. 비워두면 현재 위치 기준이에요.', 8, 10));
  settingsFieldPair(k, 'eFrom', 'eTo', f, 2);
  k.push(settingsSmallN(settingsEveHint(f), 8, 12));
  settingsCmRest(k, f);
  return [settingsPanelN(k, 8)];
}
// 시각 고르기(예전 바텀시트 _cmTimePick 과 같은 칸: 오전/오후 · 시 12칸 · 분 12칸 · 취소/확인)
function settingsPageTp(f) {
  var tp = f.tp || { t: 'morn', ap: 'am', h: 7, m: 30 };
  var now = (tp.ap === 'pm' ? '오후' : '오전') + ' ' + tp.h + ':' + ('0' + tp.m).slice(-2);
  var g = function (n, grp) { if (f.pop) n.grp = grp; return n; };      // 팝업이면 앱이 같은 묶음 안에서 눌린 칸을 바로 켜 보인다(엔진 답을 기다리지 않는다)
  var k = [{ t: 'text', s: tp.t === 'eve' ? '퇴근 브리핑 시간' : '출근 브리핑 시간', size: 14, bold: true, color: 'sub', lh: 1.3, pad: [0, 0, 0, 4] },
    { t: 'text', s: now, size: 28, bold: true, color: 'gold', lh: 1.25, pad: [0, 0, 0, 14] },
    settingsRowN([g(settingsBtnN('오전', 'tp.ap.am', { size: 13, on: tp.ap === 'am' }), 'ap'), g(settingsBtnN('오후', 'tp.ap.pm', { size: 13, on: tp.ap === 'pm' }), 'ap')], 14),
    settingsLabelN('시', 6)];
  [[1, 6], [7, 12]].forEach(function (r, i) {
    var ks = []; for (var h = r[0]; h <= r[1]; h++) ks.push(g(settingsBtnN(String(h), 'tp.h.' + h, { size: 14, h: 40, on: tp.h === h }), 'h'));
    k.push({ t: 'row', gap: 7, pad: [0, 0, 0, i ? 14 : 7], kids: ks });
  });
  k.push(settingsLabelN('분', 6));
  [[0, 25], [30, 55]].forEach(function (r, i) {
    var ks = []; for (var m = r[0]; m <= r[1]; m += 5) ks.push(g(settingsBtnN(('0' + m).slice(-2), 'tp.m.' + m, { size: 14, h: 40, on: tp.m === m }), 'm'));
    k.push({ t: 'row', gap: 7, pad: [0, 0, 0, i ? 18 : 7], kids: ks });
  });
  k.push(settingsRowN([settingsBtnN('취소', 'tp.cancel', { size: 14, h: 46, tc: 'sub' }), settingsBtnN('확인', 'tp.ok', { size: 14, h: 46, gold: true })], 0));
  return [settingsPanelN(k, f.pop ? 24 : 8)];
}
// s281: 출퇴근 브리핑 알림을 누르면 앱 안에서 뜨는 창 — 글(경로 · 날씨 · 옷차림 · 교통 · 오늘의 응원 한마디)은 엔진이 알림용으로 만든 것을 그대로 쓰고, 단추는 [확인](닫기) · [출근하기]/[퇴근하기](자동 경로탐색).
function settingsPageCmb(f) {
  var cb = f.cb || { kind: 'morn', title: '출퇴근 브리핑', body: '' };
  var lines = cb.body.split('\n').filter(function (x) { return x.length > 0; });
  var k = [settingsTitleN(cb.title || (cb.kind === 'eve' ? '퇴근길 브리핑' : '출근길 브리핑'), 12)];
  lines.forEach(function (ln, i) {
    var last = i === lines.length - 1 && lines.length > 1, bullet = ln.indexOf('· ') === 0, first = i === 0 && /도착/.test(ln);
    if (last) k.push({ t: 'text', s: ln, size: 14, bold: true, color: 'gold', lh: 1.6, pad: [0, 8, 0, 16] });
    else k.push({ t: 'text', s: bullet ? ln : ln, size: first ? 14 : 13, bold: first, color: bullet || first ? 'text' : 'sub', lh: 1.6, pad: [0, 0, 0, first ? 8 : 4] });
  });
  k.push(settingsRowN([settingsBtnN('확인', 'cmb.ok', { size: 14, h: 46 }), settingsBtnN(cb.kind === 'eve' ? '퇴근하기' : '출근하기', 'cmb.go', { size: 14, h: 46, gold: true })], 0));
  return [settingsPanelN(k, 24)];
}
// 장소 고르기(지하철역은 엔진 역 표에서, 버스정류장은 앱이 찾아 온 이름을 받아서)
function settingsPagePick(f, info) {
  var pk = f.pick || { k: 'from', q: '' }, P = SETTINGS_PICK[pk.k], q = pk.q.trim();
  var k = [{ t: 'text', s: P[0], size: 14, bold: true, color: 'text', lh: 1.3, pad: [0, 0, 0, 8] },
    { t: 'inbar', key: 'cmq', hint: P[1], value: pk.q, maxlen: 60, h: 44, size: 14, r: 9, fill: 'bg', line: 'border2', btn: '저장', bh: 32, bsize: 12, onc: 'gold', ckf: '#121214', watch: true, pad: [0, 0, 0, 6], act: settingsCall('pk.save'), eact: settingsCall('pk.save') }];
  var rows = [];
  if (q) {
    var st = settingsStnFind(q);
    info.pk = { u: st.pk, b: [] };
    st.u.forEach(function (c, i) { rows.push({ t: 'sug', badge: '지하철', bc: '#0a84ff', name: c.n, sub: c.l.replace(/^지하철 \u00b7 /, ''), act: settingsCall('pk.u.' + i) }); });
    var seen = {};
    f.bus.forEach(function (nm, i) {
      if (info.pk.b.length >= SETTINGS_BUS_MAX || !nm || seen[nm]) return;
      seen[nm] = 1; info.pk.b.push(i);
      rows.push({ t: 'sug', badge: '버스', bc: '#00b341', name: nm, sub: '', act: settingsCall('pk.b.' + i) });
    });
  }
  if (rows.length) rows[rows.length - 1].last = true;
  rows.forEach(function (r) { k.push(r); });
  if (!rows.length) k.push(settingsSmallN(q ? '맞는 역이나 정류장을 찾지 못했어요. 그대로 저장해도 돼요.' : '지하철역과 버스정류장 모두 입력할 수 있어요. 검색 목록의 지하철/버스 표시로 구분돼요. ' + P[2] + '(비워 두고 저장).', 8, 6));
  k.push(settingsBtnN('비우기', 'pk.clear', { size: 12, h: 38, tc: 'sub', mb: 8 }));
  k.push(settingsBtnN('취소', 'pk.cancel', { size: 12, h: 38, tc: 'sub' }));
  return [settingsPanelN(k, 8)];
}

// ── 약관 및 정책 · 오류 로그 (예전 웹 openPolicy / openErrLog 의 글 그대로) ──
var SETTINGS_POL_UPDATED = '2026-12-28';
var SETTINGS_POL = {
  polp: { title: "개인정보처리방침", paras: [
    { small: 0, parts: [["1. 수집하는 항목",1],["\n· 위치정보(GPS 좌표): 실시간 경로 안내·주변 정류장 검색, 출퇴근 브리핑 알림의 [출근 준비]·[퇴근 준비]를 누른 순간의 경로·소요시간 안내(누른 뒤 위치를 계속 지켜보지 않으며 백그라운드(항상 허용) 위치는 쓰지 않습니다)\n· 이용자가 입력한 닉네임·게시글·댓글·채팅 내용\n· 커뮤니티 답글 알림을 켠 경우: 기기 알림 토큰(Firebase Cloud Messaging) — 내 글에 댓글이 달리거나 길동무 친구가 답할 때 알림을 보내는 데만 쓰며, 90일 동안 갱신되지 않으면 삭제합니다.\n· 길동무 친구와 대화하기 이용 시: 입력한 말(친구의 답을 만들고, 털어놓은 고민이 어떻게 됐는지 다음 날 무렵 한 번 묻는 데만 쓰며 서버에 저장하지 않습니다. 대화 기록은 이용자 기기에만 저장)\n· 길동무 친구가 먼저 말을 걸 때(친구 대화 화면의 [먼저 말 걸기]로 끌 수 있음): 날씨에 맞는 말을 쓰기 위한 시·군 이름(예: 인천. 앱을 쓰는 동안 알아 둔 이름이며 좌표·동 이름은 보내지 않고 서버에 저장하지 않습니다), 요즘 받은 말 몇 줄, 알림을 눌렀는지 여부(누구인지 알 수 없게 시간대·말투별 합계로만 저장)\n· 노선별 실시간소통(노선 방) 이용 시: 노선명, 대화·지연·혼잡 제보 내용, 선택 입력한 역 이름, 그리고 도배·중복 제보를 막기 위한 ",0],["기기 식별 코드",1],["(IP 주소를 복원할 수 없게 일방향 암호화한 값의 앞 12자리. IP 주소 원본은 저장하지 않습니다)\n· 도착 오차 익명 기록(설정에서 끌 수 있음): 목적지 도착 시 예상 소요 분, 실제 소요 분, 환승 횟수, 노선명, 시간대(시), 평일 여부. ",0],["역 이름·좌표·기기 식별 코드는 포함하지 않으며",1],[" 개인을 식별할 수 없습니다\n· 탑승 기록 익명 통계(설정 > 안내 정확도 향상 > 익명 이용 통계에서 끌 수 있음): 탑승 안내가 끝날 때 노선명, 지나간 정류장·역 이름과 계획 시각·실제로 지나간 시각, 처음 탄 곳과 마지막에 내린 곳의 역·정류장 이름, 요일·시간대. 출발지 주소·좌표·기기 식별 코드는 포함하지 않습니다\n· 하차 추천 반응(같은 설정으로 끌 수 있음): 추천이 보인 역 이름·시간대·메뉴 종류와 [맛집 보기]·[쿠팡 보기]를 눌렀는지 여부\n· 차량 이동 도로 경로: 차량 이동(경유지) 기능을 쓸 때, 현재 위치에서 경유지까지의 도로 경로를 계산하기 위한 현재 위치·경유지 좌표와 그 결과인 도로 경로선(좌표 목록)\n· 출발지/도착지 등 이용자가 직접 설정한 값\n별도의 회원가입 절차가 없으며, 이름·연락처·주민등록번호 등은 수집하지 않습니다.",0]] },
    { small: 0, parts: [["2. 이용 목적",1],["\n대중교통 경로 안내, 실시간 도착정보 제공, 커뮤니티·길동무 친구 대화 서비스 운영, 경로 소요시간 예측 정확도 개선(익명 통계)에만 사용합니다.",0]] },
    { small: 0, parts: [["3. 보관 및 파기",1],["\n· 위치정보: 경로 안내 목적으로만 일시 사용하며 ",0],["서버에 저장하지 않습니다.",1],[" 단, 차량 이동 기능의 도로 경로선은 같은 길을 다시 계산하지 않도록 이름·기기 정보 없이 서버에 보관하며, ",0],["마지막으로 쓰인 뒤 60일이 지나면 자동 삭제",1],["됩니다.\n· 탑승 기록 익명 통계·하차 추천 반응: 여정 단위로 저장하지 않고 노선 구간·역·요일·시간대별 합계로만 더해 저장합니다. 이용자를 식별할 수 있는 값이 없어 개별 삭제 요청은 처리할 수 없으며, 설정에서 언제든 전송을 끌 수 있습니다.\n· 닉네임·설정값: 이용자 기기(단말)에 저장되며 앱 삭제 시 함께 삭제됩니다.\n· 게시글·댓글·채팅: 작성일로부터 보관하며, 최신 글 기준 일정 수량 초과 시 오래된 순으로 자동 삭제됩니다.\n· 게시글은 등록 즉시 다른 모든 이용자에게 닉네임과 함께 공개됩니다. 부적절한 글은 신고할 수 있고(3명 이상 신고 시 자동 숨김), 내 글은 앱에서 직접 삭제할 수 있습니다. 본인 확인용 비밀키는 해시값으로, 도배 방지용 IP 는 원문 없이 해시값으로만 일시 기록합니다.\n· 노선 방 대화·제보와 기기 식별 코드(글 신고 시 신고한 기기의 코드 포함): 작성·신고 후 ",0],["14일이 지나면 자동 삭제",1],["됩니다. 화면에는 최근 12시간 글만 보입니다. 그 전에 삭제를 원하시면 문의처로 요청해 주세요.\n· 도착 오차 익명 기록: ",0],["1년이 지나면 자동 삭제",1],["됩니다. 이용자를 식별할 수 있는 값이 없어 개별 삭제 요청은 처리할 수 없으며, 설정 > 안내 정확도 향상에서 언제든 전송을 끌 수 있습니다.\n· 출퇴근 경로 미리 조회: 설정해 둔 출발·도착 좌표로 경로를 미리 불러올 뿐이며, 그 좌표를 따로 저장하거나 계정과 연결하지 않습니다.",0]] },
    { small: 0, parts: [["4. 제3자 제공 및 처리위탁",1],["\n이용자의 개인정보를 제3자에게 판매·제공하지 않습니다. 다만 서비스 제공을 위해 아래 외부 API를 호출하며, 이 과정에서 좌표·검색어 등 필요한 최소한의 정보가 전달됩니다.\n· 국토교통부 TAGO(버스 정보) · 서울특별시 열린데이터광장(지하철 실시간)\n· 카카오(장소·길찾기) · 네이버(장소 검색)\n· Google Gemini(AI 대화 답글 생성) · Cloudflare(서버 인프라, Workers AI로 하차 추천 문구 생성 — 메뉴 이름·시간대만 전달)\n· OSRM 공개 길찾기 서버(OpenStreetMap 기반, 차량 이동 도로 경로 계산 — 현재 위치·경유지 좌표 전달)\n실시간 대화·노선 방에 입력한 말(닉네임·내용)과 직전 대화 몇 줄, '길동무 친구와 대화하기'에 입력한 말과 직전 대화 몇 줄은 AI 답글을 만들기 위해 Google Gemini로 전달됩니다. 털어놓은 고민의 안부를 한 번 묻기 위해 다음 날 무렵 최근 대화 몇 줄(최대 16줄)이 한 번 더 전달될 수 있습니다. 위치정보·지역 이름·기기 식별 코드는 전달하지 않습니다. 무료 이용 조건에서는 Google이 전달된 내용을 서비스 개선에 쓰고 사람이 검토할 수 있으므로 ",0],["대화에 이름·연락처·주소 등 개인정보를 입력하지 마세요.",1],["",0]] },
    { small: 0, parts: [["5. 이용자의 권리",1],["\n기기 설정에서 위치 권한을 언제든지 철회할 수 있습니다. 권한을 끄면 실시간 안내 기능은 제한되지만 나머지 기능은 그대로 이용할 수 있습니다. 작성한 글·댓글은 직접 삭제할 수 있습니다.",0]] },
    { small: 0, parts: [["6. 아동의 개인정보",1],["\n만 14세 미만 아동을 대상으로 하지 않으며, 해당 정보를 고의로 수집하지 않습니다.",0]] },
    { small: 0, parts: [["7. 문의",1],["\n개인정보 보호책임자: 원윤재(운영자) · phg0643@gmail.com",0]] },
    { small: 0, parts: [["8. 길동무 패밀리 연동",1],["\n'가족' 탭은 가족구성원 기기의 길동무 패밀리 앱과 연결했을 때만 쓰입니다. 연결하면 가족구성원의 위치 등이 길동무 패밀리 서버에서 처리되며(위 '서버에 저장하지 않습니다'는 보호자 본인의 위치 설명입니다), 수집 항목·보관·삭제·법정대리인 동의는 길동무 패밀리의 처리방침(gildongmu-kids.phg0643.workers.dev/legal/privacy)과 삭제 안내(/legal/delete)를 따릅니다.",0]] }
  ] },
  poll: { title: "위치기반서비스 이용약관", paras: [
    { small: 0, parts: [["제1조 (목적)",1],["\n본 약관은 이용자가 본 앱의 위치기반서비스를 이용함에 있어 권리·의무 및 책임사항을 규정합니다.",0]] },
    { small: 0, parts: [["제2조 (서비스 내용)",1],["\n· 현재 위치 기준 경로 탐색 및 실시간 이동 안내\n· 주변 지하철역·버스정류장 검색 및 도착정보 제공\n· 도착역 주변 장소 추천",0]] },
    { small: 0, parts: [["제3조 (위치정보의 이용 및 보유)",1],["\n위치정보는 서비스 제공 목적으로만 이용하며 ",0],["서버에 저장하거나 제3자에게 제공하지 않습니다.",1],[" 경로 안내 종료 시 해당 정보는 이용되지 않습니다. 단, 차량 이동(경유지) 기능을 쓰면 도로 경로 계산을 위해 현재 위치와 경유지 좌표를 OSRM 길찾기 서버에 보내고, 계산된 도로 경로선을 서버에 보관합니다(마지막 사용 후 60일 뒤 자동 삭제).",0]] },
    { small: 0, parts: [["제4조 (백그라운드 위치 이용)",1],["\n이용자가 경로 안내를 시작한 경우에 한해, 앱이 화면에 없을 때도 하차역 알림 등을 위해 위치를 확인할 수 있습니다. 경로 안내를 종료하면 즉시 중단됩니다.",0]] },
    { small: 0, parts: [["제5조 (동의 철회)",1],["\n기기 설정 > 앱 권한에서 언제든지 위치 권한을 철회할 수 있습니다.",0]] },
    { small: 0, parts: [["제6조 (면책)",1],["\n실시간 정보는 공공기관 및 외부 API가 제공하는 데이터에 기반하며, 통신 상태·운행 사정 등에 따라 실제와 다를 수 있습니다. 이로 인한 손해에 대해 책임을 지지 않습니다.",0]] },
    { small: 0, parts: [["제7조 (문의)",1],["\nphg0643@gmail.com",0]] }
  ] },
  polo: { title: "데이터 출처 및 고지", paras: [
    { small: 0, parts: [["제휴 및 광고 고지",1],["\n쇼핑 탭의 상품 링크는 ",0],["쿠팡 파트너스 활동",1],["의 일환으로, 이에 따른 ",0],["일정액의 수수료를 제공받습니다.",1],[" 구매자에게 추가 비용은 발생하지 않습니다.",0]] },
    { small: 0, parts: [["공공데이터 출처 표시",1],["\n본 서비스는 아래 공공데이터를 이용합니다. 해당 저작물은 ",0],["공공누리 제1유형(출처표시)",1],[" 조건에 따라 이용할 수 있습니다.",0]] },
    { small: 0, parts: [["· ",0],["국토교통부",1],[" — 「국가대중교통정보센터(TAGO) 버스정류소정보·버스도착정보」\n· ",0],["서울특별시",1],[" — 「서울특별시 버스도착정보조회 서비스」, 「서울특별시 정류소정보조회 서비스」\n· ",0],["서울특별시",1],[" — 「지하철 실시간 도착정보·열차위치정보」(서울 열린데이터광장)\n· ",0],["서울교통공사",1],[" — 「서울 도시철도 환승정보」, 「빠른하차정보」(환승·하차 호차/문 위치), 「지하철 알림정보」(운행 공지)\n· ",0],["소상공인시장진흥공단",1],[" — 「상가(상권)정보」\n· ",0],["기상청",1],[" 단기예보 · Open-Meteo (날씨)\n· 카카오 (장소 검색·길찾기) · 네이버 (지역 검색)\n· OSRM · OpenStreetMap (차량 이동 도로 경로, © OpenStreetMap contributors, ODbL)",0]] },
    { small: 1, parts: [["위 공공저작물은 공공데이터포털(data.go.kr)에서 제공받았으며, 출처 표시 외의 별도 이용 제한은 없습니다. 자세한 조건은 공공누리 제1유형 안내(kogl.or.kr)를 참고하세요.",0]] },
    { small: 0, parts: [["안내",1],["\n시각표·혼잡도 등 일부 정보는 공개 데이터를 가공한 ",0],["추정치",1],["이며 실제 운행과 다를 수 있습니다. 커뮤니티 및 실시간 대화의 일부 내용은 AI가 생성한 것입니다.",0]] },
    { small: 0, parts: [["문의",1],["\nphg0643@gmail.com",0]] }
  ] }
};
function settingsPagePol(p) {
  var d = SETTINGS_POL[p], k = [settingsTitleN(d.title, 10)];
  d.paras.forEach(function (q) {
    var b = settingsBoldN(q.parts), n = { t: 'text', s: b.s, size: q.small ? 11.5 : 12.5, color: q.small ? 'sub' : 'text', lh: 1.75, pad: [0, 0, 0, 10] };
    if (b.hl.length) n.hl = b.hl;
    k.push(n);
  });
  k.push(settingsSmallN('시행일 · 최종 개정일: ' + SETTINGS_POL_UPDATED, 8, 0));
  return [settingsPanelN(k, 8)];
}
// 오류 로그: 앱이 모아 둔 기록(pf.errs 오래된 것부터)을 최신이 위로. 복사/지우기는 앱이 한다(erl.copy · erl.clear).
function settingsPageErl(f) {
  var n = f.errs.length, k = [settingsTitleN('오류 로그' + (n ? ' ' + (n + (f.more > 0 ? f.more : 0)) + '건' : ''), 4), settingsDescN('앱이 멈추거나 문제가 생겼을 때의 기록이에요. 캡처하거나 복사해서 보내 주세요.', 8)];
  if (n) k.push(settingsRowN([settingsBtnN('복사', 'erl.copy', { size: 12, h: 38 }), settingsBtnN('지우기', 'erl.clear', { size: 12, h: 38, tc: '#ff453a' })], 6));
  if (f.more > 0) k.push({ t: 'text', s: '최근 ' + n + '건만 보여 드려요. 오래된 ' + f.more + '건은 [복사]로 전체를 확인할 수 있어요.', size: 11.5, color: 'sub', lh: 1.5, pad: [0, 0, 0, 6] });
  if (!n) k.push({ t: 'text', s: '기록된 오류가 없습니다.', size: 13, color: 'sub', lh: 1.6, pad: [0, 18, 0, 18], align: 'center' });
  f.errs.slice().reverse().forEach(function (e) {
    k.push({ t: 'text', s: e.t + (e.n > 1 ? ' · ' + e.n + '회' : ''), size: 11, color: 'sub', lh: 1.4, pad: [0, 10, 0, 1] });
    k.push({ t: 'text', s: e.m, size: 12.5, bold: true, color: 'orange', lh: 1.45, pad: [0, 0, 0, 1] });
    if (e.f) k.push({ t: 'text', s: e.f, size: 11, color: 'sub', lh: 1.4, pad: [0, 0, 0, 1] });
    if (e.s) k.push({ t: 'text', s: e.s, size: 10.5, color: 'sub', lh: 1.4, pad: [0, 2, 0, 0] });
  });
  return [settingsPanelN(k, 8)];
}

// 위치 정보 이용 안내(백그라운드 위치 수집 동의 고지 — 예전 웹 _showLocDisclosure 의 글 그대로). 처음 위치를 쓰기 전에 앱이 띄운다.
// 위치 안내 맨 아래 줄: 글자 위(구분선→글자)와 아래(글자→카드 테두리) 여백을 같게 — 카드 안쪽 여백이 아래에 16 있으므로 줄 자체의 아래 여백은 0
function settingsNavPrivN() { var n = settingsNavN('개인정보처리방침 보기', '', { a: 'call', v: 'pol.privacy' }, true); n.vp = 16; n.vb = 0; return n; }
function settingsPageLocd() {
  var a = settingsBoldN([['길동무', 1], ['는 화면이 꺼져 있거나 다른 앱을 사용하는 중에도, 앱이 ', 0], ['종료되었거나 사용 중이 아닐 때도', 1], [' 내릴 정거장을 정확히 안내하기 위해 ', 0], ['백그라운드 위치 데이터를 수집', 1], ['합니다. 수집한 위치는 ', 0], ['하차역·환승역 도착 알림', 1], ['과 ', 0], ['실시간 경로 안내', 1], ['에 사용됩니다.', 0]]);
  var b = settingsBoldN([['· 위치 정보는 경로 안내 목적으로만 이용하며, 경로 계산에 필요한 출발 위치가 경로 서버로 전송되지만 ', 0], ['저장하지 않습니다.', 1], ['\n· 백그라운드 위치 이용은 ', 0], ['경로 안내를 시작한 경우에만', 1], [' 작동하고, 안내를 종료하면 즉시 중단됩니다.\n· 기기 설정에서 언제든지 위치 권한을 철회할 수 있습니다.', 0]]);
  var ta = { t: 'text', s: a.s, size: 14, color: 'text', lh: 1.75, pad: [0, 0, 0, 14] }; if (a.hl.length) ta.hl = a.hl;
  var tb = { t: 'text', s: b.s, size: 12.5, color: 'sub', lh: 1.7, pad: [0, 0, 0, 18] }; if (b.hl.length) tb.hl = b.hl;
  return [settingsPanelN([settingsTitleN('위치 정보 이용 안내', 14), ta, tb,
    settingsRowN([settingsBtnN('거부', 'locd.no', { h: 46 }), settingsBtnN('동의', 'locd.ok', { gold: true, h: 46 })], 10),
    settingsNavPrivN()], 24)];
}
// ── 처음 설치 때 기기 설정 안내(웹 _batAsk · _samAsk · _ovlAsk 의 글 그대로) ── 앱이 위치 안내 다음부터 한 가지씩 차례로 띄운다. 눌림은 ask.no(나중에) · ask.ok(설정하기) 둘뿐.
function settingsAskPanelN(title, bodyParts, boxParts, subParts) {
  var a = settingsBoldN(bodyParts), k = [settingsTitleN(title, 14)];
  var ta = { t: 'text', s: a.s, size: 14, color: 'text', lh: 1.75, pad: [0, 0, 0, 14] }; if (a.hl.length) ta.hl = a.hl; k.push(ta);
  if (boxParts) { var x = settingsBoldN(boxParts); k.push({ t: 'box', s: x.s, hl: x.hl, size: 12.5, lh: 1.75, color: 'text', fill: 'bg', line: 'border', r: 10, ip: [12, 10, 12, 10], pad: [0, 0, 0, 12] }); }
  var b = settingsBoldN(subParts), tb = { t: 'text', s: b.s, size: 12.5, color: 'sub', lh: 1.7, pad: [0, 0, 0, 18] }; if (b.hl.length) tb.hl = b.hl; k.push(tb);
  k.push(settingsRowN([settingsBtnN('나중에', 'ask.no', { h: 46 }), settingsBtnN('설정하기', 'ask.ok', { gold: true, h: 46 })], 0));
  return [settingsPanelN(k, 24)];
}
function settingsPageAskBat(f) {
  if (f.sm) return settingsAskPanelN('휴대폰에서 화면을 꺼도 끊기지 않게',
    [['지하철·버스를 타는 동안 화면이 꺼져 있어도 ', 0], ['내릴 정거장 알림', 1], ['과 ', 0], ['오버레이', 1], ['가 계속 움직이려면, ', 0], ['길동무를 배터리 최적화와 자동 절전에서 제외', 1], ['해 주셔야 해요. 휴대폰은 며칠 안 쓴 앱을 자동으로 절전시켜 이동 중에 멈출 수 있어요.', 0]],
    [['[설정하기] 한 번이면 이어서 안내해요\n① 열리는 목록에서 오른쪽 위 ', 0], ['+', 1], [' → ', 0], ['길동무', 1], [' 체크(안 보이면 아래 검색) → ', 0], ['추가', 1], ['\n② 돌아오면 나오는 기기 창에서 ', 0], ['허용', 1]],
    [['· 화면 모양은 기기·One UI 버전에 따라 조금 달라요.\n· 이동 중에 최근 앱 화면에서 ', 0], ['모두 닫기', 1], ['를 누르면 안내가 멈춰요.', 0]]);
  return settingsAskPanelN('화면을 꺼도 끊기지 않게',
    [['지하철·버스를 타는 동안 화면이 꺼져 있어도 ', 0], ['내릴 정거장 알림', 1], ['과 ', 0], ['오버레이', 1], ['가 계속 움직이려면, 기기의 ', 0], ['배터리 최적화에서 길동무를 제외', 1], ['해 주셔야 해요. 제외하지 않으면 일부 기기(삼성·샤오미 등)가 이동 중에 앱을 멈출 수 있어요.', 0]],
    null,
    [['· [설정하기]를 누르면 기기의 안내 창이 열려요. 거기서 ', 0], ['허용', 1], ['을 눌러 주세요.\n· 경로 안내 중에만 위치를 쓰고, 설정은 기기 설정에서 언제든 되돌릴 수 있어요.', 0]]);
}
function settingsPageAskSam() {
  return settingsAskPanelN('휴대폰 절전에서 제외해 주세요',
    [['휴대폰은 며칠 안 쓴 앱을 자동으로 ', 0], ['절전 상태', 1], ['로 만들어, 화면이 꺼진 동안의 ', 0], ['하차 알림', 1], ['이 멈출 수 있어요. 길동무를 ', 0], ['자동으로 절전하지 않는 앱', 1], ['에 넣어 주세요.', 0]],
    [['① [설정하기]를 누르면 목록 화면이 열려요\n② 오른쪽 위 ', 0], ['+', 1], ['(추가)를 누르고\n③ ', 0], ['길동무', 1], ['를 체크(안 보이면 아래 ', 0], ['검색', 1], ['에 입력)한 뒤 ', 0], ['추가', 1], ['를 눌러 주세요', 0]],
    [['· 화면 모양은 기기·One UI 버전에 따라 조금 달라요.\n· 이동 중에 최근 앱 화면에서 ', 0], ['모두 닫기', 1], ['를 누르면 안내가 멈춰요.', 0]]);
}
function settingsPageAskOvl() {
  return settingsAskPanelN('다른 앱을 보면서도 내 위치 확인',
    [['지하철·버스에서 다른 앱을 쓰는 동안에도 ', 0], ['현재 역과 남은 시간', 1], ['을 화면 위쪽에 작은 막대로 띄워 드려요. 막대를 누르면 길동무로 돌아와요.', 0]],
    [['[설정하기]를 누르면 기기 설정 화면이 열려요\n① ', 0], ['길동무', 1], ['를 찾아 눌러서\n② ', 0], ['다른 앱 위에 표시', 1], ['를 ', 0], ['켬', 1], ['으로 바꾸고 돌아오세요', 0]],
    [['· 안내정보를 보여줘요.', 0]]);
}
// ── 알림 설정(가운데 팝업): 모든 알림 스위치 + 하차 7분 전 추천 ──
function settingsPageNotif(f) {
  var k = [settingsTitleN('알림 설정', 4), settingsDescN('받고 싶은 알림만 골라서 켜고 끌 수 있어요. 끄면 진동도 함께 꺼져요.', 12)];
  if (f.npd) k.push({ t: 'box', s: '알림 권한이 꺼져 있어요. 기기 설정 > 앱 > 길동무 > 알림에서 허용해주세요.', size: 12, lh: 1.5, tc: '#ff453a', color: 'text', fill: 'rgba(255,69,58,0.12)', line: 'rgba(255,69,58,0.35)', r: 10, ip: [12, 10, 12, 10], pad: [0, 0, 0, 4] });
  SETTINGS_NOTIF.forEach(function (n) {
    var d = n.key === 'arrive_reco' ? '도착 7분 전 카페·야식 추천 (오버레이 하단·앱 안 팝업)' : n.desc;
    var t = n.key === 'arrive_reco' ? '하차 7분 전 추천' : n.title;
    k.push({ t: 'toggle', key: 'n.' + n.key, title: t, sub: d, on: !!f.np[n.key], top: true, vp: 9, size: 13.5, ssize: 11, onc: '#30d158' });
  });
  if (f.nloud !== null) k.push({ t: 'toggle', key: 'nloud', title: '무음일 때도 소리', sub: '하차 · 환승 알림을 무음 · 진동 모드에서도 알람 소리로 울려요. 진동은 무음에서도 늘 울려요.', on: f.nloud, top: true, vp: 9, size: 13.5, ssize: 11, onc: '#30d158' });      // s487
  k.push(settingsNavN('하차 7분 전 추천 시험 · 상태 확인', '', settingsCall('pg.arr'), true));
  return [settingsPanelN(k, 8), settingsBtnN('닫기', 'pg.back', { size: 14, h: 44, mb: 0 })];
}
// ── 편의 기능(가운데 팝업): 캐릭터 시계 위젯 · 다른 앱 위에 표시 · 백그라운드 유지 · 안내 정확도 향상 ──
function settingsPageConv(f) {
  var out = [];
  out.push(settingsPanelN([settingsTitleN('캐릭터 시계 위젯', 4),
    settingsDescN('평소엔 캐릭터들이 각자 집에서 자고 있다가, 화면을 켜면 일어나 시계 주변을 돌아다녀요. 출·퇴근 시각이 되면 캐릭터가 모여 응원해요.', 6),
    settingsNavN('위젯 추가 · 돌아다니는 시간', '', settingsCall('pg.gw'), true)], 8));
  var ovlOn = f.ovl === true, ovlGr = f.gr === true;
  var ovlSub = f.sup === false ? '이 기기에서는 지원하지 않아요' : (ovlOn ? (ovlGr ? '사용 중 · 다른 앱을 쓰는 동안 위쪽에 표시돼요' : '권한이 필요해요 · 설정에서 허용해 주세요') : '꺼져 있어요');
  out.push(settingsPanelN([{ t: 'toggle', key: 'ovl', title: '다른 앱 위에 표시', sub: '현재역 · 남은시간을 화면 위쪽 작은 막대로 띄워요. 광고는 넣지 않아요.\n' + ovlSub, on: ovlOn, top: true, vp: 4, size: 13.5, ssize: 11, onc: '#30d158' }]));
  var bgK = [{ t: 'toggle', key: 'bg', title: '백그라운드 유지', sub: f.ig === true ? '켜짐 · 화면이 꺼져 있어도 하차 알림이 멈추지 않게 지켜요.' : '꺼짐 · 켜면 기기가 길동무를 자동으로 절전하지 않아요.', on: f.ig === true, top: true, vp: 4, size: 13.5, ssize: 11, onc: '#30d158' }];
  if (f.samw) bgK.push({ t: 'box', s: '이 앱의 배터리 사용이 제한됨으로 되어 있어요. 앱 정보 > 배터리에서 제한 없음으로 바꿔 주세요.', size: 12, lh: 1.5, tc: '#ff9f0a', color: 'text', fill: 'rgba(255,159,10,0.12)', line: 'rgba(255,159,10,0.35)', r: 10, ip: [12, 10, 12, 10], pad: [0, 6, 0, 2] });
  if (f.sam) bgK.push(settingsNavN('갤럭시 자동 절전 제외 설정', '', settingsCall('pg.sam'), true));
  out.push(settingsPanelN(bgK));
  out.push(settingsPanelN([{ t: 'toggle', key: 'rl', title: '안내 정확도 향상', sub: '예상과 실제 도착 시간의 차이, 지나간 정류장·역 이름과 시각, 하차 추천을 눌렀는지를 익명으로 보내요. 위치 좌표·출발지·기기 정보는 보내지 않아요.', on: f.rl, top: true, vp: 4, size: 13.5, ssize: 11, onc: '#30d158' }]));
  out.push(settingsBtnN('닫기', 'pg.back', { size: 14, h: 44, mb: 0 }));
  return out.map(function (n, i) { if (i > 0 && n.t === 'panel') n.pad = [16, 12, 16, 0]; return n; });
}

function settingsPageScreen(inp, factsIn) {
  var p = String(inp.p || '');
  if (!(Number(inp.cap) >= SETTINGS_PAGE_CAP)) return { ok: false, error: 'cap' };
  if (!Object.prototype.hasOwnProperty.call(SETTINGS_PAGES, p)) return { ok: false, error: 'page' };
  if (p === 'notif' || p === 'conv') {                                // 팝업 두 개는 첫 화면과 같은 기기 사실(f)을 쓴다 — 뒤로 가기 줄 없이 [닫기] 단추로
    var tf = settingsFacts(factsIn), tk = p === 'notif' ? settingsPageNotif(tf) : settingsPageConv(tf);
    var tb = tk.concat([{ t: 'spacer', h: 12 }]);
    return { ok: true, v: 1, screen: 'settings', cover: 'tab', head: [], body: tb, info: { page: p, sub: '' }, rev: 's' + SETTINGS_SCREEN_V + 'p:' + settingsHash(JSON.stringify(tb)) };
  }
  var pf = settingsPageFacts(factsIn && typeof factsIn === 'object' ? factsIn.pf : null);
  pf.bus = (factsIn && factsIn.pf && Array.isArray(factsIn.pf.bus)) ? factsIn.pf.bus.slice(0, 12).map(function (x) { return settingsStr(x, 60).trim(); }) : [];
  var info = { page: p, sub: '' }, kids;
  if (p === 'cm' && pf.sub === 'tp') { info.sub = 'tp'; kids = settingsPageTp(pf); }
  else if (p === 'cm' && pf.sub === 'pick') { info.sub = 'pick'; kids = settingsPagePick(pf, info); }
  else if (p.indexOf('pol') === 0) kids = settingsPagePol(p);
  else if (p === 'cpk') kids = settingsPageCpk(pf);
  else kids = ({ sam: settingsPageSam, ovl: settingsPageOvl, dev: settingsPageDev, arr: settingsPageArr, gw: settingsPageGw, wl: settingsPageWl, cm: settingsPageCm, cmb: settingsPageCmb, erl: settingsPageErl, locd: settingsPageLocd, askbat: settingsPageAskBat, asksam: settingsPageAskSam, askovl: settingsPageAskOvl })[p](pf);
  var body = (p === 'locd' || p === 'cmb' || p === 'wl' || p === 'cpk' || SETTINGS_ASK[p] || (p === 'cm' && info.sub === 'tp' && pf.pop) ? [] : [settingsBackN(info.sub ? SETTINGS_PAGES.cm : '')]).concat(kids, [{ t: 'spacer', h: 28 }]);
  var out = { ok: true, v: 1, screen: 'settings', cover: 'tab', head: [], body: body, info: info };
  out.rev = 's' + SETTINGS_SCREEN_V + 'p:' + settingsHash(JSON.stringify(body));
  return out;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { settingsScreen: settingsScreen, settingsPageFacts: settingsPageFacts, settingsStnFind: settingsStnFind, settingsOvlStat: settingsOvlStat, settingsArrLines: settingsArrLines, settingsFmtTime: settingsFmtTime, settingsEveHint: settingsEveHint, SETTINGS_PAGES: SETTINGS_PAGES, settingsFacts: settingsFacts, settingsHash: settingsHash, SETTINGS_NOTIF: SETTINGS_NOTIF };
