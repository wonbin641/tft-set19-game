import React, { useMemo, useState } from "react";
import { loadLeagueDb } from "@/ai/learningLeague";
import { COST_COLOR } from "@/components/common/theme";
import { getItemImageUrl, getUnitImageUrl } from "@/game/assets";
import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import { useGameStore } from "@/store/gameStore";
import { type SpectateHudProps, useSpectated } from "./spectate";
import { useInspectedUnit } from "./useInspectedUnit";

/** 다른 전략가를 볼 때의 아래쪽 화면: 덱과 아이템, AI 의 판단 기록 */
export const SpectateHud: React.FC<SpectateHudProps> = ({ sp, human }) => {
  const [spectateRackMode, setSpectateRackMode] = useState<"board" | "bench">("board");
  const mode = useGameStore((s) => s.mode);
  const players = useGameStore((s) => s.players);
  const leagueRevision = useGameStore((s) => s.leagueRevision);
  const autoNextMatch = useGameStore((s) => s.autoNextMatch);
  const selectedUnitUid = useGameStore((s) => s.selectedUnitUid);
  const selectUnit = useGameStore((s) => s.selectUnit);
  const scoutPlayer = useGameStore((s) => s.scoutPlayer);
  const setAutoNextMatch = useGameStore((s) => s.setAutoNextMatch);
  const setAiLabOpen = useGameStore((s) => s.setAiLabOpen);
  const setRosterModalOpen = useGameStore((s) => s.setRosterModalOpen);
  const { units, items, board, interest, boardCount, maxTeam } = useSpectated(sp);
  const inspectedUnit = useInspectedUnit(sp);

  const watchedAgentProfile = useMemo(() => {
    void leagueRevision;
    return loadLeagueDb().agents.find((a) => a.id === sp.agentId) ?? null;
  }, [sp.agentId, leagueRevision]);

  const cycleSpectate = (delta: number) => {
    const at = players.findIndex((p) => p.id === sp.id);
    const next = players[(at + delta + players.length) % players.length];
    if (next) scoutPlayer(next.id);
  };

  return (
    <footer className="tft-bottom">
      {/* 상단 스트립: [전장 배치 기물 & 장착 아이템 상세 카드] <-> [대기석 9칸 & 미장착 아이템] 전환 + 8인 스위처 */}
      <div
        className="bench-strip"
        style={{ gridTemplateColumns: "1fr 315px" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            overflowX: "auto",
            height: 62,
            padding: "3px 6px",
            borderRadius: 7,
            background: "rgba(6, 10, 20, 0.85)",
            border: "1px solid rgba(245, 196, 81, 0.32)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 3, flexShrink: 0 }}>
            <button
              className={`hex-btn ${spectateRackMode === "board" ? "hex-btn-active" : ""}`}
              style={{ padding: "2px 7px", fontSize: 10 }}
              onClick={() => setSpectateRackMode("board")}
            >
              ⚔ 배치기물·템 ({board.length})
            </button>
            <button
              className={`hex-btn ${spectateRackMode === "bench" ? "hex-btn-active" : ""}`}
              style={{ padding: "2px 7px", fontSize: 10 }}
              onClick={() => setSpectateRackMode("bench")}
            >
              🪑 대기석·보유템
            </button>
          </div>

          {spectateRackMode === "board" ? (
            board.length === 0 ? (
              <span style={{ fontSize: 11.5, color: "#64748b", paddingLeft: 8 }}>
                현재 전장에 배치된 챔피언이 없습니다.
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
                    title={`${def.nameKo} ${"★".repeat(u.star)}\n장착 아이템: ${
                      u.items.length > 0
                        ? u.items.map((iid) => getItemDef(iid)?.nameKo ?? iid).join(", ")
                        : "없음"
                    }`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "4px 7px",
                      borderRadius: 7,
                      background: isSelected
                        ? "rgba(14, 116, 144, 0.42)"
                        : "rgba(15, 23, 42, 0.94)",
                      border: isSelected
                        ? "1.5px solid #38bdf8"
                        : `1.5px solid ${u.items.length > 0 ? borderCol : "rgba(148,163,184,0.26)"}`,
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ position: "relative", width: 40, height: 40 }}>
                      <img
                        src={getUnitImageUrl(def.id)}
                        alt={def.nameKo}
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 7,
                          objectFit: "cover",
                          border: `2px solid ${borderCol}`,
                        }}
                      />
                      <span
                        style={{
                          position: "absolute",
                          left: 2,
                          top: -2,
                          fontSize: 9.5,
                          fontWeight: 900,
                          color: u.star === 3 ? "#fde047" : "#f8fafc",
                          textShadow: "0 1px 3px #000",
                        }}
                      >
                        {"★".repeat(u.star)}
                      </span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 900, color: "#f8fafc" }}>
                        {def.nameKo}
                      </span>
                      {u.items.length > 0 ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                          {u.items.map((iid, iIdx) => {
                            const iDef = getItemDef(iid);
                            return (
                              <span
                                key={`${iid}_${iIdx}`}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 2,
                                  padding: "1px 4px",
                                  borderRadius: 4,
                                  background: "#090d16",
                                  border: `1px solid ${iDef?.color ?? "#fde047"}`,
                                  fontSize: 9.5,
                                  fontWeight: 700,
                                  color: "#fde68a",
                                }}
                              >
                                <img
                                  src={getItemImageUrl(iid)}
                                  alt={iDef?.nameKo ?? ""}
                                  style={{ width: 15, height: 15, borderRadius: 3 }}
                                />
                                {iDef?.nameKo ?? iid}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <span style={{ fontSize: 9.5, color: "#64748b" }}>장착 아이템 없음</span>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : (
            <>
              {items.map((itemId, idx) => {
                const def = getItemDef(itemId);
                if (!def) return null;
                return (
                  <div
                    key={`${itemId}_${idx}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "4px 7px",
                      borderRadius: 6,
                      background: "#131d33",
                      border: `1.5px solid ${def.color}`,
                      flexShrink: 0,
                    }}
                    title={def.descKo}
                  >
                    <img
                      src={getItemImageUrl(def.id)}
                      alt={def.nameKo}
                      style={{ width: 22, height: 22, borderRadius: 4 }}
                    />
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: "#fde68a" }}>
                      {def.nameKo}
                    </span>
                  </div>
                );
              })}
              {units
                .filter((u) => u.benchSlot !== null)
                .map((unit) => {
                  const def = getChampionDef(unit.defId);
                  if (!def) return null;
                  return (
                    <div
                      key={unit.uid}
                      onClick={() => selectUnit(unit.uid)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "3px 7px",
                        borderRadius: 6,
                        background: "rgba(15, 23, 42, 0.9)",
                        border: `1.5px solid ${COST_COLOR[def.cost]}`,
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      <img
                        src={getUnitImageUrl(def.id)}
                        alt={def.nameKo}
                        style={{ width: 28, height: 28, borderRadius: 5 }}
                      />
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: "#f8fafc" }}>
                        {def.nameKo} {"★".repeat(unit.star)}
                      </span>
                    </div>
                  );
                })}
            </>
          )}
        </div>

        {/* 우측 8인 자유 관전 순환 컨트롤 + 전체 덱·아이템 표 */}
        <div
          style={{
            height: 62,
            padding: "5px 9px",
            borderRadius: 7,
            background: "rgba(11, 17, 30, 0.92)",
            border: "1px solid rgba(56, 189, 248, 0.4)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4 }}>
            <button
              className="hex-btn hex-btn-gold"
              style={{ padding: "2px 7px", fontSize: 10.5 }}
              onClick={() => setRosterModalOpen(true)}
            >
              📋 8인 전체 덱·아이템 크게 보기
            </button>
            {mode === "tournament" && human && (
              <button
                className="hex-btn hex-btn-cyan"
                style={{ padding: "2px 7px", fontSize: 10 }}
                onClick={() => scoutPlayer(human.id)}
              >
                ↩ 내 보드
              </button>
            )}
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <button
              className="hex-btn"
              style={{ flex: 1, padding: "2px 6px", fontSize: 10.5 }}
              onClick={() => cycleSpectate(-1)}
            >
              ◀ 이전 전략가
            </button>
            <button
              className="hex-btn"
              style={{ flex: 1, padding: "2px 6px", fontSize: 10.5 }}
              onClick={() => cycleSpectate(1)}
            >
              다음 전략가 ▶
            </button>
          </div>
        </div>
      </div>

      {/* 하단 메인 관전 행: 에이전트 프로필 | 학습 정책 & 전술 로그 | 선택 기물 인스펙터 */}
      <div className="shop-bar">
        {/* 좌측: 관전 대상 AI 에이전트 경제 & 목표 덱 */}
        <div
          style={{
            borderRadius: 8,
            background: "rgba(13, 20, 36, 0.94)",
            border: "1px solid rgba(56, 189, 248, 0.32)",
            padding: "8px 10px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            fontSize: 11.5,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontWeight: 900, color: "#fde68a", fontSize: 13 }}>
              {sp.avatarEmoji} {sp.name}
            </span>
            {sp.elo && (
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 900,
                  color: "#c084fc",
                  background: "rgba(88, 28, 135, 0.4)",
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                ELO {sp.elo}
              </span>
            )}
          </div>
          <div style={{ fontSize: 11, color: "#7dd3fc", fontWeight: 800 }}>
            🎯 목표 덱: {sp.aiCompNameKo ?? "유연 운영"}
          </div>
          <div style={{ fontSize: 11, color: "#cbd5e1" }}>
            Lv.{sp.level} ({boardCount}/{maxTeam}명) · 🪙{" "}
            <strong style={{ color: "#fde047" }}>{sp.gold}G</strong> (이자 +{interest}) · ♥{" "}
            <strong style={{ color: "#86efac" }}>{sp.hp}</strong>
          </div>
          <div style={{ display: "flex", gap: 5 }}>
            <button
              className="hex-btn hex-btn-cyan"
              style={{ flex: 1, padding: "3px 6px", fontSize: 10.5 }}
              onClick={() => setAiLabOpen(true)}
            >
              🧠 AI 학습실·기록
            </button>
            {mode === "ai_spectate" && (
              <button
                className={`hex-btn ${autoNextMatch ? "hex-btn-active" : ""}`}
                style={{ padding: "3px 7px", fontSize: 10.5 }}
                onClick={() => setAutoNextMatch(!autoNextMatch)}
                title="매치 종료 후 다음 세대 AI 자율 대결 자동 시작"
              >
                {autoNextMatch ? "🔁 자동연속 ON" : "🔁 자동연속 OFF"}
              </button>
            )}
          </div>
        </div>

        {/* 중앙: 학습된 6차원 전술 정책 & 실시간 의사결정 기록 */}
        <div
          style={{
            borderRadius: 8,
            background: "rgba(11, 17, 30, 0.94)",
            border: "1px solid rgba(192, 132, 252, 0.3)",
            padding: "7px 11px",
            display: "grid",
            gridTemplateColumns: "230px 1fr",
            gap: 12,
            minWidth: 0,
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div style={{ fontSize: 10.5, fontWeight: 900, color: "#e9d5ff" }}>
              진화 정책 파라미터 ({sp.archetypeLabel ?? "AI 전략가"})
            </div>
            {watchedAgentProfile ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3px 8px" }}>
                {(
                  [
                    ["이자", watchedAgentProfile.policy.econGreed, "#fde047"],
                    ["레벨", watchedAgentProfile.policy.levelAggression, "#38bdf8"],
                    ["리롤", watchedAgentProfile.policy.rollDiscipline, "#fb923c"],
                    ["슬램", watchedAgentProfile.policy.slamReadiness, "#f43f5e"],
                    ["피벗", watchedAgentProfile.policy.flexPivot, "#2dd4bf"],
                    ["배치", watchedAgentProfile.policy.positioningCare, "#c084fc"],
                  ] as const
                ).map(([lbl, val, col]) => (
                  <div key={lbl} style={{ fontSize: 9.8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", color: "#94a3b8" }}>
                      <span>{lbl}</span>
                      <span style={{ color: col, fontWeight: 800 }}>{Math.round(val * 100)}%</span>
                    </div>
                    <div style={{ height: 4, background: "#090d16", borderRadius: 3, overflow: "hidden" }}>
                      <div style={{ width: `${Math.round(val * 100)}%`, height: "100%", background: col }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 11, color: "#64748b" }}>정책 데이터 동기화 중...</div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              minWidth: 0,
              minHeight: 0,
              overflowY: "auto",
              borderLeft: "1px solid rgba(148,163,184,0.18)",
              paddingLeft: 10,
              gap: 3,
            }}
          >
            <div style={{ fontSize: 10.5, fontWeight: 900, color: "#38bdf8", flexShrink: 0, lineHeight: 1.35 }}>
              📜 실시간 AI 전술 판단 & 학습 로그
            </div>
            {(sp.decisionLog && sp.decisionLog.length > 0
              ? sp.decisionLog
              : ["전술 로그 기록 대기 중..."]
            ).map((line, i) => (
              <div
                key={i}
                style={{
                  fontSize: 10.8,
                  lineHeight: 1.35,
                  flexShrink: 0,
                  color: i === 0 ? "#fde68a" : "#cbd5e1",
                  fontWeight: i === 0 ? 800 : 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                • {line}
              </div>
            ))}
          </div>
        </div>

        {/* 우측: 선택된 기물 인스펙터 */}
        <div
          style={{
            borderRadius: 8,
            background: "rgba(13, 20, 36, 0.94)",
            border: "1px solid rgba(148, 163, 184, 0.24)",
            padding: "6px 9px",
            display: "flex",
            alignItems: "center",
            gap: 9,
            fontSize: 11,
          }}
        >
          {inspectedUnit ? (
            <>
              <img
                src={getUnitImageUrl(inspectedUnit.def.id)}
                alt={inspectedUnit.def.nameKo}
                style={{
                  width: 52,
                  height: 52,
                  minWidth: 52,
                  borderRadius: 8,
                  objectFit: "cover",
                  border: `2px solid ${COST_COLOR[inspectedUnit.def.cost]}`,
                }}
              />
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2.5 }}>
                <div style={{ fontWeight: 900, fontSize: 12, color: "#fde68a" }}>
                  {inspectedUnit.def.nameKo} {"★".repeat(inspectedUnit.star)}
                </div>
                <div style={{ fontSize: 9.8, color: "#cbd5e1" }}>
                  HP {inspectedUnit.hp} · AD {inspectedUnit.ad} · AP {inspectedUnit.ap} · 공속{" "}
                  {inspectedUnit.as} · 치명{" "}
                  <strong style={{ color: "#fde047" }}>
                    {inspectedUnit.critChance}%/{inspectedUnit.critDamage}%
                  </strong>
                </div>
                {inspectedUnit.items.length > 0 ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                    {inspectedUnit.items.map((iid, i) => {
                      const iDef = getItemDef(iid);
                      return (
                        <span
                          key={i}
                          title={iDef?.descKo}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 3,
                            padding: "1px 5px",
                            borderRadius: 4,
                            background: "#090d16",
                            border: `1px solid ${iDef?.color ?? "#fde047"}`,
                            fontSize: 9.5,
                            fontWeight: 800,
                            color: "#fde68a",
                          }}
                        >
                          <img
                            src={getItemImageUrl(iid)}
                            alt=""
                            style={{ width: 14, height: 14, borderRadius: 2 }}
                          />
                          {iDef?.nameKo ?? iid}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ fontSize: 9.5, color: "#64748b" }}>장착 아이템 없음</div>
                )}
              </div>
            </>
          ) : (
            <div
              style={{
                width: "100%",
                textAlign: "center",
                color: "#64748b",
                lineHeight: 1.45,
              }}
            >
              관전 중인 전장·대기석의 챔피언을 클릭하면
              <br />
              19.2b 상세 스탯과 스킬이 표시됩니다.
            </div>
          )}
        </div>
      </div>
    </footer>
  );
};
