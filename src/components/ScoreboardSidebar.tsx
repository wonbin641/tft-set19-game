import React, { useMemo, useState } from "react";
import { interestFor, useGameStore } from "@/store/gameStore";
import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import { getItemImageUrl, getUnitImageUrl } from "@/game/assets";

export const ScoreboardSidebar: React.FC = () => {
  const [tab, setTab] = useState<"standings" | "damage">("standings");
  const [dmgTeam, setDmgTeam] = useState<"ally" | "enemy">("ally");

  const mode = useGameStore((s) => s.mode);
  const cameraView = useGameStore((s) => s.cameraView);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const scoutingPlayerId = useGameStore((s) => s.scoutingPlayerId);
  const currentOpponentId = useGameStore((s) => s.currentOpponentId);
  const phase = useGameStore((s) => s.phase);
  const combat = useGameStore((s) => s.combat);
  const combatPerspective = useGameStore((s) => s.combatPerspective);
  const playerCombats = useGameStore((s) => s.playerCombats);
  // 피해량 표는 1초에 열 번쯤만 다시 계산하고, 순위 탭에서는 아예 다시 그리지 않는다
  const damageBeat = useGameStore((s) => (tab === "damage" ? Math.floor(s.combatTickVersion / 6) : 0));
  const scoutPlayer = useGameStore((s) => s.scoutPlayer);
  const setCameraView = useGameStore((s) => s.setCameraView);
  const setRosterModalOpen = useGameStore((s) => s.setRosterModalOpen);

  const sortedPlayers = useMemo(() => {
    return [...players].sort((a, b) => {
      if (a.eliminatedRank !== null && b.eliminatedRank !== null) {
        return a.eliminatedRank - b.eliminatedRank;
      }
      if (a.eliminatedRank !== null) return 1;
      if (b.eliminatedRank !== null) return -1;
      return b.hp - a.hp;
    });
  }, [players]);

  const damageRows = useMemo(() => {
    void damageBeat;
    if (!combat || tab !== "damage") return [];
    const effectiveSide =
      combatPerspective === "enemy" ? (dmgTeam === "ally" ? "enemy" : "ally") : dmgTeam;
    const filtered = combat.units.filter((u) => u.team === effectiveSide);
    return filtered
      .map((u) => ({
        uid: u.uid,
        defId: u.defId,
        star: u.star,
        phys: u.damageDealtPhysical,
        magic: u.damageDealtMagic,
        trueDmg: u.damageDealtTrue,
        total: u.damageDealtPhysical + u.damageDealtMagic + u.damageDealtTrue,
        heal: u.healingDone,
      }))
      .sort((a, b) => b.total - a.total);
  }, [combat, combatPerspective, damageBeat, dmgTeam, tab]);

  const maxTotalDmg = Math.max(1, damageRows[0]?.total ?? 1);

  return (
    <aside className="side-panel side-right">
      <div className="panel-header" style={{ padding: "6px 8px", gap: 6 }}>
        <button
          className={`hex-btn ${tab === "standings" ? "hex-btn-active" : ""}`}
          style={{ flex: 1, padding: "4px 6px", fontSize: 11.5 }}
          onClick={() => setTab("standings")}
        >
          8인 현황·정찰
        </button>
        <button
          className={`hex-btn ${tab === "damage" ? "hex-btn-active" : ""}`}
          style={{ flex: 1, padding: "4px 6px", fontSize: 11.5 }}
          onClick={() => setTab("damage")}
        >
          전투 딜량표
        </button>
      </div>

      {tab === "standings" ? (
        <div className="panel-scroll">
          <button
            className="hex-btn hex-btn-gold"
            style={{ width: "100%", marginBottom: 4, fontSize: 11.5, padding: "5px 8px" }}
            onClick={() => setRosterModalOpen(true)}
          >
            📋 8인 전체 기물·장착 아이템 크게 보기
          </button>

          {mode === "tournament" && scoutingPlayerId !== humanPlayerId && (
            <button
              className="hex-btn hex-btn-cyan"
              style={{ width: "100%", marginBottom: 4 }}
              onClick={() => scoutPlayer(humanPlayerId)}
            >
              ↩ 내 전장으로 복귀 (1)
            </button>
          )}

          {sortedPlayers.map((p, idx) => {
            const isDead = p.eliminatedRank !== null;
            const isScouting = scoutingPlayerId === p.id;
            const isFightingNow = phase === "combat" && currentOpponentId === p.id;
            const binding = playerCombats[p.id];
            const interest = interestFor(p);
            const unitSource = p.units.length > 0 ? p.units : p.finalUnitsSnapshot ?? [];
            const topUnits = unitSource
              .filter((u) => u.boardPos !== null)
              .sort(
                (a, b) =>
                  b.items.length * 18 +
                  b.star * 15 +
                  (getChampionDef(b.defId)?.cost ?? 1) * 4 -
                  (a.items.length * 18 + a.star * 15 + (getChampionDef(a.defId)?.cost ?? 1) * 4),
              )
              .slice(0, 7);

            return (
              <div
                key={p.id}
                onClick={() => scoutPlayer(p.id)}
                onDoubleClick={() => {
                  scoutPlayer(p.id);
                  if (cameraView === "overview3x3") setCameraView("single");
                }}
                title="클릭하여 실시간 전장·대기석·AI 판단 기록 자유 관전 (더블클릭 시 단일 확대 뷰)"
                style={{
                  padding: "7px 9px",
                  borderRadius: 8,
                  background: isScouting
                    ? "rgba(14, 116, 144, 0.32)"
                    : p.isHuman
                      ? "rgba(245, 158, 11, 0.14)"
                      : "rgba(15, 23, 42, 0.78)",
                  border: isFightingNow
                    ? "1.5px solid #fb7185"
                    : isScouting
                      ? "1.5px solid #38bdf8"
                      : p.isHuman
                        ? "1.5px solid rgba(245, 196, 81, 0.6)"
                        : "1px solid rgba(148, 163, 184, 0.18)",
                  opacity: isDead ? 0.52 : 1,
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: "50%",
                        background: p.avatarColor,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12,
                      }}
                    >
                      {p.avatarEmoji}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 800,
                          color: p.isHuman ? "#fde68a" : "#f1f5f9",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {idx + 1}. {p.name}
                      </div>
                      <div style={{ fontSize: 10, color: "#94a3b8" }}>
                        Lv.{p.level} · {p.gold}G(+{interest})
                        {p.elo && (
                          <span style={{ color: "#c084fc", marginLeft: 4 }}>ELO {p.elo}</span>
                        )}
                        {p.streak >= 2 && (
                          <span style={{ color: "#fb923c", marginLeft: 4 }}>🔥{p.streak}</span>
                        )}
                        {p.streak <= -2 && (
                          <span style={{ color: "#38bdf8", marginLeft: 4 }}>
                            💧{Math.abs(p.streak)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 900,
                        color: isDead ? "#64748b" : p.hp <= 25 ? "#fb7185" : "#f8fafc",
                      }}
                    >
                      {isDead ? `${p.eliminatedRank}위` : p.hp}
                    </div>
                    {phase === "combat" && binding && !isDead && (
                      <span
                        style={{
                          fontSize: 9,
                          color: binding.isPve ? "#fde047" : "#fda4af",
                          fontWeight: 800,
                          display: "block",
                          maxWidth: 74,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {binding.isPve ? "크립전" : `⚔ ${binding.opponentName}`}
                      </span>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    height: 5,
                    borderRadius: 99,
                    background: "rgba(9, 13, 24, 0.9)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100))}%`,
                      height: "100%",
                      background: p.isHuman
                        ? "linear-gradient(90deg, #f59e0b, #fde047)"
                        : p.hp <= 25
                          ? "#f43f5e"
                          : "#38bdf8",
                    }}
                  />
                </div>

                {/* 상대 전략가 배치 기물 + 별 등급 + 실제 장착 아이템 아이콘 프리뷰 */}
                {topUnits.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 2 }}>
                    {!p.isHuman && p.aiCompNameKo && (
                      <div
                        style={{
                          fontSize: 10,
                          color: "#7dd3fc",
                          fontWeight: 800,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        🎯 {p.aiCompNameKo}
                      </div>
                    )}
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 4, flexWrap: "wrap" }}>
                      {topUnits.map((u) => {
                        const uDef = getChampionDef(u.defId);
                        const itemNames = u.items
                          .map((iid) => getItemDef(iid)?.nameKo ?? iid)
                          .join(", ");
                        return (
                          <div
                            key={u.uid}
                            title={`${uDef?.nameKo ?? u.defId} ${"★".repeat(u.star)}${
                              itemNames ? `\n장착: ${itemNames}` : ""
                            }`}
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: 1,
                            }}
                          >
                            <div style={{ position: "relative", width: 26, height: 26 }}>
                              <img
                                src={getUnitImageUrl(u.defId)}
                                alt={uDef?.nameKo ?? ""}
                                style={{
                                  width: 26,
                                  height: 26,
                                  borderRadius: 5,
                                  objectFit: "cover",
                                  border:
                                    u.items.length > 0
                                      ? "1.5px solid #fbbf24"
                                      : "1px solid rgba(255,255,255,0.3)",
                                }}
                              />
                              <span
                                style={{
                                  position: "absolute",
                                  left: 1,
                                  top: -2,
                                  fontSize: 7.5,
                                  fontWeight: 900,
                                  color: u.star >= 3 ? "#fde047" : "#f8fafc",
                                  textShadow: "0 1px 2px #000",
                                }}
                              >
                                {"★".repeat(u.star)}
                              </span>
                            </div>
                            {u.items.length > 0 && (
                              <div style={{ display: "flex", gap: 1 }}>
                                {u.items.map((iid, iIdx) => (
                                  <img
                                    key={`${iid}_${iIdx}`}
                                    src={getItemImageUrl(iid)}
                                    alt=""
                                    style={{
                                      width: 10,
                                      height: 10,
                                      borderRadius: 2,
                                      border: "0.8px solid rgba(255,255,255,0.5)",
                                    }}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="panel-scroll">
          <div style={{ display: "flex", gap: 6, marginBottom: 4 }}>
            <button
              className={`hex-btn ${dmgTeam === "ally" ? "hex-btn-cyan" : ""}`}
              style={{ flex: 1, fontSize: 11, padding: "3px 6px" }}
              onClick={() => setDmgTeam("ally")}
            >
              아군 딜량
            </button>
            <button
              className={`hex-btn ${dmgTeam === "enemy" ? "hex-btn-crimson" : ""}`}
              style={{ flex: 1, fontSize: 11, padding: "3px 6px" }}
              onClick={() => setDmgTeam("enemy")}
            >
              적군 딜량
            </button>
          </div>

          {damageRows.length === 0 ? (
            <div style={{ padding: 18, textAlign: "center", fontSize: 12, color: "#64748b" }}>
              전투가 시작되면 챔피언별 물리/마법/고정 피해량과 회복량이 실시간 집계됩니다.
            </div>
          ) : (
            damageRows.map((row) => {
              const def = getChampionDef(row.defId);
              const physW = (row.phys / maxTotalDmg) * 100;
              const magW = (row.magic / maxTotalDmg) * 100;
              const trueW = (row.trueDmg / maxTotalDmg) * 100;

              return (
                <div
                  key={row.uid}
                  style={{
                    padding: "6px 8px",
                    borderRadius: 7,
                    background: "rgba(15, 23, 42, 0.8)",
                    border: "1px solid rgba(148,163,184,0.18)",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <img
                    src={getUnitImageUrl(row.defId)}
                    alt={def?.nameKo ?? ""}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 6,
                      objectFit: "cover",
                      border: "1.5px solid rgba(245, 196, 81, 0.5)",
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 11.5,
                        fontWeight: 700,
                        marginBottom: 4,
                      }}
                    >
                      <span
                        style={{
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {def?.nameKo ?? row.defId}{" "}
                        <span style={{ color: "#fde047" }}>{"★".repeat(row.star)}</span>
                      </span>
                      <span style={{ color: "#f8fafc", fontWeight: 900 }}>
                        {row.total.toLocaleString()}
                      </span>
                    </div>
                    <div
                      style={{
                        height: 6,
                        borderRadius: 4,
                        background: "#090d16",
                        display: "flex",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{ width: `${physW}%`, background: "#fb923c" }}
                        title={`물리 ${row.phys}`}
                      />
                      <div
                        style={{ width: `${magW}%`, background: "#38bdf8" }}
                        title={`마법 ${row.magic}`}
                      />
                      <div
                        style={{ width: `${trueW}%`, background: "#f8fafc" }}
                        title={`고정 ${row.trueDmg}`}
                      />
                    </div>
                    {row.heal > 0 && (
                      <div style={{ fontSize: 10, color: "#4ade80", marginTop: 2 }}>
                        치유량 +{row.heal.toLocaleString()}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </aside>
  );
};
