import snapshotJson from "@/data/snapshot.json";
import koDictJson from "@/data/ko-dict.json";
import type { ItemCategory, ItemDef, ItemStatsBonus } from "./types";

interface RawSnapshot {
  components: { id: string; name: string; icon: string }[];
  items: { id: string; name: string; kind: string; components: [string, string]; icon: string }[];
  uncraftables: { id: string; name: string; kind: string; icon: string }[];
  radiants: { id: string; name: string; base: string; icon: string }[];
}

const raw = snapshotJson as unknown as RawSnapshot;
const koDict = koDictJson as unknown as {
  idToKo: Record<string, string>;
  traitKoByEn: Record<string, string>;
};

export const MAGNETIC_REMOVER_ID = "Consumable_MagneticRemover";
export const REFORGER_ID = "Consumable_Reforger";

const COMPONENT_META: Record<string, { stats: ItemStatsBonus; descKo: string; color: string; shortTag: string }> = {
  BFSword: { stats: { adPct: 10 }, descKo: "공격력 +10%", color: "#f97316", shortTag: "대검" },
  RecurveBow: { stats: { attackSpeedPct: 10 }, descKo: "공격 속도 +10%", color: "#eab308", shortTag: "곡궁" },
  NeedlesslyLargeRod: { stats: { ap: 10 }, descKo: "주문력 +10", color: "#a855f7", shortTag: "지팡이" },
  TearOfTheGoddess: { stats: { startingMana: 15 }, descKo: "시작 마나 +15", color: "#38bdf8", shortTag: "눈물" },
  ChainVest: { stats: { armor: 20 }, descKo: "방어력 +20", color: "#fb923c", shortTag: "조끼" },
  NegatronCloak: { stats: { mr: 20 }, descKo: "마법 저항력 +20", color: "#2dd4bf", shortTag: "망토" },
  GiantsBelt: { stats: { hp: 150 }, descKo: "체력 +150", color: "#22c55e", shortTag: "허리띠" },
  SparringGloves: { stats: { critChance: 20 }, descKo: "치명타 확률 +20%", color: "#ef4444", shortTag: "장갑" },
  Spatula: { stats: { hp: 50, adPct: 5, ap: 5 }, descKo: "특성 상징 조합용 황금 뒤집개", color: "#facc15", shortTag: "뒤집개" },
  FryingPan: { stats: { hp: 50, armor: 10, mr: 10 }, descKo: "직업 상징 조합용 황금 프라이팬", color: "#fbbf24", shortTag: "프라이팬" },
};

