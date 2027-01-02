import aug21Json from "@/data/augments-2-1.json";
import aug32Json from "@/data/augments-3-2.json";
import aug42Json from "@/data/augments-4-2.json";
import augFullJson from "@/data/augments-ko-full.json";
import snapshotJson from "@/data/snapshot.json";
import koDictJson from "@/data/ko-dict.json";
import set19IntelJson from "@/data/set19-intel.json";
import type { AugmentDef, AugmentTier, GalaxyDef } from "./types";
import { getEmblemItems } from "./items";

interface RawAugStageEntry {
  id: string;
  tier: AugmentTier;
}

interface RawAugFullEntry {
  id: string;
  nameEn: string;
  nameKo: string;
  descKo: string;
  effects?: Record<string, number>;
  icon?: string;
}

const rawSnapAugs = (snapshotJson as unknown as { augments: { id: string; name: string }[] }).augments;
const koDict = koDictJson as unknown as { idToKo: Record<string, string> };
const augFullMap = augFullJson as unknown as Record<string, RawAugFullEntry>;
const intel = set19IntelJson as unknown as {
  galaxies: {
    id: string;
    nameKo: string;
    nameEn: string;
    koAdvice: string;
  }[];
};

const GALAXY_RULE_DESC_KO: Record<string, string> = {
  "galaxy-augment-crescendo": "증강 등급이 실버(2-1) → 골드(3-2) → 프리즘(4-2) 순서로 점진 상승합니다.",
  "galaxy-cheaper-levels": "경험치 구매 비용이 4골드에서 3골드로 할인되어 빠른 고레벨 도달이 가능합니다.",
  "galaxy-golden-gala": "이번 게임에서 등장하는 모든 증강(2-1, 3-2, 4-2)이 골드 등급으로 고정됩니다.",
  "galaxy-scouting-party": "게임 시작 시 보너스 4골드와 자석 제거기를 지급받고 상대 AI 덱 정보가 즉시 공개됩니다.",
  "galaxy-completed-item-anvil": "게임 시작 시 무작위 완성 아이템 1개와 자석 제거기를 가지고 시작합니다.",
  "galaxy-component-anvils": "게임 시작 시 추가 조합 아이템 2개를 즉시 지급받습니다.",
  "galaxy-gold-subscription": "매 스테이지 시작 시 모든 플레이어가 보너스 7골드를 정기 지급받습니다. (19.2b 패치 반영)",
  "galaxy-golden-finale": "마지막 4-2 증강이 확정 골드 등급 및 보너스 8골드와 함께 제공됩니다.",
  "galaxy-golden-prelude": "첫 2-1 증강이 확정 골드 등급으로 등장하며 시작 골드 +3을 얻습니다.",
  "galaxy-gwens-gifts": "스테이지 2-1과 3-1에 그웬의 선물(조합 아이템 + 골드)이 추가 지급됩니다.",
  "galaxy-item-forge": "게임 시작 시 강력한 오른 유물 아이템 1개를 가지고 출발합니다.",
  "galaxy-reroll-subscription": "매 스테이지 시작마다 무료 상점 새로고침(리롤) 5회가 충전됩니다.",
  "galaxy-scuttle-party": "모든 크립(PvE) 라운드가 보물 바위 게로 대체되어 추가 골드와 아이템 구슬을 풍성하게 드롭합니다.",
  "galaxy-2-cost-start": "무작위 2코스트 챔피언 1명과 추가 2골드를 보유한 채 게임을 시작합니다.",
  "galaxy-3-cost-start": "무작위 3코스트 챔피언 1명을 보유한 채 게임을 시작합니다.",
  "galaxy-upgraded-start": "무작위 2성(★★) 1코스트 챔피언을 보유한 채 강력하게 출발합니다.",
  "galaxy-beat-drop": "매 스테이지 첫 전투 시작 시 추가 조합 아이템 또는 골드 비트가 드롭됩니다.",
  "galaxy-emblem-ensemble": "게임 시작 시 무작위 세트 19 특성 상징 2개를 즉시 획득합니다!",
  "galaxy-prismatic-finale": "마지막 4-2 증강이 확정 프리즘 등급으로 등장합니다.",
  "galaxy-prismatic-opener": "첫 2-1 증강이 확정 프리즘 등급으로 등장합니다!",
  "galaxy-prismatic-party": "이번 게임의 모든 증강(2-1, 3-2, 4-2)이 최고 등급인 프리즘으로 등장합니다!",
  "galaxy-star-attraction": "스테이지 3-1과 4-1에 고밸류 챔피언과 경험치 보너스(+6 XP)를 획득합니다.",
  "galaxy-lucky-treasure": "크립 라운드마다 추가 행운의 보물 구슬과 재조합기를 획득합니다.",
  "galaxy-prismatic-tour": "세트 19 대표 은하계! 시작 골드 +5, 상징 1개 지급, 프리즘 증강 확률이 대폭 상승합니다.",
  "galaxy-superstar": "3라운드마다 보너스 경험치(+4 XP)와 무료 리롤 1회를 지원받습니다. (19.2b 패치 반영)",
};

