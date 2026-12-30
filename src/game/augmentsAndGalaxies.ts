import aug21Json from "@/data/augments-2-1.json";
import aug32Json from "@/data/augments-3-2.json";
import aug42Json from "@/data/augments-4-2.json";
import snapshotJson from "@/data/snapshot.json";
import koDictJson from "@/data/ko-dict.json";
import set19IntelJson from "@/data/set19-intel.json";
import type { AugmentDef, AugmentTier, GalaxyDef } from "./types";
import { getEmblemItems } from "./items";

interface RawAugStageEntry {
  id: string;
  tier: AugmentTier;
}

const rawSnapAugs = (snapshotJson as unknown as { augments: { id: string; name: string }[] }).augments;
const koDict = koDictJson as unknown as { idToKo: Record<string, string> };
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

const SNAP_AUG_LOWER = new Map<string, { id: string; name: string }>();
for (const a of rawSnapAugs) {
  SNAP_AUG_LOWER.set(a.id.toLowerCase(), a);
}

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
// 내부 특성 코드명 별칭 매핑
EMBLEM_BY_TRAIT_KEY["demonvision"] = EMBLEM_BY_TRAIT_KEY["rock"] ?? { traitEn: "Rock", emblemId: "DA_DemonVision19_Emblem", traitKo: "락" };
EMBLEM_BY_TRAIT_KEY["oceansong"] = EMBLEM_BY_TRAIT_KEY["beachpop"] ?? { traitEn: "Beach Pop", emblemId: "DA_Oceansong19_Emblem", traitKo: "비치 팝" };
EMBLEM_BY_TRAIT_KEY["mosher"] = EMBLEM_BY_TRAIT_KEY["slayer"] ?? { traitEn: "Slayer", emblemId: "DA_Mosher19_Emblem", traitKo: "학살자" };
EMBLEM_BY_TRAIT_KEY["virtuosos"] = EMBLEM_BY_TRAIT_KEY["classical"] ?? { traitEn: "Classical", emblemId: "DA_Virtuosos19_Emblem", traitKo: "클래식" };
EMBLEM_BY_TRAIT_KEY["glitterbomb"] = EMBLEM_BY_TRAIT_KEY["hyperpop"] ?? { traitEn: "Hyperpop", emblemId: "DA_GlitterBomb19_Emblem", traitKo: "하이퍼팝" };

