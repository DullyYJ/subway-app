package com.dullyyj.subway;   // ★ 앱 패키지와 같아야 한다

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 지도 탭의 순수 자바 상태기 — 2026-10-20 (s91).
 * 어떤 칩·문구·목록을 보일지, 역 → 노선 표, 검색 규칙, 가까운 역, 시간표 요약은 엔진(/screen/map)이 정한다.
 * 여기는 이 기기가 쥔 사실(안쪽 탭·지역·호선 필터·눌린 역·시간표 요청 상태)과 서버가 준 시간표 응답을 엔진이 읽는 모양으로 옮기고, 눌림의 뜻을 정한다.
 * 노선도 그림은 MetroMapView, 통신·위치·시트는 ShellActivity 가 한다.
 */
public final class MapCore {
    public static final String K_MODE = "map_mode", K_REG = "map_reg", K_FLT = "map_flt";
    public static final String K_BUSVW = "map_busvw", K_BUSFAV = "bus_fav", K_BUSAL = "bus_al", K_BUSORD = "bus_ord", VW_NEAR = "near", VW_FAV = "fav";
    public static final int R_NONE = 0, R_RENDER = 1, R_FIND = 2, R_LOC = 3, R_STN = 4, R_START = 5, R_DEST = 6, R_TT = 7, R_CLOSE = 8, R_TT_LOAD = 9, R_TT_RENDER = 10, R_BUS_LOC = 11, R_BUS_VIEW = 12, R_BUS_REF = 13, R_BUS_SEL = 14, R_ALIAS = 15,
            R_BR_OPEN = 16, R_BR_RENDER = 17, R_BR_REFRESH = 18, R_BR_CLOSE = 19, R_BR_START = 20, R_BR_FINISH = 21, R_BR_TOSTN = 22, R_BR_CANCEL = 23, R_BR_SAME = 24;

    private final ShellCore.Store st;
    public MapCore(ShellCore.Store st) { this.st = st; }

    /** 미리 받기 전용: 고른 방식과 상관없이 이 방식으로 요청을 만든다(null 이면 고른 방식). */
    public String modeOverride = null;
    public String mode() { return modeOverride != null ? modeOverride : "subway".equals(st.get(K_MODE, "bus")) ? "subway" : "bus"; }
    public String reg() { String r = st.get(K_REG, "seoul"); return r.matches("seoul|busan|daegu|gwangju|daejeon") ? r : "seoul"; }
    public String flt() { String f = st.get(K_FLT, "ALL"); return f.length() > 0 && f.length() < 12 ? f : "ALL"; }
    public double[] gps = null;

