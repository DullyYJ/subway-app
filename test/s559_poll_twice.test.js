// s559 (YJ 2026-12-23) — 오늘의 투표: 처음 커뮤를 열 때만 · 하루 두 번(아침 6~9시 → 12시 결과 · 저녁 5~8시 → 22시 결과) · 고르면 사라지고 결과는 친구 브리핑 알림(그래프 · 비율)
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const w = R('workers', 'src', 'board-writer.js');
const grab = (name) => { const i = w.indexOf('function ' + name + '('); const j = w.indexOf('\n}\n', i); return w.slice(i, j + 2); };
ok(/var POLL_SLOTS = \{ am: \{ open: 6, close: 9, result: 12 \}, pm: \{ open: 17, close: 20, result: 22 \} \};/.test(w), '시간표: 아침 6~9시 → 12시 · 저녁 5~8시 → 22시');
ok(/if \(p\.open === false\) return J\(Object\.assign\(await pollState\(env, p, dk\), \{ ok: false, error: "closed" \}\), 409\);/.test(w), '투표 시간이 아니면 받지 않는다');
ok(/if \(url\.pathname === "\/poll\/result"\) return pollResult\(/.test(w) && /if \(Date\.now\(\) < resultAt - 60e3\) return J\(\{ ok: false, wait: resultAt \}\);/.test(w), '결과는 결과 시각 뒤에만');
ok(/var POLL_SHOW_N = 30;/.test(w) && /showN: total >= POLL_SHOW_N/.test(w) && /\(st\.showN \? "참여 " \+ st\.total \+ "명 · " : ""\)/.test(w), '참여 인원은 실제 표 수 · 30명 안 되면 감추고 비율만');
const pr = grab('pollResult') + grab('pollState') + grab('pollToday');
ok(!/Math\.random|rndInt|800|1200/.test(pr), '표 수를 지어내지 않는다(무작위 인원 없음)');
ok(/숫자를 바꾸거나 지어내지 마라/.test(w) && /"pollbrief:" \+ id/.test(w), '브리핑: 진행 친구가 실제 비율로 · 한 번만 만든다');
// 엔진
const chat = require('../engine/chat.js');
const now = Date.UTC(2026, 11, 24, 0, 0);
const base = { day: '2026-12-24:am', slot: 'am', host: '챙', q: '출근길에 주로 뭐 해요?', opts: ['음악', '유튜브', '잠'], n: [0, 0, 0] };
const has = (p) => chat.chatScreen({ cap: 9, now }, { sel: 'all' }, { g: [], poll: p }).head.some((x) => x.t === 'btnrow');
ok(has(Object.assign({ open: true, mine: -1 }, base)), '투표 시간 · 아직 안 골랐으면 카드');
ok(!has(Object.assign({ open: true, mine: 1 }, base)), '고르면 카드가 사라진다');
ok(!has(Object.assign({ open: false, mine: -1 }, base)), '투표 시간이 지나면 카드 없음');
// 앱
const a = R('native', 'shell', 'ShellActivity.java'), pn = R('native', 'shell', 'PollNotify.java'), man = R('shell-android', 'app', 'src', 'main', 'AndroidManifest.xml');
ok(/id\.equals\(store\.get\(PollNotify\.K_SEEN, ""\)\)\) ChatCore\.pollJson = "";/.test(a) && /chatVisible\(\)\) pollShownId = id;/.test(a) && /private void pollSeenCommit\(\)/.test(a) && /pollSeenCommit\(\);[^\n]*frontScreen = ""; super\.onPause\(\); \}/.test(a), '처음 커뮤니티를 열 때만(떠나면 봤음)');
ok(/PollNotify\.schedule\(ShellActivity\.this, pid, pollLong\(r\.body, "resultAt"\)\)/.test(a) && /store\.put\(PollNotify\.K_MINE \+ pid, String\.valueOf\(fi\)\)/.test(a), '고르면 결과 시각에 알람 · 내 표 기억');
ok(/"\/poll\/result\?id="/.test(pn) && /ShareArt\.poll\(cardMap\(card, mine\)/.test(pn) && /BigPictureStyle\(\)\.bigPicture\(art\)/.test(pn) && /putExtra\("bw_open", "chat"\)/.test(pn), '알림: 친구 브리핑 + 결과 그래프 · 누르면 전체 방');
ok(/if \(o == null\) return;/.test(pn), '결과를 못 받으면 조용히');
ok(/android:name="\.PollNotify"[\s\S]{0,200}com\.dullyyj\.subway\.POLL_RESULT/.test(man), '매니페스트');
console.log(pass + ' 통과 / ' + fail + ' 실패');
if (fail) process.exit(1);
