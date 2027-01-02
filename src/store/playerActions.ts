import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import { isLockedToBoard } from "@/game/match/augmentRules";
import type { MatchCtx } from "@/game/match/context";
import { getMaxTeamSize, MAX_LEVEL, usedTeamSlots, xpBuyCost } from "@/game/match/economy";
import { applyItemToUnit } from "@/game/match/equip";
import { resolveChoice } from "@/game/match/grants";
import { openOrb } from "@/game/match/loot";
import { findFirstEmptyBenchSlot, findFirstEmptyBoardCoord, flushPendingUnits } from "@/game/match/roster";
import { type BuyError, buyChampion, buyXp, craftOnBench, payReroll, rollShop, sellChampion } from "@/game/match/shop";
import { offerTraitChoices, setTrueDamageSide } from "@/game/match/traitRewards";
import { sfx } from "@/game/sound";
import type { OwnedUnit, PlayerState } from "@/game/types";
import { act, humanOf, type StoreKit } from "./core";
import type { PlayerActionSlice } from "./types";

const BUY_ERRORS: Record<BuyError, string> = {
  gold: "골드가 부족합니다!",
  full: "대기석이 가득 찼습니다!",
  closed: "시간 건너뛰기로 상점이 닫혀 있습니다.",
};

type Spot = Pick<OwnedUnit, "boardPos" | "benchSlot">;
const spotOf = (u: OwnedUnit): Spot => ({ boardPos: u.boardPos ? { ...u.boardPos } : null, benchSlot: u.benchSlot });

