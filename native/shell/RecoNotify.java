package com.dullyyj.subway;   // ★ 앱 패키지와 같아야 한다

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * 하차 7분 전 추천 알림 보내기 (2026-10-21 s103). 글은 엔진 POST /reco-text 가 만든다 — 여기는 본문을 보내고 받은 제목·본문을 알림으로 띄울 뿐이다.
 * 탑승 서비스(실제 추천)와 설정의 시험 버튼이 같은 길을 쓴다. 네트워크를 쓰므로 메인 스레드에서 부르지 않는다.
 */
final class RecoNotify {
    static final int RECO_ID = 7103;
    private static final String CH = RideService.CH_ALERT;

    // s262: 최근 보여 준 쿠팡 상품 이름(ShopRecent)을 기기에 들고 있다가 요청에 실어 보낸다 — 실패해도 추천은 그대로 간다
    static String withRecent(Context c, String body) {
        try { return ShopRecent.inject(body, ShopRecent.names(c.getSharedPreferences(ShellActivity.PREFS, Context.MODE_PRIVATE).getString(ShopRecent.KEY, ""), System.currentTimeMillis())); } catch (Throwable t) { return body; }
    }
    static void remember(Context c, String resp) {
        try {
            String nm = ShopRecent.itemName(resp);
            if (nm.length() == 0) return;
            android.content.SharedPreferences p = c.getSharedPreferences(ShellActivity.PREFS, Context.MODE_PRIVATE);
            p.edit().putString(ShopRecent.KEY, ShopRecent.add(p.getString(ShopRecent.KEY, ""), nm, System.currentTimeMillis())).apply();
        } catch (Throwable ignored) { }
    }

    /** @return 알림을 띄웠으면 true · 보낼 글이 없는 시간대면 false · 서버/네트워크 오류면 false(두 번까지 다시 받아 본다) */
    static boolean send(Context c, String body) { return send(c, body, null); }
    /** core 가 있으면 받은 추천 줄(ad)을 건네 둔다 — 엔진이 오버레이 하단 줄로 보여 준다. */
    static boolean send(Context c, String body, RideCore core) {
        body = withRecent(c, body);                    // s262: 최근 보여 준 쿠팡 상품은 엔진이 피하게 같이 보낸다
        for (int i = 0; i < 2; i++) {
            try {
                NetPost.Res r = NetPost.post(ShellCore.BASE + "/reco-text", body, 9000);
                if (r.status != 200) continue;
                String[] t = RideCore.recoText(r.body);
                if (t == null) return false;
                RideCore.RecoAd ad = RideCore.recoAd(r.body);
                if (ad == null) ad = RideCore.textAd(t[0], t[1]);          // s295: 가게·상품이 없는 글만 추천도 오버레이 줄·팝업으로
                if (ad != null) ad.lk = RideCore.recoLk(r.body);           // s516 ①
                if (core != null) core.setRecoAd(ad);
                deliver(c, t[0], t[1], ad, core);
                remember(c, r.body);
                return true;
            } catch (Throwable ignored) { }
        }
        return false;
    }

    /** 탑승 전에 받아 둔 /reco-text 응답으로 알림을 띄운다 — 네트워크를 쓰지 않는다. 보낼 글이 없으면 false. */
    static boolean sendCached(Context c, String resp, RideCore core) { return sendCached(c, resp, core, 0L, 0L); }
    /** arrMs·nowMs(지금 터진 추천의 도착 예정 · 현재)가 오면 받아 둔 글의 남은 분 · 도착 시각을 지금 값으로 고쳐 띄운다. */
    static boolean sendCached(Context c, String resp, RideCore core, long arrMs, long nowMs) {
        try {
            String[] t = RideCore.freshenReco(RideCore.recoText(resp), arrMs, nowMs);
            if (t == null) return false;
            RideCore.RecoAd ad = RideCore.recoAd(resp);
            if (ad == null) ad = RideCore.textAd(t[0], t[1]);          // s295
            if (ad != null) ad.lk = RideCore.recoLk(resp);             // s516 ①
            if (core != null) core.setRecoAd(ad);
            deliver(c, t[0], t[1], ad, core);
            remember(c, resp);
            return true;
        } catch (Throwable ignored) { return false; }
    }

    /** s252 (YJ: 앱을 켜 두면 팝업 · 오버레이면 오버레이가 펼쳐지며 추천 — 웹과 같다): 보는 곳에 하나만 보인다. 앱 화면을 보는 중이면 팝업 · 다른 앱 위에서 오버레이가 추천 줄을 그릴 수 있으면 오버레이 줄(알림 없음) · 그 밖이면 알림. */
    /** 순수 판단 — 시험이 쓴다. 0 = 팝업 · 1 = 오버레이 줄 · 2 = 알림. */
    static int route(boolean appFront, boolean hasPopup, boolean ovlReady, boolean hasAd) {
        if (appFront && hasPopup) return 0;
        if (!appFront && ovlReady && hasAd) return 1;
        return 2;
    }
    private static void deliver(Context c, String title, String text, RideCore.RecoAd ad, RideCore core) {
        LearnEv.send(c, "show", ad == null ? "" : ad.lk);                                // s516 ①: 추천이 보였다(팝업 · 오버레이 줄 · 알림 어느 쪽이든)
        final boolean front = RideService.appFront, ovl = RideService.overlayReady(c), hasAd = ad != null && ad.a.length() > 0;
        int r = route(front, true, ovl, hasAd);
        RideService.recoRoute = (r == 0 ? "팝업" : r == 1 ? "오버레이 줄" : "알림") + "(앱 앞=" + front + " 오버레이 가능=" + ovl + " 추천 줄=" + hasAd + ")";      // s295: 왜 그쪽으로 보냈는지 남긴다
        if (r == 0) { try { if (ShellActivity.recoPopup(title, text, ad, core == null ? null : core.recoLoc)) return; } catch (Throwable ignored) { } }
        else if (r == 1) { RideService.watchRecoRow(c, title, text); return; }          // s295: 줄만 믿지 않는다 — 20초 안에 안 그려지면 알림
        show(c, title, text);
    }

    static void show(Context c, String title, String text) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, "하차 · 환승 알림", NotificationManager.IMPORTANCE_HIGH);
            ch.enableVibration(false);
            nm.createNotificationChannel(ch);                     // 이미 있으면 그대로
        }
        Intent i = LaunchKey.tag(c, new Intent(c, ShellActivity.class)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.ic_dialog_map).setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(pi);
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH);
        nm.notify(RECO_ID, b.build());
    }
}
