package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapRegionDecoder;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.os.Build;

import org.json.JSONObject;

import java.io.InputStream;
import java.util.List;

/**
 * 길동무 친구가 먼저 말 걸기 (s555 · YJ 2026-12-23 "사용자가 먼저 안들어 올때나 말을 거는 수준 · 출퇴근 시간 +30분(대중교통을 탄 시간)에 먼저 대화를 거는거야.
 * 날씨나 당일 핫한 이슈 및 안부를 전하는 거지").
 *   · 시각: 출퇴근 브리핑 설정의 출근 · 퇴근 시각 + 30분, 설정한 요일(기본 평일). 브리핑 알림을 켜지 않았어도 기본 시각(07:30 · 18:30)으로 건다.
 *   · 그 전 3시간 안에 친구 대화를 열었거나, 쉬는 날(서버가 rest=1)이거나, 친구 대화 화면에서 '먼저 말 걸기'를 껐으면 건너뛴다.
 *   · 말은 서버 POST /friend/hello — 그 시각 · 날씨 · 요일을 보고 Gemini 가 그때그때 쓰는 짧은 위로 한마디(s585, YJ 2026-12-28 "전용 위로 비서 같은 느낌 · 미리 써두지 말고").
 *     누르면 친구 대화가 열리고 그 말이 대화에 들어간다. 못 받으면 10분 간격으로 두 번 더 물어보고, 그래도 없으면 조용히 넘어간다.
 *   · 어제 고민을 털어놓았으면(이야기한 그 친구가) 다음 날 저녁에 어떻게 됐는지 딱 한 번 묻는다. 잠금 화면 글에는 무슨 고민인지 드러내지 않는다.
 *     위치: 앱을 쓰는 동안 알아 둔 시 · 군 이름만 보낸다(여기서 새 위치를 찾지 않는다).
 *     학습: 어떤 말투의 알림을 눌렀는지(칸 · 말투 · 눌렀나)를 다음 번에 함께 알린다 — 누구인지는 보내지 않는다.
 *   · 다음 알람은 울릴 때마다 · 재부팅 · 앱 업데이트 · 앱을 열 때 다시 건다(정확한 알람 권한은 쓰지 않는다 — 몇 분 늦어도 된다).
 */
public final class FriendNudge extends BroadcastReceiver {
    static final String ACT = "com.dullyyj.subway.FRIEND_NUDGE", EX_SLOT = "slot", CH = "gdm_friend";
    static final int REQ = 9311, REQ_RETRY = 9312, NOTI_ID = 7311, RETRY_MAX = 2;
    static final long RETRY_MS = 10L * 60000L;
    static final String EX_TRY = "try";

