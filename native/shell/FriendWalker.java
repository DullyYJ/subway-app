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
 *   · 고른 친구(FriendCore.K_CUR · 없으면 날마다 돌아가며)의 걷기 시트(chars3d/<id>.webp, 4×4 = 16칸)로 걸어 다닌다.
 *   · s562 (YJ "아니 그냥 친구가 실시간소통 화면 전체를 돌아다니게 해줘"): 입력줄 위 띠가 아니라 화면 전체(위 상태줄 아래 ~ 입력줄 위)를
 *     이곳저곳 걸어 다닌다. 다음 갈 곳은 번호 k 로만 정해지고(point(k) · 난수 없음), 닿으면 잠깐 앉아 쉬었다(자세 시트 첫 칸) 다음 곳으로 간다.
 *   · 캐릭터를 누르면 친구 대화 화면(FriendActivity). 캐릭터 밖을 누르면 아래 화면이 그대로 받는다(이 뷰는 터치를 가져가지 않는다).
 *   · 화면에 안 보이거나 앱이 뒤로 가면 그리기를 멈춘다(ShellActivity 가 setRunning).
 *   · s578 (YJ "길동무 패밀리에서 옷을 입은 캐릭터는 화면에 돌아다닐 때도 옷을 입혀줘"): 홈 장면과 같은 옷 입히기(SceneCore.WEAR_HOOK = FriendWear)로
 *     걷기 · 앉기 칸 위에 그대로 입힌다. 두덩이 새 모자를 쓰면 안전모 없는 시트로. 입은 것이 없으면 예전 그대로.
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
    private final AndroidCv wcv = new AndroidCv(new Canvas());                 // s578: 옷 입히기 붓
    private final SceneCore.Actor wa = new SceneCore.Actor();                 // s578: 옷 자리 계산에 넘길 친구(이름만)
    private final Rect src = new Rect();
    private final RectF dst = new RectF(), hit = new RectF();
    private Runnable onTap;
    private float bandBottom;          // 발이 내려갈 수 있는 가장 아래(뷰 안 y, px) — 입력줄 바로 위
    private float areaTop;             // 발이 올라갈 수 있는 가장 위(뷰 안 y, px)
    // 지금 걷는 구간: from → to (0~1 비율), 걷기 끝 시각 · 쉬기 끝 시각(t0 기준 ms)
    private int seg = -1;
    private float fu, fv, tu, tv;
    private long segStart, walkEnd, restEnd;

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
    /** 돌아다닐 범위(발 높이 기준, 이 뷰 위에서부터 px): 위 ~ 아래. */
    void setArea(float topPx, float bottomPx) { areaTop = topPx; bandBottom = bottomPx; invalidate(); }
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
                post(new Runnable() { @Override public void run() { if (want.equals(id)) { walk = w; sit = s; t0 = 0; seg = -1; invalidate(); } } });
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
        if (on) { t0 = 0; seg = -1; postInvalidateOnAnimation(); }
    }

    // ── 움직임: 번호 k 마다 갈 곳(0~1 비율)이 정해져 있다(난수 없음). 걸어서 닿으면 잠깐 앉아 쉰다. ──
    static final float SPEED_DP = 60f;            // 걷는 빠르기(dp/초)
    /** k 번째 갈 곳 {u, v} (0~1). 바로 앞 곳과 너무 가깝지 않게 반대쪽으로 민다. */
    static float[] point(int k) {
        float u = frac(k * 0.6180339f + 0.13f), v = frac(k * 0.7548777f + 0.41f);
        if (k > 0) {
            float[] p = { frac((k - 1) * 0.6180339f + 0.13f), frac((k - 1) * 0.7548777f + 0.41f) };
            if (Math.abs(u - p[0]) + Math.abs(v - p[1]) < 0.35f) { u = frac(u + 0.5f); }
        }
        return new float[] { u, v };
    }
    /** k 번째 곳에서 쉬는 시간(ms): 1.2 · 2.1 · 3.0초가 돌아가며. */
    static long restMs(int k) { return 1200L + (k % 3) * 900L; }
    private static float frac(float x) { return x - (float) Math.floor(x); }

    @Override protected void onDraw(Canvas c) {
        if (!running || walk == null) return;
        long now = android.os.SystemClock.uptimeMillis();
        if (t0 == 0) t0 = now;
        long ms = now - t0;
        float size = 76f * dp, w = getWidth(), margin = 10f * dp;
        float bottom = bandBottom > 0 ? bandBottom : getHeight();
        float top = Math.min(bottom - size * 0.5f, Math.max(areaTop, size + margin));
        float spanX = Math.max(1f, w - size - 2 * margin), spanY = Math.max(1f, bottom - top);
        if (seg < 0) {                                         // 처음: 시각에 맞춰 시작 번호를 고르고 그 자리에서 출발
            seg = (int) ((System.currentTimeMillis() / 20000L) % 1000L);
            float[] p0 = point(seg); fu = p0[0]; fv = p0[1];
            float[] p1 = point(seg + 1); tu = p1[0]; tv = p1[1];
            segStart = ms; walkEnd = ms + walkMs(fu, fv, tu, tv, spanX, spanY); restEnd = walkEnd + restMs(seg + 1);
        }
        while (ms >= restEnd) {                                 // 쉬기가 끝나면 다음 곳으로
            seg++;
            fu = tu; fv = tv;
            float[] p = point(seg + 1); tu = p[0]; tv = p[1];
            segStart = restEnd; walkEnd = segStart + walkMs(fu, fv, tu, tv, spanX, spanY); restEnd = walkEnd + restMs(seg + 1);
        }
        boolean resting = ms >= walkEnd;
        float f = resting ? 1f : (ms - segStart) / (float) Math.max(1L, walkEnd - segStart);
        float u = fu + (tu - fu) * f, v = fv + (tv - fv) * f;
        boolean left = tu < fu;
        boolean rest = resting && sit != null;
        Bitmap b = rest ? sit : walk;
        final SceneCore.WearHook wh = SceneCore.WEAR_HOOK;                     // s578: 길동무 패밀리에서 꾸민 옷
        if (wh != null && !rest) { SceneCv.Img nh = wh.nh(id, false); if (nh instanceof AndroidCv.AImg && ((AndroidCv.AImg) nh).bmp != null) b = ((AndroidCv.AImg) nh).bmp; }
        int cols = 4, rows = rest ? 2 : 4;
        int cw = b.getWidth() / cols, ch = b.getHeight() / rows;
        SceneModel.Spec D = SceneModel.D3.get(id); int fps = D != null && D.fps > 0 ? D.fps : 14;          // s566: 상자 안과 같은 친구별 걷기 빠르기
        int idx = rest ? 0 : (int) ((ms * fps / 1000L) % 16L);
        src.set((idx % cols) * cw, (idx / cols) * ch, (idx % cols) * cw + cw, (idx / cols) * ch + ch);
        float x = margin + u * spanX;
        float foot = top + v * spanY;
        dst.set(x, foot - size, x + size, foot);
        hit.set(dst.left + size * 0.15f, dst.top + size * 0.2f, dst.right - size * 0.15f, dst.bottom);
        c.drawOval(x + size * 0.25f, foot - 6f * dp, x + size * 0.75f, foot + 1f * dp, shadow);
        c.save();
        if (left) c.scale(-1f, 1f, dst.centerX(), dst.centerY());
        c.drawBitmap(b, src, dst, paint);
        if (wh != null) {                                                       // s578: 상자 안과 같은 자리 · 같은 크기로 옷을 입힌다(뒤집으면 함께 뒤집힌다)
            wa.id = id; wa.intro = false; wa.heart = 0; wa.dir = left ? -1 : 1;
            try { wcv.begin(c); wh.draw(wcv, wa, rest ? 1 : 0, idx, dst.left, dst.top, size / 256.0); } catch (Throwable ignored) { }
        }
        c.restore();
        postInvalidateOnAnimation();                                            // s566: 화면 박자마다(120Hz 화면이면 120번) — 끊기지 않게
    }
    private long walkMs(float au, float av, float bu, float bv, float spanX, float spanY) {
        double dx = (bu - au) * spanX, dy = (bv - av) * spanY;
        return Math.max(1500L, (long) (Math.sqrt(dx * dx + dy * dy) / (SPEED_DP * dp) * 1000.0));
    }

    /** 캐릭터를 누를 때만 받는다 — 그 밖은 false 를 돌려 아래 화면이 받게 한다. */
    @Override public boolean onTouchEvent(MotionEvent e) {
        if (!running || walk == null) return false;
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN) return hit.contains(e.getX(), e.getY());
        if (e.getActionMasked() == MotionEvent.ACTION_UP && hit.contains(e.getX(), e.getY())) { if (onTap != null) onTap.run(); return true; }
        return true;
    }
}
