import React from "react";
import type { NoticeTone } from "@/game/match/context";
import { useGameStore } from "@/store/gameStore";

const TONE_COLOR: Record<NoticeTone, string> = {
  gold: "#fbbf24", cyan: "#38bdf8", purple: "#c084fc", green: "#4ade80", red: "#f43f5e",
};

export const ToastStack: React.FC = () => {
  const toasts = useGameStore((s) => s.toasts);
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div key={t.id} className="toast-item" style={{ borderLeftColor: TONE_COLOR[t.tone] }}>
          {t.text}
        </div>
      ))}
    </div>
  );
};