    // ── 버스: 이 기기의 위치 사실 + 엔진이 받아 오라고 한 주소의 본문(해석은 엔진) ──
    public double[] busLL = null;
    /** 도착정보 열쇠: a(주변 본문) · f(즐겨찾기 본문) · g(주변: 이웃 정류장 · 바꾼 ID) · h(즐겨찾기: 바꾼 ID) + 번호 — 8초마다 비운다. 경유노선(t · u)은 한 번 받으면 둔다(정류장 목록이 바뀌면 비운다). */
    static final String ARR_KEY = "[afgh][0-9]{1,3}", THRU_KEY = "[tu][0-9]{1,3}";
    /** 꼭 받아야 하는 본문(a · f) — 이웃 · 바꾼 ID · 경유노선은 덤이라 못 받아도 이번 갱신을 버리지 않는다. */
    /** 버스 화면을 완성하려고 엔진과 주고받는 최대 바퀴: 정류장(0) → 도착정보·이웃·경유노선(1) → 바꾼 ID(2) → 좌표로 정류장 다시 찾기(3) → 그 번호 도착정보(4) → 방면 목록(5) → 마무리(6) (+ 공공 API 가 비어 서버 표로 돌아가는 한 바퀴). 3 으로 막아 두면 마지막 그림이 화면에 오르지 못했다. */
    public static final int BUS_ROUNDS = 8;
    /** 남은 주소가 덤(방면 이름용 노선 정류장 목록 r · 경유노선 t·u 0~99)뿐이면 화면은 이미 완성이다 — 그 글자만 나중에 덧붙는다(기다리며 화면을 막지 않는다).
     *  s462 (YJ: 카카오는 바로 뜨는데 우리는 안 뜬다): 경유노선(t·u)도 덤이다 — 예전엔 r 만 덤으로 쳐서, 느린 경유노선 하나(최대 20초)가 캐시 화면 위의 새 도착정보를 붙잡았다.
     *  좌표로 다시 찾은 정류장 목록(t·u 100번 이상)은 곧 도착정보로 이어지므로 덤이 아니다. */
    public boolean needOptionalOnly() {
        if (busNeed.isEmpty()) return false;
        for (String[] n : busNeed) if (n == null || !optionalKey(n[0])) return false;
        return true;
    }
    public static boolean optionalKey(String k) { return k != null && (k.matches("r[0-9]{1,3}") || k.matches("[tu][0-9]{1,2}")); }
    public static boolean coreKey(String k) { return k != null && k.matches("[af][0-9]{1,3}"); }
    // ── TAGO 줄의 "→ ○○방향"(웹 _fetchBusNextStop): 엔진이 노선 경유 정류장 목록(큰 본문 · 열쇠 r+번호)에서 이름만 뽑아 info.nx 로 돌려준다 → 이름만 저장해 두었다가 다음 요청에 실어 보낸다(큰 본문은 기기에 두지 않는다).
    static final String K_BNX = "bnx"; static final int NX_CAP = 400;
    private final LinkedHashMap<String, String> nxMap = new LinkedHashMap<String, String>();
    private boolean nxLoaded;
    private void nxLoad() {
        if (nxLoaded) return;
        nxLoaded = true;
        String raw = st.get(K_BNX, "");
        if (raw.length() == 0 || raw.length() > 60000) return;
        try { Object o = ScreenCore.parse(raw); if (o instanceof Map) for (Map.Entry<String, Object> e : ((Map<String, Object>) o).entrySet()) if (e.getValue() instanceof String && nxMap.size() < NX_CAP) nxMap.put(e.getKey(), (String) e.getValue()); } catch (Exception e) { /* 망가진 값은 버린다 */ }
    }
    /** 방면 이름 표를 요청에 실을 JSON({"정류장id|노선id":"이름"}). 빈 이름(이번엔 못 알아냄)은 이번 실행 동안만 쥔다. */
    String nxJson() {
        nxLoad();
        StringBuilder b = new StringBuilder("{");
        boolean first = true;
        for (Map.Entry<String, String> e : nxMap.entrySet()) { if (!first) b.append(','); first = false; b.append(ShellCore.q(e.getKey())).append(':').append(ShellCore.q(e.getValue())); }
        return b.append('}').toString();
    }
    private void nxTake(Map<String, Object> m) {
        nxLoad();
        for (Map.Entry<String, Object> e : m.entrySet()) {
            if (!(e.getValue() instanceof String) || e.getKey().length() > 80 || ((String) e.getValue()).length() > 40) continue;
            nxMap.remove(e.getKey()); nxMap.put(e.getKey(), (String) e.getValue());
        }
        java.util.Iterator<String> it = nxMap.keySet().iterator();
        while (nxMap.size() > NX_CAP && it.hasNext()) { it.next(); it.remove(); }
        StringBuilder b = new StringBuilder("{");
        boolean first = true;
        for (Map.Entry<String, String> e : nxMap.entrySet()) { if (e.getValue().length() == 0) continue; if (!first) b.append(','); first = false; b.append(ShellCore.q(e.getKey())).append(':').append(ShellCore.q(e.getValue())); }
        st.put(K_BNX, b.append('}').toString());
    }
    final Map<String, String> busRes = new LinkedHashMap<String, String>();
    public final List<String[]> busNeed = new ArrayList<String[]>();           // [k, 주소]
    /** 서버가 정류장·도착정보를 한 번에 받아 준 적이 있다(그러면 갱신도 서버에 한 번에 맡긴다) · 이번 응답에서 서버가 못 받은 도착정보 수. */
    public boolean svServer; public int svFail;
    /** 서버가 도착정보를 기다리는 시간(ms): 처음 그릴 때는 짧게(정류장부터 먼저 보이고 도착정보는 이어서), 조용한 갱신은 넉넉히. */
    public int svb = 300;
    /** true 면 이 상태기가 실제 화면의 것이다(미리 받기용 유령 상태기는 false) — 위치 칸을 기기 저장소(ShellCore.K_BUSCELL)에 적어 화면 캐시 열쇠가 따라가게 한다. */
    public boolean primary;
    public void setBusLoc(double la, double lo) { busLL = new double[] { la, lo }; busRes.clear(); busNeed.clear(); busSel = -1; stopsSaved = false; stopsFresh = false; if (primary) st.put(ShellCore.K_BUSCELL, cellKey()); loadStopsCache(); }
    /** s383: 새로고침으로 위치를 잡은 직후 true — 정류장 목록을 보관본(기기 · 서버 캐시) 없이 공공 API 에서 새로 받는다(원하는 정류장이 안 나온다는 제보). */
    public boolean stopsFresh;
    /** 새로고침(아래로 당기기 · 🔄 · 📍): 새로 확인한 위치로 바꾸고 정류장 목록도 보관본 없이 다시 조회한다(s383 — 보관본·서버 캐시를 건너뛴다). 처음 켤 때·탭 전환은 보관본을 써 빠르게 뜬다. */
    public void setBusLocFresh(double la, double lo) {
        busPin = null;                                                                        // 내 위치로 돌아간다(지도를 꾹 눌러 고른 곳은 버린다)
        long now = System.currentTimeMillis();
        String cell = cellOf(la, lo);
        if (cell.equals(freshCell) && now - freshAt < FRESH_GAP_MS) { setBusLoc(la, lo); return; }          // 공공 API 보호: 같은 칸을 1분 안에 또 새로고침하면 방금 새로 받아 둔 보관본을 쓴다
        freshCell = cell; freshAt = now;
        setBusLoc(la, lo); busRes.clear(); stopsSaved = false; stopsT = 0; stopsFresh = true;
    }
    private static final long FRESH_GAP_MS = 60000L;
    /** s451: 지도를 2초 꾹 눌러 고른 곳(위도, 경도) — 있으면 엔진이 그 주변 100m 정류장을 찾는다. 앱을 끄면 사라지고, 내 위치(새로고침 · 📍)를 누르면 버린다. 이 동안은 정류장 목록 · 뼈대를 기기에 두지 않는다. */
    public double[] busPin;
    /** 꾹 누르기 행동(mp.lp.<위도>_<경도>)의 좌표를 받아 고른 곳으로 둔다. 좌표가 이상하면 false. */
    public boolean holdAt(String t) {
        try {
            int u = t == null ? -1 : t.indexOf('_');
            if (u < 1) return false;
            double la = Double.parseDouble(t.substring(0, u)), lo = Double.parseDouble(t.substring(u + 1));
            if (!(Math.abs(la) <= 85.0) || !(Math.abs(lo) <= 180.0)) return false;
            busPin = new double[] { la, lo };
            busRes.clear(); busNeed.clear(); busSel = -1; stopsSaved = true; stopsT = 0; stopsFresh = true;           // 보관본 없이 새로 · 저장도 하지 않는다
            if (primary) st.put(ShellCore.K_BUSCELL, cellKey());
            toast = "고른 곳 주변 100m 정류장을 찾는 중...";
            return true;
        } catch (NumberFormatException e) { return false; }
    }
    /** 화면 캐시 열쇠에 쓰는 칸 — 고른 곳이 있으면 그곳(내 위치 칸의 화면과 섞이지 않게 bsp_ 로 따로). */
    private String cellKey() { return busPin != null ? "bsp_" + Math.round(busPin[0] * 1000.0) + "_" + Math.round(busPin[1] * 1000.0) : stopsKey(); }
    private static String freshCell = ""; private static long freshAt;
    /** 즐겨찾기 새로고침도 현재 위치를 다시 확인해야 한다 — mp.rf 가 켜 두고, 껍데기가 한 번 읽는다. */
    private boolean refLoc;
    public boolean takeRefLoc() { boolean r = refLoc; refLoc = false; return r; }
    /** 두 위치 칸(cellOf)이 서로 이웃인가 — 칸 번호 차이가 위 · 경도 모두 n 칸(칸 하나 약 110m) 이하. 실내 GPS 가 조금 흔들려 칸이 바뀌어도 같은 동네로 본다(s289). 칸 이름이 아니면 false. */
    public static boolean cellsNear(String a, String b, int n) {
        long[] x = cellIx(a), y = cellIx(b);
        return x != null && y != null && Math.abs(x[0] - y[0]) <= n && Math.abs(x[1] - y[1]) <= n;
    }
    private static long[] cellIx(String c) {
        if (c == null || !c.startsWith("bsc_")) return null;
        int u = c.indexOf('_', 4);
        if (u < 0) return null;
        try { return new long[] { Long.parseLong(c.substring(4, u)), Long.parseLong(c.substring(u + 1)) }; } catch (NumberFormatException e) { return null; }
    }
    public static String cellOf(double la, double lo) { return "bsc_" + Math.round(la * 1000.0) + "_" + Math.round(lo * 1000.0); }
    // ── 주변 정류장 목록(tp · gg · tn · d1)은 거의 안 바뀐다 — 같은 곳(약 110m 칸)이면 기기에 24시간 두고 바로 쓴다(SWR: 도착정보만 새로). 도착정보(a · f)는 절대 두지 않는다.
    private static final int STOPS_V = 3;                                                          // s451 · s458: 정류장 목록 보관본 버전 — 옛 보관본(역 출구 정류장이 빠진 채 72시간 남던 것 · 우리 정류장 표 없이 TAGO 만으로 저장된 것)은 버린다
    private static final long STOPS_TTL_MS = 72L * 3600L * 1000L;
    private boolean stopsSaved;
    private boolean stopsNoKeep;                                                                // s458: 엔진이 알려 준 값(info.bus.nc) — 앱은 판단하지 않고 따른다
    /** 지금 위치가 속한 정류장 칸(약 110m) 이름 — 정류장 뼈대를 그 칸 것만 쓰게 하는 열쇠(위치를 모르면 빈 글). */
    public String stopsCell() { return stopsKey(); }
    private String stopsKey() { return busLL == null || busPin != null ? "" : cellOf(busLL[0], busLL[1]); }          // 고른 곳(busPin)이 있는 동안은 내 위치 칸의 보관본 · 뼈대를 쓰지도 쓰지도 않는다
    private long stopsT;                                                                        // 이웃 칸에서 빌려 온 보관본의 원래 저장 시각(0 = 빌린 게 아니다) — 되저장해도 신선해지지 않게 한다
    private static final long STOPS_NEAR_TTL_MS = 72L * 3600L * 1000L;                       // 이웃 칸 보관본은 더 길게(정류장 목록은 며칠 안 바뀐다) — 첫 화면을 비우지 않는 것이 목적
    @SuppressWarnings("unchecked")
    private Map<String, Object> readStops(String key, long ttl) {
        try {
            String raw = st.get(key, "");
            if (raw.length() == 0) return null;
            Object o = ScreenCore.parse(raw);
            if (!(o instanceof Map)) return null;
            Map<String, Object> m = (Map<String, Object>) o;
            if (!(m.get("v") instanceof Double) || ((Double) m.get("v")).intValue() != STOPS_V) return null;          // 버전이 다르면(옛 보관본) 쓰지 않는다
            if (!(m.get("t") instanceof Double) || System.currentTimeMillis() - ((Double) m.get("t")).longValue() > ttl || !(m.get("r") instanceof Map)) return null;
            return m;
        } catch (Exception e) { return null; }
    }
    @SuppressWarnings("unchecked")
    private void loadStopsCache() {
        stopsT = 0;
        String k = stopsKey();
        if (k.length() == 0) return;
        Map<String, Object> m = readStops(k, STOPS_TTL_MS);
        boolean exact = m != null;
        if (m == null) {                                                                        // 같은 칸에 없으면 이웃 칸(위·경도 1칸 이내, 약 110m) 보관본 — 실내 GPS 가 흔들리거나 마지막 위치로 켜져 칸이 달라져도 첫 화면이 비지 않게
            String idx = st.get("bsc_idx", "");
            String[] ids = idx.length() == 0 ? new String[0] : idx.split(",");
            for (int i = ids.length - 1; i >= 0 && m == null; i--)
                if (!ids[i].equals(k) && cellsNear(ids[i], k, 1)) m = readStops(ids[i], STOPS_NEAR_TTL_MS);
        }
        if (m == null) return;
        for (Map.Entry<String, Object> e : ((Map<String, Object>) m.get("r")).entrySet())
            if (e.getKey().matches("tp|gg|tn|d1") && e.getValue() instanceof String) busRes.put(e.getKey(), (String) e.getValue());
        if (exact) stopsSaved = true;                                                           // 방금 읽은 것을 다시 쓰지 않는다
        else stopsT = ((Double) m.get("t")).longValue();                                        // 이웃 칸 것은 이 칸에도 적어 두되 원래 시각 그대로
    }
    /** 정류장 목록을 다 받았다 — 이 자리 칸에 보관한다(처음 한 번). 호출하는 쪽이 정류장이 있는 화면일 때만 부른다. */
    public int stopCount() { return stopJson.size(); }
    /** 지금 목록의 정류장 열쇠(id) 묶음 — 위치가 바뀌어도 같은 정류장들이면 같다(거리는 넣지 않는다). */
    public String stopSig() {
        StringBuilder b = new StringBuilder();
        java.util.regex.Pattern p = java.util.regex.Pattern.compile("\"id\"\\s*:\\s*\"([^\"]*)\"");
        for (String sj : stopJson) { java.util.regex.Matcher m = p.matcher(sj); b.append(m.find() ? m.group(1) : sj.hashCode()).append('|'); }
        return b.toString();
    }
    public boolean saveStopsCache() {
        if (!VW_NEAR.equals(busView()) || stopJson.isEmpty()) return false;
        String k = stopsKey();
        if (k.length() == 0 || stopsSaved) return false;
        StringBuilder b = new StringBuilder("{\"v\":").append(STOPS_V).append(",\"t\":").append(stopsT > 0 ? stopsT : System.currentTimeMillis()).append(",\"r\":{");
        boolean first = true; int total = 0;
        for (String key : new String[] { "tp", "gg", "tn", "d1" }) {
            String v = busRes.get(key);
            if (v == null) continue;
            total += v.length();
            if (!first) b.append(','); first = false;
            b.append(ShellCore.q(key)).append(':').append(ShellCore.q(v));
        }
        if (first || total > 200000) return false;
        if (stopsNoKeep) return false;                                                           // s458: 엔진이 '이 목록은 보관하지 말 것'(info.bus.nc — 우리 정류장 표를 못 받아 역 출구가 빠졌을 수 있다)이라고 했다 — 다음에 다시 받는다
        b.append("}}");
        String idx = st.get("bsc_idx", "");
        List<String> ids = new ArrayList<String>(java.util.Arrays.asList(idx.length() == 0 ? new String[0] : idx.split(",")));
        ids.remove(k); ids.add(k);
        while (ids.size() > 4) st.put(ids.remove(0), "");                                         // 최근 4곳만
        st.put(k, b.toString());
        StringBuilder ix = new StringBuilder();
        for (String id : ids) { if (ix.length() > 0) ix.append(','); ix.append(id); }
        st.put("bsc_idx", ix.toString());
        stopsSaved = true;
        return true;
    }
    /** 주변 정류장 / 즐겨찾기 (웹 _busViewMode). 저장소에 두어 캐시 열쇠가 알아본다. */
    public String busView() { return VW_FAV.equals(st.get(K_BUSVW, VW_NEAR)) ? VW_FAV : VW_NEAR; }
    public boolean busFailShow;                                  // 자동 다시 받기를 다 썼는데도 못 받은 정류장은 '정보 불러오기 실패 · 다시 시도 ›' 로 그리라고 엔진에 알린다(웹 .kbus-err-row)
    public int busSel = -1;                                      // 지도·카드에서 고른 정류장 번호(엔진이 핀·카드 강조를 정한다)
    final java.util.Map<Integer, List<String[]>> rts = new java.util.HashMap<Integer, List<String[]>>();       // 정류장 번호 → 줄마다 [노선 id, 번호, 종류] (엔진이 알려 준다)
    final List<String> stopJson = new ArrayList<String>();       // 엔진이 알려 준 현재 목록(info.stops)의 정류장 값 — 즐겨찾기로 저장할 때 그대로 쓴다
    public String toast = "", aliasKey = "", aliasName = "", aliasCur = "";
    private String favRaw() { String f = st.get(K_BUSFAV, "[]"); return f.startsWith("[") && f.length() < 30000 ? f : "[]"; }
    private String ordRaw() { String f = st.get(K_BUSORD, "[]"); return f.startsWith("[") && f.length() < 6000 ? f : "[]"; }
    private String alRaw() { String f = st.get(K_BUSAL, "{}"); return f.startsWith("{") && f.length() < 12000 ? f : "{}"; }
    /** 30초 자동 새로고침: 정류장 목록(tp·gg·tn·d1)은 두고 도착정보(a0.. · f0..)만 비워 엔진이 다시 받아 오게 한다. */
    private long arrAt;       // 도착정보(a·f)를 마지막으로 받은 시각 — 엔진이 이 값으로 다시 그린 화면의 초는 그만큼 이미 흐른 것
    public long arrAge() { return arrAt > 0L ? Math.max(0L, System.currentTimeMillis() - arrAt) : 0L; }
    private final java.util.HashMap<String, String> arrStash = new java.util.HashMap<String, String>();
    private long arrStashAt;
    /** 8초 갱신을 시작한다: 보던 도착정보는 따로 챙겨 두고 비운다(새로 받기가 실패하면 restoreArrivals 로 되돌린다 — 비어 버린 채 남아 "도착정보 없음"이 되지 않게). */
    public void dropArrivals() {
        if (arrStash.isEmpty()) {
            for (Map.Entry<String, String> e : busRes.entrySet()) if (e.getKey().matches(ARR_KEY)) arrStash.put(e.getKey(), e.getValue());
            arrStashAt = arrAt;
        }
        arrAt = 0L;
        java.util.Iterator<String> it = busRes.keySet().iterator(); while (it.hasNext()) { if (it.next().matches(ARR_KEY)) it.remove(); }
        busNeed.clear();
    }
    /** 보여 줄 옛 화면이 없는 처음 그리기(콜드 스타트 · 뼈대에서 시작): 옛 도착정보는 엔진에 넣지 않는다 — 옛 숫자가 화면에 올라오지 않게(정류장 목록 tp·gg·tn·d1 은 그대로). */
    public void clearArrivals() {
        arrAt = 0L; arrStash.clear(); busNeed.clear();
        java.util.Iterator<String> it = busRes.keySet().iterator(); while (it.hasNext()) { if (it.next().matches(ARR_KEY)) it.remove(); }
    }
    /** 새로 못 받은 도착정보(a · f)만 갱신 전에 보던 값으로 채운다 — 채운 개수. */
    public int fillFromStash() { int c = 0; for (Map.Entry<String, String> e : arrStash.entrySet()) if (!busRes.containsKey(e.getKey())) { busRes.put(e.getKey(), e.getValue()); c++; } return c; }
    public void restoreArrivals() { if (!arrStash.isEmpty()) { busRes.putAll(arrStash); arrAt = arrStashAt; arrStash.clear(); } busNeed.clear(); }
    public void commitArrivals() { arrStash.clear(); }
    // s505 (YJ: 한 번 받은 도착정보는 그대로 쓰고 다른 탭을 다녀와도 시간만 줄어들면 된다 · 약 5분 뒤 다시 받아도 된다): 버스 → 지하철로 바꿀 때 버스 글(정류장 · 도착정보)을 따로 들고 있다가
    //   곧 버스로 돌아오면 그대로 되살린다(앱이 받은 지 5분 안인지 본다). 그 사이 주변 ↔ 즐겨찾기를 바꿨으면 쓰지 않는다.
    private final java.util.HashMap<String, String> busKeep = new java.util.HashMap<String, String>();
    private long busKeepArrAt;
    private String busKeepVw = "";
    public boolean restoreBusKeep() {
        boolean ok = !busKeep.isEmpty() && "bus".equals(mode()) && busKeepVw.equals(busView()) && busRes.isEmpty();
        if (ok) { busRes.putAll(busKeep); arrAt = busKeepArrAt; busNeed.clear(); }
        busKeep.clear();
        return ok;
    }
    /** 되살린 버스 글을 쓰지 않기로 했다 — 예전처럼 빈 채로(새로 받는다). */
    public void forgetBus() { busRes.clear(); busNeed.clear(); arrAt = 0L; }
    /** s362: 받았지만 비어 있는(공공 API 가 '버스 없음'을 준) 본문 도착정보(a · f) 주소 수. 통신 실패(빈 본문)와 달리 지금까지는 아무도 다시 받지 않아 "도착정보 없음"이 탭을 떠났다 돌아올 때까지 남았다. */
    public int emptyArrCount() {
        int n = 0;
        for (Map.Entry<String, String> e : busRes.entrySet()) if (coreKey(e.getKey()) && NetPost.busEmpty(e.getValue())) n++;
        return n;
    }
    // ── 도착정보 미리 받기(투기적 선(先)받기): 엔진이 지난번에 "이 주소들을 받아 와라" 한 도착정보 주소(a0.. · f0..)를 기억해 두었다가, 같은 정류장 목록 · 같은 보기이면
    //    엔진에게 "무엇을 받을까"를 다시 묻지 않고 곧장 받아 한 번에 그리게 한다(엔진 왕복 1회 절약). 주소를 만드는 것은 여전히 엔진 — 앱은 엔진이 준 주소를 되쓸 뿐이다.
    //    정류장 목록 · 보기 · 즐겨찾기가 하나라도 달라졌으면(열쇠가 다르면) 쓰지 않는다 — 다른 정류장의 도착정보가 섞이지 않게.
    private final List<String[]> lastArrNeed = new ArrayList<String[]>();
    private String lastArrSig = "";
    static final String K_BSN = "bsn";
    private String arrSig() {
        StringBuilder b = new StringBuilder(busView()).append('|').append(favRaw().hashCode()).append('|').append(ordRaw().hashCode()).append('|').append(stopsKey());
        for (String k : new String[] { "tp", "gg", "tn", "d1" }) { String v = busRes.get(k); b.append('|').append(v == null ? -1 : v.length()).append(':').append(v == null ? 0 : v.hashCode()); }
        return b.toString();
    }
    /** 엔진이 받아 오라고 한 목록 중 도착정보(a · f) 주소만 기억한다(기기에도 보관 — 앱을 껐다 켜도 첫 갱신이 빠르다). */
    public void rememberNeed(List<String[]> need) {
        List<String[]> keep = new ArrayList<String[]>();
        for (String[] n : need) if (n != null && n.length == 2 && n[0].matches(ARR_KEY) && n[1].length() > 0 && n[1].length() < 600 && n[1].indexOf('\t') < 0 && n[1].indexOf('\n') < 0) keep.add(n);
        boolean core = false;
        for (String[] n : keep) if (coreKey(n[0])) core = true;
        if (!core) return;                                                                      // 바꾼 ID 만 다시 받은 바퀴는 기억하지 않는다 — 본문 주소 전체를 가진 지난 목록을 덮지 않게
        lastArrNeed.clear(); lastArrNeed.addAll(keep); lastArrSig = arrSig();
        saveNeed();
    }
    private void saveNeed() {
        StringBuilder o = new StringBuilder().append(lastArrSig.hashCode());
        for (String[] n : lastArrNeed) o.append('\n').append(n[0]).append('\t').append(n[1]);
        if (o.length() < 20000) st.put(K_BSN, o.toString());
    }
    /**
     * 주변 정류장 카드를 끌어서 순서를 바꿨다(웹 _busPersistDomOrder · busNearOrder). keys = 새 순서의 정류장 열쇠, perm[j] = 새 j 번째 카드가 옛 화면에서 몇 번째였나.
     * 열쇠 목록은 기기에 저장해 다음 요청에 실어 보낸다(엔진이 그 순서로 그린다). 이미 받아 둔 도착정보(a0 ·a1 …)와 미리 받기 주소는 번호가 바뀐 만큼 옮겨 두어, 다시 받는 동안 비어 보이지 않게 한다.
     * @return 저장했으면 true(모양이 이상하면 아무것도 바꾸지 않는다)
     */
    public boolean reorderNear(String[] keys, int[] perm) {
        if (keys == null || perm == null || keys.length != perm.length || keys.length < 2 || keys.length > 40) return false;
        boolean[] seen = new boolean[perm.length];
        for (int i = 0; i < perm.length; i++) { if (perm[i] < 0 || perm[i] >= perm.length || seen[perm[i]] || keys[i] == null || keys[i].length() == 0 || keys[i].length() > 64) return false; seen[perm[i]] = true; }
        StringBuilder o = new StringBuilder("[");
        for (int i = 0; i < keys.length; i++) { if (i > 0) o.append(','); o.append(ShellCore.q(keys[i])); }
        st.put(K_BUSORD, o.append(']').toString());
        permuteArr(busRes, perm); permuteArr(arrStash, perm);
        arrKeyAt.clear();
        if (!lastArrNeed.isEmpty()) {
            String[] old = new String[perm.length];
            List<String[]> rest = new ArrayList<String[]>();
            for (String[] n : lastArrNeed) { int ix = n[0].matches("a[0-9]{1,3}") ? Integer.parseInt(n[0].substring(1)) : -1; if (ix >= 0 && ix < old.length) old[ix] = n[1]; else if (!n[0].startsWith("g")) rest.add(n); }          // g(이웃 · 바꾼 ID)는 번호가 정류장 순서에 묶여 있어 버린다(다음에 엔진이 다시 정한다)
            lastArrNeed.clear();
            for (int j = 0; j < perm.length; j++) if (old[perm[j]] != null) lastArrNeed.add(new String[] { "a" + j, old[perm[j]] });
            lastArrNeed.addAll(rest);
            lastArrSig = arrSig(); saveNeed();
        }
        busSel = -1; busNeed.clear();
        return true;
    }
    private static void permuteArr(Map<String, String> m, int[] perm) {
        permuteKeys(m, perm, "a", 1); permuteKeys(m, perm, "t", 1); permuteKeys(m, perm, "g", 4);       // 이웃 · 바꾼 ID(g)는 정류장마다 4칸(4i+j)
    }
    private static void permuteKeys(Map<String, String> m, int[] perm, String pre, int stride) {
        String[][] old = new String[perm.length][stride];
        for (int i = 0; i < perm.length; i++) for (int q = 0; q < stride; q++) old[i][q] = m.get(pre + (i * stride + q));
        for (int j = 0; j < perm.length; j++) for (int q = 0; q < stride; q++) { String v = old[perm[j]][q]; if (v != null) m.put(pre + (j * stride + q), v); else m.remove(pre + (j * stride + q)); }
    }
    /** 지금 상태에서 바로 받아도 되는 도착정보 주소들([k, 주소]) — 없으면 빈 목록(평소처럼 엔진에게 묻는다). */
    public List<String[]> speculativeNeed() {
        if (busLL == null) return new ArrayList<String[]>();
        if (lastArrNeed.isEmpty()) {
            String raw = st.get(K_BSN, "");
            if (raw.length() > 0) {
                String[] ln = raw.split("\n");
                if (ln.length >= 2 && ln[0].equals(String.valueOf(arrSig().hashCode()))) {
                    for (int i = 1; i < ln.length; i++) { String[] kv = ln[i].split("\t", 2); if (kv.length == 2 && kv[0].matches(ARR_KEY) && kv[1].length() > 0) lastArrNeed.add(kv); }
                    lastArrSig = arrSig();
                }
            }
        }
        if (lastArrNeed.isEmpty() || !lastArrSig.equals(arrSig())) return new ArrayList<String[]>();
        return new ArrayList<String[]>(lastArrNeed);
    }
    // 한 정류장 응답이 잠깐 비어 와도(공공 API 의 일시 빈 응답 · 연달아 부른 제한) 보던 줄이 "도착정보 없음"으로 사라지지 않게:
    // 새 응답에 도착 값이 하나도 없고 45초 안에 받은 값이 있으면 보던 값을 그대로 둔다(그 시각도 새로 치지 않는다).
    static final long KEEP_OLD_MS = 45000L;
    private final java.util.HashMap<String, Long> arrKeyAt = new java.util.HashMap<String, Long>();
    public static boolean hasArr(String b) {
        return b != null && b.length() > 20 && (b.contains("arrtime") || b.contains("arrTime") || b.contains("traTime") || b.contains("arrmsg") || b.contains("predictTime"));
    }
    private static final java.util.regex.Pattern ARR_SEC = java.util.regex.Pattern.compile("\"(?:arrtime|arrTime|traTime\\d?)\"\\s*:\\s*\"?(\\d{1,5})");
    /** 도착정보 본문에서 가장 빨리 오는 차의 남은 초(없거나 읽지 못하면 -1). */
    public static int minArrSec(String b) {
        if (b == null) return -1;
        java.util.regex.Matcher m = ARR_SEC.matcher(b); int best = -1;
        while (m.find()) { int v = Integer.parseInt(m.group(1)); if (best < 0 || v < best) best = v; }
        return best;
    }
    /** s454 (YJ: 1분 남았다는데 버스는 이미 지나갔다): 새 응답이 비었을 때 보던 값을 두는 것은 잠깐의 빈 응답을 위한 것이다 — 그 값에서 가장 빨리 오던 차가 이미 30초 안(또는 지나감)이면 두지 않는다. */
    static boolean keepOldOk(String old, long ageMs) {
        int s = minArrSec(old);
        return s < 0 || s - ageMs / 1000L > 30L;
    }
    public void addBusRes(String k, String body) {
        if (k != null && body != null && body.length() > 0 && k.matches("tp|gg|tn|d1")) stopsT = 0;      // 서버가 새 정류장 목록을 줬다 — 빌려 온 시각은 버린다
        boolean arr = k != null && k.matches(ARR_KEY);
        if (arr) {
            long now = System.currentTimeMillis();
            if (hasArr(body)) arrKeyAt.put(k, now);
            else {
                Long at = arrKeyAt.get(k); String old = arrStash.get(k);
                if (old != null && at != null && now - at < KEEP_OLD_MS && hasArr(old) && keepOldOk(old, now - at)) { busRes.put(k, old); return; }
                if (body == null || body.length() == 0) { busRes.remove(k); return; }      // 못 받은 정류장(빈 본문 = 통신 실패)은 '없음'이 아니라 아직 못 받은 것으로 둔다 — 엔진이 '불러오는 중'으로 그리고 곧 다시 받는다(받았는데 버스가 없으면 본문은 비어 있지 않다)
            }
            arrAt = now;
        }
        if (k != null && k.matches(THRU_KEY) && (body == null || body.length() == 0)) { busRes.remove(k); return; }      // 못 받은 경유노선은 없음이 아니라 아직 못 받은 것 — 엔진이 다음에 다시 부탁한다
        if (k != null && k.matches("tp|gg|tn|d1") && body != null && !body.equals(busRes.get(k))) { java.util.Iterator<String> ti = busRes.keySet().iterator(); while (ti.hasNext()) if (ti.next().matches(THRU_KEY)) ti.remove(); }      // 정류장 목록이 달라졌다 — 번호가 다른 정류장을 가리킬 수 있으니 경유노선을 비운다
        if (k != null && k.matches("[a-z][a-z0-9]{0,3}")) busRes.put(k, body == null ? "" : (body.length() > 120000 ? body.substring(0, 120000) : body)); }
    /** 엔진이 준 주소를 공공 API 프록시 주소로 바꾼다 — /tago 는 route-v2 가 아니라 웹과 같은 버스 전용 프록시(gildongmu-bus)에 있다(정류장 표 D1 만 gentle-lab). 허용 호스트가 아니면 빈 문자열. */
    public static String busFetchUrl(String u) {
        if (u == null) return "";
        if (u.startsWith(ShellCore.NEWS_BASE + "/bus-stops?") && u.length() < 200 && u.matches("[A-Za-z0-9:/._?=&%-]+")) return u;      // 서버 정류장 표(D1): 프록시 없이 직접
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^https?://(apis\\.data\\.go\\.kr|ws\\.bus\\.go\\.kr)/").matcher(u);
        if (!m.find()) return "";
        try { return ShellCore.BUS_BASE + "/tago?url=" + java.net.URLEncoder.encode(u, "UTF-8"); } catch (java.io.UnsupportedEncodingException e) { return ""; }
    }

