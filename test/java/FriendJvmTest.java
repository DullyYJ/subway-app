package com.dullyyj.subway;

import java.util.Arrays;
import java.util.ArrayList;
import java.util.List;

/** s555 길동무 친구와 대화하기 — 순수 계산 점검(FriendCore). */
public final class FriendJvmTest {
    static int fail = 0, n = 0;
    static void ok(boolean c, String m) { n++; if (!c) { fail++; System.out.println("FAIL " + m); } else System.out.println("ok " + m); }
    static long kst(int y, int mo, int d, int h, int mi) { return java.time.LocalDateTime.of(y, mo, d, h, mi).toInstant(java.time.ZoneOffset.ofHours(9)).toEpochMilli(); }
    public static void main(String[] a) {
        List<Integer> wk = Arrays.asList(1, 2, 3, 4, 5);
        long[] x = FriendCore.next(kst(2026, 12, 23, 8, 10), "07:30", "18:30", wk);          // 수요일 08:10 → 같은 날 19:00(퇴근 + 30분)
        ok(x != null && x[0] == kst(2026, 12, 23, 19, 0) && x[1] == 1, "출근 + 30분이 지났으면 그날 퇴근 + 30분");
        x = FriendCore.next(kst(2026, 12, 23, 6, 0), "07:30", "18:30", wk);
        ok(x != null && x[0] == kst(2026, 12, 23, 8, 0) && x[1] == 0, "아침이면 출근 + 30분");
        x = FriendCore.next(kst(2026, 12, 25, 20, 0), "07:30", "18:30", wk);                 // 금요일 밤 → 월요일 08:00
        ok(x != null && x[0] == kst(2026, 12, 28, 8, 0), "주말은 건너뛰고 월요일 아침");
        x = FriendCore.next(kst(2026, 12, 26, 9, 0), "08:00", "18:00", new ArrayList<Integer>());   // 요일을 비우면 매일
        ok(x != null && x[0] == kst(2026, 12, 26, 18, 30), "요일이 비었으면 매일");
        ok(FriendCore.next(kst(2026, 12, 23, 6, 0), "zz", "99:99", wk) == null, "시각이 이상하면 걸지 않는다");
        ok(FriendCore.quiet(kst(2026, 12, 23, 6, 0), kst(2026, 12, 23, 8, 0)) && !FriendCore.quiet(kst(2026, 12, 23, 4, 0), kst(2026, 12, 23, 8, 0)) && !FriendCore.quiet(0, kst(2026, 12, 23, 8, 0)), "3시간 안에 열었으면 조용히");
        ok("am".equals(FriendCore.slotOf(kst(2026, 12, 23, 8, 0))) && "pm".equals(FriendCore.slotOf(kst(2026, 12, 23, 19, 0))) && "night".equals(FriendCore.slotOf(kst(2026, 12, 23, 23, 30))) && "day".equals(FriendCore.slotOf(kst(2026, 12, 23, 13, 0))), "인사 칸");
        ok(FriendCore.index("죽순") == 4 && FriendCore.index(" 독슐 ") == 7 && FriendCore.index("회식거절마스터") < 0, "친구 이름");
        ok(FriendCore.pick("러블", 0) == 5 && FriendCore.pick("", kst(2026, 12, 23, 8, 0)) >= 0 && FriendCore.pick("", kst(2026, 12, 23, 8, 0)) != FriendCore.pick("", kst(2026, 12, 24, 8, 0)), "고른 친구 · 없으면 날마다 돌아가며");
        ok(FriendCore.nudgeOn("1") && FriendCore.nudgeOn("") && !FriendCore.nudgeOn("0"), "먼저 말 걸기 기본 켬");
        List<String[]> h = new ArrayList<String[]>();
        for (int i = 0; i < 20; i++) h.add(new String[] { i % 2 == 0 ? "1" : "0", "말" + i + "\"따옴", "0" });
        String b = FriendCore.chatBody("abcdef0123456789", "챙", h, "안녕\n하세요");
        ok(b.startsWith("{\"dev\":\"abcdef0123456789\",\"f\":\"챙\",\"h\":[[1,\"말8\\\"따옴\"]") && b.endsWith(",\"t\":\"안녕\\n하세요\"}"), "보낼 본문: 최근 12줄 · 따옴표 이스케이프");
        ok(FriendCore.helloPath("두덩", "am").equals("/friend/hello?f=%EB%91%90%EB%8D%A9&slot=am"), "인사 주소");
        ok(FriendCore.NAMES.length == 8 && FriendCore.IDS.length == 8 && FriendCore.ABOUT.length == 8, "8명");
        // s561 친구마다 테마
        boolean distinct = true;
        for (int i = 0; i < 8; i++) for (int j = i + 1; j < 8; j++) if (FriendCore.THEME[i][2] == FriendCore.THEME[j][2]) distinct = false;
        ok(FriendCore.THEME.length == 8 && FriendCore.DECO.length == 8 && distinct, "친구마다 다른 강조색 · 무늬");
        float[][] a1 = FriendCore.decoSpots(3, 16), a2 = FriendCore.decoSpots(3, 16), b1 = FriendCore.decoSpots(4, 16);
        boolean same = true, inside = true, diff = false;
        for (int k = 0; k < 16; k++) { for (int q = 0; q < 4; q++) if (a1[k][q] != a2[k][q]) same = false; if (a1[k][0] < 0 || a1[k][0] > 1 || a1[k][1] < 0 || a1[k][1] > 1.05f) inside = false; if (a1[k][0] != b1[k][0]) diff = true; }
        ok(same && inside && diff, "무늬 자리: 늘 같은 자리 · 화면 안 · 친구마다 다름");
        ok(FriendCore.theme(-1) == FriendCore.THEME[0] && FriendCore.theme(99) == FriendCore.THEME[0], "테마 범위 밖은 첫 친구");
        System.out.println(fail == 0 ? "ALL OK " + n : "FAILED " + fail + "/" + n);
        System.exit(fail == 0 ? 0 : 1);
    }
}
