import React, { useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { ALL_GALAXIES, getGalaxyDef } from "@/game/augmentsAndGalaxies";
import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import { getAugmentImageUrl, getItemImageUrl, getUnitImageUrl } from "@/game/assets";
import type { UnitCost } from "@/game/types";

const COST_COLOR: Record<UnitCost, string> = {
  1: "#94a3b8",
  2: "#22c55e",
  3: "#38bdf8",
  4: "#c084fc",
  5: "#f59e0b",
  7: "#fde047",
};

const SHOWCASE_HERO_IDS = [
  "DA_19_Ahri",
  "DA_AkaliKDA19",
  "DA_Aphelios19",
  "DA_Jinx19",
  "DA_Kayle19",
  "DA_Aurora19",
  "DA_Sona19",
  "DA_Smeech19",
  "DA_Rakan19",
  "DA_BaronNashor19",
];

export const Overlays: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const phase = useGameStore((s) => s.phase);
  const stage = useGameStore((s) => s.stage);
  const round = useGameStore((s) => s.round);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const augmentTier = useGameStore((s) => s.augmentTier);
  const augmentChoices = useGameStore((s) => s.augmentChoices);
  const augmentRerolled = useGameStore((s) => s.augmentRerolled);
  const carouselEntries = useGameStore((s) => s.carouselEntries);
  const carouselCanHumanPick = useGameStore((s) => s.carouselCanHumanPick);
  const carouselPickTimer = useGameStore((s) => s.carouselPickTimer);

  const startNewTournament = useGameStore((s) => s.startNewTournament);
  const setMode = useGameStore((s) => s.setMode);
  const chooseAugment = useGameStore((s) => s.chooseAugment);
  const rerollAugmentSlot = useGameStore((s) => s.rerollAugmentSlot);
  const pickCarouselEntry = useGameStore((s) => s.pickCarouselEntry);

  const [selectedLobbyGalaxy, setSelectedLobbyGalaxy] = useState<string>("galaxy-prismatic-tour");
  const [peekBoard, setPeekBoard] = useState(false);

  if (mode === "sandbox") return null;

  if (phase === "lobby") {
    const activeG =
      selectedLobbyGalaxy === "random" ? null : getGalaxyDef(selectedLobbyGalaxy);

    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 980 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: "#c084fc", letterSpacing: 1 }}>
                TEAMFIGHT TACTICS — SET 19 (19.2b)
              </div>
              <h1 style={{ fontSize: 27, fontWeight: 900, color: "#fde68a", marginTop: 4 }}>
                전략적 팀 전투 — 세트 19: 프리즘 투어
              </h1>
              <p style={{ fontSize: 13, color: "#cbd5e1", marginTop: 6, lineHeight: 1.55 }}>
                실제 19.2b 기물 94종 초상화 · 시너지 49종 & 공식 콜라보 40세트 · 은하계 25종 ·
                조합템/상징/오른 유물/찬란한 템 아이콘 · 2-1/3-2/4-2 증강 · 공동 선택 초밥집 · 메타 덱 AI 봇 7인 토너먼트
              </p>
            </div>
          </div>

          {/* 세트 19 대표 챔피언 초상화 쇼케이스 배너 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(10, 1fr)",
              gap: 8,
              marginTop: 14,
            }}
          >
            {SHOWCASE_HERO_IDS.map((id) => {
              const def = getChampionDef(id);
              if (!def) return null;
              return (
                <div
                  key={id}
                  style={{
                    borderRadius: 9,
                    overflow: "hidden",
                    border: `2px solid ${COST_COLOR[def.cost]}`,
                    position: "relative",
                    aspectRatio: "1 / 1",
                    background: "#0f172a",
                  }}
                  title={`${def.nameKo} (${def.cost}코스트)`}
                >
                  <img
                    src={getUnitImageUrl(id)}
                    alt={def.nameKo}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      inset: "auto 0 0 0",
                      background: "linear-gradient(180deg, transparent, rgba(5,8,18,0.92))",
                      fontSize: 10,
                      fontWeight: 800,
                      color: "#fff",
                      textAlign: "center",
                      padding: "6px 2px 3px",
                    }}
                  >
                    {def.nameKo}
                  </div>
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 14,
              padding: "14px 16px",
              borderRadius: 10,
              background: "rgba(15, 23, 42, 0.85)",
              border: "1px solid rgba(192, 132, 252, 0.4)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span style={{ fontWeight: 800, fontSize: 14, color: "#e9d5ff" }}>
                🌌 매치 은하계(포탈) 선택 (공식 25종)
              </span>
              <button
                className={`hex-btn ${selectedLobbyGalaxy === "random" ? "hex-btn-active" : ""}`}
                onClick={() => setSelectedLobbyGalaxy("random")}
              >
                🎲 무작위 공식 은하계 추첨
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(5, 1fr)",
                gap: 6,
                maxHeight: 185,
                overflowY: "auto",
                paddingRight: 4,
              }}
            >
              {ALL_GALAXIES.map((g) => (
                <button
                  key={g.id}
                  className={`hex-btn ${selectedLobbyGalaxy === g.id ? "hex-btn-active" : ""}`}
                  style={{
                    justifyContent: "flex-start",
                    padding: "7px 9px",
                    fontSize: 11.5,
                    textAlign: "left",
                  }}
                  onClick={() => setSelectedLobbyGalaxy(g.id)}
                >
                  {g.nameKo}
                </button>
              ))}
            </div>

            <div
              style={{
                marginTop: 10,
                padding: "9px 12px",
                borderRadius: 8,
                background: "rgba(7, 11, 21, 0.9)",
                border: "1px solid rgba(245, 196, 81, 0.3)",
                fontSize: 12.5,
                lineHeight: 1.48,
              }}
            >
              {activeG ? (
                <>
                  <div style={{ fontWeight: 900, color: "#fde047" }}>
                    [{activeG.nameKo}] ({activeG.nameEn})
                  </div>
                  <div style={{ color: "#f1f5f9", marginTop: 2 }}>{activeG.descKo}</div>
                  <div style={{ color: "#94a3b8", fontSize: 11.5, marginTop: 2 }}>
                    운영 팁: {activeG.adviceKo}
                  </div>
                </>
              ) : (
                <div style={{ color: "#e9d5ff", fontWeight: 700 }}>
                  실제 랭크 게임처럼 25종의 세트 19 은하계 중 하나가 매치 시작과 동시에 무작위로 개방됩니다!
                </div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
            <button
              className="hex-btn hex-btn-gold"
              style={{ flex: 2, padding: "13px 20px", fontSize: 15.5, fontWeight: 900 }}
              onClick={() => startNewTournament(selectedLobbyGalaxy)}
            >
              ⚔ 8인 토너먼트 게임 시작
            </button>
            <button
              className="hex-btn hex-btn-cyan"
              style={{ flex: 1, padding: "13px 18px", fontSize: 14.5, fontWeight: 800 }}
              onClick={() => setMode("sandbox")}
            >
              🧪 자유 배치 샌드박스 & 메타 실험실
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "augment") {
    if (peekBoard) {
      return (
        <div
          style={{
            position: "absolute",
            top: 58,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 55,
          }}
        >
          <button
            className="hex-btn hex-btn-gold"
            style={{ padding: "9px 18px", fontSize: 13.5 }}
            onClick={() => setPeekBoard(false)}
          >
            ✦ 증강 선택 화면으로 돌아가기 ({stage}-{round})
          </button>
        </div>
      );
    }

    const tierLabel =
      augmentTier === "prismatic" ? "프리즘 증강" : augmentTier === "gold" ? "골드 증강" : "실버 증강";

    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 880 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontSize: 12, color: "#c084fc", fontWeight: 800 }}>
                스테이지 {stage}-{round} 마법공학 증강
              </div>
              <h2 style={{ fontSize: 22, fontWeight: 900, color: "#fde68a", marginTop: 2 }}>
                {tierLabel}을 하나 선택하세요
              </h2>
            </div>
            <button className="hex-btn" onClick={() => setPeekBoard(true)}>
              👁 전장 확인하기
            </button>
          </div>

          <div className="augment-grid">
            {augmentChoices.map((aug, idx) => (
              <div
                key={`${aug.id}_${idx}`}
                className={`augment-card aug-${aug.tier}`}
                onClick={() => chooseAugment(idx)}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      marginBottom: 10,
                    }}
                  >
                    <img
                      src={getAugmentImageUrl(aug.id)}
                      alt={aug.nameKo}
                      style={{
                        width: 52,
                        height: 52,
                        minWidth: 52,
                        borderRadius: 10,
                        objectFit: "cover",
                        background: "#090d16",
                        border: `2px solid ${
                          aug.tier === "prismatic"
                            ? "#f0abfc"
                            : aug.tier === "gold"
                              ? "#fde047"
                              : "#cbd5e1"
                        }`,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          color:
                            aug.tier === "prismatic"
                              ? "#f0abfc"
                              : aug.tier === "gold"
                                ? "#fde047"
                                : "#cbd5e1",
                        }}
                      >
                        {aug.tier.toUpperCase()} AUGMENT
                      </div>
                      <div style={{ fontSize: 16.5, fontWeight: 900, color: "#ffffff", marginTop: 2 }}>
                        {aug.nameKo}
                      </div>
                    </div>
                    {aug.grantedEmblemId && (
                      <img
                        src={getItemImageUrl(aug.grantedEmblemId)}
                        alt=""
                        style={{ width: 26, height: 26, borderRadius: 6 }}
                      />
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#cbd5e1", lineHeight: 1.55 }}>
                    {aug.descKo}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button
                    className="hex-btn hex-btn-gold"
                    style={{ flex: 1 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      chooseAugment(idx);
                    }}
                  >
                    선택
                  </button>
                  <button
                    className="hex-btn"
                    disabled={augmentRerolled[idx]}
                    onClick={(e) => {
                      e.stopPropagation();
                      rerollAugmentSlot(idx);
                    }}
                    title="슬롯당 1회 새로운 증강으로 교체 가능"
                  >
                    🔄 {augmentRerolled[idx] ? "완료" : "교체"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 회전 공동 선택(초밥집) — 실제 캐릭터 초상화 + 아이템 아이콘 렌더링!
  if (phase === "carousel") {
    const radiusPx = 162;
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 680, textAlign: "center" }}>
          <div style={{ fontSize: 12, color: "#38bdf8", fontWeight: 800 }}>
            스테이지 {stage}-4 공동 선택 (초밥집)
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 900, color: "#fde68a", marginTop: 3 }}>
            {carouselCanHumanPick
              ? `원하는 챔피언 + 아이템을 클릭하여 획득하세요! (${Math.ceil(carouselPickTimer)}초)`
              : "하위 체력 전략가가 먼저 선택 중입니다... 잠시만 기다리세요!"}
          </h2>

          <div
            style={{
              position: "relative",
              width: 430,
              height: 430,
              margin: "18px auto 8px",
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
                width: 84,
                height: 84,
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
              const x = 215 + Math.cos(entry.angleRad) * radiusPx;
              const y = 215 + Math.sin(entry.angleRad) * radiusPx;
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
  }

  if (phase === "gameover") {
    const human = players.find((p) => p.id === humanPlayerId);
    const rank = human?.eliminatedRank ?? 1;
    const isWin = rank === 1;
    const finalStandings = [...players].sort(
      (a, b) => (a.eliminatedRank ?? 1) - (b.eliminatedRank ?? 1),
    );

    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 680 }}>
          <div style={{ textAlign: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 42 }}>{isWin ? "🏆" : rank <= 4 ? "🎖️" : "⚔️"}</div>
            <h2
              style={{
                fontSize: 28,
                fontWeight: 900,
                color: isWin ? "#fde047" : rank <= 4 ? "#38bdf8" : "#f8fafc",
              }}
            >
              최종 순위 {rank}위 {isWin ? "— 프리즘 투어 최종 우승!" : rank <= 4 ? "(순방 성공!)" : ""}
            </h2>
            <div style={{ fontSize: 12.5, color: "#94a3b8", marginTop: 4 }}>
              도달 스테이지: {stage}-{round}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 18 }}>
            {finalStandings.map((p, idx) => (
              <div
                key={p.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 12px",
                  borderRadius: 8,
                  background: p.isHuman ? "rgba(245, 196, 81, 0.16)" : "rgba(15, 23, 42, 0.8)",
                  border: p.isHuman
                    ? "1.5px solid #fbbf24"
                    : "1px solid rgba(148, 163, 184, 0.2)",
                }}
              >
                <span style={{ fontWeight: 800 }}>
                  #{p.eliminatedRank ?? idx + 1} {p.avatarEmoji} {p.name} (Lv.{p.level})
                </span>
                <span style={{ fontSize: 12, color: "#cbd5e1" }}>
                  {p.isHuman ? "플레이어" : p.aiCompNameKo}
                </span>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              className="hex-btn hex-btn-gold"
              style={{ flex: 1, padding: "11px", fontSize: 14 }}
              onClick={() => startNewTournament(selectedLobbyGalaxy)}
            >
              🔄 새 8인 토너먼트 시작
            </button>
            <button
              className="hex-btn"
              style={{ flex: 1, padding: "11px", fontSize: 14 }}
              onClick={() => useGameStore.getState().returnToLobby()}
            >
              🌌 은하계 로비로 이동
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