export const ALL_GALAXIES: GalaxyDef[] = intel.galaxies.map((g) => ({
  id: g.id,
  nameEn: g.nameEn,
  nameKo: g.nameKo,
  descKo: GALAXY_RULE_DESC_KO[g.id] ?? g.koAdvice,
  adviceKo: g.koAdvice,
}));

export function getGalaxyDef(id: string): GalaxyDef {
  return ALL_GALAXIES.find((g) => g.id === id) ?? ALL_GALAXIES[0];
}

/**
 * 데이터에 설명이 없거나 강화판("+")의 설명이 잘못 들어간 증강의 이름과 설명.
 * 숫자는 같은 데이터의 effects 값과 공개된 19.2b 설명을 따른다.
 */
const CUSTOM_KO_AUGMENTS: Record<string, { nameKo: string; descKo: string }> = {
  da_bundleoshroomssilver: {
    nameKo: "버섯 한 다발",
    descKo:
      "버섯 6개를 획득합니다. 각 버섯은 새로고침 1회, 경험치 2 또는 3의 전략가 체력을 제공합니다. 버섯은 낮은 확률로 거대해지며 두 배의 전리품을 제공합니다.",
  },
  da_gaingold: { nameKo: "21골드 획득", descKo: "21골드를 획득합니다." },
  da_gaingoldplus: { nameKo: "28골드 획득", descKo: "28골드를 획득합니다." },
  da_feelinglucky: {
    nameKo: "행운의 기운",
    descKo: "12골드를 획득하고 동전을 던집니다. 앞면이 나오면 4골드를 추가로 획득합니다.",
  },
  da_critquintessence: {
    nameKo: "치명타 룬",
    descKo: "8골드를 획득합니다. 아군이 치명타 확률을 1% 얻습니다.",
  },
};

/** 19.2b 설명을 찾지 못한 증강. 지어낸 효과를 주지 않으려고 선택지에 내지 않는다(옛 기록에는 이름만 보인다) */
export const UNOFFERED_AUGMENTS: Record<string, string> = {
  da_bulkshipping_i: "대량 배송 I", da_bulkshipping_ii: "대량 배송 II", da_bulkshipping_iii: "대량 배송 III",
  da_diversification: "다각화", da_experiencedshopper: "숙련된 쇼핑객", da_fastcannon_i: "속사포 I",
  da_fastcannon_ii: "속사포 II", da_partnersunited_i: "파트너 결속 I", da_partnersunited_ii: "파트너 결속 II",
  da_partnersunited_iii: "파트너 결속 III",
};

const SNAP_AUG_LOWER = new Map(rawSnapAugs.map((a) => [a.id.toLowerCase(), a]));

const EMBLEM_BY_TRAIT_KEY: Record<string, { traitEn: string; emblemId: string; traitKo: string }> = {};
for (const emb of getEmblemItems()) {
  if (emb.grantedTraitEn) {
    const cleanKey = emb.grantedTraitEn.toLowerCase().replace(/[^a-z0-9]/g, "");
    EMBLEM_BY_TRAIT_KEY[cleanKey] = {
      traitEn: emb.grantedTraitEn,
      emblemId: emb.id,
      traitKo: emb.grantedTraitKo ?? emb.grantedTraitEn,
    };
  }
}
EMBLEM_BY_TRAIT_KEY["demonvision"] = EMBLEM_BY_TRAIT_KEY["rock"] ?? { traitEn: "Rock", emblemId: "DA_DemonVision19_Emblem", traitKo: "락" };
EMBLEM_BY_TRAIT_KEY["oceansong"] = EMBLEM_BY_TRAIT_KEY["beachpop"] ?? { traitEn: "Beach Pop", emblemId: "DA_Oceansong19_Emblem", traitKo: "비치 팝" };
EMBLEM_BY_TRAIT_KEY["mosher"] = EMBLEM_BY_TRAIT_KEY["slayer"] ?? { traitEn: "Slayer", emblemId: "DA_Mosher19_Emblem", traitKo: "학살자" };
EMBLEM_BY_TRAIT_KEY["virtuosos"] = EMBLEM_BY_TRAIT_KEY["classical"] ?? { traitEn: "Classical", emblemId: "DA_Virtuosos19_Emblem", traitKo: "클래식" };
EMBLEM_BY_TRAIT_KEY["glitterbomb"] = EMBLEM_BY_TRAIT_KEY["hyperpop"] ?? { traitEn: "Hyperpop", emblemId: "DA_GlitterBomb19_Emblem", traitKo: "하이퍼팝" };

