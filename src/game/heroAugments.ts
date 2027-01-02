import type { ChampionDef, UnitRole } from "./types";

/** 영웅 증강: 가장 강한 해당 챔피언 1명의 역할과 기본 능력치가 바뀐다 (19.2b 수치) */
export interface HeroAugment {
  augmentId: string;
  defId: string;
  role: UnitRole;
  officialRoleKo: string;
  hpByStar: [number, number, number];
  adByStar: [number, number, number];
  attackSpeed: number;
  armor: number;
  range: number;
  startMana: number;
  maxMana: number;
  /** 영웅 증강을 적용하면 사라지는 특성 */
  losesTraitEn?: string;
  skillNameKo: string;
  skillDescKo: string;
}

export const HERO_AUGMENTS: HeroAugment[] = [
  {
    augmentId: "da_elise19_heroaugment", defId: "DA_Elise19", role: "assassin", officialRoleKo: "주문력 암살자",
    hpByStar: [700, 1260, 2268], adByStar: [40, 60, 90], attackSpeed: 0.7, armor: 40, range: 1, startMana: 0, maxMana: 30,
    skillNameKo: "깨물기",
    skillDescKo: "대상에게 250/375/600(AP) 마법 피해(탱커에게 +40%). 처치하면 체력이 낮은 적에게 70% 위력으로 다시 씁니다.",
  },
  {
    augmentId: "da_kennen19_heroaugment", defId: "DA_Kennen19", role: "assassin", officialRoleKo: "주문력 암살자",
    hpByStar: [550, 990, 1782], adByStar: [30, 45, 68], attackSpeed: 0.7, armor: 40, range: 1, startMana: 0, maxMana: 30,
    skillNameKo: "짜릿한 돌진",
    skillDescKo: "3칸 내 가장 먼 적에게 돌진해 25/35/60(AP), 번개로 90/135/215(AP) 마법 피해. 이번 게임의 처치마다 번개에 고정 피해 +2.",
  },
  {
    augmentId: "da_lillia19_heroaugment", defId: "DA_Lillia19", role: "fighter", officialRoleKo: "주문력 전사",
    hpByStar: [700, 1260, 2268], adByStar: [20, 30, 45], attackSpeed: 0.7, armor: 40, range: 1, startMana: 0, maxMana: 30,
    skillNameKo: "꿈가루 활보",
    skillDescKo: "모든 피해 흡혈 18%. 뛰어들어 주변에 20/30/45(AP) 마법 피해와 꿈가루 중첩. 중첩마다 16초에 걸쳐 215/325/500(AP) 피해.",
  },
  {
    augmentId: "da_olaf19_heroaugment", defId: "DA_Olaf19", role: "marksman", officialRoleKo: "공격력 원거리 딜러",
    hpByStar: [500, 900, 1620], adByStar: [45, 68, 101], attackSpeed: 0.75, armor: 25, range: 4, startMana: 0, maxMana: 50,
    losesTraitEn: "Rock",
    skillNameKo: "도끼 크레센도",
    skillDescKo: "다음 기본 공격 3회가 불타는 도끼로 바뀌어 165/250/400(AD) + 15/20/30(AP) 물리 피해. 쓸 때마다 횟수 +1.",
  },
  {
    augmentId: "da_sett19_heroaugment", defId: "DA_Sett19", role: "fighter", officialRoleKo: "공격력 전사",
    hpByStar: [700, 1260, 2268], adByStar: [50, 75, 113], attackSpeed: 0.6, armor: 40, range: 1, startMana: 0, maxMana: 35,
    skillNameKo: "펀치라인",
    skillDescKo: "대상에게 305/460/735(AD) + 50/75/115(AP) 물리 피해. 체력 14% 아래의 적을 처형하며 뒤로 날려 관통 피해를 입힙니다.",
  },
  {
    augmentId: "da_annie19_heroaugment", defId: "DA_Annie19", role: "caster", officialRoleKo: "주문력 마법사",
    hpByStar: [900, 1620, 2916], adByStar: [30, 45, 68], attackSpeed: 0.7, armor: 45, range: 8, startMana: 0, maxMana: 30,
    skillNameKo: "티버 탑승",
    skillDescKo: "티버 위에 올라탄 동안 피해에 면역이고 매초 주문력 +4%. 대상에게 190/285/475(AP), 주변 적 2명에게 60/90/145(AP) 마법 피해.",
  },
  {
    augmentId: "da_renekton19_heroaugment", defId: "DA_Renekton19", role: "fighter", officialRoleKo: "공격력 전사",
    hpByStar: [950, 1710, 3078], adByStar: [60, 90, 135], attackSpeed: 0.75, armor: 40, range: 1, startMana: 40, maxMana: 40,
    skillNameKo: "안전 요원 출동",
    skillDescKo: "일광욕을 하며 전투를 시작하고, 아군이 위험해지면 출동해 보호막을 주고 적을 벱니다.",
  },
];

const BY_DEF = new Map(HERO_AUGMENTS.map((h) => [h.defId, h]));

export function getHeroAugmentFor(defId: string, augments: string[]): HeroAugment | undefined {
  const h = BY_DEF.get(defId);
  return h && augments.includes(h.augmentId) ? h : undefined;
}

/** 영웅 증강을 적용한 챔피언 정의 */
export function withHeroAugment(def: ChampionDef, h: HeroAugment): ChampionDef {
  const magic = h.role === "assassin" || h.role === "caster" || h.defId === "DA_Lillia19";
  return {
    ...def,
    role: h.role,
    officialRoleKo: h.officialRoleKo,
    hp: h.hpByStar[0],
    hpByStar: h.hpByStar,
    ad: h.adByStar[0],
    adByStar: h.adByStar,
    attackSpeed: h.attackSpeed,
    armor: h.armor,
    mr: h.armor,
    range: h.range,
    startMana: h.startMana,
    maxMana: h.maxMana,
    traitsEn: def.traitsEn.filter((t) => t !== h.losesTraitEn),
    manaPerAttack: h.role === "caster" ? 7 : 10,
    passiveManaRegen: h.role === "caster" ? 2 : 0,
    isTankManaOnHit: false,
    isFighterStageAs: h.role === "fighter",
    isAssassinOffTargetDr: h.role === "assassin",
    noMana: false,
    isAttackStackMana: false,
    isTimerMana: false,
    noBasicAttack: false,
    castSeconds: 0.45,
    skill: {
      ...def.skill,
      nameKo: h.skillNameKo,
      descKo: h.skillDescKo,
      damageType: magic ? "magic" : "physical",
    },
  };
}
