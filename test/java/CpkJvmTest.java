package com.dullyyj.subway;

/** CpkCore(출퇴근 장소 고르기 팝업 — 지도 + 입력칸) 시험 — s491. 실행: java -cp … com.dullyyj.subway.CpkJvmTest */
public final class CpkJvmTest {
    static int ok = 0, bad = 0;
    static void eq(String name, Object got, Object want) {
        if (String.valueOf(got).equals(String.valueOf(want))) { ok++; System.out.println("ok " + name); }
        else { bad++; System.out.println("FAIL " + name + " got=" + got + " want=" + want); }
    }
    static void tr(String name, boolean c) { eq(name, c, true); }
    static final class Mem implements ShellCore.Store {
        final java.util.Map<String, String> m = new java.util.HashMap<String, String>();
        @Override public String get(String k, String d) { String v = m.get(k); return v == null ? d : v; }
        @Override public void put(String k, String v) { m.put(k, v); }
    }
    static CpkCore.Cand c(String n, String a, double la, double lo) { CpkCore.Cand x = new CpkCore.Cand(); x.n = n; x.a = a; x.la = la; x.lo = lo; return x; }
    static java.util.List<CpkCore.Cand> l(CpkCore.Cand... xs) { return new java.util.ArrayList<CpkCore.Cand>(java.util.Arrays.asList(xs)); }

