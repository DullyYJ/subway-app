// 길동무 — 출퇴근 브리핑 '언제 울릴까' 엔진 모듈 (route-v2 Worker 에 붙여 넣는 순수 함수) — 2026-10-19 (5번 5단계 셋째 조각: 판단)
//
// ★ 원칙(YJ): "모든 계산은 엔진이 한다. 앱은 그림만 그린다."
//   출퇴근 브리핑 알림의 '시각 판단' — ① 앱이 켜져 있을 때 지금이 보낼 분인가(_cmTick: 설정한 요일 · 출근/퇴근 시각과 같은 분 · 같은 분에 한 번만)
//   ② 앞으로 4주치 예약 알림을 몇 월 며칠 몇 시에 걸까(_cmOccurrences) — 는 예전엔 웹이 정했다. 이 함수는 같은 규칙을 엔진이 정하게 한다.
//   앱(웹)은 '지금 시각 · 켜짐 · 출근/퇴근 시각 · 요일 · 지난번 보낸 기록'만 알리고, 돌아온 판정을 그대로 따른다.
//   ★ 장소(집·회사 이름·좌표)·알림 내용(날씨·혼잡도)은 엔진에 보내지 않는다 — 시각만 다룬다. (경로 미리 받기·브리핑 문구는 이 조각 밖)
//   시각은 한국시간 기준(예전 웹은 기기 시간대; 한국 앱이라 같다).
//
// cmDue({ nowMs, on, osOk, morn, eve, days, lastKey })
//   → { v:1, fire:null|'morn'|'eve', key, askMs }
//   fire : 지금 브리핑을 보낼까(앱이 직접) · key : 보낸 기록으로 남길 키('Mon Oct 19 2026|07:30' — 예전 toDateString()|HH:MM 과 같은 글자) · askMs : 다음에 물을 때까지 기다릴 ms(0~600000)
//   osOk : OS 예약 알림이 걸려 있으면 앱이 또 보내지 않는다(두 번 울림 방지)
// cmOccurrences({ nowMs, morn, eve, days })
//   → { v:1, morn:[ms…], eve:[ms…] }   앞으로 28일치(선택한 요일만, 지금보다 2초 넘게 뒤인 시각만)
// 2026-10-19(s64) cmPreDue({ nowMs, morn, eve, days, ageMorn, ageEve })  (op:'pre')  ← 출퇴근 경로 '미리 받기' 때를 정한다(예전 웹 _commutePrefetch 의 시각 판단)
//   → { v:1, due:[ 'morn' | 'eve' … ] }   지금이 그 시각의 -45분 ~ +20분 안이고(자정 넘김 처리) 설정한 요일이며, 같은 구간을 20분 안에 이미 받지 않았으면 그 이름이 들어 있다(출근 → 퇴근 순서).
//   ageMorn / ageEve : 앱이 그 구간(집↔회사)을 마지막으로 미리 받은 지 몇 ms 지났나(없으면 null). 구간 이름·좌표는 보내지 않는다 — 시각·요일·경과 시간만.
//   앱은 due 순서대로 저장된 장소(좌표)가 있는 첫 것만 받는다(예전과 같다: 한 번에 한 구간).
'use strict';

var CM_ALARM_V = 1;
var CM_OS_DAYS = 28;
var CM_KST = 9 * 3600000;
var CM_DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
var CM_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function cmParts(ms) {            // 한국시간의 달력 값
  var d = new Date(Number(ms) + CM_KST);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), ms: d.getUTCMilliseconds() };
}
function cm2(n) { return (n < 10 ? '0' : '') + n; }
function cmDateStr(p) { return CM_DOW[p.dow] + ' ' + CM_MON[p.mo] + ' ' + cm2(p.d) + ' ' + p.y; }   // toDateString() 과 같은 글자
function cmDaysOf(days) { return (Array.isArray(days) && days.length) ? days : [0, 1, 2, 3, 4, 5, 6]; }
function cmDayOn(days, dow) { if (!Array.isArray(days) || !days.length) return true; return days.indexOf(dow) >= 0; }

