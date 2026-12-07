// s500 시험 — 꼭 거칠 환승역(via). 사용: node test/via_station.test.mjs [엔진.js]
//   (YJ: "출퇴근 경로설정 시 중간에 + 버튼으로 어느 역에서 환승할지 — 아라역으로 가고 싶은데 앱은 종종 계양역을 추천")
//   · G.__via 가 있으면 그 역을 지나는 경로만 도착으로 인정한다 · 못 찾으면 거치지 않는 경로(viaMiss) · via 가 없으면 예전과 같다 · viaEnforce 는 최단/최소환승 자리를 거치는 경로로.
import fs from 'fs'; import os from 'os'; import path from 'path'; import assert from 'assert';
console.warn = () => {};
const file = process.argv[2] || new URL('../engine/route-v2-worker.ascii.js', import.meta.url).pathname;
const src = fs.readFileSync(file, 'utf8'); const i = src.lastIndexOf('export {');
const tmp = path.join(os.tmpdir(), 'via_' + process.pid + '.mjs');
fs.writeFileSync(tmp, src.slice(0, i) + 'export { addBus, dijkstra, buildSubway, SUBWAY_BUNDLE, subOffSet, subNextFirst, _nowMinKST, viaNodes, viaEnforce };\n');
const M = await import(tmp); fs.unlinkSync(tmp);
const G0 = M.buildSubway(M.SUBWAY_BUNDLE);
const stn = (nm) => { for (const id in G0.ST) if (G0.ST[id].n === nm && G0.ST[id].y != null) return G0.ST[id]; throw new Error('역 없음 ' + nm); };
function mkG() {
  const baseMs = Date.UTC(2026, 11, 7, 0, 30);      // 평일 09:30 KST
  const G = { adj: Object.create(null), ST: G0.ST, LN: G0.LN, _weekend: false, _baseMs: baseMs, _baseCustom: true };
  const nk = M._nowMinKST(baseMs); G.subOff = M.subOffSet(G.LN, nk, false); G.subFirst = M.subNextFirst(G.LN, nk, false);
  for (const k in G0.adj) G.adj[k] = G0.adj[k].slice();
  const r = M.addBus(G, [], M.SUBWAY_BUNDLE); G._allowBus = null;
  return { G, bc: r.busCoord || {}, bn: r.busNm || {} };
}
const names = (r) => r.legs.filter((l) => l.mode === 'subway').map((l) => l.from + '>' + l.to).join(' / ');
const visits = (r, nm) => r.legs.some((l) => l.mode === 'subway' && (l.from === nm || l.to === nm || (l.stopList || []).some((s) => (s.name || s) === nm)));
const A = stn('서울역'), B = stn('강남');
{
  const { G, bc, bn } = mkG();
  const base = M.dijkstra(G, bc, bn, A.y, A.x, B.y, B.x, 'minTime');
  assert.ok(base && !base.via && !base.viaMiss, '거칠 역이 없으면 예전 그대로');
  assert.ok(!visits(base, '왕십리'), '평소 최단(서울역→강남)은 왕십리를 안 거친다: ' + names(base));
  G.__via = M.viaNodes(G, '왕십리역');
  assert.ok(G.__via && G.__via.size >= 2, '왕십리(여러 노선) 노드를 모두 묶는다');
  const v = M.dijkstra(G, bc, bn, A.y, A.x, B.y, B.x, 'minTime');
  assert.ok(v && v.via === true && visits(v, '왕십리'), '왕십리를 거친다: ' + names(v));
  assert.ok(v.totalMin >= base.totalMin, '돌아가니 같거나 더 걸린다');
  const s = M.dijkstra(G, bc, bn, A.y, A.x, B.y, B.x, 'minTime', { mustSubway: true });
  assert.ok(s && s.via === true && visits(s, '왕십리'), '지하철 탭 후보도 거친다');
  G.__via = M.viaNodes(G, '없는역이름');
  assert.strictEqual(G.__via, null, '모르는 역 이름이면 null');
  G.__via = new Set(['S|__nope__']);
  const miss = M.dijkstra(G, bc, bn, A.y, A.x, B.y, B.x, 'minTime');
  assert.ok(miss && miss.viaMiss === true && !miss.via && miss.totalMin === base.totalMin, '거칠 수 없으면 평소 경로를 viaMiss 로');
  G.__via = null;
}
{
  const r = (t, x, via) => ({ totalMin: t, transfers: x, via: via || void 0, legs: [] });
  const out = { minTime: r(40, 1), minTransfer: r(45, 0), minWalk: r(50, 2, true), subway: r(48, 1, true), bus: r(35, 0) };
  assert.strictEqual(M.viaEnforce(out), true);
  assert.ok(out.minTime.via && out.minTime.totalMin === 48 && out.minTransfer.via && out.minTransfer.transfers === 1, JSON.stringify(out));
  const none = { minTime: r(40, 1), minTransfer: r(45, 0) };
  assert.strictEqual(M.viaEnforce(none), false); assert.strictEqual(none.minTime.totalMin, 40, '거치는 경로가 없으면 그대로');
}
console.log('via_station ok');
