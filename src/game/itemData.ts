import type { ItemStatsBonus } from "./types";

/**
 * 19.2b 아이템 능력치와 효과 설명.
 * 설명에 적은 효과는 모두 src/game/combat/itemEffects.ts 가 전투에서 적용한다.
 * (출처: littlebuddybot.com/ko/19.2b 세트 정보 > 아이템)
 */
export interface ItemDataRow {
  stats: ItemStatsBonus;
  descKo: string;
  color: string;
}

export const COMPONENT_DATA: Record<string, ItemDataRow & { shortTag: string }> = {
  BFSword: { stats: { adPct: 10 }, descKo: "공격력 +10%", color: "#f97316", shortTag: "대검" },
  RecurveBow: { stats: { attackSpeedPct: 10 }, descKo: "공격 속도 +10%", color: "#eab308", shortTag: "곡궁" },
  NeedlesslyLargeRod: { stats: { ap: 10 }, descKo: "주문력 +10", color: "#a855f7", shortTag: "지팡이" },
  TearOfTheGoddess: { stats: { manaRegen: 1 }, descKo: "초당 마나 재생 +1", color: "#38bdf8", shortTag: "눈물" },
  ChainVest: { stats: { armor: 20 }, descKo: "방어력 +20", color: "#fb923c", shortTag: "조끼" },
  NegatronCloak: { stats: { mr: 20 }, descKo: "마법 저항력 +20", color: "#2dd4bf", shortTag: "망토" },
  GiantsBelt: { stats: { hp: 150 }, descKo: "체력 +150", color: "#22c55e", shortTag: "허리띠" },
  SparringGloves: { stats: { critChance: 20 }, descKo: "치명타 확률 +20%", color: "#ef4444", shortTag: "장갑" },
  Spatula: { stats: {}, descKo: "다른 조합 아이템과 합쳐 특성 상징이나 전략가 아이템을 만듭니다.", color: "#facc15", shortTag: "뒤집개" },
  FryingPan: { stats: {}, descKo: "다른 조합 아이템과 합쳐 특성 상징이나 전략가 아이템을 만듭니다.", color: "#fbbf24", shortTag: "프라이팬" },
};

interface CraftedRow {
  color: string;
  base: ItemStatsBonus;
  radiant: ItemStatsBonus;
  /** 일반/찬란한 아이템에서 달라지는 수치만 넣어 설명을 만든다 */
  desc: (r: boolean) => string;
}

