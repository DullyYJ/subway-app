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

import android.graphics.BitmapRegionDecoder;

import java.io.InputStream;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 길동무 친구 대화 화면의 동그란 프로필(위 친구 고르기 줄 · 친구 말풍선 옆).
 *   s566 원 안에서 움직이게 → s567 얼굴만 · 숨쉬기 → s569 친구마다 고른 얼굴 · 표정 → s570 표정 겹치기 →
 *   s571 (YJ "독슐 등 다 부자연스러워. 그래픽 좋게 하고 자연스럽게 게임 캐릭터가 움직이듯이 끊김 없이"):
 *   · 서로 다른 자세 칸을 바꿔 끼우지 않는다. 상자 안과 같은 걷기 시트(chars3d/<id>.webp, 4×4 = 16칸)를 원본 화질로 읽어
 *     친구마다 고른 얼굴 자리(FriendCore.WALK_FACE)만 16장 잘라 두고, 끊김 없이 이어지는 16칸 동작을 그대로 돌린다(FriendCore.idleFrame).
 *     독슐은 날갯짓하며 고개를 까딱이고, 둘숑 · 뽀푸는 털이 들썩이고, 러블은 귀와 고개가 움직인다 — 게임 캐릭터의 대기 동작처럼.
 *   · 그 위에 아주 작은 숨쉬기만 더한다. 원 밖으로 삐져나오지 않게 동그랗게 자른다.
 *   · 다 읽기 전에는 예전처럼 웃는 얼굴 한 장(still). 화면에 안 보이면 다시 그리지 않는다.
 *   s577 (YJ "이것도 4K 마냥 고화질로"): 같은 3D 모델을 얼굴만 크게(칸 256px, 예전 잘라 낸 얼굴의 약 2배) 다시 찍은 고화질 시트를 쓴다.
 *   · chars3d/face/<id>.webp = 걷기 16칸 얼굴 · <id>_e1~e4.webp = 같은 16칸 그대로 표정만 바꾼 칸(웃음 · 눈 감음 · 입 벌려 웃음 · 찡긋).
 *     표정 칸이 걷기 칸과 똑같은 자세라 겹쳐도 어긋남이 없다. 표정 칸은 곧 쓸 것만 미리 한 칸씩 읽는다(메모리 아낌).
 *   · 고화질 시트가 없거나 못 읽으면 예전 방식(걷기 시트 잘라 쓰기 · 자세 칸 겹치기) 그대로.
 */