const CRAFTED_ITEM_META: Record<string, { stats: ItemStatsBonus; descKo: string; color: string }> = {
  DA_AdaptiveHelm: {
    stats: { startingMana: 15, ap: 15, mr: 20, armor: 20 },
    descKo: "전열 배치 시 방어력·마저 +35, 후열 배치 시 주문력 +20 및 3초마다 마나 +10",
    color: "#2dd4bf",
  },
  DA_ArchangelsStaff: {
    stats: { ap: 30, startingMana: 15 },
    descKo: "주문력 +30, 마나 재생 +1. 전투 중 5초마다 주문력 +30 영구 증가 (19.2b)",
    color: "#38bdf8",
  },
  DA_Bloodthirster: {
    stats: { adPct: 15, ap: 15, mr: 20, omnivamp: 20 },
    descKo: "공격력 +15%, 주문력 +15, 모든 피해 흡혈 +20%. 체력 40% 이하 시 최대 체력 25% 보호막 획득",
    color: "#ef4444",
  },
  DA_BlueBuff: {
    stats: { startingMana: 20, adPct: 15, ap: 15, damageAmp: 8 },
    descKo: "공격력 +15%, 주문력 +15, 초당 마나 재생 +6, 최대 마나 10 감소 및 처치 관여 시 피해 증폭 +8%",
    color: "#0ea5e9",
  },
  DA_BrambleVest: {
    stats: { armor: 55, hpPct: 7 },
    descKo: "기본 공격 피격 피해 8% 감소 및 주변 적에게 마법 피해 반사",
    color: "#ea580c",
  },
  DA_Crownguard: {
    stats: { ap: 20, armor: 20, hp: 100 },
    descKo: "전투 시작 시 최대 체력 30% 보호막 획득, 만료 후 주문력 +35",
    color: "#c084fc",
  },
  DA_Deathblade: {
    stats: { adPct: 60, damageAmp: 8 },
    descKo: "공격력 +60% 및 피해 증폭 +8% (19.2b 공식 수치)",
    color: "#f97316",
  },
  DA_DragonsClaw: {
    stats: { mr: 65, hpPct: 9 },
    descKo: "마법 저항력 +65, 2초마다 최대 체력 5% 회복",
    color: "#10b981",
  },
  DA_EdgeOfNight: {
    stats: { adPct: 10, armor: 20, attackSpeedPct: 15 },
    descKo: "체력 60% 도달 시 잠시 은신해 해로운 효과를 제거하고 공격 속도 +15%",
    color: "#6366f1",
  },
  DA_Evenshroud: {
    stats: { hp: 150, mr: 20 },
    descKo: "2칸 내 적 파쇄(방어력 30% 감소), 전투 첫 10초 동안 방어력·마저 +25",
    color: "#8b5cf6",
  },
  DA_GargoyleStoneplate: {
    stats: { armor: 30, mr: 30, hp: 100 },
    descKo: "자신을 공격하는 적 하나당 방어력 +10 및 마법 저항력 +10",
    color: "#94a3b8",
  },
  DA_GiantSlayer: {
    stats: { adPct: 15, ap: 15, attackSpeedPct: 15, damageAmp: 15 },
    descKo: "공격력 +15%, 주문력 +15, 공속 +15%, 기본 피해 증폭 +15% (1750+ 체력 적에게 추가 증폭, 19.2b)",
    color: "#f59e0b",
  },
  DA_GuinsoosRageblade: {
    stats: { ap: 10, attackSpeedPct: 10 },
    descKo: "주문력 +10, 공속 +10%. 기본 공격 시마다 공격 속도 +5% 무한 중첩 (19.2b)",
    color: "#fb923c",
  },
  DA_HandOfJustice: {
    stats: { startingMana: 15, critChance: 20, adPct: 20, ap: 20, omnivamp: 12 },
    descKo: "공격력/주문력 +20 및 모든 피해 흡혈 +12% (체력 50% 위/아래에 따라 두 배)",
    color: "#fbbf24",
  },
  DA_HextechGunblade: {
    stats: { adPct: 20, ap: 20, omnivamp: 20 },
    descKo: "모든 피해 흡혈 +20% 및 체력 비율이 가장 낮은 아군도 피해량의 20%만큼 회복",
    color: "#22d3ee",
  },
  DA_InfinityEdge: {
    stats: { adPct: 35, critChance: 35, critDamage: 10 },
    descKo: "스킬에 치명타가 적용됩니다. 이미 가능할 경우 치명타 피해량 +10%",
    color: "#facc15",
  },
  DA_IonicSpark: {
    stats: { ap: 15, mr: 25, hp: 150 },
    descKo: "2칸 내 적 마법 저항력 30% 파열, 적이 스킬 사용 시 마법 피해",
    color: "#e879f9",
  },
  DA_JeweledGauntlet: {
    stats: { ap: 35, critChance: 35, critDamage: 10 },
    descKo: "스킬에 치명타가 적용됩니다. 이미 가능할 경우 치명타 피해량 +10%",
    color: "#f472b6",
  },
  DA_KrakensFury: {
    stats: { attackSpeedPct: 25, mr: 20, adPct: 15 },
    descKo: "3번째 기본 공격마다 심해 파동 추가 마법 피해 및 마법 저항력 강탈",
    color: "#06b6d4",
  },
  DA_LastWhisper: {
    stats: { adPct: 15, attackSpeedPct: 20, critChance: 20 },
    descKo: "물리 피해 적중 시 3초 동안 대상 방어력 30% 파쇄",
    color: "#cbd5e1",
  },
  DA_Morellonomicon: {
    stats: { ap: 25, hp: 150, attackSpeedPct: 10 },
    descKo: "기본 공격 및 스킬이 10초 동안 1% 불태우기 및 33% 상처(회복 감소) 부여",
    color: "#22c55e",
  },
  DA_NashorsTooth: {
    stats: { ap: 15, attackSpeedPct: 15, critChance: 20, hp: 150 },
    descKo: "주문력 +15, 공속 +15%, 치명타 확률 +20%. 스킬 사용 후 5초 동안 공격 속도 +60% (19.2b)",
    color: "#a3e635",
  },
  DA_ProtectorsVow: {
    stats: { armor: 20, startingMana: 30 },
    descKo: "체력 40% 도달 시 최대 체력 25% 보호막 및 방어력·마저 +20",
    color: "#38bdf8",
  },
  DA_Quicksilver: {
    stats: { mr: 20, attackSpeedPct: 30, critChance: 20 },
    descKo: "전투 첫 18초 동안 군중 제어 면역 및 2초마다 공격 속도 +4%",
    color: "#e2e8f0",
  },
  DA_RabadonsDeathcap: {
    stats: { ap: 50, damageAmp: 15 },
    descKo: "주문력 +50 및 피해 증폭 +15%",
    color: "#d946ef",
  },
  DA_RedBuff: {
    stats: { attackSpeedPct: 40, damageAmp: 6 },
    descKo: "공격 속도 +40%, 적에게 1% 불태우기 및 33% 상처 부여",
    color: "#dc2626",
  },
  DA_SpearOfShojin: {
    stats: { adPct: 15, ap: 15, startingMana: 15 },
    descKo: "기본 공격 시 추가 마나 +5 회복",
    color: "#60a5fa",
  },
  DA_SpiritVisage: {
    stats: { hp: 250, startingMana: 15, damageReduction: 10 },
    descKo: "매초 잃은 체력의 2.5% 회복 및 받는 피해 10% 감소",
    color: "#34d399",
  },
  DA_SteadfastHeart: {
    stats: { hp: 200, armor: 20, critChance: 20, damageReduction: 12 },
    descKo: "받는 피해 8% 감소 (체력 50% 이상일 때 15% 감소)",
    color: "#64748b",
  },
  DA_SteraksGage: {
    stats: { hp: 200, adPct: 15 },
    descKo: "체력 60% 도달 시 최대 체력 +25% 및 공격력 +35% 증가",
    color: "#b91c1c",
  },
  DA_StrikersFlail: {
    stats: { hp: 150, attackSpeedPct: 15, critChance: 20, damageAmp: 12 },
    descKo: "치명타 적중 시 피해 증폭 중첩 및 보호막 보유 적에게 추가 피해",
    color: "#f43f5e",
  },
  DA_SunfireCape: {
    stats: { hp: 250, armor: 20 },
    descKo: "2초마다 2칸 내 적에게 10초 동안 불태우기 및 33% 상처 부여",
    color: "#f97316",
  },
  DA_ThiefsGloves: {
    stats: { critChance: 40, hp: 150, adPct: 20, ap: 20, attackSpeedPct: 15 },
    descKo: "매 라운드 임의의 완성 아이템 2개 분량 능력치를 획득 (단독 장착 전용)",
    color: "#ec4899",
  },
  DA_TitansResolve: {
    stats: { armor: 20, attackSpeedPct: 10 },
    descKo: "공격 또는 피격 시 공격력 +2%, 주문력 +2 (최대 25회 중첩 시 방어력·마저 +20)",
    color: "#d97706",
  },
  DA_VoidStaff: {
    stats: { ap: 25, startingMana: 15, attackSpeedPct: 15 },
    descKo: "기본 공격 및 스킬이 대상 마법 저항력을 30% 파열",
    color: "#818cf8",
  },
  DA_WarmogsArmor: {
    stats: { hp: 600, hpPct: 12 },
    descKo: "추가 체력 +600 및 최대 체력 +12%",
    color: "#16a34a",
  },
};

