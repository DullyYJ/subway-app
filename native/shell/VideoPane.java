package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

import android.animation.ValueAnimator;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.animation.DecelerateInterpolator;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * s580 길동무영상 (YJ 2026-12-24 "뉴스와 설정 사이에 길동무영상이라고 만들어서 유투브 영상도 스와이프로 골라서 재생할 수 있게 해줘").
 *   커뮤니티 '길동무영상' 칸의 본문 위에 덮는 화면. 길동무 유튜브 채널의 최신 영상을 위아래로 넘기며 고르면 그 자리에서 바로 재생한다(쇼츠처럼).
 *   · 목록: 채널 공개 목록(RSS) — 폰에 남겨 두고 30분마다 새로. 켜자마자 지난 목록을 보여 준다.
 *   · 넘기는 동안은 섬네일(유튜브 공개 이미지)로 보이고, 멈추면 유튜브 공식 플레이어(WebView)가 그 영상을 재생한다.
 *   · 위에 제목 · 몇 번째인지 · [유튜브에서 보기](유튜브 앱으로 연다).
 *   · 칸을 떠나거나 앱이 뒤로 가면 멈춘다.
 */
final class VideoPane extends FrameLayout {
    private final float dp;
    private final ShellCore.Store store;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newFixedThreadPool(2);
    private final Pager pager;
    private final Top top;
    private WebView web;
    private boolean webReady, running;
    private List<String[]> list = new ArrayList<String[]>();
    private int cur;
    private float off;                                  // 끌어 올린 거리(위로 +, px)
    private boolean loading, failed;
    private final HashMap<String, Bitmap> thumbs = new HashMap<String, Bitmap>();
    private final HashSet<String> asked = new HashSet<String>();
    private ValueAnimator anim;

