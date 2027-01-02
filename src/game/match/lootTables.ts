import {
  DUPLICATOR_ID, DUPLICATOR_LESSER_ID, DUPLICATOR_SMALL_ID, GOLDEN_REMOVER_ID, MAGNETIC_REMOVER_ID, MASTERWORK_ID,
  REFORGER_ID,
} from "../items";
import type { Grant, StarLevel, UnitCost } from "../types";
import { chance, pick, rndInt, weighted } from "./random";

/**
 * 증강·특성·은하계 보상표 (19.2b).
 * 출처: littlebuddybot.com/ko/19.2b 세트 정보의 보상 확률표.
 */
export const gold = (n: number): Grant => ({ t: "gold", n });
export const xp = (n: number): Grant => ({ t: "xp", n });
export const reroll = (n: number): Grant => ({ t: "reroll", n });
export const hp = (n: number): Grant => ({ t: "hp", n });
export const item = (id: string, n = 1): Grant => ({ t: "item", id, n });
export const comp = (n = 1, distinct = false): Grant => ({ t: "random", kind: "component", n, distinct });
export const full = (n = 1): Grant => ({ t: "random", kind: "completed", n });
export const emblem = (n = 1): Grant => ({ t: "random", kind: "emblem", n, distinct: true });
export const artifact = (n = 1): Grant => ({ t: "random", kind: "artifact", n });
export const radiant = (n = 1): Grant => ({ t: "random", kind: "radiant", n });
export const anvil = (kind: Extract<Grant, { t: "anvil" }>["kind"], n = 1, then?: Grant[]): Grant => ({
  t: "anvil", kind, n, ...(then ? { then } : {}),
});
export const unit = (id: string, star: StarLevel = 1, n = 1): Grant => ({ t: "unit", id, star, n });
export const cost = (c: UnitCost, n = 1, star: StarLevel = 1): Grant => ({ t: "cost", cost: c, n, star });
export const later = (
  when: "round" | "pvp" | "stage", left: number, labelKo: string, grants: Grant[],
  more: { repeat?: number; times?: number } = {},
): Grant => ({ t: "later", timer: { when, left, labelKo, grants, ...more } });

export const remover = (n = 1) => item(MAGNETIC_REMOVER_ID, n);
export const goldenRemover = item(GOLDEN_REMOVER_ID);
export const reforger = (n = 1) => item(REFORGER_ID, n);
export const masterwork = item(MASTERWORK_ID);
export const tiny = (n = 1) => item(DUPLICATOR_SMALL_ID, n);
export const lesser = (n = 1) => item(DUPLICATOR_LESSER_ID, n);
export const dup = (n = 1) => item(DUPLICATOR_ID, n);
const thief = (n = 1) => item("DA_ThiefsGloves", n);
const radiantThief = item("DA_ThiefsGlovesRadiant");
const crown = (n = 1) => item("DA_TacticiansCrown", n);
const pan = item("FryingPan");
const spatula = item("Spatula");
const lucky = (n = 1) => anvil("lucky", n);
const luckyRadiant = anvil("luckyRadiant");

/** 비용 목록을 챔피언 보상으로. 음수는 2성, 1.3 처럼 쓰지 않고 [비용, 별] 로 적는다 */
type Pack = (UnitCost | readonly [UnitCost, StarLevel])[];
export const pack = (p: Pack): Grant[] => p.map((x) => (typeof x === "number" ? cost(x) : cost(x[0], 1, x[1])));

// ------------------------------------------------------------ 챔피언 꾸러미

