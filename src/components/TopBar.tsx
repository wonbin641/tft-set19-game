import React, { useState } from "react";
import { getGalaxyDef } from "@/game/augmentsAndGalaxies";
import { sfx } from "@/game/sound";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { useGameStore } from "@/store/gameStore";
import { MatchClock } from "./MatchClock";

/** 위쪽 막대: 라운드와 시계, 화면 전환, 배속, 소리, 나가기 */
export const TopBar: React.FC<{ canInstall: boolean }> = ({ canInstall }) => {
  const { isMobile } = useMobileViewport();
  const [bgmOn, setBgmOn] = useState(false);
  const mode = useGameStore((s) => s.mode);
  const phase = useGameStore((s) => s.phase);
  const cameraView = useGameStore((s) => s.cameraView);
  const galaxyId = useGameStore((s) => s.galaxyId);
  const combatSpeed = useGameStore((s) => s.combatSpeed);
  const muted = useGameStore((s) => s.muted);
  const hasParkedMatch = useGameStore((s) => s.parkedMatch !== null && s.phase !== "lobby");
  const setMode = useGameStore((s) => s.setMode);
  const setCameraView = useGameStore((s) => s.setCameraView);
  const setAiLabOpen = useGameStore((s) => s.setAiLabOpen);
  const setMobileModalOpen = useGameStore((s) => s.setMobileModalOpen);
  const setRosterModalOpen = useGameStore((s) => s.setRosterModalOpen);
  const setCombatSpeed = useGameStore((s) => s.setCombatSpeed);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const askConfirm = useGameStore((s) => s.askConfirm);
  const returnToLobby = useGameStore((s) => s.returnToLobby);

  const galaxy = getGalaxyDef(galaxyId);
  const isMatchActive = mode !== "sandbox" && phase !== "lobby";

  const leave = () => {
    if (phase === "gameover") return returnToLobby();
    askConfirm({
      title: "경기에서 나갈까요?",
      text:
        mode === "ai_spectate"
          ? "AI 관전 경기는 저장되지 않습니다. 나가면 이 경기는 끝까지 볼 수 없습니다."
          : "지금까지의 경기는 저장됩니다. 시작 화면의 \"이어하기\"로 돌아올 수 있습니다.",
      okLabel: "로비로 나가기",
      danger: mode === "ai_spectate",
      onOk: returnToLobby,
    });
  };

  return (
    <header className={`tft-topbar ${isMobile ? "tft-topbar-mobile" : ""}`}>
      {!isMobile && (
        <div className="topbar-left">
          <div className="brand-pill">👑 TFT 세트 19: 프리즘 투어 (19.2b)</div>
          {isMatchActive && (
            <div className="galaxy-badge" title={galaxy.descKo}>
              🌌 {galaxy.nameKo}
            </div>
          )}
          {mode === "ai_spectate" && phase !== "lobby" && (
            <div
              className="galaxy-badge"
              style={{
                background: "rgba(14, 116, 144, 0.45)",
                borderColor: "#38bdf8",
                color: "#e0f2fe",
                fontWeight: 800,
              }}
            >
              🤖 8인 AI 자율학습 리그
            </div>
          )}
        </div>
      )}

      {/* 중앙 스테이지·라운드·페이즈·타이머 */}
      <div className="topbar-center" style={isMobile ? { gap: 5 } : undefined}>
        {isMatchActive ? (
          <MatchClock compact={isMobile} />
        ) : (
          <div className="stage-banner" style={isMobile ? { padding: "3px 8px" } : undefined}>
            <span className="stage-num" style={isMobile ? { fontSize: 12.5 } : undefined}>
              {mode === "sandbox" ? "🧪 샌드박스 시뮬레이터" : "👑 TFT 세트 19 (19.2b)"}
            </span>
          </div>
        )}
      </div>

      {/* 우측 3×3 오버뷰 / AI 학습실 / 휴대폰 QR / 배속 / 사운드 / 모드 전환 */}
      <div
        className="topbar-right"
        style={isMobile ? { gap: 4, flexWrap: "wrap", justifyContent: "flex-end" } : undefined}
      >
        {isMatchActive && (
          <>
            <button
              className={`hex-btn ${cameraView === "overview3x3" ? "hex-btn-active" : "hex-btn-cyan"}`}
              style={isMobile ? { padding: "4px 7px", fontSize: 11 } : undefined}
              onClick={() =>
                setCameraView(cameraView === "overview3x3" ? "single" : "overview3x3")
              }
            >
              {cameraView === "overview3x3"
                ? isMobile
                  ? "🔍 단일"
                  : "🔍 단일 전장 (Tab)"
                : isMobile
                  ? "⊞ 3×3"
                  : "⊞ 3×3 오버뷰 (Tab)"}
            </button>

            <button
              className="hex-btn hex-btn-gold"
              style={isMobile ? { padding: "4px 7px", fontSize: 11 } : undefined}
              onClick={() => setRosterModalOpen(true)}
              title="8명 전원의 배치 챔피언·별 등급·장착 아이템 한글명을 한눈에 크게 보기"
            >
              {isMobile ? "📋덱·템" : "📋 8인 덱·아이템"}
            </button>
          </>
        )}

        <div style={{ display: "flex", gap: 2 }}>
          {([1, 2, 4, 8] as const).map((spd) => (
            <button
              key={spd}
              className={`hex-btn ${combatSpeed === spd ? "hex-btn-active" : ""}`}
              style={{ padding: isMobile ? "4px 5px" : "4px 7px", fontSize: 11 }}
              onClick={() => setCombatSpeed(spd)}
            >
              {spd}×
            </button>
          ))}
        </div>

        <button
          className="hex-btn"
          style={{
            borderColor: "#c084fc",
            color: "#f3e8ff",
            padding: isMobile ? "4px 7px" : undefined,
            fontSize: isMobile ? 11 : undefined,
          }}
          onClick={() => setAiLabOpen(true)}
        >
          {isMobile ? "🧠학습" : "🧠 AI 학습실"}
        </button>

        <button
          className="hex-btn"
          style={{
            borderColor: "#38bdf8",
            color: "#e0f2fe",
            padding: isMobile ? "4px 7px" : undefined,
            fontSize: isMobile ? 11 : undefined,
          }}
          onClick={() => setMobileModalOpen(true)}
          title="휴대폰 카메라 QR 접속 및 홈 화면 앱 설치"
        >
          {canInstall ? "📲앱설치" : isMobile ? "📱앱/QR" : "📱 휴대폰·QR"}
        </button>

        {!isMobile && (
          <button
            className={`hex-btn ${bgmOn ? "hex-btn-active" : ""}`}
            onClick={() => setBgmOn(sfx.toggleBgm())}
          >
            {bgmOn ? "🎵 BGM ON" : "🎵 BGM"}
          </button>
        )}

        <button
          className="hex-btn"
          style={isMobile ? { padding: "4px 6px", fontSize: 11 } : undefined}
          onClick={toggleMute}
        >
          {muted ? "🔇" : isMobile ? "🔊" : "🔊 사운드"}
        </button>

        {mode !== "sandbox" ? (
          <>
            {!isMobile && (
              <button className="hex-btn hex-btn-cyan" onClick={() => setMode("sandbox")}>
                🧪 샌드박스
              </button>
            )}
            {phase !== "lobby" && (
              <button
                className="hex-btn"
                style={isMobile ? { padding: "4px 7px", fontSize: 11 } : undefined}
                onClick={leave}
              >
                로비
              </button>
            )}
          </>
        ) : (
          <button className="hex-btn hex-btn-gold" onClick={() => setMode("tournament")}>
            {hasParkedMatch ? (isMobile ? "⚔경기로" : "⚔ 하던 경기로 돌아가기") : isMobile ? "⚔토너먼트" : "⚔ 8인 토너먼트"}
          </button>
        )}

        {!isMobile && window.tftDesktop?.isDesktop && (
          <button
            className="hex-btn"
            onClick={() => void window.tftDesktop?.openExternalBrowser()}
            title="외부 Chrome/Edge 브라우저에서 열기"
          >
            🌐 브라우저
          </button>
        )}
      </div>
    </header>
  );
};
