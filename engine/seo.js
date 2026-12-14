'use strict';
// 검색 유입 페이지 — GET /t, /t/<노선>, /t/<노선>/<역>, /sitemap.xml, /robots.txt  (s537)
//   '검단오류역 막차 몇 시', '인천1호선 첫차' 처럼 시간표를 찾는 사람이 검색으로 들어오면 역 시간표(첫차·막차·시간대별 열차)를 보여 주고,
//   아래에 길동무 설치 안내를 붙인다. 시간표는 엔진(ntAnswer op=timetable)이 이미 가진 것을 그대로 읽고, 여기서는 그리기만 한다.
//   아무것도 저장하지 않고 사용자 정보도 받지 않는다. 시간표가 없는 역은 페이지도 사이트맵도 만들지 않는다(빈 페이지 금지).
//   ctx = { ans: ntAnswer 함수, nt: 시간표 묶음, order: { 노선: [역…] }, baseMs: 평일 기준 시각(밀리초) }
var SEO_ORIGIN = 'https://route-v2.phg0643.workers.dev';
var SEO_PLAY = 'https://play.google.com/store/apps/details?id=com.dullyyj.subway&referrer=';
function seoEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function seoPlay(camp) { return SEO_PLAY + encodeURIComponent('utm_source=web&utm_medium=seo&utm_campaign=' + camp); }
function seoStn(s) { s = String(s); return /역$/.test(s) ? s : s + '역'; }
function seoHm(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return (m < 600 ? '0' : '') + Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + (m % 60); }
function seoHm2(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; var h = Math.floor(m / 60), mm = m % 60; return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm; }
function seoUrl(line, stn) { return '/t' + (line ? '/' + encodeURIComponent(line) : '') + (stn ? '/' + encodeURIComponent(stn) : ''); }

// 새벽(0~4시) 열차는 그 날 운행의 끝(24시대)으로 센다 — 첫차를 00:04 로 잘못 말하지 않게.
function seoNorm(times) { var o = []; for (var i = 0; i < times.length; i++) { var t = +times[i]; if (isFinite(t)) o.push(t < 240 ? t + 1440 : t); } o.sort(function (a, b) { return a - b; }); return o; }

// 역 하나의 시간표 → { days:[{code,label,dirs:[{dk,toward,first,last,n,gap,hours:{h:[분…]}}]}] } , 없으면 null
function seoStation(ctx, line, stn) {
  var q = function (day) { return ctx.ans(ctx.nt, { op: 'timetable', line: line, from: stn, baseMs: ctx.baseMs, day: day }); };
  var a0 = q('DAY');
  if (!a0 || a0.error || !a0.days || !a0.days.length) return null;
  var out = { line: line, stn: stn, days: [] }, seen = {};
  for (var c = 0; c < a0.days.length; c++) {
    var code = a0.days[c].code, a = code === 'DAY' ? a0 : q(code);
    if (!a || a.error || a.noData || !a.dirs || !a.dirs.length || seen[a.dayCode]) continue;
    seen[a.dayCode] = 1;
    var label = a.dayCode === 'DAY' ? '평일' : a.dayCode === 'SAT' ? '토요일' : '일·공휴일';
    for (var k = 0; k < a.days.length; k++) if (a.days[k].code === a.dayCode) label = a.days[k].label;
    var dirs = [];
    for (var i = 0; i < a.dirs.length; i++) {
      var d = a.dirs[i], n = seoNorm(d.times || []);
      if (!n.length || n[n.length - 1] < 1200 || n[0] > 480) continue;   // 중간 구간만 있는 불완전한 자료(막차가 저녁 8시 전에 끝나는 식)는 잘못된 안내가 되니 뺀다
      var hours = {};
      for (var j = 0; j < n.length; j++) { var h = Math.floor(n[j] / 60); (hours[h] = hours[h] || []).push(n[j] % 60); }
      dirs.push({ dk: d.dk, toward: d.toward || '', first: n[0], last: n[n.length - 1], n: n.length, gap: n.length > 1 ? Math.round((n[n.length - 1] - n[0]) / (n.length - 1)) : 0, hours: hours });
    }
    if (dirs.length) out.days.push({ code: a.dayCode, label: label, dirs: dirs });
  }
  return out.days.length ? out : null;
}

