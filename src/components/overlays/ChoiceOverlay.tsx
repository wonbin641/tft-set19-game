import React from "react";
import { COST_COLOR } from "@/components/common/theme";
import { getItemImageUrl, getUnitImageUrl } from "@/game/assets";
import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import { describeGrants } from "@/game/match/grants";
import type { ChoiceOption, Grant } from "@/game/types";
import { useGameStore } from "@/store/gameStore";

/** 선택지의 대표 그림과 설명 */
function look(grants: Grant[]): { image: string; color: string; desc: string } | null {
  for (const g of grants) {
    if (g.t === "item") {
      const def = getItemDef(g.id);
      if (def) return { image: getItemImageUrl(g.id), color: def.color, desc: def.descKo };
    }
    if (g.t === "unit" || g.t === "dummy") {
      const def = getChampionDef(g.id);
      if (def) return { image: getUnitImageUrl(g.id), color: COST_COLOR[def.cost], desc: def.traitsKo.join(" · ") };
    }
  }
  return null;
}

const OptionCard: React.FC<{ option: ChoiceOption; onPick: () => void }> = ({ option, onPick }) => {
  const view = look(option.grants);
  const all = describeGrants(option.grants);
  return (
    <button
      className="hex-btn"
      onClick={onPick}
      style={{
        flexDirection: "column", alignItems: "center", justifyContent: "flex-start", gap: 6, padding: "12px 10px",
        borderColor: view?.color ?? "rgba(245, 196, 81, 0.5)", whiteSpace: "normal", textAlign: "center", minWidth: 0,
      }}
    >
      {view && (
        <img
          src={view.image}
          alt=""
          style={{ width: 46, height: 46, borderRadius: 8, objectFit: "cover", border: `2px solid ${view.color}` }}
        />
      )}
      <span style={{ fontSize: 12.5, fontWeight: 900, color: "#fde68a" }}>{option.labelKo || all}</span>
      {view && <span style={{ fontSize: 10.5, color: "#cbd5e1", lineHeight: 1.45, fontWeight: 500 }}>{view.desc}</span>}
      {option.labelKo && option.grants.length > 1 && (
        <span style={{ fontSize: 10.5, color: "#7dd3fc", lineHeight: 1.4 }}>{all}</span>
      )}
    </button>
  );
};

/** 모루, 정산, 두루마리처럼 하나를 골라야 하는 보상. 접어 두면 아래쪽 단추로 다시 연다 */
export const ChoiceOverlay: React.FC = () => {
  const choice = useGameStore((s) => s.players.find((p) => p.isHuman)?.pendingChoices[0]);
  const count = useGameStore((s) => s.players.find((p) => p.isHuman)?.pendingChoices.length ?? 0);
  const open = useGameStore(
    (s) => s.mode === "tournament" && !s.choicesHidden && ["planning", "combat", "post_combat"].includes(s.phase),
  );
  const resolvePendingChoice = useGameStore((s) => s.resolvePendingChoice);
  const setChoicesHidden = useGameStore((s) => s.setChoicesHidden);
  if (!choice || !open) return null;

  return (
    <div className="choice-panel" role="dialog" aria-label={choice.titleKo}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <span style={{ fontSize: 15, fontWeight: 900, color: "#fde68a" }}>
          🎁 {choice.titleKo}
          {count > 1 && <span style={{ fontSize: 11.5, color: "#94a3b8" }}> (남은 선택 {count})</span>}
        </span>
        <button className="hex-btn" onClick={() => setChoicesHidden(true)}>나중에 고르기</button>
      </div>
      <div className="choice-grid">
        {choice.options.map((o, i) => (
          <OptionCard key={i} option={o} onPick={() => resolvePendingChoice(choice.id, i)} />
        ))}
      </div>
    </div>
  );
};
