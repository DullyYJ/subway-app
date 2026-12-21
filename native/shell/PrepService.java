package com.dullyyj.subway;   // ★ 앱 패키지와 같아야 한다

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.os.Build;

/**
 * 출퇴근 준비 — 브리핑 알림의 [출근 준비]/[퇴근 준비] (2026-12-05 s490 → 2026-12-21 s545 '누르면 바로 알림').
 *
 * s490 에서는 누른 뒤 최대 90분 동안 위치 포그라운드 서비스로 출발지 구역(반경 cm_rad)을 나서는(밖이면 들어오는) 순간을 지켜봤다.
 * Google Play 는 2027-01-27 부터 '지오펜싱'을 포그라운드 서비스 용도에서 뺀다 → s545 (YJ 결정 2026-12-21 "A번"):
 *   누른 그 순간 엔진 POST /commute-brief(eta:1)로 경로 · 소요시간 · 도착시각을 받아 결과 알림([경로 보기])으로 띄운다. 위치를 계속 지켜보지 않는다 —
 *   포그라운드 서비스 · 상주 알림 · 90분 위치 요청이 모두 없어져 배터리도 아낀다. 탑승 안내(RideService, 내비게이션 용도)는 그대로다.
 * 위치 권한은 필요 없다(있으면 기기가 마지막으로 알던 위치를 엔진에 함께 보낸다 — 기존 CommuteAlarm.send 그대로). 백그라운드 위치("항상 허용")는 쓰지 않는다.
 * 이름 · 상수 · 알림 단추(수신기로 가는 ACT_ARM · 앱을 여는 EXTRA_APP)는 그대로 둬서 이미 떠 있는 옛 알림의 단추도 그대로 동작한다.
 */
public final class PrepService {
    private PrepService() {}
    static final String ACT_ARM = "com.dullyyj.subway.PREP_ARM", EX_KIND = "kind";
    /** 앱을 열어 시작할 때의 인텐트 표지 — 값 = morn | eve. */
    static final String EXTRA_APP = "gdm_prep";
    static final String CH = "gdm_prep";
    static final int MSG_ID = 7106;                                       // 탑승 7101/7102 · 추천 7103 · 브리핑 7104 와 겹치지 않는다(7105 상주 알림은 s545 에서 없어졌다)
    static final int REQ_ARM_M = 7720, REQ_ARM_E = 7721, REQ_APP_M = 7723, REQ_APP_E = 7724, REQ_NOTE = 7726;   // 위젯 7701/7702 · 브리핑 7710/7711 · 알람 9200~
    /** check 결과 */
    static final int OK = 0, NO_DEST = 2, RIDING = 3, BUSY = 4;

    /** 결과를 받는 중(두 번째 누름은 무시). */
    static volatile boolean running = false;

    // ═════════════ 밖에서 부르는 곳 ═════════════
    static boolean hasPerm(Context c) {
        return c.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || c.checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }
    static boolean locOn(Context c) {
        try {
            LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return false;
            if (Build.VERSION.SDK_INT >= 28) return lm.isLocationEnabled();
            return lm.isProviderEnabled(LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
        } catch (Throwable t) { return true; }
    }
    /** 지금 결과를 받아도 되나. 도착지가 없으면 NO_DEST · 탑승 안내 중이면 RIDING · 이미 받는 중이면 BUSY. */
    static int check(Context c, String kind) {
        if (PrepCore.destName(CommuteAlarm.store(c), kind).length() == 0) return NO_DEST;
        if (RideService.running) return RIDING;
        if (running) return BUSY;
        return OK;
    }
    /** 브리핑 알림의 [출근 준비]/[퇴근 준비] 단추 → 수신기(CommuteReceiver). 위치 권한과 상관없다. 도착지가 없으면 null(단추를 달지 않는다). */
    static PendingIntent button(Context c, String kind) {
        boolean eve = "eve".equals(kind);
        if (PrepCore.destName(CommuteAlarm.store(c), eve ? "eve" : "morn").length() == 0) return null;
        Intent i = new Intent(c, CommuteReceiver.class).setAction(ACT_ARM).putExtra(EX_KIND, eve ? "eve" : "morn");
        return PendingIntent.getBroadcast(c, eve ? REQ_ARM_E : REQ_ARM_M, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static Intent appIntent(Context c, String kind) {
        return LaunchKey.tag(c, new Intent(c, ShellActivity.class)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra(EXTRA_APP, kind);
    }
    /** 알림 단추(수신기의 뒤 스레드 — goAsync)에서: 확인하고 곧바로 결과를 받아 알린다. 안 되면 알림 한 줄. */
    static void fromButton(Context c, String kind) {
        int r = check(c, kind);
        if (r == BUSY) return;
        if (r != OK) { note(c, kind, r); return; }
        run(c, kind);
    }
    /** 앱 화면에서(옛 알림이 앱을 열었을 때 등): 뒤 스레드에서 결과를 받아 알린다. 결과 코드를 돌려준다. */
    static int arm(final Context c, final String kind) {
        int r = check(c, kind);
        if (r != OK) return r;
        final Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
        new Thread(new Runnable() { @Override public void run() { PrepService.run(app, kind); } }, "gdm-prep").start();
        return r;
    }
    /** 결과: 엔진 브리핑(eta:1)을 받아 [경로 보기] 알림으로(실패하면 기존 폴백 글 — CommuteAlarm.send 가 1번 다시 시도한다). 주 스레드에서 부르지 않는다. */
    static void run(Context c, String kind) {
        if (running) return;
        running = true;
        try { CommuteAlarm.send(c, "eve".equals(kind) ? "eve" : "morn", null, true); }
        catch (Throwable ignored) { note(c, kind, -1); }
        finally { running = false; }
    }
    /** 탑승 안내가 시작될 때(RideService) 부른다 — s545 부터 지켜보는 일이 없어 할 일이 없다(옛 호출부 호환). */
    static void stop(Context c) { }
    static String noteText(int why) {
        switch (why) {
            case RIDING: return "탑승 안내 중이라 출퇴근 준비를 하지 않았어요";
            case NO_DEST: return "출퇴근 장소를 먼저 설정해 주세요 (설정 > 출퇴근 브리핑)";
            default: return "출퇴근 경로를 받지 못했어요. 앱에서 다시 눌러 주세요";
        }
    }
    private static void note(Context c, String kind, int why) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            channel(nm);
            PendingIntent p = PendingIntent.getActivity(c, REQ_NOTE, appIntent(c, kind), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            String t = noteText(why);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
            b.setSmallIcon(android.R.drawable.ic_dialog_map).setContentTitle("eve".equals(kind) ? "퇴근 준비" : "출근 준비").setContentText(t)
                .setStyle(new Notification.BigTextStyle().bigText(t)).setAutoCancel(true).setContentIntent(p);
            nm.notify(MSG_ID, b.build());
        } catch (Throwable ignored) { }
    }
    private static void channel(NotificationManager nm) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationChannel ch = new NotificationChannel(CH, "출퇴근 준비", NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false); ch.enableVibration(false); ch.setSound(null, null);
        nm.createNotificationChannel(ch);
    }
}