/** 상징 아이템 ID -> 부여하는 영문 특성명 매핑 */
const EMBLEM_TRAIT_EN: Record<string, string> = {
  DA_Arcanist19_Emblem: "Arcanist",
  DA_Bodyguard19_Emblem: "Bodyguard",
  DA_DemonVision19_Emblem: "Rock",
  DA_Frontman19_Emblem: "Frontman",
  DA_Heartsteel19_Emblem: "Heartsteel",
  DA_Hitmaker19_Emblem: "Hitmaker",
  DA_IllBeats19_Emblem: "Illbeats",
  DA_IonicSpark19_Emblem: "Ionic Spark",
  DA_KDA19_Emblem: "K/DA",
  DA_Mosher19_Emblem: "Slayer",
  DA_Oceansong19_Emblem: "Beach Pop",
  DA_Pentakill19_Emblem: "Pentakill",
  DA_Renegade19_Emblem: "Renegade",
  DA_Swiftstriker19_Emblem: "Swiftstriker",
  DA_Virtuosos19_Emblem: "Classical",
  TFT_Emblem_CHANGEME: "Prodigy",
  DA_Choreographer19_Emblem: "Choreographer",
  DA_GlitterBomb19_Emblem: "Hyperpop",
  DA_Jazz19_Emblem: "Jazz",
  DA_Juggernaut19_Emblem: "Juggernaut",
  DA_Manager19_Emblem: "Manager",
  DA_TrueDamage19_Emblem: "True Damage",
};

