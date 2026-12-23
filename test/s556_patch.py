# s556 (YJ 2026-12-23 "실시간 댓글은 이전 처럼 AI가 대화하되 · 길동무 친구와 대화하기"): 워커 안의 실시간소통 · 커뮤니티 칩 엔진 본문을
#   engine/chat.js · engine/cchips.js 로 바꾼다(옛 본문은 OLD 디렉터리 — git show <커밋>:engine/X.js). 버전 s556.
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
w = open(W, encoding='utf-8').read()
for mod, mk in [("chat", "CHAT"), ("cchips", "CCHIPS")]:
    o = esc(src(open(OLD + '/' + mod + '.js', encoding='utf-8').read())); n = esc(src(open('engine/' + mod + '.js', encoding='utf-8').read()))
    i = w.index('// ===== %s ENGINE BEGIN =====' % mk); j = w.index('// ===== %s ENGINE END =====' % mk); seg = w[i:j]
    assert seg.count(o) == 1, mod + ': 옛 본문을 정확히 한 번 찾지 못함'
    w = w[:i] + seg.replace(o, n) + w[j:]
m = re.search(r'ENGINE_VERSION\s*=\s*"([^"]+)"', w)
w = w.replace(m.group(0), m.group(0).replace(m.group(1), 'route-v2-2026-12-23s556'))
open(W, 'w', encoding='utf-8').write(w)
print('s556 ok')