function seoPageHtml(title, desc, path, bodyHtml, camp) {
  var canon = SEO_ORIGIN + path;
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + seoEsc(title) + '</title><meta name="description" content="' + seoEsc(desc) + '"><link rel="canonical" href="' + seoEsc(canon) + '">' +
    '<meta property="og:title" content="' + seoEsc(title) + '"><meta property="og:description" content="' + seoEsc(desc) + '"><meta property="og:type" content="website"><meta property="og:url" content="' + seoEsc(canon) + '">' +
    '<style>:root{color-scheme:light dark}body{margin:0;font:15px/1.7 -apple-system,"Noto Sans KR",sans-serif;background:#fff;color:#1b1b1f}' +
    '@media(prefers-color-scheme:dark){body{background:#121214;color:#e6e6ea}a{color:#8ab4ff}.cta{background:#1d2a44!important}td,th{border-color:#2c2c32!important}}' +
    'main{max-width:760px;margin:0 auto;padding:16px 16px 56px}h1{font-size:22px;margin:8px 0 6px}h2{font-size:17px;margin:26px 0 8px}p{margin:0 0 12px}nav{font-size:13px;margin:0 0 10px}' +
    '.cta{background:#eaf1ff;border-radius:14px;padding:14px 16px;margin:18px 0}.cta a.b{display:inline-block;background:#2F7CF6;color:#fff;text-decoration:none;border-radius:10px;padding:9px 16px;font-weight:600;margin-top:6px}' +
    'table{border-collapse:collapse;width:100%;font-size:14px}td,th{border:1px solid #e1e1e6;padding:5px 8px;text-align:left;vertical-align:top}th{width:64px;white-space:nowrap}' +
    'ul.l{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:6px}ul.l li a{display:block;border:1px solid #cfd3dc;border-radius:8px;padding:4px 10px;text-decoration:none;font-size:14px}.m{color:#777;font-size:13px}</style></head><body><main>' +
    bodyHtml +
    '<div class="cta"><b>내릴 역을 놓치지 않게, 길동무</b><br>서울·인천·경기·제주 지하철·버스 길찾기, 하차 알림, 환승 안내, 실시간 도착을 한 앱에서.<br><a class="b" href="' + seoEsc(seoPlay(camp)) + '">Google Play에서 설치</a></div>' +
    '<p class="m">길동무 · 공개 시간표 기준이며 실제 운행과 다를 수 있어요. <a href="/legal/privacy">개인정보처리방침</a></p></main></body></html>';
}

function seoStationPage(ctx, line, stn) {
  var s = seoStation(ctx, line, stn);
  if (!s) return null;
  var name = seoStn(stn), path = seoUrl(line, stn), order = ctx.order[line] || [], ix = order.indexOf(stn);
  var d0 = s.days[0], first = d0.dirs[0], lastAll = d0.dirs[0];
  var intro = [];
  for (var i = 0; i < d0.dirs.length; i++) { var d = d0.dirs[i]; intro.push((d.toward ? d.toward + ' 방면' : d.dk) + ' 첫차 ' + seoHm2(d.first) + ' · 막차 ' + seoHm2(d.last)); }
  var title = name + ' ' + line + ' 시간표 · 첫차 막차 | 길동무';
  var desc = name + ' ' + line + ' ' + d0.label + ' ' + intro.join(', ') + '. 시간대별 열차 시각과 하차 알림까지 길동무에서.';
  var h = '<nav><a href="/t">지하철 시간표</a> › <a href="' + seoUrl(line) + '">' + seoEsc(line) + '</a> › ' + seoEsc(name) + '</nav>' +
    '<h1>' + seoEsc(name) + ' ' + seoEsc(line) + ' 시간표</h1>' +
    '<p>' + seoEsc(name) + ' ' + seoEsc(line) + '의 ' + seoEsc(d0.label) + ' 시간표예요. ' + seoEsc(intro.join(', ')) + '.</p>';
  for (var di = 0; di < s.days.length; di++) {
    var day = s.days[di];
    h += '<h2>' + seoEsc(day.label) + ' 첫차·막차</h2><table>';
    for (var k = 0; k < day.dirs.length; k++) {
      var dd = day.dirs[k];
      h += '<tr><th>' + seoEsc(dd.toward ? dd.toward + ' 방면' : dd.dk) + '</th><td>첫차 ' + seoHm2(dd.first) + ' · 막차 ' + seoHm2(dd.last) + ' · 하루 ' + dd.n + '회' + (dd.gap ? ' · 평균 ' + dd.gap + '분 간격' : '') + '</td></tr>';
    }
    h += '</table>';
    for (var k2 = 0; k2 < day.dirs.length; k2++) {
      var dr = day.dirs[k2], hs = Object.keys(dr.hours).map(Number).sort(function (a, b) { return a - b; });
      h += '<h2>' + seoEsc(day.label) + ' ' + seoEsc(dr.toward ? dr.toward + ' 방면' : dr.dk) + ' 시간대별</h2><table>';
      for (var q = 0; q < hs.length; q++) { var hh = hs[q]; h += '<tr><th>' + (hh % 24 < 10 ? '0' : '') + (hh % 24) + '시</th><td>' + dr.hours[hh].map(function (m) { return (m < 10 ? '0' : '') + m; }).join(' ') + '</td></tr>'; }
      h += '</table>';
    }
  }
  h += '<h2>자주 묻는 질문</h2><p><b>' + seoEsc(name) + ' ' + seoEsc(line) + ' 막차는 몇 시예요?</b><br>' + seoEsc(d0.label) + ' 기준 ' + seoEsc(intro.join(', ')) + '이에요. 막차 시각은 공개 시간표 기준이라 당일 운행 변경은 반영되지 않을 수 있어요.</p>';
  if (order.length && ix >= 0) {
    var near = [];
    if (ix > 0) near.push(order[ix - 1]);
    if (ix < order.length - 1) near.push(order[ix + 1]);
    h += '<h2>이웃 역</h2><ul class="l">' + near.map(function (n) { return '<li><a href="' + seoUrl(line, n) + '">' + seoEsc(seoStn(n)) + '</a></li>'; }).join('') + '</ul>';
  }
  return seoPageHtml(title, desc, path, h, 'tt');
}

