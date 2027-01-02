import {
  getAllChampions, getChampionDef, getChampionsByCost, getUnitSellValue, POOL_COPIES_BY_COST, SHOP_ODDS_BY_LEVEL,
} from "../champions";
import { BENCH_SLOTS } from "../hex";
import { canEquipItem, getCraftedItemForComponents, getItemDef } from "../items";
import { isDummyId } from "../summons";
import type { BoardCoord, OwnedUnit, PlayerState, StarLevel, UnitCost } from "../types";
import type { MatchCtx } from "./context";
import { tell } from "./context";
import { getMaxTeamSize, has, slotsOf, usedTeamSlots } from "./economy";
import { makeUid, pick, rnd } from "./random";

// ------------------------------------------------------------ 상점 풀

export function createInitialPool(): Record<string, number> {
  const pool: Record<string, number> = {};
  for (const c of getAllChampions()) pool[c.id] = POOL_COPIES_BY_COST[c.cost] ?? 15;
  return pool;
}

export const copiesOf = (star: StarLevel): number => 3 ** (star - 1);

export function takeFromPool(pool: Record<string, number>, defId: string, copies: number): void {
  if (pool[defId] === undefined) return;
  pool[defId] = Math.max(0, pool[defId] - copies);
}

export function returnToPool(pool: Record<string, number>, defId: string, copies: number): void {
  const def = getChampionDef(defId);
  if (!def || pool[defId] === undefined) return;
  pool[defId] = Math.min(POOL_COPIES_BY_COST[def.cost], pool[defId] + copies);
}

export function returnUnitCopiesToPool(unit: OwnedUnit, pool: Record<string, number>): void {
  if (!unit.isDummy) returnToPool(pool, unit.defId, copiesOf(unit.star));
}

/** 레벨별 확률로 상점에 나올 챔피언을 뽑고 풀에서 뺀다 */
export function drawFromPoolByLevel(level: number, pool: Record<string, number>): string | null {
  const odds = SHOP_ODDS_BY_LEVEL[Math.min(10, Math.max(1, level))] ?? SHOP_ODDS_BY_LEVEL[1];
  const costs: UnitCost[] = [1, 2, 3, 4, 5, 7];
  let roll = rnd() * 100;
  let cost: UnitCost = 1;
  for (let i = 0; i < costs.length; i++) {
    roll -= odds[i];
    if (roll < 0) {
      cost = costs[i];
      break;
    }
  }
  const inPool = (c: UnitCost) => getChampionsByCost(c).filter((d) => (pool[d.id] ?? 0) > 0);
  let list = inPool(cost);
  for (let i = costs.indexOf(cost) - 1; list.length === 0 && i >= 0; i--) list = inPool(costs[i]);
  if (list.length === 0) return null;
  let r = rnd() * list.reduce((s, d) => s + pool[d.id], 0);
  const chosen = list.find((d) => (r -= pool[d.id]) < 0) ?? list[list.length - 1];
  takeFromPool(pool, chosen.id, 1);
  return chosen.id;
}

// ------------------------------------------------------------ 자리

export function findFirstEmptyBenchSlot(units: OwnedUnit[]): number | null {
  const used = new Set(units.map((u) => u.benchSlot));
  for (let i = 0; i < BENCH_SLOTS; i++) if (!used.has(i)) return i;
  return null;
}

export function findFirstEmptyBoardCoord(units: OwnedUnit[], preferFront = true): BoardCoord | null {
  const used = new Set(units.flatMap((u) => (u.boardPos ? [`${u.boardPos.row},${u.boardPos.col}`] : [])));
  const rows = preferFront ? [0, 1, 2, 3] : [3, 2, 1, 0];
  for (const row of rows) {
    for (const col of [3, 2, 4, 1, 5, 0, 6]) if (!used.has(`${row},${col}`)) return { row, col };
  }
  return null;
}

