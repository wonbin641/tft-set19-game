import { getChampionDef, getChampionsByCost } from "../champions";
import { getCompletedCraftableItems, getComponentItems, getEmblemItems, getItemDef, REFORGER_ID } from "../items";
import type { CarouselEntry, Grant, LootOrb, PlayerState, UnitCost } from "../types";
import { afterOrbOpened } from "./augmentRules";
import { alivePlayers, type MatchCtx, tell } from "./context";
import { has } from "./economy";
import { applyGrants, reward } from "./grants";
import { gold, hp } from "./lootTables";
import { chance, makeUid, pick, rnd } from "./random";
import { grantUnit, takeFromPool } from "./roster";

/** 몬스터를 잡고 나오는 전리품 구 */
export function pveLootOrbs(m: Pick<MatchCtx, "stage" | "round" | "galaxyId">): LootOrb[] {
  const comps = getComponentItems(m.stage >= 3);
  const scuttle = m.galaxyId === "galaxy-scuttle-party";
  const orbs: LootOrb[] = [];
  const add = (orb: Omit<LootOrb, "id" | "arenaRow" | "arenaCol">): void => {
    const i = orbs.length;
    orbs.push({ id: makeUid("orb"), arenaRow: 2 + (i % 2), arenaCol: Math.min(6, 1 + i * 2), ...orb });
  };
  const count = scuttle ? 3 : m.stage === 1 ? (m.round === 2 ? 1 : 2) : 3;
  for (let i = 0; i < count; i++) {
    if (m.stage >= 4 && i === 0) {
      const it = pick(getCompletedCraftableItems());
      add({ rarity: "gold", labelKo: it.nameKo, itemIds: [it.id], gold: scuttle ? 5 : 2 });
    } else if (i === 0 || rnd() < 0.68) {
      const c = pick(comps);
      add({ rarity: "blue", labelKo: c.nameKo, itemIds: [c.id], gold: scuttle ? 4 : 1 });
    } else {
      const g = (m.stage + 2) * (scuttle ? 2 : 1);
      add({ rarity: "gray", labelKo: `${g} 골드`, gold: g });
    }
  }
  if (m.galaxyId === "galaxy-lucky-treasure") {
    const c = pick(comps);
    add({ rarity: "prismatic", labelKo: `행운의 보물: ${c.nameKo} + 재조합기`, itemIds: [c.id, REFORGER_ID] });
  }
  return orbs;
}

/** 전리품 구를 연다 */
export function openOrb(m: MatchCtx, p: PlayerState, orb: LootOrb): void {
  const grants: Grant[] = [
    ...(orb.gold ? [gold(orb.gold)] : []),
    ...(orb.itemIds ?? []).map((id): Grant => ({ t: "item", id })),
    ...(orb.unitDefIds ?? []).map((id): Grant => ({ t: "unit", id })),
  ];
  applyGrants(m, p, grants);
  if (p.isHuman) m.notify(`전리품 획득: ${orb.labelKo}`, orb.rarity === "gold" ? "gold" : "cyan");
  afterOrbOpened(m, p, true);
}

// ------------------------------------------------------------ 공동 선택

/** 공동 선택에 나올 챔피언 9명과 아이템. 나온 챔피언은 그만큼 풀에서 빠진다 */
export function buildCarousel(m: MatchCtx): CarouselEntry[] {
  const costs: UnitCost[] = m.stage <= 2 ? [1, 2, 3] : m.stage === 3 ? [2, 3, 4] : [3, 4, 5];
  const tools = getComponentItems(true).filter((c) => c.id === "Spatula" || c.id === "FryingPan");
  return Array.from({ length: 9 }, (_, i) => {
    const list = getChampionsByCost(pick(costs)).filter((c) => (m.pool[c.id] ?? 0) > 0);
    const champ = pick(list.length > 0 ? list : getChampionsByCost(costs[0]));
    takeFromPool(m.pool, champ.id, 1);
    const it =
      m.stage >= 5
        ? pick(i === 0 ? getEmblemItems() : getCompletedCraftableItems())
        : pick(i === 0 && chance(0.45) ? tools : getComponentItems(false));
    return { id: makeUid("car"), unitDefId: champ.id, itemId: it.id, angleRad: (i / 9) * Math.PI * 2, pickedByPlayerId: null };
  });
}

/** 체력이 낮은 사람부터. 젊음, 광란, 자유가 있으면 언제나 맨 먼저 고른다 */
export function carouselOrder(m: Pick<MatchCtx, "players">): PlayerState[] {
  const first = (p: PlayerState) => Number(!has(p, "da_youngandwildandfree"));
  return alivePlayers(m)
    .filter((p) => !has(p, "da_hardbargain"))
    .sort((a, b) => first(a) - first(b) || a.hp - b.hp || Number(a.isHuman) - Number(b.isHuman));
}

/** 고른 챔피언과 아이템을 준다. 풀에서는 공동 선택을 만들 때 이미 뺐다 */
export function takeCarouselEntry(m: MatchCtx, p: PlayerState, entry: CarouselEntry): void {
  entry.pickedByPlayerId = p.id;
  m.pool[entry.unitDefId] = (m.pool[entry.unitDefId] ?? 0) + 1;
  grantUnit(m, p, entry.unitDefId, 1, [entry.itemId]);
  tell(
    m, p,
    `공동 선택: ${getChampionDef(entry.unitDefId)?.nameKo} + [${getItemDef(entry.itemId)?.nameKo}]`,
    "gold",
  );
}

/** 봇은 목표 덱의 챔피언을 먼저, 없으면 비싼 챔피언을 고른다 */
export function botCarouselPick(entries: CarouselEntry[], wanted: ReadonlySet<string>): CarouselEntry | undefined {
  const left = entries.filter((e) => !e.pickedByPlayerId);
  const score = (e: CarouselEntry) => (wanted.has(e.unitDefId) ? 10 : 0) + (getChampionDef(e.unitDefId)?.cost ?? 1);
  return [...left].sort((a, b) => score(b) - score(a))[0];
}

/** 유리한 조건: 고르지 않는 대신 체력·골드와 남은 챔피언을 받는다. 나머지는 풀로 돌려놓는다 */
export function closeCarousel(m: MatchCtx, entries: CarouselEntry[]): void {
  for (const p of alivePlayers(m)) {
    if (!has(p, "da_hardbargain")) continue;
    reward(m, p, "유리한 조건", [hp(6), gold(8)]);
    const left = entries.find((e) => !e.pickedByPlayerId);
    if (left) takeCarouselEntry(m, p, left);
  }
  for (const e of entries) {
    if (e.pickedByPlayerId) continue;
    m.pool[e.unitDefId] = (m.pool[e.unitDefId] ?? 0) + 1;
  }
}
