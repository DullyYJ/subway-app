package com.dullyyj.subway;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;

import java.security.MessageDigest;
import java.security.SecureRandom;

/**
 * s502 보안 점검: 앱을 여는 '우리 쪽' 인텐트 표시. ShellActivity 는 홈 화면 아이콘 · QR 딥링크 때문에 밖으로 열려 있어서(exported)
 * 폰에 깔린 다른 앱도 extras 를 넣어 열 수 있었다 — 가짜 가족 SOS 팝업(kids_pop) · 가짜 출퇴근 브리핑 글 · 출퇴근 준비(위치) 켜기 같은 일을 시킬 수 있었다.
 *   · 이 기기에서만 아는 무작위 열쇠(설치마다 다름, 앱 저장소 — 백업 안 됨)를 우리 알림 · 위젯 · 서비스가 만드는 인텐트에 붙인다(tag).
 *   · ShellActivity 는 열쇠가 맞지 않는 인텐트의 extras 를 통째로 버린다(guard) — 아이콘으로 열기 · QR 딥링크(주소 = data)는 그대로 동작한다.
 */
final class LaunchKey {
    private LaunchKey() {}
    static final String EXTRA = "gdm_lk";
    private static final String PREFS = "gdm_lk", K = "k";
    private static volatile String cache;

    static String get(Context c) {
        String k = cache;
        if (k != null) return k;
        synchronized (LaunchKey.class) {
            if (cache != null) return cache;
            SharedPreferences sp = c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            k = sp.getString(K, "");
            if (k == null || k.length() < 32) {
                byte[] b = new byte[24];
                new SecureRandom().nextBytes(b);
                StringBuilder sb = new StringBuilder();
                for (byte x : b) sb.append(String.format("%02x", x & 0xff));
                k = sb.toString();
                sp.edit().putString(K, k).commit();
            }
            cache = k;
            return k;
        }
    }

    /** 우리 쪽에서 앱을 여는 인텐트에 열쇠를 붙인다(그대로 돌려준다 — 이어서 addFlags 등을 부를 수 있게). */
    static Intent tag(Context c, Intent it) {
        if (it != null) try { it.putExtra(EXTRA, get(c)); } catch (Throwable ignored) { }
        return it;
    }

    /** 열쇠가 맞나(시간이 일정한 비교). */
    static boolean ok(Context c, Intent it) {
        try {
            String g = it == null ? null : it.getStringExtra(EXTRA);
            return g != null && MessageDigest.isEqual(g.getBytes("UTF-8"), get(c).getBytes("UTF-8"));
        } catch (Throwable t) { return false; }
    }

    /** 열쇠가 없거나 틀린 인텐트의 extras 를 버린다. 주소(data) · 동작(action)은 그대로(QR 딥링크 · 아이콘 열기). */
    static void guard(Context c, Intent it) {
        if (it == null) return;
        Bundle ex;
        try { ex = it.getExtras(); } catch (Throwable t) { try { it.replaceExtras((Bundle) null); } catch (Throwable ignored) { } return; }      // 깨진 extras(다른 앱이 일부러 넣은 것 포함)
        if (ex == null || ex.isEmpty()) return;
        if (ok(c, it)) return;
        try { it.replaceExtras((Bundle) null); } catch (Throwable ignored) { }
    }
}
