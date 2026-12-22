package com.dullyyj.subway;   // ★ 앱 패키지와 같아야 한다

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/**
 * s548 (YJ 2026-12-22: "사용설명은 실제 화면으로 해당 화면에 처음 진입할때 해당 화면에 대한 설명을 돼지꼬리로 보여주는건어때?"):
 * 실제 화면 위를 어둡게 덮고, 설명할 칸만 밝게 뚫은 뒤 설명 상자에서 그 칸까지 지시선(돼지꼬리 — 상자 쪽 끝이 한 번 말린 곡선)을 긋는다.
 * 글 · 고를 칸은 엔진(/screen/tabs 의 guide)이 정하고, 여기는 받은 자리(px)에 그리기만 한다. 아무 데나 누르면 닫힌다.
 * hand 인 칸(길동무 친구들)에는 '잡아서 끌어 던지는' 손가락 동그라미 움직임을 되풀이해 보여 준다.
 */
public final class GuideView extends View {
    /** 설명 한 줄: r = 밝게 남길 칸(이 뷰 기준 px, 없으면 가운데 상자만) · t = 설명 · hand = 던지기 손짓. */
    public static final class Item {
        public RectF r; public String t = ""; public boolean hand;
        public Item(RectF r, String t, boolean hand) { this.r = r; this.t = t == null ? "" : t; this.hand = hand; }
    }
    public interface Done { void done(); }