    /** 같은 주소를 route-v2 의 /bus-tago(공공데이터 키 2개)로 보내는 주소 — 공공 API 주소가 아니면 빈 문자열(그땐 두 길로 나누지 않는다). */
    public static String busAltUrl(String u) {
        if (u == null || !u.matches("^https?://(apis\\.data\\.go\\.kr|ws\\.bus\\.go\\.kr)/.*")) return "";
        try { return ShellCore.BASE + "/bus-tago?url=" + java.net.URLEncoder.encode(u, "UTF-8"); } catch (java.io.UnsupportedEncodingException e) { return ""; }
    }
    /** 엔진이 준 주소 하나를 받는다: 도착정보(a·f 번호)는 번호 짝·홀로 두 길에 반반, 그 밖(정류장 목록 등)은 두 길에 동시에. */
    public static NetPost.Res busGet(String key, String raw, double firstMs, double retryMs) {
        String u = busFetchUrl(raw);
        if (u.length() == 0) return null;
        String alt = busAltUrl(raw);
        boolean arr = key != null && key.matches(ARR_KEY);
        int pref = 0;
        if (arr) { try { pref = Integer.parseInt(key.substring(1)) & 1; } catch (NumberFormatException e) { pref = 0; } }
        if (arr) return NetPost.getBusArr(u, alt, pref, firstMs, retryMs);
        return NetPost.getBus2(u, alt, pref, !arr && alt.length() > 0 && !(key != null && key.endsWith("p")), firstMs, retryMs);
    }

