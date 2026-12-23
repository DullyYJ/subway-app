package com.dullyyj.subway;

import android.app.Activity;
import android.app.Application;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import com.google.android.gms.tasks.OnCompleteListener;
import com.google.android.gms.tasks.Task;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

import java.lang.ref.WeakReference;

/**
 * s546: Google Play 공식 '앱 내 평가' 창(별점만 남기는 시트)을 아주 가끔 띄운다.
 * - 안내가 '도착'으로 끝난 횟수가 3번 이상이고, 첫 도착 뒤 2일 넘게 쓴 사람에게만.
 * - 도착으로 끝난 뒤 24시간 안에 앱 화면(ShellActivity)이 앞에 있을 때, 안내 중이 아닐 때, 4초 뒤에 한 번.
 * - 평생 최대 2번, 사이는 30일 이상. 보상 없음 · 만족도 거르기 없음(Play 정책).
 * 기존 화면과 안내 동작은 건드리지 않는다. 실패하면 조용히 넘어간다(Google 이 한도로 막으면 창이 안 뜰 수도 있다).
 */
final class ReviewAsk {
    private static final String PREFS = "gdm_review";
    private static final int NEED_ARRIVALS = 3, MAX_SHOWS = 2;
    private static final long DAY = 86400000L, MIN_USE_MS = 2L * DAY, GAP_MS = 30L * DAY, PENDING_MS = DAY;
    private static volatile boolean busy;
    private static WeakReference<Activity> front = new WeakReference<Activity>(null);

    private ReviewAsk() { }

    /** GdmApp.onCreate 에서 한 번 부른다 — 화면(ShellActivity)이 앞에 오면 4초 뒤 조건을 확인한다. 화면 코드는 건드리지 않는다. */
    static void attach(Application app) {
        try {
            final Handler h = new Handler(Looper.getMainLooper());
            app.registerActivityLifecycleCallbacks(new Application.ActivityLifecycleCallbacks() {
                @Override public void onActivityResumed(final Activity a) {
                    if (!(a instanceof ShellActivity)) return;
                    front = new WeakReference<Activity>(a);
                    h.postDelayed(new Runnable() { @Override public void run() {
                        try { if (front.get() == a && !a.isFinishing() && !RideService.running) maybeAsk(a); } catch (Throwable ignored) { }
                    } }, 4000L);
                }
                @Override public void onActivityPaused(Activity a) { if (front.get() == a) front = new WeakReference<Activity>(null); }
                @Override public void onActivityCreated(Activity a, Bundle b) { }
                @Override public void onActivityStarted(Activity a) { }
                @Override public void onActivityStopped(Activity a) { }
                @Override public void onActivitySaveInstanceState(Activity a, Bundle b) { }
                @Override public void onActivityDestroyed(Activity a) { }
            });
        } catch (Throwable ignored) { }
    }

    /** 서비스가 안내를 '도착'으로 끝냈을 때 부른다. */
    static void onArrive(Context c) {
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            long now = System.currentTimeMillis();
            SharedPreferences.Editor e = p.edit();
            if (p.getLong("first", 0L) == 0L) e.putLong("first", now);
            e.putInt("arr", p.getInt("arr", 0) + 1).putLong("pend", now).apply();
        } catch (Throwable ignored) { }
    }

    /** 앱 화면이 켜져 있고 안내 중이 아닐 때 부른다. 조건이 맞으면 평가 창을 한 번 띄운다. */
    static void maybeAsk(final Activity a) {
        try {
            if (busy || a == null || a.isFinishing()) return;
            if (System.currentTimeMillis() - ShellActivity.moodShownAt < 120000L) return;          // s553: 방금 '출퇴근길 한 줄' 카드를 띄웠으면 이번엔 묻지 않는다(다음에 다시)
            final SharedPreferences p = a.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            long now = System.currentTimeMillis();
            long pend = p.getLong("pend", 0L);
            if (pend <= 0L) return;
            if (now - pend > PENDING_MS) { p.edit().remove("pend").apply(); return; }
            if (p.getInt("arr", 0) < NEED_ARRIVALS) return;
            if (p.getInt("shown", 0) >= MAX_SHOWS) return;
            if (now - p.getLong("shownAt", 0L) < GAP_MS) return;
            if (now - p.getLong("first", now) < MIN_USE_MS) return;
            busy = true;
            final ReviewManager m = ReviewManagerFactory.create(a);
            m.requestReviewFlow().addOnCompleteListener(new OnCompleteListener<ReviewInfo>() {
                @Override public void onComplete(Task<ReviewInfo> t) {
                    try {
                        if (!t.isSuccessful() || a.isFinishing()) return;
                        p.edit().remove("pend").putInt("shown", p.getInt("shown", 0) + 1).putLong("shownAt", System.currentTimeMillis()).apply();
                        m.launchReviewFlow(a, t.getResult());
                    } catch (Throwable ignored) {
                    } finally { busy = false; }
                }
            });
        } catch (Throwable ignored) { busy = false; }
    }
}
