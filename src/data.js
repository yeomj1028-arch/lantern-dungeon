// 게임 데이터: 영웅·무기·장신구·음식·업그레이드·적·층
// ---------- 영웅 ----------
export const HEROES = {
  aren: {
    name: '아렌', title: '견습 기사', spr: 'knight_m', weapon: 'knight_blade', cost: 0,
    bio: '고지식하지만 정 많은 신참 기사. 언젠가 여관 아이들의 영웅이 되는 게 꿈이다.',
    trait: '굳은 의지', traitDesc: (l) => `피격 후 2초 동안 받는 피해 -${[30, 45, 60][l]}%`,
  },
  rine: {
    name: '리네', title: '엘프 사냥꾼', spr: 'elf_f', weapon: 'hunter_bow', cost: 15,
    bio: '늘 웃고 다니는 장난꾸러기. 화살 한 발로 촛불을 끄는 게 특기.',
    trait: '바람걸음', traitDesc: (l) => `대시 +1회, 공중 이동 속도 +${[15, 25, 35][l]}%`,
  },
  bark: {
    name: '바르크', title: '드워프 광부', spr: 'dwarf_m', weapon: 'miner_hammer', cost: 25,
    bio: '수다쟁이 먹보. 보물 냄새는 벽 세 겹 너머에서도 맡는다.',
    trait: '보물 코', traitDesc: (l) => `상자 골드 ×${[2, 2.5, 3][l]}, 최대 체력 +${[20, 30, 40][l]}`,
  },
  momo: {
    name: '모모', title: '견습 마법사', spr: 'wizzard_f', weapon: 'apprentice_staff', cost: 35,
    bio: '덜렁이지만 천재. 주문서를 거꾸로 읽어도 마법이 나간다.',
    trait: '천재의 번뜩임', traitDesc: (l) => `마법 피해 +${[30, 45, 60][l]}%, 최대 체력 -15`,
  },
  koko: {
    name: '코코', title: '도마뱀 도적', spr: 'lizard_m', weapon: 'twin_daggers', cost: 30, req: 'ghoul',
    bio: '말수 적은 보물 사냥꾼. 납골당 문지기에게 빚이 있다고만 말한다.',
    trait: '그림자 손길', traitDesc: (l) => `치명타 +${[15, 20, 25][l]}%, 처치 골드 +${[50, 75, 100][l]}%`,
  },
};
export const HERO_ORDER = ['aren', 'rine', 'bark', 'momo', 'koko'];
export const TRAIT_COST = [[0, 0], [300, 8], [700, 16]]; // [골드, 불씨] 2·3단계 비용

