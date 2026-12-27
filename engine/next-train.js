// 길동무 — 지하철 '다음 열차' 엔진 (route-v2 Worker 에 붙여 넣는 순수 함수)
//
// ★ 원칙(YJ): "계산은 전부 엔진이 한다. 앱은 그리기만 한다."
//   예전에는 앱(www/index.html)이 시각표 데이터(_REAL_TT·_INCHEON_TT·_GIMPO_TT)를 들고 있다가
//   방향 판정(_ttSegDir)·다음 열차(_ttNextDepForSeg)·첫차/막차 판정(_metroNextTrainInfo)을 직접 계산했다.
//   그 계산을 앱 코드 그대로 이 파일로 옮겼다(2026-10-09). 결과가 앱의 옛 계산과 같은지는
//   test/next_train_parity.ui.test.js 가 브라우저의 옛 함수와 이 모듈을 수만 건 비교해서 확인한다.
//
// 데이터(DATA): { _REAL_TT, _GIMPO_TT, _INCHEON_TT, _BUILTIN_TT, LINE_SCHEDULE, _REAL_SEG, _TT_ORDER_HARD, STNORDER }
//   · 서울 1~9호선·김포골드라인·기점격자·실측 역간시간·역순서 = gildongmu-tt 번들(`/tt` 의 data)
//   · 인천 1·2호선(_INCHEON_TT)·지방 노선 역 순서(STNORDER) = 앱에 들어 있던 것 → engine/next-train-data.js
//   엔진이 번들을 어떻게 불러오는지는 Worker 쪽 연결부(handleFetch)가 맡는다.
//
// 앱에서 가져오지 않은 것: TAGO·원격 timetable.json 캐시(_tagoTTCache·_TT) — 앱에서도 실제로는 쓰이지 않던 경로.
// 앱과 다른 점: 날짜 구분(평일/휴일)과 기준 시각은 요청의 baseMs 에서 엔진이 정한다(앱은 기준시각 설정을 반영해 같은 값을 보냈다).
'use strict';

// 공휴일은 engine/holidays.js(holIs) 가 단일 출처다 — KV 로 자동 갱신되고, 자료가 없는 해는 양력 고정 공휴일만 인정한다.

// 기준 시각(ms) → KST 기준 { nowMin(0~1439), isHol(주말·공휴일), dayCode('DAY'|'SAT'|'SUN') }
function ntDayInfo(baseMs) {
  var d = new Date(baseMs + 9 * 3600000);
  var dow = d.getUTCDay();
  var hol = (typeof holIs === 'function') ? holIs(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) : false;
  return {
    nowMin: d.getUTCHours() * 60 + d.getUTCMinutes(),
    isHol: dow === 0 || dow === 6 || hol,
    dayCode: hol ? 'SUN' : (dow === 0 ? 'SUN' : (dow === 6 ? 'SAT' : 'DAY'))
  };
}

// s469: clock times 00:00-02:59 belong to the previous night's service. Timetable columns continue past midnight as 1440+ (24:xx, 25:xx),
//   so for those hours use the previous day's day-type and add 1440 to the minute (otherwise a 00:40 search saw no train until the 05:xx first train).
var NT_SVC_TAIL_MIN = 180;
function ntSvcDayInfo(baseMs) {
  var di = ntDayInfo(baseMs);
  if (di.nowMin >= NT_SVC_TAIL_MIN) return di;
  var p = ntDayInfo(baseMs - 86400000);
  return { nowMin: di.nowMin + 1440, isHol: p.isHol, dayCode: p.dayCode };
}

