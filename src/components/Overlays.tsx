import React from "react";
import { useGameStore } from "@/store/gameStore";
import { AugmentPick } from "./overlays/AugmentPick";
import { Carousel } from "./overlays/Carousel";
import { GameOver } from "./overlays/GameOver";
import { Lobby } from "./overlays/Lobby";

/** 경기 단계마다 전장 위에 뜨는 화면 */
export const Overlays: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const phase = useGameStore((s) => s.phase);
  if (mode === "sandbox") return null;
  switch (phase) {
    case "lobby": return <Lobby />;
    case "augment": return <AugmentPick />;
    case "carousel": return <Carousel />;
    case "gameover": return <GameOver />;
    default: return null;
  }
};