// ---------- 무기 ----------
// kind: melee(부채꼴), thrust(찌르기), bow(차징 화살), staff(마법탄), throw(투척)
export const WTYPES = {
  sword: { kind: 'melee', label: '한손검', arc: 2.1, range: 34, cd: 0.36, dmg: [8, 12], kb: 90, sfx: 'swing' },
  great: { kind: 'melee', label: '대검', arc: 2.4, range: 44, cd: 0.56, dmg: [15, 21], kb: 150, sfx: 'swing2' },
  dagger: { kind: 'melee', label: '단검', arc: 1.5, range: 25, cd: 0.19, dmg: [4, 6], kb: 40, sfx: 'swing' },
  spear: { kind: 'thrust', label: '창', range: 52, cd: 0.42, dmg: [10, 14], kb: 110, sfx: 'whoosh' },
  heavy: { kind: 'melee', label: '둔기', arc: 2.6, range: 40, cd: 0.72, dmg: [19, 27], kb: 230, sfx: 'swing2', heavy: true },
  bow: { kind: 'bow', label: '활', cd: 0.22, charge: 0.55, dmg: [9, 13], speed: 360, sfx: 'bow' },
  staff: { kind: 'staff', label: '지팡이', cd: 0.48, dmg: [10, 14], speed: 230, aoe: 22, magic: true, sfx: 'whoosh' },
  throw: { kind: 'throw', label: '투척', cd: 0.55, dmg: [12, 16], speed: 300, pierce: 3, sfx: 'throw' },
};
// pack: 대장간에서 해금해야 상자·상점에 등장 (0은 기본)
export const WEAPONS = {
  knight_blade: { name: '기사의 검', spr: 'weapon_regular_sword', type: 'sword', r: 0, pack: 9, desc: '아렌이 기사 시험에서 받은 검. 손때가 묻어 있다.' },
  hunter_bow: { name: '사냥 활', spr: 'weapon_bow', type: 'bow', r: 0, pack: 9, desc: '리네의 첫 활. 누르고 있다 놓으면 강하게 쏜다.' },
  miner_hammer: { name: '광부의 망치', spr: 'weapon_hammer', type: 'heavy', r: 0, pack: 9, desc: '바르크 집안의 가보. 바위도 적도 잘 깨진다.' },
  apprentice_staff: { name: '견습생 지팡이', spr: 'weapon_red_magic_staff', type: 'staff', r: 0, pack: 9, desc: '모모가 몰래 들고 나온 스승님의 지팡이.' },
  twin_daggers: { name: '쌍단검', spr: 'weapon_knife', type: 'dagger', r: 0, pack: 9, mul: 1.1, cdMul: 0.8, desc: '코코의 단검 한 쌍. 눈보다 손이 빠르다.' },
  rusty_sword: { name: '녹슨 검', spr: 'weapon_rusty_sword', type: 'sword', r: 0, pack: 0, mul: 0.9, desc: '납골당에 널린 검. 그래도 베인다.' },
  cleaver: { name: '푸줏간 식칼', spr: 'weapon_cleaver', type: 'dagger', r: 0, pack: 0, mul: 1.2, cdMul: 1.15, desc: '요리사 퐁이 잃어버린 식칼.' },
  knife: { name: '단검', spr: 'weapon_knife', type: 'dagger', r: 0, pack: 0, desc: '가볍고 빠르다.' },
  spiked_club: { name: '가시 곤봉', spr: 'weapon_baton_with_spikes', type: 'heavy', r: 0, pack: 0, mul: 0.85, cdMul: 0.9, desc: '고블린들이 즐겨 쓰는 몽둥이.' },
  hand_axe: { name: '손도끼', spr: 'weapon_axe', type: 'heavy', r: 0, pack: 0, mul: 0.8, cdMul: 0.8, desc: '장작 패던 도끼.' },
  short_spear: { name: '창', spr: 'weapon_spear', type: 'spear', r: 0, pack: 0, desc: '멀리서 콕콕 찌른다.' },
  knight_sword: { name: '기사단 장검', spr: 'weapon_knight_sword', type: 'great', r: 1, pack: 0, skill: 'spin', desc: '옛 기사단의 장검.' },
  mace: { name: '철퇴', spr: 'weapon_mace', type: 'heavy', r: 1, pack: 0, mul: 1.05, desc: '갑옷째로 두드린다.' },
  machete: { name: '정글 마체테', spr: 'weapon_machete', type: 'dagger', r: 1, pack: 0, mul: 1.15, skill: 'flurry', desc: '덤불도 적도 한꺼번에.' },
  waraxe: { name: '전투 도끼', spr: 'weapon_waraxe', type: 'heavy', r: 1, pack: 1, skill: 'spin', desc: '오크 전사의 도끼.' },
  forest_staff: { name: '숲의 지팡이', spr: 'weapon_green_magic_staff', type: 'staff', r: 1, pack: 1, skill: 'orbs', desc: '쏜 마법이 적을 쫓아간다.' },
  throwing_axe: { name: '투척 도끼', spr: 'weapon_throwing_axe', type: 'throw', r: 1, pack: 1, desc: '빙글빙글 날아가 여럿을 벤다.' },
  long_bow: { name: '장궁', spr: 'weapon_bow_2', type: 'bow', r: 1, pack: 1, mul: 1.1, skill: 'arrowrain', desc: '숙련된 궁수의 활.' },
  katana: { name: '달빛 카타나', spr: 'weapon_katana', type: 'sword', r: 2, pack: 2, cdMul: 0.78, skill: 'dashslash', desc: '달빛처럼 빠른 일섬.' },
  duel_sword: { name: '결투검', spr: 'weapon_duel_sword', type: 'spear', r: 2, pack: 2, cdMul: 0.7, skill: 'dashslash', desc: '찌르기에 특화된 가는 검.' },
  saw_sword: { name: '톱날검', spr: 'weapon_saw_sword', type: 'sword', r: 2, pack: 2, mul: 1.1, skill: 'flurry', desc: '베인 자리가 오래 아프다.' },
  flame_staff: { name: '화염 지팡이', spr: 'weapon_red_magic_staff', type: 'staff', r: 2, pack: 2, skill: 'fireball', desc: '붉은 보석에 불꽃이 잠들어 있다.' },
  double_axe: { name: '양날 도끼', spr: 'weapon_double_axe', type: 'heavy', r: 2, pack: 2, mul: 1.1, skill: 'spin', desc: '양쪽 다 날이다. 조심.' },
  big_hammer: { name: '거인의 망치', spr: 'weapon_big_hammer', type: 'heavy', r: 2, pack: 2, mul: 1.25, cdMul: 1.2, skill: 'quake', desc: '휘두르면 땅이 운다.' },
  golden_sword: { name: '태양검 솔라', spr: 'weapon_golden_sword', type: 'sword', r: 3, pack: 3, mul: 1.1, skill: 'sunburst', desc: '태양의 심장 조각으로 벼린 검.' },
  ruby_sword: { name: '피의 루비검', spr: 'weapon_red_gem_sword', type: 'sword', r: 3, pack: 3, lifesteal: 1, skill: 'spin', desc: '벨 때마다 체력을 조금 되찾는다.' },
  royal_sword: { name: '왕가의 보검', spr: 'weapon_lavish_sword', type: 'great', r: 3, pack: 3, skill: 'bladestorm', desc: '에델라 왕가에 전해지던 보검.' },
  star_blade: { name: '별빛 대검', spr: 'weapon_anime_sword', type: 'great', r: 3, pack: 3, beam: true, skill: 'dashslash', desc: '휘두를 때마다 검기가 날아간다.' },
};
export const SKILLS = {
  spin: { name: '회전베기', cd: 6, desc: '주변을 세 번 베어 낸다.' },
  flurry: { name: '난도질', cd: 6, desc: '눈앞을 여섯 번 연속으로 벤다.' },
  dashslash: { name: '일섬', cd: 5, desc: '조준 방향으로 돌진하며 벤다. 돌진 중 무적.' },
  arrowrain: { name: '부채살', cd: 5, desc: '강한 화살 다섯 발을 부채꼴로 쏜다.' },
  orbs: { name: '반딧불', cd: 5, desc: '적을 쫓는 마법탄 세 발.' },
  fireball: { name: '화염구', cd: 6, desc: '커다란 불덩이가 터지며 넓게 태운다.' },
  quake: { name: '지진', cd: 7, desc: '땅을 내려쳐 양옆으로 충격파를 보낸다.' },
  sunburst: { name: '일출', cd: 7, desc: '사방으로 햇빛 칼날을 흩뿌린다.' },
  bladestorm: { name: '칼날 폭풍', cd: 10, desc: '잠시 동안 휘몰아치며 주변을 계속 벤다.' },
};
// 무기에 붙는 무작위 옵션
export const BONUSES = [
  { k: 'atk', name: '공격력', v: [6, 14], pct: true },
  { k: 'spd', name: '공격 속도', v: [6, 15], pct: true },
  { k: 'crit', name: '치명타', v: [4, 9], pct: true },
  { k: 'move', name: '이동 속도', v: [5, 10], pct: true },
  { k: 'hp', name: '최대 체력', v: [8, 18] },
  { k: 'heal', name: '처치 시 회복', v: [1, 2] },
];