const BOOSTER_BOX: (readonly [number, Pack])[][] = [
  [
    [16, [1, 3, [2, 2]]],
    [13.5, [1, 3, 3, 3]],
    [13.5, [2, 2, 3, [1, 2]]],
    [13.5, [1, 1, 2, 3, 3]],
    [13.5, [1, 3, 3, [1, 2]]],
    [13.5, [1, 1, 2, 2, 3, 3]],
    [13.5, [1, 1, 2, [1, 2], [1, 2]]],
    [1.5, [1, [3, 2]]],
    [1.5, [1, 2, 3, 4]],
  ],
  [
    [22, [3, 3, 4, [2, 2]]],
    [11, [2, 4, 4, [2, 2]]],
    [11, [4, [1, 2], [1, 2], [1, 2], [1, 2]]],
    [11, [1, 1, 3, 3, 4, 4]],
    [11, [2, 4, 4, [1, 2], [1, 2]]],
    [10, [3, 4, [1, 3]]],
    [8, [1, 2, 4, [3, 2]]],
    [8, [3, 4, [3, 2]]],
    [5, [2, 2, 4, 4, 4]],
    [3, [3, 3, 3, 4, 5]],
  ],
  [
    [12, [5, [2, 3]]],
    [12, [1, 1, 2, 2, 5, [3, 2]]],
    [12, [5, [1, 2], [1, 2], [3, 2]]],
    [12, [4, 5, 5, [2, 2]]],
    [12, [1, 1, 4, 4, 5, 5]],
    [12, [1, 4, 4, 5, [2, 2]]],
    [12, [1, 5, 5, [1, 3]]],
    [7, [3, 5, [4, 2]]],
    [4, [3, 3, 5, [1, 3]]],
    [4, [4, 4, 4, 4, 4]],
    [1, [1, 4, [5, 2]]],
  ],
];
export const boosterBox = (stage: number): Grant[] =>
  pack(weighted(BOOSTER_BOX[Math.min(2, Math.max(0, stage - 2))]));

/** 부스터 팩: 정해진 단계 1명을 넣고 나머지를 합계에 맞춘다 */
export function boosterPack(total: number, sure: UnitCost): Grant[] {
  const costs: UnitCost[] = [sure];
  let left = total - sure;
  while (left > 0) {
    const c = rndInt(1, Math.min(sure, left, 5)) as UnitCost;
    costs.push(c);
    left -= c;
  }
  return costs.map((c) => cost(c, 1, c <= 2 && chance(0.05) ? 2 : 1));
}

const REUNION_10: (readonly [number, Pack])[] = [
  [24.5, [1, 2, 3, 4]],
  [13.5, [3, 4, [1, 2]]],
  [13.5, [1, 1, 1, 3, 4]],
  [13.5, [3, 3, 4]],
  [13.5, [2, 2, 3, 3]],
  [8, [1, 4, [2, 2]]],
  [8, [1, 1, 3, [2, 2]]],
  [4, [2, 4, 4]],
  [1.5, [1, 1, [3, 2]]],
];
const REUNION_16: (readonly [number, Pack])[] = [
  [25, [1, 2, 2, 3, 4, 4]],
  [22, [1, 2, 2, 2, 4, [2, 2]]],
  [21, [1, 1, 2, 2, 2, 4, 4]],
  [11, [2, 4, 4, [1, 2], [1, 2]]],
  [10, [3, 4, [1, 3]]],
  [8, [1, 1, 2, 4, [3, 2]]],
  [3, [2, 3, 3, 3, 5]],
];
export const reunionPack = (value: 10 | 16): Pack => weighted(value === 10 ? REUNION_10 : REUNION_16);

// ------------------------------------------------------------ 주사위·동전

export const coinFlip = (base: Grant[]): Grant[] => [
  ...base, ...(chance(0.5) ? [luckyRadiant] : [anvil("completed", 2)]),
];

export function slightlyMagicRoll(): { face: number; grants: Grant[] } {
  const face = rndInt(1, 6);
  const table: Grant[][] = [
    [reroll(6)],
    [gold(10)],
    [gold(3), cost(2, 1, 2)],
    [full(), reforger()],
    [{ t: "fielded", key: "hp", n: 160, labelKo: "전장의 챔피언 체력 +160" }],
    [emblem()],
  ];
  return { face, grants: table[face - 1] };
}

