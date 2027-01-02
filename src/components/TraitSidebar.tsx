import React, { useMemo, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { evaluateBoardTraits } from "@/game/traits";
import { getAugmentDef } from "@/game/augmentsAndGalaxies";
import { getAugmentImageUrl, getTraitImageUrl } from "@/game/assets";
import { augmentProgress } from "@/game/match/augmentRules";
import { traitProgress } from "@/game/match/traitRewards";
import type { ActiveTraitSummary } from "@/game/types";
import { BandControls } from "./BandControls";

export const TraitSidebar: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const scoutingPlayerId = useGameStore((s) => s.scoutingPlayerId);
  const sandboxAllyUnits = useGameStore((s) => s.sandboxAllyUnits);
  const [hoveredTrait, setHoveredTrait] = useState<ActiveTraitSummary | null>(null);

  const viewedPlayer = useMemo(() => {
    if (mode === "sandbox") return null;
    return (
      players.find((p) => p.id === scoutingPlayerId) ??
      players.find((p) => p.id === humanPlayerId) ??
      players[0] ??
      null
    );
  }, [mode, players, scoutingPlayerId, humanPlayerId]);

  const boardUnits = useMemo(() => {
    if (mode === "sandbox") return sandboxAllyUnits;
    if (!viewedPlayer) return [];
    const src =
      viewedPlayer.units.length > 0
        ? viewedPlayer.units
        : viewedPlayer.finalUnitsSnapshot ?? [];
    return src.filter((u) => u.boardPos !== null);
  }, [mode, sandboxAllyUnits, viewedPlayer]);

  const traits = useMemo(
    () =>
      evaluateBoardTraits(boardUnits, {
        traitState: viewedPlayer?.traitState, augments: viewedPlayer?.augments,
      }),
    [boardUnits, viewedPlayer],
  );

  return (
    <aside className="side-panel side-left">
      <div className="panel-header">
        <span>
          {mode === "sandbox"
            ? "아군 활성 시너지"
            : viewedPlayer && !viewedPlayer.isHuman
              ? `${viewedPlayer.name} 시너지`
              : "활성 시너지 & 콜라보"}
        </span>
        <span style={{ fontSize: 11, color: "#94a3b8" }}>{traits.length}종</span>
      </div>

      {mode !== "sandbox" && viewedPlayer && viewedPlayer.augments.length > 0 && (
        <div
          style={{
            padding: "6px 8px",
            borderBottom: "1px solid rgba(148,163,184,0.16)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <div style={{ fontSize: 10.5, color: "#c084fc", fontWeight: 800 }}>
            마법공학 증강 ({viewedPlayer.augments.length})
          </div>
          {viewedPlayer.augments.map((augId) => {
            const def = getAugmentDef(augId);
            const progress = augmentProgress(viewedPlayer, augId);
            const tierColor =
              def?.tier === "prismatic"
                ? "#e879f9"
                : def?.tier === "gold"
                  ? "#fbbf24"
                  : "#cbd5e1";
            return (
              <div
                key={augId}
                title={def?.descKo}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 11,
                  padding: "3px 6px",
                  borderRadius: 5,
                  background: "rgba(15, 23, 42, 0.85)",
                  border: `1px solid ${tierColor}`,
                  color: "#f1f5f9",
                  fontWeight: 700,
                  flexWrap: "wrap",
                }}
              >
                <img
                  src={getAugmentImageUrl(augId)}
                  alt=""
                  style={{ width: 18, height: 18, borderRadius: 4, objectFit: "cover" }}
                />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {def?.nameKo ?? augId}
                </span>
                {progress && (
                  <span style={{ width: "100%", fontSize: 10, color: "#7dd3fc", fontWeight: 600 }}>{progress}</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="panel-scroll">
        {traits.length === 0 ? (
          <div
            style={{
              padding: "18px 10px",
              textAlign: "center",
              fontSize: 12,
              color: "#64748b",
              lineHeight: 1.5,
            }}
          >
            전장에 챔피언을 배치하면 세트 19 시너지와 콜라보 40세트가 자동 계산됩니다.
          </div>
        ) : (
          traits.map((t) => {
            const iconUrl = getTraitImageUrl(t.id) || getTraitImageUrl(t.nameEn);
            const progress = viewedPlayer ? traitProgress(viewedPlayer, t.nameEn) : null;
            const darkIcon =
              t.tier === "gold" || t.tier === "silver" || t.tier === "prismatic";

            return (
              <div
                key={t.id}
                className="trait-row"
                onMouseEnter={() => setHoveredTrait(t)}
                onMouseLeave={() => setHoveredTrait(null)}
              >
                <div className={`trait-hex trait-${t.tier}`}>
                  {iconUrl ? (
                    <img
                      src={iconUrl}
                      alt={t.nameKo}
                      style={{
                        width: 16,
                        height: 16,
                        filter: darkIcon ? "brightness(0.12)" : "brightness(1)",
                        opacity: t.tier === "inactive" ? 0.55 : 0.95,
                      }}
                    />
                  ) : (
                    t.count
                  )}
                </div>

                <div
                  style={{
                    minWidth: 20,
                    height: 20,
                    borderRadius: 4,
                    background: "rgba(9, 13, 24, 0.85)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11.5,
                    fontWeight: 900,
                    color: t.tier === "inactive" ? "#94a3b8" : "#fde047",
                  }}
                >
                  {t.count}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: t.tier === "inactive" ? "#94a3b8" : "#f8fafc",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {t.nameKo}
                    {t.collabMatch && (
                      <span style={{ color: "#fde047", marginLeft: 4, fontSize: 10.5 }}>
                        #{t.collabMatch.groupId}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 10.5,
                      color: "#94a3b8",
                      display: "flex",
                      gap: 3,
                      flexWrap: "wrap",
                    }}
                  >
                    {t.breakpoints.map((bp, i) => (
                      <React.Fragment key={bp}>
                        {i > 0 && <span>/</span>}
                        <span
                          style={{
                            fontWeight: bp === t.activeBreakpoint ? 900 : 500,
                            color: bp === t.activeBreakpoint ? "#fde047" : "#64748b",
                          }}
                        >
                          {bp}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                  {progress && <div style={{ fontSize: 10, color: "#7dd3fc", lineHeight: 1.35 }}>{progress}</div>}
                </div>
              </div>
            );
          })
        )}
      </div>

      {viewedPlayer?.isHuman && viewedPlayer.eliminatedRank === null && (
        <BandControls me={viewedPlayer} traits={traits} />
      )}

      {hoveredTrait && (
        <div
          style={{
            padding: "9px 10px",
            borderTop: "1px solid rgba(245, 196, 81, 0.35)",
            background: "rgba(7, 11, 21, 0.96)",
            fontSize: 11.5,
            lineHeight: 1.45,
          }}
        >
          <div style={{ fontWeight: 800, color: "#fde047", marginBottom: 3 }}>
            {hoveredTrait.nameKo} ({hoveredTrait.count})
          </div>
          <div style={{ color: "#cbd5e1" }}>{hoveredTrait.descKo}</div>
        </div>
      )}
    </aside>
  );
};
