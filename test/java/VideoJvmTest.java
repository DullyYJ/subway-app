package com.dullyyj.subway;

import java.util.List;

/** s580 길동무영상 순수 계산 시험(VideoCore). */
public class VideoJvmTest {
    static int n = 0, fail = 0;
    static void ok(boolean c, String m) { n++; if (!c) { fail++; System.out.println("FAIL " + m); } }
    public static void main(String[] a) {
        String xml = "<feed><entry><id>yt:video:TiLO8qANAas</id><yt:videoId>TiLO8qANAas</yt:videoId><title>난방비 이렇게 아끼세요! &amp; 절약 #Shorts</title></entry>"
            + "<entry><yt:videoId>bad id!</yt:videoId><title>x</title></entry>"
            + "<entry><yt:videoId>EyKc68sY3c0</yt:videoId><title>둘째\t영상</title></entry></feed>";
        List<String[]> v = VideoCore.parse(xml);
        ok(v.size() == 2 && v.get(0)[0].equals("TiLO8qANAas") && v.get(1)[0].equals("EyKc68sY3c0"), "RSS → 영상 2편(이상한 id 는 건너뜀)");
        ok(v.get(0)[1].equals("난방비 이렇게 아끼세요! & 절약 #Shorts") && v.get(1)[1].equals("둘째 영상"), "제목: XML 글자 풀기 · 탭 없이");
        ok(VideoCore.shown(v.get(0)[1]).equals("난방비 이렇게 아끼세요! & 절약"), "보이는 제목에서 #Shorts 빼기");
        List<String[]> u = VideoCore.unpack(VideoCore.pack(v));
        ok(u.size() == 2 && u.get(1)[0].equals("EyKc68sY3c0") && u.get(1)[1].equals("둘째 영상"), "폰에 남긴 글을 그대로 다시 읽는다");
        ok(VideoCore.unpack("junk\nxx\tyy\n").isEmpty() && VideoCore.parse(null).isEmpty() && VideoCore.parse("<html>").isEmpty(), "망가진 글은 빈 목록");
        ok(VideoCore.settle(0, 300, 1000, 0, 5) == 1 && VideoCore.settle(1, 100, 1000, 0, 5) == 1 && VideoCore.settle(1, -250, 1000, 0, 5) == 0, "넘기기: 18% 넘게 끌면 한 칸");
        ok(VideoCore.settle(2, 40, 1000, 1500, 5) == 3 && VideoCore.settle(2, -40, 1000, -1500, 5) == 1, "넘기기: 빠르게 튕기면 한 칸");
        ok(VideoCore.settle(4, 600, 1000, 2000, 5) == 4 && VideoCore.settle(0, -600, 1000, -2000, 5) == 0 && VideoCore.settle(0, 0, 1000, 0, 0) == 0, "끝에서는 더 못 간다");
        ok(VideoCore.rubber(0, -100, 5) == -35f && VideoCore.rubber(2, -100, 5) == -100f && VideoCore.rubber(4, 100, 5) == 35f, "끝에서 더 끌면 고무줄");
        String h = VideoCore.html("TiLO8qANAas");
        ok(h.contains("videoId:want") && h.contains("want='TiLO8qANAas'") && h.contains("function go(v)") && h.contains("playsinline:1") && h.contains("https://www.youtube.com/iframe_api"), "재생 화면: 공식 플레이어 · 바꾸기 go · 화면 안에서 재생");
        ok(!VideoCore.html("x');alert(1)//").contains("alert"), "이상한 id 는 화면에 넣지 않는다");
        ok(h.contains("origin:'https://com.dullyyj.subway'") && h.contains("widget_referrer:'https://com.dullyyj.subway'") && h.contains("strict-origin-when-cross-origin") && VideoCore.ORIGIN.equals("https://com.dullyyj.subway"), "s581 오류 152: 앱 아이디로 플레이어 주인 밝히기(origin · Referer)");
        ok(VideoCore.thumb("TiLO8qANAas").equals("https://i.ytimg.com/vi/TiLO8qANAas/hqdefault.jpg") && VideoCore.watch("TiLO8qANAas").equals("https://www.youtube.com/shorts/TiLO8qANAas"), "섬네일 · 유튜브 주소");
        ok(VideoCore.FEED.contains("channel_id=UCVrbCOm6ejmyWve4Wqn346g"), "길동무 채널");
        System.out.println(fail == 0 ? "ALL OK " + n : "FAILED " + fail + "/" + n);
        System.exit(fail == 0 ? 0 : 1);
    }
}
