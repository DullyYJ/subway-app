// s515 지연 학습 엔진 시험 — learnExtract(구간 뽑기) · learnCorr(보정값) · 워커 연결(/learn/ride · /learn/stats, 가짜 D1)
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = p => path.join(__dirname, '..', p);
const { learnExtract, learnCorr } = require('../engine/learn');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };

const T0 = Date.UTC(2026, 11, 9, 22, 0, 0);      // 한국 2026-12-10(목) 07:00
const node = (n, l, b, p) => ({ n, l, b: b ? 1 : 0, s: b ? 0 : 1, p });
const body = {
  v: 1, cap: 23, tz: 540,
  nodes: [{ n: '', l: '', p: null }, node('대성베르힐', '75', 1, 420), node('호반써밋', '75', 1, 421), node('외국어마을', '75', 1, 423), node('아라역', '75', 1, 428),
    node('아라', '인천1호선', 0, 432), node('계양', '인천1호선', 0, 436)],
  passes: [{ i: 1, ms: T0, src: 'board' }, { i: 2, ms: T0 + 90000, src: 'gps' }, { i: 3, ms: T0 + 240000, src: 'table' }, { i: 4, ms: T0 + 600000, src: 'gps' },
    { i: 5, ms: T0 + 780000, src: 'realboard' }, { i: 6, ms: T0 + 1020000, src: 'gps' }]
};
const ex = learnExtract(body, T0 + 1100000);
ok(ex.ok && ex.segs.length === 3, '구간 3개(75 둘 · 인천1호선 하나 — 시각표 값(table)은 건너뛰고 · 갈아타는 칸은 잇지 않는다) ' + JSON.stringify(ex.segs));
const s0 = ex.segs[0], s1 = ex.segs[1], s2 = ex.segs[2];
ok(s0.line === '75' && s0.mode === 'b' && s0.a === '대성베르힐' && s0.b === '호반써밋' && s0.plan === 1 && s0.act === 1.5 && s0.dt === 0 && s0.hr === 7, '첫 구간: 계획 1분 · 실제 1.5분 · 평일 7시');
ok(s1.a === '호반써밋' && s1.b === '아라역' && s1.plan === 7 && s1.act === 8.5, '사이 칸(외국어마을)에 기록이 없으면 건너 이어 잰다');
ok(s2.line === '인천1호선' && s2.mode === 's' && s2.plan === 4 && s2.act === 4, '지하철 구간');
ok(!learnExtract({ nodes: body.nodes, passes: [{ i: 1, ms: T0, src: 'gps' }, { i: 2, ms: T0 + 3600000, src: 'gps' }] }, T0 + 4e6).segs.length, '말이 안 되는 시간(계획 1분 · 실제 60분)은 버린다');
ok(!learnExtract({ nodes: body.nodes, passes: [{ i: 1, ms: T0 + 9e9, src: 'gps' }, { i: 2, ms: T0 + 9e9 + 60000, src: 'gps' }] }, T0).segs.length, '앞날 기록은 버린다');
ok(!learnExtract(null).ok && !learnExtract({ nodes: [], passes: [] }).ok, '빈 본문');
{ const sat = learnExtract({ nodes: body.nodes, passes: [{ i: 1, ms: Date.UTC(2026, 11, 12, 1, 0), src: 'gps' }, { i: 2, ms: Date.UTC(2026, 11, 12, 1, 1), src: 'gps' }] }, Date.UTC(2026, 11, 12, 2, 0));
  ok(sat.segs.length === 1 && sat.segs[0].dt === 1 && sat.segs[0].hr === 10, '토요일 10시 ' + JSON.stringify(sat.segs)); }
ok(learnCorr({ n: 2, sp: 10, sa: 14 }) === null, '기록이 3번보다 적으면 보정하지 않는다');
{ const c = learnCorr({ n: 4, sp: 20, sa: 26 }); ok(c && c.ratio === 1.3 && c.avgMin === 1.5, '보정값: 1.3배 · 평균 1.5분 늦음 ' + JSON.stringify(c)); }
ok(learnCorr({ n: 5, sp: 10, sa: 100 }).ratio === 2.5, '보정은 최대 2.5배');

