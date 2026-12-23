// s552 (YJ 2026-12-23 "테스트 시간을 바꾸자" → 새벽 노선 채우기 시간): 노선쌍 채우기를 낮 13~15시 KST 전용 크론으로.
const fs = require('fs'), path = require('path'), os = require('os');
const src = path.join(__dirname, '..', 'engine', 'route-v2-worker.ascii.js');
const w = fs.readFileSync(src, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
ok(/var LD_PAIRS_CRON = "\*\/5 4-5 \* \* \*";/.test(w), '전용 크론 = UTC 4~5시 5분마다 (KST 13~15시)');
ok(/var KRIC_DERIVE_CRON = "5,15,25,35,45,55 17-18 \* \* \*";/.test(w), 'KRIC 크론은 그대로');
const tmp = path.join(os.tmpdir(), 's552_w_' + process.pid + '.mjs'); fs.copyFileSync(src, tmp);
function kv(init) { const m = new Map(Object.entries(init || {})), log = []; return { log, m, async get(k, t) { log.push('get ' + k); const v = m.has(k) ? m.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; }, async put(k, v) { log.push('put ' + k); m.set(k, String(v)); } }; }
async function run(mod, cron, env) { const ps = []; await mod.default.scheduled({ cron, scheduledTime: Date.now() }, env, { waitUntil(p) { ps.push(p); } }); await Promise.race([Promise.allSettled(ps.slice(1)), new Promise(r => setTimeout(r, 8000))]); }
(async () => {
  const mod = await import(tmp);
  // 1) 낮 전용 크론: 노선쌍 채우기만 하고 기록을 남긴다 (KRIC 는 안 부른다)
  let K = kv(); let dbHits = 0; const DB = { prepare() { dbHits++; return { bind() { return this; }, async run() { return {}; }, async first() { return null; }, async all() { return { results: [] }; } }; } };
  await run(mod, '*/5 4-5 * * *', { ROWS_KV: K, DB });
  ok(K.log.includes('get ldp:cursor') && K.log.includes('put ldp:cursor'), '낮 크론: 노선쌍 채우기 돈다');
  ok(K.log.includes('put ldp:cronat'), '낮 크론: 돈 기록');
  ok(!K.log.some(x => /ldtt/.test(x)) && dbHits === 0, '낮 크론: 시간표 데우기 · KRIC(D1) 안 건드림 (D1 ' + dbHits + ')');
  // 2) 새벽 크론: 36시간 안에 낮 크론이 돌았으면 노선쌍 채우기를 건너뛴다
  K = kv({ 'ldp:cronat': String(Date.now() - 3600e3) });
  await run(mod, '5,15,25,35,45,55 17-18 * * *', { ROWS_KV: K });
  ok(K.log.includes('get ldp:cronat') && !K.log.includes('get ldp:cursor'), '새벽 크론: 낮 크론이 돌고 있으면 건너뜀');
  // 3) 대비책: 낮 크론 기록이 없거나 오래되면 새벽 크론이 예전처럼 한다
  K = kv({ 'ldp:cronat': String(Date.now() - 40 * 3600e3) });
  await run(mod, '*/10 17-18 * * *', { ROWS_KV: K });
  ok(K.log.includes('get ldp:cursor'), '새벽 크론: 낮 크론 기록이 오래되면 예전처럼 채움');
  K = kv();
  await run(mod, '*/10 17-18 * * *', { ROWS_KV: K });
  ok(K.log.includes('get ldp:cursor'), '새벽 크론: 낮 크론 기록이 없으면 예전처럼 채움');
  fs.unlinkSync(tmp);
  console.log(pass + ' 통과 / ' + fail + ' 실패'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL', e && e.stack); process.exit(1); });
