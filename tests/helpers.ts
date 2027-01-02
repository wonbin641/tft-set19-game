import { createCombatRuntime, stepCombat, type CombatRuntime, type RuntimeUnit } from "@/game/combat";
import { addStats } from "@/game/combat/stats";
import type { MatchCtx } from "@/game/match/context";
import { newPlayer } from "@/game/match/flow";
import { createInitialPool } from "@/game/match/roster";
import type { OwnedUnit, PlayerState, StarLevel } from "@/game/types";

let serial = 0;

/** 보드(row 0..3, col 0..6)에 놓인 기물 하나 */
export function onBoard(defId: string, row = 0, col = 3, star: StarLevel = 1, items: string[] = []): OwnedUnit {
  return { uid: `t${++serial}`, defId, star, items, boardPos: { row, col }, benchSlot: null };
}

export function onBench(defId: string, slot = 0, star: StarLevel = 1, items: string[] = []): OwnedUnit {
  return { uid: `t${++serial}`, defId, star, items, boardPos: null, benchSlot: slot };
}

export interface FightSetup {
  ally: OwnedUnit[];
  enemy?: OwnedUnit[];
  seed?: number;
  stage?: number;
  allyAugments?: string[];
}

export function startFight({ ally, enemy, seed = 7, stage = 4, allyAugments }: FightSetup): CombatRuntime {
  return createCombatRuntime({
    allyBoardUnits: ally,
    enemyBoardUnits: enemy ?? [onBoard("DA_Braum19", 0, 3)],
    allyAugments,
    opponentId: "test",
    opponentName: "test",
    stage,
    seed,
    silent: true,
  });
}

export const teamOf = (rt: CombatRuntime, team: "ally" | "enemy"): RuntimeUnit[] =>
  rt.internalUnits.filter((u) => u.team === team);

/** 때리지도, 스킬을 쓰지도, 죽지도 않는 허수아비로 바꾼다 */
export function makeTarget(u: RuntimeUnit, hp = 1_000_000): RuntimeUnit {
  addStats(u, { hp });
  u.hp = u.maxHp;
  u.noBasicAttack = true;
  u.noMana = true;
  return u;
}

/** 초당 fps 장면으로 seconds 초 동안 진행한다 */
export function run(rt: CombatRuntime, seconds: number, fps = 60, onFrame?: () => void): void {
  const frames = Math.round(seconds * fps);
  for (let i = 0; i < frames && !rt.finished; i++) {
    stepCombat(rt, 1 / fps);
    onFrame?.();
  }
}

export function makePlayer(over: Partial<PlayerState> = {}): PlayerState {
  return newPlayer({
    id: `p${++serial}`, name: "시험", isHuman: false, avatarColor: "#fff", avatarEmoji: "🙂", ...over,
  });
}

export function makeMatch(players: PlayerState[], over: Partial<MatchCtx> = {}): MatchCtx {
  return {
    galaxyId: "galaxy-prismatic-tour", stage: 3, round: 2, players, pool: createInitialPool(),
    notify: () => {}, sound: () => {}, ...over,
  };
}
