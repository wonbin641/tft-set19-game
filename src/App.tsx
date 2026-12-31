import React, { useEffect, useState } from "react";
import { getRoundKind, useGameStore } from "@/store/gameStore";
import { getGalaxyDef } from "@/game/augmentsAndGalaxies";
import { sfx } from "@/game/sound";
import { ArenaCanvas } from "@/components/ArenaCanvas";
import { SpectatorOverview3x3 } from "@/components/SpectatorOverview3x3";
import { AILearningModal } from "@/components/AILearningModal";
import { TraitSidebar } from "@/components/TraitSidebar";
import { ScoreboardSidebar } from "@/components/ScoreboardSidebar";
import { SandboxPanel } from "@/components/SandboxPanel";
import { BottomHud } from "@/components/BottomHud";
import { Overlays } from "@/components/Overlays";

declare global {
  interface Window {
    tftDesktop?: {
      isDesktop: boolean;
      openExternalBrowser: () => Promise<void>;
      toggleFullscreen: () => Promise<boolean>;
    };
  }
}

export const App: React.FC = () => {
  const [bgmOn, setBgmOn] = useState(false);
  const mode = useGameStore((s) => s.mode);
  const cameraView = useGameStore((s) => s.cameraView);
  const phase = useGameStore((s) => s.phase);
  const galaxyId = useGameStore((s) => s.galaxyId);
  const stage = useGameStore((s) => s.stage);
  const round = useGameStore((s) => s.round);
  const phaseTimer = useGameStore((s) => s.phaseTimer);
  const combatSpeed = useGameStore((s) => s.combatSpeed);
  const muted = useGameStore((s) => s.muted);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const scoutingPlayerId = useGameStore((s) => s.scoutingPlayerId);
  const combat = useGameStore((s) => s.combat);
  const playerCombats = useGameStore((s) => s.playerCombats);
  const toasts = useGameStore((s) => s.toasts);

  const setMode = useGameStore((s) => s.setMode);
  const setCameraView = useGameStore((s) => s.setCameraView);
  const setAiLabOpen = useGameStore((s) => s.setAiLabOpen);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  const setCombatSpeed = useGameStore((s) => s.setCombatSpeed);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const scoutPlayer = useGameStore((s) => s.scoutPlayer);
  const startCombatNow = useGameStore((s) => s.startCombatNow);
  const tickLoop = useGameStore((s) => s.tickLoop);

  // 60FPS 메인 게임 틱 루프
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const loop = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      tickLoop(dt);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [tickLoop]);

  // 실제 TFT 단축키 지원 (Tab: 3×3 8인 오버뷰 전환, 1~8: 전 페이즈 8인 자유 관전, D/F/E/W/Space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const st = useGameStore.getState();
      if (st.mode === "sandbox" || st.phase === "lobby" || st.phase === "gameover") return;

      const key = e.key.toLowerCase();
      if (key === "tab") {
        e.preventDefault();
        st.setCameraView(st.cameraView === "overview3x3" ? "single" : "overview3x3");
        return;
      }

      if (/^[1-8]$/.test(key)) {
        const idx = Number(key) - 1;
        const target = st.players[idx];
        if (target) {
          e.preventDefault();
          st.scoutPlayer(target.id);
        }
        return;
      }

      if (key === " " && st.phase === "planning") {
        e.preventDefault();
        st.startCombatNow();
        return;
      }

      if (st.mode !== "tournament") return;

      if (key === "d") {
        e.preventDefault();
        st.rerollShop();
      } else if (key === "f") {
        e.preventDefault();
        st.buyXp();
      } else if (key === "e" && st.selectedUnitUid) {
        e.preventDefault();
        st.sellUnit(st.selectedUnitUid);
      } else if (key === "w" && st.selectedUnitUid) {
        e.preventDefault();
        st.quickToggleUnitBoardBench(st.selectedUnitUid);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const galaxy = getGalaxyDef(galaxyId);
  const roundKind = getRoundKind(stage, round);
  const isMatchActive = (mode === "tournament" || mode === "ai_spectate") && phase !== "lobby";
  const scoutedPlayer =
    isMatchActive && scoutingPlayerId !== humanPlayerId
      ? players.find((p) => p.id === scoutingPlayerId)
      : null;
  const activeBinding = playerCombats[scoutingPlayerId];

  return (
    <div className="tft-root">
      {/* 상단 글로벌 헤더 */}
      <header className="tft-topbar">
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

        {/* 중앙 스테이지·라운드·페이즈·타이머 */}
        <div className="topbar-center">
          {isMatchActive ? (
            <div className="stage-banner">
              <span className="stage-num">
                스테이지 {stage}-{round}
              </span>
              <span
                className={`phase-tag ${
                  phase === "combat"
                    ? "phase-combat"
                    : phase === "planning"
                      ? "phase-planning"
                      : "phase-special"
                }`}
              >
                {phase === "planning"
                  ? roundKind === "pve"
                    ? "크립 정비"
                    : "전투 준비"
                  : phase === "combat"
                    ? cameraView === "overview3x3"
                      ? "⚔ 8전장 동시 교전 중"
                      : combat?.overtime
                        ? "⚡ 연장전 (URF)"
                        : `⚔ 교전 중 vs ${activeBinding?.opponentName ?? combat?.opponentName ?? ""}`
                    : phase === "augment"
                      ? "증강 선택"
                      : phase === "carousel"
                        ? "공동 선택"
                        : "정산 중"}
              </span>
              <span className="timer-pill">
                {phase === "combat" && combat
                  ? `${Math.max(0, Math.ceil(48 - combat.elapsed))}s`
                  : `${Math.max(0, Math.ceil(phaseTimer))}s`}
              </span>
              {phase === "planning" && (
                <button
                  className="hex-btn hex-btn-gold"
                  style={{ padding: "3px 10px", fontSize: 11.5 }}
                  onClick={startCombatNow}
                  title="스페이스바(Space)로도 즉시 전투를 시작할 수 있습니다"
                >
                  ▶ 즉시 전투 시작
                </button>
              )}
            </div>
          ) : mode === "sandbox" ? (
            <div className="stage-banner">
              <span className="stage-num">🧪 자유 배치 & 메타 덱 교전 시뮬레이터</span>
            </div>
          ) : (
            <div className="stage-banner">
              <span className="stage-num">🌌 은하계 매치 & 8인 AI 자가학습 로비</span>
            </div>
          )}
        </div>

        {/* 우측 3×3 오버뷰 / AI 학습실 / 배속 / 사운드 / 모드 전환 */}
        <div className="topbar-right">
          {isMatchActive && (
            <button
              className={`hex-btn ${cameraView === "overview3x3" ? "hex-btn-active" : "hex-btn-cyan"}`}
              onClick={() =>
                setCameraView(cameraView === "overview3x3" ? "single" : "overview3x3")
              }
              title="3×3 중앙 빈칸 8보드 하이 오버뷰 ↔ 단일 2.5D 전장 전환 (단축키: Tab)"
            >
              {cameraView === "overview3x3" ? "🔍 단일 전장 (Tab)" : "⊞ 3×3 오버뷰 (Tab)"}
            </button>
          )}

          <button
            className="hex-btn"
            style={{ borderColor: "#c084fc", color: "#f3e8ff" }}
            onClick={() => setAiLabOpen(true)}
            title="8인 AI 자가학습 ELO 리더보드·정책 진화·매치 기록실 열기"
          >
            🧠 AI 학습실
          </button>

          <div style={{ display: "flex", gap: 3 }}>
            {([1, 2, 4, 8] as const).map((spd) => (
              <button
                key={spd}
                className={`hex-btn ${combatSpeed === spd ? "hex-btn-active" : ""}`}
                style={{ padding: "4px 7px", fontSize: 11.5 }}
                onClick={() => setCombatSpeed(spd)}
              >
                {spd}×
              </button>
            ))}
          </div>

          <button
            className={`hex-btn ${bgmOn ? "hex-btn-active" : ""}`}
            onClick={() => setBgmOn(sfx.toggleBgm())}
            title="세트 19 프리즘 투어 신스웨이브 무대 배경음악 켜기/끄기"
          >
            {bgmOn ? "🎵 BGM ON" : "🎵 BGM"}
          </button>

          <button className="hex-btn" onClick={toggleMute} title="효과음 켜기/끄기">
            {muted ? "🔇 음소거" : "🔊 사운드"}
          </button>

          {mode !== "sandbox" ? (
            <>
              <button className="hex-btn hex-btn-cyan" onClick={() => setMode("sandbox")}>
                🧪 샌드박스
              </button>
              {phase !== "lobby" && (
                <button className="hex-btn" onClick={returnToLobby}>
                  로비
                </button>
              )}
            </>
          ) : (
            <button className="hex-btn hex-btn-gold" onClick={() => setMode("tournament")}>
              ⚔ 8인 토너먼트
            </button>
          )}

          {window.tftDesktop?.isDesktop && (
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

      {/* 중앙 메인 3단 그리드 */}
      <main className={`tft-middle ${mode === "sandbox" ? "tft-middle-sandbox" : ""}`}>
        <TraitSidebar />

        <section className="arena-container">
          {cameraView === "single" && scoutedPlayer && (
            <div className="scout-banner">
              <span>
                🔭 실시간 관전: {scoutedPlayer.avatarEmoji} {scoutedPlayer.name} (Lv.
                {scoutedPlayer.level} · {scoutedPlayer.gold}G
                {scoutedPlayer.elo ? ` · ELO ${scoutedPlayer.elo}` : ""})
              </span>
              <button
                className="hex-btn hex-btn-cyan"
                style={{ padding: "2px 9px", fontSize: 11 }}
                onClick={() => setCameraView("overview3x3")}
              >
                ⊞ 3×3 8인 오버뷰
              </button>
              {mode === "tournament" && (
                <button
                  className="hex-btn hex-btn-gold"
                  style={{ padding: "2px 9px", fontSize: 11 }}
                  onClick={() => scoutPlayer(humanPlayerId)}
                >
                  내 보드 복귀
                </button>
              )}
            </div>
          )}

          {isMatchActive && cameraView === "overview3x3" ? (
            <SpectatorOverview3x3 />
          ) : (
            <ArenaCanvas />
          )}
        </section>

        {mode === "sandbox" ? <SandboxPanel /> : <ScoreboardSidebar />}
      </main>

      {/* 하단 상점 & 대기석 & AI 관전 인스펙터 */}
      <BottomHud />

      {/* 토스트 알림 스택 */}
      {toasts.length > 0 && (
        <div className="toast-stack">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="toast-item"
              style={{
                borderLeftColor:
                  t.tone === "gold"
                    ? "#fbbf24"
                    : t.tone === "cyan"
                      ? "#38bdf8"
                      : t.tone === "purple"
                        ? "#c084fc"
                        : t.tone === "green"
                          ? "#4ade80"
                          : "#f43f5e",
              }}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}

      {/* 로비 / 증강 / 초밥집 / 결과 모달 */}
      <Overlays />

      {/* 8인 AI 자가학습 리그 & 플레이 기록 모달 */}
      <AILearningModal />
    </div>
  );
};