// 워커 연결부 — 가짜 D1 로 저장 · 합산 · 통계
(async () => {
  const src = fs.readFileSync(R('engine/learn.js'), 'utf8').replace(/if \(typeof module[\s\S]*$/, '') + '\n' + fs.readFileSync(R('engine/learn-worker.js'), 'utf8');
  const rows = {}, days = {};
  const DB = {
    prepare(sql) {
      const st = { sql, args: [], bind(...a) { st.args = a; return st; },
        async run() { return {}; },
        async first() { if (/COUNT\(\*\)/.test(sql)) { const v = Object.values(rows); return { rows: v.length, segs: v.reduce((a, r) => a + r.n, 0) }; } return null; },
        async all() { if (/FROM learn_day/.test(sql)) return { results: Object.values(days) }; if (/FROM learn_seg/.test(sql)) return { results: Object.values(rows).sort((a, b) => b.n - a.n) }; return { results: [] }; } };
      return st;
    },
    async batch(sts) {
      for (const st of sts) {
        if (/INSERT INTO learn_seg/.test(st.sql)) { const [line, mode, a, b, dt, hr, sp, sa, sd2, ts] = st.args, k = [line, a, b, dt, hr].join('|'); const r = rows[k] || (rows[k] = { line, mode, a, b, dt, hr, n: 0, sp: 0, sa: 0, sd2: 0 }); r.n++; r.sp += sp; r.sa += sa; r.sd2 += sd2; r.ts = ts; }
        if (/INSERT INTO learn_day/.test(st.sql)) { const [day, segs] = st.args; const d = days[day] || (days[day] = { day, trips: 0, segs: 0 }); d.trips++; d.segs += segs; }
      }
    }
  };
  const ctx = { ENGINE_VERSION: 'test', Response, Date: class extends Date { static now() { return T0 + 1100000; } }, JSON, Math, String, Number, Array, Object, isFinite };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const req = (b, ip) => new Request('https://x/learn/ride', { method: 'POST', body: JSON.stringify(b), headers: ip ? { 'CF-Connecting-IP': ip } : {} });
  const r1 = await (await ctx.handleLearnRide(req(body, '1.1.1.1'), { DB })).json();
  ok(r1.ok && r1.n === 3 && Object.keys(rows).length === 3, '저장 ' + JSON.stringify(r1));
  const r2 = await ctx.handleLearnRide(req(body, '1.1.1.1'), { DB });
  ok(r2.status === 429, '같은 기기가 20초 안에 또 보내면 막는다');
  for (const ip of ['2.2.2.2', '3.3.3.3']) await ctx.handleLearnRide(req(body, ip), { DB });
  const k0 = Object.keys(rows).find(k => k.startsWith('75|대성베르힐'));
  ok(rows[k0].n === 3 && rows[k0].sp === 3 && rows[k0].sa === 4.5, '같은 구간 · 요일 · 시간대는 합친다 ' + JSON.stringify(rows[k0]));
  const st = await (await ctx.handleLearnStats(new Request('https://x/learn/stats'), { DB })).json();
  ok(st.ok && st.rows === 3 && st.segs === 9 && st.days[0].trips === 3 && st.top[0].n === 3 && st.top.some(t => t.a === '대성베르힐' && t.avgMin === 0.5 && t.ratio === 1.5), '통계 ' + JSON.stringify(st).slice(0, 400));
  const bad = await (await ctx.handleLearnRide(new Request('https://x/learn/ride', { method: 'POST', body: '{x' }), { DB })).json();
  ok(bad.ok === false && bad.error === 'bad-json', '깨진 본문');
  const ascii = fs.readFileSync(R('engine/route-v2-worker.ascii.js'), 'utf8');
  ok(/function learnExtract\(body, now\)/.test(ascii) && /url\.pathname === "\/learn\/ride"\) return handleLearnRide\(request, env\)/.test(ascii) && /url\.pathname === "\/learn\/stats"\) return handleLearnStats\(request, env\)/.test(ascii), '워커 내장 사본 · 길 연결');
  const svc = fs.readFileSync(R('native/shell/RideService.java'), 'utf8');
  ok(/if \("arrive"\.equals\(reason\) \|\| "user"\.equals\(reason\)\) learnSend\(core\);/.test(svc) && /K_RIDELOG_OFF, "0"\)\)\) return;/.test(svc) && /"\/learn\/ride"/.test(svc), '앱: 도착 · 사용자 종료 때 한 번(익명 이용 통계가 꺼져 있으면 안 보냄)');
  console.log(fail ? ('learn_engine: ' + pass + ' pass, ' + fail + ' FAIL') : ('learn_engine: ' + pass + ' pass, 0 fail'));
  process.exit(fail ? 1 : 0);
})();