export const CRAFTED_DATA: Record<string, CraftedRow> = {
  DA_AdaptiveHelm: {
    color: "#2dd4bf",
    base: { mr: 20, manaRegen: 3 },
    radiant: { mr: 40, manaRegen: 6 },
    desc: (r) =>
      `모든 출처의 마나 획득량 +${r ? 30 : 15}%. 탱커와 전사는 방어력·마법 저항력 +${r ? 85 : 35}, 그 밖의 역할군은 공격력 +${r ? 35 : 10}%와 주문력 +${r ? 35 : 10}.`,
  },
  DA_ArchangelsStaff: {
    color: "#38bdf8",
    base: { ap: 30, manaRegen: 1 },
    radiant: { ap: 60, manaRegen: 2 },
    desc: (r) => `전투 중 5초마다 주문력 +${r ? 40 : 20}.`,
  },
  DA_Bloodthirster: {
    color: "#ef4444",
    base: { adPct: 15, ap: 15, mr: 20, omnivamp: 20 },
    radiant: { adPct: 30, ap: 30, mr: 40, omnivamp: 40 },
    desc: (r) =>
      `체력이 50% 아래로 내려가면 한 번 최대 체력의 ${r ? 50 : 25}% 보호막과 모든 피해 흡혈 +${r ? 30 : 15}%를 얻습니다.`,
  },
  DA_BlueBuff: {
    color: "#0ea5e9",
    base: { adPct: 15, ap: 15, manaRegen: 6 },
    radiant: { adPct: 40, ap: 40, manaRegen: 12 },
    desc: (r) => `전투 시작 시 마나 ${r ? 20 : 10} 획득.`,
  },
  DA_BrambleVest: {
    color: "#ea580c",
    base: { armor: 50, hpPct: 6 },
    radiant: { armor: 100, hpPct: 12 },
    desc: (r) =>
      `기본 공격 피해를 ${r ? 10 : 5}% 덜 받습니다. 기본 공격에 맞으면 인접한 모든 적에게 마법 피해 ${r ? 200 : 100}(2초마다 한 번).`,
  },
  DA_Crownguard: {
    color: "#c084fc",
    base: { hp: 150, ap: 10, armor: 20 },
    radiant: { hp: 200, ap: 10, armor: 20 },
    desc: (r) =>
      `전투 시작 시 8초 동안 최대 체력의 ${r ? 30 : 20}% 보호막. 받는 체력 회복과 보호막 +${r ? 50 : 20}%.`,
  },
  DA_Deathblade: {
    color: "#f97316",
    base: { adPct: 60 },
    radiant: { adPct: 100 },
    desc: (r) => `모든 출처에서 얻는 공격력 +${r ? 30 : 15}%.`,
  },
  DA_DragonsClaw: {
    color: "#10b981",
    base: { mr: 60, hpPct: 9 },
    radiant: { mr: 120, hpPct: 28 },
    desc: (r) => `2초마다 최대 체력의 ${r ? 5 : 2.5}% 회복.`,
  },
  DA_EdgeOfNight: {
    color: "#6366f1",
    base: { adPct: 10, ap: 10, armor: 20, attackSpeedPct: 15 },
    radiant: { adPct: 30, ap: 30, armor: 40, attackSpeedPct: 30 },
    desc: (r) =>
      `체력이 40% 아래로 내려가면 한 번 1초 동안 대상으로 지정되지 않고 해로운 효과를 제거하며, 잃은 체력${r ? "을 모두" : "의 15%를"} 회복합니다.`,
  },
  DA_Evenshroud: {
    color: "#8b5cf6",
    base: { mr: 20, hp: 250 },
    radiant: { mr: 40, hp: 500 },
    desc: (r) =>
      `${r ? 3 : 2}칸 내 적의 방어력 30% 감소. 전투 첫 ${r ? 20 : 15}초 동안 방어력·마법 저항력 +${r ? 50 : 15}.`,
  },
  DA_GargoyleStoneplate: {
    color: "#94a3b8",
    base: { hp: 100, armor: 25, mr: 25 },
    radiant: { hp: 400, armor: 50, mr: 50 },
    desc: (r) => `자신을 대상으로 지정한 적 하나당 방어력·마법 저항력 +${r ? 20 : 10}.`,
  },
  DA_GiantSlayer: {
    color: "#f59e0b",
    base: { adPct: 15, ap: 15, attackSpeedPct: 15, damageAmp: 15 },
    radiant: { adPct: 30, ap: 30, attackSpeedPct: 30, damageAmp: 30 },
    desc: (r) => `탱커에게 피해 증폭 +${r ? 30 : 15}%.`,
  },
  DA_GuinsoosRageblade: {
    color: "#fb923c",
    base: { ap: 10, attackSpeedPct: 10 },
    radiant: { ap: 20, attackSpeedPct: 25 },
    desc: (r) => `전투 중 매초 공격 속도 +${r ? 16 : 7}%(계속 쌓임).`,
  },
  DA_HandOfJustice: {
    color: "#fbbf24",
    base: { critChance: 20, manaRegen: 1 },
    radiant: { critChance: 40, manaRegen: 2 },
    desc: (r) =>
      `공격력 +${r ? 35 : 18}%와 주문력 +${r ? 35 : 18}(체력이 50%보다 많으면 두 배), 모든 피해 흡혈 ${r ? 25 : 12}%(체력이 50% 이하면 두 배).`,
  },
  DA_HextechGunblade: {
    color: "#22d3ee",
    base: { adPct: 20, ap: 20, omnivamp: 15, manaRegen: 1 },
    radiant: { adPct: 40, ap: 40, omnivamp: 30, manaRegen: 2 },
    desc: (r) => `입힌 피해의 ${r ? 40 : 20}%만큼 체력 비율이 가장 낮은 아군을 회복시킵니다.`,
  },
  DA_InfinityEdge: {
    color: "#facc15",
    base: { adPct: 35, critChance: 35 },
    radiant: { adPct: 75, critChance: 75 },
    desc: () => "스킬에도 치명타가 적용됩니다. 이미 적용되고 있으면 대신 치명타 피해량 +10%.",
  },
  DA_IonicSpark: {
    color: "#e879f9",
    base: { hp: 350, ap: 15, mr: 35 },
    radiant: { hp: 700, ap: 30, mr: 70 },
    desc: (r) =>
      `2칸 내 적의 마법 저항력 30% 감소. 2칸 내 적이 스킬을 쓰면 소모한 마나의 ${r ? 300 : 150}%만큼 마법 피해를 입힙니다.`,
  },
  DA_JeweledGauntlet: {
    color: "#f472b6",
    base: { ap: 35, critChance: 35 },
    radiant: { ap: 75, critChance: 75 },
    desc: () => "스킬에도 치명타가 적용됩니다. 이미 적용되고 있으면 대신 치명타 피해량 +10%.",
  },
  DA_KrakensFury: {
    color: "#06b6d4",
    base: { adPct: 10, mr: 20, attackSpeedPct: 10 },
    radiant: { adPct: 20, mr: 40, attackSpeedPct: 20 },
    desc: (r) =>
      `기본 공격마다 공격력 +${r ? 7 : 3.5}%(최대 15회). 15회를 채우면 공격 속도 +${r ? 30 : 15}%.`,
  },
  DA_LastWhisper: {
    color: "#cbd5e1",
    base: { adPct: 15, attackSpeedPct: 20, critChance: 20 },
    radiant: { adPct: 45, attackSpeedPct: 40, critChance: 40 },
    desc: (r) => `물리 피해를 입히면 ${r ? "전투가 끝날 때까지" : "3초 동안"} 대상의 방어력 30% 감소.`,
  },
  DA_Morellonomicon: {
    color: "#22c55e",
    base: { hp: 150, ap: 20, manaRegen: 1 },
    radiant: { hp: 300, ap: 35, manaRegen: 2 },
    desc: (r) =>
      `공격과 스킬이 10초 동안 불태우기(매초 최대 체력의 ${r ? 2 : 1}% 고정 피해)와 상처(체력 회복 33% 감소)를 적용합니다.`,
  },
  DA_NashorsTooth: {
    color: "#a3e635",
    base: { hp: 150, ap: 15, attackSpeedPct: 15, critChance: 20 },
    radiant: { hp: 300, ap: 30, attackSpeedPct: 20, critChance: 40 },
    desc: (r) => `기본 공격마다 마나 +${r ? 4 : 2}(치명타면 ${r ? 6 : 4}).`,
  },
  DA_ProtectorsVow: {
    color: "#38bdf8",
    base: { armor: 25, mr: 25, manaRegen: 1 },
    radiant: { armor: 50, mr: 50, manaRegen: 2 },
    desc: (r) =>
      `전투 시작 시 마나 ${r ? 40 : 20} 획득. 체력이 40% 아래로 내려가면 한 번 마나 ${r ? 30 : 15}와 최대 체력의 ${r ? 50 : 20}% 보호막.`,
  },
  DA_Quicksilver: {
    color: "#e2e8f0",
    base: { mr: 20, attackSpeedPct: 15, critChance: 20 },
    radiant: { mr: 40, attackSpeedPct: 40, critChance: 40 },
    desc: (r) =>
      `전투 첫 ${r ? 45 : 18}초 동안 군중 제어에 면역이 되고 매초 공격 속도 +${r ? 6 : 3}%.`,
  },
  DA_RabadonsDeathcap: {
    color: "#d946ef",
    base: { ap: 60 },
    radiant: { ap: 115 },
    desc: (r) => `모든 출처에서 얻는 주문력 +${r ? 30 : 15}%.`,
  },
  DA_RedBuff: {
    color: "#dc2626",
    base: { attackSpeedPct: 45, damageAmp: 3 },
    radiant: { attackSpeedPct: 80, damageAmp: 6 },
    desc: (r) =>
      `공격과 스킬이 5초 동안 불태우기(매초 최대 체력의 ${r ? 2 : 1}% 고정 피해)와 상처(체력 회복 33% 감소)를 적용합니다.`,
  },
  DA_SpearOfShojin: {
    color: "#60a5fa",
    base: { adPct: 18, ap: 18, manaRegen: 1 },
    radiant: { adPct: 35, ap: 35, manaRegen: 2 },
    desc: (r) => `기본 공격마다 마나 +${r ? 10 : 5}.`,
  },
  DA_SpiritVisage: {
    color: "#34d399",
    base: { hp: 300, damageReduction: 10, manaRegen: 2 },
    radiant: { hp: 700, damageReduction: 18, manaRegen: 4 },
    desc: (r) => `매초 잃은 체력의 ${r ? 4 : 2}% 회복.`,
  },
  DA_SteadfastHeart: {
    color: "#64748b",
    base: { hp: 300, armor: 20, critChance: 20 },
    radiant: { hp: 500, armor: 40, critChance: 40 },
    desc: (r) => `받는 피해 ${r ? 10 : 5}% 감소. 체력이 50%보다 많으면 대신 ${r ? 30 : 15}% 감소.`,
  },
  DA_SteraksGage: {
    color: "#b91c1c",
    base: { hp: 300, adPct: 45 },
    radiant: { hp: 600, adPct: 90 },
    desc: (r) =>
      `체력이 60% 아래로 내려가면 한 번 최대 체력의 ${r ? 80 : 40}% 보호막(${r ? 6 : 4}초에 걸쳐 사라짐).`,
  },
  DA_StrikersFlail: {
    color: "#f43f5e",
    base: { hp: 150, attackSpeedPct: 10, critChance: 20, damageAmp: 10 },
    radiant: { hp: 300, attackSpeedPct: 20, critChance: 40, damageAmp: 20 },
    desc: (r) => `치명타를 입히면 5초 동안 피해 증폭 +${r ? 10 : 5}%(최대 4회).`,
  },
  DA_SunfireCape: {
    color: "#f97316",
    base: { hp: 150, armor: 20, hpPct: 8 },
    radiant: { hp: 300, armor: 40, hpPct: 16 },
    desc: (r) =>
      `2초마다 2칸 내 적 하나에게 10초 동안 불태우기(매초 최대 체력의 ${r ? 2 : 1}% 고정 피해)와 상처(체력 회복 33% 감소)를 적용합니다.`,
  },
  DA_ThiefsGloves: {
    color: "#ec4899",
    base: { critChance: 20, hp: 150 },
    radiant: { critChance: 20, hp: 150 },
    desc: (r) =>
      `전투마다 무작위 ${r ? "찬란한 아이템" : "완성 아이템"} 2개를 장착한 상태로 싸웁니다. 아이템 칸 3개를 모두 차지합니다.`,
  },
  DA_TitansResolve: {
    color: "#d97706",
    base: { armor: 20, attackSpeedPct: 10 },
    radiant: { armor: 40, attackSpeedPct: 20 },
    desc: (r) =>
      `기본 공격을 하거나 피해를 입을 때마다 공격력 +${r ? 4 : 2}%와 주문력 +${r ? 4 : 2}(최대 25회). 25회를 채우면 최대 체력 +${r ? 30 : 15}%와 저지 불가.`,
  },
  DA_VoidStaff: {
    color: "#818cf8",
    base: { ap: 35, attackSpeedPct: 15, manaRegen: 1 },
    radiant: { ap: 75, attackSpeedPct: 30, manaRegen: 2 },
    desc: (r) => `공격과 스킬이 ${r ? "전투가 끝날 때까지" : "5초 동안"} 대상의 마법 저항력 30% 감소.`,
  },
  DA_WarmogsArmor: {
    color: "#16a34a",
    base: { hp: 550, hpPct: 18 },
    radiant: { hp: 1300, hpPct: 36 },
    desc: () => "체력을 크게 늘립니다.",
  },
};

