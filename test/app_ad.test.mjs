// s501 시험 — 시작 화면 직접 광고(GET /app-ad). 사용: node test/app_ad.test.mjs [엔진.js]
//   (YJ: "업데이트 없이 앱 켤 때 광고 나오게 — 지금은 없지만 미래를 위해 직접광고 방식 기능을 미리 넣어두자")
//   · 설정(KV 'app-ad')이 없거나 비면 광고 없음 · 끝난 · 잘못된 칸은 거른다 · 한국 날짜 · Worker 연결부가 KV 를 읽어 같은 답을 준다
import fs from 'fs'; import os from 'os'; import path from 'path'; import assert from 'assert'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const E = require('../engine/app-ad.js');
let pass = 0, fail = 0;
const t = async (n, f) => { try { await f(); pass++; console.log('  ok  ', n); } catch (e) { fail++; console.log('  FAIL', n, '\n       ', e && e.message); } };
const NOW = Date.UTC(2026, 11, 7, 3, 0);            // 2026-12-07 12:00 KST
const base = { id: 'kakao-2612', img: 'https://cdn.example.com/a.jpg', link: 'https://gift.example.com/x?y=1', from: '2026-12-01', to: '2026-12-31' };

await t('설정 없음 · 빈 설정 · 전체 off → 광고 없음', () => {
  for (const c of [null, undefined, {}, { ads: [] }, { ads: 'x' }, { off: true, ads: [base] }]) assert.deepStrictEqual(E.adPlan(c, NOW, 'gdm'), { v: 1, ads: [] });
});
await t('정상 광고: 기본값(cap 3 · 흰 바탕 · 비중 1) · 한국 날짜(to 는 그날 끝까지)', () => {
  const r = E.adPlan({ ads: [base] }, NOW, 'gdm');
  assert.strictEqual(r.ads.length, 1);
  const a = r.ads[0];
  assert.deepStrictEqual([a.id, a.img, a.link, a.cap, a.bg, a.w], [base.id, base.img, base.link, 3, '#FFFFFF', 1]);
  assert.strictEqual(a.from, Date.UTC(2026, 10, 30, 15, 0));          // 12-01 00:00 KST
  assert.strictEqual(a.to, Date.UTC(2026, 11, 31, 15, 0));            // 12-31 24:00 KST
});
await t('끝난 광고 · to 없음 · from ≥ to · 날짜 틀림은 뺀다 · 아직 시작 전은 보낸다(미리 받아 둔다)', () => {
  const bad = [Object.assign({}, base, { to: '2026-12-06' }), Object.assign({}, base, { to: undefined }), Object.assign({}, base, { from: '2026-12-31T10:00', to: '2026-12-31T09:00' }), Object.assign({}, base, { to: '2026-13-01' }), Object.assign({}, base, { from: 'tomorrow' })];
  for (const b of bad) assert.strictEqual(E.adPlan({ ads: [b] }, NOW, 'gdm').ads.length, 0, JSON.stringify(b));
  assert.strictEqual(E.adPlan({ ads: [Object.assign({}, base, { to: '2026-12-07' })] }, NOW, 'gdm').ads.length, 1, '오늘 끝나는 광고는 오늘 자정까지');
  assert.strictEqual(E.adPlan({ ads: [Object.assign({}, base, { from: '2026-12-20' })] }, NOW, 'gdm').ads.length, 1);
  assert.strictEqual(E.adPlan({ ads: [Object.assign({}, base, { to: '2026-12-07T11:59' })] }, NOW, 'gdm').ads.length, 0, '한국 시각 11:59 끝 = 이미 끝');
});
await t('주소는 https 만 · 링크가 틀리면 광고째 뺀다 · 링크 없으면 그림만', () => {
  for (const img of ['http://x.com/a.jpg', 'javascript:alert(1)', 'https://x.com/a b.jpg', 'https://x.com/"a', '', 7]) assert.strictEqual(E.adPlan({ ads: [Object.assign({}, base, { img })] }, NOW).ads.length, 0, String(img));
  assert.strictEqual(E.adPlan({ ads: [Object.assign({}, base, { link: 'intent://x' })] }, NOW).ads.length, 0);
  const r = E.adPlan({ ads: [Object.assign({}, base, { link: '' })] }, NOW).ads;
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].link, '');
});
await t('id 다듬기 · cap/비중/바탕 범위 · 광고별 off · 앱 고르기 · 최대 5개', () => {
  const r = E.adPlan({ ads: [Object.assign({}, base, { id: '../카카오 x/1', cap: 99, w: 50, bg: '#ffe100' })] }, NOW).ads[0];
  assert.deepStrictEqual([r.id, r.cap, r.w, r.bg], ['..x1', 20, 10, '#FFE100']);
  assert.deepStrictEqual(E.adPlan({ ads: [Object.assign({}, base, { cap: 0, bg: 'red', w: 0 })] }, NOW).ads.map(a => [a.cap, a.bg, a.w]), [[0, '#FFFFFF', 1]]);
  assert.strictEqual(E.adPlan({ ads: [Object.assign({}, base, { id: '한글' })] }, NOW).ads.length, 0, '남는 글자가 없으면 뺀다');
  assert.strictEqual(E.adPlan({ ads: [Object.assign({}, base, { off: true })] }, NOW).ads.length, 0);
  assert.strictEqual(E.adPlan({ ads: [Object.assign({}, base, { app: 'family' })] }, NOW, 'gdm').ads.length, 0);
  assert.strictEqual(E.adPlan({ ads: [Object.assign({}, base, { app: ['gdm', 'family'] })] }, NOW, 'family').ads.length, 1);
  assert.strictEqual(E.adPlan({ ads: Array.from({ length: 9 }, (_, i) => Object.assign({}, base, { id: 'a' + i })) }, NOW).ads.length, E.AD_MAX);
});

