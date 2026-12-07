package com.dullyyj.subway;   // ★ 앱 패키지와 같아야 한다

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;

/**
 * 출퇴근 준비 — 위치 확인 포그라운드 서비스 (2026-12-05 s490 · 명세 "출퇴근 준비 버튼 구현 명세 (Android)").
 *
 * 브리핑 알림의 [출근 준비]/[퇴근 준비] → (CommuteReceiver 가 받아) 여기를 켠다. 출발지 구역(반경 cm_rad, 기본 200m)을 기준으로
 *   누를 때 안이면 '나갈 때', 밖이면 '들어올 때' 엔진 POST /commute-brief(eta:1)로 경로 · 소요시간 · 도착시각을 받아 알림으로 띄우고 끈다.
 *   판정 규칙(거리 · 방향 · 정확도 · 연속 2번 · 간격 · 대기 글)은 PrepCore(순수 자바), 글 · 경로는 엔진. 여기는 위치 받기 · 알림 · 수명만.
 * 끄는 때: 결과 알림을 띄움 · [취소] · 90분 지남 · 탑승 안내(RideService)가 시작됨. 재부팅 · 프로세스 종료 뒤엔 되살리지 않는다(START_NOT_STICKY).
 * 백그라운드 위치("항상 허용")는 쓰지 않는다 — 사용자가 알림 단추를 눌러 시작한 포그라운드 서비스(location)만.
 */
public final class PrepService extends Service {
    static final String ACT_ARM = "com.dullyyj.subway.PREP_ARM", ACT_STOP = "com.dullyyj.subway.PREP_STOP", EX_KIND = "kind";
    /** 앱을 열어 시작할 때(권한이 없을 때 등)의 인텐트 표지 — 값 = morn | eve. */
    static final String EXTRA_APP = "gdm_prep";
    static final String CH = "gdm_prep";
    static final int NOTI_ID = 7105, MSG_ID = 7106;                       // 탑승 7101/7102 · 추천 7103 · 브리핑 7104 와 겹치지 않는다
    static final int REQ_ARM_M = 7720, REQ_ARM_E = 7721, REQ_STOP = 7722, REQ_APP_M = 7723, REQ_APP_E = 7724, REQ_OPEN = 7725, REQ_NOTE = 7726;   // 위젯 7701/7702 · 브리핑 7710/7711 · 알람 9200~
    /** check 결과 */
    static final int OK = 0, NO_PERM = 1, NO_DEST = 2, RIDING = 3, BUSY = 4, LOC_OFF = 5;

    static volatile boolean running = false;

