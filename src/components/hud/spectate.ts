import { useMemo } from "react";
import { getChampionDef } from "@/game/champions";
import { getMaxTeamSize, interestFor, usedTeamSlots } from "@/game/match/economy";
import type { OwnedUnit, PlayerState } from "@/game/types";

/** 관전하는 사람의 기물과 아이템. 탈락했으면 마지막 모습을 보여 준다 */
export function useSpectated(sp: PlayerState) {
  return useMemo(() => {
    const gone = sp.units.length === 0;
    const units = gone ? sp.finalUnitsSnapshot ?? [] : sp.units;
    const items = gone ? sp.finalItemBenchSnapshot ?? sp.itemBench : sp.itemBench;
    const worth = (u: OwnedUnit) => u.items.length * 18 + u.star * 15 + (getChampionDef(u.defId)?.cost ?? 1) * 4;
    return {
      units,
      items,
      board: units.filter((u) => u.boardPos !== null).sort((a, b) => worth(b) - worth(a)),
      interest: interestFor(sp),
      boardCount: usedTeamSlots({ ...sp, units }),
      maxTeam: getMaxTeamSize({ ...sp, units }),
    };
  }, [sp]);
}

export interface SpectateHudProps {
  sp: PlayerState;
  human: PlayerState | null;
}
