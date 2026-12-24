// s580 길동무영상(YJ 2026-12-24 "뉴스와 설정 사이에 길동무영상이라고 만들어서 유투브 영상도 스와이프로 골라서 재생할 수 있게 해줘")
//   ① 엔진: f.vid 일 때만 뉴스와 설정 사이에 칩 ② 앱: 방식 vid · 칸 S_VID · 본문 위 VideoPane ③ VideoCore JVM 시험
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const R = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const E = require('../engine/cchips.js');
{
  const it = E.cchipsScreen({ cap: 6 }, { mode: 'vid', vid: 1 }).head[0].items.map(x => x.label);
  ok(it.join('|') === '🔴실시간소통|게시판|📰뉴스|길동무영상|⚙️설정', '칩 순서: 뉴스와 설정 사이에 길동무영상 ' + it.join('|'));
}
const sc = R('native', 'shell', 'ShellCore.java'), sa = R('native', 'shell', 'ShellActivity.java'), vp = R('native', 'shell', 'VideoPane.java');
ok(/MODES = \{ "chat", "board", "news", "vid", "set" \}/.test(sc) && /\\"vid\\":1/.test(sc) && /"vid"\.equals\(m\) \? S_VID/.test(sc), '앱: 방식 vid · 칩 줄 요청에 vid · 칸 S_VID');
ok(/ShellCore\.S_VID\.equals\(screen\)/.test(sa) && /vidPane\.setRunning\(show\)/.test(sa) && /if \(vidPane != null\) vidPane\.setRunning\(false\)/.test(sa), '앱: 본문 위에 VideoPane · 앱이 뒤로 가면 멈춤');
ok(/onInterceptTouchEvent/.test(vp) && /VideoCore\.settle/.test(vp) && /loadDataWithBaseURL\("https:\/\/www\.youtube\.com"/.test(vp) && /setMediaPlaybackRequiresUserGesture\(false\)/.test(vp) && /VideoCore\.watch/.test(vp), '화면: 위아래로 넘기기 · 유튜브 공식 플레이어로 바로 재생 · 유튜브에서 보기');
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'vid-'));
  let r = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out, path.join(__dirname, '..', 'native', 'shell', 'VideoCore.java'), path.join(__dirname, 'java', 'VideoJvmTest.java')], { encoding: 'utf8' });
  ok(r.status === 0, 'VideoCore 컴파일 ' + (r.stderr || '').slice(0, 400));
  if (r.status === 0) {
    r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', out, 'com.dullyyj.subway.VideoJvmTest'], { encoding: 'utf8' });
    ok(r.status === 0 && /ALL OK/.test(r.stdout), 'VideoJvmTest ' + (r.stdout || '').split('\n').filter(l => /^FAIL/.test(l)).join(' / ') + (r.stderr || '').slice(0, 300));
  }
}
console.log(pass + ' 통과 / ' + fail + ' 실패');
process.exit(fail ? 1 : 0);