function ntCreate(DATA) {
  var window = {};   // 앱 코드가 캐시를 window 에 두던 것을 그대로 쓰기 위한 지역 객체
  var _REAL_TT = DATA._REAL_TT || {}, _GIMPO_TT = DATA._GIMPO_TT || {}, _INCHEON_TT = DATA._INCHEON_TT || {};
  var _BUILTIN_TT = DATA._BUILTIN_TT || {}, LINE_SCHEDULE = DATA.LINE_SCHEDULE || {};
  var _TT_ORIENT = DATA._TT_ORIENT || {};     // 선형 노선의 방향 힌트 { 노선: { order:[역…], fwd:'상'|'하' } } — fwd = order 번호가 커지는 쪽으로 가는 열차의 시각표 키(TAGO·KRIC 자료로 정해 둔 것)
  var _REAL_SEG = DATA._REAL_SEG || {}, _TT_ORDER_HARD = DATA._TT_ORDER_HARD || {};
  var STNDB;   // 번들에 없는 지방 노선의 역 순서(앱의 STNDB 와 같은 순서): DATA.STNORDER = { 노선: [역…] }
  if (DATA.STNORDER) {
    STNDB = [];
    for (var _ln in DATA.STNORDER) for (var _si = 0; _si < DATA.STNORDER[_ln].length; _si++) STNDB.push({ line: _ln, name: DATA.STNORDER[_ln][_si] });
  }
  var _ctxHol = false, _ctxDay = 'DAY';   // 호출마다 정해진다(아래 공개 함수)

  // ── 실측 역간소요(_REAL_SEG) 강건 조회: 표기차 무시 + 라인무관 역쌍 폴백 ──
  function _rsNorm(x){ return String(x||'').replace(/\(.*?\)/g,'').replace(/역$/,'').replace(/\s+/g,'').trim(); }

  function _realSeg(lineName, a, b){
    if(typeof _REAL_SEG === 'undefined') return null;
    if(!window._RS_NORM){
      window._RS_NORM = {}; window._RS_PAIR = {};
      for(var k in _REAL_SEG){
        var pr = k.split('|'); if(pr.length!==3) continue;
        var L=_rsNorm(pr[0]), A=_rsNorm(pr[1]), B=_rsNorm(pr[2]);
        window._RS_NORM[L+'|'+A+'|'+B] = _REAL_SEG[k];
        window._RS_PAIR[A+'|'+B] = _REAL_SEG[k];   // 라인 무관 역쌍
      }
    }
    var na=_rsNorm(a), nb=_rsNorm(b);
    var v = window._RS_NORM[_rsNorm(lineName)+'|'+na+'|'+nb];   // 1) 라인+역쌍 정확
    if(v==null) v = window._RS_PAIR[na+'|'+nb];                 // 2) 라인무관 역쌍
    return (v==null ? null : v);
  }

  // 델타 디코딩: [첫값,차이,차이...] → [절대분,절대분...]
  function _rttDecode(arr){
    if(!arr || !arr.length) return [];
    var out=[arr[0]];
    for(var i=1;i<arr.length;i++) out.push(out[i-1]+arr[i]);
    return out;
  }

  // 요일별 기록 고르기: 평일 D / 휴일 W / (있으면) 토요일 S. S 는 TAGO 로 채운 노선에만 있다(서울 1~9호선 기록에는 없어 기존 동작 그대로).
  function _rttDay(rec, isHol){
    if(!isHol) return rec.D || rec.W;
    if(_ctxDay === 'SAT' && rec.S) return rec.S;
    return rec.W || rec.D;
  }
  var _TT_ALIAS = { '총신대입구': '이수', '이수': '총신대입구' };
  function _ttNm(n){ return String(n||'').replace(/\(.*?\)/g,'').replace(/역$/,'').replace(/\s+/g,'').trim(); }

  var _TT_SCHED_ALIAS = { '의정부선':'의정부경전철', '에버라인선':'용인경전철', '인천공항철도':'공항철도' };

  // ── 공식 시각표 시각배열(분) 조회: dk='상'|'하' ──
  function _ttOfficialTimes(lineName, stnNm, dk, isHol){
    var nm = _ttNm(stnNm);
    // ① 서울 1~9호선
    if(typeof _REAL_TT !== 'undefined' && _REAL_TT){
      var rec = _REAL_TT[lineName + '|' + nm];
      if(rec){
        var day = _rttDay(rec, isHol);
        if(day){
          var arr = day[dk] || null;
          if(arr && arr.length && typeof _rttDecode === 'function') return _rttDecode(arr);
        }
      }
    }
    // ② 인천1·2호선
    if(typeof _INCHEON_TT !== 'undefined' && _INCHEON_TT && _INCHEON_TT[lineName]){
      var sd = _INCHEON_TT[lineName][nm];
      if(sd){
        var t2 = sd[(isHol ? '휴일' : '평일') + dk];
        if(t2 && t2.length) return t2.slice();
      }
    }
    // ③ 김포골드라인 (상=김포공항방면)
    if(lineName === '김포골드라인' && typeof _GIMPO_TT !== 'undefined' && _GIMPO_TT[nm]){
      var g = _GIMPO_TT[nm];
      var br = (dk === '상') ? g.up : g.down;
      if(br){
        var lst = isHol ? br.hd : br.wd;
        if(lst && lst.length){
          return lst.map(function(x){ return (x[0] >= 24 ? (x[0]-24)*60 + x[1] + 1440 : x[0]*60 + x[1]); });
        }
      }
    }
    return null;
  }

  // 실제 시각표에서 기준시각 이후 다음 열차 (분) 조회
  function _realNextDep(lineName, stnName, dir, baseMin, isWeekend){
    if(typeof _REAL_TT==='undefined') return null;
    // 역명 정규화 (역 접미사 제거)
    var nm = stnName;
    if(nm.length>1 && nm.charAt(nm.length-1)==='역') nm = nm.slice(0,-1);
    var key = lineName + '|' + nm;
    var rec = _REAL_TT[key];
    if(!rec) return null;
    var day = _rttDay(rec, isWeekend);
    if(!day) return null;
    var dk = (dir==='상행'||dir==='상'||dir==='내선') ? '상' : '하';
    var arr = day[dk] || day['상'] || day['하'];
    if(!arr || !arr.length) return null;
    var times = _rttDecode(arr);
    // ★ 현재 시각 기준 가장 빠른 열차 (여유 제거)
    var minMin = baseMin;
    for(var i=0;i<times.length;i++){
      if(times[i] >= minMin) return times[i];
    }
    // 막차 지남 → 다음날 첫차
    return times[0] + 1440;
  }

  // ★ 역별 실제 첫차 시각(분) — _REAL_TT(실제) → _BUILTIN_TT(격자) 순
  function _realFirstDep(lineName, stnName, dir, isWeekend){
    var nm = stnName;
    if(nm.length>1 && nm.charAt(nm.length-1)==='역') nm = nm.slice(0,-1);
    // 1순위: 실제 시각표 (_REAL_TT) — 서울 1~9호선
    if(typeof _REAL_TT !== 'undefined'){
      var rec = _REAL_TT[lineName + '|' + nm];
      if(rec){
        var day = _rttDay(rec, isWeekend);
        if(day){
          var firsts = [];
          if(dir){
            var dk = (dir==='상행'||dir==='상'||dir==='내선') ? '상' : '하';
            if(day[dk] && day[dk].length) firsts.push(_rttDecode(day[dk])[0]);
          } else {
            ['상','하'].forEach(function(k){
              if(day[k] && day[k].length) firsts.push(_rttDecode(day[k])[0]);
            });
          }
          if(firsts.length) return Math.min.apply(null, firsts);
        }
      }
    }
    // 2순위: 내장 격자 (_BUILTIN_TT) — 31개 노선, 역 순서로 첫차 보정
    if(typeof _BUILTIN_TT !== 'undefined' && _BUILTIN_TT[lineName] && _BUILTIN_TT[lineName].length){
      var lineFirst = _BUILTIN_TT[lineName][0];  // 노선 첫차(기점)
      // ★ 역 순서만큼 첫차 지연 (기점에서 N번째 역 = 첫차 + 누적 운행시간)
      if(typeof STNDB !== 'undefined'){
        var lnStns = STNDB.filter(function(s){ return s.line === lineName; });
        var idx = lnStns.findIndex(function(s){ return s.name === nm || s.name === stnName; });
        if(idx > 0){
          // 평균 역간 2분 가정 → 기점에서 idx개 역만큼 지연
          // 방향 고려: 상행이면 종점 기준 역산
          var offset = idx * 2;  // 분
          if(dir === '상행' || dir === '상'){
            offset = (lnStns.length - 1 - idx) * 2;  // 반대 방향
          }
          return lineFirst + offset;
        }
      }
      return lineFirst;
    }
    // 3순위: LINE_SCHEDULE 폴백
    if(typeof LINE_SCHEDULE !== 'undefined' && LINE_SCHEDULE[lineName]){
      return timeToMin(LINE_SCHEDULE[lineName].first);
    }
    return null;
  }

  function timeToMin(t) {
    if(!t) return 0;
    var parts = t.split(':');
    return parseInt(parts[0]||0) * 60 + parseInt(parts[1]||0);
  }

  // ── 역별 첫차(분, 04:00 이후) ──
  function _ttFirst(lineName, stnNm, dk, isHol){
    var t = _ttOfficialTimes(lineName, stnNm, dk, isHol);
    if(!t || !t.length) return null;
    for(var i=0;i<t.length;i++){ if(t[i] >= 240) return t[i]; }
    return t[0];
  }

  // ── 공식 시각표 보유 여부 ──
  function _ttHasOfficial(lineName, stnNm, isHol){
    return !!(_ttOfficialTimes(lineName, stnNm, '상', isHol) || _ttOfficialTimes(lineName, stnNm, '하', isHol));
  }

  // ── 노선 역순서: _TT_ORDER_HARD → _REAL_SEG 인접체인 → STNDB 순 ──
  function _ttOrderOf(lineName){
    if(!window._TT_ORD_CACHE) window._TT_ORD_CACHE = {};
    if(window._TT_ORD_CACHE[lineName]) return window._TT_ORD_CACHE[lineName];
    var out = null;
    if(_TT_ORDER_HARD[lineName]) out = _TT_ORDER_HARD[lineName].map(_ttNm);
    if(!out && typeof _REAL_SEG !== 'undefined'){
      var adj = {};
      for(var k in _REAL_SEG){
        var p = k.split('|'); if(p.length !== 3 || p[0] !== lineName) continue;
        var a = _ttNm(p[1]), b = _ttNm(p[2]), w = _REAL_SEG[k] || 120;
        if(!adj[a]) adj[a] = {};
        if(!adj[b]) adj[b] = {};
        if(adj[a][b] == null || w < adj[a][b]) adj[a][b] = w;
        if(adj[b][a] == null || w < adj[b][a]) adj[b][a] = w;
      }
      var nodes = Object.keys(adj);
      if(nodes.length > 2){
        // 급행 스킵간선 등 잡음 제거: 매 단계 '역간시간이 가장 짧은 미방문 이웃'으로 전진
        var ends = nodes.filter(function(n){ return Object.keys(adj[n]).length === 1; });
        var starts = ends.length ? ends : [nodes[0]];
        var best = [];
        for(var si=0; si<starts.length && si<8; si++){
          var seen = {}, seq = [starts[si]], cur = starts[si], guard = 0;
          seen[cur] = 1;
          while(guard++ < 600){
            var nb = null, nv = Infinity;
            for(var c in adj[cur]){ if(!seen[c] && adj[cur][c] < nv){ nv = adj[cur][c]; nb = c; } }
            if(nb == null) break;
            seen[nb] = 1; seq.push(nb); cur = nb;
          }
          if(seq.length > best.length) best = seq;
        }
        if(best.length >= 3) out = best;
      }
    }
    if(!out && typeof STNDB !== 'undefined'){
      out = STNDB.filter(function(s){ return s.line === lineName; }).map(function(s){ return _ttNm(s.name); });
    }
    window._TT_ORD_CACHE[lineName] = out || [];
    return window._TT_ORD_CACHE[lineName];
  }

  // ── 노선 내 위치(기준 종점으로부터 누적 초) — 지선·급행간선 있어도 단조 ──
  function _ttPosOf(lineName){
    if(!window._TT_POS_CACHE) window._TT_POS_CACHE = {};
    if(window._TT_POS_CACHE[lineName]) return window._TT_POS_CACHE[lineName];
    var g = {};
    if(typeof _REAL_SEG !== 'undefined'){
      for(var k in _REAL_SEG){
        var p = k.split('|'); if(p.length !== 3 || p[0] !== lineName) continue;
        var a = _ttNm(p[1]), b = _ttNm(p[2]), w = _REAL_SEG[k] || 120;
        if(!g[a]) g[a] = {}; if(!g[b]) g[b] = {};
        if(g[a][b] == null || w < g[a][b]) g[a][b] = w;
        if(g[b][a] == null || w < g[b][a]) g[b][a] = w;
      }
    }
    var nodes = Object.keys(g), pos = null;
    if(nodes.length > 2){
      var dij = function(src){
        var d = {}, done = {}, i, n;
        for(i=0;i<nodes.length;i++) d[nodes[i]] = Infinity;
        d[src] = 0;
        for(i=0;i<nodes.length;i++){
          var u = null, bd = Infinity;
          for(n in d){ if(!done[n] && d[n] < bd){ bd = d[n]; u = n; } }
          if(u == null) break;
          done[u] = 1;
          for(var v in g[u]){ var nd = d[u] + g[u][v]; if(nd < d[v]) d[v] = nd; }
        }
        return d;
      };
      var d0 = dij(nodes[0]), far = nodes[0], bv = -1;
      for(var ni=0;ni<nodes.length;ni++){
        var nn = nodes[ni];
        if(d0[nn] < Infinity && d0[nn] > bv){ bv = d0[nn]; far = nn; }
      }
      pos = dij(far);
    }
    if(!pos && typeof STNDB !== 'undefined'){
      pos = {};
      STNDB.filter(function(s){ return s.line === lineName; })
           .forEach(function(s, i){ pos[_ttNm(s.name)] = i * 120; });
    }
    window._TT_POS_CACHE[lineName] = pos || {};
    return window._TT_POS_CACHE[lineName];
  }

  // ── 노선별 '위치 증가 방향'에 해당하는 시각표 키(상/하) 전역 투표 ──
  function _ttForwardKey(lineName, isHol){
    var ck = lineName + '|' + (isHol ? 'H' : 'D');
    if(!window._TT_FWD_CACHE) window._TT_FWD_CACHE = {};
    if(window._TT_FWD_CACHE[ck] !== undefined) return window._TT_FWD_CACHE[ck];
    var pos = _ttPosOf(lineName);
    var arr = Object.keys(pos).filter(function(n){ return isFinite(pos[n]); })
                              .sort(function(a,b){ return pos[a] - pos[b]; });
    var pick = null, pickSc = 0;
    ['상','하'].forEach(function(dk){
      var prev = null, sc = 0;
      for(var i=0;i<arr.length;i++){
        var f = _ttFirst(lineName, arr[i], dk, isHol);
        if(f == null) continue;
        if(prev != null) sc += (f > prev ? 1 : (f < prev ? -1 : 0));
        prev = f;
      }
      if(Math.abs(sc) > Math.abs(pickSc)){ pickSc = sc; pick = dk; }
    });
    var fwd = null;
    if(pick && pickSc !== 0) fwd = (pickSc > 0) ? pick : (pick === '상' ? '하' : '상');
    window._TT_FWD_CACHE[ck] = fwd;
    return fwd;
  }

  // ── 방향키 판정(핵심): 같은 열차가 A→B 순으로 나타나는 시각표 키를 상호상관으로 탐지
  //    A의 각 시각 +k 가 B에 존재하는 개수를 k=1..120 로 스캔 → 뚜렷한 피크가 있는 키가 A→B 방향
  function _ttXcorrKey(lineName, a, b, isHol){
    var ck = lineName + '|' + a + '|' + b + '|' + (isHol ? 'H' : 'D');
    if(!window._TT_XC_CACHE) window._TT_XC_CACHE = {};
    if(window._TT_XC_CACHE[ck] !== undefined) return window._TT_XC_CACHE[ck];
    var pick = null, pickSc = 0;
    ['상','하'].forEach(function(dk){
      var A = _ttOfficialTimes(lineName, a, dk, isHol);
      var B = _ttOfficialTimes(lineName, b, dk, isHol);
      if(!A || !B || A.length < 5 || B.length < 5) return;
      var set = {}, i, j, k;
      for(i=0;i<B.length;i++) set[B[i]] = 1;
      var counts = [];
      for(k=1;k<=120;k++){
        var c = 0;
        for(j=0;j<A.length;j++){ if(set[A[j] + k]) c++; }
        counts.push(c);
      }
      var mx = 0; for(i=0;i<counts.length;i++) if(counts[i] > mx) mx = counts[i];
      var srt = counts.slice().sort(function(x,y){ return x - y; });
      var med = srt[Math.floor(srt.length/2)];
      var sc = mx - med;
      if(sc > pickSc){ pickSc = sc; pick = dk; }
    });
    var out = (pick && pickSc >= 5) ? pick : null;
    window._TT_XC_CACHE[ck] = out;
    return out;
  }

  // ── 방향 판정: ① 노선위치 + 전역 방향키 ② 구간 첫차 증감 폴백 ③ 역순서 폴백 ──
  function _ttSegDir(lineName, stops, isHol){
    var names = [];
    for(var i=0;i<stops.length;i++){
      var n = _ttNm(stops[i].stationName || stops[i].name || '');
      if(n) names.push(n);
    }
    if(names.length < 2) return null;
    // ⓪ 방향 힌트(수집 자료에서 정한 노선 순서 + 번호가 커지는 쪽의 시각표 키) — 있는 노선은 상관 계산보다 우선한다(분 단위 시각이 겹쳐 흔들리는 일을 막는다)
    var _or = _TT_ORIENT[lineName];
    if(_or && _or.order && _or.fwd){
      if(!_or.idx){ _or.idx = {}; for(var oi=0; oi<_or.order.length; oi++) _or.idx[_ttNm(_or.order[oi])] = oi; }
      var _ia = _or.idx[names[0]], _ib = _or.idx[names[names.length-1]];
      if(_ia != null && _ib != null && _ia !== _ib){
        var _ok = (_ib > _ia) ? _or.fwd : (_or.fwd === '상' ? '하' : '상');
        return (_ok === '상') ? '상행' : '하행';
      }
    }
    // ① 상호상관(가장 신뢰도 높음)
    var _xk = _ttXcorrKey(lineName, names[0], names[names.length-1], isHol);
    if(!_xk && names.length > 2) _xk = _ttXcorrKey(lineName, names[0], names[1], isHol);
    if(_xk) return (_xk === '상') ? '상행' : '하행';
    // ② 노선 위치 + 전역 방향키
    var _pos = _ttPosOf(lineName), _fwd = _ttForwardKey(lineName, isHol);
    if(_fwd){
      var pa = _pos[names[0]], pb = _pos[names[names.length-1]];
      if(pa != null && pb != null && isFinite(pa) && isFinite(pb) && pa !== pb){
        var _key = (pb > pa) ? _fwd : (_fwd === '상' ? '하' : '상');
        return (_key === '상') ? '상행' : '하행';
      }
    }
    var best = null, bestSc = -999;
    ['상','하'].forEach(function(dk){
      var sc = 0, cnt = 0, prev = null;
      for(var i=0;i<names.length;i++){
        var f = _ttFirst(lineName, names[i], dk, isHol);
        if(f == null) continue;
        if(prev != null){ cnt++; sc += (f > prev ? 1 : (f < prev ? -1 : 0)); }
        prev = f;
      }
      if(cnt > 0 && sc > bestSc){ bestSc = sc; best = dk; }
    });
    if(best && bestSc > 0) return (best === '상') ? '상행' : '하행';
    // 폴백: 노선 순서 기반(기존 앱 규칙 = 순번 증가 시 '하행')
    var ord = _ttOrderOf(lineName);
    if(ord && ord.length > 1){
      var ia = ord.indexOf(names[0]), ib = ord.indexOf(names[names.length-1]);
      if(ia >= 0 && ib >= 0 && ia !== ib) return (ib > ia) ? '하행' : '상행';
    }
    return null;
  }

  // ── 미보유 노선: 기점격자 + 실측 역간시간 누적 오프셋 → 승차역 다음열차 ──
  // ★ 2026-09-03: 시각표 없는 역의 시각을 '이웃 역에서 평행 이동'으로 만든다.
  //   증상: 아라역(인천1호선 검단연장 신설역)처럼 공식 시각표에 없는 역은
  //        경로를 바꿀 때마다 출발 시각이 달라졌다(06:13 → 06:11 → …).
  //   원인: 폴백인 _genNextDep 이 방향에 따라 기점을 바꿔가며(상행이면 종점부터)
  //        누적 시간을 더하고, 실측 역간시간이 없으면 120초를 가정한다.
  //        같은 역이라도 경로·방향이 달라지면 값이 흔들릴 수밖에 없다.
  //   → 같은 노선에서 공식 시각표를 가진 '가장 가까운 역'을 찾아,
  //     그 역의 시각표를 실측 역간시간만큼 앞뒤로 옮겨 쓴다.
  //     기준이 노선 시각표 하나로 고정되므로 경로가 달라져도 값이 변하지 않는다.
  var _TT_DERIVED_CACHE = {};

  var _TT_DERIVE_MAX = 8;

  function _ttDerivedTimes(lineName, stnNm, dk, isHol){
    try{
      var nm = _ttNm(stnNm);
      var ck = lineName + '|' + nm + '|' + dk + '|' + (isHol ? 'H' : 'D');
      if(_TT_DERIVED_CACHE[ck] !== undefined) return _TT_DERIVED_CACHE[ck];

      var ord = (typeof _ttOrderOf === 'function') ? _ttOrderOf(lineName) : null;
      if(!ord || ord.length < 2){ _TT_DERIVED_CACHE[ck] = null; return null; }
      var i = ord.indexOf(nm);
      if(i < 0){ _TT_DERIVED_CACHE[ck] = null; return null; }

      // 가장 가까운 '시각표 보유' 역 찾기 (양방향으로 한 칸씩 넓혀 간다)
      var j = -1;
      for(var d = 1; d <= _TT_DERIVE_MAX && j < 0; d++){
        if(i - d >= 0 && _ttOfficialTimes(lineName, ord[i-d], dk, isHol)) j = i - d;
        else if(i + d < ord.length && _ttOfficialTimes(lineName, ord[i+d], dk, isHol)) j = i + d;
      }
      if(j < 0){ _TT_DERIVED_CACHE[ck] = null; return null; }

      var base = _ttOfficialTimes(lineName, ord[j], dk, isHol);
      if(!base || !base.length){ _TT_DERIVED_CACHE[ck] = null; return null; }

      // 두 역 사이 실측 소요시간(초)
      var lo = Math.min(i, j), hi = Math.max(i, j), sec = 0;
      for(var k = lo; k < hi; k++){
        var v = (typeof _realSeg === 'function') ? _realSeg(lineName, ord[k], ord[k+1]) : null;
        sec += (v != null ? v : 120);
      }
      var shift = Math.round(sec / 60);

      // 진행 방향에 따라 부호가 갈린다.
      //   하행(ord 증가 방향): 기준역이 뒤(j>i)면 이 역이 먼저 → 빼기
      //   상행(ord 감소 방향): 기준역이 앞(j<i)면 이 역이 먼저 → 빼기
      var down = (dk !== '상');
      var earlier = down ? (j > i) : (j < i);
      var delta = earlier ? -shift : shift;

      var out = base.map(function(t){ return t + delta; })
                    .filter(function(t){ return t >= 0; })
                    .sort(function(a, b){ return a - b; });
      _TT_DERIVED_CACHE[ck] = out.length ? out : null;
      return _TT_DERIVED_CACHE[ck];
    }catch(e){ return null; }
  }

  function _genNextDep(lineName, stops, baseMin){
    var grid = _ttGridFor(lineName);
    if(!grid || !grid.length) return null;
    var offMin = 0;
    try{
      var ord = _ttOrderOf(lineName);
      if(ord && ord.length > 1 && stops.length > 1){
        var a = _ttNm(stops[0].stationName || ''), b = _ttNm(stops[1].stationName || '');
        var ia = ord.indexOf(a), ib = ord.indexOf(b);
        if(ia >= 0 && ib >= 0 && ia !== ib){
          var step = (ib > ia) ? 1 : -1;
          var origin = (step > 0) ? 0 : ord.length - 1;
          var sec = 0;
          for(var i = origin; i !== ia; i += step){
            var v = (typeof _realSeg === 'function') ? _realSeg(lineName, ord[i], ord[i+step]) : null;
            sec += (v != null ? v : 120);
          }
          offMin = Math.round(sec / 60);
        }
      }
    }catch(e){}
    for(var g=0; g<grid.length; g++){
      var t = grid[g] + offMin;
      if(t >= baseMin) return t % 1440 === t ? t : t;
    }
    return grid[0] + offMin + 1440;
  }

  // ── 미보유 노선용 기점 출발격자 ──
  function _ttGridFor(lineName){
    if(!window._TT_GRID_CACHE) window._TT_GRID_CACHE = {};
    var _gck = lineName + '|' + _ctxDay;
    if(window._TT_GRID_CACHE[_gck]) return window._TT_GRID_CACHE[_gck];
    var grid = null;
    if(typeof _BUILTIN_TT !== 'undefined' && _BUILTIN_TT[lineName] && _BUILTIN_TT[lineName].length){
      grid = _BUILTIN_TT[lineName];
    } else {
      var key = _TT_SCHED_ALIAS[lineName] || lineName;
      var sc  = (typeof LINE_SCHEDULE !== 'undefined') ? LINE_SCHEDULE[key] : null;
      if(sc && typeof timeToMin === 'function'){
        var f = timeToMin(sc.first), l = timeToMin(sc.last);
        if(l < f) l += 1440;
        var base = sc.interval || 8, g = [], t = f, guard = 0;
        var wknd = (_ctxDay === 'SAT' || _ctxDay === 'SUN');
        while(t <= l && guard++ < 400){
          g.push(t % 1440 === t ? t : t);
          var h = Math.floor((t % 1440) / 60);
          var iv = base;
          if(h >= 7 && h < 9 || h >= 18 && h < 20) iv = Math.max(2, Math.round(base * 0.6));
          else if(h >= 22 || h < 6)                iv = Math.round(base * 2.2);
          else if(wknd)                            iv = Math.round(base * 1.4);
          if(iv < 1) iv = 1;
          t += iv;
        }
        if(g.length) grid = g;
      }
    }
    window._TT_GRID_CACHE[_gck] = grid || [];
    return window._TT_GRID_CACHE[_gck];
  }

  // ── 지하철 세그먼트의 다음 열차 출발시각(분) ──
  // ⚠ 2026-09-03부터 타임라인에서 사용하지 않음 — 출발 시각은 엔진이 정한다.
  //   되살리지 말 것. 앱이 시각표로 다시 맞추면 탭마다 시각이 달라진다.
  //   (다른 화면에서 '다음 열차' 안내용으로는 여전히 쓸 수 있다)
  function _ttNextDepForSeg(sg, baseMin){
    if(!sg || sg.type !== 1 || !sg.stops || !sg.stops.length) return null;
    var line = sg.name || '';
    var stn  = _ttNm(sg.stops[0].stationName || '');
    if(!line || !stn) return null;
    var isHol = _ctxHol;
    var dir = null;
    // ① 공식 시각표(방향키 직접 조회) — 방향 무관 병합캐시에 오염되지 않도록 우선 처리
    if(_ttHasOfficial(line, stn, isHol)){
      dir = _ttSegDir(line, sg.stops, isHol) || '하행';
      var tms = _ttOfficialTimes(line, stn, (dir === '상행') ? '상' : '하', isHol);
      if(tms && tms.length){
        for(var i=0;i<tms.length;i++){ if(tms[i] >= baseMin) return tms[i]; }
        return tms[0] + 1440;
      }
    }
    // ③ 파생 시각표 — 공식 시각표를 가진 이웃 역에서 평행 이동
    //    (신설역·연장구간처럼 시각표에 아직 없는 역을 위해)
    dir = dir || _ttSegDir(line, sg.stops, isHol) || '하행';
    var dv = _ttDerivedTimes(line, stn, (dir === '상행') ? '상' : '하', isHol);
    if(dv && dv.length){
      for(var di=0; di<dv.length; di++){ if(dv[di] >= baseMin) return dv[di]; }
      return dv[0] + 1440;
    }

    // ④ 생성 시각표(기점 배차 + 실측 역간시간)
    return _genNextDep(line, sg.stops, baseMin);
  }

  function _metroNextTrainInfo(q){
    try {
      var line = q.line, stn = q.from, nextStn = q.to, mins = q.mins;
      if(!line || !stn) return null;
      var nowMin = q.nowMin;
      var isWk = !!q.isHol;

      // ── 진행 방향 판정: 승차역·다음역의 첫차 시각차 (Bug2 _ttSegDir와 동일 원리) ──
      // (2026-10-09: 예전 코드는 한 번도 정의된 적 없는 함수를 불러 항상 '하'가 됐다 →
      //  Bug2 에서 만든 통합 방향 판정 _ttSegDir 를 쓴다)
      var dirKey = '하';
      try{
        if(typeof _ttSegDir==='function' && nextStn){
          var _sd = _ttSegDir(line, [{ stationName: stn }, { stationName: nextStn }], isWk);
          if(_sd === '상행') dirKey = '상'; else if(_sd === '하행') dirKey = '하';
        }
      }catch(e){}

      // ── 시각표 조회: 공식 시각표(_ttOfficialTimes) 우선 ──
      //   _realNextDep는 _REAL_TT(서울 1~9호선)만 담고 있어, 공항철도·인천1·2호선 등은
      //   항상 null → '막차 이후'로 잘못 표시됐다. Bug2에서 만든 통합 조회를 먼저 쓴다.
      var times = null;
      if(typeof _ttOfficialTimes === 'function'){
        try { times = _ttOfficialTimes(line, stn, dirKey, isWk); } catch(e){}
      }

      if(times && times.length){
        var dep = null;
        for(var i=0;i<times.length;i++){ if(times[i] >= nowMin){ dep = times[i]; break; } }
        // 다음 열차가 90분 넘게 남았으면 사실상 운행 종료(심야) → 첫차 안내로 처리
        if(dep != null && (dep - nowMin) > 90){
          return { found:false, depMin:null, arrMin:null, firstMin:((dep%1440)+1440)%1440, line:line, stn:stn, dir:dirKey };
        }
        if(dep != null){
          return { found:true, depMin:dep, arrMin:dep + (mins||0), firstMin:null, line:line, stn:stn, dir:dirKey };
        }
        // 오늘 남은 열차 없음 → 다음 첫차
        var first = null;
        for(var k=0;k<times.length;k++){ if(times[k] >= 240){ first = times[k]; break; } }
        if(first == null) first = times[0];
        return { found:false, depMin:null, arrMin:null, firstMin:((first%1440)+1440)%1440, line:line, stn:stn, dir:dirKey };
      }

      // ── 폴백: 기존 _realNextDep (서울 1~9호선) ──
      var dep2 = (typeof _realNextDep==='function') ? _realNextDep(line, stn, dirKey, nowMin, isWk) : null;
      if(dep2 != null){
        if(nowMin >= 1440 ? (dep2 - nowMin) <= 90 : dep2 < 1440){
          return { found:true, depMin:dep2, arrMin:dep2 + (mins||0), firstMin:null, line:line, stn:stn, dir:dirKey };
        }
        var fm = dep2 - 1440;
        if(fm == null && typeof _realFirstDep === 'function'){
          var f2 = _realFirstDep(line, stn, dirKey, isWk);
          if(f2 != null) fm = ((f2%1440)+1440)%1440;
        }
        return { found:false, depMin:null, arrMin:null, firstMin:fm, line:line, stn:stn, dir:dirKey };
      }

      // ── 시각표 자체가 없는 노선 → '모름'. '열차 없음'으로 단정하지 않는다 ──
      return { found:null, depMin:null, arrMin:null, firstMin:null, line:line, stn:stn, dir:dirKey };
    } catch(e){ return null; }
  }

  // 인천 호선 시각표 조회
  // direction: '상행'|'하행'|'상'|'하'
  // isHoliday: boolean
  function _incheonNextDep(lineName, stnName, direction, baseMin, isHoliday) {
    var tt = _INCHEON_TT[lineName];
    if(!tt) return null;
    var stnData = tt[stnName];
    if(!stnData) return null;
    var dayType = isHoliday ? '휴일' : '평일';
    var dirType = (direction === '상행' || direction === '상') ? '상' : '하';
    var key = dayType + dirType;
    var times = stnData[key];
    if(!times || !times.length) {
      // 방향 fallback
      times = stnData[dayType + (dirType==='상'?'하':'상')];
    }
    if(!times || !times.length) return null;
    var next = times.find(function(t){ return t >= baseMin; });
    if(next != null) return next;
    return times[0] + 1440; // 익일 첫차
  }

  // 김포골드라인 다음 출발시각 조회
  function _gimpoNextDep(stNm, dir, curMin, isHoliday) {
    var tt = _GIMPO_TT[stNm];
    if (!tt) return null;
    var arr = isHoliday ? (dir==='up'?tt.up.hd:tt.down.hd) : (dir==='up'?tt.up.wd:tt.down.wd);
    if (!arr || arr.length===0) return null;
    // curMin: KST 기준 분(0~1439)
    var cur = curMin;
    for (var i=0;i<arr.length;i++) {
      var dh=arr[i][0], dm=arr[i][1];
      // 24시 이상 = 익일 새벽 (1440분 오프셋 적용)
      var depAbs = (dh >= 24 ? (dh-24)*60+dm+1440 : dh*60+dm);
      if (depAbs > cur) {
        var retH = dh >= 24 ? dh-24 : dh;
        return {h:retH, m:dm, minsLeft:depAbs-cur};
      }
    }
    return null;
  }

  // ── 정적 시각표 기반 다음 열차 시각 ──────────────────────────
  function getNextDepartureMins(lineName, stnName, direction, baseMin) {
    // baseMin: 기준 시각(분). 미지정 시 현재 시각 사용 (기준시각 조정 일관성)
    var curMin = baseMin;

    // ★ 1순위: 인천1·2호선 공식 시각표 (평일/휴일, 상행/하행 완전 적용)
    if(lineName === '김포골드라인' && typeof _gimpoNextDep === 'function') {
      var _isHol = _ctxHol;
      var _gDir = (direction === '상' || direction === '상행' || direction === 'up') ? 'up' : 'down';
      var _gResult = _gimpoNextDep(stnName, _gDir, curMin, _isHol);
      if(_gResult != null) {
        // 절대분(0~1439) 반환 — getNextDepartureMins 규격에 맞춤
        var _gAbsMin = _gResult.h * 60 + _gResult.m;
        return _gAbsMin;
      }
    }
    if((lineName === '인천1호선' || lineName === '인천2호선') && typeof _incheonNextDep === 'function') {
      var _isHol = _ctxHol;
      var _iResult = _incheonNextDep(lineName, stnName, direction, curMin, _isHol);
      if(_iResult != null) {
        return _iResult;
      }
    }

    // ★ 실제 시각표(_REAL_TT) — 서울교통공사 실제 열차 시각 (최우선, API 다음)
    if(typeof _realNextDep === 'function'){
      var _wkEnd = _ctxHol;
      var _rn = _realNextDep(lineName, stnName, direction, curMin, _wkEnd);
      if(_rn != null) return _rn;
    }
    // ★ 내장 시각표(_BUILTIN_TT) 사용
    if(typeof _BUILTIN_TT !== 'undefined' && _BUILTIN_TT[lineName]){
      var grid = _BUILTIN_TT[lineName];
      // ★ 현재 시각 기준 가장 빠른 열차
      var gMin = curMin;
      for(var gi=0; gi<grid.length; gi++){
        if(grid[gi] >= gMin) return grid[gi];
      }
      if(grid.length) return grid[0] + 1440;
    }
    // fallback: 배차 간격 기반
    var sched = LINE_SCHEDULE[lineName];
    if(!sched) return null;
    var firstMin = timeToMin(sched.first);
    var lastMin  = timeToMin(sched.last);
    if(lastMin < firstMin) lastMin += 1440;
    if(curMin < firstMin || curMin > lastMin) return null;
    var baseIv = sched.interval;
    var iv = baseIv;
    var hour = Math.floor((curMin % 1440) / 60);
    var isPeak = (hour >= 7 && hour < 9) || (hour >= 18 && hour < 20);
    var isNight = (hour >= 22 || hour < 6);
    var isWeekend = (_ctxDay === '토' || _ctxDay === '일')   /* 앱 원본 그대로: 요일코드가 'SAT'/'SUN' 이라 이 비교는 늘 거짓이다 */;
    if(isPeak)        iv = Math.max(2, Math.round(baseIv * 0.6));
    else if(isNight)  iv = Math.round(baseIv * 2.2);
    else if(isWeekend) iv = Math.round(baseIv * 1.4);
    if(iv < 1) iv = 1;
    // ★ 현재 시각 기준 바로 다음 배차
    var waited = (curMin - firstMin) % iv;
    var nextT = curMin + (iv - waited);
    return nextT;
  }

  // ① 방향키 '상'/'하' — _ttSegDir 하나로 통일 (STNDB는 폴백)
  function _boardDirKey(nd, nextNd){
    var line = (nd && nd.lineName) || '';
    var isHol = _ctxHol;
    try{
      if(nextNd && typeof _ttSegDir==='function'){
        var d = _ttSegDir(line, [{stationName:nd.name},{stationName:nextNd.name}], isHol);
        if(d) return (d==='상행') ? '상' : '하';
      }
    }catch(e){}
    try{
      if(nextNd && typeof STNDB!=='undefined'){
        var _norm = function(x){ return x; };
        var ls = STNDB.filter(function(st){ return st.line===line; });
        var ci = ls.findIndex(function(st){ return _norm(st.name)===_norm(nd.name); });
        var ni = ls.findIndex(function(st){ return _norm(st.name)===_norm(nextNd.name); });
        if(ci>=0 && ni>=0) return (ci<ni) ? '하' : '상';
      }
    }catch(e){}
    return '하';
  }

  // ② 시각표 기준 다음 열차(동기) — 공식 시각표 → 캐시/원격 → 생성 시각표
  function _boardNextDepTable(nd, nextNd, fromMin){
    if(!nd || fromMin==null) return null;
    var line = nd.lineName || '';
    var dk = _boardDirKey(nd, nextNd);
    var isHol = _ctxHol;
    var mins = null;
    try{
      if(typeof _ttOfficialTimes==='function'){
        var tms = _ttOfficialTimes(line, nd.name, dk, isHol);
        if(tms && tms.length){
          for(var i=0;i<tms.length;i++){ if(tms[i] >= fromMin){ mins = tms[i]; break; } }
          if(mins==null) mins = tms[0] + 1440;
        }
      }
    }catch(e){}
    if(mins==null && typeof getNextDepartureMins==='function'){
      try{ mins = getNextDepartureMins(line, nd.name, (dk==='상')?'상행':'하행', fromMin); }catch(e){}
    }
    return mins;
  }

  function setCtx(info) { _ctxHol = !!info.isHol; _ctxDay = info.dayCode || 'DAY'; }

  return {
    // 첫 구간 '다음 열차' 안내(노선도 경로 브리핑): { line, from, to, baseMs, mins } → 앱의 옛 _metroNextTrainInfo 와 같은 모양
    metroInfo: function (q) {
      var di = ntSvcDayInfo(q.baseMs); setCtx(di);
      var r = _metroNextTrainInfo({ line: q.line, from: q.from, to: q.to, mins: q.mins, nowMin: di.nowMin, isHol: di.isHol });
      if (di.nowMin >= 1440 && r && r.found === false) {      // s469: no train left from last night -> the first train comes from today's (calendar day) table
        var d0 = ntDayInfo(q.baseMs); setCtx(d0);
        r = _metroNextTrainInfo({ line: q.line, from: q.from, to: q.to, mins: q.mins, nowMin: d0.nowMin, isHol: d0.isHol });
      }
      return r;
    },
    // 지하철 구간의 승차역 다음 열차 출발(분; 자정 넘으면 1440 이상): sg = { name(노선), type:1, stops:[{stationName}…] }
    segNextDep: function (sg, baseMs) {
      var di = ntDayInfo(baseMs); setCtx(di);
      return _ttNextDepForSeg(sg, di.nowMin);
    },
    // 같은 구간을 '지금이 아닌 분(baseMin, 소수 가능)'에 타는 경우: 요일 구분은 dayMs(탐색 기준 시각)로 정한다 — 앱의 옛 계산과 같다
    segNextDepAt: function (sg, dayMs, baseMin) {
      setCtx(ntDayInfo(dayMs));
      return _ttNextDepForSeg(sg, baseMin);
    },
    // ★ s584 (YJ: "열차출발은 시간표 고정 · 역을 누르면 시간표 기반으로 출발시간 변경"): 그 승차역에서 fromMin~toMin(분, 1440 넘을 수 있음) 사이에 떠나는 시각표 열차를 시간순으로(최대 max 대).
    //   segNextDepAt 과 같은 판정(공식 → 이웃 역 파생 → 생성)을 쓰므로 첫 대는 segNextDepAt(…, fromMin) 과 늘 같다.
    segDeps: function (sg, dayMs, fromMin, toMin, max) {
      setCtx(ntDayInfo(dayMs));
      var out = [], m = fromMin, d, g = 0;
      while (out.length < max && g++ < 200) {
        d = _ttNextDepForSeg(sg, m);
        if (d == null || !(d >= m) || d > toMin) break;
        out.push(d); m = d + 0.001;
      }
      return out;
    },
    // ★ s584: 그 열차(승차역 출발 depMin 분)가 뒤 역마다 떠나는 시각표 분 — 역마다의 공식 시각표에서 '어림(depMin + offs[i]초)'과 1분 45초 안으로 가장 가까운 열차. 없는 역(종착 · 자료 없음)은 null.
    //   어림은 역 사이 평균 시간이라 30초쯤 어긋나 화면의 분이 시각표와 1분 달랐다(계양 06:22 ↔ 시각표 06:23).
    stopTimes: function (sg, dayMs, depMin, offs) {
      setCtx(ntDayInfo(dayMs));
      var st = sg.stops, line = sg.name || '', o = [], i, j, dk, l, w, b, last = depMin, C = window._ST_C || (window._ST_C = {}), ck;
      if (!_ttHasOfficial(line, _ttNm(st[0].stationName || ''), _ctxHol)) return null;
      dk = (_ttSegDir(line, st, _ctxHol) || '하행') === '상행' ? '상' : '하';
      for (i = 0; i < st.length; i++) {
        if (i === 0) { o.push(depMin); continue; }
        ck = line + '|' + _ttNm(st[i].stationName || '') + '|' + dk + '|' + (_ctxHol ? _ctxDay : 'D'); l = C[ck];
        if (l === undefined) l = C[ck] = _ttOfficialTimes(line, _ttNm(st[i].stationName || ''), dk, _ctxHol) || null;
        w = depMin + offs[i] / 60; b = null;
        if (l) for (j = 0; j < l.length; j++) { if (l[j] > w + 1.75) break; if (l[j] >= w - 1.75 && l[j] > last && (b == null || Math.abs(l[j] - w) < Math.abs(b - w))) b = l[j]; }
        if (b != null) last = b;
        o.push(b);
      }
      return o;
    },
    // 승차역에서 atMin(분) 이후 첫 열차: { line, from(승차역), to(다음역, 없어도 됨), atMin, baseMs } → { dk:'상'|'하', depMin(분, 자정 넘으면 1440 이상) | null }
    boardTable: function (q) {
      setCtx(ntDayInfo(q.baseMs));
      var nd = { lineName: q.line, name: q.from }, nx = q.to ? { name: q.to } : null;
      return { dk: _boardDirKey(nd, nx), depMin: _boardNextDepTable(nd, nx, q.atMin) };
    },
    // 승차역의 공식 시각표(그날 방향별 출발 분 배열) — ride-eta 가 승차 직후 어느 열차를 탔는지 가릴 때 쓴다
    boardTimes: function (q) {
      setCtx(ntDayInfo(q.baseMs));
      var nd = { lineName: q.line, name: q.from }, nx = q.to ? { name: q.to } : null;
      var dk = _boardDirKey(nd, nx);
      var tms = _ttOfficialTimes(q.line, q.from, dk, _ctxHol);
      return { dk: dk, times: (tms && tms.length) ? tms : null };
    },
    // 실시간 도착정보의 열차가 내 진행 방향인가 — 앱의 옛 _rtArrForward 그대로.
    //   (line, nextName=내 다음 역, alightName=내릴 역, bstatnNm=열차 종착역) → true | false | null(판단 불가)
    forward: function (line, nextName, alightName, bstatnNm) {
      try {
        var ord = _ttOrderOf(line);
        if (!ord || !ord.length) return null;
        var nz = function (x) { return String(x || '').replace(/역$/, '').trim(); };
        var iN = ord.indexOf(nz(nextName));
        var iA = ord.indexOf(nz(alightName));
        var iB = ord.indexOf(nz(String(bstatnNm || '').replace(/행$/, '')));
        if (iN < 0 || iB < 0) return null;
        if (iA < 0) return null;
        var fwd = (iA > iN);
        return fwd ? (iB > iN) : (iB < iN);
      } catch (e) { return null; }
    },
    segDir: function (line, stops, baseMs) {
      var di = ntDayInfo(baseMs); setCtx(di);
      return _ttSegDir(line, stops, di.isHol);
    },
    officialTimes: function (line, stn, dk, baseMs) {
      var di = ntDayInfo(baseMs); setCtx(di);
      return _ttOfficialTimes(line, stn, dk, di.isHol);
    },
    // ★ 2026-10-14 역 시간표(노선도에서 역을 눌렀을 때): { line, from(역), baseMs, day?('DAY'|'SAT'|'SUN') } →
    //   { line, stn, dayCode, today, days:[{code,label}], nowMin, dirs:[{ dk:'상'|'하', toward(종점 방면 이름|null), times:[분…], first, last, nextMin, tomorrow }], noData }
    //   · times 는 그날 해당 방향 출발 분(자정 넘으면 1440 이상). 앱은 시 단위로 묶어 그리기만 한다.
    //   · 공식 시각표가 없는 노선(신분당·경의중앙·공항철도 …)은 dirs 가 비고 noData=true — 지어내지 않는다.
    //   · 토요일 별도 자료가 있는 노선에서만 평일/토/일 세 갈래, 아니면 평일 / 토·일·공휴일 두 갈래.
    //   · nextMin: 지금(nowMin) 이후 첫 열차. 자정 직후(04시 전)에는 전날 영업일의 자정 넘은 열차(1440+)까지 본다. 오늘 남은 열차가 없으면 tomorrow=true 와 내일 첫차.
    timetable: function (q) {
      // 같은 역을 노선마다 다른 이름으로 부르는 곳(7호선 이수 = 4호선 총신대입구) — 첫 이름에 자료가 없으면 다른 이름으로 한 번 더
      var r0 = this._timetable(q);
      if (r0.noData) {
        var alt = _TT_ALIAS[_ttNm(q.from)];
        if (alt) { var r1 = this._timetable({ line: q.line, from: alt, baseMs: q.baseMs, day: q.day }); if (!r1.noData) { r1.stn = String(q.from || ''); return r1; } }
      }
      return r0;
    },
    _timetable: function (q) {
      var base = q.baseMs, di = ntDayInfo(base);
      var line = String(q.line || ''), stn = String(q.from || '');
      var nm = _ttNm(stn), rec = (_REAL_TT || {})[line + '|' + nm];
      var satSep = !!(rec && rec.S);
      var today = di.dayCode === 'SAT' && !satSep ? 'SUN' : di.dayCode;
      var code = (q.day === 'DAY' || q.day === 'SAT' || q.day === 'SUN') ? q.day : today;
      if (code === 'SAT' && !satSep) code = 'SUN';
      setCtx({ isHol: code !== 'DAY', dayCode: code });
      var days = satSep ? [{ code: 'DAY', label: '평일' }, { code: 'SAT', label: '토요일' }, { code: 'SUN', label: '일요일·공휴일' }]
                        : [{ code: 'DAY', label: '평일' }, { code: 'SUN', label: '토·일·공휴일' }];
      // 방향 이름: 이 역에서 노선 순서상 앞/뒤 이웃으로 가는 열차의 키(_boardDirKey 와 같은 판정)와 그쪽 종점
      var ord = _ttOrderOf(line) || [], idx = ord.indexOf(nm), toward = {};
      if (idx >= 0 && line !== '2호선') {        // 2호선은 순환선+지선이라 '종점 방면' 이름을 붙이지 않는다
        var me = { lineName: line, name: nm };
        var kf = idx + 1 < ord.length ? _boardDirKey(me, { name: ord[idx + 1] }) : null;
        var kb = idx > 0 ? _boardDirKey(me, { name: ord[idx - 1] }) : null;
        // 앞·뒤 이웃이 같은 키로 나오면(2호선 순환선 등) 어느 쪽이 어느 방향인지 알 수 없으니 이름을 붙이지 않는다
        if (kf && kb && kf === kb) { /* 이름 없음 */ }
        else { if (kf) toward[kf] = ord[ord.length - 1]; if (kb) toward[kb] = ord[0]; }
      }
      if (toward['상'] != null && toward['상'] === toward['하']) toward = {};
      var dirs = [], k, dk;
      for (k = 0; k < 2; k++) {
        dk = k === 0 ? '상' : '하';
        var tms = _ttOfficialTimes(line, stn, dk, _ctxHol);
        if (!tms || !tms.length) continue;
        var eff = di.nowMin, last = tms[tms.length - 1];
        if (eff < 240 && last >= 1440) eff += 1440;
        var nx = null, tom = false, i;
        if (code === today || (today === 'SUN' && code === 'SUN')) {
          for (i = 0; i < tms.length; i++) if (tms[i] >= eff) { nx = tms[i]; break; }
          if (nx == null) { nx = tms[0] + 1440; tom = true; }
        }
        dirs.push({ dk: dk, toward: toward[dk] != null ? toward[dk] : null, times: tms.slice(), first: tms[0], last: last, nextMin: nx, tomorrow: tom });
      }
      return { line: line, stn: stn, dayCode: code, today: today, days: days, nowMin: di.nowMin, dirs: dirs, noData: dirs.length === 0 };
    },
    dayInfo: ntDayInfo
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { ntCreate: ntCreate, ntDayInfo: ntDayInfo };
