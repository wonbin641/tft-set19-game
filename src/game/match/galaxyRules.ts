import type { AugmentTier, Grant, PlayerState } from "../types";
import type { MatchCtx } from "./context";
import { applyGrants, reward } from "./grants";
import { artifact, comp, cost, emblem, full, gold, remover, reroll, xp } from "./lootTables";
import { chance, rnd } from "./random";
import { getGalaxyDef } from "../augmentsAndGalaxies";

/** 게임을 시작할 때 받는 것. 은하계마다 적힌 설명 그대로 준다 */
const START: Record<string, Grant[]> = {
  "galaxy-2-cost-start": [cost(2), gold(2)],
  "galaxy-3-cost-start": [cost(3)],
  "galaxy-upgraded-start": [cost(1, 1, 2)],
  "galaxy-completed-item-anvil": [full(), cost(1)],
  "galaxy-component-anvils": [comp(2), cost(1)],
  "galaxy-item-forge": [artifact(), cost(1)],
  "galaxy-emblem-ensemble": [emblem(2), cost(1)],
  "galaxy-prismatic-tour": [emblem(), gold(5), cost(1)],
  "galaxy-reroll-subscription": [reroll(5), cost(1)],
  "galaxy-scouting-party": [gold(4), cost(1)],
  "galaxy-golden-prelude": [gold(3), cost(1)],
};
const DEFAULT_START: Grant[] = [cost(1), comp()];

export function applyGalaxyStart(m: MatchCtx, p: PlayerState): void {
  applyGrants(m, p, [remover(), ...(START[m.galaxyId] ?? DEFAULT_START)]);
  const first = p.units.find((u) => !u.isDummy);
  if (first && !p.units.some((u) => u.boardPos)) {
    first.boardPos = { row: 0, col: 3 };
    first.benchSlot = null;
  }
}

/** 새 라운드를 시작할 때. 스테이지가 바뀌는 라운드에서는 그 스테이지의 보너스를 바로 준다 */
export function applyGalaxyRound(m: MatchCtx, p: PlayerState): void {
  const give = (...grants: Grant[]) => reward(m, p, getGalaxyDef(m.galaxyId).nameKo, grants);
  const at = `${m.stage}-${m.round}`;
  const stageStart = m.stage >= 2 && m.round === 1;
  switch (m.galaxyId) {
    case "galaxy-gold-subscription":
      if (stageStart) give(gold(7));
      break;
    case "galaxy-reroll-subscription":
      if (stageStart) give(reroll(5));
      break;
    case "galaxy-gwens-gifts":
      if (at === "2-1" || at === "3-1") give(comp(), gold(3));
      break;
    case "galaxy-star-attraction":
      // "고밸류 챔피언": 3-1에는 4단계, 4-1에는 5단계로 정했다
      if (at === "3-1") give(cost(4), xp(6));
      if (at === "4-1") give(cost(5), xp(6));
      break;
    case "galaxy-beat-drop":
      if (stageStart) give(chance(0.5) ? comp() : gold(4));
      break;
    case "galaxy-golden-finale":
      if (at === "4-2") give(gold(8));
      break;
    case "galaxy-superstar":
      p.traitState.galaxyRounds = (p.traitState.galaxyRounds ?? 0) + 1;
      if (p.traitState.galaxyRounds % 3 === 0) give(xp(4), reroll(1));
      break;
    default:
  }
}

export type AugmentStage = "2-1" | "3-2" | "4-2";
export const augmentStageOf = (stage: number, round: number): AugmentStage | null => {
  const key = `${stage}-${round}`;
  return key === "2-1" || key === "3-2" || key === "4-2" ? key : null;
};

/** 이번 증강 라운드의 등급(모두 같은 등급을 받는다) */
export function rollAugmentTier(galaxyId: string, stage: AugmentStage): AugmentTier {
  switch (galaxyId) {
    case "galaxy-prismatic-party": return "prismatic";
    case "galaxy-golden-gala": return "gold";
    case "galaxy-augment-crescendo": return stage === "2-1" ? "silver" : stage === "3-2" ? "gold" : "prismatic";
    case "galaxy-prismatic-opener": if (stage === "2-1") return "prismatic"; break;
    case "galaxy-prismatic-finale": if (stage === "4-2") return "prismatic"; break;
    case "galaxy-golden-prelude": if (stage === "2-1") return "gold"; break;
    case "galaxy-golden-finale": if (stage === "4-2") return "gold"; break;
    default:
  }
  const r = rnd();
  const prismatic = 0.18 + (galaxyId === "galaxy-prismatic-tour" ? 0.22 : 0);
  return r < prismatic ? "prismatic" : r < 0.72 ? "gold" : "silver";
}

