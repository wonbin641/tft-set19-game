import React, { useEffect, useState } from "react";
import { getRoundKind, useGameStore } from "@/store/gameStore";
import { getGalaxyDef } from "@/game/augmentsAndGalaxies";
import { sfx } from "@/game/sound";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { ArenaCanvas } from "@/components/ArenaCanvas";
import { SpectatorOverview3x3 } from "@/components/SpectatorOverview3x3";
import { AILearningModal } from "@/components/AILearningModal";
import { LiveRosterModal } from "@/components/LiveRosterModal";
import {
  type BeforeInstallPromptEvent,
  MobileAccessModal,
} from "@/components/MobileAccessModal";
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
      getServerUrl?: () => Promise<string>;
      getAppVersion?: () => Promise<string>;
      getLanStatus?: () => Promise<{ enabled: boolean; urls: string[] }>;
      toggleLanServer?: (enable: boolean) => Promise<{ enabled: boolean; urls: string[] }>;
    };
  }
}

export const App: React.FC = () => {
  const { isMobile } = useMobileViewport();
  const [bgmOn, setBgmOn] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState<"none" | "traits" | "scoreboard">("none");
  const [mobileHudCollapsed, setMobileHudCollapsed] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const mode = useGameStore((s) => s.mode);
  const cameraView = useGameStore((s) => s.cameraView);
  const phase = useGameStore((s) => s.phase);
  const galaxyId = useGameStore((s) => s.galaxyId);
  const stage = useGameStore((s) => s.stage);
  const round = useGameStore((s) => s.round);
  const phaseTimer = useGameStore((s) => s.phaseTimer);
  const combatSpeed = useGameStore((s) => s.combatSpeed);
  const muted = useGameStore((s) => s.muted);
  const mobileModalOpen = useGameStore((s) => s.mobileModalOpen);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const scoutingPlayerId = useGameStore((s) => s.scoutingPlayerId);
  const combat = useGameStore((s) => s.combat);
  const playerCombats = useGameStore((s) => s.playerCombats);
  const toasts = useGameStore((s) => s.toasts);

  const setMode = useGameStore((s) => s.setMode);
  const setCameraView = useGameStore((s) => s.setCameraView);
  const setAiLabOpen = useGameStore((s) => s.setAiLabOpen);
  const setMobileModalOpen = useGameStore((s) => s.setMobileModalOpen);
  const setRosterModalOpen = useGameStore((s) => s.setRosterModalOpen);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  const setCombatSpeed = useGameStore((s) => s.setCombatSpeed);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const scoutPlayer = useGameStore((s) => s.scoutPlayer);
  const startCombatNow = useGameStore((s) => s.startCombatNow);
  const tickLoop = useGameStore((s) => s.tickLoop);

  // URL 딥링크(?mode=ai_spectate) 접속 시 휴대폰에서 즉시 8인 AI 자율 대결 & 3×3 오버뷰 시작!
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reqMode = params.get("mode") || window.location.hash.replace(/^#/, "");
    if (reqMode === "ai_spectate") {
      const st = useGameStore.getState();
      if (st.phase === "lobby") {
        st.startAiSpectateMatch("random");
      }
    }
  }, []);

  // 모바일 첫 터치 오디오 잠금 해제 & PWA 설치 프롬프트 캡처
  useEffect(() => {
    const unlockOnce = () => {
      sfx.unlock();
    };
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("pointerdown", unlockOnce, { once: true });
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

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

  const handleTriggerInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    setInstallPrompt(null);
  };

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
      {/* 상단 글로벌 헤더 (모바일/데스크톱 자동 최적화) */}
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
            <div
              className="stage-banner"
              style={isMobile ? { padding: "3px 8px", gap: 6 } : undefined}
            >
              <span className="stage-num" style={isMobile ? { fontSize: 12.5 } : undefined}>
                {isMobile ? `${stage}-${round}` : `스테이지 ${stage}-${round}`}
              </span>
              <span
                className={`phase-tag ${
                  phase === "combat"
                    ? "phase-combat"
                    : phase === "planning"
                      ? "phase-planning"
                      : "phase-special"
                }`}
                style={isMobile ? { fontSize: 10.5, padding: "1px 6px" } : undefined}
              >
                {phase === "planning"
                  ? roundKind === "pve"
                    ? "크립 정비"
                    : "준비"
                  : phase === "combat"
                    ? cameraView === "overview3x3"
                      ? isMobile
                        ? "⚔ 8전장 교전"
                        : "⚔ 8전장 동시 교전 중"
                      : combat?.overtime
                        ? "⚡ URF"
                        : isMobile
                          ? "⚔ 교전 중"
                          : `⚔ 교전 중 vs ${activeBinding?.opponentName ?? combat?.opponentName ?? ""}`
                    : phase === "augment"
                      ? "증강"
                      : phase === "carousel"
                        ? "초밥집"
                        : "정산"}
              </span>
              <span
                className="timer-pill"
                style={isMobile ? { fontSize: 12.5, minWidth: 28 } : undefined}
              >
                {phase === "combat" && combat
                  ? `${Math.max(0, Math.ceil(48 - combat.elapsed))}s`
                  : `${Math.max(0, Math.ceil(phaseTimer))}s`}
              </span>
              {phase === "planning" && (
                <button
                  className="hex-btn hex-btn-gold"
                  style={{ padding: isMobile ? "2px 7px" : "3px 10px", fontSize: 11 }}
                  onClick={startCombatNow}
                >
                  {isMobile ? "▶시작" : "▶ 즉시 전투 시작"}
                </button>
              )}
            </div>
          ) : mode === "sandbox" ? (
            <div className="stage-banner" style={isMobile ? { padding: "3px 8px" } : undefined}>
              <span className="stage-num" style={isMobile ? { fontSize: 12.5 } : undefined}>
                🧪 샌드박스 시뮬레이터
              </span>
            </div>
          ) : (
            <div className="stage-banner" style={isMobile ? { padding: "3px 8px" } : undefined}>
              <span className="stage-num" style={isMobile ? { fontSize: 12.5 } : undefined}>
                👑 TFT 세트 19 (19.2b)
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
            {installPrompt ? "📲앱설치" : isMobile ? "📱앱/QR" : "📱 휴대폰·QR"}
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
                  onClick={returnToLobby}
                >
                  로비
                </button>
              )}
            </>
          ) : (
            <button className="hex-btn hex-btn-gold" onClick={() => setMode("tournament")}>
              {isMobile ? "⚔토너먼트" : "⚔ 8인 토너먼트"}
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

      {/* 중앙 메인 영역: 데스크톱은 3단 그리드, 모바일은 전장 100% + 슬라이드 드로어 */}
      <main
        className={`tft-middle ${
          isMobile
            ? "tft-middle-mobile"
            : mode === "sandbox"
              ? "tft-middle-sandbox"
              : ""
        }`}
      >
        {!isMobile && <TraitSidebar />}

        <section className="arena-container">
          {cameraView === "single" && scoutedPlayer && (
            <div className="scout-banner">
              <span>
                🔭 {scoutedPlayer.avatarEmoji} {scoutedPlayer.name} (Lv.{scoutedPlayer.level} ·{" "}
                {scoutedPlayer.gold}G
                {!isMobile && scoutedPlayer.elo ? ` · ELO ${scoutedPlayer.elo}` : ""})
              </span>
              <button
                className="hex-btn hex-btn-cyan"
                style={{ padding: "2px 8px", fontSize: 10.5 }}
                onClick={() => setCameraView("overview3x3")}
              >
                ⊞ 3×3
              </button>
              {mode === "tournament" && (
                <button
                  className="hex-btn hex-btn-gold"
                  style={{ padding: "2px 8px", fontSize: 10.5 }}
                  onClick={() => scoutPlayer(humanPlayerId)}
                >
                  내 보드
                </button>
              )}
            </div>
          )}

          {/* 모바일 전용 플로팅 시너지 / 순위·딜량 / 전체화면 토글 버튼 */}
          {isMobile && phase !== "lobby" && (
            <>
              <button
                className={`hex-btn ${mobileDrawer === "traits" ? "hex-btn-active" : ""}`}
                style={{
                  position: "absolute",
                  left: 6,
                  bottom: 8,
                  zIndex: 22,
                  padding: "4px 8px",
                  fontSize: 10.5,
                  background: "rgba(9, 14, 26, 0.88)",
                }}
                onClick={() =>
                  setMobileDrawer((d) => (d === "traits" ? "none" : "traits"))
                }
              >
                ✦ 시너지
              </button>

              <div
                style={{
                  position: "absolute",
                  right: 6,
                  bottom: 8,
                  zIndex: 22,
                  display: "flex",
                  gap: 4,
                }}
              >
                <button
                  className="hex-btn"
                  style={{
                    padding: "4px 8px",
                    fontSize: 10.5,
                    background: "rgba(9, 14, 26, 0.88)",
                  }}
                  onClick={() => setMobileHudCollapsed((v) => !v)}
                >
                  {mobileHudCollapsed ? "▲ 관전창" : "▼ 전체화면"}
                </button>
                <button
                  className={`hex-btn ${mobileDrawer === "scoreboard" ? "hex-btn-active" : ""}`}
                  style={{
                    padding: "4px 8px",
                    fontSize: 10.5,
                    background: "rgba(9, 14, 26, 0.88)",
                  }}
                  onClick={() =>
                    setMobileDrawer((d) => (d === "scoreboard" ? "none" : "scoreboard"))
                  }
                >
                  {mode === "sandbox" ? "🧪 실험실" : "📊 순위·딜량"}
                </button>
              </div>
            </>
          )}

          {isMatchActive && cameraView === "overview3x3" ? (
            <SpectatorOverview3x3 />
          ) : (
            <ArenaCanvas />
          )}
        </section>

        {!isMobile && (mode === "sandbox" ? <SandboxPanel /> : <ScoreboardSidebar />)}

        {/* 모바일 슬라이드 오버 드로어 */}
        {isMobile && mobileDrawer !== "none" && (
          <>
            <div
              className="mobile-drawer-backdrop"
              onClick={() => setMobileDrawer("none")}
            />
            {mobileDrawer === "traits" ? (
              <div className="mobile-drawer-left">
                <TraitSidebar />
              </div>
            ) : (
              <div className="mobile-drawer-right">
                {mode === "sandbox" ? <SandboxPanel /> : <ScoreboardSidebar />}
              </div>
            )}
          </>
        )}
      </main>

      {/* 하단 상점 & 대기석 & AI 관전 인스펙터 */}
      {(!isMobile || !mobileHudCollapsed) && <BottomHud />}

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

      {/* 8인 실시간 배치 기물 & 장착 아이템 상세 현황판 */}
      <LiveRosterModal />

      {/* 휴대폰 실행 · QR 스캔 · 홈 화면 앱(PWA) 설치 모달 */}
      <MobileAccessModal
        open={mobileModalOpen}
        onClose={() => setMobileModalOpen(false)}
        installPrompt={installPrompt}
        onTriggerInstall={handleTriggerInstall}
      />
    </div>
  );
};
