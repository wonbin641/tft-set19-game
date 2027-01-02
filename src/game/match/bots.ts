import { getChampionDef } from "../champions";
import { BENCH_SLOTS } from "../hex";
import { canEquipItem, DUPLICATOR_ID, DUPLICATOR_LESSER_ID, DUPLICATOR_SMALL_ID, getCraftedItemForComponents, getItemDef, MASTERWORK_ID } from "../items";
import { BOOST_DATA } from "../itemData";
import { autoPositionBoardUnits, getMetaCompBySlug, META_COMPS, type MetaCompDef } from "../metaComps";
import { recommendedItemsFor } from "../recommend";
import { getBoardTraitHexes, resolveBoardTraits, managerHexes } from "../traits";
import type { AugmentDef, OwnedUnit, PlayerState } from "../types";
import { isLockedToBoard, isShopClosed } from "./augmentRules";
import { appendDecisionLog, type MatchCtx } from "./context";
import { getMaxTeamSize, has, slotsOf, xpBuyCost } from "./economy";
import { applyItemToUnit } from "./equip";
import { chance, rnd } from "./random";
import { drawFromPoolByLevel, flushPendingUnits, returnToPool, unitWorth } from "./roster";
import { buyChampion, buyXp, craftOnBench, payReroll, REROLL_COST, sellChampion, SHOP_SIZE } from "./shop";
import { setTrueDamageSide } from "./traitRewards";

export interface BotPolicy {
  econGreed: number;
  levelAggression: number;
  rollDiscipline: number;
  slamReadiness: number;
  flexPivot: number;
  positioningCare: number;
}
export const DEFAULT_POLICY: BotPolicy = {
  econGreed: 0.62, levelAggression: 0.6, rollDiscipline: 0.6, slamReadiness: 0.75, flexPivot: 0.65, positioningCare: 0.7,
};

/** 봇 한 명의 판단 근거(학습 기록에서 만든다) */
export interface BotBrain {
  policy: BotPolicy;
  /** 증강 정의 id → 학습한 기대 보상 */
  augmentQ: Record<string, number>;
  /** 겹치지 않는 덱을 다시 고른다 */
  chooseComp: (galaxyId: string, takenSlugs: string[]) => MetaCompDef;
  summary?: (p: PlayerState, stage: number, round: number) => string;
}
export type BrainOf = (p: PlayerState) => BotBrain | undefined;

const compOf = (p: PlayerState): MetaCompDef => getMetaCompBySlug(p.aiCompSlug ?? "") ?? META_COMPS[0];

/** 봇이 모으고 싶어 하는 챔피언 */
export function desiredUnits(p: PlayerState, stage: number): Set<string> {
  const comp = compOf(p);
  return new Set([...comp.endBoard, ...(stage <= 2 ? comp.openerUnits : [])]);
}

/** 학습한 값과 목표 덱의 특성을 합쳐 증강을 고른다 */
export function pickAugmentForBot(p: PlayerState, choices: AugmentDef[], brain?: BotBrain): AugmentDef {
  const traits = new Set(compOf(p).endBoard.flatMap((id) => getChampionDef(id)?.traitsEn ?? []));
  const policy = brain?.policy ?? DEFAULT_POLICY;
  const score = (a: AugmentDef): number => {
    let s = brain?.augmentQ[a.id] ?? 0;
    if (a.grantedTraitEn && traits.has(a.grantedTraitEn)) s += 0.42;
    if ((a.effectKind === "econ_gold" || a.effectKind === "econ_xp") && policy.econGreed >= 0.7) s += 0.16;
    if (a.effectKind === "free_rerolls" && policy.rollDiscipline >= 0.7) s += 0.2;
    return s + (rnd() - 0.5) * 0.08;
  };
  return choices.map((a) => [score(a), a] as const).sort((x, y) => y[0] - x[0])[0][1];
}

const TARGET_LEVEL: Record<string, number[]> = {
  "reroll-1": [2, 4, 5, 6, 7, 8, 9],
  "reroll-2": [2, 4, 6, 7, 8, 8, 9],
  "reroll-3": [2, 4, 6, 7, 8, 9, 9],
  fast: [2, 4, 6, 8, 8, 9, 10],
};

