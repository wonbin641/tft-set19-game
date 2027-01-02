import { countSurvivors, createCombatRuntime, type CombatRuntime } from "../combat";
import { spawnAuthenticPveWave } from "../monsters";
import type { AugmentDef, AugmentTier, CombatContext, OwnedUnit, PlayerState, RoundKind } from "../types";
import {
  type FightResult, offeredAugments, runFightHooks, runIncomeHooks, runPvpRoundHooks, runRoundHooks, runStageHooks,
  takeAugment,
} from "./augmentRules";
import { type BrainOf, pickAugmentForBot } from "./bots";
import { alivePlayers, appendDecisionLog, type MatchCtx, tell } from "./context";
import { augValue, baseIncome, has, interestFor, setAugValue, stageBaseDamage, streakGold } from "./economy";
import { type AugmentStage, applyGalaxyRound, applyGalaxyStart } from "./galaxyRules";
import { addXp, changePlayerHp, tickTimers } from "./grants";
import { openOrb, pveLootOrbs } from "./loot";
import { pick, sample, shuffle } from "./random";
import { fillBoardFromBench, fitBoardToTeamSize, flushPendingUnits, resolveStarUps, returnUnitCopiesToPool, starUpNotice } from "./roster";
import { applyReport, offerTraitChoices, runTraitRewards, syncTraitState } from "./traitRewards";

export function getRoundKind(stage: number, round: number): RoundKind {
  if (stage === 1) return "pve";
  if (round === 4) return "carousel";
  if (round === 7) return "pve";
  return "pvp";
}

export function nextRoundOf(stage: number, round: number): { stage: number; round: number } {
  const last = stage === 1 ? 4 : 7;
  return round >= last ? { stage: stage + 1, round: 1 } : { stage, round: round + 1 };
}

/** 경기를 시작할 때의 플레이어 */
export function newPlayer(info: Pick<PlayerState, "id" | "name" | "isHuman" | "avatarColor" | "avatarEmoji"> & Partial<PlayerState>): PlayerState {
  return {
    hp: 100, maxHp: 100, gold: 2, level: 2, xp: 0, streak: 0, units: [], itemBench: [], augments: [],
    eliminatedRank: null, heartsteelHearts: 0, freeRerolls: 0, augState: {}, traitState: {}, timers: [],
    pendingChoices: [], pendingUnits: [], decisionLog: [],
    ...info,
  };
}

export function startMatch(m: MatchCtx): void {
  for (const p of m.players) applyGalaxyStart(m, p);
}

// ------------------------------------------------------------ 증강

/** 이 사람에게 보여 줄 증강 3개. 대출·증강된 힘이 있으면 등급이 한 칸 달라진다 */
export function rollAugmentsFor(p: PlayerState, stage: AugmentStage, tier: AugmentTier, exclude: string[] = [], count = 3): AugmentDef[] {
  const order: AugmentTier[] = ["silver", "gold", "prismatic"];
  const shift = augValue(p, "next", "tier");
  const own = order[Math.min(2, Math.max(0, order.indexOf(tier) + shift))];
  const skip = new Set([...p.augments, ...exclude].map((x) => x.toLowerCase()));
  const list = offeredAugments(!p.isHuman).filter((a) => a.tier === own && !skip.has(a.id.toLowerCase()));
  const here = list.filter((a) => a.stages.includes(stage));
  return sample(here.length >= count ? here : list, count);
}

export function chooseAugment(m: MatchCtx, p: PlayerState, aug: AugmentDef): void {
  setAugValue(p, "next", "tier", 0);
  takeAugment(m, p, aug.id);
}

/** 봇 모두가 증강을 고른다 */
export function botsChooseAugments(m: MatchCtx, stage: AugmentStage, tier: AugmentTier, brainOf: BrainOf): void {
  for (const p of alivePlayers(m)) {
    if (p.isHuman) continue;
    const choices = rollAugmentsFor(p, stage, tier);
    if (choices.length === 0) continue;
    const chosen = pickAugmentForBot(p, choices, brainOf(p));
    appendDecisionLog(p, `[${stage}] ✦ 증강 선택: [${chosen.nameKo}]`);
    chooseAugment(m, p, chosen);
  }
}

// ------------------------------------------------------------ 전투 준비와 대진

export interface Fight {
  id: string;
  homeId: string;
  /** 상대. 유령이면 본인은 피해와 보상을 받지 않는다 */
  awayId: string | null;
  isGhost: boolean;
  isPve: boolean;
  rt: CombatRuntime;
}

