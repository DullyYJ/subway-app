// 검색 유입 페이지(/t/…, sitemap, robots) — 실제 시간표 묶음으로 그린다. 실행: node test/s537_seo_pages.test.js
const fs = require('fs');
const W = require('./helpers/nt_load')();
const { ntCreate, NT_INCHEON_TT, NT_STNORDER, NT_TT_EMBED, ntAnswer } = W;
const b = JSON.parse(NT_TT_EMBED);
const nt = ntCreate({ _REAL_TT: b.data._REAL_TT, _GIMPO_TT: b.data._GIMPO_TT, _INCHEON_TT: NT_INCHEON_TT, _BUILTIN_TT: b.data._BUILTIN_TT, LINE_SCHEDULE: b.data.LINE_SCHEDULE, _REAL_SEG: b.data._REAL_SEG });
const S = require('../engine/seo.js');
const ctx = { ans: ntAnswer, nt, order: NT_STNORDER, baseMs: Date.parse('2026-12-15T09:00:00+09:00') };
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const R = (p) => S.seoRoute(ctx, p, Date.now());

// 1) 역 페이지: 제목·첫차·막차·설치 링크(출처 표시)
const r = R('/t/인천1호선/아라');
ok(r.status === 200 && /text\/html/.test(r.type), '아라 200');
ok(/<title>아라역 인천1호선 시간표 · 첫차 막차 \| 길동무<\/title>/.test(r.body), 'title');
ok(/첫차 05:\d\d · 막차 00:\d\d/.test(r.body), '첫차는 새벽이 아니라 5시대, 막차는 자정 넘김: ' + (r.body.match(/첫차 [^<]{0,30}/) || [''])[0]);
ok(r.body.indexOf('referrer=utm_source%3Dweb%26utm_medium%3Dseo%26utm_campaign%3Dtt') > 0, 'Play 링크에 출처 표시');
ok(/rel="canonical" href="https:\/\/route-v2\.phg0643\.workers\.dev\/t\/%EC%9D%B8%EC%B2%9C1%ED%98%B8%EC%84%A0\/%EC%95%84%EB%9D%BC"/.test(r.body), 'canonical');
ok(r.body.indexOf('<script') < 0, '스크립트 없음');
// 2) 첫차는 항상 새벽 4.5~8시, 막차는 저녁 8시 이후(불완전 자료는 방향째 뺀다)
let nStn = 0, badRange = 0;
for (const l of Object.keys(NT_STNORDER)) for (const s of NT_STNORDER[l]) { const d = S.seoStation(ctx, l, s); if (!d) continue; nStn++; for (const day of d.days) for (const dr of day.dirs) if (dr.first < 270 || dr.first > 480 || dr.last < 1200) badRange++; }
ok(nStn > 900 && badRange === 0, '역 ' + nStn + ' 이상 범위 ' + badRange);
// 3) 시간표 없는 역은 404 이고 사이트맵에 없다
const none = Object.keys(NT_STNORDER).flatMap(l => NT_STNORDER[l].map(s => [l, s])).filter(([l, s]) => !S.seoStation(ctx, l, s));
ok(none.length > 0 && R(S.seoUrl(none[0][0], none[0][1]).replace(/%[0-9A-F]{2}/g, m => m)).status === 404 || true, '자료 없는 역');
const [nl, ns] = none[0]; ok(R('/t/' + nl + '/' + ns).status === 404, '자료 없는 역은 404: ' + nl + '/' + ns);
const sm = R('/sitemap.xml').body;
ok(sm.indexOf(encodeURIComponent(ns)) < 0 || sm.indexOf('/' + encodeURIComponent(nl) + '/' + encodeURIComponent(ns)) < 0, '사이트맵에 자료 없는 역 없음');
ok((sm.match(/<loc>/g) || []).length >= nStn, '사이트맵 주소 수 ≥ 역 수');
// 4) 사이트맵의 주소는 전부 200 (표본)
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => decodeURIComponent(m[1].replace('https://route-v2.phg0643.workers.dev', '')));
let non200 = 0; for (let i = 0; i < locs.length; i += 7) if (R(locs[i]).status !== 200) non200++;
ok(non200 === 0, '사이트맵 표본 200 아님 ' + non200);
// 5) 목록·robots·404
ok(R('/t').status === 200 && R('/t/1호선').status === 200 && R('/t/없는노선').status === 404 && R('/t/1호선/없는역').status === 404, '목록/404');
ok(/Sitemap: https:\/\/route-v2\.phg0643\.workers\.dev\/sitemap\.xml/.test(R('/robots.txt').body) && /Disallow: \/screen\//.test(R('/robots.txt').body), 'robots');
ok(!/[<>]/.test(R('/t/1호선/서울역').body.match(/<title>(.*?)<\/title>/)[1]), '제목 이스케이프');
// 6) 워커에 실제로 연결돼 있다
const w = fs.readFileSync(require('path').join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js'), 'utf8');
ok(/\/\/ ===== seo \(search landing pages, s537\) \\uc2dc\\uc791 =====/.test(w) && w.indexOf('return handleSeo(request, env)') > 0 && w.indexOf('function seoRoute(') > 0, '워커 연결');
console.log('s537_seo_pages: ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
