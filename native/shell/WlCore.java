package com.dullyyj.subway;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 남은 시간 알림(내가 만드는 시각 목록) 저장과 추가·수정 팝업의 임시 값 (2026-12-04 s486) — 순수 자바(안드로이드 클래스를 쓰지 않는다, JVM 에서 시험한다).
 *
 * ★ 원칙(YJ): "모든 계산은 엔진이, 앱은 그림만." 어떤 글이 어떻게 나오는지(카드 · 팝업 · 요일 글 · 시각 글)와 위젯에 '이름까지 00시간00분' 으로 뜰 다음 시각
 *   (요일 · 되풀이 · 지난 시각은 다음으로 넘기기)은 엔진(settings.js · commute-alarm.js cmWidgetLeft)이 정한다. 여기는 ① 항목 목록과 팝업에서 고르는 중인 값(초안)을
 *   저장소에 적고 ② 눌림에 따라 그 값을 바꾸고 ③ 엔진에 보낼 사실(JSON)을 만들 뿐이다 — 이름을 6글자로 자르는 것 같은 입력 정리만 한다(엔진도 같은 규칙으로 다시 정리한다).
 * 항목 하나 = { 이름(최대 6글자) · 시작 시각(HH:MM) · 요일(0=일 … 6=토, 비면 매일) }, 최대 6개.
 */
public final class WlCore {
    private WlCore() { }

    public static final String K_ITEMS = "wl_items", K_DRAFT = "wl_draft";
    public static final int MAX = 6, NAME_MAX = 6;
    /** 눌림 결과 */
    public static final int R_NONE = 0, R_RENDER = 1, R_CLOSE = 2, R_SAVED = 3, R_OPEN = 4, R_FULL = 5, R_TOGGLE = 6;

    /** 항목 하나. */
    public static final class Item {
        public String n = ""; public int min; public final List<Integer> d = new ArrayList<Integer>();
        public String hm() { return two(min / 60) + ":" + two(min % 60); }
    }
    /** 팝업에서 고르는 중인 값. i = 수정 중인 항목 번호(새로 만들면 -1). */
    public static final class Draft {
        public int i = -1; public String n = ""; public boolean pm; public int h = 9, m; public final List<Integer> d = new ArrayList<Integer>();
        int min24() { return (pm ? (h % 12) + 12 : (h % 12)) * 60 + m; }
    }

    static String two(int v) { return v < 10 ? "0" + v : String.valueOf(v); }

    /** 이름 정리: 제어문자 뺌 · 앞뒤 공백 뺌 · 최대 6글자(글자 단위). 비면 "". */
    public static String cleanName(String raw) {
        if (raw == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < raw.length(); i++) { char c = raw.charAt(i); if (c >= 0x20 && c != 0x7f) b.append(c); }
        String s = b.toString().trim();
        int n = s.codePointCount(0, s.length());
        if (n > NAME_MAX) s = s.substring(0, s.offsetByCodePoints(0, NAME_MAX)).trim();
        return s;
    }