    public static void main(String[] a) {
        Mem st = new Mem();
        CpkCore p = new CpkCore();
        double[] gps = { 37.59, 126.67 };

        // 열기 · 빈 칸
        tr("모르는 칸은 못 연다", !p.begin(st, "x", gps));
        tr("from 연다", p.begin(st, "from", gps));
        eq("빈 칸 → 고른 곳 없음", p.sel, null);
        eq("빈 칸 q", p.q, "");
        tr("사실: pop · 칸 · gps", p.pageFacts().startsWith("{\"pf\":{\"pop\":true,\"cpk\":{\"k\":\"from\",\"q\":\"\"") && p.pageFacts().contains("\"gps\":{\"la\":37.590000,\"lo\":126.670000}"));

        // 글자 → 후보 찾기
        eq("한 글자는 그리기만", p.onText("검"), CpkCore.R_RENDER);
        eq("두 글자부터 찾기", p.onText("검단"), CpkCore.R_RENDER | CpkCore.R_FETCH);
        eq("같은 글자는 아무것도", p.onText("검단"), CpkCore.R_NONE);
        eq("찾을 글자", p.fetchQ(), "검단");
        eq("앞뒤 공백만 다르면 다시 안 찾음", p.onText("검단 "), CpkCore.R_RENDER);
        tr("늦게 온 다른 글자 후보는 버린다", !p.setCands("아라", l(c("아라역", "", 37.5, 126.6)), null));
        tr("후보 받음", p.setCands("검단", l(c("검단사거리", "89001", 37.60, 126.65), c("", "", 1, 1), c("이상한", "", 0, 0)), l(c("검단신도시 푸르지오", "인천 서구 당하동", 37.61, 126.66))));
        eq("이름 · 좌표 없는 후보는 뺀다", p.bus.size(), 1);
        tr("사실에 후보", p.pageFacts().contains("\"bus\":[{\"n\":\"검단사거리\",\"a\":\"89001\",\"la\":37.600000,\"lo\":126.650000}]") && p.pageFacts().contains("\"pl\":[{\"n\":\"검단신도시 푸르지오\""));

        // 지하철 후보 고르기(이름 + 엔진이 준 좌표)
        eq("cpk.u", p.act(st, "cpk.u", "검단사거리", "37.601693|126.656545|", null), CpkCore.R_RENDER);
        eq("고른 곳 = 지하철", p.sel.s + ":" + p.sel.nm + ":" + p.q, "u:검단사거리:검단사거리");
        tr("좌표도 들고 있다(지도 핀)", Math.abs(p.sel.la - 37.601693) < 1e-9);
        tr("사실 sel", p.pageFacts().contains("\"sel\":{\"nm\":\"검단사거리\",\"s\":\"u\",\"la\":37.601693,\"lo\":126.656545}"));
        eq("저장 → 이름만(역은 엔진이 이름으로)", p.act(st, "cpk.save", null, null, "검단사거리"), CpkCore.R_SAVED);
        eq("저장된 이름", st.get("cm_from", ""), "검단사거리");
        eq("지하철은 좌표를 안 적는다", st.get("cm_from_g", ""), "");

        // 장소 고르기 → 지점(좌표 · 종류 2) · 엔진에 pt
        p.begin(st, "to", null);
        p.onText("푸르지오"); p.fetchQ(); p.setCands("푸르지오", null, l(c("검단신도시 푸르지오", "인천 서구", 37.61, 126.66)));
        eq("cpk.p.0", p.act(st, "cpk.p.0", null, null, null), CpkCore.R_RENDER);
        eq("없는 번호", p.act(st, "cpk.p.3", null, null, null), CpkCore.R_NONE);
        eq("저장", p.act(st, "cpk.save", null, null, "검단신도시 푸르지오"), CpkCore.R_SAVED);
        eq("장소 좌표 = 지점(2)", st.get("cm_to_g", ""), "37.61,126.66,2");
        tr("엔진에 pt:true (bus 아님)", CmCore.placeJson(st, "to").contains("\"pt\":true") && !CmCore.placeJson(st, "to").contains("bus"));

        // 다시 열면 저장된 지점 그대로(지도 핀)
        p.begin(st, "to", null);
        eq("다시 열기 sel", p.sel.s + ":" + p.sel.nm, "m:검단신도시 푸르지오");
        tr("다시 열기 좌표", Math.abs(p.sel.la - 37.61) < 1e-9 && Math.abs(p.sel.lo - 126.66) < 1e-9);

        // 버스 고르기 → 예전과 같은 "…,1" · bus:true
        p.begin(st, "eFrom", gps);
        p.onText("검단"); p.fetchQ(); p.setCands("검단", l(c("검단사거리", "", 37.60, 126.65)), null);
        p.act(st, "cpk.b.0", null, null, null);
        p.act(st, "cpk.save", null, null, null);
        eq("버스 좌표", st.get("cm_efrom_g", ""), "37.6,126.65,1");
        tr("엔진에 bus:true", CmCore.placeJson(st, "eFrom").contains("\"bus\":true"));
        p.begin(st, "eFrom", gps);
        eq("다시 열기 = 버스", p.sel.s, "b");

        // 지도 누르기: 이름이 없으면 '지도에서 고른 곳' → 동 이름이 오면 '○○동 부근'
        p.begin(st, "eTo", gps);
        eq("좌표 없는 지도 누름은 무시", p.act(st, "cpk.map", null, "x|y|", null), CpkCore.R_NONE);
        eq("지도 누름 → 이름 받기", p.act(st, "cpk.map", null, "37.600123|126.650456|", ""), CpkCore.R_RENDER | CpkCore.R_NAME);
        eq("임시 이름", p.q, "지도에서 고른 곳");
        tr("다른 자리의 동 이름은 버린다", !p.nameFor(37.7, 126.6, "마전동"));
        tr("동 이름", p.nameFor(37.600123, 126.650456, "당하동"));
        eq("이름 = 동 부근", p.q + ":" + p.sel.nm, "당하동 부근:당하동 부근");
        eq("저장", p.act(st, "cpk.save", null, null, "당하동 부근"), CpkCore.R_SAVED);
        eq("지점 저장", st.get("cm_eto", "") + "|" + st.get("cm_eto_g", ""), "당하동 부근|37.600123,126.650456,2");
        // 지도 점에 이름 붙이기(예: 우리집) — 자리는 그대로
        p.begin(st, "eTo", gps);
        p.act(st, "cpk.save", null, null, "우리집");
        eq("이름만 바꿈", st.get("cm_eto", "") + "|" + st.get("cm_eto_g", ""), "우리집|37.600123,126.650456,2");
        // 이름을 먼저 쓰고 지도를 누르면 그 이름 그대로
        p.begin(st, "from", gps);
        p.onText("회사 정문");
        eq("쓴 이름 + 지도", p.act(st, "cpk.map", null, "37.5|127.0|", null), CpkCore.R_RENDER);
        eq("이름 유지", p.sel.nm + ":" + p.nameAuto, "회사 정문:false");
        tr("이름을 고친 뒤 온 동 이름은 버린다", !p.nameFor(37.5, 127.0, "역삼동"));
        // 지도로 고른 뒤 다른 자리를 또 누르면 자동 이름은 새로
        p.begin(st, "from", gps);
        p.act(st, "cpk.clear", null, null, null);
        eq("빈 칸에서 지도 누름 → 자동 이름", p.act(st, "cpk.map", null, "37.5|127.0|", null), CpkCore.R_RENDER | CpkCore.R_NAME);
        eq("다시 누르면 자동 이름", p.act(st, "cpk.map", null, "37.51|127.01|", "지도에서 고른 곳"), CpkCore.R_RENDER | CpkCore.R_NAME);

        // 고른 뒤 다른 글자를 쳐서 저장 → 글자만(엔진이 이름으로)
        p.begin(st, "from", gps);
        p.onText("강남"); p.fetchQ(); p.setCands("강남", l(c("강남역", "", 37.49, 127.02)), null);
        p.act(st, "cpk.b.0", null, null, null);
        p.act(st, "cpk.save", null, null, "선릉");
        eq("다른 글자 = 이름만", st.get("cm_from", "") + "|" + st.get("cm_from_g", ""), "선릉|");

        // 엔터 = 첫 후보(장소 먼저)
        p.begin(st, "to", gps);
        p.onText("시청"); p.fetchQ(); p.setCands("시청", l(c("시청앞", "", 37.56, 126.97)), l(c("인천시청", "", 37.45, 126.70)));
        eq("엔터", p.act(st, "cpk.go", null, null, null), CpkCore.R_RENDER);
        eq("장소 첫 줄", p.sel.s + ":" + p.sel.nm, "p:인천시청");
        eq("고른 뒤 엔터는 아무것도", p.act(st, "cpk.go", null, null, null), CpkCore.R_NONE);

        // 비우기 · 취소
        eq("비우기", p.act(st, "cpk.clear", null, null, null), CpkCore.R_RENDER);
        tr("비움", p.sel == null && p.q.length() == 0 && p.bus.isEmpty() && p.pl.isEmpty());
        eq("비운 채 저장 = 지움(현재 위치 기준)", p.act(st, "cpk.save", null, null, ""), CpkCore.R_SAVED);
        eq("지워짐", st.get("cm_to", "x") + "|" + st.get("cm_to_g", "x"), "|");
        eq("취소", p.act(st, "cpk.cancel", null, null, null), CpkCore.R_CLOSE);
        eq("모르는 행동", p.act(st, "wl.save", null, null, null), CpkCore.R_NONE);

        // 예전 저장값(버스 "…,1") 그대로 읽힌다 · 깨진 좌표
        st.put("cm_from", "옛 정류장"); st.put("cm_from_g", "37.1,126.2,1");
        p.begin(st, "from", gps);
        eq("옛 버스 저장값", p.sel.s, "b");
        st.put("cm_from_g", "깨짐");
        p.begin(st, "from", gps);
        eq("깨진 좌표 → 이름만(지하철 취급)", p.sel.s + ":" + p.sel.hasGeo(), "u:false");

        System.out.println(bad == 0 ? "ALL OK " + ok : "FAILED " + bad);
        System.exit(bad == 0 ? 0 : 1);
    }
}
