package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

import java.util.List;

/**
 * 길동무 친구와 대화하기 — 순수 계산(안드로이드를 쓰지 않아 JVM 에서 시험한다). s555 (YJ 2026-12-23).
 *
 *   · 친구 8명의 이름 · 그림 시트 id · 처음 인사.
 *   · 먼저 말 걸기: 출퇴근 시각(출퇴근 브리핑 설정의 시각 · 요일) + 30분(대중교통을 타고 가는 중)에 친구가 먼저 말을 건다.
 *     그 전 3시간 안에 친구 대화를 열었으면 건너뛴다. 쉬는 날은 서버(/friend/hello 의 rest)가 알려 준다.
 *   · 시각은 한국 시간(UTC+9) 기준이다. 지금 시각은 부르는 쪽이 넣는다.
 */
public final class FriendCore {
    private FriendCore() {}

    public static final String[] NAMES = { "히푸", "챙", "둘숑", "두덩", "죽순", "러블", "뽀푸", "독슐" };
    /** 그림 시트 id(assets/chars3d/<id>_pose.webp) — 히푸 = 옛 이름 뽀송(bbosong) · 둘숑 = 돌솜(dolsom) · 독슐 = 술(sul). */
    public static final String[] IDS = { "bbosong", "chaeng", "dolsom", "dudung", "juksun", "lovel", "ppopu", "sul" };
    public static final String[] ABOUT = {
        "데이지를 꽂은 깔끔이 아기 하마", "매일 조금씩 자라는 올챙이", "신나면 뛰어다니는 비숑", "지하철 터널을 좋아하는 두더지",
        "먹는 게 제일 좋은 잠꾸러기 판다", "느긋한 러시안블루 고양이", "인사 담당 푸들", "하늘과 날씨 담당 독수리"
    };
    static final String[] HI = {
        "안녕하세요, 히푸예요. 오늘은 어떤 신발 신고 나왔어요?",
        "안녕하세요! 챙이에요. 오늘 하루도 조금씩 같이 가 봐요.",
        "우와, 왔어요? 둘숑이에요! 오늘 무슨 일 있었어요?",
        "안녕하세요… 두덩이에요. 오늘 지하철은 어땠어요?",
        "냠, 죽순이에요! 오늘 맛있는 거 먹었어요?",
        "왔어요? 러블이에요. 오늘은 천천히 이야기해요.",
        "반가워요! 뽀푸예요. 오늘 하루 어땠어요?",
        "독슐이야. 오늘 하늘 봤어? 하루는 어땠어?"
    };
    /**
     * s561 (YJ 2026-12-24 "길동무 친구대화 화면은 친구에 따라 테마를 다르게 해줘(친구의 특성에 맞게 귀엽게)"): 친구마다 바탕 · 말풍선 · 강조색과 바탕 무늬.
     * 값 = { 바탕, 친구 말풍선, 강조(내 말풍선 · 단추), 강조 위 글자, 무늬 색 } · 무늬 = DECO(아래 이름).
     */
    public static final int[][] THEME = {
        { 0xFFFFF5FA, 0xFFFFFFFF, 0xFFF48FB1, 0xFFFFFFFF, 0xFFF8BBD0 },          // 히푸: 데이지 · 분홍(깔끔이 아기 하마)
        { 0xFFE6FAFA, 0xFFFFFFFF, 0xFF26C6DA, 0xFFFFFFFF, 0xFF80DEEA },          // 챙: 물방울 · 민트(올챙이)
        { 0xFFFFF8E7, 0xFFFFFFFF, 0xFFFFA726, 0xFFFFFFFF, 0xFFFFE0B2 },          // 둘숑: 발자국 · 주황(신나는 비숑)
        { 0xFFF4ECE4, 0xFFFFFDFB, 0xFF8D6E63, 0xFFFFFFFF, 0xFFD7CCC8 },          // 두덩: 흙 · 갈색(두더지 땅굴)
        { 0xFFEEF8EC, 0xFFFFFFFF, 0xFF66BB6A, 0xFFFFFFFF, 0xFFC8E6C9 },          // 죽순: 대나무 잎 · 초록(판다)
        { 0xFFEFF1F8, 0xFFFFFFFF, 0xFF7986CB, 0xFFFFFFFF, 0xFFC5CAE9 },          // 러블: 별 · 차분한 남보라(러시안블루)
        { 0xFFFFF3EC, 0xFFFFFFFF, 0xFFFF8A65, 0xFFFFFFFF, 0xFFFFCCBC },          // 뽀푸: 하트 · 살구(인사 담당 푸들)
        { 0xFFEAF2FF, 0xFFFFFFFF, 0xFF5C8DF6, 0xFFFFFFFF, 0xFFBBDEFB }           // 독슐: 구름 · 하늘(독수리)
    };
    public static final String[] DECO = { "daisy", "bubble", "paw", "pebble", "leaf", "star", "heart", "cloud" };
    public static int[] theme(int i) { return THEME[i >= 0 && i < THEME.length ? i : 0]; }
    /** 바탕 무늬 자리(0~1 비율) — 친구마다 다르지만 늘 같은 자리(무작위 아님). { x, y, 크기(0.6~1.4), 회전(도) } × n. */
    public static float[][] decoSpots(int i, int n) {
        float[][] out = new float[n][4];
        long h = 0x9E3779B97F4A7C15L * (i + 7);
        for (int k = 0; k < n; k++) {
            h ^= h << 13; h ^= h >>> 7; h ^= h << 17;
            float a = ((h >>> 11) & 0xFFFF) / 65535f, b = ((h >>> 27) & 0xFFFF) / 65535f, c = ((h >>> 43) & 0xFF) / 255f;
            out[k][0] = (k % 4 + 0.15f + a * 0.7f) / 4f;
            out[k][1] = (k / 4 + 0.15f + b * 0.7f) / ((n + 3) / 4f);
            out[k][2] = 0.6f + c * 0.8f;
            out[k][3] = (a - 0.5f) * 70f;
        }
        return out;
    }
    public static final String K_CUR = "fr_cur", K_OPEN = "fr_open_at", K_NUDGE = "fr_nudge", K_LEFT = "fr_left", K_HIST = "fr_h_";
    public static final long QUIET_MS = 3L * 3600L * 1000L, KST_MS = 9L * 3600L * 1000L, DAY_MS = 24L * 3600L * 1000L;
    public static final int AFTER_MIN = 30, HIST_MAX = 80, SEND_LINES = 12;

