// Languages: English and Korean. Picks Korean automatically on Korean devices,
// remembers the player's choice, and fills every UI string and customer line.

export type Lang = 'en' | 'ko';

const KEY = 'eyeball-chef:lang';

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'ko') return saved;
  } catch {
    /* storage unavailable */
  }
  const device = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return device.toLowerCase().startsWith('ko') ? 'ko' : 'en';
}

let lang: Lang = detect();

export const getLang = (): Lang => lang;

export function setLang(next: Lang): void {
  lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* ignore */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = next;
}

const fill = (template: string, vars: Record<string, string | number> = {}): string =>
  template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));

// ---------- UI strings ----------

const EN = {
  'hud.day': 'Week {w} · Day {d}',
  'hud.served': 'Customers served',
  'hud.money': 'Money',
  'hud.rating': 'This week’s rating',
  'hud.ratingSoFar': 'This week so far: {stars} (need {need} to stay open)',
  'sound.on': 'Turn sound on',
  'sound.off': 'Turn sound off',
  'music.on': 'Turn music on',
  'music.off': 'Turn music off',
  'help.aria': 'How to play',

  'counter.toKitchen': 'To the kitchen →',
  'counter.next': 'Next customer',
  'counter.close': 'Close the shop',

  'home.first': 'Customers want their food cut to the gram.\nKeep them happy: every 7 days the shop gets a star review.',
  'home.waiting': '{n} customers are still waiting.',
  'home.today': '{n} customers are coming today. Weekly review in {d} days.',
  'home.todayLast': '{n} customers are coming today. Weekly review tonight.',
  'home.open': 'Open the shop',
  'home.keep': 'Keep serving',
  'home.upgrades': 'Upgrades',

  'sum.day': 'Week {w} · Day {d} complete',
  'sum.title': 'Closing time!',
  'sum.earned': 'Earned',
  'sum.tips': 'Tips',
  'sum.mood': 'Satisfaction',
  'sum.nextDay': 'Next day →',
  'sum.review': 'Weekly review →',

  'review.week': 'Week {w} review',
  'review.text': 'Average customer mood {avg} (★{pass} needs {need}). The shop stays open!',
  'review.harder': 'Week {w} gets harder:',
  'review.bar': '★4 now needs a mood of {to} (was {from})',
  'review.go': 'Start the new week →',

  'ending.eyebrow': 'The shop is closed',
  'ending.title': 'Customers protested',
  'ending.text': 'After a {s}-star week, angry customers marched on the counter with picket signs. The landlord changed the locks.',
  'ending.weeks': 'Weeks survived',
  'ending.days': 'Days open',
  'ending.best': 'Best week',
  'ending.new': 'Open a new shop',

  'kitchen.pantry': 'Pantry',
  'kitchen.serve': 'Serve →',
  'kitchen.nextItem': 'Next item →',
  'ticket.order': "{name}'s order",
  'ticket.critic': '🧐 Critic',
  'ticket.half': 'Half a {name}',
  'ticket.piece': '{t}g {name}',
  'ticket.onBoard': 'on board · whole {g}g',
  'ticket.wrongBoard': 'On board: whole {name}, {g}g',
  'hint.first': 'Drag all the way across to slice',

  'order.half': 'Cut in half',
  'order.piece': '{t}g piece',
  'bubble.critic': '🧐 Food critic · {name}',

  'result.wrong': '🟥 Wrong ingredient',
  'result.wanted': 'they wanted {name}',
  'result.scale': 'scale {g}g, ordered {t}g',
  'result.over': '({n}g over)',
  'result.under': '({n}g under)',
  'result.wrongItem': 'wrong item',
  'result.walkout': '⏳ Ran out of patience',
  'result.walkoutSub': 'they left without paying',

  'pay.tip': '+{m} tip',
  'pay.combo': '🔥 Combo x{n} +{m}',
  'pay.none': 'No charge',

  'grade.perfect': 'Perfect!',
  'grade.great': 'Great',
  'grade.ok': 'Not bad',
  'grade.miss': 'Way off',

  'temper.furious': 'Furious',
  'temper.grumpy': 'Grumpy',
  'temper.soso': 'So-so',
  'temper.cheerful': 'Cheerful',
  'temper.delighted': 'Delighted',
  'temper.critic': 'Critic',
  'grading.furious': 'strictest grading · huge tips',
  'grading.grumpy': 'strict grading · big tips',
  'grading.soso': 'normal grading',
  'grading.cheerful': 'easygoing',
  'grading.delighted': 'very easygoing',
  'grading.critic': 'food critic · very strict · counts double',

  'shop.title': 'Upgrades',
  'shop.done': 'Done',
  'shop.owned': 'Owned',
  'shop.buy': 'Buy for {m}',
  'shop.need': '{m} needed',

  'help.title': 'How to play',
  'help.p1': '🧑‍🍳 A customer comes to the counter and asks for food by weight. Some want two or three things.',
  'help.p2': '😠 Watch their mood gauge: grumpy customers judge strictly but tip big; happy ones are easygoing.',
  'help.p3': '🧺 In the kitchen, pick each ingredient from the pantry.',
  'help.p4': '🔪 Drag the knife all the way across it. It cuts exactly where you drag.',
  'help.p5': '⚖️ Tap the piece to serve. The scale shows how close you got, and the customer pays and tips.',
  'help.p6': '⏳ Be quick: customers leave without paying when their patience runs out.',
  'help.p7': '⭐ Every 7 days the shop gets a star review. Below 4 stars, customers protest and the shop closes.',
  'help.legend': '🟩 within 1% · 🟨 within 5% · 🟧 within 10% · 🟥 more',
  'help.close': "Let's cook",
  'help.reset': 'Start over',
  'reset.title': 'Start over?',
  'reset.text': "This erases your shop: money, upgrades and days played. You can't undo it.",
  'reset.cancel': 'Keep my shop',
  'reset.yes': 'Erase and start over',
  'lang.label': 'Language',

  'cut.miss': 'Missed! Slice across the food.',
  'cut.partial': 'Drag all the way through!',
  'cut.empty': 'Pick the ingredient from the pantry →',
  'cut.choose': 'Tap a piece to weigh it · drag across one to trim',

  'scene.sub': 'cut to order · by weight',
  'scene.closed': 'CLOSED',
  'scene.tips': 'TIPS',

  'ch.patience': 'Customers have less patience',
  'ch.three': 'Bigger orders: three items are common',
  'ch.furious': 'More furious customers 😡',
  'ch.critic': 'A food critic 🧐 visits every day',
  'ch.ten': 'Up to 10 customers a day',
  'ch.four': 'Some customers order four items',
  'ch.picky': 'Even less patience, even pickier customers',
  'order.third': 'Cut a third',
  'order.quarter': 'Cut a quarter',
  'ticket.third': 'A third of a {name}',
  'ticket.quarter': 'A quarter of a {name}',
  'cut.verdict': '{grade} · {acc}% accurate',
  'result.acc': '{acc}% accurate',
  'pay.speed': '⚡ Quick +{m}',
  'sum.acc': 'Accuracy',
  'home.records': 'Records',
  'rank.0': 'Street stall',
  'rank.1': 'Corner deli',
  'rank.2': 'Local favourite',
  'rank.3': 'Famous deli',
  'rank.4': 'Master carver',
  'rank.5': 'Legend of the knife',
  'sharpen.name': 'Knife sharpening',
  'sharpen.desc': 'Level {l}/{max}. Each level widens the Perfect window a little. Buy again to go further.',
  'sharpen.max': 'Razor sharp',
  'records.title': 'Records',
  'records.rank': 'Shop rank',
  'records.next': '{m} more to {rank}',
  'records.top': 'Top rank reached',
  'records.acc': 'Average accuracy',
  'records.best': 'Closest cut',
  'records.perfects': 'Perfect cuts',
  'records.streak': 'Best perfect streak',
  'records.customers': 'Customers',
  'records.walkouts': 'Walked out',
  'records.earned': 'Total earned',
  'records.bestDay': 'Best day',
  'records.days': 'Last {n} days',
  'records.weeks': 'Weekly reviews',
  'records.none': 'Nothing yet. Serve your first customer.',
  'records.close': 'Close',
  'help.p8': '⚡ Serve a good cut before half their patience is gone for a quick-service bonus.',
};

