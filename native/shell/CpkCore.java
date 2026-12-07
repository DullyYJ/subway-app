package com.dullyyj.subway;

import java.util.ArrayList;
import java.util.List;

/**
 * 출퇴근 장소 고르기 팝업(지도 + 입력칸) — 고르는 중인 값(초안) (2026-12-05 s491) — 순수 자바(안드로이드를 쓰지 않는다, JVM 에서 시험한다).
 *
 * YJ: "출발지 설정을 지도로 찍어서도 해주는게 좋을것 같아. 출발지 누르면 팝업이 켜지면서 지도와 출발지 쓰는 곳이 나오게. 출발지를 쓰면 지도가 그 위치로 가서 표시도 해 주고. 도착지도 마찬가지로."
 * ★ 원칙(YJ): "모든 계산은 엔진이, 앱은 그림만." 팝업 모양(제목 · 입력칸 · 후보 줄 · 지도 · 핀 자리 · 단추)과 지하철역 후보 · 역 좌표는 엔진(settings.js 'cpk' 화면)이 정한다.
 *   여기는 ① 고르는 중인 값(칸 · 친 글자 · 고른 곳)과 앱이 찾아 온 버스정류장 · 장소 후보를 들고 ② 눌림에 따라 바꾸고 ③ 엔진에 보낼 사실(JSON)을 만들고 ④ [저장]이면 CmCore 에 적는다.
 * 고른 곳의 종류(s): u = 지하철역(이름만 저장 — 역은 엔진이 이름으로 찾는다) · b = 버스정류장(좌표, 예전과 같은 "위도,경도,1") ·
 *   p = 장소(카카오 장소 검색) · m = 지도에서 누른 곳 — p · m 은 좌표를 그대로 쓰는 지점("위도,경도,2", 엔진에 pt:true).
 */
public final class CpkCore {
    public static final int R_NONE = 0, R_RENDER = 1, R_FETCH = 2, R_SAVED = 4, R_CLOSE = 8, R_NAME = 16;
    public static final int CAND_MAX = 5;
    static final String MAP_NAME = "지도에서 고른 곳";

    /** 고른 곳. la/lo 가 없으면(NaN) 지하철역 이름만 — 지도 핀은 엔진이 역 표에서 찾는다. */
    public static final class Sel {
        public String nm = "", s = "u"; public double la = Double.NaN, lo = Double.NaN;
        boolean hasGeo() { return !Double.isNaN(la) && !Double.isNaN(lo); }
    }
    public static final class Cand { public String n = "", a = ""; public double la, lo; }

    public String k = "from", q = "";
    public Sel sel;
    public double[] gps;
    public final List<Cand> bus = new ArrayList<Cand>(), pl = new ArrayList<Cand>();
    /** 지도에서 누른 곳의 이름을 아직 모름(앱이 동 이름을 받아 오면 붙인다) — 그동안은 '지도에서 고른 곳'. */
    public boolean nameAuto;
    private String fetchedQ = "";

    static boolean isPk(String k) { for (String x : CmCore.PK) if (x.equals(k)) return true; return false; }

    /** 팝업을 연다: 저장된 이름 · 좌표로 초안을 채운다. gps = 기기가 최근 알던 위치(없으면 null) — 아무것도 없을 때 지도 가운데. */
    public boolean begin(ShellCore.Store st, String key, double[] gps) {
        if (!isPk(key)) return false;
        k = key; this.gps = gps; sel = null; nameAuto = false; bus.clear(); pl.clear(); fetchedQ = "";
        q = CmCore.place(st, k).trim();
        if (q.length() > 0) {
            Sel s = new Sel(); s.nm = q;
            double[] g = CmCore.placeGeo(st, k);
            if (g != null) { s.la = g[0]; s.lo = g[1]; s.s = g[2] == 2 ? "m" : "b"; }
            sel = s;
        }
        return true;
    }

