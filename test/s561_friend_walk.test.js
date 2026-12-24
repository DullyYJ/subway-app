// s561 (YJ 2026-12-24) — [길동무 친구] 칩 숨김 · 실시간소통 화면을 돌아다니는 친구(누르면 대화) · 친구마다 대화 화면 테마
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const cc = require('../engine/cchips.js');
ok(cc.cchipsScreen({ cap: 9 }, { mode: 'chat', fr: 1 }).head[0].items.every((i) => i.act.v !== 'cc.friend'), '칩 숨김(새 앱이어도)');
const a = R('native', 'shell', 'ShellActivity.java'), fw = R('native', 'shell', 'FriendWalker.java'), fa = R('native', 'shell', 'FriendActivity.java'), fc = R('native', 'shell', 'FriendCore.java');
ok(/"community"\.equals\(ShellCore\.currentTab\(store\)\)\s*&& slots\.length > 0 && ShellCore\.S_CHAT\.equals\(slots\[slots\.length - 1\]\)/.test(a) && /!kbEdit && guideOn == null/.test(a), '실시간소통이 앞에 있을 때만(키보드 · 설명 중엔 쉼)');
ok(/FriendActivity\.open\(ShellActivity\.this, walker\.friendName\(\)\)/.test(a) && /walker\.setFriend\(FriendCore\.pick\(store\.get\(FriendCore\.K_CUR, ""\)/.test(a), '고른 친구 · 누르면 그 친구와 대화');
ok(/main\.removeCallbacks\(walkerTick\); if \(walker != null\) walker\.setRunning\(false\);/.test(a), '앱이 뒤로 가면 멈춤');
ok(/if \(e\.getActionMasked\(\) == MotionEvent\.ACTION_DOWN\) return hit\.contains/.test(fw) && /if \(!running \|\| walker == null\) return false;|if \(!running \|\| walk == null\) return false;/.test(fw), '캐릭터 밖 터치는 아래 화면으로');
ok(/chars3d\/" \+ Chars\.file\(key\)/.test(fw) && /\(ms \* fps \/ 1000L\) % 16L/.test(fw) && !/Math\.random|new Random/.test(fw), '걷기 시트 16칸 · 시각으로만 움직임');
ok(/themeOf\(i\); applyTheme\(\);/.test(fa) && /new DecoBg\(cBg, cDeco, FriendCore\.DECO\[cur\], cur, dpr\)/.test(fa) && !/pal\[ScreenView/.test(fa), '대화 화면: 친구마다 색 · 무늬');
['daisy', 'bubble', 'paw', 'pebble', 'leaf', 'star', 'heart'].forEach((k) => ok(fa.indexOf('case "' + k + '"') >= 0 && fc.indexOf('"' + k + '"') >= 0, '무늬: ' + k));
// s562 (YJ "아니 그냥 친구가 실시간소통 화면 전체를 돌아다니게 해줘")
ok(/walker\.setArea\(topPx, foot - 74f \* dpr\)/.test(a) && /float topPx = Math\.max\(0f, sbh - rl0\[1\]\) \+ 64f \* dpr;/.test(a), '화면 전체 — 상태줄 아래 ~ 입력줄 위');
ok(/static float\[\] point\(int k\)/.test(fw) && /float foot = top \+ v \* spanY;/.test(fw) && /float x = margin \+ u \* spanX;/.test(fw), '가로 · 세로 이곳저곳(번호로 정한 곳)');
ok(/boolean resting = ms >= walkEnd;/.test(fw) && /restMs\(seg \+ 1\)/.test(fw), '닿으면 잠깐 앉아 쉰다');
// s564 (YJ "남은 대화 제한은 없애줘")
ok(fa.indexOf('오늘 남은 대화') < 0 && /store\.put\(FriendCore\.K_LEFT, ""\);/.test(fa), '친구 대화: 남은 횟수 안 보임 · 예전 값 지움');
{ const fw2 = require('fs').readFileSync(require('path').join(__dirname, '..', 'native', 'shell', 'FriendWalker.java'), 'utf8');
  ok(/SceneCore\.WEAR_HOOK/.test(fw2) && /wh\.draw\(wcv, wa, rest \? 1 : 0, idx, dst\.left, dst\.top, size \/ 256\.0\)/.test(fw2) && /wh\.nh\(id, false\)/.test(fw2), 's578 돌아다니는 친구도 길동무 패밀리에서 꾸민 옷을 입는다(걷기 · 앉기 칸 · 두덩 새 모자)'); }

console.log(pass + ' 통과 / ' + fail + ' 실패');
if (fail) process.exit(1);