/** 봇의 준비 시간: 덱 바꾸기 → 레벨 → 상점 → 배치 → 아이템 */
export function runBotTurn(m: MatchCtx, p: PlayerState, brain?: BotBrain): void {
  if (p.eliminatedRank !== null) return;
  const policy = brain?.policy ?? DEFAULT_POLICY;
  const log = (text: string) => appendDecisionLog(p, `[${m.stage}-${m.round}] ${text}`);

  pivotIfContested(m, p, brain, log);
  const comp = compOf(p);
  const desired = desiredUnits(p, m.stage);
  const interestFloor =
    p.hp <= 26 || m.stage >= 6 || m.stage === 1 ? 0 : Math.min(40, Math.round(policy.econGreed * 4.2) * 10);

  const table = TARGET_LEVEL[comp.style] ?? TARGET_LEVEL.fast;
  const bias = m.stage >= 3 ? Math.round((policy.levelAggression - 0.55) * 1.6) : 0;
  const target = Math.min(10, Math.max(2, table[Math.min(6, m.stage - 1)] + bias));
  const before = p.level;
  while (p.level < target && p.gold >= (p.hp <= 28 ? 0 : interestFloor) + xpBuyCost(p, m.galaxyId)) {
    if (buyXp(m, p) !== "ok") break;
  }
  if (p.level > before) log(`⬆ Lv.${p.level} 레벨업 (이자선 ${interestFloor}골드, 남은 ${p.gold}골드)`);

  rollForUnits(m, p, comp, desired, policy, interestFloor);
  flushPendingUnits(m, p);
  arrangeBoard(m, p, comp, desired, policy);
  // True Damage: 연패 중이면 지면서 블링을 모으는 B면으로
  setTrueDamageSide(p, p.streak <= -3 && p.hp > 40);
  handleItems(m, p, comp, policy, log);

  if (brain?.summary && (!p.decisionLog?.length || m.round === 1)) {
    appendDecisionLog(p, brain.summary(p, m.stage, m.round));
  }
}

function pivotIfContested(m: MatchCtx, p: PlayerState, brain: BotBrain | undefined, log: (t: string) => void): void {
  const at = `${m.stage}-${m.round}`;
  if (!brain || !["2-2", "2-5", "3-1"].includes(at)) return;
  const others = m.players.filter((x) => x.id !== p.id && x.eliminatedRank === null && x.aiCompSlug);
  const same = others.filter((x) => x.aiCompSlug === p.aiCompSlug).length;
  if (same === 0 || !chance(brain.policy.flexPivot * (same >= 2 ? 0.95 : 0.48))) return;
  const next = brain.chooseComp(m.galaxyId, others.map((x) => x.aiCompSlug!));
  if (next.slug === p.aiCompSlug) return;
  p.aiCompSlug = next.slug;
  p.aiCompNameKo = next.nameKo;
  log(`🔄 같은 덱 ${same}명 확인 → [${next.nameKo}]로 변경`);
}

function rollForUnits(
  m: MatchCtx, p: PlayerState, comp: MetaCompDef, desired: ReadonlySet<string>, policy: BotPolicy, floor: number,
): void {
  if (isShopClosed(p)) return;
  // 이자가 더 늘지 않는 50골드를 넘긴 만큼은 아끼지 않고 더 돌린다
  const spare = Math.max(0, Math.floor((p.gold - 50) / 3));
  const rerolls = Math.max(1, Math.round(1 + policy.rollDiscipline * (m.stage >= 3 ? 4.8 : 2.2))) + spare;
  const wantsThreeStar = (id: string) =>
    comp.carries.includes(id) && (comp.style.startsWith("reroll") || policy.rollDiscipline >= 0.78);
  const wants = (id: string): boolean => {
    const def = getChampionDef(id);
    if (!def) return false;
    const own = p.units.filter((u) => u.defId === id);
    if (own.some((u) => u.star === 3)) return false;
    if (own.some((u) => u.star === 2) && !wantsThreeStar(id)) return false;
    return desired.has(id) || (p.units.length < p.level && def.cost <= 2 && m.stage <= 2);
  };

  // 라운드가 바뀌며 공짜로 채워진 상점 1번 + 새로고침
  for (let i = 0; i <= rerolls + 30; i++) {
    for (let s = 0; s < SHOP_SIZE; s++) {
      const id = drawFromPoolByLevel(p.level, m.pool);
      if (!id) continue;
      if (!wants(id) || typeof buyChampion(m, p, id) === "string") returnToPool(m.pool, id, 1);
    }
    if (p.freeRerolls === 0 && (i >= rerolls || p.gold < floor + REROLL_COST)) return;
    if (!payReroll(m, p)) return;
  }
}

function arrangeBoard(
  m: MatchCtx, p: PlayerState, comp: MetaCompDef, desired: ReadonlySet<string>, policy: BotPolicy,
): void {
  const value = (u: OwnedUnit) =>
    (isLockedToBoard(p, u) ? 1000 : 0) + (desired.has(u.defId) ? 100 : 0) + u.star * 25 +
    (getChampionDef(u.defId)?.cost ?? 1) * 5 + u.items.length * 8;
  const dummies = p.units.filter((u) => u.isDummy);
  const sorted = p.units.filter((u) => !u.isDummy).sort((a, b) => value(b) - value(a));
  const board: OwnedUnit[] = [];
  let used = 0;
  const limit = getMaxTeamSize(p);
  for (const u of sorted) {
    if (used + slotsOf(p, u) > limit) continue;
    used += slotsOf(p, u);
    board.push(u);
  }
  const bench = sorted.filter((u) => !board.includes(u));
  for (const u of [...board, ...dummies]) u.boardPos = null;
  autoPositionBoardUnits([...board, ...dummies], comp);
  if (policy.positioningCare >= 0.65) useTraitHexes(p, board, comp);

  bench.forEach((u, i) => {
    u.boardPos = null;
    u.benchSlot = i;
  });
  // 대기석을 넘긴 기물은 값어치가 낮은 것부터 판다
  for (const u of [...bench].sort((a, b) => unitWorth(a) - unitWorth(b)).slice(0, Math.max(0, bench.length - BENCH_SLOTS))) {
    sellChampion(m, p, u.uid);
  }
  p.units.filter((u) => !u.boardPos).forEach((u, i) => (u.benchSlot = i));
}

