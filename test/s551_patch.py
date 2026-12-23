# s551 (YJ 2026-12-23 "그렇게 진행해줘"): 공공데이터포털 522(연결 시간초과) 차단기.
#   한 서비스에서 "error code: 52x" 를 한 번 받으면 그 서비스는 2분 동안 부르지 않고 바로 빈 결과를 돌려준다
#   (부르는 쪽은 원래처럼 캐시 · 하루 시간표로 넘어간다). 새벽 노선쌍 채우기(ldPairsWarm)는 차단 중이면 그 터미널을
#   건너뛰지 않고 다음 크론에 다시 하도록 커서를 되돌린다.
import re, sys
W = sys.argv[1] if len(sys.argv) > 1 else 'engine/route-v2-worker.ascii.js'
w = open(W, encoding='utf-8').read()
def rep(old, new, name):
    global w
    assert w.count(old) == 1, name + ': 옛 글을 정확히 한 번 찾지 못함 (' + str(w.count(old)) + ')'
    w = w.replace(old, new)

rep('''async function tagoFetchAny(env, innerNoKey) {
  var all = tagoAttempts(env).slice();
  var _svcM = /\\/([A-Za-z]+Info)\\//.exec(innerNoKey), _svc = _svcM ? _svcM[1] : "_";
''', '''var TAGO_DOWN = {};
var TAGO_DOWN_MS = 12e4;
function tagoDownUntil(svc) {
  var u = TAGO_DOWN[svc];
  return u && u > Date.now() ? u : 0;
}
__name(tagoDownUntil, "tagoDownUntil");
function tagoIs52x(t) {
  return /error code: 52\\d/.test(String(t || ""));
}
__name(tagoIs52x, "tagoIs52x");
async function tagoFetchAny(env, innerNoKey) {
  var all = tagoAttempts(env).slice();
  var _svcM = /\\/([A-Za-z]+Info)\\//.exec(innerNoKey), _svc = _svcM ? _svcM[1] : "_";
  if (tagoDownUntil(_svc)) {
    usageAdd("ld." + _svc + ".down.skip");
    return { items: null, via: null, err: "down" };
  }
''', 'tagoFetchAny head')

rep('''      tagoDiag(env, _svc, a.via, __wt);
      TAGO_BAD[_svc + "|" + a.via] = __why === "quota" ? tagoMidnightKST() : Date.now();
      return null;''', '''      tagoDiag(env, _svc, a.via, __wt);
      TAGO_BAD[_svc + "|" + a.via] = __why === "quota" ? tagoMidnightKST() : Date.now();
      if (tagoIs52x(__wt)) {
        if (!tagoDownUntil(_svc)) usageAdd("ld." + _svc + ".down");
        TAGO_DOWN[_svc] = Date.now() + TAGO_DOWN_MS;
      }
      return null;''', 'runOne 52x')

rep('''    function launch() {
      if (finished || idx >= list.length) return;
      var a = list[idx++];''', '''    function launch() {
      if (finished) return;
      if (tagoDownUntil(_svc)) {
        if (pending === 0) {
          finished = true;
          if (timer) clearTimeout(timer);
          resolve({ items: null, via: null, err: tried.join(" | ") || "down" });
        }
        return;
      }
      if (idx >= list.length) return;
      var a = list[idx++];''', 'launch down')

rep('''  var svcPath = mode === "expbus" ? "/ExpBusInfo/GetStrtpntAlocFndExpbusInfo" : "/SuburbsBusInfo/GetStrtpntAlocFndSuberbsBusInfo";
''', '''  var svcPath = mode === "expbus" ? "/ExpBusInfo/GetStrtpntAlocFndExpbusInfo" : "/SuburbsBusInfo/GetStrtpntAlocFndSuberbsBusInfo";
  var svcNm = mode === "expbus" ? "ExpBusInfo" : "SuburbsBusInfo";
  if (tagoDownUntil(svcNm)) return { idx, dep: dep.nm, down: true };
''', 'ldPairsWarm down head')

rep('''  await env.ROWS_KV.put("ldp:" + mode + ":" + dep.id, JSON.stringify({ at: Date.now(), ver: LD_PAIRS_VER, p: dates, a: served, u: unknown }), { expirationTtl: 40 * 24 * 3600 });''', '''  if (unknown.length && tagoDownUntil(svcNm)) return { idx, dep: dep.nm, down: true, served: served.length, unknown: unknown.length, calls };
  await env.ROWS_KV.put("ldp:" + mode + ":" + dep.id, JSON.stringify({ at: Date.now(), ver: LD_PAIRS_VER, p: dates, a: served, u: unknown }), { expirationTtl: 40 * 24 * 3600 });''', 'ldPairsWarm down tail')

rep('''    var r = await ldPairsWarm(env, ctx, it[0], it[1]);
    if (!r || !r.skipped) break;''', '''    var r = await ldPairsWarm(env, ctx, it[0], it[1]);
    if (r && r.down) {
      cur = (cur - 1 + order.length) % order.length;
      break;
    }
    if (!r || !r.skipped) break;''', 'ldPairsCron down')

m = re.search(r'ENGINE_VERSION\s*=\s*"([^"]+)"', w)
w = w.replace(m.group(0), m.group(0).replace(m.group(1), 'route-v2-2026-12-23s551'))
open(W, 'w', encoding='utf-8').write(w)
print('s551 ok')