export type Key = keyof typeof EN;

const KO: Record<Key, string> = {
  'hud.day': '{w}주차 · {d}일차',
  'hud.served': '받은 손님',
  'hud.money': '돈',
  'hud.rating': '이번 주 별점',
  'hud.ratingSoFar': '이번 주 현재: {stars} (계속 영업하려면 별 {need}개 필요)',
  'sound.on': '소리 켜기',
  'sound.off': '소리 끄기',
  'music.on': '음악 켜기',
  'music.off': '음악 끄기',
  'help.aria': '게임 방법',

  'counter.toKitchen': '주방으로 →',
  'counter.next': '다음 손님',
  'counter.close': '가게 마감',

  'home.first': '손님들은 그램 단위로 정확하게 잘라주길 원해요.\n7일마다 가게 별점 리뷰가 있으니 손님을 기쁘게 해 주세요.',
  'home.waiting': '손님 {n}명이 아직 기다리고 있어요.',
  'home.today': '오늘 손님 {n}명이 와요. 주간 리뷰까지 {d}일 남았어요.',
  'home.todayLast': '오늘 손님 {n}명이 와요. 오늘 영업이 끝나면 주간 리뷰예요.',
  'home.open': '가게 열기',
  'home.keep': '계속 영업하기',
  'home.upgrades': '업그레이드',

  'sum.day': '{w}주차 · {d}일차 영업 끝',
  'sum.title': '마감 시간!',
  'sum.earned': '번 돈',
  'sum.tips': '팁',
  'sum.mood': '만족도',
  'sum.nextDay': '다음 날 →',
  'sum.review': '주간 리뷰 →',

  'review.week': '{w}주차 리뷰',
  'review.text': '손님 평균 기분 {avg} (별 {pass}개 기준 {need}). 가게를 계속 운영해요!',
  'review.harder': '{w}주차는 더 어려워져요:',
  'review.bar': '별 4개 기준이 {from}에서 {to}로 올라가요',
  'review.go': '새로운 주 시작 →',

  'ending.eyebrow': '가게가 문을 닫았어요',
  'ending.title': '손님들이 시위를 했어요',
  'ending.text': '별 {s}개짜리 한 주가 끝나자, 화난 손님들이 피켓을 들고 카운터로 몰려왔어요. 건물주가 자물쇠를 바꿔버렸어요.',
  'ending.weeks': '버틴 주',
  'ending.days': '영업한 날',
  'ending.best': '최고 별점',
  'ending.new': '새 가게 열기',

  'kitchen.pantry': '재료',
  'kitchen.serve': '서빙 →',
  'kitchen.nextItem': '다음 재료 →',
  'ticket.order': '{name}의 주문',
  'ticket.critic': '🧐 평론가',
  'ticket.half': '{name} 반 개',
  'ticket.piece': '{name} {t}g',
  'ticket.onBoard': '도마 위 · 전체 {g}g',
  'ticket.wrongBoard': '도마 위: {name} 전체 {g}g',
  'hint.first': '끝까지 드래그해서 썰어요',

  'order.half': '반으로 자르기',
  'order.piece': '{t}g 조각',
  'bubble.critic': '🧐 음식 평론가 · {name}',

  'result.wrong': '🟥 잘못된 재료',
  'result.wanted': '주문한 재료: {name}',
  'result.scale': '저울 {g}g, 주문 {t}g',
  'result.over': '({n}g 많음)',
  'result.under': '({n}g 적음)',
  'result.wrongItem': '잘못된 재료',
  'result.walkout': '⏳ 인내심이 바닥났어요',
  'result.walkoutSub': '돈을 내지 않고 떠났어요',

  'pay.tip': '팁 +{m}',
  'pay.combo': '🔥 콤보 x{n} +{m}',
  'pay.none': '받은 돈 없음',

  'grade.perfect': '완벽해요!',
  'grade.great': '훌륭해요',
  'grade.ok': '나쁘지 않아요',
  'grade.miss': '많이 빗나갔어요',

  'temper.furious': '진상',
  'temper.grumpy': '짜증',
  'temper.soso': '보통',
  'temper.cheerful': '기분 좋음',
  'temper.delighted': '아주 기분 좋음',
  'temper.critic': '평론가',
  'grading.furious': '판정 매우 엄격 · 팁 아주 많음',
  'grading.grumpy': '판정 엄격 · 팁 많음',
  'grading.soso': '보통 판정',
  'grading.cheerful': '판정 너그러움',
  'grading.delighted': '판정 아주 너그러움',
  'grading.critic': '음식 평론가 · 매우 엄격 · 별점 2배 반영',

  'shop.title': '업그레이드',
  'shop.done': '완료',
  'shop.owned': '보유 중',
  'shop.buy': '{m}에 구매',
  'shop.need': '{m} 필요',

  'help.title': '게임 방법',
  'help.p1': '🧑‍🍳 손님이 카운터에 와서 무게를 정해 음식을 주문해요. 두세 가지를 한 번에 주문하기도 해요.',
  'help.p2': '😠 손님의 기분 게이지를 보세요. 짜증난 손님은 엄격하게 판정하지만 팁을 많이 주고, 기분 좋은 손님은 너그러워요.',
  'help.p3': '🧺 주방에서 재료 칸의 재료를 하나씩 꺼내요.',
  'help.p4': '🔪 칼로 재료를 끝까지 가로질러 드래그해요. 드래그한 그대로 잘려요.',
  'help.p5': '⚖️ 서빙할 조각을 탭하면 저울이 얼마나 정확한지 알려주고, 손님이 돈과 팁을 내요.',
  'help.p6': '⏳ 서두르세요. 인내심이 바닥나면 손님이 돈을 내지 않고 떠나요.',
  'help.p7': '⭐ 7일마다 가게 별점 리뷰가 있어요. 별 4개 미만이면 손님들이 시위를 하고 가게가 문을 닫아요.',
  'help.legend': '🟩 1% 이내 · 🟨 5% 이내 · 🟧 10% 이내 · 🟥 그 이상',
  'help.close': '요리 시작!',
  'help.reset': '처음부터 다시',
  'reset.title': '처음부터 다시 할까요?',
  'reset.text': '가게의 돈, 업그레이드, 영업 기록이 모두 지워져요. 되돌릴 수 없어요.',
  'reset.cancel': '가게 유지하기',
  'reset.yes': '지우고 다시 시작',
  'lang.label': '언어',

  'cut.miss': '빗나갔어요! 재료를 가로질러 썰어요.',
  'cut.partial': '끝까지 그어 주세요!',
  'cut.empty': '재료 칸에서 재료를 골라요 →',
  'cut.choose': '탭하면 저울에 · 조각을 가로질러 드래그하면 더 자르기',

  'scene.sub': '주문대로 · 무게대로',
  'scene.closed': '영업 종료',
  'scene.tips': '팁',

  'ch.patience': '손님 인내심이 줄어들어요',
  'ch.three': '주문이 커져요: 재료 3가지 주문이 흔해져요',
  'ch.furious': '😡 진상 손님이 늘어나요',
  'ch.critic': '음식 평론가 🧐가 매일 찾아와요',
  'ch.ten': '하루 손님이 최대 10명까지 늘어나요',
  'ch.four': '재료 4가지를 주문하는 손님이 생겨요',
  'ch.picky': '인내심은 더 짧게, 손님은 더 까다롭게',
  'order.third': '3분의 1 자르기',
  'order.quarter': '4분의 1 자르기',
  'ticket.third': '{name} 3분의 1',
  'ticket.quarter': '{name} 4분의 1',
  'cut.verdict': '{grade} · 정확도 {acc}%',
  'result.acc': '정확도 {acc}%',
  'pay.speed': '⚡ 빠른 서빙 +{m}',
  'sum.acc': '정확도',
  'home.records': '기록',
  'rank.0': '길거리 노점',
  'rank.1': '동네 델리',
  'rank.2': '단골 맛집',
  'rank.3': '소문난 델리',
  'rank.4': '칼질 장인',
  'rank.5': '전설의 칼잡이',
  'sharpen.name': '칼 갈기',
  'sharpen.desc': '{l}/{max}단계. 단계마다 퍼펙트 판정 범위가 조금씩 넓어져요. 여러 번 살 수 있어요.',
  'sharpen.max': '최고로 날카로워요',
  'records.title': '기록',
  'records.rank': '가게 등급',
  'records.next': '{rank}까지 {m}',
  'records.top': '최고 등급 달성',
  'records.acc': '평균 정확도',
  'records.best': '최고 정확도',
  'records.perfects': '퍼펙트 칼질',
  'records.streak': '최고 연속 퍼펙트',
  'records.customers': '받은 손님',
  'records.walkouts': '그냥 간 손님',
  'records.earned': '총 수입',
  'records.bestDay': '최고 하루 수입',
  'records.days': '최근 {n}일',
  'records.weeks': '주간 리뷰',
  'records.none': '아직 기록이 없어요. 첫 손님을 받아 보세요.',
  'records.close': '닫기',
  'help.p8': '⚡ 인내심이 절반 넘게 남았을 때 잘 자른 음식을 내면 빠른 서빙 보너스를 받아요.',
};