// Worker: 모듈 복사본이 같고 · /app-ad 가 KV 'app-ad' 를 읽어 답한다
const file = process.argv[2] || new URL('../engine/route-v2-worker.ascii.js', import.meta.url).pathname;
const src = fs.readFileSync(file, 'utf8');
await t('Worker: 모듈 복사본이 engine/app-ad.js 와 같고(ASCII) · 경로가 붙어 있다', () => {
  const esc = (s) => { let o = ''; for (const ch of s) { const c = ch.codePointAt(0); o += c < 128 ? ch : '\\u' + c.toString(16).padStart(4, '0'); } return o; };
  const m = fs.readFileSync(new URL('../engine/app-ad.js', import.meta.url), 'utf8');
  const body = esc(m.slice(0, m.lastIndexOf('if (typeof module')).replace(/^'use strict';\n/m, ''));
  assert.ok(src.includes(body), '모듈 본문이 다르다 — node tools/engine/sync-module.js engine/app-ad.js');
  assert.ok(src.includes('if (url.pathname === "/app-ad") return handleAppAd(request, env);'));
});
const i = src.lastIndexOf('export {');
const tmp = path.join(os.tmpdir(), 'appad_' + process.pid + '.mjs');
fs.writeFileSync(tmp, src.slice(0, i) + 'export { handleAppAd };\n');
const M = await import(tmp); fs.unlinkSync(tmp);
const kv = (v, boom) => ({ ROWS_KV: { get: async (k, o) => { if (boom) throw new Error('kv down'); assert.strictEqual(k, 'app-ad'); assert.strictEqual(o.type, 'json'); return v; } } });
await t('Worker /app-ad: 열쇠 없음 · KV 고장 · 바인딩 없음 → 빈 광고(200)', async () => {
  for (const env of [kv(null), kv(null, true), {}, undefined]) {
    const r = await M.handleAppAd(new Request('https://w.dev/app-ad?app=gdm'), env);
    assert.strictEqual(r.status, 200); assert.deepStrictEqual(await r.json(), { v: 1, ads: [] });
    assert.ok(/max-age=300/.test(r.headers.get('Cache-Control')));
  }
});
await t('Worker /app-ad: 설정을 adPlan 으로 걸러 준다 · GET 만', async () => {
  const far = Object.assign({}, base, { to: '2099-12-31' });
  const r = await M.handleAppAd(new Request('https://w.dev/app-ad'), kv({ ads: [far, Object.assign({}, base, { id: 'old', to: '2020-01-01' })] }));
  const j = await r.json();
  assert.deepStrictEqual(j.ads.map(a => a.id), ['kakao-2612']);
  assert.strictEqual((await M.handleAppAd(new Request('https://w.dev/app-ad', { method: 'POST', body: '{}' }), kv(null))).status, 405);
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