const prefersFront = (defId: string): boolean => (getChampionDef(defId)?.range ?? 1) <= 2;

// ------------------------------------------------------------ 아이템

/** 아이템 대기석에 넣는다. 칸 수를 넘어도 버리지 않고 화면에서 이어서 보여 준다 */
export function giveItem(p: PlayerState, itemId: string): void {
  if (getItemDef(itemId)) p.itemBench.push(itemId);
}

/** 기물에게 아이템을 쥐여 주고, 못 쥐는 것은 아이템 대기석으로 보낸다 */
export function giveItemsToUnit(p: PlayerState, unit: OwnedUnit, items: readonly string[]): void {
  const traits = getChampionDef(unit.defId)?.traitsEn ?? [];
  for (const id of items) {
    const isComponent = getItemDef(id)?.category === "component";
    const slot = isComponent ? unit.items.findIndex((x) => getItemDef(x)?.category === "component") : -1;
    if (slot >= 0) {
      const crafted = getCraftedItemForComponents(unit.items[slot], id);
      const rest = unit.items.filter((_, i) => i !== slot);
      if (crafted && canEquipItem(rest, traits, crafted.id)) {
        unit.items[slot] = crafted.id;
        continue;
      }
    }
    if (canEquipItem(unit.items, traits, id)) unit.items.push(id);
    else giveItem(p, id);
  }
}

// ------------------------------------------------------------ 기물

export type StarUpListener = (unit: OwnedUnit) => void;

export function maxStarFor(p: PlayerState): StarLevel {
  return has(p, "da_duplicatordeal") ? 2 : 3;
}

/**
 * 같은 챔피언 3명을 합쳐 다음 별로 올린다.
 * benchOnly 면 대기석의 기물끼리만 합친다(전투 중에는 전장의 기물을 건드리지 않는다).
 */
export function resolveStarUps(p: PlayerState, benchOnly = false, onStarUp?: StarUpListener): void {
  const cap = maxStarFor(p);
  for (;;) {
    const groups = new Map<string, OwnedUnit[]>();
    for (const u of p.units) {
      if (u.star >= 3 || u.isDummy || (benchOnly && u.boardPos)) continue;
      if (u.star + 1 > cap) continue;
      const key = `${u.defId}|${u.star}`;
      groups.set(key, [...(groups.get(key) ?? []), u]);
    }
    const ready = [...groups.values()].find((g) => g.length >= 3);
    if (!ready) return;
    const [keep, ...rest] = [...ready].sort(
      (a, b) => Number(!a.boardPos) - Number(!b.boardPos) || b.items.length - a.items.length,
    );
    const used = rest.slice(0, 2);
    keep.star = (keep.star + 1) as StarLevel;
    const items = [keep, ...used].flatMap((u) => u.items);
    keep.items = [];
    giveItemsToUnit(p, keep, items);
    const growth: Record<string, number> = {};
    for (const u of [keep, ...used]) {
      for (const [k, v] of Object.entries(u.growth ?? {})) growth[k] = (growth[k] ?? 0) + v;
    }
    if (Object.keys(growth).length > 0) keep.growth = growth;
    const gone = new Set(used.map((u) => u.uid));
    p.units = p.units.filter((u) => !gone.has(u.uid));
    onStarUp?.(keep);
  }
}

export interface AddUnitOptions {
  items?: readonly string[];
  /** 전투 중: 전장에는 놓지 않고 대기석끼리만 합친다 */
  inCombat?: boolean;
  dummy?: boolean;
  growth?: Record<string, number>;
}

/** 이 챔피언이 들어올 자리가 있는지(합쳐져서 자리가 생기는 경우 포함) */
export function hasRoomFor(p: PlayerState, defId: string, star: StarLevel, inCombat = false): boolean {
  if (findFirstEmptyBenchSlot(p.units) !== null) return true;
  if (isDummyId(defId)) return !inCombat;
  if (!inCombat && usedTeamSlots(p) < getMaxTeamSize(p)) return true;
  if (star >= maxStarFor(p)) return false;
  const same = p.units.filter((u) => u.defId === defId && u.star === star && !(inCombat && u.boardPos));
  return same.length >= 2;
}