/** 상징: 특성 부여 + 고유 능력치와 효과 */
export const EMBLEM_DATA: Record<string, { traitEn: string; stats: ItemStatsBonus; extraKo?: string }> = {
  DA_Heartsteel19_Emblem: { traitEn: "Heartsteel", stats: { armor: 20, mr: 20, adPct: 15, ap: 15 }, extraKo: "HEARTSTEEL 멤버 효과를 125% 더 얻습니다." },
  DA_IonicSpark19_Emblem: { traitEn: "Ionic Spark", stats: { armor: 20, mr: 20, attackSpeedPct: 20 } },
  DA_KDA19_Emblem: { traitEn: "K/DA", stats: { hp: 100, adPct: 10, ap: 10 } },
  DA_DemonVision19_Emblem: { traitEn: "Rock", stats: { hp: 250, attackSpeedPct: 15, critChance: 20 } },
  DA_Oceansong19_Emblem: { traitEn: "Beach Pop", stats: { hp: 250, manaRegen: 2 } },
  DA_IllBeats19_Emblem: { traitEn: "Illbeats", stats: { hp: 300, attackSpeedPct: 20 } },
  DA_Virtuosos19_Emblem: { traitEn: "Classical", stats: { armor: 20, mr: 20, attackSpeedPct: 20 }, extraKo: "스킬에 맞은 적을 3초 동안 매료시킵니다." },
  DA_Pentakill19_Emblem: { traitEn: "Pentakill", stats: { hp: 250, adPct: 15, ap: 15 } },
  DA_Bodyguard19_Emblem: { traitEn: "Bodyguard", stats: { armor: 30, mr: 30 }, extraKo: "방어력의 20%만큼 공격력, 마법 저항력의 20%만큼 주문력을 얻습니다." },
  DA_Renegade19_Emblem: { traitEn: "Renegade", stats: { critChance: 20 }, extraKo: "치명타가 50% 확률로 치명타 피해의 40%를 추가로 입힙니다." },
  DA_Arcanist19_Emblem: { traitEn: "Arcanist", stats: { ap: 25 }, extraKo: "적을 처치하면 마나 10을 얻습니다." },
  DA_Hitmaker19_Emblem: { traitEn: "Hitmaker", stats: { adPct: 25 }, extraKo: "스타 제조기 거물을 1명 더 뽑습니다." },
  TFT_Emblem_CHANGEME: { traitEn: "Prodigy", stats: { hp: 150, manaRegen: 1 }, extraKo: "마나를 15 쓸 때마다 최대 체력 +1%." },
  DA_Swiftstriker19_Emblem: { traitEn: "Swiftstriker", stats: { attackSpeedPct: 20 }, extraKo: "기본 공격이 스테이지에 따라 고정 피해 12~50을 추가로 입힙니다." },
  DA_Frontman19_Emblem: { traitEn: "Frontman", stats: { hp: 200 }, extraKo: "5초마다 다음 기본 공격이 최대 체력의 12%만큼 마법 피해를 추가로 입힙니다." },
  DA_Mosher19_Emblem: { traitEn: "Slayer", stats: { armor: 20, mr: 20, attackSpeedPct: 15 }, extraKo: "대상이 잃은 체력에 비례해 피해 증폭 최대 +40%." },
  DA_TrueDamage19_Emblem: { traitEn: "True Damage", stats: { hp: 150, adPct: 10, ap: 10 } },
  DA_Manager19_Emblem: { traitEn: "Manager", stats: { hp: 250, manaRegen: 2 }, extraKo: "스킬에 쓴 마나의 20%를 스포트라이트 칸의 아군에게 줍니다." },
  DA_Choreographer19_Emblem: { traitEn: "Choreographer", stats: { hp: 200, manaRegen: 1 }, extraKo: "앞 2줄이면 주고받는 회복·보호막 +25%, 뒤 2줄이면 공격 속도 +20%." },
  DA_Jazz19_Emblem: { traitEn: "Jazz", stats: { hp: 100, attackSpeedPct: 10 } },
  DA_Juggernaut19_Emblem: { traitEn: "Juggernaut", stats: { hp: 250 }, extraKo: "저지 불가 상태가 되고 최대 체력 1000마다 피해 증폭 +5%." },
  DA_GlitterBomb19_Emblem: { traitEn: "Hyperpop", stats: { hp: 250, attackSpeedPct: 20 } },
};