    private final float d;                                   // dp → px
    private final List<Item> items = new ArrayList<Item>();
    private final List<RectF> boxes = new ArrayList<RectF>();
    private final List<StaticLayout> texts = new ArrayList<StaticLayout>();
    private final List<float[]> lines = new ArrayList<float[]>();     // 상자 쪽 점(x,y) · 칸 쪽 점(x,y) · 아래로(1)/위로(-1)
    private final Paint dim = new Paint(Paint.ANTI_ALIAS_FLAG), ring = new Paint(Paint.ANTI_ALIAS_FLAG), box = new Paint(Paint.ANTI_ALIAS_FLAG),
        line = new Paint(Paint.ANTI_ALIAS_FLAG), dot = new Paint(Paint.ANTI_ALIAS_FLAG), tap = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG), hint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final int accent;
    private Done done;
    private boolean laid, closing;
    private float bottomGap;
    private long born;

    public GuideView(Context c, float dpr, boolean dark) {
        super(c);
        d = dpr;
        accent = dark ? 0xFFD4AF37 : 0xFF1D9BF0;
        dim.setColor(0xC8101018); dim.setStyle(Paint.Style.FILL);
        ring.setStyle(Paint.Style.STROKE); ring.setStrokeWidth(2.2f * d); ring.setColor(accent);
        box.setStyle(Paint.Style.FILL); box.setColor(Color.WHITE);
        line.setStyle(Paint.Style.STROKE); line.setStrokeWidth(2.2f * d); line.setColor(Color.WHITE); line.setStrokeCap(Paint.Cap.ROUND); line.setStrokeJoin(Paint.Join.ROUND);
        dot.setStyle(Paint.Style.FILL); dot.setColor(Color.WHITE);
        tp.setColor(0xFF1C1C1E); tp.setTextSize(14.5f * d); tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        hint.setColor(0xE6FFFFFF); hint.setTextSize(12.5f * d); hint.setTextAlign(Paint.Align.CENTER);
        setClickable(true);
        born = SystemClock.uptimeMillis();
    }
    /** 칸 · 글을 넣는다. bottomGapPx = 아래 탭 막대 높이(닫기 안내를 그 위에 둔다). */
    public void setItems(List<Item> list, float bottomGapPx, Done cb) {
        items.clear(); if (list != null) items.addAll(list);
        bottomGap = bottomGapPx; done = cb; laid = false;
        invalidate();
    }

    // s550 (YJ 2026-12-23: "화면에 설명이 한번에 나오는게 아니라 한부분씩 차례대로"): 한 번에 한 칸만 — 누르면 다음 칸, 마지막에서 누르면 닫힌다.
    private int step;
    private long stepAt = SystemClock.uptimeMillis();
    @Override public boolean onTouchEvent(MotionEvent e) {
        if (e.getActionMasked() == MotionEvent.ACTION_UP && !closing && SystemClock.uptimeMillis() - stepAt > 350L) {      // 뜨자마자(또는 막 넘긴 뒤) 누른 손가락은 무시
            if (step < items.size() - 1) { step++; stepAt = SystemClock.uptimeMillis(); born = stepAt; invalidate(); }
            else close();
        }
        return true;                                                     // 설명이 떠 있는 동안 아래 화면은 눌리지 않는다
    }
    public void close() {
        if (closing) return;
        closing = true;
        animate().alpha(0f).setDuration(180L).withEndAction(new Runnable() { @Override public void run() {
            if (getParent() instanceof android.view.ViewGroup) ((android.view.ViewGroup) getParent()).removeView(GuideView.this);
            if (done != null) done.done();
        } }).start();
    }

    // ── 자리 잡기: 상자는 칸의 아래 · 위(거리 40 · 28 · 18dp) × 가운데 · 왼쪽 · 오른쪽 후보 중, 화면 안 · 다른 칸이나 상자와 겹치지 않고
    //    지시선이 다른 칸을 가로지르지 않는 첫 자리. 없으면 겹침이 가장 적은 자리(미리보기와 같은 규칙).
    private void layoutBoxes() {
        boxes.clear(); texts.clear(); lines.clear();
        float W = getWidth(), H = getHeight(), m = 16f * d, maxW = Math.min(W - 2 * m, 260f * d), padX = 13f * d, padY = 10f * d;
        float topB = 0f, botB = H - bottomGap - 40f * d;
        int centerN = 0;
        for (Item it : items) {
            List<RectF> holes = new ArrayList<RectF>();                    // s550: 한 칸씩 보여 주므로 자리는 칸마다 따로(그 칸만 피한다)
            if (it.r != null) holes.add(grow(it.r, 8f * d));
            List<RectF> taken = new ArrayList<RectF>(holes);
            centerN = 0;
            StaticLayout sl = make(it.t, (int) (maxW - 2 * padX));
            float bw = maxLine(sl) + 2 * padX, bh = sl.getHeight() + 2 * padY;
            RectF b;
            if (it.r == null) {
                float cy = H * 0.42f + centerN * (bh + 12f * d); centerN++;
                b = new RectF((W - bw) / 2f, cy, (W + bw) / 2f, cy + bh);
                lines.add(null);
            } else {
                RectF own = grow(it.r, 8f * d), best = null; int bestHits = Integer.MAX_VALUE, bestDir = 1, dirOk = 0;
                float tx = it.r.centerX(); b = null;
                search:
                for (int dir = 1; dir >= -1; dir -= 2) for (float g : new float[] { 40f, 28f, 18f }) for (int xm = 0; xm < 3; xm++) {
                    float ty = dir > 0 ? it.r.bottom + g * d : it.r.top - g * d - bh;
                    float cx = xm == 0 ? Math.max(m + bw / 2f, Math.min(W - m - bw / 2f, tx)) : (xm == 1 ? m + bw / 2f : W - m - bw / 2f);
                    RectF c = new RectF(cx - bw / 2f, ty, cx + bw / 2f, ty + bh);
                    boolean outB = c.top < topB || c.bottom > botB;
                    int hits = outB ? 5 : 0;
                    for (RectF t : taken) if (RectF.intersects(t, c)) hits++;
                    if (hits < bestHits) { bestHits = hits; best = c; bestDir = dir; }
                    if (hits > 0) continue;
                    float ax = Math.max(c.left + 18f * d, Math.min(c.right - 18f * d, tx)), y0 = dir > 0 ? c.top : c.bottom, y1 = dir > 0 ? it.r.bottom : it.r.top;
                    RectF seg = new RectF(Math.min(ax, tx) - 2f, Math.min(y0, y1) + 1f, Math.max(ax, tx) + 2f, Math.max(y0, y1) - 1f);
                    boolean cross = false;
                    for (RectF h : holes) if (h != own && !h.equals(own) && RectF.intersects(h, seg)) { cross = true; break; }
                    if (cross) continue;
                    b = c; dirOk = dir; break search;
                }
                int dir = b != null ? dirOk : bestDir;
                if (b == null) b = best;
                float ax = Math.max(b.left + 18f * d, Math.min(b.right - 18f * d, tx));
                lines.add(new float[] { ax, dir > 0 ? b.top : b.bottom, tx, dir > 0 ? it.r.bottom + 3f * d : it.r.top - 3f * d, dir });
            }
            boxes.add(b); texts.add(sl);
        }
        laid = true;
    }
    private static RectF grow(RectF r, float g) { return new RectF(r.left - g, r.top - g, r.right + g, r.bottom + g); }
    private StaticLayout make(String s, int w) {
        if (android.os.Build.VERSION.SDK_INT >= 23) return StaticLayout.Builder.obtain(s, 0, s.length(), tp, Math.max(10, w)).setLineSpacing(2f * d, 1f).build();
        return new StaticLayout(s, tp, Math.max(10, w), Layout.Alignment.ALIGN_NORMAL, 1f, 2f * d, false);
    }
    private static float maxLine(StaticLayout sl) { float m = 0f; for (int i = 0; i < sl.getLineCount(); i++) m = Math.max(m, sl.getLineWidth(i)); return m; }

    @Override protected void onSizeChanged(int w, int h, int ow, int oh) { super.onSizeChanged(w, h, ow, oh); laid = false; }

    @Override protected void onDraw(Canvas cv) {
        if (getWidth() == 0) return;
        if (!laid) layoutBoxes();
        // ① 어둡게 덮고 설명할 칸만 뚫는다
        path.reset(); path.setFillType(Path.FillType.EVEN_ODD);
        path.addRect(0f, 0f, getWidth(), getHeight(), Path.Direction.CW);
        int k = Math.max(0, Math.min(step, items.size() - 1));
        Item cur = items.isEmpty() ? null : items.get(k);
        if (cur != null && cur.r != null) path.addRoundRect(grow(cur.r, 6f * d), 14f * d, 14f * d, Path.Direction.CW);
        cv.drawPath(path, dim);
        if (cur != null && cur.r != null) cv.drawRoundRect(grow(cur.r, 6f * d), 14f * d, 14f * d, ring);
        // ② 지시선(돼지꼬리) · 설명 상자 — 지금 차례 한 칸만
        float ap = Math.min(1f, (SystemClock.uptimeMillis() - stepAt) / 220f);
        for (int i = k; i < boxes.size() && i == k; i++) {
            float[] ln = lines.get(i);
            if (ln != null) pigtail(cv, ln[0], ln[1], ln[2], ln[3], ln[4]);
            RectF b = boxes.get(i);
            box.setAlpha((int) (255 * ap));
            cv.drawRoundRect(b, 12f * d, 12f * d, box);
            box.setAlpha(255);
            cv.save(); cv.translate(b.left + 13f * d, b.top + 10f * d); texts.get(i).draw(cv); cv.restore();
        }
        // ③ 던지기 손짓
        boolean anim = false;
        if (cur != null && cur.hand && cur.r != null) { hand(cv, cur.r); anim = true; }
        if (ap < 1f) anim = true;
        // ④ 차례 · 다음/닫기 안내
        String hs = (items.size() > 1 ? (k + 1) + "/" + items.size() + "  " : "") + (k < items.size() - 1 ? "화면을 누르면 다음" : "화면을 누르면 닫혀요");
        float hy = getHeight() - bottomGap - 16f * d, hw = hint.measureText(hs);
        box.setColor(0x96000000); cv.drawRoundRect(new RectF(getWidth() / 2f - hw / 2f - 12f * d, hy - 14.5f * d, getWidth() / 2f + hw / 2f + 12f * d, hy + 6f * d), 10f * d, 10f * d, box); box.setColor(Color.WHITE);
        cv.drawText(hs, getWidth() / 2f, hy, hint);
        if (anim && !closing) postInvalidateOnAnimation();
    }
    /** 상자 쪽 끝에서 한 번 작게 말렸다가(돼지꼬리) 칸까지 부드럽게 휘어 내려가는 선 + 칸 쪽 끝의 점. */
    private void pigtail(Canvas cv, float x0, float y0, float x1, float y1, float dir) {
        float r = 6f * d, s = dir > 0 ? -1f : 1f;                     // 상자에서 칸 쪽으로 나가는 방향(아래 상자면 위로)
        float cx = x0 + r, cy = y0 + s * (r + 2f * d);
        path.reset();
        path.moveTo(x0, y0);
        path.lineTo(x0, cy);
        path.addArc(new RectF(cx - 2f * r, cy - r, cx, cy + r), 180f, s > 0 ? -300f : 300f);      // 작은 고리
        path.moveTo(x0, cy + s * r * 0.9f);
        float my = (cy + y1) / 2f;
        path.cubicTo(x0, my, x1, my, x1, y1);
        cv.drawPath(path, line);
        cv.drawCircle(x1, y1, 4.2f * d, dot);
        tap.setStyle(Paint.Style.STROKE); tap.setStrokeWidth(1.6f * d); tap.setColor(0x99FFFFFF);
        cv.drawCircle(x1, y1, 8f * d, tap);
    }
    /** 친구를 누르고(0.2) 끌어 올렸다가(0.65) 놓아(0.8) 던지는 손가락 동그라미 — 2.2초마다 되풀이. */
    private void hand(Canvas cv, RectF r) {
        long t = (SystemClock.uptimeMillis() - born) % 2200L; float u = t / 2200f;
        float sx = r.left + r.width() * 0.45f, sy = r.top + r.height() * 0.78f, ex = sx + Math.min(110f * d, r.width() * 0.32f), ey = sy - Math.min(90f * d, r.height() * 0.45f);
        if (u > 0.9f) return;
        float k = u < 0.25f ? 0f : (u < 0.65f ? (u - 0.25f) / 0.4f : 1f), e = k * k * (3f - 2f * k);
        float x = sx + (ex - sx) * e, y = sy + (ey - sy) * e - (float) Math.sin(Math.PI * e) * 18f * d;
        float a = u < 0.1f ? u / 0.1f : (u > 0.75f ? Math.max(0f, 1f - (u - 0.75f) / 0.15f) : 1f);
        if (k > 0f && k < 1f) for (int i = 1; i <= 5; i++) {                                 // 끄는 자국
            float kk = Math.max(0f, e - i * 0.06f), tx = sx + (ex - sx) * kk, ty = sy + (ey - sy) * kk - (float) Math.sin(Math.PI * kk) * 18f * d;
            tap.setStyle(Paint.Style.FILL); tap.setColor(Color.argb((int) (90 * a * (1f - i / 6f)), 255, 255, 255)); cv.drawCircle(tx, ty, (9f - i) * d, tap);
        }
        boolean down = u >= 0.15f && u < 0.7f;
        tap.setStyle(Paint.Style.FILL); tap.setColor(Color.argb((int) (230 * a), 255, 255, 255));
        cv.drawCircle(x, y, (down ? 12f : 15f) * d, tap);
        tap.setStyle(Paint.Style.STROKE); tap.setStrokeWidth(2.4f * d); tap.setColor((accent & 0x00FFFFFF) | ((int) (255 * a) << 24));
        cv.drawCircle(x, y, (down ? 17f : 20f) * d, tap);
        if (u >= 0.7f && u < 0.9f) {                                                         // 놓는 순간 퍼지는 동그라미
            float g = (u - 0.7f) / 0.2f;
            tap.setColor(Color.argb((int) (200 * (1f - g)), 255, 255, 255)); cv.drawCircle(ex, ey, (20f + 22f * g) * d, tap);
        }
    }
}