    // ── 화면에서 읽은 것 ──
    public String view = "";                                   // 'metro' | 'list' | 'bus'
    final List<String[]> regionStns = new ArrayList<String[]>();   // 지방 노선 목록의 눌림 번호 → [역, 노선]
    public String findName = "", nearName = "";
    int favMax = 12, aliasMax = 10;                                  // 엔진(info.favp)이 알려 주기 전의 안전 한도 — 글은 엔진이 줄 때만 보인다
    String favTxAdd = "", favTxRm = "", favTxFull = "";

    // ── 역 팝업 / 시간표 ──
    public String stn = "", stnLine = "";
    public String pickName = "", pickLine = ""; public double pickLa, pickLo;
    /** 출발·도착 지정 때 띄울 안내 글 — 엔진이 시트 응답(info.msg)에 실어 준 것. {n} 자리에 이름을 채운다. 엔진이 안 준 동안은 비어 있어 아무것도 띄우지 않는다. */
    public String msgS = "", msgE = "", msgE2 = "", msgSame = "", msgBrS = "", msgBrE = "", msgToStn = "";
    public static String fill(String t, String n) { return t == null ? "" : t.replace("{n}", n == null ? "" : n); }
    public final List<String> ttLines = new ArrayList<String>(), ttDks = new ArrayList<String>(), ttDays = new ArrayList<String>();
    public String ttLine = "", ttDay = "", ttDk = "", ttState = "loading";
    final Map<String, String> ttRes = new LinkedHashMap<String, String>();
    public String needLine = "", needDay = "";
    public int ttSeq = 0;

