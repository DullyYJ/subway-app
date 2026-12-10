// 길동무 — 하차 전 추천 '문구' 엔진 모듈 (route-v2 Worker 에 붙여 넣는 순수 함수) — 2026-10-19 (5번 5단계 넷째 조각: 판단 · 추천 문구 1단계)
//
// ★ 원칙(YJ): "모든 계산은 엔진이 한다. 앱은 그림만 그린다."
//   하차 전 추천 알림의 '본문 만들기' — ① 날씨·요일·시간으로 상황 읽기(cx) ② 상황 문구 고르기(hook) ③ 메뉴·가게 고르기(음료·브런치·밥집·근처 가게) ④ 줄 맞춰 조립(제목·본문)
//   은 예전엔 웹(www/index.html)의 _arrBuildAlert · _arrCx · _arrHook · _arrShopLine · _arrPickPlace · _arrSpotsFor … 가 했다. 이 모듈은 같은 규칙을 엔진이 하게 한다.
//   아래 표(문구 풀 · 상황 규칙 · 조사 함수)는 웹 코드를 글자 그대로 옮긴 것이라 문구가 같다. 앱(웹)은 '지금 날씨 · 근처 가게 목록 · 최근 추천한 곳 · 고른 쿠팡 상품 · 무작위 씨앗' 만 알리고,
//   돌아온 제목·본문·메뉴·가게를 그대로 보여준다. (작은 화면(PiP) 문구 · 오버레이 광고 줄은 2단계, 쿠팡 상품 고르기 · 가게 목록 받기는 3단계에서 엔진으로 왔다.)
//   시간은 한국시간 기준(예전 웹은 기기 시간대; 한국 앱이라 같다). 무작위는 씨앗(seed)으로 정해 같은 입력이면 같은 결과(시험이 가능하다).
//
// 출력에는 더해서 pip:{title,lines}(작은 화면 문구) · ad:{k,a,b,m,q,pn,piIdx}|null (q = 지도에서 찾을 말 — 가게 이름 · 가게를 못 골랐으면 "<메뉴> 맛집"/"카페")(오버레이 추천 줄) 도 들어 있다(알림 본문 그대로 쓸 때).
//   recoPip({ a:{remMin,menu,brunch,hook,spots,shopN,cx,dinner}, slot, dest, body, nowMs, seed }) → { v:1, pip } — 본문 한 줄이 AI 문구로 바뀐 경우 작은 화면 문구만 다시 만든다.
// 3단계(2026-10-19): ⑤ 쿠팡 상품 고르기(pickShop:1 + shopRecent:[이름…] → 엔진이 쇼핑 서버 목록에서 골라 shopItem:{n,u,i,_cat,_t} 로 돌려준다; 못 고르면 shopMiss:true)
//   ⑥ 도착지 가게 목록 받기(foodPref:'server' + loc:{lat,lng}=역·정류장 좌표 → 엔진이 맛집 서버에서 받아 foods:[{n,c,a,d}] 로 돌려준다; 못 받으면 앱이 보낸 food 를 쓴다)
// 4단계(2026-10-19 · s63): ⑦ 저녁·야식·쇼핑 시간대의 'AI 위로 문구' — 앱이 aiCopy:1 을 보내면(상황 문구가 약할 때만: hookStrong=false) 엔진이 AI 서버(/ai-talk · nightsnack)에서 문구를 받아
//   길이(60자 이하)·정치/분쟁 금지어를 검사하고 본문 네 번째 줄에 조사를 맞춰 끼운 뒤, 작은 화면 문구·오버레이 줄까지 그 본문으로 다시 만들어 돌려준다(aiTried:true · 끼웠으면 ai:true).
//   못 받으면(시간 초과·오류·검사 탈락) 본문은 그대로이고 aiTried:true 만 돌아간다 — 앱은 aiTried 가 오면 옛 웹 길(_arrAiCopy)을 타지 않는다(같은 결과: AI 줄 없음). aiTried 가 없으면(옛 엔진) 옛 웹 길.
// recoAlert({ arrMs, nowMs, dest, weather:{temp,feel,tmin,tmax,rain,txt}|null, food:[{n,c,d}]|null, recent:[이름…], shop:{n,_t,_cat}|null, seed, pickShop?, shopRecent?, foodPref?, loc? }, ext?)
//   → { v:1, slot, kind, title, body, remMin, dinner, menu, brunch, spots, placeIdx(-1=없음), hook, hookStrong, cx, shop(true|false) }   (슬롯이 'none' 이면 { v:1, slot:'none' })
'use strict';

var RTX_V = 1;
var RTX_KST = 9 * 3600000;
var RTX_PRE_MIN = 7;            // 마지막 대중교통을 내리기 몇 분 전에 추천을 보일지(arrive-reco.js 의 ARR_PRE_MIN 과 같다)
var RTX_FOOD = null;            // 호출 때마다 그때의 가게 목록으로 바뀐다(오버레이 광고 줄이 이름으로 찾는다)
var RTX_RND = Math.random;      // 호출 때마다 씨앗으로 바뀐다
var RTX_TODAY = { y: 2026, mo: 0, d: 1 };   // 호출 때마다 '오늘'(한국시간)로 바뀐다

