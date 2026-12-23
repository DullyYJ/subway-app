# s552 (YJ 2026-12-23 "테스트 시간을 바꾸자" → 새벽 노선 채우기 시간): 시외·고속버스 노선쌍 채우기(ldPairsCron)를
#   새벽 02~04시(공공데이터포털이 522 로 연결을 안 받는 시간)에서 낮 13~15시 KST 전용 크론 LD_PAIRS_CRON 으로 옮긴다.
#   전용 크론은 노선쌍 채우기만 한다(KRIC · 시간표 데우기 · 응원문구 · 지도버스는 예전 새벽 크론 그대로).
#   새벽 크론은 36시간 안에 낮 크론이 돈 기록(KV ldp:cronat)이 있으면 노선쌍 채우기를 건너뛰고, 없으면 예전처럼 한다(대비책).
import re, sys
W = sys.argv[1] if len(sys.argv) > 1 else 'engine/route-v2-worker.ascii.js'
w = open(W, encoding='utf-8').read()
def rep(old, new, name):
    global w
    assert w.count(old) == 1, name + ': 옛 글을 정확히 한 번 찾지 못함 (' + str(w.count(old)) + ')'
    w = w.replace(old, new)

rep('''  ctx.waitUntil(kricCron(event, env));
  ctx.waitUntil(ldTTWarm(env).catch(function() {
  }));
  ctx.waitUntil(ldPairsCron(env, ctx).catch(function() {
  }));''', '''  if (event && event.cron === LD_PAIRS_CRON) {
    ctx.waitUntil(ldPairsDay(env, ctx).catch(function() {
    }));
    return;
  }
  ctx.waitUntil(kricCron(event, env));
  ctx.waitUntil(ldTTWarm(env).catch(function() {
  }));
  ctx.waitUntil(ldPairsNight(env, ctx).catch(function() {
  }));''', 'scheduled')

rep('''__name(ldPairsCron, "ldPairsCron");
''', '''__name(ldPairsCron, "ldPairsCron");
var LD_PAIRS_CRON = "*/5 4-5 * * *";
var LD_PAIRS_DAY_KEEP_MS = 36 * 3600 * 1e3;
async function ldPairsDay(env, ctx) {
  if (!env || !env.ROWS_KV) return;
  await ldPairsCron(env, ctx);
  try {
    await env.ROWS_KV.put("ldp:cronat", String(Date.now()), { expirationTtl: 3 * 24 * 3600 });
  } catch (e) {
  }
}
__name(ldPairsDay, "ldPairsDay");
async function ldPairsNight(env, ctx) {
  if (!env || !env.ROWS_KV) return;
  var at = 0;
  try {
    at = Number(await env.ROWS_KV.get("ldp:cronat")) || 0;
  } catch (e) {
  }
  if (at && Date.now() - at < LD_PAIRS_DAY_KEEP_MS) return { skipped: "day-cron" };
  return ldPairsCron(env, ctx);
}
__name(ldPairsNight, "ldPairsNight");
''', 'ldPairsDay/Night')

m = re.search(r'ENGINE_VERSION\s*=\s*"([^"]+)"', w)
w = w.replace(m.group(0), m.group(0).replace(m.group(1), 'route-v2-2026-12-23s552'))
open(W, 'w', encoding='utf-8').write(w)
print('s552 ok')
