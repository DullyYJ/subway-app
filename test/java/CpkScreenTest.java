package com.dullyyj.subway;

import java.io.BufferedReader;
import java.io.FileInputStream;
import java.io.InputStreamReader;

/** s492: ① 길동무 패밀리 줄은 설정 첫 화면에만 끼운다(하위 화면 · 팝업 info.page 에는 안 끼운다) ② 출퇴근 장소 팝업 지도(pk)가 고르는 지도로 읽힌다.
 *  사용: java CpkScreenTest <파일: 1줄 설정 첫 화면 JSON · 2줄 cpk 팝업 JSON> → "MAIN 끼우기전 끼운뒤" · "CPK 끼우기전 끼운뒤 pk on act" */
public class CpkScreenTest {
    public static void main(String[] a) throws Exception {
        BufferedReader r = new BufferedReader(new InputStreamReader(new FileInputStream(a[0]), "UTF-8"));
        String main = r.readLine(), cpk = r.readLine();
        String row = "[{\"t\":\"panel\",\"pad\":[16,12,16,0],\"kids\":[{\"t\":\"navrow\",\"title\":\"길동무 패밀리 연결\",\"sub\":\"x\",\"act\":{\"a\":\"call\",\"v\":\"kl.open\"}}]}]";
        ScreenCore.settingsExtra = "";
        int m0 = ScreenCore.load(main).body.size(), c0 = ScreenCore.load(cpk).body.size();
        ScreenCore.settingsExtra = row;
        int m1 = ScreenCore.load(main).body.size();
        ScreenCore.Screen cs = ScreenCore.load(cpk);
        int c1 = cs.body.size();
        ScreenCore.settingsExtra = "";
        ScreenCore.Node map = find(cs.body);
        System.out.println("MAIN " + m0 + " " + m1);
        System.out.println("CPK " + c0 + " " + c1 + " " + (map != null && map.pk) + " " + (map != null && map.on) + " " + (map != null && map.act != null ? map.act.v : "-"));
    }
    static ScreenCore.Node find(java.util.List<ScreenCore.Node> l) {
        for (ScreenCore.Node n : l) { if ("tmap".equals(n.t)) return n; ScreenCore.Node k = find(n.kids); if (k != null) return k; }
        return null;
    }
}
