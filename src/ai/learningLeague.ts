import type { OwnedUnit, PlayerState, StarLevel, UnitCost } from "@/game/types";
import {
  getAllChampions,
  getChampionDef,
  getChampionsByCost,
  getUnitSellValue,
  POOL_COPIES_BY_COST,
  SHOP_ODDS_BY_LEVEL,
} from "@/game/champions";
import {
  getComponentItems,
  getCraftedItemForComponents,
  getItemDef,
  MAGNETIC_REMOVER_ID,
  REFORGER_ID,
} from "@/game/items";
import {
  ALL_GALAXIES,
  getAugmentDef,
  getGalaxyDef,
  rollAugmentChoices,
} from "@/game/augmentsAndGalaxies";
import { evaluateBoardTraits } from "@/game/traits";
import {
  autoPositionBoardUnits,
  getMetaCompBySlug,
  META_COMPS,
  type MetaCompDef,
} from "@/game/metaComps";
import { simulateHeadlessCombat } from "@/game/combat";
import { BENCH_SLOTS, MAX_ITEM_BENCH } from "@/game/hex";

const STORAGE_KEY = "tft_set19_ai_learning_league_v1";

/** 에이전트가 매 판 학습·진화시키는 6차원 연속 전술 정책 파라미터 (0.08 ~ 0.96) */
export interface AgentPolicy {
  /** 이자 보존 성향 (높을수록 30~50G 이자 바닥을 철저히 지킴) */
  econGreed: number;
  /** 레벨업 공격성 (높을수록 패스트 8/9 경험치 투자를 앞당김) */
  levelAggression: number;
  /** 리롤 집중도 (높을수록 목표 코스트 구간에서 깊게 리롤해 2/3성 완성) */
  rollDiscipline: number;
  /** 아이템 즉시 슬램 성향 (높을수록 조합템 2개가 모이면 아끼지 않고 즉시 완성템 제작) */
  slamReadiness: number;
  /** 정찰 기반 비경합 피벗 민첩성 (높을수록 타 에이전트와 겹치는 덱을 피하고 빈 메타 덱 선택) */
  flexPivot: number;
  /** 배치 정밀도 (높을수록 K/DA 스포트라이트 및 전열/후열 최적 배치 갱신) */
  positioningCare: number;
}

export interface CompMemory {
  plays: number;
  top4: number;
  wins: number;
  avgPlacement: number;
  /** 학습된 기대 보상 Q값 (-1.0 ~ +1.0) */
  qValue: number;
}

export interface LearnedAgentProfile {
  id: string;
  name: string;
  emoji: string;
  color: string;
  archetypeLabel: string;
  elo: number;
  gamesPlayed: number;
  wins: number;
  top4Count: number;
  totalPlacementSum: number;
  recentPlacements: number[];
  policy: AgentPolicy;
  compMemory: Record<string, CompMemory>;
  augmentQ: Record<string, number>;
}

export interface RecordedItemInfo {
  itemId: string;
  nameKo: string;
  category: string;
}

export interface RecordedUnitInfo {
  unitId: string;
  nameKo: string;
  cost: UnitCost;
  star: StarLevel;
  traitsKo: string[];
  boardPos: { row: number; col: number } | null;
  items: RecordedItemInfo[];
}

export interface RecordedTraitInfo {
  traitId: string;
  nameKo: string;
  count: number;
  activeBreakpoint: number;
  tier: string;
}

export interface RecordedAugmentInfo {
  augmentId: string;
  nameKo: string;
  tier: string;
  descKo: string;
}

export interface MatchStandingRecord {
  agentId: string;
  agentName: string;
  emoji: string;
  placement: number;
  compSlug: string;
  compNameKo: string;
  finalLevel: number;
  finalGold?: number;
  eliminatedStage?: string;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
  /** 최종 전장 배치 챔피언 & 각 챔피언이 장착한 아이템 상세 목록 */
  finalBoard?: RecordedUnitInfo[];
  /** 최종 대기석 보유 챔피언 목록 */
  benchUnits?: RecordedUnitInfo[];
  /** 미장착 보유 아이템 목록 */
  unequippedItems?: RecordedItemInfo[];
  /** 활성화된 시너지 상세 목록 */
  activeTraits?: RecordedTraitInfo[];
  /** 선택한 마법공학 증강 상세 목록 */
  augmentsDetail?: RecordedAugmentInfo[];
}