/** 매니저 칸과 악기 옆 칸에 주력 챔피언을 놓는다 */
function useTraitHexes(p: PlayerState, board: OwnedUnit[], comp: MetaCompDef): void {
  const opts = { traitState: p.traitState, augments: p.augments };
  const special = managerHexes(resolveBoardTraits(board, opts).summaries, p.augments);
  const hexes = special.length > 0 ? special : has(p, "da_itsmebaby") ? [{ row: 3, col: 6 }] : [];
  if (hexes.length === 0 && getBoardTraitHexes(board, opts).length === 0) return;
  const carries = board
    .filter((u) => comp.carries.includes(u.defId) && (getChampionDef(u.defId)?.range ?? 1) >= 3)
    .sort((a, b) => unitWorth(b) - unitWorth(a));
  hexes.forEach((h, i) => {
    const carry = carries[i];
    if (!carry) return;
    const there = board.find((u) => u !== carry && u.boardPos?.row === h.row && u.boardPos.col === h.col);
    if (there) there.boardPos = carry.boardPos;
    carry.boardPos = { ...h };
  });
}

/** 조합 아이템을 완성하고 규칙에 맞게 장착하며, 소모품을 쓴다 */
function handleItems(m: MatchCtx, p: PlayerState, comp: MetaCompDef, policy: BotPolicy, log: (t: string) => void): void {
  const board = p.units.filter((u) => u.boardPos && !u.isDummy);
  const order = [
    ...board.filter((u) => comp.carries.includes(u.defId)),
    ...board.filter((u) => comp.frontline.includes(u.defId)),
    ...board,
  ].filter((u, i, all) => all.indexOf(u) === i);
  const canWear = (u: OwnedUnit, id: string) => canEquipItem(u.items, getChampionDef(u.defId)?.traitsEn ?? [], id);
  const wearer = (id: string): OwnedUnit | undefined => {
    const free = order.filter((u) => canWear(u, id));
    return free.find((u) => recommendedItemsFor(getChampionDef(u.defId)!).slice(0, 5).includes(id)) ?? free[0];
  };
  const comps = () => p.itemBench.map((id, i) => ({ id, i })).filter((x) => getItemDef(x.id)?.category === "component");

  const slam = m.stage >= 4 || p.hp <= 34 || comps().length >= 4 || chance(policy.slamReadiness);
  while (slam) {
    const list = comps();
    // 누군가 바로 낄 수 있는 조합 중에서, 추천 아이템이 되는 것을 먼저 만든다
    const pairs = list.flatMap((a, x) => list.slice(x + 1).flatMap((b) => {
      const made = getCraftedItemForComponents(a.id, b.id);
      const who = made && wearer(made.id);
      if (!made || !who) return [];
      const good = recommendedItemsFor(getChampionDef(who.defId)!).slice(0, 5).includes(made.id);
      return [{ a, b, made, good }];
    }));
    const best = pairs.find((x) => x.good) ?? pairs[0];
    if (!best) break;
    craftOnBench(m, p, best.a.i, best.b.i);
    log(`🔨 [${best.made.nameKo}] 조합`);
    equipFromBench(m, p, best.made.id, wearer(best.made.id));
  }

  for (const id of [...p.itemBench]) {
    const def = getItemDef(id);
    if (!def || def.category === "component") continue;
    if (def.category === "consumable") useConsumable(m, p, id, order);
    else equipFromBench(m, p, id, wearer(id));
  }
}

function equipFromBench(m: MatchCtx, p: PlayerState, id: string, who?: OwnedUnit): void {
  const index = p.itemBench.indexOf(id);
  if (who && index >= 0) applyItemToUnit(m, p, who.uid, index);
}

function useConsumable(m: MatchCtx, p: PlayerState, id: string, order: OwnedUnit[]): void {
  const limit = { [DUPLICATOR_SMALL_ID]: 1, [DUPLICATOR_LESSER_ID]: 3, [DUPLICATOR_ID]: 7 }[id];
  const target =
    limit !== undefined
      ? order.find((u) => (getChampionDef(u.defId)?.cost ?? 9) <= limit && u.star < 3)
      : BOOST_DATA[id]
        ? order[0]
        : id === MASTERWORK_ID
          ? order.find((u) => u.items.some((i) => getItemDef(i)?.category === "item"))
          : undefined;
  if (target) equipFromBench(m, p, id, target);
}