export function t(key: Key, vars?: Record<string, string | number>): string {
  return fill((lang === 'ko' ? KO : EN)[key], vars);
}

// ---------- ingredient and upgrade names ----------

const INGREDIENT_KO: Record<string, string> = {
  butter: '버터',
  carrot: '당근',
  baguette: '바게트',
  cucumber: '오이',
  steak: '스테이크',
  cheese: '치즈',
  pizza: '피자 조각',
  watermelon: '수박',
  eggplant: '가지',
  salmon: '연어 필렛',
  sausage: '소시지',
  banana: '바나나',
  croissant: '크루아상',
  potato: '감자',
  'sweet-potato': '고구마',
  tomato: '토마토',
  onion: '양파',
  corn: '옥수수',
  'bell-pepper': '피망',
  chili: '고추',
  broccoli: '브로콜리',
  mushroom: '버섯',
  'bok-choy': '청경채',
  'chicken-breast': '닭가슴살',
  'pork-belly': '삼겹살',
  tuna: '참치',
  ham: '로스트 햄',
  shrimp: '새우',
  bacon: '베이컨',
  drumstick: '닭다리',
};

/** Ingredient name in the current language (English names come from the ingredient itself). */
export const ingredientName = (id: string, english: string): string => (lang === 'ko' ? INGREDIENT_KO[id] ?? english : english);

