import { getAugmentDef, getGalaxyDef } from "@/game/augmentsAndGalaxies";
import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import type { BotBrain } from "@/game/match/bots";
import { META_COMPS, type MetaCompDef } from "@/game/metaComps";
import { evaluateBoardTraits } from "@/game/traits";
import type { OwnedUnit, PlayerState } from "@/game/types";
import {
  clampPolicy,
  type LearnedAgentProfile,
  type LearningLeagueDatabase,
  loadLeagueDb,
  type MatchHistoryRecord,
  type MatchStandingRecord,
  POLICY_KEYS,
  type RecordedAugmentInfo,
  type RecordedItemInfo,
  type RecordedTraitInfo,
  type RecordedUnitInfo,
  saveLeagueDb,
} from "./leagueDb";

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

export interface MatchOutcome {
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
}

/**
 * 매치 종료 후 8명의 결과를 기록하고 ELO, 덱/증강 Q-Value, 그리고 6차원 전술 정책(Policy)을 자가 개선!
 */
export function recordMatchAndImproveAgents(params: MatchOutcome): { db: LearningLeagueDatabase; record: MatchHistoryRecord } {
  const out = improveFromMatch(loadLeagueDb(), params);
  saveLeagueDb(out.db);
  return out;
}

/** 저장소를 건드리지 않고 기록 하나를 반영한 새 학습 기록을 만든다(학습용 작업자에서도 쓴다) */
export function improveFromMatch(
  current: LearningLeagueDatabase,
  params: MatchOutcome,
): { db: LearningLeagueDatabase; record: MatchHistoryRecord } {
  const db = structuredClone(current);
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

    for (const own of r.augments) {
      const augId = getAugmentDef(own)?.id ?? own;
      const oldQ = ag.augmentQ[augId] ?? 0;
      ag.augmentQ[augId] = Number((oldQ + 0.22 * (reward - oldQ)).toFixed(3));
    }

    // 3) 정책 진화 (하위권 5~8위는 이번 판 우승/준우승 승리 정책 방향으로 학습률 이동 + 미세 변이 탐색!)
    if (r.placement >= 5 && topWinnerAgent && topWinnerAgent.id !== ag.id) {
      const mentor =
        runnerUpAgent && Math.random() < 0.35 ? runnerUpAgent : topWinnerAgent;
      const lr = r.placement >= 7 ? 0.18 : 0.11;
      const mut = Math.max(0.015, 0.045 / Math.sqrt(1 + ag.gamesPlayed * 0.15));

      for (const k of POLICY_KEYS) {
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
  return { db, record };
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

/** 학습한 AI 한 명을 경기 규칙이 쓰는 판단 근거로 바꾼다 */
export function brainOfAgent(agent: LearnedAgentProfile): BotBrain {
  return {
    policy: agent.policy,
    augmentQ: agent.augmentQ,
    chooseComp: (galaxyId, taken) => selectLearnedCompForAgent(agent, galaxyId, taken),
    summary: (p, stage, round) => getAgentDecisionSummary(agent, p, stage, round),
  };
}

/** 경기가 끝난 플레이어들을 학습 기록에 넣을 모양으로 바꾼다 */
export function outcomeOf(
  info: Pick<MatchOutcome, "galaxyId" | "mode" | "totalStages">,
  players: PlayerState[],
): MatchOutcome {
  return {
    ...info,
    results: players.map((p) => ({
      agentId: p.agentId ?? p.id,
      playerName: p.name,
      emoji: p.avatarEmoji,
      isHuman: p.isHuman,
      placement: p.eliminatedRank ?? 8,
      compSlug: p.aiCompSlug ?? "human-flex",
      compNameKo: p.isHuman ? "플레이어 전략 덱" : p.aiCompNameKo ?? "유연 덱",
      finalLevel: p.level,
      finalGold: p.gold,
      eliminatedStage: p.eliminatedStage,
      augments: p.augments,
      units: p.finalUnitsSnapshot ?? p.units,
      itemBench: p.finalItemBenchSnapshot ?? p.itemBench,
    })),
  };
}