export const TACTICIAN_DATA: Record<string, string> = {
  DA_TacticiansCrown: "전투에서 이기면 10% 확률로 1골드를 얻습니다.",
  DA_TacticiansCape: "전투 시작 10초 후 10% 확률로 1골드를 얻습니다.",
  DA_TacticiansShield: "장착한 챔피언이 쓰러지면 10% 확률로 1골드를 얻습니다.",
};

export const ARTIFACT_DATA: Record<string, { stats: ItemStatsBonus; descKo: string }> = {
  DA_Artifact_TitanicHydra: { stats: { hp: 300, adPct: 20, attackSpeedPct: 20 }, descKo: "기본 공격이 대상과 인접한 적에게 최대 체력의 2% + 공격력의 4%만큼 물리 피해를 추가로 입힙니다." },
  DA_Artifact_MogulsMail: { stats: { hp: 300 }, descKo: "피해를 입을 때마다 방어력·마법 저항력 +1, 체력 +3(최대 35회). 35회를 채우면 1골드, 이후 11초마다 1골드." },
  DA_Artifact_RapidFireCannon: { stats: { attackSpeedPct: 55, damageAmp: 8 }, descKo: "사거리 +1. 적을 처치할 때마다 사거리가 1 더 늘어납니다." },
  DA_Artifact_VoidGauntlet: { stats: { hp: 300, damageReduction: 10 }, descKo: "쓰러지면 최대 체력의 30%(전투 1초마다 +2.5%)만큼 마법 피해를 4칸 내 적에게 나눠 입힙니다." },
  DA_Artifact_ForbiddenIdol: { stats: { hp: 500, manaRegen: 2 }, descKo: "얻은 보호막의 50%만큼 최대 체력이 늘어납니다." },
  DA_Artifact_GamblersBlade: { stats: { attackSpeedPct: 55 }, descKo: "보유 골드 1마다 공격 속도 +1%(최대 30%). 기본 공격이 6% 확률로 1골드를 떨어뜨립니다." },
  DA_Artifact_LightshieldCrest: { stats: { armor: 55, mr: 55 }, descKo: "3초마다 체력 비율이 가장 낮은 아군에게 방어력+마법 저항력의 70%만큼 5초 보호막. 쓰러지면 모든 아군에게 줍니다." },
  DA_Artifact_LudensTempest: { stats: { adPct: 55, ap: 55 }, descKo: "적을 처치하면 초과 피해 + 130의 마법 피해를 가장 가까운 적 2명에게 입힙니다." },
  DA_Artifact_LichBane: { stats: { ap: 55, attackSpeedPct: 10 }, descKo: "스킬을 쓴 뒤 첫 기본 공격이 스테이지에 따라 마법 피해 175~575를 추가로 입힙니다." },
  DA_Artifact_Manazane: { stats: { adPct: 15, ap: 15, manaRegen: 1 }, descKo: "전투마다 첫 스킬을 쓰면 5초에 걸쳐 마나 110을 회복합니다." },
  DA_Artifact_WitsEnd: { stats: { hp: 300, armor: 20, mr: 20, attackSpeedPct: 25 }, descKo: "기본 공격이 스테이지에 따라 마법 피해 25~100을 추가로 입힙니다. 입힌 마법 피해의 25%만큼 회복합니다." },
  DA_Artifact_NavoriFlickerblade: { stats: { ap: 10, attackSpeedPct: 20 }, descKo: "기본 공격마다 공격 속도 +4%. 세 번째 기본 공격마다 공격력 +2%와 주문력 +2." },
  DA_Artifact_InfinityForce: { stats: { hp: 300, adPct: 30, ap: 30, armor: 30, mr: 30, attackSpeedPct: 30 }, descKo: "거의 모든 능력치를 올립니다." },
  DA_Artifact_Mittens: { stats: { attackSpeedPct: 65, damageAmp: 15 }, descKo: "둔화, 불태우기, 상처에 면역이 됩니다." },
  DA_Artifact_TheIndomitable: { stats: { hp: 500, armor: 20, mr: 20, hpPct: 15 }, descKo: "저지 불가. 전투 시작 시 대상을 끌어당깁니다." },
  DA_Artifact_Dawncore: { stats: { adPct: 20, ap: 20, manaRegen: 1 }, descKo: "스킬 비용 -10. 스킬을 쓸 때마다 전투가 끝날 때까지 비용이 5%씩 줄어듭니다(최소 15)." },
  DA_Artifact_AegisOfDawn: { stats: { hp: 400, armor: 50 }, descKo: "2.5초마다 인접한 적의 방어력을 3씩 빼앗고 방어력의 20%(스테이지에 따라 증가)만큼 회복합니다. 황혼의 방패와 함께 들면 1.25초마다." },
  DA_Artifact_AegisOfDusk: { stats: { hp: 400, mr: 70 }, descKo: "2.5초마다 인접한 적의 마법 저항력을 3씩 빼앗고 마법 저항력의 18%(스테이지에 따라 증가)만큼 마법 피해를 입힙니다. 새벽의 방패와 함께 들면 1.25초마다." },
  DA_Artifact_Fishbones: { stats: { adPct: 35, attackSpeedPct: 25 }, descKo: "사거리 +2. 기본 공격마다 사거리 안의 무작위 적을 노립니다." },
  DA_Artifact_Hullcrusher: { stats: { armor: 60, mr: 60 }, descKo: "인접한 아군이 없으면 체력 500, 공격력 +15%, 주문력 +15를 얻습니다." },
  DA_Artifact_StatikkShiv: { stats: { ap: 25, attackSpeedPct: 40 }, descKo: "세 번째 기본 공격마다 적 6명에게 15 + 주문력의 35%만큼 마법 피해를 입힙니다." },
  DA_Item_Artifact_TalismanOfAscension: { stats: { hp: 450, adPct: 20, ap: 20 }, descKo: "전투 22초 후 최대 체력 +100%, 초당 마나 재생 +12, 피해 증폭 +120%." },
  DA_Artifact_BlightingJewel: { stats: { ap: 20, manaRegen: 2 }, descKo: "마법 피해를 입힐 때마다 대상의 마법 저항력 -2. 이미 0이면 대신 마나 2를 얻습니다(지속 피해는 0.5초마다 한 번)." },
  DA_Artifact_EternalPact: { stats: { ap: 35, manaRegen: 1 }, descKo: "전투 시작 시 최대 체력이 가장 높은 아군과 결속합니다. 그 아군은 6초마다 주문력의 200%만큼 보호막을 얻고, 스킬을 쓰면 장착자가 마나 10을, 쓰러지면 주문력 +40과 초당 마나 재생 +10을 얻습니다." },
  DA_Artifact_SilvermereDawn: { stats: { adPct: 150, armor: 30, mr: 30, omnivamp: 30 }, descKo: "공격 속도가 0.5로 고정됩니다. 기절에 면역이 되고 기본 공격이 0.8초 동안 기절시킵니다." },
  DA_Artifact_ZhonyasParadox: { stats: { ap: 25, armor: 25, mr: 25 }, descKo: "체력이 40% 아래로 내려가면 한 번 3초 동안 피해를 받지 않고 대상으로 지정되지 않습니다." },
  DA_Artifact_DeathsDefiance: { stats: { adPct: 25, armor: 40, attackSpeedPct: 15, omnivamp: 25 }, descKo: "받는 피해의 50%를 4초에 걸쳐 나눠 받습니다. 나눠 받는 피해로는 쓰러지지 않습니다." },
  DA_Artifact_HellfireHatchet: { stats: { hp: 400, omnivamp: 20 }, descKo: "기본 공격이 대상 최대 체력의 3%만큼 물리 피해를 추가로 입힙니다. 잃은 체력 1%마다 공격 속도 +1.5%." },
  DA_Artifact_HorizonFocus: { stats: { hp: 250, armor: 20, mr: 20, manaRegen: 2 }, descKo: "적을 기절시키면 대상 최대 체력의 30%만큼 마법 피해를 입힙니다." },
  DA_Artifact_SeekersArmguard: { stats: { ap: 25, armor: 15, mr: 15, omnivamp: 25 }, descKo: "처치에 관여할 때마다 방어력·마법 저항력·주문력 +20." },
  DA_Artifact_CappaJuice: { stats: { adPct: 25, ap: 25, attackSpeedPct: 25 }, descKo: "처치에 관여할 때마다 모자를 하나 얻어 영구히 공격력 +1%와 주문력 +1. 쓰러지면 모자의 20%를 잃습니다." },
  DA_Artifact_GoldCollector: { stats: { adPct: 35, critChance: 20 }, descKo: "체력이 12%보다 낮은 적을 처형합니다. 처치하면 25% 확률로 1골드." },
};