function rtxKst(ms) {
  var d = new Date(Number(ms) + RTX_KST);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
}
function rtxMulberry(seed) {
  var a = (Number(seed) >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 계절 단어 · 날씨와 무관한 살림 용품 이름 — 쇼핑 엔진(shop.js)이 가진 표를 같이 쓴다
function rtxSeasonKw() { if (typeof SHOP_SEASON_KW !== 'undefined') return SHOP_SEASON_KW; try { return require('./shop').SHOP_SEASON_KW; } catch (e) { return {}; } }
function rtxNoWx(nm) { var re = (typeof SHOP_NOWX !== 'undefined') ? SHOP_NOWX : (function () { try { return require('./shop').SHOP_NOWX; } catch (e) { return null; } })(); return !!(re && re.test(String(nm || ''))); }
// 시간대 · 17~19시(저녁) · 남은 분 — 하차 전 추천 시점 엔진(arrive-reco.js)과 같은 규칙
function rtxArrFn(name) { var f = (name === 'slot') ? (typeof arrSlot === 'function' ? arrSlot : null) : (name === 'dinner') ? (typeof arrIsDinner === 'function' ? arrIsDinner : null) : (typeof arrRemainMin === 'function' ? arrRemainMin : null); if (f) return f; var m = require('./arrive-reco'); return name === 'slot' ? m.arrSlot : name === 'dinner' ? m.arrIsDinner : m.arrRemainMin; }

// ══════ 아래 표·조사 함수는 예전 웹(www/index.html)의 _arr… 코드를 글자 그대로 옮긴 것(이름만 rtx…) ══════
var RTX_CAFE_M  = 500;         // 카페 반경(m)
var RTX_NIGHT_M = 1000;        // 야식 식당 반경(m)
var RTX_MAX_M   = 1000;        // s503 (YJ: "맛집추천이 너무 멀어 반경 1km로 제한"): 하차 추천 가게는 도착지에서 이 거리 안(거리를 모르는 가게도 빼고)만 고른다

var RTX_DRINKS = ['아이스 아메리카노','따뜻한 라떼','바닐라 라떼','콜드브루','카푸치노',
  '아인슈페너','플랫화이트','헤이즐넛 아메리카노','자몽 에이드','유자차','녹차 라떼',
  '흑당 밀크티','딸기 라떼','토피넛 라떼','아이스티','캐모마일 티'];
var RTX_NIGHT_MENU = ['치킨','파스타','피자','떡볶이','국밥','마라탕','초밥','돈가스',
  '족발','라멘','부대찌개','곱창','쌀국수','회','삼겹살','햄버거','만두','덮밥'];


var RTX_CHEER_MORN = [
  '오늘 하루도 화이팅이에요',
  '당신의 하루를 응원할게요',
  '오늘도 무리하지 말고 천천히 가요',
  '좋은 일 하나쯤 있는 하루가 되길',
  '오늘의 당신도 충분히 잘하고 있어요'
];
var RTX_CLOSE_EVE = [
  '오늘 하루도 정말 수고했어요',
  '이제 푹 쉬어도 괜찮아요',
  '오늘의 당신, 충분히 잘 버텼어요',
  '집에 도착하면 편하게 쉬세요',
  '내일의 걱정은 내일의 몫으로 남겨둬요'
];


// 받침 유무에 따라 조사 보정 ('회으로' → '회로')
function rtxJosa(word, withBatchim, withoutBatchim){
  var ch = String(word||'').trim().slice(-1);
  var code = ch.charCodeAt(0);
  if(!(code >= 0xAC00 && code <= 0xD7A3)) return withBatchim;   // 한글 아니면 기본형
  var jong = (code - 0xAC00) % 28;
  return jong ? withBatchim : withoutBatchim;
}
// '로/으로'는 받침이 없거나 ㄹ 받침이면 '로' (삼겹살로 · 회로 · 치킨으로)
function rtxJosaRo(word){
  var ch = String(word||'').trim().slice(-1);
  var code = ch.charCodeAt(0);
  if(!(code >= 0xAC00 && code <= 0xD7A3)) return '으로';
  var jong = (code - 0xAC00) % 28;
  return (jong === 0 || jong === 8) ? '로' : '으로';
}
function rtxApplyJosa(txt, menu){
  // ★ 2026-09-21: 음식마다 받침이 달라 조사를 골라 붙인다 (국밥이 / 치킨이 / 피자가, 회로 / 국밥으로 / 피자로 …)
  //   예전엔 '\b' 를 썼는데 한글 사이에선 경계로 인식되지 않아 '이/을/은' 이 치환되지 않았다.
  return String(txt||'').replace(/\{menu\}(으로|로|이랑|랑|이(?![랑에라다])|가|을|를|은|는|과|와)?/g, function(_, p){
    if(!p) return menu;
    if(p === '으로' || p === '로') return menu + rtxJosaRo(menu);
    if(p === '이랑' || p === '랑')  return menu + rtxJosa(menu, '이랑', '랑');
    if(p === '이' || p === '가')    return menu + rtxJosa(menu, '이', '가');
    if(p === '을' || p === '를')    return menu + rtxJosa(menu, '을', '를');
    if(p === '은' || p === '는')    return menu + rtxJosa(menu, '은', '는');
    return menu + rtxJosa(menu, '과', '와');
  });
}
// 이미 완성된 문장(AI 가 쓴 문구 등)에서 특정 단어 뒤 조사가 받침과 안 맞으면 고친다
function rtxFixJosa(text, word){
  try{
    text = String(text || ''); word = String(word || '').trim();
    if(!text || !word) return text;
    var esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return text.replace(new RegExp(esc + '(으로|로|이랑|랑|이|가|을|를|은|는|과|와)(?![가-힣])', 'g'), function(_, p){
      if(p === '으로' || p === '로') return word + rtxJosaRo(word);
      if(p === '이랑' || p === '랑')  return word + rtxJosa(word, '이랑', '랑');
      if(p === '이' || p === '가')    return word + rtxJosa(word, '이', '가');
      if(p === '을' || p === '를')    return word + rtxJosa(word, '을', '를');
      if(p === '은' || p === '는')    return word + rtxJosa(word, '은', '는');
      return word + rtxJosa(word, '과', '와');
    });
  }catch(e){ return text; }
}

var RTX_CAFE_RE  = /카페|커피|빵|도넛|디저트|베이커리|케이크|아이스크림|티|차/;
var RTX_NIGHT_RE = /치킨|파스타|피자|족발|보쌈|분식|중식|일식|한식|백반|회|초밥|고기|구이|국밥|찜|탕|버거|양식|마라|떡볶이|곱창|포차|호프|술|국수|덮밥|돈가스|카레|볶음|찌개|만두|샌드위치|샐러드|토스트/;
// ★ 2026-09-15: 하차 추천이 내장 CSV(STN_FOOD)를 보고 있었다.
//   그 내장본을 없앴으니 이제 맛집 탭과 같은 곳 — 전국 맛집 서버 — 에서 고른다.
//   알림은 제때 떠야 하므로 미리 받아 두고, 못 받으면 조용히 건너뛴다.

var RTX_MENU_KW = {
  '치킨':['치킨','닭'], '국밥':['국밥','설렁탕','곰탕','순대'], '회':['횟집','회','수산'], '초밥':['초밥','스시','회전'],
  '돈가스':['돈가스','돈까스','카츠'], '삼겹살':['삼겹','고기','구이','육류'], '곱창':['곱창','막창','대창'],
  '쌀국수':['쌀국수','베트남'], '마라탕':['마라','훠궈'], '라멘':['라멘','라면','일본식라면'], '족발':['족발','보쌈'],
  '떡볶이':['떡볶이','분식'], '파스타':['파스타','이탈리','양식'], '피자':['피자'], '부대찌개':['부대찌개','부대','찌개'],
  '햄버거':['햄버거','버거'], '만두':['만두'], '덮밥':['덮밥','돈부리']
};
var RTX_LUNCH_MENU = ['국밥','돈가스','덮밥','파스타','쌀국수','부대찌개','초밥','라멘','만두','햄버거','떡볶이'];

var RTX_BRUNCH = ['크로플','에그 샌드위치','베이글','프렌치토스트','아보카도 토스트',
  '수프와 바게트','팬케이크','오믈렛','샐러드볼','불고기 샌드위치','크루아상','스콘','요거트볼'];


var RTX_DINNER_MENU = ['국밥','삼겹살','돈가스','덮밥','파스타','쌀국수','부대찌개','초밥','라멘','만두','햄버거'];

function rtxFill(t, cx, menu){
  t = String(t || '').replace(/\{(temp|feel|range|rain|tmin|tmax)\}/g, function(_, k){ var v = cx ? cx[k] : null; return v == null ? '' : String(v); });
  return menu != null ? rtxApplyJosa(t, menu) : t;
}

var RTX_HOOKS = {
  morning: [
    [function(c){ return c.snowy; },            ['눈 오는 아침이에요, 따뜻하게', '눈길엔 따뜻한 한 잔이 힘이 돼요']],
    [function(c){ return c.rainy; },            ['비 오는 아침엔 따뜻한 한 잔', '빗소리엔 따뜻한 게 어울려요', '비 와서 나서기 싫은 아침이죠']],
    [function(c){ return c.freezing; },         ['체감 {feel}도, 손부터 녹여요', '영하 날씨엔 따뜻한 한 잔이죠']],
    [function(c){ return c.cold; },             ['아침 {temp}도, 따뜻한 게 당겨요', '쌀쌀한 아침엔 따뜻한 한 잔']],
    [function(c){ return c.swing; },            ['오늘 일교차가 {range}도예요', '아침저녁 {range}도 차이, 따뜻하게']],
    [function(c){ return c.hot; },              ['벌써 {temp}도예요, 시원한 한 잔', '더운 아침엔 시원한 게 제일이죠']],
    [function(c){ return c.mon; },              ['월요일 아침, 한 잔만 챙겨요', '월요병엔 한 잔이 약이죠']],
    [function(c){ return c.fri; },              ['금요일이에요, 한 잔으로 가볍게', '오늘만 지나면 주말이에요']],
    [function(c){ return c.weekend; },          ['주말 아침, 느긋하게 한 잔', '쉬는 날엔 천천히 한 잔이죠']]
  ],
  lunch: [
    [function(c){ return c.snowy; },            ['눈 오는 날 점심은 {menu}', '눈길엔 가까운 곳에서 {menu}']],
    [function(c){ return c.rainy; },            ['비 와서 멀리 가기 싫죠, {menu}', '빗길엔 가까운 곳에서 {menu}']],
    [function(c){ return c.cold; },             ['{temp}도라 점심은 {menu}로 데워요', '추운 날 점심은 {menu}가 든든해요']],
    [function(c){ return c.hot; },              ['{temp}도 더위에 점심은 {menu}', '더운 날엔 점심을 제때 먹어요']],
    [function(c){ return c.payday && !c.weekend; }, ['월급날이잖아요, 점심은 {menu}', '월급날 점심은 {menu} 어때요']],
    [function(c){ return c.fri; },              ['금요일 점심은 {menu} 어때요', '한 주 마무리 점심은 {menu}']],
    [function(c){ return c.mon; },              ['월요일 점심은 {menu}로 힘내요', '월요일엔 든든히 {menu}']],
    [function(c){ return c.weekend; },          ['주말 점심, 느긋하게 {menu}', '쉬는 날 점심은 {menu} 어때요']]
  ],
  dinner: [
    [function(c){ return c.snowy; },            ['눈 오는 퇴근길, 따끈한 {menu}', '눈길 퇴근엔 {menu}가 위로돼요']],
    [function(c){ return c.rainy; },            ['비 오는 퇴근길, 따끈한 {menu}', '빗길 퇴근엔 {menu}가 위로돼요']],
    [function(c){ return c.cold; },             ['{temp}도 퇴근길, {menu}로 데워요', '추운 날 저녁은 {menu}가 제격']],
    [function(c){ return c.hot; },              ['{temp}도에 지쳤죠, 저녁은 {menu}', '더운 하루 끝, {menu}로 힘내요']],
    [function(c){ return c.payday && !c.weekend; }, ['월급날이잖아요, 저녁은 {menu}', '월급날 저녁은 {menu} 어때요']],
    [function(c){ return c.fri; },              ['금요일 저녁은 {menu}로 마무리', '한 주 고생했어요, {menu} 어때요']],
    [function(c){ return c.mon; },              ['월요일 버텼어요, 저녁은 {menu}', '월요일 퇴근길엔 {menu} 한 끼']],
    [function(c){ return c.weekend; },          ['주말 저녁이에요, {menu} 어때요', '쉬는 날 저녁은 {menu}로']]
  ],
  night: [
    [function(c){ return c.snowy; },            ['눈 오는 밤엔 {menu}가 제격이죠', '눈 오는 밤, {menu} 시켜 둘까요']],
    [function(c){ return c.rainy; },            ['비 오는 밤엔 {menu}가 제격이죠', '비 오는 밤, {menu} 시켜 둘까요']],
    [function(c){ return c.cold; },             ['{temp}도 추운 밤, 따끈한 {menu}', '추운 밤엔 {menu} 생각나죠']],
    [function(c){ return c.hot; },              ['{temp}도 더운 밤, {menu} 어때요', '더운 밤엔 {menu}가 당기죠']],
    [function(c){ return c.fri || c.sat; },     ['내일은 쉬는 날, 오늘은 {menu}', '주말 앞둔 밤엔 {menu} 한 번쯤']],
    [function(c){ return c.sun; },              ['내일 월요일, 든든히 {menu}', '일요일 밤엔 {menu}로 마음 달래요']],
    [function(c){ return c.payday; },           ['월급날 밤, {menu} 한 번쯤 어때요', '월급날이잖아요, {menu} 어때요']]
  ],
  shop: [
    [function(c){ return c.rainy; },            ['비 오는 밤, 구경하다 가요', '빗소리 들으며 천천히 둘러봐요']],
    [function(c){ return c.cold; },             ['추운 밤, 이불 속에서 구경해요', '{temp}도 추운 밤, 따뜻하게 둘러봐요']],
    [function(c){ return c.fri; },              ['한 주 고생했어요, 이제 쉬어요', '쉬는 날 전날 밤, 천천히 구경해요']],
    [function(c){ return c.sat; },              ['내일도 쉬는 날, 천천히 구경해요', '느긋한 토요일 밤이에요']],
    [function(c){ return c.sun; },              ['내일 월요일, 오늘은 일찍 쉬어요', '일요일 밤, 내일 준비 하나쯤']],
    [function(c){ return c.payday; },           ['월급 들어온 날, 하나쯤은요', '월급날 밤, 나한테 하나쯤']]
  ]
};
var RTX_HOOK_DEFAULT = {
  morning: ['여유 있으면 한 잔 어때요', '출근 전 한 잔이면 든든해요', '아침엔 한 잔이 시작이죠'],
  lunch:   ['점심은 {menu} 어때요', '오늘 점심은 {menu}로 정해요', '{menu}로 든든하게 채워요'],
  dinner:  ['퇴근길 {menu} 한 끼 어때요', '오늘 저녁은 {menu}로 정해 볼까요', '저녁은 {menu}로 든든하게'],
  night:   ['출출한 시간이죠, {menu} 어때요', '오늘 야식은 {menu}로 골라봤어요', '자기 전 {menu} 한 번쯤 어때요'],
  shop:    ['하루 끝에 천천히 둘러봐요', '내일의 나를 편하게 해 줄 것들', '퇴근길 구경 삼아 보세요']
};

var RTX_DRINKS_ICE  = ['아이스 아메리카노','콜드브루','자몽 에이드','아이스티','딸기 라떼'];
var RTX_DRINKS_WARM = ['따뜻한 라떼','바닐라 라떼','카푸치노','아인슈페너','플랫화이트','헤이즐넛 아메리카노','유자차','녹차 라떼','흑당 밀크티','토피넛 라떼','캐모마일 티'];

var RTX_SHOP_SAY = {
  '우천대비':   [[function(c){ return c.rainSoon; }, ['비 소식 {rain}%예요, 미리 챙겨요', '비 올 확률 {rain}%, 가방에 하나']], [null, ['비는 갑자기 오니까 하나쯤', '가방에 하나 있으면 마음 놓여요']]],
  '커피음료':   [[function(c){ return c.cold; }, ['추운 아침엔 따뜻한 한 잔이죠']], [function(c){ return c.tmrRest; }, ['쉬는 날 아침 여유 한 잔']], [null, ['내일 아침 한 잔이 수월해져요', '아침에 마실 거 미리 쟁여 둬요']]],
  '아침대용식': [[function(c){ return c.tmrWork; }, ['내일 아침 바쁠 때 한 입 거리', '아침 거르기 쉬운 날 대비해요', '내일 아침 시간을 아껴 줘요']], [null, ['느긋한 아침, 간단히 한 입']]],
  '브런치':     [[function(c){ return c.tmrRest; }, ['쉬는 날 늦은 아침엔 브런치죠', '내일은 여유롭게 브런치예요']], [null, ['내일 아침은 브런치처럼']]],
  '셀프케어':   [[function(c){ return c.cold && c.swing; }, ['일교차 큰 날, 피부도 지쳐요']], [function(c){ return c.cold; }, ['추운 날엔 샤워 뒤 관리가 필수']], [null, ['고생한 하루, 나를 한 번 챙겨요', '오늘 밤 피로 풀기 좋아요']]],
  '생필품':     [[function(c){ return c.payday; }, ['월급날 겸 채워 둘 때예요']], [null, ['떨어지기 전에 채워 두면 편해요', '있는 줄 알았는데 없는 것들']]],
  '다이어트':   [[function(c){ return c.sun || c.mon; }, ['월요일부터 가볍게 시작해요']], [null, ['가볍게 먹고 싶은 밤을 위해', '내일부터 말고 오늘 한 끼부터']]],
  '저녁식재료': [[function(c){ return c.weekend || c.fri; }, ['주말 요리 재료 미리 챙겨요']], [null, ['내일 저녁은 직접 해 먹어요', '퇴근길 장보기를 줄여 줘요']]],
  '정육':       [[function(c){ return c.fri || c.sat; }, ['주말엔 고기가 빠질 수 없죠']], [null, ['고기 당기는 날 있잖아요']]],
  '신선식품마감': [[null, ['장볼 시간 없던 날 간편하게', '늦은 밤에도 신선하게 챙겨요']]],
  '캠핑나들이': [[function(c){ return c.rainSoon; }, ['비 그치면 나들이 가요']], [function(c){ return c.month >= 9 && c.month <= 11; }, ['가을 캠핑하기 좋은 철이에요']], [function(c){ return c.fri || c.sat; }, ['이번 주말 나들이 어때요']], [null, ['날 좋은 날을 위해 미리']]],
  '사무용품':   [[function(c){ return c.tmrWork; }, ['내일 책상이 조금 편해져요']], [null, ['책상에 하나 두면 손이 가요']]],
  '자기계발':   [[null, ['퇴근 후 20분, 나를 키워요', '오늘 밤 20분이면 충분해요']]],
  '야식':       [[null, ['출출한 밤에 하나쯤 두면 든든', '배달 말고 집에 쟁여 둘 야식']]],
  '취미스포츠': [[function(c){ return c.temp != null && c.temp >= 10 && c.temp <= 24 && !c.rainy; }, ['{temp}도, 운동하기 딱 좋은 날씨']], [null, ['퇴근 후 몸 쓰는 취미 어때요']]],
  '홈파티':     [[function(c){ return c.fri || c.sat; }, ['주말 모임 전에 미리 챙겨요']], [null, ['작은 모임이 생길 때 요긴해요']]],
  '대량구매':   [[null, ['자주 쓰는 건 묶음이 편해요', '쓰는 만큼 묶음으로 두면 덜 번거로워요']]],
  '출근룩소품': [[function(c){ return c.swing; }, ['일교차 큰 날 걸치기 좋아요']], [function(c){ return c.tmrWork; }, ['내일 출근룩에 포인트 하나']], [null, ['출근길 분위기를 바꿔 봐요']]]
};

function rtxShopLine(it, cx){
  var nm = String((it && it.n) || ''), t = String((it && it._t) || ''), K = rtxSeasonKw();
  var pickRule = function(rules){
    for(var i = 0; i < rules.length; i++){
      var ok = true; if(rules[i][0]){ try{ ok = !!rules[i][0](cx); }catch(e){ ok = false; } }
      if(ok) return rtxFill(rtxVar(rules[i][1], cx, nm.length), cx, null);
    }
    return '';
  };
  // 이름으로 날씨성 상품을 먼저 본다(테마 태그가 없는 상품이 3분의 2)
  var isRain = (t === '우천대비') || /우산|장화|레인|우비|방수|제습|빗물/.test(nm);
  var _nw = rtxNoWx(nm);
  var isCold = !_nw && ((K.winter && K.winter.test(nm)) || (K.fall && K.fall.test(nm)) || /조끼|바람막이|가디건|후드|맨투맨|니트(?!릴)/.test(nm));
  var isHot  = !_nw && ((K.summer && K.summer.test(nm)) || /쿨|냉감|선풍기|서큘레이터|선크림|반팔|반바지|샌들/.test(nm));
  var r = '';
  if(isRain){
    r = cx.rainSoon ? rtxFill(rtxVar(['비 소식 {rain}%예요, 미리 챙겨요', '비 올 확률 {rain}%, 가방에 하나'], cx, nm.length), cx, null)
                    : rtxVar(['비는 갑자기 오니까 하나쯤', '가방에 하나 있으면 마음 놓여요'], cx, nm.length);
  } else if(isCold && !isHot){
    if(cx.temp != null){
      if(cx.temp <= 5) r = cx.tmin != null ? '내일 아침도 ' + cx.tmin + '도 안팎이에요' : cx.temp + '도라 꽤 추워요, 챙겨 둬요';
      else if(cx.temp <= 17) r = cx.swing ? '일교차 ' + cx.range + '도, 걸칠 게 필요해요' : cx.temp + '도, 슬슬 챙겨 입을 때예요';
      else r = '곧 쌀쌀해질 거예요, 미리 준비해요';
    } else r = '아침저녁으로 쌀쌀해졌어요';
  } else if(isHot){
    if(cx.temp != null && cx.temp >= 28) r = cx.temp + '도 무더위, 시원하게 보내요';
    else if(cx.temp != null && cx.temp >= 22) r = cx.temp + '도, 슬슬 필요해질 거예요';
    else r = '더워지기 전에 미리 챙겨요';
  } else if(RTX_SHOP_SAY[t]){
    r = pickRule(RTX_SHOP_SAY[t]);
  }
  if(!r){
    if(cx.payday) r = '월급날 밤, 나한테 하나쯤';
    else if(cx.fri || cx.sat) r = '쉬는 날 전날 밤에 구경해요';
    else if(cx.weekend) r = '쉬는 날 여유 있을 때 써 봐요';
    else r = '오늘 밤 구경 삼아 둘러봐요';
  }
  return r;
}

var RTX_PIP_MORN_TAIL = [
  '오늘도 든든하게 시작하세요. 응원할게요',
  '오늘 일정도 잘 해내실 거예요',
  '천천히 하세요. 오늘도 화이팅이에요',
  '좋은 일이 생기는 하루가 되길 바라요',
  '오늘 하루도 제가 챙길게요. 화이팅이에요'
];
var RTX_PIP_LUNCH_TAIL = [
  '오후 일정도 제가 챙길게요. 든든히 드세요',
  '오후도 잘 해내실 거예요. 응원할게요',
  '잠깐이라도 여유 갖고 드세요'
];
var RTX_PIP_NIGHT_TAIL = [
  '내일 일정은 제가 챙길게요. 푹 쉬세요',
  '남은 건 제가 챙길게요. 편히 쉬세요',
  '오늘도 수고하셨어요. 내일도 함께해요',
  '나머지는 제게 맡기고 푹 쉬세요'
];

var RTX_PIP_DINNER_TAIL = [
  '남은 하루도 제가 챙길게요. 맛있게 드세요',
  '오늘도 수고했어요. 든든히 드세요',
  '저녁 맛있게 드시고 편히 쉬세요'
];


var RTX_PIP_LINE_MAX  = 46;   // 한 문장 최대 글자 수(작은 창에서 3줄 안쪽)
var RTX_PIP_LINE_CPL  = 18;   // 작은 창 한 줄에 들어가는 글자 수(여유 있게)
var RTX_PIP_TOTAL_VIS = 7;    // 본문 최대 표시 줄 수
function rtxPipClampText(t, max){
  t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  if(t.length <= max) return t;
  var cut = t.slice(0, max);
  // 문장·쉼표·띄어쓰기 경계에서 자르되, 너무 앞에서 자르지는 않는다
  var i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(', '), cut.lastIndexOf(' '));
  if(i >= max * 0.6) cut = cut.slice(0, i);
  return cut.replace(/[\s,.·]+$/, '') + '…';
}
function rtxPipClampLines(lines){
  var out = (lines || []).map(function(x){ return rtxPipClampText(x, RTX_PIP_LINE_MAX); })
                         .filter(function(x){ return x; });
  var vis = function(){ return out.reduce(function(n, x){ return n + Math.max(1, Math.ceil(x.length / RTX_PIP_LINE_CPL)); }, 0); };
  while(out.length > 2 && vis() > RTX_PIP_TOTAL_VIS) out.pop();
  return out;
}

function rtxShopSay(it, ctx){
  var nm = String((it && it.n) || ''), t = String((it && it._t) || '');
  var K = rtxSeasonKw();
  var rainRe = /우산|장화|레인|우비|방수|제습|빗물/;
  var isRain = (t === '우천대비') || rainRe.test(nm);
  var _nw = rtxNoWx(nm);
  var isCold = !_nw && ((K.winter && K.winter.test(nm)) || (K.fall && K.fall.test(nm)) || /조끼|바람막이|가디건|후드|맨투맨|니트(?!릴)/.test(nm));
  var isHot  = !_nw && ((K.summer && K.summer.test(nm)) || /쿨|냉감|선풍기|서큘레이터|선크림|반팔|반바지|샌들/.test(nm));
  var temp = (ctx && ctx.temp != null) ? Math.round(ctx.temp) : null;
  var rain = (ctx && ctx.rain != null) ? Math.round(ctx.rain) : -1;
  try{
    if(isRain){
      if(rain >= 30) return '비 올 확률이 ' + rain + '%예요. 젖지 않게 미리 챙겨 두세요.';
      return '비 오는 날 요긴해서 미리 챙겨 두면 마음이 놓여요.';
    }
    if(isCold && !isHot){
      if(temp != null){
        if(temp <= 5)  return '오늘 기온이 ' + temp + '도로 꽤 추워요. 하나 챙겨 두시면 든든해요.';
        if(temp <= 17) return '오늘 기온이 ' + temp + '도로 쌀쌀해요. 슬슬 챙겨 입을 때예요.';
        return '아직 ' + temp + '도지만 곧 쌀쌀해질 거예요. 미리 준비해 두세요.';
      }
      return '요즘 아침저녁으로 쌀쌀해서 하나쯤 있으면 든든해요.';
    }
    if(isHot){
      if(temp != null){
        if(temp >= 28) return '오늘 ' + temp + '도로 무더워요. 시원하게 보내시라고 골랐어요.';
        if(temp >= 22) return '오늘 ' + temp + '도로 따뜻해서 슬슬 필요해질 거예요.';
      }
      return '더운 날 요긴해서 미리 챙겨 두면 좋아요.';
    }
  }catch(e){}
  // 날씨와 무관한 상품 — 상품 성격과 지금 시간대로만 말한다
  var byTheme = {
    '야식':'출출한 밤에 하나쯤 두면 마음이 놓여요.',
    '셀프케어':'하루 끝에 나를 챙기는 데 쓰기 좋아요.',
    '생필품':'떨어지기 전에 채워 두면 편해요.',
    '커피음료':'내일 아침이 조금 수월해질 거예요.',
    '사무용품':'책상에 하나 두면 손이 자주 가요.'
  };
  if(byTheme[t]) return byTheme[t];
  if(ctx && ctx.weekend) return '쉬는 날 여유 있을 때 써보기 좋아요.';
  return '오늘 같은 날 하나쯤 눈여겨볼 만해서 골랐어요.';
}


function rtxPipText(a, slot, destStn, body){
  var out = { title: '하차 ' + ((a && a.remMin) || RTX_PRE_MIN) + '분 전' + (destStn ? ' · ' + destStn : ''), lines: [] };
  try{
    var strip = function(t){ t = String(t || ''); try{ if(typeof rtxStripEmoji === 'function') t = rtxStripEmoji(t); }catch(e){} return t.trim(); };
    var pick = function(arr){ return arr[Math.floor(RTX_RND() * arr.length)]; };
    // 알림 본문의 4번째 줄 = 그날의 위트/위로(저녁엔 AI 문구로 교체됨)
    var wit = strip(String(body || '').split('\n')[3]);
    var spots = (a.spots && a.spots.length) ? a.spots : [];
    var near = spots.length ? ('근처엔 ' + spots.join(', ') + ' 있어요.') : '';
    if(slot === 'morning'){
      var m = a.menu || '커피', b = a.brunch || '';
      // ★ 2026-10-01: 문장이 길면 '…'로 잘려 '어떠세요?'가 사라지므로, 길 땐 브런치 메뉴를 빼고 문장을 온전히 둔다
      var _mq = m + (b ? rtxJosa(m, '과', '와') + ' ' + b : '') + ' 어때요?';
      if(_mq.length > 26) _mq = m + ' 어때요?';
      if(a.hook) out.lines.push(a.hook);
      out.lines.push(_mq);
      out.lines.push(near || '내리시면 근처 카페에 잠깐 들러 보세요.');
      out.lines.push(pick(RTX_PIP_MORN_TAIL));
    } else if(slot === 'lunch'){
      var lm = a.menu || '든든한 한 끼';
      out.lines.push(a.hook || ('점심시간이에요. ' + (a.menu ? lm + ' 어떠세요?' : '내리시면 든든하게 챙겨 드세요.')));
      out.lines.push(near || '내리는 길에 한 번 들러 봐요');
      out.lines.push(pick(RTX_PIP_LUNCH_TAIL));
    } else if(slot === 'shop'){
      var it = a.shop || null, ctx = null;
      
      if(it){
        // ★ 2026-10-11: 첫 줄 = 지금 상황에 맞춘 이유, 둘째 줄 = 상품 이름 ('오늘의 추천' 라벨 없음)
        out.lines.push(typeof rtxShopLine === 'function' && a.cx ? rtxShopLine(it, a.cx) : rtxShopSay(it, ctx));
        out.lines.push(it.n);
      } else if(wit){
        out.lines.push(wit);
      }
      out.lines.push(pick(RTX_PIP_NIGHT_TAIL));
    } else if(a.dinner){   // 17~19시 — 야식이 아니라 저녁 식사
      var dn = a.menu || '든든한 한 끼';
      out.lines.push(a.hook || ('오늘 저녁은 ' + dn + rtxJosaRo(dn) + ' 골라봤어요.'));
      out.lines.push(near || '내리는 길에 한 번 들러 봐요');
      if(wit && wit !== a.hook) out.lines.push(wit);
      out.lines.push(pick(RTX_PIP_DINNER_TAIL));
    } else {   // night
      var mn = a.menu || '야식';
      out.lines.push(a.hook || ('오늘 야식은 ' + mn + rtxJosaRo(mn) + ' 골라봤어요.'));
      out.lines.push(near || '도착할 때쯤 받도록 시켜 둘 수 있어요');
      if(wit && wit !== a.hook) out.lines.push(wit);
      out.lines.push(pick(RTX_PIP_NIGHT_TAIL));
    }
  }catch(e){}
  out.lines = rtxPipClampLines(out.lines.filter(function(x){ return x && String(x).trim(); }));
  return out;
}

var RTX_FOOD_PITCH = [
  [/국밥|해장|설렁탕|곰탕|순대국|탕|찌개|전골/, ['뜨끈한 국물로 속부터 든든하게', '한 그릇이면 하루가 든든해져요']],
  [/치킨|통닭/, ['바삭하게 한 입, 고민 끝이에요', '야식은 역시 치킨이죠']],
  [/햄버거|버거|패스트푸드/, ['빠르게 먹고 여유를 챙겨요', '든든하게 한 손에 쏙']],
  [/피자|파스타|양식|스테이크/, ['오늘은 기분 내도 괜찮아요', '여유로운 한 끼가 되어 줘요']],
  [/족발|보쌈|고기|구이|삼겹|곱창|막창/, ['고기 한 점이면 피로가 풀려요', '고생한 나에게 주는 보상이에요']],
  [/분식|떡볶이|김밥|튀김/, ['간단하지만 든든한 한 끼예요', '가볍게 먹기 좋아요']],
  [/중식|짜장|짬뽕|마라|탕수/, ['얼큰하고 든든한 한 그릇이에요', '고민될 땐 중식이 답이에요']],
  [/일식|초밥|회|라멘|돈가스|덮밥/, ['깔끔하게 한 끼 챙겨요', '정갈한 한 끼가 필요한 날이에요']],
  [/한식|백반|비빔|반찬|도시락/, ['집밥처럼 든든하게 챙겨요', '밥심으로 하루를 버텨요']],
  [/카페|커피|디저트|베이커리|빵|케이크|티/, ['내리는 길에 잠깐 쉬어 가요', '한 모금이면 기분이 달라져요']]
];
var RTX_FOOD_PITCH_DEFAULT = ['내리는 길에 가볍게 들러 봐요', '근처에서 해결하면 편해요'];

// ── s237 (YJ: "각 맛집·카페·쿠팡은 아이템에 맞게 클릭을 유도하는 문구 · 시간 날씨에 따라 매번 다르게") ────────────────────
//   오버레이 추천 줄의 [버튼 이름](go, 7자 안)과 셋째 줄(m, 16자 안)을 아이템 종류(점심·저녁·야식·카페·쿠팡) · 도착 시각 · 날씨에 맞춰 고른다.
//   날씨가 있으면 그 날씨 문구를 앞세우고, 고르는 건 호출마다 다른 씨앗(RTX_RND)이라 여정마다 다르다.
var RTX_TEASE = {
  lunch: { base: ['눌러서 위치 확인', '줄 서기 전에 확인', '미리 보고 정해요', '지도로 바로 확인'], rainy: ['비 피해 가까운 곳', '우산 없이 갈 곳'], cold: ['추운 날 뜨끈하게', '따뜻한 곳 먼저'], hot: ['더운 날 시원하게', '시원한 곳 먼저'], late: ['점심시간 끝나기 전에'] },
  dinner: { base: ['눌러서 위치 확인', '웨이팅 전에 확인', '미리 보고 정해요', '지도로 바로 확인'], rainy: ['비 피해 가까운 곳', '우산 없이 갈 곳'], cold: ['추운 날 뜨끈하게', '따뜻한 곳 먼저'], hot: ['더운 날 시원하게', '시원한 곳 먼저'] },
  night: { base: ['눌러서 위치 확인', '문 닫기 전에 확인', '미리 보고 정해요', '지도로 바로 확인'], rainy: ['비 오는 밤엔 딱이에요'], cold: ['추운 밤 뜨끈하게'], hot: ['더운 밤 시원하게'], late: ['자기 전에 확인하세요'] },
  morning: { base: ['눌러서 위치 확인', '내리자마자 한 잔', '줄 서기 전에 확인', '지도로 바로 확인'], rainy: ['비 소리 듣기 좋은 곳'], cold: ['추운 아침 따뜻하게'], hot: ['더운 아침 시원하게'], early: ['출근길에 한 잔 어때요'] },
  shop: { base: ['눌러서 가격 확인', '재고 있을 때 확인', '놓치면 아쉬워요', '지금 바로 둘러봐요'], weekend: ['주말에 딱이에요'], rainy: ['비 오는 날 딱이에요'], cold: ['추운 날 딱 필요해요'], hot: ['더운 날 딱 필요해요'], late: ['자기 전에 확인하세요'] }
};
function rtxPickRnd(list) { return list[Math.floor(RTX_RND() * list.length)]; }
// kind: 'lunch'|'dinner'|'night'|'morning'|'shop' · cx: 도착 시각·날씨 맥락(rtxCx). 날씨(비·추위·더위)가 있으면 그 문구들을 앞세우고 기본 문구를 두 개만 섞는다(셋째 줄 클릭 유도 문구).
function rtxPickWx(tbl, kind, cx, extraKeys) {
  var t = tbl[kind] || tbl.lunch, pool = [], base = t.base;
  cx = cx || {};
  if (cx.rainy && t.rainy) pool = pool.concat(t.rainy);
  else if ((cx.cold || cx.freezing) && t.cold) pool = pool.concat(t.cold);
  else if (cx.hot && t.hot) pool = pool.concat(t.hot);
  if (extraKeys) for (var i = 0; i < extraKeys.length; i++) if (t[extraKeys[i]]) pool = pool.concat(t[extraKeys[i]]);
  if (!pool.length) return rtxPickRnd(base);
  return rtxPickRnd(pool.concat(base.slice(0, 2)));
}
// s237(YJ: 버튼 이름이 아니라 특정 식당·카페·쿠팡 상품을 추천하라): 버튼은 추천한 그 가게·상품 이름으로 — '<이름> 보기'(이름 5자까지, 넘으면 …). 일반 문구 대신 구체적인 대상이 보인다.
function rtxGoLabel(name) {
  var n = String(name == null ? '' : name).replace(/\s*[\(\[（].*$/, '').replace(/\s+/g, ' ').trim();
  if (!n) return '';
  return (n.length > 5 ? n.slice(0, 4) + '…' : n) + ' 보기';
}
function rtxTeaser(kind, cx) {
  var ex = [], h = cx && cx.h != null ? cx.h : -1;
  if (kind === 'shop' || kind === 'night') { if (h >= 23 || (h >= 0 && h < 4)) ex.push('late'); }
  if (kind === 'lunch' && h >= 13) ex.push('late');
  if (kind === 'morning' && h >= 0 && h <= 8) ex.push('early');
  if (kind === 'shop' && cx && cx.weekend) ex.push('weekend');
  return rtxPickWx(RTX_TEASE, kind, cx, ex);
}

function rtxAd(a, slot, destStn){
  try{
    if(!a) return null;
    var clean = function(t){ t = String(t == null ? '' : t); try{ if(typeof rtxStripEmoji === 'function') t = rtxStripEmoji(t); }catch(e){} return t.replace(/\s+/g, ' ').trim(); };
    if(slot === 'shop'){
      var it = a.shop;
      if(!it || !it.n) return null;
      // ★ 2026-10-16 (YJ: "쿠팡도 식당·카페처럼 — 제품명 + 감성 한 줄, 분류·쿠팡 표기는 지워줘"): 첫 줄 = 상품 이름, 둘째 줄 = 지금 날씨·요일·시간에 맞춘 감성 한마디(rtxShopLine). m(분류·쿠팡)은 비운다.
      var line = '', say = '';
      try{ if(typeof rtxShopLine === 'function' && a.cx) line = rtxShopLine(it, a.cx) || ''; }catch(e){}
      try{
        var cxs = a.cx || {};
        if(typeof rtxShopSay === 'function') say = rtxShopSay(it, { temp: cxs.temp, rain: cxs.rain, weekend: !!cxs.weekend });
      }catch(e){}
      var shopB = line || say;
      return { k: 'shop', a: clean(it.n), b: clean(shopB), m: rtxTeaser('shop', a.cx), go: '상품 보기' };      // s380(YJ: 상품이면 버튼 이름을 '<상품명> 보기' 대신 '상품 보기'로)
    }
    var sl = (slot === 'morning') ? 'morning' : (slot === 'lunch' ? 'lunch' : (a.dinner ? 'dinner' : 'night'));
    var list = null;
    list = RTX_FOOD;
    var find = function(n){ if(list) for(var i = 0; i < list.length; i++) if(list[i] && list[i].n === n) return list[i]; return null; };
    var pl = a.place, nm = '', info = null, byMenu = false;
    if(sl !== 'morning' && a.spots && a.spots.length){ nm = a.spots[0]; info = find(nm); byMenu = true; }
    else if(pl && pl.n){ nm = pl.n; info = pl; }
    else if(a.spots && a.spots[0]){ nm = a.spots[0]; info = find(nm); byMenu = (sl !== 'morning'); }
    if(!nm){
      // ★ 2026-10-30 s350 (YJ: "추천이 나와서 눌렀더니 이상한 글자(🚇 하차 6분 전 · 아라 🍽️)가 카카오맵 검색창에 들어간다 — 추천해 주는 식당·카페를 보여줘"):
      //   도착지 주변 가게 목록을 못 받아 구체적인 가게를 못 골랐어도 줄은 만든다 — [보기]는 지도에서 '<메뉴> 맛집'(아침은 '카페')을 도착지 좌표 근처로 찾는다. 안내 문구(제목)를 검색어로 쓰지 않는다.
      var cafeS = (sl === 'morning'), wd = clean(a.menu || '');
      var qS = cafeS ? '카페' : (wd ? wd + ' 맛집' : '맛집');
      var dS = '';
      try{ if(typeof rtxHook === 'function') dS = String(rtxHook(sl, a.cx, wd).t || '').replace(/\s*어때요\??$/, '').trim(); }catch(e){}
      dS = clean(dS ? dS + ((wd && dS.indexOf(wd) < 0) ? ', ' + wd + ' 어때요?' : '') : (wd ? wd + ' 어때요?' : (cafeS ? '내리자마자 근처 카페에 들러보세요' : '내리는 길에 한 끼 챙기세요')));
      return { k: cafeS ? 'cafe' : 'food', a: clean((destStn ? destStn + ' ' : '근처 ') + qS), b: dS, m: rtxTeaser(sl, a.cx), go: cafeS ? '카페 보기' : '맛집 보기', q: qS, pn: '', piIdx: -1 };
    }
    var catTail = info ? String(info.c || '').split('>').pop().trim() : '';
    var word = (sl === 'morning' || byMenu) ? (a.menu || catTail) : (catTail || a.menu || '');
    var hk = '';
    try{ if(typeof rtxHook === 'function') hk = rtxHook(sl, a.cx, word).t || ''; }catch(e){}
    // ★ 2026-10-16 (YJ: "식당명·추천메뉴 / 감성적으로 메뉴 추천, 카페도 날씨·일자 문구로 메뉴 추천, 거리·종류는 지워줘")
    //   첫 줄 = "가게 이름 · 추천 메뉴" · 둘째 줄 = 날씨·요일·월급날에 맞춘 감성 문구 + 그 메뉴 권유 한 문장. m(거리·종류·걸어서 N분)은 비운다.
    var d = String(hk || '').replace(/\s*어때요\??$/, '').trim();
    if(!word){
      if(!d) d = rtxVar(RTX_FOOD_PITCH_DEFAULT, a.cx, nm.length);
    } else if(!d){
      var pitch = '', ptxt = (catTail || '') + ' ' + word + ' ' + (info ? String(info.c || '') : '');
      for(var pi = 0; pi < RTX_FOOD_PITCH.length && !pitch; pi++){
        if(RTX_FOOD_PITCH[pi][0].test(ptxt)) pitch = rtxVar(RTX_FOOD_PITCH[pi][1], a.cx, nm.length);
      }
      d = pitch ? (pitch + '. ' + word + ' 어때요?') : (word + ' 어때요?');
    } else if(d.slice(-word.length) === word){
      d += ' 어때요?';                                   // "…점심은 국밥" → "…점심은 국밥 어때요?"
    } else if(d.indexOf(word) >= 0){
      // 문구 안에 이미 메뉴가 있다(…로 데워요 등) — 그대로 둔다
    } else {
      d += (/[요죠다]$/.test(d) ? '. ' : ', ') + word + ' 어때요?';
    }
    return { k: (sl === 'morning' ? 'cafe' : 'food'), a: clean(word ? nm + ' · ' + word : nm), b: clean(d), m: rtxTeaser(sl, a.cx), go: rtxGoLabel(nm), q: clean(nm), pn: nm, piIdx: (list && info) ? list.indexOf(info) : -1 };   // pn·pi: [맛집 보기]가 앱에서 그 가게를 열 때 쓴다
  }catch(e){ return null; }
}

function rtxStripEmoji(t){
  if(t==null) return '';
  // 이모지/기호(그림문자) 제거 후 중복 공백 정리
  return String(t)
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/(^|>)\s+/g, '$1')
    .trim();
}



// ══════ 여기부터는 엔진 쪽에서 새로 쓴 부분 — 예전 웹 코드와 같은 순서·같은 규칙(무작위만 씨앗으로) ══════

// 날씨·요일·시간 상황(문구 엔진이 읽는 값) — 예전 _arrCx
function rtxCx(arrMs, wx) {
  var k = rtxKst(arrMs);
  var n = function (v) { return (v != null && isFinite(v)) ? Math.round(v) : null; };
  var temp = wx ? n(wx.temp) : null, feel = (wx && n(wx.feel) != null) ? n(wx.feel) : temp;
  var tmin = wx ? n(wx.tmin) : null, tmax = wx ? n(wx.tmax) : null;
  var rain = (wx && wx.rain != null && isFinite(wx.rain)) ? Math.round(wx.rain) : -1;
  var txt = (wx && wx.txt) ? String(wx.txt) : '';
  var dow = k.dow, dom = k.d, tmr = (dow + 1) % 7;
  var range = (tmin != null && tmax != null) ? (tmax - tmin) : null;
  return {
    h: k.h, dow: dow, dom: dom, mon: dow === 1, fri: dow === 5, sat: dow === 6, sun: dow === 0,
    weekend: dow === 0 || dow === 6,
    tmrRest: tmr === 0 || tmr === 6,              // 내일이 토·일
    tmrWork: tmr >= 1 && tmr <= 5,
    payday: dom >= 24 && dom <= 26,
    temp: temp, feel: feel, tmin: tmin, tmax: tmax, range: range, rain: rain, txt: txt,
    snowy: /눈/.test(txt),
    rainy: rain >= 50 || /비|소나기|눈/.test(txt),
    rainSoon: rain >= 30,
    freezing: feel != null && feel <= 0,
    cold: feel != null && feel <= 8,
    cool: feel != null && feel <= 16,
    warm: temp != null && temp >= 22,
    hot: temp != null && temp >= 27,
    swing: range != null && range >= 10,
    month: k.mo + 1
  };
}
// 같은 날·같은 시각엔 같은 문구, 날짜가 바뀌면 다른 문구 — 예전 _arrVar (오늘 = 한국시간)
function rtxVar(list, cx, salt) {
  if (!list || !list.length) return '';
  var seed = RTX_TODAY.y * 400 + (RTX_TODAY.mo + 1) * 31 + RTX_TODAY.d + (cx && cx.h || 0) * 3 + (salt || 0);
  return list[Math.abs(seed) % list.length];
}
// slot: 'morning' | 'lunch' | 'dinner' | 'night' | 'shop' → { t: 문구, strong: 상황 규칙에 맞았는지 } — 예전 _arrHook
function rtxHook(slot, cx, menu) {
  var rules = RTX_HOOKS[slot] || [], i, list = null;
  for (i = 0; i < rules.length; i++) {
    var ok = false; try { ok = !!rules[i][0](cx); } catch (e) {}
    if (ok) { list = rules[i][1]; break; }
  }
  var strong = !!list;
  if (!list) list = RTX_HOOK_DEFAULT[slot] || [''];
  return { t: rtxFill(rtxVar(list, cx, slot.length), cx, menu), strong: strong };
}
// 날씨에 맞는 아침 음료 — 예전 _arrPickDrink
function rtxPickDrink(cx) {
  try {
    if (cx && (cx.hot || (cx.warm && !cx.rainy))) return RTX_DRINKS_ICE[Math.floor(RTX_RND() * RTX_DRINKS_ICE.length)];
    if (cx && (cx.cool || cx.rainy || cx.snowy)) return RTX_DRINKS_WARM[Math.floor(RTX_RND() * RTX_DRINKS_WARM.length)];
  } catch (e) {}
  return RTX_DRINKS[Math.floor(RTX_RND() * RTX_DRINKS.length)];
}
// 목록(food)에서 메뉴를 파는 가게 이름 — 예전 _arrSpotsFor
function rtxSpotsFor(food, menu, kind, n) {
  try {
    var arr = food;
    if (!arr || !arr.length) return [];
    var radius = (kind === 'cafe') ? RTX_CAFE_M : RTX_NIGHT_M;
    var kws = (kind === 'cafe') ? ['카페', '커피', '베이커리', '브런치', '디저트', '제과'] : (RTX_MENU_KW[menu] || [menu]);
    var list = arr.filter(function (it) {
      if (!it || !it.n) return false;
      if (it.d == null || !(it.d <= radius) || !(it.d <= RTX_MAX_M)) return false;   // s503: 거리 모르는 가게도 뺀다(멀리 있는 가게가 섞여 들어왔다)
      var c = String(it.c || ''), nm = String(it.n || '');
      return kws.some(function (k) { return c.indexOf(k) >= 0 || (k.length >= 2 && nm.indexOf(k) >= 0); });
    });
    if (!list.length) return [];
    list.sort(function (a, b) { return (a.d == null ? 1e9 : a.d) - (b.d == null ? 1e9 : b.d); });
    var pool = list.slice(0, Math.max(n || 2, 6));
    var out = [];
    while (pool.length && out.length < (n || 2)) {
      var k = Math.floor(RTX_RND() * pool.length);
      var nmk = pool.splice(k, 1)[0].n;
      if (out.indexOf(nmk) < 0) out.push(nmk);
    }
    return out;
  } catch (e) { return []; }
}
// 하차지 주변에서 실제로 파는 메뉴만 추린다 — 예전 _arrMenusWithSpots
function rtxMenusWithSpots(food, pool) {
  try { return (pool || RTX_NIGHT_MENU).filter(function (m) { return rtxSpotsFor(food, m, 'night', 1).length > 0; }); }
  catch (e) { return []; }
}
// ★ s259 (YJ: "그날의 날씨 · 요일(평일·주말)에 따라 추천 음식을 다르게"): 메뉴를 무작위가 아니라 날씨·요일·월급날 가중치로 고른다(씨앗 무작위라 같은 입력이면 같은 결과).
//   추우면(체감 8도 이하·비·눈) 국물 · 더우면(27도 이상) 시원·가벼운 것 · 주말엔 여유로운 한 끼 · 평일 점심은 빠른 한 끼 · 금요일·월급날·주말 저녁엔 보상 메뉴 · 월요일엔 뜨끈한 것.
var RTX_W_SOUP = ['국밥', '부대찌개', '라멘', '쌀국수', '마라탕'];
var RTX_W_COOL = ['초밥', '회', '쌀국수', '덮밥'];
var RTX_W_RAIN = ['부대찌개', '마라탕', '떡볶이', '국밥', '라멘', '치킨', '파스타'];
var RTX_W_QUICK = ['덮밥', '국밥', '돈가스', '라멘', '만두', '햄버거', '떡볶이'];
var RTX_W_RELAX = ['파스타', '피자', '삼겹살', '초밥', '돈가스', '쌀국수'];
var RTX_W_TREAT = ['삼겹살', '곱창', '족발', '회', '치킨', '초밥'];
function rtxMenuWeight(m, cx, slot) {
  cx = cx || {};
  var w = 1, has = function (arr) { return arr.indexOf(m) >= 0; };
  var coldish = !!(cx.cold || cx.freezing || cx.rainy || cx.snowy);
  if (coldish) { if (has(RTX_W_SOUP)) w += (cx.freezing || cx.cold) ? 3 : 2; if (cx.rainy && has(RTX_W_RAIN)) w += 3; }
  if (cx.hot) { if (has(RTX_W_COOL)) w += 3; if (has(RTX_W_SOUP) && m !== '쌀국수') w -= 0.8; }
  else if (cx.warm && !cx.rainy && has(RTX_W_COOL)) w += 1;
  if (cx.weekend) { if (has(RTX_W_RELAX)) w += 2; if (slot !== 'lunch' && has(RTX_W_TREAT)) w += 1; }
  else {
    if (slot === 'lunch' && has(RTX_W_QUICK)) w += 2;
    if ((cx.fri || cx.payday) && slot !== 'lunch' && has(RTX_W_TREAT)) w += 2.5;
    if (cx.mon && has(RTX_W_SOUP)) w += 1;
  }
  return Math.max(0.2, w) * rtxLearnBoost(m);      // s516 ①: 이 역 · 시간대에서 사람들이 실제로 눌러 본 메뉴는 더 자주(학습값이 없으면 1배 — 예전 그대로)
}
// ★ s516 ① 하차역 추천 학습(YJ: "자체 AI 로 마케팅"): /learn/ev 로 모은 '보였다 · 눌렀다'의 클릭률을 표본 수로 다듬어(learnBoost) 메뉴 가중치에 곱한다. 무작위 뽑기는 그대로라 새 메뉴도 계속 시험된다.
var RTX_LEARN = null;
function rtxLearnBoost(m) {
  if (!RTX_LEARN || !RTX_LEARN.items || !(RTX_LEARN.base > 0)) return 1;
  var f = (typeof learnBoost === 'function') ? learnBoost : (function () { try { return require('./learn').learnBoost; } catch (e) { return null; } })();
  return f ? f(RTX_LEARN.items[m], RTX_LEARN.base) : 1;
}
function rtxPickMenu(list, cx, slot) {
  if (!list || !list.length) return '';
  var ws = list.map(function (m) { return rtxMenuWeight(m, cx, slot); }), tot = 0, i;
  for (i = 0; i < ws.length; i++) tot += ws[i];
  var r = RTX_RND() * tot;
  for (i = 0; i < list.length; i++) { r -= ws[i]; if (r < 0) return list[i]; }
  return list[list.length - 1];
}
// 고른 가게의 분류(예: 음식점 > 한식 > 국밥)에서 메뉴 이름 — 가게만 있고 메뉴가 없을 때 '가게 · 메뉴'를 짝지어 보여 주려고
function rtxMenuFromCat(cat, pool) {
  var c = String(cat || ''), i, k, kws;
  for (i = 0; i < (pool || []).length; i++) { kws = RTX_MENU_KW[pool[i]] || [pool[i]]; for (k = 0; k < kws.length; k++) if (kws[k].length >= 2 && c.indexOf(kws[k]) >= 0) return pool[i]; }
  var tail = c.split('>').pop().trim();
  return tail.slice(0, 12);
}
function rtxFindFood(food, name) { if (food) for (var i = 0; i < food.length; i++) if (food[i] && food[i].n === name) return food[i]; return null; }
// 가게 하나 고르기(최근 추천한 곳은 피한다) → { idx, it } 또는 null — 예전 _arrPickPlace
function rtxPickPlace(food, recent, kind) {
  try {
    var arr = food;
    if (!arr || !arr.length) return null;
    var radius = (kind === 'cafe') ? RTX_CAFE_M : RTX_NIGHT_M;
    var re = (kind === 'cafe') ? RTX_CAFE_RE : RTX_NIGHT_RE;
    var list = [];
    arr.forEach(function (it, idx) {
      if (!it || !it.n) return;
      if (it.d == null || !(it.d <= radius)) return;
      if (re.test(String(it.c || ''))) list.push({ idx: idx, it: it });
    });
    // ★ s351 (YJ: "카페나 맛집은 무조건 연동"): 반경 안에 없으면(한적한 역) 받아 온 목록 중 가장 가까운 곳으로 — 가게를 못 고르고 글만 보내지 않는다
    // ★ s503 (YJ: "맛집추천이 너무 멀어 반경 1km로 제한"): 그 '가장 가까운 곳'도 1km(RTX_MAX_M) 안에서만 — 없으면 가게 없이 '<메뉴> 맛집'을 도착지 근처로 찾게 한다
    if (!list.length) {
      arr.forEach(function (it, idx) { if (it && it.n && it.d != null && it.d <= RTX_MAX_M && re.test(String(it.c || ''))) list.push({ idx: idx, it: it }); });
      list.sort(function (x, y) { return (x.it.d == null ? 1e9 : x.it.d) - (y.it.d == null ? 1e9 : y.it.d); });
      list = list.slice(0, 5);
    }
    if (!list.length) return null;
    var fresh = list.filter(function (x) { return recent.indexOf(x.it.n) < 0; });
    var pool = fresh.length ? fresh : list;
    return pool[Math.floor(RTX_RND() * pool.length)] || null;
  } catch (e) { return null; }
}

// 알림 본문 만들기 — 예전 _arrBuildAlert 와 같은 줄·같은 순서(가게 목록·날씨·최근 기록·쇼핑 상품은 입력으로 받는다)
function rtxBuild(inp) {
  var arrMs = Number(inp.arrMs), nowMs = Number(inp.nowMs);
  var slot = rtxArrFn('slot')(arrMs);
  if (slot === 'none') return { v: RTX_V, slot: 'none' };
  var destStn = inp.dest || '';
  var food = inp.food, recent = inp.recent || [];
  var remMin = rtxArrFn('remain')(arrMs, nowMs);
  var isDinner = (slot === 'night') && rtxArrFn('dinner')(arrMs);
  var ak = rtxKst(arrMs);
  var hhmm = ('0' + ak.h).slice(-2) + ':' + ('0' + ak.mi).slice(-2);
  var cx = rtxCx(arrMs, inp.weather || null);
  RTX_RND = rtxMulberry(inp.seed);
  var nk = rtxKst(nowMs); RTX_TODAY = { y: nk.y, mo: nk.mo, d: nk.d };

  var lines = [];
  lines.push('하차 ' + remMin + '분 전이에요.');
  lines.push((destStn ? destStn + ' ' : '') + '도착 예정 ' + hhmm);
  lines.push('');

  // ── 19:31~24:00 · 쿠팡 아이템 추천 ──
  if (slot === 'shop') {
    var it = (inp.shop && inp.shop.n) ? inp.shop : null;
    var picked = null;
    if (!it && inp.pickShop) { picked = rtxPickShopItem(inp); if (picked) it = picked; }     // 앱이 고른 상품이 없으면 엔진이 고른다
    var shHook = rtxHook('shop', cx);
    lines.push(shHook.t);
    if (it) {
      lines.push('🛍 ' + it.n);
      var shWhy = rtxShopLine(it, cx);
      if (it._cat) lines.push('   ' + it._cat + ' · ' + shWhy);
      else lines.push('   ' + shWhy);
    } else {
      lines.push('🛍 오늘 밤 둘러볼 만한 것들을 골라뒀어요');
    }
    lines.push('');
    lines.push(RTX_CLOSE_EVE[Math.floor(RTX_RND() * RTX_CLOSE_EVE.length)]);
    var shopOut = {
      v: RTX_V, title: '🚉 하차 ' + remMin + '분 전' + (destStn ? ' · ' + destStn : '') + ' 🛍',
      body: lines.join('\n'), kind: 'shop', slot: slot, remMin: remMin,
      shop: !!it, hook: shHook.t, hookStrong: shHook.strong, cx: cx
    };
    if (picked) shopOut.shopItem = picked;                                           // 엔진이 고른 상품(링크·그림 포함)
    else if (inp.pickShop && !(inp.shop && inp.shop.n)) shopOut.shopMiss = true;      // 못 골랐다 → 앱이 예전 규칙으로 고르고 다시 묻는다
    return shopOut;
  }

  var isLunch = (slot === 'lunch');
  var isMorn = (slot === 'morning');
  var pl = rtxPickPlace(food, recent, (isLunch || isDinner) ? 'food' : (isMorn ? 'cafe' : 'night'));
  var place = pl ? pl.it : null;
  var menu;
  if (isMorn) {
    menu = rtxPickDrink(cx);
  } else {
    var _menuPool = isLunch ? RTX_LUNCH_MENU : (isDinner ? RTX_DINNER_MENU : RTX_NIGHT_MENU);
    var _avail = rtxMenusWithSpots(food, _menuPool);
    var _wslot = isLunch ? 'lunch' : (isDinner ? 'dinner' : 'night');
    if (_avail.length) {
      menu = rtxPickMenu(_avail, cx, _wslot);                                     // s259: 날씨·요일 가중치로(주변에서 실제로 파는 메뉴 중에서)
    } else {
      var cat = place ? String(place.c || '') : '';
      var matched = _menuPool.filter(function (m) { return cat.indexOf(m) >= 0; });
      menu = matched.length ? matched[0] : rtxPickMenu(_menuPool, cx, _wslot);
    }
  }
  var spots = rtxSpotsFor(food, menu, isMorn ? 'cafe' : 'night', isMorn ? 2 : 3);
  if (!isMorn && !spots.length && place) {                                         // s259 (YJ: 식당을 추천하면 먹을 것도 같이): 메뉴를 파는 가게가 없어 가게만 고른 경우 — 그 가게의 분류에서 메뉴를 뽑아 짝을 맞춘다
    var _pm = rtxMenuFromCat(place.c, isLunch ? RTX_LUNCH_MENU : (isDinner ? RTX_DINNER_MENU : RTX_NIGHT_MENU));
    if (_pm) menu = _pm;
  }
  var brunch = isMorn ? RTX_BRUNCH[Math.floor(RTX_RND() * RTX_BRUNCH.length)] : '';

  var hk = rtxHook(isMorn ? 'morning' : (isLunch ? 'lunch' : (isDinner ? 'dinner' : 'night')), cx, menu);
  lines.push(hk.t);

  if (isLunch) {
    lines.push('🍚 오늘의 점심 · ' + menu);                                          // s259: 메뉴 + 파는 가게를 같이
    var lp = spots.length ? rtxFindFood(food, spots[0]) : null;
    if (spots.length) {
      var d5 = (lp && lp.d != null) ? (' ' + lp.d + 'm') : '';
      lines.push('   근처에서 드실 거면 · ' + spots.join(', ') + (spots.length === 1 ? d5 : ''));
    } else if (place) {
      var d3 = (place.d != null) ? (place.d + 'm') : '가까운 곳';
      lines.push('   ' + place.n + ' · ' + d3 + (place.c ? ' · ' + place.c : ''));
    } else {
      lines.push('   내리는 길에 한 끼 챙기세요');
    }
  } else if (isMorn) {
    lines.push('☕ 오늘의 아침 · ' + menu + ' + ' + brunch);
    if (place) {
      var dist = (place.d != null) ? (place.d + 'm') : (RTX_CAFE_M + 'm 이내');
      lines.push('   ' + place.n + ' · ' + dist + (place.c ? ' · ' + place.c : ''));
    } else {
      lines.push('   내리자마자 근처 카페에 들러보세요');
    }
  } else if (isDinner) {
    lines.push('🍽 오늘의 저녁 · ' + menu);
    lines.push('   내리는 길에 들러 든든히 드세요');
    if (spots.length) {
      lines.push('   근처에서 드실 거면 · ' + spots.join(', '));
    } else if (place) {
      var d4 = (place.d != null) ? (place.d + 'm') : (RTX_NIGHT_M + 'm 이내');
      lines.push('   근처에서 드실 거면 · ' + place.n + ' ' + d4);
    }
  } else {
    lines.push('🍗 오늘의 야식 · ' + menu);
    lines.push('   도착할 때쯤 받도록 미리 시켜 둘 수 있어요');
    if (spots.length) {
      lines.push('   근처에서 드실 거면 · ' + spots.join(', '));
    } else if (place) {
      var d2 = (place.d != null) ? (place.d + 'm') : (RTX_NIGHT_M + 'm 이내');
      lines.push('   근처에서 드실 거면 · ' + place.n + ' ' + d2);
    }
  }
  lines.push('');
  lines.push((isMorn || isLunch)
    ? RTX_CHEER_MORN[Math.floor(RTX_RND() * RTX_CHEER_MORN.length)]
    : RTX_CLOSE_EVE[Math.floor(RTX_RND() * RTX_CLOSE_EVE.length)]);

  return {
    v: RTX_V,
    title: '🚉 하차 ' + remMin + '분 전' + (destStn ? ' · ' + destStn : '')
      + (isLunch ? ' 🍚' : (isMorn ? ' ☕' : (isDinner ? ' 🍽' : ' 🍗'))),
    body: lines.join('\n'),
    kind: isLunch ? 'lunch' : (isMorn ? 'cafe' : (isDinner ? 'dinner' : 'night')),
    slot: slot, remMin: remMin, dinner: isDinner,
    menu: menu, brunch: brunch,
    spots: spots,
    placeIdx: pl ? pl.idx : -1,
    hook: hk.t, hookStrong: hk.strong, cx: cx
  };
}

// 입력 다듬기(길이·형 제한) — 이상한 값이 와도 죽지 않게
function rtxStr(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
function rtxNum(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
function rtxClean(b) {
  b = (b && typeof b === 'object') ? b : {};
  var wx = (b.weather && typeof b.weather === 'object') ? { temp: rtxNum(b.weather.temp), feel: rtxNum(b.weather.feel), tmin: rtxNum(b.weather.tmin), tmax: rtxNum(b.weather.tmax), rain: rtxNum(b.weather.rain), txt: rtxStr(b.weather.txt, 40) } : null;
  var food = null;
  if (Array.isArray(b.food)) food = b.food.slice(0, 300).map(function (x) { x = (x && typeof x === 'object') ? x : {}; return { n: rtxStr(x.n, 60), c: rtxStr(x.c, 100), d: rtxNum(x.d) }; });
  var recent = Array.isArray(b.recent) ? b.recent.slice(0, 40).map(function (x) { return rtxStr(x, 60); }) : [];
  var sh = (b.shop && typeof b.shop === 'object' && typeof b.shop.n === 'string' && b.shop.n) ? { n: rtxStr(b.shop.n, 120), _t: rtxStr(b.shop._t, 30), _cat: rtxStr(b.shop._cat, 40) } : null;
  var shopRecent = Array.isArray(b.shopRecent) ? b.shopRecent.slice(0, 40).map(function (x) { return rtxStr(x, 120); }) : [];
  return { arrMs: Number(b.arrMs), nowMs: Number(b.nowMs), dest: rtxStr(b.dest, 60), weather: wx, food: food, recent: recent, shop: sh, seed: Number(b.seed),
           aiCopy: b.aiCopy === 1 || b.aiCopy === true, pickShop: b.pickShop === 1 || b.pickShop === true, shopRecent: shopRecent, foodPref: b.foodPref === 'server' ? 'server' : '', loc: rtxLoc(b.loc), ext: null };
}
// 도착지 좌표(역·정류장 좌표 — 집·직장 좌표가 아니다). 한국 범위 밖이거나 숫자가 아니면 없는 것으로 본다
function rtxLoc(v) {
  if (!v || typeof v !== 'object') return null;
  var la = Number(v.lat), ln = Number(v.lng);
  if (!isFinite(la) || !isFinite(ln) || la < 33 || la > 39 || ln < 124 || ln > 132) return null;
  return { lat: Math.round(la * 100000) / 100000, lng: Math.round(ln * 100000) / 100000 };
}
// 쿠팡 상품 고르기 — 쇼핑 엔진(shop.js)의 추천 100선에서 위 30개 중 최근 추천하지 않은 것 하나(예전 웹 _arrPickShopItem 과 같은 규칙, 무작위만 씨앗으로)
function rtxShopFn(name) { var f = (name === 'pick') ? (typeof shopPick === 'function' ? shopPick : null) : (typeof shopClock === 'function' ? shopClock : null); if (f) return f; var m = require('./shop'); return name === 'pick' ? m.shopPick : m.shopClock; }
function rtxPickShopItem(inp) {
  try {
    var ex = inp.ext && inp.ext.shop;
    if (!ex || !ex.data) return null;
    var pick = rtxShopFn('pick')(ex.data, rtxShopFn('clock')(inp.nowMs, 540), inp.weather || null, ex.cfg || null);
    var dry = !(pick && pick.ctx && pick.ctx.wet);
    var rec = (pick && pick.rec) ? pick.rec.filter(function (x) { return !(dry && (x._t === '우천대비' || /우산|레인|장화|우비|판초|빗물|방수/.test(String(x.n || '')))); }).slice(0, 30) : [];     // 비 안 오는 날(날씨를 못 받은 때도)엔 우산·레인부츠 류를 고르지 않는다
    if (!rec.length) return null;
    var recent = inp.shopRecent || [];
    var pool = rec.filter(function (x) { return recent.indexOf(x.n) < 0; });
    if (!pool.length) pool = rec;
    var it = pool[Math.floor(RTX_RND() * pool.length)];
    if (!it || !it.n || typeof it.u !== 'string' || !/^https?:\/\//i.test(it.u)) return null;     // 링크가 이상한 상품은 쓰지 않는다
    return { n: rtxStr(it.n, 120), u: it.u, i: (typeof it.i === 'string' && /^https?:\/\//i.test(it.i)) ? it.i : '', _cat: rtxStr(it._cat, 40), _t: rtxStr(it._t, 30) };
  } catch (e) { return null; }
}
function recoAlert(b, ext) {
  var inp = rtxClean(b);
  if (!isFinite(inp.arrMs) || !isFinite(inp.nowMs)) return { v: RTX_V, slot: 'none', bad: true };
  inp.ext = (ext && typeof ext === 'object') ? ext : {};
  // 가게 목록: 앱이 '서버 목록으로' 하라고 했고 엔진이 맛집 서버에서 받아 왔으면 그걸 쓴다(없으면 앱이 보낸 목록)
  var foodsOut = null;
  if (inp.foodPref === 'server' && inp.ext.foods && inp.ext.foods.length) {
    foodsOut = inp.ext.foods.slice(0, 200);
    inp.food = foodsOut.map(function (x) { return { n: x.n, c: x.c, d: x.d }; });
  }
  RTX_LEARN = (inp.ext.learn && typeof inp.ext.learn === 'object' && inp.ext.learn.items) ? inp.ext.learn : null;
  var r;
  try { r = rtxBuild(inp); } finally { RTX_LEARN = null; }
  if (r.slot === 'none') return r;
  try { var lkf = (typeof learnLkOf === 'function') ? learnLkOf : require('./learn').learnLkOf; r.lk = lkf(inp.dest, r.slot, r.kind === 'shop' ? '쇼핑' : (r.menu || '')); } catch (eL) { r.lk = ''; }      // s516 ①: 앱이 '보였다 · 눌렀다'와 함께 돌려줄 열쇠
  if (foodsOut && r.slot !== 'shop') r.foods = foodsOut;
  // ⑦ AI 위로 문구가 왔으면 본문 네 번째 줄을 바꾼다(작은 화면 문구·오버레이 줄은 아래에서 이 본문으로 만든다)
  var aiSub = rtxAiSubject(r, inp);
  if (aiSub && inp.ext.ai && typeof inp.ext.ai.text === 'string' && inp.ext.ai.text) {
    var ls = r.body.split('\n'); ls[3] = rtxFixJosa(inp.ext.ai.text, aiSub); r.body = ls.join('\n'); r.ai = true;
  }
  // 작은 화면 문구 · 오버레이 추천 줄 — 예전엔 알림을 보낸 뒤 웹이 알림 정보(a)로 따로 만들었다. 같은 정보로 엔진이 이어서 만든다(무작위 흐름도 이어진다).
  RTX_FOOD = inp.food;
  var a = { title: r.title, body: r.body, kind: r.kind, slot: r.slot, remMin: r.remMin, dinner: r.dinner, menu: r.menu, brunch: r.brunch, spots: r.spots,
            place: (r.placeIdx >= 0 && inp.food) ? inp.food[r.placeIdx] : null, hook: r.hook, hookStrong: r.hookStrong, cx: r.cx };
  if (r.kind === 'shop') { a.shop = r.shopItem || inp.shop || null; delete a.place; delete a.dinner; delete a.menu; delete a.brunch; delete a.spots; }
  try { r.pip = rtxPipText(a, r.slot, inp.dest, r.body); } catch (e) { r.pip = null; }
  try { r.ad = rtxAd(a, r.slot, inp.dest); } catch (e2) { r.ad = null; }
  return r;
}
// 본문의 한 줄이 AI 문구로 바뀐 경우: 작은 화면 문구만 다시
function recoPip(b) {
  b = (b && typeof b === 'object') ? b : {};
  var x = (b.a && typeof b.a === 'object') ? b.a : {};
  var nowMs = Number(b.nowMs);
  if (!isFinite(nowMs) || !x.cx || typeof x.cx !== 'object') return { v: RTX_V, pip: null, bad: true };
  RTX_RND = rtxMulberry(b.seed); var nk = rtxKst(nowMs); RTX_TODAY = { y: nk.y, mo: nk.mo, d: nk.d }; RTX_FOOD = null;
  var cx = {}; Object.keys(x.cx).forEach(function (k) { var v = x.cx[k]; if (typeof v === 'number' || typeof v === 'boolean' || v === null) cx[k] = v; else if (typeof v === 'string') cx[k] = v.slice(0, 40); });
  var a = { remMin: rtxNum(x.remMin), menu: rtxStr(x.menu, 40), brunch: rtxStr(x.brunch, 40), hook: rtxStr(x.hook, 80), dinner: x.dinner === true, cx: cx,
            spots: Array.isArray(x.spots) ? x.spots.slice(0, 5).map(function (s) { return rtxStr(s, 60); }) : [], shop: x.shopN ? { n: rtxStr(x.shopN, 120), _t: rtxStr(x.shopT, 30) } : null };
  var slot = rtxStr(b.slot, 10);
  return { v: RTX_V, pip: rtxPipText(a, slot, rtxStr(b.dest, 60), rtxStr(b.body, 2000)) };
}

// ── 바깥 자원(쇼핑 상품 목록 · 맛집 서버) — Worker 안에서만 부른다. 시험은 rtxSetLoaders 로 가짜를 끼운다 ──
var RTX_FOOD_URL = 'https://gildongmu-food.phg0643.workers.dev';
var RTX_FOOD_MEM = {};
var RTX_LOADERS = { shop: null, food: null, ai: null, wx: null, pub: null };
var RTX_ENV = null, RTX_CTX = null;   // s352: Worker 가 넘겨 준 env·ctx — 공공데이터(handleFoodPub)를 같은 Worker 안에서 바로 부르는 데 쓴다
function rtxSetLoaders(o) { RTX_LOADERS = { shop: (o && o.shop) || null, food: (o && o.food) || null, ai: (o && o.ai) || null, wx: (o && o.wx) || null, pub: (o && o.pub) || null }; RTX_FOOD_MEM = {}; }
// ── ⑦ AI 위로 문구(저녁·야식·쇼핑) — 예전 웹 _arrAiCopy 와 같은 요청·같은 검사(서버가 '저녁/야식 × 메뉴'별로 미리 만들어 둔 문구를 하나 골라 준다) ──
var RTX_AI_URL = 'https://gentle-lab-7e47subway-api.phg0643.workers.dev';
var RTX_BAN_RE = /(정치|대통령|대선|총선|보궐|선거|후보\s*등록|국회|국정|의원|여당|야당|정당|민주당|국민의힘|개혁신당|진보당|장관|내각|청와대|탄핵|특검|검찰\s*수사|공수처|국정감사|시국|집회|시위|규탄|파업\s*투쟁|좌파|우파|보수\s*진영|진보\s*진영|친일|반일|반중|혐오|젠더\s*갈등|성별\s*갈등|페미|한남|한녀|종북|극우|극좌|이념)/;
// 서버 답 → 쓸 수 있는 한 줄(없으면 null): 문구 하나 꺼내기 · 공백 정리 · 따옴표 벗기기 · 60자 초과·금지어는 버린다
function rtxAiClean(d) {
  var msgs = d && (d.messages || d.msgs || d), txt = '';
  if (typeof d === 'string') txt = d;
  else if (Array.isArray(msgs) && msgs.length) { var m = msgs[0]; txt = (m && (m.text || m.msg)) || (typeof m === 'string' ? m : ''); }
  else if (d && typeof d.text === 'string') txt = d.text;
  if (typeof txt !== 'string') return null;
  txt = txt.replace(/\s+/g, ' ').trim().replace(/^["'“”]|["'“”]$/g, '');
  if (!txt || txt.length > 60) return null;
  if (RTX_BAN_RE.test(txt)) return null;
  return txt;
}
function rtxLoadAi(q) {
  if (RTX_LOADERS.ai) return Promise.resolve().then(function () { return RTX_LOADERS.ai(q); }).then(rtxAiClean, function () { return null; });
  if (RTX_ENV && RTX_ENV.AI && typeof contentSnackPick === 'function') return contentSnackPick(RTX_ENV, RTX_CTX, q).then(rtxAiClean, function () { return null; });      // s516 ④: 우리 서버 안 AI(Workers AI)가 미리 만들어 둔 줄 — 기다리지 않는다
  if (typeof fetch !== 'function') return Promise.resolve(null);
  var ac = (typeof AbortController === 'function') ? new AbortController() : null;
  var tm = ac ? setTimeout(function () { ac.abort(); }, 2500) : null;
  return fetch(RTX_AI_URL + '/ai-talk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ac ? ac.signal : undefined,
      body: JSON.stringify({ mode: 'nightsnack', menu: q.menu, dinner: !!q.dinner, min: q.min, station: q.station || '' }) })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (tm) clearTimeout(tm); return rtxAiClean(d); })
    .catch(function () { if (tm) clearTimeout(tm); return null; });
}
// AI 문구를 받을 만한 결과인가(저녁·야식·쇼핑 + 상황 문구가 약함 + 본문이 네 줄 이상)와 그때의 '주제'(쇼핑이면 상품 이름 · 아니면 메뉴)
function rtxAiSubject(r, inp) {
  if (!r || (r.slot !== 'night' && r.slot !== 'shop') || r.hookStrong || typeof r.body !== 'string' || r.body.split('\n').length <= 3) return null;
  if (r.slot === 'shop') { var it = r.shopItem || (inp && inp.shop) || null; return (it && it.n) ? it.n : '작은 선물'; }
  return r.menu || null;
}
function rtxLoadShop() {
  if (RTX_LOADERS.shop) return Promise.resolve().then(RTX_LOADERS.shop).catch(function () { return null; });
  if (typeof shopLoad !== 'function') return Promise.resolve(null);
  return shopLoad().then(function (m) { return (m && m.data) ? { data: m.data, cfg: m.cfg || null } : null; }, function () { return null; });
}
function rtxHav(la1, lo1, la2, lo2) {
  var R = 6371000, r = Math.PI / 180, dA = (la2 - la1) * r, dO = (lo2 - lo1) * r;
  var h = Math.sin(dA / 2) * Math.sin(dA / 2) + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dO / 2) * Math.sin(dO / 2);
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}
// s352 (YJ: "맛집탭에 나온다면 거기서 채택 — 전국이 그렇게"): 맛집 탭이 쓰는 공공데이터(/food-pub 과 같은 행)를 {n,c,a,d} 로 바꾼다.
function rtxPubRows(rows, loc) {
  var out = [];
  if (!Array.isArray(rows)) return out;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i]; if (!r || typeof r !== 'object') continue;
    var nm = rtxStr(r.bizesNm, 60); if (!nm) continue;
    var la = Number(r.lat), lo = Number(r.lon);
    var c = (rtxStr(r.indsMclsNm, 40) + ' ' + rtxStr(r.indsSclsNm, 40)).replace(/\s+/g, ' ').trim();
    out.push({ n: nm, c: c, a: rtxStr(r.rdnmAdr, 120) || rtxStr(r.lnoAdr, 120), d: (isFinite(la) && isFinite(lo) && la && lo) ? rtxHav(loc.lat, loc.lng, la, lo) : null });
  }
  return out;
}
function rtxLoadPub(loc) {
  if (RTX_LOADERS.pub) return Promise.resolve().then(function () { return RTX_LOADERS.pub(loc); }).then(function (rows) { return rtxPubRows(rows, loc); }, function () { return []; });
  if (!RTX_ENV || typeof handleFoodPub !== 'function' || typeof Request !== 'function') return Promise.resolve([]);
  var guard = new Promise(function (res) { setTimeout(function () { res(null); }, 4000); });
  var job = Promise.resolve().then(function () {
    return handleFoodPub(new Request('https://reco.local/food-pub?lat=' + loc.lat + '&lng=' + loc.lng), RTX_ENV, RTX_CTX);
  }).then(function (res) { return res && res.ok ? res.json() : null; })
    .then(function (j) { var it = j && j.response && j.response.body && j.response.body.items; return rtxPubRows(it, loc); })
    .catch(function () { return []; });
  return Promise.race([job, guard]).then(function (v) { return v || []; });
}
// 두 목록을 이름+주소 앞부분으로 겹침 없이 합친다(서버 쪽 먼저)
function rtxMergeFood(a, b) {
  var seen = {}, out = [];
  var add = function (x) { var k = (x.n || '').replace(/\s+/g, '') + '|' + (x.a || '').slice(0, 8); if (seen[k]) return; seen[k] = 1; out.push(x); };
  (a || []).forEach(add); (b || []).forEach(add);
  return out;
}
function rtxLoadFood(loc) {
  if (RTX_LOADERS.food) return Promise.resolve().then(function () { return RTX_LOADERS.food(loc); }).catch(function () { return null; }).then(function (srv) {
    // 시험용 loader 도 공공데이터 loader 가 있으면 같이 합친다
    if (!RTX_LOADERS.pub) return srv;
    return rtxLoadPub(loc).then(function (pb) { var m = rtxMergeFood(srv, pb); return m.length ? m : null; });
  });
  var key = loc.lat + ',' + loc.lng, now = Date.now(), hit = RTX_FOOD_MEM[key];
  if (hit && now - hit.ts < 600000) return Promise.resolve(hit.items);
  if (typeof fetch !== 'function') return Promise.resolve(null);
  // ★ s351/s352: 맛집 탭과 같은 두 자료(맛집 서버 r=1500 limit=400 + 공공데이터)를 함께 받아 합친다. 서버가 느리거나 비어도 공공데이터로 채운다.
  var one = function (r, ms) {
    var ac = (typeof AbortController === 'function') ? new AbortController() : null;
    var tm = ac ? setTimeout(function () { ac.abort(); }, ms) : null;
    return fetch(RTX_FOOD_URL + '/food?lat=' + loc.lat + '&lng=' + loc.lng + '&r=' + r + '&limit=400', ac ? { signal: ac.signal } : undefined)
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (d) {
        if (tm) clearTimeout(tm);
        return (d && Array.isArray(d.items)) ? d.items.slice(0, 400).map(function (x) { x = (x && typeof x === 'object') ? x : {}; return { n: rtxStr(x.n, 60), c: rtxStr(x.c, 100), a: rtxStr(x.a, 120), d: rtxNum(x.d) }; }).filter(function (x) { return !!x.n; }) : [];
      })
      .catch(function () { if (tm) clearTimeout(tm); return []; });
  };
  var srvP = one(1500, 3000);   // s503: 추천은 1km 안에서만 고르니 3km 로 다시 받지 않는다
  return Promise.all([srvP, rtxLoadPub(loc)]).then(function (r2) {
    var it = rtxMergeFood(r2[0], r2[1]);
    if (!it.length) return null;
    if (Object.keys(RTX_FOOD_MEM).length > 40) RTX_FOOD_MEM = {};
    RTX_FOOD_MEM[key] = { ts: now, items: it };
    return it;
  });
}

// s237: 앱은 날씨를 안 보낸다 — 도착역(없으면 앱이 보낸 loc) 좌표의 날씨(Open-Meteo, 장면 엔진과 같은 sceneWeather · 10분 캐시)를 엔진이 받아 문구(문구 고르기 · 버튼 글)에 쓴다. 2.5초 안에 못 받으면 날씨 없이 만든다.
function rtxLoadWx(loc) {
  if (RTX_LOADERS.wx) return Promise.resolve().then(function () { return RTX_LOADERS.wx(loc); }).catch(function () { return null; });
  if (typeof sceneWeather !== 'function') return Promise.resolve(null);
  var guard = new Promise(function (res) { setTimeout(function () { res(null); }, 2500); });
  return Promise.race([Promise.resolve().then(function () { return sceneWeather(loc.lat, loc.lng); }).catch(function () { return null; }), guard]);
}

// ── Worker 연결부 — POST /reco-text {…} (handleFetch 에 길을 둔다) ──
function handleRecoText(request, env, ctx) {
  if (env) { RTX_ENV = env; RTX_CTX = ctx || null; }
  var H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store' };
  if (request.method === 'OPTIONS') return Promise.resolve(new Response(null, { status: 204, headers: H }));
  if (request.method !== 'POST') return Promise.resolve(new Response(JSON.stringify({ ok: false, error: 'POST only' }), { status: 405, headers: H }));
  return request.text().then(function (raw) {
    if (raw.length > 60000) return new Response(JSON.stringify({ ok: false, error: 'body-too-long' }), { status: 413, headers: H });
    var body;
    try { body = JSON.parse(raw); } catch (e0) { return new Response(JSON.stringify({ ok: false, error: 'bad-json' }), { status: 400, headers: H }); }
    var isPip = !!(body && body.op === 'pip');
    var needShop = false, loc = null, wxLoc = null;
    if (!isPip && body && typeof body === 'object') {
      try {
        var sl = rtxArrFn('slot')(Number(body.arrMs));
        needShop = sl === 'shop' && (body.pickShop === 1 || body.pickShop === true) && !(body.shop && body.shop.n);
        if (sl !== 'shop' && sl !== 'none' && body.foodPref === 'server') loc = rtxLoc(body.loc);
        if (sl !== 'none' && !(body.weather && typeof body.weather === 'object')) wxLoc = rtxLoc(body.loc);
      } catch (e1) { /* 시간대를 못 읽으면 아무것도 안 받는다 */ }
    }
    var lrn = null;
    try { if (!isPip && body && typeof body === 'object') { var sl2 = rtxArrFn('slot')(Number(body.arrMs)); if (sl2 !== 'none' && typeof learnRecoStats === 'function' && RTX_ENV) lrn = learnRecoStats(RTX_ENV, rtxStr(body.dest, 40), sl2).catch(function () { return null; }); } } catch (eLr) { lrn = null; }      // s516 ①
    return Promise.all([needShop ? rtxLoadShop() : null, loc ? rtxLoadFood(loc) : null, wxLoc ? rtxLoadWx(wxLoc) : null, lrn]).then(function (res) {
      if (res[2] && typeof res[2] === 'object') body.weather = { temp: res[2].temp, feel: res[2].feel, tmin: res[2].tmin, tmax: res[2].tmax, rain: res[2].rain, txt: res[2].txt };
      var out, ext = { shop: res[0], foods: res[1], learn: res[3] || null };
      try { out = isPip ? recoPip(body) : recoAlert(body, ext); } catch (e) { return new Response(JSON.stringify({ ok: false, error: String(e && e.message || e) }), { status: 500, headers: H }); }
      // ⑦ AI 위로 문구: 앱이 aiCopy:1 을 보냈고 받을 만한 결과면 AI 서버에서 한 줄 받아 같은 입력으로 다시 만든다(씨앗이 같아 나머지는 그대로)
      var aiQ = null;
      try { if (!isPip && body && (body.aiCopy === 1 || body.aiCopy === true)) { var sub = rtxAiSubject(out, rtxClean(body)); if (sub) aiQ = { menu: sub, dinner: !!out.dinner, min: out.remMin, station: rtxStr(body.dest, 60), slot: out.slot, seed: Number(body.seed) || 0 }; } } catch (eQ) { aiQ = null; }
      var fin = function (o) { o.ok = true; return new Response(JSON.stringify(o), { headers: H }); };
      if (!aiQ) return fin(out);
      return rtxLoadAi(aiQ).then(function (txt) {
        var o2 = out;
        if (txt) { try { ext.ai = { text: txt }; o2 = recoAlert(body, ext); } catch (e3) { o2 = out; } }
        o2.aiTried = true;
        return fin(o2);
      });
    });
  }, function () { return new Response(JSON.stringify({ ok: false, error: 'read-fail' }), { status: 400, headers: H }); });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { recoAlert: recoAlert, recoPip: recoPip, rtxCx: rtxCx, rtxHook: rtxHook, rtxShopLine: rtxShopLine, rtxFixJosa: rtxFixJosa, rtxAiClean: rtxAiClean, rtxAiSubject: rtxAiSubject, rtxMulberry: rtxMulberry, handleRecoText: handleRecoText, rtxSetLoaders: rtxSetLoaders, rtxPubRows: rtxPubRows, rtxMergeFood: rtxMergeFood, rtxGoLabel: rtxGoLabel, rtxTeaser: rtxTeaser, RTX_TEASE: RTX_TEASE, RTX_V: RTX_V };
