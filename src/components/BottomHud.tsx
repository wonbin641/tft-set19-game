import React from "react";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { useGameStore } from "@/store/gameStore";
import { PlayerHud } from "./hud/PlayerHud";
import { PlayerHudMobile } from "./hud/PlayerHudMobile";
import { SandboxHud } from "./hud/SandboxHud";
import { SpectateHud } from "./hud/SpectateHud";
import { SpectateHudMobile } from "./hud/SpectateHudMobile";

/** 아래쪽 화면. 지금 보는 사람과 기기에 맞는 것을 고른다 */
export const BottomHud: React.FC = () => {
  const { isMobile } = useMobileViewport();
  const mode = useGameStore((s) => s.mode);
  const human = useGameStore((s) => s.players.find((p) => p.id === s.humanPlayerId) ?? null);
  const viewed = useGameStore(
    (s) => s.players.find((p) => p.id === s.scoutingPlayerId) ?? s.players.find((p) => p.isHuman) ?? s.players[0] ?? null,
  );

  if (mode === "sandbox") return <SandboxHud />;
  if (viewed && (mode === "ai_spectate" || !viewed.isHuman)) {
    return isMobile ? <SpectateHudMobile sp={viewed} human={human} /> : <SpectateHud sp={viewed} human={human} />;
  }
  if (!human) return null;
  return isMobile ? <PlayerHudMobile human={human} /> : <PlayerHud human={human} />;
};
