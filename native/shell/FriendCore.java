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
    // ── s567 (YJ "원 안에 있는 길동무 친구들은 얼굴을 보여 주되, 살아 있는 것처럼 해 줘"): 프로필 얼굴 자르기 · 살아 있는 움직임(FriendFace 가 그린다) ──
    /** 웃는 자세 칸(ARGB 픽셀 w×h)에서 얼굴 자리를 정사각형으로 고른다: {x, y, 변}. 그림이 있는 자리의 위쪽 — 머리 — 를 가운데에 둔다. */
    public static int[] faceCrop(int[] px, int w, int h) {
        int x0 = w, x1 = -1, y0 = h, y1 = -1;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) if (((px[y * w + x] >>> 24) & 255) > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < 0) { int sd = Math.min(w, h); return new int[] { (w - sd) / 2, (h - sd) / 2, sd }; }
        int bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        int side = (int) Math.round(Math.max(bh * .6, Math.min(bw, bh) * .7));
        side = Math.max(8, Math.min(side, Math.min(w, h)));
        long sx = 0, n = 0; int yEnd = Math.min(h, y0 + (int) (side * .8));
        for (int y = y0; y < yEnd; y++) for (int x = x0; x <= x1; x++) if (((px[y * w + x] >>> 24) & 255) > 40) { sx += x; n++; }
        double cx = n > 0 ? (double) sx / n : (x0 + x1) / 2.0;
        int x = (int) Math.round(cx - side / 2.0), y = (int) Math.round(y0 - side * .06);
        x = Math.max(0, Math.min(w - side, x)); y = Math.max(0, Math.min(h - side, y));
        return new int[] { x, y, side };
    }
    // s569 (YJ "캐릭터들 얼굴이 다 보이게 해야지. 얼굴 위주로 눈 뜨고 웃고 눈 감고 이렇게 살아 있는 것처럼"):
    //   친구마다 자세 시트(<id>_pose, 4×2 칸, 칸 256px)에서 [눈 뜬 얼굴, 웃는 얼굴, 눈 감은 얼굴] 칸과 얼굴 자리 {칸, 가운데 x, 가운데 y, 변}(원본 칸 픽셀)을 직접 골라 두었다.
    //   (그림 위쪽을 자동으로 자르면 둘숑 · 뽀푸 · 러블 · 독슐처럼 얼굴이 옆을 보는 친구는 털 · 귀 · 날개만 보였다.)  순서는 IDS 와 같다.
    public static final int[][][] FACE = {
            { { 0, 130, 132, 140 }, { 6, 130, 132, 140 }, { 1, 130, 132, 140 } },   // bbosong
            { { 0, 158, 150, 150 }, { 2, 165, 125, 150 }, { 5, 163, 140, 150 } },   // chaeng
            { { 0, 145, 135, 140 }, { 2, 165, 108, 140 }, { 5, 160, 118, 140 } },   // dolsom
            { { 0, 132, 102, 135 }, { 2, 138, 85, 135 }, { 1, 138, 110, 135 } },   // dudung
            { { 0, 128, 128, 125 }, { 2, 133, 103, 125 }, { 1, 133, 122, 125 } },   // juksun
            { { 0, 138, 112, 160 }, { 2, 148, 112, 160 }, { 5, 148, 108, 160 } },   // lovel
            { { 0, 145, 125, 140 }, { 2, 163, 102, 140 }, { 5, 163, 110, 140 } },   // ppopu
            { { 0, 148, 155, 112 }, { 3, 158, 160, 112 }, { 1, 158, 160, 112 } }   // sul
    };
    // s571 (YJ "독슐 등 다 부자연스러워. 그래픽 좋게 하고 자연스럽게 게임 캐릭터가 움직이듯이 끊김 없이 해 줘"):
    //   서로 다른 자세 칸을 바꿔 끼우면(눈 뜸 · 웃음 · 눈 감음) 머리 각도 · 몸이 매번 달라 튀어 보였다. 이제는 상자 안과 같은 걷기 시트(<id>.webp, 4×4 = 16칸)를
    //   원본 화질로 읽어 얼굴 자리만 잘라, 끊김 없이 이어지는 16칸 동작(날갯짓 · 털 들썩 · 고개 끄덕)을 그대로 돌린다 — 게임 캐릭터의 대기 동작처럼.
    //   얼굴 자리 {가운데 x, 가운데 y, 변}(걷기 칸 256px 기준) · 순서는 IDS 와 같다. 빠르기는 상자 안 fps 의 0.7배(제자리에서 차분하게).
    public static final int[][] WALK_FACE = {
            { 128, 105, 140 },   // bbosong 히푸
            { 155, 130, 150 },   // chaeng 챙
            { 165, 110, 140 },   // dolsom 둘숑
            { 128, 95, 130 },    // dudung 두덩
            { 130, 108, 130 },   // juksun 죽순
            { 165, 115, 155 },   // lovel 러블
            { 170, 125, 130 },   // ppopu 뽀푸
            { 160, 112, 118 }    // sul 독슐
    };
    public static final double IDLE_SPEED = .7;
    // s572 (YJ "표정도 중간중간 랜덤으로 바뀌어야 해. 고성능 게임처럼 안 어색하게"):
    //   표정 칸(웃음 · 눈 감음)을 걷기 16칸 각각에 맞춰 미리 맞춰 둔 자리(이 PC 에서 그림을 겹쳐 가장 잘 맞는 배율 · 위치를 찾았다)에서 잘라
    //   지금 걷기 칸 위에 겹쳐 그린다 — 어느 칸에서 바뀌어도 머리 자리가 맞아 튀지 않는다.
    //   EXPR_CELL[친구] = {웃음 칸, 눈 감음 칸} · EXPR_AT[친구][걷기 칸] = {웃음 x, y, 변, 눈 감음 x, y, 변}(자세 칸 256px 기준).
    public static final int[][] EXPR_CELL = { { 6, 1 }, { 2, 5 }, { 2, 5 }, { 2, 1 }, { 2, 1 }, { 2, 5 }, { 2, 5 }, { 3, 1 } };
    public static final int[][][] EXPR_AT = {
            { {120,134,139,122,133,139}, {121,134,139,121,133,139}, {122,133,139,122,133,141}, {122,133,139,122,133,141}, {121,132,139,122,132,141}, {122,132,139,122,132,141}, {122,133,139,122,133,141}, {121,133,139,121,132,139}, {120,134,139,122,133,139}, {119,134,139,121,133,139}, {117,133,137,119,133,139}, {117,134,139,118,133,139}, {116,134,139,117,133,139}, {117,133,139,118,131,137}, {118,134,139,119,131,137}, {119,134,139,120,133,139} },   // bbosong
            { {154,109,149,153,125,149}, {154,114,147,153,129,149}, {154,117,149,154,132,152}, {155,115,150,154,131,153}, {156,112,152,155,128,153}, {157,107,150,157,122,152}, {158,105,152,158,121,152}, {160,106,149,159,122,152}, {160,111,149,159,127,152}, {160,115,149,158,131,153}, {159,117,149,158,133,152}, {158,116,152,157,131,152}, {157,110,149,156,126,153}, {156,105,149,155,121,152}, {155,103,149,154,120,152}, {154,105,149,154,121,152} },   // chaeng
            { {164,99,141,163,117,141}, {163,108,144,162,125,150}, {163,113,144,160,130,154}, {162,113,147,159,130,154}, {161,108,146,159,125,151}, {161,100,141,160,118,143}, {163,93,133,164,112,130}, {167,89,119,169,106,116}, {163,92,127,165,110,125}, {164,98,122,164,116,127}, {167,102,118,166,120,122}, {169,104,112,167,120,122}, {168,101,118,165,119,126}, {165,97,127,165,115,127}, {164,93,133,165,111,129}, {165,92,130,167,110,127} },   // dolsom
            { {125,80,133,136,102,133}, {128,80,131,139,108,135}, {129,82,134,141,110,137}, {130,85,135,142,111,137}, {131,85,137,143,111,137}, {131,85,137,142,110,135}, {130,83,134,140,108,135}, {129,81,133,137,103,133}, {125,82,135,138,110,140}, {123,84,134,133,103,133}, {121,88,135,131,104,133}, {120,88,134,129,104,129}, {120,88,135,129,104,129}, {120,87,134,129,104,133}, {121,86,135,131,104,133}, {122,83,133,133,104,133} },   // dudung
            { {129,95,131,122,134,134}, {129,93,129,123,132,133}, {130,91,129,123,130,133}, {130,90,129,123,129,133}, {129,91,129,122,130,133}, {130,91,129,123,130,133}, {130,92,129,123,131,133}, {129,93,129,123,132,133}, {129,95,131,122,134,134}, {127,94,129,120,133,133}, {126,92,129,120,132,133}, {125,92,131,118,131,134}, {124,93,131,117,131,133}, {124,92,129,118,132,134}, {126,93,129,119,132,133}, {127,94,129,120,133,133} },   // juksun
            { {165,115,152,162,109,152}, {165,118,152,162,112,152}, {164,121,153,162,113,152}, {163,120,153,161,112,152}, {163,116,153,160,109,152}, {162,118,153,160,110,152}, {163,117,152,160,111,152}, {164,117,152,161,111,152}, {165,116,152,162,110,152}, {167,118,152,164,113,152}, {168,120,152,164,115,152}, {168,119,152,165,113,152}, {168,115,152,164,110,152}, {167,117,152,164,111,152}, {166,117,152,163,111,152}, {166,116,152,163,110,152} },   // lovel
            { {171,118,127,166,138,143}, {170,128,131,167,146,139}, {170,134,131,165,155,147}, {167,134,135,165,157,150}, {166,129,135,163,155,153}, {168,121,129,166,139,138}, {167,111,127,165,138,146}, {168,103,120,164,133,143}, {168,109,118,164,139,144}, {170,116,114,167,137,127}, {173,120,107,172,149,121}, {173,121,107,177,157,105}, {173,119,111,172,148,125}, {171,116,117,170,137,129}, {168,111,126,166,139,146}, {170,107,125,168,134,142} },   // ppopu
            { {156,149,123,154,150,125}, {156,147,123,155,146,124}, {156,143,120,155,144,123}, {155,142,123,155,142,123}, {155,142,123,155,141,123}, {155,143,123,155,143,123}, {156,144,120,155,145,123}, {156,148,123,155,147,123}, {156,151,123,155,151,125}, {157,154,120,155,154,123}, {156,157,123,154,155,119}, {156,158,120,154,157,120}, {155,158,123,154,157,119}, {156,158,120,154,156,119}, {155,155,119,154,154,119}, {156,153,120,154,152,122} }   // sul
    };
    /**
     * 살아 있는 얼굴의 시간표(FriendFace 가 매 박자 부른다). 무작위지만 씨앗(seed)이 같으면 늘 같다 — 시험할 수 있다.
     *   · 평소: 걷기 16칸이 끊김 없이 돈다(fps × 0.7).
     *   · 2.2~6.7초마다 무작위로 표정: 깜빡(62%, 그중 30%는 두 번 깜빡) 또는 웃음(1.1~2.5초).
     *   · 표정은 그 순간의 걷기 칸에 맞춰 겹쳐 나타나고(깜빡 .06초 · 웃음 .14초) 사라진다. 바뀌는 순간 몸이 살짝 움찔(찌그러짐)해 바뀜이 자연스럽다.
     *   · 웃는 동안에는 걷기를 멈추고 고개만 천천히 갸웃한다.
     */
    public static final class FaceLife {
        long rs; final int fps;                                                     // 작은 난수(xorshift) — 씨앗이 같으면 늘 같다
        double rnd() { rs ^= rs << 13; rs ^= rs >>> 7; rs ^= rs << 17; return ((rs >>> 11) & ((1L << 53) - 1)) / (double) (1L << 53); }
        double walk, last = -1, ph0, next, fade, hold, sqT0 = -9; int phase, expr; boolean again;
        public FaceLife(long seed, int fps) { rs = seed * 0x9E3779B97F4A7C15L + 0x2545F4914F6CDD1DL; if (rs == 0) rs = 1; for (int i = 0; i < 4; i++) rnd(); this.fps = Math.max(1, fps); next = 1.5 + rnd() * 3; }
        /** now 초 → {걷기 칸, 표정(0 없음 · 1 웃음 · 2 눈 감음), 표정 비율 0~1, 세로 배율, 기울기(도)}. */
        public double[] step(double now) {
            double dt = last < 0 ? 0 : Math.max(0, Math.min(.1, now - last)); last = now;
            double mix = 0;
            if (phase == 0) {
                walk += dt * fps * IDLE_SPEED;
                if (now >= next) { expr = again ? 2 : (rnd() < .62 ? 2 : 1); if (!again && expr == 2 && rnd() < .3) again = true; else again = false; fade = expr == 2 ? .06 : .14; hold = expr == 2 ? .08 : 1.1 + rnd() * 1.4; phase = 1; ph0 = now; sqT0 = now; }
            }
            if (phase == 1) { mix = Math.min(1, (now - ph0) / fade); if (mix >= 1) { phase = 2; ph0 = now; } }
            else if (phase == 2) { mix = 1; if (now - ph0 >= hold) { phase = 3; ph0 = now; } }
            else if (phase == 3) { mix = Math.max(0, 1 - (now - ph0) / fade); if (mix <= 0) { phase = 0; next = now + (again ? .12 : 2.2 + rnd() * 4.5); } }
            double sq = now - sqT0 < .18 ? 1 - .03 * Math.sin(Math.PI * (now - sqT0) / .18) : 1;
            double tilt = expr == 1 ? 2.5 * Math.sin(2 * Math.PI * (now - ph0) / 1.6) * mix : 0;
            int frame = (int) (((long) Math.floor(walk) % 16 + 16) % 16);
            return new double[] { frame, phase == 0 ? 0 : expr, mix, sq * breath(now), tilt };
        }
    }
    /** t 초에 보일 걷기 칸(0~15) — 친구 fps × 0.7 로 끊김 없이 돈다. */
    public static int idleFrame(double t, int fps) { long f = (long) Math.floor(t * Math.max(1, fps) * IDLE_SPEED); return (int) (((f % 16) + 16) % 16); }
    /** 아주 작은 숨쉬기(세로 배율) — 칸 동작 위에 살짝만. */
    public static double breath(double t) { return 1 + .012 * Math.sin(2 * Math.PI * t / 2.6); }
    /** t 초의 표정: 0 눈 뜸 · 1 웃음 · 2 눈 감음. 8초마다 — 눈을 뜨고 있다가 깜빡(0.15초) · 웃고 · 두 번 깜빡. 세 번째 8초마다 웃기 전에 잠깐 졸듯 눈을 감는다. */
    public static int exprAt(double t) {
        double p = t - Math.floor(t / 8.0) * 8.0; long c = (long) Math.floor(t / 8.0);
        if (p >= 1.2 && p < 1.35) return 2;
        if (c % 3 == 2 && p >= 3.6 && p < 4.8) return 2;
        if (p >= (c % 3 == 2 ? 4.8 : 3.6) && p < 5.2) return 1;
        if ((p >= 6.3 && p < 6.45) || (p >= 6.6 && p < 6.75)) return 2;
        return 0;
    }
    // s570 (YJ "살짝씩 움직이면서 표정이 변해야 해. 그래야 살아 있는 것처럼 느끼지"): 표정은 뚝 바뀌지 않고 겹쳐 바뀌고(깜빡임 .06초 · 웃음 .22초),
    //   표정에 맞춰 몸도 살짝 반응한다 — 웃을 때 들썩이며 키득키득(좌우로 흔들) · 졸 때 고개를 꾸벅 · 깜빡일 때 아주 살짝 움찔.
    /** 표정 겹치기: {앞 표정, 뒤 표정, 뒤 표정의 비율 0~1}. */
    public static double[] exprBlend(double t) {
        int now = exprAt(t);
        double fade = .22, back = t - fade;
        int prev = exprAt(back);
        if (prev == now) { int p2 = exprAt(t - .06); if (p2 == now) return new double[] { now, now, 1 }; prev = p2; fade = .06; back = t - fade; }
        if (prev != 1 && now != 1) { fade = .06; back = t - fade; prev = exprAt(back); if (prev == now) return new double[] { now, now, 1 }; }
        double lo = back, hi = t;                                                       // 바뀐 때를 찾는다
        for (int i = 0; i < 12; i++) { double mid = (lo + hi) / 2; if (exprAt(mid) == now) hi = mid; else lo = mid; }
        double w = Math.max(0, Math.min(1, (t - hi) / fade));
        return new double[] { exprAt(lo), now, w };
    }
    /** 살아 있는 움직임 + 표정 반응(t 초): lifeAt 에 웃음 들썩 · 졸음 꾸벅 · 깜빡 움찔을 더한다. */
    public static double[] alive(double t) {
        double[] v = lifeAt(t);
        double p = t - Math.floor(t / 8.0) * 8.0; long c = (long) Math.floor(t / 8.0);
        double s0 = c % 3 == 2 ? 4.8 : 3.6, s1 = 5.2;
        if (p >= s0 - .15 && p < s1 + .25) {                                             // 웃음: 살짝 들썩 · 키득키득
            double u = (p - (s0 - .15)) / (s1 + .25 - (s0 - .15)), env = Math.sin(Math.PI * u);
            v[1] -= .035 * env; v[4] *= 1 + .025 * env; v[2] += 3.5 * Math.sin(2 * Math.PI * 2.2 * (p - s0)) * env;
        }
        if (c % 3 == 2 && p >= 3.45 && p < 4.95) {                                        // 졸음: 고개를 꾸벅
            double u = (p - 3.45) / 1.5, env = Math.sin(Math.PI * u);
            v[1] += .03 * env; v[2] -= 5 * env;
        }
        for (double b : new double[] { 1.2, 6.3, 6.6 }) {                                  // 깜빡: 아주 살짝 움찔
            if (p >= b - .05 && p < b + .25) { double u = (p - (b - .05)) / .3; v[1] += .008 * Math.sin(Math.PI * u); }
        }
        return v;
    }
    /** 살아 있는 움직임(t 초): {dx, dy(크기에 대한 비율, 위로 −), 기울기(도), 가로 배율, 세로 배율}. 숨쉬기 · 고개 갸웃 · 가끔 두리번 · 가끔 폴짝. */
    public static double[] lifeAt(double t) {
        double b = Math.sin(2 * Math.PI * t / 2.8);
        double sx = 1 - .015 * b, sy = 1 + .03 * b;
        double rot = 4 * Math.sin(2 * Math.PI * t / 5.3);
        double dx = 0, dy = 0;
        double p = t - Math.floor(t / 7.0) * 7.0;
        if (p >= 3.5 && p < 5.0) dx = .05 * Math.sin(Math.PI * (p - 3.5) / 1.5) * (((long) Math.floor(t / 7.0)) % 2 == 0 ? 1 : -1);
        double q = t - Math.floor(t / 9.3) * 9.3;
        if (q < .5) dy = -.12 * Math.sin(Math.PI * q / .5);
        else if (q < .75) { double v = Math.sin(Math.PI * (q - .5) / .25); sy *= 1 - .06 * v; sx *= 1 + .045 * v; }
        return new double[] { dx, dy, rot, sx, sy };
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