/** 기물을 대기석(가득 차면 전장의 빈자리)에 넣고 합친다. 자리가 없으면 null */
export function addUnit(
  p: PlayerState,
  defId: string,
  star: StarLevel,
  opts: AddUnitOptions = {},
  onStarUp?: StarUpListener,
): OwnedUnit | null {
  if (!getChampionDef(defId) || !hasRoomFor(p, defId, star, opts.inCombat)) return null;
  const benchSlot = findFirstEmptyBenchSlot(p.units);
  const toBoard =
    !opts.inCombat && ((opts.dummy ?? false) || benchSlot === null) &&
    (opts.dummy || usedTeamSlots(p) < getMaxTeamSize(p));
  const spot = toBoard ? findFirstEmptyBoardCoord(p.units, prefersFront(defId)) : null;
  const unit: OwnedUnit = {
    uid: makeUid("unit"),
    defId,
    star,
    items: [],
    boardPos: spot,
    benchSlot: spot ? null : (benchSlot ?? 0),
    ...(opts.dummy ? { isDummy: true } : {}),
    ...(opts.growth ? { growth: { ...opts.growth } } : {}),
  };
  // 훈련 봇은 정해진 아이템을 조합하지 않고 그대로 낀다
  if (opts.items && opts.dummy) unit.items = [...opts.items];
  else if (opts.items) giveItemsToUnit(p, unit, opts.items);
  p.units.push(unit);
  if (!opts.dummy) resolveStarUps(p, opts.inCombat, onStarUp);
  return p.units.find((u) => u.uid === unit.uid) ?? p.units.find((u) => u.defId === defId && u.star > star) ?? null;
}

/** 경기 중 보상으로 챔피언을 준다. 풀에서 그만큼 빼고, 자리가 없으면 자리가 날 때까지 기다린다 */
export function grantUnit(m: MatchCtx, p: PlayerState, defId: string, star: StarLevel, items: string[] = []): void {
  const dummy = isDummyId(defId);
  if (!dummy) takeFromPool(m.pool, defId, copiesOf(star));
  const added = addUnit(p, defId, star, { items, dummy, inCombat: m.inCombat }, starUpNotice(m, p));
  if (!added) p.pendingUnits.push({ defId, star, ...(items.length > 0 ? { items } : {}) });
}

type StarUpHook = (m: MatchCtx, p: PlayerState, u: OwnedUnit) => void;
let onStarUpHook: StarUpHook = () => {};
/** 별이 오를 때 발동하는 증강을 augmentRules 가 등록한다 */
export function setStarUpHook(fn: StarUpHook): void {
  onStarUpHook = fn;
}

export function starUpNotice(m: MatchCtx, p: PlayerState): StarUpListener {
  return (u) => {
    const name = getChampionDef(u.defId)?.nameKo ?? "";
    if (p.isHuman) {
      m.sound(u.star === 3 ? "starUp3" : "starUp2");
      m.notify(`★ ${name} ${u.star}성 달성! ★`, u.star === 3 ? "gold" : "cyan");
    } else {
      tell(m, p, `★ ${name} ${u.star}성 합성 성공!`);
    }
    onStarUpHook(m, p, u);
  };
}

/** 자리가 나면 기다리던 챔피언을 차례로 들인다 */
export function flushPendingUnits(m: MatchCtx, p: PlayerState): void {
  while (p.pendingUnits.length > 0) {
    const next = p.pendingUnits[0];
    const added = addUnit(
      p, next.defId, next.star,
      { items: next.items, dummy: isDummyId(next.defId), inCombat: m.inCombat },
      starUpNotice(m, p),
    );
    if (!added) return;
    p.pendingUnits = p.pendingUnits.slice(1);
  }
}

