package com.dullyyj.subway;

import java.util.Locale;
import java.util.Map;

/**
 * 출퇴근 준비 — 출발지 구역 판정 (2026-12-05 s490) — 순수 자바(안드로이드 · 시계 · 네트워크를 쓰지 않는다, JVM 에서 시험한다. CmCore · RideCore 와 같은 관례).
 *
 * YJ: 브리핑 알림의 [출근 준비]/[퇴근 준비]를 누르면 그때부터 위치를 확인하고, 출발지 구역(반경 200m)을 기준으로 알맞은 순간에
 *   경로 · 소요시간 · 도착시각을 알린 뒤 위치 확인을 끈다(명세: 출퇴근_준비_버튼_구현_명세_Android, YJ 결정 "둘 다 판정 · [출근하기]는 그대로").
 *   · 누를 때 구역 안이면 → 구역을 '나가는' 순간 알린다(집 · 회사에서 알림을 받는 대부분의 경우 — 현관을 나서는 그때의 다음 열차).
 *   · 누를 때 구역 밖이면 → 구역에 '들어오는' 순간 알린다.
 *   · 출발지를 비워 둔 사람(현재 위치 기준)은 구역이 없으니 곧바로 알린다(서비스가 판정 없이 결과로 간다).
 * 경로 · 소요시간 · 알림 글은 엔진(POST /commute-brief, eta:1)이 만든다. 여기는 거리 · 방향 · 판정 · 대기 알림 한 줄 · 저장만 한다.
 */
final class PrepCore {
    private PrepCore() { }

    static final String K_STATE = "prep_state";
    static final long MAX_MS = 90L * 60000L;          // 대기 최대 90분
    static final int MODE_NONE = 0, MODE_ENTER = 1, MODE_EXIT = 2;
    /** onFix 결과 */
    static final int R_WAIT = 0, R_FIRE = 1, R_SKIP = 2, R_EXPIRE = 3;
    static final double FAR_M = 2000, NEAR_M = 500;
    static final long IV_MS = 15000L, IV_FAR_MS = 60000L, IV_NEAR_MS = 10000L;
    static final int HITS = 2;                        // 판정 쪽 점이 연속 2번이면 확정(GPS 튐 한 번으로는 울리지 않는다)

    /** 대기 상태. 저장소에 JSON 한 줄로 둔다. */
    static final class St {
        String kind = "morn", name = "";
        long t0, exp;
        double lat, lng;
        int rad = CmCore.RAD_DEF, mode = MODE_NONE, hits;
        double lastD = -1;
    }

    static St arm(String kind, String name, double lat, double lng, int rad, long nowMs) {
        St s = new St();
        s.kind = "eve".equals(kind) ? "eve" : "morn";
        s.name = name == null ? "" : name;
        s.lat = lat; s.lng = lng; s.rad = rad > 0 ? rad : CmCore.RAD_DEF;
        s.t0 = nowMs; s.exp = nowMs + MAX_MS;
        return s;
    }

    static double hav(double a1, double o1, double a2, double o2) {
        double R = 6371000, dLa = Math.toRadians(a2 - a1), dLo = Math.toRadians(o2 - o1);
        double h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(Math.toRadians(a1)) * Math.cos(Math.toRadians(a2)) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
        return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
    }

    /**
     * 위치 한 점. acc = 정확도(m, 모르면 0). 첫 좋은 점이 방향을 정한다(안이면 나갈 때 · 밖이면 들어올 때) — 첫 점으로는 울리지 않는다.
     * 정확도가 반경의 절반보다 나쁜 점은 판정에서 뺀다(연속 횟수도 그대로 둔다). 구역 경계 = 거리 ≤ 반경이면 안.
     */
    static int onFix(St s, double lat, double lng, float acc, long nowMs) {
        if (nowMs >= s.exp) return R_EXPIRE;
        if (acc > s.rad / 2.0) return R_SKIP;
        double d = hav(s.lat, s.lng, lat, lng);
        s.lastD = d;
        boolean in = d <= s.rad;
        if (s.mode == MODE_NONE) { s.mode = in ? MODE_EXIT : MODE_ENTER; s.hits = 0; return R_WAIT; }
        boolean want = s.mode == MODE_ENTER ? in : !in;
        s.hits = want ? s.hits + 1 : 0;
        return s.hits >= HITS ? R_FIRE : R_WAIT;
    }
    static boolean expired(St s, long nowMs) { return nowMs >= s.exp; }