// ---------- 장신구 ----------
export const ACCS = {
  fang: { name: '흡혈 송곳니', icon: 'fang', color: '#e84a5f', r: 1, desc: '적을 처치하면 체력 2 회복' },
  feather_boots: { name: '깃털 장화', icon: 'boot', color: '#9fd8ff', r: 1, desc: '대시 +1회' },
  ember_ring: { name: '잿불 반지', icon: 'ring', color: '#ff7b3a', r: 2, desc: '처치한 적이 폭발해 주변에 피해' },
  magnet: { name: '황금 자석', icon: 'coin', color: '#ffd34a', r: 0, desc: '골드 획득 +20%, 흡수 범위 증가' },
  phoenix: { name: '불사조 깃털', icon: 'feather', color: '#ff9a3a', r: 3, desc: '쓰러지면 한 번 체력 50%로 부활 (사용 후 사라짐)' },
  swift_glove: { name: '날쌘 장갑', icon: 'glove', color: '#7be0a0', r: 1, desc: '공격 속도 +18%' },
  giant_belt: { name: '거인의 허리띠', icon: 'belt', color: '#c08a5a', r: 0, desc: '최대 체력 +25' },
  eagle_eye: { name: '독수리 눈', icon: 'eye', color: '#ffe066', r: 1, desc: '치명타 확률 +10%' },
  thorn_mail: { name: '가시 갑옷', icon: 'shield', color: '#9aaa5b', r: 1, desc: '피격 시 주변 적에게 피해 20' },
  wind_cape: { name: '바람 망토', icon: 'cape', color: '#7ab8ff', r: 0, desc: '이동 속도 +15%' },
  iron_shield: { name: '강철 방패', icon: 'shield', color: '#c8d0dc', r: 1, desc: '받는 피해 -15%' },
  lucky_coin: { name: '행운의 동전', icon: 'coin', color: '#fff0a0', r: 2, desc: '상자 등급이 오를 확률 증가, 골드 +10%' },
  frost_charm: { name: '서리 부적', icon: 'amulet', color: '#8fe3ff', r: 1, desc: '공격 시 20% 확률로 적을 느리게 함' },
  thunder_orb: { name: '번개 구슬', icon: 'orb', color: '#b9a7ff', r: 2, desc: '공격 시 15% 확률로 연쇄 번개' },
  skull_neck: { name: '해골 목걸이', icon: 'skull', color: '#e8e8e8', r: 2, desc: '처치할 때마다 공격력 +0.5% (최대 +25%)' },
  dash_blade: { name: '질풍 칼날', icon: 'gem', color: '#d070ff', r: 1, desc: '대시로 지나간 적에게 피해 14' },
  cloud_shoes: { name: '구름 신발', icon: 'boot', color: '#ffffff', r: 2, desc: '3단 점프 가능' },
  moss: { name: '재생의 이끼', icon: 'moss', color: '#6fbf4a', r: 0, desc: '방을 정리할 때마다 체력 6 회복' },
  berserk_helm: { name: '광전사의 투구', icon: 'helm', color: '#d04a3a', r: 2, desc: '체력 50% 이하일 때 공격력 +35%' },
  rage_rune: { name: '분노의 룬', icon: 'rune', color: '#ff4a6a', r: 2, desc: '치명타 피해 +50%' },
  lantern: { name: '작은 등불', icon: 'lantern', color: '#ffcf6a', r: 1, desc: '시야가 넓어지고 보스 처치 시 불씨 +2' },
};

