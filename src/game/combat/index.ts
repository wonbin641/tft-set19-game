import type { CombatContext, CombatTeamReport, OwnedUnit } from "../types";
import { createCombatRuntime } from "./build";
import { tickVisuals } from "./fx";
import { fixedStep } from "./step";
import { COMBAT_STEP, type CombatRuntime, type RuntimeUnit, type Team } from "./types";

export type { CombatRuntime, RuntimeUnit } from "./types";
export { createCombatRuntime, seededRandom, type CreateCombatOptions } from "./build";
export { isAugmentCombatImplemented, UNLOCKABLE_CHAMPIONS } from "./augmentEffects";
export { hasItemEffect } from "./itemEffects";
export { IMPLEMENTED_TRAITS } from "./traitEffects";
export { COMBAT_LIMIT, COMBAT_STEP, OVERTIME_AT } from "./types";

/**
 * 화면이 알려 준 시간(dt)만큼 전투를 진행한다.
 * 안에서는 언제나 1/60초 간격으로만 계산하므로 주사율·배속이 달라도 결과가 같다.
 */
export function stepCombat(rt: CombatRuntime, dt: number): void {
  if (rt.finished || !(dt > 0)) return;
  rt.acc += Math.min(dt, 1);
  while (rt.acc >= COMBAT_STEP - 1e-9 && !rt.finished) {
    rt.acc -= COMBAT_STEP;
    fixedStep(rt);
  }
  tickVisuals(rt, dt);
}

/** 플레이어 피해를 주는 생존 챔피언 수(소환물과 훈련 봇 제외) */
export function countSurvivors(rt: CombatRuntime, team: Team): number {
  return survivorsOf(rt, team).length;
}

export function survivorsOf(rt: CombatRuntime, team: Team): RuntimeUnit[] {
  return rt.internalUnits.filter((u) => u.alive && u.team === team && !u.isSummon && !u.isDummy);
}

export interface HeadlessResult {
  winner: "ally" | "enemy" | "draw";
  survivingWinners: number;
  survivors: { ally: number; enemy: number };
  elapsed: number;
  reports: { ally: CombatTeamReport; enemy: CombatTeamReport };
}

export interface HeadlessOptions {
  isPve?: boolean;
  seed?: number;
  allyContext?: Partial<CombatContext>;
  enemyContext?: Partial<CombatContext>;
}

/** 화면 없이 전투 한 판을 끝까지 진행한다 */
export function simulateHeadlessCombat(
  allyUnits: OwnedUnit[],
  enemyUnits: OwnedUnit[],
  stage = 3,
  allyAugments: string[] = [],
  enemyAugments: string[] = [],
  opts: HeadlessOptions = {},
): HeadlessResult {
  const rt = createCombatRuntime({
    allyBoardUnits: allyUnits,
    enemyBoardUnits: enemyUnits,
    allyAugments,
    enemyAugments,
    allyContext: opts.allyContext,
    enemyContext: opts.enemyContext,
    opponentId: "headless",
    opponentName: "headless",
    stage,
    isPve: opts.isPve,
    silent: true,
    seed: opts.seed,
  });
  while (!rt.finished) fixedStep(rt);
  const ally = countSurvivors(rt, "ally");
  const enemy = countSurvivors(rt, "enemy");
  const winner = rt.winner ?? "draw";
  return {
    winner,
    survivingWinners: winner === "ally" ? ally : winner === "enemy" ? enemy : 0,
    survivors: { ally, enemy },
    elapsed: rt.elapsed,
    reports: { ally: rt.teams.ally.report, enemy: rt.teams.enemy.report },
  };
}
