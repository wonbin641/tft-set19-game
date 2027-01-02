import snapshotJson from "@/data/snapshot.json";
import koDictJson from "@/data/ko-dict.json";
import set19IntelJson from "@/data/set19-intel.json";
import type { ActiveTraitSummary, BoardCoord, OwnedUnit, TraitTierLevel } from "./types";
import { getChampionCollabBaseNameKo, getChampionDef } from "./champions";
import { getHeroAugmentFor } from "./heroAugments";
import { hexDistance } from "./hex";
import { getItemDef } from "./items";
import { BEACH_POP, PRODUCER_BANDS, TRAIT_DESCRIPTIONS_KO, atBreakpoint } from "./traitData";

interface RawTrait {
  id: string;
  name: string;
  icon: string;
  breakpoints: number[];
}

const rawTraits = (snapshotJson as unknown as { traits: RawTrait[] }).traits;
const koDict = koDictJson as unknown as {
  idToKo: Record<string, string>;
  traitKoByEn: Record<string, string>;
};
const intel = set19IntelJson as unknown as {
  collabSona: string;
  collabGroups: { id: number; champions: string[] }[];
};

/** snapshot.json 에서 빈 배열로 내려오는 특성의 19.2b 실제 구간 */
const BREAKPOINT_OVERRIDES: Record<string, number[]> = {
  "True Damage": [3, 5],
  "Rising Star": [1],
  Superstar: [1],
};

/** 프리즘 퀘스트를 얻어야 열리는 마지막 구간 */
const QUEST_BREAKPOINTS: Record<string, { bp: number; stateKey: string }> = {
  "K/DA": { bp: 21, stateKey: "questKda" },
  "Ionic Spark": { bp: 10, stateKey: "questIonic" },
};

const TIER_OVERRIDES: Record<string, Record<number, TraitTierLevel>> = {
  "K/DA": { 3: "bronze", 5: "bronze", 7: "silver", 10: "gold", 13: "gold", 15: "gold", 21: "prismatic" },
  "True Damage": { 3: "bronze", 5: "gold" },
  "R&B": { 1: "bronze", 2: "gold" },
  Collab: { 3: "bronze", 5: "gold" },
  Pentakill: { 3: "bronze", 5: "silver", 7: "gold" },
  "Beach Pop": { 3: "bronze", 5: "silver", 7: "gold" },
};

interface TraitMeta extends RawTrait {
  nameKo: string;
  effectiveBreakpoints: number[];
}

const TRAIT_META_BY_EN = new Map<string, TraitMeta>();
for (const t of rawTraits) {
  TRAIT_META_BY_EN.set(t.name, {
    ...t,
    nameKo: koDict.idToKo[t.id] ?? koDict.traitKoByEn[t.name] ?? t.name,
    effectiveBreakpoints:
      BREAKPOINT_OVERRIDES[t.name] ?? (t.breakpoints.length > 0 ? t.breakpoints : [1]),
  });
}

export function getTraitNameKo(nameEn: string): string {
  return TRAIT_META_BY_EN.get(nameEn)?.nameKo ?? koDict.traitKoByEn[nameEn] ?? nameEn;
}

export function getAllTraitNamesEn(): string[] {
  return [...TRAIT_META_BY_EN.keys()];
}

function computeTierLevel(nameEn: string, breakpoints: number[], activeBp: number): TraitTierLevel {
  if (activeBp <= 0) return "inactive";
  const fixed = TIER_OVERRIDES[nameEn]?.[activeBp];
  if (fixed) return fixed;
  if (breakpoints.length === 1 && breakpoints[0] === 1) return "unique";
  const idx = breakpoints.indexOf(activeBp);
  if (breakpoints.length >= 4 && idx >= breakpoints.length - 1 && activeBp >= 7) return "prismatic";
  if (breakpoints.length === 1) return "gold";
  if (idx === 0) return "bronze";
  if (idx === 1 && breakpoints.length >= 3) return "silver";
  if (idx === 2 && breakpoints.length >= 4) return "gold";
  return idx >= breakpoints.length - 1 ? "gold" : "silver";
}

export interface TraitOptions {
  /** 특성 누적 상태(소나의 밴드, 프리즘 퀘스트, 3성 기록 등) */
  traitState?: Record<string, number>;
  /** 보유 증강(영웅 증강으로 특성이 바뀌는 챔피언 확인용) */
  augments?: string[];
}

export interface ResolvedTraits {
  summaries: ActiveTraitSummary[];
  /** 기물 uid → 실제로 가진 특성(상징·소나·세라핀·영웅 증강 반영) */
  traitsByUid: Map<string, Set<string>>;
  /** 콜라보로 묶인 기물 */
  collabUids: Set<string>;
  /** 소나가 참여한 밴드 */
  producerBand: string | null;
}

interface ChampEntry {
  traits: Set<string>;
  star: number;
  nameKo: string;
}