export function magicRoll(): { dice: number[]; grants: Grant[] } {
  const dice = [rndInt(1, 6), rndInt(1, 6), rndInt(1, 6)];
  const sum = dice[0] + dice[1] + dice[2];
  const key = [...dice].sort((a, b) => a - b).join("");
  const grants: Grant[] =
    ["111", "222", "333"].includes(key) ? [gold(rndInt(4, 6)), lesser(3)]
      : ["444", "555", "666"].includes(key) ? [item("DA_TacticiansCape")]
        : key === "266" ? [later("round", 3, "마법 알", [gold(5), cost(5, 2), crown()])]
          : sum <= 8 ? [{ t: "fielded", key: "hp", n: 250, labelKo: "전장의 챔피언 체력 +250" }]
            : sum <= 11 ? pack([[1, 2], [2, 2], [2, 2], [3, 2]])
              : sum <= 15 ? [{ t: "item", id: pick(["BFSword", "RecurveBow", "NeedlesslyLargeRod", "TearOfTheGoddess", "ChainVest", "NegatronCloak", "GiantsBelt", "SparringGloves"]), n: 4 }, reforger()]
                : [pan, comp(2)];
  return { dice, grants };
}

const UNEXPECTED: (readonly [number, Grant[]])[][] = [
  [[36, [cost(4, 2)]], [32, [anvil("component", 2), reforger(3)]], [25, [gold(9)]], [4, [anvil("artifact")]], [3, [crown()]]],
  [[36, [gold(5), lesser(2)]], [32, [gold(3), anvil("completed")]], [25, [gold(15)]], [4, [comp(3)]], [3, [emblem(2)]]],
  [[36, [gold(3), cost(5, 2)]], [32, [gold(5), lucky()]], [25, [gold(18)]], [4, [full(), comp(2)]], [3, [cost(5, 3), dup()]]],
];
export const unexpectedRoll = (stage: number): Grant[] => weighted(UNEXPECTED[Math.min(2, Math.max(0, stage - 2))]);

export const callToChaos = (): Grant[] =>
  pick<Grant[]>([
    [gold(58)],
    [xp(64)],
    [reroll(40)],
    [anvil("completed"), later("round", 11, "황금 알", goldenEgg())],
    [gold(8), luckyRadiant, remover()],
    [anvil("component", 2), pan, spatula],
    [thief(3), remover()],
    [lucky(3), remover()],
    [comp(6, true)],
  ]);

export function goldenEgg(): Grant[] {
  return weighted<Grant[]>([
    [15, [gold(88), crown()]],
    [15, [gold(30), crown(2), thief()]],
    [10, [gold(10), crown(), radiant(), artifact(), full(), remover()]],
    [10, [gold(25), full(3), dup(), remover(2)]],
    [15, [gold(10), crown(), radiant(2)]],
    [15, [gold(25), crown(), radiantThief, thief()]],
    [10, [gold(30), crown(), cost(5, 4), dup(2)]],
    [10, [gold(10), crown(), full(5), remover()]],
  ]);
}

// ------------------------------------------------------------ 버섯

export function mushrooms(n: number): Grant[] {
  const out = { reroll: 0, xp: 0, hp: 0 };
  let giants = 0;
  for (let i = 0; i < n; i++) {
    const giant = giants < 2 && chance(0.05);
    if (giant) giants += 1;
    const k = giant ? 2 : 1;
    const kind = rndInt(0, 2);
    if (kind === 0) out.reroll += k;
    else if (kind === 1) out.xp += 2 * k;
    else out.hp += 3 * k;
  }
  return [
    ...(out.reroll ? [reroll(out.reroll)] : []),
    ...(out.xp ? [xp(out.xp)] : []),
    ...(out.hp ? [hp(out.hp)] : []),
  ];
}

// ------------------------------------------------------------ 전리품 구

/**
 * 회색 전리품 구 하나. 몬스터·증강이 주는 회색 구의 공개 확률표가 없어
 * 발굴된 보물(비치 팝)의 회색 전리품 확률표를 함께 쓴다.
 */
export function grayLoot(stage: number): Grant[] {
  const s = Math.min(6, Math.max(2, stage));
  const tables: Record<number, (readonly [number, Grant[]])[]> = {
    2: [[75, [gold(1)]], [10, [unit("DA_Taric19")]], [10, [unit("DA_Zoe19")]], [5, [tiny()]]],
    3: [[65, [gold(1)]], [20, [cost(2)]], [10, [gold(2)]], [5, [lesser()]]],
    4: [[50, [gold(1)]], [20, [gold(2)]], [15, [cost(2)]], [5, [unit("DA_Syndra19")]], [5, [lesser()]], [5, [cost(3)]]],
    5: [[40, [gold(2)]], [20, [gold(1)]], [15, [cost(3)]], [10, [unit("DA_Graves19")]], [10, [cost(4)]], [5, [lesser()]]],
    6: [[50, [gold(2)]], [15, [gold(3)]], [10, [unit("DA_Graves19")]], [10, [gold(1)]], [10, [cost(4)]], [5, [lesser()]]],
  };
  return weighted(tables[s]);
}