// ---------- 식당 음식 (요리사 퐁) ----------
export const FOODS = {
  mushroom_soup: { name: '버섯 수프', full: 25, price: 55, desc: '최대 체력 +8', fx: { hp: 8 } },
  meat_skewer: { name: '고기 꼬치', full: 30, price: 75, desc: '공격력 +6%', fx: { atk: 6 } },
  pepper_stir: { name: '불고추 볶음', full: 35, price: 85, desc: '공격 속도 +6%', fx: { spd: 6 } },
  honey_bread: { name: '꿀빵', full: 20, price: 35, desc: '체력 40 회복', fx: { heal: 40 } },
  crystal_jelly: { name: '수정 젤리', full: 25, price: 85, desc: '치명타 +5%', fx: { crit: 5 } },
  cave_stew: { name: '동굴 스튜', full: 45, price: 100, desc: '최대 체력 +15, 체력 15 회복', fx: { hp: 15, heal: 15 } },
  moon_tart: { name: '달빛 타르트', full: 30, price: 95, desc: '대시 충전 속도 +20%', fx: { dashRegen: 20 } },
  lantern_tea: { name: '등불 차', full: 40, price: 110, desc: '체력을 모두 회복', fx: { heal: 999 } },
};

// ---------- 여관 업그레이드 ----------
// cost(l): l단계에서 다음 단계로 올리는 비용 {g, e}
const C = (gs, es) => (l) => ({ g: gs[l], e: es[l] });
export const FACILITIES = {
  training: {
    name: '훈련장', npc: 'gron', items: [
      { id: 'hp', name: '체력 단련', max: 5, desc: (l) => `최대 체력 +${8 * l}`, cost: C([60, 130, 220, 340, 500], [0, 1, 2, 3, 5]) },
      { id: 'atk', name: '근력 단련', max: 5, desc: (l) => `공격력 +${5 * l}%`, cost: C([80, 160, 260, 400, 580], [0, 1, 2, 4, 6]) },
      { id: 'dash', name: '대시 훈련', max: 2, desc: (l) => `대시 횟수 +${l}`, cost: C([250, 600], [3, 8]) },
      { id: 'crit', name: '급소 공략', max: 3, desc: (l) => `치명타 확률 +${4 * l}%`, cost: C([120, 260, 450], [1, 2, 4]) },
    ],
  },
  smithy: {
    name: '대장간', npc: 'mag', items: [
      { id: 'pack1', name: '희귀 무기 설계도', max: 1, desc: (l) => (l ? '전투 도끼·숲의 지팡이·투척 도끼·장궁 등장' : '희귀 무기 4종이 던전에 등장'), cost: C([150], [2]) },
      { id: 'pack2', name: '영웅 무기 설계도', max: 1, desc: (l) => (l ? '카타나·화염 지팡이 등 6종 등장' : '영웅 무기 6종이 던전에 등장'), cost: C([400], [6]), req: 'pack1' },
      { id: 'pack3', name: '전설 무기 설계도', max: 1, desc: (l) => (l ? '전설 무기 4종 등장' : '전설 무기 4종이 던전에 등장'), cost: C([900], [14]), req: 'pack2' },
      { id: 'starter', name: '시작 무기 단련', max: 3, desc: (l) => `시작 무기 공격력 +${15 * l}%`, cost: C([100, 250, 450], [1, 3, 5]) },
      { id: 'legend', name: '전설의 기운', max: 3, desc: (l) => `상자에서 높은 등급이 나올 확률 +${l * 6}%`, cost: C([200, 400, 700], [2, 5, 9]) },
    ],
  },
  alchemy: {
    name: '연금 공방', npc: 'doc', items: [
      { id: 'potion', name: '물약 주머니', max: 3, desc: (l) => `시작 회복 물약 ${1 + l}개`, cost: C([90, 220, 420], [0, 2, 4]) },
      { id: 'potpow', name: '진한 물약', max: 3, desc: (l) => `물약 회복량 ${30 + 10 * l}%`, cost: C([120, 260, 450], [1, 2, 4]) },
      { id: 'feather', name: '부활 깃털', max: 1, desc: (l) => (l ? '판마다 한 번 부활' : '판마다 한 번, 쓰러져도 체력 40%로 일어남'), cost: C([600], [12]) },
    ],
  },
  merchant: {
    name: '상인 마차', npc: 'elo', items: [
      { id: 'sgold', name: '여비 주머니', max: 3, desc: (l) => `시작 골드 +${50 * l}`, cost: C([100, 220, 380], [0, 1, 2]) },
      { id: 'discount', name: '단골 할인', max: 3, desc: (l) => `던전 상점 가격 -${8 * l}%`, cost: C([150, 300, 500], [1, 2, 3]) },
      { id: 'slot', name: '보석 주머니', max: 2, desc: (l) => `장신구 칸 +${l}`, cost: C([300, 700], [4, 9]) },
      { id: 'vault', name: '금고 확장', max: 3, desc: (l) => `남은 골드 ${40 + 10 * l}%를 여관에 저금`, cost: C([200, 400, 650], [1, 3, 5]) },
    ],
  },
};

