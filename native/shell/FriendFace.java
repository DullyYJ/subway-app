package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.SystemClock;
import android.view.View;

import java.io.InputStream;
import java.util.HashMap;
import java.util.HashSet;

/**
 * 길동무 친구 대화 화면의 동그란 프로필(위 친구 고르기 줄 · 친구 말풍선 옆).
 *   s566 원 안에서 움직이게 → s567 얼굴만 · 숨쉬기 → s569 친구마다 고른 얼굴 · 표정 → s570 표정 겹치기 →
 *   s571 (YJ "독슐 등 다 부자연스러워. 그래픽 좋게 하고 자연스럽게 게임 캐릭터가 움직이듯이 끊김 없이"):
 *   · 서로 다른 자세 칸을 바꿔 끼우지 않는다. 상자 안과 같은 걷기 시트(chars3d/<id>.webp, 4×4 = 16칸)를 원본 화질로 읽어
 *     친구마다 고른 얼굴 자리(FriendCore.WALK_FACE)만 16장 잘라 두고, 끊김 없이 이어지는 16칸 동작을 그대로 돌린다(FriendCore.idleFrame).
 *     독슐은 날갯짓하며 고개를 까딱이고, 둘숑 · 뽀푸는 털이 들썩이고, 러블은 귀와 고개가 움직인다 — 게임 캐릭터의 대기 동작처럼.
 *   · 그 위에 아주 작은 숨쉬기만 더한다. 원 밖으로 삐져나오지 않게 동그랗게 자른다.
 *   · 다 읽기 전에는 예전처럼 웃는 얼굴 한 장(still). 화면에 안 보이면 다시 그리지 않는다.
 */
final class FriendFace extends View {
    private static final HashMap<String, Bitmap[]> FRAMES = new HashMap<String, Bitmap[]>();     // 친구마다 얼굴 16칸
    private static final HashSet<String> LOADING = new HashSet<String>();

    private final String id;
    private final int fps;
    private final Bitmap still;
    private final long t0;
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final Path clip = new Path();
    private final Rect src = new Rect();
    private final RectF dst = new RectF(), oval = new RectF();

    FriendFace(Context c, int i, Bitmap stillFace) {
        super(c);
        id = FriendCore.IDS[Math.max(0, Math.min(FriendCore.IDS.length - 1, i))];
        SceneModel.Spec D = SceneModel.D3.get(id);
        fps = D != null && D.fps > 0 ? D.fps : 14;
        still = stillFace;
        t0 = SystemClock.uptimeMillis() - (long) (Math.random() * 3000);       // 동그라미마다 동작이 조금씩 어긋나게
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        load(c, id);
    }

    /** 걷기 시트를 원본 화질로 읽어 얼굴 자리 16장을 잘라 둔다(친구마다 한 번). */
    private static void load(final Context c, final String id) {
        synchronized (FRAMES) { if (FRAMES.containsKey(id) || LOADING.contains(id)) return; LOADING.add(id); }
        final Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
        new Thread(new Runnable() {
            @Override public void run() {
                Bitmap[] out = null; InputStream in = null;
                try {
                    int fi = -1; for (int i = 0; i < FriendCore.IDS.length; i++) if (FriendCore.IDS[i].equals(id)) fi = i;
                    in = app.getAssets().open("chars3d/" + Chars.file(id) + ".webp");
                    Bitmap sheet = BitmapFactory.decodeStream(in, null, new BitmapFactory.Options());
                    if (sheet != null && fi >= 0 && fi < FriendCore.WALK_FACE.length) {
                        int cw = sheet.getWidth() / 4, ch = sheet.getHeight() / 4;
                        double sc = cw / 256.0; int[] f = FriendCore.WALK_FACE[fi];
                        int side = Math.min(Math.min(cw, ch), (int) Math.round(f[2] * sc));
                        out = new Bitmap[16];
                        for (int k = 0; k < 16; k++) {
                            int ox = (k % 4) * cw, oy = (k / 4) * ch;
                            int x = ox + (int) Math.round(f[0] * sc) - side / 2, y = oy + (int) Math.round(f[1] * sc) - side / 2;
                            x = Math.max(ox, Math.min(ox + cw - side, x)); y = Math.max(oy, Math.min(oy + ch - side, y));
                            out[k] = Bitmap.createBitmap(sheet, x, y, side, side);
                        }
                    }
                    if (sheet != null) sheet.recycle();
                } catch (Throwable ignored) {
                } finally { try { if (in != null) in.close(); } catch (Throwable ignored) { } }
                synchronized (FRAMES) { FRAMES.put(id, out); LOADING.remove(id); }
            }
        }, "friend-face").start();
    }

    @Override protected void onDraw(Canvas c) {
        float l = getPaddingLeft(), t = getPaddingTop(), r = getWidth() - getPaddingRight(), b = getHeight() - getPaddingBottom();
        if (r <= l || b <= t) return;
        Bitmap[] fs; synchronized (FRAMES) { fs = FRAMES.get(id); }
        double life = (SystemClock.uptimeMillis() - t0) / 1000.0;
        oval.set(0, 0, getWidth(), getHeight());
        clip.rewind(); clip.addOval(oval, Path.Direction.CW);
        c.save(); c.clipPath(clip);
        float s = Math.min(r - l, b - t), cx = (l + r) / 2f, cy = (t + b) / 2f;
        Bitmap face = fs != null ? fs[FriendCore.idleFrame(life, fps)] : null;
        if (face != null) {
            float S = s * 1.08f, foot = cy + S / 2f, by = (float) FriendCore.breath(life);
            c.scale(1f + (1f - by) * .5f, by, cx, foot);                       // 아래를 기준으로 아주 살짝 숨쉬기
            dst.set(cx - S / 2f, cy - S / 2f, cx + S / 2f, cy + S / 2f);
            src.set(0, 0, face.getWidth(), face.getHeight());
            c.drawBitmap(face, src, dst, paint);
        } else if (still != null) {
            dst.set(cx - s / 2f, cy - s / 2f, cx + s / 2f, cy + s / 2f);
            src.set(0, 0, still.getWidth(), still.getHeight());
            c.drawBitmap(still, src, dst, paint);
        }
        c.restore();
        if (isShown() && getWindowVisibility() == VISIBLE) { if (face != null) postInvalidateOnAnimation(); else postInvalidateDelayed(120L); }
    }
    @Override protected void onWindowVisibilityChanged(int v) { super.onWindowVisibilityChanged(v); if (v == VISIBLE) invalidate(); }
}
