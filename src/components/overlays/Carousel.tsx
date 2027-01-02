import React from "react";
import { COST_COLOR } from "@/components/common/theme";
import { getItemImageUrl, getUnitImageUrl } from "@/game/assets";
import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { useGameStore } from "@/store/gameStore";

/** 공동 선택(초밥집). AI 관전에서는 전장을 가리지 않고 위쪽 띠로만 알린다 */
export const Carousel: React.FC = () => {
  const { isMobile } = useMobileViewport();
  const mode = useGameStore((s) => s.mode);
  const stage = useGameStore((s) => s.stage);
  const carouselEntries = useGameStore((s) => s.carouselEntries);
  const carouselCanHumanPick = useGameStore((s) => s.carouselCanHumanPick);
  const carouselPickTimer = useGameStore((s) => s.carouselPickTimer);
  const pickCarouselEntry = useGameStore((s) => s.pickCarouselEntry);

  if (mode === "ai_spectate") {
    return (
      <div
        style={{
          position: "absolute",
          top: 54,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 35,
          padding: "7px 18px",
          borderRadius: 999,
          background: "rgba(15, 23, 42, 0.94)",
          border: "1.5px solid #fde047",
          color: "#fde68a",
          fontSize: 12.5,
          fontWeight: 900,
          boxShadow: "0 8px 24px rgba(0,0,0,0.65)",
        }}
      >
        🎠 스테이지 {stage}-4 AI 공동 선택 드래프트 진행 중... ({Math.max(1, Math.ceil(carouselPickTimer))}초)
      </div>
    );
  }

  const wheelSize = isMobile ? 296 : 430;
  const centerPos = wheelSize * 0.5;
  const radiusPx = isMobile ? 110 : 162;
  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 680, textAlign: "center" }}>
        <div style={{ fontSize: 12, color: "#38bdf8", fontWeight: 800 }}>
          스테이지 {stage}-4 공동 선택 (초밥집)
        </div>
        <h2 style={{ fontSize: isMobile ? 17 : 22, fontWeight: 900, color: "#fde68a", marginTop: 3 }}>
          {carouselCanHumanPick
            ? `원하는 챔피언 + 아이템을 탭하여 획득하세요! (${Math.ceil(carouselPickTimer)}초)`
            : "다른 전략가가 먼저 고르는 중입니다... 잠시만 기다리세요!"}
        </h2>

        <div
          style={{
            position: "relative",
            width: wheelSize,
            height: wheelSize,
            margin: "14px auto 8px",
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(56,189,248,0.16) 0%, rgba(15,23,42,0.92) 66%, rgba(8,12,24,0.98) 100%)",
            border: "2px solid rgba(245, 196, 81, 0.5)",
            boxShadow: "inset 0 0 36px rgba(56, 189, 248, 0.25)",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              width: isMobile ? 64 : 84,
              height: isMobile ? 64 : 84,
              borderRadius: "50%",
              border: "2px dashed rgba(250, 204, 21, 0.65)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 12,
              fontWeight: 900,
              color: "#fde047",
            }}
          >
            {carouselCanHumanPick ? "PICK!" : "대기"}
          </div>

          {carouselEntries.map((entry) => {
            const champ = getChampionDef(entry.unitDefId);
            const item = getItemDef(entry.itemId);
            if (!champ || !item) return null;
            const x = centerPos + Math.cos(entry.angleRad) * radiusPx;
            const y = centerPos + Math.sin(entry.angleRad) * radiusPx;
            const taken = Boolean(entry.pickedByPlayerId);

            return (
              <button
                key={entry.id}
                disabled={taken || !carouselCanHumanPick}
                onClick={() => pickCarouselEntry(entry.id)}
                title={`${champ.nameKo} + ${item.nameKo}`}
                style={{
                  position: "absolute",
                  left: x,
                  top: y,
                  transform: "translate(-50%, -50%)",
                  width: 88,
                  padding: "6px 4px",
                  borderRadius: 12,
                  background: taken ? "rgba(15, 23, 42, 0.4)" : "rgba(19, 29, 53, 0.94)",
                  border: `2px solid ${taken ? "#334155" : COST_COLOR[champ.cost]}`,
                  opacity: taken ? 0.25 : 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 3,
                  boxShadow: taken ? "none" : "0 6px 16px rgba(0,0,0,0.7)",
                }}
              >
                <div style={{ position: "relative", width: 46, height: 46 }}>
                  <img
                    src={getUnitImageUrl(champ.id)}
                    alt={champ.nameKo}
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: "50%",
                      objectFit: "cover",
                      border: `2px solid ${COST_COLOR[champ.cost]}`,
                    }}
                  />
                  <img
                    src={getItemImageUrl(item.id)}
                    alt={item.nameKo}
                    style={{
                      position: "absolute",
                      right: -4,
                      bottom: -3,
                      width: 22,
                      height: 22,
                      borderRadius: 5,
                      border: `1.5px solid ${item.color}`,
                      background: "#090d16",
                    }}
                  />
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 900,
                    color: "#fff",
                    maxWidth: "100%",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {champ.nameKo}
                </span>
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 800,
                    color: item.color,
                    maxWidth: "100%",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {item.nameKo}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