    public static int index(String name) {
        if (name == null) return -1;
        String t = name.trim();
        for (int i = 0; i < NAMES.length; i++) if (NAMES[i].equals(t)) return i;
        return -1;
    }
    public static String hi(int i) { return i >= 0 && i < HI.length ? HI[i] : HI[0]; }
    /** 지금 고른 친구(저장값) — 없으면 날마다 돌아가며. */
    public static int pick(String saved, long nowMs) {
        int i = index(saved);
        if (i >= 0) return i;
        long d = Math.floorDiv(nowMs + KST_MS, DAY_MS);
        return (int) Math.floorMod(d, (long) NAMES.length);
    }
    public static boolean nudgeOn(String v) { return !"0".equals(v); }
    /** 이번에 먼저 말을 걸어도 되나 — 최근 3시간 안에 친구 대화를 열었으면 조용히. */
    public static boolean quiet(long lastOpenMs, long nowMs) { return lastOpenMs > 0 && nowMs - lastOpenMs < QUIET_MS; }
    /** 한국 시각의 시(0~23)로 인사 칸. */
    public static String slotOf(long nowMs) {
        int h = (int) Math.floorMod(Math.floorDiv(nowMs + KST_MS, 3600000L), 24L);
        if (h >= 5 && h < 11) return "am";
        if (h >= 11 && h < 17) return "day";
        if (h >= 17 && h < 22) return "pm";
        return "night";
    }
    static int minutes(String hm) {
        try {
            if (hm == null || hm.length() != 5 || hm.charAt(2) != ':') return -1;
            int h = Integer.parseInt(hm.substring(0, 2)), m = Integer.parseInt(hm.substring(3));
            return h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : -1;
        } catch (NumberFormatException e) { return -1; }
    }
    /**
     * 다음 '먼저 말 걸기' 시각과 칸. morn · eve = 'HH:MM'(출퇴근 브리핑 설정) · days = 0(일)~6(토) — 비었으면 매일.
     * @return { 시각(ms), 0 = 아침(am) · 1 = 저녁(pm) } · 못 찾으면 null
     */
    public static long[] next(long nowMs, String morn, String eve, List<Integer> days) {
        int[] mins = { minutes(morn), minutes(eve) };
        long base = Math.floorDiv(nowMs + KST_MS, DAY_MS) * DAY_MS - KST_MS;          // 오늘 한국 0시(UTC ms)
        for (int d = 0; d < 9; d++) {
            long day0 = base + d * DAY_MS;
            int dow = (int) Math.floorMod(Math.floorDiv(day0 + KST_MS, DAY_MS) + 4L, 7L);          // 1970-01-01 = 목(4)
            if (days != null && !days.isEmpty() && !days.contains(Integer.valueOf(dow))) continue;
            for (int k = 0; k < 2; k++) {
                if (mins[k] < 0) continue;
                long t = day0 + (mins[k] + AFTER_MIN) * 60000L;
                if (t > nowMs + 60000L) return new long[] { t, k };
            }
        }
        return null;
    }
    public static String helloPath(String name, String slot) { return "/friend/hello?f=" + ShellCore.enc(name) + "&slot=" + ShellCore.enc(slot); }
    /** POST /friend/chat 본문. hist = { 나(1)/친구(0), 말 } 최근 줄들. */
    public static String chatBody(String dev, String name, List<String[]> hist, String text) {
        StringBuilder h = new StringBuilder("[");
        int from = hist == null ? 0 : Math.max(0, hist.size() - SEND_LINES);
        if (hist != null) for (int i = from; i < hist.size(); i++) {
            String[] r = hist.get(i);
            if (r == null || r.length < 2) continue;
            if (h.length() > 1) h.append(',');
            h.append('[').append("1".equals(r[0]) ? 1 : 0).append(',').append(ShellCore.q(r[1])).append(']');
        }
        h.append(']');
        return "{\"dev\":" + ShellCore.q(dev) + ",\"f\":" + ShellCore.q(name) + ",\"h\":" + h + ",\"t\":" + ShellCore.q(text) + "}";
    }
}