    /** 입력칸 글자가 바뀌었다. 지하철역 후보는 엔진이(다시 그리기), 버스 · 장소는 앱이 찾아 온다(R_FETCH — 2글자 이상, 같은 글자는 다시 찾지 않는다). */
    public int onText(String text) {
        String t = text == null ? "" : text;
        if (t.length() > 60) t = t.substring(0, 60);
        if (t.equals(q)) return R_NONE;
        q = t;
        int r = R_RENDER;
        String qq = q.trim();
        if (qq.length() < 2) { bus.clear(); pl.clear(); fetchedQ = ""; }
        else if (!qq.equals(fetchedQ) && !CmCore.isVia(k)) r |= R_FETCH;          // s500: 환승역은 지하철역만(엔진 역 표) — 버스 · 장소는 찾지 않는다
        return r;
    }
    /** 찾으러 갈 글자(R_FETCH 뒤 앱이 부른다). */
    public String fetchQ() { fetchedQ = q.trim(); return fetchedQ; }
    /** 찾아 온 후보 — 그새 글자가 바뀌었으면 버린다(false). */
    public boolean setCands(String forQ, List<Cand> b, List<Cand> p) {
        if (forQ == null || !forQ.equals(q.trim())) return false;
        bus.clear(); pl.clear();
        if (b != null) for (Cand c : b) if (bus.size() < CAND_MAX && ok(c)) bus.add(c);
        if (p != null) for (Cand c : p) if (pl.size() < CAND_MAX && ok(c)) pl.add(c);
        return true;
    }
    private static boolean ok(Cand c) { return c != null && c.n != null && c.n.trim().length() > 0 && okGeo(c.la, c.lo); }
    static boolean okGeo(double la, double lo) { return !Double.isNaN(la) && !Double.isNaN(lo) && Math.abs(la) <= 85 && Math.abs(lo) <= 180 && !(la == 0 && lo == 0); }

    /** "위도|경도|" (엔진 · 지도가 실어 보내는 좌표) → [la, lo] | null */
    static double[] xy(String t) {
        if (t == null) return null;
        String[] p = t.split("\\|");
        if (p.length < 2) return null;
        try { double la = Double.parseDouble(p[0].trim()), lo = Double.parseDouble(p[1].trim()); return okGeo(la, lo) ? new double[] { la, lo } : null; }
        catch (NumberFormatException e) { return null; }
    }

