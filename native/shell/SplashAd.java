package com.dullyyj.subway;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * 시작 화면 직접 광고(s501, YJ: "업데이트 없이 앱 켤 때 광고 — 지금은 없지만 미래를 위해 미리 넣어 두자"). 안드로이드 쪽 일만 한다.
 *   · 켤 때: 받아 둔 목록 + 받아 둔 그림으로 고른다(AdCore.pick) — 통신을 기다리지 않는다. 고른 게 없으면 예전 오프닝 그대로.
 *   · 켠 뒤 몇 초 지나 뒤에서: GET /app-ad 로 목록을 새로 받고, 아직 없는 그림만 내려받아 둔다(다음에 켤 때 쓴다). 안 쓰는 그림은 지운다.
 *   · 광고를 켜고 끄는 일 · 그림 · 링크 · 기간 · 하루 횟수는 모두 서버(KV 'app-ad')가 정한다 — 앱 업데이트가 필요 없다.
 *   · 보내는 것은 앱 이름(gdm)뿐이다(개인정보 없음).
 */
final class SplashAd {
    private SplashAd() {}
    private static final String PREFS = "gdm_ad", K_CFG = "cfg", K_CNT = "cnt", K_ROT = "rot", K_AT = "at", DIR = "ad";
    private static final long GAP_MS = 20L * 60000L;          // 목록은 20분에 한 번까지만 새로 받는다
    private static final int MAX_BYTES = 1536 * 1024;         // 그림 1.5MB 까지
    private static final java.util.concurrent.atomic.AtomicBoolean BUSY = new java.util.concurrent.atomic.AtomicBoolean();          // s501 보안 점검: 받기는 한 번에 하나만(앱을 연달아 켜도 같은 .part 파일에 둘이 쓰지 않게)

    private static SharedPreferences sp(Context c) { return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    private static File dir(Context c) { return new File(c.getFilesDir(), DIR); }

    /** 이번에 켤 때 오프닝 아래 칸에 보여 줄 광고. 없으면 null(예전 오프닝). 주 스레드에서 짧게 — 설정 읽기와 파일 목록뿐. */
    static OpenView.Ad pick(final Activity a) {
        try {
            final SharedPreferences p = sp(a);
            List<AdCore.Ad> ads = AdCore.parse(p.getString(K_CFG, ""));
            if (ads.isEmpty()) return null;
            Set<String> have = new HashSet<String>();
            String[] names = dir(a).list();
            if (names != null) for (String n : names) have.add(n);
            final long now = System.currentTimeMillis();
            final AdCore.Ad ad = AdCore.pick(ads, now, have, p.getString(K_CNT, ""), p.getLong(K_ROT, 0L));
            if (ad == null) return null;
            final Context app = a.getApplicationContext();
            OpenView.Ad v = new OpenView.Ad();
            v.path = new File(dir(a), AdCore.file(ad)).getAbsolutePath();
            v.bg = ad.bg; v.link = ad.link.length() > 0;
            v.shown = new Runnable() { @Override public void run() {          // 실제로 그렸을 때만 하루 횟수 · 돌림 순서를 올린다
                try { SharedPreferences q = sp(app); q.edit().putString(K_CNT, AdCore.bump(q.getString(K_CNT, ""), AdCore.day(System.currentTimeMillis()), ad.id)).putLong(K_ROT, q.getLong(K_ROT, 0L) + 1L).apply(); } catch (Throwable ignored) { }
            } };
            v.tap = new Runnable() { @Override public void run() { open(a, ad.link); } };
            return v;
        } catch (Throwable t) { return null; }
    }

    /** 광고 링크를 브라우저(또는 그 주소를 맡은 앱)로 연다. https 만. */
    static void open(Activity a, String link) {
        if (!AdCore.https(link)) return;
        try { a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(link)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Throwable ignored) { }
    }

    /** 켠 뒤 delayMs 지나 뒤 스레드에서 목록 · 그림을 새로 받아 둔다(20분 안에 받았으면 건너뛴다). 실패해도 아무 일 없다(지난 목록 그대로). */
    static void refreshLater(final Context ctx, final long delayMs) {
        final Context app = ctx.getApplicationContext();
        new Thread(new Runnable() { @Override public void run() {
            try { Thread.sleep(delayMs); } catch (InterruptedException e) { return; }
            if (!BUSY.compareAndSet(false, true)) return;
            try { refresh(app); } catch (Throwable ignored) { } finally { BUSY.set(false); }
        } }, "shell-ad").start();
    }

    private static void refresh(Context app) {
        SharedPreferences p = sp(app);
        long now = System.currentTimeMillis(), at = p.getLong(K_AT, 0L);
        if (at > 0 && now - at >= 0 && now - at < GAP_MS) return;
        NetPost.Res r = NetPost.get(ShellCore.BASE + "/app-ad?app=gdm", 8000);
        if (r == null || r.status != 200 || r.body == null) return;
        List<AdCore.Ad> ads = AdCore.parse(r.body);
        p.edit().putString(K_CFG, r.body).putLong(K_AT, now).apply();
        File d = dir(app);
        Set<String> keep = AdCore.keep(ads, now);
        File[] old = d.listFiles();
        if (old != null) for (File f : old) if (!keep.contains(f.getName())) try { f.delete(); } catch (Throwable ignored) { }      // 끝난 · 바뀐 광고 그림은 지운다
        if (ads.isEmpty()) return;
        if (!d.isDirectory() && !d.mkdirs()) return;
        for (AdCore.Ad a : ads) {
            File f = new File(d, AdCore.file(a));
            if (f.exists() || now >= a.to) continue;
            download(a.img, f);
        }
    }

    /** 받은 파일이 그림으로 읽히고 크기 · 비율이 광고 칸에 맞나(머리만 읽는다). */
    private static boolean sizeOk(File f) {
        try {
            android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options(); o.inJustDecodeBounds = true;
            android.graphics.BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            return AdCore.sampleFor(o.outWidth, o.outHeight) > 0;
        } catch (Throwable t) { return false; }
    }

    /** 그림 한 장 내려받기 — https · 그림 종류 · 1.5MB 안쪽만. 다 받은 뒤에만 제 이름으로 바꾼다(반쯤 받은 파일을 쓰지 않게). */
    private static void download(String url, File to) {
        if (!AdCore.https(url)) return;
        HttpURLConnection c = null; File tmp = new File(to.getParentFile(), to.getName() + ".part");
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(8000); c.setReadTimeout(15000); c.setInstanceFollowRedirects(true);
            if (c.getResponseCode() != 200) return;
            String ct = c.getContentType();
            if (ct == null || !ct.toLowerCase(java.util.Locale.ROOT).startsWith("image/")) return;
            if (c.getContentLength() > MAX_BYTES) return;
            InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(tmp);
            boolean ok = true;
            try { byte[] buf = new byte[16384]; int n, tot = 0; while ((n = in.read(buf)) > 0) { tot += n; if (tot > MAX_BYTES) { ok = false; break; } out.write(buf, 0, n); } }
            finally { try { out.close(); } catch (Throwable ignored) { } try { in.close(); } catch (Throwable ignored) { } }
            if (ok && tmp.length() > 0 && sizeOk(tmp)) { if (!tmp.renameTo(to)) tmp.delete(); } else tmp.delete();          // 그림으로 읽히고 크기가 맞을 때만 쓴다(압축 폭탄 · 그림 아닌 파일은 버린다)
        } catch (Throwable t) { try { tmp.delete(); } catch (Throwable ignored) { } }
        finally { if (c != null) try { c.disconnect(); } catch (Throwable ignored) { } }
    }
}
