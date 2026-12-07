package com.dullyyj.subway;

import java.util.*;

/** s501 시작 화면 광고 — AdCore(순수 자바) 점검. 실행: test/app_ad_native.test.js 가 컴파일해 부른다. 끝에 ALL OK. */
public class AdJvmTest {
    static int fail = 0;
    static void ok(boolean c, String m) { if (!c) { fail++; System.out.println("FAIL " + m); } else System.out.println("ok   " + m); }
    public static void main(String[] x) {
        long NOW = 1796612400000L;          // 2026-12-07 12:00 KST
        long D = 86400000L;
        String js = "{\"v\":1,\"ads\":[" +
            "{\"id\":\"a\",\"img\":\"https://c.example/a.jpg\",\"link\":\"https://g.example/x\",\"from\":" + (NOW - D) + ",\"to\":" + (NOW + D) + ",\"cap\":2,\"bg\":\"#FFE100\",\"w\":1}," +
            "{\"id\":\"b\",\"img\":\"https://c.example/b.jpg\",\"link\":\"\",\"from\":" + (NOW - D) + ",\"to\":" + (NOW + D) + ",\"cap\":0,\"bg\":\"#FFFFFF\",\"w\":3}," +
            "{\"id\":\"later\",\"img\":\"https://c.example/l.jpg\",\"link\":\"\",\"from\":" + (NOW + D) + ",\"to\":" + (NOW + 3 * D) + "}," +
            "{\"id\":\"bad\",\"img\":\"http://c.example/l.jpg\",\"from\":0,\"to\":" + (NOW + D) + "}," +
            "{\"id\":\"evil\",\"img\":\"https://c.example/e.jpg\",\"link\":\"intent://x#Intent;end\",\"from\":0,\"to\":" + (NOW + D) + "}]}";
        List<AdCore.Ad> ads = AdCore.parse(js);
        ok(ads.size() == 3, "읽기: 정상 3개(http 그림 · 다른 앱 여는 링크는 버림) " + ads.size());
        ok(ads.get(0).bg == 0xFFFFE100 && ads.get(0).cap == 2 && ads.get(1).w == 3 && ads.get(2).cap == 3, "바탕색 · cap · 비중 · 기본 cap 3");
        ok(AdCore.parse("").isEmpty() && AdCore.parse("{\"v\":1,\"ads\":[]}").isEmpty() && AdCore.parse("garbage{").isEmpty(), "빈 답 · 깨진 답 → 광고 없음");

        Set<String> none = new HashSet<String>(), all = new HashSet<String>();
        for (AdCore.Ad a : ads) all.add(AdCore.file(a));
        ok(AdCore.pick(ads, NOW, none, "", 0) == null, "그림을 아직 못 받았으면 고르지 않는다(켤 때 통신을 기다리지 않는다)");
        ok(AdCore.pick(ads, NOW + 2 * D, all, "", 0).id.equals("later"), "시작 전 광고는 시작되면 나온다");
        ok(AdCore.pick(ads, NOW + 5 * D, all, "", 0) == null, "모두 끝나면 없음(받아 둔 목록이 오래돼도)");

        int na = 0, nb = 0;
        for (int r = 0; r < 8; r++) { String id = AdCore.pick(ads, NOW, all, "", r).id; if (id.equals("a")) na++; else if (id.equals("b")) nb++; }
        ok(na == 2 && nb == 6, "비중대로 돌아가며(a 1 : b 3) " + na + ":" + nb);

        long day = AdCore.day(NOW);
        String s = AdCore.bump("", day, "a"); s = AdCore.bump(s, day, "a");
        ok(AdCore.counts(s, day).get("a") == 2, "하루 횟수 세기 " + s);
        for (int r = 0; r < 8; r++) ok(!AdCore.pick(ads, NOW, all, s, r).id.equals("a"), "a 는 하루 2번 다 봤다 → b 만(" + r + ")");
        ok(AdCore.counts(s, day + 1).isEmpty() && AdCore.pick(ads, NOW + D / 2, all, s, 0) != null, "다음 날(한국 날짜)엔 다시 센다");
        String sb = s; for (int i = 0; i < 50; i++) sb = AdCore.bump(sb, day, "b");
        ok(AdCore.pick(ads, NOW, all, sb, 1).id.equals("b"), "cap 0 = 제한 없음");
        ok(AdCore.pick(ads, NOW, all, sb, 0) != null, "a 가 다 차도 b 는 나온다");

        ok(AdCore.day(1796569200000L) == AdCore.day(1796569200000L + D - 1) && AdCore.day(1796569200000L - 1) == AdCore.day(1796569200000L) - 1, "날짜 경계 = 한국 자정");
        ok(!AdCore.file(ads.get(0)).equals(AdCore.file(ads.get(1))), "광고마다 그림 파일이 다르다");
        AdCore.Ad c = ads.get(0); String f0 = AdCore.file(c); c.img = "https://c.example/a2.jpg";
        ok(!AdCore.file(c).equals(f0), "그림 주소가 바뀌면 새 파일(옛 그림을 쓰지 않는다)");
        ok(AdCore.keep(ads, NOW + 2 * D).size() == 1, "끝난 광고의 그림은 남기지 않는다");
        ok(AdCore.https("https://a.b/c?d=1") && !AdCore.https("http://a.b") && !AdCore.https("market://details?id=x") && !AdCore.https("https://a b") && !AdCore.https(null), "https 만");
        // s501 보안: 그림 크기 검사(압축 폭탄 · 엉뚱한 비율)
        ok(AdCore.sampleFor(1080, 480) == 1 && AdCore.sampleFor(2160, 960) == 2 && AdCore.sampleFor(1440, 640) == 1, "권장 크기는 그대로 · 큰 그림은 줄여 읽기");
        ok(AdCore.sampleFor(6000, 2700) >= 4 && (6000 / AdCore.sampleFor(6000, 2700)) <= 1440, "큰 그림도 가로 1440 안쪽으로");
        ok(AdCore.sampleFor(20000, 9000) == -1 && AdCore.sampleFor(8000, 7000) == -1 && AdCore.sampleFor(0, 10) == -1 && AdCore.sampleFor(-5, 10) == -1, "한 변 8192 · 2400만 화소 넘음 · 0 · 음수는 버림");
        ok(AdCore.sampleFor(1080, 5000) == -1 && AdCore.sampleFor(8000, 900) == -1 && AdCore.sampleFor(1080, 2000) == 1, "세로가 가로의 2배 넘음 · 가로가 세로의 8배 넘음은 버림");
        for (int w = 1; w <= 8192; w += 97) for (int h = 1; h <= 8192; h += 89) { int q = AdCore.sampleFor(w, h); if (q > 0 && ((w / q) > 1440 || (long) (w / q) * (h / q) > 2200000L)) { ok(false, "화소 한도 " + w + "x" + h); w = 99999; break; } }
        System.out.println(fail == 0 ? "ALL OK" : ("FAILED " + fail));
        if (fail != 0) System.exit(1);
    }
}