function breakpointsFor(nameEn: string, state: Record<string, number>): number[] {
  const base = TRAIT_META_BY_EN.get(nameEn)?.effectiveBreakpoints ?? [2, 4, 6];
  const quest = QUEST_BREAKPOINTS[nameEn];
  return quest && !state[quest.stateKey] ? base.filter((b) => b !== quest.bp) : base;
}

function activeBreakpoint(breakpoints: number[], count: number): number {
  let active = 0;
  for (const bp of breakpoints) if (count >= bp) active = bp;
  return active;
}

/** K/DA 는 별 등급 합계, 나머지는 서로 다른 챔피언 수 */
function countTraits(entries: Iterable<ChampEntry>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of entries) {
    for (const t of e.traits) counts.set(t, (counts.get(t) ?? 0) + (t === "K/DA" ? e.star : 1));
  }
  return counts;
}

/** 보드의 기물에서 특성 활성 상태와 기물별 특성을 계산한다 */
export function resolveBoardTraits(boardUnits: OwnedUnit[], opts: TraitOptions = {}): ResolvedTraits {
  const state = opts.traitState ?? {};
  const augments = opts.augments ?? [];
  const threeStars = Math.max(
    state.threeStars ?? 0,
    new Set(
      boardUnits.filter((u) => u.star >= 3 && !u.isDummy && u.defId !== "DA_Seraphine19_Indie").map((u) => u.defId),
    ).size,
  );

  const traitsByUid = new Map<string, Set<string>>();
  const byChampion = new Map<string, ChampEntry>();
  for (const u of boardUnits) {
    const def = getChampionDef(u.defId);
    if (!def) continue;
    const own = new Set(def.traitsEn);
    const hero = getHeroAugmentFor(u.defId, augments);
    if (hero?.losesTraitEn) own.delete(hero.losesTraitEn);
    if (u.defId === "DA_Seraphine19_Indie") {
      for (const t of ["Indie", "Rising Star", "Superstar"]) own.delete(t);
      own.add(threeStars >= 4 ? "Superstar" : threeStars >= 1 ? "Rising Star" : "Indie");
    }
    for (const itemId of u.items) {
      const granted = getItemDef(itemId)?.grantedTraitEn;
      if (granted) own.add(granted);
    }
    traitsByUid.set(u.uid, own);

    const entry = byChampion.get(u.defId);
    if (!entry) {
      byChampion.set(u.defId, { traits: new Set(own), star: u.star, nameKo: getChampionCollabBaseNameKo(def) });
    } else {
      for (const t of own) entry.traits.add(t);
      entry.star = Math.max(entry.star, u.star);
    }
  }

  // 소나: 밴드 하나에 참여한다. 직접 고르지 않았으면 단계가 오르는 밴드, 그다음 인원이 많은 밴드
  let producerBand: string | null = null;
  const sona = byChampion.get("DA_Sona19");
  if (sona) {
    const counts = countTraits(byChampion.values());
    const picked = PRODUCER_BANDS[(state.producerBand ?? 0) - 1];
    let best = -1;
    for (const band of PRODUCER_BANDS) {
      if (picked && band !== picked) continue;
      const before = counts.get(band) ?? 0;
      const after = before + (band === "K/DA" ? sona.star : 1);
      const bps = breakpointsFor(band, state);
      const gained = activeBreakpoint(bps, after) > activeBreakpoint(bps, before) ? 100 : 0;
      const score = gained + before + (sona.traits.has(band) ? -50 : 0);
      if (score > best) {
        best = score;
        producerBand = band;
      }
    }
    if (producerBand) {
      sona.traits.add(producerBand);
      for (const u of boardUnits) if (u.defId === "DA_Sona19") traitsByUid.get(u.uid)?.add(producerBand);
    }
  }

  const counts = countTraits(byChampion.values());

  // 콜라보: 40세트 중 가장 많이 모인 세트. 소나는 모든 세트에 들어간다
  const names = new Set([...byChampion.values()].map((e) => e.nameKo));
  const hasSona = names.has(intel.collabSona) || names.has("소나");
  let collab: NonNullable<ActiveTraitSummary["collabMatch"]> | null = null;
  let collabCount = 0;
  for (const grp of intel.collabGroups) {
    const matched = grp.champions.filter((ko) => names.has(ko));
    const extra = hasSona && !matched.includes("소나");
    const total = matched.length + (extra ? 1 : 0);
    if (total >= 2 && total > collabCount) {
      collabCount = total;
      collab = {
        groupId: grp.id,
        matchedMembersKo: extra ? [...matched, "소나(와일드카드)"] : matched,
        fullMembersKo: grp.champions,
      };
    }
  }
  const collabUids = new Set<string>();
  if (collab) {
    counts.set("Collab", Math.max(counts.get("Collab") ?? 0, collabCount));
    const members = new Set([...collab.fullMembersKo, "소나"]);
    for (const u of boardUnits) {
      const def = getChampionDef(u.defId);
      if (def && members.has(getChampionCollabBaseNameKo(def))) collabUids.add(u.uid);
    }
  }

  const summaries: ActiveTraitSummary[] = [];
  for (const [nameEn, count] of counts) {
    const meta = TRAIT_META_BY_EN.get(nameEn);
    const breakpoints = breakpointsFor(nameEn, state);
    const active = activeBreakpoint(breakpoints, count);
    const nameKo = getTraitNameKo(nameEn);
    let descKo = TRAIT_DESCRIPTIONS_KO[nameEn] ?? `${nameKo} 시너지 효과`;
    if (nameEn === "Collab" && collab) {
      descKo = `[콜라보 #${collab.groupId} 세트] (${collab.fullMembersKo.join(" · ")}) — 현재 ${collab.matchedMembersKo.join(", ")} 배치됨. ${descKo}`;
    }
    summaries.push({
      id: meta?.id ?? nameEn,
      nameEn,
      nameKo,
      count,
      breakpoints,
      activeBreakpoint: active,
      tier: computeTierLevel(nameEn, breakpoints, active),
      descKo,
      collabMatch: nameEn === "Collab" && collab ? collab : undefined,
    });
  }

  const tierRank: Record<TraitTierLevel, number> = {
    prismatic: 6,
    unique: 5,
    gold: 4,
    silver: 3,
    bronze: 2,
    inactive: 1,
  };
  summaries.sort(
    (a, b) =>
      tierRank[b.tier] - tierRank[a.tier] ||
      b.count - a.count ||
      a.nameKo.localeCompare(b.nameKo, "ko"),
  );

  return { summaries, traitsByUid, collabUids, producerBand };
}