/** 플레이어 기물·아이템·시너지·증강을 한글명 포함 상세 기록 구조체로 변환 */
export function buildDetailedStandingSnapshot(
  units: OwnedUnit[],
  itemBench: string[],
  augmentIds: string[],
): {
  finalBoard: RecordedUnitInfo[];
  benchUnits: RecordedUnitInfo[];
  unequippedItems: RecordedItemInfo[];
  activeTraits: RecordedTraitInfo[];
  augmentsDetail: RecordedAugmentInfo[];
} {
  const toRecordedItem = (iid: string): RecordedItemInfo => {
    const def = getItemDef(iid);
    return {
      itemId: iid,
      nameKo: def?.nameKo ?? iid,
      category: def?.category ?? "item",
    };
  };

  const toRecordedUnit = (u: OwnedUnit): RecordedUnitInfo => {
    const def = getChampionDef(u.defId);
    return {
      unitId: u.defId,
      nameKo: def?.nameKo ?? u.defId,
      cost: def?.cost ?? 1,
      star: u.star,
      traitsKo: def?.traitsKo ? [...def.traitsKo] : [],
      boardPos: u.boardPos ? { row: u.boardPos.row, col: u.boardPos.col } : null,
      items: u.items.map(toRecordedItem),
    };
  };

  const boardOwned = units.filter((u) => u.boardPos !== null);
  const benchOwned = units.filter((u) => u.boardPos === null);

  const finalBoard = boardOwned
    .map(toRecordedUnit)
    .sort(
      (a, b) =>
        b.items.length * 18 +
        b.star * 15 +
        b.cost * 4 -
        (a.items.length * 18 + a.star * 15 + a.cost * 4),
    );

  const benchUnits = benchOwned
    .map(toRecordedUnit)
    .sort((a, b) => b.star * 10 + b.cost - (a.star * 10 + a.cost));

  const unequippedItems = itemBench.map(toRecordedItem);

  const activeTraits: RecordedTraitInfo[] = evaluateBoardTraits(boardOwned)
    .filter((t) => t.activeBreakpoint > 0)
    .map((t) => ({
      traitId: t.id,
      nameKo: t.nameKo,
      count: t.count,
      activeBreakpoint: t.activeBreakpoint,
      tier: t.tier,
    }));

  const augmentsDetail: RecordedAugmentInfo[] = augmentIds.map((augId) => {
    const def = getAugmentDef(augId);
    return {
      augmentId: augId,
      nameKo: def?.nameKo ?? augId,
      tier: def?.tier ?? "gold",
      descKo: def?.descKo ?? "",
    };
  });

  return {
    finalBoard,
    benchUnits,
    unequippedItems,
    activeTraits,
    augmentsDetail,
  };
}

export interface MatchHistoryRecord {
  matchId: string;
  playedAt: string;
  galaxyId: string;
  galaxyNameKo: string;
  mode: "live_spectate" | "human_tournament" | "fast_selfplay";
  totalStages: number;
  standings: MatchStandingRecord[];
  lessonSummaryKo: string;
}

export interface LearningLeagueDatabase {
  version: 1;
  generation: number;
  totalMatches: number;
  agents: LearnedAgentProfile[];
  matchHistory: MatchHistoryRecord[];
}

const INITIAL_AGENTS_SEED: Omit<
  LearnedAgentProfile,
  "elo" | "gamesPlayed" | "wins" | "top4Count" | "totalPlacementSum" | "recentPlacements" | "compMemory" | "augmentQ"
