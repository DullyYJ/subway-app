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
import android.widget.ImageView;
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
    static final String EX_F = "fr_f", EX_GREET = "fr_greet";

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
        dpr = getResources().getDisplayMetrics().density;
        try { getWindow().setStatusBarColor(pal[ScreenView.R_BG]); getWindow().setNavigationBarColor(pal[ScreenView.R_BG]); } catch (Throwable ignored) { }
        if (!"dark".equals(ShellCore.theme(store)) && android.os.Build.VERSION.SDK_INT >= 23) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        setContentView(build());
        cur = FriendCore.pick(store.get(FriendCore.K_CUR, ""), System.currentTimeMillis());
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
    private View build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(pal[ScreenView.R_BG]);
        root.setFitsSystemWindows(true);

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(dp(6), dp(8), dp(14), dp(6));
        TextView back = text("‹", 26, false, pal[ScreenView.R_TEXT]);
        back.setPadding(dp(10), 0, dp(10), dp(2));
        back.setContentDescription("뒤로");
        back.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { finish(); } });
        TextView title = text("길동무 친구와 대화하기", 16, true, pal[ScreenView.R_TEXT]);
        nudgeBtn = text("", 11, false, pal[ScreenView.R_SUB]);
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
        line.setBackgroundColor(pal[ScreenView.R_BORDER]);
        root.addView(line, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.7f))));

        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        msgs = new LinearLayout(this);
        msgs.setOrientation(LinearLayout.VERTICAL);
        msgs.setPadding(dp(12), dp(10), dp(12), dp(10));
        scroll.addView(msgs);
        root.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        info = text("", 11, false, pal[ScreenView.R_SUB]);
        info.setPadding(dp(16), dp(4), dp(16), dp(2));
        root.addView(info);
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(12), dp(4), dp(12), dp(10));
        input = new EditText(this);
        input.setTextSize(14); input.setTypeface(ScreenView.face(false));
        input.setTextColor(pal[ScreenView.R_TEXT]); input.setHintTextColor(pal[ScreenView.R_SUB]);
        input.setBackground(round(pal[ScreenView.R_CARD], 20, pal[ScreenView.R_BORDER2]));
        input.setPadding(dp(14), dp(10), dp(14), dp(10));
        input.setMaxLines(4);
        input.setFilters(new InputFilter[] { new InputFilter.LengthFilter(200) });
        input.setImeOptions(EditorInfo.IME_ACTION_SEND);
        input.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView v, int id, android.view.KeyEvent e) { if (id == EditorInfo.IME_ACTION_SEND) { send(); return true; } return false; }
        });
        sendBtn = text("보내기", 13, true, pal[ScreenView.R_ONGOLD]);
        sendBtn.setGravity(Gravity.CENTER);
        sendBtn.setBackground(round(pal[ScreenView.R_GOLD], 20, 0));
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
        ImageView iv = new ImageView(this);
        iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
        iv.setPadding(dp(4), dp(4), dp(4), dp(4));
        Bitmap f = face(i);
        if (f != null) iv.setImageBitmap(f);
        col.addView(iv, new LinearLayout.LayoutParams(dp(54), dp(54)));
        TextView n = text(FriendCore.NAMES[i], 11, false, pal[ScreenView.R_SUB]);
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
            col.getChildAt(0).setBackground(round(pal[ScreenView.R_CARD2], 27, on ? pal[ScreenView.R_GOLD] : 0));
            if (on) ((GradientDrawable) col.getChildAt(0).getBackground()).setStroke(dp(2), pal[ScreenView.R_GOLD]);
            TextView n = (TextView) col.getChildAt(1);
            n.setTextColor(on ? pal[ScreenView.R_GOLD] : pal[ScreenView.R_SUB]);
            n.setTypeface(ScreenView.face(on));
        }
    }
    private void paintNudge() {
        boolean on = FriendCore.nudgeOn(store.get(FriendCore.K_NUDGE, "1"));
        nudgeBtn.setText(on ? "먼저 말 걸기 켬" : "먼저 말 걸기 끔");
        nudgeBtn.setTextColor(on ? pal[ScreenView.R_GOLD] : pal[ScreenView.R_SUB]);
        nudgeBtn.setBackground(round(0, 14, on ? pal[ScreenView.R_GOLD] : pal[ScreenView.R_BORDER2]));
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
    private List<String[]> hist(int i) {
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
        paintFriends();
        input.setHint(FriendCore.NAMES[i] + "에게 말 걸기");
        List<String[]> h = hist(i);
        if (h.isEmpty()) {
            h.add(new String[] { "0", FriendCore.hi(i), String.valueOf(System.currentTimeMillis()) });
            save(i, h);
            helloLater(i);
        }
        render();
        String left = store.get(FriendCore.K_LEFT, "");
        info.setText(left.length() > 0 ? FriendCore.ABOUT[i] + " · 오늘 남은 대화 " + left + "번" : FriendCore.ABOUT[i]);
    }
    /** 처음 만난 친구: 오늘의 인사(날씨 · 가벼운 소식 · 안부)를 받아 한 줄 더 건넨다. */
    private void helloLater(final int i) {
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    NetPost.Res r = NetPost.get(ShellCore.BOARD_BASE + FriendCore.helloPath(FriendCore.NAMES[i], FriendCore.slotOf(System.currentTimeMillis())), 12000);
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
            ImageView iv = new ImageView(this);
            Bitmap f = face(cur);
            if (f != null) iv.setImageBitmap(f);
            iv.setBackground(round(pal[ScreenView.R_CARD2], 17, 0));
            iv.setPadding(dp(2), dp(2), dp(2), dp(2));
            LinearLayout.LayoutParams il = new LinearLayout.LayoutParams(dp(34), dp(34));
            il.rightMargin = dp(6);
            row.addView(iv, il);
        }
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        if (!mine) {
            TextView n = text(FriendCore.NAMES[cur], 11, true, pal[ScreenView.R_SUB]);
            n.setPadding(dp(2), 0, 0, dp(3));
            col.addView(n);
        }
        TextView t = text(s, 14, false, mine ? pal[ScreenView.R_ONGOLD] : pal[ScreenView.R_TEXT]);
        t.setLineSpacing(dp(2), 1f);
        t.setMaxWidth(maxW);
        t.setPadding(dp(12), dp(9), dp(12), dp(9));
        t.setBackground(round(mine ? pal[ScreenView.R_GOLD] : pal[ScreenView.R_CARD], 16, mine ? 0 : pal[ScreenView.R_BORDER]));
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
                    NetPost.Res r = NetPost.post(ShellCore.BOARD_BASE + "/friend/chat", FriendCore.chatBody(dev, FriendCore.NAMES[i], before, s), 25000);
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
                    if (lf != null) store.put(FriendCore.K_LEFT, lf);
                    List<String[]> h2 = hist(i);
                    h2.add(new String[] { "0", rp, String.valueOf(System.currentTimeMillis()) });
                    save(i, h2);
                    if (isFinishing()) return;
                    if (cur == i) { render(); info.setText(FriendCore.ABOUT[i] + (lf != null ? " · 오늘 남은 대화 " + lf + "번" : "")); }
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
