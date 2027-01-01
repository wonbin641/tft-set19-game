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
    hp: 200,
    ad: 16,
    armor: 0,
    mr: 0,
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
      nameKo: "미니언 기본 공격",
      descKo: "마나와 스킬이 없으며 근접한 챔피언에게 기본 공격만 가합니다.",
      pattern: "single_burst",
      damageType: "physical",
      baseValue: [0, 0, 0],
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
    hp: 130,
    ad: 24,
    armor: 0,
    mr: 0,
    attackSpeed: 0.65,
    critChance: 25,
    critDamage: 140,
    range: 3,
    startMana: 0,
    maxMana: 0,
    accentColor: "#60a5fa",
    isMonster: true,
    monsterGimmick: "minion",
    skill: {
      nameKo: "원거리 미니언 탄환",
      descKo: "마나와 스킬이 없으며 원거리에서 기본 공격 탄환만 발사합니다.",
      pattern: "single_burst",
      damageType: "physical",
      baseValue: [0, 0, 0],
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
    hp: 210,
    ad: 0,
    armor: 0,
    mr: 0,
    attackSpeed: 0.55,
    critChance: 0,
    critDamage: 140,
    range: 1,
    startMana: 0,
    maxMana: 0,
    accentColor: "#34d399",
    isMonster: true,
    monsterGimmick: "scuttle_skitter",
    skill: {
      nameKo: "보물 품은 도주",
      descKo: "공격하지 않고 전장을 돌아다니며 처치 시 풍성한 전리품을 떨어뜨립니다.",
      pattern: "shield_slam",
      damageType: "magic",
      baseValue: [0, 0, 0],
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
    hp: 1200,
    ad: 88,
    armor: 50,
    mr: 25,
    attackSpeed: 0.65,
    critChance: 25,
    critDamage: 140,
    range: 1,
    startMana: 0,
    maxMana: 0,
    accentColor: "#d6d3d1",
    isMonster: true,
    monsterGimmick: "krug_brotherhood",
    skill: {
      nameKo: "돌거북 결속",
      descKo: "한 마리가 쓰러지면 살아남은 나머지 돌거북이 체력을 전부 회복합니다.",
      pattern: "shield_slam",
      damageType: "physical",
      baseValue: [0, 0, 0],
      radius: 1,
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
    id: "PVE_CloudDrake",
    nameEn: "Cloud Drake",
    nameKo: "바람 드래곤",
    cost: 5,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["5-7 바람 레이드 보스"],
    iconUrl: "",
    role: "caster",
    hp: 5800,
    ad: 175,
    armor: 70,
    mr: 70,
    attackSpeed: 0.85,
    critChance: 25,
    critDamage: 140,
    range: 2,
    startMana: 30,
    maxMana: 75,
    accentColor: "#38bdf8",
    isMonster: true,
    monsterGimmick: "dragon_breath",
    skill: {
      nameKo: "질풍의 폭풍 브레스",
      descKo: "전방 부채꼴 범위에 거센 칼바람 브레스를 뿜어 광역 마법 피해를 입힙니다.",
      pattern: "aoe_circle",
      damageType: "magic",
      baseValue: [520, 760, 1120],
      radius: 2,
      color: "#38bdf8",
    },
  },
  {
    id: "PVE_ElderDragon",
    nameEn: "Elder Dragon",
    nameKo: "장로 드래곤",
    cost: 7,
    traitsEn: [],
    traitIds: [],
    traitsKo: ["6-7 고대 레이드 보스"],
    iconUrl: "",
    role: "caster",
    hp: 7600,
    ad: 210,
    armor: 85,
    mr: 85,
    attackSpeed: 0.82,
    critChance: 25,
    critDamage: 140,
    range: 2,
    startMana: 35,
    maxMana: 75,
    accentColor: "#fbbf24",
    isMonster: true,
    monsterGimmick: "dragon_breath",
    skill: {
      nameKo: "장로의 소각 화염 브레스",
      descKo: "전방 부채꼴 광역에 고대 용의 불길을 뿜어 막대한 마법 피해와 화상을 입힙니다.",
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
    traitsKo: ["7-7 공허 레이드 보스"],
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
    if (stage < 5) {
      const cnt = stage === 1 ? (round === 2 ? 2 : round === 3 ? 3 : 4) : 4;
      const cols = [2, 4, 1, 5];
      return {
        titleKo: `🦀 보물 바위 게 웅덩이 (${stage}-${round})`,
        units: Array.from({ length: cnt }, (_, i) =>
          mk(i + 1, "PVE_ScuttleCrab", i < 2 ? 0 : 1, cols[i]),
        ),
      };
    }
    return {
      titleKo: `🦀 대왕 황금 바위 게 (${stage}-${round})`,
      units: [
        mk(1, "PVE_GiantScuttle", 0, 3, stage >= 6 ? ["DA_WarmogsArmor", "DA_TitansResolve"] : []),
        mk(2, "PVE_ScuttleCrab", 1, 1),
        mk(3, "PVE_ScuttleCrab", 1, 5),
      ],
    };
  }

  // 스테이지 1: 세트 19 공식 협곡 미니언 웨이브 (1-2: 근접 2 / 1-3: 근접 2, 원거리 1 / 1-4: 근접 2, 원거리 2)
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
          mk(3, "PVE_CasterMinion", 2, 3),
        ],
      };
    }
    return {
      titleKo: "협곡 미니언 수비대 (1-4)",
      units: [
        mk(1, "PVE_MeleeMinion", 0, 2),
        mk(2, "PVE_MeleeMinion", 0, 4),
        mk(3, "PVE_CasterMinion", 2, 2),
        mk(4, "PVE_CasterMinion", 2, 4),
      ],
    };
  }

  // 스테이지 2-7: 세트 19 공식 고대 돌거북 3마리 삼각 진형 (우측 2마리 집중 vs 좌측 고립 1마리!)
  if (stage === 2) {
    return {
      titleKo: "🪨 고대 돌거북 소굴 (2-7)",
      units: [
        mk(1, "PVE_AncientKrug", 0, 1),
        mk(2, "PVE_AncientKrug", 0, 5),
        mk(3, "PVE_AncientKrug", 1, 4),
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

  // 스테이지 5-7: 세트 19 공식 바람 드래곤 단독 레이드 보스
  if (stage === 5) {
    return {
      titleKo: "🌪️ 바람 드래곤 (5-7)",
      units: [
        mk(1, "PVE_CloudDrake", 1, 3, ["DA_Quicksilver"]),
      ],
    };
  }

  // 스테이지 6-7: 세트 19 공식 장로 드래곤 단독 레이드 보스
  if (stage === 6) {
    return {
      titleKo: "🐉 고대 장로 드래곤 (6-7)",
      units: [
        mk(1, "PVE_ElderDragon", 1, 3, ["DA_Morellonomicon", "DA_DragonsClaw"]),
      ],
    };
  }

  // 스테이지 7-7+: 세트 19 공식 협곡의 전령 레이드 보스
  return {
    titleKo: `👾 공허의 협곡의 전령 (${stage}-7)`,
    units: [
      mk(1, "PVE_RiftHerald", 0, 3, ["DA_WarmogsArmor", "DA_BrambleVest", "DA_TitansResolve"]),
    ],
  };
}
