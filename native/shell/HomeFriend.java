package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.Build;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.MotionEvent;
import android.view.View;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * 홈 화면으로 나와 돌아다니는 길동무 친구 (s565 · YJ 2026-12-24).
 *   "홈 화면에서도 길동무 대화 상대로 선택되어 있는 친구만 애니메이션에서 나와서 홈 화면을 돌아다니고 말풍선으로 말을 걸고 놀다가 다시 애니메이션으로 들어가.
 *    잡고 놓으면 화면 안에서도 같은 반응. 밖으로 나온 친구는 박스 안 애니메이션에서 보이면 안 돼. 꾹 눌러 다 같이 모일 때는 다시 박스 안으로 들어가서 모션을 하고
 *    다시 밖으로 혼자 쏙 나와."
 *
 *   · 상자(홈 장면 카드)가 화면에 보이면 고른 친구가 상자 속 자기 자리에서 포물선으로 튀어나온다(SceneCore.popOut — 나가 있는 동안 상자에는 안 나온다).
 *   · 홈 화면 이곳저곳을 걸어 다니다 쉬면서 말풍선(엔진이 친구마다 준 대사 traits.say · 첫인사 FriendCore.hi)을 띄운다. 누르면 친구 대화 화면.
 *   · 꾹(.38초) 누르면 들어 올려 손가락을 따라오고, 놓으면 엔진이 정한 친구별 착지 연출(traits.land → HomeFriendCore.react)을 하고 진동도 같은 이름으로 울린다.
 *   · 한참 놀면 상자로 걸어가 뛰어든다(SceneCore.popIn — 상자 안에 폴짝 나타난다). 잠시 뒤 다시 나온다.
 *   · 상자를 3초 꾹 눌러 모두 모이는 인사(SceneCore.startHello)가 시작되면 상자로 쏙 들어가 함께 인사하고, 끝나면 혼자 다시 튀어나온다.
 *   · 홈이 아니거나 앱이 뒤로 가면 상자로 돌려보내고(popIn) 그리기를 멈춘다(ShellActivity.homeFriendSync).
 */
final class HomeFriend extends View {
    interface Hooks {
        /** 상자(홈 장면 카드) 자리 — 이 뷰 기준 px {왼, 위, 오른, 아래}. 지금 안 보이면 null. */
        float[] box();
        SceneCore core();
        void openChat(String name);
        /** 땅이 흔들린다(뽀푸 착지) — 홈 화면을 px 만큼 옆으로. */
        void shake(float px);
        /** s566 (YJ "화면으로 나온 친구들의 움직임 프레임이 너무 끊겨 120프레임으로 해줘"): 나와 있는 동안 화면 주사율을 끝까지(120Hz) 올린다. */
        void hiRate(boolean on);
        /** s568: 상자 장면의 시트 · 진동 창구(SceneDriver). 없으면 예전 방식(이 뷰가 직접 그린다). */
        SceneCore.Host host();
    }

    static final int S_IN = 0, S_POP = 1, S_ROAM = 2, S_HOME = 3, S_JUMPIN = 4, S_HELD = 5, S_FALL = 6, S_DIVE = 7, S_HELLO = 8;
    static final double SPEED_DP = 70;

    private final float dp;
    private final Hooks hooks;
    private final Random rnd = new Random();
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final Paint shadow = new Paint(Paint.ANTI_ALIAS_FLAG), bubBg = new Paint(Paint.ANTI_ALIAS_FLAG), bubLine = new Paint(Paint.ANTI_ALIAS_FLAG), bubTx = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Rect src = new Rect();
    private final RectF dst = new RectF(), hit = new RectF(), rr = new RectF();
    private Bitmap walk, sit;
    private String id = "", sheetId = "";
    private int fi = -1;
    private boolean running;
    private float areaTop, areaBottom;

    int st = S_IN;
    private double now, stT0, nextOut, homeAt, restUntil, bubUntil, nextBub, frT;
    private float x, y, size, sBox;                      // 발 가운데(px) · 지금 칸 크기(px) · 상자 안 크기
    private float ax0, ay0, as0, ax1, ay1, as1, peak;   // 포물선(튀어나오기 · 뛰어들기 · 쏙 들어가기)
    private float tx, ty; private int dir = 1; private boolean walking;
    private String bub = "", landK = ""; private double h0;
    private float downX, downY, fingerX, fingerY, heldX, heldY; private double downT; private boolean downOn, moved;
    private Vibrator vib;
    private final Runnable lp = new Runnable() { @Override public void run() { if (downOn && !moved && st == S_ROAM) grab(); } };

