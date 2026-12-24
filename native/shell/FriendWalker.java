package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.view.MotionEvent;
import android.view.View;

import java.io.InputStream;

/**
 * 실시간소통 화면 위를 돌아다니는 길동무 친구 (s561 · YJ 2026-12-24 "실시간 소통 화면에서 내가 고른 길동무 친구가 화면을 돌아다니게 해줘.
 * 길동무친구를 누르면 길동무친구 대화 화면이 나오는 거야").
 *   · 고른 친구(FriendCore.K_CUR · 없으면 날마다 돌아가며)의 걷기 시트(chars3d/<id>.webp, 4×4 = 16칸)로 입력줄 바로 위 띠를 걸어 다닌다.
 *     가다가 잠깐 앉아 쉬고(자세 시트 첫 칸) 방향을 바꾼다. 움직임은 시각으로만 정해진다(난수 없음).
 *   · 캐릭터를 누르면 친구 대화 화면(FriendActivity). 캐릭터 밖을 누르면 아래 화면이 그대로 받는다(이 뷰는 터치를 가져가지 않는다).
 *   · 화면에 안 보이거나 앱이 뒤로 가면 그리기를 멈춘다(ShellActivity 가 setRunning).
 */
final class FriendWalker extends View {
    private final float dp;
    private Bitmap walk, sit;
    private String id = "";
    private int fi = -1;
    private boolean running;
    private long t0;
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final Paint shadow = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Rect src = new Rect();
    private final RectF dst = new RectF(), hit = new RectF();
    private Runnable onTap;
    private float bandBottom;          // 캐릭터 발이 닿는 높이(뷰 안 y, px)

    FriendWalker(Context c) {
        super(c);
        dp = c.getResources().getDisplayMetrics().density;
        shadow.setColor(0x22000000);
        setClickable(false);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }
    void setOnTap(Runnable r) { onTap = r; }
    /** 발 높이(이 뷰 위에서부터 px). 입력줄 바로 위. */
    void setBand(float bottomPx) { bandBottom = bottomPx; invalidate(); }
    String friendName() { return fi >= 0 ? FriendCore.NAMES[fi] : ""; }

    /** 고른 친구가 바뀌었으면 시트를 다시 읽는다(뒤 스레드). */
    void setFriend(final int i) {
        if (i < 0 || i >= FriendCore.IDS.length || i == fi) return;
        fi = i;
        final String want = FriendCore.IDS[i];
        id = want;
        new Thread(new Runnable() {
            @Override public void run() {
                final Bitmap w = load(want), s = load(want + "_pose");
                post(new Runnable() { @Override public void run() { if (want.equals(id)) { walk = w; sit = s; t0 = 0; invalidate(); } } });
            }
        }, "fr-walker").start();
    }
    private Bitmap load(String key) {
        InputStream in = null;
        try {
            in = getContext().getAssets().open("chars3d/" + Chars.file(key) + ".webp");
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 2;
            return BitmapFactory.decodeStream(in, null, o);
        } catch (Throwable t) { return null; }
        finally { try { if (in != null) in.close(); } catch (Throwable ignored) { } }
    }

    void setRunning(boolean on) {
        if (running == on) return;
        running = on;
        setVisibility(on ? VISIBLE : GONE);
        if (on) { t0 = 0; postInvalidateOnAnimation(); }
    }

    // ── 움직임(시각으로만): 한 주기 = 걷기 → 앉아 쉬기 → 반대로 걷기 → 쉬기 ──
    static final long WALK_MS = 7000L, REST_MS = 2600L, CYCLE = 2 * (WALK_MS + REST_MS);
    /** u = 0~1 의 가로 위치 · dir = +1 오른쪽 / -1 왼쪽 · rest = 쉬는 중. */
    static float[] pose(long ms) {
        long t = ms % CYCLE;
        if (t < WALK_MS) return new float[] { t / (float) WALK_MS, 1f, 0f };
        if (t < WALK_MS + REST_MS) return new float[] { 1f, 1f, 1f };
        long t2 = t - WALK_MS - REST_MS;
        if (t2 < WALK_MS) return new float[] { 1f - t2 / (float) WALK_MS, -1f, 0f };
        return new float[] { 0f, -1f, 1f };
    }

    @Override protected void onDraw(Canvas c) {
        if (!running || walk == null) return;
        long now = android.os.SystemClock.uptimeMillis();
        if (t0 == 0) t0 = now;
        long ms = now - t0;
        float[] ps = pose(ms);
        boolean rest = ps[2] > 0.5f && sit != null;
        Bitmap b = rest ? sit : walk;
        int cols = 4, rows = rest ? 2 : 4;
        int cw = b.getWidth() / cols, ch = b.getHeight() / rows;
        int idx = rest ? 0 : (int) ((ms / 70L) % 16L);
        src.set((idx % cols) * cw, (idx / cols) * ch, (idx % cols) * cw + cw, (idx / cols) * ch + ch);
        float size = 76f * dp, w = getWidth(), margin = 10f * dp;
        float x = margin + ps[0] * Math.max(1f, w - size - 2 * margin);
        float foot = bandBottom > 0 ? bandBottom : getHeight();
        dst.set(x, foot - size, x + size, foot);
        hit.set(dst.left + size * 0.15f, dst.top + size * 0.2f, dst.right - size * 0.15f, dst.bottom);
        c.drawOval(x + size * 0.25f, foot - 6f * dp, x + size * 0.75f, foot + 1f * dp, shadow);
        if (ps[1] < 0) { c.save(); c.scale(-1f, 1f, dst.centerX(), dst.centerY()); c.drawBitmap(b, src, dst, paint); c.restore(); }
        else c.drawBitmap(b, src, dst, paint);
        postInvalidateDelayed(45L);
    }

    /** 캐릭터를 누를 때만 받는다 — 그 밖은 false 를 돌려 아래 화면이 받게 한다. */
    @Override public boolean onTouchEvent(MotionEvent e) {
        if (!running || walk == null) return false;
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN) return hit.contains(e.getX(), e.getY());
        if (e.getActionMasked() == MotionEvent.ACTION_UP && hit.contains(e.getX(), e.getY())) { if (onTap != null) onTap.run(); return true; }
        return true;
    }
}