/** 준비 시간이 끝났을 때: 자리 정리와 빈자리 채우기 */
export function lockBoards(m: MatchCtx): void {
  for (const p of alivePlayers(m)) {
    flushPendingUnits(m, p);
    const moved = fitBoardToTeamSize(m, p);
    if (moved.length > 0 && p.isHuman) m.notify(`팀 규모를 넘긴 챔피언 ${moved.length}명을 대기석으로 내렸습니다.`, "red");
    fillBoardFromBench(p);
    syncTraitState(p);
  }
}

export function combatContext(p: PlayerState): CombatContext {
  return {
    level: p.level, gold: p.gold, playerHp: p.hp, augments: p.augments.map((a) => a.toLowerCase()),
    augState: p.augState, traitState: p.traitState,
  };
}

const boardOf = (p: PlayerState): OwnedUnit[] => p.units.filter((u) => u.boardPos !== null);

/** 최근에 만난 상대를 피해 짝을 짓는다. 홀수면 한 사람은 다른 사람의 유령과 싸운다 */
export function makePairings(alive: PlayerState[], lastOpponent: Record<string, string>): [PlayerState, PlayerState, boolean][] {
  let best: [PlayerState, PlayerState, boolean][] = [];
  let bestRepeats = Infinity;
  for (let t = 0; t < 12 && bestRepeats > 0; t++) {
    const order = shuffle(alive);
    const pairs: [PlayerState, PlayerState, boolean][] = [];
    for (let i = 0; i < order.length; i += 2) {
      const a = order[i];
      const b = order[i + 1];
      if (b) pairs.push([a, b, false]);
      else {
        const others = alive.filter((x) => x.id !== a.id);
        const fresh = others.filter((x) => x.id !== lastOpponent[a.id]);
        if (others.length > 0) pairs.push([a, pick(fresh.length > 0 ? fresh : others), true]);
      }
    }
    const repeats = pairs.filter(([a, b, ghost]) => lastOpponent[a.id] === b.id || (!ghost && lastOpponent[b.id] === a.id)).length;
    if (repeats < bestRepeats) {
      best = pairs;
      bestRepeats = repeats;
    }
  }
  return best;
}

export interface FightOptions {
  silent?: boolean;
  /** 이 사람의 전투만 소리를 낸다 */
  audioPlayerId?: string;
  seed?: () => number;
}

/** 이번 라운드의 모든 전투를 만든다 */
export function createFights(m: MatchCtx, lastOpponent: Record<string, string>, opts: FightOptions = {}): Fight[] {
  const alive = alivePlayers(m);
  const mute = (...ids: (string | null)[]) => opts.audioPlayerId !== undefined && !ids.includes(opts.audioPlayerId);
  const common = () => ({ stage: m.stage, silent: opts.silent, ...(opts.seed ? { seed: opts.seed() } : {}) });
  if (getRoundKind(m.stage, m.round) === "pve") {
    return alive.map((p) => {
      const wave = spawnAuthenticPveWave(m.stage, m.round, m.galaxyId === "galaxy-scuttle-party");
      return {
        id: `pve_${p.id}`, homeId: p.id, awayId: null, isGhost: false, isPve: true,
        rt: createCombatRuntime({
          allyBoardUnits: boardOf(p), enemyBoardUnits: wave.units, allyContext: combatContext(p),
          opponentId: "pve", opponentName: wave.titleKo, isPve: true, muteAudio: mute(p.id), ...common(),
        }),
      };
    });
  }
  return makePairings(alive, lastOpponent).map(([a, b, isGhost], i) => {
    // 사람은 화면에서 늘 아래쪽(홈)에 둔다
    const [home, away] = !isGhost && b.isHuman ? [b, a] : [a, b];
    lastOpponent[home.id] = away.id;
    if (!isGhost) lastOpponent[away.id] = home.id;
    return {
      id: `pvp_${i}`, homeId: home.id, awayId: away.id, isGhost, isPve: false,
      rt: createCombatRuntime({
        allyBoardUnits: boardOf(home), enemyBoardUnits: boardOf(away),
        allyContext: combatContext(home), enemyContext: combatContext(away),
        opponentId: away.id,
        opponentName: isGhost ? `👻 ${away.name} (유령)` : `${away.avatarEmoji} ${away.name}`,
        isPve: false, muteAudio: mute(home.id, isGhost ? null : away.id), ...common(),
      }),
    };
  });
}

// ------------------------------------------------------------ 정산

