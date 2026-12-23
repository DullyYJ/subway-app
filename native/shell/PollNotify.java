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
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 투표 결과 알림 (s559 · YJ 2026-12-23 "투표는 하루2번 아침 6시-9시, 결과는 12시 알림으로 · 오후 5시-8시, 결과는 오후 10시 ·
 * 투표하면 사라지고 결과만 그래프와 비율로 길동무 친구들이 브리핑 해주는 알람").
 *   · 투표하면 그 칸의 결과 시각(서버가 준 resultAt)에 알람을 건다. 울리면 서버 GET /poll/result?id= 의 진행 친구 브리핑 글과
 *     결과 그래프(엔진이 준 카드 재료 → ShareArt.poll 이 그리기만)를 알림으로 띄운다. 누르면 커뮤니티 실시간소통 전체 방.
 *   · 정확한 알람 권한은 쓰지 않는다(몇 분 늦어도 된다). 재부팅되면 다시 걸지 않는다(그날 결과 한 번뿐이라).
 */
public final class PollNotify extends BroadcastReceiver {
    static final String ACT = "com.dullyyj.subway.POLL_RESULT", EX_ID = "id", CH = "gdm_poll";
    static final int REQ = 9411, NOTI_ID = 7411;
    static final String K_MINE = "poll_mine_", K_SEEN = "poll_seen", K_ANY = "poll_any";          // 내가 고른 번호(칸마다) · 투표 카드를 처음 보여 준 칸

    /** 투표한 칸의 결과 알람을 건다. id = "YYYY-MM-DD:am|pm" · at = 결과 시각(ms). */
    static void schedule(Context c, String id, long at) {
        try {
            if (id == null || !id.matches("\\d{4}-\\d{2}-\\d{2}:(am|pm)") || at <= System.currentTimeMillis()) return;
            Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
            AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent i = new Intent(app, PollNotify.class).setAction(ACT).putExtra(EX_ID, id);
            PendingIntent p = PendingIntent.getBroadcast(app, REQ + ("pm".equals(id.substring(11)) ? 1 : 0), i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at + 30000L, p);
        } catch (Throwable ignored) { }
    }

    @Override public void onReceive(final Context c, Intent i) {
        if (i == null || !ACT.equals(i.getAction())) return;
        final String id = i.getStringExtra(EX_ID);
        final PendingResult pr = goAsync();
        new Thread(new Runnable() {
            @Override public void run() {
                try { fire(c, id); } catch (Throwable ignored) { }
                finally { pr.finish(); }
            }
        }, "poll-result").start();
    }

    private static void fire(Context c, String id) throws Exception {
        if (id == null) return;
        JSONObject o = null;
        for (int k = 0; k < 2 && o == null; k++) {
            NetPost.Res r = NetPost.get(ShellCore.BOARD_BASE + "/poll/result?id=" + ShellCore.enc(id), 15000);
            if (r.status == 200 && r.body != null) { JSONObject x = new JSONObject(r.body); if (x.optBoolean("ok", false)) o = x; }
        }
        if (o == null) return;                                                    // 못 받았으면 조용히(결과를 지어내지 않는다)
        String title = o.optString("title", "투표 결과"), brief = o.optString("brief", "");
        Bitmap art = null;
        JSONObject card = o.optJSONObject("card");
        if (card != null) {
            try {
                ShellCore.Store st = CommuteAlarm.store(c);
                int mine = -1;
                try { mine = Integer.parseInt(st.get(K_MINE + id, "-1")); } catch (NumberFormatException e) { mine = -1; }
                art = ShareArt.poll(cardMap(card, mine), ShellCore.palette(ShellCore.theme(st)));
            } catch (Throwable ignored) { art = null; }
        }
        show(c, title, brief, art);
    }

    /** 엔진 카드 재료(JSON) → ShareArt.poll 이 읽는 Map(t · q · rows[{s,p,on}] · foot). */
    static Map<String, Object> cardMap(JSONObject j, int mine) {
        Map<String, Object> m = new HashMap<String, Object>();
        m.put("t", j.optString("t", "")); m.put("q", j.optString("q", "")); m.put("foot", j.optString("foot", ""));
        List<Object> rows = new ArrayList<Object>();
        JSONArray a = j.optJSONArray("rows");
        if (a != null) for (int k = 0; k < a.length() && k < 4; k++) {
            JSONObject r = a.optJSONObject(k);
            if (r == null) continue;
            Map<String, Object> x = new HashMap<String, Object>();
            x.put("s", r.optString("s", "")); x.put("p", Double.valueOf(r.optDouble("p", 0))); x.put("on", Boolean.valueOf(k == mine));
            rows.add(x);
        }
        m.put("rows", rows);
        return m;
    }

    private static void show(Context c, String title, String text, Bitmap art) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, "투표 결과", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("내가 참여한 투표의 결과를 길동무 친구가 알려줘요");
            nm.createNotificationChannel(ch);
        }
        Intent it = LaunchKey.tag(c, new Intent(c, ShellActivity.class)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("bw_open", "chat");
        PendingIntent p = PendingIntent.getActivity(c, NOTI_ID, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.ic_menu_agenda).setContentTitle(title).setContentText(text).setAutoCancel(true).setContentIntent(p);
        if (art != null) { b.setLargeIcon(art); b.setStyle(new Notification.BigPictureStyle().bigPicture(art).setSummaryText(text)); }
        else b.setStyle(new Notification.BigTextStyle().bigText(text));
        try { nm.notify(NOTI_ID, b.build()); } catch (Throwable ignored) { }
    }
}
