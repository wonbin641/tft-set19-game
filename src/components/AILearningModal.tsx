import React, { useMemo, useRef, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import {
  type AgentPolicy,
  exportLeagueDbJson,
  isOldRulesDb,
  type LearnedAgentProfile,
  loadLeagueDb,
} from "@/ai/learningLeague";
import { getMetaCompBySlug } from "@/game/metaComps";
import { ChampionLoadoutStrip } from "@/components/ChampionLoadoutStrip";
import { useMobileViewport } from "@/hooks/useMobileViewport";

const POLICY_LABELS: { key: keyof AgentPolicy; labelKo: string; color: string }[] = [
  { key: "econGreed", labelKo: "이자 보존", color: "#fde047" },
  { key: "levelAggression", labelKo: "레벨 템포", color: "#38bdf8" },
  { key: "rollDiscipline", labelKo: "리롤 집중", color: "#fb923c" },
  { key: "slamReadiness", labelKo: "아이템 슬램", color: "#f43f5e" },
  { key: "flexPivot", labelKo: "비경합 피벗", color: "#2dd4bf" },
  { key: "positioningCare", labelKo: "배치 정밀", color: "#c084fc" },
];

function getBestLearnedComp(agent: LearnedAgentProfile): {
  nameKo: string;
  qValue: number;
  plays: number;
  avgPlacement: number;
} | null {
  const entries = Object.entries(agent.compMemory);
  if (entries.length === 0) return null;
  entries.sort((a, b) => b[1].qValue - a[1].qValue);
  const [slug, mem] = entries[0];
  const comp = getMetaCompBySlug(slug);
  return {
    nameKo: comp?.nameKo ?? slug,
    qValue: mem.qValue,
    plays: mem.plays,
    avgPlacement: mem.avgPlacement,
  };
}

export const AILearningModal: React.FC = () => {
  const { isMobile } = useMobileViewport();
  const aiLabOpen = useGameStore((s) => s.aiLabOpen);
  const leagueRevision = useGameStore((s) => s.leagueRevision);
  const autoNextMatch = useGameStore((s) => s.autoNextMatch);
  const galaxyId = useGameStore((s) => s.galaxyId);

  const setAiLabOpen = useGameStore((s) => s.setAiLabOpen);
  const setAutoNextMatch = useGameStore((s) => s.setAutoNextMatch);
  const startAiSpectateMatch = useGameStore((s) => s.startAiSpectateMatch);
  const trainLeagueBatch = useGameStore((s) => s.trainLeagueBatch);
  const resetLearningLeague = useGameStore((s) => s.resetLearningLeague);
  const importLearningLeague = useGameStore((s) => s.importLearningLeague);
  const training = useGameStore((s) => s.training);
  const askConfirm = useGameStore((s) => s.askConfirm);

  const [tab, setTab] = useState<"leaderboard" | "history" | "architecture">("leaderboard");
  const [expandedMatchIds, setExpandedMatchIds] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [importError, setImportError] = useState<string | null>(null);

  const { db, rankedAgents } = useMemo(() => {
    void leagueRevision;
    const now = loadLeagueDb();
    return { db: now, rankedAgents: [...now.agents].sort((a, b) => b.elo - a.elo) };
  }, [leagueRevision, aiLabOpen]);

  if (!aiLabOpen) return null;

  const handleDownloadJson = () => {
    const json = exportLeagueDbJson();
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tft-set19-ai-league-gen${db.generation}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportError(null);
      try {
        if (typeof reader.result === "string") importLearningLeague(reader.result);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : "파일을 읽지 못했습니다.");
      }
    };
    reader.onerror = () => setImportError("파일을 읽지 못했습니다.");
    reader.readAsText(file);
    e.target.value = "";
  };

  const confirmReset = () =>
    askConfirm({
      title: "정예 8인 기본 학습 상태로 되돌릴까요?",
      text: `추가로 학습한 기록이 초기화되고 514세대 정예 8인(감마·알파·엡실론 계승) 기준 상태로 돌아갑니다. 지금 기록을 남겨 두려면 먼저 "기록 저장"을 눌러 주세요.`,
      okLabel: "초기화",
      danger: true,
      onOk: resetLearningLeague,
    });

  return (
    <div className="modal-backdrop" style={{ zIndex: 65 }}>
      <div className="modal-card" style={{ maxWidth: 1120, padding: "20px 24px" }}>
        {/* 헤더 */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 16,
            borderBottom: "1px solid rgba(245, 196, 81, 0.3)",
            paddingBottom: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#38bdf8" }}>
              AUTONOMOUS MULTI-AGENT SELF-PLAY & POLICY EVOLUTION LAB
            </div>
            <h2 style={{ fontSize: 23, fontWeight: 900, color: "#fde68a", marginTop: 3 }}>
              🧠 8인 AI 에이전트 자가학습 리그 & 플레이 기록실
            </h2>
            <div style={{ fontSize: 12.5, color: "#cbd5e1", marginTop: 4 }}>
              진화 세대 <strong style={{ color: "#fde047" }}>#{db.generation}</strong> · 누적 기록 매치{" "}
              <strong style={{ color: "#38bdf8" }}>{db.totalMatches}판</strong> · 현재 1위{" "}
              <strong style={{ color: "#4ade80" }}>
                {rankedAgents[0]?.emoji} {rankedAgents[0]?.name} (ELO {rankedAgents[0]?.elo})
              </strong>
            </div>
          </div>

          <button
            className="hex-btn"
            style={{ padding: "6px 14px", fontSize: 13 }}
            onClick={() => setAiLabOpen(false)}
          >
            ✕ 닫기
          </button>
        </div>

        {/* 액션 컨트롤 바 */}
        <div
          style={{
            marginTop: 14,
            padding: "11px 14px",
            borderRadius: 10,
            background: "rgba(15, 23, 42, 0.88)",
            border: "1px solid rgba(56, 189, 248, 0.35)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button
              className="hex-btn hex-btn-gold"
              style={{ padding: "8px 15px", fontSize: 13, fontWeight: 900 }}
              onClick={() => startAiSpectateMatch(galaxyId)}
            >
              🎥 8인 AI 실시간 자율 대결 관전 시작 (3×3 오버뷰)
            </button>

            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                fontWeight: 700,
                color: "#e2e8f0",
                cursor: "pointer",
                padding: "5px 10px",
                borderRadius: 6,
                background: "rgba(8, 13, 25, 0.8)",
                border: "1px solid rgba(148,163,184,0.28)",
              }}
            >
              <input
                type="checkbox"
                checked={autoNextMatch}
                onChange={(e) => setAutoNextMatch(e.target.checked)}
                style={{ accentColor: "#fde047" }}
              />
              🔁 매치 종료 후 다음 세대 자동 연속 대결
            </label>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11.5, fontWeight: 800, color: "#c084fc" }}>
              {training ? `⚡ 학습하는 중... ${training.done}/${training.total}판` : "⚡ 고속 자가학습 훈련:"}
            </span>
            <button className="hex-btn hex-btn-cyan" disabled={training !== null} onClick={() => void trainLeagueBatch(1)}>
              +1판 학습
            </button>
            <button className="hex-btn hex-btn-cyan" disabled={training !== null} onClick={() => void trainLeagueBatch(5)}>
              +5판 연속 학습
            </button>
            <button className="hex-btn hex-btn-cyan" disabled={training !== null} onClick={() => void trainLeagueBatch(15)}>
              +15판 집중 진화
            </button>

            <button className="hex-btn" onClick={handleDownloadJson} title="학습된 Q-테이블·정책·매치 기록 JSON 저장">
              📥 기록 저장
            </button>
            <button
              className="hex-btn"
              onClick={() => fileInputRef.current?.click()}
              title="저장한 학습 DB JSON 불러오기"
            >
              📤 불러오기
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: "none" }}
              onChange={handleImportFile}
            />
            <button
              className="hex-btn hex-btn-crimson"
              onClick={confirmReset}
              disabled={training !== null}
              title="모든 에이전트 ELO·정책을 1세대로 초기화"
            >
              ♻ 초기화
            </button>
          </div>
        </div>

        {importError && (
          <div
            role="alert"
            style={{
              marginTop: 10, padding: "8px 12px", borderRadius: 8, fontSize: 12.5, color: "#fecdd3",
              background: "rgba(159, 18, 57, 0.28)", border: "1px solid #fb7185",
            }}
          >
            불러오지 못했습니다. 지금 기록은 그대로입니다. ({importError})
          </div>
        )}
        {isOldRulesDb(db) && (
          <div
            style={{
              marginTop: 10, padding: "8px 12px", borderRadius: 8, fontSize: 12.5, color: "#fde68a", lineHeight: 1.55,
              background: "rgba(120, 83, 9, 0.28)", border: "1px solid #fbbf24",
            }}
          >
            이 기록에는 고치기 전의 전투에서 배운 내용이 들어 있습니다. 그대로 써도 게임은 되지만, AI가 새 전투에 맞게 배우게
            하려면 "기록 저장"으로 남겨 둔 뒤 "초기화"를 누르고 다시 학습시켜 주세요.
          </div>
        )}

        {/* 서브 탭 */}
        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          <button
            className={`hex-btn ${tab === "leaderboard" ? "hex-btn-active" : ""}`}
            onClick={() => setTab("leaderboard")}
          >
            🏆 8인 에이전트 ELO & 6차원 진화 정책
          </button>
          <button
            className={`hex-btn ${tab === "history" ? "hex-btn-active" : ""}`}
            onClick={() => setTab("history")}
          >
            📜 플레이 기록 & 세대별 학습 리포트 ({db.matchHistory.length}건)
          </button>
          <button
            className={`hex-btn ${tab === "architecture" ? "hex-btn-active" : ""}`}
            onClick={() => setTab("architecture")}
          >
            📘 자가학습 & 실력 개선 메커니즘
          </button>
        </div>

        {/* 탭 1: 리더보드 & 정책 */}
        {tab === "leaderboard" && (
          <div
            style={{
              marginTop: 12,
              display: "grid",
              gridTemplateColumns: isMobile ? "1fr" : "repeat(2, minmax(0, 1fr))",
              gap: 10,
            }}
          >
            {rankedAgents.map((ag, rankIdx) => {
              const avgPlace =
                ag.gamesPlayed > 0
                  ? (ag.totalPlacementSum / ag.gamesPlayed).toFixed(2)
                  : "-";
              const top4Rate =
                ag.gamesPlayed > 0
                  ? `${Math.round((ag.top4Count / ag.gamesPlayed) * 100)}%`
                  : "0%";
              const winRate =
                ag.gamesPlayed > 0
                  ? `${Math.round((ag.wins / ag.gamesPlayed) * 100)}%`
                  : "0%";
              const bestComp = getBestLearnedComp(ag);

              return (
                <div
                  key={ag.id}
                  style={{
                    padding: "11px 13px",
                    borderRadius: 10,
                    background: "rgba(15, 23, 42, 0.88)",
                    border:
                      rankIdx === 0
                        ? "1.5px solid #fde047"
                        : "1px solid rgba(148, 163, 184, 0.24)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: "50%",
                          background: ag.color,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 15,
                        }}
                      >
                        {ag.emoji}
                      </span>
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 900, color: "#f8fafc" }}>
                          #{rankIdx + 1} {ag.name}{" "}
                          <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 700 }}>
                            ({ag.archetypeLabel})
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: "#cbd5e1", marginTop: 1 }}>
                          {ag.gamesPlayed}전 · 1위 {ag.wins}회({winRate}) · 순방 {top4Rate} · 평균{" "}
                          <strong style={{ color: "#fde047" }}>{avgPlace}위</strong>
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 16, fontWeight: 900, color: "#fde047" }}>
                        ELO {ag.elo}
                      </div>
                      {ag.recentPlacements.length > 0 && (
                        <div style={{ display: "flex", gap: 2, justifyContent: "flex-end", marginTop: 2 }}>
                          {ag.recentPlacements.slice(-6).map((pl, i) => (
                            <span
                              key={i}
                              style={{
                                fontSize: 9.5,
                                fontWeight: 800,
                                padding: "0 4px",
                                borderRadius: 3,
                                background:
                                  pl === 1
                                    ? "rgba(250, 204, 21, 0.28)"
                                    : pl <= 4
                                      ? "rgba(56, 189, 248, 0.22)"
                                      : "rgba(244, 63, 94, 0.2)",
                                color: pl === 1 ? "#fde047" : pl <= 4 ? "#7dd3fc" : "#fda4af",
                              }}
                            >
                              {pl}위
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 주력 학습 메타 덱 */}
                  <div
                    style={{
                      fontSize: 11,
                      padding: "4px 8px",
                      borderRadius: 6,
                      background: "rgba(8, 12, 24, 0.85)",
                      color: "#cbd5e1",
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>
                      주력 학습 덱:{" "}
                      <strong style={{ color: "#7dd3fc" }}>
                        {bestComp ? bestComp.nameKo : "데이터 수집 중"}
                      </strong>
                    </span>
                    {bestComp && (
                      <span>
                        Q{" "}
                        <strong
                          style={{
                            color: bestComp.qValue >= 0 ? "#4ade80" : "#fb7185",
                          }}
                        >
                          {bestComp.qValue >= 0 ? `+${bestComp.qValue}` : bestComp.qValue}
                        </strong>{" "}
                        ({bestComp.plays}판 평균 {bestComp.avgPlacement}위)
                      </span>
                    )}
                  </div>

                  {/* 6차원 전술 정책 게이지 */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: "5px 8px",
                    }}
                  >
                    {POLICY_LABELS.map((item) => {
                      const pct = Math.round(ag.policy[item.key] * 100);
                      return (
                        <div key={item.key}>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: 10,
                              color: "#94a3b8",
                              marginBottom: 2,
                            }}
                          >
                            <span>{item.labelKo}</span>
                            <span style={{ color: item.color, fontWeight: 800 }}>{pct}%</span>
                          </div>
                          <div
                            style={{
                              height: 5,
                              borderRadius: 99,
                              background: "#090d16",
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                width: `${pct}%`,
                                height: "100%",
                                background: item.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 탭 2: 매치 기록 히스토리 */}
        {tab === "history" && (
          <div
            style={{
              marginTop: 12,
              display: "flex",
              flexDirection: "column",
              gap: 8,
              maxHeight: 450,
              overflowY: "auto",
              paddingRight: 4,
            }}
          >
            {db.matchHistory.length === 0 ? (
              <div
                style={{
                  padding: 34,
                  textAlign: "center",
                  color: "#94a3b8",
                  fontSize: 13,
                  background: "rgba(15, 23, 42, 0.6)",
                  borderRadius: 10,
                }}
              >
                아직 기록된 매치가 없습니다. 상단의 <strong>⚡ +5판 연속 학습</strong> 또는{" "}
                <strong>🎥 8인 AI 실시간 자율 대결 관전</strong>을 실행해 보세요!
              </div>
            ) : (
              db.matchHistory.map((rec, idx) => (
                <div
                  key={rec.matchId}
                  style={{
                    padding: "10px 13px",
                    borderRadius: 9,
                    background: "rgba(15, 23, 42, 0.86)",
                    border: "1px solid rgba(148, 163, 184, 0.22)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          padding: "2px 7px",
                          borderRadius: 99,
                          background:
                            rec.mode === "live_spectate"
                              ? "rgba(56,189,248,0.22)"
                              : rec.mode === "human_tournament"
                                ? "rgba(250,204,21,0.22)"
                                : "rgba(192,132,252,0.22)",
                          color:
                            rec.mode === "live_spectate"
                              ? "#7dd3fc"
                              : rec.mode === "human_tournament"
                                ? "#fde047"
                                : "#e9d5ff",
                        }}
                      >
                        {rec.mode === "live_spectate"
                          ? "실시간 8인 AI 관전"
                          : rec.mode === "human_tournament"
                            ? "인간 vs 7인 AI 토너먼트"
                            : "고속 자가학습 시뮬레이션"}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 800, color: "#fde68a" }}>
                        🌌 {rec.galaxyNameKo} (스테이지 {rec.totalStages} 종료)
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: "#64748b" }}>
                      기록 #{db.matchHistory.length - idx} ·{" "}
                      {new Date(rec.playedAt).toLocaleTimeString("ko-KR")}
                    </span>
                  </div>

                  <div style={{ fontSize: 11.5, color: "#cbd5e1" }}>{rec.lessonSummaryKo}</div>

                  {/* 롤체지지(lolchess) 스타일 1~8위 전원 챔피언·장착 아이템·시너지·증강 상세 기록 */}
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button
                      className="hex-btn hex-btn-cyan"
                      style={{ padding: "3px 9px", fontSize: 10.5 }}
                      onClick={() =>
                        setExpandedMatchIds((prev) => ({
                          ...prev,
                          [rec.matchId]: !(prev[rec.matchId] ?? idx === 0),
                        }))
                      }
                    >
                      {(expandedMatchIds[rec.matchId] ?? idx === 0)
                        ? "▲ 1~8위 챔피언·아이템 상세 접기"
                        : "▼ 1~8위 챔피언·아이템 상세 펼치기"}
                    </button>
                  </div>

                  {(expandedMatchIds[rec.matchId] ?? idx === 0) ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {rec.standings.map((st) => (
                        <div
                          key={`${rec.matchId}_${st.agentId}_${st.placement}`}
                          style={{
                            padding: "9px 11px",
                            borderRadius: 8,
                            background: "rgba(8, 12, 23, 0.92)",
                            border:
                              st.placement === 1
                                ? "1.5px solid rgba(250, 204, 21, 0.7)"
                                : st.placement <= 4
                                  ? "1px solid rgba(56, 189, 248, 0.35)"
                                  : "1px solid rgba(148, 163, 184, 0.18)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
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
                            <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                              <span
                                style={{
                                  fontSize: 12.5,
                                  fontWeight: 900,
                                  color:
                                    st.placement === 1
                                      ? "#fde047"
                                      : st.placement <= 4
                                        ? "#7dd3fc"
                                        : "#f1f5f9",
                                }}
                              >
                                #{st.placement}위 {st.emoji} {st.agentName}
                              </span>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 800,
                                  color: "#38bdf8",
                                  background: "rgba(14, 116, 144, 0.25)",
                                  padding: "1px 7px",
                                  borderRadius: 4,
                                }}
                              >
                                {st.compNameKo}
                              </span>
                              <span style={{ fontSize: 11, color: "#94a3b8" }}>
                                Lv.{st.finalLevel}
                                {st.finalGold !== undefined ? ` · 잔여 ${st.finalGold}G` : ""}
                                {st.eliminatedStage ? ` · ${st.eliminatedStage}` : ""}
                              </span>
                            </div>

                            <span
                              style={{
                                fontSize: 11.5,
                                fontWeight: 900,
                                color: st.eloDelta >= 0 ? "#4ade80" : "#fb7185",
                              }}
                            >
                              ELO {st.eloAfter} ({st.eloDelta >= 0 ? `+${st.eloDelta}` : st.eloDelta})
                            </span>
                          </div>

                          <ChampionLoadoutStrip
                            units={st.finalBoard ?? []}
                            unequippedItems={st.unequippedItems ?? []}
                            activeTraits={st.activeTraits ?? []}
                            augments={st.augmentsDetail ?? []}
                            showItemNames={true}
                            size={isMobile ? "sm" : "md"}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: isMobile
                          ? "repeat(2, minmax(0, 1fr))"
                          : "repeat(4, minmax(0, 1fr))",
                        gap: 5,
                      }}
                    >
                      {rec.standings.map((st) => (
                        <div
                          key={`${rec.matchId}_${st.agentId}_${st.placement}`}
                          style={{
                            padding: "4px 7px",
                            borderRadius: 6,
                            background: "rgba(8, 12, 23, 0.85)",
                            border:
                              st.placement === 1
                                ? "1px solid rgba(250,204,21,0.5)"
                                : "1px solid rgba(148,163,184,0.14)",
                            fontSize: 10.5,
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <span
                            style={{
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              fontWeight: 700,
                            }}
                          >
                            #{st.placement} {st.emoji} {st.agentName} ({(st.finalBoard ?? []).length}기물)
                          </span>
                          <span
                            style={{
                              fontWeight: 800,
                              color: st.eloDelta >= 0 ? "#4ade80" : "#fb7185",
                              flexShrink: 0,
                            }}
                          >
                            {st.eloDelta >= 0 ? `+${st.eloDelta}` : st.eloDelta}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* 탭 3: 자가학습 아키텍처 설명 */}
        {tab === "architecture" && (
          <div
            style={{
              marginTop: 12,
              padding: "14px 16px",
              borderRadius: 10,
              background: "rgba(15, 23, 42, 0.88)",
              border: "1px solid rgba(148, 163, 184, 0.25)",
              fontSize: 12.5,
              lineHeight: 1.7,
              color: "#e2e8f0",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div>
              <strong style={{ color: "#fde047", fontSize: 13.5 }}>
                1. 다중 에이전트 경험 기록 & 8인 쌍대 ELO 평가
              </strong>
              <div>
                514세대 실전 학습에서 최상위 성적을 입증한 <strong>감마·알파·엡실론 3대 정예 계보 8개 AI 에이전트</strong>가 동일한 상점 기물 풀과 실제 19.2b 물리 전투 엔진 위에서 대결하며, 매 판 최종 순위(1~8위), 선택한 은하계·메타 덱·증강 조합을{" "}
                <code>localStorage</code> 및 내보내기 가능한 JSON DB에 영구 기록합니다. 매치 종료 시 8명 전원의 상대 등수를 28쌍 쌍대 비교하여 정밀 ELO 레이팅을 갱신합니다.
              </div>
            </div>
            <div>
              <strong style={{ color: "#38bdf8", fontSize: 13.5 }}>
                2. 메타 덱 & 360종 증강 Q-Learning 보상 테이블
              </strong>
              <div>
                각 에이전트는 등수 보상 <code>R = (4.5 - 등수) / 3.5</code> (-1.0 ~ +1.0)을 통해 자신이 플레이한 메타 덱과 증강의 기대 가치(Q-Value)를 점진적으로 업데이트합니다. 판수가 누적될수록 탐색 노이즈가 감소하며 승률이 검증된 은하계별 최적 덱과 증강을 우선 선택합니다.
              </div>
            </div>
            <div>
              <strong style={{ color: "#c084fc", fontSize: 13.5 }}>
                3. 6차원 연속 전술 정책(Policy) 진화 & 실시간 정찰 피벗
              </strong>
              <div>
                에이전트마다 <strong>이자 보존·레벨 템포·리롤 집중·아이템 슬램·비경합 피벗·배치 정밀도</strong> 6개 파라미터로 실제 인게임 골드 소비, 스테이지 2~3 경합 덱 회피 피벗, 매니저 칸 배치를 수행합니다. 매 판 하위권(5~8위) 에이전트는 당해 매치 1·2위 우승 에이전트의 성공 정책 방향으로 학습률 이동 및 미세 변이를 거쳐 세대를 거듭할수록 실력이 개선됩니다.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
