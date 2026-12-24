package com.dullyyj.subway;

/** s565 홈 화면으로 나온 친구 — 놓았을 때 친구별 연출(HomeFriendCore.react)이 끝나면 늘 땅 위 제자리로 돌아오는지 · 포물선이 끝점에 닿는지. */
public class HomeFriendJvmTest {
    static int fails = 0;
    static void ok(boolean c, String n) { System.out.println((c ? "ok   " : "FAIL ") + n); if (!c) fails++; }
    public static void main(String[] a) {
        String[] ks = {"", "cotton", "pose", "dig", "flip", "fly", "puddle", "tumble", "hose", "x"};
        for (String k : ks) for (double h0 : new double[]{0, 30, 80}) for (int dir : new int[]{1, -1}) {
            double D = HomeFriendCore.dur(k, h0);
            ok(D > .1 && D < 4.5, k + " h0=" + h0 + ": 길이 " + D);
            double[] s = HomeFriendCore.react(k, 0, h0, dir);
            ok(Math.abs(s[1] - h0) < 1e-6 || "flip".equals(k) || "fly".equals(k) || "puddle".equals(k), k + ": 놓은 순간 높이는 손을 놓은 높이 " + s[1]);
            boolean fine = true; double maxUp = 0; String why = "";
            for (double t = 0; t <= D + .5; t += 1.0 / 60) {
                double[] r = HomeFriendCore.react(k, t, h0, dir);
                for (double v : r) if (Double.isNaN(v) || Double.isInfinite(v)) { fine = false; why = "NaN t=" + t; }
                if (r[1] < -1e-9) { fine = false; why = "땅 아래 t=" + t; }
                maxUp = Math.max(maxUp, r[1]);
                if (r[5] < 0 || r[5] > 1) { fine = false; why = "가림 " + r[5]; }
            }
            ok(fine, k + " h0=" + h0 + " dir=" + dir + ": 값이 늘 바르다 " + why);
            ok(maxUp < 260, k + ": 화면 밖까지 날아가지 않는다(최고 " + Math.round(maxUp) + "dp)");
            double[] e = HomeFriendCore.react(k, D + .01, h0, dir);
            ok(e[1] == 0 && e[2] == 0 && e[3] == 1 && e[4] == 1 && e[5] == 0 && e[6] == -1 && e[7] == 0, k + ": 끝나면 땅 위 제자리(높이 0 · 회전 0 · 크기 1 · 가림 0)");
            double[] e2 = HomeFriendCore.react(k, D - 1e-3, h0, dir);
            double rm = Math.abs(e2[2]) % 360; ok(Math.abs(e2[0] - e[0]) < 2 && e2[1] < 3 && Math.min(rm, 360 - rm) < 6, k + ": 끝나기 직전과 끝이 이어진다(튀지 않는다) dx " + e2[0] + "→" + e[0] + " rot " + e2[2]);
        }
        ok(Math.abs(HomeFriendCore.react("flip", HomeFriendCore.FLIP_T - 1e-6, 30, 1)[2] - 1080) < 1, "러블: 세 바퀴(1080도)");
        ok(HomeFriendCore.react("pose", HomeFriendCore.fallT(30, HomeFriendCore.G * 1.5) + .05, 30, 1)[7] > 0, "뽀푸: 닿자마자 땅이 흔들린다");
        ok(HomeFriendCore.react("pose", HomeFriendCore.fallT(30, HomeFriendCore.G * 1.5) + .3, 30, 1)[6] == 2, "뽀푸: 웃음 자세");
        ok(HomeFriendCore.react("puddle", HomeFriendCore.HELI_T + .3, 30, 1)[6] == 5, "챙: 내려와서 찡그림");
        { double tf = HomeFriendCore.fallT(30, HomeFriendCore.G); ok(HomeFriendCore.react("dig", tf + HomeFriendCore.DIG_SINK + .1, 30, 1)[5] == 1, "두덩: 땅속으로 다 들어간다"); }
        ok(HomeFriendCore.react("dig", 9, 30, -1)[0] == -90 && HomeFriendCore.react("tumble", 9, 30, 1)[0] == 50, "두덩 · 죽순: 옆 자리로 옮겨 가 끝난다");
        { double mx = 0; for (double t = 0; t < HomeFriendCore.floatT(30); t += .02) mx = Math.max(mx, HomeFriendCore.react("cotton", t, 30, 1)[3]); ok(mx > 1.2, "둘숑: 풍선처럼 부푼다 " + mx); }
        { double mx = 0; for (double t = 0; t < HomeFriendCore.FLY_T; t += .02) mx = Math.max(mx, HomeFriendCore.react("fly", t, 30, 1)[1]); ok(mx > 80, "독슐: 날아오른다 " + mx); }
        String[] hs = {"land", "land_cotton", "land_pose", "land_dig", "land_flip", "land_fly", "land_puddle", "land_tumble", "land_hose"};
        String[] hk = {"", "cotton", "pose", "dig", "flip", "fly", "puddle", "tumble", "hose"};
        for (int i = 0; i < hs.length; i++) ok(HomeFriendCore.haptic(hk[i]).equals(hs[i]) && SceneHaptics.get(hs[i]) != null, "진동 이름이 장면과 같다: " + hs[i]);
        double[] p0 = HomeFriendCore.arc(0, 10, 20, 30, 100, 200, 72, 50), p1 = HomeFriendCore.arc(1, 10, 20, 30, 100, 200, 72, 50), pm = HomeFriendCore.arc(.5, 10, 20, 30, 100, 200, 72, 50);
        ok(p0[0] == 10 && p0[1] == 20 && p0[2] == 30 && p1[0] == 100 && p1[1] == 200 && p1[2] == 72, "포물선: 시작 · 끝에 정확히 닿는다");
        ok(pm[1] < (20 + 200) / 2.0 - 40, "포물선: 가운데서 솟는다");
        System.out.println(fails == 0 ? "ALL OK" : "FAILED " + fails);
        System.exit(fails == 0 ? 0 : 1);
    }
}
