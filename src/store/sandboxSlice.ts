import { getChampionDef } from "@/game/champions";
import { createCombatRuntime } from "@/game/combat";
import { canEquipItem } from "@/game/items";
import { makeUid } from "@/game/match/random";
import { findFirstEmptyBoardCoord } from "@/game/match/roster";
import { getMetaCompBySlug, instantiateMetaCompPreset, META_COMPS } from "@/game/metaComps";
import { sfx } from "@/game/sound";
import type { OwnedUnit } from "@/game/types";
import type { StoreKit } from "./core";
import type { GameStoreState, SandboxSlice } from "./types";

type Team = "ally" | "enemy";
const SANDBOX_STAGE = 4;

const keyOf = (team: Team) => (team === "ally" ? "sandboxAllyUnits" : "sandboxEnemyUnits") as
  "sandboxAllyUnits" | "sandboxEnemyUnits";

export function createSandboxSlice(kit: StoreKit): SandboxSlice {
  const { set, get, toast } = kit;

  /** 한 진영의 기물을 고친다. 배치가 바뀌면 하던 모의 전투는 접는다 */
  function edit(team: Team, fn: (units: OwnedUnit[]) => OwnedUnit[] | false | void, extra: Partial<GameStoreState> = {}): void {
    const list = structuredClone(get()[keyOf(team)]);
    const next = fn(list);
    if (next === false) return;
    set({ [keyOf(team)]: next ?? list, combat: null, ...extra });
  }
  const find = (units: OwnedUnit[], uid: string) => units.find((u) => u.uid === uid);

  const presetAt = (i: number) => (META_COMPS[i] ? instantiateMetaCompPreset(META_COMPS[i], 2) : []);

  return {
    sandboxAllyUnits: presetAt(0),
    sandboxEnemyUnits: presetAt(3),
    parkedMatch: null,

    setMode: (mode) => {
      const s = get();
      if (mode === s.mode) return;
      const clear = { selectedUnitUid: null, selectedItemBenchIndex: null };
      if (mode === "sandbox") {
        // 하던 경기는 그대로 멈춰 두고, 화면에 보이던 전투만 잠시 치운다
        set({
          ...clear,
          mode,
          cameraView: "single",
          parkedMatch: {
            mode: s.mode as "tournament" | "ai_spectate",
            cameraView: s.cameraView, combat: s.combat, combatPerspective: s.combatPerspective,
          },
          combat: null,
          combatPerspective: "ally",
        });
        return;
      }
      if (s.mode === "sandbox" && s.parkedMatch) {
        set({ ...clear, ...s.parkedMatch, parkedMatch: null });
        return;
      }
      set({ ...clear, mode });
    },

    sandboxSpawnUnit: (team, defId, star = 2) =>
      edit(team, (units) => {
        const spot = findFirstEmptyBoardCoord(units, (getChampionDef(defId)?.range ?? 1) <= 2);
        if (!spot) {
          toast("해당 진영의 4×7 전장이 가득 찼습니다!", "red");
          return false;
        }
        units.push({ uid: makeUid("sb"), defId, star, items: [], boardPos: spot, benchSlot: null });
        sfx.buy();
      }),

    sandboxMoveUnit: (team, unitUid, pos) =>
      edit(team, (units) => {
        const unit = find(units, unitUid);
        if (!unit) return false;
        const there = units.find((u) => u.uid !== unitUid && u.boardPos?.row === pos.row && u.boardPos.col === pos.col);
        if (there) there.boardPos = unit.boardPos;
        unit.boardPos = { ...pos };
      }, { selectedUnitUid: unitUid }),

    sandboxRemoveUnit: (team, unitUid) => {
      const picked = get().selectedUnitUid;
      edit(team, (units) => units.filter((u) => u.uid !== unitUid), { selectedUnitUid: picked === unitUid ? null : picked });
      sfx.sell();
    },

    sandboxSetUnitStar: (team, unitUid, star) =>
      edit(team, (units) => {
        const unit = find(units, unitUid);
        if (!unit) return false;
        unit.star = star;
        if (star === 2 || star === 3) sfx.starUp(star);
      }),

    sandboxEquipItemDirect: (team, unitUid, itemId) =>
      edit(team, (units) => {
        const unit = find(units, unitUid);
        const def = unit && getChampionDef(unit.defId);
        if (!unit || !def) return false;
        // 가득 찼으면 먼저 낀 것부터 뺀다
        const rest = unit.items.length >= 3 ? unit.items.slice(1) : unit.items;
        if (!canEquipItem(rest, def.traitsEn, itemId)) {
          toast(`${def.nameKo}에게 지금 장착할 수 없는 아이템입니다(같은 특성의 상징, 도적의 장갑).`, "red");
          return false;
        }
        unit.items = [...rest, itemId];
        sfx.craftItem();
      }),

    sandboxClearUnitItems: (team, unitUid) =>
      edit(team, (units) => {
        const unit = find(units, unitUid);
        if (!unit) return false;
        unit.items = [];
      }),

    sandboxLoadMetaPreset: (team, compSlug) => {
      const comp = getMetaCompBySlug(compSlug);
      if (!comp) return;
      edit(team, () => instantiateMetaCompPreset(comp), { selectedUnitUid: null });
      sfx.levelUp();
      toast(
        `${team === "ally" ? "아군" : "적군"} 진영에 [${comp.nameKo}] 메타 덱 로드 완료!`,
        team === "ally" ? "cyan" : "purple",
      );
    },

    sandboxClearTeam: (team) => edit(team, () => [], { selectedUnitUid: null }),

    sandboxStartBattle: () => {
      const s = get();
      if (s.sandboxAllyUnits.length === 0 || s.sandboxEnemyUnits.length === 0) {
        toast("아군과 적군 진영에 각각 최소 1기 이상의 기물을 배치해 주세요!", "red");
        return;
      }
      set({
        combat: createCombatRuntime({
          allyBoardUnits: s.sandboxAllyUnits, enemyBoardUnits: s.sandboxEnemyUnits, opponentId: "sandbox_enemy",
          opponentName: "샌드박스 대항군", stage: SANDBOX_STAGE, isPve: false,
        }),
        combatTickVersion: s.combatTickVersion + 1,
      });
    },

    sandboxStopBattle: () => set({ combat: null }),
  };
}
