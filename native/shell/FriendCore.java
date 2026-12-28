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
    public static final double IDLE_SPEED = 1.0;                                  // s573 .45 · s574 .675 · s576: 1배(친구 원래 fps 그대로, YJ "다시 1배로") · 120Hz 유지 · 칸 사이는 겹쳐 그려 끊김 없이
    // s572 (YJ "표정도 중간중간 랜덤으로 바뀌어야 해. 고성능 게임처럼 안 어색하게"):
    //   표정 칸(웃음 · 눈 감음)을 걷기 16칸 각각에 맞춰 미리 맞춰 둔 자리(이 PC 에서 그림을 겹쳐 가장 잘 맞는 배율 · 위치를 찾았다)에서 잘라
    //   지금 걷기 칸 위에 겹쳐 그린다 — 어느 칸에서 바뀌어도 머리 자리가 맞아 튀지 않는다.
    //   EXPR_CELL[친구] = {웃음, 눈 감음, 입 벌려 웃음, 찡긋(><)} · EXPR_AT[친구][걷기 칸] = 표정마다 {x, y, 변}(자세 칸 256px 기준). s573: 표정 2 → 4가지.
    public static final int[][] EXPR_CELL = { { 6, 1, 4, 5 }, { 2, 5, 4, 3 }, { 2, 5, 4, 2 }, { 2, 1, 4, 3 }, { 2, 1, 4, 3 }, { 2, 5, 4, 3 }, { 2, 5, 4, 3 }, { 3, 1, 5, 3 } };
    public static final int[][][] EXPR_AT = {
            { {120,135,140,122,131,137,135,129,144,127,105,141}, {122,133,137,121,133,139,137,129,144,127,105,141}, {122,133,137,121,133,139,137,129,144,129,105,144}, {122,131,137,121,133,141,137,129,144,127,103,141}, {122,131,137,123,133,143,135,127,144,127,103,141}, {122,131,137,121,131,139,137,127,144,127,103,141}, {122,131,137,121,133,141,137,129,144,127,103,141}, {122,133,137,121,133,141,137,129,144,127,105,141}, {120,135,140,122,131,137,135,129,144,127,105,141}, {120,133,137,120,133,137,133,129,143,127,106,143}, {118,133,136,119,133,139,133,129,143,127,106,143}, {116,135,140,118,131,137,131,127,141,125,107,144}, {116,133,137,118,131,137,131,127,141,123,105,141}, {118,131,134,118,131,137,131,127,141,125,105,144}, {118,133,137,120,131,137,133,129,144,127,106,143}, {119,135,141,120,131,137,133,129,143,127,106,143} },
            { {154,109,147,153,124,149,154,124,147,156,134,147}, {154,115,147,153,130,152,154,128,147,156,138,147}, {154,117,150,155,132,152,155,130,149,156,140,147}, {155,116,152,155,130,153,153,130,153,155,140,152}, {157,112,152,155,128,153,155,128,153,155,138,153}, {157,108,152,157,124,153,157,122,152,157,134,155}, {157,105,153,157,122,153,159,120,149,159,132,153}, {160,107,147,159,122,153,158,121,147,161,132,149}, {159,110,149,159,128,153,158,126,147,161,136,149}, {159,114,149,157,132,153,160,130,147,162,140,147}, {160,117,147,157,132,153,158,132,150,160,142,147}, {158,115,150,157,130,153,158,130,150,159,140,149}, {157,110,149,157,126,152,157,126,152,159,136,152}, {157,106,149,155,122,153,157,120,149,157,132,152}, {156,103,147,153,120,153,154,119,150,155,130,153}, {154,105,147,153,120,149,153,120,149,155,132,152} },
            { {165,100,137,162,117,143,164,117,144,165,100,137}, {164,109,141,161,124,153,163,126,150,164,109,141}, {162,114,146,160,129,155,163,132,151,162,114,146}, {161,113,150,161,131,150,163,132,151,161,113,150}, {161,107,147,159,124,153,163,126,147,161,107,147}, {162,101,139,160,119,143,161,118,147,162,101,139}, {162,93,133,164,112,130,164,110,136,162,93,133}, {168,88,119,169,105,115,164,103,133,168,88,119}, {162,94,129,164,110,126,162,110,136,162,94,129}, {163,98,123,164,116,126,161,114,137,163,98,123}, {166,101,119,166,119,122,161,116,134,166,101,119}, {170,103,113,166,121,122,162,118,136,170,103,113}, {168,101,116,166,119,125,164,116,133,168,101,116}, {166,98,125,163,114,132,163,114,137,166,98,125}, {164,93,133,165,112,129,165,110,136,164,93,133}, {165,92,129,167,111,127,167,108,134,165,92,129} },
            { {126,80,133,136,103,133,126,94,131,130,118,135}, {128,80,133,138,108,137,128,95,133,132,118,135}, {130,82,133,140,110,137,128,94,129,134,116,131}, {130,84,134,142,112,137,130,94,129,136,120,133}, {130,84,135,142,112,137,132,95,133,136,120,133}, {130,84,135,142,110,137,130,94,129,136,120,133}, {130,84,134,140,106,137,130,96,131,136,121,137}, {128,80,133,138,104,129,128,95,133,134,119,137}, {125,82,137,138,109,140,126,91,127,130,119,137}, {124,84,133,134,106,134,125,93,127,127,119,137}, {121,87,137,132,105,133,121,95,127,126,122,135}, {120,88,135,130,104,129,121,97,127,124,124,135}, {120,88,135,128,106,129,121,97,127,122,124,135}, {120,88,135,130,104,129,121,97,127,124,122,135}, {121,87,137,130,105,133,123,95,127,126,122,135}, {122,82,134,134,103,133,124,95,133,127,119,137} },
            { {128,95,133,122,134,134,138,130,133,128,110,129}, {130,94,129,122,132,133,138,130,134,128,110,131}, {130,91,127,124,130,133,138,128,134,128,108,131}, {130,90,129,124,128,133,138,126,134,128,106,129}, {130,91,127,122,128,131,138,126,131,128,108,131}, {130,91,127,124,130,133,138,126,131,128,108,131}, {130,92,129,124,132,133,138,128,134,128,110,131}, {130,94,129,122,132,133,138,130,134,128,110,131}, {128,95,133,122,134,134,138,130,133,128,110,129}, {128,94,129,120,132,131,136,130,133,128,111,133}, {126,92,129,120,132,133,134,128,133,126,110,131}, {124,93,133,118,132,134,134,128,131,126,108,131}, {124,93,133,116,130,131,134,128,133,124,108,129}, {124,91,127,118,132,134,134,128,131,124,108,129}, {126,94,129,120,132,133,136,130,134,126,110,129}, {128,94,129,120,132,131,136,130,133,128,111,133} },
            { {166,115,152,161,109,153,165,111,153,168,124,158}, {164,119,152,161,113,153,163,113,153,168,127,158}, {165,121,153,161,113,153,163,115,153,168,129,158}, {163,119,153,161,113,153,163,115,153,167,127,157}, {163,117,153,159,109,157,160,110,158,167,123,157}, {163,117,153,159,111,153,160,112,158,166,126,158}, {163,119,153,159,111,153,161,113,153,167,125,157}, {163,117,153,160,111,152,163,113,153,168,126,158}, {166,115,152,161,111,153,163,111,153,168,124,158}, {166,119,152,163,113,153,166,113,152,169,129,157}, {167,121,153,165,115,153,167,117,153,171,129,157}, {168,119,152,165,113,153,167,115,153,171,129,157}, {167,117,153,165,111,153,167,111,153,171,125,157}, {167,117,153,163,111,153,165,113,153,171,127,157}, {167,117,153,163,111,153,165,113,153,169,127,157}, {165,117,153,163,111,153,165,113,153,168,126,158} },
            { {171,118,129,166,139,144,169,136,134,173,146,140}, {170,128,133,166,146,140,168,146,140,168,161,153}, {170,134,133,166,155,144,168,153,140,168,166,152}, {168,134,137,164,157,151,166,155,144,166,166,155}, {166,129,137,162,155,153,168,147,137,166,161,155}, {170,121,127,166,138,137,166,138,137,170,151,139}, {168,111,125,164,137,147,168,128,130,170,140,137}, {168,105,121,164,133,143,167,120,129,170,129,137}, {168,109,118,164,138,143,163,128,133,171,140,127}, {168,116,118,168,138,127,168,134,121,171,148,131}, {173,120,107,172,149,121,170,139,117,171,155,129}, {173,122,107,177,157,105,172,141,117,171,156,127}, {173,119,109,174,149,121,170,139,120,173,152,127}, {172,117,117,169,138,131,170,134,125,170,149,137}, {168,111,126,166,139,144,170,128,127,172,140,135}, {170,107,125,166,135,146,170,124,133,171,133,143} },
            { {157,148,119,155,149,124,155,145,123,157,148,119}, {155,147,123,155,147,126,155,138,117,155,147,123}, {155,144,122,155,143,120,154,136,116,155,144,122}, {155,142,124,155,143,123,155,134,117,155,142,124}, {155,142,124,155,142,126,155,134,117,155,142,124}, {157,142,124,155,143,123,155,134,117,157,142,124}, {157,144,122,155,145,123,156,136,113,157,144,122}, {155,147,120,155,147,123,155,140,119,155,147,120}, {157,151,124,155,151,124,155,142,117,157,151,124}, {157,153,119,155,153,122,155,147,120,157,153,119}, {157,157,122,155,155,120,155,151,124,157,157,122}, {157,159,122,155,157,123,153,151,120,157,159,122}, {155,157,120,155,157,119,153,153,123,155,157,120}, {155,157,119,155,157,122,153,151,120,155,157,119}, {155,155,120,155,155,123,155,151,124,155,155,120}, {157,153,122,155,153,123,155,147,123,157,153,122} },
    };
    /**
     * 살아 있는 얼굴의 시간표(FriendFace 가 매 박자 부른다). 무작위지만 씨앗(seed)이 같으면 늘 같다 — 시험할 수 있다.
     *   · 평소: 걷기 16칸이 끊김 없이 돈다(fps × 1, 칸 사이는 겹쳐 그림).
     *   · 3~7.5초마다 무작위로 표정 5가지: 깜빡 · 웃음 · 입 벌려 웃음 · 찡긋 · 졸음(s573).
     *   · 표정은 그 순간의 걷기 칸에 맞춰 겹쳐 나타나고(깜빡 .06초 · 웃음 .14초) 사라진다. 바뀌는 순간 몸이 살짝 움찔(찌그러짐)해 바뀜이 자연스럽다.
     *   · 웃는 동안에는 걷기를 멈추고 고개만 천천히 갸웃한다.
     */
    public static final class FaceLife {
        long rs; final int fps;                                                     // 작은 난수(xorshift) — 씨앗이 같으면 늘 같다
        double rnd() { rs ^= rs << 13; rs ^= rs >>> 7; rs ^= rs << 17; return ((rs >>> 11) & ((1L << 53) - 1)) / (double) (1L << 53); }
        double walk, last = -1, ph0, next, fade, hold, sqT0 = -9; int phase, expr, kind, nkind; boolean again, pending;
        int pickKind() { double r = rnd(); return r < .40 ? 0 : r < .60 ? 1 : r < .74 ? 3 : r < .87 ? 4 : 5; }   // 0 깜빡 · 1 웃음 · 3 입 벌려 웃음 · 4 찡긋 · 5 졸음
        public FaceLife(long seed, int fps) { rs = seed * 0x9E3779B97F4A7C15L + 0x2545F4914F6CDD1DL; if (rs == 0) rs = 1; for (int i = 0; i < 4; i++) rnd(); this.fps = Math.max(1, fps); next = 2 + rnd() * 3; nkind = pickKind(); }
        /** now 초 → {걷기 칸, 표정(0 없음 · 1 웃음 · 2 눈 감음 · 3 입 벌려 웃음 · 4 찡긋), 표정 비율 0~1, 세로 배율, 기울기(도), 다음 칸 겹침 0~1}. */
        public double[] step(double now) {
            double dt = last < 0 ? 0 : Math.max(0, Math.min(.1, now - last)); last = now;
            double mix = 0;
            if (phase == 0) {
                double before = walk; walk += dt * fps * IDLE_SPEED;
                if (now >= next) pending = true;
                if (pending && Math.floor(walk) != Math.floor(before)) {               // 걷기 칸 경계에서 시작 — 표정 자리가 그 칸과 꼭 맞는다
                    walk = Math.floor(walk); pending = false;
                    kind = nkind;                                                       // s577: 다음 표정은 미리 골라 둔다(고화질 칸을 미리 읽게)
                    if (!again && kind == 0 && rnd() < .25) again = true; else again = false;
                    expr = kind == 0 || kind == 5 ? 2 : kind;
                    fade = kind == 0 ? .09 : kind == 5 ? .35 : .28;
                    hold = kind == 0 ? .1 : kind == 1 ? 1.8 + rnd() * 1.4 : kind == 3 ? 1.3 + rnd() * 1.1 : kind == 4 ? 1.0 + rnd() * .8 : 1.2 + rnd() * .9;
                    phase = 1; ph0 = now; sqT0 = now;
                }
            }
            if (phase == 1) { mix = Math.min(1, (now - ph0) / fade); if (mix >= 1) { phase = 2; ph0 = now; } }
            else if (phase == 2) { mix = 1; if (now - ph0 >= hold) { phase = 3; ph0 = now; } }
            else if (phase == 3) { mix = Math.max(0, 1 - (now - ph0) / fade); if (mix <= 0) { phase = 0; next = now + (again ? .16 : 3.0 + rnd() * 4.5); nkind = again ? 0 : pickKind(); } }
            mix = mix * mix * (3 - 2 * mix);                                            // 부드럽게 들고 나기
            double sq = now - sqT0 < .3 ? 1 - .025 * Math.sin(Math.PI * (now - sqT0) / .3) : 1;
            double tilt = 0;
            if (phase != 0) {
                if (kind == 1) tilt = 2.5 * Math.sin(2 * Math.PI * (now - sqT0) / 2.4) * mix;           // 웃음: 천천히 갸웃
                else if (kind == 3) tilt = 1.8 * Math.sin(2 * Math.PI * (now - sqT0) / 2.0) * mix;      // 입 벌려 웃음
                else if (kind == 4) tilt = 2.2 * Math.sin(2 * Math.PI * (now - sqT0) / 1.2) * mix;      // 찡긋: 키득
                else if (kind == 5) tilt = -4 * mix;                                                    // 졸음: 고개를 살짝 떨굼
            }
            double fr = Math.floor(walk);
            int frame = (int) (((long) fr % 16 + 16) % 16);
            return new double[] { frame, phase == 0 ? 0 : expr, mix, sq * breath(now), tilt, phase == 0 ? walk - fr : 0 };
        }
        /** s577: 곧 올(또는 지금) 표정 {표정 1~4, 걷기 칸} — 고화질 표정 칸을 미리 읽어 두는 데 쓴다. */
        public int[] peek(double now) {
            if (phase != 0) return new int[] { expr, (int) (((long) Math.floor(walk) % 16 + 16) % 16) };
            int e = nkind == 0 || nkind == 5 ? 2 : nkind;
            double w = walk + Math.max(0, next - Math.max(0, last)) * fps * IDLE_SPEED;
            return new int[] { e, (int) (((long) Math.floor(w) + 1) % 16 + 16) % 16 };
        }
        /** 다음 표정까지 남은 초(표정 중이면 0). */
        public double until(double now) { return phase != 0 ? 0 : Math.max(0, next - now); }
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
    // ── s585 (YJ 2026-12-28 "서울 말고 사용자의 위치기반으로 · 위로 비서 같은 문구 · 어떻게 하면 누르는지 학습해서"):
    //   서버에는 시 · 군 이름만 보낸다("인천" · "경기 수원"). 좌표 · 구 · 동 이름은 보내지 않는다.
    //   새 위치를 찾지 않는다 — 앱을 쓰는 동안 이미 알아 둔 이름만 쓴다(백그라운드 위치 없음).
    public static final String K_CITY = "fr_city", K_LOG = "fr_nlog";
    public static final long CITY_MS = 3L * DAY_MS;
    public static final int LOG_MAX = 40;
    /** 카카오 행정구역 1단계 · 2단계 이름 → "인천" · "경기 수원"(구 · 동은 버린다). 못 알아보면 "". */
    public static String cityOf(String d1, String d2) {
        String a = d1 == null ? "" : d1.trim(), b = d2 == null ? "" : d2.trim();
        if (a.length() < 2) return "";
        String p = a.startsWith("충청북") ? "충북" : a.startsWith("충청남") ? "충남" : a.startsWith("전라북") ? "전북" : a.startsWith("전라남") ? "전남"
            : a.startsWith("경상북") ? "경북" : a.startsWith("경상남") ? "경남" : a.substring(0, 2);
        if (" 서울 인천 부산 대구 광주 대전 울산 세종 제주 ".indexOf(" " + p + " ") >= 0) return p;
        if (" 경기 강원 충북 충남 전북 전남 경북 경남 ".indexOf(" " + p + " ") < 0) return "";
        int sp = b.indexOf(' ');
        if (sp > 0) b = b.substring(0, sp);
        if (b.length() < 2 || !(b.endsWith("시") || b.endsWith("군"))) return "";
        return p + " " + b.substring(0, b.length() - 1);
    }
    /** 카카오 좌표→행정구역 답(HcardsCore.dongUrl)에서 시 · 군 이름만("인천" · "경기 수원", s585 친구 말의 날씨용). 못 읽으면 "". */
    @SuppressWarnings("unchecked")
    public static String parseCity(String body) {
        try {
            Object d = ((java.util.Map<String, Object>) ScreenCore.parse(body)).get("documents");
            for (Object x : (java.util.List<Object>) d) {
                java.util.Map<String, Object> m = (java.util.Map<String, Object>) x;
                String c = cityOf(String.valueOf(m.get("region_1depth_name")), String.valueOf(m.get("region_2depth_name")));
                if (c.length() > 0) return c;
            }
        } catch (Exception e) { /* 없음 */ }
        return "";
    }
    /** 마지막 위치를 안 지 사흘 안이면 저장해 둔 시 · 군 이름, 아니면 "". locAt = 마지막 위치를 안 시각(ms). */
    public static String cityNow(String saved, long locAt, long now) { return saved == null || locAt <= 0 || now - locAt > CITY_MS ? "" : saved.trim(); }
    // 알림 기록 "칸,말투,눌렀나,알렸나;…"(최근 40개 · 글 내용은 적지 않는다) — 어떤 말투를 누르는지 배우는 데만 쓴다.
    public static String logAdd(String raw, String slot, String style) {
        if (style == null || !style.matches("[a-z0-9_]{2,14}")) return raw == null ? "" : raw;
        String[] a = raw == null || raw.length() == 0 ? new String[0] : raw.split(";");
        StringBuilder b = new StringBuilder();
        for (int i = Math.max(0, a.length - LOG_MAX + 1); i < a.length; i++) b.append(a[i]).append(';');
        return b.append(slot).append(',').append(style).append(",0,0").toString();
    }
    /** 방금 알림을 눌렀다 — 마지막 줄(아직 알리지 않은 것만)에 적는다. */
    public static String logOpen(String raw) {
        if (raw == null || !raw.endsWith(",0,0")) return raw == null ? "" : raw;
        return raw.substring(0, raw.length() - 4) + ",1,0";
    }
    /** 서버가 받았다 — 모두 알린 것으로. */
    public static String logSent(String raw) { return raw == null ? "" : raw.replaceAll(",([01]),0(?=;|$)", ",$1,1"); }
    static String logJson(String raw) {
        StringBuilder b = new StringBuilder("[");
        if (raw != null) for (String x : raw.split(";")) {
            String[] p = x.split(",");
            if (p.length != 4 || !p[0].matches("[a-z]{2,6}") || !p[1].matches("[a-z0-9_]{2,14}")) continue;
            if (b.length() > 1) b.append(',');
            b.append("[\"").append(p[0]).append("\",\"").append(p[1]).append("\",").append("1".equals(p[2]) ? 1 : 0).append(',').append("0".equals(p[3]) ? 1 : 0).append(']');
        }
        return b.append(']').toString();
    }
    /** POST /friend/hello 본문. nudge = 알림(먼저 말 걸기) · sent = 요즘 받은 글("\n" 으로 이음) · talk = talkJson(없으면 null). */
    public static String helloBody(String name, String slot, String city, String log, boolean nudge, String sent, String talk) {
        StringBuilder s = new StringBuilder("[");
        if (sent != null) for (String x : sent.split("\n")) if (x.trim().length() > 0) { if (s.length() > 1) s.append(','); s.append(ShellCore.q(x.trim())); }
        return "{\"f\":" + ShellCore.q(name) + ",\"slot\":" + ShellCore.q(slot) + (nudge ? ",\"nd\":1" : "") + ",\"r\":" + ShellCore.q(city == null ? "" : city) + ",\"log\":" + logJson(log)
            + ",\"sent\":" + s.append(']') + (talk == null || talk.length() == 0 ? "" : ",\"talk\":" + talk) + "}";
    }
    /** 요즘 받은 글 8개를 폰에 둔다(같은 말을 또 하지 않게). */
    public static String sentAdd(String raw, String t) {
        String x = t == null ? "" : t.replace('\n', ' ').trim();
        if (x.length() == 0) return raw == null ? "" : raw;
        String[] a = raw == null || raw.length() == 0 ? new String[0] : raw.split("\n");
        StringBuilder b = new StringBuilder();
        for (int i = Math.max(0, a.length - 7); i < a.length; i++) b.append(a[i]).append('\n');
        return b.append(x).toString();
    }
    // ── 지난 고민 묻기(YJ 2026-12-28 "사용자가 고민상담을 하면 다음날에 잘 해결됐는지 딱 한 번만 물어봐 줘") ──
    //   친구마다 '여기까지 살펴봤다'(K_FU + id = 그때 마지막 내 말의 시각)를 폰에 적어, 같은 대화는 한 번만 살펴보고 한 번만 묻는다.
    //   무엇이 고민인지 · 물을 만한지는 서버(Gemini)가 판단한다. 어제 ~ 사흘 전 대화만 본다.
    public static final String K_SENT = "fr_sent", K_FU = "fr_fu_";
    public static final int FU_DAYS = 3, FU_LINES = 16;
    static long dayOf(long ms) { return Math.floorDiv(ms + KST_MS, DAY_MS); }
    static long tsOf(String[] r) { try { return r == null || r.length < 3 ? 0L : Long.parseLong(r[2]); } catch (NumberFormatException e) { return 0L; } }
    /** 이 친구와의 대화에서 아직 살펴보지 않은 마지막 내 말의 시각(없으면 0). */
    public static long lastMine(List<String[]> hist, long mark) {
        long t = 0;
        if (hist != null) for (String[] r : hist) if (r != null && r.length > 2 && "1".equals(r[0])) { long x = tsOf(r); if (x > mark && x > t) t = x; }
        return t;
    }
    /** 오늘 저녁에 물어볼 대화인가: 마지막 내 말이 어제 ~ 사흘 전. */
    public static boolean followDue(long lastMine, long now) { long d = dayOf(now) - dayOf(lastMine); return lastMine > 0 && d >= 1 && d <= FU_DAYS; }
    /** 서버에 보낼 어제 대화: 살펴보지 않은 첫 내 말(바로 앞 두 줄 포함)부터 최근 16줄. 없으면 null. */
    public static String talkJson(List<String[]> hist, long mark, long now) {
        long last = lastMine(hist, mark);
        if (last <= 0) return null;
        int from = 0;
        while (from < hist.size() && !("1".equals(hist.get(from)[0]) && tsOf(hist.get(from)) > mark)) from++;
        from = Math.max(Math.max(0, from - 2), hist.size() - FU_LINES);
        StringBuilder b = new StringBuilder("{\"d\":").append(Math.max(1, dayOf(now) - dayOf(last))).append(",\"h\":[");
        boolean first = true;
        for (int i = from; i < hist.size(); i++) {
            String[] r = hist.get(i);
            if (r == null || r.length < 2) continue;
            String t = r[1].length() > 160 ? r[1].substring(0, 160) : r[1];
            if (!first) b.append(',');
            first = false;
            b.append('[').append("1".equals(r[0]) ? 1 : 0).append(',').append(ShellCore.q(t)).append(']');
        }
        return b.append("]}").toString();
    }
    /** 지난 고민을 물을 저녁 시각(쉬는 날에도): 마지막 내 말 다음 날부터 사흘 안, 퇴근 시각 + 30분(모르면 19:00). 없으면 0. */
    public static long followAt(long lastMine, long now, String eve) {
        if (lastMine <= 0) return 0L;
        int m = minutes(eve);
        long mm = ((m < 0 ? 18 * 60 + 30 : m) + AFTER_MIN) * 60000L;
        for (int d = 1; d <= FU_DAYS; d++) { long t = (dayOf(lastMine) + d) * DAY_MS - KST_MS + mm; if (t > now + 60000L) return t; }
        return 0L;
    }
    /** POST /friend/chat 본문. hist = { 나(1)/친구(0), 말 } 최근 줄들. */
    public static String chatBody(String dev, String name, List<String[]> hist, String text) { return chatBody(dev, name, hist, text, ""); }
    public static String chatBody(String dev, String name, List<String[]> hist, String text, String city) {
        StringBuilder h = new StringBuilder("[");
        int from = hist == null ? 0 : Math.max(0, hist.size() - SEND_LINES);
        if (hist != null) for (int i = from; i < hist.size(); i++) {
            String[] r = hist.get(i);
            if (r == null || r.length < 2) continue;
            if (h.length() > 1) h.append(',');
            h.append('[').append("1".equals(r[0]) ? 1 : 0).append(',').append(ShellCore.q(r[1])).append(']');
        }
        h.append(']');
        return "{\"dev\":" + ShellCore.q(dev) + ",\"f\":" + ShellCore.q(name) + ",\"h\":" + h + ",\"t\":" + ShellCore.q(text) + (city == null || city.length() == 0 ? "" : ",\"r\":" + ShellCore.q(city)) + "}";
    }
}