const TACTICIAN_ITEMS = new Set([
  "DA_TacticiansCrown",
  "DA_TacticiansCape",
  "DA_TacticiansShield",
]);

function makeShortTag(koName: string): string {
  const cleaned = koName.replace(/^찬란한\s+/, "").replace(/\s*상징$/, "★");
  return cleaned.slice(0, 3);
}

const ALL_ITEMS = new Map<string, ItemDef>();
const RECIPE_MAP = new Map<string, string>();

function recipeKey(a: string, b: string): string {
  return a < b ? `${a}+${b}` : `${b}+${a}`;
}

// 1. 조합 아이템 10종 등록
for (const comp of raw.components) {
  const nameKo = koDict.idToKo[comp.id] ?? comp.name;
  const meta = COMPONENT_META[comp.id] ?? {
    stats: { hp: 100 },
    descKo: nameKo,
    color: "#94a3b8",
    shortTag: nameKo.slice(0, 2),
  };
  ALL_ITEMS.set(comp.id, {
    id: comp.id,
    nameEn: comp.name,
    nameKo,
    category: "component",
    iconUrl: comp.icon,
    stats: meta.stats,
    descKo: meta.descKo,
    color: meta.color,
    shortTag: meta.shortTag,
  });
}

// 2. 조합 가능 완성 아이템 & 상징 & 전략가의 왕관/망토/방패 55종 등록
for (const item of raw.items) {
  const nameKo = koDict.idToKo[item.id] ?? item.name;
  const isTactician = TACTICIAN_ITEMS.has(item.id);
  const traitEn = EMBLEM_TRAIT_EN[item.id];
  const traitKo = traitEn ? (koDict.traitKoByEn[traitEn] ?? traitEn) : undefined;

  let category: ItemCategory = "item";
  let stats: ItemStatsBonus = { hp: 150, adPct: 15, ap: 15 };
  let descKo = `${nameKo} 장착 효과`;
  let color = "#38bdf8";

  if (isTactician) {
    category = "tactician";
    stats = { teamSizeBonus: 1, hp: 100, adPct: 10, ap: 10, attackSpeedPct: 10 };
    descKo = "아군 최대 팀 규모 +1 증가 (대기석 보유 또는 기물 장착 시 모두 적용)";
    color = "#facc15";
  } else if (item.kind === "emblem" || traitEn) {
    category = "emblem";
    stats = { hp: 150, startingMana: 10, ap: 10, adPct: 10 };
    descKo = `장착한 챔피언이 [${traitKo ?? traitEn}] 특성을 획득합니다.`;
    color = "#f472b6";
  } else if (CRAFTED_ITEM_META[item.id]) {
    stats = CRAFTED_ITEM_META[item.id].stats;
    descKo = CRAFTED_ITEM_META[item.id].descKo;
    color = CRAFTED_ITEM_META[item.id].color;
  }

  ALL_ITEMS.set(item.id, {
    id: item.id,
    nameEn: item.name,
    nameKo,
    category,
    iconUrl: item.icon,
    components: item.components,
    grantedTraitEn: traitEn,
    grantedTraitKo: traitKo,
    stats,
    descKo,
    color,
    shortTag: makeShortTag(nameKo),
  });

  RECIPE_MAP.set(recipeKey(item.components[0], item.components[1]), item.id);
}

