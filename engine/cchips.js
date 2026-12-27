// 길동무 — 커뮤니티 맨 위 칩 줄(실시간소통 · 게시판 · 뉴스 · 설정) 엔진 (route-v2 Worker 에 붙여 넣는 순수 함수; 단일 출처)
//
// ★ 원칙(YJ): "모든 연산은 엔진이 한다. 앱은 엔진이 계산한 그림만 그린다."  (2026-10-19 s69 — 커뮤니티 칩 줄)
//   예전엔 www/index.html 의 #filterRow 안에 칩 네 개의 순서·글자·이모지·켜진 칸이 박혀 있었다.
//   이제 앱은 '지금 켜진 칸(mode)' 만 보내고, 엔진이 어떤 칩을 어떤 순서·글자·색으로 그릴지 정해 화면 JSON 으로 내려 준다.
//   앱(네이티브 ScreenCore/ScreenView)은 JSON 을 검증해 그리기만 하고, 칩을 누르면 {a:'call', v:'cc.<칸>'} 만 알린다(웹이 showChatTab/filterCat/showSettingsTab 을 부른다).
//   웹 칩 줄은 폴백(엔진·네이티브가 안 될 때)으로만 남는다.
//
// 입력  cchipsScreen({ cap }, facts)
//        cap   = 앱이 그릴 수 있는 화면 규격 수준(6 이상이어야 만든다)
//        facts = { mode: 'chat'|'board'|'news'|'set'|'vid', fr?, vid? }  (모르는 값은 게시판 · 'vid' 는 f.vid 일 때만)
// 출력  { ok, v:1, screen:'cchips', cover:'tab', head:[chips], body:[], info:{mode} }
//        chips.items = [{label, on, c?, act:{a:'call', v:'cc.<칸>'}}] — 칸 순서 = 아래 CCHIPS_LIST
// 맨 아래 module.exports 는 시험(Node)용이고 Worker 에서는 함수 선언만 쓰인다.
'use strict';
var CCHIPS_SCREEN_V = 2;
var CCHIPS_FR_SHOW = false;
// 글자는 웹 #filterRow 와 같다(이모지 포함 — YJ: 웹과 100% 같게). 시험이 웹과 대조한다.
var CCHIPS_LIST = [
  { id: 'chat', label: '🔴실시간소통' },
  { id: 'board', label: '게시판' },
  { id: 'news', label: '📰뉴스' },
  { id: 'set', label: '⚙️설정' }
];
function cchipsHash(s) {                              // djb2 — 같은 화면이면 같은 rev
  var h = 5381;
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
// s580 (YJ 2026-12-24 "뉴스와 설정 사이에 길동무영상이라고 만들어서 유투브 영상도 스와이프로 골라서 재생할 수 있게"):
//   앱이 영상 화면을 가졌다고 알리면(f.vid) 뉴스와 설정 사이에 '길동무영상' 칩을 넣는다. 옛 앱은 f.vid 를 보내지 않아 칩이 안 보인다(눌러도 못 여는 칩을 주지 않는다).
var CCHIPS_VID = { id: 'vid', label: '길동무영상' };
// s583 (YJ 2026-12-27 "커뮤니티에 유튜브 영상은 다시 없애줘. 이상해"): 칩을 숨긴다(앱 코드는 그대로 — 다시 보이려면 true).
var CCHIPS_VID_SHOW = false;
function cchipsFacts(f) {
  f = (f && typeof f === 'object') ? f : {};
  var vid = CCHIPS_VID_SHOW && (f.vid === 1 || f.vid === true);
  var mode = 'board';
  for (var i = 0; i < CCHIPS_LIST.length; i++) if (CCHIPS_LIST[i].id === f.mode) mode = f.mode;
  if (vid && f.mode === 'vid') mode = 'vid';
  return { mode: mode, fr: f.fr === 1 || f.fr === true, vid: vid };
}
function cchipsScreen(inp, factsIn) {
  inp = inp || {};
  if (!(Number(inp.cap) >= 6)) return { ok: false, error: 'cap' };
  var f = cchipsFacts(factsIn);
  var list = CCHIPS_LIST.slice();
  if (f.vid) { var ni = -1; for (var k = 0; k < list.length; k++) if (list[k].id === 'news') ni = k; list.splice(ni + 1, 0, CCHIPS_VID); }
  var items = list.map(function (c) {
    var it = { label: c.label, on: c.id === f.mode, act: { a: 'call', v: 'cc.' + c.id } };
    if (c.c) it.c = c.c;
    return it;
  });
  // s555 (YJ 2026-12-23 "커뮤니티 탭에 길동무 친구와 대화하기를 따로"): 앱이 친구 대화 화면을 가졌다고 알리면(f.fr) 실시간소통 바로 뒤에 칩을 넣는다.
  //   누르면 앱이 따로 대화 화면을 연다(커뮤니티 칸은 바뀌지 않는다 → on 없음). 옛 앱은 f.fr 을 보내지 않아 칩이 안 보인다.
  // s561 (YJ 2026-12-24 "커뮤니티탭에 길동무 친구 탭을 지워줘(숨김)"): 칩은 숨긴다 — 친구는 실시간소통 화면을 돌아다니고, 누르면 대화 화면(앱 FriendWalker). 다시 보이려면 CCHIPS_FR_SHOW = true.
  if (f.fr && CCHIPS_FR_SHOW) items.splice(1, 0, { label: '길동무 친구', on: false, act: { a: 'call', v: 'cc.friend' } });
  var head = [{ t: 'chips', pad: [14, 12, 14, 6], gap: 6, h: 27, fs: 11, px: 13, onc: 'gold', onfg: '#ffffff', offf: 'card2', offb: 'border', offt: 'sub', items: items }];       // 웹 .chip: 27px · 11px 굵게 · 바탕 card2 · 테두리 border · 글자 sub
  var out = { ok: true, v: 1, screen: 'cchips', cover: 'tab', head: head, body: [], info: { mode: f.mode } };
  out.rev = 'q' + CCHIPS_SCREEN_V + ':' + cchipsHash(JSON.stringify(head));
  return out;
}

// 같은 요청에 '다른 칸들의 사실(altsIn = { 키:{ mode } } 또는 'chips' = 엔진이 가진 칸 전부)'을 실어 보내면 한 번에 모든 칸 화면을 계산해 out.alts[키] 로 돌려준다(칩을 눌러도 기다리지 않게).
function cchipsScreens(inp, factsIn, altsIn) {
  var out = cchipsScreen(inp, factsIn);
  if (!out || !out.ok) return out;
  if (altsIn === 'chips') {
    altsIn = {};
    var fv = cchipsFacts(factsIn);
    CCHIPS_LIST.concat(fv.vid ? [CCHIPS_VID] : []).forEach(function (c) { altsIn[c.id] = { mode: c.id, fr: fv.fr, vid: fv.vid }; });
  }
  if (altsIn && typeof altsIn === 'object' && !Array.isArray(altsIn)) {
    var ks = Object.keys(altsIn).slice(0, 10), alts = {};
    for (var i = 0; i < ks.length; i++) {
      var a = altsIn[ks[i]];
      if (!a || typeof a !== 'object') continue;
      var o2 = cchipsScreen(inp, a);
      if (o2 && o2.ok) alts[ks[i]] = o2;
    }
    out.alts = alts;
  }
  return out;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { cchipsScreen: cchipsScreen, cchipsScreens: cchipsScreens, cchipsFacts: cchipsFacts, CCHIPS_LIST: CCHIPS_LIST };