export function blueLoot(stage: number): Grant[] {
  const s = Math.min(6, Math.max(2, stage));
  const tables: Record<number, (readonly [number, Grant[]])[]> = {
    2: [[100, [comp()]]],
    3: [[100, [comp()]]],
    4: [[40, [comp()]], [40, [unit("DA_Graves19")]], [20, [cost(4)]]],
    5: [[44, [comp()]], [17, [anvil("component")]], [17, [cost(5)]], [11, [dup()]], [11, [gold(5)]]],
    6: [[40, [anvil("component")]], [20, [comp()]], [20, [cost(5)]], [20, [gold(8)]]],
  };
  return weighted(tables[s]);
}

/** 발굴된 보물: 악기로 강화된 비치 팝 챔피언 한 종류마다 45% */
export function beachTreasure(stage: number, kinds: number): Grant[] {
  const out: Grant[] = [];
  for (let i = 0; i < kinds; i++) {
    if (!chance(0.45)) continue;
    out.push(...(stage >= 3 && chance(0.05) ? blueLoot(stage) : grayLoot(stage)));
  }
  return out;
}

// ------------------------------------------------------------ 특성 보상

/** 하이퍼팝 열광 보상 [필요 열광, 보상] */
export const HYPE_REWARDS: readonly (readonly [number, Grant[]])[] = [
  [5, [gold(1)]],
  [15, [tiny()]],
  [50, [gold(2)]],
  [100, [gold(3)]],
  [200, [gold(1), tiny()]],
  [350, [cost(1, 1, 2)]],
  [450, [gold(2), remover(2)]],
  [600, [lesser()]],
  [750, [comp()]],
  [900, [gold(9)]],
  [1050, [cost(4)]],
  [1300, [gold(3), anvil("component")]],
  [1600, [cost(4), cost(5)]],
  [2050, [comp(2)]],
  [2400, [emblem()]],
  [2650, [cost(5, 2)]],
  [2900, [anvil("artifact")]],
  [3300, [gold(50)]],
  [3750, [gold(80), { t: "state", key: "radiantAll", n: 1, labelKo: "장착한 완성 아이템이 모두 찬란하게 바뀝니다" }, crown(2)]],
];

/** 8비트 최고 점수 보상 */
export const BIT8_REWARDS: readonly (readonly [number, Grant[]])[] = [
  [50_000, [gold(4)]],
  [80_000, [gold(4), lesser()]],
  [125_000, [cost(5), cost(4)]],
  [175_000, [thief()]],
  [275_000, [full(), reforger(2)]],
  [500_000, [anvil("artifact")]],
  [700_000, [{ t: "state", key: "radiantAll", n: 1, labelKo: "장착한 완성 아이템이 모두 찬란하게 바뀝니다" }]],
  [1_000_000, [dup(9)]],
];

const TD_EMBLEM = item("DA_TrueDamage19_Emblem");
/** True Damage 블링을 바꿀 때 나오는 보상 [필요 블링, 후보] */
export const BLING_REWARDS: readonly (readonly [number, Grant[][]])[] = [
  [100, [[comp()], [gold(9)], [cost(3, 3)], [gold(3), cost(3, 2)]]],
  [150, [[gold(6), cost(3, 2)], [gold(5), lesser()], [gold(4), comp()], [unit("DA_Ekko19"), unit("DA_Qiyana19"), comp()]]],
  [225, [[gold(2), emblem()], [gold(4), cost(4), comp()], [comp(2)], [gold(12), comp()]]],
  [300, [[gold(10), comp(2)], [gold(1), cost(4, 2), comp()], [gold(10), full(), reforger()], [gold(2), TD_EMBLEM, comp()]]],
  [400, [[gold(8), comp(4)], [cost(4, 2), full(), lucky()], [gold(15), pan, spatula], [cost(5, 2), TD_EMBLEM, comp(2)], [gold(4), anvil("artifact"), full()]]],
  [500, [[gold(55), luckyRadiant], [gold(10), crown(), luckyRadiant], [cost(5, 2), radiant(), luckyRadiant, reforger()], [gold(8), anvil("completed", 2), luckyRadiant]]],
  [600, [
    [gold(25), crown(), luckyRadiant, lucky(), remover()],
    [gold(10), cost(5, 1, 2), luckyRadiant, full(3), remover()],
    [gold(20), unit("DA_Yasuo19", 2), unit("DA_Yone19", 2), item("DA_SteraksGageRadiant"), item("DA_HandOfJustice"), item("DA_Quicksilver"), remover(2)],
    [gold(30), unit("DA_Akali_TrueDamage19", 2), item("DA_InfinityEdgeRadiant"), anvil("completed", 2), remover()],
  ]],
];

