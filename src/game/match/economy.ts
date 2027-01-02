import economyJson from "@/data/economy.json";
import { getItemDef } from "../items";
import type { OwnedUnit, PlayerState } from "../types";

const eco = economyJson as unknown as {
  stageDamage: Record<string, number>;
  buyXp: { gold: number; xp: number };
  income: { baseAt: Record<string, number>; base: number; interestPer: number; interestMax: number; streak: { from: number; gold: number }[] };
};

export const MAX_LEVEL = 10;
/** 지금 레벨에서 다음 레벨까지 필요한 경험치 */
const XP_TO_NEXT_LEVEL: Record<number, number> = { 1: 2, 2: 2, 3: 6, 4: 10, 5: 20, 6: 36, 7: 60, 8: 68, 9: 68 };

export function getXpRequired(level: number): number {
  return XP_TO_NEXT_LEVEL[level] ?? 999;
}

/** 패배했을 때 받는 스테이지 기본 피해 */
export function stageBaseDamage(stage: number): number {
  return eco.stageDamage[String(Math.min(8, Math.max(1, stage)))] ?? 0;
}

export const has = (p: Pick<PlayerState, "augments">, ...ids: string[]): boolean =>
  p.augments.some((a) => ids.includes(a.toLowerCase()));

export const augValue = (p: PlayerState, id: string, key: string): number => p.augState[id]?.[key] ?? 0;
export function setAugValue(p: PlayerState, id: string, key: string, value: number): void {
  p.augState[id] = { ...(p.augState[id] ?? {}), [key]: value };
}
export function addAugValue(p: PlayerState, id: string, key: string, amount: number): number {
  const next = augValue(p, id, key) + amount;
  setAugValue(p, id, key, next);
  return next;
}

export function getPlayerMaxInterest(p: PlayerState): number {
  if (has(p, "da_hustler")) return 0;
  let cap = eco.income.interestMax;
  if (has(p, "da_hedgefund")) cap += 5;
  if (has(p, "da_investmentstrategy")) cap += 2;
  return cap;
}

export function interestFor(p: PlayerState): number {
  return Math.min(getPlayerMaxInterest(p), Math.floor(Math.max(0, p.gold) / eco.income.interestPer));
}

export function streakGold(streak: number): number {
  const n = Math.abs(streak);
  let gold = 0;
  for (const row of eco.income.streak) if (n >= row.from) gold = row.gold;
  return gold;
}

/** 방금 끝난 라운드에 대한 기본 수입 */
export function baseIncome(stage: number, round: number): number {
  if (stage === 1) return round <= 2 ? 2 : round === 3 ? 3 : 4;
  return eco.income.baseAt[`${stage}-${round}`] ?? eco.income.base;
}

export function xpBuyCost(p: PlayerState, galaxyId: string): number {
  let cost = eco.buyXp.gold;
  if (galaxyId === "galaxy-cheaper-levels") cost -= 1;
  if (has(p, "da_upwardmobility")) cost -= 1;
  return Math.max(1, cost);
}

export function xpPerBuy(p: PlayerState): number {
  return eco.buyXp.xp + (has(p, "da_levelup") ? 2 : 0);
}

const SOLO_FIGHTS = 5;
/** 나 혼자 레벨업: 처음 전투 5회 동안 팀 규모 1 */
export function isSoloLeveling(p: PlayerState): boolean {
  return has(p, "da_sololeveling") && augValue(p, "da_sololeveling", "fights") < SOLO_FIGHTS;
}

/** 전장에 놓을 수 있는 자리 수. 전략가 아이템은 챔피언이 장착하고 있어야 센다 */
export function getMaxTeamSize(p: PlayerState): number {
  if (isSoloLeveling(p)) return 1;
  let bonus = has(p, "da_cursedcrown") ? 2 : 0;
  for (const u of p.units) {
    if (!u.boardPos) continue;
    for (const id of u.items) bonus += getItemDef(id)?.stats.teamSizeBonus ?? 0;
  }
  return p.level + bonus;
}

/** 이 기물이 전장에서 차지하는 자리 수 */
export function slotsOf(p: PlayerState, u: OwnedUnit): number {
  if (u.isDummy) return 0;
  let n = u.defId === "DA_BaronNashor19" ? 2 : 1;
  if (has(p, "da_thegoldendragon") && u.items.includes("DA_Artifact_MogulsMail")) n += 1;
  return n;
}

export function usedTeamSlots(p: PlayerState): number {
  return p.units.reduce((s, u) => s + (u.boardPos ? slotsOf(p, u) : 0), 0);
}