    // ── 요청 ──
    public String headRequest(int cap, String theme, String q) {
        return "{\"cap\":" + cap + ",\"f\":" + facts("h", theme, q) + "}";
    }
    public String bodyRequest(int cap, String theme) { return bodyRequest(cap, theme, false); }
    /** skel: 정류장 뼈대 요청 — 도착정보(a · f)는 넣지 않고 서버 대신 받기(sv)도 끈다. 엔진이 정류장 카드를 '불러오는 중' 줄로 그려 준다(앱은 그 화면을 그대로 저장해 두었다 그린다). */
    public String bodyRequest(int cap, String theme, boolean skel) {
        String f = facts("b", theme, "");
        if ("bus".equals(mode())) {
            StringBuilder b = new StringBuilder(f.substring(0, f.length() - 1)).append(",\"bus\":{\"vw\":").append(ShellCore.q(busView())).append(",\"sel\":").append(busSel).append(skel ? "" : ",\"sv\":1,\"svb\":" + svb + ",\"svo\":1").append(stopsFresh && !skel ? ",\"nf\":1" : "").append(busFailShow ? ",\"fl\":1" : "").append(",\"fav\":").append(favRaw()).append(",\"nx\":").append(nxJson()).append(",\"al\":").append(alRaw()).append(",\"ord\":").append(ordRaw());
            if (busLL != null) b.append(",\"lat\":").append(busLL[0]).append(",\"lng\":").append(busLL[1]);
            if (busPin != null) b.append(",\"pin\":[").append(busPin[0]).append(',').append(busPin[1]).append(']');          // s451: 꾹 눌러 고른 곳 — 엔진이 그 주변 100m 로 찾는다
            b.append(",\"res\":{");
            boolean first = true;
            for (Map.Entry<String, String> e : busRes.entrySet()) { if (skel && e.getKey().matches(ARR_KEY)) continue; if (!first) b.append(','); first = false; b.append(ShellCore.q(e.getKey())).append(':').append(ShellCore.q(e.getValue())); }
            f = b.append("}}}").toString();
        }
        return "{\"cap\":" + cap + ",\"f\":" + f + "}";
    }
    public String stnRequest(int cap, String theme) {
        return "{\"cap\":" + cap + ",\"f\":{\"part\":\"stn\",\"stn\":" + ShellCore.q(stn) + ",\"sl\":" + ShellCore.q(stnLine) + ",\"reg\":" + ShellCore.q(reg()) + ",\"th\":" + ShellCore.q(theme(theme)) + "}}";
    }
    public String ttRequest(int cap, String theme) { return ttReq(cap, theme, ttState, ttLine, ttDay, ttDk, ttRes); }
    /** 역 팝업이 뜨자마자 미리 받아 둘 첫 시간표 요청(시간표 단추를 누르면 곧바로 같은 요청이 나간다 — 그때는 이미 받아 둔 화면이 바로 쓰인다). */
    public String ttInitRequest(int cap, String theme) { return ttReq(cap, theme, "loading", "", "", "", new LinkedHashMap<String, String>()); }
    private String ttReq(int cap, String theme, String state, String line, String day, String dk, Map<String, String> res) {
        StringBuilder b = new StringBuilder("{\"cap\":").append(cap).append(",\"f\":{\"part\":\"tt\",\"stn\":").append(ShellCore.q(stn)).append(",\"sl\":").append(ShellCore.q(stnLine)).append(",\"reg\":").append(ShellCore.q(reg())).append(",\"th\":").append(ShellCore.q(theme(theme)));
        b.append(",\"tt\":{\"sv\":1,\"st\":").append(ShellCore.q(state)).append(",\"sel\":{\"line\":").append(ShellCore.q(line)).append(",\"day\":").append(ShellCore.q(day)).append(",\"dk\":").append(ShellCore.q(dk)).append("},\"res\":{");
        boolean first = true;
        for (Map.Entry<String, String> e : res.entrySet()) { if (!first) b.append(','); first = false; b.append(ShellCore.q(e.getKey())).append(':').append(e.getValue()); }
        b.append("}}}}");
        return b.toString();
    }
    private static String theme(String t) { return "dark".equals(t) ? "dark" : "pastel"; }
    private String facts(String part, String theme, String q) {
        StringBuilder b = new StringBuilder("{\"part\":").append(ShellCore.q(part)).append(",\"mode\":").append(ShellCore.q(mode())).append(",\"reg\":").append(ShellCore.q(reg()));
        b.append(",\"flt\":").append(ShellCore.q(flt())).append(",\"th\":").append(ShellCore.q(theme(theme)));
        if (q != null && q.length() > 0) b.append(",\"q\":").append(ShellCore.q(q));
        if (gps != null) b.append(",\"gps\":[").append(gps[0]).append(',').append(gps[1]).append(']');
        return b.append('}').toString();
    }
    public static String ttUrl() { return ShellCore.BASE + "/next-train"; }
    /** 시간표 묻기 본문: 처음(요일 미정)이면 이 역의 모든 노선을 한 번에, 아니면 고른 노선·요일 하나. */
    public String ttAskBody(long baseMs) {
        StringBuilder b = new StringBuilder("{\"items\":[");
        if (needDay.length() == 0) {
            for (int i = 0; i < ttLines.size() && i < 20; i++) {
                if (i > 0) b.append(',');
                b.append("{\"id\":").append(i).append(",\"op\":\"timetable\",\"line\":").append(ShellCore.q(ttLines.get(i))).append(",\"from\":").append(ShellCore.q(stn)).append(",\"baseMs\":").append(baseMs).append('}');
            }
        } else {
            b.append("{\"id\":0,\"op\":\"timetable\",\"line\":").append(ShellCore.q(needLine)).append(",\"from\":").append(ShellCore.q(stn)).append(",\"day\":").append(ShellCore.q(needDay)).append(",\"baseMs\":").append(baseMs).append('}');
        }
        return b.append("]}").toString();
    }
    /** POST /next-train 응답을 받아 모아 둔다. 처음 묻기면 노선마다 'line|-', 요일을 골랐으면 'line|day'. */
    @SuppressWarnings("unchecked")
    public boolean addTt(String json, int seq) {
        if (seq != ttSeq) return false;
        try {
            Object o = ScreenCore.parse(json);
            Object items = o instanceof Map ? ((Map<String, Object>) o).get("items") : null;
            if (!(items instanceof List)) { ttState = "fail"; return false; }
            boolean first = needDay.length() == 0;
            for (Object x : (List<Object>) items) {
                if (!(x instanceof Map)) continue;
                Map<String, Object> m = (Map<String, Object>) x;
                int id = (int) BoardCore.d(m.get("id"));
                String line = first ? (id >= 0 && id < ttLines.size() ? ttLines.get(id) : "") : needLine;
                if (line.length() == 0) continue;
                ttRes.put(line + "|" + (first ? "-" : needDay), HomeSearchCore.toJson(m));
            }
            ttState = "ok";
            return true;
        } catch (Exception e) { ttState = "fail"; return false; }
    }