    /**
     * 팝업 눌림. id/t = 행동의 id · t(지하철 후보 = 역 이름 · "위도|경도|", 지도 = "위도|경도|"), field = 입력칸의 지금 글(없으면 null).
     *   cpk.u(지하철 후보) · cpk.b.<i>(버스) · cpk.p.<i>(장소) · cpk.map(지도 누름) · cpk.go(엔터 — 첫 후보) · cpk.clear(비우기 = 현재 위치 기준) · cpk.cancel · cpk.save
     */
    public int act(ShellCore.Store st, String v, String id, String t, String field) {
        if (v == null || !v.startsWith("cpk.")) return R_NONE;
        if (field != null && !field.equals(q)) { q = field.length() > 60 ? field.substring(0, 60) : field; }
        if ("cpk.cancel".equals(v)) return R_CLOSE;
        if ("cpk.clear".equals(v)) { q = ""; sel = null; bus.clear(); pl.clear(); fetchedQ = ""; nameAuto = false; return R_RENDER; }
        if ("cpk.u".equals(v)) {
            String nm = id == null ? "" : id.trim();
            if (nm.length() == 0 || nm.length() > 60) return R_NONE;
            Sel s = new Sel(); s.nm = nm; s.s = "u";
            double[] g = xy(t); if (g != null) { s.la = g[0]; s.lo = g[1]; }
            sel = s; q = nm; nameAuto = false;
            return R_RENDER;
        }
        if (v.startsWith("cpk.b.") || v.startsWith("cpk.p.")) {
            List<Cand> l = v.startsWith("cpk.b.") ? bus : pl;
            int i = num(v, 6);
            if (i < 0 || i >= l.size()) return R_NONE;
            Cand c = l.get(i);
            Sel s = new Sel(); s.nm = c.n.trim(); s.s = v.startsWith("cpk.b.") ? "b" : "p"; s.la = c.la; s.lo = c.lo;
            sel = s; q = s.nm; nameAuto = false;
            return R_RENDER;
        }
        if ("cpk.map".equals(v)) {
            double[] g = xy(t);
            if (g == null) return R_NONE;
            String typed = q.trim();
            boolean keep = typed.length() > 0 && !(nameAuto && sel != null && typed.equals(sel.nm));
            Sel s = new Sel(); s.s = "m"; s.la = g[0]; s.lo = g[1];
            s.nm = keep ? typed : MAP_NAME;
            sel = s; q = s.nm; nameAuto = !keep;
            return nameAuto ? (R_RENDER | R_NAME) : R_RENDER;
        }
        if ("cpk.go".equals(v)) {                                    // 엔터: 버스 · 장소 후보 중 첫 줄(지하철 후보는 엔진이 그려 앱은 모른다 — 다시 그리기만)
            if (sel != null && q.trim().equals(sel.nm)) return R_NONE;
            if (!pl.isEmpty()) return act(st, "cpk.p.0", null, null, null);
            if (!bus.isEmpty()) return act(st, "cpk.b.0", null, null, null);
            return R_RENDER;
        }
        if ("cpk.save".equals(v)) {
            String typed = q.trim();
            if (sel != null && (typed.equals(sel.nm) || typed.length() == 0 || (nameAuto && "m".equals(sel.s)))) {
                String nm = typed.length() > 0 ? typed : sel.nm;
                if ("u".equals(sel.s) || !sel.hasGeo()) CmCore.setPlace(st, k, nm, null);
                else CmCore.setPlace(st, k, nm, new double[] { sel.la, sel.lo }, "b".equals(sel.s) ? 1 : 2);
            } else if (sel != null && sel.hasGeo() && "m".equals(sel.s)) {
                CmCore.setPlace(st, k, typed, new double[] { sel.la, sel.lo }, 2);       // 지도에서 고른 곳에 이름을 붙였다(예: 우리집) — 자리는 그대로
            } else CmCore.setPlace(st, k, typed, null);                  // 고른 뒤 다른 이름을 쳤다 · 글자만 — 예전처럼 엔진이 이름으로 찾는다 · 비면 지움(현재 위치 기준)
            return R_SAVED;
        }
        return R_NONE;
    }
    /** 지도에서 누른 곳의 이름(동 이름)을 받아 왔다 — 그 사이 다른 곳을 고르거나 이름을 고쳤으면 버린다. */
    public boolean nameFor(double la, double lo, String dong) {
        if (!nameAuto || sel == null || !"m".equals(sel.s) || dong == null || dong.trim().length() == 0) return false;
        if (Math.abs(sel.la - la) > 1e-7 || Math.abs(sel.lo - lo) > 1e-7 || !q.trim().equals(sel.nm)) return false;
        String nm = dong.trim() + " 부근";
        if (nm.length() > 40) nm = nm.substring(0, 40);
        sel.nm = nm; q = nm;
        return true;
    }

    /** 엔진 팝업 화면(cpk)에 보내는 기기 사실. */
    public String pageFacts() {
        StringBuilder b = new StringBuilder("{\"pf\":{\"pop\":true,\"cpk\":{\"k\":").append(ShellCore.q(k)).append(",\"q\":").append(ShellCore.q(q));
        if (sel != null) {
            b.append(",\"sel\":{\"nm\":").append(ShellCore.q(sel.nm)).append(",\"s\":").append(ShellCore.q(sel.s));
            if (sel.hasGeo()) b.append(",\"la\":").append(r6(sel.la)).append(",\"lo\":").append(r6(sel.lo));
            b.append('}');
        }
        if (gps != null && gps.length >= 2 && okGeo(gps[0], gps[1])) b.append(",\"gps\":{\"la\":").append(r6(gps[0])).append(",\"lo\":").append(r6(gps[1])).append('}');
        b.append(",\"bus\":").append(cands(bus)).append(",\"pl\":").append(cands(pl));
        return b.append("}}}").toString();
    }
    private static String cands(List<Cand> l) {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < l.size(); i++) {
            Cand c = l.get(i);
            if (i > 0) b.append(',');
            b.append("{\"n\":").append(ShellCore.q(c.n)).append(",\"a\":").append(ShellCore.q(c.a == null ? "" : c.a)).append(",\"la\":").append(r6(c.la)).append(",\"lo\":").append(r6(c.lo)).append('}');
        }
        return b.append(']').toString();
    }
    static String r6(double v) { return String.format(java.util.Locale.ROOT, "%.6f", v); }
    private static int num(String v, int from) {
        if (v.length() <= from || v.length() > from + 2) return -1;
        try { return Integer.parseInt(v.substring(from)); } catch (NumberFormatException e) { return -1; }
    }
}
