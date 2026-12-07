package com.dullyyj.subway;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 시작 화면 직접 광고(s501) — 순수 자바(android.* 없음). 서버(GET /app-ad, engine/app-ad.js)가 걸러 준 광고 목록을 읽고,
 * 이번에 켤 때 보여 줄 한 장을 고른다. 그림 내려받기 · 저장 · 그리기는 SplashAd · OpenView 가 한다.
 *   · 그림을 미리 받아 둔 광고만 고른다(켤 때 통신을 기다리지 않는다) · 시작 전/끝난 광고는 고르지 않는다(받아 둔 목록이 오래됐어도)
 *   · 하루(한국 날짜) 횟수 제한(cap, 0 = 없음) · 여러 장이면 비중(w)대로 돌아가며
 */
public final class AdCore {
    private AdCore() {}
    public static final long KST = 9L * 3600000L;

    public static final class Ad {
        public String id = "", img = "", link = "";
        public long from, to;
        public int cap = 3, w = 1, bg = 0xFFFFFFFF;
    }

    /** 서버 답(JSON) → 광고 목록. 틀린 칸은 버린다(서버가 이미 거르지만 한 번 더). 못 읽으면 빈 목록. */
    @SuppressWarnings("unchecked")
    public static List<Ad> parse(String json) {
        List<Ad> out = new ArrayList<Ad>();
        try {
            Object o = SceneModel.Json.parse(json);
            if (!(o instanceof Map)) return out;
            Object l = ((Map<String, Object>) o).get("ads");
            if (!(l instanceof List)) return out;
            for (Object x : (List<Object>) l) {
                if (!(x instanceof Map)) continue;
                Map<String, Object> m = (Map<String, Object>) x;
                Ad a = new Ad();
                a.id = SceneModel.Json.strOr(m.get("id"), "");
                a.img = SceneModel.Json.strOr(m.get("img"), "");
                a.link = SceneModel.Json.strOr(m.get("link"), "");
                a.from = (long) num(m.get("from"), 0); a.to = (long) num(m.get("to"), 0);
                a.cap = (int) Math.max(0, Math.min(20, num(m.get("cap"), 3)));
                a.w = (int) Math.max(1, Math.min(10, num(m.get("w"), 1)));
                a.bg = color(SceneModel.Json.strOr(m.get("bg"), ""), 0xFFFFFFFF);
                if (!a.id.matches("[A-Za-z0-9_.-]{1,40}") || !https(a.img) || (a.link.length() > 0 && !https(a.link)) || a.to <= 0 || a.from >= a.to) continue;
                out.add(a);
                if (out.size() >= 5) break;
            }
        } catch (Throwable ignored) { }
        return out;
    }

    /** https 주소만(빈칸 · 따옴표 · 꺾쇠 없이). 다른 앱을 여는 주소(intent: · market: 등)는 받지 않는다. */
    public static boolean https(String u) { return u != null && u.length() <= 500 && u.matches("https://[^\\s\"'<>\\\\]+"); }

    /** 그림을 저장할 파일 이름 — 같은 광고라도 그림 주소가 바뀌면 새 파일. */
    public static String file(Ad a) { return "ad_" + a.id + "_" + Integer.toHexString(a.img.hashCode()) + ".img"; }

    /** 한국 날짜 번호(하루 횟수 세기용). */
    public static long day(long now) { return Math.floorDiv(now + KST, 86400000L); }

    /** 저장된 횟수 글('날짜|id:n,id:n') → 오늘 횟수(날짜가 다르면 비어 있다). */
    public static Map<String, Integer> counts(String saved, long day) {
        Map<String, Integer> m = new HashMap<String, Integer>();
        if (saved == null) return m;
        int bar = saved.indexOf('|');
        if (bar <= 0 || !saved.substring(0, bar).equals(Long.toString(day))) return m;
        for (String p : saved.substring(bar + 1).split(",")) {
            int c = p.lastIndexOf(':');
            if (c <= 0) continue;
            try { m.put(p.substring(0, c), Integer.parseInt(p.substring(c + 1))); } catch (NumberFormatException ignored) { }
        }
        return m;
    }

    /** 한 번 보여 줬다 — 오늘 횟수를 하나 올린 새 글. */
    public static String bump(String saved, long day, String id) {
        Map<String, Integer> m = counts(saved, day);
        Integer n = m.get(id); m.put(id, n == null ? 1 : n + 1);
        StringBuilder sb = new StringBuilder().append(day).append('|');
        boolean first = true;
        for (Map.Entry<String, Integer> e : m.entrySet()) { if (!first) sb.append(','); first = false; sb.append(e.getKey()).append(':').append(e.getValue()); }
        return sb.toString();
    }

    /**
     * 이번에 보여 줄 광고. have = 그림을 받아 둔 파일 이름들, saved = 횟수 글, rot = 지금까지 보여 준 횟수(돌림 순서).
     * 시간 안 · 그림 있음 · 오늘 횟수 안 인 것들 가운데 비중(w)대로 rot 번째. 없으면 null.
     */
    public static Ad pick(List<Ad> ads, long now, Set<String> have, String saved, long rot) {
        if (ads == null || ads.isEmpty()) return null;
        Map<String, Integer> cnt = counts(saved, day(now));
        List<Ad> ok = new ArrayList<Ad>(); int sum = 0;
        for (Ad a : ads) {
            if (now < a.from || now >= a.to) continue;
            if (have == null || !have.contains(file(a))) continue;
            Integer n = cnt.get(a.id);
            if (a.cap > 0 && n != null && n >= a.cap) continue;
            ok.add(a); sum += a.w;
        }
        if (sum <= 0) return null;
        long k = Math.floorMod(rot, (long) sum);
        for (Ad a : ok) { if (k < a.w) return a; k -= a.w; }
        return ok.get(0);
    }

    /** 앞으로 쓸 그림 파일 이름들(지금 · 앞으로 보일 광고) — 나머지 파일은 지운다. */
    public static Set<String> keep(List<Ad> ads, long now) {
        Set<String> s = new java.util.HashSet<String>();
        if (ads != null) for (Ad a : ads) if (now < a.to) s.add(file(a));
        return s;
    }

    /** s501 보안: 그림 크기 검사 + 줄여 읽기 배수. 너무 크거나(한 변 8192 · 2400만 화소 넘음) 비율이 광고 칸과 동떨어지면(세로가 가로의 2배 넘음 · 가로가 세로의 8배 넘음) -1 = 쓰지 않는다.
     *  작은 파일이라도 화소가 엄청난 그림(압축 폭탄)을 그대로 풀면 메모리가 터진다 — 풀었을 때 가로 1440 · 220만 화소 안쪽이 되게 2의 거듭제곱으로 줄인다. */
    public static int sampleFor(int w, int h) {
        if (w <= 0 || h <= 0 || w > 8192 || h > 8192 || (long) w * h > 24000000L) return -1;
        if (h > 2L * w || w > 8L * h) return -1;
        int s = 1;
        while (w / s > 1440 || (long) (w / s) * (h / s) > 2200000L) s *= 2;
        return s;
    }

    private static double num(Object o, double d) { return o instanceof Number ? ((Number) o).doubleValue() : d; }
    static int color(String s, int d) {
        if (s == null || !s.matches("#[0-9A-Fa-f]{6}")) return d;
        return 0xFF000000 | Integer.parseInt(s.substring(1), 16);
    }
}