/** 증강으로만 얻는 지원 아이템 */
export const SUPPORT_DATA: Record<string, { nameKo: string; nameEn: string; stats: ItemStatsBonus; descKo: string; color: string }> = {
  DA_Item_RanduinsOmen: { nameKo: "란두인의 예언", nameEn: "Randuin's Omen", stats: { hp: 150 }, descKo: "전투 시작 시 자신과 1칸 내 아군의 방어력·마법 저항력 +40.", color: "#94a3b8" },
  DA_Item_ZekesHerald: { nameKo: "지크의 전령", nameEn: "Zeke's Herald", stats: { hp: 150 }, descKo: "전투 시작 시 자신과 같은 줄 2칸 내 아군의 공격 속도 +33%.", color: "#f97316" },
  DA_Item_ChaliceOfPower: { nameKo: "힘의 성배", nameEn: "Chalice of Power", stats: { hp: 150 }, descKo: "전투 시작 시 자신과 같은 줄 2칸 내 아군의 주문력 +25와 초당 마나 재생 +1.", color: "#38bdf8" },
  DA_Item_ZzRotPortal: { nameKo: "즈롯 차원문", nameEn: "Zz'Rot Portal", stats: { hp: 150 }, descKo: "전투 시작 시 대형 공허 생물을 소환합니다(스테이지가 높을수록 강함).", color: "#a855f7" },
};

