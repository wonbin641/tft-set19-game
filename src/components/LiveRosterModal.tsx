import React, { useMemo } from "react";
import { getPlayerMaxInterest, useGameStore } from "@/store/gameStore";
import { buildDetailedStandingSnapshot } from "@/ai/learningLeague";
import { ChampionLoadoutStrip } from "@/components/ChampionLoadoutStrip";
import { useMobileViewport } from "@/hooks/useMobileViewport";

export const LiveRosterModal: React.FC = () => {
  const { isMobile } = useMobileViewport();
  const rosterModalOpen = useGameStore((s) => s.rosterModalOpen);
  const players = useGameStore((s) => s.players);
  const stage = useGameStore((s) => s.stage);
  const round = useGameStore((s) => s.round);
  const phase = useGameStore((s) => s.phase);
  const scoutingPlayerId = useGameStore((s) => s.scoutingPlayerId);
  const playerCombats = useGameStore((s) => s.playerCombats);

  const setRosterModalOpen = useGameStore((s) => s.setRosterModalOpen);
  const scoutPlayer = useGameStore((s) => s.scoutPlayer);
  const setCameraView = useGameStore((s) => s.setCameraView);

  const sortedPlayers = useMemo(() => {
    return [...players].sort((a, b) => {
      if (a.eliminatedRank !== null && b.eliminatedRank !== null) {
        return a.eliminatedRank - b.eliminatedRank;
      }
      if (a.eliminatedRank !== null) return 1;
      if (b.eliminatedRank !== null) return -1;
      return b.hp - a.hp;
    });
  }, [players]);

  if (!rosterModalOpen) return null;

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 70 }}
      onClick={() => setRosterModalOpen(false)}
    >
      <div
        className="modal-card"
        style={{ maxWidth: 1120, padding: isMobile ? "12px" : "20px 24px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            borderBottom: "1px solid rgba(245, 196, 81, 0.32)",
            paddingBottom: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: "#38bdf8" }}>
              LIVE 8-PLAYER CHAMPIONS · ITEMS · SYNERGIES · AUGMENTS
            </div>
            <h2 style={{ fontSize: isMobile ? 18 : 22, fontWeight: 900, color: "#fde68a", marginTop: 2 }}>
              📋 8인 실시간 배치 챔피언 & 장착 아이템 상세 현황 ({stage}-{round})
            </h2>
            <div style={{ fontSize: 11.5, color: "#cbd5e1", marginTop: 2 }}>
              챔피언 카드를 클릭(탭)하면 스킬과 장착 아이템 각각의 상세 효과 설명을 바로 확인할 수 있습니다.
            </div>
          </div>

          <button className="hex-btn" onClick={() => setRosterModalOpen(false)}>
            ✕ 닫기
          </button>
        </div>

        <div
          style={{
            marginTop: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
            maxHeight: isMobile ? "76dvh" : "72vh",
            overflowY: "auto",
            paddingRight: 4,
          }}
        >
          {sortedPlayers.map((p, idx) => {
            const isDead = p.eliminatedRank !== null;
            const isWatching = scoutingPlayerId === p.id;
            const binding = playerCombats[p.id];
            const interest = Math.min(
              getPlayerMaxInterest(p),
              Math.floor(Math.max(0, p.gold) / 10),
            );
            const unitsSource =
              p.units.length > 0 ? p.units : p.finalUnitsSnapshot ?? [];
            const itemSource =
              p.units.length > 0 || !p.finalItemBenchSnapshot
                ? p.itemBench
                : p.finalItemBenchSnapshot;
            const snap = buildDetailedStandingSnapshot(unitsSource, itemSource, p.augments);

            return (
              <div
                key={p.id}
                style={{
                  padding: isMobile ? "9px 10px" : "11px 14px",
                  borderRadius: 10,
                  background: isWatching
                    ? "rgba(14, 116, 144, 0.24)"
                    : "rgba(13, 20, 36, 0.92)",
                  border: isWatching
                    ? "1.5px solid #38bdf8"
                    : p.isHuman
                      ? "1.5px solid #fbbf24"
                      : "1px solid rgba(148, 163, 184, 0.24)",
                  opacity: isDead ? 0.72 : 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 900,
                        padding: "2px 7px",
                        borderRadius: 5,
                        background: p.avatarColor,
                        color: "#090d16",
                      }}
                    >
                      #{idx + 1}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 900, color: "#fde68a" }}>
                      {p.avatarEmoji} {p.name}
                    </span>
                    {p.elo && (
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          color: "#e9d5ff",
                          background: "rgba(88,28,135,0.45)",
                          padding: "1px 6px",
                          borderRadius: 4,
                        }}
                      >
                        ELO {p.elo}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: "#7dd3fc",
                        background: "rgba(14,116,144,0.28)",
                        padding: "1px 7px",
                        borderRadius: 4,
                      }}
                    >
                      {p.isHuman ? "👑 직접 플레이" : `🎯 ${p.aiCompNameKo ?? "유연 운영"}`}
                    </span>
                    <span style={{ fontSize: 11.5, color: "#cbd5e1", fontWeight: 700 }}>
                      Lv.{p.level} · 🪙 {p.gold}G(+{interest}) ·{" "}
                      <strong style={{ color: isDead ? "#94a3b8" : "#86efac" }}>
                        {isDead ? `💀 ${p.eliminatedRank}위 탈락` : `♥ ${p.hp} HP`}
                      </strong>
                    </span>
                    {phase === "combat" && binding && !isDead && (
                      <span style={{ fontSize: 11, color: "#fda4af", fontWeight: 800 }}>
                        ({binding.isPve ? `🐉 ${binding.opponentName}` : `⚔ vs ${binding.opponentName}`})
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      className="hex-btn hex-btn-cyan"
                      style={{ padding: "4px 9px", fontSize: 11 }}
                      onClick={() => {
                        scoutPlayer(p.id);
                        setCameraView("single");
                        setRosterModalOpen(false);
                      }}
                    >
                      🔍 이 전장 확대 관전
                    </button>
                  </div>
                </div>

                <ChampionLoadoutStrip
                  units={snap.finalBoard}
                  unequippedItems={snap.unequippedItems}
                  activeTraits={snap.activeTraits}
                  augments={snap.augmentsDetail}
                  showItemNames={true}
                  size={isMobile ? "md" : "lg"}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