function cmDue(o) {
  o = o || {};
  var r = { v: CM_ALARM_V, fire: null, key: '', askMs: 60000 };
  var now = Number(o.nowMs);
  if (!isFinite(now)) return r;
  if (o.on !== true) { r.askMs = 600000; return r; }
  if (o.osOk === true) { r.askMs = 600000; return r; }
  var morn = String(o.morn == null ? '' : o.morn), eve = String(o.eve == null ? '' : o.eve);
  var p = cmParts(now), cur = cm2(p.h) + ':' + cm2(p.mi);
  r.key = cmDateStr(p) + '|' + cur;
  // 다음 대상 분까지(HH:MM 두 자리로 쓴 시각만 같은 분으로 맞을 수 있다)
  var best = 600000;
  [morn, eve].forEach(function (s) {
    var m = /^(\d{2}):(\d{2})$/.exec(s); if (!m) return;
    var t = (+m[1]) * 60 + (+m[2]), nowMin = p.h * 60 + p.mi, dm = t - nowMin; if (dm < 0) dm += 1440;
    var ms = dm * 60000 - (p.s * 1000 + p.ms);
    if (ms < 0) ms = 0;
    if (ms < best) best = ms;
  });
  r.askMs = best > 90000 ? Math.min(600000, best - 60000) : 0;          // 대상 분이 1분 반 안으로 다가오면 매번 묻는다
  if (String(o.lastKey == null ? '' : o.lastKey) === r.key) return r;   // 같은 분에 한 번만
  if (!cmDayOn(o.days, p.dow)) return r;                                // 설정한 요일에만
  if (cur === morn) r.fire = 'morn';
  else if (cur === eve) r.fire = 'eve';
  return r;
}

function cmOne(nowMs, str, days) {
  var parts = String(str == null ? '' : str).split(':');
  var hh = parseInt(parts[0]), mi = parseInt(parts[1]);
  var out = [];
  if (!isFinite(hh) || !isFinite(mi)) return out;
  var p = cmParts(nowMs);
  for (var i = 0; i <= CM_OS_DAYS + 7 && out.length < CM_OS_DAYS; i++) {
    var t = Date.UTC(p.y, p.mo, p.d + i, hh, mi, 0, 0) - CM_KST;        // 한국시간 그날 hh:mi
    var dow = new Date(Date.UTC(p.y, p.mo, p.d + i, 12, 0, 0, 0)).getUTCDay();
    if (t > nowMs + 2000 && days.indexOf(dow) >= 0) out.push(t);
  }
  return out;
}
function cmOccurrences(o) {
  o = o || {};
  var now = Number(o.nowMs);
  if (!isFinite(now)) return { v: CM_ALARM_V, morn: [], eve: [] };
  var days = cmDaysOf(o.days);
  return { v: CM_ALARM_V, morn: cmOne(now, o.morn, days), eve: cmOne(now, o.eve, days) };
}

var CM_PRE_BEFORE = 45, CM_PRE_AFTER = 20, CM_PRE_AGE_MS = 20 * 60 * 1000;
function cmHm(str) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(str == null ? '' : str)); return m ? (+m[1]) * 60 + (+m[2]) : null; }
function cmPreDue(o) {
  o = o || {};
  var r = { v: CM_ALARM_V, due: [] };
  var now = Number(o.nowMs); if (!isFinite(now)) return r;
  var p = cmParts(now);
  if (!cmDayOn(o.days, p.dow)) return r;                                   // 설정한 요일에만(비어 있으면 매일)
  var nowM = p.h * 60 + p.mi;
  [['morn', o.morn, o.ageMorn], ['eve', o.eve, o.ageEve]].forEach(function (c) {
    var tm = cmHm(c[1]); if (tm == null) return;
    var diff = nowM - tm; if (diff > 720) diff -= 1440; if (diff < -720) diff += 1440;
    if (diff < -CM_PRE_BEFORE || diff > CM_PRE_AFTER) return;
    var age = (c[2] === null || c[2] === undefined || c[2] === '') ? null : Number(c[2]);
    if (age !== null && isFinite(age) && age < CM_PRE_AGE_MS) return;     // 같은 구간은 20분에 한 번만
    r.due.push(c[0]);
  });
  return r;
}

