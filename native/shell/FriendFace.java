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
 * s566 (YJ 2026-12-24 "프사도 각 캐릭터들이 원 안에서 움직이게 해줘"): 길동무 친구 대화 화면의 동그란 프로필(위 친구 고르기 줄 · 친구 말풍선 옆)이
 * 그 친구의 걷기 시트(chars3d/<id>.webp, 4×4 = 16칸)로 원 안에서 제자리걸음을 한다. 빠르기는 상자 안(SceneCore)과 같은 친구별 fps.
 *   · 시트를 다 읽기 전에는 예전처럼 웃는 얼굴 한 장(still)을 그린다. 시트는 친구마다 한 번만 읽어 함께 쓴다(WALK).
 *   · 원 밖으로 삐져나오지 않게 동그랗게 자른다. 화면에 안 보이면(앱이 뒤로 가거나 스크롤로 가려지면) 다시 그리지 않는다.
 *   · 그림이 바뀌는 때(친구별 fps)에만 다시 그려 배터리를 아낀다.
 */
final class FriendFace extends View {
    private static final HashMap<String, Bitmap> WALK = new HashMap<String, Bitmap>();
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
        t0 = SystemClock.uptimeMillis() - (long) (Math.random() * 2000);       // 동그라미마다 걸음이 조금씩 어긋나게
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        load(c, id);
    }

    private static void load(final Context c, final String id) {
        synchronized (WALK) { if (WALK.containsKey(id) || LOADING.contains(id)) return; LOADING.add(id); }
        final Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
        new Thread(new Runnable() {
            @Override public void run() {
                Bitmap b = null; InputStream in = null;
                try {
                    in = app.getAssets().open("chars3d/" + Chars.file(id) + ".webp");
                    BitmapFactory.Options o = new BitmapFactory.Options(); o.inSampleSize = 2;
                    b = BitmapFactory.decodeStream(in, null, o);
                } catch (Throwable ignored) {
                } finally { try { if (in != null) in.close(); } catch (Throwable ignored) { } }
                synchronized (WALK) { WALK.put(id, b); LOADING.remove(id); }
            }
        }, "friend-face").start();
    }

    @Override protected void onDraw(Canvas c) {
        float l = getPaddingLeft(), t = getPaddingTop(), r = getWidth() - getPaddingRight(), b = getHeight() - getPaddingBottom();
        if (r <= l || b <= t) return;
        Bitmap sheet; synchronized (WALK) { sheet = WALK.get(id); }
        oval.set(0, 0, getWidth(), getHeight());
        clip.rewind(); clip.addOval(oval, Path.Direction.CW);
        c.save(); c.clipPath(clip);
        float s = Math.min(r - l, b - t), cx = (l + r) / 2f, cy = (t + b) / 2f;
        dst.set(cx - s / 2f, cy - s / 2f, cx + s / 2f, cy + s / 2f);
        long ms = SystemClock.uptimeMillis() - t0;
        if (sheet != null) {
            int cw = sheet.getWidth() / 4, ch = sheet.getHeight() / 4;
            int idx = (int) ((ms * fps / 1000L) % 16L);
            src.set((idx % 4) * cw, (idx / 4) * ch, (idx % 4) * cw + cw, (idx / 4) * ch + ch);
            c.drawBitmap(sheet, src, dst, paint);
        } else if (still != null) {
            src.set(0, 0, still.getWidth(), still.getHeight());
            c.drawBitmap(still, src, dst, paint);
        }
        c.restore();
        if (isShown() && getWindowVisibility() == VISIBLE) postInvalidateDelayed(sheet != null ? Math.max(16L, 1000L / fps) : 120L);
    }
    @Override protected void onWindowVisibilityChanged(int v) { super.onWindowVisibilityChanged(v); if (v == VISIBLE) invalidate(); }
}