// 3. 조합 불가 아이템 (오른 유물 32종 + 비조합 상징 6종) 등록
for (const unc of raw.uncraftables) {
  const nameKo = koDict.idToKo[unc.id] ?? unc.name;
  const traitEn = EMBLEM_TRAIT_EN[unc.id];
  const traitKo = traitEn ? (koDict.traitKoByEn[traitEn] ?? traitEn) : undefined;

  if (unc.kind === "emblem" || traitEn) {
    ALL_ITEMS.set(unc.id, {
      id: unc.id,
      nameEn: unc.name,
      nameKo,
      category: "emblem",
      iconUrl: unc.icon,
      grantedTraitEn: traitEn,
      grantedTraitKo: traitKo,
      stats: { hp: 180, ap: 15, adPct: 15 },
      descKo: `장착한 챔피언이 [${traitKo ?? traitEn}] 특성을 획득합니다.`,
      color: "#e879f9",
      shortTag: makeShortTag(nameKo),
    });
  } else {
    // 오른 유물별 개성 있는 고밸류 스탯 부여
    const idLower = unc.id.toLowerCase();
    let stats: ItemStatsBonus = { hp: 250, adPct: 25, ap: 25, attackSpeedPct: 20, damageAmp: 12 };
    let descKo = "오른의 강력한 유물 무기로 전투 능력치를 대폭 강화합니다.";

    if (idLower.includes("manazane")) {
      stats = { startingMana: 30, ap: 25, adPct: 15 };
      descKo = "첫 스킬 사용 후 5초에 걸쳐 마나 120을 폭발적으로 회복합니다.";
    } else if (idLower.includes("zhonya")) {
      stats = { ap: 45, armor: 30, mr: 30 };
      descKo: "체력 40% 도달 시 3초 동안 피해 면역 상태가 되어 어그로를 초기화합니다.";
    } else if (idLower.includes("rapidfire") || idLower.includes("fishbones") || idLower.includes("flicker")) {
      stats = { attackSpeedPct: 55, rangeBonus: 1, adPct: 20 };
      descKo: "공격 사거리 +1칸 증가 및 공격 속도가 대폭 상승합니다.";
    } else if (idLower.includes("goldcollector") || idLower.includes("gambler") || idLower.includes("mogul")) {
      stats = { adPct: 30, critChance: 30, hp: 250, armor: 25 };
      descKo: "체력 12% 이하 적 처형 및 전투 중 확률적으로 추가 골드를 획득합니다.";
    } else if (idLower.includes("aegis") || idLower.includes("hull") || idLower.includes("indomitable") || idLower.includes("lightshield")) {
      stats = { hp: 450, armor: 45, mr: 45, damageReduction: 12 };
      descKo: "전열 탱킹 능력치와 피해 감소 및 주변 보호막을 크게 강화합니다.";
    } else if (idLower.includes("deathsdefiance")) {
      stats = { adPct: 30, armor: 30, attackSpeedPct: 15, omnivamp: 25, damageReduction: 15 };
      descKo: "모든 피해 흡혈 +25% 및 받는 피해 분산 완화 효과를 부여합니다.";
    }

    ALL_ITEMS.set(unc.id, {
      id: unc.id,
      nameEn: unc.name,
      nameKo,
      category: "artifact",
      iconUrl: unc.icon,
      stats,
      descKo,
      color: "#f97316",
      shortTag: makeShortTag(nameKo),
    });
  }
}