    HomeFriend(Context c, Hooks h) {
        super(c);
        hooks = h;
        dp = c.getResources().getDisplayMetrics().density;
        shadow.setColor(0x26000000);
        bubBg.setColor(0xFFFFFFFF); bubLine.setColor(0x33000000); bubLine.setStyle(Paint.Style.STROKE); bubLine.setStrokeWidth(1f * dp);
        bubTx.setColor(0xFF222831); bubTx.setTextSize(13f * dp);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        size = 72f * dp;
    }
    String friendName() { return fi >= 0 ? FriendCore.NAMES[fi] : ""; }
    String friendId() { return id; }
    void setArea(float top, float bottom) { areaTop = top; areaBottom = bottom; if (staged && stage != null && stage.isRunning()) layStage(hooks.core()); }

    // ───────── s568 (YJ "캐릭터들이 꾸며져 있으면 똑같이 반영하고 잡았다가 두는 모션도 박스 내부랑 똑같이"): 홈 화면 무대 ─────────
    //   상자와 같은 SceneCore 를 배경 없이(bare) 홈 화면 전체 크기로 하나 더 띄워, 나온 친구를 그 안에서 움직인다.
    //   그래서 옷(WEAR_HOOK) · 시트 · 걷기와 동작(엔진 traits.acts) · 꾹 눌러 잡기 · 놓기 연출(둘숑 풍선 · 하트 변신 · 뽀푸 지진 · 러블 세 바퀴 …) · 진동이 상자 안과 같다.
    //   상자와 오갈 때의 포물선만 앱이 자리를 정해 준다(bareFly). 무대를 못 띄우면 예전처럼 이 뷰가 직접 그린다.
    private SceneCore stage;
    private final AndroidCv scv = new AndroidCv(new Canvas());
    private boolean staged;
    private boolean ensureStage(SceneCore core) {
        SceneCore.Host h = hooks.host();
        if (h == null || core == null || core.last() == null || getWidth() < 8 || getHeight() < 8) return false;
        if (stage == null) { final Random r = new Random(); stage = new SceneCore(h, scv, new SceneUtil.Rng() { @Override public double next() { return r.nextDouble(); } }); }
        layStage(core);
        return stage.isRunning() && stage.bare;
    }
    private void layStage(SceneCore core) {
        if (stage == null || core == null || core.last() == null) return;
        try { stage.startBare(core.last(), getWidth() / dp, getHeight() / dp, dp, core.scale(), areaTop / dp, areaBottom / dp); } catch (RuntimeException ignored) { }
    }
    private void popOutStaged(float[] box) {
        SceneCore core = hooks.core();
        double[] r = core.popOut(id);
        float bw = box[2] - box[0], bh = box[3] - box[1];
        if (r != null) { ax0 = box[0] + (float) r[0] * dp; ay0 = box[1] + (float) r[1] * dp; dir = r[3] < 0 ? -1 : 1; }
        else { ax0 = box[0] + bw * .5f; ay0 = box[1] + bh * .85f; dir = rnd.nextBoolean() ? 1 : -1; }
        ax1 = clampX(ax0 + dir * (40f + rnd.nextFloat() * 60f) * dp);
        ay1 = clampY(Math.max(box[3] + 40f * dp, areaTop + size));
        peak = 130f * dp;
        if (!stage.bareAdd(id, ax0 / dp, ay0 / dp, dir, true)) { core.popIn(id, (ax0 - box[0]) / dp); return; }
        staged = true; st = S_POP; stT0 = now; haptic("release");
    }
    /** 무대의 친구를 상자로(또는 바로) 돌려보낸다. */
    private void stagedBackIn() {
        if (stage != null) stage.bareRemove(id);
        staged = false; backIn(false);
    }
    // ───────── s579 (YJ "홈에서 캐릭터가 나오면 실시간소통처럼 화면에 돌아다니게 해줘. 홈의 애니메이션을 쓰지 말고 밖으로 나온 친구는 개별 액션") ─────────
    //   나온 친구는 무대 AI(상자 장면의 걷기 · 동작)를 쓰지 않는다. 실시간소통 친구(FriendWalker)와 같은 방법으로 홈 화면 전체에서
    //   다음 갈 곳(FriendWalker.point)으로 걸어가 잠깐 앉아 쉬고(자세 시트 첫 칸) 또 다른 곳으로 간다. 잡기 · 놓기 반응이 끝나면 그 자리에서 다시 걷는다.
    private boolean pinned;
    private int wseg = -1;
    private float wfx, wfy, wtx, wty;
    private double wStart, wEnd, wRestEnd, walkZ = Double.NaN;
    private void nextLeg(float x0, float y0) {
        if (wseg < 0) wseg = (int) ((System.currentTimeMillis() / 20000L) % 1000L);
        wseg++;
        float[] p = FriendWalker.point(wseg);
        float m = size * .6f, top = areaTop + size, bot = Math.max(top + 1f, areaBottom);
        wfx = x0; wfy = y0;
        wtx = clampX(m + p[0] * Math.max(1f, getWidth() - 2 * m)); wty = clampY(top + p[1] * (bot - top));
        double d = Math.hypot(wtx - wfx, wty - wfy) / (FriendWalker.SPEED_DP * dp);
        wStart = now; wEnd = now + Math.max(1.5, d); wRestEnd = wEnd + FriendWalker.restMs(wseg) / 1000.0;
    }
    private void roamWalk(double[] inf) {
        if (inf == null) return;
        if (stage.isHeld() || stage.isPending()) { pinned = false; return; }
        if (!pinned) {
            if (!stage.bareCalm(id)) return;                                                     // 놓기 반응 · 폴짝이 끝날 때까지는 무대가 맡는다
            if (Double.isNaN(walkZ)) walkZ = stage.bareDepth(id);
            pinned = true; nextLeg((float) inf[0] * dp, (float) inf[1] * dp);
        }
        if (now >= wRestEnd) nextLeg(wtx, wty);
        boolean rest = now >= wEnd;
        double f = rest ? 1 : (now - wStart) / Math.max(.001, wEnd - wStart);
        float px = (float) (wfx + (wtx - wfx) * f), py = (float) (wfy + (wty - wfy) * f);
        if (Math.abs(wtx - wfx) > 2f) dir = wtx < wfx ? -1 : 1;
        stage.bareWalk(id, px / dp, py / dp, dir, rest, walkZ);
    }
    private void stagedStep(double dt, float[] box, SceneCore core, boolean idle, boolean hello) {
        if (stage == null || stage.error != null) { staged = false; if (stage != null) { stage.stop(); stage = null; } backIn(false); return; }       // 무대가 고장 나면 상자로 돌려보낸다
        stage.update(dt);
        double[] inf = stage.bareInfo(id);
        if (inf == null && st != S_HELLO) { stagedBackIn(); return; }
        boolean busy = inf != null && inf[4] > 0;
        if (hello && (st == S_ROAM || st == S_POP) && !stage.isHeld()) {                       // 모두 모이는 인사 → 상자로 쏙
            ax0 = (float) inf[0] * dp; ay0 = (float) inf[1] * dp;
            if (box != null) { ax1 = (box[0] + box[2]) * .5f; ay1 = box[1] + (box[3] - box[1]) * .8f; } else { ax1 = ax0; ay1 = ay0; }
            peak = 50f * dp; st = S_DIVE; stT0 = now; downOn = false; removeCallbacks(lp);
        }
        switch (st) {
            case S_POP: {
                double u = (now - stT0) / HomeFriendCore.POP_S;
                double[] p = HomeFriendCore.arc(u, ax0, ay0, 1, ax1, ay1, 1, peak);
                stage.bareFly(id, p[0] / dp, p[1] / dp);
                if (u >= 1) { stage.bareLand(id); st = S_ROAM; pinned = false; walkZ = Double.NaN; homeAt = now + 40 + rnd.nextDouble() * 30; nextBub = now + 6; stage.bareSay(id, FriendCore.hi(fi), 3.2); }
                break;
            }
            case S_ROAM:
                if (!idle) { stagedBackIn(); break; }
                roamWalk(inf);                                                                     // s579: 실시간소통 친구처럼 홈 화면 전체를 걷고 쉰다(무대 AI 대신)
                if (now >= homeAt && !busy && !stage.isHeld() && !stage.isPending() && (!pinned || now >= wEnd)) {
                    if (box == null) { homeAt = now + 5; break; }
                    float bw = box[2] - box[0], bh = box[3] - box[1];
                    ax0 = (float) inf[0] * dp; ay0 = (float) inf[1] * dp;
                    ax1 = Math.max(box[0] + bw * .12f, Math.min(box[2] - bw * .12f, ax0)); ay1 = box[1] + bh * .86f; peak = 90f * dp;
                    st = S_JUMPIN; stT0 = now; haptic("flap"); break;
                }
                if (now >= nextBub && !busy && !stage.isHeld()) { List<String> ls = lines(); stage.bareSay(id, ls.get(rnd.nextInt(ls.size())), 3.4); nextBub = now + 9 + rnd.nextDouble() * 7; }
                break;
            case S_JUMPIN: case S_DIVE: {
                double u = (now - stT0) / (st == S_DIVE ? HomeFriendCore.DIVE_S : HomeFriendCore.IN_S);
                double[] p = HomeFriendCore.arc(u, ax0, ay0, 1, ax1, ay1, 1, peak);
                stage.bareFly(id, p[0] / dp, p[1] / dp);
                if (u >= 1) {
                    x = ax1;
                    if (st == S_DIVE) { stage.bareRemove(id); staged = false; st = S_HELLO; }       // 인사(startHello)가 상자 안에 다시 세운다
                    else stagedBackIn();                                                          // 상자 안에 폴짝(popIn)
                }
                break;
            }
            default: break;
        }
    }