/** 보드에 배치된 기물들로부터 활성/비활성 특성 요약을 계산 */
export function evaluateBoardTraits(boardUnits: OwnedUnit[], opts: TraitOptions = {}): ActiveTraitSummary[] {
  return resolveBoardTraits(boardUnits, opts).summaries;
}

export function breakpointOf(traits: ActiveTraitSummary[], nameEn: string): number {
  return traits.find((t) => t.nameEn === nameEn)?.activeBreakpoint ?? 0;
}

// ------------------------------------------------------------ 보드 칸 효과

/** 매니저 스포트라이트 칸: 맨 뒷줄 오른쪽 끝. 증강으로 두 칸이 더 열린다 */
export function managerHexes(traits: ActiveTraitSummary[], augments: string[] = []): BoardCoord[] {
  if (breakpointOf(traits, "Manager") < 2) return [];
  const extra = augments.some((a) => a.startsWith("da_augment19_manager_stakeholdermeeting"));
  return extra
    ? [{ row: 3, col: 6 }, { row: 3, col: 5 }, { row: 3, col: 4 }]
    : [{ row: 3, col: 6 }];
}

/**
 * 비치 팝 악기 자리. 악기 한 칸 안의 아군을 강화하므로, 비치 팝 챔피언을 가장 많이
 * 강화하는 칸에 자동으로 놓는다(같으면 아군이 많은 칸).
 */
export function instrumentHexes(
  units: { pos: BoardCoord; beach: boolean }[],
  traits: ActiveTraitSummary[],
): BoardCoord[] {
  const row = atBreakpoint(BEACH_POP, breakpointOf(traits, "Beach Pop"));
  if (!row) return [];
  const placed: BoardCoord[] = [];
  const covered = new Set<number>();
  for (let n = 0; n < row.instruments; n++) {
    let best: BoardCoord | null = null;
    let bestScore = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 7; c++) {
        if (placed.some((p) => p.row === r && p.col === c)) continue;
        let score = 0;
        units.forEach((u, i) => {
          if (covered.has(i) || hexDistance(u.pos, { row: r, col: c }) > 1) return;
          score += u.beach ? 10 : 1;
        });
        if (score > bestScore) {
          bestScore = score;
          best = { row: r, col: c };
        }
      }
    }
    if (!best) break;
    const hex = best;
    placed.push(hex);
    units.forEach((u, i) => {
      if (hexDistance(u.pos, hex) <= 1) covered.add(i);
    });
  }
  return placed;
}

/** 화면에 표시할 특성 칸(내 보드 좌표) */
export function getBoardTraitHexes(boardUnits: OwnedUnit[], opts: TraitOptions = {}): BoardCoord[] {
  const { summaries, traitsByUid } = resolveBoardTraits(boardUnits, opts);
  const placed = boardUnits
    .filter((u) => u.boardPos)
    .map((u) => ({ pos: u.boardPos as BoardCoord, beach: traitsByUid.get(u.uid)?.has("Beach Pop") ?? false }));
  return [...managerHexes(summaries, opts.augments), ...instrumentHexes(placed, summaries)];
}
