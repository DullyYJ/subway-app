// s565 (YJ 2026-12-24 "홈 화면에서도 길동무 대화 상대로 선택되어 있는 친구만 애니메이션에서 나와서 홈 화면을 돌아다니고 말풍선으로 말을 걸고 놀다가
//   다시 애니메이션으로 들어가 … 잡고 놓으면 같은 반응 · 밖으로 나온 친구는 박스 안에서 안 보이게 · 꾹 눌러 다 같이 모일 때는 박스로 들어갔다 다시 혼자 나와")
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const hf = R('native', 'shell', 'HomeFriend.java'), core = R('native', 'shell', 'SceneCore.java'), sv = R('native', 'shell', 'ScreenView.java'), a = R('native', 'shell', 'ShellActivity.java');
// 상자(SceneCore)
ok(/!cand\.equals\(outId\) && SceneModel\.D3\.containsKey\(cand\)/.test(core), '나가 있는 친구는 상자에 새로 나오지 않는다');
ok(/public double\[\] popOut\(String id\)/.test(core) && /public boolean popIn\(String id, double xdp\)/.test(core), '상자에서 꺼내기 · 돌려놓기');
ok(/if \(id\.equals\(outId\)\) \{ a\.x = sx; a\.st = "hop"; outId = null;/.test(core) && /h\.queueAt\.add\(380\.0\)/.test(core), '모두 모이는 인사: 나가 있던 친구를 제자리로 불러들인다');
// 홈 화면 연결
ok(/public float\[\] sceneBoxDp\(\)/.test(sv) && /public SceneCore sceneCore\(\)/.test(sv), 'ScreenView: 상자 자리 · 장면');
ok(/"home"\.equals\(ShellCore\.currentTab\(store\)\)/.test(a) && /homeFr\.setFriend\(FriendCore\.pick\(store\.get\(FriendCore\.K_CUR, ""\)/.test(a), '홈에서만 · 고른 대화 상대 친구');
ok(/if \(homeFr != null\) homeFr\.setRunning\(false\);/.test(a) && /friendWalkerSync\(\); homeFriendSync\(\);/.test(a), '앱이 뒤로 가면 상자로 돌려보내고 멈춤 · 탭이 바뀌면 다시 맞춘다');
ok(/FriendActivity\.open\(ShellActivity\.this, name\)/.test(a) && /body\.setTranslationX\(px\)/.test(a), '누르면 친구 대화 · 뽀푸 착지는 홈 화면이 흔들린다');
// 밖의 친구
ok(/core\.popOut\(id\)/.test(hf) && /core\.popIn\(id,/.test(hf), '나올 때 상자에서 빼고 · 들어갈 때 상자에 넣는다');
ok(/if \(hello && isOut\(\) && st != S_DIVE && st != S_HELD\) dive\(box\);/.test(hf) && /if \(!hello\) \{ st = S_IN; nextOut = now \+ 1\.5; \}/.test(hf), '인사가 시작되면 상자로 쏙 · 끝나면 혼자 다시 나온다');
ok(/landK = T != null && T\.land != null \? T\.land : "";/.test(hf) && /HomeFriendCore\.react\(landK/.test(hf) && /haptic\(HomeFriendCore\.haptic\(landK\)\)/.test(hf), '놓으면 엔진이 정한 친구별 착지 연출 · 같은 진동');
ok(/Math\.round\(SceneCore\.LONGPRESS \* 1000\)/.test(hf) && /haptic\("grab"\)/.test(hf), '상자와 같은 꾹 누름(.38초)으로 잡는다');
ok(/T\.say\.values\(\)/.test(hf) && /FriendCore\.hi\(fi\)/.test(hf), '말풍선: 엔진이 준 친구 대사 · 첫인사');
ok(/if \(st != S_ROAM \|\| !hit\.contains\(e\.getX\(\), e\.getY\(\)\)\) return false;/.test(hf), '친구 밖 손가락은 홈 화면이 받는다');
ok(/boolean show = st != S_IN && st != S_HELLO && \(walk != null \|\| staged\);/.test(hf), '상자 안에 있을 때는 밖에 그리지 않는다');
ok(!/Toast/.test(hf), '아래 토스트 없음');
// s566 (YJ "프사도 각 캐릭터들이 원 안에서 움직이게 · 화면으로 나온 친구들의 움직임 프레임이 너무 끊겨 120프레임으로")
const ff = R('native', 'shell', 'FriendFace.java'), fa = R('native', 'shell', 'FriendActivity.java'), fw = R('native', 'shell', 'FriendWalker.java');
ok((fa.match(/new FriendFace\(this, /g) || []).length === 2 && !/new ImageView/.test(fa), '친구 고르기 줄 · 말풍선 옆 프로필 모두 움직이는 얼굴');
ok(/if \(isShown\(\) && getWindowVisibility\(\) == VISIBLE\) \{ if \(face != null\) postInvalidateOnAnimation\(\)/.test(ff), '프로필: 안 보이면 다시 그리지 않는다');
ok(/if \(wantHi\) postInvalidateOnAnimation\(\); else postInvalidateDelayed\(250L\);/.test(hf) && /hooks\.hiRate\(wantHi\)/.test(hf) && /private void winHiRate\(boolean on\)/.test(a) && /public void hiRate\(boolean on\) \{ hiHome = on; applyHi\(\); \}/.test(a), '홈으로 나온 친구: 화면 박자마다 그리고 주사율을 끝까지(120Hz)');
ok(/\(int\) \(\(now \* fps\(\)\) % 16\)/.test(hf) && /postInvalidateOnAnimation\(\);\s+\/\/ s566/.test(fw), '걷는 빠르기는 상자 안과 같은 친구별 fps · 실시간소통 친구도 화면 박자마다');
// s567 (YJ "실시간 소통도 주사율 120프레임으로 올리고, 원 안에 있는 길동무 친구들은 얼굴을 보여 주되, 살아 있는 것처럼")
ok(/hiWalk = show; applyHi\(\);/.test(a) && /private void applyHi\(\) \{ winHiRate\(hiHome \|\| hiWalk\); \}/.test(a) && /hiWalk = false; hiHome = false; applyHi\(\);/.test(a), '실시간소통 친구가 보이는 동안도 120Hz · 앱이 뒤로 가면 원래대로');
ok(/Chars\.file\(id\) \+ "\.webp"/.test(ff) && /FriendCore\.WALK_FACE\[fi\]/.test(ff) && /this\.life\.step\(life\)/.test(ff) && /fs\[frame\]/.test(ff), 's571 프로필: 상자와 같은 걷기 시트 16칸에서 얼굴만 잘라 끊김 없이 돌린다');
ok(/fs\[\(frame \+ 1\) % 16\]/.test(ff) && /IDLE_SPEED = 1\.0;/.test(R('native', 'shell', 'FriendCore.java')) , 's576 프로필: 걷기 1배(친구 fps 그대로) · 다음 칸 겹침으로 끊김 없이');
ok(/onAttachedToWindow[\s\S]{0,600}preferredRefreshRate = best/.test(ff), 's574 프로필 화면도 최대 주사율(120Hz)');
{ const fs0 = require('fs'), dir = path.join(__dirname, '..', 'shell-android', 'app', 'src', 'main', 'assets', 'chars3d', 'face'); let all = true;
  for (const id of ['bbosong', 'chaeng', 'dolsom', 'dudung', 'juksun', 'lovel', 'ppopu', 'sul']) for (const sfx of ['', '_e1', '_e2', '_e3', '_e4']) if (!fs0.existsSync(path.join(dir, id + sfx + '.webp'))) all = false;
  ok(all, 's577 고화질 얼굴 시트: 8명 × (걷기 + 표정 4) = 40장'); }
ok(/"chars3d\/face\/" \+ id \+ "\.webp"/.test(ff) && /BitmapRegionDecoder/.test(ff) && /if \(out == null\) try \{/.test(ff) && /else if \(e > 0 && ex != null/.test(ff), 's577 프로필: 고화질 시트 먼저 · 표정 칸은 미리 한 칸씩 · 없으면 예전 방식 그대로');
{ const hf2 = R('native', 'shell', 'HomeFriend.java');
  ok(/roamWalk\(inf\)/.test(hf2) && /FriendWalker\.point\(wseg\)/.test(hf2) && /stage\.bareWalk\(id, px \/ dp, py \/ dp, dir, rest, walkZ\)/.test(hf2) && /stage\.bareCalm\(id\)/.test(hf2), 's579 홈으로 나온 친구는 무대 AI 대신 실시간소통 친구처럼 홈 화면 전체를 걷고 쉰다(잡기 · 놓기 연출은 무대가)');
  ok(/core\.outId\(\) != null && !hello && idle\) core\.popIn\(core\.outId\(\)/.test(hf2), 's579 상자 안에 있는데 나가 있음 표시가 남으면 되돌린다(고른 친구가 아무 데도 안 보이던 버그)'); }
ok(/static final boolean HOME_FRIEND_OUT = false;/.test(R('native', 'shell', 'ShellActivity.java')) && /boolean show = HOME_FRIEND_OUT && resumed/.test(R('native', 'shell', 'ShellActivity.java')), 's581 홈 화면에서는 친구가 상자 밖으로 나오지 않는다(코드는 그대로 — 켜면 다시)');
ok(/FriendCore\.EXPR_AT\[fi\]\[frame\]/.test(ff) && /new FriendCore\.FaceLife\(/.test(ff) && /Chars\.file\(id \+ "_pose"\)/.test(ff), 's572 프로필: 무작위 표정(깜빡 · 웃음)을 지금 걷기 칸에 맞춘 자리에서 겹친다');
ok(/postInvalidateOnAnimation\(\)/.test(ff) && /new BitmapFactory\.Options\(\)\);/.test(ff), '프로필: 화면 박자마다 · 원본 화질');
// s568 (YJ "캐릭터들이 꾸며져 있으면 똑같이 반영하고 잡았다가 두는 모션도 박스 내부랑 똑같이")
ok(/stage\.startBare\(core\.last\(\), getWidth\(\) \/ dp, getHeight\(\) \/ dp, dp, core\.scale\(\)/.test(hf) && /new SceneCore\(h, scv,/.test(hf), '홈 화면 무대: 상자와 같은 SceneCore · 같은 배율 · 같은 시트 창구');
ok(/if \(st != S_ROAM \|\| !stage\.down\(ex, ey\)\) return false;/.test(hf) && /stage\.move\(ex, ey\)/.test(hf) && /stage\.up\(\);/.test(hf), '무대: 상자와 같은 손가락 처리(꾹 잡기 · 놓기 연출)');
ok(/scv\.begin\(c\); stage\.render\(scv\);/.test(hf), '무대가 그린다(옷 · 하트 · 풍선 · 말풍선까지 상자와 같은 그림)');
ok(/public SceneCore\.Host sceneHost\(\)/.test(sv) && /public SceneCore\.Host host\(\) \{ return body\.sceneHost\(\); \}/.test(a), '시트 창구를 상자(SceneDriver)와 함께 쓴다');
ok(/if \(bare\) bareStep\(dt\);/.test(core) && /if \(bare\) \{ if \(!running\) return;/.test(core), 'SceneCore: 배경 없는 무대(bare) — 차 · 길 · 날씨 없이 친구만');
ok(/if \(stage == null \|\| stage\.error != null\)/.test(hf) && /else popOut\(box\);/.test(hf), '무대를 못 띄우거나 고장 나면 예전 방식으로');
// JVM: 착지 연출 계산
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'hf-'));
const N = (n) => path.join(__dirname, '..', 'native', 'shell', n);
let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out, N('HomeFriendCore.java'), N('SceneHaptics.java'), path.join(__dirname, 'java', 'HomeFriendJvmTest.java')], { encoding: 'utf8', env: Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '' }) });
ok(r.status === 0, 'HomeFriendJvmTest 컴파일 ' + (r.stderr || '').slice(0, 300));
if (r.status === 0) {
  r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', out, 'com.dullyyj.subway.HomeFriendJvmTest'], { encoding: 'utf8', env: Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '' }) });
  ok(r.status === 0 && /ALL OK/.test(r.stdout), 'HomeFriendJvmTest ' + (r.stdout || '').split('\n').filter((l) => /^FAIL/.test(l)).join(' / '));
}
console.log(pass + ' 통과 / ' + fail + ' 실패');
if (fail) process.exit(1);