export interface SettleResult {
  /** 사람이 주울 전리품 구 */
  humanOrbs: ReturnType<typeof pveLootOrbs>;
  /** 이번 라운드에 탈락한 사람(낮은 순위부터) */
  eliminated: PlayerState[];
  /** 사람 플레이어의 승패 */
  humanOutcome: "win" | "loss" | "draw" | null;
}

/** 살아남은 챔피언 1명마다 플레이어에게 주는 피해 */
const DAMAGE_PER_SURVIVOR = 2;

/** 끝난 전투들의 결과를 플레이어에게 반영하고 탈락 순위를 정한다 */
export function settleFights(m: MatchCtx, fights: Fight[]): SettleResult {
  const hpBefore = new Map(m.players.map((p) => [p.id, p.hp]));
  const byId = new Map(m.players.map((p) => [p.id, p]));
  const out: SettleResult = { humanOrbs: [], eliminated: [], humanOutcome: null };

  for (const f of fights) {
    const home = byId.get(f.homeId);
    if (!home) continue;
    if (f.isPve) {
      settlePve(m, home, f.rt, out);
      continue;
    }
    const away = f.awayId ? byId.get(f.awayId) ?? null : null;
    if (!away) continue;
    const sides = f.isGhost ? ([["ally", home, away]] as const) : ([["ally", home, away], ["enemy", away, home]] as const);
    const dealt = { ally: 0, enemy: 0 };
    for (const [side, , foe] of sides) {
      if (f.rt.winner !== side) continue;
      const dmg = stageBaseDamage(m.stage) + countSurvivors(f.rt, side) * DAMAGE_PER_SURVIVOR;
      dealt[side] = f.isGhost ? 0 : dmg * (has(foe, "da_cursedcrown") ? 2 : 1);
    }
    for (const [side, me, foe] of sides) {
      const won = f.rt.winner === side;
      const lost = f.rt.winner !== null && f.rt.winner !== "draw" && !won;
      const taken = lost
        ? f.isGhost
          ? (stageBaseDamage(m.stage) + countSurvivors(f.rt, "enemy") * DAMAGE_PER_SURVIVOR) * (has(me, "da_cursedcrown") ? 2 : 1)
          : dealt[side === "ally" ? "enemy" : "ally"]
        : won ? 0 : stageBaseDamage(m.stage);
      settleSide(m, me, {
        won, lost, isPve: false, opponent: f.isGhost ? null : foe, opponentHp: hpBefore.get(foe.id) ?? 0,
        survivors: countSurvivors(f.rt, side), damageToPlayer: dealt[side], report: f.rt.teams[side].report,
        fielded: boardOf(me).map((u) => u.uid), traits: f.rt.teams[side].traits,
      }, taken, f.isGhost ? `${foe.name}(유령)` : foe.name);
      if (me.isHuman) out.humanOutcome = won ? "win" : lost ? "loss" : "draw";
    }
  }
  out.eliminated = rankEliminated(m, hpBefore);
  return out;
}

function settleSide(m: MatchCtx, p: PlayerState, r: FightResult, taken: number, foeName: string): void {
  if (taken > 0) changePlayerHp(p, -taken);
  const step = has(p, "da_quickstreaks") ? 2 : 1;
  if (r.won) {
    p.gold += 1;
    p.streak = p.streak > 0 ? p.streak + step : step;
  } else if (r.lost) {
    p.streak = p.streak < 0 ? p.streak - step : -step;
  }
  const text = r.won
    ? `전투 승리! ${foeName}에게 피해 ${r.damageToPlayer}, +1골드`
    : r.lost ? `전투 패배: ${foeName}에게 체력 ${taken}을(를) 잃었습니다` : `무승부: 양쪽 모두 체력 ${taken}을(를) 잃었습니다`;
  tell(m, p, text, r.won ? "green" : "red");
  applyReport(m, p, r);
  runTraitRewards(m, p, r);
  runFightHooks(m, p, r);
  tickTimers(m, p, "pvp");
}

