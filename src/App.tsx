import React, { useEffect, useState } from "react";
import { AILearningModal } from "@/components/AILearningModal";
import { ArenaCanvas } from "@/components/ArenaCanvas";
import { BottomHud } from "@/components/BottomHud";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ErrorBoundary, LoopErrorPanel } from "@/components/common/ErrorPanels";
import { ToastStack } from "@/components/common/ToastStack";
import { LiveRosterModal } from "@/components/LiveRosterModal";
import { type BeforeInstallPromptEvent, MobileAccessModal } from "@/components/MobileAccessModal";
import { Overlays } from "@/components/Overlays";
import { ChoiceOverlay } from "@/components/overlays/ChoiceOverlay";
import { SandboxPanel } from "@/components/SandboxPanel";
import { ScoreboardSidebar } from "@/components/ScoreboardSidebar";
import { SpectatorOverview3x3 } from "@/components/SpectatorOverview3x3";
import { TopBar } from "@/components/TopBar";
import { TraitSidebar } from "@/components/TraitSidebar";
import { sfx } from "@/game/sound";
import { useGameLoop } from "@/hooks/useGameLoop";
import { useHotkeys } from "@/hooks/useHotkeys";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { useGameStore } from "@/store/gameStore";
import { startAutoSave } from "@/store/persist";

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

export const App: React.FC = () => (
  <ErrorBoundary>
    <Game />
  </ErrorBoundary>
);

const Game: React.FC = () => {
  const { isMobile } = useMobileViewport();
  const [mobileDrawer, setMobileDrawer] = useState<"none" | "traits" | "scoreboard">("none");
  const [mobileHudCollapsed, setMobileHudCollapsed] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const mode = useGameStore((s) => s.mode);
  const cameraView = useGameStore((s) => s.cameraView);
  const phase = useGameStore((s) => s.phase);
  const mobileModalOpen = useGameStore((s) => s.mobileModalOpen);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const setCameraView = useGameStore((s) => s.setCameraView);
  const setMobileModalOpen = useGameStore((s) => s.setMobileModalOpen);
  const scoutPlayer = useGameStore((s) => s.scoutPlayer);

  const isMatchActive = mode !== "sandbox" && phase !== "lobby";
  const scoutedPlayer = useGameStore((s) =>
    s.mode !== "sandbox" && s.phase !== "lobby" && s.scoutingPlayerId !== s.humanPlayerId
      ? s.players.find((p) => p.id === s.scoutingPlayerId) ?? null
      : null,
  );

  useGameLoop();
  useHotkeys();

  // 하던 경기를 계속 저장한다(창을 닫거나 새로 고쳐도 이어 할 수 있게)
  useEffect(() => startAutoSave(useGameStore), []);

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

  const handleTriggerInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    setInstallPrompt(null);
  };

  return (
    <div className="tft-root">
      <TopBar canInstall={installPrompt !== null} />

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

      <ToastStack />

      {/* 로비 / 증강 / 초밥집 / 결과, 그리고 보상 고르기 */}
      <Overlays />
      <ChoiceOverlay />

      {/* 8인 AI 자가학습 리그 & 플레이 기록 */}
      <AILearningModal />

      {/* 8인 배치 기물 & 장착 아이템 현황판 */}
      <LiveRosterModal />

      {/* 휴대폰 실행 · QR 스캔 · 홈 화면 앱(PWA) 설치 */}
      <MobileAccessModal
        open={mobileModalOpen}
        onClose={() => setMobileModalOpen(false)}
        installPrompt={installPrompt}
        onTriggerInstall={handleTriggerInstall}
      />

      <ConfirmDialog />
      <LoopErrorPanel />
    </div>
  );
};