    VideoPane(Context c, ShellCore.Store st) {
        super(c);
        dp = c.getResources().getDisplayMetrics().density;
        store = st;
        setBackgroundColor(0xFF000000);
        pager = new Pager(c);
        addView(pager, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        top = new Top(c);
        addView(top, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        list = VideoCore.unpack(store.get(VideoCore.K_LIST, ""));
        try { cur = Math.max(0, Math.min(list.size() - 1, Integer.parseInt(store.get(VideoCore.K_POS, "0")))); } catch (NumberFormatException e) { cur = 0; }
        slop = ViewConfiguration.get(c).getScaledTouchSlop();
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    /** 칸이 보이면 켠다(목록 새로 · 재생), 안 보이면 멈춘다. */
    void setRunning(boolean on) {
        if (running == on) return;
        running = on;
        setVisibility(on ? VISIBLE : GONE);
        if (on) {
            long at = 0L; try { at = Long.parseLong(store.get(VideoCore.K_AT, "0")); } catch (NumberFormatException ignored) { }
            if (list.isEmpty() || System.currentTimeMillis() - at > VideoCore.FRESH_MS) fetch();
            if (web != null) web.onResume();
            playCur();
        } else {
            js("stop()");
            if (web != null) web.onPause();
        }
    }

    // ───────── 목록 받기 ─────────
    private void fetch() {
        if (loading) return;
        loading = true; failed = false; pager.invalidate();
        io.execute(new Runnable() { @Override public void run() {
            final String xml = get(VideoCore.FEED);
            final List<String[]> v = VideoCore.parse(xml);
            main.post(new Runnable() { @Override public void run() {
                loading = false;
                if (v.isEmpty()) { failed = list.isEmpty(); pager.invalidate(); top.invalidate(); return; }
                String curId = cur < list.size() ? list.get(cur)[0] : "";
                list = v;
                store.put(VideoCore.K_LIST, VideoCore.pack(v));
                store.put(VideoCore.K_AT, String.valueOf(System.currentTimeMillis()));
                int keep = 0; for (int i = 0; i < v.size(); i++) if (v.get(i)[0].equals(curId)) keep = i;
                boolean same = curId.length() > 0 && keep < v.size() && v.get(keep)[0].equals(curId);
                cur = same ? keep : 0;
                failed = false;
                pager.invalidate(); top.invalidate();
                if (!same) playCur();
            } });
        } });
    }
    private static String get(String u) {
        HttpURLConnection c = null; InputStream in = null;
        try {
            c = (HttpURLConnection) new URL(u).openConnection();
            c.setConnectTimeout(8000); c.setReadTimeout(10000);
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) GilDongMu");
            if (c.getResponseCode() != 200) return null;
            in = c.getInputStream();
            ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) { b.write(buf, 0, n); if (b.size() > 2_000_000) break; }
            return b.toString("UTF-8");
        } catch (Throwable t) { return null; }
        finally { try { if (in != null) in.close(); } catch (Throwable ignored) { } if (c != null) c.disconnect(); }
    }
    private Bitmap thumb(final String id) {
        Bitmap b = thumbs.get(id);
        if (b != null || asked.contains(id)) return b;
        asked.add(id);
        io.execute(new Runnable() { @Override public void run() {
            Bitmap got = null; HttpURLConnection c = null; InputStream in = null;
            try {
                c = (HttpURLConnection) new URL(VideoCore.thumb(id)).openConnection();
                c.setConnectTimeout(8000); c.setReadTimeout(10000);
                if (c.getResponseCode() == 200) { in = c.getInputStream(); got = BitmapFactory.decodeStream(in); }
            } catch (Throwable ignored) { }
            finally { try { if (in != null) in.close(); } catch (Throwable ignored) { } if (c != null) c.disconnect(); }
            final Bitmap g = got;
            main.post(new Runnable() { @Override public void run() {
                if (g == null) { asked.remove(id); return; }
                if (thumbs.size() > 8) {                                                    // 지금 칸 근처만 남긴다
                    HashSet<String> keep = new HashSet<String>();
                    for (int d = -2; d <= 2; d++) { int i = cur + d; if (i >= 0 && i < list.size()) keep.add(list.get(i)[0]); }
                    for (String k : new ArrayList<String>(thumbs.keySet())) if (!keep.contains(k)) { thumbs.remove(k); asked.remove(k); }
                }
                thumbs.put(id, g); pager.invalidate();
            } });
        } });
        return null;
    }

    // ───────── 재생 ─────────
    private void ensureWeb(String first) {
        if (web != null) return;
        try {
            web = new WebView(getContext());
            web.setBackgroundColor(0xFF000000);
            WebSettings s = web.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setMediaPlaybackRequiresUserGesture(false);
            s.setSupportMultipleWindows(false);
            s.setAllowFileAccess(false);                                           // 플레이어 말고는 아무것도 못 읽게
            s.setAllowContentAccess(false);
            web.setWebChromeClient(new WebChromeClient());
            web.setWebViewClient(new WebViewClient() {
                @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                    if (r != null && r.isForMainFrame()) { open(String.valueOf(r.getUrl())); return true; }   // 플레이어 안 링크(유튜브 로고 등)는 유튜브 앱 · 브라우저로
                    return false;
                }
                @Override public void onPageFinished(WebView v, String url) { webReady = true; }
            });
            addView(web, 1, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
            web.loadDataWithBaseURL(VideoCore.ORIGIN + "/", VideoCore.html(first), "text/html", "utf-8", null);      // s581: 주소 = 앱 아이디(유튜브가 Referer 로 앱을 알아본다)
            playing = first;
        } catch (Throwable t) { web = null; }                     // WebView 가 없는 기기: 섬네일 + [유튜브에서 보기]로
    }
    private String playing = "";
    private void playCur() {
        if (!running || list.isEmpty()) return;
        String id = list.get(Math.max(0, Math.min(list.size() - 1, cur)))[0];
        store.put(VideoCore.K_POS, String.valueOf(cur));
        if (web == null) { ensureWeb(id); if (web == null) return; }
        else if (!id.equals(playing)) { playing = id; js("go('" + id + "')"); }
        else js("play()");
        web.setVisibility(VISIBLE);
    }
    private void js(String code) { if (web != null) try { web.evaluateJavascript(code, null); } catch (Throwable ignored) { } }
    private void open(String url) {
        try { Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url)); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getContext().startActivity(i); } catch (Throwable ignored) { }
    }

    // ───────── 위아래로 넘기기 ─────────
    private final int slop;
    private float downX, downY, lastY;
    private boolean dragging;
    private VelocityTracker vt;

    @Override public boolean onInterceptTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN: downX = e.getX(); downY = lastY = e.getY(); dragging = false; return false;
            case MotionEvent.ACTION_MOVE: {
                float dx = e.getX() - downX, dy = e.getY() - downY;
                if (!dragging && Math.abs(dy) > slop * 1.5f && Math.abs(dy) > Math.abs(dx) * 1.2f && list.size() > 0) { startDrag(e); return true; }
                return false;
            }
            default: return false;
        }
    }
    private void startDrag(MotionEvent e) {
        dragging = true; lastY = e.getY();
        if (anim != null) anim.cancel();
        if (vt != null) vt.recycle();
        vt = VelocityTracker.obtain(); vt.addMovement(e);
        js("stop()");
        if (web != null) web.setVisibility(INVISIBLE);                       // 넘기는 동안은 섬네일로
        if (getParent() != null) getParent().requestDisallowInterceptTouchEvent(true);
    }
    @Override public boolean onTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN: downX = e.getX(); downY = lastY = e.getY(); dragging = false; return true;
            case MotionEvent.ACTION_MOVE:
                if (!dragging) {
                    float dy0 = e.getY() - downY;
                    if (Math.abs(dy0) > slop * 1.5f && list.size() > 0) startDrag(e); else return true;
                }
                if (vt != null) vt.addMovement(e);
                off += lastY - e.getY(); lastY = e.getY();
                pager.invalidate(); top.invalidate();
                return true;
            case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL: {
                if (!dragging) { if (failed && e.getActionMasked() == MotionEvent.ACTION_UP) fetch(); return true; }
                dragging = false;
                float v = 0f;
                if (vt != null) { vt.addMovement(e); vt.computeCurrentVelocity(1000); v = -vt.getYVelocity(); vt.recycle(); vt = null; }
                float h = Math.max(1, getHeight());
                final int to = VideoCore.settle(cur, VideoCore.rubber(cur, off, list.size()), h, v, list.size());
                final float from = VideoCore.rubber(cur, off, list.size()) - (to - cur) * h;
                cur = to; off = from;
                anim = ValueAnimator.ofFloat(from, 0f);
                anim.setDuration(260); anim.setInterpolator(new DecelerateInterpolator(1.6f));
                anim.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() { @Override public void onAnimationUpdate(ValueAnimator a) { off = (Float) a.getAnimatedValue(); pager.invalidate(); top.invalidate(); } });
                anim.addListener(new android.animation.AnimatorListenerAdapter() { @Override public void onAnimationEnd(android.animation.Animator a) { off = 0f; pager.invalidate(); top.invalidate(); playCur(); } });
                anim.start();
                return true;
            }
            default: return true;
        }
    }

    /** 섬네일 칸들(지금 칸 · 위아래 칸)을 끌린 만큼 옮겨 그린다. */
    private final class Pager extends View {
        private final Paint p = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG), tx = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Rect src = new Rect(); private final RectF dst = new RectF();
        Pager(Context c) { super(c); tx.setColor(0xCCFFFFFF); tx.setTextSize(15f * dp); tx.setTextAlign(Paint.Align.CENTER); }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight();
            if (list.isEmpty()) {
                c.drawText(failed ? "영상을 불러오지 못했어요 · 눌러서 다시 시도" : "영상을 불러오는 중…", w / 2f, h / 2f, tx);
                return;
            }
            float o = VideoCore.rubber(cur, off, list.size());
            for (int d = -1; d <= 1; d++) {
                int i = cur + d; if (i < 0 || i >= list.size()) continue;
                float y0 = d * h - o;
                if (y0 > h || y0 + h < 0) continue;
                Bitmap b = thumb(list.get(i)[0]);
                if (b == null) { tx.setAlpha(120); c.drawText("…", w / 2f, y0 + h / 2f, tx); tx.setAlpha(204); continue; }
                float bw = b.getWidth(), bh = b.getHeight(), k = Math.max(w / bw, h / bh);          // 칸을 꽉 채우게(가운데 자르기) — 쇼츠 섬네일의 검은 띠가 잘린다
                float cw = w / k, ch = h / k;
                src.set((int) ((bw - cw) / 2), (int) ((bh - ch) / 2), (int) ((bw + cw) / 2), (int) ((bh + ch) / 2));
                dst.set(0, y0, w, y0 + h);
                c.drawBitmap(b, src, dst, p);
            }
        }
    }

    /** 위 띠: 제목 · 몇 번째 · [유튜브에서 보기] · 처음엔 넘기기 안내. 띠 밖 누름은 아래(플레이어)가 받는다. */
    private final class Top extends View {
        private final Paint bg = new Paint(), t1 = new Paint(Paint.ANTI_ALIAS_FLAG), t2 = new Paint(Paint.ANTI_ALIAS_FLAG), pill = new Paint(Paint.ANTI_ALIAS_FLAG), pt = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF btn = new RectF();
        private boolean btnDown;
        Top(Context c) {
            super(c);
            t1.setColor(0xFFFFFFFF); t1.setTextSize(15f * dp); t1.setTypeface(Typeface.DEFAULT_BOLD); t1.setShadowLayer(3f * dp, 0, 1f * dp, 0x99000000);
            t2.setColor(0xD9FFFFFF); t2.setTextSize(12f * dp); t2.setShadowLayer(3f * dp, 0, 1f * dp, 0x99000000);
            pill.setColor(0xE6FF0033); pt.setColor(0xFFFFFFFF); pt.setTextSize(12f * dp); pt.setTypeface(Typeface.DEFAULT_BOLD); pt.setTextAlign(Paint.Align.CENTER);
        }
        @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
            bg.setShader(new LinearGradient(0, 0, 0, 86f * dp, 0x99000000, 0x00000000, Shader.TileMode.CLAMP));
        }
        @Override protected void onDraw(Canvas c) {
            if (list.isEmpty()) return;
            float w = getWidth();
            c.drawRect(0, 0, w, 86f * dp, bg);
            String title = VideoCore.shown(list.get(cur)[1]);
            float bw = 104f * dp, bh = 28f * dp;
            btn.set(w - bw - 12f * dp, 12f * dp, w - 12f * dp, 12f * dp + bh);
            float maxW = btn.left - 14f * dp - 10f * dp;
            String tt = title; while (tt.length() > 1 && t1.measureText(tt) > maxW) tt = tt.substring(0, tt.length() - 1);
            if (!tt.equals(title)) tt = tt.substring(0, Math.max(0, tt.length() - 1)) + "…";
            c.drawText(tt, 14f * dp, 31f * dp, t1);
            String sub = "길동무영상 · " + (cur + 1) + " / " + list.size() + (cur == 0 && list.size() > 1 ? " · 위로 넘기면 다음 영상" : "");
            c.drawText(sub, 14f * dp, 52f * dp, t2);
            c.drawRoundRect(btn, bh / 2f, bh / 2f, pill);
            c.drawText("유튜브에서 보기", btn.centerX(), btn.centerY() + 4f * dp, pt);
        }
        /** [유튜브에서 보기]를 눌렀는가(눌렀으면 그 누름은 여기서 끝). */
        boolean tap(MotionEvent e) {
            if (list.isEmpty()) return false;
            boolean in = btn.contains(e.getX(), e.getY());
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: btnDown = in; return in;
                case MotionEvent.ACTION_UP: if (btnDown && in) { btnDown = false; js("stop()"); open(VideoCore.watch(list.get(cur)[0])); return true; } btnDown = false; return false;
                default: return btnDown;
            }
        }
        @Override public boolean onTouchEvent(MotionEvent e) { return tap(e); }
    }
}