function seoLinePage(ctx, line) {
  var order = ctx.order[line];
  if (!order) return null;
  var items = [];
  for (var i = 0; i < order.length; i++) if (seoStation(ctx, line, order[i])) items.push('<li><a href="' + seoUrl(line, order[i]) + '">' + seoEsc(seoStn(order[i])) + '</a></li>');
  if (!items.length) return null;
  var title = line + ' 시간표 · 역별 첫차 막차 | 길동무';
  var h = '<nav><a href="/t">지하철 시간표</a> › ' + seoEsc(line) + '</nav><h1>' + seoEsc(line) + ' 역별 시간표</h1><p>' + seoEsc(line) + ' ' + items.length + '개 역의 첫차·막차와 시간대별 열차 시각을 볼 수 있어요. 역을 눌러 보세요.</p><ul class="l">' + items.join('') + '</ul>';
  return seoPageHtml(title, line + ' 전체 역의 첫차, 막차, 시간대별 시간표. 하차 알림은 길동무에서.', seoUrl(line), h, 'line');
}

function seoIndexPage(ctx) {
  var lines = Object.keys(ctx.order), items = [];
  for (var i = 0; i < lines.length; i++) items.push('<li><a href="' + seoUrl(lines[i]) + '">' + seoEsc(lines[i]) + '</a></li>');
  var h = '<h1>전국 지하철 시간표 · 첫차 막차</h1><p>서울·인천·경기·부산·대구·광주·대전 지하철 노선별, 역별 시간표예요. 노선을 골라 보세요.</p><ul class="l">' + items.join('') + '</ul>';
  return seoPageHtml('전국 지하철 시간표 · 첫차 막차 | 길동무', '서울·인천·경기·부산·대구·광주·대전 지하철 노선별 역별 시간표와 첫차, 막차. 하차 알림은 길동무에서.', '/t', h, 'index');
}

var _SEO_MAP = null, _SEO_MAP_AT = 0;
function seoSitemap(ctx, nowMs) {
  if (_SEO_MAP && nowMs - _SEO_MAP_AT < 6 * 3600 * 1000) return _SEO_MAP;
  var u = [SEO_ORIGIN + '/t'], lines = Object.keys(ctx.order);
  for (var i = 0; i < lines.length; i++) {
    var any = false;
    for (var j = 0; j < ctx.order[lines[i]].length; j++) if (seoStation(ctx, lines[i], ctx.order[lines[i]][j])) { u.push(SEO_ORIGIN + seoUrl(lines[i], ctx.order[lines[i]][j])); any = true; }
    if (any) u.push(SEO_ORIGIN + seoUrl(lines[i]));
  }
  _SEO_MAP = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + u.map(function (x) { return '<url><loc>' + seoEsc(x) + '</loc></url>'; }).join('\n') + '\n</urlset>\n';
  _SEO_MAP_AT = nowMs;
  return _SEO_MAP;
}

// 경로 하나 → { status, type, body }. path 는 이미 디코드된 경로.
function seoRoute(ctx, path, nowMs) {
  if (path === '/robots.txt') return { status: 200, type: 'text/plain; charset=utf-8', body: 'User-agent: *\nAllow: /t\nAllow: /legal/\nDisallow: /screen/\nDisallow: /ride\nDisallow: /learn/\nDisallow: /route\nDisallow: /next-train\nSitemap: ' + SEO_ORIGIN + '/sitemap.xml\n' };
  if (path === '/sitemap.xml') return { status: 200, type: 'application/xml; charset=utf-8', body: seoSitemap(ctx, nowMs) };
  var seg = path.replace(/\/+$/, '').split('/').filter(function (x) { return x !== ''; });
  var html = null;
  if (seg[0] === 't') {
    if (seg.length === 1) html = seoIndexPage(ctx);
    else if (seg.length === 2) html = seoLinePage(ctx, seg[1]);
    else if (seg.length === 3 && ctx.order[seg[1]] && ctx.order[seg[1]].indexOf(seg[2]) >= 0) html = seoStationPage(ctx, seg[1], seg[2]);
  }
  if (html) return { status: 200, type: 'text/html; charset=utf-8', body: html };
  return { status: 404, type: 'text/html; charset=utf-8', body: seoPageHtml('페이지를 찾을 수 없어요 | 길동무', '', path, '<h1>페이지를 찾을 수 없어요</h1><p><a href="/t">지하철 시간표 보기</a></p>', '404') };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { seoRoute: seoRoute, seoStation: seoStation, seoNorm: seoNorm, seoSitemap: seoSitemap, seoUrl: seoUrl };