export interface ConsumableRow {
  nameKo: string;
  nameEn: string;
  descKo: string;
  color: string;
  shortTag: string;
}

export const MAGNETIC_REMOVER_ID = "Consumable_MagneticRemover";
export const GOLDEN_REMOVER_ID = "Consumable_GoldenRemover";
export const REFORGER_ID = "Consumable_Reforger";
export const MASTERWORK_ID = "Consumable_MasterworkUpgrade";
export const DUPLICATOR_SMALL_ID = "Consumable_TinyDuplicator";
export const DUPLICATOR_LESSER_ID = "Consumable_LesserDuplicator";
export const DUPLICATOR_ID = "Consumable_Duplicator";

export const CONSUMABLE_DATA: Record<string, ConsumableRow> = {
  [MAGNETIC_REMOVER_ID]: { nameKo: "자석 제거기", nameEn: "Magnetic Remover", descKo: "챔피언에게 쓰면 장착한 아이템을 모두 아이템 대기석으로 떼어 냅니다.", color: "#38bdf8", shortTag: "제거기" },
  [GOLDEN_REMOVER_ID]: { nameKo: "황금 자석 제거기", nameEn: "Golden Remover", descKo: "자석 제거기와 같지만 써도 사라지지 않습니다.", color: "#facc15", shortTag: "금제거" },
  [REFORGER_ID]: { nameKo: "재조합기", nameEn: "Reforger", descKo: "챔피언에게 쓰면 장착한 아이템을 같은 종류의 다른 무작위 아이템으로 바꿉니다.", color: "#a855f7", shortTag: "재조합" },
  [MASTERWORK_ID]: { nameKo: "걸작 업그레이드", nameEn: "Masterwork Upgrade", descKo: "챔피언에게 쓰면 장착한 완성 아이템 하나가 찬란한 아이템이 됩니다.", color: "#fde047", shortTag: "걸작" },
  [DUPLICATOR_SMALL_ID]: { nameKo: "소형 챔피언 복제기", nameEn: "Tiny Champion Duplicator", descKo: "1단계 챔피언에게 쓰면 1성 사본을 하나 얻습니다.", color: "#cbd5e1", shortTag: "소복제" },
  [DUPLICATOR_LESSER_ID]: { nameKo: "하급 챔피언 복제기", nameEn: "Lesser Champion Duplicator", descKo: "3단계 이하 챔피언에게 쓰면 1성 사본을 하나 얻습니다.", color: "#60a5fa", shortTag: "하복제" },
  [DUPLICATOR_ID]: { nameKo: "챔피언 복제기", nameEn: "Champion Duplicator", descKo: "아무 챔피언에게나 쓰면 1성 사본을 하나 얻습니다.", color: "#c084fc", shortTag: "복제기" },
};