>[] = [
  {
    id: "agent_alpha",
    name: "알파-펭구",
    emoji: "🐧",
    color: "#38bdf8",
    archetypeLabel: "밸런스 올라운더",
    policy: { econGreed: 0.65, levelAggression: 0.62, rollDiscipline: 0.58, slamReadiness: 0.72, flexPivot: 0.75, positioningCare: 0.78 },
  },
  {
    id: "agent_beta",
    name: "베타-패스트9",
    emoji: "👑",
    color: "#f59e0b",
    archetypeLabel: "고밸류 패스트 8·9",
    policy: { econGreed: 0.86, levelAggression: 0.88, rollDiscipline: 0.38, slamReadiness: 0.68, flexPivot: 0.64, positioningCare: 0.72 },
  },
  {
    id: "agent_gamma",
    name: "감마-리롤러",
    emoji: "🎸",
    color: "#f43f5e",
    archetypeLabel: "저코스트 3성 리롤",
    policy: { econGreed: 0.55, levelAggression: 0.24, rollDiscipline: 0.9, slamReadiness: 0.82, flexPivot: 0.45, positioningCare: 0.65 },
  },
  {
    id: "agent_delta",
    name: "델타-플렉스",
    emoji: "🦊",
    color: "#2dd4bf",
    archetypeLabel: "정찰·비경합 피벗형",
    policy: { econGreed: 0.68, levelAggression: 0.6, rollDiscipline: 0.62, slamReadiness: 0.78, flexPivot: 0.94, positioningCare: 0.85 },
  },
  {
    id: "agent_epsilon",
    name: "엡실론-템포",
    emoji: "⚡",
    color: "#fb923c",
    archetypeLabel: "초반 연승·슬램 압박",
    policy: { econGreed: 0.34, levelAggression: 0.76, rollDiscipline: 0.54, slamReadiness: 0.94, flexPivot: 0.52, positioningCare: 0.7 },
  },
  {
    id: "agent_zeta",
    name: "제타-이코노미",
    emoji: "💎",
    color: "#a855f7",
    archetypeLabel: "극한 50G 이자 운영",
    policy: { econGreed: 0.93, levelAggression: 0.58, rollDiscipline: 0.5, slamReadiness: 0.42, flexPivot: 0.66, positioningCare: 0.68 },
  },
  {
    id: "agent_eta",
    name: "에타-하모니",
    emoji: "🎤",
    color: "#ec4899",
    archetypeLabel: "시너지·콜라보 조합가",
    policy: { econGreed: 0.6, levelAggression: 0.65, rollDiscipline: 0.68, slamReadiness: 0.64, flexPivot: 0.8, positioningCare: 0.9 },
  },
  {
    id: "agent_theta",
    name: "세타-도전자",
    emoji: "🐉",
    color: "#4ade80",
    archetypeLabel: "적응형 진화 에이전트",
    policy: { econGreed: 0.5, levelAggression: 0.5, rollDiscipline: 0.5, slamReadiness: 0.5, flexPivot: 0.5, positioningCare: 0.5 },
  },
];

function clampPolicy(v: number): number {
  return Number(Math.min(0.96, Math.max(0.08, v)).toFixed(3));
}

export function createDefaultLeagueDb(): LearningLeagueDatabase {
  return {
    version: 1,
    generation: 1,
    totalMatches: 0,
    agents: INITIAL_AGENTS_SEED.map((seed) => ({
      ...seed,
      policy: { ...seed.policy },
      elo: 1200,
      gamesPlayed: 0,
      wins: 0,
      top4Count: 0,
      totalPlacementSum: 0,
      recentPlacements: [],
      compMemory: {},
      augmentQ: {},
    })),
    matchHistory: [],
  };
}

let memoryDbCache: LearningLeagueDatabase | null = null;

export function loadLeagueDb(): LearningLeagueDatabase {
  if (memoryDbCache) return memoryDbCache;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LearningLeagueDatabase;
        if (parsed && Array.isArray(parsed.agents) && parsed.agents.length === 8) {
          memoryDbCache = parsed;
          return parsed;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  memoryDbCache = createDefaultLeagueDb();
  return memoryDbCache;
}

export function saveLeagueDb(db: LearningLeagueDatabase): void {
  memoryDbCache = db;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    }
  } catch {
    // ignore
  }
}

export function resetLeagueDb(): LearningLeagueDatabase {
  const fresh = createDefaultLeagueDb();
  saveLeagueDb(JSON.parse(JSON.stringify(fresh)) as LearningLeagueDatabase);
  return fresh;
}

export function exportLeagueDbJson(): string {
  return JSON.stringify(loadLeagueDb(), null, 2);
}

export function importLeagueDbJson(jsonText: string): LearningLeagueDatabase {
  const parsed = JSON.parse(jsonText) as LearningLeagueDatabase;
  if (!parsed || !Array.isArray(parsed.agents) || parsed.agents.length !== 8) {
    throw new Error("유효한 8인 AI 자가학습 리그 JSON 형식이 아닙니다.");
  }
  saveLeagueDb(parsed);
  return parsed;
}

/**
 * 에이전트가 학습한 Q-테이블, 정책(flexPivot, levelAggression) 및 타 플레이어 경합도를 종합해
 * 이번 게임 최적 목표 메타 덱을 스스로 선택/피벗!
 */
