# s584 (YJ 2026-12-28 "18분 다음 열차는 28분인데 자기 맘대로 나와. 지하철은 무조건 시간표 기준이야 · 역을 한 번 누르면 출발시간 변경"): 워커 안의 다음 열차 · 결과 · 타임라인 · 홈 카드 · 안내창 · 탑승 시작 · 탑승 안내 엔진 본문을
#   engine/*.js 로 바꾸고 /ride/trainpick 길을 낸다(옛 본문은 OLD 디렉터리 — git show <커밋>:engine/X.js). 버전 s584.
import re, sys
W = sys.argv[1]; OLD = sys.argv[2]
def esc(s):
    out = []
    for ch in s:
        o = ord(ch)
        if o < 128: out.append(ch)
        elif o < 0x10000: out.append('\\u%04x' % o)
        else:
            o -= 0x10000; out.append('\\u%04x\\u%04x' % (0xD800 + (o >> 10), 0xDC00 + (o & 0x3FF)))
    return ''.join(out)
def src(t):
    i = t.find('if (typeof module'); return (t[:i] if i > 0 else t).rstrip()
def body(mod, t):      # 워커 안 사본은 next-train · ride-eta 에 'use strict' 줄이 없고, next-train-worker 에 s197 설명 주석 5줄이 없다
    ls = src(t).split('\n')
    if mod in ('next-train', 'ride-eta'): ls = [l for l in ls if l != "'use strict';"]
    if mod == 'next-train-worker':
        k = [i for i, l in enumerate(ls) if l.startswith('// ── s197:')][0]; ls = ls[:k] + ls[k + 5:]
    return esc('\n'.join(ls))
w = open(W, encoding='utf-8').read()
for mod in ['next-train', 'next-train-worker', 'rhead', 'dialog', 'result', 'hcards', 'ride-start', 'ride-start-worker', 'ride-eta', 'ride-standby']:
    o = body(mod, open(OLD + '/' + mod + '.js', encoding='utf-8').read()); n = body(mod, open('engine/' + mod + '.js', encoding='utf-8').read())
    c = w.count(o)
    assert c == 1, mod + ': 옛 본문을 정확히 한 번 찾지 못함(%d)' % c
    w = w.replace(o, n)
a = '  if (url.pathname === "/ride/carpick") return handleRideCarPick(request, env);\n'
assert w.count(a) == 1, '/ride/carpick 길'
w = w.replace(a, a + '  if (url.pathname === "/ride/trainpick") return handleRideTrainPick(request);\n')
m = re.search(r'ENGINE_VERSION\s*=\s*"([^"]+)"', w)
w = w.replace(m.group(0), m.group(0).replace(m.group(1), 'route-v2-2026-12-28s584'))
open(W, 'w', encoding='utf-8').write(w)
print('s584 ok')
