// s554 (YJ 2026-12-23 "빠진것도 해줘"): 커뮤니티 답글 알림(FCM) · 투표 결과 그림 카드.
const fs = require('fs'), path = require('path');
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const w = R('workers', 'src', 'board-writer.js');
const grab = (name) => { const i = w.indexOf('function ' + name + '('); const j = w.indexOf('\n}\n', i); return (w.slice(i - 6, i) === 'async ' ? 'async ' : '') + w.slice(i, j + 2); };
(async () => {
  // ── 서버: 토큰 맡기기 ──
  const rows = new Map(); let lim = true;
  const DB = { prepare(sql) { const st = { a: [], bind(...a) { st.a = a; return st; }, async run() {
    if (/^INSERT INTO push_reg/.test(sql)) rows.set(st.a[0], { ft: st.a[1], ts: st.a[2] });
    if (/^DELETE FROM push_reg WHERE oh = \?1$/.test(sql)) rows.delete(st.a[0]);
    return {}; }, async first() { const r = rows.get(st.a[0]); return /SELECT ft FROM push_reg/.test(sql) && r ? r : null; } }; return st; } };
  const env = { DB };
  const T = new Function('env0', 'lim0', 'var __name=function(f){return f;}; var _CTX=null; function bwErr(e){return "e";} async function bumpLimit(){ return lim0(); }' +
    grab('ownerHash') + "var _pushReady=false;" + grab('ensurePush') + grab('pushSa') + grab('pushRegHandle') + grab('pushOwner') + grab('usageAddBw') + 'var pushAccess=null;' +
    'return { reg: pushRegHandle, own: pushOwner, oh: ownerHash };')(env, () => lim);
  const req = (b, ip) => ({ json: async () => b, headers: { get: () => ip || '1.2.3.4' } });
  const K = 'a'.repeat(32), FT = 'fT0k3n_abc:DEF-ghi.' + 'x'.repeat(40);
  let r = await (await T.reg(req({ owner_key: K, ft: FT }), env, {})).json();
  const oh = await T.oh(K);
  ok(r.ok && rows.has(oh) && rows.get(oh).ft === FT && ![...rows.keys()].includes(K), '토큰은 글 주인 키의 해시로만 저장(키 원문 없음)');
  ok((await (await T.reg(req({ owner_key: 'short', ft: FT }), env, {})).json()).error === 'owner', '짧은 키 거절');
  ok((await (await T.reg(req({ owner_key: K, ft: 'bad token!' }), env, {})).json()).error === 'ft', '이상한 토큰 거절');
  r = await (await T.reg(req({ owner_key: K, on: 0 }), env, {})).json();
  ok(r.ok && r.off && !rows.has(oh), 'on:0 이면 지운다(알림 끄기)');
  lim = false; ok((await T.reg(req({ owner_key: K, ft: FT }), env, {})).status === 429, 'IP 하루 한도'); lim = true;
  ok((await T.own(env, oh, { k: 'bw', body: 'x' })) === false, '서비스 계정(FCM_SA)이 없으면 보내지 않는다(조용히)');
  // ── 서버: 보내는 때 ──
  ok(/if \(url\.pathname === "\/push\/reg" && req\.method === "POST"\) return pushRegHandle/.test(w), '경로 /push/reg');
  ok(/SELECT owner, title FROM posts WHERE id = \?1[\s\S]{0,400}if \(po && po\.owner && po\.owner !== mine\) pushLater\(env, pushOwner\(env, po\.owner, \{ k: "bw"/.test(w), '내 글에 남이 단 댓글 → 글 주인에게(내가 단 건 빼고)');
  ok(/if \(ownerOf\[g\.post_id\]\) await pushOwner\(env, ownerOf\[g\.post_id\], \{ k: "bw", title: g\.nick \+ "\(길동무 친구\)님이 내 글에 댓글을 남겼어요"/.test(w), '길동무 친구가 이용자 글에 단 댓글도 알림');
  ok(/ownerOf\[g\.post_id\] \? 0 : Math\.floor\(Math\.random\(\) \* SPAN\)/.test(w), '이용자 글에 다는 답은 바로 보인다(알림과 같은 때)');
  ok(/if \(r && r\.first && String\(body\.owner_key \|\| ""\)\.length >= 16\)[\s\S]{0,200}k: "bwc"/.test(w) && /first: usedAi && replies && replies\[0\]/.test(w), '대화 한마디에 길동무 친구가 답하면(AI 답일 때만) 보낸 기기로');
  ok(/var PUSH_PER_HR = 6;/.test(w) && /bumpLimit\(env, "push:" \+ oh\.slice\(0, 24\), Math\.floor\(Date\.now\(\) \/ 36e5\), PUSH_PER_HR\)/.test(w), '한 기기 한 시간 6번까지');
  ok(/DELETE FROM push_reg WHERE oh = \?1 AND ft = \?2/.test(w) && /DELETE FROM push_reg WHERE ts < \?1"\)\.bind\(Date\.now\(\) - 90 \* 864e5\)/.test(w), '죽은 토큰 · 90일 지난 토큰 정리');

  // ── 엔진: 그림 카드 재료 ──
  const chat = require('../engine/chat.js');
  const sc = chat.chatScreen({ cap: 9, now: Date.now() }, { sel: 'all' }, { g: [], poll: { host: '챙', q: '오늘 점심?', opts: ['한식', '분식', '굶어요'], n: [3, 1, 0], mine: 1 } });
  ok(JSON.stringify(sc.info.pcard) === JSON.stringify({ t: '오늘의 투표 · 챙', q: '오늘 점심?', rows: [{ s: '한식', p: 75, on: false }, { s: '분식', p: 25, on: true }, { s: '굶어요', p: 0, on: false }], foot: '참여 4명 · 길동무 커뮤니티 오늘의 투표' }), '카드 재료(info.pcard)는 엔진이 만든다');
  ok(chat.chatScreen({ cap: 9, now: Date.now() }, { sel: 'all' }, { g: [] }).info.pcard === null, '투표 전 · 옛 앱: 카드 없음');

  // ── 앱 ──
  const a = R('native', 'shell', 'ShellActivity.java'), kp = R('native', 'shell', 'KidsPush.java'), sa = R('native', 'shell', 'ShareArt.java'), cc = R('native', 'shell', 'ChatCore.java'), bc = R('native', 'shell', 'BoardCore.java');
  ok(/if \("bw"\.equals\(k\) \|\| "bwc"\.equals\(k\)\) \{ bwShow\(getApplicationContext\(\), d\); return; \}/.test(kp) && /ShellCore\.S_BOARD\.equals\(front\)\) return;/.test(kp) && /ShellCore\.S_CHAT\.equals\(front\)\) return;/.test(kp), '알림: 가족 알림과 따로 · 보고 있는 화면이면 생략');
  ok(/"\/push\/reg"/.test(kp) && /st\.get\(BoardCore\.K_OWNER, ""\)/.test(kp) && /if \("1"\.equals\(st\.get\(K_BWREG, ""\)\)\) bwUpload\(st\);/.test(kp), '토큰 맡기기 · 새 토큰이면 다시');
  ok(/postBg\(BoardCore\.commentBody\(id, fnick, text, owner\(\)\), "\/comment"\); bwPushOn\(\);/.test(a) && /if \(ok\) bwPushOn\(\);/.test(a) && /else bwPushOn\(\);/.test(a) && /reloadChat\(\); bwPushOn\(\); \}/.test(a), '글 · 댓글 · 대화 · 한 줄을 남기면 알림을 켠다');
  ok(/if \("1"\.equals\(store\.get\(KidsPush\.K_BWREG, ""\)\)\) return true;/.test(a), '알림 권한은 그때 묻는다(notifWanted)');
  ok(/private void bwLaunch\(Intent it\)/.test(a) && (a.match(/bwLaunch\((it|getIntent\(\))\);/g) || []).length === 2, '알림을 누르면 게시판 · 대화로');
  ok(/frontScreen = resumed && slots\.length > 0/.test(a) && /onPause\(\) \{ resumed = false;[^\n]*frontScreen = ""; super\.onPause\(\); \}/.test(a), '앞 화면 표시');
  ok(/ChatCore\.sendBody\(me, text, line, owner\(\)\)/.test(a) && /public static String sendBody\(String nick, String text, String line, String ownerKey\)/.test(cc) && /public static String commentBody\(String id, String nick, String text, String ownerKey\)/.test(bc), '본문에 글 주인 키(예전 본문 만들기는 그대로)');
  ok(/static Bitmap poll\(java\.util\.Map<String, Object> c, int\[\] pal\)/.test(sa) && /ShareArt\.poll\(fcard, pal\)/.test(a) && /send\.setType\("image\/png"\); send\.putExtra\(Intent\.EXTRA_STREAM, fu\)/.test(a), '투표 결과: 그림 카드 + 글');
  console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
})().catch((e) => { console.log('  FAIL', e && e.stack); process.exit(1); });