    // ── 화면 읽기 ──
    @SuppressWarnings("unchecked")
    public void onScreen(String json) {
        try {
            Object o = ScreenCore.parse(json);
            Object i = o instanceof Map ? ((Map<String, Object>) o).get("info") : null;
            if (!(i instanceof Map)) return;
            Map<String, Object> im = (Map<String, Object>) i;
            view = BoardCore.s(im.get("view"), 12);
            regionStns.clear();
            if (im.get("rs") instanceof List) for (Object r : (List<Object>) im.get("rs")) if (r instanceof List && ((List<Object>) r).size() == 2) regionStns.add(new String[] { BoardCore.s(((List<Object>) r).get(0), 40), BoardCore.s(((List<Object>) r).get(1), 30) });
            findName = im.get("find") instanceof Map ? BoardCore.s(((Map<String, Object>) im.get("find")).get("name"), 40) : "";
            busNeed.clear();
            if (im.get("bus") instanceof Map && ((Map<String, Object>) im.get("bus")).get("need") instanceof List)
                for (Object x : (List<Object>) ((Map<String, Object>) im.get("bus")).get("need")) if (x instanceof Map && busNeed.size() < 64) busNeed.add(new String[] { BoardCore.s(((Map<String, Object>) x).get("k"), 4), BoardCore.s(((Map<String, Object>) x).get("url"), 600) });
            svFail = 0;
            { Object nc = im.get("bus") instanceof Map ? ((Map<String, Object>) im.get("bus")).get("nc") : null; stopsNoKeep = nc instanceof Number && ((Number) nc).intValue() != 0; }      // s458
            if (im.get("nx") instanceof Map) nxTake((Map<String, Object>) im.get("nx"));
            { java.util.Iterator<String> ri = busRes.keySet().iterator(); while (ri.hasNext()) if (ri.next().matches("r[0-9]{1,3}")) ri.remove(); }          // 노선 경유 정류장 목록(큰 본문)은 엔진이 이름만 뽑은 뒤 바로 버린다
            if (im.get("bus") instanceof Map && ((Map<String, Object>) im.get("bus")).get("need") instanceof List && !busNeed.isEmpty()) svServer = false;     // 서버가 못 받았다 — 기기가 받는 옛 길로
            if (im.get("bres") instanceof Map) {                                                   // 서버가 정류장·도착정보를 한 번에 받아 줬다 — 받은 본문을 그대로 모아 둔다(다음 갱신·즐겨찾기에 쓴다)
                svServer = true;
                for (Map.Entry<String, Object> e : ((Map<String, Object>) im.get("bres")).entrySet()) if (e.getValue() instanceof String) addBusRes(e.getKey(), (String) e.getValue());
                if (im.get("svf") instanceof Double) svFail = (int) ((Double) im.get("svf")).doubleValue();
            }
            stopJson.clear();
            if (im.get("stops") instanceof List) for (Object x : (List<Object>) im.get("stops")) if (x instanceof Map && stopJson.size() < 40) stopJson.add(HomeSearchCore.toJson(x));
            if (im.get("favp") instanceof Map) {                                                   // 버스 즐겨찾기 규칙(곳 수 · 별명 글자 수 · 안내 글)은 엔진이 정한다
                Map<String, Object> fp = (Map<String, Object>) im.get("favp");
                if (fp.get("max") instanceof Double) favMax = (int) ((Double) fp.get("max")).doubleValue();
                if (fp.get("al") instanceof Double) aliasMax = (int) ((Double) fp.get("al")).doubleValue();
                favTxAdd = BoardCore.s(fp.get("add"), 40); favTxRm = BoardCore.s(fp.get("rm"), 40); favTxFull = BoardCore.s(fp.get("full"), 60);
            }
            nearName = im.get("near") instanceof Map ? BoardCore.s(((Map<String, Object>) im.get("near")).get("name"), 40) : "";
            rts.clear();
            if (im.get("rts") instanceof Map) for (Map.Entry<String, Object> e : ((Map<String, Object>) im.get("rts")).entrySet()) {
                if (!(e.getValue() instanceof List)) continue;
                List<String[]> rl = new ArrayList<String[]>();
                for (Object x : (List<Object>) e.getValue()) if (x instanceof List && ((List<Object>) x).size() >= 3 && rl.size() < 40) { List<Object> xl = (List<Object>) x; rl.add(new String[] { BoardCore.s(xl.get(0), 40), BoardCore.s(xl.get(1), 16), BoardCore.s(xl.get(2), 16) }); }
                try { rts.put(Integer.parseInt(e.getKey()), rl); } catch (NumberFormatException ignored) { }
            }
        } catch (Exception e) { /* 이전 값 유지 */ }
    }
    @SuppressWarnings("unchecked")
    public void onStn(String json) {
        pickName = ""; pickLine = ""; pickLa = 0; pickLo = 0;
        try {
            Object o = ScreenCore.parse(json);
            Object i = o instanceof Map ? ((Map<String, Object>) o).get("info") : null;
            if (!(i instanceof Map)) return;
            Object mg = ((Map<String, Object>) i).get("msg");
            if (mg instanceof Map) { Map<String, Object> mm = (Map<String, Object>) mg; msgS = BoardCore.s(mm.get("s"), 80); msgE = BoardCore.s(mm.get("e"), 80); msgE2 = BoardCore.s(mm.get("e2"), 80); }
            Object p = ((Map<String, Object>) i).get("pick");
            if (p instanceof Map) { Map<String, Object> pm = (Map<String, Object>) p; pickName = BoardCore.s(pm.get("name"), 40); pickLine = BoardCore.s(pm.get("line"), 30); pickLa = BoardCore.d(pm.get("la")); pickLo = BoardCore.d(pm.get("lo")); }
        } catch (Exception e) { /* 비움 */ }
    }
    @SuppressWarnings("unchecked")
    public void onTt(String json) {
        needLine = ""; needDay = ""; ttNeed = false;
        try {
            Object o = ScreenCore.parse(json);
            Object i = o instanceof Map ? ((Map<String, Object>) o).get("info") : null;
            if (!(i instanceof Map)) return;
            Map<String, Object> im = (Map<String, Object>) i;
            ttLines.clear(); ttDks.clear(); ttDays.clear();
            for (String k : new String[] { "lines", "dks", "days" }) if (im.get(k) instanceof List) for (Object x : (List<Object>) im.get(k)) ("lines".equals(k) ? ttLines : "dks".equals(k) ? ttDks : ttDays).add(BoardCore.s(x, 40));
            if (im.get("fill") instanceof Map) {                                                        // 서버(엔진)가 직접 채운 시간표 — 모아 두고 다음 요청에 그대로 다시 보낸다
                for (Map.Entry<String, Object> fe : ((Map<String, Object>) im.get("fill")).entrySet()) if (fe.getKey() != null && fe.getKey().length() <= 40 && fe.getValue() instanceof Map) ttRes.put(fe.getKey(), HomeSearchCore.toJson(fe.getValue()));
                ttState = "ok";
            }
            ttLine = BoardCore.s(im.get("line"), 30); ttDay = BoardCore.s(im.get("day"), 6); ttDk = BoardCore.s(im.get("dk"), 4);
            if (im.get("need") instanceof Map) { ttNeed = true; Map<String, Object> nd = (Map<String, Object>) im.get("need"); needLine = BoardCore.s(nd.get("line"), 30); needDay = BoardCore.s(nd.get("day"), 6); }
        } catch (Exception e) { /* 비움 */ }
    }
    private String ttAsked = "";
    /** 서버가 못 채워 시간표가 비어 있으면(엔진이 info.need 를 남김) 예전처럼 기기가 /next-train 으로 한 번 받는다. 같은 요청을 두 번 묻지 않는다. */
    public boolean ttWantFetch() {
        if (ttState.equals("fail") || !ttNeed) return false;
        String k = ttSeq + "|" + needLine + "|" + needDay;
        if (k.equals(ttAsked)) return false;
        ttAsked = k; return true;
    }
    private boolean ttNeed;
    /** 시간표를 처음 열 때(노선이 정해지기 전) 쓸 노선 목록은 팝업 화면 info.lines 에서. */
    @SuppressWarnings("unchecked")
    public void setLinesFromStn(String json) {
        ttLines.clear();
        try {
            Object o = ScreenCore.parse(json);
            Object i = o instanceof Map ? ((Map<String, Object>) o).get("info") : null;
            if (i instanceof Map && ((Map<String, Object>) i).get("lines") instanceof List) for (Object x : (List<Object>) ((Map<String, Object>) i).get("lines")) ttLines.add(BoardCore.s(x, 30));
        } catch (Exception e) { /* 비움 */ }
    }

