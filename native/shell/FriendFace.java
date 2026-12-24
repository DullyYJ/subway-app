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
 *   s566 (YJ "프사도 각 캐릭터들이 원 안에서 움직이게") → s567 (YJ "원 안에 있는 길동무 친구들은 얼굴을 보여 주되, 살아 있는 것처럼 해 줘"):
 *   · 웃는 자세 칸(자세 시트 <id>_pose 의 세 번째 칸)을 원본 화질로 읽어, 그림이 있는 자리(투명하지 않은 픽셀)의 위쪽 — 얼굴 — 만 잘라 원을 채운다(FaceCrop).
 *   · 살아 있는 느낌: 숨쉬기(아래를 기준으로 살짝 부풀고 줄어듦) · 고개 갸웃(천천히 좌우로 기울기) · 가끔 두리번(옆으로 살짝 고개 돌림) · 가끔 폴짝(뛰었다 찌그러지며 착지).
 *     시각만으로 정해진다(lifeAt) — 동그라미마다 시작 시각이 달라 서로 다르게 움직인다.
 *   · 얼굴을 다 읽기 전에는 예전처럼 전신 한 장(still)을 그린다. 화면에 안 보이면 다시 그리지 않는다.
 */
final class FriendFace extends View {
    private static final HashMap<String, Bitmap[]> FACE = new HashMap<String, Bitmap[]>();     // s569: 친구마다 [눈 뜸, 웃음, 눈 감음]
    private static final HashSet<String> LOADING = new HashSet<String>();

    private final String id;
    private final Bitmap still;
    private final long t0;
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final Path clip = new Path();
    private final Rect src = new Rect();
    private final RectF dst = new RectF(), oval = new RectF();

    FriendFace(Context c, int i, Bitmap stillFace) {
        super(c);
        id = FriendCore.IDS[Math.max(0, Math.min(FriendCore.IDS.length - 1, i))];
        still = stillFace;
        t0 = SystemClock.uptimeMillis() - (long) (Math.random() * 9000);       // 동그라미마다 숨 · 갸웃 · 폴짝이 어긋나게
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        load(c, id);
    }

    /** 웃는 자세 칸을 원본 화질로 읽어 얼굴 자리만 잘라 둔다(친구마다 한 번). */
    private static void load(final Context c, final String id) {
        synchronized (FACE) { if (FACE.containsKey(id) || LOADING.contains(id)) return; LOADING.add(id); }
        final Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
        new Thread(new Runnable() {
            @Override public void run() {
                Bitmap[] out = null; InputStream in = null;
                try {
                    in = app.getAssets().open("chars3d/" + Chars.file(id + "_pose") + ".webp");
                    Bitmap sheet = BitmapFactory.decodeStream(in, null, new BitmapFactory.Options());
                    if (sheet != null) {
                        int cw = sheet.getWidth() / 4, ch = sheet.getHeight() / 2;
                        int fi = -1; for (int i = 0; i < FriendCore.IDS.length; i++) if (FriendCore.IDS[i].equals(id)) fi = i;
                        out = new Bitmap[3];
                        if (fi >= 0 && fi < FriendCore.FACE.length) {                                   // s569: 골라 둔 얼굴 자리(칸 256px 기준 → 시트 크기에 맞춰)
                            double sc = cw / 256.0;
                            for (int k = 0; k < 3; k++) {
                                int[] f = FriendCore.FACE[fi][k]; int cell = f[0];
                                int side = (int) Math.round(f[3] * sc), x = (cell % 4) * cw + (int) Math.round(f[1] * sc) - side / 2, y = (cell / 4) * ch + (int) Math.round(f[2] * sc) - side / 2;
                                x = Math.max((cell % 4) * cw, Math.min((cell % 4) * cw + cw - side, x)); y = Math.max((cell / 4) * ch, Math.min((cell / 4) * ch + ch - side, y));
                                out[k] = Bitmap.createBitmap(sheet, x, y, side, side);
                            }
                        } else {                                                                         // 표에 없는 친구: 웃는 칸에서 그림 위쪽을 자동으로
                            int[] px = new int[cw * ch];
                            sheet.getPixels(px, 0, cw, cw * 2, 0, cw, ch);
                            int[] r = FriendCore.faceCrop(px, cw, ch);
                            out[0] = out[1] = out[2] = Bitmap.createBitmap(sheet, cw * 2 + r[0], r[1], r[2], r[2]);
                        }
                        sheet.recycle();
                    }
                } catch (Throwable ignored) {
                } finally { try { if (in != null) in.close(); } catch (Throwable ignored) { } }
                synchronized (FACE) { FACE.put(id, out); LOADING.remove(id); }
            }
        }, "friend-face").start();
    }

    @Override protected void onDraw(Canvas c) {
        float l = getPaddingLeft(), t = getPaddingTop(), r = getWidth() - getPaddingRight(), b = getHeight() - getPaddingBottom();
        if (r <= l || b <= t) return;
        Bitmap[] fs; synchronized (FACE) { fs = FACE.get(id); }
        double life = (SystemClock.uptimeMillis() - t0) / 1000.0;
        double[] bl = FriendCore.exprBlend(life);                                                            // s570: 표정은 겹쳐 바뀐다
        Bitmap face = fs != null ? fs[Math.max(0, Math.min(2, (int) bl[1]))] : null, face0 = fs != null ? fs[Math.max(0, Math.min(2, (int) bl[0]))] : null;
        oval.set(0, 0, getWidth(), getHeight());
        clip.rewind(); clip.addOval(oval, Path.Direction.CW);
        c.save(); c.clipPath(clip);
        float s = Math.min(r - l, b - t), cx = (l + r) / 2f, cy = (t + b) / 2f;
        if (face != null) {
            double[] lf = FriendCore.alive(life);                                                            // s570: 숨쉬기 · 갸웃 · 표정에 맞춘 들썩 · 꾸벅      // {dx, dy, rot, sx, sy} — 크기에 대한 비율 · 도
            float S = s * 1.06f, foot = cy + S / 2f;
            c.translate((float) lf[0] * s, (float) lf[1] * s);
            c.rotate((float) lf[2], cx, foot);
            c.scale((float) lf[3], (float) lf[4], cx, foot);
            dst.set(cx - S / 2f, cy - S / 2f + s * .04f, cx + S / 2f, cy + S / 2f + s * .04f);
            int w = (int) Math.round(bl[2] * 255);
            if (w < 255 && face0 != null && face0 != face) { paint.setAlpha(255); src.set(0, 0, face0.getWidth(), face0.getHeight()); c.drawBitmap(face0, src, dst, paint); }
            paint.setAlpha(Math.max(0, Math.min(255, w))); src.set(0, 0, face.getWidth(), face.getHeight()); c.drawBitmap(face, src, dst, paint); paint.setAlpha(255);
        } else if (still != null) {
            dst.set(cx - s / 2f, cy - s / 2f, cx + s / 2f, cy + s / 2f);
            src.set(0, 0, still.getWidth(), still.getHeight());
            c.drawBitmap(still, src, dst, paint);
        }
        c.restore();
        if (isShown() && getWindowVisibility() == VISIBLE) postInvalidateDelayed(face != null ? 16L : 120L);
    }
    @Override protected void onWindowVisibilityChanged(int v) { super.onWindowVisibilityChanged(v); if (v == VISIBLE) invalidate(); }
}
