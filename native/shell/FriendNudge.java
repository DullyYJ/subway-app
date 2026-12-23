package com.dullyyj.subway;   // 앱 패키지와 같아야 한다

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONObject;

/**
 * 길동무 친구가 먼저 말 걸기 (s555 · YJ 2026-12-23 "사용자가 먼저 안들어 올때나 말을 거는 수준 · 출퇴근 시간 +30분(대중교통을 탄 시간)에 먼저 대화를 거는거야.
 * 날씨나 당일 핫한 이슈 및 안부를 전하는 거지").
 *   · 시각: 출퇴근 브리핑 설정의 출근 · 퇴근 시각 + 30분, 설정한 요일(기본 평일). 브리핑 알림을 켜지 않았어도 기본 시각(07:30 · 18:30)으로 건다.
 *   · 그 전 3시간 안에 친구 대화를 열었거나, 쉬는 날(서버가 rest=1)이거나, 친구 대화 화면에서 '먼저 말 걸기'를 껐으면 건너뛴다.
 *   · 말은 서버 GET /friend/hello(날씨 · 오늘 가벼운 소식 · 안부, 날 · 친구 · 칸마다 한 번 만들어 모두 같이 씀). 누르면 친구 대화가 열리고 그 말이 대화에 들어간다.
 *   · 다음 알람은 울릴 때마다 · 재부팅 · 앱 업데이트 · 앱을 열 때 다시 건다(정확한 알람 권한은 쓰지 않는다 — 몇 분 늦어도 된다).
 */
public final class FriendNudge extends BroadcastReceiver {
    static final String ACT = "com.dullyyj.subway.FRIEND_NUDGE", EX_SLOT = "slot", CH = "gdm_friend";
    static final int REQ = 9311, NOTI_ID = 7311;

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
            long[] nx = FriendCore.next(System.currentTimeMillis(), CmCore.morn(st), CmCore.eve(st), CmCore.days(st));
            if (nx == null) return;
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nx[0], pi(app, nx[1] == 0 ? "am" : "pm", true));
        } catch (Throwable ignored) { }
    }

    @Override public void onReceive(final Context c, Intent i) {
        final String act = i == null ? "" : String.valueOf(i.getAction());
        final String slot = i == null ? "am" : ("pm".equals(i.getStringExtra(EX_SLOT)) ? "pm" : "am");
        if (!ACT.equals(act)) { schedule(c); return; }                 // 재부팅 · 앱 업데이트
        final PendingResult pr = goAsync();
        new Thread(new Runnable() {
            @Override public void run() {
                try { fire(c, slot); } catch (Throwable ignored) { }
                finally { schedule(c); pr.finish(); }
            }
        }, "fr-nudge").start();
    }

    private static void fire(Context c, String slot) {
        ShellCore.Store st = CommuteAlarm.store(c);
        long now = System.currentTimeMillis();
        if (!FriendCore.nudgeOn(st.get(FriendCore.K_NUDGE, "1"))) return;
        long open = 0;
        try { open = Long.parseLong(st.get(FriendCore.K_OPEN, "0")); } catch (NumberFormatException e) { open = 0; }
        if (FriendCore.quiet(open, now)) return;
        int fi = FriendCore.pick(st.get(FriendCore.K_CUR, ""), now);
        String name = FriendCore.NAMES[fi], text = null;
        try {
            NetPost.Res r = NetPost.get(ShellCore.BOARD_BASE + FriendCore.helloPath(name, slot), 15000);
            if (r.status == 200 && r.body != null) {
                JSONObject o = new JSONObject(r.body);
                if (o.optInt("rest", 0) == 1) return;                       // 쉬는 날 — 출퇴근 말 걸기는 건너뛴다
                if (o.optBoolean("ok", false)) text = o.optString("t", "").trim();
            }
        } catch (Throwable ignored) { }
        if (text == null || text.length() == 0) return;                   // 못 받았으면 조용히(엉뚱한 말을 지어내지 않는다)
        show(c, name, text);
    }

    private static void show(Context c, String name, String text) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, "길동무 친구", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("출퇴근길에 길동무 친구가 먼저 안부를 전해요");
            nm.createNotificationChannel(ch);
        }
        Intent it = FriendActivity.intent(c, name, text).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent p = PendingIntent.getActivity(c, NOTI_ID, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.ic_dialog_email).setContentTitle(name).setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(p);
        try { nm.notify(NOTI_ID, b.build()); } catch (Throwable ignored) { }
    }
}