export function selectLearnedCompForAgent(
  agent: LearnedAgentProfile,
  galaxyId: string,
  takenCompSlugs: string[],
): MetaCompDef {
  const takenCounts = new Map<string, number>();
  for (const slug of takenCompSlugs) {
    takenCounts.set(slug, (takenCounts.get(slug) ?? 0) + 1);
  }

  let bestComp = META_COMPS[0];
  let bestScore = -999;

  for (const comp of META_COMPS) {
    const tierBase =
      comp.tier === "S" ? 0.55 : comp.tier === "A" ? 0.35 : comp.tier === "B" ? 0.12 : -0.1;
    const mem = agent.compMemory[comp.slug];
    const learnedQ = mem ? mem.qValue * Math.min(1, mem.plays / 3) * 0.85 : 0;

    // 에이전트 레벨/리롤 성향과 덱 스타일 일치도
    const wantsFast = comp.style === "fast-8" || comp.style === "fast-9";
    const styleAffinity = wantsFast
      ? (agent.policy.levelAggression - 0.5) * 0.45
      : (agent.policy.rollDiscipline - 0.5) * 0.45;

    // 은하계 적합도
    let galaxyBonus = 0;
    if (
      (galaxyId === "galaxy-cheaper-levels" ||
        galaxyId === "galaxy-gold-subscription" ||
        galaxyId === "galaxy-scuttle-party") &&
      wantsFast
    ) {
      galaxyBonus += 0.22;
    }
    if (
      (galaxyId === "galaxy-reroll-subscription" ||
        galaxyId === "galaxy-upgraded-start" ||
        galaxyId === "galaxy-2-cost-start") &&
      !wantsFast
    ) {
      galaxyBonus += 0.24;
    }

    // 타 에이전트 경합 페널티 (flexPivot 이 높을수록 겹치는 덱을 강하게 회피!)
    const contested = takenCounts.get(comp.slug) ?? 0;
    const contestedPenalty = contested * (0.22 + agent.policy.flexPivot * 0.48);

    // 탐색 노이즈 (경험 판수가 쌓일수록 탐색 감소 -> 수렴)
    const exploreSigma = Math.max(0.06, 0.26 / Math.sqrt(1 + agent.gamesPlayed * 0.25));
    const noise = (Math.random() - 0.5) * 2 * exploreSigma;

    const total = tierBase + learnedQ + styleAffinity + galaxyBonus - contestedPenalty + noise;
    if (total > bestScore) {
      bestScore = total;
      bestComp = comp;
    }
  }

  return bestComp;
}

/**
 * 매치 종료 후 8명의 결과를 기록하고 ELO, 덱/증강 Q-Value, 그리고 6차원 전술 정책(Policy)을 자가 개선!
 */
