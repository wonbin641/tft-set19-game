import React, { useState } from "react";
import { COST_COLOR } from "@/components/common/theme";
import { getUnitImageUrl } from "@/game/assets";
import { ALL_GALAXIES, getGalaxyDef } from "@/game/augmentsAndGalaxies";
import { getChampionDef } from "@/game/champions";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { useGameStore } from "@/store/gameStore";
import { savedMatchInfo } from "@/store/persist";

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

const savedWhen = (at: number): string =>
  new Date(at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });

/** 시작 화면: 은하계를 고르고 경기를 시작하거나 이어 한다 */
export const Lobby: React.FC = () => {
  const { isMobile, isPortraitMobile } = useMobileViewport();
  const startNewTournament = useGameStore((s) => s.startNewTournament);
  const startAiSpectateMatch = useGameStore((s) => s.startAiSpectateMatch);
  const resumeSavedMatch = useGameStore((s) => s.resumeSavedMatch);
  const askConfirm = useGameStore((s) => s.askConfirm);
  const setAiLabOpen = useGameStore((s) => s.setAiLabOpen);
  const setMobileModalOpen = useGameStore((s) => s.setMobileModalOpen);
  const setMode = useGameStore((s) => s.setMode);
  const selectedLobbyGalaxy = useGameStore((s) => s.lobbyGalaxyId);
  const setSelectedLobbyGalaxy = useGameStore((s) => s.setLobbyGalaxy);
  const [saved] = useState(savedMatchInfo);

  const startNew = () => {
    const go = () => startNewTournament(selectedLobbyGalaxy);
    if (!saved) return go();
    askConfirm({
      title: "새 경기를 시작할까요?",
      text: `저장된 ${saved.stage}-${saved.round} 경기가 지워지고 새 경기로 바뀝니다.`,
      okLabel: "새로 시작",
      danger: true,
      onOk: go,
    });
  };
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
            gridTemplateColumns: isMobile ? "repeat(5, 1fr)" : "repeat(10, 1fr)",
            gap: isMobile ? 5 : 8,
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
              gridTemplateColumns: isPortraitMobile
                ? "repeat(2, 1fr)"
                : isMobile
                  ? "repeat(3, 1fr)"
                  : "repeat(5, 1fr)",
              gap: 6,
              maxHeight: isMobile ? 145 : 185,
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

        {saved && (
          <button
            className="hex-btn hex-btn-gold"
            style={{ width: "100%", marginTop: 14, padding: "12px 18px", fontSize: 14.5, fontWeight: 900 }}
            onClick={resumeSavedMatch}
          >
            ▶ 하던 경기 이어하기 ({saved.stage}-{saved.round} · 레벨 {saved.level} · 체력 {saved.hp} · {savedWhen(saved.savedAt)})
          </button>
        )}

        <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
          <button
            className="hex-btn hex-btn-gold"
            style={{ flex: 1.6, padding: "13px 18px", fontSize: 15, fontWeight: 900 }}
            onClick={startNew}
          >
            ⚔ 8인 토너먼트 시작 (나 vs 학습 AI 7인)
          </button>
          <button
            className="hex-btn hex-btn-cyan"
            style={{ flex: 1.6, padding: "13px 18px", fontSize: 14.5, fontWeight: 900 }}
            onClick={() => startAiSpectateMatch(selectedLobbyGalaxy)}
          >
            🤖 8인 AI 자율 대결 & 3×3 오버뷰 관전
          </button>
          <button
            className="hex-btn"
            style={{
              flex: 1,
              padding: "13px 14px",
              fontSize: 13.5,
              fontWeight: 800,
              borderColor: "#c084fc",
              color: "#f3e8ff",
            }}
            onClick={() => setAiLabOpen(true)}
          >
            🧠 AI 자가학습실
          </button>
          <button
            className="hex-btn"
            style={{
              flex: 1,
              padding: "13px 14px",
              fontSize: 13.5,
              fontWeight: 800,
              borderColor: "#38bdf8",
              color: "#e0f2fe",
            }}
            onClick={() => setMobileModalOpen(true)}
          >
            📱 휴대폰 실행·QR
          </button>
          <button
            className="hex-btn"
            style={{ flex: 1, padding: "13px 14px", fontSize: 13.5, fontWeight: 800 }}
            onClick={() => setMode("sandbox")}
          >
            🧪 자유 샌드박스
          </button>
        </div>
      </div>
    </div>
  );
};
