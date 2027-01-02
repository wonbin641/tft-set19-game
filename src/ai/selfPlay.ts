import { ALL_GALAXIES } from "@/game/augmentsAndGalaxies";
import { fixedStep } from "@/game/combat/step";
import { runBotTurn, desiredUnits } from "@/game/match/bots";
import { alivePlayers, type MatchCtx } from "@/game/match/context";
import {
  advanceRound, botsChooseAugments, createFights, finishMatch, getRoundKind, lockBoards, newPlayer, settleFights, startMatch,
} from "@/game/match/flow";
import { augmentStageOf, rollAugmentTier } from "@/game/match/galaxyRules";
import { botCarouselPick, buildCarousel, carouselOrder, closeCarousel, takeCarouselEntry } from "@/game/match/loot";
import { pick } from "@/game/match/random";
import { createInitialPool } from "@/game/match/roster";
import type { PlayerState } from "@/game/types";
import { brainOfAgent, improveFromMatch, type MatchOutcome, outcomeOf, selectLearnedCompForAgent } from "./learning";
import { type LearningLeagueDatabase, loadLeagueDb, type MatchHistoryRecord, saveLeagueDb } from "./leagueDb";

/** 학습 기록의 AI 로 경기에 나갈 봇을 만든다 */
export function createLeagueBots(db: LearningLeagueDatabase, galaxyId: string, count = 8, idOf?: (i: number, agentId: string) => string): PlayerState[] {
  const taken: string[] = [];
  return [...db.agents]
    .sort((a, b) => b.elo - a.elo)
    .slice(0, count)
    .map((ag, i) => {
      const comp = selectLearnedCompForAgent(ag, galaxyId, taken);
      taken.push(comp.slug);
      return newPlayer({
        id: idOf?.(i, ag.id) ?? ag.id, name: ag.name, isHuman: false, avatarColor: ag.color, avatarEmoji: ag.emoji,
        aiCompSlug: comp.slug, aiCompNameKo: comp.nameKo, agentId: ag.id, elo: ag.elo, archetypeLabel: ag.archetypeLabel,
        decisionLog: [`[1-2] 목표 덱: [${comp.nameKo}] (ELO ${ag.elo} · ${ag.archetypeLabel})`],
      });
    });
}

export const brainFinder = (db: LearningLeagueDatabase) => {
  const brains = new Map(db.agents.map((a) => [a.id, brainOfAgent(a)]));
  return (p: PlayerState) => brains.get(p.agentId ?? "");
};

/** 경기가 끝없이 이어지지 않도록 두는 한계. 스테이지 8 기본 피해가 150이라 그 전에 끝난다 */
const MAX_STAGE = 9;

/**
 * 8명의 AI 가 직접 플레이와 똑같은 규칙(상점·증강·공동 선택·전투·정산)으로 한 경기를 끝까지 한다.
 * 화면과 저장소를 쓰지 않아 작업자(Web Worker)에서도 돌아간다.
 */
export function playSelfMatch(db: LearningLeagueDatabase, galaxyId = pick(ALL_GALAXIES).id): MatchCtx {
  const brainOf = brainFinder(db);
  const m: MatchCtx = {
    galaxyId, stage: 1, round: 2, players: createLeagueBots(db, galaxyId), pool: createInitialPool(),
    notify: () => {}, sound: () => {},
  };
  const last: Record<string, string> = {};
  const plan = () => {
    for (const p of alivePlayers(m)) runBotTurn(m, p, brainOf(p));
  };
  startMatch(m);
  plan();
  while (alivePlayers(m).length > 1 && m.stage < MAX_STAGE) {
    if (getRoundKind(m.stage, m.round) === "carousel") {
      const entries = buildCarousel(m);
      for (const p of carouselOrder(m)) {
        const entry = botCarouselPick(entries, desiredUnits(p, m.stage));
        if (entry) takeCarouselEntry(m, p, entry);
      }
      closeCarousel(m, entries);
    } else {
      lockBoards(m);
      const fights = createFights(m, last, { silent: true });
      for (const f of fights) while (!f.rt.finished) fixedStep(f.rt);
      settleFights(m, fights);
      if (alivePlayers(m).length <= 1) break;
    }
    advanceRound(m);
    const stage = augmentStageOf(m.stage, m.round);
    if (stage) botsChooseAugments(m, stage, rollAugmentTier(m.galaxyId, stage), brainOf);
    plan();
  }
  finishMatch(m);
  return m;
}

/** 지금 학습 기록의 AI 로 한 경기를 하고 그 결과만 돌려준다. 기록은 바꾸지 않는다 */
export function playTrainingMatch(db: LearningLeagueDatabase): MatchOutcome {
  const m = playSelfMatch(db);
  return outcomeOf({ galaxyId: m.galaxyId, mode: "fast_selfplay", totalStages: m.stage }, m.players);
}

export const MAX_TRAINING_BATCH = 30;
export const clampBatch = (n: number): number => Math.max(1, Math.min(MAX_TRAINING_BATCH, Math.round(n) || 1));

/** 이 자리에서 바로 여러 경기를 학습한다(테스트와, 작업자를 쓸 수 없는 환경용) */
export function runFastSelfPlayTraining(matchCount: number): { db: LearningLeagueDatabase; records: MatchHistoryRecord[] } {
  let db = loadLeagueDb();
  const records: MatchHistoryRecord[] = [];
  for (let i = 0; i < clampBatch(matchCount); i++) {
    const step = improveFromMatch(db, playTrainingMatch(db));
    db = step.db;
    records.push(step.record);
  }
  saveLeagueDb(db);
  return { db, records };
}