    /** 고른 친구. 바뀌면 나가 있던 친구는 상자로 돌려보내고 새 친구가 나중에 나온다. */
    void setFriend(final int i) {
        if (i < 0 || i >= FriendCore.IDS.length || i == fi) return;
        if (staged) { if (stage != null) stage.bareRemove(id); staged = false; backIn(false); } else if (isOut()) backIn(false);
        fi = i; id = FriendCore.IDS[i];
        final String want = id; sheetId = want;
        new Thread(new Runnable() {
            @Override public void run() {
                final Bitmap w = load(want), s = load(want + "_pose");
                post(new Runnable() { @Override public void run() { if (want.equals(sheetId)) { walk = w; sit = s; invalidate(); } } });
            }
        }, "home-friend").start();
        nextOut = clock() + 3;
    }
    private Bitmap load(String key) {
        InputStream in = null;
        try {
            in = getContext().getAssets().open("chars3d/" + Chars.file(key) + ".webp");
            BitmapFactory.Options o = new BitmapFactory.Options(); o.inSampleSize = 2;
            return BitmapFactory.decodeStream(in, null, o);
        } catch (Throwable t) { return null; }
        finally { try { if (in != null) in.close(); } catch (Throwable ignored) { } }
    }

    void setRunning(boolean on) {
        if (running == on) return;
        running = on;
        if (!on) { if (staged) { if (stage != null) { stage.cancel(); stage.bareRemove(id); } staged = false; backIn(false); } else if (isOut()) backIn(false); downOn = false; removeCallbacks(lp); hooks.shake(0f); if (hiOn) { hiOn = false; hooks.hiRate(false); } setVisibility(GONE); return; }
        setVisibility(VISIBLE);
        if (st == S_IN) nextOut = Math.max(nextOut, clock() + 2.5);
        postInvalidateOnAnimation();
    }
    boolean isOut() { return st != S_IN && st != S_HELLO; }
    private static double clock() { return SystemClock.uptimeMillis() / 1000.0; }

