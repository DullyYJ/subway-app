'use strict';
// 시작 화면 직접 광고(s501) — GET /app-ad?app=gdm. 앱을 켤 때 오프닝(친구들 인사) 아래칸에 광고 그림 한 장을 보여 준다.
//   광고 설정은 Cloudflare KV(ROWS_KV)의 'app-ad' 열쇠 하나에 JSON 으로 둔다 — 앱 업데이트 · 엔진 배포 없이 바꾸고 끈다. 열쇠가 없으면 광고 없음.
//   설정 모양: { "off": false, "ads": [ { "id": "kakao-2612", "img": "https://…/a.jpg", "link": "https://…", "from": "2026-12-10", "to": "2026-12-31", "cap": 3, "bg": "#FFE100", "w": 1 } ] }
//     id   : 영문 · 숫자 · _ . - (40자). 그림 파일 이름과 하루 횟수 세기에 쓴다.
//     img  : https 그림 주소(jpg · png · webp, 1.5MB 아래). 권장 크기 1080×480 — 화면 아래 20% 칸에 가로를 꽉 채운다.
//     link : 누르면 열 https 주소(없으면 눌러도 오프닝만 닫힌다).
//     from : 시작(없으면 바로). to: 끝(꼭 적는다 — 잊고 계속 나가는 일이 없게). 'YYYY-MM-DD'(한국 날짜, to 는 그날 끝까지) · 'YYYY-MM-DDTHH:MM'(한국 시각) · ms 숫자.
//     cap  : 한 사람에게 하루 최대 몇 번(0 = 제한 없음, 기본 3, 최대 20). bg: 그림 둘레 바탕색(기본 흰색). w: 여러 광고를 돌릴 때 비중(1~10).
//     app  : 보여 줄 앱(기본 ["gdm"]). off: true 면 그 광고(또는 맨 위면 전체)를 끈다.
//   앱은 이 답을 받아 그림을 미리 내려받아 두고 '다음에' 켤 때 보여 준다(켜는 속도는 그대로). 끝난 광고 · 잘못된 칸은 여기서 걸러 보내지 않는다.
var AD_MAX = 5, AD_CAP_DEF = 3, AD_CAP_MAX = 20, AD_KST = 9 * 3600000;
function adTime(v, end) {
  if (typeof v === 'number' && isFinite(v) && v > 0) return Math.floor(v);
  if (typeof v !== 'string') return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(v.trim());
  if (!m) return null;
  var mo = +m[2], d = +m[3], h = m[4] == null ? 0 : +m[4], mi = m[5] == null ? 0 : +m[5];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  var t = Date.UTC(+m[1], mo - 1, d, h, mi) - AD_KST;
  if (end && m[4] == null) t += 86400000;          // 날짜만 적은 끝 = 그날 24:00(한국)
  return t;
}
function adUrl(s) { return typeof s === 'string' && s.length <= 500 && /^https:\/\/[^\s"'<>\\]+$/.test(s) ? s : ''; }
function adPlan(cfg, now, app) {
  var out = [], want = app || 'gdm';
  var list = cfg && typeof cfg === 'object' && cfg.off !== true && Array.isArray(cfg.ads) ? cfg.ads : [];
  for (var i = 0; i < list.length && out.length < AD_MAX; i++) {
    var a = list[i];
    if (!a || typeof a !== 'object' || a.off === true) continue;
    var apps = a.app == null ? ['gdm'] : [].concat(a.app);
    if (apps.indexOf(want) < 0) continue;
    var id = typeof a.id === 'string' ? a.id.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40) : '';
    var img = adUrl(a.img), link = a.link == null || a.link === '' ? '' : adUrl(a.link);
    if (!id || !img || (a.link && !link)) continue;
    var from = a.from == null || a.from === '' ? 0 : adTime(a.from, false), to = adTime(a.to, true);
    if (from == null || to == null || to <= now || from >= to) continue;
    var cap = a.cap == null ? AD_CAP_DEF : Math.max(0, Math.min(AD_CAP_MAX, Math.floor(+a.cap) || 0));
    var bg = typeof a.bg === 'string' && /^#[0-9A-Fa-f]{6}$/.test(a.bg) ? a.bg.toUpperCase() : '#FFFFFF';
    var w = Math.max(1, Math.min(10, Math.floor(+a.w) || 1));
    out.push({ id: id, img: img, link: link, from: from, to: to, cap: cap, bg: bg, w: w });
  }
  return { v: 1, ads: out };
}
if (typeof module !== 'undefined') module.exports = { adPlan: adPlan, adTime: adTime, adUrl: adUrl, AD_MAX: AD_MAX };