// ---------- 적 ----------
// ai: walker, hopper, charger, shooter, flyer, summoner, bomber, caster, leaper
export const ENEMIES = {
  skelet: { name: '해골 병사', spr: 'skelet', ai: 'walker', hp: 28, dmg: 8, spd: 42, w: 10, h: 14, gold: 4 },
  tiny_zombie: { name: '꼬마 좀비', spr: 'tiny_zombie', ai: 'walker', hp: 22, dmg: 7, spd: 55, w: 10, h: 13, gold: 3 },
  swampy: { name: '늪 슬라임', spr: 'swampy', ai: 'hopper', hp: 26, dmg: 7, spd: 80, w: 12, h: 11, gold: 3 },
  muddy: { name: '진흙 슬라임', spr: 'muddy', ai: 'hopper', hp: 42, dmg: 9, spd: 60, w: 12, h: 12, gold: 4 },
  necromancer: { name: '강령술사', spr: 'necromancer', ai: 'summoner', hp: 46, dmg: 7, spd: 30, w: 10, h: 18, gold: 7 },
  ice_zombie: { name: '서리 좀비', spr: 'ice_zombie', ai: 'shooter', hp: 34, dmg: 8, spd: 38, w: 10, h: 14, gold: 5, proj: 'ice' },
  goblin: { name: '고블린', spr: 'goblin', ai: 'walker', hp: 26, dmg: 8, spd: 78, w: 10, h: 13, gold: 4, jumpy: true },
  orc_warrior: { name: '오크 전사', spr: 'orc_warrior', ai: 'charger', hp: 64, dmg: 12, spd: 40, w: 12, h: 19, gold: 7 },
  imp: { name: '임프', spr: 'imp', ai: 'flyer', hp: 22, dmg: 7, spd: 55, w: 10, h: 12, gold: 4, proj: 'fire' },
  slug: { name: '동굴 민달팽이', spr: 'slug', ai: 'walker', hp: 55, dmg: 9, spd: 22, w: 14, h: 12, gold: 5 },
  pumpkin_dude: { name: '폭탄 호박', spr: 'pumpkin_dude', ai: 'bomber', hp: 22, dmg: 20, spd: 70, w: 11, h: 18, gold: 5 },
  masked_orc: { name: '가면 오크', spr: 'masked_orc', ai: 'charger', hp: 78, dmg: 13, spd: 44, w: 12, h: 19, gold: 8 },
  orc_shaman: { name: '오크 주술사', spr: 'orc_shaman', ai: 'caster', hp: 42, dmg: 9, spd: 34, w: 10, h: 18, gold: 7 },
  chort: { name: '초트', spr: 'chort', ai: 'leaper', hp: 48, dmg: 11, spd: 50, w: 11, h: 18, gold: 7 },
  wogol: { name: '워골', spr: 'wogol', ai: 'walker', hp: 40, dmg: 10, spd: 72, w: 11, h: 18, gold: 6, jumpy: true },
};