    // ───────── 상자에서 나오기 · 들어가기 ─────────
    private void popOut(float[] box) {
        SceneCore core = hooks.core(); if (core == null) return;
        double[] r = core.popOut(id);
        float bw = box[2] - box[0], bh = box[3] - box[1];
        sBox = Math.max(28f * dp, bh * .4f);
        if (r != null) { ax0 = box[0] + (float) r[0] * dp; ay0 = box[1] + (float) r[1] * dp; as0 = Math.max(20f * dp, (float) r[2] * dp); dir = r[3] < 0 ? -1 : 1; }
        else { ax0 = box[0] + bw * .5f; ay0 = box[1] + bh * .85f; as0 = sBox; dir = rnd.nextBoolean() ? 1 : -1; }
        ax1 = clampX(ax0 + dir * (40f + rnd.nextFloat() * 60f) * dp);
        ay1 = clampY(Math.max(box[3] + 40f * dp, areaTop + size));
        as1 = size; peak = 130f * dp;
        st = S_POP; stT0 = now; haptic("release");
    }
    /** 상자로 돌려보낸다. animate 가 아니면 바로(홈을 떠날 때 · 친구를 바꿀 때). */
    private void backIn(boolean animate) {
        SceneCore core = hooks.core(); float[] box = hooks.box();
        if (core != null) core.popIn(id, box != null ? Math.max(0, (x - box[0]) / dp) : 120);
        st = S_IN; bub = ""; nextOut = clock() + 18 + rnd.nextDouble() * 17; hooks.shake(0f);
    }
    private void startHome(float[] box) {
        float bw = box[2] - box[0];
        tx = clampX(Math.max(box[0] + bw * .2f, Math.min(box[2] - bw * .2f, x)));
        ty = clampY(box[3] + 24f * dp);
        st = S_HOME; walking = true; bub = "";
    }
    private void jumpIn(float[] box) {
        float bw = box[2] - box[0], bh = box[3] - box[1];
        sBox = Math.max(28f * dp, bh * .4f);
        ax0 = x; ay0 = y; as0 = size;
        ax1 = Math.max(box[0] + bw * .12f, Math.min(box[2] - bw * .12f, x)); ay1 = box[1] + bh * .86f; as1 = sBox; peak = 90f * dp;
        st = S_JUMPIN; stT0 = now; haptic("flap");
    }
    private void dive(float[] box) {
        ax0 = x; ay0 = y; as0 = size;
        if (box != null) { ax1 = (box[0] + box[2]) * .5f; ay1 = box[1] + (box[3] - box[1]) * .8f; as1 = Math.max(24f * dp, (box[3] - box[1]) * .35f); }
        else { ax1 = x; ay1 = y; as1 = 1f; }
        peak = 50f * dp; st = S_DIVE; stT0 = now; bub = ""; downOn = false; removeCallbacks(lp);
    }

