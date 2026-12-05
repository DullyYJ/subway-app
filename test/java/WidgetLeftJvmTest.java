package com.dullyyj.subway;

/** WidgetLeft(위젯 남은 시간 글) 시험 — 정해진 값 + 1분씩 훑는 따로 만든 계산과 같은지. 실행: ... WidgetLeftJvmTest check */
public final class WidgetLeftJvmTest {
    static int ok = 0, bad = 0;
    static void eq(String name, Object got, Object want) {
        if (String.valueOf(got).equals(String.valueOf(want))) { ok++; System.out.println("ok " + name); }
        else { bad++; System.out.println("FAIL " + name + " got=" + got + " want=" + want); }
    }
    static java.util.List<WidgetLeft.Ev> evs(Object... kv) {
        java.util.List<WidgetLeft.Ev> l = new java.util.ArrayList<WidgetLeft.Ev>();
        for (int i = 0; i + 1 < kv.length; i += 2) l.add(new WidgetLeft.Ev((String) kv[i], ((Number) kv[i + 1]).longValue()));
        return l;
    }
    static String line(long now, java.util.List<WidgetLeft.Ev> l) { WidgetLeft.Res r = WidgetLeft.next(now, l); return r == null ? "null" : r.line(); }

    public static void main(String[] a) throws Exception {
        if (a.length >= 3 && "plan".equals(a[0])) {                       // 엔진이 준 응답을 앱이 읽어 '지금 → 글' 을 찍는다: plan <응답파일> <now>…
            String json = new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(a[1])), "UTF-8");
            WidgetSceneCore.Plan p = WidgetSceneCore.parse(json);
            if (p == null) { System.out.println("PARSE-FAIL"); System.exit(2); }
            for (int i = 2; i < a.length; i++) {
                long now = Long.parseLong(a[i]);
                WidgetLeft.Res r = WidgetLeft.next(now, p.lt);
                System.out.println(now + "|" + (r == null ? "none" : (r.toEve ? "eve" : "morn") + "|" + r.minutes));
            }
            return;
        }
        long M = 60000L, H = 60 * M;
        java.util.List<WidgetLeft.Ev> l = evs("morn", 10 * H + 7 * H + 30 * M, "eve", 10 * H + 18 * H + 30 * M, "morn", 34 * H + 7 * H + 30 * M);
        eq("목록 첫 시각이 출근이면 출근까지", line(10 * H, l), "출근까지 07시간30분");
        eq("출근 정각(지금 분 = 출근 분) → 다음은 퇴근", line(10 * H + 7 * H + 30 * M, l), "퇴근까지 11시간00분");
        eq("17:59:30 (초는 버림) → 퇴근까지 00시간31분", line(10 * H + 17 * H + 59 * M + 30000L, l), "퇴근까지 00시간31분");
        eq("퇴근 정각 → 다음 출근까지 13시간00분", line(10 * H + 18 * H + 30 * M, l), "출근까지 13시간00분");
        eq("목록이 다 지나면 null(글을 숨긴다)", line(100 * H, l), "null");
        eq("빈 목록 · null 목록", line(1L, evs()) + "/" + WidgetLeft.next(1L, null), "null/null");
        eq("순서가 뒤섞여도 가장 이른 것", line(10 * H, evs("eve", 40 * H, "morn", 20 * H, "eve", 30 * H)), "출근까지 10시간00분");
        eq("100시간 넘어도 두 자리 이상 그대로", line(0L, evs("morn", 100 * H + 5 * M)), "출근까지 100시간05분");
        eq("두 줄 글(세로형)", WidgetLeft.next(10 * H, l).lines(), "출근까지\n07시간30분");

        // ── 위젯 자리(WidgetGeo.setSub): 켜면 글이 시계 아래 · 위젯 안에 들어가고, 끄면 예전 배치와 똑같고, 출퇴근 장면에선 자리를 비우지 않는다 ──
        float[][] hSizes = { { 250, 110 }, { 180, 70 }, { 110, 40 }, { 320, 150 }, { 180, 40 }, { 250, 60 } };      // 가로형 최소 110x40
        float[][] vSizes = { { 110, 110 }, { 110, 250 }, { 70, 160 }, { 150, 300 }, { 180, 200 }, { 110, 180 } };    // 세로형 최소 70x110(칸 2x2 = 110x110)
        for (boolean v : new boolean[] { false, true }) for (float[] z : (v ? vSizes : hSizes)) {
            String nm = (v ? "세로 " : "가로 ") + z[0] + "x" + z[1];
            WidgetGeo base = WidgetGeo.of(v, z[0], z[1]), g = WidgetGeo.of(v, z[0], z[1]);
            g.setSub(true, v ? 2 : 1);
            eq("남은 시간 켬 · 글이 시계 아래 " + nm, g.subT >= g.clkB() - 0.01f, true);
            eq("남은 시간 켬 · 글이 위젯 안 " + nm, g.subT + g.subH <= g.H + 0.01f, true);
            eq("남은 시간 켬 · 캐릭터 바닥이 글 위 " + nm, g.ground <= g.subT + 0.01f, true);
            eq("남은 시간 켬 · 시계가 커지지 않음 " + nm, g.textDp <= base.textDp + 0.001f, true);
            g.setSub(false, 1);
            eq("남은 시간 끔 · 시계 자리 그대로 " + nm, g.clkT + "/" + g.textDp + "/" + g.stageY + "/" + g.ground + "/" + g.subH, base.clkT + "/" + base.textDp + "/" + base.stageY + "/" + base.ground + "/0.0");
            g.setSub(true, v ? 2 : 1); g.setCommute(true);
            eq("출퇴근 장면에선 남은 시간 자리 없음 " + nm, g.subH + "/" + g.subT, "0.0/0.0");
        }
        // ── s486: 내 남은 시간 알림('이름까지') — 출근 · 퇴근과 섞여 가장 이른 것을 고른다 ──
        java.util.List<WidgetLeft.Ev> c = new java.util.ArrayList<WidgetLeft.Ev>();
        c.add(new WidgetLeft.Ev("morn", 7 * H + 30 * M)); c.add(new WidgetLeft.Ev("c", 12 * H, "점심")); c.add(new WidgetLeft.Ev("eve", 18 * H + 30 * M)); c.add(new WidgetLeft.Ev("c", 15 * H + 30 * M, ""));
        eq("내 알림: 가장 이른 게 출근이면 출근까지", line(6 * H, c), "출근까지 01시간30분");
        eq("내 알림: 점심이 가장 이르면 '점심까지'", line(8 * H, c), "점심까지 04시간00분");
        eq("내 알림: 이름이 비면 '일정까지'", line(13 * H, c), "일정까지 02시간30분");
        eq("내 알림: 그 시각이 지나면 다음(퇴근)으로", line(15 * H + 30 * M, c), "퇴근까지 03시간00분");
        eq("내 알림: 두 줄 글(세로형)", WidgetLeft.next(8 * H, c).lines(), "점심까지\n04시간00분");
        eq("내 알림: 퇴근 판정(toEve)은 퇴근만 참", WidgetLeft.next(8 * H, c).toEve + "/" + WidgetLeft.next(16 * H, c).toEve, "false/true");
        // ── s494(YJ: 글자 2배 · 한 줄 · 캐릭터가 가리지 않게) ──
        WidgetGeo v1 = WidgetGeo.of(true, 300, 300); v1.setSub(true, 2);
        eq("세로형 넓으면 한 줄 · 26dp(예전 13의 2배)", v1.subLines + "/" + v1.subTs, "1/26.0");
        WidgetGeo v2 = WidgetGeo.of(true, 160, 300); v2.setSub(true, 2);
        eq("세로형 폭에 맞춰 한 줄(위젯 폭 안)", v2.subLines == 1 && v2.subTs * v2.subEm1 <= v2.W - 8f + 0.01f && v2.subTs > 13f, true);
        WidgetGeo v3 = WidgetGeo.of(true, 70, 160); v3.setSub(true, 2);
        eq("좁은 세로형은 예전처럼 두 줄", v3.subLines, 2);
        v2.setSubEm(12f, 6f);
        eq("글이 길어지면(내 알림 이름) 다시 맞춘다", v2.subTs * 12f <= v2.W - 8f + 0.01f, true);
        eq("캐릭터 바닥과 글 사이 6dp", Math.abs(v1.subT - v1.ground - 6f) < 0.01f, true);
        WidgetGeo h1 = WidgetGeo.of(false, 250, 110); h1.setSub(true, 1);
        eq("가로형은 늘 한 줄 · 예전보다 크게", h1.subLines == 1 && h1.subTs > 13f, true);
        WidgetGeo off = WidgetGeo.of(false, 250, 110);
        eq("기본은 꺼짐(기존 배치)", off.sub + "/" + off.subH, "false/0.0");
        System.out.println(bad == 0 ? "ALL OK (" + ok + ")" : "FAILED " + bad);
        if (bad != 0) System.exit(1);
    }
}
