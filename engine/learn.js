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

if (typeof module !== 'undefined' && module.exports) module.exports = { learnExtract: learnExtract, learnCorr: learnCorr, LEARN_MIN_N: LEARN_MIN_N };