// ── s272 (YJ: 계산은 엔진이 — 위젯의 출퇴근 장면 판단을 앱 밖으로): 캐릭터 시계 위젯의 출퇴근 장면 목록 ──
//   cmWidgetScenes({ nowMs, on, mOn, eOn, morn, eve, days })  (op:'wscene')
//   → { v:1, validMs, showMs, btn:{morn,eve}, say:{morn:[줄1,줄2], eve:[…]}, list:[{ k:'morn'|'eve', key, at, until }…] }
//   list : 지금 이후(끝이 아직 안 지난 것) 14일치 장면 — 설정한 요일 · 켜진 쪽(mOn/eOn)만. at = 시작 시각, until = 시작 + validMs(그 안에 화면을 켜면 장면이 뜬다).
//          key = 날짜(yyyymmdd) + 종류 + 시작 분 — 시각을 바꾸면 키가 달라져 새 시각에 다시 뜬다(앱이 '이미 눌렀다/지나갔다' 기록을 이 키로 한다).
//   showMs : 장면이 처음 보인 뒤 몇 ms 동안 떠 있나 · btn / say : 버튼 이름 · 엔진 응답(/widget-say)이 오기 전·실패 때의 기본 문구.
//   앱은 이 목록을 기기에 두고(오프라인에서도 동작) 지금이 어느 칸에 드는지만 보고 알람을 건다. 요일·시각 규칙은 여기 한 곳에만 있다.
var CM_WS_DAYS = 14, CM_WS_VALID_MS = 90 * 60000, CM_WS_SHOW_MS = 3 * 60000;
var CM_WS_BTN = { morn: '출근하기', eve: '퇴근하기' };
var CM_WS_SAY = { morn: ['오늘도 화이팅!', ''], eve: ['오늘도 수고 많았어요', ''] };
function cmWsMin(str, def) { var m = cmHm(str); return (m == null || m >= 1440) ? def : m; }
// ── s485 (YJ: 위젯 현재시간 아래 '퇴근까지 00시간00분 / 출근까지 00시간00분'): 남은 시간 글이 셀 다음 출근·퇴근 시각 목록 ──
//   cmWidgetScenes 의 요청에 left:true 가 있으면 응답에 lt:[{ k:'morn'|'eve', at }…] 가 더 실린다(at 오름차순, 지금 분 이후만, 14일치).
//   · 설정한 요일(days)에 출근하는 날마다 출근(morn) 시각과 퇴근(eve) 시각 — 장소를 정했는지(on · mOn · eOn)와는 상관없다(시각만 있으면 된다).
//   · 퇴근 시각이 출근 시각보다 이르거나 같으면(밤샘 근무 22:00 → 06:00) 퇴근은 다음 날이다. 어제 시작한 밤샘 근무가 아직 안 끝났을 수 있어 어제부터 센다.
//   앱은 '다음 시각이 퇴근이면 퇴근까지 · 출근이면 출근까지' 와 그 시각까지의 분만 보여 준다(계산 규칙은 여기 한 곳).
function cmWidgetLeft(o, now) {
  var days = cmDaysOf(o.days), p = cmParts(now), mm = cmWsMin(o.morn, 450), em = cmWsMin(o.eve, 1110), eAdd = em > mm ? 0 : 1440, nowMin = Math.floor(now / 60000) * 60000, lt = [];
  for (var i = -1; i < CM_WS_DAYS; i++) {
    var dd = new Date(Date.UTC(p.y, p.mo, p.d + i, 12, 0, 0, 0));
    if (days.indexOf(dd.getUTCDay()) < 0) continue;
    var m0 = Date.UTC(p.y, p.mo, p.d + i, 0, mm, 0, 0) - CM_KST, e0 = Date.UTC(p.y, p.mo, p.d + i, 0, em + eAdd, 0, 0) - CM_KST;
    if (m0 > nowMin) lt.push({ k: 'morn', at: m0 });
    if (e0 > nowMin) lt.push({ k: 'eve', at: e0 });
  }
  // s486 (YJ: 남은 시간 알림을 내가 더 만든다 — 이름 6글자 · 시각 · 요일): o.wl = [{ n:이름, t:'HH:MM', d:[요일…] }…] 한 개마다 그 요일(비면 매일)의 그 시각이 lt 에 { k:'c', nm:이름, at } 로 더해진다.
  //   위젯은 출근 · 퇴근 · 내 알림을 모두 섞은 목록에서 '지금 다음 첫 시각'을 골라 글을 만든다 → 시각이 지나면 다음 것으로 저절로 넘어가고, 요일마다 되풀이된다.
  cmWlItems(o.wl).forEach(function (it) {
    for (var i = -1; i < CM_WS_DAYS; i++) {
      var dd = new Date(Date.UTC(p.y, p.mo, p.d + i, 12, 0, 0, 0));
      if (it.d.length && it.d.indexOf(dd.getUTCDay()) < 0) continue;
      var c0 = Date.UTC(p.y, p.mo, p.d + i, 0, it.m, 0, 0) - CM_KST;
      if (c0 > nowMin) lt.push({ k: 'c', nm: it.n, at: c0 });
    }
  });
  lt.sort(function (a, b) { return a.at - b.at; });
  return lt;
}
// 내 남은 시간 알림 목록 정리 — 최대 6개, 이름 최대 6글자(앞뒤 공백 · 제어문자 제거, 비면 '일정'), 시각 HH:MM(아니면 건너뜀), 요일 0~6(중복 제거)
var CM_WL_MAX = 6, CM_WL_NAME = 6;
function cmWlName(v) {
  var s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim(), a = Array.from(s);
  return a.length ? a.slice(0, CM_WL_NAME).join('') : '일정';
}
function cmWlItems(wl) {
  var out = [];
  (Array.isArray(wl) ? wl : []).forEach(function (x) {
    if (out.length >= CM_WL_MAX || !x || typeof x !== 'object') return;
    var m = cmHm(x.t); if (m == null || m >= 1440) return;
    var d = [];
    (Array.isArray(x.d) ? x.d : []).forEach(function (v) { v = Math.floor(Number(v)); if (v >= 0 && v <= 6 && d.indexOf(v) < 0) d.push(v); });
    d.sort();
    out.push({ n: cmWlName(x.n), m: m, d: d });
  });
  return out;
}
function cmWidgetScenes(o) {
  o = o || {};
  var r = { v: CM_ALARM_V, validMs: CM_WS_VALID_MS, showMs: CM_WS_SHOW_MS, btn: CM_WS_BTN, say: CM_WS_SAY, list: [] };
  var now = Number(o.nowMs);
  if (o.left === true && isFinite(now)) r.lt = cmWidgetLeft(o, now);
  if (!isFinite(now) || o.on !== true) return r;
  var days = cmDaysOf(o.days), p = cmParts(now), mm = cmWsMin(o.morn, 450), em = cmWsMin(o.eve, 1110);
  for (var i = 0; i < CM_WS_DAYS; i++) {
    var dd = new Date(Date.UTC(p.y, p.mo, p.d + i, 12, 0, 0, 0));
    if (days.indexOf(dd.getUTCDay()) < 0) continue;
    var ymd = String(dd.getUTCFullYear() * 10000 + (dd.getUTCMonth() + 1) * 100 + dd.getUTCDate());
    [['morn', mm, o.mOn !== false], ['eve', em, o.eOn !== false]].forEach(function (c) {
      if (!c[2]) return;
      var at = Date.UTC(p.y, p.mo, p.d + i, Math.floor(c[1] / 60), c[1] % 60, 0, 0) - CM_KST, until = at + CM_WS_VALID_MS;
      if (until <= now) return;
      r.list.push({ k: c[0], key: ymd + c[0] + c[1], at: at, until: until });
    });
  }
  r.list.sort(function (a, b) { return a.at - b.at; });
  return r;
}

