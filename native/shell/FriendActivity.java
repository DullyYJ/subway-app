package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

/**
 * 길동무 친구와 대화하기 (s555 · YJ 2026-12-23 "커뮤니티 탭에 길동무 친구와 대화하기를 따로 만들어서 그 친구와 대화하는것").
 *   커뮤니티 칩 [길동무 친구] 또는 '먼저 말 걸기' 알림으로 열린다. 친구 8명 중 하나를 골라 1:1 로 이야기한다.
 *   대화 내용은 이 폰(설정 저장소)에만 둔다 — 서버(board-writer /friend/chat)는 답만 만들고 남기지 않는다.
 */
public final class FriendActivity extends Activity {
    static final String EX_F = "fr_f", EX_GREET = "fr_greet", EX_NUDGE = "fr_nd";

    /** 친구 대화 화면을 연다. name = 고를 친구(없으면 마지막 친구) · greet = 친구가 먼저 건 말(알림에서 왔을 때). */
    static Intent intent(Context c, String name, String greet) {
        Intent i = new Intent(c, FriendActivity.class);
        if (name != null) i.putExtra(EX_F, name);
        if (greet != null) i.putExtra(EX_GREET, greet);
        return i;
    }
    static void open(Context c, String name) {
        try { c.startActivity(intent(c, name, null)); } catch (Throwable ignored) { }
    }