export function createPlayerActions(kit: StoreKit): PlayerActionSlice {
  const { set, get, toast } = kit;

  /**
   * 기물을 옮기고 그 자리에 있던 기물과 맞바꾼다.
   * 팀 규모를 넘기거나 전장에 묶인 챔피언을 내리는 이동은 하지 않는다.
   */
  function moveTo(m: MatchCtx, me: PlayerState, unit: OwnedUnit, target: Spot): boolean {
    const there = me.units.find(
      (u) =>
        u.uid !== unit.uid &&
        (target.boardPos
          ? u.boardPos?.row === target.boardPos.row && u.boardPos.col === target.boardPos.col
          : u.benchSlot === target.benchSlot),
    );
    const fighting = m.inCombat || get().phase === "post_combat";
    if (fighting && (target.boardPos || unit.boardPos || there?.boardPos)) {
      toast("준비 시간에만 전장의 챔피언을 옮길 수 있습니다!", "red");
      return false;
    }
    const leaves = target.boardPos ? there && !unit.boardPos && there : unit.boardPos && unit;
    if (leaves && isLockedToBoard(me, leaves)) {
      toast("단일 조합 사수: 플레이어와 싸운 챔피언은 전장에서 내릴 수 없습니다.", "red");
      return false;
    }
    const before = usedTeamSlots(me);
    const from = spotOf(unit);
    const thereFrom = there && spotOf(there);
    Object.assign(unit, target);
    if (there) Object.assign(there, from);
    const after = usedTeamSlots(me);
    if (after > before && after > getMaxTeamSize(me)) {
      Object.assign(unit, from);
      if (there && thereFrom) Object.assign(there, thereFrom);
      toast(`최대 팀 규모(${getMaxTeamSize(me)}명)를 넘길 수 없습니다! 레벨을 올려 주세요.`, "red");
      return false;
    }
    flushPendingUnits(m, me);
    offerTraitChoices(m, me);
    return true;
  }

  return {
    selectedUnitUid: null,
    selectedItemBenchIndex: null,

    buyShopSlot: (slotIndex) =>
      act(kit, (m, me, s) => {
        const slot = s.shop[slotIndex];
        if (!slot?.defId || slot.purchased) return false;
        const bought = buyChampion(m, me, slot.defId);
        if (typeof bought === "string") {
          toast(BUY_ERRORS[bought], "red");
          return false;
        }
        sfx.buy();
        return { shop: s.shop.map((x, i) => (i === slotIndex ? { ...x, purchased: true } : x)) };
      }),

    rerollShop: () =>
      act(kit, (m, me, s) => {
        if (!payReroll(m, me)) {
          toast("상점을 새로 고칠 수 없습니다(2골드가 필요합니다).", "red");
          return false;
        }
        sfx.reroll();
        return { shop: rollShop(m, me, s.shop), shopLocked: false };
      }),

    toggleShopLock: () => set((s) => ({ shopLocked: !s.shopLocked })),

    buyXp: () =>
      act(kit, (m, me) => {
        const before = me.level;
        const result = buyXp(m, me);
        if (result === "max") toast(`이미 최대 레벨(${MAX_LEVEL})입니다!`, "cyan");
        if (result === "gold") toast(`경험치 구매에 ${xpBuyCost(me, m.galaxyId)}골드가 필요합니다!`, "red");
        if (result !== "ok") return false;
        if (me.level > before) toast(`레벨 ${me.level} 달성! 팀 규모가 늘었습니다.`, "cyan");
      }),

    sellUnit: (unitUid) =>
      act(kit, (m, me, s) => {
        const unit = me.units.find((u) => u.uid === unitUid);
        if (!unit) return false;
        if (unit.boardPos && (s.phase === "combat" || s.phase === "post_combat")) {
          toast("전투 중에는 대기석의 챔피언만 팔 수 있습니다!", "red");
          return false;
        }
        if (isLockedToBoard(me, unit)) {
          toast("단일 조합 사수: 플레이어와 싸운 챔피언은 팔 수 없습니다.", "red");
          return false;
        }
        sellChampion(m, me, unitUid);
        flushPendingUnits(m, me);
        sfx.sell();
        return { selectedUnitUid: s.selectedUnitUid === unitUid ? null : s.selectedUnitUid };
      }),

    moveUnitToBoard: (unitUid, target) =>
      act(kit, (m, me) => {
        const unit = me.units.find((u) => u.uid === unitUid);
        if (!unit) return false;
        if (unit.boardPos?.row === target.row && unit.boardPos.col === target.col) return false;
        if (!moveTo(m, me, unit, { boardPos: { ...target }, benchSlot: null })) return false;
        return { selectedUnitUid: null, scoutingPlayerId: me.id };
      }),

    moveUnitToBench: (unitUid, targetBenchSlot) =>
      act(kit, (m, me) => {
        const unit = me.units.find((u) => u.uid === unitUid);
        if (!unit) return false;
        const slot = targetBenchSlot ?? findFirstEmptyBenchSlot(me.units);
        if (slot === null) {
          toast("대기석에 빈자리가 없습니다!", "red");
          return false;
        }
        if (!moveTo(m, me, unit, { boardPos: null, benchSlot: slot })) return false;
        return { selectedUnitUid: null };
      }),

    quickToggleUnitBoardBench: (unitUid) => {
      const s = get();
      const me = humanOf(s);
      const unit = me?.units.find((u) => u.uid === unitUid);
      if (!me || !unit) return;
      if (unit.boardPos) {
        s.moveUnitToBench(unitUid);
        return;
      }
      const spot = findFirstEmptyBoardCoord(me.units, (getChampionDef(unit.defId)?.range ?? 1) <= 2);
      if (spot) s.moveUnitToBoard(unitUid, spot);
    },

    selectUnit: (unitUid) => set({ selectedUnitUid: unitUid }),
    selectItemBench: (index) => set({ selectedItemBenchIndex: index }),

    equipItemOnUnit: (unitUid, itemBenchIndex) =>
      act(kit, (m, me) => {
        const result = applyItemToUnit(m, me, unitUid, itemBenchIndex);
        if (result.text) toast(result.text, result.tone);
        if (!result.ok) return false;
        if (result.sound) sfx.craftItem();
        flushPendingUnits(m, me);
        return { selectedItemBenchIndex: null };
      }),

    combineBenchItems: (indexA, indexB) =>
      act(kit, (m, me) => {
        const made = craftOnBench(m, me, indexA, indexB);
        if (!made) return false;
        sfx.craftItem();
        toast(`[${getItemDef(made)?.nameKo ?? made}] 아이템을 조합했습니다!`, "cyan");
        return { selectedItemBenchIndex: null };
      }),

    collectLootOrb: (orbId) =>
      act(kit, (m, me, s) => {
        const orb = s.lootOrbs.find((o) => o.id === orbId);
        if (!orb) return false;
        openOrb(m, me, orb);
        sfx.buy();
        return { lootOrbs: s.lootOrbs.filter((o) => o.id !== orbId) };
      }),

    resolvePendingChoice: (choiceId, index) =>
      act(kit, (m, me) => {
        if (!resolveChoice(m, me, choiceId, index)) return false;
        sfx.craftItem();
      }),

    setAlbumSide: (sideB) => act(kit, (_m, me) => setTrueDamageSide(me, sideB)),

    setBeatMix: (mix) =>
      act(kit, (_m, me) => {
        Object.assign(me.traitState, mix ?? { mixAd: 0, mixAp: 0, mixHp: 0, mixGold: 0 });
      }),

    setProducerBand: (index) =>
      act(kit, (_m, me) => {
        me.traitState.producerBand = index;
      }),
  };
}