/** 챔피언 한 명을 영구히 강화하는 소모품 (증강·Ionic Spark 선물 등) */
export interface BoostRow extends ConsumableRow {
  growth: Record<string, number>;
}
export const BOOST_DATA: Record<string, BoostRow> = {
  Consumable_Boost_AS: { nameKo: "공격 속도 강화", nameEn: "Attack Speed Boost", descKo: "챔피언 하나의 공격 속도를 영구히 +8%.", color: "#eab308", shortTag: "공속", growth: { asPct: 8 } },
  Consumable_Boost_AD: { nameKo: "공격력 강화", nameEn: "Attack Damage Boost", descKo: "챔피언 하나의 공격력을 영구히 +8%.", color: "#f97316", shortTag: "공격", growth: { adPct: 8 } },
  Consumable_Boost_Mana: { nameKo: "마나 재생 강화", nameEn: "Mana Regen Boost", descKo: "챔피언 하나의 초당 마나 재생을 영구히 +1.", color: "#38bdf8", shortTag: "마나", growth: { manaRegen: 1 } },
  Consumable_Boost_Resist: { nameKo: "저항력 강화", nameEn: "Resistance Boost", descKo: "챔피언 하나의 방어력·마법 저항력을 영구히 +10.", color: "#94a3b8", shortTag: "저항", growth: { armor: 10, mr: 10 } },
  Consumable_Boost_AP: { nameKo: "주문력 강화", nameEn: "Ability Power Boost", descKo: "챔피언 하나의 주문력을 영구히 +8.", color: "#a855f7", shortTag: "주문", growth: { ap: 8 } },
  Consumable_Boost_HP: { nameKo: "체력 강화", nameEn: "Health Boost", descKo: "챔피언 하나의 체력을 영구히 +100.", color: "#22c55e", shortTag: "체력", growth: { hp: 100 } },
  Consumable_Charm_AD: { nameKo: "공격력 주술", nameEn: "AD Charm", descKo: "챔피언 하나의 공격력을 영구히 +15%.", color: "#f97316", shortTag: "주술", growth: { adPct: 15 } },
  Consumable_Charm_AP: { nameKo: "주문력 주술", nameEn: "AP Charm", descKo: "챔피언 하나의 주문력을 영구히 +15.", color: "#a855f7", shortTag: "주술", growth: { ap: 15 } },
  Consumable_Charm_HP: { nameKo: "체력 주술", nameEn: "HP Charm", descKo: "챔피언 하나의 최대 체력을 영구히 +15%.", color: "#22c55e", shortTag: "주술", growth: { hpPct: 15 } },
  Consumable_Charm_AS: { nameKo: "공격 속도 주술", nameEn: "AS Charm", descKo: "챔피언 하나의 공격 속도를 영구히 +12%.", color: "#eab308", shortTag: "주술", growth: { asPct: 12 } },
  Consumable_Charm_Crit: { nameKo: "치명타 주술", nameEn: "Crit Charm", descKo: "챔피언 하나의 치명타 확률을 영구히 +10%.", color: "#ef4444", shortTag: "주술", growth: { crit: 10 } },
};