    private HandlerThread ht;
    private Handler h;
    private LocFused loc;
    private ShellCore.Store store;
    private PrepCore.St st;
    private String kind = "morn";
    private boolean firing, curHigh;
    private long curIv;
    private final Runnable expire = new Runnable() { @Override public void run() { finish("expire"); } };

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
    /** 시작해도 되나. 이미 돌고 있으면 BUSY(두 번째 누름은 무시). */
    static int check(Context c, String kind) {
        if (PrepCore.destName(CommuteAlarm.store(c), kind).length() == 0) return NO_DEST;
        if (!hasPerm(c)) return NO_PERM;
        if (!locOn(c)) return LOC_OFF;
        if (RideService.running) return RIDING;
        if (running) return BUSY;
        return OK;
    }
    /**
     * 브리핑 알림의 [출근 준비]/[퇴근 준비] 단추. 위치 권한이 있으면 수신기(CommuteReceiver)로 — 거기서 다시 확인하고 서비스를 켠다(권한이 그 사이 사라져도
     * 서비스가 시작 직후 멈추며 튕기지 않게). 권한이 없으면 앱을 열어 기존 위치 권한 흐름으로 묻고 켠다. 도착지가 없으면 null(단추를 달지 않는다).
     */
    static PendingIntent button(Context c, String kind) {
        boolean eve = "eve".equals(kind);
        if (PrepCore.destName(CommuteAlarm.store(c), eve ? "eve" : "morn").length() == 0) return null;
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        if (hasPerm(c)) {
            Intent i = new Intent(c, CommuteReceiver.class).setAction(ACT_ARM).putExtra(EX_KIND, eve ? "eve" : "morn");
            return PendingIntent.getBroadcast(c, eve ? REQ_ARM_E : REQ_ARM_M, i, fl);
        }
        return PendingIntent.getActivity(c, eve ? REQ_APP_E : REQ_APP_M, appIntent(c, eve ? "eve" : "morn"), fl);
    }
    static Intent appIntent(Context c, String kind) {
        return LaunchKey.tag(c, new Intent(c, ShellActivity.class)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra(EXTRA_APP, kind);
    }
    /** 알림 단추(수신기)에서: 다시 확인하고 켠다. 안 되면 알림 한 줄(앱을 열면 이어서 할 수 있게). */
    static void fromButton(Context c, String kind) {
        int r = check(c, kind);
        if (r == BUSY) return;
        if (r != OK) { note(c, kind, r); return; }
        if (!startSvc(c, kind)) note(c, kind, -1);
    }
    /** 앱 화면에서(앞에 떠 있을 때): 켠다. 결과 코드를 돌려준다. */
    static int arm(Context c, String kind) {
        int r = check(c, kind);
        if (r == OK && !startSvc(c, kind)) r = -1;
        return r;
    }
    private static boolean startSvc(Context c, String kind) {
        try {
            Intent i = new Intent(c, PrepService.class).setAction(ACT_ARM).putExtra(EX_KIND, "eve".equals(kind) ? "eve" : "morn");
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
            return true;
        } catch (Throwable t) { return false; }
    }
    /** 탑승 안내가 시작되면(RideService) 끈다. */
    static void stop(Context c) {
        if (!running) return;
        try { c.stopService(new Intent(c, PrepService.class)); } catch (Throwable ignored) { }
    }
    static String noteText(int why) {
        switch (why) {
            case NO_PERM: return "위치 권한이 있어야 출퇴근 준비를 할 수 있어요. 눌러서 앱에서 허용해 주세요";
            case LOC_OFF: return "위치 기능이 꺼져 있어요. 켜고 다시 눌러 주세요";
            case RIDING: return "탑승 안내 중이라 출퇴근 준비를 시작하지 않았어요";
            case NO_DEST: return "출퇴근 장소를 먼저 설정해 주세요 (설정 > 출퇴근 브리핑)";
            default: return "출퇴근 준비를 시작하지 못했어요. 앱에서 다시 눌러 주세요";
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

    // ═════════════ 서비스 ═════════════
    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String act = intent == null ? "" : String.valueOf(intent.getAction());
        if (ACT_STOP.equals(act)) { if (st != null || running) finish("user"); else stopSelf(); return START_NOT_STICKY; }
        String k = intent == null ? "morn" : ("eve".equals(intent.getStringExtra(EX_KIND)) ? "eve" : "morn");
        // startForegroundService 로 켜졌으면 곧바로 포그라운드가 돼야 한다(5초 안). 이미 돌고 있으면 지금 알림 그대로 — 두 번째 누름은 무시.
        if (running && h != null) { startFg(ongoing()); return START_NOT_STICKY; }
        kind = k;
        if (!startFg(waitNote("eve".equals(k) ? "퇴근 준비 중" : "출근 준비 중", "위치를 확인하고 있어요"))) { stopSelf(); return START_NOT_STICKY; }
        running = true;
        store = CommuteAlarm.store(this);
        loc = new LocFused(this);
        ht = new HandlerThread("gdm-prep"); ht.start();
        h = new Handler(ht.getLooper());
        h.postDelayed(expire, PrepCore.MAX_MS);
        h.post(new Runnable() { @Override public void run() { begin(); } });
        return START_NOT_STICKY;
    }

    /** 구역 중심을 정한다: 엔진이 장소 이름으로 찾아 준 출발지 좌표(지금 설정 기준 — 위젯이 없어도 새로 받는다) → 못 받으면 저장해 둔 좌표. 출발지가 비면 곧바로 결과. */
    private void begin() {
        if (!hasPerm(this)) { finish("perm"); return; }
        String oName = PrepCore.originName(store, kind);
        if (oName.length() == 0) { fire(null); return; }                              // 현재 위치 기준 — 구역이 없다
        double[] c = null; String nm = oName;
        try {
            NetPost.Res r = NetPost.post(ShellCore.BASE + "/commute-brief", CmCore.briefBody(store, kind, System.currentTimeMillis(), null), 10000);
            GwCore.Route rt = r.status == 200 ? GwCore.parseRoute(r.body) : null;
            if (rt != null) { c = new double[] { rt.from.lat, rt.from.lng }; if (rt.from.name != null && rt.from.name.length() > 0) nm = rt.from.name; GwCore.putOrigin(store, kind, rt); }
        } catch (Throwable ignored) { }
        if (c == null) c = GwCore.origin(store, "eve".equals(kind) ? GwCore.K_E : GwCore.K_M);
        if (c == null) { fire(null); return; }                                          // 좌표를 모른다 — 판정 없이 결과
        st = PrepCore.arm(kind, nm, c[0], c[1], CmCore.rad(store), System.currentTimeMillis());
        store.put(PrepCore.K_STATE, PrepCore.save(st));
        startFg(ongoing());
        request(-1);
    }
    /** 거리에 맞춰 위치 요청을 (다시) 건다 — 간격 · 정밀도가 바뀔 때만. */
    private void request(double d) {
        long iv = PrepCore.nextIntervalMs(d);
        boolean hi = PrepCore.highAcc(d);
        if (loc == null || (iv == curIv && hi == curHigh && curIv > 0)) return;
        curIv = iv; curHigh = hi;
        loc.prep(ht.getLooper(), hi, iv, hi ? 10f : 30f, new LocFused.Cb() {
            @Override public void fix(Location l) { onFix(l); }
            @Override public void fail() { /* 위치가 안 오면 90분 뒤 저절로 끝난다 */ }
        });
    }
    private void onFix(Location l) {
        if (st == null || firing || l == null) return;
        long now = System.currentTimeMillis();
        int r = PrepCore.onFix(st, l.getLatitude(), l.getLongitude(), l.hasAccuracy() ? l.getAccuracy() : 0f, now);
        if (r == PrepCore.R_EXPIRE) { finish("expire"); return; }
        if (r == PrepCore.R_FIRE) { fire(new double[] { l.getLatitude(), l.getLongitude() }); return; }
        if (r == PrepCore.R_SKIP) return;
        store.put(PrepCore.K_STATE, PrepCore.save(st));
        updateOngoing();
        request(st.lastD);
    }
    /** 결과: 엔진 브리핑(eta:1)을 받아 [경로 보기] 알림으로. 실패하면 기존 폴백 글(CommuteAlarm.send 가 1번 다시 시도한다). */
    private void fire(double[] gps) {
        if (firing) return;
        firing = true;
        if (loc != null) loc.stopPrep();
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(NOTI_ID, waitNote("eve".equals(kind) ? "퇴근 준비 중" : "출근 준비 중", "경로를 찾고 있어요")); } catch (Throwable ignored) { }
        try { CommuteAlarm.send(this, kind, gps, true); } catch (Throwable ignored) { }
        finish("fired");
    }
    private void finish(String why) {
        final Handler hh = h;
        if (loc != null) loc.stopPrep();
        if (hh != null) hh.removeCallbacksAndMessages(null);
        try { if (store != null) store.put(PrepCore.K_STATE, ""); } catch (Throwable ignored) { }
        running = false;
        st = null;
        try { if (Build.VERSION.SDK_INT >= 24) stopForeground(Service.STOP_FOREGROUND_REMOVE); else stopForeground(true); } catch (Throwable ignored) { }
        stopSelf();
    }
    @Override public void onDestroy() {
        if (loc != null) loc.stopPrep();
        if (h != null) h.removeCallbacksAndMessages(null);
        if (ht != null) ht.quitSafely();
        try { if (store != null && running) store.put(PrepCore.K_STATE, ""); } catch (Throwable ignored) { }
        running = false;
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).cancel(NOTI_ID); } catch (Throwable ignored) { }
        super.onDestroy();
    }

    // ── 알림 ──
    private boolean startFg(Notification n) {
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTI_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(NOTI_ID, n);
            return true;
        } catch (Throwable t) { return false; }
    }
    private Notification ongoing() {
        return st == null ? waitNote("eve".equals(kind) ? "퇴근 준비 중" : "출근 준비 중", "위치를 확인하고 있어요") : waitNote(PrepCore.title(st), PrepCore.waitText(st));
    }
    private void updateOngoing() {
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(NOTI_ID, ongoing()); } catch (Throwable ignored) { }
    }
    private Notification waitNote(String title, String text) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) channel(nm);
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent stop = PendingIntent.getService(this, REQ_STOP, new Intent(this, PrepService.class).setAction(ACT_STOP), fl);
        Intent open = LaunchKey.tag(this, new Intent(this, ShellActivity.class)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_dialog_map).setContentTitle(title).setContentText(text).setOngoing(true).setOnlyAlertOnce(true)
            .setContentIntent(PendingIntent.getActivity(this, REQ_OPEN, open, fl));
        if (Build.VERSION.SDK_INT >= 20) b.addAction(new Notification.Action.Builder(null, "취소", stop).build());
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_LOW);
        return b.build();
    }
}
