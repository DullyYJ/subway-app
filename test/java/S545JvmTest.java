package com.dullyyj.subway;

/** s545 홈 카드 [출근길 바로 찾기]: CmCore.homeFacts · HomeCore 요청 f.cm · cm.* 눌림 (순수 자바). */
public final class S545JvmTest {
    static int fail = 0, ok = 0;
    static void t(boolean c, String m) { if (c) { ok++; System.out.println("ok " + m); } else { fail++; System.out.println("FAIL " + m); } }
    public static void main(String[] a) throws Exception {
        ShellCore.MemStore st = new ShellCore.MemStore();
        t(CmCore.homeFacts(st, 8).equals(""), "도착지가 하나도 없으면 빈 글(줄을 안 만든다)");
        st.put("cm_from", "검단사거리"); st.put("cm_to", "강남 \"역\"");
        String f = CmCore.homeFacts(st, 8);
        t(f.equals("{\"f\":\"검단사거리\",\"t\":\"강남 \\\"역\\\"\",\"ef\":\"\",\"et\":\"\",\"h\":8}"), "출퇴근 장소 이름 · 시 → " + f);
        t(CmCore.homeFacts(st, 99).endsWith("\"h\":23}"), "시는 0~23");
        HomeCore h = new HomeCore();
        HomeCore.Env env = new HomeCore.Env(); env.nowMs = 1766271600000L; env.tzoMin = -540; env.y = 2026; env.m = 11; env.d = 21;
        String r0 = h.request(env, 7);
        t(!r0.contains("\"cm\""), "cmFacts 가 비면 요청에 cm 이 없다(옛 요청 그대로)");
        h.cmFacts = f;
        String r1 = h.request(env, 7);
        t(r1.contains(",\"active\":\"\",\"cm\":" + f + ",\"startSet\":false"), "요청 f.cm 은 active 와 startSet 사이 → " + r1);
        Object parsed = ScreenCore.parse(r1);
        t(parsed instanceof java.util.Map && ((java.util.Map<?, ?>) ((java.util.Map<?, ?>) parsed).get("f")).get("cm") instanceof java.util.Map, "요청은 올바른 JSON(f.cm 은 객체)");
        t(ShellCore.homeKey(r1).equals(ShellCore.homeKey(h.request(env, 7))), "같은 시 · 같은 장소면 화면 캐시 열쇠가 같다");
        h.cmFacts = "깨진 글";
        t(!h.request(env, 7).contains("\"cm\""), "모양이 아닌 글은 싣지 않는다");
        t(h.act("cm.morn", null) == HomeCore.R_COMMUTE && "morn".equals(h.cmKind), "[출근길 바로 찾기] → R_COMMUTE · morn");
        t(h.act("cm.eve", null) == HomeCore.R_COMMUTE && "eve".equals(h.cmKind), "오른쪽 작은 단추(퇴근) → R_COMMUTE · eve");
        t(h.act("cm.zzz", null) == HomeCore.R_NONE, "모르는 쪽은 무시");
        System.out.println(fail == 0 ? "ALL OK " + ok : "FAILED " + fail);
        System.exit(fail == 0 ? 0 : 1);
    }
}