    private ShellCore.Store store;
    private int[] pal;
    private boolean dark;
    // s561: 지금 친구의 테마 색(FriendCore.THEME · 어두운 화면이면 어둡게 바꾼 값)
    private int cBg, cCard, cAcc, cOnAcc, cDeco, cText, cSub, cLine;
    private LinearLayout root, top;
    private TextView titleV, backV;
    private float dpr;
    private int cur;
    private final Handler main = new Handler(Looper.getMainLooper());
    private LinearLayout friendsRow, msgs;
    private ScrollView scroll;
    private EditText input;
    private TextView sendBtn, info, nudgeBtn;
    private final List<View> friendViews = new ArrayList<View>();
    private volatile boolean busy;
    private static final HashMap<String, Bitmap> FACES = new HashMap<String, Bitmap>();

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        store = CommuteAlarm.store(this);
        pal = ShellCore.palette(ShellCore.theme(store));
        dark = "dark".equals(ShellCore.theme(store));
        dpr = getResources().getDisplayMetrics().density;
        if (!dark && android.os.Build.VERSION.SDK_INT >= 23) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        cur = FriendCore.pick(store.get(FriendCore.K_CUR, ""), System.currentTimeMillis());
        themeOf(cur);
        setContentView(build());
        takeIntent(getIntent());
        select(cur, false);
    }
    @Override protected void onNewIntent(Intent it) {
        super.onNewIntent(it);
        setIntent(it);
        takeIntent(it);
        select(cur, false);
    }
    @Override protected void onResume() {
        super.onResume();
        store.put(FriendCore.K_OPEN, String.valueOf(System.currentTimeMillis()));
    }

    /** 알림에서 왔으면: 그 친구를 고르고 친구가 먼저 건 말을 대화에 넣는다(같은 말이 마지막에 이미 있으면 넣지 않는다). */
    private void takeIntent(Intent it) {
        if (it == null) return;
        int i = FriendCore.index(it.getStringExtra(EX_F));
        if (i >= 0) cur = i;
        String g = it.getStringExtra(EX_GREET);
        it.removeExtra(EX_GREET);
        if (it.getBooleanExtra(EX_NUDGE, false)) { it.removeExtra(EX_NUDGE); store.put(FriendCore.K_LOG, FriendCore.logOpen(store.get(FriendCore.K_LOG, ""))); }          // s585: 알림을 눌러 왔다(어떤 말투가 통하는지)
        if (g != null && g.trim().length() > 0) {
            List<String[]> h = hist(cur);
            if (h.isEmpty() || !g.equals(h.get(h.size() - 1)[1])) { h.add(new String[] { "0", g.trim(), String.valueOf(System.currentTimeMillis()) }); save(cur, h); }
        }
    }

    // ───────────── 화면 ─────────────
    private int dp(float v) { return Math.round(v * dpr); }
    private TextView text(String s, float sp, boolean bold, int color) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(sp); t.setTypeface(ScreenView.face(bold)); t.setTextColor(color);
        t.setIncludeFontPadding(false);
        return t;
    }
    private GradientDrawable round(int fill, float r, int stroke) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill); g.setCornerRadius(r * dpr);
        if (stroke != 0) g.setStroke(Math.max(1, dp(1)), stroke);
        return g;
    }
    private static int mix(int a, int b, float t) {
        int ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
        return 0xFF000000 | (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
    }
    /** 친구 i 의 테마 색을 고른다(어두운 화면이면 바탕 · 말풍선을 어둡게, 강조색은 그대로). */
    private void themeOf(int i) {
        int[] t = FriendCore.theme(i);
        cAcc = t[2]; cOnAcc = t[3];
        if (dark) { cBg = mix(t[0], 0xFF141418, 0.9f); cCard = mix(t[1], 0xFF25252B, 0.9f); cDeco = mix(t[4], 0xFF141418, 0.7f); cText = 0xFFF2F2F5; cSub = 0xFF9A9AA6; cLine = mix(t[2], 0xFF25252B, 0.7f); }
        else { cBg = t[0]; cCard = t[1]; cDeco = t[4]; cText = 0xFF2B2B33; cSub = 0xFF8A8A99; cLine = mix(t[2], 0xFFFFFFFF, 0.72f); }
    }
    private void applyTheme() {
        try { getWindow().setStatusBarColor(cBg); getWindow().setNavigationBarColor(cBg); } catch (Throwable ignored) { }
        if (root != null) root.setBackground(new DecoBg(cBg, cDeco, FriendCore.DECO[cur], cur, dpr));
        if (titleV != null) titleV.setTextColor(cText);
        if (backV != null) backV.setTextColor(cText);
        if (info != null) info.setTextColor(cSub);
        if (input != null) { input.setTextColor(cText); input.setHintTextColor(cSub); input.setBackground(round(cCard, 20, cLine)); }
        if (sendBtn != null) { sendBtn.setTextColor(cOnAcc); sendBtn.setBackground(round(cAcc, 20, 0)); }
        paintNudge();
    }

    /**
     * s561: 친구마다 다른 바탕 무늬(데이지 · 물방울 · 발자국 · 흙 · 대나무 잎 · 별 · 하트 · 구름)를 옅게 흩뿌린다. 자리는 FriendCore.decoSpots(늘 같은 자리).
     */
    static final class DecoBg extends android.graphics.drawable.Drawable {
        private final int bg, deco, idx; private final String kind; private final float dp;
        private final android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.Path path = new android.graphics.Path();
        DecoBg(int bg, int deco, String kind, int idx, float dp) { this.bg = bg; this.deco = deco; this.kind = kind; this.idx = idx; this.dp = dp; }
        @Override public void draw(android.graphics.Canvas c) {
            android.graphics.Rect b = getBounds();
            c.drawColor(bg);
            int cols = 4, rows = Math.max(4, Math.round(b.height() / (b.width() / 4f)));
            float[][] sp = FriendCore.decoSpots(idx, cols * rows);
            float base = 14f * dp;
            for (float[] s : sp) {
                float x = b.left + s[0] * b.width(), y = b.top + s[1] * b.height(), r = base * s[2];
                c.save(); c.translate(x, y); c.rotate(s[3]);
                shape(c, r);
                c.restore();
            }
        }
        private void shape(android.graphics.Canvas c, float r) {
            p.setStyle(android.graphics.Paint.Style.FILL); p.setColor(deco); p.setAlpha(150);
            switch (kind) {
                case "daisy":
                    for (int k = 0; k < 6; k++) { c.save(); c.rotate(k * 60f); c.drawOval(-r * 0.22f, -r, r * 0.22f, -r * 0.2f, p); c.restore(); }
                    p.setColor(0xFFFFE082); p.setAlpha(170); c.drawCircle(0, 0, r * 0.26f, p); break;
                case "bubble":
                    p.setStyle(android.graphics.Paint.Style.STROKE); p.setStrokeWidth(1.6f * dp); c.drawCircle(0, 0, r * 0.7f, p); c.drawCircle(r * 0.9f, -r * 0.6f, r * 0.28f, p);
                    p.setStyle(android.graphics.Paint.Style.FILL); c.drawCircle(-r * 0.25f, -r * 0.3f, r * 0.12f, p); break;
                case "paw":
                    c.drawOval(-r * 0.45f, -r * 0.05f, r * 0.45f, r * 0.65f, p);
                    c.drawCircle(-r * 0.55f, -r * 0.35f, r * 0.2f, p); c.drawCircle(-r * 0.2f, -r * 0.62f, r * 0.2f, p);
                    c.drawCircle(r * 0.2f, -r * 0.62f, r * 0.2f, p); c.drawCircle(r * 0.55f, -r * 0.35f, r * 0.2f, p); break;
                case "pebble":
                    c.drawOval(-r * 0.6f, -r * 0.35f, r * 0.6f, r * 0.35f, p); c.drawOval(r * 0.5f, r * 0.3f, r * 0.95f, r * 0.6f, p); c.drawCircle(-r * 0.7f, r * 0.5f, r * 0.15f, p); break;
                case "leaf":
                    c.drawOval(-r * 0.25f, -r, r * 0.25f, r, p);
                    p.setStyle(android.graphics.Paint.Style.STROKE); p.setStrokeWidth(1.2f * dp); p.setColor(bg); c.drawLine(0, -r * 0.85f, 0, r * 0.85f, p); break;
                case "star":
                    path.reset();
                    for (int k = 0; k < 10; k++) { double a = Math.PI / 2 + k * Math.PI / 5; float rr = k % 2 == 0 ? r * 0.8f : r * 0.34f; float px = (float) (Math.cos(a) * rr), py = (float) (-Math.sin(a) * rr); if (k == 0) path.moveTo(px, py); else path.lineTo(px, py); }
                    path.close(); c.drawPath(path, p); break;
                case "heart":
                    path.reset(); path.moveTo(0, r * 0.7f);
                    path.cubicTo(-r * 1.1f, -r * 0.1f, -r * 0.5f, -r * 0.9f, 0, -r * 0.35f);
                    path.cubicTo(r * 0.5f, -r * 0.9f, r * 1.1f, -r * 0.1f, 0, r * 0.7f);
                    path.close(); c.drawPath(path, p); break;
                default:          // cloud
                    c.drawCircle(-r * 0.45f, 0, r * 0.38f, p); c.drawCircle(0, -r * 0.2f, r * 0.5f, p); c.drawCircle(r * 0.5f, 0, r * 0.36f, p);
                    c.drawRect(-r * 0.45f, 0, r * 0.5f, r * 0.36f, p); break;
            }
        }
        @Override public void setAlpha(int a) { }
        @Override public void setColorFilter(android.graphics.ColorFilter cf) { }
        @Override public int getOpacity() { return android.graphics.PixelFormat.OPAQUE; }
    }

    private View build() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(cBg);
        root.setFitsSystemWindows(true);

        top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(dp(6), dp(8), dp(14), dp(6));
        TextView back = text("‹", 26, false, cText);
        backV = back;
        back.setPadding(dp(10), 0, dp(10), dp(2));
        back.setContentDescription("뒤로");
        back.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { finish(); } });
        TextView title = text("길동무 친구와 대화하기", 16, true, cText);
        titleV = title;
        nudgeBtn = text("", 11, false, cSub);
        nudgeBtn.setPadding(dp(10), dp(6), dp(10), dp(6));
        nudgeBtn.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { toggleNudge(); } });
        top.addView(back);
        top.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        top.addView(nudgeBtn);
        root.addView(top);
        paintNudge();

        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        friendsRow = new LinearLayout(this);
        friendsRow.setPadding(dp(10), dp(2), dp(10), dp(8));
        for (int i = 0; i < FriendCore.NAMES.length; i++) friendsRow.addView(friendItem(i));
        hs.addView(friendsRow);
        root.addView(hs);
        View line = new View(this);
        line.setBackgroundColor(0x14000000);
        root.addView(line, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.7f))));

        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        msgs = new LinearLayout(this);
        msgs.setOrientation(LinearLayout.VERTICAL);
        msgs.setPadding(dp(12), dp(10), dp(12), dp(10));
        scroll.addView(msgs);
        root.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        info = text("", 11, false, cSub);
        info.setPadding(dp(16), dp(4), dp(16), dp(2));
        root.addView(info);
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(12), dp(4), dp(12), dp(10));
        input = new EditText(this);
        input.setTextSize(14); input.setTypeface(ScreenView.face(false));
        input.setTextColor(cText); input.setHintTextColor(cSub);
        input.setBackground(round(cCard, 20, cLine));
        input.setPadding(dp(14), dp(10), dp(14), dp(10));
        input.setMaxLines(4);
        input.setFilters(new InputFilter[] { new InputFilter.LengthFilter(200) });
        input.setImeOptions(EditorInfo.IME_ACTION_SEND);
        input.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView v, int id, android.view.KeyEvent e) { if (id == EditorInfo.IME_ACTION_SEND) { send(); return true; } return false; }
        });
        sendBtn = text("보내기", 13, true, cOnAcc);
        sendBtn.setGravity(Gravity.CENTER);
        sendBtn.setBackground(round(cAcc, 20, 0));
        sendBtn.setPadding(dp(16), 0, dp(16), 0);
        sendBtn.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { send(); } });
        bar.addView(input, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40));
        sl.leftMargin = dp(8);
        bar.addView(sendBtn, sl);
        root.addView(bar);
        return root;
    }
    private View friendItem(final int i) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(5), dp(2), dp(5), dp(2));
        FriendFace iv = new FriendFace(this, i, face(i));                         // s566: 동그라미 안에서 제자리걸음(웃는 얼굴은 시트를 읽기 전까지)
        iv.setPadding(dp(4), dp(4), dp(4), dp(4));
        col.addView(iv, new LinearLayout.LayoutParams(dp(54), dp(54)));
        TextView n = text(FriendCore.NAMES[i], 11, false, cSub);
        n.setPadding(0, dp(4), 0, 0);
        col.addView(n);
        col.setContentDescription(FriendCore.NAMES[i] + " — " + FriendCore.ABOUT[i]);
        col.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { if (i != cur) select(i, true); } });
        friendViews.add(col);
        return col;
    }
    private void paintFriends() {
        for (int i = 0; i < friendViews.size(); i++) {
            LinearLayout col = (LinearLayout) friendViews.get(i);
            boolean on = i == cur;
            int[] ti = FriendCore.theme(i);
            col.getChildAt(0).setBackground(round(dark ? mix(ti[0], 0xFF25252B, 0.85f) : ti[0], 27, on ? ti[2] : 0));          // s561: 친구마다 제 색 동그라미
            if (on) ((GradientDrawable) col.getChildAt(0).getBackground()).setStroke(dp(2), ti[2]);
            TextView n = (TextView) col.getChildAt(1);
            n.setTextColor(on ? cAcc : cSub);
            n.setTypeface(ScreenView.face(on));
        }
    }
    private void paintNudge() {
        boolean on = FriendCore.nudgeOn(store.get(FriendCore.K_NUDGE, "1"));
        nudgeBtn.setText(on ? "먼저 말 걸기 켬" : "먼저 말 걸기 끔");
        nudgeBtn.setTextColor(on ? cAcc : cSub);
        nudgeBtn.setBackground(round(0, 14, on ? cAcc : cLine));
    }
    private void toggleNudge() {
        boolean on = FriendCore.nudgeOn(store.get(FriendCore.K_NUDGE, "1"));
        store.put(FriendCore.K_NUDGE, on ? "0" : "1");
        paintNudge();
        FriendNudge.schedule(this);
        info.setText(on ? "친구가 먼저 말을 걸지 않아요" : "출퇴근 시각 30분 뒤에 친구가 먼저 말을 걸어요(쉬는 날 제외)");          // 하단 토스트는 쓰지 않는다(앱 규칙) — 안내 줄에 적는다
    }

    /** 그림 시트(자세 4×2)의 '기쁨' 칸(세 번째)을 얼굴로 쓴다. */
    private Bitmap face(int i) {
        String id = FriendCore.IDS[i];
        synchronized (FACES) { if (FACES.containsKey(id)) return FACES.get(id); }
        Bitmap out = null;
        InputStream in = null;
        try {
            in = getAssets().open("chars3d/" + Chars.file(id + "_pose") + ".webp");
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = 2;
            Bitmap sheet = BitmapFactory.decodeStream(in, null, o);
            if (sheet != null) {
                int cw = sheet.getWidth() / 4, ch = sheet.getHeight() / 2;
                out = Bitmap.createBitmap(sheet, cw * 2, 0, cw, ch);
                if (out != sheet) sheet.recycle();
            }
        } catch (Throwable ignored) {
        } finally { try { if (in != null) in.close(); } catch (Throwable ignored) { } }
        synchronized (FACES) { FACES.put(id, out); }
        return out;
    }

    // ───────────── 대화 ─────────────
    private List<String[]> hist(int i) { return hist(store, i); }
    static List<String[]> hist(ShellCore.Store store, int i) {
        List<String[]> out = new ArrayList<String[]>();
        try {
            JSONArray a = new JSONArray(store.get(FriendCore.K_HIST + FriendCore.IDS[i], "[]"));
            for (int k = 0; k < a.length(); k++) {
                JSONArray r = a.optJSONArray(k);
                if (r == null || r.length() < 2) continue;
                out.add(new String[] { r.optString(0, "0"), r.optString(1, ""), r.optString(2, "0") });
            }
        } catch (Throwable ignored) { }
        return out;
    }
    private void save(int i, List<String[]> h) {
        while (h.size() > FriendCore.HIST_MAX) h.remove(0);
        JSONArray a = new JSONArray();
        for (String[] r : h) { JSONArray x = new JSONArray(); x.put(r[0]); x.put(r[1]); x.put(r.length > 2 ? r[2] : "0"); a.put(x); }
        store.put(FriendCore.K_HIST + FriendCore.IDS[i], a.toString());
    }
    private void select(int i, boolean user) {
        cur = i;
        store.put(FriendCore.K_CUR, FriendCore.NAMES[i]);
        themeOf(i); applyTheme();
        paintFriends();
        input.setHint(FriendCore.NAMES[i] + "에게 말 걸기");
        List<String[]> h = hist(i);
        if (h.isEmpty()) {
            h.add(new String[] { "0", FriendCore.hi(i), String.valueOf(System.currentTimeMillis()) });
            save(i, h);
            helloLater(i);
        }
        render();
        info.setText(FriendCore.ABOUT[i]);                                        // s564: 남은 대화 횟수는 보이지 않는다(제한 없음)
    }
    /** 저장해 둔 시 · 군 이름(새 위치를 찾지 않는다 — 앱을 쓰는 동안 알아 둔 것만). */
    static String city(ShellCore.Store st) { return FriendCore.cityNow(st.get(FriendCore.K_CITY, ""), ShellCore.lastLocAt(st), System.currentTimeMillis()); }
    /** 처음 만난 친구: 시간에 맞는 한마디(서버 /friend/hello)를 받아 한 줄 더 건넨다. */
    private void helloLater(final int i) {
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    NetPost.Res r = NetPost.post(ShellCore.BOARD_BASE + "/friend/hello", FriendCore.helloBody(FriendCore.NAMES[i], FriendCore.slotOf(System.currentTimeMillis()), city(store), "", false, "", null), 25000);
                    if (r.status != 200 || r.body == null) return;
                    JSONObject o = new JSONObject(r.body);
                    final String t = o.optString("t", "").trim();
                    if (!o.optBoolean("ok", false) || t.length() == 0) return;
                    main.post(new Runnable() { @Override public void run() {
                        if (isFinishing()) return;
                        List<String[]> h = hist(i);
                        h.add(new String[] { "0", t, String.valueOf(System.currentTimeMillis()) });
                        save(i, h);
                        if (cur == i) render();
                    } });
                } catch (Throwable ignored) { }
            }
        }, "fr-hello").start();
    }
    private void render() {
        msgs.removeAllViews();
        for (String[] r : hist(cur)) msgs.addView(bubble("1".equals(r[0]), r[1]));
        if (busy) msgs.addView(bubble(false, "…"));
        scroll.post(new Runnable() { @Override public void run() { scroll.fullScroll(View.FOCUS_DOWN); } });
    }
    private View bubble(boolean mine, String s) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(mine ? Gravity.END : Gravity.START);
        row.setPadding(0, dp(4), 0, dp(4));
        int maxW = Math.round(getResources().getDisplayMetrics().widthPixels * 0.72f);
        if (!mine) {
            FriendFace iv = new FriendFace(this, cur, face(cur));                     // s566: 프로필도 원 안에서 움직인다
            iv.setBackground(round(cCard, 17, cLine));
            iv.setPadding(dp(2), dp(2), dp(2), dp(2));
            LinearLayout.LayoutParams il = new LinearLayout.LayoutParams(dp(34), dp(34));
            il.rightMargin = dp(6);
            row.addView(iv, il);
        }
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        if (!mine) {
            TextView n = text(FriendCore.NAMES[cur], 11, true, cSub);
            n.setPadding(dp(2), 0, 0, dp(3));
            col.addView(n);
        }
        TextView t = text(s, 14, false, mine ? cOnAcc : cText);
        t.setLineSpacing(dp(2), 1f);
        t.setMaxWidth(maxW);
        t.setPadding(dp(12), dp(9), dp(12), dp(9));
        t.setBackground(round(mine ? cAcc : cCard, 16, mine ? 0 : cLine));
        t.setTextIsSelectable(true);
        col.addView(t);
        row.addView(col);
        return row;
    }
    private void send() {
        if (busy) return;
        final String s = String.valueOf(input.getText()).trim();
        if (s.length() == 0) return;
        final int i = cur;
        final List<String[]> before = hist(i);
        List<String[]> h = new ArrayList<String[]>(before);
        h.add(new String[] { "1", s, String.valueOf(System.currentTimeMillis()) });
        save(i, h);
        FriendNudge.schedule(this);                                                     // 고민을 털어놓았으면 내일 저녁에 한 번 물어볼 수 있게(쉬는 날이어도)
        input.setText("");
        busy = true;
        sendBtn.setAlpha(0.5f);
        render();
        final String dev = devKey();
        new Thread(new Runnable() {
            @Override public void run() {
                String reply = null, left = null;
                int code = 0;
                try {
                    NetPost.Res r = NetPost.post(ShellCore.BOARD_BASE + "/friend/chat", FriendCore.chatBody(dev, FriendCore.NAMES[i], before, s, city(store)), 25000);
                    code = r.status;
                    if (r.body != null && r.body.length() > 0) {
                        JSONObject o = new JSONObject(r.body);
                        if (o.optBoolean("ok", false)) reply = o.optString("t", "").trim();
                        if (o.has("left")) left = String.valueOf(o.optInt("left", 0));
                    }
                } catch (Throwable ignored) { }
                if (reply == null || reply.length() == 0) reply = code == 429 ? "오늘은 이야기를 많이 해서 조금 쉬어야 해요. 내일 또 이야기해요!" : "연결이 잠깐 불안정했어요. 조금 뒤에 다시 말해 줄래요?";
                final String rp = reply, lf = left;
                main.post(new Runnable() { @Override public void run() {
                    busy = false;
                    sendBtn.setAlpha(1f);
                    store.put(FriendCore.K_LEFT, "");                                     // s564: 예전에 담아 둔 남은 횟수는 지운다
                    List<String[]> h2 = hist(i);
                    h2.add(new String[] { "0", rp, String.valueOf(System.currentTimeMillis()) });
                    save(i, h2);
                    if (isFinishing()) return;
                    if (cur == i) { render(); info.setText(FriendCore.ABOUT[i]); }
                } });
            }
        }, "fr-chat").start();
    }
    /** 기기 키 — 오늘의 투표와 같은 값(poll_dev)을 쓴다. 서버는 해시만 센다. */
    private String devKey() {
        String k = store.get("poll_dev", "");
        if (k.length() < 16) {
            byte[] b = new byte[16]; new java.security.SecureRandom().nextBytes(b);
            StringBuilder sb = new StringBuilder(); for (byte x : b) sb.append(String.format("%02x", x & 0xff));
            k = sb.toString(); store.put("poll_dev", k);
        }
        return k;
    }
}