    // ───────── 항목 목록 ─────────
    @SuppressWarnings("unchecked")
    public static List<Item> items(ShellCore.Store st) {
        List<Item> out = new ArrayList<Item>();
        try {
            Object o = ScreenCore.parse(st.get(K_ITEMS, "[]"));
            if (!(o instanceof List)) return out;
            for (Object x : (List<Object>) o) {
                if (out.size() >= MAX || !(x instanceof Map)) continue;
                Map<String, Object> m = (Map<String, Object>) x;
                int min = parseHm(m.get("t") instanceof String ? (String) m.get("t") : "");
                if (min < 0) continue;
                Item it = new Item();
                String nm = cleanName(m.get("n") instanceof String ? (String) m.get("n") : "");
                it.n = nm.length() == 0 ? "일정" : nm; it.min = min;
                if (m.get("d") instanceof List) for (Object dv : (List<Object>) m.get("d")) if (dv instanceof Number) addDay(it.d, ((Number) dv).intValue());
                java.util.Collections.sort(it.d);
                out.add(it);
            }
        } catch (ScreenCore.ParseError e) { return new ArrayList<Item>(); }
        return out;
    }
    static void addDay(List<Integer> d, int v) { if (v >= 0 && v <= 6 && !d.contains(v)) d.add(v); }
    static int parseHm(String s) {
        if (s == null || !s.matches("\\d{1,2}:\\d{2}")) return -1;
        int h = Integer.parseInt(s.substring(0, s.indexOf(':'))), m = Integer.parseInt(s.substring(s.indexOf(':') + 1));
        return (h > 23 || m > 59) ? -1 : h * 60 + m;
    }
    public static String itemsJson(List<Item> list) {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < list.size(); i++) {
            Item it = list.get(i);
            if (i > 0) b.append(',');
            b.append("{\"n\":").append(ShellCore.q(it.n)).append(",\"t\":\"").append(it.hm()).append("\",\"d\":").append(daysJson(it.d)).append('}');
        }
        return b.append(']').toString();
    }
    public static String itemsJson(ShellCore.Store st) { return itemsJson(items(st)); }
    static String daysJson(List<Integer> d) {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < d.size(); i++) { if (i > 0) b.append(','); b.append(d.get(i)); }
        return b.append(']').toString();
    }
    public static boolean full(ShellCore.Store st) { return items(st).size() >= MAX; }

    // ───────── 초안(팝업에서 고르는 중) ─────────
    @SuppressWarnings("unchecked")
    public static Draft draft(ShellCore.Store st) {
        Draft w = new Draft();
        try {
            Object o = ScreenCore.parse(st.get(K_DRAFT, "{}"));
            if (!(o instanceof Map)) return w;
            Map<String, Object> m = (Map<String, Object>) o;
            if (m.get("i") instanceof Number) { int i = ((Number) m.get("i")).intValue(); w.i = (i >= -1 && i < MAX) ? i : -1; }
            w.n = cleanName(m.get("n") instanceof String ? (String) m.get("n") : "");
            w.pm = "pm".equals(m.get("ap"));
            if (m.get("h") instanceof Number) { int h = ((Number) m.get("h")).intValue(); if (h >= 1 && h <= 12) w.h = h; }
            if (m.get("m") instanceof Number) { int mi = ((Number) m.get("m")).intValue(); if (mi >= 0 && mi <= 59) w.m = mi; }
            if (m.get("d") instanceof List) for (Object dv : (List<Object>) m.get("d")) if (dv instanceof Number) addDay(w.d, ((Number) dv).intValue());
            java.util.Collections.sort(w.d);
        } catch (ScreenCore.ParseError e) { return new Draft(); }
        return w;
    }
    static void putDraft(ShellCore.Store st, Draft w) { st.put(K_DRAFT, draftJson(w)); }
    public static String draftJson(Draft w) {
        return "{\"i\":" + w.i + ",\"n\":" + ShellCore.q(w.n) + ",\"ap\":\"" + (w.pm ? "pm" : "am") + "\",\"h\":" + w.h + ",\"m\":" + w.m + ",\"d\":" + daysJson(w.d) + "}";
    }
    public static String draftJson(ShellCore.Store st) { return draftJson(draft(st)); }

    /** 팝업을 연다: idx = -1 새로 · 0~ 그 항목 수정. 못 열면(가득 참 · 없는 번호) false. */
    public static boolean begin(ShellCore.Store st, int idx) {
        Draft w = new Draft();
        if (idx < 0) { if (full(st)) return false; }
        else {
            List<Item> l = items(st);
            if (idx >= l.size()) return false;
            Item it = l.get(idx);
            w.i = idx; w.n = it.n; w.m = it.min % 60; int h24 = it.min / 60; w.pm = h24 >= 12; w.h = (h24 % 12) == 0 ? 12 : (h24 % 12); w.d.addAll(it.d);
        }
        putDraft(st, w);
        return true;
    }

    /** 엔진 팝업 화면(wl)에 보내는 기기 사실. */
    public static String pageFacts(ShellCore.Store st) { return "{\"pf\":{\"pop\":true,\"wd\":" + draftJson(st) + "}}"; }

    // ───────── 눌림 ─────────
    /** 설정 첫 화면의 눌림이 이 카드의 것인가(스위치 wleft · 추가 · 수정). */
    public static boolean owns(String a, String v, String key) {
        if ("set".equals(a)) return "wleft".equals(key);
        return "call".equals(a) && v != null && ("wl.add".equals(v) || v.startsWith("wl.edit."));
    }
    /** 설정 첫 화면의 눌림: 스위치 → R_TOGGLE(저장 · 위젯에 알릴 것) / [+ 추가] · 항목 → R_OPEN(팝업 열기) · 가득 차서 못 열면 R_FULL. */
    public static int mainAct(ShellCore.Store st, String a, String v, String key, boolean on) {
        if ("set".equals(a) && "wleft".equals(key)) { st.put(GwCore.K_LEFT, on ? "1" : "0"); return R_TOGGLE; }
        if (!"call".equals(a) || v == null) return R_NONE;
        if ("wl.add".equals(v)) return begin(st, -1) ? R_OPEN : R_FULL;
        if (v.startsWith("wl.edit.")) { int i = num(v, 8); return i >= 0 && begin(st, i) ? R_OPEN : R_NONE; }
        return R_NONE;
    }
    /** 팝업의 눌림. nameField = 이름 입력칸의 지금 글(없으면 null) — 눌릴 때마다 초안에 먼저 옮긴다. */
    public static int act(ShellCore.Store st, String v, String nameField) {
        if (v == null || !v.startsWith("wl.")) return R_NONE;
        Draft w = draft(st);
        if (nameField != null) w.n = cleanName(nameField);
        if ("wl.cancel".equals(v)) { st.put(K_DRAFT, "{}"); return R_CLOSE; }
        if ("wl.save".equals(v)) {
            List<Item> l = items(st);
            Item it = new Item();
            it.n = w.n.length() == 0 ? "일정" : w.n; it.min = w.min24(); it.d.addAll(w.d);
            if (w.i >= 0 && w.i < l.size()) l.set(w.i, it);
            else if (l.size() < MAX) l.add(it);
            else return R_FULL;
            st.put(K_ITEMS, itemsJson(l)); st.put(K_DRAFT, "{}");
            return R_SAVED;
        }
        if ("wl.del".equals(v)) {
            List<Item> l = items(st);
            if (w.i >= 0 && w.i < l.size()) { l.remove(w.i); st.put(K_ITEMS, itemsJson(l)); }
            st.put(K_DRAFT, "{}");
            return R_SAVED;
        }
        int r = R_RENDER;
        if (v.startsWith("wl.day.")) {
            int d = num(v, 7);
            if (d < 0 || d > 6) return R_NONE;
            if (w.d.contains(d)) w.d.remove(Integer.valueOf(d)); else w.d.add(d);
        } else if ("wl.preset.weekday".equals(v)) { w.d.clear(); for (int d = 1; d <= 5; d++) w.d.add(d); }
        else if ("wl.preset.weekend".equals(v)) { w.d.clear(); w.d.add(0); w.d.add(6); }
        else if ("wl.preset.all".equals(v)) { w.d.clear(); for (int d = 0; d <= 6; d++) w.d.add(d); }
        else if ("wl.ap.am".equals(v)) w.pm = false;
        else if ("wl.ap.pm".equals(v)) w.pm = true;
        else if (v.startsWith("wl.h.")) { int h = num(v, 5); if (h < 1 || h > 12) return R_NONE; w.h = h; }
        else if ("wl.m.dn".equals(v)) w.m = (w.m + 59) % 60;
        else if ("wl.m.up".equals(v)) w.m = (w.m + 1) % 60;
        else if (v.startsWith("wl.m.")) { int m = num(v, 5); if (m < 0 || m > 55 || m % 5 != 0) return R_NONE; w.m = m; }
        else return R_NONE;
        java.util.Collections.sort(w.d);
        putDraft(st, w);
        return r;
    }
    static int num(String v, int from) {
        try { return Integer.parseInt(v.substring(from)); } catch (RuntimeException e) { return -1; }
    }
}