    // ── 눌림 ──
    /** 칩: m:bus · m:subway · r:<지역> · f:<호선>. */
    public int cat(String v) {
        if (v == null) return R_NONE;
        if (v.startsWith("m:")) { boolean toSub = "subway".equals(v.substring(2)); if (toSub && "bus".equals(mode()) && !busRes.isEmpty()) { busKeep.clear(); busKeep.putAll(busRes); busKeepArrAt = arrAt; busKeepVw = busView(); } else if (!toSub && !"bus".equals(mode())) { /* 지하철 → 버스: 들고 있던 버스 글은 restoreBusKeep 이 되살린다 */ } else busKeep.clear(); st.put(K_MODE, toSub ? "subway" : "bus"); busRes.clear(); view = "bus".equals(mode()) ? "bus" : ""; return R_RENDER; }          // 새 화면이 올 때까지 노선도 뷰는 내려 둔다
        if (v.startsWith("r:")) { st.put(K_REG, v.substring(2)); st.put(K_FLT, "ALL"); return R_RENDER; }
        if (v.startsWith("f:")) { st.put(K_FLT, v.substring(2)); return R_RENDER; }
        return R_NONE;
    }
    /** 머리·본문 call. fields 는 머리의 입력칸(mq). */
    public int act(String v, Map<String, String> fields) {
        if (v == null) return R_NONE;
        if ("mp.find".equals(v)) { String q = fields == null ? null : fields.get("mq"); return q == null || q.replaceAll("\\s+", "").length() < 2 ? R_NONE : R_FIND; }
        if (v.startsWith("mp.lp.")) return "bus".equals(mode()) && VW_NEAR.equals(busView()) && holdAt(v.substring(6)) ? R_BUS_SEL : R_NONE;          // 지도 2초 꾹 → 그 주변 100m 정류장(좌표는 앱이 붙이고 무엇을 할지는 엔진이 정한다)
        if ("mp.loc".equals(v)) return "bus".equals(mode()) ? R_BUS_LOC : R_LOC;
        if ("mp.vw.near".equals(v) || "mp.vw.fav".equals(v)) { String nv = v.substring(6); if (nv.equals(busView())) return R_NONE; st.put(K_BUSVW, nv); busSel = -1; return R_BUS_VIEW; }
        if ("mp.rt".equals(v)) {                                                                    // 카드의 '다시 시도 ›'(웹 .kbus-retry): 도착정보·경유노선·좌표 보정만 비우고(정류장 목록은 둔다) 다시 받는다
            busFailShow = false; busNeed.clear();
            java.util.Iterator<String> ri = busRes.keySet().iterator();
            while (ri.hasNext()) { String rk = ri.next(); if (rk.matches(ARR_KEY) || rk.matches(THRU_KEY)) ri.remove(); }
            return R_BUS_REF;
        }
        if ("mp.rf".equals(v)) { busSel = -1; if (VW_FAV.equals(busView())) { busRes.clear(); busNeed.clear(); refLoc = true; return R_BUS_REF; } return R_BUS_LOC; }
        if (v.startsWith("mp.pc.") || v.startsWith("mp.pm.")) { int i = idx(v, 6); if (i < 0) return R_NONE; busSel = i; return R_BUS_SEL; }
        if (v.startsWith("mp.fv.")) { int i = idx(v, 6); return i >= 0 && toggleFav(i) ? R_BUS_SEL : R_NONE; }
        if (v.startsWith("mp.al.")) {
            int i = idx(v, 6); if (i < 0) return R_NONE;
            Map<String, Object> sm = stopAt(i); if (sm == null) return R_NONE;
            aliasKey = BoardCore.s(sm.get("id"), 40); aliasName = BoardCore.s(sm.get("nm"), 40);
            aliasCur = aliasMap().get(aliasKey) instanceof String ? (String) aliasMap().get(aliasKey) : "";
            return aliasKey.length() > 0 ? R_ALIAS : R_NONE;
        }
        if (v.startsWith("br.")) return openRoute(v);
        if (v.startsWith("mr.")) {
            try { int i = Integer.parseInt(v.substring(3)); if (i >= 0 && i < regionStns.size()) { stn = regionStns.get(i)[0]; stnLine = regionStns.get(i)[1]; return R_STN; } } catch (NumberFormatException e) { /* 무시 */ }
        }
        return R_NONE;
    }
    private int idx(String v, int from) { try { int i = Integer.parseInt(v.substring(from)); return i >= 0 && i < stopJson.size() ? i : -1; } catch (NumberFormatException e) { return -1; } }
    @SuppressWarnings("unchecked")
    private Map<String, Object> stopAt(int i) {
        try { Object o = ScreenCore.parse(stopJson.get(i)); return o instanceof Map ? (Map<String, Object>) o : null; } catch (Exception e) { return null; }
    }
    @SuppressWarnings("unchecked")
    private Map<String, Object> aliasMap() {
        try { Object o = ScreenCore.parse(alRaw()); return o instanceof Map ? (Map<String, Object>) o : new LinkedHashMap<String, Object>(); } catch (Exception e) { return new LinkedHashMap<String, Object>(); }
    }
    @SuppressWarnings("unchecked")
    private List<Object> favList() {
        try { Object o = ScreenCore.parse(favRaw()); return o instanceof List ? (List<Object>) o : new ArrayList<Object>(); } catch (Exception e) { return new ArrayList<Object>(); }
    }
    /** 별(주변) 또는 ×(즐겨찾기)를 눌렀다 — 웹 toggleFavBusStop. 곳 수 · 알림 글은 엔진이 알려 준 값(info.favp). 알림 글은 toast. */
    @SuppressWarnings("unchecked")
    private boolean toggleFav(int i) {
        Map<String, Object> sm = stopAt(i);
        if (sm == null) return false;
        String id = BoardCore.s(sm.get("id"), 40);
        if (id.length() == 0) return false;
        List<Object> fl = favList();
        int at = -1;
        for (int k = 0; k < fl.size(); k++) if (fl.get(k) instanceof Map && id.equals(BoardCore.s(((Map<String, Object>) fl.get(k)).get("id"), 40))) { at = k; break; }
        if (at >= 0) { fl.remove(at); toast = favTxRm; }
        else {
            if (fl.size() >= favMax) { toast = favTxFull; return false; }
            fl.add(sm); toast = favTxAdd;
        }
        st.put(K_BUSFAV, HomeSearchCore.toJson(fl));
        return true;
    }
    /** 별명 저장(빈 글이면 지움). 웹 _busEditAlias. */
    @SuppressWarnings("unchecked")
    public void setAlias(String key, String text) {
        if (key == null || key.length() == 0) return;
        Map<String, Object> am = aliasMap();
        String t = text == null ? "" : text.trim();
        if (t.length() > aliasMax) t = t.substring(0, aliasMax);
        if (t.length() == 0) am.remove(key); else am.put(key, t);
        st.put(K_BUSAL, HomeSearchCore.toJson(am));
    }


    // ═════════════ 노선 상세(웹 openBusRoute · _loadBusRouteData): 어느 정류장에서 눌렀는지 + 받은 본문. 계산·문구·배치는 모두 엔진(part:'br') ═════════════
    public String brRid = "", brNo = "", brTp = "", brSrc = "", brO = "", brStnJson = "", brVia = "", brCc = "";
    public int brSel = -1, brSeq = 0;
    public String pkName = "", pkId = "";                              // 출발지로 정한 정류장(없으면 빈 글)
    public double[] brMe = null;
    final Map<String, String> brRes = new LinkedHashMap<String, String>();
    public final List<String[]> brNeed = new ArrayList<String[]>();   // [k, 주소]
    public final List<String[]> brStn = new ArrayList<String[]>();    // [순번, id, 이름, 번호, 위도, 경도, 방향]
    public boolean brKnown;                                            // 위치 응답을 제대로 받았다
    public String brSt = "";

