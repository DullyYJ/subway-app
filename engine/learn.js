// 길동무 — 지연 학습 엔진(s515). 안내가 끝난 여정의 '계획 시각 vs 실제로 지나간 시각'을 구간마다 모아, 노선 · 구간 · 요일 · 시간대별로 평소 얼마나 늦는지(빠른지) 배운다.
//
// ★ YJ (2026-12-10): "우리 앱을 AI 와 결합 — 외부 API 가 아니라 직접 만든 AI 를 클라우드플레어에서 돌려 완성도와 사업성을 높이자 · 지연 학습부터 만들어 봐."
//
// 개인정보: 앱은 여정이 끝날 때 노선 이름 · 정류장/역 이름 · 계획 분 · 지나간 시각만 보낸다(출발지 이름은 지워서 보낸다 · 기기 ID · 좌표 · 궤적 없음).
//   서버는 대중교통 구간(같은 노선의 이웃 두 칸)만 뽑아 합계로 더한다 — 여정 한 건 한 건은 남기지 않는다. 설정에서 끌 수 있다(pf.lrn).
//
// 입력(앱 /learn/ride): { v:1, cap, tz:540, nodes:[{n(이름), l(노선), b(버스 1), s(지하철 1), p(계획 분 — 자정 넘김은 +1440)}…], passes:[{i(칸 번호), ms, src}…] }
// learnExtract(body, now) → { ok, segs:[{ line, mode:'b'|'s', a, b, dt(0 평일 · 1 토 · 2 일), hr(0~23, 구간 시작 시각), plan(분), act(분) }…], why? }
// learnCorr(row) → 저장된 합계 한 줄로 보정값 { n, ratio, avgMin } (n 이 LEARN_MIN_N 보다 적으면 null) — 다음 단계에서 경로 · 도착 시각에 쓴다.

var LEARN_SRC_OK = { gps: 1, board: 1, realboard: 1 };       // 실제로 보고 찍은 시각만(시각표 · 실시간 예측 · 늦게 메운 값은 배우지 않는다)
var LEARN_MAX_NODES = 160, LEARN_MAX_SEGS = 80, LEARN_MIN_N = 3;

function learnStr(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); }

function learnExtract(body, now) {
  if (!body || typeof body !== 'object') return { ok: false, why: 'body' };
  var nodes = Array.isArray(body.nodes) ? body.nodes.slice(0, LEARN_MAX_NODES) : [], passes = Array.isArray(body.passes) ? body.passes : [];
  var tz = isFinite(+body.tz) && Math.abs(+body.tz) <= 840 ? +body.tz : 540, nowMs = isFinite(+now) ? +now : Date.now();
  if (nodes.length < 2 || !passes.length) return { ok: false, why: 'empty' };
  var at = {}, k;
  for (k = 0; k < passes.length && k < 400; k++) {
    var p = passes[k]; if (!p || typeof p !== 'object') continue;
    var i = Math.floor(+p.i), ms = +p.ms;
    if (!(i >= 0 && i < nodes.length) || !isFinite(ms) || !LEARN_SRC_OK[String(p.src || '')]) continue;
    if (ms > nowMs + 600000 || ms < nowMs - 2 * 86400000) continue;          // 앞날 · 이틀 넘게 지난 기록은 버린다
    at[i] = ms;
  }
  var segs = [], prev = -1;
  for (k = 1; k < nodes.length && segs.length < LEARN_MAX_SEGS; k++) {
    if (at[k] == null) continue;
    if (prev >= 1) {
      var A = nodes[prev] || {}, B = nodes[k] || {}, mode = A.b && B.b ? 'b' : (A.s && B.s ? 's' : '');
      var line = learnStr(A.l, 30), same = line && line === learnStr(B.l, 30);
      var run = true, j;
      for (j = prev + 1; j < k; j++) { var M = nodes[j] || {}; if (learnStr(M.l, 30) !== line || !(mode === 'b' ? M.b : M.s)) run = false; }      // 사이 칸도 같은 노선이어야 한 번에 탄 구간
      var pa = +A.p, pb = +B.p;
      if (mode && same && run && isFinite(pa) && isFinite(pb)) {
        var plan = pb - pa, act = (at[k] - at[prev]) / 60000;
        if (plan > 0 && plan <= 120 && act > 0 && act / plan >= 0.3 && act / plan <= 4) {
          var d = new Date(at[prev] + tz * 60000), wd = d.getUTCDay();
          segs.push({ line: line, mode: mode, a: learnStr(A.n, 40), b: learnStr(B.n, 40), dt: wd === 0 ? 2 : (wd === 6 ? 1 : 0), hr: d.getUTCHours(), plan: Math.round(plan * 100) / 100, act: Math.round(act * 100) / 100 });
        }
      }
    }
    prev = k;
  }
  segs = segs.filter(function (s) { return s.a && s.b && s.a !== s.b; });
  return { ok: true, segs: segs };
}

