package com.dullyyj.subway;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.dullyyj.subway.RideJs.*;

/**
 * engine/ride-standby.js + engine/arrive-reco.js 의 자바 포팅 — 탑승 중 5초 판정(영점 · 도착 시각 · 알림 · 오버레이 · 탑승 줄 · 하차 추천 판단).
 *
 * ★ 2026-10-22 (YJ 확정 아키텍처): 탑승이 확정된 뒤에는 외부 서버 요청을 일체 하지 않는다 — 시각표(state)는 이미 폰에 있고,
 *   이 엔진이 폰 안에서 마커를 시각표대로 전진시키고 GPS 로 영점만 맞춘다(서버 호출 0). 서버에서 같은 코드가 돌던 그대로이고(상태는 요청에 실려 오가는 무상태 함수),
 *   입출력은 JSON 과 같은 모양이라 RideCore 는 그대로다. 시험은 서버 JS 엔진과 같은 입력으로 결과를 맞춰 본다(test/java/RideLocalJvmTest).
 *   서버가 필요한 것은 오직 '탑승 버튼'을 눌렀을 때의 시각표 조회(pressTT) 하나뿐이다 — rsPressQuery 가 그 질문을 만든다.
 */
final class RideStandbyJ {
    private RideStandbyJ() { }

    // ── 조정값(RIDE_STANDBY_DEFAULTS) ──
    static final double trailMax = 60, trailMaxAgeSec = 600, notYetKeepSec = 45, gpsGapDeadReckonSec = 180, doneAfterSec = 300, maxStaleSec = 3 * 3600,
        stepMs = 5000, nearStepMs = 2500, nearBeforeSec = 30, nearAfterSec = 40,
        waitNearM = 150, waitAwayM = 400, waitMoveMps = 4.0, waitSpanSec = 15, waitWinSec = 60, waitFreshSec = 25, waitStartLateSec = 90, waitGraceSec = 480;
    static final String ongoingTitle = "길동무 경로 안내 중";
    static final double RS_LEAD_MS = 120000, RS_EARLY_MS = 90000, RS_SHRINK_MS = 180000, RS_ALIGHT_M = 150, RS_NEAR_M = 600, RS_LATE_BACK_MIN = 1, RS_PICK_MAX_MIN = 12, RS_WAIT_LEAD_MS = 600000;      // s256: 처음 탈 차는 10분 전부터 [탑승] 버튼이 보이는 시트로 올린다(엔진 RS_WAIT_LEAD_MS)
    private static final String[] RS_CHARS = { "dolsom", "lovel", "dudung", "sul", "ppopu", "chaeng", "juksun", "bbosong" };

    // ── 작은 도우미 ──
    static String clampTxt(Object s0, int n) { String s = s0 == null ? "" : str(s0); return s.length() > n ? s.substring(0, n - 1) + "…" : s; }
    static String charOf(double at) { return RS_CHARS[(int) (Math.abs(Math.floor((truthy(d(at)) ? at : 0) / 1000)) % RS_CHARS.length)]; }
    static String or(Object a, String b) { return truthy(a) ? str(a) : b; }
    static double etaAt(Object etaMs, int i) { Object v = at(etaMs, i); return v == null ? Double.NaN : num(v); }
    static boolean hasEta(Object etaMs, int i) { Object v = at(etaMs, i); return v != null && fin(v); }
    private static Map<String, Object> mm(Object o) { return m(o); }

    // ═════════════ 알림 ═════════════
    static String minTxt(Object etaMs, int idx, double now, int remain) {
        if (remain == 0 || etaMs == null || at(etaMs, idx) == null) return "";
        double td = (etaAt(etaMs, idx) - now) / 60000;
        return (td >= 0 && td < 4) ? " (약 " + ns(Math.max(1, round(td))) + "분 후)" : "";
    }
    static String alertType(Map<String, Object> tg, int remain) {
        return "transfer".equals(tg.get("kind")) ? (remain == 2 ? "transfer2" : "transfer") : (remain == 2 ? "near_arrive2" : (remain == 1 ? "near_arrive" : "arrive"));
    }
    static final class Al { Map<String, Object> alert; List<String> extra = new ArrayList<String>(); int curPos = -1; }
    // s498 (YJ: 3정거장 이내 경로는 '전 정거장'에서만 하차 안내 · 탑승하자마자 울리면 이상하다 · 추천도 내지 않는다) — 엔진 ride-standby.js 의 rsShortRoute · rsStageOk 와 같다.
    static boolean shortRoute(Map<String, Object> cfg) {
        List<Object> sq = cfg == null ? null : l(cfg.get("seq"));
        return sq != null && sq.size() > 0 && sq.size() - 1 <= 3;
    }
    static int segStart(Map<String, Object> cfg, Map<String, Object> tg) {
        int start = 0; List<Object> ts = cfg == null ? null : l(cfg.get("targets")); if (ts == null) return 0;
        for (Object to : ts) { Map<String, Object> t = mm(to); if (t != null && "transfer".equals(t.get("kind")) && num(t.get("seqPos")) < num(tg.get("seqPos")) && num(t.get("seqPos")) + 1 > start) start = (int) num(t.get("seqPos")) + 1; }
        return start;
    }
    // s499: 구간 시작(탑승역)에서도 열차가 그 역을 떠난 게 마커(pos)로 보이면 '1정거장 전'을 낸다(엔진 ride-standby.js 의 rsDeparted · rsStageOk 와 같다).
    static boolean departed(Map<String, Object> pos, Map<String, Object> cfg, int curPos) {
        List<Object> sq = cfg == null ? null : l(cfg.get("seq"));
        Object no = sq != null && curPos >= 0 && curPos < sq.size() ? sq.get(curPos) : null;
        if (no == null || pos == null || pos.get("from") == null || !fin(pos.get("from"))) return false;
        double n = num(no), f = num(pos.get("from"));
        return f > n || (f == n && pos.get("to") != null && num(pos.get("to")) > n && num(pos.get("ratio")) > 0);
    }
    static boolean stageOk(Map<String, Object> cfg, Map<String, Object> tg, int remain, int curPos, Map<String, Object> pos) {
        if (!shortRoute(cfg)) return true;
        if (remain == 2) return false;
        if (remain == 1) { int s0 = segStart(cfg, tg); if (curPos <= s0) return curPos == s0 && departed(pos, cfg, curPos); }
        return true;
    }
    // s499: 목적지 구간 승차역에 열차가 닿을 시각 뒤로 위치를 한 번도 못 받았으면(시각표로만 따라옴) 도착을 단정하지 않는다(엔진 rsBlind 와 같다).
    static boolean blind(Map<String, Object> st, Map<String, Object> cfg, Object etaMs) {
        List<Object> tg = cfg == null ? null : l(cfg.get("targets")); if (tg == null) return false;
        Map<String, Object> dest = null;
        for (Object to : tg) { Map<String, Object> t = mm(to); if (t != null && "dest".equals(t.get("kind"))) dest = t; }
        if (dest == null) return false;
        List<Object> sq = l(cfg.get("seq")); int si = segStart(cfg, dest);
        Object b = sq != null && si >= 0 && si < sq.size() ? sq.get(si) : null;
        Object bm = b != null && etaMs != null ? at(etaMs, (int) num(b)) : null;
        if (bm == null || !fin(bm)) return false;
        Object lf = st == null ? null : st.get("lastFixMs");
        if (lf != null && fin(lf) && num(lf) >= num(bm)) return false;
        List<Object> ps = st == null || mm(st.get("eta")) == null ? null : l(mm(st.get("eta")).get("passes"));      // 승차역 다음 역부터를 위치(gps)·실시간으로 확인한 통과가 있으면 근거가 있다(승차역 통과는 시각표로도 'gps' 로 적힐 수 있어 뺀다)
        if (ps != null) for (Object po : ps) { Map<String, Object> pp = mm(po); if (pp != null && num(pp.get("idx")) > num(b)) { Object sr = pp.get("src"); if ("gps".equals(sr) || "realtime".equals(sr) || "realboard".equals(sr)) return false; } }
        return true;
    }

    static Al alerts(Map<String, Object> cfg, Map<String, Object> fired, double curIdx, Object etaMs, double now) { return alerts(cfg, fired, curIdx, etaMs, now, null); }
    static Al alerts(Map<String, Object> cfg, Map<String, Object> fired, double curIdx, Object etaMs, double now, Map<String, Object> pos) {
        List<Object> targets = l(cfg.get("targets")), seq = l(cfg.get("seq")); Map<String, Object> allowed = mm(cfg.get("allowed"));
        if (targets == null) targets = new ArrayList<Object>(); if (seq == null) seq = new ArrayList<Object>(); if (allowed == null) allowed = obj();
        Al res = new Al(); int curPos = -1, i;
        for (i = 0; i < seq.size(); i++) { if (num(seq.get(i)) <= curIdx) curPos = i; else break; }
        res.curPos = curPos;
        if (curPos < 0) return res;
        final List<Object[]> due = new ArrayList<Object[]>();            // {tg, remain, key, type}
        for (Object to : targets) {
            Map<String, Object> tg = mm(to); if (tg == null) continue;
            int remain = (int) (num(tg.get("seqPos")) - curPos);
            if ((remain == 2 || remain == 1) && !stageOk(cfg, tg, remain, curPos, pos)) continue;
            if (remain == 2 || remain == 1 || (remain == 0 && "dest".equals(tg.get("kind")))) {
                String type = alertType(tg, remain), key = ns(num(tg.get("nodeIdx"))) + "_" + remain;
                if (!truthy(fired.get(key)) && !Boolean.FALSE.equals(allowed.get(type))) due.add(new Object[] { tg, remain, key, type });
            }
        }
        if (due.isEmpty()) return res;
        Collections.sort(due, new Comparator<Object[]>() { @Override public int compare(Object[] a, Object[] b) { return (Integer) a[1] - (Integer) b[1]; } });
        Object[] dd = due.get(0); Map<String, Object> tg = (Map<String, Object>) dd[0]; int remain = (Integer) dd[1];
        String mt = minTxt(etaMs, (int) num(tg.get("nodeIdx")), now, remain), title, body; List<Object> vib;
        String nm = str(tg.get("name")), nl = or(tg.get("nextLine"), "다음 노선");
        if ("transfer".equals(tg.get("kind"))) {
            if (remain == 2) { title = "환승 2정거장 전"; body = nm + "에서 " + nl + " 환승이에요. 곧 준비하세요" + mt; vib = list(400, 150, 400); }
            else { title = "환승 준비"; body = "다음 정거장 " + nm + "에서 " + nl + " 환승 — 내릴 준비하세요" + mt; vib = list(300, 100, 300, 100, 300); }
        } else {
            if (remain == 2) { title = "목적지 2정거장 전"; body = nm + "까지 2정거장 남았어요" + mt; vib = list(400, 150, 400); }
            else if (remain == 1) { title = "곧 하차"; body = "다음 정거장 " + nm + " — 내릴 준비하세요" + mt; vib = list(300, 100, 300, 100, 300); }
            else { title = "목적지 도착"; body = nm + "에 도착했습니다. 수고하셨어요"; vib = list(300, 100, 300, 100, 300); }
        }
        res.alert = obj("key", dd[2], "type", dd[3], "title", title, "body", body, "vib", vib);
        for (int q = 1; q < due.size(); q++) res.extra.add((String) due.get(q)[2]);
        return res;
    }

    // ═════════════ 환승 구간 · 탑승 시트 ═════════════
    static final class Leg { int k, bi, ai; String mode, line, name; }
    static List<Leg> legsOf(Map<String, Object> eta) {
        List<Object> nodes = eta == null ? null : l(eta.get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        List<Leg> out = new ArrayList<Leg>(); Leg cur = null;
        for (int i = 1; i < nodes.size(); i++) {
            Object n = nodes.get(i);
            if (!truthy(n) || truthy(g(n, "isWalk")) || !(truthy(g(n, "isSub")) || truthy(g(n, "isBus")))) { cur = null; continue; }
            String mode = truthy(g(n, "isSub")) ? "sub" : "bus", ln = or(g(n, "lineName"), "");
            if (cur != null && cur.mode.equals(mode) && cur.line.equals(ln)) cur.ai = i;
            else { cur = new Leg(); cur.k = out.size(); cur.bi = i; cur.ai = i; cur.mode = mode; cur.line = ln; cur.name = or(g(n, "name"), ""); out.add(cur); }
        }
        // s432: 계획한 승차역 대신 같은 노선의 앞 역에서 타기로 옮겼으면(eta.skipBd = {from, to}) 그 구간의 승차 노드를 to 로
        Object sk = eta == null ? null : eta.get("skipBd");
        if (sk != null) for (Leg L : out) if ("sub".equals(L.mode) && L.bi == (int) gn(sk, "from") && gn(sk, "to") > L.bi && gn(sk, "to") < L.ai && at(nodes, (int) gn(sk, "to")) != null) { L.bi = (int) gn(sk, "to"); L.name = or(g(at(nodes, L.bi), "name"), ""); break; }
        // s511: 차로 간 경유지(eta.carBd)가 어떤 구간의 중간이면 그 구간의 승차 노드를 경유지로
        Object cb = eta == null ? null : eta.get("carBd");
        if (cb != null && fin(cb)) { int c = (int) num(cb); for (Leg L : out) if (c > L.bi && c < L.ai && at(nodes, c) != null) { L.bi = c; L.name = or(g(at(nodes, c), "name"), ""); break; } }
        return out;
    }
    static double maxPass(Map<String, Object> eta) {
        List<Object> ps = eta == null ? null : l(eta.get("passes")); double m = -1;
        if (ps != null) for (Object p : ps) if (truthy(p) && gn(p, "idx") > m) m = gn(p, "idx");
        return m;
    }
    static Map<String, Object> stopOf(Map<String, Object> st, double i) {
        List<Object> stops = l(st.get("stops"));
        if (stops != null) for (Object s : stops) if (s != null && g(s, "i") != null && num(g(s, "i")) == i) return mm(s);
        return null;
    }
    static List<Object> trailOf(Map<String, Object> st) { List<Object> t = l(st.get("trail")); return t == null ? new ArrayList<Object>() : t; }
    static boolean alightGps(Map<String, Object> st, List<Object> tr, double bi) {
        Map<String, Object> s = stopOf(st, bi);
        if (s == null || tr.isEmpty() || !fin(s.get("lat")) || !fin(s.get("lng"))) return false;
        Object q = tr.get(tr.size() - 1), o = null;
        if (rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng"))) > RS_ALIGHT_M) return false;
        for (int i = tr.size() - 2; i >= 0; i--) if (num(at(q, 0)) - num(at(tr.get(i), 0)) >= 20000) { o = tr.get(i); break; }
        if (o == null || num(at(q, 0)) - num(at(o, 0)) > 120000) return false;
        return rsHav(num(at(o, 1)), num(at(o, 2)), num(at(q, 1)), num(at(q, 2))) / ((num(at(q, 0)) - num(at(o, 0))) / 1000) <= 2.5;
    }

    // ── 탑승 버튼 보정 ──
    static double pressTarget(Map<String, Object> st) {
        if (st == null) return -1;
        if (st.get("wait") != null) return gn(st.get("wait"), "i");
        if (st.get("xw") != null && st.get("xPend") == null) return gn(st.get("xw"), "i");
        return -1;
    }
    /** 시각표에 물을 것 { i, line, from, to, atMin, baseMs } — 지하철 구간이 아니거나 누르는 손짓이 아니면 null. 서버 호출이 필요한 유일한 경우를 가려낸다. */
    static Map<String, Object> pressQuery(Map<String, Object> req) {
        if (req == null || !"press".equals(req.get("act")) || mm(req.get("state")) == null || mm(mm(req.get("state")).get("eta")) == null || !fin(req.get("nowMs"))) return null;
        Map<String, Object> st = mm(req.get("state"));
        int i = (int) pressTarget(st); List<Object> nodes = l(mm(st.get("eta")).get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        Object n = i >= 0 && i < nodes.size() ? nodes.get(i) : null, nx = i + 1 >= 0 && i + 1 < nodes.size() ? nodes.get(i + 1) : null;
        if (i < 0 || !truthy(n) || !truthy(g(n, "isSub")) || truthy(g(n, "isBus")) || !truthy(g(n, "lineName")) || !truthy(g(n, "name"))) return null;
        Object tzo = mm(st.get("eta")).get("tzOffsetMin");
        double tz = tzo != null && fin(tzo) ? num(tzo) : 540, now = num(req.get("nowMs"));
        double atMin = Math.floor((((now / 60000 + tz) % 1440) + 1440) % 1440);
        return obj("i", i, "line", g(n, "lineName"), "from", g(n, "name"), "to", truthy(nx) && truthy(g(nx, "name")) ? g(nx, "name") : "", "atMin", atMin, "baseMs", now);
    }
    static double pickMs(Map<String, Object> tt, double i, double now) {
        if (tt == null || num(tt.get("i")) != i) return now;
        if (tt.get("liveMs") != null && fin(tt.get("liveMs"))) return num(tt.get("liveMs"));      // s192: 서울 실시간 도착정보로 가린 열차가 있으면 시각표보다 먼저(JS rsPickMs 와 같다)
        Object late = tt.get("late"), dep = tt.get("depMin");
        double mn = (late != null && fin(late)) ? num(late) : ((dep != null && fin(dep)) ? num(dep) : Double.NaN);
        if (Double.isNaN(mn)) return now;
        double dd = mn - num(tt.get("nowM"));
        if (dd < -720) dd += 1440; if (dd > 720) dd -= 1440;
        if (dd > RS_PICK_MAX_MIN) return now;
        return now - (now % 60000) + dd * 60000 + 30000;
    }
    /** 승차역까지의 거리(m) — 위치나 좌표를 모르면 NaN. */
    static double distToStop(Map<String, Object> st, List<Object> tr, double i) {
        Map<String, Object> s = stopOf(st, i);
        if (s == null || tr.isEmpty() || !fin(s.get("lat")) || !fin(s.get("lng"))) return Double.NaN;
        Object q = tr.get(tr.size() - 1);
        return rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng")));
    }
    // ═════════════ s334 — 내 열차 기억(st.mt): engine/ride-standby.js rsMtBind · rsMtFor · rsMtCandWait · rsMtCandX 그대로 ═════════════
    // 탑승 확정 순간에 '직전 실시간 답이 가리킨 열차 번호(btrainNo)'를 st.mt 에 적는다(도착 시각과 탄 시각이 -90초 ~ +240초 안일 때만). 영점 연속 실패 뒤 실시간 보정(rtAsk)이 이 번호의 열차만 찾는다.
    static final double MT_EARLY_MS = 90000, MT_LATE_MS = 240000;
    static boolean mtBind(Map<String, Object> st, double i, double boardMs, double now, Map<String, Object> cand, List<Object> notes) {
        try {
            st.remove("mt");
            Map<String, Object> eta = mm(st.get("eta")); List<Object> nodes = eta == null ? null : l(eta.get("nodes"));
            Object n = nodes == null ? null : at(nodes, (int) i);
            if (!truthy(n) || !truthy(g(n, "isSub")) || truthy(g(n, "isBus")) || !truthy(g(n, "lineName")) || subwayId(str(g(n, "lineName"))).length() == 0) return false;
            if (cand == null || !truthy(cand.get("tn")) || str(cand.get("tn")).length() == 0 || cand.get("ms") == null || !fin(cand.get("ms"))) return false;
            double bm = fin(boardMs) ? boardMs : now, d = bm - num(cand.get("ms"));
            if (d < -MT_EARLY_MS || d > MT_LATE_MS) { if (notes != null) notes.add("내 열차 기억 안 함(탄 시각이 실시간 열차와 " + ns(round(d / 1000)) + "초 어긋남)"); return false; }
            st.put("mt", obj("tn", str(cand.get("tn")), "line", str(g(n, "lineName")), "i", i, "at", now, "src", "board", "tl", mtTimeline(st, i, str(g(n, "lineName")))));
            if (notes != null) notes.add("내 열차 기억: " + str(cand.get("tn")) + "번(" + str(g(n, "lineName")) + ")");
            return true;
        } catch (RuntimeException e) { return false; }
    }
    /** 탄 순간의 '이 열차의 타임라인' — 같은 노선으로 이어지는 뒤 역들의 도착 시각(ms) 사본 [[노드번호, ms]…](최대 80). engine/ride-standby.js rsMtTimeline 그대로. */
    static List<Object> mtTimeline(Map<String, Object> st, double i, String line) {
        List<Object> out = new ArrayList<Object>(); Map<String, Object> eta = mm(st.get("eta")); List<Object> nodes = eta == null ? null : l(eta.get("nodes")); Object em = st.get("etaMs");
        if (nodes == null) return out;
        for (int j = (int) i + 1; j < nodes.size() && out.size() < 80; j++) {
            Object nd = nodes.get(j);
            if (!truthy(nd) || truthy(g(nd, "isBus")) || !truthy(g(nd, "isSub")) || !str(g(nd, "lineName")).equals(line)) break;
            Object v = at(em, j);
            if (v != null && fin(v)) { List<Object> pr = new ArrayList<Object>(); pr.add((double) j); pr.add((double) round(num(v))); out.add(pr); }
        }
        return out;
    }
    static Map<String, Object> mtCandWait(Map<String, Object> st) {
        Map<String, Object> bl = mm(st.get("bl")), c = bl == null ? null : mm(bl.get("cand"));
        if (c != null && truthy(c.get("tn")) && "realtime".equals(c.get("src")) && c.get("ms") != null && fin(c.get("ms"))) return obj("tn", str(c.get("tn")), "ms", num(c.get("ms")));      // s336: 도착 구간에 고정해 둔 후보 우선
        return (bl != null && truthy(bl.get("tn")) && "realtime".equals(bl.get("src")) && bl.get("ms") != null && fin(bl.get("ms"))) ? obj("tn", str(bl.get("tn")), "ms", num(bl.get("ms"))) : null;
    }
    static Map<String, Object> mtCandX(Map<String, Object> st, double i) {
        Map<String, Object> bl = mm(st.get("bl")), bx = bl == null ? null : mm(bl.get("x"));
        return (bx != null && num(bx.get("i")) == i && truthy(bx.get("tn")) && "realtime".equals(bx.get("src")) && bx.get("ms") != null && fin(bx.get("ms"))) ? obj("tn", str(bx.get("tn")), "ms", num(bx.get("ms"))) : null;
    }
    /** 눌렀을 때 서버가 가린 열차(pressTT.liveTn · liveMs) | null */
    static Map<String, Object> mtCandPress(Map<String, Object> tt) {
        return (tt != null && truthy(tt.get("liveTn")) && tt.get("liveMs") != null && fin(tt.get("liveMs"))) ? obj("tn", str(tt.get("liveTn")), "ms", num(tt.get("liveMs"))) : null;
    }
    /** i0 번 노드(같은 노선 지하철 구간 안)에서 쓸 수 있는 내 열차 기억 | null — 노선이 바뀌었거나 사이에 환승·도보·버스가 끼면 옛 기억이다. */
    static Map<String, Object> mtFor(Map<String, Object> st, double i0, String line) {
        Map<String, Object> mt = mm(st.get("mt")); if (mt == null || !truthy(mt.get("tn")) || !str(mt.get("line")).equals(line) || !(num(mt.get("i")) <= i0)) return null;
        Map<String, Object> eta = mm(st.get("eta")); List<Object> nodes = eta == null ? null : l(eta.get("nodes"));
        for (int k = (int) num(mt.get("i")); k <= (int) i0; k++) {
            Object nd = nodes == null ? null : at(nodes, k);
            if (!truthy(nd) || truthy(g(nd, "isBus")) || !truthy(g(nd, "isSub")) || !str(g(nd, "lineName")).equals(line)) return null;
        }
        return mt;
    }
    // ═════════════ s584 — 지하철은 무조건 시간표 기준 (engine/ride-standby.js rsTtList · rsPickDep · rsReplan · rsBoardPin · rsTtStill · rsTtFix · rsShowHold · rsPickTrain 그대로) ═════════════
    static final double TT_PRESS_LATE_MS = 180000, TT_LAG_MS = 45000, TT_SEC_MS = 25000, TT_AHEAD_MS = 10 * 60000, TT_MISS_MS = 240000, TT_FIX_LATE_MS = 240000, TT_FIX_EARLY_MS = 90000;
    static final double SHOW_HOLD_MS = 55000, SHOW_PLAN_MS = 40000, SHOW_LAG_MS = 30000, SHOW_PLAN_OUT_MS = 100000, SHOW_EARLY_MS = 150000, BL_HURRY_MPS = 1.5;
    static double foldMin(double d) { return d - round(d / 1440) * 1440; }
    static double minMs(double m, double now, double tz) { return round(now + foldMin(m - ((now / 60000 + tz) % 1440)) * 60000); }
    static double tzOf(Map<String, Object> st) { Map<String, Object> e = mm(st.get("eta")); return e != null && e.get("tzOffsetMin") != null && fin(e.get("tzOffsetMin")) ? num(e.get("tzOffsetMin")) : 540; }
    static String hmOf(double ms, double tz) { double m = Math.floor(ms / 60000 + tz) % 1440; m = (m + 1440) % 1440; int h = (int) Math.floor(m / 60), k = (int) (m % 60); return (h < 10 ? "0" : "") + h + ":" + (k < 10 ? "0" : "") + k; }
    static Object nodeOf(Map<String, Object> st, double i) { Map<String, Object> e = mm(st.get("eta")); List<Object> ns = e == null ? null : l(e.get("nodes")); return ns == null ? null : at(ns, (int) i); }
    static double[] ttList(Map<String, Object> st, double i, double now) {
        Object n = nodeOf(st, i); double tz = tzOf(st);
        if (!truthy(n) || !truthy(g(n, "isSub")) || truthy(g(n, "isBus"))) return null;
        List<Object> tt = l(g(n, "tt")); if (tt == null || tt.isEmpty() || g(n, "planMin") == null || !fin(g(n, "planMin"))) return null;
        double[] o = new double[tt.size()]; int c = 0;
        for (Object t : tt) if (fin(t)) o[c++] = minMs(num(t), now, tz);
        double[] r = java.util.Arrays.copyOf(o, c); java.util.Arrays.sort(r); return r;
    }
    static double pickDep(double[] a, double m, boolean press, double floor) {
        double pv = Double.NaN, nx = Double.NaN;
        for (double v : a) { if (!Double.isNaN(floor) && v < floor) continue; if (v <= m + (press ? 15000 : TT_LAG_MS)) pv = v; else { nx = v; break; } }
        boolean hp = !Double.isNaN(pv), hn = !Double.isNaN(nx);
        if (press) {
            if (hp && m - pv <= TT_PRESS_LATE_MS && !(hn && nx - m <= 30000 && m - pv > 60000)) return pv;
            if (hn && nx - m <= TT_AHEAD_MS) return nx;
            return hp && m - pv <= TT_AHEAD_MS ? pv : Double.NaN;
        }
        if (hp && m - pv <= 30 * 60000) return pv;
        return hn && nx - m <= 90000 ? nx : Double.NaN;
    }
    static void replan(Map<String, Object> st, double i, double d, double now) {
        Map<String, Object> eta = mm(st.get("eta")); List<Object> ns = eta == null ? null : l(eta.get("nodes")); if (ns == null) return;
        double pv = Double.NaN, tz = tzOf(st), q = Math.abs(d) >= 30000 ? d : 0; if (q == 0) return;
        List<Object> em = l(st.get("etaMs"));
        for (int k = (int) i; k < ns.size(); k++) {
            Map<String, Object> n = mm(ns.get(k)); Object p0 = k > 0 ? ns.get(k - 1) : null;
            if (n == null || n.get("planMin") == null || !fin(n.get("planMin"))) continue;
            double pm = num(n.get("planMin"));
            if (k > i && truthy(n.get("isSub")) && !truthy(n.get("isBus")) && l(n.get("tt")) != null && n.get("xm") != null && fin(n.get("xm")) && truthy(p0) && !or(g(p0, "lineName"), "").equals(or(n.get("lineName"), "")) && !Double.isNaN(pv)) {
                double[] a = ttList(st, k, now); double me = minMs(pm, now, tz), re = pv + num(n.get("xm")) * 1000 - 1000;
                if (a != null) for (double v : a) if (v >= re) { q = v - me; break; }
            }
            pv = minMs(pm, now, tz) + q;
            n.put("planMin", round((pm + q / 60000) * 1000) / 1000.0);
            Map<String, Object> s = stopOf(st, k); if (s != null && fin(s.get("arrMs"))) s.put("arrMs", (double) round(num(s.get("arrMs")) + q));
            if (em != null && k < em.size() && em.get(k) != null && fin(em.get(k))) em.set(k, (double) round(num(em.get(k)) + q));
        }
    }
    static double boardPin(Map<String, Object> st, Map<String, Object> np, double now, boolean press, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")); if (eta != null && eta.get("skipBd") != null) return Double.NaN;
        double ix = num(np.get("idx")); double[] a = ttList(st, ix, now); if (a == null) return Double.NaN;
        Map<String, Object> nx = mm(st.get("nxt")); if (nx != null && num(nx.get("i")) != ix) nx = null;
        double ms = num(np.get("ms")), m = press ? Math.min(ms, now + TT_AHEAD_MS) : ms, D = pickDep(a, m, press, press && nx != null && !truthy(nx.get("pk")) ? num(nx.get("after")) + 5000 : Double.NaN);
        if (Double.isNaN(D)) return Double.NaN;
        replan(st, ix, D - minMs(gn(nodeOf(st, ix), "planMin"), now, tzOf(st)), now);
        np.put("ms", (double) round(press ? D + TT_SEC_MS : Math.max(D + TT_SEC_MS, Math.min(ms, now))));
        np.put("dep", D);
        if (notes != null) notes.add("탄 열차 = 시각표 " + hmOf(D, tzOf(st)) + " 출발(" + ns(ix) + "번)");
        return D;
    }
    static void dropFrom(Map<String, Object> m, double i) { if (m == null) return; for (String k : new ArrayList<String>(m.keySet())) { try { if (Double.parseDouble(k) >= i) m.remove(k); } catch (NumberFormatException e) { } } }
    static void ttUnfreeze(Map<String, Object> st, double i) {
        Map<String, Object> f = mm(st.get("fz")), h = mm(st.get("sh"));
        if (f != null) { dropFrom(mm(f.get("m")), i); dropFrom(mm(f.get("g")), i); }
        if (h != null) dropFrom(mm(h.get("m")), i);
        st.remove("mk"); st.remove("mkFloor"); st.remove("dw"); st.remove("dly"); st.remove("xf"); st.remove("srch");
    }
    static boolean ttStill(Map<String, Object> st, List<Object> tr, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")); List<Object> ps = eta == null ? null : l(eta.get("passes"));
        if (ps == null || st.get("wait") != null || st.get("xw") != null || st.get("xPend") != null || st.get("dt") != null || tr.isEmpty()) return false;
        double pm = maxPass(eta); Map<String, Object> pb = null; int hb = -1;
        for (int k = 0; k < ps.size(); k++) if (truthy(ps.get(k)) && gn(ps.get(k), "idx") == pm) { pb = mm(ps.get(k)); hb = k; }
        if (pb == null || pb.get("dep") == null || now < num(pb.get("dep")) + 90000) return false;
        double i = num(pb.get("idx")), dep = num(pb.get("dep")), nx = Double.NaN; double[] a = ttList(st, i, now); if (a == null) return false;
        for (double v : a) if (v > dep + 5000 && v >= now - 15000) { nx = v; break; }
        if (Double.isNaN(nx) || !(now >= dep + TT_MISS_MS || nx - now <= 60000)) return false;
        Map<String, Object> s = stopOf(st, i); List<Object> rec = new ArrayList<Object>(); for (Object p : tr) if (now - num(at(p, 0)) <= RS_XSTAY_MS) rec.add(p);
        if (s == null || trFrozen(tr) || !nearStop(st, tr, i, now) || !atBoard(st, rec, i)) return false;
        Object lq = tr.get(tr.size() - 1);
        if (rec.size() >= 3 && num(at(rec.get(rec.size() - 1), 0)) - num(at(rec.get(0), 0)) >= 20000) { boolean same = true; for (Object p : rec) if (num(at(p, 1)) != num(at(lq, 1)) || num(at(p, 2)) != num(at(lq, 2))) { same = false; break; } if (same) return false; }
        double tz = tzOf(st);
        notes.add(ns(i) + "번 승차역에 아직 있다 — " + hmOf(dep, tz) + " 열차를 못 탄 것으로 보고 다음 시각표 열차로");
        List<Leg> legs = legsOf(eta); double dl = nx - minMs(gn(nodeOf(st, i), "planMin"), now, tz);
        if (!legs.isEmpty() && legs.get(0).bi == i) {
            ps.remove(hb); replan(st, i, dl, now); ttUnfreeze(st, i); st.remove("rsUndo"); st.remove("mt"); st.remove("bl");
            st.put("wait", obj("i", i, "lat", s.get("lat"), "lng", s.get("lng"), "arrMs", nx + TT_SEC_MS, "since", now, "seen", Boolean.TRUE, "nearTs", now));
            eta.put("boarded", Boolean.FALSE); eta.put("notDeparted", Boolean.TRUE); eta.remove("boardNext"); eta.remove("boardArriveMs");
        } else {
            Map<String, Object> dn = mm(st.get("rsDone")); if (dn == null) { dn = obj(); st.put("rsDone", dn); }
            replan(st, i, dl, now); ttUnfreeze(st, i);
            ps.remove(hb); dn.remove(ik(i)); st.remove("rsUndo"); st.remove("mt");
            st.put("nxt", obj("i", i, "after", nx - 50000, "at", now, "n", 0.0, "ms", nx));
            xwait(st, tr, now, notes);
        }
        return true;
    }
    static boolean ttFix(Map<String, Object> st, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")); List<Object> ps = eta == null ? null : l(eta.get("passes")); double tz = tzOf(st);
        if (ps == null || st.get("wait") != null || st.get("xw") != null || st.get("dt") != null) return false;
        Map<String, Object> pb = null, pj = null;
        for (Object p : ps) if (truthy(p) && g(p, "dep") != null && (pb == null || gn(p, "idx") > num(pb.get("idx")))) pb = mm(p);
        if (pb == null) return false;
        Leg L = null; for (Leg q : legsOf(eta)) if (q.bi == num(pb.get("idx"))) { L = q; break; } if (L == null) return false;
        for (Object p : ps) if (truthy(p) && gn(p, "idx") > num(pb.get("idx")) && gn(p, "idx") <= L.ai && "gps".equals(g(p, "src")) && (pj == null || gn(p, "idx") > num(pj.get("idx")))) pj = mm(p);
        if (pj == null) return false;
        String key = ns(num(pb.get("idx"))) + ":" + ns(num(pj.get("idx"))); if (key.equals(st.get("ttFx"))) return false;
        st.put("ttFx", key);
        Object n = nodeOf(st, num(pj.get("idx"))); if (!truthy(n) || g(n, "planMin") == null) return false;
        double late = num(pj.get("ms")) - (minMs(gn(n, "planMin"), now, tz) + TT_SEC_MS), dep = num(pb.get("dep")), D = Double.NaN; if (late < TT_FIX_LATE_MS && late > -TT_FIX_EARLY_MS) return false;
        double[] a = ttList(st, num(pb.get("idx")), now); if (a == null) return false;
        for (double v : a) if (v <= dep + late + TT_LAG_MS) D = v;
        if (Double.isNaN(D) || D == dep || Math.abs(dep + late - D) > 90000) return false;
        notes.add("탄 열차 바로잡음 — " + hmOf(dep, tz) + " → " + hmOf(D, tz) + "(" + ns(num(pj.get("idx"))) + "번 통과 " + ns(round(late / 1000)) + "초 차이)");
        replan(st, num(pb.get("idx")), D - minMs(gn(nodeOf(st, num(pb.get("idx"))), "planMin"), now, tz), now);
        pb.put("dep", D); pb.put("ms", D + TT_SEC_MS); ttUnfreeze(st, num(pb.get("idx")));
        return true;
    }
    static void showHold(Map<String, Object> st, Map<String, Object> r, String key, double now) {
        Map<String, Object> h = mm(st.get("sh")); if (h == null || !key.equals(h.get("key"))) { h = obj("key", key, "m", obj()); st.put("sh", h); }
        List<Object> arr = l(r.get("arr")), em = l(r.get("etaMs")); if (arr == null || em == null) return;
        Map<String, Object> eta = mm(st.get("eta")), hm = mm(h.get("m")); List<Object> ps = eta == null ? null : l(eta.get("passes")), ns = eta == null ? null : l(eta.get("nodes")); double tz = tzOf(st);
        java.util.HashSet<Integer> dp = new java.util.HashSet<Integer>(); int la = -1, lz = -1; if (ps != null) for (Object p : ps) if (truthy(p) && g(p, "dep") != null) { dp.add((int) gn(p, "idx")); if (st.get("wait") == null && gn(p, "idx") > la) la = (int) gn(p, "idx"); }
        if (la >= 0) for (Leg q : legsOf(eta)) if (q.bi == la) lz = q.ai;
        for (int i = 0; i < em.size(); i++) {
            Object e = em.get(i), n = ns == null ? null : at(ns, i); String ik = ik(i);
            if (e == null || !fin(e) || dp.contains(i) || !truthy(n) || !truthy(g(n, "isSub")) || truthy(g(n, "isBus"))) { hm.remove(ik); continue; }
            double lb = truthy(g(n, "lb")) ? 60000 : 0, ms = num(e) + lb, hv = hm.get(ik) != null ? num(hm.get(ik)) : Double.NaN;
            if (g(n, "planMin") != null && fin(g(n, "planMin"))) {
                double pl = minMs(gn(n, "planMin"), now, tz) + TT_SEC_MS + lb;
                if (ms - pl <= (Double.isNaN(hv) || hv == pl ? SHOW_PLAN_OUT_MS : SHOW_PLAN_MS) && ms - pl > -SHOW_EARLY_MS) { hm.put(ik, pl); if (arr.get(i) != null) arr.set(i, hmOf(pl, tz)); continue; }
                if (ms > pl && i > la && i <= lz) { ms = Math.max(pl, ms - SHOW_LAG_MS); if (arr.get(i) != null) arr.set(i, hmOf(ms, tz)); }
            }
            if (!Double.isNaN(hv) && Math.abs(ms - hv) < SHOW_HOLD_MS) { if (arr.get(i) != null) arr.set(i, hmOf(hv, tz)); } else hm.put(ik, (double) round(ms));
        }
    }
    static void pickTrain(Map<String, Object> st, double i, double ms, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")); double[] a = ttList(st, i, now); double D = Double.NaN;
        if (eta == null || a == null) { notes.add("열차 고르기 — " + ns(i) + "번은 시각표를 모른다"); return; }
        if (maxPass(eta) >= i || doneAt(st, i)) { notes.add("열차 고르기 — " + ns(i) + "번은 이미 탔다"); return; }
        for (double v : a) if (Math.abs(v - ms) <= 45000) { D = v; break; }
        if (Double.isNaN(D) || D < now - 60000) { notes.add("열차 고르기 — 시각표에 없는 시각"); return; }
        replan(st, i, D - minMs(gn(nodeOf(st, i), "planMin"), now, tzOf(st)), now);
        List<Object> lv = l(eta.get("live")); if (lv != null) { List<Object> k = new ArrayList<Object>(); for (Object q : lv) if (!(truthy(q) && gn(q, "idx") >= i)) k.add(q); eta.put("live", k); }
        List<Object> qs = new ArrayList<Object>(), q0 = l(st.get("nxq")); if (q0 != null) for (Object q : q0) if (truthy(q) && gn(q, "i") != i) qs.add(q);
        if (st.get("nxt") != null && gn(st.get("nxt"), "i") != i) qs.add(st.get("nxt"));
        qs.add(obj("i", i, "after", D - 50000, "at", now, "n", 0.0, "ms", D, "pk", 1.0));
        java.util.Collections.sort(qs, new java.util.Comparator<Object>() { @Override public int compare(Object x, Object y) { return Double.compare(gn(x, "i"), gn(y, "i")); } });
        st.put("nxt", qs.remove(0)); if (!qs.isEmpty()) st.put("nxq", qs); else st.remove("nxq");
        if (st.get("xPend") != null && gn(st.get("xPend"), "i") == i) st.remove("xPend");
        Map<String, Object> bl = mm(st.get("bl")), w = mm(st.get("wait")); boolean wi = w != null && num(w.get("i")) == i;
        if (bl != null) { if (wi) { bl.put("askAt", 0.0); bl.remove("cand"); } if (mm(bl.get("x")) != null && num(mm(bl.get("x")).get("i")) == i) bl.remove("x"); }
        if (wi) { w.put("arrMs", D + TT_SEC_MS); eta.put("boardNext", obj("ms", D, "src", "realboard", "allowEarlier", Boolean.TRUE, "maxWaitMin", BL_MAXWAIT_ARR, "tt", 1.0)); eta.remove("boardArriveMs"); }
        notes.add("열차 고르기(" + ns(i) + "번) — " + hmOf(D, tzOf(st)) + " 출발");
    }
    /** 실제로 오는 시각(실시간 lv) — 없으면 시각표 ms (engine rsBlLv) */
    static double blLv(Map<String, Object> b) { return b.get("lv") != null && fin(b.get("lv")) ? num(b.get("lv")) : num(b.get("ms")); }

    static Map<String, Object> xCommit(Map<String, Object> st, double i, double now, double ms) { return xCommit(st, i, now, ms, null, false); }
    /** 눌러서(또는 예약 시각이 되어) 그 구간 차량을 탔다고 기록한다. 되돌릴 때 쓸 이전 통과 기록을 돌려준다. cand = 눌렀을 때 가린 열차 { tn, ms } (없으면 환승 대기가 받아 둔 답). */
    static Map<String, Object> xCommit(Map<String, Object> st, double i, double now, double ms, Map<String, Object> cand) { return xCommit(st, i, now, ms, cand, false); }
    static Map<String, Object> xCommit(Map<String, Object> st, double i, double now, double ms, Map<String, Object> cand, boolean press) {
        Map<String, Object> eta = mm(st.get("eta"));
        List<Object> passes = l(eta.get("passes")); if (passes == null) { passes = new ArrayList<Object>(); eta.put("passes", passes); }
        int hit = -1;
        for (int k = 0; k < passes.size(); k++) if (gn(passes.get(k), "idx") == i) { hit = k; break; }
        Map<String, Object> prev = hit >= 0 ? mm(passes.get(hit)) : null, np = obj("idx", i, "ms", !Double.isNaN(ms) ? ms : now, "src", "gps");
        boardPin(st, np, now, press || Double.isNaN(ms), null);      // s584: 탄 열차를 시각표에 묶는다
        if (hit >= 0) passes.set(hit, np); else passes.add(np);
        Map<String, Object> done = mm(st.get("rsDone")); if (done == null) { done = obj(); st.put("rsDone", done); }
        done.put(ik(i), 1.0);
        st.remove("xw"); st.remove("xPend"); st.put("rsOpen", 0.0);
        legReset(st);
        mtBind(st, i, num(np.get("ms")), now, cand != null ? cand : mtCandX(st, i), null);
        mtqSet(st, i, num(np.get("ms")), now);
        return prev;
    }
    /** s337 — engine/ride-standby.js rsLegReset 그대로: 환승 탑승 확정 때 앞 구간의 보정 · GPS 탐색 · 연속 실패 · 지연 이음 · 내 열차 기억을 지운다(마커 바닥 · 통과 기록 · 시각표는 둔다) */
    static void legReset(Map<String, Object> st) {
        st.remove("mt"); st.remove("rt"); st.remove("srch"); st.remove("sd"); st.remove("dly"); st.remove("mtq");
        Map<String, Object> c = mm(st.get("rtc"));
        if (c != null) { c.remove("fx"); c.remove("why"); c.remove("chk"); c.remove("g"); c.remove("rec"); c.remove("bu"); }
        Map<String, Object> bl = mm(st.get("bl"));
        if (bl != null) { bl.remove("cand"); bl.remove("tn"); bl.remove("ms"); bl.remove("src"); }
    }
    static final double MTQ_AFTER_MS = 45000, MTQ_WIN_MS = 300000;
    /** s337 — rsMtqSet: 탑승했는데 내 열차 번호를 못 붙였으면 곧 한 번 실시간으로 묻도록 표시(실시간 노선 · 같은 노선 다음 역이 있을 때만) */
    static void mtqSet(Map<String, Object> st, double i, double ms, double now) {
        try {
            if (st.get("mt") != null) return;
            Map<String, Object> eta = mm(st.get("eta")); List<Object> nodes = eta == null ? null : l(eta.get("nodes"));
            Object n = nodes == null ? null : at(nodes, (int) i), n1 = nodes == null ? null : at(nodes, (int) i + 1);
            if (!truthy(n) || !truthy(n1) || !truthy(g(n, "isSub")) || truthy(g(n, "isBus")) || !truthy(g(n1, "isSub")) || truthy(g(n1, "isBus")) || !truthy(g(n, "lineName")) || !str(g(n, "lineName")).equals(str(g(n1, "lineName"))) || subwayId(str(g(n, "lineName"))).length() == 0) { st.remove("mtq"); return; }
            st.put("mtq", obj("i", i, "ms", round(ms), "at", now));
        } catch (RuntimeException e) { }
    }
    /** s337 — rsMtqTick: 붙일 차례가 되었으면 실시간 보정(rtArm)을 걸어 번호를 늦게 붙인다 */
    static void mtqTick(Map<String, Object> st, double now, List<Object> notes) {
        Map<String, Object> q = mm(st.get("mtq")); if (q == null) return;
        Map<String, Object> rt0 = mm(st.get("rt"));
        if (st.get("mt") != null || st.get("wait") != null || st.get("xw") != null || (rt0 != null && !truthy(rt0.get("done"))) || now - num(q.get("at")) > MTQ_WIN_MS) { st.remove("mtq"); return; }
        if (now - num(q.get("at")) < MTQ_AFTER_MS || !rtGate(st, now)) return;
        Map<String, Object> eta = mm(st.get("eta")); List<Object> passes = eta == null ? null : l(eta.get("passes"));
        if (passes != null) for (Object p : passes) if (truthy(p) && gn(p, "idx") > num(q.get("i"))) { st.remove("mtq"); return; }
        if (rtArm(st, num(q.get("i")), now, notes)) {
            Map<String, Object> rc = mm(st.get("rtc")); if (rc == null) { rc = obj("n", 0.0); st.put("rtc", rc); } rc.put("why", "mtq");
            st.remove("mtq"); notes.add("내 열차 번호를 붙이려 실시간 확인(" + ns(num(q.get("i"))) + "번 승차)");
        }
    }
    static final double RT_XC_MS = 720000, RT_XC_MIN_M = 400, RT_XC_VMIN = 1, RT_XC_VMAX = 40, RT_XC_FIX_MS = 60000;
    /** s337 — rsRtCross: 실시간 답을 시각표(12분) · GPS 속도(1~40m/s)와 대조해 맞지 않으면 사유를, 맞으면 null */
    static String rtCross(Map<String, Object> st, Map<String, Object> rt, double ms, double now) {
        try {
            double i1 = num(rt.get("i1")); Object emx = st.get("etaMs"); Map<String, Object> mt = mm(st.get("mt")); List<Object> tl = mt == null ? null : l(mt.get("tl"));
            double tb = Double.NaN;
            if (emx != null && at(emx, (int) i1) != null && fin(at(emx, (int) i1))) tb = etaAt(emx, (int) i1);
            if (Double.isNaN(tb) && tl != null) for (Object z : tl) if (num(at(z, 0)) == i1) { tb = num(at(z, 1)); break; }
            if (!Double.isNaN(tb) && Math.abs(ms - tb) > RT_XC_MS) return "시각표와 " + ns(round((ms - tb) / 60000)) + "분 어긋남";
            List<Object> tr = trailOf(st); Object q = null;
            for (int k = tr.size() - 1; k >= 0; k--) { Object f = tr.get(k); if (truthy(f) && fin(at(f, 1)) && fin(at(f, 2)) && (at(f, 3) == null || num(at(f, 3)) <= RT_GOOD_ACC_M)) { q = f; break; } }
            Map<String, Object> sp = stopOf(st, i1);
            if (q != null && sp != null && fin(sp.get("lat")) && fin(sp.get("lng")) && now - num(at(q, 0)) <= RT_XC_FIX_MS) {
                double dm = rsHav(num(at(q, 1)), num(at(q, 2)), num(sp.get("lat")), num(sp.get("lng"))), sec = (ms - now) / 1000;
                if (dm >= RT_XC_MIN_M) { if (sec <= 0) return "GPS 와 어긋남(역까지 " + ns(round(dm)) + "m 인데 이미 도착)"; double v = dm / sec; if (v > RT_XC_VMAX || v < RT_XC_VMIN) return "GPS 와 어긋남(" + toFixed(v, 1) + "m/s)"; }
            }
            return null;
        } catch (RuntimeException e) { return null; }
    }
    static boolean doneAt(Map<String, Object> st, double bi) { Map<String, Object> d = mm(st.get("rsDone")); return d != null && truthy(d.get(ik(bi))); }

    // s266 — engine/ride-standby.js rsAtBoard · rsXwait 의 환승역 도착 판단 그대로
    static final double RS_XNEAR_M = 150, RS_XAUTO_MS = 20000, RS_XSTAY_MS = 30000;
    // s483: last fix is a frozen (stale) coordinate (s457 rule: acc > 20m, >= 4 fixes within 3m for >= 30s) -- engine/ride-standby.js rsTrFrozen
    static boolean trFrozen(List<Object> tr) {
        if (tr.isEmpty()) return false;
        Object q = tr.get(tr.size() - 1), a3 = at(q, 3); if (a3 == null || !fin(a3) || !(num(a3) > 20)) return false;
        int n = 1; double first = num(at(q, 0));
        for (int k = tr.size() - 2; k >= 0; k--) { Object p = tr.get(k); if (rsHav(num(at(p, 1)), num(at(p, 2)), num(at(q, 1)), num(at(q, 2))) > 3) break; n++; first = num(at(p, 0)); }
        return n >= 4 && num(at(q, 0)) - first >= 30000;
    }
    // s483: time of the last fix still standing at the station since t0 (NaN if none) -- engine/ride-standby.js rsLastStill
    static double lastStill(List<Object> tr, Map<String, Object> s, double t0) {
        if (s == null || !fin(s.get("lat")) || !fin(s.get("lng")) || tr == null) return Double.NaN;
        for (int i = tr.size() - 1; i >= 1; i--) {
            Object q = tr.get(i), p = tr.get(i - 1); if (q == null || p == null || !(num(at(q, 0)) >= t0)) break;
            Object a3 = at(q, 3); if (a3 != null && fin(a3) && num(a3) > DOOR_ACC_M) continue;
            double acc = a3 != null && fin(a3) ? Math.min(num(a3), 100) * 0.5 : 0, dt = (num(at(q, 0)) - num(at(p, 0))) / 1000;
            if (rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng"))) - acc > RS_XNEAR_M || !(dt > 0)) continue;
            if (rsHav(num(at(p, 1)), num(at(p, 2)), num(at(q, 1)), num(at(q, 2))) / dt <= 2.5) return num(at(q, 0));
        }
        return Double.NaN;
    }
    static boolean atBoard(Map<String, Object> st, List<Object> tr, double bi) {
        Map<String, Object> s = stopOf(st, bi);
        if (s == null || !fin(s.get("lat")) || !fin(s.get("lng")) || tr.isEmpty()) return false;
        for (int i = tr.size() - 1; i >= 0; i--) {
            Object q = tr.get(i), a3 = at(q, 3);
            double acc = a3 != null && fin(a3) ? Math.min(num(a3), 100) * 0.5 : 0;
            if (rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng"))) - acc > RS_XNEAR_M) continue;
            Object o = null;
            for (int j = i - 1; j >= 0; j--) if (num(at(q, 0)) - num(at(tr.get(j), 0)) >= 20000) { o = tr.get(j); break; }
            if (o == null) return false;
            return rsHav(num(at(o, 1)), num(at(o, 2)), num(at(q, 1)), num(at(q, 2))) / ((num(at(q, 0)) - num(at(o, 0))) / 1000) <= 2.5;
        }
        return false;
    }

    /** 환승 대기: 아직 안 탄 첫 환승 구간이 있고 앞 구간을 내렸으면 st.xw. 예약(xPend)은 그 시각이 되면 확정한다. */
    // s293 (YJ: 환승을 안 눌러도 GPS 로 이동하면 자동 탑승) — engine/ride-standby.js rsXGo 그대로. 확정이면 { 통과 시각(ms), 이유 글 } 을 돌려준다.
    static final double RS_XGO_AWAY_M = 400, RS_XGO_MPS = 4.0, RS_XGO_WIN_SEC = 60, RS_XGO_SPAN_SEC = 15, RS_XGO_FRESH_SEC = 25, RS_XGO_GRACE_MS = 240000;
    /** s500 엔진 rsNearTs: 정류장 150m(정확도 반 · 최대 50m 덜어 냄) 안에 든 마지막 좌표의 시각 — 없으면 NaN. */
    static double nearTs(List<Object> tr, Map<String, Object> s) {
        if (s == null || !fin(s.get("lat")) || !fin(s.get("lng")) || tr == null) return Double.NaN;
        for (int k = tr.size() - 1; k >= 0; k--) { Object a3 = at(tr.get(k), 3); if (rsHav(num(at(tr.get(k), 1)), num(at(tr.get(k), 2)), num(s.get("lat")), num(s.get("lng"))) - Math.min(a3 != null && fin(a3) ? num(a3) : 0, 100) * 0.5 <= RS_XNEAR_M) return num(at(tr.get(k), 0)); }
        return Double.NaN;
    }
    static Object[] xGo(Map<String, Object> st, List<Object> tr, double now, double bi, double depMs) {
        Map<String, Object> s = stopOf(st, bi);
        if (s == null || !fin(s.get("lat")) || !fin(s.get("lng"))) return null;
        Map<String, Object> g = mm(st.get("xGo"));
        if (g == null || num(g.get("i")) != bi) { g = obj("i", bi, "ts", 0.0); st.put("xGo", g); }
        if (!tr.isEmpty() && atBoard(st, tr, bi)) { double nt = nearTs(tr, s); g.put("ts", Math.max(num(g.get("ts")), Double.isNaN(nt) ? now : nt)); }      // s500: 역에 있던 그 좌표의 시각(엔진 rsNearTs)
        if (num(g.get("ts")) > 0 && !tr.isEmpty()) {
            Object last = null;
            for (int k = tr.size() - 1; k >= 0; k--) { Object a3 = at(tr.get(k), 3); if (a3 == null || !fin(a3) || num(a3) <= 150) { last = tr.get(k); break; } }
            if (last != null && now - num(at(last, 0)) <= RS_XGO_FRESH_SEC * 1000) {
                double dl = rsHav(num(at(last, 1)), num(at(last, 2)), num(s.get("lat")), num(s.get("lng")));
                if (dl >= RS_XGO_AWAY_M) {
                    List<Object> win = new ArrayList<Object>();
                    for (Object q : tr) { Object a3 = at(q, 3); if (now - num(at(q, 0)) <= RS_XGO_WIN_SEC * 1000 && (a3 == null || !fin(a3) || num(a3) <= 150)) win.add(q); }
                    if (win.size() >= 3) {
                        Object f0 = win.get(0), f1 = win.get(win.size() - 1); double dt = (num(at(f1, 0)) - num(at(f0, 0))) / 1000;
                        if (dt >= RS_XGO_SPAN_SEC) { double sp = rsHav(num(at(f0, 1)), num(at(f0, 2)), num(at(f1, 1)), num(at(f1, 2))) / dt; if (sp >= RS_XGO_MPS) { Map<String, Object> bl1 = mm(st.get("bl")), bx1 = bl1 == null ? null : mm(bl1.get("x")); double ex0 = (bx1 != null && num(bx1.get("i")) == bi && bx1.get("early") != null && fin(bx1.get("early"))) ? num(bx1.get("early")) : Double.NaN, gts = num(g.get("ts")), ms0 = (!Double.isNaN(ex0) && ex0 >= gts - 120000 && ex0 <= num(at(f1, 0))) ? ex0 : gts; return new Object[] { ms0, "역에서 " + Math.round(dl) + "m · " + String.format(java.util.Locale.US, "%.1f", sp) + "m/s" + (ms0 == ex0 ? " · 시각표 열차" : "") }; } }
                    }
                }
            }
        }
        // s500: 지하역 — 다시 잡힌 위치 한 점이 승차역에서 1km 넘게 떨어진 이 구간의 앞 역(300m 안)이고 걷는 속도로 못 갈 거리면 탄 것(engine/ride-standby.js rsXGo 그대로)
        if (num(g.get("ts")) > 0 && !tr.isEmpty()) {
            Object fq = null; int fk;
            for (fk = tr.size() - 1; fk >= 0; fk--) { Object a3 = at(tr.get(fk), 3); if (a3 == null || !fin(a3) || num(a3) <= RS_XFAR_ACC_M) { fq = tr.get(fk); break; } }
            double ln0 = Double.NaN;
            for (fk = tr.size() - 1; fk >= 0; fk--) { Object q = tr.get(fk), a3 = at(q, 3); if (rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng"))) - Math.min(a3 != null && fin(a3) ? num(a3) : 0, 100) * 0.5 <= RS_XNEAR_M) { ln0 = num(at(q, 0)); break; } }
            if (Double.isNaN(ln0)) ln0 = num(g.get("ts"));
            if (fq != null && now - num(at(fq, 0)) <= RS_XFAR_FRESH_MS && num(at(fq, 0)) > ln0) {
                double fd = rsHav(num(at(fq, 1)), num(at(fq, 2)), num(s.get("lat")), num(s.get("lng")));
                if (fd >= RS_XFAR_M && fd / Math.max(1, (num(at(fq, 0)) - ln0) / 1000) >= RS_XFAR_MPS) {
                    Leg lg = null; for (Leg q : legsOf(mm(st.get("eta")))) if (q.bi == (int) bi) { lg = q; break; }
                    int hitN = -1;
                    if (lg != null) for (int fj = (int) bi + 1; fj <= lg.ai; fj++) {
                        Map<String, Object> s2 = stopOf(st, fj); Object a3 = at(fq, 3);
                        if (s2 != null && fin(s2.get("lat")) && fin(s2.get("lng")) && rsHav(num(at(fq, 1)), num(at(fq, 2)), num(s2.get("lat")), num(s2.get("lng"))) - Math.min(a3 != null && fin(a3) ? num(a3) : 0, 100) * 0.5 <= RS_XFAR_NEAR_M) { hitN = fj; break; }
                    }
                    if (hitN >= 0) {
                        Map<String, Object> bl0 = mm(st.get("bl")), bx = bl0 == null ? null : mm(bl0.get("x"));
                        double ex = (bx != null && num(bx.get("i")) == bi && bx.get("early") != null && fin(bx.get("early"))) ? num(bx.get("early")) : Double.NaN;
                        double ms = (!Double.isNaN(ex) && ex >= ln0 - 120000 && ex <= num(at(fq, 0))) ? ex : ln0;
                        return new Object[] { ms, "다시 잡힌 위치가 " + hitN + "번 역 부근(승차역에서 " + Math.round(fd) + "m)" + (ms == ex ? " · 시각표 열차" : ""), (double) hitN, num(at(fq, 0)) };
                    }
                }
            }
        }
        if (!Double.isNaN(depMs) && !Double.isInfinite(depMs) && now - depMs >= RS_XGO_GRACE_MS) return new Object[] { depMs, "계획 출발 " + Math.round((now - depMs) / 60000) + "분 뒤까지 증거가 없어 시각표대로" };
        return null;
    }
    static final double RS_XFAR_M = 1000, RS_XFAR_MPS = 2.5, RS_XFAR_ACC_M = 300, RS_XFAR_FRESH_MS = 60000, RS_XFAR_NEAR_M = 300;
    // ★ s432 — engine/ride-standby.js rsSkipAhead 와 같은 로직: 계획한 승차역 대신 앞 역(승차역 뒤 · 내릴 역 앞)에서 45초 넘게 걷는 속도 이하로 머물면 그 역을 승차역으로 옮긴다.
    static final double RS_SKIP_WIN_MS = 60000, RS_SKIP_SPAN_MS = 40000, RS_SKIP_FRESH_MS = 30000, RS_SKIP_MPS = 2.0, RS_SKIP_NEAR_M = 150;
    static void skipAhead(Map<String, Object> st, List<Object> tr, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta"));
        if (eta == null || st.get("wait") != null || st.get("dt") != null || eta.get("skipBd") != null || tr.isEmpty()) return;
        List<Object> nodes = l(eta.get("nodes")); if (nodes == null) return;
        List<Leg> legs = legsOf(eta); double pm = maxPass(eta); Leg L = null; int i, j, k;
        for (i = 1; i < legs.size(); i++) { if (pm >= legs.get(i).bi || doneAt(st, legs.get(i).bi)) continue; L = legs.get(i); break; }
        if (L == null || !"sub".equals(L.mode) || L.ai - L.bi < 2) return;
        Map<String, Object> xg = mm(st.get("xGo"));
        if (xg != null && num(xg.get("i")) == L.bi && has(xg.get("ts")) && num(xg.get("ts")) > 0) return;
        Object last = tr.get(tr.size() - 1);
        if (now - num(at(last, 0)) > RS_SKIP_FRESH_MS || (at(last, 3) != null && fin(at(last, 3)) && num(at(last, 3)) > 60)) return;
        if (atBoard(st, tr, L.bi) || alightGps(st, tr, L.bi)) return;
        List<Object> win = new ArrayList<Object>();
        for (i = tr.size() - 1; i >= 0; i--) { if (num(at(last, 0)) - num(at(tr.get(i), 0)) > RS_SKIP_WIN_MS) break; win.add(0, tr.get(i)); }
        if (win.size() < 3 || num(at(last, 0)) - num(at(win.get(0), 0)) < RS_SKIP_SPAN_MS) return;
        Object w0 = win.get(0);
        if (rsHav(num(at(w0, 1)), num(at(w0, 2)), num(at(last, 1)), num(at(last, 2))) / ((num(at(last, 0)) - num(at(w0, 0))) / 1000) > RS_SKIP_MPS) return;
        int best = -1; double bestD = 1e9;
        for (j = L.bi + 1; j < L.ai; j++) {
            Map<String, Object> s = stopOf(st, j); if (s == null || !fin(s.get("lat")) || !fin(s.get("lng"))) continue;
            boolean ok = true;
            for (i = 0; i < win.size(); i++) {
                Object q = win.get(i); double acc = at(q, 3) != null && fin(at(q, 3)) ? Math.min(num(at(q, 3)), 100) * 0.5 : 0;
                if (rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng"))) - acc > RS_SKIP_NEAR_M) { ok = false; break; }
            }
            if (!ok) continue;
            double d = rsHav(num(at(last, 1)), num(at(last, 2)), num(s.get("lat")), num(s.get("lng")));
            if (d < bestD) { bestD = d; best = j; }
        }
        if (best < 0) return;
        Object nb = at(nodes, L.bi), nj = at(nodes, best);
        List<Object> ps = l(eta.get("passes")); if (ps == null) { ps = new ArrayList<Object>(); eta.put("passes", ps); }
        int m = pm < 0 ? 0 : (int) pm, cnt = best - 1 - m; double lastMs = now; double[] ms2 = new double[best + 1]; java.util.Arrays.fill(ms2, Double.NaN);
        for (k = 0; k < ps.size(); k++) { Object pk = ps.get(k); if (pk != null && gn(pk, "idx") == m && has(g(pk, "ms"))) lastMs = Math.min(gn(pk, "ms"), now); }
        for (j = m + 1; j <= best - 1; j++) {
            ms2[j] = round(lastMs + (now - lastMs) * (j - m) / (cnt > 0 ? cnt : 1));
            if (j != best - 1 && at(nodes, j) != null && truthy(g(at(nodes, j), "isWalk"))) continue;
            int h = -1; for (k = 0; k < ps.size(); k++) if (ps.get(k) != null && gn(ps.get(k), "idx") == j) { h = k; break; }
            Map<String, Object> np = obj("idx", j, "ms", ms2[j], "src", "gps");
            if (h >= 0) ps.set(h, np); else ps.add(np);
        }
        Object tzo = eta.get("tzOffsetMin"); double tz = tzo != null && fin(tzo) ? num(tzo) : 540;
        double ref = nj != null && has(g(nj, "planMin")) ? gn(nj, "planMin") : Double.NaN;
        if (!Double.isNaN(ref)) {
            double delta = dtPlanMin(now + RS_DT_FALLBACK_MS, tz, ref) - ref;
            for (j = 0; j < nodes.size(); j++) {
                Map<String, Object> nd = mm(nodes.get(j)); if (nd == null || !has(nd.get("planMin"))) continue;
                if (j >= best) nd.put("planMin", num(nd.get("planMin")) + delta);
                else if (j < ms2.length && !Double.isNaN(ms2[j])) nd.put("planMin", dtPlanMin(ms2[j], tz, ref));
            }
        }
        Map<String, Object> ny = mm(st.get("notYet")); if (ny != null) for (j = 1; j < best; j++) ny.remove(ik(j));
        Map<String, Object> fd = mm(st.get("fired")); if (fd == null) { fd = obj(); st.put("fired", fd); }
        Map<String, Object> cfg = mm(st.get("cfg")); List<Object> tgs = cfg == null ? null : l(cfg.get("targets"));
        if (tgs != null) for (k = 0; k < tgs.size(); k++) if (tgs.get(k) != null && gn(tgs.get(k), "nodeIdx") < best) for (int r2 = 0; r2 <= 2; r2++) fd.put(ns(gn(tgs.get(k), "nodeIdx")) + "_" + r2, 1.0);
        eta.put("skipBd", obj("from", L.bi, "to", best, "at", now));
        notes.add("승차역 이동 " + L.bi + "→" + best + "번(" + (nb != null ? or(g(nb, "name"), "") : "") + " 대신 " + (nj != null ? or(g(nj, "name"), "") : "") + "에서 기다림 " + ns(round(bestD)) + "m)");
    }
    // s535 (engine rsLegJump): 첫 승차 대기 중인데 대기 정류장에서 400m 넘게 떨어진 뒤 지하철 구간의 승차역(머묾) · 그 노선 역 부근(열차 속도)에 있으면 앞 구간을 건너뛴다
    static final double RS_LJ_FAR_M = 400, RS_LJ_RIDE_M = 300, RS_LJ_RIDE_MPS = 4;
    static void legJump(Map<String, Object> st, List<Object> tr, double now, List<Object> notes) {
        Map<String, Object> w = mm(st.get("wait")), eta = mm(st.get("eta"));
        if (w == null || eta == null || tr.isEmpty() || carOn(st)) return;
        Object q = tr.get(tr.size() - 1);
        if (now - num(at(q, 0)) > 30000 || (at(q, 3) != null && fin(at(q, 3)) && num(at(q, 3)) > 100) || !fin(w.get("lat")) || !fin(w.get("lng"))) return;
        double wlat = num(w.get("lat")), wlng = num(w.get("lng")), qa = num(at(q, 1)), qo = num(at(q, 2));
        if (rsHav(qa, qo, wlat, wlng) < RS_LJ_FAR_M) return;
        List<Object> nodes = l(eta.get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        List<Leg> legs = legsOf(eta); Leg L = null; int hit = -1, i, j, k; double wi = num(w.get("i"));
        double acc = at(q, 3) != null && fin(at(q, 3)) ? Math.min(num(at(q, 3)), 100) * 0.5 : 0, sp = 0; Object o = null;
        for (j = tr.size() - 2; j >= 0; j--) if (num(at(q, 0)) - num(at(tr.get(j), 0)) >= 10000) { o = tr.get(j); break; }
        if (o != null && num(at(q, 0)) - num(at(o, 0)) <= 90000) sp = rsHav(num(at(o, 1)), num(at(o, 2)), qa, qo) / ((num(at(q, 0)) - num(at(o, 0))) / 1000);
        for (i = 0; i < legs.size() && L == null; i++) {
            Leg lg = legs.get(i);
            if (lg.bi <= wi || !"sub".equals(lg.mode)) continue;
            if (atBoard(st, tr, lg.bi)) { L = lg; hit = lg.bi; break; }
            if (sp < RS_LJ_RIDE_MPS) continue;
            for (j = lg.bi + 1; j <= lg.ai; j++) { Map<String, Object> s2 = stopOf(st, j); if (s2 != null && fin(s2.get("lat")) && fin(s2.get("lng")) && rsHav(qa, qo, num(s2.get("lat")), num(s2.get("lng"))) - acc <= RS_LJ_RIDE_M) { L = lg; hit = j; break; } }
        }
        if (L == null) return;
        List<Object> ps = l(eta.get("passes")); if (ps == null) { ps = new ArrayList<Object>(); eta.put("passes", ps); }
        for (k = (int) wi; k <= L.bi - 1; k++) { if (k != L.bi - 1 && at(nodes, k) != null && truthy(g(at(nodes, k), "isWalk"))) continue; ljPut(ps, k, now); }
        if (hit > L.bi) {
            Object a = at(nodes, L.bi), b = at(nodes, hit);
            double gm = (a != null && b != null && fin(g(a, "planMin")) && fin(g(b, "planMin"))) ? gn(b, "planMin") - gn(a, "planMin") : 0; gm = gm - Math.round(gm / 1440) * 1440;
            ljPut(ps, L.bi, now - Math.max(0, gm) * 60000); ljPut(ps, hit, now);
        }
        Map<String, Object> ny = mm(st.get("notYet")); if (ny != null) for (k = 0; k <= hit; k++) ny.remove(ik(k));
        Map<String, Object> fd = mm(st.get("fired")); if (fd == null) { fd = obj(); st.put("fired", fd); }
        Map<String, Object> cfg = mm(st.get("cfg")); List<Object> tgs = cfg == null ? null : l(cfg.get("targets"));
        if (tgs != null) for (k = 0; k < tgs.size(); k++) if (tgs.get(k) != null && gn(tgs.get(k), "nodeIdx") < L.bi) for (int r2 = 0; r2 <= 2; r2++) fd.put(ns(gn(tgs.get(k), "nodeIdx")) + "_" + r2, 1.0);
        eta.put("boarded", Boolean.TRUE); eta.put("notDeparted", Boolean.FALSE); st.remove("wait"); blClear(st);
        eta.put("legJump", obj("from", wi, "to", (double) L.bi, "at", now));
        if (hit == L.bi) st.put("xReach", obj("i", (double) L.bi, "at", (double) round(now)));      // s543 (engine rsLegJump)
        Object nL = at(nodes, L.bi), nH = at(nodes, hit);
        notes.add("앞 구간 건너뜀 " + ns(wi) + "→" + L.bi + "번(" + (nL != null ? or(g(nL, "name"), "") : "") + (hit > L.bi ? " 열차 타고 " + (nH != null && or(g(nH, "name"), "").length() > 0 ? or(g(nH, "name"), "") : String.valueOf(hit)) + " 부근" : " 승강장") + " · 대기 정류장에서 " + ns(round(rsHav(qa, qo, wlat, wlng))) + "m)");
    }
    private static void ljPut(List<Object> ps, int idx, double ms) {
        Map<String, Object> np = obj("idx", (double) idx, "ms", (double) round(ms), "src", "gps"); int z = -1;
        for (int y = 0; y < ps.size(); y++) if (ps.get(y) != null && gn(ps.get(y), "idx") == idx) { z = y; break; }
        if (z >= 0) ps.set(z, np); else ps.add(np);
    }
    static void xwait(Map<String, Object> st, List<Object> tr, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta"));
        if (st.get("wait") != null || eta == null || carOn(st)) { st.remove("xw"); st.remove("xPend"); return; }      // s511: 차로 경유지까지 가는 동안은 환승 대기를 걸지 않는다
        List<Leg> legs = legsOf(eta); double pm = maxPass(eta); Leg L = null; int i;
        Object cbo = eta.get("carBd"); double cb = cbo != null && fin(cbo) ? num(cbo) : Double.NaN;
        for (i = 1; i < legs.size(); i++) { if (pm >= legs.get(i).bi || doneAt(st, legs.get(i).bi)) continue; if (!Double.isNaN(cb) && pm < cb && legs.get(i).bi <= cb) continue; L = legs.get(i); break; }
        if (L == null) { st.remove("xw"); st.remove("xPend"); return; }
        Object etaMs = st.get("etaMs");
        double dep = hasEta(etaMs, L.bi) ? etaAt(etaMs, L.bi) : Double.NaN;
        if (Double.isNaN(dep)) { Map<String, Object> sp = stopOf(st, L.bi); dep = sp != null && fin(sp.get("arrMs")) ? num(sp.get("arrMs")) : Double.NaN; }
        double prevAt = hasEta(etaMs, L.bi - 1) ? etaAt(etaMs, L.bi - 1) : Double.NaN;
        boolean alit = st.get("xAl") != null && num(st.get("xAl")) == L.bi;
        if (Double.isNaN(dep) || !(alit || pm >= L.bi - 1 || (!Double.isNaN(prevAt) && prevAt <= now) || alightGps(st, tr, L.bi) || atBoard(st, tr, L.bi))) {
            st.remove("xw");
            if (st.get("xPend") != null && gn(st.get("xPend"), "i") != L.bi) st.remove("xPend");
            return;
        }
        if (!alit) {
            st.put("xAl", (double) L.bi);
            if (pm < L.bi - 1) {        // 버스 하차를 통과로 적어 시각 기준을 환승 칸으로
                List<Object> ps = l(eta.get("passes")); if (ps == null) { ps = new ArrayList<Object>(); eta.put("passes", ps); }
                int pe = L.bi - 1; boolean has = false;
                for (Object pq : ps) if (truthy(pq) && gn(pq, "idx") >= pe) has = true;
                if (!has && pe >= 1) { double pms = !Double.isNaN(prevAt) && prevAt <= now ? prevAt : now; ps.add(obj("idx", (double) pe, "ms", pms, "src", "gps")); notes.add("환승역 도착으로 " + pe + "번 하차 통과 기록"); }
            }
        }
        Map<String, Object> old = mm(st.get("xw")), keep = (old != null && gn(old, "i") == L.bi) ? old : null;
        st.put("xw", obj("i", L.bi, "k", L.k, "mode", L.mode, "line", L.line, "name", L.name, "arrMs", dep, "seen", keep != null ? truthy(keep.get("seen")) : (st.get("xSeen") != null && num(st.get("xSeen")) == L.bi), "shr", keep != null && truthy(keep.get("shr")), "fold", keep != null && truthy(keep.get("fold"))));
        Map<String, Object> xwN = mm(st.get("xw"));
        // s535 (engine rsXwait): GPS 로 환승 지점에 닿은 게 보이면 [환승] 버튼을 바로 연다
        if ((st.get("xArr") == null || num(st.get("xArr")) != L.bi) && (alightGps(st, tr, L.bi) || atBoard(st, tr, L.bi))) { st.put("xArr", (double) L.bi); notes.add("환승 지점 도착 — 환승 버튼 열림"); }
        Map<String, Object> xrc = mm(st.get("xReach"));
        if ("sub".equals(L.mode) && L.k >= 1 && L.k - 1 < legs.size() && !"sub".equals(legs.get(L.k - 1).mode) && !(xrc != null && num(xrc.get("i")) == L.bi) && atBoard(st, tr, L.bi)) xReachSet(st, L.bi, nearTs(tr, stopOf(st, L.bi)), now, notes);      // s543 (engine rsXwait)
        if (st.get("xPend") == null && "sub".equals(L.mode) && xwN != null && fin(xwN.get("arrMs"))) {
            // s266: 시각표 다음 차 시각이 지나면(RS_XAUTO_MS 뒤) 탄 것으로 하고 이후 GPS 영점이 바로잡는다 — engine/ride-standby.js rsXwait 그대로
            Map<String, Object> bl0 = mm(st.get("bl")), bx = bl0 == null ? null : mm(bl0.get("x"));
            if (bx != null && num(bx.get("i")) != L.bi) bx = null;
            Map<String, Object> xa = mm(st.get("xwAt"));
            if (xa == null || num(xa.get("i")) != L.bi) st.put("xwAt", obj("i", (double) L.bi, "at", now));
            // s483: non-realtime line -- platform GPS after the timetable train time = late train; marker waits at this station (engine rsXwait)
            List<Object> eNodes = l(eta.get("nodes")); if (eNodes == null) eNodes = new ArrayList<Object>();
            if (nrtLeg(eNodes, L.bi, L.bi + 1) && now >= num(xwN.get("arrMs")) && !trFrozen(tr)) {
                List<Object> trS = new ArrayList<Object>(); for (Object q : tr) if (now - num(at(q, 0)) <= RS_XSTAY_MS) trS.add(q);
                if (atBoard(st, trS, L.bi)) st.put("xBd", (double) L.bi);
            }
            boolean still = xStill(st, tr, now, L.bi);      // s543 (engine rsXStill): 열차 시각이 지나도 아직 승차역에 서 있으면 못 탄 것
            Object[] go = xGo(st, tr, now, L.bi, still ? Double.NaN : num(xwN.get("arrMs")));      // s293: 안 눌러도 GPS 로 이동이 보이면 자동 승차
            if (go != null) {
                xCommit(st, L.bi, now, (Double) go[0]);
                if (go.length > 3) {        // s500: 다시 잡힌 위치의 역도 통과로
                    List<Object> ps2 = l(eta.get("passes")); if (ps2 == null) { ps2 = new ArrayList<Object>(); eta.put("passes", ps2); }
                    int gh = -1; for (int gk = 0; gk < ps2.size(); gk++) if (gn(ps2.get(gk), "idx") == (Double) go[2]) gh = gk;
                    Map<String, Object> gp = obj("idx", go[2], "ms", (double) round((Double) go[3]), "src", "gps"); if (gh >= 0) ps2.set(gh, gp); else ps2.add(gp);
                }
                notes.add("환승 열차 자동 탑승(" + L.bi + "번) — " + go[1]); return;
            }
            if (bx != null && bx.get("ms") != null && still && now - num(xwN.get("arrMs")) >= RS_XAUTO_MS) {      // s543: 못 탔다 — 시각표대로 탔다고 보지 않는다(75초 뒤 다음 열차를 묻는다)
                if (!(bx.get("miss") != null && num(bx.get("miss")) == num(bx.get("ms"))) && now - num(bx.get("ms")) >= RS_XAUTO_MS) { bx.put("miss", num(bx.get("ms"))); notes.add("환승 열차 시각이 지났는데 아직 " + L.bi + "번 역 — 못 탔다고 보고 다음 열차를 묻는다"); }
                return;
            }
            if (bx != null && bx.get("ms") != null && now - num(xwN.get("arrMs")) >= RS_XAUTO_MS) { xCommit(st, L.bi, now, num(xwN.get("arrMs"))); notes.add("환승 열차 시각표 출발(" + L.bi + "번) — 시각표대로 탔다고 보고 이어서 GPS 영점"); return; }
            if (bx != null && bx.get("ms") == null && num(bx.get("n")) >= BLX_MAXTRY && !(st.get("xFree") != null && num(st.get("xFree")) == L.bi)) { st.put("xFree", (double) L.bi); notes.add("환승 시각표 다음 차를 못 구함 — 위치 판단으로"); }
        }
        if (st.get("xPend") != null && gn(st.get("xPend"), "i") == L.bi && dep - now <= RS_EARLY_MS) {
            Object lvO = mm(st.get("xPend")).get("lv"), ltnO = mm(st.get("xPend")).get("ltn"); Map<String, Object> pv = xCommit(st, L.bi, now, fin(lvO) ? num(lvO) : Double.NaN, (fin(lvO) && truthy(ltnO)) ? obj("tn", str(ltnO), "ms", num(lvO)) : null); notes.add("환승 예약 확정(" + L.bi + "번)");
            if (st.get("rsUndo") != null && truthy(mm(st.get("rsUndo")).get("x"))) mm(st.get("rsUndo")).put("prev", pv);
        }
    }
    static String contrast(Object hex) {
        String h = hex == null ? "" : str(hex);
        if (h.startsWith("#")) h = h.substring(1);
        if (h.length() != 6 || !h.matches("[0-9a-fA-F]{6}")) return "#ffffff";
        int n = Integer.parseInt(h, 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
        return (0.299 * r + 0.587 * g + 0.114 * b) > 170 ? "#121214" : "#ffffff";
    }

    // ═════════════ s229 역까지 이동 (engine/ride-standby.js rsDt* 의 포팅) ═════════════
    static final double RS_DT_ARRIVE_M = 150, RS_DT_PLATFORM_SEC = 120, RS_DT_TT_WAIT_MS = 10000, RS_DT_FALLBACK_MS = 300000;
    static final class DtInfo { String name; double distM = Double.NaN, etaSec = Double.NaN, i = Double.NaN; boolean arrived, car; }
    /** 경로의 첫 지하철 구간 승차 노드(앞에 버스 구간이 있을 때만) — { i, k, name, line, lat, lng } 또는 null */
    static Map<String, Object> dtTarget(Map<String, Object> st) {
        Map<String, Object> eta = st == null ? null : mm(st.get("eta")); if (eta == null) return null;
        if (carOn(st)) return carTarget(st);
        List<Leg> legs = legsOf(eta); List<Object> nodes = l(eta.get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        double pm = maxPass(eta);
        for (int k = 0; k < legs.size(); k++) {
            if (!"sub".equals(legs.get(k).mode)) continue;
            if (k == 0) return null;
            int bi = legs.get(k).bi; Map<String, Object> s = stopOf(st, bi);
            for (int q0 = bi - 1; s == null && q0 >= bi - 3 && q0 >= 1; q0--) s = stopOf(st, q0);
            if (s == null || !fin(s.get("lat")) || !fin(s.get("lng"))) return null;
            if (pm >= bi - 1 || doneAt(st, bi)) return null;
            Object nb = at(nodes, bi); String nm = nb != null ? or(g(nb, "name"), "") : "";
            return obj("i", bi, "k", legs.get(k).k, "name", nm + (nm.length() > 0 && !nm.endsWith("역") ? "역" : ""), "line", legs.get(k).line, "lat", s.get("lat"), "lng", s.get("lng"));
        }
        return null;
    }
    /** 역에 닿았고 아직 이어 붙이기 전이면 시각표 질문 { i, line, from, to, atMin, baseMs } — 아니면 null */
    static Map<String, Object> detourQuery(Map<String, Object> req) {
        Map<String, Object> st = req == null ? null : mm(req.get("state"));
        if (st == null || mm(st.get("eta")) == null || mm(st.get("dt")) == null || !(truthy(mm(st.get("dt")).get("arr")) || truthy(mm(st.get("dt")).get("car"))) || !fin(req.get("nowMs"))) return null;
        int i = (int) num(mm(st.get("dt")).get("i")); List<Object> nodes = l(mm(st.get("eta")).get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        Object n = i >= 0 && i < nodes.size() ? nodes.get(i) : null, nx = i + 1 >= 0 && i + 1 < nodes.size() ? nodes.get(i + 1) : null;
        if (!truthy(n) || !truthy(g(n, "isSub")) || truthy(g(n, "isBus")) || !truthy(g(n, "lineName")) || !truthy(g(n, "name"))) return null;
        Object tzo = mm(st.get("eta")).get("tzOffsetMin");
        Map<String, Object> dq = mm(st.get("dt")); double base0 = truthy(dq.get("car")) && has(dq.get("eta")) ? Math.max(num(dq.get("eta")), num(req.get("nowMs"))) : num(req.get("nowMs"));      // s511: 차로 가는 중이면 경유지 도착 예상 시각 기준
        double tz = tzo != null && fin(tzo) ? num(tzo) : 540, at0 = base0 + RS_DT_PLATFORM_SEC * 1000;
        if (truthy(dq.get("car"))) {                                    // s527: 차로 가는 동안에도 1분마다(잡아 둔 열차를 놓치게 되면 15초 만에) 시각표 · 확정 뒤에는 놓치지 않는 한 묻지 않는다
            double now = num(req.get("nowMs")); boolean arr = truthy(dq.get("arr"));
            if (!arr) { if (!has(dq.get("le"))) return null; at0 = now + num(dq.get("le")) * 1000 + RS_DT_PLATFORM_SEC * 1000; }
            boolean held = has(dq.get("pdep")) && at0 <= num(dq.get("pdep")); boolean hasPq = has(dq.get("pq")); double pq = hasPq ? num(dq.get("pq")) : 0;
            if (arr) { if (held) return null; }
            else if (held ? (truthy(dq.get("fx")) || (hasPq && now - pq < RS_CAR_TT_EVERY_MS)) : (hasPq && now - pq < (has(dq.get("pdep")) ? RS_CAR_TT_MISS_MS : RS_CAR_TT_EVERY_MS))) return null;
        }
        return obj("i", i, "line", g(n, "lineName"), "from", g(n, "name"), "to", truthy(nx) && truthy(g(nx, "name")) ? g(nx, "name") : "", "atMin", Math.floor((((at0 / 60000 + tz) % 1440) + 1440) % 1440), "baseMs", at0);
    }
    static void dtActStart(Map<String, Object> st, double now, List<Object> notes) {
        if (st.get("dt") != null || st.get("wait") != null) return;
        Map<String, Object> tg = dtTarget(st); if (tg == null) return;
        st.put("dt", obj("i", tg.get("i"), "name", tg.get("name"), "at", now)); st.put("offOn", 0.0); st.put("offAlertAt", 0.0); st.put("rsOpen", 0.0);
        notes.add("역까지 이동 시작(" + str(tg.get("name")) + ")");
    }
    static double dtPlanMin(double ms, double tz, double ref) {
        double m = Math.floor((((ms / 60000 + tz) % 1440) + 1440) % 1440), best = m;
        for (int k = -1; k <= 1; k++) { double c = m + 1440 * k; if (Math.abs(c - ref) < Math.abs(best - ref)) best = c; }
        return round(best);
    }
    static void dtRebase(Map<String, Object> st, Map<String, Object> tg, double now, Map<String, Object> tt, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")); List<Object> nodes = l(eta.get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        int bi = (int) num(tg.get("i")), j, k; Object tzo = eta.get("tzOffsetMin");
        double tz = tzo != null && fin(tzo) ? num(tzo) : 540;
        List<Object> passes = l(eta.get("passes")); if (passes == null) { passes = new ArrayList<Object>(); eta.put("passes", passes); }
        double plat = now + RS_DT_PLATFORM_SEC * 1000, dep = Double.NaN; Object etaMs = st.get("etaMs");
        double planDep = etaMs != null && hasEta(etaMs, bi) ? etaAt(etaMs, bi) : Double.NaN; String src = "";
        if (tt != null && num(tt.get("i")) == bi && has(tt.get("depMin")) && tt.get("nowM") != null) {
            double d = num(tt.get("depMin")) - num(tt.get("nowM")); if (d < -720) d += 1440; if (d > 720) d -= 1440;
            if (d >= 0 && d <= 45) { dep = (plat - (plat % 60000)) + d * 60000 + 30000; if (dep < plat) dep = plat; src = "tt"; }
        }
        if (Double.isNaN(dep)) { if (!Double.isNaN(planDep) && planDep >= plat) { dep = planDep; src = "plan"; } else { dep = plat + RS_DT_FALLBACK_MS; src = "wait"; } }
        double ref = Double.NaN; Object nb = at(nodes, bi);
        if (nb != null && has(g(nb, "planMin"))) ref = gn(nb, "planMin");
        if (Double.isNaN(ref)) { for (j = bi; j < nodes.size(); j++) { Object nj = nodes.get(j); if (nj != null && has(g(nj, "planMin"))) { ref = gn(nj, "planMin"); break; } } }
        int m = 0; double lastMs = now;
        for (k = 0; k < passes.size(); k++) { Object pk = passes.get(k); if (pk != null && gn(pk, "idx") < bi && gn(pk, "idx") > m) { m = (int) gn(pk, "idx"); lastMs = has(g(pk, "ms")) ? Math.min(gn(pk, "ms"), now) : now; } }
        int cnt = bi - 1 - m; double[] ms2 = new double[bi + 1]; java.util.Arrays.fill(ms2, Double.NaN);
        for (j = m + 1; j <= bi - 1; j++) ms2[j] = cnt > 0 ? round(lastMs + (now - lastMs) * (j - m) / cnt) : now;
        if (!Double.isNaN(ref)) {
            double depPm = dtPlanMin(dep, tz, ref), delta = depPm - (nb != null && has(g(nb, "planMin")) ? gn(nb, "planMin") : ref);
            for (j = 0; j < nodes.size(); j++) {
                Map<String, Object> nd = mm(nodes.get(j)); if (nd == null || !has(nd.get("planMin"))) continue;
                if (j >= bi) nd.put("planMin", num(nd.get("planMin")) + delta);
                else if (j < ms2.length && !Double.isNaN(ms2[j])) nd.put("planMin", dtPlanMin(ms2[j], tz, ref));
            }
        }
        for (j = m + 1; j <= bi - 1; j++) {
            if (j != bi - 1 && j < nodes.size() && truthy(g(nodes.get(j), "isWalk"))) continue;
            int h2 = -1; for (k = 0; k < passes.size(); k++) if (gn(passes.get(k), "idx") == j) { h2 = k; break; }
            Map<String, Object> np2 = obj("idx", j, "ms", ms2[j], "src", "gps");
            if (h2 >= 0) passes.set(h2, np2); else passes.add(np2);
        }
        eta.put("boarded", Boolean.TRUE); eta.put("notDeparted", Boolean.FALSE); st.remove("wait"); st.put("dr", Boolean.FALSE);
        Map<String, Object> ny = mm(st.get("notYet")); if (ny != null) for (j = 1; j < bi; j++) ny.remove(ik(j));
        Map<String, Object> fd = mm(st.get("fired")); if (fd == null) { fd = obj(); st.put("fired", fd); }
        Map<String, Object> cfg = mm(st.get("cfg")); List<Object> tgs = cfg == null ? null : l(cfg.get("targets"));
        if (tgs != null) for (k = 0; k < tgs.size(); k++) if (tgs.get(k) != null && gn(tgs.get(k), "nodeIdx") < bi) for (int r2 = 0; r2 <= 2; r2++) fd.put(ns(gn(tgs.get(k), "nodeIdx")) + "_" + r2, 1.0);
        st.put("xSeen", (double) bi); st.put("rsOpen", now + 20000); st.put("offOn", 0.0); st.put("offAlertAt", 0.0);
        st.put("dtDone", obj("at", now, "i", bi, "dep", dep, "src", src));
        st.remove("dt");
        notes.add("역까지 이동 끝 — " + str(tg.get("name")) + " " + ("tt".equals(src) ? "시각표 가장 빠른 열차" : "plan".equals(src) ? "계획 시각표" : "승강장 도착 뒤 5분") + "으로 이어 붙임");
    }
    // ═════════════ s511 차량 이동(경유지) (engine/ride-standby.js rsCar* 의 포팅) ═════════════
    static final double RS_CAR_NEAR_M = 500, RS_CAR_ROAD = 1.35, RS_CAR_BUS_LEAD_MS = 60000, RS_CAR_TT_EVERY_MS = 60000, RS_CAR_TT_MISS_MS = 15000, RS_CAR_FIX_SEC = 120;
    static boolean carOn(Map<String, Object> st) { Map<String, Object> dt = st == null ? null : mm(st.get("dt")); return dt != null && truthy(dt.get("car")); }
    static double carSpeed(double roadM) { return roadM < 1500 ? 5.5 : (roadM < 5000 ? 7.5 : (roadM < 15000 ? 9.7 : 12.5)); }
    static double carEtaSec(double effM) { double road = Math.max(0, effM) * RS_CAR_ROAD; return round(road / carSpeed(road)); }
    static double carEtaRoad(double roadM) { double road = Math.max(0, roadM); return round(road / carSpeed(road)); }
    // s530: 차로 가는 길(도로) — 엔진 rsRoadQuery · rsCarRoadLeft 와 같다
    static final double RS_CAR_OFF_M = 300, RS_ROAD_RETRY_MS = 60000;
    static Map<String, Object> roadQuery(Map<String, Object> req) {
        Map<String, Object> st = req == null ? null : mm(req.get("state")); Map<String, Object> dt = st == null ? null : mm(st.get("dt"));
        if (dt == null || !truthy(dt.get("car")) || truthy(dt.get("arr")) || !fin(req.get("nowMs"))) return null;
        double now = num(req.get("nowMs"));
        if (truthy(dt.get("rd")) && !truthy(dt.get("rq"))) return null;
        if (has(dt.get("rqAt")) && now - num(dt.get("rqAt")) < RS_ROAD_RETRY_MS) return null;
        Map<String, Object> tg = carTarget(st); if (tg == null) return null;
        List<Object> fxs = l(req.get("fixes")), tr = trailOf(st);
        Object fx = fxs != null && !fxs.isEmpty() ? fxs.get(fxs.size() - 1) : (!tr.isEmpty() ? tr.get(tr.size() - 1) : null);
        if (fx == null || !has(at(fx, 0)) || !has(at(fx, 1)) || !has(at(fx, 2)) || now - num(at(fx, 0)) > 30000) return null;
        return obj("i", dt.get("i"), "a", list(num(at(fx, 1)), num(at(fx, 2))), "b", list(num(tg.get("lat")), num(tg.get("lng"))));
    }
    /** 남은 도로 거리 · 길에서 벗어난 거리 { m, off } — 길이 없으면 null */
    static double[] carRoadLeft(Map<String, Object> dt, Object q, Map<String, Object> tg) {
        Map<String, Object> rd = mm(dt.get("rd")); List<Object> p = rd == null ? null : l(rd.get("p"));
        if (p == null || p.size() < 2 || q == null) return null;
        final double qla = num(at(q, 1)), qlo = num(at(q, 2)), kx = 111320 * Math.cos(qla * Math.PI / 180), ky = 110540;
        double tot = 0, best = 1e18, bt = 0; int bk = 0; double[] segL = new double[p.size() - 1];
        for (int i = 1; i < p.size(); i++) {
            double ax = (num(at(p.get(i - 1), 1)) - qlo) * kx, ay = (num(at(p.get(i - 1), 0)) - qla) * ky, bx = (num(at(p.get(i), 1)) - qlo) * kx, by = (num(at(p.get(i), 0)) - qla) * ky;
            double dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, L = Math.sqrt(L2);
            segL[i - 1] = L; tot += L;
            double t = L2 > 0 ? Math.max(0, Math.min(1, (-ax * dx - ay * dy) / L2)) : 0, px = ax + t * dx, py = ay + t * dy, d = Math.sqrt(px * px + py * py);
            if (d < best) { best = d; bk = i - 1; bt = t; }
        }
        double left = segL[bk] * (1 - bt); for (int i = bk + 1; i < segL.length; i++) left += segL[i];
        double rdd = num(rd.get("d")), scale = tot > 0 && rdd > 0 ? Math.max(1, Math.min(1.5, rdd / tot)) : 1;
        Object end = p.get(p.size() - 1); double tail = rsHav(num(at(end, 0)), num(at(end, 1)), num(tg.get("lat")), num(tg.get("lng"))) * RS_CAR_ROAD;
        double accm = at(q, 3) != null && fin(at(q, 3)) ? Math.min(num(at(q, 3)), 50) : 0;
        return new double[] { Math.max(0, left * scale + tail - accm), Math.max(0, best - accm) };
    }
    /** s530: 차로 가는 동안 경유지부터 뒤 시각은 계획 시각(planMin) 그대로(엔진 rsCarEtaFix 와 같다). */
    @SuppressWarnings("unchecked")
    static void carEtaFix(Map<String, Object> st, Map<String, Object> r, double now) {
        if (!carOn(st) || r == null) return;
        Map<String, Object> dt = mm(st.get("dt")), eta = mm(st.get("eta")); List<Object> nodes = l(eta.get("nodes")), em = l(r.get("etaMs")), arr = l(r.get("arr"));
        if (nodes == null || em == null) return;
        Object tzo = eta.get("tzOffsetMin"); double tz = tzo != null && fin(tzo) ? num(tzo) : 540, d0 = Math.floor((now + tz * 60000) / 86400000) * 86400000 - tz * 60000;
        for (int j = (int) num(dt.get("i")); j < nodes.size() && j < em.size(); j++) {
            Object n = nodes.get(j); if (n == null || !has(g(n, "planMin"))) continue;
            double ms = d0 + gn(n, "planMin") * 60000;
            while (ms < now - 43200000) ms += 86400000;
            while (ms > now + 43200000) ms -= 86400000;
            em.set(j, ms);
            if (arr != null && j < arr.size()) { long m = (long) (Math.floor(((ms + tz * 60000) / 60000) % 1440 + 1440) % 1440); long h = m / 60, mi = m % 60; arr.set(j, (h < 10 ? "0" : "") + h + ":" + (mi < 10 ? "0" : "") + mi); }
        }
    }
    static Map<String, Object> carTarget(Map<String, Object> st) {
        Map<String, Object> dt = mm(st.get("dt")), eta = mm(st.get("eta")); int i = (int) num(dt.get("i"));
        Map<String, Object> s = stopOf(st, i); List<Object> nodes = eta == null ? null : l(eta.get("nodes")); Object n = nodes == null ? null : at(nodes, i);
        if (!truthy(n) || !(truthy(g(n, "isSub")) || truthy(g(n, "isBus"))) || s == null || !has(s.get("lat")) || !has(s.get("lng"))) return null;
        String nm = or(g(n, "name"), ""); boolean sub = truthy(g(n, "isSub")) && !truthy(g(n, "isBus"));
        return obj("i", i, "k", -1, "name", sub && nm.length() > 0 && !nm.endsWith("역") ? nm + "역" : nm, "line", or(g(n, "lineName"), ""), "lat", s.get("lat"), "lng", s.get("lng"), "car", 1, "sub", sub);
    }
    /** s525: 최근 위치 두 점(4~30초 간격)으로 잰 속도 — 차량 장면이 멈춤/달림을 따라간다(엔진 rsCarMove 와 같다). */
    static void carMove(Map<String, Object> dt, List<Object> tr, double now) {
        Object q = tr.isEmpty() ? null : tr.get(tr.size() - 1), p = null;
        if (q == null || now - num(at(q, 0)) > 15000) { dt.put("mv", 0.0); dt.put("sp", 0.0); return; }
        for (int k = tr.size() - 2; k >= 0; k--) { double gap = num(at(q, 0)) - num(at(tr.get(k), 0)); if (gap >= 4000) { if (gap <= 30000) p = tr.get(k); break; } }
        if (p == null) return;
        double ap = at(p, 3) != null && fin(at(p, 3)) ? Math.min(num(at(p, 3)), 20) : 0, aq = at(q, 3) != null && fin(at(q, 3)) ? Math.min(num(at(q, 3)), 20) : 0;
        double d = Math.max(0, rsHav(num(at(p, 1)), num(at(p, 2)), num(at(q, 1)), num(at(q, 2))) - (ap + aq) * 0.5), sp = d / ((num(at(q, 0)) - num(at(p, 0))) / 1000);
        dt.put("sp", Math.round(sp * 10) / 10.0); dt.put("mv", sp >= (truthy(dt.get("mv")) ? 1.2 : 2.2) ? 1.0 : 0.0);
    }
    static DtInfo carTick(Map<String, Object> st, Map<String, Object> tg, List<Object> tr, double now, Map<String, Object> req, List<Object> notes) {
        Map<String, Object> dt = mm(st.get("dt")); Object q = tr.isEmpty() ? null : tr.get(tr.size() - 1);
        boolean due = !truthy(dt.get("arr")) && detourQuery(obj("state", st, "nowMs", now)) != null;      // s527
        boolean rdue = !truthy(dt.get("arr")) && roadQuery(obj("state", st, "nowMs", now, "fixes", req == null ? null : req.get("fixes"))) != null;      // s530
        Map<String, Object> rr = req == null ? null : mm(req.get("road")); if (rr != null && num(rr.get("i")) != num(dt.get("i"))) rr = null;
        List<Object> rrp = rr == null ? null : l(rr.get("p"));
        if (rrp != null && rrp.size() >= 2 && has(rr.get("d")) && num(rr.get("d")) > 0) {
            List<Object> pp = new ArrayList<Object>(); for (int k = 0; k < rrp.size() && k < 400; k++) pp.add(list(Math.round(num(at(rrp.get(k), 0)) * 1e5) / 1e5, Math.round(num(at(rrp.get(k), 1)) * 1e5) / 1e5));
            dt.put("rd", obj("p", pp, "d", (double) Math.round(num(rr.get("d"))))); dt.remove("rq");
        }
        if (rr != null || rdue) dt.put("rqAt", now);
        carMove(dt, tr, now);
        DtInfo info = new DtInfo(); info.name = str(tg.get("name")); info.arrived = truthy(dt.get("arr")); info.car = true; info.i = num(tg.get("i"));
        if (q != null) {
            double d = rsHav(num(at(q, 1)), num(at(q, 2)), num(tg.get("lat")), num(tg.get("lng")));
            double acc = at(q, 3) != null && fin(at(q, 3)) ? Math.min(num(at(q, 3)), 50) : 0, eff = Math.max(0, d - acc);
            double[] road = carRoadLeft(dt, q, tg);
            if (road != null && road[1] > RS_CAR_OFF_M) { if (!truthy(dt.get("rq"))) notes.add("차로 가는 길에서 벗어남(" + ns(round(road[1])) + "m) — 길 다시 받기"); dt.put("rq", 1.0); road = null; }
            double roadM = road != null ? road[0] : eff * RS_CAR_ROAD;
            info.distM = round(roadM); info.etaSec = carEtaRoad(roadM); dt.put("ld", info.distM); dt.put("le", info.etaSec);      // s512 · s530: 도로 거리
            if (!truthy(dt.get("arr"))) carPlan(st, tg, now, req, due && now - num(at(q, 0)) <= 30000, notes);
            if (!truthy(dt.get("arr")) && eff <= RS_CAR_NEAR_M && now - num(at(q, 0)) <= 30000) { dt.put("arr", now); dt.put("eta", now + info.etaSec * 1000); info.arrived = true; notes.add("경유지 500m 안(" + info.name + " " + ns(round(eff)) + "m) — 대중교통 시각 계산"); }
        }
        if (truthy(dt.get("arr"))) {
            Map<String, Object> tq = req == null ? null : mm(req.get("dtTT")), tt = tq != null && num(tq.get("i")) == num(dt.get("i")) ? tq : null;
            double at0 = (has(dt.get("eta")) ? Math.max(num(dt.get("eta")), now) : now) + RS_DT_PLATFORM_SEC * 1000;
            boolean held = truthy(tg.get("sub")) && has(dt.get("pdep")) && at0 <= num(dt.get("pdep"));      // s527
            if (!truthy(tg.get("sub")) || tt != null || held || now - num(dt.get("arr")) >= RS_DT_TT_WAIT_MS) { carEnd(st, tg, now, tt, notes); return null; }
        }
        return info;
    }
    /** s527: 차로 가는 동안 경유지 뒤 계획 시각을 미리 맞춘다 · 1분마다 시각표 · 도착 2분 전 확정(엔진 rsCarPlan 과 같다). */
    static void carPlan(Map<String, Object> st, Map<String, Object> tg, double now, Map<String, Object> req, boolean due, List<Object> notes) {
        Map<String, Object> dt = mm(st.get("dt")), eta = mm(st.get("eta")); List<Object> nodes = l(eta.get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        int bi = (int) num(tg.get("i")), j; Object nb = at(nodes, bi), etaMs = st.get("etaMs"); boolean sub = truthy(tg.get("sub"));
        if (!has(dt.get("le")) || nb == null || !has(g(nb, "planMin")) || etaMs == null || !hasEta(etaMs, bi)) return;
        Object tzo = eta.get("tzOffsetMin"); double tz = tzo != null && fin(tzo) ? num(tzo) : 540, at = now + num(dt.get("le")) * 1000 + (sub ? RS_DT_PLATFORM_SEC * 1000 : RS_CAR_BUS_LEAD_MS);
        Map<String, Object> tq = req == null ? null : mm(req.get("dtTT")), tt = tq != null && num(tq.get("i")) == num(dt.get("i")) ? tq : null;
        if (sub && (tt != null || due)) {
            dt.put("pq", now); dt.remove("pdep");
            if (tt != null && has(tt.get("depMin")) && tt.get("nowM") != null) {
                double dd = num(tt.get("depMin")) - num(tt.get("nowM")); if (dd < -720) dd += 1440; if (dd > 720) dd -= 1440;
                if (dd >= 0 && dd <= 45) { double pd = (at - (at % 60000)) + dd * 60000 + 30000; if (pd < at) pd = at; dt.put("pdep", pd); }
            }
        }
        if (!truthy(dt.get("fx")) && num(dt.get("le")) <= RS_CAR_FIX_SEC) { dt.put("fx", now); notes.add("경유지 도착 2분 전 — 다음 대중교통 시각 확정"); }
        if (truthy(dt.get("fx")) && has(dt.get("cdep")) && at <= num(dt.get("cdep"))) return;
        double sh = has(dt.get("sh")) ? num(dt.get("sh")) : 0, plan0 = etaAt(etaMs, bi) - sh * 60000, pm0 = gn(nb, "planMin") - sh, dep;
        if (sub && has(dt.get("pdep")) && num(dt.get("pdep")) >= at) dep = num(dt.get("pdep"));
        else if (plan0 >= at) dep = plan0;
        else dep = at + (sub ? RS_DT_FALLBACK_MS : 0);
        double want = dtPlanMin(dep, tz, pm0) - pm0, dl = want - sh;
        if (dl != 0) {
            for (j = bi; j < nodes.size(); j++) { Map<String, Object> nd = mm(nodes.get(j)); if (nd != null && has(nd.get("planMin"))) nd.put("planMin", num(nd.get("planMin")) + dl); }
            List<Object> em = l(etaMs);
            if (em != null) for (j = bi; j < em.size(); j++) if (has(em.get(j))) em.set(j, num(em.get(j)) + dl * 60000);
            dt.put("sh", want);
        }
        dt.put("cdep", dep);
    }
    static void carEnd(Map<String, Object> st, Map<String, Object> tg, double now, Map<String, Object> tt, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")), dt = mm(st.get("dt")); if (dt == null) dt = obj();
        List<Object> nodes = l(eta.get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        int bi = (int) num(tg.get("i")), j; Object tzo = eta.get("tzOffsetMin"); boolean sub = truthy(tg.get("sub"));
        double tz = tzo != null && fin(tzo) ? num(tzo) : 540;
        double arrMs = has(dt.get("eta")) ? Math.max(num(dt.get("eta")), now) : now, plat = arrMs + (sub ? RS_DT_PLATFORM_SEC * 1000 : RS_CAR_BUS_LEAD_MS);
        Object etaMs = st.get("etaMs"); double planDep = etaMs != null && hasEta(etaMs, bi) ? etaAt(etaMs, bi) : Double.NaN, dep = Double.NaN; String src = "";
        if (sub && tt != null && num(tt.get("i")) == bi && has(tt.get("depMin")) && tt.get("nowM") != null) {
            double dd = num(tt.get("depMin")) - num(tt.get("nowM")); if (dd < -720) dd += 1440; if (dd > 720) dd -= 1440;
            if (dd >= 0 && dd <= 45) { dep = (plat - (plat % 60000)) + dd * 60000 + 30000; if (dep < plat) dep = plat; src = "tt"; }
        }
        if (Double.isNaN(dep) && sub && has(dt.get("pdep")) && num(dt.get("pdep")) >= plat) { dep = num(dt.get("pdep")); src = "fix"; }      // s527
        if (Double.isNaN(dep)) { if (!Double.isNaN(planDep) && planDep >= plat) { dep = planDep; src = "plan"; } else { dep = plat + (sub ? RS_DT_FALLBACK_MS : 0); src = "wait"; } }
        Object nb = at(nodes, bi);
        if (nb != null && has(g(nb, "planMin"))) {
            double pm0 = gn(nb, "planMin"), delta = dtPlanMin(dep, tz, pm0) - pm0;
            for (j = bi; j < nodes.size(); j++) { Map<String, Object> nd = mm(nodes.get(j)); if (nd != null && has(nd.get("planMin"))) nd.put("planMin", num(nd.get("planMin")) + delta); }
            List<Object> em = l(etaMs);
            if (em != null) for (j = bi; j < em.size(); j++) if (has(em.get(j))) em.set(j, num(em.get(j)) + delta * 60000);
        }
        st.remove("dt"); st.remove("waitChk"); st.remove("waitT0");
        st.put("carDone", obj("at", now, "i", bi, "dep", dep, "src", src)); st.put("offOn", 0.0); st.put("offAlertAt", 0.0); st.put("rsOpen", now + 20000);
        notes.add("차량 이동 끝 — " + str(tg.get("name")) + " " + ("tt".equals(src) ? "시각표 첫 열차" : "fix".equals(src) ? "2분 전에 확정한 열차" : "plan".equals(src) ? "계획 시각" : (sub ? "승강장 도착 뒤 5분" : "도착 1분 뒤")) + "으로 맞춤 · 처음 탈 차 대기로");
    }
    static DtInfo dtTick(Map<String, Object> st, List<Object> tr, double now, Map<String, Object> req, List<Object> notes) {
        Map<String, Object> dt = mm(st.get("dt")); if (dt == null) return null;
        Map<String, Object> tg = dtTarget(st);
        if (tg == null || num(tg.get("i")) != num(dt.get("i"))) { st.remove("dt"); notes.add("역까지 이동 해제(경로가 바뀌었거나 이미 지남)"); return null; }
        if (truthy(dt.get("car"))) return carTick(st, tg, tr, now, req, notes);
        Object q = tr.isEmpty() ? null : tr.get(tr.size() - 1);
        DtInfo info = new DtInfo(); info.name = str(tg.get("name")); info.arrived = truthy(dt.get("arr")); info.i = num(tg.get("i"));
        if (q != null) {
            double d = rsHav(num(at(q, 1)), num(at(q, 2)), num(tg.get("lat")), num(tg.get("lng")));
            double acc = at(q, 3) != null && fin(at(q, 3)) ? Math.min(num(at(q, 3)), 50) : 0, eff = Math.max(0, d - acc), mps = 0; Object o = null;
            for (int i = tr.size() - 2; i >= 0; i--) if (num(at(q, 0)) - num(at(tr.get(i), 0)) >= 20000) { o = tr.get(i); break; }
            if (o != null && num(at(q, 0)) - num(at(o, 0)) <= 120000) mps = rsHav(num(at(o, 1)), num(at(o, 2)), num(at(q, 1)), num(at(q, 2))) / ((num(at(q, 0)) - num(at(o, 0))) / 1000);
            info.distM = round(eff);
            info.etaSec = round(eff / (mps >= 2 ? mps : 6));
            if (!truthy(dt.get("arr")) && eff <= RS_DT_ARRIVE_M && now - num(at(q, 0)) <= 30000) { dt.put("arr", now); info.arrived = true; notes.add("역 도착(" + info.name + " " + ns(round(eff)) + "m)"); }
        }
        if (truthy(dt.get("arr"))) {
            Map<String, Object> tq = req == null ? null : mm(req.get("dtTT")), tt = tq != null && num(tq.get("i")) == num(dt.get("i")) ? tq : null;
            if (tt != null || now - num(dt.get("arr")) >= RS_DT_TT_WAIT_MS) { dtRebase(st, tg, now, tt, notes); return null; }
        }
        return info;
    }
    static Map<String, Object> offOut(Map<String, Object> st, double now) {
        Map<String, Object> o = obj("at", truthy(st.get("offOn")) ? st.get("offOn") : (Object) Double.valueOf(now)), tg = dtTarget(st);
        if (tg != null && st.get("wait") == null) o.put("stn", tg.get("name"));
        return o;
    }
    static String dtKm(double m) { return m >= 950 ? ns(round(m / 100) / 10) + "km" : ns(round(m / 10) * 10) + "m"; }
    static String dtText(DtInfo info) {
        if (info == null) return "";
        if (Double.isNaN(info.distM)) return info.name + "까지 이동 중";
        double mins = Math.max(1, round(info.etaSec / 60));
        if (info.car) return info.arrived ? info.name + " 곧 도착 · 탈 차 시각 맞추는 중" : "차로 " + info.name + "까지 " + dtKm(info.distM) + " · 약 " + ns(mins) + "분";      // s511
        return info.arrived ? info.name + " 도착 · 가장 빠른 열차로 바꾸는 중" : info.name + "까지 " + dtKm(info.distM) + " · 약 " + ns(mins) + "분";
    }

    // ═════════════ 앱이 알려 준 추천 줄 · 닫기 · 탑승 줄 손짓 ═════════════
    static void acts(Map<String, Object> st, Map<String, Object> req, double now, List<Object> notes) {
        Object rc = req.get("rc"); Map<String, Object> eta = mm(st.get("eta")); int k;
        Map<String, Object> ru = mm(st.get("rsUndo"));
        if (ru != null && now >= num(ru.get("until"))) st.remove("rsUndo");
        if (rc instanceof Map && str(g(rc, "a")).length() > 0) {
            String sig = str(g(rc, "a")) + "|" + str(g(rc, "b"));
            Map<String, Object> ad = mm(st.get("rcAd"));
            if (ad == null || !sig.equals(ad.get("sig")))
                st.put("rcAd", obj("sig", sig, "at", now, "a", clampTxt(g(rc, "a"), 40), "b", clampTxt(g(rc, "b"), 64), "m", clampTxt(g(rc, "m"), 32), "go", (g(rc, "n") != null && num(g(rc, "n")) > 0) ? "" : (clampTxt(g(rc, "go"), 8).length() > 0 ? clampTxt(g(rc, "go"), 8) : "맛집 보기")));
        }
        if (fin(req.get("rcDis"))) { double rd = num(req.get("rcDis")); if (rd > 0) st.put("rcDis", rd); else if (rd < 0 && mm(st.get("rcAd")) != null) st.put("rcDis", mm(st.get("rcAd")).get("at")); }      // s258: -1 = 지금 보이는 추천 줄 닫기(JS 와 같다)
        if (fin(req.get("rcRetry")) && num(req.get("rcRetry")) == 1 && truthy(st.get("recoKey"))) { st.put("recoKey", ""); st.put("recoAt", 0.0); }      // s258: 추천을 못 보냈으면 다시 판정(JS 와 같다)
        Object a = req.get("act");
        if (a instanceof String && ((String) a).matches("pick:\\d{1,3}:\\d{12,14}")) { String[] aq = ((String) a).split(":"); pickTrain(st, Double.parseDouble(aq[1]), Double.parseDouble(aq[2]), now, notes); a = null; }      // s584: 역을 눌러 고른 시각표 열차
        if (a instanceof String && ((String) a).matches("next:\\d{1,3}")) { nextCar(st, Double.parseDouble(((String) a).substring(5)), now, notes); a = null; }      // s543: [다음차 탑승]
        if ("press".equals(a) && carOn(st)) { Map<String, Object> cdt = mm(st.get("dt")); if (!truthy(cdt.get("on"))) { cdt.put("on", now); notes.add("차량 탑승(" + str(cdt.get("name")) + "까지)"); } }      // s512
        else if ("press".equals(a) && st.get("wait") == null && st.get("xw") == null && st.get("xPend") == null && !st.containsKey("waitChk")) waitInit(st, trailOf(st), now, notes, true);      // s337
        Map<String, Object> xw = mm(st.get("xw"));
        if ("detour".equals(a)) dtActStart(st, now, notes);
        else if ("open".equals(a) || "pill".equals(a)) { st.put("rsOpen", now + 20000); if (carOn(st)) mm(st.get("dt")).remove("shr"); if (xw != null) { xw.put("shr", Boolean.FALSE); xw.put("fold", Boolean.FALSE); } if (st.get("wait") != null) mm(st.get("wait")).put("shr", Boolean.FALSE); }
        else if ("close".equals(a)) {
            st.put("rsOpen", 0.0);
            if (carOn(st)) mm(st.get("dt")).put("shr", 1.0);      // s525: 차량 탑승 시트도 아래로 쓸면 알약으로 접힌다
            { Map<String, Object> wM = mm(st.get("wait")); if (wM != null && wM.get("arrMs") != null && num(wM.get("arrMs")) - now > RS_LEAD_MS) wM.put("shr", Boolean.TRUE); }      // s256: 10분 전에 열린 시트를 접으면 2분 전까지 알약
            if (xw != null && xw.get("arrMs") != null && num(xw.get("arrMs")) - now <= RS_LEAD_MS) xw.put("shr", Boolean.TRUE);
            if (xw != null && xw.get("arrMs") != null && num(xw.get("arrMs")) - now > RS_LEAD_MS) xw.put("fold", Boolean.TRUE);      // s544: 환승 대기 중 접으면 2분 전까지 알약
        }
        else if ("press".equals(a) && st.get("wait") == null && xw != null && st.get("xPend") == null) {
            Map<String, Object> x = xw, tt = (mm(req.get("pressTT")) != null && num(mm(req.get("pressTT")).get("i")) == num(x.get("i"))) ? mm(req.get("pressTT")) : null;
            double dN = distToStop(st, trailOf(st), num(x.get("i")));
            boolean lateHit = tt != null && tt.get("late") != null && (truthy(tt.get("rode")) || !(!Double.isNaN(dN) && dN > RS_NEAR_M));      // s348: 열차를 타고 멀어진 뒤 누른 것(rode)은 거리로 버리지 않는다
            if (!lateHit && x.get("arrMs") != null && num(x.get("arrMs")) - now > RS_EARLY_MS) {
                Map<String, Object> xpN = obj("i", x.get("i"), "at", now); st.put("xPend", xpN);
                if (tt != null && tt.get("liveMs") != null && fin(tt.get("liveMs"))) { xpN.put("lv", num(tt.get("liveMs"))); if (truthy(tt.get("liveTn"))) xpN.put("ltn", str(tt.get("liveTn"))); }      // s192/s334: 실시간으로 가린 열차 시각·번호를 예약에 적어 둔다
                st.put("rsOpen", 0.0); x.put("seen", Boolean.TRUE);
                st.put("rsUndo", obj("w", obj("i", x.get("i")), "x", Boolean.TRUE, "pend", Boolean.TRUE, "prev", null, "until", now + 20000));
                notes.add("환승 예약(" + ns(num(x.get("i"))) + "번 · 도착 " + ns(round((num(x.get("arrMs")) - now) / 1000)) + "초 전)");
            } else {
                Map<String, Object> ruN = obj("w", obj("i", x.get("i")), "x", Boolean.TRUE, "prev", null, "until", now + 20000);
                double pk = pickMs(tt != null && (truthy(tt.get("rode")) || Double.isNaN(dN) || dN <= RS_NEAR_M || tt.get("late") == null) ? tt : null, num(x.get("i")), now);
                ruN.put("prev", xCommit(st, num(x.get("i")), now, pk, mtCandPress(tt), !(tt != null && tt.get("liveMs") != null && fin(tt.get("liveMs")))));
                st.put("rsUndo", ruN);
                notes.add("환승 수동 확정(" + ns(num(x.get("i"))) + "번)" + (lateHit ? " · 방금 떠난 차 인정" : ""));
                pressVerify(st, num(x.get("i")), now, notes);
            }
        } else if ("undo".equals(a) && st.get("rsUndo") != null && now < num(mm(st.get("rsUndo")).get("until")) && truthy(mm(st.get("rsUndo")).get("x"))) doUndo(st, now, notes);
        else if ("press".equals(a) && st.get("wait") != null) {
            Map<String, Object> w = mm(st.get("wait")); List<Object> passes = l(eta.get("passes")); if (passes == null) { passes = new ArrayList<Object>(); eta.put("passes", passes); }
            Map<String, Object> tw = (mm(req.get("pressTT")) != null && num(mm(req.get("pressTT")).get("i")) == num(w.get("i"))) ? mm(req.get("pressTT")) : null;
            double dW = distToStop(st, trailOf(st), num(w.get("i")));
            int hit = -1;
            for (k = 0; k < passes.size(); k++) if (gn(passes.get(k), "idx") == num(w.get("i"))) { hit = k; break; }
            st.put("rsUndo", obj("w", w, "prev", hit >= 0 ? passes.get(hit) : null, "until", now + 20000));
            double pk = pickMs(tw != null && !(!Double.isNaN(dW) && dW > RS_NEAR_M && tw.get("late") != null && !truthy(tw.get("rode"))) ? tw : null, num(w.get("i")), now);
            Map<String, Object> np = obj("idx", w.get("i"), "ms", pk, "src", "gps");
            boardPin(st, np, now, !(tw != null && tw.get("liveMs") != null && fin(tw.get("liveMs")) && pk == num(tw.get("liveMs"))), notes); pk = num(np.get("ms"));      // s584
            if (hit >= 0) passes.set(hit, np); else passes.add(np);
            Map<String, Object> cpW = mtCandPress(tw);
            mtBind(st, num(w.get("i")), pk, now, (cpW != null && pk == num(cpW.get("ms"))) ? cpW : mtCandWait(st), notes);
            mtqSet(st, num(w.get("i")), pk, now);
            eta.put("boarded", Boolean.TRUE); eta.put("notDeparted", Boolean.FALSE); st.remove("wait"); blClear(st); st.put("rsOpen", 0.0);
            notes.add("승차 수동 확정(오버레이 탑승 버튼)" + (pk != now ? (tw != null && tw.get("liveMs") != null && fin(tw.get("liveMs")) && pk == num(tw.get("liveMs")) ? " · 실시간 " : " · 시각표 ") + ns(round((pk - now) / 1000)) + "초" : ""));
            pressVerify(st, num(w.get("i")), now, notes);
        } else if ("undo".equals(a) && st.get("rsUndo") != null && now < num(mm(st.get("rsUndo")).get("until")) && !truthy(mm(st.get("rsUndo")).get("x"))) doUndo(st, now, notes);
    }
    // ★ 2026-10-27 s257 (JS rsMonoPos 와 같은 계산): 새 시각표가 지난번 마커 자리보다 뒤로 가면 그 구간의 출발 시각만 당겨 자리를 유지한다(도착 시각 t1 은 그대로).
    static final double DOOR_M = 250, DOOR_ACC_M = 80, DOOR_LOST_MS = 10000, DOOR_MAX_MS = 180000;      // s322: 문 열림(역 근처 GPS) 판단 — engine/ride-standby.js 와 같은 값
    static final double GO_WIN_MS = 12000, GO_SPAN_MS = 6000, GO_MOVE_M = 40;      // s323: 속도 기반 출발 — engine/ride-standby.js 와 같은 값
    static final double DWELL_MS = 18000;      // s321: 역에 닿은 마커가 서 있는 시간(RideEtaJ stopDwellSec 와 같은 값)
    // s323: 구간이 겹치지 않게 뒤 구간을 민다 / pos 를 지금 구간으로 다시 맞춘다(engine rsChainSegs · rsPosFromSegs)
    static void chainSegs(List<Object> segs, int k0) {
        for (int i = k0 + 1; i < segs.size(); i++) {
            Map<String, Object> pv = mm(segs.get(i - 1)), sg = mm(segs.get(i));
            if (num(sg.get("a")) < num(pv.get("t1"))) { double sh = num(pv.get("t1")) - num(sg.get("a")); sg.put("a", num(sg.get("a")) + sh); sg.put("t0", num(sg.get("t0")) + sh); sg.put("t1", num(sg.get("t1")) + sh); }
        }
    }
    static void posFromSegs(Map<String, Object> pos, List<Object> segs, double now) {
        for (int i = 0; i < segs.size(); i++) {
            Map<String, Object> g = mm(segs.get(i)); if (!(now < num(g.get("t1")))) continue;
            double g0 = num(g.get("t0")), g1 = num(g.get("t1")), rt = now < g0 ? 0 : (g1 > g0 ? Math.max(0, Math.min(1, (now - g0) / (g1 - g0))) : 0);
            pos.put("from", g.get("from")); pos.put("to", g.get("to")); pos.put("t0", g.get("t0")); pos.put("t1", g.get("t1")); pos.put("ratio", Math.floor(rt * 1000 + 0.5) / 1000); pos.put("moving", rt > 0 && rt < 1);
            return;
        }
    }
    static final double REL_NY_MS = 45000, REL_GPS_MS = 90000, REL_FIX_MS = 8000, NY_NEAR_M = 150, NY_FIX_MS = 25000, NY_ACC_M = 100;
    /** engine rsMkRelease — {바닥 n, 종류(0 아직안옴 | 1 GPS확정), 역 번호} 또는 null. held = 가드가 실제로 마커를 붙잡는 중(새 계산이 마커보다 뒤) */
    static double[] mkRelease(Map<String, Object> st, double prevP, double now, boolean held, boolean nrt) {
        try {
            Map<String, Object> eta = mm(st.get("eta")), ny = mm(st.get("notYet")); List<Object> passes = eta == null ? null : l(eta.get("passes")), nds = eta == null ? null : l(eta.get("nodes")), tr = trailOf(st);
            double bestI = Double.NaN, bestMs = 0;
            Object lf0 = tr.isEmpty() ? null : tr.get(tr.size() - 1);      // s460: 가장 최근 좋은 위치가 그 역 영점 반경(150m) 안이면 낡은 '아직 안 옴'으로 마커를 뒤로 끌지 않는다
            boolean lfOk = lf0 != null && now - num(at(lf0, 0)) <= NY_FIX_MS && !(at(lf0, 3) != null && fin(at(lf0, 3)) && num(at(lf0, 3)) > NY_ACC_M);
            if (held && ny != null) for (Map.Entry<String, Object> e : ny.entrySet()) {
                double ii; try { ii = Double.parseDouble(e.getKey()); } catch (NumberFormatException ex) { continue; }
                Object rn0 = nds != null && ii >= 0 && ii < nds.size() ? nds.get((int) ii) : null;
                if (!(rn0 != null && truthy(g(rn0, "isSub")) && !truthy(g(rn0, "isBus")) && !truthy(g(rn0, "isWalk")))) continue;
                if (now - num(e.getValue()) <= REL_NY_MS && prevP >= ii - 0.0001 && (Double.isNaN(bestI) || ii < bestI)) {
                    Map<String, Object> spn = lfOk ? stopOf(st, ii) : null;
                    if (spn != null && fin(spn.get("lat")) && fin(spn.get("lng")) && hav(num(at(lf0, 1)), num(at(lf0, 2)), num(spn.get("lat")), num(spn.get("lng"))) - Math.min(at(lf0, 3) != null && fin(at(lf0, 3)) ? num(at(lf0, 3)) : 50, 50) <= NY_NEAR_M) continue;
                    bestI = ii;
                }
            }
            if (!Double.isNaN(bestI)) return new double[] { bestI - 1, 0, bestI };
            if (nrt) return null;      // s379: 실시간 없는 노선은 '문 열림'으로 마커를 역에 다시 내리지 않는다
            Object last = tr.isEmpty() ? null : tr.get(tr.size() - 1);
            if (last == null || now - num(at(last, 0)) > REL_FIX_MS || (at(last, 3) != null && num(at(last, 3)) > DOOR_ACC_M)) return null;
            if (passes == null) return null;
            Map<String, Object> r2 = mm(st.get("rel2")), dwS = mm(st.get("dw"));
            for (Object po : passes) {
                Map<String, Object> ps = mm(po); if (ps == null || !"gps".equals(ps.get("src")) || !(prevP > num(ps.get("idx")) + 0.0001) || !(now - num(ps.get("ms")) <= REL_GPS_MS)) continue;
                double pi = num(ps.get("idx"));
                if (r2 != null && r2.get("idx") != null && num(r2.get("idx")) == pi) continue;
                if (dwS != null && dwS.get("i") != null && num(dwS.get("i")) == pi && ((dwS.get("e") != null && num(dwS.get("e")) >= num(ps.get("ms"))) || (dwS.get("go") != null && num(dwS.get("go")) >= num(ps.get("ms"))))) continue;
                Object rn = nds != null && pi >= 0 && pi < nds.size() ? nds.get((int) pi) : null;
                if (!(rn != null && truthy(g(rn, "isSub")) && !truthy(g(rn, "isBus")) && !truthy(g(rn, "isWalk")))) continue;
                Map<String, Object> sp = stopOf(st, pi); if (sp == null || !fin(sp.get("lat")) || !fin(sp.get("lng"))) continue;
                if (rsHav(num(at(last, 1)), num(at(last, 2)), num(sp.get("lat")), num(sp.get("lng"))) <= DOOR_M && (Double.isNaN(bestI) || pi > bestI)) { bestI = pi; bestMs = num(ps.get("ms")); }
            }
            if (!Double.isNaN(bestI)) {
                Map<String, Object> nr = obj(); nr.put("idx", bestI); nr.put("ms", bestMs); st.put("rel2", nr);
                return new double[] { bestI, 1, bestI };
            }
        } catch (RuntimeException e) { }
        return null;
    }
    /** s379 (engine rsNrtLeg): 지금 달리는 구간(a → b)이 실시간 위치가 없는 지하철 노선인가 */
    static boolean nrtLeg(List<Object> nd, int a, int b) { Object n1 = b >= 0 && b < nd.size() ? nd.get(b) : (a >= 0 && a < nd.size() ? nd.get(a) : null); return n1 != null && truthy(g(n1, "isSub")) && !truthy(g(n1, "isBus")) && !truthy(g(n1, "isWalk")) && truthy(g(n1, "lineName")) && subwayId(str(g(n1, "lineName"))).length() == 0; }
    /** s379 (engine rsFzKey) */
    static String fzKey(Map<String, Object> eta) {
        List<Object> nd = eta == null ? null : l(eta.get("nodes")); if (nd == null) nd = new ArrayList<Object>();
        String n0 = nd.size() > 0 && mm(nd.get(0)) != null ? or(mm(nd.get(0)).get("name"), "") : "", n1 = nd.size() > 0 && mm(nd.get(nd.size() - 1)) != null ? or(mm(nd.get(nd.size() - 1)).get("name"), "") : "";
        return nd.size() + "|" + n0 + "|" + n1;
    }
    /** s379 · s456 (engine rsFreeze): 지난 역(마커가 닿은 역 = 번호 ≤ pos.from, 또는 뒤에 통과 증거가 있는 역)의 시각을 그 순간 값으로 st.fz.m 에 붙잡는다 — 한 번 잠그면 다시 바꾸지 않는다. g = 잠글 때 통과 증거가 있었다(확정). */
    static void freeze(Map<String, Object> st, Map<String, Object> r, double now, List<Object> passes, String key) {
        Map<String, Object> fz = mm(st.get("fz"));
        if (fz == null || !key.equals(fz.get("key"))) { fz = obj("key", key, "m", obj(), "g", obj()); st.put("fz", fz); }
        Map<String, Object> fm = mm(fz.get("m")), fg = mm(fz.get("g")); List<Object> em = l(r.get("etaMs"));
        if (fg == null) { fg = obj(); fz.put("g", fg); }
        java.util.Set<Integer> has = new java.util.HashSet<Integer>(); int maxAny = -1;
        if (passes != null) for (Object po : passes) { Map<String, Object> pe = mm(po); if (pe == null) continue; double ie = num(pe.get("idx")); if (!fin(ie)) continue; has.add((int) ie); if ((int) ie > maxAny) maxAny = (int) ie; }
        Map<String, Object> pos = mm(r.get("pos"));
        double from = (pos != null && pos.get("from") != null && fin(pos.get("from"))) ? num(pos.get("from")) : -1;
        if (em == null || fm == null) return;
        for (int i = 0; i < em.size(); i++) {
            Object mo = em.get(i); String ks = String.valueOf(i);
            if (mo == null || !fin(mo) || fm.get(ks) != null) continue;
            double ms = num(mo);
            if (ms <= now && (i < maxAny || (from >= 0 && i <= from))) { fm.put(ks, ms); if (has.contains(i)) fg.put(ks, 1.0); }
        }
    }
    /** s456 (engine rsFzPrune): 시각표로만 닿아 잠근 역이 '아직 안 지난 역'으로 드러나면 푼다 — 가장 뒤 통과 증거(그 역 j)와 그 뒤 역만 본다. */
    static final double FZ_TOL_MS = 60000;
    static void fzPrune(Map<String, Object> st, List<Object> passes, Map<String, Object> notYet, double now, double keepMs) {
        Map<String, Object> fz = mm(st.get("fz")); if (fz == null) return;
        Map<String, Object> fm = mm(fz.get("m")); if (fm == null) return;
        Map<String, Object> fg = mm(fz.get("g")); if (fg == null) { fg = obj(); fz.put("g", fg); }
        int i; double jMax = -1, tMax = Double.NaN;
        if (passes != null) for (Object po : passes) {
            Map<String, Object> p = mm(po); if (p == null) continue;
            double ix = num(p.get("idx")); if (!fin(ix) || !fin(p.get("ms"))) continue;
            double pm = num(p.get("ms"));
            if (ix > jMax || (ix == jMax && pm > tMax)) { jMax = ix; tMax = pm; }
        }
        String jk = ik(jMax);
        if (jMax >= 0 && fm.get(jk) != null) {
            if (!truthy(fg.get(jk)) && tMax > num(fm.get(jk)) + FZ_TOL_MS) fm.remove(jk);
            else fg.put(jk, 1.0);
        }
        List<Double> ks = new ArrayList<Double>();
        for (String k : new ArrayList<String>(fm.keySet())) { double kv = num(k); if (fin(kv) && kv > jMax) ks.add(kv); }
        if (ks.isEmpty()) return;
        java.util.Collections.sort(ks);
        double cut = -1;
        for (i = 0; i < ks.size(); i++) if (!Double.isNaN(tMax) && tMax > num(fm.get(ik(ks.get(i))))) { cut = ks.get(i); break; }
        if (notYet != null) for (String nk : keys(notYet)) { double k2 = num(nk); if (fin(k2) && k2 > jMax && now - num(notYet.get(nk)) <= keepMs && (cut < 0 || k2 < cut)) cut = k2; }
        if (cut >= 0) for (i = 0; i < ks.size(); i++) if (ks.get(i) >= cut) { fm.remove(ik(ks.get(i))); fg.remove(ik(ks.get(i))); }
    }
    static void monoPos(Map<String, Object> st, Map<String, Object> r, double now, List<Object> notes) {
        Map<String, Object> pos = mm(r.get("pos")); if (pos == null || pos.get("from") == null || !fin(pos.get("from"))) return;
        Map<String, Object> eta = mm(st.get("eta")); List<Object> nd = eta == null ? null : l(eta.get("nodes")); if (nd == null) nd = new ArrayList<Object>();
        String n0 = nd.size() > 0 && mm(nd.get(0)) != null ? or(mm(nd.get(0)).get("name"), "") : "", n1 = nd.size() > 0 && mm(nd.get(nd.size() - 1)) != null ? or(mm(nd.get(nd.size() - 1)).get("name"), "") : "";
        String key = nd.size() + "|" + n0 + "|" + n1;
        Map<String, Object> mk = mm(st.get("mk")); if (mk != null && !key.equals(mk.get("key"))) mk = null;
        List<Object> segs = l(pos.get("segs")); int i;
        if (segs == null || segs.isEmpty()) {      // s336: 종착에 서 있는 걸음도 바닥을 올려 둔다
            st.remove("mk");
            Map<String, Object> pf0 = mm(st.get("mkFloor")); if (pf0 == null || !key.equals(pf0.get("key"))) { pf0 = obj("key", key, "n", -1.0); st.put("mkFloor", pf0); }
            if (num(pos.get("from")) > num(pf0.get("n"))) pf0.put("n", num(pos.get("from")));
            return;
        }
        // s323 — 늦게 출발한 구간(st.dly)은 도착도 같은 만큼 늦춘다(정속). 뒤 구간은 겹칠 때만 민다.
        Map<String, Object> dly = mm(st.get("dly")); if (dly != null && !key.equals(dly.get("key"))) dly = null;
        if (dly != null && num(dly.get("d")) > 0) {
            int dk = -1; for (i = 0; i < segs.size(); i++) if (num(mm(segs.get(i)).get("from")) == num(dly.get("i"))) { dk = i; break; }
            if (dk >= 0) {
                Map<String, Object> sk = mm(segs.get(dk)); sk.put("t0", num(sk.get("t0")) + num(dly.get("d"))); sk.put("t1", num(sk.get("t1")) + num(dly.get("d")));
                dly.put("to", num(sk.get("to"))); dly.put("arr", sk.get("t1")); chainSegs(segs, dk); posFromSegs(pos, segs, now);
            } else if (num(pos.get("from")) > num(dly.get("i")) && dly.get("to") != null && num(pos.get("from")) > num(dly.get("to"))) st.remove("dly");
        }
        double prevP = Double.NaN; List<Object> ms = mk == null ? null : l(mk.get("s"));
        if (ms != null && !ms.isEmpty()) {
            prevP = num(at(l(ms.get(ms.size() - 1)), 1));
            for (i = 0; i < ms.size(); i++) {
                List<Object> q = l(ms.get(i));
                if (now < num(q.get(3))) {
                    double q0 = num(q.get(0)), q1 = num(q.get(1)), q2 = num(q.get(2)), q3 = num(q.get(3)); prevP = now < q2 ? q0 : q0 + Math.max(0, Math.min(1, (now - q2) / (q3 - q2))) * (q1 - q0);
                    // s460: 도착 시각이 '지금 + 30초'로 계속 밀리는 동안(GPS '아직 안 닿음')에는 마커가 이전 구간표를 따라 98% 를 넘어 먼저 도착하지 않게 한다
                    Map<String, Object> nyc = mm(st.get("notYet")); Object nyv = nyc == null ? null : nyc.get(ik(q1));
                    if (nyv != null && now - num(nyv) <= REL_NY_MS && q1 > q0 && prevP > q0 + 0.98 * (q1 - q0)) prevP = q0 + 0.98 * (q1 - q0);
                    break;
                }
            }
        }
        int cur = -1;
        for (i = 0; i < segs.size(); i++) if (now < num(mm(segs.get(i)).get("t1"))) { cur = i; break; }
        double newP;
        if (cur < 0) newP = num(mm(segs.get(segs.size() - 1)).get("to"));
        else { Map<String, Object> c = mm(segs.get(cur)); double f = num(c.get("from")), t = num(c.get("to")), t0 = num(c.get("t0")), t1 = num(c.get("t1")); newP = now < t0 ? f : f + Math.max(0, Math.min(1, (now - t0) / (t1 - t0))) * (t - f); }
        // s349 (engine rsMkRelease): 문 열림 GPS(8초 안·80m 이하·문 열림 반경 안)가 말하는 역은 마커가 앞서 있어도 마커를 그 역으로 내린다(역마다 한 번) · '아직 안 옴' 증거는 가드가 실제로 붙잡는 중일 때만
        double[] rel = fin(prevP) ? mkRelease(st, prevP, now, newP < prevP - 0.002, nrtLeg(nd, (int) Math.floor(prevP + 0.0001), (int) Math.floor(prevP + 0.0001) + 1)) : null;
        if (rel != null) {
            Map<String, Object> pfR = mm(st.get("mkFloor")); if (pfR == null || !key.equals(pfR.get("key"))) { pfR = obj("key", key, "n", -1.0); st.put("mkFloor", pfR); }
            if (num(pfR.get("n")) > rel[0]) pfR.put("n", rel[0]);
            st.remove("mk"); mk = null; prevP = Double.NaN; st.remove("dw");
            if (rel[1] == 0) st.put("dw", obj("key", key, "i", rel[0], "s", 0.0, "g", 1.0, "e", 0.0, "dl", 1.0));      // s460: '아직 안 옴'으로 풀 때는 직전 역에서 정차를 새로 시작하지 않는다(끝난 정차로 적는다)
            notes.add("마커 되돌아감 방지 해제: " + (rel[1] == 0 ? ns(rel[2]) + "번 역 아직 안 옴(GPS)" : ns(rel[2]) + "번 역에서 GPS 확정 · 아직 문 열림"));
        }
        if (fin(prevP) && newP < prevP - 0.002) {
            int k = -1;
            for (i = 0; i < segs.size(); i++) { Map<String, Object> g = mm(segs.get(i)); if (prevP >= num(g.get("from")) && prevP < num(g.get("to"))) { k = i; break; } }
            if (k >= 0 && num(mm(segs.get(k)).get("t1")) > now) {
                Map<String, Object> g = mm(segs.get(k)); double gf = num(g.get("from")), gt = num(g.get("to")), span = gt - gf, rp = Math.max(0, Math.min(0.9995, span > 0 ? (prevP - gf) / span : 0));
                double g0 = num(g.get("t0")), g1 = num(g.get("t1"));
                if (rp > 0.98) {      // s337 — engine rsMonoPos: 구간 끝 가까이에서는 출발을 두고 도착(t1)을 지금 자리와 맞게 아주 조금 당긴다(상한 .98 로 눌러 최대 2% 되돌아가던 것)
                    double t1n = g0 + (now - g0) / rp;
                    if (t1n > now && t1n < g1) { g.put("t1", t1n); g1 = t1n; }
                } else if (rp > 0) {
                    double t0n = (now - rp * g1) / (1 - rp);
                    if (t0n < g0) { g.put("t0", t0n); g0 = t0n; if (num(g.get("a")) > t0n) g.put("a", t0n); }
                }
                if (pos.get("ttFrom") == null) pos.put("ttFrom", pos.get("from"));
                List<Object> ns2 = new ArrayList<Object>(segs.subList(k, segs.size())); pos.put("segs", ns2); segs = ns2;
                double rt = g1 > g0 ? Math.max(0, Math.min(1, (now - g0) / (g1 - g0))) : 0;
                pos.put("from", gf); pos.put("to", gt); pos.put("t0", g0); pos.put("t1", g1); pos.put("ratio", Math.floor(rt * 1000 + 0.5) / 1000); pos.put("moving", rt > 0 && rt < 1);
                notes.add("마커 되돌아감 방지: " + ns(Math.floor(newP * 100 + 0.5) / 100) + " → " + ns(Math.floor(prevP * 100 + 0.5) / 100) + " 자리 유지");
            }
        }
        // s294 (YJ: 도착이 판정된 역은 되돌아가지 못한다) — engine/ride-standby.js rsMonoPos 의 st.mkFloor 그대로
        Map<String, Object> pf = mm(st.get("mkFloor"));
        if (pf == null || !key.equals(pf.get("key"))) { pf = obj("key", key, "n", -1.0); st.put("mkFloor", pf); }
        if (num(pos.get("from")) < num(pf.get("n"))) {
            int k2 = -1;
            for (i = 0; i < segs.size(); i++) if (num(mm(segs.get(i)).get("from")) >= num(pf.get("n"))) { k2 = i; break; }
            if (k2 >= 0) {
                Map<String, Object> g = mm(segs.get(k2)); List<Object> ns3 = new ArrayList<Object>(segs.subList(k2, segs.size())); pos.put("segs", ns3); segs = ns3;
                double g0 = num(g.get("t0")), g1 = num(g.get("t1")), rt2 = g1 > g0 ? Math.max(0, Math.min(1, (now - g0) / (g1 - g0))) : 0;
                if (pos.get("ttFrom") == null) pos.put("ttFrom", pos.get("from"));
                pos.put("from", g.get("from")); pos.put("to", g.get("to")); pos.put("t0", g0); pos.put("t1", g1); pos.put("ratio", Math.floor(rt2 * 1000 + 0.5) / 1000); pos.put("moving", rt2 > 0 && rt2 < 1);
                notes.add("도착 확정 역 되돌아감 방지: " + ns(num(pf.get("n"))) + "번 앞으로는 가지 않는다");
            } else if (!segs.isEmpty() && num(pf.get("n")) >= num(mm(segs.get(segs.size() - 1)).get("to"))) {      // s336 — 종착 도착 뒤 구간이 다시 생겨도 종착에 세운다
                if (pos.get("ttFrom") == null) pos.put("ttFrom", pos.get("from"));
                pos.put("from", pf.get("n")); pos.put("to", pf.get("n")); pos.put("t0", null); pos.put("t1", null); pos.put("ratio", 0.0); pos.put("moving", Boolean.FALSE); segs = new ArrayList<Object>(); pos.put("segs", segs);
                notes.add("종착 도착 뒤 되돌아감 방지: " + ns(num(pf.get("n"))) + "번에 세운다");
            }
        }
        if (num(pos.get("from")) > num(pf.get("n"))) pf.put("n", num(pos.get("from")));
        // s321 — engine/ride-standby.js rsMonoPos 의 정차 15초(st.dw) 그대로: 역에 마커가 서는 첫 걸음의 시작 시각을 붙잡아 영점이 잡혀도 타이머를 리셋하지 않는다
        int dwf = (int) num(pos.get("from"));
        Map<String, Object> dwn = dwf >= 0 && dwf < nd.size() ? mm(nd.get(dwf)) : null;
        if (dwf >= 1 && dwn != null && !truthy(dwn.get("isBus")) && dwf < nd.size() - 1 && !segs.isEmpty() && (int) num(mm(segs.get(0)).get("from")) == dwf) {
            boolean dwG = false; List<Object> dwP = eta == null ? null : l(eta.get("passes"));
            if (dwP != null) for (Object px : dwP) { Map<String, Object> pm = mm(px); if (pm != null && (int) num(pm.get("idx")) == dwf && "gps".equals(pm.get("src"))) dwG = true; }
            Map<String, Object> dw = mm(st.get("dw"));
            if (dw == null || !key.equals(dw.get("key")) || (int) num(dw.get("i")) != dwf) {
                List<Object> em = l(r.get("etaMs")); double tt = now;
                if (em != null && dwf < em.size() && em.get(dwf) != null && fin(em.get(dwf))) tt = num(em.get(dwf));
                Map<String, Object> dl0 = mm(st.get("dly"));
                if (dl0 != null && key.equals(dl0.get("key")) && dl0.get("to") != null && (int) num(dl0.get("to")) == dwf && fin(dl0.get("arr"))) { tt = Math.max(tt, num(dl0.get("arr"))); st.remove("dly"); }          // s323
                boolean gone = fin(prevP) && prevP > dwf + (dwG ? 0.12 : 0.002);
                dw = obj("key", key, "i", (double) dwf, "s", gone ? 0.0 : (dwG ? now : Math.min(now, tt)), "g", dwG ? 1.0 : 0.0); st.put("dw", dw);
                if (gone) notes.add("정차 못 봄 " + dwf + "번 — 처음 본 걸음에 마커가 이미 " + ns(round((prevP - dwf) * 100)) + "% 떠난 뒤(" + (dwG ? "GPS 확정" : "시각표") + ")");          // s442: 동작은 그대로, 못 보인 까닭만 기록
                else if (!dwG && now - tt > DWELL_MS) notes.add("정차 못 봄 " + dwf + "번 — 시각표 도착이 " + ns(round((now - tt) / 1000)) + "초 전인데 이제 처음 봄");
            } else if (dwG && num(dw.get("g")) == 0) dw.put("g", 1.0);
            // s322 — engine/ride-standby.js 와 같은 '문 열림(역 근처 GPS) 동안 서 있기': 마지막으로 들어온 시각을 dw.h 에 붙잡고 끊긴 뒤 10초가 지나면 출발
            Map<String, Object> dwStop = stopOf(st, dwf); List<Object> dwTr = trailOf(st);
            double dwEnd; Map<String, Object> g0s = mm(segs.get(0));
            if (st.get("xBd") != null && num(st.get("xBd")) == dwf) dw.put("bd", 1.0);      // s483: boarding station of a late transfer train
            final boolean dwNrt = nrtLeg(nd, dwf, (int) num(g0s.get("to"))) && dw.get("bd") == null;      // s379: 실시간 없는 노선 — 시각표가 기준(문 열림·속도로 정차를 늘리거나 다음 도착을 밀지 않는다)
            if (dw.get("e") != null) dwEnd = num(dw.get("e"));            // 이미 출발로 굳은 정차 — 끝 시각 고정(다시 세우지 않는다)
            else {
                if (dwStop != null && fin(dwStop.get("lat")) && fin(dwStop.get("lng"))) {
                    for (int qi = dwTr.size() - 1; qi >= 0; qi--) {
                        Object tq = dwTr.get(qi); if (tq == null || !fin(at(tq, 0)) || num(at(tq, 0)) < num(dw.get("s"))) break;
                        if (num(at(tq, 0)) > now + 1000 || !fin(at(tq, 1)) || !fin(at(tq, 2)) || (at(tq, 3) != null && fin(at(tq, 3)) && num(at(tq, 3)) > DOOR_ACC_M)) continue;
                        if (rsHav(num(at(tq, 1)), num(at(tq, 2)), num(dwStop.get("lat")), num(dwStop.get("lng"))) <= DOOR_M) { if (dw.get("h") == null || num(at(tq, 0)) > num(dw.get("h"))) dw.put("h", num(at(tq, 0))); break; }
                    }
                }
                // s323 — 속도 기반 출발(engine 과 같은 계산): 최근 12초(4점 이상 · 6초 이상) 앞 절반→뒤 절반 무게중심이 4m/s 이상 · 40m 이상 역에서 멀어지면 지금 출발
                if (dw.get("go") == null && dwStop != null && fin(dwStop.get("lat")) && fin(dwStop.get("lng"))) {
                    List<Object[]> gw = new ArrayList<Object[]>();
                    for (int qi = dwTr.size() - 1; qi >= 0; qi--) {
                        Object tz = dwTr.get(qi); if (tz == null || !fin(at(tz, 0))) continue;
                        if (num(at(tz, 0)) < num(dw.get("s")) || now - num(at(tz, 0)) > GO_WIN_MS) break;
                        if (num(at(tz, 0)) > now + 1000 || !fin(at(tz, 1)) || !fin(at(tz, 2)) || (at(tz, 3) != null && fin(at(tz, 3)) && num(at(tz, 3)) > DOOR_ACC_M)) continue;
                        gw.add(0, new Object[] { num(at(tz, 0)), num(at(tz, 1)), num(at(tz, 2)) });
                    }
                    if (gw.size() >= 4 && (Double) gw.get(gw.size() - 1)[0] - (Double) gw.get(0)[0] >= GO_SPAN_MS) {
                        int gh = gw.size() / 2; double[] ga = new double[3], gb = new double[3];
                        for (int qi = 0; qi < gw.size(); qi++) { double[] gz = qi < gh ? ga : gb; gz[0] += (Double) gw.get(qi)[0]; gz[1] += (Double) gw.get(qi)[1]; gz[2] += (Double) gw.get(qi)[2]; }
                        int na = gh, nb = gw.size() - gh; double ta = ga[0] / na, tb = gb[0] / nb;
                        double gsp = tb > ta ? rsHav(ga[1] / na, ga[2] / na, gb[1] / nb, gb[2] / nb) / ((tb - ta) / 1000) : 0;
                        double gd0 = rsHav(ga[1] / na, ga[2] / na, num(dwStop.get("lat")), num(dwStop.get("lng"))), gd1 = rsHav(gb[1] / nb, gb[2] / nb, num(dwStop.get("lat")), num(dwStop.get("lng")));
                        if (gsp >= RS_XGO_MPS && gd1 - gd0 >= GO_MOVE_M) { dw.put("go", now); notes.add("출발 판정(속도) " + dwf + "번 — 역에서 " + Math.round(gd1) + "m · " + String.format(java.util.Locale.US, "%.1f", gsp) + "m/s"); }
                    }
                }
                dwEnd = num(dw.get("s")) + DWELL_MS;
                if (dwNrt) { }
                else if (dw.get("go") != null) dwEnd = Math.max(dwEnd, num(dw.get("go")));
                else if (dw.get("h") != null) dwEnd = Math.max(dwEnd, dw.get("bd") != null ? num(dw.get("h")) + DOOR_LOST_MS : Math.min(num(dw.get("h")) + DOOR_LOST_MS, num(dw.get("s")) + DOOR_MAX_MS));
                if (now >= dwEnd) dw.put("e", dwEnd);
            }
            if (now >= dwEnd && dw.get("dl") == null) {                       // s323: 실측 출발이 계획보다 늦으면 구간 끝(다음 역 도착)도 그만큼 늦춘다
                dw.put("dl", 1.0);
                double dlt = dwEnd - num(g0s.get("t0"));
                if (dlt > 1000 && dw.get("bd") != null && dwP != null) {      // s483: real departure from the boarding station re-anchors the stations ahead (engine rsMonoPos)
                    double bdS = lastStill(dwTr, dwStop, num(dw.get("s"))), bdM = (!Double.isNaN(bdS) ? Math.min(bdS, dwEnd) : dwEnd) - DWELL_MS;
                    for (Object px : dwP) { Map<String, Object> pm = mm(px); if (pm != null && (int) num(pm.get("idx")) == dwf && pm.get("ms") != null && fin(pm.get("ms")) && num(pm.get("ms")) < bdM) { pm.put("ms", bdM); notes.add("승차역 " + dwf + "번 실제 출발 반영 — 뒤 역 시각을 그만큼 늦춤"); } }
                }
                if (dlt > 1000 && !dwNrt) { g0s.put("t1", num(g0s.get("t1")) + dlt); st.put("dly", obj("key", key, "i", (double) dwf, "d", dlt, "to", num(g0s.get("to")), "arr", g0s.get("t1"))); chainSegs(segs, 0); notes.add("출발 " + Math.round(dlt / 1000) + "초 늦음 → 다음 역 도착도 그만큼 늦춤"); }
            }
            double dwT0 = Math.min(dwEnd, num(g0s.get("t1")) - 1000);
            if (num(g0s.get("t0")) < dwT0) {
                g0s.put("t0", dwT0); pos.put("t0", dwT0);
                if (now < dwEnd) {
                    pos.put("ratio", 0.0); pos.put("moving", Boolean.FALSE);
                    notes.add("마커 정차 " + dwf + "번 — " + ns(round((dwEnd - now) / 1000)) + "초 더(" + (dw.get("h") != null && now - num(dw.get("h")) <= DOOR_LOST_MS ? "문 열림 · GPS 추적 중" : (num(dw.get("g")) != 0 ? "GPS 확정" : "시각표")) + ")");
                } else {
                    double g0 = num(g0s.get("t0")), g1 = num(g0s.get("t1"));
                    double dwR = g1 > g0 ? Math.max(0, Math.min(1, (now - g0) / (g1 - g0))) : 0, dwRp = fin(prevP) ? prevP - dwf : -1;
                    if (dwRp > dwR + 0.001 && dwRp < 0.999 && g1 > now) { double nt0 = (now - dwRp * g1) / (1 - dwRp); g0s.put("t0", nt0); pos.put("t0", nt0); dwR = dwRp; }
                    pos.put("ratio", Math.floor(dwR * 1000 + 0.5) / 1000); pos.put("moving", dwR > 0 && dwR < 1);
                }
            }
        }
        List<Object> keep = new ArrayList<Object>();
        for (i = 0; i < segs.size() && i < 6; i++) { Map<String, Object> x = mm(segs.get(i)); keep.add(list(num(x.get("from")), num(x.get("to")), num(x.get("t0")), num(x.get("t1")))); }
        st.put("mk", obj("key", key, "s", keep));
    }
    static void doUndo(Map<String, Object> st, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")), ux = mm(st.get("rsUndo"));
        st.remove("mk"); st.remove("mkFloor"); st.remove("dw"); st.remove("dly");                   // 되돌리면 마커도 되돌아갈 수 있다
        List<Object> pxs = l(eta.get("passes")); if (pxs == null) pxs = new ArrayList<Object>();
        if (ux == null) return;
        double wi = num(mm(ux.get("w")).get("i")); int ki;
        { Map<String, Object> mtU = mm(st.get("mt")); if (mtU != null && num(mtU.get("i")) == wi) st.remove("mt"); }      // s334: 되돌리면 그 열차 기억도 지운다
        if (truthy(ux.get("x"))) {
            if (truthy(ux.get("pend"))) st.remove("xPend");
            else {
                for (ki = pxs.size() - 1; ki >= 0; ki--) if (gn(pxs.get(ki), "idx") == wi) { if (ux.get("prev") != null) pxs.set(ki, ux.get("prev")); else pxs.remove(ki); }
                Map<String, Object> done = mm(st.get("rsDone")); if (done != null) done.remove(ik(wi));
            }
            st.remove("rsUndo"); st.put("rsOpen", now + 20000); xwait(st, trailOf(st), now, notes);
            if (st.get("xw") != null) { mm(st.get("xw")).put("shr", Boolean.FALSE); mm(st.get("xw")).put("fold", Boolean.FALSE); mm(st.get("xw")).put("seen", Boolean.TRUE); }
            notes.add("환승 확정 되돌림");
        } else {
            for (ki = pxs.size() - 1; ki >= 0; ki--) if (gn(pxs.get(ki), "idx") == wi) { if (ux.get("prev") != null) pxs.set(ki, ux.get("prev")); else pxs.remove(ki); }
            eta.put("boarded", Boolean.FALSE); eta.put("notDeparted", Boolean.TRUE); st.put("wait", ux.get("w")); st.remove("rsUndo"); st.put("rsOpen", 0.0);
            notes.add("승차 확정 되돌림(오버레이)");
        }
    }

    // ★ s348 (engine rsRodeEv): GPS 궤적이 '승차역 250m 안에 있었고(15초 넘게) 그 뒤 400m 넘게 멀어졌다'면 이미 탄 것이다.
    static final double RODE_NEAR_M = 250, RODE_AWAY_M = 400, RODE_MAX_AGE_MS = 600000;
    static boolean rodeEv(Map<String, Object> st, List<Object> tr, double i, double now) {
        try {
            Map<String, Object> s = stopOf(st, i);
            if (s == null || tr == null || tr.isEmpty() || !fin(s.get("lat")) || !fin(s.get("lng"))) return false;
            double first = 0, lastNear = 0; Object last = null;
            for (Object q : tr) {
                if (q == null || now - num(at(q, 0)) > RODE_MAX_AGE_MS) continue;
                Object acc = at(q, 3); if (acc != null && num(acc) > 150) continue;
                double d = rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng"))) - (acc == null ? 30 : num(acc));
                if (d <= RODE_NEAR_M) { if (first == 0) first = num(at(q, 0)); lastNear = num(at(q, 0)); }
                last = q;
            }
            if (first == 0 || last == null || num(at(last, 0)) - lastNear < 15000) return false;
            return rsHav(num(at(last, 1)), num(at(last, 2)), num(s.get("lat")), num(s.get("lng"))) >= RODE_AWAY_M;
        } catch (RuntimeException e) { return false; }
    }
    /** 누른 순간 승차역에 있나: 800m 밖('away')이면 버튼을 거두고 알린다. */
    static void pressVerify(Map<String, Object> st, double i, double now, List<Object> notes) {
        try {
            Map<String, Object> s = stopOf(st, i); List<Object> tr = trailOf(st);
            if (s == null || !fin(s.get("lat")) || !fin(s.get("lng")) || tr.isEmpty() || st.get("rsUndo") == null) return;
            Map<String, Object> P = obj("nowMs", now, "trail", tr, "plan", obj("pts", new ArrayList<Object>(), "pressPt", obj("lat", s.get("lat"), "lng", s.get("lng"))),
                "want", obj("off", Boolean.FALSE, "ridden", Boolean.FALSE, "miss", Boolean.FALSE, "bus", Boolean.FALSE, "press", Boolean.TRUE));
            Map<String, Object> res = RideTrackJ.rideTrack(P), pr = res == null ? null : mm(res.get("press"));
            if (pr == null) return;
            notes.add("승차역확인 " + pr.get("state") + (pr.get("distM") != null ? " " + ns(num(pr.get("distM"))) + "m" : "") + (truthy(pr.get("why")) ? " (" + pr.get("why") + ")" : ""));
            if ("away".equals(pr.get("state")) && rodeEv(st, tr, i, now)) { notes.add("승차역에 있다가 멀어짐 — 이미 탄 것으로 보고 버튼을 거두지 않음"); return; }      // s348
            if ("away".equals(pr.get("state"))) {
                doUndo(st, now, notes);
                st.put("rsToast", obj("t", "승차역에서 " + ns(num(pr.get("distM"))) + "m 떨어져 있어요. 도착해서 다시 눌러 주세요", "until", now + 8000));
                notes.add("승차역에서 멀어 버튼을 거둠");
            }
        } catch (RuntimeException e) { notes.add("승차역확인 실패: " + e.getMessage()); }
    }

    // ═════════════ 경로 카드 버튼 줄의 오른쪽 칸 ═════════════
    static Map<String, Object> rowOut(Map<String, Object> st, double now) {
        try {
            List<Leg> legs = legsOf(mm(st.get("eta"))); double pm = maxPass(mm(st.get("eta"))); List<Object> ev = new ArrayList<Object>();
            for (int k = 0; k < legs.size(); k++) ev.add(obj("done", (k == 0 ? st.get("wait") == null : false) || pm >= legs.get(k).bi || doneAt(st, legs.get(k).bi), "mode", legs.get(k).mode));
            String prev = truthy(st.get("rowSlot")) ? str(st.get("rowSlot")) : "none";
            Map<String, Object> r = RideEtaJ.rideRow(obj("op", "row", "locked", Boolean.TRUE, "legs", ev, "prev", prev)), anim = mm(r.get("anim"));
            if (!r.get("slot").equals(prev)) { st.put("rowAnim", obj("kind", anim.get("kind"), "ms", anim.get("ms"), "ease", anim.get("ease"), "sq", now, "o", prev)); st.put("rowSlot", r.get("slot")); }
            Map<String, Object> an = mm(st.get("rowAnim")); if (an == null) an = obj("kind", "none", "ms", 0, "ease", anim.get("ease"), "sq", 0, "o", "none");
            return obj("slot", r.get("slot"), "label", r.get("label"), "leg", r.get("leg"), "can", "arrive".equals(r.get("slot")) || (st.get("wait") != null || (st.get("xw") != null && st.get("xPend") == null)), "anim", an);
        } catch (RuntimeException e) { return null; }
    }

    // ═════════════ 탑승 줄(앱 탑승 시트 · 오버레이 공통) ═════════════
    static String kick(double dt, boolean late, boolean x) {
        if (late) return x ? "환승하셨다면 눌러 주세요" : "타셨다면 눌러 주세요";
        if (dt > 150000) return x ? "환승 예정" : "탑승 예정";
        if (dt > 90000) return "2분 안에 도착";
        if (dt > 45000) return "1분 안에 도착";
        if (dt > -30000) return "곧 도착해요";
        return "도착했어요";
    }
    static Map<String, Object> rsState(Map<String, Object> st, Map<String, Object> r, double now) {
        Map<String, Object> o = rsState0(st, r, now), toast = mm(st.get("rsToast"));
        if (toast != null && now < num(toast.get("until")) && o != null && o.get("st") != null && !"hidden".equals(o.get("st")) && !"undo".equals(o.get("st"))) { o.put("kick", toast.get("t")); o.put("late", Boolean.FALSE); }
        else if (toast != null && now >= num(toast.get("until"))) st.remove("rsToast");
        return o;
    }
    private static Map<String, Object> mk(String stt, String k, String nm, String bt) {
        Map<String, Object> o = obj("bar", -1, "cbg", "", "cfg", "#0a84ff", "ch", "", "um", "", "kick", "", "mode", "", "chip", "", "x", 0, "late", Boolean.FALSE);
        o.put("st", stt); o.put("k", k); o.put("nm", nm); o.put("bt", bt);
        return o;
    }
    private static void rich(Map<String, Object> o, List<Object> nodes, Map<String, Object> st, Map<String, Object> r, double now, int i, double dep, boolean x, boolean late) {
        Object n = i >= 0 && i < nodes.size() && nodes.get(i) != null ? nodes.get(i) : obj();
        String line = or(g(n, "lineName"), "");
        double dt = dep - now;
        List<Object> cells = l(g(st.get("ovl"), "cells")), map = l(g(st.get("ovl"), "map")); if (cells == null) cells = new ArrayList<Object>(); if (map == null) map = new ArrayList<Object>();
        String col = "";
        for (int j = 0; j < map.size(); j++) if (map.get(j) != null && num(map.get(j)) == i) { col = or(g(at(cells, j), "dc"), ""); break; }
        boolean bus = truthy(g(n, "isBus"));
        o.put("mode", bus ? "bus" : "sub"); o.put("x", x ? 1.0 : 0.0); o.put("late", late);
        o.put("chip", bus ? (line + (line.endsWith("번") ? "" : "번")) : line);
        if (col.length() > 0) { o.put("cbg", col); o.put("cfg", contrast(col)); }
        List<Object> arr = l(r.get("arr")); Object hmo = at(arr, i); String hm = truthy(hmo) ? str(hmo) : "";
        o.put("kick", kick(dt, late, x) + (hm.length() > 0 ? " · " + hm : ""));
        if (dt <= 0 && !late) o.put("bar", Math.max(0, Math.min(1, 1 - (-dt) / RS_SHRINK_MS)));
        String nm = or(g(n, "name"), "");
        o.put("nm", nm + (!bus && nm.length() > 0 && !nm.endsWith("역") ? "역" : ""));
    }
    static Map<String, Object> rsState0(Map<String, Object> st, Map<String, Object> r, double now) {
        Map<String, Object> eta = mm(st.get("eta")); List<Object> nodes = eta == null ? null : l(eta.get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        Map<String, Object> u0 = mm(st.get("rsUndo"));
        if (u0 != null && now < num(u0.get("until"))) {
            int uwi = (int) num(mm(u0.get("w")).get("i")); Object un0 = uwi >= 0 && uwi < nodes.size() ? nodes.get(uwi) : null;
            String un = truthy(un0) ? or(g(un0, "name"), "") : "";
            String kk = truthy(u0.get("x")) ? (truthy(u0.get("pend")) ? "환승 예정으로 기록했어요" : "환승 완료로 기록했어요") : "탑승으로 기록했어요";
            Map<String, Object> uo = mk("undo", kk, un, "되돌리기");
            if (truthy(un0)) { rich(uo, nodes, st, r, now, uwi, now, truthy(u0.get("x")), false); uo.put("k", kk); uo.put("bar", -1.0); }
            return uo;
        }
        if (carOn(st)) {                                                  // s512: 차량 이동 — 타기 전엔 [탑승] · 누른 뒤엔 남은 거리 · 도착 예상 알약
            Map<String, Object> cd = mm(st.get("dt")); String cn = or(cd.get("name"), ""); boolean on = truthy(cd.get("on"));
            Map<String, Object> co = mk(on || (truthy(cd.get("shr")) && !(st.get("rsOpen") != null && num(st.get("rsOpen")) > now)) ? "wait" : "board", cn + "까지 차량 이동", cn, on ? "" : "탑승");
            co.put("mode", "car"); co.put("chip", "차량 이동"); co.put("cbg", "#5e5ce6"); co.put("cfg", "#ffffff");
            co.put("kick", on ? (cd.get("ld") != null ? "차로 이동 중 · " + dtKm(num(cd.get("ld"))) + " · 약 " + ns(Math.max(1, round((cd.get("le") != null ? num(cd.get("le")) : 0.0) / 60.0))) + "분" : "차로 이동 중") : "차량 탑승 예정");
            return co;
        }
        if (st.get("wait") != null) {
            Map<String, Object> w = mm(st.get("wait")); int wi = (int) num(w.get("i")); Object wn = wi >= 0 && wi < nodes.size() ? nodes.get(wi) : null;
            String nm = truthy(wn) ? or(g(wn, "name"), "") : "";
            Object hmo = at(l(r.get("arr")), wi); String hm = truthy(hmo) ? str(hmo) : "";
            boolean open = now >= num(w.get("arrMs")) - RS_LEAD_MS || (!truthy(w.get("shr")) && now >= num(w.get("arrMs")) - RS_WAIT_LEAD_MS) || (truthy(st.get("rsOpen")) ? num(st.get("rsOpen")) : 0) > now;      // s256: 10분 전부터 열리지만 사용자가 접어 두면 2분 전까지는 알약
            Map<String, Object> wo = mk(open ? "board" : "wait", nm + (hm.length() > 0 ? " " + hm : "") + " 출발", nm, "탑승");
            if (truthy(wn)) rich(wo, nodes, st, r, now, wi, num(w.get("arrMs")), false, now - num(w.get("arrMs")) >= RS_SHRINK_MS);
            return wo;
        }
        if (st.get("xw") != null) {
            Map<String, Object> x = mm(st.get("xw")); double dt = num(x.get("arrMs")) - now; boolean late = -dt >= RS_SHRINK_MS, forced = (truthy(st.get("rsOpen")) ? num(st.get("rsOpen")) : 0) > now; String stt;
            if (st.get("xPend") != null) stt = "wait";
            else if (forced) { stt = "board"; x.put("seen", Boolean.TRUE); }
            else if (st.get("xArr") != null && num(st.get("xArr")) == num(x.get("i")) && !truthy(x.get("shr")) && !late && !(truthy(x.get("fold")) && dt > RS_LEAD_MS)) { stt = "board"; x.put("seen", Boolean.TRUE); }      // s535: 환승 지점 도착 → [환승] 버튼
            else if (dt > RS_LEAD_MS || late) stt = truthy(x.get("seen")) ? "wait" : "hidden";
            else if (truthy(x.get("shr")) && dt > 0) stt = "wait";      // s229: 닫아 둔 알약도 차가 오는 시각이 되면 다시 펼쳐 버튼을 보여 준다
            else { stt = "board"; x.put("seen", Boolean.TRUE); }
            if (stt.equals("hidden")) return obj("st", "hidden");
            int xi = (int) num(x.get("i")); Object xno = xi >= 0 && xi < nodes.size() ? nodes.get(xi) : null;
            String xn = truthy(xno) ? or(g(xno, "name"), "") : "";
            Object xho = at(l(r.get("arr")), xi); String xh = truthy(xho) ? str(xho) : "";
            Map<String, Object> xo = mk(stt, xn + (xh.length() > 0 ? " " + xh : "") + " 출발", xn, "환승완료");
            rich(xo, nodes, st, r, now, xi, num(x.get("arrMs")), true, late);
            return xo;
        }
        return obj("st", "hidden");
    }

    // ═════════════ 하단 줄(추천 · 앱 종료) ═════════════
    static final double RS_END_BTN_MS = 0;
    static Map<String, Object> rows(Map<String, Object> st, Map<String, Object> r, double now, Map<String, Object> dest, int finLv, boolean arrived) {
        Map<String, Object> cfg = mm(st.get("cfg")); if (cfg == null) cfg = obj();
        Map<String, Object> ad = mm(st.get("rcAd"));
        int dn = dest != null ? (int) num(dest.get("nodeIdx")) : -1, k = 0;
        Map<String, Object> reco = null, getoff = null;
        Object etaMs = r.get("etaMs");
        double rem = (dn >= 0 && etaMs != null && hasEta(etaMs, dn)) ? round((etaAt(etaMs, dn) - now) / 1000) : Double.NaN;
        if (arrived && truthy(st.get("arrivedAt")) && now - num(st.get("arrivedAt")) >= RS_END_BTN_MS) {
            String cheer = "오늘도 수고 많았어요";
            try {
                Map<String, Object> eta = mm(st.get("eta"));
                double tz = (eta != null && eta.get("tzOffsetMin") != null) ? num(eta.get("tzOffsetMin")) : 540;     // (st.eta && st.eta.tzOffsetMin) != null
                String c = RideEtaJ.arrCheer(now, tz, null);
                if (truthy(c)) cheer = c;
            } catch (RuntimeException e) { }
            double gat = num(st.get("arrivedAt"));
            getoff = obj("on", Boolean.TRUE, "ch", charOf(gat), "a", "도착했어요", "b", clampTxt(cheer, 40), "end", "앱 종료", "at", gat); k = 2;
        } else if (ad != null && !Boolean.FALSE.equals(mm(cfg.get("allowed")) == null ? null : mm(cfg.get("allowed")).get("arrive_reco")) && !(st.get("rcDis") != null && num(st.get("rcDis")) == num(ad.get("at")))
            && now - num(ad.get("at")) < 25 * 60000 && !Double.isNaN(rem) && rem <= 7 * 60 && rem > -30 && st.get("wait") == null && !shortRoute(cfg)) {
            reco = obj("on", Boolean.TRUE, "ch", charOf(num(ad.get("at"))), "a", ad.get("a"), "b", ad.get("b"), "m", ad.get("m"), "go", ad.get("go"), "ok", "확인", "at", ad.get("at")); k = 1;
        }
        Map<String, Object> rh = mm(st.get("rowHold"));
        if (rh == null) { rh = obj("k", 0, "at", 0, "reco", null, "getoff", null); st.put("rowHold", rh); }
        if (k >= num(rh.get("k")) || now - num(rh.get("at")) >= 30000) {
            if (k > 0) { rh.put("k", (double) k); rh.put("at", now); rh.put("reco", reco); rh.put("getoff", getoff); } else rh.put("k", 0.0);
        } else {
            Map<String, Object> rhr = mm(rh.get("reco"));
            boolean dead = (num(rh.get("k")) == 1 && rhr != null && st.get("rcDis") != null && num(st.get("rcDis")) == num(rhr.get("at")));
            if (dead) rh.put("k", 0.0); else { reco = rhr; getoff = mm(rh.get("getoff")); }
        }
        return obj("reco", reco != null ? reco : obj("on", Boolean.FALSE), "getoff", getoff != null ? getoff : obj("on", Boolean.FALSE));
    }

    /** 접힌 알약에 보일 한 줄(JS rsPillTxt) */
    static String pillTxt(Map<String, Object> rs, String line1, String line2, String pill, List<Object> cells, int cur) {
        if (rs != null && !truthy(rs.get("end")) && ("wait".equals(rs.get("st")) || "board".equals(rs.get("st")))) {
            String nm0 = truthy(rs.get("ch")) ? "" : (rs.get("nm") == null ? "" : str(rs.get("nm"))), cp0 = truthy(rs.get("ch")) ? str(rs.get("ch")) : (truthy(rs.get("chip")) ? str(rs.get("chip")) : "");
            String lab = nm0.length() > 0 && cp0.length() > 0 ? nm0 + " · " + cp0 : (nm0.length() > 0 ? nm0 : cp0);
            if (nm0.length() > 0 && lab.length() > 18) lab = nm0;      // s229: 대기 · 이름 · 노선 (너무 길면 이름만)
            return lab.length() > 0 ? "대기 · " + lab : "대기";
        }
        String c = line1 == null ? "" : line1; int k = c.indexOf(" ▸ ");
        if (k > 0) c = c.substring(0, k);
        if (c.startsWith("● ")) c = c.substring(2);
        c = jsTrim(c);
        if (pill != null && pill.length() > 0) c = pill;
        if (c.length() == 0 && cur >= 0 && cur < cells.size() && truthy(g(cells.get(cur), "n"))) c = str(g(cells.get(cur), "n"));
        String arr = "";
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d{1,2}:\\d{2})\\s*도착").matcher(line2 == null ? "" : line2);
        if (m.find()) arr = m.group(1);
        if (c.length() == 0) return arr.length() > 0 ? arr + " 도착" : "";
        return arr.length() > 0 ? c + " · " + arr + " 도착" : c;
    }
    private static String jsTrim(String s) { int a = 0, b = s.length(); while (a < b && Character.isWhitespace(s.charAt(a))) a++; while (b > a && Character.isWhitespace(s.charAt(b - 1))) b--; return s.substring(a, b); }
    /** 환승 칸: 다음 구간 탑승 노드(bi) 앞의 환승 걷기 칸(노드가 아닌 칸) — 없으면 탑승 노드 바로 앞 칸. 현위치 칸(cur) 뒤가 아니면 -1. (JS rsXferCell). atBoard(시트 board 단계)면 승차역 칸 자체 */
    static int xferCell(List<Object> map, int cur, int bi, boolean atBoard) {
        int bj = -1, j;
        for (j = 0; j < map.size(); j++) { Object mo = map.get(j); if (mo != null && num(mo) == bi) { bj = j; break; } }
        if (bj <= cur) return -1;
        if (atBoard) return bj;      // s452: 승차 시트가 뜬 동안은 승차역 칸 자체
        for (j = bj - 1; j > cur; j--) { Object mo = map.get(j); if (!(mo != null && num(mo) >= 0)) return j; }
        return (bj - 1 > cur) ? bj - 1 : -1;
    }
    /** 하차·환승 하이라이트 단계(웹 _ovlAlertLevelRaw, JS rsOvlLevel) → { 단계, 마지막 구간(1|0), 최종 3정거장 전(1|0), 마지막 구간 한 정거장 전(1|0) } */
    static int[] ovlLevel(Map<String, Object> st, double curIdx, int curPos) { return ovlLevel(st, curIdx, curPos, null); }
    static int[] ovlLevel(Map<String, Object> st, double curIdx, int curPos, Map<String, Object> pos) {
        Map<String, Object> cfg = mm(st.get("cfg")); if (cfg == null) cfg = obj();
        List<Object> tg = l(cfg.get("targets")); if (tg == null) tg = new ArrayList<Object>();
        Map<String, Object> eta = mm(st.get("eta")); if (eta == null) eta = obj();
        List<Object> nodes = l(eta.get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        Map<String, Object> L = mm(st.get("ovlLatch"));
        if (L == null) { L = obj("a", -1, "lv", 0, "fin", Boolean.TRUE); st.put("ovlLatch", L); }
        if (num(L.get("a")) >= 0) {
            List<Leg> legs = legsOf(eta); double bNext = -1; boolean released;
            for (Leg lg : legs) if (lg.bi > num(L.get("a"))) { bNext = lg.bi; break; }
            if (bNext >= 0) {
                Map<String, Object> xw = mm(st.get("xw"));
                released = doneAt(st, bNext) || maxPass(eta) >= bNext || (curIdx > bNext && !(xw != null && num(xw.get("i")) == bNext));
            } else released = curIdx > num(L.get("a"));
            if (released) { L.put("a", -1.0); L.put("lv", 0.0); }
        }
        int lv = 0, pre = 0; boolean fin = true; double aNow = -1; Map<String, Object> seg = null;
        Object nd = curIdx >= 0 ? at(nodes, (int) curIdx) : null;
        boolean riding = curPos >= 0 && truthy(nd) && !truthy(g(nd, "isOrigin")) && !truthy(g(nd, "isWalk")) && (truthy(g(nd, "isBus")) || truthy(g(nd, "isSub"))) && st.get("wait") == null && !truthy(st.get("xw"));
        if (riding) {
            for (Object to : tg) { Map<String, Object> t = mm(to); if (num(t.get("seqPos")) >= curPos && (seg == null || num(t.get("seqPos")) < num(seg.get("seqPos")))) seg = t; }
            if (seg != null) {
                aNow = num(seg.get("nodeIdx"));
                int rem = (int) (num(seg.get("seqPos")) - curPos);
                lv = rem == 2 ? 2 : (rem <= 1 ? 1 : 0);
                if (lv > 0 && !stageOk(mm(st.get("cfg")), seg, lv, curPos, pos)) lv = 0;      // s498 · s499
                fin = !"transfer".equals(seg.get("kind"));
                if (!fin && lv == 2) lv = 0;
                pre = (fin && rem == 3) ? 1 : 0;
            }
        }
        if (lv > 0 && aNow >= 0) {
            if (num(L.get("a")) != aNow) { L.put("a", aNow); L.put("lv", (double) lv); L.put("fin", fin); }
            else if (num(L.get("lv")) == 0 || lv < num(L.get("lv"))) L.put("lv", (double) lv);
        }
        boolean latched = num(L.get("a")) >= 0, lfin = !Boolean.FALSE.equals(L.get("fin"));
        return new int[] { latched ? (int) num(L.get("lv")) : lv, (latched ? lfin : fin) ? 1 : 0, pre, (latched ? (lfin && num(L.get("lv")) == 1) : (fin && lv == 1)) ? 1 : 0 };
    }

    // ═════════════ 오버레이 ═════════════
    static String p2(double n) { return (n < 10 ? "0" : "") + ns(n); }
    static Map<String, Object> overlay(Map<String, Object> st, Map<String, Object> r, double curIdx, int curPos, double now, Map<String, Object> dest, String destName, boolean moving, boolean done, double showIdx) {
        if (Double.isNaN(showIdx)) showIdx = curIdx;
        Map<String, Object> ov = mm(st.get("ovl"));
        if (done) return obj("active", Boolean.FALSE);
        if (ov == null || l(ov.get("cells")) == null || l(ov.get("cells")).isEmpty()) return null;
        List<Object> map = l(ov.get("map")); if (map == null) map = new ArrayList<Object>();
        List<Object> ocells = l(ov.get("cells")), cells = new ArrayList<Object>();
        int j, cur = -1, firstNode = -1;
        List<Object> arr = l(r.get("arr"));
        for (j = 0; j < ocells.size(); j++) {
            Object cc = copy(ocells.get(j)); Object nio = at(map, j); int ni = nio != null ? (int) num(nio) : -1;
            if (ni >= 0 && truthy(at(arr, ni)) && cc instanceof Map) ((Map<String, Object>) cc).put("t", at(arr, ni));
            cells.add(cc);
            if (ni >= 0) { if (firstNode < 0) firstNode = j; if (ni <= showIdx) cur = j; }
        }
        if (cur < 0) cur = firstNode >= 0 ? firstNode : 0;
        boolean arrived = dest != null && curPos >= num(dest.get("seqPos"));
        if (arrived && !truthy(st.get("arrivedAt"))) st.put("arrivedAt", now);
        Map<String, Object> rs = arrived ? obj("st", "board", "end", Boolean.TRUE, "bt", "안내 종료", "k", "목적지에 도착했어요", "ch", "도착", "nm", destName == null ? "" : destName, "bar", -1, "cbg", "", "cfg", "#0a84ff") : rsState(st, r, now);
        boolean xf = false; int cur0 = cur;
        if (!arrived && st.get("wait") == null && truthy(st.get("xw")) && rs != null && ("board".equals(rs.get("st")) || "wait".equals(rs.get("st")))) {
            int xj = xferCell(map, cur, (int) num(mm(st.get("xw")).get("i")), "board".equals(rs.get("st")));      // s452: 승차 시트(2분 전~)가 뜨면 승차역 칸
            if (xj > cur) { cur = xj; xf = true; }
        }
        if (xf) moving = false;
        int nextJ = -1;
        for (j = cur0 + 1; j < cells.size(); j++) { Object mo = at(map, j); if (mo != null && num(mo) >= 0) { nextJ = j; break; } }
        String cn = cur0 < cells.size() ? jstr(g(cells.get(cur0), "n")) : "", nn = nextJ >= 0 ? jstr(g(cells.get(nextJ), "n")) : "";
        String line1 = truthy(nn) && nn.length() > 0 ? cn + " ▸ " + nn : "● " + cn;
        String pill = (moving && nextJ >= 0) ? or(g(cells.get(nextJ), "m"), "") : "";
        String line2 = ""; int dn = dest != null ? (int) num(dest.get("nodeIdx")) : -1;
        Object etaMs = r.get("etaMs");
        if (dn >= 0 && etaMs != null && at(etaMs, dn) != null) {
            double mmn = Math.max(0, round((etaAt(etaMs, dn) - now) / 60000));
            Object ad = at(arr, dn);
            line2 = "남은시간: " + p2(Math.floor(mmn / 60)) + "시간 " + p2(mmn % 60) + "분" + (truthy(ad) ? " · " + str(ad) + "도착" : "");
        }
        int lv = 0; List<Object> tg = l(mm(st.get("cfg")) == null ? null : mm(st.get("cfg")).get("targets")); if (tg == null) tg = new ArrayList<Object>();
        Map<String, Object> bTg = null;
        for (int i = 0; i < tg.size(); i++) {
            Map<String, Object> t = mm(tg.get(i));
            int rem = (int) (num(t.get("seqPos")) - curPos);
            if (curPos >= 0 && (rem == 1 || rem == 2) && stageOk(mm(st.get("cfg")), t, rem, curPos, mm(r.get("pos")))) { if (lv == 0 || rem < lv) { lv = rem; bTg = t; } }
        }
        String banner = "";
        if (bTg != null && !(dest != null && curPos >= num(dest.get("seqPos")))) {
            String bn = str(bTg.get("name")), nl = or(bTg.get("nextLine"), "다음 노선");
            banner = "transfer".equals(bTg.get("kind")) ? (lv == 1 ? "다음 정거장 " + bn + " — " + nl + " 환승 준비" : bn + "에서 " + nl + " 환승 · 2정거장 전")
                : (lv == 1 ? "다음 정거장 " + bn + " — 내릴 준비하세요" : bn + "까지 2정거장 남았어요");
        } else if (dest != null && curPos >= num(dest.get("seqPos"))) banner = (truthy(destName) ? destName : or(dest.get("name"), "목적지")) + (blind(st, mm(st.get("cfg")), r.get("etaMs")) ? " 도착 즈음이에요 — 내릴 준비하세요" : "에 도착했어요");      // s499
        int[] al = ovlLevel(st, curIdx, curPos, mm(r.get("pos")));      // { 단계, 마지막 구간(1|0), 최종 3정거장 전, 마지막 구간 한 정거장 전 }
        Map<String, Object> oa = mm(st.get("ovlAlert")); if (oa == null) { oa = obj("lv", 0, "at", 0); st.put("ovlAlert", oa); }
        if (num(oa.get("lv")) != al[0]) { oa.put("lv", (double) al[0]); if (al[0] > 0) oa.put("at", now); }
        Map<String, Object> alw = mm(mm(st.get("cfg")) == null ? null : mm(st.get("cfg")).get("allowed"));
        boolean vibe = !arrived && al[0] > 0 && !Boolean.FALSE.equals(alw == null ? null : alw.get(al[1] == 1 ? "near_arrive" : "transfer"));
        Map<String, Object> rowsO = rows(st, r, now, dest, al[3], arrived);
        Map<String, Object> out = obj("active", Boolean.TRUE, "line1", line1, "pill", pill, "track", new ArrayList<Object>(), "cur", cur, "base", truthy(ov.get("base")) ? ov.get("base") : 0, "line2", line2, "line3", "",
            "alert", arrived ? 0 : al[0], "alertAt", truthy(oa.get("at")) ? oa.get("at") : 0, "alertVibe", vibe, "banner", banner, "destName", destName == null ? "" : destName,
            "pre", !arrived && al[0] == 0 && al[2] == 1, "moving", moving, "rs", rs, "reco", rowsO.get("reco"), "getoff", rowsO.get("getoff"), "cells", cells);
        out.put("pillTxt", pillTxt(rs, line1, line2, pill, cells, cur0));
        if (xf) out.put("xfer", Boolean.TRUE);
        if (truthy(ov.get("theme"))) out.put("theme", ov.get("theme"));
        Map<String, Object> sh = share(st, r, cells, map, cur0, moving, dest, destName, now);
        if (sh != null) out.put("share", sh);
        if (!arrived) carOvl(st, out, map, now);
        return out;
    }
    /** s526: 차량 이동 중이면 오버레이 칸을 '내 위치(차량 이동) → 경유지(도착 예상) → 그 뒤'로 접는다(엔진 rsCarOvl 과 같다). */
    @SuppressWarnings("unchecked")
    static void carOvl(Map<String, Object> st, Map<String, Object> out, List<Object> map, double now) {
        if (!carOn(st)) return;
        Map<String, Object> dt = mm(st.get("dt")); int wj = -1;
        for (int j = 0; j < map.size(); j++) { Object mo = at(map, j); if (mo != null && num(mo) == num(dt.get("i"))) { wj = j; break; } }
        List<Object> cells = l(out.get("cells"));
        if (wj < 0 || cells == null || wj >= cells.size() || !(cells.get(wj) instanceof Map)) return;
        Object tzo = mm(st.get("eta")) != null ? mm(st.get("eta")).get("tzOffsetMin") : null; double tz = tzo != null && fin(tzo) ? num(tzo) : 540;
        Map<String, Object> wp = (Map<String, Object>) cells.get(wj);
        Map<String, Object> me = obj("n", "내 위치", "t", dt.get("ld") != null && fin(dt.get("ld")) ? dtKm(num(dt.get("ld"))) : "", "g", "차량 이동", "gp", Boolean.TRUE, "gc", "#5e5ce6", "rc", "#8e8e93", "dc", truthy(wp.get("dc")) ? wp.get("dc") : "#0a84ff", "dk", 1);
        if (dt.get("le") != null && fin(dt.get("le"))) {
            long mmn = (long) Math.floor((now + num(dt.get("le")) * 1000 + tz * 60000) / 60000); long hh = Math.floorMod(mmn / 60, 24L), mi = Math.floorMod(mmn, 60L);
            wp.put("t", (hh < 10 ? "0" : "") + hh + ":" + (mi < 10 ? "0" : "") + mi);
        }
        wp.put("lc", "#8e8e93");
        List<Object> nc = new ArrayList<Object>(); nc.add(me); nc.addAll(cells.subList(wj, cells.size()));
        out.put("cells", nc); out.put("cur", 0); out.put("base", 0);
        out.put("line1", "내 위치 ▸ " + (truthy(wp.get("n")) ? str(wp.get("n")) : or(dt.get("name"), "")));
    }
    private static String jstr(Object o) { return o == null ? "undefined" : str(o); }

    static String shareFoot(boolean mv, String nextName, int left) {
        return mv ? "다음 역 " + nextName + " 이동 중 · " + left + "개 역 남음" : (left > 0 ? left + "개 역 남음" : "도착했어요");
    }
    static Map<String, Object> share(Map<String, Object> st, Map<String, Object> r, List<Object> cells, List<Object> map, int cur, boolean moving, Map<String, Object> dest, String destName, double now) {
        List<String[]> stn = new ArrayList<String[]>(); List<Integer> at = new ArrayList<Integer>(); int j;
        for (j = 0; j < cells.size(); j++) {
            Object cj = cells.get(j); String nm = truthy(cj) && truthy(g(cj, "n")) ? str(g(cj, "n")) : "";
            Object mo = RideJs.at(map, j);
            if (!(mo != null && num(mo) >= 0) || nm.length() == 0) { at.add(stn.size() - 1); continue; }
            if (!stn.isEmpty() && stn.get(stn.size() - 1)[0].equals(nm)) { at.add(stn.size() - 1); continue; }
            stn.add(new String[] { nm, truthy(g(cj, "t")) ? str(g(cj, "t")) : "" });
            at.add(stn.size() - 1);
        }
        int dn = dest != null ? (int) num(dest.get("nodeIdx")) : -1; Object etaMs = r.get("etaMs");
        if (stn.isEmpty() || dn < 0 || etaMs == null || at(etaMs, dn) == null || !hasEta(etaMs, dn)) return null;
        int hit = Math.max(0, Math.min(stn.size() - 1, cur < at.size() && at.get(cur) != null ? at.get(cur) : 0));
        double arrMs = etaAt(etaMs, dn), rem = Math.max(0, round((arrMs - now) / 60000));
        double kst = arrMs + 9 * 3600000.0, totMin = Math.floor(kst / 60000), hh = ((Math.floor(totMin / 60) % 24) + 24) % 24, mi = ((totMin % 60) + 60) % 60;
        String hm = p2(hh) + "시" + p2(mi) + "분", dur = p2(Math.floor(rem / 60)) + "시" + p2(rem % 60) + "분";
        String nextName = hit < stn.size() - 1 ? stn.get(hit + 1)[0] : "";
        boolean mv = moving && nextName.length() > 0;
        String curTxt = mv ? stn.get(hit)[0] + "→" + nextName + " 이동 중" : (st.get("wait") != null ? stn.get(hit)[0] + " 승차 대기" : stn.get(hit)[0]);
        String from = stn.get(0)[0], to = truthy(destName) ? destName : (dest != null && truthy(dest.get("name")) ? str(dest.get("name")) : stn.get(stn.size() - 1)[0]);
        List<Object> sl = new ArrayList<Object>();
        for (String[] s : stn) sl.add(obj("n", s[0], "t", s[1]));
        return obj("text", from + " - " + curTxt + " - " + to + " (도착예정시간: " + hm + ")\n[남은시간: " + dur + "]", "from", from, "cur", curTxt, "to", to, "arr", hm, "rem", dur,
            "stations", sl, "hit", hit, "moving", mv, "left", Math.max(0, stn.size() - 1 - hit), "next", nextName,
            "foot", shareFoot(mv, nextName, Math.max(0, stn.size() - 1 - hit)), "lb", obj("t", "길동무 · 내 위치", "a", "도착예정시간: ", "r", "남은시간 "));      // 공유 그림의 아래 한 줄과 글머리는 엔진이 정한다(s207)
    }

    // ═════════════ 하차 7분 전 추천 판단(arrive-reco) ═════════════
    static final double ARR_PRE_MIN = 7, ARR_RECENT_MS = 30 * 60 * 1000;
    static double kstMin(double ms) { double m = Math.floor(ms / 60000) + 540; return ((m % 1440) + 1440) % 1440; }
    static String arrSlot(double arrMs) {
        double m = kstMin(arrMs);
        if (m >= 17 * 60 && m <= 21 * 60) return "night";
        if (m >= 21 * 60 + 1) return "shop";
        if (m >= 7 * 60 + 1 && m <= 10 * 60) return "morning";
        if (m >= 10 * 60 + 1 && m <= 16 * 60 + 59) return "lunch";
        return "none";
    }
    static boolean arrIsDinner(double arrMs) { double m = kstMin(arrMs); return m >= 17 * 60 && m < 19 * 60; }
    static double arrRemainMin(double arrMs, double nowMs) {
        double m = round((arrMs - nowMs) / 60000);
        if (!fin(m) || m < 1 || m > ARR_PRE_MIN + 2) return ARR_PRE_MIN;
        return Math.min(ARR_PRE_MIN, m);
    }
    /** rsRecoFresh(texts, arrMs, nowMs) — 받아 둔 추천 글의 '하차 N분 전' · '도착 예정 HH:MM' 을 지금 값으로(엔진 ride-standby.js 와 같다). 입력이 이상하면 그대로. */
    static String[] recoFresh(String[] t, long arrMs, long nowMs) {
        if (t == null || arrMs <= 0L || nowMs <= 0L) return t;
        long m = Math.max(1L, Math.min(7L, (long) round((arrMs - nowMs) / 60000.0)));
        long km = ((arrMs / 60000L) + 540L) % 1440L; if (km < 0) km += 1440L;
        String hm = (km / 60 < 10 ? "0" : "") + (km / 60) + ":" + (km % 60 < 10 ? "0" : "") + (km % 60);
        String[] o = new String[t.length];
        for (int i = 0; i < t.length; i++) o[i] = t[i] == null ? null : t[i].replaceAll("하차 \\d+분 전", "하차 " + m + "분 전").replaceAll("도착 예정 \\d{2}:\\d{2}", "도착 예정 " + hm);
        return o;
    }
    /** arrRecoWhen({ arrMs, remSec, dest, lastKey, lastAt, nowMs }) */
    static Map<String, Object> arrRecoWhen(Map<String, Object> o0) {
        Map<String, Object> o = o0 == null ? obj() : o0;
        double arrMs = num(o.get("arrMs")), nowMs = num(o.get("nowMs")); if (!fin(nowMs)) nowMs = 0;
        Object remO = o.get("remSec"); double rem = (remO == null || "".equals(remO)) ? Double.NaN : num(remO); boolean remNull = (remO == null || "".equals(remO));
        String dest = o.get("dest") == null ? "" : str(o.get("dest")), lastKey = o.get("lastKey") == null ? "" : str(o.get("lastKey"));
        double lastAt = num(o.get("lastAt")); if (!fin(lastAt)) lastAt = 0;
        Map<String, Object> r = obj("v", 1, "fire", Boolean.FALSE, "why", "input", "key", "", "slot", "none", "dinner", Boolean.FALSE, "remMin", ARR_PRE_MIN, "pre", ARR_PRE_MIN, "askMs", 60000);
        if (arrMs == 0 || !fin(arrMs) || remNull || !fin(rem)) return r;
        r.put("slot", arrSlot(arrMs)); r.put("dinner", arrIsDinner(arrMs)); r.put("remMin", arrRemainMin(arrMs, nowMs));
        if (rem > ARR_PRE_MIN * 60 || rem < 60) {
            r.put("why", "window");
            r.put("askMs", rem > ARR_PRE_MIN * 60 ? Math.max(5000, Math.min(60000, round((rem - ARR_PRE_MIN * 60 - 5) * 1000))) : 60000.0);
            return r;
        }
        r.put("key", str(o.get("arrMs")) + "|" + dest);
        if (lastKey.equals(r.get("key"))) { r.put("why", "dup"); return r; }
        if (lastAt != 0 && (nowMs - lastAt) < ARR_RECENT_MS) { r.put("why", "recent"); return r; }
        r.put("fire", Boolean.TRUE); r.put("why", "ok"); r.put("askMs", 60000.0);
        return r;
    }
    static Map<String, Object> reco(Map<String, Object> st, Map<String, Object> r, Map<String, Object> dest, String destName, double now, boolean off) {
        Map<String, Object> cfg = mm(st.get("cfg")); if (cfg == null) cfg = obj();
        Map<String, Object> base = obj("fire", Boolean.FALSE, "dest", destName == null ? "" : destName, "alertAt", truthy(st.get("recoAt")) ? st.get("recoAt") : 0);
        if (dest == null || st.get("wait") != null || off || Boolean.FALSE.equals(mm(cfg.get("allowed")) == null ? null : mm(cfg.get("allowed")).get("arrive_reco"))) { base.put("why", "off"); return base; }
        if (shortRoute(cfg)) { base.put("why", "short"); return base; }      // s498: 3정거장 이내 경로는 하차 추천을 내지 않는다
        int dn = (int) num(dest.get("nodeIdx")); Object etaMs = r.get("etaMs");
        double arrMs = (etaMs != null && dn >= 0) ? etaAt(etaMs, dn) : Double.NaN;
        if (Double.isNaN(arrMs) || !fin(arrMs)) { base.put("why", "noeta"); return base; }
        double remSec = round((arrMs - now) / 1000);
        Map<String, Object> w = arrRecoWhen(obj("arrMs", arrMs, "remSec", remSec, "nowMs", now, "dest", destName == null ? "" : destName, "lastKey", truthy(st.get("recoKey")) ? st.get("recoKey") : "", "lastAt", truthy(st.get("recoAt")) ? st.get("recoAt") : 0));
        base.put("remSec", remSec); base.put("slot", w != null ? w.get("slot") : "none"); base.put("dinner", w != null && truthy(w.get("dinner"))); base.put("why", w != null ? w.get("why") : "input");
        if (w == null || !truthy(w.get("fire"))) return base;
        st.put("recoKey", w.get("key")); st.put("recoAt", now); base.put("alertAt", now);
        Object loc = null; List<Object> stops = l(st.get("stops"));
        if (stops != null) for (Object s : stops) if (s != null && g(s, "i") != null && num(g(s, "i")) == dn) { loc = obj("lat", g(s, "lat"), "lng", g(s, "lng")); break; }
        base.put("fire", Boolean.TRUE); base.put("key", w.get("key")); base.put("arrMs", arrMs); base.put("remMin", w.get("remMin")); base.put("loc", loc);
        return base;
    }

    // ═════════════ 재동기 · 다음 호출 간격 · 승차 대기 ═════════════
    /** s268: 이 걸음의 시각표 우선 여부(구간별) — 엔진 rsTtNow 와 같은 판정: 지하철을 타고 가는 구간이면 true, 버스·환승 사이는 false, 대기 중·통과 없음·목적지 뒤는 eta.timetableFirst 그대로 */
    static boolean ttNow(Map<String, Object> st, Map<String, Object> eta, List<Object> passes) {
        boolean tf = eta != null && Boolean.TRUE.equals(eta.get("timetableFirst"));
        if (eta == null || Boolean.FALSE.equals(eta.get("boarded")) || Boolean.TRUE.equals(eta.get("notDeparted")) || st.get("wait") != null || truthy(st.get("xw")) || truthy(st.get("xPend"))) return tf;
        List<Object> nd = l(eta.get("nodes")); if (nd == null) nd = new ArrayList<Object>();
        int prog = -1, i, j;
        for (i = 0; i < passes.size(); i++) { double pi = gn(passes.get(i), "idx"); if (fin(pi) && pi > prog && pi < nd.size()) prog = (int) pi; }
        if (prog < 0 || !truthy(nd.get(prog)) || truthy(g(nd.get(prog), "isWalk")) || truthy(g(nd.get(prog), "isOrigin"))) return tf;
        for (j = prog + 1; j < nd.size(); j++) { Object n = nd.get(j); if (truthy(n) && !truthy(g(n, "isWalk")) && !truthy(g(n, "isOrigin")) && (truthy(g(n, "isSub")) || truthy(g(n, "isBus")))) break; }
        if (j >= nd.size()) return tf;
        return truthy(g(nd.get(prog), "isSub")) && truthy(g(nd.get(j), "isSub")) && or(g(nd.get(j), "lineName"), "").equals(or(g(nd.get(prog), "lineName"), ""));
    }
    // s471 — engine/ride-standby.js rsSkipUnseen: 앞 정류장을 건너뛰어 j 번을 통과로 적는 것이 말이 안 되는가
    static boolean skipUnseen(Map<String, Object> st, List<Object> tr, double now, double j, double progMax, List<Object> passes, double evMs) {
        List<Object> stops = l(st.get("stops")); if (stops == null) stops = new ArrayList<Object>();
        Map<String, Object> sj = null, lastPass = null; int i, k;
        java.util.HashSet<Double> done = new java.util.HashSet<Double>();
        for (i = 0; i < stops.size(); i++) if (gn(stops.get(i), "i") == j) sj = mm(stops.get(i));
        if (sj == null || !fin(sj.get("lat")) || !fin(sj.get("lng")) || tr == null || tr.size() < 2) return false;
        for (k = 0; k < passes.size(); k++) { done.add(gn(passes.get(k), "idx")); if (gn(passes.get(k), "idx") == progMax) lastPass = mm(passes.get(k)); }
        if (lastPass == null || lastPass.get("ms") == null || !fin(lastPass.get("ms"))) return false;
        Object em = st.get("etaMs");
        for (i = 0; i < stops.size(); i++) {
            Map<String, Object> m = mm(stops.get(i)); double mi = gn(m, "i");
            if (mi <= progMax || mi >= j || done.contains(mi) || !fin(m.get("lat")) || !fin(m.get("lng"))) continue;
            if (rsHav(num(m.get("lat")), num(m.get("lng")), num(sj.get("lat")), num(sj.get("lng"))) <= 150) continue;
            double tj = (em != null && hasEta(em, (int) j)) ? etaAt(em, (int) j) : (sj.get("arrMs") != null && fin(sj.get("arrMs")) ? num(sj.get("arrMs")) : Double.NaN);
            double tl = (em != null && hasEta(em, (int) progMax)) ? etaAt(em, (int) progMax) : num(lastPass.get("ms"));
            double pl = (!Double.isNaN(tj) && !Double.isNaN(tl)) ? tj - tl : 0;
            if (fin(evMs) && pl > 0 && evMs - num(lastPass.get("ms")) < 0.4 * pl) return true;
            boolean near = false, gap = false; double prev = num(lastPass.get("ms")); int n = 0;
            for (k = 0; k < tr.size(); k++) {
                Object q = tr.get(k); if (num(at(q, 0)) < num(lastPass.get("ms"))) continue;
                n++; if (num(at(q, 0)) - prev > 25000) gap = true; prev = num(at(q, 0));
                double acc = at(q, 3) != null && fin(at(q, 3)) ? Math.min(num(at(q, 3)), 100) * 0.5 : 0;
                if (rsHav(num(at(q, 1)), num(at(q, 2)), num(m.get("lat")), num(m.get("lng"))) - acc <= 150) { near = true; break; }
            }
            if (!near && !gap && n >= 2 && now - prev <= 25000) return true;
        }
        return false;
    }
    // s473 — engine rsBusXferNode: 버스→버스 환승 정류장(내리는 곳 = 다음 버스를 타는 곳이 한 노드로 합쳐진 정류장) — 다음 노드가 버스이고 노선이 다르다
    static boolean busXferNode(List<Object> enodes, int i) {
        Object a = enodes != null && i >= 0 && i < enodes.size() ? enodes.get(i) : null, b = enodes != null && i + 1 >= 0 && i + 1 < enodes.size() ? enodes.get(i + 1) : null;
        if (!(truthy(a) && truthy(b) && truthy(g(b, "isBus")) && !truthy(g(b, "isWalk")) && !truthy(g(a, "isWalk")))) return false;
        // s474: 지하철 → 버스 환승(역에서 내려 근처 정류장에서 버스를 기다림)도 같은 성질이라 함께 본다
        if (truthy(g(a, "isBus"))) return !or(g(a, "lineName"), "").equals(or(g(b, "lineName"), ""));
        return truthy(g(a, "isSub"));
    }
    static final double BX_LEAD_MS = 30000, BX_AWAY_M = 300, BX_PAST_M = 150;
    // s474 — engine rsBxAway: '다음 차를 타고 떠났다'로 볼 거리(환승 노드 T 에서 300m, 다음 승차 정류장 j 가 더 멀면 j 를 150m 더 지난 거리)
    static double bxAway(Map<String, Object> spT, Map<String, Object> spJ) { return Math.max(BX_AWAY_M, rsHav(num(spT.get("lat")), num(spT.get("lng")), num(spJ.get("lat")), num(spJ.get("lng"))) + BX_PAST_M); }
    // s473 — engine rsBusXferHold: 버스→버스 환승 정류장 T 의 바로 다음 정류장 j 를 아직 통과로 적으면 안 되는가(다음 버스를 기다리는 중)
    static boolean busXferHold(Map<String, Object> st, List<Object> tr, double now, double T, double j) {
        Map<String, Object> eta = mm(st.get("eta"));
        if (j != T + 1 || eta == null || T < 0 || !busXferNode(l(eta.get("nodes")), (int) T)) return false;
        Map<String, Object> spT = stopOf(st, T), spJ = stopOf(st, j); List<Object> passes = l(eta.get("passes")); Map<String, Object> lp = null;
        if (spT == null || spJ == null || !fin(spT.get("arrMs")) || !fin(spJ.get("arrMs"))) return false;
        if (passes != null) for (int k = 0; k < passes.size(); k++) if (truthy(passes.get(k)) && gn(passes.get(k), "idx") == T) lp = mm(passes.get(k));
        double gap = num(spJ.get("arrMs")) - num(spT.get("arrMs"));
        if (lp == null || lp.get("ms") == null || !fin(lp.get("ms")) || !(gap > 0)) return false;
        if (now - num(lp.get("ms")) >= gap - BX_LEAD_MS) return false;
        Object q = tr != null && !tr.isEmpty() ? tr.get(tr.size() - 1) : null;
        if (q != null && fin(at(q, 1)) && fin(at(q, 2)) && rsHav(num(at(q, 1)), num(at(q, 2)), num(spT.get("lat")), num(spT.get("lng"))) >= bxAway(spT, spJ)) return false;
        return true;
    }
    // s474 — engine rsBusXferFloor: 지하철 → 버스 환승에서 다음 버스 시각이 됐지만 아직 환승 역 근처(300m 안)에 서 있는 사람의 '버스 승차 정류장 통과 시각' 하한(홀드가 풀리는 시각)
    static Double busXferFloor(Map<String, Object> st, List<Object> tr, double T, double j) {
        if (j != T + 1) return null;
        Map<String, Object> eta = mm(st.get("eta")); List<Object> nodes = eta == null ? null : l(eta.get("nodes"));
        if (nodes == null || T < 0 || !busXferNode(nodes, (int) T)) return null;
        Object a = nodes.get((int) T);
        if (!truthy(a) || truthy(g(a, "isBus")) || !truthy(g(a, "isSub"))) return null;
        Map<String, Object> spT = stopOf(st, T), spJ = stopOf(st, j); List<Object> passes = l(eta.get("passes")); Map<String, Object> lp = null;
        if (spT == null || spJ == null || !fin(spT.get("arrMs")) || !fin(spJ.get("arrMs"))) return null;
        if (passes != null) for (int k = 0; k < passes.size(); k++) if (truthy(passes.get(k)) && gn(passes.get(k), "idx") == T) lp = mm(passes.get(k));
        double gap = num(spJ.get("arrMs")) - num(spT.get("arrMs"));
        if (lp == null || lp.get("ms") == null || !fin(lp.get("ms")) || !(gap > 0)) return null;
        Object q = tr != null && !tr.isEmpty() ? tr.get(tr.size() - 1) : null;
        if (q == null || !fin(at(q, 1)) || !fin(at(q, 2)) || rsHav(num(at(q, 1)), num(at(q, 2)), num(spT.get("lat")), num(spT.get("lng"))) >= bxAway(spT, spJ)) return null;
        return Double.valueOf(num(lp.get("ms")) + gap - BX_LEAD_MS);
    }
    static boolean resync(Map<String, Object> st, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")); List<Object> tr = trailOf(st), stops = l(st.get("stops")); if (stops == null) stops = new ArrayList<Object>();
        List<Object> passes = l(eta.get("passes")); if (passes == null) passes = new ArrayList<Object>();
        int i, k;
        if (ttNow(st, eta, passes) || tr.size() < 2 || stops.isEmpty()) return false;
        double maxIdx = 0; Map<String, Object> lastPass = null;
        for (i = 0; i < passes.size(); i++) if (gn(passes.get(i), "idx") > maxIdx) { maxIdx = gn(passes.get(i), "idx"); lastPass = mm(passes.get(i)); }
        if (lastPass == null) return false;
        Object a = tr.get(tr.size() - 1), b = null;
        if (now - num(at(a, 0)) > 30000 || (at(a, 3) != null && num(at(a, 3)) > 60)) return false;
        for (i = tr.size() - 2; i >= 0; i--) {
            Object ti = tr.get(i);
            if (num(at(a, 0)) - num(at(ti, 0)) >= 5000 && num(at(a, 0)) - num(at(ti, 0)) <= 60000 && (at(ti, 3) == null || num(at(ti, 3)) <= 60)) { b = ti; break; }
        }
        if (b == null) return false;
        Map<String, Object> lastStop = null;
        for (i = 0; i < stops.size(); i++) if (gn(stops.get(i), "i") == maxIdx) lastStop = mm(stops.get(i));
        Map<String, Object> best = null; double bestD = 1e9, bestT = 1e13;
        for (k = 0; k < stops.size(); k++) {
            Map<String, Object> s = mm(stops.get(k)); if (gn(s, "i") <= maxIdx) continue;
            double da = rsHav(num(at(a, 1)), num(at(a, 2)), num(s.get("lat")), num(s.get("lng"))), db = rsHav(num(at(b, 1)), num(at(b, 2)), num(s.get("lat")), num(s.get("lng")));
            if (da > 150 || db > 150) continue;
            double gap = lastStop != null ? (num(s.get("arrMs")) - num(lastStop.get("arrMs"))) : 0;
            if (gap > 0 && lastPass.get("ms") != null && num(at(a, 0)) - num(lastPass.get("ms")) < 0.4 * gap) continue;
            if (busXferHold(st, tr, now, maxIdx, num(s.get("i")))) continue;      // s473
            if (gn(s, "i") > maxIdx + 1 && skipUnseen(st, tr, now, gn(s, "i"), maxIdx, passes, num(at(a, 0)))) continue;      // s471
            // s471: 가까운 정류장이 여럿이면(150m 안) '표시 도착 시각이 지금과 가장 가까운' 정류장을 고른다(같으면 앞 번호)
            Object emR = st.get("etaMs");
            double tm = (emR != null && hasEta(emR, (int) gn(s, "i"))) ? etaAt(emR, (int) gn(s, "i")) : (fin(s.get("arrMs")) ? num(s.get("arrMs")) : Double.NaN);
            double dtm = !Double.isNaN(tm) ? Math.abs(num(at(a, 0)) - tm) : 1e12;
            if (best == null || dtm < bestT || (dtm == bestT && gn(s, "i") < gn(best, "i"))) { bestD = da; bestT = dtm; best = s; }
        }
        if (best == null) return false;
        // s473: 고른 정류장과 150m 안에 붙은 더 앞 정류장(아직 안 지났고 지금 위치도 150m 안)이 있으면 그 가장 앞 번호를 대신 적는다
        if (gn(best, "i") > maxIdx + 1) {
            java.util.HashSet<Double> doneR = new java.util.HashSet<Double>(); Map<String, Object> firstM = null;
            for (k = 0; k < passes.size(); k++) doneR.add(gn(passes.get(k), "idx"));
            for (k = 0; k < stops.size(); k++) {
                Map<String, Object> m2 = mm(stops.get(k));
                if (gn(m2, "i") <= maxIdx || gn(m2, "i") >= gn(best, "i") || doneR.contains(gn(m2, "i")) || !fin(m2.get("lat")) || !fin(m2.get("lng"))) continue;
                if (rsHav(num(m2.get("lat")), num(m2.get("lng")), num(best.get("lat")), num(best.get("lng"))) <= 150 && rsHav(num(at(a, 1)), num(at(a, 2)), num(m2.get("lat")), num(m2.get("lng"))) <= 150 && (firstM == null || gn(m2, "i") < gn(firstM, "i"))) firstM = m2;
            }
            if (firstM != null) { best = firstM; bestD = rsHav(num(at(a, 1)), num(at(a, 2)), num(firstM.get("lat")), num(firstM.get("lng"))); }
        }
        passes.add(obj("idx", best.get("i"), "ms", at(a, 0), "src", "gps"));
        if (eta.get("passes") == null) eta.put("passes", passes);
        Map<String, Object> ny = mm(st.get("notYet")); if (ny != null) ny.remove(ik(num(best.get("i"))));
        notes.add("재동기 " + ns(num(best.get("i"))) + "번(GPS 끊김 뒤 위치로 통과 인정, " + ns(round(bestD)) + "m)");
        return true;
    }
    // s500 — engine/ride-standby.js rsSubResync 그대로: 지하철 구간에서 계획보다 앞 열차를 탔으면 위치(두 점)로 다시 맞춘다
    static final double RS_SR_NEAR_M = 200, RS_SR_ACC_M = 100, RS_SR_AHEAD_MS = 270000, RS_SR_SNAP_MS = 150000;
    static boolean subResync(Map<String, Object> st, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")); List<Object> tr = trailOf(st);
        List<Object> passes = eta == null ? null : l(eta.get("passes"));
        if (eta == null || passes == null || st.get("wait") != null || st.get("xw") != null || st.get("xPend") != null || st.get("dt") != null || tr.size() < 2 || !ttNow(st, eta, passes)) return false;
        double maxIdx = maxPass(eta); if (maxIdx < 1) return false;
        Leg L = null; for (Leg q : legsOf(eta)) if ("sub".equals(q.mode) && q.bi <= maxIdx && maxIdx < q.ai) { L = q; break; }
        if (L == null) return false;
        Object a = tr.get(tr.size() - 1), b = null; int i, k;
        if (now - num(at(a, 0)) > 30000 || (at(a, 3) != null && fin(at(a, 3)) && num(at(a, 3)) > RS_SR_ACC_M)) return false;
        for (i = tr.size() - 2; i >= 0; i--) { Object ti = tr.get(i); if (num(at(a, 0)) - num(at(ti, 0)) >= 5000 && num(at(a, 0)) - num(at(ti, 0)) <= 90000 && (at(ti, 3) == null || !fin(at(ti, 3)) || num(at(ti, 3)) <= RS_SR_ACC_M)) { b = ti; break; } }
        if (b == null) return false;
        Map<String, Object> sb = stopOf(st, L.bi), best = null; double bestD = 1e9, bestT = 0;
        if (sb == null || !fin(sb.get("arrMs"))) return false;
        Object emR = st.get("etaMs");
        for (k = (int) maxIdx + 1; k <= L.ai; k++) {
            Map<String, Object> s = stopOf(st, k); if (s == null || !fin(s.get("lat")) || !fin(s.get("lng")) || !fin(s.get("arrMs"))) continue;
            double da = rsHav(num(at(a, 1)), num(at(a, 2)), num(s.get("lat")), num(s.get("lng"))), db = rsHav(num(at(b, 1)), num(at(b, 2)), num(s.get("lat")), num(s.get("lng")));
            if (da > RS_SR_NEAR_M || db > RS_SR_NEAR_M) continue;
            double tm = (emR != null && hasEta(emR, k)) ? etaAt(emR, k) : num(s.get("arrMs"));
            if (tm - num(at(a, 0)) < RS_SR_AHEAD_MS) continue;
            if (da < bestD) { bestD = da; best = s; bestT = tm; }
        }
        if (best == null) return false;
        double bdep = (double) round(num(at(a, 0)) - (num(best.get("arrMs")) - num(sb.get("arrMs")))); int hb = -1;
        Map<String, Object> bl0 = mm(st.get("bl")), bx = bl0 == null ? null : mm(bl0.get("x"));
        if (bx != null && num(bx.get("i")) == L.bi && bx.get("early") != null && fin(bx.get("early")) && Math.abs(num(bx.get("early")) - bdep) <= RS_SR_SNAP_MS) bdep = (double) round(num(bx.get("early")));
        for (k = passes.size() - 1; k >= 0; k--) { double ix = gn(passes.get(k), "idx"); if (ix > L.bi && ix <= L.ai) passes.remove(k); else if (ix == L.bi) hb = k; }
        if (hb >= 0) { if (bdep < gn(passes.get(hb), "ms")) { Map<String, Object> npR = obj("idx", (double) L.bi, "ms", bdep, "src", "gps"); boardPin(st, npR, now, false, notes); passes.set(hb, npR); } } else { Map<String, Object> npR = obj("idx", (double) L.bi, "ms", bdep, "src", "gps"); boardPin(st, npR, now, false, notes); passes.add(npR); }
        passes.add(obj("idx", best.get("i"), "ms", at(a, 0), "src", "gps"));
        Map<String, Object> ny = mm(st.get("notYet")); if (ny != null) for (k = L.bi; k <= (int) gn(best, "i"); k++) ny.remove(ik(k));
        Map<String, Object> fd = mm(st.get("fired")); if (fd == null) { fd = obj(); st.put("fired", fd); }
        Map<String, Object> cfg = mm(st.get("cfg")); List<Object> tgs = cfg == null ? null : l(cfg.get("targets"));
        if (tgs != null) for (k = 0; k < tgs.size(); k++) if (tgs.get(k) != null && gn(tgs.get(k), "nodeIdx") < gn(best, "i")) for (int r2 = 0; r2 <= 2; r2++) fd.put(ns(gn(tgs.get(k), "nodeIdx")) + "_" + r2, 1.0);
        double tzm = eta.get("tzOffsetMin") != null && fin(eta.get("tzOffsetMin")) ? num(eta.get("tzOffsetMin")) : 540;
        java.util.Calendar c = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC")); c.setTimeInMillis((long) (bdep + tzm * 60000));
        notes.add("지하철 앞 열차 재동기 " + ns(gn(best, "i")) + "번(표시보다 " + ns(round((bestT - num(at(a, 0))) / 60000)) + "분쯤 일찍 · " + ns(round(bestD)) + "m) — 승차 " + L.bi + "번 출발을 " + String.format(java.util.Locale.US, "%02d:%02d", c.get(java.util.Calendar.HOUR_OF_DAY), c.get(java.util.Calendar.MINUTE)) + "로");
        return true;
    }
    // s266 — engine/ride-standby.js rsXferNear: 환승 하차·탑승 전후 3분은 짧은 간격
    static final double XFER_WIN_MS = 180000;
    static boolean xferNear(Map<String, Object> st, Map<String, Object> r, double now) {
        List<Leg> legs = legsOf(mm(st.get("eta")));
        List<Double> ids = new ArrayList<Double>();
        for (int k = 0; k < legs.size(); k++) { ids.add((double) legs.get(k).bi); if (k < legs.size() - 1) ids.add((double) legs.get(k).ai); }
        for (double id : ids) {
            double am = Double.NaN; int ix = (int) id;
            Object rem = r == null ? null : r.get("etaMs"), sem = st.get("etaMs");
            if (rem != null && at(rem, ix) != null) am = etaAt(rem, ix);
            else if (sem != null && at(sem, ix) != null) am = etaAt(sem, ix);
            if (Double.isNaN(am)) { Map<String, Object> s = stopOf(st, id); if (s != null && s.get("arrMs") != null) am = num(s.get("arrMs")); }
            if (!Double.isNaN(am) && fin(am) && Math.abs(now - am) <= XFER_WIN_MS) return true;
        }
        return false;
    }
    static double nextMsAt(Map<String, Object> st, Map<String, Object> r, double now) {
        List<Object> stops = l(st.get("stops")); if (stops == null) stops = new ArrayList<Object>();
        Map<String, Object> eta = mm(st.get("eta"));
        if (eta != null) { try { if (xferNear(st, r, now)) return nearStepMs; } catch (RuntimeException eX) { /* 판단 못 하면 기본 간격 */ } }
        if (eta == null || Boolean.FALSE.equals(eta.get("boarded")) || Boolean.TRUE.equals(eta.get("notDeparted"))) return stepMs;
        for (int i = 0; i < stops.size(); i++) {
            Map<String, Object> s = mm(stops.get(i)); double am;
            Object etaMs = r == null ? null : r.get("etaMs");
            am = (etaMs != null && at(etaMs, (int) num(s.get("i"))) != null) ? etaAt(etaMs, (int) num(s.get("i"))) : (s.get("arrMs") == null ? Double.NaN : num(s.get("arrMs")));
            if (Double.isNaN(am) || !fin(am)) continue;
            double dt = now - am;
            if (dt >= -nearBeforeSec * 1000 && dt <= nearAfterSec * 1000) return nearStepMs;
        }
        return stepMs;
    }

    static final double WL_GAP_MS = 20000, WL_GAP_TBL_MS = 30000, WL_NEAR_M = 300, WL_AFTER_MS = 40000, WL_TBL_MS = 150000, WL_KEEP_MS = 240000, WL_PRE_MS = 90000, WL_PLAT_M = 60;
    static boolean onPlat(Map<String, Object> w, double ms) { return w != null && w.get("pf") != null && fin(w.get("pf")) && num(w.get("pf")) <= ms + 20000; }
    static final double WL_NOFIX_MS = 15000, WL_LOST_MS = 60000, WL_TBL_NOFIX_MS = 90000;      // s337: 위치 없이 대기를 거는 시간 · 신호 끊김 판단 · 시각표 기준 출발 뒤
    /** s337 — engine/ride-standby.js rsWaitInit 그대로: 위치가 없어도 15초 뒤엔 대기를 건다 · force = [탑승]을 눌렀다 */
    static void waitInit(Map<String, Object> st, List<Object> tr, double now, List<Object> notes, boolean force) {
        Map<String, Object> eta = mm(st.get("eta")); List<Object> stops = l(st.get("stops")); if (stops == null) stops = new ArrayList<Object>();
        Map<String, Object> b = null; int i;
        for (i = 0; i < stops.size(); i++) { Map<String, Object> s = mm(stops.get(i)); if (s != null && Boolean.FALSE.equals(s.get("pass")) && fin(s.get("lat")) && fin(s.get("lng"))) { b = s; break; } }
        if (st.containsKey("waitChk")) return;
        if (tr.isEmpty() && !force) {
            if (st.get("waitT0") == null) st.put("waitT0", now);
            if (now - num(st.get("waitT0")) < WL_NOFIX_MS) return;
        }
        st.put("waitChk", 1.0);
        Map<String, Object> cfg = mm(st.get("cfg"));
        if (cfg == null || !Boolean.TRUE.equals(cfg.get("waitBoard"))) return;
        Object etaMs = st.get("etaMs");
        double am = b == null ? Double.NaN : ((etaMs != null && at(etaMs, (int) num(b.get("i"))) != null) ? etaAt(etaMs, (int) num(b.get("i"))) : (b.get("arrMs") == null ? Double.NaN : num(b.get("arrMs"))));
        if (b == null || Double.isNaN(am) || !fin(am) || (!force && now > am + waitStartLateSec * 1000) || Boolean.FALSE.equals(eta.get("boarded"))) return;
        st.put("wait", obj("i", b.get("i"), "lat", b.get("lat"), "lng", b.get("lng"), "arrMs", am, "since", now, "seen", Boolean.FALSE, "nearTs", 0));
        eta.put("boarded", Boolean.FALSE); eta.put("notDeparted", Boolean.TRUE);
        notes.add("승차 대기 시작(" + ns(num(b.get("i"))) + "번 정류장 출발 " + ns(round((am - now) / 1000)) + "초 뒤" + (tr.isEmpty() ? " · 위치 없음" : "") + ")");
    }
    static void wait(Map<String, Object> st, List<Object> tr, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta"));
        if (carOn(st)) return;                                           // s511: 차로 경유지까지 가는 동안은 처음 탈 차 대기를 걸지 않는다
        waitInit(st, tr, now, notes, false);
        Map<String, Object> w = mm(st.get("wait")); if (w == null) return;
        int k; Object q, last = null; double d;
        for (k = 0; k < tr.size(); k++) {
            q = tr.get(k); if (num(at(q, 0)) < num(w.get("since")) - 60000) continue;
            if (at(q, 3) != null && num(at(q, 3)) > 150) continue;
            d = rsHav(num(at(q, 1)), num(at(q, 2)), num(w.get("lat")), num(w.get("lng"))) - (at(q, 3) == null ? 30 : num(at(q, 3)));
            if (d <= waitNearM) { w.put("seen", Boolean.TRUE); if (num(at(q, 0)) > num(w.get("nearTs"))) w.put("nearTs", at(q, 0)); }
            if (d <= WL_PLAT_M && w.get("pf") == null) w.put("pf", at(q, 0));      // s336: 승강장(역 둘레 60m)에 처음 닿은 시각
            last = q; w.put("lf", new ArrayList<Object>(java.util.Arrays.asList((Object) at(q, 1), at(q, 2), at(q, 0))));      // s337: 마지막으로 받은 위치
        }
        boolean boarded = false; String why = "";
        if (truthy(w.get("seen")) && last != null && now - num(at(last, 0)) <= waitFreshSec * 1000) {
            double dl = rsHav(num(at(last, 1)), num(at(last, 2)), num(w.get("lat")), num(w.get("lng")));
            if (dl >= waitAwayM) {
                List<Object> win = new ArrayList<Object>();
                for (Object z : tr) if (now - num(at(z, 0)) <= waitWinSec * 1000 && (at(z, 3) == null || num(at(z, 3)) <= 150)) win.add(z);
                if (win.size() >= 3) {
                    Object f0 = win.get(0), f1 = win.get(win.size() - 1); double dt = (num(at(f1, 0)) - num(at(f0, 0))) / 1000;
                    if (dt >= waitSpanSec) {
                        double sp = rsHav(num(at(f0, 1)), num(at(f0, 2)), num(at(f1, 1)), num(at(f1, 2))) / dt;
                        if (sp >= waitMoveMps) { boarded = true; why = "역에서 " + ns(round(dl)) + "m · " + toFixed(sp, 1) + "m/s"; }
                    }
                }
            }
        }
        // s336 — engine/ride-standby.js rsWait 의 승강장 신호 끊김 승차 판정 그대로
        if (!boarded && truthy(w.get("seen")) && num(w.get("nearTs")) > 0 && !tr.isEmpty()) {
            Map<String, Object> wcB = mm(st.get("bl")), wc = wcB == null ? null : mm(wcB.get("cand")); Object wl = tr.get(tr.size() - 1);
            if (wc != null && wc.get("ms") != null && fin(wc.get("ms")) && wl != null && onPlat(w, num(wc.get("ms")))) {
                boolean wrt = truthy(wc.get("tn")); double wgap = now - num(at(wl, 0)), wd = rsHav(num(at(wl, 1)), num(at(wl, 2)), num(w.get("lat")), num(w.get("lng"))), wms = num(wc.get("ms"));
                if (wgap >= (wrt ? WL_GAP_MS : WL_GAP_TBL_MS) && wd <= WL_NEAR_M && num(w.get("nearTs")) >= wms - WL_PRE_MS / 4 && num(w.get("nearTs")) <= wms + (wrt ? WL_KEEP_MS : WL_TBL_MS) && now >= wms + WL_AFTER_MS) {
                    boarded = true; why = "승강장에서 신호가 " + ns(round(wgap / 1000)) + "초 끊겨 " + (wrt ? str(wc.get("tn")) + "번 " : "") + "열차 출발로 판단";
                }
            }
        }
        // s337 — engine/ride-standby.js rsWait 의 '신호가 끊겼거나 위치가 없을 때' 승차 추정 그대로
        double bms = Double.NaN, bev = Double.NaN;      // bev: s584 떠난 증거 시각
        if (!boarded) {
            List<Object> lf3 = l(w.get("lf")); double lost3 = now - (lf3 != null ? num(lf3.get(2)) : Math.min(num(w.get("since")), st.get("waitT0") != null ? num(st.get("waitT0")) : num(w.get("since"))));
            boolean near3 = lf3 == null || rsHav(num(lf3.get(0)), num(lf3.get(1)), num(w.get("lat")), num(w.get("lng"))) <= (w.get("pf") != null ? WL_NEAR_M : waitNearM);
            if (lost3 >= WL_LOST_MS && near3) {
                Map<String, Object> c3B = mm(st.get("bl")), c3 = c3B == null ? null : mm(c3B.get("cand"));
                double ref3 = (c3 != null && c3.get("ms") != null && fin(c3.get("ms"))) ? num(c3.get("ms")) : num(w.get("arrMs"));
                boolean rt3 = c3 != null && truthy(c3.get("tn"));
                if (fin(ref3) && now >= ref3 + (rt3 ? WL_AFTER_MS : WL_TBL_NOFIX_MS)) { boarded = true; bms = ref3; why = (lf3 != null ? "신호가 " + ns(round(lost3 / 1000)) + "초 끊겨" : "위치 없이") + " " + (rt3 ? str(c3.get("tn")) + "번 " : "") + "열차 출발 " + ns(round((now - ref3) / 1000)) + "초 뒤로 판단"; }
            }
        }
        if (!boarded && now > num(w.get("arrMs")) + waitGraceSec * 1000) { boarded = true; bev = num(w.get("arrMs")); why = "출발 시각 " + ns(round((now - num(w.get("arrMs"))) / 60000)) + "분 뒤까지 감지 못 해 시각표대로"; }
        if (!boarded) return;
        List<Object> passes = l(eta.get("passes")); if (passes == null) { passes = new ArrayList<Object>(); eta.put("passes", passes); }
        double ms = !Double.isNaN(bms) ? bms : (num(w.get("nearTs")) > 0 ? num(w.get("nearTs")) : now); int hit = -1;
        for (k = 0; k < passes.size(); k++) if (gn(passes.get(k), "idx") == num(w.get("i"))) { hit = k; break; }
        Map<String, Object> np = obj("idx", w.get("i"), "ms", ms, "src", "gps");
        {   // s584: 어느 시각표 열차를 탔나 — 역을 떠난 것을 안 지금(또는 기준 열차 시각)까지 떠난 마지막 열차
            Map<String, Object> npE = obj("idx", w.get("i"), "ms", !Double.isNaN(bms) ? bms : (!Double.isNaN(bev) ? bev : now), "src", "gps");
            if (!Double.isNaN(boardPin(st, npE, now, false, notes))) { double D = num(npE.get("dep")), nt = num(w.get("nearTs")); np.put("dep", D); ms = round(Math.max(D + TT_SEC_MS, Math.min(Math.max(ms, nt > D + 60000 ? nt : 0), now))); np.put("ms", ms); }
        }
        if (hit >= 0) passes.set(hit, np); else passes.add(np);
        mtBind(st, num(w.get("i")), ms, now, mtCandWait(st), notes);
        mtqSet(st, num(w.get("i")), ms, now);
        eta.put("boarded", Boolean.TRUE); eta.put("notDeparted", Boolean.FALSE); st.remove("wait"); blClear(st);
        notes.add("승차 확정(" + why + ")");
    }


    // ═════════════ 승차 대기 중 실시간 재보정(s196) — engine/ride-standby.js 의 rsBlTarget · rsBlAsk · rsBlApply 그대로 ═════════════
    // 폰은 묻기만 한다: 엔진이 ask 를 내면 RideService 가 POST /board-live 로 보내고, 받은 답을 다음 걸음 요청의 bl 에 실어 준다.
    static final double BL_STEP_TBL_MS = 60000, BL_BLIND_MS = 6 * 60000, BL_PLAN_BACK_MS = 90000;      // s337
    static final double BL_STEP_MS = 15000, BL_NEAR_M = 250, BL_FIX_MS = 60000, BL_WALK_MPS = 1.2, BL_DETOUR = 1.25, BL_HOLD_MIN = 2, BL_MAXWAIT = 30, BL_MAXWAIT_ARR = 90, BL_ANS_MS = 90000;

    static Map<String, Object> blTarget(Map<String, Object> st) {
        Map<String, Object> w = mm(st.get("wait")), eta = mm(st.get("eta")); if (eta == null) return null;
        List<Object> nodes = l(eta.get("nodes")); if (nodes == null) nodes = new ArrayList<Object>();
        if (w == null) {          // s266: 환승 대기(st.xw) 중인 지하철 구간도 시각표 다음 차를 묻는다
            Map<String, Object> xw = mm(st.get("xw"));
            if (xw == null || truthy(st.get("xPend"))) return null;
            int xi = (int) num(xw.get("i"));
            Object xn = xi >= 0 && xi < nodes.size() ? nodes.get(xi) : null, xx = xi + 1 >= 0 && xi + 1 < nodes.size() ? nodes.get(xi + 1) : null;
            if (truthy(xn) && truthy(g(xn, "isSub")) && !truthy(g(xn, "isBus")) && truthy(g(xn, "lineName")) && truthy(g(xn, "name")))
                return obj("kind", "sub", "line", str(g(xn, "lineName")), "from", str(g(xn, "name")), "to", truthy(xx) && truthy(g(xx, "name")) ? str(g(xx, "name")) : "");
            return null;
        }
        int wi = (int) num(w.get("i"));
        Object n = wi >= 0 && wi < nodes.size() ? nodes.get(wi) : null, nx = wi + 1 >= 0 && wi + 1 < nodes.size() ? nodes.get(wi + 1) : null;
        if (!truthy(n)) return null;
        if (truthy(g(n, "isSub")) && !truthy(g(n, "isBus")) && truthy(g(n, "lineName")) && truthy(g(n, "name")))
            return obj("kind", "sub", "line", str(g(n, "lineName")), "from", str(g(n, "name")), "to", truthy(nx) && truthy(g(nx, "name")) ? str(g(nx, "name")) : "");
        Map<String, Object> cfg = mm(st.get("cfg")), b = cfg == null ? null : mm(cfg.get("bl"));
        if (truthy(g(n, "isBus")) && !truthy(g(n, "isSub")) && b != null && "bus".equals(b.get("kind")) && b.get("i") != null && num(b.get("i")) == wi && truthy(b.get("cc")) && truthy(b.get("sid")) && truthy(g(n, "lineName")))
            return obj("kind", "bus", "cc", str(b.get("cc")), "sid", str(b.get("sid")), "no", str(g(n, "lineName")));
        return null;
    }

    static Map<String, Object> blAsk(Map<String, Object> st, List<Object> tr, double now) {
        try {
            Map<String, Object> w = mm(st.get("wait")), tg = blTarget(st); if (w == null || tg == null) return null;
            Object q = tr.isEmpty() ? null : tr.get(tr.size() - 1);
            boolean fresh = truthy(q) && now - num(at(q, 0)) <= BL_FIX_MS && fin(at(q, 1)) && fin(at(q, 2));
            boolean blind = false;      // s337 — 위치가 없거나 끊겼어도 마지막 위치가 역 300m 안(또는 한 번도 못 받음)이고 출발 6분 안이면 승강장에 있다고 보고 묻는다
            List<Object> wlf = l(w.get("lf"));
            if (!fresh) {
                Object emP = st.get("etaMs"); double pl = (emP != null && at(emP, (int) num(w.get("i"))) != null && fin(at(emP, (int) num(w.get("i"))))) ? etaAt(emP, (int) num(w.get("i"))) : num(w.get("arrMs"));
                if ((wlf != null ? rsHav(num(wlf.get(0)), num(wlf.get(1)), num(w.get("lat")), num(w.get("lng"))) <= WL_NEAR_M : q == null) && pl - now <= BL_BLIND_MS) blind = true; else return null;
            }
            Map<String, Object> bl = mm(st.get("bl")); if (bl == null) { bl = obj(); st.put("bl", bl); }
            double dist = blind ? 0 : rsHav(num(at(q, 1)), num(at(q, 2)), num(w.get("lat")), num(w.get("lng")));
            boolean seen = truthy(w.get("seen")) || blind, near = seen || dist <= BL_NEAR_M;
            boolean arrivedNow = seen && !truthy(bl.get("arr"));
            if (!arrivedNow) {
                boolean tblOnly = "sub".equals(tg.get("kind")) && subwayId(str(tg.get("line"))).length() == 0;
                if (now - (truthy(bl.get("askAt")) ? num(bl.get("askAt")) : 0) < (tblOnly ? BL_STEP_TBL_MS : BL_STEP_MS)) return null;
                Object em = st.get("etaMs"), dep = em == null ? null : at(em, (int) num(w.get("i")));
                if (seen && dep != null && fin(dep)) { double past = (now - num(dep)) / 60000; if (past >= -0.5 && past <= BL_HOLD_MIN) return null; }
            }
            bl.put("askAt", now); if (arrivedNow) bl.put("arr", 1.0);
            Map<String, Object> eta = mm(st.get("eta"));
            double tz = eta.get("tzOffsetMin") != null && fin(eta.get("tzOffsetMin")) ? num(eta.get("tzOffsetMin")) : 540;
            double fromMs = near ? ("sub".equals(tg.get("kind")) && subwayId(str(tg.get("line"))).length() == 0 && !seen && dist > 60 ? now + (dist * BL_DETOUR / BL_HURRY_MPS) * 1000 : now) : now + (dist * BL_DETOUR / BL_WALK_MPS) * 1000;
            if (blind && wlf == null) {      // s337: 위치를 한 번도 못 받았다 — 계획한 차(계획 출발 90초 전부터)를 찾는다 · 앞당기지 않는다
                Object emQ = st.get("etaMs"); double pl2 = (emQ != null && at(emQ, (int) num(w.get("i"))) != null && fin(at(emQ, (int) num(w.get("i"))))) ? etaAt(emQ, (int) num(w.get("i"))) : num(w.get("arrMs"));
                fromMs = Math.max(now, pl2 - BL_PLAN_BACK_MS); near = false; arrivedNow = false;
            }
            Map<String, Object> o = obj("kind", tg.get("kind"), "i", w.get("i"), "nowMs", now, "fromMs", round(fromMs), "allowEarlier", near || arrivedNow, "maxWait", arrivedNow ? BL_MAXWAIT_ARR : BL_MAXWAIT, "tz", tz);
            Map<String, Object> nxW = mm(st.get("nxt"));
            if (nxW != null && num(nxW.get("i")) == num(w.get("i"))) { o.put("fromMs", round(Math.max(num(o.get("fromMs")), num(nxW.get("after")) + NXT_GAP_MS))); o.put("allowEarlier", Boolean.FALSE); o.put("maxWait", BL_MAXWAIT_ARR); if (truthy(nxW.get("pk"))) o.put("allowEarlier", Boolean.TRUE); o.put("nx", 1.0); }      // s543 · s584
            o.put("tb", 1.0);      // s584
            if ("sub".equals(tg.get("kind"))) { o.put("line", tg.get("line")); o.put("from", tg.get("from")); o.put("to", tg.get("to")); }
            else { o.put("cc", tg.get("cc")); o.put("sid", tg.get("sid")); o.put("no", tg.get("no")); }
            return o;
        } catch (RuntimeException e) { return null; }
    }

    // s266 환승 대기 다음 차 — engine/ride-standby.js rsBlAskX · rsBlApplyX 그대로
    static final double BLX_PLAT_MS = 60000, BLX_PASS_MS = 75000, BLX_MAXTRY = 6, BLX_MAXAHEAD_MS = 40 * 60000, BLX_EARLY_TT_MS = 90000;

    /** s535 (engine rsXReach): 일찍 닿았을 때 이른 열차를 찾을 기준(닿은 시각 + 5분 · 지금 + 1분 중 늦은 것) — 계획 열차보다 90초 넘게 이를 때만, 아니면 NaN */
    static final double BLX_REACH_MIN_MS = 5 * 60000, BLX_ATSTN_MS = 60000;      // s543: GPS 로 승차역에 닿았으면 '닿은 시각 + 1분'
    static double xReach(Map<String, Object> st, Map<String, Object> x, double now) {
        Map<String, Object> eta = mm(st.get("eta")); if (eta == null) return Double.NaN;
        int xi = (int) num(x.get("i")), ai = xi - 1; double al = Double.NaN;
        Map<String, Object> nx0 = mm(st.get("nxt")); if (nx0 != null && num(nx0.get("i")) == xi) return Double.NaN;      // s543: [다음차 탑승]을 고른 역
        List<Leg> legs = legsOf(eta);
        for (int i = 1; i < legs.size(); i++) if (legs.get(i).bi == xi) { ai = legs.get(i - 1).ai; break; }
        List<Object> ps = l(eta.get("passes"));
        if (ps != null) for (Object p : ps) if (truthy(p) && fin(g(p, "idx")) && gn(p, "idx") >= ai && gn(p, "idx") < xi && fin(g(p, "ms")) && (Double.isNaN(al) || gn(p, "ms") > al)) al = gn(p, "ms");
        Map<String, Object> xa = mm(st.get("xwAt"));
        if (xa != null && xa.get("i") != null && (int) num(xa.get("i")) == xi && fin(xa.get("at")) && (Double.isNaN(al) || num(xa.get("at")) < al)) al = num(xa.get("at"));
        if (Double.isNaN(al) || al > now) al = now;
        Map<String, Object> xs0 = mm(st.get("xReach")); double xs = (xs0 != null && num(xs0.get("i")) == xi && fin(xs0.get("at"))) ? Math.min(num(xs0.get("at")), now) : Double.NaN;
        double r = !Double.isNaN(xs) ? Math.max(now + BLX_PLAT_MS, xs + BLX_ATSTN_MS) : Math.max(now + BLX_PLAT_MS, al + BLX_REACH_MIN_MS);
        return (x.get("arrMs") != null && fin(x.get("arrMs")) && r < num(x.get("arrMs")) - BLX_EARLY_TT_MS) ? r : Double.NaN;
    }

    /** s535 (engine rsXEarlyFrom): 먼저 지금 + 1분 다음 차, 그 차가 닿은 뒤 5분 안이라 기억해 뒀으면(bx.early) 닿은 시각 + 5분 뒤 차를 묻는다 */
    static double xEarlyFrom(Map<String, Object> st, Map<String, Object> x, double now, Map<String, Object> bx) {
        double e = xReach(st, x, now);
        return (!Double.isNaN(e) && bx != null && bx.get("early") != null && fin(bx.get("early")) && num(bx.get("early")) < e - 30000) ? e : now + BLX_PLAT_MS;
    }
    static Map<String, Object> blAskX(Map<String, Object> st, double now) {
        try {
            Map<String, Object> x = mm(st.get("xw")), tg = blTarget(st); if (x == null || mm(st.get("wait")) != null || tg == null) return null;
            Map<String, Object> bl = mm(st.get("bl")); if (bl == null) { bl = obj(); st.put("bl", bl); }
            Map<String, Object> bx = mm(bl.get("x"));
            if (bx == null || num(bx.get("i")) != num(x.get("i"))) { bx = obj("i", x.get("i"), "n", 0.0); bl.put("x", bx); }
            if (bx.get("ms") != null) { if (now < num(bx.get("ms")) + BLX_PASS_MS) return null; bx.put("ms", null); bx.put("n", 0.0); }
            if (num(bx.get("n")) >= BLX_MAXTRY || now - (truthy(bx.get("askAt")) ? num(bx.get("askAt")) : 0) < BL_STEP_MS) return null;
            bx.put("askAt", now); bx.put("n", num(bx.get("n")) + 1);
            Map<String, Object> eta = mm(st.get("eta"));
            double tz = eta.get("tzOffsetMin") != null && fin(eta.get("tzOffsetMin")) ? num(eta.get("tzOffsetMin")) : 540;
            double fm = xEarlyFrom(st, x, now, bx); Map<String, Object> nx = mm(st.get("nxt")); if (nx != null && num(nx.get("i")) != num(x.get("i"))) nx = null;
            if (nx != null) fm = Math.max(fm, num(nx.get("after")) + NXT_GAP_MS);      // s543: [다음차 탑승]
            return obj("kind", "sub", "i", x.get("i"), "nowMs", now, "fromMs", round(fm), "allowEarlier", nx == null || (nx.get("pk") != null && num(nx.get("pk")) == 1), "maxWait", BL_MAXWAIT_ARR, "tz", tz, "line", tg.get("line"), "from", tg.get("from"), "to", tg.get("to"), "tb", 1.0, "nx", nx != null ? 1.0 : 0.0);
        } catch (RuntimeException e) { return null; }
    }

    static void blApplyX(Map<String, Object> st, Map<String, Object> req, double now, List<Object> notes) {
        Map<String, Object> b = mm(req.get("bl")), x = mm(st.get("xw")), eta = mm(st.get("eta")), bl = mm(st.get("bl")), bx = bl == null ? null : mm(bl.get("x"));
        if (b == null || x == null || eta == null || bx == null || !"sub".equals(b.get("kind")) || b.get("i") == null || num(b.get("i")) != num(x.get("i")) || num(bx.get("i")) != num(x.get("i")) || mm(st.get("wait")) != null) return;
        double at0 = b.get("at") == null ? Double.NaN : num(b.get("at"));
        if (!fin(at0) || now - at0 > BL_ANS_MS || at0 > now + 5000 || (bx.get("lastAt") != null && num(bx.get("lastAt")) == at0)) return;
        bx.put("lastAt", at0);
        if (b.get("ms") == null || !fin(b.get("ms")) || blLv(b) < now - 5000 || num(b.get("ms")) > now + BLX_MAXAHEAD_MS) return;
        Map<String, Object> nxA = mm(st.get("nxt"));
        if (nxA != null && num(nxA.get("i")) == num(x.get("i")) && num(b.get("ms")) <= num(nxA.get("after")) + 5000) { bx.put("askAt", 0.0); notes.add("다음 차 탑승 — 고르기 전 열차 답은 버린다"); return; }      // s543
        // s472: 시각표(table) 답이 계획 승차 시각보다 90초 넘게 이르면 걷다가 놓치는 차 — 계획 시각 그대로(엔진 rsBlApplyX 와 같다)
        double xr = xReach(st, x, now);      // s535: 기준은 내가 승강장에 설 수 있는 시각(계획대로 내렸으면 계획 승차와 같다)
        if ("table".equals(b.get("src")) && !Double.isNaN(xr) && num(b.get("ms")) < xr - 30000) {      // s535: 닿은 뒤 5분 안의 차 — 기억만 하고 그다음 차를 다시 묻는다
            bx.put("early", (double) round(num(b.get("ms")))); bx.put("askAt", 0.0);
            notes.add("환승 다음 차(table)가 닿은 뒤 5분 안 — 그다음 열차를 묻는다");
            return;
        }
        if ("table".equals(b.get("src")) && x.get("arrMs") != null && fin(x.get("arrMs")) && Double.isNaN(xr) && num(b.get("ms")) < num(x.get("arrMs")) - BLX_EARLY_TT_MS) {
            bx.put("ms", (double) round(num(x.get("arrMs")))); bx.put("src", "plan"); bx.remove("tn"); bx.put("early", (double) round(num(b.get("ms"))));      // s500: 보류한 이른 열차
            notes.add("환승 다음 차(table)가 계획 승차보다 " + ns(round((num(x.get("arrMs")) - num(b.get("ms"))) / 1000)) + "초 일러 걷는 사이 놓치는 차 — 계획 시각 그대로");
            return;
        }
        List<Object> lv = new ArrayList<Object>(), old = l(eta.get("live"));
        if (old != null) for (Object q : old) if (truthy(q) && gn(q, "idx") != num(x.get("i"))) lv.add(q);
        Map<String, Object> lvE = obj("idx", x.get("i"), "ms", (double) round(num(b.get("ms"))), "xw", 1.0); if ("table".equals(b.get("src")) || truthy(b.get("tb"))) lvE.put("tt", 1.0);      // s456: 시각표 답(분:00)은 ride-eta 가 그 역의 예정 초 자리로 옮겨 쓴다
        lv.add(lvE);
        eta.put("live", lv); bx.put("ms", (double) round(num(b.get("ms")))); bx.put("src", truthy(b.get("src")) ? str(b.get("src")) : "");
        if ("realtime".equals(b.get("src")) && truthy(b.get("tn")) && str(b.get("tn")).length() > 0) bx.put("tn", str(b.get("tn"))); else bx.remove("tn");      // s334
        notes.add("환승 다음 차(" + (truthy(b.get("src")) ? str(b.get("src")) : "?") + ") " + ns(round((num(b.get("ms")) - now) / 1000)) + "초 뒤");
    }

    // ═════════════ s543 [다음차 탑승] · 못 탐 판정 (engine/ride-standby.js rsNextCar · rsBlAskN · rsBlApplyN · rsXStill · rsXReachSet 그대로) ═════════════
    static final double NXT_GAP_MS = 30000, NXT_MAXTRY = 6, XSTILL_FRESH_MS = 30000, XSTILL_ACC_M = 100;
    static Map<String, Object> nxtTarget(Map<String, Object> st, double i) {
        Map<String, Object> eta = mm(st.get("eta")); List<Object> ns = eta == null ? null : l(eta.get("nodes")); if (ns == null) return null;
        Object n = at(ns, (int) i), nx = at(ns, (int) i + 1);
        return (truthy(n) && truthy(g(n, "isSub")) && !truthy(g(n, "isBus")) && truthy(g(n, "lineName")) && truthy(g(n, "name"))) ? obj("line", str(g(n, "lineName")), "from", str(g(n, "name")), "to", (truthy(nx) && truthy(g(nx, "name"))) ? str(g(nx, "name")) : "") : null;
    }
    static void nextCar(Map<String, Object> st, double i, double now, List<Object> notes) {
        Map<String, Object> eta = mm(st.get("eta")); if (eta == null || !fin(i)) return;
        List<Leg> legs = legsOf(eta); Leg L = null;
        for (Leg lg : legs) if (lg.bi == i && "sub".equals(lg.mode)) { L = lg; break; }
        double pm = maxPass(eta), back = Double.NaN;
        List<Object> ps = l(eta.get("passes"));
        if (L != null && pm == L.bi && doneAt(st, L.bi) && nxtTarget(st, L.bi) != null && nearStop(st, trailOf(st), L.bi, now)) {      // 시각표대로 탄 것으로 적었는데 아직 그 역 — 되돌리고 다음 열차로
            if (ps != null) for (int k2 = ps.size() - 1; k2 >= 0; k2--) if (truthy(ps.get(k2)) && gn(ps.get(k2), "idx") == L.bi) { back = gn(ps.get(k2), "ms"); ps.remove(k2); }
            Map<String, Object> dn = mm(st.get("rsDone")); if (dn != null) dn.remove(ik(L.bi));
            st.remove("mk"); st.remove("mkFloor"); st.remove("dw"); st.remove("dly"); st.remove("xBd");
            Map<String, Object> mt = mm(st.get("mt")); if (mt != null && num(mt.get("i")) == L.bi) st.remove("mt");
            Map<String, Object> fz = mm(st.get("fz"));
            if (fz != null) for (String fk : new String[] { "m", "g" }) { Map<String, Object> fm = mm(fz.get(fk)); if (fm != null) { List<String> del = new ArrayList<String>(); for (String key : fm.keySet()) { try { if (Double.parseDouble(key) >= L.bi) del.add(key); } catch (NumberFormatException e) { } } for (String key : del) fm.remove(key); } }
            notes.add("다음 차 탑승 — " + L.bi + "번 승차(시각표대로 적은 것)를 되돌림 · 아직 그 역");
        }
        pm = maxPass(eta);
        if (L == null || pm >= L.bi || doneAt(st, L.bi) || nxtTarget(st, L.bi) == null) { notes.add("다음 차 탑승 — " + ns(i) + "번은 아직 안 탄 지하철 승차역이 아니다"); return; }
        Object em = st.get("etaMs"); double cur = !Double.isNaN(back) ? back : (hasEta(em, L.bi) ? etaAt(em, L.bi) : Double.NaN);
        if (Double.isNaN(cur)) { Map<String, Object> sp = stopOf(st, L.bi); cur = sp != null && fin(sp.get("arrMs")) ? num(sp.get("arrMs")) : Double.NaN; }
        if (Double.isNaN(cur)) return;
        st.put("nxt", obj("i", (double) L.bi, "after", (double) round(cur), "at", now, "n", 0.0));
        if (st.get("xPend") != null && gn(st.get("xPend"), "i") == L.bi) st.remove("xPend");
        Map<String, Object> bl = mm(st.get("bl")), bx = bl == null ? null : mm(bl.get("x"));
        if (bx != null && num(bx.get("i")) == L.bi) { bx.put("ms", null); bx.put("n", 0.0); bx.put("askAt", 0.0); bx.remove("early"); bx.remove("tn"); }
        Map<String, Object> w = mm(st.get("wait"));
        if (w != null && num(w.get("i")) == L.bi && bl != null) { bl.put("askAt", 0.0); bl.remove("cand"); }
        List<Object> nodes = l(eta.get("nodes")); Object nd = nodes == null ? null : at(nodes, L.bi);
        notes.add("다음 차 탑승(" + L.bi + "번 " + (nd != null ? or(g(nd, "name"), "") : "") + " · 지금 열차 다음)");
        if (!Double.isNaN(back)) xwait(st, trailOf(st), now, notes);
    }
    static boolean nearStop(Map<String, Object> st, List<Object> tr, double bi, double now) {
        if (tr == null || tr.isEmpty()) return false;
        Object q = tr.get(tr.size() - 1), a3 = at(q, 3); double acc = a3 != null && fin(a3) ? num(a3) : 0; Map<String, Object> s = stopOf(st, bi);
        if (now - num(at(q, 0)) > XSTILL_FRESH_MS || acc > XSTILL_ACC_M || s == null || !fin(s.get("lat")) || !fin(s.get("lng"))) return false;
        return rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng"))) - acc * 0.5 <= RS_XNEAR_M;
    }
    static Map<String, Object> blAskN(Map<String, Object> st, double now) {
        try {
            Map<String, Object> x = mm(st.get("nxt")), eta = mm(st.get("eta")); if (x == null || eta == null || x.get("ms") != null) return null;
            double xi = num(x.get("i"));
            Map<String, Object> w = mm(st.get("wait")), xw = mm(st.get("xw"));
            if ((w != null && num(w.get("i")) == xi) || (xw != null && num(xw.get("i")) == xi) || maxPass(eta) >= xi) return null;
            if (num(x.get("n")) >= NXT_MAXTRY || now - (truthy(x.get("askAt")) ? num(x.get("askAt")) : 0) < BL_STEP_MS) return null;
            Map<String, Object> tg = nxtTarget(st, xi); if (tg == null) return null;
            x.put("askAt", now); x.put("n", num(x.get("n")) + 1);
            double tz = eta.get("tzOffsetMin") != null && fin(eta.get("tzOffsetMin")) ? num(eta.get("tzOffsetMin")) : 540;
            return obj("kind", "sub", "i", x.get("i"), "nowMs", now, "fromMs", round(Math.max(now, num(x.get("after")) + NXT_GAP_MS)), "allowEarlier", Boolean.FALSE, "maxWait", BL_MAXWAIT_ARR, "tz", tz, "line", tg.get("line"), "from", tg.get("from"), "to", tg.get("to"), "tb", 1.0, "nx", 1.0);
        } catch (RuntimeException e) { return null; }
    }
    static boolean blApplyN(Map<String, Object> st, Map<String, Object> req, double now, List<Object> notes) {
        Map<String, Object> b = mm(req.get("bl")), x = mm(st.get("nxt")), eta = mm(st.get("eta"));
        if (b == null || x == null || eta == null || !"sub".equals(b.get("kind")) || b.get("i") == null || num(b.get("i")) != num(x.get("i"))) return false;
        Map<String, Object> w = mm(st.get("wait")), xw = mm(st.get("xw"));
        if ((w != null && num(w.get("i")) == num(x.get("i"))) || (xw != null && num(xw.get("i")) == num(x.get("i")))) return false;
        double at0 = b.get("at") == null ? Double.NaN : num(b.get("at"));
        if (!fin(at0) || now - at0 > BL_ANS_MS || at0 > now + 5000) return true;
        if (b.get("ms") == null || !fin(b.get("ms")) || num(b.get("ms")) <= num(x.get("after")) + 5000 || num(b.get("ms")) > now + BLX_MAXAHEAD_MS) return true;
        List<Object> lv = new ArrayList<Object>(), old = l(eta.get("live"));
        if (old != null) for (Object q : old) if (truthy(q) && gn(q, "idx") != num(x.get("i"))) lv.add(q);
        Map<String, Object> e = obj("idx", x.get("i"), "ms", (double) round(num(b.get("ms"))), "xw", 1.0, "nx", 1.0); if ("table".equals(b.get("src")) || truthy(b.get("tb"))) e.put("tt", 1.0);
        lv.add(e); eta.put("live", lv); x.put("ms", e.get("ms"));
        notes.add("다음 차 탑승 — " + ns(num(x.get("i"))) + "번 다음 열차(" + (truthy(b.get("src")) ? str(b.get("src")) : "?") + ") " + ns(round((num(b.get("ms")) - now) / 1000)) + "초 뒤");
        return true;
    }
    static boolean xStill(Map<String, Object> st, List<Object> tr, double now, double bi) {
        if (tr == null || tr.isEmpty() || trFrozen(tr)) return false;
        Map<String, Object> eta0 = mm(st.get("eta")); List<Object> nd0 = eta0 == null ? null : l(eta0.get("nodes"));
        if (nrtLeg(nd0 == null ? new ArrayList<Object>() : nd0, (int) bi, (int) bi + 1)) return false;      // 실시간 없는 노선은 s483 그대로
        Object q = tr.get(tr.size() - 1), a3 = at(q, 3); double acc = a3 != null && fin(a3) ? num(a3) : 0;
        List<Object> rec = new ArrayList<Object>(); for (Object p : tr) if (now - num(at(p, 0)) <= RS_XSTAY_MS) rec.add(p);
        if (rec.size() >= 3 && num(at(rec.get(rec.size() - 1), 0)) - num(at(rec.get(0), 0)) >= 20000) {      // 3m 도 안 움직이고 같은 값이면(멈춘 위치) 서 있다는 증거가 아니다
            boolean same = true; for (Object p : rec) if (rsHav(num(at(p, 1)), num(at(p, 2)), num(at(q, 1)), num(at(q, 2))) > 3) { same = false; break; }
            if (same) return false;
        }
        if (now - num(at(q, 0)) > XSTILL_FRESH_MS || acc > XSTILL_ACC_M) return false;
        Map<String, Object> s = stopOf(st, bi); if (s == null || !fin(s.get("lat")) || !fin(s.get("lng"))) return false;
        if (rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng"))) - acc * 0.5 > RS_XNEAR_M) return false;
        List<Object> trS = new ArrayList<Object>(); for (Object p : tr) if (now - num(at(p, 0)) <= RS_XSTAY_MS) trS.add(p);
        return atBoard(st, trS, bi);
    }
    static void xReachSet(Map<String, Object> st, double i, double atMs, double now, List<Object> notes) {
        double t = !Double.isNaN(atMs) ? Math.min(atMs, now) : now;
        st.put("xReach", obj("i", (double) i, "at", (double) round(t)));
        Map<String, Object> bl = mm(st.get("bl")), bx = bl == null ? null : mm(bl.get("x")), nx = mm(st.get("nxt"));
        if (bx != null && num(bx.get("i")) == i && bx.get("ms") != null && Math.max(now + BLX_PLAT_MS, t + BLX_ATSTN_MS) < num(bx.get("ms")) - BLX_EARLY_TT_MS && !(nx != null && num(nx.get("i")) == i)) { bx.put("ms", null); bx.put("n", 0.0); bx.put("askAt", 0.0); bx.remove("early"); }
        notes.add(ns(i) + "번 승차역 도착(GPS) — 닿은 뒤 1분 넘게 남은 열차부터 탈 수 있다");
    }

    static void blApply(Map<String, Object> st, Map<String, Object> req, double now, List<Object> notes) {
        Map<String, Object> b = mm(req.get("bl")), w = mm(st.get("wait")), eta = mm(st.get("eta"));
        if (blApplyN(st, req, now, notes)) return;
        if (w == null) { blApplyX(st, req, now, notes); return; }
        if (b == null || w == null || eta == null || b.get("i") == null || num(b.get("i")) != num(w.get("i")) || "subrt".equals(b.get("kind"))) return;
        double at0 = b.get("at") == null ? Double.NaN : num(b.get("at"));
        if (!fin(at0) || now - at0 > BL_ANS_MS || at0 > now + 5000) return;
        if (b.get("ms") == null || !fin(b.get("ms"))) return;
        Map<String, Object> nxB = mm(st.get("nxt")); if (nxB != null && num(nxB.get("i")) == num(w.get("i")) && num(b.get("ms")) <= num(nxB.get("after")) + 5000) return;      // s543
        double mw = b.get("maxWait") != null && fin(b.get("maxWait")) ? num(b.get("maxWait")) : BL_MAXWAIT;
        eta.put("boardNext", obj("ms", num(b.get("ms")), "src", "realboard", "allowEarlier", truthy(b.get("allowEarlier")) || "realtime".equals(b.get("src")), "maxWaitMin", mw));
        if ("table".equals(b.get("src")) || truthy(b.get("tb"))) mm(eta.get("boardNext")).put("tt", 1.0); if (truthy(b.get("tb")) && b.get("lv") != null && fin(b.get("lv"))) mm(eta.get("boardNext")).put("lv", num(b.get("lv")));      // s456: 시각표 답(분:00) 표시
        if (b.get("fromMs") != null && fin(b.get("fromMs"))) eta.put("boardArriveMs", num(b.get("fromMs")));
        Map<String, Object> bl = mm(st.get("bl")); if (bl == null) { bl = obj(); st.put("bl", bl); }
        bl.put("src", truthy(b.get("src")) ? str(b.get("src")) : ""); bl.put("ms", num(b.get("ms"))); bl.put("okAt", now);
        if ("realtime".equals(b.get("src")) && truthy(b.get("tn")) && str(b.get("tn")).length() > 0) bl.put("tn", str(b.get("tn"))); else bl.remove("tn");      // s334: 실시간이 가린 열차의 번호
        blCand(bl, b, now, w);
        notes.add("실시간 재보정(" + (truthy(b.get("src")) ? str(b.get("src")) : "?") + ") 다음 차 " + ns(round((num(b.get("ms")) - now) / 1000)) + "초 뒤");
    }

    /** s337 — engine/ride-standby.js rsPlatAssume 그대로: 위치가 없거나 끊겼어도 마지막 위치가 역 300m 안(또는 한 번도 못 받음)이면 승강장에 있다고 본다 */
    static boolean platAssume(Map<String, Object> w, double now) {
        if (w == null) return false; List<Object> lf = l(w.get("lf"));
        return lf == null ? true : (now - num(lf.get(2)) >= 20000 && rsHav(num(lf.get(0)), num(lf.get(1)), num(w.get("lat")), num(w.get("lng"))) <= WL_NEAR_M);
    }
    /** s336 — engine/ride-standby.js rsBlCand 그대로: 승차 후보 열차(st.bl.cand)를 도착 구간에 고정 */
    static void blCand(Map<String, Object> bl, Map<String, Object> b0, double now, Map<String, Object> w) {
        Map<String, Object> b = b0.get("lv") != null && fin(b0.get("lv")) ? obj("ms", num(b0.get("lv")), "src", b0.get("src"), "tn", b0.get("tn")) : b0;      // s584: 후보 열차는 실제 도착으로 본다
        Map<String, Object> c = mm(bl.get("cand")); boolean rt = "realtime".equals(b.get("src")) && b.get("tn") != null && str(b.get("tn")).length() > 0; String tn = rt ? str(b.get("tn")) : "";
        boolean zone = c != null && (onPlat(w, num(c.get("ms"))) || platAssume(w, now)) && now >= num(c.get("ms")) - WL_PRE_MS / 4 && now <= num(c.get("ms")) + WL_KEEP_MS;
        if (c != null && truthy(c.get("tn")) && tn.length() > 0 && str(c.get("tn")).equals(tn)) { c.put("ms", num(b.get("ms"))); c.put("src", "realtime"); return; }
        if (zone) return;
        if (c != null && truthy(c.get("tn")) && tn.length() == 0 && now <= num(c.get("ms")) + WL_KEEP_MS) return;
        if (rt) bl.put("cand", obj("tn", tn, "ms", num(b.get("ms")), "src", "realtime"));
        else bl.put("cand", obj("ms", num(b.get("ms")), "src", truthy(b.get("src")) ? str(b.get("src")) : "table"));
    }

    static void blClear(Map<String, Object> st) {
        Map<String, Object> eta = mm(st.get("eta"));
        if (eta != null) { eta.remove("boardNext"); eta.remove("boardArriveMs"); }
        st.remove("bl");
    }



    // ═════════════ s231 — 도착 확정 실패 · 5분 GPS 탐색 · 실시간 노선 보정 (engine/ride-standby.js rsSearch · rsRt* 그대로) ═════════════
    static final double SRCH_MS = 300000, SRCH_BACK_MS = 120000, SRCH_NEAR_M = 350, SRCH_ACC_M = 400, SRCH_SETTLE_MS = 8000, SRCH_AWAY_M = 60, SRCH_MISS = 3;
    static final double RT_STEP_MS = 15000, RT_WINDOW_MS = 180000, RT_MAXTRY = 2, RT_ANS_MS = 90000, RT_MAXAHEAD_MS = 600000;
    private static final Map<String, String> SUBWAY_ID = new java.util.HashMap<String, String>();
    static {
        String[] kv = { "1호선", "1001", "2호선", "1002", "3호선", "1003", "4호선", "1004", "5호선", "1005", "6호선", "1006", "7호선", "1007", "8호선", "1008", "9호선", "1009", "경의중앙선", "1063", "수인분당선", "1075", "공항철도", "1065", "경춘선", "1067", "신분당선", "1077", "서해선", "1093", "경강선", "1081", "신림선", "1094", "우이신설선", "1092" };
        for (int k = 0; k + 1 < kv.length; k += 2) SUBWAY_ID.put(kv[k], kv[k + 1]);
    }
    static String subwayId(String lineName) {
        String ln = lineName == null ? "" : lineName, v = SUBWAY_ID.get(ln);
        if (v != null) return v;
        v = SUBWAY_ID.get(ln.replaceAll("호선$", "") + "호선");
        return v == null ? "" : v;
    }

    // s349 (engine rsSearch): 연쇄 3회 실패 → 마지막 GPS 확정 역 뒤의 모든 지하철 역 중 신호와 가장 가까운 역을 도착(문 열림)으로 확정 · 끝나면 실패가 쌓일 때 다시 켠다(루프)
    static boolean search(Map<String, Object> st, List<Object> tr, double now, List<Object> passes, Map<String, Object> notYet, List<Object> notes) {
        Map<String, Object> sr = mm(st.get("srch")); if (sr == null) return false;
        if (now > num(sr.get("until"))) { st.remove("srch"); notes.add("GPS 탐색 5분 끝 — 영점 못 잡음(실패가 이어지면 다시 탐색)"); return false; }
        List<Object> stl = l(st.get("stops")); Map<String, Object> eta0 = mm(st.get("eta")); List<Object> nd = eta0 == null ? null : l(eta0.get("nodes"));
        double gMax = -1; int j, k;
        for (j = 0; j < passes.size(); j++) { Map<String, Object> pm = mm(passes.get(j)); if (pm != null && "gps".equals(pm.get("src")) && num(pm.get("idx")) > gMax) gMax = num(pm.get("idx")); }
        double best = Double.NaN; int bi = -1; Map<String, Object> bs = null;
        for (int i = 0; i < tr.size(); i++) {
            Object q = tr.get(i); if (num(at(q, 0)) < num(sr.get("from"))) continue;
            Object acc = at(q, 3);
            if (acc != null && fin(acc) && num(acc) > SRCH_ACC_M) continue;
            if (stl == null) continue;
            for (k = 0; k < stl.size(); k++) {
                Map<String, Object> s = mm(stl.get(k)); if (s == null || num(s.get("i")) <= gMax || !fin(s.get("lat")) || !fin(s.get("lng"))) continue;
                Map<String, Object> n0 = nd != null && num(s.get("i")) >= 0 && num(s.get("i")) < nd.size() ? mm(nd.get((int) num(s.get("i")))) : null;
                if (n0 == null || !truthy(n0.get("isSub")) || truthy(n0.get("isBus")) || truthy(n0.get("isWalk"))) continue;
                double dd = rsHav(num(at(q, 1)), num(at(q, 2)), num(s.get("lat")), num(s.get("lng"))) - (acc != null && fin(acc) ? Math.min(num(acc) * 0.5, 100) : 0);
                if (dd <= SRCH_NEAR_M && (bi < 0 || dd < best)) { best = dd; bi = i; bs = s; }
            }
        }
        if (bi < 0) return false;
        boolean conf = now - num(at(tr.get(bi), 0)) >= SRCH_SETTLE_MS;
        for (j = bi + 1; !conf && j < tr.size(); j++) if (rsHav(num(at(tr.get(j), 1)), num(at(tr.get(j), 2)), num(bs.get("lat")), num(bs.get("lng"))) >= best + SRCH_AWAY_M) conf = true;
        if (!conf) return false;
        double bsi = num(bs.get("i"));
        int hit = -1; for (j = 0; j < passes.size(); j++) if (gn(passes.get(j), "idx") == bsi) { hit = j; break; }
        Map<String, Object> np = obj("idx", bs.get("i"), "ms", at(tr.get(bi), 0), "src", "gps");
        if (hit >= 0) passes.set(hit, np); else passes.add(np);
        notYet.remove(ik(bsi)); st.remove("srch");
        notes.add("GPS 탐색: " + ns(bsi) + "번 영점 강제(" + ns(round(best)) + "m · 신호와 가장 가까운 역)");
        return true;
    }

    // ═════════════ s334 — 로컬 시각표 우선 보정: 평상시 API 0회, 로컬 타임라인과 GPS 가 어긋날 때만 1회(쿨타임) — engine/ride-standby.js rsRtGate · rsTlErr · rsRtWatch 그대로 ═════════════
    static final double RT_COOL_MS = 60000, RT_DEV_MS = 150000, RT_REC_DEV_MS = 60000, RT_LOSS_MS = 180000, RT_TRIP_MAX = 24, RT_CHK_MS = 10000, RT_CORR_M = 400, RT_GOOD_ACC_M = 100, RT_FRESH_MS = 15000, RT_RECWIN_MS = 60000;
    // s336 — 거리 트리거 + 적응형 버스트(engine/ride-standby.js RS_RT_DEV_M · RS_BU_* 그대로)
    static final double RT_DEV_M = 500, RT_DEV_M_MIN_MS = 75000, BU_N = 2, BU_COOL_MS = 20000, BU_WIN_MS = 120000, BU_DEV_MS = 60000, BU_DEV_M = 300, BU_DEV_M_MIN_MS = 30000, BU_SAME_MS = 15000;
    static boolean rtBurst(Map<String, Object> c, double now) { Map<String, Object> bu = c == null ? null : mm(c.get("bu")); return bu != null && num(bu.get("n")) > 0 && now <= num(bu.get("until")); }
    static boolean rtGate(Map<String, Object> st, double now) {
        Map<String, Object> c = mm(st.get("rtc")); if (c == null) return true;
        if (c.get("n") != null && num(c.get("n")) >= RT_TRIP_MAX) return false;
        return c.get("at") == null || now - num(c.get("at")) >= (rtBurst(c, now) ? BU_COOL_MS : RT_COOL_MS);
    }
    private static double tlAt(Map<String, Object> st, Object etaMs, double j) {
        Object v = at(etaMs, (int) j); if (v != null && fin(v)) return num(v);
        Map<String, Object> mt = mm(st.get("mt")); List<Object> tl = mt == null ? null : l(mt.get("tl"));
        if (tl != null) for (Object e : tl) { if (num(at(e, 0)) == j) return num(at(e, 1)); }
        return Double.NaN;
    }
    /** 위치 q=[ts,lat,lng,acc] 를 이웃한 두 역 구간에 얹어, 그 자리를 지나는 시각과 q 의 시각 차(ms, 양수=늦음) → { err, i, d } | null */
    static double[] tlErr(Map<String, Object> st, Object q, Object etaMs) {
        List<Object> stops = l(st.get("stops")); if (stops == null) return null;
        double qt = num(at(q, 0)), qlat = num(at(q, 1)), qlng = num(at(q, 2)), bd = 1e18, cl = Math.cos(qlat * Math.PI / 180), bT = 0; Object bA = null, bB = null;
        for (int k = 0; k + 1 < stops.size(); k++) {
            Object a = stops.get(k), b = stops.get(k + 1);
            if (!truthy(a) || !truthy(b) || num(g(b, "i")) != num(g(a, "i")) + 1 || !fin(g(a, "lat")) || !fin(g(a, "lng")) || !fin(g(b, "lat")) || !fin(g(b, "lng"))) continue;
            double ax = (num(g(a, "lng")) - qlng) * cl * 111320, ay = (num(g(a, "lat")) - qlat) * 111320, bx = (num(g(b, "lng")) - qlng) * cl * 111320, by = (num(g(b, "lat")) - qlat) * 111320;
            double dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; if (l2 < 1) continue;
            double tt = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)), px = ax + tt * dx, py = ay + tt * dy, d = Math.sqrt(px * px + py * py);
            if (d < bd) { bd = d; bT = tt; bA = a; bB = b; }
        }
        if (bA == null || bd > RT_CORR_M) return null;
        double ta = tlAt(st, etaMs, num(g(bA, "i"))), tb = tlAt(st, etaMs, num(g(bB, "i")));
        if (Double.isNaN(ta) || Double.isNaN(tb) || !(tb > ta)) return null;
        double fe = Math.max(0, Math.min(1, (qt - ta) / (tb - ta)));      // s336
        return new double[] { qt - (ta + bT * (tb - ta)), num(g(bA, "i")), bd, (fe - bT) * rsHav(num(g(bA, "lat")), num(g(bA, "lng")), num(g(bB, "lat")), num(g(bB, "lng"))) };
    }
    static boolean rtWatch(Map<String, Object> st, List<Object> tr, double now, Object etaMs, List<Object> notes) {
        try {
            Map<String, Object> eta = mm(st.get("eta"));
            if (eta == null || Boolean.FALSE.equals(eta.get("boarded")) || Boolean.TRUE.equals(eta.get("notDeparted")) || st.get("wait") != null || st.get("xw") != null || st.get("xPend") != null || tr.isEmpty()) return false;
            Map<String, Object> c = mm(st.get("rtc")); if (c == null) { c = obj("n", 0.0); st.put("rtc", c); }
            { Map<String, Object> bu0 = mm(c.get("bu")); if (bu0 != null && (num(bu0.get("n")) <= 0 || now > num(bu0.get("until")))) c.remove("bu"); }      // s336
            Object q = null;
            for (int k = tr.size() - 1; k >= 0; k--) {
                Object z = tr.get(k);
                if (truthy(z) && fin(at(z, 0)) && fin(at(z, 1)) && fin(at(z, 2)) && (at(z, 3) == null || num(at(z, 3)) <= RT_GOOD_ACC_M)) { q = z; break; }
            }
            if (q == null) return false;
            double qt = num(at(q, 0));
            if (c.get("g") == null || qt > num(c.get("g"))) { if (c.get("g") != null && qt - num(c.get("g")) >= RT_LOSS_MS) c.put("rec", qt); c.put("g", qt); }
            if (now - qt > RT_FRESH_MS) return false;
            Map<String, Object> rt = mm(st.get("rt"));
            if ((rt != null && !truthy(rt.get("done"))) || !rtGate(st, now) || (c.get("chk") != null && now - num(c.get("chk")) < RT_CHK_MS)) return false;
            c.put("chk", now);
            double[] e = tlErr(st, q, etaMs); if (e == null) return false;
            boolean burst = rtBurst(c, now);
            if (!burst && c.get("fx") != null && e[1] + 1 == num(c.get("fx"))) return false;
            boolean recov = c.get("rec") != null && now - num(c.get("rec")) <= RT_RECWIN_MS; double ae = Math.abs(e[0]);
            boolean bySec = ae >= (burst ? BU_DEV_MS : (recov ? RT_REC_DEV_MS : RT_DEV_MS));
            boolean byDist = Math.abs(e[3]) >= (burst ? BU_DEV_M : RT_DEV_M) && ae >= (burst ? BU_DEV_M_MIN_MS : RT_DEV_M_MIN_MS);
            if (!bySec && !byDist) return false;
            if (!rtArm(st, e[1], now, notes)) return false;
            c.put("why", bySec ? (recov ? "recover" : "dev") : "dist");
            if (burst) { Map<String, Object> bu = mm(c.get("bu")); bu.put("n", num(bu.get("n")) - 1); if (num(bu.get("n")) <= 0) c.remove("bu"); } else c.put("bu", obj("n", BU_N, "until", now + BU_WIN_MS));
            notes.add("로컬 시각표와 GPS 위치가 " + ns(round(e[0] / 1000)) + "초 어긋남" + (recov ? "(신호 복구 직후)" : "") + " — 실시간 도착정보로 내 열차 맞추기(" + ns(e[1]) + "번 역 다음)" + (Math.abs(e[3]) >= 100 ? " · 거리 " + ns(round(Math.abs(e[3]))) + "m" : "") + (burst ? " · 집중 확인" : ""));
            return true;
        } catch (RuntimeException e0) { return false; }
    }
    static boolean rtArm(Map<String, Object> st, double i, double now, List<Object> notes) {
        try {
            Map<String, Object> eta = mm(st.get("eta")); List<Object> nodes = eta == null ? null : l(eta.get("nodes")); if (nodes == null) return false;
            Object n = at(nodes, (int) i), n1 = at(nodes, (int) i + 1);
            if (!truthy(n) || !truthy(n1) || !truthy(g(n, "isSub")) || truthy(g(n, "isBus")) || !truthy(g(n1, "isSub")) || truthy(g(n1, "isBus")) || !truthy(g(n1, "name")) || !truthy(g(n, "name")) || !truthy(g(n1, "lineName"))
                || !str(g(n, "lineName")).equals(str(g(n1, "lineName")))) return false;
            if (subwayId(str(g(n1, "lineName"))).length() == 0) return false;
            st.put("rt", obj("i0", i, "i1", i + 1, "line", str(g(n1, "lineName")), "stn", str(g(n1, "name")), "prev", str(g(n, "name")), "at", now, "n", 0.0));
            notes.add("실시간 보정 준비(" + str(g(n1, "name")) + ")");
            return true;
        } catch (RuntimeException e) { return false; }
    }

    static Map<String, Object> rtAsk(Map<String, Object> st, double now) {
        Map<String, Object> rt = mm(st.get("rt")); if (rt == null || truthy(rt.get("done"))) return null;
        Map<String, Object> eta = mm(st.get("eta")); List<Object> passes = eta == null ? null : l(eta.get("passes"));
        double i1 = num(rt.get("i1"));
        if (passes != null) for (Object p : passes) if (truthy(p) && gn(p, "idx") >= i1) { rt.put("done", 4.0); return null; }
        if (now - num(rt.get("at")) > RT_WINDOW_MS) { rt.put("done", 3.0); return null; }
        if (num(rt.get("n")) >= RT_MAXTRY) return null;
        if (truthy(rt.get("askAt")) && now - num(rt.get("askAt")) < RT_STEP_MS) return null;
        rt.put("askAt", now); rt.put("n", num(rt.get("n")) + 1);
        { Map<String, Object> rc = mm(st.get("rtc")); if (rc == null) { rc = obj("n", 0.0); st.put("rtc", rc); } rc.put("at", now); rc.put("n", (rc.get("n") == null ? 0.0 : num(rc.get("n"))) + 1); }      // s334: 실시간 API 를 부른 시각·횟수(쿨타임·여정 한도)
        Map<String, Object> ask = obj("kind", "subrt", "i", i1, "nowMs", now, "fromMs", now, "line", rt.get("line"), "from", rt.get("stn"), "prev", rt.get("prev"));
        Map<String, Object> mtA = mtFor(st, num(rt.get("i0")), str(rt.get("line"))); if (mtA != null) ask.put("tn", mtA.get("tn"));      // s334: 내 열차 번호 — 서버는 이 열차만 찾는다
        return ask;
    }

    static void rtApply(Map<String, Object> st, Map<String, Object> req, double now, List<Object> notes) {
        Map<String, Object> b = mm(req.get("bl")), rt = mm(st.get("rt")), eta = mm(st.get("eta"));
        if (b == null || !"subrt".equals(b.get("kind")) || rt == null || eta == null || truthy(rt.get("done")) || num(b.get("i")) != num(rt.get("i1"))) return;
        double at0 = b.get("at") == null ? Double.NaN : num(b.get("at"));
        if (rt.get("lastAt") != null && at0 == num(rt.get("lastAt"))) return;
        if (!fin(at0) || now - at0 > RT_ANS_MS || at0 > now + 5000) return;
        rt.put("lastAt", at0);
        Map<String, Object> mtN = mtFor(st, num(rt.get("i0")), str(rt.get("line")));
        if (b.get("ms") == null || !fin(b.get("ms")) || num(b.get("ms")) < now - 10000 || num(b.get("ms")) > now + RT_MAXAHEAD_MS) { notes.add("실시간 보정: 내 열차" + (mtN != null ? "(" + str(mtN.get("tn")) + "번)" : "") + "를 못 찾음(" + ns(num(rt.get("n"))) + "회)"); return; }
        String xcw = rtCross(st, rt, num(b.get("ms")), now); if (xcw != null) { notes.add("실시간 보정 거절(" + xcw + ")"); return; }      // s337
        if (mtN == null && truthy(b.get("tn")) && str(b.get("tn")).length() > 0) { st.put("mt", obj("tn", str(b.get("tn")), "line", str(rt.get("line")), "i", num(rt.get("i0")), "at", now, "src", "late")); notes.add("내 열차 기억(늦게): " + str(b.get("tn")) + "번(" + str(rt.get("line")) + ")"); }      // s334
        List<Object> lv = new ArrayList<Object>(); List<Object> old = l(eta.get("live"));
        if (old != null) for (Object x : old) if (truthy(x) && gn(x, "idx") != num(rt.get("i1"))) lv.add(x);
        double ms = round(num(b.get("ms")));
        lv.add(obj("idx", rt.get("i1"), "ms", ms, "fix", Boolean.TRUE)); eta.put("live", lv); rt.put("done", 1.0); rt.put("ms", ms);
        { Map<String, Object> rc = mm(st.get("rtc")); if (rc == null) { rc = obj("n", 0.0); st.put("rtc", rc); } rc.put("fx", rt.get("i1"));      // s334: 이 구간(→ i1)은 실시간으로 맞췄다
          Map<String, Object> bu = mm(rc.get("bu"));
          if (bu != null) {      // s336: 버스트 중 연이은 두 답이 같으면 수렴 — 평소 백오프로
              if (bu.get("last") != null && Math.abs(ms - num(bu.get("last"))) <= BU_SAME_MS) { rc.remove("bu"); notes.add("집중 확인 끝(답이 같다)"); } else bu.put("last", ms);
          }
        }
        notes.add("실시간 보정: " + str(rt.get("stn")) + " 도착 " + ns(round((num(b.get("ms")) - now) / 1000)) + "초 뒤로 맞춤");
    }

    static Map<String, Object> posOut(Map<String, Object> rp) {
        List<Object> sg = new ArrayList<Object>(); List<Object> src = l(rp.get("segs"));
        if (src != null) for (int k = 0; k < src.size() && k < 14; k++) sg.add(src.get(k));
        Map<String, Object> o = obj("from", rp.get("from"), "to", rp.get("to"), "ratio", rp.get("ratio"), "moving", truthy(rp.get("moving")), "t0", rp.get("t0"), "t1", rp.get("t1"));
        if (rp.get("hold") != null) o.put("hold", rp.get("hold"));
        o.put("segs", sg);
        return o;
    }

    // ═════════════ 새 위치 판단기 보정(실험, cfg.pfLive) ═════════════
    static boolean cfg0pf(Map<String, Object> st) { Map<String, Object> c = mm(st.get("cfg")); return c != null && Boolean.TRUE.equals(c.get("pfLive")); }
    static boolean fuse(Map<String, Object> st, List<Object> fx, double now, List<Object> notes) {
        List<Object> stops = l(st.get("stops")); if (stops == null) stops = new ArrayList<Object>();
        Map<String, Object> eta = mm(st.get("eta")); if (eta == null) eta = obj();
        List<Object> passes = l(eta.get("passes")); if (passes == null) { passes = new ArrayList<Object>(); eta.put("passes", passes); }
        List<Object> enodes = l(eta.get("nodes")); if (enodes == null) enodes = new ArrayList<Object>();
        int q, k;
        if (stops.size() < 2 || st.get("wait") != null || Boolean.FALSE.equals(eta.get("boarded"))) return false;
        double maxIdx = 0; int maxK = 0;
        for (k = 0; k < passes.size(); k++) if (truthy(passes.get(k)) && gn(passes.get(k), "idx") > maxIdx) maxIdx = gn(passes.get(k), "idx");
        for (q = 0; q < stops.size(); q++) if (gn(stops.get(q), "i") <= maxIdx) maxK = q;
        List<Object> stations = new ArrayList<Object>(); Object etaMs = st.get("etaMs");
        for (int j = 0; j < stops.size(); j++) {
            Object s = stops.get(j);
            Object prev = j > 0 ? at(enodes, (int) gn(stops.get(j - 1), "i")) : null, cur = at(enodes, (int) gn(s, "i"));
            Object mso = (etaMs != null && at(etaMs, (int) gn(s, "i")) != null) ? at(etaMs, (int) gn(s, "i")) : g(s, "arrMs");
            stations.add(obj("lat", g(s, "lat"), "lng", g(s, "lng"), "schedMs", (mso != null && fin(mso)) ? mso : null,
                "xferFromPrev", truthy(prev) && truthy(cur) && !or(g(prev, "lineName"), "").equals(or(g(cur, "lineName"), ""))));
        }
        List<Object> ev = new ArrayList<Object>();
        for (Object f : fx) if (truthy(f) && fin(at(f, 0)) && fin(at(f, 1)) && fin(at(f, 2)))
            ev.add(obj("t", "gps", "at", at(f, 0), "fix", obj("lat", at(f, 1), "lng", at(f, 2), "ts", at(f, 0), "acc", at(f, 3) == null ? 30 : at(f, 3))));
        Map<String, Object> out;
        try { out = RidePosFusionJ.posFuseRun(obj("nowMs", now, "stations", stations, "state", st.get("pf"), "seed", obj("idx", maxK, "conf", 0.8), "ev", ev)); }
        catch (RuntimeException e) { notes.add("위치 판단기 실패: " + e.getMessage()); return false; }
        if (out == null || !truthy(out.get("ok")) || out.get("state") == null) return false;
        st.put("pf", out.get("state"));
        Map<String, Object> b = mm(out.get("best"));
        if (b == null || !(num(b.get("conf")) >= 0.9)) return false;
        int bi = (int) num(b.get("idx")); Map<String, Object> s = bi >= 0 && bi < stops.size() ? mm(stops.get(bi)) : null;
        if (s == null || gn(s, "i") <= maxIdx || bi > maxK + 3) return false;
        for (k = 0; k < passes.size(); k++) if (gn(passes.get(k), "idx") == gn(s, "i")) return false;
        passes.add(obj("idx", s.get("i"), "ms", now, "src", "gps"));
        Map<String, Object> ny = mm(st.get("notYet")); if (ny != null) ny.remove(ik(gn(s, "i")));
        notes.add("위치 판단기 " + ns(gn(s, "i")) + "번 역 도착 반영(확신 " + ns(round(num(b.get("conf")) * 100)) + "%)");
        return true;
    }

    // ═════════════ 5초 판정 본체 ═════════════
    static Map<String, Object> rideStandby(Map<String, Object> req0) {
        Map<String, Object> req = req0 == null ? obj() : req0;
        Map<String, Object> st0 = mm(req.get("state"));
        double now = num(req.get("nowMs"));
        List<Object> notes = new ArrayList<Object>(); int i;
        if (st0 == null || mm(st0.get("eta")) == null || !fin(now)) return obj("v", 1, "error", "state/nowMs 가 없다", "done", Boolean.TRUE);
        Map<String, Object> st = copyM(st0);
        st.put("steps", (double) (toInt(num(st.get("steps"))) + 1));
        // 1) 궤적 갱신
        List<Object> tr = l(st.get("trail")); if (tr == null) { tr = new ArrayList<Object>(); st.put("trail", tr); }
        List<Object> fx = l(req.get("fixes")); if (fx == null) fx = new ArrayList<Object>();
        for (i = 0; i < fx.size(); i++) {
            Object f = fx.get(i);
            if (truthy(f) && fin(at(f, 0)) && fin(at(f, 1)) && fin(at(f, 2)) && (tr.isEmpty() || num(at(f, 0)) > num(at(tr.get(tr.size() - 1), 0))))
                tr.add(list(at(f, 0), at(f, 1), at(f, 2), at(f, 3) == null ? null : at(f, 3)));
        }
        for (i = 0; i < fx.size(); i++) { Object f = fx.get(i); if (truthy(f) && fin(at(f, 0)) && (!truthy(st.get("lastFixMs")) || num(at(f, 0)) > num(st.get("lastFixMs")))) st.put("lastFixMs", at(f, 0)); }
        if (!truthy(st.get("firstAt"))) st.put("firstAt", now);
        while (!tr.isEmpty() && now - num(at(tr.get(0), 0)) > trailMaxAgeSec * 1000) tr.remove(0);
        if (tr.size() > trailMax) { int cut = tr.size() - (int) trailMax; for (int c = 0; c < cut; c++) tr.remove(0); }
        blApply(st, req, now, notes);
        rtApply(st, req, now, notes);
        wait(st, tr, now, notes);
        legJump(st, tr, now, notes);      // s535
        skipAhead(st, tr, now, notes);
        xwait(st, tr, now, notes);
        Map<String, Object> nxG = mm(st.get("nxt"));
        if (nxG != null && maxPass(mm(st.get("eta"))) >= num(nxG.get("i"))) {      // s543: 그 역에서 탔으면 [다음차 탑승]은 끝
            double nxI = num(nxG.get("i")); st.remove("nxt"); List<Object> lvG = l(mm(st.get("eta")).get("live"));
            if (lvG != null) { List<Object> keepG = new ArrayList<Object>(); for (Object q : lvG) if (!(truthy(q) && truthy(g(q, "nx")) && gn(q, "idx") == nxI)) keepG.add(q); mm(st.get("eta")).put("live", keepG); }
            List<Object> nq = l(st.get("nxq")); if (nq != null && !nq.isEmpty()) { nq = new ArrayList<Object>(nq); st.put("nxt", nq.remove(0)); if (nq.isEmpty()) st.remove("nxq"); else st.put("nxq", nq); }      // s584
        }
        Map<String, Object> askBl = blAsk(st, tr, now);
        if (askBl == null) askBl = blAskX(st, now);
        if (askBl == null) askBl = blAskN(st, now);
        acts(st, req, now, notes);
        Map<String, Object> nxA2 = mm(st.get("nxt"));
        if (askBl == null && nxA2 != null && num(nxA2.get("at")) == now) { askBl = blAsk(st, tr, now); if (askBl == null) askBl = blAskX(st, now); if (askBl == null) askBl = blAskN(st, now); }      // s543
        // 1.7) s229 역까지 이동
        DtInfo dtInfo = null;
        if (st.get("dt") != null) { dtInfo = dtTick(st, tr, now, req, notes); if (st.get("dt") == null && st.get("dtDone") != null && num(mm(st.get("dtDone")).get("at")) == now) xwait(st, tr, now, notes); }
        boolean dtHold = st.get("dt") != null || (st.get("carDone") != null && st.get("wait") == null && now - num(mm(st.get("carDone")).get("at")) < 15000) || (st.get("dtDone") != null && st.get("xw") != null && num(mm(st.get("xw")).get("i")) == num(mm(st.get("dtDone")).get("i")))
            || (st.get("xw") != null && "sub".equals(mm(st.get("xw")).get("mode")) && st.get("xAl") != null && num(st.get("xAl")) == num(mm(st.get("xw")).get("i")) && !(st.get("xFree") != null && num(st.get("xFree")) == num(mm(st.get("xw")).get("i"))));      // s266: 환승역 승강장에서 열차를 기다리는 동안은 위치가 통과(탑승)로 잡히지 않게
        // s471: 환승 대기 중 시각표 다음 차를 못 구하면(xFree) 승차 노드는 영점만으로 통과로 적지 않는다(엔진 xfNode 와 같다)
        Map<String, Object> xwM = mm(st.get("xw"));
        double xfNode = (!dtHold && xwM != null && "sub".equals(xwM.get("mode")) && !truthy(st.get("xPend")) && st.get("xAl") != null && num(st.get("xAl")) == num(xwM.get("i")) && st.get("xFree") != null && num(st.get("xFree")) == num(xwM.get("i")) && !doneAt(st, num(xwM.get("i")))) ? num(xwM.get("i")) : -1;
        // 2) 영점
        Map<String, Object> eta = mm(st.get("eta"));
        List<Object> passes = l(eta.get("passes")); if (passes == null) { passes = new ArrayList<Object>(); eta.put("passes", passes); }
        Map<String, Object> notYet = mm(st.get("notYet")); if (notYet == null) { notYet = obj(); st.put("notYet", notYet); }
        Map<String, Object> zero = null, tk = null; boolean newPass = false;
        List<Object> enodes = l(eta.get("nodes")); if (enodes == null) enodes = new ArrayList<Object>();
        int progMax = -1; boolean progBus = false;
        for (i = 0; i < passes.size(); i++) if (truthy(passes.get(i)) && gn(passes.get(i), "idx") > progMax) progMax = (int) gn(passes.get(i), "idx");
        if (progMax >= 0 && progMax < enodes.size() && truthy(enodes.get(progMax)) && truthy(g(enodes.get(progMax), "isBus")) && !truthy(g(enodes.get(progMax), "isWalk"))) progBus = true;
        List<Object> stSt = l(st.get("stops"));
        if (stSt != null && !stSt.isEmpty() && !tr.isEmpty() && !dtHold) {
            List<Object> stops = new ArrayList<Object>();
            for (Object so : stSt) {
                Map<String, Object> o = copyM(so); if (o != null && st.get("etaMs") != null && at(st.get("etaMs"), (int) gn(so, "i")) != null) o.put("arrMs", at(st.get("etaMs"), (int) gn(so, "i")));
                if (o != null) { Object nyv = notYet.get(ik(gn(so, "i"))); if (nyv != null && now - num(nyv) <= notYetKeepSec * 1000) o.put("ny", Boolean.TRUE); }      // s456: '아직 안 닿음'이 살아 있는 정류장 표시
                stops.add(o);
            }
            tk = RideTrackJ.rideTrack(obj("nowMs", now, "trail", tr, "plan", obj("pts", new ArrayList<Object>(), "boarded", !Boolean.FALSE.equals(eta.get("boarded")) && !Boolean.TRUE.equals(eta.get("notDeparted")),
                "notDeparted", Boolean.FALSE, "stops", stops, "subConfirmed", !progBus, "progIsBus", progBus, "suppress", list("standby")), "want", obj("zero", Boolean.TRUE, "bus", progBus)));
            zero = tk != null ? mm(tk.get("zero")) : null;
            if (zero != null && l(zero.get("stops")) != null) {
                for (Object zo : l(zero.get("stops"))) {
                    Map<String, Object> z = mm(zo);
                    if (z.get("passMs") != null && fin(z.get("passMs")) && truthy(z.get("apply"))) {
                        // s471: 마지막 통과 뒤 위치 기록이 촘촘한데 아직 안 지난 '150m 넘게 떨어진' 정류장 근처를 한 번도 안 지났다면 그 정류장을 건너뛰어 통과로 적지 않는다
                        if (num(z.get("i")) > progMax + 1 && skipUnseen(st, tr, now, num(z.get("i")), progMax, passes, num(z.get("passMs")))) continue;
                        if (busXferHold(st, tr, now, progMax, num(z.get("i")))) continue;      // s473: 버스→버스 환승 정류장 바로 다음 정류장은 다음 버스가 올 때까지 영점으로 적지 않는다
                        if (num(z.get("i")) == xfNode) { if (st.get("xfNote") == null || num(st.get("xfNote")) != num(z.get("i"))) { st.put("xfNote", z.get("i")); notes.add("환승 승차역 " + ns(num(z.get("i"))) + "번 — 시각표 없이 역에 서 있는 것만으로 탔다고 보지 않음(이동 증거 · 계획 출발 4분 뒤까지 기다림)"); } continue; }
                        int hit = -1; for (int k = 0; k < passes.size(); k++) if (gn(passes.get(k), "idx") == num(z.get("i"))) { hit = k; break; }
                        if (hit >= 0 && doneAt(st, num(z.get("i")))) continue;      // s266: 시각표·버튼으로 탔다고 확정한 환승 승차역은 위치로 다시 쓰지 않는다
                        if (hit >= 0 && "gps".equals(g(passes.get(hit), "src")) && num(z.get("i")) < progMax) continue;      // s456: 뒤에 통과 증거가 있는(이미 지난) 정류장·역의 GPS 통과 시각은 다시 쓰지 않는다
                        // s473: 버스→버스 환승 정류장은 영점이 한 번 적은 통과 시각을 그 정류장 근처에 머무는 동안 더 늦은 시각으로 다시 쓰지 않는다(st.zp)
                        boolean zpX = busXferNode(enodes, (int) num(z.get("i")));
                        { Map<String, Object> zpM = mm(st.get("zp"));
                          if (hit >= 0 && zpX && "gps".equals(g(passes.get(hit), "src")) && g(passes.get(hit), "ms") != null && fin(g(passes.get(hit), "ms")) && num(z.get("passMs")) > num(g(passes.get(hit), "ms")) && zpM != null && zpM.get(ik(num(z.get("i")))) != null && num(zpM.get(ik(num(z.get("i"))))) == num(g(passes.get(hit), "ms"))) continue; }
                        Map<String, Object> np = obj("idx", z.get("i"), "ms", z.get("passMs"), "src", "gps");
                        { Double bxF = busXferFloor(st, tr, num(z.get("i")) - 1, num(z.get("i"))); if (bxF != null && num(np.get("ms")) < bxF) np.put("ms", bxF); }      // s474: 지하철 → 버스 환승 정류장 — 서 있던 자리에서 앞당겨 잡힌 통과 시각을 버스 시각 근처로
                        // s471: 앞 정류장 통과 시각보다 이른 증거는 그 통과 시각으로 맞춘다 — 통과 시각이 번호 순서를 거스르면 마커가 되돌아간다
                        for (int lq = 0; lq < passes.size(); lq++) { Object pq = passes.get(lq); if (truthy(pq) && gn(pq, "idx") == progMax && g(pq, "ms") != null && fin(g(pq, "ms")) && num(z.get("i")) > progMax && num(np.get("ms")) < num(g(pq, "ms"))) np.put("ms", g(pq, "ms")); }
                        if (zpX) { Map<String, Object> zpM2 = mm(st.get("zp")); if (zpM2 == null) { zpM2 = obj(); st.put("zp", zpM2); } zpM2.put(ik(num(z.get("i"))), np.get("ms")); }
                        if (hit >= 0) passes.set(hit, np); else passes.add(np);
                        newPass = true; notYet.remove(ik(num(z.get("i"))));
                        { Map<String, Object> sr0 = mm(st.get("srch")); if (sr0 != null && num(z.get("i")) >= num(sr0.get("i"))) st.remove("srch"); }
                        notes.add("영점 " + ns(num(z.get("i"))) + "번 통과 반영");
                    } else if (truthy(z.get("notYet"))) notYet.put(ik(num(z.get("i"))), now);
                }
            }
        }
        // s460: 영점 반경(150m) 안까지 왔어도 통과가 확정되기 전까지는 '아직 안 닿음' 증거를 이어 둔다(엔진 ride-standby 와 같다)
        if (!tr.isEmpty()) {
            Object lfN = tr.get(tr.size() - 1);
            if (lfN != null && now - num(at(lfN, 0)) <= NY_FIX_MS && !(at(lfN, 3) != null && fin(at(lfN, 3)) && num(at(lfN, 3)) > NY_ACC_M)) {
                for (String nk0 : keys(notYet)) {
                    if (!(now - num(notYet.get(nk0)) <= notYetKeepSec * 1000)) continue;
                    Map<String, Object> spN = stopOf(st, num(nk0));
                    if (spN != null && fin(spN.get("lat")) && fin(spN.get("lng")) && hav(num(at(lfN, 1)), num(at(lfN, 2)), num(spN.get("lat")), num(spN.get("lng"))) - Math.min(at(lfN, 3) != null && fin(at(lfN, 3)) ? num(at(lfN, 3)) : 50, 50) <= NY_NEAR_M) notYet.put(nk0, now);
                }
            }
        }
        if (st.get("srch") != null && search(st, tr, now, passes, notYet, notes)) newPass = true;      // 2.2) s231 연쇄 2회 실패 뒤 5분 GPS 탐색
        Map<String, Object> bp = tk != null ? mm(tk.get("busPos")) : null;
        if (bp != null && l(bp.get("passed")) != null) {
            for (Object po : l(bp.get("passed"))) {
                Map<String, Object> p = mm(po);
                if (p == null || p.get("i") == null || !fin(p.get("ms"))) continue;
                int pi = (int) num(p.get("i")); Object nd0 = pi >= 0 && pi < enodes.size() ? enodes.get(pi) : null;
                if (!truthy(nd0) || !truthy(g(nd0, "isBus"))) continue;
                int hit = -1; for (int k = 0; k < passes.size(); k++) if (gn(passes.get(k), "idx") == pi) { hit = k; break; }
                if (hit >= 0 && ("gps".equals(g(passes.get(hit), "src")) || "move".equals(g(passes.get(hit), "src")))) continue;
                Map<String, Object> np = obj("idx", pi, "ms", p.get("ms"), "src", "gps");
                if (hit >= 0) passes.set(hit, np); else passes.add(np);
                newPass = true; notYet.remove(ik(pi));
                notes.add("버스위치 " + pi + "번 통과 반영");
            }
        }
        if (!dtHold && (ttStill(st, tr, now, notes) || ttFix(st, now, notes))) newPass = true;      // s584: 정말 그 열차를 탔나
        if (!dtHold && resync(st, now, notes)) newPass = true;
        else if (!dtHold && subResync(st, now, notes)) newPass = true;      // s500
        if (!dtHold && cfg0pf(st) && fuse(st, fx, now, notes)) newPass = true;      // 새 위치 판단기 보정(실험 · 설정에서 켠 때만)
        // 3) 도착 시각 계산
        List<Object> nyList = new ArrayList<Object>();
        for (String nk : keys(notYet)) { if (now - num(notYet.get(nk)) <= notYetKeepSec * 1000) nyList.add(Double.valueOf(Double.parseDouble(nk))); else notYet.remove(nk); }
        final boolean ttNowF = ttNow(st, eta, passes);      // s268: 이 걸음의 시각표 우선 여부(구간별)
        if (!ttNowF && !Boolean.FALSE.equals(eta.get("boarded"))) {
            double gapMs = now - (truthy(st.get("lastFixMs")) ? num(st.get("lastFixMs")) : (truthy(st.get("firstAt")) ? num(st.get("firstAt")) : now));
            if (gapMs >= gpsGapDeadReckonSec * 1000 && !truthy(st.get("dr"))) { st.put("dr", Boolean.TRUE); notes.add("GPS 끊김 " + ns(round(gapMs / 1000)) + "초 — 계획 시각표대로 이어감"); }
            else if (truthy(st.get("dr")) && newPass) { st.put("dr", Boolean.FALSE); notes.add("GPS 통과 증거 복귀 — 시각표 이어가기 해제"); }
        } else st.put("dr", Boolean.FALSE);
        Map<String, Object> ein = copyM(eta); ein.put("nowMs", now);
        if (ttNowF || truthy(st.get("dr"))) ein.put("timetableFirst", Boolean.TRUE); else ein.remove("timetableFirst");
        ein.put("passes", passes);
        if (!nyList.isEmpty() && ttNowF) ein.put("notYet", nyList); else ein.remove("notYet");
        final String fzKey = fzKey(eta); { Map<String, Object> fz0 = mm(st.get("fz")); if (fz0 != null && fzKey.equals(fz0.get("key"))) { fzPrune(st, passes, notYet, now, notYetKeepSec * 1000); ein.put("frozen", fz0.get("m")); } else { ein.remove("frozen"); st.remove("fz"); } }      // s379: 지난(확정) 역 시각 잠금 · s456: 아직 안 지난 것으로 드러난 역은 먼저 푼다
        Map<String, Object> fired = mm(st.get("fired")); if (fired == null) { fired = obj(); st.put("fired", fired); }
        Map<String, Object> r = RideEtaJ.rideEta(ein);
        if (r == null || r.get("etaMs") == null) return obj("v", 1, "state", st, "ongoing", obj("title", ongoingTitle, "text", ""), "alert", null, "done", Boolean.FALSE, "nextMs", stepMs, "notes", list("도착 시각 계산 실패"));
        carEtaFix(st, r, now);
        st.put("etaMs", r.get("etaMs"));
        if (r.get("xfer") != null) eta.put("prevXfer", r.get("xfer")); else eta.remove("prevXfer");      // s456: 환승 지하철 판단을 다음 걸음에 되돌려 준다(뒤집힘 방지)
        try { monoPos(st, r, now, notes); } catch (RuntimeException eMk) { notes.add("마커 보정 실패: " + eMk.getMessage()); }
        freeze(st, r, now, passes, fzKey);      // s456: 마커 자리가 정해진 뒤에 잠근다(마커가 이미 떠난 역)
        showHold(st, r, fzKey, now);      // s584
        { Map<String, Object> wq = mm(st.get("wait")); if (wq != null && (eta.get("boardNext") != null || ttList(st, num(wq.get("i")), now) != null)) { Object bv = at(r.get("etaMs"), (int) num(wq.get("i"))); if (bv != null && fin(bv)) wq.put("arrMs", num(bv)); } }
        if (r.get("delayMin") != null) { eta.put("prevLevelMin", r.get("delayMin")); eta.put("prevAnchorIdx", r.get("anchorIdx")); }
        // 4) 지금 어느 역까지 왔나
        List<Object> nodes = enodes; Map<String, Object> cfg = mm(st.get("cfg")); if (cfg == null) cfg = obj();
        double curIdx = -1; Map<String, Object> rpos = mm(r.get("pos"));
        Object etaMs = r.get("etaMs");
        if (rpos != null && rpos.get("from") != null) curIdx = rpos.get("ttFrom") != null ? num(rpos.get("ttFrom")) : num(rpos.get("from"));
        else { for (i = 0; i < nodes.size(); i++) if (at(etaMs, i) != null && etaAt(etaMs, i) <= now) curIdx = i; }
        // s349: 화면에 보이는 현위치(오버레이 칸 · 알약 · 앱 카드 cur)는 마커와 같은 값 하나(pos.from) — curIdx(시각표 위치)는 하차·환승 알림 판정에만
        double showIdx = (rpos != null && rpos.get("from") != null && fin(rpos.get("from"))) ? num(rpos.get("from")) : curIdx;
        // s268: 도착 확정 실패 처리 — 마커는 시각표대로 간다. 연속 2회 → GPS 5분 탐색 · 연속 3회 → 서울 실시간 노선만 실시간 API 로 내 열차 맞추기(하차까지 반복)
        List<Object> missL = rpos != null ? l(rpos.get("miss")) : null; if (missL == null) missL = new ArrayList<Object>();
        if (!missL.isEmpty()) st.put("xf", (double) missL.size()); else st.remove("xf");
        if (missL.size() < SRCH_MISS && st.get("srch") != null) st.remove("srch");      // s349: 실패가 3회 밑으로 내려가면(영점이 잡혔다) 탐색은 쉰다
        if (!missL.isEmpty()) {
            double lastMiss = num(missL.get(missL.size() - 1));
            if (missL.size() >= SRCH_MISS && st.get("srch") == null) {      // s349: 3회 · 마지막 실패 역에 묶지 않고(루프) 실패가 이어지는 동안 계속 다시 켠다
                st.put("srch", obj("i", lastMiss, "from", now - SRCH_BACK_MS, "until", now + SRCH_MS));
                notes.add("도착 확정 실패 " + ns(missL.size()) + "회 — GPS 탐색 5분 시작(신호와 가장 가까운 역 · 마지막 실패 " + ns(lastMiss) + "번)");
            }
            double mb = st.get("mb") == null ? -1 : num(st.get("mb")); int nMiss = 0;
            for (int mk = 0; mk < missL.size(); mk++) if (num(missL.get(mk)) > mb) nMiss++;
            Map<String, Object> rt0 = mm(st.get("rt"));
            if (nMiss >= 3 && !(rt0 != null && !truthy(rt0.get("done"))) && rtGate(st, now)) {
                st.put("mb", lastMiss);
                if (rtArm(st, lastMiss, now, notes)) { Map<String, Object> rcL = mm(st.get("rtc")); if (rcL == null) { rcL = obj("n", 0.0); st.put("rtc", rcL); } rcL.put("why", "loss"); notes.add("도착 확정 연속 " + ns(nMiss) + "회 실패 — 실시간 도착정보로 내 열차 맞추기(" + ns(lastMiss) + "번 역 다음)"); }
            }
        }
        mtqTick(st, now, notes);                                              // s337: 탑승 때 내 열차 번호를 못 붙였으면 곧 한 번 실시간으로 확인
        if (ttNow(st, eta, passes)) rtWatch(st, tr, now, etaMs, notes);      // s334: 평상시 0회 — 로컬 시각표와 GPS 가 2분 반 넘게 어긋날 때만(쿨타임 1분)
        Map<String, Object> askRt = rtAsk(st, now);                       // s231 실시간 노선의 영점 강제 직후 한 번(최대 2회) 내 열차를 묻는다
        // s487 (YJ: 목적지 근처에서 알람을 걸면 바로 울리지 않게): 처음 탄 순간 이미 2정거장 남은 대상의 '2정거장 전'은 건너뛴다(엔진 ride-standby.js 와 같다)
        if (st.get("wait") == null && !truthy(st.get("al0"))) {
            int p0 = -1; List<Object> sq0 = l(cfg.get("seq"));
            if (sq0 != null) for (int q0 = 0; q0 < sq0.size(); q0++) { if (num(sq0.get(q0)) <= curIdx) p0 = q0; else break; }
            if (p0 >= 0) {
                st.put("al0", 1.0);
                List<Object> tg0 = p0 == 0 ? l(cfg.get("targets")) : null;          // 첫 걸음이 승차역 그 자리일 때만(늦게 잡힌 탑승에서 정상 알림을 지우지 않게)
                if (tg0 != null) for (Object t0 : tg0) if (t0 != null && gn(t0, "seqPos") == 2) fired.put(ns(gn(t0, "nodeIdx")) + "_2", 1.0);
            }
        }
        Al al = alerts(cfg, fired, curIdx, etaMs, now, rpos);
        if (al.alert != null && "arrive".equals(al.alert.get("type")) && blind(st, cfg, etaMs)) {      // s499: 위치 근거 없이 시각표로만 잡은 도착 — '곧 도착 · 내릴 준비'
            String dNm = ""; List<Object> tgB = l(cfg.get("targets"));
            if (tgB != null) for (Object t : tgB) { Map<String, Object> tm = mm(t); if (tm != null && "dest".equals(tm.get("kind"))) dNm = or(tm.get("name"), ""); }
            al.alert.put("title", "곧 목적지 도착"); al.alert.put("body", dNm + " 도착 시간이에요 — 위치 신호가 없어 시각표로 알려 드려요. 내릴 준비하세요");
        }
        // 경로 이탈
        Map<String, Object> offRes = null; boolean offActive = false;
        try {
            List<Object> ptsO = new ArrayList<Object>();
            if (stSt != null) for (Object q : stSt) if (truthy(q) && fin(g(q, "lat")) && fin(g(q, "lng"))) ptsO.add(obj("lat", g(q, "lat"), "lng", g(q, "lng")));
            // ★ 2026-10-25 (YJ: 경로확정이 계속 풀려): 아직 안 탄 대기 중(wait · boarded:false · notDeparted)에는 이탈을 보지 않는다 — 역으로 걸어가는 동안 '이탈'로 읽혀 15분 뒤 안내가 끝나 확정이 풀렸다(엔진 ride-standby.js 와 같은 규칙).
            boolean preBoard = st.get("wait") != null || Boolean.FALSE.equals(eta.get("boarded")) || Boolean.TRUE.equals(eta.get("notDeparted"));
            if (preBoard) { st.put("offOn", 0.0); st.put("offAlertAt", 0.0); }
            if (!preBoard && !tr.isEmpty() && ptsO.size() >= 2 && !truthy(st.get("arrivedAt")) && st.get("dt") == null) {
                boolean tfO = ttNowF;
                Map<String, Object> ot = RideTrackJ.rideTrack(obj("nowMs", now, "trail", tr, "plan", obj("pts", ptsO, "progIsSub", tfO, "subConfirmed", tfO, "boarded", Boolean.TRUE, "notDeparted", Boolean.FALSE, "suppress", new ArrayList<Object>()),
                    "want", obj("off", Boolean.TRUE, "ridden", Boolean.FALSE, "miss", Boolean.FALSE, "bus", Boolean.FALSE, "board", Boolean.FALSE)));
                offRes = ot != null ? mm(ot.get("off")) : null;
            }
        } catch (RuntimeException eOff) { notes.add("이탈 판정 실패: " + eOff.getMessage()); }
        if (offRes != null && truthy(offRes.get("confirmed"))) { if (!truthy(st.get("offOn"))) st.put("offOn", now); offActive = true; }
        else if (offRes != null && "on_path".equals(offRes.get("why"))) { st.put("offOn", 0.0); st.put("offAlertAt", 0.0); }
        else if (truthy(st.get("offOn"))) offActive = true;
        if (st.get("dt") != null) { offActive = false; st.put("offOn", 0.0); st.put("offAlertAt", 0.0); }
        if (st.get("dt") != null && al.alert != null) { al.alert = null; al.extra = new ArrayList<String>(); }
        if (offActive) {
            if (al.alert != null) { al.alert = null; al.extra = new ArrayList<String>(); }
            Object offCfg = mm(cfg.get("allowed")) == null ? null : mm(cfg.get("allowed")).get("offroute");
            if (!Boolean.FALSE.equals(offCfg) && !truthy(st.get("offAlertAt"))) {
                st.put("offAlertAt", now);
                al.alert = obj("key", "offroute_" + ns(now), "type", "offroute", "title", "경로를 벗어났어요", "body", "앱을 열면 지금 위치에서 다시 찾아 드려요", "vib", list(0, 300, 150, 300));
                notes.add("이탈 알림(" + (offRes != null ? str(offRes.get("why")) + " " + ns(num(offRes.get("distM"))) + "m" : "유지") + ")");
            }
        }
        if (st.get("wait") != null) { al.alert = null; al.extra = new ArrayList<String>(); }
        if (al.alert != null && !"offroute".equals(al.alert.get("type"))) {
            String akey = str(al.alert.get("key"));
            fired.put(akey, 1.0); for (String ek : al.extra) fired.put(ek, 1.0);
            if (akey.endsWith("_0") && !truthy(st.get("arrivedAt"))) st.put("arrivedAt", now);
        }
        List<Object> seq = l(cfg.get("seq")); if (seq == null) seq = new ArrayList<Object>();
        Map<String, Object> dest = null; int nextIdx = -1;
        List<Object> targets = l(cfg.get("targets")); if (targets != null) for (Object t : targets) if ("dest".equals(g(t, "kind"))) dest = mm(t);
        for (i = 0; i < seq.size(); i++) if (num(seq.get(i)) > showIdx) { nextIdx = (int) num(seq.get(i)); break; }
        // s475 (engine): 'N정거장' 도 '다음 X' 와 같은 기준(showIdx)으로 센다
        int shPos = -1;
        for (i = 0; i < seq.size(); i++) { if (num(seq.get(i)) <= showIdx) shPos = i; else break; }
        double cntPos = shPos >= 0 ? shPos : al.curPos;
        String destNameC = or(cfg.get("destName"), dest != null && truthy(dest.get("name")) ? str(dest.get("name")) : "목적지");
        String text;
        if (dest != null && al.curPos >= num(dest.get("seqPos"))) text = destNameC + " 도착";
        else if (nextIdx >= 0) {
            Object nxn = nextIdx < nodes.size() ? nodes.get(nextIdx) : null; String nm = truthy(nxn) ? or(g(nxn, "name"), "") : "";
            Object aro = at(l(r.get("arr")), nextIdx); String ar = truthy(aro) ? str(aro) : "";
            text = "다음 " + nm + (ar.length() > 0 ? " " + ar : "") + (dest != null && al.curPos >= 0 ? " · " + destNameC + "까지 " + ns(Math.max(0, num(dest.get("seqPos")) - cntPos)) + "정거장" : "");
        } else text = "";
        if (st.get("wait") != null) {
            int wi = (int) num(mm(st.get("wait")).get("i")); Object wn = wi >= 0 && wi < nodes.size() ? nodes.get(wi) : null; Object wa = at(l(r.get("arr")), wi);
            text = "승차 대기 · " + (truthy(wn) ? or(g(wn, "name"), "") : "") + (truthy(wa) ? " " + str(wa) : "") + " · " + or(cfg.get("destName"), dest != null && truthy(dest.get("name")) ? str(dest.get("name")) : "목적지") + "까지";
        }
        if (offActive) text = "경로를 벗어났어요 · 앱을 열면 다시 찾아 드려요";
        if (dtInfo != null) text = dtText(dtInfo);
        boolean done = false, quit = false;
        if (truthy(st.get("arrivedAt")) && now - num(st.get("arrivedAt")) >= doneAfterSec * 1000) { done = true; quit = true; notes.add("목적지 도착 " + ns(doneAfterSec) + "초 뒤 종료"); }
        double lastAt = truthy(st.get("lastAt")) ? num(st.get("lastAt")) : now;
        if (now - lastAt > maxStaleSec * 1000) done = true;
        st.put("lastAt", now);
        boolean moving = rpos != null && truthy(rpos.get("moving"));
        Map<String, Object> motion = tk != null ? mm(tk.get("motion")) : null;
        if (progBus && motion != null && motion.get("moving") != null) moving = Boolean.TRUE.equals(motion.get("moving"));
        double nextMsV = nextMsAt(st, r, now);
        Map<String, Object> overlay = null;
        try { overlay = overlay(st, r, curIdx, al.curPos, now, dest, or(cfg.get("destName"), dest != null && truthy(dest.get("name")) ? str(dest.get("name")) : ""), moving, done, showIdx); }
        catch (RuntimeException eOv) { notes.add("오버레이 계산 실패: " + eOv.getMessage()); }
        if (offActive && overlay != null && Boolean.TRUE.equals(overlay.get("active"))) { overlay.put("alert", 0.0); overlay.put("pre", Boolean.FALSE); overlay.put("banner", "경로를 벗어났어요 — 앱을 열면 다시 찾아 드려요"); }
        if (dtInfo != null && overlay != null && Boolean.TRUE.equals(overlay.get("active"))) { overlay.put("line2", dtText(dtInfo)); overlay.put("pillTxt", dtText(dtInfo)); overlay.put("alert", 0.0); overlay.put("pre", Boolean.FALSE); overlay.put("moving", Boolean.TRUE); }
        Map<String, Object> reco = obj("fire", Boolean.FALSE);
        try { if (!done) reco = reco(st, r, dest, or(cfg.get("destName"), dest != null && truthy(dest.get("name")) ? str(dest.get("name")) : ""), now, offActive); }
        catch (RuntimeException eRc) { notes.add("추천 판단 실패: " + eRc.getMessage()); }
        Map<String, Object> view = obj("text", text, "line1", overlay != null && truthy(overlay.get("line1")) ? overlay.get("line1") : "", "line2", overlay != null && truthy(overlay.get("line2")) ? overlay.get("line2") : "", "curIdx", showIdx, "at", now);
        Map<String, Object> row = done ? null : rowOut(st, now);
        Map<String, Object> result = obj("v", 1, "state", st, "ongoing", obj("title", ongoingTitle, "text", text), "row", row, "alert", al.alert, "off", offActive && !done ? offOut(st, now) : null, "done", done, "quit", quit, "curIdx", showIdx, "overlay", overlay, "reco", reco, "view", view,
            "pos", rpos != null ? posOut(rpos) : null,
            "arr", r.get("arr"), "zero", zero, "nextMs", done ? stepMs : nextMsV, "motion", motion, "ask", askBl != null ? obj("kind", "boardlive", "body", askBl) : (askRt != null ? obj("kind", "boardlive", "body", askRt) : null), "notes", notes);
        if (dtInfo != null && !done) result.put("dt", obj("n", dtInfo.name, "d", dtInfo.distM, "s", dtInfo.etaSec, "a", dtInfo.arrived ? 1 : 0, "i", dtInfo.i, "c", dtInfo.car ? 1 : 0));
        return result;
    }
}