    private int openRoute(String v) {
        String[] pr = v.split("\\.");
        if (pr.length != 3 || pr[1].equals("p") ) return brAct(v);
        int si, ri;
        try { si = Integer.parseInt(pr[1]); ri = Integer.parseInt(pr[2]); } catch (NumberFormatException e) { return brAct(v); }
        List<String[]> rl = rts.get(si);
        Map<String, Object> sm = si >= 0 && si < stopJson.size() ? stopAt(si) : null;
        if (rl == null || ri < 0 || ri >= rl.size() || sm == null || rl.get(ri)[0].length() == 0) return R_NONE;
        String[] r = rl.get(ri);
        String id = BoardCore.s(sm.get("id"), 40), src = BoardCore.s(sm.get("src"), 6);
        brRid = r[0]; brNo = r[1]; brTp = r[2];
        brSrc = id.startsWith("GG:") || "gbis".equals(src) ? "gbis" : id.startsWith("SEOUL:") || "topis".equals(src) ? "topis" : "";
        StringBuilder o = new StringBuilder("{\"id\":").append(ShellCore.q(id)).append(",\"nm\":").append(ShellCore.q(BoardCore.s(sm.get("nm"), 40)))
            .append(",\"la\":").append(BoardCore.d(sm.get("la"))).append(",\"lo\":").append(BoardCore.d(sm.get("lo"))).append(",\"city\":").append(ShellCore.q(BoardCore.s(sm.get("city"), 4))).append('}');
        brO = o.toString();
        brStnJson = ""; brVia = ""; brCc = ""; brSel = -1; brRes.clear(); brNeed.clear(); brStn.clear(); brKnown = false; brSt = ""; brSeq++;
        return R_BR_OPEN;
    }
    /** 미리 받기용 복제: 지금 목록의 si번 정류장 · ri번째 노선을 연 상태의 새 MapCore(화면에 보이는 것과 따로 돈다). 못 열면 null. */
    public MapCore routeClone(int si, int ri) {
        MapCore m = new MapCore(st);
        m.rts.putAll(rts); m.stopJson.addAll(stopJson);
        return m.openRoute("br." + si + "." + ri) == R_BR_OPEN ? m : null;
    }
    /** si번 정류장에 도착정보가 있는 노선 수. */
    public String rtsSig() { StringBuilder b = new StringBuilder(); List<String[]> rl = rts.get(0); if (rl != null) for (String[] r : rl) b.append(r[0]).append(','); return b.toString(); }
    public int routeCount(int si) { List<String[]> rl = rts.get(si); return rl == null ? 0 : rl.size(); }
    public void setRouteMe(double la, double lo) { brMe = new double[] { la, lo }; }
    /** 7일 캐시에서 되살린 정류장 목록(엔진이 준 모양 그대로): 있으면 정류장을 기다리지 않고 바로 그린다. */
    public void useCachedStations(String stnJson, String via, String cc) { brStnJson = stnJson == null ? "" : stnJson; brVia = via == null ? "" : via; brCc = cc == null ? "" : cc; }
    public void dropPositions() { brRes.remove("gp"); brRes.remove("tp"); brNeed.clear(); }
    /** s529: 버스 위치를 받은 시각 — 그 뒤로 지난 초(el)를 엔진에 보내면 엔진이 거리 · 속도로 버스를 앞으로 옮겨 그린다(위치 API 는 1분에 한 번). */
    public long brPosAt;
    public void addBrRes(String k, String body) {
        if (k != null && k.matches("[a-z]{2}")) brRes.put(k, body == null ? "" : (body.length() > 200000 ? body.substring(0, 200000) : body));
        if ("gp".equals(k) || "tp".equals(k)) brPosAt = System.currentTimeMillis();
    }
    public String brRequest(int cap, String theme) {
        StringBuilder b = new StringBuilder("{\"cap\":").append(cap).append(",\"f\":{\"part\":\"br\",\"th\":").append(ShellCore.q(theme(theme)));
        b.append(",\"br\":{\"rid\":").append(ShellCore.q(brRid)).append(",\"no\":").append(ShellCore.q(brNo)).append(",\"tp\":").append(ShellCore.q(brTp)).append(",\"src\":").append(ShellCore.q(brSrc));
        if (brO.length() > 0) b.append(",\"o\":").append(brO);
        if (brCc.length() > 0) b.append(",\"cc\":").append(ShellCore.q(brCc));
        if (brMe != null) b.append(",\"me\":[").append(brMe[0]).append(',').append(brMe[1]).append(']');
        if (brStnJson.length() > 0) b.append(",\"stn\":").append(brStnJson).append(",\"via\":").append(ShellCore.q(brVia));
        b.append(",\"sel\":").append(brSel);
        if (brPosAt > 0L && (brRes.containsKey("gp") || brRes.containsKey("tp"))) b.append(",\"el\":").append(Math.max(0L, Math.min(600L, (System.currentTimeMillis() - brPosAt) / 1000L)));
        if (pkName.length() > 0) b.append(",\"pk\":{\"n\":").append(ShellCore.q(pkName)).append(",\"i\":").append(ShellCore.q(pkId)).append('}');
        b.append(",\"res\":{");
        boolean first = true;
        for (Map.Entry<String, String> e : brRes.entrySet()) { if (!first) b.append(','); first = false; b.append(ShellCore.q(e.getKey())).append(':').append(ShellCore.q(e.getValue())); }
        return b.append("}}}}").toString();
    }
    /** 엔진 답을 읽는다: 더 받아야 할 주소 · 정류장 목록(받았으면 두고, 큰 본문은 지운다) · 위치를 제대로 받았는지. */
    @SuppressWarnings("unchecked")
    public void onBr(String json) {
        brNeed.clear();
        try {
            Object o = ScreenCore.parse(json);
            Object i = o instanceof Map ? ((Map<String, Object>) o).get("info") : null;
            if (!(i instanceof Map) || !(((Map<String, Object>) i).get("br") instanceof Map)) return;
            Map<String, Object> b = (Map<String, Object>) ((Map<String, Object>) i).get("br");
            brSt = BoardCore.s(b.get("st"), 6);
            if (b.get("msg") instanceof Map) { Map<String, Object> mm = (Map<String, Object>) b.get("msg"); msgSame = BoardCore.s(mm.get("same"), 80); msgBrS = BoardCore.s(mm.get("s"), 80); msgBrE = BoardCore.s(mm.get("e"), 80); msgToStn = BoardCore.s(mm.get("tostn"), 80); }
            if (b.get("need") instanceof List) for (Object x : (List<Object>) b.get("need")) if (x instanceof Map && brNeed.size() < 4) brNeed.add(new String[] { BoardCore.s(((Map<String, Object>) x).get("k"), 4), BoardCore.s(((Map<String, Object>) x).get("url"), 600) });
            if (b.get("stn") instanceof List && brStnJson.length() == 0) {
                brStnJson = HomeSearchCore.toJson(b.get("stn")); brVia = BoardCore.s(b.get("via"), 6); brCc = BoardCore.s(b.get("cc"), 4);
                brRes.remove("gs"); brRes.remove("ts");
            }
            if (b.get("stn") instanceof List) {
                brStn.clear();
                for (Object x : (List<Object>) b.get("stn")) if (x instanceof List && ((List<Object>) x).size() >= 7) { List<Object> xl = (List<Object>) x; brStn.add(new String[] { String.valueOf((long) BoardCore.d(xl.get(0))), BoardCore.s(xl.get(1), 40), BoardCore.s(xl.get(2), 40), BoardCore.s(xl.get(3), 20), String.valueOf(BoardCore.d(xl.get(4))), String.valueOf(BoardCore.d(xl.get(5))), String.valueOf((long) BoardCore.d(xl.get(6))) }); }
            }
            brKnown = b.get("pos") instanceof Map && Boolean.TRUE.equals(((Map<String, Object>) b.get("pos")).get("known"));
        } catch (Exception e) { /* 이전 값 유지 */ }
    }
    /** 노선 상세 화면의 눌림. */
    public int brAct(String v) {
        if (v == null) return R_NONE;
        if ("br.x".equals(v)) return R_BR_CLOSE;
        if ("br.rf".equals(v)) { brRes.clear(); brNeed.clear(); return R_BR_REFRESH; }
        if ("br.cx".equals(v)) return R_BR_CANCEL;
        if ("br.st".equals(v)) return pkName.length() > 0 ? R_BR_TOSTN : R_NONE;
        if ("br.ss".equals(v)) {
            if (brSel < 0 || brSel >= brStn.size()) return R_NONE;
            return R_BR_START;
        }
        if (v.startsWith("br.p.")) {
            int i; try { i = Integer.parseInt(v.substring(5)); } catch (NumberFormatException e) { return R_NONE; }
            if (i < 0 || i >= brStn.size()) return R_NONE;
            if (pkName.length() > 0) {
                String[] r = brStn.get(i);
                if (pkId.length() > 0 ? pkId.equals(r[1]) : pkName.equals(r[2])) return R_BR_SAME;
                brSel = i; return R_BR_FINISH;
            }
            brSel = i; return R_BR_RENDER;
        }
        return R_NONE;
    }
    public String[] brPicked() { return brSel >= 0 && brSel < brStn.size() ? brStn.get(brSel) : null; }
    public void brPickStart() { String[] r = brPicked(); if (r != null) { pkName = r[2]; pkId = r[1]; } brSel = -1; }
    public void brPickClear() { pkName = ""; pkId = ""; brSel = -1; }

    /** 노선도에서 역 글자를 눌렀다. 엔진이 역이 아니라고 하면(화면 요청이 거절되면) 앱이 시트를 닫는다. */
    public void tapStation(String labelName) { stn = labelName == null ? "" : labelName.replaceAll("\\s+", "").trim(); stnLine = ""; }
    /** 시트(팝업·시간표) 단추. */
    public int sheetAct(String v) {
        if (v == null) return R_NONE;
        if ("mp.close".equals(v)) return R_CLOSE;
        if ("mp.start".equals(v)) return pickName.length() > 0 ? R_START : R_NONE;
        if ("mp.dest".equals(v)) return pickName.length() > 0 ? R_DEST : R_NONE;
        if ("mp.tt".equals(v)) { ttRes.clear(); ttLine = ""; ttDay = ""; ttDk = ""; ttState = "loading"; needDay = ""; ttSeq++; return R_TT; }
        if ("mt.retry".equals(v)) { ttState = "loading"; ttSeq++; return R_TT_LOAD; }
        if (v.startsWith("mt.l.")) {
            try { int i = Integer.parseInt(v.substring(5)); if (i >= 0 && i < ttLines.size()) { ttLine = ttLines.get(i); ttDay = ""; ttDk = ""; return ttRes.containsKey(ttLine + "|-") ? R_TT_RENDER : R_TT_LOAD; } } catch (NumberFormatException e) { /* 무시 */ }
        } else if (v.startsWith("mt.d.")) {
            ttDay = v.substring(5);
            if (ttRes.containsKey(ttLine + "|" + ttDay)) return R_TT_RENDER;
            needLine = ttLine; needDay = ttDay; ttState = "loading"; ttSeq++;
            return R_TT_LOAD;
        } else if (v.startsWith("mt.k.")) {
            try { int i = Integer.parseInt(v.substring(5)); if (i >= 0 && i < ttDks.size()) { ttDk = ttDks.get(i); return R_TT_RENDER; } } catch (NumberFormatException e) { /* 무시 */ }
        }
        return R_NONE;
    }
}