export function recordMatchAndImproveAgents(params: {
  galaxyId: string;
  mode: MatchHistoryRecord["mode"];
  totalStages: number;
  results: {
    agentId: string;
    playerName: string;
    emoji: string;
    isHuman: boolean;
    placement: number;
    compSlug: string;
    compNameKo: string;
    finalLevel: number;
    finalGold?: number;
    eliminatedStage?: string;
    augments: string[];
    units?: OwnedUnit[];
    itemBench?: string[];
  }[];
}): { db: LearningLeagueDatabase; record: MatchHistoryRecord } {
  const db = loadLeagueDb();
  const agentsById = new Map(db.agents.map((a) => [a.id, a]));

  // 1) 다자간(8인) 쌍대 비교 ELO 업데이트
  const eloBeforeMap = new Map<string, number>();
  for (const r of params.results) {
    const ag = agentsById.get(r.agentId);
    eloBeforeMap.set(r.agentId, ag ? ag.elo : 1200);
  }

  const eloDeltaMap = new Map<string, number>();
  for (const rA of params.results) {
    if (rA.isHuman || !agentsById.has(rA.agentId)) continue;
    const eloA = eloBeforeMap.get(rA.agentId) ?? 1200;
    let deltaSum = 0;
    for (const rB of params.results) {
      if (rA.agentId === rB.agentId) continue;
      const eloB = eloBeforeMap.get(rB.agentId) ?? 1200;
      const expectedA = 1 / (1 + Math.pow(10, (eloB - eloA) / 400));
      const actualA = rA.placement < rB.placement ? 1 : rA.placement > rB.placement ? 0 : 0.5;
      deltaSum += (20 / 7) * (actualA - expectedA);
    }
    eloDeltaMap.set(rA.agentId, Math.round(deltaSum));
  }

  // 이번 판 1~2위 우수 에이전트 추출 (하위 에이전트 정책 모방·경사 업데이트 기준점)
  const sortedBotResults = params.results
    .filter((r) => !r.isHuman && agentsById.has(r.agentId))
    .sort((a, b) => a.placement - b.placement);
  const topWinnerAgent = sortedBotResults[0]
    ? agentsById.get(sortedBotResults[0].agentId)
    : undefined;
  const runnerUpAgent = sortedBotResults[1]
    ? agentsById.get(sortedBotResults[1].agentId)
    : undefined;

  // 2) 각 AI 에이전트 전적, 덱 Q-테이블, 증강 Q-테이블 및 6차원 정책 업데이트
  for (const r of sortedBotResults) {
    const ag = agentsById.get(r.agentId);
    if (!ag) continue;

    const delta = eloDeltaMap.get(ag.id) ?? 0;
    ag.elo = Math.max(800, ag.elo + delta);
    ag.gamesPlayed += 1;
    if (r.placement === 1) ag.wins += 1;
    if (r.placement <= 4) ag.top4Count += 1;
    ag.totalPlacementSum += r.placement;
    ag.recentPlacements = [...ag.recentPlacements.slice(-19), r.placement];

    // 등수 보상 (-1.0 ~ +1.0, 1위 = +1.0, 4위 = +0.14, 8위 = -1.0)
    const reward = (4.5 - r.placement) / 3.5;
    const alpha = 0.28;

    if (r.compSlug) {
      const prev = ag.compMemory[r.compSlug] ?? {
        plays: 0,
        top4: 0,
        wins: 0,
        avgPlacement: r.placement,
        qValue: 0,
      };
      const nextPlays = prev.plays + 1;
      ag.compMemory[r.compSlug] = {
        plays: nextPlays,
        top4: prev.top4 + (r.placement <= 4 ? 1 : 0),
        wins: prev.wins + (r.placement === 1 ? 1 : 0),
        avgPlacement: Number(
          ((prev.avgPlacement * prev.plays + r.placement) / nextPlays).toFixed(2),
        ),
        qValue: Number((prev.qValue + alpha * (reward - prev.qValue)).toFixed(3)),
      };
    }

    for (const augId of r.augments) {
      const oldQ = ag.augmentQ[augId] ?? 0;
      ag.augmentQ[augId] = Number((oldQ + 0.22 * (reward - oldQ)).toFixed(3));
    }

    // 3) 정책 진화 (하위권 5~8위는 이번 판 우승/준우승 승리 정책 방향으로 학습률 이동 + 미세 변이 탐색!)
    if (r.placement >= 5 && topWinnerAgent && topWinnerAgent.id !== ag.id) {
      const mentor =
        runnerUpAgent && Math.random() < 0.35 ? runnerUpAgent : topWinnerAgent;
      const lr = r.placement >= 7 ? 0.18 : 0.11;
      const mut = Math.max(0.015, 0.045 / Math.sqrt(1 + ag.gamesPlayed * 0.15));

      const keys: (keyof AgentPolicy)[] = [
        "econGreed",
        "levelAggression",
        "rollDiscipline",
        "slamReadiness",
        "flexPivot",
        "positioningCare",
      ];
      for (const k of keys) {
        const towardMentor = ag.policy[k] + lr * (mentor.policy[k] - ag.policy[k]);
        const jitter = (Math.random() - 0.5) * 2 * mut;
        ag.policy[k] = clampPolicy(towardMentor + jitter);
      }
    } else if (r.placement <= 2) {
      // 우승/준우승 에이전트는 성공 정책을 미세 강화 안정화
      ag.policy.slamReadiness = clampPolicy(ag.policy.slamReadiness + 0.01);
      ag.policy.flexPivot = clampPolicy(ag.policy.flexPivot + 0.01);
    }
  }

  const standings: MatchStandingRecord[] = [...params.results]
    .sort((a, b) => a.placement - b.placement)
    .map((r) => {
      const before = eloBeforeMap.get(r.agentId) ?? 1200;
      const delta = eloDeltaMap.get(r.agentId) ?? 0;
      const detail = buildDetailedStandingSnapshot(
        r.units ?? [],
        r.itemBench ?? [],
        r.augments,
      );
      return {
        agentId: r.agentId,
        agentName: r.playerName,
        emoji: r.emoji,
        placement: r.placement,
        compSlug: r.compSlug,
        compNameKo: r.compNameKo,
        finalLevel: r.finalLevel,
        finalGold: r.finalGold ?? 0,
        eliminatedStage: r.eliminatedStage ?? `${params.totalStages}스테이지`,
        eloBefore: before,
        eloAfter: before + delta,
        eloDelta: delta,
        finalBoard: detail.finalBoard,
        benchUnits: detail.benchUnits,
        unequippedItems: detail.unequippedItems,
        activeTraits: detail.activeTraits,
        augmentsDetail: detail.augmentsDetail,
      };
    });

  const winner = standings[0];
  const winnerCarriesSummary = (winner.finalBoard ?? [])
    .slice(0, 3)
    .map((u) => {
      const itText =
        u.items.length > 0 ? `(${u.items.map((it) => it.nameKo).join("·")})` : "";
      return `${u.nameKo} ${"★".repeat(u.star)}${itText}`;
    })
    .join(", ");
  const galaxy = getGalaxyDef(params.galaxyId);
  const lessonSummaryKo = `${winner.emoji} ${winner.agentName} 우승 ([${winner.compNameKo}], Lv.${winner.finalLevel}, ELO +${winner.eloDelta}${winnerCarriesSummary ? ` · 주력: ${winnerCarriesSummary}` : ""}) — 하위 4개 에이전트가 우승 운영 파라미터를 학습해 세대 #${db.generation + 1}로 진화했습니다.`;

  const record: MatchHistoryRecord = {
    matchId: `match_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    playedAt: new Date().toISOString(),
    galaxyId: params.galaxyId,
    galaxyNameKo: galaxy.nameKo,
    mode: params.mode,
    totalStages: params.totalStages,
    standings,
    lessonSummaryKo,
  };

  db.generation += 1;
  db.totalMatches += 1;
  db.matchHistory = [record, ...db.matchHistory.slice(0, 59)];
  saveLeagueDb(db);

  return { db, record };
}

/**
 * 실제 공유 기물 풀 + 상점 확률 + 아이템 조합 + 물리 전투 엔진(`simulateHeadlessCombat`)을 사용해
 * 8인 AI 에이전트 자가 학습 풀 토너먼트를 초고속으로 N판 연속 수행하고 실력을 진화시킵니다!
 */
export function runFastSelfPlayTraining(matchCount: number): {
  db: LearningLeagueDatabase;
  records: MatchHistoryRecord[];
} {
  const records: MatchHistoryRecord[] = [];
  const count = Math.max(1, Math.min(30, matchCount));

  for (let m = 0; m < count; m++) {
    const db = loadLeagueDb();
    const galaxy = ALL_GALAXIES[Math.floor(Math.random() * ALL_GALAXIES.length)];
    const pool: Record<string, number> = {};
    for (const c of getAllChampions()) {
      pool[c.id] = POOL_COPIES_BY_COST[c.cost] ?? 15;
    }

    const takenSlugs: string[] = [];
    const simPlayers: (PlayerState & { agent: LearnedAgentProfile })[] = db.agents.map((ag) => {
      const comp = selectLearnedCompForAgent(ag, galaxy.id, takenSlugs);
      takenSlugs.push(comp.slug);
      const c1 = getChampionsByCost(1)[Math.floor(Math.random() * getChampionsByCost(1).length)];
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      return {
        id: ag.id,
        name: ag.name,
        isHuman: false,
        avatarColor: ag.color,
        avatarEmoji: ag.emoji,
        hp: 100,
        maxHp: 100,
        gold: 6,
        level: 3,
        xp: 0,
        streak: 0,
        units: [
          {
            uid: `fp_${ag.id}_0`,
            defId: c1.id,
            star: 1,
            items: [],
            boardPos: { row: 0, col: 3 },
            benchSlot: null,
          },
        ],
        itemBench: [
          getComponentItems(false)[Math.floor(Math.random() * 8)].id,
          getComponentItems(false)[Math.floor(Math.random() * 8)].id,
        ],
        augments: [],
        eliminatedRank: null,
        aiCompSlug: comp.slug,
        aiCompNameKo: comp.nameKo,
        heartsteelHearts: 0,
        freeRerolls: 0,
        agent: ag,
      };
    });

    let stage = 2;
    let maxReachedStage = 2;
    // 스테이지 2 ~ 6 핵심 라운드 고속 시뮬레이션
    for (stage = 2; stage <= 6; stage++) {
      maxReachedStage = stage;
      for (let round = 1; round <= 6; round++) {
        const alive = simPlayers.filter((p) => p.eliminatedRank === null);
        if (alive.length <= 1) break;

        // 증강 선택 (2-1, 3-2, 4-2)
        const sk = `${stage}-${round}`;
        if (sk === "2-1" || sk === "3-2" || sk === "4-2") {
          for (const p of alive) {
            const rolled = rollAugmentChoices(sk, galaxy.id, p.augments);
            // 학습된 증강 Q값이 가장 높은 증강 선택!
            const picked = [...rolled.choices].sort(
              (a, b) => (p.agent.augmentQ[b.id] ?? 0) - (p.agent.augmentQ[a.id] ?? 0),
            )[0];
            if (picked) p.augments.push(picked.id);
          }
        }

        // 각 에이전트 정책(Policy)에 따른 경제·레벨업·리롤·아이템 조합
        for (const p of alive) {
          const comp = getMetaCompBySlug(p.aiCompSlug ?? "") ?? META_COMPS[0];
          const pol = p.agent.policy;

          // 이자 + 기본 골드 지급
          const interest = Math.min(5, Math.floor(p.gold / 10));
          p.gold += 5 + interest + (Math.abs(p.streak) >= 3 ? 2 : 0);
          if (round === 4) {
            p.itemBench.push(getComponentItems(false)[Math.floor(Math.random() * 8)].id);
          }

          // 정책 기반 이자 바닥 계산 (econGreed 0.9 -> 40G 유지, 0.2 -> 10G 유지)
          const floorGold =
            p.hp <= 24 ? 0 : Math.round(pol.econGreed * 42);

          // 레벨업 결정
          const targetLvl = Math.min(
            9,
            Math.max(4, Math.round(stage + 1 + pol.levelAggression * 1.8)),
          );
          while (p.level < targetLvl && p.gold >= floorGold + 4) {
            p.gold -= 4;
            p.xp += 4;
            const req = [2, 2, 6, 10, 20, 36, 60, 68, 68][p.level - 1] ?? 68;
            if (p.xp >= req) {
              p.xp -= req;
              p.level += 1;
            }
          }

          // 리롤 및 목표 덱 기물 수집
          const desired = new Set(comp.endBoard);
          let rolls = Math.round(1 + pol.rollDiscipline * 3);
          const odds = SHOP_ODDS_BY_LEVEL[p.level] ?? SHOP_ODDS_BY_LEVEL[5];
          const costs: UnitCost[] = [1, 2, 3, 4, 5, 7];

          while (rolls > 0 && p.gold >= floorGold + 2) {
            rolls--;
            p.gold -= 2;
            for (let s = 0; s < 5; s++) {
              const r = Math.random() * 100;
              let acc = 0;
              let cTier: UnitCost = 1;
              for (let ci = 0; ci < costs.length; ci++) {
                acc += odds[ci];
                if (r <= acc) {
                  cTier = costs[ci];
                  break;
                }
              }
              const cands = getChampionsByCost(cTier).filter((c) => (pool[c.id] ?? 0) > 0);
              if (cands.length === 0) continue;
              const drawn = cands[Math.floor(Math.random() * cands.length)];
              if (
                (desired.has(drawn.id) || p.units.length < p.level) &&
                p.gold >= drawn.cost &&
                p.units.length < p.level + BENCH_SLOTS
              ) {
                const threeStarred = p.units.some((u) => u.defId === drawn.id && u.star === 3);
                if (!threeStarred) {
                  pool[drawn.id] -= 1;
                  p.gold -= drawn.cost;
                  p.units.push({
                    uid: `fp_${p.id}_${stage}_${round}_${s}_${rolls}`,
                    defId: drawn.id,
                    star: 1,
                    items: [],
                    boardPos: null,
                    benchSlot: 0,
                  });
                  // 3장 자동 합성
                  for (const stLv of [1, 2] as const) {
                    const same = p.units.filter((u) => u.defId === drawn.id && u.star === stLv);
                    if (same.length >= 3) {
                      same[0].star = (stLv + 1) as 2 | 3;
                      same[0].items = [...same[0].items, ...same[1].items, ...same[2].items].slice(0, 3);
                      const rem = new Set([same[1].uid, same[2].uid]);
                      p.units = p.units.filter((u) => !rem.has(u.uid));
                    }
                  }
                }
              }
            }
          }

          // 최정예 기물 배치
          p.units.sort((a, b) => {
            const da = desired.has(a.defId) ? 50 : 0;
            const db2 = desired.has(b.defId) ? 50 : 0;
            return (
              db2 +
              b.star * 20 +
              (getChampionDef(b.defId)?.cost ?? 1) * 4 -
              (da + a.star * 20 + (getChampionDef(a.defId)?.cost ?? 1) * 4)
            );
          });
          const board = p.units.slice(0, p.level);
          const extra = p.units.slice(p.level);
          autoPositionBoardUnits(board, comp);
          extra.forEach((u, idx) => {
            u.boardPos = null;
            if (idx < 5) {
              u.benchSlot = idx;
            } else {
              const d = getChampionDef(u.defId);
              if (d) p.gold += getUnitSellValue(d.cost, u.star);
              u.benchSlot = -1;
            }
          });
          p.units = [...board, ...extra.filter((u) => u.benchSlot !== -1)];

          // 정책(slamReadiness)에 따른 아이템 조합 장착
          if (p.itemBench.length >= 2 && (Math.random() < pol.slamReadiness || stage >= 4)) {
            const cA = p.itemBench.findIndex((id) => getItemDef(id)?.category === "component");
            const cB = p.itemBench.findIndex(
              (id, idx) => idx !== cA && getItemDef(id)?.category === "component",
            );
            if (cA >= 0 && cB >= 0) {
              const crafted = getCraftedItemForComponents(p.itemBench[cA], p.itemBench[cB]);
              if (crafted) {
                const hi = Math.max(cA, cB);
                const lo = Math.min(cA, cB);
                p.itemBench.splice(hi, 1);
                p.itemBench.splice(lo, 1);
                const carry =
                  board.find((u) => comp.carries.includes(u.defId) && u.items.length < 3) ??
                  board.find((u) => u.items.length < 3);
                if (carry) carry.items.push(crafted.id);
                else if (p.itemBench.length < MAX_ITEM_BENCH) p.itemBench.push(crafted.id);
              }
            }
          }
        }

        // 실제 물리 전투 엔진(`simulateHeadlessCombat`) 매칭!
        const shuffledAlive = [...alive].sort(() => Math.random() - 0.5);
        const baseDmg = [0, 2, 5, 8, 11, 15, 20][stage] ?? 15;
        for (let i = 0; i < shuffledAlive.length; i += 2) {
          const pA = shuffledAlive[i];
          const pB = shuffledAlive[i + 1] ?? shuffledAlive[0];
          if (pA.id === pB.id) continue;
          const res = simulateHeadlessCombat(
            pA.units.filter((u) => u.boardPos !== null),
            pB.units.filter((u) => u.boardPos !== null),
            stage,
            pA.augments,
            pB.augments,
          );
          if (res.winner === "ally") {
            pA.gold += 1;
            pA.streak = pA.streak > 0 ? pA.streak + 1 : 1;
            pB.streak = pB.streak < 0 ? pB.streak - 1 : -1;
            pB.hp = Math.max(0, pB.hp - (baseDmg + res.survivingWinners * 2));
          } else if (res.winner === "enemy") {
            pB.gold += 1;
            pB.streak = pB.streak > 0 ? pB.streak + 1 : 1;
            pA.streak = pA.streak < 0 ? pA.streak - 1 : -1;
            pA.hp = Math.max(0, pA.hp - (baseDmg + res.survivingWinners * 2));
          }
        }

        // 탈락 순위 및 최종 덱·아이템 스냅샷 기록
        const newlyDead = simPlayers
          .filter((p) => p.eliminatedRank === null && p.hp <= 0)
          .sort((a, b) => a.hp - b.hp);
        for (const dead of newlyDead) {
          const remCount = simPlayers.filter((p) => p.eliminatedRank === null).length;
          dead.eliminatedRank = remCount;
          dead.eliminatedStage = `${stage}-${round}`;
          dead.finalUnitsSnapshot = dead.units.map((u) => ({
            ...u,
            items: [...u.items],
            boardPos: u.boardPos ? { ...u.boardPos } : null,
          }));
          dead.finalItemBenchSnapshot = [...dead.itemBench];
        }
      }
      if (simPlayers.filter((p) => p.eliminatedRank === null).length <= 1) break;
    }

    // 아직 생존한 에이전트들은 남은 체력 순으로 1, 2, ... 순위 부여
    const survivors = simPlayers
      .filter((p) => p.eliminatedRank === null)
      .sort((a, b) => b.hp - a.hp);
    survivors.forEach((p, idx) => {
      p.eliminatedRank = idx + 1;
      p.eliminatedStage = idx === 0 ? `${maxReachedStage}-6 (우승)` : `${maxReachedStage}-6`;
      p.finalUnitsSnapshot = p.units.map((u) => ({
        ...u,
        items: [...u.items],
        boardPos: u.boardPos ? { ...u.boardPos } : null,
      }));
      p.finalItemBenchSnapshot = [...p.itemBench];
    });

    const outcome = recordMatchAndImproveAgents({
      galaxyId: galaxy.id,
      mode: "fast_selfplay",
      totalStages: maxReachedStage,
      results: simPlayers.map((p) => ({
        agentId: p.agent.id,
        playerName: p.name,
        emoji: p.avatarEmoji,
        isHuman: false,
        placement: p.eliminatedRank ?? 8,
        compSlug: p.aiCompSlug ?? "",
        compNameKo: p.aiCompNameKo ?? "",
        finalLevel: p.level,
        finalGold: p.gold,
        eliminatedStage: p.eliminatedStage,
        augments: p.augments,
        units: p.finalUnitsSnapshot ?? p.units,
        itemBench: p.finalItemBenchSnapshot ?? p.itemBench,
      })),
    });
    records.push(outcome.record);
  }

  return { db: loadLeagueDb(), records };
}

export function getAgentDecisionSummary(
  agent: LearnedAgentProfile,
  player: PlayerState,
  stage: number,
  round: number,
): string {
  const floorG = Math.round(agent.policy.econGreed * 42);
  const compMem = player.aiCompSlug ? agent.compMemory[player.aiCompSlug] : undefined;
  const qText = compMem ? `학습Q ${compMem.qValue >= 0 ? "+" : ""}${compMem.qValue}` : "신규탐색";
  return `[${stage}-${round}] 목표: ${player.aiCompNameKo ?? "유연 운영"} (${qText}) · 이자바닥 ${floorG}G · Lv.${player.level} (${player.gold}G)`;
}
