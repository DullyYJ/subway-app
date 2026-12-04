package com.dullyyj.subway;

import java.util.Locale;

/**
 * 캐릭터 시계 위젯의 '남은 시간' 글 (2026-12-04 s485) — 순수 자바(안드로이드 클래스를 쓰지 않는다, JVM 에서 시험한다).
 *
 * ★ 원칙(YJ): "모든 계산은 엔진이, 앱은 그림만." 어느 요일에 몇 시가 출근·퇴근인지(밤샘 근무 · 쉬는 날 포함)는 엔진
 *   POST /commute-alarm {op:'wscene', left:true} 의 lt 목록(engine/commute-alarm.js cmWidgetLeft)이 앞으로 14일치로 정한다.
 *   여기는 그 목록에서 '지금 분 다음에 오는 첫 시각'을 골라 그 종류(퇴근이면 "퇴근까지" · 출근이면 "출근까지")와 남은 분을 글로 적을 뿐이다 —
 *   요일 · 시각 규칙은 이 파일에 없다(위젯은 통신이 없어도 돌아야 하므로 받아 둔 목록에서 빼기만 한다).
 * 시계(TextClock HH:mm)가 분 단위로 보여 주므로 남은 시간도 '지금 분'(초는 버림) 기준 — 시계가 17:59 일 때 퇴근 18:30 이면 31분.
 */
public final class WidgetLeft {
    private WidgetLeft() { }

    /** 목록 한 칸: kind = "morn"(출근) · "eve"(퇴근) · "c"(내가 만든 알림 — name 이 이름), at = 그 시각(ms). */
    public static final class Ev {
        public final String kind, name; public final long at;
        public Ev(String kind, long at) { this(kind, at, ""); }
        public Ev(String kind, long at, String name) { this.kind = kind; this.at = at; this.name = name == null ? "" : name; }
    }

    /** 결과: 어느 쪽까지인가(퇴근이면 true) · 남은 분. */
    public static final class Res {
        public final boolean toEve; public final long minutes; public final String label;
        Res(boolean toEve, long minutes) { this(toEve, minutes, toEve ? "퇴근까지" : "출근까지"); }
        Res(boolean toEve, long minutes, String label) { this.toEve = toEve; this.minutes = minutes; this.label = label; }
        public long hours() { return minutes / 60L; }
        public int mins() { return (int) (minutes % 60L); }
        /** "00시간00분" */
        public String span() { return String.format(Locale.ROOT, "%02d시간%02d분", hours(), mins()); }
        /** "퇴근까지 00시간00분" (가로형 한 줄) */
        public String line() { return label + " " + span(); }
        /** "퇴근까지\n00시간00분" (세로형 두 줄) */
        public String lines() { return label + "\n" + span(); }
    }

    /** now(ms) 다음에 오는 첫 시각까지. 목록이 비었거나 다 지났으면 null(글을 숨긴다). 목록은 앞에서부터 시각이 늦어지는 순서 — 순서를 믿지 않고 가장 이른 것을 고른다. */
    public static Res next(long nowMs, java.util.List<Ev> list) {
        if (list == null) return null;
        long now = (nowMs / 60000L) * 60000L;                         // 분 아래는 버린다(시계와 같게)
        Ev best = null;
        for (Ev e : list) if (e.at > now && (best == null || e.at < best.at)) best = e;
        if (best == null) return null;
        if ("c".equals(best.kind)) return new Res(false, (best.at - now) / 60000L, (best.name.length() == 0 ? "일정" : best.name) + "까지");     // s486: 내 알림은 '이름까지'
        return new Res("eve".equals(best.kind), (best.at - now) / 60000L);
    }
}