    // ───────── 잡기 · 놓기 ─────────
    private void grab() {
        st = S_HELD; heldX = x; heldY = y; bub = ""; walking = false;
        haptic("grab");
        if (getParent() != null) getParent().requestDisallowInterceptTouchEvent(true);
    }
    private void release() {
        SceneCore core = hooks.core();
        SceneModel.Res r = core != null ? core.last() : null;
        SceneModel.Traits T = r != null && r.traits != null ? r.traits.get(id) : null;
        landK = T != null && T.land != null ? T.land : "";
        h0 = HomeFriendCore.HELD_LIFT_DP;
        x = heldX; y = clampY(fingerY);
        st = S_FALL; stT0 = now;
        haptic("release");
        landBuzzed = false;
    }
    private boolean landBuzzed, hiOn; private double hiAt;
    /** 걷기 시트 한 바퀴(16칸)를 도는 빠르기 — 상자 안(SceneCore)과 같은 친구별 fps. */
    private int fps() { SceneModel.Spec D = SceneModel.D3.get(id); return D != null && D.fps > 0 ? D.fps : 14; }

    // ───────── 돌아다니기 ─────────
    private void pickTarget() {
        float left = size * .6f, right = getWidth() - size * .6f;
        tx = left + rnd.nextFloat() * Math.max(1f, right - left);
        ty = areaTop + size + rnd.nextFloat() * Math.max(1f, areaBottom - areaTop - size);
        walking = true;
    }
    private float clampX(float v) { return Math.max(size * .6f, Math.min(getWidth() - size * .6f, v)); }
    private float clampY(float v) { return Math.max(areaTop + size, Math.min(areaBottom, v)); }
    private List<String> lines() {
        List<String> out = new ArrayList<>();
        SceneCore core = hooks.core(); SceneModel.Res r = core != null ? core.last() : null;
        SceneModel.Traits T = r != null && r.traits != null ? r.traits.get(id) : null;
        if (T != null && T.say != null) for (String v : T.say.values()) if (v != null && v.trim().length() > 0 && v.length() <= 40) out.add(v.trim());
        if (out.isEmpty()) { out.add("같이 놀아요!"); out.add("저 여기 있어요"); out.add("꾹 눌러서 들어 봐요"); out.add("오늘도 힘내요"); }
        return out;
    }
    private void say(String t, double sec) { bub = t == null ? "" : t; bubUntil = now + sec; }