const UPGRADE_KO: Record<string, [string, string]> = {
  fruit: ['과일 가판대', '수박과 바나나.'],
  bakery: ['베이커리 선반', '크루아상과 피자 조각.'],
  garden: ['채소 상자', '양파부터 청경채까지 채소 9가지.'],
  butcher: ['정육 코너', '닭가슴살, 삼겹살, 햄, 닭다리, 소시지, 베이컨. 고기는 더 비싸게 팔려요.'],
  fish: ['생선 코너', '연어, 참치, 새우. 가장 돈이 되는 주문이에요.'],
  plants: ['화분', '아늑한 카운터. 손님이 조금 더 기분 좋게 들어와요.'],
  tipjar: ['팁 병', '손님이 팁을 25% 더 줘요.'],
  art: ['액자', '고급스러운 가게. 모든 재료가 $1 더 비싸게 팔려요.'],
  records: ['레코드 플레이어', 'LP로 새 음악이 흘러나와요. 음악이 실수를 덮어줘서 잘못 썰어도 손님 기분이 절반만 떨어져요.'],
  cat: ['가게 아기고양이', '손님이 훨씬 기분 좋게 들어와요. 짜증난 손님은 조금만 풀려요.'],
  neon: ['네온 OPEN 간판', '매일 손님이 한 명 더 와요.'],
};

