import React, { useState } from "react";
import { COST_COLOR } from "@/components/common/theme";
import { getItemImageUrl, getUnitImageUrl } from "@/game/assets";
import { getChampionDef } from "@/game/champions";
import { BENCH_SLOTS } from "@/game/hex";
import { getItemDef } from "@/game/items";
import { useGameStore } from "@/store/gameStore";
import { type SpectateHudProps, useSpectated } from "./spectate";
import { useInspectedUnit } from "./useInspectedUnit";

/** 휴대폰: 다른 전략가를 볼 때의 아래쪽 화면 */
export const SpectateHudMobile: React.FC<SpectateHudProps> = ({ sp, human }) => {
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const mode = useGameStore((s) => s.mode);
  const cameraView = useGameStore((s) => s.cameraView);
  const players = useGameStore((s) => s.players);
  const autoNextMatch = useGameStore((s) => s.autoNextMatch);
  const selectedUnitUid = useGameStore((s) => s.selectedUnitUid);
  const selectUnit = useGameStore((s) => s.selectUnit);
  const scoutPlayer = useGameStore((s) => s.scoutPlayer);
  const setCameraView = useGameStore((s) => s.setCameraView);
  const setAutoNextMatch = useGameStore((s) => s.setAutoNextMatch);
  const setRosterModalOpen = useGameStore((s) => s.setRosterModalOpen);
  const { units, items, board, interest } = useSpectated(sp);
  const inspectedUnit = useInspectedUnit(sp);

  return (
    <footer className="tft-bottom tft-bottom-mobile">
      {/* 1열: 8인 AI 원탭 관전 스위처 + 8인 전체 덱·아이템 표 버튼 */}
      <div
        style={{
          display: "flex",
          gap: 4,
          overflowX: "auto",
          paddingBottom: 2,
        }}
      >
        <button
          className="hex-btn hex-btn-cyan"
          style={{ padding: "4px 8px", fontSize: 10.5, flexShrink: 0 }}
          onClick={() => setRosterModalOpen(true)}
        >
          📋 8인 덱·아이템
        </button>
        {mode === "tournament" && human && (
          <button
            className="hex-btn hex-btn-gold"
            style={{ padding: "4px 8px", fontSize: 11, flexShrink: 0 }}
            onClick={() => scoutPlayer(human.id)}
          >
            ↩ 내 보드
          </button>
        )}
        {players.map((p, idx) => {
          const active = p.id === sp.id;
          const dead = p.eliminatedRank !== null;
          return (
            <button
              key={p.id}
              className={`hex-btn ${active ? "hex-btn-active" : ""}`}
              style={{
                padding: "4px 7px",
                fontSize: 10.5,
                flexShrink: 0,
                opacity: dead ? 0.48 : 1,
                borderColor: active ? "#fde047" : p.avatarColor,
              }}
              onClick={() => {
                if (active) {
                  setCameraView(cameraView === "overview3x3" ? "single" : "overview3x3");
                } else {
                  scoutPlayer(p.id);
                }
              }}
            >
              #{idx + 1} {p.avatarEmoji} {dead ? `${p.eliminatedRank}위` : `♥${p.hp}`}
            </button>
          );
        })}
      </div>

      {/* 2열(항상 노출!): 현재 관전 중인 전략가의 전장 배치 챔피언 + 한글 이름 + 장착 아이템 아이콘 카드 */}
      <div
        style={{
          display: "flex",
          gap: 5,
          overflowX: "auto",
          padding: "3px 4px",
          borderRadius: 7,
          background: "rgba(8, 13, 25, 0.94)",
          border: "1px solid rgba(245, 196, 81, 0.3)",
        }}
      >
        {board.length === 0 ? (
          <span style={{ fontSize: 11, color: "#64748b", padding: "4px 6px" }}>
            배치된 챔피언 없음
          </span>
        ) : (
          board.map((u) => {
            const def = getChampionDef(u.defId);
            if (!def) return null;
            const isSelected = selectedUnitUid === u.uid;
            const borderCol = COST_COLOR[def.cost];
            return (
              <div
                key={u.uid}
                onClick={() => selectUnit(isSelected ? null : u.uid)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "3px 6px",
                  borderRadius: 7,
                  background: isSelected
                    ? "rgba(14, 116, 144, 0.42)"
                    : "rgba(15, 23, 42, 0.95)",
                  border: isSelected
                    ? "1.5px solid #38bdf8"
                    : `1px solid ${u.items.length > 0 ? borderCol : "rgba(148,163,184,0.28)"}`,
                  flexShrink: 0,
                }}
              >
                <div style={{ position: "relative", width: 34, height: 34 }}>
                  <img
                    src={getUnitImageUrl(def.id)}
                    alt={def.nameKo}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 6,
                      objectFit: "cover",
                      border: `2px solid ${borderCol}`,
                    }}
                  />
                  <span
                    style={{
                      position: "absolute",
                      left: 2,
                      top: -2,
                      fontSize: 8.5,
                      fontWeight: 900,
                      color: u.star === 3 ? "#fde047" : "#f8fafc",
                      textShadow: "0 1px 2px #000",
                    }}
                  >
                    {"★".repeat(u.star)}
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: 11, fontWeight: 900, color: "#f8fafc" }}>
                    {def.nameKo}
                  </span>
                  {u.items.length > 0 ? (
                    <div style={{ display: "flex", gap: 2 }}>
                      {u.items.map((iid, iIdx) => (
                        <img
                          key={`${iid}_${iIdx}`}
                          src={getItemImageUrl(iid)}
                          alt={getItemDef(iid)?.nameKo ?? ""}
                          style={{
                            width: 16,
                            height: 16,
                            borderRadius: 3,
                            background: "#090d16",
                            border: `1px solid ${getItemDef(iid)?.color ?? "#fde047"}`,
                          }}
                        />
                      ))}
                    </div>
                  ) : (
                    <span style={{ fontSize: 9, color: "#64748b" }}>노템</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 챔피언 탭 시 장착 아이템 한글 이름 & 상세 스탯 배너 즉시 표시! */}
      {inspectedUnit && (
        <div
          style={{
            padding: "6px 8px",
            borderRadius: 7,
            background: "rgba(9, 15, 29, 0.97)",
            border: `1.5px solid ${COST_COLOR[inspectedUnit.def.cost]}`,
            fontSize: 11,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ color: "#fde047" }}>
              {inspectedUnit.def.nameKo} {"★".repeat(inspectedUnit.star)} ({inspectedUnit.def.traitsKo.join("·")})
            </strong>
            <span style={{ color: "#cbd5e1", fontSize: 10 }}>
              HP {inspectedUnit.hp} · AD {inspectedUnit.ad} · 치명 {inspectedUnit.critChance}%/{inspectedUnit.critDamage}%
            </span>
          </div>
          {inspectedUnit.items.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {inspectedUnit.items.map((iid, i) => {
                const iDef = getItemDef(iid);
                return (
                  <span
                    key={i}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "2px 6px",
                      borderRadius: 5,
                      background: "rgba(19, 29, 52, 0.95)",
                      border: `1px solid ${iDef?.color ?? "#fde047"}`,
                      color: "#fde68a",
                      fontWeight: 800,
                      fontSize: 10.5,
                    }}
                  >
                    <img
                      src={getItemImageUrl(iid)}
                      alt=""
                      style={{ width: 16, height: 16, borderRadius: 3 }}
                    />
                    {iDef?.nameKo ?? iid}
                  </span>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: 10, color: "#64748b" }}>장착된 아이템 없음</div>
          )}
        </div>
      )}

      {/* 3열: 선택된 AI 실시간 요약 + 최신 전술 로그 + 대기석 토글 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          padding: "4px 7px",
          borderRadius: 7,
          background: "rgba(13, 20, 36, 0.94)",
          border: "1px solid rgba(56, 189, 248, 0.32)",
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 900,
              color: "#fde68a",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {sp.avatarEmoji} {sp.name} · <span style={{ color: "#7dd3fc" }}>{sp.aiCompNameKo ?? "유연 운영"}</span> · Lv.{sp.level} · {sp.gold}G(+{interest})
          </div>
          <div
            style={{
              fontSize: 10,
              color: "#cbd5e1",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            📜 {sp.decisionLog?.[0] ?? "실시간 AI 전술 판단 대기 중..."}
          </div>
        </div>

        <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
          {mode === "ai_spectate" && (
            <button
              className={`hex-btn ${autoNextMatch ? "hex-btn-active" : ""}`}
              style={{ padding: "4px 7px", fontSize: 10 }}
              onClick={() => setAutoNextMatch(!autoNextMatch)}
            >
              {autoNextMatch ? "🔁자동" : "⏸수동"}
            </button>
          )}
          <button
            className={`hex-btn ${mobileDetailOpen ? "hex-btn-cyan" : ""}`}
            style={{ padding: "4px 8px", fontSize: 10 }}
            onClick={() => setMobileDetailOpen((v) => !v)}
          >
            {mobileDetailOpen ? "▼ 닫기" : "▲ 대기석·로그"}
          </button>
        </div>
      </div>

      {/* 4열(펼침 시): 대기석 기물 + 미장착 아이템 + 전술 로그 상세 */}
      {mobileDetailOpen && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            padding: "6px 8px",
            borderRadius: 8,
            background: "rgba(9, 14, 26, 0.96)",
            border: "1px solid rgba(192, 132, 252, 0.35)",
          }}
        >
          {items.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {items.map((iid, idx) => {
                const iDef = getItemDef(iid);
                return (
                  <span
                    key={`${iid}_${idx}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 3,
                      padding: "1px 5px",
                      borderRadius: 4,
                      background: "rgba(19, 29, 52, 0.9)",
                      border: "1px solid rgba(148,163,184,0.3)",
                      fontSize: 10,
                      color: "#e2e8f0",
                    }}
                  >
                    <img src={getItemImageUrl(iid)} alt="" style={{ width: 14, height: 14 }} />
                    {iDef?.nameKo ?? iid}
                  </span>
                );
              })}
            </div>
          )}

          <div style={{ display: "flex", gap: 4, overflowX: "auto" }}>
            {Array.from({ length: BENCH_SLOTS }).map((_, slotIdx) => {
              const unit = units.find((u) => u.benchSlot === slotIdx);
              const def = unit ? getChampionDef(unit.defId) : undefined;
              return (
                <div
                  key={slotIdx}
                  onClick={() => selectUnit(unit ? unit.uid : null)}
                  style={{
                    width: 38,
                    height: 38,
                    minWidth: 38,
                    borderRadius: 6,
                    overflow: "hidden",
                    position: "relative",
                    background: "rgba(15,23,42,0.85)",
                    border: def
                      ? `1.5px solid ${COST_COLOR[def.cost]}`
                      : "1px dashed rgba(148,163,184,0.25)",
                  }}
                >
                  {unit && def && (
                    <>
                      <img
                        src={getUnitImageUrl(def.id)}
                        alt={def.nameKo}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                      <span
                        style={{
                          position: "absolute",
                          left: 2,
                          top: 0,
                          fontSize: 8.5,
                          fontWeight: 900,
                          color: "#fde047",
                          textShadow: "0 1px 2px #000",
                        }}
                      >
                        {"★".repeat(unit.star)}
                      </span>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div style={{ maxHeight: 72, overflowY: "auto", fontSize: 10.5, color: "#cbd5e1" }}>
            {(sp.decisionLog ?? []).slice(0, 5).map((line, i) => (
              <div key={i}>• {line}</div>
            ))}
          </div>
        </div>
      )}
    </footer>
  );
};
