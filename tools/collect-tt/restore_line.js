// 한 노선의 시각표 기록만 옛 번들의 것으로 되돌린다 (2026-12-20, 신분당선 방향 사고 복구용 · 다른 노선은 그대로).
// 사용: node tools/collect-tt/restore_line.js --cur <현재.json> --old <옛.json> --line 신분당선 --out <최종.json> [--ver <새 버전>]
const fs = require('fs');
const a = process.argv.slice(2), o = {};
for (let i = 0; i < a.length; i += 2) o[a[i].replace(/^--/, '')] = a[i + 1];
if (!o.cur || !o.old || !o.line || !o.out) { console.error('--cur --old --line --out 필요'); process.exit(2); }
const cur = JSON.parse(fs.readFileSync(o.cur, 'utf8')), old = JSON.parse(fs.readFileSync(o.old, 'utf8'));
const L = o.line, isL = k => k.split('|')[0] === L;
const CT = cur.data._REAL_TT, OT = old.data._REAL_TT;
const oldKeys = Object.keys(OT).filter(isL);
if (!oldKeys.length) { console.error('옛 번들에 ' + L + ' 기록이 없다'); process.exit(1); }
const before = Object.keys(CT).filter(isL).length;
for (const k of Object.keys(CT)) if (isL(k)) delete CT[k];
for (const k of oldKeys) CT[k] = OT[k];
cur.data._TT_ORIENT = cur.data._TT_ORIENT || {};
if (old.data._TT_ORIENT && old.data._TT_ORIENT[L]) cur.data._TT_ORIENT[L] = old.data._TT_ORIENT[L]; else delete cur.data._TT_ORIENT[L];
// 확인: 되돌린 노선의 모든 역에 평일 상·하 중 기록이 있는 방향 수가 옛 번들과 같아야 한다
let dirsOld = 0, dirsNew = 0;
for (const k of oldKeys) { dirsOld += Object.keys((OT[k] || {}).D || {}).length; dirsNew += Object.keys((CT[k] || {}).D || {}).length; }
if (dirsOld !== dirsNew) { console.error('검증 실패: 방향 수 ' + dirsOld + ' != ' + dirsNew); process.exit(1); }
const v0 = cur.version;
cur.version = o.ver || (v0 + '.restore-' + L);
if (!(cur.version > v0)) { console.error('새 버전이 옛 버전보다 사전순으로 커야 한다: ' + cur.version + ' <= ' + v0); process.exit(1); }
fs.writeFileSync(o.out, JSON.stringify(cur));
console.log(L + ' 역 ' + before + ' → ' + oldKeys.length + ' (옛 번들 ' + old.version + ') · 버전 ' + v0 + ' → ' + cur.version);