    private static PendingIntent pi(Context c, String slot, boolean create) {
        Intent i = new Intent(c, FriendNudge.class).setAction(ACT).putExtra(EX_SLOT, slot);
        return PendingIntent.getBroadcast(c, REQ, i, PendingIntent.FLAG_IMMUTABLE | (create ? PendingIntent.FLAG_UPDATE_CURRENT : PendingIntent.FLAG_NO_CREATE));
    }
    /** 다음 '먼저 말 걸기'를 건다(꺼져 있으면 지운다). 통신이 없어 메인 스레드에서 불러도 된다. */
    static void schedule(Context c) {
        try {
            Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
            AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            ShellCore.Store st = CommuteAlarm.store(app);
            PendingIntent old = pi(app, "am", false);
            if (old != null) { am.cancel(old); old.cancel(); }
            if (!FriendCore.nudgeOn(st.get(FriendCore.K_NUDGE, "1"))) return;
            long now = System.currentTimeMillis(), fu = 0;
            long[] nx = FriendCore.next(now, CmCore.morn(st), CmCore.eve(st), CmCore.days(st));
            for (int i = 0; i < FriendCore.NAMES.length; i++) {                        // 털어놓은 이야기가 있으면 다음 날 저녁에도(쉬는 날이어도) 한 번
                long t = FriendCore.followAt(FriendCore.lastMine(FriendActivity.hist(st, i), mark(st, i)), now, CmCore.eve(st));
                if (t > 0 && (fu == 0 || t < fu)) fu = t;
            }
            if (fu > 0 && (nx == null || fu < nx[0])) nx = new long[] { fu, 1 };
            if (nx == null) return;
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nx[0], pi(app, nx[1] == 0 ? "am" : "pm", true));
        } catch (Throwable ignored) { }
    }

    /** 이 친구와의 대화를 어디까지 살펴봤나(그때 마지막 내 말의 시각). */
    private static long mark(ShellCore.Store st, int i) { try { return Long.parseLong(st.get(FriendCore.K_FU + FriendCore.IDS[i], "0")); } catch (NumberFormatException e) { return 0L; } }
    /** 말을 못 받았다 — 10분 뒤 다시(두 번까지). */
    private static void retry(Context c, String slot, int tried) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null || tried >= RETRY_MAX) return;
            Intent i = new Intent(c, FriendNudge.class).setAction(ACT).putExtra(EX_SLOT, slot).putExtra(EX_TRY, tried + 1);
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + RETRY_MS, PendingIntent.getBroadcast(c, REQ_RETRY, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        } catch (Throwable ignored) { }
    }

    @Override public void onReceive(final Context c, Intent i) {
        final String act = i == null ? "" : String.valueOf(i.getAction());
        final String slot = i == null ? "am" : ("pm".equals(i.getStringExtra(EX_SLOT)) ? "pm" : "am");
        if (!ACT.equals(act)) { schedule(c); return; }                 // 재부팅 · 앱 업데이트
        final int tried = i.getIntExtra(EX_TRY, 0);
        final PendingResult pr = goAsync();
        new Thread(new Runnable() {
            @Override public void run() {
                try { if (!fire(c, slot)) retry(c, slot, tried); } catch (Throwable ignored) { }
                finally { schedule(c); pr.finish(); }
            }
        }, "fr-nudge").start();
    }

    /** @return 끝났으면 true(보냈거나 보낼 일이 아님) · 말을 못 받았으면 false(조금 뒤 다시). */
    private static boolean fire(Context c, String slot) {
        ShellCore.Store st = CommuteAlarm.store(c);
        long now = System.currentTimeMillis();
        if (!FriendCore.nudgeOn(st.get(FriendCore.K_NUDGE, "1"))) return true;
        long open = 0;
        try { open = Long.parseLong(st.get(FriendCore.K_OPEN, "0")); } catch (NumberFormatException e) { open = 0; }
        if (FriendCore.quiet(open, now)) return true;
        int fi = FriendCore.pick(st.get(FriendCore.K_CUR, ""), now);
        // 저녁이면: 어제 ~ 사흘 전에 털어놓은 이야기가 있는지 — 가장 최근에 이야기한 친구가 묻는다
        long mine = 0; String talk = null;
        if ("pm".equals(slot)) for (int i = 0; i < FriendCore.NAMES.length; i++) {
            List<String[]> h = FriendActivity.hist(st, i);
            long t = FriendCore.lastMine(h, mark(st, i));
            if (FriendCore.followDue(t, now) && t > mine) { mine = t; fi = i; talk = FriendCore.talkJson(h, mark(st, i), now); }
        }
        String name = FriendCore.NAMES[fi], text = null, chat = "", style = "", log = st.get(FriendCore.K_LOG, "");
        try {
            NetPost.Res r = NetPost.post(ShellCore.BOARD_BASE + "/friend/hello", FriendCore.helloBody(name, slot, FriendActivity.city(st), log, true, st.get(FriendCore.K_SENT, ""), talk), 25000);
            if (r.status == 200 && r.body != null) {
                JSONObject o = new JSONObject(r.body);
                if (o.optBoolean("ok", false)) { log = FriendCore.logSent(log); st.put(FriendCore.K_LOG, log); }
                if (mine > 0 && o.optInt("fu", 0) == 1) st.put(FriendCore.K_FU + FriendCore.IDS[fi], String.valueOf(mine));          // 이 대화는 살펴봤다 — 다시 보내지도, 다시 묻지도 않는다
                if (o.optInt("rest", 0) == 1 && !"follow".equals(o.optString("st", ""))) return mine <= 0 || o.optInt("fu", 0) == 1;                       // 쉬는 날 — 출퇴근 말 걸기는 건너뛴다(지난 고민 묻기만)
                if (o.optBoolean("ok", false)) { text = o.optString("t", "").trim(); chat = o.optString("c", "").trim(); style = o.optString("st", ""); }
            }
        } catch (Throwable ignored) { }
        if (text == null || text.length() == 0) return false;                   // 못 받았으면 조용히(엉뚱한 말을 지어내지 않는다)
        if (show(c, fi, name, text, chat.length() > 0 ? chat : text)) {
            if (!"follow".equals(style)) { st.put(FriendCore.K_LOG, FriendCore.logAdd(log, slot, style)); st.put(FriendCore.K_SENT, FriendCore.sentAdd(st.get(FriendCore.K_SENT, ""), text)); }
        }
        return true;
    }

    /** 알림에 붙일 친구 얼굴(웃는 자세 칸의 얼굴 자리 · 친구 색 동그라미). 못 읽으면 null. */
    private static Bitmap face(Context c, int i) {
        InputStream in = null;
        try {
            in = c.getAssets().open("chars3d/" + Chars.file(FriendCore.IDS[i] + "_pose") + ".webp");
            BitmapRegionDecoder d = BitmapRegionDecoder.newInstance(in, false);
            if (d == null) return null;
            int[] f = FriendCore.FACE[i][1];
            float k = d.getWidth() / 4f / 256f;
            int half = Math.round(f[3] * k * .56f), cx = Math.round(((f[0] % 4) * 256 + f[1]) * k), cy = Math.round(((f[0] / 4) * 256 + f[2]) * k);
            Bitmap b = d.decodeRegion(new Rect(Math.max(0, cx - half), Math.max(0, cy - half), Math.min(d.getWidth(), cx + half), Math.min(d.getHeight(), cy + half)), null);
            d.recycle();
            if (b == null) return null;
            Bitmap out = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(out);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            Path circle = new Path();
            circle.addCircle(96, 96, 96, Path.Direction.CW);
            cv.clipPath(circle);
            cv.drawColor(FriendCore.theme(i)[4]);
            cv.drawBitmap(b, null, new Rect(0, 0, 192, 192), p);
            b.recycle();
            return out;
        } catch (Throwable t) { return null; }
        finally { try { if (in != null) in.close(); } catch (Throwable ignored) { } }
    }

    /** text = 알림에 보일 말 · chat = 누르면 대화에 들어갈 말. */
    private static boolean show(Context c, int fi, String name, String text, String chat) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || (Build.VERSION.SDK_INT >= 24 && !nm.areNotificationsEnabled())) return false;          // 알림이 꺼져 있으면 보낸 것으로 세지 않는다
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, "길동무 친구", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("출퇴근길에 길동무 친구가 먼저 안부를 전해요");
            nm.createNotificationChannel(ch);
        }
        Intent it = FriendActivity.intent(c, name, chat).putExtra(FriendActivity.EX_NUDGE, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent p = PendingIntent.getActivity(c, NOTI_ID, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.ic_dialog_email).setContentTitle(name).setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(p);
        Bitmap fc = face(c, fi);
        if (fc != null) b.setLargeIcon(fc);
        try { nm.notify(NOTI_ID, b.build()); return true; } catch (Throwable ignored) { return false; }
    }
}