// ── Worker 연결부 — POST /commute-alarm {op:'due'|'occ'|'pre'|'wscene', …} (handleFetch 에 길을 둔다) ──
function handleCommuteAlarm(request) {
  var H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store' };
  if (request.method === 'OPTIONS') return Promise.resolve(new Response(null, { status: 204, headers: H }));
  if (request.method !== 'POST') return Promise.resolve(new Response(JSON.stringify({ ok: false, error: 'POST only' }), { status: 405, headers: H }));
  return request.text().then(function (raw) {
    if (raw.length > 4000) return new Response(JSON.stringify({ ok: false, error: 'body-too-long' }), { status: 413, headers: H });
    var body;
    try { body = JSON.parse(raw); } catch (e0) { return new Response(JSON.stringify({ ok: false, error: 'bad-json' }), { status: 400, headers: H }); }
    var out;
    try { out = (body && body.op === 'occ') ? cmOccurrences(body) : (body && body.op === 'pre') ? cmPreDue(body) : (body && body.op === 'wscene') ? cmWidgetScenes(body) : cmDue(body); } catch (e) { return new Response(JSON.stringify({ ok: false, error: String(e && e.message || e) }), { status: 500, headers: H }); }
    out.ok = true;
    return new Response(JSON.stringify(out), { headers: H });
  }, function () { return new Response(JSON.stringify({ ok: false, error: 'read-fail' }), { status: 400, headers: H }); });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { cmWidgetScenes: cmWidgetScenes, cmWidgetLeft: cmWidgetLeft, cmWlItems: cmWlItems, cmWlName: cmWlName, cmDue: cmDue, cmOccurrences: cmOccurrences, cmPreDue: cmPreDue, handleCommuteAlarm: handleCommuteAlarm, CM_ALARM_V: CM_ALARM_V, CM_OS_DAYS: CM_OS_DAYS };