// ---------- 보스 ----------
export const BOSSES = {
  ghoul: { name: '썩은 문지기 구울', title: '잊힌 납골당의 문지기', spr: 'big_zombie', scale: 1.7, hp: 950, dmg: 14, w: 34, h: 52, patterns: ['charge', 'slam', 'spit', 'summon'] },
  gorgon: { name: '광산왕 고르곤', title: '수정 광산의 폭군', spr: 'ogre', scale: 1.7, hp: 1500, dmg: 16, w: 36, h: 52, patterns: ['pound', 'charge', 'boulder', 'leap'] },
  mor: { name: '가면 대주술사 모르', title: '가면 신전의 예언자', spr: 'orc_shaman', scale: 2.6, hp: 2100, dmg: 15, w: 22, h: 44, fly: true, patterns: ['ring', 'homing', 'pillars', 'summon'] },
  belgar: { name: '심연의 군주 벨가르', title: '태양을 삼킨 자', spr: 'big_demon', scale: 1.9, hp: 3500, dmg: 18, w: 38, h: 58, patterns: ['breath', 'dive', 'meteor', 'charge'] },
};

// ---------- 층 ----------
export const FLOORS = [
  { n: 1, name: '잊힌 납골당', boss: 'ghoul', rooms: [8, 10], dark: 0.5,
    pool: [['skelet', 3], ['tiny_zombie', 3], ['swampy', 2], ['muddy', 1], ['ice_zombie', 2], ['necromancer', 1]],
    theme: { back: '#141a2c', wall: '#7d8fb8', tint: 'rgba(60,80,140,0.35)', plat: '#7a6650', platTop: '#a88b66', accent: '#8fb0ff', banner: 'blue', fog: '#0b0f1c' } },
  { n: 2, name: '고블린 수정 광산', boss: 'gorgon', rooms: [9, 11], dark: 0.48,
    pool: [['goblin', 3], ['orc_warrior', 2], ['imp', 2], ['slug', 1], ['pumpkin_dude', 2], ['skelet', 1]],
    theme: { back: '#1d1610', wall: '#b08a5a', tint: 'rgba(140,90,40,0.35)', plat: '#6b4a2a', platTop: '#9b7040', accent: '#5ff0e0', banner: 'yellow', fog: '#120c08', crystals: true } },
  { n: 3, name: '가면 신전', boss: 'mor', rooms: [10, 12], dark: 0.48,
    pool: [['masked_orc', 2], ['orc_shaman', 2], ['chort', 2], ['wogol', 3], ['imp', 1], ['goblin', 1]],
    theme: { back: '#121c14', wall: '#8fae6a', tint: 'rgba(60,120,50,0.33)', plat: '#7a6a2a', platTop: '#c9a84a', accent: '#ffd34a', banner: 'green', fog: '#08100a' } },
  { n: 4, name: '심연의 옥좌', boss: 'belgar', rooms: [9, 11], dark: 0.56,
    pool: [['chort', 2], ['wogol', 2], ['masked_orc', 2], ['orc_shaman', 2], ['imp', 2], ['pumpkin_dude', 1], ['necromancer', 1]],
    theme: { back: '#1e0d14', wall: '#b05a6a', tint: 'rgba(150,30,60,0.38)', plat: '#5a2a3a', platTop: '#9a4a5a', accent: '#ff5a5a', banner: 'red', fog: '#12060a' } },
];
