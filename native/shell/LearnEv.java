package com.dullyyj.subway;   // ★ 앱 패키지와 같아야 한다

import android.content.Context;

/**
 * s516 ① 하차역 추천 학습: 추천이 보였을 때(show) · [맛집 보기]/[쿠팡 보기]를 눌렀을 때(open) 엔진이 준 열쇠(lk)를 그대로 /learn/ev 에 보낸다.
 * 무엇을 배울지 · 어떻게 쓸지는 엔진이 정한다 — 앱은 열쇠를 해석하지 않는다. 설정 '익명 이용 통계'를 끄면 보내지 않는다 · 실패해도 아무 일 없다.
 */
final class LearnEv {
    private LearnEv() { }

    /** 보낼 본문 — 순수 계산(시험이 쓴다). 보낼 게 없으면 "". */
    static String body(String a, String lk) {
        if (lk == null || lk.length() == 0 || lk.length() > 140 || !("show".equals(a) || "open".equals(a))) return "";
        return "{\"a\":" + ShellCore.q(a) + ",\"lk\":" + ShellCore.q(lk) + "}";
    }

    static void send(Context c, String a, String lk) {
        try {
            if (c == null || "1".equals(c.getSharedPreferences(ShellActivity.PREFS, Context.MODE_PRIVATE).getString(ShellCore.K_RIDELOG_OFF, "0"))) return;
            final String b = body(a, lk);
            if (b.length() == 0) return;
            Thread t = new Thread(new Runnable() { @Override public void run() { try { NetPost.post(ShellCore.BASE + "/learn/ev", b, 6000); } catch (Throwable ignored) { } } }, "shell-learn-ev");
            t.setDaemon(true); t.start();
        } catch (Throwable ignored) { }
    }
}