function classifyAugment(idLower: string, nameKo: string, tier: AugmentTier): Pick<AugmentDef, "effectKind" | "descKo" | "grantedTraitEn" | "grantedEmblemId"> {
  for (const [key, info] of Object.entries(EMBLEM_BY_TRAIT_KEY)) {
    if (idLower.includes(key) && (idLower.includes("crown") || idLower.includes("crest") || nameKo.includes("왕관") || nameKo.includes("문장"))) {
      return {
        effectKind: "trait_crown",
        grantedTraitEn: info.traitEn,
        grantedEmblemId: info.emblemId,
        descKo: `[${info.traitKo} 상징] 1개, 해당 특성 챔피언 및 보너스 골드를 즉시 획득합니다.`,
      };
    }
    if (idLower.includes(key) && (idLower.includes("prismatictour") || nameKo.includes("프리즘 투어"))) {
      return {
        effectKind: "prismatic_tour",
        grantedTraitEn: info.traitEn,
        grantedEmblemId: info.emblemId,
        descKo: `[${info.traitKo} 상징]과 함께 아군 전체 전투력 증폭 및 투어 골드 보상을 획득합니다.`,
      };
    }
  }

  if (idLower.includes("radiant") || nameKo.includes("찬란한")) {
    return {
      effectKind: "radiant_grant",
      descKo: "강력한 찬란한 완성 아이템 1개와 자석 제거기를 즉시 획득합니다.",
    };
  }
  if (idLower.includes("artifact") || idLower.includes("forge") || nameKo.includes("유물") || nameKo.includes("대장간")) {
    return {
      effectKind: "artifact_grant",
      descKo: "오른의 유물 아이템 1개와 추가 골드를 즉시 획득합니다.",
    };
  }
  if (idLower.includes("newrecruit") || idLower.includes("crown") && !nameKo.includes("상징") || nameKo.includes("신입") || nameKo.includes("저주받은 왕관")) {
    return {
      effectKind: "team_size",
      descKo: "최대 팀 규모가 +1 증가하고 추가 골드를 획득합니다.",
    };
  }
  if (idLower.includes("levelup") || idLower.includes("xp") || idLower.includes("cluttered") || idLower.includes("clearmind") || nameKo.includes("레벨") || nameKo.includes("성장") || nameKo.includes("경험치")) {
    const xpVal = tier === "prismatic" ? 24 : tier === "gold" ? 14 : 8;
    return {
      effectKind: "econ_xp",
      descKo: `즉시 경험치 +${xpVal} XP 및 보너스 골드를 획득해 빠른 레벨업을 달성합니다.`,
    };
  }
  if (idLower.includes("ticket") || idLower.includes("roll") || idLower.includes("trade") || nameKo.includes("새로고침") || nameKo.includes("교환") || nameKo.includes("티켓")) {
    const rolls = tier === "prismatic" ? 14 : tier === "gold" ? 9 : 5;
    return {
      effectKind: "free_rerolls",
      descKo: `무료 상점 새로고침(리롤) ${rolls}회와 소량의 골드를 즉시 획득합니다.`,
    };
  }
  if (idLower.includes("rich") || idLower.includes("hedge") || idLower.includes("gold") || idLower.includes("spoils") || idLower.includes("windfall") || nameKo.includes("부익부") || nameKo.includes("헤지") || nameKo.includes("골드") || nameKo.includes("횡재")) {
    const goldVal = tier === "prismatic" ? 28 : tier === "gold" ? 18 : 10;
    return {
      effectKind: "econ_gold",
      descKo: `즉시 ${goldVal} 골드를 획득하여 이자와 운영 자금을 크게 확보합니다.`,
    };
  }
  if (idLower.includes("item") || idLower.includes("grabbag") || idLower.includes("buried") || idLower.includes("pandora") || idLower.includes("component") || nameKo.includes("꾸러미") || nameKo.includes("아이템") || nameKo.includes("보물") || nameKo.includes("판도라")) {
    const count = tier === "prismatic" ? 3 : tier === "gold" ? 2 : 1;
    return {
      effectKind: "item_grant",
      descKo: `무작위 조합 아이템 ${count}개와 재조합기/골드를 즉시 획득합니다.`,
    };
  }
  if (idLower.includes("tiniest") || idLower.includes("metabolic") || nameKo.includes("거인") || nameKo.includes("대사 촉진")) {
    return {
      effectKind: "tactician_heal",
      descKo: "전략가 체력을 즉시 20 회복하고 보너스 골드를 획득합니다.",
    };
  }

  const pct = tier === "prismatic" ? 22 : tier === "gold" ? 14 : 9;
  return {
    effectKind: "combat_stats",
    descKo: `아군 전체가 체력 +${pct * 12}, 공격 속도 +${pct}%, 피해 증폭 +${Math.round(pct * 0.8)}% 전투 강화 효과를 영구 획득합니다.`,
  };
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
    const origId = snap?.id ?? entry.id;
    const nameEn = snap?.name ?? entry.id;
    const nameKo = koDict.idToKo[origId] ?? koDict.idToKo[idLower] ?? nameEn;
    const cls = classifyAugment(idLower, nameKo, entry.tier);

    AUGMENT_MAP.set(idLower, {
      id: origId,
      nameEn,
      nameKo,
      tier: entry.tier,
      stages: [stage],
      descKo: cls.descKo,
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

/** 현재 스테이지와 은하계 규칙에 맞는 증강 등급 결정 및 3개 추첨 */
export function rollAugmentChoices(
  stage: "2-1" | "3-2" | "4-2",
  galaxyId: string,
  alreadyOwnedIds: string[],
  forcedTier?: AugmentTier,
): { tier: AugmentTier; choices: AugmentDef[] } {
  let tier: AugmentTier = forcedTier ?? "gold";
  if (!forcedTier) {
    if (galaxyId === "galaxy-prismatic-party") tier = "prismatic";
    else if (galaxyId === "galaxy-golden-gala") tier = "gold";
    else if (galaxyId === "galaxy-augment-crescendo") {
      tier = stage === "2-1" ? "silver" : stage === "3-2" ? "gold" : "prismatic";
    } else if (galaxyId === "galaxy-prismatic-opener" && stage === "2-1") {
      tier = "prismatic";
    } else if (galaxyId === "galaxy-prismatic-finale" && stage === "4-2") {
      tier = "prismatic";
    } else if (galaxyId === "galaxy-golden-prelude" && stage === "2-1") {
      tier = "gold";
    } else if (galaxyId === "galaxy-golden-finale" && stage === "4-2") {
      tier = "gold";
    } else {
      const r = Math.random();
      const prisBonus = galaxyId === "galaxy-prismatic-tour" ? 0.22 : 0;
      if (r < 0.18 + prisBonus) tier = "prismatic";
      else if (r < 0.72) tier = "gold";
      else tier = "silver";
    }
  }

  const ownedLower = new Set(alreadyOwnedIds.map((x) => x.toLowerCase()));
  let pool = getAllAugments().filter(
    (a) => a.stages.includes(stage) && a.tier === tier && !ownedLower.has(a.id.toLowerCase()),
  );
  if (pool.length < 3) {
    pool = getAllAugments().filter(
      (a) => a.tier === tier && !ownedLower.has(a.id.toLowerCase()),
    );
  }

  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return {
    tier,
    choices: shuffled.slice(0, 3),
  };
}