function settlePve(m: MatchCtx, p: PlayerState, rt: CombatRuntime, out: SettleResult): void {
  const won = rt.winner === "ally";
  const orbs = pveLootOrbs(m).slice(0, won ? undefined : 1);
  if (!won) {
    const loss = 2 + rt.internalUnits.filter((u) => u.alive && u.team === "enemy").length * 2;
    changePlayerHp(p, -loss);
    tell(m, p, `몬스터에게 졌습니다 (체력 -${loss})`, "red");
  } else {
    tell(m, p, "몬스터를 모두 잡았습니다!", "green");
  }
  const r: FightResult = {
    won, lost: !won, isPve: true, opponent: null, opponentHp: 0, survivors: countSurvivors(rt, "ally"), damageToPlayer: 0,
    report: rt.teams.ally.report, fielded: boardOf(p).map((u) => u.uid), traits: rt.teams.ally.traits,
  };
  applyReport(m, p, r);
  runTraitRewards(m, p, r);
  runFightHooks(m, p, r);
  if (p.isHuman) {
    out.humanOrbs = orbs;
    out.humanOutcome = won ? "win" : "loss";
  } else {
    for (const o of orbs) openOrb(m, p, o);
  }
}

const cloneUnits = (units: OwnedUnit[]): OwnedUnit[] =>
  units.map((u) => ({ ...u, items: [...u.items], boardPos: u.boardPos ? { ...u.boardPos } : null }));

/** 마지막 모습을 남긴다(결과 화면과 학습 기록용) */
export function snapshotFinal(m: Pick<MatchCtx, "stage" | "round">, p: PlayerState, rank: number, note = ""): void {
  p.eliminatedRank = rank;
  p.eliminatedStage = `${m.stage}-${m.round}${note}`;
  p.finalUnitsSnapshot = cloneUnits(p.units);
  p.finalItemBenchSnapshot = [...p.itemBench];
}

/**
 * 같은 라운드에 함께 탈락한 사람들의 순위.
 * 남은 체력(0 아래로 내려간 값)이 낮을수록, 같으면 이 라운드 전의 체력이 낮을수록 낮은 순위다.
 */
export function compareEliminated(
  a: { hp: number; before: number },
  b: { hp: number; before: number },
): number {
  return a.hp - b.hp || a.before - b.before;
}

function rankEliminated(m: MatchCtx, hpBefore: ReadonlyMap<string, number>): PlayerState[] {
  const info = (p: PlayerState) => ({ hp: p.hp, before: hpBefore.get(p.id) ?? 0 });
  const dead = shuffle(alivePlayers(m).filter((p) => p.hp <= 0)).sort((a, b) => compareEliminated(info(a), info(b)));
  for (const p of dead) {
    const rank = alivePlayers(m).length;
    snapshotFinal(m, p, rank, rank === 1 ? " (우승)" : "");
    for (const u of p.units) returnUnitCopiesToPool(u, m.pool);
    p.units = [];
    p.pendingChoices = [];
    p.hp = 0;
    appendDecisionLog(p, `[${m.stage}-${m.round}] 💀 최종 ${rank}위`);
  }
  return dead;
}

/** 남은 사람의 순위를 체력 순으로 정하고 경기를 끝낸다 */
export function finishMatch(m: MatchCtx): void {
  const left = alivePlayers(m).sort((a, b) => b.hp - a.hp);
  left.forEach((p, i) => snapshotFinal(m, p, i + 1, i === 0 ? " (우승)" : ""));
}

// ------------------------------------------------------------ 라운드 사이

/** 방금 끝난 라운드의 수입 */
function payIncome(m: MatchCtx, p: PlayerState): void {
  const interest = interestFor(p);
  p.gold += baseIncome(m.stage, m.round) + interest + streakGold(p.streak);
  runIncomeHooks(m, p, interest);
  addXp(m, p, 2);
}

/** 라운드를 마치고 다음 라운드의 준비 시간으로 넘어간다 */
export function advanceRound(m: MatchCtx): void {
  const wasCarousel = getRoundKind(m.stage, m.round) === "carousel";
  const alive = alivePlayers(m);
  for (const p of alive) payIncome(m, p);
  Object.assign(m, nextRoundOf(m.stage, m.round));
  const stageStart = m.round === 1;
  const pvp = getRoundKind(m.stage, m.round) === "pvp";
  for (const p of alive) {
    p.traitState.boughtLastRound = p.traitState.boughtThisRound ?? 0;
    p.traitState.boughtThisRound = 0;
    if (!wasCarousel) tickTimers(m, p, "round");
    applyGalaxyRound(m, p);
    if (stageStart) {
      tickTimers(m, p, "stage");
      runStageHooks(m, p);
    }
    runRoundHooks(m, p);
    if (pvp) runPvpRoundHooks(m, p);
    // 전투 중에 산 챔피언과 전장의 챔피언을 여기서 합친다
    resolveStarUps(p, false, starUpNotice(m, p));
    flushPendingUnits(m, p);
    offerTraitChoices(m, p);
  }
}

