import type { ChampionDef, OwnedUnit } from "./types";

export type MonsterGimmick =
  | "minion"
  | "scuttle_skitter"
  | "krug_brotherhood"
  | "wolf_ambush"
  | "raptor_enrage"
  | "dragon_breath"
  | "herald_charge";

export interface MonsterDef extends ChampionDef {
  isMonster: true;
  monsterGimmick: MonsterGimmick;
}

const MONSTER_LIST: MonsterDef[] = [
  {
    id: "PVE_MeleeMinion",
    nameEn: "Melee Minion",
    nameKo: "근접 미니언",
    cost: 1,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["협곡 미니언"],
    iconUrl: "",
    role: "fighter",
    hp: 340,
    ad: 26,
    armor: 15,
    mr: 15,
    attackSpeed: 0.65,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 0,
    maxMana: 0,
    accentColor: "#ef4444",
    isMonster: true,
    monsterGimmick: "minion",
    skill: {
      nameKo: "미니언 검격",
      descKo: "근접한 전략가의 챔피언을 검으로 공격합니다.",
      pattern: "single_burst",
      damageType: "physical",
      baseValue: [40, 60, 90],
      color: "#ef4444",
    },
  },
  {
    id: "PVE_CasterMinion",
    nameEn: "Caster Minion",
    nameKo: "원거리 미니언",
    cost: 1,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["협곡 미니언"],
    iconUrl: "",
    role: "caster",
    hp: 240,
    ad: 34,
    armor: 10,
    mr: 15,
    attackSpeed: 0.65,
    critChance: 25,
    critDamage: 140,
    range: 3,
    startMana: 0,
    maxMana: 60,
    accentColor: "#60a5fa",
    isMonster: true,
    monsterGimmick: "minion",
    skill: {
      nameKo: "비전 마력탄",
      descKo: "강화된 마법 구체를 발사해 대상에게 마법 피해를 입힙니다.",
      pattern: "single_burst",
      damageType: "magic",
      baseValue: [95, 130, 180],
      color: "#60a5fa",
    },
  },
  {
    id: "PVE_SiegeMinion",
    nameEn: "Siege Minion",
    nameKo: "대포 미니언",
    cost: 2,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["공성 미니언"],
    iconUrl: "",
    role: "marksman",
    hp: 520,
    ad: 44,
    armor: 25,
    mr: 25,
    attackSpeed: 0.65,
    critChance: 25,
    critDamage: 140,
    range: 3,
    startMana: 20,
    maxMana: 70,
    accentColor: "#f59e0b",
    isMonster: true,
    monsterGimmick: "minion",
    skill: {
      nameKo: "중포병 포격",
      descKo: "대구경 포탄을 발사해 대상과 인접 적에게 물리 피해를 입힙니다.",
      pattern: "aoe_circle",
      damageType: "physical",
      baseValue: [130, 190, 260],
      radius: 1,
      color: "#f59e0b",
    },
  },
  {
    id: "PVE_ScuttleCrab",
    nameEn: "Scuttle Crab",
    nameKo: "보물 바위 게",
    cost: 2,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["바위 게 파티"],
    iconUrl: "",
    role: "tank",
    hp: 780,
    ad: 24,
    armor: 35,
    mr: 35,
    attackSpeed: 0.55,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 20,
    maxMana: 70,
    accentColor: "#34d399",
    isMonster: true,
    monsterGimmick: "scuttle_skitter",
    skill: {
      nameKo: "단단한 등껍질",
      descKo: "등껍질을 웅크려 보호막을 얻고 옆으로 미끄러집니다.",
      pattern: "shield_slam",
      damageType: "magic",
      baseValue: [60, 90, 130],
      secondaryValue: [220, 340, 480],
      radius: 1,
      color: "#34d399",
    },
  },
  {
    id: "PVE_GiantScuttle",
    nameEn: "Golden Giant Scuttle",
    nameKo: "대왕 황금 바위 게",
    cost: 5,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["바위 게 보스"],
    iconUrl: "",
    role: "tank",
    hp: 2600,
    ad: 85,
    armor: 55,
    mr: 55,
    attackSpeed: 0.72,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 30,
    maxMana: 75,
    accentColor: "#fde047",
    isMonster: true,
    monsterGimmick: "scuttle_skitter",
    skill: {
      nameKo: "황금 게 거품 강타",
      descKo: "두꺼운 보호막을 두르고 주변 적들에게 거품 충격파를 일으킵니다.",
      pattern: "shield_slam",
      damageType: "magic",
      baseValue: [280, 420, 620],
      secondaryValue: [520, 780, 1100],
      radius: 2,
      ccDuration: 1.1,
      color: "#fde047",
    },
  },
  {
    id: "PVE_AncientKrug",
    nameEn: "Ancient Krug",
    nameKo: "고대 돌거북",
    cost: 3,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["2-7 정글 몬스터"],
    iconUrl: "",
    role: "tank",
    hp: 1350,
    ad: 92,
    armor: 55,
    mr: 45,
    attackSpeed: 0.58,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 30,
    maxMana: 85,
    accentColor: "#d6d3d1",
    isMonster: true,
    monsterGimmick: "krug_brotherhood",
    skill: {
      nameKo: "암석 대지 분쇄",
      descKo: "바위 주먹으로 지면을 강타해 물리 피해와 기절을 입힙니다. (다른 돌거북 사망 시 체력 대폭 회복!)",
      pattern: "shield_slam",
      damageType: "physical",
      baseValue: [210, 310, 450],
      secondaryValue: [280, 380, 520],
      adRatio: 1.3,
      radius: 1,
      ccDuration: 1.1,
      color: "#d6d3d1",
    },
  },
  {
    id: "PVE_MiniKrug",
    nameEn: "Krug",
    nameKo: "돌거북",
    cost: 2,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["2-7 정글 몬스터"],
    iconUrl: "",
    role: "tank",
    hp: 1050,
    ad: 76,
    armor: 45,
    mr: 35,
    attackSpeed: 0.6,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 20,
    maxMana: 80,
    accentColor: "#a8a29e",
    isMonster: true,
    monsterGimmick: "krug_brotherhood",
    skill: {
      nameKo: "바위 굴러치기",
      descKo: "몸을 말아 부딪혀 물리 피해를 입힙니다. (다른 돌거북 사망 시 체력 회복)",
      pattern: "single_burst",
      damageType: "physical",
      baseValue: [165, 240, 330],
      adRatio: 1.2,
      color: "#a8a29e",
    },
  },
  {
    id: "PVE_GreaterWolf",
    nameEn: "Greater Murk Wolf",
    nameKo: "우두머리 어스름늑대",
    cost: 3,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["3-7 암살 몬스터"],
    iconUrl: "",
    role: "assassin",
    hp: 1950,
    ad: 118,
    armor: 35,
    mr: 35,
    attackSpeed: 0.88,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 20,
    maxMana: 60,
    accentColor: "#818cf8",
    isMonster: true,
    monsterGimmick: "wolf_ambush",
    skill: {
      nameKo: "우두머리 송곳니 물어뜯기",
      descKo: "전투 시작 시 후열로 기습 도약하며, 스킬 시전 시 치명적인 물리 피해를 입힙니다.",
      pattern: "assassin_leap",
      damageType: "physical",
      baseValue: [290, 420, 600],
      adRatio: 1.65,
      color: "#818cf8",
    },
  },
  {
    id: "PVE_MurkWolf",
    nameEn: "Murk Wolf",
    nameKo: "어스름늑대",
    cost: 2,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["3-7 암살 몬스터"],
    iconUrl: "",
    role: "assassin",
    hp: 980,
    ad: 82,
    armor: 25,
    mr: 25,
    attackSpeed: 0.85,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 15,
    maxMana: 55,
    accentColor: "#6366f1",
    isMonster: true,
    monsterGimmick: "wolf_ambush",
    skill: {
      nameKo: "무리 습격",
      descKo: "전투 시작 시 적 후열로 도약해 물어뜯습니다.",
      pattern: "single_burst",
      damageType: "physical",
      baseValue: [190, 270, 390],
      adRatio: 1.4,
      color: "#6366f1",
    },
  },
  {
    id: "PVE_CrimsonRaptor",
    nameEn: "Crimson Raptor",
    nameKo: "우두머리 칼날부리",
    cost: 4,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["4-7 광폭화 몬스터"],
    iconUrl: "",
    role: "fighter",
    hp: 2950,
    ad: 138,
    armor: 50,
    mr: 50,
    attackSpeed: 0.85,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 20,
    maxMana: 60,
    accentColor: "#fb923c",
    isMonster: true,
    monsterGimmick: "raptor_enrage",
    skill: {
      nameKo: "진홍빛 부리 난무",
      descKo: "동료 칼날부리가 쓰러질 때마다 공격 속도와 공격력이 광폭화됩니다!",
      pattern: "frenzy_buff",
      damageType: "physical",
      baseValue: [340, 490, 700],
      adRatio: 1.75,
      color: "#fb923c",
    },
  },
  {
    id: "PVE_MiniRaptor",
    nameEn: "Raptor",
    nameKo: "칼날부리",
    cost: 3,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["4-7 광폭화 몬스터"],
    iconUrl: "",
    role: "fighter",
    hp: 1550,
    ad: 96,
    armor: 35,
    mr: 35,
    attackSpeed: 0.82,
    critChance: 25,
    critDamage: 140,
    range: 2,
    startMana: 15,
    maxMana: 55,
    accentColor: "#fdba74",
    isMonster: true,
    monsterGimmick: "raptor_enrage",
    skill: {
      nameKo: "날카로운 깃털 쪼기",
      descKo: "동료 칼날부리가 쓰러질 때마다 함께 광폭화됩니다.",
      pattern: "single_burst",
      damageType: "physical",
      baseValue: [220, 320, 460],
      adRatio: 1.45,
      color: "#fdba74",
    },
  },
  {
    id: "PVE_ElderDragon",
    nameEn: "Elder Dragon",
    nameKo: "장로 드래곤",
    cost: 7,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["5-7 고대 레이드 보스"],
    iconUrl: "",
    role: "caster",
    hp: 7600,
    ad: 210,
    armor: 85,
    mr: 85,
    attackSpeed: 0.82,
    critChance: 25,
    critDamage: 140,
    range: 3,
    startMana: 35,
    maxMana: 75,
    accentColor: "#fbbf24",
    isMonster: true,
    monsterGimmick: "dragon_breath",
    skill: {
      nameKo: "장로의 소각 화염 브레스",
      descKo: "전방 광역에 고대 용의 불길을 뿜어 막대한 마법 피해와 화상을 입힙니다.",
      pattern: "aoe_circle",
      damageType: "magic",
      baseValue: [680, 980, 1450],
      radius: 2,
      color: "#f97316",
    },
  },
  {
    id: "PVE_RiftHerald",
    nameEn: "Rift Herald",
    nameKo: "협곡의 전령",
    cost: 7,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["6-7 공허 레이드 보스"],
    iconUrl: "",
    role: "tank",
    hp: 9800,
    ad: 255,
    armor: 105,
    mr: 105,
    attackSpeed: 0.85,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 40,
    maxMana: 80,
    accentColor: "#e879f9",
    isMonster: true,
    monsterGimmick: "herald_charge",
    skill: {
      nameKo: "공허의 파쇄 돌진",
      descKo: "거대한 집게와 박치기로 전장을 뒤흔들어 광역 피해·기절을 가하고 두꺼운 보호막을 얻습니다.",
      pattern: "shield_slam",
      damageType: "physical",
      baseValue: [760, 1100, 1600],
      secondaryValue: [1200, 1600, 2200],
      adRatio: 1.85,
      radius: 2,
      ccDuration: 1.75,
      color: "#e879f9",
    },
  },
];