/** 콜라보 구슬: 콜라보 챔피언의 단계 묶음 */
const COLLAB_ORBS: Record<number, (readonly [number, UnitCost[]])[]> = {
  2: [[10, [3]], [40, [1, 1]], [32, [2]], [18, [1]]],
  3: [[1, [4]], [25, [3]], [30, [1, 2]], [26, [2]], [18, [1, 1]]],
  4: [[1, [5]], [4, [4]], [1, [1, 3]], [10, [2, 2]], [35, [3]], [49, [1, 2]]],
  5: [[2, [5]], [1, [2, 3]], [1, [1, 4]], [39, [1, 3]], [29, [2, 2]], [28, [4]]],
};
export const collabOrb = (stage: number): UnitCost[] => weighted(COLLAB_ORBS[Math.min(5, Math.max(2, stage))]);

/** 스미치가 비트를 모아 얻는 상징의 누적 기준 */
export const SMEECH_EMBLEM_GOALS = [15, 105, 210, 345, 585, 825, 1035, 1260, 1485, 1735, 1985, 2485, 4985];

/** 특성 사다리: 배치한 비고유 특성 수 → 보상 */
export const TRAIT_LADDER: Record<number, () => Grant[]> = {
  2: () => [gold(1), reforger()],
  3: () => [gold(3)],
  4: () => [gold(5)],
  5: () => [comp()],
  6: () => (chance(0.5) ? [gold(7)] : [cost(3, 2)]),
  7: () => [gold(2), anvil("component")],
  8: () => (chance(0.57) ? [comp(2)] : [anvil("completed")]),
  9: () => [gold(10), cost(5, 2), lucky()],
  13: () => [gold(15), radiantThief, remover(2)],
  14: () => [gold(10), masterwork],
};

// ------------------------------------------------------------ 증강 보상

/** 탐사·출정 보상 */
export const EXPEDITION_REWARD: Grant[] = [gold(15), cost(5, 2), anvil("component"), masterwork];
export const WARPATH_REWARD: Grant[] = [cost(5, 3), cost(4, 1, 2), anvil("completed", 2)];

/** 치트 코드: 스테이지 → 나올 수 있는 순서 (B 구매, X 경험치, R 새로고침, S 판매) */
export const CHEAT_CODES: Record<number, string[]> = {
  2: ["BXRS"],
  3: ["RBRBRRS", "XBRSXBR", "XRBBBBB"],
  4: ["BRSBBRS", "BBXXSSR"],
  5: ["XXRRBSBS", "RRBBXXSS"],
  6: ["RSSSBBBX", "BSBSXXXR"],
};
export const CHEAT_REWARDS: Record<"s" | "g" | "p", Record<number, Grant[]>> = {
  s: { 2: [comp()], 3: [gold(4), cost(3, 2)], 4: [gold(5), cost(4, 2)], 5: [gold(12), cost(5, 2)], 6: [gold(10)] },
  g: { 2: [gold(3), comp()], 3: [gold(5), cost(3, 3)], 4: [gold(6), cost(4, 3)], 5: [gold(10), cost(5, 3)], 6: [gold(12)] },
  p: { 2: [gold(8), comp()], 3: [gold(9), cost(3, 3)], 4: [gold(4), cost(4, 5)], 5: [gold(12), cost(5, 4)], 6: [gold(14)] },
};
