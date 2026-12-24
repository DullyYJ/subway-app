package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

/**
 * s565 (YJ 2026-12-24 "홈 화면에서도 길동무 대화 상대로 선택되어 있는 친구만 애니메이션에서 나와서 홈 화면을 돌아다니고 말풍선으로 말을 걸고
 * 놀다가 다시 애니메이션으로 들어가 … 잡고 놓으면 화면 안에서도 같은 반응을 하게 해 줘"): 홈 화면으로 나온 친구의 움직임 계산(순수 자바 — PC 에서 시험한다).
 *
 *   · 놓았을 때의 연출은 장면(SceneCore.releaseActor)과 같은 갈래 — 엔진이 친구마다 정한 land 값(traits.land)을 그대로 쓴다:
 *     cotton 둘숑(풍선처럼 부풀어 천천히) · pose 뽀푸(쿵 떨어져 땅이 흔들리고 웃음) · dig 두덩(땅속으로 들어갔다 옆에서 솟음) · flip 러블(높이 떠서 세 바퀴)
 *     · fly 독슐(날아올라 한 바퀴 돌고 내려앉음) · puddle 챙(꼬리 헬리콥터로 빙글빙글 내려와 찡그림) · tumble 죽순(떨어져 앞구르기) · hose(풍선처럼) · 그 밖(톡 떨어져 찌그러짐).
 *   · react(k, t, h0, dir) = 놓은 뒤 t초의 모습 {dx, dy(위로 +, dp), rot(도), sx, sy, clip(0~1, 아래부터 땅에 가려진 몫), cell(-1 걷기 · 0~ 자세 칸), shake(dp)}.
 *     dur(k, h0) 가 지나면 늘 땅 위 제자리(dy 0 · rot 0 · 크기 1 · 가림 0)다 — 그다음부터 다시 돌아다닌다.
 */
final class HomeFriendCore {
    private HomeFriendCore() { }

    static final double G = 2400;                 // 보통 떨어지는 빠르기(dp/s²)
    static final double SQ = .18;                 // 닿을 때 찌그러지는 시간
    static final double HELD_LIFT_DP = 30;        // 잡혀 있을 때 손가락 위로 떠 있는 높이
    static final double POP_S = .75, IN_S = .6, DIVE_S = .38;      // 상자에서 튀어나오기 · 돌아가 뛰어들기 · (인사 때) 쏙 들어가기

    static String haptic(String k) {
        if ("cotton".equals(k)) return "land_cotton";
        if ("pose".equals(k)) return "land_pose";
        if ("dig".equals(k)) return "land_dig";
        if ("flip".equals(k)) return "land_flip";
        if ("fly".equals(k)) return "land_fly";
        if ("puddle".equals(k)) return "land_puddle";
        if ("tumble".equals(k)) return "land_tumble";
        if ("hose".equals(k)) return "land_hose";
        return "land";
    }
    static double fallT(double h0, double g) { return Math.sqrt(2 * Math.max(0, h0) / g); }
    static double floatT(double h0) { return clamp(h0 / 60 + .5, .8, 1.6); }
    static final double FLIP_T = 1.4, FLY_T = 2.2, HELI_T = 2.4, FROWN_T = 1.0, LAUGH_T = 1.2, DIG_SINK = .5, DIG_HIDE = .5, DIG_UP = .5, ROLL_T = .6;

    /** 놓은 뒤 연출 전체 길이(초). */
    static double dur(String k, double h0) {
        if ("cotton".equals(k) || "hose".equals(k)) return floatT(h0) + .2;
        if ("pose".equals(k)) return fallT(h0, G * 1.5) + LAUGH_T;
        if ("dig".equals(k)) return fallT(h0, G) + DIG_SINK + DIG_HIDE + DIG_UP;
        if ("flip".equals(k)) return FLIP_T + SQ;
        if ("fly".equals(k)) return FLY_T + SQ;
        if ("puddle".equals(k)) return HELI_T + FROWN_T;
        if ("tumble".equals(k)) return fallT(h0, G) + ROLL_T;
        return fallT(h0, G) + SQ;
    }

