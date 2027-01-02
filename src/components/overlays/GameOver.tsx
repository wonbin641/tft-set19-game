import React, { useMemo } from "react";
import { buildDetailedStandingSnapshot } from "@/ai/learningLeague";
import { ChampionLoadoutStrip } from "@/components/ChampionLoadoutStrip";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { useGameStore } from "@/store/gameStore";

/** 숫자만 따로 그려, 남은 시간이 바뀔 때 결과표까지 다시 그리지 않는다 */
const NextMatchText: React.FC = () => {
  const left = useGameStore((s) => Math.max(1, Math.ceil(s.autoNextTimer)));
  return <>🔁 {left}초 후 다음 세대 8인 AI 자율 대결이 자동 시작됩니다...</>;
};

/** 결과 화면: 1~8위의 마지막 덱 */
export const GameOver: React.FC = () => {
  const { isMobile } = useMobileViewport();
  const mode = useGameStore((s) => s.mode);
  const stage = useGameStore((s) => s.stage);
  const round = useGameStore((s) => s.round);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const lobbyGalaxyId = useGameStore((s) => s.lobbyGalaxyId);
  const autoNextMatch = useGameStore((s) => s.autoNextMatch);
  const startNewTournament = useGameStore((s) => s.startNewTournament);
  const startAiSpectateMatch = useGameStore((s) => s.startAiSpectateMatch);
  const setAiLabOpen = useGameStore((s) => s.setAiLabOpen);
  const setAutoNextMatch = useGameStore((s) => s.setAutoNextMatch);
  const returnToLobby = useGameStore((s) => s.returnToLobby);

  const finalStandings = useMemo(
    () => [...players].sort((a, b) => (a.eliminatedRank ?? 1) - (b.eliminatedRank ?? 1)),
    [players],
  );
  const champion = finalStandings[0];
  const human = players.find((p) => p.id === humanPlayerId);
  const rank = human?.eliminatedRank ?? 1;
  const isWin = mode === "ai_spectate" ? true : rank === 1;

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 960 }}>
        <div style={{ textAlign: "center", marginBottom: 16 }}>
          <div style={{ fontSize: 42 }}>{isWin ? "🏆" : rank <= 4 ? "🎖️" : "⚔️"}</div>
          {mode === "ai_spectate" ? (
            <>
              <h2 style={{ fontSize: 26, fontWeight: 900, color: "#fde047" }}>
                🤖 {champion?.avatarEmoji} {champion?.name} 최종 우승! (ELO {champion?.elo ?? 1200})
              </h2>
              <div style={{ fontSize: 12.5, color: "#cbd5e1", marginTop: 4 }}>
                우승 메타 덱: <strong style={{ color: "#7dd3fc" }}>{champion?.aiCompNameKo}</strong> · 도달 스테이지: {stage}-{round} · 8개 에이전트 학습 데이터 & 정책 진화 반영 완료!
              </div>
            </>
          ) : (
            <>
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
                도달 스테이지: {stage}-{round} · 이번 판 결과를 바탕으로 AI 7인의 ELO와 정책이 업데이트되었습니다.
              </div>
            </>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 18 }}>
          {finalStandings.map((p, idx) => {
            const snap = buildDetailedStandingSnapshot(
              p.finalUnitsSnapshot && p.finalUnitsSnapshot.length > 0
                ? p.finalUnitsSnapshot
                : p.units,
              p.finalItemBenchSnapshot ?? p.itemBench,
              p.augments,
            );
            return (
              <div
                key={p.id}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  padding: "9px 12px",
                  borderRadius: 8,
                  background:
                    p.isHuman || (mode === "ai_spectate" && idx === 0)
                      ? "rgba(245, 196, 81, 0.14)"
                      : "rgba(15, 23, 42, 0.86)",
                  border:
                    p.isHuman || (mode === "ai_spectate" && idx === 0)
                      ? "1.5px solid #fbbf24"
                      : "1px solid rgba(148, 163, 184, 0.22)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 6,
                  }}
                >
                  <span style={{ fontWeight: 900, fontSize: 13 }}>
                    #{p.eliminatedRank ?? idx + 1} {p.avatarEmoji} {p.name} (Lv.{p.level}
                    {p.elo ? ` · ELO ${p.elo}` : ""}
                    {p.eliminatedStage ? ` · ${p.eliminatedStage}` : ""})
                  </span>
                  <span style={{ fontSize: 12, color: "#7dd3fc", fontWeight: 800 }}>
                    {p.isHuman ? "👑 플레이어 전략 덱" : p.aiCompNameKo}
                  </span>
                </div>

                <ChampionLoadoutStrip
                  units={snap.finalBoard}
                  unequippedItems={snap.unequippedItems}
                  activeTraits={snap.activeTraits}
                  augments={snap.augmentsDetail}
                  showItemNames={true}
                  size={isMobile ? "sm" : "md"}
                />
              </div>
            );
          })}
        </div>

        {mode === "ai_spectate" && (
          <div
            style={{
              marginBottom: 12,
              padding: "8px 12px",
              borderRadius: 8,
              background: "rgba(14, 116, 144, 0.22)",
              border: "1px solid rgba(56, 189, 248, 0.4)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: 12.5,
            }}
          >
            <span>
              {autoNextMatch
                ? <NextMatchText />
                : "자동 연속 대결이 일시정지되어 있습니다."}
            </span>
            <button
              className={`hex-btn ${autoNextMatch ? "hex-btn-active" : ""}`}
              onClick={() => setAutoNextMatch(!autoNextMatch)}
            >
              {autoNextMatch ? "일시정지" : "자동 연속 켜기"}
            </button>
          </div>
        )}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {mode === "ai_spectate" ? (
            <button
              className="hex-btn hex-btn-gold"
              style={{ flex: 1.2, padding: "11px", fontSize: 13.5 }}
              onClick={() => startAiSpectateMatch("random")}
            >
              🤖 다음 세대 AI 대결 즉시 시작
            </button>
          ) : (
            <button
              className="hex-btn hex-btn-gold"
              style={{ flex: 1.2, padding: "11px", fontSize: 13.5 }}
              onClick={() => startNewTournament(lobbyGalaxyId)}
            >
              🔄 새 8인 토너먼트 시작
            </button>
          )}
          <button
            className="hex-btn hex-btn-cyan"
            style={{ flex: 1, padding: "11px", fontSize: 13.5 }}
            onClick={() => setAiLabOpen(true)}
          >
            🧠 AI 학습 기록·리더보드
          </button>
          <button
            className="hex-btn"
            style={{ flex: 1, padding: "11px", fontSize: 13.5 }}
            onClick={() => returnToLobby()}
          >
            🌌 은하계 로비로 이동
          </button>
        </div>
      </div>
    </div>
  );
};