    private void step(double dt) {
        float[] box = hooks.box(); SceneCore core = hooks.core();
        boolean idle = core != null && "idle".equals(core.mode());
        boolean hello = core != null && core.helloActive();
        if (staged && st != S_IN && st != S_HELLO) { stagedStep(dt, box, core, idle, hello); return; }
        if (hello && isOut() && st != S_DIVE && st != S_HELD) dive(box);
        if (!bub.isEmpty() && now > bubUntil) bub = "";
        switch (st) {
            case S_IN:
                if (core != null && core.outId() != null && !hello && idle) core.popIn(core.outId(), box != null ? (box[2] - box[0]) * .5f / dp : 120);   // s579: 상자 안에 있는데 '나가 있음'이 남아 있으면(인사 자리가 모자랐던 때 등) 상자로 되돌린다 — 고른 친구가 아무 데도 안 보이던 버그
                if (walk != null && box != null && idle && !hello && now >= nextOut && core.outId() == null) { if (ensureStage(core)) popOutStaged(box); else popOut(box); }
                break;
            case S_POP: {
                double u = (now - stT0) / HomeFriendCore.POP_S;
                double[] p = HomeFriendCore.arc(u, ax0, ay0, as0, ax1, ay1, as1, peak); x = (float) p[0]; y = (float) p[1]; size = (float) p[2];
                if (u >= 1) { size = as1; st = S_ROAM; homeAt = now + 28 + rnd.nextDouble() * 22; restUntil = now + 1.2; nextBub = now + 6; say(FriendCore.hi(fi), 3.2); haptic("land"); }
                break;
            }
            case S_ROAM: case S_HOME: {
                if (st == S_ROAM && (!idle || (now >= homeAt && box != null))) { if (box != null) startHome(box); else if (!idle) { backIn(false); break; } }
                if (st == S_ROAM && now >= homeAt && box == null) homeAt = now + 5;
                if (walking) {
                    float dx = tx - x, dy = ty - y, d = (float) Math.hypot(dx, dy), v = (float) (SPEED_DP * dp * dt);
                    if (Math.abs(dx) > 2f) dir = dx > 0 ? 1 : -1;
                    if (d <= v) {
                        x = tx; y = ty; walking = false;
                        if (st == S_HOME) { if (box != null) jumpIn(box); else { st = S_ROAM; homeAt = now + 5; } }
                        else { restUntil = now + 1.5 + rnd.nextDouble() * 2.5; if (now >= nextBub && rnd.nextDouble() < .55) { List<String> ls = lines(); say(ls.get(rnd.nextInt(ls.size())), 3.4); nextBub = now + 7 + rnd.nextDouble() * 6; } }
                    } else { x += dx / d * v; y += dy / d * v; frT += dt; }
                } else if (st == S_ROAM && now >= restUntil) pickTarget();
                break;
            }
            case S_JUMPIN: {
                double u = (now - stT0) / HomeFriendCore.IN_S;
                double[] p = HomeFriendCore.arc(u, ax0, ay0, as0, ax1, ay1, as1, peak); x = (float) p[0]; y = (float) p[1]; size = (float) p[2];
                if (u >= 1) { size = 72f * dp; backIn(true); }
                break;
            }
            case S_DIVE: {
                double u = (now - stT0) / HomeFriendCore.DIVE_S;
                double[] p = HomeFriendCore.arc(u, ax0, ay0, as0, ax1, ay1, as1, peak); x = (float) p[0]; y = (float) p[1]; size = (float) p[2];
                if (u >= 1) { size = 72f * dp; st = S_HELLO; hooks.shake(0f); }
                break;
            }
            case S_HELLO:
                if (!hello) { st = S_IN; nextOut = now + 1.5; }       // 인사가 끝나면 혼자 다시 쏙
                break;
            case S_HELD:
                heldX += (fingerX - heldX) * Math.min(1f, (float) dt * 16f); heldY += (fingerY - heldY) * Math.min(1f, (float) dt * 16f);
                x = heldX; y = heldY - (float) HomeFriendCore.HELD_LIFT_DP * dp;
                if (Math.abs(fingerX - heldX) > 1f) dir = fingerX > heldX ? 1 : -1;
                break;
            case S_FALL: {
                double t = now - stT0, D = HomeFriendCore.dur(landK, h0);
                double[] r = HomeFriendCore.react(landK, t, h0, dir);
                hooks.shake((float) r[7] * dp * (Math.sin(t * 60) > 0 ? 1 : -1));
                if (!landBuzzed && t >= HomeFriendCore.fallT(h0, HomeFriendCore.G) * .9) { landBuzzed = true; haptic(HomeFriendCore.haptic(landK)); }
                if (t >= D) { x = clampX(x + (float) r[0] * dp); st = S_ROAM; restUntil = now + 1.0; hooks.shake(0f); }
                break;
            }
        }
    }