    static double[] react(String k, double t, double h0, int dir) {
        double dx = 0, dy = 0, rot = 0, sx = 1, sy = 1, clip = 0, cell = -1, shake = 0;
        int d = dir < 0 ? -1 : 1;
        if (k == null) k = "";
        if (t >= dur(k, h0)) return out(k, d, 0, 0, 0, 1, 1, 0, -1, 0);
        if ("cotton".equals(k) || "hose".equals(k)) {
            double T = floatT(h0);
            if (t < T) { double u = t / T; dy = h0 * (1 - easeOut(u)); double puff = Math.sin(Math.PI * u); sx = sy = 1 + .28 * puff; dx = Math.sin(t * 5) * 5 * (1 - u); }
            else { double v = (t - T) / .2; sy = 1 - .12 * Math.sin(Math.PI * v); sx = 1 + .08 * Math.sin(Math.PI * v); }
        } else if ("pose".equals(k)) {
            double g = G * 1.5, tf = fallT(h0, g);
            if (t < tf) dy = h0 - .5 * g * t * t;
            else { double v = t - tf; shake = v < .5 ? 7 * (1 - v / .5) : 0; if (v < SQ) { double q = v / SQ; sy = 1 - .22 * Math.sin(Math.PI * q); sx = 1 + .16 * Math.sin(Math.PI * q); } cell = 2; }
        } else if ("dig".equals(k)) {
            double tf = fallT(h0, G);
            if (t < tf) dy = h0 - .5 * G * t * t;
            else {
                double v = t - tf;
                if (v < DIG_SINK) { clip = easeIO(v / DIG_SINK); dx = Math.sin(v * 40) * 1.5; }
                else if (v < DIG_SINK + DIG_HIDE) { clip = 1; }
                else { double q = (v - DIG_SINK - DIG_HIDE) / DIG_UP; clip = 1 - easeOut(q); dx = d * 90; dy = 10 * Math.sin(Math.PI * q) * q; }
                if (v >= DIG_SINK) dx = d * 90;
            }
        } else if ("flip".equals(k)) {
            double g = 400, T = FLIP_T, v0 = (.5 * g * T * T - h0) / T;
            if (t < T) { dy = Math.max(0, h0 + v0 * t - .5 * g * t * t); rot = d * 360 * 3 * easeIO(t / T); }
            else { double q = (t - T) / SQ; sy = 1 - .16 * Math.sin(Math.PI * q); sx = 1 + .1 * Math.sin(Math.PI * q); }
        } else if ("fly".equals(k)) {
            double T = FLY_T;
            if (t < T) {
                double up = .6, loop = 1.0;
                if (t < up) { double u = easeOut(t / up); dy = h0 + (90 - h0) * u; dx = d * 20 * u; }
                else if (t < up + loop) { double a = (t - up) / loop * Math.PI * 2; dx = d * (20 + 40 * Math.sin(a)); dy = 90 + 40 * (1 - Math.cos(a)) * .5; }
                else { double u = easeIO((t - up - loop) / (T - up - loop)); dy = 90 * (1 - u); dx = d * 20 * (1 - u); }
                rot = d * Math.sin(t * 9) * 6;
            } else { double q = (t - T) / SQ; sy = 1 - .12 * Math.sin(Math.PI * q); }
        } else if ("puddle".equals(k)) {
            double T = HELI_T;
            if (t < T) {
                double up = .5, top = h0 + 50;
                dy = t < up ? h0 + (top - h0) * easeOut(t / up) : top * (1 - (t - up) / (T - up));
                sx = Math.cos(t * 14);
                if (Math.abs(sx) < .15) sx = sx < 0 ? -.15 : .15;
            } else cell = 5;
        } else if ("tumble".equals(k)) {
            double tf = fallT(h0, G);
            if (t < tf) dy = h0 - .5 * G * t * t;
            else { double v = (t - tf) / ROLL_T; rot = d * 360 * easeIO(v); dx = d * 50 * easeIO(v); dy = 10 * Math.sin(Math.PI * v); }
        } else {
            double tf = fallT(h0, G);
            if (t < tf) dy = h0 - .5 * G * t * t;
            else { double q = (t - tf) / SQ; sy = 1 - .18 * Math.sin(Math.PI * q); sx = 1 + .12 * Math.sin(Math.PI * q); }
        }
        return new double[] { dx, Math.max(0, dy), rot, sx, sy, clip, cell, shake };
    }
    /** 연출이 끝난 뒤의 자리(옆으로 옮겨 간 만큼 dx 를 남긴다 — 두덩 · 죽순 · 독슐은 다른 자리에 내려앉는다). */
    private static double[] out(String k, int d, double dx0, double dy, double rot, double sx, double sy, double clip, double cell, double shake) {
        double dx = "dig".equals(k) ? d * 90 : "tumble".equals(k) ? d * 50 : 0;
        return new double[] { dx, dy, rot, sx, sy, clip, cell, shake };
    }

    /** 포물선으로 옮겨 가기(u 0~1): {x, y(아래로 +), 크기}. peak 는 더 높이 솟는 양(px). */
    static double[] arc(double u, double x0, double y0, double s0, double x1, double y1, double s1, double peak) {
        u = clamp(u, 0, 1);
        double e = easeIO(u);
        return new double[] { x0 + (x1 - x0) * e, y0 + (y1 - y0) * u - peak * 4 * u * (1 - u), s0 + (s1 - s0) * easeOut(u) };
    }

    static double clamp(double v, double a, double b) { return v < a ? a : v > b ? b : v; }
    static double easeOut(double u) { u = clamp(u, 0, 1); return 1 - (1 - u) * (1 - u); }
    static double easeIO(double u) { u = clamp(u, 0, 1); return u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; }
}
