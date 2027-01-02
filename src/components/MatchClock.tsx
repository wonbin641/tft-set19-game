import React from "react";
import { COMBAT_LIMIT } from "@/game/combat";
import { getRoundKind, useGameStore } from "@/store/gameStore";
import type { GameStoreState } from "@/store/gameStore";

/** 지금 단계의 남은 시간(초). 전투는 같은 객체를 안에서 고치므로 저장소가 바뀔 때마다 직접 읽는다 */
function secondsLeft(s: GameStoreState): number {
  if (s.phase === "combat") {
    const running = s.combat && !s.combat.finished ? [s.combat] : Object.values(s.activeCombats).filter((rt) => !rt.finished);
    const elapsed = Math.max(0, ...running.map((rt) => rt.elapsed));
    return Math.max(0, Math.ceil(COMBAT_LIMIT - elapsed));
  }
  if (s.phase === "carousel") return Math.max(0, Math.ceil(s.carouselPickTimer));
  return Math.max(0, Math.ceil(s.phaseTimer));
}

const PHASE_KO = { augment: "증강", carousel: "초밥집", post_combat: "정산", gameover: "경기 종료" } as const;

/** 라운드, 단계, 시계. 시계만 자주 바뀌므로 위쪽 막대와 따로 그린다 */
export const MatchClock: React.FC<{ compact: boolean }> = ({ compact }) => {
  const phase = useGameStore((s) => s.phase);
  const stage = useGameStore((s) => s.stage);
  const round = useGameStore((s) => s.round);
  const overview = useGameStore((s) => s.cameraView === "overview3x3");
  const opponent = useGameStore((s) => s.playerCombats[s.scoutingPlayerId]?.opponentName ?? s.combat?.opponentName ?? "");
  const overtime = useGameStore((s) => Boolean(s.combat?.overtime));
  const seconds = useGameStore(secondsLeft);
  const startCombatNow = useGameStore((s) => s.startCombatNow);

  const fightLabel = overview
    ? compact ? "⚔ 8전장 교전" : "⚔ 8전장 동시 교전 중"
    : overtime ? "⚡ URF"
    : compact ? "⚔ 교전 중" : `⚔ 교전 중 vs ${opponent}`;
  const label =
    phase === "planning" ? (getRoundKind(stage, round) === "pve" ? "크립 정비" : "준비")
    : phase === "combat" ? fightLabel
    : phase === "lobby" ? "" : PHASE_KO[phase];
  const tone = phase === "combat" ? "phase-combat" : phase === "planning" ? "phase-planning" : "phase-special";

  return (
    <div className="stage-banner" style={compact ? { padding: "3px 8px", gap: 6 } : undefined}>
      <span className="stage-num" style={compact ? { fontSize: 12.5 } : undefined}>
        {compact ? `${stage}-${round}` : `스테이지 ${stage}-${round}`}
      </span>
      <span className={`phase-tag ${tone}`} style={compact ? { fontSize: 10.5, padding: "1px 6px" } : undefined}>
        {label}
      </span>
      {phase !== "augment" && phase !== "gameover" && (
        <span className="timer-pill" style={compact ? { fontSize: 12.5, minWidth: 28 } : undefined}>
          {seconds}s
        </span>
      )}
      {phase === "planning" && (
        <button
          className="hex-btn hex-btn-gold"
          style={{ padding: compact ? "2px 7px" : "3px 10px", fontSize: 11 }}
          onClick={startCombatNow}
        >
          {compact ? "▶시작" : "▶ 즉시 전투 시작"}
        </button>
      )}
    </div>
  );
};
