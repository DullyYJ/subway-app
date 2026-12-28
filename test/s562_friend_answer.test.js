// s562 (YJ 2026-12-24 "내가 하는 말에 답변도 하게 해줘. 재미나이 연결돼서 할 수 있잖아. 재미나이는 가장 낮은 모델을 사용해. 사용량 안넘치게")
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "workers", "src", "board-writer.js"), "utf8");
const g = fs.readFileSync(path.join(__dirname, "..", "workers", "guarded", "board-writer.js"), "utf8");
let ok = 0, bad = 0;
function t(name, fn) { try { fn(); ok++; console.log("  ok   " + name); } catch (e) { bad++; console.log("  FAIL " + name + "\n        " + e.message); } }
t("대화는 Gemini 가장 낮은 모델(flash-lite)만 — 위 모델 없음", () => {
  const m = /var FR_GEM_LITE = (\[[^\]]*\])/.exec(src); assert.ok(m);
  const a = JSON.parse(m[1]);
  assert.deepStrictEqual(a.filter((x) => x.indexOf("gemini-") === 0), ["gemini-flash-lite-latest", "gemini-2.5-flash-lite"]);
  assert.ok(!/gemini-2\.5-flash"|gemini-2\.0-flash/.test(m[1]));
});
t("strict 순서 — 찾아낸 추가 모델을 붙이지 않는다", () => {
  assert.ok(/async function gemFetch\(env, ms, init, order, strict, until\)/.test(src));
  assert.ok(/strict && order \? order : gemOrder\(order \|\| GEM_MODELS\)/.test(src));
  assert.ok(/opt\.order \|\| GEM_BULK_ORDER, !!opt\.order, opt\.until\)/.test(src));
});
t("서버 하루 상한 없음 · 답이 안 오면 한도가 끝났다고만", () => {
  assert.ok(!/FR_GEMINI_DAY|"frgem"/.test(src));
  assert.ok(/order: FR_GEM_LITE, tok: 600/.test(src));
  assert.ok(/var FR_LIMIT_MSG = "오늘 대화 한도가 끝났어요\. 내일 다시 이야기해요\."/.test(src));
  assert.ok(/if \(!t\) return J\(\{ ok: true, t: FR_LIMIT_MSG, fb: 1, lim: 1 \}\)/.test(src));
});
t("묻는 말에 먼저 답하는 대화 규칙 · 말 돌리기 금지", () => {
  assert.ok(/FR_RULES \+ FR_CHAT_RULES/.test(src));
  assert.ok(/먼저 정확하게 답한다/.test(src) && /말을 돌리지 마라/.test(src) && /지어내지 말고 모른다고/.test(src));
});
t("지역 날씨를 물으면 그 지역 실제 예보를 사실로", () => {
  assert.ok(/\["제주", 33\.5, 126\.53\]/.test(src));
  assert.ok(/const rwx = await frRegionWx\(text, city\)/.test(src) && /"\\n\[사실\] " \+ rwx/.test(src));
});
t("답이 잘리지 않게(320자 · 600토큰)", () => { assert.ok(/tok: 600, max: 320/.test(src) && /slice\(0, max \|\| 160\)/.test(src)); });
t("먼저 거는 말(s585)도 가장 낮은 모델만", () => { const a = src.indexOf("async function frWrite("), b = src.indexOf("async function friendChat("), x = src.slice(a, b); assert.ok((x.match(/frGen\(/g) || []).length === 2 && (x.match(/order: FR_GEM_LITE/g) || []).length === 2 && !/friendHot/.test(x)); });
t("감싼 사본에도 들어갔다", () => { assert.ok(g.indexOf("FR_CHAT_RULES") >= 0 && g.indexOf("frRegionWx") >= 0); });
console.log("\n" + ok + " 통과 / " + bad + " 실패");
process.exit(bad ? 1 : 0);