export function sellValue(u: OwnedUnit): number {
  const def = getChampionDef(u.defId);
  return !def || u.isDummy ? 0 : getUnitSellValue(def.cost, u.star);
}

/** 기물을 팔고 골드와 아이템을 돌려받는다 */
export function sellUnitOf(m: MatchCtx, p: PlayerState, uid: string): OwnedUnit | null {
  const unit = p.units.find((u) => u.uid === uid);
  if (!unit) return null;
  p.gold += sellValue(unit);
  let items = [...unit.items];
  if (has(p, "da_salvagebin", "da_salvagebinplus")) {
    // 재활용 쓰레기통: 완성 아이템이 조합 아이템 2개로 나뉜다 (전략가 아이템·상징 제외)
    items = items.flatMap((id) => {
      const def = getItemDef(id);
      return def?.category === "item" && def.components ? [...def.components] : [id];
    });
  }
  for (const id of items) giveItem(p, id);
  returnUnitCopiesToPool(unit, m.pool);
  p.units = p.units.filter((u) => u.uid !== uid);
  return unit;
}

/** 팀 규모를 넘긴 기물을 대기석으로 내린다. 자리가 없으면 판다 */
export function fitBoardToTeamSize(m: MatchCtx, p: PlayerState): OwnedUnit[] {
  const moved: OwnedUnit[] = [];
  while (usedTeamSlots(p) > getMaxTeamSize(p)) {
    const board = p.units.filter((u) => u.boardPos && slotsOf(p, u) > 0);
    // 전략가 아이템을 든 기물을 내리면 자리가 더 줄어드니 나중에 고른다
    const giver = (u: OwnedUnit) => u.items.some((i) => getItemDef(i)?.stats.teamSizeBonus);
    const weakest = [...board].sort((a, b) => Number(giver(a)) - Number(giver(b)) || unitWorth(a) - unitWorth(b))[0];
    if (!weakest) break;
    const slot = findFirstEmptyBenchSlot(p.units);
    if (slot === null) {
      sellUnitOf(m, p, weakest.uid);
    } else {
      weakest.boardPos = null;
      weakest.benchSlot = slot;
    }
    moved.push(weakest);
  }
  return moved;
}

/** 배치·판매 순서를 정할 때 쓰는 기물 값어치 */
export function unitWorth(u: OwnedUnit): number {
  const cost = getChampionDef(u.defId)?.cost ?? 1;
  return cost * copiesOf(u.star) + u.items.length * 6;
}

/** 준비 시간이 끝나면 빈자리를 대기석 기물로 채운다 */
export function fillBoardFromBench(p: PlayerState): void {
  const bench = p.units.filter((u) => u.benchSlot !== null).sort((a, b) => a.benchSlot! - b.benchSlot!);
  for (const u of bench) {
    if (usedTeamSlots(p) + slotsOf(p, u) > getMaxTeamSize(p)) continue;
    const spot = findFirstEmptyBoardCoord(p.units, prefersFront(u.defId));
    if (!spot) return;
    u.boardPos = spot;
    u.benchSlot = null;
  }
}

/** 지금 가진 기물로 조건에 맞는 무작위 챔피언을 고른다 */
export function pickChampion(
  pool: Record<string, number>,
  want: { cost?: UnitCost; trait?: string; nonTank?: boolean; exclude?: string[]; copies?: number },
): string | null {
  const match = getAllChampions().filter(
    (c) =>
      (want.cost === undefined || c.cost === want.cost) &&
      (!want.trait || c.traitsEn.includes(want.trait)) &&
      (!want.nonTank || c.role !== "tank") &&
      !want.exclude?.includes(c.id),
  );
  const left = match.filter((c) => (pool[c.id] ?? 0) >= (want.copies ?? 1));
  const list = left.length > 0 ? left : match;
  return list.length > 0 ? pick(list).id : null;
}