    @Override protected void onDraw(Canvas c) {
        if (!running) return;
        double t = clock(); double dt = now == 0 ? 0 : Math.min(.1, t - now); now = t;
        step(dt);
        boolean show = st != S_IN && st != S_HELLO && (walk != null || staged);
        if (show) { if (staged && stage != null) { scv.begin(c); stage.render(scv); } else drawFriend(c); }
        boolean hot = st == S_HELD || st == S_FALL || st == S_POP || st == S_JUMPIN || st == S_DIVE || (staged && stage != null && stage.interactive());
        // s566: 나와 있는 동안은 화면 박자마다(120Hz 화면이면 1초에 120번) 그린다 · 주사율도 끝까지 올린다(2초마다 다시 — 인사가 끝나며 내려가도 되살린다). 상자 안에 있으면 4번만.
        boolean wantHi = show || hot;
        if (wantHi != hiOn || (wantHi && now - hiAt > 2)) { hiOn = wantHi; hiAt = now; hooks.hiRate(wantHi); }
        if (wantHi) postInvalidateOnAnimation(); else postInvalidateDelayed(250L);
    }

    private void drawFriend(Canvas c) {
        double[] r = st == S_FALL ? HomeFriendCore.react(landK, now - stT0, h0, dir) : null;
        float dx = r != null ? (float) r[0] * dp : 0f, lift = r != null ? (float) r[1] * dp : 0f, rot = r != null ? (float) r[2] : 0f;
        float sx = r != null ? (float) r[3] : 1f, sy = r != null ? (float) r[4] : 1f, clip = r != null ? (float) r[5] : 0f;
        int cell = r != null ? (int) r[6] : -1;
        if (st == S_HELD) rot = (float) (Math.sin(now * 5.2) * 4 + Math.max(-20, Math.min(20, (heldX - fingerX) * .3f)));
        boolean useSit = cell >= 0 && sit != null;                                   // 착지 뒤 자세(뽀푸 웃음 · 챙 찡그림)는 자세 시트
        Bitmap b = useSit ? sit : walk;
        int cols = 4, rows = useSit ? 2 : 4;
        int cw = b.getWidth() / cols, ch = b.getHeight() / rows;
        int idx = useSit ? Math.max(0, Math.min(7, cell)) : (walking || st == S_HELD || st == S_POP || st == S_JUMPIN ? (int) ((now * fps()) % 16) : 0);
        src.set((idx % cols) * cw, (idx / cols) * ch, (idx % cols) * cw + cw, (idx / cols) * ch + ch);
        float s = size, cx = x + dx, foot = y - lift + clip * s * .9f;
        dst.set(cx - s / 2, foot - s, cx + s / 2, foot);
        hit.set(dst.left + s * .15f, dst.top + s * .2f, dst.right - s * .15f, dst.bottom);
        float ground = st == S_HELD ? y + (float) HomeFriendCore.HELD_LIFT_DP * dp : y;
        if (st != S_POP && st != S_JUMPIN && st != S_DIVE && clip < .95f) { float sw = s * .26f * (1f - Math.min(.6f, lift / (160f * dp))); c.drawOval(cx - sw, ground - 5f * dp, cx + sw, ground + 1.5f * dp, shadow); }
        c.save();
        if (clip > 0f) c.clipRect(0f, 0f, getWidth(), y);
        c.scale(sx, sy, cx, foot);
        if (rot != 0f) c.rotate(rot, cx, foot - s * .45f);
        if (dir < 0) c.scale(-1f, 1f, cx, foot);
        c.drawBitmap(b, src, dst, paint);
        c.restore();
        if (!bub.isEmpty() && st == S_ROAM) drawBubble(c, cx, dst.top + s * .12f);
    }
    private void drawBubble(Canvas c, float cx, float bottom) {
        String t = bub; float maxW = 190f * dp, pad = 9f * dp;
        List<String> ls = new ArrayList<>(); StringBuilder cur = new StringBuilder();
        for (int i = 0; i < t.length(); i++) { cur.append(t.charAt(i)); if (bubTx.measureText(cur.toString()) > maxW - pad * 2) { cur.setLength(cur.length() - 1); ls.add(cur.toString()); cur.setLength(0); cur.append(t.charAt(i)); if (ls.size() == 2) break; } }
        if (ls.size() < 2 && cur.length() > 0) ls.add(cur.toString());
        float w = 0; for (String l : ls) w = Math.max(w, bubTx.measureText(l));
        float lh = 17f * dp, bw = w + pad * 2, bh = ls.size() * lh + pad * 1.2f;
        float l = Math.max(4f * dp, Math.min(getWidth() - bw - 4f * dp, cx - bw / 2)), top = Math.max(areaTop - 40f * dp, bottom - bh - 8f * dp);
        rr.set(l, top, l + bw, top + bh);
        c.drawRoundRect(rr, 12f * dp, 12f * dp, bubBg); c.drawRoundRect(rr, 12f * dp, 12f * dp, bubLine);
        float yy = top + pad * .6f + lh * .78f;
        for (String s : ls) { c.drawText(s, l + pad, yy, bubTx); yy += lh; }
    }

