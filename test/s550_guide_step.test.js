// s550 (YJ 2026-12-23): 화면 설명은 한 칸씩 차례로(모든 탭) · 커뮤니티 · 노선도에도 설명이 나오게(칸을 다 못 찾아도 찾은 것부터 · 칩 줄 전체 감싸기)
const fs = require('fs'), path = require('path');
const R = p => path.join(__dirname, '..', p);
const gv = fs.readFileSync(R('native/shell/GuideView.java'), 'utf8'), sv = fs.readFileSync(R('native/shell/ScreenView.java'), 'utf8'), a = fs.readFileSync(R('native/shell/ShellActivity.java'), 'utf8');
const T = require('../engine/tabs.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
ok(/if \(step < items\.size\(\) - 1\) \{ step\+\+;[^\n]*\}\n\s*else close\(\);/.test(gv), '누르면 다음 칸 · 마지막에서 닫기');
ok(/Item cur = items\.isEmpty\(\) \? null : items\.get\(k\);/.test(gv) && /for \(int i = k; i < boxes\.size\(\) && i == k; i\+\+\)/.test(gv), '지금 차례 한 칸만 밝게 · 그 상자만');
ok(/"화면을 누르면 다음" : "화면을 누르면 닫혀요"/.test(gv) && /\(k \+ 1\) \+ "\/" \+ items\.size\(\)/.test(gv), '차례(1/4) · 다음/닫기 안내');
ok(/boolean all = \(v == null \|\| v\.length\(\) == 0\) && \(k == null \|\| k\.length\(\) == 0\);/.test(sv) && /u\.union\(r\)/.test(sv), '앞부분 · 종류 고르개는 맞는 칸 전체를 감싼다');
ok(/if \(want > 0 && found == 0 && !late\) return false;/.test(a) && !/if \(found < want && !late\) return false;/.test(a), '하나라도 찾으면 바로 띄운다(다 찾을 때까지 기다리지 않는다)');
const m = T.tabsScreen({ cap: 6 }, { tab: 'map' }).guide, c = T.tabsScreen({ cap: 6 }, { tab: 'community' }).guide;
ok(m.v === 2 && m.items.length === 4 && m.items[0].s.v === 'm:bus' && m.items[1].s.v === 'm:subway' && !m.items[3].s, '노선도: 버스 · 지하철 · 역 검색 · 역 누르기');
ok(c.items.length === 4 && c.items.map(x => x.s.v).join() === 'cc.chat,cc.board,cc.news,cc.set', '커뮤니티: 칩마다 한 단계');
console.log(pass + ' 통과 / ' + fail + ' 실패'); if (fail) process.exit(1);