function learnCorr(row) {
  if (!row || !(+row.n >= LEARN_MIN_N) || !(+row.sp > 0)) return null;
  var n = +row.n, ratio = +row.sa / +row.sp;
  if (!isFinite(ratio)) return null;
  ratio = Math.max(0.5, Math.min(2.5, ratio));
  return { n: n, ratio: Math.round(ratio * 1000) / 1000, avgMin: Math.round(((+row.sa - +row.sp) / n) * 10) / 10 };
}


// ── s516 ② 역 · 시간대 수요 지도: 끝난 여정에서 '처음 탄 곳(on)'과 '마지막에 내린 곳(off)' — 역/정류장 이름 · 요일 · 시간대만(여정 한 건은 남기지 않고 합계로 더한다).
//   시각은 그 칸을 지나간 기록(어떤 근거든)을 쓴다 — 없으면 그 칸은 세지 않는다.
function learnDemandOf(body, now) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.nodes) || !Array.isArray(body.passes)) return [];
  var nodes = body.nodes.slice(0, LEARN_MAX_NODES), tz = isFinite(+body.tz) && Math.abs(+body.tz) <= 840 ? +body.tz : 540, nowMs = isFinite(+now) ? +now : Date.now(), at = {}, k;
  for (k = 0; k < body.passes.length && k < 400; k++) {
    var p = body.passes[k]; if (!p || typeof p !== 'object') continue;
    var i = Math.floor(+p.i), ms = +p.ms;
    if (i >= 0 && i < nodes.length && isFinite(ms) && ms <= nowMs + 600000 && ms >= nowMs - 2 * 86400000 && at[i] == null) at[i] = ms;
  }
  var tr = []; for (k = 1; k < nodes.length; k++) { var nd = nodes[k] || {}; if ((nd.b || nd.s) && learnStr(nd.n, 40)) tr.push(k); }
  if (!tr.length) return [];
  var out = [], add = function (ix, kind) {
    if (at[ix] == null) return;
    var d = new Date(at[ix] + tz * 60000), wd = d.getUTCDay(), nd2 = nodes[ix] || {};
    out.push({ stn: learnStr(nd2.n, 40), mode: nd2.b ? 'b' : 's', kind: kind, dt: wd === 0 ? 2 : (wd === 6 ? 1 : 0), hr: d.getUTCHours() });
  };
  add(tr[0], 'on'); if (tr[tr.length - 1] !== tr[0]) add(tr[tr.length - 1], 'off');
  return out;
}
// ── s516 ① 하차역 추천 학습: 엔진이 /reco-text 답에 실어 준 열쇠(lk = '역|시간대|메뉴')를 앱이 '보였다(show)' · '눌렀다(open)'와 함께 돌려준다.
var LEARN_SLOTS = { morning: 1, lunch: 1, night: 1, shop: 1 };
function learnLk(lk) {
  var a = String(lk == null ? '' : lk).split('|');
  if (a.length !== 3) return null;
  var st = learnStr(a[0], 40), slot = learnStr(a[1], 10), item = learnStr(a[2], 40);
  if (!st || !item || !LEARN_SLOTS[slot]) return null;
  return { st: st, slot: slot, item: item };
}
function learnLkOf(dest, slot, item) { var st = learnStr(dest, 40).replace(/\|/g, ' '), it = learnStr(item, 40).replace(/\|/g, ' '); return st && it && LEARN_SLOTS[slot] ? st + '|' + slot + '|' + it : ''; }
// 학습한 클릭률로 메뉴 가중치를 몇 배 할지 — 표본이 적으면 전체 평균(base)에 끌어당긴다(K=10). 0.5 ~ 3배.
function learnBoost(st, base) {
  if (!st || !(base > 0)) return 1;
  var s = Math.max(0, +st.s || 0), o = Math.max(0, Math.min(s, +st.o || 0)), K = 10;
  var ctr = (o + base * K) / (s + K);
  return Math.max(0.5, Math.min(3, ctr / base));
}

if (typeof module !== 'undefined' && module.exports) module.exports = { learnExtract: learnExtract, learnCorr: learnCorr, learnDemandOf: learnDemandOf, learnLk: learnLk, learnLkOf: learnLkOf, learnBoost: learnBoost, LEARN_MIN_N: LEARN_MIN_N };