    /** 다음 위치 간격: 2km 넘게 멀면 60초 · 500m 안이면 10초 · 그 사이(또는 아직 모름) 15초. */
    static long nextIntervalMs(double distM) {
        if (distM < 0) return IV_MS;
        if (distM > FAR_M) return IV_FAR_MS;
        if (distM <= NEAR_M) return IV_NEAR_MS;
        return IV_MS;
    }
    /** 구역 가까이(500m 안)는 고정밀 — 반경 200m · 정확도 100m 기준을 BALANCED(보통 100m 안팎)로는 넘기 어렵다. */
    static boolean highAcc(double distM) { return distM >= 0 && distM <= NEAR_M; }

    static String dist(double m) {
        if (m < 1000) return Math.max(10, Math.round(m / 10.0) * 10) + "m";
        return String.format(Locale.ROOT, "%.1fkm", m / 1000.0);
    }
    static String title(St s) { return "eve".equals(s.kind) ? "퇴근 준비 중" : "출근 준비 중"; }
    /** 대기 알림 한 줄. */
    static String waitText(St s) {
        String nm = s.name.length() > 0 ? s.name : "출발지";
        if (s.mode == MODE_EXIT) return nm + "에서 출발하면 경로를 알려드려요";
        if (s.mode == MODE_ENTER && s.lastD >= 0) return nm + "까지 " + dist(s.lastD) + " · 가까워지면 경로를 알려드려요";
        return "위치를 확인하고 있어요 · " + nm + " 기준으로 경로를 알려드려요";
    }
    static String waitText(String name, double distM) {
        St s = new St(); s.name = name == null ? "" : name; s.mode = MODE_ENTER; s.lastD = distM;
        return waitText(s);
    }

    // ───────── 출발지 · 도착지(엔진 cbPair 와 같은 규칙: 출근 = from→to, 퇴근 = eFrom/eTo 를 하나라도 정했으면 (eFrom||to)→(eTo||from), 아니면 to→from) ─────────
    static String originName(ShellCore.Store st, String kind) {
        if (!"eve".equals(kind)) return CmCore.place(st, "from").trim();
        String eF = CmCore.place(st, "eFrom").trim(), eT = CmCore.place(st, "eTo").trim(), to = CmCore.place(st, "to").trim();
        if (eF.length() > 0 || eT.length() > 0) return eF.length() > 0 ? eF : to;
        return to;
    }
    static String destName(ShellCore.Store st, String kind) {
        if (!"eve".equals(kind)) return CmCore.place(st, "to").trim();
        String eF = CmCore.place(st, "eFrom").trim(), eT = CmCore.place(st, "eTo").trim(), from = CmCore.place(st, "from").trim();
        if (eF.length() > 0 || eT.length() > 0) return eT.length() > 0 ? eT : from;
        return from;
    }

    // ───────── 저장 · 복원 ─────────
    static String save(St s) {
        return "{\"k\":" + ShellCore.q(s.kind) + ",\"n\":" + ShellCore.q(s.name) + ",\"t0\":" + s.t0 + ",\"exp\":" + s.exp
            + ",\"lat\":" + s.lat + ",\"lng\":" + s.lng + ",\"r\":" + s.rad + ",\"m\":" + s.mode + ",\"h\":" + s.hits + ",\"d\":" + Math.round(s.lastD) + "}";
    }
    @SuppressWarnings("unchecked")
    static St load(String json) {
        try {
            Object o = ScreenCore.parse(json == null ? "" : json);
            if (!(o instanceof Map)) return null;
            Map<String, Object> m = (Map<String, Object>) o;
            if (!(m.get("lat") instanceof Number) || !(m.get("lng") instanceof Number) || !(m.get("exp") instanceof Number)) return null;
            St s = new St();
            s.kind = "eve".equals(m.get("k")) ? "eve" : "morn";
            s.name = m.get("n") instanceof String ? (String) m.get("n") : "";
            s.t0 = m.get("t0") instanceof Number ? ((Number) m.get("t0")).longValue() : 0L;
            s.exp = ((Number) m.get("exp")).longValue();
            s.lat = ((Number) m.get("lat")).doubleValue(); s.lng = ((Number) m.get("lng")).doubleValue();
            s.rad = m.get("r") instanceof Number && ((Number) m.get("r")).intValue() > 0 ? ((Number) m.get("r")).intValue() : CmCore.RAD_DEF;
            int md = m.get("m") instanceof Number ? ((Number) m.get("m")).intValue() : 0;
            s.mode = md == MODE_ENTER || md == MODE_EXIT ? md : MODE_NONE;
            s.hits = m.get("h") instanceof Number ? Math.max(0, ((Number) m.get("h")).intValue()) : 0;
            s.lastD = m.get("d") instanceof Number ? ((Number) m.get("d")).doubleValue() : -1;
            return s;
        } catch (ScreenCore.ParseError e) { return null; }
    }
}
