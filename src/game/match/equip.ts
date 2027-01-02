import { getChampionDef } from "../champions";
import { BOOST_DATA } from "../itemData";
import {
  canEquipItem, DUPLICATOR_ID, DUPLICATOR_LESSER_ID, DUPLICATOR_SMALL_ID, getCraftedItemForComponents, getItemDef,
  getRadiantVersion, GOLDEN_REMOVER_ID, isThiefsGloves, MAGNETIC_REMOVER_ID, MASTERWORK_ID, REFORGER_ID,
} from "../items";
import type { OwnedUnit, PlayerState } from "../types";
import { rerollItem, runCraftHooks } from "./augmentRules";
import type { MatchCtx, NoticeTone } from "./context";
import { giveItem, giveItemsToUnit, grantUnit } from "./roster";

export interface EquipResult {
  ok: boolean;
  text: string;
  tone: NoticeTone;
  /** 들려줄 소리 */
  sound: "craft" | "equip" | null;
}
const fail = (text: string): EquipResult => ({ ok: false, text, tone: "red", sound: null });
const done = (text: string, tone: NoticeTone = "cyan", sound: EquipResult["sound"] = "craft"): EquipResult => ({
  ok: true, text, tone, sound,
});

const DUPLICATOR_LIMIT: Record<string, number> = {
  [DUPLICATOR_SMALL_ID]: 1,
  [DUPLICATOR_LESSER_ID]: 3,
  [DUPLICATOR_ID]: 9,
};

/** 아이템 대기석의 아이템을 기물에게 쓴다(장착, 조합, 소모품) */
export function applyItemToUnit(m: MatchCtx, p: PlayerState, unitUid: string, index: number): EquipResult {
  const itemId = p.itemBench[index];
  const def = itemId ? getItemDef(itemId) : undefined;
  const unit = p.units.find((u) => u.uid === unitUid);
  const who = unit ? getChampionDef(unit.defId) : undefined;
  if (!def || !unit || !who) return fail("아이템을 쓸 수 없습니다.");
  return def.category === "consumable"
    ? useConsumable(m, p, unit, index)
    : equip(m, p, unit, index);
}

const take = (p: PlayerState, index: number): void => void (p.itemBench = p.itemBench.filter((_, i) => i !== index));

function useConsumable(m: MatchCtx, p: PlayerState, unit: OwnedUnit, index: number): EquipResult {
  const id = p.itemBench[index];
  const name = getChampionDef(unit.defId)?.nameKo ?? "";
  if (id === MAGNETIC_REMOVER_ID || id === GOLDEN_REMOVER_ID) {
    if (unit.items.length === 0) return fail("떼어 낼 아이템이 없습니다.");
    if (id === MAGNETIC_REMOVER_ID) take(p, index);
    for (const it of unit.items) giveItem(p, it);
    unit.items = [];
    return done(`${name}의 아이템을 모두 떼어 냈습니다.`);
  }
  if (id === REFORGER_ID) {
    if (unit.items.length === 0) return fail("재조합할 아이템이 없습니다.");
    take(p, index);
    const next = unit.items.map(rerollItem);
    unit.items = [];
    giveItemsToUnit(p, unit, next);
    return done(`${name}의 아이템을 재조합했습니다!`, "purple");
  }
  if (id === MASTERWORK_ID) {
    const slot = unit.items.findIndex((i) => getItemDef(i)?.category === "item" && getRadiantVersion(i));
    if (slot < 0) return fail("찬란하게 만들 완성 아이템이 없습니다.");
    take(p, index);
    const up = getRadiantVersion(unit.items[slot])!;
    unit.items = unit.items.map((i, k) => (k === slot ? up.id : i));
    return done(`[${up.nameKo}] 완성!`, "gold");
  }
  const limit = DUPLICATOR_LIMIT[id];
  if (limit !== undefined) {
    const cost = getChampionDef(unit.defId)?.cost ?? 1;
    if (unit.isDummy) return fail("훈련 봇은 복제할 수 없습니다.");
    if (cost > limit) return fail(`${limit}단계 이하 챔피언만 복제할 수 있습니다.`);
    take(p, index);
    grantUnit(m, p, unit.defId, 1);
    return done(`${name}을(를) 복제했습니다!`, "purple");
  }
  const boost = BOOST_DATA[id];
  if (!boost) return fail("지금은 쓸 수 없는 아이템입니다.");
  if (unit.isDummy) return fail("훈련 봇은 강화할 수 없습니다.");
  take(p, index);
  const g = { ...(unit.growth ?? {}) };
  for (const [k, v] of Object.entries(boost.growth)) g[k] = (g[k] ?? 0) + v;
  unit.growth = g;
  return done(`${name}: ${boost.descKo.replace("챔피언 하나의 ", "")}`, "green");
}

function equip(m: MatchCtx, p: PlayerState, unit: OwnedUnit, index: number): EquipResult {
  const id = p.itemBench[index];
  const def = getItemDef(id)!;
  const who = getChampionDef(unit.defId)!;
  if (unit.isDummy) return fail("훈련 봇에게는 아이템을 장착할 수 없습니다.");

  if (def.category === "component") {
    const slot = unit.items.findIndex((i) => getItemDef(i)?.category === "component");
    const crafted = slot >= 0 ? getCraftedItemForComponents(unit.items[slot], id) : undefined;
    if (crafted) {
      const rest = unit.items.filter((_, i) => i !== slot);
      if (!canEquipItem(rest, who.traitsEn, crafted.id)) return fail(whyNot(rest, who, crafted.id));
      take(p, index);
      unit.items = unit.items.map((i, k) => (k === slot ? crafted.id : i));
      runCraftHooks(m, p);
      return done(`${who.nameKo}에게 [${crafted.nameKo}] 조합 완료!`, "gold");
    }
  }
  if (!canEquipItem(unit.items, who.traitsEn, id)) return fail(whyNot(unit.items, who, id));
  take(p, index);
  unit.items = [...unit.items, id];
  return done("", "cyan", "equip");
}

function whyNot(items: readonly string[], who: { nameKo: string; traitsEn: string[] }, id: string): string {
  const def = getItemDef(id);
  if (items.some(isThiefsGloves)) return "도적의 장갑을 장착한 챔피언은 다른 아이템을 장착할 수 없습니다!";
  if (isThiefsGloves(id)) return "도적의 장갑은 아이템이 없는 챔피언만 장착할 수 있습니다!";
  if (def?.grantedTraitKo && items.length < 3) {
    return `${who.nameKo}은(는) 이미 [${def.grantedTraitKo}] 특성을 가지고 있습니다!`;
  }
  return "챔피언 한 명은 아이템을 3개까지만 장착할 수 있습니다!";
}
