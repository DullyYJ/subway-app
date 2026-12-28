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
        ok(FriendCore.chatBody("abcdef0123456789", "챙", null, "날씨 어때", "경기 수원").endsWith(",\"t\":\"날씨 어때\",\"r\":\"경기 수원\"}"), "s585 대화 본문에 시 · 군 이름");
        // s585 위치는 시 · 군 이름까지만 · 알림 기록
        ok(FriendCore.cityOf("인천광역시", "서구").equals("인천") && FriendCore.cityOf("경기도", "수원시 영통구").equals("경기 수원") && FriendCore.cityOf("강원특별자치도", "고성군").equals("강원 고성")
            && FriendCore.cityOf("전북특별자치도", "전주시 완산구").equals("전북 전주") && FriendCore.cityOf("전라남도", "여수시").equals("전남 여수") && FriendCore.cityOf("충청남도", "천안시 동남구").equals("충남 천안")
            && FriendCore.cityOf("세종특별자치시", "").equals("세종") && FriendCore.cityOf("제주특별자치도", "서귀포시").equals("제주") && FriendCore.cityOf("인천", "서구").equals("인천") && FriendCore.cityOf("경기", "").equals("") && FriendCore.cityOf(null, null).equals(""), "시 · 군 이름");
        ok(FriendCore.parseCity("{\"documents\":[{\"region_type\":\"B\",\"region_1depth_name\":\"인천광역시\",\"region_2depth_name\":\"서구\",\"region_3depth_name\":\"당하동\"}]}").equals("인천") && FriendCore.parseCity("{}").equals("") && FriendCore.parseCity(null).equals(""), "카카오 답에서 시 · 군");
        long nw = kst(2026, 12, 28, 8, 0);
        ok(FriendCore.cityNow("인천", nw - 3600000L, nw).equals("인천") && FriendCore.cityNow("인천", nw - 4 * 86400000L, nw).equals("") && FriendCore.cityNow("인천", 0, nw).equals(""), "사흘 넘게 묵은 위치는 쓰지 않는다");
        String lg = FriendCore.logAdd("", "am", "listen");
        ok(lg.equals("am,listen,0,0") && FriendCore.logOpen(lg).equals("am,listen,1,0") && FriendCore.logOpen(FriendCore.logOpen(lg)).equals("am,listen,1,0"), "누르면 한 번만 적는다");
        String l2 = FriendCore.logAdd(FriendCore.logSent(FriendCore.logOpen(lg)), "pm", "care");
        ok(l2.equals("am,listen,1,1;pm,care,0,0") && FriendCore.logSent(l2).equals("am,listen,1,1;pm,care,0,1") && FriendCore.logOpen(FriendCore.logSent(l2)).endsWith("care,0,1"), "이미 알린 줄은 바꾸지 않는다 " + l2);
        String hb = FriendCore.helloBody("챙", "pm", "인천", l2, true, "가\n나\"다", "{\"d\":1,\"h\":[]}");
        ok(hb.equals("{\"f\":\"챙\",\"slot\":\"pm\",\"nd\":1,\"r\":\"인천\",\"log\":[[\"am\",\"listen\",1,0],[\"pm\",\"care\",0,1]],\"sent\":[\"가\",\"나\\\"다\"],\"talk\":{\"d\":1,\"h\":[]}}"), "인사 본문 " + hb);
        ok(FriendCore.helloBody("챙", "am", null, null, false, null, null).equals("{\"f\":\"챙\",\"slot\":\"am\",\"r\":\"\",\"log\":[],\"sent\":[]}"), "처음 만난 인사 본문");
        String sn = ""; for (int i = 0; i < 12; i++) sn = FriendCore.sentAdd(sn, "말\n" + i);
        ok(sn.split("\n").length == 8 && sn.endsWith("말 11") && FriendCore.sentAdd(sn, " ").equals(sn), "요즘 받은 글 8개");
        // 지난 고민 묻기 — 다음 날 저녁에 한 번(쉬는 날이어도) · 살펴본 대화는 다시 보내지 않는다
        {
            long fri = kst(2026, 12, 25, 21, 0), satE = kst(2026, 12, 26, 19, 0);
            List<String[]> hh = new ArrayList<String[]>();
            hh.add(new String[] { "1", "안녕", String.valueOf(kst(2026, 12, 20, 9, 0)) });
            hh.add(new String[] { "0", "반가워요", String.valueOf(kst(2026, 12, 20, 9, 0)) });
            hh.add(new String[] { "1", "내일 \"면접\"이라 떨려", String.valueOf(fri) });
            hh.add(new String[] { "0", "떨리겠어요", String.valueOf(fri + 1000) });
            long mk = kst(2026, 12, 20, 9, 0), mine = FriendCore.lastMine(hh, mk);
            ok(mine == fri && FriendCore.lastMine(hh, fri) == 0 && FriendCore.lastMine(null, 0) == 0, "살펴보지 않은 마지막 내 말");
            ok(!FriendCore.followDue(fri, kst(2026, 12, 25, 23, 50)) && FriendCore.followDue(fri, kst(2026, 12, 26, 0, 10)) && FriendCore.followDue(fri, kst(2026, 12, 28, 19, 0)) && !FriendCore.followDue(fri, kst(2026, 12, 29, 19, 0)) && !FriendCore.followDue(0, fri), "다음 날부터 사흘 안");
            ok(FriendCore.followAt(fri, fri + 5000, "18:30") == satE && FriendCore.followAt(fri, satE, "18:30") == satE + 86400000L && FriendCore.followAt(fri, kst(2026, 12, 28, 19, 0), "18:30") == 0 && FriendCore.followAt(0, fri, "18:30") == 0 && FriendCore.followAt(fri, fri, "") == satE, "다음 날 저녁(토요일이어도)");
            String tj = FriendCore.talkJson(hh, mk, satE);
            ok(tj != null && tj.equals("{\"d\":1,\"h\":[[1,\"안녕\"],[0,\"반가워요\"],[1,\"내일 \\\"면접\\\"이라 떨려\"],[0,\"떨리겠어요\"]]}"), "보낼 대화 " + tj);
            ok(FriendCore.talkJson(hh, fri, satE) == null, "살펴본 대화는 보내지 않는다");
            for (int i = 0; i < 40; i++) hh.add(new String[] { i % 2 == 0 ? "1" : "0", "말" + i, String.valueOf(fri + 2000 + i) });
            String t2 = FriendCore.talkJson(hh, mk, satE);
            ok(t2.split("\\],\\[").length == FriendCore.FU_LINES && t2.contains("말39"), "최근 16줄만");
        }
        for (int i = 0; i < 60; i++) l2 = FriendCore.logAdd(l2, "am", "ask");
        ok(l2.split(";").length == FriendCore.LOG_MAX && FriendCore.logAdd(l2, "am", "").equals(l2) && FriendCore.logAdd(null, "am", "a;b").equals(""), "최근 40개만");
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
        // s567 프로필 얼굴: 그림 위쪽(머리)을 정사각형으로 · 살아 있는 움직임은 작게 · 끊김 없이
        {
            int w = 100, hh = 100; int[] px = new int[w * hh];
            for (int yy = 30; yy < 95; yy++) for (int xx = 40; xx < 70; xx++) px[yy * w + xx] = 0xFF112233;          // 몸통(세로로 긴 캐릭터)
            int[] r = FriendCore.faceCrop(px, w, hh);
            ok(r[2] >= 30 && r[2] <= 60 && r[1] <= 30 && r[1] >= 25 && r[0] + r[2] / 2 >= 50 && r[0] + r[2] / 2 <= 60 && r[0] >= 0 && r[0] + r[2] <= w && r[1] + r[2] <= hh, "얼굴 자르기: 위쪽 머리를 가운데에 " + Arrays.toString(r));
            int[] e = FriendCore.faceCrop(new int[w * hh], w, hh); ok(e[2] == 100 && e[0] == 0 && e[1] == 0, "빈 칸이면 칸 전체");
            int[] wide = new int[w * hh]; for (int yy = 60; yy < 80; yy++) for (int xx = 0; xx < 100; xx++) wide[yy * w + xx] = 0xFF000000;
            int[] r2 = FriendCore.faceCrop(wide, w, hh); ok(r2[0] >= 0 && r2[1] >= 0 && r2[0] + r2[2] <= w && r2[1] + r2[2] <= hh, "넓적한 그림도 칸 안에서 자른다 " + Arrays.toString(r2));
            boolean small = true, smooth = true, hop = false, look = false; double[] prev = FriendCore.lifeAt(0);
            for (double t = 0; t < 40; t += 1 / 30.0) {
                double[] v = FriendCore.lifeAt(t);
                if (Math.abs(v[0]) > .06 || v[1] > 0 || v[1] < -.13 || Math.abs(v[2]) > 4.01 || Math.abs(v[3] - 1) > .09 || Math.abs(v[4] - 1) > .12) small = false;
                for (int k = 0; k < 5; k++) if (Math.abs(v[k] - prev[k]) > (k == 2 ? .6 : .03)) smooth = false;
                if (v[1] < -.1) hop = true; if (Math.abs(v[0]) > .04) look = true; prev = v;
            }
            ok(small, "살아 있는 움직임은 원 안에서 작게");
            ok(smooth, "살아 있는 움직임은 끊기지 않는다(1/30초마다 조금씩)");
            ok(hop && look, "가끔 폴짝 · 두리번");
        }
        // s569 얼굴 표: 8명 모두 [눈 뜸 · 웃음 · 눈 감음] · 칸 안 · 표정이 돌아가며 · 깜빡임은 짧게
        {
            ok(FriendCore.FACE.length == FriendCore.IDS.length, "얼굴 표: 친구 8명 모두");
            boolean inCell = true; for (int[][] fr : FriendCore.FACE) { if (fr.length != 3) inCell = false; for (int[] f : fr) if (f[0] < 0 || f[0] > 7 || f[3] < 80 || f[3] > 200 || f[1] - f[3] / 2 < 0 || f[1] + f[3] / 2 > 256 || f[2] - f[3] / 2 < 0 || f[2] + f[3] / 2 > 256) inCell = false; }
            ok(inCell, "얼굴 자리는 모두 칸(256px) 안");
            int[] seen = new int[3]; int longest2 = 0, run = 0; int prev = -1;
            for (double t = 0; t < 48; t += 1 / 60.0) { int e = FriendCore.exprAt(t); seen[e]++; if (e == 2) { run++; longest2 = Math.max(longest2, run); } else run = 0; prev = e; }
            ok(seen[0] > seen[1] && seen[1] > 0 && seen[2] > 0, "대부분 눈 뜨고 · 가끔 웃고 · 눈 감는다 " + Arrays.toString(seen));
            ok(longest2 <= 75, "눈 감는 건 길어야 1.2초(졸기) — 깜빡임은 0.15초");
        }
        // s570 표정은 겹쳐 바뀌고 · 몸이 표정에 맞춰 살짝 반응 · 끊김 없이
        {
            boolean wOk = true, smooth = true, react = false; double[] pv = FriendCore.alive(0); double pw = -1;
            for (double t = 0; t < 48; t += 1 / 120.0) {
                double[] eb = FriendCore.exprBlend(t); if (eb[2] < 0 || eb[2] > 1 || eb[1] != FriendCore.exprAt(t)) wOk = false;
                double[] v = FriendCore.alive(t);
                for (int k = 0; k < 5; k++) if (Math.abs(v[k] - pv[k]) > (k == 2 ? .5 : .02)) smooth = false;
                if (v[1] < -.03 && Math.abs(v[2]) > 2) react = true; pv = v;
            }
            ok(wOk, "표정 겹치기: 비율 0~1 · 뒤 표정은 지금 표정");
            ok(smooth, "표정 반응까지 더해도 움직임이 끊기지 않는다");
            ok(react, "웃을 때 들썩이며 흔들린다");
            double[] mid = FriendCore.exprBlend(3.6 + .11); ok(mid[0] == 0 && mid[1] == 1 && mid[2] > .3 && mid[2] < .7, "웃음은 천천히(.22초) 겹쳐 바뀐다 " + Arrays.toString(mid));
            double[] bk = FriendCore.exprBlend(1.2 + .03); ok(bk[1] == 2 && bk[2] > .3 && bk[2] < .7, "깜빡임은 빠르게(.06초) " + Arrays.toString(bk));
        }
        // s571 걷기 시트 얼굴: 8명 · 칸 안 · 16칸을 차례로(건너뜀 없이) 돈다
        {
            ok(FriendCore.WALK_FACE.length == FriendCore.IDS.length, "걷기 얼굴 표: 8명");
            boolean in = true; for (int[] f : FriendCore.WALK_FACE) if (f[0] - f[2] / 2 < 0 || f[0] + f[2] / 2 > 256 || f[1] - f[2] / 2 < 0 || f[1] + f[2] / 2 > 256 || f[2] < 90) in = false;
            ok(in, "걷기 얼굴 자리는 칸(256px) 안");
            boolean seq = true; int pf = FriendCore.idleFrame(0, 20); java.util.HashSet<Integer> all = new java.util.HashSet<Integer>();
            for (double t = 0; t < 10; t += 1 / 120.0) { int f = FriendCore.idleFrame(t, 20); all.add(f); if (f != pf && f != (pf + 1) % 16) seq = false; pf = f; }
            ok(seq && all.size() == 16, "16칸을 하나도 건너뛰지 않고 차례로(120Hz 기준)");
            ok(Math.abs(FriendCore.breath(0.65) - 1) <= .0121 && FriendCore.breath(0) == 1, "숨쉬기는 아주 작게(±1.2%)");
        }
        // s572/s573 무작위 표정: 표는 8명 × 16칸 × 4표정 · 칸 안 · 걷기는 건너뜀 없이 · 표정 비율은 매끄럽게 · 4가지 모두 · 간격은 3~7.5초(+표정 길이, 두 번 깜빡 제외)
        {
            boolean tbl = FriendCore.EXPR_AT.length == 8 && FriendCore.EXPR_CELL.length == 8;
            for (int[] c : FriendCore.EXPR_CELL) if (c.length != 4) tbl = false;
            for (int[][] fr : FriendCore.EXPR_AT) for (int[] q : fr) if (q.length != 12) tbl = false;
            for (int[][] fr : FriendCore.EXPR_AT) { if (fr.length != 16) tbl = false; for (int[] q : fr) for (int o = 0; o < q.length; o += 3) if (q[o] - q[o + 2] / 2 < -1 || q[o] + q[o + 2] / 2 > 257 || q[o + 1] - q[o + 2] / 2 < -1 || q[o + 1] + q[o + 2] / 2 > 257) tbl = false; }
            ok(tbl, "표정 자리 표: 8명 × 걷기 16칸 × 표정 4가지 · 모두 칸 안");
            boolean[] seen = new boolean[5]; boolean fracOk = true;
            for (long seed : new long[]{1, 7, 42}) {
                FriendCore.FaceLife fl = new FriendCore.FaceLife(seed, 15);
                int blinks = 0, smiles = 0, pe = 0; double pm = 0, pf = -1, lastStart = -1, minGap = 99, maxGap = 0; boolean smooth = true, seqOk = true;
                for (double t = 0; t < 180; t += 1 / 120.0) {
                    double[] v = fl.step(t); int e = (int) v[1];
                    if (e != 0 && pe == 0) { seen[e] = true; if (e == 2) blinks++; else smiles++; if (lastStart >= 0) { double g = t - lastStart; if (g > .9) { minGap = Math.min(minGap, g); maxGap = Math.max(maxGap, g); } } lastStart = t; }
                    if (Math.abs(v[2] - pm) > 1.5 * (1 / 120.0) / .09 + 1e-9) smooth = false;
                    if (v[5] < 0 || v[5] >= 1 || (e != 0 && v[5] != 0)) fracOk = false;
                    if (pf >= 0 && v[0] != pf && v[0] != (pf + 1) % 16) seqOk = false;
                    pe = e; pm = v[2]; pf = v[0];
                }
                ok(blinks >= 8 && smiles >= 6, "씨앗 " + seed + ": 깜빡 " + blinks + " · 웃음 " + smiles + "번(무작위로 섞여서)");
                ok(smooth && seqOk, "씨앗 " + seed + ": 표정은 겹쳐 바뀌고 · 걷기는 건너뜀 없이");
                ok(minGap >= 3.0 && maxGap <= 12.5, "씨앗 " + seed + ": 표정 간격 " + String.format("%.1f~%.1f", minGap, maxGap) + "초");
            }
            ok(seen[1] && seen[2] && seen[3] && seen[4], "s573 표정 4가지가 모두 나온다(웃음 · 눈 감음 · 입 벌려 웃음 · 찡긋)");
            ok(fracOk, "s573 다음 칸 겹침은 0~1 · 표정 동안은 멈춤");
            // s577: 미리 본 표정(peek)이 실제로 시작한 표정 · 걷기 칸과 맞는다 → 고화질 칸을 미리 읽어 둘 수 있다
            {
                FriendCore.FaceLife pl = new FriendCore.FaceLife(5, 15); int hit = 0, tot = 0, pe0 = 0; int[] pk = null;
                for (double t = 0; t < 240; t += 1 / 120.0) {
                    int[] q = pl.peek(t); double[] v = pl.step(t); int e = (int) v[1];
                    if (e != 0 && pe0 == 0 && pk != null) { tot++; if (pk[0] == e && pk[1] == (int) v[0]) hit++; }
                    pe0 = e; pk = q;
                }
                ok(tot >= 20 && hit >= tot * 0.9, "s577 미리 본 표정 · 칸 적중 " + hit + "/" + tot);
            }
            FriendCore.FaceLife fa1 = new FriendCore.FaceLife(9, 15), fa2 = new FriendCore.FaceLife(9, 15); boolean fsame = true;
            for (double t = 0; t < 30; t += .05) if (!Arrays.equals(fa1.step(t), fa2.step(t))) fsame = false;
            ok(fsame, "씨앗이 같으면 늘 같다(시험 가능)");
        }
        System.out.println(fail == 0 ? "ALL OK " + n : "FAILED " + fail + "/" + n);
        System.exit(fail == 0 ? 0 : 1);
    }
}