export function upgradeText(id: string, name: string, description: string): { name: string; description: string } {
  const ko = UPGRADE_KO[id];
  return lang === 'ko' && ko ? { name: ko[0], description: ko[1] } : { name, description };
}

// ---------- customer lines ----------

type Grade4 = 'perfect' | 'great' | 'ok' | 'miss';

interface LineSet {
  half: string;
  piece: string;
  shortHalf: string;
  shortPiece: string;
  singleHalf: string[];
  singlePiece: string[];
  third: string;
  quarter: string;
  shortThird: string;
  shortQuarter: string;
  singleThird: string[];
  singleQuarter: string[];
  multi: string[];
  grumpy: string[];
  furious: string[];
  delighted: string[];
  critic: string[];
  walkoutAngry: string[];
  walkoutPolite: string[];
  wrongAngry: string[];
  wrong: string[];
  /** a way-off cut of the right item, said by easygoing customers: too much / too little */
  missBig: string[];
  missSmall: string[];
  react: Record<'normal' | 'grumpy' | 'furious' | 'sweet' | 'critic', Record<Grade4, string[]>>;
  signs: string[];
}

const LINES: Record<Lang, LineSet> = {
  en: {
    half: 'half a {name}',
    piece: '{t}g of {name}',
    shortHalf: 'half {name}',
    shortPiece: '{t}g {name}',
    singleHalf: ['Could you cut this {name} in half?', 'Half a {name}, please.', 'Just half of a {name}, thanks!'],
    singlePiece: ['A {t}g piece of {name}, please!', 'Can I get {t}g of {name}?', 'I need exactly {t}g of {name}.', '{t}g of {name}, if you can.'],
    third: 'a third of a {name}',
    quarter: 'a quarter of a {name}',
    shortThird: '⅓ {name}',
    shortQuarter: '¼ {name}',
    singleThird: ['Could I get a third of that {name}?', 'Just a third of a {name}, please.', 'One third of a {name}, exactly.'],
    singleQuarter: ['A quarter of a {name}, please.', 'Could you cut me a quarter of that {name}?', 'Just a quarter of a {name}!'],
    multi: ['Can I get {list}?', "I'd like {list}, please.", '{List}, thanks!'],
    grumpy: ['{List}. Quick.', "{List}. Don't mess it up.", '{List}. Now.', 'Ugh. {List}.'],
    furious: ['{List}. NOW.', '{List}! Hurry up!', "I've waited ages. {List}."],
    delighted: ['Hi there! Could I please get {list}? Take your time!', "What a lovely shop! I'd love {list}, please.", "Good day! {List}, if it's no trouble!"],
    critic: ["I'm writing a review today. {List}. Precisely.", "Food critic. I'll have {list}, and I will be weighing it."],
    walkoutAngry: ["Forget it! I'm leaving!", 'Too slow! Never again!', "Unbelievable. I'm out."],
    walkoutPolite: ["Sorry, I can't wait any longer.", "I'll come back another time...", 'I have to go, sorry!'],
    wrongAngry: ["That's not {name}. Wow.", 'I said {name}!'],
    wrong: ["That's not {name}!", 'Um, I asked for {name}...'],
    missBig: ["That's way too much!", "Whoa, that's a lot more than I asked for."],
    missSmall: ["That's way too little...", 'That\'s it? I asked for more.'],
    react: {
      normal: {
        perfect: ['Perfect! Exactly what I asked for.', 'Wow, spot on!', 'You have a great eye!'],
        great: ['Great, thank you!', 'Nice, that looks right.', 'Thanks, chef!'],
        ok: ['Close enough, I guess.', 'Hmm, a little off.', 'Not quite, but okay.'],
        miss: ["The weight's way off...", 'Are you sure about that?', 'Way off, chef!'],
      },
      grumpy: {
        perfect: ['Hmph. Fine. Good.', "...Okay. That's right.", "Huh. Didn't expect that."],
        great: ['Acceptable.', 'Could be worse.', 'Hm. Fine.'],
        ok: ['Sloppy.', 'Seriously?', 'Not good enough.'],
        miss: ['Unbelievable.', 'Useless.', "I'm never coming back."],
      },
      furious: {
        perfect: ['...Fine.', 'Hmph.', 'Took you long enough.'],
        great: ['Barely acceptable.', 'Ugh. Whatever.', "That's it?"],
        ok: ['Terrible!', 'Are you kidding me?!', "I'm telling everyone about this."],
        miss: ['This is a disgrace!', 'I want to speak to the manager!', 'Worst shop in town!'],
      },
      sweet: {
        perfect: ["Oh, it's perfect! You're amazing!", 'Wonderful, thank you so much!', 'Exactly right! What a talent!'],
        great: ['Lovely, thank you!', 'That looks great!', 'Thanks so much, chef!'],
        ok: ["Oh, that's alright!", "Close enough, don't worry!", "It's fine, really!"],
        miss: ["Oh... that's okay, I guess.", 'Hmm, not quite, but thanks for trying!', 'Oops! Well, it happens.'],
      },
      critic: {
        perfect: ['Impeccable. Five stars in my notes.', 'Remarkable precision.'],
        great: ['Competent. Noted.', 'Solid work. I will mention it.'],
        ok: ['Disappointing.', 'Hm. Not up to standard.'],
        miss: ['A sloppy experience. My readers will hear of this.', 'Unacceptable.'],
      },
    },
    signs: ['BAD CUTS!', 'WRONG GRAMS', 'WE WANT 250g', 'CLOSE IT!', 'SHAME!'],
  },
  ko: {
    half: '{name} 반 개',
    piece: '{name} {t}g',
    shortHalf: '{name} 반',
    shortPiece: '{name} {t}g',
    singleHalf: ['이 {name} 반으로 잘라 주실래요?', '{name} 반 개 주세요.', '{name} 딱 반만 주세요!'],
    singlePiece: ['{name} {t}g 주세요!', '{name} {t}g 될까요?', '{name} 정확히 {t}g 필요해요.', '{name} {t}g 부탁해요.'],
    third: '{name} 3분의 1',
    quarter: '{name} 4분의 1',
    shortThird: '{name} ⅓',
    shortQuarter: '{name} ¼',
    singleThird: ['{name} 3분의 1만 주세요.', '{name} 3등분해서 한 조각만요.', '{name} 딱 3분의 1이요.'],
    singleQuarter: ['{name} 4분의 1만 주세요.', '{name} 4등분해서 한 조각 부탁해요.', '{name} 딱 4분의 1이요!'],
    multi: ['{list} 주실래요?', '{list} 주세요.', '{list} 부탁해요!'],
    grumpy: ['{list}. 빨리요.', '{list}. 실수하지 마요.', '{list}. 지금요.', '하… {list}.'],
    furious: ['{list}. 당장!', '{list}! 서둘러요!', '한참 기다렸어요. {list}.'],
    delighted: ['안녕하세요! {list} 주실 수 있을까요? 천천히 하세요!', '가게 너무 예뻐요! {list} 부탁드려요.', '좋은 하루예요! 괜찮으시면 {list} 주세요!'],
    critic: ['오늘 리뷰를 쓸 거예요. {list}. 정확하게요.', '음식 평론가입니다. {list} 주세요. 무게를 재 볼 거예요.'],
    walkoutAngry: ['됐어요! 갈래요!', '너무 느려요! 다신 안 와요!', '어이가 없네요. 갑니다.'],
    walkoutPolite: ['죄송해요, 더는 못 기다리겠어요.', '다음에 다시 올게요…', '가봐야 해서요, 죄송해요!'],
    wrongAngry: ['이거 {name} 아니잖아요. 참나.', '{name} 달라고 했잖아요!'],
    wrong: ['이거 {name} 아니에요!', '저기, {name} 주문했는데요…'],
    missBig: ['이건 너무 많은데요!', '주문한 것보다 훨씬 많아요.'],
    missSmall: ['이건 너무 적은데요…', '이게 다예요? 더 달라고 했는데요.'],
    react: {
      normal: {
        perfect: ['완벽해요! 딱 원하던 거예요.', '와, 정확해요!', '눈썰미가 대단하시네요!'],
        great: ['좋아요, 감사합니다!', '오, 딱 맞는 것 같아요.', '고마워요, 셰프님!'],
        ok: ['뭐, 이 정도면 괜찮아요.', '음, 조금 다르네요.', '딱 맞진 않지만 괜찮아요.'],
        miss: ['무게가 많이 다른데요…', '이거 맞아요?', '많이 다른데요, 셰프님!'],
      },
      grumpy: {
        perfect: ['흥. 됐네요. 좋아요.', '…네. 맞네요.', '어라, 의외네요.'],
        great: ['봐줄 만하네요.', '나쁘진 않네요.', '흠. 됐어요.'],
        ok: ['엉성하네요.', '진심이에요?', '이걸론 부족해요.'],
        miss: ['어이가 없네요.', '형편없어요.', '다신 안 와요.'],
      },
      furious: {
        perfect: ['…됐네요.', '흥.', '오래도 걸리네요.'],
        great: ['겨우 봐줄 만하네요.', '하… 됐어요.', '이게 다예요?'],
        ok: ['최악이에요!', '장난해요?!', '사람들한테 다 말할 거예요.'],
        miss: ['이건 망신이에요!', '사장 나오라고 해요!', '동네 최악의 가게예요!'],
      },
      sweet: {
        perfect: ['어머, 완벽해요! 최고예요!', '정말 멋져요, 너무 고마워요!', '딱 맞아요! 재능이 있으시네요!'],
        great: ['좋아요, 고마워요!', '정말 좋아 보여요!', '정말 고마워요, 셰프님!'],
        ok: ['아, 괜찮아요!', '이 정도면 충분해요, 걱정 마세요!', '정말 괜찮아요!'],
        miss: ['아… 괜찮아요, 아마도요.', '음, 조금 다르지만 애써줘서 고마워요!', '앗! 뭐, 그럴 수도 있죠.'],
      },
      critic: {
        perfect: ['흠잡을 데가 없군요. 별 다섯 개로 적어두죠.', '놀라운 정확도예요.'],
        great: ['무난하군요. 메모해 두죠.', '괜찮은 솜씨예요. 언급하겠습니다.'],
        ok: ['실망스럽군요.', '흠. 기준에 못 미치네요.'],
        miss: ['엉성한 경험이었어요. 독자들이 알게 될 겁니다.', '받아들일 수 없군요.'],
      },
    },
    signs: ['칼질 최악!', '무게 엉망', '250g 내놔!', '문 닫아라!', '실망이에요!'],
  },
};

export const lines = (): LineSet => LINES[lang];

/** Fill a customer line; {List} is {list} with a capital first letter (English only). */
export function fillLine(template: string, vars: Record<string, string | number>): string {
  const list = String(vars.list ?? '');
  const List = lang === 'en' && list ? list[0].toUpperCase() + list.slice(1) : list;
  return fill(template, { ...vars, List });
}

/** "a, b and c" in English; "a, b, c" in Korean. */
export function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  if (lang === 'ko') return parts.join(', ');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