// 4. 찬란한 아이템 36종 등록 (원본 아이템 스탯 1.75배 강화)
for (const rad of raw.radiants) {
  const nameKo = koDict.idToKo[rad.id] ?? rad.name;
  const baseDef = ALL_ITEMS.get(rad.base);
  const scaled: ItemStatsBonus = {};
  if (baseDef) {
    for (const [k, v] of Object.entries(baseDef.stats)) {
      if (typeof v === "number") {
        (scaled as Record<string, number>)[k] = Math.round(v * 1.75);
      }
    }
  } else {
    scaled.hp = 350;
    scaled.adPct = 40;
    scaled.ap = 40;
    scaled.damageAmp = 18;
  }
  ALL_ITEMS.set(rad.id, {
    id: rad.id,
    nameEn: rad.name,
    nameKo,
    category: "radiant",
    iconUrl: rad.icon,
    radiantBaseId: rad.base,
    stats: scaled,
    descKo: `[찬란한 유산] ${baseDef?.descKo ?? nameKo} (능력치 약 1.75배 증폭)`,
    color: "#fde047",
    shortTag: makeShortTag(nameKo),
  });
}

// 5. 소모품: 자석 제거기 & 재조합기
ALL_ITEMS.set(MAGNETIC_REMOVER_ID, {
  id: MAGNETIC_REMOVER_ID,
  nameEn: "Magnetic Remover",
  nameKo: "자석 제거기",
  category: "consumable",
  iconUrl: "",
  stats: {},
  descKo: "챔피언에게 사용하면 장착된 모든 아이템을 대기석으로 안전하게 분리합니다.",
  color: "#38bdf8",
  shortTag: "제거기",
});

ALL_ITEMS.set(REFORGER_ID, {
  id: REFORGER_ID,
  nameEn: "Reforger",
  nameKo: "재조합기",
  category: "consumable",
  iconUrl: "",
  stats: {},
  descKo: "챔피언에게 사용하면 장착된 아이템들을 동일 등급의 다른 무작위 아이템으로 재조합합니다.",
  color: "#a855f7",
  shortTag: "재조합",
});

export function getItemDef(id: string): ItemDef | undefined {
  return ALL_ITEMS.get(id);
}

export function getAllItems(): ItemDef[] {
  return Array.from(ALL_ITEMS.values());
}

export function getComponentItems(includeSpatulaAndPan = false): ItemDef[] {
  return raw.components
    .filter((c) => includeSpatulaAndPan || (c.id !== "Spatula" && c.id !== "FryingPan"))
    .map((c) => ALL_ITEMS.get(c.id)!)
    .filter(Boolean);
}

export function getCraftedItemForComponents(compA: string, compB: string): ItemDef | undefined {
  const id = RECIPE_MAP.get(recipeKey(compA, compB));
  return id ? ALL_ITEMS.get(id) : undefined;
}

export function getArtifactItems(): ItemDef[] {
  return getAllItems().filter((i) => i.category === "artifact");
}

export function getRadiantItems(): ItemDef[] {
  return getAllItems().filter((i) => i.category === "radiant");
}

export function getCompletedCraftableItems(): ItemDef[] {
  return getAllItems().filter((i) => i.category === "item");
}

export function getEmblemItems(): ItemDef[] {
  return getAllItems().filter((i) => i.category === "emblem");
}
