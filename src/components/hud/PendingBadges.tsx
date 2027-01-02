import React from "react";
import { getChampionDef } from "@/game/champions";
import type { PlayerState } from "@/game/types";
import { useGameStore } from "@/store/gameStore";

/** 아직 고르지 않은 보상과, 자리가 없어 기다리는 챔피언 */
export const PendingBadges: React.FC<{ human: PlayerState }> = ({ human }) => {
  const setChoicesHidden = useGameStore((s) => s.setChoicesHidden);
  const waiting = human.pendingUnits;
  return (
    <>
      {human.pendingChoices.length > 0 && (
        <button
          className="hex-btn hex-btn-gold"
          style={{ padding: "2px 8px", fontSize: 10.5, flexShrink: 0 }}
          onClick={() => setChoicesHidden(false)}
        >
          🎁 보상 고르기 {human.pendingChoices.length}
        </button>
      )}
      {waiting.length > 0 && (
        <span
          style={{ color: "#fda4af", fontSize: 10.5, fontWeight: 800, flexShrink: 0 }}
          title={`대기석에 자리가 나면 들어옵니다: ${waiting.map((u) => getChampionDef(u.defId)?.nameKo ?? u.defId).join(", ")}`}
        >
          ⏳ 자리 기다리는 챔피언 {waiting.length}
        </span>
      )}
    </>
  );
};