function classifyAugmentKind(
  idLower: string,
  nameKo: string,
  descKo: string,
): Pick<AugmentDef, "effectKind" | "grantedTraitEn" | "grantedEmblemId"> {
  for (const [key, info] of Object.entries(EMBLEM_BY_TRAIT_KEY)) {
    if (
      idLower.includes(key) &&
      (idLower.includes("crown") ||
        idLower.includes("crest") ||
        idLower.includes("circlet") ||
        nameKo.includes("왕관") ||
        nameKo.includes("문장") ||
        nameKo.includes("머리띠"))
    ) {
      return {
        effectKind: "trait_crown",
        grantedTraitEn: info.traitEn,
        grantedEmblemId: info.emblemId,
      };
    }
    if (idLower.includes(key) && (idLower.includes("prismatictour") || nameKo.includes("프리즘 투어"))) {
      return {
        effectKind: "prismatic_tour",
        grantedTraitEn: info.traitEn,
        grantedEmblemId: info.emblemId,
      };
    }
  }

  if (descKo.includes("찬란한") || idLower.includes("radiant")) return { effectKind: "radiant_grant" };
  if (descKo.includes("유물") || idLower.includes("artifact") || idLower.includes("forge")) return { effectKind: "artifact_grant" };
  if (descKo.includes("팀 규모") || idLower.includes("newrecruit")) return { effectKind: "team_size" };
  if (descKo.includes("경험치") || nameKo.includes("레벨업")) return { effectKind: "econ_xp" };
  if (descKo.includes("새로고침") || nameKo.includes("티켓")) return { effectKind: "free_rerolls" };
  if (/\d+\s*골드를 획득/.test(descKo) && !descKo.includes("피해")) return { effectKind: "econ_gold" };
  if (descKo.includes("아이템") || descKo.includes("장갑")) return { effectKind: "item_grant" };
  if (descKo.includes("플레이어 체력") || descKo.includes("전략가 체력")) return { effectKind: "tactician_heal" };
  return { effectKind: "combat_stats" };
}

const AUGMENT_MAP = new Map<string, AugmentDef>();

function ingestStageAugments(entries: RawAugStageEntry[], stage: "2-1" | "3-2" | "4-2") {
  for (const entry of entries) {
    const idLower = entry.id.toLowerCase();
    const existing = AUGMENT_MAP.get(idLower);
    if (existing) {
      if (!existing.stages.includes(stage)) existing.stages.push(stage);
      continue;
    }

    const snap = SNAP_AUG_LOWER.get(idLower);
    const full = augFullMap[idLower];
    const custom = CUSTOM_KO_AUGMENTS[idLower];

    const origId = full?.id ?? snap?.id ?? entry.id;
    const nameEn = full?.nameEn ?? snap?.name ?? entry.id;
    const nameKo =
      custom?.nameKo ??
      UNOFFERED_AUGMENTS[idLower] ??
      full?.nameKo ??
      koDict.idToKo[origId] ??
      koDict.idToKo[idLower] ??
      nameEn;
    const descKo =
      custom?.descKo ||
      full?.descKo ||
      (UNOFFERED_AUGMENTS[idLower] ? "19.2b 설명을 확인하지 못해 선택지에 내지 않는 증강입니다." : "설명이 없는 증강입니다.");

    const cls = classifyAugmentKind(idLower, nameKo, descKo);

    AUGMENT_MAP.set(idLower, {
      id: origId,
      nameEn,
      nameKo,
      tier: entry.tier,
      stages: [stage],
      descKo,
      effectKind: cls.effectKind,
      grantedTraitEn: cls.grantedTraitEn,
      grantedEmblemId: cls.grantedEmblemId,
    });
  }
}

ingestStageAugments((aug21Json as unknown as { augments: RawAugStageEntry[] }).augments, "2-1");
ingestStageAugments((aug32Json as unknown as { augments: RawAugStageEntry[] }).augments, "3-2");
ingestStageAugments((aug42Json as unknown as { augments: RawAugStageEntry[] }).augments, "4-2");

export function getAugmentDef(id: string): AugmentDef | undefined {
  return AUGMENT_MAP.get(id.toLowerCase());
}

export function getAllAugments(): AugmentDef[] {
  return Array.from(AUGMENT_MAP.values());
}
