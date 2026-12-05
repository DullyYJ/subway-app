package com.dullyyj.subway;

/** PrepCore(출퇴근 준비 구역 판정) 시험 — s490. 실행: java -cp … com.dullyyj.subway.PrepJvmTest */
public final class PrepJvmTest {
    static int ok = 0, bad = 0;
    static void eq(String name, Object got, Object want) {
        if (String.valueOf(got).equals(String.valueOf(want))) { ok++; System.out.println("ok " + name); }
        else { bad++; System.out.println("FAIL " + name + " got=" + got + " want=" + want); }
    }
    static void tr(String name, boolean c) { eq(name, c, true); }

    static final class Mem implements ShellCore.Store {
        final java.util.Map<String, String> m = new java.util.HashMap<String, String>();
        @Override public String get(String k, String d) { String v = m.get(k); return v == null ? d : v; }
        @Override public void put(String k, String v) { m.put(k, v); }
    }
    /** 중심에서 북쪽으로 dm 미터 떨어진 위도. */
    static double north(double lat, double dm) { return lat + dm / 111194.92664455873; }

    public static void main(String[] a) {
        final double LA = 37.5704, LO = 126.9768;                     // 출발지(광화문)
        final long T0 = 1_800_000_000_000L, M = 60000L;

        // 거리
        tr("hav 1km", Math.abs(PrepCore.hav(LA, LO, north(LA, 1000), LO) - 1000) < 0.5);
        tr("hav 0", PrepCore.hav(LA, LO, LA, LO) < 1e-6);

        // 반경 경계 ±1m (안 = 거리 ≤ 반경) · 들어올 때
        PrepCore.St s = PrepCore.arm("morn", "광화문", LA, LO, 200, T0);
        eq("arm exp = +90분", s.exp - s.t0, 90 * M);
        eq("첫 점(밖 201m) → 방향만 정함", PrepCore.onFix(s, north(LA, 201), LO, 10f, T0 + M), PrepCore.R_WAIT);
        eq("밖이면 들어올 때", s.mode, PrepCore.MODE_ENTER);
        eq("201m 는 밖", PrepCore.onFix(s, north(LA, 201), LO, 10f, T0 + 2 * M), PrepCore.R_WAIT);
        eq("hits 0", s.hits, 0);
        eq("199m 안 1번째", PrepCore.onFix(s, north(LA, 199), LO, 10f, T0 + 3 * M), PrepCore.R_WAIT);
        eq("199m 안 2번째 → 확정", PrepCore.onFix(s, north(LA, 199), LO, 10f, T0 + 4 * M), PrepCore.R_FIRE);

        // 정확도 필터(반경 절반 초과는 뺌 · 연속 횟수는 그대로) · 연속 2회 규칙(밖 점이 끼면 다시)
        s = PrepCore.arm("morn", "광화문", LA, LO, 200, T0);
        PrepCore.onFix(s, north(LA, 800), LO, 20f, T0 + M);
        eq("안 1번째", PrepCore.onFix(s, north(LA, 50), LO, 20f, T0 + 2 * M), PrepCore.R_WAIT);
        eq("정확도 101m(>100) 는 뺀다", PrepCore.onFix(s, north(LA, 50), LO, 101f, T0 + 3 * M), PrepCore.R_SKIP);
        eq("빼도 연속 횟수 유지", s.hits, 1);
        eq("정확도 100m 는 쓴다 → 확정", PrepCore.onFix(s, north(LA, 50), LO, 100f, T0 + 4 * M), PrepCore.R_FIRE);
        s = PrepCore.arm("morn", "광화문", LA, LO, 200, T0);
        PrepCore.onFix(s, north(LA, 800), LO, 20f, T0 + M);
        PrepCore.onFix(s, north(LA, 50), LO, 20f, T0 + 2 * M);
        eq("밖 점이 끼면 처음부터", PrepCore.onFix(s, north(LA, 400), LO, 20f, T0 + 3 * M), PrepCore.R_WAIT);
        eq("hits 0 으로", s.hits, 0);
        eq("다시 안 1번째는 아직", PrepCore.onFix(s, north(LA, 50), LO, 20f, T0 + 4 * M), PrepCore.R_WAIT);

        // 나갈 때(누를 때 안)
        s = PrepCore.arm("eve", "회사", LA, LO, 200, T0);
        eq("첫 점(안 200m) → 방향", PrepCore.onFix(s, north(LA, 200), LO, 10f, T0 + M), PrepCore.R_WAIT);
        eq("안이면 나갈 때", s.mode, PrepCore.MODE_EXIT);
        eq("아직 안(200m=경계 안)", PrepCore.onFix(s, north(LA, 200), LO, 10f, T0 + 2 * M), PrepCore.R_WAIT);
        eq("밖 201m 1번째", PrepCore.onFix(s, north(LA, 201), LO, 10f, T0 + 3 * M), PrepCore.R_WAIT);
        eq("밖 2번째 → 확정", PrepCore.onFix(s, north(LA, 260), LO, 10f, T0 + 4 * M), PrepCore.R_FIRE);
        eq("나갈 때 대기 글", PrepCore.waitText(s), "회사에서 출발하면 경로를 알려드려요");
        eq("퇴근 제목", PrepCore.title(s), "퇴근 준비 중");

        // 만료
        s = PrepCore.arm("morn", "광화문", LA, LO, 200, T0);
        eq("89분 59초는 아직", PrepCore.onFix(s, north(LA, 900), LO, 10f, T0 + 90 * M - 1000), PrepCore.R_WAIT);
        eq("90분 → 만료", PrepCore.onFix(s, north(LA, 50), LO, 10f, T0 + 90 * M), PrepCore.R_EXPIRE);
        tr("expired()", PrepCore.expired(s, T0 + 90 * M) && !PrepCore.expired(s, T0 + 90 * M - 1));

        // 간격 · 정밀도
        eq("모름 15초", PrepCore.nextIntervalMs(-1), 15000L);
        eq("2001m 60초", PrepCore.nextIntervalMs(2001), 60000L);
        eq("2000m 15초", PrepCore.nextIntervalMs(2000), 15000L);
        eq("501m 15초", PrepCore.nextIntervalMs(501), 15000L);
        eq("500m 10초", PrepCore.nextIntervalMs(500), 10000L);
        tr("500m 안 고정밀", PrepCore.highAcc(500) && PrepCore.highAcc(0) && !PrepCore.highAcc(501) && !PrepCore.highAcc(-1));

        // 대기 알림 글
        eq("거리 540m", PrepCore.waitText("서울역", 543), "서울역까지 540m · 가까워지면 경로를 알려드려요");
        eq("거리 1.2km", PrepCore.waitText("서울역", 1234), "서울역까지 1.2km · 가까워지면 경로를 알려드려요");
        eq("거리 3m → 10m", PrepCore.waitText("서울역", 3), "서울역까지 10m · 가까워지면 경로를 알려드려요");
        eq("이름 없으면 출발지", PrepCore.waitText("", 300), "출발지까지 300m · 가까워지면 경로를 알려드려요");
        s = PrepCore.arm("morn", "광화문", LA, LO, 200, T0);
        eq("첫 점 전", PrepCore.waitText(s), "위치를 확인하고 있어요 · 광화문 기준으로 경로를 알려드려요");
        eq("출근 제목", PrepCore.title(s), "출근 준비 중");

        // 저장 · 복원
        s = PrepCore.arm("eve", "강남 \"본사\"", LA, LO, 300, T0);
        PrepCore.onFix(s, north(LA, 900), LO, 10f, T0 + M);
        PrepCore.onFix(s, north(LA, 100), LO, 10f, T0 + 2 * M);
        PrepCore.St r = PrepCore.load(PrepCore.save(s));
        tr("복원됨", r != null);
        eq("복원 kind", r.kind, "eve");
        eq("복원 이름(따옴표)", r.name, "강남 \"본사\"");
        eq("복원 반경", r.rad, 300);
        eq("복원 방향", r.mode, PrepCore.MODE_ENTER);
        eq("복원 연속", r.hits, 1);
        eq("복원 만료", r.exp, T0 + 90 * M);
        tr("복원 좌표", Math.abs(r.lat - LA) < 1e-9 && Math.abs(r.lng - LO) < 1e-9);
        eq("복원 뒤 이어서 확정", PrepCore.onFix(r, north(LA, 100), LO, 10f, T0 + 3 * M), PrepCore.R_FIRE);
        eq("깨진 저장값", PrepCore.load("{\"k\":\"morn\"}"), null);
        eq("빈 저장값", PrepCore.load(""), null);

        // cm_rad 기본값 · 범위
        Mem st = new Mem();
        eq("cm_rad 키", CmCore.K_RAD, "cm_rad");
        eq("기본 200", CmCore.rad(st), 200);
        st.put(CmCore.K_RAD, "300"); eq("300", CmCore.rad(st), 300);
        st.put(CmCore.K_RAD, "50"); eq("너무 작으면 기본", CmCore.rad(st), 200);
        st.put(CmCore.K_RAD, "x"); eq("숫자 아니면 기본", CmCore.rad(st), 200);
        eq("반경 0 → 기본", PrepCore.arm("morn", "", LA, LO, 0, T0).rad, 200);

        // 출발지 · 도착지(엔진 cbPair 와 같은 규칙)
        Mem p = new Mem();
        eq("비면 출발지 없음", PrepCore.originName(p, "morn"), "");
        p.put("cm_from", "검단"); p.put("cm_to", "광화문");
        eq("출근 출발 = from", PrepCore.originName(p, "morn"), "검단");
        eq("출근 도착 = to", PrepCore.destName(p, "morn"), "광화문");
        eq("퇴근 출발 = to(따로 안 정함)", PrepCore.originName(p, "eve"), "광화문");
        eq("퇴근 도착 = from", PrepCore.destName(p, "eve"), "검단");
        p.put("cm_eto", "헬스장");
        eq("퇴근 도착만 따로 → 출발은 to", PrepCore.originName(p, "eve"), "광화문");
        eq("퇴근 도착 = eTo", PrepCore.destName(p, "eve"), "헬스장");
        p.put("cm_efrom", "을지로");
        eq("퇴근 출발 = eFrom", PrepCore.originName(p, "eve"), "을지로");
        p.put("cm_from", "");
        eq("출근 출발을 비움(현재 위치 기준)", PrepCore.originName(p, "morn"), "");

        System.out.println(bad == 0 ? "ALL OK " + ok : "FAILED " + bad);
        System.exit(bad == 0 ? 0 : 1);
    }
}