final class FriendFace extends View {
    private static final HashMap<String, Bitmap[]> FRAMES = new HashMap<String, Bitmap[]>();     // 친구마다 얼굴 16칸
    private static final HashSet<String> LOADING = new HashSet<String>();
    private static final HashMap<String, Bitmap[]> EXPR = new HashMap<String, Bitmap[]>();       // s572: 친구마다 {웃음 칸, 눈 감음 칸}(자세 시트 원본 칸)
    private static final HashMap<String, BitmapRegionDecoder[]> HDX = new HashMap<String, BitmapRegionDecoder[]>();   // s577: 친구마다 고화질 표정 시트 4장
    private static final HashSet<String> HDQ = new HashSet<String>();
    private static final LinkedHashMap<String, Bitmap> HDC = new LinkedHashMap<String, Bitmap>(64, .75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Bitmap> e) { return size() > 48; }
    };
    private static final ExecutorService HDE = Executors.newSingleThreadExecutor();
    private static volatile int tgt;                                                                  // 칸을 줄여 둘 크기(px) — 화면 크기에 맞춤
    private final FriendCore.FaceLife life;
    private final int fi;
    private final Rect esrc = new Rect();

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
        int k = -1; for (int j = 0; j < FriendCore.IDS.length; j++) if (FriendCore.IDS[j].equals(id)) k = j; fi = k;
        life = new FriendCore.FaceLife((long) (Math.random() * Long.MAX_VALUE), fps);          // s572: 표정은 동그라미마다 따로 무작위
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        if (tgt == 0) tgt = Math.max(96, Math.min(256, Math.round(56 * c.getResources().getDisplayMetrics().density)));
        load(c, id);
    }

    /** 걷기 시트를 원본 화질로 읽어 얼굴 자리 16장을 잘라 둔다(친구마다 한 번). */
    private static void load(final Context c, final String id) {
        synchronized (FRAMES) { if (FRAMES.containsKey(id) || LOADING.contains(id)) return; LOADING.add(id); }
        final Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
        new Thread(new Runnable() {
            @Override public void run() {
                Bitmap[] out = null; InputStream in = null;
                try { out = loadHd(app, id); } catch (Throwable ignored) { out = null; }                  // s577: 고화질 얼굴 시트 먼저
                if (out == null) try {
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
                Bitmap[] ex = null; InputStream in2 = null;                                          // s572: 표정 칸 두 개(원본 화질)
                try {
                    int fi = -1; for (int i = 0; i < FriendCore.IDS.length; i++) if (FriendCore.IDS[i].equals(id)) fi = i;
                    if (fi >= 0 && fi < FriendCore.EXPR_CELL.length) {
                        in2 = app.getAssets().open("chars3d/" + Chars.file(id + "_pose") + ".webp");
                        Bitmap ps = BitmapFactory.decodeStream(in2, null, new BitmapFactory.Options());
                        if (ps != null) {
                            int cw = ps.getWidth() / 4, ch = ps.getHeight() / 2; ex = new Bitmap[FriendCore.EXPR_CELL[fi].length];
                            for (int k = 0; k < ex.length; k++) { int cell = FriendCore.EXPR_CELL[fi][k]; ex[k] = Bitmap.createBitmap(ps, (cell % 4) * cw, (cell / 4) * ch, cw, ch); }
                            ps.recycle();
                        }
                    }
                } catch (Throwable ignored) { ex = null;
                } finally { try { if (in2 != null) in2.close(); } catch (Throwable ignored) { } }
                synchronized (FRAMES) { FRAMES.put(id, out); EXPR.put(id, ex); LOADING.remove(id); }
            }
        }, "friend-face").start();
    }

    /** s577: 고화질 얼굴 시트(chars3d/face/<id>.webp, 4×4)를 화면 크기로 줄여 16칸 · 표정 시트 4장은 칸 단위로 읽게 열어 둔다. 없으면 null. */
    private static Bitmap[] loadHd(Context app, String id) {
        InputStream in = null; Bitmap sheet = null;
        try {
            in = app.getAssets().open("chars3d/face/" + id + ".webp");
            sheet = BitmapFactory.decodeStream(in, null, new BitmapFactory.Options());
            if (sheet == null) return null;
            int cw = sheet.getWidth() / 4, ch = sheet.getHeight() / 4, t = tgt > 0 ? Math.min(tgt, cw) : cw;
            Bitmap[] out = new Bitmap[16];
            for (int k = 0; k < 16; k++) {
                Bitmap cell = Bitmap.createBitmap(sheet, (k % 4) * cw, (k / 4) * ch, cw, ch);
                out[k] = t < cw ? Bitmap.createScaledBitmap(cell, t, t, true) : cell;
                if (out[k] != cell) cell.recycle();
            }
            BitmapRegionDecoder[] dx = new BitmapRegionDecoder[4];
            for (int e = 0; e < 4; e++) {
                InputStream ie = null;
                try { ie = app.getAssets().open("chars3d/face/" + id + "_e" + (e + 1) + ".webp"); dx[e] = BitmapRegionDecoder.newInstance(ie, false); }
                catch (Throwable ignored) { dx[e] = null; }
                finally { try { if (ie != null) ie.close(); } catch (Throwable ignored) { } }
            }
            synchronized (FRAMES) { HDX.put(id, dx); }
            return out;
        } catch (Throwable t) {
            return null;
        } finally {
            if (sheet != null) sheet.recycle();
            try { if (in != null) in.close(); } catch (Throwable ignored) { }
        }
    }

    /** s577: 표정 e(1~4) · 걷기 칸 f 의 고화질 칸을 뒤에서 읽어 둔다(이미 있거나 읽는 중이면 그대로). */
    private static void want(final String id, final int e, final int f) {
        final String k = id + "/" + e + "/" + f;
        synchronized (HDC) { if (HDC.containsKey(k) || HDQ.contains(k)) return; HDQ.add(k); }
        HDE.execute(new Runnable() {
            @Override public void run() {
                Bitmap b = null;
                try {
                    BitmapRegionDecoder d; synchronized (FRAMES) { BitmapRegionDecoder[] a = HDX.get(id); d = a != null && e >= 1 && e <= a.length ? a[e - 1] : null; }
                    if (d != null) {
                        int cw = d.getWidth() / 4, ch = d.getHeight() / 4;
                        synchronized (d) { b = d.decodeRegion(new Rect((f % 4) * cw, (f / 4) * ch, (f % 4) * cw + cw, (f / 4) * ch + ch), null); }
                        int t = tgt;
                        if (b != null && t > 0 && b.getWidth() > t) { Bitmap sc = Bitmap.createScaledBitmap(b, t, t, true); if (sc != b) { b.recycle(); b = sc; } }
                    }
                } catch (Throwable ignored) { b = null; }
                synchronized (HDC) { HDQ.remove(k); if (b != null) HDC.put(k, b); }
            }
        });
    }
    private static boolean hasHd(String id) { synchronized (FRAMES) { return HDX.containsKey(id); } }

    // s574 (YJ "여기도 프레임 120으로"): 프로필 동그라미가 보이는 화면은 그 기기의 최대 주사율로.
    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        try {
            Context cx = getContext();
            if (cx instanceof android.app.Activity) {
                android.view.Window w = ((android.app.Activity) cx).getWindow();
                android.view.WindowManager.LayoutParams lp = w.getAttributes(); float best = 0f;
                for (android.view.Display.Mode m : w.getWindowManager().getDefaultDisplay().getSupportedModes()) best = Math.max(best, m.getRefreshRate());
                if (best > 0f && lp.preferredRefreshRate != best) { lp.preferredRefreshRate = best; w.setAttributes(lp); }
            }
        } catch (Throwable ignored) { /* 못 올려도 그림은 그대로 */ }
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
        Bitmap[] ex; synchronized (FRAMES) { ex = EXPR.get(id); }
        double[] st = this.life.step(life);                                                     // s572: {걷기 칸, 표정, 비율, 세로 배율, 기울기}
        int frame = (int) st[0];
        Bitmap face = fs != null ? fs[frame] : null;
        if (face != null) {
            float S = s * 1.08f, foot = cy + S / 2f, by = (float) st[3];
            if (st[4] != 0) c.rotate((float) st[4], cx, foot);                                  // 웃는 동안 고개 갸웃
            c.scale(1f + (1f - by) * .5f, by, cx, foot);                       // 아래를 기준으로 숨쉬기 · 표정이 바뀌는 순간 살짝 움찔
            dst.set(cx - S / 2f, cy - S / 2f, cx + S / 2f, cy + S / 2f);
            src.set(0, 0, face.getWidth(), face.getHeight());
            c.drawBitmap(face, src, dst, paint);
            Bitmap nx = fs[(frame + 1) % 16];                                                 // s573: 다음 칸을 겹쳐 — 느려도 끊김 없이
            if (st[5] > .01 && nx != null) { paint.setAlpha((int) Math.round(255 * st[5])); c.drawBitmap(nx, src, dst, paint); paint.setAlpha(255); }
            int e = (int) st[1];
            boolean hd = hasHd(id);
            if (hd) {                                                                               // s577: 곧 올 표정 칸을 미리 읽는다
                int[] pk = this.life.peek(life);
                if (pk[0] > 0 && this.life.until(life) < 1.0) for (int d = -1; d <= 2; d++) want(id, pk[0], ((pk[1] + d) % 16 + 16) % 16);
            }
            Bitmap hb = null;
            if (hd && e > 0 && st[2] > 0) { synchronized (HDC) { hb = HDC.get(id + "/" + e + "/" + frame); } if (hb == null) want(id, e, frame); }
            if (hb != null) {                                                                       // s577: 같은 자세의 고화질 표정 칸을 그대로 겹친다
                src.set(0, 0, hb.getWidth(), hb.getHeight());
                paint.setAlpha((int) Math.round(255 * Math.max(0, Math.min(1, st[2]))));
                c.drawBitmap(hb, src, dst, paint);
                paint.setAlpha(255);
            } else if (e > 0 && ex != null && e <= ex.length && fi >= 0 && st[2] > 0) {                                     // 지금 걷기 칸에 맞춘 자리의 표정을 겹친다
                Bitmap eb = ex[e - 1]; int[] a = FriendCore.EXPR_AT[fi][frame]; int o = (e - 1) * 3;
                double sc = eb.getWidth() / 256.0; int half = (int) Math.round(a[o + 2] * sc / 2);
                int ex0 = (int) Math.round(a[o] * sc), ey0 = (int) Math.round(a[o + 1] * sc);
                esrc.set(Math.max(0, ex0 - half), Math.max(0, ey0 - half), Math.min(eb.getWidth(), ex0 + half), Math.min(eb.getHeight(), ey0 + half));
                paint.setAlpha((int) Math.round(255 * Math.max(0, Math.min(1, st[2]))));
                c.drawBitmap(eb, esrc, dst, paint);
                paint.setAlpha(255);
            }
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
