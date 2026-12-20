// 방향 안전장치 (2026-12-20) — 2026-12-04 갱신에서 신분당선 상행이 통째로 빠지고 그 열차가 하행에 섞였는데,
// 기존 안전장치(역 수·평일 '총' 편수·방향 검증)는 상+하 합계가 그대로라 통과시켰다.
// 옛 기록에 평일 상·하가 모두 있던 역(각 20편 이상) 중, 새 기록에서 한 방향이 사라졌거나 한 방향 편수가 1.6배를 넘게 늘어난 역이
// 30% 를 넘으면 그 노선을 거부한다(이유 문자열 반환, 통과면 null).
function dirCount(r, day, k) { return r && r[day] && Array.isArray(r[day][k]) ? r[day][k].length : 0; }
function check(OT, NT, keys) {
  let cmp = 0, bad = 0; const ex = [];
  for (const k of keys) {
    const o = OT[k]; if (!o) continue;
    const ou = dirCount(o, 'D', '상'), od = dirCount(o, 'D', '하');
    if (ou < 20 || od < 20) continue;
    cmp++;
    const n = NT[k], nu = dirCount(n, 'D', '상'), nd = dirCount(n, 'D', '하');
    if (!n) continue;                       // 새 자료에 없는 역은 옛 기록을 유지하므로 여기서 따지지 않는다
    if (!nu || !nd || nu > 1.6 * ou || nd > 1.6 * od) { bad++; if (ex.length < 3) ex.push(k.split('|')[1] + '(상 ' + ou + '→' + nu + ', 하 ' + od + '→' + nd + ')'); }
  }
  if (cmp && bad > 0.3 * cmp) return '방향이 사라지거나 한 방향 편수가 1.6배 넘게 는 역 ' + bad + '/' + cmp + ' (예: ' + ex.join(', ') + ')';
  return null;
}
module.exports = { check };
