import type { ChampionDef, UnitRole } from "./types";

/** 챔피언이 아닌 아군 기물(소환물과 훈련 봇). 상점·챔피언 도감에는 나오지 않는다 */
export const SUMMON_IDOL = "SUMMON_InfernalIdol";
export const SUMMON_GHOUL = "SUMMON_Ghoul";
export const SUMMON_MAIDEN = "SUMMON_IronMaiden";
export const SUMMON_VOID = "SUMMON_VoidCreature";
export const SUMMON_STATUE = "SUMMON_Statue";
export const DUMMY_TRAINING = "DUMMY_Training";
export const DUMMY_TOWER = "DUMMY_Tower";
export const DUMMY_PINATA = "DUMMY_Pinata";
export const DUMMY_OMELAS = "DUMMY_Omelas";
export const DUMMY_ARMOR = "DUMMY_ArmorStand";
export const DUMMY_DUMMIFY = "DUMMY_Dummify";

interface SummonSpec {
  id: string;
  nameKo: string;
  role: UnitRole;
  hp: [number, number, number];
  ad: number;
  armor: number;
  attackSpeed: number;
  range?: number;
  startMana?: number;
  maxMana?: number;
  color: string;
  descKo: string;
}

const SPECS: SummonSpec[] = [
  {
    id: SUMMON_IDOL, nameKo: "지옥의 우상", role: "tank", hp: [350, 350, 350], ad: 40, armor: 60, attackSpeed: 0.7,
    startMana: 30, maxMana: 80, color: "#f97316",
    descKo: "3번째 기본 공격마다 일직선을 내리쳐 마법 피해를 입히고 체력을 회복합니다. 락 챔피언의 별 등급 합계만큼 강해집니다.",
  },
  {
    id: SUMMON_GHOUL, nameKo: "펜타킬 구울", role: "fighter", hp: [300, 300, 300], ad: 25, armor: 20, attackSpeed: 0.7,
    color: "#ef4444", descKo: "나타난 직후 공격 속도가 크게 오르고 4초에 걸쳐 원래대로 돌아옵니다.",
  },
  {
    id: SUMMON_MAIDEN, nameKo: "강철의 여인", role: "fighter", hp: [1000, 1000, 1000], ad: 140, armor: 40, attackSpeed: 0.7,
    color: "#dc2626", descKo: "펜타킬(7)이 처음 처형한 적의 자리에서 나타납니다.",
  },
  {
    id: SUMMON_VOID, nameKo: "공허 생물", role: "tank", hp: [1400, 1400, 1400], ad: 80, armor: 40, attackSpeed: 0.7,
    color: "#a855f7", descKo: "즈롯 차원문이 전투 시작 때 불러내는 생물입니다. 스테이지가 지날수록 강해집니다.",
  },
  {
    id: SUMMON_STATUE, nameKo: "클래식 조각상", role: "tank", hp: [600, 600, 600], ad: 0, armor: 30, attackSpeed: 0.2,
    color: "#fbbf24", descKo: "쓰러지면 인접한 적을 4초 동안 매료시킵니다.",
  },
  {
    id: DUMMY_TRAINING, nameKo: "훈련 봇", role: "tank", hp: [550, 990, 1782], ad: 0, armor: 30, attackSpeed: 0.2,
    color: "#94a3b8", descKo: "공격하지 않는 허수아비입니다. 팀 자리를 차지하지 않습니다.",
  },
  {
    id: DUMMY_ARMOR, nameKo: "갑옷 받침대 봇", role: "tank", hp: [550, 990, 1782], ad: 0, armor: 30, attackSpeed: 0.2,
    color: "#cbd5e1", descKo: "도적의 장갑을 낀 훈련 봇입니다. 언제나 탱커 아이템이 나옵니다.",
  },
  {
    id: DUMMY_PINATA, nameKo: "피냐타 봇", role: "tank", hp: [550, 990, 1782], ad: 0, armor: 30, attackSpeed: 0.2,
    color: "#f472b6", descKo: "피해를 700 입을 때마다 1골드를 떨어뜨립니다.",
  },
  {
    id: DUMMY_OMELAS, nameKo: "제물 봇", role: "tank", hp: [550, 990, 1782], ad: 0, armor: 30, attackSpeed: 0.2,
    color: "#eab308", descKo: "내구력이 60%이고, 살아 있는 동안 아군이 받을 피해를 대신 받습니다.",
  },
  {
    id: DUMMY_TOWER, nameKo: "거대 훈련 봇", role: "tank", hp: [450, 450, 450], ad: 0, armor: 30, attackSpeed: 0.2,
    color: "#38bdf8", descKo: "4초마다 가장 가까운 적 3명에게 최대 체력의 5%만큼 고정 피해를 입힙니다.",
  },
  {
    id: DUMMY_DUMMIFY, nameKo: "변환된 훈련 봇", role: "tank", hp: [550, 550, 550], ad: 0, armor: 30, attackSpeed: 0.2,
    color: "#f59e0b", descKo: "잃은 챔피언 체력 합계의 75%를 지닌 훈련 봇입니다. 스테이지마다 체력이 1150 늘어납니다.",
  },
];

const DEFS = new Map<string, ChampionDef>();
for (const s of SPECS) {
  const maxMana = s.maxMana ?? 0;
  DEFS.set(s.id, {
    id: s.id,
    nameEn: s.id.replace(/^(SUMMON|DUMMY)_/, ""),
    nameKo: s.nameKo,
    cost: 1,
    traitsEn: [],
    traitIds: [],
    traitsKo: [s.id.startsWith("DUMMY_") ? "훈련 봇" : "소환물"],
    iconUrl: "",
    role: s.role,
    hp: s.hp[0],
    hpByStar: s.hp,
    ad: s.ad,
    adByStar: [s.ad, s.ad, s.ad],
    armor: s.armor,
    mr: s.armor,
    attackSpeed: s.attackSpeed,
    critChance: 25,
    critDamage: 140,
    range: s.range ?? 1,
    startMana: s.startMana ?? 0,
    maxMana,
    manaPerAttack: 10,
    passiveManaRegen: 0,
    isTankManaOnHit: false,
    isFighterStageAs: false,
    isAssassinOffTargetDr: false,
    noMana: maxMana <= 0,
    isAttackStackMana: false,
    isTimerMana: false,
    noBasicAttack: s.ad <= 0,
    castSeconds: 0.45,
    accentColor: s.color,
    skill: {
      nameKo: s.nameKo,
      descKo: s.descKo,
      pattern: "single_burst",
      damageType: "magic",
      baseValue: [0, 0, 0],
      color: s.color,
    },
  });
}

export function getSummonDef(id: string): ChampionDef | undefined {
  return DEFS.get(id);
}

export function isDummyId(id: string): boolean {
  return id.startsWith("DUMMY_");
}
