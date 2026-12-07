// s502 게시판 워커(board-writer) 보안 시험 — 실행: node test/board_security.test.js
//   ① 댓글도 글처럼 링크 · 전화번호를 거르고 IP별 시간당 한도(COMMENT_PER_IP_HR)가 있다
//   ② 소통방(/lroom) · 반응(/react)도 링크 · 전화번호를 거른다
//   ③ 관리 경로는 머리글(X-Admin-Token)로도 열리고(옛 ?token= 호환) · 틀리거나 토큰이 없으면 401
//   ④ 서버 내부 오류 글(DB · SQL)은 응답에 나가지 않는다(server-error)
const fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const root = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bws-'));
const load = async () => { const f = path.join(tmp, 'bw-' + Math.random().toString(36).slice(2) + '.mjs'); fs.writeFileSync(f, fs.readFileSync(path.join(root, 'workers/src/board-writer.js'), 'utf8')); return (await import(pathToFileURL(f).href)).default; };
// 아주 작은 가짜 D1: 제한표(react_rl)는 셈을 하고, comments 는 넣기만, 그 밖은 빈 답
function mkDb(opt) {
  const rl = new Map(), ins = [];
  const db = {
    ins,
    prepare: sql => {
      const run = async (a) => {
        if (opt && opt.boom && /INSERT INTO comments/.test(sql)) throw new Error('D1_ERROR: no such column: secret_col SQLITE_ERROR');
        if (/INSERT INTO react_rl/.test(sql)) { const k = a[0] + '|' + a[1]; rl.set(k, (rl.get(k) || 0) + 1); }
        if (/INSERT INTO comments/.test(sql)) ins.push(a);
        return { meta: { last_row_id: ins.length } };
      };
      const first = async (a) => {
        if (/SELECT n FROM react_rl/.test(sql)) return { n: rl.get(a[0] + '|' + a[1]) || 0 };
        return null;
      };
      const all = async () => {
        if (/pragma_table_info\('comments'\)/.test(sql)) return { results: ['id', 'post_id', 'nick', 'body', 'ts'].map(name => ({ name })) };
        return { results: [] };
      };
      return { bind: (...a) => ({ run: () => run(a), first: () => first(a), all: () => all(a) }), run: () => run([]), first: () => first([]), all: () => all([]) };
    },
    batch: async () => []
  };
  return db;
}
(async () => {
  const ctx = { waitUntil() { } };
  const post = (w, env, p, body, hdr) => w.fetch(new Request('https://w' + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' }, hdr || {}), body: JSON.stringify(body) }), env, ctx).then(async r => ({ status: r.status, j: await r.json() }));
  const get = (w, env, p, hdr) => w.fetch(new Request('https://w' + p, { headers: hdr || {} }), env, ctx).then(async r => ({ status: r.status, j: await r.json() }));
  const src = fs.readFileSync(path.join(root, 'workers/src/board-writer.js'), 'utf8');

  // ① 댓글: 링크 · 전화번호 · 시간당 한도
  {
    const w = await load(), env = { DB: mkDb() };
    for (const bad of ['여기로 오세요 https://spam.example', 'bit.ly/abc 클릭', '문의 010-1234-5678', 'cheap-pills.shop 에서']) {
      const r = await post(w, env, '/comment', { post_id: 1, nick: '나', body: bad });
      ok(r.status === 400 && /링크·전화번호/.test(r.j.error), '댓글 걸름: ' + bad);
    }
    const r1 = await post(w, env, '/comment', { post_id: 1, nick: '나', body: '오늘 2호선 좀 붐비네요' });
    ok(r1.status === 200 && r1.j.ok, '평범한 댓글은 그대로 ' + JSON.stringify(r1.j));
    const m = /var COMMENT_PER_IP_HR = (\d+)/.exec(src); const cap = m ? +m[1] : 0;
    ok(cap >= 5 && cap <= 60, '댓글 시간당 한도 ' + cap);
    let last = null; for (let i = 0; i < cap + 2; i++) last = await post(w, env, '/comment', { post_id: 1, nick: '나', body: '댓글 ' + i });
    ok(last.status === 429, '한도를 넘으면 429');
    const other = await post(w, env, '/comment', { post_id: 1, nick: '나', body: '다른 사람' }, { 'CF-Connecting-IP': '5.6.7.8' });
    ok(other.status === 200, '다른 IP 는 막히지 않는다');
    ok(!env.DB.ins.some(a => JSON.stringify(a).includes('1.2.3.4')), 'IP 원문은 저장하지 않는다');
  }
  // ② 소통방 · 반응: 링크 · 전화번호
  {
    const w = await load(), env = { DB: mkDb() };
    const r = await post(w, env, '/lroom', { line: '2호선', nick: '나', text: '오픈채팅 open.kakao.com/o/xyz' });
    ok(r.status === 400 && r.j.error === 'filtered', '소통방 링크 거름');
    const r2 = await post(w, env, '/react', { nick: '나', text: '연락 010 9876 5432' });
    ok(r2.status === 400 && r2.j.error === 'filtered', '반응 전화번호 거름');
    ok(/LR_KINDS_OK|lrAllowed/.test(src), '소통방 한도(lrAllowed)는 그대로');
  }
  // ③ 관리 경로
  {
    const w = await load(), env = { DB: mkDb(), ADMIN_TOKEN: 'adm-secret-1234567890' };
    ok((await get(w, env, '/reports')).status === 401, '토큰 없으면 401');
    ok((await get(w, env, '/reports', { 'X-Admin-Token': 'wrong-secret-12345678' })).status === 401, '틀린 머리글 401');
    ok((await get(w, env, '/reports', { 'X-Admin-Token': 'adm-secret-1234567890' })).status === 200, '맞는 머리글 200');
    ok((await get(w, env, '/reports?token=adm-secret-1234567890')).status === 200, '옛 ?token= 도 열린다(호환)');
    const w2 = await load(), env2 = { DB: mkDb() };
    ok((await get(w2, env2, '/reports?token=')).status === 401 && (await get(w2, env2, '/reports', { 'X-Admin-Token': '' })).status === 401, 'ADMIN_TOKEN 이 없으면 늘 닫힘');
    ok(/d \|= want\.charCodeAt\(i\) \^ got\.charCodeAt\(i\)/.test(src), '시간이 일정한 비교');
  }
  // ④ 오류 글 숨김
  {
    const w = await load(), env = { DB: mkDb({ boom: true }) };
    const r = await post(w, env, '/comment', { post_id: 1, nick: '나', body: '안녕하세요' });
    ok(r.status === 500 && r.j.error === 'server-error' && !JSON.stringify(r.j).includes('secret_col'), '500 응답에 DB 오류 글이 없다 ' + JSON.stringify(r.j));
    ok(!/JSON\.stringify\(\{ ok: false, error: e\.message/.test(src) && !/J\(\{ ok: false, error: e\.message/.test(src) && !/"서버 오류: " \+ e\.message/.test(src), '원본에 e.message 를 응답으로 내보내는 곳이 없다');
  }
  // ⑤ 배포본(guarded)이 원본과 맞다
  {
    const g = fs.readFileSync(path.join(root, 'workers/guarded/board-writer.js'), 'utf8');
    ok(g.includes('COMMENT_PER_IP_HR') && g.includes('X-Admin-Token') && /GUARD BEGIN/.test(g), 'guarded/board-writer.js 에 보강이 들어 있다(node tools/guard-wrap.js)');
  }
  console.log(`\nboard_security: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL', e && e.stack); process.exit(1); });