const MONSTERS_BY_ID = new Map<string, MonsterDef>();
for (const m of MONSTER_LIST) {
  MONSTERS_BY_ID.set(m.id, m);
}

export function getMonsterDef(id: string): MonsterDef | undefined {
  return MONSTERS_BY_ID.get(id);
}

export function isMonsterId(id: string): boolean {
  return MONSTERS_BY_ID.has(id);
}

export function getAllMonsters(): MonsterDef[] {
  return MONSTER_LIST;
}

/** 스테이지·라운드 및 은하계(바위 게 파티)에 맞는 실제 TFT PvE 몬스터 웨이브 생성 */
export function spawnAuthenticPveWave(
  stage: number,
  round: number,
  scuttleParty = false,
): { titleKo: string; units: OwnedUnit[] } {
  const mk = (
    idx: number,
    defId: string,
    row: number,
    col: number,
    items: string[] = [],
  ): OwnedUnit => ({
    uid: `pve_${stage}_${round}_${idx}`,
    defId,
    star: 1,
    items,
    boardPos: { row, col },
    benchSlot: null,
  });

  if (scuttleParty) {
    if (stage === 1) {
      const cnt = round === 2 ? 2 : round === 3 ? 3 : 4;
      const cols = [2, 4, 1, 5];
      return {
        titleKo: `🦀 보물 바위 게 파티 (1-${round})`,
        units: Array.from({ length: cnt }, (_, i) =>
          mk(i + 1, "PVE_ScuttleCrab", i < 2 ? 0 : 1, cols[i]),
        ),
      };
    }
    return {
      titleKo: `🦀 대왕 황금 바위 게 (${stage}-${round})`,
      units: [
        mk(1, "PVE_GiantScuttle", 0, 3, stage >= 4 ? ["DA_WarmogsArmor", "DA_TitansResolve"] : []),
        mk(2, "PVE_ScuttleCrab", 1, 1),
        mk(3, "PVE_ScuttleCrab", 1, 5),
      ],
    };
  }

  // 스테이지 1: 협곡 미니언 웨이브 (1-2, 1-3, 1-4)
  if (stage === 1) {
    if (round <= 2) {
      return {
        titleKo: "협곡 미니언 정찰대 (1-2)",
        units: [
          mk(1, "PVE_MeleeMinion", 0, 2),
          mk(2, "PVE_MeleeMinion", 0, 4),
        ],
      };
    }
    if (round === 3) {
      return {
        titleKo: "협곡 미니언 본대 (1-3)",
        units: [
          mk(1, "PVE_MeleeMinion", 0, 2),
          mk(2, "PVE_MeleeMinion", 0, 4),
          mk(3, "PVE_CasterMinion", 2, 2),
          mk(4, "PVE_CasterMinion", 2, 4),
        ],
      };
    }
    return {
      titleKo: "공성 미니언 수비대 (1-4)",
      units: [
        mk(1, "PVE_MeleeMinion", 0, 1),
        mk(2, "PVE_MeleeMinion", 0, 5),
        mk(3, "PVE_SiegeMinion", 1, 3),
        mk(4, "PVE_CasterMinion", 2, 2),
        mk(5, "PVE_CasterMinion", 2, 4),
      ],
    };
  }

  // 스테이지 2-7: 실제 TFT 돌거북(크루그) 삼각 진형 (우측 2마리 집중 vs 좌측 고립 1마리!)
  if (stage === 2) {
    return {
      titleKo: "🪨 고대 돌거북 소굴 (2-7)",
      units: [
        mk(1, "PVE_AncientKrug", 0, 1),
        mk(2, "PVE_AncientKrug", 0, 5),
        mk(3, "PVE_MiniKrug", 1, 4),
      ],
    };
  }

  // 스테이지 3-7: 어스름늑대 암살 무리 (우두머리 1 + 부하 늑대 4)
  if (stage === 3) {
    return {
      titleKo: "🐺 어스름늑대 무리 (3-7)",
      units: [
        mk(1, "PVE_GreaterWolf", 0, 3),
        mk(2, "PVE_MurkWolf", 1, 1),
        mk(3, "PVE_MurkWolf", 1, 2),
        mk(4, "PVE_MurkWolf", 1, 4),
        mk(5, "PVE_MurkWolf", 1, 5),
      ],
    };
  }

  // 스테이지 4-7: 칼날부리 무리 (우두머리 1 + 칼날부리 4 — 처치 시 광폭화!)
  if (stage === 4) {
    return {
      titleKo: "🦅 진홍빛 칼날부리 둥지 (4-7)",
      units: [
        mk(1, "PVE_CrimsonRaptor", 0, 3),
        mk(2, "PVE_MiniRaptor", 0, 2),
        mk(3, "PVE_MiniRaptor", 0, 4),
        mk(4, "PVE_MiniRaptor", 1, 1),
        mk(5, "PVE_MiniRaptor", 1, 5),
      ],
    };
  }

  // 스테이지 5-7: 장로 드래곤 단독 레이드 보스
  if (stage === 5) {
    return {
      titleKo: "🐉 고대 장로 드래곤 (5-7)",
      units: [
        mk(1, "PVE_ElderDragon", 1, 3, ["DA_Morellonomicon", "DA_DragonsClaw"]),
      ],
    };
  }

  // 스테이지 6-7+: 협곡의 전령 레이드 보스
  return {
    titleKo: `👾 공허의 협곡의 전령 (${stage}-7)`,
    units: [
      mk(1, "PVE_RiftHerald", 0, 3, ["DA_WarmogsArmor", "DA_BrambleVest", "DA_TitansResolve"]),
    ],
  };
}