    // ───────── 손가락 ─────────
    @Override public boolean onTouchEvent(MotionEvent e) {
        if (!running) return false;
        if (staged && stage != null) {                                                           // s568: 상자와 같은 손가락 처리(SceneCore.down/move/up — 꾹 .38초 잡기 · 놓기 연출)
            float ex = e.getX() / dp, ey = e.getY() / dp;
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    if (st != S_ROAM || !stage.down(ex, ey)) return false;                         // 친구 밖은 아래 홈 화면이 받는다
                    downOn = true; moved = false; downX = e.getX(); downY = e.getY(); downT = clock();
                    if (getParent() != null) getParent().requestDisallowInterceptTouchEvent(true);
                    return true;
                case MotionEvent.ACTION_MOVE:
                    if (Math.hypot(e.getX() - downX, e.getY() - downY) > 10f * dp) moved = true;
                    stage.move(ex, ey); return true;
                case MotionEvent.ACTION_UP: {
                    boolean held = stage.isHeld();
                    stage.up();
                    if (!held && downOn && !moved && clock() - downT < SceneCore.LONGPRESS) hooks.openChat(friendName());
                    downOn = false; return true;
                }
                case MotionEvent.ACTION_CANCEL: stage.cancel(); downOn = false; return true;
            }
            return true;
        }
        if (walk == null) return false;
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                if (st != S_ROAM || !hit.contains(e.getX(), e.getY())) return false;      // 친구 밖은 아래 홈 화면이 받는다
                downOn = true; moved = false; downX = fingerX = e.getX(); downY = fingerY = e.getY(); downT = clock();
                postDelayed(lp, Math.round(SceneCore.LONGPRESS * 1000));
                return true;
            case MotionEvent.ACTION_MOVE:
                fingerX = e.getX(); fingerY = e.getY();
                if (Math.hypot(fingerX - downX, fingerY - downY) > 10f * dp) moved = true;
                return true;
            case MotionEvent.ACTION_UP:
                removeCallbacks(lp);
                if (st == S_HELD) { fingerX = e.getX(); fingerY = e.getY(); release(); }
                else if (downOn && !moved && clock() - downT < SceneCore.LONGPRESS) hooks.openChat(friendName());
                downOn = false; invalidate();
                return true;
            case MotionEvent.ACTION_CANCEL:
                removeCallbacks(lp);
                if (st == S_HELD) release();
                downOn = false;
                return true;
        }
        return true;
    }

    private void haptic(String name) {
        SceneHaptics.Pat p = SceneHaptics.get(name); if (p == null) return;
        try {
            if (vib == null) vib = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            if (vib == null || !vib.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= 26) vib.vibrate(VibrationEffect.createWaveform(p.timings, p.amps, -1));
        } catch (RuntimeException ignored) { /* 진동이 안 돼도 그림은 그대로 */ }
    }
}
