import { getChampionDef } from "../champions";
import { getCraftedItemForComponents } from "../items";
import type { OwnedUnit, PlayerState } from "../types";
import { isShopClosed, recordAction, runBuyHooks, runCraftHooks } from "./augmentRules";
import type { MatchCtx } from "./context";
import { has, MAX_LEVEL, xpBuyCost, xpPerBuy } from "./economy";
import { addXp } from "./grants";
import { chance } from "./random";
import { addUnit, drawFromPoolByLevel, returnToPool, sellUnitOf, starUpNotice } from "./roster";

export const SHOP_SIZE = 5;
export const REROLL_COST = 2;

export interface ShopSlot {
  defId: string | null;
  purchased: boolean;
}

/** 팔리지 않은 챔피언을 풀에 돌려놓고 상점을 새로 채운다 */
export function rollShop(m: MatchCtx, p: PlayerState, prev: ShopSlot[] = []): ShopSlot[] {
  for (const s of prev) if (s.defId && !s.purchased) returnToPool(m.pool, s.defId, 1);
  return Array.from({ length: SHOP_SIZE }, () => ({ defId: drawFromPoolByLevel(p.level, m.pool), purchased: false }));
}

export type BuyError = "gold" | "full" | "closed";

/** 상점 칸의 챔피언을 산다. 상점에 올라온 장수는 이미 풀에서 빠져 있다 */
export function buyChampion(m: MatchCtx, p: PlayerState, defId: string): BuyError | OwnedUnit {
  const def = getChampionDef(defId);
  if (!def || p.gold < def.cost) return "gold";
  if (isShopClosed(p)) return "closed";
  const unit = addUnit(p, defId, 1, { inCombat: m.inCombat }, starUpNotice(m, p));
  if (!unit) return "full";
  p.gold -= def.cost;
  p.traitState.boughtThisRound = 1;
  recordAction(m, p, "B");
  runBuyHooks(m, p, unit);
  return unit;
}

/** 새로고침 값을 치른다. 낼 수 없으면 false */
export function payReroll(m: MatchCtx, p: PlayerState): boolean {
  if (isShopClosed(p)) return false;
  if (p.freeRerolls > 0) p.freeRerolls -= 1;
  else if (p.gold >= REROLL_COST) p.gold -= REROLL_COST;
  else return false;
  if (has(p, "da_prismaticticket") && chance(0.45)) {
    p.freeRerolls += 1;
    if (p.isHuman) m.notify("프리즘 티켓: 무료 새로고침 1회를 얻었습니다!", "purple");
  }
  recordAction(m, p, "R");
  return true;
}

export function buyXp(m: MatchCtx, p: PlayerState): "gold" | "max" | "ok" {
  if (p.level >= MAX_LEVEL) return "max";
  const price = xpBuyCost(p, m.galaxyId);
  if (p.gold < price) return "gold";
  p.gold -= price;
  addXp(m, p, xpPerBuy(p));
  recordAction(m, p, "X");
  return "ok";
}

export function sellChampion(m: MatchCtx, p: PlayerState, uid: string): OwnedUnit | null {
  const sold = sellUnitOf(m, p, uid);
  if (sold) recordAction(m, p, "S");
  return sold;
}

/** 아이템 대기석의 조합 아이템 두 개를 합친다 */
export function craftOnBench(m: MatchCtx, p: PlayerState, a: number, b: number): string | null {
  if (a === b) return null;
  const crafted = getCraftedItemForComponents(p.itemBench[a] ?? "", p.itemBench[b] ?? "");
  if (!crafted) return null;
  const rest = p.itemBench.filter((_, i) => i !== a && i !== b);
  rest.splice(Math.min(a, b), 0, crafted.id);
  p.itemBench = rest;
  runCraftHooks(m, p);
  return crafted.id;
}

