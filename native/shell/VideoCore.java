package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * s580 길동무영상 — 순수 계산(시험할 수 있게 안드로이드 없이).
 *   · 길동무 유튜브 채널(@GilDongMu_Official)의 공개 목록(RSS, 열쇠 없이 받는 최신 15편)을 읽어 {영상 id, 제목} 목록으로.
 *   · 폰에 남겨 둘 한 줄 글로 바꾸고(id\t제목\n…) 다시 읽는다 — 켜자마자 지난 목록을 바로 보여 준다.
 *   · 넘김(스와이프) 계산: 손을 뗀 위치 · 빠르기로 다음/이전/제자리 칸을 고른다.
 *   · 재생 화면(HTML): 유튜브 공식 iframe 플레이어. go('id') 로 영상만 바꾼다(다시 읽지 않는다).
 */
final class VideoCore {
    private VideoCore() {}

    static final String CHANNEL = "UCVrbCOm6ejmyWve4Wqn346g";
    static final String FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=" + CHANNEL;
    static final String K_LIST = "vid_list", K_AT = "vid_at", K_POS = "vid_pos";
    static final long FRESH_MS = 30L * 60L * 1000L;
    // s581: 유튜브 '오류 152'(앱 안 플레이어가 누군지 안 밝힘) — 유튜브 규칙대로 플레이어 화면의 주소(= Referer · origin)를 앱 아이디(https://com.dullyyj.subway)로 둔다.
    static final String ORIGIN = "https://com.dullyyj.subway";
    private static final Pattern ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");

    static boolean okId(String id) { return id != null && ID.matcher(id).matches(); }

    /** RSS 글 → {id, 제목} 목록(순서 그대로 · 최신이 먼저). 이상한 항목은 건너뛴다. 최대 50편. */
    static List<String[]> parse(String xml) {
        List<String[]> out = new ArrayList<String[]>();
        if (xml == null) return out;
        Matcher e = Pattern.compile("<entry>([\\s\\S]*?)</entry>").matcher(xml);
        while (e.find() && out.size() < 50) {
            String b = e.group(1);
            Matcher mi = Pattern.compile("<yt:videoId>([^<]+)</yt:videoId>").matcher(b);
            Matcher mt = Pattern.compile("<title>([^<]*)</title>").matcher(b);
            if (!mi.find()) continue;
            String id = mi.group(1).trim();
            if (!okId(id)) continue;
            String t = mt.find() ? unxml(mt.group(1)).trim() : "";
            out.add(new String[] { id, clean(t) });
        }
        return out;
    }
    static String unxml(String s) {
        return s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'").replace("&amp;", "&");
    }
    /** 제목: 줄바꿈 · 탭 없이 · 80자까지. */
    static String clean(String t) {
        String s = t == null ? "" : t.replace('\t', ' ').replace('\n', ' ').replace('\r', ' ').trim();
        return s.length() > 80 ? s.substring(0, 80) : s;
    }
    /** 폰에 남길 글. */
    static String pack(List<String[]> v) {
        StringBuilder b = new StringBuilder();
        for (String[] x : v) b.append(x[0]).append('\t').append(clean(x[1])).append('\n');
        return b.toString();
    }
    static List<String[]> unpack(String s) {
        List<String[]> out = new ArrayList<String[]>();
        if (s == null) return out;
        for (String line : s.split("\n")) {
            int i = line.indexOf('\t');
            if (i <= 0) continue;
            String id = line.substring(0, i);
            if (okId(id)) out.add(new String[] { id, line.substring(i + 1) });
        }
        return out;
    }
    /** 제목에서 '#Shorts' 같은 꼬리표를 뺀 보이는 제목. */
    static String shown(String t) {
        String s = t == null ? "" : t.replaceAll("(?i)\\s*#shorts\\b", "").trim();
        return s.length() == 0 ? (t == null ? "" : t) : s;
    }

    /**
     * 손을 뗐을 때 갈 칸. cur = 지금 칸, off = 끌어 올린 거리(위로 끌면 +, px), h = 칸 높이(px), v = 손 뗄 때 빠르기(위로 +, px/초), n = 편 수.
     * 칸 높이의 18% 넘게 끌었거나 빠르게 튕기면(초당 900px) 그쪽으로 한 칸. 끝에서는 더 못 간다.
     */
    static int settle(int cur, float off, float h, float v, int n) {
        if (n <= 0) return 0;
        int to = cur;
        if (off > h * .18f || v > 900f) to = cur + 1;
        else if (off < -h * .18f || v < -900f) to = cur - 1;
        return Math.max(0, Math.min(n - 1, to));
    }
    /** 끝에서 더 끌면 저항(고무줄): 끌린 거리의 35%만. */
    static float rubber(int cur, float off, int n) {
        if ((cur <= 0 && off < 0) || (cur >= n - 1 && off > 0)) return off * .35f;
        return off;
    }

    /** 섬네일 주소(유튜브 공개 이미지). */
    static String thumb(String id) { return "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"; }
    /** 유튜브 앱 · 브라우저로 열 주소. */
    static String watch(String id) { return "https://www.youtube.com/shorts/" + id; }

    /** 재생 화면. 처음 id 를 띄우고, 바꿀 때는 go('id') · 멈출 때는 stop(). */
    static String html(String first) {
        String id = okId(first) ? first : "";
        return "<!DOCTYPE html><html><head><meta name=viewport content='width=device-width,initial-scale=1'><meta name=referrer content='strict-origin-when-cross-origin'>"
            + "<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p{position:fixed;left:0;top:0;width:100%;height:100%}</style></head><body><div id=p></div>"
            + "<script>var pl=null,want='" + id + "',ready=false;"
            + "function onYouTubeIframeAPIReady(){pl=new YT.Player('p',{width:'100%',height:'100%',videoId:want,"
            + "playerVars:{playsinline:1,autoplay:1,rel:0,modestbranding:1,fs:0,loop:1,playlist:want,origin:'" + ORIGIN + "',widget_referrer:'" + ORIGIN + "'},"
            + "events:{onReady:function(e){ready=true;try{e.target.getIframe().setAttribute('referrerpolicy','strict-origin-when-cross-origin');}catch(x){}e.target.playVideo();},onStateChange:function(e){if(e.data===0){e.target.seekTo(0);e.target.playVideo();}}}});}"
            + "function go(v){want=v;if(ready&&pl&&pl.loadVideoById){pl.loadVideoById(v);}}"
            + "function stop(){if(ready&&pl&&pl.pauseVideo){pl.pauseVideo();}}"
            + "function play(){if(ready&&pl&&pl.playVideo){pl.playVideo();}}"
            + "</script><script src='https://www.youtube.com/iframe_api'></script></body></html>";
    }
}
